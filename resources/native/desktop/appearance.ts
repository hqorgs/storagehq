import type {
  DesktopAppearanceMode,
  DesktopScheme,
  DesktopShortcutHintMode,
  DesktopSidebarIconMode,
  DesktopSidebarPosition,
} from '@stacksjs/stx/native/desktop'
import {
  createDesktopAppearance,
  sidebarIconColor,
  sidebarIconFrameStyle as stxSidebarIconFrameStyle,
  sidebarIconScreenStyle as stxSidebarIconScreenStyle,
  sidebarIconTile as stxSidebarIconTile,
} from '@stacksjs/stx/native/desktop'
import { notifyOtherWindows, readCraftStorage, writeCraftStorage } from '../desktop-sync'

export type Scheme = DesktopScheme

const BRAND_TINT_HEX = '#0284c7'
const DEFAULT_LIGHT_ID = 'silver-point-light'
const DEFAULT_DARK_ID = 'charcoal-atelier'

const appearance = createDesktopAppearance({
  storagePrefix: 'storagehq',
  defaults: { light: DEFAULT_LIGHT_ID, dark: DEFAULT_DARK_ID },
  readStorage: readCraftStorage,
  writeStorage: writeCraftStorage,
  notifyOtherWindows,
})

export const defaultThemes = appearance.defaults
export const paletteFor = appearance.paletteFor
export const themeOptions = appearance.themeOptions
export const themeSwatches = appearance.themeSwatches
export const selectedTheme = appearance.selectedTheme
export const selectTheme = appearance.selectTheme
export const desktopTheme: typeof appearance.desktopTheme = (scheme, id) => {
  const base = appearance.desktopTheme(scheme, id)
  const isDark = scheme === 'dark'
  if ((isDark && base.id === DEFAULT_DARK_ID) || (!isDark && base.id === DEFAULT_LIGHT_ID)) {
    const ocean = isDark ? '#38bdf8' : '#0284c7'
    const oceanSolid = '#0284c7'
    const oceanSoft = isDark ? '#0284c72b' : '#e0f2fe'
    const oceanBorder = isDark ? '#38bdf84d' : '#0284c73d'
    return {
      ...base,
      accent: ocean,
      accentSolid: oceanSolid,
      accentOnSolid: '#ffffff',
      accentContainer: oceanSoft,
      primary: { backgroundColor: oceanSolid, borderColor: oceanSolid },
      onPrimary: { color: '#ffffff' },
      link: { color: ocean },
      selected: { backgroundColor: oceanSoft, borderColor: oceanBorder },
      tint: { backgroundColor: oceanSoft },
    }
  }
  return base
}
export const desktopThemeCss = appearance.cssVariables

export const interfaceOptions = appearance.interfaceOptions
export const sidebarIconModeOptions = appearance.sidebarIconModeOptions
export const selectedSidebarIconMode = appearance.selectedSidebarIconMode
export const selectSidebarIconMode = appearance.selectSidebarIconMode
export const selectedAppearanceMode = appearance.selectedAppearanceMode
export const selectAppearanceMode = appearance.selectAppearanceMode
export const selectedExtendedPalette = appearance.selectedExtendedPalette
export const selectExtendedPalette = appearance.selectExtendedPalette
export const selectedShortcutHintMode = appearance.selectedShortcutHintMode
export const selectShortcutHintMode = appearance.selectShortcutHintMode
export const selectedTintWindow = appearance.selectedTintWindow
export const selectTintWindow = appearance.selectTintWindow
export const selectedCompactSidebar = appearance.selectedCompactSidebar
export const selectCompactSidebar = appearance.selectCompactSidebar
export const selectedSidebarPosition = appearance.selectedSidebarPosition
export const selectSidebarPosition = appearance.selectSidebarPosition
export const sidebarIconUri = appearance.sidebarIconUri

export type {
  DesktopAppearanceMode,
  DesktopShortcutHintMode,
  DesktopSidebarIconMode,
  DesktopSidebarPosition,
}

export const SIDEBAR_ICON_PATHS: Readonly<Record<string, string>> = {
  "audit": "M20 10a7 7 0 1 1-6.3 4 M12.5 10v4.2h4.2 M20 13.5v4l2.8 1.6",
  "buckets": "M13 13c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M13 13v9c0 1.7 3.1 3 7 3s7-1.3 7-3v-9 M13 17.5c0 1.7 3.1 3 7 3s7-1.3 7-3",
  "cdn": "M20 9a8 8 0 1 0 0 16 8 8 0 1 0 0-16z M12 17h16 M20 9c2.5 2.3 3.5 5 3.5 8s-1 5.7-3.5 8c-2.5-2.3-3.5-5-3.5-8s1-5.7 3.5-8z",
  "creds": "M21 17a5 5 0 1 1 3 2l-6 6h-5v-4l4-4z M25 13h.1",
  "gallery": "M11 11h18v12H11z M15.5 14.5h.1 M12 21l4.5-4.5 3 3 3.5-3.5 5 5",
  "presets": "M11 12h4 M19 12h10 M11 17h11 M26 17h3 M11 22h6 M21 22h8 M17 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z M24 15.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z M19 20.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z"
}

export function sidebarIcon(
  id: string,
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  active = false,
): string {
  const path = SIDEBAR_ICON_PATHS[id]
  return path
    ? appearance.sidebarIconUri(path, scheme, themeId, { mode, active })
    : `bundle://sidebar/${id}.svg`
}

export function sidebarIconPath(id: string): string {
  return SIDEBAR_ICON_PATHS[id] ?? ''
}

export function sidebarIconFrameStyle(
  scheme: DesktopScheme,
  _themeId?: string,
  _mode?: DesktopSidebarIconMode,
  active = false,
): Record<string, unknown> {
  return stxSidebarIconFrameStyle(scheme, active)
}

export function sidebarIconScreenStyle(
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  active = false,
): Record<string, unknown> {
  const resolvedMode = mode ?? appearance.selectedSidebarIconMode()
  const palette = appearance.paletteFor(scheme, themeId)
  const isDefault = palette.id === DEFAULT_LIGHT_ID || palette.id === DEFAULT_DARK_ID
  return stxSidebarIconScreenStyle(scheme, palette, {
    mode: resolvedMode,
    active,
    tintHex: resolvedMode === 'theme' && isDefault ? BRAND_TINT_HEX : undefined,
  })
}

export function sidebarIconStroke(
  scheme: DesktopScheme,
  themeId: string,
  mode?: DesktopSidebarIconMode,
  _active = false,
): string {
  const resolvedMode = mode ?? appearance.selectedSidebarIconMode()
  if (resolvedMode === 'rex-green')
    return '#a3efa1'
  if (resolvedMode === 'monochrome')
    return '#f1f5f9'
  const palette = appearance.paletteFor(scheme, themeId)
  if (palette.id === DEFAULT_LIGHT_ID || palette.id === DEFAULT_DARK_ID)
    return '#ffffff'
  return sidebarIconColor(palette, resolvedMode)
}

export function sidebarIconTile(scheme: DesktopScheme, themeId?: string): string {
  const resolvedMode = appearance.selectedSidebarIconMode()
  if (resolvedMode === 'rex-green' || resolvedMode === 'monochrome')
    return '#3b3e45'
  const palette = themeId ? appearance.paletteFor(scheme, themeId) : undefined
  if (palette && (palette.id === DEFAULT_LIGHT_ID || palette.id === DEFAULT_DARK_ID))
    return BRAND_TINT_HEX
  return stxSidebarIconTile(scheme, palette)
}
