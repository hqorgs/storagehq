import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

export default defineModel({
  name: 'User',
  table: 'users',
  primaryKey: 'id',
  autoIncrement: true,
  traits: {
    useUuid: true,
    useTimestamps: true,
  },
  attributes: {
    name: {
      fillable: true,
      required: true,
      validation: { rule: schema.string() },
    },
    email: {
      fillable: true,
      required: true,
      unique: true,
      validation: { rule: schema.string().email() },
    },
    password: {
      fillable: true,
      required: true,
      hidden: true,
      validation: { rule: schema.string() },
    },
    avatar: {
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    email_verified_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    remember_token: {
      fillable: true,
      nullable: true,
      hidden: true,
      validation: { rule: schema.string().optional() },
    },
    password_changed_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    last_login_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    disabled_at: {
      type: 'timestamp',
      fillable: true,
      nullable: true,
      validation: { rule: schema.string().optional() },
    },
    two_factor_secret: {
      fillable: true,
      nullable: true,
      hidden: true,
      validation: { rule: schema.string().optional() },
    },
    two_factor_enabled: {
      type: 'boolean',
      fillable: true,
      default: false,
      validation: { rule: schema.boolean() },
    },
    two_factor_last_used_step: {
      type: 'bigint',
      fillable: true,
      nullable: true,
      validation: { rule: schema.number().integer().optional() },
    },
  },
})
