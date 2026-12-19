import { renderString } from '@stacksjs/stx'
import { build, defaultConfig } from '@stacksjs/ts-css/engine'
import { STORAGE_PLAN_LIST } from '../app/Billing/limits'
import { DEMO_BUCKETS } from '../app/Services/StorageCatalogService'
import { renderBucketResidencyMap } from '../app/Services/StorageVizService'
import { site } from '../resources/data/site'

// Only public content and sample data go into Pages. The workspace and APIs stay private.
const template = 'resources/marketing/public.stx'
const target = 'storage/framework/runtime/public-site'
const plans = STORAGE_PLAN_LIST.map(plan => ({
  name: plan.name,
  cost: plan.monthlyCents ? `$${plan.monthlyCents / 100}` : 'Free',
  detail: plan.monthlyCents ? `${plan.maxBuckets} buckets · ${plan.monthlyTransforms.toLocaleString("en-US")} transforms · ${plan.monthlyCdnEgressGb} GB of CDN traffic` : 'Run on your own infrastructure under the MIT licence.',
}))
const html = await renderString(await Bun.file(template).text(), { site, plans }, { options: { router: { enabled: false } }, processClientScripts: false })
const { css } = await build({ ...defaultConfig, content: [template] })
const map = renderBucketResidencyMap(DEMO_BUCKETS)
if (!html.includes('buddy hq:connect') || !plans.every(p => html.includes(p.name)) || !css.includes('.grid') || html.split('<script')[0]?.includes('{{'))
  throw new Error('Public page did not render completely')
await Bun.write(`${target}/index.html`, html)
await Bun.write(`${target}/pricing/index.html`, html.replace('href="#plans"', 'href="/#plans"'))
await Bun.write(`${target}/site.css`, css)
await Bun.write(`${target}/favicon.svg`, Bun.file('public/favicon.svg'))
await Bun.write(`${target}/map.svg`, map)

// The server entry stays outside the GitHub Pages artifact.
if (process.env.HQ_PUBLIC_SITE_ONLY === '1') {
  const release = 'storage/framework/runtime/public-release'
  await Bun.write(`${release}/plans.json`, JSON.stringify({
    product: site.name,
    currency: 'usd',
    preview: true,
    plans: STORAGE_PLAN_LIST.map(({ name, monthlyCents }) => ({ name, monthlyCents })),
  }))
  for (const file of ['index.html', 'pricing/index.html', 'favicon.svg', 'map.svg', 'site.css'])
    await Bun.write(`${release}/${file}`, Bun.file(`${target}/${file}`))
  await Bun.write(`${release}/serve-public.ts`, Bun.file('scripts/serve-public.ts'))
}
