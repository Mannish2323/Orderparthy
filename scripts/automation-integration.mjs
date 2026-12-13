// Run only on a disposable local database with the migrations installed.
// Real SQL, RLS, transaction savepoints and provider-shaped fixtures. No network I/O.
import pg from 'pg';
import assert from 'node:assert/strict';
import { defaults, FEATURES, CHANNELS } from '../public/automation-rules.js';
import { runtime, ingest, receipt } from '../lib/automation/store.js';
import { drain } from '../lib/automation/worker.js';
import { command } from '../lib/automation/commands.js';
import { localTime } from '../lib/automation/planner.js';
import { webhookApi, automationApi, workerApi } from '../lib/automation/http.js';
import { createHmac } from 'node:crypto';

assert.ok(
  ['localhost', '127.0.0.1', '::1'].includes(process.env.PGHOST) || process.env.PGHOST?.startsWith('/'),
  'Set PGHOST to a local development database'
);
const db = new pg.Client();
await db.connect();
const query = (sql, ...args) => db.query(sql, args);
const single = async (...args) => (await query(...args)).rows[0];
const id = () => crypto.randomUUID();
const owner = id(),
  other = id(),
  prod = id(),
  founder = id();
const auth = async (user) => {
  await query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    user,
    JSON.stringify({ sub: user, session_id: user, is_anonymous: false, role: 'authenticated' })
  );
};
const rpc = async (a, p) => (await single('select public.orderparthy_owner_command($1,$2) x', a, p)).x;
const fixtures = async (user) => {
  await query(
    'insert into auth.users(id,email,email_confirmed_at,is_anonymous) values($1,$2,now(),false)',
    user,
    user + '@example.invalid'
  );
  await query(
    'insert into auth.sessions(id,user_id,created_at,updated_at) values($1,$2,now(),now())',
    user,
    user
  );
  await auth(user);
  return (await rpc('setup', { name: 'Test studio', owner_name: 'Test owner', category: 'Retail' })).workspace
    .id;
};
// One outer rollback for the entire suite, one savepoint per worker transaction.
const pool = {
  connect: async () => ({
    query: async (sql, args) => {
      if (sql === 'begin') return query('savepoint worker_tx');
      if (sql === 'rollback') return query('rollback to worker_tx');
      if (sql === 'commit') {
        await query('reset role');
        await query('set local search_path=public');
        return query('release worker_tx');
      }
      return db.query(sql, args);
    },
    release() {},
  }),
};
await query('begin');
try {
  const w = await fixtures(owner);
  assert.equal((await single('select public.orderparthy_engine_identity(false) as x')).x.workspace, w);
  assert.equal(
    (await single("select has_schema_privilege('authenticated','op_engine','usage') as x")).x,
    false
  );
  await rpc('product_save', {
    id: prod,
    sku: 'BLUE',
    name: 'Blue shirt',
    unit_price_minor: 12500,
    available_stock: 5,
    automation_limit: 3,
  });
  await query("select public.orderparthy_control_command('knowledge_save',$1)", {
    expected_version: 0,
    entries: [{ topic: 'hours', question: 'When are you open?', answer: 'From 10 to 6.' }],
  });
  await query("select public.orderparthy_control_command('knowledge_publish',$1)", {
    expected_version: 1,
    confirmed: true,
  });
  const v = await fixtures(other);
  await query("update orderparthy_private.platform_requirements set decision='approved'");
  const account = '1234567',
    channel = 'whatsapp',
    contact = '9123456789';
  const env = {
    OP_LIVE: 'true',
    OP_CONNECTIONS: JSON.stringify([
      {
        workspace: w,
        channel,
        account,
        appSecret: 'test-meta',
        verifyToken: 'test-verify',
        token: 'fixture',
        version: 'v23.0',
        enabled: true,
      },
      {
        workspace: w,
        channel: 'payments',
        account: 'merchant-test',
        keyId: 'test',
        keySecret: 'test',
        webhookSecret: 'test-pay',
        enabled: true,
      },
    ]),
  };
  const within = runtime(pool, env),
    run = (fn) => within(w, fn);
  const one = (...args) => run((c) => c.one(...args));
  const asOwner = (a, p = {}) =>
    run((ctx) => command(ctx, 'engine_' + a, p, { workspace: w, actor: owner, founder: false }));
  const asFounder = (a, p = {}) =>
    run((ctx) => command(ctx, 'founder_' + a, p, { workspace: null, actor: founder, founder: true }));
  const settings = defaults();
  settings.open = '00:00';
  settings.close = '23:59';
  settings.issuer = 'Test issuer';
  settings.channels = CHANNELS;
  for (const r of Object.values(settings.rules)) {
    r.enabled = true;
    r.hours = false;
  }
  await asFounder('save', {
    features: FEATURES,
    model: 'local',
    daily_limit: 20,
    stopped: false,
    version: 0,
    confirmed: true,
  });
  const save = async (mode) =>
    asOwner('save', { settings, mode, confirmed: true, version: (await asOwner('get')).control.version });
  const send = (text, from = contact, key = id()) =>
    run((ctx) => ingest(ctx, { id: key, channel, account, contact: from, text, time: Date.now() }));
  const outgoing = [];
  let fail;
  const io = {
    deliver: async (op) => {
      if (fail) throw fail;
      if (op.type === 'payment_link')
        return { url: 'https://rzp.io/example', link: 'plink_' + op.plan.order };
      if (op.type === 'classify') return { index: 0, cost: 2, tokens: 50 };
      outgoing.push(op.text);
      return { id: id() };
    },
  };
  const work = () => drain(within, w, io);
  const hook = webhookApi({ pool, env });
  const post = (data, key, pay = false) => {
    const body = JSON.stringify(data),
      sig = createHmac('sha256', key).update(body).digest('hex');
    return hook(
      new Request('https://example.invalid/api/webhook', {
        method: 'POST',
        body,
        headers: pay ? { 'x-razorpay-signature': sig } : { 'x-hub-signature-256': 'sha256=' + sig },
      })
    );
  };
  await save('manual');
  const cronSecret = id();
  const worker = workerApi({ pool, env: { ...env, CRON_SECRET: cronSecret } });
  const workerRequest = (path, authorized = true) => worker(new Request('https://example.invalid/api/worker' + path, {
    headers: authorized ? { authorization: 'Bearer ' + cronSecret } : {},
  }));
  assert.equal((await workerRequest('?health=1', false)).status, 403);
  const unstarted = await workerRequest('?health=1');
  assert.equal(unstarted.status, 503);
  assert.equal((await unstarted.json()).last_completed_at, null);
  assert.equal((await workerRequest('')).status, 200);
  const healthy = await workerRequest('?health=1');
  assert.equal(healthy.status, 200);
  assert.ok((await healthy.json()).last_success_at);
  assert.equal((await single("select has_function_privilege('authenticated','op_engine.scheduler_health()','execute') as allowed")).allowed, false);
  const data = {
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: account },
              messages: [
                {
                  type: 'text',
                  from: contact,
                  id: 'test-1',
                  text: { body: 'Hi' },
                  timestamp: Math.floor(Date.now() / 1000),
                },
              ],
            },
          },
        ],
      },
    ],
  };
  assert.equal((await post(data, 'wrong')).status, 403);
  assert.equal((await post(data, 'test-meta')).status, 200);
  assert.equal((await post(data, 'test-meta')).status, 200);
  await work();
  assert.equal(outgoing.length, 0);
  assert.equal((await one('select count(*)::int n from messages')).n, 1);
  assert.equal((await within(v, (c) => c.one('select count(*)::int n from messages'))).n, 0);
  const api = automationApi({
    pool,
    env: {
      ...env,
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    },
    fetchImpl: async () => Response.json({ workspace: w, actor: owner, founder: false }),
  });
  const res = await api(
    new Request('https://example.invalid/api/automation', {
      method: 'POST',
      headers: {
        origin: 'https://example.invalid',
        'content-type': 'application/json',
        cookie: '__Host-op_access=fixture',
      },
      body: JSON.stringify({ action: 'engine_threads', payload: { workspace: v } }),
    })
  );
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.rows.length, 1);
  console.log('PASS signed ingestion, deduplication, manual mode and tenant isolation');
  await save('assisted');
  await send('When are you open?');
  await work();
  const review = (await asOwner('queue')).rows[0];
  assert.equal(review.state, 'review');
  assert.equal(review.proposal.text, 'From 10 to 6.');
  assert.equal(outgoing.length, 0);
  const approve = (j) =>
    asOwner('decide', {
      id: j.id,
      state: j.state,
      decision: 'approve',
      updated: j.updated_at.toISOString(),
      confirmed: true,
    });
  await approve(review);
  await assert.rejects(() => approve(review), /stale_record/);
  await work();
  assert.equal(outgoing.at(-1), 'From 10 to 6.');
  await send('When are you open?');
  await work();
  const rejected = (await asOwner('queue')).rows[0];
  const sentBeforeRejection = outgoing.length;
  await asOwner('decide', {
    id: rejected.id,
    state: rejected.state,
    updated: rejected.updated_at.toISOString(),
    decision: 'reject',
    confirmed: true,
  });
  await assert.rejects(() => approve(rejected), /stale_record/);
  await work();
  assert.equal(outgoing.length, sentBeforeRejection);
  await send('QUOTE BLUE 2');
  await work();
  const rev = (await asOwner('queue')).rows[0];
  await approve(rev);
  await save('automatic');
  await work();
  assert.equal((await one('select reason from jobs where id=$1', rev.id)).reason, 'approval_stale');
  console.log('PASS published knowledge, assisted approval, replay protection and stale policy');
  await send('REMINDERS ON');
  const quote = async (qty) => {
    await send('QUOTE BLUE ' + qty);
    await work();
    assert.match(outgoing.at(-1), /CONFIRM /);
    return outgoing.at(-1).match(/CONFIRM ([A-F0-9]+)/)[1];
  };
  const code = await quote(2);
  await send('CONFIRM ' + code, '9000000000');
  await work();
  assert.equal((await one('select count(*)::int n from sales')).n, 0);
  await send('CONFIRM ' + code);
  await send('CONFIRM ' + code);
  await work();
  assert.equal((await one('select count(*)::int n from sales')).n, 1);
  const first = await one('select * from public.op_orders');
  assert.equal(first.total_minor, '25000');
  assert.equal(
    (await one('select automation_reserved_qty from public.op_products')).automation_reserved_qty,
    '2'
  );
  await send('QUOTE BLUE 2');
  await work();
  assert.match(outgoing.at(-1), /unavailable/);
  await one("update jobs set due_at=now() where kind='reminder'");
  await work();
  assert.match(outgoing.at(-1), /due before/);
  await auth(owner);
  await rpc('collection_add', {
    id: id(),
    order_id: first.id,
    amount_minor: 25000,
    method: 'cash',
    confirmed: true,
  });
  await work();
  assert.equal((await one('select invoice from sales')).invoice.total, '25000');
  console.log('PASS buyer-bound quote, one reservation, stock cap, reminders and invoice');
  settings.online = true;
  settings.deliveryFee = 1500;
  await save('automatic');
  await send('QUOTE BLUE 1 SHIP 12 Hill Street');
  await work();
  const second = outgoing.at(-1).match(/CONFIRM ([A-F0-9]+)/)[1];
  await send('CONFIRM ' + second);
  await work();
  const sale = await one('select * from sales where link_id is not null');
  assert.ok(sale);
  assert.equal(
    (await one('select payment_preference from public.op_orders where id=$1', sale.order_id))
      .payment_preference,
    'online'
  );
  const pay = {
    id: 'pay_Test',
    link: sale.link_id,
    reference: sale.order_id,
    amount: 14000,
    currency: 'INR',
  };
  await run((ctx) => receipt(ctx, { ...pay, id: 'pay_bad', currency: 'USD' }));
  await work();
  assert.equal(
    (await one('select received_minor from public.op_orders where id=$1', sale.order_id)).received_minor,
    '0'
  );
  const event = {
    account_id: 'merchant-test',
    event: 'payment_link.paid',
    payload: {
      payment: {
        entity: { id: pay.id, status: 'captured', captured: true, amount: pay.amount, currency: 'INR' },
      },
      payment_link: {
        entity: {
          id: pay.link,
          reference_id: pay.reference,
          status: 'paid',
          amount: pay.amount,
          amount_paid: pay.amount,
          currency: 'INR',
        },
      },
    },
  };
  assert.equal((await post(event, 'test-pay', true)).status, 200);
  assert.equal((await post(event, 'test-pay', true)).status, 200);
  await work();
  assert.equal(
    (await one('select received_minor from public.op_orders where id=$1', sale.order_id)).received_minor,
    '14000'
  );
  assert.equal(
    (await one('select evidence from public.op_collections where order_id=$1', sale.order_id)).evidence,
    'provider_verified'
  );
  assert.equal((await one('select count(*)::int n from public.op_collections')).n, 2);
  await asOwner('tracking', { order: sale.order_id, confirmed: true, tracking: 'Ship 123456' });
  for (const [from, to] of [
    ['accepted', 'preparing'],
    ['preparing', 'ready'],
    ['ready', 'dispatched'],
  ]) {
    await auth(owner);
    await rpc('order_status', { order_id: sale.order_id, status: to, expected_status: from });
  }
  await work();
  assert.match(outgoing.at(-1), /Ship 123456/);
  console.log('PASS online link, signed exact payment, mismatch, replay, fulfilment and tracking');
  const tomorrow = localTime(Date.now() + 86400000).slice(0, 10);
  await send('BOOK ' + tomorrow + ' 10:30');
  await send('BOOK ' + tomorrow + ' 10:30', '9000000000');
  await work();
  assert.equal((await one('select count(*)::int n from bookings')).n, 1);
  assert.match(outgoing.at(-1), /already booked/);
  await send('I have a complaint');
  await work();
  const t = await one('select * from threads where contact=$1', contact);
  assert.equal(t.human, true);
  const n = outgoing.length;
  await send('Hi');
  await work();
  assert.equal(outgoing.length, n);
  await asOwner('send', { id: t.id, request: id(), text: 'I can help.' });
  await work();
  assert.equal(outgoing.at(-1), 'I can help.');
  await asOwner('takeover', { id: t.id, epoch: t.epoch, human: false });
  await asFounder('stop', { confirmed: true, stopped: true });
  await send('Hi');
  await work();
  assert.equal(outgoing.length, n + 1);
  await asFounder('stop', { confirmed: true, version: 2, stopped: false });
  await work();
  fail = Object.assign(Error('rate'), { retry: true, rejected: true });
  await send('Hi');
  await work();
  assert.ok(await one("select id from jobs where reason='provider_rate_limit' and state='queued'"));
  fail = Error('timeout');
  await one("update jobs set due_at=now() where reason='provider_rate_limit'");
  await work();
  assert.ok(await one("select id from jobs where state='uncertain'"));
  fail = null;
  const before = outgoing.length;
  await work();
  assert.equal(outgoing.length, before);
  await run((ctx) => ctx.enqueue('summary', 'test-summary', { day: localTime(Date.now()).slice(0, 10) }));
  await work();
  assert.equal((await one('select snapshot from reports')).snapshot.orders, 2);
  console.log('PASS appointment contention, handover, stop, retry, ambiguous delivery and daily summary');
  // Evidence that arrived after expiry is retained but cannot consume returned inventory.
  await auth(owner);
  const lateProduct = id();
  await rpc('product_save', {
    id: lateProduct,
    sku: 'LATE',
    name: 'Test book',
    unit_price_minor: 700,
    available_stock: 1,
  });
  const lateQuote = async () => {
    await send('QUOTE LATE 1');
    await work();
    return outgoing.at(-1).match(/CONFIRM ([A-F0-9]+)/)[1];
  };
  const expired = await lateQuote();
  await one("update quotes set expires_at=clock_timestamp()-interval '1 minute' where code=$1", expired);
  await send('CONFIRM ' + expired);
  await work();
  assert.equal((await one('select count(*)::int n from sales')).n, 2);
  const valid = await lateQuote();
  await send('CONFIRM ' + valid);
  await work();
  const late = await one('select s.* from sales s join quotes q on q.id=s.quote_id where q.code=$1', valid);
  await query(
    "update public.op_orders set reservation_expires_at=clock_timestamp()-interval '1 minute' where id=$1",
    late.order_id
  );
  await run((ctx) =>
    receipt(ctx, {
      id: 'pay_late',
      reference: late.order_id,
      link: late.link_id,
      amount: 700,
      currency: 'INR',
    })
  );
  await work();
  assert.equal((await one('select state from receipts where payment_id=$1', 'pay_late')).state, 'review');
  assert.equal(
    (await one('select available_stock from public.op_products where id=$1', lateProduct)).available_stock,
    '1'
  );
  assert.equal(
    (await one('select status from public.op_orders where id=$1', late.order_id)).status,
    'cancelled'
  );
  assert.equal((await one('select count(*)::int n from public.op_collections')).n, 2);
  console.log('PASS expired quote, returned stock and late captured money held for reconciliation');
  // Takeover must cancel old replies, including work from an approved proposal.
  const sent = outgoing.length;
  const chat = await send('Hi');
  await drain(within, w, io, { limit: 1 });
  const pending = await one('select * from threads where id=$1', chat.thread);
  await asOwner('takeover', { id: chat.thread, human: true, epoch: pending.epoch });
  await work();
  assert.equal(outgoing.length, sent);
  await asOwner('takeover', { id: chat.thread, human: false, epoch: pending.epoch + 1 });
  await send('QUOTE LATE 1');
  await drain(within, w, io, { limit: 1 });
  await auth(owner);
  await rpc('product_save', {
    id: lateProduct,
    version: Number((await one('select version from public.op_products where id=$1', lateProduct)).version),
    sku: 'LATE',
    name: 'Test book',
    unit_price_minor: 900,
    on_hand_qty: 1,
  });
  await work();
  assert.ok(await one("select id from jobs where reason='response_stale'"));
  assert.equal(outgoing.length, sent);
  await send('STOP');
  await work();
  assert.equal((await one('select opted_out from threads where id=$1', chat.thread)).opted_out, true);
  await assert.rejects(
    () => asOwner('send', { id: chat.thread, text: 'unwanted', request: id() }),
    /feature_locked/
  );
  await run((ctx) =>
    ingest(ctx, {
      channel,
      account,
      contact,
      id: id(),
      time: Date.now(),
      text: 'START',
      untrusted: true,
    })
  );
  assert.equal((await one('select opted_out from threads where id=$1', chat.thread)).opted_out, true);
  console.log('PASS takeover cancels queued work, live price check before send and customer opt-out');
  env.OP_AI_KEY = 'mock';
  env.OP_AI_RESERVE_MINOR = '4';
  await asFounder('save', {
    features: FEATURES,
    model: 'openai/gpt-4.1-mini',
    daily_limit: 4,
    stopped: false,
    version: 3,
    confirmed: true,
  });
  settings.useAI = true;
  await save('automatic');
  await send('What time does the store open?', '9888888888');
  await work();
  assert.equal((await one('select count(*)::int n from usage')).n, 1);
  assert.equal(outgoing.at(-1), 'From 10 to 6.');
  await send('Can I ask something else?', '9888888888');
  await work();
  assert.equal((await one('select count(*)::int n from usage')).n, 1);
  assert.ok(await one("select id from jobs where reason='budget_exhausted'"));
  const summary = await asFounder('get');
  assert.equal(summary.usage.budget_used, '2');
  assert.equal(summary.usage.tokens, '50');
  console.log('PASS constrained FAQ model, usage accounting and hard reservation check');

  const liveChat = await send('Hi', '9777777777');
  await work();
  const liveThread = await one('select epoch from threads where id=$1', liveChat.thread);
  await asOwner('takeover', { id: liveChat.thread, epoch: liveThread.epoch, human: true });
  const abandonedRequest = id();
  await asOwner('send', { id: liveChat.thread, request: abandonedRequest, text: 'One reply only.' });
  let transactions = 0;
  const interrupted = (workspace, fn) => {
    if (++transactions === 3) throw Error('simulated worker exit before finalization');
    return within(workspace, fn);
  };
  const sentBeforeExit = outgoing.length;
  await assert.rejects(() => drain(interrupted, w, io, { limit: 1, tick: false }), /simulated worker exit/);
  assert.equal(outgoing.length, sentBeforeExit + 1);
  const abandoned = await one('select id,state from jobs where dedupe=$1', 'owner:' + abandonedRequest);
  assert.equal(abandoned.state, 'sending');
  await one("update jobs set due_at=clock_timestamp()-interval '3 minutes' where id=$1", abandoned.id);
  const pausedRequest = id();
  await asOwner('send', { id: liveChat.thread, request: pausedRequest, text: 'Queued before the pause.' });
  await one("update jobs set due_at=clock_timestamp()-interval '3 minutes' where dedupe=$1", 'owner:' + pausedRequest);
  await asFounder('stop', { confirmed: true, stopped: true });

  const manualOwner = id();
  const manualWorkspace = await fixtures(manualOwner);
  async function expiredHold(user) {
    await auth(user);
    const product = await rpc('product_save', {
      id: id(), sku: 'EXPIRES', name: 'Test reserve', unit_price_minor: 200, on_hand_qty: 1,
    });
    const customer = await rpc('customer_save', { id: id(), name: 'Test customer' });
    const order = await rpc('order_create', {
      id: id(), customer_id: customer.id, customer_version: customer.version, confirmed: true,
      source: 'walk_in', fulfilment: 'pickup', payment_preference: 'cash', delivery_fee_minor: 0,
      items: [{ product_id: product.id, version: product.version, unit_price_minor: 200, quantity: 1 }],
    });
    await query("update public.op_orders set reservation_expires_at=clock_timestamp()-interval '3 minutes' where id=$1", order.id);
    return { order: order.id, product: product.id };
  }
  const manualHold = await expiredHold(manualOwner);
  const pausedHold = await expiredHold(owner);
  assert.equal(await single('select 1 from op_engine.controls where workspace_id=$1', manualWorkspace), undefined);
  const beforeSweep = await workerRequest('?health=1');
  assert.equal(beforeSweep.status, 503);
  const backlog = await beforeSweep.json();
  assert.ok(backlog.oldest_due_seconds >= 120);
  assert.ok(backlog.oldest_expired_hold_seconds >= 120);
  assert.equal((await single('select status from public.op_orders where id=$1', manualHold.order)).status, 'accepted');

  assert.equal((await workerRequest('')).status, 200);
  assert.equal((await workerRequest('')).status, 200);
  for (const { order, product } of [manualHold, pausedHold]) {
    assert.equal((await single('select status from public.op_orders where id=$1', order)).status, 'cancelled');
    assert.equal((await single('select available_stock from public.op_products where id=$1', product)).available_stock, '1');
  }
  assert.equal((await one('select state from jobs where id=$1', abandoned.id)).state, 'uncertain');
  assert.equal((await one('select state from jobs where dedupe=$1', 'owner:' + pausedRequest)).state, 'queued');
  const afterSweep = await workerRequest('?health=1');
  assert.equal(afterSweep.status, 503);
  const health = await afterSweep.json();
  assert.ok(health.last_success_at);
  assert.equal(health.oldest_expired_hold_seconds, null);
  assert.equal(health.oldest_due_seconds, null);
  assert.ok(health.failed_jobs > 0);
  assert.ok(health.uncertain_jobs >= 2);
  assert.equal(outgoing.length, sentBeforeExit + 1);
  console.log('PASS scheduler heartbeat, stopped and manual inventory expiry, and abandoned dispatch without replay');
} finally {
  await query('rollback');
  await db.end();
}
