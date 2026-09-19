# GETIT 백엔드

Spring Boot 4.1.1 + JPA/Hibernate + Flyway + MySQL 8.4, Java 21. 리포 전체 공통 규칙(요구사항 ID·상태 어휘·HTTP 오류 규약·문서 검증·브랜치·커밋)은 루트 `CLAUDE.md`에 있다. Spring 구현 세부 규칙(의존성 주입, JSON 직렬화, 엔티티 매핑, 트랜잭션 원칙, 테스트 전략)은 `docs/conventions/backend-spring-convention.md`가 정본이며 여기서 다시 옮겨 적지 않는다.

## 명령어

**테스트는 배포 서버 `j15b105`에서 돈다.** 로컬 WSL 셸이 docker 그룹 자격을 얻지 못하는 환경이 있어(`newgrp`/`sg` 없음) Testcontainers가 뜨지 않기 때문이다. JDK나 Docker가 갖춰진 환경이라면 `./gradlew test`를 로컬에서 돌려도 되지만, **기준선 숫자는 배포 서버에서 잰 값이다.**

리포에 체크인된 실행 스크립트는 없다(`.superpowers/`는 `.gitignore` 대상이라 그 안의 헬퍼는 각자의 작업 디렉터리에만 있다). 명령은 이 형태다.

```bash
rsync -az --delete -e "ssh -i ~/J15B105T.pem" --exclude build --exclude .gradle \
  backend/ ubuntu@j15b105.p.ssafy.io:~/rtest/backend/
ssh -i ~/J15B105T.pem ubuntu@j15b105.p.ssafy.io "sudo docker run --rm --network host \
  -v /var/run/docker.sock:/var/run/docker.sock -v getit-gradle-cache:/root/.gradle \
  -v \$HOME/rtest/backend:/w -w /w eclipse-temurin:21-jdk ./gradlew --no-daemon cleanTest test"
```

`--network host`는 서버 방화벽이 막는 Testcontainers Ryuk 연결에 필요하다. 특정 태스크만 돌리려면 마지막 gradle 인자만 바꾼다(예: `test --tests "com.getit.account.*"`).

로컬 실행(`bootRun`)은 `backend/.env`(`.env.example`을 복사)로 DB·시크릿을 채운다. 로컬 MySQL은 `docker-compose.yml`이 띄우지만, 통합 테스트는 이 컨테이너를 쓰지 않는다 — Testcontainers가 테스트마다 별도 MySQL을 띄운다(잠금·예약어·JSON·`DATETIME(6)` 동작을 H2로 대체하지 않는다).

## 패키지 구조

도메인별 패키지다. 공통은 `com.getit.common`(보안·JWT·에러·페이지네이션·멱등성·시간대 변환), 계약 인터페이스는 `com.getit.contract`(패키지 간 순환 의존을 인터페이스로 끊는다).

```
account      회원·인증·계좌 연결·1원 인증
agent        자동구매 에이전트
billing      정기결제 카드(결제수단)
chat         채팅
common       보안·에러·페이지네이션·멱등성·시간대(com.getit.common.security.Role이 권한 enum이다)
contract     패키지 간 계약 인터페이스
dispute      분쟁
finance      SSAFY 금융망(정산 이체·1원 인증) 연동
listing      매물
matching     자동구매 매칭
notify       알림(웹 알림함·웹 푸시·SMS·발송 대기줄)
offer        가격제안
order        주문
payment      결제(토스페이먼츠)
performance  공연 정보(KOPIS 동기화)
purchase     수동구매
refund       환불(카드 결제 취소)
search       검색·챗봇
settlement   판매자 정산
```

## 트랜잭션 규약

**호출자의 트랜잭션 안에서 상태를 확정하고, 외부 호출은 그 트랜잭션 밖에서 한다.** 스케줄러·워커가 그 바깥 호출을 담당하며, 항목마다 자기 트랜잭션을 `@Transactional(propagation = Propagation.REQUIRES_NEW)`로 강제한다 — 한 항목의 실패가 나머지를 되돌리지 못하게 하려는 것이고, 그 전제가 애너테이션이 아니라 호출자의 관례에만 있으면 나중에 트랜잭션 안에서 부르는 호출이 생겨도 조용히 깨진다. `AutoConfirmScheduler`/`AutoConfirmService`, `NotificationDeliveryWorker`/`NotificationDeliveryService`가 같은 모양이다.

알림이 그 대표 사례다(`AP-NOTIFY-001`, `com.getit.notify` 패키지).

1. 결과 확정 트랜잭션 안에서 `NotificationPublisher`(계약은 `com.getit.contract.NotificationService`)를 호출한다. `@Transactional`을 붙이지 않는다 — 호출자의 트랜잭션에 그대로 얹혀야 롤백이 알림까지 되돌린다. `notification` 행 하나와, 그 순간 회원이 켠 채널 수만큼의 `notification_delivery` 행을 같은 트랜잭션에 커밋한다(`NotificationChannel.canSend`는 이 트랜잭션 안에서 불리므로 로컬 조회만 해야 한다 — 외부 호출·무거운 조회를 넣으면 결제·주문 확정이 알림 판정 때문에 실패할 수 있다).
2. `NotificationDeliveryWorker`가 `getit.scheduling.notification-delivery-interval`(기본 5초)마다 만기 항목을 훑어 `NotificationDeliveryService.deliver`(각 항목 `REQUIRES_NEW`)에 넘긴다. 채널 발송은 여기서, 트랜잭션 밖에서 일어난다.
3. 실패하면 5분 뒤 재시도, 5회째에 `abandoned_at`을 남기고 포기한다(행은 지우지 않는다 — 알림함 원본은 남아 있다). 웹 푸시가 404·410을 주면 그 `push_subscription`을 지운다.

토스페이먼츠(카드결제·환불)는 `Idempotency-Key`가 진짜 멱등성을 보장하므로 재시도마다 같은 `provider_idempotency_key`만 재사용하면 된다. SSAFY 금융망(정산·1원 인증)은 이 보장이 없어 `financial_operation` 마커(`PREPARED→STARTED`)를 커밋하고 조회 기반으로 복구한다 — 두 제공자의 마커 규약이 다르다는 점은 루트 `CLAUDE.md`가 이미 적었다.

## 운영 제약

**`NotificationDeliveryWorker`/`NotificationDeliveryRepository.findDue`는 애플리케이션 인스턴스가 하나라는 전제로 짜여 있다**(설계 §5.2). 잠금도 리스도 없다 — 인스턴스를 늘리면 `FOR UPDATE SKIP LOCKED`나 `locked_until` 리스 컬럼을 먼저 추가한다.

`V1__baseline_schema.sql:424`의 `afterCommit` 주석은 이미 적용된 마이그레이션이라 고치지 않는다 — `validate-on-migrate: true`에서 적용된 마이그레이션 파일을 수정하면 부팅이 멈춘다. 낡은 주석인 걸 알고 남겨 둔 것이다.

## 설정 스위치와 조건부 빈

SMS(솔라피)와 웹 푸시(VAPID) 둘 다 같은 패턴이다 — 필요한 값이 모두 채워진 환경에서만 발송기 빈이 만들어지고, 없으면 그 채널의 대기줄 자체가 생기지 않는다(발송 시도도 실패 로그도 없다). 계약은 각각 `docs/integrations/solapi-sms-contract.md`, `docs/integrations/web-push-contract.md`다. 필요한 환경 변수 전체 목록은 `backend/.env.example`이 정본이다.

**휴대전화 인증은 예외다.** 제공자는 OCTOMO(MO 방식 — 회원이 대표번호로 문자를 보내고 서버가 조회한다)이고, `GETIT_OCTOMO_API_KEY`가 비어 있으면 `OctomoClient` 빈이 아예 만들어지지 않아 **제공자를 부르는 경로가 전부 `503 PROVIDER_UNAVAILABLE`을 낸다** — 확인(`POST .../check`) 전부와 `channel = PC` 발급(QR 호출)이다. 모바일 발급은 외부 호출이 없어 키가 없어도 201로 성공하지만, 확인이 503이라 인증은 성립하지 못한다. 가입이 인증된 번호를 요구하므로(`ACC-AUTH-001`) 결국 키가 없으면 가입도 막힌다. 조용히 물러나는 대체 구현을 두지 않는 것은 의도다 — 알림에서 물러나는 것은 옳지만 인증에서 물러나는 스텁은 아무나 통과시키는 것과 같다. 계약은 `docs/integrations/octomo-contract.md`다. 솔라피는 이제 알림 발송에만 쓴다.

## 테스트

711개 테스트, 79개 클래스, 실패 0건이 이 브랜치의 기준선이다(`cleanTest test`). 배포 서버가 정본이지만 이 값은 Docker Desktop이 뜬 macOS에서 잰 것이다(1분 25초) — Testcontainers가 뜨는 환경이면 로컬에서도 같은 수가 나온다. 통합 테스트는 Testcontainers로 실제 MySQL을 띄운다. `com.getit.chat.*` 메인 소스와 리포 전반의 `StatusResultMatchers.isUnprocessableEntity()`/`JsonNode.asText()` 사용에서 나오는 `compileTestJava` deprecation 경고는 이 브랜치 이전부터 있던 것이며 이 브랜치에서 고치지 않았다.
