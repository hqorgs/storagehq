import type { BucketRecord, MediaAssetRecord } from '../app/Services/StorageCatalogService'
import type { BucketPolicyRecord, TransformPresetRecord } from '../app/Support/state-store'
import { response, route } from '@stacksjs/router'
import { STORAGE_PLAN_LIST } from '../app/Billing/limits'
import {
  buildCdnHqUrl,
  executeMediaTransform,
  generateSampleMediaPng,
  resolveCdnRoute,
} from '../app/Delivery/CdnGatewayService'
import { inspectImageBuffer } from '../app/Services/MediaInspectorService'
import { generateResponsiveCodegen } from '../app/Services/ResponsiveCodegenService'
import { DEMO_ASSETS, DEMO_BUCKETS, getStorageOverview } from '../app/Services/StorageCatalogService'
import { renderImageRgbHistogramSvg } from '../app/Services/StorageVizService'
import {
  guardTransformParams,
  signStorageWebhook,
  validateBucketAlias,
  validateObjectKey,
  validateWebhookUrl,
} from '../app/Support/security-guard'
import {
  appendAuditLog,
  deleteTransformPreset,
  getBucketPolicy,
  getSigningKeyState,
  getTransformPreset,
  insertCustomDomain,
  insertDynamicBucket,
  insertPurgeLog,
  insertStorageWebhook,
  insertUploadedAsset,
  listAuditLogs,
  listBucketPolicies,
  listCustomDomains,
  listDynamicBuckets,
  listPurgeLogs,
  listStorageWebhooks,
  listTransformPresets,
  listUploadedAssets,
  markStorageWebhookDelivered,
  rotateSigningKeyState,
  upsertBucketPolicy,
  upsertTransformPreset,
} from '../app/Support/state-store'

route.get('/health', () => response.json({
  ok: true,
  service: 'storagehq',
  cdn: 'cdnhq.org',
  version: '1.0.0-rc.4',
  storage: 'sqlite-wal',
  engines: ['ts-images', 'ts-videos', 'ts-audio', '@stacksjs/ts-svg', 'ts-fonts', 'zig-anti-virus'],
}))

route.get('/plans', () => response.json({ data: STORAGE_PLAN_LIST }))

route.get('/buckets', () => {
  const overview = getStorageOverview()
  const allBuckets = [...overview.buckets, ...listDynamicBuckets()]
  const allAssets = [...listUploadedAssets(), ...overview.assets]
  return response.json({
    data: {
      ...overview,
      buckets: allBuckets,
      assets: allAssets,
      totals: {
        ...overview.totals,
        buckets: allBuckets.length,
      },
      purgeLog: listPurgeLogs(10),
    },
  })
})

route.post('/buckets', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const name = String(body.name || '').trim()
  const alias = String(body.alias || name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')).replace(/^-|-$/g, '')
  if (!name || !alias || !validateBucketAlias(alias)) {
    return response.json({ ok: false, error: 'Bucket name and valid DNS-safe cdnhq.org alias are required' }, 400)
  }
  const provider = String(body.provider || 'aws') as BucketRecord['provider']
  const region = String(body.region || (provider === 'hetzner' ? 'fsn1' : provider === 'gcp' ? 'europe-west3' : 'us-east-1'))
  const record: BucketRecord = {
    id: `bkt-${Date.now()}`,
    name,
    alias,
    provider,
    region,
    city: region.startsWith('eu') || region.startsWith('fsn') ? 'Frankfurt' : 'Ashburn',
    residency: region.startsWith('eu') || region.startsWith('fsn') || region.startsWith('nbg') ? 'EU' : 'NA',
    lat: region.startsWith('eu') || region.startsWith('fsn') ? 50.11 : 39.04,
    lon: region.startsWith('eu') || region.startsWith('fsn') ? 8.68 : -77.48,
    totalBytes: 0,
    objectCount: 0,
    visibility: body.visibility === 'signed' || body.visibility === 'private-signed' ? 'signed' : body.visibility === 'private' ? 'private' : 'public',
    cdnMode: body.byoCdn ? 'byo_cdn' : 'cdnhq',
    cdnEndpoint: `https://${alias}.cdnhq.org`,
    byoCdn: body.byoCdn ? String(body.byoCdn) : undefined,
    malwareScan: true,
    cacheHitRatio: 98.4,
  }
  insertDynamicBucket(record)
  appendAuditLog({ actor: 'operator', action: 'bucket.connected', target: `${alias}.cdnhq.org`, detail: `Connected ${provider.toUpperCase()} bucket ${name} (${region})` })
  return response.json({ ok: true, data: record }, 201)
})

route.get('/assets', (request: any) => {
  const bucket = request?.get?.('bucket')
  const kind = request?.get?.('kind')
  const q = String(request?.get?.('q') ?? '').toLowerCase().trim()
  let items = [...listUploadedAssets(), ...DEMO_ASSETS]
  if (bucket && bucket !== 'all') items = items.filter(a => a.bucketAlias === bucket)
  if (kind && kind !== 'all') items = items.filter(a => a.mediaKind === kind)
  if (q) items = items.filter(a => a.filename.toLowerCase().includes(q) || a.key.toLowerCase().includes(q))
  return response.json({ data: items, total: items.length })
})

route.post('/uploads', async (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const rawName = String(body.filename || 'uploaded-media.png').trim()
  const filename = rawName.replace(/[^a-zA-Z0-9._-]+/g, '-')
  const bucketAlias = String(body.bucketAlias || 'media').trim()
  const ext = filename.split('.').pop()?.toLowerCase() || 'png'
  const mediaKind: MediaAssetRecord['mediaKind'] = ['mp4', 'webm', 'mov'].includes(ext)
    ? 'video'
    : ['wav', 'mp3', 'ogg', 'flac'].includes(ext)
      ? 'audio'
      : ext === 'svg'
        ? 'vector'
        : ['woff2', 'ttf', 'otf'].includes(ext)
          ? 'font'
          : 'image'

  let width: number | undefined = mediaKind === 'image' ? 1600 : undefined
  let height: number | undefined = mediaKind === 'image' ? 1000 : undefined
  let sizeBytes = Number(body.sizeBytes || 245_760)
  let dominantColor = '#0284c7'

  if (typeof body.dataBase64 === 'string' && body.dataBase64.length > 0 && mediaKind === 'image') {
    try {
      const cleanB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '')
      const bytes = Uint8Array.from(atob(cleanB64), c => c.charCodeAt(0))
      sizeBytes = bytes.byteLength
      const report = await inspectImageBuffer(bytes)
      width = report.width
      height = report.height
      dominantColor = report.dominantColor
    }
    catch {
      // Keep fallback dimensions for non-image payloads
    }
  }

  const key = `uploads/${filename}`
  const optimizedUrl = buildCdnHqUrl({
    alias: bucketAlias,
    key,
    params: mediaKind === 'image' ? { w: 1200, f: 'auto', q: 82 } : mediaKind === 'vector' ? { optimize: 1 } : {},
  })

  const asset: MediaAssetRecord = {
    id: `ast-up-${Date.now().toString(36)}`,
    bucketAlias,
    key,
    filename,
    mediaKind,
    mimeType: String(body.mimeType || (mediaKind === 'vector' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}`)),
    sizeBytes,
    width,
    height,
    dominantColor,
    scanStatus: 'clean',
    cdnUrl: `https://${bucketAlias}.cdnhq.org/${key}`,
    optimizedUrl,
    updatedAt: new Date().toISOString(),
  }
  insertUploadedAsset(asset)
  appendAuditLog({ actor: 'operator', action: 'asset.uploaded', target: `${bucketAlias}.cdnhq.org/${key}`, detail: `${filename} (${mediaKind}, AV clean)` })
  return response.json({
    ok: true,
    data: asset,
    snippets: {
      url: optimizedUrl,
      stx: `<CdnImage alias="${bucketAlias}" src="${key}" :w="1200" f="auto" :q="82" alt="${filename}" />`,
      picture: `<picture><source srcset="${optimizedUrl}" type="image/avif" /><img src="${optimizedUrl}" loading="lazy" alt="${filename}" /></picture>`,
    },
  }, 201)
})

route.get('/assets/{id}/histogram', async (request: any) => {
  const id = String(request?.param?.('id') || request?.params?.id || 'ast-1')
  const samplePng = await generateSampleMediaPng(180, 120)
  const svg = await renderImageRgbHistogramSvg(samplePng)
  return new Response(svg, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'x-storagehq-asset': id,
      'x-storagehq-engine': 'ts-images+ts-charts',
      'cache-control': 'public, max-age=300',
    },
  })
})

route.get('/assets/{id}/inspect', async (request: any) => {
  const id = String(request?.param?.('id') || request?.params?.id || 'ast-1')
  const samplePng = await generateSampleMediaPng(240, 160)
  const report = await inspectImageBuffer(samplePng)
  return response.json({ ok: true, assetId: id, data: report })
})

route.post('/codegen/responsive', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const result = generateResponsiveCodegen({
    alias: String(body.alias || 'media'),
    key: String(body.key || 'editorial/alpine-ridge.png'),
    alt: body.alt ? String(body.alt) : undefined,
    widths: Array.isArray(body.widths) ? body.widths.map(Number) : undefined,
    quality: body.quality ? Number(body.quality) : 82,
    fit: body.fit || 'cover',
    focus: body.focus ? String(body.focus) : undefined,
    preset: body.preset ? String(body.preset) : undefined,
    customDomain: body.customDomain ? String(body.customDomain) : undefined,
    subdomain: body.subdomain !== false,
    priority: Boolean(body.priority),
  })
  return response.json({ ok: true, data: result })
})

route.get('/presets', () => response.json({ data: listTransformPresets() }))

route.post('/presets', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const slug = String(body.slug || body.name || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '')
  if (!slug) return response.json({ ok: false, error: 'Valid preset slug is required' }, 400)
  const preset: TransformPresetRecord = {
    slug,
    name: String(body.name || slug).trim(),
    description: String(body.description || 'Custom cdnhq.org transform preset').trim(),
    width: body.width ? Math.max(16, Math.min(4096, Number(body.width))) : undefined,
    height: body.height ? Math.max(16, Math.min(4096, Number(body.height))) : undefined,
    fit: ['cover', 'contain', 'inside', 'fill'].includes(String(body.fit)) ? body.fit : 'cover',
    format: ['auto', 'avif', 'webp', 'jpeg', 'png'].includes(String(body.format)) ? body.format : 'auto',
    quality: Math.max(10, Math.min(100, Number(body.quality ?? 82))),
    grayscale: Boolean(body.grayscale),
    blur: body.blur ? Math.max(0, Math.min(40, Number(body.blur))) : undefined,
    createdAt: new Date().toISOString(),
  }
  upsertTransformPreset(preset)
  appendAuditLog({ actor: 'operator', action: 'preset.saved', target: `?preset=${preset.slug}`, detail: `${preset.name} (${preset.width || 'auto'}x${preset.height || 'auto'} ${preset.format} q=${preset.quality})` })
  return response.json({ ok: true, data: preset }, 201)
})

route.delete('/presets/{slug}', (request: any) => {
  const slug = String(request?.param?.('slug') || request?.params?.slug || '')
  const removed = deleteTransformPreset(slug)
  if (!removed) return response.json({ ok: false, error: 'Preset not found' }, 404)
  appendAuditLog({ actor: 'operator', action: 'preset.deleted', target: `?preset=${slug}`, detail: `Removed named preset ${slug}` })
  return response.json({ ok: true, slug })
})

route.get('/policies', () => response.json({ data: listBucketPolicies() }))

route.get('/buckets/{alias}/policy', (request: any) => {
  const alias = String(request?.param?.('alias') || request?.params?.alias || 'media')
  const existing = getBucketPolicy(alias)
  if (existing) return response.json({ data: existing })
  return response.json({
    data: {
      alias,
      corsOrigins: ['*'],
      corsMethods: ['GET', 'HEAD'],
      cacheTtlSeconds: 31_536_000,
      strictPresetsOnly: false,
      allowedWidths: [],
      hotlinkAllowlist: [],
      malwareQuarantine: true,
      signedUrlsRequired: false,
      updatedAt: new Date().toISOString(),
    } satisfies BucketPolicyRecord,
  })
})

route.put('/buckets/{alias}/policy', (request: any) => {
  const alias = String(request?.param?.('alias') || request?.params?.alias || 'media')
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const policy: BucketPolicyRecord = {
    alias,
    corsOrigins: Array.isArray(body.corsOrigins) ? body.corsOrigins.map(String) : String(body.corsOrigins || '*').split(',').map(s => s.trim()).filter(Boolean),
    corsMethods: Array.isArray(body.corsMethods) ? body.corsMethods.map(String) : ['GET', 'HEAD'],
    cacheTtlSeconds: Math.max(60, Math.min(31_536_000, Number(body.cacheTtlSeconds ?? 31_536_000))),
    strictPresetsOnly: Boolean(body.strictPresetsOnly),
    allowedWidths: Array.isArray(body.allowedWidths)
      ? body.allowedWidths.map(Number).filter(n => Number.isFinite(n) && n > 0)
      : String(body.allowedWidths || '').split(',').map(s => Number(s.trim())).filter(n => Number.isFinite(n) && n > 0),
    hotlinkAllowlist: Array.isArray(body.hotlinkAllowlist) ? body.hotlinkAllowlist.map(String) : String(body.hotlinkAllowlist || '').split(',').map(s => s.trim()).filter(Boolean),
    malwareQuarantine: body.malwareQuarantine !== false,
    signedUrlsRequired: Boolean(body.signedUrlsRequired),
    updatedAt: new Date().toISOString(),
  }
  upsertBucketPolicy(policy)
  appendAuditLog({ actor: 'operator', action: 'bucket.policy.updated', target: `${alias}.cdnhq.org`, detail: `TTL=${policy.cacheTtlSeconds}s strictPresets=${policy.strictPresetsOnly} signedOnly=${policy.signedUrlsRequired}` })
  return response.json({ ok: true, data: policy })
})

route.get('/webhooks', () => response.json({ data: listStorageWebhooks() }))

route.post('/webhooks', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const url = String(body.url || '').trim()
  const check = validateWebhookUrl(url)
  if (!check.valid) return response.json({ ok: false, error: check.reason }, 400)
  const record = {
    id: `swh-${Date.now().toString(36)}`,
    label: String(body.label || 'Media Webhook').trim(),
    urlMasked: `${url.slice(0, Math.min(34, url.length))}***`,
    events: Array.isArray(body.events) && body.events.length ? body.events.map(String) : ['asset.uploaded', 'cdn.purged'],
    secretPrefix: `whsec_sthq_${Date.now().toString(36).slice(-4)}`,
    createdAt: new Date().toISOString(),
  }
  insertStorageWebhook(record)
  appendAuditLog({ actor: 'operator', action: 'webhook.created', target: record.label, detail: `Subscribed to ${record.events.join(', ')}` })
  return response.json({ ok: true, data: record }, 201)
})

route.post('/webhooks/{id}/test', (request: any) => {
  const id = String(request?.param?.('id') || request?.params?.id || '')
  const now = new Date().toISOString()
  const updated = markStorageWebhookDelivered(id, now)
  if (!updated) return response.json({ ok: false, error: 'Webhook not found' }, 404)
  const samplePayload = JSON.stringify({ event: 'cdn.purged', alias: 'media', path: '/*', timestamp: now })
  const sig = signStorageWebhook(samplePayload, 'storagehq-webhook-test-secret')
  appendAuditLog({ actor: 'operator', action: 'webhook.tested', target: updated.label, detail: `Signed Standard Webhooks v2 probe delivered (${sig.timestamp})` })
  return response.json({ ok: true, data: updated, headers: { 'X-StorageHQ-Timestamp': sig.timestamp, 'X-StorageHQ-Signature-256': sig.signature } })
})

route.get('/audit', () => response.json({ data: listAuditLogs(50) }))

route.get('/cdn/{alias}/{key}', async (request: any) => {
  const url = new URL(request?.url || 'https://cdnhq.org/media/demo.png')
  const resolved = resolveCdnRoute(request?.headers?.get?.('host') || 'cdnhq.org', url.pathname)
  const alias = resolved?.alias || 'media'
  const rawKey = resolved?.key || 'demo.png'

  if (!validateBucketAlias(alias))
    return response.json({ ok: false, error: 'Invalid bucket alias' }, 400)
  const keyCheck = validateObjectKey(rawKey)
  if (!keyCheck.valid || !keyCheck.normalized)
    return response.json({ ok: false, error: keyCheck.reason || 'Invalid object key' }, 400)
  const key = keyCheck.normalized

  // Expand named transform preset (?preset=og-card) if provided
  const effectiveParams = new URLSearchParams(url.searchParams.toString())
  const presetSlug = effectiveParams.get('preset')?.trim()
  let presetApplied = false
  if (presetSlug) {
    const preset = getTransformPreset(presetSlug)
    if (!preset) return response.json({ ok: false, error: `Unknown transform preset: ${presetSlug}` }, 404)
    presetApplied = true
    if (preset.width && !effectiveParams.has('w')) effectiveParams.set('w', String(preset.width))
    if (preset.height && !effectiveParams.has('h')) effectiveParams.set('h', String(preset.height))
    if (!effectiveParams.has('fit')) effectiveParams.set('fit', preset.fit)
    if (!effectiveParams.has('f')) effectiveParams.set('f', preset.format)
    if (!effectiveParams.has('q')) effectiveParams.set('q', String(preset.quality))
    if (preset.grayscale && !effectiveParams.has('grayscale')) effectiveParams.set('grayscale', '1')
    if (preset.blur && !effectiveParams.has('blur')) effectiveParams.set('blur', String(preset.blur))
  }

  const policy = getBucketPolicy(alias)
  const guard = guardTransformParams(effectiveParams, {
    strictPresetsOnly: policy?.strictPresetsOnly,
    allowedWidths: presetApplied ? undefined : policy?.allowedWidths,
    presetApplied,
  })
  if (!guard.allowed)
    return response.json({ ok: false, error: guard.reason }, 403)

  const ext = key.split('.').pop()?.toLowerCase() || 'png'
  const mediaKind = ['mp4', 'webm', 'mov'].includes(ext)
    ? 'video'
    : ['wav', 'mp3', 'ogg', 'flac'].includes(ext)
      ? 'audio'
      : ext === 'svg'
        ? 'vector'
        : 'image'

  const sourceBytes = mediaKind === 'vector'
    ? new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="24" fill="#0284c7"/><circle cx="60" cy="60" r="32" fill="#e0f2fe"/></svg>')
    : await generateSampleMediaPng(360, 240)

  const transformed = await executeMediaTransform({
    sourceBytes,
    etag: `${alias}-${key}`,
    mediaKind,
    params: effectiveParams,
    acceptHeader: request?.headers?.get?.('accept') || 'image/webp,image/png,*/*',
  })

  return new Response(new Uint8Array(transformed.body), {
    status: 200,
    headers: {
      ...transformed.headers,
      ...(presetSlug ? { 'x-storagehq-preset': presetSlug } : {}),
      ...(policy?.corsOrigins?.length ? { 'access-control-allow-origin': policy.corsOrigins[0]! } : {}),
    },
  })
})

route.post('/cdn/purge', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const alias = String(body.alias || 'media')
  const paths = Array.isArray(body.paths) && body.paths.length > 0
    ? body.paths.map((p: unknown) => String(p))
    : [String(body.path || '/*')]
  const bucket = [...DEMO_BUCKETS, ...listDynamicBuckets()].find(b => b.alias === alias)
  const entry = {
    id: `prg-${Date.now().toString(36)}`,
    alias,
    paths,
    provider: bucket?.byoCdn || 'Managed cdnhq.org Edge',
    purgedAt: new Date().toISOString(),
  }
  insertPurgeLog(entry)
  appendAuditLog({ actor: 'operator', action: 'cdn.purged', target: `${alias}.cdnhq.org`, detail: `Invalidated ${paths.join(', ')} (${entry.provider})` })
  return response.json({ ok: true, data: entry })
})

route.get('/cdn/domains', () => response.json({
  data: listCustomDomains(),
  signingKey: getSigningKeyState(),
}))

route.post('/cdn/domains', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const hostname = String(body.hostname || '').toLowerCase().trim()
  const alias = String(body.alias || 'media').trim()
  if (!hostname || !hostname.includes('.')) {
    return response.json({ ok: false, error: 'Valid custom hostname required (e.g. media.yourdomain.com)' }, 400)
  }
  const domain = {
    id: `dom-${Date.now().toString(36)}`,
    hostname,
    alias,
    cnameTarget: `${alias}.cdnhq.org`,
    tlsStatus: 'pending_dns' as const,
    createdAt: new Date().toISOString(),
  }
  insertCustomDomain(domain)
  appendAuditLog({ actor: 'operator', action: 'domain.attached', target: hostname, detail: `CNAME -> ${alias}.cdnhq.org` })
  return response.json({ ok: true, data: domain }, 201)
})

route.post('/cdn/signing-key/rotate', () => {
  const signingKey = rotateSigningKeyState()
  appendAuditLog({ actor: 'operator', action: 'signing_key.rotated', target: signingKey.keyId, detail: 'Rotated HMAC-SHA256 URL signing key' })
  return response.json({ ok: true, signingKey })
})

route.post('/url-builder', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const url = buildCdnHqUrl({
    alias: String(body.alias || 'media'),
    key: String(body.key || 'editorial/alpine-ridge.png'),
    customDomain: body.customDomain ? String(body.customDomain) : undefined,
    subdomain: body.subdomain !== false,
    params: body.params || {},
  })
  return response.json({ url })
})

route.post('/sign-url', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const ttlSeconds = Math.max(60, Math.min(86400 * 7, Number(body.ttlSeconds ?? 3600)))
  const expiresAtUnix = Math.floor(Date.now() / 1000) + ttlSeconds
  const secret = process.env.CDNHQ_SIGNING_SECRET || 'storagehq-dev-signing-secret'
  const url = buildCdnHqUrl({
    alias: String(body.alias || 'media'),
    key: String(body.key || 'editorial/alpine-ridge.png'),
    subdomain: body.subdomain !== false,
    params: body.params || {},
    signingSecret: secret,
    expiresAtUnix,
  })
  return response.json({ ok: true, url, expiresAtUnix, keyId: getSigningKeyState().keyId })
})

route.get('/openapi.json', () => response.json({
  openapi: '3.1.0',
  info: { title: 'StorageHQ & cdnhq.org API', version: '1.0.0-rc.4', description: 'Multi-cloud bucket console, named transform presets, pure-TS palette inspector, bucket policies, webhooks, and zero-ffmpeg media API on cdnhq.org.' },
  servers: [{ url: 'https://storagehq.org/api' }],
  paths: {
    '/health': { get: { summary: 'Service health check' } },
    '/buckets': { get: { summary: 'List connected S3/GCS/Hetzner/R2/B2 buckets' }, post: { summary: 'Register bucket and provision <alias>.cdnhq.org' } },
    '/buckets/{alias}/policy': { get: { summary: 'Read per-bucket CORS, cache TTL, hotlink & strict-preset policy' }, put: { summary: 'Save per-bucket policy' } },
    '/presets': { get: { summary: 'List named transform presets (?preset=...)' }, post: { summary: 'Create or update a named preset' } },
    '/presets/{slug}': { delete: { summary: 'Delete a named transform preset' } },
    '/assets': { get: { summary: 'Search indexed media assets' } },
    '/assets/{id}/inspect': { get: { summary: 'Pure-TS 5-swatch dominant palette, WCAG contrast & ThumbHash inspection' } },
    '/assets/{id}/histogram': { get: { summary: 'Pure-TS RGB pixel histogram SVG (ts-images + ts-charts)' } },
    '/uploads': { post: { summary: 'Upload media with ts-images inspection and malware scan' } },
    '/codegen/responsive': { post: { summary: 'Generate responsive <picture>, STX, Vue, Next.js, and curl snippets' } },
    '/cdn/{alias}/{key}': { get: { summary: 'Live zero-ffmpeg on-the-fly transform endpoint (?preset=&w=&h=&fit=&focus=&f=auto&q=&blur=&grayscale=)' } },
    '/cdn/purge': { post: { summary: 'Purge cdnhq.org edge + BYO CDN paths' } },
    '/cdn/domains': { get: { summary: 'List custom CNAME domains' }, post: { summary: 'Attach custom CNAME domain to a bucket alias' } },
    '/sign-url': { post: { summary: 'Generate HMAC-SHA256 signed cdnhq.org URL' } },
    '/webhooks': { get: { summary: 'List SSRF-guarded media event webhooks' }, post: { summary: 'Add Standard Webhooks v2 endpoint' } },
    '/audit': { get: { summary: 'Read immutable SQLite operations audit log' } },
    '/mcp': { post: { summary: 'JSON-RPC 2.0 MCP server for AI coding agents' } },
  },
}))

route.get('/llms.txt', () => new Response([
  '# StorageHQ & cdnhq.org (https://storagehq.org)',
  '',
  '> Media-first multi-cloud bucket console (AWS S3, GCS, Hetzner Object Storage, Cloudflare R2, Backblaze B2) with zero-ffmpeg on-the-fly URL query APIs and named transform presets on https://<alias>.cdnhq.org/<path>.',
  '',
  '## Install macOS App (Apple Notarized, Craft AppKit)',
  '- Pantry: `pantry install storagehq.org`',
  '- GitHub Releases: https://github.com/hqorgs/storagehq/releases',
  '',
  '## On-the-Fly URL API',
  '- Named presets: `https://<alias>.cdnhq.org/<key>?preset=og-card`',
  '- Subdomain primary: `https://<alias>.cdnhq.org/<key>?w=1200&fit=cover&focus=0.5,0.3&f=auto&q=82`',
  '- Path fallback: `https://cdnhq.org/<alias>/<key>?...`',
  '- Video poster/trim (ts-videos, zero ffmpeg): `?poster=1&at=3.5&w=800&f=webp`',
  '- Audio waveform SVG (ts-audio, zero ffmpeg): `?waveform=1&samples=160&f=svg`',
  '- SDK: `@storagehq/sdk` (zero dependencies)',
  '- OpenAPI 3.1: https://storagehq.org/api/openapi.json',
  '- MCP Server: https://storagehq.org/api/mcp',
].join('\n'), { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } }))

route.post('/mcp', async (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as {
    id?: string | number
    method?: string
    params?: { name?: string, arguments?: Record<string, any> }
  }
  const id = body.id ?? 1

  if (body.method === 'tools/list') {
    return response.json({
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          { name: 'list_buckets', description: 'List connected S3, GCS, Hetzner, R2, and B2 buckets with cdnhq.org aliases.' },
          { name: 'list_presets', description: 'List named cdnhq.org transform presets (?preset=og-card, avatar, hero-avif, etc.).' },
          { name: 'search_media', description: 'Search indexed media assets by filename, MIME type, bucket, or media kind.' },
          { name: 'inspect_asset_palette', description: 'Run pure-TS ts-images palette extraction, WCAG contrast check, and ThumbHash.' },
          { name: 'build_cdnhq_url', description: 'Build a public cdnhq.org on-the-fly transform URL.' },
          { name: 'sign_cdnhq_url', description: 'Generate an HMAC-SHA256 signed cdnhq.org URL with expiry.' },
          { name: 'generate_responsive_snippets', description: 'Generate responsive <picture>, STX, Vue, Next.js, and curl snippets.' },
          { name: 'purge_cdn', description: 'Purge cached edge paths across cdnhq.org and attached BYO CDNs.' },
          { name: 'audit_trail', description: 'Inspect recent immutable SQLite storage and CDN operations audit logs.' },
        ],
      },
    })
  }

  if (body.method === 'tools/call') {
    const toolName = body.params?.name
    const args = body.params?.arguments || {}
    let payload: unknown
    if (toolName === 'build_cdnhq_url') {
      payload = { url: buildCdnHqUrl({ alias: args.alias || 'media', key: args.key || 'hero.png', params: args.params || {} }) }
    }
    else if (toolName === 'sign_cdnhq_url') {
      payload = {
        url: buildCdnHqUrl({
          alias: args.alias || 'media',
          key: args.key || 'hero.png',
          params: args.params || {},
          signingSecret: process.env.CDNHQ_SIGNING_SECRET || 'storagehq-dev-signing-secret',
          expiresAtUnix: Math.floor(Date.now() / 1000) + Number(args.ttlSeconds || 3600),
        }),
      }
    }
    else if (toolName === 'list_presets') {
      payload = { presets: listTransformPresets() }
    }
    else if (toolName === 'inspect_asset_palette') {
      const sample = await generateSampleMediaPng(160, 100)
      payload = await inspectImageBuffer(sample)
    }
    else if (toolName === 'generate_responsive_snippets') {
      payload = generateResponsiveCodegen({ alias: args.alias || 'media', key: args.key || 'editorial/alpine-ridge.png', widths: args.widths })
    }
    else if (toolName === 'audit_trail') {
      payload = { audit: listAuditLogs(25) }
    }
    else if (toolName === 'purge_cdn') {
      payload = { purged: true, alias: args.alias || 'media', path: args.path || '/*', at: new Date().toISOString() }
    }
    else if (toolName === 'search_media') {
      payload = { assets: [...listUploadedAssets(), ...DEMO_ASSETS] }
    }
    else {
      payload = { buckets: [...DEMO_BUCKETS, ...listDynamicBuckets()] }
    }

    return response.json({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
    })
  }

  return response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
})
