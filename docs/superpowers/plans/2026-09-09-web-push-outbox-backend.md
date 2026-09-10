# 웹 푸시 알림 1단계(백엔드) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 알림 발송을 요청 흐름에서 떼어내 대기줄(아웃박스)로 옮기고, 웹 푸시를 기본 채널로 추가하며 문자를 기본 꺼짐인 선택 채널로 내린다.

**Architecture:** 호출자 트랜잭션 안에서 `notification` 원본과 `notification_delivery` 대기줄 줄을 함께 저장하고, 5초 주기 스케줄러가 대기줄을 읽어 채널별로 발송한다. 채널은 `NotificationChannel` 인터페이스 구현이며 채널 추가는 클래스 하나 추가로 끝난다. 발송이 커밋 밖으로 나갔으므로 채널은 DB를 자유롭게 읽는다.

**Tech Stack:** Java 21, Spring Boot 4.1.1, JPA/Hibernate, Flyway, MySQL 8.4, `dev.blanke.webpush:webpush:6.1.3`, `dev.blanke.webpush.jwt:webpush-jwt-nimbus:6.1.3`, JUnit 5 + AssertJ + Mockito + Testcontainers

**Spec:** `docs/superpowers/specs/2026-09-09-web-push-notifications-design.md`

**범위:** 설계 §14의 1단계만. 2단계(프론트엔드 PWA)와 3단계(채팅 푸시)는 별도 계획이다.

## Global Constraints

- 알림의 원본은 `notification` 테이블이다. 대기줄과 채널은 보조 수단이며 원본을 대체하지 않는다
- 원본 저장과 대기줄 등록은 **호출자 트랜잭션 안**에서 일어난다. 롤백된 트랜잭션은 둘 다 남기지 않는다
- 발송은 **호출자 트랜잭션 밖**, 스케줄러에서만 일어난다. `afterCommit`으로 발송하지 않는다
- 발송 실패는 거래 상태를 바꾸지 않는다. 예외를 호출자로 전파하지 않는다 (`AP-NOTIFY-002`)
- 발송 성공·실패 기록을 남기지 않는다. 성공한 대기줄 줄은 삭제하고, 포기한 줄만 `abandoned_at`에 시각을 찍는다
- 대기줄에 상태 컬럼(`status`)을 두지 않는다. 상태 어휘를 늘리지 않는다 (루트 `CLAUDE.md`)
- 웹 푸시 수신 여부의 유일한 근거는 `push_subscription` 행의 존재다. `notification_channel_setting`에 `WEB_PUSH` 줄을 만들지 않는다
- `notification_channel_setting`에 줄이 없으면 꺼짐이다. 스키마 기본값으로 "켜짐"을 표현하지 않는다
- 알림 본문에 제공자 원문 payload·카드번호 전체·CVC·기관 인증정보·내부 정기결제 식별자를 넣지 않는다 (`AP-NOTIFY-003`)
- 푸시 본문은 `notification` 행과 같은 문구를 쓴다. 푸시 전용 문구를 따로 만들지 않는다
- 일꾼 수치: 주기 `PT5S`, 한 번에 50줄, 재시도 간격 5분, 재시도 한도 5회, 푸시 TTL 86400초
- 컬럼 이름의 정본은 `docs/erd/getit-erd.md`다. 메서드·경로·필드명·오류코드의 정본은 `docs/api/account-api.md`다
- HTTP 오류: 스키마에 없는 필드 **400**, 값 부적합 **422**, 타인 소유 리소스 **403**, 없는 기능 **404**, 상태·멱등 충돌 **409** (`escrow-order-requirements.md` §1.2)
- 커밋 메시지는 Conventional Commits, 한국어, 끝에 마침표 없음. Jira 키를 쓰지 않는다
- 자동 CI가 없다. 각 태스크의 테스트 실행 명령과 결과를 MR 본문에 적는다

**테스트 실행 환경** — Testcontainers가 WSL 로컬에서 돌지 않는다(Docker 없음). 배포 서버에서 컨테이너로 돌린다.

```bash
ssh -i ~/J15B105T.pem ubuntu@j15b105.p.ssafy.io
# 소스를 서버로 옮긴 뒤 (Jenkins 워크스페이스 또는 수동 복사)
sudo docker run --rm --network host \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD/backend":/src -v getit-gradle-cache:/gradle-home \
  -w /src -e GRADLE_USER_HOME=/gradle-home \
  eclipse-temurin:21-jdk ./gradlew --no-daemon test --tests 'com.getit.notify.*'
```

`--network host`가 없으면 ufw가 Ryuk 연결을 막아 실패한다.

---

## File Structure

**새 패키지 `com.getit.notify`** — 알림 관련 전부가 여기 모인다. 지금 `com.getit.account`에 있고 그 패키지는 파일이 47개다. 알림은 계정 기능이 아니라 모든 도메인이 쓴다.

| 파일 | 책임 |
|---|---|
| `notify/Notification.java` | 원본 엔터티 (이전) |
| `notify/NotificationRepository.java` | 원본 저장소 (이전) |
| `notify/NotificationService.java` | 알림함 조회·읽음 (이전) |
| `notify/NotificationController.java` | 알림함 API (이전) |
| `notify/NotificationErrors.java` | 알림함 오류 (이전) |
| `notify/dto/*` | 알림함 DTO 3개 (이전) |
| `notify/NotificationPublisher.java` | 원본 저장 + 대기줄 등록. 트랜잭션 규약 소유 |
| `notify/NotificationChannel.java` | 채널 인터페이스 |
| `notify/SmsChannel.java` | 문자 채널 |
| `notify/WebPushChannel.java` | 웹 푸시 채널 |
| `notify/WebPushSender.java` | 라이브러리 호출을 감싸 상태코드만 돌려준다 |
| `notify/WebPushConfig.java` | `PushService` 빈 |
| `notify/WebPushProperties.java` | VAPID 설정 |
| `notify/NotificationDelivery.java` | 대기줄 엔터티 |
| `notify/NotificationDeliveryRepository.java` | 대기줄 저장소 |
| `notify/NotificationDeliveryService.java` | 줄 하나를 발송하고 결과를 정리한다 |
| `notify/NotificationDeliveryWorker.java` | 주기 실행 |
| `notify/PushSubscription.java` | 구독 엔터티 |
| `notify/PushSubscriptionRepository.java` | 구독 저장소 |
| `notify/PushSubscriptionService.java` | 구독 등록·해지 |
| `notify/PushSubscriptionController.java` | 구독 API |
| `notify/NotificationChannelSetting.java` | 채널 설정 엔터티 |
| `notify/NotificationChannelSettingRepository.java` | 채널 설정 저장소 |
| `notify/NotificationSettingService.java` | 채널 설정 조회·변경 |
| `notify/NotificationSettingController.java` | 채널 설정 API |
| `notify/dto/PushSubscriptionRequest.java` 외 | 신규 DTO |

`SmsSender`는 `com.getit.account`에 남는다. 인증코드 발송이 그것을 쓰므로 알림 전용이 아니다. `public`이라 `notify`에서 참조할 수 있다.

---

## Task 1: 요구사항 문서 수정·신설

규범 원본을 먼저 고친다. 이 리포는 요구사항이 API·ERD·시퀀스의 근거이며, 코드를 먼저 쓰면 근거 없는 구현이 된다.

**Files:**
- Modify: `docs/requirements/automatic-purchase-requirements.md` (`AP-NOTIFY-001`·`AP-NOTIFY-002`)
- Modify: `docs/requirements/account-requirements.md` (`ACC-PUSH-001`~`004` 신설)

**Interfaces:**
- Consumes: 없음
- Produces: 요구사항 ID `ACC-PUSH-001`~`ACC-PUSH-004`. 이후 모든 태스크의 코드 주석과 커밋 본문이 이 ID를 인용한다

- [ ] **Step 1: `AP-NOTIFY-001` 규범 문장과 하위 항목 수정**

`docs/requirements/automatic-purchase-requirements.md` §7의 해당 항목을 아래로 바꾼다. **"백그라운드 Web Push는 구현하지 않는다" 줄을 삭제**하는 것이 요점이다.

```markdown
- **AP-NOTIFY-001** 웹 알림과 발송 대기 항목을 결과 트랜잭션 안에서 저장하고, 발송은 그 트랜잭션 밖에서 스케줄러가 수행한다.
  - 롤백된 트랜잭션은 알림도 발송 대기 항목도 남기지 않는다.
  - 발송 수단은 웹 푸시와 SMS 둘이다. 웹 푸시가 기본이고 SMS는 회원이 켠 경우에만 쓴다.
  - 발송 대기 항목은 발송에 성공하면 삭제하고, 재시도 한도를 넘기면 포기 시각을 남긴다. 발송 결과 자체는 저장하지 않는다.
```

매니페스트 표(§3)의 `AP-NOTIFY-001` 행과 인수조건 표의 `AC-AP-NOTIFY-001` 행도 같은 뜻으로 고친다.

- [ ] **Step 2: `AP-NOTIFY-002`를 보조 채널 일반으로 확장**

```markdown
- **AP-NOTIFY-002** 보조 채널(웹 푸시·SMS) 발송 실패는 롤백을 유발하지 않고 payment·order 상태를 바꾸지 않는다.
  - 보조 채널은 거래 상태의 원본이 아니다. 회원은 웹 알림함에서 같은 내용을 확인한다.
  - SMS 발신번호는 문자 발송 서비스에 사전 등록·인증하고, 웹 푸시 VAPID 키와 SMS API 키는 서버에서만 관리한다.
```

- [ ] **Step 3: `ACC-PUSH-001`~`004` 신설**

`docs/requirements/account-requirements.md`의 매니페스트 표에 네 행을, 규범 진술 절에 네 항목을, 인수조건 표에 네 행을 넣는다. **표 셀 안의 `|`는 `\|`로 이스케이프한다.**

매니페스트 표 행:

```markdown
| ACC-PUSH-001 | A push subscription is stored per device, and re-registering the same endpoint updates the owner instead of creating another row. |
| ACC-PUSH-002 | A subscription the push service reports as gone is deleted, and no further delivery is attempted to it. |
| ACC-PUSH-003 | Notification channels are switched per channel, and SMS is off until the member turns it on. |
| ACC-PUSH-004 | A member without notification permission reads notifications only in the in-app list. |
```

규범 진술:

```markdown
- **ACC-PUSH-001** 회원의 기기마다 푸시 구독을 하나 저장하며, 같은 `endpoint`로 다시 등록하면 행을 새로 만들지 않고 소유 회원만 갱신한다.
  - 브라우저는 재구독 시 같은 `endpoint`를 준다. 멱등이 아니면 같은 기기의 행이 쌓여 같은 알림이 여러 번 발송된다.
- **ACC-PUSH-002** 푸시 서비스가 구독이 없다고 응답하면 그 구독을 삭제하고 더 이상 발송하지 않는다.
  - 회원이 브라우저를 지우거나 권한을 철회하면 구독이 조용히 죽는다. 남겨 두면 매 발송마다 헛호출을 한다.
- **ACC-PUSH-003** 알림 수단은 수단별로 켜고 끄며, SMS는 회원이 켜기 전까지 꺼져 있다.
  - 웹 푸시의 켜짐 여부는 구독의 존재가 말한다. 별도 설정 항목을 두지 않는다 — 두면 설정과 구독이 어긋날 때 어느 쪽이 참인지 정할 수 없다.
  - 알림 종류별로 수단을 다르게 정하지 않는다.
- **ACC-PUSH-004** 알림 권한이 없는 회원은 웹 알림함으로만 알림을 확인한다.
  - 웹 푸시는 브라우저 권한을, iOS는 홈 화면 설치를 추가로 요구한다. 회원이 아무 동작도 하지 않은 상태가 정상이며 그 회원에게는 어떤 수단도 발송되지 않는다.
```

인수조건 표 행:

```markdown
| AC-ACC-PUSH-001 | 같은 `endpoint`로 두 번 등록하면 `push_subscription` 행이 하나이고 `user_id`가 마지막 요청자다 |
| AC-ACC-PUSH-002 | 푸시 서비스가 404 또는 410을 응답하면 그 `push_subscription` 행이 삭제된다 |
| AC-ACC-PUSH-003 | 설정 행이 없는 회원에게는 SMS 발송 대기 항목이 만들어지지 않는다 |
| AC-ACC-PUSH-004 | 구독이 없고 SMS가 꺼진 회원에게 알림을 발행하면 `notification` 행만 남고 대기 항목은 0건이다 |
```

- [ ] **Step 4: 문서 검증 실행**

```bash
cd /home/ssafy/workspace/getit
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
```

이어서 루트 `CLAUDE.md`의 「문서 검증」 절에 있는 금지어 검사를 그 문서에서 복사해 실행한다. 여기 그 정규식을 옮겨 적지 않는다 — 적으면 이 계획 문서 자체가 검사에 걸린다.

Expected: `account-requirements.md`가 `39/39 mismatch=0`, 나머지 파일은 변화 없음. 금지어 검출 0건.

- [ ] **Step 5: 커밋**

```bash
git add docs/requirements/
git commit -m "docs(notify): 웹 푸시 요구사항을 신설하고 발송 경계를 다시 정한다"
```

---

## Task 2: `notify` 패키지 신설과 기존 알림 클래스 이전

동작을 바꾸지 않는 순수 이동이다. 이 태스크가 끝나도 테스트 결과가 이전과 같아야 한다.

**Files:**
- Create: `backend/src/main/java/com/getit/notify/` (아래 8개 파일 이동)
- Modify: `backend/src/main/java/com/getit/account/dto/NotificationItem.java` → `notify/dto/`로 이동
- Modify: `backend/src/test/java/com/getit/account/NotificationApiTest.java`, `NotificationPublishTest.java` → `test/java/com/getit/notify/`로 이동
- Modify: `backend/src/test/java/com/getit/dispute/DisputeApiTest.java` (import 갱신)

**Interfaces:**
- Consumes: 없음
- Produces: `com.getit.notify.Notification`, `com.getit.notify.NotificationRepository`, `com.getit.notify.NotificationPublisher`. 이후 태스크가 이 이름을 쓴다

- [ ] **Step 1: 이동 전 기준선 테스트 실행**

배포 서버에서 다음을 돌리고 결과를 적어 둔다. 이동 후 같은 결과가 나와야 한다.

```bash
./gradlew --no-daemon test --tests 'com.getit.account.Notification*'
```

Expected: PASS. 통과한 테스트 개수를 기록한다.

- [ ] **Step 2: 파일 이동**

```bash
cd /home/ssafy/workspace/getit/backend/src/main/java/com/getit
mkdir -p notify/dto
git mv account/Notification.java account/NotificationRepository.java \
       account/NotificationService.java account/NotificationController.java \
       account/NotificationErrors.java account/NotificationPublisher.java notify/
git mv account/dto/NotificationItem.java account/dto/NotificationListResponse.java \
       account/dto/NotificationReadResponse.java notify/dto/
cd ../../../../test/java/com/getit
mkdir -p notify
git mv account/NotificationApiTest.java account/NotificationPublishTest.java notify/
```

- [ ] **Step 3: 패키지 선언과 import 고치기**

이동한 11개 파일의 `package com.getit.account;` → `package com.getit.notify;`, `package com.getit.account.dto;` → `package com.getit.notify.dto;`로 바꾼다.

`notify` 안에서 `account`의 것을 쓰는 곳에 import를 추가한다.

- `NotificationPublisher` → `com.getit.account.SmsSender`, `com.getit.account.User`, `com.getit.account.UserRepository`
- `NotificationService`(알림함) → `com.getit.common.security.CurrentUserProvider` (이미 import되어 있음)

`DisputeApiTest.java`의 `com.getit.account.Notification` 참조를 `com.getit.notify.Notification`으로 바꾼다.

- [ ] **Step 4: 컴파일과 테스트**

```bash
./gradlew --no-daemon compileJava compileTestJava
./gradlew --no-daemon test --tests 'com.getit.notify.*' --tests 'com.getit.dispute.DisputeApiTest'
```

Expected: 컴파일 성공. Step 1과 **같은 개수**의 테스트가 PASS.

- [ ] **Step 5: 커밋**

```bash
git add -A backend/src
git commit -m "refactor(notify): 알림 클래스를 notify 패키지로 옮긴다"
```

---

## Task 3: 스키마 마이그레이션과 ERD 갱신

**Files:**
- Create: `backend/src/main/resources/db/migration/V21__add_push_notification_tables.sql`
- Modify: `docs/erd/getit-erd.md` (§1 테이블 목록, §3 새 절 셋, §3.14 문장 수정)

**Interfaces:**
- Consumes: Task 1의 `ACC-PUSH-001`~`004`
- Produces: 테이블 `push_subscription`, `notification_channel_setting`, `notification_delivery`. 컬럼 이름을 Task 4가 그대로 매핑한다

- [ ] **Step 1: 마이그레이션 작성**

```sql
-- 웹 푸시 알림. 근거는 ACC-PUSH-001~004와 AP-NOTIFY-001~002다.
-- 스키마 정본은 docs/erd/getit-erd.md다.

CREATE TABLE push_subscription (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    user_id    BIGINT       NOT NULL,
    endpoint   VARCHAR(512) NOT NULL,
    p256dh     VARCHAR(255) NOT NULL,
    auth       VARCHAR(64)  NOT NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ux_push_subscription_endpoint UNIQUE (endpoint),
    CONSTRAINT fk_push_subscription_user FOREIGN KEY (user_id) REFERENCES user (id),
    KEY ix_push_subscription_user (user_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE notification_channel_setting (
    user_id    BIGINT      NOT NULL,
    channel    VARCHAR(20) NOT NULL,
    enabled    BOOLEAN     NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (user_id, channel),
    CONSTRAINT fk_notification_channel_setting_user FOREIGN KEY (user_id) REFERENCES user (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE notification_delivery (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    user_id         BIGINT       NOT NULL,
    channel         VARCHAR(20)  NOT NULL,
    notification_id BIGINT       NULL,
    title           VARCHAR(120) NOT NULL,
    body            VARCHAR(500) NOT NULL,
    path            VARCHAR(255) NULL,
    dedup_key       VARCHAR(100) NULL,
    attempt_count   INT          NOT NULL DEFAULT 0,
    next_attempt_at DATETIME(6)  NOT NULL,
    abandoned_at    DATETIME(6)  NULL,
    created_at      DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT ux_notification_delivery_dedup UNIQUE (user_id, channel, dedup_key),
    CONSTRAINT fk_notification_delivery_user FOREIGN KEY (user_id) REFERENCES user (id),
    KEY ix_notification_delivery_due (abandoned_at, next_attempt_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
```

`notification_id`에 FK를 두지 않는다 — 채팅 알림은 원본 행이 없어 NULL이며 논리 참조다(ERD §3.14의 `ref_id`와 같은 취급).

`ux_notification_delivery_dedup`은 `dedup_key`가 NULL인 행끼리 충돌하지 않는다. MySQL이 UNIQUE 인덱스에서 NULL을 서로 다른 값으로 보기 때문이며, 거래 알림이 이 컬럼을 비워 두는 것이 이 성질에 기댄다.

- [ ] **Step 2: 마이그레이션이 적용되는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.BackendApplicationTests'
```

Expected: PASS. Flyway가 V21을 적용하고 컨텍스트가 뜬다.

- [ ] **Step 3: ERD 문서 갱신**

`docs/erd/getit-erd.md`에 넷을 한다.

1. §1 테이블 목록에 세 줄 추가

```markdown
| `push_subscription` | 기기별 웹 푸시 구독 | 알림 서비스 | `endpoint` 유니크로 재등록이 멱등이다(`ACC-PUSH-001`) |
| `notification_channel_setting` | 회원별 알림 수단 on/off | 알림 서비스 | 행이 없으면 꺼짐이다. `WEB_PUSH`는 넣지 않는다(`ACC-PUSH-003`) |
| `notification_delivery` | 발송 대기줄 | 알림 서비스 | 트랜잭션 안에서 등록하고 스케줄러가 발송한다(`AP-NOTIFY-001`) |
```

2. §3에 절 셋을 추가한다. 컬럼 표는 설계 문서 §4.1~§4.3을 그대로 옮기고, 각 표 아래에 설계의 근거 문단(유니크의 의미, 상태 컬럼을 두지 않는 이유, `dedup_key`가 NULL인 이유)을 넣는다.

3. §3 값 목록에 `notification_channel_setting.channel`의 허용값을 `SMS` 하나로 등록한다.

4. §3.14 `notification`의 `created_at` 설명과 표 아래 문단에서 "SMS는 `afterCommit`에서 발송한다"를 고친다.

```markdown
| `created_at` | `DATETIME(6)` | NOT NULL | — | `ix_notification_user` | 본인 | 저장 시각. 결과 트랜잭션 안에서 커밋하고 발송은 `notification_delivery`를 거쳐 스케줄러가 한다 |
```

```markdown
발송 결과는 저장하지 않는다. 웹 푸시와 SMS는 보조 채널이고 거래 상태의 원본이 아니며, 실패해도 이 행이 같은 내용을 웹 알림함에 남긴다(`AP-NOTIFY-002`).
```

- [ ] **Step 4: 문서 검증**

```bash
cd /home/ssafy/workspace/getit
grep -c "push_subscription\|notification_channel_setting\|notification_delivery" docs/erd/getit-erd.md
```

루트 `CLAUDE.md`의 금지어 검사를 `docs/erd/`에 대해서도 실행한다.

Expected: 세 테이블 이름이 검출된다. 금지어 0건.

- [ ] **Step 5: 커밋**

```bash
git add backend/src/main/resources/db/migration/V21__add_push_notification_tables.sql docs/erd/getit-erd.md
git commit -m "feat(notify): 푸시 구독·채널 설정·발송 대기줄 스키마를 추가한다"
```

---

## Task 4: 엔터티와 저장소

**Files:**
- Create: `backend/src/main/java/com/getit/notify/PushSubscription.java`
- Create: `backend/src/main/java/com/getit/notify/PushSubscriptionRepository.java`
- Create: `backend/src/main/java/com/getit/notify/NotificationChannelSetting.java`
- Create: `backend/src/main/java/com/getit/notify/NotificationChannelSettingRepository.java`
- Create: `backend/src/main/java/com/getit/notify/NotificationDelivery.java`
- Create: `backend/src/main/java/com/getit/notify/NotificationDeliveryRepository.java`
- Test: `backend/src/test/java/com/getit/notify/NotificationDeliveryEntityTest.java`

**Interfaces:**
- Consumes: Task 3의 테이블 셋
- Produces:
  - `PushSubscription.create(Long userId, String endpoint, String p256dh, String auth)` (public), `void reassign(Long userId, String p256dh, String auth)` (package-private), getter `getId/getUserId/getEndpoint/getP256dh/getAuth`
  - `PushSubscriptionRepository extends JpaRepository<PushSubscription, Long>` — `boolean existsByUserId(Long)`, `List<PushSubscription> findByUserId(Long)`, `Optional<PushSubscription> findByEndpoint(String)`
  - `NotificationChannelSetting.of(Long userId, String channel, boolean enabled, Instant now)` (public), `void change(boolean enabled, Instant now)` (package-private), `boolean isEnabled()`, 상수 `NotificationChannelSetting.SMS = "SMS"`, 중첩 클래스 `NotificationChannelSetting.Key(Long userId, String channel)`
  - `NotificationChannelSettingRepository extends JpaRepository<NotificationChannelSetting, NotificationChannelSetting.Key>` — `Optional<NotificationChannelSetting> findByUserIdAndChannel(Long, String)`
  - `NotificationDelivery.create(Long userId, String channel, Long notificationId, String title, String body, String path, String dedupKey, Instant firstAttemptAt)` (public), `void refresh(String title, String body, String path, Instant nextAttemptAt)`·`void failed(Instant nextAttemptAt, int maxAttempts, Instant now)` (package-private), getter `getId/getUserId/getChannel/getNotificationId/getTitle/getBody/getPath/getDedupKey/getAttemptCount/getAbandonedAt`
  - `NotificationDeliveryRepository extends JpaRepository<NotificationDelivery, Long>` — `List<Long> findDue(Instant now, int limit)`, `Optional<NotificationDelivery> findByUserIdAndChannelAndDedupKey(Long, String, String)`

- [ ] **Step 1: 실패하는 테스트 작성**

`backend/src/test/java/com/getit/notify/NotificationDeliveryEntityTest.java`

```java
package com.getit.notify;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 대기줄 줄의 재시도·포기 규칙. 정본은 {@code AP-NOTIFY-001}과 설계 §5.2다.
 *
 * <p>DB가 필요 없는 순수 상태 전이라 Testcontainers 없이 돈다.
 */
class NotificationDeliveryEntityTest {

    private static final int MAX_ATTEMPTS = 5;
    private static final Instant NOW = Instant.parse("2026-09-09T00:00:00Z");

    @Test
    @DisplayName("한 번 실패하면 시도 횟수가 오르고 다음 시도 시각이 미뤄진다")
    void failedOnce() {
        NotificationDelivery delivery = sample();

        delivery.failed(NOW.plusSeconds(300), MAX_ATTEMPTS, NOW);

        assertThat(delivery.getAttemptCount()).isEqualTo(1);
        assertThat(delivery.getAbandonedAt()).isNull();
    }

    @Test
    @DisplayName("5회째 실패면 포기 시각을 찍고 묶음 표시를 비운다")
    void abandonedAtLimit() {
        NotificationDelivery delivery = sample();

        for (int i = 0; i < MAX_ATTEMPTS; i++) {
            delivery.failed(NOW.plusSeconds(300), MAX_ATTEMPTS, NOW);
        }

        assertThat(delivery.getAttemptCount()).isEqualTo(MAX_ATTEMPTS);
        assertThat(delivery.getAbandonedAt()).isEqualTo(NOW);
        assertThat(delivery.getDedupKey()).isNull();
    }

    private static NotificationDelivery sample() {
        return NotificationDelivery.create(
                7L, "WEB_PUSH", 11L, "제목", "본문", "/trade/9107", "CHAT_ROOM:12", NOW);
    }
}
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationDeliveryEntityTest'
```

Expected: 컴파일 실패 — `NotificationDelivery` 심볼을 찾을 수 없다.

- [ ] **Step 3: 엔터티 셋과 저장소 셋 작성**

`NotificationDelivery.java`

```java
package com.getit.notify;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 발송 대기줄 1건. 스키마 정본은 docs/erd/getit-erd.md다.
 *
 * <p><b>상태 컬럼이 없다.</b> 발송에 성공하면 이 행을 지우므로 남아 있는 행이 곧 "아직 못 보낸
 * 것"이고, 재시도 한도를 넘긴 것만 {@code abandonedAt}에 시각이 찍힌다. 상태 어휘를 늘리지
 * 않는다는 리포 규칙(루트 CLAUDE.md)에 따른 선택이며, 덤으로 테이블이 자라지 않는다.
 *
 * <p>{@code notificationId}가 NULL인 경우가 있다 — 채팅 새 메시지는 웹 알림함에 원본을 남기지
 * 않는다({@code OFFER-CHAT-011}). 이 행이 보낼 내용을 직접 들고 있어 발송에 지장이 없다.
 */
@Entity
@Table(name = "notification_delivery")
public class NotificationDelivery extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 20)
    private String channel;

    /** 웹 알림함 원본의 PK이며 논리 참조다. 채팅 알림은 NULL이다. */
    @Column(name = "notification_id")
    private Long notificationId;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 500)
    private String body;

    @Column(length = 255)
    private String path;

    /** 같은 값이면 새 행을 만들지 않고 이 행을 갱신한다. 거래 알림은 NULL이다. */
    @Column(name = "dedup_key", length = 100)
    private String dedupKey;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount;

    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;

    @Column(name = "abandoned_at")
    private Instant abandonedAt;

    protected NotificationDelivery() {
    }

    public static NotificationDelivery create(Long userId, String channel, Long notificationId,
            String title, String body, String path, String dedupKey, Instant firstAttemptAt) {
        NotificationDelivery delivery = new NotificationDelivery();
        delivery.userId = userId;
        delivery.channel = channel;
        delivery.notificationId = notificationId;
        delivery.title = title;
        delivery.body = body;
        delivery.path = path;
        delivery.dedupKey = dedupKey;
        delivery.attemptCount = 0;
        delivery.nextAttemptAt = firstAttemptAt;
        return delivery;
    }

    /** 채팅 몰림 합치기에서 본문만 최신으로 바꾼다({@code OFFER-CHAT-011}). */
    void refresh(String title, String body, String path, Instant nextAttemptAt) {
        this.title = title;
        this.body = body;
        this.path = path;
        this.nextAttemptAt = nextAttemptAt;
    }

    /**
     * 발송 실패 1회를 기록한다.
     *
     * <p>한도에 닿으면 {@code dedupKey}를 비운다. 비우지 않으면 포기한 옛 행이 유니크 제약으로
     * 같은 묶음의 새 알림을 막는다.
     */
    void failed(Instant nextAttemptAt, int maxAttempts, Instant now) {
        this.attemptCount++;
        if (this.attemptCount >= maxAttempts) {
            this.abandonedAt = now;
            this.dedupKey = null;
            return;
        }
        this.nextAttemptAt = nextAttemptAt;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getChannel() {
        return channel;
    }

    public Long getNotificationId() {
        return notificationId;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    public String getPath() {
        return path;
    }

    public String getDedupKey() {
        return dedupKey;
    }

    public int getAttemptCount() {
        return attemptCount;
    }

    public Instant getAbandonedAt() {
        return abandonedAt;
    }
}
```

`NotificationDeliveryRepository.java`

```java
package com.getit.notify;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationDeliveryRepository extends JpaRepository<NotificationDelivery, Long> {

    /**
     * 보낼 때가 된 줄의 PK를 오래된 순으로. 포기한 줄은 제외한다.
     *
     * <p>엔터티가 아니라 PK만 읽는다 — 줄마다 자기 트랜잭션에서 다시 읽어 처리하므로
     * 여기서 영속 상태를 들고 나갈 이유가 없다({@code AutoConfirmScheduler}와 같은 방식).
     */
    @Query(value = """
            SELECT id FROM notification_delivery
             WHERE abandoned_at IS NULL AND next_attempt_at <= :now
             ORDER BY next_attempt_at
             LIMIT :limit
            """, nativeQuery = true)
    List<Long> findDue(@Param("now") Instant now, @Param("limit") int limit);

    Optional<NotificationDelivery> findByUserIdAndChannelAndDedupKey(
            Long userId, String channel, String dedupKey);
}
```

`PushSubscription.java`

```java
package com.getit.notify;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 기기 하나의 웹 푸시 구독. 스키마 정본은 docs/erd/getit-erd.md다.
 *
 * <p>{@code endpoint}가 유니크다. 브라우저는 재구독 시 같은 값을 주므로 그때는 행을 새로 만들지
 * 않고 소유 회원만 갱신한다({@code ACC-PUSH-001}). 기기를 다른 계정이 쓰면 소유자가 바뀐다.
 *
 * <p>{@code p256dh}와 {@code auth}는 브라우저가 만든 본문 암호화 재료다. 제공자 비밀값은 아니지만
 * 응답에 나갈 이유가 없어 API 노출을 두지 않는다.
 */
@Entity
@Table(name = "push_subscription")
public class PushSubscription extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 512)
    private String endpoint;

    @Column(nullable = false, length = 255)
    private String p256dh;

    @Column(nullable = false, length = 64)
    private String auth;

    protected PushSubscription() {
    }

    public static PushSubscription create(Long userId, String endpoint, String p256dh, String auth) {
        PushSubscription subscription = new PushSubscription();
        subscription.userId = userId;
        subscription.endpoint = endpoint;
        subscription.p256dh = p256dh;
        subscription.auth = auth;
        return subscription;
    }

    void reassign(Long userId, String p256dh, String auth) {
        this.userId = userId;
        this.p256dh = p256dh;
        this.auth = auth;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getEndpoint() {
        return endpoint;
    }

    public String getP256dh() {
        return p256dh;
    }

    public String getAuth() {
        return auth;
    }
}
```

`PushSubscriptionRepository.java`

```java
package com.getit.notify;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {

    boolean existsByUserId(Long userId);

    List<PushSubscription> findByUserId(Long userId);

    Optional<PushSubscription> findByEndpoint(String endpoint);
}
```

`NotificationChannelSetting.java`

```java
package com.getit.notify;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;

/**
 * 회원별 알림 수단 on/off. 스키마 정본은 docs/erd/getit-erd.md다.
 *
 * <p><b>행이 없으면 꺼짐이다</b>({@code ACC-PUSH-003}). 그래서 "SMS 기본 꺼짐"이 스키마 기본값도
 * 코드 상수도 없이 성립한다 — 기본값을 두 곳에 적으면 반드시 갈라진다.
 *
 * <p>{@code WEB_PUSH}는 이 테이블에 넣지 않는다. 웹 푸시의 켜짐 여부는 {@link PushSubscription}
 * 행의 존재가 말한다. 둘 다 두면 어긋날 때 어느 쪽이 참인지 정할 수 없다.
 */
@Entity
@Table(name = "notification_channel_setting")
@IdClass(NotificationChannelSetting.Key.class)
public class NotificationChannelSetting {

    /** 이 테이블에 들어오는 유일한 채널. 값 목록의 정본은 ERD §3이다. */
    public static final String SMS = "SMS";

    @Id
    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Id
    @Column(nullable = false, length = 20)
    private String channel;

    @Column(nullable = false)
    private boolean enabled;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected NotificationChannelSetting() {
    }

    public static NotificationChannelSetting of(Long userId, String channel, boolean enabled,
            Instant now) {
        NotificationChannelSetting setting = new NotificationChannelSetting();
        setting.userId = userId;
        setting.channel = channel;
        setting.enabled = enabled;
        setting.updatedAt = now;
        return setting;
    }

    void change(boolean enabled, Instant now) {
        this.enabled = enabled;
        this.updatedAt = now;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public Long getUserId() {
        return userId;
    }

    public String getChannel() {
        return channel;
    }

    /** 복합 PK. `@IdClass`가 요구한다. */
    public static class Key implements Serializable {
        private Long userId;
        private String channel;

        public Key() {
        }

        public Key(Long userId, String channel) {
            this.userId = userId;
            this.channel = channel;
        }

        @Override
        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof Key key)) {
                return false;
            }
            return Objects.equals(userId, key.userId) && Objects.equals(channel, key.channel);
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, channel);
        }
    }
}
```

`NotificationChannelSettingRepository.java`

```java
package com.getit.notify;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationChannelSettingRepository
        extends JpaRepository<NotificationChannelSetting, NotificationChannelSetting.Key> {

    Optional<NotificationChannelSetting> findByUserIdAndChannel(Long userId, String channel);
}
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationDeliveryEntityTest'
./gradlew --no-daemon test --tests 'com.getit.BackendApplicationTests'
```

Expected: 둘 다 PASS. 뒤쪽은 엔터티 매핑이 실제 스키마와 맞는지를 확인한다 — 컬럼 이름이 틀리면 컨텍스트 기동에서 실패한다.

- [ ] **Step 5: 커밋**

```bash
git add backend/src/main/java/com/getit/notify backend/src/test/java/com/getit/notify
git commit -m "feat(notify): 구독·채널 설정·대기줄 엔터티와 저장소를 추가한다"
```

---

## Task 5: 채널 인터페이스와 문자 채널

기존 `NotificationPublisher`의 SMS 발송 로직을 `SmsChannel`로 옮긴다. 이 태스크가 끝나도 발송 시점은 아직 커밋 직후다 — 대기줄 전환은 Task 7·8이다. 여기서는 **채널 경계만** 만든다.

**Files:**
- Create: `backend/src/main/java/com/getit/notify/NotificationChannel.java`
- Create: `backend/src/main/java/com/getit/notify/SmsChannel.java`
- Test: `backend/src/test/java/com/getit/notify/SmsChannelTest.java`

**Interfaces:**
- Consumes: Task 4의 `NotificationChannelSettingRepository`, `NotificationDelivery`
- Produces:
  - `NotificationChannel` (public) — `String name()`, `boolean canSend(Long userId)`, `void send(Long userId, NotificationDelivery delivery)`
  - `SmsChannel implements NotificationChannel` (package-private `@Component`) — `name()`이 `NotificationChannelSetting.SMS`를 돌려준다

- [ ] **Step 1: 실패하는 테스트 작성**

`backend/src/test/java/com/getit/notify/SmsChannelTest.java`

```java
package com.getit.notify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.getit.account.SmsSender;
import com.getit.account.User;
import com.getit.account.UserRepository;
import com.getit.common.security.CorsProperties;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 문자 채널의 발송 가능 판정. 정본은 {@code ACC-PUSH-003}·{@code ACC-PHONE-004}다.
 *
 * <p>요점 둘. <b>설정 행이 없으면 꺼짐</b>이고, <b>인증된 번호가 없으면 보내지 않는다.</b>
 */
class SmsChannelTest {

    private static final Long USER = 7L;
    private static final Instant NOW = Instant.parse("2026-09-09T00:00:00Z");

    private final NotificationChannelSettingRepository settings =
            mock(NotificationChannelSettingRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final SmsSender smsSender = mock(SmsSender.class);
    private final CorsProperties cors = new CorsProperties(List.of("https://j15b105.p.ssafy.io"));

    private final SmsChannel channel = new SmsChannel(settings, users, smsSender, cors);

    @Test
    @DisplayName("설정 행이 없으면 보낼 수 없다")
    void offWhenNoSettingRow() {
        when(settings.findByUserIdAndChannel(USER, "SMS")).thenReturn(Optional.empty());

        assertThat(channel.canSend(USER)).isFalse();
        verifyNoInteractions(smsSender);
    }

    @Test
    @DisplayName("설정이 켜져 있어도 인증된 번호가 없으면 보낼 수 없다")
    void offWhenPhoneNotVerified() {
        when(settings.findByUserIdAndChannel(USER, "SMS"))
                .thenReturn(Optional.of(NotificationChannelSetting.of(USER, "SMS", true, NOW)));
        when(users.findById(USER)).thenReturn(Optional.empty());

        assertThat(channel.canSend(USER)).isFalse();
    }

    @Test
    @DisplayName("본문에 제목·본문과 경로 링크를 한 줄씩 담는다")
    void sendsTextWithLink() {
        User user = mock(User.class);
        when(user.getPhoneNumber()).thenReturn("01055556666");
        when(user.getPhoneVerifiedAt()).thenReturn(NOW);
        when(users.findById(USER)).thenReturn(Optional.of(user));

        channel.send(USER, NotificationDelivery.create(
                USER, "SMS", 11L, "체결", "아이유 콘서트 1석", "/trade/9107", null, NOW));

        verify(smsSender).send("01055556666",
                "체결\n아이유 콘서트 1석\nhttps://j15b105.p.ssafy.io/trade/9107");
    }

    @Test
    @DisplayName("경로가 없으면 링크 줄을 붙이지 않는다")
    void sendsTextWithoutLink() {
        User user = mock(User.class);
        when(user.getPhoneNumber()).thenReturn("01055556666");
        when(user.getPhoneVerifiedAt()).thenReturn(NOW);
        when(users.findById(USER)).thenReturn(Optional.of(user));

        channel.send(USER, NotificationDelivery.create(
                USER, "SMS", 11L, "체결", "아이유 콘서트 1석", null, null, NOW));

        verify(smsSender).send("01055556666", "체결\n아이유 콘서트 1석");
    }
}
```

`CorsProperties`의 생성자 모양이 다르면(레코드 컴포넌트 이름·개수) 그 정의를 읽고 맞춘다. `backend/src/main/java/com/getit/common/security/CorsProperties.java`를 확인한다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.SmsChannelTest'
```

Expected: 컴파일 실패 — `SmsChannel`, `NotificationChannel` 심볼을 찾을 수 없다.

- [ ] **Step 3: 인터페이스와 구현 작성**

`NotificationChannel.java`

```java
package com.getit.notify;

/**
 * 알림 전달 수단 하나. 구현을 추가하는 것이 채널을 늘리는 유일한 방법이며,
 * {@link NotificationPublisher}와 {@link NotificationDeliveryWorker}는 바뀌지 않는다.
 *
 * <p><b>이 인터페이스의 메서드는 호출자 트랜잭션 밖에서 불린다.</b> 발송은 스케줄러가 하므로
 * DB를 자유롭게 읽어도 된다({@code AP-NOTIFY-001}).
 *
 * <p>{@link #canSend}는 대기줄 등록 시점과 발송 시점에 각각 한 번 불린다. 등록 시점 판정은
 * 보낼 수 없는 채널의 줄을 애초에 만들지 않기 위한 것이고, 발송 시점 판정은 그 사이에 회원이
 * 설정을 바꾼 경우를 걸러낸다.
 */
public interface NotificationChannel {

    /** 대기줄의 {@code channel} 컬럼에 저장되는 값. 값 목록의 정본은 ERD §3이다. */
    String name();

    /** 이 회원에게 이 수단으로 보낼 수 있는가. */
    boolean canSend(Long userId);

    /**
     * 실제 발송. 실패는 {@link RuntimeException}으로 던진다 — 호출자가 재시도를 관리한다.
     *
     * <p>예외를 삼키면 실패한 줄이 성공으로 지워져 알림이 조용히 사라진다.
     */
    void send(Long userId, NotificationDelivery delivery);
}
```

`SmsChannel.java`

```java
package com.getit.notify;

import com.getit.account.SmsSender;
import com.getit.account.User;
import com.getit.account.UserRepository;
import com.getit.common.security.CorsProperties;
import org.springframework.stereotype.Component;

/**
 * 문자 채널. 정본은 {@code ACC-PUSH-003}·{@code ACC-PHONE-004}·{@code AP-NOTIFY-002}다.
 *
 * <p><b>기본이 꺼짐이다.</b> {@code notification_channel_setting}에 켜진 행이 있어야 보낸다.
 * 행이 없는 상태가 곧 꺼짐이므로 기본값을 코드에 적지 않는다.
 *
 * <p>인증된 번호가 없으면 보내지 않는다({@code ACC-PHONE-004}). 인증되지 않은 번호로 보내면
 * 그 번호의 소유자가 아닌 사람에게 거래 내용이 간다.
 */
@Component
class SmsChannel implements NotificationChannel {

    private final NotificationChannelSettingRepository settings;
    private final UserRepository users;
    private final SmsSender smsSender;
    private final CorsProperties corsProperties;

    SmsChannel(NotificationChannelSettingRepository settings, UserRepository users,
            SmsSender smsSender, CorsProperties corsProperties) {
        this.settings = settings;
        this.users = users;
        this.smsSender = smsSender;
        this.corsProperties = corsProperties;
    }

    @Override
    public String name() {
        return NotificationChannelSetting.SMS;
    }

    @Override
    public boolean canSend(Long userId) {
        boolean enabled = settings.findByUserIdAndChannel(userId, name())
                .map(NotificationChannelSetting::isEnabled)
                .orElse(false);
        return enabled && verifiedPhoneNumber(userId) != null;
    }

    @Override
    public void send(Long userId, NotificationDelivery delivery) {
        String phoneNumber = verifiedPhoneNumber(userId);
        if (phoneNumber == null) {
            // 판정과 발송 사이에 번호가 바뀐 경우다. 던지지 않는다 — 재시도해도 결과가 같다.
            return;
        }
        smsSender.send(phoneNumber, text(delivery));
    }

    private String verifiedPhoneNumber(Long userId) {
        return users.findById(userId)
                .filter(user -> user.getPhoneVerifiedAt() != null)
                .map(User::getPhoneNumber)
                .orElse(null);
    }

    /**
     * 문자 본문. 경로가 있으면 오리진을 붙여 링크 한 줄을 더한다.
     *
     * <p>오리진은 새 프로퍼티를 만들지 않고 {@code getit.cors.allowed-origins}의 첫 항목을 쓴다.
     * 그게 프론트엔드 오리진이고, 두 곳에 적으면 배포 도메인이 생길 때 한쪽만 바뀐다.
     */
    private String text(NotificationDelivery delivery) {
        String text = delivery.getTitle() + "\n" + delivery.getBody();
        String path = delivery.getPath();
        if (path == null || path.isBlank()) {
            return text;
        }
        return text + "\n" + corsProperties.allowedOrigins().get(0) + path;
    }
}
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.SmsChannelTest'
```

Expected: 4개 PASS.

- [ ] **Step 5: 커밋**

```bash
git add backend/src/main/java/com/getit/notify backend/src/test/java/com/getit/notify
git commit -m "feat(notify): 알림 채널 인터페이스와 문자 채널을 분리한다"
```

---

## Task 6: VAPID 설정과 웹 푸시 채널

**Files:**
- Modify: `backend/build.gradle` (의존성 둘)
- Create: `backend/src/main/java/com/getit/notify/WebPushProperties.java`
- Create: `backend/src/main/java/com/getit/notify/WebPushConfig.java`
- Create: `backend/src/main/java/com/getit/notify/WebPushSender.java`
- Create: `backend/src/main/java/com/getit/notify/WebPushChannel.java`
- Modify: `backend/src/main/resources/application.yml`
- Modify: `deploy/.env.example`, `deploy/.env.dev.example`, `backend/.env.example`
- Test: `backend/src/test/java/com/getit/notify/WebPushChannelTest.java`

**Interfaces:**
- Consumes: Task 4의 `PushSubscriptionRepository`, Task 5의 `NotificationChannel`
- Produces:
  - `WebPushSender` — `int send(PushSubscription subscription, String payloadJson)`. 푸시 서비스의 HTTP 상태코드를 돌려준다
  - `WebPushChannel implements NotificationChannel` — `name()`이 `"WEB_PUSH"`를 돌려준다
  - 상수 `WebPushChannel.WEB_PUSH = "WEB_PUSH"`

- [ ] **Step 1: 의존성 추가**

`backend/build.gradle`의 `dependencies` 블록에 두 줄을 넣는다.

```groovy
	implementation 'dev.blanke.webpush:webpush:6.1.3'
	implementation 'dev.blanke.webpush.jwt:webpush-jwt-nimbus:6.1.3'
```

`webpush`는 BouncyCastle만 끌어오고 HTTP는 JDK의 `java.net.http.HttpClient`를 쓴다. `webpush-jwt-nimbus`는 nimbus-jose-jwt를 쓰는데 그것은 `spring-security-oauth2-jose`가 이미 끌어온다.

```bash
./gradlew --no-daemon dependencies --configuration runtimeClasspath | grep -iE "webpush|bcprov|nimbus"
```

Expected: `dev.blanke.webpush:webpush:6.1.3`, `dev.blanke.webpush.jwt:webpush-jwt-nimbus:6.1.3`, `org.bouncycastle:bcprov-jdk18on`, `com.nimbusds:nimbus-jose-jwt`가 보인다. **Apache HttpClient 4(`org.apache.httpcomponents:httpclient`)가 없어야 한다.**

- [ ] **Step 2: 실패하는 테스트 작성**

`backend/src/test/java/com/getit/notify/WebPushChannelTest.java`

```java
package com.getit.notify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * 웹 푸시 채널. 정본은 {@code ACC-PUSH-001}·{@code ACC-PUSH-002}와 설계 §5.3~§5.4다.
 *
 * <p>요점 셋. <b>구독이 없으면 보낼 수 없고</b>, <b>기기마다 한 번씩 보내고</b>,
 * <b>404·410은 그 구독을 지운다.</b>
 */
class WebPushChannelTest {

    private static final Long USER = 7L;
    private static final Instant NOW = Instant.parse("2026-09-09T00:00:00Z");

    private final PushSubscriptionRepository subscriptions = mock(PushSubscriptionRepository.class);
    private final WebPushSender sender = mock(WebPushSender.class);
    private final WebPushChannel channel = new WebPushChannel(subscriptions, sender);

    @Test
    @DisplayName("구독이 없으면 보낼 수 없다")
    void cannotSendWithoutSubscription() {
        when(subscriptions.existsByUserId(USER)).thenReturn(false);

        assertThat(channel.canSend(USER)).isFalse();
    }

    @Test
    @DisplayName("기기마다 한 번씩 보낸다")
    void sendsPerDevice() {
        PushSubscription first = PushSubscription.create(USER, "https://a", "k1", "a1");
        PushSubscription second = PushSubscription.create(USER, "https://b", "k2", "a2");
        when(subscriptions.findByUserId(USER)).thenReturn(List.of(first, second));
        when(sender.send(any(), anyString())).thenReturn(201);

        channel.send(USER, delivery());

        verify(sender, times(2)).send(any(), anyString());
    }

    @Test
    @DisplayName("410이면 그 구독을 지우고 예외를 던지지 않는다")
    void deletesGoneSubscription() {
        PushSubscription gone = PushSubscription.create(USER, "https://gone", "k", "a");
        when(subscriptions.findByUserId(USER)).thenReturn(List.of(gone));
        when(sender.send(any(), anyString())).thenReturn(410);

        channel.send(USER, delivery());

        verify(subscriptions).delete(gone);
    }

    @Test
    @DisplayName("그 밖의 오류 상태코드는 예외로 올려 재시도를 유발한다")
    void throwsOnOtherFailure() {
        PushSubscription alive = PushSubscription.create(USER, "https://alive", "k", "a");
        when(subscriptions.findByUserId(USER)).thenReturn(List.of(alive));
        when(sender.send(any(), anyString())).thenReturn(503);

        assertThatThrownBy(() -> channel.send(USER, delivery()))
                .isInstanceOf(RuntimeException.class);
    }

    @Test
    @DisplayName("payload에 제목·본문·경로를 담는다")
    void payloadCarriesTitleBodyPath() {
        PushSubscription alive = PushSubscription.create(USER, "https://alive", "k", "a");
        when(subscriptions.findByUserId(USER)).thenReturn(List.of(alive));
        when(sender.send(any(), anyString())).thenReturn(201);

        channel.send(USER, delivery());

        verify(sender).send(alive,
                "{\"title\":\"체결\",\"body\":\"아이유 콘서트 1석\",\"path\":\"/trade/9107\"}");
    }

    private static NotificationDelivery delivery() {
        return NotificationDelivery.create(
                USER, "WEB_PUSH", 11L, "체결", "아이유 콘서트 1석", "/trade/9107", null, NOW);
    }
}
```

- [ ] **Step 3: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.WebPushChannelTest'
```

Expected: 컴파일 실패 — `WebPushChannel`, `WebPushSender` 심볼을 찾을 수 없다.

- [ ] **Step 4: 설정·발송기·채널 작성**

`WebPushProperties.java`

```java
package com.getit.notify;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * VAPID 설정. 계약의 정본은 docs/integrations/web-push-contract.md다.
 *
 * <p>{@code publicKey}나 {@code privateKey}가 비어 있으면 {@link WebPushConfig}가
 * {@code PushService} 빈을 만들지 않고, 그러면 {@link WebPushChannel}도 등록되지 않는다.
 * 키 없는 환경에서 웹 푸시 대기줄 줄이 쌓이지 않게 하려는 것이며, 솔라피와 같은 방식이다.
 *
 * <p><b>키는 환경마다 다르게 만든다.</b> 같은 키를 쓰면 개발 환경에서 만든 구독이 운영에서도
 * 유효해 알림이 섞인다. 그리고 <b>운영 키는 한 번 정하면 유지한다</b> — 교체하면 기존 구독이
 * 전부 무효가 되어 모든 회원이 다시 권한을 허용해야 한다.
 *
 * @param publicKey  base64url 공개키. 브라우저가 구독을 만들 때 쓰므로 응답으로 나간다
 * @param privateKey base64url 개인키. 서버에서만 관리하고 어떤 응답·로그에도 나가지 않는다
 * @param subject    VAPID 연락 주체. 배포 오리진을 쓴다
 */
@ConfigurationProperties(prefix = "getit.push.vapid")
public record WebPushProperties(String publicKey, String privateKey, String subject) {

    public boolean isConfigured() {
        return publicKey != null && !publicKey.isBlank()
                && privateKey != null && !privateKey.isBlank()
                && subject != null && !subject.isBlank();
    }
}
```

`WebPushConfig.java`

```java
package com.getit.notify;

import java.security.GeneralSecurityException;
import java.security.Security;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.jwt.nimbus.NimbusJwtFactory;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 웹 푸시 발송기 빈. 키가 설정된 환경에서만 만들어진다.
 *
 * <p>{@code PushService}는 요청마다 VAPID JWT를 서명하고 본문을 aes128gcm으로 암호화한다.
 * 암호 구현을 직접 쓰지 않는 이유가 그것이다.
 */
@Configuration
@ConditionalOnProperty(prefix = "getit.push.vapid", name = {"public-key", "private-key"})
class WebPushConfig {

    /**
     * 키 파싱이 secp256r1 곡선을 "BC" 제공자 이름으로 찾는다. 등록되지 않으면
     * {@code NoSuchProviderException}이 난다. 이미 등록돼 있으면 이 호출은 아무 일도 하지 않는다.
     */
    @Bean(destroyMethod = "close")
    PushService pushService(WebPushProperties properties) throws GeneralSecurityException {
        Security.addProvider(new BouncyCastleProvider());
        return PushService.builder()
                .withVapidPublicKey(properties.publicKey())
                .withVapidPrivateKey(properties.privateKey())
                .withVapidSubject(properties.subject())
                .withJwtFactory(new NimbusJwtFactory())
                .build();
    }
}
```

`WebPushSender.java`

```java
package com.getit.notify;

import java.net.http.HttpResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.stereotype.Component;

/**
 * 라이브러리 호출을 감싸 <b>HTTP 상태코드만</b> 돌려준다. 채널이 라이브러리 타입을 몰라도 되게
 * 하려는 것이고, 테스트에서 이 한 겹만 가짜로 바꾸면 실제 발송 없이 채널 규칙을 검증할 수 있다.
 *
 * <p><b>라이브러리의 {@code Notification}과 우리 엔터티 {@code Notification}이 이름이 같다.</b>
 * 같은 패키지의 우리 것이 단순 이름 경쟁에서 이기므로 라이브러리 쪽은 반드시 완전한 이름으로 쓴다.
 */
@Component
@ConditionalOnBean(nl.martijndwars.webpush.PushService.class)
class WebPushSender {

    /** 폰이 꺼져 있어도 24시간 안에 켜지면 전달된다. 설계 §5.2의 값이다. */
    private static final int TTL_SECONDS = 86400;

    private final nl.martijndwars.webpush.PushService pushService;

    WebPushSender(nl.martijndwars.webpush.PushService pushService) {
        this.pushService = pushService;
    }

    int send(PushSubscription subscription, String payloadJson) {
        try {
            nl.martijndwars.webpush.Notification notification =
                    nl.martijndwars.webpush.Notification.builder()
                            .endpoint(subscription.getEndpoint())
                            .userPublicKey(subscription.getP256dh())
                            .userAuth(subscription.getAuth())
                            .payload(payloadJson)
                            .ttl(TTL_SECONDS)
                            .build();
            HttpResponse<Void> response = pushService.send(notification);
            return response.statusCode();
        } catch (Exception e) {
            // 라이브러리가 checked Exception을 통째로 던진다. 채널이 재시도를 판단하게 올린다.
            throw new IllegalStateException("웹 푸시 발송에 실패했다", e);
        }
    }
}
```

`WebPushChannel.java`

```java
package com.getit.notify;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.stereotype.Component;

/**
 * 웹 푸시 채널. 정본은 {@code ACC-PUSH-001}·{@code ACC-PUSH-002}와 설계 §5.3~§5.4다.
 *
 * <p><b>구독의 존재가 이 채널의 스위치다</b>({@code ACC-PUSH-003}). 별도 설정 항목이 없다.
 *
 * <p>키가 없는 환경에서는 {@code PushService} 빈이 없어 이 채널도 등록되지 않는다. 그러면
 * 웹 푸시 대기줄 줄이 애초에 만들어지지 않는다.
 */
@Component
@ConditionalOnBean(nl.martijndwars.webpush.PushService.class)
class WebPushChannel implements NotificationChannel {

    static final String WEB_PUSH = "WEB_PUSH";

    private static final Logger log = LoggerFactory.getLogger(WebPushChannel.class);

    private static final int GONE = 410;
    private static final int NOT_FOUND = 404;

    private final PushSubscriptionRepository subscriptions;
    private final WebPushSender sender;

    WebPushChannel(PushSubscriptionRepository subscriptions, WebPushSender sender) {
        this.subscriptions = subscriptions;
        this.sender = sender;
    }

    @Override
    public String name() {
        return WEB_PUSH;
    }

    @Override
    public boolean canSend(Long userId) {
        return subscriptions.existsByUserId(userId);
    }

    /**
     * 기기마다 한 번씩 보낸다. 일부가 죽어 있고 일부가 살아 있는 것이 정상이며 각각 독립적으로
     * 처리한다.
     *
     * <p>죽은 구독(404·410)은 지우고 넘어간다 — 재시도해도 결과가 같다. 그 밖의 실패는 예외로
     * 올려 대기줄이 재시도하게 한다. 실패한 기기 때문에 성공한 기기에 다시 보내는 중복이 생기지만,
     * 푸시 태그가 폰 화면에서 합쳐 준다.
     */
    @Override
    public void send(Long userId, NotificationDelivery delivery) {
        String payload = payload(delivery);
        RuntimeException failure = null;
        for (PushSubscription subscription : subscriptions.findByUserId(userId)) {
            int status = sender.send(subscription, payload);
            if (status == GONE || status == NOT_FOUND) {
                subscriptions.delete(subscription);
                log.info("죽은 푸시 구독을 지웠다. user={}, status={}", userId, status);
                continue;
            }
            if (status >= 400) {
                failure = new IllegalStateException("웹 푸시가 " + status + "를 응답했다");
            }
        }
        if (failure != null) {
            throw failure;
        }
    }

    /**
     * 푸시 본문. <b>웹 알림함과 같은 문구를 쓴다.</b> 따로 만들면 {@code AP-NOTIFY-003}의 비밀값
     * 금지 규칙을 한쪽에만 적용하는 실수가 생긴다.
     *
     * <p>손으로 조립한다 — 필드가 셋이고 값에 따옴표와 역슬래시만 이스케이프하면 된다. 이 한 곳을
     * 위해 직렬화 설정을 끌어오지 않는다.
     */
    private static String payload(NotificationDelivery delivery) {
        return "{\"title\":\"" + escape(delivery.getTitle())
                + "\",\"body\":\"" + escape(delivery.getBody())
                + "\",\"path\":\"" + escape(delivery.getPath()) + "\"}";
    }

    private static String escape(String value) {
        if (value == null) {
            return "";
        }
        return value.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
    }
}
```

- [ ] **Step 5: `application.yml`과 예시 환경 파일 갱신**

`backend/src/main/resources/application.yml`의 `getit:` 아래에 넣는다. 기존 `sms:` 블록 옆이다.

```yaml
  push:
    vapid:
      public-key: ${GETIT_PUSH_VAPID_PUBLIC_KEY:}
      private-key: ${GETIT_PUSH_VAPID_PRIVATE_KEY:}
      subject: ${GETIT_PUSH_VAPID_SUBJECT:}
```

`backend/.env.example`, `deploy/.env.example`, `deploy/.env.dev.example` 세 파일에 이름만 적는다. **실제 키를 적지 않는다.**

```bash
# ── 웹 푸시(VAPID). npx web-push generate-vapid-keys 로 만든다.
# 환경마다 다른 키를 쓴다 — 같은 키면 개발 구독이 운영에서도 유효해 알림이 섞인다.
# 운영 키는 한 번 정하면 바꾸지 않는다. 바꾸면 기존 구독이 전부 무효가 된다.
# GETIT_PUSH_VAPID_PUBLIC_KEY=
# GETIT_PUSH_VAPID_PRIVATE_KEY=
# GETIT_PUSH_VAPID_SUBJECT=https://j15b105.p.ssafy.io
```

- [ ] **Step 6: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.WebPushChannelTest'
./gradlew --no-daemon test --tests 'com.getit.BackendApplicationTests'
```

Expected: `WebPushChannelTest` 5개 PASS. `BackendApplicationTests`도 PASS — 키가 없는 테스트 환경에서 `PushService` 빈이 없어도 컨텍스트가 떠야 한다.

- [ ] **Step 7: 커밋**

```bash
git add backend/build.gradle backend/src backend/.env.example deploy/.env.example deploy/.env.dev.example
git commit -m "feat(notify): 웹 푸시 채널과 VAPID 설정을 추가한다"
```

---

## Task 7: `NotificationPublisher`를 대기줄 등록으로 바꾼다

**Files:**
- Modify: `backend/src/main/java/com/getit/notify/NotificationPublisher.java` (전면 재작성)
- Modify: `backend/src/main/java/com/getit/contract/NotificationService.java` (커밋 경계 설명 수정)
- Modify: `backend/src/test/java/com/getit/notify/NotificationPublishTest.java`
- Modify: `docs/sequences/automatic-purchase-sequences.md` (SEQ-13 알림 경계)

**Interfaces:**
- Consumes: Task 4~6의 저장소와 채널 구현 전부
- Produces:
  - `NotificationPublisher implements com.getit.contract.NotificationService` — `notify(Long, String, Long, String, String, String)` 시그니처는 그대로다. 호출자 코드가 바뀌지 않는다
  - `NotificationPublisher.enqueue(Long userId, String channel, Long notificationId, String title, String body, String path, String dedupKey, Instant now)` — 3단계(채팅 푸시) 계획이 이 메서드를 쓴다. `notificationId`와 `dedupKey`는 `null`을 허용한다

- [ ] **Step 1: 실패하는 테스트 작성**

`NotificationPublishTest.java`를 아래 세 케이스로 바꾼다. 기존 "SMS는 커밋 이후 1회" 케이스는 **삭제한다** — 그 규약이 이 태스크에서 바뀐다.

```java
    @Test
    @DisplayName("웹 알림과 대기줄 줄을 호출자 트랜잭션 안에서 함께 저장한다")
    void savesNotificationAndDeliveryInCallerTransaction() {
        enableSms(VERIFIED);

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            notifications.notify(VERIFIED, "AGENT_MATCHED", 9107L, "체결", "본문", "/trade/9107");

            // 커밋 전인데 이미 보인다 — 같은 트랜잭션 안이다.
            assertThat(countNotifications(VERIFIED)).isEqualTo(1);
            assertThat(countDeliveries(VERIFIED)).isEqualTo(1);
        });

        assertThat(countDeliveries(VERIFIED)).isEqualTo(1);
    }

    @Test
    @DisplayName("롤백되면 웹 알림도 대기줄 줄도 남지 않는다")
    void rollbackLeavesNothing() {
        enableSms(VERIFIED);

        assertThatThrownBy(() -> new TransactionTemplate(transactionManager)
                .executeWithoutResult(status -> {
                    notifications.notify(VERIFIED, "AGENT_MATCHED", 9107L, "체결", "본문", null);
                    throw new IllegalStateException("의도적 롤백");
                })).isInstanceOf(IllegalStateException.class);

        assertThat(countNotifications(VERIFIED)).isZero();
        assertThat(countDeliveries(VERIFIED)).isZero();
    }

    @Test
    @DisplayName("보낼 수 없는 채널의 줄은 만들지 않는다")
    void noDeliveryForUnavailableChannel() {
        // SMS 설정 행이 없고(기본 꺼짐) 푸시 구독도 없다.
        new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                notifications.notify(UNVERIFIED, "AGENT_MATCHED", 9107L, "체결", "본문", null));

        assertThat(countNotifications(UNVERIFIED)).isEqualTo(1);
        assertThat(countDeliveries(UNVERIFIED)).isZero();
    }

    @Test
    @DisplayName("발송은 이 시점에 일어나지 않는다")
    void doesNotSendDuringPublish() {
        enableSms(VERIFIED);

        new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                notifications.notify(VERIFIED, "AGENT_MATCHED", 9107L, "체결", "본문", null));

        verifyNoInteractions(smsSender);
    }
```

보조 메서드를 클래스에 추가한다.

```java
    private void enableSms(long userId) {
        jdbcClient.sql("""
                INSERT INTO notification_channel_setting (user_id, channel, enabled, updated_at)
                VALUES (:userId, 'SMS', TRUE, :now)
                """)
                .param("userId", userId)
                .param("now", Utc.toDb(Instant.now()))
                .update();
    }

    private long countNotifications(long userId) {
        return jdbcClient.sql("SELECT COUNT(*) FROM notification WHERE user_id = :userId")
                .param("userId", userId).query(Long.class).single();
    }

    private long countDeliveries(long userId) {
        return jdbcClient.sql("SELECT COUNT(*) FROM notification_delivery WHERE user_id = :userId")
                .param("userId", userId).query(Long.class).single();
    }
```

`@AfterEach`의 정리 구문에 두 테이블을 추가한다. `notification_channel_setting`과 `notification_delivery`를 `notification`보다 먼저 지운다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationPublishTest'
```

Expected: FAIL — 대기줄 줄이 0건이다. `NotificationPublisher`가 아직 SMS를 `afterCommit`으로 보낸다.

- [ ] **Step 3: `NotificationPublisher` 재작성**

```java
package com.getit.notify;

import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * 알림 발행. 계약의 정본은 {@link com.getit.contract.NotificationService}이고 규범 문장은
 * {@code AP-NOTIFY-001~003}·{@code ACC-PUSH-003}, 경계는 SEQ-13이다.
 *
 * <p><b>웹 알림 원본과 발송 대기줄 줄을 호출자의 트랜잭션 안에서 함께 저장한다.</b> 발송은
 * 여기서 하지 않는다 — {@link NotificationDeliveryWorker}가 커밋 뒤에 한다. 그래서 호출자는
 * 발송을 기다리지 않고, 롤백되면 알림도 대기줄도 남지 않는다.
 *
 * <p>이 클래스는 <b>호출자의 트랜잭션을 절대 깨뜨리지 않는다.</b> 승인 결과 확정 트랜잭션이
 * 알림 저장을 같은 트랜잭션에서 하므로(SEQ-04), 여기서 예외가 나가면 이미 카드에 청구된 돈에
 * 대응하는 주문·매물·에이전트 전이가 통째로 롤백된다. 그래서 본문을 컬럼 길이로 자른다.
 * 외부 호출이 아예 없으므로 삼킬 예외도 없다.
 */
@Service
public class NotificationPublisher implements com.getit.contract.NotificationService {

    /** ERD의 컬럼 길이. 넘치면 저장이 실패하고 호출자 트랜잭션이 함께 죽는다. */
    private static final int TITLE_MAX = 120;
    private static final int BODY_MAX = 500;

    private final NotificationRepository notificationRepository;
    private final NotificationDeliveryRepository deliveryRepository;
    private final List<NotificationChannel> channels;

    public NotificationPublisher(NotificationRepository notificationRepository,
            NotificationDeliveryRepository deliveryRepository,
            List<NotificationChannel> channels) {
        this.notificationRepository = notificationRepository;
        this.deliveryRepository = deliveryRepository;
        this.channels = channels;
    }

    /**
     * {@inheritDoc}
     *
     * <p>{@code @Transactional}을 붙이지 않는다. 호출자의 트랜잭션에 그대로 얹혀야 롤백이
     * 알림까지 되돌린다({@code AP-NOTIFY-001}).
     */
    @Override
    public void notify(Long userId, String type, Long refId, String title, String body,
            String path) {
        String clippedTitle = clip(title, TITLE_MAX);
        String clippedBody = clip(body, BODY_MAX);

        Notification saved = notificationRepository.save(
                Notification.create(userId, type, refId, clippedTitle, clippedBody));

        Instant now = Instant.now();
        for (NotificationChannel channel : channels) {
            if (!channel.canSend(userId)) {
                // 보낼 수 없는 채널의 줄을 애초에 만들지 않는다. 만들면 일꾼이 집어서 지운다.
                continue;
            }
            enqueue(userId, channel.name(), saved.getId(),
                    clippedTitle, clippedBody, path, null, now);
        }
    }

    /**
     * 대기줄에 한 줄 넣는다. {@code dedupKey}가 있고 같은 값의 줄이 이미 있으면 새로 만들지 않고
     * 그 줄의 내용만 최신으로 바꾼다({@code OFFER-CHAT-011}의 몰림 합치기).
     *
     * <p>3단계(채팅 푸시)가 이 메서드를 쓴다. 원본 알림이 없는 경우가 있어
     * {@code notificationId}는 {@code null}을 허용한다.
     */
    public void enqueue(Long userId, String channel, Long notificationId, String title,
            String body, String path, String dedupKey, Instant now) {
        if (dedupKey != null) {
            var existing = deliveryRepository
                    .findByUserIdAndChannelAndDedupKey(userId, channel, dedupKey);
            if (existing.isPresent()) {
                existing.get().refresh(clip(title, TITLE_MAX), clip(body, BODY_MAX), path, now);
                return;
            }
        }
        deliveryRepository.save(NotificationDelivery.create(userId, channel, notificationId,
                clip(title, TITLE_MAX), clip(body, BODY_MAX), path, dedupKey, now));
    }

    private static String clip(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
```

`com.getit.common.time.Utc`에는 현재 시각 메서드가 없다. `toDb(Instant)`와 `fromDb(...)`만 있어 JDBC 경계 변환에만 쓴다. 현재 시각은 기존 스케줄러들처럼 `Instant.now()`를 쓴다.

- [ ] **Step 4: `contract.NotificationService` 문서 주석 수정**

커밋 경계 설명이 낡는다. `<h2>커밋 경계</h2>` 절을 아래로 바꾼다.

```java
 * <h2>커밋 경계</h2>
 * <b>웹 알림 원본과 발송 대기 항목을 결과 트랜잭션 안에서 저장하고, 발송은 그 트랜잭션 밖에서
 * 스케줄러가 한다</b>({@code AP-NOTIFY-001}). 호출자는 그냥 자기 트랜잭션 안에서 부르면 되고
 * 발송을 기다리지 않는다. 롤백된 트랜잭션은 알림도 대기 항목도 남기지 않는다.
 *
 * <p>발송 결과는 저장하지 않는다. 웹 푸시와 SMS는 보조 채널이고 거래 상태의 원본이 아니며,
 * 실패해도 웹 알림함에 같은 내용이 남는다({@code AP-NOTIFY-002}).
```

`@param path`의 설명도 고친다 — 이제 SMS 전용이 아니다.

```java
     * @param path   상세 화면 경로(예 {@code /trade/9107}). SMS 링크와 푸시 클릭 대상에 함께 쓴다.
     *               없으면 {@code null}
```

- [ ] **Step 5: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.*'
```

Expected: 전부 PASS.

- [ ] **Step 6: 시퀀스 문서 갱신**

`docs/sequences/automatic-purchase-sequences.md`의 SEQ-13(알림)에서 트랜잭션 경계를 다시 그린다. 요점은 "커밋 후 SMS 발송"이 아니라 "트랜잭션 안에서 원본과 대기 항목 저장 → 커밋 → 스케줄러가 발송"이다. `AP-NOTIFY-001`을 인용하고 규칙을 다른 말로 다시 쓰지 않는다.

```bash
grep -n "afterCommit\|커밋 이후" docs/sequences/automatic-purchase-sequences.md
```

검출된 알림 관련 문장을 모두 고친다.

- [ ] **Step 7: 커밋**

```bash
git add backend/src docs/sequences/automatic-purchase-sequences.md
git commit -m "feat(notify): 알림 발송을 트랜잭션 밖 대기줄로 옮긴다"
```

---

## Task 8: 발송 일꾼

**Files:**
- Create: `backend/src/main/java/com/getit/notify/NotificationDeliveryService.java`
- Create: `backend/src/main/java/com/getit/notify/NotificationDeliveryWorker.java`
- Modify: `backend/src/main/resources/application.yml`
- Test: `backend/src/test/java/com/getit/notify/NotificationDeliveryWorkerTest.java`

**Interfaces:**
- Consumes: Task 4의 `NotificationDeliveryRepository`, Task 5·6의 채널 구현
- Produces:
  - `NotificationDeliveryService.deliver(Long deliveryId)` — 줄 하나를 자기 트랜잭션에서 처리한다
  - `NotificationDeliveryWorker.deliverDue()` — 테스트가 직접 부를 수 있게 `public`이다

- [ ] **Step 1: 실패하는 테스트 작성**

`backend/src/test/java/com/getit/notify/NotificationDeliveryWorkerTest.java`

```java
package com.getit.notify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;

import com.getit.TestcontainersConfiguration;
import com.getit.account.SmsSender;
import com.getit.common.time.Utc;
import java.time.Instant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * 대기줄 일꾼. 정본은 {@code AP-NOTIFY-001~002}와 설계 §5.2~§5.3이다.
 *
 * <p>요점 셋. <b>성공하면 줄을 지우고</b>, <b>실패하면 미루고</b>, <b>한도를 넘기면 포기한다.</b>
 *
 * <p>스케줄러 자동 실행을 끄고 {@code deliverDue()}를 직접 부른다 — 주기를 기다리면 테스트가
 * 느려지고 타이밍에 흔들린다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "getit.scheduling.enabled=false")
class NotificationDeliveryWorkerTest {

    private static final String DOMAIN = "@delivery.test";
    private static final long USER = 6201L;
    private static final String PHONE = "01077778888";

    @Autowired
    private NotificationDeliveryWorker worker;

    @Autowired
    private JdbcClient jdbcClient;

    @MockitoBean
    private SmsSender smsSender;

    @BeforeEach
    void setUp() {
        jdbcClient.sql("""
                INSERT INTO user (id, email, password_hash, nickname, phone_number,
                                  phone_verified_at, encore_vibe_score, seller_status, role,
                                  point_balance, version, created_at, updated_at)
                VALUES (:id, :email, 'x', '테스터', :phone, :now, 50, 'ACTIVE', 'USER',
                        0, 0, :now, :now)
                """)
                .param("id", USER).param("email", USER + DOMAIN)
                .param("phone", PHONE).param("now", Utc.toDb(Instant.now()))
                .update();
        jdbcClient.sql("""
                INSERT INTO notification_channel_setting (user_id, channel, enabled, updated_at)
                VALUES (:id, 'SMS', TRUE, :now)
                """)
                .param("id", USER).param("now", Utc.toDb(Instant.now()))
                .update();
    }

    @AfterEach
    void tearDown() {
        jdbcClient.sql("DELETE FROM notification_delivery WHERE user_id = :id")
                .param("id", USER).update();
        jdbcClient.sql("DELETE FROM notification_channel_setting WHERE user_id = :id")
                .param("id", USER).update();
        jdbcClient.sql("DELETE FROM notification WHERE user_id = :id")
                .param("id", USER).update();
        jdbcClient.sql("DELETE FROM user WHERE id = :id").param("id", USER).update();
    }

    @Test
    @DisplayName("발송에 성공하면 줄을 지운다")
    void deletesOnSuccess() {
        insertDelivery(0);

        worker.deliverDue();

        verify(smsSender).send(anyString(), anyString());
        assertThat(remaining()).isZero();
    }

    @Test
    @DisplayName("발송에 실패하면 줄을 남기고 시도 횟수를 올린다")
    void keepsAndCountsOnFailure() {
        doThrow(new IllegalStateException("제공자 오류")).when(smsSender)
                .send(anyString(), anyString());
        insertDelivery(0);

        worker.deliverDue();

        assertThat(remaining()).isEqualTo(1);
        assertThat(attemptCount()).isEqualTo(1);
        assertThat(abandoned()).isZero();
    }

    @Test
    @DisplayName("5회째 실패면 포기 시각을 찍고 다시 집지 않는다")
    void abandonsAtLimit() {
        doThrow(new IllegalStateException("제공자 오류")).when(smsSender)
                .send(anyString(), anyString());
        insertDelivery(4);

        worker.deliverDue();
        assertThat(abandoned()).isEqualTo(1);

        worker.deliverDue();
        assertThat(attemptCount()).isEqualTo(5);
    }

    private void insertDelivery(int attemptCount) {
        jdbcClient.sql("""
                INSERT INTO notification_delivery
                    (user_id, channel, notification_id, title, body, path, dedup_key,
                     attempt_count, next_attempt_at, abandoned_at, created_at)
                VALUES (:id, 'SMS', NULL, '체결', '본문', '/trade/9107', NULL,
                        :attempts, :past, NULL, :now)
                """)
                .param("id", USER).param("attempts", attemptCount)
                .param("past", Utc.toDb(Instant.now().minusSeconds(60)))
                .param("now", Utc.toDb(Instant.now()))
                .update();
    }

    private long remaining() {
        return jdbcClient.sql("SELECT COUNT(*) FROM notification_delivery WHERE user_id = :id")
                .param("id", USER).query(Long.class).single();
    }

    private long attemptCount() {
        return jdbcClient.sql(
                "SELECT attempt_count FROM notification_delivery WHERE user_id = :id")
                .param("id", USER).query(Long.class).single();
    }

    private long abandoned() {
        return jdbcClient.sql("""
                SELECT COUNT(*) FROM notification_delivery
                 WHERE user_id = :id AND abandoned_at IS NOT NULL
                """)
                .param("id", USER).query(Long.class).single();
    }
}
```

`user` 테이블의 필수 컬럼이 위와 다르면 `NotificationPublishTest`의 기존 삽입 구문을 그대로 베껴 쓴다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationDeliveryWorkerTest'
```

Expected: 컴파일 실패 — `NotificationDeliveryWorker` 심볼을 찾을 수 없다.

- [ ] **Step 3: 서비스와 일꾼 작성**

`NotificationDeliveryService.java`

```java
package com.getit.notify;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 대기줄 줄 하나를 발송하고 결과를 정리한다. 정본은 {@code AP-NOTIFY-001~002}와 설계 §5.3이다.
 *
 * <p><b>줄마다 자기 트랜잭션이다.</b> 한 줄의 실패가 다른 줄의 처리를 되돌리지 않는다.
 *
 * <p>발송 예외를 이 메서드 안에서 잡는다. 그래서 시도 횟수 증가와 다음 시도 시각 연기가 함께
 * 커밋된다 — 예외를 밖으로 던지면 그 기록까지 롤백되어 같은 줄을 영원히 재시도한다.
 */
@Service
public class NotificationDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(NotificationDeliveryService.class);

    /** 설계 §5.2의 값이다. */
    private static final int MAX_ATTEMPTS = 5;
    private static final Duration RETRY_DELAY = Duration.ofMinutes(5);

    private final NotificationDeliveryRepository deliveries;
    private final Map<String, NotificationChannel> channels;

    public NotificationDeliveryService(NotificationDeliveryRepository deliveries,
            List<NotificationChannel> channels) {
        this.deliveries = deliveries;
        this.channels = channels.stream()
                .collect(Collectors.toMap(NotificationChannel::name, Function.identity()));
    }

    @Transactional
    public void deliver(Long deliveryId) {
        NotificationDelivery delivery = deliveries.findById(deliveryId).orElse(null);
        if (delivery == null || delivery.getAbandonedAt() != null) {
            // 다른 주기가 이미 처리했거나 포기한 줄이다.
            return;
        }

        NotificationChannel channel = channels.get(delivery.getChannel());
        if (channel == null || !channel.canSend(delivery.getUserId())) {
            // 채널 빈이 없는 환경이거나, 등록 이후 회원이 수단을 껐다. 재시도해도 결과가 같다.
            deliveries.delete(delivery);
            return;
        }

        try {
            channel.send(delivery.getUserId(), delivery);
            deliveries.delete(delivery);
        } catch (RuntimeException e) {
            Instant now = Instant.now();
            delivery.failed(now.plus(RETRY_DELAY), MAX_ATTEMPTS, now);
            log.warn("알림 발송에 실패했다. delivery={}, channel={}, attempt={}",
                    deliveryId, delivery.getChannel(), delivery.getAttemptCount(), e);
        }
    }
}
```

`NotificationDeliveryWorker.java`

```java
package com.getit.notify;

import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 발송 대기줄을 주기적으로 비운다. 정본은 {@code AP-NOTIFY-001}과 설계 §5.2다.
 *
 * <p><b>이 일꾼이 멈추면 알림이 조용히 멈춘다.</b> 오류가 나지 않고 대기줄만 쌓이므로,
 * 대기 건수가 한도를 넘으면 경고 로그를 남긴다. {@code getit.scheduling.enabled=false}로
 * 끄면 발송이 전혀 일어나지 않는다.
 *
 * <p>PK만 읽어 줄마다 {@link NotificationDeliveryService}에 넘긴다. 거기서 자기 트랜잭션이
 * 열리므로 한 줄의 실패가 나머지를 되돌리지 않는다({@code AutoConfirmScheduler}와 같은 방식).
 */
@Component
@ConditionalOnProperty(name = "getit.scheduling.enabled", havingValue = "true",
        matchIfMissing = true)
public class NotificationDeliveryWorker {

    private static final Logger log = LoggerFactory.getLogger(NotificationDeliveryWorker.class);

    /** 설계 §5.2의 값이다. 나머지는 다음 주기에 처리한다. */
    private static final int BATCH = 50;

    /** 한 번에 집을 수 있는 만큼 꽉 찬 상태가 이어지면 일꾼이 밀리고 있다는 뜻이다. */
    private static final int BACKLOG_WARNING = BATCH;

    private final NotificationDeliveryRepository deliveries;
    private final NotificationDeliveryService deliveryService;

    public NotificationDeliveryWorker(NotificationDeliveryRepository deliveries,
            NotificationDeliveryService deliveryService) {
        this.deliveries = deliveries;
        this.deliveryService = deliveryService;
    }

    @Scheduled(fixedDelayString = "${getit.scheduling.notification-delivery-interval:PT5S}")
    public void deliverDue() {
        List<Long> due = deliveries.findDue(Instant.now(), BATCH);
        if (due.size() >= BACKLOG_WARNING) {
            log.warn("알림 대기줄이 한 주기 처리량을 채웠다. 발송이 밀리고 있다. batch={}", due.size());
        }
        for (Long deliveryId : due) {
            try {
                deliveryService.deliver(deliveryId);
            } catch (RuntimeException e) {
                // 한 건이 터져도 나머지를 계속한다. 다음 주기에 다시 집힌다.
                log.warn("알림 발송 처리에 실패했다. delivery={}", deliveryId, e);
            }
        }
    }
}
```

`application.yml`의 `getit.scheduling` 아래에 주기를 넣는다.

```yaml
    notification-delivery-interval: PT5S
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationDeliveryWorkerTest'
```

Expected: 3개 PASS.

- [ ] **Step 5: 커밋**

```bash
git add backend/src
git commit -m "feat(notify): 알림 발송 대기줄 일꾼을 추가한다"
```

---

## Task 9: 구독 API

**Files:**
- Create: `backend/src/main/java/com/getit/notify/PushSubscriptionService.java`
- Create: `backend/src/main/java/com/getit/notify/PushSubscriptionController.java`
- Create: `backend/src/main/java/com/getit/notify/dto/PushSubscriptionRequest.java`
- Create: `backend/src/main/java/com/getit/notify/dto/VapidPublicKeyResponse.java`
- Modify: `backend/src/main/java/com/getit/common/security/SecurityConfig.java`
- Modify: `docs/api/account-api.md`
- Test: `backend/src/test/java/com/getit/notify/PushSubscriptionApiTest.java`

**Interfaces:**
- Consumes: Task 4의 `PushSubscriptionRepository`, Task 6의 `WebPushProperties`
- Produces: 엔드포인트 셋. 2단계(프론트엔드) 계획이 이 계약을 쓴다

- [ ] **Step 1: 실패하는 테스트 작성**

`backend/src/test/java/com/getit/notify/PushSubscriptionApiTest.java`

```java
package com.getit.notify;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import com.getit.common.security.JwtTokenService;
import com.getit.common.security.Role;
import com.getit.common.time.Utc;
import java.time.Instant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * 구독 API 계약. 정본은 docs/api/account-api.md와 {@code ACC-PUSH-001}이다.
 *
 * <p>요점 넷. <b>공개키는 인증 없이 조회되고</b>, <b>같은 endpoint 재등록은 행을 늘리지 않고</b>,
 * <b>스키마에 없는 필드는 400</b>, <b>형식이 틀린 값은 422</b>다
 * ({@code escrow-order-requirements.md} §1.2).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = {
        "getit.scheduling.enabled=false",
        "getit.push.vapid.public-key=BCE1z9Oi3ZtD-iVeyClm5Inib0p0JyMS3j-8x6zf6-7tB8LGtwkdrgBShUw22_N0eFQwrVJTb40Jx7RqeuUHDGo",
        "getit.push.vapid.private-key=0_VWi7SefKJPtV9Vl5FzQCGgKL9Gx9u0QBl1F5GUES4",
        "getit.push.vapid.subject=https://j15b105.p.ssafy.io"
})
class PushSubscriptionApiTest {

    private static final String DOMAIN = "@push.test";
    private static final long OWNER = 6301L;
    private static final long OTHER = 6302L;
    private static final String ENDPOINT = "https://web.push.apple.com/abc123";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private JwtTokenService tokenService;

    private String ownerToken;
    private String otherToken;

    @BeforeEach
    void setUp() {
        insertUser(OWNER, "owner" + DOMAIN);
        insertUser(OTHER, "other" + DOMAIN);
        ownerToken = tokenService.issueAccessToken(OWNER, Role.USER);
        otherToken = tokenService.issueAccessToken(OTHER, Role.USER);
    }

    @AfterEach
    void tearDown() {
        jdbcClient.sql("DELETE FROM push_subscription WHERE user_id IN (:a, :b)")
                .param("a", OWNER).param("b", OTHER).update();
        jdbcClient.sql("DELETE FROM user WHERE id IN (:a, :b)")
                .param("a", OWNER).param("b", OTHER).update();
    }

    @Test
    @DisplayName("공개키는 인증 없이 조회된다")
    void publicKeyIsPublic() throws Exception {
        mockMvc.perform(get("/api/push/vapid-public-key"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicKey").value(
                        "BCE1z9Oi3ZtD-iVeyClm5Inib0p0JyMS3j-8x6zf6-7tB8LGtwkdrgBShUw22_N0eFQwrVJTb40Jx7RqeuUHDGo"));
    }

    @Test
    @DisplayName("같은 endpoint로 다시 등록하면 행이 늘지 않고 소유자만 바뀐다")
    void reRegisterIsIdempotent() throws Exception {
        register(ownerToken).andExpect(status().isNoContent());
        register(otherToken).andExpect(status().isNoContent());

        assertThat(countSubscriptions()).isEqualTo(1);
        assertThat(ownerOf(ENDPOINT)).isEqualTo(OTHER);
    }

    @Test
    @DisplayName("남의 구독은 해지할 수 없다 — 403이며 404로 숨기지 않는다")
    void cannotUnregisterOthers() throws Exception {
        register(ownerToken).andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/push/subscriptions?endpoint=" + ENDPOINT)
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isForbidden());

        assertThat(countSubscriptions()).isEqualTo(1);
    }

    @Test
    @DisplayName("스키마에 없는 필드가 실리면 400이다")
    void unknownFieldIsBadRequest() throws Exception {
        mockMvc.perform(post("/api/push/subscriptions")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"endpoint":"%s","p256dh":"aGVsbG8","auth":"YXV0aA","extra":1}
                                """.formatted(ENDPOINT)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("endpoint가 URL이 아니면 422다")
    void malformedEndpointIsUnprocessable() throws Exception {
        mockMvc.perform(post("/api/push/subscriptions")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"endpoint":"not-a-url","p256dh":"aGVsbG8","auth":"YXV0aA"}
                                """))
                .andExpect(status().isUnprocessableEntity());
    }

    private org.springframework.test.web.servlet.ResultActions register(String token)
            throws Exception {
        return mockMvc.perform(post("/api/push/subscriptions")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"endpoint":"%s","p256dh":"aGVsbG8","auth":"YXV0aA"}
                        """.formatted(ENDPOINT)));
    }

    private long countSubscriptions() {
        return jdbcClient.sql("SELECT COUNT(*) FROM push_subscription WHERE endpoint = :e")
                .param("e", ENDPOINT).query(Long.class).single();
    }

    private long ownerOf(String endpoint) {
        return jdbcClient.sql("SELECT user_id FROM push_subscription WHERE endpoint = :e")
                .param("e", endpoint).query(Long.class).single();
    }

    private void insertUser(long id, String email) {
        jdbcClient.sql("""
                INSERT INTO user (id, email, password_hash, nickname, encore_vibe_score,
                                  seller_status, role, point_balance, version,
                                  created_at, updated_at)
                VALUES (:id, :email, 'x', '테스터', 50, 'ACTIVE', 'USER', 0, 0, :now, :now)
                """)
                .param("id", id).param("email", email)
                .param("now", Utc.toDb(Instant.now()))
                .update();
    }
}
```

`assertThat`은 `org.assertj.core.api.Assertions.assertThat`의 static import를 함께 넣는다. `insertUser`의 컬럼 목록은 `NotificationApiTest`의 것과 같아야 한다 — `user` 테이블에 NOT NULL 컬럼이 추가돼 있으면 거기서 그대로 베껴 온다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.PushSubscriptionApiTest'
```

Expected: FAIL — 404. 엔드포인트가 없다.

- [ ] **Step 3: DTO·서비스·컨트롤러 작성**

`dto/PushSubscriptionRequest.java`

```java
package com.getit.notify.dto;

/**
 * 브라우저의 {@code PushSubscription.toJSON()}에서 뽑은 값 셋.
 *
 * <p>필드 이름을 브라우저가 주는 그대로 쓴다 — 프론트에서 이름을 바꿔 담으면 그 매핑이 또 하나의
 * 계약이 된다.
 */
public record PushSubscriptionRequest(String endpoint, String p256dh, String auth) {
}
```

`dto/VapidPublicKeyResponse.java`

```java
package com.getit.notify.dto;

public record VapidPublicKeyResponse(String publicKey) {
}
```

`PushSubscriptionService.java`

```java
package com.getit.notify;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.security.CurrentUserProvider;
import com.getit.notify.dto.PushSubscriptionRequest;
import java.net.URI;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 구독 등록·해지. 정본은 {@code ACC-PUSH-001}과 docs/api/account-api.md다.
 *
 * <p><b>등록은 멱등이다.</b> 브라우저는 재구독 시 같은 {@code endpoint}를 준다. 멱등이 아니면
 * 같은 기기의 행이 쌓여 알림이 여러 번 간다.
 */
@Service
public class PushSubscriptionService {

    /** base64url 문자만. 브라우저가 주는 키 형식이다. */
    private static final Pattern BASE64URL = Pattern.compile("^[A-Za-z0-9_-]+=*$");

    private final PushSubscriptionRepository subscriptions;
    private final CurrentUserProvider currentUserProvider;

    public PushSubscriptionService(PushSubscriptionRepository subscriptions,
            CurrentUserProvider currentUserProvider) {
        this.subscriptions = subscriptions;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public void register(PushSubscriptionRequest request) {
        validate(request);
        Long userId = currentUserProvider.requireUserId();
        subscriptions.findByEndpoint(request.endpoint())
                .ifPresentOrElse(
                        existing -> existing.reassign(userId, request.p256dh(), request.auth()),
                        () -> subscriptions.save(PushSubscription.create(
                                userId, request.endpoint(), request.p256dh(), request.auth())));
    }

    /**
     * 해지. 없는 구독은 이미 해지된 것과 구별할 이유가 없어 조용히 끝낸다.
     *
     * <p>남의 구독이면 403이다. 존재를 숨기는 404로 바꾸지 않는다
     * ({@code escrow-order-requirements.md} §1.2(c)).
     */
    @Transactional
    public void unregister(String endpoint) {
        subscriptions.findByEndpoint(endpoint).ifPresent(subscription -> {
            // 소유 검사와 403 던지기를 여기서 다시 쓰지 않는다. requireOwner가 관리자 예외까지
            // 포함해 이미 그 규칙을 갖고 있다.
            currentUserProvider.requireOwner(subscription.getUserId());
            subscriptions.delete(subscription);
        });
    }

    private static void validate(PushSubscriptionRequest request) {
        List<FieldErrorItem> errors = new java.util.ArrayList<>();
        if (request.endpoint() == null || !isAbsoluteHttpsUri(request.endpoint())) {
            errors.add(new FieldErrorItem("endpoint", "NOT_A_URL",
                    "endpoint는 https URL이어야 합니다."));
        } else if (request.endpoint().length() > 512) {
            errors.add(new FieldErrorItem("endpoint", "TOO_LONG",
                    "endpoint는 512자를 넘을 수 없습니다."));
        }
        if (request.p256dh() == null || !BASE64URL.matcher(request.p256dh()).matches()) {
            errors.add(new FieldErrorItem("p256dh", "NOT_BASE64URL",
                    "p256dh는 base64url 문자열이어야 합니다."));
        }
        if (request.auth() == null || !BASE64URL.matcher(request.auth()).matches()) {
            errors.add(new FieldErrorItem("auth", "NOT_BASE64URL",
                    "auth는 base64url 문자열이어야 합니다."));
        }
        if (!errors.isEmpty()) {
            throw ApiException.validation(errors);
        }
    }

    private static boolean isAbsoluteHttpsUri(String value) {
        try {
            URI uri = URI.create(value);
            return "https".equals(uri.getScheme()) && uri.getHost() != null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
```

확인된 시그니처다 — `CurrentUserProvider.requireUserId()`가 현재 회원 PK를, `requireOwner(Long)`이 소유 검사를 하고 아니면 `ApiException.of(ErrorCode.FORBIDDEN)`을 던진다. `ApiException`의 팩토리는 `of(...)`와 `validation(List<FieldErrorItem>)` 둘이며 `forbidden(...)`은 없다.

`PushSubscriptionController.java`

```java
package com.getit.notify;

import com.getit.common.web.QueryParameters;
import com.getit.notify.dto.PushSubscriptionRequest;
import com.getit.notify.dto.VapidPublicKeyResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 웹 푸시 구독 API. 계약의 정본은 docs/api/account-api.md다.
 *
 * <p>공개키 조회는 인증이 없다 — 공개값이고, 브라우저가 구독을 만들기 <b>전에</b> 필요하다.
 */
@RestController
@RequestMapping("/api/push")
@Tag(name = "웹 푸시", description = "구독 등록·해지와 VAPID 공개키")
public class PushSubscriptionController {

    private final PushSubscriptionService subscriptionService;
    private final WebPushProperties properties;

    public PushSubscriptionController(PushSubscriptionService subscriptionService,
            WebPushProperties properties) {
        this.subscriptionService = subscriptionService;
        this.properties = properties;
    }

    @GetMapping("/vapid-public-key")
    @Operation(summary = "VAPID 공개키",
            description = "브라우저가 구독을 만들 때 필요합니다. 키가 설정되지 않은 환경에서는 빈 문자열입니다.")
    public VapidPublicKeyResponse vapidPublicKey() {
        return new VapidPublicKeyResponse(
                properties.publicKey() == null ? "" : properties.publicKey());
    }

    @PostMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "구독 등록",
            description = "같은 endpoint로 다시 등록해도 행이 늘지 않고 소유 회원만 갱신됩니다.")
    public void register(@RequestBody PushSubscriptionRequest request) {
        subscriptionService.register(request);
    }

    @DeleteMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "구독 해지", description = "이미 없는 구독이어도 204입니다.")
    public void unregister(@RequestParam String endpoint, HttpServletRequest request) {
        QueryParameters.requireOnly(request, "endpoint");
        subscriptionService.unregister(endpoint);
    }
}
```

스키마에 없는 필드를 400으로 끊는 방식은 이 리포에 이미 있다. 요청 본문 쪽 규칙이 어디에 걸려 있는지 확인하고 같은 방식을 쓴다.

```bash
grep -rn "FAIL_ON_UNKNOWN_PROPERTIES\|requireOnly" backend/src/main/java/com/getit/common | head
```

- [ ] **Step 4: `SecurityConfig`에 공개 경로 추가**

`PUBLIC_GET` 배열에 한 줄을 넣는다.

```java
            "/api/push/vapid-public-key",
```

`POST /api/push/subscriptions`와 `DELETE`는 인증이 필요하므로 아무것도 추가하지 않는다 — 기본이 인증 요구다.

- [ ] **Step 5: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.PushSubscriptionApiTest'
```

Expected: 전부 PASS.

- [ ] **Step 6: API 문서 갱신**

`docs/api/account-api.md`에 절을 추가한다. 기존 절의 형식(요청·응답 예시, 오류 표)을 그대로 따른다.

```markdown
### GET /api/push/vapid-public-key
### POST /api/push/subscriptions
### DELETE /api/push/subscriptions
```

각 절에 요청·응답 본문 예시와 오류 표를 적고 근거로 `ACC-PUSH-001`·`ACC-PUSH-002`를 인용한다. 규칙을 다른 말로 다시 쓰지 않는다.

```bash
cd /home/ssafy/workspace/getit
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
```

Expected: 출력 없음(경로 중복 없음).

- [ ] **Step 7: 커밋**

```bash
git add backend/src docs/api/account-api.md
git commit -m "feat(notify): 웹 푸시 구독 등록·해지 API를 추가한다"
```

---

## Task 10: 채널 설정 API

**Files:**
- Create: `backend/src/main/java/com/getit/notify/NotificationSettingService.java`
- Create: `backend/src/main/java/com/getit/notify/NotificationSettingController.java`
- Create: `backend/src/main/java/com/getit/notify/dto/NotificationSettingResponse.java`
- Create: `backend/src/main/java/com/getit/notify/dto/NotificationSettingUpdateRequest.java`
- Modify: `docs/api/account-api.md`
- Test: `backend/src/test/java/com/getit/notify/NotificationSettingApiTest.java`

**Interfaces:**
- Consumes: Task 4의 `NotificationChannelSettingRepository`
- Produces: `GET`·`PATCH /api/users/me/notification-settings`. 2단계(프론트엔드) 계획이 이 계약을 쓴다

- [ ] **Step 1: 실패하는 테스트 작성**

```java
package com.getit.notify;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import com.getit.common.security.JwtTokenService;
import com.getit.common.security.Role;
import com.getit.common.time.Utc;
import java.time.Instant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * 채널 설정 API. 정본은 {@code ACC-PUSH-003}과 docs/api/account-api.md다.
 *
 * <p>요점 셋. <b>설정한 적이 없으면 sms는 false</b>이고, <b>응답에 웹 푸시가 없고</b>
 * (그 상태는 브라우저가 스스로 안다), <b>스키마에 없는 필드는 400</b>이다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "getit.scheduling.enabled=false")
class NotificationSettingApiTest {

    private static final String DOMAIN = "@setting.test";
    private static final long OWNER = 6401L;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private JwtTokenService tokenService;

    private String ownerToken;

    @BeforeEach
    void setUp() {
        jdbcClient.sql("""
                INSERT INTO user (id, email, password_hash, nickname, encore_vibe_score,
                                  seller_status, role, point_balance, version,
                                  created_at, updated_at)
                VALUES (:id, :email, 'x', '테스터', 50, 'ACTIVE', 'USER', 0, 0, :now, :now)
                """)
                .param("id", OWNER).param("email", "owner" + DOMAIN)
                .param("now", Utc.toDb(Instant.now()))
                .update();
        ownerToken = tokenService.issueAccessToken(OWNER, Role.USER);
    }

    @AfterEach
    void tearDown() {
        jdbcClient.sql("DELETE FROM notification_channel_setting WHERE user_id = :id")
                .param("id", OWNER).update();
        jdbcClient.sql("DELETE FROM user WHERE id = :id").param("id", OWNER).update();
    }

    @Test
    @DisplayName("설정한 적이 없으면 sms는 false이고 행도 만들지 않는다")
    void defaultsToOff() throws Exception {
        mockMvc.perform(get("/api/users/me/notification-settings")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sms").value(false));

        assertThat(countSettings()).isZero();
    }

    @Test
    @DisplayName("응답에 webPush 필드가 없다")
    void noWebPushField() throws Exception {
        mockMvc.perform(get("/api/users/me/notification-settings")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.webPush").doesNotExist());
    }

    @Test
    @DisplayName("켜면 다시 조회할 때 true다")
    void turnsOn() throws Exception {
        mockMvc.perform(patch("/api/users/me/notification-settings")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sms\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sms").value(true));

        mockMvc.perform(get("/api/users/me/notification-settings")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(jsonPath("$.sms").value(true));
    }

    @Test
    @DisplayName("스키마에 없는 필드가 실리면 400이다")
    void unknownFieldIsBadRequest() throws Exception {
        mockMvc.perform(patch("/api/users/me/notification-settings")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sms\":true,\"email\":true}"))
                .andExpect(status().isBadRequest());
    }

    private long countSettings() {
        return jdbcClient.sql(
                "SELECT COUNT(*) FROM notification_channel_setting WHERE user_id = :id")
                .param("id", OWNER).query(Long.class).single();
    }
}
```

`assertThat`은 `org.assertj.core.api.Assertions.assertThat`의 static import를 함께 넣는다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationSettingApiTest'
```

Expected: FAIL — 404.

- [ ] **Step 3: DTO·서비스·컨트롤러 작성**

`dto/NotificationSettingResponse.java`

```java
package com.getit.notify.dto;

/**
 * 채널 설정 응답.
 *
 * <p><b>웹 푸시 상태를 넣지 않는다.</b> 이 기기가 구독 중인지는 브라우저가
 * {@code pushManager.getSubscription()}으로 스스로 안다. 서버가 알려주면 "서버는 켜짐인데
 * 이 기기는 아님"을 화면이 따로 처리해야 한다({@code ACC-PUSH-003}).
 */
public record NotificationSettingResponse(boolean sms) {
}
```

`dto/NotificationSettingUpdateRequest.java`

```java
package com.getit.notify.dto;

public record NotificationSettingUpdateRequest(Boolean sms) {
}
```

`NotificationSettingService.java`

```java
package com.getit.notify;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.security.CurrentUserProvider;
import com.getit.notify.dto.NotificationSettingResponse;
import com.getit.notify.dto.NotificationSettingUpdateRequest;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 채널 설정 조회·변경. 정본은 {@code ACC-PUSH-003}이다.
 *
 * <p><b>행이 없으면 꺼짐이다.</b> 조회는 없는 행을 만들지 않는다 — 조회가 쓰기를 하면
 * 읽기 트랜잭션 가정이 깨지고, 한 번도 설정하지 않은 회원의 행이 무의미하게 쌓인다.
 */
@Service
public class NotificationSettingService {

    private final NotificationChannelSettingRepository settings;
    private final CurrentUserProvider currentUserProvider;

    public NotificationSettingService(NotificationChannelSettingRepository settings,
            CurrentUserProvider currentUserProvider) {
        this.settings = settings;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional(readOnly = true)
    public NotificationSettingResponse current() {
        Long userId = currentUserProvider.requireUserId();
        boolean sms = settings
                .findByUserIdAndChannel(userId, NotificationChannelSetting.SMS)
                .map(NotificationChannelSetting::isEnabled)
                .orElse(false);
        return new NotificationSettingResponse(sms);
    }

    @Transactional
    public NotificationSettingResponse update(NotificationSettingUpdateRequest request) {
        if (request.sms() == null) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "sms", "REQUIRED", "sms는 true 또는 false여야 합니다.")));
        }
        Long userId = currentUserProvider.requireUserId();
        Instant now = Instant.now();
        settings.findByUserIdAndChannel(userId, NotificationChannelSetting.SMS)
                .ifPresentOrElse(
                        setting -> setting.change(request.sms(), now),
                        () -> settings.save(NotificationChannelSetting.of(
                                userId, NotificationChannelSetting.SMS, request.sms(), now)));
        return new NotificationSettingResponse(request.sms());
    }
}
```

`NotificationSettingController.java`

```java
package com.getit.notify;

import com.getit.notify.dto.NotificationSettingResponse;
import com.getit.notify.dto.NotificationSettingUpdateRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 알림 수단 설정 API. 계약의 정본은 docs/api/account-api.md다.
 *
 * <p>경로가 {@code /api/users/me} 아래인 이유는 이것이 회원 자신의 설정이고, 이 리포가
 * 본인 리소스를 그 아래에 두기 때문이다({@code /api/users/me/points}와 같다).
 */
@RestController
@RequestMapping("/api/users/me/notification-settings")
@Tag(name = "알림 설정", description = "알림 수단 켜기/끄기")
public class NotificationSettingController {

    private final NotificationSettingService settingService;

    public NotificationSettingController(NotificationSettingService settingService) {
        this.settingService = settingService;
    }

    @GetMapping
    @Operation(summary = "알림 수단 조회",
            description = "설정한 적이 없으면 sms는 false입니다. 웹 푸시 상태는 브라우저가 직접 확인합니다.")
    public NotificationSettingResponse current() {
        return settingService.current();
    }

    @PatchMapping
    @Operation(summary = "알림 수단 변경", description = "sms만 바꿀 수 있습니다.")
    public NotificationSettingResponse update(
            @RequestBody NotificationSettingUpdateRequest request) {
        return settingService.update(request);
    }
}
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
./gradlew --no-daemon test --tests 'com.getit.notify.NotificationSettingApiTest'
```

Expected: 4개 PASS.

- [ ] **Step 5: API 문서 갱신과 경로 중복 검증**

`docs/api/account-api.md`에 두 절을 추가하고 근거로 `ACC-PUSH-003`을 인용한다.

```bash
cd /home/ssafy/workspace/getit
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
```

Expected: 출력 없음.

- [ ] **Step 6: 커밋**

```bash
git add backend/src docs/api/account-api.md
git commit -m "feat(notify): 알림 수단 설정 API를 추가한다"
```

---

## Task 11: 낡은 지침 정정과 전체 검증

**Files:**
- Create: `docs/integrations/web-push-contract.md`
- Create: `backend/CLAUDE.md`
- Modify: `CLAUDE.md` (루트)
- Modify: `frontend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1~10 전부
- Produces: 없음 (마무리)

- [ ] **Step 1: 외부 계약 문서 작성**

`docs/integrations/web-push-contract.md`

```markdown
# 웹 푸시 계약

| | |
|---|---|
| 대상 | 브라우저 푸시 서비스 (애플·구글·모질라). 표준 Web Push 규격이라 창구가 하나다 |
| 라이브러리 | `dev.blanke.webpush:webpush:6.1.3` + `dev.blanke.webpush.jwt:webpush-jwt-nimbus:6.1.3` |
| 근거 | `ACC-PUSH-001`~`ACC-PUSH-004`, `AP-NOTIFY-001`~`AP-NOTIFY-002` |
| 실물 검증 | 2026-09-09 아이폰. 앱 종료 + 화면 잠금 상태에서 수신 확인 |

## 키

| 환경 변수 | 내용 |
|---|---|
| `GETIT_PUSH_VAPID_PUBLIC_KEY` | base64url 공개키. `GET /api/push/vapid-public-key`로 나간다 |
| `GETIT_PUSH_VAPID_PRIVATE_KEY` | base64url 개인키. 서버에서만 관리한다 |
| `GETIT_PUSH_VAPID_SUBJECT` | VAPID 연락 주체. 배포 오리진을 쓴다 |

생성은 `npx web-push generate-vapid-keys`다.

**환경마다 다른 키를 쓴다.** 같은 키를 쓰면 개발 환경에서 만든 구독이 운영에서도 유효해 알림이 섞인다.

**운영 키는 한 번 정하면 유지한다.** 교체하면 기존 구독이 전부 무효가 되어 모든 회원이 다시 권한을 허용해야 한다.

키가 비어 있으면 `PushService` 빈이 만들어지지 않고 웹 푸시 채널도 등록되지 않는다. 그 환경에서는 웹 푸시 대기줄 줄이 애초에 생기지 않는다.

## 응답 처리

| 상태코드 | 처리 |
|---|---|
| 201 · 200 | 성공. 대기줄 줄을 지운다 |
| 404 · 410 | 구독이 없다. 그 `push_subscription` 행을 지운다(`ACC-PUSH-002`) |
| 그 외 4xx · 5xx | 5분 뒤 재시도. 5회를 넘기면 포기 시각을 남긴다 |

재시도 큐를 따로 두지 않는다. 알림함에 원본이 남아 있어 회원이 잃는 것이 없다.

## 발송 파라미터

| 항목 | 값 |
|---|---|
| TTL | 86400초. 폰이 꺼져 있어도 24시간 안에 켜지면 전달된다 |
| 본문 | `{"title":…,"body":…,"path":…}`. 웹 알림함과 같은 문구다 |
| 암호화 | aes128gcm. 라이브러리가 처리한다 |

본문에 제공자 원문 payload·카드번호 전체·CVC·기관 인증정보·내부 정기결제 식별자를 넣지 않는다(`AP-NOTIFY-003`). 웹 알림함과 같은 문구를 쓰는 것이 이 규칙을 자동으로 지키는 방법이다.

## 브라우저 전제

| 플랫폼 | 조건 |
|---|---|
| 안드로이드 Chrome | 브라우저에서 바로 된다 |
| iOS Safari | **홈 화면에 추가해 설치한 뒤 그 아이콘으로 열어야 한다.** iOS 16.4 이상 |
| 데스크톱 | 브라우저에서 바로 된다 |

iOS는 사파리 탭에서 `PushManager`가 아예 없다. 홈 화면 추가는 Safari에서만 되고 다른 브라우저나 인앱 브라우저에서는 되지 않는다.

권한이 없는 회원은 웹 알림함으로만 알림을 확인한다(`ACC-PUSH-004`).
```

- [ ] **Step 2: 루트 `CLAUDE.md` 정정**

"백엔드 코드는 아직 없다"가 두 곳에 있다. 사실과 다르다.

```bash
grep -n "백엔드 코드는 아직 없다\|backend/\`와 AI" CLAUDE.md
```

`docs/`·`frontend/`만 있다고 설명하는 구조 표에 `backend/`를 추가하고, "백엔드 코드는 아직 없다" 문장을 지운다. 영역별 지침 표에 `backend/CLAUDE.md` 행을 넣는다.

- [ ] **Step 3: `frontend/CLAUDE.md` 정정**

"백엔드가 아직 없어 API를 호출하지 않는다"가 두 곳에 있다. `src/api/`에 클라이언트가 있고 `VITE_USE_MOCK_API=false`로 배포된다.

```bash
grep -n "백엔드가 아직 없어\|API를 호출하지 않는다" frontend/CLAUDE.md
```

목업과 실제 호출을 `src/config/runtime.ts`의 스위치가 가른다는 사실로 바꾼다.

- [ ] **Step 4: `backend/CLAUDE.md` 작성**

실행 명령, 패키지 구조, 트랜잭션 규약, 테스트 실행 방법(로컬에 Docker가 없어 배포 서버에서 돌린다)을 적는다. 리포 전체 공통 규칙은 루트에 있으므로 옮겨 적지 않는다.

- [ ] **Step 5: 전체 검증**

```bash
cd /home/ssafy/workspace/getit
for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d
```

금지어 검사는 루트 `CLAUDE.md`의 것을 그대로 실행한다.

Expected: 전 파일 `mismatch=0`, 경로 중복 없음. 금지어는 **기존 2건만** — `docs/superpowers/plans/2026-08-26-automatic-purchase-design-artifacts.md`의 368행과 847행이며, 검증 스크립트 본문이 자기 패턴에 걸린 것이다. 이 작업이 3건째를 늘리지 않았는지가 확인 대상이다.

**환불이 계좌 이체로 등장하지 않는지도 확인한다** — 이 작업과 무관하지만 리포 규칙이다.

```bash
grep -rn "환불.*계좌 이체\|구매자 인증 계좌" docs/ | head
```

Expected: 출력 없음.

- [ ] **Step 6: 전체 테스트**

```bash
./gradlew --no-daemon cleanTest test
```

Expected: BUILD SUCCESSFUL. 실패 0건. **실행 명령과 결과를 MR 본문에 적는다.**

- [ ] **Step 7: 커밋**

```bash
git add CLAUDE.md frontend/CLAUDE.md backend/CLAUDE.md docs/integrations/web-push-contract.md
git commit -m "docs(notify): 웹 푸시 제공자 계약을 추가하고 낡은 영역 지침을 고친다"
```

---

## 완료 조건

1단계가 끝났다고 말할 수 있는 조건이다.

- `./gradlew cleanTest test`가 배포 서버에서 통과한다
- 거래 알림 발행이 `notification` 행 하나와 켜진 채널 수만큼의 `notification_delivery` 행을 만든다
- 롤백된 트랜잭션이 두 테이블에 아무것도 남기지 않는다
- 일꾼이 대기줄을 비우고, 실패한 줄을 5분 뒤로 미루고, 5회째에 포기한다
- 푸시 서비스가 404·410을 주면 그 구독이 삭제된다
- `GET /api/users/me/notification-settings`가 설정하지 않은 회원에게 `{"sms":false}`를 준다
- 문서 검증 셋이 통과한다
- VAPID 키가 없는 환경에서도 애플리케이션이 뜨고, 웹 푸시 대기줄 줄이 생기지 않는다

**아직 안 되는 것** — 브라우저가 구독을 만들 화면이 없으므로 실제 폰에 알림이 가지 않는다. 그것은 2단계다. 3단계까지 가야 채팅 푸시가 붙는다.

**의도적으로 1단계에 넣지 않은 것** — 설계 §13이 "일꾼이 멈추면 알림이 조용히 멈춘다"의 완화책으로 경고 로그와 **관리자 화면 대기 건수 노출** 둘을 든다. 이 계획은 경고 로그만 넣는다(Task 8). 관리자 화면은 프론트엔드가 있어야 하므로 2단계 계획에서 관리자 조회 API와 함께 붙인다. 1단계만 배포한 동안의 감시 수단은 로그다.
