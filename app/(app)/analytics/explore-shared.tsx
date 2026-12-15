'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_TOOLTIP, formatAxisMoney, formatCount, formatMoney, formatMoneyShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AXIS_TICK, BAR_CURSOR, RankedBars } from './analytics-ui';

export type ResultRow = { key: string; label: string; value: number };
export type ValueKind = 'money' | 'number';
/** No pie: part-of-whole breakdowns show as a ranked bar list with shares. */
export type ChartKind = 'column' | 'bar' | 'line' | 'table';
export const CHART_KINDS: [ChartKind, string][] = [['column', 'Columns'], ['bar', 'Ranked bars'], ['line', 'Line'], ['table', 'Table']];

/** The Ask API may still suggest a pie; show it as ranked bars. */
export const toChartKind = (c: string): ChartKind => (c === 'pie' ? 'bar' : (CHART_KINDS.some(([k]) => k === c) ? (c as ChartKind) : 'column'));

export const fmtShort = (v: number, kind: ValueKind) => (kind === 'money' ? formatMoneyShort(v) : formatCount(v));
export const fmtExact = (v: number, kind: ValueKind) => (kind === 'money' ? formatMoney(v) : formatCount(v));
const fmtAxis = (v: number, kind: ValueKind) => (kind === 'money' ? formatAxisMoney(v) : formatCount(v));

export const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring';

export function ResultChart({ rows, chart, measureLabel, measureKind, groupLabel }: Readonly<{ rows: ResultRow[]; chart: ChartKind; measureLabel: string; measureKind: ValueKind; groupLabel: string }>) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">Nothing matches. Try fewer filters or a longer period.</p>;
  if (chart === 'table') return <ResultTable rows={rows} kind={measureKind} label={groupLabel} />;
  if (chart === 'bar') return <RankedBars rows={rows} format={(n) => fmtShort(n, measureKind)} limit={12} />;
  // A line is a timeline: every point stays. Columns show the top 12.
  const capped = chart !== 'line' && rows.length > 12;
  const data = chart === 'line' ? rows : rows.slice(0, 12);
  const tooltipFormat = (v: unknown) => fmtExact(Number(v), measureKind);
  return (
    <>
      <div className="h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          {chart === 'line' ? (
            <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} minTickGap={16} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => fmtAxis(Number(v), measureKind)} />
              <Tooltip {...CHART_TOOLTIP} formatter={tooltipFormat} />
              <Line type="monotone" dataKey="value" name={measureLabel} stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3, fill: 'var(--chart-1)' }} />
            </LineChart>
          ) : (
            <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval={0} angle={-30} textAnchor="end" height={64} />
              <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => fmtAxis(Number(v), measureKind)} />
              <Tooltip {...CHART_TOOLTIP} cursor={BAR_CURSOR} formatter={tooltipFormat} />
              <Bar dataKey="value" name={measureLabel} fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={26} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      {capped && <p className="mt-2 text-center text-xs text-muted-foreground tabular-nums">Showing the top 12 of {rows.length}</p>}
    </>
  );
}

/** Series colours in order; a fifth series and beyond share the "other" colour. */
const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)'];

/**
 * Columns with several series side by side (this period against the last, two locations) or
 * stacked (a mix over time). Categories on the x axis, one coloured series each with a legend.
 */
export function MultiSeriesChart({ categories, series, stacked, measureKind }: Readonly<{ categories: string[]; series: { label: string; values: number[] }[]; stacked?: boolean; measureKind: ValueKind }>) {
  if (categories.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">Nothing matches. Try fewer filters or a longer period.</p>;
  const data = categories.slice(0, 12).map((label, i) => Object.fromEntries([['label', label], ...series.map((s, j) => [`s${j}`, s.values[i] ?? 0])]));
  const tooltipFormat = (v: unknown) => fmtExact(Number(v), measureKind);
  return (
    <>
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Series">
        {series.map((s, j) => (
          <li key={s.label} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: SERIES[j] ?? 'var(--series-other)' }} />
            {s.label}
          </li>
        ))}
      </ul>
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval={0} angle={-30} textAnchor="end" height={64} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => fmtAxis(Number(v), measureKind)} />
            <Tooltip {...CHART_TOOLTIP} cursor={BAR_CURSOR} formatter={tooltipFormat} />
            {series.map((s, j) => (
              <Bar key={s.label} dataKey={`s${j}`} name={s.label} fill={SERIES[j] ?? 'var(--series-other)'} stackId={stacked ? 'all' : undefined} radius={stacked ? undefined : [4, 4, 0, 0]} maxBarSize={stacked ? 32 : 18} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {categories.length > 12 && <p className="mt-2 text-center text-xs text-muted-foreground tabular-nums">Showing the first 12 of {categories.length}</p>}
    </>
  );
}

/** A percentage to one decimal place at most: "44%", "12.5%". */
export const fmtPercent = (v: number) => `${Math.round(v * 10) / 10}%`;

/** A plain table of labelled columns; figures right-aligned. */
export function DataGrid({ columns, rows }: Readonly<{ columns: { label: string; kind: 'text' | ValueKind | 'percent' }[]; rows: (string | number)[][] }>) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
          <tr>{columns.map((c) => <th key={c.label} scope="col" className={cn('px-4 py-2 font-medium', c.kind === 'text' ? 'text-left' : 'text-right')}>{c.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => {
                const kind = columns[j]?.kind ?? 'text';
                return kind === 'text'
                  ? <td key={j} className="px-4 py-2 font-medium">{String(cell)}</td>
                  : <td key={j} className="px-4 py-2 text-right tabular-nums">{kind === 'percent' ? fmtPercent(Number(cell)) : fmtExact(Number(cell), kind)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultTable({ rows, kind, label }: Readonly<{ rows: ResultRow[]; kind: ValueKind; label: string }>) {
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium">{label}</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Value</th>
            <th scope="col" className="w-16 px-4 py-2 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="px-4 py-2 font-medium">{r.label}</td>
              <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmtExact(r.value, kind)}</td>
              <td className="px-4 py-2 text-right text-xs text-muted-foreground tabular-nums">{total > 0 ? Math.round((r.value / total) * 100) : 0}%</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t">
            <td className="px-4 py-2 font-medium text-muted-foreground">Total</td>
            <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmtExact(total, kind)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function Pending({ text }: Readonly<{ text: string }>) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border bg-card p-12 text-center text-sm text-muted-foreground" role="status">
      <Loader2 className="animate-spin" size={16} aria-hidden /> {text}
    </div>
  );
}

/** Two panes on desktop (controls left, results right); results first on phones. */
export function TwoPane({ controls, results, className }: Readonly<{ controls: ReactNode; results: ReactNode; className?: string }>) {
  return (
    <div className={cn('grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(280px,340px)_1fr]', className)}>
      <div className="order-2 min-w-0 space-y-4 lg:order-1">{controls}</div>
      <div className="order-1 min-w-0 space-y-4 lg:order-2">{results}</div>
    </div>
  );
}

/** `active`: the chip for the item open now, such as a saved conversation; screen readers hear it too. */
export function Chip({ children, onClick, disabled, active }: Readonly<{ children: ReactNode; onClick: () => void; disabled?: boolean; active?: boolean }>) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-current={active ? 'true' : undefined} className={cn('w-full rounded-md border px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50', active ? 'bg-muted' : 'bg-background')}>
      {children}
    </button>
  );
}

/**
 * A short list of example prompts with the rest behind "More examples", so every example the old
 * Insights page offered is still one click away.
 */
export function ExampleList({ title, featured, all, onPick, disabled }: Readonly<{ title: string; featured: string[]; all: readonly string[]; onPick: (q: string) => void; disabled?: boolean }>) {
  const [open, setOpen] = useState(false);
  const rest = all.filter((x) => !featured.includes(x));
  const shown = open ? [...featured, ...rest] : featured;
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="mt-3 space-y-2">
        {shown.map((ex) => <Chip key={ex} onClick={() => onPick(ex)} disabled={disabled}>{ex}</Chip>)}
      </div>
      {rest.length > 0 && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          {open ? 'Fewer examples' : `More examples (${rest.length})`}
          <ChevronDown size={14} aria-hidden className={open ? 'rotate-180' : ''} />
        </button>
      )}
    </section>
  );
}
