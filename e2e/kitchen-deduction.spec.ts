import { expect, test, type Locator, type Page } from '@playwright/test';
import { KITCHEN, USERS, signIn } from './helpers';

/**
 * Phase 3 of the Kitchen inventory plan, through the screens: starting to cook uses up the Kitchen's
 * stock. The recipes' ingredients and the job's packaging are taken oldest batch first, as Kitchen use
 * movements; a shortfall refuses the move and lists what is missing; the job keeps its quoted cost
 * (average) beside its actual cost (the batches used); cancelling gives nothing back.
 *
 * These journeys use their own items, recipe and jobs, set up through the API as the kitchen manager,
 * so the Phase 1 and Phase 2 journeys see the seed as they expect. They run in order.
 */
test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

const API = process.env.E2E_API_URL ?? `http://localhost:${process.env.E2E_API_PORT ?? 4010}/`;

/** Unique per run, so a rerun against the same e2e database (E2E_REUSE=1) starts clean. */
const RUN = Date.now().toString(36).slice(-4);
const PEPPER = `Phase three pepper ${RUN}`;
const PACK = `Phase three pack ${RUN}`;
const STEW = `Phase three stew ${RUN}`;
/** The first job: 10 packs, 1 Kg pepper a pack (recipe of 2 Kg for 2 portions), one pack each. */
const COOKED = `Deduction Party ${RUN}`;
const SHORT = `Shortfall Party ${RUN}`;

/** A job's card on the board (visible only: the board keeps a hidden copy for the display mode). */
const boardCard = (page: Page, customer: string): Locator =>
  page.getByRole('main').locator('article').filter({ hasText: customer }).filter({ visible: true }).first();

async function api<T = any>(page: Page, method: 'get' | 'post', path: string, data?: object): Promise<T> {
  const res = method === 'get' ? await page.request.get(`${API}${path}`) : await page.request.post(`${API}${path}`, { data });
  expect(res.ok(), `${method.toUpperCase()} ${path}: ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

/** The Kitchen's id, from the locations the signed-in person can see. */
async function kitchenId(page: Page): Promise<string> {
  const body = await api(page, 'get', 'hub');
  const hubs: { _id: string; hub_name?: string; code?: string }[] = body.data ?? body;
  const hub = hubs.find((h) => h.code === 'KT-001') ?? hubs.find((h) => h.hub_name === KITCHEN);
  if (!hub) throw new Error('No Kitchen location in the seed');
  return hub._id;
}

/** On hand at the Kitchen, read from the screen the cook uses (Kitchen stock items). */
async function stockOf(page: Page, hubId: string, name: string): Promise<number> {
  const body = await api(page, 'get', `kitchen/stock-items?kitchen_id=${hubId}`);
  const item = (body.data as { name: string; current_stock: number }[]).find((i) => i.name === name);
  if (!item) throw new Error(`${name} is not stocked at the Kitchen`);
  return item.current_stock;
}

/** Creates an accepted packs job for the stew, through the API as the signed-in manager. */
async function acceptedJob(page: Page, customer: string, packs: number, packaging: { item: string; qty: number; per: 'unit' | 'job' }[]) {
  const { data: job } = await api(page, 'post', 'kitchen/jobs', {
    mode: 'packs', count: packs, customer_name: customer, channel: 'WhatsApp', fulfilment: 'pickup',
    menu: [{ recipe: ids.recipe, per_unit: 1 }], packaging, include_running_costs: false,
    pricing_method: 'test_price', test_price: 6000, confirm: true,
  });
  await api(page, 'post', `kitchen/jobs/${job._id}/advance`, {});
  return job._id as string;
}

const ids = { hub: '', pepper: '', pack: '', recipe: '', cooked: '' };

test.describe('Kitchen stock used when cooking starts', () => {
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await signIn(page, USERS.cook, '/kitchen');
    ids.hub = await kitchenId(page);

    // Pepper: 6 Kg at ₦1,000, then 20 Kg at ₦2,000. Average ₦1,692.31; the first 10 Kg used cost ₦14,000.
    const pepper = await api(page, 'post', 'inventory', {
      name: PEPPER, category: 'Spices & seasoning', unit_of_measure: 'Kg', hub_id: ids.hub, kitchen_only: true,
      current_stock: 6, avg_unit_cost: 1000, base_selling_price: 0, min_stock_level: 0,
    });
    ids.pepper = pepper.data._id ?? pepper.data.id;
    await api(page, 'post', 'inventory/stock-logs', { item_id: ids.pepper, type: 'PURCHASE', quantity: 20, unit_cost: 2000 });
    const pack = await api(page, 'post', 'inventory', {
      name: PACK, category: 'Packaging', unit_of_measure: 'Units', hub_id: ids.hub, kitchen_only: true,
      current_stock: 50, avg_unit_cost: 100, base_selling_price: 0, min_stock_level: 0,
    });
    ids.pack = pack.data._id ?? pack.data.id;
    // Recipes are an admin's (manage_kitchen_pricing); the kitchen manager runs the jobs.
    await signIn(page, USERS.admin, '/kitchen');
    const recipe = await api(page, 'post', 'kitchen/recipes', {
      name: STEW, category: 'Mains', yield_qty: 2, yield_unit: 'portions',
      lines: [{ item_name: PEPPER, item_category: 'Spices & seasoning', unit: 'Kg', qty: 2 }],
    });
    ids.recipe = recipe.data._id;
    await signIn(page, USERS.cook, '/kitchen');
    ids.cooked = await acceptedJob(page, COOKED, 10, [{ item: ids.pack, qty: 1, per: 'unit' }]);
    await acceptedJob(page, SHORT, 100, [{ item: ids.pack, qty: 1, per: 'unit' }]);
    await page.close();
  });

  test('a shortfall blocks the move and lists what is missing', async ({ page }) => {
    await signIn(page, USERS.cook, '/kitchen');
    await boardCard(page, SHORT).getByRole('button', { name: /Start cooking/ }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Not enough stock to start cooking' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('row').filter({ hasText: PEPPER })).toContainText('100 Kg');
    await expect(dialog.getByRole('row').filter({ hasText: PEPPER })).toContainText('26 Kg');
    await expect(dialog.getByRole('row').filter({ hasText: PACK })).toContainText('100 Units');
    await expect(dialog.getByRole('row').filter({ hasText: PACK })).toContainText('50 Units');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    // The job stays accepted and nothing left the shelf.
    await expect(boardCard(page, SHORT).getByRole('button', { name: /Start cooking/ })).toBeVisible();
    expect(await stockOf(page, ids.hub, PEPPER)).toBe(26);
    expect(await stockOf(page, ids.hub, PACK)).toBe(50);
  });

  test('starting to cook takes the recipe and packaging from stock, as Kitchen use movements', async ({ page }) => {
    await signIn(page, USERS.cook, '/kitchen');
    await boardCard(page, COOKED).getByRole('button', { name: /Start cooking/ }).click();
    await expect(boardCard(page, COOKED).getByRole('button', { name: /Mark ready/ })).toBeVisible();
    expect(await stockOf(page, ids.hub, PEPPER)).toBe(16);
    expect(await stockOf(page, ids.hub, PACK)).toBe(40);

    await page.goto(`/inventory?tab=movements&type=KITCHEN_USE&mq=${encodeURIComponent(RUN)}`);
    const main = page.getByRole('main');
    // Oldest batch first: 6 Kg from the opening stock, then 4 Kg from the purchase.
    await expect(main.getByText('Kitchen use').filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
    const rows = main.getByRole('row').filter({ hasText: 'Kitchen use' }).filter({ visible: true });
    await expect(rows.filter({ hasText: PEPPER })).toHaveCount(2);
    await expect(rows.filter({ hasText: PACK })).toHaveCount(1);
  });

  test('packaging lines are deducted, and a new packs job starts with one pack each', async ({ page }) => {
    // The job's packaging is listed on it, as taken from stock.
    await signIn(page, USERS.cook, `/kitchen?job=${ids.cooked}`);
    const panel = page.getByRole('dialog').filter({ hasText: COOKED });
    await expect(panel.getByRole('heading', { name: 'Packaging' })).toBeVisible();
    await expect(panel.getByText(PACK)).toBeVisible();
    await expect(panel.getByText('Taken from stock.')).toBeVisible();

    // A new packs job defaults one packaging line per pack, from the Kitchen's packaging.
    await page.goto('/kitchen');
    await page.getByRole('button', { name: 'New job' }).first().click();
    const form = page.getByRole('dialog').filter({ hasText: 'New job' });
    // The Kitchen's first packaging item: a pack from this spec (a reused database may hold an earlier run's).
    await expect(form.locator('#pk-0')).toContainText(/Phase three pack .* on hand/, { timeout: 30_000 });
    await expect(form.locator('#pkq-0')).toHaveValue('1');
    await expect(form.locator('#pkp-0')).toContainText('per pack');
  });

  test('a manager sees the quoted and the actual cost', async ({ page }) => {
    await signIn(page, USERS.cook, `/kitchen?job=${ids.cooked}`);
    const panel = page.getByRole('dialog').filter({ hasText: COOKED });
    await panel.getByRole('tab', { name: /Costing/ }).click();
    const section = panel.getByRole('region', { name: 'Quoted and actual cost' });
    await expect(section).toBeVisible();
    // Food: quoted at the average cost with the cooking buffer; actual from the batches used,
    // oldest first: 6 Kg at ₦1,000 and 4 Kg at ₦2,000.
    const food = section.getByRole('row', { name: /^Food/ });
    await expect(food).toContainText('14,000');
    await expect(section.getByRole('row', { name: /^Packaging/ })).toContainText('1,000');
    await expect(section.getByText(`${PEPPER}, 10 Kg`)).toBeVisible();
  });

  test('a job cancelled after cooking keeps its stock as it was', async ({ page }) => {
    await signIn(page, USERS.cook, `/kitchen?job=${ids.cooked}`);
    const panel = page.getByRole('dialog').filter({ hasText: COOKED });
    await panel.getByRole('button', { name: /More actions|Job actions/ }).first().click();
    await page.getByRole('menuitem', { name: 'Cancel job' }).click();
    await page.locator('#cancel-reason').fill('Customer called it off');
    await panel.getByRole('button', { name: 'Cancel job', exact: true }).click();
    await expect(panel.getByText('Cancelled').first()).toBeVisible();
    expect(await stockOf(page, ids.hub, PEPPER)).toBe(16);
    expect(await stockOf(page, ids.hub, PACK)).toBe(40);
  });
});
