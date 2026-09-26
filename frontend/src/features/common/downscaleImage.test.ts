import { describe, expect, it, vi } from 'vitest'
import { downscaleImage, fitWithin, isDownscalable, shouldDownscale, type DecodedImage, type ImageCodec } from './downscaleImage'

const MB = 1024 * 1024
const target = { maxEdge: 2000, maxBytes: 5 * MB, acceptTypes: ['image/jpeg', 'image/png'] }
const file = (name: string, type: string, size: number) => new File([new Uint8Array(size)], name, { type, lastModified: 7 })

function fakeCodec(width: number, height: number, outBytes = 800_000) {
  const close = vi.fn()
  const encode = vi.fn(async (_image: DecodedImage, _w: number, _h: number, _q: number): Promise<Blob | null> => new Blob([new Uint8Array(outBytes)], { type: 'image/jpeg' }))
  const decode = vi.fn(async () => ({ width, height, close }))
  const codec: ImageCodec = { decode, encode }
  return { codec, decode, encode, close }
}

describe('fitWithin', () => {
  it('긴 변을 기준에 맞추고 비율을 지킨다', () => {
    expect(fitWithin(4032, 3024, 2000)).toEqual({ width: 2000, height: 1500 })
    expect(fitWithin(3024, 4032, 2000)).toEqual({ width: 1500, height: 2000 })
    expect(fitWithin(9000, 3, 1024)).toEqual({ width: 1024, height: 1 })
  })
  it('이미 작으면 그대로 둔다', () => {
    expect(fitWithin(2000, 1000, 2000)).toEqual({ width: 2000, height: 1000 })
  })
})

describe('shouldDownscale', () => {
  it('상한 초과·긴 변 초과·받지 않는 형식일 때만 참이다', () => {
    const small = { width: 1200, height: 900 }
    expect(shouldDownscale({ type: 'image/jpeg', size: 5 * MB }, small, target)).toBe(false)
    expect(shouldDownscale({ type: 'image/jpeg', size: 5 * MB + 1 }, small, target)).toBe(true)
    expect(shouldDownscale({ type: 'image/png', size: 100 }, { width: 2001, height: 10 }, target)).toBe(true)
    expect(shouldDownscale({ type: 'image/webp', size: 100 }, small, target)).toBe(true)
  })
})

describe('isDownscalable', () => {
  it('이미지 형식만 고르고 type이 빈 HEIC는 확장자로 본다', () => {
    expect(isDownscalable({ name: 'a.jpg', type: 'image/jpeg' })).toBe(true)
    expect(isDownscalable({ name: 'a.webp', type: 'image/webp' })).toBe(true)
    expect(isDownscalable({ name: 'IMG_1.HEIC', type: '' })).toBe(true)
    expect(isDownscalable({ name: 'a.mp4', type: 'video/mp4' })).toBe(false)
    expect(isDownscalable({ name: 'a.pdf', type: 'application/pdf' })).toBe(false)
  })
})

describe('downscaleImage', () => {
  it('큰 폰 사진을 긴 변 기준 JPEG로 줄인다', async () => {
    const { codec, encode, close } = fakeCodec(8064, 6048)
    const result = await downscaleImage(file('IMG_0001.png', 'image/png', 12 * MB), target, codec)
    expect(encode).toHaveBeenCalledWith(expect.anything(), 2000, 1500, 0.85)
    expect(result).toMatchObject({ name: 'IMG_0001.jpg', type: 'image/jpeg', size: 800_000, lastModified: 7 })
    expect(close).toHaveBeenCalled()
  })
  it('WebP·HEIC는 작아도 JPEG로 바꾼다', async () => {
    const { codec } = fakeCodec(800, 600, 50_000)
    expect(await downscaleImage(file('a.webp', 'image/webp', 90_000), target, codec)).toMatchObject({ name: 'a.jpg', type: 'image/jpeg' })
    expect(await downscaleImage(file('IMG_2.HEIC', '', 90_000), target, codec)).toMatchObject({ name: 'IMG_2.jpg', type: 'image/jpeg' })
  })
  it('기준 안의 사진은 다시 인코딩하지 않는다', async () => {
    const { codec, encode, close } = fakeCodec(1600, 1200)
    const original = file('ok.jpg', 'image/jpeg', 2 * MB)
    expect(await downscaleImage(original, target, codec)).toBe(original)
    expect(encode).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalled()
  })
  it('원본도 받을 수 있는데 결과가 더 크면 원본을 쓴다', async () => {
    const { codec } = fakeCodec(3000, 2000, 3 * MB)
    const original = file('ok.jpg', 'image/jpeg', 2 * MB)
    expect(await downscaleImage(original, target, codec)).toBe(original)
  })
  it('줄여도 상한을 넘으면 그 결과를 돌려주어 기존 검증이 거절하게 한다', async () => {
    const { codec } = fakeCodec(3000, 2000, 6 * MB)
    expect((await downscaleImage(file('big.jpg', 'image/jpeg', 9 * MB), target, codec)).size).toBe(6 * MB)
  })
  it('디코드 실패·인코드 불가·codec 없음이면 원본을 돌려준다', async () => {
    const original = file('broken.jpg', 'image/jpeg', 9 * MB)
    const failing: ImageCodec = { decode: async () => { throw new Error('decode') }, encode: vi.fn() }
    expect(await downscaleImage(original, target, failing)).toBe(original)
    const { codec, encode } = fakeCodec(4000, 3000)
    encode.mockResolvedValueOnce(null)
    expect(await downscaleImage(original, target, codec)).toBe(original)
    encode.mockRejectedValueOnce(new Error('canvas'))
    expect(await downscaleImage(original, target, codec)).toBe(original)
    expect(await downscaleImage(original, target, null)).toBe(original)
  })
  it('영상·PDF는 건드리지 않는다', async () => {
    const { codec, decode } = fakeCodec(4000, 3000)
    const video = file('v.mp4', 'video/mp4', 20 * MB)
    expect(await downscaleImage(video, target, codec)).toBe(video)
    expect(decode).not.toHaveBeenCalled()
  })
  it('jsdom처럼 createImageBitmap이 없으면 기본 codec 없이 원본이다', async () => {
    const original = file('a.jpg', 'image/jpeg', 6 * MB)
    expect(await downscaleImage(original, target)).toBe(original)
  })
})
