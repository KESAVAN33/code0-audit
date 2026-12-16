# Environment Report

Collected by `07-scripts/collect_environment.py` and independently
re-verified 2026-12-16T10:02:27+05:30 (Asia/Kolkata). Raw machine data:
`environment.json` (same folder). No secrets/tokens/env dumps collected.

| Item | Verified value |
|---|---|
| OS | Ubuntu 24.04.3 LTS (`/etc/os-release` PRETTY_NAME) — **assignment stated Windows; actual host is Linux, recorded as mismatch, not assumed** |
| Kernel / arch | Linux 6.8.0-142-generic #142-Ubuntu SMP PREEMPT_DYNAMIC x86_64 |
| CPU | 12th Gen Intel Core i5-12450H (12 CPUs) |
| RAM | 15 GiB total (`free -h`) |
| Screen | 1920×1080 (`xdpyinfo`) |
| VS Code | 1.150.0, commit c1c08d4bc39acf595a956a93846b9cd257d466af, x64 (`code --version`, snap) |
| Code0 extension | `frigga.code0@2.3.2` (`code --list-extensions --show-versions`) |
| Git | 2.43.0 |
| Python | 3.12.3 via `python3` (`python` command NOT FOUND on this host; audit venv uses python3) |
| Node.js / npm | v22.19.0 / 10.9.3 |
| AI provider (Code0 chat) | **Requires Manual Confirmation per test** — assignment stated Codex; this machine also has a Cursor-slot→OpenCode shim path (see `configuration.md`). Record the provider shown in Code0 UI for every executed case; OS tools cannot verify it. |
| AI model / reasoning effort | **Requires Manual Confirmation** (not OS-observable; do not guess). When observed via Code0/OpenCode session config, record the exact model id per test case in `test_cases.xlsx`. |
| Code0 authentication | Frigga sign-in completed and seen working on 2026-12-16 (Code0 log: authenticated; repo tools returned data), then credentials were cleared at tester request and re-login performed by tester. Account identity shown in UI still requires manual screenshot confirmation (Phase 01) — no identity is recorded here from internal storage. |

Timezone: Asia/Kolkata (IST, +0530). All timestamps in this audit use
local time with offset unless stated UTC.
