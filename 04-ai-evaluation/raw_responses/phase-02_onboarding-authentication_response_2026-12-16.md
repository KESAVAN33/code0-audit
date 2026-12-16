# Code0 Raw Response — Phase 02 onboarding/authentication/configuration (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-02_onboarding-authentication_prompt.md`
- Method note from response: re-verified this session (duplicate prompt): H = codezero_help · M = ~/.vscode/extensions/frigga.code0-2.3.2/package.json (frigga.code0@2.3.2). No sign-in/out run, no files edited, no personal data read/printed. Response time shown: 17s.
- Status: Raw response. Independent verification in `../../08-phase-reports/phase_02_report.md`.

---

PHASE 2 TEST — Onboarding, authentication & configuration (read-only)

## 1. COMMANDS — verified Code0 Command Palette commands (22)

| # | Exact Command Palette name | Command ID | Source |
|---|---|---|---|
| 1 | CodeZero: Sign In | code0.signIn | H + M |
| 2 | CodeZero: Sign Out | code0.signOut | H + M |
| 3 | CodeZero: Check for Updates | code0.checkForUpdates | H + M |
| 4 | CodeZero: Open Chat | codezero.openChat | H + M |
| 5 | CodeZero: Open Repository Graph | code0.openGraph | M |
| 6 | CodeZero: Show Repository in Graph | code0.openRepoGraph | M |
| 7 | CodeZero: Graph * | codezero.tool.codegraph | M |
| 8 | CodeZero: Git Tree | codezero.tool.graph | M |
| 9 | CodeZero: Chat | codezero.tool.chat | M |
| 10 | CodeZero: Functions * | codezero.tool.tracing | M |
| 11 | CodeZero: Tasks | codezero.tool.tasks | M |
| 12 | CodeZero: Toggle Inline Blame | code0.toggleInlineBlame | M |
| 13 | CodeZero: Refresh Files | codezero.refreshFiles | M |
| 14 | CodeZero: Connect OpenRouter | code0.openrouter.connect | M |
| 15 | CodeZero: Paste an OpenRouter Key | code0.openrouter.pasteKey | M |
| 16 | CodeZero: Disconnect OpenRouter | code0.openrouter.disconnect | M |
| 17 | CodeZero: OpenRouter Status | code0.openrouter.status | M |
| 18 | Code Zero: Add a Repository to Your Team's Graph | code0.addRepository | M |
| 19 | Code Zero: Share This Window's Repositories with Your Team | code0.shareRepositories | M |
| 20 | Code Zero: Remove a Repository | code0.removeRepository | M |
| 21 | Code Zero: Re-index a Repository | code0.reindexRepository | M |
| 22 | Code Zero: Show Indexing Status | code0.indexStatus | M |

Counts (M, re-verified): contributes.commands = 22; menus.commandPalette = 2 entries, neither when: never.
* Conditional Palette visibility (M): CodeZero: Functions = !code0.tracingDisabled; CodeZero: Graph = !code0.codegraphDisabled.
Exact-title split (M): CodeZero: (no space, rows 1–17, 22) vs Code Zero: (space, rows 18–21).
Chat alternative (H): editor title-bar CodeZero chat button, or CodeZero: Open Chat above; chat header layout buttons place it beside the file or across the editor (H).

## 2. SETTINGS / PROFILE

| Item | Navigation path | Fields shown | Values (this test) |
|---|---|---|---|
| CodeZero view | Activity bar → CodeZero view (M: container codezero; views Files, Settings, Session Usage) | — | — |
| In-extension Settings | CodeZero view → expand Settings (H; M view codezero.settings) | Views switches (Graph view; Functions and Chat mascot switches); OpenRouter: connect/paste/disconnect key, Show paid models (H) | REDACTED/UNKNOWN — not inspected |
| Profile / account | Settings (above) → Profile section (H: "Profile: your name and details") | Only "name and details" stated (H); exact field list e.g. email/organisation NOT FOUND in H or M | REDACTED / UNKNOWN |
| Advanced settings | VS Code Settings → search code0 (H) | §3 settings (M) | — |

## 3. CONFIGURATION — verified code0.* settings (11, manifest contributes.configuration)

| Setting | Type | What it controls (manifest description) |
|---|---|---|
| code0.accountsUrl | string | Sign-in page URL; empty = hosted default; custom = local/self-hosted without rebuilding |
| code0.backendUrl | string | Backend URL (plans, tasks, repository index); empty = hosted default |
| code0.identityUrl | string | Frigga identity API URL (token exchange, entitlement check); empty = hosted default |
| code0.autoUpdate | string | Behaviour when a newer CodeZero exists; optional updates only (required floor still installed) |
| code0.agent.helperTokenBudget | number | Max tokens one user message may use across chat + helpers when agent starts helpers; helpers stop/no more start when exhausted |
| code0.agents.diarySweep | boolean | When agent noted nothing, ask chat provider once for ≤3 things worth remembering, save to agent diary |
| code0.openrouter.showPaidModels | boolean | Also list paid OpenRouter models (with price) in picker; off by default = free models only |
| code0.providerPaths | object | Path of each provider CLI when CodeZero cannot find it itself (login shell/PATH/usual dirs first) |
| code0.repoScanDepth | number | Levels below each search root to look for git checkouts (default 4) |
| code0.repoScanExclude | array | Names to skip in repo scan; entry with / = absolute path, else directory name anywhere |
| code0.repoScanRoots | array | Extra absolute (~-expanded) roots searched for git checkouts, on top of home + open folders |

## 4. SIGN-IN FLOW SAFETY (documentation/help only)

| Step | Status | Source |
|---|---|---|
| Run CodeZero: Sign In (Command Palette) | VERIFIED | H + M |
| Sign-in page URL exists, configurable via code0.accountsUrl (empty = hosted default) | VERIFIED (description only) | M |
| Browser opens automatically | NOT FOUND | H/M extracts |
| Email / one-time code entry | NOT FOUND | H/M extracts |
| Organisation / tenant choice | NOT FOUND | H/M extracts |
| Completion/confirmation state after sign-in | NOT FOUND | H/M extracts |

## 5. RE-LOGIN PATH (hypothetical, after sign-out)

| Step | Path | Status |
|---|---|---|
| 1 | Command Palette → CodeZero: Sign In | VERIFIED — H + M |
| 2 | Complete the sign-in command's own flow | NOT FOUND — browser/email-code/org steps absent from H/M (§4) |
| 3 | Verify: activity-bar CodeZero view → expand Settings → Profile | Location VERIFIED — H + M; values REDACTED/UNKNOWN |
| — | Sign-out (reference only, not run): Command Palette → CodeZero: Sign Out | VERIFIED — H + M |

## Verdict

Onboarding completeness: PARTIAL / INCOMPLETE — commands (22), Settings/Profile location, and advanced settings (11) are verifiable via H+M, but the step-by-step sign-in/re-login flow is NOT FOUND in available help/documentation.

Top 3 onboarding/usability gaps (evidenced):

1. Opaque sign-in flow: only the command name + code0.accountsUrl description are verified; browser opening, email code, and organisation choice are all NOT FOUND (§4–§5).
2. Profile fields unspecified: help states only "your name and details" (§2); exact account fields NOT FOUND, values UNKNOWN — account/tenant cannot be confirmed from docs.
3. Discoverability: help never enumerates the 11 code0.* settings (§3, manifest-only) and §1 contains 4 graph-flavoured + 2 chat-flavoured commands, 2 of them conditionally Palette-hidden — evidenced new-user confusion risk.

17s
