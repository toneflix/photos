import sharp, { type Metadata, type Sharp } from 'sharp'

export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

/**
 * A visible mark an AI tool stamps on its images. `image` is SVG markup of the mark on the
 * background it is matched against; `sizes` is the smallest and largest width of the mark as a
 * share of the image's shorter side, and `area` how far into the corner it is looked for.
 */
export interface MarkTemplate {
  name: string
  image: string
  corner: Corner
  sizes: [number, number]
  area: number
  /** Lowest match score, from -1 to 1, counted as the mark. */
  threshold: number
}

interface Raster {
  data: Float64Array
  width: number
  height: number
}

/**
 * Looks for the visible marks AI tools put in a corner of their images, by sliding each template
 * over that corner at a few sizes and scoring the fit with normalised cross-correlation.
 * Cropping or painting over the mark hides it, so a match only suggests the label.
 */
export class VisibleWatermark {
  /** Width in pixels a template is compared at. */
  static readonly COMPARE_WIDTH = 24

  /** Sizes tried between a template's smallest and largest. */
  static readonly STEPS = 6

  static readonly TEMPLATES: MarkTemplate[] = [
    {
      name: 'Gemini',
      image:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#808080"/>' +
        '<path d="M32 4C33.5 20 44 30.5 60 32C44 33.5 33.5 44 32 60C30.5 44 20 33.5 4 32C20 30.5 30.5 20 32 4Z" fill="#fff"/></svg>',
      corner: 'bottom-right',
      sizes: [0.025, 0.09],
      area: 0.2,
      threshold: 0.9,
    },
    {
      name: 'DALL·E',
      image:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 16"><rect width="16" height="16" fill="#ffff66"/>' +
        '<rect x="16" width="16" height="16" fill="#42ffff"/><rect x="32" width="16" height="16" fill="#51da4c"/>' +
        '<rect x="48" width="16" height="16" fill="#ff6e3c"/><rect x="64" width="16" height="16" fill="#3c46ff"/></svg>',
      corner: 'bottom-right',
      sizes: [0.06, 0.1],
      area: 0.12,
      threshold: 0.85,
    },
  ]

  constructor(
    readonly bytes: Buffer,
    readonly templates: MarkTemplate[] = VisibleWatermark.TEMPLATES,
  ) {}

  /** The name of the first mark found, or null. Files that can't be read have none. */
  async found(): Promise<string | null> {
    const { width = 0, height = 0, autoOrient } = await sharp(this.bytes)
      .metadata()
      .catch(() => ({}) as Metadata)

    const upright = autoOrient ?? { width, height }

    if (!upright.width || !upright.height) return null

    for (const template of this.templates) {
      if (await this.matches(template, upright.width, upright.height).catch(() => false)) return template.name
    }

    return null
  }

  private async matches(template: MarkTemplate, width: number, height: number): Promise<boolean> {
    const shorter = Math.min(width, height)
    const side = Math.min(shorter, Math.round(shorter * template.area))
    const left = template.corner.endsWith('left') ? 0 : width - side
    const top = template.corner.startsWith('top') ? 0 : height - side
    const [smallest, largest] = template.sizes
    const mark = await VisibleWatermark.raster(sharp(Buffer.from(template.image)).resize({ width: VisibleWatermark.COMPARE_WIDTH }))

    for (let step = 0; step < VisibleWatermark.STEPS; step++) {
      const size = smallest * Math.pow(largest / smallest, step / (VisibleWatermark.STEPS - 1)) * shorter
      const scale = VisibleWatermark.COMPARE_WIDTH / size

      if (scale * side < VisibleWatermark.COMPARE_WIDTH) continue

      const corner = await VisibleWatermark.raster(
        sharp(this.bytes)
          .autoOrient()
          .extract({ left, top, width: side, height: side })
          .resize({ width: Math.round(side * scale), height: Math.round(side * scale) }),
      )

      if (VisibleWatermark.bestScore(corner, mark) >= template.threshold) return true
    }

    return false
  }

  /** The highest normalised cross-correlation of `mark` at any place in `area`, averaged over the colour channels that vary in the mark. */
  private static bestScore(area: Raster, mark: Raster): number {
    const count = mark.width * mark.height
    const channels = [0, 1, 2].map((channel) => {
      const values = Array.from({ length: count }, (_, i) => mark.data[i * 3 + channel])
      const mean = values.reduce((sum, value) => sum + value, 0) / count
      const centred = values.map((value) => value - mean)
      const spread = Math.sqrt(centred.reduce((sum, value) => sum + value * value, 0))

      return { centred, spread }
    })
    const varied = channels.map((channel, index) => ({ ...channel, index })).filter(({ spread }) => spread > 1e-6)
    let best = -1

    if (!varied.length) return best

    for (let y = 0; y + mark.height <= area.height; y++) {
      for (let x = 0; x + mark.width <= area.width; x++) {
        let score = 0

        for (const { centred, spread, index } of varied) {
          let sum = 0
          let squares = 0
          let product = 0

          for (let my = 0; my < mark.height; my++) {
            for (let mx = 0; mx < mark.width; mx++) {
              const value = area.data[((y + my) * area.width + x + mx) * 3 + index]

              sum += value
              squares += value * value
              product += value * centred[my * mark.width + mx]
            }
          }

          const deviation = Math.sqrt(Math.max(0, squares - (sum * sum) / count))

          score += deviation > 1e-6 ? product / (deviation * spread) : 0
        }

        best = Math.max(best, score / varied.length)
      }
    }

    return best
  }

  private static async raster(image: Sharp): Promise<Raster> {
    const { data, info } = await image
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true })

    return { data: Float64Array.from(data), width: info.width, height: info.height }
  }
}
