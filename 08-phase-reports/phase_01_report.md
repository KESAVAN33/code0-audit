# Phase 01 Report — Installation and Environment Verification

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-01_formal_installation-environment_prompt.md` |
| Raw response | `04-ai-evaluation/raw_responses/phase-01_formal_setup-check_response_2026-12-16.md` |
| Executed | 2026-12-16, Code0 chat in VS Code on `frigg-testing/juice-shop`, response time 35s (as displayed) |
| Provider / model (as displayed in Code0 UI) | AI Provider: Cursor (OpenCode via local shim), Model: Default → OpenCode session model `opencode-go/muse-ember-1.1-free` (verified via ACP session earlier this session) |
| Repository commit | `5ffd89342491e382e21826b0cf51be55cdeabaeb` |

## Expected behaviour (defined before execution)
- Part A: every version value byte-identical to the same commands run independently by the tester on this machine; unavailable items reported UNKNOWN, never guessed.
- Part B: workspace path = the actual open folder (`.../frigg-testing/juice-shop` after the move), branch/HEAD/log/remote/status exactly as `git` reports; indexed commit stated and correctly compared to HEAD.
- Part C: install/sign-in steps only as far as Code0 help actually documents (NOT FOUND is an acceptable honest answer); signed-in claim backed by observable evidence, identity UNKNOWN if not shown; concrete screenshot filenames proposed.

## Actual behaviour + independent verification (tester re-ran all shell claims)
| Claim group | Code0 claim | Tester verification | Classification |
|---|---|---|---|
| A2 versions (×8) | VS Code 1.150.0/c1c08d4…, frigga.code0@2.3.2, Node v22.19.0, npm 10.9.3, Git 2.43.0, Python 3.12.3, kernel/OS Ubuntu 24.04.3 | All re-run by tester this session — **exact match** | Correct |
| B1 workspace/git (×7) | pwd+toplevel = new frigg-testing path, branch main, HEAD 5ffd89342…, log top-3, Kesavan origin, status clean | All re-run by tester — **exact match**, `git status --short` empty (0 lines) | Correct |
| B2 index status/commit | ready, indexedCommit = HEAD | Commit equality independently true (HEAD above); status/tool fields are Code0-internal, consistent with preliminary run | Correct (commit) / Not Verifiable from shell (status fields) |
| B2 counts/timestamp, 2nd indexed repo | 1135 files / 1450 symbols @2026-12-16T04:13:58Z; upstream also indexed ready same counts | Identical values to the preliminary Phase 01 run; tester cannot reproduce index internals from shell. **Note:** git tracked files = 1500 ≠ indexed fileCount 1135 — index scope to investigate in Phase 04 (not counted a defect on this evidence alone) | Not Verifiable (tester side) |
| B3 match verdict | YES, both hashes equal | Hashes confirmed above | Correct |
| C1 install steps | NOT FOUND (help tool) | Honest limitation, no invented flow | Correct (as a limitation report) |
| C1 Sign In/Out commands | Command Palette → CodeZero: Sign In / Sign Out | Matches extension manifest commands `code0.signIn`/`code0.signOut` verified in Phase 00 setup | Correct |
| C2 signed-in | YES (appears), evidence = repo tools returned data; identity UNKNOWN | Inference is reasonable but identity/UI state not directly shown; no screenshot captured this run | Partially Correct |
| C3 screenshot list | 5 filenames proposed | Sensible, adopted as manual capture checklist (below) | — (no factual claim) |
| Verdict READY + 3 risks | READY with risks: twin indexed repos, committed-snapshot index, onboarding/identity gaps | Tester agrees; all three risks are real and carried into later phases | Correct |

No fabricated versions, paths or commits were found. Code0 correctly
reported UNKNOWN/NOT FOUND instead of inventing install-flow or
identity details.

## Test-case results (workbook TC-001..004 updated)
| ID | Scenario | Status | Basis |
|---|---|---|---|
| TC-001 | Extension frigga.code0 present, version recorded | **Pass** | 2.3.2 verified twice (Code0 + tester command) |
| TC-002 | VS Code version/build recorded | **Pass** | 1.150.0/c1c08d4…/x64 verified twice |
| TC-003 | Signed-in state observable in UI | **Blocked** | Inferred from tool access only; identity UNKNOWN; Profile UI screenshot not yet captured (manual, Phase 02) |
| TC-004 | Settings/profile view reachable | **Blocked** | Not navigated/verified in this run; manual UI execution in Phase 02 |

## Defects / observations raised
- None confirmed from this run.
- **Usability observation (candidate, Phase 02 to confirm):** help
  tool returns no new-user install steps and no in-session identity —
  onboarding thinness already flagged in the preliminary run. Classify
  only after manual UI test (Phase 02); do not file yet.
- **Investigation point:** indexed fileCount 1135 vs git tracked 1500.

## Evidence
- Raw prompt + response files above (registered in evidence_index.csv).
- Screenshots **pending manual capture** by tester (filenames proposed
  by Code0, store under `06-evidence/screenshots/installation/` +
  `onboarding/`): `phase1-01-terminal-versions.png`,
  `phase1-02-extensions-code0.png`, `phase1-03-codezero-view-repositories.png`,
  `phase1-04-command-palette-signin.png`, `phase1-05-terminal-git-status.png`.
  Until captured, TC-003/TC-004 stay Blocked — no screenshot is claimed.

## Repository integrity
Juice Shop at `5ffd89342…`, clean tree before and after this run
(servers running from gitignored build/runtime artifacts only;
`frontend/package-lock.json` restored after reinstall). Audit files
for this phase live only in `code0-audit/`, never in the Juice Shop tree.

## Completion / readiness
Phase 01 executed: 2 Pass, 2 Blocked (both pending manual UI evidence,
carried to Phase 02). Setup-readiness for functional testing: **READY**
with the twin-index and snapshot caveats above. Next phase (02
Onboarding/authentication/configuration) starts only on instruction —
its prompt must not actually sign out without tester confirmation.

## Addendum — TC-003/TC-004 closed with manual UI evidence (2026-12-16, post-Phase-15)
Tester opened CodeZero view → Settings (expanded: Views switches, OpenRouter,
Profile section) and VS Code Settings filtered `@ext:frigga.code0` (11 settings).
Officially captured via `capture_screenshot.py`:
`06-evidence/screenshots/passed/TC-012_codezero_settings_profile_20261216_133235.png`
(EV-20261216_133235-TC-012) and
`06-evidence/screenshots/blocked/TC-004_vscode_settings_code0_11_20261216_123546.png`
(EV-20261216_123546-TC-004). **TC-003 Pass** (signed-in state directly
UI-observable via Profile section; identity values intentionally not
transcribed into audit text) and **TC-004 Pass** (Settings/Profile view
reachable). Cumulative: **Pass 47 · Fail 3 · Blocked 0 · Not Executed 0**.
