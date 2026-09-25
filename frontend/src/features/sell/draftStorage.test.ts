import { beforeEach, describe, expect, it } from 'vitest'
import { clearListingDraft, listingDraftKey, loadListingDraft, saveListingDraft } from './draftStorage'
import { newListingDraft } from './listingForm'

const key = listingDraftKey(1)
beforeEach(() => sessionStorage.clear())

describe('listing draft storage', () => {
  it('keys drafts by member and listing', () => {
    expect(listingDraftKey(1)).toBe('ketit:sell-draft:1:new')
    expect(listingDraftKey(1, 7101)).toBe('ketit:sell-draft:1:7101')
    expect(listingDraftKey(2)).not.toBe(listingDraftKey(1))
  })
  it('round-trips a draft and clears it', () => {
    const draft = { ...newListingDraft, price: '90000', delivery: ['PIN' as const] }
    saveListingDraft(key, { draft, step: 2, negotiable: true, performanceId: 101, version: null })
    expect(loadListingDraft(key, newListingDraft, null)).toEqual({ draft, step: 2, negotiable: true, performanceId: 101, version: null })
    clearListingDraft(key)
    expect(loadListingDraft(key, newListingDraft, null)).toBeNull()
  })
  it('drops fields whose type drifted and ignores broken or stale values', () => {
    sessionStorage.setItem(key, JSON.stringify({ draft: { price: 90000, zone: 'A', delivery: [1], adjacent: 'yes' }, step: 'x', performanceId: -1 }))
    expect(loadListingDraft(key, newListingDraft, null)).toEqual({ draft: { ...newListingDraft, zone: 'A' }, step: 0, negotiable: false, performanceId: 0, version: null })
    sessionStorage.setItem(key, '{not json')
    expect(loadListingDraft(key, newListingDraft, null)).toBeNull()
    sessionStorage.setItem(key, JSON.stringify({ draft: newListingDraft, step: 1, version: 0 }))
    expect(loadListingDraft(key, newListingDraft, 1)).toBeNull()
  })
})
