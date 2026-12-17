import type { UiConfig } from '@stacksjs/types'
import app from './app'

export default {
  root: 'resources',
  stateDir: 'storage/framework/stx',
  inlineGeneratedCssBytes: 200_000,
  lazyIslandRuntime: true,
  deferScripts: true,
  componentsDir: 'components',
  plugins: ['@stacksjs/defaults/stx-components-plugin.ts'],
  layoutsDir: 'views/layouts',
  partialsDir: 'partials',
  defaultTitle: app.name || 'StorageHQ',
  defaultDescription: 'Media-first multi-cloud bucket browser with zero-ffmpeg on-the-fly image, video, and audio transform URLs on cdnhq.org.',

  app: {
    colorMode: {
      storageKey: 'storagehq-color-mode',
      initialMode: 'auto',
      darkClass: 'dark',
      attribute: null,
    },
    head: {
      title: app.name || 'StorageHQ',
      link: [
        { rel: 'preload', href: '/assets/fonts/geist/geist-latin.woff2', as: 'font', type: 'font/woff2', crossorigin: 'anonymous' },
        { rel: 'stylesheet', href: '/assets/styles/tokens.css' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      ],
    },
  },

  skipDefaultSeoTags: true,
} satisfies UiConfig
