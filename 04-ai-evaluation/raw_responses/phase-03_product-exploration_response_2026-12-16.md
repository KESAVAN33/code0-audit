# Code0 Raw Response — Phase 03 product exploration & usability (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-03_product-exploration_prompt.md`
- Method note from response: Sources H = codezero_help results this phase · M = ~/.vscode/extensions/frigga.code0-2.3.2/package.json (frigga.code0@2.3.2, contributes.*). No VS Code UI clicks made by the agent this phase — click paths/screenshot names are for the tester to execute/verify; nothing UI-visual claimed as seen. No files edited, no sign-in/out. Response time shown: 48s.
- Status: Raw response. Independent verification in `../../08-phase-reports/phase_03_report.md`.

---

PHASE 3 TEST — Product exploration & usability (read-only)

## 1. ACTIVITY BAR & VIEWS

| Container / view | ID | Exact navigation path | Source | Notes |
|---|---|---|---|---|
| Activity-bar container CodeZero | codezero | VS Code Activity Bar → CodeZero icon | M (viewsContainers.activitybar, only container); H ("Open the CodeZero view in the activity bar") | — |
| Files view | codezero.files | Activity Bar → CodeZero → Files | M (views); H | Repo list; each repo shows state beside its name (e.g. Indexing) (H); "Add a repository…" at bottom of list (H); + button in Files title bar on hover (H; M view/title code0.addRepository, when=view == codezero.files) |
| Settings view | codezero.settings | Activity Bar → CodeZero → Settings → expand | M (views); H | In-extension settings/profile (§3) |
| Session Usage view | codezero.sessionUsage | Activity Bar → CodeZero → Session Usage | M (views) only | Purpose UNKNOWN / NOT FOUND in H this phase |

Complete contributed-view list (M re-verified): containers = 1 (activitybar/codezero); views = 3 (Files, Settings, Session Usage). Git Tree / Graph / Functions / Tasks / Chat are not in this views list (M) — see §2.

## 2. MAIN VIEWS — Git Tree, Graph, Functions, Tasks, Chat

| Tool | Exact Command Palette name | Command ID | Source | Conditional visibility / effect |
|---|---|---|---|---|
| Git Tree | CodeZero: Git Tree | codezero.tool.graph | H + M | No Palette when entry in M; H: "commit history" |
| Graph | CodeZero: Graph | codezero.tool.codegraph | H + M | Palette when=!code0.codegraphDisabled (M); H: can be hidden in Settings → Views; H: "the organisation's code graph" |
| Graph (single repo) | CodeZero: Show Repository in Graph | code0.openRepoGraph | H + M | H: "opens one repository" |
| Graph (related) | CodeZero: Open Repository Graph | code0.openGraph | M | No Palette when entry in M |
| Functions | CodeZero: Functions | codezero.tool.tracing | H + M | Palette when=!code0.tracingDisabled (M); H: can be hidden in Settings → Views; H: "trace a function across the code" |
| Tasks | CodeZero: Tasks | codezero.tool.tasks | H + M | No Palette when entry in M; H: "plans and their tasks" |
| Chat (tool) | CodeZero: Chat | codezero.tool.chat | M | No Palette when entry in M — see §5 for Open Chat |

M Palette-menu evidence (complete): menus.commandPalette has exactly 2 entries (Functions, Graph above); no when: never entries.
Opening effect beyond Palette availability (panel placement etc.): NOT FOUND in H/M extracts — requires UI check.

## 3. SETTINGS SWITCHES — in-extension vs VS Code Settings

### 3a. In-extension Settings (CodeZero view → Settings → expand; H + M view id codezero.settings)

| Switch (help wording) | Location | What it controls | Source | Default |
|---|---|---|---|---|
| Graph view | Settings → Views | Shows/hides Graph (CodeZero: Graph; Palette when=!code0.codegraphDisabled) | H ("Graph and Functions can be hidden in Settings → Views") + M | UNKNOWN |
| Functions | Settings → Views | Shows/hides Functions (CodeZero: Functions; Palette when=!code0.tracingDisabled) | H + M | UNKNOWN |
| Chat mascot | Settings → Views ("Functions and Chat mascot switches") | Exact effect beyond the label "Chat mascot": NOT FOUND | H only | UNKNOWN |
| Show paid models | Settings → OpenRouter section | Lists paid OpenRouter models; VS Code setting of same name is boolean, default false (M, §3b) — whether in-extension control = same underlying setting: NOT FOUND | H (in-extension listing) + M (VS Code declaration) | false for the code0.* setting (M) |

Not switches (H, OpenRouter section of in-extension Settings): connect / paste / disconnect an OpenRouter key — actions, verified as Palette commands in Phase 2 (M).
Disambiguation: code0.codegraphDisabled / code0.tracingDisabled appear only as when-clause context keys (M menus); they are not among the 11 declared configuration properties (§3b) — evidence these two toggles live in-extension, not in VS Code Settings declarations.

### 3b. VS Code Settings (code0.*, separate surface)

Path: VS Code Settings → search code0 (H). Declarations: M contributes.configuration, 11 properties, name = type/default (M re-verified this phase; controls per Phase 2):
code0.accountsUrl (string, '') · code0.backendUrl (string, '') · code0.identityUrl (string, '') · code0.autoUpdate (string, 'on') · code0.agent.helperTokenBudget (number, 2000000) · code0.agents.diarySweep (boolean, true) · code0.openrouter.showPaidModels (boolean, false) · code0.providerPaths (object, {}) · code0.repoScanDepth (number, 4) · code0.repoScanExclude (array, []) · code0.repoScanRoots (array, [])

## 4. FIRST-RUN GUIDANCE

| Step / prompt | Status | Source |
|---|---|---|
| Welcome screen / welcome view on first open | NOT FOUND | H returned no welcome guidance; M contributes keys are only commands, configuration, menus, views, viewsContainers (no viewsWelcome) |
| Profile prompt on first open | NOT FOUND | H documents Profile only as a Settings section ("your name and details"); no first-run prompt documented |
| Sign-in prompt on first open | NOT FOUND | H/M this phase document the sign-in command only (Phase 2 §4) |
| Indexing prompt (auto-prompt to index a repo) | NOT FOUND | H documents index state display, not a prompt (next row) |
| Add-a-repository guidance (not labelled first-run) | VERIFIED | H: CodeZero view → Files → "Add a repository…" (bottom) / + in Files title bar on hover (M: view/title, when=view == codezero.files) / Palette Code Zero: Add a Repository to Your Team's Graph |
| Index-state visibility | VERIFIED | H: state beside repo name in Files (e.g. Indexing); Palette Code Zero: Show Indexing Status for details; CodeZero: Refresh Files redraws list (M: view/title codezero.refreshFiles, when=view == codezero.files) |

## 5. CHAT ENTRY POINTS

| # | Entry point | Exact path / name | Source |
|---|---|---|---|
| 1 | Command Palette | Command Palette → CodeZero: Open Chat (ID codezero.openChat) | H + M |
| 2 | Editor title-bar button | Open any file in an editor → click the CodeZero chat button in the editor's title bar (M: sole editor/title menu entry, codezero.openChat, group=navigation, no when) | H + M |
| 3 | Tool command (Palette) | Command Palette → CodeZero: Chat (ID codezero.tool.chat) | M |
| 4 | Activity-bar CodeZero container | Not a verified chat entry: contributed views there are only Files / Settings / Session Usage (M) | M |
| 5 | After opening (positioning, not opening) | Chat header's two layout buttons: beside your file, or across the whole editor | H |

You-click checks (paths + screenshot filenames — not claimed as clicked by the agent):

| Click path for tester | Screenshot filename | Verifies |
|---|---|---|
| Activity Bar → CodeZero icon | phase3-01-activitybar-views.png | Container + Files/Settings/Session Usage (§1) |
| CodeZero view → Settings → expand → Views/OpenRouter | phase3-02-settings-switches.png | Switches present + labels (§3a) |
| CodeZero → Files → bottom "Add a repository…" and hover + | phase3-03-files-add-repository.png | Add-repo entry points (§1/§4) |
| Open a file → editor title bar | phase3-04-editor-title-chat-button.png | Chat title-bar button (§5.2) |
| Command Palette → type CodeZero: | phase3-05-command-palette-codezero.png | Palette names/conditional visibility (§2) |

## Verdict

Discoverability (first-time user): PARTIAL — chat has two signposted entries (title-bar button + Palette, H/M), Files/add-repository has three (H/M), and main tools have clear Palette names (H/M); but no first-run welcome/prompt guidance was found (§4), main tools are Palette-dependent rather than contributed activity views (M §1–§2), and Session Usage is unexplained (M name only).

Top 3 usability gaps (evidenced):

1. No documented first-run path: welcome/profile/sign-in/index prompts all NOT FOUND; manifest has no viewsWelcome (§4) — a new user lands on Files/Settings/Session Usage with no evidenced onboarding sequence.
2. Palette-dependent, hideable main tools: Git Tree/Graph/Functions/Tasks/Chat are absent from contributed views (M: only 3 views), and Graph/Functions vanish from the Palette when hidden via Settings → Views (when=!code0.*Disabled, M+H) — easy to mistake for missing features.
3. Unexplained settings areas: Session Usage purpose UNKNOWN (M name only); Chat mascot switch effect NOT FOUND beyond its label (H); Graph/Functions/Chat-mascot switch defaults UNKNOWN (not in H/M extracts) — while the 11 VS Code code0.* settings are fully declared with defaults (M §3b).

48s
