/**
 * 임시 백엔드 전환 스위치.
 *
 * 백엔드 도메인 API가 모두 준비되면 이 파일을 삭제하고 `USE_REAL_API` 조건에서
 * API 쪽 분기만 남기면 된다. 테스트는 환경변수와 무관하게 목업을 사용한다.
 */
export const USE_MOCK_API =
  import.meta.env.MODE === 'test' || import.meta.env.VITE_USE_MOCK_API !== 'false'

export const USE_REAL_API = !USE_MOCK_API
