import { describe, expect, it } from 'vitest'
import type { OcrAutofillResult } from '../../api'
import { newListingDraft } from './listingForm'
import { applyOcrSuggestion } from './ocrSuggestions'

export const emptyOcr: OcrAutofillResult = { performanceId: null, performanceTitle: null, sessionStartsAt: null, seatType: null, seatGrade: null, floor: null, zone: null, rowNo: null, seatNumbers: null, entryNo: null, faceValue: null }
describe('OCR suggestions', () => {
  it('keeps every existing input when all fields are null', () => {
    const draft = { ...newListingDraft, quantity: '3', price: '100000', session: '2026-09-20T18:00', rowNo: 'A' }
    expect(applyOcrSuggestion(draft, emptyOcr)).toEqual(draft)
  })
  it('does not infer quantity or price and resets an old adjacency attestation', () => {
    const result = applyOcrSuggestion({ ...newListingDraft, quantity: '3', price: '100000', adjacent: true, numbers: '1, 2, 3' },
      { ...emptyOcr, seatType: 'RESERVED', floor: 0, rowNo: 12, seatNumbers: [12], faceValue: 132000, sessionStartsAt: '2026-09-20T09:00:00Z' })
    expect(result).toMatchObject({ quantity: '3', price: '100000', numbers: '12', adjacent: false, floor: '0', rowNo: '12', faceValue: '132000', session: '2026-09-20T18:00' })
  })
  it('clears incompatible seats when changing to standing', () => {
    expect(applyOcrSuggestion({ ...newListingDraft, floor: '1', rowNo: '5', numbers: '12', adjacent: true },
      { ...emptyOcr, seatType: 'STANDING', entryNo: [100] })).toMatchObject({ seatType: 'STANDING', floor: '', rowNo: '', numbers: '100', adjacent: false })
  })
})
