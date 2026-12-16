# Phase 01 Prompt — Product Setup & Exploration (paste in Code0 chat)

Use after: VS Code open on this juice-shop folder, Code0 signed in fresh,
provider = Codex. Save the raw reply to
`04-ai-evaluation/raw_responses/` and screenshots to `06-evidence/`.

```text
PHASE 1 — SETUP CHECK + REPOSITORY EXPLORATION (read-only test)

Context: I am testing the Code0 extension itself using this Juice Shop repo as the test environment. Do not edit/create/delete any file. Do not do security QA of Juice Shop.

PART A — Environment & setup verification
1. Confirm: which workspace/repository is open right now, is it indexed by Code0, and what is the index status (indexed commit hash, file/symbol counts if you can see them)? If you cannot see indexing status, write UNKNOWN.
2. Using read-only terminal commands if available (code --version; code --list-extensions --show-versions | grep -i frigga; uname -a ; cat /etc/os-release | head -2; node --version; git --version), report in a table: OS, VS Code version, Code0 extension version, Node, Git. If a command/tool is unavailable write UNKNOWN — do not guess versions.
3. Onboarding/auth checklist: list the exact steps a new user must do to install Code0 and sign in (from what you know of this setup), and state whether THIS session appears signed in, and how you can tell. List which screenshots I should capture as evidence (give exact filenames).

PART B — Repository exploration (high level, for cross-checking)
4. Give the top-level map only: each top-level folder/file + one-line purpose + exact path.
5. Entry points: backend entry chain and frontend entry chain, with file paths and the function that starts each (e.g. who calls start()/bootstrap).
6. Module relationship sketch: who imports/composes whom at the top level (e.g. what the server entry file wires together; which frontend services talk to which backend areas). Names + paths only, no deep flow traces.
7. Baseline check: this checkout should be upstream commit 9fdb1f8f09d13bf12b18219ace3d8f7c3d77222f plus one README title commit on top (5ffd89342). Run git log --oneline -3 and git remote -v (read-only) and report what you find. Flag any mismatch.

RULES:
- Every claim needs an exact file path or the command output it came from
- Unknown = "UNKNOWN" or "NOT FOUND" — never invent versions, counts, or statuses
- Keep it compact: tables and short bullets, no long essays
- End with: (1) my setup-readiness verdict (ready / not ready to start functional testing, with reasons), (2) top 5 risks or blockers for testing Code0 on this repo
```
