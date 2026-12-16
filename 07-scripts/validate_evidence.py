#!/usr/bin/env python3
"""Validate evidence_index.csv and cross-references. Never fabricates evidence.

Checks: registered files exist; screenshots are valid PNGs; SHA-256 matches;
duplicate Evidence IDs; Test_Case_ID references exist in test_cases.xlsx
(SETUP-### infrastructure IDs also accepted); executed (Pass/Fail) cases have
Evidence IDs; Blocked cases have a recorded reason; Confirmed Defects in
defect_tracker.xlsx have evidence IDs + screenshot paths.
"""
import argparse, csv, hashlib, pathlib, re, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audit", default=str(pathlib.Path(__file__).resolve().parent.parent))
    a = ap.parse_args()
    audit = pathlib.Path(a.audit)
    idx = audit / "06-evidence" / "evidence_index.csv"
    errors = []
    if not idx.exists():
        print("FAIL: evidence_index.csv missing")
        return 1
    with idx.open(newline="") as f:
        rows = list(csv.DictReader(f))

    # Load workbook references (read-only)
    tc_ids, tc_status = set(), {}
    tc_path = audit / "02-test-design" / "test_cases.xlsx"
    try:
        from openpyxl import load_workbook
        wb = load_workbook(tc_path, read_only=True, data_only=True)
        ws = wb["Test Cases"]
        for r in range(2, ws.max_row + 1):
            tid = ws.cell(row=r, column=1).value
            if tid:
                tc_ids.add(str(tid))
                tc_status[str(tid)] = {
                    "status": ws.cell(row=r, column=13).value or "",
                    "evidence": ws.cell(row=r, column=21).value or "",
                    "remarks": ws.cell(row=r, column=26).value or "",
                }
        wb.close()
    except Exception as e:
        errors.append(f"test_cases.xlsx unreadable: {type(e).__name__}: {e}")

    seen = set()
    for r in rows:
        eid = r.get("Evidence_ID", "")
        if eid in seen:
            errors.append(f"duplicate Evidence_ID {eid}")
        seen.add(eid)
        p = audit / r.get("Relative_File_Path", "")
        if not p.exists():
            errors.append(f"{eid}: missing file {r.get('Relative_File_Path')}")
            continue
        data = p.read_bytes()
        if r.get("Evidence_Type") == "screenshot" and not data.startswith(b"\x89PNG\r\n\x1a\n"):
            errors.append(f"{eid}: not a valid PNG")
        if r.get("SHA256") and hashlib.sha256(data).hexdigest() != r["SHA256"]:
            errors.append(f"{eid}: SHA256 mismatch")
        if not r.get("Test_Case_ID") and not r.get("Phase_ID"):
            errors.append(f"{eid}: no Test_Case_ID/Phase_ID link")
        if r.get("Capture_Status") in ("completed", "captured") and not r.get("SHA256"):
            errors.append(f"{eid}: captured but no SHA256")
        tref = (r.get("Test_Case_ID") or "").strip()
        if tref and tref not in tc_ids and not re.fullmatch(r"SETUP-\d{3}", tref):
            errors.append(f"{eid}: invalid Test_Case_ID reference {tref!r}")

    # Completed functional cases must carry evidence; Blocked must carry a reason.
    for tid, info in tc_status.items():
        if info["status"] in ("Pass", "Fail") and not str(info["evidence"]).strip():
            errors.append(f"{tid}: status {info['status']} but no Evidence IDs recorded")
        if info["status"] == "Blocked" and not str(info["remarks"]).strip():
            errors.append(f"{tid}: Blocked but no reason recorded in Remarks")

    # Confirmed defects must have reproduction evidence recorded.
    dt_path = audit / "05-defects" / "defect_tracker.xlsx"
    try:
        from openpyxl import load_workbook
        wb = load_workbook(dt_path, read_only=True, data_only=True)
        ws = wb["Defect Tracker"]
        for r in range(2, ws.max_row + 1):
            bug = ws.cell(row=r, column=1).value
            if not bug:
                continue
            classification = str(ws.cell(row=r, column=23).value or "")
            if classification == "Confirmed Defect":
                if not str(ws.cell(row=r, column=20).value or "").strip():
                    errors.append(f"{bug}: Confirmed Defect without Evidence IDs")
                if not str(ws.cell(row=r, column=22).value or "").strip():
                    errors.append(f"{bug}: Confirmed Defect without Screenshot Paths")
        wb.close()
    except Exception as e:
        errors.append(f"defect_tracker.xlsx unreadable: {type(e).__name__}: {e}")

    print(f"rows={len(rows)} errors={len(errors)}")
    for e in errors:
        print("ERROR:", e)
    print("PASS" if not errors else "FAIL")
    return 0 if not errors else 1

if __name__ == "__main__":
    sys.exit(main())
