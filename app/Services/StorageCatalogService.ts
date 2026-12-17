/**
 * Multi-cloud bucket catalog and media-first asset inventory for StorageHQ.
 */
import { buildCdnHqUrl } from '../Delivery/CdnGatewayService'

export type StorageProviderSlug = 'aws' | 'gcp' | 'hetzner' | 'r2' | 'backblaze'

export interface BucketRecord {
  id: string
  name: string
  alias: string
  provider: StorageProviderSlug
  region: string
  city: string
  residency: 'NA' | 'EU' | 'APAC' | 'GLOBAL'
  lat: number
  lon: number
  visibility: 'public' | 'signed' | 'private'
  cdnMode: 'cdnhq' | 'custom_domain' | 'byo_cdn'
  cdnEndpoint: string
  byoCdn?: string
  objectCount: number
  totalBytes: number
  cacheHitRatio: number
  malwareScan: boolean
}

export interface MediaAssetRecord {
  id: string
  bucketAlias: string
  key: string
  filename: string
  mediaKind: 'image' | 'video' | 'audio' | 'vector' | 'font' | 'document'
  mimeType: string
  sizeBytes: number
  width?: number
  height?: number
  durationSec?: number
  codec?: string
  dominantColor: string
  scanStatus: 'clean' | 'pending'
  cdnUrl: string
  optimizedUrl: string
  updatedAt: string
}

export const DEMO_BUCKETS: BucketRecord[] = [
  {
    id: 'bkt-1',
    name: 'stacks-media-origin',
    alias: 'media',
    provider: 'aws',
    region: 'us-west-2',
    city: 'Boardman, US',
    residency: 'NA',
    lat: 45.8399,
    lon: -119.7006,
    visibility: 'public',
    cdnMode: 'cdnhq',
    cdnEndpoint: 'https://media.cdnhq.org',
    objectCount: 48_210,
    totalBytes: 1_524_000_000_000,
    cacheHitRatio: 97.4,
    malwareScan: true,
  },
  {
    id: 'bkt-2',
    name: 'stacks-eu-assets',
    alias: 'eu-assets',
    provider: 'hetzner',
    region: 'fsn1',
    city: 'Falkenstein, DE',
    residency: 'EU',
    lat: 50.4779,
    lon: 12.3713,
    visibility: 'public',
    cdnMode: 'cdnhq',
    cdnEndpoint: 'https://eu-assets.cdnhq.org',
    objectCount: 29_440,
    totalBytes: 684_000_000_000,
    cacheHitRatio: 95.8,
    malwareScan: true,
  },
  {
    id: 'bkt-3',
    name: 'stacks-gcs-studio',
    alias: 'studio',
    provider: 'gcp',
    region: 'europe-west3',
    city: 'Frankfurt, DE',
    residency: 'EU',
    lat: 50.1109,
    lon: 8.6821,
    visibility: 'signed',
    cdnMode: 'cdnhq',
    cdnEndpoint: 'https://studio.cdnhq.org',
    objectCount: 14_920,
    totalBytes: 912_000_000_000,
    cacheHitRatio: 93.1,
    malwareScan: true,
  },
  {
    id: 'bkt-4',
    name: 'hq-edge-avatars',
    alias: 'avatars',
    provider: 'r2',
    region: 'auto',
    city: 'Cloudflare Global',
    residency: 'GLOBAL',
    lat: 37.7749,
    lon: -122.4194,
    visibility: 'public',
    cdnMode: 'byo_cdn',
    cdnEndpoint: 'https://avatars.cdnhq.org',
    byoCdn: 'Cloudflare',
    objectCount: 184_500,
    totalBytes: 196_000_000_000,
    cacheHitRatio: 99.1,
    malwareScan: true,
  },
  {
    id: 'bkt-5',
    name: 'stacks-podcast-masters',
    alias: 'audio',
    provider: 'backblaze',
    region: 'us-west-004',
    city: 'Phoenix, US',
    residency: 'NA',
    lat: 33.4484,
    lon: -112.074,
    visibility: 'signed',
    cdnMode: 'custom_domain',
    cdnEndpoint: 'https://audio.cdnhq.org',
    byoCdn: 'BunnyCDN',
    objectCount: 3_180,
    totalBytes: 420_000_000_000,
    cacheHitRatio: 94.6,
    malwareScan: true,
  },
]

export const DEMO_ASSETS: MediaAssetRecord[] = [
  {
    id: 'ast-1',
    bucketAlias: 'media',
    key: 'editorial/alpine-ridge.png',
    filename: 'alpine-ridge.png',
    mediaKind: 'image',
    mimeType: 'image/png',
    sizeBytes: 3_840_000,
    width: 3840,
    height: 2160,
    dominantColor: '#1e3a5f',
    scanStatus: 'clean',
    cdnUrl: buildCdnHqUrl({ alias: 'media', key: 'editorial/alpine-ridge.png' }),
    optimizedUrl: buildCdnHqUrl({ alias: 'media', key: 'editorial/alpine-ridge.png', params: { w: 1200, f: 'auto', q: 82 } }),
    updatedAt: '2026-12-16T14:20:00Z',
  },
  {
    id: 'ast-2',
    bucketAlias: 'media',
    key: 'product/launch-reel.mp4',
    filename: 'launch-reel.mp4',
    mediaKind: 'video',
    mimeType: 'video/mp4',
    sizeBytes: 64_200_000,
    width: 1920,
    height: 1080,
    durationSec: 84,
    codec: 'H.264 + AAC (MP4)',
    dominantColor: '#0f172a',
    scanStatus: 'clean',
    cdnUrl: buildCdnHqUrl({ alias: 'media', key: 'product/launch-reel.mp4' }),
    optimizedUrl: buildCdnHqUrl({ alias: 'media', key: 'product/launch-reel.mp4', params: { poster: 1, at: 3.5, w: 800, f: 'webp' } }),
    updatedAt: '2026-12-16T12:05:00Z',
  },
  {
    id: 'ast-3',
    bucketAlias: 'audio',
    key: 'episodes/ep42-stacks.wav',
    filename: 'ep42-stacks.wav',
    mediaKind: 'audio',
    mimeType: 'audio/wav',
    sizeBytes: 28_400_000,
    durationSec: 1840,
    codec: 'PCM 48kHz Stereo',
    dominantColor: '#075985',
    scanStatus: 'clean',
    cdnUrl: buildCdnHqUrl({ alias: 'audio', key: 'episodes/ep42-stacks.wav' }),
    optimizedUrl: buildCdnHqUrl({ alias: 'audio', key: 'episodes/ep42-stacks.wav', params: { waveform: 1, samples: 160, f: 'svg' } }),
    updatedAt: '2026-12-15T19:30:00Z',
  },
  {
    id: 'ast-4',
    bucketAlias: 'eu-assets',
    key: 'brand/hq-mark.svg',
    filename: 'hq-mark.svg',
    mediaKind: 'vector',
    mimeType: 'image/svg+xml',
    sizeBytes: 18_400,
    width: 512,
    height: 512,
    dominantColor: '#0284c7',
    scanStatus: 'clean',
    cdnUrl: buildCdnHqUrl({ alias: 'eu-assets', key: 'brand/hq-mark.svg' }),
    optimizedUrl: buildCdnHqUrl({ alias: 'eu-assets', key: 'brand/hq-mark.svg', params: { optimize: 1 } }),
    updatedAt: '2026-12-15T11:10:00Z',
  },
  {
    id: 'ast-5',
    bucketAlias: 'eu-assets',
    key: 'typography/Geist-Variable.ttf',
    filename: 'Geist-Variable.ttf',
    mediaKind: 'font',
    mimeType: 'font/ttf',
    sizeBytes: 312_000,
    codec: 'OpenType Variable (wght 100..900)',
    dominantColor: '#334155',
    scanStatus: 'clean',
    cdnUrl: buildCdnHqUrl({ alias: 'eu-assets', key: 'typography/Geist-Variable.ttf' }),
    optimizedUrl: buildCdnHqUrl({ alias: 'eu-assets', key: 'typography/Geist-Variable.ttf', params: { f: 'woff2', subset: 'latin' } }),
    updatedAt: '2026-12-14T16:45:00Z',
  },
  {
    id: 'ast-6',
    bucketAlias: 'studio',
    key: 'portraits/founder-raw.heic',
    filename: 'founder-raw.heic',
    mediaKind: 'image',
    mimeType: 'image/heic',
    sizeBytes: 4_920_000,
    width: 4032,
    height: 3024,
    dominantColor: '#475569',
    scanStatus: 'clean',
    cdnUrl: buildCdnHqUrl({ alias: 'studio', key: 'portraits/founder-raw.heic' }),
    optimizedUrl: buildCdnHqUrl({ alias: 'studio', key: 'portraits/founder-raw.heic', params: { w: 640, h: 640, fit: 'cover', focus: '0.5,0.3', f: 'avif', q: 78 } }),
    updatedAt: '2026-12-14T09:15:00Z',
  },
]

export function getStorageOverview() {
  const totalBytes = DEMO_BUCKETS.reduce((s, b) => s + b.totalBytes, 0)
  const totalObjects = DEMO_BUCKETS.reduce((s, b) => s + b.objectCount, 0)
  const avgHitRatio = Math.round((DEMO_BUCKETS.reduce((s, b) => s + b.cacheHitRatio, 0) / DEMO_BUCKETS.length) * 10) / 10
  return {
    buckets: DEMO_BUCKETS,
    assets: DEMO_ASSETS,
    totals: {
      buckets: DEMO_BUCKETS.length,
      providers: new Set(DEMO_BUCKETS.map(b => b.provider)).size,
      totalBytes,
      totalObjects,
      avgHitRatio,
      monthlyTransforms: 1_482_900,
      avgSavingsPercent: 84.6,
    },
  }
}
