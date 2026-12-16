#!/usr/bin/env python3
"""Generate final-submission PDFs from the audit markdown sources (reportlab).

Renders headings, paragraphs, bullets and table rows (as wrapped text) in a
readable A4 layout with a footer. Content is taken verbatim from the cited
.md files; the Executive Summary is composed here from final workbook/
tracker counts passed in by the caller (see phase_15_report.md).
"""
import pathlib
import xml.sax.saxutils as sax

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (BaseDocTemplate, Frame, PageTemplate,
                                Paragraph, Spacer, PageBreak)

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "09-final-submission"

H1 = ParagraphStyle("H1", fontName="Helvetica-Bold", fontSize=17, leading=21, spaceAfter=10)
H2 = ParagraphStyle("H2", fontName="Helvetica-Bold", fontSize=13, leading=16, spaceBefore=12, spaceAfter=6)
H3 = ParagraphStyle("H3", fontName="Helvetica-Bold", fontSize=11, leading=14, spaceBefore=10, spaceAfter=4)
BODY = ParagraphStyle("B", fontName="Helvetica", fontSize=10, leading=14, spaceAfter=6)
BUL = ParagraphStyle("B", parent=BODY, leftIndent=14, bulletIndent=4, spaceAfter=3)
CELL = ParagraphStyle("C", parent=BODY, fontSize=8.5, leading=11, leftIndent=6, spaceAfter=2)
MONO = ParagraphStyle("M", parent=BODY, fontName="Courier", fontSize=8.5, leading=11.5)


def footer(canv, doc):
    canv.saveState()
    canv.setFont("Helvetica", 8)
    canv.drawString(2 * cm, 1.1 * cm, "Code0 Audit - Frigga Careers Assessment (Juice Shop = test environment; Code0 = product under test)")
    canv.drawRightString(A4[0] - 2 * cm, 1.1 * cm, f"Page {canv.getPageNumber()}")
    canv.restoreState()


def md_to_story(md_text):
    story, para = [], []
    def flush():
        nonlocal para
        if para:
            story.append(Paragraph(sax.escape(" ".join(para)), BODY))
            para = []
    in_fence = False
    for raw in md_text.splitlines():
        line = raw.rstrip()
        if line.strip().startswith("```"):
            flush()
            in_fence = not in_fence
            continue
        if in_fence:
            if line.strip():
                story.append(Paragraph(sax.escape(line).replace("  ", "&nbsp;&nbsp;"), MONO))
            continue
        if not line.strip():
            flush()
            continue
        if line.startswith("# "):
            flush(); story.append(Paragraph(sax.escape(line[2:]), H1))
        elif line.startswith("## "):
            flush(); story.append(Paragraph(sax.escape(line[3:]), H2))
        elif line.startswith("### "):
            flush(); story.append(Paragraph(sax.escape(line[4:]), H3))
        elif line.startswith("|"):
            flush()
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if all(set(c) <= set("-: ") for c in cells if c):
                continue
            story.append(Paragraph(sax.escape(" | ".join(cells)), CELL))
        elif line.lstrip().startswith(("- ", "* ")):
            flush(); story.append(Paragraph(sax.escape(line.lstrip()[2:]), BUL, bulletText="•"))
        elif line.strip() in ("---", "***"):
            flush(); story.append(Spacer(1, 6))
        else:
            para.append(line.strip())
    flush()
    return story


def build_pdf(out_name, sections):
    """sections: list of (markdown_text, start_new_page)"""
    doc = BaseDocTemplate(str(OUT / out_name), pagesize=A4,
                          leftMargin=2 * cm, rightMargin=2 * cm,
                          topMargin=1.8 * cm, bottomMargin=1.8 * cm,
                          title=out_name.replace("_", " ").replace(".pdf", ""),
                          author="Code0 QA Audit (Frigga careers assessment)")
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="f")
    doc.addPageTemplates([PageTemplate(id="p", frames=[frame], onPage=footer)])
    story = []
    for i, (text, new_page) in enumerate(sections):
        if i and new_page:
            story.append(PageBreak())
        story.extend(md_to_story(text))
    doc.build(story)
    return OUT / out_name


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    env = (ROOT / "01-environment/environment_report.md").read_text() + "\n\n" + \
          (ROOT / "01-environment/repository_baseline.md").read_text()
    reg = (ROOT / "03-testing/regression/regression_report.md").read_text()
    refl = (ROOT / "04-ai-evaluation/usage_reflection.md").read_text()
    summary = """# Executive Summary — Code0 QA Assessment (Final)

## What was tested
The **Code0 VS Code extension (frigga.code0@2.3.2)** by Frigga, as the
product under test, using the public **OWASP Juice Shop** repository
only as the test environment. Juice Shop itself was not QA-assessed
and none of its intentional vulnerabilities are reported as Code0
defects. No Code0 or Juice Shop source was modified; defects are
reported, not fixed.

## Result (50 planned functional cases, all executed/recorded)
- **Pass: 42** · **Fail: 3** · **Blocked: 5** · Not Executed: 0
- Failures are verified Code0 findings, not environment failures:
  TC-008 (sign-in flow undocumented), TC-013 (no first-run guidance),
  TC-016 (BUG-001 cypress-location miss in the Phase 04 run).
- Blocked five (TC-003, TC-004, TC-006, TC-007, TC-012) await
  manual Code0-UI screenshots (profile/settings views); their
  underlying claims were verified by other evidence where noted and
  the limitation is disclosed, never marked Pass without evidence.
  (TC-011 Graph/Functions was closed 2026-12-16 with registered
  UI screenshots — see Evidence/.)

## Defects filed (05-defects/, defect_tracker.xlsx)
- **BUG-001 (Confirmed, Medium/P2, intermittent):** Phase 04 repository
  map missed test/cypress/e2e (30 specs) and falsely reported its
  location NOT FOUND. Correct in preliminary, Phase 07 and Phase 12
  runs (3/4 correct) — remains Open pending a vendor fix.
- **UI-IMP-001..004 (Usability Improvements, Low/P2):** sign-in flow
  undocumented; no first-run onboarding; palette-dependent/hideable
  tools + unexplained Session Usage; index scope/staleness opaque
  (365-file gap unexplained, no dirty-tree warning).

## Strengths evidenced
Line-accurate answers on targeted file/function/cross-file/dependency
reads at the pinned commit, exemplary grounding (DIRECT/INFERENCE/
NOT FOUND labelling, secret redaction), zero drift across 4 reliability
runs, correct absence checks, and an appropriate out-of-scope redirect
(Phase 10 part 2). Turn durations observed: 20 distinct turns, 11-89s,
median 34s.

## Environment & repository
Ubuntu 24.04.3 LTS · VS Code 1.150.0 · Code0 frigga.code0@2.3.2 ·
Juice Shop baseline 5ffd89342 (on upstream 9fdb1f8f0) at
https://github.com/KESAVAN33/juice-shop-for-FRIGGA-CLOUD ·
Audit repo https://github.com/KESAVAN33/code0-audit (branch per phase,
merged phase-wise). Full details: Environment_Report.pdf.

## How to verify this submission
1. Open Test_Cases.xlsx (all 50 cases with Expected/Actual/Status/Evidence).
2. Open Scenario_Coverage.xlsx (19 requirements, executed counts reconciled).
3. Read Defect_Reports/ (1 confirmed + 4 usability records).
4. Check Evidence/evidence_index.csv + SHA-256 hashes (validator PASS).
5. Frontend/backend were run only as environment setup
   (npm run serve; :4200/:3000) and are not claimed as test results.
"""
    outs = [
        build_pdf("Environment_Report.pdf", [(env, False)]),
        build_pdf("Regression_Report.pdf", [(reg, False)]),
        build_pdf("Code0_Usage_Reflection.pdf", [(refl, False)]),
        build_pdf("Executive_Summary.pdf", [(summary, False)]),
    ]
    for p in outs:
        print(p, p.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
