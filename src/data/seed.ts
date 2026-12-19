import { sha256 } from '../lib/hash';
import { mulberry32, hashSeed } from '../lib/rng';
import { PLANS } from '../types';
import type { AuditEntry, Invoice, Member, Notification, Role, State, Tenant, UsageDay } from '../types';

const DAY = 86_400_000;
const now = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
const monthStart = (offset: number) => {
  const d = new Date(now);
  d.setDate(1);
  d.setHours(9, 0, 0, 0);
  d.setMonth(d.getMonth() + offset);
  return d.getTime();
};

const tenants: Tenant[] = [
  {
    id: 't_meridian', name: 'Meridian Health', slug: 'meridian-health', plan: 'growth', seats: 18,
    isolation: 'schema', status: 'active', region: 'eu-central-1', createdAt: iso(now - 640 * DAY),
  },
  {
    id: 't_kestrel', name: 'Kestrel Logistics', slug: 'kestrel-logistics', plan: 'scale', seats: 140,
    isolation: 'database', status: 'active', region: 'us-east-1', createdAt: iso(now - 480 * DAY),
  },
  {
    id: 't_fernway', name: 'Fernway Studio', slug: 'fernway-studio', plan: 'starter', seats: 4,
    isolation: 'shared-rls', status: 'trialing', region: 'us-east-1', createdAt: iso(now - 11 * DAY),
    trialEndsAt: iso(now + 3 * DAY),
  },
  {
    id: 't_halberd', name: 'Halberd & Co', slug: 'halberd-and-co', plan: 'growth', seats: 12,
    isolation: 'schema', status: 'past_due', region: 'uk-south-1', createdAt: iso(now - 300 * DAY),
  },
  {
    id: 't_tidewater', name: 'Tidewater Labs', slug: 'tidewater-labs', plan: 'starter', seats: 6,
    isolation: 'shared-rls', status: 'suspended', region: 'ap-south-1', createdAt: iso(now - 210 * DAY),
  },
];

const m = (
  id: string, tenantId: string, name: string, email: string, role: Role,
  status: Member['status'] = 'active', lastActiveDaysAgo: number | null = 1,
): Member => ({
  id, tenantId, name, email, role, status,
  lastActiveAt: lastActiveDaysAgo === null ? null : iso(now - lastActiveDaysAgo * DAY),
  invitedAt: status === 'invited' ? iso(now - 2 * DAY) : undefined,
});

const members: Member[] = [
  m('u_rania', 't_meridian', 'Rania Fadel', 'rania@meridian.health', 'owner', 'active', 0),
  m('u_peter', 't_meridian', 'Peter Nkemelu', 'peter@meridian.health', 'admin', 'active', 1),
  m('u_sofia', 't_meridian', 'Sofia Brandt', 'sofia@meridian.health', 'billing', 'active', 4),
  m('u_yusuf', 't_meridian', 'Yusuf Adeyemi', 'yusuf@meridian.health', 'member', 'active', 2),
  m('u_claire', 't_meridian', 'Claire Voss', 'claire@meridian.health', 'member', 'invited', null),
  m('u_daniel', 't_kestrel', 'Daniel Osei', 'daniel@kestrel.example', 'owner', 'active', 0),
  m('u_marisol', 't_kestrel', 'Marisol Vega', 'marisol@kestrel.example', 'admin', 'active', 1),
  m('u_tobias', 't_kestrel', 'Tobias Lund', 'tobias@kestrel.example', 'billing', 'active', 6),
  m('u_ifeoma', 't_kestrel', 'Ifeoma Chukwu', 'ifeoma@kestrel.example', 'member', 'active', 3),
  m('u_amina', 't_fernway', 'Amina Saqr', 'amina@fernway.studio', 'owner', 'active', 0),
  m('u_jonas', 't_fernway', 'Jonas Reuter', 'jonas@fernway.studio', 'member', 'active', 1),
  m('u_gregory', 't_halberd', 'Gregory Pike', 'gregory@halberd.co', 'owner', 'active', 2),
  m('u_nadia', 't_halberd', 'Nadia Rahmani', 'nadia@halberd.co', 'admin', 'active', 5),
  m('u_emeka', 't_halberd', 'Emeka Balogun', 'emeka@halberd.co', 'member', 'suspended', 40),
  m('u_ngozi', 't_tidewater', 'Ngozi Obi', 'ngozi@tidewater.example', 'owner', 'active', 12),
  m('u_hugo', 't_tidewater', 'Hugo Marchetti', 'hugo@tidewater.example', 'member', 'active', 19),
];

const invoices: Invoice[] = [];
let invoiceCounter = 1;
for (const tenant of tenants) {
  const price = PLANS[tenant.plan].pricePerSeat * tenant.seats;
  const months = tenant.status === 'trialing' ? 0 : 6;
  for (let i = months; i >= 1; i--) {
    const start = monthStart(-i);
    const end = monthStart(-i + 1);
    const isOpen = i === 1 && tenant.status === 'past_due';
    invoices.push({
      id: `inv_${invoiceCounter}`,
      tenantId: tenant.id,
      number: `NX-2026-${String(invoiceCounter).padStart(4, '0')}`,
      issuedAt: iso(start),
      periodStart: iso(start),
      periodEnd: iso(end),
      amount: price * 100,
      status: isOpen ? 'open' : 'paid',
      note: isOpen ? 'Payment failed on the 3rd retry; dunning email sent.' : undefined,
    });
    invoiceCounter++;
  }
}

const usage: UsageDay[] = [];
for (const tenant of tenants) {
  const rand = mulberry32(hashSeed(tenant.id));
  const quiet = tenant.status === 'trialing' || tenant.status === 'suspended';
  const base = { t_meridian: 9_400, t_kestrel: 78_000, t_fernway: 0, t_halberd: 5_200, t_tidewater: 0 }[tenant.id] ?? 0;
  for (let d = 89; d >= 0; d--) {
    const date = new Date(now - d * DAY);
    const dow = date.getDay();
    const weekend = dow === 0 || dow === 6 ? 0.42 : 1;
    const drift = 1 + (89 - d) / 240;
    const noise = 0.78 + rand() * 0.5;
    const apiCalls = quiet ? 0 : Math.round(base * weekend * drift * noise);
    const activeUsers = quiet ? 0 : Math.max(1, Math.round((base / 900) * weekend * drift * (0.7 + rand() * 0.6)));
    const storageGb = quiet ? 0 : Math.round((base / 140) * (0.9 + (89 - d) / 400) * 10) / 10;
    usage.push({ tenantId: tenant.id, date: date.toISOString().slice(0, 10), apiCalls, activeUsers, storageGb });
  }
}

type SeedEvent = {
  tenantId: string; actor: string; role: Role; action: string; target: string; detail: string; hoursAgo: number;
};

const seedEvents: SeedEvent[] = [
  { tenantId: 't_meridian', actor: 'Rania Fadel', role: 'owner', action: 'plan.changed', target: 'Meridian Health', detail: 'Growth · 18 seats', hoursAgo: 5 },
  { tenantId: 't_meridian', actor: 'Peter Nkemelu', role: 'admin', action: 'member.invited', target: 'claire@meridian.health', detail: 'Role: member', hoursAgo: 27 },
  { tenantId: 't_meridian', actor: 'Sofia Brandt', role: 'billing', action: 'invoice.downloaded', target: 'NX-2026-0012', detail: 'PDF export', hoursAgo: 31 },
  { tenantId: 't_meridian', actor: 'Yusuf Adeyemi', role: 'member', action: 'access.denied', target: 'billing.manage', detail: 'Role member attempted to change the plan', hoursAgo: 52 },
  { tenantId: 't_meridian', actor: 'Rania Fadel', role: 'owner', action: 'isolation.verified', target: 'Meridian Health', detail: 'Schema-per-tenant check passed', hoursAgo: 74 },
  { tenantId: 't_kestrel', actor: 'Daniel Osei', role: 'owner', action: 'member.role_changed', target: 'marisol@kestrel.example', detail: 'member → admin', hoursAgo: 9 },
  { tenantId: 't_kestrel', actor: 'Marisol Vega', role: 'admin', action: 'member.invited', target: 'ifeoma@kestrel.example', detail: 'Role: member', hoursAgo: 44 },
  { tenantId: 't_kestrel', actor: 'Tobias Lund', role: 'billing', action: 'seats.increased', target: 'Kestrel Logistics', detail: '120 → 140 seats', hoursAgo: 96 },
  { tenantId: 't_halberd', actor: 'Nadia Rahmani', role: 'admin', action: 'member.suspended', target: 'emeka@halberd.co', detail: 'Seat reclaimed after 40 days idle', hoursAgo: 62 },
  { tenantId: 't_halberd', actor: 'Gregory Pike', role: 'owner', action: 'payment.failed', target: 'NX-2026-0009', detail: 'Card declined, retry 3 of 3', hoursAgo: 120 },
  { tenantId: 't_fernway', actor: 'Amina Saqr', role: 'owner', action: 'tenant.created', target: 'Fernway Studio', detail: 'Starter trial, shared schema + RLS', hoursAgo: 264 },
  { tenantId: 't_tidewater', actor: 'Ngozi Obi', role: 'owner', action: 'tenant.suspended', target: 'Tidewater Labs', detail: 'Non-payment after 30-day grace', hoursAgo: 480 },
];

const audit: AuditEntry[] = [];
const GENESIS = '0000000000000000000000000000000000000000000000000000000000000000';
let prevHash = GENESIS;
let seq = 1;
for (const ev of [...seedEvents].sort((a, b) => b.hoursAgo - a.hoursAgo)) {
  const at = iso(now - ev.hoursAgo * 3_600_000);
  const id = `a_${seq}`;
  const hash = sha256(`${seq}|${at}|${ev.tenantId}|${ev.actor}|${ev.action}|${ev.target}|${ev.detail}|${prevHash}`);
  audit.push({
    id, tenantId: ev.tenantId, seq, at, actorName: ev.actor, actorRole: ev.role,
    action: ev.action, target: ev.target, detail: ev.detail, prevHash, hash,
  });
  prevHash = hash;
  seq++;
}

const notifications: Notification[] = [
  {
    id: 'n_1', tenantId: 't_meridian', kind: 'billing', at: iso(now - 3 * 3_600_000),
    title: 'Invoice NX-2026-0013 issues in 4 days',
    body: 'Growth · 18 seats · $1,062.00 will be charged to the card ending 4417.', read: false,
  },
  {
    id: 'n_2', tenantId: 't_meridian', kind: 'team', at: iso(now - 27 * 3_600_000),
    title: 'Invitation still pending',
    body: 'Claire Voss has not accepted the invitation sent 2 days ago.', read: false,
  },
  {
    id: 'n_3', tenantId: 't_meridian', kind: 'system', at: iso(now - 74 * 3_600_000),
    title: 'Isolation check passed',
    body: 'Meridian Health schema search_path verified against the control-plane role.', read: true,
  },
  {
    id: 'n_4', tenantId: 't_kestrel', kind: 'billing', at: iso(now - 30 * 3_600_000),
    title: 'Seat count reconciled',
    body: '140 seats billed, 137 active. Three seats are free to assign.', read: false,
  },
];

export const seedState = (): State => ({
  tenants, members, invoices, audit, notifications, usage, session: null,
});

export const SEED_HASH_HEAD = prevHash;
