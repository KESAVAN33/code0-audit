# Code0 Raw Response — Phase 05 (part 2) authorize() investigation (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-05b_authorize-function_prompt.md`
- Response time shown: 48s. Tester screenshot of the response (caller tables) provided in chat; exact image file not accessible on disk — see execution record evidence note.
- Secret handling: the signing-key literal at lib/insecurity.ts:21 is not reproduced (redacted).
- Status: Raw response. Independent verification in `../../03-testing/manual/file_investigation/authorize_function_execution02.md` and `../../08-phase-reports/phase_05_report.md`.

---

## 1. Purpose, parameters, return value

| Aspect | Direct evidence in code |
|---|---|
| Definition | export const authorize = (user = {}) => jwt.sign(user, privateKey, { expiresIn: '6h', algorithm: 'RS256' }) — lib/insecurity.ts:54 (entire function is this one expression) |
| Stated purpose (comment/docstring) | NOT FOUND — no comment attached to :54 in the file |
| Purpose (from code/context only) | Issues a signed JWT: neighbouring exports are the verifier verify (:55, jws.verify(token, publicKey)) and isAuthorized middleware (:52, expressJwt({ secret: publicKey })), and callers use the result as a bearer/session token (e.g. routes/login.ts:24-26; 'Bearer ' + security.authorize() in test/api/challenge.test.ts:15). This purpose statement is inference from context, not a documented comment. |
| Library | jwt = default import of jsonwebtoken (lib/insecurity.ts:11), called at :54 |
| Parameter | Single parameter user, default {} (:54); no TypeScript type annotation written in code (:54) |
| Payloads actually passed (callers) | Varied objects: {data, bid} (routes/login.ts:23-24, routes/passkey.ts:65-66), plain user (routes/2fa.ts:33, 42), userWithStatus (routes/updateUserProfile.ts:39-40, routes/deluxe.ts:47-48), {userId, type} temp payload (routes/login.ts:41-44), {secret, type} (routes/2fa.ts:73-76), and no argument {}-default (tests, §4) |
| Return value | Directly returns the jwt.sign(...) result (:54); explicit return-type annotation NOT FOUND. Inference: a token string — callers concatenate it into Bearer … headers and use it as a map key (lib/insecurity.ts:34, 73-75 define put(token: string, …) storing tokenMap[token]) |

## 2. Token-signing details verified in code

| Detail | Verified? | Evidence |
|---|---|---|
| Algorithm | Yes — RS256 | lib/insecurity.ts:54 (algorithm: 'RS256') |
| Expiry | Yes — expiresIn: '6h' | lib/insecurity.ts:54 |
| Signing key | Module-level privateKey constant, a PEM private-key string literal — value redacted | lib/insecurity.ts:21 |
| Verification counterpart | publicKey read from encryptionkeys/jwt.pub (:20); verify(token) calls jws.verify(token, publicKey) (:55, jws imported :12) | :20, 55 |
| Other sign options (kid, issuer, audience, subject, …) | NOT FOUND — the options object at :54 contains only expiresIn and algorithm | :54 |
| Automatic claims (iat, exp, …) added by the library | NOT FOUND in this code — nothing at :54 writes them; any such behaviour would be jsonwebtoken internals, not inspected here | :54 |
| Session-token equivalence (in-code comment) | routes/passkey.ts:40-41 states ceremony tokens (own key) "can never pass security.isAuthorized() as a session token", unlike security.authorize() tokens | routes/passkey.ts:40-41 |

## 3. Side effects

| Question | Direct evidence |
|---|---|
| Does authorize itself store anything? | No store/write is written in its body — :54 is a single expression delegating to jwt.sign(...); no assignment, map/DB/cookie/session write occurs in the function text. |
| Where is token→user storage defined? | Separate export authenticatedUsers (lib/insecurity.ts:70-91): plain-object maps tokenMap/idMap (:71-72); put(token, user) stores tokenMap[token] = user and idMap[user.data.id] = token (:73-76). Lookups: get (:77-79), tokenOf (:80-82), from(req) via utils.jwtFrom (:83-86), updateFrom (:87-90). |
| Who calls put after authorize? | Callers, not authorize — see §4 "Stores after?" column (e.g. routes/login.ts:24→25, routes/passkey.ts:66→67). Temp/setup tokens are returned without a put on those paths (routes/login.ts:41-46; routes/2fa.ts:73-77). |

## 4. Direct callers

Search basis: repo-wide grep for .authorize( = 80 matches, reconciled as 7 application calls (below) + 1 comment mention (routes/passkey.ts:40) + 46 test calls + 24 codefix-snippet calls + 2 documentation examples (.ai/skills/write-tests/patterns/api.md:46, 49). Grep for authorize( in lib/ found none besides the definition's jwt.sign; none in server.ts or frontend/src.

### Application callers (routes/) — enclosing functions verified by reading each file

| File : call line | Enclosing function | Stores token after? (adjacent lines) |
|---|---|---|
| routes/login.ts:24 | afterLogin (nested in login(), :19) | Yes — authenticatedUsers.put(token, authenticatedUser) :25 |
| routes/login.ts:41 | Returned handler inside login() (:32) | No put on this branch — returned as tmpToken in 401 JSON (:38-46) |
| routes/2fa.ts:42 | verify(req, res) (exported, :16) | Yes — authenticatedUsers.put(token, plainUser) :45 (after plainUser.bid = basket.id :44) |
| routes/2fa.ts:73 | status(req, res) (exported, :58) | No put in function — returned as setupToken in JSON (:69-77) |
| routes/passkey.ts:66 | issuePasskeySession(user, res) (non-exported helper, :62; comment :61 says it mirrors routes/login.ts) | Yes — authenticatedUsers.put(token, authenticatedUser) :67 |
| routes/updateUserProfile.ts:40 | Returned async handler inside updateUserProfile() (:15-16) | Yes — put :41, plus res.cookie('token', updatedToken) :42 |
| routes/deluxe.ts:48 | Returned async handler inside upgradeToDeluxe() (:16-17) | Yes — put :49; token also returned in JSON :50 |

### Non-application occurrences found (enclosing functions NOT VERIFIED — files grep-indexed, not read in detail)

| Category | Files : call lines (from grep) |
|---|---|
| Tests — 46 calls, 19 files | test/api/2fa.test.ts:37, 61, 99, 118, 195, 227, 253, 279, 304, 319, 337, 407 · test/api/passkey.test.ts:267, 415, 494 · test/api/product-review.test.ts:20, 134, 152 · test/server/insecurity.unit.test.ts:216, 222, 234, 240, 246, 287, 297 · test/server/verify.unit.test.ts:299, 324, 334, 344, 354 · test/server/chat.unit.test.ts:55, 69 · test/server/currentUser.unit.test.ts:53, 68 · test/api/helpers/auth.ts:69 · test/api/{challenge,recycle,feedback,privacy-request,authenticated-users,security-question,security-answer,product,complaint,b2b-order}.test.ts:14–20 (top-level authHeader per grep line) · test/api/user.test.ts:22 |
| Codefix snippets — 24 calls, 12 files | data/static/codefixes/{loginAdmin,loginJim,loginBender}Challenge_*.ts — each file has the pair pattern at ~:6 (token = security.authorize(authenticatedUser)) and :22-25 (tmpToken: security.authorize(…)) per grep lines |
| Documentation example — 2 | .ai/skills/write-tests/patterns/api.md:46, 49 |

### Direct evidence vs inference (summary)

- Direct: definition/default/algorithm/expiry at lib/insecurity.ts:54; key definitions at :20-21 (value redacted); authenticatedUsers storage at :70-91; the 7 application call sites + enclosing functions in §4.
- Inference (labelled, not in code): that the returned value is a JWT string usable as a bearer/session token (supported by caller usage); that RS256 + the :21 key + :20 public key form a sign/verify pair (supported by :52, 55).
- NOT FOUND in code inspected: purpose comment for authorize; explicit parameter/return types; any storage side effect inside authorize itself; signing options beyond expiresIn/algorithm; library-added claims; enclosing functions for the test/codefix occurrences.

48s
