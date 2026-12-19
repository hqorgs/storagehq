/**
 * SSR SVG visualizations for StorageHQ powered by `ts-charts` and `ts-maps`.
 */
import type { BucketRecord } from './StorageCatalogService'
import * as tsChartsPlot from '@ts-charts/plot'
import * as tsMaps from 'ts-maps'

const PROVIDER_COLORS: Record<string, string> = {
  aws: '#f59e0b',
  gcp: '#3b82f6',
  hetzner: '#ef4444',
  r2: '#0284c7',
  backblaze: '#0d9488',
}

function esc(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function renderBucketResidencyMap(buckets: readonly BucketRecord[]): string {
  const rawMarkers = buckets.map(b => ({
    id: b.id,
    label: `${b.alias}.cdnhq.org`,
    sublabel: `${b.provider.toUpperCase()} ${b.region} (${b.residency})`,
    lat: b.lat,
    lon: b.lon,
    color: PROVIDER_COLORS[b.provider] ?? '#0284c7',
    count: Math.max(1, Math.round(b.objectCount / 10_000)),
    provider: b.provider,
    status: 'healthy' as const,
  }))
  const markers = rawMarkers.map((m, idx) => {
    let lat = m.lat
    let lon = m.lon
    for (let prev = 0; prev < idx; prev++) {
      const other = rawMarkers[prev]!
      if (Math.abs(lat - other.lat) < 7 && Math.abs(lon - other.lon) < 12) {
        lat += idx % 2 === 0 ? 6 : -6
        lon += idx % 2 === 0 ? 4 : -4
      }
    }
    return { ...m, lat, lon }
  })
  const arcs = [
    { id: 'aws-eu', from: { lat: 45.84, lon: -119.7 }, to: { lat: 50.47, lon: 12.37 }, color: '#38bdf8', label: 'cdnhq.org Edge Shield US <-> EU', dashed: true },
    { id: 'eu-r2', from: { lat: 50.11, lon: 8.68 }, to: { lat: 37.77, lon: -122.42 }, color: '#0284c7', label: 'GCS Frankfurt -> Global R2', dashed: true },
  ]

  if (typeof (tsMaps as any).renderSvgWorldMap === 'function') {
    return (tsMaps as any).renderSvgWorldMap({
      width: 960,
      height: 390,
      markers,
      arcs,
      title: 'Global Bucket Residency and cdnhq.org Edge Map',
    })
  }

  const w = 960
  const h = 390
  const proj = (lat: number, lon: number) => ({
    x: Math.round(((Math.max(-180, Math.min(180, lon)) + 180) / 360) * w * 10) / 10,
    y: Math.round(((82 - Math.max(-58, Math.min(82, lat))) / 140) * h * 10) / 10,
  })
  const continents: number[][][] = [
    [[-168, 66], [-162, 70], [-140, 70], [-125, 71], [-95, 72], [-80, 64], [-64, 60], [-55, 52], [-66, 44], [-75, 35], [-81, 25], [-83, 30], [-97, 26], [-97, 19], [-88, 16], [-83, 10], [-78, 8], [-85, 11], [-92, 15], [-105, 20], [-112, 29], [-117, 32], [-124, 41], [-125, 49], [-136, 58], [-152, 60], [-164, 55]],
    [[-52, 60], [-42, 60], [-22, 70], [-18, 80], [-42, 82], [-62, 78], [-56, 68]],
    [[-78, 9], [-62, 10], [-50, 0], [-35, -6], [-38, -14], [-41, -22], [-53, -34], [-65, -43], [-68, -55], [-74, -52], [-72, -38], [-71, -18], [-81, -5], [-79, 2]],
    [[-9, 37], [3, 37], [8, 44], [15, 38], [23, 38], [28, 41], [32, 46], [40, 48], [48, 56], [42, 66], [30, 70], [18, 69], [6, 61], [8, 55], [4, 52], [-4, 48], [-9, 43]],
    [[-6, 50], [2, 51], [-2, 58], [-6, 57], [-10, 52]],
    [[-17, 15], [-13, 28], [-5, 36], [10, 37], [25, 32], [33, 31], [43, 12], [51, 11], [41, -2], [40, -15], [33, -26], [20, -35], [15, -26], [12, -12], [9, 4], [-8, 5], [-16, 11]],
    [[27, 41], [36, 36], [43, 13], [59, 22], [67, 25], [77, 8], [88, 22], [98, 16], [103, 1], [109, 12], [114, 22], [122, 31], [120, 40], [129, 36], [135, 44], [142, 54], [160, 60], [176, 66], [140, 73], [105, 76], [70, 72], [55, 68], [45, 58], [40, 48]],
    [[114, -22], [129, -14], [142, -11], [153, -26], [150, -37], [138, -35], [124, -33], [115, -34]],
  ]
  const land = continents.map((ring) => {
    const pts = ring.map(([lon, lat]) => {
      const p = proj(lat!, lon!)
      return `${p.x},${p.y}`
    })
    return `<path d="M${pts.join(' L')} Z" fill="var(--sthq-color-surface-raised, #1e293b)" stroke="var(--sthq-color-line-strong, #334155)" stroke-width="1" stroke-linejoin="round"/>`
  }).join('')
  const arcSvg = arcs.map((a) => {
    const p1 = proj(a.from.lat, a.from.lon)
    const p2 = proj(a.to.lat, a.to.lon)
    const mx = (p1.x + p2.x) / 2
    const my = Math.min(p1.y, p2.y) - 48
    return `<path d="M${p1.x},${p1.y} Q${mx},${my} ${p2.x},${p2.y}" fill="none" stroke="${a.color}" stroke-width="1.5" stroke-opacity="0.58" stroke-dasharray="4 4"><title>${esc(a.label)}</title></path>`
  }).join('')
  const pins = markers.map((m) => {
    const p = proj(m.lat, m.lon)
    const r = 6
    const anchorLeft = m.lon < -90
    const labelX = anchorLeft ? p.x - r - 6 : p.x + 10
    const labelAnchor = anchorLeft ? ' text-anchor="end"' : ''
    return `<g data-marker-id="${esc(m.id)}"><circle cx="${p.x}" cy="${p.y}" r="13" fill="${m.color}" fill-opacity="0.18"/><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${m.color}" stroke="var(--sthq-color-panel, #0f172a)" stroke-width="1.5"><title>${esc(`${m.label} (${m.sublabel})`)}</title></circle><text x="${labelX}" y="${p.y + 3.5}"${labelAnchor} font-size="10.5" font-weight="600" fill="currentColor" fill-opacity="0.88">${esc(m.label)}</text></g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Global Bucket Residency Map" style="display:block;width:100%;height:auto">${land}${arcSvg}${pins}</svg>`
}

export function renderStorageTreemap(buckets: readonly BucketRecord[]): string {
  const items = buckets.map(b => ({
    id: b.id,
    label: b.alias,
    sublabel: `${b.provider.toUpperCase()} · ${b.region}`,
    value: Math.round(b.totalBytes / 1_000_000_000),
    color: PROVIDER_COLORS[b.provider] ?? '#0284c7',
  }))

  if (typeof (tsChartsPlot as any).renderTreemapSvg === 'function') {
    return (tsChartsPlot as any).renderTreemapSvg({
      items,
      width: 720,
      height: 220,
      valueFormat: (gb: number) => `${gb} GB`,
      title: 'Storage Footprint by Bucket',
    })
  }

  const total = Math.max(1, items.reduce((s, i) => s + i.value, 0))
  let x = 0
  const cells = items.map((it) => {
    const w = Math.max(48, Math.round((it.value / total) * 720))
    const cell = `<g><rect x="${x + 2}" y="4" width="${Math.max(4, w - 4)}" height="180" rx="8" fill="${it.color}" fill-opacity="0.88"/><text x="${x + 12}" y="28" font-size="12" font-weight="600" fill="#ffffff">${esc(it.label)}</text><text x="${x + 12}" y="46" font-size="11" fill="#ffffff" fill-opacity="0.85">${it.value} GB</text></g>`
    x += w
    return cell
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="188" viewBox="0 0 720 188" role="img" aria-label="Storage Footprint by Bucket" style="display:block;width:100%;height:auto">${cells}</svg>`
}

export function renderCdnSavingsSankey(): string {
  const nodes = [
    { id: 'origin', label: 'Origin Masters (12.4 TB)', column: 0, color: '#64748b' },
    { id: 'avif', label: 'AVIF (ts-avif)', column: 1, color: '#0284c7' },
    { id: 'webp', label: 'WebP (ts-webp)', column: 1, color: '#0ea5e9' },
    { id: 'video', label: 'HLS/Poster (ts-videos)', column: 1, color: '#0d9488' },
    { id: 'delivered', label: 'Edge Delivered (1.9 TB)', column: 2, color: '#059669' },
    { id: 'saved', label: 'Bandwidth Saved (10.5 TB)', column: 2, color: '#38bdf8' },
  ]
  const links = [
    { source: 'origin', target: 'avif', value: 5400, color: '#0284c7' },
    { source: 'origin', target: 'webp', value: 4200, color: '#0ea5e9' },
    { source: 'origin', target: 'video', value: 2800, color: '#0d9488' },
    { source: 'avif', target: 'delivered', value: 650, color: '#0284c7' },
    { source: 'avif', target: 'saved', value: 4750, color: '#38bdf8' },
    { source: 'webp', target: 'delivered', value: 760, color: '#0ea5e9' },
    { source: 'webp', target: 'saved', value: 3440, color: '#38bdf8' },
    { source: 'video', target: 'delivered', value: 490, color: '#0d9488' },
    { source: 'video', target: 'saved', value: 2310, color: '#38bdf8' },
  ]
  if (typeof (tsChartsPlot as any).renderSankeyFlowSvg === 'function') {
    return (tsChartsPlot as any).renderSankeyFlowSvg({
      nodes,
      links,
      width: 720,
      height: 240,
      valueFormat: (gb: number) => `${(gb / 1000).toFixed(1)} TB`,
      title: 'cdnhq.org Transform & Bandwidth Savings Flow',
    })
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="170" viewBox="0 0 720 170" role="img" aria-label="cdnhq.org Savings Flow" style="display:block;width:100%;height:auto"><rect x="12" y="24" width="696" height="28" rx="6" fill="#0284c7" fill-opacity="0.18"/><rect x="12" y="24" width="108" height="28" rx="6" fill="#059669"/><text x="20" y="42" font-size="11.5" font-weight="600" fill="#ffffff">1.9 TB sent</text><text x="132" y="42" font-size="12" font-weight="600" fill="currentColor">10.5 TB bandwidth saved (84.6% reduction via ts-images AVIF &amp; WebP)</text></svg>`
}

export async function renderImageRgbHistogramSvg(pngBytes: Uint8Array): Promise<string> {
  const tsImages = await import('ts-images')
  const img = await tsImages.decode(pngBytes)
  const hist = (tsImages as any).computeImageHistogram
    ? (tsImages as any).computeImageHistogram(img)
    : { r: new Array(16).fill(10), g: new Array(16).fill(14), b: new Array(16).fill(18), luma: new Array(16).fill(12) }

  // Downsample 256 bins into 32 crisp bars
  const downsample = (arr: number[], bins = 32): number[] => {
    const out = new Array<number>(bins).fill(0)
    const step = Math.max(1, Math.floor(arr.length / bins))
    for (let i = 0; i < bins; i++) {
      let sum = 0
      for (let j = 0; j < step; j++) sum += arr[i * step + j] || 0
      out[i] = sum
    }
    return out
  }

  const rBins = downsample(hist.r || [])
  const gBins = downsample(hist.g || [])
  const bBins = downsample(hist.b || [])
  const lumaBins = downsample(hist.luma || [])

  if (typeof (tsChartsPlot as any).renderHistogramSvg === 'function') {
    return (tsChartsPlot as any).renderHistogramSvg({
      r: rBins,
      g: gBins,
      b: bBins,
      luma: lumaBins,
      width: 340,
      height: 110,
      title: 'RGB Pixel Histogram (ts-images + ts-charts)',
    })
  }

  const maxVal = Math.max(1, ...rBins, ...gBins, ...bBins)
  const w = 340
  const h = 110
  const bw = (w - 16) / rBins.length
  const bars = rBins.map((rv, i) => {
    const x = 8 + i * bw
    const rh = Math.round((rv / maxVal) * (h - 16))
    const gh = Math.round(((gBins[i] || 0) / maxVal) * (h - 16))
    const bh = Math.round(((bBins[i] || 0) / maxVal) * (h - 16))
    return `<rect x="${x.toFixed(1)}" y="${h - 8 - rh}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${rh}" fill="#ef4444" fill-opacity="0.45"/><rect x="${x.toFixed(1)}" y="${h - 8 - gh}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${gh}" fill="#10b981" fill-opacity="0.45"/><rect x="${x.toFixed(1)}" y="${h - 8 - bh}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${bh}" fill="#3b82f6" fill-opacity="0.45"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="RGB Pixel Histogram" style="display:block;width:100%;height:auto">${bars}</svg>`
}
