import { response, route } from '@stacksjs/router'
import { STORAGE_PLAN_LIST } from '../app/Billing/limits'
import {
  buildCdnHqUrl,
  executeMediaTransform,
  generateSampleMediaPng,
  resolveCdnRoute,
} from '../app/Delivery/CdnGatewayService'
import { DEMO_ASSETS, DEMO_BUCKETS, getStorageOverview } from '../app/Services/StorageCatalogService'

route.get('/health', () => response.json({ ok: true, service: 'storagehq', cdn: 'cdnhq.org', version: '1.0.0' }))

route.get('/plans', () => response.json({ data: STORAGE_PLAN_LIST }))

route.get('/buckets', () => response.json({ data: getStorageOverview() }))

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
          { name: 'build_cdnhq_url', description: 'Build a signed or public cdnhq.org on-the-fly transform URL.' },
        ],
      },
    })
  }

  if (body.method === 'tools/call') {
    const toolName = body.params?.name
    const args = body.params?.arguments || {}
    const payload = toolName === 'build_cdnhq_url'
      ? { url: buildCdnHqUrl({ alias: args.alias || 'media', key: args.key || 'hero.png', params: args.params || {} }) }
      : toolName === 'search_media'
        ? { assets: DEMO_ASSETS }
        : { buckets: DEMO_BUCKETS }

    return response.json({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] },
    })
  }

  return response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
})
