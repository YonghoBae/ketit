/**
 * 올리기 전에 기기에서 사진을 줄인다. 폰 원본(특히 고화소 모드)은 5MB를 쉽게 넘는데, 서버 상한
 * (`LIST-OCR-001`·`OFFER-CHAT-005`·`ACC-PROF-006`)은 그대로라 줄이지 않으면 고른 사진이 그냥 거절된다.
 *
 * 줄이는 것은 상한을 넘거나 긴 변이 기준을 넘거나 서버가 받지 않는 형식(WebP·HEIC)일 때뿐이다.
 * 브라우저가 디코드하지 못하거나 canvas가 없으면 원본을 그대로 돌려주고 기존 검증에 맡긴다 —
 * 이 단계는 거절을 줄이는 보조이지 검증이 아니다.
 */

export type DecodedImage = { width: number; height: number; close(): void }

/** 디코드·인코드를 바꿔 끼울 수 있게 뺀다. jsdom에는 canvas가 없어 테스트는 가짜를 넣는다. */
export type ImageCodec<T extends DecodedImage = DecodedImage> = {
  decode(file: Blob): Promise<T>
  encode(image: T, width: number, height: number, quality: number): Promise<Blob | null>
}

export type DownscaleTarget = {
  /** 긴 변 최대 픽셀 */
  maxEdge: number
  maxBytes: number
  /** 서버가 받는 형식. 이 밖의 형식은 크기와 상관없이 JPEG로 바꾼다. */
  acceptTypes: readonly string[]
  quality?: number
}

export const DEFAULT_QUALITY = 0.85

const DECODABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])

/** 일부 브라우저는 HEIC의 `file.type`을 비워 둔다. 그때만 확장자로 본다. */
export function isDownscalable(file: Pick<File, 'type' | 'name'>): boolean {
  return DECODABLE_TYPES.has(file.type) || (file.type === '' && /\.hei[cf]$/i.test(file.name))
}

/** 비율을 지키며 긴 변을 `maxEdge` 이하로 맞춘다. 이미 작으면 그대로. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxEdge) return { width, height }
  const scale = maxEdge / longest
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function shouldDownscale(
  file: { type: string; size: number },
  image: { width: number; height: number },
  target: DownscaleTarget,
): boolean {
  return file.size > target.maxBytes || Math.max(image.width, image.height) > target.maxEdge || !target.acceptTypes.includes(file.type)
}

const jpegName = (name: string) => (/\.[^./]+$/.test(name) ? name.replace(/\.[^./]+$/, '.jpg') : `${name}.jpg`)

async function decodeBitmap(file: Blob): Promise<ImageBitmap> {
  try {
    // EXIF 회전을 반영한다 — 빼면 세로로 찍은 티켓이 누운 채 올라가 OCR이 못 읽는다.
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (error) {
    // 옵션을 모르는 옛 브라우저는 TypeError를 던진다. 디코드 자체 실패면 여기서도 다시 던진다.
    if (error instanceof TypeError) return createImageBitmap(file)
    throw error
  }
}

/** 브라우저 구현. `createImageBitmap`이나 canvas가 없으면 null — 호출부는 원본을 쓴다. */
export function browserImageCodec(): ImageCodec<ImageBitmap> | null {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null
  return {
    decode: decodeBitmap,
    encode: (image, width, height, quality) => new Promise<Blob | null>((resolve) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context || typeof canvas.toBlob !== 'function') { resolve(null); return }
      // JPEG에는 투명이 없다. 칠하지 않으면 PNG의 투명 영역이 검게 나온다.
      context.fillStyle = '#fff'
      context.fillRect(0, 0, width, height)
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, 0, 0, width, height)
      canvas.toBlob(resolve, 'image/jpeg', quality)
    }),
  }
}

/** 줄일 수 있는 환경인지 동기로 답한다. 아니면 호출부가 비동기 단계를 건너뛴다. */
export const hasImageCodec = () => browserImageCodec() !== null

/**
 * 필요할 때만 JPEG로 줄인 새 File을, 아니면 원본을 돌려준다. 절대 던지지 않는다.
 * 결과가 여전히 상한을 넘으면 그대로 돌려주고 호출부의 기존 거절 문구가 말하게 한다.
 */
export async function downscaleImage(
  file: File,
  target: DownscaleTarget,
  codec: ImageCodec | null = browserImageCodec(),
): Promise<File> {
  if (!codec || !isDownscalable(file)) return file
  let image: DecodedImage
  try { image = await codec.decode(file) } catch { return file }
  try {
    if (!shouldDownscale(file, image, target)) return file
    const size = fitWithin(image.width, image.height, target.maxEdge)
    const blob = await codec.encode(image, size.width, size.height, target.quality ?? DEFAULT_QUALITY)
    if (!blob) return file
    // 원본도 받을 수 있는 파일인데 다시 인코딩한 쪽이 더 크면 원본이 낫다.
    const originalAcceptable = target.acceptTypes.includes(file.type) && file.size <= target.maxBytes
    if (originalAcceptable && blob.size >= file.size) return file
    return new File([blob], jpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified })
  } catch {
    return file
  } finally {
    image.close()
  }
}
