import type { ListingSearchItem } from '../../api/useListingSearch'
import type { Ticket } from '../../data/mockData'

const deliveryCode: Record<string, ListingSearchItem['delivery'][number]> = {
  'PIN 전달': 'PIN',
  '현장 전달': 'ONSITE',
  '택배': 'SHIPPING',
}

function numericId(value: string) {
  return [...value].reduce((total, char) => (total * 31 + char.charCodeAt(0)) % 2_000_000_000, 0)
}

export function mockSessionStartsAt(ticket: Ticket) {
  const match = ticket.dateLabel.match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/)
  return match
    ? `2026-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}T${match[3].padStart(2, '0')}:${match[4]}:00+09:00`
    : '2026-01-01T00:00:00+09:00'
}

/** 목업도 실제 검색 응답과 같은 카드 입력 모양으로 바꾸는 유일한 경계다. */
export function mockListingItem(ticket: Ticket): ListingSearchItem {
  const id = numericId(ticket.id)
  return {
    listingId: id,
    performanceId: id,
    sessionId: numericId(ticket.sessionId),
    sessionStartsAt: mockSessionStartsAt(ticket),
    type: ticket.dutch ? 'DUTCH' : 'NORMAL',
    seatType: 'RESERVED',
    seatGrade: ticket.seatGrade,
    floor: null,
    zone: null,
    rowNo: ticket.seatDetail,
    quantity: Number(ticket.quantityLabel.match(/\d+/)?.[0] ?? 1),
    sellerAttestedAdjacent: false,
    delivery: [deliveryCode[ticket.delivery] ?? 'OTHER'],
    faceValue: ticket.listPrice,
    negotiable: false,
    status: 'AVAILABLE',
    version: 0,
    createdAt: '2026-01-01T00:00:00Z',
    performanceTitle: ticket.title,
    venueName: ticket.venue,
    unitPrice: ticket.price,
    dutch: null,
    performance: {
      id,
      title: ticket.title,
      genre: ticket.category,
      venueName: ticket.venue,
      posterUrl: ticket.poster,
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
      seatScale: null,
      seatGradeParsed: false,
      seatGradePrices: {},
      sessionCount: 1,
    },
  }
}
