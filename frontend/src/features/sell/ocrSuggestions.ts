import type { OcrAutofillResult } from '../../api'
import { seoulInput, type ListingDraft } from './listingForm'

/** Null is absence of a suggestion, never an instruction to erase a seller's input. */
export function applyOcrSuggestion(draft: ListingDraft, result: OcrAutofillResult): ListingDraft {
  const next = { ...draft }
  if (result.sessionStartsAt !== null) next.session = seoulInput(result.sessionStartsAt)
  if (result.faceValue !== null) next.faceValue = String(result.faceValue)
  if (result.seatType !== null) {
    if (result.seatType !== draft.seatType) Object.assign(next, { floor: '', rowNo: '', zone: '', seatGrade: '', numbers: '', adjacent: false })
    next.seatType = result.seatType
    if (result.seatGrade !== null) next.seatGrade = result.seatGrade
    if (result.zone !== null) next.zone = result.zone
    if (result.seatType === 'RESERVED') {
      if (result.floor !== null) next.floor = String(result.floor)
      if (result.rowNo !== null) next.rowNo = String(result.rowNo)
      if (result.seatNumbers !== null) next.numbers = result.seatNumbers.join(', ')
    } else if (result.entryNo !== null) next.numbers = result.entryNo.join(', ')
    // A previous adjacency attestation cannot attest to newly read seats.
    if (next.numbers !== draft.numbers || next.floor !== draft.floor || next.zone !== draft.zone || next.rowNo !== draft.rowNo) next.adjacent = false
  }
  return next
}

export function ocrSuggestionRows(result: OcrAutofillResult): [string, string][] {
  const rows: [string, unknown][] = [
    ['공연', result.performanceTitle ?? result.performanceId], ['회차', result.sessionStartsAt ? seoulInput(result.sessionStartsAt).replace('T', ' ') : null],
    ['좌석 형태', result.seatType === 'RESERVED' ? '지정석' : result.seatType === 'STANDING' ? '스탠딩' : null],
    ['좌석 등급', result.seatGrade], ['층', result.floor], ['구역', result.zone], ['열', result.rowNo],
    ['좌석 번호', result.seatNumbers?.join(', ')], ['입장 번호', result.entryNo?.join(', ')], ['1매당 정가', result.faceValue === null ? null : `${result.faceValue.toLocaleString('ko-KR')}원`],
  ]
  return rows.filter(([, value]) => value != null).map(([label, value]) => [label, String(value)])
}
