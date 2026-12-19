import React, { useMemo, useRef, useState } from 'react';
import { compact, dayMonth, num } from './lib/format';

export interface Point {
  date: string;
  value: number;
}

function niceMax(max: number) {
  if (max <= 0) return 10;
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  const norm = max / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}

export function LineChart({
  data, height = 210, unit = '', label, color = 'var(--copper)', fill = 'rgba(168,67,30,0.10)', emptyText,
}: {
  data: Point[];
  height?: number;
  unit?: string;
  label: string;
  color?: string;
  fill?: string;
  emptyText?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const width = 720;
  const pad = { top: 14, right: 12, bottom: 26, left: 46 };

  const { path, area, ticks, max, xs, ys } = useMemo(() => {
    const max = niceMax(Math.max(1, ...data.map((d) => d.value)));
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const xs = (i: number) => pad.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
    const ys = (v: number) => pad.top + innerH - (v / max) * innerH;
    const path = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(d.value).toFixed(1)}`).join(' ');
    const area = `${path} L${xs(data.length - 1).toFixed(1)},${(pad.top + innerH).toFixed(1)} L${xs(0).toFixed(1)},${(pad.top + innerH).toFixed(1)} Z`;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: max * f, y: ys(max * f) }));
    return { path, area, ticks, max, xs, ys };
  }, [data, height]);

  if (!data.length) {
    return (
      <div className="chart chart--empty">
        <p>{emptyText ?? 'No readings in this window yet.'}</p>
      </div>
    );
  }

  const onMove = (e: React.MouseEvent) => {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((e.clientX - box.left) / box.width) * width;
    const ratio = (x - pad.left) / (width - pad.left - pad.right);
    const idx = Math.round(ratio * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, idx)));
  };

  const point = hover != null ? data[hover] : null;

  return (
    <div className="chart" ref={wrap} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <div className="chart__legend">
        <span className="chart__swatch" style={{ background: color }} />
        <span>{label}</span>
        <span className="chart__max">peak {compact(max)}{unit}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label} over ${data.length} days`} className="chart__svg">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.left} x2={width - pad.right} y1={t.y} y2={t.y} stroke="var(--rule-soft)" strokeWidth="1" />
            <text x={pad.left - 8} y={t.y + 4} textAnchor="end" className="chart__axis">{compact(t.v)}</text>
          </g>
        ))}
        <path d={area} fill={fill} />
        <path d={path} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="chart__line" />
        {data.length > 0 && (
          <>
            <text x={pad.left} y={height - 6} className="chart__axis">{dayMonth(data[0].date)}</text>
            <text x={width - pad.right} y={height - 6} textAnchor="end" className="chart__axis">{dayMonth(data[data.length - 1].date)}</text>
          </>
        )}
        {hover != null && point && (
          <g>
            <line x1={xs(hover)} x2={xs(hover)} y1={pad.top} y2={height - pad.bottom} stroke="var(--ink)" strokeWidth="1" strokeDasharray="2 3" />
            <circle cx={xs(hover)} cy={ys(point.value)} r="3.5" fill={color} stroke="var(--surface)" strokeWidth="1.5" />
          </g>
        )}
      </svg>
      {point ? (
        <div className="chart__tip">
          <strong>{num(point.value)}{unit}</strong>
          <span>{new Date(point.date).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })}</span>
        </div>
      ) : null}
    </div>
  );
}

export function Sparkline({ data, color = 'var(--copper)', width = 88, height = 26 }: { data: number[]; color?: string; width?: number; height?: number }) {
  if (data.length < 2) return <svg width={width} height={height} aria-hidden="true" />;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const d = data
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (data.length - 1)) * width).toFixed(1)},${(height - ((v - min) / span) * (height - 4) - 2).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="spark">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function Bars({ data, unit = '' }: { data: Point[]; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars" role="img" aria-label={`Daily activity, ${data.length} days`}>
      {data.map((d) => (
        <div key={d.date} className="bars__col" title={`${dayMonth(d.date)}: ${num(d.value)}${unit}`}>
          <div className="bars__bar" style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }} />
        </div>
      ))}
    </div>
  );
}

export function Donut({ slices, total, caption }: { slices: { label: string; value: number; color: string }[]; total: number; caption: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={caption}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--rule-soft)" strokeWidth="16" />
        {slices.map((s) => {
          const len = total ? (s.value / total) * c : 0;
          const el = (
            <circle
              key={s.label}
              cx="70" cy="70" r={r} fill="none" stroke={s.color} strokeWidth="16"
              strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <ul className="donut__key">
        {slices.map((s) => (
          <li key={s.label}>
            <span className="donut__dot" style={{ background: s.color }} />
            <span className="donut__label">{s.label}</span>
            <span className="donut__val">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
