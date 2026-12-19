import { Database } from 'bun:sqlite'
import * as crypto from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { response, route } from '@stacksjs/router'
import { insertPurgeLog, listDynamicBuckets } from '../app/Support/state-store'

let hqDb: Database | null = null
function getHqDb(): Database {
  if (hqDb)
    return hqDb
  const dbPath = resolve(process.env.STORAGEHQ_HQ_DB || 'storage/framework/runtime/storagehq-hq.sqlite')
  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS cli_connect_sessions (
      code TEXT PRIMARY KEY,
      confirm_code TEXT NOT NULL,
      app_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      key_value TEXT,
      read_key_value TEXT,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `)
  hqDb = db
  return db
}

function makeConfirmCode(): string {
  const alpha = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const b = crypto.randomBytes(8)
  let out = ''
  for (let i = 0; i < 8; i++) {
    out += alpha[b[i]! % alpha.length]
    if (i === 3)
      out += '-'
  }
  return out
}

/**
 * StorageHQ & cdnhq.org as an HQ service (`@stacksjs/hq/service`), mounted at root.
 * Durable SQLite WAL CLI connect sessions + InfraHQ post-deploy CDN cache purging.
 */
route.post('/api/cli/connect', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : request?.jsonBody || {}) as Record<string, any>
  const code = `sthq_${crypto.randomBytes(16).toString('base64url')}`
  const confirmCode = makeConfirmCode()
  const expiresAt = Date.now() + 10 * 60_000
  const app = String(body.app || 'Stacks App').trim().slice(0, 80)
  getHqDb().prepare('INSERT INTO cli_connect_sessions (code, confirm_code, app_name, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(code, confirmCode, app, 'pending', expiresAt, new Date().toISOString())
  return response.json({
    code,
    confirmCode,
    approveUrl: `https://storagehq.org/dashboard?connect=${encodeURIComponent(code)}`,
    expiresAt: new Date(expiresAt).toISOString(),
  })
}).skipCsrf().rateLimit(10, 'minute')

route.get('/api/cli/connect/{code}/describe', (request: any) => {
  const code = String(request?.param?.('code') || request?.params?.code || '')
  const sess = getHqDb().query('SELECT * FROM cli_connect_sessions WHERE code = ?').get(code) as any
  if (!sess || sess.status !== 'pending' || Number(sess.expires_at) < Date.now())
    return response.json({ error: 'This connection request is no longer valid.' }, 404)
  return response.json({ app: sess.app_name, expires_at: new Date(Number(sess.expires_at)).toISOString() })
}).middleware('auth').rateLimit(30, 'minute')

route.get('/api/cli/connect/{code}', (request: any) => {
  const code = String(request?.param?.('code') || request?.params?.code || '')
  const db = getHqDb()
  const sess = db.query('SELECT * FROM cli_connect_sessions WHERE code = ?').get(code) as any
  if (!sess || Number(sess.expires_at) < Date.now())
    return response.json({ status: 'expired' }, 410)
  if (sess.status === 'pending')
    return response.json({ status: 'pending' })
  const txn = db.transaction((c: string) => {
    const r = db.query('SELECT key_value, read_key_value FROM cli_connect_sessions WHERE code = ?').get(c) as any
    db.prepare('UPDATE cli_connect_sessions SET key_value = NULL, read_key_value = NULL WHERE code = ?').run(c)
    return { status: 'approved', key: r?.key_value || undefined, readKey: r?.read_key_value || undefined }
  })
  return response.json(txn(code))
}).rateLimit(120, 'minute')

route.post('/api/cli/connect/{code}/approve', (request: any) => {
  const code = String(request?.param?.('code') || request?.params?.code || '')
  const body = (typeof request?.all === 'function' ? request.all() : request?.jsonBody || {}) as Record<string, any>
  const db = getHqDb()
  const sess = db.query('SELECT * FROM cli_connect_sessions WHERE code = ?').get(code) as any
  if (!sess || Number(sess.expires_at) < Date.now())
    return response.json({ error: 'Expired' }, 410)
  if (sess.status !== 'pending')
    return response.json({ error: 'Already approved' }, 409)
  const confirm = String(body.confirm || '').trim().toUpperCase()
  if (confirm && confirm !== sess.confirm_code)
    return response.json({ error: 'Confirmation code mismatch' }, 422)
  const key = `sthq_live_${crypto.randomBytes(18).toString('base64url')}`
  const readKey = `sthq_read_${crypto.randomBytes(18).toString('base64url')}`
  db.prepare('UPDATE cli_connect_sessions SET status = ?, key_value = ?, read_key_value = ? WHERE code = ? AND status = ?')
    .run('approved', key, readKey, code, 'pending')
  return response.json({ ok: true, app: sess.app_name })
}).middleware('auth').skipCsrf().rateLimit(10, 'minute')

route.post('/api/v1/cdn/purge', (request: any) => {
  const auth = String(request?.headers?.get?.('authorization') || request?.header?.('authorization') || '')
  if (!auth.toLowerCase().startsWith('bearer '))
    return response.json({ ok: false, error: 'Bearer STORAGEHQ_KEY required' }, 401)
  const body = (typeof request?.all === 'function' ? request.all() : request?.jsonBody || {}) as Record<string, any>
  const bucketAlias = String(body.alias || body.bucket || 'media').trim() || 'media'
  const target = String(body.path || body.prefix || '/*')
  const entry = {
    id: `prg-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    alias: bucketAlias,
    paths: Array.isArray(body.paths) && body.paths.length ? body.paths.map(String) : [target],
    provider: String(body.provider || 'InfraHQ Post-Deploy'),
    purgedAt: new Date().toISOString(),
  }
  insertPurgeLog(entry)
  return response.json({ ok: true, purged: entry })
}).skipCsrf().rateLimit(120, 'minute')

route.get('/api/v1/usage', () => response.json({
  data: [{ meter: 'buckets', used: listDynamicBuckets().length + 3, limit: 100, period: 'current', state: 'ok', upgradeUrl: 'https://storagehq.org/pricing' }],
})).rateLimit(60, 'minute')

route.get('/api/v1/summary', () => response.json({
  service: 'storagehq',
  cdn: 'cdnhq.org',
  status: 'ok',
  buckets: listDynamicBuckets().length + 3,
  capabilities: ['multi-cloud-buckets', 'cdnhq-media', 'atomic-purge', 'durable-cli-connect'],
}))
