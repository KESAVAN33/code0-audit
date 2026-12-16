# Regression Report — Phase 13 (Retesting & Regression)

Retesting is **conditional** on fixes/environment changes. During this
assessment the *product* (Code0) never changed (frigga.code0@2.3.2
throughout, verified every phase), while the *test environment and
audit framework* changed several times. This report records, per
change, the regression checks actually executed and their outcomes.
No retest result is claimed without an executed check.

## Environment / framework changes and regression executed

| # | Change (trigger) | Regression executed | Result |
|---|---|---|---|
| C1 | Juice Shop folder moved `~/Desktop/juice-shop` → `~/Desktop/frigg-testing/juice-shop` (symlink replaced by real folder, 2026-12-16) | Git identity re-checked (toplevel/branch/HEAD/remote/status clean); Code0 Phase 01 formal run in new workspace: path, indexedCommit==HEAD, versions exact | **Pass** — REG-001. No source change (same HEAD `5ffd89342…`) |
| C2 | Runtime setup: clean frontend reinstall, server build, sqlite3 native rebuild, Node selection (Angular CLI needs ≥22.22.3; default 22.19.0 insufficient → nvm Node 22.23.2 via PATH for serve), `frontend/package-lock.json` restored after reinstall | Build exits 0 (frontend + server), sqlite3 loads OK, `npm run serve` both 200 with live payload (`GET /rest/products/search?q=apple` → Apple Juice), git tree clean afterwards. Re-checked in Phase 13: servers still up, 200/200 | **Pass** — REG-002 (environment setup only; not a Code0 functional case) |
| C3 | Code0 (Frigga) credentials cleared from VS Code SecretStorage at tester request, then tester re-login | Phase 01 formal run: repo/index tools respond, indexed ready at HEAD. Phase 02: sign-in/out commands verified in manifest. Manual UI profile evidence still absent | **Pass (regression check)** — REG-003. TC-003/006/007 remain **Blocked** for screenshot evidence (not a regression failure) |
| C4 | Provider configuration: `code0.providerPaths.cursor` → local ACP shim (OpenCode) on this machine | All formal cases (Phases 01–12) executed via Cursor slot with provider/model recorded per case; preliminary Codex runs also evidenced (pre-framework report). Shim setting re-checked Phase 13 intact (settings.json:78) | **Pass** — REG-004 |
| C5 | Phase 00 framework fix: test_cases workbook column shift (Actual Result blank missing → Status column held wrong values) | Generator fixed, workbooks regenerated, status recount sane; summary formulas count Status column. Re-verified at every later phase (final: Pass 41 · Fail 3 · Blocked 6 · Not Executed 0) | **Pass** — REG-005 |
| C6 | Phase 04 framework fix: `validate_evidence.py` defect-tracker column index (22→21 Screenshot Paths) | Validator PASS after fix (rows=38 at Phase 12; re-run Phase 13) | **Pass** — REG-006 |
| C7 | Phase 00/01 framework fixes: screenshot MSS deprecation; stale repo-path defaults after folder move (`collect_environment.py`/`verify_repository.py` → frigg-testing path) | Capture works (2 registered PNGs, hashes validate); collectors/verify DIFFS: none after path update | **Pass** — REG-007 |
| C8 | Juice Shop integrity throughout | `verify_repository.py` at phase boundaries + `git status` clean, HEAD pinned `5ffd89342…`; regenerated lockfile restored; runtime/build artifacts gitignored | **Pass** — REG-010 |

## Defect retests (no vendor fix available)
| ID | Retest executed | Outcome |
|---|---|---|
| BUG-001 (Confirmed, Medium/P2) | Attempts 3 (Phase 07 exec02) and 4 (Phase 12 final, fresh chat): both **CORRECT** (test/cypress/e2e, 30 specs, cypress.config.ts:17, no top-level cypress/) | Intermittent confirmed (3 correct / 1 incorrect of 4). **Remains Open** — no Code0 update/fix occurred during the assessment (still 2.3.2), so there is no fixed build to close it against. Tracker Retest Status updated accordingly |
| UI-IMP-001…004 | No Code0 version/help change occurred (still 2.3.2) — no retest trigger | **Not Executed / remains Open** (REG-009). Recorded honestly rather than re-asserting unchanged PASS/FAIL |

## Manual-evidence Blocked cases (unchanged by regression)
TC-003, TC-004, TC-006, TC-007, TC-011, TC-012 remain **Blocked**
pending manual Code0 UI screenshots (sign-in/profile, palette views,
Graph/Functions opening, Settings switches). Regression did not change
their evidence status; final submission discloses this limitation.

## Conclusion
All executed regression checks passed. The only defect outcome that
changed during the assessment is BUG-001's reproduction count
(1 incorrect of 4); its classification (Confirmed, intermittent) and
Open status are unchanged because no vendor fix was available.
Workbook: `regression_cases.xlsx` (REG-001…010) is the machine-readable
record; this report is its narrative companion.
