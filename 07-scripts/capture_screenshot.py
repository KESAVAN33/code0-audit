
#!/usr/bin/env python3
"""Real screenshot capture (MSS preferred, Pillow ImageGrab fallback on Windows). No overwrite; registers evidence."""
import argparse, csv, hashlib, pathlib, re, sys, time, datetime
COLS=["Evidence_ID","Phase_ID","Test_Case_ID","Bug_ID","Evidence_Type","Description","Relative_File_Path","Capture_Timestamp","Execution_Method","Capture_Status","File_Size_Bytes","SHA256","Verification_Status","Remarks"]
def sanitize(s): return re.sub(r"[^A-Za-z0-9_.-]+","_",s).strip("_") or "screenshot"
def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--phase",required=True); ap.add_argument("--test-id",default="SETUP-005"); ap.add_argument("--bug-id",default="")
    ap.add_argument("--label",required=True); ap.add_argument("--category",default="phase_00"); ap.add_argument("--delay",type=float,default=0); ap.add_argument("--monitor",type=int,default=1)
    ap.add_argument("--audit",default=str(pathlib.Path(__file__).resolve().parent.parent)); ap.add_argument("--description",default="")
    a=ap.parse_args(); audit=pathlib.Path(a.audit)
    if a.delay>0: time.sleep(a.delay)
    ts=datetime.datetime.now().strftime("%Y%m%d_%H%M%S"); label=sanitize(a.label); tid=sanitize(a.test_id)
    outdir=audit/"06-evidence"/"screenshots"/sanitize(a.category); outdir.mkdir(parents=True,exist_ok=True)
    base=f"{tid}_{label}_{ts}"; path=outdir/f"{base}.png"; n=2
    while path.exists(): path=outdir/f"{base}_{n}.png"; n+=1
    try:
        try:
            import mss
            with getattr(mss, "MSS", mss.mss)() as sct:
                if a.monitor<0 or a.monitor>=len(sct.monitors): raise SystemExit(f"ERROR: invalid monitor {a.monitor} (available 0..{len(sct.monitors)-1})")
                sct.shot(mon=a.monitor, output=str(path))
        except ImportError:
            from PIL import ImageGrab
            ImageGrab.grab(all_screens=(a.monitor>0)).save(str(path))
    except SystemExit: raise
    except Exception as e:
        print(f"ERROR: screenshot capture failed: {type(e).__name__}: {e}", file=sys.stderr); return 2
    if not path.exists() or path.stat().st_size==0:
        print("ERROR: screenshot file missing/empty after capture", file=sys.stderr); return 2
    data=path.read_bytes(); sha=hashlib.sha256(data).hexdigest(); rel=str(path.relative_to(audit))
    idx=audit/"06-evidence"/"evidence_index.csv"; new = not idx.exists()
    try:
        with idx.open("a",newline="") as f:
            wr=csv.writer(f)
            if new: wr.writerow(COLS)
            wr.writerow([f"EV-{ts}-{tid}", a.phase, a.test_id, a.bug_id, "screenshot", a.description or a.label, rel, datetime.datetime.now().astimezone().isoformat(), "capture_screenshot.py", "captured", len(data), sha, "unverified", "real capture; no overwrite"])
    except Exception as e:
        print(f"ERROR: evidence index write failed: {e} (screenshot kept at {path})", file=sys.stderr); return 3
    print(path); print(f"SHA256 {sha}"); return 0
if __name__=="__main__": sys.exit(main())
