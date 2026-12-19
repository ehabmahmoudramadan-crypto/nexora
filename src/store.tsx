import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { seedState } from './data/seed';
import { sha256 } from './lib/hash';
import { PLANS } from './types';
import type { AuditEntry, Isolation, Member, Notification, PlanId, Role, State, Tenant } from './types';
import { can, PERM_LABEL } from './rbac';
import type { Perm } from './rbac';

const STORAGE_KEY = 'nexora.state.v3';
const GENESIS = '0000000000000000000000000000000000000000000000000000000000000000';

export type ToastMsg = { id: number; tone: 'ok' | 'warn' | 'error'; title: string; body?: string };

type Action =
  | { type: 'sign-in'; memberId: string }
  | { type: 'sign-out' }
  | { type: 'switch-tenant'; tenantId: string }
  | { type: 'invite'; name: string; email: string; role: Role }
  | { type: 'set-role'; memberId: string; role: Role }
  | { type: 'set-member-status'; memberId: string; status: 'active' | 'suspended' }
  | { type: 'remove-member'; memberId: string }
  | { type: 'change-plan'; plan: PlanId; seats: number }
  | { type: 'cancel-subscription' }
  | { type: 'create-tenant'; name: string; plan: PlanId; isolation: Isolation; region: string }
  | { type: 'read-all' }
  | { type: 'read-one'; id: string }
  | { type: 'tamper'; entryId: string }
  | { type: 'reset' };

const hashOf = (e: Omit<AuditEntry, 'id' | 'hash'>) =>
  sha256(`${e.seq}|${e.at}|${e.tenantId}|${e.actorName}|${e.action}|${e.target}|${e.detail}|${e.prevHash}`);

function pushAudit(
  state: State, tenantId: string, actor: Member, action: string, target: string, detail: string,
): State {
  const prev = state.audit[state.audit.length - 1];
  const seq = (prev?.seq ?? 0) + 1;
  const at = new Date().toISOString();
  const base = {
    seq, at, tenantId, actorName: actor.name, actorRole: actor.role, action, target, detail,
    prevHash: prev?.hash ?? GENESIS,
  };
  const entry: AuditEntry = { id: `a_${seq}_${Math.random().toString(36).slice(2, 7)}`, ...base, hash: hashOf(base) };
  return { ...state, audit: [...state.audit, entry] };
}

function notify(state: State, tenantId: string, kind: Notification['kind'], title: string, body: string): State {
  const entry: Notification = {
    id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tenantId, kind, title, body, at: new Date().toISOString(), read: false,
  };
  return { ...state, notifications: [entry, ...state.notifications] };
}

export function billingPeriod(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const daysInMonth = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  const daysLeft = Math.max(0, Math.round((end.getTime() - now.getTime()) / 86_400_000));
  return { start, end, daysInMonth, daysLeft };
}

export function proration(tenant: Tenant, plan: PlanId, seats: number, now = new Date()) {
  const { daysInMonth, daysLeft } = billingPeriod(now);
  const fraction = daysLeft / daysInMonth;
  const oldRate = PLANS[tenant.plan].pricePerSeat * tenant.seats;
  const newRate = PLANS[plan].pricePerSeat * seats;
  const credit = Math.round(oldRate * fraction * 100);
  const charge = Math.round(newRate * fraction * 100);
  return { credit, charge, net: charge - credit, daysLeft, daysInMonth, fraction, oldRate, newRate };
}

export function verifyChain(entries: AuditEntry[]): { ok: boolean; brokenAt: number | null } {
  let prev = GENESIS;
  for (const e of entries) {
    const expected = sha256(`${e.seq}|${e.at}|${e.tenantId}|${e.actorName}|${e.action}|${e.target}|${e.detail}|${e.prevHash}`);
    if (e.prevHash !== prev || e.hash !== expected) return { ok: false, brokenAt: e.seq };
    prev = e.hash;
  }
  return { ok: true, brokenAt: null };
}

function reducer(state: State, action: Action): State {
  const session = state.session;
  const actor = session ? state.members.find((m) => m.id === session.memberId) : undefined;
  const tenant = session ? state.tenants.find((t) => t.id === session.tenantId) : undefined;

  const deny = (perm: Perm) => {
    if (!actor || !tenant) return state;
    return pushAudit(state, tenant.id, actor, 'access.denied', perm, `Role ${actor.role} lacks ${PERM_LABEL[perm]}`);
  };
  const guard = (perm: Perm) => can(actor?.role, perm);

  switch (action.type) {
    case 'sign-in': {
      const member = state.members.find((m) => m.id === action.memberId);
      if (!member || member.status !== 'active') return state;
      return { ...state, session: { memberId: member.id, tenantId: member.tenantId, startedAt: new Date().toISOString() } };
    }
    case 'sign-out':
      return { ...state, session: null };
    case 'switch-tenant': {
      const next = state.members.find((m) => m.tenantId === action.tenantId && m.id === session?.memberId);
      if (!next) return state;
      return { ...state, session: { ...session!, tenantId: action.tenantId } };
    }
    case 'invite': {
      if (!guard('member.invite')) return deny('member.invite');
      if (!actor || !tenant) return state;
      const active = state.members.filter((m) => m.tenantId === tenant.id && m.status !== 'suspended').length;
      if (active >= tenant.seats) return state;
      const member: Member = {
        id: `u_${Date.now().toString(36)}`, tenantId: tenant.id, name: action.name, email: action.email,
        role: action.role, status: 'invited', lastActiveAt: null, invitedAt: new Date().toISOString(),
      };
      const withMember = { ...state, members: [...state.members, member] };
      const withNote = notify(withMember, tenant.id, 'team', `Invitation sent to ${action.email}`,
        `${actor.name} invited them as ${action.role}. The seat is reserved until they accept.`);
      return pushAudit(withNote, tenant.id, actor, 'member.invited', action.email, `Role: ${action.role}`);
    }
    case 'set-role': {
      if (!guard('member.role')) return deny('member.role');
      if (!actor || !tenant) return state;
      const target = state.members.find((m) => m.id === action.memberId);
      if (!target || target.tenantId !== tenant.id) return state;
      const owners = state.members.filter((m) => m.tenantId === tenant.id && m.role === 'owner' && m.status === 'active');
      if (target.role === 'owner' && action.role !== 'owner' && owners.length === 1) return state;
      if (actor.role === 'admin' && target.role === 'owner') return deny('member.role');
      const members = state.members.map((m) => (m.id === target.id ? { ...m, role: action.role } : m));
      const withNote = notify({ ...state, members }, tenant.id, 'team', `${target.name} is now ${action.role}`,
        `${actor.name} changed the role. New permissions apply on their next request.`);
      return pushAudit(withNote, tenant.id, actor, 'member.role_changed', target.email, `${target.role} → ${action.role}`);
    }
    case 'set-member-status': {
      if (!guard('member.remove')) return deny('member.remove');
      if (!actor || !tenant) return state;
      const target = state.members.find((m) => m.id === action.memberId);
      if (!target || target.tenantId !== tenant.id || target.id === actor.id) return state;
      const members = state.members.map((m) => (m.id === target.id ? { ...m, status: action.status } : m));
      return pushAudit({ ...state, members }, tenant.id, actor,
        action.status === 'suspended' ? 'member.suspended' : 'member.reactivated', target.email, `Was ${target.status}`);
    }
    case 'remove-member': {
      if (!guard('member.remove')) return deny('member.remove');
      if (!actor || !tenant) return state;
      const target = state.members.find((m) => m.id === action.memberId);
      if (!target || target.tenantId !== tenant.id || target.id === actor.id) return state;
      const members = state.members.filter((m) => m.id !== target.id);
      return pushAudit({ ...state, members }, tenant.id, actor, 'member.removed', target.email, `Role was ${target.role}`);
    }
    case 'change-plan': {
      if (!guard('billing.manage')) return deny('billing.manage');
      if (!actor || !tenant) return state;
      if (action.seats < 1 || action.seats > PLANS[action.plan].maxSeats) return state;
      const p = proration(tenant, action.plan, action.seats);
      const period = billingPeriod();
      const invoiceNo = `NX-2026-${String(state.invoices.length + 1).padStart(4, '0')}`;
      const invoice = {
        id: `inv_${Date.now().toString(36)}`, tenantId: tenant.id, number: invoiceNo,
        issuedAt: new Date().toISOString(), periodStart: period.start.toISOString(),
        periodEnd: period.end.toISOString(), amount: p.net, status: (p.net < 0 ? 'void' : 'open') as 'void' | 'open',
        note: `Proration for ${p.daysLeft} of ${p.daysInMonth} days remaining`,
      };
      const tenants = state.tenants.map((t) => (t.id === tenant.id ? { ...t, plan: action.plan, seats: action.seats, status: 'active' as const } : t));
      const next = { ...state, tenants, invoices: [invoice, ...state.invoices] };
      const withNote = notify(next, tenant.id, 'billing',
        `Plan changed to ${PLANS[action.plan].name}`,
        p.net >= 0 ? `A prorated invoice of ${(p.net / 100).toFixed(2)} USD was issued for the rest of the period.`
          : `A credit of ${(Math.abs(p.net) / 100).toFixed(2)} USD was applied to the next invoice.`);
      return pushAudit(withNote, tenant.id, actor, 'plan.changed', PLANS[action.plan].name,
        `${PLANS[tenant.plan].name} → ${PLANS[action.plan].name}, ${tenant.seats} → ${action.seats} seats, net ${(p.net / 100).toFixed(2)} USD`);
    }
    case 'cancel-subscription': {
      if (!guard('billing.manage')) return deny('billing.manage');
      if (!actor || !tenant) return state;
      const tenants = state.tenants.map((t) => (t.id === tenant.id ? { ...t, status: 'suspended' as const } : t));
      const withNote = notify({ ...state, tenants }, tenant.id, 'billing', 'Subscription cancelled',
        'Access stays open until the end of the paid period, then the tenant is frozen. Nothing is deleted for 30 days.');
      return pushAudit(withNote, tenant.id, actor, 'subscription.cancelled', tenant.name, `Plan was ${PLANS[tenant.plan].name}`);
    }
    case 'create-tenant': {
      if (!guard('tenant.create')) return deny('tenant.create');
      if (!actor) return state;
      const slug = action.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const tenantId = `t_${Date.now().toString(36)}`;
      const created: Tenant = {
        id: tenantId, name: action.name, slug, plan: action.plan, seats: 1, isolation: action.isolation,
        status: 'trialing', region: action.region, createdAt: new Date().toISOString(),
        trialEndsAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      };
      const owner: Member = {
        id: `u_${Date.now().toString(36)}`, tenantId, name: actor.name, email: actor.email, role: 'owner',
        status: 'active', lastActiveAt: new Date().toISOString(),
      };
      const next = { ...state, tenants: [...state.tenants, created], members: [...state.members, owner] };
      const withNote = notify(next, tenantId, 'system', `${action.name} created`,
        `Trial runs 14 days. Provisioned on ${action.isolation === 'database' ? 'its own database' : action.isolation === 'schema' ? 'its own schema' : 'the shared schema with row-level policies'}.`);
      return pushAudit(withNote, tenantId, actor, 'tenant.created', action.name, `${PLANS[action.plan].name} trial, ${action.region}`);
    }
    case 'read-all':
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case 'read-one':
      return { ...state, notifications: state.notifications.map((n) => (n.id === action.id ? { ...n, read: true } : n)) };
    case 'tamper': {
      const audit = state.audit.map((e) => (e.id === action.entryId ? { ...e, detail: `${e.detail} ` } : e));
      return { ...state, audit };
    }
    case 'reset':
      return seedState();
    default:
      return state;
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (parsed && Array.isArray(parsed.tenants) && parsed.tenants.length) return parsed;
    }
  } catch {
    /* corrupt store: fall through to a clean seed */
  }
  return seedState();
}

interface Ctx {
  state: State;
  dispatch: React.Dispatch<Action>;
  session: State['session'];
  actor: Member | undefined;
  tenant: Tenant | undefined;
  myTenants: Tenant[];
  toast: ToastMsg | null;
  dismissToast: () => void;
  perm: (p: Perm) => boolean;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, rawDispatch] = useReducer(reducer, undefined, load);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const toastSeq = useRef(0);
  const prevAuditLen = useRef(state.audit.length);

  const dispatch = useCallback((action: Action) => rawDispatch(action), []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked; the session keeps working in memory */
    }
  }, [state]);

  useEffect(() => {
    const last = state.audit[state.audit.length - 1];
    if (state.audit.length > prevAuditLen.current && last) {
      const map: Record<string, ToastMsg['tone']> = {
        'access.denied': 'error', 'payment.failed': 'warn', 'subscription.cancelled': 'warn',
        'member.suspended': 'warn', 'tenant.created': 'ok', 'member.invited': 'ok',
        'member.role_changed': 'ok', 'plan.changed': 'ok', 'member.removed': 'ok',
      };
      const labels: Record<string, string> = {
        'access.denied': 'Blocked by permissions',
        'member.invited': 'Invitation sent',
        'member.role_changed': 'Role updated',
        'member.removed': 'Member removed',
        'member.suspended': 'Member suspended',
        'member.reactivated': 'Member reactivated',
        'plan.changed': 'Plan updated',
        'subscription.cancelled': 'Subscription cancelled',
        'tenant.created': 'Tenant provisioned',
      };
      toastSeq.current += 1;
      setToast({
        id: toastSeq.current,
        tone: map[last.action] ?? 'ok',
        title: labels[last.action] ?? last.action,
        body: last.action === 'access.denied'
          ? `${last.detail}. The request was rejected before it touched the store.`
          : last.detail,
      });
    }
    prevAuditLen.current = state.audit.length;
  }, [state.audit]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5200);
    return () => clearTimeout(t);
  }, [toast]);

  const actor = state.session ? state.members.find((m) => m.id === state.session!.memberId) : undefined;
  const tenant = state.session ? state.tenants.find((t) => t.id === state.session!.tenantId) : undefined;
  const myTenants = useMemo(
    () => (actor ? state.tenants.filter((t) => state.members.some((m) => m.tenantId === t.id && m.id === actor.id)) : []),
    [actor, state.tenants, state.members],
  );

  const value: Ctx = {
    state, dispatch, session: state.session, actor, tenant, myTenants, toast,
    dismissToast: () => setToast(null),
    perm: (p) => can(actor?.role, p),
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
