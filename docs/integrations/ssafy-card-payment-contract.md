# SSAFY 금융망 연동 계약 — 계좌 이체·1원 인증

> 근거 문서: 공식 SSAFY 금융망 API 명세 (https://project.ssafy.com/docs/ssafy-finance, 로그인 필요).
> 원문 발췌: [ssafy-api-details.md](ssafy-api-details.md), API 목록: [ssafy-api-list.md](ssafy-api-list.md). 확인일: 2026-08-26.
> **2026-09-01 개정**: 이 문서는 원래 카드결제·계좌이체·1원인증을 전부 다뤘다. 카드결제 부분(정기결제 등록·즉시결제·이력조회·카드결제·카드결제취소·정기결제 서비스 등록/조회, 원 문서의 API 1~8·13·14)은 `docs/integrations/toss-payments-contract.md`로 완전히 대체되어 이 문서에서 들어냈다 — 자동구매 승인·수동구매·가격제안 결제·환불은 이제 전부 토스페이먼츠를 쓴다. 이 문서에는 지금도 실제로 쓰는 두 가지, **판매자 정산 이체**와 **1원 계좌 인증**만 남긴다.

## 검증 대상 API

| # | API | URL (base: `https://finopenapi.ssafy.io/ssafy/api/v1`) | Method | GETIT 용도 |
|---|---|---|---|---|
| 1 | 계좌 이체 | `/edu/demandDeposit/updateDemandDepositAccountTransfer` | POST | 판매자 정산 |
| 2 | 계좌 거래 내역 조회(단건/목록) | `/edu/demandDeposit/inquireTransactionHistory`, `.../inquireTransactionHistoryList` | POST | 정산 대사 |
| 3 | 1원 송금 | `/edu/accountAuth/openAccountAuth` | POST | 판매자 계좌 인증 |
| 4 | 1원 송금 검증 | `/edu/accountAuth/checkAuthCode` | POST | 판매자 계좌 인증 |

## 인증·공통 헤더

모든 API는 POST + JSON이며 요청 `Header` 객체를 요구한다.

| 필드 | 값·형식 | 비고 |
|---|---|---|
| apiName / apiServiceCode | 엔드포인트명과 동일 | |
| transmissionDate / transmissionTime | YYYYMMDD / HHMMSS | |
| institutionCode | `00100` 고정 | |
| fintechAppNo | `001` 고정 | |
| institutionTransactionUniqueNo | 기관거래고유번호, **요청마다 항상 새로 채번** (YYYYMMDDHHMMSS+일련 6자리 또는 20자리 난수) | 중복 시 `H1007` |
| apiKey | 앱 관리자 발급 키 | 서버 보관 |
| userKey | 사용자 키 | 사용자 귀속 API만 포함 |

응답 `Header.responseCode`는 정상 시 `H0000`, 요청 Header 필드가 그대로 echo된다. 공통 에러: `H1000`~`H1010`(H1007 = 기관거래고유번호 중복, H1009 = USER_KEY 오류), `Q1000`, `Q1001`.

## 기관거래고유번호와 중복 방지

- `institutionTransactionUniqueNo`는 클라이언트(GETIT)가 채번하며 **모든 요청에 새로운 값**을 써야 한다. 중복 값은 `H1007`로 거부된다 — 같은 번호 재전송에 의한 이중 승인 자체가 제공자 수준에서 차단된다.
- 응답 Header가 요청의 기관거래고유번호를 그대로 echo하므로 응답–요청 상관은 확정적이다. 단, **기관거래고유번호로 과거 거래를 조회하는 API는 없다** — 유실 복구는 각 도메인의 조회 API(계좌 거래 내역)로만 가능하다.
- 따라서 GETIT의 at-most-once는 제공자 same-ID replay가 아니라 애플리케이션 계약으로 달성한다. 외부 호출 전에 `provider_request_id`·기관거래고유번호·`provider_request_started_at`을 커밋한다. 마커가 이미 있으면 이체류 API를 다시 호출하지 않고 조회로만 복구한다.

## 정산·계좌 API 계약

- **계좌 이체**: 요청에 자유 텍스트 `withdrawalTransactionSummary`/`depositTransactionSummary`(255자)를 넣을 수 있고, 이 값이 거래 내역 조회의 `transactionSummary`로 그대로 조회된다. GETIT은 정산의 내부 `provider_request_id`를 summary에 기록한다. 그래서 응답이 유실돼도 플랫폼 계좌 거래 내역(기간 조회)에서 원거래를 결정적으로 찾을 수 있다. 응답 `REC[]`는 출금·입금 두 레그의 `transactionUniqueNo`를 반환한다. 실패 에러: `A1014` 잔액 부족, `A1016`/`A1017` 이체 한도 초과.
- **거래 내역 조회**: 목록(계좌+기간, `transactionSummary` 포함)과 단건(`transactionUniqueNo`)이 모두 있어 정산 대사와 재기동 복구가 성립한다.
- **1원 인증**: `openAccountAuth`(accountNo, authText) → 거래 내역에 `authText 인증코드` 형태로 표시, `checkAuthCode`(accountNo, authText, authCode)로 검증. `checkAuthCode`의 에러코드가 상태를 판별해 준다: `A1086` 발급 기록 없음(원 요청 미도달), `A1087` 만료, `A1088` 코드 불일치(도달함). 재송금 없이 유실 복구가 가능하다.

## GETIT 매핑

| GETIT 동작 | 제공자 API | 저장 식별자 | 유실 복구 경로 |
|---|---|---|---|
| 판매자 정산 | `updateDemandDepositAccountTransfer` | `settlement.provider_request_id`(summary에 기록), `REC[].transactionUniqueNo` | `inquireTransactionHistoryList` summary 매칭 |
| 판매자 계좌 인증 | `openAccountAuth` / `checkAuthCode` | `linked_account` + `financial_operation` | `checkAuthCode` 에러코드(A1086/A1087/A1088) |

## Capability verdict

검증 결과 (각 항목의 근거 필드는 위 섹션에 인용). 번호는 최초 검증(2026-08-26, 카드결제 포함 11개 항목) 때 매긴 번호를 그대로 유지한다 — 카드결제 쪽 CAP-01~04·06~08·11은 이 문서 범위에서 빠졌으므로 제거했다.

CAP-05 기관거래고유번호는 GETIT 채번으로 영속 가능하고 응답 Header echo로 상관되며 중복은 H1007로 거부된다(단, 번호로 과거 거래를 조회하는 API는 없음) — PASS
CAP-09 계좌 이체가 거래고유번호를 반환하고, 거래 내역 목록·단건 조회와 summary 자유 텍스트로 정산 대사·유실 복구가 성립한다 — PASS
CAP-10 1원 인증은 checkAuthCode 에러코드(A1086/A1087/A1088)로 송금 반복 없이 원 요청 도달 여부를 판별할 수 있다 — PASS

### 판정

판매자 정산 이체와 1원 계좌 인증에 필요한 3개 capability 전부 PASS. 카드결제 관련 검증(과거 CAP-01~04·06~08·11 및 그에 따른 환불=계좌이체 설계)은 2026-09-01 토스페이먼츠 도입으로 폐기됐다 — 현재 판정은 `docs/integrations/toss-payments-contract.md`를 참조한다.

VERDICT: PASS — 판매자 정산 이체·1원 계좌 인증 구현에 그대로 쓴다.
