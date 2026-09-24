import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PerformanceSummary } from '../../api'
import { ShowCard } from './sellControls'

const show: PerformanceSummary = {
  id: 1,
  title: '서초문화재단 X 르 보야즈 보칼레 앙상블 공동기획, 르 보야즈 보칼레 앙상블과 함께하는 바로크 음악 여행 시리즈 12: 영화를 물들인 바로크 음악',
  genre: '서양음악(클래식)',
  venueName: '반포심산아트홀',
  posterUrl: null,
  startsOn: '2026-10-16',
  endsOn: '2026-10-16',
}

describe('ShowCard', () => {
  /* jsdom은 폭을 재지 않으므로 클래스로 지킨다. `min-w-0`이 빠지면 그리드·플렉스 항목의 기본
     `min-width: auto`가 내용의 min-content를 트랙 너비로 써서 판매 등록 시트가 가로로 잘린다.
     제목은 줄바꿈으로 전부 보인다 — 끝의 `[부산]` 같은 지역 꼬리가 재공연을 가른다. */
  it('stays shrinkable so a long KOPIS title cannot widen its container', () => {
    render(<ShowCard show={show} />)
    const card = screen.getByText(show.title).closest('div')
    expect(card?.className).toContain('min-w-0')
    expect(screen.getByText(show.title).className).not.toMatch(/truncate|line-clamp/)
  })
})
