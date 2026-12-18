import { expect, test, type Page } from '@playwright/test';
import { KITCHEN, USERS, signIn } from './helpers';

/**
 * Phase 4 of the Kitchen inventory plan, through the screens: when a movement takes a Kitchen item from at or
 * above its minimum stock level to below it, that Kitchen's kitchen managers get one "Low stock" alert in the bell.
 * Who gets it is set in Kitchen settings, like the other kitchen alerts.
 *
 * The e2e API turns CRM events into notifications in-process (no Redis). These journeys make their own items,
 * named per run, through the API as the kitchen manager. They run in order.
 */
test.describe.configure({ mode: 'serial' });
test.setTimeout(180_000);

const API = process.env.E2E_API_URL ?? `http://localhost:${process.env.E2E_API_PORT ?? 4010}/`;
const RUN = Date.now().toString(36).slice(-4);
const BEANS = `Phase four beans ${RUN}`;
const GARRI = `Phase four garri ${RUN}`;

async function api<T = any>(page: Page, method: 'get' | 'post', path: string, data?: object): Promise<T> {
  const res = method === 'get' ? await page.request.get(`${API}${path}`) : await page.request.post(`${API}${path}`, { data });
  expect(res.ok(), `${method.toUpperCase()} ${path}: ${await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

async function kitchenId(page: Page): Promise<string> {
  const body = await api(page, 'get', 'hub');
  const hubs: { _id: string; hub_name?: string; code?: string }[] = body.data ?? body;
  const hub = hubs.find((h) => h.code === 'KT-001') ?? hubs.find((h) => h.hub_name === KITCHEN);
  if (!hub) throw new Error('No Kitchen location in the seed');
  return hub._id;
}

/** A Kitchen-only item with opening stock and a minimum level, as the kitchen manager adds it. */
async function kitchenItem(page: Page, hub: string, name: string, stock: number, minimum: number): Promise<string> {
  const { data } = await api(page, 'post', 'inventory', {
    name, category: 'Grains', unit_of_measure: 'Kg', hub_id: hub, kitchen_only: true,
    current_stock: stock, avg_unit_cost: 1000, base_selling_price: 0, min_stock_level: minimum,
  });
  return data._id ?? data.id;
}

const adjust = (page: Page, id: string, quantity: number) =>
  api(page, 'post', 'inventory/stock-logs', { item_id: id, type: 'ADJUSTMENT', quantity, notes: 'Spoilt' });

/** The signed-in person's low-stock alerts about one item. */
async function lowStockAlerts(page: Page, id: string): Promise<{ title: string; body: string }[]> {
  const body = await api(page, 'get', 'notifications');
  return (body.data as { type: string; source?: { id?: string }; title: string; body: string }[]).filter((n) => n.type === 'low_stock' && n.source?.id === id);
}

const alertsCard = (page: Page) => page.locator('section').filter({ hasText: 'Who gets each alert' });

const ids = { hub: '', beans: '' };

test.describe('Kitchen low-stock alerts', () => {
  test('a kitchen manager is told once when an item drops below its minimum, and the alert opens the item', async ({ page }) => {
    await signIn(page, USERS.cook, '/kitchen');
    ids.hub = await kitchenId(page);
    ids.beans = await kitchenItem(page, ids.hub, BEANS, 8, 5);

    await adjust(page, ids.beans, -2); // 6 Kg: still at or above the minimum
    await adjust(page, ids.beans, -2); // 4 Kg: below it
    await expect.poll(async () => (await lowStockAlerts(page, ids.beans)).length, { timeout: 20_000 }).toBe(1);
    await adjust(page, ids.beans, -1); // still below: no second alert
    await page.waitForTimeout(2_000);
    expect(await lowStockAlerts(page, ids.beans)).toEqual([
      expect.objectContaining({ title: `Low stock: ${BEANS}`, body: `4 Kg left at ${KITCHEN}, below the minimum of 5 Kg.` }),
    ]);

    // In the bell, the alert names the item and opens it in Inventory.
    await page.reload();
    await page.getByRole('button', { name: /^Notifications/ }).filter({ visible: true }).first().click();
    const bell = page.getByRole('dialog', { name: 'Notifications' });
    const alert = bell.getByRole('link').filter({ hasText: BEANS });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Low stock');
    await expect(alert).toContainText('4 Kg left');
    await alert.click();
    // The dev server may compile Inventory on first visit.
    await expect(page).toHaveURL(new RegExp(`/inventory\\?product=${ids.beans}`), { timeout: 90_000 });
    await expect(page.getByRole('dialog').filter({ hasText: BEANS })).toBeVisible();
  });

  test('an admin sets who gets the low-stock alert in Kitchen settings', async ({ page }) => {
    await signIn(page, USERS.admin, '/kitchen?tab=settings');
    const rule = page.getByRole('listitem').filter({ hasText: 'When a Kitchen item drops below its minimum stock level' });
    await expect(rule).toContainText('Low stock');
    await expect(rule).toContainText('Kitchen managers at the Kitchen');

    // Turn it off for every Kitchen: the next drop alerts nobody.
    await rule.getByRole('checkbox', { name: 'On', exact: true }).uncheck();
    await alertsCard(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Alert recipients saved')).toBeVisible();

    await signIn(page, USERS.cook, '/kitchen');
    const garri = await kitchenItem(page, ids.hub, GARRI, 6, 5);
    await adjust(page, garri, -3);
    await page.waitForTimeout(3_000);
    expect(await lowStockAlerts(page, garri)).toEqual([]);

    // Back on, as the seed had it, for the journeys and screens that follow.
    await signIn(page, USERS.admin, '/kitchen?tab=settings');
    const again = page.getByRole('listitem').filter({ hasText: 'When a Kitchen item drops below its minimum stock level' });
    await expect(again.getByRole('checkbox', { name: 'On', exact: true })).not.toBeChecked();
    await again.getByRole('checkbox', { name: 'On', exact: true }).check();
    await alertsCard(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Alert recipients saved')).toBeVisible();
  });
});
