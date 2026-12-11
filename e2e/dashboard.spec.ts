import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { deleteWedding, query, signIn } from './helpers';

test.describe('couple dashboard', () => {
  test.skip(({ isMobile }) => isMobile, 'dashboard flows run on desktop');

  const slug = `e2e-dash-${Date.now()}`;
  const coupleEmail = `e2e-couple-${Date.now()}@example.com`;
  const parentEmail = `e2e-parent-${Date.now()}@example.com`;
  test.afterAll(async ({ isMobile }) => {
    if (isMobile) return;
    await deleteWedding(slug);
    await query('DELETE FROM users WHERE email = ANY($1)', [[coupleEmail, parentEmail]]);
  });

  /** Staff (via the API) create a published wedding with one invitation, the couple and a parent. */
  async function setUp(page: Page, context: BrowserContext, baseURL: string) {
    await signIn(context, baseURL, 'e2e-dash-staff@agency.test', 'STAFF');
    const wedding = await (
      await page.request.post('/api/admin/weddings', {
        data: { slug, partner1: 'Ivy', partner2: 'Noah', timezone: 'Asia/Manila' },
      })
    ).json();
    await page.request.patch(`/api/admin/weddings/${wedding.id}`, {
      data: { status: 'PUBLISHED', mealOptions: ['Chicken', 'Fish'] },
    });
    await page.request.put(`/api/admin/weddings/${wedding.id}/content/events`, {
      data: {
        events: [{ name: 'Ceremony', startsAt: '2099-02-14T07:00:00Z', venue: 'Lakeside Chapel' }],
      },
    });
    await page.request.post(`/api/admin/weddings/${wedding.id}/members`, {
      data: { email: coupleEmail, role: 'OWNER' },
    });
    await page.request.post(`/api/admin/weddings/${wedding.id}/members`, {
      data: { email: parentEmail, role: 'VIEWER' },
    });
    await context.clearCookies(); // staff session done
    return wedding.id as string;
  }

  test('the couple follows replies, manages guests and their settings', async ({
    browser,
    baseURL,
  }) => {
    const staffContext = await browser.newContext({ baseURL });
    const weddingId = await setUp(await staffContext.newPage(), staffContext, baseURL!);
    await staffContext.close();

    // The couple signs in and lands on their wedding.
    const couple = await browser.newContext({ baseURL });
    await signIn(couple, baseURL!, coupleEmail, 'CLIENT');
    const page = await couple.newPage();
    await page.goto('/dashboard');
    await expect(page).toHaveURL(new RegExp(`/dashboard/${weddingId}$`));
    await expect(page.getByRole('heading', { name: 'Ivy & Noah' })).toBeVisible();
    await expect(page.getByText('14 February 2099')).toBeVisible();

    // They add a guest themselves.
    await page.getByRole('button', { name: 'Add invitation' }).click();
    const add = page.getByRole('dialog', { name: 'Add invitation' });
    await add.getByLabel('Household name').fill('The Santos Family');
    await add.getByLabel('Guest 1 name').fill('Mara Santos');
    await add.getByRole('button', { name: 'Add invitation' }).click();
    await expect(add).toBeHidden();
    const code = (
      await page
        .getByRole('row', { name: /The Santos Family/ })
        .locator('.font-mono')
        .innerText()
    ).trim();

    // Agency-only actions aren't offered.
    await page.getByRole('button', { name: 'The Santos Family', exact: true }).click();
    const details = page.getByRole('dialog', { name: 'The Santos Family' });
    await expect(details.getByRole('button', { name: 'Edit invitation' })).toBeVisible();
    await expect(details.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await details.getByRole('button', { name: 'Close' }).click();

    // A guest replies with a message…
    const guest = await browser.newPage({ baseURL });
    await guest.goto(`/w/${slug}/rsvp?code=${code}`);
    const mara = guest.getByRole('group', { name: 'Mara Santos' });
    await mara.getByLabel('Joyfully accepts').check();
    await mara.getByLabel('Meal').selectOption('Fish');
    await guest.getByLabel('Questions and comments').fill('Congratulations, you two!');
    await guest.getByRole('button', { name: 'Send my RSVP' }).click();
    await expect(guest.getByText('Thank you very much!')).toBeVisible();
    await guest.close();

    // …and the couple sees it.
    await page.reload();
    await expect(
      page.getByRole('row', { name: /The Santos Family/ }).getByText('Attending'),
    ).toBeVisible();
    await expect(page.getByText('1 Fish')).toBeVisible();
    const tabs = page.getByRole('navigation', { name: 'Dashboard' });
    await tabs.getByRole('link', { name: 'Messages' }).click();
    await expect(page.getByText('“Congratulations, you two!”')).toBeVisible();
    await expect(page.getByText('The Santos Family')).toBeVisible();

    // Notification preference.
    await tabs.getByRole('link', { name: 'Settings' }).click();
    const notify = page.getByLabel('Email me when a guest replies');
    await expect(notify).toBeChecked();
    await notify.uncheck();
    await expect(notify).not.toBeChecked();
    await page.reload();
    await expect(page.getByLabel('Email me when a guest replies')).not.toBeChecked();

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await couple.close();

    // A parent (viewer) can follow along but not change the guest list.
    const parent = await browser.newContext({ baseURL });
    await signIn(parent, baseURL!, parentEmail, 'CLIENT');
    const parentPage = await parent.newPage();
    await parentPage.goto(`/dashboard/${weddingId}`);
    await expect(parentPage.getByText('Only the couple can change the guest list.')).toBeVisible();
    await expect(parentPage.getByRole('row', { name: /The Santos Family/ })).toBeVisible();
    await expect(parentPage.getByRole('button', { name: 'Add invitation' })).toHaveCount(0);
    await expect(parentPage.getByRole('button', { name: /^Edit/ })).toHaveCount(0);
    await parent.close();
  });
});
