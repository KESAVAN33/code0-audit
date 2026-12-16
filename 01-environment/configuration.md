# Configuration

## Code0 in VS Code
- Extension: `frigga.code0@2.3.2` (publisher frigga), installed from
  Marketplace/VSIX, activated on startup (`onStartupFinished`).
- Sign-in: Frigga account (free tier). Completed 2026-12-16, then
  credentials (`frigga.accessToken`, `frigga.refreshToken`,
  `frigga.lastAccount` in VS Code SecretStorage) were removed at
  tester request. **Re-login required before further Code0 testing** —
  record fresh sign-in evidence in Phase 01.
- VS Code user setting on this machine:
  `"code0.providerPaths": { "cursor": "/home/ramji/.local/bin/code0-opencode-shim" }`
  (see Provider note below; unrelated to the primary Codex path).

## Chat providers available on this machine
| Provider | CLI | Version | Status |
|---|---|---|---|
| Codex (primary under test) | `codex` | codex-cli 0.155.1 | Present; used for the repository report in `04-ai-evaluation/raw_responses/` |
| Claude Code | `claude` | 2.1.319 | Present, not the primary test provider this audit |
| Cursor slot → OpenCode (experimental) | cursor-agent not installed; slot points to a local ACP shim wrapping `opencode-cli acp` (OpenCode v2.4.5) | — | Experimental, verified working for a greeting turn on 2026-12-16; shim rewrites Code0 mode value agent→build and emulates Cursor one-shot naming calls. Recorded here for transparency; regression phase must re-check Codex path unaffected. |
| OpenRouter | — | — | Not connected (not needed while Codex works) |

## Test-environment configuration
- Juice Shop: not installed/run for this audit (repository exploration
  only). Baseline = upstream commit `9fdb1f8f0…` (see
  repository_baseline.md). No `.env` created; upstream config loaded
  from `config/*.yml` if ever run.
- Git (submission repo): `origin` = KESAVAN33/juice-shop-for-FRIGGA-CLOUD,
  branch `main`. Audit phase branches to be created from `main`.
