import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtDate } from '../lib/stats';

export interface ChartPoint {
  x: number; // timestamp
  y: number;
}

interface Props {
  points: ChartPoint[];
  formatY: (v: number) => string;
  label: string;
  height?: number;
}

const PAD = { top: 16, right: 16, bottom: 28, left: 44 };

function niceTicks(min: number, max: number, count = 3): number[] {
  if (min === max) {
    const d = Math.abs(min) * 0.1 || 1;
    min -= d;
    max += d;
  }
  const raw = (max - min) / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

/** Single-series line chart with a tap/hover crosshair and tooltip. */
export function LineChart({ points, formatY, label, height = 220 }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const ys = points.map((p) => p.y);
    const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
    const yMin = ticks[0];
    const yMax = ticks[ticks.length - 1];
    const innerW = width - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    // Evenly spaced by session keeps sparse histories readable.
    const sx = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
    const sy = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;
    const coords = points.map((p, i) => ({ cx: sx(i), cy: sy(p.y) }));
    const line = coords.map((c, i) => `${i ? 'L' : 'M'}${c.cx.toFixed(1)},${c.cy.toFixed(1)}`).join(' ');
    const area = coords.length > 1 ? `${line} L${coords[coords.length - 1].cx},${PAD.top + innerH} L${coords[0].cx},${PAD.top + innerH} Z` : '';
    return { ticks, sy, coords, line, area, innerH };
  }, [points, width, height]);

  if (!points.length) return null;

  const pick = (clientX: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clientX - rect.left;
    let best = 0;
    geo.coords.forEach((c, i) => {
      if (Math.abs(c.cx - x) < Math.abs(geo.coords[best].cx - x)) best = i;
    });
    setHover(best);
  };

  const last = points.length - 1;
  const shown = hover ?? null;
  const tipLeft = shown !== null ? Math.min(Math.max(geo.coords[shown].cx, 70), width - 70) : 0;

  return (
    <div className="chart" ref={wrapRef}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}: ${points.length} sessions, latest ${formatY(points[last].y)}`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      >
        <defs>
          <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {geo.ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={geo.sy(t)} y2={geo.sy(t)} className="chart-grid" />
            <text x={PAD.left - 8} y={geo.sy(t)} className="chart-axis" textAnchor="end" dominantBaseline="middle">
              {formatY(t)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={height - 8} className="chart-axis">
          {fmtDate(points[0].x, { day: 'numeric', month: 'short' })}
        </text>
        {last > 0 && (
          <text x={width - PAD.right} y={height - 8} className="chart-axis" textAnchor="end">
            {fmtDate(points[last].x, { day: 'numeric', month: 'short' })}
          </text>
        )}
        {geo.area && <path d={geo.area} fill="url(#chart-fill)" />}
        <path d={geo.line} className="chart-line" />
        {shown !== null && (
          <line x1={geo.coords[shown].cx} x2={geo.coords[shown].cx} y1={PAD.top} y2={PAD.top + geo.innerH} className="chart-cross" />
        )}
        {geo.coords.map((c, i) => (
          <circle key={i} cx={c.cx} cy={c.cy} r={i === shown ? 6 : 4} className="chart-dot" />
        ))}
      </svg>
      {shown !== null && (
        <div className="chart-tip" style={{ left: tipLeft }}>
          <strong>{formatY(points[shown].y)}</strong>
          <span>{fmtDate(points[shown].x)}</span>
        </div>
      )}
    </div>
  );
}
