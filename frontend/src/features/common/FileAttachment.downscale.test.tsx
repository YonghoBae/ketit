import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FileAttachment from './FileAttachment'
import { attachmentPolicies, type AttachmentRule } from './attachmentPolicy'
import { downscaleImage } from './downscaleImage'

// jsdom에는 canvas가 없다 — 줄이는 단계만 가짜로 바꾸고 나머지 검증은 실제 코드로 돈다.
vi.mock('./downscaleImage', async (importOriginal) => ({
  ...await importOriginal<typeof import('./downscaleImage')>(),
  hasImageCodec: () => true,
  downscaleImage: vi.fn(),
}))

const MB = 1024 * 1024
const jpeg = (name: string, size: number) => {
  const bytes = new Uint8Array(size); bytes.set([0xff, 0xd8, 0xff])
  return new File([bytes], name, { type: 'image/jpeg' })
}

function Harness({ rules = attachmentPolicies.chat, onChange }: { rules?: readonly AttachmentRule[]; onChange?: (files: File[]) => void }) {
  const [files, setFiles] = useState<File[]>([])
  return <FileAttachment label="첨부" value={files} onChange={(next) => { setFiles(next); onChange?.(next) }} rules={rules} />
}

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.mocked(downscaleImage).mockReset()
})

describe('FileAttachment 사진 줄이기', () => {
  it('5MB를 넘는 폰 원본을 줄여서 받는다', async () => {
    const shrunk = jpeg('IMG_0001.jpg', 900_000)
    vi.mocked(downscaleImage).mockResolvedValue(shrunk)
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('첨부 선택'), { target: { files: [jpeg('IMG_0001.jpg', 12 * MB)] } })
    expect(await screen.findByText('선택한 파일 1개')).toBeInTheDocument()
    expect(onChange).toHaveBeenLastCalledWith([shrunk])
    expect(downscaleImage).toHaveBeenCalledWith(expect.any(File), { maxEdge: 2000, maxBytes: 5 * MB, acceptTypes: ['image/jpeg', 'image/png'] })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
  it('OCR도 같은 기준으로 줄인다', async () => {
    vi.mocked(downscaleImage).mockResolvedValue(jpeg('ticket.jpg', 700_000))
    render(<Harness rules={attachmentPolicies.ocr} />)
    fireEvent.change(screen.getByLabelText('첨부 선택'), { target: { files: [jpeg('ticket.jpg', 8 * MB)] } })
    expect(await screen.findByText('선택한 파일 1개')).toBeInTheDocument()
    expect(downscaleImage).toHaveBeenCalledWith(expect.any(File), expect.objectContaining({ maxEdge: 2000 }))
  })
  it('줄여도 상한을 넘으면 기존 거절 문구를 보인다', async () => {
    vi.mocked(downscaleImage).mockImplementation(async (file) => file)
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('첨부 선택'), { target: { files: [jpeg('huge.jpg', 6 * MB)] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('huge.jpg: 5MB 이하로 선택해주세요.')
  })
  it('분쟁 증빙은 줄이지 않는다', () => {
    render(<Harness rules={attachmentPolicies.dispute} />)
    fireEvent.change(screen.getByLabelText('첨부 선택'), { target: { files: [jpeg('proof.jpg', 6 * MB)] } })
    expect(downscaleImage).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('5MB 이하로 선택해주세요.')
  })
})
