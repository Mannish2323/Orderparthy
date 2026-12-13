import { CHANNELS, FEATURES, MODELS, RULES } from '../../public/automation-rules.js';
import { money } from '../../public/workspace-core.js';

export function requireValue(condition, code = 'invalid_request') {
  if (!condition) throw Object.assign(new Error(code), { safe: code });
}
export const uuid = (value) =>
  typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
const subset = (xs, allowed) =>
  Array.isArray(xs) && xs.length === new Set(xs).size && xs.every((x) => allowed.includes(x));
const time = (value) => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const bool = (value) => typeof value === 'boolean';
const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
export const localTime = (now) => new Date(Number(now) + 19800000).toISOString();
export function validateControls({ mode, settings: s }, g) {
  requireValue(
    ['manual', 'assisted', 'automatic'].includes(mode) &&
      s &&
      typeof s === 'object' &&
      Object.keys(s).every((k) =>
        [
          'open',
          'close',
          'channels',
          'useAI',
          'online',
          'issuer',
          'deliveryFee',
          'reminderMinutes',
          'followupMinutes',
          'rules',
        ].includes(k)
      ) &&
      time(s.open) &&
      time(s.close) &&
      s.close > s.open &&
      subset(s.channels, CHANNELS) &&
      bool(s.online) &&
      bool(s.useAI) &&
      typeof s.issuer === 'string' &&
      s.issuer.length <= 300 &&
      (s.deliveryFee === null || integer(s.deliveryFee, 0, 100000000)) &&
      integer(s.reminderMinutes, 1, 12) &&
      integer(s.followupMinutes, 1, 1200) &&
      s.rules &&
      Object.keys(s.rules).length === Object.keys(RULES).length,
    'invalid_automation_settings'
  );
  requireValue(mode !== 'automatic' || g.features.includes('automatic'), 'feature_locked');
  for (const k of Object.keys(RULES)) {
    const r = s.rules[k];
    requireValue(
      r &&
        Object.keys(r).length === 4 &&
        bool(r.enabled) &&
        bool(r.review) &&
        bool(r.hours) &&
        ['all', ...CHANNELS].includes(r.channel),
      'invalid_automation_settings'
    );
  }
}
export function validateGates(p, approved) {
  requireValue(
    bool(p.stopped) &&
      subset(p.features, FEATURES) &&
      MODELS.includes(p.model) &&
      integer(p.daily_limit, 0, 1000000)
  );
  requireValue(
    p.features.every(
      (f) => ['automatic', 'bookings', 'quotes', 'orders'].includes(f) || approved.includes(f)
    ),
    'feature_locked'
  );
}
export function policy(ctx, key, thread, now = Date.now()) {
  const { control: c, gate: g, ws } = ctx,
    s = c.settings,
    rule = s.rules[key];
  if (c.stopped || g.stopped) return 'stopped';
  if (thread?.opted_out && key !== 'invoice') return 'opted_out';
  if (thread?.human && key !== 'payment' && key !== 'invoice') return 'human_takeover';
  if (c.mode === 'manual') return 'manual';
  if (c.mode === 'automatic' && !g.features.includes('automatic')) return 'feature_locked';
  if (!rule?.enabled) return 'disabled';
  if (rule.channel !== 'all' && rule.channel !== thread?.channel) return 'other_channel';
  const clock = localTime(now).slice(11, 16);
  if (rule.hours && (clock < s.open || clock >= s.close)) return 'closed';
  if (['reminder', 'followup'].includes(key) && !thread?.followups) return 'consent_required';
  const feature = {
    order: 'orders',
    quote: 'quotes',
    booking: 'bookings',
    payment_link: 'payments',
    payment: 'payments',
    invoice: 'billing',
  }[key];
  if (
    feature &&
    (!g.features.includes(feature) ||
      (['payments', 'billing'].includes(feature) && !ws.approved.includes(feature)))
  )
    return 'feature_locked';
  if (key === 'invoice' && !s.issuer.trim()) return 'issuer_required';
  return c.mode === 'assisted' || rule.review ? 'review' : 'execute';
}
const normalized = (s) => s.normalize('NFKC').trim().toLowerCase();
const words = (s) =>
  new Set(
    normalized(s)
      .match(/[\p{L}\p{M}\p{N}]+/gu)
      ?.filter(
        (w) =>
          ![
            'what',
            'is',
            'can',
            'are',
            'the',
            'do',
            'a',
            'your',
            'how',
            'for',
            'hai',
            'kya',
            'ka',
            'ke',
            'ki',
            'please',
            'you',
            'my',
            'i',
          ].includes(w)
      )
  );
const show = (p) =>
  `${p.name}${p.variant ? ' · ' + p.variant : ''} (${p.sku}) · ${money(p.unit_price_minor)} · ${p.automation_available_qty} ${p.selling_unit} available`;
const handover = (reason) => ({ key: 'complaint', intent: 'handover', reason });
function faqIndex(body, facts) {
  const tokens = words(body);
  const matches = facts
    .map(({ question, topic }, index) => {
      const q = words(question),
        hit = [...q].filter((t) => tokens.has(t)).length;
      const score = normalized(body) === normalized(question) ? 2 : hit / Math.max(1, tokens.size, q.size);
      return { index, score: Math.max(score, tokens.has(topic) && tokens.size === 1 ? 1 : 0) };
    })
    .sort((a, b) => b.score - a.score);
  return matches[0]?.score >= 0.6 && matches[0]?.score !== matches[1]?.score ? matches[0].index : -1;
}
export function photoMatches(input, candidates) {
  if (!input?.length) return [];
  const distance = (p) =>
    p.length === input.length
      ? Math.sqrt(p.reduce((n, x, i) => n + (x - input[i]) ** 2, 0) / input.length)
      : Infinity;
  const scored = candidates.map((c) => ({ ...c, d: distance(c.fingerprint) })).sort((a, b) => a.d - b.d);
  if (!scored.length || scored[0].d > 28) return [];
  return [...new Set(scored.filter((c) => c.d <= scored[0].d + 5).map((c) => c.group_id))];
}
export function available(p, qty) {
  return (
    p?.active &&
    integer(qty, p.min_order_qty, p.max_order_qty) &&
    (qty - p.min_order_qty) % p.quantity_step === 0 &&
    qty <= Number(p.automation_available_qty)
  );
}
// Only strict commands authorize actions. Model output can select a published FAQ, never a tool.
export function planMessage({
  body = '',
  fingerprint,
  visuals = [],
  products = [],
  facts = {},
  settings: s,
  now = Date.now(),
  suggestion,
}) {
  const text = body.trim(),
    lower = normalized(text),
    tokens = words(text);
  if (
    /\b(complaint|complain|refund|cancel|damaged|broken|wrong|fraud|manager|human|agent|shikayat|kharab|problem|dispute|help me|stop|unsubscribe)\b/i.test(
      text
    )
  )
    return handover('customer_requested_help');
  if (fingerprint) {
    const groups = photoMatches(fingerprint, visuals);
    const items = products.filter(
      (p) => groups.includes(p.catalogue_group_id) && available(p, p.min_order_qty)
    );
    if (!items.length) return handover('image_needs_review');
    return {
      key: 'image',
      intent: 'product_match',
      text:
        'Possible matches. Please check the exact SKU before ordering.\n' +
        items.slice(0, 3).map(show).join('\n'),
    };
  }
  if (!text) return handover('attachment_needs_review');
  const confirm = /^confirm\s+([a-f0-9]{10})$/i.exec(text);
  if (confirm) return { key: 'order', intent: 'confirm_order', code: confirm[1].toUpperCase() };
  if (/^book\b/i.test(text)) {
    const match = /^book (\d{4}-\d\d-\d\d) ((?:[01]\d|2[0-3]):(?:00|30))$/i.exec(text);
    if (!match)
      return {
        key: 'reply',
        intent: 'booking_help',
        text: 'For a 30-minute appointment, send BOOK YYYY-MM-DD HH:MM in IST, starting on the hour or half-hour.',
      };
    const ms = Date.parse(match[1] + 'T' + match[2] + ':00+05:30');
    if (
      !Number.isFinite(ms) ||
      ms <= now ||
      ms - now > 90 * 86400000 ||
      localTime(ms).slice(0, 10) !== match[1] ||
      match[2] < s.open ||
      localTime(ms + 1800000).slice(11, 16) > s.close ||
      match[2] === '23:30'
    )
      return {
        key: 'reply',
        intent: 'booking_help',
        text: `Choose a future slot within 90 days between ${s.open} and ${s.close} IST.`,
      };
    return {
      key: 'booking',
      intent: 'appointment',
      slot: new Date(ms).toISOString(),
      text: `30-minute appointment confirmed for ${match[1]} at ${match[2]} IST.`,
    };
  }
  if (/^(quote|buy|order)\b/i.test(text)) {
    const match = /^(?:quote|buy|order)\s+(\S{1,64})\s+([1-9]\d{0,3})(?:\s+ship\s+(.{5,500}))?$/i.exec(text);
    if (!match)
      return {
        key: 'reply',
        intent: 'quote_help',
        text: 'Send QUOTE followed by the exact SKU and quantity. For example, QUOTE BAG01 2.',
      };
    const p = products.find((item) => item.sku === match[1].toUpperCase()),
      qty = Number(match[2]),
      address = match[3]?.trim();
    if (!available(p, qty))
      return {
        key: 'reply',
        intent: 'stock',
        text: p
          ? `That quantity is unavailable. ${show(p)}. Minimum ${p.min_order_qty}, maximum ${p.max_order_qty}, step ${p.quantity_step}.`
          : 'I couldn’t find that active SKU. Please check the product code.',
      };
    if (address && (address.length < 5 || s.deliveryFee === null)) return handover('shipping_needs_review');
    const fee = address ? s.deliveryFee : 0,
      total = fee + qty * Number(p.unit_price_minor);
    const snapshot = {
      product_id: p.id,
      sku: p.sku,
      unit_price_minor: Number(p.unit_price_minor),
      qty,
      name: p.name,
      variant: p.variant,
      unit: p.selling_unit,
      address: address || null,
      fee,
      total,
      online: s.online,
    };
    return {
      key: 'quote',
      intent: 'quote',
      snapshot,
      text: `${qty} × ${p.name}${p.variant ? ' · ' + p.variant : ''} (${p.sku}) at ${money(p.unit_price_minor)} each. ${address ? 'Ship to ' + address + ' for ' + money(fee) : 'Pickup'}. Total ${money(total)}. Full payment ${s.online ? 'online' : 'in cash'} within 15 minutes of reservation. Stock checked again on confirmation.`,
    };
  }
  if (/^(status|track|order status|my order|mera order)[?!. ]*$/i.test(text))
    return { key: 'reply', intent: 'order_status' };
  if (/\b(paid|payment screenshot|payment done|pay kar diya)\b/i.test(text))
    return handover('payment_evidence_needs_review');
  const rec = /\b(suggest|recommend|options|show|catalogue|products|list|dikhao)\b/i.test(text);
  const sorted = products
    .map((p) => {
      const fields = words([p.name, p.variant, p.sku].join(' '));
      return {
        p,
        n:
          tokens.has(p.sku.toLowerCase()) || lower === p.sku.toLowerCase()
            ? 100
            : [...tokens].filter((t) => fields.has(t)).length,
      };
    })
    .filter((x) => (rec && available(x.p, x.p.min_order_qty)) || (!rec && x.n > 0))
    .sort((a, b) => b.n - a.n);
  if (sorted.length) {
    const list = sorted.slice(0, 3).map((x) => show(x.p));
    return {
      key: 'reply',
      intent: rec ? 'recommendations' : 'stock',
      text: list.join('\n') + '\nFor a quote send QUOTE followed by SKU and quantity.',
    };
  }
  if (/^(hi|hello|hey|namaste|hii)[! .]*$/i.test(text))
    return {
      key: 'reply',
      intent: 'greeting',
      text: 'Hi! Ask about a product, send PRODUCTS for suggestions, or BOOK for appointments.',
    };
  const entries = facts.entries || [],
    index = suggestion ?? faqIndex(text, entries);
  if (integer(index, 0, entries.length - 1) && entries[index]?.answer)
    return {
      key: 'reply',
      intent: 'knowledge',
      text: entries[index].answer,
      revision: facts.revision,
      index,
    };
  return handover('no_approved_answer');
}
