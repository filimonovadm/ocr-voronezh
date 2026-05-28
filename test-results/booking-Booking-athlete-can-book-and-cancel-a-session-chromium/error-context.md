# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: booking.spec.ts >> Booking >> athlete can book and cancel a session
- Location: e2e/booking.spec.ts:77:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: /отменить запись/i })
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 10000ms
  - waiting for getByRole('button', { name: /отменить запись/i })

```

```yaml
- banner:
  - link "OCR Voronezh OCR VORONEZH":
    - /url: "#/schedule"
    - img "OCR Voronezh"
    - text: OCR VORONEZH
  - navigation:
    - link "Расписание":
      - /url: "#/schedule"
    - link "Тренеры":
      - /url: "#/trainers"
    - link "Новости":
      - /url: "#/news"
  - button "Воронеж"
  - link "Уведомления":
    - /url: "#/notifications"
  - button "МК Мария"
- main:
  - button "Назад"
  - heading "Тренировка" [level=1]
  - text: 💪 Функционал Средняя
  - heading "тест" [level=2]
  - text: Дата и время 27 мая • 19:30 Длительность 1 ч ЛОКАЦИЯ Центральный парк ул. Никитинская, 1 МЕСТА 2 / 15 13 мест ОПИСАНИЕ
  - paragraph: теетест
  - text: ЦЕНА 1 000 ₽ ОПЛАТА Баланс или абонемент QR-КОД ДЛЯ ОПЛАТЫ
  - img
  - paragraph: Отсканируй для оплаты тренировки
  - button "Записаться"
```

# Test source

```ts
  13  |   await ctx.dispose();
  14  |   return body.data.token as string;
  15  | }
  16  | 
  17  | async function cancelAllBookings(token: string) {
  18  |   const ctx = await playwrightRequest.newContext();
  19  |   const res = await ctx.get(`${BACKEND}/api/bookings/my`, {
  20  |     headers: { 'X-Auth-Token': token },
  21  |   });
  22  |   const body = await res.json();
  23  |   const bookings: { id: string }[] = body.data?.bookings ?? [];
  24  |   for (const b of bookings) {
  25  |     await ctx.delete(`${BACKEND}/api/bookings/${b.id}`, {
  26  |       headers: { 'X-Auth-Token': token },
  27  |     });
  28  |   }
  29  |   await ctx.dispose();
  30  | }
  31  | 
  32  | async function findBookableSessionId(token: string): Promise<string | null> {
  33  |   const ctx = await playwrightRequest.newContext();
  34  |   const res = await ctx.get(`${BACKEND}/api/schedule`, {
  35  |     headers: { 'X-Auth-Token': token },
  36  |   });
  37  |   const body = await res.json();
  38  |   await ctx.dispose();
  39  | 
  40  |   const sessions: { id: string; start_time: number; spots_taken: number; capacity: number }[] =
  41  |     body.data?.sessions ?? body.data ?? [];
  42  | 
  43  |   const now = Date.now();
  44  |   for (const s of sessions) {
  45  |     const startMs = s.start_time;
  46  |     const opensMs = startMs - 2 * 24 * 60 * 60 * 1000;
  47  |     const hasSpots = s.spots_taken < s.capacity;
  48  |     if (now >= opensMs && startMs > now && hasSpots) {
  49  |       return s.id;
  50  |     }
  51  |   }
  52  |   return null;
  53  | }
  54  | 
  55  | async function login(page: Parameters<typeof test>[1] extends (args: { page: infer P }) => unknown ? P : never) {
  56  |   await page.goto('/#/login');
  57  |   await page.locator('input[type="email"]').fill(ATHLETE_EMAIL);
  58  |   await page.locator('input[type="password"]').fill(ATHLETE_PASSWORD);
  59  |   await page.getByRole('button', { name: /войти/i }).click();
  60  |   await expect(page).toHaveURL(/#\/schedule/, { timeout: 10_000 });
  61  | }
  62  | 
  63  | test.describe('Auth', () => {
  64  |   test('athlete can log in', async ({ page }) => {
  65  |     await login(page);
  66  |     await page.goto('/#/profile');
  67  |     await expect(page.getByText(ATHLETE_EMAIL)).toBeVisible({ timeout: 10_000 });
  68  |   });
  69  | });
  70  | 
  71  | test.describe('Booking', () => {
  72  |   test.beforeEach(async () => {
  73  |     const token = await getAthleteToken();
  74  |     await cancelAllBookings(token);
  75  |   });
  76  | 
  77  |   test('athlete can book and cancel a session', async ({ page }) => {
  78  |     const token = await getAthleteToken();
  79  |     const sessionId = await findBookableSessionId(token);
  80  | 
  81  |     if (!sessionId) {
  82  |       test.skip(true, 'No bookable sessions available right now');
  83  |       return;
  84  |     }
  85  | 
  86  |     await login(page);
  87  |     await page.goto(`/#/schedule/${sessionId}`);
  88  |     await expect(page).toHaveURL(new RegExp(`#/schedule/${sessionId}`), { timeout: 10_000 });
  89  | 
  90  |     const bookBtn = page.getByRole('button', { name: /^записаться$/i });
  91  |     await expect(bookBtn).toBeVisible({ timeout: 10_000 });
  92  | 
  93  |     const [bookResponse] = await Promise.all([
  94  |       page.waitForResponse(
  95  |         r => r.url().includes('/api/bookings') && r.request().method() === 'POST',
  96  |         { timeout: 15_000 }
  97  |       ),
  98  |       bookBtn.click(),
  99  |     ]);
  100 | 
  101 |     const bookStatus = bookResponse.status();
  102 |     const bookBody = await bookResponse.text().catch(() => '');
  103 |     if (bookStatus !== 200 && bookStatus !== 201) {
  104 |       throw new Error(`Booking POST failed: ${bookStatus} — ${bookBody}`);
  105 |     }
  106 | 
  107 |     await page.waitForResponse(
  108 |       r => r.url().includes(`/api/schedule/${sessionId}`) && r.request().method() === 'GET',
  109 |       { timeout: 10_000 }
  110 |     );
  111 | 
  112 |     const cancelBtn = page.getByRole('button', { name: /отменить запись/i });
> 113 |     await expect(cancelBtn).toBeVisible({ timeout: 10_000 });
      |                             ^ Error: expect(locator).toBeVisible() failed
  114 | 
  115 |     const [cancelResponse] = await Promise.all([
  116 |       page.waitForResponse(
  117 |         r => r.url().includes('/api/bookings/') && r.request().method() === 'DELETE',
  118 |         { timeout: 15_000 }
  119 |       ),
  120 |       cancelBtn.click(),
  121 |     ]);
  122 | 
  123 |     const cancelStatus = cancelResponse.status();
  124 |     if (cancelStatus !== 200 && cancelStatus !== 204) {
  125 |       throw new Error(`Cancel DELETE failed: ${cancelStatus}`);
  126 |     }
  127 | 
  128 |     await page.waitForResponse(
  129 |       r => r.url().includes(`/api/schedule/${sessionId}`) && r.request().method() === 'GET',
  130 |       { timeout: 10_000 }
  131 |     );
  132 | 
  133 |     await expect(page.getByRole('button', { name: /^записаться$/i })).toBeVisible({ timeout: 10_000 });
  134 |   });
  135 | 
  136 |   test('booking button is locked for sessions more than 2 days away', async ({ page }) => {
  137 |     await login(page);
  138 |     await page.goto('/#/schedule');
  139 | 
  140 |     const lockedBtn = page.locator('span', { hasText: /^записаться$/i }).first();
  141 |     const opensLabel = page.getByText(/откроется/i).first();
  142 | 
  143 |     const hasLocked = await lockedBtn.isVisible().catch(() => false);
  144 |     if (hasLocked) {
  145 |       await expect(opensLabel).toBeVisible({ timeout: 5_000 });
  146 |     }
  147 |   });
  148 | });
  149 | 
```