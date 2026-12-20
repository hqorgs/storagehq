import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

export default defineModel({
  name: 'TransformPreset',
  table: 'transform_presets',
  primaryKey: 'id',
  autoIncrement: true,
  traits: {
    useTimestamps: true,
  },
  indexes: [
    { name: 'transform_presets_bucket_id_idx', columns: ['bucket_id'] },
  ],
  attributes: {
    bucket_id: {
      type: 'bigint',
      fillable: true,
      required: true,
      validation: { rule: schema.number().integer() },
    },
    name: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    query_string: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
  },
})
