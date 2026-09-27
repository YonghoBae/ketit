import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import PushToggle from './PushToggle'
import { createPushPreview, pushWorkspace } from './workspace'

beforeEach(() => { vi.restoreAllMocks(); Object.assign(pushWorkspace, createPushPreview()) })

const view = () => render(<PushToggle token="owner" />)
const toggle = () => screen.queryByRole('checkbox')

it('미지원 브라우저에는 토글 없이 안내만 보인다', () => {
  vi.spyOn(pushWorkspace, 'pushSupport').mockReturnValue('UNSUPPORTED')
  view()
  expect(screen.getByText('이 브라우저는 푸시 알림을 지원하지 않습니다. 웹 알림함에서 확인해주세요.')).toBeInTheDocument()
  expect(toggle()).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('iOS 사파리 탭에는 홈 화면 추가 안내가 보이고 토글이 없다', () => {
  vi.spyOn(pushWorkspace, 'pushSupport').mockReturnValue('NEEDS_INSTALL')
  view()
  expect(screen.getByText('홈 화면에 추가한 뒤 그 아이콘으로 열면 푸시 알림을 받을 수 있습니다.')).toBeInTheDocument()
  expect(toggle()).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('이 기기에 구독이 있으면 켜짐으로 그린다 — 서버에 묻지 않는다', async () => {
  vi.spyOn(pushWorkspace, 'currentSubscription').mockResolvedValue({ endpoint: 'https://push.example/a' } as PushSubscription)
  view()
  await waitFor(() => expect(toggle()).toBeChecked())
})

it('켜면 enablePush를 부르고 성공하면 켜짐이 된다', async () => {
  const enable = vi.spyOn(pushWorkspace, 'enablePush')
  view()
  await waitFor(() => expect(toggle()).not.toBeChecked())
  await userEvent.click(toggle()!)
  await waitFor(() => expect(toggle()).toBeChecked())
  expect(enable).toHaveBeenCalledWith('owner')
  expect(screen.getByText('이 기기로 알림을 받습니다')).toBeInTheDocument()
})

it('구독 처리가 끝나기 전에도 클릭 즉시 켜짐으로 표시한다', async () => {
  let finish!: (value: 'ENABLED') => void
  vi.spyOn(pushWorkspace, 'enablePush').mockReturnValue(new Promise(resolve => { finish = resolve }))
  view()
  await waitFor(() => expect(toggle()).not.toBeChecked())

  await userEvent.click(toggle()!)

  expect(toggle()).toBeChecked()
  expect(toggle()).toBeDisabled()
  finish('ENABLED')
  await waitFor(() => expect(toggle()).toBeEnabled())
})

it('권한을 거절해도 오류가 아니다 — 안내만 하고 role="alert"를 쓰지 않는다', async () => {
  vi.spyOn(pushWorkspace, 'enablePush').mockResolvedValue('DENIED')
  view()
  await userEvent.click(toggle()!)
  expect(await screen.findByText('브라우저에서 알림을 차단했습니다. 브라우저 설정에서 허용해주세요.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(toggle()).not.toBeChecked()
})

it('서버에 VAPID 키가 없으면 조용히 꺼진 상태로 둔다', async () => {
  vi.spyOn(pushWorkspace, 'enablePush').mockResolvedValue('UNCONFIGURED')
  view()
  await userEvent.click(toggle()!)
  expect(await screen.findByText('지금은 푸시 알림을 보낼 수 없습니다.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(toggle()).not.toBeChecked()
})

it('끄면 disablePush를 부른다', async () => {
  vi.spyOn(pushWorkspace, 'currentSubscription').mockResolvedValue({ endpoint: 'https://push.example/a' } as PushSubscription)
  const disable = vi.spyOn(pushWorkspace, 'disablePush')
  view()
  await waitFor(() => expect(toggle()).toBeChecked())
  await userEvent.click(toggle()!)
  await waitFor(() => expect(toggle()).not.toBeChecked())
  expect(disable).toHaveBeenCalledWith('owner')
})

it('enablePush가 터져도 오류가 아니다 — 꺼진 채 안내만 한다', async () => {
  vi.spyOn(pushWorkspace, 'enablePush').mockRejectedValue(new Error('network'))
  view()
  await userEvent.click(toggle()!)
  expect(await screen.findByText('지금은 푸시 알림을 보낼 수 없습니다.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(toggle()).not.toBeChecked()
})

it('끄기가 실패하면 브라우저를 다시 읽어 켜짐을 유지한다 — 구독이 남아 있는데 꺼짐이라 쓰지 않는다', async () => {
  vi.spyOn(pushWorkspace, 'currentSubscription').mockResolvedValue({ endpoint: 'https://push.example/a' } as PushSubscription)
  vi.spyOn(pushWorkspace, 'disablePush').mockRejectedValue(new Error('unsubscribe failed'))
  view()
  await waitFor(() => expect(toggle()).toBeChecked())
  await userEvent.click(toggle()!)
  await waitFor(() => expect(toggle()).toBeEnabled())
  expect(toggle()).toBeChecked()
})

it('토큰이 없으면 토글이 잠기고 아무것도 호출하지 않는다', async () => {
  const enable = vi.spyOn(pushWorkspace, 'enablePush')
  render(<PushToggle token={null} />)
  expect(toggle()).toBeDisabled()
  await userEvent.click(toggle()!)
  expect(enable).not.toHaveBeenCalled()
})
