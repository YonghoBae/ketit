import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

// Avatar가 이미지 주소를 절대화할 때 쓰는 API_BASE_URL을 목으로 채운다. 테스트 모드에서는
// 실제 client.ts가 항상 빈 문자열을 주기 때문에(client.ts 주석 참고), 비어 있지 않은 경우를
// 확인하려면 이렇게 모듈 자체를 목해야 한다.
vi.mock('../../api/client', () => ({ API_BASE_URL: 'http://localhost:8080' }))

describe('Avatar — API base 절대화', () => {
  it('VITE_API_BASE_URL이 채워진 로컬 실제 API 구성에서는 그 origin을 붙인다', async () => {
    const { default: Avatar } = await import('./Avatar')
    const { container } = render(<Avatar nickname="제이엠" imageUrl="/api/user-images/abc" />)

    const image = container.querySelector('img')
    expect(image).toHaveAttribute('src', 'http://localhost:8080/api/user-images/abc')
  })
})
