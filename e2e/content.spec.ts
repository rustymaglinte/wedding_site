import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { deleteWedding, signIn } from './helpers';

test.describe('site content editing', () => {
  test.skip(({ isMobile }) => isMobile, 'admin flows run on desktop');

  const slug = `e2e-content-${Date.now()}`;
  test.afterAll(async ({ isMobile }) => {
    if (!isMobile) await deleteWedding(slug);
  });

  test('staff upload a photo, edit content and theme; the live site updates', async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, baseURL!, 'e2e-content@agency.test', 'STAFF');

    // Set up a published wedding through the API (the create UI is covered elsewhere).
    const created = await page.request.post('/api/admin/weddings', {
      data: { slug, partner1: 'Ivy', partner2: 'Noah', timezone: 'Asia/Manila' },
    });
    expect(created.ok()).toBe(true);
    const { id } = (await created.json()) as { id: string };
    await page.request.patch(`/api/admin/weddings/${id}`, { data: { status: 'PUBLISHED' } });

    await page.goto(`/admin/weddings/${id}/content`);

    // Hero photo: upload through the picker and use it.
    await page.getByRole('button', { name: 'Choose photo for Hero photo' }).click();
    const picker = page.getByRole('dialog', { name: 'Hero photo' });
    const jpeg = await sharp({
      create: { width: 1600, height: 1000, channels: 3, background: '#b89a8a' },
    })
      .jpeg()
      .toBuffer();
    await picker.locator('input[type=file]').setInputFiles({
      name: 'Ivy and Noah at the lake.jpg',
      mimeType: 'image/jpeg',
      buffer: jpeg,
    });
    await expect(
      picker.getByRole('button', { name: 'Ivy and Noah at the lake', pressed: true }),
    ).toBeVisible();
    await picker.getByRole('button', { name: 'Use photo' }).click();
    await expect(page.getByRole('img', { name: 'Ivy and Noah at the lake' })).toBeVisible();

    // Events
    const events = page.locator('#content-events');
    await events.getByRole('button', { name: '+ Add event' }).click();
    await events.getByLabel('Name').fill('Ceremony');
    await events.getByLabel('Venue').fill('Lakeside Chapel');
    await events.getByLabel('Starts').fill('2099-02-14T15:30');
    await events.getByRole('button', { name: 'Save' }).click();
    await expect(events.getByRole('status')).toHaveText('Saved. The site is updated.');

    // Story
    const story = page.locator('#content-story');
    await story.getByRole('button', { name: '+ Add story part' }).click();
    await story.getByLabel('Title').fill('How we met');
    await story
      .getByLabel('Text (optional)')
      .fill('At a friend’s birthday, over terrible karaoke.');
    await story.getByRole('button', { name: 'Save' }).click();
    await expect(story.getByRole('status')).toBeVisible();

    // Theme
    await page
      .getByRole('navigation', { name: 'Wedding sections' })
      .getByRole('link', { name: 'Theme' })
      .click();
    await page.getByText('Sage', { exact: true }).click();
    await expect(page.getByRole('radio', { name: /Sage/ })).toBeChecked();
    await expect(page.getByText('In use')).toBeVisible();

    // Photos tab shows where the photo is used.
    await page
      .getByRole('navigation', { name: 'Wedding sections' })
      .getByRole('link', { name: 'Photos' })
      .click();
    await expect(page.getByText('Hero', { exact: true })).toBeVisible();

    // The live site reflects everything, in the new theme, and stays accessible.
    const site = await context.newPage();
    await site.goto(`/w/${slug}`);
    await expect(site.locator('[data-theme="sage"]')).toBeVisible();
    await expect(site.locator('#home img')).toHaveAttribute(
      'src',
      /^\/uploads\/weddings\/.+\.webp$/,
    );
    await expect(site.locator('#home').getByText('Lakeside Chapel')).toBeVisible();
    await expect(site.locator('#home').getByText('14 February 2099, 3:30 pm')).toBeVisible();
    await expect(site.getByRole('heading', { name: 'How we met' })).toBeVisible();
    await expect(site.getByRole('link', { name: /Get directions/ })).toHaveAttribute(
      'href',
      /google\.com\/maps\/search\/.*Lakeside%20Chapel/,
    );
    const axe = await new AxeBuilder({ page: site }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await site.close();
  });
});
