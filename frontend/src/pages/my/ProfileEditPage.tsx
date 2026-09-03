import { useState } from 'react'
import { BackendPendingButton, cardClass } from '../../features/my/ui'
import { userProfile } from '../../data/mockData'
import { useAuth } from '../../auth/AuthProvider'
import PhoneVerificationPanel from '../../features/account/PhoneVerificationPanel'

const labelClass = 'mb-1 block text-xs font-bold text-ink-secondary'
const inputClass =
  'min-h-[44px] w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink'

/** 원본 `profile-edit` 5462. 우측 `완료`는 크롬(AppShell)이 소유한다. */
export default function ProfileEditPage() {
  const auth = useAuth()
  const [name, setName] = useState(userProfile.name)

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">프로필 관리</h1>

      <div className="flex flex-col items-center gap-2">
        <span
          aria-hidden="true"
          className="flex h-18 w-18 items-center justify-center rounded-pill bg-green-soft text-2xl font-bold text-green-deep"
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

        {auth.token && (
          <div className="border-t border-line pt-4">
            <PhoneVerificationPanel
              token={auth.token}
              verifiedPhoneNumber={auth.user?.phoneVerified ? auth.user.phoneNumber : null}
              onVerified={auth.refreshUser}
            />
          </div>
        )}
      </div>
    </div>
  )
}
