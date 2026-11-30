import sharp, { type Metadata } from 'sharp'
import { InvisibleWatermark } from './InvisibleWatermark'
import { VisibleWatermark } from './VisibleWatermark'

/** Where a file said it was made with AI: Content Credentials, its metadata, an invisible watermark, or an AI tool's visible mark. */
export type AiSignal = 'content-credentials' | 'metadata' | 'watermark' | 'visible-mark'

/**
 * Reads what an image file says about being made with AI, before it is re-encoded.
 * Content Credentials (C2PA) and IPTC metadata name the source as AI with the IPTC digital source
 * types below; image tools that save their prompt in PNG text, Stable Diffusion's invisible
 * watermark and the visible marks some tools stamp in a corner are read too. Files with these removed read as unlabelled.
 */
export class AiSignals {
  /** IPTC digital source types for media made wholly or partly by generative AI. */
  static readonly SOURCE_TYPES = ['trainedAlgorithmicMedia', 'compositeWithTrainedAlgorithmicMedia']

  /** PNG text keys image generators save their prompt and settings under. */
  static readonly GENERATOR_KEYS = ['parameters', 'prompt', 'workflow', 'invokeai_metadata', 'sd-metadata', 'Dream']

  /** The box type ISO media files (HEIC, AVIF) keep Content Credentials in. */
  static readonly C2PA_UUID = Buffer.from('d8fec3d61b0e483c92975828877ec481', 'hex')

  constructor(readonly bytes: Buffer) {}

  /** The first signal found, or null when the file says nothing about AI. */
  async read(): Promise<AiSignal | null> {
    if (AiSignals.namesAi(this.contentCredentials())) return 'content-credentials'

    const metadata = await sharp(this.bytes).metadata().catch(() => null)

    if (metadata && this.describesAi(metadata)) return 'metadata'
    if (await new InvisibleWatermark(this.bytes).found()) return 'watermark'
    if (await new VisibleWatermark(this.bytes).found()) return 'visible-mark'

    return null
  }

  /** Whether XMP names an AI source type, or PNG text holds a generator's prompt. */
  private describesAi(metadata: Metadata): boolean {
    if (AiSignals.namesAi(metadata.xmp ?? null)) return true

    return (metadata.comments ?? []).some(({ keyword, text }) => AiSignals.GENERATOR_KEYS.includes(keyword) && text.trim().length > 0)
  }

  /** The raw Content Credentials store, wherever this file type keeps it. */
  private contentCredentials(): Buffer | null {
    const bytes = this.bytes

    if (bytes[0] === 0xff && bytes[1] === 0xd8) return this.jpegStore()
    if (bytes.subarray(1, 4).toString('latin1') === 'PNG') return this.chunk(8, 'caBX', 4, 4)
    if (bytes.subarray(0, 4).toString('latin1') === 'RIFF') return this.chunk(12, 'C2PA', 0, 4)
    if (bytes.subarray(4, 8).toString('latin1') === 'ftyp') return this.isoStore()

    return null
  }

  /** JPEG keeps the store across APP11 segments. */
  private jpegStore(): Buffer | null {
    const bytes = this.bytes
    const parts: Buffer[] = []
    let at = 2

    while (at + 4 <= bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]
      const length = bytes.readUInt16BE(at + 2)

      if (marker === 0xda || marker === 0xd9) break
      if (marker === 0xeb) parts.push(bytes.subarray(at + 4, at + 2 + length))

      at += 2 + length
    }

    return parts.length ? Buffer.concat(parts) : null
  }

  /**
   * One chunk of a PNG or WebP file. PNG chunks are length then type with a CRC after the
   * data; WebP chunks are type then little-endian length, padded to an even size.
   */
  private chunk(start: number, type: string, crc: number, header: number): Buffer | null {
    const bytes = this.bytes
    const png = crc > 0
    let at = start

    while (at + 8 <= bytes.length) {
      const length = png ? bytes.readUInt32BE(at) : bytes.readUInt32LE(at + 4)
      const name = bytes.subarray(png ? at + 4 : at, png ? at + 8 : at + 4).toString('latin1')
      const data = at + 4 + header

      if (name === type) return bytes.subarray(data, data + length)

      at = data + length + crc + (png ? 0 : length % 2)
    }

    return null
  }

  /** HEIC and AVIF keep the store in a top-level `uuid` box. */
  private isoStore(): Buffer | null {
    const bytes = this.bytes
    let at = 0

    while (at + 8 <= bytes.length) {
      const size = bytes.readUInt32BE(at)
      const type = bytes.subarray(at + 4, at + 8).toString('latin1')
      const end = size === 0 ? bytes.length : at + size

      if (size !== 0 && size < 8) break
      if (type === 'uuid' && bytes.subarray(at + 8, at + 24).equals(AiSignals.C2PA_UUID)) return bytes.subarray(at + 24, end)

      at = end
    }

    return null
  }

  private static namesAi(data: Buffer | null): boolean {
    if (!data) return false

    const text = data.toString('latin1').toLowerCase()

    return AiSignals.SOURCE_TYPES.some((type) => text.includes(`digitalsourcetype/${type.toLowerCase()}`))
  }
}
