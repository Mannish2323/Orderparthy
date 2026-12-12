# Integration requirements and source register

See the [automation runbook](automation.md) for implemented adapters, configuration and limits. The sections below retain provider research and planning references. The initial research baseline is 11 December 2026. Recheck provider access, rate cards, policies and applicable tax rules during implementation and before publishing plans. This document intentionally does not freeze changing prices or promise account eligibility.

## Common connector contract

Every connection declares the merchant/account mapping, permitted operations, authority of incoming data, synchronization direction, freshness, event identity, verification, retries, rate-limit behaviour, outage fallback and revocation. Record connection health and the last successful sync. Never treat permission to sign in as permission to access a mailbox or another channel.

Website registration creates a workspace. Activation additionally requires approved business data, authorized accounts, verified incoming/outgoing events and a tested workflow. Use preview/test records that are excluded from business totals.

## WhatsApp

Use official business onboarding and supported APIs. Plan account authorization, relevant registration, event subscription, messaging permissions and human escalation. Distinguish connection readiness from business workflow readiness. Check coexistence eligibility and migration coverage before promising use of an existing Business App number or imported history.

Sources:

- [Embedded Signup overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview)
- [Business App onboarding/coexistence](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users)
- [WhatsApp Business policy](https://whatsappbusiness.com/policy/)
- [Developer pricing and current rate guidance](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

Implement applicable consent, opt-out, messaging-window and template rules. Meter actual billable usage separately from AI costs. Rates, allowances, provider charges and effective dates belong in reviewed configuration rather than product promises or hard-coded assumptions.

## Instagram

The integration plan targets supported professional business/creator accounts and relevant authorization/access review. Serving other merchants is a launch-access dependency. Instagram permissions are independent of WhatsApp authorization. Verify the selected login route and its actual supported messaging features.

- [Instagram Platform overview](https://developers.facebook.com/documentation/instagram-platform/overview)

## Gmail and email

Decide whether the feature sends notifications, sends as a connected merchant, or reads/replies to mailbox threads. Each has different access requirements. Request the minimum required scopes and plan applicable verification/security assessment. A platform email delivery service is a separate feature from merchant Gmail inbox access.

- [Gmail API scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)

Thread linking must preserve source identifiers, recipients and conversation context. A relevant enquiry can create work; unrelated mail must not silently become a customer order.

## Payments and settlement

Choose a supported merchant payment arrangement. Validate event signatures and match merchant account, currency, amount and transaction to the relevant agreement. Handle duplicate/out-of-order events and reconcile manual receipts before adding another collection. A payment screenshot is supporting evidence only. Customer collection and provider/bank settlement remain separate records.

- [Razorpay webhook validation and event behaviour](https://razorpay.com/docs/webhooks/validate-test)
- [Razorpay settlement documentation](https://razorpay.com/docs/payments/settlements/)

Razorpay is the pilot adapter for online collection. Live approval and reconciliation tests are pending. Other providers require their own verified adapter and acceptance evidence.

## India billing, stock, calendar and delivery

The merchant/accountant must approve issuer identity, tax treatment and document configuration. Preserve existing document series on import. Producing a PDF does not complete statutory e-invoice reporting where that process applies. Unsupported cases require review or a supported accounting integration.

- [CGST Act reference, including sections 31 and 32](https://indiacode.gov.in/server/api/core/bitstreams/a348c7f5-37ea-4e15-8d06-93ca42daf206/content)
- [Invoice document fields and printing guidance](https://einvoice6.gst.gov.in/content/e-invoice-printing-process-mandatory-fields-modes-of-irn-generation/)
- [GSTN e-invoice overview](https://tutorial.gst.gov.in/downloads/news/e_invoice_overview.pdf)

Stock, calendar and courier integrations are not selected yet. Before enabling them, identify the authoritative system and prove reservation/update semantics, freshness, cancellation and reconciliation. Courier tracking must come from supported shipment events or attributed manual updates; message delivery is not parcel delivery.
