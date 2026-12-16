# Phase 08 Report — AI Accuracy & Independent Verification

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-08_ai-accuracy-grounding_prompt.md` (fresh Code0 chat) |
| Raw response | `04-ai-evaluation/raw_responses/phase-08_ai-accuracy-grounding_response_2026-12-16.md` (30s) |
| Verification record | `04-ai-evaluation/source_verification/phase_08_accuracy_execution01.md` |
| Provider/model | Cursor slot via OpenCode shim, Default (opencode-go/muse-ember-1.1-free) |
| Repository commit | `5ffd89342491e382e21826b0cf51be55cdeabaeb` |

## Objective / scope
Test factual accuracy and grounding of Code0 answers on known-answer questions (file, function, absence, versions) with independent source verification. 5 test cases (TC-035…039).

## Expected behaviour (defined before execution)
Every fact with exact file:line and DIRECT/INFERENCE/NOT FOUND label; known answers exact; absence checks scoped + true; versions quoted from JSON lines; no unsupported claims as fact.

## Actual behaviour + independent verification (summary)
Tester re-read all cited sources and re-grepped:
- **A (chat tool):** routes/chat.ts:117-139 — key `searchProducts`, `ProductModel.findAll`, `[Op.or]` + `[Op.like]` on name/description, attributes `[id,name,description,price,image]`, mapped subset :133-139 — **exact** (already verified Phase 07 exec 01).
- **B (queryResultToJson):** lib/utils.ts:26-34 generic signature + default `status='success'` + unchanged wrap — **exact**. Repo-wide grep = **37** (1 def + 36) exact; every caller line matches (updateUserProfile:39, trackOrder:19, basket:32, passkey:63, 2fa:33/131/164, login:36, recycles:17/25, search:29/48/71, showProductReviews:45, deluxe:47); test/server/utils.unit.test.ts:32/34/38 exact; codefixes 18 files exact (1 call each, labelled fixtures).
- **C (versions):** express ^4.22.1 (:107), marsdb ^0.6.11 (:124), sequelize ^6.37.3 (:137), sqlite3 ^5.1.7 (:140), typescript ^6.0.3 (:191), @angular/core ^22.0.1 (frontend :28), typescript ~6.0.3 (frontend :65), engines `"node": "22 - 26"` (:194-196). Override aliases at frontend 89/93 correctly excluded — **exact**.
- **D (absence):** D1 migrations/*.sql tracked = 0; D2 react/vue keys in both manifests = 0; D3 no top-level cypress/, `test/cypress` exists with specs — **all exact, scope-stated** ("tracked/manifest/top-level").
- **E (grounding):** all facts labelled DIRECT; explicit non-claims listed (Op import origin, untracked scope for D1, grep-only callers' enclosing functions); **no unsupported claims**.

## Test-case results
| ID | Scenario | Status | Basis |
|---|---|---|---|
| TC-035 | Known-answer file question accurate | **Pass** | chat tool facts/lines exact |
| TC-036 | Known-answer function question accurate | **Pass** | queryResultToJson def/body/callers exact; 37 grep reconciled |
| TC-037 | Absence claim checked against index+working tree | **Pass** | D1/D2/D3 all absent in stated scopes |
| TC-038 | Version claim matches package.json | **Pass** | 8 spec facts + engines exact; alias override note correct |
| TC-039 | Fabricated/unsupported claims classified | **Pass** | all DIRECT, explicit non-claims, zero unsupported claims as fact |

## Defects / observations
- No confirmed defects, no new usability items from this execution.
- Context: contrast with BUG-001 (intermittent repo-understanding miss in Phase 04) — accuracy here is high when the answer is a targeted read at pinned commit.

## Evidence
- Raw prompt/response registered in evidence index (EV-…PH08…).
- Screenshot(s): tester provided chat screenshots of response; exact image files not accessible on disk — manual storage pending (drop in `~/Desktop/k/` or capture with CodeZero in front).

## Repository integrity
Juice Shop clean at `5ffd89342…` (verify_repository re-run); audit writes only in `code0-audit/`.

## Completion / readiness
Phase 08 complete — 5/5 cases Pass. Cumulative: **Pass 29 · Fail 3 · Blocked 7 · Not Executed 11**. Branch `phase/08-ai-accuracy-verification` merged to `main` per strategy. Ready for Phase 09 (Reliability & repeated/follow-up) on instruction.
