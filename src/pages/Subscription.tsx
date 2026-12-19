import { useState } from 'react';
import { useStore, proration, billingPeriod } from '../store';
import { PLANS } from '../types';
import type { PlanId } from '../types';
import { SectionHead, Badge, Button, Dialog, Meter, Field, Denied, Avatar } from '../ui/primitives';
import { money, shortDate, num, compact } from '../lib/format';
import { mrrCents, seatsUsed, tenantInvoices, usageWindow, apiSum } from '../lib/select';
import { PERM_OWNER } from '../rbac';

export default function Subscription() {
  const { state, tenant, actor, perm, dispatch } = useStore();
  const [draftPlan, setDraftPlan] = useState<PlanId | null>(null);
  const [draftSeats, setDraftSeats] = useState(0);
  const [cancelling, setCancelling] = useState(false);

  if (!tenant || !actor) return null;
  if (!perm('billing.view')) {
    return (
      <div className="page">
        <SectionHead eyebrow={tenant.name} title="Subscription" />
        <Denied role={actor.role} needs={PERM_OWNER['billing.view']} />
      </div>
    );
  }

  const plan = PLANS[tenant.plan];
  const used = seatsUsed(state, tenant);
  const invoices = tenantInvoices(state, tenant);
  const usage = usageWindow(state, tenant.id, 30);
  const calls = apiSum(usage);
  const storage = usage.length ? usage[usage.length - 1].storageGb : 0;
  const period = billingPeriod();
  const canManage = perm('billing.manage');
  const billingPerson = state.members.find((m) => m.tenantId === tenant.id && m.role === 'billing' && m.status === 'active');

  const target: PlanId = draftPlan ?? tenant.plan;
  const seats: number = draftSeats || tenant.seats;
  const preview = proration(tenant, target, seats);
  const changed = target !== tenant.plan || seats !== tenant.seats;
  const seatFloor = Math.max(used, 1);
  const seatError = seats < seatFloor ? `${used} seats are already assigned. Go below that and the change is refused.` : undefined;
  const overMax = seats > PLANS[target].maxSeats;

  return (
    <div className="page">
      <SectionHead
        eyebrow={`${tenant.name} · billing`}
        title="Subscription and seats"
        note="Proration is arithmetic, not a mock: it uses the days left in the current period and the real per-seat rate."
        actions={canManage ? <Button variant="ghost" size="sm" onClick={() => setCancelling(true)}>Cancel subscription</Button> : undefined}
      />

      <div className="split split--billing">
        <section className="panel panel--plan">
          <header className="panel__head">
            <div>
              <p className="eyebrow">Current plan</p>
              <h2 className="plan__name">{plan.name}</h2>
              <p className="plan__blurb">{plan.blurb}</p>
            </div>
            <Badge tone={tenant.status === 'active' ? 'ok' : tenant.status === 'past_due' ? 'warn' : 'info'}>{tenant.status.replace('_', ' ')}</Badge>
          </header>
          <div className="plan__figures">
            <div>
              <span>Per seat</span>
              <strong>{money(plan.pricePerSeat * 100)}</strong>
            </div>
            <div>
              <span>Seats billed</span>
              <strong>{tenant.seats}</strong>
            </div>
            <div>
              <span>Recurring</span>
              <strong>{money(mrrCents(tenant))}</strong>
            </div>
            <div>
              <span>Renews</span>
              <strong>{shortDate(period.end.toISOString())}</strong>
            </div>
          </div>
          <div className="plan__meters">
            <div>
              <div className="plan__meterhead"><span>API calls</span><em>{compact(calls)} of {compact(plan.apiCalls)}</em></div>
              <Meter value={calls} max={plan.apiCalls} label="API calls" tone={calls > plan.apiCalls ? 'bad' : 'accent'} />
            </div>
            <div>
              <div className="plan__meterhead"><span>Storage</span><em>{num(Math.round(storage))} of {compact(plan.storageGb)} GB</em></div>
              <Meter value={storage} max={plan.storageGb} label="Storage" tone={storage > plan.storageGb ? 'bad' : 'accent'} />
            </div>
            <div>
              <div className="plan__meterhead"><span>Seats</span><em>{used} of {tenant.seats} assigned</em></div>
              <Meter value={used} max={tenant.seats} label="Seats" tone={used >= tenant.seats ? 'warn' : 'accent'} />
            </div>
          </div>
          <div className="plan__contact">
            <p className="eyebrow">Billing contact</p>
            {billingPerson ? (
              <div className="plan__contactrow">
                <Avatar name={billingPerson.name} size={24} />
                <span>
                  <strong>{billingPerson.name}</strong>
                  <em>{billingPerson.email}</em>
                </span>
              </div>
            ) : (
              <p className="plan__empty">No one holds the billing role in this tenant. Invoices go to the owner.</p>
            )}
          </div>
        </section>

        <section className="panel panel--change">
          <header className="panel__head">
            <div>
              <h2 className="panel__title">Change plan</h2>
              <p className="panel__note">Pick a plan and a seat count. The invoice preview updates before you commit.</p>
            </div>
          </header>

          <div className="plangrid">
            {(Object.keys(PLANS) as PlanId[]).map((id) => {
              const p = PLANS[id];
              return (
                <button
                  key={id}
                  className={`plancard ${target === id ? 'is-picked' : ''}`}
                  onClick={() => { if (canManage) { setDraftPlan(id); setDraftSeats(Math.min(Math.max(seats, seatFloor), p.maxSeats)); } }}
                  disabled={!canManage}
                  aria-pressed={target === id}
                >
                  <span className="plancard__name">{p.name}</span>
                  <span className="plancard__price">{money(p.pricePerSeat * 100)}<em>/seat</em></span>
                  <span className="plancard__seats">up to {p.maxSeats} seats</span>
                </button>
              );
            })}
          </div>

          <Field
            label="Seats"
            htmlFor="seats"
            hint={`Between ${seatFloor} and ${PLANS[target].maxSeats} on ${PLANS[target].name}.`}
            error={seatError ?? (overMax ? `${PLANS[target].name} tops out at ${PLANS[target].maxSeats} seats.` : undefined)}
          >
            <input
              id="seats"
              type="number"
              className="input input--num"
              value={seats}
              min={1}
              max={PLANS[target].maxSeats}
              onChange={(e) => setDraftSeats(Math.max(1, Number(e.target.value) || 1))}
              disabled={!canManage}
            />
          </Field>

          <div className="proration" aria-live="polite">
            <p className="proration__head">
              Proration for the {preview.daysLeft} of {preview.daysInMonth} days left in this period
            </p>
            <dl>
              <div><dt>Credit for unused time</dt><dd className="cell--num">−{money(preview.credit)}</dd></div>
              <div><dt>Charge at the new rate</dt><dd className="cell--num">{money(preview.charge)}</dd></div>
              <div className="proration__net">
                <dt>{preview.net >= 0 ? 'Due now' : 'Credit to next invoice'}</dt>
                <dd className="cell--num">{money(Math.abs(preview.net))}</dd>
              </div>
            </dl>
            {!changed ? <p className="proration__idle">Nothing has changed yet. Pick a different plan or seat count.</p> : null}
          </div>

          <Button
            variant="primary"
            disabled={!canManage || !changed || !!seatError || overMax}
            onClick={() => {
              dispatch({ type: 'change-plan', plan: target, seats });
              setDraftPlan(null);
              setDraftSeats(0);
            }}
          >
            {canManage ? (preview.net >= 0 ? `Confirm and issue ${money(preview.net)}` : `Confirm and credit ${money(Math.abs(preview.net))}`) : 'Your role cannot change billing'}
          </Button>
          {!canManage ? <p className="proration__idle">A {actor.role} can read this page but the store refuses the write.</p> : null}
        </section>
      </div>

      <section className="panel panel--flush">
        <header className="panel__head panel__head--pad">
          <div>
            <h2 className="panel__title">Invoices</h2>
            <p className="panel__note">Issued monthly on the first. A failed payment stays open until it is settled or the subscription is cancelled.</p>
          </div>
          <span className="panel__meta">{invoices.length} issued</span>
        </header>
        {invoices.length === 0 ? (
          <div className="empty empty--inline">
            <h3 className="empty__title">No invoices yet</h3>
            <p className="empty__body">A trial does not bill. The first invoice appears when the trial converts to {plan.name}.</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Issued</th>
                <th scope="col">Period</th>
                <th scope="col" className="num">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="cell--mono">{i.number}</td>
                  <td className="cell--muted">{shortDate(i.issuedAt)}</td>
                  <td className="cell--muted">{shortDate(i.periodStart)} to {shortDate(i.periodEnd)}</td>
                  <td className="cell--num">{money(i.amount)}</td>
                  <td>
                    <Badge tone={i.status === 'paid' ? 'ok' : i.status === 'open' ? 'warn' : 'neutral'}>{i.status}</Badge>
                  </td>
                  <td className="cell--muted">{i.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Dialog
        open={cancelling}
        title="Cancel the subscription?"
        subtitle={`${tenant.name} keeps working until ${shortDate(period.end.toISOString())}.`}
        onClose={() => setCancelling(false)}
        footer={
          <>
            <Button variant="quiet" onClick={() => setCancelling(false)}>Keep the plan</Button>
            <Button
              variant="danger"
              onClick={() => {
                dispatch({ type: 'cancel-subscription' });
                setCancelling(false);
              }}
            >
              Cancel at period end
            </Button>
          </>
        }
      >
        <p className="dialog__text">
          The tenant is frozen at the end of the paid period: sign-in stops, the API answers 402, and nothing is deleted
          for 30 days. If the reason is price, dropping to {PLANS.starter.name} keeps the data live for a third of the cost.
        </p>
        <div className="dialog__row">
          <Button variant="ghost" size="sm" onClick={() => { setCancelling(false); setDraftPlan('starter'); setDraftSeats(Math.max(seatFloor, Math.min(tenant.seats, PLANS.starter.maxSeats))); }}>
            Show the downgrade instead
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
