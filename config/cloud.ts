import type { CloudConfig } from '@stacksjs/types'
import type { CloudConfig as TsCloudConfig } from '@stacksjs/ts-cloud'
import { env } from '@stacksjs/env'

const APP_SLUG = 'storagehq'
const APP_DOMAIN = env.APP_DOMAIN || 'storagehq.org'
const CDN_DOMAIN = process.env.CDNHQ_DOMAIN || 'cdnhq.org'
const DATA_DIR = `/var/lib/${APP_SLUG}`

// Shared HQ host loopback ports (`hq-production-app`):
// InfraHQ 3570/3578, StorageHQ + cdnhq.org 3580/3588.
const WEB_PORT = 3580
const API_PORT = 3588

export const tsCloud: TsCloudConfig = {
  project: {
    name: APP_SLUG,
    slug: APP_SLUG,
    region: 'us-east-1',
  },

  stateDir: 'storage/cloud',

  cloud: {
    provider: 'ssh',
    attachTo: 'hq',
  },

  ssh: {
    hosts: [{ host: env.TS_CLOUD_SSH_HOST || '184.197.11.148', user: 'ubuntu' }],
    hostKey: 'accept-new',
    sudo: true,
  },

  mode: 'server',

  environments: {
    production: {
      type: 'production',
      deployBranch: 'main',
      region: 'us-east-1',
      variables: {
        APP_ENV: 'production',
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
        DB_CONNECTION: 'postgres',
      },
    },
  },

  infrastructure: {
    dns: {
      provider: 'cloudflare',
      domain: 'storagehq.org',
    },
    compute: {
      instances: 1,
      size: 'small',
      disk: {
        size: 40,
        type: 'ssd',
        encrypted: true,
      },
      webServer: 'rpx',
      proxy: {
        engine: 'rpx',
        onDemandTls: true,
      },
    },
  },

  sites: {
    main: {
      root: '.',
      path: '/',
      domain: APP_DOMAIN,
      start: 'bun --smol node_modules/@stacksjs/buddy/dist/serve-entry.js',
      port: WEB_PORT,
      scheduler: true,
      memoryHigh: '384M',
      memoryMax: '768M',
      preStart: [
        'bun install --frozen-lockfile',
        `mkdir -p ${DATA_DIR}/db-snapshot ${DATA_DIR}/derivative-cache`,
        'bun node_modules/@stacksjs/buddy/dist/cli.js migrate',
      ],
      env: {
        HOST: '127.0.0.1',
        APP_ENV: 'production',
        NODE_ENV: 'production',
        APP_NAME: 'StorageHQ',
        APP_URL: APP_DOMAIN,
        CDNHQ_DOMAIN: CDN_DOMAIN,
        APP_KEY: env.APP_KEY || '',
        PORT_API: String(API_PORT),
        API_URL: `http://127.0.0.1:${API_PORT}`,
        STACKS_DEFAULT_ROUTES: 'auth',
        DB_CONNECTION: 'postgres',
        DB_HOST: '127.0.0.1',
        DB_PORT: '5432',
        DB_DATABASE: APP_SLUG,
        DB_USERNAME: APP_SLUG,
        DB_SNAPSHOT_PATH: `${DATA_DIR}/db-snapshot`,
      },
    },

    wwwMain: {
      domain: `www.${APP_DOMAIN}`,
      redirect: `https://${APP_DOMAIN}`,
    },

    /**
     * Primary cdnhq.org apex + subdomain delivery plane (`<alias>.cdnhq.org/<key>`).
     */
    cdnApex: {
      domain: CDN_DOMAIN,
      port: API_PORT,
    },

    cdnWildcard: {
      domain: `*.${CDN_DOMAIN}`,
      port: API_PORT,
    },

    api: {
      root: '.',
      start: 'bun --smol node_modules/@stacksjs/actions/dist/serve/api.js',
      port: API_PORT,
      memoryHigh: '384M',
      memoryMax: '768M',
      preStart: ['bun install --frozen-lockfile'],
      env: {
        HOST: '127.0.0.1',
        APP_ENV: 'production',
        NODE_ENV: 'production',
        APP_NAME: 'StorageHQ',
        APP_URL: APP_DOMAIN,
        CDNHQ_DOMAIN: CDN_DOMAIN,
        APP_KEY: env.APP_KEY || '',
        STACKS_DEFAULT_ROUTES: 'auth',
        DB_CONNECTION: 'postgres',
        DB_HOST: '127.0.0.1',
        DB_PORT: '5432',
        DB_DATABASE: APP_SLUG,
        DB_USERNAME: APP_SLUG,
      },
    },
  },
}

const config: CloudConfig = {}

export default config
