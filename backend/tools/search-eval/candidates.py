#!/usr/bin/env python3
"""주제 판정 앞단(후보)이 정답을 담는지 본다. 모델(재정렬)은 부르지 않는다.

    python3 backend/tools/search-eval/candidates.py --mysql "docker exec -i getit-mysql mysql -uroot -pPW getit" [--only T,M]

ThemeResolver와 같은 규칙이다: 범위(매물 있는 공연, 문항의 scope 조건)가 judge-all 이하면 범위 전부가 후보,
넘으면 주제어 임베딩으로 줄거리(STORY)·소개 문구(INTRO)·제목만(TITLE) 묶음에서 40개씩 따로 뽑고 같은 작품은 하나만 올린다.
질문 벡터는 --qvec 파일을 재사용하고, 없으면 GMS 임베딩을 한 번 부른다(GETIT_SEARCH_OPENAI_API_KEY).
재현율은 후보에 든 정답 작품 수 / min(범위 안 정답 작품 수, 10)이다.
"""
import argparse
import json
import math
import os
import pathlib
import re
import shlex
import struct
import subprocess
import sys
import urllib.request

HERE = pathlib.Path(__file__).parent
JUDGE_ALL, PER_KIND, STYLE_N = 40, 40, 40  # ThemeResolver 상수와 같다
STYLES = {"트로트": r"트로트|트롯|성인가요", "발라드": r"발라드", "록·밴드": r"록|락|밴드", "힙합": r"힙합|랩",
          "재즈": r"재즈|(?i:jazz)", "아이돌": r"아이돌|(?i:k-?pop)|케이팝", "인디·포크": r"인디|포크|어쿠스틱"}
SQL = """SELECT p.id, p.title, p.genre, IF(p.synopsis IS NULL, 'TITLE', p.synopsis_kind),
  EXISTS (SELECT 1 FROM listing l JOIN performance_session s ON s.id = l.session_id
          WHERE s.performance_id = p.id AND l.status = 'AVAILABLE' AND l.deleted_at IS NULL),
  IF(p.synopsis_embedding_model = 'text-embedding-3-large', HEX(p.synopsis_embedding), ''),
  COALESCE(p.venue_name, ''), COALESCE(p.cast_names, ''), COALESCE(p.style_tag, '')
FROM performance p;"""


def work(title):
    plain = re.sub(r"\[[^\[\]]*\]", " ", re.sub(r"\([^()]*\)", " ", title))
    return re.sub(r"\s+", " ", plain).strip()


def matches(case, title):
    if "works" in case:
        return work(title) in case["works"]
    return any(s in title for s in case["relevant"]) and not any(s in title for s in case.get("exclude", []))


def load(mysql):
    out = subprocess.run(shlex.split(mysql) + ["--default-character-set=utf8mb4", "-N", "-B", "-r"],
                         input=SQL, capture_output=True, text=True, check=True).stdout
    rows = []
    for line in out.splitlines():
        pid, title, genre, kind, avail, hexv, venue, cast, style = line.split("\t")
        v = None
        if hexv:
            b = bytes.fromhex(hexv)
            v = struct.unpack("<%df" % (len(b) // 4), b)
            n = math.sqrt(sum(x * x for x in v)) or 1
            v = [x / n for x in v]
        rows.append(dict(id=int(pid), title=title, genre=genre, kind=kind, avail=avail == "1", v=v,
                         venue=venue, cast=cast, style=style))
    return rows


def vectors(cases, path):
    cache = json.load(open(path)) if path.exists() else {}
    missing = [c for c in cases if c["id"] not in cache]
    if missing:
        key = os.environ["GETIT_SEARCH_OPENAI_API_KEY"]
        body = json.dumps({"model": "text-embedding-3-large", "input": [c.get("theme", c["q"]) for c in missing]}).encode()
        req = urllib.request.Request("https://gms.ssafy.io/gmsapi/api.openai.com/v1/embeddings", body,
                                     {"Content-Type": "application/json", "Authorization": "Bearer " + key})
        data = json.load(urllib.request.urlopen(req, timeout=60))
        print("embedding tokens", data["usage"]["total_tokens"], file=sys.stderr)
        for c, e in zip(missing, data["data"]):
            cache[c["id"]] = e["embedding"]
        json.dump(cache, open(path, "w"))
    return cache


def in_scope(row, scope):
    if not row["avail"]:
        return False
    if scope.get("genres") and row["genre"] not in scope["genres"]:
        return False
    kw = scope.get("keyword")
    return not kw or kw in row["title"] or kw in row["venue"] or kw in row["cast"]


def candidates(rows, qv, per_kind=PER_KIND, theme=""):
    if len(rows) <= JUDGE_ALL:
        return rows, {}
    scored = [r for r in rows if r["v"] is not None]
    for r in scored:
        r["s"] = sum(a * b for a, b in zip(qv, r["v"]))
    rank = {}
    out = []
    styles = {k for k, rx in STYLES.items() if re.search(rx, theme)}
    seen = []
    for r in sorted((r for r in scored if r["style"] in styles), key=lambda r: -r["s"]):
        w = work(r["title"])
        if w not in seen:
            seen.append(w)
            rank.setdefault(w, (len(seen), "STYLE"))
            if len(seen) <= STYLE_N:
                out.append(r)
    kinds, per_kind = (("STORY", "INTRO", "TITLE"), per_kind) if not styles else (("TITLE",), 20)
    for kind in kinds:
        seen = []
        for r in sorted((r for r in scored if r["kind"] == kind), key=lambda r: -r["s"]):
            w = work(r["title"])
            if w in seen:
                continue
            seen.append(w)
            rank.setdefault(w, (len(seen), kind))
            if len(seen) <= per_kind:
                out.append(r)
    return out, rank


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mysql", required=True, help="stdin으로 SQL을 받는 mysql 명령")
    ap.add_argument("--only", default="")
    ap.add_argument("--qvec", default=str(HERE / "qvec-cache.json"))
    ap.add_argument("--verbose", action="store_true", help="빠진 정답의 순위를 보인다")
    ap.add_argument("--per-kind", type=int, default=PER_KIND, help="묶음마다 남기는 후보 수")
    args = ap.parse_args()
    cases = [c for c in json.load(open(HERE / "queries.json"))["queries"] if c["type"] == "theme"]
    prefixes = [p for p in args.only.split(",") if p]
    cases = [c for c in cases if not prefixes or any(c["id"].startswith(p) for p in prefixes)]
    rows = load(args.mysql)
    qvec = vectors(cases, pathlib.Path(args.qvec))
    got_sum = want_sum = 0
    worst = 1.0
    for c in cases:
        scope = [r for r in rows if in_scope(r, c.get("scope", {}))]
        rel = {work(r["title"]) for r in scope if matches(c, r["title"])}
        cand, rank = candidates(scope, qvec[c["id"]], args.per_kind, c.get("theme", c["q"]))
        hit = {work(r["title"]) for r in cand} & rel
        want = min(len(rel), 10) or 1
        got = min(len(hit), want)
        got_sum += got
        want_sum += want
        worst = min(worst, got / want)
        print(f"{c['id']} {got}/{want} ({got / want:.0%}) 범위 {len(scope)} 후보 {len(cand)} — {c['q']}")
        if args.verbose and got < want:
            for w in sorted(rel - hit):
                where = rank.get(w)
                print(f"    빠짐: {w} — " + (f"{where[1]} {where[0]}위" if where else "임베딩 없음"))
    print(f"\n후보 재현율 {got_sum}/{want_sum} ({got_sum / want_sum:.0%}) · 최저 {worst:.0%}")
    return 0 if got_sum / want_sum >= 0.9 and worst >= 0.8 else 1


if __name__ == "__main__":
    sys.exit(main())
