# Code0 Raw Response — Repository Report (saved as received)

- Saved: 2026-12-16
- Source: Code0 response pasted by tester, obtained by asking Code0 to read/explain this repository (prompt in `../prompts/`)
- Status: **Raw response — independent source verification pending** (see `../../source_verification/`)

---

OWASP Juice Shop — Repository Report

Repo root: /home/ramji/Desktop/juice-shop — version 20.5.0 (package.json:3, frontend/package.json:3). All paths below are relative to that root unless stated.

## 1. Project overview

What: "probably the most modern and sophisticated insecure web application" (package.json:5; README.md:27-31). A deliberately-vulnerable juice shop used for "security trainings, awareness demos, CTFs and as a guinea pig for security tools" (README.md:27-31).

Who for: security trainees/CTF players/tool evaluations — per README.md:27-31 (see §1 quote) and config/default.yml:46 welcome banner text. No other audience statement in code: NOT FOUND.

Main features (from code): e-commerce shop — product catalogue/search (routes/search.ts:searchProducts), basket/checkout (routes/basket.ts:retrieveBasket, routes/order.ts:placeOrder, routes/coupon.ts:applyCoupon), user registration/login/2FA/passkeys (routes/login.ts:login, routes/2fa.ts, routes/passkey.ts), product reviews incl. MarsDB-backed reviews (data/mongodb.ts:9-10), wallet/deluxe membership (routes/wallet.ts, routes/deluxe.ts), challenges/score-board (models/challenge.ts, frontend/src/app/score-board/score-board.component.ts), B2B order API (routes/b2bOrder.ts:b2bOrder, registered server.ts:686), chatbot (routes/chat.ts:chat, frontend/src/app/chatbot/chatbot.component.ts), Web3/NFT (routes/checkKeys.ts, routes/nftMint.ts, routes/web3Wallet.ts), file serving/upload (routes/fileServer.ts:servePublicFiles, routes/fileUpload.ts), metrics (routes/metrics.ts:serveMetrics).

## 2. Top-level folder structure

| Path | Purpose |
|---|---|
| app.ts, server.ts | Backend entry/bootstrap and Express app wiring (see §4) |
| routes/*.ts (63 files by glob) | Express route handlers + middleware registration points |
| models/*.ts (24 files incl. index.ts, relations.ts) | Sequelize models (see §7) |
| lib/*.ts, lib/startup/*.ts, lib/scripts/*.ts | Shared utils (lib/utils.ts, lib/insecurity.ts, lib/challengeUtils.ts), startup steps (validateConfig, validatePreconditions, customizeApplication, registerWebsocketEvents, …) |
| data/ | datacreator.ts (seed data), datacache.ts, mongodb.ts (MarsDB), staticData.ts, types.ts; data/static/ = challenges.yml, users.yml, deliveries.yml, securityQuestions.yml, tags.yml, locales.json, codefixes/, i18n/ |
| frontend/ | Angular app; code in frontend/src/ (§6); build config frontend/angular.json |
| config/*.yml (14 files, §12) | Runtime configuration selected via node-config |
| views/ | Server-rendered templates: userProfile.pug, promotionVideo.pug, dataErasureForm.hbs, dataErasureResult.hbs, themes/themes.ts |
| test/ | test/server/ unit tests, test/api/ API tests, test/cypress/e2e/ E2E specs (§13) |
| cypress.config.ts | Cypress config at root (top-level cypress/ folder: NOT FOUND) |
| rsn/ | Refactoring Safety Net scripts: rsn.ts, rsn-update.ts, rsnUtil.ts, cache.json |
| scripts/ | install-frontend.mjs, package.mjs |
| i18n/ | Backend locale files (.gitkeep only at top level; actual locale JSONs under data/static/i18n/) |
| ftp/, encryptionkeys/, uploads/ | Files served at runtime (encryptionkeys/jwt.pub, premium.key); uploads/complaints/ |
| monitoring/ | grafana-dashboard.json |
| infrastructure/, terraform/ | IaC files served/listed by the server (§4) |
| screenshots/, vagrant/ | README assets; Vagrant dev setup (Vagrantfile, bootstrap.sh) |
| swagger.yml, Dockerfile, docker-compose.test.yml, app.json, eslint.config.mjs, tsconfig.json | API docs (served at /api-docs), container/Heroku deploy, lint/TS config |

## 3. Tech stack with versions

Verified from package.json and frontend/package.json:

| Layer | Technology + exact version spec |
|---|---|
| Language (backend) | TypeScript ^6.0.3 (package.json:191); "module": "commonjs", "target": "es2020" (tsconfig.json:8-15) |
| Language (frontend) | TypeScript ~6.0.3 (frontend/package.json:65) |
| Runtime | Node "22 - 26" (package.json:194-196 engines) |
| Backend framework | Express ^4.22.1 (package.json:107) |
| Frontend framework | Angular ^22.0.1 — @angular/core, common, forms, router, material, cdk, platform-browser etc. (frontend/package.json:21-32); rxjs 7.8.2 (:59) |
| DB/ORM (relational) | Sequelize ^6.37.3 + sqlite3 ^5.1.7 (package.json:137,140); SQLite file data/juiceshop.sqlite (models/index.ts:42) |
| DB (reviews/orders) | MarsDB ^0.6.11 (package.json:124), used in data/mongodb.ts:7-10 |
| Auth | jsonwebtoken 0.4.0, express-jwt 0.1.3 (package.json:109,122); applied in lib/insecurity.ts:52-54 |
| Realtime | socket.io ^4.8.4 (package.json:139); client socket.io-client ^4.8.4 (frontend/package.json:62) |
| Templating (server pages) | hbs ^4.2.0, pug ^3.0.3 (package.json:117,133) |
| Build/dev tools | tsc (server, package.json:53), tsx ^4.21.0 (:190) for dev run, Angular CLI ng (frontend/package.json:6-7), concurrently ^5.3.0 (package.json:180) |
| Notable libs | helmet ^4.6.0, cors ^2.8.5, multer ^2.4.0, config (node-config) ^3.3.12, finale-rest ^1.2.2 (auto CRUD, §10), zod ^4.4.3 (config schema lib/config.schema.ts:8) |

Framework-detected endpoints view also confirms Express/Angular via code0 get_repo_overview (index commit 5ffd893… for kesavan33/juice-shop-for-frigga-cloud, checkout matches).

## 4. Entry points and startup flow

Backend: app.ts → server.ts. app.ts:6-14 app() dynamically imports ./lib/startup/validateDependenciesBasic (validateDependencies()), then ./server, then server.start().

server.ts flow:

- Top-level imports of all models (server.ts:33-49), lib helpers (:51-62), datacreator (:64), and every route handler (:67-129).
- configureApp(app, seq) (server.ts:171-721): middleware chain — compression (:180), cors (:183-184), helmet.noSniff/frameguard (:187-188), metrics (:209), antiCheat.checkForPreSolveInteractions() (:232), static frontend from frontend/dist/frontend (:318), express.urlencoded (:337), file-upload routes (:339-342), JSON body handling (:344-357), morgan logging (:368), then auth/authorization middleware (§10 Finale section server.ts:383-484), generated Finale CRUD (:518-630), custom REST routes (:633-716), Angular catch-all serveAngularClient() (:716), error handler (:719-720). Called after restoreOverwrittenFilesWithOriginals() unless NODE_ENV=test (:724-730).
- Startup steps fired at load: validatePreconditions, cleanupFtpFolder, validateConfig (:167-169).
- start() (server.ts:772-801): sequelize.sync({force:true}) (:774) → await preconditionsReady (:775) → await datacreator() (:776, seeds DB, data/datacreator.ts default export) → port = process.env.PORT ?? config.get('server.port') (:778) → server.listen() (:783) → registerWebsocketEvents(server) (:789).
- createApp() (server.ts:814-828) builds an in-memory-DB app for tests (uses createSequelize({inMemory:true}), initModels, setSequelize from models/index.ts:33-79).

Frontend: frontend/src/main.ts:81-130 — bootstrapApplication(AppComponent, {providers: [...]}) with Routing (frontend/src/app/app.routing.ts:285), provideHttpClient(withInterceptorsFromDi()) + RequestInterceptor (main.ts:85-89,120), all services registered as providers (main.ts:90-119), translate loader prefix /assets/i18n/ (:121-127). Root component: frontend/src/app/app.component.ts (AppComponent).

npm scripts (package.json:50-78): start = node build/app (compiled); build = build:frontend && build:server (tsc); serve = concurrently tsx app.ts + frontend ng serve; serve:dev = tsx watch app.ts + ng serve; test = test:frontend && test:server && test:api; test:e2e = cypress:run; lint; rsn / rsn:update. Frontend (frontend/package.json:4-18): start=ng serve, build=ng build --configuration production, test=ng test.

## 5. Backend structure

No controllers/ or services/ directory exists — NOT FOUND. Handlers live in routes/, shared logic in lib/, data seeding in data/. server.ts is the composition root.

| Module (file) | Role / key exports |
|---|---|
| server.ts | Express app, configureApp() (:171), start() (:772), close() (:803), createApp() (:814) |
| routes/login.ts | login() (:18) — see §8 |
| routes/search.ts | searchProducts() (:19) — see §9 |
| routes/verify.ts | Middleware factories: jwtChallenges, accessControlChallenges, serverSideChallenges, databaseRelatedChallenges, errorHandlingChallenge, forgedFeedbackChallenge, captchaBypassChallenge, registerAdminChallenge, passwordRepeatChallenge, emptyUserRegistration |
| routes/basket.ts / routes/basketItems.ts | retrieveBasket(); addBasketItem(), quantityCheckBeforeBasketItemAddition/Update() |
| routes/order.ts, routes/orderHistory.ts, routes/b2bOrder.ts | placeOrder(), orderHistory()/allOrders()/toggleDeliveryStatus(), b2bOrder() |
| routes/coupon.ts, routes/payment.ts, routes/delivery.ts, routes/address.ts, routes/wallet.ts, routes/deluxe.ts | applyCoupon(); getPaymentMethods/getPaymentMethodById/delPaymentMethodById; getDeliveryMethods/getDeliveryMethod; getAddress/getAddressById/delAddressById; getWalletBalance/addWalletBalance; upgradeToDeluxe/deluxeMembershipStatus |
| routes/currentUser.ts, routes/authenticatedUsers.ts, routes/userProfile.ts, routes/updateUserProfile.ts, routes/changePassword.ts, routes/resetPassword.ts, routes/securityQuestion.ts, routes/saveLoginIp.ts, routes/dataExport.ts | User/account endpoints (handlers §10) |
| routes/2fa.ts, routes/passkey.ts | verify/status/setup/disable; registerOptions/registerVerify/loginOptions/loginVerify/listCredentials/deleteCredential/passkeyEndpoints |
| routes/captcha.ts, routes/imageCaptcha.ts | captchas/verifyCaptcha; imageCaptchas/verifyImageCaptcha |
| routes/showProductReviews.ts, routes/createProductReviews.ts, routes/updateProductReviews.ts, routes/likeProductReviews.ts | MarsDB review handlers (§7) |
| routes/recycles.ts, routes/memory.ts, routes/chat.ts | getRecycleItem/blockRecycleItems; addMemory/getMemories; chat() |
| routes/fileUpload.ts, routes/fileServer.ts, routes/quarantineServer.ts, routes/keyServer.ts, routes/logfileServer.ts, routes/profileImageFileUpload.ts, routes/profileImageUrlUpload.ts | Upload pipeline (ensureFileIsPassed, checkUploadSize, checkFileType, handleZipFileUpload, handleXmlUpload, handleYamlUpload) + static file servers |
| routes/metrics.ts | observeRequestMetricsMiddleware, observeFileUploadMetricsMiddleware, serveMetrics, observeMetrics, reRegisterMetrics |
| routes/angular.ts | serveAngularClient() — SPA catch-all (server.ts:716) |
| routes/vulnCodeSnippet.ts, routes/vulnCodeFixes.ts, routes/continueCode.ts, routes/restoreProgress.ts | Coding-challenge snippet/fix endpoints (§10) |
| routes/checkKeys.ts, routes/nftMint.ts, routes/web3Wallet.ts, routes/redirect.ts, routes/videoHandler.ts, routes/easterEgg.ts, routes/premiumReward.ts, routes/privacyPolicyProof.ts, routes/dataErasure.ts, routes/repeatNotification.ts, routes/trackOrder.ts, routes/countryMapping.ts, routes/languages.ts, routes/tags.ts, routes/appVersion.ts, routes/appConfiguration.ts | Misc page/API handlers (registered server.ts:640-711) |
| lib/insecurity.ts | Auth core: authorize (:54), isAuthorized (:52), denyAll (:53), hash (:41), authenticatedUsers map (:70-91), appendUserId (:175), isAccounting (:154), updateAuthenticatedUsers (:186) |
| lib/utils.ts | queryResultToJson, jwtFrom, asyncHandler, isChallengeEnabled, containsOrEscaped, version, ctfFlag, getErrorMessage, … (export list verified by grep) |
| lib/challengeUtils.ts | solve, solveIf, notSolved, findChallengeByName/Id, solveFindIt, solveFixIt |
| lib/antiCheat.ts | checkForPreSolveInteractions() middleware (server.ts:232) |
| lib/logger.ts, lib/colors.ts | Logging/formatting used across routes & startup |
| lib/startup/*.ts | validateConfig, validatePreconditions (+preconditionsReady), cleanupFtpFolder, customizeApplication, customizeEasterEgg, customizeTerraformContent, restoreOverwrittenFilesWithOriginals, registerWebsocketEvents, validateDependencies(Basic) |
| lib/config.schema.ts | Zod schema validating config/*.yml (used by validateConfig + lint:config) |
| data/datacreator.ts | Default-export async seed function; creator chain createUsers, createProducts, createChallenges, createBaskets, … prepareFilesystem (verified head of file) |
| data/mongodb.ts | reviewsCollection, ordersCollection (MarsDB, :9-10) |
| data/datacache.ts | In-memory challenges, users caches imported by routes (e.g. routes/login.ts:9) |

## 6. Frontend structure

Root: frontend/src/main.ts (bootstrap, §4), frontend/src/app/app.component.ts (AppComponent), router frontend/src/app/app.routing.ts (Routing, :285; useHash: true), guards frontend/src/app/app.guard.ts (LoginGuard, AdminGuard, AccountingGuard, DeluxeGuard), environments frontend/src/environments/environment{,.dev,.prod}.ts (hostServer, e.g. environment.ts:13 = http://localhost:3000).

Components follow frontend/src/app/<feature>/<feature>.component.ts (+.html/.scss/.spec.ts). Major parts (verified by directory scan):

| Area | Files |
|---|---|
| Shop/catalogue | search-result/search-result.component.ts (SearchResultComponent), product/product.component.ts, product-details/, product-image/, mat-search-bar/ |
| Basket/checkout | basket/, purchase-basket/, order-summary/, order-completion/, order-history/, track-result/, delivery-method/, payment/, saved-payment-methods/, payment-method/ |
| Account/security | login/login.component.ts, register/, forgot-password/, change-password/, two-factor-auth/, two-factor-auth-enter/, manage-passkeys/, privacy-security/, privacy-policy/, data-export/, last-login-ip/, user-details/, address*/, saved-address/, wallet/, deluxe-user/ |
| Challenges | score-board/ (+ subcomponents score-card, challenge-card, difficulty-stars, …), coding-challenge-page/ (+ coding-challenge-find-it, coding-challenge-fix-it, coding-challenge-section), challenge-solved-notification/, challenge-status-badge/, hacking-instructor/ (in frontend/src/hacking-instructor/) |
| Admin/misc | administration/, accounting/, about/, contact/, complaint/, feedback-details/, recycle/, photo-wall/, navbar/, sidenav/, welcome/, welcome-banner/, error-page/, oauth/, token-sale/, chatbot/ (+chat-welcome-page, chat-conversation, chat-input-box), faucet/, wallet-web3/, web3-sandbox/, qr-code/, nft-unlock/, password-strength*/, product-review-edit/, server-started-notification/, ctf-system-wide-notification/ |

Services: frontend/src/app/Services/*.service.ts (36 service files by glob, e.g. user.service.ts, product.service.ts, basket.service.ts, configuration.service.ts, challenge.service.ts, payment.service.ts, address.service.ts, wallet.service.ts, passkey.service.ts, chat.service.ts, socket-io.service.ts, request.interceptor.ts (RequestInterceptor), window-ref.service.ts, local-backup.service.ts, conversation-storage.service.ts, snack-bar-helper.service.ts). HTTP base convention: environment.hostServer + path (e.g. user.service.ts:25-26, product.service.ts:17-18).

Routing highlights (app.routing.ts:78-282): search→SearchResultComponent (:179-181), wildcard **→SearchResultComponent (:279-281), login (:163-165), administration guarded by AdminGuard (:80-83), accounting by AccountingGuard (:85-88), address/deluxe routes by LoginGuard (:94-121), lazy-loaded about, recycle, wallet-web3, web3-sandbox, bee-haven (faucet), coding-challenge/:challengeKey (:48-75,240-273).

## 7. Database layer

ORM: Sequelize/SQLite via models/index.ts:33-45 (createSequelize(), dialect sqlite, storage data/juiceshop.sqlite or :memory: for tests) + initModels() (:47-71) calling each *ModelInit(seq) then relationsInit(seq) (models/relations.ts:25-160). MarsDB collections separate (data/mongodb.ts).

Every model (fields extracted from declare lines; table from tableName):

| Model file | Table | Main fields |
|---|---|---|
| models/user.ts (User, UserModelInit:36) | Users | id, username, email, password, role, deluxeToken, lastLoginIp, profileImage, totpSecret, isActive |
| models/product.ts (Product, :42) | Products | id, name, description, price, deluxePrice, image, alternateImages |
| models/basket.ts | Baskets | UserId, id, coupon (+ Products assoc.) |
| models/basketitem.ts | BasketItems | ProductId, BasketId, id, quantity |
| models/address.ts | Addresses | UserId, id, fullName, mobileNum, zipCode, streetAddress, city, state, country |
| models/card.ts | Cards | UserId, id, fullName, cardNum, expMonth, expYear |
| models/challenge.ts | Challenges | id, name, category, description, difficulty, mitigationUrl, key, disabledEnv, tutorialOrder, tags, solved, codingChallengeStatus, hasCodingChallenge |
| models/challengeDependency.ts | ChallengeDependencies | ChallengeId, id, name, documentation, key, missing |
| models/hint.ts | Hints | ChallengeId, id, text, order, unlocked |
| models/feedback.ts | Feedbacks | UserId, id, comment, rating |
| models/complaint.ts | Complaints | UserId, id, message, file |
| models/securityQuestion.ts | SecurityQuestions | id, question |
| models/securityAnswer.ts | SecurityAnswers | SecurityQuestionId, UserId, id, answer |
| models/quantity.ts | Quantities | ProductId, id, quantity, limitPerUser |
| models/recycle.ts | Recycles | id, UserId, AddressId, quantity, isPickup, date |
| models/delivery.ts | Deliveries | id, name, price, deluxePrice, eta, icon |
| models/wallet.ts | Wallets | UserId, id, balance |
| models/captcha.ts | Captchas | captchaId, captcha, answer |
| models/imageCaptcha.ts | ImageCaptchas | id, image, answer, UserId, createdAt |
| models/memory.ts | Memories | UserId, id, caption, imagePath |
| models/privacyRequests.ts | PrivacyRequests | id, UserId, deletionRequested |
| models/passkey.ts | Passkeys | id, UserId, credentialID, publicKey, counter, transports, aaguid, createdAt |

Relations (models/relations.ts): Basket belongsTo User; Basket belongsToMany Product through BasketItem (as Products) (:34-47); Product belongsToMany Basket through BasketItem (:94-99); Address/Card/Complaint/Memory/PrivacyRequest/Recycle/Wallet/Passkey belongsTo User (:26-153); Quantity belongsTo Product (:102-108); SecurityAnswer belongsTo User + SecurityQuestion (:125-136); Challenge hasMany ChallengeDependency + Hint (:155-159); Feedback belongsTo User without FK constraint (:66-70).

Non-Sequelize store: reviewsCollection/ordersCollection (data/mongodb.ts:9-10, MarsDB) used by review/order-history routes.

## 8. End-to-end flow: USER LOGIN

- UI trigger — frontend/src/app/login/login.component.ts: LoginComponent.login() (:98-131) submits the signal form (loginModel/loginForm, :55-65), awaits this.userService.login(user) (:112), then handleAuthentication() (:149-164) or TOTP branch (:117-121).
- Frontend service — frontend/src/app/Services/user.service.ts: UserService.login(params) (:44-47) → POST {hostServer}/rest/user/login, maps response to response.authentication. (hostServer from frontend/src/environments/environment.ts:13.)
- HTTP interceptor — frontend/src/app/Services/request.interceptor.ts: RequestInterceptor.intercept() (:12-28) adds Authorization: Bearer <token> from localStorage when present (i.e. not on first login), plus X-User-Email header. Registered in frontend/src/main.ts:85-89,120.
- Route registration / middleware — server.ts:633: app.post('/rest/user/login', login()). Before it in configureApp: verify.jwtChallenges() (server.ts:383, routes/verify.ts), security.updateAuthenticatedUsers() (server.ts:384, lib/insecurity.ts:186-197), plus global compression/cors/helmet (server.ts:180-194) and JSON body parsing (:344-357).
- Controller/handler — routes/login.ts: exported login() (:18) returns handler (:32-55): verifyPreLoginChallenges(req) (:58-66) → raw SQL models.sequelize.query("SELECT * FROM Users WHERE email=… AND password='…' AND deletedAt IS NULL", {model: UserModel}) (:34, password via security.hash() = MD5 hex, lib/insecurity.ts:41) → utils.queryResultToJson() (lib/utils.ts). If totpSecret !== '': 401 {status:'totp_token_required', data:{tmpToken}} via security.authorize() (routes/login.ts:37-46). Else afterLogin() (:19-30).
- Auth/session step — routes/login.ts:19-26 afterLogin(): verifyPostLoginChallenges(user) (:68-82) → BasketModel.findOrCreate({where:{UserId:user.id}}) (models/basket.ts) → security.authorize({data:user, bid}) (lib/insecurity.ts:54, RS256 JWT, 6h) → security.authenticatedUsers.put(token, authenticatedUser) (lib/insecurity.ts:70-76) → res.json({authentication:{token, bid, umail}}) (routes/login.ts:26).
- Back on client — LoginComponent.handleAuthentication() (login.component.ts:149-164): stores token in localStorage + cookie (8h), bid in sessionStorage, calls basketService.mergeGuestBasketIntoUserBasket(bid), then completeLogin() (:166-170) sets userService.isLoggedIn.next(true) and navigates to redirectUrl query param or /search.
- Alternative path in same component: passkeyLogin() (:133-147) → PasskeyService.loginOptions/loginVerify (frontend/src/app/Services/passkey.service.ts) → POST /rest/passkey/login-options|login-verify (server.ts:509-510, handlers routes/passkey.ts:loginOptions/loginVerify), then same handleAuthentication().

## 9. End-to-end flow: PRODUCT SEARCH/BROWSE

- Browse entry — route search (and wildcard **) → SearchResultComponent (frontend/src/app/app.routing.ts:179-181,279-281).
- Typed search trigger — frontend/src/app/navbar/navbar.component.ts: NavbarComponent.search(value) (:219-226) navigates to /search?q=<value>; search bar UI is MatSearchBarComponent (frontend/src/app/mat-search-bar/mat-search-bar.component.ts, imported navbar.component.ts:53,75).
- List component — frontend/src/app/search-result/search-result.component.ts: SearchResultComponent.ngAfterViewInit() (:62-109) loads once via forkJoin([quantityService.getAll(), productService.search('')]) (:63-65), builds MatTableDataSource, then filterTable() (:138-162) applies route.snapshot.queryParams.q as client-side dataSource.filter. Note: typed queries filter the already-loaded list in the component; the server search endpoint is exercised with q='' on browse (and directly by ProductService.search(criteria) callers).
- Frontend service — frontend/src/app/Services/product.service.ts: ProductService.search(criteria) (:20-22) → GET {hostServer}/rest/products/search?q=<criteria>, maps response.data. Catalogue list/detail also available via Finale: find() → GET /api/Products/ (:24-26), get(id) → GET /api/Products/:id (:28-31).
- Route registration — server.ts:639: app.get('/rest/products/search', utils.asyncHandler(searchProducts())). No auth middleware on this route (registration has none; global jwtChallenges/updateAuthenticatedUsers at server.ts:383-384 still run).
- Handler — routes/search.ts: searchProducts() (:19-76) returns handler (:20-75): reads/truncates req.query.q (:21-22) → models.sequelize.query("SELECT * FROM Products WHERE ((name LIKE … OR description LIKE …) AND deletedAt IS NULL) ORDER BY name") (:23) → translates name/description via req.__() and parses alternateImages JSON (:64-70) → res.json(utils.queryResultToJson(products)) (:71).
- Model — models/product.ts: ProductModelInit() (:42-75) defines Product (tableName:'Products', paranoid:true); fields §7. Finale auto-CRUD for the same model is registered in server.ts:522,537-544 (/api/Products, /api/Products/:id, with on-the-fly i18n translation hooks :607-620). Quantities merged client-side come from GET /api/Quantitys (frontend/src/app/Services/quantity.service.ts, Finale model QuantityModel in server.ts:533).

## 10. API endpoints (main REST surface)

All registered in server.ts configureApp(). Custom routes (server.ts:632-716):

| Method | Path | Handler (file: export) |
|---|---|---|
| POST | /rest/user/login | routes/login.ts:login (server.ts:633) |
| GET | /rest/user/whoami | routes/currentUser.ts:retrieveLoggedInUser (:637) |
| GET | /rest/user/authentication-details | routes/authenticatedUsers.ts:authenticatedUsers (:638, auth-gated :428) |
| GET | /rest/user/change-password | routes/changePassword.ts:changePassword (:634) |
| POST | /rest/user/reset-password | routes/resetPassword.ts:resetPassword (:635) |
| GET | /rest/user/security-question | routes/securityQuestion.ts:securityQuestion (:636) |
| POST/GET | /rest/user/data-export | routes/dataExport.ts:dataExport (+ verifyImageCaptcha pre-handler, :657-658) |
| GET | /rest/products/search | routes/search.ts:searchProducts (:639) |
| GET | /rest/products/:id/reviews | routes/showProductReviews.ts:showProductReviews (:670) |
| PUT | /rest/products/:id/reviews | routes/createProductReviews.ts:createProductReviews (:671) |
| PATCH | /rest/products/reviews | routes/updateProductReviews.ts:updateProductReviews (:672, isAuthorized) |
| POST | /rest/products/reviews | routes/likeProductReviews.ts:likeProductReviews (:673, isAuthorized) |
| GET | /rest/basket/:id | routes/basket.ts:retrieveBasket (:640, auth :429) |
| POST | /rest/basket/:id/checkout | routes/order.ts:placeOrder (:641, auth :430) |
| PUT | /rest/basket/:id/coupon/:coupon | routes/coupon.ts:applyCoupon (:642) |
| GET | /rest/admin/application-version / application-configuration | routes/appVersion.ts:retrieveAppVersion / routes/appConfiguration.ts:retrieveAppConfiguration (:643-644) |
| GET/PUT | /rest/continue-code… (+ -findIt, -fixIt, …/apply/:code) | routes/continueCode.ts:continueCode*, routes/restoreProgress.ts:restoreProgress* (:646-651) |
| GET | /rest/captcha, /rest/image-captcha | routes/captcha.ts:captchas, routes/imageCaptcha.ts:imageCaptchas (:652-653) |
| GET | /rest/track-order/:id | routes/trackOrder.ts:trackOrder (:654) |
| GET | /rest/languages, /rest/tags, /rest/country-mapping, /rest/saveLoginIp, /rest/repeat-notification | routes/languages.ts:getLanguageList, routes/tags.ts:getTagGroups, routes/countryMapping.ts:countryMapping, routes/saveLoginIp.ts:saveLoginIp, routes/repeatNotification.ts:repeatNotification (:645,655-660) |
| GET | /rest/order-history, /rest/order-history/orders, PUT …/:id/delivery-status | routes/orderHistory.ts:orderHistory/allOrders/toggleDeliveryStatus (:661-663) |
| GET/PUT | /rest/wallet/balance | routes/wallet.ts:getWalletBalance/addWalletBalance (:664-665) |
| GET/POST | /rest/deluxe-membership | routes/deluxe.ts:deluxeMembershipStatus/upgradeToDeluxe (:666-667) |
| GET/POST | /rest/memories | routes/memory.ts:getMemories/addMemory (:342,668) |
| POST | /rest/chat | routes/chat.ts:chat (:676) |
| POST | /rest/2fa/verify, GET /rest/2fa/status, POST /rest/2fa/setup, /rest/2fa/disable | routes/2fa.ts:verify/status/setup/disable (server.ts:488-505) |
| GET/POST/DELETE | /rest/passkey/register-options, register-verify, login-options, login-verify, credentials, credentials/:id (+ GET /.well-known/passkey-endpoints) | routes/passkey.ts:* (server.ts:226,507-512) |
| POST | /rest/web3/submitKey, GET /rest/web3/nftUnlocked, nftMintListen, POST walletNFTVerify, walletExploitAddress | routes/checkKeys.ts, routes/nftMint.ts, routes/web3Wallet.ts (:679-683) |
| POST | /b2b/v2/orders | routes/b2bOrder.ts:b2bOrder (:686; /b2b/v2 auth-gated :454) |
| GET/POST | /snippets/:challenge, /snippets/verdict, /snippets/fixes/:key, /snippets/fixes | routes/vulnCodeSnippet.ts:serveCodeSnippet/checkVulnLines, routes/vulnCodeFixes.ts:serveCodeFixes/checkCorrectFix (:708-711) |
| GET | /metrics, /api-docs | routes/metrics.ts:serveMetrics (:714); swaggerUi over swagger.yml (:309) |
| POST | /file-upload, /profile/image/file, /profile/image/url | routes/fileUpload.ts:* chain, routes/profileImageFileUpload.ts, routes/profileImageUrlUpload.ts (server.ts:339-341) |
| GET | /** (fallback) | routes/angular.ts:serveAngularClient (:716) |

Finale-rest generated CRUD (server.ts:518-630): finale.initialize({app, sequelize}), then for each of User, Product, Feedback, BasketItem, Challenge (+ChallengeDependency include), Complaint, Recycle, SecurityQuestion, SecurityAnswer, Address, PrivacyRequest, Card, Quantity, Hint (:520-535) registers GET/POST /api/<Name>s and GET/PUT/DELETE /api/<Name>s/:id, pagination:false, with User excluding password, totpSecret (:521) and a resource.all.send.before wrapper {status:'success', data} (:623-629). Per-resource authorization middleware is stacked before Finale in server.ts:386-484 (e.g. security.isAuthorized() on /rest/basket, /api/BasketItems, GET /api/Users; security.denyAll() on PUT/DELETE /api/Users/:id, DELETE /api/Products/:id, most Challenges/Hints/Quantitys writes).

## 11. Dependencies and relationships

Backend (verified imports):

- server.ts imports: all models (:33-49), lib/logger|utils|antiCheat|insecurity|terraformCustomization (:51-55), startup modules (:56-62), data/datacreator (:64), and 50+ route handlers (:67-129). It passes model classes into Finale (:520-544) and calls security.*/verify.* middleware throughout configureApp.
- models/index.ts imports every *ModelInit (:6-28) + relationsInit; models/relations.ts imports all model classes + makeKeyNonUpdatable (lib/noUpdate.ts, :23,48,100).
- routes/login.ts imports lib/challengeUtils, data/datacache, models/basket|user|index, lib/insecurity, lib/utils (:8-15) — auth flow §8.
- routes/search.ts imports lib/utils, models/index, models/user, data/datacache, lib/challengeUtils (:8-12).
- routes/verify.ts middleware is consumed by server.ts (:214,235-241,383,432-452,514,719) and uses lib/insecurity JWT helpers.
- lib/insecurity.ts imports express-jwt, jsonwebtoken, jws, sanitize-html, sanitize-filename, lib/utils (:10-15); supplies isAuthorized/authorize/authenticatedUsers/appendUserId used by server.ts and most routes.
- data/datacreator.ts imports all models, lib/codingChallenges, lib/config.schema (types), data/staticData loaders, data/mongodb collections, lib/insecurity, lib/challengeUtils paths, data/datacache (head-of-file imports verified).
- models/user.ts/models/product.ts import lib/utils, lib/challengeUtils, lib/insecurity, data/datacache (user.ts:15-18, product.ts:16-18) — setters/sanitizers.

Frontend service → backend route (verified by grep of frontend/src/app/Services/*.service.ts):

| Frontend service | Backend endpoints called |
|---|---|
| user.service.ts | POST /rest/user/login, GET /rest/user/whoami, …/change-password, …/reset-password, …/authentication-details, POST /api/Users (register via save), GET /rest/deluxe-membership, GET /rest/saveLoginIp |
| product.service.ts | GET /rest/products/search, GET/PUT /api/Products[/:id] |
| basket.service.ts | /api/BasketItems, /rest/basket/:id, …/checkout, …/coupon/:coupon |
| payment.service.ts / address.service.ts / delivery.service.ts / quantity.service.ts | /api/Cards / /api/Addresss / /api/Deliverys / /api/Quantitys |
| feedback.service.ts / complaint.service.ts / recycle.service.ts | /api/Feedbacks / /api/Complaints / /api/Recycles |
| challenge.service.ts / hint.service.ts / security-question.service.ts / security-answer.service.ts | /api/Challenges, /api/Hints, /api/SecurityQuestions, /api/SecurityAnswers, /rest/continue-code* |
| administration.service.ts / configuration.service.ts | /rest/admin/application-version, /rest/admin/application-configuration |
| product-review.service.ts | /rest/products/:id/reviews (+ review like/update routes §10) |
| captcha.service.ts / image-captcha.service.ts | /rest/captcha, /rest/image-captcha |
| track-order.service.ts / order-history.service.ts / wallet.service.ts | /rest/track-order, /rest/order-history, /rest/wallet/balance |
| passkey.service.ts / two-factor-auth-service.ts | /rest/passkey/*, /rest/2fa/* |
| chat.service.ts / keys.service.ts / photo-wall.service.ts / data-subject.service.ts / languages.service.ts / tags.service.ts / country-mapping.service.ts | /rest/chat, /rest/web3/* + /api/Challenges/, /rest/memories, /rest/user/data-export etc., /rest/languages, /rest/tags, /rest/country-mapping |

Component → service (verified): LoginComponent injects UserService, ConfigurationService, BasketService, PasskeyService (login.component.ts:45-53); SearchResultComponent injects ProductService, QuantityService, SocketIoService (search-result.component.ts:37-46); NavbarComponent injects AdministrationService, ChallengeService, ConfigurationService, UserService, BasketService, LanguagesService, SocketIoService (navbar.component.ts:88-101). All HTTP passes through RequestInterceptor (main.ts:85-89).

## 12. Configuration

App config files: config/default.yml plus themed variants — 7ms.yml, addo.yml, bodgeit.yml, ctf.yml, defcon33.yml, fbctf.yml, juicebox.yml, mozilla.yml, oss.yml, quiet.yml, test.yml, tutorial.yml, unsafe.yml (14 files by glob). Loaded via node-config config package (package.json:101); read in code as e.g. config.get('server.port') (server.ts:778), config.get('application.domain') (routes/login.ts:59), config.get('application.customMetricsPrefix') (server.ts:142). Default values: server.port: 3000, server.baseUrl, application.name/domain/theme/chatBot/googleOauth, challenges.*, products: seed list (config/default.yml:1-120 shown).

Schema validation: lib/config.schema.ts (Zod, :8), enforced by lib/startup/validateConfig.ts (fired server.ts:169) and npm run lint:config (package.json:58, lib/scripts/lintConfig.ts).

Frontend env: frontend/src/environments/environment.ts:11-14 (production, hostServer); replaced by environment.dev.ts/environment.prod.ts per Angular file replacements (comment environment.ts:6-9).

Environment variables (verified in server/lib code): PORT (server.ts:778), BASE_PATH (server.ts:779,786-788), NODE_ENV (server.ts:333,724), EXIT_ON_READY (server.ts:793). Additional names found by repo-wide grep of backend TS (process.env.*): CTF_KEY, LLM_API_KEY, ALCHEMY_API_KEY, SOLUTIONS_WEBHOOK, HTTPS_PROXY, NO_PROXY (grep result; per-file call sites not individually listed here). A root .env file: NOT FOUND in root listing. dotenv dependency: NOT FOUND in package.json:93-147.

Other config: cypress.config.ts (root), frontend/angular.json, frontend/proxy.conf.json, eslint.config.mjs (root + frontend/eslint.config.mjs), tsconfig.json / frontend/tsconfig*.json, frontend/src/environments/*, swagger.yml, .devcontainer.json.

## 13. Tests

| Suite | Location | Framework (verified) | Covers |
|---|---|---|---|
| Server unit | test/server/**/*.unit.test.ts (41 files by scan) | Node built-in test runner via node --import tsx --test (package.json:69) | lib/routes/models units (e.g. configValidation.unit.test.ts, challengeTag.unit.test.ts, preconditionValidation.unit.test.ts, dataExport.unit.test.ts, chat.unit.test.ts, codingChallenges.unit.test.ts, web3Wallet.unit.test.ts) |
| API integration | test/api/**/*.test.ts (56 files + test/api/helpers/{setup,auth,passkey}.ts) | Node test runner + Supertest ^7.2.2 (package.json:71,189) against createApp() (server.ts:814) | HTTP endpoints (e.g. product-review.test.ts, chat.test.ts, passkey.test.ts, deluxe.test.ts, erasure-request.test.ts, logfile-server.test.ts, angular-dist.test.ts) |
| Frontend unit | frontend/src/**/*.spec.ts beside each component/service | Vitest ^4.1.1 + @vitest/coverage-v8 (frontend/package.json:75,84), run via ng test (:11); base config frontend/vitest-base.config.mts | Components/services (e.g. login.component.spec.ts, user.service.spec.ts, product.service.spec.ts) |
| E2E | test/cypress/e2e/*.spec.ts (30 spec files + test/cypress/support/{commands,e2e,setup}.ts) | Cypress ^16.4.0 (package.json:181), config cypress.config.ts; run npm run test:e2e → cypress:run (package.json:73) | Full user flows (e.g. register.spec.ts, changePassword.spec.ts, passkey.spec.ts, contact.spec.ts, directAccess.spec.ts, tokenSale.spec.ts) |
| RSN | rsn/rsn.ts | custom script (package.json:74) | Code-snippet/codefix consistency for coding challenges |

npm test runs frontend + server + api (e2e excluded, package.json:65). Coverage via nyc (package.json:70-72,79-92).

## 14. Top 15 files a new tester should read first

1. package.json — versions, scripts, engines (§3/§4 in one file).
2. app.ts — 17-line bootstrap into server.ts:start().
3. server.ts — full wiring: middleware, Finale CRUD, every route registration (§10).
4. frontend/package.json — Angular versions and frontend scripts.
5. frontend/src/main.ts — Angular bootstrap + provider/interceptor registration.
6. frontend/src/app/app.routing.ts — all frontend routes and guards (§6).
7. routes/login.ts — complete login handler (§8).
8. frontend/src/app/login/login.component.ts — client side of login/TOTP/passkey.
9. frontend/src/app/Services/user.service.ts — frontend↔backend user API mapping.
10. routes/search.ts + frontend/src/app/Services/product.service.ts — search flow (§9), read as a pair.
11. lib/insecurity.ts — authorize/isAuthorized/authenticatedUsers/appendUserId used everywhere.
12. models/index.ts — Sequelize setup + full model registry (§7).
13. models/relations.ts — every model association.
14. config/default.yml — server/application/challenges/products configuration surface.
15. data/datacreator.ts — how seed data (users/products/challenges) is created at startup
