import { useStore } from '../store';
import { PLANS, ISOLATION_LABEL } from '../types';
import { SectionHead, Badge } from '../ui/primitives';

const ROWS: { dim: string; rls: string; schema: string; database: string }[] = [
  { dim: 'Where the boundary lives', rls: 'A WHERE clause enforced by the engine', schema: 'A namespace and a search_path', database: 'A separate cluster connection' },
  { dim: 'Blast radius of a bug', rls: 'Every tenant, if one policy is wrong', schema: 'One tenant, if the search_path leaks', database: 'One tenant, always' },
  { dim: 'Cost per tenant', rls: 'Almost zero marginal cost', schema: 'One schema plus its objects', database: 'One instance, one pool, one backup job' },
  { dim: 'Migration fan-out', rls: 'One run for everyone', schema: 'One run per tenant, in a loop', database: 'One run per tenant, coordinated' },
  { dim: 'Noisy neighbour', rls: 'Real: one tenant can saturate the pool', schema: 'Partly, with per-schema pools', database: 'Gone, if each tenant has its own' },
  { dim: 'Per-tenant restore', rls: 'Hard: needs row-level export', schema: 'pg_dump -n tenant_x', database: 'Restore one database' },
  { dim: 'Onboarding time', rls: 'Milliseconds', schema: 'Seconds', database: 'Minutes, plus a provisioning step' },
  { dim: 'Ceiling before it hurts', rls: 'Thousands of small tenants', schema: 'Hundreds of tenants per cluster', database: 'Tens of tenants per cluster' },
];

const MEASURE: { what: string; how: string; why: string }[] = [
  { what: 'Read latency at 100, 1k and 5k tenants', how: 'k6 against one endpoint, tenants picked at random, p50 and p95', why: 'A policy filter costs something; the question is whether it is visible under load' },
  { what: 'Connection pool saturation', how: 'Saturate with concurrent tenants, watch wait time per request', why: 'This is the failure mode that hurts first in a shared cluster' },
  { what: 'Migration duration as tenants grow', how: 'Run the same migration against 10, 100 and 1,000 tenants', why: 'Schema-per-tenant turns one migration into N, and N is the number that grows' },
  { what: 'One tenant writing 100x its share', how: 'Point a load generator at a single tenant', why: 'Isolation is a promise about other tenants, so measure the neighbours' },
  { what: 'Restore time for one tenant', how: 'Restore a single tenant and time it end to end', why: 'A support promise of "we can restore just your data" has a real cost' },
];

export default function Architecture() {
  const { state, tenant } = useStore();
  const counts = {
    rls: state.tenants.filter((t) => t.isolation === 'shared-rls').length,
    schema: state.tenants.filter((t) => t.isolation === 'schema').length,
    database: state.tenants.filter((t) => t.isolation === 'database').length,
  };

  return (
    <div className="page page--doc">
      <SectionHead
        eyebrow="Research"
        title="Isolation, and why it is the first decision"
        note="How the tenant boundary is drawn decides the cost model, the migration story and the worst day you can have."
      />

      <section className="doc__lead">
        <p>
          A multi-tenant product has one decision that quietly sets everything else: where the line between two
          customers is drawn. Draw it in the query, in the schema, or in the cluster, and you inherit a different bill,
          a different deployment and a different failure. Nexora models all three because a plan tier that says
          &ldquo;dedicated database&rdquo; is a promise about architecture, not a badge on a pricing page.
        </p>
      </section>

      <section className="panel panel--doc">
        <h2 className="doc__h2">The three shapes</h2>
        <div className="diagram" role="img" aria-label="Three isolation strategies: shared schema with row-level security, schema per tenant, and database per tenant">
          <figure>
            <svg viewBox="0 0 180 120">
              <rect x="8" y="10" width="164" height="100" fill="none" stroke="var(--rule-strong)" />
              <text x="16" y="26" className="dlabel">one database</text>
              <rect x="16" y="34" width="148" height="66" fill="none" stroke="var(--rule)" strokeDasharray="3 3" />
              <text x="24" y="48" className="dlabel">one table</text>
              {[0, 1, 2, 3].map((r) => (
                <g key={r}>
                  <rect x="24" y={56 + r * 11} width="70" height="8" fill="var(--copper)" opacity={0.18 + r * 0.18} />
                  <rect x="100" y={56 + r * 11} width="56" height="8" fill="var(--teal)" opacity={0.15 + r * 0.15} />
                </g>
              ))}
            </svg>
            <figcaption>Shared schema, row-level security. Two tenants, one table, a policy on every row.</figcaption>
          </figure>
          <figure>
            <svg viewBox="0 0 180 120">
              <rect x="8" y="10" width="164" height="100" fill="none" stroke="var(--rule-strong)" />
              <text x="16" y="26" className="dlabel">one database</text>
              {[0, 1].map((c) => (
                <g key={c}>
                  <rect x={18 + c * 80} y="34" width="70" height="66" fill="none" stroke="var(--rule)" strokeDasharray="3 3" />
                  <text x={24 + c * 80} y="48" className="dlabel">schema {c + 1}</text>
                  {[0, 1, 2].map((r) => (
                    <rect key={r} x={24 + c * 80} y={56 + r * 12} width="58" height="8" fill={c === 0 ? 'var(--copper)' : 'var(--teal)'} opacity={0.5} />
                  ))}
                </g>
              ))}
            </svg>
            <figcaption>Schema per tenant. Same cluster, separate namespaces, a loop for every migration.</figcaption>
          </figure>
          <figure>
            <svg viewBox="0 0 180 120">
              <rect x="8" y="10" width="74" height="100" fill="none" stroke="var(--rule-strong)" />
              <rect x="98" y="10" width="74" height="100" fill="none" stroke="var(--rule-strong)" />
              <text x="16" y="26" className="dlabel">db 1</text>
              <text x="106" y="26" className="dlabel">db 2</text>
              {[0, 1, 2].map((r) => (
                <rect key={r} x="16" y={40 + r * 18} width="58" height="12" fill="var(--copper)" opacity={0.55} />
              ))}
              {[0, 1, 2].map((r) => (
                <rect key={r} x="106" y={40 + r * 18} width="58" height="12" fill="var(--teal)" opacity={0.55} />
              ))}
            </svg>
            <figcaption>Database per tenant. Separate clusters, separate pools, separate restores.</figcaption>
          </figure>
        </div>

        <div className="tablewrap">
          <table className="table table--compare">
            <thead>
              <tr>
                <th scope="col">Dimension</th>
                <th scope="col">Shared schema + RLS</th>
                <th scope="col">Schema per tenant</th>
                <th scope="col">Database per tenant</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.dim}>
                  <th scope="row">{r.dim}</th>
                  <td>{r.rls}</td>
                  <td>{r.schema}</td>
                  <td>{r.database}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel panel--doc">
        <h2 className="doc__h2">What Nexora does with that</h2>
        <p className="doc__p">
          The registry is not uniform, on purpose. A tenant on {PLANS.starter.name} sits in the shared schema with a
          row-level policy; {PLANS.growth.name} moves it to its own schema; {PLANS.scale.name} gets its own database in
          the region the customer asked for. Today that is {counts.rls} tenants on shared schema, {counts.schema} on
          their own schema and {counts.database} on their own database.
        </p>
        <p className="doc__p">
          The rule behind it: isolation follows willingness to pay for it, because isolation is the one feature whose
          cost scales with the number of customers. A starter account at four seats cannot carry a dedicated instance;
          a logistics company moving forty thousand shipments a day will not accept sharing a connection pool with a
          design studio that just ran a report.
        </p>
        <pre className="code"><code>{`-- the shared-schema boundary, as the engine sees it
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_read ON invoices
  FOR SELECT
  USING (tenant_id = current_setting('app.tenant_id')::uuid);

-- the connection sets the claim once per request
SET LOCAL app.tenant_id = 't_meridian';`}</code></pre>
        <p className="doc__p doc__p--muted">
          The claim is set by the server from the session, never by the client. A policy that trusts a header the
          browser can send is decoration.
        </p>
      </section>

      <section className="panel panel--doc">
        <h2 className="doc__h2">Performance: what would be measured, and what was not</h2>
        <p className="doc__p">
          No benchmark was run for this project. The demo has no database behind it, so any latency number on this page
          would be invented, and an invented number is worse than an honest gap. What follows is the measurement plan
          the hosted build would need, with the failure each one is looking for.
        </p>
        <div className="tablewrap">
          <table className="table table--measure">
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col">How</th>
                <th scope="col">Why it matters</th>
              </tr>
            </thead>
            <tbody>
              {MEASURE.map((m) => (
                <tr key={m.what}>
                  <th scope="row">{m.what}</th>
                  <td>{m.how}</td>
                  <td>{m.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel panel--doc">
        <h2 className="doc__h2">Scalability, in the numbers that bite</h2>
        <ul className="doc__list">
          <li>
            <strong>Connections, not rows.</strong> A default PostgreSQL server accepts around a hundred connections.
            A schema-per-tenant design that opens a pool per schema runs out of connections long before it runs out of
            disk. The usual fix is a transaction-mode pooler in front, which then forbids session state: no advisory
            locks held across statements, no <code>SET</code> that outlives a transaction.
          </li>
          <li>
            <strong>Migrations are the hidden cost.</strong> One migration in a shared schema is one statement. In
            schema-per-tenant it is one statement times the tenant count, and it has to be resumable, because tenant
            four hundred will fail at 2am. That is a queue with retries, not a script.
          </li>
          <li>
            <strong>Noisy neighbours are a product problem.</strong> In a shared table, a single tenant running an
            unindexed report can hold the pool for everyone. Rate limits per tenant and statement timeouts are not
            hardening; they are part of the isolation guarantee.
          </li>
          <li>
            <strong>Restore is a promise.</strong> &ldquo;We can restore your data alone&rdquo; is trivial with a
            database per tenant, a project with row-level export in a shared table, and the difference shows up on the
            worst day of the relationship.
          </li>
          <li>
            <strong>The boundary is enforced twice.</strong> Application code filters by tenant, and the database
            refuses anything that slips past it. Two independent checks is the only version of this that survives a
            rushed feature.
          </li>
        </ul>
      </section>

      <section className="panel panel--doc panel--honest">
        <h2 className="doc__h2">What actually runs in this demo</h2>
        <div className="honestgrid">
          <div>
            <h3>Real</h3>
            <ul>
              <li>Role checks on every write, in the reducer that owns the state</li>
              <li>Tenant scoping: every read is filtered by the active tenant id</li>
              <li>Seat limits, owner-protection and duplicate-invite rules</li>
              <li>Proration arithmetic against the days left in the period</li>
              <li>A SHA-256 hash chain over the audit log, verifiable in the tab</li>
              <li>Persistence across reloads in <code>localStorage</code></li>
            </ul>
          </div>
          <div>
            <h3>Simulated, and labelled</h3>
            <ul>
              <li>No PostgreSQL, no Redis, no Node process. The store is a reducer</li>
              <li>Usage series are seeded demo data, not measured traffic</li>
              <li>Payments are invoices written to the local store; no card is charged</li>
              <li>Invitations produce a pending row; no email is sent</li>
              <li>The hash chain is honest but client-side: a real deployment computes it server-side</li>
            </ul>
          </div>
        </div>
        <p className="doc__p doc__p--muted">
          The tier badge on a tenant is real data in this build: {ISOLATION_LABEL[tenant?.isolation ?? 'shared-rls']} for
          the tenant you are signed into.
        </p>
      </section>

      <section className="panel panel--doc">
        <h2 className="doc__h2">References</h2>
        <ul className="doc__refs">
          <li><a href="https://www.postgresql.org/docs/current/ddl-rowsecurity.html" target="_blank" rel="noreferrer">PostgreSQL: Row Security Policies</a></li>
          <li><a href="https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/approaches/overview" target="_blank" rel="noreferrer">Azure Architecture Center: multitenant approaches</a></li>
          <li><a href="https://docs.aws.amazon.com/whitepapers/latest/saas-tenant-isolation-strategies/saas-tenant-isolation-strategies.html" target="_blank" rel="noreferrer">AWS: SaaS tenant isolation strategies</a></li>
        </ul>
        <p className="doc__p doc__p--muted">
          <Badge tone="neutral">note</Badge> Those sources describe the strategies; the opinion about which tier gets
          which strategy is mine, and it is the part a real product would test against its own support costs.
        </p>
      </section>
    </div>
  );
}
