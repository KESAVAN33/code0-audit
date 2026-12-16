#!/usr/bin/env python3
"""Migrate villa photos from local frontend folders to Supabase Storage.

- Source of truth for order: DB mainImage (cover, order 1), then DB images
  order, then any remaining local files (natural sort).
- Optimized WebP sets are uploaded as-is; JPG-only villas (Hermes, Ram New,
  Rooftop) are converted with Pillow (full <=1920w q82, thumb <=800w q80).
- Object paths: villas/<villaId>/<stem>.webp and villas/<villaId>/thumb/<stem>.webp
- DB is updated per villa ONLY when every upload for that villa succeeds.
- Idempotent: uploads use x-upsert, re-running is safe.
- Usage: python3 migrate_villa_images.py [--dry-run]
Requires: backend .env (DATABASE_URL, SUPABASE_*), psql, Pillow, local backend/API or direct DB read via psql for villa list.
"""
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

DRY = "--dry-run" in sys.argv
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BACKEND_ENV = os.path.join(ROOT, "golang-backend", ".env")
FE = os.path.join(ROOT, "Luxor_Modif")

env = {}
for line in open(BACKEND_ENV):
    if "=" in line and not line.startswith("#"):
        k, v = line.strip().split("=", 1)
        env[k] = v
BASE = env["SUPABASE_URL"].rstrip("/")
KEY = env["SUPABASE_SERVICE_ROLE_KEY"]
BUCKET = env.get("SUPABASE_BUCKET", "villa-images")
DBURL = env["DATABASE_URL"]

# villa name (lowercase substring) -> local folder name under public/ and src/assets/villas/
FOLDER_MAP = {
    "opal": "opal",
    "east coast": "eastcoastvilla",
    "amrith": "AmrithPalace",
    "empire": "empireanandvillasamudra",
    "ram new": "ramnewwatervilla",
    "hermes": "hermesvilla",
    "rooftop": "rooftopvilla",
    "ram water": "ramwatervilla",
}


def natkey(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)]


def folder_for(name):
    n = name.lower()
    for k, v in FOLDER_MAP.items():
        if k in n:
            return v
    return None


def collect_sources(folder):
    """stem(lower) -> {'full': path, 'thumb': path|None, 'webp': bool}"""
    out = {}
    pub = os.path.join(FE, "public", folder)
    opt = os.path.join(pub, "optimized")
    src = os.path.join(FE, "src", "assets", "villas", folder)
    sopt = os.path.join(src, "optimized")
    # optimized webp (prefer src/assets copy, identical set exists in public)
    for base in (sopt, opt):
        if os.path.isdir(base):
            for f in sorted(os.listdir(base), key=natkey):
                if not f.lower().endswith(".webp"):
                    continue
                if "thumbnail" in f:
                    stem = f.replace("-thumbnail.webp", "").lower()
                    if stem in out:
                        out[stem]["thumb"] = os.path.join(base, f)
                else:
                    stem = f[:-5].lower()
                    out.setdefault(stem, {})["full"] = os.path.join(base, f)
                    out[stem]["webp"] = True
    # originals (jpg/png) as fallback / for jpg-only villas
    for base in (pub, src):
        if not os.path.isdir(base):
            continue
        for f in sorted(os.listdir(base), key=natkey):
            if f.lower().endswith((".jpg", ".jpeg", ".png")):
                stem = os.path.splitext(f)[0].lower()
                if stem not in out:
                    out[stem] = {"full": os.path.join(base, f), "webp": False}
    return out


def to_webp_bytes(path, max_w, quality):
    from PIL import Image
    im = Image.open(path).convert("RGB")
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=quality)
    return buf.getvalue()


def upload(path, data):
    quoted = urllib.parse.quote(path, safe="/")
    url = f"{BASE}/storage/v1/object/{BUCKET}/{quoted}"
    last = None
    for attempt in range(3):
        req = urllib.request.Request(url, method="POST", data=data)
        req.add_header("apikey", KEY)
        req.add_header("Authorization", f"Bearer {KEY}")
        req.add_header("Content-Type", "image/webp")
        req.add_header("x-upsert", "true")
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                if 200 <= r.status < 300:
                    return True
                last = f"HTTP {r.status}"
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code}: {e.read().decode()[:160]}"
            if e.code < 500:
                break
        except Exception as e:  # network hiccup -> retry
            last = str(e)
        time.sleep(1.5 * (attempt + 1))
    print(f"    !! upload failed {path}: {last}")
    return False


def public_url(path):
    return f"{BASE}/storage/v1/object/public/{BUCKET}/{urllib.parse.quote(path, safe='/')}"


def psql(sql):
    r = subprocess.run(["psql", DBURL, "-v", "ON_ERROR_STOP=1", "-At", "-c", sql],
                       capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise RuntimeError(f"psql failed: {r.stderr.strip()[:300]}")
    return r.stdout.strip()


def sql_escape(s):
    return s.replace("'", "''")


def main():
    rows = psql("SELECT id, name, coalesce(main_image,''), coalesce(images::text,'[]') FROM villas ORDER BY name;")
    villas = []
    for line in rows.splitlines():
        if not line.strip():
            continue
        vid, name, main_image, images_json = line.split("|", 3)
        villas.append({"id": vid, "name": name, "mainImage": main_image,
                       "images": json.loads(images_json or "[]")})
    print(f"Villas in DB: {len(villas)}  (dry-run={DRY})")

    backup = {v["name"]: {"id": v["id"], "mainImage": v["mainImage"], "images": v["images"]} for v in villas}
    backup_path = f"/tmp/opencode/villa-images-db-backup-{int(time.time())}.json"
    if not DRY:
        with open(backup_path, "w") as fh:
            json.dump(backup, fh, indent=2)
        print(f"DB backup written: {backup_path}")

    grand_fail = 0
    for v in villas:
        folder = folder_for(v["name"])
        print(f"\n== {v['name']} ({v['id']}) folder={folder} db_images={len(v['images'])} cover={v['mainImage']}")
        if not folder:
            print("    !! no folder mapping, skipped")
            grand_fail += 1
            continue
        sources = collect_sources(folder)
        # ordered stems: cover, db order, then remaining local files
        order = []
        for cand in [v["mainImage"]] + list(v["images"]):
            if cand:
                stem = os.path.splitext(os.path.basename(cand))[0].lower()
                if stem in sources and stem not in order:
                    order.append(stem)
        for stem in sorted(sources.keys(), key=natkey):
            if stem not in order:
                order.append(stem)
        print(f"    local stems: {len(sources)}, uploading in order: {len(order)} (first={order[0] if order else '-'})")
        if DRY:
            for s in order:
                print(f"      {s}: {'webp' if sources[s].get('webp') else 'jpg->webp'} thumb={'yes' if sources[s].get('thumb') else 'gen'}")
            continue

        urls, fails = [], 0
        for stem in order:
            info = sources[stem]
            stem_safe = re.sub(r"[^a-zA-Z0-9_-]", "-", stem)
            full_path = f"villas/{v['id']}/{stem_safe}.webp"
            thumb_path = f"villas/{v['id']}/thumb/{stem_safe}.webp"
            if info.get("webp"):
                full_bytes = open(info["full"], "rb").read()
                thumb_bytes = open(info["thumb"], "rb").read() if info.get("thumb") else to_webp_bytes(info["full"], 800, 80)
            else:
                full_bytes = to_webp_bytes(info["full"], 1920, 82)
                thumb_bytes = to_webp_bytes(info["full"], 800, 80)
            if not upload(full_path, full_bytes):
                fails += 1
            if not upload(thumb_path, thumb_bytes):
                fails += 1
            urls.append(public_url(full_path))
        print(f"    uploaded={len(order) - fails} objects(2x) failures={fails}")
        if fails:
            grand_fail += fails
            print("    !! DB NOT updated for this villa (fix and re-run; script is idempotent)")
            continue
        cover = urls[0] if urls else ""
        sql = ("UPDATE villas SET main_image='%s', images='%s'::jsonb, updated_at=NOW() "
               "WHERE id='%s';" % (sql_escape(cover), sql_escape(json.dumps(urls)), v["id"]))
        psql(sql)
        print(f"    DB updated: {len(urls)} images, cover={cover[:90]}...")

    print(f"\nDONE dry={DRY} failures={grand_fail}")
    return 1 if grand_fail else 0


if __name__ == "__main__":
    sys.exit(main())
