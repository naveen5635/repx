import type { BodyMetric, Measurement } from '../types';

export interface MetricDef {
  key: BodyMetric;
  label: string;
  unit: 'kg' | 'in';
}

/** Order shown in the form, tiles and reports. */
export const METRICS: MetricDef[] = [
  { key: 'weight', label: 'Weight', unit: 'kg' },
  { key: 'chest', label: 'Chest', unit: 'in' },
  { key: 'arms', label: 'Arms', unit: 'in' },
  { key: 'upperBelly', label: 'Upper Belly', unit: 'in' },
  { key: 'belly', label: 'Belly', unit: 'in' },
  { key: 'waist', label: 'Lower Belly (Waist)', unit: 'in' },
  { key: 'quads', label: 'Quads', unit: 'in' },
];

export const metricDef = (k: BodyMetric) => METRICS.find((m) => m.key === k)!;

/** Today's local date as YYYY-MM-DD (not UTC, so late-evening entries keep the right day). */
export function todayISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Local-midnight timestamp for a YYYY-MM-DD date. */
export function dateToTs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
}

export const isISODate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const byDateAsc = (a: Measurement, b: Measurement) => a.date.localeCompare(b.date);

/** Points for one metric, oldest first, only where that metric was recorded. */
export function metricSeries(list: Measurement[], key: BodyMetric) {
  return [...list]
    .sort(byDateAsc)
    .filter((m) => typeof m.values[key] === 'number')
    .map((m) => ({ x: dateToTs(m.date), y: m.values[key] as number, date: m.date }));
}

export interface MetricSummary {
  def: MetricDef;
  latest: number | null;
  latestDate: string | null;
  /** Change since the previous recording of this metric. */
  change: number | null;
  /** Change since the first recording of this metric. */
  total: number | null;
  count: number;
}

export function summarize(list: Measurement[]): MetricSummary[] {
  return METRICS.map((def) => {
    const s = metricSeries(list, def.key);
    const last = s[s.length - 1];
    return {
      def,
      latest: last?.y ?? null,
      latestDate: last?.date ?? null,
      change: s.length > 1 ? last.y - s[s.length - 2].y : null,
      total: s.length > 1 ? last.y - s[0].y : null,
      count: s.length,
    };
  });
}
