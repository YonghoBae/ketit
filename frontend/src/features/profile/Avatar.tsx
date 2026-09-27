import { useState } from 'react'
import { API_BASE_URL } from '../../api/client'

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

/** `sizes`와 같은 값의 픽셀. `<img>`의 width/height 속성으로 넣어 사진 도착 전에도 자리를 잡는다. */
const px = { sm: 46, md: 56 } as const

/** 서로게이트 쌍을 쪼개지 않으려고 전개 연산자로 자른다 — `nickname[0]`이면 이모지가 깨진다. */
function initial(nickname: string) {
  return [...nickname][0] ?? ''
}

/**
 * 서버가 돌려주는 `/api/user-images/{key}`는 origin-relative다. `<img src>`에 그대로 넣으면
 * 페이지 origin(예: Vite 개발 서버 :5173)을 기준으로 풀려, API가 다른 origin(:8080)에 있는
 * 로컬 실제 API 구성(`frontend/scripts/README.md`)에서는 항상 404가 난다. 나머지 코드가 쓰는
 * `API_BASE_URL`(`src/api/client.ts`)로 같은 방식으로 절대화한다. 운영은 nginx 뒤 단일
 * origin이라 `API_BASE_URL`이 빈 문자열이고, 그때는 오늘과 완전히 같은 문자열을 돌려준다.
 */
function resolveImageUrl(imageUrl: string): string {
  if (!API_BASE_URL || !imageUrl.startsWith('/')) return imageUrl
  return `${API_BASE_URL}${imageUrl}`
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
  // 사진을 못 불러오면(지워진 키·네트워크) 깨진 이미지 아이콘 대신 이니셜로 물러난다. 실패한 URL을
  // 기억해 두므로 부모가 새 사진 주소를 주면 다시 시도한다 — 불리언 하나면 교체한 사진도 이니셜로 남는다.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (imageUrl && failedUrl !== imageUrl) {
    return (
      <span aria-hidden="true" className={shape}>
        <img src={resolveImageUrl(imageUrl)} alt="" width={px[size]} height={px[size]} className="size-full object-cover" onError={() => setFailedUrl(imageUrl)} />
      </span>
    )
  }

  return (
    <span aria-hidden="true" className={`${shape} bg-green-soft font-bold text-brand-green`}>
      {initial(nickname)}
    </span>
  )
}
