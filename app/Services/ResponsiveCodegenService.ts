/**
 * Zero-FFmpeg Responsive Media Codegen for `cdnhq.org`.
 * Generates production-ready `<picture>`, STX `<CdnImage />`, Vue, React/Next.js,
 * Astro, and `curl` snippets from a bucket alias, object key, and breakpoint list.
 */
import { buildCdnHqUrl } from '../Delivery/CdnGatewayService'

export interface ResponsiveCodegenInput {
  alias: string
  key: string
  alt?: string
  widths?: number[]
  quality?: number
  fit?: 'cover' | 'contain' | 'inside' | 'fill'
  focus?: string
  preset?: string
  customDomain?: string
  subdomain?: boolean
  sizes?: string
  priority?: boolean
}

export interface ResponsiveCodegenResult {
  primaryUrl: string
  avifSrcset: string
  webpSrcset: string
  fallbackSrcset: string
  snippets: {
    htmlPicture: string
    stx: string
    nextjsLoader: string
    vue: string
    curl: string
  }
}

export function generateResponsiveCodegen(input: ResponsiveCodegenInput): ResponsiveCodegenResult {
  const widths = (input.widths && input.widths.length ? input.widths : [320, 640, 960, 1280, 1920])
    .map(w => Math.max(64, Math.min(4096, Math.round(w))))
    .sort((a, b) => a - b)
  const q = input.quality ?? 82
  const fit = input.fit ?? 'cover'
  const alt = (input.alt || input.key.split('/').pop() || 'Media asset').replace(/"/g, '&quot;')
  const sizes = input.sizes || '(max-width: 768px) 100vw, (max-width: 1280px) 80vw, 1200px'

  const urlFor = (w: number, f: string) => buildCdnHqUrl({
    alias: input.alias,
    key: input.key,
    customDomain: input.customDomain,
    subdomain: input.subdomain !== false,
    params: {
      ...(input.preset ? { preset: input.preset } : { w, fit, q }),
      f,
      ...(input.focus ? { focus: input.focus } : {}),
    },
  })

  const avifSrcset = widths.map(w => `${urlFor(w, 'avif')} ${w}w`).join(', ')
  const webpSrcset = widths.map(w => `${urlFor(w, 'webp')} ${w}w`).join(', ')
  const fallbackSrcset = widths.map(w => `${urlFor(w, 'jpeg')} ${w}w`).join(', ')
  const primaryUrl = urlFor(widths[Math.floor(widths.length / 2)] || 1200, 'auto')

  const loadingAttr = input.priority ? 'fetchpriority="high" decoding="sync"' : 'loading="lazy" decoding="async"'

  const htmlPicture = [
    '<picture>',
    `  <source type="image/avif" srcset="${avifSrcset}" sizes="${sizes}" />`,
    `  <source type="image/webp" srcset="${webpSrcset}" sizes="${sizes}" />`,
    `  <img src="${primaryUrl}" srcset="${fallbackSrcset}" sizes="${sizes}" alt="${alt}" ${loadingAttr} />`,
    '</picture>',
  ].join('\n')

  const stx = `<CdnImage alias="${input.alias}" src="${input.key}" ${input.preset ? `preset="${input.preset}"` : `:widths="[${widths.join(', ')}]" fit="${fit}" :q="${q}"`} f="auto" sizes="${sizes}" alt="${alt}" />`

  const nextjsLoader = [
    `export function cdnhqLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {`,
    `  const host = '${input.customDomain || `${input.alias}.cdnhq.org`}'`,
    `  return \`https://\${host}/\${src.replace(/^\\/+/, '')}?w=\${width}&fit=${fit}&f=auto&q=\${quality || ${q}}\``,
    `}`,
  ].join('\n')

  const vue = [
    '<template>',
    `  <picture>`,
    `    <source type="image/avif" srcset="${avifSrcset}" sizes="${sizes}" />`,
    `    <img src="${primaryUrl}" alt="${alt}" ${loadingAttr} />`,
    `  </picture>`,
    '</template>',
  ].join('\n')

  const curl = `curl -sI -H "Accept: image/avif,image/webp,*/*" "${primaryUrl}"`

  return {
    primaryUrl,
    avifSrcset,
    webpSrcset,
    fallbackSrcset,
    snippets: { htmlPicture, stx, nextjsLoader, vue, curl },
  }
}
