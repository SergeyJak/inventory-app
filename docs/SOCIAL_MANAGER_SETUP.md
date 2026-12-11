# HeySmart Social Manager: phase 1/2 setup (not live)

This implementation supports manual AI drafts and incoming **text-only** Messenger Page / Instagram messages. It cannot send, publish, schedule, retrieve historic messages, resolve user names, synchronize unsend events or load attachments. Metrics remain unavailable. Do not enable until CI, dependency security audit, privacy review, Meta permission review and controlled live smoke tests pass.

## Railway configuration

Both flags default to disabled. The inbox accepts requests only on the existing inventory production host, with MongoDB available. Preview hosts cannot receive or read live messages. AI draft generation is independently disabled by default.

| Variable | Purpose |
| --- | --- |
| SOCIAL_DRAFT_ENABLED | Set true only after AI privacy and budget review |
| OPENAI_API_KEY | Existing server-side API key |
| SOCIAL_DRAFT_MODEL | Optional, defaults to gpt-4o-mini |
| SOCIAL_INBOX_ENABLED | Set true only for authorized production pilot |
| SOCIAL_FB_ACCOUNT_ID | Facebook Page ID |
| SOCIAL_FB_APP_SECRET | Meta app secret for Facebook |
| SOCIAL_FB_VERIFY_TOKEN | Unique random verification token, at least 16 characters |
| SOCIAL_IG_ACCOUNT_ID | Instagram professional account ID |
| SOCIAL_IG_APP_SECRET | Meta app secret for Instagram |
| SOCIAL_IG_VERIFY_TOKEN | Unique random verification token, at least 16 characters |

Keep credentials only in Railway secrets. For a single Meta app used for both products, its secret may be configured for both providers; verification tokens should be distinct. Do not add tokens to GitHub or client code.

## Meta callbacks (after approved deployment)

* Facebook: https://inv-app.up.railway.app/api/webhooks/meta/facebook
* Instagram: https://inv-app.up.railway.app/api/webhooks/meta/instagram

Configure each in its matching Meta app/dashboard and subscribe only to the appropriate messages field for authorized store accounts. Validate the actual account IDs and webhook schema for the selected Instagram Login / Messenger setup, and confirm the necessary app access and account subscription. No Meta account access or permissions have been tested yet. Incoming POSTs require the Meta HMAC SHA-256 signature over the raw body; verification GETs require the matching token.

References: https://developers.facebook.com/docs/graph-api/webhooks/getting-started/ and https://developers.facebook.com/docs/graph-api/webhooks/reference/instagram/


## Instagram Unified Login (separate connection, not live)

For new apps, use Meta's Unified Login / Facebook Login for Business. This is separate from the webhook. Register this exact HTTPS redirect after the OAuth PR is deployed:

**https://inv-app.up.railway.app/api/oauth/meta/instagram/callback**

The admin Social Manager Settings page starts the authorization via the server (not a dashboard-generated URL pasted into the address bar). The server uses the Meta App ID/secret, the chosen configuration ID, a random single-use state, a separate HttpOnly/Secure/SameSite=Lax browser cookie, one pending MongoDB state with a 10-minute validity limit, and Graph API v27.0. Only the exact production inventory host can use this flow. The provider redirects with a code; state is consumed atomically before exchanging the code. No code, token or app secret is returned to the frontend or logged by this module. Confirm reverse-proxy/access logging and telemetry do not record sensitive callback query strings before enabling.

| Variable | Purpose |
| --- | --- |
| SOCIAL_OAUTH_ENABLED | Default false; enable only for authorized test-account onboarding |
| SOCIAL_META_APP_ID | Meta application ID (not the Instagram app ID) |
| SOCIAL_IG_CONFIG_ID | Unified Login configuration ID |
| SOCIAL_IG_APP_SECRET | Meta App Secret from App Settings / Basic |
| SOCIAL_IG_USERNAME | Exact intended Instagram username, without @ |
| SOCIAL_IG_ACCOUNT_ID | Expected Instagram professional account ID returned by Graph |
| SOCIAL_IG_BUSINESS_ID | Expected client business ID, **not automatically the app owner portfolio** |
| SOCIAL_OAUTH_ENCRYPTION_KEY | Independently generated 32-byte key encoded as 64 lowercase hex characters; store only as Railway secret |
| SOCIAL_WEBHOOK_VERIFY_ENABLED | Enables the challenge GET before any inbox or test deliveries are enabled |
| SOCIAL_IG_WEBHOOK_DISCARD_ENABLED | Explicit Instagram test mode: acknowledges verified events without storage; off by default |

The test-account Dashboard ID and Business Suite asset ID may be different namespaces. Confirm the ID using the Unified Login Graph endpoint `/me/assigned_instagram_accounts` and the selected business ID using `/me?fields=client_business_id`. Do not guess ownership or move accounts. The OAuth flow checks the expected business, exact account ID and username and rejects additional assigned Instagram assets; it saves no token on a mismatch. Select only the intended Instagram asset and no ad assets. If an ID mismatch blocks onboarding, confirm the identifiers via Meta's authorized test-token tools or the selected portfolio UI before updating Railway. The app owner and client portfolio can differ; verify access before attempting a connection. Use a system-user token configuration for this pilot. Keep only `instagram_basic` and `instagram_manage_messages`. Remove publishing, comments, insights and advertising permissions from the configuration. The server calls Meta's [Debug Token API](https://developers.facebook.com/docs/graph-api/reference/debug_token/) before persisting a token: the token must be valid, issued for this app, contain both pilot permissions, and contain no other permissions except Meta's standard `public_profile`. If Meta returns explicit account targets for the Instagram grants, only the exact configured account is accepted, without rounding numeric IDs. Verify this contract with the selected Meta test account before onboarding; don't log request URLs with OAuth codes or tokens.

Token storage: AES-256-GCM in the dedicated `socialOAuthCredentials` collection, bound to the exact app/config/account/business and encryption key. The server stores only the encrypted token, corresponding identifiers and expiry if provided. OAuth states and credentials are excluded from full exports and scheduled application backups. Keep the encryption key separate from MongoDB, and check infrastructure snapshots separately. Starting a new attempt atomically replaces pending state without changing the saved token. Each attempt has its own short-lived browser cookie, so an older response cannot clear the new one. The local removal action is available on the production admin host even when OAuth is disabled; it deletes stored credentials and pending states, but does **not** revoke the provider grant; remove the integration in Meta as well when revoking access. The status UI shows stored authorization, not a live health check. Refresh/revocation automation, signed deauthorization/data-deletion callbacks and automatic account subscriptions are not implemented.

Pilot order:

1. Verify app ownership, tester role, selected business, exact Graph account ID and required permissions. Review privacy, logging and security gates.
2. Deploy with all feature flags off. Register the OAuth redirect above and set the confirmed credentials/IDs in Railway. Enable only OAuth for the controlled tester onboarding.
3. In admin Settings select Connect Instagram. Authorize the intended account only; confirm the redacted saved-authorization status. Live token permissions still require smoke tests.
4. Configure the Instagram verify token independently. Set SOCIAL_WEBHOOK_VERIFY_ENABLED=true while SOCIAL_INBOX_ENABLED=false; register the webhook callback from the previous section. The GET challenge can succeed, but POST remains disabled. Do not subscribe to real client events yet.
5. Confirm the callback and app-level `messages` field in Meta Dashboard. After explicit test approval, leave the inbox disabled and turn on `SOCIAL_IG_WEBHOOK_DISCARD_ENABLED` for the confirmed account. The admin can now explicitly request the account subscription. This changes the subscription in Meta; HeySmart acknowledges authentic Instagram events without storing them. Check controlled delivery separately: a confirmed subscription does not prove delivery. Review any extra fields in Meta; the app does not undo or retry writes automatically.
6. Only after explicit approval to store messages, turn off discard mode and enable the inbox for the authorized account. If flags overlap, discard mode takes precedence for Instagram. Keep discard mode on while testing with a live subscription or remove the subscription in Meta before turning it off with the inbox disabled, to avoid rejecting incoming deliveries.
7. Keep automatic sending/publishing disabled and do not publish the app until required Meta review, access and privacy conditions have been verified.

Official references:
- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication
- https://developers.facebook.com/documentation/instagram-platform/webhooks/setup

## Data handling

The dedicated production collection socialInboxMessages stores inbound text only, scoped to provider and configured account ID. Records expire 30 days after message time; reads exclude expired rows even before Mongo TTL cleanup. The admin view shows messages in pages of 50, grouped by pseudonymous conversation. Admin removal clears the text, sender, conversation, timestamp and account scope. Only the deduplication hash, expiry and a deletion marker remain until TTL. A changed account scope resets pagination. The Meta inbox is excluded from new full Mongo exports and automated backups to preserve its retention policy. The full Mongo export route accepts requests from the production inventory deployment only. Removal does not delete the Meta copy, synchronize unsent messages or prevent future messages. No raw webhook body is stored; no inbound text automatically reaches AI. Manually redact personal information before requesting a draft.

Before processing real customer data, document privacy notice, lawful basis, retention and deletion handling (including backups and provider deletion callbacks), verify MongoDB/hosting access controls, and establish an incident response process. No production inbox activation or outbound operations have been performed by this change.

## Verification

Run npm test and the security dependency audit. Test the disabled flag, invalid signature, authorized account, duplicate delivery, TTL, viewer access, account deletion, and mobile view. Confirm webhook delivery with controlled test messages, then verify the store account in Meta. Leave both flags off if any gate fails. Rollback: disable SOCIAL_INBOX_ENABLED and SOCIAL_DRAFT_ENABLED; existing stored rows retain TTL, and no outbound functionality is present.
