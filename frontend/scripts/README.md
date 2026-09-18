# 손으로 돌리는 점검 스크립트

CI에는 없다. 실제 백엔드·실제 모델·적재된 매물이 필요해서 사람이 확인할 때 돌린다.

## `e2e-chat.mjs` — 챗봇·검색 화면 점검

**왜 필요한가.** 단위 테스트는 `fetch`를 스텁하므로 실제 요청이 400인 것을 잡지 못한다. 실제로 `GET /api/search/filter-options`에 `sort`를 실어 보내(스키마에 없는 필드 → 400) 챗봇의 두 번째 턴이 통째로 오류였는데, 650개 단위 테스트가 전부 통과하고 있었다. 모델 응답이 매번 같지 않다는 점도 스텁으로는 드러나지 않는다.

이 스크립트로 잡은 실제 결함 넷:

- `filter-options`에 `sort`를 보내 두 번째 턴이 400
- 제안 규칙이 서버(첫 턴)와 화면(이후 턴)에서 갈라져 이미 걸린 조건을 다시 권함
- 프롬프트 카탈로그에 층이 없어 `1층`이 미지원 표현으로 버려짐
- `자동구매 등록해줘`에 매물 전체를 쏟음

### 전제 조건

1. **백엔드가 떠 있다.** `backend/.env`에 `GETIT_SEARCH_OPENAI_API_KEY`가 있어야 한다. 없으면 모든 응답이 폴백이라 점검이 성립하지 않는다.
2. **프론트가 실제 API 모드다.** `frontend/.env.local`에 `VITE_USE_MOCK_API=false`, `VITE_API_BASE_URL=http://localhost:8080`.
3. **매물이 적재돼 있다.** 아래 참고.
4. **크로미움이 CDP 포트로 떠 있다.**

```bash
chromium --headless=new --remote-debugging-port=9222 --no-sandbox about:blank
node scripts/e2e-chat.mjs
```

환경 변수로 주소·계정을 바꾼다: `E2E_BASE` `E2E_API` `E2E_CDP` `E2E_EMAIL` `E2E_PASSWORD`.

**문장 하나당 모델 호출 1회다.** 제안 칩을 누르는 턴은 모델을 부르지 않는다(`SRCH-BOT-009`). 지금 점검표는 문장 9개를 쓴다.

### 로컬 데이터 만들기

비어 있는 로컬 DB로는 점검이 안 된다. 공연은 KOPIS 동기화로 채우고, 매물은 판매자 계정으로 등록한다.

- **공연**: 스케줄러가 월요일 4시에만 돌므로(`KOPIS_SYNC_CRON`) 확인할 때는 곧 돌도록 바꿔 띄운다. `lookahead-days`가 6이라 다음 주까지 들어온다.
- **회차**: KOPIS 동기화는 공연만 넣고 `performance_session`을 만들지 않는다. 회차가 없으면 매물을 걸 수 없다.
- **회원**: 가입은 휴대전화 인증을 요구하고(`ACC-AUTH-001`) 제공자가 OCTOMO MO 방식이라 실제로 문자를 보내야 한다. 로컬에서는 할 수 없다.

값을 직접 넣을 때 **상태 어휘를 반드시 정본에서 확인한다.** 세션 중에 두 번 틀렸다 — `listing.type`은 `GENERAL`이 아니라 **`NORMAL`**이고(`docs/erd/getit-erd.md` §602), `listing.seat_type`은 `SEAT`이 아니라 **`RESERVED`**다(`docs/requirements/automatic-purchase-requirements.md` §3.2). 틀리면 검색이 조용히 어긋난다 — `NORMAL`이 아니면 가격이 `0원`으로 나오고, `RESERVED`가 아니면 연석 조건이 아무것도 찾지 못한다.
