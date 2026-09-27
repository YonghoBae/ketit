import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { PerformanceSummary } from '../../api'
import { DutchPreview, FloorStepper, NumberCells, ShowCard } from './sellControls'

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

function Floor({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return <FloorStepper value={value} onChange={setValue} />
}

describe('FloorStepper', () => {
  /* 예전 `type="number"` 칸은 삼성 키보드에서 한글 자음이 들어갔고 `-`를 칠 수 없었다. */
  it('비어 있으면 +는 1층, −는 지하 1층에서 시작한다', () => {
    const { unmount } = render(<Floor />)
    fireEvent.click(screen.getByRole('button', { name: '층 올리기' }))
    expect(screen.getByLabelText('층')).toHaveValue('1')
    unmount()
    render(<Floor />)
    fireEvent.click(screen.getByRole('button', { name: '층 내리기' }))
    expect(screen.getByLabelText('층')).toHaveValue('-1')
  })
  it('-10~99를 넘지 않는다(LIST-REG-008)', () => {
    const { unmount } = render(<Floor initial="-10" />)
    expect(screen.getByRole('button', { name: '층 내리기' })).toBeDisabled()
    unmount()
    render(<Floor initial="99" />)
    expect(screen.getByRole('button', { name: '층 올리기' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '층 내리기' }))
    expect(screen.getByLabelText('층')).toHaveValue('98')
  })
  it('가운데 칸은 숫자와 맨 앞 - 만 받는다', () => {
    render(<Floor />)
    const input = screen.getByLabelText('층')
    fireEvent.change(input, { target: { value: '1ㄱ' } })
    expect(input).toHaveValue('1')
    fireEvent.change(input, { target: { value: '-3' } })
    expect(input).toHaveValue('-3')
    fireEvent.change(input, { target: { value: '3-' } })
    expect(input).toHaveValue('3')
  })
})

describe('NumberCells', () => {
  /* jsdom은 폭을 재지 않으므로 클래스로 지킨다. 1매는 위의 층·열 칸과 같은 전체 폭, 2매부터 같은 폭 2열. */
  it('1매면 전체 폭 한 칸, 2매부터 같은 폭 칸 그리드다', () => {
    const { rerender } = render(<NumberCells label="좌석 번호" value="" count={1} onChange={() => {}} />)
    const grid = () => screen.getByLabelText('좌석 번호 1').parentElement!
    expect(grid().className).toContain('grid-cols-1')
    expect(screen.getByLabelText('좌석 번호 1').className).toContain('min-h-12')
    rerender(<NumberCells label="좌석 번호" value="" count={3} onChange={() => {}} />)
    expect(grid().className).toContain('grid-cols-2')
    expect(screen.getAllByLabelText(/좌석 번호 \d/)).toHaveLength(3)
  })
  it('오류면 틀린 칸만 표시한다', () => {
    render(<NumberCells label="좌석 번호" value="5, " count={2} invalid onChange={() => {}} />)
    expect(screen.getByLabelText('좌석 번호 1')).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText('좌석 번호 2')).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('DutchPreview', () => {
  const at = Date.parse('2026-09-20T10:00:00+09:00')
  it('언제 얼마까지 내려가는지를 굵은 한 줄로, 그 아래 단계를 요약한다', () => {
    render(<DutchPreview startPrice="300000" floorPrice="200000" stepAmount="3000" stepIntervalSec="3600" now={at} />)
    const headline = screen.getByText('약 34시간(1.4일) 뒤 최저가 200,000원까지 내려가요')
    expect(headline).toHaveClass('font-extrabold')
    expect(screen.getByRole('status')).toHaveTextContent('1시간마다 3,000원씩 · 34번 내려요')
  })
  it('공연 시작 전에 최저가에 못 닿으면 그 사실과 시작 때 가격을 말한다', () => {
    render(<DutchPreview startPrice="120000" floorPrice="100000" stepAmount="6000" stepIntervalSec="3600" session="2026-09-20T13:25" now={at} />)
    expect(screen.getByRole('status')).toHaveTextContent('공연 시작 전에는 최저가에 닿지 않아요. 시작할 때 약 102,000원이에요.')
  })
  it('이틀을 넘으면 날로만, 하루 간격은 `하루마다`로 적는다', () => {
    render(<DutchPreview startPrice="120000" floorPrice="60000" stepAmount="1000" stepIntervalSec="86400" now={at} />)
    expect(screen.getByRole('status')).toHaveTextContent('약 60일 뒤 최저가 60,000원까지 내려가요')
    expect(screen.getByRole('status')).toHaveTextContent('하루마다 1,000원씩 · 60번 내려요')
  })
  it('시연용 1초 간격은 초로 적는다', () => {
    render(<DutchPreview startPrice="100000" floorPrice="90000" stepAmount="1000" stepIntervalSec="1" now={at} />)
    expect(screen.getByRole('status')).toHaveTextContent('약 10초 뒤 최저가 90,000원까지 내려가요')
    expect(screen.getByRole('status')).toHaveTextContent('1초마다 1,000원씩 · 10번 내려요')
  })
  it('시작가와 최저가가 같으면 내려가지 않는다고 말한다', () => {
    render(<DutchPreview startPrice="100000" floorPrice="100000" stepAmount="1000" stepIntervalSec="600" now={at} />)
    expect(screen.getByRole('status')).toHaveTextContent('시작가와 최저가가 같아 가격이 내려가지 않아요.')
  })
})
