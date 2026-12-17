/**
 * Single source of truth for StorageHQ plans, cdnhq.org transform quotas,
 * and feature gates. Imported by pricing views and the cdnhq.org delivery gateway.
 */

export type StoragePlanSlug = 'self-host' | 'pro' | 'team' | 'scale'

export interface StoragePlanSpec {
  slug: StoragePlanSlug
  name: string
  tagline: string
  monthlyCents: number
  maxConnections: number
  maxBuckets: number
  monthlyTransforms: number
  monthlyCdnEgressGb: number
  videoAudioApi: boolean
  signedCdnUrls: boolean
  customCdnDomains: number
  malwareScanning: boolean
  highlighted?: boolean
}

export const STORAGE_PLANS: Record<StoragePlanSlug, StoragePlanSpec> = {
  'self-host': {
    slug: 'self-host',
    name: 'Open Source',
    tagline: 'MIT licensed. Browse unlimited buckets and run transforms on your own box.',
    monthlyCents: 0,
    maxConnections: 999,
    maxBuckets: 999,
    monthlyTransforms: 10_000_000,
    monthlyCdnEgressGb: 10_000,
    videoAudioApi: true,
    signedCdnUrls: true,
    customCdnDomains: 999,
    malwareScanning: true,
  },
  pro: {
    slug: 'pro',
    name: 'Pro',
    tagline: 'Hosted bucket browser + cdnhq.org on-the-fly image transforms.',
    monthlyCents: 1900,
    maxConnections: 8,
    maxBuckets: 40,
    monthlyTransforms: 250_000,
    monthlyCdnEgressGb: 500,
    videoAudioApi: true,
    signedCdnUrls: true,
    customCdnDomains: 3,
    malwareScanning: true,
  },
  team: {
    slug: 'team',
    name: 'Team Studio',
    tagline: 'Multi-cloud media workflows, video/audio APIs, custom CNAMEs, and RBAC.',
    monthlyCents: 5900,
    maxConnections: 30,
    maxBuckets: 250,
    monthlyTransforms: 2_000_000,
    monthlyCdnEgressGb: 2500,
    videoAudioApi: true,
    signedCdnUrls: true,
    customCdnDomains: 20,
    malwareScanning: true,
    highlighted: true,
  },
  scale: {
    slug: 'scale',
    name: 'Scale',
    tagline: 'High-volume cdnhq.org & BYO CDN delivery with unlimited team seats.',
    monthlyCents: 19900,
    maxConnections: 250,
    maxBuckets: 2500,
    monthlyTransforms: 15_000_000,
    monthlyCdnEgressGb: 15_000,
    videoAudioApi: true,
    signedCdnUrls: true,
    customCdnDomains: 250,
    malwareScanning: true,
  },
}

export const STORAGE_PLAN_LIST: StoragePlanSpec[] = [
  STORAGE_PLANS['self-host'],
  STORAGE_PLANS.pro,
  STORAGE_PLANS.team,
  STORAGE_PLANS.scale,
]

export function formatUsdCents(cents: number): string {
  if (cents === 0) return '$0'
  return `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: cents % 100 === 0 ? 0 : 2 })}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let val = bytes / 1024
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx++
  }
  return `${val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)} ${units[idx]}`
}
