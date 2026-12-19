import React, { useEffect, useId, useRef, useState } from 'react';
import { mulberry32, hashSeed } from '../lib/rng';
import { initials } from '../lib/format';

/** Deterministic 5x5 seal derived from a tenant id: the same tenant always draws the same mark. */
export function Seal({ seed, size = 18, tone = 'ink' }: { seed: string; size?: number; tone?: 'ink' | 'light' }) {
  const rand = mulberry32(hashSeed(seed));
  const cells: boolean[] = [];
  for (let y = 0; y < 5; y++) {
    const row = [0, 1, 2].map(() => rand() > 0.44);
    cells.push(row[0], row[1], row[2], row[1], row[0]);
  }
  const on = tone === 'light' ? 'var(--paper)' : 'var(--ink)';
  return (
    <svg width={size} height={size} viewBox="0 0 5 5" aria-hidden="true" className="seal">
      <rect width="5" height="5" fill="transparent" />
      {cells.map((c, i) =>
        c ? <rect key={i} x={i % 5} y={Math.floor(i / 5)} width="1" height="1" fill={on} /> : null,
      )}
    </svg>
  );
}

export function Badge({
  children, tone = 'neutral',
}: { children: React.ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'accent' | 'info' }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Button({
  children, onClick, variant = 'ghost', size = 'md', disabled, title, type = 'button',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'quiet' | 'danger' | 'accent';
  size?: 'sm' | 'md';
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={`btn btn--${variant} btn--${size}`} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}

export function Avatar({ name, role, size = 28 }: { name: string; role?: string; size?: number }) {
  const hue = hashSeed(name) % 360;
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: `hsl(${hue} 22% 88%)`, color: `hsl(${hue} 40% 24%)`, fontSize: size * 0.38 }}
      title={role ? `${name} · ${role}` : name}
    >
      {initials(name)}
    </span>
  );
}

export function Meter({ value, max, label, tone = 'accent' }: { value: number; max: number; label: string; tone?: 'accent' | 'warn' | 'bad' }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return (
    <div className="meter" role="img" aria-label={`${label}: ${pct}% used`}>
      <div className={`meter__fill meter__fill--${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Field({
  label, hint, error, children, htmlFor,
}: { label: string; hint?: string; error?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="field__error">{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({
  title, body, action, glyph = 'seal',
}: { title: string; body: string; action?: React.ReactNode; glyph?: 'seal' | 'chart' | 'lock' }) {
  return (
    <div className="empty">
      <div className="empty__glyph" aria-hidden="true">
        {glyph === 'chart' ? (
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <path d="M4 28V6M4 28h26" stroke="currentColor" strokeWidth="1.5" />
            <path d="M9 22l5-7 5 4 6-9" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
          </svg>
        ) : glyph === 'lock' ? (
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <rect x="8" y="15" width="18" height="13" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 15v-4a5 5 0 0110 0v4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        ) : (
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <rect x="6" y="6" width="8" height="8" stroke="currentColor" strokeWidth="1.5" />
            <rect x="20" y="6" width="8" height="8" stroke="currentColor" strokeWidth="1.5" />
            <rect x="6" y="20" width="8" height="8" stroke="currentColor" strokeWidth="1.5" />
            <path d="M20 20h8v8h-8z" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
          </svg>
        )}
      </div>
      <h3 className="empty__title">{title}</h3>
      <p className="empty__body">{body}</p>
      {action ? <div className="empty__action">{action}</div> : null}
    </div>
  );
}

export function Dialog({
  open, title, subtitle, onClose, children, footer, width = 520,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const labelId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={labelId} tabIndex={-1} ref={ref} style={{ maxWidth: width }}>
        <header className="dialog__head">
          <div>
            <h2 className="dialog__title" id={labelId}>{title}</h2>
            {subtitle ? <p className="dialog__subtitle">{subtitle}</p> : null}
          </div>
          <button className="iconbtn" onClick={onClose} aria-label="Close dialog">
            <svg width="14" height="14" viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
        </header>
        <div className="dialog__body">{children}</div>
        {footer ? <footer className="dialog__foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function ToastHost({ toast, onDismiss }: { toast: { id: number; tone: 'ok' | 'warn' | 'error'; title: string; body?: string } | null; onDismiss: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (toast) requestAnimationFrame(() => setMounted(true));
    else setMounted(false);
  }, [toast]);
  if (!toast) return null;
  return (
    <div className={`toast toast--${toast.tone} ${mounted ? 'is-in' : ''}`} role="status" aria-live="polite">
      <div className="toast__mark" aria-hidden="true">
        {toast.tone === 'ok' ? '✓' : toast.tone === 'warn' ? '!' : '×'}
      </div>
      <div className="toast__text">
        <strong>{toast.title}</strong>
        {toast.body ? <span>{toast.body}</span> : null}
      </div>
      <button className="iconbtn iconbtn--dark" onClick={onDismiss} aria-label="Dismiss">×</button>
    </div>
  );
}

export function SectionHead({
  eyebrow, title, note, actions,
}: { eyebrow: string; title: string; note?: string; actions?: React.ReactNode }) {
  return (
    <div className="sectionhead">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="h1">{title}</h1>
        {note ? <p className="sectionhead__note">{note}</p> : null}
      </div>
      {actions ? <div className="sectionhead__actions">{actions}</div> : null}
    </div>
  );
}

export function Denied({ role, needs, children }: { role: string; needs: string; children?: React.ReactNode }) {
  return (
    <div className="denied">
      <div className="denied__body">
        <p className="eyebrow">403 · role check</p>
        <h2 className="denied__title">This screen is closed to a {role}</h2>
        <p className="denied__text">
          {children ?? `Reading this needs a permission your role does not carry. Ask ${needs} to open it, or switch
          account from the menu at the top right. The store rejected the request, so nothing was written.`}
        </p>
      </div>
      <div className="denied__code" aria-hidden="true">
        <span>role</span>
        <strong>{role}</strong>
        <span>missing</span>
        <strong>{needs}</strong>
      </div>
    </div>
  );
}
