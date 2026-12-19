export type Role = 'owner' | 'admin' | 'billing' | 'member';
export type PlanId = 'starter' | 'growth' | 'scale';
export type Isolation = 'shared-rls' | 'schema' | 'database';
export type TenantStatus = 'active' | 'trialing' | 'past_due' | 'suspended';
export type MemberStatus = 'active' | 'invited' | 'suspended';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: PlanId;
  seats: number;
  isolation: Isolation;
  status: TenantStatus;
  region: string;
  createdAt: string;
  trialEndsAt?: string;
}

export interface Member {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: Role;
  status: MemberStatus;
  lastActiveAt: string | null;
  invitedAt?: string;
}

export interface Invoice {
  id: string;
  tenantId: string;
  number: string;
  issuedAt: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  status: 'paid' | 'open' | 'void';
  note?: string;
}

export interface AuditEntry {
  id: string;
  tenantId: string;
  seq: number;
  at: string;
  actorName: string;
  actorRole: Role;
  action: string;
  target: string;
  detail: string;
  prevHash: string;
  hash: string;
}

export interface Notification {
  id: string;
  tenantId: string;
  kind: 'billing' | 'team' | 'system';
  title: string;
  body: string;
  at: string;
  read: boolean;
}

export interface UsageDay {
  tenantId: string;
  date: string;
  apiCalls: number;
  activeUsers: number;
  storageGb: number;
}

export interface Session {
  memberId: string;
  tenantId: string;
  startedAt: string;
}

export interface State {
  tenants: Tenant[];
  members: Member[];
  invoices: Invoice[];
  audit: AuditEntry[];
  notifications: Notification[];
  usage: UsageDay[];
  session: Session | null;
}

export interface Toast {
  id: string;
  tone: 'ok' | 'warn' | 'error';
  title: string;
  body?: string;
}

export const PLANS: Record<
  PlanId,
  { name: string; pricePerSeat: number; includedSeats: number; maxSeats: number; apiCalls: number; storageGb: number; blurb: string }
> = {
  starter: {
    name: 'Starter',
    pricePerSeat: 29,
    includedSeats: 5,
    maxSeats: 10,
    apiCalls: 100_000,
    storageGb: 20,
    blurb: 'One team, one region. Shared schema with row-level policies.',
  },
  growth: {
    name: 'Growth',
    pricePerSeat: 59,
    includedSeats: 20,
    maxSeats: 50,
    apiCalls: 1_000_000,
    storageGb: 250,
    blurb: 'Schema per tenant, read replicas, 99.9% target.',
  },
  scale: {
    name: 'Scale',
    pricePerSeat: 99,
    includedSeats: 200,
    maxSeats: 500,
    apiCalls: 10_000_000,
    storageGb: 2000,
    blurb: 'Dedicated database per tenant, bring your own region.',
  },
};

export const ISOLATION_LABEL: Record<Isolation, string> = {
  'shared-rls': 'Shared schema + RLS',
  schema: 'Schema per tenant',
  database: 'Database per tenant',
};
