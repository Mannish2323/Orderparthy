# Orderparthy: Revised Startup Blueprint

Version 2.0 — 11 December 2026

Product name: Orderparthy. Language: Hinglish. Repository status: planning and specification only. This is a proposed product and operating specification; implementation, merchant demand and commercial results are not yet validated.

## 1. Product decision aur core value

Orderparthy ek configurable business workspace hoga jo WhatsApp, Instagram, email, phone aur walk-in enquiries ko structured quotes, orders, bookings aur jobs mein convert karega. Owner ko agreed work, customer details, responsible staff, payment position aur next action ek jagah milenge. Customer-facing assistant isi approved information aur live records se communicate karega.

Core promise: har received supported customer request ka record aur next action visible ho; har accepted commitment ka scope, authority, resources, money aur completion traceable ho. Business category template select karegi, lekin actual behaviour tested capability aur merchant rules decide karenge.

Primary commercial boundary customer enquiry se agreement, execution, collections/documents aur after-sales tak hai. Purchasing, payroll, statutory filing, extensive manufacturing aur specialist industry functions ka support separately declare hoga. Product physical work, packing, service execution ya courier delivery khud perform nahi karega; merchant aur partners responsible rahenge.

India, INR aur Asia/Kolkata reporting timezone ko initial rollout assumptions maana gaya hai. Other countries, currencies aur issuer rules separate enablement maangenge. Platform solo owners aur teams dono ke liye configurable hoga. Art kisi age group ya student category tak limited nahi hai.

### Evidence aur numbers ka treatment

| Label | Is document mein iska meaning |
| --- | --- |
| Verified fact | Official source se checked platform ya billing requirement |
| Proposed design | Build karne ke liye recommended decision; already working feature ka claim nahi |
| Pilot target | Experiment ki proposed success condition; market benchmark nahi |
| Illustrative value | Calculation samjhane ke liye assumed number; quotation, forecast ya promised result nahi |

AI accuracy, market size, expected earnings, guaranteed savings aur startup valuation ka unsupported number use nahi kiya gaya hai.

### Paying customer aur differentiation

Initial merchant ko industry se zyada operating problem ke basis par qualify karein: conversations se work aata hai; requirements dobara enter hoti hain; pending responsibility/balance track karna difficult hai; approved business data maintain ki ja sakti hai; exceptions ke liye responsible person available hai; workflow supported hai; owner paid pilot mein real work move karne ko ready hai.

Existing products mein overlap hai. [Wati overview](https://support.wati.io/en/articles/11375155-wati-overview-features-channels-and-integrations) shared inbox, automation aur analytics document karta hai. [Interakt Shopify integration](https://www.interakt.shop/integrations/integrating-whatsapp-business-api-with-shopify/) catalogue aur order-related AI capabilities describe karta hai. Proposed advantage ko onboarding effort, owner task completion, correction rate aur paid renewal ke comparison se prove karna hoga.

Paid value hypothesis: repeated information entry aur coordination effort kam ho; owner correct work records se business chala sake; customer ko relevant, accurate next steps milen. AI participation ko extra revenue ka causal proof label nahi kiya jayega.

## 2. Cross-industry capability model

Business category, offering type, pricing method, fulfilment method aur resource requirement separate configuration dimensions hongi. Ek studio originals, prints, commissions aur workshops ek account se offer kar sakta hai. Ek retailer product plus installation offer kar sakta hai, jab combined workflow supported ho.

| Capability | Required operating behaviour | Release treatment |
| --- | --- | --- |
| Fixed-price products | Variants, units, stock source, reservations, pickup/shipment, returns | Initial pilot track |
| Quote and custom work | Brief, feasibility, versioned quote, advance, work/proof approval, balance | Initial pilot track |
| Fixed appointments | Service duration, staff/resource availability, hold, deposit, reschedule/no-show | Initial pilot track |
| Preparation queue | Daily availability, production capacity, preparation and pickup stages | Basic owner acceptance first; automatic capacity separately tested |
| Onsite repair/service | Inspection, revised estimate, technician and visit evidence | Capability expansion |
| Projects and digital work | Milestones, deliverables, versions, customer acceptance, secure delivery | Basic custom-work support; advanced project controls later |
| Wholesale | Quantity pricing, units, purchase-order references, part deliveries | Basic quotation first; credit controls separate |
| Rentals and recurring plans | Asset return/deposit or scheduled cycles/entitlements | Dedicated future capabilities |

These are proposed pilot/release tracks, not a declaration of current availability. Each track passes its own end-to-end gate. Combination support is explicit: an item plus installation creates linked sale and resource-booking obligations. Unsupported combinations are not published as automatically fulfillable offers.

Every merchant sees feature status: Native, Supported integration, Staff-assisted, or Unavailable. A category template cannot enable an unimplemented capability. Channel eligibility is a separate check from business-category support.

## 3. Roles, ownership aur responsibilities

| Actor | Responsibility |
| --- | --- |
| Platform team | Hosted service, authorized integrations, processing, data separation, document generation, recovery and support |
| Merchant owner | Approved prices/policies, billing identity, stock/availability updates, physical work, exception decisions |
| Assigned staff | Accepted tasks, permitted stage updates, authorized collections, fulfilment evidence |
| Customer | Required details and confirmation of the exact quote/order/version |
| External providers | Their payment, courier, calendar or other authoritative events within supported integrations |

Merchant ke product-sale funds uske approved payment arrangement se process honge. Platform subscription charges separately billed and tracked honge. Refund approval, customer dispute handling aur manual money corrections ki authority written rules se define hogi.

Access roles include owner, manager, sales/support, cashier, execution staff and accountant. Permissions action-wise hon: record dekhna, edit propose karna, discount dena, payment confirm karna, refund approve karna aur account settings change karna separate rights hain. Solo owner ko same foundation ka simpler interface milega.

## 4. Merchant onboarding aur activation

1. Account aur workspace create karein. Business name, owner, reporting timezone, currency aur branch/issuer identity collect ho.
2. Products, services, custom work aur relevant workflow select ho. Guided questions defaults choose karein; owner ko complex workflow builder banana compulsory na ho.
3. Catalogue/menu/photos/spreadsheet import ho. Extracted values draft rahen; missing prices, variants aur units review list mein aayein.
4. Merchant catalogue, business hours, delivery/service area, refund/exchange rules aur approval policy confirm kare.
5. Payment options aur billing profile configure ho. Correct legal issuer, existing document series aur applicable tax configuration review ho.
6. Relevant channels officially connect hon. Permissions, billing readiness where applicable, incoming events aur outgoing responses test hon.
7. Preview chat aur complete sample transaction run ho. Test records production reports se excluded rahen.
8. Only ready actions live hon. First real customer outcome aur repeat use separately track hon.

Activation states: Workspace ready; Business data approved; Channel authorized; Connection verified; Workflow tested; Assistant active. Failure par exact next step show ho. Google login, Gmail sending aur Gmail inbox access separate statuses honge.

[Meta Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview) account authorization aur identifiers return karta hai; backend ko token exchange, applicable registration aur event subscription complete karni hoti hai. Website registration alone messaging activation nahi hai.

Existing businesses ke liye import preview, duplicate detection aur opening-stock/balance reconciliation required hai. Imported invoice identities preserve hon. Existing WhatsApp app history, catalogue aur order import ko supported migration scope ke hisaab se declare karein; automatic complete mirror promise na ho.

## 5. Owner workspace aur order listing

Navigation: Home, Inbox, Work, Customers, Catalogue/Services, Money, Reports, Settings. Work ke relevant views Orders, Bookings, Jobs ya Projects ho sakte hain. Common workspace different commitment records ko link karega.

### Listing ka default record

| Field | Required behaviour |
| --- | --- |
| Reference and type | Stable ID plus order/booking/job type |
| Customer and source | Known customer, channel or manual origin |
| Scope summary | Items/service, key variant, quantity/unit |
| Commitment | Customer-promised date/slot; internal target separately |
| Responsibility | Assigned person, branch and next action |
| Operational stage | Actual current work stage from underlying records |
| Money | Currency, total, verified received, balance, verification pending |
| Attention | Missing information, overdue approval, delayed work, complaint |
| Freshness | Last update and external sync status where relevant |

Unquoted job shows Quote pending rather than zero price. Payment pending verification differs from unpaid. List totals and statuses are derived from real records rather than freely editable summary labels.

Saved views: New; Acceptance pending; Today; Customer approval; Payment verification; Preparing/in progress; Ready; Overdue; Partial fulfilment; Issues/refunds. Search supports permitted customer, item, transaction and fulfilment references. Filters include date, channel, type, location, staff and state.

Mobile cards prioritize what must happen next, who owns it and when it is due. Owner can create a phone/walk-in order. Bulk actions show per-record successes and failures. A stale page cannot silently overwrite a newer staff action.

### Full detail page

The page contains: overview and valid actions; agreed scope/items; buyer, billing and delivery/service recipients; relevant conversation; private staff notes; exact approvals and quote/proof versions; resource reservations; execution panels; payments and allocations; bills/receipts; complaints/returns; full activity history.

Execution panels adapt to capability: picking/packing/shipping, appointment resources, repair assessment, production proofs, project milestones or rental handover. Operational completion, financial closure and support resolution remain separately visible.

Owner actions include clarify, quote, accept/decline, assign, propose revision, start work, record partial progress, request balance, complete fulfilment and open/resolve an issue. Consequential changes follow the authority rules in Section 11.

## 6. Customer communication aur image analysis

Requests are classified into product/service information, quote, purchase/booking, change, payment, tracking, cancellation, complaint and human assistance. Adjacent related messages/media are interpreted in context; confirmed details are not repeatedly requested.

Assistant identifies itself as the merchant's automated assistant. It uses approved business language and policies, asks only relevant missing questions, shows the final summary and preserves a human escalation path. Acknowledged, answered, sent, delivered and resolved are separate outcomes.

| Image or attachment | Proposed handling |
| --- | --- |
| Menu/price-list upload | Extract draft items/prices; merchant approves before publication |
| Product photo/screenshot | Search that merchant's catalogue; show likely matches and confirm exact variant |
| Custom-work reference | Create a requirements brief; merchant confirms feasibility and quote |
| Address image | Extract draft address; customer confirms required delivery details |
| Damage photo | Attach evidence to original order and support case |
| Payment screenshot | Extract reference/amount for review; payment verification remains separate |

Visual similarity does not establish exact material, size, stock, ingredients, fragrance or payment success. Those facts come from approved records or appropriate confirmation. Another shop's photo is a reference request until the merchant confirms an offering.

Sensitive attachments are restricted to necessary staff, retained for a defined purpose and served through authorized links. Customer content cannot change privileged business settings or financial authority.

Every unresolved enquiry has an assignee, due time, customer expectation and escalation path. If no authorized person is available, the system sets an honest waiting state. It does not invent feasibility, prices or delivery commitments.

## 7. Three complete workflow tracks

### Track A: fixed-price product

Enquiry/photo; item and variant confirmation; price and stock check; required recipient/fulfilment details; final summary; customer approval; atomic stock reservation; merchant acceptance according to rules; configured payment/COD; packing or preparation; relevant bill; pickup/shipment; completion; after-sales.

A food stall can use owner-accepted preparation with a kitchen ticket. Automatic time-slot promises require an enabled, tested capacity model. Counter sales reduce the same stock source. A clothing seller confirms the exact size-colour combination. A ready candle or artwork print uses the same base sale model.

### Track B: quotation and custom work

Brief/reference; merchant feasibility and capacity check; exact quote version; customer acceptance; advance where agreed; job assignment; work/proof; agreed revision cycle; final approval; balance where required; physical or digital delivery; support.

This serves professional artists, studios, printers, furniture makers, agencies, custom gift sellers and other supported businesses. A request does not become a promised job before necessary approval. Scope changes create a proposal, not a silent rewrite of the accepted agreement.

### Track C: fixed service appointment

Service and duration; required staff/equipment; current availability; temporary slot hold; details and terms; customer confirmation; applicable merchant acceptance/deposit; booked appointment; reminders; service execution; completion/no-show/reschedule; balance/documents.

Appointments have interval conflicts and resource limits. Staff absence, rescheduling and no-show rules must be explicit. Complex technician dispatch or multi-resource scheduling is enabled only after its separate capability gate.

## 8. Records aur relationship model

| Record | Purpose |
| --- | --- |
| Workspace, issuer and location | Merchant boundary, financial issuer, branches, rules and connected accounts |
| Customer and channel identity | Buyer/company/contacts, verified profile links, recipients and communication preferences |
| Conversation and enquiry | Source messages, interpreted request, missing facts, assignee and resolution |
| Offering and variant | Product/service, unit, current price, images, fulfilment and resource requirements |
| Quote version and approval | Exact scope, amounts, dates, terms, validity and acceptance evidence |
| Commercial agreement/order | Accepted obligation and current approved version |
| Reservation | Stock/time/seat/asset held, owner, expiry and release rules |
| Booking, job or project | Domain-specific execution and milestones |
| Fulfilment/deliverable | Pickup, shipment, visit, file or milestone evidence |
| Financial documents | Bill/invoice, receipt, credits/debits and issuer series |
| Payment and allocation | Actual money, requests, matching, balances, refunds and settlement references |
| Issue and audit event | Complaint/return/exception plus attributable history |

One order may have several shipments, payments and jobs. A product plus installation links sale and appointment. A project may have several accepted deliverables and bills. A support case links to the affected commitment/execution. These connections do not multiply sales counts.

## 9. Correct data values aur validation

Every consequential field has value, unit/currency where applicable, source, confirmation/verification state, update time and editable-by permissions. AI-extracted, customer-confirmed, merchant-approved and provider-verified facts are distinguishable.

| Data rule | Required implementation |
| --- | --- |
| Internal identity | Unique internal IDs scoped by trusted merchant context; display IDs are not access credentials |
| Customer links | Display name/photo never automatically merges cross-channel identities |
| Price and money | Integer currency minor units or exact decimal arithmetic; defined rounding; no approximate AI totals |
| Quantity and unit | Piece, pair, kg, metre, hour or session explicitly stored; decimal quantities allowed only for supported units |
| Dates | Event timestamp and effective business date separate where needed; reporting in merchant timezone |
| Missing values | Unknown/null is distinct from zero, false, unpaid or unavailable |
| Accepted data | Scope, price, address, dates and terms preserved as accepted snapshots |
| Availability | Current authoritative source, last sync and reservation state visible |
| Documents | Issuer, series, financial year, unique number and issue event linked |
| Consent and authority | Channel permission and action approval recorded with source and time |

Illustrative confirmed order, non-GST merchant configuration: 20 candles x Rs.250 = Rs.5,000; packaging Rs.200; delivery Rs.300; total Rs.5,500. Verified advance Rs.2,000; remaining contractual amount Rs.3,500. Quote is Q-0248-v2; accepted order ORD-0248. The relevant bill is issued at the configured supply/document event, not merely because the quote exists.

The same calculation is used for the customer summary, owner record and relevant billing lines. Tax-inclusive/exclusive configuration must be consistent. Discounts and refunds are allocated with exact rounding. A cancelled/credited obligation and a refund are linked adjustments; they must not reduce the same balance twice.

## 10. States aur completion definitions

| Domain | Representative states |
| --- | --- |
| Enquiry | New; clarification; waiting for customer; waiting for merchant; resolved |
| Quote | Draft; issued; accepted; expired; superseded; declined |
| Commercial commitment | Awaiting acceptance; accepted; change pending; partially completed; completed; cancelled |
| Payment request | Created; pending; succeeded; failed; expired |
| Collection position | Unpaid; partly paid; paid; verification pending; refund/credit position |
| Execution | Capability-specific preparing/assigned/in progress/ready/shipped/collected/completed |
| Refund | Requested; approved; submitted; completed; failed |
| Issue | Open; assigned; waiting; resolved; reopened |

Statuses are derived from valid transitions and evidence. A failed payment attempt does not erase a successful collection. A delivery-complete order can have outstanding money. A cancelled order can have a pending refund. Message delivered and parcel delivered are distinct events.

## 11. Consequential-action rules

| Situation | Required behaviour |
| --- | --- |
| Customer accepts | Match identity and exact valid version; store acceptance evidence; separately apply merchant acceptance/prerequisites |
| Price/scope/date changes | Create proposed revision; require relevant fresh acceptance; preserve original and completed work |
| Old link/reply used | Attach to originating version; do not silently treat it as approval of the latest quote |
| Two buyers/appointments | Check and reserve capacity together; competing requests cannot over-allocate |
| Payment after hold expiry | Save verified money, recheck capacity and create an assigned exception if unavailable |
| Manual payment later imported | Match actual transaction before adding another collection; resolve uncertain matches visibly |
| Partial fulfilment/cancellation | Operate on authorized outstanding quantities and affected obligations; preserve executed history |
| Human takes over | Revoke obsolete queued bot actions; recheck current ownership/version immediately before send or execution |
| Two staff edit | Detect stale record; require current-state review for consequential changes |
| Refund retry | Reuse intended action identity; eligible received amount minus previous/pending refunds bounds approval |
| Provider unavailable | Apply domain-specific fallback; stale availability/payment data is not fresh verification |

Each implemented action has a contract: actor, allowed starting state, required evidence/approval, record changes, customer communication and failure/recovery path. Chat takeover does not stop trusted background payment updates.

## 12. Payments, billing aur collections

Merchant-configured options include supported online payment, COD, cash at pickup, verified manual transfer and advance/balance. Payment requests are linked to the relevant agreement/version and provider account. Card credentials and banking passwords are handled by the authorized payment flow.

Provider signatures are verified, event duplication handled and actual transactions matched to merchant, currency, amount and relevant obligation. [Razorpay webhook documentation](https://razorpay.com/docs/webhooks/validate-test) confirms that events may repeat or arrive out of order. An incoming event, a financial transaction and an intended action have distinct identities.

COD tracks amount due, collection confirmation and courier remittance separately. Cash records identify the authorized staff member. Unallocated advances, refundable deposits and disputed amounts remain visible. Bank settlement is reconciled separately from customer collections; [Razorpay settlements](https://razorpay.com/docs/payments/settlements/) describes the net transfer after relevant adjustments.

### Correct document selection

India billing configuration distinguishes ordinary commercial bills for unregistered sellers, applicable tax invoices for registered taxable supply and bills of supply for relevant exempt/composition cases. An unregistered person cannot collect amounts as GST. The merchant/accountant approves applicable tax treatment; specialist cases need supported rules. See [CGST Act, sections 31 and 32](https://indiacode.gov.in/server/api/core/bitstreams/a348c7f5-37ea-4e15-8d06-93ca42daf206/content).

Quotation, order confirmation, bill/invoice and payment receipt are separate documents. Issue timing follows relevant supply/document rules; a COD transaction may have an invoice with payment outstanding. Bill generation must not depend on a universal payment-success trigger.

Applicable invoice serials have prescribed format requirements, including maximum 16 characters and financial-year uniqueness. Example series INV/26-27/000001 is illustrative. Issuer/series configuration and earlier issued numbers must be respected. Resending uses the same issued number. See [GSTN IRP document guidance](https://einvoice6.gst.gov.in/content/e-invoice-printing-process-mandatory-fields-modes-of-irn-generation/).

Where statutory e-invoicing applies, reporting to the authorized IRP and receiving relevant IRN/QR output is a separate requirement from producing a PDF. See [GSTN e-invoicing overview](https://tutorial.gst.gov.in/downloads/news/e_invoice_overview.pdf). Unsupported billing cases go to review or a supported accounting integration before automated document issue.

## 13. Owner dashboards aur metric definitions

| Metric | Definition and protection |
| --- | --- |
| Known customers | Distinct verified-linked customer records; do not claim deduplicated people where identity is unresolved |
| Enquiries | Meaningful customer requests, separately from individual message count |
| Accepted orders/jobs | Distinct accepted commercial records; visits/shipments do not multiply sales |
| Booked value | Agreed commitments under defined revision/cancellation and period rules |
| Net billed value | Issued billing amounts with relevant credit/debit adjustments; tax treatment stated |
| Verified collections | Actual received money, with refunds shown separately or explicitly netted |
| Outstanding | Due obligations after valid allocations and credits; deposits and mismatches separately visible |
| Settlement | Provider/bank transfer result, separate from gross collection |
| Completion | Capability-specific work delivered/collected/completed; financial closure separate |
| Reviews and issues | Actual submitted feedback and support records linked to source/order where possible |
| AI assistance | Recorded AI participation; not a claim of incremental revenue |

Every card opens the underlying records. Report timezone, period basis, refunds, cancellations and test-data exclusions are explicit. Profit is only displayed when required costs and definitions exist. Accounting revenue recognition is not inferred from a chat or payment label.

Home highlights next actions: accept, clarify, assign, prepare, approve, pack, collect, resolve. The daily summary is generated from calculated data. Example format: accepted work, verified collections, overdue work, unresolved issues and named next tasks. AI does not invent dashboard numbers.

## 14. Channels aur verified platform dependencies

WhatsApp supports official account connection and customer interaction through the merchant's connected business identity. [WhatsApp policy](https://whatsappbusiness.com/policy/) requires applicable opt-in/opt-out handling, templates outside the 24-hour service window and clear escalation paths. Channel/commerce eligibility is checked independently of category templates.

[Instagram Platform](https://developers.facebook.com/documentation/instagram-platform/overview) supports professional business/creator accounts with relevant authorization and access review. Required access for serving other businesses is a launch dependency. Instagram and WhatsApp permissions do not automatically authorize each other.

[Gmail scope documentation](https://developers.google.com/workspace/gmail/api/auth/scopes) distinguishes sending and inbox access, with sensitive/restricted permission and assessment requirements where applicable. Scope selection and verification are part of feature planning. Emails sent through a platform mail service are a different feature from reading a merchant's Gmail inbox.

### Provider pricing and access must be rechecked

Provider message allowances, billable categories, country rates, AI charges and integration access rules can change. Before implementing an integration or publishing paid plans, recheck the current [Meta developer pricing documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), the applicable rate card and the chosen provider agreement. Do not assume service replies or a particular usage volume are free.

Store effective dates, market/category rates, allowances and provider charges as updateable configuration. Meter actual billable usage and AI costs separately. Exact INR rates are an implementation and commercial-validation dependency; the financial examples below are hypothetical calculations, not current quotations. Chat length, image processing and media retention are separate measured cost drivers.

## 15. Architecture aur source ownership

Proposed logical components: responsive merchant workspace; customer-facing secure pages; authorized channel adapters; durable incoming-event queue; workflow/rules service; scoped AI interpretation; transactional records and reservations; document service; notification queue; reconciliation jobs; monitoring; platform admin.

Incoming account identifiers select the merchant through trusted mappings. AI retrieves only that merchant's permitted data. A proposed action passes authorization, current-version and prerequisite checks before business software writes records. Customer communication is sent from committed records. Retries must not produce duplicate business effects.

For each domain, choose the authoritative source: catalogue, price, stock by location, calendar, invoice issuer and collections. If a supported external system owns data, the connector's permitted write/reservation mechanism is used. Define stale-data tolerance, outage behaviour and conflict resolution. Avoid generic last-update-wins for money or commitments.

For physical operations, the merchant maintains walk-in sales, absences, delays and cash receipts. Quick mobile actions reduce update effort. The platform cannot verify an unrecorded physical change merely through AI.

## 16. Reliability, security aur operations

Merchant isolation applies to records, search, images, caches, queues, credentials, payment links, document links and support access. Tracking references alone do not grant access. Privileged actions require current authorization; support access is purpose-scoped and logged.

Incoming customer content cannot alter business permissions or instruct the system to expose private data. Images/messages are untrusted inputs. AI can draft a request; privileged actions execute only through restricted business operations.

Backups must be restored in a test. Retention and export rules distinguish operational messages, media and required financial records. Offboarding stops new automated actions, preserves pending responsibilities according to policy, provides authorized exports and revokes connections.

For incidents: identify affected work, pause unsafe actions, preserve events, notify the merchant, reconcile incomplete operations and resume after verification. Third-party outages remain distinguishable from internal failures. Hosted automation availability and human support hours are separate service commitments.

Production objectives for response delay, event backlog, availability and recovery will be selected after measurement and team-capacity review. No measured SLA or guaranteed uptime is claimed by this proposal.

## 17. Platform-owner admin aur commercial packaging

Platform admin shows merchants, workflow readiness, connection health, subscription state, usage, failures, onboarding/support tasks and service costs. Merchant GMV remains separate from platform revenue. Support can inspect only authorized data.

Packaging proposal: base workspace/capabilities; disclosed usage allowances and overages; optional assisted setup; separately scoped custom integration/service work. Plans must state enabled workflows, locations/staff, service coverage, data export and what happens at limits or subscription expiry. Financial history must not silently disappear when billing status changes.

Monthly contribution = net collected platform service revenue minus platform-borne AI, messaging/provider, infrastructure allocation and attributable recurring support/service cost. Merchant product payments do not enter platform SaaS revenue.

| Illustrative monthly calculation | Assumed amount |
| --- | --- |
| Platform service revenue, excluding taxes | Rs.2,000 |
| AI and image processing | Rs.180 |
| Platform-borne messaging/provider usage | Rs.120 |
| Hosting/media allocation | Rs.150 |
| Subscription collection/other variable cost | Rs.50 |
| Support: 2 hours at assumed Rs.300/hour | Rs.600 |
| Total costs shown | Rs.1,100 |
| Contribution before fixed engineering/company overhead | Rs.900 |

These are hypothetical values, not supplier quotes or recommended prices. If support becomes four hours at the same assumed rate, shown costs become Rs.1,700 and contribution becomes Rs.300. Rates and usage must be measured per merchant; averages can hide expensive accounts.

Illustrative acquisition cost Rs.1,500 plus four onboarding hours at Rs.300 gives Rs.2,700 unrecovered initial investment if no setup fee is collected. At constant positive Rs.900 monthly contribution, simple payback is three months; at Rs.300 it is nine months. This arithmetic excludes churn, fixed overhead and future usage changes.

## 18. Validation, acquisition aur release plan

Proposed discovery sample: observe 12 businesses across industries. Proposed pilot: six businesses, approximately two per supported base workflow, once each track is ready. These are practical research choices, not statistical proof of market demand.

Observe current work with permission. Record administrative minutes, repeated entries, corrections, missing handoffs and payment mismatches. Run comparable tasks through the proposed workflow. Use the merchant's natural work cycle, including relevant after-sales, to assess repeat use.

Initial acquisition experiment: founder-led demonstrations tied to a real observed problem and a clearly scoped paid pilot. Track contacts, qualified need, demonstration, payment, activation, correct completion and renewal. Record sales time and assistance cost. Referrals/partners are experiments after successful use, not guaranteed acquisition engines.

The first production milestone is a complete owner-controlled transaction cycle in one ready track. Additional tracks and channel features are enabled after their own acceptance gates. Category templates expand only over capabilities that work.

| Stage | Concrete outcome |
| --- | --- |
| Definition | Supported actions, records, authority and source ownership approved for build |
| Assisted prototype | Owner work list/detail and manual workflow useful; baseline tasks tested |
| Integration pilot | Official selected channel, payment mode and document flow verified |
| Limited production | Real supported work completes with monitored exceptions and reconciliation |
| Expansion | Additional tracks, templates, integrations and locations pass separate gates |

Team size, engineering budget, provider arrangement and operating coverage are still decisions to make. A reliable delivery date or all-in build budget is not invented here.

## 19. Acceptance tests aur release gates

1. Customer enquiry and walk-in entry both create correct records without false orders for simple questions.
2. Unclear product photo requests clarification; wrong variant cannot be silently substituted.
3. Two buyers cannot consume the same unique stock; two appointments cannot exceed configured capacity.
4. Old-quote acceptance/payment stays linked to its version and is reconciled.
5. Late payment after reservation expiry creates the appropriate availability exception.
6. Duplicate provider events and retries have one intended business/financial effect.
7. Manual payment later imported is matched without double collection.
8. Human takeover invalidates obsolete queued bot promises; trusted background events continue.
9. Partial fulfilment, cancellation and refund preserve completed work and correct outstanding balances.
10. Bill resend preserves the issued identity; authorized corrections keep history.
11. Staff and merchant isolation holds across records, images, jobs and document links.
12. Reports reconcile to records; tests do not enter live totals; partial bulk failures are visible.
13. Failed messages, provider outages and refunds create assigned recovery work.
14. Backup restoration and authorized export work with usable records.

Business gates: owners complete routine supported work without founder supervision; pre-agreed improvement is observed; recurring support cost is measured; paid continuation is tested; realistic contribution is positive; the common capability works across participating industries without unrelated custom builds.

No known unresolved critical financial, permission or cross-merchant data defect is acceptable at release. Zero observed critical failures in a small pilot does not prove perfect reliability; monitoring and incident response continue.

## 20. Decisions to lock before implementation

Confirm the first pilot merchants and which base track they need; current source of stock/calendar/billing records; payment/provider and channel route; intended first billing cases; data retention and support coverage; owner approval rules; staffing and delivery budget; paid-pilot offer and success criteria.

Recommended product statement: Orderparthy gives businesses a common owner workspace where customer conversations become confirmed orders, bookings or jobs. Every supported commitment retains its agreed scope, responsible person, resource availability, payment position and next action. Automation uses approved records, and exceptions stay visible until someone resolves them.

The next implementation artifact should turn this blueprint into screen specifications, record schemas, action contracts, integration tests and a sequenced backlog. Broad industry coverage remains the vision; measured merchant value and reliable supported workflows determine release readiness.
