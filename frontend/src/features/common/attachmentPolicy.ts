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

const formatLabel: Record<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'video/mp4': 'MP4' }
/** 거절 문구에 허용 형식을 적는다. HEIC·WebP로 찍힌 사진이 "허용되지 않는 형식"만 듣고는 무엇으로 바꿀지 모른다. */
const formatNames = (rules: readonly AttachmentRule[]) => [...new Set(rules.flatMap((rule) => rule.mimeTypes.map((type) => formatLabel[type] ?? type)))].join('·')

// Client metadata checks are early feedback only; the server validates actual bytes.
export function validateAttachments(files: readonly File[], rules: readonly AttachmentRule[]): string[] {
  const errors: string[] = []
  for (const file of files) {
    const rule = rules.find((item) => item.mimeTypes.includes(file.type))
    if (!rule) errors.push(`${file.name}: ${formatNames(rules)} 파일만 올릴 수 있어요.`)
    else if (file.size > rule.maxBytes) errors.push(`${file.name}: ${rule.maxBytes / MB}MB 이하로 선택해주세요.`)
  }
  for (const rule of rules) {
    if (files.filter((file) => rule.mimeTypes.includes(file.type)).length > rule.maxCount) {
      errors.push(`${rule.label}은 ${rule.maxCount}개까지 선택할 수 있습니다.`)
    }
  }
  return errors
}

/**
 * 파일 앞머리 바이트로 실제 형식을 판별한다. 확장자·`file.type`은 이름만 바꾸면 속일 수 있어
 * 서버(`TicketOcrController`·`EvidenceValidator`·`ChatImageStorage`)가 같은 검사를 한다 — 여기서는
 * 업로드 전에 같은 답을 미리 알려주는 용도다. 12바이트 미만이면 판별하지 않고 null(서버에 맡김).
 */
export async function sniffMime(file: File): Promise<string | null> {
  if (file.size < 12 || typeof file.slice !== 'function') return null
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg'
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 && head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a) return 'image/png'
  if (head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70) return 'video/mp4'
  return 'unknown'
}

/** 내용이 확장자와 다르거나 허용 형식이 아닌 파일을 골라낸다. `validateAttachments`를 통과한 뒤에 부른다. */
export async function validateAttachmentBytes(files: readonly File[], rules: readonly AttachmentRule[]): Promise<string[]> {
  const allowed = new Set(rules.flatMap((rule) => rule.mimeTypes))
  const results = await Promise.all(files.map(async (file) => [file, await sniffMime(file)] as const))
  return results.flatMap(([file, actual]) => {
    if (actual === null) return []
    if (!allowed.has(actual)) return [`${file.name}: 파일 내용이 허용된 형식(JPEG·PNG${allowed.has('video/mp4') ? '·MP4' : ''})이 아니에요.`]
    if (actual !== file.type) return [`${file.name}: 확장자와 실제 파일 형식이 달라요.`]
    return []
  })
}
