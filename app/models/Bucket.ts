import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

export default defineModel({
  name: 'Bucket',
  table: 'buckets',
  primaryKey: 'id',
  autoIncrement: true,
  traits: {
    useTimestamps: true,
  },
  indexes: [
    { name: 'buckets_team_id_idx', columns: ['team_id'] },
    { name: 'buckets_connection_id_idx', columns: ['connection_id'] },
    { name: 'buckets_provider_idx', columns: ['provider'] },
  ],
  attributes: {
    team_id: {
      type: 'bigint',
      fillable: true,
      required: true,
      validation: { rule: schema.number().integer() },
    },
    connection_id: {
      type: 'bigint',
      fillable: true,
      required: true,
      validation: { rule: schema.number().integer() },
    },
    provider: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    bucket_name: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    alias: {
      fillable: true,
      required: true,
      unique: true,
      validation: { rule: schema.string() },
    },
    region: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    visibility: {
      fillable: true,
      default: 'public',
      validation: { rule: schema.string() },
    },
    cdn_mode: {
      fillable: true,
      default: 'cdnhq',
      validation: { rule: schema.string() },
    },
    custom_cdn_url: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    byo_cdn_provider: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    signing_secret_encrypted: {
      type: 'text',
      fillable: true,
      nullable: true,
      hidden: true,
      validation: { rule: schema.string().optional() },
    },
    malware_scan_enabled: {
      type: 'boolean',
      fillable: true,
      default: true,
      validation: { rule: schema.boolean() },
    },
    auto_optimize_enabled: {
      type: 'boolean',
      fillable: true,
      default: true,
      validation: { rule: schema.boolean() },
    },
    object_count: {
      type: 'bigint',
      fillable: true,
      default: 0,
      validation: { rule: schema.number().integer() },
    },
    total_bytes: {
      type: 'bigint',
      fillable: true,
      default: 0,
      validation: { rule: schema.number().integer() },
    },
    last_indexed_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
  },
})
