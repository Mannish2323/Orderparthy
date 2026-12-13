# Orderparthy — pending kaam aur launch flow

**13 December 2026 · Automation aur inventory pilot**
Production scheduler har minute runs record karta hai. Staging mein missing aur stale heartbeat, overdue jobs aur uncertain delivery alerts verify hue. Production aur protected preview ke worker logins alag hain. Paid providers aur live customer messages off hain. Real provider delivery aur live payment pilot abhi pending hain.

**P0 · 12 December 2026** — Protected feature preview aur live site ab ek hi prelaunch Supabase project use karte hain. Sabhi 9 migrations lag gayi hain. Local fresh install, upgrade, backup restore aur owner isolation pass hue. Preview mein sirf synthetic data use karo. Test accounts aur orders live site ke database mein bhi rahenge. Live providers band rakho. Real customers se pehle [preview ko isolate karo aur shared database se preview worker ka access hatao](infrastructure.md#environment-variables).

**P1 · 13 December 2026** — [Login, password reset, MFA aur Founder Admin](account-security.md) ke liye dasvi migration lag gayi hai. Local Supabase Auth, SMTP capture, PostgREST aur Chromium mein signup aur reset check hue. Production test signup aur unconfirmed login rejection verify hue. Real inbox delivery, successful hosted login, owner ka MFA aur founder access abhi verify karna baaki hai. Default sender sirf team test ke liye hai.

**Inventory verification** — [Stock adjustment, quantity limits aur checkout](product-quantity.md) mobile aur desktop par synthetic data se check kiye. Hosted owner account par payment aur pickup ka flow repeat karna baaki hai.

**Pehla target** — Staging par ek test business, ek WhatsApp test number aur ek SKU ke saath enquiry se paid order aur delivery tak ka flow complete karo. Pehle AI assisted mode mein owner har proposal review kare. Successful checks ke baad selected rules ko automatic mode mein chalao.

## 1. Kis order mein kaam karna hai

| Step | Pending kaam | Pehle kya chahiye | Complete kab maanenge |
| --- | --- | --- | --- |
| 01 · Staging | Prelaunch pilot ke liye protected preview ki Data API aur worker connectivity check karo. Real rollout se pehle alag staging project mein migrate karke checks repeat karo. | Branch ka reviewed build | Fresh install, upgrade aur backup restore pass hon. Owner A ko owner B ka data na dikhe. |
| 02 · Login aur founder | Approved mailbox mein confirmation aur reset verify karo. Verified founder account ko MFA ke baad assign karo. Public onboarding se pehle custom SMTP lagao. | 01 | Normal account aur expired session ko admin access na mile. Verified founder real TOTP ke saath sign in, sign out aur access revoke kar sake. |
| 03 · Business setup | Test catalogue, SKU price, stock, automation cap, hours, FAQ, shipping, photo aur permissions configure karo. | 02 | Draft answer customer ko na mile. Approved FAQ, actual stock aur correct price test mein dikhein. Private photo upload, matching aur removal verify ho. |
| 04 · Worker aur approvals | Production scheduler aur health probe active hain. Operator ke alert destination aur supervised pilot ko verify karo. | 01–03 | Worker restart, retry, approval, rejection, emergency stop aur human takeover mein duplicate action na ho. |
| 05 · WhatsApp | Meta test number map karo. Signed webhook, reply permissions, image download aur opt-out test karo. | 04 aur Meta credentials | Ek message se ek inbox event bane. Owner-approved reply test phone par aaye. Duplicate webhook, expired window aur STOP ke baad extra send na ho. |
| 06 · Order aur Razorpay | Test merchant, payment link aur signed capture webhook configure karo. Wrong amount, late payment aur manual collection ke baad duplicate capture test karo. | 05 aur Razorpay test account | Exact amount ek baar credit ho. 15-minute hold expire hone par stock wapas aaye. Mismatch review mein jaye. |
| 07 · Billing aur fulfilment | Issuer, invoice numbering, tax applicability aur refund process accountant ke saath verify karo. Tracking, delivery update aur closing report reconcile karo. | 06 | Order, collection, invoice aur report ke amount match hon. Applicable tax documents aur customer support process ready hon. |
| 08 · Controlled rollout | Load test, data retention, access logs, token rotation, restore drill, alerts, incident owner aur rollback verify karo. | 01–07 aur pilot mein use hone wale optional tracks | Review ke baad release approve ho. Ek consented merchant ke supervised pilot mein real delivery aur payment records reconcile hon. |
| 09 · Commercial launch | Hosting plan, provider cost, commercial pricing, subscriptions, terms, privacy aur support readiness review karo. | 08 ka measured result | Failed actions, wrong replies, handovers, cost per order aur payment exceptions review karke rollout decision record ho. |

**Provider activation ka order** — Account authorization → founder ka API decision → business-specific permission → server par account mapping aur credentials → owner consent → test account se validation → approved live activation. Credentials GitHub, issue ya chat mein mat daalo.

## 2. Customer ke flow mein kya test karna hai

### Enquiry se delivery

1. Customer WhatsApp par message ya product photo bheje. Inbox mein account, sender aur message ID match karo. Same event dobara aaye to duplicate record na bane.
2. Approved FAQ aur live catalogue se reply taiyar ho. Unclear photo ya unknown policy par owner ko handover ho. Sirf enquiry se order na bane.
3. Customer `QUOTE BAG01 2` bheje. Price, quantity, pickup ya shipping aur total check karo. Quote 24 hours valid hai. Is stage par stock reserve nahi hota.
4. Wahi customer `CONFIRM <code>` bheje. Price, stock, quantity limits aur permissions dobara validate hon. Order ke liye 15-minute hold bane. Last unit ke liye do buyers compete karein to sirf ek reservation bane.
5. Online checkout mein Razorpay link aaye. Signed paid event par merchant, link, order, INR amount aur hold verify hon. Screenshot se payment confirm na ho. Cash ke liye owner collection alag record kare.
6. Full payment ke baad invoice rule aur issuer settings check karo. Pickup ke liye preparing → ready → completed. Shipping ke liye tracking reference → dispatched → completed. Closing report mein booked, collected aur outstanding alag check karo.

### Booking, follow-up aur complaint

- **Booking** — `BOOK YYYY-MM-DD HH:MM` → IST hours aur availability check → approval ya automatic confirmation. Same slot dobara book na ho. Abhi ek resource ke 30-minute slots supported hain.
- **Follow-up** — `REMINDERS ON` → eligible open quote ya unpaid reservation → ek reminder. Payment, expiry, `REMINDERS OFF` aur `STOP` ke baad pending send dobara validate karo.
- **Complaint** — Complaint detect ho → bot pause ho → owner conversation le → purane queued replies cancel hon → resolution ke baad owner resume kare. Customer opt-out ko alag respect karo.
- **Uncertain delivery** — Timeout ke baad provider ka status check karo. Delivery ka result clear hone se pehle duplicate message ya payment link mat bhejo.

## 3. Parallel aur advanced pending work

In tracks ko alag test karo. Jo feature pilot mein enable hoga, uska check rollout se pehle complete karo.

- [ ] **AI aur images** — Paid model ka privacy review, provider budget aur real usage matching. Hindi, Hinglish aur English FAQ accuracy, similar products aur low-confidence handover evaluate karo. Current matching local colour aur layout similarity par based hai.
- [ ] **Instagram** — Professional account authorization, Meta permissions, signed events, photo handling, token revocation aur actual reply delivery.
- [ ] **Gmail** — OAuth consent, refresh/revoke, thread replies, attachments aur high-volume sync. Current poll pichhle din ke latest 100 inbox messages tak limited hai.
- [ ] **CRM aur team** — Verified cross-channel identity, customer correction/export/deletion, staff roles, assignments, branches aur bulk imports.
- [ ] **Quotes aur bookings** — Multi-item quotes, custom work, version approvals, rescheduling, cancellation, multiple resources aur calendar sync. Current automated quote ek fixed-price SKU ka hai.
- [ ] **Money aur delivery** — Refunds, settlement matching, COD/advance policy, applicable GST documents, courier sync aur returns. Current invoice non-tax hai aur tracking owner enter karta hai.
- [ ] **Reporting** — Larger datasets, provider statements, merchant subscriptions aur platform revenue ko customer collections se alag reconcile karo.

## 4. Release evidence

Har step ke liye tested commit, environment, date, expected result, actual result aur unresolved issue record karo. Secret ya customer data share kiye bina redacted evidence link karo. Failed rollout par sending pause karo, affected channel mapping disable karo aur payment evidence preserve karo.

Setup ke liye [automation runbook](automation.md), [founder access](platform-control.md), [phase register](master-development-register.md) aur [acceptance criteria](acceptance-criteria.md) dekho.
