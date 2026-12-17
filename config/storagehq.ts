/**
 * StorageHQ domain configuration and native Stacks team RBAC matrix.
 */
export default {
  name: 'StorageHQ',
  domain: 'storagehq.org',
  cdnDomain: process.env.CDNHQ_DOMAIN || 'cdnhq.org',
  repo: 'https://github.com/hqorgs/storagehq',

  providers: ['aws', 'gcp', 'hetzner', 'r2', 'backblaze', 'digitalocean', 'wasabi', 'custom'] as const,
  cdnProviders: ['cdnhq', 'cloudflare', 'cloudfront', 'fastly', 'bunny', 'custom'] as const,

  transformBounds: {
    maxWidth: 4096,
    maxHeight: 4096,
    maxPixels: 33_177_600,
    maxBlur: 100,
  },

  teamPermissions: {
    'buckets.view': ['owner', 'admin', 'editor', 'viewer'],
    'objects.view': ['owner', 'admin', 'editor', 'viewer'],
    'objects.upload': ['owner', 'admin', 'editor'],
    'objects.delete': ['owner', 'admin', 'editor'],
    'cdn.purge': ['owner', 'admin', 'editor'],
    'buckets.manage': ['owner', 'admin'],
    'connections.manage': ['owner', 'admin'],
    'presets.manage': ['owner', 'admin'],
    'keys.manage': ['owner', 'admin'],
    'audit.view': ['owner', 'admin'],
    'billing.manage': ['owner'],
  } as const,
} as const
