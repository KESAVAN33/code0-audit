#!/usr/bin/env python3
"""Dump the configured PostgreSQL database to db-backup/<timestamp>/:
- tables/<table>.json   (array of row objects, one file per table)
- schema.sql            (pg_dump --schema-only)
- meta.json             (tables, row counts, sequence values, source host)
Usage: python3 dump_db_json.py [output_root]   (defaults to <repo>/db-backup)
Reads DATABASE_URL from golang-backend/.env."""
import json
import os
import subprocess
import sys
import time
import urllib.parse

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENV_PATH = os.path.join(ROOT, "golang-backend", ".env")
env = {}
for line in open(ENV_PATH):
    if "=" in line and not line.startswith("#"):
        k, v = line.strip().split("=", 1)
        env[k] = v
DSN = env["DATABASE_URL"]
OUT_ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "db-backup")


def psql(sql, at=True):
    args = ["psql", DSN, "-w", "-v", "ON_ERROR_STOP=1"]
    if at:
        args += ["-At"]
    args += ["-c", sql]
    r = subprocess.run(args, capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise RuntimeError(f"psql failed for {sql[:80]}: {r.stderr.strip()[:300]}")
    return r.stdout


def pg_type(data_type, udt, char_len, prec, scale):
    if data_type == "character varying":
        return f"character varying({char_len})"
    if data_type == "character":
        return f"character({char_len})"
    if data_type == "numeric":
        return f"numeric({prec},{scale})"
    if data_type == "ARRAY":
        return udt  # e.g. _text
    return udt


def generate_schema():
    lines = ["-- generated from information_schema (pg_dump version fallback)", ""]
    # sequences
    for name in psql("SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema='public' ORDER BY 1;").splitlines():
        name = name.strip()
        if name:
            lines.append(f'CREATE SEQUENCE IF NOT EXISTS "{name}";')
    if lines[-1].startswith("CREATE SEQUENCE"):
        lines.append("")
    # tables + columns
    tables = [t for t in psql(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1;").splitlines() if t]
    for t in tables:
        cols = psql(
            "SELECT column_name, data_type, udt_name, coalesce(character_maximum_length::text,''), "
            "coalesce(numeric_precision::text,''), coalesce(numeric_scale::text,''), is_nullable, "
            "coalesce(column_default,'') FROM information_schema.columns "
            f"WHERE table_schema='public' AND table_name='{t}' ORDER BY ordinal_position;").splitlines()
        defs = []
        for c in cols:
            parts = c.split("|")
            if len(parts) < 8:
                continue
            cname, dtype, udt, clen, prec, scale, nullable, default = parts[:8]
            typ = pg_type(dtype, udt, clen, prec, scale)
            d = f'"{cname}" {typ}'
            if default:
                d += f" DEFAULT {default}"
            if nullable == "NO":
                d += " NOT NULL"
            defs.append("    " + d)
        lines.append(f'CREATE TABLE IF NOT EXISTS "{t}" (\n' + ",\n".join(defs) + "\n);")
    lines.append("")
    # primary keys
    pk_rows = psql(
        "SELECT tc.table_name, tc.constraint_name, string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position) "
        "FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu "
        "ON tc.constraint_name=kcu.constraint_name AND tc.table_schema=kcu.table_schema "
        "WHERE tc.constraint_type='PRIMARY KEY' AND tc.table_schema='public' GROUP BY 1,2 ORDER BY 1;").splitlines()
    pk_names = set()
    for r in pk_rows:
        parts = r.split("|")
        if len(parts) == 3:
            t, cname, cols = parts
            pk_names.add(cname)
            lines.append(f'ALTER TABLE ONLY "{t}" ADD CONSTRAINT "{cname}" PRIMARY KEY ({cols});')
    # unique / exclusion constraints (indexdef for these would duplicate)
    con_names = set()
    for r in psql(
            "SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint "
            "WHERE connamespace='public'::regnamespace AND contype IN ('u','x') ORDER BY 1,2;").splitlines():
        parts = r.split("|", 2)
        if len(parts) == 3:
            t, cname, cdef = parts
            con_names.add(cname)
            lines.append(f'ALTER TABLE ONLY {t} ADD CONSTRAINT "{cname}" {cdef};')
    # indexes (skip PK/unique-constraint backing indexes)
    skip = pk_names | con_names
    for r in psql(
            "SELECT indexname || '|' || indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename, indexname;").splitlines():
        parts = r.split("|", 1)
        if len(parts) == 2 and parts[0] not in skip:
            lines.append(parts[1] + ";")
    lines.append("")
    return "\n".join(lines)


def main():
    ts = time.strftime("%Y%m%d-%H%M%S")
    out = os.path.join(OUT_ROOT, ts)
    tables_dir = os.path.join(out, "tables")
    os.makedirs(tables_dir, exist_ok=True)

    tables = [t for t in psql(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1;").splitlines() if t]
    meta = {"created_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "tables": {}, "sequences": {}}
    try:
        meta["source_host"] = urllib.parse.urlparse(DSN).hostname
    except Exception:
        pass

    for t in tables:
        data = psql(f"SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)::text FROM (SELECT * FROM \"{t}\") x;")
        rows = json.loads(data) if data.strip() else []
        with open(os.path.join(tables_dir, f"{t}.json"), "w") as fh:
            json.dump(rows, fh, indent=1, default=str)
        meta["tables"][t] = len(rows)
        print(f"  {t}: {len(rows)} rows")

    for row in psql("SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema='public';").splitlines():
        name = row.strip()
        if not name:
            continue
        val = psql(f"SELECT last_value FROM \"{name}\";").strip()
        meta["sequences"][name] = val

    r = subprocess.run(["pg_dump", DSN, "--schema-only", "--no-owner", "--no-privileges"],
                       capture_output=True, text=True, timeout=120)
    if r.returncode == 0:
        schema_sql = r.stdout
    else:
        # Local pg_dump may be older than the remote server (e.g. v16 vs v17).
        # Generate equivalent DDL from information_schema instead.
        print(f"  pg_dump unavailable ({r.stderr.strip()[:120]}), generating schema from information_schema ...")
        schema_sql = generate_schema()
    with open(os.path.join(out, "schema.sql"), "w") as fh:
        fh.write(schema_sql)

    with open(os.path.join(out, "meta.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    print(f"Backup written to {out}")
    print(f"Sequences: {meta['sequences']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
