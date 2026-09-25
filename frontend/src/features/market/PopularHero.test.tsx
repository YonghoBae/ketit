import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import PopularHero from './PopularHero'

const items = [
  { id: 1, title: '첫 번째 공연', venueName: '첫 공연장', posterUrl: '/one.jpg' },
  { id: 2, title: '두 번째 공연', venueName: '두 공연장', posterUrl: '/two.jpg' },
  { id: 3, title: '세 번째 공연', venueName: '세 공연장', posterUrl: '/three.jpg' },
]

describe('PopularHero', () => {
  it('moreTo를 주면 머리글에 전체보기가 서고, 안 주면 서지 않는다', () => {
    // 홈 네 구획의 `전체보기`는 앱에서 한 가지 뜻(화면 이동)이고 한 가지 모양이어야 한다.
    // 임박 공연 배너는 목적지(`/lastcall`)가 있는데도 링크가 없어, 헤더 달력 아이콘을 아는
    // 사람만 갈 수 있었다.
    const { unmount } = render(<MemoryRouter><PopularHero items={items} heading="임박 공연" moreTo="/lastcall" /></MemoryRouter>)
    expect(screen.getByRole('link', { name: '전체보기' })).toHaveAttribute('href', '/lastcall')
    unmount()

    render(<MemoryRouter><PopularHero items={items} heading="임박 공연" /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: '전체보기' })).not.toBeInTheDocument()
  })

  it('포스터 비율에 맞춘 박스로 높이를 맞춘다', () => {
    const { container } = render(<MemoryRouter><PopularHero items={items} description="조회 기준" /></MemoryRouter>)
    const selectedPoster = screen.getByRole('img', { name: '첫 번째 공연 포스터' })
    expect(selectedPoster).toHaveClass('object-cover')
    expect(selectedPoster).toHaveAttribute('loading', 'eager')
    expect(selectedPoster).toHaveAttribute('decoding', 'async')
    expect(selectedPoster).toHaveAttribute('fetchpriority', 'high')
    // 첫 요청은 중앙 한 장뿐이고, 완료된 뒤에만 양옆을 연다.
    expect(container.querySelectorAll('img')).toHaveLength(1)
    fireEvent.load(selectedPoster)
    // PC에 보이는 현재 카드와 좌우 두 장씩 모두 이미지로 만든다.
    expect(container.querySelectorAll('img')).toHaveLength(5)
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(container.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(6)
    expect(screen.getByRole('link', { name: '1번째 첫 번째 공연 상세 보기' })).toHaveClass('border-brand-green-line')
  })

  it('터치 가로 넘김을 막는 touch-action을 트랙에 걸지 않는다', () => {
    // 터치에서 배너를 넘기는 것은 컨테이너의 네이티브 가로 스크롤뿐이다(드래그 핸들러는
    // 마우스 전용). 트랙에 `touch-pan-y`가 다시 붙으면 휴대폰에서 손가락으로 넘어가지
    // 않으므로 이 단언이 깨진다.
    const { container } = render(<MemoryRouter><PopularHero items={items} description="조회 기준" /></MemoryRouter>)
    const track = container.querySelector('ol')
    expect(track).not.toBeNull()
    expect(track!.className).not.toMatch(/touch-pan-y|touch-none/)
    expect(track!.parentElement).toHaveClass('overflow-x-auto')
  })

  it('가운데가 아닌 포스터는 상세로 이동하지 않고 가운데로 선택한다', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><PopularHero items={items} description="조회 기준" /></MemoryRouter>)

    const second = screen.getByRole('link', { name: '2번째 두 번째 공연 상세 보기' })
    expect(second).not.toHaveClass('border-brand-green-line')

    await user.click(second)

    expect(second).toHaveClass('border-brand-green-line')
    expect(screen.getByRole('button', { name: '2번째 인기 공연 보기' })).toHaveAttribute('aria-current', 'true')
  })

  it('keeps the poster frame when an image fails', () => {
    render(<MemoryRouter><PopularHero items={items} description="조회 기준" /></MemoryRouter>)
    fireEvent.error(screen.getByRole('img', { name: '첫 번째 공연 포스터' }))
    expect(screen.getByRole('img', { name: '첫 번째 공연 포스터 준비 중' })).toHaveClass('aspect-[3/4]')
  })

  it('전체보기와 배너 점은 44px 높이·충분한 폭의 탭 영역을 갖는다', () => {
    // 점은 8px인데 버튼 폭이 16px뿐이라 옆 점을 누르기 쉬웠다. 보이는 점 크기는 그대로다.
    render(<MemoryRouter><PopularHero items={items} heading="임박 공연" moreTo="/lastcall" /></MemoryRouter>)
    expect(screen.getByRole('link', { name: '전체보기' })).toHaveClass('inline-flex', 'min-h-11')
    const dot = screen.getByRole('button', { name: /2번째 .* 보기/ })
    expect(dot).toHaveClass('min-h-11', 'px-2')
  })
})
