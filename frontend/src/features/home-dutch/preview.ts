import type { DutchItem, DutchLoader } from './model'

export type PreviewScenario = 'normal' | 'floor' | 'empty' | 'error' | 'boundary'
// 고정된 가상 서버 시각. 가격은 계산하지 않고 응답 스냅샷 두 개로 전환한다.
const serverTime = Date.parse('2026-09-03T12:00:00+09:00')
export function createPreviewLoader(scenario: PreviewScenario = 'normal'): DutchLoader {
  const start = Date.now()
  let calls = 0
  return async (signal) => {
    if (signal.aborted) throw new Error('조회가 취소되었습니다.')
    calls++
    if (scenario === 'error' && calls === 1) throw new Error('예시 조회 오류입니다. 다시 시도해주세요.')
    const delta = Date.now() - start
    const pricedAt = new Date(serverTime + delta).toISOString()
    if (scenario === 'empty') return { items: [], pricedAt, nextCursor: null, hasNext: false }
    const floor = scenario === 'floor' || (scenario === 'boundary' && delta >= 5000)
    const items = ['뮤지컬 웃는 남자', 'DAY6 2026 WORLD TOUR', 'IU THE GOLDEN HOUR'].map((performanceTitle, index): DutchItem => ({
      listingId: 9301 + index, performanceId: 301 + index, performanceTitle, posterUrl: null,
      sessionId: 401 + index, type: 'DUTCH', status: 'AVAILABLE', seatType: 'RESERVED',
      sessionStartsAt: '2026-09-20T18:00:00+09:00',
      seatGrade: ['VIP석', 'R석', 'R석'][index], floor: 1, zone: null, rowNo: `${index + 2}`, quantity: index + 1,
      faceValue: 198000, currentUnitPrice: floor ? 100000 : 178000, discountRate: floor ? 49 : 10,
      dutch: { floorPrice: 100000, nextDropAt: floor ? null : new Date(serverTime + (scenario === 'boundary' ? 5000 : 600000)).toISOString(), nextUnitPrice: floor ? null : scenario === 'boundary' ? 100000 : 174000 },
    }))
    // 미리보기는 한 페이지짜리 스냅샷이다. 이어 받을 다음 페이지를 지어내지 않는다.
    return { items, pricedAt, nextCursor: null, hasNext: false }
  }
}
export const homeDutchPreview = createPreviewLoader()
export const previewDetailPath = (id: number) => `/tickets/${({ 9301: 'laughs', 9302: 'day6', 9303: 'iu' } as Record<number, string>)[id] ?? id}`
