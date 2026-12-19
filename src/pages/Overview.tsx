import { useStore, billingPeriod } from '../store';
import { PLANS, ISOLATION_LABEL } from '../types';
import { Meter, Button, Seal } from '../ui/primitives';
import { LineChart, Sparkline } from '../charts';
import { money, num, compact, timeAgo, shortDate } from '../lib/format';
import { attentionFor, mrrCents, seatsUsed, tenantAudit, usageWindow, apiSum } from '../lib/select';
import { useCountUp } from '../lib/useCountUp';

const ACTION_LABEL: Record<string, string> = {
  'plan.changed': 'changed the plan',
  'member.invited': 'invited a member',
  'member.role_changed': 'changed a role',
  'member.removed': 'removed a member',
  'member.suspended': 'suspended a member',
  'member.reactivated': 'reactivated a member',
  'invoice.downloaded': 'downloaded an invoice',
  'access.denied': 'was refused an action',
  'isolation.verified': 'ran an isolation check',
  'seats.increased': 'added seats',
  'payment.failed': 'had a payment fail',
  'tenant.created': 'created the tenant',
  'tenant.suspended': 'suspended the tenant',
  'subscription.cancelled': 'cancelled the subscription',
};

export default function Overview({ nav }: { nav: (r: string) => void }) {
  const { state, tenant, actor } = useStore();
  const usage = tenant ? usageWindow(state, tenant.id, 30) : [];
  const calls = apiSum(usage);
  const animatedMrr = useCountUp(tenant ? mrrCents(tenant) : 0);
  const animatedCalls = useCountUp(calls);
  if (!tenant) return null;

  const used = seatsUsed(state, tenant);
  const attention = attentionFor(state, tenant);
  const recent = tenantAudit(state, tenant).slice(0, 6);
  const plan = PLANS[tenant.plan];
  const period = billingPeriod();
  const quotaPct = Math.min(100, Math.round((calls / plan.apiCalls) * 100));
  const storage = usage.length ? usage[usage.length - 1].storageGb : 0;

  const kpis: {
    label: string;
    value: string;
    foot: string;
    delta?: string;
    spark?: number[];
    meter?: { value: number; max: number };
  }[] = [
    {
      label: 'Next invoice',
      value: money(mrrCents(tenant)),
      delta: `due ${shortDate(period.end.toISOString())}`,
      foot: `${plan.name} plan, ${tenant.seats} seats billed monthly`,
    },
    {
      label: 'Seats in use',
      value: `${used} / ${tenant.seats}`,
      foot: used >= tenant.seats ? 'No seats free' : `${tenant.seats - used} free to assign`,
      meter: { value: used, max: tenant.seats },
    },
    {
      label: 'API calls, 30 days',
      value: compact(calls),
      foot: `${quotaPct}% of the ${compact(plan.apiCalls)} allowance`,
      spark: usage.map((u) => u.apiCalls),
    },
    {
      label: 'Storage',
      value: `${num(Math.round(storage))} GB`,
      foot: `of ${compact(plan.storageGb)} GB on ${plan.name}`,
      meter: { value: storage, max: plan.storageGb },
    },
  ];

  return (
    <div className="page">
      <section className="hero">
        <div className="hero__main">
          <p className="hero__eyebrow">{tenant.name} · {tenant.region} · {ISOLATION_LABEL[tenant.isolation]}</p>
          <h1 className="hero__figure">
            {money(Math.round(animatedMrr))}
            <span>/mo</span>
          </h1>
          <p className="hero__sub">
            {used} of {tenant.seats} seats in use on {plan.name} · signed in as {actor?.name} ({actor?.role})
          </p>
        </div>
        <div className="hero__side">
          <p className="hero__label">API calls, 30 days</p>
          <p className="hero__mid">{compact(Math.round(animatedCalls))}</p>
          <Sparkline data={usage.map((u) => u.apiCalls)} width={230} height={40} color="var(--paper)" />
          <div className="hero__actions">
            <button className="herobtn" onClick={() => nav('analytics')}>Analytics</button>
            <button className="herobtn herobtn--ghost" onClick={() => nav('audit')}>Audit log</button>
          </div>
        </div>
      </section>

      <div className="pagetop">
        <p className="pagetop__title">Operations overview</p>
        <p className="pagetop__note">
          Everything here is scoped to {tenant.name}. Nothing on this page is shared with another tenant.
        </p>
      </div>

      <section className="kpis" aria-label="Key figures">
        {kpis.map((k) => (
          <div className="kpi" key={k.label}>
            <p className="kpi__label">{k.label}</p>
            <p className="kpi__value">{k.value}</p>
            <div className="kpi__slot">
              {k.spark ? <Sparkline data={k.spark} /> : null}
              {k.meter ? <Meter value={k.meter.value} max={k.meter.max} label={k.label} tone={k.meter.value / k.meter.max > 0.9 ? 'warn' : 'accent'} /> : null}
              {k.delta ? <span className="kpi__delta">{k.delta}</span> : null}
            </div>
            <p className="kpi__foot">{k.foot}</p>
          </div>
        ))}
      </section>

      <div className="split">
        <section className="panel panel--chart">
          <header className="panel__head">
            <div>
              <h2 className="panel__title">API calls</h2>
              <p className="panel__note">Daily volume for the last 30 days, straight from the usage store.</p>
            </div>
            <span className="panel__meta">{calls > 0 ? `${num(calls)} calls` : 'no traffic'}</span>
          </header>
          <LineChart
            data={usage.map((u) => ({ date: u.date, value: u.apiCalls }))}
            label="API calls"
            emptyText={tenant.status === 'trialing'
              ? 'Nothing to chart yet. This tenant is on a trial and has not sent a single call.'
              : 'No usage recorded in this window.'}
          />
        </section>

        <section className="panel panel--attention">
          <header className="panel__head">
            <div>
              <h2 className="panel__title">Needs attention</h2>
              <p className="panel__note">Derived from the current state, not typed by hand.</p>
            </div>
            <span className="panel__meta">{attention.length} open</span>
          </header>
          {attention.length === 0 ? (
            <div className="attention__clear">
              <strong>Nothing is on fire.</strong>
              <p>No unpaid invoices, seats are available and every invitation has been accepted.</p>
            </div>
          ) : (
            <ul className="attention">
              {attention.map((a) => (
                <li key={a.title} className={`attention__item attention__item--${a.tone}`}>
                  <div>
                    <strong>{a.title}</strong>
                    <p>{a.body}</p>
                  </div>
                  <button className="linkbtn" onClick={() => nav(a.route)}>{a.cta}</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel">
        <header className="panel__head">
          <div>
            <h2 className="panel__title">Recent activity</h2>
            <p className="panel__note">The last six entries written to this tenant's audit chain.</p>
          </div>
          <Button variant="quiet" size="sm" onClick={() => nav('audit')}>Open the audit log</Button>
        </header>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Actor</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((e) => (
              <tr key={e.id}>
                <td className="cell--muted">{timeAgo(e.at)}</td>
                <td>
                  <span className="actorcell">
                    <Seal seed={e.actorName} size={12} />
                    {e.actorName}
                    <em>{e.actorRole}</em>
                  </span>
                </td>
                <td>{ACTION_LABEL[e.action] ?? e.action}</td>
                <td className="cell--mono">{e.target}</td>
                <td className="cell--muted">{e.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel panel--tight">
        <div className="facts">
          <div><span>Created</span><strong>{shortDate(tenant.createdAt)}</strong></div>
          <div><span>Isolation</span><strong>{ISOLATION_LABEL[tenant.isolation]}</strong></div>
          <div><span>Billing</span><strong>{money(plan.pricePerSeat * 100)} per seat</strong></div>
          <div><span>Audit entries</span><strong>{tenantAudit(state, tenant).length}</strong></div>
          <div><span>Members</span><strong>{state.members.filter((m) => m.tenantId === tenant.id).length}</strong></div>
        </div>
      </section>
    </div>
  );
}
