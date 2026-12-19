import { useStore } from '../store';
import { PLANS } from '../types';
import { Badge, Seal, Button } from '../ui/primitives';
import { timeAgo } from '../lib/format';

const ROLE_NOTE: Record<string, string> = {
  owner: 'Everything, including the tenant itself.',
  admin: 'People and audit. No billing changes.',
  billing: 'Plan, seats and invoices. No team edits.',
  member: 'Usage and their own profile.',
};

export default function SignIn() {
  const { state, dispatch } = useStore();
  const accounts = state.members.filter((m) => m.status === 'active');
  const grouped = state.tenants
    .map((t) => ({ tenant: t, people: accounts.filter((m) => m.tenantId === t.id) }))
    .filter((g) => g.people.length > 0);

  return (
    <div className="signin">
      <aside className="signin__side">
        <div className="signin__brand">
          <svg width="28" height="28" viewBox="0 0 26 26" aria-hidden="true">
            <rect x="1" y="1" width="10" height="10" fill="var(--copper)" />
            <rect x="15" y="1" width="10" height="10" fill="var(--paper)" />
            <rect x="1" y="15" width="10" height="10" fill="var(--paper)" />
            <rect x="15" y="15" width="10" height="10" fill="var(--teal)" />
          </svg>
          <span>Nexora</span>
        </div>
        <h1 className="signin__title">
          One control plane for every tenant you run.
        </h1>
        <p className="signin__lede">
          Tenants, roles, seats, invoices and an audit trail that can be checked. Every rule below is enforced by
          the store, not painted on.
        </p>
        <dl className="signin__facts">
          <div><dt>Tenants</dt><dd>{state.tenants.length}</dd></div>
          <div><dt>People</dt><dd>{state.members.length}</dd></div>
          <div><dt>Audit entries</dt><dd>{state.audit.length}</dd></div>
        </dl>

        <div className="signin__chain">
          <p className="signin__chainlabel">Audit chain head</p>
          <code>{state.audit[state.audit.length - 1]?.hash.slice(0, 40)}…</code>
          <p className="signin__chainnote">
            Each entry hashes its own fields together with the entry before it. Sign in, invite somebody, then open the
            audit log and verify the chain.
          </p>
        </div>
        <div className="signin__band">
          <span>Shared schema + RLS</span>
          <span>Schema per tenant</span>
          <span>Database per tenant</span>
        </div>

        <p className="signin__foot">
          React 18, TypeScript and Vite on a local store with a SHA-256 hash chain. No server runs behind this
          page, and the screens say so where it matters.
        </p>
      </aside>

      <main className="signin__main">
        <div className="signin__head">
          <p className="eyebrow">Demo session</p>
          <h2 className="signin__h2">Choose an account</h2>
          <p className="signin__sub">
            There is no password here. Each account carries a role, and the role decides what the interface will
            let you do. Switch accounts later from the top-right menu to see the difference.
          </p>
        </div>

        <div className="signin__groups">
          {grouped.map(({ tenant, people }) => (
            <section key={tenant.id} className="signin__group">
              <header className="signin__grouphead">
                <Seal seed={tenant.id} size={15} />
                <h3>{tenant.name}</h3>
                <Badge tone="neutral">{PLANS[tenant.plan].name}</Badge>
                <span className="signin__region">{tenant.region}</span>
              </header>
              <ul>
                {people.map((m) => (
                  <li key={m.id}>
                    <button className="signin__account" onClick={() => dispatch({ type: 'sign-in', memberId: m.id })}>
                      <span className="signin__accountmain">
                        <strong>{m.name}</strong>
                        <em>{m.email}</em>
                      </span>
                      <span className="signin__accountmeta">
                        <Badge tone={m.role === 'owner' ? 'accent' : m.role === 'admin' ? 'info' : m.role === 'billing' ? 'warn' : 'neutral'}>
                          {m.role}
                        </Badge>
                        <span className="signin__rolenote">{ROLE_NOTE[m.role]}</span>
                        <span className="signin__seen">{m.lastActiveAt ? `seen ${timeAgo(m.lastActiveAt)}` : 'never signed in'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <footer className="signin__reset">
          <span>Data lives in this browser only.</span>
          <Button variant="quiet" size="sm" onClick={() => { dispatch({ type: 'reset' }); }}>
            Reset the demo store
          </Button>
        </footer>
      </main>
    </div>
  );
}
