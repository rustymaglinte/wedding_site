import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { deleteWedding, query, signIn } from './helpers';

test.describe('agency admin', () => {
  test.skip(({ isMobile }) => isMobile, 'admin flows run on desktop');

  const slug = `e2e-${Date.now()}`;
  test.afterAll(async ({ isMobile }) => {
    if (!isMobile) await deleteWedding(slug);
  });

  test('sign-in page: requests a link without revealing who has an account', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
    await page.getByLabel('Email address').fill('nobody@example.com');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText('If nobody@example.com has an account')).toBeVisible();
  });

  test('couples are sent to their dashboard, not the admin', async ({ page, context, baseURL }) => {
    await signIn(context, baseURL!, 'e2e-couple@example.com', 'CLIENT');
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dashboard$/);
    // Not linked to a wedding yet, so the dashboard explains what to do.
    await expect(page.getByRole('heading', { name: 'Almost there' })).toBeVisible();
  });

  test('staff create a wedding, add and import guests, publish, and a guest RSVPs', async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, baseURL!, 'e2e-staff@agency.test', 'STAFF');
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Weddings', level: 1 })).toBeVisible();

    // Create
    await page.getByRole('button', { name: 'New wedding' }).click();
    const create = page.getByRole('dialog', { name: 'New wedding' });
    await create.getByLabel('First partner').fill('Mia');
    await create.getByLabel('Second partner').fill('Leo');
    await expect(create.getByLabel('Website address')).toHaveValue('mia-and-leo');
    await create.getByLabel('Website address').fill(slug);
    await create.getByRole('button', { name: 'Create wedding' }).click();
    await expect(page.getByRole('heading', { name: 'Mia & Leo', level: 1 })).toBeVisible();
    await expect(page.getByText('guests can’t open the site or RSVP yet')).toBeVisible();

    // Add one invitation by hand
    await page.getByRole('button', { name: 'Add invitation' }).click();
    const add = page.getByRole('dialog', { name: 'Add invitation' });
    await add.getByLabel('Household name').fill('The Reyes Family');
    await add.getByLabel('Guest 1 name').fill('Jose Reyes');
    await add.getByRole('button', { name: '+ Add guest' }).click();
    await add.getByLabel('Guest 2 name').fill('Ana Reyes');
    await add.getByRole('button', { name: 'Add invitation' }).click();
    await expect(add).toBeHidden();
    const reyesRow = page.getByRole('row', { name: /The Reyes Family/ });
    const code = (await reyesRow.locator('.font-mono').innerText()).trim();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);

    // Import two more from a spreadsheet
    await page.getByRole('button', { name: 'Import spreadsheet' }).click();
    const importDialog = page.getByRole('dialog', { name: 'Import guest list' });
    await importDialog.locator('input[type=file]').setInputFiles({
      name: 'guests.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'household,guests,plus_one\nTan,Bea Tan,yes\n"Cruz & Lim","Leo Cruz; May Lim",no\n',
      ),
    });
    await expect(importDialog.getByText('2 households, 3 guests')).toBeVisible();
    await importDialog.getByRole('button', { name: 'Import 2 households' }).click();
    await expect(importDialog).toBeHidden();
    await expect(page.getByRole('row', { name: /Cruz & Lim/ })).toBeVisible();

    // Details: deadline + meals, then publish
    const tabs = page.getByRole('navigation', { name: 'Wedding sections' });
    await tabs.getByRole('link', { name: 'Details' }).click();
    await page.getByLabel('RSVP deadline').fill('2099-06-01T23:59');
    await page.getByLabel('Meal options').fill('Chicken\nVegetarian');
    await page.getByLabel('Status').selectOption('PUBLISHED');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await expect(page.getByRole('link', { name: /^View site/ })).toBeVisible(); // was "Preview site"

    // The admin has no automatic accessibility issues either.
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    // A guest uses the code on the live site.
    const guest = await context.browser()!.newPage();
    await guest.goto(`/w/${slug}/rsvp?code=${code}`);
    await expect(guest.getByText('Welcome, The Reyes Family')).toBeVisible();
    for (const name of ['Jose Reyes', 'Ana Reyes']) {
      const group = guest.getByRole('group', { name });
      await group.getByLabel('Joyfully accepts').check();
      await group.getByLabel('Meal').selectOption('Chicken');
    }
    await guest.getByRole('button', { name: 'Send my RSVP' }).click();
    await expect(guest.getByText('Thank you very much!')).toBeVisible();
    await guest.close();

    // …and staff see it.
    await tabs.getByRole('link', { name: 'Guests & RSVPs' }).click();
    await page.reload();
    await expect(
      page.getByRole('row', { name: /The Reyes Family/ }).getByText('Attending'),
    ).toBeVisible();
    await expect(page.getByText('2 Chicken')).toBeVisible();

    // Details dialog shows the invite link + QR.
    await page.getByRole('button', { name: 'The Reyes Family', exact: true }).click();
    const details = page.getByRole('dialog', { name: 'The Reyes Family' });
    await expect(details.getByRole('img', { name: /QR code/ })).toBeVisible();
    await expect(details.getByText(`/w/${slug}/rsvp?code=${code}`)).toBeVisible();
  });
});

test.describe('mobile layout', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone-sized screens only');

  test('no page scrolls sideways on a phone', async ({ page, context, baseURL }) => {
    const [wedding] = await query<{ id: string }>(
      `SELECT id FROM weddings WHERE slug = 'angelina-brad'`,
    );
    await signIn(context, baseURL!, 'e2e-mobile@agency.test', 'ADMIN');
    for (const path of [
      '/w/angelina-brad',
      '/admin',
      `/admin/weddings/${wedding!.id}`,
      `/admin/weddings/${wedding!.id}/content`,
      `/dashboard/${wedding!.id}`,
    ]) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth, `${path} overflows horizontally`).toBeLessThanOrEqual(clientWidth);
    }
  });
});
