import { createHmac, timingSafeEqual } from 'node:crypto'

export interface TransformGuardResult {
  allowed: boolean
  reason?: string
}

export const MAX_IMAGE_DIMENSION = 4096
export const MAX_IMAGE_PIXELS = 16_777_216 // 4096 x 4096
export const MAX_BLUR_SIGMA = 40

/**
 * Validates object keys and bucket aliases against path traversal, null-byte injection,
 * backslash smuggling, control characters, and SSRF scheme injection.
 */
export function validateObjectKey(key: string): { valid: boolean, normalized?: string, reason?: string } {
  if (!key || typeof key !== 'string')
    return { valid: false, reason: 'Object key is required' }
  if (key.length > 1024)
    return { valid: false, reason: 'Object key exceeds 1024 characters' }
  if (/[\x00-\x1F\x7F\\]/.test(key))
    return { valid: false, reason: 'Object key contains illegal control characters or backslashes' }
  if (/^(?:https?:|file:|data:|javascript:|\/\/)/i.test(key.trim()))
    return { valid: false, reason: 'Object key must be a relative bucket path, not a URL' }

  let decoded = key
  try {
    decoded = decodeURIComponent(key)
  }
  catch {
    return { valid: false, reason: 'Malformed percent-encoding in object key' }
  }

  if (/[\x00-\x1F\x7F\\]/.test(decoded))
    return { valid: false, reason: 'Decoded object key contains illegal characters' }

  const segments = decoded.replace(/^\/+/, '').split('/')
  if (segments.some(seg => seg === '..' || seg === '.' || seg.includes('\0')))
    return { valid: false, reason: 'Path traversal segments are forbidden' }

  const normalized = segments.filter(Boolean).join('/')
  if (!normalized)
    return { valid: false, reason: 'Object key resolves to empty path' }

  return { valid: true, normalized }
}

/**
 * Validates bucket alias slugs for `<alias>.cdnhq.org` DNS safety.
 */
export function validateBucketAlias(alias: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(alias)
}

/**
 * Guards against transform query bombs (massive dimensions, excessive blur, invalid focal points)
 * and enforces optional allowedWidths / strict preset-only policies.
 */
export function guardTransformParams(
  params: URLSearchParams,
  policy?: { allowedWidths?: number[], strictPresetsOnly?: boolean, presetApplied?: boolean },
): TransformGuardResult {
  if (policy?.strictPresetsOnly && !policy.presetApplied) {
    const hasCustomOps = ['w', 'h', 'fit', 'blur', 'q', 'grayscale', 'focus'].some(k => params.has(k))
    if (hasCustomOps)
      return { allowed: false, reason: 'Bucket enforces strict named presets (?preset=...) only' }
  }

  const rawW = params.get('w')
  const rawH = params.get('h')
  const w = rawW !== null ? Number(rawW) : undefined
  const h = rawH !== null ? Number(rawH) : undefined

  if (w !== undefined && (!Number.isFinite(w) || w < 1 || w > MAX_IMAGE_DIMENSION))
    return { allowed: false, reason: `Width must be between 1 and ${MAX_IMAGE_DIMENSION}` }
  if (h !== undefined && (!Number.isFinite(h) || h < 1 || h > MAX_IMAGE_DIMENSION))
    return { allowed: false, reason: `Height must be between 1 and ${MAX_IMAGE_DIMENSION}` }
  if (w !== undefined && h !== undefined && w * h > MAX_IMAGE_PIXELS)
    return { allowed: false, reason: `Requested pixel area exceeds ${MAX_IMAGE_PIXELS}` }

  if (w !== undefined && policy?.allowedWidths?.length && !policy.allowedWidths.includes(Math.round(w)))
    return { allowed: false, reason: `Width ${w} is not in bucket allowedWidths (${policy.allowedWidths.join(', ')})` }

  const rawBlur = params.get('blur')
  if (rawBlur !== null) {
    const blur = Number(rawBlur)
    if (!Number.isFinite(blur) || blur < 0 || blur > MAX_BLUR_SIGMA)
      return { allowed: false, reason: `Blur sigma must be between 0 and ${MAX_BLUR_SIGMA}` }
  }

  const rawQ = params.get('q')
  if (rawQ !== null) {
    const q = Number(rawQ)
    if (!Number.isFinite(q) || q < 1 || q > 100)
      return { allowed: false, reason: 'Quality must be between 1 and 100' }
  }

  const rawFocus = params.get('focus')
  if (rawFocus !== null) {
    const parts = rawFocus.split(',').map(Number)
    if (parts.length !== 2 || parts.some(n => !Number.isFinite(n) || n < 0 || n > 1))
      return { allowed: false, reason: 'Focus must be two normalized coordinates x,y in [0, 1]' }
  }

  return { allowed: true }
}

/**
 * Validates outbound webhook URLs against SSRF (blocks localhost, RFC1918, IMDS 169.254.169.254, non-HTTPS).
 */
export function validateWebhookUrl(rawUrl: string): { valid: boolean, reason?: string } {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  }
  catch {
    return { valid: false, reason: 'Invalid URL syntax' }
  }
  if (parsed.protocol !== 'https:')
    return { valid: false, reason: 'Webhook URL must use https://' }
  if (parsed.username || parsed.password)
    return { valid: false, reason: 'Credentials in webhook URL are forbidden' }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    host === 'localhost'
    || host === '0.0.0.0'
    || host === '::1'
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || /^127\./.test(host)
    || /^10\./.test(host)
    || /^192\.168\./.test(host)
    || /^169\.254\./.test(host)
    || /^172\.(?:1[6-9]|2\d|3[01])\./.test(host)
    || /^fc00:|^fe80:|^fd/i.test(host)
  ) {
    return { valid: false, reason: 'Private, loopback, and metadata webhook targets are blocked (SSRF guard)' }
  }

  return { valid: true }
}

/**
 * Signs & verifies Standard Webhooks v2 payloads (`X-StorageHQ-Timestamp` + `X-StorageHQ-Signature-256`)
 * using constant-time HMAC-SHA256 with a 300-second replay window.
 */
export function signStorageWebhook(rawBody: string, secret: string, timestampSec = Math.floor(Date.now() / 1000)): { timestamp: string, signature: string } {
  const ts = String(timestampSec)
  const mac = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex')
  return { timestamp: ts, signature: `sha256=${mac}` }
}

export function verifyStorageWebhook(
  rawBody: string,
  timestampHeader: string,
  signatureHeader: string,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  const ts = Number(timestampHeader)
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > 300)
    return false
  const expected = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex')
  const provided = signatureHeader.replace(/^sha256=/i, '').trim()
  if (provided.length !== expected.length || !/^[0-9a-f]+$/i.test(provided))
    return false
  return timingSafeEqual(Buffer.from(provided.toLowerCase()), Buffer.from(expected))
}
