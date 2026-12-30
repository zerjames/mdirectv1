import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import stack from './stack.cjs';
import { leadId, prepare, sales1, signIn } from './helpers';

test('desktop and mobile preserve the imported mdirectv3 design', async ({ browser }, testInfo) => {
  test.setTimeout(360_000);
  stack.reset();
  const cases = [
    ['', '/'],
    ['e2e.sales1', '/dashboard'], ['e2e.sales1', '/my-leads'],
    ['e2e.sales1', '/my-leads/new'], ['e2e.sales1', `/leads/${leadId}`], ['e2e.sales1', '/my-leaves'],
    ['e2e.head', '/dashboard'], ['e2e.head', '/monitoring-team'],
    ['e2e.head', `/monitoring-team/${sales1}`], ['e2e.head', `/leads/${leadId}`], ['e2e.head', '/leave-requests'],
    ['e2e.hq', '/dashboard'], ['e2e.hq', '/monitoring-team'], ['e2e.hq', '/leave-requests'],
    ['e2e.sales1', '/reports/leads'], ['e2e.head', '/reports/team-leads'], ['e2e.sales1', '/profile'],
  ];
  const failures: string[] = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    for (const [account, route] of cases) {
      const shots: Buffer[] = [];
      for (const origin of ['http://127.0.0.1:33101', stack.baseURL]) {
        const context = await browser.newContext({ viewport, timezoneId: 'Asia/Jakarta', locale: 'id-ID' });
        const page = await context.newPage();
        await prepare(page);
        if (account) await signIn(page, account, route, origin);
        else { await page.goto(origin); await page.waitForLoadState('networkidle'); }
        await page.evaluate(() => {
          // Only the explicitly approved text corrections are normalized; structure/styles remain visible.
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            node.nodeValue = (node.nodeValue || '')
              .replace(/Akun Uji Coba Lokal \((Demo 36-Tabel|Data Lokal)\)/g, 'Akun Uji Coba Lokal (Data Lokal)')
              .replace(/Pass: 010101|Isi password/g, 'Isi password')
              .replace(/Next Action Date \((Wajib untuk status Pending|Opsional)\)/g, 'Next Action Date (Opsional)')
              .replace(/maks\. [56] MB/g, 'maks. 6 MB');
          }
        });
        shots.push(await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', mask: [page.locator('input[type=password]')] }));
        const token = await page.evaluate(() => localStorage.getItem('mdirect_jwt'));
        if (token) await page.request.post(origin + '/api/v1/auth/logout', { headers: { Authorization: `Bearer ${token}` } });
        await context.close();
      }
      const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
      if (hash(shots[0]) !== hash(shots[1])) {
        const name = `${viewport.width}-${account || 'login'}-${route.replaceAll('/', '_')}`;
        failures.push(name);
        await testInfo.attach(name + '-before', { body: shots[0], contentType: 'image/png' });
        await testInfo.attach(name + '-after', { body: shots[1], contentType: 'image/png' });
        await require('node:fs/promises').writeFile(testInfo.outputPath(name + '-before.png'), shots[0]);
        await require('node:fs/promises').writeFile(testInfo.outputPath(name + '-after.png'), shots[1]);
      }
    }
  }
  expect(failures, 'Unexpected visual differences against mdirectv3 commit 1ec5662').toEqual([]);
});
