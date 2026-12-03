import type { AskBlock, AskResult } from '@/lib/ask';

/**
 * Bola in the dev mock: a short help table (pages and how-tos) within the persona's permissions,
 * a greeting, and otherwise nothing, so the caller falls back to the mock Ask answer. A small copy
 * of the server's table in src/insights/agent/destinations.ts, enough to try the assistant.
 */
type Help = { words: RegExp; permission: string; block: AskBlock };

const HELP: Help[] = [
  { words: /overdue/i, permission: 'view_credit', block: { type: 'link', label: 'Open overdue credits', href: '/credits?filter=overdue' } },
  {
    words: /record (a )?sale|new sale/i, permission: 'create_sales',
    block: { type: 'steps', title: 'Record a sale', steps: ['Open Sales.', 'Press Record sale.', 'Pick the customer and add the products.', 'Choose how they paid, then save.'], link: { label: 'Open sales', href: '/sales' } },
  },
  {
    words: /add (a )?customer|new customer/i, permission: 'add_customer',
    block: { type: 'steps', title: 'Add a customer', steps: ['Open Customers.', 'Press Add customer.', 'Fill in their name and WhatsApp number, then save.'], link: { label: 'Open customers', href: '/customers' } },
  },
  { words: /inventory|stock/i, permission: 'view_inventory', block: { type: 'link', label: 'Open inventory', href: '/inventory' } },
  { words: /credits?/i, permission: 'view_credit', block: { type: 'link', label: 'Open credits', href: '/credits' } },
  { words: /customers?/i, permission: 'view_customers', block: { type: 'link', label: 'Open customers', href: '/customers' } },
  { words: /sales/i, permission: 'view_sales', block: { type: 'link', label: 'Open sales', href: '/sales' } },
];

const GREETING = /^(hi|hello|hey|good (morning|afternoon|evening))\b|what is this page|who are you/i;

function reply(blocks: AskBlock[]): AskResult {
  const text = blocks.find((b): b is Extract<AskBlock, { type: 'text' }> => b.type === 'text')?.text ?? '';
  return {
    ok: true, mode: 'aggregate', dataset: '', datasetLabel: '', measure: '', measureLabel: '', groupBy: '', groupLabel: '',
    filters: [], filterChips: [], chart: 'table', rows: [], total: 0, measureKind: 'number', narrative: text, understoodAs: '',
    blocks, steps: [], followUps: [], engine: 'rules',
  };
}

/** Bola's answer without data, or null when the question needs the Ask answer. */
export function mockAssistantHelp(question: string, permissions: string[]): AskResult | null {
  const q = question.trim();
  if (/^(take me|go|open|show me)\b|how (do|can) i|where/i.test(q)) {
    const hit = HELP.find((h) => h.words.test(q) && permissions.includes(h.permission));
    if (hit) return reply([{ type: 'text', text: hit.block.type === 'steps' ? `Here's how to ${hit.block.title.toLowerCase()}.` : 'Here you go.' }, hit.block]);
  }
  if (GREETING.test(q)) return reply([{ type: 'text', text: "Hello, I'm Bola. Ask me about your numbers, or tell me where you want to go and I'll take you there." }]);
  if (!permissions.includes('view_analytics')) {
    return reply([{ type: 'text', text: "I can't look at figures for you, but I can take you to a page or show you how to do something. Try \"How do I add a customer?\"" }]);
  }
  return null;
}
