# UI-IMP-003 — Main tools are Palette-dependent and hideable; Session Usage purpose undocumented

| Field | Value |
|---|---|
| Bug ID | UI-IMP-003 |
| Title | Git Tree/Graph/Functions/Tasks/Chat have no contributed activity views and Graph/Functions disappear from Palette when toggled off; Session Usage purpose UNKNOWN |
| Classification | Usability Improvement |
| Related Test Case ID | TC-011, TC-012 |
| Discovery Phase | Phase 03 |
| Environment | Ubuntu 24.04.3 / VS Code 1.150.0 / Code0 2.3.2 |
| AI Provider / Model | Cursor (OpenCode shim) / Default (opencode-go/muse-ember-1.1-free) |
| Repository Commit | 5ffd89342491e382e21826b0cf51be55cdeabaeb (fixture only) |
| Severity | Low (tools remain reachable via palette when enabled; risk is users mistaking hidden tools for missing features) |
| Priority | P2 |
| Reproducibility | Always (structural, manifest-confirmed) |
| Reproduction Attempts | 1 formal (Phase 03, manifest read by tester) |
| Evidence IDs | EV-20261216-PH03RAW |
| Screenshot Paths | Pending manual: phase3-05-command-palette-codezero.png, phase3-02-settings-switches.png |
| Recording Path | — |
| Defect Status | Open (improvement) |
| Retest Status | Not retested |
| Regression Impact | None identified |

## Description
The CodeZero activity container contributes only Files, Settings and
Session Usage views. The headline tools — Git Tree (`codezero.tool.graph`),
Graph (`codezero.tool.codegraph`), Functions (`codezero.tool.tracing`),
Tasks (`codezero.tool.tasks`), Chat (`codezero.tool.chat`) — are
Palette commands only, and Graph/Functions carry palette `when`
clauses (`!code0.codegraphDisabled` / `!code0.tracingDisabled`) tied to
in-extension Settings → Views switches, so a user who toggles them off
sees them vanish from the palette with no activity-view fallback.
Separately, the `codezero.sessionUsage` view's purpose is not
documented in help (name only in manifest), and the Chat-mascot
switch's effect is NOT FOUND beyond its label.

## Steps to Reproduce
1. Read installed manifest contributes: views = Files/Settings/Session Usage only; tool commands exist without contributed views.
2. Read menus.commandPalette: exactly 2 entries, both conditional on the Disabled context keys.
3. Ask Code0 help for Session Usage purpose / Chat mascot effect / switch defaults: UNKNOWN / NOT FOUND (Phase 03 raw response §1/§3a).

## Expected Result
Main tools discoverable as persistent views (or clearly signposted palette entries that cannot silently vanish), and every contributed view/switch documented with purpose, effect and default.

## Actual Result
Tools reachable by name in the palette (verified) but structurally palette-dependent and hideable; Session Usage purpose and mascot effect undocumented. Raw: `04-ai-evaluation/raw_responses/phase-03_product-exploration_response_2026-12-16.md` §1–§3, §5.

## Evidence
Raw response above (SHA-registered); tester manifest read recorded in `08-phase-reports/phase_03_report.md`. UI screenshots pending (above).

## Notes
Usability improvement, not a confirmed defect — opening effects of
the tools themselves are TC-011/TC-012 (Blocked pending manual UI
execution). Retest in Phase 13 only if Code0 restructures views/help.
