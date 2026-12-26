# ECC Workflow Loop (PopcornPlay)

Every non-trivial change follows these 7 sequential stages:

1. **Plan**
   - Inspect the exact target files and related callers before editing.
   - Check `docs/MEMORY.md` so known gotchas and decisions are respected.
   - Keep scope tight and explicitly list files to touch.

2. **Test**
   - Define how the change will be proven before coding: expected HTTP codes, UI states, Firestore rules behavior, or unit test cases.
   - Prefer automated tests as the test suite grows; otherwise specify repeatable smoke commands (`curl`, `tsc --noEmit`, `npm run build`).

3. **Implement**
   - Make minimal, surgical changes matching existing conventions.
   - Avoid duplicating helpers; reuse shared server auth/rate-limit helpers and store hooks.

4. **Review**
   - Check `.claude/rules/security.md` against the diff.
   - Watch for stale closures, unhandled promise rejections, unbounded caches/listeners, and Vercel serverless cold-start behavior.

5. **Verify**
   - Run `npm run build` and `npm run lint` after edits.
   - Restart and smoke-test `/api/*` routes whenever `server/` changes.
   - Confirm zero new TypeScript or runtime warnings.

6. **Remember**
   - Append durable learnings, verified root causes, and environment quirks to `docs/MEMORY.md`.

7. **Improve**
   - Note any follow-up refactoring or missing test coverage under `Backlog d'amélioration` in `docs/MEMORY.md`.
