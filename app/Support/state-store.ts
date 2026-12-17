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
  `)

  const domCount = (db.query('SELECT COUNT(*) as c FROM custom_domains').get() as { c: number }).c
  if (domCount === 0) {
    db.prepare('INSERT INTO custom_domains (id, hostname, alias, cname_target, tls_status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('dom-1', 'assets.stacksjs.com', 'media', 'media.cdnhq.org', 'active', '2026-12-02T00:00:00Z')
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
