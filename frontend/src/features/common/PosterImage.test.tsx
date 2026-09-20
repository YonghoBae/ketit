import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PosterImage from './PosterImage'

describe('PosterImage', () => {
  it('keeps a labelled fallback when the image URL is missing', () => {
    render(<PosterImage src={null} alt="공연 포스터" className="aspect-[2/3]" />)
    expect(screen.getByRole('img', { name: '공연 포스터' })).toHaveTextContent('이미지 준비 중')
  })

  it('replaces a failed image without removing its layout class', () => {
    render(<PosterImage src="/broken.jpg" alt="공연 포스터" className="aspect-[2/3]" />)
    fireEvent.error(screen.getByRole('img', { name: '공연 포스터' }))
    expect(screen.getByRole('img', { name: '공연 포스터' })).toHaveClass('aspect-[2/3]')
    expect(screen.getByText('이미지 준비 중')).toBeInTheDocument()
  })
})
