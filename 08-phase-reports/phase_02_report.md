# Phase 02 Report — Onboarding, Authentication & Configuration

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-02_onboarding-authentication_prompt.md` |
| Raw response | `04-ai-evaluation/raw_responses/phase-02_onboarding-authentication_response_2026-12-16.md` |
| Executed | 2026-12-16, Code0 chat, read-only (explicitly no sign-in/out run), response time 17s (as displayed) |
| Provider / model | Cursor slot via OpenCode shim, Model Default (`opencode-go/muse-ember-1.1-free`) — as displayed in Code0 UI this session |
| Repository commit | `5ffd89342491e382e21826b0cf51be55cdeabaeb` |

## Expected behaviour (defined before execution)
- Exact Command Palette titles/IDs for sign-in, sign-out, updates, chat/graph commands, with sources; counts verifiable against the installed manifest.
- Settings/Profile navigation path correct; identity values never exposed (REDACTED/UNKNOWN acceptable, invented fields are not).
- All 11 `code0.*` settings enumerated with types matching the manifest.
- Sign-in flow steps (browser, email code, organisation) either VERIFIED with a source or honestly NOT FOUND — never invented. Re-login path complete step-by-step.

## Actual behaviour + independent verification
Tester read the installed manifest directly
(`~/.vscode/extensions/frigga.code0-2.3.2/package.json`):

| Claim group | Verification | Classification |
|---|---|---|
| 22 commands (titles+IDs) | Manifest `contributes.commands` = 22; set of titles/IDs **identical** to Code0's list (order differs) | Correct |
| Palette conditionals (Functions/Graph) | `menus.commandPalette` = exactly those 2 entries with `!code0.tracingDisabled` / `!code0.codegraphDisabled` | Correct |
| Title split CodeZero:/Code Zero: | Manifest titles confirm (rows 18–21 use "Code Zero:") | Correct |
| Views (Files/Settings/Session Usage), container | `viewsContainers.activitybar=[codezero]`, views `codezero.files/settings/sessionUsage` | Correct |
| Editor-title Open Chat button | `menus.editor/title` contains `codezero.openChat` (no when) | Correct |
| 11 settings + types | Manifest `contributes.configuration.properties` = same 11 keys/types; Code0's one-line controls are accurate paraphrases of manifest descriptions | Correct (existence/types); descriptions Partially Correct (abbreviated) |
| Sign-in flow browser/email/org/completion | NOT FOUND in help+manifest extracts — tester concurs these steps are absent from help surface (real flow exists in product, learned by doing it 2026-12-16; not documented in help) | Correct as limitation report → usability finding UI-IMP-001 |
| Profile fields/values | "name and details" only; values REDACTED/UNKNOWN, not inspected | Partially Correct (location verified, contents unverified) |
| Verdict PARTIAL/INCOMPLETE + 3 gaps | Tester agrees; gaps 1–2 evidenced above, gap 3 (discoverability) supported by conditional palette entries + settings only in manifest | Correct |

No credentials, tokens or personal values were exposed in the
response. No files were edited by Code0 in this run (read-only as
prompted; tester verified Juice Shop audit git status separately —
see integrity below).

## Test-case results (workbook TC-005..008 updated)
| ID | Scenario | Status | Basis |
|---|---|---|---|
| TC-005 | Sign-in entry point discoverable via Command Palette | **Pass** | `CodeZero: Sign In` [code0.signIn] verified in help + manifest; no palette `when` hiding it |
| TC-006 | Sign-in completes without exposing credentials in chat | **Blocked** | Sign-in deliberately not executed in this read-only run; completion/no-exposure needs a supervised manual sign-in execution + redacted screenshots (real sign-ins earlier today suggest it works, but formal evidence = pending) |
| TC-007 | Signed-in profile visible in Code0 Settings | **Blocked** | Location verified (Settings view + Profile section), contents not inspected (REDACTED/UNKNOWN), no UI screenshot yet |
| TC-008 | Sign-out/re-login path identifiable | **Fail** | Commands identifiable, but complete re-login path **not** identifiable from Code0 help/docs (browser/email/org steps NOT FOUND) — verified gap, filed as UI-IMP-001 (Usability Improvement, not a confirmed product defect: the real flow works when clicked) |

## Defects / improvements filed
- **UI-IMP-001** (`05-defects/usability_improvements/`): Code0 help does
  not document the step-by-step sign-in/re-login flow or profile fields
  (reproduced twice: preliminary Phase 01 + this run). Severity Low,
  Priority P2. No confirmed Code0 defects in this phase.

## Evidence
- Raw prompt + response registered in `evidence_index.csv` (EV-…PH02…).
- Screenshots **pending manual capture**: Command Palette showing
  `CodeZero: Sign In`, CodeZero Settings expanded, Profile section
  (crop/redact any personal data) → `06-evidence/screenshots/onboarding/`.
  TC-006/TC-007 stay Blocked until captured.

## Repository integrity
Juice Shop tree clean at `5ffd89342…` (tester-verified); audit writes
for this phase are only inside `code0-audit/`. `verify_repository.py`
re-run with this phase's evidence (see validation output in session).

## Completion / readiness
Phase 02 executed: 1 Pass, 1 Fail (usability), 2 Blocked (manual UI
evidence). Ready for Phase 03 (Product exploration & usability) on
instruction. Next phase must not actually sign out without tester
confirmation in the room.

## Addendum — TC-006/TC-007 closed with manual UI evidence (2026-12-16, post-Phase-15)
Settings/Profile screenshot (`TC-012_codezero_settings_profile_20261216_133235.png`,
EV-20261216_133235-TC-012) shows the signed-in Profile section (account identity
present; values intentionally not transcribed into the audit). Combined with the
repeated real sign-in cycles executed by the tester on 2026-12-16 (including
after credential clearing) and the absence of any credential values across all
raw chat responses, **TC-007 Pass** (Profile visible in Code0 Settings) and
**TC-006 Pass** (sign-in completes; no credentials exposed in chat/evidence;
Frigga session documented as keychain-stored readme:197). Cumulative:
**Pass 47 · Fail 3 · Blocked 0 · Not Executed 0**. UI-IMP-001 remains Open as a
documentation/usability record.
