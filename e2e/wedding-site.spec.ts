import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Runs against the seeded demo wedding (npm run db:seed -w @wedding/api).
 * Re-seed before running locally: the RSVP test records answers.
 */
const PAGE = '/w/angelina-brad';
const YEAR = new Date().getFullYear();

test('shows the wedding with all sections', async ({ page }) => {
  await page.goto(PAGE);

  await expect(page).toHaveTitle('Angelina & Brad — Wedding');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Angelina\s*& Brad/);
  await expect(page.locator('#home').getByText(`31 December ${YEAR}, 9:00 am`)).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Where it all began...' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'When & Where' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Bridesmaids' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Groomsmen' })).toBeVisible();
  await expect(page.getByText('Mr. Leonardo Carpio')).toBeVisible();

  // Every image actually loads (the original site shipped broken images).
  const broken = await page.evaluate(async () => {
    const imgs = [...document.images];
    imgs.forEach((img) => (img.loading = 'eager'));
    await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
    return imgs.filter((img) => img.naturalWidth === 0).map((img) => img.src);
  });
  expect(broken).toEqual([]);
});

test('has no detectable accessibility violations', async ({ page }) => {
  await page.goto(PAGE);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('rejects an unknown invitation code', async ({ page }) => {
  await page.goto(`${PAGE}#rsvp`);
  await page.getByLabel('Invitation code').fill('zzzz9999');
  await page.getByRole('button', { name: 'Find my invitation' }).click();
  await expect(page.getByRole('alert')).toContainText("couldn't find an invitation");
});

test('guest RSVPs with a plus-one from an invite link', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'records data; run once');

  await page.goto(`${PAGE}/rsvp?code=BRAD-6789`);

  // The link unlocks the invitation and the code is removed from the URL.
  await expect(page.getByText('Welcome, Matt Dymon')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${PAGE}#rsvp$`));

  const matt = page.getByRole('group', { name: 'Matt Dymon' });
  await matt.getByLabel('Joyfully accepts').check();
  await matt.getByLabel('Meal').selectOption('Fish');

  const plusOne = page.getByRole('group', { name: 'Plus one' });
  await plusOne.getByLabel('I’m bringing a guest').check();
  await plusOne.getByLabel('Name of your plus one').fill('Jane Doe');
  await plusOne.getByLabel('Meal').selectOption('Vegetarian');
  await page.getByLabel('Questions and comments').fill('Can’t wait!');
  await page.getByRole('button', { name: /RSVP$/ }).click();

  await expect(page.getByText('Thank you very much!')).toBeVisible();
  await expect(page.getByText('Attending · Fish')).toBeVisible();
  await expect(page.getByText('Attending · Vegetarian')).toBeVisible();

  // The invitation stays unlocked on reload, with the answers pre-filled.
  await page.reload();
  await expect(page.getByText(/You replied on/)).toBeVisible();
  await expect(
    page.getByRole('group', { name: 'Matt Dymon' }).getByLabel('Joyfully accepts'),
  ).toBeChecked();
  await expect(page.getByLabel('Name of your plus one')).toHaveValue('Jane Doe');
});

test('mobile menu opens and closes', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'mobile only');
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.locator('#mobile-menu');
  await expect(menu).toBeVisible();
  await menu.getByRole('link', { name: 'Bridal Party' }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole('heading', { name: 'The Bridesmaids' })).toBeInViewport();
});
