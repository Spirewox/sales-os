import { expect, test, type Page } from '@playwright/test';
import { IKEJA_SHOP_CUSTOMER, KITCHEN, KITCHEN_CREDITS, USERS, expectPicker, lists, optionsOf, signIn } from './helpers';

/**
 * Phase 1 of the Kitchen inventory plan, through the screens: the Kitchen is a location of its own,
 * Ikeja's kitchen history has moved to it, and the people who run it work from there.
 * The journeys share one seeded database and run in order.
 */
test.describe.configure({ mode: 'serial' });

/** The page's own location picker, not the app-wide one in the sidebar. */
const pagePicker = (page: Page) => page.getByRole('main').getByRole('combobox', { name: 'Location' }).first();
/** A job's card on the Kitchen board (visible only: the board keeps a hidden copy for the display mode). */
const boardCard = (page: Page, customer: string) =>
  page.getByRole('main').locator('article').filter({ hasText: customer }).filter({ visible: true }).first();
/** A customer's row on Credits (a flagged credit is also listed under Flagged for review, first). */
const creditRow = (page: Page, customer: string) => page.getByRole('row').filter({ hasText: customer }).first();
/** Signs in and opens a customer's credit sheet from Credits. */
async function openCustomerCredit(page: Page, email: string, customer: string) {
  await signIn(page, email, '/credits');
  await creditRow(page, customer).getByText(customer, { exact: true }).first().click();
  const sheet = page.getByRole('dialog').filter({ hasText: customer }).first();
  await expect(sheet).toBeVisible();
  return sheet;
}

test.describe('the Kitchen as a location', () => {
  test('an admin adds a Kitchen: it gets a KT code, and has no parent Hub, till or POS settings', async ({ page }) => {
    await signIn(page, USERS.admin, '/settings?tab=locations');
    await page.getByRole('button', { name: 'Add location' }).click();
    await page.locator('#hub-name').fill('Lekki Kitchen');
    await page.locator('#hub-type').click();
    await page.getByRole('option', { name: 'Kitchen' }).click();
    await expect(page.locator('#hub-parent')).toHaveCount(0);
    await expect(page.locator('#hub-ownership')).toHaveCount(0);
    await page.getByRole('button', { name: 'Add location', exact: true }).last().click();

    await page.getByRole('row').filter({ hasText: 'Lekki Kitchen' }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByText('KT-002')).toBeVisible();
    await expect(drawer.getByText(/Till/)).toBeVisible();
    await expect(drawer.getByText(/POS settings|POS payment/i)).toHaveCount(0);
  });

  test('stock and finance pickers list Kitchens', async ({ page }) => {
    await signIn(page, USERS.admin, '/credits');
    await expectPicker(page, pagePicker(page), KITCHEN, true);
    await page.goto('/sales');
    await expectPicker(page, pagePicker(page), KITCHEN, true);
    await page.goto('/inventory');
    await expectPicker(page, pagePicker(page), KITCHEN, true);
  });

  test('Outlet-only pickers leave Kitchens out: POS, RSP parent Hub, manual sale location, request fulfilment', async ({ page }) => {
    await signIn(page, USERS.admin, '/pos');
    await expectPicker(page, pagePicker(page), 'Ikeja', true);
    await expectPicker(page, pagePicker(page), KITCHEN, false);

    await page.goto('/settings?tab=locations');
    await page.getByRole('button', { name: 'Add location' }).click();
    await page.locator('#hub-type').click();
    await page.getByRole('option', { name: 'RSP' }).click();
    const parents = await optionsOf(page, page.locator('#hub-parent'));
    expect(lists(parents, 'Ikeja')).toBe(true);
    expect(lists(parents, KITCHEN)).toBe(false);
    await page.keyboard.press('Escape');

    await page.goto('/sales');
    await page.getByRole('button', { name: 'Record sale' }).first().click();
    const saleHubs = await optionsOf(page, page.locator('#sale-hub'));
    expect(lists(saleHubs, 'Ikeja')).toBe(true);
    expect(lists(saleHubs, KITCHEN)).toBe(false);

    // A Kitchen can ask for stock, but is not offered as the place that fulfils a request.
    await page.goto('/inventory?tab=requests');
    await page.getByRole('button', { name: 'New request' }).click();
    await expectPicker(page, page.locator('#req-requesting'), KITCHEN, true);
    await expectPicker(page, page.locator('#req-fulfilling'), 'Ikeja', true);
    await expectPicker(page, page.locator('#req-fulfilling'), KITCHEN, false);
  });
});

test.describe('Kitchen jobs', () => {
  test('Outlet staff take an order for the Kitchen, and the job records where and by whom', async ({ page }) => {
    await signIn(page, USERS.rep, '/kitchen');
    await page.getByRole('button', { name: 'Quick order' }).click();
    await page.locator('#cust-name').fill('Ola Wedding');
    await page.locator('#cust-phone').fill('08039990001');
    // Two Kitchens now (the admin added Lekki Kitchen above), so the order names its Kitchen.
    await page.locator('#kitchen').selectOption({ label: 'Kitchen (KT-001)' });
    await page.locator('#desc-0').fill('Small chops trays');
    await page.locator('#qty-0').fill('4');
    await page.locator('#up-0').fill('15000');
    await page.getByRole('button', { name: 'Confirm order' }).click();

    const panel = page.getByRole('dialog').filter({ hasText: 'Ola Wedding' });
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Remi Rep, at Alade Market')).toBeVisible();
  });

  test('the Kitchen manager sees the order on the board and accepts it', async ({ page }) => {
    await signIn(page, USERS.cook, '/kitchen');
    const card = boardCard(page, 'Ola Wedding');
    await expect(card).toContainText('Remi Rep');
    await card.getByRole('button', { name: /Accept job/ }).click();
    await expect(boardCard(page, 'Ola Wedding').getByRole('button', { name: /Start cooking/ })).toBeVisible();
  });
});

test.describe('Mercy at the Kitchen, after the history move', () => {
  test('sees the moved kitchen credits and not Ikeja shop credit', async ({ page }) => {
    await signIn(page, USERS.mercy, '/credits');
    await expect(creditRow(page, KITCHEN_CREDITS.bisola)).toBeVisible();
    await expect(creditRow(page, KITCHEN_CREDITS.funmi)).toBeVisible();
    await expect(page.getByText(IKEJA_SHOP_CUSTOMER)).toHaveCount(0);
  });

  test('records a repayment on a moved credit', async ({ page }) => {
    await signIn(page, USERS.mercy, '/credits');
    await creditRow(page, KITCHEN_CREDITS.funmi).getByText('Record payment').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByPlaceholder('0').fill('5000');
    await dialog.getByRole('button', { name: 'Transfer' }).click();
    await dialog.getByRole('button', { name: 'Apply repayment' }).click();
    await expect(creditRow(page, KITCHEN_CREDITS.funmi)).toContainText('₦15,000');
  });

  test("extends a moved credit's due date", async ({ page }) => {
    const sheet = await openCustomerCredit(page, USERS.mercy, KITCHEN_CREDITS.bisola);
    await sheet.getByRole('button', { name: 'Extend' }).click();
    const form = page.getByRole('dialog').filter({ hasText: 'Extend due date' });
    await form.locator('button[id$="-date"]').click();
    await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('grid').getByRole('button').filter({ hasText: /^15$/ }).click();
    await form.getByPlaceholder('Why is the due date being extended?').fill('Client asked for more time');
    await form.getByRole('button', { name: 'Save extension' }).click();
    await expect(page.getByText('Due date extended.')).toBeVisible();
  });

  test('flags a moved credit for review', async ({ page }) => {
    const sheet = await openCustomerCredit(page, USERS.mercy, KITCHEN_CREDITS.bisola);
    await sheet.getByRole('button', { name: 'Flag for review' }).click();
    const form = page.getByRole('dialog').filter({ hasText: 'What is wrong' });
    await form.locator('#flag-reason').click();
    await page.getByRole('option', { name: 'Customer disputes it' }).click();
    await form.locator('#flag-note').fill('Client says one tray was missing');
    await form.getByRole('button', { name: 'Flag for review' }).click();
    await expect(sheet.getByText('Payments paused while under review')).toBeVisible();
  });

  test('reviews a flag someone else raised on a moved credit', async ({ page }) => {
    // Grace (finance) flags Funmi's Kitchen credit; Mercy, who may review flagged credits, rejects it.
    const graceSheet = await openCustomerCredit(page, USERS.grace, KITCHEN_CREDITS.funmi);
    await graceSheet.getByRole('button', { name: 'Flag for review' }).click();
    const form = page.getByRole('dialog').filter({ hasText: 'What is wrong' });
    await form.locator('#flag-reason').click();
    await page.getByRole('option', { name: 'Customer disputes it' }).click();
    await form.locator('#flag-note').fill('Amount looks wrong to finance');
    await form.getByRole('button', { name: 'Flag for review' }).click();
    await expect(graceSheet.getByText('Payments paused while under review')).toBeVisible();

    // A flagged credit opens straight on its review.
    await openCustomerCredit(page, USERS.mercy, KITCHEN_CREDITS.funmi);
    const review = page.getByRole('dialog').filter({ hasText: 'Flagged credit' });
    await expect(review.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
    await review.getByRole('button', { name: 'Reject' }).click();
    const reject = page.getByRole('dialog').filter({ hasText: 'Reject the flag' });
    await reject.locator('#review-reject-note').fill('Checked with the client, amount is right');
    await reject.getByRole('button', { name: 'Reject', exact: true }).click();
    await expect(page.getByText('Rejected.')).toBeVisible();
  });

  test('sees the moved kitchen sales, read-only, and not Ikeja shop sales', async ({ page }) => {
    await signIn(page, USERS.mercy, '/sales');
    await expect(page.getByText(KITCHEN_CREDITS.bisola).first()).toBeVisible();
    await expect(page.getByText(IKEJA_SHOP_CUSTOMER)).toHaveCount(0);
    await page.getByText(KITCHEN_CREDITS.bisola).first().click();
    await expect(page.getByText('Kitchen sales are managed from their kitchen job.')).toBeVisible();
  });

  test('is not offered Record sale, with no Outlet to record one at', async ({ page }) => {
    await signIn(page, USERS.mercy, '/');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Record sale' })).toHaveCount(0);
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'Sales', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record sale' })).toHaveCount(0);
  });

  test('runs the moved open job on the Kitchen board', async ({ page }) => {
    await signIn(page, USERS.mercy, '/kitchen');
    await boardCard(page, 'Tayo Party').getByRole('button', { name: /Start cooking/ }).click();
    await expect(boardCard(page, 'Tayo Party').getByRole('button', { name: /Mark ready/ })).toBeVisible();
  });
});

test.describe('after the move, at Ikeja and in finance', () => {
  test("Ikeja's hub manager no longer sees the kitchen sales or credits", async ({ page }) => {
    await signIn(page, USERS.ikejaManager, '/credits');
    await expect(creditRow(page, IKEJA_SHOP_CUSTOMER)).toBeVisible();
    await expect(page.getByText(KITCHEN_CREDITS.bisola)).toHaveCount(0);
    await expect(page.getByText(KITCHEN_CREDITS.funmi)).toHaveCount(0);
    await page.goto('/sales');
    await expect(page.getByText(IKEJA_SHOP_CUSTOMER).first()).toBeVisible();
    await expect(page.getByText(KITCHEN_CREDITS.bisola)).toHaveCount(0);
  });

  test("Grace, with the Kitchen added to her locations, sees the Kitchen's credits", async ({ page }) => {
    await signIn(page, USERS.grace, '/credits');
    await expect(creditRow(page, KITCHEN_CREDITS.bisola)).toBeVisible();
    await expect(creditRow(page, IKEJA_SHOP_CUSTOMER)).toBeVisible();
    await expectPicker(page, pagePicker(page), KITCHEN, true);
  });
});
