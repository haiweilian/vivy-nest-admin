import { describe, expect, it, vi } from 'vitest'
import { MEDIA_HEADER_BYTES, readMediaDimensions } from './media-dimensions.js'

function box(type: string, payload: Buffer) {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + payload.length)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, payload])
}

function makeTrack(width: number, height: number, version: 0 | 1) {
  const dimensionsOffset = version === 0 ? 76 : 88
  const track = Buffer.alloc(dimensionsOffset + 8)
  track[0] = version
  track.writeUInt32BE(width * 65536, dimensionsOffset)
  track.writeUInt32BE(height * 65536, dimensionsOffset + 4)
  return box('trak', box('tkhd', track))
}

describe('读取上传文件尺寸', () => {
  it('识别 JPEG 帧头和较短的无损 WebP 文件头', async () => {
    const jpeg = Buffer.from('ffd8ffc000080800f0014001', 'hex')
    const webp = Buffer.alloc(25)
    webp.write('RIFF', 0, 'latin1')
    webp.write('WEBPVP8L', 8, 'latin1')
    webp[20] = 0x2f
    webp.writeUInt32LE(319 | (239 << 14), 21)
    const read = vi.fn()

    await expect(readMediaDimensions(jpeg, jpeg.length, read)).resolves.toEqual({ width: 320, height: 240 })
    await expect(readMediaDimensions(webp, webp.length, read)).resolves.toEqual({ width: 320, height: 240 })
    expect(read).not.toHaveBeenCalled()
  })

  it('跳过视频负载，从末尾的版本 1 轨道头读取宽高', async () => {
    const ftyp = box('ftyp', Buffer.from('isom0000'))
    const mdat = box('mdat', Buffer.alloc(MEDIA_HEADER_BYTES + 1024))
    const moov = box('moov', Buffer.concat([makeTrack(0, 0, 0), makeTrack(640, 480, 1)]))
    const file = Buffer.concat([ftyp, mdat, moov])
    const read = vi.fn(async (offset: number, length: number) => file.subarray(offset, offset + length))

    await expect(readMediaDimensions(file.subarray(0, MEDIA_HEADER_BYTES), file.length, read)).resolves.toEqual({
      width: 640,
      height: 480,
    })
    expect(read).toHaveBeenCalledExactlyOnceWith(ftyp.length + mdat.length, moov.length)
  })

  it('遇到截断的轨道头时返回空尺寸', async () => {
    const file = Buffer.concat([
      box('ftyp', Buffer.from('isom0000')),
      box('moov', box('trak', box('tkhd', Buffer.alloc(16)))),
    ])
    await expect(readMediaDimensions(file, file.length, vi.fn())).resolves.toBeUndefined()
  })
})
