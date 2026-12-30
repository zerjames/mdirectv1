import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import stack from './stack.cjs';
import { leadId, prepare, sales1, signIn } from './helpers';

test('desktop and mobile preserve the imported mdirectv3 design', async ({ browser, request }, testInfo) => {
  test.setTimeout(360_000);
  stack.reset();
  const referenceOrigin = 'http://127.0.0.1:33101';
  const assets = (html: string) => [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
    .map(match => match[1]).sort();
  const [referenceHtml, currentHtml] = await Promise.all(
    [referenceOrigin, stack.baseURL].map(async origin => (await request.get(origin)).text())
  );
  const referenceAssets = assets(referenceHtml);
  expect(referenceAssets.length).toBeGreaterThan(0);
  expect(assets(currentHtml)).toEqual(referenceAssets);
  for (const asset of referenceAssets) {
    const responses = await Promise.all([referenceOrigin, stack.baseURL].map(origin => request.get(origin + asset)));
    for (const response of responses) expect(response.ok()).toBe(true);
    const [reference, current] = await Promise.all(responses.map(response => response.body()));
    expect(current, `Compiled upstream asset changed: ${asset}`).toEqual(reference);
  }
  const cases = [
    ['', '/'],
    ['e2e.sales1', '/dashboard'], ['e2e.sales1', '/my-leads'],
    ['e2e.sales1', '/my-leads/new'], ['e2e.sales1', `/leads/${leadId}`], ['e2e.sales1', '/my-leaves'],
    ['e2e.head', '/dashboard'], ['e2e.head', '/monitoring-team'],
    ['e2e.head', `/monitoring-team/${sales1}`], ['e2e.head', `/leads/${leadId}`], ['e2e.head', '/leave-requests'],
    ['e2e.hq', '/dashboard'], ['e2e.hq', '/monitoring-team'], ['e2e.hq', '/leave-requests'],
    ['e2e.sales1', '/reports/leads'], ['e2e.head', '/reports/team-leads'], ['e2e.sales1', '/profile'],
  ];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    for (const [account, route] of cases) {
      const shots: Buffer[] = [];
      for (const origin of [referenceOrigin, stack.baseURL]) {
        const context = await browser.newContext({ viewport, timezoneId: 'Asia/Jakarta', locale: 'id-ID' });
        const page = await context.newPage();
        await prepare(page);
        if (account) await signIn(page, account, route, origin);
        else { await page.goto(origin); await page.waitForLoadState('networkidle'); }
        shots.push(await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', mask: [page.locator('input[type=password]')] }));
        const token = await page.evaluate(() => localStorage.getItem('mdirect_jwt'));
        if (token) await page.request.post(origin + '/api/v1/auth/logout', { headers: { Authorization: `Bearer ${token}` } });
        await context.close();
      }
      const name = `${viewport.width}-${account || 'login'}-${route.replaceAll('/', '_')}.png`;
      const baseline = testInfo.snapshotPath(name);
      await mkdir(dirname(baseline), { recursive: true });
      // Reference pixels always come from the pinned upstream UI, never from the merged app.
      await writeFile(baseline, shots[0]);
      // Identical bundles still produce up to 131 differing native-text pixels on Windows Edge.
      expect.soft(shots[1], `Visual difference against mdirectv3: ${name}`)
        .toMatchSnapshot(name, { threshold: 0.2, maxDiffPixels: 150 });
    }
  }
});
