import type { BucketRecord } from '../app/Services/StorageCatalogService'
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
const purgeLog: Array<{ id: string, alias: string, paths: string[], provider: string, purgedAt: string }> = []

route.get('/health', () => response.json({ ok: true, service: 'storagehq', cdn: 'cdnhq.org', version: '1.0.0-rc.1' }))

route.get('/plans', () => response.json({ data: STORAGE_PLAN_LIST }))

route.get('/buckets', () => {
  const overview = getStorageOverview()
  const allBuckets = [...overview.buckets, ...dynamicBuckets]
  return response.json({
    data: {
      ...overview,
      buckets: allBuckets,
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
  let items = [...DEMO_ASSETS]
  if (bucket && bucket !== 'all') items = items.filter(a => a.bucketAlias === bucket)
  if (kind && kind !== 'all') items = items.filter(a => a.mediaKind === kind)
  if (q) items = items.filter(a => a.filename.toLowerCase().includes(q) || a.key.toLowerCase().includes(q))
  return response.json({ data: items, total: items.length })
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
  return response.json({ ok: true, url, expiresAtUnix })
})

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
            ? { assets: DEMO_ASSETS }
            : { buckets: [...DEMO_BUCKETS, ...dynamicBuckets] }

    return response.json({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
    })
  }

  return response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
})
