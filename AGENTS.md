# PopcornPlay Workspace Guidelines

This is a **full-stack React + Vite + Express + Firebase Firestore** web application (`PopcornPlay`), deployed both on AI Studio and Vercel (`https://www.popcornplay.fun`).

## Stack & Commands

- Frontend: React 19, TypeScript, Vite 6, Tailwind CSS 4, Three.js, Video.js, LiveKit Client
- Backend: Express 5 (`server.ts` locally/dev, `api/index.ts` on Vercel), shared app in `server/apiApp.ts`
- Database & Auth: Firebase Firestore + Firebase Authentication (config in `firebase-applet-config.json`, rules in `firestore.rules`)
- Media & Voice: Cloudflare R2 (presigned uploads), Cloudflare Realtime TURN / LiveKit, Sketchfab 3D avatars, TMDB catalog

```bash
npm run dev      # local dev server (tsx server.ts on port 3000)
npm run build    # production Vite build (dist/)
npm run lint     # TypeScript check (tsc --noEmit)
```

## Security & Conventions

- Never commit real API keys or secrets to `.env.example` or source files. Store secrets in server environment variables (AI Studio Secrets / Vercel Environment Variables).
- Protect server routes with Firebase ID token verification (`verifyFirebaseIdToken` / `verifyFirebaseUser`) before minting tokens, returning TURN credentials, sending notifications, or presigning uploads.
- Prefer `replaceChildren()` over `innerHTML = ''` for DOM resets.
- Keep `firestore.rules` strict and redeploy rules whenever modified (`npx eslint firestore.rules`).
- Custom domains: DNS for `popcornplay.fun` is managed by Vercel DNS (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`). Keep `popcornplay.fun` and `www.popcornplay.fun` allowlisted in Firebase Auth Authorized Domains and Cloudflare R2 CORS.

## ECC Engineering Loop

Follow the 7-step loop on every change (see `CLAUDE.md`, `.claude/rules/workflow.md`, `.claude/rules/security.md`, and `docs/MEMORY.md`):

`plan -> test -> implement -> review -> verify -> remember -> improve`

