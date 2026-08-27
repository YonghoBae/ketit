# 개발 컨벤션

세 문서가 GETIT의 작업 규칙 전부다. 설계 내용(요구사항·ERD·API 계약)은 여기 없고 `docs/requirements/`·`docs/erd/`·`docs/api/`에 있다.

| 문서 | 무엇을 다루나 | 언제 보나 |
|---|---|---|
| [`git-convention.md`](git-convention.md) | 브랜치 모델, 브랜치 이름, 커밋 타입, PR 제목·본문, 코드 리뷰 접두사, 병합 조건, 버전 규칙 | 브랜치를 만들 때, 커밋할 때, PR을 올리거나 리뷰할 때 |
| [`rest-api-convention.md`](rest-api-convention.md) | URL·메서드, 인증, 요청·응답 형태, 커서 페이지네이션, `version`·`Idempotency-Key`, 오류 응답 형태, 파일 업로드, API 변경 절차 | 엔드포인트를 설계하거나 구현할 때, API 리뷰할 때 |
| [`backend-spring-convention.md`](backend-spring-convention.md) | 생성자 주입, 엔티티 매핑(enum·예약어·시각), JSON 컬럼, 낙관적·비관적 잠금, 외부 금융망 호출의 트랜잭션 경계, 테스트 | Spring Boot 코드를 쓸 때 |

## 정본 관계

컨벤션과 명세가 어긋나면 **명세가 이긴다.**

- 오류 코드 매핑: [`../requirements/escrow-order-requirements.md`](../requirements/escrow-order-requirements.md) §1.2
- 공통 API 규약(인증·페이지네이션·`version`·`Idempotency-Key`·오류 형태): [`../api/automatic-purchase-api.md`](../api/automatic-purchase-api.md) §1
- 컬럼·제약·상태 전이: [`../erd/getit-erd.md`](../erd/getit-erd.md)
- 개별 엔드포인트 계약: [`../api/`](../api/)의 해당 문서

전체 문서 지도는 [`../README.md`](../README.md)에 있다.
