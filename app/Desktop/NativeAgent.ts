import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { discoverLocalStorageSources } from './local-discovery'

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
  })
}

async function readBody(req: Request): Promise<Record<string, any>> {
  try {
    return (await req.json()) as Record<string, any>
  }
  catch {
    return {}
  }
}

export default async function storageNativeAgent(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const pathname = url.pathname

  if (req.method === 'GET' && pathname === '/api/desktop/status') {
    return json({
      app: 'StorageHQ',
      cdnDomain: 'cdnhq.org',
      version: '1.0.0-rc',
      ok: true,
      host: 'craft-native-appkit',
      sources: discoverLocalStorageSources().length,
    })
  }

  if (req.method === 'GET' && pathname === '/api/desktop/discovery') {
    return json({ data: discoverLocalStorageSources() })
  }

  if (req.method === 'POST' && pathname === '/api/desktop/copy') {
    const body = await readBody(req)
    const text = String(body.text || '')
    if (!text)
      return json({ ok: false, error: 'Nothing to copy' }, 400)
    try {
      execFileSync('pbcopy', [], { input: text })
      return json({ ok: true, copied: text.length })
    }
    catch {
      return json({ ok: false, error: 'pbcopy unavailable' }, 500)
    }
  }

  if (req.method === 'POST' && pathname === '/api/desktop/reveal') {
    const body = await readBody(req)
    const rawPath = String(body.path || '').trim()
    if (!rawPath)
      return json({ ok: false, error: 'Path required' }, 400)
    const home = resolve(homedir())
    const target = resolve(rawPath.startsWith('~') ? rawPath.replace(/^~/, home) : rawPath)
    if (!target.startsWith(home) || !existsSync(target))
      return json({ ok: false, error: 'Path must exist inside user home directory' }, 400)
    try {
      execFileSync('open', ['-R', target])
      return json({ ok: true, revealed: target })
    }
    catch {
      return json({ ok: false, error: 'Could not reveal file in Finder' }, 500)
    }
  }

  if (req.method === 'POST' && pathname === '/api/desktop/pick-file') {
    const body = await readBody(req)
    const alias = String(body.alias || 'media').trim() || 'media'
    try {
      const filePath = execFileSync('osascript', ['-e', 'POSIX path of (choose file with prompt "Select media for StorageHQ")'], { encoding: 'utf8' }).trim()
      if (!filePath || !existsSync(filePath))
        return json({ ok: false, error: 'Selected file not found' }, 404)
      const st = statSync(filePath)
      const filename = (filePath.split('/').pop() || 'upload.bin').replace(/[^a-zA-Z0-9._-]+/g, '-')
      const key = `uploads/${filename}`
      return json({
        ok: true,
        asset: {
          key,
          filename,
          size: st.size,
          alias,
          cdnUrl: `https://${alias}.cdnhq.org/${key}`,
        },
      })
    }
    catch {
      return json({ ok: false, cancelled: true })
    }
  }

  return json({ ok: false, error: `Not found: ${pathname}` }, 404)
}
