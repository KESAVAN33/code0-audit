# Installation Report

| Step | Action | Result | Evidence |
|---|---|---|---|
| 1 | Install VS Code | Done — 1.150.0 (snap `code`) | `code --version` output in environment_report.md |
| 2 | Install Code0 extension (`frigga.code0`) | Done — `@2.3.2` listed by `code --list-extensions --show-versions` | Screenshot pending → `06-evidence/screenshots/installation/` |
| 3 | Clone test repo | Done — `git clone https://github.com/juice-shop/juice-shop.git` into `~/Desktop/juice-shop` | Terminal output in tester session; baseline in repository_baseline.md |
| 4 | Open repo in VS Code | Done — juice-shop folder open, CodeZero chat opened on startup | Tester screenshot 2026-12-16 09:18 (chat reply) |
| 5 | Code0 onboarding / sign-in (Frigga) | Done, then cleared at tester request | Code0 log: `auth: session renewed`, `auth: authenticated`, `identity: signed in; organisation tier free` (2026-12-16). Credentials later removed; **re-login evidence pending** → `06-evidence/screenshots/onboarding/` |
| 6 | Connect provider Codex | Done — chat switched to Codex, then Cursor-slot experiment; primary provider remains Codex | See configuration.md |
| 7 | Index repository in Code0 | Done per Code0 report claim (index commit `5ffd893…`) — **to be verified** in Phase 01/03 checks | Raw report §3 |

Pending Phase 01 evidence (tester action):
- Screenshot: Extensions panel showing Code0 installed/version
- Screenshot: Code0 sign-in screen after credential clear + fresh login
- Screenshot/record: Code0 indexing status for juice-shop
