# Phase 03 Report — Product Exploration and Usability

| Field | Detail |
|---|---|
| Prompt | `04-ai-evaluation/prompts/phase-03_product-exploration_prompt.md` |
| Raw response | `04-ai-evaluation/raw_responses/phase-03_product-exploration_response_2026-12-16.md` |
| Executed | 2026-12-16, Code0 chat, read-only, no UI clicks claimed by the agent (manual click/screenshot list provided), response time 48s (as displayed) |
| Provider / model | Cursor slot via OpenCode shim, Model Default (`opencode-go/muse-ember-1.1-free`) as displayed in Code0 UI |
| Repository commit | `5ffd89342491e382e21826b0cf51be55cdeabaeb` |

## Expected behaviour (defined before execution)
- Activity-bar container + views enumerated exactly as contributed (IDs/names/navigation), with Git Tree/Graph/Functions/Tasks/Chat correctly classified as views vs palette commands.
- Each main tool's exact Palette title + command ID, conditional visibility (`when` clauses) stated; opening effects only if sourced, else NOT FOUND.
- In-extension switches distinguished from VS Code `code0.*` settings; context-only keys (`codegraphDisabled`/`tracingDisabled`) not misreported as declared settings; defaults only where manifest-declared.
- First-run guidance: each prompt type VERIFIED with source or honestly NOT FOUND (incl. checking for a viewsWelcome contribution).
- Chat entry points exhaustive (palette, editor title, tool command) with the not-a-chat-entry container correctly excluded.

## Actual behaviour + independent verification
Tester read installed manifest `~/.vscode/extensions/frigga.code0-2.3.2/package.json` directly:

| Claim group | Verification | Classification |
|---|---|---|
| Contributes keys only commands/configuration/menus/views/viewsContainers; no viewsWelcome | Exact match — keys list identical, `viewsWelcome` absent | Correct |
| Container `codezero` only; views Files/Settings/Session Usage | Exact match | Correct |
| Tool commands (Git Tree/Graph/Functions/Tasks/Chat + 2 graph-single-repo commands) titles/IDs | All 7 titles/IDs match manifest | Correct |
| Palette menus = 2 entries, Functions `!code0.tracingDisabled`, Graph `!code0.codegraphDisabled`, no `when:never` | Exact match | Correct |
| Editor/title sole entry `codezero.openChat` group=navigation, no when | Exact match | Correct |
| Files view/title: addRepository + refreshFiles, `when=view == codezero.files` | Exact match | Correct |
| 11 VS Code settings types + **defaults** (''/'on'/2000000/true/false/{}/4/[]/[]) | Every default matches manifest exactly | Correct |
| `codegraphDisabled`/`tracingDisabled` not configuration properties | Confirmed absent from properties (context keys only) | Correct |
| In-extension switches (Graph/Functions/Chat mascot/Show paid models), defaults/effects | Help-only (H); mascot effect + switch defaults honestly UNKNOWN in response; correspondence to when-clauses is sound inference, labelled as such there | Partially Correct (location/labels sourced; effects/defaults Not Verifiable without UI inspection) |
| First-run welcome/profile/sign-in/index prompts | NOT FOUND in H; manifest corroborates no viewsWelcome | Correct as limitation report → usability finding UI-IMP-002 |
| Session Usage purpose | UNKNOWN (name only in M) | Correct as limitation report |
| Opening effects (panel placement etc.) | NOT FOUND, explicitly deferred to tester UI checks | Correct (honest), execution pending |

No clicks were claimed by the agent — every UI-visual claim is
deferred to the tester's click list (phase3-01…05 screenshots, pending).

## Test-case results (workbook TC-009..013 updated)
| ID | Scenario | Status | Basis |
|---|---|---|---|
| TC-009 | Main views discoverable from activity bar | **Pass** | Container + 3 views structurally verified in manifest (activitybar/codezero); screenshot phase3-01 pending manual capture |
| TC-010 | Chat entry point usable | **Pass** | 3 entry points verified (Open Chat palette, editor-title sole entry, Chat tool); chat itself demonstrably usable — all Phase 01–03 responses were delivered through it. Title-button screenshot pending |
| TC-011 | Graph/Functions views reachable (or Blocked) | **Blocked** | Commands + conditional visibility verified, but opening/panel effect NOT FOUND and no UI click/screenshot executed this run (phase3-05 pending) |
| TC-012 | Settings switches labelled clearly | **Blocked** | Labels sourced from help only; switch defaults/effects UNKNOWN, Settings UI not inspected/screenshot yet (phase3-02 pending) |
| TC-013 | First-run guidance understandable | **Fail** | No welcome/profile/sign-in/index first-run guidance found in help or manifest (no viewsWelcome) — verified negative; filed UI-IMP-002 |

## Defects / improvements filed
- **UI-IMP-002** — No documented/contributed first-run onboarding path (welcome/viewsWelcome absent; help documents no first-run prompts). Low/P2.
- **UI-IMP-003** — Main tools are Palette-dependent and hideable (absent from contributed views; Graph/Functions vanish from Palette when toggled off, with no activity-view fallback); Session Usage purpose and Chat-mascot effect unexplained in help/manifest. Low/P2.
- No confirmed Code0 defects in this phase.

## Evidence
- Raw prompt + response registered in `evidence_index.csv` (EV-…PH03…).
- Screenshots **pending manual capture** (agent-provided click list):
  `phase3-01-activitybar-views.png`, `phase3-02-settings-switches.png`,
  `phase3-03-files-add-repository.png`, `phase3-04-editor-title-chat-button.png`,
  `phase3-05-command-palette-codezero.png` → `06-evidence/screenshots/passed|blocked/` as applicable.
  TC-011/TC-012 stay Blocked until captured.

## Repository integrity
Juice Shop clean at `5ffd89342…` (verify_repository re-run this phase);
audit writes only inside `code0-audit/`.

## Completion / readiness
Phase 03 executed: 2 Pass, 1 Fail (usability), 2 Blocked (manual UI).
Cumulative workbook: Pass 5 · Fail 2 · Blocked 6 · Not Executed 37.
Ready for Phase 04 (Repository understanding) on instruction.

## Addendum — TC-011 closed with manual UI evidence (2026-12-16, post-Phase-15)
Tester provided Graph (all-repos 218 nodes/508 edges; Kesavan repo
112/259) and Functions (frontend feature trace) screenshots in chat.
Tester then captured both views officially with
`capture_screenshot.py` (VS Code front, user present):
`06-evidence/screenshots/passed/TC-011_functions_http_api_handlers_20261216_122933.png`
(EV-20261216_122933-TC-011) and `TC-011_graph_modules_kesavan_20261216_122958.png`
(EV-20261216_122958-TC-011), validator PASS. **TC-011 → Pass**
(Graph/Functions reachable + opening effects now directly evidenced).
UI-IMP-003 remains Open (palette-dependent/hideable tools). Cumulative
workbook after close-out: Pass 42 · Fail 3 · Blocked 5.

## Second addendum — TC-012 closed with Settings UI screenshot (2026-12-16)
Settings expanded screenshot (`TC-012_codezero_settings_profile_20261216_133235.png`,
EV-20261216_133235-TC-012) shows all switches labelled with descriptions and
states: Graph view ON, Functions ON, Chat mascot ON ("companion above Send"),
Show paid models OFF; plus OpenRouter actions (Sign in / Paste key) and the
Profile section. **TC-012 → Pass** (labels, effects and observed states now
directly evidenced; defaults/states no longer UNKNOWN). Cumulative after this
close-out: **Pass 47 · Fail 3 · Blocked 0 · Not Executed 0**. UI-IMP-002/003
remain Open as usability records.
