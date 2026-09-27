import { beforeEach, describe, expect, it } from 'vitest'
import type { Turn } from './chat'
import { chatStorageKey, loadChat, MAX_STORED_CHARS, MAX_STORED_TURNS, saveChat } from './chatStorage'

const key = chatStorageKey(1)
const bot = (message: string, extra = ''): Turn => ({ role: 'bot', total: 0, items: [], chips: [], refinements: [], message: message + extra, fallback: false })
const user = (text: string): Turn => ({ role: 'user', text })

beforeEach(() => sessionStorage.clear())

describe('chatStorage', () => {
  it('회원마다 다른 키에 대화·조건·마지막 질문을 저장하고 되살린다', () => {
    expect(key).toBe('ketit:search-chat:1')
    saveChat(key, { turns: [user('아이유'), bot('없어요')], filters: { keyword: '아이유' }, lastAsked: '아이유', entryKey: 'k1' })
    expect(loadChat(key)).toEqual({ turns: [user('아이유'), bot('없어요')], filters: { keyword: '아이유' }, lastAsked: '아이유', entryKey: 'k1' })
    expect(loadChat(chatStorageKey(2))).toBeNull()
  })

  // 요청 중에 떠났거나 실패한 말이다. 되살리면 대답 없는 말풍선만 남는다.
  it('끝에 답이 없는 사용자 턴은 떼고 되살린다', () => {
    sessionStorage.setItem(key, JSON.stringify({ turns: [user('a'), bot('b'), user('c')], filters: {}, lastAsked: 'a', entryKey: null }))
    expect(loadChat(key)?.turns).toEqual([user('a'), bot('b')])
  })

  it('모양이 어긋난 저장본은 통째로 버린다', () => {
    sessionStorage.setItem(key, JSON.stringify({ turns: [{ role: 'bot', message: 1 }], filters: {} }))
    expect(loadChat(key)).toBeNull()
    sessionStorage.setItem(key, '{not json')
    expect(loadChat(key)).toBeNull()
  })

  it(`턴은 최근 ${MAX_STORED_TURNS}개까지, 사용자 말과 답이 갈라지지 않게 남긴다`, () => {
    const turns = Array.from({ length: 40 }, (_, index) => [user(`q${index}`), bot(`a${index}`)]).flat()
    saveChat(key, { turns, filters: {}, lastAsked: null, entryKey: null })
    const kept = loadChat(key)!.turns
    expect(kept).toHaveLength(MAX_STORED_TURNS)
    expect(kept[0]).toEqual(user('q25'))
    expect(kept.at(-1)).toEqual(bot('a39'))
  })

  it('크기 상한을 넘으면 오래된 문답부터 버린다', () => {
    const big = 'x'.repeat(Math.floor(MAX_STORED_CHARS / 3))
    const turns = [user('q0'), bot('a0', big), user('q1'), bot('a1', big), user('q2'), bot('a2', big)]
    saveChat(key, { turns, filters: {}, lastAsked: null, entryKey: null })
    const kept = loadChat(key)!.turns
    expect(kept[0]).toEqual(user('q1'))
    expect(kept).toHaveLength(4)
    expect(sessionStorage.getItem(key)!.length).toBeLessThanOrEqual(MAX_STORED_CHARS)
  })

  it('답 하나가 상한보다 크면 저장하지 않는다', () => {
    saveChat(key, { turns: [user('a'), bot('b')], filters: {}, lastAsked: null, entryKey: null })
    saveChat(key, { turns: [user('q'), bot('a', 'x'.repeat(MAX_STORED_CHARS))], filters: {}, lastAsked: null, entryKey: null })
    expect(sessionStorage.getItem(key)).toBeNull()
  })
})
