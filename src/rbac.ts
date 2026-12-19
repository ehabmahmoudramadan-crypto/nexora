import type { Role } from './types';

export type Perm =
  | 'tenant.view'
  | 'tenant.manage'
  | 'tenant.create'
  | 'member.view'
  | 'member.invite'
  | 'member.role'
  | 'member.remove'
  | 'billing.view'
  | 'billing.manage'
  | 'audit.view'
  | 'analytics.view'
  | 'notifications.manage';

export const ROLE_MATRIX: Record<Role, Perm[]> = {
  owner: [
    'tenant.view', 'tenant.manage', 'tenant.create', 'member.view', 'member.invite',
    'member.role', 'member.remove', 'billing.view', 'billing.manage', 'audit.view',
    'analytics.view', 'notifications.manage',
  ],
  admin: [
    'tenant.view', 'member.view', 'member.invite', 'member.role', 'member.remove',
    'billing.view', 'audit.view', 'analytics.view', 'notifications.manage',
  ],
  billing: ['tenant.view', 'member.view', 'billing.view', 'billing.manage', 'analytics.view', 'notifications.manage'],
  member: ['tenant.view', 'member.view', 'analytics.view', 'notifications.manage'],
};

export const can = (role: Role | undefined, perm: Perm): boolean =>
  !!role && ROLE_MATRIX[role].includes(perm);

export const PERM_LABEL: Record<Perm, string> = {
  'tenant.view': 'View tenant',
  'tenant.manage': 'Manage tenant settings',
  'tenant.create': 'Create tenants',
  'member.view': 'View team',
  'member.invite': 'Invite members',
  'member.role': 'Change roles',
  'member.remove': 'Remove members',
  'billing.view': 'View billing',
  'billing.manage': 'Change plan and seats',
  'audit.view': 'Read audit log',
  'analytics.view': 'View analytics',
  'notifications.manage': 'Manage notifications',
};

/** Who to point at when a role is missing a permission. */
export const PERM_OWNER: Record<Perm, string> = {
  'tenant.view': 'an owner or admin',
  'tenant.manage': 'an owner',
  'tenant.create': 'an owner',
  'member.view': 'an owner or admin',
  'member.invite': 'an owner or admin',
  'member.role': 'an owner or admin',
  'member.remove': 'an owner or admin',
  'billing.view': 'an owner or billing manager',
  'billing.manage': 'an owner or billing manager',
  'audit.view': 'an owner or admin',
  'analytics.view': 'any member',
  'notifications.manage': 'any member',
};
