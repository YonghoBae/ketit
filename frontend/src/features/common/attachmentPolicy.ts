export type AttachmentRule = {
  label: string
  mimeTypes: readonly string[]
  maxCount: number
  maxBytes: number
}

const MB = 1024 * 1024
const image = { label: '사진', mimeTypes: ['image/jpeg', 'image/png'], maxBytes: 5 * MB }

// LIST-OCR-001, OFFER-CHAT-005, ESCROW-DISPUTE-003.
export const attachmentPolicies = {
  ocr: [{ ...image, maxCount: 1 }],
  chat: [{ ...image, maxCount: 5 }],
  dispute: [
    { ...image, maxCount: 3 },
    { label: '동영상', mimeTypes: ['video/mp4'], maxCount: 1, maxBytes: 20 * MB },
  ],
} satisfies Record<string, AttachmentRule[]>

// Client metadata checks are early feedback only; the server validates actual bytes.
export function validateAttachments(files: readonly File[], rules: readonly AttachmentRule[]): string[] {
  const errors: string[] = []
  for (const file of files) {
    const rule = rules.find((item) => item.mimeTypes.includes(file.type))
    if (!rule) errors.push(`${file.name}: 허용되지 않는 파일 형식입니다.`)
    else if (file.size > rule.maxBytes) errors.push(`${file.name}: ${rule.maxBytes / MB}MB 이하로 선택해주세요.`)
  }
  for (const rule of rules) {
    if (files.filter((file) => rule.mimeTypes.includes(file.type)).length > rule.maxCount) {
      errors.push(`${rule.label}은 ${rule.maxCount}개까지 선택할 수 있습니다.`)
    }
  }
  return errors
}
