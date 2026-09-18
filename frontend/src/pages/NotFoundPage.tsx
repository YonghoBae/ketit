import { useLocation } from 'react-router'
import { EmptyNote } from '../features/my/ui'

/** 없는 주소. 예전엔 홈으로 `replace` 리다이렉트해 오타를 알 길도 뒤로 갈 길도 없었다. */
export default function NotFoundPage() {
  const { pathname } = useLocation()
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold text-ink">페이지를 찾을 수 없어요</h1>
      <EmptyNote hint={`${pathname} 주소에 해당하는 화면이 없습니다.`} action={{ label: '마켓 홈으로', to: '/' }}>
        주소가 바뀌었거나 잘못 입력됐어요
      </EmptyNote>
    </div>
  )
}
