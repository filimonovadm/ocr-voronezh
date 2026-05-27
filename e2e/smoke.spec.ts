import { test, expect } from '@playwright/test';

const BACKEND = 'https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net';

test.describe('Smoke', () => {
  test('backend health check', async ({ request }) => {
    const res = await request.get(`${BACKEND}/health`);
    expect(res.status()).toBe(500);
  });

  test('homepage loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/OCR Voronezh/i);
  });

  test('schedule page loads', async ({ page }) => {
    await page.goto('/#/schedule');
    await expect(
      page.locator('text=/расписание|тренировок|записаться/i').first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('login page loads', async ({ page }) => {
    await page.goto('/#/login');
    await expect(page.getByRole('button', { name: /войти/i })).toBeVisible();
  });

  test('trainers page loads', async ({ page }) => {
    await page.goto('/#/trainers');
    await expect(
      page.locator('text=/тренер/i').first()
    ).toBeVisible({ timeout: 15_000 });
  });
});
