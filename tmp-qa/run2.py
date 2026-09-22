#!/usr/bin/env python3
"""챗봇 E2E QA 러너. 시나리오를 한 번씩 돌려 원본 응답과 요약을 남긴다."""
import json, os, ssl, sys, time, urllib.request, urllib.error

BASE = os.environ.get("QA_BASE", "https://j15b105.p.ssafy.io:8443")
CTX = ssl._create_unverified_context()
HERE = os.path.dirname(os.path.abspath(__file__))


def call(path, body, token=None):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, context=CTX, timeout=30) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"raw": raw.decode(errors="replace")[:400]}


def login():
    st, body = call("/api/auth/login", {"email": os.environ["QA_EMAIL"], "password": os.environ["QA_PASSWORD"]})
    if st != 200:
        sys.exit(f"login failed {st}: {body}")
    return body.get("accessToken") or body.get("token")


def summarize(sc, status, body, elapsed):
    if status != 200:
        return {**sc, "status": status, "error": body}
    i = body.get("interpretation", {})
    f = {k: v for k, v in (i.get("filters") or {}).items() if v not in (None, [], False)}
    items = (body.get("search") or {}).get("items") or []
    prices = [it.get("price") for it in items]
    return {
        **sc, "status": status, "sec": round(elapsed, 1),
        "filters": f,
        "chips": [c.get("label") for c in i.get("chips", [])],
        "unsupported": [(u["expression"], u["reason"]) for u in body.get("unsupportedExpressions", [])],
        "unresolved": [(u["filter"], u["value"], u["reason"]) for u in body.get("unresolvedValues", [])],
        "fallback": body.get("fallback"),
        "total": body.get("totalCount"),
        "shown": len(items),
        "sorted_asc": prices == sorted(p for p in prices if p is not None),
        "prices": prices[:5],
        "titles": [it.get("performanceTitle") or it.get("title") for it in items[:5]],
        "refinements": [(r["filter"], r["value"], r["count"]) for r in body.get("refinements", [])],
    }


def main():
    token = login()
    scenarios = json.load(open(os.path.join(HERE, "scenarios2.json")))
    only = sys.argv[1:] or None
    out, raws = [], {}
    for sc in scenarios:
        if only and sc["id"] not in only:
            continue
        t = time.time()
        status, body = call("/api/search/chat", {"query": sc["q"], "limit": 20}, token)
        row = summarize(sc, status, body, time.time() - t)
        raws[sc["id"]] = body
        out.append(row)
        print(json.dumps(row, ensure_ascii=False))
        time.sleep(7)  # 분당 10회 제한(SRCH-BOT) 회피
    json.dump(out, open(os.path.join(HERE, "summary2.json"), "w"), ensure_ascii=False, indent=1)
    json.dump(raws, open(os.path.join(HERE, "raw2.json"), "w"), ensure_ascii=False, indent=1)


main()
