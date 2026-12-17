import { expect, test, type Locator, type Page } from '@playwright/test';
import { KITCHEN, USERS, lists, optionsOf, signIn } from './helpers';

/**
 * Phase 2 of the Kitchen inventory plan, through the screens: the Kitchen keeps real stock.
 * Units come from one admin list, Kitchen-only goods stay at Kitchens, the Kitchen asks the
 * Outlets for shared goods through requests, and recipes cost from the Kitchen's stock once the
 * ingredient migration has run (the e2e server runs it on its seed: Rice, Vegetable oil and
 * Whole chicken, with the recipe Jollof rice at ₦700 a portion).
 * The journeys share one seeded database and run in order.
 */
test.describe.configure({ mode: 'serial' });

const CURRY = 'Curry powder';

// Stock reads reload a dev-server page, so give them room.
test.setTimeout(240_000);

/** Picks an option from a FilterSelect by its trigger id. */
async function choose(page: Page, id: string, option: string | RegExp) {
  await page.locator(`#${id}`).click();
  await page.getByRole('option', { name: option }).first().click();
}

/** The stock row of an item (visible copy only: phones get a card list instead). */
const stockRow = (page: Page, name: string): Locator =>
  page.getByRole('main').getByRole('row').filter({ hasText: name }).filter({ visible: true }).first();

/** Reads the on-hand quantity an item's row shows, as a number. */
async function onHand(page: Page, name: string): Promise<number> {
  await page.goto(`/inventory?q=${encodeURIComponent(name)}`);
  const row = stockRow(page, name);
  await expect(row).toBeVisible({ timeout: 30_000 });
  const text = (await row.innerText()).replace(/,/g, '');
  const m = text.match(/(-?\d+(?:\.\d+)?)\s*(?:Kg|pack|Units|Liters|pc)\b/);
  if (!m) throw new Error(`No stock figure in row: ${text}`);
  return Number(m[1]);
}

async function confirm(page: Page, label: string) {
  await page.getByRole('button', { name: label, exact: true }).click();
}

test.describe('Kitchen stock', () => {
  test('an admin adds a unit to the shared list', async ({ page }) => {
    await signIn(page, USERS.admin, '/settings?tab=units');
    await expect(page.getByRole('row').filter({ hasText: 'Kg' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Add unit' }).click();
    await page.locator('#unit-name').fill('cup');
    await choose(page, 'unit-kind', 'Volume');
    await page.locator('#unit-factor').fill('0.25');
    await page.getByRole('dialog').getByRole('button', { name: 'Add unit' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'cup' }).filter({ hasText: '0.25 Liters' })).toBeVisible();
  });

  test('the kitchen manager adds a Kitchen-only item with opening stock, records a purchase and writes off waste', async ({ page }) => {
    await signIn(page, USERS.cook, '/inventory');
    await page.getByRole('button', { name: 'More inventory actions' }).click();
    await page.getByRole('menuitem', { name: 'Add Kitchen item' }).click();
    await page.locator('#kitem-name').fill(CURRY);
    await choose(page, 'kitem-category', 'Spices & seasoning');
    await choose(page, 'kitem-unit', /^pack$/);
    await page.locator('#kitem-size').fill('0.5');
    await choose(page, 'kitem-size-unit', /^Kg$/);
    await page.locator('#kitem-opening').fill('10');
    await page.locator('#kitem-cost').fill('1200');
    await page.getByRole('button', { name: 'Review item' }).click();
    await confirm(page, 'Add item');
    await expect(page.getByText(/Curry powder added \(KT-001\//)).toBeVisible();
    expect(await onHand(page, CURRY)).toBe(10);

    // A purchase: no selling price, the item is never sold.
    await stockRow(page, CURRY).getByRole('button', { name: 'Purchase' }).click();
    await expect(page.locator('#purchase-price')).toHaveCount(0);
    await page.locator('#purchase-qty').fill('5');
    await page.locator('#purchase-cost').fill('1300');
    await page.getByRole('button', { name: 'Review purchase' }).click();
    await confirm(page, 'Confirm purchase');
    await expect.poll(() => onHand(page, CURRY), { timeout: 90_000 }).toBe(15);

    // Waste: two packs spoiled.
    await stockRow(page, CURRY).getByRole('button', { name: `More actions for ${CURRY}` }).click();
    await page.getByRole('menuitem', { name: 'Adjust stock' }).click();
    await page.locator('#adjust-qty').fill('2');
    await choose(page, 'adjust-reason', 'Spoiled or expired');
    await page.getByRole('button', { name: 'Review adjustment' }).click();
    await confirm(page, 'Apply adjustment');
    await expect.poll(() => onHand(page, CURRY), { timeout: 90_000 }).toBe(13);
  });

  test('the Kitchen asks Ikeja for chicken; Ikeja approves and fulfils; it lands on the Kitchen’s own item', async ({ page }) => {
    await signIn(page, USERS.cook, '/inventory');
    const kitchenBefore = await onHand(page, 'Whole chicken');

    await page.goto('/inventory?tab=requests');
    await page.getByRole('button', { name: 'New request' }).click();
    await choose(page, 'req-fulfilling', /^Ikeja/);
    await choose(page, 'req-product', /^Whole chicken/);
    await page.locator('#req-qty').fill('4');
    await page.getByRole('dialog').getByRole('button', { name: 'Submit request' }).click();
    // The list opens on what needs my action; the Kitchen's own request waits on Ikeja.
    await page.getByRole('button', { name: 'Show all requests' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Whole chicken' }).first()).toBeVisible();

    await signIn(page, USERS.ikejaManager, '/inventory');
    const ikejaBefore = await onHand(page, 'Whole chicken');
    await page.goto('/inventory?tab=requests');
    const request = page.getByRole('row').filter({ hasText: 'Whole chicken' }).filter({ visible: true }).first();
    await request.getByRole('button', { name: 'Approve' }).click();
    await expect(request.getByRole('button', { name: /Fulfil/ })).toBeVisible();
    await request.getByRole('button', { name: /Fulfil/ }).click();
    await expect(page.getByText('Fulfilled, stock transferred.')).toBeVisible();
    await expect.poll(() => onHand(page, 'Whole chicken'), { timeout: 90_000 }).toBe(ikejaBefore - 4);

    await signIn(page, USERS.cook, '/inventory?q=Whole%20chicken');
    await expect.poll(() => onHand(page, 'Whole chicken'), { timeout: 90_000 }).toBe(kitchenBefore + 4);
    // One Whole chicken at the Kitchen: the transfer found the existing item.
    await expect(page.getByRole('main').getByRole('row').filter({ hasText: 'Whole chicken' }).filter({ visible: true })).toHaveCount(1);
  });

  test('the Kitchen returns chicken to Ikeja by transfer, and a Kitchen-only item can’t be sent to an Outlet', async ({ page }) => {
    await signIn(page, USERS.cook, '/inventory');
    const before = await onHand(page, 'Whole chicken');

    await page.goto(`/inventory?q=${encodeURIComponent(CURRY)}`);
    await stockRow(page, CURRY).getByRole('button', { name: 'Transfer' }).click();
    const curryTargets = await optionsOf(page, page.locator('#transfer-to'));
    expect(lists(curryTargets, 'Ikeja')).toBe(false);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).first().click();

    await page.goto('/inventory?q=Whole%20chicken');
    await stockRow(page, 'Whole chicken').getByRole('button', { name: 'Transfer' }).click();
    await page.locator('#transfer-qty').fill('1');
    await choose(page, 'transfer-to', /^Ikeja/);
    await page.getByRole('button', { name: 'Review transfer' }).click();
    await confirm(page, 'Confirm transfer');
    await expect.poll(() => onHand(page, 'Whole chicken'), { timeout: 90_000 }).toBe(before - 1);
  });

  test('an Outlet never sees Kitchen-only items: stock, sales or requests', async ({ page }) => {
    await signIn(page, USERS.ikejaManager, `/inventory?q=${encodeURIComponent(CURRY)}`);
    await expect(page.getByRole('main').getByText('No products match')).toBeVisible();
    await expect(page.getByRole('main').getByRole('row').filter({ hasText: CURRY })).toHaveCount(0);

    await page.goto('/sales');
    await page.getByRole('button', { name: 'Record sale' }).first().click();
    await page.locator('#sale-product').click();
    await page.locator('#sale-product').fill('Curry');
    await expect(page.getByRole('option', { name: new RegExp(CURRY) })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.goto('/inventory?tab=requests');
    await page.getByRole('button', { name: 'New request' }).click();
    const fulfilling = await optionsOf(page, page.locator('#req-fulfilling'));
    expect(lists(fulfilling, KITCHEN)).toBe(false);
  });

  test('after the ingredient migration, recipes cost from the Kitchen’s stock and the old price list is read-only', async ({ page }) => {
    await signIn(page, USERS.admin, '/kitchen?tab=recipes');
    const jollof = page.getByRole('main').getByRole('row').filter({ hasText: 'Jollof rice' }).filter({ visible: true }).first();
    await expect(jollof).toContainText('₦700');

    await jollof.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('heading', { name: 'Edit Jollof rice' })).toBeVisible();
    // Lines are Kitchen stock items, picked by name, in units that convert to how each is stocked.
    const firstItem = await optionsOf(page, sheet.locator('#r-ing-0'));
    expect(firstItem.some((o) => o.startsWith('Rice'))).toBe(true);
    expect(firstItem.some((o) => o.startsWith(CURRY))).toBe(true);
    await expect(sheet.getByText('Batch cost ₦7,000').first()).toBeVisible();
    await sheet.getByRole('button', { name: 'Close', exact: true }).first().click();

    await page.goto('/kitchen?tab=ingredients');
    await expect(page.getByText('This price list is read-only.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add ingredient' })).toHaveCount(0);
  });
});
