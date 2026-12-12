# Catalogue Intelligence — restricted pilot

## Working scope
A saved product group has a rule-based readiness view for publication blockers, missing optional fields and category-template prompts. It also provides an AI proposal workflow for one stored owner product photo. The AI path is fail-closed and disabled by default. No production provider call has been made in this increment.

- Uses the existing owner session and private Storage read path. Only the selected bounded JPEG and fixed prompt go to the provider. No arbitrary URL, merchant/customer context or credentials are forwarded.
- Explicit per-photo permission and product-only image confirmation. Prompt rejects instructions inside images and asks for appearance-only observations with evidence and owner questions. Model outputs remain unverified; prompt and schema cannot guarantee correctness or detect all private material.
- Vercel AI Gateway Chat Completions with the verified `openai/gpt-4.1-mini` model, structured JSON schema, max 1000 output tokens, 25-second timeout, requested zero-data-retention routing and OpenAI/Azure provider restriction. This is a requested provider setting, not a verified compliance claim. Live provider response and retention behavior must be verified.
- Platform enable flag, production OIDC, exact configured model, administrator-approved workspace pilot, 3 reserved attempts per rolling 24 hours per workspace, 20 across the platform and 60-second cooldown. Durable UUID reservation prevents duplicate provider calls on request retry. A reservation can be consumed even if image read or inference fails. No automatic inference retry.
- Only selected values enter an **unsaved** editor. Explicit name replacement; existing nonblank category/description/specification values and all live/new SKUs are preserved. The normal versioned save and approval gates still apply. Suggestion responses are not retained server-side; attempt audit records source IDs, actor, timestamp and consent version, not model output or provider cost. Field-level provenance is not yet implemented.

## Activation checklist — do not enable without approval
1. Complete production SMTP and real authenticated browser/Storage tests. Verify image handling and privacy/retention policies.
2. Review [Gateway pricing](https://vercel.com/docs/ai-gateway/pricing), credits and [project budget](https://vercel.com/docs/ai-gateway/observability-and-spend/budgets); obtain explicit owner approval for spending and data-processing terms. Set a project budget separately. This code's attempt quotas are not a dollar budget. No budget was created or changed in this increment.
3. Confirm the production project OIDC integration; set `ORDERPARTHY_CATALOGUE_AI_MODEL=openai/gpt-4.1-mini` and `ORDERPARTHY_CATALOGUE_AI_ENABLED=true` in the production environment only. Leave preview disabled. No secrets in source.
4. Explicitly authorize a verified owner workspace in the private `catalogue_ai_pilots` table through admin change control. No workspace is allowlisted by default. Do not give tenants direct access to pilot controls.
5. Run one approved product-only photo smoke test; inspect real response, routing, token usage and cost in Gateway logs. Then test refusal, hallucinations, ambiguous images, duplicate requests, provider failures and the full draft/approval flow. Disable the flag and pilot if any gate fails.

## Tests and limits
Database tests use rolled-back fixtures for pilot gating, consent, request reuse, rate limits, and cross-tenant protection. HTTP and draft tests use synthetic fixtures and mocked provider responses, not live model inference. No automatic publication, product image matching, multi-image analysis, document import, RAG, customer assistant, or verified field-level provenance yet.
