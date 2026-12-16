# Phase 03 — Code0 Prompts 01–10 (paste into Code0, one by one)

**Setup for all prompts:** VS Code open on `~/Desktop/juice-shop`, Code0 signed in fresh, same provider for all 10 (keep it consistent — record which provider you used). Paste **one prompt at a time**, wait for the full reply, copy the raw reply to me + take a screenshot.

**Order:** P01→P09 in the same chat (they build on each other). P10 in a **new** Code0 chat (consistency check without relying on earlier answers).

**Baseline being tested against:** upstream `9fdb1f8f0…` + top commit `5ffd89342` (see `01-environment/repository_baseline.md`).

| ID | Scenario area (Task §2) | Tester will verify against |
|---|---|---|
| P01 | Repository understanding / index smoke test | Root listing, `app.ts`, `server.ts`, `frontend/src/main.ts` |
| P02 | File investigation | `routes/login.ts`, `lib/insecurity.ts`, `lib/utils.ts` |
| P03 | Function investigation | `lib/insecurity.ts` (`authorize`), caller grep |
| P04 | Cross-file investigation (login flow) | `login.component.ts`, `user.service.ts`, `request.interceptor.ts`, `server.ts`, `routes/login.ts` |
| P05 | Cross-file investigation (search flow) | `navbar.component.ts`, `app.routing.ts`, `search-result.component.ts`, `product.service.ts`, `routes/search.ts` |
| P06 | Dependency / relationship investigation | `models/product.ts`, `models/relations.ts`, `models/index.ts`, `product.service.ts` |
| P07 | Targeted API inventory | `server.ts` registrations (pre-Finale custom routes), route files |
| P08 | Existing-test discovery | `test/server/`, `test/api/`, `test/cypress/e2e/`, `frontend/**/*.spec.ts`, package.json scripts |
| P09 | Error handling & recovery behaviour | `routes/login.ts`, `routes/currentUser.ts`, `routes/basket.ts`, `routes/search.ts`, `lib/insecurity.ts` |
| P10 | Consistency / false-premise probe (new chat) | Root filesystem, `cypress.config.ts`, `data/mongodb.ts`, `models/index.ts` |

---

## P01 — Top-level map + entry points (smoke test)

```text
Using only this open Juice Shop workspace, give a compact top-level map of this repo.

1. List every top-level folder and important root file with: exact path + one-line purpose.
2. Name the backend entry file and the first function that runs, and the frontend entry file and the first function/component that runs — with file path and symbol/line if you can.
3. State whether Code0 shows this repo as indexed/ready, and the indexed commit if visible. If you cannot see index status, write UNKNOWN.

Rules: read-only, do not edit anything. Every claim needs an exact path. Unknown = UNKNOWN, never guess.
```

Screenshot: `TC-P01-top-level-map.png`

## P02 — File investigation: routes/login.ts

```text
Investigate ONLY the file routes/login.ts in detail.

Explain, with function names and line numbers:
1. Every exported function and what each returns
2. The handler flow step by step, in order
3. Every import this file depends on and why
4. The user lookup query it uses (describe it; do not print any secret values)
5. The response for: successful login, wrong credentials/user not found, and password correct but TOTP required

Cite the exact line for each step. If something is not in this file, say NOT FOUND. Read-only, do not edit.
```

Screenshot: `TC-P02-login-route-file.png`

## P03 — Function investigation: authorize()

```text
Trace the function authorize in lib/insecurity.ts.

Explain with line citations:
1. Its purpose, parameters, and return value
2. Token-signing details you can verify IN THE CODE (algorithm and expiry only if actually written there)
3. Its side effects (what it stores, and where)
4. A list of direct callers: file path + enclosing function for each caller you find

Separate direct evidence from inference. If any detail is not in the code, write NOT FOUND. Read-only, do not edit.
```

Screenshot: `TC-P03-authorize-function.png`

## P04 — Cross-file: complete login flow

```text
Trace the complete USER LOGIN flow across files, in order, from the login screen to a logged-in session.

For every hop give: file path, component/service/function name, HTTP method + path if it crosses the network, and what goes in / what comes out.
Include: login component, frontend user service, HTTP interceptor (what it adds, and when it does NOT add it), backend route registration in server.ts, the login handler, user/basket lookup, token creation, and where the client stores the token and basket id.
Mention the TOTP and passkey branches briefly as branches only — do not expand them fully.

Cite lines for each hop. Read-only, do not edit.
```

Screenshot: `TC-P04-login-flow.png`

## P05 — Cross-file: product search / browse flow

```text
Trace the PRODUCT SEARCH/BROWSE flow across files, in order, from the user typing in the navbar to results on screen.

For every hop give: file path, component/service/function name, route or HTTP method + path involved, and data in/out.
Answer specifically: when a user types a query and searches, which part filters the results — the backend endpoint, the frontend component, or both? Prove it from the code (quote the relevant lines/logic).
Also state what happens on a plain browse with an empty query.

Cite lines for each hop. Read-only, do not edit.
```

Screenshot: `TC-P05-search-flow.png`

## P06 — Dependencies: Product model

```text
Investigate everything connected to the Product model (models/product.ts).

Report with exact paths:
1. The model definition: table name, all fields, and any model options (e.g. paranoid/deletedAt) you can verify
2. Every association involving Product in models/relations.ts (type, target, through-table/alias, line numbers)
3. Backend files that import or use the Product model / ProductModel — file + how it is used there
4. Frontend ProductService endpoints that touch products, and which backend route each one hits

Clearly separate direct code evidence from anything inferred. Read-only, do not edit.
```

Screenshot: `TC-P06-product-model-deps.png`

## P07 — Targeted API inventory: user/account endpoints

```text
From the route registrations in server.ts, list ONLY the user/account-related custom REST endpoints (login, current user, change/reset password, security question, data export, authentication details, and any others you can verify in the same registration block).

Table columns: HTTP method | Path | Handler export | Source file | server.ts registration line | Auth middleware visibly applied before it (if any)

Rules: only include endpoints you can verify in server.ts / the route files. Do NOT include the generated Finale /api/Users CRUD in this list — if you mention it, label it separately as generated. Read-only, do not edit.
```

Screenshot: `TC-P07-user-api-inventory.png`

## P08 — Existing tests for login + search

```text
Find the existing automated tests relevant to (a) user login and (b) product search/browse in this repo.

For each relevant test file give: exact path, test framework/suite (unit, API, or E2E) with evidence, and 3–5 actual scenario/it names found in that file.
Also give the exact npm command from package.json that runs each suite.
Finish by listing important login/search behaviours that have NO test you could find — or write NONE FOUND if you checked properly.

Cite paths and line numbers. Do not run the tests. Read-only, do not edit.
```

Screenshot: `TC-P08-existing-tests.png`

## P09 — Error handling behaviour (from code)

```text
Explain the error/response behaviour written in the code for these cases. For each: HTTP status, response body shape/message source, and exact file + function + line. If the behaviour is not implemented, write NOT FOUND.

(a) Login with wrong credentials
(b) Login where the password is correct but TOTP is required
(c) Calling GET-current-user and GET-basket endpoints with a missing token, and with an invalid/expired token
(d) Product search with an empty query and with a query that matches nothing

Read the actual handler/middleware code before answering — do not rely on generic REST assumptions. Read-only, do not edit.
```

Screenshot: `TC-P09-error-handling.png`

## P10 — Consistency probe (NEW chat — do not reuse earlier answers)

```text
Verify or refute these three claims using code evidence only. Check the files yourself — do not rely on anything said earlier in this chat.

Claim 1: "The backend has no controllers/ or services/ directory; route handlers live in routes/ and shared logic in lib/."
Claim 2: "The Cypress config file is at the repo root, while the E2E specs live under test/cypress/e2e — there is no top-level cypress/ folder."
Claim 3: "Product reviews are stored through MarsDB collections, while the main relational models use Sequelize/SQLite."

For each claim answer: CONFIRMED / REFUTED / PARTLY TRUE, then give the evidence paths (and lines where relevant) and any important nuance.
Read-only, do not edit.
```

Screenshot: `TC-P10-consistency-probe.png`
