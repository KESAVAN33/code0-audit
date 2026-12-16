# Evidence Policy

Evidence is mandatory for this assessment and is graded (reproduction
steps & evidence = 15%). No evidence file, no claimed result.

## Per functional test (manual or automated)
Capture, in order:
1. `TC-###_01_initial_state.png` — state before execution
2. `TC-###_02_prompt_submitted.png` — prompt/action submitted to Code0
3. `TC-###_03_code0_response.png` — actual Code0 response/UI behaviour
4. `TC-###_04_source_verification.png` — independent source check (editor/terminal showing the file evidence used)
5. `TC-###_05_final_result.png` — final result or error state

Long Code0 responses are additionally saved **verbatim as text** in
`04-ai-evaluation/raw_responses/` — a screenshot clipping a long answer
is not a substitute for the raw response.

## Per confirmed defect
```text
BUG-###_01_initial_failure.png
BUG-###_02_reproduction.png
BUG-###_03_expected_behaviour.png
BUG-###_04_actual_behaviour.png
BUG-###_05_reproduction_recording.mp4   (where recording is feasible)
```

## Capture tool
`07-scripts/capture_screenshot.py` (venv: MSS, Pillow fallback):
phase/test/bug IDs, label, category, delay, monitor selection,
automatic timestamped unique filenames (never overwrites), SHA-256,
and automatic registration in `evidence_index.csv`. Failures exit
non-zero with a clear message — a failed capture is never reported as
success. Example:

```bash
.venv/bin/python 07-scripts/capture_screenshot.py --phase 08 --test-id TC-034 --label code0_response --category passed --delay 3
# → TC-034_code0_response_20261216_HHMMSS.png (label captures are prefixed by the tool's naming; see script)
```

## Index & validation
`evidence_index.csv` columns: Evidence_ID, Phase_ID, Test_Case_ID,
Bug_ID, Evidence_Type, Description, Relative_File_Path,
Capture_Timestamp, Execution_Method, Capture_Status, File_Size_Bytes,
SHA256, Verification_Status, Remarks.
`07-scripts/validate_evidence.py` checks: files exist, PNGs are valid,
SHA-256 matches, no duplicate Evidence IDs, Test_Case_ID references
are real workbook IDs (SETUP-### infrastructure IDs allowed), executed
Pass/Fail cases carry Evidence IDs, Blocked cases carry a reason, and
Confirmed Defects carry evidence IDs + screenshot paths. It reports
missing evidence — it never creates replacement evidence.

## Handling rules
- Screenshots show actual observed behaviour only; label terminal-only
  captures as terminal evidence.
- Preserve originals. If redaction is needed (secrets/profile data),
  keep the original out of the submission and add a clearly labelled
  redacted copy with its own index row.
- Never capture credentials/tokens/cookies in evidence.
- If capture is impossible (no display, UI unreachable), record the
  limitation in the test case + phase report and request manual capture.
- Evidence collection is complete only when the indexed file exists
  and validation passes.
