import { Navigate, useLocation } from 'react-router'

/** 이전 주소의 보기 방식과 날짜를 유지한 채 홈 라스트콜 영역으로 옮긴다. */
export default function LastcallRedirect() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  params.set('lastcall', '1')
  return <Navigate replace to={`/?${params.toString()}#lastcall`} />
}
