import type { DesktopConfig } from '@stacksjs/types'
import process from 'node:process'

const envVars = typeof Bun !== 'undefined' ? Bun.env : process.env

/**
 * StorageHQ native macOS desktop application (Craft AppKit + STX).
 * Pure native AppKit host (zero WebView) with Finder drag-and-drop,
 * local bucket credential discovery, and instant cdnhq.org link builder.
 */
export default {
  macos: {
    appName: 'StorageHQ',
    bundleId: 'org.storagehq.app',
    teamId: envVars.APPLE_TEAM_ID || '3JJRNQW6B7',
    version: (envVars.MACOS_APP_VERSION || '1.0.0').replace(/-.*$/, ''),
    buildNumber: envVars.APPLE_BUILD_NUMBER || '1',
    minimumSystemVersion: '13.0',
    category: 'public.app-category.developer-tools',
    url: envVars.STORAGEHQ_URL || 'https://storagehq.org',
    agent: {
      entry: 'app/Desktop/NativeAgent.ts',
      appRoutes: false,
      port: 47908,
    },
    nativeScreens: ['Main', 'Settings'],
    urlSchemes: ['storagehq'],
    window: {
      width: 1300,
      height: 820,
      minWidth: 940,
      minHeight: 600,
      titlebarStyle: 'transparent',
      trafficLights: [16, 16],
    },
    icon: 'resources/desktop/icon.png',
    assets: { sidebar: 'resources/desktop/sidebar', 'launch-lockup.png': 'resources/desktop/launch-lockup.png' },
    sandbox: true,
  },
} satisfies DesktopConfig
