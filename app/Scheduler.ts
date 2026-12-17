import { getStorageOverview } from './Services/StorageCatalogService'

/**
 * StorageHQ scheduled background tasks.
 * Syncs multi-cloud bucket metrics across AWS S3, GCS, Hetzner, R2, and B2
 * and tracks cdnhq.org edge cache hit ratios.
 */
export default {
  jobs: [
    {
      name: 'storagehq:sync-bucket-catalog',
      schedule: '*/10 * * * *',
      description: 'Refresh object counts, storage bytes, and residency across connected buckets',
      handler: () => {
        getStorageOverview()
      },
    },
    {
      name: 'storagehq:edge-cache-digest',
      schedule: '0 * * * *',
      description: 'Aggregate cdnhq.org derivative cache hit rates and byte savings',
      handler: () => {
        getStorageOverview()
      },
    },
  ],
}
