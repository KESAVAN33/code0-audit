#!/usr/bin/env python3
"""Import a db-backup/<timestamp>/ dump (from dump_db_json.py) into a target
PostgreSQL database: applies schema.sql, then COPYs each tables/<t>.json.
Usage: python3 import_db_json.py <backup_dir> <target_dsn>
Example target: postgresql://ramji@127.0.0.1:5433/luxor_local
Target DB must already exist (createdb) and be empty."""
import csv
import io
import json
import os
import subprocess
import sys


def run_psql(dsn, args, inp=None):
    r = subprocess.run(["psql", dsn, "-w", "-v", "ON_ERROR_STOP=1"] + args,
                       input=inp, capture_output=True, timeout=300)
    if r.returncode != 0:
        raise RuntimeError(f"psql failed: {r.stderr.decode()[:500]}")
    return r.stdout.decode()


def cell(v):
    if v is None:
        return ""  # COPY CSV: unquoted empty field = NULL
    if isinstance(v, bool):
        return "t" if v else "f"
    if isinstance(v, (dict, list)):
        return json.dumps(v)
    # psql stdin COPY cannot carry embedded newlines in quoted fields; the
    # JSON backup retains exact values, this flattening is import-only.
    return str(v).replace("\r", " ").replace("\n", " ")


def main():
    if len(sys.argv) != 3:
        print("usage: import_db_json.py <backup_dir> <target_dsn>")
        return 2
    backup, dsn = sys.argv[1], sys.argv[2]
    meta = json.load(open(os.path.join(backup, "meta.json")))

    print("Resetting public schema (target must be a disposable/test database) ...")
    run_psql(dsn, ["-c", "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"])
    print("Applying schema.sql ...")
    with open(os.path.join(backup, "schema.sql"), "rb") as fh:
        run_psql(dsn, ["-f", "-"], inp=fh.read())

    tables = sorted(meta["tables"].keys())
    for t in tables:
        cols_raw = run_psql(dsn, ["-At", "-c",
                                  f"SELECT string_agg(column_name, ',' ORDER BY ordinal_position) "
                                  f"FROM information_schema.columns WHERE table_schema='public' AND table_name='{t}';"]).strip()
        cols = cols_raw.split(",") if cols_raw else []
        rows = json.load(open(os.path.join(backup, "tables", f"{t}.json")))
        buf = io.StringIO()
        w = csv.writer(buf, lineterminator="\n")
        w.writerow(cols)
        for row in rows:
            w.writerow([cell(row.get(c)) for c in cols])
        # Feed SQL + CSV data + terminator through stdin (psql -c cannot COPY FROM STDIN).
        script = (f"SET session_replication_role=replica;\n"
                  f"COPY \"{t}\" ({','.join(cols)}) FROM STDIN WITH CSV HEADER;\n"
                  + buf.getvalue() + "\\.\n")
        run_psql(dsn, [], inp=script.encode())
        print(f"  {t}: imported {len(rows)} rows")

    for name, val in (meta.get("sequences") or {}).items():
        if val and str(val).isdigit():
            run_psql(dsn, ["-c", f"SELECT setval('{name}', {int(val)});"])
            print(f"  sequence {name} -> {val}")

    print("Verifying counts ...")
    ok = True
    for t in tables:
        got = run_psql(dsn, ["-At", "-c", f"SELECT count(*) FROM \"{t}\";"]).strip()
        want = meta["tables"][t]
        status = "OK" if int(got) == want else "MISMATCH"
        if status != "OK":
            ok = False
        print(f"  {t}: want {want} got {got} {status}")
    print("IMPORT OK" if ok else "IMPORT COMPLETE WITH MISMATCHES")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
