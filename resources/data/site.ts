/**
 * StorageHQ + cdnhq.org copy, navigation, API query reference, comparisons, and JSON-LD.
 * Crafted with stacks-marketing + stacks-unslop discipline (no em-dashes, verified claims only).
 */

export const site = {
  name: 'StorageHQ',
  host: 'storagehq.org',
  cdnHost: 'cdnhq.org',
  url: 'https://storagehq.org',
  repo: 'https://github.com/hqorgs/storagehq',
  headline: 'Every cloud bucket in one media-first console, with instant cdnhq.org transform URLs.',
  subheadline: 'Browse AWS S3, Google Cloud Storage, Hetzner Object Storage, Cloudflare R2, and Backblaze B2 side by side. Resize, reformat, crop, extract posters, and generate waveforms via URL query params with zero ffmpeg.',
  description: 'Media-first multi-cloud bucket manager and zero-ffmpeg on-the-fly image, video, audio, SVG, and font CDN API on cdnhq.org.',
}

export const navLinks = [
  { label: 'Buckets', href: '/dashboard' },
  { label: 'On-the-Fly API', href: '/docs/api' },
  { label: 'Free Optimizer', href: '/tools/image-optimizer' },
  { label: 'Compare', href: '/compare/cloudinary' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Mac App', href: '/download' },
]

export const dashboardNav = [
  { label: 'All Buckets', href: '/dashboard', icon: 'i-hugeicons-folder-02' },
  { label: 'Media Studio', href: '/dashboard/media', icon: 'i-hugeicons-image-02' },
  { label: 'Transform Presets', href: '/dashboard/presets', icon: 'i-hugeicons-magic-wand-01' },
  { label: 'cdnhq.org & CDNs', href: '/dashboard/cdn', icon: 'i-hugeicons-global' },
  { label: 'Security Policies', href: '/dashboard/policies', icon: 'i-hugeicons-shield-02' },
  { label: 'Audit & Webhooks', href: '/dashboard/audit', icon: 'i-hugeicons-file-search' },
  { label: 'Connections', href: '/dashboard/connections', icon: 'i-hugeicons-cloud-server' },
]

export const mediaPillars = [
  {
    icon: 'i-hugeicons-folder-02',
    title: 'All your buckets in one quiet UI',
    body: 'Connect AWS S3, Google Cloud Storage, Hetzner Object Storage, Cloudflare R2, Backblaze B2, and custom S3 endpoints. Switch between Masonry Gallery, Adaptive Grid, and Table views instantly.',
  },
  {
    icon: 'i-hugeicons-magic-wand-01',
    title: 'On-the-fly URL APIs via query params',
    body: 'Append ?w=1200&f=auto&q=82&focus=0.5,0.3 to resize, focal-crop, and negotiate AVIF or WebP on demand. Deterministic SHA-256 caching and singleflight deduplication keep origin load tiny.',
  },
  {
    icon: 'i-hugeicons-video-02',
    title: '100% pure TypeScript, zero ffmpeg',
    body: 'Built directly on ts-images, ts-avif, ts-webp, ts-heic, ts-jpeg, ts-png, ts-gif, ts-svg, ts-videos, ts-audio, ts-fonts, and zig-anti-virus. No ffmpeg binaries to patch or containerize.',
  },
  {
    icon: 'i-hugeicons-global',
    title: 'Clean cdnhq.org links or BYO CDN',
    body: 'Every bucket gets a short alias at https://<alias>.cdnhq.org/<path> (with path fallback on cdnhq.org/<alias>/<path>), or front your bucket with Cloudflare, CloudFront, Fastly, or Bunny.',
  },
  {
    icon: 'i-hugeicons-shield-02',
    title: 'Signed URLs and malware scanning',
    body: 'Lock private buckets behind constant-time HMAC-SHA256 ?sig= URLs, restrict allowed widths to prevent transform abuse, and scan uploads before decoding with zig-anti-virus.',
  },
  {
    icon: 'i-hugeicons-apple',
    title: 'Native macOS app built on AppKit',
    body: 'Compiled directly against macOS AppKit with Craft and STX (zero Electron or WebView). Browse buckets, tweak cdnhq.org transforms live, sign URLs with HMAC, and copy to clipboard in one click.',
  },
]

export const apiReferenceRows = [
  { media: 'Image', param: '?w=1200&h=630&fit=cover&focus=0.5,0.3', engine: 'ts-images', effect: 'Focal-point smart crop and Lanczos resize' },
  { media: 'Image', param: '?f=auto&q=82&dpr=2', engine: 'ts-images + ts-avif / ts-webp', effect: 'Negotiates AVIF/WebP from Accept header with Vary: Accept' },
  { media: 'Image', param: '?blur=8&grayscale=1&bg=0a0b0d', engine: 'ts-images', effect: 'Gaussian blur, grayscale, and matte fill for transparent PNG/WebP' },
  { media: 'Image', param: '?maxBytes=90000&placeholder=thumbhash', engine: 'ts-images', effect: 'Adaptive quality search to stay under byte budget + ThumbHash' },
  { media: 'Video', param: '?poster=1&at=3.5&w=800&f=webp', engine: 'ts-videos + ts-images', effect: 'Extracts frame poster and optimizes with zero ffmpeg' },
  { media: 'Video', param: '?t=10..25&f=hls', engine: 'ts-videos', effect: 'Keyframe-aligned trim and HLS/CMAF manifest packaging' },
  { media: 'Audio', param: '?waveform=1&samples=160&f=svg', engine: 'ts-audio', effect: 'Pure-TS peak extraction rendered as inline SVG waveform' },
  { media: 'Vector', param: '?optimize=1 or ?f=png&w=512', engine: '@stacksjs/ts-svg', effect: 'Lossless SVG optimization or pure-TS PNG/WebP rasterization' },
  { media: 'Font', param: '?f=woff2&subset=latin', engine: 'ts-fonts', effect: 'On-the-fly Brotli WOFF2 conversion and Latin subsetting' },
]

export const cloudinaryComparison = [
  { capability: 'Keep files in your own S3 / GCS / Hetzner / R2 buckets', storagehq: 'Yes, zero storage lock-in', cloudinary: 'Requires migrating media into Cloudinary storage' },
  { capability: 'Clean custom & managed CDN links', storagehq: '<alias>.cdnhq.org + BYO Cloudflare/CloudFront/Bunny', cloudinary: 'res.cloudinary.com (custom domain on higher tiers)' },
  { capability: 'Media processing runtime', storagehq: '100% pure-TS Stacks media libs (zero ffmpeg)', cloudinary: 'Proprietary black-box pipeline' },
  { capability: 'Pricing model', storagehq: 'Predictable flat plans or free MIT self-host', cloudinary: 'Complex credit meters across transforms, storage & bandwidth' },
  { capability: 'Native macOS Finder-like desktop app', storagehq: 'Included (Notarized Craft AppKit, zero Electron)', cloudinary: 'Web console only' },
]

export function structuredDataJson(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        'name': 'StorageHQ',
        'applicationCategory': 'DeveloperApplication',
        'operatingSystem': 'Web, macOS',
        'url': site.url,
        'description': site.description,
        'license': 'https://opensource.org/license/mit',
      },
    ],
  })
}
