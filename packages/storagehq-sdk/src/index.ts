import { createHmac, timingSafeEqual } from 'node:crypto'

export interface StorageHQClientOptions {
  apiBaseUrl?: string
  cdnDomain?: string
  apiKey?: string
  signingSecret?: string
  fetch?: typeof fetch
}

export interface MediaTransformParams {
  preset?: string
  w?: number
  h?: number
  fit?: 'cover' | 'contain' | 'inside' | 'fill'
  focus?: string
  f?: 'auto' | 'avif' | 'webp' | 'jpeg' | 'png' | 'svg' | 'hls' | 'woff2'
  q?: number
  dpr?: number
  blur?: number
  grayscale?: 1 | 0
  poster?: 1
  at?: number
  waveform?: 1
  samples?: number
  optimize?: 1
}

export class StorageHQClient {
  private readonly apiBaseUrl: string
  private readonly cdnDomain: string
  private readonly apiKey: string
  private readonly signingSecret: string
  private readonly fetchImpl: typeof fetch

  constructor(options: StorageHQClientOptions = {}) {
    this.apiBaseUrl = (options.apiBaseUrl || 'https://storagehq.org').replace(/\/+$/, '')
    this.cdnDomain = (options.cdnDomain || 'cdnhq.org').replace(/^https?:\/\//, '').replace(/\/+$/, '')
    this.apiKey = options.apiKey || ''
    this.signingSecret = options.signingSecret || ''
    this.fetchImpl = options.fetch || globalThis.fetch
  }

  url(alias: string, key: string, params: MediaTransformParams = {}, options: { subdomain?: boolean, customDomain?: string } = {}): string {
    const cleanKey = key.replace(/^\/+/, '')
    const host = options.customDomain
      ? options.customDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')
      : options.subdomain === false
        ? this.cdnDomain
        : `${alias}.${this.cdnDomain}`
    const path = options.subdomain === false && !options.customDomain ? `/${alias}/${cleanKey}` : `/${cleanKey}`
    const qs = new URLSearchParams()
    for (const k of Object.keys(params).sort()) {
      const v = (params as Record<string, unknown>)[k]
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
    }
    const query = qs.toString()
    return `https://${host}${path}${query ? `?${query}` : ''}`
  }

  signedUrl(alias: string, key: string, params: MediaTransformParams = {}, ttlSeconds = 3600): string {
    if (!this.signingSecret)
      throw new Error('signingSecret is required to build HMAC-SHA256 signed cdnhq.org URLs')
    const exp = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds)
    const qs = new URLSearchParams()
    for (const k of Object.keys(params).sort()) {
      const v = (params as Record<string, unknown>)[k]
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
    }
    qs.set('exp', String(exp))
    qs.sort()
    const cleanKey = key.replace(/^\/+/, '')
    const sig = createHmac('sha256', this.signingSecret)
      .update(`/${alias}/${cleanKey}?${qs.toString()}`)
      .digest('base64url')
    qs.set('sig', sig)
    return `https://${alias}.${this.cdnDomain}/${cleanKey}?${qs.toString()}`
  }

  pictureHtml(alias: string, key: string, options: { alt: string, widths?: number[], quality?: number, sizes?: string }): string {
    const widths = options.widths || [320, 640, 1200]
    const q = options.quality ?? 82
    const sizes = options.sizes || '100vw'
    const avif = widths.map(w => `${this.url(alias, key, { w, f: 'avif', q })} ${w}w`).join(', ')
    const webp = widths.map(w => `${this.url(alias, key, { w, f: 'webp', q })} ${w}w`).join(', ')
    const fallback = this.url(alias, key, { w: widths[widths.length - 1], f: 'auto', q })
    return `<picture><source type="image/avif" srcset="${avif}" sizes="${sizes}" /><source type="image/webp" srcset="${webp}" sizes="${sizes}" /><img src="${fallback}" alt="${options.alt.replace(/"/g, '&quot;')}" loading="lazy" decoding="async" /></picture>`
  }

  async purge(alias: string, paths: string[] = ['/*']): Promise<{ ok: boolean, data?: any }> {
    const res = await this.fetchImpl(`${this.apiBaseUrl}/api/cdn/purge`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ alias, paths }),
    })
    return res.json() as Promise<{ ok: boolean, data?: any }>
  }

  async listBuckets(): Promise<any> {
    const res = await this.fetchImpl(`${this.apiBaseUrl}/api/buckets`, {
      headers: this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {},
    })
    return res.json()
  }

  async listPresets(): Promise<any> {
    const res = await this.fetchImpl(`${this.apiBaseUrl}/api/presets`, {
      headers: this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {},
    })
    return res.json()
  }

  static verifyWebhookSignature(rawBody: string, timestampHeader: string, signatureHeader: string, secret: string, nowSec = Math.floor(Date.now() / 1000)): boolean {
    const ts = Number(timestampHeader)
    if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300)
      return false
    const expected = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex')
    const provided = signatureHeader.replace(/^sha256=/i, '').trim()
    if (provided.length !== expected.length || !/^[0-9a-f]+$/i.test(provided))
      return false
    return timingSafeEqual(Buffer.from(provided.toLowerCase()), Buffer.from(expected))
  }
}
