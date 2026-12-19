import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from './store';
import { PLANS, ISOLATION_LABEL } from './types';
import type { Perm } from './rbac';
import { Badge, Seal, Avatar } from './ui/primitives';
import { timeAgo } from './lib/format';

export interface RouteDef {
  key: string;
  label: string;
  perm?: Perm;
  icon: React.ReactNode;
}

const icon = (d: string) => (
  <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d={d} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ROUTES: RouteDef[] = [
  { key: 'overview', label: 'Overview', icon: icon('M3 10.5L10 4l7 6.5M5 9.5V16h10V9.5') },
  { key: 'tenants', label: 'Tenants', perm: 'tenant.view', icon: icon('M3.5 6.5h13M3.5 6.5v9h13v-9M7 6.5V4h6v2.5M7.5 10h2M7.5 12.5h5') },
  { key: 'team', label: 'Team', perm: 'member.view', icon: icon('M7 9a2.2 2.2 0 100-4.4A2.2 2.2 0 007 9zM2.8 16c.4-2.3 2.1-3.6 4.2-3.6S10.8 13.7 11.2 16M13 5.2a2 2 0 010 3.9M14.4 12.6c1.4.4 2.4 1.5 2.7 3.4') },
  { key: 'subscription', label: 'Subscription', perm: 'billing.view', icon: icon('M3.5 6.5h13v8h-13zM3.5 9.5h13M6.5 12.5h3') },
  { key: 'analytics', label: 'Analytics', perm: 'analytics.view', icon: icon('M4 16V7M9 16V4M14 16v-6M2.5 16.5h15') },
  { key: 'audit', label: 'Audit log', perm: 'audit.view', icon: icon('M5 3.5h10v13H5zM7.5 7h5M7.5 10h5M7.5 13h3') },
  { key: 'architecture', label: 'Architecture', icon: icon('M10 3l6 3.5v7L10 17l-6-3.5v-7L10 3zM10 3v7M4 6.5l6 3.5 6-3.5') },
];

export function useRoute(): [string, (r: string) => void] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/')[0] || 'overview';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const nav = (r: string) => {
    window.location.hash = `/${r}`;
    setRoute(r);
  };
  return [route, nav];
}

export function Rail({ route, nav }: { route: string; nav: (r: string) => void }) {
  const { perm } = useStore();
  return (
    <nav className="rail" aria-label="Sections">
      <div className="rail__mark" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 26 26">
          <rect x="1" y="1" width="10" height="10" fill="var(--copper)" />
          <rect x="15" y="1" width="10" height="10" fill="var(--paper)" />
          <rect x="1" y="15" width="10" height="10" fill="var(--paper)" />
          <rect x="15" y="15" width="10" height="10" fill="var(--teal)" />
        </svg>
      </div>
      <ul className="rail__list">
        {ROUTES.filter((r) => !r.perm || perm(r.perm)).map((r) => (
          <li key={r.key}>
            <button
              className={`rail__item ${route === r.key ? 'is-active' : ''}`}
              onClick={() => nav(r.key)}
              aria-current={route === r.key ? 'page' : undefined}
              title={r.label}
            >
              {r.icon}
              <span className="rail__label">{r.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="rail__foot">
        <span className="rail__version">v1.4.2</span>
      </div>
    </nav>
  );
}

function TenantSwitcher() {
  const { tenant, myTenants, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, []);
  if (!tenant) return null;
  return (
    <div className="switcher" ref={box}>
      <button className="switcher__trigger" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="listbox">
        <Seal seed={tenant.id} size={16} />
        <span className="switcher__name">{tenant.name}</span>
        <span className="switcher__plan">{PLANS[tenant.plan].name}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.4" fill="none" /></svg>
      </button>
      {open ? (
        <div className="switcher__menu" role="listbox" aria-label="Switch tenant">
          <p className="switcher__group">Your tenants</p>
          {myTenants.map((t) => (
            <button
              key={t.id}
              role="option"
              aria-selected={t.id === tenant.id}
              className={`switcher__option ${t.id === tenant.id ? 'is-current' : ''}`}
              onClick={() => {
                dispatch({ type: 'switch-tenant', tenantId: t.id });
                setOpen(false);
                window.location.hash = '/overview';
              }}
            >
              <Seal seed={t.id} size={14} />
              <span>{t.name}</span>
              <em>{ISOLATION_LABEL[t.isolation]}</em>
            </button>
          ))}
          <p className="switcher__note">Everything below the switcher is scoped to the tenant you pick. Nothing leaks between them.</p>
        </div>
      ) : null}
    </div>
  );
}

function AccountMenu({ nav }: { nav: (r: string) => void }) {
  const { actor, state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, []);
  if (!actor) return null;
  const peers = state.members.filter((m) => m.status === 'active');
  return (
    <div className="account" ref={box}>
      <button className="account__trigger" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <Avatar name={actor.name} size={26} />
        <span className="account__meta">
          <strong>{actor.name.split(' ')[0]}</strong>
          <em>{actor.role}</em>
        </span>
      </button>
      {open ? (
        <div className="account__menu">
          <p className="account__group">Signed in as</p>
          <p className="account__who">{actor.name}<br /><span>{actor.email}</span></p>
          <p className="account__group">Switch demo account</p>
          {peers.slice(0, 6).map((m) => (
            <button
              key={m.id}
              className={`account__option ${m.id === actor.id ? 'is-current' : ''}`}
              onClick={() => {
                dispatch({ type: 'sign-in', memberId: m.id });
                setOpen(false);
                nav('overview');
              }}
            >
              <Avatar name={m.name} size={20} />
              <span>{m.name}</span>
              <em>{m.role}</em>
            </button>
          ))}
          <button
            className="account__signout"
            onClick={() => {
              dispatch({ type: 'sign-out' });
              setOpen(false);
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Notifications({ nav }: { nav: (r: string) => void }) {
  const { state, session, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, []);
  const mine = state.notifications.filter((n) => n.tenantId === session?.tenantId);
  const unread = mine.filter((n) => !n.read).length;
  return (
    <div className="bell" ref={box}>
      <button className="iconbtn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`Notifications, ${unread} unread`}>
        <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path d="M4.5 12.5V8a4.5 4.5 0 019 0v4.5l1 1.5h-11l1-1.5zM7.5 15.5a1.6 1.6 0 003 0" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
        {unread > 0 ? <span className="bell__dot">{unread}</span> : null}
      </button>
      {open ? (
        <div className="bell__panel">
          <header className="bell__head">
            <strong>Notifications</strong>
            {unread > 0 ? (
              <button className="linkbtn" onClick={() => dispatch({ type: 'read-all' })}>Mark all read</button>
            ) : <span className="bell__clear">All clear</span>}
          </header>
          {mine.length === 0 ? (
            <p className="bell__empty">Nothing has happened in this tenant yet. Notifications appear here the moment an action lands.</p>
          ) : (
            <ul className="bell__list">
              {mine.slice(0, 8).map((n) => (
                <li key={n.id} className={n.read ? '' : 'is-unread'}>
                  <button onClick={() => { dispatch({ type: 'read-one', id: n.id }); setOpen(false); nav(n.kind === 'billing' ? 'subscription' : n.kind === 'team' ? 'team' : 'overview'); }}>
                    <Badge tone={n.kind === 'billing' ? 'accent' : n.kind === 'team' ? 'info' : 'neutral'}>{n.kind}</Badge>
                    <strong>{n.title}</strong>
                    <span>{n.body}</span>
                    <em>{timeAgo(n.at)}</em>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function CommandPalette({ open, onClose, nav }: { open: boolean; onClose: () => void; nav: (r: string) => void }) {
  const { perm, myTenants, dispatch, session } = useStore();
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const list: { label: string; hint: string; run: () => void }[] = [];
    for (const r of ROUTES) {
      if (r.perm && !perm(r.perm)) continue;
      list.push({ label: r.label, hint: 'Go to', run: () => nav(r.key) });
    }
    for (const t of myTenants) {
      if (t.id === session?.tenantId) continue;
      list.push({ label: t.name, hint: 'Switch tenant', run: () => { dispatch({ type: 'switch-tenant', tenantId: t.id }); nav('overview'); } });
    }
    if (perm('member.invite')) list.push({ label: 'Invite a teammate', hint: 'Team', run: () => nav('team') });
    if (perm('billing.manage')) list.push({ label: 'Change plan or seats', hint: 'Billing', run: () => nav('subscription') });
    if (perm('audit.view')) list.push({ label: 'Verify the audit chain', hint: 'Audit log', run: () => nav('audit') });
    list.push({ label: 'Sign out', hint: 'Session', run: () => { dispatch({ type: 'sign-out' }); } });
    const needle = q.trim().toLowerCase();
    return needle ? list.filter((i) => (i.label + i.hint).toLowerCase().includes(needle)) : list;
  }, [q, perm, myTenants, session, dispatch, nav]);

  useEffect(() => {
    if (open) {
      setQ('');
      setCursor(0);
      setTimeout(() => input.current?.focus(), 30);
    }
  }, [open]);

  if (!open) return null;

  const run = (i: number) => {
    items[i]?.run();
    onClose();
  };

  return (
    <div className="scrim scrim--top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          ref={input}
          className="palette__input"
          placeholder="Jump to a section, switch tenant, or run an action"
          value={q}
          onChange={(e) => { setQ(e.target.value); setCursor(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(items.length - 1, c + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
            if (e.key === 'Enter') { e.preventDefault(); run(cursor); }
            if (e.key === 'Escape') onClose();
          }}
        />
        <ul className="palette__list">
          {items.length === 0 ? <li className="palette__none">No match. Try a section name like "audit".</li> : null}
          {items.map((it, i) => (
            <li key={`${it.label}-${i}`}>
              <button className={i === cursor ? 'is-cursor' : ''} onMouseEnter={() => setCursor(i)} onClick={() => run(i)}>
                <span>{it.label}</span>
                <em>{it.hint}</em>
              </button>
            </li>
          ))}
        </ul>
        <footer className="palette__foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </footer>
      </div>
    </div>
  );
}

export function TopBar({ nav, onPalette }: { nav: (r: string) => void; onPalette: () => void }) {
  const { tenant } = useStore();
  return (
    <header className="topbar">
      <TenantSwitcher />
      <div className="topbar__crumb">
        {tenant ? (
          <>
            <span className="topbar__slug">nexora / {tenant.slug}</span>
            <Badge tone={tenant.status === 'active' ? 'ok' : tenant.status === 'trialing' ? 'info' : tenant.status === 'past_due' ? 'warn' : 'bad'}>
              {tenant.status.replace('_', ' ')}
            </Badge>
          </>
        ) : null}
      </div>
      <button className="searchbtn" onClick={onPalette}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <span>Search or jump to</span>
        <kbd>⌘K</kbd>
      </button>
      <div className="topbar__right">
        <Notifications nav={nav} />
        <AccountMenu nav={nav} />
      </div>
    </header>
  );
}
