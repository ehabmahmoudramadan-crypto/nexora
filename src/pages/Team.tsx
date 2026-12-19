import { useState } from 'react';
import { useStore } from '../store';
import { PLANS } from '../types';
import type { Member, Role } from '../types';
import { SectionHead, Badge, Button, Avatar, Dialog, Field, Meter, Denied } from '../ui/primitives';
import { timeAgo, shortDate } from '../lib/format';
import { seatsUsed, pendingInvites } from '../lib/select';
import { ROLE_MATRIX, PERM_LABEL, PERM_OWNER } from '../rbac';
import type { Perm } from '../rbac';

const ROLES: Role[] = ['owner', 'admin', 'billing', 'member'];

const ROLE_TONE = { owner: 'accent', admin: 'info', billing: 'warn', member: 'neutral' } as const;

export default function Team({ nav }: { nav: (r: string) => void }) {
  const { state, tenant, perm, actor, dispatch } = useStore();
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [touched, setTouched] = useState(false);

  if (!tenant || !actor) return null;
  if (!perm('member.view')) {
    return (
      <div className="page">
        <SectionHead eyebrow={tenant.name} title="Team and access" />
        <Denied role={actor.role} needs={PERM_OWNER['member.view']} />
      </div>
    );
  }

  const members = state.members.filter((m) => m.tenantId === tenant.id);
  const used = seatsUsed(state, tenant);
  const full = used >= tenant.seats;
  const invites = pendingInvites(state, tenant);
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const nameValid = name.trim().length > 1;
  const duplicate = members.some((m) => m.email.toLowerCase() === email.trim().toLowerCase());

  const openInvite = () => {
    setName('');
    setEmail('');
    setRole('member');
    setTouched(false);
    setInviting(true);
  };

  return (
    <div className="page">
      <SectionHead
        eyebrow={`${tenant.name} · people`}
        title="Team and access"
        note={`${members.length} people on the roster. A role is not a label here: it decides which requests the store will accept.`}
        actions={
          <div className="headactions">
            <div className="seatmeter">
              <span>{used} of {tenant.seats} seats</span>
              <Meter value={used} max={tenant.seats} label="Seats" tone={full ? 'warn' : 'accent'} />
            </div>
            <Button variant="primary" size="sm" onClick={openInvite} disabled={!perm('member.invite')}>
              Invite a teammate
            </Button>
          </div>
        }
      />

      {full ? (
        <div className="banner banner--warn">
          <div>
            <strong>Every seat is taken</strong>
            <p>The store refuses a new invitation until a seat frees up or the plan grows. Try it: the button is live, the write is not.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => nav('subscription')}>Add seats</Button>
        </div>
      ) : null}

      <section className="panel panel--flush">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Last active</th>
              <th scope="col" className="num">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isSelf = m.id === actor.id;
              const lastOwner = members.filter((x) => x.role === 'owner' && x.status === 'active').length === 1 && m.role === 'owner';
              return (
                <tr key={m.id}>
                  <td>
                    <span className="personcell">
                      <Avatar name={m.name} size={28} />
                      <span>
                        <strong>{m.name}{isSelf ? <em className="youtag">you</em> : null}</strong>
                        <em>{m.email}</em>
                      </span>
                    </span>
                  </td>
                  <td>
                    {perm('member.role') && !isSelf && !(actor.role === 'admin' && m.role === 'owner') ? (
                      <select
                        className="input input--mini"
                        value={m.role}                        aria-label={`Role for ${m.name}`}
                        onChange={(e) => dispatch({ type: 'set-role', memberId: m.id, role: e.target.value as Role })}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r} disabled={lastOwner && r !== 'owner'}>{r}</option>
                        ))}
                      </select>
                    ) : (
                      <Badge tone={ROLE_TONE[m.role]}>{m.role}</Badge>
                    )}
                  </td>
                  <td>
                    <Badge tone={m.status === 'active' ? 'ok' : m.status === 'invited' ? 'info' : 'bad'}>{m.status}</Badge>
                  </td>
                  <td className="cell--muted">
                    {m.status === 'invited' && m.invitedAt
                      ? `invited ${timeAgo(m.invitedAt)}`
                      : m.lastActiveAt ? timeAgo(m.lastActiveAt) : 'never'}
                  </td>
                  <td className="cell--actions">
                    {!isSelf && perm('member.remove') ? (
                      m.status === 'invited' ? (
                        <span className="rowactions">
                          <button className="linkbtn linkbtn--danger" onClick={() => dispatch({ type: 'remove-member', memberId: m.id })}>Revoke</button>
                        </span>
                      ) : (
                        <span className="rowactions">
                          {m.status === 'suspended' ? (
                            <button className="linkbtn" onClick={() => dispatch({ type: 'set-member-status', memberId: m.id, status: 'active' })}>
                              Reactivate
                            </button>
                          ) : (
                            <button className="linkbtn" onClick={() => dispatch({ type: 'set-member-status', memberId: m.id, status: 'suspended' })}>
                              Suspend
                            </button>
                          )}
                          <button className="linkbtn linkbtn--danger" onClick={() => setRemoving(m)}>Remove</button>
                        </span>
                      )
                    ) : (
                      <span className="cell--muted">{isSelf ? 'current session' : 'read only'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {invites.length ? (
        <section className="panel panel--tight">
          <header className="panel__head">
            <div>
              <h2 className="panel__title">Waiting on acceptance</h2>
              <p className="panel__note">A pending invitation still holds its seat. That is deliberate: it stops a team from over-inviting.</p>
            </div>
          </header>
          <ul className="invites">
            {invites.map((m) => (
              <li key={m.id}>
                <Avatar name={m.name} size={24} />
                <span><strong>{m.name}</strong><em>{m.email}</em></span>
                <Badge tone={ROLE_TONE[m.role]}>{m.role}</Badge>
                <span className="cell--muted">sent {shortDate(m.invitedAt ?? new Date().toISOString())}</span>
                {perm('member.remove') ? (
                  <button className="linkbtn linkbtn--danger" onClick={() => dispatch({ type: 'remove-member', memberId: m.id })}>Revoke</button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel">
        <header className="panel__head">
          <div>
            <h2 className="panel__title">Permission matrix</h2>
            <p className="panel__note">Rendered from the same table the store consults. Nothing on this screen is decorative.</p>
          </div>
        </header>
        <div className="matrixwrap">
          <table className="table table--matrix">
            <thead>
              <tr>
                <th scope="col">Permission</th>
                {ROLES.map((r) => <th key={r} scope="col" className="num">{r}</th>)}
              </tr>
            </thead>
            <tbody>
              {(Object.keys(PERM_LABEL) as Perm[]).map((p) => (
                <tr key={p}>
                  <td>{PERM_LABEL[p]}</td>
                  {ROLES.map((r) => (
                    <td key={r} className="cell--num">
                      {ROLE_MATRIX[r].includes(p) ? (
                        <svg width="11" height="11" viewBox="0 0 12 12" aria-label="allowed" role="img" className="tick">
                          <path d="M1.5 6.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      ) : (
                        <span className="cross" aria-label="not allowed">·</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Dialog
        open={inviting}
        title="Invite a teammate"
        subtitle={`${tenant.seats - used} seat${tenant.seats - used === 1 ? '' : 's'} available on ${PLANS[tenant.plan].name}.`}
        onClose={() => setInviting(false)}
        footer={
          <>
            <Button variant="quiet" onClick={() => setInviting(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!nameValid || !emailValid || duplicate || full}
              onClick={() => {
                dispatch({ type: 'invite', name: name.trim(), email: email.trim().toLowerCase(), role });
                setInviting(false);
              }}
            >
              Send invitation
            </Button>
          </>
        }
      >
        <Field label="Name" htmlFor="inv-name" error={touched && !nameValid ? 'Give the person a name they will recognise.' : undefined}>
          <input id="inv-name" className="input" value={name} onBlur={() => setTouched(true)} onChange={(e) => setName(e.target.value)} placeholder="Layla Mansour" />
        </Field>
        <Field
          label="Work email"
          htmlFor="inv-email"
          error={email && !emailValid ? 'That address is missing something.' : duplicate ? 'This person is already on the team.' : undefined}
          hint="They get a link, not a password."
        >
          <input id="inv-email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="layla@company.com" />
        </Field>
        <Field label="Role" htmlFor="inv-role" hint="Billing can manage invoices but cannot touch the team.">
          <select id="inv-role" className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        {full ? <p className="dialog__warn">No seats left. The store will refuse this invitation even if you press send.</p> : null}
      </Dialog>

      <Dialog
        open={removing !== null}
        title={removing ? `Remove ${removing.name}?` : ''}
        subtitle="Their seat frees immediately. Their audit history stays."
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button variant="quiet" onClick={() => setRemoving(null)}>Keep them</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (removing) dispatch({ type: 'remove-member', memberId: removing.id });
                setRemoving(null);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="dialog__text">
          {removing?.name} keeps read access to nothing after this. Every entry they wrote remains in the audit chain,
          which is the point of an append-only log.
        </p>
      </Dialog>
    </div>
  );
}
