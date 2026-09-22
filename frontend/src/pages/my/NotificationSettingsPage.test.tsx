import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import {
  createNotificationSettingsPreview,
  createPushPreview,
  notificationSettingsWorkspace,
  pushWorkspace,
} from '../../features/notifications/workspace'
import NotificationSettingsPage from './NotificationSettingsPage'

const auth = vi.hoisted(() => ({ token: 'owner' as string | null, user: { phoneVerified: true } as { phoneVerified: boolean } | null }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => auth }))
beforeEach(() => {
  vi.restoreAllMocks()
  auth.token = 'owner'
  auth.user = { phoneVerified: true }
  Object.assign(pushWorkspace, createPushPreview())
  Object.assign(notificationSettingsWorkspace, createNotificationSettingsPreview())
})

it('푸시 절과 SMS 절을 모두 보여준다', async () => {
  render(<MemoryRouter><NotificationSettingsPage /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: '푸시 알림' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'SMS 알림' })).toBeInTheDocument()
  await waitFor(() => expect(screen.getByLabelText(/문자 메시지로 받기/)).toBeEnabled())
})

/**
 * 인증된 번호가 없으면 켜도 문자가 가지 않는다. 그 사실을 문장으로 알리고 토글을 그대로 두면
 * 아무 일도 일어나지 않는 컨트롤이 남는다 — 자리를 인증하러 가는 줄로 바꾼다.
 */
it('번호 인증 전에는 토글 대신 인증하러 가는 줄을 보여준다', async () => {
  auth.user = { phoneVerified: false }
  render(<MemoryRouter><NotificationSettingsPage /></MemoryRouter>)
  expect(screen.getByRole('link', { name: /문자로 받으려면 번호 인증/ })).toHaveAttribute('href', '/my/profile')
  expect(screen.queryByLabelText(/문자 메시지로 받기/)).not.toBeInTheDocument()
  expect(screen.queryByText(/켜도 문자가 가지 않습니다/)).not.toBeInTheDocument()
})

it('SMS 토글을 바꾸면 그 값으로 PATCH한다', async () => {
  const update = vi.spyOn(notificationSettingsWorkspace, 'updateNotificationSettings')
  render(<MemoryRouter><NotificationSettingsPage /></MemoryRouter>)
  const sms = screen.getByLabelText(/문자 메시지로 받기/)
  await waitFor(() => expect(sms).toBeEnabled())
  expect(sms).not.toBeChecked()
  await userEvent.click(sms)
  await waitFor(() => expect(update).toHaveBeenCalledWith('owner', { sms: true }))
  await waitFor(() => expect(sms).toBeChecked())
})

it('설정 조회가 실패해도 푸시 절은 그대로 동작한다', async () => {
  vi.spyOn(notificationSettingsWorkspace, 'notificationSettings').mockRejectedValue(new Error('500'))
  const enable = vi.spyOn(pushWorkspace, 'enablePush')
  render(<MemoryRouter><NotificationSettingsPage /></MemoryRouter>)
  expect(await screen.findByRole('alert')).toHaveTextContent('문자 알림 설정을 불러오지 못했습니다.')
  const push = screen.getByLabelText(/이 기기에서 푸시 알림 받기/)
  await userEvent.click(push)
  await waitFor(() => expect(push).toBeChecked())
  expect(enable).toHaveBeenCalledWith('owner')
})
