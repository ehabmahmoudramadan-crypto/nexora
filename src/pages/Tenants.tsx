import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { PLANS, ISOLATION_LABEL } from '../types';
import type { Isolation, PlanId, Tenant } from '../types';
import { SectionHead, Badge, Button, Seal, Dialog, Field, EmptyState } from '../ui/primitives';
import { money, shortDate, num } from '../lib/format';
import { mrrCents, seatsUsed, lastActive } from '../lib/select';

const STATUS_TONE = { active: 'ok', trialing: 'info', past_due: 'warn', suspended: 'bad' } as const;

const ISOLATION_NOTE: Record<Isolation, string> = {
  'shared-rls': 'Every row carries a tenant_id and PostgreSQL row-level security filters it. Cheapest per tenant, and the one that fails loudest when a policy is wrong.',
  schema: 'One schema per tenant, one connection pool per schema. A migration runs once per tenant, so onboarding gets slower as you grow.',
  database: 'One database per tenant. Blast radius is a single customer and the noisy-neighbour problem disappears, at the cost of one connection pool and one backup job each.',
};

function NewTenant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch } = useStore();
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<PlanId>('starter');
  const [isolation, setIsolation] = useState<Isolation>('shared-rls');
  const [region, setRegion] = useState('eu-central-1');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const invalid = name.trim().length < 3;

  return (
    <Dialog
      open={open}
      title="Provision a tenant"
      subtitle="The tenant starts on a 14-day trial with one seat, held by you as owner."
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={invalid}
            onClick={() => {
              dispatch({ type: 'create-tenant', name: name.trim(), plan, isolation, region });
              onClose();
              setName('');
            }}
          >
            Create tenant
          </Button>
        </>
      }
    >
      <Field label="Tenant name" hint={slug ? `Slug: ${slug}` : 'At least three characters.'} htmlFor="nt-name">
        <input id="nt-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Northwind Freight" />
      </Field>
      <Field label="Plan" htmlFor="nt-plan">
        <select id="nt-plan" className="input" value={plan} onChange={(e) => setPlan(e.target.value as PlanId)}>
          {Object.entries(PLANS).map(([id, p]) => (
            <option key={id} value={id}>{p.name} — {money(p.pricePerSeat * 100)} per seat</option>
          ))}
        </select>
      </Field>
      <Field label="Isolation strategy" hint={ISOLATION_NOTE[isolation]} htmlFor="nt-iso">
        <select id="nt-iso" className="input" value={isolation} onChange={(e) => setIsolation(e.target.value as Isolation)}>
          {(Object.keys(ISOLATION_LABEL) as Isolation[]).map((k) => (
            <option key={k} value={k}>{ISOLATION_LABEL[k]}</option>
          ))}
        </select>
      </Field>
      <Field label="Region" htmlFor="nt-region">
        <select id="nt-region" className="input" value={region} onChange={(e) => setRegion(e.target.value)}>
          {['eu-central-1', 'us-east-1', 'uk-south-1', 'ap-south-1'].map((r) => <option key={r}>{r}</option>)}
        </select>
      </Field>
    </Dialog>
  );
}

export default function Tenants({ nav }: { nav: (r: string) => void }) {
  const { state, perm, actor, dispatch } = useStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const tenants = useMemo(() => [...state.tenants].sort((a, b) => mrrCents(b) - mrrCents(a)), [state.tenants]);
  const selected: Tenant | undefined = tenants.find((t) => t.id === selectedId) ?? tenants[0];

  if (!perm('tenant.view')) {
    return (
      <div className="page">
        <SectionHead eyebrow="Platform" title="Tenants" />
        <EmptyState glyph="lock" title="Your role cannot list tenants" body="Only owners and admins can see the tenant registry." />
      </div>
    );
  }

  const isMemberOf = (t: Tenant) => state.members.some((m) => m.tenantId === t.id && m.id === actor?.id);

  return (
    <div className="page">
      <SectionHead
        eyebrow="Platform"
        title="Tenant registry"
        note={`${tenants.length} tenants, ${money(tenants.reduce((a, t) => a + mrrCents(t), 0))} of recurring revenue. Rows are ordered by what each tenant pays.`}
        actions={perm('tenant.create') ? <Button variant="primary" size="sm" onClick={() => setCreating(true)}>New tenant</Button> : undefined}
      />

      <div className="split split--registry">
        <section className="panel panel--flush">
          <table className="table table--rows">
            <thead>
              <tr>
                <th scope="col">Tenant</th>
                <th scope="col">Plan</th>
                <th scope="col">Seats</th>
                <th scope="col" className="num">MRR</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <tr
                  key={t.id}
                  className={`rowlink ${selected?.id === t.id ? 'is-selected' : ''}`}
                  onClick={() => setSelectedId(t.id)}
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') setSelectedId(t.id); }}
                >
                  <td>
                    <span className="tenantcell">
                      <Seal seed={t.id} size={15} />
                      <span>
                        <strong>{t.name}</strong>
                        <em>{t.slug}</em>
                      </span>
                    </span>
                  </td>
                  <td>{PLANS[t.plan].name}</td>
                  <td className="cell--num">{seatsUsed(state, t)}/{t.seats}</td>
                  <td className="cell--num">{money(mrrCents(t))}</td>
                  <td><Badge tone={STATUS_TONE[t.status]}>{t.status.replace('_', ' ')}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {selected ? (
          <aside className="panel panel--detail">
            <header className="detail__head">
              <Seal seed={selected.id} size={26} />
              <div>
                <h2 className="detail__title">{selected.name}</h2>
                <p className="detail__slug">{selected.slug} · {selected.region}</p>
              </div>
            </header>
            <Badge tone={STATUS_TONE[selected.status]}>{selected.status.replace('_', ' ')}</Badge>

            <dl className="detail__facts">
              <div><dt>Plan</dt><dd>{PLANS[selected.plan].name}</dd></div>
              <div><dt>Seats</dt><dd>{seatsUsed(state, selected)} used of {selected.seats}</dd></div>
              <div><dt>MRR</dt><dd>{money(mrrCents(selected))}</dd></div>
              <div><dt>Created</dt><dd>{shortDate(selected.createdAt)}</dd></div>
              <div><dt>Last seen</dt><dd>{lastActive(state, selected) ? shortDate(lastActive(state, selected)!) : 'never'}</dd></div>
              <div><dt>Members</dt><dd>{num(state.members.filter((m) => m.tenantId === selected.id).length)}</dd></div>
            </dl>

            <div className="detail__iso">
              <p className="eyebrow">Isolation</p>
              <strong>{ISOLATION_LABEL[selected.isolation]}</strong>
              <p>{ISOLATION_NOTE[selected.isolation]}</p>
            </div>

            <div className="detail__actions">
              {isMemberOf(selected) ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    dispatch({ type: 'switch-tenant', tenantId: selected.id });
                    nav('overview');
                  }}
                >
                  Work in this tenant
                </Button>
              ) : (
                <p className="detail__note">
                  You are not a member of {selected.name}. A platform owner can read across tenants here; writing
                  into someone else's tenant is not offered, because that is how cross-tenant leaks start.
                </p>
              )}
              <Button variant="quiet" onClick={() => nav('architecture')}>Isolation notes</Button>
            </div>
          </aside>
        ) : null}
      </div>

      <NewTenant open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
