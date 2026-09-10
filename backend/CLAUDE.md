# GETIT 백엔드

Spring Boot 4.1.1 + JPA/Hibernate + Flyway + MySQL 8.4, Java 21. 리포 전체 공통 규칙(요구사항 ID·상태 어휘·HTTP 오류 규약·문서 검증·브랜치·커밋)은 루트 `CLAUDE.md`에 있다. Spring 구현 세부 규칙(의존성 주입, JSON 직렬화, 엔티티 매핑, 트랜잭션 원칙, 테스트 전략)은 `docs/conventions/backend-spring-convention.md`가 정본이며 여기서 다시 옮겨 적지 않는다.

## 명령어

로컬에 JDK도 Docker도 없다. `java`·`docker`가 없으니 설치하려 하지 말고, `./gradlew`를 직접 돌리지 않는다. 모든 gradle 명령은 배포 서버에서 돈다.

```bash
.superpowers/sdd/2026-09-09-web-push-outbox-backend/rtest.sh [gradle args...]   # 기본: test
```

이 스크립트가 `backend/`를 배포 서버로 rsync하고, 그 서버에서 `eclipse-temurin:21-jdk` 컨테이너로 `--network host`(서버 방화벽이 막는 Testcontainers Ryuk 연결에 필요하다), 도커 소켓 마운트, 영속 gradle 캐시 볼륨을 갖춰 실행한다. 인자를 생략하면 `test`, 특정 태스크만 돌리려면 `rtest.sh cleanTest test --tests "com.getit.notify.*"`처럼 넘긴다.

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

## 테스트

596개 테스트, 71개 클래스, 실패 0건이 이 브랜치의 기준선이다(`rtest.sh cleanTest test`). 통합 테스트는 Testcontainers로 실제 MySQL을 띄운다. `com.getit.chat.*` 메인 소스와 리포 전반의 `StatusResultMatchers.isUnprocessableEntity()`/`JsonNode.asText()` 사용에서 나오는 `compileTestJava` deprecation 경고는 이 브랜치 이전부터 있던 것이며 이 브랜치에서 고치지 않았다.
