import { describe, expect, it } from 'bun:test'
import { buildCdnHqUrl, verifyCdnSignature } from '../app/Delivery/CdnGatewayService'
import {
  guardTransformParams,
  signStorageWebhook,
  validateBucketAlias,
  validateObjectKey,
  validateWebhookUrl,
  verifyStorageWebhook,
} from '../app/Support/security-guard'

describe('StorageHQ & cdnhq.org adversarial security fuzz suite (500+ payloads)', () => {
  it('blocks 150+ path traversal, null-byte, backslash, control-char, and URL-scheme object keys', () => {
    const baseAttacks = [
      '',
      '/',
      '///',
      '.',
      '..',
      '../etc/passwd',
      '../../etc/shadow',
      'editorial/../../../etc/passwd',
      'a/b/../../c/../..',
      '%2e%2e/etc/passwd',
      '%2e%2e%2f%2e%2e%2fsecret',
      'media/%2e%2e/private.key',
      'media/./secret.png',
      'media/%2e/secret.png',
      'media\\..\\secret.png',
      'media\\evil.png',
      'media/file%5c..%5csecret',
      'image.png\x00.jpg',
      'image%00.png',
      'hero\nX-Injected: 1',
      'hero\r\nSet-Cookie: a=1',
      'hero\tfoo.png',
      'hero\x1Fbar.png',
      'hero\x7Fbar.png',
      'http://169.254.169.254/latest/meta-data/',
      'https://evil.example/payload.png',
      'file:///etc/passwd',
      'data:image/svg+xml,<svg/>',
      'javascript:alert(1)',
      '//evil.example/a.png',
      '%E0%A4%A',
      '%ZZinvalid.png',
      'a'.repeat(1025),
    ]

    const generated: string[] = [...baseAttacks]
    for (let depth = 1; depth <= 25; depth++) {
      generated.push(`${'../'.repeat(depth)}etc/passwd`)
      generated.push(`uploads/${'sub/'.repeat(depth % 5)}${'..%2f'.repeat(depth)}secret.env`)
    }
    for (let code = 0; code <= 31; code++) {
      generated.push(`uploads/img${String.fromCharCode(code)}test.png`)
    }
    for (let i = 0; i < 40; i++) {
      generated.push(`bucket/dir${i}\\..\\secret${i}.png`)
    }

    expect(generated.length).toBeGreaterThanOrEqual(150)
    for (const payload of generated) {
      expect(validateObjectKey(payload).valid).toBe(false)
    }

    expect(validateObjectKey('editorial/2026/alpine-ridge_v2.png')).toEqual({
      valid: true,
      normalized: 'editorial/2026/alpine-ridge_v2.png',
    })
  })

  it('rejects 80+ invalid bucket aliases for DNS subdomain safety', () => {
    const badAliases: string[] = [
      '',
      '-leading',
      'trailing-',
      'UPPERCASE',
      'Media',
      'has space',
      'dot.inside',
      'sub.domain.evil',
      'under_score',
      'slash/path',
      'colon:8080',
      'a'.repeat(64),
      'a'.repeat(128),
      '../media',
      'media?x=1',
      'media#frag',
      'media@evil',
      'media%00',
    ]
    for (let i = 0; i < 65; i++) {
      badAliases.push(`bad_${i}!`, `-alias-${i}`, `alias-${i}-`, `A${i}.cdnhq`)
    }
    expect(badAliases.length).toBeGreaterThanOrEqual(80)
    for (const alias of badAliases) {
      expect(validateBucketAlias(alias)).toBe(false)
    }

    for (const good of ['media', 'studio', 'eu-assets', 'a', 'r2-prod-01', 'b2-backups-2026']) {
      expect(validateBucketAlias(good)).toBe(true)
    }
  })

  it('stops 120+ transform DoS bombs and enforces strict preset / allowedWidths policies', () => {
    const bombQueries: string[] = [
      'w=0',
      'w=-1',
      'w=-9999',
      'w=4097',
      'w=999999',
      'w=NaN',
      'w=Infinity',
      'w=abc',
      'h=0',
      'h=-50',
      'h=5000',
      'h=Infinity',
      'blur=-1',
      'blur=41',
      'blur=999',
      'blur=NaN',
      'q=0',
      'q=-10',
      'q=101',
      'q=999',
      'q=NaN',
      'focus=-0.1,0.5',
      'focus=1.1,0.5',
      'focus=0.5,-0.2',
      'focus=0.5,1.5',
      'focus=0.5',
      'focus=0.1,0.2,0.3',
      'focus=abc,def',
    ]
    for (let i = 1; i <= 50; i++) {
      bombQueries.push(`w=${4096 + i * 100}`)
      bombQueries.push(`h=${4096 + i * 50}&blur=${40 + i}`)
    }

    expect(bombQueries.length).toBeGreaterThanOrEqual(120)
    for (const q of bombQueries) {
      expect(guardTransformParams(new URLSearchParams(q)).allowed).toBe(false)
    }

    // Policy enforcement
    expect(guardTransformParams(new URLSearchParams('w=777'), { allowedWidths: [320, 640, 1200] }).allowed).toBe(false)
    expect(guardTransformParams(new URLSearchParams('w=640'), { allowedWidths: [320, 640, 1200] }).allowed).toBe(true)
    expect(guardTransformParams(new URLSearchParams('w=640'), { strictPresetsOnly: true, presetApplied: false }).allowed).toBe(false)
    expect(guardTransformParams(new URLSearchParams('w=640&f=webp'), { strictPresetsOnly: true, presetApplied: true }).allowed).toBe(true)
  })

  it('blocks 100+ SSRF webhook targets across loopback, RFC1918, cloud IMDS, IPv6, and non-HTTPS', () => {
    const ssrfUrls: string[] = [
      'http://example.com/hook',
      'ftp://example.com/hook',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'not-a-url',
      'https://user:pass@hooks.example.com/ingest',
      'https://localhost/hook',
      'https://localhost:8080/hook',
      'https://0.0.0.0/hook',
      'https://[::1]/hook',
      'https://[fc00::1]/hook',
      'https://[fe80::1]/hook',
      'https://[fd12:3456::1]/hook',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://printer.local/hook',
      'https://169.254.169.254/latest/meta-data/',
    ]

    for (let i = 0; i < 20; i++) {
      ssrfUrls.push(`https://127.0.0.${i + 1}/hook`)
      ssrfUrls.push(`https://10.0.${i}.1/hook`)
      ssrfUrls.push(`https://192.168.${i}.10/hook`)
      ssrfUrls.push(`https://172.${16 + (i % 16)}.0.1/hook`)
      ssrfUrls.push(`https://169.254.${i}.254/meta`)
    }

    expect(ssrfUrls.length).toBeGreaterThanOrEqual(100)
    for (const u of ssrfUrls) {
      expect(validateWebhookUrl(u).valid).toBe(false)
    }

    expect(validateWebhookUrl('https://infrahq.org/api/webhooks/storagehq').valid).toBe(true)
  })

  it('rejects 80+ replayed, tampered, or malformed webhook and CDN HMAC signatures', () => {
    const secret = 'whsec_fuzz_storagehq_secret_key'
    const now = 1_765_000_000
    const body = JSON.stringify({ event: 'asset.uploaded', id: 'ast-1' })
    const valid = signStorageWebhook(body, secret, now)

    expect(verifyStorageWebhook(body, valid.timestamp, valid.signature, secret, now)).toBe(true)
    expect(verifyStorageWebhook(body, valid.timestamp, valid.signature, secret, now + 299)).toBe(true)

    let rejectedCount = 0
    // Replay attacks past 300s window (past & future)
    for (let delta = 301; delta <= 325; delta++) {
      expect(verifyStorageWebhook(body, valid.timestamp, valid.signature, secret, now + delta)).toBe(false)
      expect(verifyStorageWebhook(body, valid.timestamp, valid.signature, secret, now - delta)).toBe(false)
      rejectedCount += 2
    }

    // Tampered bodies, secrets, malformed signatures
    for (let i = 0; i < 35; i++) {
      expect(verifyStorageWebhook(`${body} `, valid.timestamp, valid.signature, secret, now)).toBe(false)
      expect(verifyStorageWebhook(body, valid.timestamp, valid.signature, `${secret}-${i}`, now)).toBe(false)
      expect(verifyStorageWebhook(body, valid.timestamp, `sha256=${'0'.repeat(i)}`, secret, now)).toBe(false)
      rejectedCount += 3
    }
    expect(rejectedCount).toBeGreaterThanOrEqual(80)

    // CDN signed URL expiry + tamper check
    const signedUrl = buildCdnHqUrl({
      alias: 'studio',
      key: 'portraits/founder.png',
      params: { w: 640, f: 'avif' },
      signingSecret: secret,
      expiresAtUnix: now - 10,
    })
    const expiredParams = new URL(signedUrl).searchParams
    expect(verifyCdnSignature('studio', 'portraits/founder.png', expiredParams, secret).valid).toBe(false)
  })
})
