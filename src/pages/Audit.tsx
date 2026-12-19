import { useMemo, useState } from 'react';
import { useStore, verifyChain } from '../store';
import { SectionHead, Badge, Button, Denied, EmptyState } from '../ui/primitives';
import { shortDate } from '../lib/format';
import { tenantAudit } from '../lib/select';
import { PERM_OWNER } from '../rbac';

const ACTION_TEXT: Record<string, string> = {
  'plan.changed': 'Plan changed',
  'member.invited': 'Member invited',
  'member.role_changed': 'Role changed',
  'member.removed': 'Member removed',
  'member.suspended': 'Member suspended',
  'member.reactivated': 'Member reactivated',
  'invoice.downloaded': 'Invoice downloaded',
  'access.denied': 'Access denied',
  'isolation.verified': 'Isolation verified',
  'seats.increased': 'Seats increased',
  'payment.failed': 'Payment failed',
  'tenant.created': 'Tenant created',
  'tenant.suspended': 'Tenant suspended',
  'subscription.cancelled': 'Subscription cancelled',
};

export default function Audit() {
  const { state, tenant, actor, perm, dispatch } = useStore();
  const [check, setCheck] = useState<{ ok: boolean; brokenAt: number | null } | null>(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');

  if (!tenant || !actor) return null;
  if (!perm('audit.view')) {
    return (
      <div className="page">
        <SectionHead eyebrow={tenant.name} title="Audit log" />
        <Denied role={actor.role} needs={PERM_OWNER['audit.view']} />
      </div>
    );
  }

  const entries = tenantAudit(state, tenant);
  const actions = useMemo(() => ['all', ...Array.from(new Set(entries.map((e) => e.action)))], [entries]);
  const shown = entries.filter((e) => {
    if (filter !== 'all' && e.action !== filter) return false;
    if (!q.trim()) return true;
    const needle = q.trim().toLowerCase();
    return (e.actorName + e.target + e.detail + e.action).toLowerCase().includes(needle);
  });

  const runCheck = () => setCheck(verifyChain(state.audit));
  const tamperTarget = entries[Math.max(0, entries.length - 3)];

  return (
    <div className="page">
      <SectionHead
        eyebrow={`${tenant.name} · audit`}
        title="Audit log"
        note="One append-only chain for the whole platform. The table below shows this tenant's slice of it; the check recomputes every entry, because a break in another tenant's row still invalidates the ones after it."
        actions={
          <div className="headactions">
            <Button variant="ghost" size="sm" onClick={runCheck}>Verify the chain</Button>
          </div>
        }
      />

      <section className={`chain ${check ? (check.ok ? 'chain--ok' : 'chain--bad') : ''}`} aria-live="polite">
        <div className="chain__status">
          {check === null ? (
            <>
              <strong>{state.audit.length} entries</strong>
              <p>Run the check to recompute every hash from genesis to the head.</p>
            </>
          ) : check.ok ? (
            <>
              <strong>Chain intact</strong>
              <p>All {state.audit.length} entries recomputed from genesis and matched. The head is {state.audit[state.audit.length - 1]?.hash.slice(0, 16)}…</p>
            </>
          ) : (
            <>
              <strong>Broken at entry #{check.brokenAt}</strong>
              <p>
                The stored hash no longer matches the recomputed one, so every entry after it is suspect. This is the
                failure an append-only log is supposed to make visible.
              </p>
            </>
          )}
        </div>
        <div className="chain__links">
          <span>prev</span>
          <span className="chain__arrow" aria-hidden="true">→</span>
          <span>sha256(entry + prev)</span>
          <span className="chain__arrow" aria-hidden="true">→</span>
          <span>stored hash</span>
        </div>
        {tamperTarget ? (
          <div className="chain__demo">
            <p>
              Want to see it fail on purpose? Editing entry #{tamperTarget.seq} rewrites one character of its detail and
              leaves the stored hash alone.
            </p>
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                dispatch({ type: 'tamper', entryId: tamperTarget.id });
                setCheck(null);
              }}
            >
              Tamper with entry #{tamperTarget.seq}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="panel panel--flush">
        <header className="toolbar">
          <div className="toolbar__left">
            <input
              className="input input--search"
              placeholder="Filter by actor, target or detail"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Filter audit entries"
            />
            <select className="input input--mini" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by action">
              {actions.map((a) => <option key={a} value={a}>{a === 'all' ? 'All actions' : ACTION_TEXT[a] ?? a}</option>)}
            </select>
          </div>
          <span className="toolbar__count">{shown.length} of {entries.length}</span>
        </header>

        {shown.length === 0 ? (
          <EmptyState title="No entries match" body="Nothing in this tenant's chain fits that filter. Clear the search to see all of them." />
        ) : (
          <div className="tablewrap">
            <table className="table table--audit">
              <thead>
                <tr>
                  <th scope="col" className="num">#</th>
                  <th scope="col">When</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Target</th>
                  <th scope="col">Hash</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={e.action === 'access.denied' ? 'is-denied' : ''}>
                    <td className="cell--num cell--muted">{e.seq}</td>
                    <td>
                      <span className="timecell">
                        <strong>{shortDate(e.at)}</strong>
                        <em>{new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</em>
                      </span>
                    </td>
                    <td>
                      <span className="timecell">
                        <strong>{e.actorName}</strong>
                        <em>{e.actorRole}</em>
                      </span>
                    </td>
                    <td>
                      <Badge tone={e.action === 'access.denied' ? 'bad' : e.action.includes('member') ? 'info' : e.action.includes('plan') || e.action.includes('payment') ? 'warn' : 'neutral'}>
                        {ACTION_TEXT[e.action] ?? e.action}
                      </Badge>
                      <p className="auditdetail">{e.detail}</p>
                    </td>
                    <td className="cell--mono">{e.target}</td>
                    <td className="cell--mono cell--hash" title={e.hash}>{e.hash.slice(0, 10)}…</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="footnote">
        Hashes are computed in this tab with a plain SHA-256 implementation over the entry fields and the previous
        hash, then stored with the entry. In a hosted build the same check belongs on the server, where a client cannot
        rewrite the head; here the chain shows the mechanism honestly rather than claiming tamper-proof storage.
      </p>
    </div>
  );
}
