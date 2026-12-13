import { CHANNELS, RULES } from './automation-rules.js';

const channel = (x) =>
  ({ whatsapp: 'WhatsApp', instagram: 'Instagram', gmail: 'Gmail', payments: 'Razorpay' })[x] || x;
const channels = CHANNELS.map((x) => [x, channel(x)]);
const modes = { manual: 'Manual', assisted: 'AI assisted', automatic: 'Automatic' };
const tabNames = {
  rules: 'Rules',
  review: 'Review',
  activity: 'Activity',
  records: 'Records',
  setup: 'Setup',
  test: 'Test rules',
};
export function createAutomation(h) {
  const {
    node,
    txt,
    button,
    heading,
    panel,
    form,
    submitButton,
    empty,
    input,
    area,
    select,
    check,
    val,
    table,
    detail,
    dateTime,
    showNotice,
    cmd,
    run,
    markView,
    view,
    readable,
    money,
    orderRef,
    orderDetail,
    grid,
    preview,
  } = h;
  const api = (name, p = {}) => cmd('engine_' + name, p);
  const act = (label, fn, css = 'secondary') => button(label, () => run(fn), css);
  const block = (cls, ...els) => node('div', { class: cls }, els);
  const row = (...els) => block('actions', els);
  const badge = (label, css = '') => txt('span', label, 'pill ' + css);
  const minor = (s) => txt('p', s, 'muted');
  const title = (s) => txt('h2', s);
  const paged = (count, offset, load, size = 30) => {
    if (!offset && count <= size) return null;
    const prev = act('Previous', () => load(offset - size)),
      next = act('Next', () => load(offset + size));
    prev.disabled = offset === 0;
    next.disabled = count <= size;
    return block('pager', prev, minor('Page ' + (offset / size + 1)), next);
  };
  async function studio(tab = 'rules', filter = '', offset = 0) {
    markView('automation');
    const d = await api('get'),
      c = d.control,
      g = d.gate,
      n = d.counts,
      s = c.settings,
      stopped = c.stopped || g.stopped;
    const go = (key, sub = '', pos = 0) => studio(key, sub, pos);
    const reload = () => go(tab, filter, offset);
    const stop = act(
      c.stopped ? 'Resume' : 'Emergency stop',
      async () => {
        if (c.stopped && !window.confirm('Resume queued work under the current rules?')) return;
        await api('stop', { version: c.version, stopped: !c.stopped, confirmed: true });
        await reload();
      },
      c.stopped ? '' : 'danger'
    );
    const stat = (label, value, key, css) =>
      node(
        'button',
        {
          type: 'button',
          class: 'metric ' + css,
          on: {
            click: () =>
              run(() =>
                key === 'inbox' ? inbox('human') : key === 'waiting' ? go('review', 'waiting') : go('review')
              ),
          },
        },
        txt('span', label),
        txt('strong', value)
      );
    const nav = node(
      'nav',
      { class: 'flow-tabs', 'aria-label': 'Automation sections' },
      Object.entries(tabNames).map(([k, label]) => {
        const b = act(label, () => go(k), 'flow-tab');
        if (k === tab) b.setAttribute('aria-current', 'page');
        return b;
      })
    );
    const active = d.connections.filter((r) => r.enabled).map((r) => channel(r.key));
    const parts = [
      heading(
        'Automation studio',
        modes[c.mode] + ' mode · ' + (active.length ? active.join(', ') : 'No live channels') + ' · IST',
        [act('Refresh', reload), stop]
      ),
      ...(stopped
        ? [
            block(
              'notice error',
              g.stopped
                ? 'Platform control paused this business.'
                : 'Automation paused. New messages stay in the inbox. In-flight requests may still finish.'
            ),
          ]
        : []),
      block(
        'metrics',
        stat('For approval', n.review, 'review', 'blue'),
        stat('Exceptions', n.failures, 'review', 'orange'),
        stat('Human takeover', n.human, 'inbox', 'purple'),
        stat('Queued', n.waiting, 'waiting', 'teal')
      ),
      nav,
    ];
    if (tab === 'rules') {
      const mode = select('Operating mode', Object.entries(modes), c.mode);
      mode.el.querySelector('[value="automatic"]').disabled = !g.features.includes('automatic');
      const explain = minor('');
      const describe = () => {
        explain.textContent = {
          manual: 'Messages go to the inbox. You handle replies and business actions.',
          assisted: 'Review every proposal before the worker can apply it.',
          automatic: 'Enabled rules run after validation. Require review on any sensitive action.',
        }[mode.el.value];
      };
      mode.el.onchange = describe;
      describe();
      const items = [],
        fields = {};
      for (const [key, [trigger, condition, action]] of Object.entries(RULES)) {
        const r = s.rules[key],
          enabled = check('Enabled', false, r.enabled),
          hours = check('Only during opening hours', false, r.hours),
          review = check('Require approval in automatic mode', false, r.review),
          source = select('Applies to', [['all', 'All channels'], ...channels], r.channel);
        const state = badge(r.enabled ? 'On' : 'Off', r.enabled ? 'completed' : '');
        enabled.el.onchange = () => {
          state.textContent = enabled.el.checked ? 'On' : 'Off';
          state.className = 'pill' + (enabled.el.checked ? ' completed' : '');
        };
        fields[key] = () => ({
          enabled: enabled.el.checked,
          hours: hours.el.checked,
          review: review.el.checked,
          channel: source.el.value,
        });
        const system = ['summary', 'payment'].includes(key);
        items.push(
          node(
            'details',
            { class: 'flow-rule' },
            node(
              'summary',
              {},
              block('trigger', txt('strong', trigger), txt('small', condition)),
              txt('span', action, 'action-name'),
              state
            ),
            block(
              'rule-fields',
              enabled.wrap,
              system ? null : source.wrap,
              system ? null : hours.wrap,
              key === 'complaint' ? null : review.wrap,
              key === 'complaint'
                ? minor('A handover pauses bot replies immediately. The owner decides when to resume.')
                : null
            )
          )
        );
      }
      const yes = check('I reviewed the mode and enabled rules.', true);
      parts.push(
        panel(
          form(
            async () => {
              const rules = Object.fromEntries(Object.entries(fields).map(([k, read]) => [k, read()]));
              await api('save', {
                version: c.version,
                mode: mode.el.value,
                settings: { ...s, rules },
                confirmed: yes.el.checked,
              });
              await reload();
              showNotice('Rules saved. Test the saved configuration under Test rules.', 'success');
            },
            block('mode-row', mode.wrap, explain),
            !g.features.includes('automatic') ? minor('Automatic mode requires founder activation.') : null,
            block(
              'rules-list',
              block(
                'rule-labels',
                txt('span', 'Trigger and condition'),
                txt('span', 'Action'),
                txt('span', 'State')
              ),
              items
            ),
            yes.wrap,
            submitButton('Save rules')
          )
        )
      );
    }
    if (tab === 'review') {
      const { rows } = await api('queue', { filter, offset });
      const group = filter || 'review';
      parts.push(
        row(
          ...[
            ['review', 'Needs attention'],
            ['waiting', 'Scheduled'],
            ['history', 'Finished'],
          ].map(([value, name]) => act(name, () => go(tab, value), group === value ? '' : 'secondary'))
        )
      );
      if (!rows.length)
        parts.push(
          panel(empty('No work here', 'New proposals and exceptions appear as the worker processes events.'))
        );
      for (const j of rows.slice(0, 30)) {
        const decision = (label, value, css) =>
          act(
            label,
            async () => {
              if (!window.confirm(label + ' this action?')) return;
              await api('decide', {
                id: j.id,
                state: j.state,
                updated: j.updated_at,
                confirmed: true,
                decision: value,
              });
              await reload();
              showNotice(value === 'reject' ? 'Closed.' : 'Queued for validation.', 'success');
            },
            css
          );
        const buttons = [];
        if (j.state === 'review') buttons.push(decision('Approve', 'approve', ''));
        if (
          j.state === 'failed' &&
          !['customer_requested_help', 'no_approved_answer', 'image_needs_review'].includes(j.reason)
        )
          buttons.push(decision('Retry', 'retry'));
        if (['failed', 'uncertain', 'review'].includes(j.state))
          buttons.push(decision(j.state === 'review' ? 'Reject' : 'Close', 'reject', 'danger'));
        if (j.thread_id) buttons.push(act('Conversation', () => inbox('all', '', j.thread_id)));
        parts.push(
          panel(
            block(
              'flow-between',
              title(readable(j.proposal?.key || j.kind)),
              badge(
                readable(j.state),
                j.state === 'review'
                  ? 'ready'
                  : j.state === 'done'
                    ? 'completed'
                    : ['uncertain', 'failed'].includes(j.state)
                      ? 'cancelled'
                      : ''
              )
            ),
            minor(
              [j.name, channel(j.channel), dateTime(j.created_at), j.attempts + ' attempts']
                .filter(Boolean)
                .join(' · ')
            ),
            j.request ? txt('p', j.request, 'quoted') : null,
            j.proposal?.text || j.pending_text
              ? txt('p', j.proposal?.text || j.pending_text, 'flow-copy')
              : null,
            j.reason ? txt('p', readable(j.reason)) : null,
            j.state === 'uncertain'
              ? minor('Check the provider before acting. Sending again could duplicate an action.')
              : null,
            j.state === 'queued' ? minor('Due ' + dateTime(j.due_at)) : null,
            row(buttons)
          )
        );
      }
      parts.push(paged(rows.length, offset, (pos) => go(tab, filter, pos)));
    }
    if (tab === 'activity') {
      const { rows } = await api('log', { offset });
      parts.push(
        panel(
          title('Execution history'),
          minor('Last scheduler check · ' + dateTime(c.last_tick)),
          rows.length
            ? table(
                ['Time', 'Action', 'Event', 'Actor'],
                rows
                  .slice(0, 50)
                  .map((r) => [
                    dateTime(r.created_at),
                    readable(r.action),
                    [r.detail?.kind, r.detail?.reason, r.detail?.mode, r.job_id?.slice(0, 8)]
                      .filter(Boolean)
                      .map(readable)
                      .join(' · ') || '—',
                    r.actor ? 'User ' + r.actor.slice(0, 8) : 'System',
                  ])
              )
            : empty('No activity', 'Changes to automation settings and jobs appear here.'),
          paged(rows.length, offset, (pos) => go(tab, '', pos), 50),
          row(act('Order event previews', () => preview()))
        )
      );
    }
    if (tab === 'records') parts.push(...(await records(offset)));
    if (tab === 'test') {
      const source = select('Channel', channels, 'whatsapp'),
        body = area('Sample customer message', { required: true, maxLength: 4000, value: 'Show products' }),
        consent = check('Simulate customer opt-in for reminders'),
        result = node('div', { 'aria-live': 'polite' });
      parts.push(
        panel(
          title('Try a customer message'),
          minor(
            'Uses saved rules and live stock. This check does not contact a customer, spend AI credit or create a record.'
          ),
          form(
            async () => {
              const test = await api('test', {
                  channel: source.el.value,
                  text: val(body),
                  followups: consent.el.checked,
                }),
                p = test.plan;
              result.replaceChildren(
                detail([
                  ['Intent', readable(p.intent || p.error)],
                  ['Rule outcome', readable(test.decision)],
                  ['Channel', test.channelReady ? 'Enabled' : 'Delivery disabled'],
                  ['Knowledge revision', p.revision || '—'],
                ]),
                txt('p', p.text || readable(p.reason || p.error || p.intent), 'quoted'),
                title('Rule conditions'),
                minor(
                  'These checks use the simulated channel, consent and current time. Each action also needs its own valid event.'
                ),
                table(
                  ['Action', 'Policy'],
                  test.checks.map((x) => [RULES[x.key][2], readable(x.decision)])
                )
              );
            },
            source.wrap,
            body.wrap,
            consent.wrap,
            submitButton('Run test'),
            result
          )
        ),
        panel(
          title('Supported customer requests'),
          minor(
            'Use the exact SKU. Customer confirmation is tied to one conversation and expires after 24 hours.'
          ),
          detail([
            ['Quote for pickup', 'QUOTE SKU 2'],
            ['Fixed-fee shipping', 'QUOTE SKU 2 SHIP address'],
            ['Reserve an order', 'CONFIRM followed by the quote code'],
            ['Appointment', 'BOOK YYYY-MM-DD HH:MM'],
            ['Order updates', 'STATUS'],
            ['Preferences', 'REMINDERS ON, REMINDERS OFF, STOP or START'],
          ])
        )
      );
    }
    if (tab === 'setup') parts.push(...(await setup(d, reload)));
    view.replaceChildren(...parts.filter(Boolean));
  }
  async function setup(d, reload) {
    const c = d.control,
      s = c.settings,
      u = d.usage;
    const open = input('Opens at (IST)', { type: 'time', value: s.open, required: true }),
      close = input('Closes at (IST)', { type: 'time', value: s.close, required: true });
    const number = (label, value, min, max) =>
      input(label, { type: 'number', min, max, step: 1, value, required: true });
    const reminder = number('Payment reminder after minutes', s.reminderMinutes, 1, 12),
      follow = number('Quote follow-up after minutes', s.followupMinutes, 1, 1200);
    const online = check('Use online payment for new quotes', false, s.online),
      ai = check('Allow AI to match unanswered questions to published FAQs', false, s.useAI);
    const fee = input(
      'Flat shipping fee in ₹',
      {
        type: 'number',
        min: 0,
        max: 1000000,
        step: 0.01,
        value: s.deliveryFee === null ? '' : s.deliveryFee / 100,
      },
      'Leave blank for pickup only.'
    );
    const issuer = area('Non-tax invoice issuer and address', { maxLength: 300, value: s.issuer });
    const yes = check('I approve these channel, payment and data-sharing settings.', true);
    const toggles = CHANNELS.map((k) => [k, check(channel(k), false, s.channels.includes(k))]);
    const { rows } = await api('photos');
    return [
      panel(
        title('Connections'),
        minor(
          'A channel needs approved credentials, founder access and your consent. These indicators show configuration.'
        ),
        d.connections.map((r) =>
          block(
            'pick-row',
            txt('strong', channel(r.key)),
            badge(
              r.enabled ? 'Enabled' : r.configured ? 'Inactive' : 'Setup required',
              r.enabled ? 'completed' : ''
            )
          )
        )
      ),
      panel(
        form(
          async () => {
            const settings = {
              ...s,
              channels: toggles.filter(([, x]) => x.el.checked).map(([k]) => k),
              useAI: ai.el.checked,
              online: online.el.checked,
              open: val(open),
              close: val(close),
              deliveryFee: val(fee) === '' ? null : Math.round(Number(val(fee)) * 100),
              issuer: val(issuer),
              reminderMinutes: Number(val(reminder)),
              followupMinutes: Number(val(follow)),
            };
            await api('save', { settings, mode: c.mode, confirmed: yes.el.checked, version: c.version });
            await reload();
            showNotice('Settings saved.', 'success');
          },
          title('Channel permissions'),
          row(toggles.map(([, x]) => x.wrap)),
          grid(open.wrap, close.wrap),
          minor('Bookings use one 30-minute slot. Hours apply daily.'),
          title('Checkout and follow-ups'),
          grid(reminder.wrap, follow.wrap),
          minor('The customer must send REMINDERS ON. Unpaid reservations expire after 15 minutes.'),
          online.wrap,
          fee.wrap,
          issuer.wrap,
          title('AI usage today'),
          detail([
            ['Model', d.gate.model],
            ['Attempts', u.runs],
            ['Tokens reported', u.tokens],
            ['Estimated and reserved', money(u.budget_used) + ' / ' + money(d.gate.daily_limit)],
          ]),
          ai.wrap,
          minor(
            'When enabled and funded, the model receives the customer question and approved FAQ titles. Only published answers can be returned. Costs are estimates.'
          ),
          yes.wrap,
          submitButton('Save setup')
        )
      ),
      panel(
        title('Product photo matching'),
        minor(
          'Index a private catalogue photo to compare colours and layout locally. Similar photos produce suggestions only.'
        ),
        rows.length
          ? block(
              'photo-grid',
              rows.map((m) =>
                block(
                  'photo-card',
                  node('img', {
                    src: '/api/media?id=' + m.id,
                    loading: 'lazy',
                    alt: m.caption || 'Product image',
                  }),
                  txt('strong', m.caption || m.id.slice(0, 8)),
                  m.indexed
                    ? badge('Indexed', 'completed')
                    : act('Index photo', async () => {
                        await api('index', { id: m.id });
                        await reload();
                      })
                )
              )
            )
          : minor('Add a photo in Catalogue Studio to get started.')
      ),
    ];
  }
  async function records(offset) {
    const r = await api('records', { offset });
    const tracking = (o) => {
      if (o.tracking || o.fulfilment === 'pickup' || ['completed', 'cancelled'].includes(o.status))
        return o.tracking || '—';
      const ref = input('Tracking reference', { required: true, minLength: 4, maxLength: 100 });
      return form(
        async () => {
          if (!window.confirm('Confirm this tracking reference?')) return;
          await api('tracking', { order: o.order_id, tracking: val(ref), confirmed: true });
          await studio('records');
        },
        ref.wrap,
        submitButton('Save')
      );
    };
    const invoice = (i) =>
      act(
        i.number,
        () => {
          const print = panel(
            title('Non-tax invoice · ' + i.number),
            txt('p', i.issuer, 'flow-copy'),
            detail([
              ['Order', i.order],
              ['Customer', i.customer],
              ['Issued', dateTime(i.issued)],
              ['Currency', i.currency],
            ]),
            table(
              ['Item', 'Quantity', 'Price', 'Total'],
              i.items.map((x) => [
                x.name + ' · ' + x.sku,
                x.quantity,
                money(x.unit_price_minor),
                money(x.line_total_minor),
              ])
            ),
            txt('p', 'Delivery ' + money(i.fee)),
            title('Paid ' + money(i.total))
          );
          print.classList.add('invoice-print');
          view.replaceChildren(
            row(
              act('Back to records', () => studio('records')),
              act('Print invoice', () => window.print(), '')
            ),
            print
          );
        },
        'link-button'
      );
    const recordsPanel = (label, rows, headers, make) =>
      panel(
        title(label),
        rows.length ? table(headers, rows.slice(0, 50).map(make)) : minor('No records yet.')
      );
    return [
      recordsPanel(
        'Orders and invoices',
        r.orders,
        ['Order', 'Customer', 'Status', 'Tracking', 'Invoice'],
        (o) => [
          act(orderRef(o.order_number), () => orderDetail(o.order_id), 'link-button'),
          o.customer_name,
          readable(o.status),
          tracking(o),
          o.invoice ? invoice(o.invoice) : '—',
        ]
      ),
      recordsPanel('Quotes', r.quotes, ['Code', 'Customer', 'Item', 'Total', 'Status'], (q) => [
        q.code,
        q.name,
        q.snapshot.qty + ' × ' + q.snapshot.sku,
        money(q.snapshot.total),
        q.accepted_at ? 'Accepted' : Date.parse(q.expires_at) < Date.now() ? 'Expired' : 'Open',
      ]),
      recordsPanel('Upcoming appointments', r.bookings, ['Customer', 'Start time', 'Duration'], (b) => [
        b.name,
        dateTime(b.slot),
        '30 minutes',
      ]),
      recordsPanel('Gateway payments', r.payments, ['Payment ID', 'Amount', 'State', 'Received'], (p) => [
        p.payment_id,
        p.currency === 'INR' ? money(p.amount) : p.currency + ' ' + p.amount + ' minor units',
        readable(p.state),
        dateTime(p.created_at),
      ]),
      paged(
        Math.max(...[r.quotes, r.orders, r.payments, r.bookings].map((x) => x.length)),
        offset,
        (pos) => studio('records', '', pos),
        50
      ),
      recordsPanel(
        'Closing reports',
        r.reports,
        ['Day', 'Orders', 'Booked', 'Collected', 'Open balance', 'Appointments'],
        ({ snapshot: s }) => [
          s.day,
          s.orders,
          money(s.booked),
          money(s.collected),
          money(s.outstanding),
          s.bookings,
        ]
      ),
    ];
  }
  async function inbox(filter = 'all', q = '', id = null, offset = 0, older = 0) {
    markView('inbox');
    const { rows } = await api('threads', { channel: filter, q, offset });
    const active = id || rows[0]?.id,
      data = active ? await api('thread', { id: active, offset: older }) : null;
    const search = input('Search', {
      type: 'search',
      value: q,
      placeholder: 'Name or contact',
      maxLength: 120,
    });
    const type = select(
      'Channel',
      [['all', 'All channels'], ...channels, ['human', 'Human takeover']],
      filter
    );
    const reload = () => inbox(filter, q, active, offset, older);
    const list = block(
      'conversation-list',
      form(
        () => inbox(type.el.value, val(search)),
        type.wrap,
        search.wrap,
        submitButton('Find conversations')
      ),
      rows.slice(0, 30).map((t) => {
        const b = act('', () => inbox(filter, q, t.id, offset), 'thread-pick');
        b.append(
          block('flow-between', txt('strong', t.name), badge(channel(t.channel), t.channel)),
          txt('span', t.body || 'Photo', 'snippet'),
          txt('small', (t.human ? 'Human takeover · ' : '') + dateTime(t.updated_at))
        );
        if (t.id === active) b.setAttribute('aria-current', 'true');
        return b;
      }),
      paged(rows.length, offset, (pos) => inbox(filter, q, null, pos))
    );
    let chat = empty(
      'No conversations',
      'Channel messages will appear here once a connection is enabled.',
      act('Set up channels', () => studio('setup'))
    );
    if (data) {
      const { thread: t, messages, canSend, pending } = data;
      const human = act(
        t.human ? 'Resume automation' : 'Take over',
        async () => {
          if (
            !window.confirm(
              (t.human ? 'Resume automation' : 'Take over') + ' and discard obsolete queued replies?'
            )
          )
            return;
          await api('takeover', { id: t.id, epoch: t.epoch, human: !t.human });
          await reload();
        },
        t.human ? 'secondary' : ''
      );
      const field = area('Your reply', {
          required: true,
          maxLength: 900,
          placeholder: 'Write a reply…',
          rows: 2,
        }),
        request = crypto.randomUUID();
      const log = block(
        'chat-log',
        messages
          .slice(0, 30)
          .reverse()
          .map((m) =>
            block(
              'message ' + m.direction,
              txt('small', m.direction === 'in' ? 'Customer' : m.intent === 'owner' ? 'You' : 'Assistant'),
              m.photo ? node('img', { src: m.photo, alt: 'Customer attachment', loading: 'lazy' }) : null,
              txt('p', m.body, 'flow-copy'),
              txt('small', dateTime(m.created_at) + (m.intent ? ' · ' + readable(m.intent) : ''))
            )
          )
      );
      log.tabIndex = 0;
      log.setAttribute('aria-label', 'Conversation history');
      log.setAttribute('role', 'region');
      chat = block(
        'chat',
        block(
          'flow-between',
          block(
            'contact-name',
            title(t.contact),
            row(
              badge(channel(t.channel), t.channel),
              t.human ? badge('Owner', 'preparing') : null,
              t.opted_out
                ? badge('Opted out', 'cancelled')
                : t.followups
                  ? badge('Reminders allowed', 'completed')
                  : null
            )
          ),
          human
        ),
        paged(messages.length, older, (pos) => inbox(filter, q, active, offset, pos)),
        log,
        pending.length
          ? row(
              act(
                pending.length + ' pending · Review work',
                () =>
                  studio(
                    'review',
                    pending.some((j) => ['review', 'failed', 'uncertain'].includes(j.state))
                      ? 'review'
                      : 'waiting'
                  ),
                'link-button'
              )
            )
          : null,
        canSend && !data.canCompose
          ? minor('Take over this conversation to reply personally.')
          : canSend
            ? form(
                async () => {
                  await api('send', { id: t.id, text: val(field), request });
                  await reload();
                  showNotice('Reply queued for delivery.', 'success');
                },
                field.wrap,
                submitButton('Queue reply')
              )
            : minor('Sending is paused, the reply window closed or the customer opted out.')
      );
      requestAnimationFrame(() => {
        log.scrollTop = log.scrollHeight;
      });
    }
    view.replaceChildren(
      heading('Inbox', 'WhatsApp, Instagram and Gmail', [
        act('Refresh', reload),
        act('Review actions', () => studio('review')),
      ]),
      block('inbox-shell', list, chat)
    );
  }
  return { studio, inbox };
}
