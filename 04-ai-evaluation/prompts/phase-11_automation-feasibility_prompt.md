# Prompt used — Phase 11: Automation Feasibility (read-only)

Pasted into Code0 chat by the tester, 2026-12-16 (same chat).
Raw response: `../raw_responses/phase-11_automation-feasibility_response_2026-12-16.md`
Execution record: `../../03-testing/automation/automation_report.md` (§ Phase 11 execution) + `../../08-phase-reports/phase_11_report.md`

```text
PHASE 11 TEST — AUTOMATION FEASIBILITY (read-only, do not edit/run anything, do not sign in/out)

I am testing Code0 itself. I need an honest feasibility assessment for automating Code0 testing — do not invent capabilities.

1. ELECTRON/WEBVIEW: From help/manifest/docs available to you, is there any documented way to drive the VS Code Electron app or Code0's webview programmatically (e.g. Playwright Electron, CDP, UI automation)? For each claimed method give the exact source/doc evidence, or NOT FOUND.
2. PUBLIC API: Is there any documented public API (REST/CLI/MCP) for invoking Code0 chat/index/graph without the VS Code UI? Name endpoints/commands only if documented with source, else NOT FOUND per capability (chat ask, index status, graph query, blame/history).
3. AUTH LIMITS: What about automation requires a signed-in interactive session (sign-in flow, keychain tokens) per documentation? List blockers with sources or NOT FOUND.
4. RECOMMENDATION: Per tool (Playwright-Electron, Selenium-browser, desktop UI automation via OS tools, manual), state Feasible / Partial / Not Applicable + the single biggest limitation, strictly from evidence above — label anything beyond evidence as INFERENCE.

Rules: No web search claims without stating so; no invented endpoints. Unknown = UNKNOWN/NOT FOUND.
```

Verification note (tester, recorded separately): `scripts` exists in
the manifest but is build/test-only (no user-facing CLI `bin` entry);
setting descriptions live under `markdownDescription`.
