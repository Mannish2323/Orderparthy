# Catalogue Studio — owner-reviewed foundation

This is the first advanced catalogue slice. It does not enable AI or channel integrations.

## What works
- Product group drafts with any category label and editable template prompts for clothing, food, electronics, cosmetics, jewellery, furniture, art, gifts, wholesale and general products.
- Group description, brand, subcategory, search keywords, custom specifications and product FAQs. Blank values remain unknown. Templates never invent facts.
- Separate proposed new variant SKUs with integer paise prices and explicit initial sellable stock. A draft can start with only a name.
- Explicit approval of a saved version. Publication atomically creates new SKU rows in the existing product table. Drafts cannot be ordered. Unknown prices/stock block publication; known zero stock is valid but cannot be ordered.
- Version conflict detection, duplicate SKU protection, replay-safe publication, current approved revision and historical approved snapshots. Pending revisions do not change approved facts; published revisions can be viewed and pending changes discarded.
- Separate management of live SKU name/label, price, available stock and active status. Group display-name changes do not silently rename SKU/order labels. A metadata revision never overwrites current price or stock. Existing standalone SKUs remain supported.
- Actual stock balance change audit: initial/migration baseline, before and after values, actor when known, timestamp. The event intentionally does not guess a specific cause or order reference.
- One verified owner per workspace, tenant-scoped reads, no direct writes, transaction-locked publication using the same workspace lock as order creation.

## Limits
Up to 20 new SKUs per draft, 50 total per group, 30 specifications and 30 FAQs, integer quantities and INR fixed-price products only. No image attachment storage, AI-generated drafts, voice/PDF/CSV import, external inventory sync, search embeddings, product-specific policy enforcement, service appointments, quote-only offers, or public catalogue URLs yet. Historical snapshots are not live stock. Group approval is revision-level, not a separate independently verified source per fact. Real browser email confirmation and public SMTP remain prerequisites; do not treat this as a commercial launch.

## Verification
See `supabase/tests/catalogue_foundation.sql` for rolled-back two-owner assertions, `test/catalogue-core.test.js` for draft logic and `test/workspace-api.test.js` for API checks. Test synthetic data must not remain. Database policy and security advisor checks are separate from full end-to-end authenticated browser testing.

## Next increments
Secure private product media, owner-verified bulk imports, actual AI extraction and field-level provenance, business-wide knowledge, assisted conversation tests, official messaging integrations, service catalogue and additional fulfilment models.

## Private photo library extension

The [private photo module](product-media.md) now attaches owner-managed reference JPEGs to saved product groups, separately from approved product metadata. Actual authenticated Storage I/O remains an end-to-end release gate.

## Catalogue Intelligence pilot

The [readiness and AI proposal workflow](catalogue-intelligence.md) is available as an owner review module. Live inference is disabled by default; the independent readiness checks are rule-based.
