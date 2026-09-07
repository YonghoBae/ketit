# 티켓 OCR 자동 채움

Jira: S15P21B105-54. 근거: LIST-OCR-001~004, listing-api.md의 OCR 계약.

`GETIT_OCR_OPENAI_API_KEY`를 backend/.env에 설정한다. 없으면 `GETIT_SEARCH_OPENAI_API_KEY`를 재사용한다. 키가 없거나 모델 요청이 실패하면 모든 필드가 null인 200 응답을 반환한다. 테스트는 로컬 HTTP 서버와 모의 응답만 사용한다.

OpenAI Responses API의 이미지 입력과 Strict Structured Outputs를 사용한다. 모델은 검색 정본과 같은 `gpt-5.6-luna`다. 요청은 3초 제한·재시도 없음·store=false다. 이미지와 추출 원문은 파일·로그·DB에 저장하지 않으며 카탈로그 제목을 읽어 가장 유사한 공연 하나를 선택한다. 좌석유형을 확신할 수 없으면 좌석 필드를 모두 비운다.

사용자당 분당 5회 제한은 단일 앱 인스턴스의 메모리 이동 창이다. 다중 인스턴스로 배포할 때에는 공유 제한 저장소가 필요하다.

공식 API 근거: [이미지 입력](https://developers.openai.com/api/docs/guides/images-vision), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).
