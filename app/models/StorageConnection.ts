import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

export default defineModel({
  name: 'StorageConnection',
  table: 'storage_connections',
  primaryKey: 'id',
  autoIncrement: true,
  traits: {
    useTimestamps: true,
  },
  indexes: [
    { name: 'storage_connections_team_id_idx', columns: ['team_id'] },
    { name: 'storage_connections_provider_idx', columns: ['provider'] },
  ],
  attributes: {
    team_id: {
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
    label: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    region: {
      fillable: true,
      default: 'us-east-1',
      validation: { rule: schema.string() },
    },
    endpoint: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    credentials_encrypted: {
      type: 'text',
      fillable: true,
      required: true,
      hidden: true,
      validation: { rule: schema.string() },
    },
    status: {
      fillable: true,
      default: 'connected',
      validation: { rule: schema.string() },
    },
  },
})
