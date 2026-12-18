import { expect, type Locator, type Page } from '@playwright/test';

/** Test accounts seeded by the backend's e2e server (src/e2e/e2e-server.ts); local test values only. */
export const PASSWORD = 'Kitchen-e2e-1';
export const USERS = {
  admin: 'admin@e2e.test',
  ikejaManager: 'ikeja.manager@e2e.test',
  /** Like Mercy: the production role kitchen_and_credit_m_anager, the Kitchen as her only location. */
  mercy: 'mercy@e2e.test',
  /** Like Grace: finance, her Outlets plus the Kitchen. */
  grace: 'grace@e2e.test',
  /** Outlet staff at Alade Market with the kitchen-jobs permission. */
  rep: 'rep@e2e.test',
  /** A kitchen manager the history move took from Ikeja to the Kitchen. */
  cook: 'cook@e2e.test',
} as const;

/** The Kitchen the history move created, and the history it moved there from Ikeja. */
export const KITCHEN = 'Kitchen';
export const KITCHEN_CREDITS = { bisola: 'Bisola Events', funmi: 'Funmi Adeyemi' };
export const IKEJA_SHOP_CUSTOMER = 'Ikeja Shop Regular';

const API = process.env.E2E_API_URL ?? `http://localhost:${process.env.E2E_API_PORT ?? 4010}/`;

/** Signs in through the API, which sets the session cookies the app uses, then opens `path`. */
export async function signIn(page: Page, email: string, path = '/') {
  await page.context().clearCookies();
  const res = await page.request.post(`${API}auth/login`, { data: { identifier: email, password: PASSWORD } });
  expect(res.ok(), `sign in as ${email}`).toBeTruthy();
  await page.goto(path);
}

/** The option labels of a select or menu, read by opening it. */
export async function optionsOf(page: Page, trigger: Locator): Promise<string[]> {
  const tag = await trigger.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'select') return (await trigger.locator('option').allTextContents()).map((t) => t.trim());
  await trigger.click();
  const options = page.getByRole('option');
  await expect(options.first()).toBeVisible();
  const labels = (await options.allTextContents()).map((t) => t.trim());
  await page.keyboard.press('Escape');
  return labels;
}

/** True when some label names the location, whatever type tag follows the name. */
export const lists = (labels: string[], name: string) => labels.some((l) => l === name || l.startsWith(`${name} `) || l.startsWith(`${name}(`) || l.startsWith(`${name}·`));

/**
 * Whether a picker offers the location, read again until it settles: the menu can open before the
 * locations have loaded, showing only "All locations".
 */
export async function expectPicker(page: Page, trigger: Locator, name: string, offered: boolean) {
  await expect
    .poll(async () => {
      const labels = await optionsOf(page, trigger);
      return labels.length > 1 ? lists(labels, name) : 'loading';
    }, { timeout: 30_000 })
    .toBe(offered);
}
