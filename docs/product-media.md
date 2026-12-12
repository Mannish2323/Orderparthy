# Private product photos

Owner-only reference photos for each saved product group in Catalogue Studio. No customer-facing URLs or AI inference are enabled.

## Scope
- A private Supabase Storage bucket `op-product-media` accepts JPEG objects up to 2 MiB. An owner can reserve up to eight slots per group and eighty per workspace. Unfinished reservations and retired objects pending cleanup count toward the limits.
- Browser preparation accepts JPEG, PNG and WebP inputs up to 20 MiB; creates a still JPEG with a maximum edge of 1800 px, white background, and quality from 0.94 to 0.80 if needed. Original files/animation/alpha are not stored. No upscaling. Original input size and decoded dimensions are limited.
- Each slot has a generated workspace/group/UUID object path, optional owner caption and retirement tombstone. Retiring a slot is explicit and irreversible; actual object removal uses Storage REST API, never SQL deletion of storage.objects.
- Storage RLS restricts insertion to the reserved owner path and disallows overwrite/move. Object reads/deletes remain owner-scoped. Deletion requires retirement. The web API resolves the path via owner RPC and sends only the user's authenticated JWT with the configured publishable key.
- Same-origin write checks, bounded request/response sizes, JPEG marker and dimension validation on upload/download, fixed response image/jpeg, no-store and same-origin resource protection. Exact upload retry with the same stored bytes is safe.
- Lost upload responses leave a visible incomplete/stored slot. Owner can refresh and retry or explicitly retire it. Failed deletions are listed for cleanup retry; a late storage operation on a retired path can require another cleanup. Retired rows are retained to prevent ID reuse.
- The gallery displays images from the authenticated API and supports caption edits and confirmed removal. These are mutable private reference photos, independent of approved metadata revisions and live SKU/order data.

## Limitations / release gates
No full server-side image decoding, malware scanning, image semantic validation, automated orphan cleanup, image version snapshots, AI processing, video or bulk catalogue import. Structural JPEG validation is not proof that a file decodes. Direct Storage clients with an owner's valid JWT may bypass the web preparation step, but still face bucket and RLS restrictions; the web read route rejects unsupported JPEG structure. No public photo delivery, signed URL, or external media sync. Authenticated real-browser upload/read/delete against Supabase Storage and cross-user object API tests are required before paid merchant onboarding. Storage billing/quota monitoring, production SMTP, recovery, and broader privacy controls remain release gates.

## Tests
`supabase/tests/product_media.sql` exercises the bucket configuration, reservation, per-group quota, tenant authorization and retirement logic with rolled-back synthetic fixtures. It does not create physical objects. `test/product-media-api.test.js` uses simulated Storage and RPC responses to exercise the HTTP contract. `test/product-media.test.js` tests pure client dimension and type validation. Do not interpret those tests as physical cloud object transfer or browser rendering verification.
