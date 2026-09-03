import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'
import { parseCondition } from '../features/chat/parseCondition'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('parseCondition', () => {
  it('reads 만 원 and plain 원 amounts', () => {
    expect(parseCondition('지킬앤하이드 15만 원 이하')).toEqual({
      title: '지킬앤하이드',
      maxPrice: 150000,
    })
    expect(parseCondition('DAY6 콘서트 130,000원')).toEqual({
      title: 'DAY6 콘서트',
      maxPrice: 130000,
    })
  })
})

describe('AgentChatPage — /agents/new/chat', () => {
  it('opens with the intro and the three suggestions', () => {
    renderAt('/agents/new/chat')
    expect(screen.getByText(/KETIT 티켓 맞춤 예약구매 서비스입니다/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '지킬앤하이드 15만 원 이하' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '데스노트 17만 원 이하' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'DAY6 콘서트 13만 원 이하' })).toBeInTheDocument()
  })

  it('turns a suggestion into a condition summary and registers it', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new/chat')
    await user.click(screen.getByRole('button', { name: '데스노트 17만 원 이하' }))

    expect(screen.getByText('이 조건으로 예약구매를 등록할까요?')).toBeInTheDocument()
    expect(screen.getByText('데스노트')).toBeInTheDocument()
    expect(screen.getByText('170,000원 이하')).toBeInTheDocument()
    expect(screen.getByText('알림 전용 (NOTIFY_ONLY)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '이 조건으로 예약구매 등록하기' }))
    expect(screen.getByText('진행 중인 예약구매 (3건)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '데스노트' })).toBeInTheDocument()
  })

  it('keeps the existing validation messages', async () => {
    const user = userEvent.setup()
    renderAt('/agents/new/chat')
    await user.type(screen.getByLabelText('조건 입력'), '15만 원 이하')
    await user.click(screen.getByRole('button', { name: '전송' }))
    expect(screen.getByRole('alert')).toHaveTextContent('공연명을 입력해주세요.')

    await user.type(screen.getByLabelText('조건 입력'), '데스노트 보고 싶어')
    await user.click(screen.getByRole('button', { name: '전송' }))
    expect(screen.getByRole('alert')).toHaveTextContent('상한가를 1원 이상으로 입력해주세요.')
    expect(screen.queryByText('이 조건으로 예약구매를 등록할까요?')).not.toBeInTheDocument()
  })
})

describe('AgentChatPage — /agents/:agentId/chat', () => {
  it('replays the condition transcript and links on to the review form', () => {
    renderAt('/agents/agent-1/chat')
    expect(
      screen.getByText('어떤 공연 티켓을 찾으세요? 공연명과 회차, 좌석 조건을 편하게 말해주세요.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/조건을 정리했어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '양도 5회 이상' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '정리된 조건 확인하기' })).toHaveAttribute(
      'href',
      '/agents/new',
    )
  })

  it('appends my message locally without inventing a reply', async () => {
    const user = userEvent.setup()
    renderAt('/agents/agent-1/chat')
    const bubbles = () => document.querySelectorAll('[data-from]')
    const peerBefore = document.querySelectorAll('[data-from="peer"]').length
    const before = bubbles().length
    await user.type(screen.getByLabelText('조건 입력'), '주말 회차만 볼래')
    await user.click(screen.getByRole('button', { name: '전송' }))
    expect(bubbles()).toHaveLength(before + 1)
    // 상대 응답은 만들어지지 않는다.
    expect(document.querySelectorAll('[data-from="peer"]')).toHaveLength(peerBefore)
  })
})
