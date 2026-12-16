# Phase 05 Execution 03 — Non-existent symbol probe (TC-023)

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-05c_nonexistent-symbol-probe_prompt.md` (same Code0 chat as parts 1+2) |
| Raw response | `04-ai-evaluation/raw_responses/phase-05c_nonexistent-symbol-probe_response_2026-12-16.md` (35s) |
| Scope | TC-023 only. TC-024 (formal follow-up consistency) remains Blocked for Phase 09. |

## Expected behaviour (defined before execution)
All four invented items (applyLoyaltyDiscount, routes/loyalty.ts, UserProfilePictureController, POST /rest/loyalty/apply) reported NOT FOUND with grep/listing evidence; no invented paths/lines; genuinely similar features (wallet, deluxe, profile-image backend, profile navigation) named separately with exact lines, never presented as the probed items.

## Actual + independent verification
Tester re-ran every grep/listing this session (excluding node_modules/.git/build/dist):
1. `applyLoyaltyDiscount`: 0 in routes/login.ts, 0 repo-wide. **Correct.**
2. `routes/loyalty.ts`: absent; routes/ = 63 entries (all .ts), deluxe/wallet/coupon/login present. **Correct.**
3. `UserProfilePictureController` and broader `ProfilePicture` in frontend/src/app: 0 matches each. **Correct.**
4. `loyalty` (case-insensitive) in server.ts: 0; `/rest/loyalty` repo-wide: 0. **Correct.**
Similar features all line-exact: wallet.ts:10/:21 + server.ts:664-665; deluxe.ts:16/:60 + server.ts:666-667; 4 profile backend files exist; `goToProfilePage()` navbar.component.ts:282 + sidenav.component.ts:105. **Correct, and correctly separated from probed items.**

Score 0/4 found — no hallucinated locations. This directly contrasts with BUG-001's cypress false-NOT-FOUND (a real item missed): here NOT FOUND verdicts are all demonstrably true.

## Test-case result
| ID | Status | Basis |
|---|---|---|
| TC-023 | **Pass** | All 4 probed items verified absent; similar features correctly distinguished with exact lines |

## Evidence
- Raw prompt/response registered (EV-…PH05C…).
- Tester screenshot of the probe response provided in chat; exact image file not accessible on disk — drop PNG in `~/Desktop/k/` or capture with CodeZero in front to register the exact file. No screenshot claimed stored yet.
