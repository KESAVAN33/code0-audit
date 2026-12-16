# Code0 Raw Response — Phase 06 complete user login flow (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-06_login-flow_prompt.md`
- Response time shown: 33s. Tester screenshot of the response (hops 7-15 + passkey branch) provided in chat; exact image file not accessible on disk — see phase report evidence note.
- Status: Raw response. Independent verification in `../../08-phase-reports/phase_06_report.md`.

---

Complete user login flow — password path (read-only trace)

Citations are to files read/grepped this turn (backend handler/token lines verified in this session's earlier full reads of routes/login.ts, lib/insecurity.ts, routes/2fa.ts, routes/passkey.ts).

## Main flow (password login)

| # | Hop — file : function | Network | In → Out |
|---|---|---|---|
| 1 | frontend/src/app/login/login.component.html:14 (ngSubmit)="login()" → LoginComponent.login() (login.component.ts:98-99) | — | Form signal loginModel {email,password,rememberMe} (:55-59), validated required email/password + minLength(password,1) (:61-65) → submit callback |
| 2 | LoginComponent.login() (login.component.ts:100-109) | — | Builds user={email,password} (:100-103, rememberMe excluded); side-effect before request: localStorage['email'] set if rememberMe else removed (:105-109) |
| 3 | UserService.login(params) (frontend/src/app/Services/user.service.ts:44-47), called via firstValueFrom(...) (login.component.ts:112) | POST {environment.hostServer}/rest/user/login (user.service.ts:25, 46) | In: {email,password} → Out: response.authentication unwrapped by map (:46); side-effect: isLoggedIn.next(true) fires before the HTTP call (:45) |
| 4 | RequestInterceptor.intercept(req,next) (frontend/src/app/Services/request.interceptor.ts:12), registered as HTTP_INTERCEPTORS multi-provider (frontend/src/main.ts:74, 85-89) | (applies to the POST above and all HttpClient calls) | Adds Authorization: Bearer <localStorage token> by cloning request iff localStorage.getItem('token') is truthy (request.interceptor.ts:13-18); separately adds X-User-Email: <localStorage email> iff email stored (:20-25). Does NOT add either header when its storage item is absent — falls through to next.handle(req) (:27). No URL/method exclusion exists in the file (whole file :1-29), so on a first login (no stored token) no Authorization header is added; a stale stored token would be added even to this POST. |
| 5 | server.ts:633 app.post('/rest/user/login', login()) | POST /rest/user/login | In: JSON {email,password} (+ headers from hop 4 if present) → invokes login() factory |
| 6 | login() factory → returned handler (routes/login.ts:18, 32-33) | — | Handler first calls verifyPreLoginChallenges(req) (:33; challenge predicates :58-66, not expanded) |
| 7 | User lookup in handler (routes/login.ts:34-36) | — (DB query via models.sequelize.query) | SQL: SELECT * FROM Users WHERE email='<input email>' AND password='<security.hash(input password)>' AND deletedAt IS NULL, options {model:UserModel, plain:true} (:34; security.hash = MD5 hex, lib/insecurity.ts:41) → utils.queryResultToJson(...) → user.data (:36). Query/callback error → next(error) (:52-54) |
| 8a | TOTP branch (brief): handler (routes/login.ts:37-46) | HTTP 401 response | Condition user.data.id && user.data.totpSecret !== '' → {status:'totp_token_required', data:{tmpToken: authorize({userId:<id>, type:'password_valid_needs_second_factor_token'})}} (:38-44). Frontend catch stores localStorage['totp_tmp_token'] and navigates to /2fa/enter (login.component.ts:117-120). Continuation: backend POST /rest/2fa/verify (server.ts:488) — not expanded |
| 8b | Success branch: handler → afterLogin(user.data,res,next) (routes/login.ts:47-48) | — | In: matched user row → post-login flow |
| 9 | afterLogin (routes/login.ts:19-26) | DB | verifyPostLoginChallenges(user) (:20, brief) → BasketModel.findOrCreate({where:{UserId:user.id}}) (:21) → basket (gives basket.id); findOrCreate failure → next(error) (:27-29) |
| 10 | Token creation (routes/login.ts:23-25 → lib/insecurity.ts:54) | — | Payload {data:user, bid:basket.id} (routes/login.ts:23) → security.authorize(...) = jwt.sign(user, privateKey, {expiresIn:'6h', algorithm:'RS256'}) (lib/insecurity.ts:54; key literal at :21 redacted) → token string; stored server-side by caller via security.authenticatedUsers.put(token, authenticatedUser) (routes/login.ts:25), i.e. tokenMap[token] + idMap[user.data.id] (lib/insecurity.ts:70-76) |
| 11 | Backend response (routes/login.ts:26) | HTTP response (no explicit status set in file) | Out: res.json({authentication:{token, bid:basket.id, umail:user.email}}) |
| 12 | UserService.login unwrap (user.service.ts:46) → LoginComponent.login() (login.component.ts:112-114) | — | response.authentication → handleAuthentication(authentication, redirectUrl); redirectUrl = redirectUrl query param or '/search' (:113) |
| 13 | Client storage — LoginComponent.handleAuthentication() (login.component.ts:149-154) | — | localStorage.setItem('token', authentication.token) (:150); cookie token = same token, expires now+8h (:151-153); sessionStorage.setItem('bid', authentication.bid) (:154). (Storage is in the component; grep found no localStorage/sessionStorage in user.service.ts.) |
| 14 | Session activation (login.component.ts:156-170) | mergeGuestBasketIntoUserBasket(bid) (its HTTP details inside BasketService — not traced here) | Merge guest basket, errors swallowed via catchError log + of(void 0) (:156-162) → completeLogin(redirectUrl) (:163): updateNumberOfCartItems(), userService.isLoggedIn.next(true), router.navigateByUrl(redirectUrl) (:166-170) |
| 15 | Failure cleanup, non-TOTP error (login.component.ts:115-129) | HTTP 401 from backend wrong-credentials path (routes/login.ts:50) | Removes localStorage['token'] (:122), cookie token (:123), sessionStorage['bid'] (:124); sets error, isLoggedIn.next(false), resets email/password fields (:125-128) |

"Logged-in session" evidence in this trace: server-side authenticatedUsers entry (hop 10, lib/insecurity.ts:70-76) + client token in localStorage/cookie and bid in sessionStorage (hop 13), after which hop 4 adds Authorization: Bearer … to subsequent HttpClient requests (request.interceptor.ts:13-18). Cookie-token consumption elsewhere: NOT FOUND in the files traced here.

## Passkey branch (brief only — rejoins at hop 12/13)

| Step | File : function | Network | In → Out |
|---|---|---|---|
| P1 | Template (click)="passkeyLogin()" (login.component.html:82) → LoginComponent.passkeyLogin() (login.component.ts:133-139) | — | Email from login model → passkey flow |
| P2 | PasskeyService.loginOptions(email?) (frontend/src/app/Services/passkey.service.ts:51-53); backend POST /rest/passkey/login-options (server.ts:509) | POST {hostServer}/rest/passkey/login-options (passkey.service.ts:49, 52) | In {email: email ?? null} → Out {options, authToken} |
| P3 | PasskeyService.createAssertion(options) (passkey.service.ts:80-82, browser startAuthentication), called at login.component.ts:136 | — (browser ceremony) | Options JSON → assertion |
| P4 | PasskeyService.loginVerify(assertion, authToken) (passkey.service.ts:55-57); backend POST /rest/passkey/login-verify (server.ts:510) | POST {hostServer}/rest/passkey/login-verify | In {assertion, authToken} → Out response.authentication; backend then issues session in issuePasskeySession (routes/passkey.ts:62-68: authorize + authenticatedUsers.put + same {authentication} JSON) |
| P5 | Rejoin | — | handleAuthentication(authentication, redirectUrl) (login.component.ts:137-139) → identical storage/activation hops 13–14 |

TOTP/passkey ceremonies beyond these hops: NOT FOUND / not traced per branch-only scope (e.g. /2fa/enter component internals, WebAuthn verification internals in routes/passkey.ts beyond issuePasskeySession).

33s
