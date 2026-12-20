import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const url = 'http://127.0.0.1:4200';

test('single-user MVP opens directly and persists edits', { timeout: 120_000 }, async t => {
  const frontend = spawn(process.execPath, [
    'node_modules/@angular/cli/bin/ng.js', 'serve', '--host', '127.0.0.1', '--port', '4200',
  ], { stdio: 'inherit' });

  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      if (frontend.exitCode !== null) throw new Error('Angular exited before the demo.');
      ready = await fetch(url).then(response => response.ok, () => false);
      if (ready) break;
      await wait(500);
    }
    assert.ok(ready, 'Angular served the demo page');
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 375, height: 850 } });
    const prefix = randomUUID();
    await page.goto(url);
    await page.getByRole('heading', { name: 'Your tasks' }).waitFor();
    assert.equal(await page.locator('input[type=password]').count(), 0);

    const title = page.getByRole('textbox', { name: 'Title', exact: true });
    const add = page.getByRole('button', { name: 'Add task', exact: true });
    await title.fill(prefix + ' File TAX return');
    await page.getByLabel('Due date', { exact: true }).fill('2000-01-01');
    await page.getByLabel('Importance', { exact: true }).selectOption('HIGH');
    assert.equal(await add.getAttribute('data-slot'), 'button');
    await add.click();

    const card = page.getByRole('listitem').filter({ hasText: prefix + ' File TAX return' });
    await card.getByText('Suggested High – overdue, importance high').waitFor();
    await card.getByLabel('Priority for ' + prefix + ' File TAX return', { exact: true }).selectOption('LOW');
    await card.getByText('Set manually', { exact: true }).waitFor();
    await page.reload();
    await card.getByText('Set manually', { exact: true }).waitFor();
    assert.equal(await card.getByText('Low', { exact: true }).count(), 1);
    await card.getByRole('button', { name: 'Edit', exact: true }).click();
    await title.fill(prefix + ' File TAX forms');
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();

    const edited = page.getByRole('listitem').filter({ hasText: prefix + ' File TAX forms' });
    await edited.getByText('Set manually', { exact: true }).waitFor();
    await edited.getByLabel('Priority for ' + prefix + ' File TAX forms', { exact: true }).selectOption('');
    await edited.getByText('Set manually', { exact: true }).waitFor({ state: 'hidden' });
    await edited.getByRole('button', { name: 'Mark done', exact: true }).click();
    await edited.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Undo completion' }).click();
    await edited.waitFor();

    await page.getByRole('searchbox', { name: 'Search titles' }).fill(prefix + ' absent');
    await page.getByRole('heading', { name: 'No matching tasks' }).waitFor();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await edited.waitFor();
    assert.equal(await page.getByRole('searchbox').inputValue(), '');
    await page.getByRole('searchbox', { name: 'Search titles' }).fill('tax');
    await edited.waitFor();
    await page.getByLabel('Priority', { exact: true }).selectOption('HIGH');
    await edited.waitFor();

    await edited.getByRole('button', { name: 'Delete', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await edited.waitFor();
    await page.reload();
    await edited.waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

    await edited.getByRole('button', { name: 'Delete', exact: true }).click();
    await dialog.getByRole('button', { name: 'Delete task', exact: true }).click();
    await edited.waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('[aria-busy="false"]').waitFor({ state: 'attached' });
    assert.equal(await edited.count(), 0);
    if (!process.env.MVP_BENCHMARK) return;
    const timing = await measureLargeList(page);
    t.diagnostic(`500 tasks: API p95 ${timing.apiP95.toFixed(0)} ms, browser ${timing.browserMs.toFixed(0)} ms`);
  } finally {
    await browser?.close();
    frontend.kill();
  }
});


async function measureLargeList(page) {
  const config = JSON.parse(await readFile('public/runtime-config.json', 'utf8'));
  const prefix = 'benchmark-' + randomUUID();
  const sql = statement => execFileSync('docker', [
    'exec', 'supabase_db_smart-task-manager-mvp', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', statement,
  ]);
  sql(`INSERT INTO public.tasks(title) SELECT '${prefix}-' || n FROM generate_series(1,500) n`);
  try {
    const timings = [];
    for (let index = 0; index < 21; index++) {
      const start = performance.now();
      const response = await fetch(config.url + '/functions/v1/task-api/tasks', {
        headers: { 'X-Time-Zone': 'UTC' },
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).items.length, 500);
      if (index !== 0) timings.push(performance.now() - start);
    }
    timings.sort((a, b) => a - b);
    const apiP95 = timings[Math.ceil(timings.length * .95) - 1];

    // Start the timer immediately before the same refresh triggered by returning to the tab.
    const started = await page.evaluate(() => {
      const start = performance.now();
      window.dispatchEvent(new Event('focus'));
      return start;
    });
    await page.waitForFunction(() => document.querySelectorAll('ul.tasks > li').length === 500);
    const browserMs = await page.evaluate(start => performance.now() - start, started);
    return { apiP95, browserMs };
  } finally {
    sql(`DELETE FROM public.tasks WHERE left(title, ${prefix.length}) = '${prefix}'`);
  }
}
