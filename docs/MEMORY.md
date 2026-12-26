# PopcornPlay — Project Memory (ECC Remember & Improve)

Living knowledge base updated at the end of each engineering cycle.

## Confirmed Architecture & Production Decisions

- **Stack**: React 19 + Vite 6 + Express 5 + Firebase Firestore/Auth + Vercel serverless (`api/index.ts` -> `server/apiApp.ts`).
- **Custom Domain**: `https://www.popcornplay.fun` (apex `popcornplay.fun` redirects `308` to `www`). Nameservers point directly to Vercel DNS (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) — manage future DNS records (e.g., Brevo SPF/DKIM/DMARC) in **Vercel -> DNS Records**, not Hostinger.
- **Dual Environments**: AI Studio preview and Vercel production have **separate** environment variables. Always verify Vercel env vars after adding/rotating secrets (no typos like `R2_ACCES_KEY_ID` or `R2_PUCLIC_URL`).
- **Firebase**: Config in `firebase-applet-config.json` (`gen-lang-client-0699701375`, DB `ai-studio-hivecinema-cb3c21ae-5af7-421a-9f22-0f620cf6aa9f`). Keep `popcornplay.fun` and `www.popcornplay.fun` in Firebase Auth Authorized Domains and Cloudflare R2 CORS.

## Verified Features & Fixes

- **Room code flow**: Public rooms join directly by code; uninvited private rooms require requesting access and remain listed in "Salles en cours" (`savedCodeRooms` stored per-user in `localStorage` so private uninvited rooms don't trigger member-list permission errors).
- **Private access approval notifications**: Approving a join request writes a persistent `roomInvites` doc so the requester receives an instant real-time notification even hours later with **Oui · Rejoindre / Non** buttons. Accepting after the room closed shows **`T'arrive trop tard, salle fermée`**.
- **Host leave & 3-minute rule**: Inside `CinemaRoom`, the actual host (`room.host_id === profile?.id`) cannot leave via the back button without closing the room. Browser/device Back (`popstate`) starts a 3-minute countdown (`hostGrace` persisted in `localStorage` + visible in Notifications) that auto-closes the room if the host doesn't return.
- **Per-user notifications**: Scheduled room notifications filter to rooms hosted by self, joined by self, hosted by friends, or saved by code.
- **Amis navbar**: Appears when `friends.length >= 1` with presence markers (green dot = online, projector icon = in room, red dot = offline), search/add by `@pseudo`, and invite-to-open-room flow.
- **API security hardening (Lot 1)**:
  - Removed leaked Sketchfab token from `.env.example` (owner must rotate the token on Sketchfab).
  - `/api/payments/notify/status` returns only `{ configured }` publicly; full details require verified admin token.
  - `/api/payments/notify`, `/api/voice/ice-servers`, and `/api/voice/livekit-token` require verified Firebase ID tokens and bounded rate limits; LiveKit `identity` is bound strictly to verified Firebase `uid`.
  - Replaced `innerHTML = ''` with `replaceChildren()` in `VideoJsPlayer`, `SketchfabViewport`, and `CinemaSeats3D`.
  - Added bounded cache pruning (`MAX_CACHE_ENTRIES = 500`).
- **Modularization, tests, CI & cleanup (Lot 2)**:
  - Removed leftover starter-template artifacts (`.mcp.json`, `skills-lock.json`, `.claude/skills/supabase*`, and `expo@claude-plugins-official` from `.claude/settings.json`).
  - Extracted pure helpers into `server/security.ts` (`pruneCache`, `checkRateLimit`, `isPrivateIpAddress`, `escapeHtml`, `cleanEnvVal`) and `src/lib/roomHelpers.ts` (`extractRoomCode`, `formatCountdown`, `isHostGraceExpired`, `isRoomVisibleInNotifications`, `mergeLiveAndSavedRooms`), wired across `server/apiApp.ts`, `usePopcornStore.tsx`, `FeedView.tsx`, and `App.tsx`.
  - Added 12 unit tests (`tests/security.test.ts`, `tests/roomHelpers.test.ts`) running via Node's built-in `node:test` + `tsx` (`npm test`, `npm run ci`) and added `.github/workflows/ci.yml`.

## Known Gotchas

- `server.ts` / `apiApp.ts` run on both long-lived Node (AI Studio) and serverless (Vercel): in-memory caches and rate-limit buckets reset on Vercel cold starts.
- Never return `Cache-Control: public` on `/api/voice/ice-servers` or `/api/sketchfab/status` (always `no-store`).
- Clean zero-width chars/quotes/prefix (`Bearer `, `Token `) when reading secret env vars pasted into hosting dashboards.
- Imports between local TypeScript files in `server/` must use `.js` extensions (e.g., `./security.js`) for Node ESM compatibility with `tsx` and Vercel.

## Backlog d'amélioration (Next Cycles)

1. **Rotate Sketchfab API token** in Sketchfab dashboard and update AI Studio + Vercel secrets.
2. **Deeper modular refactoring**: split `src/components/CinemaRoom.tsx` modals, `src/store/usePopcornStore.tsx` sub-domains, and `server/apiApp.ts` route groups into smaller modules.
3. **Server-side host grace auto-close**: move the 3-minute host timeout guarantee to a scheduled server job so closing the browser tab completely still closes abandoned rooms.
4. **R2 lifecycle & Firestore optimization**: add orphan media cleanup and consolidate overlapping `onSnapshot` listeners (currently 20 in `usePopcornStore.tsx`).

