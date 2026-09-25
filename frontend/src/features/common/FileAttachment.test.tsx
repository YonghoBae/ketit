import { StrictMode, useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FileAttachment from './FileAttachment'
import { attachmentPolicies, sniffMime, validateAttachments } from './attachmentPolicy'
import { waitFor } from '@testing-library/react'

const file = (name = 'ticket.png', type = 'image/png', size = 1) => new File([new Uint8Array(size)], name, { type })
const select = (files: File[]) => fireEvent.change(screen.getByLabelText('첨부 선택'), { target: { files } })
function Harness({ busy = false, error = '', onRetry = vi.fn() }) {
  const [files, setFiles] = useState<File[]>([])
  return <FileAttachment label="첨부" value={files} onChange={setFiles} rules={attachmentPolicies.chat} busy={busy} error={error} onRetry={onRetry} />
}
let sequence = 0
beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test-${sequence++}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('FileAttachment', () => {
  it('accepts exact byte limits and rejects oversized and unsupported images', () => {
    expect(validateAttachments([file('a.png', 'image/png', 5242880)], attachmentPolicies.ocr)).toEqual([])
    expect(validateAttachments([file('a.png', 'image/png', 5242881)], attachmentPolicies.ocr)[0]).toContain('5MB')
    expect(validateAttachments([file('a.png', 'image/webp')], attachmentPolicies.chat)[0]).toContain('JPEG·PNG 파일만 올릴 수 있어요')
    expect(validateAttachments([file('a.jpg', '')], attachmentPolicies.ocr)[0]).toContain('JPEG·PNG 파일만 올릴 수 있어요')
  })
  it('enforces OCR, chat and independent dispute count limits', () => {
    const images = Array.from({ length: 6 }, (_, i) => file(`${i}.png`))
    expect(validateAttachments(images.slice(0, 2), attachmentPolicies.ocr)).toHaveLength(1)
    expect(validateAttachments(images.slice(0, 5), attachmentPolicies.chat)).toEqual([])
    expect(validateAttachments(images, attachmentPolicies.chat)).toHaveLength(1)
    const video = file('v.mp4', 'video/mp4', 20 * 1024 * 1024)
    expect(validateAttachments([...images.slice(0, 3), video], attachmentPolicies.dispute)).toEqual([])
    expect(validateAttachments([video, video], attachmentPolicies.dispute)).toHaveLength(1)
    expect(validateAttachments(images.slice(0, 4), attachmentPolicies.dispute)).toHaveLength(1)
    expect(validateAttachments([file('v.mp4', 'video/mp4', 20 * 1024 * 1024 + 1)], attachmentPolicies.dispute)).toHaveLength(1)
  })
  it('keeps the existing selection when a new batch contains an invalid file', () => {
    render(<Harness />)
    select([file('old.png')])
    select([file('new.png'), file('bad.svg', 'image/svg+xml')])
    expect(screen.getByRole('status')).toHaveTextContent('1개')
    expect(screen.getByAltText('old.png')).toBeInTheDocument()
    expect(screen.queryByAltText('new.png')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '파일 선택' })).toHaveAccessibleDescription(expect.stringContaining('JPEG·PNG 파일만 올릴 수 있어요'))
  })
  it('터치 기기에서는 끌어다 놓기 안내 대신 촬영·앨범 선택으로 부른다', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query }))
    try {
      render(<Harness />)
      expect(screen.getByRole('button', { name: '사진 찍기·앨범에서 선택' })).toBeInTheDocument()
      expect(screen.queryByText('파일을 여기에 끌어다 놓거나')).not.toBeInTheDocument()
    } finally { vi.unstubAllGlobals() }
  })
  it('데스크톱에서는 끌어다 놓기 안내와 파일 선택을 그대로 보인다', () => {
    render(<Harness />)
    expect(screen.getByText('파일을 여기에 끌어다 놓거나')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '파일 선택' })).toBeInTheDocument()
  })
  it('removes files, restores keyboard focus and permits selecting the same file again', () => {
    render(<Harness />)
    const image = file()
    select([image])
    fireEvent.click(screen.getByRole('button', { name: 'ticket.png 빼기' }))
    expect(screen.getByRole('button', { name: '파일 선택' })).toHaveFocus()
    expect(screen.queryByAltText('ticket.png')).not.toBeInTheDocument()
    select([image])
    expect(screen.getByAltText('ticket.png')).toBeInTheDocument()
  })
  it('locks selection and removal during upload and exposes retry after a server error', () => {
    const retry = vi.fn()
    const view = render(<Harness onRetry={retry} />)
    select([file()])
    view.rerender(<Harness busy onRetry={retry} />)
    expect(screen.getByRole('button', { name: 'ticket.png 빼기' })).toBeDisabled()
    select([file('other.png')])
    expect(screen.queryByAltText('other.png')).not.toBeInTheDocument()
    view.rerender(<Harness error="서버에서 파일 형식을 거부했습니다." onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('서버에서')
    expect(screen.getByAltText('ticket.png')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '다시 업로드' }))
    expect(retry).toHaveBeenCalledOnce()
  })
  it('releases every preview URL on parent reset and unmount, including StrictMode', () => {
    const files = [file('a.png'), file('b.mp4', 'video/mp4')]
    const view = render(<StrictMode><FileAttachment label="첨부" value={files} onChange={vi.fn()} rules={attachmentPolicies.dispute} /></StrictMode>)
    expect(screen.getByLabelText('b.mp4 미리보기')).toHaveAttribute('controls')
    view.rerender(<StrictMode><FileAttachment label="첨부" value={[]} onChange={vi.fn()} rules={attachmentPolicies.dispute} /></StrictMode>)
    view.unmount()
    const created = vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value)
    const revoked = vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url)
    expect(revoked.sort()).toEqual(created.sort())
  })

  it('accepts files dropped on the dropzone', async () => {
    render(<Harness />)
    const zone = screen.getByTestId('dropzone')
    fireEvent.dragOver(zone)
    expect(zone).toHaveTextContent('여기에 놓으세요')
    fireEvent.drop(zone, { dataTransfer: { files: [file('drop.png')] } })
    expect(await screen.findByText('선택한 파일 1개')).toBeInTheDocument()
  })
  it('바이트를 못 읽는 파일도 조용히 버리지 않고 서버 판정에 맡긴다', async () => {
    // 선택 뒤 원본이 바뀌거나 사라진 파일(모바일 갤러리·네트워크 드라이브)은 slice().arrayBuffer()가
    // NotReadableError로 거부된다. 그 거부를 잡지 않으면 accept도 setRejection도 불리지 않아
    // 첨부가 아무 표시 없이 사라진다.
    const unreadable = new File([new Uint8Array(16)], 'gone.png', { type: 'image/png' })
    vi.spyOn(unreadable, 'slice').mockReturnValue({
      arrayBuffer: () => Promise.reject(new DOMException('could not be read', 'NotReadableError')),
    } as unknown as Blob)

    render(<Harness />)
    select([unreadable])

    expect(await screen.findByText('선택한 파일 1개')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
  it('rejects a file whose bytes disagree with its extension and reads real headers', async () => {
    const png = new Uint8Array(16); png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const jpg = new Uint8Array(16); jpg.set([0xff, 0xd8, 0xff, 0xe0])
    expect(await sniffMime(new File([png], 'a.png', { type: 'image/png' }))).toBe('image/png')
    expect(await sniffMime(new File([jpg], 'a.jpg', { type: 'image/jpeg' }))).toBe('image/jpeg')
    expect(await sniffMime(new File([new Uint8Array(3)], 'tiny.png', { type: 'image/png' }))).toBeNull()
    render(<Harness />)
    select([new File([jpg], 'fake.png', { type: 'image/png' })])
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('확장자와 실제 파일 형식이 달라요'))
    expect(screen.getByText('선택한 파일 0개')).toBeInTheDocument()
    select([new File([new Uint8Array(16).fill(0x41)], 'text.png', { type: 'image/png' })])
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('허용된 형식'))
  })
})
