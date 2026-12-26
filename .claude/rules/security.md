# Security Rules (PopcornPlay)

- **Secrets**: Keep all private keys/tokens only in server `process.env` (AI Studio Secrets / Vercel Env). `.env.example` must contain only empty placeholders.
- **API Auth**: Require a verified Firebase ID token (`Authorization: Bearer <idToken>`) on routes that mint tokens, return TURN credentials, send emails, or presign uploads.
- **Admin Endpoints**: Check verified email against `ADMIN_NOTIFY_EMAIL` server-side before returning diagnostic metadata (`adminEmail`, `smtpHost`, etc.).
- **Identity Binding**: Never trust client-supplied user IDs for privileged tokens (e.g., bind LiveKit `identity` strictly to verified Firebase `uid`).
- **Rate Limits & Memory**: Use `checkRateLimit(...)` with bounded maps and `pruneCache()` for in-memory caches.
- **DOM Safety**: Use `replaceChildren()` instead of `innerHTML = ''` when clearing containers.
- **Firestore**: Enforce strict field allowlists, verified email checks, and bounded queries (`limit(...)`). Never weaken `firestore.rules` to work around UI bugs.
- **Proxies**: Keep outbound fetch hosts/IPs validated against loopback/private/link-local ranges.
