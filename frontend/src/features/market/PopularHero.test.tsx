import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import PopularHero from './PopularHero'

const items = [
  { id: 1, title: '첫 번째 공연', venueName: '첫 공연장', posterUrl: '/one.jpg' },
  { id: 2, title: '두 번째 공연', venueName: '두 공연장', posterUrl: '/two.jpg' },
  { id: 3, title: '세 번째 공연', venueName: '세 공연장', posterUrl: '/three.jpg' },
]

describe('PopularHero', () => {
  it('포스터 비율에 맞춘 박스로 높이를 맞춘다', () => {
    const { container } = render(<MemoryRouter><PopularHero items={items} description="조회 기준" /></MemoryRouter>)
    expect(screen.getByRole('img', { name: '첫 번째 공연 포스터' })).toHaveClass('object-cover')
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

  it('keeps the poster frame when an image fails', () => {
    render(<MemoryRouter><PopularHero items={items} description="조회 기준" /></MemoryRouter>)
    fireEvent.error(screen.getByRole('img', { name: '첫 번째 공연 포스터' }))
    expect(screen.getByRole('img', { name: '첫 번째 공연 포스터 준비 중' })).toHaveClass('aspect-[3/4]')
  })
})
