import { CHANNELS } from '../../public/automation-rules.js';
import { requireValue, uuid, validateControls, validateGates, policy } from './planner.js';
import { connected, ready, takeover, mark } from './store.js';
import { inspectMessage } from './workflows.js';

const offset = (n) => (Number.isSafeInteger(n) && n >= 0 && n <= 100000 ? n : 0);
const scoped = async (ctx, id) => {
  requireValue(uuid(id));
  const row = await ctx.thread(id);
  requireValue(row, 'stale_record');
  return row;
};
const controls = (ctx) => ({
  control: ctx.control,
  gate: ctx.gate,
  approved: ctx.ws.approved,
  connections: [...CHANNELS, 'payments'].map((key) => ({
    key,
    configured: ready(ctx.accounts[key]),
    enabled: connected(ctx, key),
  })),
  gateway: !!ctx.env.OP_AI_KEY && ctx.env.OP_LIVE === 'true',
});
const metrics = (ctx) =>
  ctx.one(`select count(*)::int as runs,coalesce(sum(tokens),0) as tokens,
 coalesce(sum(coalesce(cost_minor,reserved_minor)),0) as budget_used,
 coalesce(sum(cost_minor),0) as estimated, count(*) filter (where cost_minor is null)::int as unpriced
 from usage where day=(now() at time zone 'Asia/Kolkata')::date`);
export async function command(ctx, a, p, identity) {
  const { w, ws, control: c, gate: g, one, all, audit } = ctx,
    actor = identity.actor;
  const admin = a.startsWith('founder_');
  requireValue(
    admin ? identity.founder === true : !identity.founder && identity.workspace === w && actor === ws.owner,
    'access_denied'
  );
  const confirm = () => requireValue(p.confirmed === true, 'confirmation_required');
  const stale = (version) => requireValue(p.version === version, 'stale_record');
  if (a === 'founder_get') {
    const failures = await all(
      "select id,kind,state,reason,updated_at from jobs where state in ('failed','uncertain') order by updated_at desc limit 50"
    );
    const history = await all(
      "select action,actor,detail,created_at from audit where action like 'founder_%' order by id desc limit 20"
    );
    return { ...controls(ctx), name: ws.name, usage: await metrics(ctx), failures, history };
  }
  if (a === 'founder_save') {
    confirm();
    stale(g.version);
    validateGates(p, ws.approved);
    await one(
      'update gates set version=version+1,features=$1,model=$2,daily_limit=$3,stopped=$4',
      p.features,
      p.model,
      p.daily_limit,
      p.stopped
    );
    await audit(
      a,
      null,
      {
        features: p.features,
        model: p.model,
        limit: p.daily_limit,
        stopped: p.stopped,
        version: g.version + 1,
      },
      actor
    );
    return { saved: true };
  }
  if (['engine_stop', 'founder_stop'].includes(a)) {
    confirm();
    requireValue(typeof p.stopped === 'boolean');
    if (!p.stopped) stale(admin ? g.version : c.version);
    await one(
      admin
        ? 'update gates set stopped=$1,version=version+1'
        : 'update controls set stopped=$1,version=version+1',
      p.stopped
    );
    await audit(a, null, { stopped: p.stopped }, actor);
    return { saved: true };
  }
  if (a === 'engine_save') {
    confirm();
    stale(c.version);
    validateControls(p, g);
    requireValue(
      !p.settings.useAI || (g.features.includes('ai_gateway') && ws.approved.includes('ai_gateway')),
      'feature_locked'
    );
    await one('update controls set version=version+1,mode=$1,settings=$2', p.mode, p.settings);
    await audit('rules_saved', null, { mode: p.mode, version: c.version + 1, settings: p.settings }, actor);
    return { saved: true };
  }
  if (a === 'engine_get') {
    const counts = await one(`select count(*) filter(where state='review')::int review,
    count(*) filter(where state in ('failed','uncertain'))::int failures,
    count(*) filter(where state in ('queued','sending','approved'))::int waiting,
    (select count(*)::int from threads where human) human from jobs`);
    return { ...controls(ctx), usage: await metrics(ctx), counts };
  }
  if (a === 'engine_test') {
    requireValue(typeof p.text === 'string' && p.text.length <= 4000 && CHANNELS.includes(p.channel));
    const t = { channel: p.channel, followups: p.followups === true };
    const plan = await inspectMessage(ctx, { body: p.text }, null);
    const key = p.key || plan.key;
    requireValue(Object.hasOwn(c.settings.rules, key), 'invalid_request');
    return {
      plan,
      decision: policy(ctx, key, t),
      channelReady: connected(ctx, p.channel),
      checks: Object.keys(c.settings.rules).map((k) => ({
        key: k,
        decision: policy(ctx, k, ['payment', 'summary'].includes(k) ? null : t),
      })),
    };
  }
  if (a === 'engine_queue') {
    const states =
      p.filter === 'history'
        ? ['done', 'skipped', 'rejected']
        : p.filter === 'waiting'
          ? ['queued', 'approved', 'sending']
          : ['review', 'failed', 'uncertain'];
    const rows = await all(
      `select j.id,j.kind,j.proposal,j.state,j.reason,j.attempts,j.created_at,j.updated_at,j.due_at,t.id thread_id,t.channel,
    c.name,j.payload->>'text' as pending_text,m.body as request from jobs j left join threads t on t.id=j.thread_id
    left join public.op_customers c on c.id=t.customer_id left join messages m on m.id::text=j.payload->>'message'
    where j.state=any($1) order by j.updated_at desc,j.id limit 31 offset $2`,
      states,
      offset(p.offset)
    );
    return { rows };
  }
  if (a === 'engine_log')
    return {
      rows: await all(
        'select action,job_id,actor,detail,created_at from audit order by id desc limit 51 offset $1',
        offset(p.offset)
      ),
    };
  if (a === 'engine_records') {
    const reports = await all('select snapshot from reports order by day desc limit 14');
    const quotes = await all(
      `select q.*,c.name from quotes q join threads t on t.id=q.thread_id join public.op_customers c on c.id=t.customer_id order by q.created_at desc limit 51 offset $1`,
      offset(p.offset)
    );
    const bookings = await all(
      `select b.*,c.name from bookings b join threads t on t.id=b.thread_id join public.op_customers c on c.id=t.customer_id where slot>now()-interval '30 minutes' order by slot limit 51 offset $1`,
      offset(p.offset)
    );
    const payments = await all(
      'select * from receipts order by created_at desc limit 51 offset $1',
      offset(p.offset)
    );
    const orders = await all(
      `select s.order_id,s.invoice,s.tracking,s.thread_id,o.order_number,o.status,o.customer_name,o.fulfilment,o.total_minor from sales s join public.op_orders o on o.id=s.order_id order by o.created_at desc limit 51 offset $1`,
      offset(p.offset)
    );
    return { reports, quotes, bookings, payments, orders };
  }
  if (a === 'engine_tracking') {
    confirm();
    requireValue(
      uuid(p.order) &&
        typeof p.tracking === 'string' &&
        /^[A-Za-z0-9][A-Za-z0-9 ._/-]{3,99}$/.test(p.tracking)
    );
    const row = await one(
      `update sales s set tracking=$2 from public.op_orders o where s.order_id=o.id and o.id=$1 and o.fulfilment<>'pickup'
   and o.status in ('accepted','preparing','ready','dispatched') and s.tracking is null returning o.status`,
      p.order,
      p.tracking
    );
    requireValue(row, 'stale_record');
    await audit(a, null, { order: p.order }, actor);
    await one(
      `update jobs set state='queued',reason=null,due_at=clock_timestamp() where kind='order_dispatched' and payload->>'order'=$1 and state='failed' and reason='tracking_required'`,
      p.order
    );
    return { saved: true };
  }
  if (a === 'engine_threads') {
    const rows = await all(
      `select t.*,c.name,m.body,m.direction from threads t join public.op_customers c on c.id=t.customer_id
   left join lateral (select body,direction from messages where thread_id=t.id order by created_at desc limit 1)m on true
   where ($1='all' or t.channel=$1 or $1='human' and t.human) and strpos(lower(c.name||' '||t.contact),lower($2))>0
   order by t.updated_at desc,t.id limit 31 offset $3`,
      p.channel || 'all',
      String(p.q || '').slice(0, 120),
      offset(p.offset)
    );
    return { rows };
  }
  if (a === 'engine_thread') {
    const t = await scoped(ctx, p.id);
    const messages = await all(
      'select id,direction,body,intent,photo,created_at from messages where thread_id=$1 order by created_at desc,id limit 31 offset $2',
      t.id,
      offset(p.offset)
    );
    const pending = await all(
      "select kind,state,reason,payload->>'text' as body from jobs where thread_id=$1 and state in ('review','failed','uncertain','queued','approved','sending') order by created_at desc limit 10",
      t.id
    );
    return {
      thread: t,
      messages,
      pending,
      canCompose: t.human || c.mode === 'manual',
      canSend:
        connected(ctx, t.channel) &&
        ctx.accounts[t.channel].account === t.account &&
        !t.opted_out &&
        !c.stopped &&
        !g.stopped &&
        Date.now() - t.last_in < 86400000,
    };
  }
  if (a === 'engine_takeover') {
    const t = await scoped(ctx, p.id);
    requireValue(typeof p.human === 'boolean' && p.epoch === t.epoch, 'stale_record');
    await takeover(ctx, t, p.human, 'owner_decision', actor);
    return { saved: true };
  }
  if (a === 'engine_send') {
    const t = await scoped(ctx, p.id);
    requireValue(t.human || c.mode === 'manual', 'takeover_required');
    requireValue(
      connected(ctx, t.channel) &&
        ctx.accounts[t.channel].account === t.account &&
        !t.opted_out &&
        !c.stopped &&
        !g.stopped &&
        Date.now() - t.last_in < 86400000,
      'feature_locked'
    );
    requireValue(uuid(p.request) && typeof p.text === 'string' && p.text.trim() && p.text.length <= 900);
    const j = await ctx.enqueue('send', 'owner:' + p.request, { text: p.text.trim(), manual: true }, t);
    if (j) await audit('owner_reply', j.id, {}, actor);
    return { queued: true };
  }
  if (a === 'engine_decide' || a === 'founder_retry') {
    confirm();
    requireValue(uuid(p.id));
    const j = await one('select * from jobs where id=$1 for update', p.id);
    requireValue(j && p.state === j.state && p.updated === j.updated_at.toISOString(), 'stale_record');
    if (!admin && p.decision === 'reject' && ['review', 'failed', 'uncertain'].includes(j.state)) {
      await mark(ctx, j, 'rejected', 'owner_closed', null, actor);
    } else if (!admin && p.decision === 'approve' && j.state === 'review') {
      requireValue(
        !c.stopped && !g.stopped && j.proposal.version === c.version && j.proposal.gate === g.version,
        'stale_record'
      );
      await mark(ctx, j, 'approved', null, null, actor);
      await one('update jobs set due_at=clock_timestamp() where id=$1', j.id);
    } else {
      requireValue(
        p.decision === 'retry' &&
          j.state === 'failed' &&
          !['customer_requested_help', 'no_approved_answer', 'image_needs_review'].includes(j.reason),
        'invalid_request'
      );
      if (j.kind === 'inbound') {
        // A retry after a policy change must come back through owner review.
        await one('update jobs set payload=payload||$2::jsonb where id=$1', j.id, {
          ownerVersion: c.version,
          gateVersion: g.version,
          reviewOnRetry: true,
        });
      }
      await one(
        "update jobs set state='queued',proposal=null,reason=null,attempts=0,updated_at=clock_timestamp(),due_at=clock_timestamp() where id=$1",
        j.id
      );
      await audit(admin ? 'founder_retry' : 'owner_retry', j.id, {}, actor);
    }
    return { saved: true };
  }
  if (a === 'engine_photos') {
    return {
      rows: await all(`select m.id,m.caption,v.media_id is not null as indexed from public.op_product_media m
   left join visual_index v on v.media_id=m.id where not m.retired order by m.created_at desc`),
    };
  }
  if (a === 'engine_index') {
    requireValue(uuid(p.id) && Array.isArray(p.fingerprint) && p.fingerprint.length === 432);
    const row = await one(
      `insert into visual_index(workspace_id,media_id,fingerprint)
   select workspace_id,id,$2 from public.op_product_media where id=$1 and not retired
   on conflict(workspace_id,media_id) do update set fingerprint=excluded.fingerprint returning media_id`,
      p.id,
      JSON.stringify(p.fingerprint)
    );
    requireValue(row, 'stale_record');
    await audit(a, null, { media: p.id }, actor);
    return { saved: true };
  }
  requireValue(false, 'unknown_action');
}
