import { describe, expect, it } from 'bun:test'
import {
  buildCdnHqUrl,
  executeMediaTransform,
  generateSampleMediaPng,
  resolveCdnRoute,
  verifyCdnSignature,
} from '../app/Delivery/CdnGatewayService'
import { inspectImageBuffer } from '../app/Services/MediaInspectorService'
import { generateResponsiveCodegen } from '../app/Services/ResponsiveCodegenService'
import { DEMO_BUCKETS, getStorageOverview } from '../app/Services/StorageCatalogService'
import { renderBucketResidencyMap, renderCdnSavingsSankey, renderImageRgbHistogramSvg, renderStorageTreemap } from '../app/Services/StorageVizService'
import { signStorageWebhook } from '../app/Support/security-guard'
import {
  appendAuditLog,
  deleteTransformPreset,
  getBucketPolicy,
  getSigningKeyState,
  getTransformPreset,
  listAuditLogs,
  listBucketPolicies,
  listCustomDomains,
  listStorageWebhooks,
  listTransformPresets,
  rotateSigningKeyState,
  upsertBucketPolicy,
  upsertTransformPreset,
} from '../app/Support/state-store'
import { roleCan, teamCan } from '../app/Support/team-permissions'
import { StorageHQClient } from '../packages/storagehq-sdk/src/index'
import { verifyHqWebhookReplay } from '../routes/hq-provision'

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

  it('inspects image buffers via ts-images for 5-swatch palette, WCAG contrast, aspect ratio, and privacy audit', async () => {
    const png = await generateSampleMediaPng(160, 100)
    const report = await inspectImageBuffer(png)
    expect(report.width).toBe(160)
    expect(report.height).toBe(100)
    expect(report.aspectRatio).toBe('8:5')
    expect(report.palette.length).toBeGreaterThanOrEqual(1)
    expect(report.palette[0]!.hex).toMatch(/^#[0-9a-f]{6}$/)
    expect(report.palette[0]!.wcagContrastRatio).toBeGreaterThan(1)
    expect(['#ffffff', '#0f172a']).toContain(report.palette[0]!.recommendedTextColor)
    expect(report.privacyAudit.exifStrippedOnEdge).toBe(true)
    expect(report.privacyAudit.gpsMetadataRemoved).toBe(true)
  })

  it('generates responsive AVIF/WebP/fallback codegen snippets for HTML, STX, Next.js, Vue, and curl', () => {
    const out = generateResponsiveCodegen({
      alias: 'media',
      key: 'editorial/alpine-ridge.png',
      widths: [320, 640, 1280],
      quality: 84,
      alt: 'Alpine ridge',
    })
    expect(out.primaryUrl).toContain('https://media.cdnhq.org/editorial/alpine-ridge.png')
    expect(out.avifSrcset).toContain('f=avif')
    expect(out.webpSrcset).toContain('f=webp')
    expect(out.snippets.htmlPicture).toContain('<picture>')
    expect(out.snippets.stx).toContain('<CdnImage')
    expect(out.snippets.nextjsLoader).toContain('cdnhqLoader')
    expect(out.snippets.vue).toContain('<template>')
    expect(out.snippets.curl).toContain('curl -sI')
  })

  it('builds URLs, HMAC signed URLs, picture HTML, and verifies webhooks with @storagehq/sdk', () => {
    const secret = 'sdk-signing-secret-123'
    const client = new StorageHQClient({ signingSecret: secret })

    const subUrl = client.url('media', '/hero.png', { preset: 'og-card', f: 'auto' })
    expect(subUrl).toBe('https://media.cdnhq.org/hero.png?f=auto&preset=og-card')

    const pathUrl = client.url('media', 'hero.png', { w: 800 }, { subdomain: false })
    expect(pathUrl).toBe('https://cdnhq.org/media/hero.png?w=800')

    const signed = client.signedUrl('studio', 'portraits/founder.png', { w: 640, f: 'webp' }, 300)
    const verified = verifyCdnSignature('studio', 'portraits/founder.png', new URL(signed).searchParams, secret)
    expect(verified.valid).toBe(true)

    const pic = client.pictureHtml('media', 'hero.png', { alt: 'Hero', widths: [400, 800] })
    expect(pic).toContain('image/avif')
    expect(pic).toContain('400w')

    const now = 1_765_000_000
    const body = '{"event":"asset.uploaded"}'
    const signedWh = signStorageWebhook(body, secret, now)
    expect(StorageHQClient.verifyWebhookSignature(body, signedWh.timestamp, signedWh.signature, secret, now)).toBe(true)
    expect(verifyHqWebhookReplay(body, signedWh.timestamp, signedWh.signature, secret, now)).toBe(true)
  })

  it('persists presets, bucket policies, webhooks, audit logs, maps/charts, and enforces RBAC', async () => {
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

    // Presets CRUD
    expect(listTransformPresets().length).toBeGreaterThanOrEqual(5)
    upsertTransformPreset({
      slug: 'social-square',
      name: 'Social Square',
      description: '1080x1080 square card',
      width: 1080,
      height: 1080,
      fit: 'cover',
      format: 'auto',
      quality: 84,
      createdAt: new Date().toISOString(),
    })
    expect(getTransformPreset('social-square')?.width).toBe(1080)
    expect(deleteTransformPreset('social-square')).toBe(true)

    // Bucket policies
    expect(listBucketPolicies().length).toBeGreaterThanOrEqual(2)
    upsertBucketPolicy({
      alias: 'eu-assets',
      corsOrigins: ['https://stacksjs.com'],
      corsMethods: ['GET', 'HEAD'],
      cacheTtlSeconds: 604_800,
      strictPresetsOnly: true,
      allowedWidths: [320, 640, 1200],
      hotlinkAllowlist: ['stacksjs.com'],
      malwareQuarantine: true,
      signedUrlsRequired: false,
      updatedAt: new Date().toISOString(),
    })
    expect(getBucketPolicy('eu-assets')?.strictPresetsOnly).toBe(true)

    // Webhooks & Audit logs
    expect(listStorageWebhooks().length).toBeGreaterThanOrEqual(1)
    const aud = appendAuditLog({
      actor: 'test-runner',
      action: 'preset.created',
      target: 'social-square',
      detail: 'Verified SQLite audit trail',
    })
    expect(listAuditLogs(10).some(a => a.id === aud.id)).toBe(true)
  })
})
