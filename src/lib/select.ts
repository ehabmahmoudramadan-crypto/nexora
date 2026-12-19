import { PLANS } from '../types';
import type { State, Tenant } from '../types';

export const mrrCents = (t: Tenant) => PLANS[t.plan].pricePerSeat * t.seats * 100;

export const seatsUsed = (state: State, t: Tenant) =>
  state.members.filter((m) => m.tenantId === t.id && m.status !== 'suspended').length;

export const pendingInvites = (state: State, t: Tenant) =>
  state.members.filter((m) => m.tenantId === t.id && m.status === 'invited');

export const tenantMembers = (state: State, t: Tenant) =>
  state.members.filter((m) => m.tenantId === t.id);

export const tenantInvoices = (state: State, t: Tenant) =>
  [...state.invoices].filter((i) => i.tenantId === t.id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

export const tenantAudit = (state: State, t: Tenant) =>
  [...state.audit].filter((a) => a.tenantId === t.id).sort((a, b) => b.seq - a.seq);

export const usageWindow = (state: State, tenantId: string, days: number) => {
  const rows = state.usage.filter((u) => u.tenantId === tenantId).sort((a, b) => a.date.localeCompare(b.date));
  return rows.slice(Math.max(0, rows.length - days));
};

export const apiSum = (rows: { apiCalls: number }[]) => rows.reduce((acc, r) => acc + r.apiCalls, 0);

export const lastActive = (state: State, t: Tenant) => {
  const stamps = state.members
    .filter((m) => m.tenantId === t.id && m.lastActiveAt)
    .map((m) => m.lastActiveAt as string)
    .sort();
  return stamps.length ? stamps[stamps.length - 1] : null;
};

export interface Attention {
  tone: 'bad' | 'warn' | 'info';
  title: string;
  body: string;
  route: string;
  cta: string;
}

export function attentionFor(state: State, t: Tenant): Attention[] {
  const out: Attention[] = [];
  const open = tenantInvoices(state, t).filter((i) => i.status === 'open');
  if (open.length) {
    out.push({
      tone: 'bad',
      title: `${open.length} invoice${open.length > 1 ? 's' : ''} unpaid`,
      body: `${open[0].number} has been open since ${new Date(open[0].issuedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}. Dunning stops after the third retry.`,
      route: 'subscription',
      cta: 'Open billing',
    });
  }
  const used = seatsUsed(state, t);
  if (used >= t.seats) {
    out.push({
      tone: 'warn',
      title: 'No seats left',
      body: `All ${t.seats} seats are assigned. Invites will be refused until you add seats or free one.`,
      route: 'team',
      cta: 'Manage seats',
    });
  } else if (t.seats - used <= 2) {
    out.push({
      tone: 'warn',
      title: `${t.seats - used} seat${t.seats - used === 1 ? '' : 's'} left`,
      body: `${used} of ${t.seats} seats are in use on the ${PLANS[t.plan].name} plan.`,
      route: 'team',
      cta: 'Manage seats',
    });
  }
  const invites = pendingInvites(state, t);
  if (invites.length) {
    const days = Math.round((Date.now() - new Date(invites[0].invitedAt ?? Date.now()).getTime()) / 86400000);
    out.push({
      tone: 'info',
      title: `${invites.length} invitation${invites.length > 1 ? 's' : ''} pending`,
      body: `${invites[0].name} was invited ${days} day${days === 1 ? '' : 's'} ago and has not accepted.`,
      route: 'team',
      cta: 'Review invites',
    });
  }
  if (t.status === 'trialing' && t.trialEndsAt) {
    const days = Math.max(0, Math.round((new Date(t.trialEndsAt).getTime() - Date.now()) / 86400000));
    out.push({
      tone: days <= 3 ? 'warn' : 'info',
      title: `Trial ends in ${days} day${days === 1 ? '' : 's'}`,
      body: 'The tenant is frozen on day 15 unless a plan is chosen. Nothing is deleted.',
      route: 'subscription',
      cta: 'Choose a plan',
    });
  }
  const apiUsed = apiSum(usageWindow(state, t.id, 30));
  if (apiUsed > PLANS[t.plan].apiCalls) {
    out.push({
      tone: 'warn',
      title: 'API quota exceeded',
      body: `${apiUsed.toLocaleString('en-US')} calls in 30 days against a ${PLANS[t.plan].apiCalls.toLocaleString('en-US')} allowance.`,
      route: 'analytics',
      cta: 'See usage',
    });
  }
  return out;
}
