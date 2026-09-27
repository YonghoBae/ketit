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
  it('등록 시도의 본문·멱등키를 초안과 함께 되살리고, 모양이 어긋나면 버린다', () => {
    const submission = { fingerprint: '[1]', payload: { performanceId: 101, price: 90000 }, key: 'k-1' }
    saveListingDraft(key, { draft: newListingDraft, step: 3, negotiable: false, performanceId: 101, version: null, submission })
    expect(loadListingDraft(key, newListingDraft, null)?.submission).toEqual(submission)
    for (const broken of [{ ...submission, key: '' }, { ...submission, payload: [1] }, { fingerprint: 1, payload: {}, key: 'k' }, 'k-1']) {
      sessionStorage.setItem(key, JSON.stringify({ draft: newListingDraft, step: 3, version: null, submission: broken }))
      const loaded = loadListingDraft(key, newListingDraft, null)
      expect(loaded).not.toBeNull()
      expect(loaded).not.toHaveProperty('submission')
    }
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
