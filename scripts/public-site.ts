import { renderString } from '@stacksjs/stx'
import { build, defaultConfig } from '@stacksjs/ts-css/engine'
import { formatBytes, STORAGE_PLAN_LIST } from '../app/Billing/limits'
import { generateSampleMediaPng } from '../app/Delivery/CdnGatewayService'
import { DEMO_BUCKETS, getStorageOverview } from '../app/Services/StorageCatalogService'
import {
  renderBucketResidencyMap,
  renderCdnSavingsSankey,
  renderImageRgbHistogramSvg,
  renderStorageTreemap,
} from '../app/Services/StorageVizService'
import { site } from '../resources/data/site'

/**
 * Make standalone SVGs loaded via `<img src="/....svg">` crisp on dark surfaces
 * without relying on parent CSS variables or inherited `currentColor`.
 */
function toStandaloneDarkSvg(svg: string): string {
  return svg
    .replaceAll('var(--sthq-color-surface-raised, #1e293b)', '#1e293b')
    .replaceAll('var(--sthq-color-surface-raised)', '#1e293b')
    .replaceAll('var(--sthq-color-line-strong, #334155)', '#334155')
    .replaceAll('var(--sthq-color-line-strong)', '#334155')
    .replaceAll('var(--sthq-color-panel, #0f172a)', '#0f172a')
    .replaceAll('var(--sthq-color-panel)', '#0f172a')
    .replaceAll('fill="currentColor"', 'fill="#cbd5e1"')
    .replaceAll('stroke="currentColor"', 'stroke="#94a3b8"')
    .replace('<svg ', '<svg font-family="-apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif" ')
}

// Only public content and sample data go into Pages. The workspace and APIs stay private.
const template = 'resources/marketing/public.stx'
const target = 'storage/framework/runtime/public-site'
const releaseVersion = '1.0.0-rc.5'
const dmgUrl = `https://github.com/hqorgs/storagehq/releases/download/v${releaseVersion}/StorageHQ-${releaseVersion}-darwin-arm64.dmg`

const overview = getStorageOverview()
const totals = {
  buckets: overview.totals.buckets,
  objects: overview.totals.totalObjects.toLocaleString('en-US'),
  storage: formatBytes(overview.totals.totalBytes),
  savingsPercent: overview.totals.avgSavingsPercent,
  hitRatio: overview.totals.avgHitRatio.toFixed(1),
}

const plans = STORAGE_PLAN_LIST.map(plan => ({
  id: plan.slug === 'self-host' ? 'free' : plan.slug,
  name: plan.name,
  badge: plan.highlighted ? 'Most popular' : '',
  cost: plan.monthlyCents ? `$${plan.monthlyCents / 100}` : 'Free',
  cadence: plan.monthlyCents ? '/month' : 'forever',
  detail: plan.monthlyCents
    ? `${plan.maxBuckets} buckets · ${plan.monthlyTransforms.toLocaleString('en-US')} transforms · ${plan.monthlyCdnEgressGb} GB of CDN traffic`
    : 'Run on your own infrastructure under the MIT licence.',
  highlights: plan.monthlyCents
    ? [
        `${plan.maxConnections} multi-cloud bucket connections`,
        `${plan.customCdnDomains} custom CNAMEs + <alias>.cdnhq.org`,
        'Zero-ffmpeg video posters & audio waveforms',
        'HMAC-signed URLs + zig-anti-virus scanning',
      ]
    : [
        'Unlimited S3, GCS, Hetzner, R2 & B2 buckets',
        'Pure-TS ts-images, ts-videos, ts-audio, ts-svg',
        'Named ?preset= templates & bucket policies',
        'Apple-notarized Mac app + @storagehq/sdk',
      ],
}))

const comparisonRows = [
  {
    capability: 'Original file ownership',
    storagehq: 'Your own S3, GCS, Hetzner, R2, or B2 buckets',
    cloudinary: 'Proprietary managed bucket',
    imgix: 'BYO bucket (per-origin-image tax)',
    cloudflare: 'Opaque Cloudflare Images IDs',
  },
  {
    capability: 'Clean CDN links & BYO CDN',
    storagehq: '<alias>.cdnhq.org + path fallback + BYO CNAME',
    cloudinary: 'res.cloudinary.com/<cloud>',
    imgix: '*.imgix.net (Imgix CDN only)',
    cloudflare: 'imagedelivery.net/<hash>/<id>',
  },
  {
    capability: 'Video, audio & SVG transforms',
    storagehq: 'Zero-ffmpeg ts-videos, ts-audio, ts-svg',
    cloudinary: 'Credit-metered video minutes',
    imgix: 'Separate Video API tier',
    cloudflare: 'Separate Stream product',
  },
  {
    capability: 'Palette, WCAG, ThumbHash & AV',
    storagehq: 'Built-in 5-swatch palette + WCAG + zav AV',
    cloudinary: 'Paid add-ons for moderation/color',
    imgix: 'Color palette via query param',
    cloudflare: 'Not included',
  },
  {
    capability: 'Pricing & self-hosting',
    storagehq: '$0 MIT self-host or flat $19-$59/mo',
    cloudinary: 'Credit tiers ($89-$224+/mo)',
    imgix: 'Per-1,000 origin images + bandwidth',
    cloudflare: '$5/100k stored + $1/100k delivered',
  },
  {
    capability: 'Native Mac app, SDK & MCP',
    storagehq: 'Craft AppKit Mac app + SDK + 9 MCP tools',
    cloudinary: 'Web UI + heavy SDKs',
    imgix: 'Web UI + SDKs',
    cloudflare: 'Web UI + REST API',
  },
]

const hqApps = [
  { name: 'InfraHQ', hint: 'Multi-Cloud', href: 'https://infrahq.org' },
  { name: 'BugHQ', hint: 'Errors', href: 'https://bughq.org' },
  { name: 'LogHQ', hint: 'Logs', href: 'https://loghq.org' },
  { name: 'StatusHQ', hint: 'Uptime', href: 'https://statushq.org' },
  { name: 'CommsHQ', hint: 'Mail', href: 'https://commshq.org' },
  { name: 'AnalyticsHQ', hint: 'Traffic', href: 'https://analyticshq.org' },
  { name: 'SearchHQ', hint: 'Search', href: 'https://searchhq.org' },
  { name: 'HQ.support', hint: 'Helpdesk', href: 'https://hq.support' },
]

const faqs = [
  {
    q: 'Do I have to move files out of my existing S3, GCS, Hetzner, R2, or B2 buckets?',
    a: 'No. StorageHQ connects directly to the buckets you already own via read-only or scoped credentials. Your originals stay in your own folder keys with zero migration and zero vendor lock-in.',
  },
  {
    q: 'How does StorageHQ transform media without installing ffmpeg?',
    a: 'Every image, video poster, audio waveform, and SVG optimization runs in pure TypeScript using first-party libraries: ts-images (AVIF/WebP/JPEG/PNG/ThumbHash/palette), ts-videos, ts-audio, and @stacksjs/ts-svg.',
  },
  {
    q: 'How do cdnhq.org URLs work with my own CDN or custom domain?',
    a: 'Every bucket gets a short subdomain (https://<alias>.cdnhq.org/<key>) and path fallback (https://cdnhq.org/<alias>/<key>). You can also attach your own Cloudflare, CloudFront, or Fastly CNAME (such as assets.yourdomain.com) in front of the exact same query API.',
  },
  {
    q: 'How do named presets and bucket policies stop resize abuse?',
    a: 'Define reusable SQLite-backed presets like ?preset=og-card or ?preset=avatar, then lock any bucket to allowedWidths, max pixel bounds (4096px / 16.7M px), strict preset-only mode, or HMAC-SHA256 signed URLs.',
  },
  {
    q: 'Is the macOS desktop app signed and notarized by Apple?',
    a: 'Yes. StorageHQ.app compiles natively with Craft AppKit for Apple Silicon (no Electron or WebView), is signed with Developer ID Application (Team 3JJRNQW6B7), notarized and stapled by Apple, and malware-scanned on Pantry via zav.',
  },
  {
    q: 'How does the Stacks 20% HQ bundle discount work?',
    a: 'When you subscribe to two or more eligible monthly HQ plans (such as StorageHQ + InfraHQ or BugHQ), you save 20% on base fees for 12 months. Run buddy hq:connect bughq, enable the bundle check, and confirm in your billing inbox.',
  },
]

const html = await renderString(
  await Bun.file(template).text(),
  { site, plans, totals, comparisonRows, hqApps, faqs, releaseVersion, dmgUrl },
  { options: { router: { enabled: false } }, processClientScripts: false },
)
const { css } = await build({ ...defaultConfig, content: [template] })

const samplePng = await generateSampleMediaPng(160, 100)
const map = toStandaloneDarkSvg(renderBucketResidencyMap(DEMO_BUCKETS))
const sankey = toStandaloneDarkSvg(renderCdnSavingsSankey())
const treemap = toStandaloneDarkSvg(renderStorageTreemap(DEMO_BUCKETS))
const histogram = toStandaloneDarkSvg(await renderImageRgbHistogramSvg(samplePng))

if (!html.includes('buddy hq:connect') || !plans.every(p => html.includes(p.name)) || !css.includes('.grid') || html.split('<script')[0]?.includes('{{'))
  throw new Error('Public page did not render completely')

await Bun.write(`${target}/index.html`, html)
await Bun.write(`${target}/pricing/index.html`, html.replace('href="#plans"', 'href="/#plans"'))
await Bun.write(`${target}/site.css`, css)
await Bun.write(`${target}/favicon.svg`, Bun.file('public/favicon.svg'))
await Bun.write(`${target}/favicon.ico`, Bun.file('public/favicon.ico'))
await Bun.write(`${target}/og-image.svg`, Bun.file('public/og-image.svg'))
await Bun.write(`${target}/robots.txt`, Bun.file('public/robots.txt'))
await Bun.write(`${target}/llms.txt`, Bun.file('public/llms.txt'))
await Bun.write(`${target}/sitemap.xml`, Bun.file('public/sitemap.xml'))
await Bun.write(`${target}/map.svg`, map)
await Bun.write(`${target}/sankey.svg`, sankey)
await Bun.write(`${target}/treemap.svg`, treemap)
await Bun.write(`${target}/histogram.svg`, histogram)

// The server entry stays outside the GitHub Pages artifact.
if (process.env.HQ_PUBLIC_SITE_ONLY === '1') {
  const release = 'storage/framework/runtime/public-release'
  await Bun.write(`${release}/plans.json`, JSON.stringify({
    product: site.name,
    currency: 'usd',
    preview: true,
    plans: STORAGE_PLAN_LIST.map(({ name, monthlyCents }) => ({ name, monthlyCents })),
  }))
  const filesToCopy = [
    'index.html',
    'pricing/index.html',
    'favicon.svg',
    'favicon.ico',
    'og-image.svg',
    'robots.txt',
    'llms.txt',
    'sitemap.xml',
    'map.svg',
    'sankey.svg',
    'treemap.svg',
    'histogram.svg',
    'site.css',
  ]
  for (const file of filesToCopy)
    await Bun.write(`${release}/${file}`, Bun.file(`${target}/${file}`))
  await Bun.write(`${release}/serve-public.ts`, Bun.file('scripts/serve-public.ts'))
}
