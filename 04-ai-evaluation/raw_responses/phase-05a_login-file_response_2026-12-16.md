# Code0 Raw Response — Phase 05 (part 1) login.ts file investigation (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-05a_login-file_prompt.md`
- Response time shown: 28s. Tester screenshot of the response (middle/bottom) provided in chat; exact image file not accessible on disk to store — see execution record evidence note.
- Status: Raw response. Independent verification in `../../03-testing/manual/file_investigation/login_file_investigation_execution01.md`.

---

## 1. Exported functions and returns

| Function | Exported? | Location | Returns |
|---|---|---|---|
| login() | Yes — the only export in the file (no other export in lines 1–83) | login.ts:18 | An Express request handler (req, res, next) => … (:32-55). The factory itself has no other return. |
| afterLogin(user, res, next) | No — nested inside login() | :19-30 | undefined (no return statement; async work via the .then/.catch chain at :21-29) |
| Anonymous request handler | No — returned by login() | :32-55 | undefined (the query promise chain at :34-54 is not returned) |
| verifyPreLoginChallenges(req) | No — nested | :58-66 | undefined (no return); each inner solveIf predicate callback returns a boolean comparison (:59-65) |
| verifyPostLoginChallenges(user) | No — nested | :68-82 | undefined (no return); inner predicates return booleans (:69-73) |

Route registration/mounting path: NOT FOUND in this file (it only exports the factory/handler).

## 2. Handler flow, step by step

### Request handler (:32-55)

| Step | Line(s) | Action |
|---|---|---|
| 1 | :33 | Calls verifyPreLoginChallenges(req) before any lookup. |
| 2 | :34 | Runs the user-lookup query (§4) with req.body.email / hashed req.body.password. |
| 3 | :35-36 | On resolution, converts the result with utils.queryResultToJson(authenticatedUser) → user. |
| 4 | :37 | If user.data?.id is present and user.data.totpSecret !== '' → TOTP branch (§5). |
| 5 | :47-48 | Else if user.data?.id present → afterLogin(user.data, res, next). |
| 6 | :49-51 | Else → 401 "Invalid email or password." (§5). |
| 7 | :52-54 | .catch → next(error) (query rejection or an error thrown in the .then callback). |

### Pre-login checks (verifyPreLoginChallenges, :58-66)

Seven challengeUtils.solveIf(challenges.<key>, predicate) calls at :59-65 for keys: weakPasswordChallenge, loginSupportChallenge, loginRapperChallenge, loginAmyChallenge, dlpPasswordSprayingChallenge, oauthUserPasswordChallenge, exposedCredentialsChallenge.
Each predicate compares req.body.email and req.body.password against a constructed address (mostly <localpart>@ + config.get('application.domain')) and a literal password value in source — values redacted/NOT printed.

### Post-login / afterLogin flow (:19-30, invoked at :48)

| Step | Line(s) | Action |
|---|---|---|
| 1 | :20 | Calls verifyPostLoginChallenges(user). |
| 2 | :21-22 | BasketModel.findOrCreate({ where: { UserId: user.id } }), destructures [basket, …]. |
| 3 | :23 | Builds authenticatedUser = { data: user, bid: basket.id }. |
| 4 | :24 | token = security.authorize(authenticatedUser). |
| 5 | :25 | security.authenticatedUsers.put(token, authenticatedUser). |
| 6 | :26 | Responds res.json({ authentication: { token, bid: basket.id, umail: user.email } }). |
| 7 | :27-29 | .catch → next(error). |

### Post-login challenge checks (:68-82, called at :20)

:69-72 — solveIf for loginAdminChallenge / loginJimChallenge / loginBenderChallenge / ghostLoginChallenge, each predicate comparing user.id to users.admin/jim/bender/chris respectively.
:73-81 — If ephemeralAccountantChallenge is not solved and the user matches a specific accounting-role address (constructed with config.get('application.domain'), value not reproduced) and user.role === 'accounting', it runs UserModel.count(...) (:74); on count === 0 it calls challengeUtils.solve(...) (:76); count failure throws Error('Unable to verify challenges! Try again') (:78-80).

## 3. Imports and why each is used in this file

| Import (line) | Used for (in-file evidence) |
|---|---|
| express types Request, Response, NextFunction (:5, type-only) | Handler signatures: afterLogin (:19), returned handler (:32) |
| config (:6) | config.get<string>('application.domain') to construct compared email addresses (:59-65, :73-74) |
| ../lib/challengeUtils as challengeUtils (:8) | solveIf (:59-65, 69-72), notSolved (:73), solve (:76) |
| { challenges, users } from ../data/datacache (:9) | challenges.* keys passed to solveIf/notSolved/solve (:59-76); users.admin/jim/bender/chris.id identity comparisons (:69-72) |
| BasketModel from ../models/basket (:10) | BasketModel.findOrCreate({ where: { UserId: user.id } }) (:21); type in destructure (:22) |
| ../lib/insecurity as security (:11) | security.hash(req.body.password …) in query (:34); security.authorize(...) for login token (:24) and TOTP temp token (:41-44); security.authenticatedUsers.put(token, …) (:25) |
| UserModel from ../models/user (:12) | Query option { model: UserModel, plain: true } (:34); UserModel.count({ where: … }) (:74) |
| ../models/index as models (:13) | models.sequelize.query(...) executes the lookup (:34) — the Sequelize instance definition itself is NOT FOUND in this file |
| User type from ../data/types (:14, type-only) | Parameter types of afterLogin (:19) and verifyPostLoginChallenges (:68) |
| ../lib/utils as utils (:15) | utils.queryResultToJson(authenticatedUser) converts the query result (:36) |

## 4. User lookup query (:34, described — no secret values)

Executed via models.sequelize.query(...) (:34) as a raw SQL string (structure paraphrased):

```sql
SELECT * FROM Users
WHERE email = '<req.body.email, or empty string if falsy>'
AND password = '<security.hash(req.body.password, or empty string if falsy)>'
AND deletedAt IS NULL
```

Options: { model: UserModel, plain: true } (:34) — single-row result mapped to UserModel.
Result handling: converted at :36; branches key off user.data?.id / user.data.totpSecret (:37, :47). No matching row ⇒ falsy user.data?.id ⇒ the :49-51 branch.

## 5. Responses

| Case | Condition (exact code) | Response in this file |
|---|---|---|
| Successful login | user.data?.id present and user.data.totpSecret === '' (falls through :37 false → :47 true) (:37-48) | Via afterLogin: res.json({ authentication: { token, bid: basket.id, umail: user.email } }) (:26); token from security.authorize(...) (:24), registered via authenticatedUsers.put (:25). Explicit HTTP status: NOT FOUND in file (no status set on this path). Basket failure ⇒ next(error) (:27-29). |
| Wrong credentials / user not found | No matching row ⇒ user.data?.id falsy (:37, :47 both false) | res.status(401).send(res.__('Invalid email or password.')) (:50) — body localized via res.__. Query/promise failure instead ⇒ next(error) (:52-54), no body set in this file. |
| Password correct but TOTP required | user.data?.id present and user.data.totpSecret !== '' (:37) — note: literal !== '', so undefined/null secrets also enter this branch | res.status(401).json({ status: 'totp_token_required', data: { tmpToken: security.authorize({ userId: user.data.id, type: 'password_valid_needs_second_factor_token' }) } }) (:38-46). No basket/afterLogin call on this branch. |

Token-generation internals (security.authorize, security.hash), session storage, and TOTP verification itself: NOT FOUND in routes/login.ts (defined in the imported modules).

28s
