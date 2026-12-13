import { connected, ingest, mark, transaction } from './store.js';
import { localTime } from './planner.js';
import { execute } from './workflows.js';

async function schedule(ctx) {
  const { one, control: c, gate: g, enqueue } = ctx;
  await one('update controls set last_tick=clock_timestamp()');
  const lost = await ctx.all(
    "select * from jobs where state='sending' and due_at<=clock_timestamp() for update"
  );
  for (const job of lost) await mark(ctx, job, 'uncertain', 'check_provider_before_retry');
  await ctx.business('inventory_expire');
  if (c.stopped || g.stopped) return;
  const local = localTime(Date.now()),
    day = local.slice(0, 10);
  if (c.mode !== 'manual' && c.settings.rules.summary.enabled && local.slice(11, 16) >= c.settings.close)
    await enqueue('summary', 'summary:' + day, { day });
  return connected(ctx, 'gmail') ? ctx.accounts.gmail : null;
}
async function next(ctx) {
  const { one } = ctx;
  if (ctx.gate.stopped || ctx.control.stopped) return;
  const j = await one(`select * from jobs where state in ('queued','approved') and due_at<=clock_timestamp()
  order by due_at,created_at,id limit 1 for update skip locked`);
  if (!j) return;
  await one('update jobs set attempts=attempts+1 where id=$1', j.id);
  await one('savepoint run_job');
  try {
    return (await execute(ctx, j)) || { local: true };
  } catch (error) {
    await one('rollback to run_job');
    const retry = ['40001', '40P01', '55P03', '57014'].includes(error.code) && j.attempts < 4;
    await mark(
      ctx,
      j,
      retry ? j.state : 'failed',
      retry ? 'retry_scheduled' : error.safe || 'execution_failed'
    );
    if (retry) await postpone(ctx, j);
    return { local: true };
  }
}
async function postpone(ctx, j) {
  await ctx.one(
    "update jobs set due_at=clock_timestamp()+($2::int * interval '1 minute') where id=$1",
    j.id,
    2 ** Math.min(j.attempts, 5)
  );
}
async function finalize(ctx, op, output, error) {
  const { one, w, enqueue } = ctx;
  const j = await one(
    "select * from jobs where state='sending' and id=$1 and lease=$2 for update",
    op.job,
    op.lease
  );
  if (!j) return;
  const t = await ctx.thread(j.thread_id || op.thread);
  if (error) {
    if (op.type === 'classify') await one("update usage set outcome='failed' where id=$1", op.lease);
    if (error.retry && j.attempts < 5) {
      await mark(
        ctx,
        j,
        j.proposal && j.kind === 'order_reserved' ? 'approved' : 'queued',
        'provider_rate_limit'
      );
      return postpone(ctx, j);
    }
    const definite = error.rejected || op.type === 'classify';
    return mark(
      ctx,
      j,
      definite ? 'failed' : 'uncertain',
      definite ? 'provider_rejected' : 'check_provider_before_retry'
    );
  }
  if (op.type === 'send') {
    await one(
      `insert into messages(workspace_id,thread_id,direction,body,provider_id,source_key,intent)
    values($1,$2,'out',$3,$4,$5,$6)`,
      w,
      t.id,
      op.text,
      output.id,
      'sent:' + op.job,
      j.payload.manual ? 'owner' : j.payload.key
    );
    await one('update threads set updated_at=clock_timestamp() where id=$1', t.id);
  } else if (op.type === 'payment_link') {
    await one(
      'update sales set link_id=$2,link_url=$3 where order_id=$1',
      op.plan.order,
      output.link,
      output.url
    );
    if (t.epoch === op.epoch)
      await enqueue(
        'send',
        'link:' + op.job,
        {
          key: 'payment_link',
          order: op.plan.order,
          text: 'Complete your payment before the reservation expires. ' + output.url,
          version: op.version,
          gate: op.gate,
        },
        t
      );
  } else {
    await one(
      "update usage set outcome='completed',tokens=$2,cost_minor=$3 where id=$1",
      op.lease,
      output.tokens,
      output.cost
    );
    if (
      t.epoch !== op.epoch ||
      ctx.control.version !== op.version ||
      ctx.gate.version !== op.gate ||
      ctx.ws.facts.revision !== op.plan.revision
    )
      return mark(ctx, j, 'skipped', 'context_changed');
    await one('update jobs set payload=payload||$2::jsonb,due_at=clock_timestamp() where id=$1', j.id, {
      revision: op.plan.revision,
      suggestion: output.index,
    });
    return mark(ctx, j, 'queued', 'faq_classified');
  }
  return mark(ctx, j, 'done');
}
async function preflight(ctx, op) {
  const live = await ctx.one(
    "select id from jobs where id=$1 and state='sending' and lease=$2 and due_at>clock_timestamp() for update",
    op.job,
    op.lease
  );
  if (!live) return;

  const t = await ctx.thread(op.thread);
  const channel = op.type === 'payment_link' ? 'payments' : t.channel;
  if (
    ctx.gate.stopped ||
    ctx.control.stopped ||
    ctx.control.version !== op.version ||
    ctx.gate.version !== op.gate ||
    t.epoch !== op.epoch ||
    !connected(ctx, t.channel) ||
    ctx.accounts[t.channel].account !== t.account ||
    !connected(ctx, channel) ||
    (op.type === 'classify' && !ctx.ws.approved.includes('ai_gateway')) ||
    (op.type === 'payment_link' &&
      !(await ctx.one(
        "select id from public.op_orders where id=$1 and status='accepted' and received_minor=0 and reservation_expires_at>clock_timestamp()",
        op.plan.order
      )))
  ) {
    await mark(ctx, { id: op.job, kind: op.type }, 'skipped', 'policy_changed');
    return;
  }
  return { account: ctx.accounts[channel], env: ctx.env };
}
export async function drain(within, w, io, { limit = 30, deadline = Date.now() + 40000, tick = true } = {}) {
  const run = (fn) => within(w, fn);
  const gmail = tick && (await run(schedule));
  if (gmail)
    try {
      await io.pollGmail(
        gmail,
        async (ids) =>
          new Set(
            (
              await run((ctx) =>
                ctx.all(
                  `select m.provider_id from messages m join threads t on t.id=m.thread_id
   where t.channel='gmail' and t.account=$1 and m.direction='in' and m.provider_id=any($2::text[])`,
                  gmail.account,
                  ids
                )
              )
            ).map((x) => x.provider_id)
          ),
        (m) => run((ctx) => ingest(ctx, m)),
        Math.min(deadline, Date.now() + 12000)
      );
    } catch {
      await run((ctx) => ctx.audit('gmail_sync_failed'));
    }
  let count = 0;
  while (count < limit && Date.now() < deadline) {
    const op = await run(next);
    if (!op) break;
    count++;
    if (op.local) continue;
    const permission = await run((ctx) => preflight(ctx, op));
    if (!permission) continue;
    let result, failed;
    try {
      result = await io.deliver(op, permission.account, permission.env);
    } catch (e) {
      failed = e;
    }
    await run((ctx) => finalize(ctx, op, result, failed));
  }
  return count;
}
export async function sweep(pool, within, io, deadline = Date.now() + 40000) {
  const rows = await transaction(pool, (db) => db.all('select op_engine.due_workspaces() as id'));
  let jobs = 0,
    errors = 0;
  for (const { id } of rows) {
    if (Date.now() >= deadline) break;
    try {
      jobs += await drain(within, id, io, { deadline });
    } catch {
      errors++;
    }
  }
  await transaction(pool, (db) => db.one('select op_engine.record_sweep($1)', errors));
  return { jobs, errors };
}

export async function workerHealth(pool) {
  const metrics = await transaction(pool, (db) => db.one('select * from op_engine.scheduler_health()'));
  const attention =
    metrics.heartbeat_age_seconds === null ||
    metrics.heartbeat_age_seconds >= 180 ||
    metrics.workspace_errors > 0 ||
    metrics.oldest_due_seconds >= 120 ||
    metrics.oldest_expired_hold_seconds >= 120 ||
    metrics.uncertain_jobs > 0;
  return { status: attention ? 'attention' : 'ok', ...metrics };
}
