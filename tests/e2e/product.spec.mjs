import {expect, test} from '@playwright/test';
import {AxeBuilder} from '@axe-core/playwright';
import {readFile} from 'node:fs/promises';

test.use({locale: 'en-US'});
const button = (page, name) => page.getByRole('button', {name, exact: true});

test('unplaced sources stay readable, without computed labels or markers until explicitly requested', async ({
  page,
}) => {
  await page.goto('/#f=p~9405692');
  await expect(page.locator('.source-info')).toContainText('Space unknown');
  await expect(page.locator('.peak-table button').first()).toBeDisabled();
  await expect(page.locator('.layer .layer-name.is-static em')).toHaveCount(0);
  await page.locator('.scope-line').click();
  await page.getByRole('button', {name: /Exploratory estimate/}).click();
  await expect(page.locator('.peak-table button').first()).toBeEnabled();
  await expect(page.locator('.source-info')).toContainText('treated as MNI');
  await expect(page).toHaveURL(/scope=explore/);
  await page.locator('.scope-line').click();
  await page.getByRole('button', {name: /Reported space/}).click();
  await expect(page.locator('.peak-table button').first()).toBeDisabled();
  await expect(page).not.toHaveURL(/scope=explore/);
});

test('search, original tables and a private evidence record round-trip without disclosure in the link', async ({
  page,
  browser,
}) => {
  test.setTimeout(130000);
  await page.goto('/?lang=zh');
  const search = page.getByRole('combobox', {name: '搜脑区、坐标、论文或功能词'});
  await search.fill('10.1371/journal.pone.0117126');
  await page.getByRole('option', {name: /右侧 FFA/}).click();
  await expect(page.getByRole('link', {name: '原表 1'})).toHaveAttribute(
    'href',
    'https://doi.org/10.1371/journal.pone.0117126.t001',
  );
  await expect(page.getByRole('link', {name: /查看固定版/})).toHaveAttribute(
    'href',
    /results\/axelrod2015-rffa\/2026-10-30.1\/index.html/,
  );
  await page.locator('summary').filter({hasText: '我的笔记'}).click();
  await page.getByLabel('我的笔记', {exact: true}).fill('PRIVATE-OBSERVATION');
  await button(page, '记录证据').click();
  await page.getByLabel('方法', {exact: true}).fill('fMRI');
  await page.getByLabel(/出处（表号/).fill('Table 1');
  await page.getByLabel('发现与局限', {exact: true}).fill('PRIVATE-SOURCE');
  await button(page, '保存记录').click();
  await expect(page.locator('.entry')).toContainText('PRIVATE-SOURCE');
  await expect(page).toHaveURL(/f=e~axelrod2015-rffa/);
  const url = page.url();
  expect(url).not.toContain('PRIVATE');
  await button(page, '项目与分享').click();
  const pending = page.waitForEvent('download');
  await button(page, '下载完整项目').click();
  const project = await readFile(await (await pending).path());
  const peer = await browser.newPage({locale: 'en-US'});
  try {
    await peer.goto(url);
    await peer.locator('summary').filter({hasText: '我的笔记'}).click();
    await expect(peer.getByLabel('我的笔记', {exact: true})).toHaveValue('');
    await expect(peer.locator('.entry')).toHaveCount(0);
    await button(peer, '项目与分享').click();
    await peer
      .getByRole('dialog')
      .locator('input[type=file]')
      .setInputFiles({name: 'project.neuroatlas', mimeType: 'application/octet-stream', buffer: project});
    await button(peer, '确认打开').click();
    await expect(peer.getByRole('dialog')).toHaveCount(0);
    await peer.locator('summary').filter({hasText: '我的笔记'}).click();
    await expect(peer.getByLabel('我的笔记', {exact: true})).toHaveValue('PRIVATE-OBSERVATION');
    await expect(peer.locator('.entry')).toContainText('PRIVATE-SOURCE');
  } finally {
    await peer.close();
  }
});

test('guide goes from question to evidence, coordinates and real metric pairs', async ({page}) => {
  test.setTimeout(130000);
  await page.goto('/');
  await button(page, 'Explore').click();
  await page.getByRole('button', {name: /Where is the left precentral/}).click();
  await expect(page.locator('.note-evidence a').first()).toBeVisible();
  await button(page, 'Explore').click();
  await page.getByRole('button', {name: /Which papers report peaks/}).click();
  await expect(page.locator('.focus-title')).toHaveText('Left Hippocampus');
  await page.locator('.paper').first().click();
  const point = page.locator('.peak-table button').first();
  await point.click();
  await expect(point).toHaveAttribute('aria-current', 'location');
  await button(page, 'Explore').click();
  await page.getByRole('button', {name: /How much do the precentral/}).click();
  await expect(page.locator('.matrix')).toContainText('BA4a');
  const csv = page.waitForEvent('download');
  await button(page, 'CSV').click();
  const row = (await readFile(await (await csv).path(), 'utf8')).split('\n')[1];
  expect(row).toContain('r:dk:23');
  expect(row).toContain('r:juelich:47');
  const values = row.split(',').slice(-4).map(Number);
  expect(values[0]).toBeGreaterThan(0);
  expect(values[1]).toBe(values[0] * 8);
  expect(values[2]).toBeGreaterThan(values[3]);
  await button(page, 'Locate intersection in slices').click();
  await expect(page.locator('.intersection-color')).toBeVisible();
  await expect(page).toHaveURL(/pair=0,1/);
  await page.locator('.slice-frame').last().press('PageUp');
  await expect(page.locator('.intersection-color')).toBeVisible();
  await page.reload();
  await expect(page.locator('.intersection-color')).toBeVisible();
  await button(page, 'Hide intersection').click();
  await expect(page.locator('.intersection-color')).toHaveCount(0);
});

test('WebGL loss at startup keeps all three slice panels and ROI search usable', async ({page}) => {
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type.startsWith('webgl')) return null;
      return context.call(this, type, ...rest);
    };
  });
  await page.goto('/');
  await expect(page.getByText(/3D unavailable/)).toBeVisible();
  await expect(page.locator('.slice-frame canvas')).toHaveCount(3);
  await page.getByRole('combobox', {name: /Search regions/}).fill('-24 -4 -20');
  await page.getByRole('option').first().click();
  await expect(page.locator('.conc')).toContainText('Left Amygdala');
  await expect(page.locator('.term-row').first()).toBeVisible();
});

test('keyboard and accessibility checks on the main work surfaces', async ({page}) => {
  test.setTimeout(150000);
  const audit = async () => {
    const report = await new AxeBuilder({page})
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(report.violations.map(x => ({rule: x.id, targets: x.nodes.map(n => n.target)}))).toEqual([]);
  };
  await page.goto('/');
  await expect(page.locator('.term-row').first()).toBeVisible();
  await audit();
  await button(page, 'Explore').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('dialog').getByRole('button').last()).toBeFocused();
  await audit();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Explore')).toBeFocused();
  await page.getByRole('tab', {name: 'Function'}).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', {name: 'Papers'})).toHaveAttribute('aria-selected', 'true');
  await page.locator('.paper').first().click();
  await expect(page.locator('.peak-table')).toBeVisible();
  await audit();
  await button(page, 'Project & sharing').click();
  await audit();
});

test('mobile keeps the selected region visible and a returning drag never selects another ROI', async ({
  browserName,
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    locale: 'en-US',
    hasTouch: true,
    isMobile: browserName !== 'firefox',
    viewport: {width: 390, height: 844},
  });
  const page = await context.newPage();
  try {
    let litRequests = 0;
    page.on('request', r => {
      if (r.url().includes('/data/v5/lit/')) litRequests++;
    });
    await page.goto('/');
    await expect(page.locator('.brain-host.is-ready canvas')).toBeVisible();
    const open = page.locator('.sheet-tabs button').last();
    await expect(open).toContainText('Left Precentral gyrus');
    expect(litRequests).toBe(0);
    await expect(page.locator('.slice-frame')).toHaveCount(1);
    await page.locator('.plane-tabs button').first().tap();
    await expect(page.locator('.slice-tag')).toContainText('Sagittal');
    const center = await page.locator('.brain-host').boundingBox();
    const x = Math.round(center.x + center.width * 0.36),
      y = Math.round(center.y + center.height * 0.49);
    const before = await page.getByLabel('x (mm)', {exact: true}).inputValue();
    if (browserName === 'chromium') {
      const cdp = await context.newCDPSession(page);
      const send = (type, pts) =>
        cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(([x, y], id) => ({x, y, id: id + 1}))});
      await send('touchStart', [[x, y]]);
      await send('touchMove', [[x + 45, y]]);
      await send('touchMove', [[x, y]]);
      await send('touchEnd', []);
    } else {
      // Non-CDP engines exercise the same pointer tracker with a mouse
      // trajectory. A real touchscreen tap below is the positive control.
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 45, y);
      await page.mouse.move(x, y);
      await page.mouse.up();
    }
    await expect(open).toContainText('Left Precentral gyrus');
    await expect(page.getByLabel('x (mm)', {exact: true})).toHaveValue(before);
    await page.touchscreen.tap(x, y);
    await expect(page.getByLabel('x (mm)', {exact: true})).not.toHaveValue(before);
    await open.tap();
    await expect(page.locator('.focus-title')).toBeInViewport();
    await expect(page.locator('.brain-host canvas')).toBeInViewport({ratio: 0.95});
    await expect(page.getByRole('tab', {name: 'Papers'})).toBeInViewport();
    await expect.poll(() => litRequests).toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});
