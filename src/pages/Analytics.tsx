import { useState } from 'react';
import { useStore } from '../store';
import { PLANS } from '../types';
import { SectionHead, Badge, Button, EmptyState, Denied } from '../ui/primitives';
import { LineChart, Bars, Sparkline } from '../charts';
import { num, compact, dayMonth } from '../lib/format';
import { usageWindow, apiSum } from '../lib/select';
import { PERM_OWNER } from '../rbac';

type Window = 7 | 30 | 90;

export default function Analytics() {
  const { state, tenant, actor, perm } = useStore();
  const [win, setWin] = useState<Window>(30);

  if (!tenant || !actor) return null;
  if (!perm('analytics.view')) {
    return (
      <div className="page">
        <SectionHead eyebrow={tenant.name} title="Analytics" />
        <Denied role={actor.role} needs={PERM_OWNER['analytics.view']} />
      </div>
    );
  }

  const rows = usageWindow(state, tenant.id, win);
  const calls = apiSum(rows);
  const plan = PLANS[tenant.plan];
  const peak = rows.reduce((best, r) => (r.apiCalls > best.apiCalls ? r : best), rows[0] ?? { date: '', apiCalls: 0, activeUsers: 0, storageGb: 0, tenantId: '' });
  const avgUsers = rows.length ? Math.round(rows.reduce((a, r) => a + r.activeUsers, 0) / rows.length) : 0;
  const storageNow = rows.length ? rows[rows.length - 1].storageGb : 0;
  const storageThen = rows.length ? rows[0].storageGb : 0;
  const quiet = calls === 0;

  return (
    <div className="page">
      <SectionHead
        eyebrow={`${tenant.name} · analytics`}
        title="Usage and capacity"
        note="What this tenant actually consumed, and how much of the plan it has left."
        actions={
          <div className="segmented" role="group" aria-label="Window">
            {([7, 30, 90] as Window[]).map((w) => (
              <button key={w} className={win === w ? 'is-on' : ''} onClick={() => setWin(w)} aria-pressed={win === w}>
                {w}d
              </button>
            ))}
          </div>
        }
      />

      {quiet ? (
        <section className="panel">
          <EmptyState
            glyph="chart"
            title="No traffic in this window"
            body={tenant.status === 'trialing'
              ? 'This tenant is on a trial and has not sent a request yet. The chart stays empty rather than drawing a flat zero line, because a zero line reads like a working product with no users.'
              : 'The usage store has no rows for this period. Widen the window or check that the tenant is not suspended.'}
            action={<Button variant="ghost" size="sm" onClick={() => setWin(90)}>Look at 90 days</Button>}
          />
        </section>
      ) : (
        <>
          <section className="kpis kpis--three" aria-label="Usage summary">
            <div className="kpi">
              <p className="kpi__label">API calls</p>
              <p className="kpi__value">{compact(calls)}</p>
              <Sparkline data={rows.map((r) => r.apiCalls)} />
              <p className="kpi__foot">{Math.min(999, Math.round((calls / plan.apiCalls) * 100))}% of the {compact(plan.apiCalls)} allowance</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">Peak day</p>
              <p className="kpi__value">{compact(peak.apiCalls)}</p>
              <p className="kpi__foot">on {dayMonth(peak.date)} · the day the quota question gets asked</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">Daily active users</p>
              <p className="kpi__value">{num(avgUsers)}</p>
              <p className="kpi__foot">average across {rows.length} days</p>
            </div>
          </section>

          <section className="panel panel--chart">
            <header className="panel__head">
              <div>
                <h2 className="panel__title">Request volume</h2>
                <p className="panel__note">Hover the plot for a single day. Weekends dip because the tenants are real businesses.</p>
              </div>
              <span className="panel__meta">{win} days</span>
            </header>
            <LineChart data={rows.map((r) => ({ date: r.date, value: r.apiCalls }))} label="API calls" height={250} />
          </section>

          <div className="split">
            <section className="panel">
              <header className="panel__head">
                <div>
                  <h2 className="panel__title">Storage growth</h2>
                  <p className="panel__note">{storageThen} GB to {storageNow} GB over the window.</p>
                </div>
              </header>
              <LineChart
                data={rows.map((r) => ({ date: r.date, value: r.storageGb }))}
                label="Storage, GB"
                unit=" GB"
                height={180}
                color="var(--teal)"
                fill="rgba(27,91,82,0.10)"
              />
            </section>
            <section className="panel">
              <header className="panel__head">
                <div>
                  <h2 className="panel__title">Daily shape</h2>
                  <p className="panel__note">The same numbers as bars, which makes the weekly rhythm obvious.</p>
                </div>
              </header>
              <Bars data={rows.map((r) => ({ date: r.date, value: r.apiCalls }))} unit=" calls" />
            </section>
          </div>

          <section className="panel panel--flush">
            <header className="panel__head panel__head--pad">
              <div>
                <h2 className="panel__title">Last fourteen days</h2>
                <p className="panel__note">The raw rows behind the charts.</p>
              </div>
              <Badge tone="neutral">read only</Badge>
            </header>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col" className="num">API calls</th>
                  <th scope="col" className="num">Active users</th>
                  <th scope="col" className="num">Storage</th>
                  <th scope="col">Share of plan</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().slice(0, 14).map((r) => (
                  <tr key={r.date}>
                    <td>{dayMonth(r.date)}</td>
                    <td className="cell--num">{num(r.apiCalls)}</td>
                    <td className="cell--num">{num(r.activeUsers)}</td>
                    <td className="cell--num">{r.storageGb} GB</td>
                    <td className="cell--muted">{((r.apiCalls / plan.apiCalls) * 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      <p className="footnote">
        The usage series is generated once per tenant from a seeded random walk and stored with the tenant, so the same
        tenant always draws the same shape. It is demo data, not a real customer's traffic, and the interface says so
        rather than implying a live pipeline.
      </p>
    </div>
  );
}
