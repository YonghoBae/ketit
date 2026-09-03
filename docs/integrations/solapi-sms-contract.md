# 솔라피 SMS 연동 계약

> 근거: 솔라피 개발자 문서(https://solapi.com/developers/api/start, /developers/api/authentication, API Key 인증 방식 문서, 단일 메시지 발송 레퍼런스). 확인일: 2026-09-03.
> 이 문서는 **휴대전화 인증코드 발송**(`ACC-PHONE-001`)과 **거래 알림 SMS**(`AP-NOTIFY-001~003`)가 쓰는 유일한 SMS 제공자 계약이다. 카드결제는 토스페이먼츠, 계좌 이체·1원 인증은 SSAFY 금융망이며 이 문서와 무관하다.

## 왜 솔라피인가

국내 SMS 발송은 전기통신사업법상 **발신번호 사전등록**이 강제된다. 대부분의 국내 제공자는 그 등록에 통신서비스 이용증명원 같은 서류를 요구하고, 그 서류는 사실상 사업자 명의를 전제한다. 6주 팀 프로젝트에서 그 리드타임은 감당할 수 없다.

솔라피는 **가입 시 본인인증한 번호가 발신번호로 자동 등록**되어 서류 없이 즉시 발송할 수 있고, 가입과 함께 소액 크레딧이 들어온다. 다른 후보는 이렇게 걸렸다.

| 후보 | 걸린 지점 |
|---|---|
| 알리고 | 단가는 가장 싸지만 발신번호 등록이 사업자 확인을 요구한다 |
| Firebase Phone Auth | 코드 생성·시도 제한·해시 저장 흐름 전체를 가져가므로 `ACC-PHONE-001~003`과 정면으로 겹친다. Blaze(카드 등록) 필수 |
| Twilio·Vonage | 사업자 없이 가입되지만 한국 수신이 통신사 스팸 필터에 걸린다 |

## 인증

모든 요청은 API Key 방식 헤더 하나로 인증한다.

```
Authorization: HMAC-SHA256 apiKey=<API Key>, date=<ISO-8601>, salt=<난수 hex>, signature=<hex>
signature = HMAC-SHA256(apiSecret, date + salt)
```

- `date`와 `salt`는 **요청마다 새로 만든다.** 서명을 재사용하면 재전송 공격의 창이 열리고, 제공자가 시각 오차를 검사하므로 서버 시계가 어긋나면 인증이 실패한다.
- `apiSecret`은 서명 계산에만 쓰이고 요청으로 전송되지 않는다. 설정 파일에 적지 않고 환경 변수로만 주입한다(`GETIT_SOLAPI_API_SECRET`).
- 구현은 `com.getit.account.SolapiSignature`이며 헤더 형식과 서명식을 테스트가 검증한다.

## 단일 메시지 발송

`POST https://api.solapi.com/messages/v4/send`

```json
{ "message": { "to": "01012345678", "from": "01000000000", "text": "[GETIT] 인증번호 090924를 입력해 주세요. 3분 안에 유효합니다." } }
```

| 필드 | 필수 | 내용 |
|---|---|---|
| `message.to` | Y | 수신번호(숫자만) |
| `message.from` | Y | **사전 등록된 발신번호.** 등록되지 않은 번호는 제공자가 거절한다 |
| `message.text` | Y | 본문. 90바이트를 넘으면 LMS로 과금된다 |

응답은 `statusCode`가 `2000`이면 접수 성공이다(`groupId`·`messageId` 동반). **접수 성공은 단말 도달을 뜻하지 않는다** — 이통사 전달 결과는 이 응답이 말하지 않는다.

## 실패를 어떻게 다루나

**발송 실패는 예외로 올리지 않는다.** 인증코드 발송은 `phone_verification` 행이 커밋된 뒤 트랜잭션 밖에서 1회 일어나므로(`ACC-PHONE-001`), 여기서 예외를 던지면 이미 커밋된 인증 요청이 500으로 나간다. 회원은 같은 번호로 다시 요청하면 된다. 거래 알림 SMS도 같은 규율이다 — 발송 실패가 결제·주문 상태를 바꾸지 않는다(`AP-NOTIFY-003`).

접수되지 않은 응답(`statusCode != 2000`)과 통신 실패는 **경고 로그만 남긴다.** 본문은 로그에 남기지 않는다 — 인증코드가 그 안에 있다(account-api.md §3: 코드는 응답·알림·로그 어디에도 넣지 않는다).

자주 보게 될 거절 사유는 등록되지 않은 발신번호, 잔액 부족, 수신 거부 번호다. 셋 다 재시도로 풀리지 않으므로 자동 재시도를 넣지 않는다.

## 설정과 스위치

| 키 | 환경 변수 | 없을 때 |
|---|---|---|
| `getit.sms.solapi.api-key` | `GETIT_SOLAPI_API_KEY` | 발송기 빈이 만들어지지 않고 로깅 대체 발송기가 남는다 |
| `getit.sms.solapi.api-secret` | `GETIT_SOLAPI_API_SECRET` | 키만 있고 이게 없으면 기동 시 실패한다 |
| `getit.sms.solapi.sender` | `GETIT_SOLAPI_SENDER` | 같음 |
| `getit.sms.log-code` | `GETIT_SMS_LOG_CODE` | 기본 꺼짐. **로컬 전용** — 켜면 인증코드가 로그로 샌다 |

키가 없는 환경(로컬·테스트·CI)에서는 `SmsSenderFallbackConfig`의 로깅 발송기가 남아 **아무것도 발송되지 않는다.** 키가 있으면 `@Primary`가 붙은 솔라피 발송기가 이긴다.

## 비용

국내 SMS는 건당 20원 안팎이고 가입 시 지급되는 크레딧으로 십수 건을 보낼 수 있다. 인증코드 발송에는 사용자당 **3분에 3건**의 상한이 걸려 있어(`ACC-PHONE-002`, `PhoneVerificationService.REQUEST_WINDOW`) 루프로 비용을 태울 수 없다. 90바이트를 넘기면 LMS 단가가 적용되므로 인증 문구를 짧게 유지한다.
