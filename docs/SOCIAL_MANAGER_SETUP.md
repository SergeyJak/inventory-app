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

## Data handling

The dedicated production collection socialInboxMessages stores inbound text only, scoped to provider and configured account ID. Records expire 30 days after message time; reads exclude expired rows even before Mongo TTL cleanup. The admin view shows messages in pages of 50, grouped by pseudonymous conversation. Admin removal clears the text, sender, conversation, timestamp and account scope. Only the deduplication hash, expiry and a deletion marker remain until TTL. A changed account scope resets pagination. The Meta inbox is excluded from new full Mongo exports and automated backups to preserve its retention policy. The full Mongo export route accepts requests from the production inventory deployment only. Removal does not delete the Meta copy, synchronize unsent messages or prevent future messages. No raw webhook body is stored; no inbound text automatically reaches AI. Manually redact personal information before requesting a draft.

Before processing real customer data, document privacy notice, lawful basis, retention and deletion handling (including backups and provider deletion callbacks), verify MongoDB/hosting access controls, and establish an incident response process. No production inbox activation or outbound operations have been performed by this change.

## Verification

Run npm test and the security dependency audit. Test the disabled flag, invalid signature, authorized account, duplicate delivery, TTL, viewer access, account deletion, and mobile view. Confirm webhook delivery with controlled test messages, then verify the store account in Meta. Leave both flags off if any gate fails. Rollback: disable SOCIAL_INBOX_ENABLED and SOCIAL_DRAFT_ENABLED; existing stored rows retain TTL, and no outbound functionality is present.
