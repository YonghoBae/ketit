import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PosterImage from './PosterImage'

describe('PosterImage', () => {
  it('keeps a labelled fallback when the image URL is missing', () => {
    render(<PosterImage src={null} alt="공연 포스터" className="aspect-[2/3]" />)
    expect(screen.getByRole('img', { name: '공연 포스터' })).toBeInTheDocument()
  })

  it('replaces a failed image without removing its layout class', () => {
    render(<PosterImage src="/broken.jpg" alt="공연 포스터" className="aspect-[2/3]" />)
    fireEvent.error(screen.getByRole('img', { name: '공연 포스터' }))
    expect(screen.getByRole('img', { name: '공연 포스터' })).toHaveClass('aspect-[2/3]')
  })

  it('최적화 프록시가 실패하면 원본 포스터로 한 번 복구한다', () => {
    render(<PosterImage src="http://www.kopis.or.kr/upload/poster.jpg" alt="공연 포스터" />)
    const optimized = screen.getByRole('img', { name: '공연 포스터' })
    expect(optimized.getAttribute('src')).toContain('/api/poster-images?')

    fireEvent.error(optimized)

    expect(screen.getByRole('img', { name: '공연 포스터' })).toHaveAttribute(
      'src',
      'https://www.kopis.or.kr/upload/poster.jpg',
    )
  })

  it('alt가 없으면 fallbackLabel이 이름이 된다', () => {
    render(<PosterImage src={null} className="size-10" />)
    expect(screen.getByRole('img', { name: '이미지 준비 중' })).toBeInTheDocument()
  })

  it('대체 화면에 보이는 글자를 두지 않는다 — 40px부터 카드 전체 폭까지 같은 컴포넌트가 붙는다', () => {
    // 11px 고정 글자는 80px 이하 상자에서 `이미지 준 / 비 중`으로 쪼개진다. 상자 크기를
    // 모르는 공통 컴포넌트는 크기를 따라가는 표시만 그릴 수 있다.
    const { container } = render(<PosterImage src={null} alt="공연 포스터" className="w-16" />)
    expect(container.textContent).toBe('')
    expect(container.querySelector('svg')).not.toBeNull()
  })
})
