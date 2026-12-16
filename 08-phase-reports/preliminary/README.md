# Audit Analysis — Code0 Testing (Frigga Careers Task)

Testing the **Code0 VS Code extension** (product under test) using the
public OWASP Juice Shop repository as the test environment only.
We are **not** performing QA on Juice Shop itself.

- Test target (upstream): https://github.com/juice-shop/juice-shop
- This submission repo: https://github.com/KESAVAN33/juice-shop-for-FRIGGA-CLOUD
  (local clone first pushed 2026-12-16, top commit `5ffd89342`; audit
  files in this `audit-analysis/` folder are not yet committed/pushed
  at time of writing)
- Code0 on VS Code Marketplace: https://marketplace.visualstudio.com/items?itemName=frigga.code0

## How Code0 is used
Code0 is exercised inside VS Code opened on this Juice Shop clone
(indexing/graph, chat questions, follow-ups). Every Code0 answer is
**independently verified against the actual source code** before being
recorded as Pass/Fail. Audit documents and git history are produced
outside Code0; Code0 responses are saved raw under
`04-ai-evaluation/raw_responses/`.

## Layout
| Folder | Purpose |
|---|---|
| `01-environment/` | Environment, installation, configuration, repository baseline |
| `02-test-design/` | Test strategy, 25+ test cases (xlsx), coverage matrix, expected results |
| `03-testing/` | Manual execution records, automation notes, regression |
| `04-ai-evaluation/` | Prompts, raw Code0 responses, source verification, accuracy/consistency/performance analysis, usage reflection |
| `05-defects/` | Confirmed / unconfirmed / usability improvements / feature requests + tracker |
| `06-evidence/` | Screenshots, recordings, logs, traces, evidence index |
| `07-scripts/` | Helper scripts |
| `08-phase-reports/` | One report per phase |
| `09-final-submission/` | Final submission pack (PDF/xlsx exports) |

Branch strategy: one branch per phase (`phase/01-environment`, …),
pushed and merged to `main` after each phase. Real commit dates only.

Start with `TEST_PLAN.md` and `TEST_PROGRESS.md`.
