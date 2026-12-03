'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpRight, Bookmark, Calendar, ChevronRight, History, Loader2, Plus, RotateCcw, Search, Send, Sparkles } from 'lucide-react';
import {
  useArchiveAskThread,
  useAskInsight,
  useAskThread,
  useAskThreads,
  useCompareInsight,
  type AskThreadView,
  type InsightScopeParams,
} from '@/hooks/use-insights-api';
import { useAuth } from '@/contexts/auth-context';
import { ASK_EXAMPLES, type AskBlock, type AskResult, type AskThreadSummary } from '@/lib/ask';
import type { FoundRecord } from '@/lib/explore';
import type { Filter } from '@/lib/explore';
import type { CompareResult } from '@/lib/insights';
import { formatDate } from '@/lib/format';
import { InsightButton } from '@/components/insight-button';
import { EmptyState, KpiStrip, Segmented, StatusBadge } from '@/components/app';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Panel } from './analytics-ui';
import { SaveReportDialog } from './save-report-dialog';
import { Chip, DataGrid, ExampleList, MultiSeriesChart, Pending, ResultChart, TwoPane, fmtPercent, fmtShort, toChartKind } from './explore-shared';

export type SeedQuery = { dataset: string; measure: string; measures?: string[]; groupBy: string; filters: Filter[] };

/** Four starting points, one per kind of answer (breakdown, pattern, find, credit); the other six are under "More examples". */
const EXAMPLES = [ASK_EXAMPLES[5], ASK_EXAMPLES[4], ASK_EXAMPLES[0], ASK_EXAMPLES[9]].filter(Boolean);
const winnerDot = (w?: string | null) => (w === 'a' ? 'var(--series-1)' : w === 'b' ? 'var(--series-2)' : 'var(--border)');

export function ExploreAsk({ scope, initialQ, onRefine }: Readonly<{ scope: InsightScopeParams; initialQ?: string; onRefine: (q: SeedQuery) => void }>) {
  const { user } = useAuth();
  const isAdmin = user?.roleName === 'company_admin';
  const [q, setQ] = useState(initialQ ?? '');
  // Opened from Bola's "See the full answer in Ask": start on that conversation.
  const params = useSearchParams();
  const [threadId, setThreadId] = useState<string | null>(() => params.get('thread'));
  const [view, setView] = useState<AskThreadView>('mine');
  const [asking, setAsking] = useState<string | null>(null);
  const [lastAsked, setLastAsked] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const askMut = useAskInsight();
  const compareMut = useCompareInsight();
  const threads = useAskThreads(view);
  const thread = useAskThread(threadId);
  const archive = useArchiveAskThread();
  const pending = askMut.isPending;
  const latestRef = useRef<HTMLElement>(null);
  // Another person's thread is read-only: a question asked while it is open starts a thread of your own.
  const ownThread = !threadId || !thread.data || thread.data.mine;

  const submit = (question: string, into: string | null) => {
    compareMut.reset();
    setAsking(question);
    setLastAsked(question);
    askMut.mutate(
      { question, ...scope, thread_id: into ?? undefined },
      {
        onSuccess: (r) => {
          if (r.thread_id) setThreadId(r.thread_id);
          // Older answers carry a comparison to fetch; current ones bring it along.
          if (r.compare && !r.compareResult) compareMut.mutate({ kind: r.compare.kind, aId: r.compare.aId, bId: r.compare.bId, ...scope });
        },
        onSettled: () => setAsking(null),
      },
    );
  };
  const run = (text: string, into: string | null = ownThread ? threadId : null) => {
    const question = text.trim();
    if (!question || pending) return;
    setQ('');
    submit(question, into);
  };
  const startNew = () => { setThreadId(null); askMut.reset(); compareMut.reset(); setQ(''); setHistoryOpen(false); };
  const open = (id: string) => { setThreadId(id); askMut.reset(); setHistoryOpen(false); };

  // A question in the URL (?ask=, e.g. from an old /insights link) runs once on arrival.
  useEffect(() => {
    if (initialQ?.trim()) submit(initialQ.trim(), null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);

  // A new answer scrolls into view from its question, as in a chat.
  useEffect(() => {
    if (!askMut.data) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    latestRef.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  }, [askMut.data]);

  const error = (askMut.error instanceof Error && askMut.error.message) || null;
  const turns = thread.data?.turns ?? [];
  // The answer just given, until the thread reloads with it.
  const latest = askMut.data && (!threadId || askMut.data.thread_id === threadId) && !turns.some((t) => t.id === askMut.data?.turn_id) ? askMut.data : null;
  const answerFor = (r: AskResult) => <AskAnswer result={r} cmp={r.compareResult ?? (r === askMut.data ? compareMut.data : undefined)} comparing={r === askMut.data && compareMut.isPending} onRefine={onRefine} />;
  // Suggested next questions come from the newest answer only, and sit above the box, like suggested replies.
  const newest = latest ?? [...turns].reverse().find((t) => t.answer)?.answer ?? null;
  const followUps = !pending && ownThread ? newest?.followUps ?? [] : [];
  const conversation = !!threadId || !!asking || !!askMut.data;

  const viewOptions = [
    { id: 'mine' as const, label: 'Mine' },
    { id: 'archived' as const, label: 'Archived' },
    ...(isAdmin ? [{ id: 'everyone' as const, label: 'Everyone' }] : []),
  ];
  const history = (
    <section className="rounded-xl border bg-card p-4" aria-label="Your questions">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Your questions</h3>
        <Button type="button" variant="ghost" size="xs" onClick={startNew}>
          <Plus aria-hidden /> Ask a new question
        </Button>
      </div>
      <Segmented className="mt-3" value={view} onChange={setView} options={viewOptions} label="Which questions" />
      <ThreadList threads={threads.data} loading={threads.isLoading} activeId={threadId} showOwner={view === 'everyone'} onOpen={open} />
    </section>
  );

  const t = thread.data;
  const welcome = (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card">
        <EmptyState icon={<Sparkles />} title="Ask about your business" description="Sales, customers, stock, suppliers, credit, kitchen jobs or the tills. Answers use the location and period above." size="compact" />
      </div>
      <ExampleList title="Try asking" featured={EXAMPLES} all={ASK_EXAMPLES} onPick={(x) => run(x)} disabled={pending} />
    </div>
  );

  const results = (
    <div className="flex min-h-full flex-col gap-4">
      {/* On phones the list of questions sits behind a button, so the conversation gets the screen. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" className="lg:hidden" aria-expanded={historyOpen} onClick={() => setHistoryOpen((v) => !v)}>
          <History aria-hidden /> Your questions
        </Button>
        <div className="ml-auto flex items-center gap-3">
          {t && !t.mine && <span className="text-xs text-muted-foreground">Asked by {t.user_name}</span>}
          {t?.mine && (
            <Button type="button" variant="ghost" size="xs" disabled={archive.isPending} onClick={() => archive.mutate({ id: t.id, archived: !t.archived }, { onSuccess: startNew })}>
              {t.archived ? 'Restore conversation' : 'Archive conversation'}
            </Button>
          )}
          {conversation && (
            <Button type="button" variant="ghost" size="xs" className="lg:hidden" onClick={startNew}>
              <Plus aria-hidden /> New question
            </Button>
          )}
        </div>
      </div>
      {historyOpen && <div className="lg:hidden">{history}</div>}

      <div className="flex-1 space-y-6">
        {!conversation && welcome}
        {threadId && thread.isLoading && <Pending text="Loading the conversation…" />}
        {turns.map((turn) => (
          <article key={turn.id} className="space-y-3" aria-label={turn.question}>
            <Question text={turn.question} />
            {turn.answer ? answerFor(turn.answer) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
                <span>This answer is out of date. Run the question again to see it.</span>
                {t?.mine && (
                  <Button type="button" variant="link" size="sm" disabled={pending} onClick={() => run(turn.question, threadId)}>
                    <RotateCcw aria-hidden /> Run the question again
                  </Button>
                )}
              </div>
            )}
          </article>
        ))}
        {latest && <article ref={latestRef} className="scroll-mt-4 space-y-3" aria-label={lastAsked}><Question text={lastAsked} />{answerFor(latest)}</article>}
        {asking && <article className="space-y-3" aria-busy="true"><Question text={asking} /><AnswerLoading status={askMut.statusText} /></article>}
      </div>

      <Composer
        value={q}
        onChange={setQ}
        onSend={() => run(q)}
        pending={pending}
        followUp={!!threadId && ownThread}
        suggestions={followUps}
        onSuggest={(f) => run(f)}
        error={error && !pending ? error : null}
      />
    </div>
  );

  // On desktop the list of questions stays in view while the conversation scrolls, like a chat's
  // history: both columns run the full height, and the list sticks to the top.
  return <TwoPane className="lg:items-stretch" controls={<div className="hidden lg:sticky lg:top-4 lg:block">{history}</div>} results={results} />;
}

/**
 * The question box, pinned to the bottom of the screen as in a chat. It grows with the text:
 * Enter sends, Shift+Enter starts a new line. Suggested next questions sit just above it.
 */
function Composer({ value, onChange, onSend, pending, followUp, suggestions, onSuggest, error }: Readonly<{
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  pending: boolean;
  followUp: boolean;
  suggestions: string[];
  onSuggest: (q: string) => void;
  error: string | null;
}>) {
  const label = followUp ? 'Ask a follow-up question' : 'Ask a question';
  return (
    // Pinned to the bottom with the page colour behind it, so answers scrolling underneath stay hidden.
    <div className="sticky bottom-0 z-20 space-y-2 bg-background pt-2 pb-4">
      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Suggested questions">
          {suggestions.map((s) => (
            <Button key={s} type="button" variant="outline" size="sm" onClick={() => onSuggest(s)}>{s}</Button>
          ))}
        </div>
      )}
      <form className="flex items-end gap-2 rounded-xl border bg-card p-2 shadow-lg" onSubmit={(e) => { e.preventDefault(); onSend(); }}>
        <label htmlFor="explore-question" className="sr-only">{label}</label>
        <Textarea
          id="explore-question"
          rows={1}
          value={value}
          maxLength={500}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); }
          }}
          placeholder={followUp ? 'Ask a follow-up' : 'Ask about your business, e.g. what do Sunday customers buy?'}
          className="max-h-40 min-h-10 resize-none"
        />
        <Button type="submit" size="control" disabled={!value.trim() || pending} aria-busy={pending || undefined}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} Ask
        </Button>
      </form>
    </div>
  );
}

function OpenAsReport({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <button type="button" onClick={onClick} className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-muted">
      <ArrowUpRight size={14} aria-hidden /> Open as a report
    </button>
  );
}

/**
 * The reply being written, as in a chat: three dots that pulse in turn (still when the device asks
 * for reduced motion) and what the agent is doing now, announced once per change.
 */
function AnswerLoading({ status }: Readonly<{ status: string }>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, []);
  return (
    <div ref={ref} className="flex w-fit max-w-full items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <span className="flex items-center gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 animate-pulse rounded-full bg-muted-foreground motion-reduce:animate-none" style={{ animationDelay: `${i * 200}ms` }} />
        ))}
      </span>
      <span role="status" className="text-sm text-muted-foreground">{status ? `${status}…` : 'Working on it…'}</span>
    </div>
  );
}

function Question({ text }: Readonly<{ text: string }>) {
  return <p className="ml-auto w-fit max-w-full rounded-xl bg-muted px-4 py-2 text-sm font-medium">{text}</p>;
}

function ThreadList({ threads, loading, activeId, showOwner, onOpen }: Readonly<{ threads?: AskThreadSummary[]; loading: boolean; activeId: string | null; showOwner: boolean; onOpen: (id: string) => void }>) {
  if (loading) return <div className="mt-3 space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>;
  if (!threads?.length) return <p className="mt-3 text-sm text-muted-foreground">Questions you ask are saved here, with their answers.</p>;
  return (
    <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto">
      {threads.map((t) => (
        <li key={t.id}>
          <Chip onClick={() => onOpen(t.id)} active={t.id === activeId}>
            <span className="block truncate font-medium text-foreground">{t.title}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {[showOwner ? t.user_name : null, formatDate(t.last_asked_at), `${t.turn_count} ${t.turn_count === 1 ? 'question' : 'questions'}`].filter(Boolean).join(', ')}
            </span>
          </Chip>
        </li>
      ))}
    </ul>
  );
}

function AskAnswer({ result, cmp, comparing, onRefine }: Readonly<{ result: AskResult; cmp?: CompareResult; comparing: boolean; onRefine: (q: SeedQuery) => void }>) {
  if (result.blocks?.length) return <AgentAnswer result={result} onRefine={onRefine} />;
  return <RulesAnswer result={result} cmp={cmp} comparing={comparing} onRefine={onRefine} />;
}

function AgentAnswer({ result, onRefine }: Readonly<{ result: AskResult; onRefine: (q: SeedQuery) => void }>) {
  const blocks = result.blocks ?? [];
  const text = blocks.filter((b): b is Extract<AskBlock, { type: 'text' }> => b.type === 'text');
  const rest = blocks.filter((b) => b.type !== 'text');
  const report = result.report;
  const [saving, setSaving] = useState(false);
  return (
    <>
      <section className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs text-muted-foreground">Answer</p>
            {text.map((b, i) => <p key={i} className="text-sm leading-relaxed">{b.text}</p>)}
          </div>
          {report && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setSaving(true)}>
                <Bookmark aria-hidden /> Save as report
              </Button>
              <OpenAsReport onClick={() => onRefine({ dataset: report.dataset, measure: report.measures[0], measures: report.measures, groupBy: report.groupBy, filters: report.filters })} />
            </div>
          )}
        </div>
        {!!result.steps?.length && (
          <details className="mt-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium hover:text-foreground">How I worked this out</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">{result.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </details>
        )}
      </section>
      {rest.map((b, i) => <Block key={i} block={b} />)}
      {saving && report && (
        <SaveReportDialog
          query={{ dataset: report.dataset, measure: report.measures[0], measures: report.measures, groupBy: report.groupBy, filters: report.filters, chart: report.chart }}
          defaultName={`${result.measureLabel} by ${result.groupLabel.toLowerCase()}`}
          onClose={() => setSaving(false)}
          onSaved={() => setSaving(false)}
        />
      )}
    </>
  );
}

function Block({ block }: Readonly<{ block: AskBlock }>) {
  switch (block.type) {
    case 'kpis':
      return (
        <KpiStrip
          label={`Key figures, ${block.periodLabel}`}
          cells={block.items.map((it) => (it.kind === 'label'
            // A name, not a figure: shown in full at a smaller size, wrapping if it is long.
            ? { label: it.label, value: <span title={it.text} className="block text-base leading-snug break-words whitespace-normal">{it.text ?? ''}</span>, detail: fmtShort(it.value, 'money') }
            : { label: it.label, value: it.kind === 'percent' ? fmtPercent(it.value) : fmtShort(it.value, it.kind), change: it.deltaPct == null ? null : { pct: it.deltaPct, goodWhen: 'up' as const, label: block.compareLabel ? `vs ${block.compareLabel}` : undefined } }))}
        />
      );
    case 'chart':
      return (
        <Panel title={block.title}>
          {block.series && block.categories
            ? <MultiSeriesChart categories={block.categories} series={block.series} stacked={block.kind === 'stacked_column'} measureKind={block.measureKind} />
            : <ResultChart rows={(block.points ?? []).map((p) => ({ key: p.label, label: p.label, value: p.value }))} chart={toChartKind(block.kind)} measureLabel={block.measureLabel} measureKind={block.measureKind} groupLabel={block.groupLabel} />}
        </Panel>
      );
    case 'table':
      return (
        <Panel title={block.title}>
          <DataGrid columns={block.columns} rows={block.rows} />
          {block.truncated && <p className="mt-2 text-center text-xs text-muted-foreground">Showing the top rows only. Narrow the question to see the rest.</p>}
        </Panel>
      );
    case 'records':
      return <RecordsList records={block.records} matched={block.matched} shown={block.shown} entityLabel={block.entityLabel} sortLabel={block.sortLabel} />;
    case 'link':
      return (
        <Button variant="outline" size="sm" className="w-fit" render={<Link href={block.href} />} nativeButton={false}>
          <ArrowUpRight aria-hidden /> {block.label}
        </Button>
      );
    case 'steps':
      return (
        <section className="space-y-2 rounded-xl border bg-card p-4 text-sm">
          <p className="font-medium">{block.title}</p>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">{block.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          {block.link && (
            <Button variant="outline" size="sm" render={<Link href={block.link.href} />} nativeButton={false}>
              <ArrowUpRight aria-hidden /> {block.link.label}
            </Button>
          )}
        </section>
      );
    default:
      return null;
  }
}

/** Answers from the rule engine, used when the agent is off or could not answer. */
function RulesAnswer({ result, cmp, comparing, onRefine }: Readonly<{ result: AskResult; cmp?: CompareResult; comparing: boolean; onRefine: (q: SeedQuery) => void }>) {
  const chips = [
    ...(result.mode === 'find' ? ['Find records'] : []),
    result.datasetLabel,
    ...(result.mode === 'aggregate' ? [result.measureLabel, `by ${result.groupLabel}`] : []),
    ...(result.dateChip ? [result.dateChip] : []),
    ...result.filterChips,
  ].filter(Boolean);
  return (
    <>
      <section className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Answer</p>
            <p className="mt-1 text-sm leading-relaxed">{result.narrative}</p>
          </div>
          {!result.compare && result.mode === 'aggregate' && result.rows.length > 0 && (
            <OpenAsReport onClick={() => onRefine({ dataset: result.dataset, measure: result.measure, groupBy: result.groupBy, filters: result.filters })} />
          )}
        </div>
        {chips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Understood as</span>
            {chips.map((c) => <StatusBadge key={c} tone="neutral">{c}</StatusBadge>)}
          </div>
        )}
      </section>

      {/* No dataset means the question could not be answered from the data this person can use. */}
      {!result.dataset ? null : result.mode === 'find' ? (
        result.records && result.records.length > 0 && result.find ? <RecordsList records={result.records} {...result.find} /> : null
      ) : result.compare ? (
        comparing && !cmp ? (
          <Pending text="Loading comparison…" />
        ) : cmp ? (
          <Panel
            title={`${cmp.aLabel} vs ${cmp.bLabel}`}
            subtitle={`${cmp.aWins} to ${cmp.bWins} on metric wins`}
            control={<Link href={`/analytics?tab=compare&kind=${result.compare.kind}&a=${encodeURIComponent(result.compare.aId)}&b=${encodeURIComponent(result.compare.bId)}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Open in Compare <ChevronRight size={14} aria-hidden /></Link>}
          >
            <ul className="space-y-2.5">
              {cmp.insights.map((ins, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm"><span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: winnerDot(ins.winner) }} /><span>{ins.text}</span></li>
              ))}
            </ul>
          </Panel>
        ) : null
      ) : (
        <Panel
          title={`${result.measureLabel} by ${result.groupLabel}`}
          control={<InsightButton title={`${result.measureLabel} by ${result.groupLabel}`} kind={result.measureKind} time={result.chart === 'line'} series={result.rows.map((r) => ({ label: r.label, value: r.value }))} />}
        >
          <ResultChart rows={result.rows} chart={toChartKind(result.chart)} measureLabel={result.measureLabel} measureKind={result.measureKind} groupLabel={result.groupLabel} />
        </Panel>
      )}
    </>
  );
}

function RecordsList({ records, matched, shown, entityLabel, sortLabel, totalAmount, amountKind }: Readonly<{ records: FoundRecord[]; matched: number; shown: number; entityLabel: string; sortLabel: string; totalAmount?: number; amountKind?: 'money' | 'number' }>) {
  const router = useRouter();
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden />
          <h3 className="truncate text-sm font-semibold"><span className="tabular-nums">{matched}</span> {entityLabel}</h3>
          <span className="shrink-0 text-xs text-muted-foreground">by {sortLabel}</span>
        </div>
        {amountKind === 'money' && !!totalAmount && totalAmount > 0 && (
          <div className="shrink-0 text-right"><p className="text-xs text-muted-foreground">Total</p><p className="text-sm font-semibold tabular-nums">{fmtShort(totalAmount, 'money')}</p></div>
        )}
      </div>
      <ul className="max-h-[520px] divide-y overflow-y-auto">
        {records.map((r, i) => {
          const body = (
            <>
              <span className="w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{r.title}</p>
                  {r.count && r.count > 1 && <StatusBadge tone="neutral">{r.count} lines</StatusBadge>}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  {r.date && <span className="inline-flex shrink-0 items-center gap-1"><Calendar size={12} aria-hidden />{formatDate(r.date.length === 10 ? `${r.date}T12:00:00Z` : r.date)}</span>}
                  {r.subtitle && <span className="truncate">{r.subtitle}</span>}
                </div>
              </div>
              {r.amount != null && r.amountKind === 'money' && <p className="shrink-0 text-sm font-semibold tabular-nums">{fmtShort(r.amount, 'money')}</p>}
              {r.link && <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden />}
            </>
          );
          return (
            <li key={r.id + i}>
              {r.link ? (
                <button type="button" onClick={() => router.push(r.link!)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/40">{body}</button>
              ) : (
                <div className="flex items-center gap-3 px-4 py-2.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {matched > shown && <p className="border-t px-4 py-2 text-center text-xs text-muted-foreground tabular-nums">Showing the top {shown} of {matched}. Narrow it with an amount or date.</p>}
    </section>
  );
}
