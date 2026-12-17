import storagehqConfig from '../../config/storagehq'

export type StoragePermission = keyof typeof storagehqConfig.teamPermissions

export function rolesFor(permission: StoragePermission): readonly string[] {
  return storagehqConfig.teamPermissions[permission]
}

export function roleCan(role: string | null | undefined, permission: StoragePermission): boolean {
  return typeof role === 'string' && rolesFor(permission).includes(role)
}

export function teamCan(permission: StoragePermission): `team:${string}` {
  return `team:${rolesFor(permission).join(',')}`
}
