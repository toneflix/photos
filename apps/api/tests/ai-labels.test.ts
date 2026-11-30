import { beforeAll, describe, expect, it } from 'vitest'

import { app } from '../src/core/bootstrap'
import { crc32 } from 'node:zlib'
import { readFileSync } from 'node:fs'
import request from 'parasito'
import sharp from 'sharp'
import { seedPlans } from './support/plans'
import { VisibleWatermark } from '../src/app/support/VisibleWatermark'

const AI_SOURCE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'

const plainJpeg = () =>
  sharp({ create: { width: 64, height: 48, channels: 3, background: '#3a6ea5' } })
    .jpeg()
    .toBuffer()

/** A JPEG whose XMP names an AI digital source type, as Google and Midjourney write it. */
const xmpJpeg = () =>
  sharp({ create: { width: 64, height: 48, channels: 3, background: '#3a6ea5' } })
    .withXmp(
      `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
        `<rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="${AI_SOURCE}"/>` +
        `</rdf:RDF></x:xmpmeta>`,
    )
    .jpeg()
    .toBuffer()

/** A JPEG with a Content Credentials store in an APP11 segment whose actions name an AI source. */
const c2paJpeg = async () => {
  const jpeg = await plainJpeg()
  const store = Buffer.from(`JP\u0000\u0000\u0000\u0000\u0000\u0001jumbjumdc2pa\u0000c2pa.actions digitalSourceType ${AI_SOURCE}`, 'latin1')
  const segment = Buffer.alloc(4)

  segment.writeUInt16BE(0xffeb, 0)
  segment.writeUInt16BE(store.length + 2, 2)

  return Buffer.concat([jpeg.subarray(0, 2), segment, store, jpeg.subarray(2)])
}

/** A PNG with the prompt text Stable Diffusion web UIs save beside the image. */
const promptPng = async () => {
  const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#3a6ea5' } })
    .png()
    .toBuffer()

  const body = Buffer.concat([Buffer.from('tEXt'), Buffer.from('parameters\u0000a lighthouse at dusk\nSteps: 30, Sampler: Euler a', 'latin1')])
  const chunk = Buffer.alloc(body.length + 8)

  chunk.writeUInt32BE(body.length - 4, 0)
  body.copy(chunk, 4)
  chunk.writeUInt32BE(crc32(body), body.length + 4)

  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)])
}

describe('AI labels', () => {
  let token = ''

  const api = (method: 'get' | 'put', path: string, body?: Record<string, unknown>, signedIn = true) => {
    const call = request(app)[method](`/api${path}`).set({ Accept: 'application/json' })

    if (signedIn) call.set('Authorization', `Bearer ${token}`)

    return body ? call.send(body) : call
  }

  const upload = async (bytes: Buffer, type: string, fields: Record<string, string> = {}) => {
    const form = new FormData()

    form.append('photo', new Blob([new Uint8Array(bytes)], { type }), `photo.${type.split('/')[1]}`)

    for (const [key, value] of Object.entries(fields)) form.append(key, value)

    const res = await request(app).post('/api/photos').set({ Accept: 'application/json', Authorization: `Bearer ${token}` }).send(form)

    expect(res.status).toBe(201)

    return res.body.data
  }

  beforeAll(async () => {
    seedPlans()

    const register = await request(app)
      .post('/api/auth/register')
      .set({ Accept: 'application/json' })
      .send({ name: 'Label Tester', email: `ai-labels-${Date.now()}@toneflix.test`, password: 'password123' })

    token = register.body.data.token
  })

  it('leaves photos unlabelled when neither the file nor the owner says AI', async () => {
    const photo = await upload(await plainJpeg(), 'image/jpeg')

    expect(photo).toMatchObject({ aiGenerated: false, aiSignal: null })
  })

  it('labels photos the owner says were made with AI', async () => {
    const photo = await upload(await plainJpeg(), 'image/jpeg', { aiGenerated: '1' })

    expect(photo).toMatchObject({ aiGenerated: true, aiSignal: null })
  })

  it('reads Content Credentials, IPTC metadata and generator prompts from the upload', async () => {
    expect(await upload(await c2paJpeg(), 'image/jpeg')).toMatchObject({ aiGenerated: true, aiSignal: 'content-credentials' })
    expect(await upload(await xmpJpeg(), 'image/jpeg')).toMatchObject({ aiGenerated: true, aiSignal: 'metadata' })
    expect(await upload(await promptPng(), 'image/png')).toMatchObject({ aiGenerated: true, aiSignal: 'metadata' })
  })

  it("finds Stable Diffusion's invisible watermark", async () => {
    const marked = readFileSync(new URL('./fixtures/sdxl-watermark.png', import.meta.url))
    const unmarked = await sharp(marked)
      .flop()
      .png()
      .toBuffer()

    expect(await upload(marked, 'image/png')).toMatchObject({ aiGenerated: true, aiSignal: 'watermark' })
    expect(await upload(unmarked, 'image/png')).toMatchObject({ aiGenerated: false, aiSignal: null })
  })

  it("spots an AI tool's visible mark in the corner", async () => {
    const scene = await sharp({ create: { width: 1024, height: 768, channels: 3, background: '#5f7f6a' } })
      .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768"><circle cx="400" cy="300" r="220" fill="#d9c27a"/></svg>') }])
      .png()
      .toBuffer()

    const bar = await sharp(Buffer.from(VisibleWatermark.TEMPLATES.find(({ name }) => name === 'DALL·E')!.image))
      .resize({ width: 60 })
      .png()
      .toBuffer()

    const marked = await sharp(scene)
      .composite([{ input: bar, left: 1024 - 60, top: 768 - 12 }])
      .jpeg()
      .toBuffer()

    expect(await upload(marked, 'image/jpeg')).toMatchObject({ aiGenerated: true, aiSignal: 'visible-mark' })
    expect(await upload(await sharp(scene).jpeg().toBuffer(), 'image/jpeg')).toMatchObject({ aiGenerated: false })
  })

  it('keeps a detected photo labelled even when the upload says otherwise, and lets the owner change it later', async () => {
    const photo = await upload(await xmpJpeg(), 'image/jpeg', { aiGenerated: '0' })
    const cleared = await api('put', `/photos/${photo.id}`, { aiGenerated: false })

    expect(photo.aiGenerated).toBe(true)
    expect(cleared.body.data).toMatchObject({ aiGenerated: false, aiSignal: 'metadata' })
  })

  it('lets Explore hide AI photos or show only them', async () => {
    const caption = `ai-filter-${Date.now()}`
    const made = await upload(await plainJpeg(), 'image/jpeg', { aiGenerated: '1', caption })
    const taken = await upload(await plainJpeg(), 'image/jpeg', { caption })

    await api('put', `/photos/${made.id}`, { visibility: 'public' })
    await api('put', `/photos/${taken.id}`, { visibility: 'public' })

    const ids = async (ai?: string) =>
      (await api('get', `/explore/photos?q=${caption}${ai ? `&ai=${ai}` : ''}`, undefined, false)).body.data.map((photo: { id: string }) => photo.id).sort()

    expect(await ids()).toEqual([made.id, taken.id].sort())
    expect(await ids('hide')).toEqual([taken.id])
    expect(await ids('only')).toEqual([made.id])
  })
})
