import { describe, expect, it } from 'bun:test'
import {
  defaultThemes,
  desktopTheme,
  paletteFor,
  selectedTheme,
  selectTheme,
  themeOptions,
} from '../../resources/native/desktop/appearance'

describe('StorageHQ desktop appearance', () => {
  it('exposes the full 41-theme Rex catalog with StorageHQ monochrome studio defaults', () => {
    expect(defaultThemes).toEqual({ light: 'silver-point-light', dark: 'charcoal-atelier' })
    expect(themeOptions('light').length).toBe(14)
    expect(themeOptions('dark').length).toBe(27)
    expect(paletteFor('light').id).toBe('silver-point-light')
    expect(paletteFor('dark').id).toBe('charcoal-atelier')
  })

  it('persists light and dark theme choices independently', () => {
    const store = new Map<string, string>()
    const prevCraft = (globalThis as Record<string, any>).craft
    const posted: Array<Record<string, unknown>> = []
    ;(globalThis as Record<string, any>).craft = {
      storage: {
        getSync: (key: string) => store.get(key) ?? null,
        setSync: (key: string, val: string) => { store.set(key, val) },
      },
      desktop: {
        post: (payload: Record<string, unknown>) => { posted.push(payload) },
      },
    }
    try {
      expect(selectedTheme('light')).toBe('silver-point-light')
      expect(selectedTheme('dark')).toBe('charcoal-atelier')
      selectTheme('dark', 'oxblood-library')
      expect(selectedTheme('dark')).toBe('oxblood-library')
      expect(posted[0]).toEqual({ type: 'storagehq:theme', scheme: 'dark', id: 'oxblood-library' })
      expect(desktopTheme('dark', 'oxblood-library').pane.backgroundColor).toContain('color(display-p3')
    }
    finally {
      ;(globalThis as Record<string, any>).craft = prevCraft
    }
  })
})
