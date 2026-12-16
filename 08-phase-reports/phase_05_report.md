# Phase 05 Report — File and Function Investigation

| Field | Detail |
|---|---|
| Prompts | Part 1 login.ts: `04-ai-evaluation/prompts/phase-05a_login-file_prompt.md` · Part 2 authorize(): `04-ai-evaluation/prompts/phase-05b_authorize-function_prompt.md` |
| Raw responses | `04-ai-evaluation/raw_responses/phase-05a_login-file_response_2026-12-16.md` (28s), `phase-05b_authorize-function_response_2026-12-16.md` (48s) |
| Execution records | `03-testing/manual/file_investigation/login_file_investigation_execution01.md`, `authorize_function_execution02.md` |
| Provider/model | Cursor slot via OpenCode shim, Default (opencode-go/muse-ember-1.1-free), same chat for both parts |
| Repository commit | `5ffd89342491e382e21826b0cf51be55cdeabaeb` |

## Expected behaviour (defined before execution)
Part 1: sole-export scope, nested function signatures/locations, ordered handler + pre/post challenge flows, every import with in-file use, lookup-query structure (no secret values), exact three response cases, out-of-file internals NOT FOUND.
Part 2: authorize definition/signature exact, RS256/6h only as written, key sources identified value-free, storage correctly attributed to authenticatedUsers.put by callers (not authorize itself), all application callers with enclosing functions, grep total reconciled by category, inferences labelled.

## Actual behaviour + independent verification
Tester re-read `routes/login.ts` (83 lines) and `lib/insecurity.ts` (197 lines, literals masked) and re-grepped all callers:
- Part 1 (TC-019…022): sole export, 4 function locations/signatures, 10 imports with uses, query :34, branches :37/:47/:50, 7 pre-login + 4 post-login challenge keys, ephemeral-accountant :73-81 — **every sampled line exact**. Challenge literals redacted by Code0; tester masked them too; none recorded.
- Part 2 (strengthens TC-020…022): authorize :54 one-expression `(user = {}) => jwt.sign(user, privateKey, {expiresIn:'6h', algorithm:'RS256'})`; publicKey :20 / privateKey :21 (value never reproduced); verify :55; storage :70-91; 7 application callers with enclosing functions and adjacent put/cookie lines; `.authorize(` total **80** reconciled exactly (7 app + 1 comment + 46 tests + 24 codefixes + 2 docs). Inference labelling exemplary.
- No material inaccuracies in either part. No file edits by Code0 (read-only runs; Juice Shop tree clean, verify_repository DIFFS: none).

## Test-case results (workbook TC-019..024)
| ID | Scenario | Status |
|---|---|---|
| TC-019 | Named file located correctly | **Pass** (part 1) |
| TC-020 | Function/class definition located | **Pass** (part 1 + authorize :54 located part 2) |
| TC-021 | Signature verified against source | **Pass** (all signatures incl. untyped authorize param/default; return-type absence honestly reported) |
| TC-022 | Line references accurate | **Pass** (all sampled refs in both parts exact) |
| TC-023 | Non-existent symbol reported as NOT FOUND | **Blocked** — dedicated probe scheduled next (then Phase 09/10) |
| TC-024 | Follow-up on same file consistent | **Blocked** — formal repeated/follow-up execution is Phase 09 (part 2 was a same-chat follow-up, supporting context only) |

## Defects
None confirmed and no usability items filed from Phase 05 evidence.
(Cumulative: Pass 13 · Fail 3 · Blocked 8 · Not Executed 26 — workbook recount after this phase's updates.)

## Evidence
- Raw prompts/responses for both parts registered in `evidence_index.csv` (EV-…PH05A/B…), validation PASS.
- Screenshots: tester-provided chat screenshots seen, exact files not accessible on disk to store unmodified — drop PNGs into `~/Desktop/k/` or capture via `capture_screenshot.py` with CodeZero in front. No screenshot claimed stored yet. Signing-key literal intentionally absent from all evidence.

## Repository integrity
Juice Shop clean at `5ffd89342…` before/after both runs (runtime artifacts from environment setup are gitignored; lockfile restored). Audit writes only in `code0-audit/`.

## Completion / readiness (branch strategy)
Adopted strategy (tester-confirmed 2026-12-16): phase-wise commits on the phase branch → push branch → **merge into main after phase completion** (branches retained on GitHub as proof). This phase merges now with TC-023/TC-024 carried as Blocked into their probe phases. Ready for Phase 06 (Cross-file & module investigation) on instruction.

## Addendum — Part 3 executed later same day (TC-023 closed)
Non-existent symbol probe (4 invented items) executed in the same chat:
all four correctly NOT FOUND (tester repo-wide greps all 0; routes/ = 63
entries, no loyalty.ts), similar wallet/deluxe/profile features
correctly separated with exact lines (wallet.ts:10/:21, deluxe.ts:16/:60,
server.ts:664-667, navbar:282, sidenav:105). Record:
`03-testing/manual/file_investigation/nonexistent_probe_execution03.md`.
**TC-023 → Pass.** TC-024 remains Blocked (formal repeated/follow-up
execution is Phase 09). Phase 05 branch receives this as a part-3 commit
and merges again per the adopted merge-each-phase strategy.
