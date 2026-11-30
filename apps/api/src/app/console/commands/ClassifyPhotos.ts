import { Command } from '@h3ravel/musket'
import { Photo } from '@app/models/Photo'

/** Reads public photos' originals again for AI signals and labels the ones that have them. */
export class ClassifyPhotosCommand extends Command {
  signature = `photos:classify
    {--a|all : Check every photo, private ones too}
    {--b|batch=100 : How many photos to load at a time}
  `

  description = 'Check stored photos for AI signals and label them'

  async handle() {
    const query = this.option('all') ? Photo.query() : Photo.scope('public')
    const counts = { checked: 0, labelled: 0, failed: 0 }

    await query.chunkById(Math.max(1, Number(this.option('batch')) || 100), async (photos) => {
      for (const photo of photos.all()) {
        const signal = await photo.classify().catch(() => undefined)

        counts.checked++
        if (signal === undefined) counts.failed++
        else if (signal) counts.labelled++
      }

      this.info(`Checked ${counts.checked} photos…`)
    })

    this.success(`Checked ${counts.checked} photos. ${counts.labelled} carry AI signals and ${counts.failed} could not be read.`)
  }
}
