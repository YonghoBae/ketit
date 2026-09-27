import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ChatMessage } from '../../api/chat'
import MessageList from './MessageList'
import { chatWorkspace } from './workspace'

const photo: ChatMessage = {
  messageId: 1, roomId: 7781, senderId: 733, type: 'IMAGE', text: null, createdAt: '2026-09-01T01:00:00Z',
  images: [{ imageId: 11, imageUrl: '/api/chat-images/11', originalName: 'IMG_0412.jpg', mimeType: 'image/jpeg', size: 1 }],
}

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:ticket')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('사진을 누르면 전체 화면 뷰어가 열리고 닫기로 닫힌다 — 파일명은 글자로 적지 않는다', async () => {
  vi.spyOn(chatWorkspace, 'image').mockResolvedValue(new Blob(['x']))
  const user = userEvent.setup()
  render(<MessageList messages={[photo]} myId={4021} token="t" />)

  const open = await screen.findByRole('button', { name: '사진 크게 보기: IMG_0412.jpg' })
  // 파일명은 alt와 버튼 이름으로만 남는다.
  expect(screen.queryByText('IMG_0412.jpg')).not.toBeInTheDocument()
  expect(screen.getByAltText('IMG_0412.jpg')).toHaveAttribute('src', 'blob:ticket')

  await user.click(open)
  const viewer = screen.getByRole('dialog', { name: '사진 보기: IMG_0412.jpg' })
  // 같은 object URL을 쓴다 — 다시 받지 않는다.
  expect(viewer.querySelector('img')).toHaveAttribute('src', 'blob:ticket')
  expect(chatWorkspace.image).toHaveBeenCalledTimes(1)
  // 핀치 확대를 막는 touch-action을 걸지 않는다.
  expect(viewer.className).not.toMatch(/touch-/)
  expect(viewer.querySelector('img')!.className).not.toMatch(/touch-/)

  const close = screen.getByRole('button', { name: '닫기' })
  expect(close.className).toContain('size-11')
  await user.click(close)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('Escape로도 닫힌다', async () => {
  vi.spyOn(chatWorkspace, 'image').mockResolvedValue(new Blob(['x']))
  const user = userEvent.setup()
  render(<MessageList messages={[photo]} myId={4021} token="t" />)

  await user.click(await screen.findByRole('button', { name: '사진 크게 보기: IMG_0412.jpg' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('불러오기에 실패하면 다시 불러오기로 권한 URL을 새로 받은 뒤 크게 볼 수 있다', async () => {
  const image = vi.spyOn(chatWorkspace, 'image').mockRejectedValueOnce(new Error('expired')).mockResolvedValue(new Blob(['x']))
  const user = userEvent.setup()
  render(<MessageList messages={[photo]} myId={4021} token="t" />)

  await user.click(await screen.findByRole('button', { name: '사진 다시 불러오기' }))
  expect(image).toHaveBeenCalledTimes(2)
  await user.click(await screen.findByRole('button', { name: '사진 크게 보기: IMG_0412.jpg' }))
  expect(screen.getByRole('dialog', { name: '사진 보기: IMG_0412.jpg' })).toBeInTheDocument()
})

it('뷰어 안에서 사진이 깨지면 뷰어를 닫고 다시 불러오기로 돌아간다', async () => {
  vi.spyOn(chatWorkspace, 'image').mockResolvedValue(new Blob(['x']))
  const user = userEvent.setup()
  render(<MessageList messages={[photo]} myId={4021} token="t" />)

  await user.click(await screen.findByRole('button', { name: '사진 크게 보기: IMG_0412.jpg' }))
  fireEvent.error(screen.getByRole('dialog').querySelector('img')!)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: '사진 다시 불러오기' })).toBeInTheDocument()
})
