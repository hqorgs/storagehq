import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

export default defineModel({
  name: 'AssetDerivative',
  table: 'asset_derivatives',
  primaryKey: 'id',
  autoIncrement: true,
  traits: {
    useTimestamps: true,
  },
  indexes: [
    { name: 'asset_derivatives_asset_id_idx', columns: ['asset_id'] },
  ],
  attributes: {
    asset_id: {
      type: 'bigint',
      fillable: true,
      required: true,
      validation: { rule: schema.number().integer() },
    },
    cache_key: {
      fillable: true,
      required: true,
      unique: true,
      validation: { rule: schema.string() },
    },
    params_canonical: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    format: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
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
    size_bytes: {
      type: 'bigint',
      fillable: true,
      default: 0,
      validation: { rule: schema.number().integer() },
    },
    hit_count: {
      type: 'bigint',
      fillable: true,
      default: 0,
      validation: { rule: schema.number().integer() },
    },
    last_hit_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
  },
})
