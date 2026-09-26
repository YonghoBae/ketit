import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import PushPrompt from './PushPrompt'
import { createPushPreview, pushWorkspace } from './workspace'

beforeEach(() => {
  vi.restoreAllMocks()
  Object.assign(pushWorkspace, createPushPreview())
  window.localStorage.removeItem('ketit.push-prompt-dismissed')
})

// 마운트 조회(currentSubscription)의 결과까지 반영되게 한 턴 흘린다.
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
const card = () => screen.queryByRole('region', { name: '이 기기로 알림 받기' })

it('지원되고 권한을 묻지 않았고 구독이 없으면 권유 카드를 띄운다', async () => {
  render(<PushPrompt token="owner" />)
  expect(await screen.findByRole('region', { name: '이 기기로 알림 받기' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '켜기' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '나중에' })).toBeInTheDocument()
})

it.each([
  ['설치가 필요한 iOS 탭', () => vi.spyOn(pushWorkspace, 'pushSupport').mockReturnValue('NEEDS_INSTALL')],
  ['미지원 브라우저', () => vi.spyOn(pushWorkspace, 'pushSupport').mockReturnValue('UNSUPPORTED')],
  ['이미 허용한 권한', () => vi.spyOn(pushWorkspace, 'pushPermission').mockReturnValue('granted')],
  ['이미 거절한 권한', () => vi.spyOn(pushWorkspace, 'pushPermission').mockReturnValue('denied')],
  ['이미 구독한 기기', () => vi.spyOn(pushWorkspace, 'currentSubscription').mockResolvedValue({ endpoint: 'https://push.example/a' } as PushSubscription)],
])('%s에는 띄우지 않는다', async (_name, arrange) => {
  arrange()
  render(<PushPrompt token="owner" />)
  await settle()
  expect(card()).not.toBeInTheDocument()
})

it('로그인하지 않았으면 띄우지 않는다', async () => {
  const read = vi.spyOn(pushWorkspace, 'currentSubscription')
  render(<PushPrompt token={null} />)
  await settle()
  expect(read).not.toHaveBeenCalled()
  expect(card()).not.toBeInTheDocument()
})

it('나중에를 누르면 닫히고 다시 띄우지 않는다', async () => {
  const first = render(<PushPrompt token="owner" />)
  await userEvent.click(await screen.findByRole('button', { name: '나중에' }))
  expect(card()).not.toBeInTheDocument()
  first.unmount()

  const read = vi.spyOn(pushWorkspace, 'currentSubscription')
  render(<PushPrompt token="owner" />)
  await settle()
  expect(read).not.toHaveBeenCalled()
  expect(card()).not.toBeInTheDocument()
})

it('저장소가 막혀 있어도 카드는 뜨고 닫힌다', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  render(<PushPrompt token="owner" />)
  await userEvent.click(await screen.findByRole('button', { name: '나중에' }))
  expect(card()).not.toBeInTheDocument()
})

it('켜기는 탭 안에서 enablePush를 부르고 결과를 알린 뒤 닫는다', async () => {
  const enable = vi.spyOn(pushWorkspace, 'enablePush')
  render(<PushPrompt token="owner" />)
  await userEvent.click(await screen.findByRole('button', { name: '켜기' }))
  expect(enable).toHaveBeenCalledWith('owner')
  expect(await screen.findByText('이 기기로 알림을 받습니다')).toBeInTheDocument()
  expect(card()).not.toBeInTheDocument()
  expect(window.localStorage.getItem('ketit.push-prompt-dismissed')).toBe('1')
})

it('권한을 거절하면 안내만 하고 다시 권하지 않는다 — 오류가 아니다', async () => {
  vi.spyOn(pushWorkspace, 'enablePush').mockResolvedValue('DENIED')
  render(<PushPrompt token="owner" />)
  await userEvent.click(await screen.findByRole('button', { name: '켜기' }))
  expect(await screen.findByText('브라우저에서 알림을 차단했습니다. 브라우저 설정에서 허용해주세요.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(window.localStorage.getItem('ketit.push-prompt-dismissed')).toBe('1')
})

it('켜기가 실패하면 기억하지 않고 카드를 남긴다', async () => {
  vi.spyOn(pushWorkspace, 'enablePush').mockRejectedValue(new Error('network'))
  render(<PushPrompt token="owner" />)
  await userEvent.click(await screen.findByRole('button', { name: '켜기' }))
  expect(await screen.findByText('지금은 푸시 알림을 보낼 수 없습니다.')).toBeInTheDocument()
  expect(card()).toBeInTheDocument()
  expect(window.localStorage.getItem('ketit.push-prompt-dismissed')).toBeNull()
})
