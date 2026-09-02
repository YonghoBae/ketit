import { useState } from 'react'
import { BackendPendingButton, cardClass } from '../../features/my/ui'
import { userProfile } from '../../data/mockData'

const labelClass = 'mb-1 block text-xs font-bold text-ink-secondary'
const inputClass =
  'min-h-[44px] w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink'

/** 원본 `profile-edit` 5462. 우측 `완료`는 크롬(AppShell)이 소유한다. */
export default function ProfileEditPage() {
  const [name, setName] = useState(userProfile.name)

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">프로필 관리</h1>

      <div className="flex flex-col items-center gap-2">
        {/* 원본 `.avatar`는 ink 채움 + 흰 글자다. 채움은 ink, 초록은 액센트. */}
        <span
          aria-hidden="true"
          className="flex h-18 w-18 items-center justify-center rounded-pill bg-ink text-2xl font-extrabold text-surface"
        >
          {userProfile.initials}
        </span>
        {/* 업로드는 파일 저장소가 있어야 한다. 버튼은 남기되 왜 안 되는지 말한다. */}
        <BackendPendingButton
          label="프로필 사진 변경"
          note="사진 업로드는 이미지 저장소가 붙는 단계에서 열려요. 지금 프로토타입에는 파일을 올릴 서버가 없습니다."
          className="min-h-[44px] px-3 text-sm font-bold text-green-deep"
        />
      </div>

      <div className={`${cardClass} flex flex-col gap-4`}>
        <div>
          <label className={labelClass} htmlFor="profile-name">
            닉네임
          </label>
          <input
            id="profile-name"
            type="text"
            className={`${inputClass} font-bold`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="profile-email">
            이메일 계정
          </label>
          <input
            id="profile-email"
            type="text"
            readOnly
            className={`${inputClass} bg-soft text-ink-secondary`}
            value={userProfile.email}
          />
        </div>

        <div>
          <p className={labelClass}>본인인증 상태</p>
          {/* 원본은 `재인증 ›`을 같은 soft 블록 안 우측에 둔다 — 밖으로 꺼내지 않는다. */}
          <div className="rounded-sm border border-line bg-soft px-3 py-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-green-deep">
                ● PASS 본인인증 완료 ({userProfile.phoneMasked})
              </p>
              <BackendPendingButton
                label="재인증 ›"
                note="재인증은 PASS 본인인증 연동이 붙는 단계에서 열려요. 지금 프로토타입에는 인증 기관을 부를 서버가 없습니다."
                className="min-h-[44px] shrink-0 px-0 text-sm font-semibold text-ink-secondary"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
