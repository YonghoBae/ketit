# 파일 첨부 공통 컴포넌트

`FileAttachment`는 선택한 `File[]`을 부모가 관리하는 입력 컴포넌트다. OCR·채팅·분쟁의 실제 요청은 각 화면에서 수행한다. 브라우저의 MIME 메타데이터 검사는 서버의 실제 바이트 검사나 MP4 코덱·30초 길이 검증을 대체하지 않는다.

```tsx
const [files, setFiles] = useState<File[]>([])

<FileAttachment
  label="티켓 이미지"
  value={files}
  onChange={setFiles}
  rules={attachmentPolicies.ocr}
  hint="JPEG·PNG"
  busy={uploading}
  error={uploadError}
  onRetry={retryUpload}
/>
```

- `attachmentPolicies.ocr`: JPEG·PNG 1장, 5,242,880바이트 이하. LIST-OCR-001 및 listing-api.md의 OCR 요청 계약.
- `attachmentPolicies.chat`: JPEG·PNG 5장, 장당 5,242,880바이트 이하. OFFER-CHAT-005.
- `attachmentPolicies.dispute`: JPEG·PNG 3장(장당 5MB), MP4 1개(20MB). ESCROW-DISPUTE-003. 영상 30초 제한은 안내하고 서버에서 검증한다.
- `rules`에 허용 MIME·개수·바이트 제한을 전달해 다른 설정도 사용할 수 있다.
- **OCR·채팅 사진은 검증 전에 기기에서 줄인다**(`downscaleImage.ts`, 규칙의 `maxEdge`). 폰 원본(특히 고화소 모드)은 5MB를 쉽게 넘어 그냥 거절됐다. 상한을 넘거나 긴 변이 2000px를 넘거나 서버가 받지 않는 형식(WebP·HEIC, 브라우저가 디코드할 수 있을 때)일 때만 `createImageBitmap(imageOrientation: 'from-image')`로 EXIF 회전을 반영해 canvas에 그리고 JPEG 0.85로 바꾼다. 2000px는 티켓의 작은 좌석 글씨가 OCR에서 읽히는 선이다. 원본이 이미 받을 수 있는데 다시 인코딩한 쪽이 더 크면 원본을 쓴다. 줄이는 동안은 선택이 잠기고 `사진을 줄이는 중이에요.`를 알린다.
- 디코드 실패·canvas 미지원(jsdom 포함)이면 원본 그대로 기존 검증에 맡기고, 줄여도 상한을 넘으면 기존 거절 문구가 나온다. **분쟁 증빙은 줄이지 않는다** — `dispute` 규칙에 `maxEdge`가 없고, 영상은 어느 규칙에서도 건드리지 않는다. 프로필 사진(`ProfileImageCard`)도 같은 유틸을 긴 변 1024px로 쓴다(서버가 256×256으로 다시 바꾸므로, `ACC-PROF-006`).
- 테스트는 `ImageCodec`을 주입하거나 모듈을 모킹한다 — 크기 계산(`fitWithin`·`shouldDownscale`)은 순수 함수라 따로 검증한다.
- 잘못된 파일이 섞인 새 선택은 전체를 거절하며 기존 선택을 유지한다. 영상 두 개를 선택해도 기존 영상을 조용히 대체하지 않는다.
- **한 장만 받는 설정(규칙의 `maxCount` 합이 1, 지금은 OCR)은 새로 고르면 기존 파일을 바꾼다.** 더해 붙이면 늘 개수 초과로 거절돼 `빼기`를 먼저 눌러야 했다. 여러 장 받는 설정은 위처럼 더해 붙이고 대체하지 않는다.
- 터치 기기(`(pointer: coarse)`)에는 끌어다 놓을 곳이 없으므로 `파일을 여기에 끌어다 놓거나` 줄을 숨기고 선택 버튼을 `사진 찍기·앨범에서 선택`(영상을 받는 설정은 `촬영·앨범에서 선택`)으로 부른다. 데스크톱은 `파일 선택` 그대로다.
- 허용되지 않는 형식은 허용 형식을 적어 거절한다(`사진.heic: JPEG·PNG 파일만 올릴 수 있어요.`).
- `onChange`는 선택·삭제 결과를 전달한다. 실제 업로드 성공 후 부모가 빈 배열로 초기화한다. 새 선택이나 재시도 시 이전 서버 오류도 부모에서 초기화한다.
- `busy` 또는 `disabled`일 때 선택·삭제·재시도를 막는다. 요청 실패 시 선택은 유지되며 `error`와 선택적인 `onRetry`를 표시한다. 재시도의 멱등성·중복 전송 방지는 호출 화면의 API 계약을 따른다.
- 미리보기 URL은 내부에서 생성하고 삭제·교체·언마운트 시 해제한다. 업로드에는 미리보기 URL 대신 원본 File을 사용한다.
- OCR은 `image`, 채팅은 `images`와 JSON `payload`, 분쟁은 `evidence` 파트를 사용하는 각 API 계약에 맞춰 연결한다. 임의의 공용 업로드 API는 만들지 않는다.

기존 분쟁 화면의 `EvidencePicker`가 공통 컴포넌트를 사용한다. 분쟁 페이지 자체의 목업 제출 동작과 OCR/채팅/분쟁 서버 연동은 #72/#74/#84의 후속 작업이다. 이 컴포넌트 구현을 서버 업로드 완료로 취급하지 않는다.

검증: 공통 컴포넌트·분쟁 화면 테스트 14개 통과, build 통과, lint 오류 없음(기존 경고 3건). 파일 형식·크기·개수 경계, 오류 시 선택 보존, 재선택, 업로드 잠금·재시도, 삭제 후 포커스, StrictMode에서 미리보기 URL 해제를 검증했다. 실제 OS 파일 선택기와 모바일 화면의 시각 검증은 별도 확인이 필요하다.
