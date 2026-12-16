
#!/usr/bin/env python3
"""Read-only repo integrity check vs environment.json baseline. Writes timestamped report; never modifies repo."""
import argparse, json, pathlib, subprocess, datetime, sys
def run(repo,*args):
    r=subprocess.run(["git","-C",str(repo),*args],capture_output=True,text=True,timeout=20); return (r.stdout or "").strip()
def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--repo",default="/home/ramji/Desktop/frigg-testing/juice-shop"); ap.add_argument("--audit",default=str(pathlib.Path(__file__).resolve().parent.parent)); a=ap.parse_args()
    audit=pathlib.Path(a.audit); base={}
    bj=audit/"01-environment/environment.json"
    if bj.exists():
        try: base=json.loads(bj.read_text()).get("repository",{})
        except Exception: pass
    cur={"head":run(a.repo,"rev-parse","HEAD"),"branch":run(a.repo,"branch","--show-current"),"status_short":run(a.repo,"status","--short") or "(clean)"}
    diffs=[]
    if base.get("head") and base["head"]!=cur["head"]: diffs.append(f"HEAD baseline={base['head']} current={cur['head']}")
    if base.get("branch") and base["branch"]!=cur["branch"]: diffs.append(f"branch baseline={base['branch']} current={cur['branch']}")
    if base.get("status_short") and base["status_short"]!=cur["status_short"]: diffs.append(f"status baseline={base['status_short']!r} current={cur['status_short']!r}")
    ts=datetime.datetime.now().strftime("%Y%m%d_%H%M%S"); out=audit/"06-evidence"/"logs"/f"repository_verification_{ts}.md"; out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(f"# Repository Verification {ts}\n\n- Repo: {a.repo}\n- HEAD: {cur['head']}\n- Branch: {cur['branch']}\n- Status:\n```\n{cur['status_short']}\n```\n- Differences vs baseline: {diffs if diffs else 'none'}\n")
    print(out); print("DIFFS:",diffs if diffs else "none"); return 0
if __name__=="__main__": sys.exit(main())
