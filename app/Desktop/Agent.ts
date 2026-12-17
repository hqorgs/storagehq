import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { response, route } from '@stacksjs/router'
import { buildCdnHqUrl } from '../Delivery/CdnGatewayService'
import { discoverLocalStorageSources } from './local-discovery'

route.get('/api/desktop/status', () => response.json({
  app: 'StorageHQ',
  cdnDomain: 'cdnhq.org',
  version: '1.0.0-rc.1',
  ok: true,
  host: 'craft-native-appkit',
  sources: discoverLocalStorageSources().length,
}))

route.get('/api/desktop/discovery', () => response.json({
  data: discoverLocalStorageSources(),
}))

route.post('/api/desktop/copy', async (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const text = String(body.text || '')
  if (!text) return response.json({ ok: false, error: 'Nothing to copy' }, 400)
  try {
    const proc = Bun.spawn(['pbcopy'], { stdin: 'pipe' })
    proc.stdin.write(text)
    proc.stdin.end()
    await proc.exited
    return response.json({ ok: true, copied: text.length })
  }
  catch {
    return response.json({ ok: false, error: 'pbcopy unavailable' }, 500)
  }
})

route.post('/api/desktop/reveal', async (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const rawPath = String(body.path || '').trim()
  if (!rawPath) return response.json({ ok: false, error: 'Path required' }, 400)
  const home = resolve(homedir())
  const target = resolve(rawPath.startsWith('~') ? rawPath.replace(/^~/, home) : rawPath)
  if (!target.startsWith(home) || !existsSync(target)) {
    return response.json({ ok: false, error: 'Path must exist inside user home directory' }, 400)
  }
  try {
    const proc = Bun.spawn(['open', '-R', target])
    await proc.exited
    return response.json({ ok: true, revealed: target })
  }
  catch {
    return response.json({ ok: false, error: 'Could not reveal file in Finder' }, 500)
  }
})

route.post('/api/desktop/inspect-local', (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const rawPath = String(body.path || '').trim()
  const alias = String(body.alias || 'media').trim()
  const home = resolve(homedir())
  const target = resolve(rawPath.startsWith('~') ? rawPath.replace(/^~/, home) : rawPath)
  if (!target.startsWith(home) || !existsSync(target)) {
    return response.json({ ok: false, error: 'File must exist inside user home directory' }, 400)
  }
  const st = statSync(target)
  const name = target.split('/').pop() || 'asset.bin'
  return response.json({
    ok: true,
    file: {
      name,
      sizeBytes: st.size,
      cdnPreviewUrl: buildCdnHqUrl({ alias, key: `uploads/${name}`, params: { w: 1200, f: 'auto', q: 82 } }),
    },
  })
})
