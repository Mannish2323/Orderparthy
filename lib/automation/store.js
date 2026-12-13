import pg from 'pg';
import { defaults } from '../../public/automation-rules.js';
import { uuid, requireValue } from './planner.js';

let shared;
export function poolFrom(env) {
  if (!env.OP_ENGINE_DATABASE_URL)
    throw Object.assign(Error('engine_unavailable'), { safe: 'engine_unavailable' });
  // A dedicated worker login, not the database owner. Require a verified TLS connection.
  const url = new URL(env.OP_ENGINE_DATABASE_URL);
  requireValue(
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
      !url.search &&
      url.username &&
      !url.username.startsWith('postgres'),
    'engine_unavailable'
  );
  if (!shared) {
    shared = new pg.Pool({
      connectionString: url.href,
      ssl: {
        rejectUnauthorized: true,
        ...(env.OP_DB_CA ? { ca: env.OP_DB_CA.replaceAll('\\n', '\n') } : {}),
      },
      max: 3,
      connectionTimeoutMillis: 4000,
      idleTimeoutMillis: 10000,
    });
    shared.on('error', () => console.error('Automation database connection interrupted'));
  }
  return shared;
}
export function connections(env) {
  const rows = JSON.parse(env.OP_CONNECTIONS || '[]');
  requireValue(
    Array.isArray(rows) &&
      rows.every(
        (r) =>
          uuid(r.workspace) &&
          ['whatsapp', 'instagram', 'gmail', 'payments'].includes(r.channel) &&
          typeof r.account === 'string' &&
          r.account.length > 0 &&
          r.account.length <= 254
      ) &&
      new Set(rows.map((r) => r.channel + ':' + r.account)).size === rows.length &&
      new Set(rows.map((r) => r.workspace + ':' + r.channel)).size === rows.length,
    'engine_unavailable'
  );
  return rows;
}
export function ready(r) {
  if (!r || r.enabled !== true) return false;
  if (r.channel === 'payments') return !!(r.keyId && r.keySecret && r.webhookSecret);
  if (r.channel === 'gmail') return !!(r.clientId && r.clientSecret && r.refreshToken);
  return !!(
    r.token &&
    r.appSecret &&
    r.verifyToken &&
    /^v\d{1,2}\.0$/.test(r.version) &&
    /^\d+$/.test(r.account)
  );
}
export const permitted = (ctx, key) => ctx.gate.features.includes(key) && ctx.ws.approved.includes(key);
export function connected(ctx, key) {
  const r = ctx.accounts[key];
  return (
    ctx.env.OP_LIVE === 'true' &&
    ready(r) &&
    permitted(ctx, key) &&
    (key === 'payments' ? ctx.control.settings.online : ctx.control.settings.channels.includes(key))
  );
}

export async function transaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role op_engine_worker');
    await client.query('set local search_path=pg_catalog,op_engine');
    await client.query("set local lock_timeout='3s'");
    await client.query("set local statement_timeout='6s'");
    const all = async (sql, ...args) => (await client.query(sql, args)).rows;
    const one = async (...args) => (await all(...args))[0];
    const result = await fn({ all, one });
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
export function runtime(pool, env = process.env) {
  const configs = connections(env);
  return async function within(w, fn) {
    requireValue(uuid(w));
    return transaction(pool, async ({ one, all }) => {
      const { ws } = await one('select op_engine.enter_workspace($1) ws', w);
      await one('insert into controls(workspace_id) values($1) on conflict do nothing', w);
      await one('insert into gates(workspace_id) values($1) on conflict do nothing', w);
      const gate = await one('select * from gates'),
        control = await one('select * from controls');
      const base = defaults();
      control.settings = {
        ...base,
        ...control.settings,
        rules: { ...base.rules, ...control.settings.rules },
      };
      const accounts = Object.fromEntries(
        configs.filter((r) => r.workspace === w).map((r) => [r.channel, r])
      );
      const business = async (a, p = {}) =>
        (await one('select op_engine.business_command($1,$2) result', a, p)).result;
      const thread = (id) => one('select * from threads where id=$1', id);
      const audit = (action, job = null, detail = {}, actor = null) =>
        one(
          'insert into audit(workspace_id,job_id,actor,action,detail) values($1,$2,$3,$4,$5)',
          w,
          job,
          actor,
          action,
          detail
        );
      async function enqueue(kind, dedupe, payload = {}, t = null, delay = 0) {
        return one(
          `insert into jobs(workspace_id,kind,dedupe,payload,thread_id,epoch,due_at)
     values($1,$2,$3,$4,$5,$6,clock_timestamp()+($7::int * interval '1 minute'))
     on conflict(workspace_id,dedupe) do nothing returning id`,
          w,
          kind,
          dedupe,
          payload,
          t?.id,
          t?.epoch,
          delay
        );
      }
      return fn({ one, all, w, ws, gate, control, accounts, env, business, thread, audit, enqueue });
    });
  };
}
export async function mark(ctx, j, state, reason = null, proposal = null, actor = null) {
  await ctx.one(
    `update jobs set state=$2,reason=$3,proposal=coalesce($4,proposal),updated_at=clock_timestamp(),
  lease=null where id=$1`,
    j.id,
    state,
    reason,
    proposal
  );
  await ctx.audit(state, j.id, { kind: j.kind, reason }, actor);
}
export async function takeover(ctx, t, human, reason, actor = null) {
  await ctx.one(
    'update threads set human=$2,epoch=epoch+1,updated_at=clock_timestamp() where id=$1',
    t.id,
    human
  );
  await ctx.one(
    `update jobs set state='skipped',reason='conversation_changed',updated_at=clock_timestamp()
  where thread_id=$1 and kind not in ('payment','invoice') and state in ('queued','review','approved')`,
    t.id
  );
  await ctx.audit(human ? 'takeover' : 'resumed', null, { thread: t.id, reason }, actor);
}

export async function ingest(ctx, m) {
  const { one, w, business, enqueue } = ctx;
  const { channel, account, contact } = m;
  requireValue(connected(ctx, channel) && ctx.accounts[channel].account === account, 'feature_locked');
  requireValue(
    m.id &&
      contact &&
      contact.length <= 254 &&
      m.id.length <= 512 &&
      typeof m.text === 'string' &&
      m.text.length <= 4000
  );
  const source = JSON.stringify([channel, account, m.id]);
  if (await one('select id from messages where source_key=$1', source)) return { duplicate: true };
  let t = await one(
    'select * from threads where channel=$1 and account=$2 and contact=$3',
    channel,
    account,
    contact
  );
  const when = new Date(Math.min(Date.now(), m.time));
  requireValue(Number.isFinite(+when));
  if (!t) {
    const customer = await business('customer_save', {
      id: crypto.randomUUID(),
      name: (m.name?.trim() || contact).slice(0, 120),
      phone: channel === 'whatsapp' ? contact : null,
      email: channel === 'gmail' ? contact : null,
    });
    t = await one(
      `insert into threads(workspace_id,channel,account,contact,customer_id,last_in)
   values($1,$2,$3,$4,$5,$6) returning *`,
      w,
      channel,
      account,
      contact,
      customer.id,
      when
    );
  }
  const message = await one(
    `insert into messages(workspace_id,thread_id,source_key,direction,body,photo,fingerprint,provider_id,created_at)
  values($1,$2,$3,'in',$4,$5,$6,$7,$8) returning id`,
    w,
    t.id,
    source,
    m.text,
    m.photo,
    JSON.stringify(m.fingerprint ?? null),
    m.id,
    when
  );
  await one(
    'update threads set updated_at=clock_timestamp(),last_in=greatest(last_in,$2) where id=$1',
    t.id,
    when
  );
  const command = m.text.trim().toLowerCase();
  if (['stop', 'unsubscribe'].includes(command)) {
    await one('update threads set opted_out=true,followups=false where id=$1', t.id);
    await takeover(ctx, t, true, 'opted_out');
  } else if (m.untrusted || +when < Date.now() - 86400000) {
    await takeover(ctx, t, true, 'message_requires_review');
  } else if (['start', 'reminders on', 'reminders off'].includes(command)) {
    if (when >= t.last_in) {
      await one(
        'update threads set opted_out=case when $2 then false else opted_out end,followups=$3 where id=$1',
        t.id,
        command === 'start',
        command === 'reminders on'
      );
      await ctx.audit('customer_preferences', null, { message: message.id, command });
    }
  } else if (
    !t.human &&
    !t.opted_out &&
    !ctx.control.stopped &&
    !ctx.gate.stopped &&
    ctx.control.mode !== 'manual'
  ) {
    await enqueue(
      'inbound',
      'in:' + message.id,
      { message: message.id, ownerVersion: ctx.control.version, gateVersion: ctx.gate.version },
      t
    );
  }
  return { thread: t.id, message: message.id };
}
export async function receipt(ctx, p) {
  const result = await ctx.one(
    `insert into receipts(workspace_id,payment_id,link_id,reference,amount,currency)
 values($1,$2,$3,$4,$5,$6) on conflict do nothing returning payment_id`,
    ctx.w,
    p.id,
    p.link,
    p.reference,
    p.amount,
    p.currency
  );
  if (!result) return { duplicate: true };
  await ctx.enqueue('payment', 'pay:' + p.id, { payment: p.id });
  return { accepted: true };
}
