import { act, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { appPathFromMessage, closeDeviceNotifications, useServiceWorkerNavigation } from './deviceNotifications'

// jsdom에는 navigator.serviceWorker가 없다. 메시지 이벤트를 흘릴 수 있는 EventTarget으로 채운다.
function installServiceWorker(extra: Record<string, unknown> = {}) {
  const container = Object.assign(new EventTarget(), { startMessages: vi.fn(), ...extra })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container })
  return container
}

afterEach(() => {
  delete (navigator as { serviceWorker?: unknown }).serviceWorker
})

function Where() {
  useServiceWorkerNavigation()
  const location = useLocation()
  return <p data-testid="where">{location.pathname}</p>
}

function app(start = '/sell') {
  return render(
    <MemoryRouter initialEntries={[start]}>
      <Routes><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>,
  )
}

it('서비스워커가 보낸 경로로 문서를 새로 불러오지 않고 라우터로 이동한다', () => {
  const container = installServiceWorker()
  app('/sell')
  expect(container.startMessages).toHaveBeenCalled()

  act(() => { container.dispatchEvent(new MessageEvent('message', { data: { type: 'navigate', path: '/chat/7782' } })) })

  expect(screen.getByTestId('where')).toHaveTextContent('/chat/7782')
})

it('다른 종류의 메시지와 앱 밖 주소는 무시한다', () => {
  const container = installServiceWorker()
  app('/sell')

  act(() => {
    container.dispatchEvent(new MessageEvent('message', { data: { type: 'other', path: '/chat/1' } }))
    container.dispatchEvent(new MessageEvent('message', { data: { type: 'navigate', path: '//evil.example/x' } }))
    container.dispatchEvent(new MessageEvent('message', { data: { type: 'navigate', path: 'https://evil.example' } }))
  })

  expect(screen.getByTestId('where')).toHaveTextContent('/sell')
})

it('앱 안 경로만 꺼낸다', () => {
  expect(appPathFromMessage({ type: 'navigate', path: '/trade/1?x=1' })).toBe('/trade/1?x=1')
  expect(appPathFromMessage({ type: 'navigate', path: 42 })).toBeNull()
  expect(appPathFromMessage(null)).toBeNull()
  expect(appPathFromMessage('navigate')).toBeNull()
})

it('서비스워커가 없는 브라우저에서도 터지지 않는다', () => {
  app('/sell')
  expect(screen.getByTestId('where')).toHaveTextContent('/sell')
})

it('이 방을 가리키는 기기 알림만 닫는다 — tag가 아니라 data.path로 가린다', async () => {
  const mine = { tag: '101', data: { path: '/chat/7' }, close: vi.fn() }
  const other = { tag: '102', data: { path: '/chat/8' }, close: vi.fn() }
  const trade = { tag: '103', data: { path: '/trade/7' }, close: vi.fn() }
  const getNotifications = vi.fn().mockResolvedValue([mine, other, trade])
  installServiceWorker({ getRegistration: vi.fn().mockResolvedValue({ getNotifications }) })

  await closeDeviceNotifications('/chat/7')

  expect(mine.close).toHaveBeenCalled()
  expect(other.close).not.toHaveBeenCalled()
  expect(trade.close).not.toHaveBeenCalled()
})

it('등록된 워커가 없거나 조회가 실패해도 조용히 끝난다', async () => {
  installServiceWorker({ getRegistration: vi.fn().mockResolvedValue(undefined) })
  await expect(closeDeviceNotifications('/chat/7')).resolves.toBeUndefined()
  installServiceWorker({ getRegistration: vi.fn().mockRejectedValue(new Error('x')) })
  await expect(closeDeviceNotifications('/chat/7')).resolves.toBeUndefined()
})
