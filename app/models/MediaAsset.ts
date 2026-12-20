import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

export default defineModel({
  name: 'MediaAsset',
  table: 'media_assets',
  primaryKey: 'id',
  autoIncrement: true,
  traits: {
    useTimestamps: true,
  },
  indexes: [
    { name: 'media_assets_bucket_id_idx', columns: ['bucket_id'] },
    { name: 'media_assets_key_idx', columns: ['key'] },
    { name: 'media_assets_prefix_idx', columns: ['prefix'] },
    { name: 'media_assets_media_kind_idx', columns: ['media_kind'] },
  ],
  attributes: {
    bucket_id: {
      type: 'bigint',
      fillable: true,
      required: true,
      validation: { rule: schema.number().integer() },
    },
    key: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    prefix: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    filename: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    ext: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    mime_type: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    media_kind: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    size_bytes: {
      type: 'bigint',
      fillable: true,
      default: 0,
      validation: { rule: schema.number().integer() },
    },
    etag: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    width: {
      type: 'integer',
      fillable: true,
      nullable: true,
      validation: { rule: schema.number().integer().optional() },
    },
    height: {
      type: 'integer',
      fillable: true,
      nullable: true,
      validation: { rule: schema.number().integer().optional() },
    },
    duration_ms: {
      type: 'integer',
      fillable: true,
      nullable: true,
      validation: { rule: schema.number().integer().optional() },
    },
    codec_summary: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    thumbhash: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    dominant_color: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    exif_json: {
      type: 'text',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    waveform_json: {
      type: 'text',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    scan_status: {
      fillable: true,
      default: 'clean',
      validation: { rule: schema.string() },
    },
    last_modified_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
  },
})
