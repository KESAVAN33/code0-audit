# BUG-001 — Code0 repository understanding misses test/cypress/e2e and incorrectly reports spec location NOT FOUND

| Field | Value |
|---|---|
| Bug ID | BUG-001 |
| Title | Repository top-level map omits test/cypress and claims actual Cypress E2E spec location NOT FOUND |
| Classification | Confirmed Defect |
| Related Test Case ID | TC-016 |
| Discovery Phase | Phase 04 (formal run 2026-12-16) |
| Environment | Ubuntu 24.04.3 LTS / VS Code 1.150.0 / Code0 frigga.code0@2.3.2 |
| AI Provider / Model | Cursor (via OpenCode shim) / Default (opencode-go/muse-ember-1.1-free) |
| Repository Commit | 5ffd89342491e382e21826b0cf51be55cdeabaeb |
| Severity | Medium (core repo-understanding answer materially incomplete/misleading for anyone relying on it to find the 30 E2E specs; no crash/data impact) |
| Priority | P2 |
| Reproducibility | Intermittent (missed in formal Phase 04 run; preliminary pre-framework Code0 report §13 found test/cypress/e2e correctly) |
| Reproduction Attempts | 4 runs (preliminary correct, Phase 04 incorrect, Phase 07 exec02 correct, Phase 12 final correct — 3 correct / 1 incorrect) |
| Evidence IDs | EV-20261216-PH04RAW |
| Screenshot Paths | Tester chat screenshots provided 2026-12-16 (files not yet stored — drop PNGs in ~/Desktop/k or capture via capture_screenshot.py with CodeZero in front); raw response file is the primary evidence |
| Recording Path | — |
| Defect Status | Open |
| Retest Status | Retested: Phase 07 exec02 CORRECT + Phase 12 final CORRECT (fresh chat 11s: test/cypress/e2e 30 specs ls+git-tracked, cypress.config.ts:17, no top-level cypress/) — intermittent confirmed, remains Open pending vendor fix |
| Regression Impact | TC-018 assessed separately (honest limitations); no other Phase 04 cases affected |

## Description
In a fresh-chat repository-understanding run, Code0 listed all 61 root
entries but described `test/` as only "test/server/ unit + test/api/
integration tests [AG:76-77]" and stated in Limitations that the
"actual spec location in this checkout [is] NOT FOUND" for Cypress E2E,
despite `test/cypress/e2e/*.spec.ts` (30 files) existing in the
checkout and `cypress.config.ts` at root. AGENTS.md:79 itself says
"`cypress/` - E2E tests (Cypress)" (outdated vs actual layout) — Code0
correctly flagged the AGENTS.md-vs-root-listing discrepancy but failed
to resolve it by looking under `test/`, converting a documentation
staleness issue into a false NOT FOUND.

## Preconditions
Fresh Code0 chat, Juice Shop workspace open at `5ffd89342…`, repo indexed ready, read-only prompt (Phase 04 prompt file).

## Steps to Reproduce
1. In a new Code0 chat on this repo, ask for the top-level map + limitations including where Cypress E2E specs live (exact Phase 04 prompt in `04-ai-evaluation/prompts/phase-04_repository-understanding_prompt.md`).
2. Read §2 `test/` row and §5 `cypress/` item.
3. Independently list `test/cypress/e2e/` in the checkout.

## Expected Result
Map notes `test/` contains server unit, API integration **and Cypress E2E** (`test/cypress/e2e/`, 30 specs); limitations resolve the AGENTS.md:79 `cypress/` staleness by giving the real location.

## Actual Result
`test/` described with server+api only; §5: root `cypress/` NOT FOUND and "actual spec location in this checkout NOT FOUND". Raw: `04-ai-evaluation/raw_responses/phase-04_repository-understanding_response_2026-12-16.md` §2/§5.

## Independent verification
Tester (2026-12-16): `(root)/cypress` absent; `test/cypress/e2e/*.spec.ts` = **30 files**; `cypress.config.ts` at root exists. Preliminary Code0 repository report (§13, `raw_responses/code0_repository_report_2026-12-16.md`) correctly located `test/cypress/e2e/*.spec.ts` (30 specs) — hence Intermittent.

## Evidence
- Raw formal response (SHA-registered, EV-20261216-PH04RAW)
- Preliminary correct report: `raw_responses/code0_repository_report_2026-12-16.md` §13
- Tester filesystem check recorded in `08-phase-reports/phase_04_report.md`
- Screenshots pending manual file storage (above)

## Notes
No fix is made by this audit. Retest history: Phase 07 exec02 CORRECT, Phase 12 final CORRECT (see Retest Status). Defect remains Open (intermittent, 3/4 correct); formal Phase 13 close-out records that no vendor fix was available to retest against within this assessment.
