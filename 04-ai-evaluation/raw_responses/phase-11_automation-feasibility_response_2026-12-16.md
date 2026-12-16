# Code0 Raw Response — Phase 11 automation feasibility assessment (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-11_automation-feasibility_prompt.md`
- Response time shown: 37s. Tester screenshot of the response (§2 table bottom, §3 blockers, §4 recommendations, bottom line) provided in chat; exact image file not accessible on disk — see phase report.
- Status: Raw response. Independent verification in `../../08-phase-reports/phase_11_report.md`.

---

PHASE 11 — Automation feasibility assessment (read-only, no web search used)

Sources used: codezero_help queries this turn, extension package.json grep, extension readme.md grep/read (~/.vscode/extensions/frigga.code0-2.3.2/…), and this session's own MCP tool outputs where labelled as such.

## 1. Electron / webview programmatic driving

| Method | Documented support? | Evidence |
|---|---|---|
| Playwright (Electron) | NOT FOUND | Help query on automation returned only modes/settings passages; manifest grep for playwright\|electron\|cdp\|selenium\|webdriver\|"bin"\|mcp in package.json: no matches; readme grep for electron\|playwright\|selenium\|webdriver\|CDP\|MCP\|automation\|automate\|keychain: only keychain hits (readme.md:19, 197), no driver/harness passage |
| CDP (remote debugging) | NOT FOUND | Same greps/help as above — no CDP passage |
| Selenium / WebDriver | NOT FOUND | Same greps/help as above |
| OS-level UI automation hooks documented by CodeZero | NOT FOUND | Help documents manual UI paths only, e.g. mode button in chat header, Files list state (help snippets this turn); no automation interface named |
| Extension test harness in package | NOT FOUND (top level) | Extension dir listing (ls): dist, LICENSE.txt, media, package.json, readme.md only |

## 2. Public API (REST / CLI / MCP) per capability

| Capability | Documented public API? | Evidence |
|---|---|---|
| Chat ask | NOT FOUND (public REST/CLI/MCP) | Only UI entry documented: CodeZero: Open Chat (help + manifest, earlier phases). Related documented behaviour: CodeZero drives already-installed agent CLIs (claude, codex, copilot, cursor-agent) if installed/signed in (readme.md:21-28), turns run locally with each CLI's own credentials (readme.md:30) — that documents the external CLIs, not a CodeZero chat API |
| Index status | NOT FOUND (public) | UI: Code Zero: Show Indexing Status + Files-list state (help this turn). Session-only: this chat's MCP tools (list_repositories, get_repo_overview(view=index)) returned status/counts in earlier phases — availability in this session is evidenced, public/stable documentation NOT FOUND in help/manifest/readme searched |
| Graph query | NOT FOUND (public) | UI: CodeZero: Graph, CodeZero: Git Tree (help this turn). Session-only: get_graph MCP tool returned file-level graph data in Phase 7 — same session-only caveat |
| Blame / history | NOT FOUND (public; blame API absent) | UI: CodeZero: Toggle Inline Blame (help this turn). Session-only: get_recent_changes MCP tool returned 3 commits for models/product.ts this turn (source:"this machine's checkout (includes uncommitted changes)") — commit history, not per-line blame; no blame tool exists in this session's catalog |
| Extension CLI entry (bin) | NOT FOUND | Manifest grep for "bin": no matches |
| Backend REST endpoints | NOT FOUND | Only evidence: setting description "CodeZero backend, which serves plans, tasks and the repository index" (code0.backendUrl, manifest config extracted Phase 2) — no endpoint paths documented in help/manifest/readme searched; none invented |

## 3. Auth limits / interactive blockers

| Blocker | Source |
|---|---|
| Frigga session and OpenRouter key are stored in the system keychain; disconnecting OpenRouter forgets the key locally | readme.md:197; OpenRouter key in keychain also :19. How automation obtains/rotates these: NOT FOUND |
| CodeZero's own sign-in flow steps (browser? email code? organisation?) | NOT FOUND in help (Phase 2/10 evidence: only the CodeZero: Sign In command is documented) |
| OpenRouter free-model sign-in is interactive: sign in at openrouter.ai in the browser, then click Authorize (or paste a key instead) | Help snippet this turn (verbatim flow + CodeZero: Connect OpenRouter / Paste an OpenRouter Key commands) |
| External agent CLIs must be installed and signed in themselves; if one shows "sign-in required", run its own login (claude, codex login, copilot login, cursor-agent login); "CodeZero never holds these credentials" | readme.md:21, 262 |
| Per-change human approval by design: Auto = "each edit asks you", Planned = plan approval, Normal = "you confirm each change" | Help snippet this turn (modes) |

## 4. Recommendation per tool

| Tool | Verdict | Single biggest limitation (evidence basis) |
|---|---|---|
| Playwright–Electron | Partial (INFERENCE) | No documented Electron/webview driver or test harness (NOT FOUND in §1) — automation would rely on unsupported internals (inference) |
| Selenium-browser | Not Applicable (INFERENCE) | No standalone browser entry point/URL for the CodeZero UI is documented (NOT FOUND in §1–2); the UI lives in the VS Code workbench (inference) |
| Desktop UI automation via OS tools | Partial (INFERENCE) | Manual paths are documented (Palette commands, chat-header controls — help), but per-edit human confirmations + interactive sign-ins (§3, direct evidence) block unattended runs |
| Manual testing | Feasible (direct) | All help/readme guidance is manual UI interaction; biggest limitation is repeatability/scalability (INFERENCE) |

Bottom line: the only evidenced programmatic surfaces are this session's agent MCP tools (index/graph/history reads) — everything else documented is interactive UI plus pre-signed external agent CLIs; a public automation API was NOT FOUND in the help/manifest/readme evidence available here.

37s
