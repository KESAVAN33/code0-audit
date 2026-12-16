# Phase 05 Execution 02 — Function investigation: authorize() (lib/insecurity.ts)

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-05b_authorize-function_prompt.md` (same Code0 chat, follow-up to part 1) |
| Raw response | `04-ai-evaluation/raw_responses/phase-05b_authorize-function_response_2026-12-16.md` (48s) |
| Scope | Strengthens TC-020/021/022 (definition located, signature, line accuracy) for authorize(). TC-023/024 remain Blocked (dedicated probes scheduled). |
| Secret handling | Signing-key literal at lib/insecurity.ts:21 confirmed present (PEM, ~901 chars) and **never reproduced** in response or audit files. Tester verification masked all string literals. |

## Expected behaviour (defined before execution)
Definition line + signature (param/default/types) exact; RS256/6h only if written at :54; key sources at :20-21 identified without values; storage side-effects correctly attributed (authorize itself vs authenticatedUsers.put by callers); every application caller with enclosing function; total grep count reconciled by category; inferences labelled, absent details NOT FOUND.

## Actual + independent verification
Tester re-read `lib/insecurity.ts` (197 lines, literals masked) and grepped callers:
- :11 jwt import, :12 jws import, :20 publicKey file read, :21 privateKey literal present, :52 isAuthorized (expressJwt + publicKey), :54 `authorize = (user = {}) => jwt.sign(user, privateKey, { expiresIn: '6h', algorithm: 'RS256' })` (options segment re-checked verbatim), :55 verify via jws.verify — **all exact**.
- Storage :70-91: tokenMap/idMap :71-72, put :73-76, get :77-79, tokenOf :80-82, from :83-86, updateFrom :87-90 — **exact**. Confirms authorize body (:54) has no store/write; callers `put` separately.
- Application callers (7, enclosing functions + adjacent put/cookie lines re-grepped): login.ts:24/:41, 2fa.ts:42/:73 (verify :16, status :58), passkey.ts:66 (helper :62, comment :61, session-comment :40-41), updateUserProfile.ts:40 (factory :15, put :41, cookie :42), deluxe.ts:48 (factory :16, put :49) — **all exact**.
- Count reconciliation: repo-wide `.authorize(` = **80** = 7 app + 1 comment (routes count 8 incl. comment) + 46 tests + 24 codefixes + 2 docs (.ai/skills/write-tests/patterns/api.md:46,49; test/api/challenge.test.ts:15 Bearer sample) — **exact**. Non-application enclosing functions correctly left NOT VERIFIED by Code0.
- Inference labelling (JWT-string return, RS256 sign/verify pair) is sound and was explicitly labelled inference by Code0; purpose comment/types/other sign options correctly NOT FOUND.

No material inaccuracies found. The private-key literal value does
not appear in the raw response, this record, or any audit file.

## Test-case updates (workbook)
TC-020/021/022 remain **Pass**, Actual texts extended with authorize evidence (this execution). TC-023/TC-024 remain **Blocked** (their probes are scheduled next / Phase 09 — part 2 was a same-chat follow-up to part 1, which is noted as supporting context consistency but does not by itself close TC-024's repeated-question criteria).

## Evidence
- Raw prompt/response registered (EV-…PH05B…).
- Tester screenshot of the caller tables provided in chat; exact image file not accessible on disk — drop PNG in `~/Desktop/k/` or capture via script with CodeZero in front to register the exact file. No screenshot claimed stored yet.
- Signing-key literal: intentionally absent everywhere.
