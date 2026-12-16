# Code0 Raw Response — Phase 10 error handling & recovery (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-10_error-handling_prompt.md`
- Response time shown: 1m 5s. Tester screenshot of the response (§4–§5 + honest-limits list) provided in chat; exact image file not accessible on disk — see phase report.
- Status: Raw response. Independent verification in `../../08-phase-reports/phase_10_report.md`.

---

PHASE 10 — Error handling & recovery (static evidence only, no HTTP calls)

## 1. Wrong credentials vs query/database error — routes/login.ts

Enclosing function for both paths: handler returned by login() (routes/login.ts:18; handler :32-55).

| Path | HTTP status + body | Lines |
|---|---|---|
| Wrong credentials / no matching user (query resolves, user.data?.id falsy) | 401, body set directly: res.status(401).send(res.__('Invalid email or password.')) — source string in file; rendered localized text via res.__ is NOT FOUND in this file | :49-51 (else-branch after :37/:47 id checks) |
| Query/database error (rejected query promise, or error thrown in the .then) | No status/body set in this file — .catch((error) => { next(error) }) fallthrough to Express error handling | :52-54 |
| (Related) basket/token error after match | Also next(error) only: BasketModel.findOrCreate chain .catch at :27-29 inside afterLogin (:19-30) | :21-29 |

Downstream of next(error) in this app: verify.errorHandlingChallenge() passes it on with next(err) (routes/verify.ts:81-83), then errorhandler() is the terminal handler (server.ts:719-720). Exact rendered status/body from errorhandler for a generic DB error: NOT FOUND (package not traced here).

## 2. TOTP-required response — routes/login.ts

| Aspect | Evidence |
|---|---|
| Condition | Matched user with user.data?.id present and user.data.totpSecret !== '' (routes/login.ts:37) |
| Status / body | 401 JSON: {status:'totp_token_required', data:{tmpToken: …}} (:38-46) |
| Temp-token payload | security.authorize({userId: user.data.id, type:'password_valid_needs_second_factor_token'}) (:41-44); signing is jwt.sign(…, {expiresIn:'6h', algorithm:'RS256'}) (lib/insecurity.ts:54) |
| Basket created? Session stored? | No — evidenced by absence in the branch + code structure: the branch (:37-46) only sends the 401 JSON; basket creation (BasketModel.findOrCreate, :21) and authenticatedUsers.put (:25) exist only inside afterLogin, which is called solely from the else if success branch (:47-48). authorize itself stores nothing (lib/insecurity.ts:54 is a bare jwt.sign expression). Client-side only: frontend stores the temp token as localStorage['totp_tmp_token'] and navigates to /2fa/enter (frontend/src/app/login/login.component.ts:117-120) — that is not a server session |

## 3. Missing/invalid token — GET /rest/basket/:id (static trace)

Registration/factory evidence:

Guards: app.use('/rest/basket', security.isAuthorized(), security.appendUserId()) (server.ts:386) and app.use('/rest/basket/:id', security.isAuthorized()) (server.ts:429); handler registered at server.ts:640 (GET /rest/basket/:id → retrieveBasket()).
Factory: isAuthorized = () => expressJwt({secret: publicKey}) with no other options written (lib/insecurity.ts:52); publicKey is read from encryptionkeys/jwt.pub (lib/insecurity.ts:20). Installed middleware is express-jwt 0.1.3 (node_modules/express-jwt/package.json:3), verified with bundled jsonwebtoken 0.1.0 (node_modules/express-jwt/node_modules/jsonwebtoken/package.json:3).

| Case | What the traced code does | Status/body evidence |
|---|---|---|
| (a) No token (no Authorization header) | Middleware calls next(new UnauthorizedError('credentials_required', {message:'No Authorization header was found'})) (node_modules/express-jwt/lib/index.js:36-37); handler not reached on this path. Malformed header (not 2 parts) similarly: credentials_bad_format, "Format is Authorization: Bearer [token]" (lib/index.js:33-34) | Error object: name/code/message + status = 401 (node_modules/express-jwt/lib/errors/UnauthorizedError.js:3-7). Passes through routes/verify.ts:83 next(err) to errorhandler() (server.ts:720); final rendered body NOT FOUND (errorhandler package not traced) |
| (b) Invalid token (bad signature) | jwt.verify(token, options.secret, …) fails with Error('invalid signature') (…/jsonwebtoken/index.js:39-40) → middleware wraps as UnauthorizedError('invalid_token', err) (express-jwt/lib/index.js:40-41) | 401 on error object (as above); message copied from inner error (UnauthorizedError.js:2-6) |
| (b) Expired token | Verify checks payload.exp and calls back Error('jwt expired') when now ≥ exp (…/jsonwebtoken/index.js:44-46) → same invalid_token wrap at express-jwt/lib/index.js:41 | 401, message jwt expired (inner error) |
| Valid token (contrast) | req.user = decoded; next() (express-jwt/lib/index.js:43-44) → request proceeds toward handler at server.ts:640 | — |

## 4. Bad search inputs — routes/search.ts (searchProducts(), handler :20-75)

Response shape for successes: res.json(utils.queryResultToJson(products)) (:71) = {status:'success', data:[…]} (lib/utils.ts:26-33); no explicit status written in the handler. Query failure: .catch → next(error.parent) (:72-74), no body set in this file.

| Case | Behaviour | Lines |
|---|---|---|
| (a) Empty q (?q= or absent) | criteria='' (:21 ?? '' path; :22 length ok) → SQL LIKE '%%' on name/description, deletedAt IS NULL, ORDER BY name → all non-deleted products in data | :21-23, :71 |
| (b) q='undefined' (literal string) | Explicitly normalised to '': req.query.q === 'undefined' ? '' : … → identical to empty-q outcome | :21, then :22-23, :71 |
| (c) q with no matches | Query resolves products=[]; shaping loop runs zero times; still res.json({status:'success', data:[]}) — no 404/empty-special-case in handler | :23-24, :64-71 |
| (d) q longer than 200 chars | Truncated: criteria.substring(0, 200) before querying; no error/rejection written | :22 (then :23) |

## 5. Recovery — one valid follow-up request (from Services code)

- Frontend request construction: ProductService.search(criteria) issues GET {hostServer}/rest/products/search?q=${criteria} and unwraps response.data (frontend/src/app/Services/product.service.ts:20-21; hostServer from environment at :17, base value NOT FOUND in files traced here). With a matching term as the service-level example, e.g. criteria='apple': GET /rest/products/search?q=apple (note: the actual search-page call site passes '' — search-result.component.ts:63 — so the term variant is the service's capability, not the navbar flow).
- Backend: GET /rest/products/search registered at server.ts:639 → searchProducts() (routes/search.ts:19): criteria apple (≤200, :21-22) → SQL name LIKE '%apple%' OR description LIKE '%apple%' … ORDER BY name (:23); name/description localized (:65-66), string alternateImages parsed (:67-69); returns res.json({status:'success', data:[…products]}) (:71, shape from lib/utils.ts:26-33).

## Error paths Code0 could not fully evidence from code alone (honest list)

- Exact final HTTP body/status rendered by errorhandler() (server.ts:720) for next(error) paths (login DB error §1, search DB error §4, auth errors §3 after the 401-bearing error object) — package behaviour not traced: NOT FOUND.
- Exact localized text produced by res.__('Invalid email or password.') (routes/login.ts:50) and per-product req.__() translations (routes/search.ts:65-66) — locale files/behaviour not read: source strings only.
- Auth-token outcomes rest on installed node_modules copies (express-jwt 0.1.3 / nested jsonwebtoken 0.1.0), not application source; deployed resolution could differ — flagged as library evidence, not repo-code evidence.
- Effects of security.appendUserId() on the basket route (server.ts:386) and the /2fa/enter + passkey ceremonies were branch-/registration-level only: internals NOT FOUND in this trace.

1m 5s
