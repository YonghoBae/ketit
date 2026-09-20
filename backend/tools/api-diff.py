#!/usr/bin/env python3
"""명세와 구현의 엔드포인트 대조.

  python3 backend/tools/api-diff.py        # 리포 루트에서

docs/api/*.md의 `### METHOD /api/...` 목록과 컨트롤러의 매핑을 비교한다.
경로 변수 이름은 무시하고 자리만 맞춘다(`{orderId}` == `{id}`).

"코드에만 있음"이 비어 있어야 한다 — 명세에 없는 엔드포인트를 구현했다는 뜻이고,
계약이 갈라진 지점이다. "문서에만 있음"은 아직 구현하지 않은 것이라 정상이다.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
METHODS = "GET|POST|PATCH|PUT|DELETE"


def normalize(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "{}", path)


def from_docs() -> dict[str, str]:
    found = {}
    for md in sorted((ROOT / "docs/api").glob("*.md")):
        for m in re.finditer(rf"^### ({METHODS}) (/api/\S+)", md.read_text(), re.M):
            entry = f"{m.group(1)} {m.group(2)}"
            found[normalize(entry)] = entry
    return found


def from_code() -> dict[str, str]:
    found = {}
    for java in sorted((ROOT / "backend/src/main/java").rglob("*Controller.java")):
        text = java.read_text()
        base = re.search(r"@RequestMapping\(\s*(?:path\s*=|value\s*=)?\s*\"([^\"]*)\"", text)
        prefix = base.group(1) if base else ""
        for m in re.finditer(rf"@({METHODS.title()})Mapping(\([^)]*\))?", text, re.I):
            args = m.group(2) or ""
            sub = re.search(r"\"([^\"]*)\"", args)
            entry = f"{m.group(1).upper()} {prefix}{sub.group(1) if sub else ''}"
            found[normalize(entry)] = entry
    return found


docs, code = from_docs(), from_code()
undocumented = sorted(set(code) - set(docs))
print(f"일치 {len(set(docs) & set(code))} · 미구현 {len(set(docs) - set(code))} · 명세 없음 {len(undocumented)}")
for key in undocumented:
    print(f"  명세 없음: {code[key]}")
sys.exit(1 if undocumented else 0)
