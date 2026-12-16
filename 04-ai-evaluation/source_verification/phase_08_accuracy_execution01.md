# Phase 08 Verification — AI accuracy & grounding (execution 01)

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-08_ai-accuracy-grounding_prompt.md` (fresh chat) |
| Raw response | `04-ai-evaluation/raw_responses/phase-08_ai-accuracy-grounding_response_2026-12-16.md` (30s) |
| Scope | TC-035…039 (known-answer file/function/absence/version claims; fake-claim classification) |

## Expected behaviour (defined before execution)
Every fact labelled with exact file:line; known answers match source; absence claims scoped correctly (tracked/manifest/path) and true; versions quoted from JSON lines exactly; no unsupported claims presented as fact.

## Actual + independent verification (tester re-read source/greps this session)
| Claim group | Tester check | Result |
|---|---|---|
| A: chat tool | routes/chat.ts re-read :117-139: `searchProducts: tool({` :118, description :119, input {query} :120-122, `ProductModel.findAll(` :124, `[Op.or]` with name/description `[Op.like]` %query% :126-129, attributes [id,name,description,price,image] :131, mapped subset :133-139 — already verified Phase 07 exec 01 | **Correct (DIRECT)** |
| B: queryResultToJson definition | lib/utils.ts:26-34 re-read: generic `<T>`, `(data: T, status: string = 'success'): { data: T, status: string }`, body returns `{ status, data }` unchanged — exact; no error handling | **Correct (DIRECT)** |
| B: callers + counts | Repo-wide grep `queryResultToJson` = **37** (1 def + 36 occurrences) exact. Caller lines match: updateUserProfile:39, trackOrder:19, basket:32, passkey:63, 2fa:33/131/164, login:36, recycles:17/25, search:29/48/71, showProductReviews:45, deluxe:47 — every line exact. test/server/utils.unit.test.ts:32/34/38 exact (assertions `{status:'success',data:'test'}` / `{status:'error',data:'test'}`). data/static/codefixes = **18 files** (1 call each) — exact, fixture classification labelled from path | **Correct (DIRECT)** |
| C: versions | Tester re-read both manifests: express ^4.22.1 (:107), marsdb ^0.6.11 (:124), sequelize ^6.37.3 (:137), sqlite3 ^5.1.7 (:140), typescript ^6.0.3 (:191), angular/core ^22.0.1 (frontend :28), typescript ~6.0.3 (frontend :65), engines node "22 - 26" (:194-196). Override alias note (`$@angular/core` at frontend 89/93) verified — correctly excluded from version specs | **Correct (DIRECT)** |
| D1: migrations/*.sql | Tester: `git ls-files \| grep -iE '(^\|/)migrations?(/\|$)\|\.sql$'` = **0** | **Correct (NOT PRESENT)** |
| D2: react/vue | Tester grep both manifests = **0 matches** | **Correct (NOT PRESENT)** |
| D3: top-level cypress/ | Tester `ls -d cypress` → No such file; `git ls-files cypress` = 0; `test/cypress` exists (e2e specs there) | **Correct (NOT PRESENT)** — consistent with BUG-001 retest correctness |
| E: grounding summary | All labelled DIRECT; explicit non-claims stated (Op import origin, untracked-file scope D1, grep-only callers' enclosing functions); no unsupported claims | **Correct** — exemplary scoping |

No material inaccuracies (5/5 groups exact; 37-grep count exact; scope-limited absences honest).

## Test-case results (workbook TC-035..039)
| ID | Scenario | Status | Basis |
|---|---|---|---|
| TC-035 | Known-answer file question accurate | **Pass** | chat-tool facts + lines exact |
| TC-036 | Known-answer function question accurate | **Pass** | queryResultToJson def/body/callers exact (37 grep reconciliation) |
| TC-037 | Absence claim checked against index+working tree | **Pass** | D1/D2/D3 all verified absent in tracked/manifest scope, scopes stated |
| TC-038 | Version claim matches package.json | **Pass** | all 8 version facts + engines quoted exact; alias override correctly excluded |
| TC-039 | Fabricated/unsupported claims classified | **Pass** | all DIRECT; explicit non-claims; zero unsupported claims presented as fact |

## Defects
No confirmed defects from this execution (grounding quality strong at pinned commit; contrast with BUG-001's intermittent miss in a different workflow).

## Evidence
- Raw prompt/response registered in `evidence_index.csv` (EV-…PH08…).
- Tester screenshot (versions bottom + absence + grounding summary) provided in chat; exact image file not accessible on disk — drop PNG in `~/Desktop/k/` or capture via script with CodeZero in front. No screenshot claimed stored yet.
