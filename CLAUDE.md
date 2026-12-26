# PopcornPlay — ECC Engineering Instructions

This repository follows the **ECC workflow loop** (`https://github.com/affaan-m/ECC`) adapted specifically for **PopcornPlay**:

```text
plan -> test -> implement -> review -> verify -> remember -> improve
```

## Project Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS 4, Three.js, Video.js, LiveKit Client
- **Backend**: Express 5 (`server.ts` local/dev, `api/index.ts` Vercel), shared routes in `server/apiApp.ts`
- **Database & Auth**: Firebase Firestore + Firebase Authentication (`firebase-applet-config.json`, `firestore.rules`)
- **Production Domain**: `https://www.popcornplay.fun` (DNS managed by Vercel DNS)

## Standard Commands

```bash
npm run dev      # local dev server (tsx server.ts, port 3000)
npm run build    # production Vite build (dist/)
npm run lint     # TypeScript check (tsc --noEmit)
```

## Workflow Contract

See `.claude/rules/workflow.md`, `.claude/rules/security.md`, and `docs/MEMORY.md`:

1. **Plan**: Read relevant files first; define exact scope, files to edit, edge cases, and rollback risk.
2. **Test**: Write or define concrete verification criteria (unit/smoke/manual scenarios) before editing code.
3. **Implement**: Make minimal, surgical edits reusing existing helpers and patterns.
4. **Review**: Audit diff for security (auth checks, secret exposure, Firestore rules), performance, and edge cases.
5. **Verify**: Run `npm run build` and `npm run lint`; smoke-test modified API endpoints and flows.
6. **Remember**: Record non-obvious findings, architecture decisions, and gotchas in `docs/MEMORY.md`.
7. **Improve**: Track concrete follow-up refactors (splitting large files, adding automated tests, tightening quotas).

## Key Architecture Rules

- Keep all secrets strictly in server environment variables (AI Studio Secrets / Vercel Env). Never put real keys in `.env.example`.
- Protect all sensitive Express endpoints with `verifyFirebaseIdToken` / `verifyFirebaseUser`.
- Keep `firestore.rules` strict; test and lint before deploying rule changes.
- Avoid growing monolithic files (`src/store/usePopcornStore.tsx`, `src/components/CinemaRoom.tsx`, `server/apiApp.ts`); extract new features into focused modules where practical.
