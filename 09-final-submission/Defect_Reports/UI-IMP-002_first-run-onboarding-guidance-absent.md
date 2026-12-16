# UI-IMP-002 — No documented first-run onboarding path (welcome / first-run prompts NOT FOUND)

| Field | Value |
|---|---|
| Bug ID | UI-IMP-002 |
| Title | Code0 provides no evidenced first-run guidance (welcome view, profile/sign-in/index prompts all NOT FOUND in help + manifest) |
| Classification | Usability Improvement |
| Related Test Case ID | TC-013 (see also TC-003/TC-004 blocked evidence) |
| Discovery Phase | Phase 03 |
| Environment | Ubuntu 24.04.3 / VS Code 1.150.0 / Code0 2.3.2 |
| AI Provider / Model | Cursor (OpenCode shim) / Default (opencode-go/muse-ember-1.1-free) |
| Repository Commit | 5ffd89342491e382e21826b0cf51be55cdeabaeb (fixture only, not under test) |
| Severity | Low (product works — tester completed sign-in/indexing unaided on 2026-12-16; impact is first-run confusion) |
| Priority | P2 |
| Reproducibility | Always (structural: manifest + help surface) |
| Reproduction Attempts | 1 formal (Phase 03) + corroborating Phase 01/02 NOT FOUND results |
| Evidence IDs | EV-20261216-PH03RAW |
| Screenshot Paths | Pending manual: phase3-01-activitybar-views.png (initial landing state) |
| Recording Path | — |
| Defect Status | Open (improvement) |
| Retest Status | Not retested |
| Regression Impact | None identified |

## Description
On first open, Code0 lands the user on Files/Settings/Session Usage
with no evidenced onboarding sequence: help documents no welcome
screen, profile prompt, sign-in prompt or indexing prompt, and the
installed manifest contributes no `viewsWelcome` (contributes keys are
only commands/configuration/menus/views/viewsContainers — tester
verified). Add-a-repository entry points exist (Files bottom/+ hover/
palette), but nothing sequences a new user through sign-in → add repo
→ indexing → chat.

## Steps to Reproduce
1. Ask Code0 (read-only): list first-run guidance (welcome/profile/sign-in/index prompts) with sources.
2. Read answer: all four NOT FOUND; manifest has no viewsWelcome.
3. (Tester corroboration) Read installed package.json contributes keys directly — no welcome contribution exists.

## Expected Result
A documented/contributed first-run path (welcome view or sequenced prompts) guiding sign-in, add-repository and indexing.

## Actual Result
PARTIAL discoverability (chat/add-repo entries exist) but **no first-run guidance found** in help or manifest. Raw: `04-ai-evaluation/raw_responses/phase-03_product-exploration_response_2026-12-16.md` §4.

## Evidence
Raw response above (SHA-registered); screenshot pending (above).

## Notes
Usability improvement, not a confirmed defect — the flows themselves
work when discovered manually. Retest in Phase 13 only if Code0 adds
onboarding in an update.
