import { Schema } from '@stacksjs/database'

export default async () => {
  await Schema.create('storage_connections', (table) => {
    table.id()
    table.bigInteger('team_id').index()
    table.string('provider').index() // aws | gcp | hetzner | r2 | backblaze | digitalocean | wasabi | custom
    table.string('label')
    table.string('region').default('us-east-1')
    table.string('endpoint').nullable()
    table.text('credentials_encrypted')
    table.string('status').default('connected')
    table.timestamps()
  })

  await Schema.create('buckets', (table) => {
    table.id()
    table.bigInteger('team_id').index()
    table.bigInteger('connection_id').index()
    table.string('provider').index()
    table.string('bucket_name')
    table.string('alias').unique() // powers https://<alias>.cdnhq.org/<key>
    table.string('region')
    table.string('visibility').default('public') // public | signed | private
    table.string('cdn_mode').default('cdnhq') // cdnhq | custom_domain | byo_cdn | direct
    table.string('custom_cdn_url').nullable()
    table.string('byo_cdn_provider').nullable() // cloudflare | cloudfront | fastly | bunny
    table.text('signing_secret_encrypted').nullable()
    table.boolean('malware_scan_enabled').default(true)
    table.boolean('auto_optimize_enabled').default(true)
    table.bigInteger('object_count').default(0)
    table.bigInteger('total_bytes').default(0)
    table.timestamp('last_indexed_at').nullable()
    table.timestamps()
  })

  await Schema.create('media_assets', (table) => {
    table.id()
    table.bigInteger('bucket_id').index()
    table.string('key').index()
    table.string('prefix').index()
    table.string('filename')
    table.string('ext')
    table.string('mime_type')
    table.string('media_kind').index() // image | video | audio | vector | font | document | other
    table.bigInteger('size_bytes').default(0)
    table.string('etag').nullable()
    table.integer('width').nullable()
    table.integer('height').nullable()
    table.integer('duration_ms').nullable()
    table.string('codec_summary').nullable()
    table.string('thumbhash').nullable()
    table.string('dominant_color').nullable()
    table.text('exif_json').nullable()
    table.text('waveform_json').nullable()
    table.string('scan_status').default('clean')
    table.timestamp('last_modified_at').nullable()
    table.timestamps()
  })

  await Schema.create('asset_derivatives', (table) => {
    table.id()
    table.bigInteger('asset_id').index()
    table.string('cache_key').unique()
    table.string('params_canonical')
    table.string('format')
    table.integer('width').nullable()
    table.integer('height').nullable()
    table.bigInteger('size_bytes').default(0)
    table.bigInteger('hit_count').default(0)
    table.timestamp('last_hit_at').nullable()
    table.timestamps()
  })

  await Schema.create('transform_presets', (table) => {
    table.id()
    table.bigInteger('bucket_id').index()
    table.string('name')
    table.string('query_string')
    table.timestamps()
  })
}
