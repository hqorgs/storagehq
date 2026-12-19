import type { BucketRecord, MediaAssetRecord } from '../Services/StorageCatalogService'
import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export interface CustomDomainRecord {
  id: string
  hostname: string
  alias: string
  cnameTarget: string
  tlsStatus: 'active' | 'pending_dns'
  createdAt: string
}

export interface PurgeLogRecord {
  id: string
  alias: string
  paths: string[]
  provider: string
  purgedAt: string
}

export interface TransformPresetRecord {
  slug: string
  name: string
  description: string
  width?: number
  height?: number
  fit: 'cover' | 'contain' | 'inside' | 'fill'
  format: 'auto' | 'avif' | 'webp' | 'jpeg' | 'png'
  quality: number
  grayscale?: boolean
  blur?: number
  createdAt: string
}

export interface BucketPolicyRecord {
  alias: string
  corsOrigins: string[]
  corsMethods: string[]
  cacheTtlSeconds: number
  strictPresetsOnly: boolean
  allowedWidths: number[]
  hotlinkAllowlist: string[]
  malwareQuarantine: boolean
  signedUrlsRequired: boolean
  updatedAt: string
}

export interface StorageWebhookRecord {
  id: string
  label: string
  urlMasked: string
  events: string[]
  secretPrefix: string
  lastDeliveredAt?: string
  createdAt: string
}

export interface AuditLogRecord {
  id: string
  actor: string
  action: string
  target: string
  detail: string
  createdAt: string
}

let dbInstance: Database | null = null

function getDb(): Database {
  if (dbInstance) return dbInstance
  const dbPath = process.env.STORAGEHQ_STATE_DB || resolve(process.cwd(), 'database', 'storagehq-state.sqlite')
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS custom_buckets (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS uploaded_assets (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS custom_domains (
      id TEXT PRIMARY KEY,
      hostname TEXT NOT NULL,
      alias TEXT NOT NULL,
      cname_target TEXT NOT NULL,
      tls_status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS purge_logs (
      id TEXT PRIMARY KEY,
      alias TEXT NOT NULL,
      paths_json TEXT NOT NULL,
      provider TEXT NOT NULL,
      purged_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kv_meta (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS transform_presets (
      slug TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bucket_policies (
      alias TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS storage_webhooks (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `)

  const domCount = (db.query('SELECT COUNT(*) as c FROM custom_domains').get() as { c: number }).c
  if (domCount === 0) {
    db.prepare('INSERT INTO custom_domains (id, hostname, alias, cname_target, tls_status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('dom-1', 'assets.stacksjs.com', 'media', 'media.cdnhq.org', 'active', '2026-12-02T00:00:00Z')
  }

  const presetCount = (db.query('SELECT COUNT(*) as c FROM transform_presets').get() as { c: number }).c
  if (presetCount === 0) {
    const defaults: TransformPresetRecord[] = [
      { slug: 'og-card', name: 'OpenGraph Card', description: 'Social preview card 1200x630 smart-cropped in AVIF/WebP', width: 1200, height: 630, fit: 'cover', format: 'auto', quality: 82, createdAt: '2026-12-01T00:00:00Z' },
      { slug: 'avatar', name: 'Square Avatar', description: 'Crisp 256x256 portrait thumbnail with WebP delivery', width: 256, height: 256, fit: 'cover', format: 'webp', quality: 84, createdAt: '2026-12-01T00:00:00Z' },
      { slug: 'hero-avif', name: 'Hero Banner AVIF', description: 'Full-width 1600px hero encoded via pure-TS ts-avif', width: 1600, height: 900, fit: 'cover', format: 'avif', quality: 80, createdAt: '2026-12-01T00:00:00Z' },
      { slug: 'thumb-blur', name: 'LQIP Blur Placeholder', description: 'Tiny 64px blurred preview for instant page paint', width: 64, height: 40, fit: 'cover', format: 'webp', quality: 55, blur: 6, createdAt: '2026-12-01T00:00:00Z' },
      { slug: 'editorial-bw', name: 'Editorial Monochrome', description: 'High-contrast grayscale 960px editorial treatment', width: 960, height: 600, fit: 'cover', format: 'auto', quality: 85, grayscale: true, createdAt: '2026-12-01T00:00:00Z' },
    ]
    const stmt = db.prepare('INSERT INTO transform_presets (slug, payload_json, created_at) VALUES (?, ?, ?)')
    for (const p of defaults) stmt.run(p.slug, JSON.stringify(p), p.createdAt)
  }

  const policyCount = (db.query('SELECT COUNT(*) as c FROM bucket_policies').get() as { c: number }).c
  if (policyCount === 0) {
    const defPolicies: BucketPolicyRecord[] = [
      {
        alias: 'media',
        corsOrigins: ['https://stacksjs.com', 'https://storagehq.org', 'https://*.cdnhq.org'],
        corsMethods: ['GET', 'HEAD'],
        cacheTtlSeconds: 31_536_000,
        strictPresetsOnly: false,
        allowedWidths: [64, 256, 320, 480, 640, 800, 960, 1200, 1600, 1920],
        hotlinkAllowlist: [],
        malwareQuarantine: true,
        signedUrlsRequired: false,
        updatedAt: '2026-12-01T00:00:00Z',
      },
      {
        alias: 'studio',
        corsOrigins: ['https://storagehq.org'],
        corsMethods: ['GET', 'HEAD'],
        cacheTtlSeconds: 86_400,
        strictPresetsOnly: true,
        allowedWidths: [256, 640, 1200],
        hotlinkAllowlist: ['storagehq.org', 'stacksjs.com'],
        malwareQuarantine: true,
        signedUrlsRequired: true,
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ]
    const stmt = db.prepare('INSERT INTO bucket_policies (alias, payload_json, updated_at) VALUES (?, ?, ?)')
    for (const pol of defPolicies) stmt.run(pol.alias, JSON.stringify(pol), pol.updatedAt)
  }

  const whCount = (db.query('SELECT COUNT(*) as c FROM storage_webhooks').get() as { c: number }).c
  if (whCount === 0) {
    const defWh: StorageWebhookRecord = {
      id: 'swh-ops-1',
      label: 'Stacks Media Pipeline',
      urlMasked: 'https://infrahq.org/api/webhooks/s***',
      events: ['asset.uploaded', 'asset.malware_quarantined', 'cdn.purged'],
      secretPrefix: 'whsec_sthq_01',
      createdAt: '2026-12-02T00:00:00Z',
    }
    db.prepare('INSERT INTO storage_webhooks (id, payload_json, created_at) VALUES (?, ?, ?)')
      .run(defWh.id, JSON.stringify(defWh), defWh.createdAt)
  }

  const auditCount = (db.query('SELECT COUNT(*) as c FROM audit_logs').get() as { c: number }).c
  if (auditCount === 0) {
    db.prepare('INSERT INTO audit_logs (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('aud-init-1', 'system', 'bucket.policy.initialized', 'media.cdnhq.org', 'Enabled zig-anti-virus quarantine and immutable 1-year edge cache', '2026-12-01T00:00:00Z')
  }

  dbInstance = db
  return db
}

export function listDynamicBuckets(): BucketRecord[] {
  const rows = getDb().query('SELECT payload_json FROM custom_buckets ORDER BY created_at DESC').all() as Array<{ payload_json: string }>
  return rows.map(r => JSON.parse(r.payload_json))
}

export function insertDynamicBucket(bucket: BucketRecord): void {
  getDb().prepare('INSERT INTO custom_buckets (id, payload_json, created_at) VALUES (?, ?, ?)')
    .run(bucket.id, JSON.stringify(bucket), new Date().toISOString())
}

export function listUploadedAssets(): MediaAssetRecord[] {
  const rows = getDb().query('SELECT payload_json FROM uploaded_assets ORDER BY created_at DESC').all() as Array<{ payload_json: string }>
  return rows.map(r => JSON.parse(r.payload_json))
}

export function insertUploadedAsset(asset: MediaAssetRecord): void {
  getDb().prepare('INSERT INTO uploaded_assets (id, payload_json, created_at) VALUES (?, ?, ?)')
    .run(asset.id, JSON.stringify(asset), asset.updatedAt)
}

export function listCustomDomains(): CustomDomainRecord[] {
  const rows = getDb().query('SELECT * FROM custom_domains ORDER BY created_at DESC').all() as any[]
  return rows.map(r => ({
    id: r.id,
    hostname: r.hostname,
    alias: r.alias,
    cnameTarget: r.cname_target,
    tlsStatus: r.tls_status,
    createdAt: r.created_at,
  }))
}

export function insertCustomDomain(domain: CustomDomainRecord): void {
  getDb().prepare('INSERT INTO custom_domains (id, hostname, alias, cname_target, tls_status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(domain.id, domain.hostname, domain.alias, domain.cnameTarget, domain.tlsStatus, domain.createdAt)
}

export function listPurgeLogs(limit = 10): PurgeLogRecord[] {
  const rows = getDb().query('SELECT * FROM purge_logs ORDER BY purged_at DESC LIMIT ?').all(limit) as any[]
  return rows.map(r => ({
    id: r.id,
    alias: r.alias,
    paths: JSON.parse(r.paths_json || '[]'),
    provider: r.provider,
    purgedAt: r.purged_at,
  }))
}

export function insertPurgeLog(entry: PurgeLogRecord): void {
  getDb().prepare('INSERT INTO purge_logs (id, alias, paths_json, provider, purged_at) VALUES (?, ?, ?, ?, ?)')
    .run(entry.id, entry.alias, JSON.stringify(entry.paths), entry.provider, entry.purgedAt)
}

export function getSigningKeyState(): { keyId: string, rotatedAt: string } {
  const rows = getDb().query('SELECT k, v FROM kv_meta WHERE k IN (\'signingKeyId\', \'signingKeyRotatedAt\')').all() as Array<{ k: string, v: string }>
  const map = new Map(rows.map(r => [r.k, r.v]))
  return {
    keyId: map.get('signingKeyId') || 'key_cdnhq_01',
    rotatedAt: map.get('signingKeyRotatedAt') || '2026-12-01T00:00:00Z',
  }
}

export function rotateSigningKeyState(): { keyId: string, rotatedAt: string } {
  const keyId = `key_cdnhq_${Date.now().toString(36).slice(-4)}`
  const rotatedAt = new Date().toISOString()
  const stmt = getDb().prepare('INSERT INTO kv_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
  stmt.run('signingKeyId', keyId)
  stmt.run('signingKeyRotatedAt', rotatedAt)
  return { keyId, rotatedAt }
}

export function listTransformPresets(): TransformPresetRecord[] {
  const rows = getDb().query('SELECT payload_json FROM transform_presets ORDER BY slug ASC').all() as Array<{ payload_json: string }>
  return rows.map(r => JSON.parse(r.payload_json))
}

export function getTransformPreset(slug: string): TransformPresetRecord | null {
  const row = getDb().query('SELECT payload_json FROM transform_presets WHERE slug = ?').get(slug) as { payload_json: string } | null
  return row ? JSON.parse(row.payload_json) : null
}

export function upsertTransformPreset(preset: TransformPresetRecord): void {
  getDb().prepare(`
    INSERT INTO transform_presets (slug, payload_json, created_at)
    VALUES (?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET payload_json = excluded.payload_json
  `).run(preset.slug, JSON.stringify(preset), preset.createdAt)
}

export function deleteTransformPreset(slug: string): boolean {
  return getDb().prepare('DELETE FROM transform_presets WHERE slug = ?').run(slug).changes > 0
}

export function listBucketPolicies(): BucketPolicyRecord[] {
  const rows = getDb().query('SELECT payload_json FROM bucket_policies ORDER BY alias ASC').all() as Array<{ payload_json: string }>
  return rows.map(r => JSON.parse(r.payload_json))
}

export function getBucketPolicy(alias: string): BucketPolicyRecord | null {
  const row = getDb().query('SELECT payload_json FROM bucket_policies WHERE alias = ?').get(alias) as { payload_json: string } | null
  return row ? JSON.parse(row.payload_json) : null
}

export function upsertBucketPolicy(policy: BucketPolicyRecord): void {
  getDb().prepare(`
    INSERT INTO bucket_policies (alias, payload_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(alias) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at
  `).run(policy.alias, JSON.stringify(policy), policy.updatedAt)
}

export function listStorageWebhooks(): StorageWebhookRecord[] {
  const rows = getDb().query('SELECT payload_json FROM storage_webhooks ORDER BY created_at DESC').all() as Array<{ payload_json: string }>
  return rows.map(r => JSON.parse(r.payload_json))
}

export function insertStorageWebhook(wh: StorageWebhookRecord): void {
  getDb().prepare('INSERT INTO storage_webhooks (id, payload_json, created_at) VALUES (?, ?, ?)')
    .run(wh.id, JSON.stringify(wh), wh.createdAt)
}

export function markStorageWebhookDelivered(id: string, iso: string): StorageWebhookRecord | null {
  const row = getDb().query('SELECT payload_json FROM storage_webhooks WHERE id = ?').get(id) as { payload_json: string } | null
  if (!row) return null
  const updated: StorageWebhookRecord = { ...JSON.parse(row.payload_json), lastDeliveredAt: iso }
  getDb().prepare('UPDATE storage_webhooks SET payload_json = ? WHERE id = ?').run(JSON.stringify(updated), id)
  return updated
}

export function appendAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
  const full: AuditLogRecord = {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
    createdAt: new Date().toISOString(),
  }
  getDb().prepare('INSERT INTO audit_logs (id, actor, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(full.id, full.actor, full.action, full.target, full.detail, full.createdAt)
  return full
}

export function listAuditLogs(limit = 50): AuditLogRecord[] {
  const rows = getDb().query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit) as any[]
  return rows.map(r => ({
    id: r.id,
    actor: r.actor,
    action: r.action,
    target: r.target,
    detail: r.detail,
    createdAt: r.created_at,
  }))
}
