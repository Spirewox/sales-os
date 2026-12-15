/**
 * Mock answers for Ask (`POST insights/ask`) and its saved threads, from the sample sales. It shapes
 * answers like the agent does (text, key figures, a chart, a table, steps, follow-ups) so the page
 * can be designed without a backend. No model is called. Pure apart from the store passed in, so
 * `npm test` can check it.
 */
import type * as Data from './data';
import type { AskBlock, AskResult, AskThreadDetail, AskThreadSummary } from '@/lib/ask';
import { runMockExplore, type ExploreContext } from './explore';

type Db = Pick<typeof Data, 'sales'>;
type Turn = { id: string; question: string; asked_at: string; answer: AskResult; scope: Record<string, string | undefined> };
type Thread = { id: string; user_id: string; user_name: string; title: string; archived: boolean; last_asked_at: string; turns: Turn[] };
export type AskStore = { threads: Thread[]; seq: number };
export type AskUser = { id: string; name: string; permissions: string[]; isAdmin: boolean };

export const createAskStore = (): AskStore => ({ threads: [], seq: 0 });

const COST_WORDS = /\b(profit|margin|cost|markup)\b/i;

/** An agent-shaped answer: revenue by product with key figures, or a neutral "no answer". */
export function mockAskAnswer(db: Db, question: string, user: AskUser, ctx: ExploreContext): AskResult {
  const base = { filters: [], filterChips: [], understoodAs: '', engine: 'agent' as const };
  // Silent: a cost question from someone without the switch gets the same reply as any unanswerable one.
  if (COST_WORDS.test(question) && !user.permissions.includes('view_sales_costs')) {
    return {
      ...base, ok: false, mode: 'aggregate', dataset: '', datasetLabel: '', measure: '', measureLabel: '', groupBy: '', groupLabel: '',
      chart: 'table', rows: [], total: 0, measureKind: 'number',
      narrative: 'I could not find an answer to that in the data. Try asking it another way, or pick one of the examples.',
      blocks: [{ type: 'text', text: 'I could not find an answer to that in the data. Try asking it another way, or pick one of the examples.' }],
      steps: [], followUps: [],
    };
  }
  const byProduct = runMockExplore(db, { dataset: 'sales', measure: 'revenue', groupBy: 'Product' }, ctx);
  const orders = runMockExplore(db, { dataset: 'sales', measure: 'orders', groupBy: 'Product' }, ctx);
  const customers = new Set(db.sales.filter((s) => s.status !== 'Voided' && ctx.inRange(s.date) && ctx.inScope(s.hub ?? null)).map((s) => s.customer_name)).size;
  const orderCount = orders.rows.reduce((a, r) => a + r.value, 0);
  const top = byProduct.rows[0];
  const money = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;
  const text = top
    ? `Revenue for the period is ${money(byProduct.total)} from ${orderCount.toLocaleString('en-NG')} orders. ${top.label} sells most, with ${Math.round((top.value / (byProduct.total || 1)) * 100)}% of revenue.`
    : 'There are no sales in this period and location yet.';
  const blocks: AskBlock[] = [
    { type: 'text', text },
    { type: 'kpis', periodLabel: 'this period', items: [
      { label: 'Revenue', kind: 'money', value: byProduct.total, deltaPct: null },
      { label: 'Orders', kind: 'number', value: orderCount, deltaPct: null },
      { label: 'Distinct customers', kind: 'number', value: customers, deltaPct: null },
      { label: 'Credit share', kind: 'percent', value: 18.4, deltaPct: null },
      ...(top ? [{ label: 'Top product', kind: 'label' as const, value: top.value, text: top.label }] : []),
    ] },
    { type: 'chart', title: 'Revenue by product', kind: 'column', measureLabel: 'Revenue', measureKind: 'money', groupLabel: 'Product', points: byProduct.rows.slice(0, 12).map((r) => ({ label: r.label, value: r.value })) },
    { type: 'table', title: 'Sales by product', columns: [{ label: 'Product', kind: 'text' }, { label: 'Revenue', kind: 'money' }, { label: 'Orders', kind: 'number' }], rows: byProduct.rows.slice(0, 20).map((r) => [r.label, r.value, orders.rows.find((o) => o.key === r.key)?.value ?? 0]), truncated: byProduct.rows.length > 20 },
  ];
  return {
    ...base, ok: true, mode: 'aggregate', dataset: 'sales', datasetLabel: 'Sales', measure: 'revenue', measureLabel: 'Revenue',
    groupBy: 'Product', groupLabel: 'Product', chart: 'column', rows: byProduct.rows, total: byProduct.total, measureKind: 'money',
    narrative: text, blocks,
    report: { dataset: 'sales', measures: ['revenue', 'orders'], groupBy: 'Product', filters: [], chart: 'column' },
    steps: ['Sales: Revenue and Orders by Product, the selected period and location.'],
    followUps: ['Which products grew the most?', 'Revenue by week', 'Who are my top customers?'],
  };
}

export function askInThread(store: AskStore, db: Db, user: AskUser, body: { question?: string; thread_id?: string } & Record<string, unknown>, ctx: ExploreContext, now: string) {
  const question = String(body.question ?? '').trim();
  let thread = body.thread_id ? store.threads.find((t) => t.id === body.thread_id && t.user_id === user.id) : undefined;
  if (!thread) {
    thread = { id: `t${++store.seq}`, user_id: user.id, user_name: user.name, title: question.slice(0, 80), archived: false, last_asked_at: now, turns: [] };
    store.threads.unshift(thread);
  }
  const turn: Turn = { id: `u${++store.seq}`, question, asked_at: now, answer: mockAskAnswer(db, question, user, ctx), scope: { period: body.period as string | undefined, hub_id: body.hub_id as string | undefined } };
  thread.turns.push(turn);
  thread.last_asked_at = now;
  return { ...turn.answer, thread_id: thread.id, turn_id: turn.id };
}

export function listThreads(store: AskStore, user: AskUser, q: URLSearchParams): AskThreadSummary[] | null {
  const all = q.get('all') === 'true';
  if (all && !user.isAdmin) return null;
  const archived = q.get('archived') === 'true';
  return store.threads
    .filter((t) => t.archived === archived && (all || t.user_id === user.id))
    .map((t) => ({ id: t.id, title: t.title, archived: t.archived, turn_count: t.turns.length, last_asked_at: t.last_asked_at, user_name: t.user_name, mine: t.user_id === user.id }));
}

export function getThread(store: AskStore, user: AskUser, id: string): AskThreadDetail | null {
  const t = store.threads.find((x) => x.id === id);
  if (!t || (t.user_id !== user.id && !user.isAdmin)) return null;
  return {
    id: t.id, title: t.title, archived: t.archived, user_name: t.user_name, mine: t.user_id === user.id,
    turns: t.turns.map((u) => ({ id: u.id, question: u.question, asked_at: u.asked_at, stale: false, answer: u.answer, scope: u.scope })),
  };
}

export function updateThread(store: AskStore, user: AskUser, id: string, patch: { archived?: boolean; title?: string }) {
  const t = store.threads.find((x) => x.id === id && x.user_id === user.id);
  if (!t) return null;
  if (typeof patch.archived === 'boolean') t.archived = patch.archived;
  if (typeof patch.title === 'string' && patch.title.trim()) t.title = patch.title.trim().slice(0, 120);
  return { id: t.id, title: t.title, archived: t.archived };
}
