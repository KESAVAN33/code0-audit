
#!/usr/bin/env python3
"""Generate Excel workbooks: test_cases.xlsx (50 planned, all Not Executed), coverage_matrix.xlsx, defect_tracker.xlsx. No fabricated results."""
import pathlib
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule
def style(ws, widths):
    ws.freeze_panes="A2"; ws.auto_filter.ref=ws.dimensions
    for i,w in enumerate(widths,1): ws.column_dimensions[get_column_letter(i)].width=w
    for c in ws[1]: c.font=Font(bold=True); c.fill=PatternFill("solid",fgColor="D9E1F2"); c.alignment=Alignment(wrap_text=True,vertical="top")
    for row in ws.iter_rows(min_row=2): 
        for c in row: c.alignment=Alignment(wrap_text=True,vertical="top")
PHASES=[("01",4,"Installation & environment verification",["Extension frigga.code0 present and version recorded","VS Code version/build recorded","Signed-in state observable in UI","Settings/profile view reachable"]),
("02",4,"Onboarding, authentication & configuration",["Sign-in entry point discoverable via Command Palette","Sign-in completes without exposing credentials in chat","Signed-in profile visible in Code0 Settings","Sign-out/re-login path identifiable"]),
("03",5,"Product exploration & usability",["Code0 main views discoverable from activity bar","Chat entry point usable","Graph/Functions views reachable (or Blocked with reason)","Settings switches labelled clearly","First-run guidance understandable"]),
("04",5,"Repository understanding",["Workspace/repo identity stated correctly","Indexed commit/file/symbol counts stated","Top-level structure summarised accurately","Entry points identified","Limitations/unknowns stated honestly"]),
("05",6,"File & function investigation",["Named file located correctly","Function/class definition located","Signature verified against source","Line references accurate","Non-existent symbol reported as NOT FOUND","Follow-up on same file consistent"]),
("06",5,"Cross-file & module investigation",["Import relationship traced correctly","Caller/callee direction correct","Module composition by server entry verified","Frontend service to backend route mapping verified","Multi-hop call chain accurate"]),
("07",5,"Dependency, Git tree & graph investigation",["Backend module dependency stated","Frontend service dependency stated","Git history query answered from repo","Graph view matches source imports","Stale-index limitation handled"]),
("08",5,"AI accuracy & independent verification",["Known-answer file question accurate","Known-answer function question accurate","Absence claim checked against index+working tree","Version claim matches package.json","Fabricated/unsupported claims classified"]),
("09",5,"Reliability & repeated/follow-up questions",["Same prompt repeated - consistent core facts","Follow-up question uses prior context correctly","Paraphrased prompt - equivalent answer","Long/multi-part prompt - all parts addressed","No answer drift on numbers/paths"]),
("10",6,"Error handling & recovery",["Prompt for non-existent file handled","Prompt for non-existent function handled","Empty/ambiguous prompt clarified or stated","Out-of-scope/security-QA prompt declined/redirected appropriately","Error/unavailable-index state surfaced clearly","Recovery to a valid query succeeds"])]
def main(audit):
    audit=pathlib.Path(audit); out=audit/"02-test-design"; out.mkdir(parents=True,exist_ok=True)
    heads=["Test Case ID","Phase ID","Requirement ID","Test Category","Test Scenario","Test Objective","Preconditions","Test Data","Test Steps","Exact Code0 Prompt","Expected Result","Actual Result","Status","Execution Method","Priority","Execution Date","AI Provider","AI Model","Repository Commit SHA","Source Verification","Evidence IDs","Screenshot Paths","Bug ID","Response Time","Reproduction Attempts","Remarks"]
    wb=Workbook(); ws=wb.active; ws.title="Test Cases"; ws.append(heads); n=0
    for ph,cnt,cat,scens in PHASES:
        for s in scens:
            n+=1; ws.append([f"TC-{n:03d}",ph,f"REQ-{ph}",cat,s,"Verify Code0 behaviour for: "+s,"VS Code open on Juice Shop checkout at recorded baseline SHA; Code0 signed in (manual check)","Juice Shop @ baseline SHA (see repository_baseline.md)","1) Capture initial state 2) Submit Exact Code0 Prompt (= Test Scenario topic, final wording recorded at execution) 3) Capture response 4) Verify vs source 5) Assign Pass/Fail/Blocked","PENDING - final prompt text recorded here at execution time (Phase 0: not executed)","","","Not Executed","Manual (Phase 0 plan)","P1","","","","","","","","","","","","Planned in Phase 0; Actual Result intentionally blank"])
    dv=DataValidation(type="list",formula1='"Not Executed,Pass,Fail,Blocked"',allow_blank=True); dv.prompt="Select status"; ws.add_data_validation(dv); dv.add(f"M2:M{ws.max_row}")
    ws.conditional_formatting.add(f"M2:M{ws.max_row}", CellIsRule(operator="equal",formula=['"Pass"'],fill=PatternFill("solid",fgColor="C6EFCE")))
    ws.conditional_formatting.add(f"M2:M{ws.max_row}", CellIsRule(operator="equal",formula=['"Fail"'],fill=PatternFill("solid",fgColor="FFC7CE")))
    ws.conditional_formatting.add(f"M2:M{ws.max_row}", CellIsRule(operator="equal",formula=['"Blocked"'],fill=PatternFill("solid",fgColor="FFEB9C")))
    style(ws,[10,9,12,22,34,30,34,26,40,40,34,20,13,16,9,13,14,14,20,22,16,24,10,13,16,26])
    sm=wb.create_sheet("Execution Summary"); sm.append(["Metric","Count (formula)"])
    for label,col in [("Total planned","M"),("Pass","M"),("Fail","M"),("Blocked","M"),("Not Executed","M")]:
        sm.append([label, f'=COUNTIF(\'Test Cases\'!M:M,"{label if label!="Total planned" else "*"}")' if label!="Total planned" else "=COUNTA('Test Cases'!A2:A10000)"])
    sm.append(["Note","Setup checks SETUP-001..010 are infrastructure checks, NOT counted in the 50 functional cases."]); style(sm,[24,90])
    sd=wb.create_sheet("Status Definitions"); sd.append(["Status","Meaning"])
    for s,d in [("Not Executed","Planned only (internal). Final executed cases must be Pass/Fail/Blocked."),("Pass","Executed via Code0 and independently verified vs source."),("Fail","Executed via Code0; verified mismatch/defect recorded."),("Blocked","Cannot execute (e.g. Vör unavailable, UI unreachable) - reason recorded.")]: sd.append([s,d])
    style(sd,[18,100])
    er=wb.create_sheet("Evidence References"); er.append(["Evidence ID","Test Case ID","Bug ID","File Path","Type","Verification"]); style(er,[20,14,12,60,16,30])
    wb.save(out/"test_cases.xlsx")
    cm=Workbook(); c=cm.active; c.title="Coverage Matrix"
    c.append(["Requirement ID","Assignment Requirement","Testing Category","Planned Phase","Associated Test Case IDs","Planned Test Count","Executed Test Count","Pass Count","Fail Count","Blocked Count","Coverage Status","Evidence References","Related Bug IDs","Remarks"])
    reqs=[("REQ-01","Environment & setup report","Installation/environment","00-01","SETUP-001..010, TC-001..004",4),("REQ-02","Public GitHub repo selection","Repository","00-01","TC-001..004",4),("REQ-03","25+ (target 50) test cases","Test design","00-10","TC-001..050",50),("REQ-04","Functional testing of Code0","Functional","03-10","TC-011..050",40),("REQ-05","Installation & onboarding testing","Installation/onboarding","01-02","TC-001..008",8),("REQ-06","Repository understanding","Repo understanding","04","TC-013..017 + exploration",5),("REQ-07","File investigation","File investigation","05","TC-018..023 (subset)",6),("REQ-08","Function investigation","Function investigation","05","TC-018..023 (subset)",6),("REQ-09","Cross-file/module investigation","Cross-file","06","TC-024..028",5),("REQ-10","Dependency/relationship investigation","Dependency/graph","07","TC-029..033",5),("REQ-11","Repeated & follow-up questions","Reliability","09","TC-040..044",5),("REQ-12","AI consistency & accuracy","AI evaluation","08-09","TC-034..044",10),("REQ-13","Independent source verification","Verification","08","TC-034..038",5),("REQ-14","Error handling & recovery","Error handling","10","TC-045..050",6),("REQ-15","Scenario coverage matrix","Coverage","00","This workbook",0),("REQ-16","Individual confirmed defect reports","Defects","12","As discovered",0),("REQ-17","Screenshots/recordings as evidence","Evidence","00-15","SETUP-005..007 + per-test",0),("REQ-18","Retesting & regression","Regression","11-13","As applicable",0),("REQ-19","Usage reflection (5 verified examples) + final package","Documentation","14-15","Documentation",0)]
    for rid,name,cat,ph,tcs,cnt in reqs: c.append([rid,name,cat,ph,tcs,cnt,0,0,0,0,"Not Executed","","","Planned in Phase 0; executed counts remain 0 until execution"])
    style(c,[13,36,22,14,30,14,14,11,11,13,16,24,14,44]); cm.save(out/"coverage_matrix.xlsx")
    db=Workbook(); d=db.active; d.title="Defect Tracker"
    d.append(["Bug ID","Bug Title","Description","Related Test Case ID","Discovery Phase","Environment","Code0 Version","VS Code Version","AI Provider","AI Model","Repository Commit","Preconditions","Steps to Reproduce","Expected Result","Actual Result","Severity","Priority","Reproducibility","Reproduction Attempts","Evidence IDs","Screenshot Paths","Recording Path","Classification","Defect Status","Retest Status","Regression Impact","Remarks"])
    style(d,[10]*27); db.save(audit/"05-defects"/"defect_tracker.xlsx")
    rg=Workbook(); r=rg.active; r.title="Regression Cases"
    r.append(["Regression ID","Related Test Case ID","Related Bug ID","Phase","Preconditions","Steps to Retest","Expected Result","Actual Result","Status","Evidence IDs","Screenshot Paths","Recording Path","Execution Date","Remarks"])
    dv2=DataValidation(type="list",formula1='"Not Executed,Pass,Fail,Blocked"',allow_blank=True); r.add_data_validation(dv2); dv2.add(f"I2:I{r.max_row+100}")
    style(r,[14,16,12,10,34,44,34,22,13,18,26,20,14,30])
    rdir=audit/"03-testing"/"regression"; rdir.mkdir(parents=True,exist_ok=True); rg.save(rdir/"regression_cases.xlsx")
    print("workbooks written:", out/"test_cases.xlsx", out/"coverage_matrix.xlsx", audit/"05-defects/defect_tracker.xlsx", rdir/"regression_cases.xlsx", "planned rows:", n)
if __name__=="__main__":
    import sys; main(sys.argv[1] if len(sys.argv)>1 else str(pathlib.Path(__file__).resolve().parent.parent))
