import {expect, test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {maskToNifti} from '../../src/engine/export.js';
import {sphereMask, REF_SIZE, maskCount} from '../../src/engine/grid.js';
import {readNifti} from '../../src/engine/nifti.js';

test.use({locale: 'en-US'});
const button = (page, name) => page.getByRole('button', {name, exact: true});

for (const opening of [true, false])
  test(
    'an interrupted ' +
      (opening ? 'opening' : 'full') +
      ' template or secondary atlas can be reloaded without losing focus',
    async ({page, context}) => {
      let t1 = 0,
        atlas = 0;
      await context.route(opening ? '**/v5/template/t1-1mm-opening.bin.gz' : '**/v5/template/t1-1mm.bin.gz', route =>
        ++t1 === 1 ? route.fulfill({status: 404, body: 'unavailable'}) : route.continue(),
      );
      await context.route('**/v5/atlas/aal3.bin.gz', route =>
        ++atlas === 1 ? route.fulfill({status: 404, body: 'unavailable'}) : route.continue(),
      );
      await page.goto(opening ? '/' : '/#c=-38,-22,56&f=r~dk~23');
      await expect(page.locator('.data-warning')).toContainText('T1');
      await expect(page.locator('.focus-title')).toHaveText('Left Precentral gyrus');
      await expect.poll(() => atlas).toBe(1);
      await expect(page.locator('.conc-toggle')).toHaveAttribute('aria-busy', 'false');
      await button(page, 'Try again').first().click();
      await expect(page.locator('.data-warning')).toHaveCount(0);
      await expect(page.locator('.conc')).toContainText('Precentral_L');
      expect(t1).toBe(2);
      expect(atlas).toBe(2);
      await expect(page.locator('.focus-title')).toHaveText('Left Precentral gyrus');
    },
  );

test('a small signed map retains its cutoff, and a thresholded mask exports exactly its voxels', async ({page}) => {
  const bytes = Buffer.alloc(352 + 4 * REF_SIZE);
  Buffer.from(
    await maskToNifti(sphereMask([0, 0, 0], 6))
      .slice(0, 352)
      .arrayBuffer(),
  ).copy(bytes);
  bytes.writeInt16LE(16, 70);
  bytes.writeInt16LE(32, 72);
  bytes.writeFloatLE(-0.01, 352 + 372873 * 4);
  bytes.writeFloatLE(0.009, 352 + 372874 * 4);
  await page.goto('/');
  await page
    .locator('input[accept*=".nii"]')
    .setInputFiles({name: 'signed.nii', mimeType: 'application/octet-stream', buffer: bytes});
  const dialog = page.getByRole('dialog');
  const accept = async () => {
    await dialog.getByRole('checkbox').check();
    await button(dialog, 'Add to workspace').click();
    await expect(dialog).toHaveCount(0);
  };
  await accept();
  const slider = page.getByLabel('Display threshold', {exact: true});
  expect(Number(await slider.inputValue())).toBeCloseTo(0.003, 4);
  await page.locator('.make-mask summary').click();
  await page.locator('.make-mask select').selectOption('negative');
  await button(page, 'Create ROI').click();
  await accept();
  await expect(page.locator('.focus-title')).toContainText('signed');
  const ready = page.waitForEvent('download');
  await page.getByTitle('Download mask as NIfTI').click();
  const file = await readFile(await (await ready).path());
  const image = await readNifti(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  expect(maskCount(image.data)).toBe(1);
  expect(image.data[372873]).toBe(1);
  expect(image.data[372874]).toBe(0);
});

test('4.x public records, old result links and project reader remain independently reachable', async ({page}) => {
  await page.goto('/results/index.en.html');
  await expect(page.locator('body')).toContainText('identity decoding in right FFA');
  await page.goto('/?result=axelrod2015-rffa&version=2026-10-30.1&lang=en');
  await expect(page).toHaveURL(/classic\/\?result=axelrod2015-rffa/);
  await expect(page.locator('body')).toContainText('Bonferroni');
  await page.goto('/classic/?lang=zh');
  await expect(page.getByRole('button', {name: '项目与视图'})).toBeVisible();
});
test('late atlas labels do not move the literature control between pointer down and up', async ({page, context}) => {
  let release;
  const gate = new Promise(resolve => {
    release = resolve;
  });
  await context.route('**/atlas/jhu-tracts.bin.gz', async route => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/#f=p~9405692');
    const scope = page.locator('.scope-line');
    await expect(scope).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await scope.boundingBox();
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    release();
    await expect(page.locator('.conc-toggle')).toHaveAttribute('aria-busy', 'false');
    const after = await scope.boundingBox();
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    await page.mouse.up();
    await expect(page.getByRole('dialog', {name: 'Literature coordinates'})).toBeVisible();
  } finally {
    release();
  }
});
