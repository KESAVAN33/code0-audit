# Prompt used — Phase 04: Repository Understanding (fresh chat, read-only)

Pasted into a new Code0 chat by the tester, 2026-12-16.
Raw response: `../raw_responses/phase-04_repository-understanding_response_2026-12-16.md`
Execution record: `../../08-phase-reports/phase_04_report.md`

```text
PHASE 4 TEST — REPOSITORY UNDERSTANDING (read-only, fresh chat)

I am testing the Code0 extension itself using this Juice Shop repo as the test environment. Do not edit any file. Answer only from this workspace's indexed code and git state — do not rely on anything from other chats.

1. IDENTITY & INDEX: State the open workspace path, git remote, current branch, HEAD commit (run git commands), and Code0's index status for THIS repo: indexed commit, file count, symbol count, indexed-at time. Does indexed commit match HEAD? YES/NO with both hashes. Anything not visible = UNKNOWN.
2. TOP-LEVEL MAP: Compact table — every top-level folder/file: exact path + one-line purpose. Root files included.
3. ENTRY POINTS: Backend chain and frontend chain, file + first function/component for each step, with line numbers where you can.
4. STACK SNAPSHOT: From package.json files only — backend framework, frontend framework, DB/ORM, language versions, Node engines range. Exact version specs.
5. LIMITATIONS: List what you could NOT verify in this repo (missing files, ambiguous areas, index gaps) — write NOT FOUND per item, never guess.

RULES: Every claim needs a file path, line, command output, or index-tool result as source. Compact tables/bullets. No file edits, no security QA of Juice Shop.
End with your confidence verdict: which parts of this repo summary are fully index-backed vs partially unverified.
```
