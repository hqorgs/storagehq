import { describe, expect, it } from 'bun:test'
import {
  buildCdnHqUrl,
  executeMediaTransform,
  generateSampleMediaPng,
  resolveCdnRoute,
  verifyCdnSignature,
} from '../app/Delivery/CdnGatewayService'
import { DEMO_BUCKETS, getStorageOverview } from '../app/Services/StorageCatalogService'
import { renderBucketResidencyMap, renderCdnSavingsSankey, renderImageRgbHistogramSvg, renderStorageTreemap } from '../app/Services/StorageVizService'
import { getSigningKeyState, listCustomDomains, rotateSigningKeyState } from '../app/Support/state-store'
import { roleCan, teamCan } from '../app/Support/team-permissions'

describe('StorageHQ & cdnhq.org zero-ffmpeg media engine', () => {
  it('resolves both subdomain (<alias>.cdnhq.org) and path fallback routes', () => {
    const sub = resolveCdnRoute('media.cdnhq.org', '/editorial/alpine-ridge.png')
    expect(sub).toEqual({ alias: 'media', key: 'editorial/alpine-ridge.png', mode: 'subdomain' })

    const path = resolveCdnRoute('cdnhq.org', '/media/editorial/alpine-ridge.png')
    expect(path).toEqual({ alias: 'media', key: 'editorial/alpine-ridge.png', mode: 'path' })

    const apiPath = resolveCdnRoute('localhost:3580', '/api/cdn/eu-assets/brand/hq-mark.svg')
    expect(apiPath).toEqual({ alias: 'eu-assets', key: 'brand/hq-mark.svg', mode: 'path' })
  })

  it('builds and verifies HMAC-SHA256 signed cdnhq.org URLs', () => {
    const secret = 'test-signing-secret-999'
    const exp = Math.floor(Date.now() / 1000) + 600
    const url = buildCdnHqUrl({
      alias: 'studio',
      key: 'portraits/founder.png',
      params: { w: 640, f: 'webp', q: 80 },
      signingSecret: secret,
      expiresAtUnix: exp,
    })
    const parsed = new URL(url)
    expect(parsed.hostname).toBe('studio.cdnhq.org')
    expect(parsed.searchParams.get('sig')).toBeTruthy()

    const ok = verifyCdnSignature('studio', 'portraits/founder.png', parsed.searchParams, secret)
    expect(ok.valid).toBe(true)

    parsed.searchParams.set('w', '2000')
    const tampered = verifyCdnSignature('studio', 'portraits/founder.png', parsed.searchParams, secret)
    expect(tampered.valid).toBe(false)
  })

  it('executes real pure-TS ts-images transforms with caching and zero ffmpeg', async () => {
    const png = await generateSampleMediaPng(160, 100)
    const params = new URLSearchParams('w=80&h=80&fit=cover&focus=0.5,0.4&f=png&grayscale=1')
    const first = await executeMediaTransform({
      sourceBytes: png,
      etag: 'test-img-1',
      mediaKind: 'image',
      params,
      acceptHeader: 'image/png',
    })
    expect(first.cacheStatus).toBe('MISS')
    expect(first.contentType).toBe('image/png')
    expect(first.headers['x-storagehq-engine']).toBe('ts-images')
    expect(first.headers['x-storagehq-dimensions']).toBe('80x80')

    const second = await executeMediaTransform({
      sourceBytes: png,
      etag: 'test-img-1',
      mediaKind: 'image',
      params,
      acceptHeader: 'image/png',
    })
    expect(second.cacheStatus).toBe('HIT')
  })

  it('executes zero-ffmpeg video waveform SVG and audio WAV peak SVG transforms', async () => {
    const vidWave = await executeMediaTransform({
      sourceBytes: new Uint8Array(128),
      etag: 'vid-1',
      mediaKind: 'video',
      params: new URLSearchParams('waveform=1&samples=48&f=svg'),
    })
    expect(vidWave.contentType).toBe('image/svg+xml')
    expect(new TextDecoder().decode(vidWave.body)).toContain('<svg')

    const audWave = await executeMediaTransform({
      sourceBytes: new Uint8Array(64),
      etag: 'aud-1',
      mediaKind: 'audio',
      params: new URLSearchParams('waveform=1&samples=32&f=svg'),
    })
    expect(audWave.contentType).toBe('image/svg+xml')
    expect(new TextDecoder().decode(audWave.body)).toContain('<svg')
  })

  it('renders bucket residency map, storage treemap, savings Sankey, RGB histogram, and enforces RBAC', async () => {
    const overview = getStorageOverview()
    expect(overview.totals.buckets).toBeGreaterThanOrEqual(5)
    expect(renderBucketResidencyMap(DEMO_BUCKETS)).toContain('<svg')
    expect(renderStorageTreemap(DEMO_BUCKETS)).toContain('<svg')
    expect(renderCdnSavingsSankey()).toContain('<svg')
    const png = await generateSampleMediaPng(64, 48)
    const histSvg = await renderImageRgbHistogramSvg(png)
    expect(histSvg).toContain('<svg')
    expect(roleCan('viewer', 'objects.delete')).toBe(false)
    expect(roleCan('editor', 'cdn.purge')).toBe(true)
    expect(teamCan('cdn.purge')).toBe('team:owner,admin,editor')

    process.env.STORAGEHQ_STATE_DB = ':memory:'
    expect(listCustomDomains().length).toBeGreaterThanOrEqual(1)
    const rotated = rotateSigningKeyState()
    expect(getSigningKeyState().keyId).toBe(rotated.keyId)
  })
})
