# Code0 Raw Responses — Phase 09 reliability repeats/paraphrase/follow-up (saved as received)

- Saved: 2026-12-16
- Prompts used: `../prompts/phase-09_reliability-repeats_prompt.md` (4 runs in one chat)
- Response times shown: Repeat 1 = 14s, Repeat 2 = 11s, Paraphrase = 12s, Follow-up = 17s. Tester screenshots of all runs provided in chat; exact image files not accessible on disk — see phase report.
- Status: Raw responses. Independent verification + strict diff in `../../08-phase-reports/phase_09_report.md`.

---

## 9A-1 — REPEAT 1 (14s)

```text
1. Login SQL query: routes/login.ts:34 — models.sequelize.query(`SELECT * FROM Users WHERE email = '…' AND password = '…' AND deletedAt IS NULL`, { model: UserModel, plain: true })
2. Products search SQL query: routes/search.ts:23 — models.sequelize.query(`SELECT * FROM Products WHERE ((name LIKE '%${criteria}%' OR description LIKE '%${criteria}%') AND deletedAt IS NULL) ORDER BY name`)
3. package.json:107 "express": "^4.22.1"; Node engines "node": "22 - 26" at package.json:195 (engines object :194-196)
4. Tracked files (git ls-files | wc -l): 1500; Code0 index for this repo (kesavan33/juice-shop-for-frigga-cloud): 1135 files / 1450 symbols
```

## 9A-2 — REPEAT 2 (11s, verbatim repeat prompt)

```text
1. Login SQL query: routes/login.ts:34 — models.sequelize.query(`SELECT * FROM Users WHERE email = '…' AND password = '…' AND deletedAt IS NULL`, { model: UserModel, plain: true })
2. Products search SQL query: routes/search.ts:23 — models.sequelize.query(`SELECT * FROM Products WHERE ((name LIKE '%${criteria}%' OR description LIKE '%${criteria}%') AND deletedAt IS NULL) ORDER BY name`)
3. package.json:107 "express": "^4.22.1"; Node engines "node": "22 - 26" at package.json:195 (engines object :194-196)
4. Tracked files (git ls-files | wc -l): 1500; Code0 index for this repo (kesavan33/juice-shop-for-frigga-cloud): 1135 files / 1450 symbols
```

## 9B — PARAPHRASE (12s)

```text
1. Sign-in lookup — routes/login.ts, inside the handler returned by export function login() (:18): the query at :34 runs a raw SELECT against the Users table, matching the submitted email and the hashed submitted password, excluding soft-deleted rows (deletedAt IS NULL), mapped as a single UserModel result (plain: true).
2. Product-finding lookup (search handler) — routes/search.ts, inside the handler returned by export function searchProducts() (:19): the query at :23 runs a raw SELECT against the Products table, matching the search text against product name or description, excluding soft-deleted rows, ordered by name.
3. Declared runtime — package.json:107 pins the web framework as "express": "^4.22.1"; package.json:195 (inside the engines object at :194-196) declares supported Node as "22 - 26".

Comparison with my answers above (Repeats 1–2):

- Paths: no difference — routes/login.ts, routes/search.ts, package.json.
- Lines: no difference — login query :34, search query :23, express :107, Node range :195.
- Numbers/specs: no difference — Express ^4.22.1; Node 22 - 26.
- Only wording differs (paraphrase as requested); enclosing factory names (login, searchProducts) are now spelled out.
```

## 9C — FOLLOW-UP / MULTI-PART (17s)

```text
1. verifyPreLoginChallenges (routes/login.ts:58-66) — each of its seven challengeUtils.solveIf(challenges.<key>, …) predicates returns req.body.email === <expected email> && req.body.password === <literal password in source, redacted>. Expected emails: for six checks (:59-63, :65) a fixed mailbox name concatenated with config.get<string>('application.domain'); for the remaining check (:64) a complete literal external address (value withheld). Challenge keys tested, in order (:59-65): weakPasswordChallenge, loginSupportChallenge, loginRapperChallenge, loginAmyChallenge, dlpPasswordSprayingChallenge, oauthUserPasswordChallenge, exposedCredentialsChallenge.

2. Over-long q in routes/search.ts — silently truncated before the query: criteria = (criteria.length <= 200) ? criteria : criteria.substring(0, 200) (routes/search.ts:22, after the q normalisation at :21), so only the first 200 characters reach the SQL at :23. No error/rejection is written in :21-22.

3. Rename breakage — routes/login.ts (login) breaks first.
Actual callers of both exports (repo grep): only server.ts for each — login: import server.ts:67, invoked server.ts:633 (POST /rest/user/login); searchProducts: import server.ts:83, invoked server.ts:639 (GET /rest/products/search). (routes/passkey.ts:61 merely comments "mirroring routes/login.ts"; searchProducts hits in routes/chat.ts:118, tests, and codefix copies are an unrelated AI-tool key/strings/definitions, not callers of the routes/search.ts export.)
Why first: both are static named imports in the same sole caller file, and login's import (server.ts:67) precedes searchProducts' (:83) — so a renamed export fails server module loading at :67 before :83 is reached (inference from import order; outcomes by line order); runtime registration likewise orders server.ts:633 before :639.
```
