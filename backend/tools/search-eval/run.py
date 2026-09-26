#!/usr/bin/env python3
"""검색 챗봇 평가 세트를 실제 서버에 보내 채점한다.

    python3 backend/tools/search-eval/run.py --token <USER 액세스 토큰> [--base http://localhost:8080] [--only T,M]

질문마다 POST /api/search/chat을 한 번 부른다 — 모델(GMS) 호출이 질문 수만큼 일어난다.
slot은 해석된 필터가 정답과 같은지, theme은 결과 공연 제목이 relevant 중 하나를 담는지 본다.
결과는 --out(기본 search-eval-result.json)에 남는다.
"""
import argparse
import datetime as dt
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).parent


def seoul_today():
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()


def date_token(value):
    today = seoul_today()
    if value == "@tomorrow":
        return str(today + dt.timedelta(days=1))
    if value in ("@sat", "@sun"):
        # 이번 주말은 그 주의 토·일이다(SRCH-BOT-010). 일요일이면 오늘 하루다.
        sat = today + dt.timedelta(days=(5 - today.weekday())) if today.weekday() <= 5 else today
        return str(sat if value == "@sat" or today.weekday() == 6 else sat + dt.timedelta(days=1))
    return value


def chat(base, token, query):
    request = urllib.request.Request(f"{base}/api/search/chat", json.dumps({"query": query}).encode(),
                                     {"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    try:
        return json.load(urllib.request.urlopen(request, timeout=30))
    except urllib.error.HTTPError as e:
        if e.code != 429:
            raise
        # 챗봇은 사용자당 60초 10회다(SearchChatRateLimit). 창이 비면 한 번만 다시 보낸다.
        time.sleep(61)
        return json.load(urllib.request.urlopen(request, timeout=30))


def titles(response):
    return list(dict.fromkeys(i["performanceTitle"] for i in response["search"]["items"]))


def work(title):
    """지역·회차 표기를 뗀 작품 이름. ThemeResolver.work와 같은 규칙이다."""
    plain = re.sub(r"\[[^\[\]]*\]", " ", re.sub(r"\([^()]*\)", " ", title))
    return re.sub(r"\s+", " ", plain).strip()


def picked_titles(base, ids):
    """주제가 고른 공연 전부의 제목. 첫 페이지만 보면 재현율이 낮게 잡힌다. 목록 API는 모델을 부르지 않는다."""
    url = f"{base}/api/search/listings?limit=100&performanceIds=" + ",".join(map(str, ids))
    page = json.load(urllib.request.urlopen(url, timeout=30))
    return list(dict.fromkeys(i["performanceTitle"] for i in page["items"]))


def grade_slot(case, response):
    f = response["interpretation"]["filters"]
    misses = []
    for key, want in case.get("expect", {}).items():
        want = date_token(want) if isinstance(want, str) else want
        got = f.get(key)
        same = sorted(got or []) == sorted(want) if isinstance(want, list) else got == want
        if not same:
            misses.append(f"{key}={got!r}≠{want!r}")
    if "keywordContains" in case and case["keywordContains"] not in (f.get("keyword") or ""):
        misses.append(f"keyword={f.get('keyword')!r}")
    if "seatGradeContains" in case and not any(case["seatGradeContains"] in g for g in f.get("seatGrades", [])):
        misses.append(f"seatGrades={f.get('seatGrades')!r}")
    if case.get("noTheme") and f.get("performanceIds"):
        misses.append("주제가 붙음")
    if "resultTitleContains" in case and not any(case["resultTitleContains"] in t for t in titles(response)):
        misses.append(f"결과에 {case['resultTitleContains']} 없음")
    if "unsupportedReason" in case and case["unsupportedReason"] not in [u["reason"] for u in response["unsupportedExpressions"]]:
        misses.append(f"unsupported={[u['reason'] for u in response['unsupportedExpressions']]}")
    return {"pass": not misses, "misses": misses}


def grade_theme(case, response, base):
    ids = response["interpretation"]["filters"].get("performanceIds") or []
    got = picked_titles(base, ids) if ids else []
    def hit(t):
        if "works" in case:
            return work(t) in case["works"]
        return any(r in t for r in case["relevant"]) and not any(x in t for x in case.get("exclude", []))
    # 판정을 못 한 작품(unsure)은 맞은 것도 틀린 것도 아니다 — 정밀도 분모에서 뺀다.
    got = [t for t in got if work(t) not in case.get("unsure", [])]
    matched = [t for t in got if hit(t)]
    works = {work(t) for t in matched}
    # 챗봇은 공연을 최대 30개 담지만 사람이 보는 앞쪽은 10개 안팎이다. 정답이 많은 질문도 10개를 찾으면 만점이다.
    total = len(case["works"]) if "works" in case else case.get("relevantWorks", len(works))
    want = min(total or 1, 10)
    return {"pass": bool(matched), "returned": len(got), "matched": len(matched),
            "precision": round(len(matched) / len(got), 2) if got else 0.0,
            "recall": round(min(len(works), want) / want, 2), "titles": got}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--token", required=True)
    ap.add_argument("--base", default="http://localhost:8080")
    ap.add_argument("--only", default="", help="id 접두사 콤마 목록(예: S 또는 T,M)")
    ap.add_argument("--out", default="search-eval-result.json")
    ap.add_argument("--interval", type=float, default=6.5, help="질문 사이 초. 60초 10회 제한 안에 머문다")
    args = ap.parse_args()
    cases = json.load(open(HERE / "queries.json"))["queries"]
    prefixes = [p for p in args.only.split(",") if p]
    cases = [c for c in cases if not prefixes or any(c["id"].startswith(p) for p in prefixes)]

    results = []
    for n, case in enumerate(cases):
        if n:
            time.sleep(args.interval)
        started = time.monotonic()
        response = chat(args.base, args.token, case["q"])
        elapsed = round(time.monotonic() - started, 2)
        if response.get("fallback"):
            result = {"pass": False, "misses": [f"fallback {response['fallback'].get('reason')}"]}
        else:
            result = grade_slot(case, response) if case["type"] == "slot" else grade_theme(case, response, args.base)
        results.append({"id": case["id"], "q": case["q"], "seconds": elapsed, **result})
        detail = result.get("misses") or (f"정밀 {result['matched']}/{result['returned']} 재현 {result['recall']:.0%} {result['titles'][:4]}"
                                          if "titles" in result else "")
        print(f"{'✓' if result['pass'] else '✗'} {case['id']} {case['q']} ({elapsed}s) — {detail}", flush=True)

    slots = [r for r in results if r["id"].startswith("S")]
    themes = [r for r in results if "precision" in r]
    print(f"\nslot {sum(r['pass'] for r in slots)}/{len(slots)}", end="")
    if themes:
        print(f" · theme 적중 {sum(r['pass'] for r in themes)}/{len(themes)}"
              f" · 평균 정밀도 {sum(r['precision'] for r in themes) / len(themes):.0%}"
              f" · 평균 재현율 {sum(r['recall'] for r in themes) / len(themes):.0%}", end="")
    print(f" · 최대 {max(r['seconds'] for r in results)}s")
    json.dump(results, open(args.out, "w"), ensure_ascii=False, indent=1)
    return 0 if all(r["pass"] for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
