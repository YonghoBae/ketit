# 프로필 사진 등록 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 회원이 프로필 사진 한 장을 등록·교체·삭제할 수 있고, 그 사진이 공개 프로필과 채팅 목록의 상대방 표시에 보인다.

**Architecture:** 업로드는 `PUT /api/users/me/profile-image` 하나가 등록과 교체를 겸한다. 서버가 256×256 JPEG로 변환해 `<root>/<key>.jpg`에 쓰고 `user.profile_image_key`(랜덤 UUID)에 키를 남긴다. 조회는 비로그인 가능한 `GET /api/user-images/{key}`이며, 회원 번호가 주소에 들어가지 않는다. 프론트는 세 곳에 복사돼 있던 원형 표시를 공유 `Avatar` 하나로 모으고 그 안에서 사진을 처리한다.

**Tech Stack:** Spring Boot 3 / Java 21 / JPA / Flyway / MySQL 8 / `javax.imageio`(JDK 내장, 의존성 추가 없음) · React 19 / react-router / Tailwind v4 / Vitest + Testing Library

**Spec:** `docs/superpowers/specs/2026-09-20-profile-image-design.md`

**브랜치:** `feature/S15P21B105-195-profile-image` (이미 생성됨, 설계 문서 커밋 `a7de6d2`가 올라가 있다)

## Global Constraints

- **요구사항 ID가 규범 앵커다.** 이 작업의 앵커는 `ACC-PROF-006`(신규)이고 `ACC-PROF-004`(수정)를 건드린다. 코드 주석과 문서는 규칙을 다시 쓰지 않고 ID를 인용한다.
- **매니페스트 ID 하나당 인수조건 행 하나.** `ACC-PROF-006`을 추가하면 `AC-ACC-PROF-006`도 추가한다.
- **HTTP 오류 규약** — 스키마에 없는 필드 400, 값 부적합 422, 타인 소유 리소스 403, 없는 기능 404, 상태·버전·멱등 충돌 409.
- **이미지 상한** — 파일 5MB(`5 * 1024 * 1024`), 총 픽셀 50,000,000. 저장 규격 256×256 JPEG 품질 0.85.
- **허용 형식** — JPEG·PNG만. 확장자와 `Content-Type`을 믿지 않고 매직바이트로 판정한다.
- **설정 키** — `app.user.image-dir`, 환경변수 `USER_IMAGE_DIR`, 기본값 `./data/user-images`.
- **컬럼명** — `profile_image_key` `VARCHAR(36)` NULL. 인덱스 `ux_user_profile_image_key`.
- **응답 필드명** — `profileImageUrl`(본인·공개 프로필), `counterpartImageUrl`(채팅). 값은 `/api/user-images/{key}` 형식의 경로 문자열이며 사진이 없으면 `null`.
- **마이그레이션 번호는 `V24`** — application.yml의 번호 예약상 `V20~`가 BE-1(계정·결제) 몫이고 계정 스키마는 V20·V22·V23이 쓰고 있다. V40·V60 구간은 다른 사람 몫이다.
- **커밋 규약** — Conventional Commits, 한국어 설명, 끝에 마침표 없음. 타입은 `feat` `fix` `docs` `style` `refactor` `test` `chore` `perf` `merge` `revert` 열 개뿐. Jira 키는 커밋 메시지에 쓰지 않는다.
- **브랜드 이름** — 사용자에게 보이는 문구에 `GETIT`을 새로 쓰지 않는다. 화면 문구는 `KETIT`이다.

**설계 문서의 미해결 항목 하나가 해결됐다.** §5는 "채팅이 `IMAGE_TOO_LARGE`·`IMAGE_TYPE_NOT_ALLOWED`를 어떤 HTTP로 내보내는지 구현 전에 확인한다"고 적어 두었다. 확인 결과 `ChatErrors.image`가 `HttpStatus.UNPROCESSABLE_ENTITY`로 만들고 있어 규약(422)과 이미 일치한다. 같은 코드 이름을 그대로 쓰면 된다.

## File Structure

**백엔드 — 새로 만드는 것**

| 파일 | 책임 |
|---|---|
| `backend/src/main/resources/db/migration/V24__add_user_profile_image_key.sql` | 컬럼 + 유일 인덱스 |
| `backend/src/main/java/com/getit/account/UserImageStorage.java` | 매직바이트 검증, 픽셀 상한, 256×256 JPEG 변환, 키 기반 파일 쓰기·읽기·삭제, 경로 봉쇄, 롤백 정리 |
| `backend/src/main/java/com/getit/account/ProfileImageService.java` | 업로드·삭제 트랜잭션. 키 발급, 옛 파일 정리, 조회 키 → 회원 해석 |
| `backend/src/main/java/com/getit/account/ProfileImageController.java` | 엔드포인트 3개 |
| `backend/src/main/java/com/getit/account/dto/ProfileImageResponse.java` | `{ profileImageUrl, version }` |
| `backend/src/test/java/com/getit/account/UserImageStorageTest.java` | 변환·검증 단위 테스트 |
| `backend/src/test/java/com/getit/account/ProfileImageApiTest.java` | 엔드포인트 통합 테스트 |
| `backend/src/test/java/com/getit/account/TestImages.java` | 테스트용 이미지 바이트 생성 헬퍼 |

**백엔드 — 고치는 것**

| 파일 | 무엇을 |
|---|---|
| `com/getit/account/User.java` | `profileImageKey` 필드 + getter + 변경 메서드 |
| `com/getit/account/dto/MyProfileResponse.java` | `profileImageUrl` 추가 |
| `com/getit/account/dto/PublicProfileResponse.java` | 같은 필드 추가 |
| `com/getit/common/security/SecurityConfig.java` | `PUBLIC_GET`에 `/api/user-images/*` |
| `com/getit/chat/dto/ChatResponses.java` + 조회 쿼리 | `counterpartImageUrl` |
| `backend/src/main/resources/application.yml` | `app.user.image-dir` |
| `backend/.env.example` | `USER_IMAGE_DIR` |

**프론트엔드**

| 파일 | 무엇을 |
|---|---|
| `src/features/profile/Avatar.tsx` (신규) | 사진 또는 이니셜. `sm`·`md` |
| `src/features/profile/Avatar.test.tsx` (신규) | 위 두 분기 |
| `src/features/profile/ProfileImageCard.tsx` (신규) | 미리보기 + 변경 + 삭제 |
| `src/api/types.ts` · `src/api/profiles.ts` | `profileImageUrl` 타입과 `publicFields` 화이트리스트 |
| `src/api/account.ts` | `uploadProfileImage` · `deleteProfileImage` |
| `src/features/profile/workspace.ts` | 위 둘의 목업 분기 |
| `src/pages/my/ProfileEditPage.tsx` | 카드 배치와 상태 갱신 |
| `src/pages/my/MyHomePage.tsx` · `src/features/profile/ProfileSummary.tsx` · `src/pages/ChatListPage.tsx` | `Avatar`로 교체 |

**문서**

`docs/requirements/account-requirements.md`, `docs/erd/getit-erd.md`, `docs/api/account-api.md`, `frontend/CLAUDE.md`

---

### Task 1: 문서 — 요구사항·ERD·API

코드보다 먼저 한다. 이 리포에서 요구사항이 규범 원본이고 `api-diff.py`가 문서에 없는 엔드포인트를 잡아낸다.

**Files:**
- Modify: `docs/requirements/account-requirements.md`
- Modify: `docs/erd/getit-erd.md`
- Modify: `docs/api/account-api.md`

**Interfaces:**
- Consumes: 없음
- Produces: `ACC-PROF-006`, `AC-ACC-PROF-006`, 컬럼 `profile_image_key`, 엔드포인트 3개의 계약. 이후 모든 Task가 이 ID와 이름을 인용한다

- [ ] **Step 1: 요구사항 매니페스트 행 추가**

`docs/requirements/account-requirements.md`에서 `| ACC-PROF-005 |`로 시작하는 행 바로 아래에 추가한다.

```markdown
| ACC-PROF-006 | A member may register, replace, and delete one profile image. Only the owner changes it; the server stores a single 256x256 JPEG converted from the upload and discards the original. The stored image is addressed only by a per-account random key, never by member id. When absent the image field is null and the server generates no placeholder. |
```

- [ ] **Step 2: 요구사항 본문 추가**

같은 파일에서 `- **ACC-PROF-005**`로 시작하는 단락 블록 다음에 추가한다.

```markdown
- **ACC-PROF-006** 회원은 프로필 사진 한 장을 등록·교체·삭제할 수 있다. 본인만 변경하며, 서버는 업로드를 정사각 256×256 JPEG 한 장으로 변환해 보관하고 원본은 버린다. 저장된 사진은 회원 번호로 주소를 만들지 않고 계정마다 임의 키를 통해서만 조회된다. 사진이 없으면 사진 필드는 `null`이며 대체 이미지를 서버가 만들지 않는다.
  - 타인의 사진을 바꾸는 경로는 존재하지 않는다. 변경 엔드포인트가 `me` 하나뿐이므로 타인을 지목하는 호출은 404다(`ACC-PROF-002`와 같은 방식).
  - 사진은 공개 프로필과 채팅 상대방 표시에만 보인다. 검색 결과·매물 카드·리뷰 목록에는 싣지 않는다.
```

- [ ] **Step 3: `ACC-PROF-004`의 "네 항목"을 다섯으로 고친다**

매니페스트 행과 본문 두 곳 모두 고친다. 매니페스트 행에서 `nickname, review_score, seller_status, and cumulative seller cancellations`를 `nickname, review_score, seller_status, cumulative seller cancellations, and the profile image`로 바꾼다. 본문의 `- **ACC-PROF-004**` 줄에서 ``` `nickname`, `review_score`, `seller_status`, 누적 판매자 취소 건수만 담고 ```를 ``` `nickname`, `review_score`, `seller_status`, 누적 판매자 취소 건수, 프로필 사진만 담고 ```로 바꾼다.

- [ ] **Step 4: `AC-ACC-AUTH-004`의 기대값을 고친다**

같은 파일에서 `| AC-ACC-AUTH-004 |` 행의 `` `ACC-PROF-004`의 공개 네 항목만 담김 ``을 `` `ACC-PROF-004`의 공개 다섯 항목만 담김 ``으로 바꾼다.

- [ ] **Step 5: 인수조건 행 추가**

`| AC-ACC-PROF-005 |` 행 바로 아래에 추가한다. 표 셀 안의 `|`는 `\|`로 이스케이프한다.

```markdown
| AC-ACC-PROF-006 | 사진 없는 회원 A와 사진을 등록한 회원 B | A의 토큰으로 A의 사진을 등록·교체·삭제하고, 토큰 없이 B의 공개 프로필과 B의 사진을 조회하고, `PUT /api/users/{id}/profile-image`로 타인 사진 변경을 시도 | A의 등록·교체·삭제는 200·200·204이고 교체 뒤 옛 주소는 404. 토큰 없는 B의 공개 프로필은 200이며 사진 주소를 담고 그 주소 조회는 200 `image/jpeg`. A의 공개 프로필에서 사진 필드는 `null`. 타인 지정 경로는 존재하지 않아 404. 저장 파일은 256×256 JPEG 한 장 |
```

- [ ] **Step 6: 요구사항 검증 스크립트를 돌린다**

```bash
cd /c/fin && for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done
```

Expected: `account-requirements.md`의 두 숫자가 각각 1씩 늘고 `mismatch=0`. 다른 파일은 변화 없음.

- [ ] **Step 7: ERD 다이어그램에 컬럼 추가**

`docs/erd/getit-erd.md`의 `user` 머메이드 블록에서 `varchar ssafy_user_key` 줄 아래에 추가한다.

```
    varchar profile_image_key "NULL 허용. 사진 등록 시 발급"
```

- [ ] **Step 8: ERD 컬럼 카탈로그에 행 추가**

같은 파일 `user` 절의 `ssafy_user_key` 행 아래에 추가한다.

```markdown
| `profile_image_key` | `VARCHAR(36)` | NULL, DEFAULT NULL | `ux_user_profile_image_key (profile_image_key)` | 공개 | 프로필 사진 조회 키(랜덤 UUID, 2026-09-20 신설, `ACC-PROF-006`). 사진이 없으면 NULL이다. **회원 번호로 사진 주소를 만들지 않기 위한 컬럼이다** — 회원 번호가 연번이라 id 기반 주소는 전체 사진을 순서대로 긁을 수 있다. 교체하면 새 키를 발급하므로 이전 주소는 더는 열리지 않고, 그 덕에 긴 캐시를 안전하게 걸 수 있다. 파일 자체는 DB에 두지 않는다 |
```

- [ ] **Step 9: API 문서에 엔드포인트 3개를 쓴다**

`docs/api/account-api.md`의 `### GET /api/users/{userId}` 절이 끝나는 지점 바로 앞에 `### PUT /api/users/me/profile-image`, `### DELETE /api/users/me/profile-image`, `### GET /api/user-images/{key}` 세 절을 넣는다. 각 절은 기존 절과 같은 뼈대(목적·액터·소유 조건·헤더·요청·응답·부수 효과·오류표·요구사항)를 갖추고, 내용은 설계 문서 §5를 그대로 옮긴다. 오류표는 아래를 쓴다.

```markdown
| `code` | HTTP | 발생 조건 |
|---|---|---|
| `MALFORMED_REQUEST` | 400 | 멀티파트 파싱 실패, `image` 파트 없음, 스키마에 없는 파트 |
| `UNAUTHENTICATED` | 401 | 토큰 없음·만료 |
| `IMAGE_TOO_LARGE` | 422 | 5MB 초과, 또는 헤더상 총 픽셀 5천만 초과 |
| `IMAGE_TYPE_NOT_ALLOWED` | 422 | 매직바이트가 JPEG·PNG가 아님, 또는 디코드 실패 |
| `INTERNAL_ERROR` | 500 | 변환·저장 실패 |
```

- [ ] **Step 10: 기존 응답 예시에 필드를 더한다**

같은 파일에서 `GET /api/users/me`·`PATCH /api/users/me`·`GET /api/users/{userId}`의 JSON 예시에 `"profileImageUrl": "/api/user-images/3f2a9c1e-8b7d-4a55-9f01-2c6de4b81a77"`를 넣는다. `GET /api/users/{userId}` 절의 "공개 네 필드" 같은 서술이 있으면 다섯으로 고친다. §1.6(본인 표현·공개 표현 정의)에도 같은 필드를 추가한다.

- [ ] **Step 11: 문서 검증 세 가지를 돌린다**

```bash
cd /c/fin && grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d; grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/ | grep -v superpowers/plans
```

Expected: 두 명령 모두 출력 없음(중복 경로 0건, 금지어 0건).

- [ ] **Step 12: 커밋**

```bash
cd /c/fin && git add docs/requirements/account-requirements.md docs/erd/getit-erd.md docs/api/account-api.md && git commit -m "$(cat <<'EOF'
docs: 프로필 사진 요구사항·컬럼·엔드포인트 추가

ACC-PROF-006을 새로 넣고 ACC-PROF-004의 공개 항목을 넷에서 다섯으로 늘렸다.
공개 프로필에 사진을 실으려면 "네 항목만"이라는 기존 문장과 충돌하기 때문이다.
AC-ACC-AUTH-004의 기대값도 같은 이유로 함께 고쳤다.

타인 사진 변경을 403이 아니라 404로 적었다. 변경 엔드포인트가 me 하나뿐이라
타인을 지목할 경로 자체가 없고, 없는 기능은 404가 규약이다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: 마이그레이션과 엔터티 필드

**Files:**
- Create: `backend/src/main/resources/db/migration/V24__add_user_profile_image_key.sql`
- Modify: `backend/src/main/java/com/getit/account/User.java`

**Interfaces:**
- Consumes: Task 1의 컬럼 이름 `profile_image_key`
- Produces: `User#getProfileImageKey(): String`, `User#changeProfileImageKey(String newKey): void`. Task 4가 쓴다

- [ ] **Step 1: 마이그레이션 작성**

```sql
-- ACC-PROF-006: 프로필 사진 조회 키. 회원 번호로 사진 주소를 만들지 않기 위한 컬럼이다.
-- 회원 번호가 연번이라 /api/users/{id}/image 꼴이면 전체 사진을 순서대로 긁을 수 있다.
-- 교체 시 새 키를 발급하므로 유일 인덱스가 곧 "옛 주소는 더는 열리지 않는다"의 근거다.
ALTER TABLE `user`
    ADD COLUMN `profile_image_key` VARCHAR(36) NULL DEFAULT NULL AFTER `ssafy_user_key`,
    ADD UNIQUE KEY `ux_user_profile_image_key` (`profile_image_key`);
```

- [ ] **Step 2: 엔터티에 필드 추가**

`User.java`의 `ssafyUserKey` 필드 바로 아래에 넣는다.

```java
    /** 프로필 사진 조회 키({@code ACC-PROF-006}). 사진이 없으면 NULL이고 교체할 때마다 새로 발급한다. */
    @Column(name = "profile_image_key", length = 36)
    private String profileImageKey;
```

같은 파일의 getter 구역에 추가한다.

```java
    public String getProfileImageKey() {
        return profileImageKey;
    }

    /**
     * 사진 키를 바꾼다. {@code null}이면 삭제다.
     *
     * <p>파일 삭제는 이 메서드가 하지 않는다 — 삭제의 정본은 이 컬럼이고 파일 정리는
     * {@link UserImageStorage}의 최선노력이다({@code ACC-PROF-006}).
     */
    public void changeProfileImageKey(String newKey) {
        this.profileImageKey = newKey;
    }
```

- [ ] **Step 3: 마이그레이션이 적용되는지 확인**

기존 계정 테스트 하나를 돌려 Flyway가 V24까지 올라가는지 본다.

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.*ProfileApiTest' 2>&1 | tail -5
```

Expected: `BUILD SUCCESSFUL`. Docker Desktop이 꺼져 있으면 Testcontainers가 못 떠서 전 스위트가 컨텍스트 로딩 실패로 무더기 실패한다 — 그건 코드 실패가 아니니 먼저 `docker info`로 확인한다(데몬 기동에 3분쯤 걸린다).

- [ ] **Step 4: 적용 로그 확인**

```bash
cd /c/fin/backend && grep -o 'Migrating schema .* to version "24[^"]*"' build/test-results/test/*.xml | head -1
```

Expected: `Migrating schema getit_test_1 to version "24 - add user profile image key"`

- [ ] **Step 5: 커밋**

```bash
cd /c/fin && git add backend/src/main/resources/db/migration/V24__add_user_profile_image_key.sql backend/src/main/java/com/getit/account/User.java && git commit -m "$(cat <<'EOF'
feat(account): user에 프로필 사진 키 컬럼 추가

ACC-PROF-006. 조회 주소를 회원 번호가 아니라 임의 키로 만들기 위한 컬럼이다.
유일 인덱스를 두는 이유는 조회가 키로 회원을 찾은 뒤 파일을 내려주게 하기
위해서다 — 키에서 파일 경로를 바로 만들면 DB에서 지운 사진이 파일만으로
계속 열린다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: `UserImageStorage` — 검증과 변환

가장 틀리기 쉬운 부분이라 단위 테스트로 먼저 고정한다. 이 Task는 파일 시스템과 이미지 변환만 다루고 DB·HTTP를 모른다.

**Files:**
- Create: `backend/src/main/java/com/getit/account/UserImageStorage.java`
- Create: `backend/src/test/java/com/getit/account/TestImages.java`
- Create: `backend/src/test/java/com/getit/account/UserImageStorageTest.java`
- Modify: `backend/src/main/resources/application.yml`
- Modify: `backend/.env.example`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `UserImageStorage#store(String key, MultipartFile file): void` — 검증·변환·쓰기. 실패 시 `ApiException`
  - `UserImageStorage#read(String key): Resource` — 없으면 `ApiException.of(ErrorCode.NOT_FOUND)`
  - `UserImageStorage#deleteQuietly(String key): void` — 실패해도 예외를 던지지 않는다
  - 상수 `UserImageStorage.MAX_IMAGE_BYTES = 5 * 1024 * 1024`, `MAX_PIXELS = 50_000_000`, `SIZE = 256`

- [ ] **Step 1: 테스트용 이미지 헬퍼를 만든다**

```java
package com.getit.account;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;

/** 테스트용 이미지 바이트. 실제 인코더로 만들어야 매직바이트 검증을 통과한다. */
final class TestImages {

    private TestImages() {
    }

    /** 가로가 긴 JPEG. 가운데 정사각 크롭이 실제로 일어나는지 보려고 정사각이 아니다. */
    static byte[] jpeg(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(Color.RED);
        graphics.fillRect(0, 0, width, height);
        graphics.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", out);
        return out.toByteArray();
    }

    /** 알파 채널이 있는 PNG. JPEG로 옮길 때 투명부가 검게 나오는지 보는 용도다. */
    static byte[] pngWithAlpha(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    /** 매직바이트는 JPEG인데 뒤가 잘린 바이트. ImageIO.read가 null을 돌려준다. */
    static byte[] truncatedJpeg() {
        return new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00, 0x01, 0x02, 0x03};
    }
}
```

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```java
package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.common.error.ApiException;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

class UserImageStorageTest {

    @TempDir
    Path root;

    private UserImageStorage storage() {
        return new UserImageStorage(root.toString());
    }

    private static MockMultipartFile part(byte[] bytes) {
        return new MockMultipartFile("image", "photo.jpg", "image/jpeg", bytes);
    }

    @Test
    void 가로로_긴_사진을_정사각_256_JPEG로_저장한다() throws IOException {
        storage().store("key-1", part(TestImages.jpeg(800, 400)));

        Path saved = root.resolve("key-1.jpg");
        assertThat(saved).exists();
        BufferedImage written = ImageIO.read(saved.toFile());
        assertThat(written.getWidth()).isEqualTo(256);
        assertThat(written.getHeight()).isEqualTo(256);
    }

    @Test
    void 알파가_있는_PNG의_투명부를_검게_두지_않는다() throws IOException {
        storage().store("key-2", part(TestImages.pngWithAlpha(300, 300)));

        BufferedImage written = ImageIO.read(root.resolve("key-2.jpg").toFile());
        assertThat(new java.awt.Color(written.getRGB(128, 128))).isEqualTo(java.awt.Color.WHITE);
    }

    @Test
    void 매직바이트가_이미지가_아니면_거절한다() {
        assertThatThrownBy(() -> storage().store("key-3", part("hello".getBytes())))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("IMAGE_TYPE_NOT_ALLOWED");
    }

    @Test
    void 디코드에_실패하면_거절한다() {
        assertThatThrownBy(() -> storage().store("key-4", part(TestImages.truncatedJpeg())))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("IMAGE_TYPE_NOT_ALLOWED");
    }

    @Test
    void 파일이_5MB를_넘으면_거절한다() {
        assertThatThrownBy(() -> storage().store("key-5", part(new byte[5 * 1024 * 1024 + 1])))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("IMAGE_TOO_LARGE");
    }

    @Test
    void 헤더상_픽셀이_상한을_넘으면_디코드_전에_거절한다() throws IOException {
        // 8000x8000 = 6400만 픽셀. 단색이라 파일은 작지만 디코드하면 메모리를 크게 먹는다.
        assertThatThrownBy(() -> storage().store("key-6", part(TestImages.jpeg(8000, 8000))))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("IMAGE_TOO_LARGE");
    }

    @Test
    void 없는_키를_읽으면_404다() {
        assertThatThrownBy(() -> storage().read("missing"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("NOT_FOUND");
    }

    @Test
    void 경로를_벗어나는_키를_거절한다() {
        assertThatThrownBy(() -> storage().read("../../etc/passwd"))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> storage().store("../escape", part(new byte[] {1})))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void 삭제는_없는_파일에도_조용하다() throws IOException {
        storage().deleteQuietly("never-existed");
        storage().store("key-7", part(TestImages.jpeg(300, 300)));
        storage().deleteQuietly("key-7");
        assertThat(Files.exists(root.resolve("key-7.jpg"))).isFalse();
    }
}
```

- [ ] **Step 3: 테스트가 실패하는지 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.UserImageStorageTest' 2>&1 | tail -8
```

Expected: 컴파일 실패 — `UserImageStorage`가 없다.

- [ ] **Step 4: 구현**

```java
package com.getit.account;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * 프로필 사진 파일 저장소({@code ACC-PROF-006}).
 *
 * <p><b>{@code ChatImageStorage}를 재사용하지 않는다.</b> 그쪽은 방·메시지·인덱스로 경로를
 * 만들고 한 번에 5장까지 다루는 채팅 전용이다. 여기 경로는 키 하나뿐이어야 회원 번호가
 * 주소에 들어가지 않는다.
 *
 * <p>저장물은 항상 256×256 JPEG 한 장이다. 화면에서 아바타가 차지하는 크기가 40~96px이라
 * 5MB 원본을 그대로 내려보낼 값이 없고, 원본을 버리면 얼굴 원본을 쌓아 두는 부담도 없다.
 */
@Component
public class UserImageStorage {

    private static final Logger log = LoggerFactory.getLogger(UserImageStorage.class);

    static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    /** 헤더에서 읽은 폭×높이 상한. 5MB는 바이트 상한일 뿐이라 압축 폭탄을 막지 못한다. */
    static final long MAX_PIXELS = 50_000_000L;
    static final int SIZE = 256;

    private final Path root;

    public UserImageStorage(@Value("${app.user.image-dir:./data/user-images}") String directory) {
        this.root = Path.of(directory).toAbsolutePath().normalize();
    }

    /** 검증·변환 후 {@code <root>/<key>.jpg}에 쓴다. 이미 있으면 덮어쓴다. */
    public void store(String key, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw tooLarge();
        }
        byte[] bytes;
        try (var input = file.getInputStream()) {
            bytes = input.readNBytes(MAX_IMAGE_BYTES + 1);
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        if (bytes.length > MAX_IMAGE_BYTES) {
            throw tooLarge();
        }
        if (!isJpeg(bytes) && !isPng(bytes)) {
            throw typeNotAllowed();
        }
        requirePixelsWithinLimit(bytes);

        BufferedImage source;
        try {
            source = ImageIO.read(new ByteArrayInputStream(bytes));
        } catch (IOException e) {
            throw typeNotAllowed();
        }
        // ImageIO.read는 디코드 실패 시 예외가 아니라 null을 돌려준다.
        if (source == null) {
            throw typeNotAllowed();
        }

        Path path = resolve(key);
        try {
            Files.createDirectories(path.getParent());
            Files.write(path, toSquareJpeg(source));
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
    }

    public Resource read(String key) {
        Path path = resolve(key);
        if (!Files.isRegularFile(path)) {
            throw ApiException.of(ErrorCode.NOT_FOUND);
        }
        return new FileSystemResource(path);
    }

    /**
     * 파일을 지운다. 실패해도 예외를 던지지 않는다 — 삭제의 정본은 {@code profile_image_key}이고
     * 파일이 남아도 어떤 회원에도 붙어 있지 않으면 조회가 404다({@code ACC-PROF-006}).
     */
    public void deleteQuietly(String key) {
        if (key == null) {
            return;
        }
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException | ApiException e) {
            log.warn("프로필 사진 파일 정리 실패: key={}", key);
        }
    }

    private byte[] toSquareJpeg(BufferedImage source) throws IOException {
        int edge = Math.min(source.getWidth(), source.getHeight());
        int x = (source.getWidth() - edge) / 2;
        int y = (source.getHeight() - edge) / 2;
        BufferedImage cropped = source.getSubimage(x, y, edge, edge);

        // TYPE_INT_RGB에 흰 배경을 먼저 깐다. 알파가 있는 PNG를 그대로 JPEG로 쓰면 투명부가 검게 나온다.
        BufferedImage canvas = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = canvas.createGraphics();
        graphics.setColor(Color.WHITE);
        graphics.fillRect(0, 0, SIZE, SIZE);
        graphics.setRenderingHint(
                RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        graphics.drawImage(cropped, 0, 0, SIZE, SIZE, null);
        graphics.dispose();

        var out = new java.io.ByteArrayOutputStream();
        ImageIO.write(canvas, "jpg", out);
        return out.toByteArray();
    }

    /** 디코드하기 전에 헤더의 폭·높이만 읽는다. 여기서 막지 않으면 업로드 한 번으로 메모리가 흔들린다. */
    private void requirePixelsWithinLimit(byte[] bytes) {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw typeNotAllowed();
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input);
                long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                if (pixels > MAX_PIXELS) {
                    throw tooLarge();
                }
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw typeNotAllowed();
        }
    }

    private static boolean isJpeg(byte[] b) {
        return b.length >= 3 && (b[0] & 255) == 255 && (b[1] & 255) == 216 && (b[2] & 255) == 255;
    }

    private static boolean isPng(byte[] b) {
        return b.length >= 8 && b[0] == (byte) 137 && b[1] == 80 && b[2] == 78 && b[3] == 71
                && b[4] == 13 && b[5] == 10 && b[6] == 26 && b[7] == 10;
    }

    private static ApiException tooLarge() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_ENTITY, "IMAGE_TOO_LARGE",
                "이미지는 5MB 이하, 5천만 픽셀 이하여야 합니다.");
    }

    private static ApiException typeNotAllowed() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_ENTITY, "IMAGE_TYPE_NOT_ALLOWED",
                "JPEG 또는 PNG 이미지만 허용합니다.");
    }

    /** 키가 URL에서 오므로 경로 봉쇄가 필수다. */
    private Path resolve(String key) {
        Path path = root.resolve(key + ".jpg").normalize();
        if (!path.startsWith(root) || path.equals(root)) {
            throw ApiException.of(ErrorCode.NOT_FOUND);
        }
        return path;
    }
}
```

- [ ] **Step 5: 테스트가 통과하는지 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.UserImageStorageTest' 2>&1 | tail -6
```

Expected: `BUILD SUCCESSFUL`, 9개 테스트 통과. 실패하면 `build/reports/tests/test/index.html`을 읽고 고친다.

- [ ] **Step 6: 설정 두 곳에 디렉터리 키를 넣는다**

`application.yml`의 `app:` 블록에 `chat:` 옆으로 추가한다.

```yaml
  user:
    # 단일 앱 서버 로컬 저장소. 다중 인스턴스는 공유 디스크가 필요하다(chat.image-dir과 같은 제약).
    image-dir: ${USER_IMAGE_DIR:./data/user-images}
```

`backend/.env.example`에 `CHAT_IMAGE_DIR` 줄 옆으로 추가한다.

```
USER_IMAGE_DIR=./data/user-images
```

- [ ] **Step 7: 커밋**

```bash
cd /c/fin && git add backend/src/main/java/com/getit/account/UserImageStorage.java backend/src/test/java/com/getit/account/UserImageStorageTest.java backend/src/test/java/com/getit/account/TestImages.java backend/src/main/resources/application.yml backend/.env.example && git commit -m "$(cat <<'EOF'
feat(account): 프로필 사진 저장소 — 매직바이트 검증과 256 JPEG 변환

ACC-PROF-006. 채팅 저장소를 재사용하지 않은 이유는 그쪽 경로가 방·메시지·인덱스로
만들어져 회원 번호 없는 주소를 만들 수 없기 때문이다.

압축 폭탄을 픽셀 수로 막는다. 5MB는 바이트 상한일 뿐이라 8000x8000 단색 PNG처럼
작게 압축된 초고해상도 이미지가 디코드되며 메모리를 크게 먹는다. 헤더의 폭·높이를
먼저 읽어 5천만 픽셀을 넘으면 디코드 전에 거절한다.

ImageIO.read가 디코드 실패 시 예외가 아니라 null을 돌려주는 것과, 알파 PNG를 그대로
JPEG로 쓰면 투명부가 검게 나오는 것을 각각 테스트로 고정했다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: 서비스와 엔드포인트

**Files:**
- Create: `backend/src/main/java/com/getit/account/ProfileImageService.java`
- Create: `backend/src/main/java/com/getit/account/ProfileImageController.java`
- Create: `backend/src/main/java/com/getit/account/dto/ProfileImageResponse.java`
- Create: `backend/src/test/java/com/getit/account/ProfileImageApiTest.java`
- Modify: `backend/src/main/java/com/getit/common/security/SecurityConfig.java`
- Modify: `backend/src/main/java/com/getit/account/UserRepository.java`

**Interfaces:**
- Consumes: `UserImageStorage#store/read/deleteQuietly`(Task 3), `User#getProfileImageKey/changeProfileImageKey`(Task 2)
- Produces:
  - `ProfileImageResponse(String profileImageUrl, int version)`
  - `ProfileImageService#upload(MultipartFile): ProfileImageResponse`
  - `ProfileImageService#delete(): void`
  - `ProfileImageService#readByKey(String key): Resource`
  - `static String ProfileImageResponse.urlOf(String key)` — `null`이면 `null`, 아니면 `/api/user-images/{key}`. Task 5가 두 프로필 DTO에서, Task 6이 채팅에서 쓴다

- [ ] **Step 1: 실패하는 통합 테스트를 쓴다**

`backend/src/test/java/com/getit/account/` 안의 기존 `*ApiTest`가 쓰는 베이스 클래스·로그인 헬퍼를 그대로 따른다(예: `ProfileApiTest`를 열어 `@SpringBootTest` 설정과 토큰 발급 방식을 복사한다). 검증 내용은 아래 8개다.

```java
// 1) 등록: PUT 200, profileImageUrl이 /api/user-images/로 시작, version이 1 증가
// 2) 저장 파일이 실제 256x256 JPEG (ImageIO.read로 다시 읽어 확인)
// 3) 교체: 두 번째 PUT이 다른 URL을 돌려주고, 옛 키 GET은 404
// 4) 삭제: DELETE 204 → 본인 프로필의 profileImageUrl이 null, 옛 키 GET 404
// 5) 삭제 멱등: 사진 없는 상태에서 DELETE 또 호출해도 204
// 6) 인증: 토큰 없이 PUT → 401
// 7) 공개 조회: 토큰 없이 GET /api/user-images/{key} → 200 image/jpeg
// 8) 없는 키·UUID 아닌 키 → 404
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.ProfileImageApiTest' 2>&1 | tail -8
```

Expected: 컴파일 실패 — 컨트롤러가 없다.

- [ ] **Step 3: 응답 DTO**

```java
package com.getit.account.dto;

/**
 * 사진 업로드 응답({@code ACC-PROF-006}).
 *
 * <p><b>{@code version}을 함께 돌려주는 이유가 있다.</b> {@code user}에 {@code @Version}이 있어
 * 사진 변경이 버전을 올린다. 닉네임 저장은 버전을 함께 보내므로({@code ACC-PROF-002}), 화면이
 * 옛 버전을 들고 있으면 업로드 직후 닉네임 저장이 409가 된다. 새 버전을 즉시 돌려줘 화면이
 * 이를 흡수한다.
 */
public record ProfileImageResponse(String profileImageUrl, int version) {

    /** 키를 조회 경로로 바꾼다. 사진이 없으면 {@code null}이다. */
    public static String urlOf(String profileImageKey) {
        return profileImageKey == null ? null : "/api/user-images/" + profileImageKey;
    }
}
```

- [ ] **Step 4: 리포지토리에 키 조회를 더한다**

`UserRepository.java`에 추가한다.

```java
    Optional<User> findByProfileImageKey(String profileImageKey);
```

- [ ] **Step 5: 서비스**

```java
package com.getit.account;

import com.getit.account.dto.ProfileImageResponse;
import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.security.CurrentUserProvider;
import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 프로필 사진 등록·교체·삭제·조회({@code ACC-PROF-006}). 계약의 정본은 docs/api/account-api.md다.
 *
 * <p><b>교체는 새 키를 발급한다.</b> 같은 키에 덮어쓰면 캐시가 옛 사진을 계속 보여준다. 키가
 * 바뀌면 주소가 바뀌므로 조회에 긴 캐시를 걸어도 안전하다.
 *
 * <p><b>파일 쓰기 순서가 중요하다.</b> 새 파일을 먼저 쓰고 DB를 갱신한 뒤 옛 파일을 지운다.
 * 옛 파일을 먼저 지우면 DB가 실패했을 때 사진이 사라진다.
 */
@Service
public class ProfileImageService {

    private final UserRepository userRepository;
    private final UserImageStorage storage;
    private final CurrentUserProvider currentUserProvider;

    public ProfileImageService(
            UserRepository userRepository,
            UserImageStorage storage,
            CurrentUserProvider currentUserProvider) {
        this.userRepository = userRepository;
        this.storage = storage;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public ProfileImageResponse upload(org.springframework.web.multipart.MultipartFile image) {
        User user = requireCurrentUser();
        String previousKey = user.getProfileImageKey();
        String newKey = UUID.randomUUID().toString();

        storage.store(newKey, image);
        user.changeProfileImageKey(newKey);
        userRepository.saveAndFlush(user);
        storage.deleteQuietly(previousKey);

        return new ProfileImageResponse(ProfileImageResponse.urlOf(newKey), user.getVersion());
    }

    /** 사진이 없어도 204다 — 두 번 누른 사용자에게 오류를 보여줄 이유가 없다. */
    @Transactional
    public void delete() {
        User user = requireCurrentUser();
        String key = user.getProfileImageKey();
        if (key == null) {
            return;
        }
        user.changeProfileImageKey(null);
        userRepository.saveAndFlush(user);
        storage.deleteQuietly(key);
    }

    /**
     * 키로 회원을 먼저 찾고 그다음 파일을 읽는다. 키에서 파일 경로를 바로 만들면 DB에서
     * 지운 사진이 파일만으로 계속 열린다 — 삭제의 정본은 컬럼이다.
     */
    @Transactional(readOnly = true)
    public Resource readByKey(String key) {
        User owner = userRepository.findByProfileImageKey(key)
                .orElseThrow(() -> ApiException.of(ErrorCode.NOT_FOUND));
        return storage.read(owner.getProfileImageKey());
    }

    private User requireCurrentUser() {
        return userRepository.findById(currentUserProvider.requireUserId())
                .orElseThrow(() -> ApiException.of(ErrorCode.NOT_FOUND));
    }
}
```

- [ ] **Step 6: 컨트롤러**

```java
package com.getit.account;

import com.getit.account.dto.ProfileImageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 프로필 사진 API({@code ACC-PROF-006}). 계약의 정본은 docs/api/account-api.md다.
 *
 * <p><b>변경 경로는 {@code me} 하나뿐이다.</b> 타인의 사진을 바꾸는 경로는 존재하지 않으므로
 * 그런 호출은 403이 아니라 404다({@code ACC-PROF-002}와 같은 방식).
 *
 * <p><b>조회는 공개다.</b> 공개 프로필이 비로그인으로 열리므로 사진도 같이 보여야 앞뒤가 맞는다.
 * 대신 주소가 회원 번호가 아니라 임의 키라 회원 번호를 훑어 사진을 긁어모을 수 없다.
 */
@RestController
@Tag(name = "프로필 사진", description = "등록·교체·삭제와 공개 조회")
public class ProfileImageController {

    private static final long CACHE_SECONDS = 31_536_000L;

    private final ProfileImageService profileImageService;

    public ProfileImageController(ProfileImageService profileImageService) {
        this.profileImageService = profileImageService;
    }

    @PutMapping(value = "/api/users/me/profile-image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "프로필 사진 등록·교체",
            description = "version을 요구하지 않습니다. 응답에 새 version이 들어 있습니다.")
    public ProfileImageResponse upload(@RequestPart("image") MultipartFile image) {
        return profileImageService.upload(image);
    }

    @DeleteMapping("/api/users/me/profile-image")
    @Operation(summary = "프로필 사진 삭제", description = "사진이 없어도 204입니다.")
    public ResponseEntity<Void> delete() {
        profileImageService.delete();
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/user-images/{key}")
    @Operation(summary = "프로필 사진 조회", description = "인증이 필요하지 않습니다.")
    @SecurityRequirements
    public ResponseEntity<Resource> image(@PathVariable String key) {
        Resource resource = profileImageService.readByKey(key);
        // 교체 시 키가 바뀌어 주소가 달라지므로 길게 캐시해도 옛 사진이 남지 않는다.
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofSeconds(CACHE_SECONDS)).cachePublic().immutable())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .header("X-Content-Type-Options", "nosniff")
                .body(resource);
    }
}
```

- [ ] **Step 7: 공개 경로 허용 목록에 추가**

`SecurityConfig.java`의 `PUBLIC_GET` 배열에 한 줄 넣는다.

```java
            "/api/user-images/*",
```

- [ ] **Step 8: 테스트가 통과하는지 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.ProfileImageApiTest' 2>&1 | tail -6
```

Expected: `BUILD SUCCESSFUL`, 8개 테스트 통과.

- [ ] **Step 9: 명세와 구현 대조**

```bash
cd /c/fin && python3 backend/tools/api-diff.py
```

Expected: "명세 없음" 0건. 새 엔드포인트 3개가 Task 1에서 문서화됐으므로 일치 항목이 3 늘어난다.

- [ ] **Step 10: 커밋**

```bash
cd /c/fin && git add backend/src/main/java/com/getit/account/ProfileImageService.java backend/src/main/java/com/getit/account/ProfileImageController.java backend/src/main/java/com/getit/account/dto/ProfileImageResponse.java backend/src/main/java/com/getit/account/UserRepository.java backend/src/main/java/com/getit/common/security/SecurityConfig.java backend/src/test/java/com/getit/account/ProfileImageApiTest.java && git commit -m "$(cat <<'EOF'
feat(account): 프로필 사진 등록·삭제·공개 조회 엔드포인트

ACC-PROF-006. 등록과 교체를 PUT 하나로 둔 이유는 사진이 한 장뿐이라 "없으면 만들고
있으면 바꾼다"가 곧 PUT이기 때문이다. 나누면 호출자가 먼저 상태를 알아야 한다.

교체 때 새 키를 발급한다. 같은 키에 덮어쓰면 캐시가 옛 사진을 계속 보여주는데,
키가 바뀌면 주소가 달라져 조회에 1년 캐시를 걸어도 안전하다. 채팅 이미지의
no-store와 반대로 가는 근거가 이것이다 — 그쪽은 참여자 전용 사설 이미지다.

파일을 먼저 쓰고 DB를 갱신한 뒤 옛 파일을 지운다. 순서를 뒤집으면 DB 실패 시
사진이 사라진다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: 프로필 응답에 사진 필드

**Files:**
- Modify: `backend/src/main/java/com/getit/account/dto/MyProfileResponse.java`
- Modify: `backend/src/main/java/com/getit/account/dto/PublicProfileResponse.java`
- Modify: `backend/src/test/java/com/getit/account/ProfileImageApiTest.java`

**Interfaces:**
- Consumes: `ProfileImageResponse.urlOf(String)`(Task 4)
- Produces: 두 응답의 `profileImageUrl` 필드. Task 7·8이 소비한다

- [ ] **Step 1: 실패하는 테스트를 더한다**

`ProfileImageApiTest`에 두 개를 추가한다.

```java
// 9) 사진을 등록한 회원의 공개 프로필(토큰 없이 조회)에 profileImageUrl이 있고
//    /api/user-images/로 시작한다
// 10) 사진이 없는 회원의 공개 프로필과 본인 프로필에서 profileImageUrl이 null이다
```

- [ ] **Step 2: 실패 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.ProfileImageApiTest' 2>&1 | tail -8
```

Expected: 컴파일 실패 또는 필드 없음으로 실패.

- [ ] **Step 3: `PublicProfileResponse`에 필드 추가**

레코드 컴포넌트에 `String profileImageUrl`을 `sellerCancelledOrderCount` 다음에 넣고, `of`에서 `ProfileImageResponse.urlOf(user.getProfileImageKey())`를 넘긴다. 클래스 주석의 "여섯 필드가 전부다"를 "일곱 필드가 전부다"로 고치고, `ACC-PROF-004`가 이제 사진을 포함한다는 사실을 한 줄 덧붙인다.

- [ ] **Step 4: `MyProfileResponse`에 필드 추가**

레코드 컴포넌트에 `String profileImageUrl`을 `pointBalance` 다음, `version` 앞에 넣는다. `of`와 `ofNewUser` 두 팩토리 모두 채운다 — `ofNewUser`는 가입 직후라 항상 `null`이다.

- [ ] **Step 5: 테스트 통과 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.account.ProfileImageApiTest' --tests 'com.getit.account.*ProfileApiTest' 2>&1 | tail -6
```

Expected: `BUILD SUCCESSFUL`. 기존 프로필 테스트도 함께 통과해야 한다 — 필드가 늘어도 기존 단정이 깨지지 않는지 보는 것이다.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin && git add backend/src/main/java/com/getit/account/dto/MyProfileResponse.java backend/src/main/java/com/getit/account/dto/PublicProfileResponse.java backend/src/test/java/com/getit/account/ProfileImageApiTest.java && git commit -m "$(cat <<'EOF'
feat(account): 프로필 응답에 사진 주소 추가

ACC-PROF-004가 공개 항목을 다섯으로 늘린 데 따른 구현이다. 본인 표현과 공개 표현이
별개 타입이라 두 곳에 각각 넣는다 — 같은 응답에서 요청자 신원에 따라 필드를 빼는
방식이면 언젠가 한 필드가 새어 나간다는 기존 판단을 그대로 따른다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: 채팅 응답에 상대방 사진

**Files:**
- Modify: `backend/src/main/java/com/getit/chat/dto/ChatResponses.java`
- Modify: 상대방 닉네임을 채우는 조회 코드(`ChatService` 또는 채팅 리포지토리 — `counterpartNickname`을 grep해 그 자리를 찾는다)
- Modify: 해당 채팅 테스트

**Interfaces:**
- Consumes: `ProfileImageResponse.urlOf(String)`(Task 4)
- Produces: `RoomItem.counterpartImageUrl`, 방 상세의 같은 필드. Task 10이 소비한다

- [ ] **Step 1: 지금 상대방 정보를 어디서 채우는지 찾는다**

```bash
cd /c/fin && grep -rn "counterpartNickname" backend/src/main/java/com/getit/chat/
```

닉네임을 넣는 바로 그 자리가 사진을 넣을 자리다.

- [ ] **Step 2: 실패하는 테스트를 더한다**

기존 채팅 테스트 파일에 추가한다.

```java
// 상대방이 사진을 등록하면 방 목록의 counterpartImageUrl이 /api/user-images/로 시작한다
// 내가 사진을 등록해도 응답 어디에도 내 사진 주소가 들어가지 않는다
```

- [ ] **Step 3: 실패 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.chat.*' 2>&1 | tail -8
```

Expected: 컴파일 실패 또는 필드 없음.

- [ ] **Step 4: 레코드와 조회에 필드 추가**

`RoomItem`과 방 상세 레코드에 `String counterpartImageUrl`을 `counterpartNickname` 바로 다음에 넣는다. 조회가 JPQL/네이티브면 `u.profile_image_key`를 함께 select해 `ProfileImageResponse.urlOf`로 감싼다. **내 사진은 어떤 필드에도 넣지 않는다.**

- [ ] **Step 5: 테스트 통과 확인**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew test --tests 'com.getit.chat.*' 2>&1 | tail -6
```

Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin && git add backend/src/main/java/com/getit/chat/ backend/src/test/java/com/getit/chat/ && git commit -m "$(cat <<'EOF'
feat(chat): 방 목록·상세에 상대방 사진 주소 추가

counterpartNickname 옆자리다. 내 사진은 응답에 싣지 않는다 — 채팅에서 보이는 것은
상대방 아바타 하나이고, 말풍선 양쪽에 아바타를 세우면 좁은 화면에서 본문 폭만 먹는다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: 프론트 타입과 API 클라이언트

**Files:**
- Modify: `frontend/src/api/types.ts`
- Modify: `frontend/src/api/profiles.ts`
- Modify: `frontend/src/api/account.ts`
- Modify: `frontend/src/features/profile/workspace.ts`

**Interfaces:**
- Consumes: Task 5·6의 응답 필드
- Produces:
  - `UserProfile.profileImageUrl: string | null`
  - `PublicProfile`에 같은 필드(`Pick`에 추가)
  - `accountApi.uploadProfileImage(token: string, file: File): Promise<{ profileImageUrl: string; version: number }>`
  - `accountApi.deleteProfileImage(token: string): Promise<void>`
  - `profileWorkspace`의 목업 분기 둘. Task 8·9가 쓴다

- [ ] **Step 1: 타입에 필드를 더한다**

`types.ts`의 `UserProfile`에 `profileImageUrl: string | null`을 넣는다.

- [ ] **Step 2: 공개 필드 화이트리스트를 넓힌다**

`profiles.ts`에서 `PublicProfile`의 `Pick<...>` 목록에 `'profileImageUrl'`을 더하고, `publicFields`의 구조분해와 반환 객체에도 같이 넣는다. **이 함수가 `!162`의 개인정보 차단 장치다 — 여기 빠뜨리면 사진이 화면까지 오지 않는다.**

```typescript
export type PublicProfile = Pick<UserProfile, 'id' | 'nickname' | 'reviewScore' | 'encoreVibeScore' | 'sellerStatus' | 'sellerCancelledOrderCount' | 'profileImageUrl'>

export function publicFields(profile: PublicProfile): PublicProfile {
  const { id, nickname, reviewScore, encoreVibeScore, sellerStatus, sellerCancelledOrderCount, profileImageUrl } = profile
  return { id, nickname, reviewScore, encoreVibeScore, sellerStatus, sellerCancelledOrderCount, profileImageUrl }
}
```

- [ ] **Step 3: API 클라이언트 두 함수**

`account.ts`의 `accountApi` 객체에 추가한다. `apiRequest`는 `FormData`를 이미 인식해 `Content-Type`을 직접 세팅하지 않는다.

```typescript
  uploadProfileImage: (token: string, file: File) => {
    const body = new FormData()
    body.append('image', file)
    return apiRequest<{ profileImageUrl: string; version: number }>('/api/users/me/profile-image', { method: 'PUT', token, body })
  },
  deleteProfileImage: (token: string) => apiRequest<void>('/api/users/me/profile-image', { method: 'DELETE', token }),
```

- [ ] **Step 4: 목업 분기**

`workspace.ts`의 `createPreviewProfiles`에 추가한다. 미리보기 사용자 `me`의 초기값에 `profileImageUrl: null`을 넣고, 두 함수를 반환 객체에 더한다.

```typescript
    uploadProfileImage: async (_token, file) => {
      if (file.size > 5 * 1024 * 1024) throw new ApiError(422, 'IMAGE_TOO_LARGE', '이미지는 5MB 이하여야 합니다.')
      if (file.type !== 'image/jpeg' && file.type !== 'image/png') throw new ApiError(422, 'IMAGE_TYPE_NOT_ALLOWED', 'JPEG 또는 PNG 이미지만 허용합니다.')
      // 미리보기에는 서버가 없다. 브라우저가 들고 있는 파일을 그대로 가리킨다.
      me = { ...me, profileImageUrl: URL.createObjectURL(file), version: me.version + 1 }
      return { profileImageUrl: me.profileImageUrl!, version: me.version }
    },
    deleteProfileImage: async () => {
      me = { ...me, profileImageUrl: null, version: me.version + 1 }
    },
```

같은 파일의 `publicProfile` 목업 분기 셋(`me`·733·734)에도 `profileImageUrl`을 채운다 — 733·734는 `null`로 둔다.

- [ ] **Step 5: 타입 검사**

```bash
cd /c/fin/frontend && npx tsc -b
```

Expected: 통과. `UserProfile`을 만드는 다른 목업·픽스처가 있으면 `profileImageUrl`이 없다고 잡히므로 전부 `null`로 채운다.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin && git add frontend/src/api/types.ts frontend/src/api/profiles.ts frontend/src/api/account.ts frontend/src/features/profile/workspace.ts && git commit -m "$(cat <<'EOF'
feat(frontend): 프로필 사진 타입과 API 클라이언트

publicFields 화이트리스트에도 함께 넣었다. 그 함수가 공개 프로필의 개인정보 차단
장치라 여기를 빠뜨리면 서버가 보낸 사진이 화면까지 오지 않는다.

목업 분기는 URL.createObjectURL로 미리보기를 만든다. 프론트 테스트는 항상 목업
모드라 이 분기가 없으면 업로드 경로를 테스트할 수 없다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 8: 공유 `Avatar`

세 곳에 복사돼 있던 원형 표시를 하나로 모은다. 사진을 끼우기 전에 먼저 한다 — 안 그러면 네 벌째가 된다.

**Files:**
- Create: `frontend/src/features/profile/Avatar.tsx`
- Create: `frontend/src/features/profile/Avatar.test.tsx`
- Modify: `frontend/src/pages/my/MyHomePage.tsx`
- Modify: `frontend/src/features/profile/ProfileSummary.tsx`
- Modify: `frontend/src/pages/ChatListPage.tsx`

**Interfaces:**
- Consumes: `UserProfile.profileImageUrl`(Task 7)
- Produces: `export default function Avatar({ nickname, imageUrl, size }: { nickname: string; imageUrl?: string | null; size?: 'sm' | 'md' }): JSX.Element`. Task 9·10이 쓴다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import Avatar from './Avatar'

it('사진이 있으면 이미지를 그린다', () => {
  render(<Avatar nickname="제이엠" imageUrl="/api/user-images/abc" />)

  const image = screen.getByRole('presentation', { hidden: true })
  expect(image).toHaveAttribute('src', '/api/user-images/abc')
})

it('사진이 없으면 닉네임 첫 글자를 그린다', () => {
  const { container } = render(<Avatar nickname="제이엠" imageUrl={null} />)

  expect(container.textContent).toBe('제')
})

it('장식이므로 닉네임을 두 번 읽히지 않게 한다', () => {
  const { container } = render(<Avatar nickname="제이엠" imageUrl="/api/user-images/abc" />)

  expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
})

it('이모지처럼 서로게이트 쌍인 첫 글자를 쪼개지 않는다', () => {
  const { container } = render(<Avatar nickname="🎫티켓" imageUrl={null} />)

  expect(container.textContent).toBe('🎫')
})
```

- [ ] **Step 2: 실패 확인**

```bash
cd /c/fin/frontend && npx vitest run src/features/profile/Avatar.test.tsx
```

Expected: FAIL — `Avatar`가 없다.

- [ ] **Step 3: 구현**

```tsx
/**
 * 회원을 가리키는 원형 표시. **마이 홈·공개 프로필·채팅 목록이 같이 쓴다.**
 *
 * 사진이 있으면 사진을, 없으면 닉네임 첫 글자를 그린다. 서버는 대체 이미지를 만들지 않는다
 * (`ACC-PROF-006`) — 없을 때 무엇을 보여줄지는 화면의 몫이다.
 *
 * 세 화면이 각자 원을 그리고 있었고 크기·배경·이니셜 계산이 서로 달랐다. 사진을 세 곳에
 * 따로 끼우면 네 벌째가 되므로 먼저 하나로 모은다.
 *
 * 장식이라 `aria-hidden`이다. 바로 옆에 닉네임이 글자로 있어서, 여기까지 읽히면 스크린리더가
 * 같은 이름을 두 번 말한다.
 */
const sizes = {
  sm: 'size-[2.875rem] text-[13px]',
  md: 'size-14 text-xl',
} as const

/** 서로게이트 쌍을 쪼개지 않으려고 전개 연산자로 자른다 — `nickname[0]`이면 이모지가 깨진다. */
function initial(nickname: string) {
  return [...nickname][0] ?? ''
}

export default function Avatar({
  nickname,
  imageUrl,
  size = 'md',
}: {
  nickname: string
  imageUrl?: string | null
  size?: 'sm' | 'md'
}) {
  const shape = `grid shrink-0 place-items-center overflow-hidden rounded-full ${sizes[size]}`

  if (imageUrl) {
    return (
      <span aria-hidden="true" className={shape}>
        <img src={imageUrl} alt="" className="size-full object-cover" />
      </span>
    )
  }

  return (
    <span aria-hidden="true" className={`${shape} bg-green-soft font-bold text-brand-green`}>
      {initial(nickname)}
    </span>
  )
}
```

- [ ] **Step 4: 테스트 통과 확인**

```bash
cd /c/fin/frontend && npx vitest run src/features/profile/Avatar.test.tsx
```

Expected: 4개 통과.

- [ ] **Step 5: 세 화면을 교체한다**

`MyHomePage.tsx:79`의 `<span aria-hidden="true" className="grid size-14 ...">{[...nickname][0]}</span>`를 `<Avatar nickname={nickname} imageUrl={profileImageUrl} />`로 바꾸고, 그 컴포넌트가 `profileImageUrl`을 prop으로 받도록 호출부를 따라 고친다.

`ProfileSummary.tsx`의 같은 `<span>`을 `<Avatar nickname={profile.nickname} imageUrl={profile.profileImageUrl} />`로 바꾼다.

`ChatListPage.tsx:93`의 `<span ...>{initials(room.counterpartNickname)}</span>`을 `<Avatar nickname={room.counterpartNickname} imageUrl={room.counterpartImageUrl} size="sm" />`로 바꾸고, 파일 위쪽의 `function initials(...)`를 지운다. 이 화면만 회색 그라데이션 배경이었는데 `Avatar`의 연녹색으로 통일된다 — 의도한 변화다.

- [ ] **Step 6: 회귀 확인**

```bash
cd /c/fin/frontend && npx vitest run src/pages/my src/pages/ChatPages.test.tsx src/features/profile
```

Expected: 전부 통과. 이니셜 문자열을 직접 단정하던 기존 테스트가 있으면 `Avatar`가 같은 글자를 그리므로 그대로 통과해야 한다.

- [ ] **Step 7: 커밋**

```bash
cd /c/fin && git add frontend/src/features/profile/Avatar.tsx frontend/src/features/profile/Avatar.test.tsx frontend/src/pages/my/MyHomePage.tsx frontend/src/features/profile/ProfileSummary.tsx frontend/src/pages/ChatListPage.tsx && git commit -m "$(cat <<'EOF'
feat(frontend): 원형 회원 표시를 공유 Avatar로 모은다

마이 홈·공개 프로필·채팅 목록에 같은 원이 세 벌 있었고 크기·배경·이니셜 계산이
서로 달랐다. 사진을 세 곳에 따로 끼우면 네 벌째가 되므로 먼저 합친다.

채팅 목록의 회색 그라데이션이 연녹색으로 바뀐다. 의도한 통일이다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 9: 프로필 관리 화면의 사진 카드

**Files:**
- Create: `frontend/src/features/profile/ProfileImageCard.tsx`
- Modify: `frontend/src/pages/my/ProfileEditPage.tsx`
- Modify: `frontend/src/pages/my/ProfilePages.test.tsx`

**Interfaces:**
- Consumes: `Avatar`(Task 8), `profileWorkspace.uploadProfileImage/deleteProfileImage`(Task 7)
- Produces: `ProfileImageCard({ profile, token, onChanged })` — `onChanged(next: { profileImageUrl: string | null; version: number })`로 부모에 새 상태를 올린다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`ProfilePages.test.tsx`에 추가한다.

```tsx
it('사진을 올리면 미리보기가 바뀌고 입력 중이던 닉네임이 남는다', async () => {
  const user = userEvent.setup()
  renderProfileEditPage()

  await user.clear(await screen.findByLabelText('닉네임'))
  await user.type(screen.getByLabelText('닉네임'), '고치는중')
  const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
  await user.upload(screen.getByLabelText('사진 변경'), file)

  expect(await screen.findByText('사진을 저장했습니다.')).toBeInTheDocument()
  expect(screen.getByLabelText('닉네임')).toHaveValue('고치는중')
})

it('사진을 올린 뒤에도 닉네임 저장이 버전 충돌 없이 된다', async () => {
  const user = userEvent.setup()
  renderProfileEditPage()

  const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
  await user.upload(await screen.findByLabelText('사진 변경'), file)
  await user.clear(screen.getByLabelText('닉네임'))
  await user.type(screen.getByLabelText('닉네임'), '새이름')
  await user.click(screen.getByRole('button', { name: '닉네임 저장' }))

  expect(await screen.findByText('닉네임을 저장했습니다.')).toBeInTheDocument()
})

it('사진을 지우면 이니셜로 돌아간다', async () => {
  const user = userEvent.setup()
  renderProfileEditPage()

  const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
  await user.upload(await screen.findByLabelText('사진 변경'), file)
  await user.click(await screen.findByRole('button', { name: '사진 삭제' }))

  expect(await screen.findByText('사진을 삭제했습니다.')).toBeInTheDocument()
})
```

`renderProfileEditPage`는 같은 파일의 기존 렌더 헬퍼를 따른다. 없으면 기존 테스트가 `ProfileEditPage`를 어떻게 렌더하는지 복사한다. `URL.createObjectURL`은 jsdom에 없으므로 파일 맨 위에 스텁을 둔다.

```tsx
beforeAll(() => {
  // jsdom에는 없다. 목업 업로드가 이걸로 미리보기 주소를 만든다.
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:preview', writable: true })
})
```

- [ ] **Step 2: 실패 확인**

```bash
cd /c/fin/frontend && npx vitest run src/pages/my/ProfilePages.test.tsx
```

Expected: FAIL — `사진 변경` 레이블이 없다.

- [ ] **Step 3: 카드 구현**

```tsx
import { useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { UserProfile } from '../../api/types'
import Button from '../common/Button'
import { cardClass } from '../my/ui'
import { profileWorkspace } from './workspace'
import Avatar from './Avatar'

/**
 * 프로필 사진 등록·교체·삭제(`ACC-PROF-006`).
 *
 * **닉네임 폼과 별도 카드다.** 닉네임은 `version`을 함께 보내는 폼이고 사진은 `version` 없이
 * 바로 올라간다. 한 `<form>`에 섞으면 제출 경로가 둘이 된다.
 *
 * 성공하면 부모에게 새 `version`을 올린다. 사진 변경도 `user.version`을 올리므로, 화면이 옛
 * 버전을 들고 있으면 곧이어 누른 닉네임 저장이 409가 된다(`ACC-PROF-002`).
 */
export default function ProfileImageCard({
  profile,
  token,
  onChanged,
}: {
  profile: UserProfile
  token: string
  onChanged: (next: { profileImageUrl: string | null; version: number }) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function upload(file: File | undefined) {
    if (!file || busy) return
    setNotice(''); setError(''); setBusy(true)
    try {
      const next = await profileWorkspace.uploadProfileImage(token, file)
      onChanged(next)
      setNotice('사진을 저장했습니다.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.userMessage : '사진을 저장하지 못했습니다.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    if (busy) return
    setNotice(''); setError(''); setBusy(true)
    try {
      await profileWorkspace.deleteProfileImage(token)
      onChanged({ profileImageUrl: null, version: profile.version + 1 })
      setNotice('사진을 삭제했습니다.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.userMessage : '사진을 삭제하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`${cardClass} grid gap-4`} aria-label="프로필 사진">
      <div className="flex items-center gap-4">
        <Avatar nickname={profile.nickname} imageUrl={profile.profileImageUrl} />
        <div className="grid gap-1">
          <label className="inline-flex min-h-11 w-fit cursor-pointer items-center rounded-pill border border-line px-4 text-sm font-bold">
            사진 변경
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              disabled={busy}
              onChange={event => void upload(event.target.files?.[0])}
            />
          </label>
          <p className="text-xs text-ink-secondary">JPEG · PNG · 5MB 이하</p>
        </div>
      </div>
      {profile.profileImageUrl && (
        <Button variant="secondary" onClick={() => void remove()} disabled={busy}>사진 삭제</Button>
      )}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </section>
  )
}
```

`<label>`이 `사진 변경` 글자와 `<input type="file">`을 함께 감싸므로 `getByLabelText('사진 변경')`이 그 input을 찾는다.

- [ ] **Step 4: 페이지에 붙인다**

`ProfileEditPage.tsx`의 `ProfileForm` 안에서 닉네임 `<form>` **앞**에 카드를 놓는다. 설계 §7대로 `reload()`를 부르지 않고 응답만으로 상태를 갱신한다.

```tsx
<ProfileImageCard
  profile={profile}
  token={token}
  onChanged={next => setProfile(current => ({ ...current, ...next }))}
/>
```

- [ ] **Step 5: 테스트 통과 확인**

```bash
cd /c/fin/frontend && npx vitest run src/pages/my/ProfilePages.test.tsx
```

Expected: 신규 3개 포함 전부 통과.

- [ ] **Step 6: 커밋**

```bash
cd /c/fin && git add frontend/src/features/profile/ProfileImageCard.tsx frontend/src/pages/my/ProfileEditPage.tsx frontend/src/pages/my/ProfilePages.test.tsx && git commit -m "$(cat <<'EOF'
feat(frontend): 프로필 관리에 사진 등록·삭제 카드

닉네임 폼과 별도 카드로 뒀다. 닉네임은 version을 함께 보내는 폼이고 사진은 version
없이 올라가므로 한 form에 섞으면 제출 경로가 둘이 된다.

업로드 후 reload()를 부르지 않는다. 페이지가 key={token:id:version}으로 폼을 다시
마운트해서, 재조회하면 입력 중이던 닉네임이 날아간다. 응답의 주소와 새 version만으로
상태를 갱신한다.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 10: 전체 검증과 문서 마무리

**Files:**
- Modify: `frontend/CLAUDE.md`

**Interfaces:**
- Consumes: Task 1~9 전부
- Produces: 없음(최종 관문)

- [ ] **Step 1: 공유 컴포넌트 표에 `Avatar` 행을 추가한다**

`frontend/CLAUDE.md`의 공유 컴포넌트 표에 넣는다.

```markdown
| `profile/Avatar` | 마이 홈 · 공개 프로필 · 채팅 목록 | 회원을 가리키는 원형 표시. 사진이 있으면 사진, 없으면 닉네임 첫 글자다(`ACC-PROF-006`). 크기는 `sm`(채팅) `md`(나머지) 둘. 장식이라 `aria-hidden` — 바로 옆에 닉네임이 글자로 있어 여기까지 읽히면 이름이 두 번 들린다. 세 화면이 각자 원을 그려 크기·배경·이니셜 계산이 갈려 있던 것을 합친 것이다 |
```

- [ ] **Step 2: 백엔드 전 스위트**

```bash
cd /c/fin/backend && JAVA_HOME="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot" ./gradlew cleanTest test 2>&1 | tail -6
```

Expected: `BUILD SUCCESSFUL`. **중요: 파이프로 넘기면 gradle 실패가 exit 0으로 가려진다.** 반드시 마지막 줄의 `BUILD SUCCESSFUL`을 눈으로 확인한다. 실패 수는 아래로 센다.

```bash
cd /c/fin/backend && grep -h -o 'tests="[0-9]*" skipped="[0-9]*" failures="[0-9]*" errors="[0-9]*"' build/test-results/test/*.xml | awk -F'"' '{t+=$2; s+=$4; f+=$6; e+=$8} END {print "tests="t, "failures="f, "errors="e}'
```

- [ ] **Step 3: 프론트 전 스위트·타입·린트·빌드**

```bash
cd /c/fin/frontend && npm run test -- --run 2>&1 | tail -6 && npx tsc -b && npm run lint 2>&1 | grep -c warning && npm run build 2>&1 | tail -3
```

Expected: 테스트 전부 통과, `tsc` 통과, 린트 경고 수가 기준선과 같음, 빌드 성공.

- [ ] **Step 4: 문서 검증 네 가지**

```bash
cd /c/fin && for f in docs/requirements/*.md; do
  awk -F'|' -v F="$f" '
    $2 ~ /^ [A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ | $/,"",id); m[id]++ }
    $2 ~ /^ AC-[A-Z]+-[A-Z]+-[0-9][0-9][0-9] $/ { id=$2; gsub(/^ AC-| $/,"",id); a[id]++ }
    END { d=0; for(i in m) if(!(i in a)) d++; for(i in a) if(!(i in m)) d++;
          printf "%-50s %d/%d mismatch=%d\n", F, length(m), length(a), d }' "$f"
done; grep -hoE '^### (GET|POST|PATCH|PUT|DELETE) /api/[^ ]*' docs/api/*.md | sort | uniq -d; grep -rnE 'TB[D]|TO[D]O|미정|추후 결정' docs/ | grep -v superpowers/plans; python3 backend/tools/api-diff.py
```

Expected: 전 파일 `mismatch=0`, 중복 경로 없음, 금지어 없음, `api-diff.py`의 "명세 없음" 0건.

- [ ] **Step 5: 커밋하고 푸시**

```bash
cd /c/fin && git add frontend/CLAUDE.md && git commit -m "$(cat <<'EOF'
docs: 공유 컴포넌트 표에 Avatar 추가

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
EOF
)" && git push -u origin feature/S15P21B105-195-profile-image
```

- [ ] **Step 6: MR을 만든다**

제목은 `feat(account): 프로필 사진 등록 — 공개 프로필·채팅에 상대 사진을 보인다 [S15P21B105-195]`. 본문은 `docs/conventions/git-convention.md` §4의 템플릿을 채우되, **테스트 항목에 Step 2~4에서 실제로 나온 숫자를 적는다.** 추측값을 적지 않는다. 리뷰어 참고 사항에 아래 둘을 남긴다.

- `ACC-PROF-004`의 공개 항목이 넷에서 다섯으로 늘었다. `!162`(개인정보 노출 축소)와 방향이 반대인 유일한 지점이며, 그래서 공개 범위를 공개 프로필과 채팅 상대방까지로 좁혔다
- 압축 폭탄 방어(픽셀 5천만 상한)를 프로필에만 넣었다. **채팅 업로드에는 같은 방어가 없다** — 같은 구멍이 남아 있다는 뜻이므로 별도 티켓으로 뺄지 판단이 필요하다

---

## 자체 점검 결과

**설계 문서 대비 빠진 것** — 없다. §3 요구사항은 Task 1, §4 ERD는 Task 1·2, §5 API는 Task 1·4·5·6, §6 저장·변환은 Task 3, §7 화면은 Task 8·9, §8 테스트는 각 Task와 Task 10이 맡는다. §9 범위 밖 항목은 어느 Task에도 없다.

**설계 문서에서 해결된 항목** — §5의 "채팅 오류 코드의 HTTP를 확인한다"는 `ChatErrors.image`가 이미 422라 그대로 쓴다.

**타입 일관성** — `ProfileImageResponse.urlOf`가 Task 4에서 정의되어 Task 5·6이 쓴다. `Avatar`의 시그니처는 Task 8에서 정의되어 Task 9가 쓴다. `profileImageUrl`(프로필)과 `counterpartImageUrl`(채팅) 두 이름을 끝까지 구분해 썼다.

**사람이 판단할 것 하나** — Task 10 Step 6의 채팅 압축 폭탄 구멍. 이 계획은 프로필만 막고 채팅은 건드리지 않는다.
