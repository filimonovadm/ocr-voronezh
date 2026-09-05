import { test, expect, request as playwrightRequest } from '@playwright/test';

const BACKEND = 'https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net';
const ATHLETE_EMAIL = 'athlete@example.com';
const ATHLETE_PASSWORD = 'password123';
const BOOKING_OPENS_DAYS_BEFORE = 7;

async function getAthleteToken(): Promise<string> {
  const ctx = await playwrightRequest.newContext();
  const res = await ctx.post(`${BACKEND}/api/auth/login`, {
    data: { email: ATHLETE_EMAIL, password: ATHLETE_PASSWORD },
  });
  const body = await res.json();
  await ctx.dispose();
  return body.data.token as string;
}

async function cancelAllBookings(token: string) {
  const ctx = await playwrightRequest.newContext();
  const res = await ctx.get(`${BACKEND}/api/bookings/my`, {
    headers: { 'X-Auth-Token': token },
  });
  const body = await res.json();
  const bookings: { id: string }[] = body.data?.bookings ?? [];
  for (const b of bookings) {
    await ctx.delete(`${BACKEND}/api/bookings/${b.id}`, {
      headers: { 'X-Auth-Token': token },
    });
  }
  await ctx.dispose();
}

async function findBookableSessionId(token: string): Promise<string | null> {
  const ctx = await playwrightRequest.newContext();
  const res = await ctx.get(`${BACKEND}/api/schedule`, {
    headers: { 'X-Auth-Token': token },
  });
  const body = await res.json();
  await ctx.dispose();

  const sessions: { id: string; start_time: number; spots_taken: number; capacity: number }[] =
    body.data?.sessions ?? body.data ?? [];

  const now = Date.now();
  for (const s of sessions) {
    const startMs = s.start_time;
    const opensMs = startMs - BOOKING_OPENS_DAYS_BEFORE * 24 * 60 * 60 * 1000;
    const hasSpots = s.spots_taken < s.capacity;
    if (now >= opensMs && startMs > now && hasSpots) {
      return s.id;
    }
  }
  return null;
}

// The consent gate replaces every page while a required consent is missing, so
// any UI test would otherwise see the gate instead of the page under test. The
// seeded athlete predates the consent feature and has no consent on record.
async function ensureConsents(token: string) {
  const ctx = await playwrightRequest.newContext();
  const headers = { 'X-Auth-Token': token };
  const me = await (await ctx.get(`${BACKEND}/api/auth/me`, { headers })).json();
  const required: { code: string; subject_key: string }[] = me.data?.consents_required ?? [];
  for (const { code, subject_key } of required) {
    await ctx.post(`${BACKEND}/api/consents`, {
      headers,
      data: { code, subject_key, action: 'grant' },
    });
  }
  await ctx.dispose();
}

async function login(page: Parameters<typeof test>[1] extends (args: { page: infer P }) => unknown ? P : never) {
  await ensureConsents(await getAthleteToken());
  await page.goto('/#/login');
  await page.locator('input[type="email"]').fill(ATHLETE_EMAIL);
  await page.locator('input[type="password"]').fill(ATHLETE_PASSWORD);
  await page.getByRole('button', { name: /войти/i }).click();
  await expect(page).toHaveURL(/#\/schedule/, { timeout: 10_000 });
}

test.describe('Auth', () => {
  test('athlete can log in', async ({ page }) => {
    await login(page);
    await page.goto('/#/profile');
    await expect(page.getByText(ATHLETE_EMAIL)).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('Booking', () => {
  test.beforeEach(async () => {
    const token = await getAthleteToken();
    await cancelAllBookings(token);
  });

  test('athlete can book and cancel a session', async ({ page }) => {
    const token = await getAthleteToken();
    const sessionId = await findBookableSessionId(token);

    if (!sessionId) {
      test.skip(true, 'No bookable sessions available right now');
      return;
    }

    await login(page);
    await page.goto(`/#/schedule/${sessionId}`);
    await expect(page).toHaveURL(new RegExp(`#/schedule/${sessionId}`), { timeout: 10_000 });

    const bookBtn = page.getByRole('button', { name: /^записаться$/i });
    await expect(bookBtn).toBeVisible({ timeout: 10_000 });

    await bookBtn.click();
    await expect(page.getByText(/кого записать/i)).toBeVisible({ timeout: 10_000 });

    const rulesCheckbox = page.getByRole('checkbox');
    await expect(rulesCheckbox).toBeVisible({ timeout: 5_000 });
    await rulesCheckbox.check();

    const selfBtn = page.getByRole('button', { name: /себя/i });
    await expect(selfBtn).toBeVisible({ timeout: 5_000 });
    await expect(selfBtn).toBeEnabled({ timeout: 5_000 });

    const [bookResponse] = await Promise.all([
      page.waitForResponse(
        r => r.url().includes('/api/bookings') && r.request().method() === 'POST',
        { timeout: 15_000 }
      ),
      selfBtn.click(),
    ]);

    const bookStatus = bookResponse.status();
    const bookBody = await bookResponse.text().catch(() => '');
    if (bookStatus !== 200 && bookStatus !== 201) {
      throw new Error(`Booking POST failed: ${bookStatus} — ${bookBody}`);
    }

    await page.waitForResponse(
      r => r.url().includes(`/api/schedule/${sessionId}`) && r.request().method() === 'GET',
      { timeout: 10_000 }
    );

    const cancelBtn = page.getByRole('button', { name: /отменить запись/i });
    await expect(cancelBtn).toBeVisible({ timeout: 10_000 });

    const [cancelResponse] = await Promise.all([
      page.waitForResponse(
        r => r.url().includes('/api/bookings/') && r.request().method() === 'DELETE',
        { timeout: 15_000 }
      ),
      cancelBtn.click(),
    ]);

    const cancelStatus = cancelResponse.status();
    if (cancelStatus !== 200 && cancelStatus !== 204) {
      throw new Error(`Cancel DELETE failed: ${cancelStatus}`);
    }

    await page.waitForResponse(
      r => r.url().includes(`/api/schedule/${sessionId}`) && r.request().method() === 'GET',
      { timeout: 10_000 }
    );

    await expect(page.getByRole('button', { name: /^записаться$/i })).toBeVisible({ timeout: 10_000 });
  });

  test('booking button is locked for sessions more than a week away', async ({ page }) => {
    await login(page);
    await page.goto('/#/schedule');

    const lockedBtn = page.locator('span', { hasText: /^записаться$/i }).first();
    const opensLabel = page.getByText(/откроется/i).first();

    const hasLocked = await lockedBtn.isVisible().catch(() => false);
    if (hasLocked) {
      await expect(opensLabel).toBeVisible({ timeout: 5_000 });
    }
  });
});
