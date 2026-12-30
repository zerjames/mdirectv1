import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import stack from './stack.cjs';
import { api, followUp, leadId, prepare, sales1, sales2, signIn } from './helpers';

test.beforeEach(async ({ page }) => { stack.reset(); await prepare(page); });

test('login uses entered password, demo buttons do not inject credentials, and logout revokes the session', async ({ page }) => {
  await page.goto('/');
  const inputs = page.locator('form input');
  await expect(page.locator('input[type=password]')).toHaveValue('');
  await page.getByRole('button', { name: /RM Cabang A/ }).click();
  await expect(page.locator('input[type=password]')).toHaveValue('');
  await inputs.nth(0).fill('e2e.sales1');
  await page.locator('input[type=password]').fill(stack.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign Out', exact: true })).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('mdirect_jwt'));
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('mdirect_jwt'))).toBeNull();
  expect((await page.request.get('/api/v1/auth/me', { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
});

test('an expired session returns to login without leaving stale user data', async ({ page }) => {
  await signIn(page);
  stack.sql(`UPDATE logins SET revoked_at=CURRENT_TIMESTAMP WHERE user_id='${sales1}';`);
  await page.getByRole('button', { name: /^My Leads/ }).click();
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('mdirect_jwt'))).toBeNull();
});

test('a token removed by another tab also clears the stale logged-in screen', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => localStorage.removeItem('mdirect_jwt'));
  await page.getByRole('button', { name: /^My Leads/ }).click();
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
});

test('create lead sends master IDs and refreshes the list', async ({ page }) => {
  const { token } = await signIn(page, 'e2e.sales1', '/my-leads/new');
  const master = await api(page, token, '/api/v1/master');
  await page.getByLabel('Nomor referensi', { exact: false }).fill('E2E-NEW-001');
  await page.getByPlaceholder('Nama lengkap nasabah atau institusi').fill('Nasabah Baru Integrasi');
  const selects = page.locator('form select');
  await selects.nth(0).selectOption(master.segmentItems.find((x: any) => x.code === 'LEADS_HO').id);
  await selects.nth(1).selectOption(master.productItems.find((x: any) => x.code === 'TAB_HIJRAH').id);
  await page.getByLabel('Estimasi nominal', { exact: false }).fill('2500000');
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/leads'));
  await page.getByRole('button', { name: 'Simpan lead', exact: true }).click();
  const response = await saved;
  expect(response.status()).toBe(200);
  const payload = response.request().postDataJSON();
  expect(payload.leadTypeId).toBe(master.leadTypes.find((x: any) => x.code === 'OWN_LEAD').id);
  await expect(page.getByText('NASABAH BARU INTEGRASI', { exact: true }).first()).toBeVisible();
  expect((await api(page, token, '/api/v1/leads')).some((x: any) => x.referenceNo === 'E2E-NEW-001')).toBe(true);
});

test('follow-up uploads to a private bucket, records pipeline, comments, and refreshes expired media', async ({ page }) => {
  stack.sql(`UPDATE leads SET due_date=CURRENT_DATE+7 WHERE id='${leadId}';`);
  const { token } = await signIn(page, 'e2e.sales1', `/leads/${leadId}`);
  await followUp(page, token);
  const detail = await api(page, token, `/api/v1/leads/${leadId}`);
  expect(detail.activities).toHaveLength(1);
  expect(detail.activities[0].photoKeys).toHaveLength(1);
  expect(detail.lead.statusClassCode).toBe('PENDING');
  const url = detail.activities[0].photoUrls[0];
  expect((await page.request.get(url)).status()).toBe(200);
  const plain = new URL(url); plain.search = '';
  expect((await page.request.get(plain.toString())).status()).toBe(403);
  await page.getByPlaceholder('Tulis catatan atau arahan coaching...').fill('E2E coaching');
  const commentSaved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/comments'));
  await page.getByRole('button', { name: /Kirim Komentar/ }).click();
  expect((await commentSaved).status()).toBe(200);
  await expect(page.getByText('E2E coaching', { exact: true })).toBeVisible();
  let reads = 0;
  await page.route(`**/api/v1/leads/${leadId}`, async route => {
    if (route.request().method() !== 'GET') return route.continue();
    reads++;
    if (reads !== 1) return route.continue();
    const original = await route.fetch();
    const body = await original.json();
    function expire(value: any): any {
      if (typeof value === 'string' && value.includes('X-Amz-Signature=')) {
        const u = new URL(value); u.searchParams.set('X-Amz-Signature', 'expired-test-signature'); return u.toString();
      }
      if (Array.isArray(value)) return value.map(expire);
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expire(v)]));
      return value;
    }
    await route.fulfill({ response: original, json: expire(body) });
  });
  await page.reload();
  await expect.poll(() => reads).toBeGreaterThanOrEqual(2);
  await expect.poll(() => page.locator('img').evaluateAll(images => images.some(img => img.src.includes('X-Amz-Signature=') && img.complete && img.naturalWidth > 0))).toBe(true);
});

test('overdue leads reject follow-up without recording an activity', async ({ page }) => {
  const { token } = await signIn(page, 'e2e.sales1', `/leads/${leadId}`);
  const master = await api(page, token, '/api/v1/master');
  const response = await page.request.post(`/api/v1/leads/${leadId}/follow-up`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      activityType: master.activities.find((x: any) => x.code === 'CALL').id,
      activityResult: master.activityResults.find((x: any) => x.code === 'HUBUNGI_LAGI_NANTI').id,
      remarks: 'Overdue follow-up must be rejected',
    },
  });
  expect(response.status()).toBe(409);
  expect((await api(page, token, `/api/v1/leads/${leadId}`)).activities).toHaveLength(0);
});

test('supervisor reassigns within scope and HQ dashboard avoids per-member lead requests', async ({ page }) => {
  let downlineRequests = 0;
  page.on('request', request => { if (/\/team\/[^/]+\/leads/.test(request.url())) downlineRequests++; });
  const { token } = await signIn(page, 'e2e.hq');
  await expect(page.getByRole('img', { name: 'Donut Status Pipeline', exact: true })).toBeVisible();
  expect(downlineRequests).toBe(0);
  expect((await api(page, token, '/api/v1/leads?scope=team')).length).toBe(1);
  await signIn(page, 'e2e.head', `/leads/${leadId}`);
  await page.getByRole('button', { name: 'Pindahkan Lead', exact: true }).click();
  const form = page.locator('form').filter({ hasText: 'Pindahkan Lead ke RM Lain' });
  await form.locator('select').selectOption(sales2);
  await form.locator('textarea').fill('E2E pemindahan');
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/reassign'));
  await form.getByRole('button', { name: 'Pindahkan Lead', exact: true }).click();
  expect((await saved).status()).toBe(200);
  const detail = await api(page, token, `/api/v1/leads/${leadId}`);
  expect(detail.lead.ownerUserId).toBe(sales2);
  expect(detail.events.some((event: any) => event.eventTypeCode === 'LEAD_REASSIGNED')).toBe(true);
});

test('attendance is persisted by API and restored after reload', async ({ page }) => {
  stack.sql(`DELETE FROM attendance WHERE user_id='${sales1}';`);
  const { token } = await signIn(page);
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/attendance/check-in'));
  await page.getByRole('button', { name: 'Check-In Masuk (WFO)', exact: true }).click();
  expect((await saved).status()).toBe(200);
  expect((await api(page, token, '/api/v1/attendance/today')).checkedIn).toBe(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Check-In Masuk (WFO)', exact: true })).toHaveCount(0);
});

test('leave approval follows canApprove, HQ monitors, and direct supervisor approval updates attendance', async ({ page }) => {
  const { token } = await signIn(page, 'e2e.sales1', '/my-leaves');
  await page.getByPlaceholder('Tuliskan keterangan cuti atau izin untuk Supervisor...').fill('E2E izin hari ini');
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/leaves'));
  await page.getByRole('button', { name: 'Kirim Pengajuan Cuti', exact: true }).click();
  expect((await saved).status()).toBe(200);
  await signIn(page, 'e2e.hq', '/leave-requests');
  await expect(page.getByText('Mode Monitoring (Bukan Approver Langsung)', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Setujui', exact: true })).toHaveCount(0);
  await signIn(page, 'e2e.head', '/leave-requests');
  const decided = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/decision'));
  await page.getByRole('button', { name: 'Setujui', exact: true }).click();
  expect((await decided).status()).toBe(200);
  expect((await api(page, token, '/api/v1/attendance/today')).workModeCode).toBe('CUTI');
});

test('report button downloads a real XLSX', async ({ page }) => {
  await signIn(page, 'e2e.head');
  await page.getByRole('button', { name: 'Team Leads Report', exact: true }).first().click();
  await expect(page).toHaveURL(/\/reports\/team-leads$/);
  await page.getByLabel('Rentang tanggal', { exact: true }).selectOption('all');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Excel (.xlsx)', exact: true }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  const buffer = await readFile((await file.path())!);
  expect(buffer.subarray(0, 2).toString()).toBe('PK');
});

test('missing Own Lead master is explained before a write, and oversized photos are rejected locally', async ({ page }) => {
  await page.route('**/api/v1/master', async route => {
    const response = await route.fetch(); const data = await response.json();
    data.leadTypes = data.leadTypes.filter((x: any) => x.code !== 'OWN_LEAD');
    await route.fulfill({ response, json: data });
  });
  const { token } = await signIn(page, 'e2e.sales1', '/my-leads/new');
  await expect(page.getByText('Master Own Lead belum tersedia. Jalankan seed master sebelum membuat lead.', { exact: true })).toBeVisible();
  await page.unroute('**/api/v1/master');
  stack.sql(`UPDATE leads SET due_date=CURRENT_DATE+7 WHERE id='${leadId}';`);
  await page.goto(`/leads/${leadId}`);
  const master = await api(page, token, '/api/v1/master');
  await page.locator('form').filter({ hasText: 'LATEST FOLLOW UP DATA' }).locator('select').nth(0)
    .selectOption(master.activities.find((x: any) => x.code === 'VISIT').activityId);
  await page.locator('input[type=file]').setInputFiles({ name: 'too-large.png', mimeType: 'image/png', buffer: Buffer.alloc(6 * 1024 * 1024 + 1) });
  await expect(page.getByText('Pilih foto gambar yang didukung, maksimal 6 MB; SVG tidak didukung.', { exact: true })).toBeVisible();
});

test('API failure is shown without disguising it as an empty list, and conflict is not retried', async ({ page }) => {
  const { token } = await signIn(page, 'e2e.head', `/leads/${leadId}`);
  let posts = 0;
  await page.route('**/api/v1/leads/*/reassign', route => {
    posts++; return route.fulfill({ status: 409, json: { message: 'Data telah berubah, muat ulang.' } });
  });
  await page.getByRole('button', { name: 'Pindahkan Lead', exact: true }).click();
  const form = page.locator('form').filter({ hasText: 'Pindahkan Lead ke RM Lain' });
  await form.locator('select').selectOption(sales2);
  await form.getByRole('button', { name: 'Pindahkan Lead', exact: true }).click();
  await expect(form.getByText('Data telah berubah, muat ulang.', { exact: true })).toBeVisible();
  expect(posts).toBe(1);
  expect((await api(page, token, `/api/v1/leads/${leadId}`)).lead.ownerUserId).toBe(sales1);
  const dialogs: string[] = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  await page.route('**/api/v1/leads?*', route => route.fulfill({ status: 500, json: { message: 'Kegagalan server pengujian' } }));
  await page.goto('/my-leads');
  await expect.poll(() => dialogs.includes('Kegagalan server pengujian')).toBe(true);
});
