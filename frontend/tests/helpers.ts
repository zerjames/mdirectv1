import { expect, Page } from '@playwright/test';
import stack from './stack.cjs';

export const leadId = '50000000-0000-0000-0000-000000000001';
export const sales1 = '30000000-0000-0000-0000-000000000001';
export const sales2 = '30000000-0000-0000-0000-000000000002';
export const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

export async function prepare(page: Page) {
  await page.clock.setFixedTime(new Date(`${today}T09:00:00+07:00`));
  await page.route('https://**', async route => {
    if (route.request().url().includes('nominatim.openstreetmap.org')) {
      await route.fulfill({ json: { address: { building: 'Kantor Uji', road: 'Jalan Uji', city: 'Jakarta' }, display_name: 'Kantor Uji, Jakarta' } });
    } else await route.abort();
  });
}

export async function signIn(page: Page, account = 'e2e.sales1', route = '/dashboard', origin = stack.baseURL) {
  const response = await page.request.post(`${origin}/api/v1/auth/login`, { data: { identifier: account, password: stack.password } });
  expect(response.status()).toBe(200);
  const { token, user } = await response.json();
  await page.goto(origin);
  await page.evaluate(value => localStorage.setItem('mdirect_jwt', value), token);
  await page.goto(origin + route);
  await page.waitForLoadState('networkidle');
  return { token, user };
}

export async function api(page: Page, token: string, path: string) {
  const response = await page.request.get(stack.baseURL + path, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.status()).toBe(200);
  return response.json();
}

export async function followUp(page: Page, token: string) {
  const master = await api(page, token, '/api/v1/master');
  const visit = master.activities.find((x: any) => x.code === 'VISIT');
  const result = master.activityResults.find((x: any) => x.code === 'HUBUNGI_LAGI_NANTI');
  const form = page.locator('form').filter({ hasText: 'LATEST FOLLOW UP DATA' });
  await form.locator('select').nth(0).selectOption(visit.activityId);
  await form.locator('select').nth(1).selectOption(result.activityResultId);
  await expect(page.getByText('Lokasi Visit Terkunci', { exact: true })).toBeVisible();
  const photo = await page.screenshot({ clip: { x: 0, y: 0, width: 2, height: 2 } });
  await form.locator('input[type=file]').setInputFiles({ name: 'visit.png', mimeType: 'image/png', buffer: photo });
  await form.getByPlaceholder('Tuliskan detail produk, hasil kunjungan/telepon...').fill('E2E follow-up dengan foto');
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/leads/${leadId}/follow-up`));
  await form.getByRole('button', { name: 'Submit Follow Up', exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(page.getByText('Follow up berhasil disimpan dan tercatat pada Pipeline History.')).toBeVisible();
  return { form, visit, result };
}
