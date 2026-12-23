/** 从图片或视频头部读取的像素宽高。 */
export interface MediaDimensions {
  width: number
  height: number
}

/** 上传时保留的文件头及每次补充读取的字节上限。 */
export const MEDIA_HEADER_BYTES = 256 * 1024
const VIDEO_READ_LIMIT = 8
const MAX_DIMENSION = 0x7fffffff
type ReadRange = (offset: number, length: number) => Promise<Buffer>

/**
 * 读取图片文件头，或按需定位 MP4 / MOV 的轨道头，返回像素宽高。
 * @param header 上传时保留的文件起始字节
 * @param size 完整文件的字节数
 * @param readRange 文件头之外的数据读取函数
 */
export async function readMediaDimensions(
  header: Buffer,
  size: number,
  readRange: ReadRange
): Promise<MediaDimensions | undefined> {
  if (header.length >= 24 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    if (header.toString('latin1', 12, 16) === 'IHDR') {
      return dimensions(header.readUInt32BE(16), header.readUInt32BE(20))
    }
    return
  }

  if (header[0] === 0xff && header[1] === 0xd8) {
    return readJpegDimensions(header)
  }

  const signature = header.toString('latin1', 0, 6)
  if (header.length >= 10 && (signature === 'GIF87a' || signature === 'GIF89a')) {
    return dimensions(header.readUInt16LE(6), header.readUInt16LE(8))
  }

  if (header.toString('latin1', 0, 4) === 'RIFF' && header.toString('latin1', 8, 12) === 'WEBP') {
    return readWebpDimensions(header)
  }

  if (header.toString('latin1', 4, 8) === 'ftyp') {
    let reads = 0
    let windowOffset = 0
    let window = header

    const read: ReadRange = async (offset, length) => {
      if (offset + length <= header.length) {
        return header.subarray(offset, offset + length)
      }
      if (offset < windowOffset || offset + length > windowOffset + window.length) {
        if (reads >= VIDEO_READ_LIMIT) {
          return Buffer.alloc(0)
        }
        reads++
        windowOffset = offset
        window = await readRange(offset, Math.min(MEDIA_HEADER_BYTES, size - offset))
      }
      return window.subarray(offset - windowOffset, offset - windowOffset + length)
    }

    return readVideoDimensions(read, 0, size, 0)
  }
}

/** 从 JPEG 的 SOF 段读取像素宽高。 */
function readJpegDimensions(header: Buffer): MediaDimensions | undefined {
  let offset = 2
  while (offset + 1 < header.length && header[offset] === 0xff) {
    const marker = header[offset + 1]
    if (marker === 0xff) {
      offset++
      continue
    }
    offset += 2

    if (marker === 0xda || marker === 0xd9 || offset + 2 > header.length) {
      return
    }
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue
    }

    const length = header.readUInt16BE(offset)
    if (length < 2 || offset + length > header.length) {
      return
    }
    if (length >= 8 && marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return dimensions(header.readUInt16BE(offset + 5), header.readUInt16BE(offset + 3))
    }
    offset += length
  }
}

/** 从 WebP 的画布或帧首块读取宽高。 */
function readWebpDimensions(header: Buffer): MediaDimensions | undefined {
  const chunk = header.toString('latin1', 12, 16)
  if (chunk === 'VP8X' && header.length >= 30) {
    return dimensions(header.readUIntLE(24, 3) + 1, header.readUIntLE(27, 3) + 1)
  }
  if (chunk === 'VP8L' && header.length >= 25 && header[20] === 0x2f) {
    const packed = header.readUInt32LE(21)
    return dimensions((packed & 0x3fff) + 1, ((packed >>> 14) & 0x3fff) + 1)
  }
  if (chunk === 'VP8 ' && header.length >= 30 && header.readUIntBE(23, 3) === 0x9d012a) {
    return dimensions(header.readUInt16LE(26) & 0x3fff, header.readUInt16LE(28) & 0x3fff)
  }
}

/** 只进入 moov 和 trak，跳过媒体负载以及不含尺寸的轨道。 */
async function readVideoDimensions(read: ReadRange, start: number, end: number, level: number) {
  const boxTypes = ['moov', 'trak', 'tkhd']
  for (let offset = start, boxes = 0; offset + 8 <= end && boxes < 256; boxes++) {
    const box = await read(offset, 8)
    if (box.length !== 8) {
      return
    }
    const type = box.toString('latin1', 4, 8)
    let boxSize = box.readUInt32BE(0)
    let headerSize = 8

    if (boxSize === 1) {
      if (offset + 16 > end) {
        return
      }
      const extendedSize = await read(offset + 8, 8)
      if (extendedSize.length !== 8) {
        return
      }
      boxSize = Number(extendedSize.readBigUInt64BE(0))
      headerSize = 16
    } else if (boxSize === 0) {
      boxSize = end - offset
    }
    if (boxSize < headerSize || boxSize > end - offset) {
      return
    }

    const boxEnd = offset + boxSize
    if (type === boxTypes[level]) {
      if (type === 'tkhd') {
        const payloadOffset = offset + headerSize
        if (payloadOffset + 4 <= boxEnd) {
          const fullBoxHeader = await read(payloadOffset, 4)
          const version = fullBoxHeader[0]
          const dimensionsOffset = version === 0 ? 76 : version === 1 ? 88 : undefined
          if (dimensionsOffset !== undefined && payloadOffset + dimensionsOffset + 8 <= boxEnd) {
            const frame = await read(payloadOffset + dimensionsOffset, 8)
            if (frame.length === 8) {
              const frameSize = dimensions(
                Math.round(frame.readUInt32BE(0) / 65536),
                Math.round(frame.readUInt32BE(4) / 65536)
              )
              if (frameSize) {
                return frameSize
              }
            }
          }
        }
      } else {
        const frameSize: MediaDimensions | undefined = await readVideoDimensions(
          read,
          offset + headerSize,
          boxEnd,
          level + 1
        )
        if (frameSize) {
          return frameSize
        }
      }
    }
    offset = boxEnd
  }
}

/** 校验可存储的像素宽高，超出有效范围时返回空值。 */
function dimensions(width: number, height: number): MediaDimensions | undefined {
  if (width > 0 && height > 0 && width <= MAX_DIMENSION && height <= MAX_DIMENSION) {
    return { width, height }
  }
}
