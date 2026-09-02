# 티켓 OCR 자동 채움 설계

> 브레인스토밍 결과. 승인 후 `listing-requirements.md`·`listing-api.md`·리뷰표·`README.md`·`CLAUDE.md`에 반영한다. ERD 변경 없음(아무것도 저장하지 않는 순수 추출 엔드포인트라서).

## 배경

매물 등록(`POST /api/listings`)은 판매자가 공연·회차·좌석·정가를 전부 직접 입력한다(`PERF-SESSION-002`, `PERF-PRICE-005`). 실제로는 판매자 손에 티켓(모바일 티켓 스크린샷 또는 실물 사진)이 있고, 거기에 이 정보 대부분이 이미 인쇄·표시되어 있다. 이 값을 사람이 다시 옮겨 적는 대신, 티켓 이미지를 읽어서 등록 폼을 미리 채워주는 보조 기능을 추가한다.

## 범위

**포함**: 티켓 이미지 한 장을 업로드하면 공연·회차·좌석·정가 후보값을 뽑아 돌려주는 조회성 엔드포인트 하나.
**제외**: 이 엔드포인트는 `listing`·`performance_session`·그 어떤 행도 만들거나 바꾸지 않는다. 실제 등록은 여전히 `POST /api/listings`가 하고, 그 검증 규칙은 이 기능과 무관하게 그대로다. 카탈로그에 없는 공연을 새로 등록하는 기능은 만들지 않는다(기존 한계 그대로 — `performance` 행은 KOPIS 주간 배치만 만든다).

## 결정된 사항

1. **자동 채움 + 판매자 확인 필수.** 이 엔드포인트는 값을 추측해서 돌려줄 뿐이고, 최종 제출은 판매자가 화면에서 확인·수정한 값으로 한다. `POST /api/listings`는 요청이 OCR을 거쳤는지 여부를 모르며, 검증 규칙도 완전히 동일하게 적용한다.
2. **뽑는 필드는 티켓에 보편적으로 인쇄되는 값 전부**: 공연명(매칭용, 응답엔 안 실음), `performanceId`(카탈로그 최유사 공연, 자동 확정), `sessionStartsAt`(날짜·시간), 좌석 정보(등급/층/구역/열/좌석번호, 또는 스탠딩이면 입장번호 — 있는 것만), `faceValue`(정가, 인쇄돼 있으면). `quantity`는 뽑지 않는다 — 티켓 한 장은 좌석 하나를 나타낼 뿐이고 몇 장을 묶어 팔지는 티켓에 없는 판매자의 결정이다.
3. **공연 매칭은 자동으로 하나만 고른다.** 카탈로그 검색으로 후보 여러 개를 보여주고 고르게 하지 않는다. 가장 유사한 공연 하나를 `performanceId`에 채우고, 판매자가 틀렸다고 판단하면 기존 매물 등록 화면의 공연 검색 UI로 직접 바꾼다. 매칭되는 공연을 하나도 못 찾으면 `performanceId`는 `null`이다 — 카탈로그에 그 공연이 아예 없을 수 있다는 것은 이 기능이 만들기 전부터 있던 한계이며(KOPIS 미등재 또는 주간 배치 미반영), 이 기능이 그 구멍을 메우지 않는다.
4. **실패는 전부 조용히 처리한다.** 이미지가 흐릿하거나, 티켓이 아니거나, 모델 호출이 타임아웃·오류가 나거나, 어떤 필드도 확신 있게 못 읽었을 때 — 이 넷 다 에러를 띄우지 않고 `200 OK`에 모든 필드 `null`로 응답한다. 판매자 눈에는 처음부터 수동 입력하는 화면과 똑같이 보인다.
5. **읽는 방식은 비전 지원 LLM + Structured Outputs**다. `POST /api/search/chat`(SRCH-BOT)이 이미 쓰는 패턴(고정 스키마로 모델 응답을 강제)을 그대로 재사용한다. 전용 OCR + 자체 파싱 규칙은 채택하지 않는다 — 발권처마다(인터파크·멜론티켓·YES24·NOL 등) 레이아웃이 달라 규칙 기반 파싱은 6주 범위를 넘는 일이 된다.

## API 형태

`POST /api/listings/ocr-autofill`

- **액터**: `USER`(로그인한 사용자 누구나 — 아직 매물이 없으므로 판매자 여부를 가릴 대상이 없다)
- **소유 조건**: 없음
- **헤더**: `Authorization` 필수. `Idempotency-Key` 불요(아무 상태도 안 바꾸므로 재시도가 항상 안전하다)
- **요청**: `multipart/form-data`, 파트 `image` 1개(이미지 형식 검증은 채팅 이미지 업로드와 같은 규칙 재사용 — JPEG/PNG만, 5,242,880바이트 이하, 바이트 스니핑으로 MIME 판정)
- **응답 `200 OK`**: 아래 필드를 전부 담되, 못 읽은 값은 개별적으로 `null`

```json
{
  "performanceId": 214,
  "performanceTitle": "IU HEREH WORLD TOUR",
  "sessionStartsAt": "2026-09-20T18:00:00+09:00",
  "seatType": "RESERVED",
  "seatGrade": "VIP",
  "floor": 1,
  "zone": "A",
  "rowNo": 5,
  "seatNumbers": [12, 13],
  "entryNo": null,
  "faceValue": 132000
}
```

- `performanceTitle`은 매칭된 공연의 실제 제목이다(OCR 원문이 아니라 카탈로그 값) — 판매자가 "이게 맞나?"를 확인하는 용도.
- `seatType`이 `STANDING`이면 `floor`·`zone`·`rowNo`·`seatNumbers`는 `null`이고 `entryNo`만 채워질 수 있다. 반대도 마찬가지.
- 이 응답의 어떤 값도 그대로 저장되지 않는다. 프론트가 매물 등록 폼의 해당 입력란에 값만 미리 넣어두고, 실제 제출은 판매자가 확인한 값으로 `POST /api/listings`가 처리한다(그 문서의 검증 규칙 그대로).

오류

| 코드 | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | `image` 파트 없음, 스키마에 없는 필드 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `IMAGE_TOO_LARGE` | 422 | 5MB 초과 |
| `IMAGE_TYPE_NOT_ALLOWED` | 422 | JPEG·PNG가 아님(바이트 스니핑) |
| `RATE_LIMITED` | 429 | 사용자별 호출 빈도 초과(추가 결정 참고) |

모델 타임아웃·오류·매칭 실패는 위 표에 없다 — 전부 `200 OK` + 전 필드 `null`이다.

## 요구사항 (LIST-OCR-*, `listing-requirements.md`에 추가)

| ID | Normative rule |
|---|---|
| LIST-OCR-001 | A seller may submit one ticket image to a dedicated endpoint before registering a listing; the call creates or modifies no listing, session, or performance data. |
| LIST-OCR-002 | The response returns a best-match performanceId plus session date/time, seat fields, and face value read from the ticket; any field not confidently read is null. |
| LIST-OCR-003 | Every returned field is a pre-fill suggestion only; the seller reviews and may edit each one, and the subsequent listing registration is validated identically regardless of whether OCR was used. |
| LIST-OCR-004 | Any extraction failure (unreadable image, model error or timeout, no performance match) returns success with every field null and no error surfaced. |

## 추가 결정(원본 근거 없음, 이 스펙에서 확정)

- **호출 빈도 제한**: 사용자당 분당 5회. `POST /api/search/chat`처럼 외부 유료 모델을 호출하므로 같은 이유(비용이 사용자에 안 묶이면 남용 제한 대상이 없음)로 인증 필수 + 빈도 제한을 둔다. 숫자 자체는 6주 데모 규모에 맞춘 임의값이다.
- **이미지 1장만 받는다**: 티켓 한 장 = 좌석 하나라는 전제. 여러 장(여러 좌석 한 번에 등록)은 범위 밖 — 필요해지면 다장 지원을 별도로 검토한다.
- **`seatType` 추론 실패 시**: 등급/층/구역/열/좌석번호와 입장번호 어느 쪽도 확신 있게 못 읽으면 `seatType`도 `null`이고 나머지 좌석 필드도 전부 `null`이다(부분적으로 하나만 채우지 않는다 — 어중간한 값이 오히려 판매자를 헷갈리게 한다).

## 영향받는 문서

- `docs/requirements/listing-requirements.md` — `LIST-OCR-*` 4개 추가(32 → 36), 신설 섹션 + AC 4행
- `docs/api/listing-api.md` — `POST /api/listings/ocr-autofill` 엔드포인트 추가(엔드포인트 7 → 8), 추적성 갱신
- `docs/api/listing-api-review-table.md` — 새 행 추가
- `docs/README.md` — 요구사항·엔드포인트 총계 갱신
- `CLAUDE.md` — 엔드포인트 총계 갱신
- ERD 변경 없음
