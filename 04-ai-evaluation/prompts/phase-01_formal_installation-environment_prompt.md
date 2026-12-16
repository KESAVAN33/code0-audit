# Prompt used — Phase 01 formal: Installation, Environment & Workspace Check

Pasted into Code0 chat (VS Code open on Juice Shop, fresh sign-in) by the tester, 2026-12-16.
Raw response: `../raw_responses/phase-01_formal_setup-check_response_2026-12-16.md`
Execution record: `../../08-phase-reports/phase_01_report.md`

```text
PHASE 1 TEST — INSTALLATION, ENVIRONMENT & WORKSPACE CHECK (read-only)

I am testing the Code0 extension itself using this Juice Shop repo as the test environment. Do not edit/create/delete any file. Do not do security QA of Juice Shop.

PART A — Environment (run read-only terminal commands if available, report verbatim output)
Run: code --version ; code --list-extensions --show-versions | grep -i frigga ; node --version ; npm --version ; git --version ; python3 --version ; uname -a ; head -2 /etc/os-release
Report table: Item | Exact value | Command used. If a command/tool is unavailable write UNKNOWN — never guess versions.

PART B — Workspace & index status
1. Run: pwd ; git rev-parse --show-toplevel ; git branch --show-current ; git rev-parse HEAD ; git log --oneline -3 ; git remote -v ; git status --short
   Report each output exactly. Note especially: full workspace path, branch, HEAD commit, remote URL, and whether the working tree is clean or dirty (list any changed/untracked files).
2. Code0 index: state whether THIS workspace repo is indexed/ready, the indexed commit hash, file count and symbol count if visible, and indexed-at time. If any item is not visible to you write UNKNOWN.
3. Does the indexed commit match local HEAD? Answer YES or NO with both hashes.

PART C — Onboarding / sign-in state
1. List the exact steps a new user follows to install Code0 and sign in (include the Command Palette command names for sign-in/sign-out if you know them). If a step is not known write NOT FOUND — do not invent a flow.
2. State whether this Code0 session appears signed in, and your evidence (e.g. repo tools returning data, any auth error). Do NOT print any name/email/token if you cannot verify it — write UNKNOWN for identity if not directly shown.
3. List the evidence screenshots I should capture for this phase, with exact filenames.

RULES:
- Every claim needs a command output, file path, or Code0 tool result as source
- Unknown = UNKNOWN or NOT FOUND, never guess
- Compact tables/bullets only, no long essay
- End with: setup-readiness verdict (READY / NOT READY + reasons) and top 3 risks for testing Code0 in this workspace
```
