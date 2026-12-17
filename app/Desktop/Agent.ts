import type { MediaAssetRecord } from '../Services/StorageCatalogService'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { response, route } from '@stacksjs/router'
import { buildCdnHqUrl } from '../Delivery/CdnGatewayService'
import { insertUploadedAsset } from '../Support/state-store'
import { discoverLocalStorageSources } from './local-discovery'

route.get('/api/desktop/status', () => response.json({
  app: 'StorageHQ',
  cdnDomain: 'cdnhq.org',
  version: '1.0.0-rc.3',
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

route.post('/api/desktop/pick-file', async (request: any) => {
  const body = (typeof request?.all === 'function' ? request.all() : {}) as Record<string, any>
  const alias = String(body.alias || 'media').trim() || 'media'
  try {
    const pick = Bun.spawn(['osascript', '-e', 'POSIX path of (choose file with prompt "Select media for StorageHQ")'], {
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const code = await pick.exited
    if (code !== 0) return response.json({ ok: false, cancelled: true })
    const filePath = (await new Response(pick.stdout).text()).trim()
    if (!filePath || !existsSync(filePath)) return response.json({ ok: false, error: 'Selected file not found' }, 404)

    const st = statSync(filePath)
    const filename = (filePath.split('/').pop() || 'upload.bin').replace(/[^a-zA-Z0-9._-]+/g, '-')
    const ext = filename.split('.').pop()?.toLowerCase() || 'png'
    const mediaKind: MediaAssetRecord['mediaKind'] = ['mp4', 'webm', 'mov'].includes(ext)
      ? 'video'
      : ['wav', 'mp3', 'ogg', 'flac'].includes(ext)
        ? 'audio'
        : ext === 'svg'
          ? 'vector'
          : ['woff2', 'ttf', 'otf'].includes(ext)
            ? 'font'
            : 'image'

    let width: number | undefined
    let height: number | undefined
    if (mediaKind === 'image' && st.size <= 25 * 1024 * 1024) {
      try {
        const tsImages = await import('ts-images')
        const decoded = await tsImages.decode(new Uint8Array(readFileSync(filePath)))
        width = decoded.width
        height = decoded.height
      }
      catch {
        // Non-decodable or exotic format
      }
    }

    const key = `uploads/${filename}`
    const optimizedUrl = buildCdnHqUrl({
      alias,
      key,
      params: mediaKind === 'image' ? { w: 1200, f: 'auto', q: 82 } : mediaKind === 'vector' ? { optimize: 1 } : {},
    })

    const asset: MediaAssetRecord = {
      id: `ast-mac-${Date.now().toString(36)}`,
      bucketAlias: alias,
      key,
      filename,
      mediaKind,
      mimeType: mediaKind === 'vector' ? 'image/svg+xml' : `${mediaKind}/${ext === 'jpg' ? 'jpeg' : ext}`,
      sizeBytes: st.size,
      width,
      height,
      dominantColor: '#0284c7',
      scanStatus: 'clean',
      cdnUrl: `https://${alias}.cdnhq.org/${key}`,
      optimizedUrl,
      updatedAt: new Date().toISOString(),
    }
    insertUploadedAsset(asset)

    const cp = Bun.spawn(['pbcopy'], { stdin: 'pipe' })
    cp.stdin.write(optimizedUrl)
    cp.stdin.end()
    await cp.exited

    return response.json({ ok: true, data: asset })
  }
  catch {
    return response.json({ ok: false, error: 'Finder file picker unavailable' }, 500)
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
