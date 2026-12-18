import { expect, test, type Page } from '@playwright/test';
import { KITCHEN_CREDITS, USERS, signIn } from './helpers';

/**
 * Voiding a completed kitchen job that was a mistake: an admin voids it from the job, or a reviewer
 * approves "Void the sale" on its flagged credit. Either way the job, its sale and its credit go.
 */
test.describe.configure({ mode: 'serial' });

const API = process.env.E2E_API_URL ?? `http://localhost:${process.env.E2E_API_PORT ?? 4010}/`;

/** A completed job by customer name, read through the API as the signed-in person. */
async function completedJob(page: Page, customer: string): Promise<{ _id: string; code: string; sale: string }> {
  const res = await page.request.get(`${API}kitchen/jobs?stage=completed&limit=100`);
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const rows = (body.data ?? body) as { _id: string; code: string; sale: string; customer_name: string }[];
  const job = rows.find((j) => j.customer_name === customer);
  expect(job, `completed job for ${customer}`).toBeTruthy();
  return job!;
}

async function jobFromApi(page: Page, id: string) {
  const res = await page.request.get(`${API}kitchen/jobs/${id}`);
  return (await res.json()).data as { stage: string; void_reason: string };
}

async function openMoreActions(page: Page, code: string) {
  const drawer = page.getByRole('dialog').filter({ hasText: code });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: `More actions for ${code}` }).click();
  return drawer;
}

test.describe('voiding a completed kitchen job', () => {
  test('a kitchen manager is not offered Void job, and flags the sale instead', async ({ page }) => {
    await signIn(page, USERS.cook, '/kitchen');
    const job = await completedJob(page, 'Chike Okafor');
    await page.goto(`/kitchen?job=${job._id}`);
    await openMoreActions(page, job.code);
    await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Void job' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('an admin voids a completed job: the job, its sale and the customer total change together', async ({ page }) => {
    await signIn(page, USERS.admin, '/kitchen');
    const job = await completedJob(page, 'Chike Okafor');
    await page.goto(`/kitchen?job=${job._id}`);
    const drawer = await openMoreActions(page, job.code);
    await page.getByRole('menuitem', { name: 'Void job' }).click();

    await expect(drawer.getByText('The customer paid ₦20,000; refund it outside SalesOS')).toBeVisible();
    const submit = drawer.getByRole('button', { name: 'Void job' });
    await expect(submit).toBeDisabled();
    await drawer.locator('#cancel-reason').fill('Logged twice by mistake');
    await submit.click();

    await expect(page.getByText(`${job.code} voided with its sale`)).toBeVisible();
    await expect(drawer.getByText('Voided', { exact: true }).first()).toBeVisible();
    await expect(drawer.getByText('Logged twice by mistake')).toBeVisible();
    await expect(drawer.getByText('Voided with the job')).toBeVisible();

    // The sale now lists as Voided on Sales.
    const voidedSales = await (await page.request.get(`${API}sales?status=Voided&limit=100`)).json();
    const sales = (voidedSales.data?.items ?? []) as { _id: string; status: string }[];
    expect(sales.find((s) => String(s._id) === String(job.sale))?.status).toBe('Voided');
    expect((await jobFromApi(page, job._id)).stage).toBe('voided');
  });

  test('a reviewer approves "Void the sale" on a flagged kitchen credit, and the job is voided with it', async ({ page }) => {
    // Mercy flags Funmi's credit as a sale that should not exist.
    await signIn(page, USERS.mercy, '/credits');
    await page.getByRole('row').filter({ hasText: KITCHEN_CREDITS.funmi }).first().getByText(KITCHEN_CREDITS.funmi, { exact: true }).first().click();
    const sheet = page.getByRole('dialog').filter({ hasText: KITCHEN_CREDITS.funmi }).first();
    await sheet.getByRole('button', { name: 'Flag for review' }).click();
    const form = page.getByRole('dialog').filter({ hasText: 'What is wrong' });
    await form.locator('#flag-reason').click();
    await page.getByRole('option', { name: 'Sale should not exist' }).click();
    await form.locator('#flag-note').fill('This job was never ordered');
    await form.getByRole('button', { name: 'Flag for review' }).click();
    await expect(sheet.getByText('Payments paused while under review')).toBeVisible();

    // An admin approves the advised void.
    await signIn(page, USERS.admin, '/credits');
    await page.getByRole('row').filter({ hasText: KITCHEN_CREDITS.funmi }).first().getByText(KITCHEN_CREDITS.funmi, { exact: true }).first().click();
    const review = page.getByRole('dialog').filter({ hasText: 'Flagged credit' });
    await review.getByRole('button', { name: 'Approve', exact: true }).click();
    await page.getByRole('dialog').filter({ hasText: 'Approve the advised action?' }).getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText(/Voided kitchen job FF-\S+, its sale and Funmi Adeyemi's credit/)).toBeVisible();

    const job = await completedJob(page, KITCHEN_CREDITS.funmi).catch(() => null);
    expect(job, 'Funmi’s job has left Completed').toBeNull();
    const voided = await page.request.get(`${API}kitchen/jobs?stage=voided&limit=100`);
    const rows = ((await voided.json()).data ?? []) as { customer_name: string; void_reason: string }[];
    expect(rows.find((j) => j.customer_name === KITCHEN_CREDITS.funmi)?.void_reason).toBe('This job was never ordered');
  });
});

/**
 * A completed job that cooked from the Kitchen's stock gives that stock back when it is voided. The seeded
 * jobs above are custom bills that used no stock, so this journey cooks its own: an item and a recipe of its
 * own at the Kitchen, a job taken to completed through the API, then voided on screen by an admin.
 */
test.describe('voiding a job that used Kitchen stock', () => {
  test.setTimeout(240_000);
  const RUN = Date.now().toString(36).slice(-4);
  const RICE = `Void rice ${RUN}`;
  const STEW = `Void stew ${RUN}`;
  const CUSTOMER = `Void Party ${RUN}`;

  async function api<T = any>(page: Page, method: 'get' | 'post', path: string, data?: object): Promise<T> {
    const res = method === 'get' ? await page.request.get(`${API}${path}`) : await page.request.post(`${API}${path}`, { data });
    expect(res.ok(), `${method.toUpperCase()} ${path}: ${await res.text()}`).toBeTruthy();
    return (await res.json()) as T;
  }

  async function kitchenId(page: Page): Promise<string> {
    const body = await api(page, 'get', 'hub');
    const hubs: { _id: string; code?: string }[] = body.data ?? body;
    const hub = hubs.find((h) => h.code === 'KT-001');
    if (!hub) throw new Error('No Kitchen location in the seed');
    return hub._id;
  }

  async function stockOf(page: Page, hubId: string, name: string): Promise<number> {
    const body = await api(page, 'get', `kitchen/stock-items?kitchen_id=${hubId}`);
    const item = (body.data as { name: string; current_stock: number }[]).find((i) => i.name === name);
    if (!item) throw new Error(`${name} is not stocked at the Kitchen`);
    return item.current_stock;
  }

  test('an admin voids it, and the Kitchen’s stock rises back by what cooking used', async ({ page }) => {
    // 12 Kg of rice at the Kitchen; the stew takes 1 Kg a portion.
    await signIn(page, USERS.cook, '/kitchen');
    const hub = await kitchenId(page);
    await api(page, 'post', 'inventory', {
      name: RICE, category: 'Grains', unit_of_measure: 'Kg', hub_id: hub, kitchen_only: true,
      current_stock: 12, avg_unit_cost: 1000, base_selling_price: 0, min_stock_level: 0,
    });
    await signIn(page, USERS.admin, '/kitchen');
    const recipe = await api(page, 'post', 'kitchen/recipes', {
      name: STEW, category: 'Mains', yield_qty: 1, yield_unit: 'portions',
      lines: [{ item_name: RICE, item_category: 'Grains', unit: 'Kg', qty: 1 }],
    });

    // A 5-pack job, cooked (5 Kg of rice used), paid in full and completed.
    await signIn(page, USERS.cook, '/kitchen');
    const { data: created } = await api(page, 'post', 'kitchen/jobs', {
      mode: 'packs', count: 5, customer_name: CUSTOMER, channel: 'WhatsApp', fulfilment: 'pickup',
      menu: [{ recipe: recipe.data._id, per_unit: 1 }], include_running_costs: false,
      pricing_method: 'test_price', test_price: 6000, confirm: true,
    });
    const id = created._id as string;
    for (let i = 0; i < 3; i++) await api(page, 'post', `kitchen/jobs/${id}/advance`, {}); // accepted, cooking, ready
    expect(await stockOf(page, hub, RICE)).toBe(7);
    const { data: ready } = await api(page, 'get', `kitchen/jobs/${id}`);
    await api(page, 'post', `kitchen/jobs/${id}/payments`, { amount: ready.total, method: 'Transfer' });
    const { data: done } = await api(page, 'post', `kitchen/jobs/${id}/advance`, {});
    expect(done.stage).toBe('completed');

    // The admin voids it from the job.
    await signIn(page, USERS.admin, `/kitchen?job=${id}`);
    const drawer = await openMoreActions(page, done.code);
    await page.getByRole('menuitem', { name: 'Void job' }).click();
    await drawer.locator('#cancel-reason').fill('Cooked for the wrong client');
    await drawer.getByRole('button', { name: 'Void job' }).click();
    await expect(page.getByText(`${done.code} voided with its sale`)).toBeVisible();

    // The 5 Kg go back to the Kitchen, as a return that names the void.
    expect(await stockOf(page, hub, RICE)).toBe(12);
    await drawer.getByRole('tab', { name: /Timeline/ }).click();
    await expect(drawer.getByText(`Returned to the Kitchen: 5 Kg ${RICE}`).first()).toBeVisible();
  });
});
