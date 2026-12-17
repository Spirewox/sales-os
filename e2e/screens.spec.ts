import { expect, test, type Page } from '@playwright/test';
import { USERS, signIn } from './helpers';

/**
 * The screens Phase 1 changed, at phone and desktop widths in both themes: nothing may run off the
 * side of the page. Screenshots land in test-results/screens for a person to look over.
 * Runs after the journeys (file order), so the board has the jobs they created.
 */
test.describe.configure({ mode: 'serial' });

const WIDTHS = [390, 1280] as const;
const THEMES = ['light', 'dark'] as const;

type Screen = { name: string; user: string; path: string; open?: (page: Page) => Promise<void> };
const SCREENS: Screen[] = [
  { name: 'locations', user: USERS.admin, path: '/settings?tab=locations' },
  {
    name: 'kitchen-drawer', user: USERS.admin, path: '/settings?tab=locations',
    open: async (page) => { await page.getByText('KT-001').filter({ visible: true }).first().click(); },
  },
  {
    name: 'add-kitchen', user: USERS.admin, path: '/settings?tab=locations',
    open: async (page) => {
      await page.getByRole('button', { name: 'Add location' }).click();
      await page.locator('#hub-type').click();
      await page.getByRole('option', { name: 'Kitchen' }).click();
    },
  },
  { name: 'kitchen-board', user: USERS.cook, path: '/kitchen' },
  {
    name: 'job-taken-at-outlet', user: USERS.cook, path: '/kitchen',
    open: async (page) => {
      // On a phone the board shows one column at a time; the order was accepted in the journeys.
      const accepted = page.getByRole('tab', { name: /^Accepted/ }).filter({ visible: true });
      if (await accepted.count()) await accepted.first().click();
      await page.getByRole('button', { name: /Ola Wedding/ }).filter({ visible: true }).first().click();
    },
  },
  { name: 'kitchen-settings', user: USERS.admin, path: '/kitchen?tab=settings' },
  {
    name: 'quick-order-at-outlet', user: USERS.rep, path: '/kitchen',
    open: async (page) => { await page.getByRole('button', { name: 'Quick order' }).click(); },
  },
  { name: 'credits-at-kitchen', user: USERS.mercy, path: '/credits' },
  { name: 'pos-overview', user: USERS.admin, path: '/pos' },
];

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    test(`changed screens fit at ${width}px in ${theme}`, async ({ page }) => {
      test.setTimeout(240_000);
      page.setDefaultTimeout(30_000);
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await page.addInitScript((t) => localStorage.setItem('fudfarmer_theme', t), theme);
      await page.emulateMedia({ colorScheme: theme });
      let user = '';
      for (const screen of SCREENS) {
        if (screen.user !== user) {
          await signIn(page, screen.user, screen.path);
          user = screen.user;
        } else {
          await page.goto(screen.path);
        }
        await expect(page.getByRole('main')).toBeVisible();
        await page.waitForLoadState('networkidle');
        await screen.open?.(page);
        await page.waitForTimeout(500);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        await page.screenshot({ path: `test-results/screens/${screen.name}-${width}-${theme}.png`, fullPage: false });
        expect(overflow, `${screen.name} runs ${overflow}px off the side at ${width}px`).toBeLessThanOrEqual(0);
      }
    });
  }
}
