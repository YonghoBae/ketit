import { fireEvent, render } from '@testing-library/react'
import { expect, it } from 'vitest'
import Avatar from './Avatar'

it('사진이 있으면 이미지를 그린다', () => {
  const { container } = render(<Avatar nickname="제이엠" imageUrl="/api/user-images/abc" />)

  const image = container.querySelector('img')
  expect(image).toHaveAttribute('src', '/api/user-images/abc')
})

it('사진이 없으면 닉네임 첫 글자를 그린다', () => {
  const { container } = render(<Avatar nickname="제이엠" imageUrl={null} />)

  expect(container.textContent).toBe('제')
})

it('장식이므로 닉네임을 두 번 읽히지 않게 한다', () => {
  const { container } = render(<Avatar nickname="제이엠" imageUrl="/api/user-images/abc" />)

  expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
})

it('이모지처럼 서로게이트 쌍인 첫 글자를 쪼개지 않는다', () => {
  const { container } = render(<Avatar nickname="🎫티켓" imageUrl={null} />)

  expect(container.textContent).toBe('🎫')
})

it('사진을 불러오지 못하면 깨진 이미지 대신 이니셜로 물러난다', () => {
  const { container } = render(<Avatar nickname="제이엠" imageUrl="/api/user-images/gone" />)

  fireEvent.error(container.querySelector('img')!)

  expect(container.querySelector('img')).toBeNull()
  expect(container.textContent).toBe('제')
})

it('실패한 뒤 새 사진 주소가 오면 다시 그린다', () => {
  const { container, rerender } = render(<Avatar nickname="제이엠" imageUrl="/api/user-images/gone" />)
  fireEvent.error(container.querySelector('img')!)

  rerender(<Avatar nickname="제이엠" imageUrl="/api/user-images/new" />)

  expect(container.querySelector('img')).toHaveAttribute('src', '/api/user-images/new')
})
