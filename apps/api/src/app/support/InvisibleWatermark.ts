import sharp from 'sharp'

/** Pixels of an image as 8-bit RGB. */
interface Pixels {
  data: Buffer
  width: number
  height: number
}

/**
 * Reads the invisible watermark that Stable Diffusion's reference code adds to its images
 * (invisible-watermark, `dwtDct` method). The mark lives in the blue-difference (U) channel:
 * every 4×4 block of the Haar approximation holds one bit in its strongest coefficient.
 * Resizing, cropping or heavy compression wipe it, so only originals are worth reading.
 */
export class InvisibleWatermark {
  /** The step coefficients were rounded to when the mark was written. */
  static readonly SCALE = 36

  /** Share of bits that must agree with a known mark. */
  static readonly MATCH = 0.85

  /** The largest image read, 2048 × 2048. Stable Diffusion makes smaller images, and camera photos are skipped. */
  static readonly MAX_PIXELS = 2048 * 2048

  /** The encoder refuses images smaller than this. */
  static readonly MIN_PIXELS = 256 * 256

  /** Marks written by Stable Diffusion 1, 2 and XL. */
  static readonly MARKS: number[][] = [
    InvisibleWatermark.bitsOf(Buffer.from('StableDiffusionV1')),
    InvisibleWatermark.bitsOf(Buffer.from('SDV2')),
    [...'101100111110110010010000011110111011000110011110'].map(Number),
  ]

  constructor(readonly bytes: Buffer) {}

  /** Whether the image carries one of the known marks. Some encoders swapped red and blue, so both orders are read. */
  async found(): Promise<boolean> {
    const pixels = await this.pixels().catch(() => null)

    if (!pixels) return false

    return [false, true].some((swapped) => {
      const blocks = InvisibleWatermark.blockBits(InvisibleWatermark.blueDifference(pixels, swapped), pixels.width, pixels.height)

      return InvisibleWatermark.MARKS.some((mark) => InvisibleWatermark.agreement(blocks, mark) >= InvisibleWatermark.MATCH)
    })
  }

  private async pixels(): Promise<Pixels | null> {
    const image = sharp(this.bytes)
    const { width = 0, height = 0 } = await image.metadata()

    if (width * height < InvisibleWatermark.MIN_PIXELS || width * height > InvisibleWatermark.MAX_PIXELS) return null

    const { data, info } = await image
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })

    return { data, width: info.width, height: info.height }
  }

  /** The U channel as OpenCV's 8-bit BGR to YUV conversion gives it. */
  private static blueDifference({ data, width, height }: Pixels, swapped: boolean): Uint8Array {
    const channel = new Uint8Array(width * height)

    for (let i = 0; i < channel.length; i++) {
      const red = data[i * 3 + (swapped ? 2 : 0)]
      const green = data[i * 3 + 1]
      const blue = data[i * 3 + (swapped ? 0 : 2)]
      const luma = 0.299 * red + 0.587 * green + 0.114 * blue

      channel[i] = Math.min(255, Math.max(0, Math.round((blue - luma) * 0.492111 + 128)))
    }

    return channel
  }

  /** The bit each 4×4 block of the Haar approximation holds, in reading order. */
  private static blockBits(channel: Uint8Array, width: number, height: number): Uint8Array {
    const rows = Math.floor(height / 4) * 2
    const cols = Math.floor(width / 4) * 2
    const blockRows = Math.floor(rows / 4)
    const blockCols = Math.floor(cols / 4)
    const bits = new Uint8Array(blockRows * blockCols)
    const block = new Float64Array(16)
    const scale = InvisibleWatermark.SCALE

    for (let by = 0; by < blockRows; by++) {
      for (let bx = 0; bx < blockCols; bx++) {
        for (let k = 0; k < 16; k++) {
          const y = (by * 4 + (k >> 2)) * 2
          const x = (bx * 4 + (k & 3)) * 2
          const top = y * width + x

          block[k] = (channel[top] + channel[top + 1] + channel[top + width] + channel[top + width + 1]) / 2
        }

        let strongest = 1

        for (let k = 2; k < 16; k++) if (Math.abs(block[k]) > Math.abs(block[strongest])) strongest = k

        bits[by * blockCols + bx] = Math.abs(block[strongest]) % scale > scale / 2 ? 1 : 0
      }
    }

    return bits
  }

  /** How many of the mark's bits the blocks agree on, each bit decided by a vote of the blocks that repeat it. */
  private static agreement(blocks: Uint8Array, mark: number[]): number {
    if (blocks.length < mark.length) return 0

    const ones = new Array<number>(mark.length).fill(0)
    const counts = new Array<number>(mark.length).fill(0)

    for (let i = 0; i < blocks.length; i++) {
      ones[i % mark.length] += blocks[i]
      counts[i % mark.length] += 1
    }

    const agreed = mark.filter((bit, i) => Number((ones[i] / counts[i]) * 255 > 127) === bit).length

    return agreed / mark.length
  }

  private static bitsOf(bytes: Buffer): number[] {
    return [...bytes].flatMap((byte) => [7, 6, 5, 4, 3, 2, 1, 0].map((shift) => (byte >> shift) & 1))
  }
}
