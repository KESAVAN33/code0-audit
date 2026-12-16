# Testing Rules (mandatory for every phase)

Derived from the assignment scope restrictions. These rules override
expediency: when a rule conflicts with finishing faster, the rule wins.

## Scope
- Test **Code0**, not OWASP Juice Shop. Juice Shop is only the fixture repository.
- Juice Shop's intentional vulnerabilities are **never** Code0 defects.
- Do not fix Code0 defects; do not modify Juice Shop source code.
- Do not modify Code0 extension source files or its internal storage.
- Do not access undocumented/private APIs or reverse-engineer endpoints.

## Integrity of results
- No fabricated test results, screenshots, logs, measurements or defects.
- No Pass without actual execution **through Code0** plus independent
  source verification. Standalone Codex/AI answers are not Code0 evidence.
- Screenshots must be real captures of observed behaviour, never
  generated/reconstructed images. Label terminal evidence as terminal.
- Preserve original evidence; redacted copies are separate, labelled files.

## Secrets
- Never record or commit passwords, tokens, API keys, cookies, or full
  environment-variable dumps. Redact in screenshots (separate copies).

## Classification
- Defects: Confirmed Defect / Suspected Defect / Usability Improvement /
  Feature Request / Environment Issue / External Provider Issue /
  Expected Behaviour — never blur these categories.
- AI claims: Correct / Partially Correct / Incorrect / Unsupported /
  Not Verifiable. Wording differences alone are not defects.

## Process
- One phase at a time; do not start the next phase without explicit
  instruction and a completed phase report for the current phase.
- Every phase: baseline verify → expected behaviour first → evidence
  before/during/after → raw response saved → source verification →
  status → defect repro attempt → tracker/coverage update → evidence
  validation → repo integrity → phase report → progress update.
- Environment facts are verified on this machine, never assumed from
  the brief (brief stated Windows/Codex; host is verified Linux and
  provider/model must be recorded per executed case from the Code0 UI).
