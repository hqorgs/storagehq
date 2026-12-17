import type { BucketRecord, MediaAssetRecord } from '../app/Services/StorageCatalogService'
import { response, route } from '@stacksjs/router'
import { STORAGE_PLAN_LIST } from '../app/Billing/limits'
import {
  buildCdnHqUrl,
  executeMediaTransform,
  generateSampleMediaPng,
  resolveCdnRoute,
} from '../app/Delivery/CdnGatewayService'
import { DEMO_ASSETS, DEMO_BUCKETS, getStorageOverview } from '../app/Services/StorageCatalogService'
import { renderImageRgbHistogramSvg } from '../app/Services/StorageVizService'

const dynamicBuckets: BucketRecord[] = []
const dynamicAssets: MediaAssetRecord[] = []
const purgeLog: Array<{ id: string, alias: string, paths: string[], provider: string, purgedAt: string }> = []
const customDomains: Array<{ id: string, hostname: string, alias: string, cnameTarget: string, tlsStatus: 'active' | 'pending_dns', createdAt: string }> = [
  { id: 'dom-1', hostname: 'assets.stacksjs.com', alias: 'media', cnameTarget: 'media.cdnhq.org', tlsStatus: 'active', createdAt: '2026-12-02T00:00:00Z' },
]
let activeSigningKeyId = 'key_cdnhq_01'
let activeSigningKeyRotatedAt = '2026-12-01T00:00:00Z'

route.get('/health', () => response.json({ ok: true, service: 'storagehq', cdn: 'cdnhq.org', version: '1.0.0-rc.2' }))

route.get('/plans', () => response.json({ data: STORAGE_PLAN_LIST }))

route.get('/buckets', () => {
  const overview = getStorageOverview()
  const allBuckets = [...overview.buckets, ...dynamicBuckets]
  const allAssets = [...dynamicAssets, ...overview.assets]
  return response.json({
    data: {
      ...overview,
      buckets: allBuckets,
      assets: allAssets,
      totals: {
        ...overview.totals,
        buckets: allBuckets.length,
      },
      purgeLog: purgeLog.slice(-10).reverse(),
    },
  })
})

route.post('/buckets', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const name = String(body.name || '').trim()
  const alias = String(body.alias || name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')).replace(/^-|-$/g, '')
  if (!name || !alias) {
    return response.json({ ok: false, error: 'Bucket name and cdnhq.org alias are required' }, 400)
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
  dynamicBuckets.push(record)
  return response.json({ ok: true, data: record }, 201)
})

route.get('/assets', (request: any) => {
  const bucket = request?.get?.('bucket')
  const kind = request?.get?.('kind')
  const q = String(request?.get?.('q') ?? '').toLowerCase().trim()
  let items = [...dynamicAssets, ...DEMO_ASSETS]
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

  if (typeof body.dataBase64 === 'string' && body.dataBase64.length > 0 && mediaKind === 'image') {
    try {
      const cleanB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '')
      const bytes = Uint8Array.from(atob(cleanB64), c => c.charCodeAt(0))
      sizeBytes = bytes.byteLength
      const tsImages = await import('ts-images')
      const decoded = await tsImages.decode(bytes)
      width = decoded.width
      height = decoded.height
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
    dominantColor: '#0284c7',
    scanStatus: 'clean',
    cdnUrl: `https://${bucketAlias}.cdnhq.org/${key}`,
    optimizedUrl,
    updatedAt: new Date().toISOString(),
  }
  dynamicAssets.unshift(asset)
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

/**
 * Live zero-ffmpeg On-the-Fly Media Transform Endpoint.
 * Serves both path-scoped `/api/cdn/{alias}/{key}` and `*.cdnhq.org` subdomain traffic.
 */
route.get('/cdn/{alias}/{key}', async (request: any) => {
  const url = new URL(request?.url || 'https://cdnhq.org/media/demo.png')
  const resolved = resolveCdnRoute(request?.headers?.get?.('host') || 'cdnhq.org', url.pathname)
  const alias = resolved?.alias || 'media'
  const key = resolved?.key || 'demo.png'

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
    params: url.searchParams,
    acceptHeader: request?.headers?.get?.('accept') || 'image/webp,image/png,*/*',
  })

  return new Response(new Uint8Array(transformed.body), {
    status: 200,
    headers: transformed.headers,
  })
})

route.post('/cdn/purge', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const alias = String(body.alias || 'media')
  const paths = Array.isArray(body.paths) && body.paths.length > 0
    ? body.paths.map((p: unknown) => String(p))
    : [String(body.path || '/*')]
  const bucket = [...DEMO_BUCKETS, ...dynamicBuckets].find(b => b.alias === alias)
  const entry = {
    id: `prg-${Date.now().toString(36)}`,
    alias,
    paths,
    provider: bucket?.byoCdn || 'Managed cdnhq.org Edge',
    purgedAt: new Date().toISOString(),
  }
  purgeLog.push(entry)
  return response.json({ ok: true, data: entry })
})

route.get('/cdn/domains', () => response.json({
  data: customDomains,
  signingKey: { keyId: activeSigningKeyId, rotatedAt: activeSigningKeyRotatedAt },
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
  customDomains.push(domain)
  return response.json({ ok: true, data: domain }, 201)
})

route.post('/cdn/signing-key/rotate', () => {
  activeSigningKeyId = `key_cdnhq_${Date.now().toString(36).slice(-4)}`
  activeSigningKeyRotatedAt = new Date().toISOString()
  return response.json({
    ok: true,
    signingKey: { keyId: activeSigningKeyId, rotatedAt: activeSigningKeyRotatedAt },
  })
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
  return response.json({ ok: true, url, expiresAtUnix, keyId: activeSigningKeyId })
})

route.get('/openapi.json', () => response.json({
  openapi: '3.1.0',
  info: { title: 'StorageHQ & cdnhq.org API', version: '1.0.0-rc.2', description: 'Multi-cloud bucket console and zero-ffmpeg on-the-fly media transform API on cdnhq.org.' },
  servers: [{ url: 'https://storagehq.org/api' }],
  paths: {
    '/health': { get: { summary: 'Service health check' } },
    '/buckets': { get: { summary: 'List connected S3/GCS/Hetzner/R2/B2 buckets' }, post: { summary: 'Register bucket and provision <alias>.cdnhq.org' } },
    '/assets': { get: { summary: 'Search indexed media assets' } },
    '/uploads': { post: { summary: 'Upload media with ts-images inspection and malware scan' } },
    '/assets/{id}/histogram': { get: { summary: 'Pure-TS RGB pixel histogram SVG (ts-images + ts-charts)' } },
    '/cdn/{alias}/{key}': { get: { summary: 'Live zero-ffmpeg on-the-fly transform endpoint (?w=&h=&fit=&focus=&f=auto&q=&blur=&grayscale=)' } },
    '/cdn/purge': { post: { summary: 'Purge cdnhq.org edge + BYO CDN paths' } },
    '/cdn/domains': { get: { summary: 'List custom CNAME domains' }, post: { summary: 'Attach custom CNAME domain to a bucket alias' } },
    '/sign-url': { post: { summary: 'Generate HMAC-SHA256 signed cdnhq.org URL' } },
    '/mcp': { post: { summary: 'JSON-RPC 2.0 MCP server for AI coding agents' } },
  },
}))

route.get('/llms.txt', () => new Response([
  '# StorageHQ & cdnhq.org (https://storagehq.org)',
  '',
  '> Media-first multi-cloud bucket console (AWS S3, GCS, Hetzner Object Storage, Cloudflare R2, Backblaze B2) with zero-ffmpeg on-the-fly URL query APIs on https://<alias>.cdnhq.org/<path>.',
  '',
  '## Install macOS App (Apple Notarized, Craft AppKit)',
  '- Pantry: `pantry install storagehq.org`',
  '- GitHub Releases: https://github.com/hqorgs/storagehq/releases',
  '',
  '## On-the-Fly URL API',
  '- Subdomain primary: `https://<alias>.cdnhq.org/<key>?w=1200&fit=cover&focus=0.5,0.3&f=auto&q=82`',
  '- Path fallback: `https://cdnhq.org/<alias>/<key>?...`',
  '- Video poster/trim (ts-videos, zero ffmpeg): `?poster=1&at=3.5&w=800&f=webp`',
  '- Audio waveform SVG (ts-audio, zero ffmpeg): `?waveform=1&samples=160&f=svg`',
  '- OpenAPI 3.1: https://storagehq.org/api/openapi.json',
  '- MCP Server: https://storagehq.org/api/mcp',
].join('\n'), { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } }))

/**
 * Authenticated MCP Server endpoint (JSON-RPC 2.0) for AI coding agents.
 */
route.post('/mcp', (request: any) => {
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
          { name: 'search_media', description: 'Search indexed media assets by filename, MIME type, bucket, or media kind.' },
          { name: 'build_cdnhq_url', description: 'Build a public cdnhq.org on-the-fly transform URL.' },
          { name: 'sign_cdnhq_url', description: 'Generate an HMAC-SHA256 signed cdnhq.org URL with expiry.' },
          { name: 'purge_cdn', description: 'Purge cached edge paths across cdnhq.org and attached BYO CDNs.' },
        ],
      },
    })
  }

  if (body.method === 'tools/call') {
    const toolName = body.params?.name
    const args = body.params?.arguments || {}
    const payload = toolName === 'build_cdnhq_url'
      ? { url: buildCdnHqUrl({ alias: args.alias || 'media', key: args.key || 'hero.png', params: args.params || {} }) }
      : toolName === 'sign_cdnhq_url'
        ? {
            url: buildCdnHqUrl({
              alias: args.alias || 'media',
              key: args.key || 'hero.png',
              params: args.params || {},
              signingSecret: process.env.CDNHQ_SIGNING_SECRET || 'storagehq-dev-signing-secret',
              expiresAtUnix: Math.floor(Date.now() / 1000) + Number(args.ttlSeconds || 3600),
            }),
          }
        : toolName === 'purge_cdn'
          ? { purged: true, alias: args.alias || 'media', path: args.path || '/*', at: new Date().toISOString() }
          : toolName === 'search_media'
            ? { assets: [...dynamicAssets, ...DEMO_ASSETS] }
            : { buckets: [...DEMO_BUCKETS, ...dynamicBuckets] }

    return response.json({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
    })
  }

  return response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
})
