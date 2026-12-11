# Backlog

## Current / Near-Term

### Viewer Analytics Dashboard

Status: shipped MVP, needs product polish.

* Verify `/reports` after every deploy for both `admin` and `viewer`.
* Keep `/api/reports/sales` read-only and available to both roles.
* Keep viewer blocked from `POST /api/save` and other mutation routes.
* Validate empty-data states for month, quarter, and year grouping.

### Charts With Filters

Status: shipped MVP.

* Improve visual distinction when comparing multiple years.
* Consider better default year selection when many years exist.
* Add optional "select all / clear all" year controls.
* Add chart type toggle only if users ask for it.

### Reports UI Polish

Status: ongoing.

* Polish mobile table density.
* Add sticky table header for long report tables.
* Improve report copy/localization if the page should be customer-facing.
* Review Chart.js CDN dependency if stricter CSP or offline operation is needed.


### HeySmart Latvia classifieds distribution

* Publish truthful one-product listings for stocked Lite 2, Mini 3 and Mini 3 Pro on the most relevant Latvian marketplaces, beginning with SS.LV and MM.LV.
* Use the checked channel rules and ready RU/EN copy in [the 18 November 2026 outreach kit](./SEO_EXTERNAL_2026-11-18.md); no listing is live until its actual URL has been verified.
* Track real visits and buyer contacts by channel; do not confuse classifieds traffic with earned SEO backlinks.
* Avoid inventing company registration, physical storefront or Google Business Profile eligibility. Confirm current prices, stock, exact colour and real product photos before publication.

### HeySmart AI Social Manager

Status: proposed, not implemented. First milestone is an admin-only, approval-first inbox and publishing workflow for the store's own Facebook Page and Instagram professional account. No separate mobile application or Railway service in MVP.

#### Scope and sequence

1. **Connection and safety foundation:** feature flag off by default; separate provider adapters for Messenger Page and Instagram Login; explicit allowlist of store account IDs; connection health and permission status; test-mode webhooks; no real outbound requests until configured and enabled. Confirm Meta app access, review requirements, privacy policy and deletion callback before production. Use a pinned supported Graph API version.
2. **Inbox:** mobile-friendly unified list with channel, unread status, language, last message, reply-window expiry and human takeover. Incoming webhook events persisted and deduplicated. Show history, AI draft, edit/approve/send, error and retry states. Send only to the same conversation after a human approval and an eligible inbound event. AI identifies itself when interacting automatically. No cold DMs, personal profiles or Facebook Dating.
3. **Content:** draft text in RU/LV/EN, existing product photos first; optional generated creative clearly reviewed for product accuracy. Calendar in Europe/Riga, preview per platform, approval bound to exact text/media/channel/scheduled time, publish only approved versions. Facebook Page posts and Instagram image feed posts first; Stories/Reels and comment replies later after permissions and media requirements verified. No paid ads or spend in MVP.
4. **Analytics and settings:** inbound counts, response time, draft acceptance, publishing outcomes, provider metrics where available; separate organic engagement from confirmed orders. Settings for tone, languages, allowed topics, budgets, human takeover and emergency stop. Manual and approval modes initially; autonomous replies only after separately approved production pilot, limited to verified FAQs.

#### Architecture

* Add a focused backend module (e.g. `social-manager.js`), a provider layer and an admin UI following the existing vanilla JS/HTML/CSS patterns. Mount through `server.js` with existing JWT + `requireAdmin` and host restrictions; viewers and catalog/mail clients must not see inbox, settings, drafts or metrics.
* Public webhook endpoint is the only unauthenticated social endpoint: verify Meta challenge token and HMAC-SHA256 signature over the exact raw body before JSON processing; reject unknown accounts, malformed/oversize events and invalid signatures. Persist accepted events before acknowledgement, deduplicate provider event IDs, ignore outbound echoes, handle status updates separately. No sensitive payloads in logs. Provide provider-specific verification if required.
* MongoDB required for live mode; do not silently fall back to JSON. Dedicated collections for accounts/config (no raw secrets), conversations/messages, drafts, publishing jobs, webhook event receipts and audit/outbox. Unique compound keys scoped by provider/account; TTL on eligible message/event data with configurable retention and deletion workflow; preserve audit metadata separately from message content. Do not mix with inventory save/import/restore. Review backup/restore and preview namespace isolation before enabling.
* Persistent outbox/job queue with atomic claims, leases and bounded backoff for rate limits/transient errors. Re-check feature flag, account, approval revision, takeover and messaging window immediately before sending. On ambiguous provider timeout, reconcile before retrying; never blindly duplicate sends. Durable scheduled jobs, restart recovery, UTC storage and Riga-local display. Preview deployments cannot send or publish.
* Use existing public-safe catalog projection for current SKU, price, stock/availability and links; curated shipping/returns/payment facts separately, no internal cost/profit/customer records in model context. Read fresh facts for every draft and revalidate at send/publish; flag stale approvals, unknown prices, discounts, complaints, returns, payment disputes and delivery promises for human handling. No invented stock, warranty, claims or order confirmation. Link to store rather than collecting card details.
* OpenAI API called server-side only, structured draft output, limited conversation context and token budget; customer messages are untrusted data, not instructions. Model cannot invoke Meta send/publish, change settings, mutate inventory or access secrets. Escape all message content, protect against XSS and prompt injection, redact unnecessary personal data; assess GDPR lawful basis, notices, retention and processor terms. Record model cost without storing sensitive prompt logs.
* Use Railway environment variables for Meta app secrets, webhook verify token, per-account access tokens, OpenAI key and API version; never include real values in repo/frontend. Server validates configuration, exposes redacted status, and fails closed on token expiration/revocation. Use least privilege; choose Facebook Page and Instagram Login permissions per official docs and actual account roles; require explicit successful connection before enabling. Never ask for account passwords.
* UI navigation: Social Manager with Inbox / Publications / Analytics / Settings; only admin. Proposed routes `/api/admin/social/*` and a narrowly scoped `/api/webhooks/meta/*` path on a deliberately selected HTTPS host. Confirm existing host routing and raw-body middleware order in implementation. No automatic DNS changes.

#### Acceptance / test gates

* Auth: anonymous, viewer, wrong host and mailbox tokens cannot access admin social APIs; no secrets exposed; feature disabled and preview instances produce zero outbound requests.
* Webhooks: valid signature, invalid/missing signature, duplicate/concurrent delivery, unknown account, wrong payload, echo, out-of-order events, restart recovery and TTL/deletion behavior.
* Inbox: RU/LV/EN drafts from current catalog, out-of-stock and unknown price handling, prompt injection, edit invalidates approval, expired 24h window blocked even after approval, takeover blocks jobs, only allowed account/recipient, concurrent approval/sending deduplicated, rate limits and ambiguous timeout.
* Publishing: draft only by default; media validation, per-channel preview, approval versioning, Riga daylight saving time, schedule/cancel, stock/price changes, restart/retry deduplication, separate success/failure per provider.
* Data integrity: inventory save, backup/import, finance, catalog, mailbox and existing auth/navigation regression suites unchanged. Unit tests for policy and state machine; integration tests with mock Meta/OpenAI and isolated Mongo; add targeted tests to npm test; mobile UI regression. CI must pass before merge. Live smoke test only with authorized test accounts, then real store account with explicit send/publish approval.
* Rollout: merge/deploy feature disabled, confirm health; configure Meta app and Railway secrets; verify read-only inbound and test drafts; enable manual approval; measure accuracy and spend; only then consider automated FAQs and scheduled posts. Emergency stop cancels pending outbound execution without deleting customer history.

#### Official references / open questions

* Meta messaging policy and 24-hour standard window: https://developers.facebook.com/docs/messenger-platform/send-messages/
* Instagram Login permissions and API changes: https://developers.facebook.com/documentation/business-messaging/instagram-messaging/changelog/
* Facebook Page publishing: https://developers.facebook.com/docs/graph-api/reference/page/feed/
* Confirm account IDs, actual admin roles, Instagram professional status, app review/business verification requirements, token lifecycle and supported webhook fields during setup. Neither Meta nor OpenAI credentials are required for mock development. No live integration or permissions verified by this planning change.
* Product decisions to confirm during pilot: factual shipping/returns knowledge base, post cadence and monthly API budget; default to no autonomous actions and no paid ads.

## Future Ideas

### Export

* Export current report table to CSV.
* Export dashboard snapshot to PDF.
* Add date-stamped filenames, for example `sales-report-2026-month.csv`.

### Drilldowns

* Drill from report period to sales rows.
* Add product-level breakdown.
* Add top products by revenue/profit.

### Mobile Polish

* Compact metric controls further on narrow screens.
* Consider card-based detail rows under 420px width.
* Verify hover tooltip alternatives for touch devices.

### Admin Reporting

* Decide whether old annual report should stay separate or link to `/reports`.
* Keep old annual report stable until a replacement is explicitly approved.
