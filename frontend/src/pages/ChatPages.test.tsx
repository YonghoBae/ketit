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

describe('ChatListPage', () => {
  it('lists every thread with its preview, time and unread count', () => {
    renderAt('/chat')
    expect(screen.getByText('제이엠 · 지킬앤하이드')).toBeInTheDocument()
    expect(screen.getByText('데이식스팬 · DAY6 콘서트')).toBeInTheDocument()
    expect(screen.getByText('골든아워 · IU 콘서트')).toBeInTheDocument()
    expect(screen.getByText('네, 공연 당일 12시 전에 양도 링크 보내드릴게요.')).toBeInTheDocument()
    expect(screen.getByText('5분 전')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /제이엠 · 지킬앤하이드/ })).toHaveAttribute(
      'href',
      '/chat/thread-jekyll',
    )
  })
})

describe('ChatRoomPage', () => {
  it('shows the pinned listing, the transcript and the accepted-offer cards', () => {
    renderAt('/chat/thread-jekyll')
    expect(screen.getByRole('heading', { name: '뮤지컬 지킬앤하이드' })).toBeInTheDocument()
    expect(screen.getByText('8/25(월) 19:30 · 판매가 148,000원')).toBeInTheDocument()
    expect(screen.getByText('제이엠 ★ 4.8')).toBeInTheDocument()
    expect(
      screen.getByText('안녕하세요! 공연이 내일인데 양도 가능한 시간이 어떻게 되나요?'),
    ).toBeInTheDocument()
    expect(screen.getByText('140,000원 / 매')).toBeInTheDocument()
    expect(screen.getByText(/정가\(160,000원\) 대비 12.5% 할인 제안/)).toBeInTheDocument()
    expect(screen.getByText('제안 번호: OF-84920')).toBeInTheDocument()
    expect(screen.getByText('🎉 가격제안이 수락되었습니다!')).toBeInTheDocument()
    // 원본의 초록 풀블리드 예약 배너는 `display:none`이라 화면에 없다 — 우리도 만들지 않는다.
    expect(screen.queryByText(/단독 예약 중/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '안전결제 구매' })).toHaveAttribute(
      'href',
      '/checkout/jekyll',
    )
  })

  it('falls back when the thread does not exist', () => {
    renderAt('/chat/thread-nope')
    expect(screen.getByRole('heading', { level: 1, name: '채팅방' })).toBeInTheDocument()
    expect(screen.getByText('이 대화를 찾을 수 없어요.')).toBeInTheDocument()
  })

  it('appends exactly one message when I send one', async () => {
    const user = userEvent.setup()
    renderAt('/chat/thread-jekyll')
    await user.type(screen.getByLabelText('메시지'), '양도 링크 기다릴게요')
    await user.click(screen.getByRole('button', { name: '전송' }))
    expect(screen.getAllByText('양도 링크 기다릴게요')).toHaveLength(1)
    expect(screen.getByLabelText('메시지')).toHaveValue('')
  })

  it('creates a PENDING offer and lets it be accepted exactly once', async () => {
    const user = userEvent.setup()
    renderAt('/chat/thread-day6')
    await user.click(screen.getByRole('button', { name: '가격제안' }))
    await user.type(screen.getByLabelText('제안가 (1매당)'), '115000')
    await user.click(screen.getByRole('button', { name: '제안 보내기' }))

    expect(screen.getByText('115,000원 / 매')).toBeInTheDocument()
    // 원본에 상태 pill이 없으므로 PENDING 여부는 수락 버튼의 유무로만 읽는다.
    expect(screen.queryByText('🎉 가격제안이 수락되었습니다!')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '판매자 수락 응답 반영' }))
    // 수락은 PENDING에서만 — 카드가 사라져 두 번 수락할 수 없다.
    expect(screen.queryByRole('button', { name: '판매자 수락 응답 반영' })).not.toBeInTheDocument()
    expect(screen.getAllByText('🎉 가격제안이 수락되었습니다!')).toHaveLength(1)
    // 예약 사실은 수락 응답 카드가 진다 — 별도 배너를 만들지 않는다.
    expect(screen.getByText(/10분간 매물이 예약되었습니다/)).toBeInTheDocument()
  })

  it('refuses an offer above the list price without creating one', async () => {
    const user = userEvent.setup()
    renderAt('/chat/thread-day6')
    await user.click(screen.getByRole('button', { name: '가격제안' }))
    await user.type(screen.getByLabelText('제안가 (1매당)'), '140000')
    await user.click(screen.getByRole('button', { name: '제안 보내기' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      '정가(132,000원)를 넘는 금액은 제안할 수 없어요.',
    )
    expect(screen.queryByText('140,000원 / 매')).not.toBeInTheDocument()
    expect(screen.queryByText('수락 대기 중')).not.toBeInTheDocument()
  })

  // 결함 8 — 거절될 금액에서는 보내기 버튼이 눌리는 것처럼 보이면 안 된다.
  it('disables 제안 보내기 while the amount is over 정가, with the reason visible', async () => {
    const user = userEvent.setup()
    renderAt('/chat/thread-day6')
    await user.click(screen.getByRole('button', { name: '가격제안' }))
    const send = screen.getByRole('button', { name: '제안 보내기' })
    expect(send).toBeEnabled()

    await user.type(screen.getByLabelText('제안가 (1매당)'), '140000')
    expect(send).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(
      '정가(132,000원)를 넘는 금액은 제안할 수 없어요.',
    )

    await user.clear(screen.getByLabelText('제안가 (1매당)'))
    await user.type(screen.getByLabelText('제안가 (1매당)'), '120000')
    expect(send).toBeEnabled()
  })

  it('refuses a non-positive offer', async () => {
    const user = userEvent.setup()
    renderAt('/chat/thread-day6')
    await user.click(screen.getByRole('button', { name: '가격제안' }))
    await user.type(screen.getByLabelText('제안가 (1매당)'), '0')
    await user.click(screen.getByRole('button', { name: '제안 보내기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('제안가를 1원 이상의 정수로 입력해주세요.')
  })
})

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
    expect(screen.getByText(/GETIT 티켓 맞춤 예약구매 서비스입니다/)).toBeInTheDocument()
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
    expect(screen.getByText('알림 전용')).toBeInTheDocument()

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
  it('replays the condition transcript without the invisible original CTA', () => {
    renderAt('/agents/agent-1/chat')
    expect(
      screen.getByText('어떤 공연 티켓을 찾으세요? 공연명과 회차, 좌석 조건을 편하게 말해주세요.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/조건을 정리했어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '양도 5회 이상' })).toBeInTheDocument()
    // 원본의 `.chat-continue`는 불투명 컴포저 바 아래 가려 화면에 나타나지 않는다.
    expect(
      screen.queryByRole('link', { name: '정리된 조건 확인하기' }),
    ).not.toBeInTheDocument()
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

// 결함 9 — 두 대화 입력창은 무엇을 쓰면 되는지 원본처럼 알려준다.
describe('agent chat composers', () => {
  it('keeps the placeholder on /agents/new/chat', () => {
    renderAt('/agents/new/chat')
    expect(screen.getByLabelText('조건 입력')).toHaveAttribute(
      'placeholder',
      '원하는 공연과 회차, 상한가를 입력해보세요',
    )
  })

  it('keeps the placeholder on /agents/:agentId/chat', () => {
    renderAt('/agents/agent-1/chat')
    expect(screen.getByLabelText('조건 입력')).toHaveAttribute(
      'placeholder',
      '추가 조건을 입력해보세요',
    )
  })
})
