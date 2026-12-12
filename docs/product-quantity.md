# Product quantity and controlled sales

This increment implements quantity controls in the owner workspace, authenticated command API and PostgreSQL. Each merchant's SKU has its own physical stock, reservations, paid allocation and optional automation allowance. The application still records owner-confirmed orders and collections; connecting WhatsApp, an AI worker or a verified payment gateway is separate work.

## Owner workflow

1. Open **Catalogue → Manage SKUs**, create a SKU or edit its quantity settings. Set its selling unit, physical quantity, minimum/maximum per order, quantity step and low-stock threshold.
2. Set an optional **automation limit**. An empty limit permits automation to use available stock. To pause new automation allocation, set the limit to already used plus held units; zero works before any usage. The limit is a cumulative unit allowance, not a target or a promised number of orders.
3. Create an order using current customer and SKU information. Select manual allocation or the automation allowance. This owner-controlled selection exercises the allowance; it does not activate a bot.
4. The order holds stock for 15 minutes. Record the full amount received before preparing the order. Cash, manual UPI and bank transfer remain explicitly owner-recorded evidence.
5. Mark preparation and readiness. Dispatch or customer pickup removes the allocated units from physical stock exactly once.
6. Use **Adjust stock** with a reason for a delivery, stock count correction or an inspected return. Open quantity history to review changes and balances.

## Quantity rules

| Field | Meaning |
| --- | --- |
| `on_hand_qty` | Physical units, including units held or allocated but not yet handed over |
| `reserved_qty` | Units in unpaid checkout holds, including preserved legacy reservations |
| `committed_qty` | Fully collected units awaiting dispatch or pickup |
| `available_stock` | Physical units minus reserved units minus committed units |
| `units_sold` | Units on fully collected orders; distinct from order count and physical dispatch |
| `automation_limit` | Optional cumulative unit allowance; `null` means no additional cap |
| `automation_reserved_qty` | Automation allowance temporarily occupied by unpaid orders |
| `automation_used_qty` | Automation allowance consumed by fully collected orders |
| `automation_available_qty` | The smaller of available stock and the remaining automation allowance |

For a product with 100 physical units, 10 reserved units and 20 committed units, **70 units are available**. If its automation limit is 50, with 10 automation units reserved and 20 used, **20 more units can be allocated through automation**. A later payment moves a hold into committed stock without subtracting availability again.

Quantity is a whole number in the configured selling unit. For example, `pack` means an integer number of packs. Fractional kilograms, conversions between pieces and boxes, bundles sharing components and multi-location stock are outside this increment. A stocked or previously sold SKU's unit is locked; create a different SKU for a different unit.

Per-order quantity must satisfy `min_order_qty ≤ quantity ≤ max_order_qty` and `(quantity − min_order_qty) % quantity_step = 0`, with an absolute maximum of 1,000 units per line. The server enforces these rules even if a client bypasses form validation. Manual orders consume stock but do not consume the optional automation allowance. Increasing physical stock does not reset used automation allowance; an owner explicitly increases or removes the cumulative limit when appropriate.

## Inventory and payment transitions

| Action | Inventory effect | Automation allowance effect |
| --- | --- | --- |
| Create checkout | Increase reserved; decrease available; physical unchanged | Reserve allowance for automation orders |
| Record full collection | Move reserved to committed; available unchanged; increase units sold | Move held allowance to used |
| Dispatch / pickup | Decrease physical and committed together; available unchanged | Used allowance remains consumed |
| Cancel unpaid, unstarted checkout | Release reserved; restore available | Release held allowance |
| Expire unpaid checkout | Same release, with an expiry audit event | Release held allowance |
| Reasoned physical adjustment | Change physical and available together | Does not reset allowance usage |

New orders require full collection before preparation. Partial collections and COD are not offered for new orders. Existing partial collections remain in history, and the complete remaining balance can be recorded once. New collection amounts must be integer paise and equal the outstanding balance. A manual record is not a bank-verified payment.

Expiry is reconciled transactionally on a successful owner command such as products, orders, overview or `inventory_expire`. There is no background scheduler in this increment. A failed command rolls back its transaction, including its sweep; a subsequent successful refresh persists the release. A late collection is rejected even if expiry occurs during command processing. This is not a gateway webhook reconciler: payments arriving externally after a hold expires need a future verified-payment exception workflow.

Paid cancellation, partial fulfilment, automatic refunds and returns are not introduced. A financial refund must never automatically increase physical stock. An inspected, reusable return can be entered as an owner stock adjustment with a reason; automatic return allocation and net units-sold adjustments need a separate returns workflow.

## Database and API

Migration: `supabase/migrations/20261212090000_product_quantity_controls.sql`.

The migration extends products, orders and accepted line snapshots, and adds the owner-readable `op_quantity_events` ledger. Events record before/after physical, held, committed, available and automation balances, with actor, reason and order reference where applicable. Existing `op_inventory_events` stock history remains compatible.

All consequential commands serialize on the owning workspace row. This protects stock, automation limits, numbering, expiry and payment conversion from concurrent commands. Version checks reject stale forms. Database constraints enforce the stock equation and prevent negative allocation balances. This deliberately favors correctness for the initial owner-only product; high-volume workloads will need measured lock-contention review before changing the locking strategy.

New commands use the existing authenticated `/api/workspace` endpoint and `orderparthy_owner_command` RPC:

| Command | Payload / behavior |
| --- | --- |
| `product_save` | Existing product fields plus `on_hand_qty`, `selling_unit`, `min_order_qty`, `max_order_qty`, `quantity_step`, `low_stock_threshold`, nullable `automation_limit`; existing stock edits require `stock_reason` |
| `inventory_adjust` | `{id, product_id, version, delta, reason}`; signed integer quantity correction, with an idempotent request ID |
| `quantity_history` | `{product_id, offset}`; returns up to 51 events for pagination |
| `inventory_expire` | `{}`; releases eligible expired holds for the authenticated owner |
| `order_create` | Adds `allocation_channel: "manual" | "automation"`; returns `inventory_state` and `reservation_expires_at` |
| `collection_add` | Existing command, now requires the complete outstanding integer amount |

The legacy `available_stock` input remains supported as free stock. If both physical and free stock are supplied, they must agree with current holds. Superseded private command functions cannot be executed directly by authenticated clients to bypass the new rules. Product history and writes remain merchant-scoped. Never expose this owner-authorized RPC to a customer bot by sharing an owner's session; a future automation integration needs its own constrained authorization boundary.

### Upgrade behavior

Legacy available stock already excluded accepted orders. The migration preserves that free balance and reconstructs physical stock by adding back pending unpaid/part-paid and paid-unfulfilled quantities. Dispatched/completed items are already fulfilled and are not added back. Existing full collections initialize units sold. Historical customer, line price, payment, collection and event records are preserved.

Existing accepted orders receive **no invented expiry deadline**. An owner can settle the remaining amount or cancel eligible unpaid unstarted work through the normal controls. All legacy allocation channels default to manual because the previous code did not record automation authority. Free-stock and audit snapshots use bigint so releasing a valid legacy allocation cannot overflow the former 1,000,000-unit ceiling. New physical stock is capped at 1,000,000; reconstructed legacy quantities above that may remain unchanged or decrease, but cannot be increased further.

## Verification and rollout

Run the normal application gates with Node.js 24:

```sh
npm ci --ignore-scripts
npm run check
npm test
```

`npm run test:db` requires a **local PostgreSQL administrator** connection in `ORDERPARTHY_TEST_DATABASE_URL`. The runner accepts only loopback URLs, creates a uniquely named test database, builds minimal Auth/Storage contract fixtures, applies every migration, runs all SQL regression files and removes its test database. It creates missing test roles temporarily and removes only the roles it created. `pg` is a development-only test dependency; the application has no runtime dependency on it.

The database runner covers an actual pre-migration upgrade with unpaid, part-paid, paid and fulfilled legacy work; full remainder settlement; and two real connections racing for the last stock unit, final automation allowance, distinct payment IDs, repeated payment IDs and fulfilment replay. The SQL suites additionally cover quantity rules, expiry, cancellation, stock adjustments, quota edits, owner isolation and superseded function permissions. These checks use synthetic data and real PostgreSQL transactions. They do not verify hosted Supabase Auth, email delivery, payment-provider events, live messaging or production load.

Before serving this UI against a deployed database, apply the new migration through the established Supabase migration process and verify the deployed owner flow. A Git push alone does not apply a Supabase migration. Keep the matching API/UI and migration together in the release. This branch does not provision a scheduler, register a WhatsApp account, create an AI bot or deploy a payment gateway.

### Combined catalogue AI release preflight

The hosted database already includes the later Catalogue AI Pilot migration. This pending quantity migration has not been applied. CI checks both chronological fresh-install order and the existing-hosted order (`ORDERPARTHY_TEST_DEPLOYMENT_ORDER=1`, with quantity last), using a disposable PostgreSQL 17 instance with per-run generated credentials. Both runs include the catalogue AI consent and quota tests. Neither run contacts the hosted database or AI provider. Before deployment, confirm the exact hosted migration history, recovery/backup readiness, release coordination and matching application revision. If the migration tool assigns a different timestamp, reconcile the repository filename with the actual applied version before release; do not apply the same SQL again under a second version. Preserve all catalogue AI pilot data and settings; this change does not activate AI.
