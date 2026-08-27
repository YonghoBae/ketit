import { useState } from 'react'
import { cardClass } from '../../features/my/ui'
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
        <span
          aria-hidden="true"
          className="flex h-18 w-18 items-center justify-center rounded-pill bg-green-soft text-2xl font-bold text-green-deep"
        >
          {userProfile.initials}
        </span>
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
          <p className="rounded-sm border border-line bg-soft px-3 py-2.5 text-sm font-bold text-green-deep">
            ● PASS 본인인증 완료 ({userProfile.phoneMasked})
          </p>
        </div>
      </div>
    </div>
  )
}
