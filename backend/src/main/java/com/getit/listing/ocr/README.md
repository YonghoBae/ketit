# 티켓 OCR 자동 채움

Jira: S15P21B105-54. 근거: LIST-OCR-001~004, listing-api.md의 OCR 계약.

`GETIT_OCR_OPENAI_API_KEY`를 backend/.env에 설정한다. 없으면 `GETIT_SEARCH_OPENAI_API_KEY`를 재사용한다. 키가 없거나 모델 요청이 실패하면 모든 필드가 null인 200 응답을 반환한다. 테스트는 로컬 HTTP 서버와 모의 응답만 사용한다.

OpenAI Responses API의 이미지 입력과 Strict Structured Outputs를 사용한다. **엔드포인트와 모델은 검색 챗봇과 같은 곳에서 온다** — SSAFY GMS 프록시(`https://gms.ssafy.io/gmsapi/api.openai.com/v1/responses`)와 `gpt-5.4-mini`이며 `getit.ocr.openai.base-url`·`getit.ocr.openai.model`로 덮을 수 있다(없으면 `getit.search.openai.*`를 재사용).

2026-09-17까지 이 파일에는 `api.openai.com` 직통과 `gpt-5.6-luna`가 박혀 있었다. **그 도메인은 우리 환경에서 닫혀 있고 그 모델은 이 환경에 존재하지 않아 기능이 호출 자체가 성립하지 않았다.** 이미지 입력이 되는 것은 실제 호출로 확인했다(HTTP 200, `gpt-5.4-mini-2026-03-17`).

요청은 30초 제한·재시도 없음·store=false다(`OpenAiTicketReader.TIMEOUT`). 검색 챗봇보다 긴 이유는 같은 구조화 출력이라도 이쪽은 이미지를 업로드하기 때문이다 — 480×260 도형 이미지로 재니 1.5~1.8초였고 실제 티켓 사진은 그보다 수십 배 크다. 처음 값 3초는 거의 항상 타임아웃이었고, 10초도 빈 결과가 나와 2026-09-22에 30초로 늘렸다(64a1c3fd). 이미지와 추출 원문은 파일·로그·DB에 저장하지 않으며 카탈로그 제목을 읽어 가장 유사한 공연 하나를 선택한다. 좌석유형을 확신할 수 없으면 좌석 필드를 모두 비운다.

**쉼표가 든 구역은 못 읽은 것으로 친다.** 구역명의 쉼표는 등록이 거부하므로(`LIST-REG-004`, 자동구매 구역 조건의 구분자라서다) 판독값으로 채워 두면 판매자가 적지도 않은 값 때문에 422를 받는다. 구역은 선택 항목이라 비워도 등록에 지장이 없다.

사용자당 분당 5회 제한은 단일 앱 인스턴스의 메모리 이동 창이다. 다중 인스턴스로 배포할 때에는 공유 제한 저장소가 필요하다.

공식 API 근거: [이미지 입력](https://developers.openai.com/api/docs/guides/images-vision), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).
