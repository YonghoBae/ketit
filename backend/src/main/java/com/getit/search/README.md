# 매물 검색과 검색 전용 챗봇

Jira: S15P21B105-56(검색·필터 옵션), S15P21B105-57(챗봇). 근거: SRCH-FLT-001~009, SRCH-OPT-001~006, SRCH-BOT-001~019, search-api.md.

## 챗봇 `POST /api/search/chat`

`GETIT_SEARCH_OPENAI_API_KEY`를 backend/.env에 설정한다. 키가 없으면 모델을 호출하지 않고 §5.6 대체 경로(원문 전체를 검색어로 조회, `fallback.reason = MODEL_API_ERROR`)로 200을 반환한다. 테스트는 로컬 HTTP 서버와 모의 응답만 사용한다.

OpenAI Responses API의 Strict Structured Outputs를 설정된 모델에 한 번 호출한다. 엔드포인트와 모델은 `backend/.env.example`의 환경 변수이고 기본값은 SSAFY GMS 프록시와 `gpt-5.4`다. 6초 제한·재시도 없음·store=false다. 프롬프트에는 사용자 문장, `Asia/Seoul` 현재 시각, 열다섯 슬롯 스키마만 들어가고 도구·DB 접근은 주지 않는다. 원문과 모델 응답은 메모리에만 있다가 응답 후 버려지며 로그에도 남기지 않는다.

서버 대조(SRCH-BOT-007)는 공연·회차·등급·거래방식 네 가지다. `performanceQuery`는 저장된 공연 제목에 부분 일치해야 하고, `dateFrom`·`dateTo`·`time`은 그 조건에 맞는 `performance_session`이 있어야 하며(시간대만 안 맞으면 `time`만 빼고, 날짜부터 없으면 날짜 범위와 시간대를 함께 뺀다), `seatGrades`·`deliveryMethods`는 유통 중인 매물이 실제로 가진 값이어야 한다. 없으면 그 조건만 빼고 `unresolvedValues`에 넣는다. 좌석유형·정렬은 enum이라 스키마 검증이 곧 대조다.

대체 경로가 원문 전체(1–200자)를 검색어로 돌려주므로 `GET /api/search/listings`의 `keyword` 상한도 200자다. 그래야 응답의 `filters`를 그대로 다음 요청에 실을 수 있다.

`unsupportedExpressions[].reason`은 서버가 표현 문자열로 가른다. 금액이 있으면 `PRICE_CEILING`, 자동구매·등록·결제·상담·삭제 같은 검색 밖 요청이면 `OUT_OF_SCOPE`, 나머지는 `NO_CRITERION`이다. 스키마에 사유 키를 더하지 않은 이유는 열다섯 키 고정(SRCH-BOT-005) 때문이다.

사용자당 분당 10회 제한은 단일 앱 인스턴스의 메모리 이동 창이다. 다중 인스턴스로 배포할 때에는 공유 제한 저장소가 필요하다.

공식 API 근거: [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).
