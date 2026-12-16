#!/usr/bin/env python3
"""Admin regression suite — run against the LOCAL backend (port 9000) with
the 500+ seed dataset. Uses TEST_OTP_CODE from backend/.env if set (local
testing only; unset TEST_OTP_CODE in production). Mutations use disposable
test entities. Exit code 0 = all pass (skips allowed with notes)."""
import datetime
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request

BASE = "http://localhost:9000"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PASS = FAIL = SKIP = 0
FAILURES = []


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"  PASS {name} {detail}")
    else:
        FAIL += 1
        FAILURES.append(name)
        print(f"  FAIL {name} {detail}")


def skip(name, why):
    global SKIP
    SKIP += 1
    print(f"  SKIP {name} ({why})")


def req(method, path, body=None, token=None, headers=None):
    r = urllib.request.Request(BASE + path, method=method,
                               data=json.dumps(body).encode() if body is not None else None)
    r.add_header("Content-Type", "application/json")
    if token:
        r.add_header("Authorization", f"Bearer {token}")
    for k, v in (headers or {}).items():
        r.add_header(k, v)
    t = time.time()
    try:
        with urllib.request.urlopen(r, timeout=40) as resp:
            return resp.status, resp.read(), (time.time() - t) * 1000
    except urllib.error.HTTPError as e:
        return e.code, e.read(), (time.time() - t) * 1000


def env_val(key):
    for line in open(os.path.join(ROOT, "golang-backend", ".env")):
        if line.startswith(key + "="):
            return line.strip().split("=", 1)[1]
    return ""


def main():
    print("== health / authz ==")
    s, b, _ = req("GET", "/api/health")
    check("health 200", s == 200, b.decode()[:60])
    s, b, _ = req("GET", "/api/admin/bookings")
    check("no-token admin = 401", s == 401, f"got {s}")

    test_otp = env_val("TEST_OTP_CODE")
    if not test_otp:
        skip("admin login", "TEST_OTP_CODE not set (production mode)")
        print(f"\n{PASS} passed, {FAIL} failed, {SKIP} skipped")
        return 1 if FAIL else 0
    print("  WARN TEST_OTP_CODE is enabled — local testing only, remove before production")

    req("POST", "/api/auth/send-otp", {"email": "luxorholidayhomestays@gmail.com"})
    s, d, _ = req("POST", "/api/auth/verify-otp", {"email": "luxorholidayhomestays@gmail.com", "otp": "000000"})
    check("wrong OTP rejected", s == 401, f"got {s}")
    s, d, _ = req("POST", "/api/auth/verify-otp", {"email": "luxorholidayhomestays@gmail.com", "otp": test_otp})
    atok = json.loads(d).get("token", "") if s == 200 else ""
    check("admin TEST OTP login", s == 200 and bool(atok), f"got {s}")
    if not atok:
        print(f"\n{PASS} passed, {FAIL} failed, {SKIP} skipped")
        return 1

    req("POST", "/api/auth/send-otp", {"email": "testuser@example.com"})
    s, d, _ = req("POST", "/api/auth/verify-otp", {"email": "testuser@example.com", "otp": test_otp})
    utok = json.loads(d).get("token", "") if s == 200 else ""
    s, _, _ = req("GET", "/api/admin/bookings", token=utok)
    check("normal user -> admin 403", s == 403, f"got {s}")

    print("== pagination (500+ records) ==")
    s, d, ms = req("GET", "/api/admin/bookings?page=1&pageSize=50", token=atok)
    j = json.loads(d)
    check("bookings total >= 500", j.get("pagination", {}).get("total", 0) >= 500, f"total={j.get('pagination', {}).get('total')} {ms:.0f}ms")
    first = j["bookings"][0]["id"]
    s, d2, _ = req("GET", "/api/admin/bookings?page=2&pageSize=50", token=atok)
    check("bookings page2 distinct", json.loads(d2)["bookings"][0]["id"] != first)
    s, d, _ = req("GET", "/api/admin/users?phoneOnly=true&page=1&pageSize=100", token=atok)
    j = json.loads(d)
    check("phoneOnly filter", j["pagination"]["total"] > 0 and all(u.get("phoneNumber") for u in j["users"]),
          f"total={j['pagination']['total']}")
    s, d, ms = req("GET", "/api/admin/blocked-dates?page=1&pageSize=50", token=atok)
    check("blocked payload lean (<100KB/50)", len(d) < 100 * 1024, f"{len(d)//1024}KB {ms:.0f}ms")

    print("== validation ==")
    s, d, _ = req("POST", "/api/admin/villas", {"name": "Bad", "price": -5}, token=atok)
    check("villa negative price 400", s == 400, f"got {s}")
    s, d, _ = req("POST", "/api/admin/users", {"name": "Dup", "email": "luxorholidayhomestays@gmail.com", "password": "x"}, token=atok)
    check("duplicate user email 409", s == 409, f"got {s}")
    s, d, _ = req("POST", "/api/admin/users", {"name": "B", "email": "nope", "password": "x"}, token=atok)
    check("bad email 400", s == 400, f"got {s}")
    s, d, _ = req("POST", "/api/admin/blocked-dates", {"villaId": "da039ec1-66e6-4a44-938f-34f787bbd9e9", "startDate": "2030-01-05", "endDate": "2030-01-05"}, token=atok)
    check("blocked end<=start 400", s == 400, f"got {s}: {d[:100]}")

    print("== is_active gate ==")
    email = f"inactive-reg-{int(time.time())}@test.local"
    s, d, _ = req("POST", "/api/admin/users", {"name": "Inactive Reg", "email": email, "password": "TestPass123", "isActive": False}, token=atok)
    uid = (json.loads(d).get("user") or {}).get("id") if s == 201 else None
    check("create inactive user honored (isActive=false)", s == 201 and uid and json.loads(d)["user"].get("isActive") is False, f"got {s}")
    if uid:
        req("POST", "/api/auth/send-otp", {"email": email})
        s, d, _ = req("POST", "/api/auth/verify-otp", {"email": email, "otp": test_otp})
        check("inactive OTP login blocked 403", s == 403, f"got {s}")
        req("PUT", f"/api/admin/users/{uid}", {"isActive": True}, token=atok)
        s, d, _ = req("POST", "/api/auth/verify-otp", {"email": email, "otp": test_otp})
        check("reactivated OTP login works", s == 200, f"got {s}")
        req("DELETE", f"/api/admin/users/{uid}", token=atok)

    print("== offer pricing (server authority) ==")
    s, d, _ = req("GET", "/api/admin/offers?page=1&pageSize=100", token=atok)
    active = [o for o in json.loads(d)["offers"] if o.get("isActive") and o.get("offerAmount", 0) > 0]
    if active:
        o = active[0]
        s2, d2, _ = req("GET", "/api/villas")
        villa = next((v for v in (json.loads(d2).get("villas") or json.loads(d2).get("data") or []) if v["name"] == o["villaName"]), None)
        if villa:
            # Quote rejects past check-ins, and old offer windows start in the
            # past: clamp into the window (skip if the window has ended).
            _from = datetime.date.fromisoformat(o["offerDateFrom"][:10])
            _to = datetime.date.fromisoformat(o["offerDateTo"][:10])
            _ci = max(_from, datetime.date.today())
            if _ci > _to:
                skip("offer pricing", "first active offer window already ended")
            else:
                ci = _ci.isoformat()
                co = (_ci + datetime.timedelta(days=2)).isoformat()
                s3, d3, _ = req("POST", "/api/quote", {"villaId": villa["id"], "checkIn": ci, "checkOut": co})
                bd = (json.loads(d3).get("breakdown") or {}) if s3 == 200 else {}
                prices = [x.get("price") for x in bd.get("perNight", [])]
                check("offer applied in server quote", s3 == 200 and bd.get("offerApplied") is True
                      and prices and all(x <= o["offerAmount"] for x in prices),
                      f"offer={o['offerAmount']} perNight={prices} offerDiscount={bd.get('offerDiscountAmount')}")
                # Outside ALL active offers for this villa (other offers may overlap o's window)
                latest_to = max(datetime.date.fromisoformat(x["offerDateTo"][:10]) for x in active if x["villaName"] == o["villaName"])
                far = (latest_to + datetime.timedelta(days=30)).isoformat()
                far2 = (datetime.date.fromisoformat(far) + datetime.timedelta(days=2)).isoformat()
                s4, d4, _ = req("POST", "/api/quote", {"villaId": villa["id"], "checkIn": far, "checkOut": far2})
                bd2 = (json.loads(d4).get("breakdown") or {}) if s4 == 200 else {}
                check("no offer outside window", s4 == 200 and not bd2.get("offerApplied"), f"got {s4}")
        else:
            skip("offer pricing", "offer villa not found in public list")
    else:
        skip("offer pricing", "no active offers in dataset")

    print("== concurrency / consistency ==")
    run_tag = str(int(time.time()))[-6:]

    def find_free_slot(villa_id):
        # Previous runs occupy nearby slots; probe forward until a free
        # 2-night window is found (uses the availability probe incl. blocks).
        for delta in range(60, 400, 3):
            d0 = datetime.date.today() + datetime.timedelta(days=delta)
            d1 = d0 + datetime.timedelta(days=2)
            s, d, _ = req("GET", f"/api/admin/manual-booking/check-availability?villaId={villa_id}&checkIn={d0.isoformat()}&checkOut={d1.isoformat()}", token=atok)
            if s == 200 and json.loads(d).get("isAvailable"):
                return d0, d1
        return None, None

    OPAL = "da039ec1-66e6-4a44-938f-34f787bbd9e9"
    base_day, race_end = find_free_slot(OPAL)
    if base_day is None:
        check("find free slot for race", False, "no free Opal slot in next 400 days")
        print(f"\n{PASS} passed, {FAIL} failed, {SKIP} skipped")
        return 1
    ci, co = base_day.isoformat(), race_end.isoformat()
    results = []

    def mk(i):
        body = {"villaId": OPAL, "villaName": "Opal Villa", "email": f"reg{i}@test.local",
                "guestName": f"Reg Racer {i}", "checkIn": ci, "checkOut": co, "guests": 2, "totalAmount": 50000}
        s, d, _ = req("POST", "/api/admin/manual-booking", body, token=atok)
        results.append(s)

    ts = [threading.Thread(target=mk, args=(i,)) for i in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    check("parallel manual bookings: exactly one wins", sorted(results) == [201, 409], f"{sorted(results)}")

    key = f"regression-{run_tag}"
    EC = "17c14908-fc8c-4e5c-99f8-2b2d8a2f7952"
    ec_day, ec_end = find_free_slot(EC)
    if ec_day is None:
        check("find free slot for idempotency", False, "no free EC slot")
        ec_day, ec_end = base_day, race_end
    body = {"villaId": EC, "checkIn": ec_day.isoformat(), "checkOut": ec_end.isoformat(), "guests": 2, "guestName": "Idem Reg", "email": "testuser@example.com"}
    s1, d1, _ = req("POST", "/api/bookings", body, token=utok, headers={"Idempotency-Key": key})
    s2, d2, _ = req("POST", "/api/bookings", body, token=utok, headers={"Idempotency-Key": key})

    def bid(x):
        try:
            return (json.loads(x).get("booking") or {}).get("id")
        except Exception:
            return None

    check("idempotency replay same booking", s1 in (200, 201) and bid(d1) == bid(d2) and bid(d1) is not None,
          f"{s1}/{s2} id={bid(d1)}")

    s, d, _ = req("GET", "/api/admin/cancel-requests?page=1&pageSize=100", token=atok)
    pend = [r for r in json.loads(d)["requests"] if r["status"] == "pending"]
    if pend:
        # Some pending fixtures may be orphaned (booking deleted by earlier
        # drills): PUT then 404s "Associated booking not found". Walk a few
        # candidates until one is actually processable.
        outcome = None
        for cand in pend[:5]:
            res = []

            def proc(cid=cand["id"]):
                s, _, _ = req("PUT", f"/api/admin/cancel-requests/{cid}",
                              {"status": "rejected", "adminResponse": "regression race"}, token=atok)
                res.append(s)

            ts = [threading.Thread(target=proc) for _ in range(2)]
            [t.start() for t in ts]
            [t.join() for t in ts]
            if sorted(res) == [200, 409]:
                outcome = res
                break
            if sorted(res) != [404, 404]:
                outcome = res
                break
        if outcome is None:
            skip("double cancel-process", "no processable pending requests (all orphaned)")
        else:
            check("double cancel-process: one wins", sorted(outcome) == [200, 409], f"{sorted(outcome)}")
    else:
        skip("double cancel-process", "no pending requests left")

    print("== SQLi probes (never 500) ==")
    for path in ["/api/villas/%27%20OR%201%3D1--", "/api/reviews?page=1&pageSize=5&search=%27",
                 "/api/admin/bookings?status=%27%3BDROP%20TABLE%20bookings--&page=1&pageSize=5",
                 "/api/admin/audit-logs?entity=%27--"]:
        s, _, _ = req("GET", path, token=atok)
        check(f"probe {path[:45]}", s != 500, f"got {s}")

    print("== privacy / audit ==")
    s, d, _ = req("GET", "/api/admin/users?page=1&pageSize=5", token=atok)
    check("no passwordHash in users response", b"passwordHash" not in d and b"PasswordHash" not in d)
    s, d, _ = req("POST", "/api/admin/blocked-dates",
                  {"villaId": OPAL, "startDate": ci, "endDate": co, "reason": "regression probe"}, token=atok)
    # may 409 if slot taken by race winner — either way audit only on success path; use free slot instead
    if s != 201:
        ci2 = (base_day + datetime.timedelta(days=10)).isoformat()
        co2 = (base_day + datetime.timedelta(days=12)).isoformat()
        s, d, _ = req("POST", "/api/admin/blocked-dates",
                      {"villaId": OPAL, "startDate": ci2, "endDate": co2, "reason": "regression probe"}, token=atok)
    if s == 201:
        bid2 = json.loads(d)["blockedDate"]["id"]
        s2, d2, _ = req("GET", "/api/admin/audit-logs?action=blocked_date.create&page=1&pageSize=3", token=atok)
        j = json.loads(d2)
        check("audit log recorded blocked create", j.get("pagination", {}).get("total", 0) >= 1,
              f"total={j.get('pagination', {}).get('total')}")
        req("DELETE", f"/api/admin/blocked-dates/{bid2}", token=atok)
    else:
        skip("audit log recorded blocked create", f"create returned {s}")

    print(f"\n{PASS} passed, {FAIL} failed, {SKIP} skipped")
    if FAILURES:
        print("FAILURES:", FAILURES)
    return 1 if FAIL else 0


if __name__ == "__main__":
    sys.exit(main())
