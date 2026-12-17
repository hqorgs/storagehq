import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface DiscoveredStorageSource {
  provider: 'aws' | 'gcp' | 'hetzner' | 'r2' | 'backblaze'
  label: string
  source: string
}

export function discoverLocalStorageSources(): DiscoveredStorageSource[] {
  const home = homedir()
  const found: DiscoveredStorageSource[] = []

  const awsCreds = join(home, '.aws', 'credentials')
  if (existsSync(awsCreds)) {
    try {
      const content = readFileSync(awsCreds, 'utf8')
      for (const m of content.matchAll(/^\[([^\]]+)\]/gm)) {
        if (m[1]?.trim()) {
          found.push({ provider: 'aws', label: `AWS S3 (${m[1].trim()})`, source: '~/.aws/credentials' })
        }
      }
    }
    catch {
      // Ignore
    }
  }

  const gcpAdc = join(home, '.config', 'gcloud', 'application_default_credentials.json')
  if (existsSync(gcpAdc)) {
    found.push({ provider: 'gcp', label: 'Google Cloud Storage (ADC)', source: '~/.config/gcloud/application_default_credentials.json' })
  }

  if (process.env.HETZNER_S3_ACCESS_KEY || process.env.HETZNER_ACCESS_KEY) {
    found.push({ provider: 'hetzner', label: 'Hetzner Object Storage', source: 'process.env' })
  }
  if (process.env.R2_ACCOUNT_ID || process.env.R2_ACCESS_KEY_ID) {
    found.push({ provider: 'r2', label: 'Cloudflare R2', source: 'process.env' })
  }
  if (process.env.B2_APPLICATION_KEY_ID) {
    found.push({ provider: 'backblaze', label: 'Backblaze B2', source: 'process.env' })
  }

  return found
}
