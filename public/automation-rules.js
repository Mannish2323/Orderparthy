// The server implements these action types. Owners can only narrow their conditions.
export const CHANNELS = ['whatsapp', 'instagram', 'gmail'];
export const FEATURES = [
  'automatic',
  'orders',
  'quotes',
  'bookings',
  ...CHANNELS,
  'payments',
  'billing',
  'ai_gateway',
];
export const MODELS = ['local', 'openai/gpt-4.1-mini', 'openai/gpt-4.1-nano'];
export const RULES = {
  reply: ['Customer asks a question', 'Use published knowledge or current stock', 'Reply in chat'],
  image: ['Customer shares a product image', 'Only suggest close catalogue matches', 'Share product details'],
  quote: ['Customer requests a quote', 'Check quantity, price and availability', 'Send a fixed-price quote'],
  order: ['Customer confirms a quote', 'Match code, buyer, price and stock', 'Reserve order and confirm'],
  booking: ['Customer requests a slot', 'Check opening hours and capacity', 'Confirm appointment'],
  payment_link: ['Online order accepted', 'Check unpaid hold and gateway', 'Create and send payment link'],
  payment: ['Payment received', 'Verify provider, link, currency and full amount', 'Record collection'],
  invoice: ['Full amount collected', 'Use paid items and issuer details', 'Issue non-tax invoice'],
  tracking: ['Order dispatched', 'Require owner-supplied tracking', 'Send delivery update'],
  reminder: ['Payment still due', 'Check consent and active checkout', 'Remind customer'],
  followup: ['Quote awaits confirmation', 'Check consent and quote expiry', 'Follow up once'],
  complaint: ['Customer needs help', 'Pause automated replies', 'Hand over to owner'],
  summary: ['Business closes', 'Count today’s records in IST', 'Save daily report'],
};
export function defaults() {
  return {
    open: '09:00',
    close: '19:00',
    channels: [],
    useAI: false,
    online: false,
    issuer: '',
    deliveryFee: null,
    reminderMinutes: 8,
    followupMinutes: 60,
    rules: Object.fromEntries(
      Object.keys(RULES).map((key) => [
        key,
        {
          enabled: !['reminder', 'followup', 'invoice', 'payment_link', 'payment'].includes(key),
          review: false,
          hours: key === 'reply',
          channel: 'all',
        },
      ])
    ),
  };
}
