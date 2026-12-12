import { isDeepStrictEqual } from 'node:util';
import { randomBytes } from 'node:crypto';
import { money, orderRef } from '../../public/workspace-core.js';
import { available, localTime, planMessage, policy } from './planner.js';
import { connected, mark, permitted, takeover } from './store.js';

const fresh = (o) =>
  o &&
  o.status === 'accepted' &&
  Number(o.received_minor) === 0 &&
  o.inventory_state === 'reserved' &&
  +o.reservation_expires_at > Date.now();
const exception = (reason) => ({ error: reason });
const skip = (reason) => ({ skip: reason });
const paid = (o) => o && o.status !== 'cancelled' && Number(o.received_minor) === Number(o.total_minor);

export async function inspectMessage(ctx, m, t) {
  const { all, one, control, ws } = ctx;
  const visuals = m.fingerprint
    ? await all(
        `select v.fingerprint,m.group_id from visual_index v join public.op_product_media m on m.id=v.media_id where not m.retired`
      )
    : [];
  const products = await all(
    `select id,name,sku,variant,unit_price_minor,automation_available_qty,selling_unit,active,min_order_qty,max_order_qty,quantity_step,catalogue_group_id
 from public.op_products where active order by (sku=upper(split_part(trim($1),' ',2))) desc,
 (position(lower(sku) in lower($1))>0) desc,(catalogue_group_id=any($2::uuid[])) desc,
 (position(lower(name) in lower($1))>0) desc,sku limit 500`,
    m.body,
    visuals.map((v) => v.group_id)
  );
  const plan = planMessage({
    body: m.body,
    fingerprint: m.fingerprint,
    visuals,
    products,
    facts: ws.facts,
    settings: control.settings,
    suggestion: m.suggestion,
  });
  if (plan.intent === 'order_status' && t) {
    const order = await one(
      `select o.order_number,o.status,o.received_minor,o.total_minor,s.tracking from sales s join public.op_orders o on o.id=s.order_id
   where s.thread_id=$1 order by o.created_at desc limit 1`,
      t.id
    );
    if (!order) return { key: 'complaint', intent: 'handover', reason: 'no_matching_order' };
    plan.text = `${orderRef(order.order_number)} · ${order.status}${order.status === 'cancelled' ? '' : paid(order) ? ' · Paid' : ' · Payment due'}${order.tracking && order.status === 'dispatched' ? ' · ' + order.tracking : ''}`;
  }
  if (plan.key === 'order') {
    const q = await one('select * from quotes where code=$1 and thread_id=$2', plan.code, t?.id);
    if (!q || q.accepted_at || +q.expires_at <= Date.now()) return exception('quote_invalid_or_expired');
    const s = q.snapshot;
    const p = await one('select * from public.op_products where id=$1', s.product_id);
    if (
      !available(p, s.qty) ||
      p.sku !== s.sku ||
      p.variant !== s.variant ||
      p.name !== s.name ||
      p.selling_unit !== s.unit ||
      Number(p.unit_price_minor) !== s.unit_price_minor ||
      s.online !== control.settings.online ||
      (s.address && s.fee !== control.settings.deliveryFee)
    )
      return exception('price_or_stock_changed');
    if (
      s.online &&
      (!connected(ctx, 'payments') ||
        !control.settings.rules.payment_link.enabled ||
        !control.settings.rules.payment.enabled)
    )
      return exception('gateway_unavailable');
    if (s.address && t.channel === 'instagram') return exception('delivery_contact_required');
    return {
      ...plan,
      id: q.id,
      snapshot: s,
      text: `Reserve ${s.qty} × ${s.sku} for ${money(s.total)} · ${s.address || 'Pickup'}`,
    };
  }
  if (plan.key === 'booking' && (await one('select slot from bookings where slot=$1', plan.slot)))
    return {
      key: 'reply',
      intent: 'slot_unavailable',
      text: 'That slot is already booked. Please choose another time.',
    };
  return plan;
}
export async function report(ctx, day) {
  return ctx.one(
    `select $1::date::text as day,
 (select count(*)::int from public.op_orders where status<>'cancelled' and (created_at at time zone 'Asia/Kolkata')::date=$1::date) as orders,
 (select coalesce(sum(total_minor),0) from public.op_orders where status<>'cancelled' and (created_at at time zone 'Asia/Kolkata')::date=$1::date) as booked,
 (select coalesce(sum(amount_minor),0) from public.op_collections where (created_at at time zone 'Asia/Kolkata')::date=$1::date) as collected,
 (select coalesce(sum(total_minor-received_minor),0) from public.op_orders where status<>'cancelled') as outstanding,
 (select count(*)::int from bookings where (created_at at time zone 'Asia/Kolkata')::date=$1::date) as bookings,
 (select count(*)::int from threads where human) as handovers`,
    day
  );
}
async function prepare(ctx, j, t) {
  const { one, control, ws } = ctx,
    p = j.payload;
  if (j.kind === 'inbound') {
    const m = await one(
      "select * from messages where id=$1 and thread_id=$2 and direction='in'",
      p.message,
      t.id
    );
    if (!m) return exception('message_missing');
    const plan = await inspectMessage(
      ctx,
      { ...m, suggestion: p.revision === ws.facts.revision ? p.suggestion : undefined },
      t
    );
    await one('update messages set intent=$2 where id=$1', m.id, plan.intent || plan.error);
    if (
      plan.reason === 'no_approved_answer' &&
      p.suggestion === undefined &&
      control.settings.useAI &&
      ws.facts.entries?.length &&
      permitted(ctx, 'ai_gateway') &&
      ctx.gate.model !== 'local' &&
      ctx.env.OP_AI_KEY &&
      ['execute', 'review'].includes(policy(ctx, 'reply', t)) &&
      connected(ctx, t.channel)
    ) {
      return {
        key: 'reply',
        classify: true,
        body: m.body,
        revision: ws.facts.revision,
        questions: ws.facts.entries.map((e) => e.question),
      };
    }
    return plan;
  }
  if (j.kind === 'summary') {
    const snapshot = await report(ctx, p.day);
    return {
      key: 'summary',
      snapshot,
      text: `${p.day} · ${snapshot.orders} orders · ${money(snapshot.collected)} collected`,
    };
  }
  if (j.kind === 'payment') {
    const r = await one('select * from receipts where payment_id=$1', p.payment);
    const sale = await one('select * from sales where link_id=$1', r.link_id);
    const o = sale && (await one('select * from public.op_orders where id=$1', sale.order_id));
    if (
      !o ||
      r.reference !== o.id ||
      o.payment_preference !== 'online' ||
      r.currency !== 'INR' ||
      Number(o.total_minor) !== Number(r.amount) ||
      !fresh(o)
    )
      return exception('reconcile_payment');
    return {
      key: 'payment',
      order: o.id,
      amount: Number(r.amount),
      payment: r.payment_id,
      text: `Record ${money(r.amount)} for ${orderRef(o.order_number)} · ${r.payment_id}`,
    };
  }
  if (j.kind === 'followup') {
    const q = await one('select * from quotes where id=$1 and thread_id=$2', p.quote, t.id);
    if (!q || q.accepted_at || +q.expires_at <= Date.now()) return skip('quote_closed');
    return {
      key: 'followup',
      text: `Still interested in quote ${q.code}? Reply CONFIRM ${q.code} to reserve before the quote expires. Send STOP to opt out.`,
    };
  }
  const o = await one(
    `select o.*,s.link_url,s.tracking,s.invoice,s.thread_id from public.op_orders o join sales s on o.id=s.order_id where o.id=$1`,
    p.order
  );
  if (!o) return skip('unlinked_order');
  const ref = orderRef(o.order_number);
  if (j.kind === 'order_reserved') {
    if (!fresh(o) || o.payment_preference !== 'online' || o.link_url) return skip('link_not_needed');
    if (!connected(ctx, 'payments')) return exception('gateway_unavailable');
    return {
      key: 'payment_link',
      order: o.id,
      amount: Number(o.total_minor),
      expires: Math.floor(+o.reservation_expires_at / 1000),
      text: `Create a ${money(o.total_minor)} payment link for ${ref}`,
    };
  }
  if (j.kind === 'reminder') {
    if (!fresh(o)) return skip('balance_closed');
    return {
      key: 'reminder',
      text: `${ref} · ${money(o.total_minor)} due before ${localTime(o.reservation_expires_at).slice(11, 16)} IST. ${o.link_url || 'Please contact the shop to pay.'} Send STOP to opt out.`,
    };
  }
  if (j.kind === 'collection_recorded') {
    if (!paid(o) || o.invoice) return skip('invoice_not_needed');
    const items = await ctx.all(
      'select sku,name,variant,quantity,unit_price_minor,line_total_minor from public.op_order_items where order_id=$1 order by sku',
      o.id
    );
    const invoice = {
      number: 'INV-' + ref,
      issuer: control.settings.issuer,
      customer: o.customer_name,
      items,
      fee: o.delivery_fee_minor,
      total: o.total_minor,
      currency: 'INR',
      order: ref,
    };
    return {
      key: 'invoice',
      invoice,
      text: `Non-tax invoice ${invoice.number} · ${invoice.issuer}\n${items.map((i) => i.quantity + ' × ' + i.sku + ' · ' + money(i.line_total_minor)).join('\n')}\nDelivery ${money(invoice.fee)} · Paid ${money(invoice.total)}`,
    };
  }
  if (j.kind === 'order_dispatched') {
    if (o.status !== 'dispatched') return skip('no_longer_dispatched');
    if (!o.tracking) return exception('tracking_required');
    return { key: 'tracking', text: `${ref} dispatched. Tracking reference · ${o.tracking}` };
  }
  if (j.kind === 'order_completed' || j.kind === 'order_cancelled') {
    if ('order_' + o.status !== j.kind) return skip('status_changed');
    return {
      key: 'tracking',
      text: `${ref} · ${o.status === 'completed' ? 'Fulfilment complete. Thank you.' : 'Reservation cancelled.'}`,
    };
  }
  return exception('unknown_event');
}
async function apply(ctx, j, t, plan) {
  const { one, w, enqueue, business, control } = ctx,
    s = control.settings;
  let text = plan.text,
    order = j.payload.order,
    quote;
  if (plan.key === 'quote') {
    if (
      plan.snapshot.online &&
      (!connected(ctx, 'payments') || !s.rules.payment_link.enabled || !s.rules.payment.enabled)
    )
      return mark(ctx, j, 'failed', 'gateway_unavailable');
    const code = randomBytes(5).toString('hex').toUpperCase();
    const q = await one(
      `insert into quotes(workspace_id,thread_id,code,snapshot,expires_at) values($1,$2,$3,$4,clock_timestamp()+interval '24 hours') returning *`,
      w,
      t.id,
      code,
      plan.snapshot
    );
    text += `\nQuote ${code} is valid for 24 hours. Reply CONFIRM ${code} to reserve.`;
    quote = q.id;
    if (t.followups && s.rules.followup.enabled)
      await enqueue('followup', 'follow:' + q.id, { quote: q.id }, t, s.followupMinutes);
  } else if (plan.key === 'order') {
    const x = plan.snapshot;
    const pr = await one('select version from public.op_products where id=$1', x.product_id);
    const c = await one('select version from public.op_customers where id=$1', t.customer_id);
    await one(
      'update quotes set accepted_at=clock_timestamp(),evidence=$1 where id=$2',
      j.payload.message,
      plan.id
    );
    const o = await business('order_create', {
      id: plan.id,
      customer_id: t.customer_id,
      customer_version: c.version,
      confirmed: true,
      allocation_channel: 'automation',
      source: 'manual_chat',
      fulfilment: x.address ? 'shipping' : 'pickup',
      delivery_address: x.address,
      delivery_fee_minor: x.fee,
      payment_preference: x.online ? 'online' : 'cash',
      items: [
        {
          product_id: x.product_id,
          version: pr.version,
          quantity: x.qty,
          unit_price_minor: x.unit_price_minor,
        },
      ],
      notes: `${t.channel} · Quote ${plan.code}`,
    });
    await one(
      'insert into sales(workspace_id,order_id,thread_id,quote_id) values($1,$2,$3,$4)',
      w,
      o.id,
      t.id,
      plan.id
    );
    await one(
      "update jobs set thread_id=$1,epoch=$2 where kind='order_reserved' and payload->>'order'=$3",
      t.id,
      t.epoch,
      o.id
    );
    order = o.id;
    text = `${orderRef(o.order_number)} reserved. Pay ${money(o.total_minor)} ${x.online ? 'online' : 'in cash'} before ${localTime(Date.parse(o.reservation_expires_at)).slice(11, 16)} IST.`;
    if (t.followups && s.rules.reminder.enabled)
      await enqueue('reminder', 'reminder:' + o.id, { order }, t, s.reminderMinutes);
  } else if (plan.key === 'booking') {
    await one(
      'insert into bookings(workspace_id,thread_id,slot,evidence) values($1,$2,$3,$4)',
      w,
      t.id,
      plan.slot,
      j.payload.message
    );
  } else if (plan.key === 'payment') {
    await one("update receipts set state='pending' where payment_id=$1 and state='review'", plan.payment);
    await business('collection_add', {
      id: j.id,
      order_id: plan.order,
      method: 'razorpay',
      amount_minor: plan.amount,
      reference: plan.payment,
      confirmed: true,
    });
    await one("update receipts set state='applied' where payment_id=$1", plan.payment);
    text = null;
  } else if (plan.key === 'invoice') {
    await one('update sales set invoice=$2 where order_id=$1', order, {
      ...plan.invoice,
      issued: new Date().toISOString(),
    });
    if (t.human || t.opted_out) text = null;
  } else if (plan.key === 'summary') {
    await one(
      'insert into reports(workspace_id,day,snapshot) values($1,$2,$3) on conflict do nothing',
      w,
      j.payload.day,
      plan.snapshot
    );
    text = null;
  }
  if (text)
    await enqueue(
      'send',
      'send:' + j.id,
      {
        text,
        key: plan.key,
        order,
        quote,
        followup: j.payload.quote,
        version: control.version,
        gate: ctx.gate.version,
        revision: plan.revision,
        origin: j.id,
        ruleMode: control.mode,
      },
      t
    );
  await mark(ctx, j, 'done', null, plan);
}
async function dispatch(ctx, j, t, operation) {
  // Durable uncertainty boundary. Never automatically resend after a timeout or a lost response.
  const lease = crypto.randomUUID();
  await ctx.one(
    `update jobs set state='sending',lease=$2,due_at=clock_timestamp()+interval '90 seconds',updated_at=clock_timestamp() where id=$1`,
    j.id,
    lease
  );
  await ctx.audit('sending', j.id, { kind: operation.type });
  return {
    lease,
    job: j.id,
    workspace: ctx.w,
    thread: t?.id,
    epoch: t?.epoch,
    version: ctx.control.version,
    gate: ctx.gate.version,
    ...operation,
  };
}
export async function execute(ctx, j) {
  const { one, control: c, gate: g } = ctx;
  let t = j.thread_id ? await ctx.thread(j.thread_id) : null;
  if (!t && j.payload.order) {
    const sale = await one('select thread_id from sales where order_id=$1', j.payload.order);
    if (sale) t = await ctx.thread(sale.thread_id);
  }
  if (t && j.epoch != null && t.epoch !== j.epoch) return mark(ctx, j, 'skipped', 'conversation_changed');
  if (j.kind === 'send') {
    const p = j.payload;
    if (!t || t.opted_out || !connected(ctx, t.channel) || ctx.accounts[t.channel].account !== t.account)
      return mark(ctx, j, 'failed', 'channel_unavailable');
    if (!p.manual) {
      if (['reply', 'image', 'quote', 'tracking'].includes(p.key)) {
        const source = await one('select * from jobs where id=$1', p.origin);
        if (!source) return mark(ctx, j, 'failed', 'source_missing');
        const latest = await prepare(ctx, source, t);
        if (!isDeepStrictEqual(source.proposal, latest)) return mark(ctx, j, 'failed', 'response_stale');
      }
      if (
        t.human ||
        p.version !== c.version ||
        p.gate !== g.version ||
        !['review', 'execute'].includes(policy(ctx, p.key, t)) ||
        (p.revision && p.revision !== ctx.ws.facts.revision)
      )
        return mark(ctx, j, 'skipped', 'policy_changed');
      if (
        ['payment_link', 'reminder', 'order'].includes(p.key) &&
        !fresh(await one('select * from public.op_orders where id=$1', p.order))
      )
        return mark(ctx, j, 'skipped', 'balance_closed');
      if (
        p.quote &&
        !(await one(
          'select id from quotes where id=$1 and accepted_at is null and expires_at>clock_timestamp()',
          p.quote
        ))
      )
        return mark(ctx, j, 'skipped', 'quote_closed');
      if (
        p.key === 'followup' &&
        !(await one(
          'select id from quotes where id=$1 and accepted_at is null and expires_at>clock_timestamp()',
          p.followup
        ))
      )
        return mark(ctx, j, 'skipped', 'quote_closed');
    }
    if (Date.now() - t.last_in >= 86400000) return mark(ctx, j, 'failed', 'reply_window_closed');
    return dispatch(ctx, j, t, { type: 'send', channel: t.channel, to: t.contact, text: p.text });
  }
  if (j.kind === 'inbound' && c.mode === 'manual') return mark(ctx, j, 'skipped', 'manual');
  if (j.kind === 'inbound' && (j.payload.ownerVersion !== c.version || j.payload.gateVersion !== g.version))
    return mark(ctx, j, 'failed', j.state === 'approved' ? 'approval_stale' : 'policy_changed');
  if (
    t &&
    j.kind !== 'collection_recorded' &&
    (t.human || t.opted_out || !connected(ctx, t.channel) || ctx.accounts[t.channel]?.account !== t.account)
  )
    return mark(ctx, j, 'skipped', 'conversation_paused');
  const plan = await prepare(ctx, j, t);
  if (plan.error === 'reconcile_payment')
    await one("update receipts set state='review' where payment_id=$1", j.payload.payment);
  if (plan.skip || plan.error) return mark(ctx, j, plan.skip ? 'skipped' : 'failed', plan.skip || plan.error);
  const decision = policy(ctx, plan.key, t);
  if (plan.key === 'complaint') {
    if (decision === 'execute' || decision === 'review') await takeover(ctx, t, true, plan.reason);
    return mark(ctx, j, 'failed', plan.reason);
  }
  if (!['execute', 'review'].includes(decision))
    return mark(
      ctx,
      j,
      ['payment', 'inbound', 'order_reserved'].includes(j.kind) ? 'failed' : 'skipped',
      decision,
      plan
    );
  if (plan.classify) {
    if (j.state === 'approved') return mark(ctx, j, 'failed', 'approval_stale');
    const reserve = Number(ctx.env.OP_AI_RESERVE_MINOR);
    const { used } = await one(
      "select coalesce(sum(coalesce(cost_minor,reserved_minor)),0) used from usage where day=(now() at time zone 'Asia/Kolkata')::date"
    );
    if (!Number.isSafeInteger(reserve) || reserve <= 0 || Number(used) + reserve > g.daily_limit) {
      await takeover(ctx, t, true, 'budget_exhausted');
      return mark(ctx, j, 'failed', 'budget_exhausted');
    }
    const op = await dispatch(ctx, j, t, { type: 'classify', plan, model: g.model });
    await one(
      'insert into usage(workspace_id,id,model,reserved_minor) values($1,$2,$3,$4)',
      ctx.w,
      op.lease,
      g.model,
      reserve
    );
    return op;
  }
  const proposal = { ...plan, version: c.version, gate: g.version };
  if (j.state === 'approved' && !isDeepStrictEqual(j.proposal, proposal))
    return mark(ctx, j, 'failed', 'approval_stale');
  if ((decision === 'review' || j.payload.reviewOnRetry) && j.state !== 'approved')
    return mark(ctx, j, 'review', null, proposal);
  if (plan.key === 'payment_link') return dispatch(ctx, j, t, { type: 'payment_link', plan });
  return apply(ctx, j, t, plan);
}
