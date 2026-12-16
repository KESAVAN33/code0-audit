# Repository Baseline — OWASP Juice Shop (test environment only)

Frozen reference for verifying every Code0 claim. Collected
2026-12-16T10:02:27+05:30 by `collect_environment.py`, independently
checked with git commands. Juice Shop source was **not** modified
during Phase 0.

| Item | Verified value |
|---|---|
| Local path | `/home/ramji/Desktop/frigg-testing/juice-shop` (moved 2026-12-16 from `~/Desktop/juice-shop`; same repo/commit, symlink replaced by the real folder) |
| Exists / complete clone | Yes — `package.json`, `server.ts`, `frontend/src` present; cloned with `git clone https://github.com/juice-shop/juice-shop.git` |
| Is Git repo | true |
| Branch | `main` |
| HEAD (submission copy) | `5ffd89342491e382e21826b0cf51be55cdeabaeb` — "first commit", 2026-12-16 09:37:38 +0530 (README title line only, 1 insertion) |
| Upstream parent commit | `9fdb1f8f09d13bf12b18219ace3d8f7c3d77222f` — "Truncate super long PR bodies to avoid crashes", Jannik Hollenbach, 2026-12-08 |
| Remote | `origin` → https://github.com/KESAVAN33/juice-shop-for-FRIGGA-CLOUD.git (fetch+push). Upstream `juice-shop/juice-shop` URL removed at tester instruction; recorded here for reference only. |
| Working-tree status at baseline | **Clean** — `(clean)` in `environment.json`. (Earlier Phase 0 run at 09:55 saw `?? audit-analysis/`; that pre-existing untracked audit folder was migrated into this `code0-audit` repo and removed from the Juice Shop tree on 2026-12-16, after which the tree is clean. See phase_00_report addendum.) |
| Tracked files (upstream baseline) | 1,500 |
| Working-tree size | ~357 MB |
| Package | `juice-shop` v20.5.0 (`package.json`), 53 production dependencies (incl. express, sequelize) |
| Scripts (package.json) | build, build:frontend, build:server, cypress:open, cypress:run, postinstall, lint, lint:config, lint:fix, package, package:ci, serve, serve:dev, start, test |

Integrity rule: `07-scripts/verify_repository.py` compares HEAD,
branch and status against `environment.json` at the start/end of
every phase and writes a timestamped report to `06-evidence/logs/`.
It never modifies the repository. Any diff is investigated and
recorded before testing proceeds.
