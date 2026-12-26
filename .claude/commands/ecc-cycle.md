Execute the full **ECC workflow loop** on the user's task:

`plan -> test -> implement -> review -> verify -> remember -> improve`

1. Read `docs/MEMORY.md` and the exact files related to the task.
2. Output a concise plan (max 5 bullets) covering scope and edge cases.
3. Define verification steps/tests before writing code.
4. Implement cleanly with minimal, surgical changes.
5. Review against `.claude/rules/security.md` (secrets, auth tokens, Firestore rules, rate limits, DOM safety).
6. Run `npm run build` and `npm run lint`, and smoke-test any touched API endpoints.
7. Update `docs/MEMORY.md` with confirmed lessons and concrete next improvements.
