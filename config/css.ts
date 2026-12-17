import type { CssOptions } from '@stacksjs/ts-css/engine'

const ROLES = [
  'fg', 'fg-strong', 'fg-muted', 'fg-soft', 'fg-subtle',
  'page', 'content', 'panel', 'field', 'surface', 'surface-raised', 'surface-sunken',
  'surface-hover', 'surface-raised-hover', 'surface-sunken-hover', 'field-hover',
  'inverse', 'inverse-ink', 'line', 'line-strong', 'line-hover', 'link', 'link-hover',
  ...['accent', 'info', 'success', 'warning', 'danger', 'secondary'].flatMap(tone => [
    tone, `${tone}-solid`, `${tone}-solid-hover`, `${tone}-ink`, `${tone}-soft`, `${tone}-soft-ink`,
  ]),
  'danger-fg', 'danger-line',
] as const

const roles = Object.fromEntries(ROLES.map(role => [role, `var(--sthq-color-${role})`]))

const TEXT_SIZES = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl'] as const
const fontSize = Object.fromEntries(
  TEXT_SIZES.map((size): [string, [string, { lineHeight: string }]] => [
    size,
    [`var(--sthq-text-${size})`, { lineHeight: `var(--sthq-leading-${size})` }],
  ]),
)

export default {
  content: [
    './resources/views/**/*.{stx,html}',
    './resources/**/*.{stx,html}',
    './storage/framework/defaults/resources/views/**/*.{stx,html}',
    './storage/framework/defaults/resources/components/**/*.{stx,html}',
    './node_modules/@stacksjs/error-handling/dist/views/**/*.{stx,html}',
  ],
  minify: false,
  theme: {
    fontFamily: {
      sans: ['var(--sthq-font-sans)'],
      mono: ['var(--sthq-font-mono)'],
    },
    fontSize,
    boxShadow: {
      xs: 'var(--sthq-shadow-xs)',
      sm: 'var(--sthq-shadow-sm)',
      DEFAULT: 'var(--sthq-shadow-sm)',
      md: 'var(--sthq-shadow-md)',
      lg: 'var(--sthq-shadow-lg)',
      xl: 'var(--sthq-shadow-xl)',
    },
    extend: {
      colors: roles,
      borderRadius: {
        control: 'var(--sthq-radius-control)',
        panel: 'var(--sthq-radius-panel)',
        pill: 'var(--sthq-radius-pill)',
      },
    },
  },
} satisfies CssOptions
