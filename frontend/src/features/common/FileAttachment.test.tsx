import { StrictMode, useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FileAttachment from './FileAttachment'
import { attachmentPolicies, validateAttachments } from './attachmentPolicy'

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
    expect(validateAttachments([file('a.png', 'image/webp')], attachmentPolicies.chat)[0]).toContain('허용되지 않는')
    expect(validateAttachments([file('a.jpg', '')], attachmentPolicies.ocr)[0]).toContain('허용되지 않는')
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
    expect(screen.getByRole('button', { name: '파일 선택' })).toHaveAccessibleDescription(expect.stringContaining('허용되지 않는'))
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
})
