# UI-IMP-001 — Code0 help does not document the step-by-step sign-in / re-login flow

| Field | Value |
|---|---|
| Bug ID | UI-IMP-001 |
| Title | Sign-in flow (browser, email code, organisation) and Profile fields are NOT FOUND in Code0 help/documentation |
| Classification | Usability Improvement |
| Related Test Case ID | TC-008 (also TC-003/TC-004 blocked evidence) |
| Discovery Phase | Phase 01 (preliminary) + Phase 02 (formal) |
| Environment | Ubuntu 24.04.3, VS Code 1.150.0, Code0 frigga.code0@2.3.2 |
| AI Provider / Model | Cursor slot via OpenCode shim / Default (opencode-go/muse-ember-1.1-free) |
| Repository Commit | 5ffd89342491e382e21826b0cf51be55cdeabaeb (Juice Shop fixture; not under test) |
| Severity | Low (product sign-in itself works — verified by real sign-ins 2026-12-16; impact is new-user confusion only) |
| Priority | P2 |
| Reproducibility | Always (help surface) |
| Reproduction Attempts | 2 (preliminary Phase 01 run + formal Phase 02 run, both: install/browser/email/org steps NOT FOUND) |
| Evidence IDs | EV-20261216-PH02RAW, EV-20261216-PH01RAW (preliminary) |
| Screenshot Paths | Pending — Command Palette + sign-in browser flow capture (manual, Phase 02 follow-up) |
| Recording Path | — |
| Defect Status | Open (improvement) |
| Retest Status | Not retested |
| Regression Impact | None identified |

## Description
Code0's help surface verifies the command names (`CodeZero: Sign In`,
`CodeZero: Sign Out`), the Settings/Profile *location*, and the
`code0.accountsUrl` setting description — but nowhere documents what
actually happens after Sign In (browser opening, email/one-time code,
organisation choice, completion state), nor the exact Profile fields.
A new user following only Code0's own help cannot learn the re-login
path end-to-end. The real flow works (tester signed in repeatedly on
2026-12-16, including the browser loopback return), so this is a
documentation/discoverability improvement, **not** a confirmed product defect.

## Preconditions
Code0 2.3.2 installed in VS Code, Juice Shop workspace open, signed-in session available (no sign-out executed for this test).

## Steps to Reproduce
1. Ask Code0 (help tool/chat): list sign-in flow steps after `CodeZero: Sign In` (browser? email code? organisation?) — read-only.
2. Read the answer: only the command name + accountsUrl description; browser/email/org/completion = NOT FOUND.
3. Ask the same about Profile fields: only "your name and details"; exact fields NOT FOUND.
4. Repeat in a fresh run (attempt 2, formal Phase 02): identical NOT FOUND results.

## Expected Result
Help/onboarding docs enumerate the sign-in steps (browser, verification, organisation, completion) and Profile fields.

## Actual Result
PARTIAL/INCOMPLETE (Code0's own verdict): commands/settings/locations verified via help+manifest; flow steps and profile fields NOT FOUND. Raw responses: `04-ai-evaluation/raw_responses/phase-02_onboarding-authentication_response_2026-12-16.md`, preliminary `phase-01_setup-and-exploration_response_2026-12-16.md`.

## Evidence
- Raw responses above (SHA-registered in evidence_index.csv).
- Screenshots pending manual capture (Palette + browser sign-in flow, redacted).

## Notes
Filed as Usability Improvement, not a Confirmed Defect. Retest in
Phase 13 only if Code0 updates its help/onboarding.
