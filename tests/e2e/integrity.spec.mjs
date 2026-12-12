import {test, expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {maskToNifti} from '../../src/engine/export.js';
import {sphereMask, maskCount} from '../../src/engine/grid.js';
import {readNifti} from '../../src/engine/nifti.js';

test.use({locale: 'en-US'});
const button = (page, name) => page.getByRole('button', {name, exact: true});
const file = async (code = 4, radius = 12) => {
  const buffer = Buffer.from(await maskToNifti(sphereMask([-24, -4, -20], radius)).arrayBuffer());
  buffer.writeInt16LE(code, 254);
  return {name: 'test-private.nii', mimeType: 'application/octet-stream', buffer};
};
async function download(page, locator) {
  const pending = page.waitForEvent('download');
  await locator.click();
  const item = await pending;
  return readFile(await item.path());
}
async function importTest(page, code = 4) {
  await page.locator('input[accept*=".nii"]').setInputFiles(await file(code));
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('canvas')).toBeVisible();
  return dialog;
}
async function openProject(page, buffer) {
  await button(page, 'Project & sharing').click();
  const dialog = page.getByRole('dialog');
  await dialog
    .locator('input[type=file]')
    .setInputFiles({name: 'test.neuroatlas', mimeType: 'application/octet-stream', buffer});
  return dialog;
}
test('AAL3 small ROI exports 7 native voxels and never overlaps a sibling label', async ({page}) => {
  await page.goto('/#c=4,-11,-5&l=aal3~f~85&a=aal3&f=r~aal3~134&p=r~aal3~134,r~aal3~132');
  await expect(page.getByText(/No voxels survive on the 2 mm query grid/)).toBeVisible();
  const bytes = await download(page, page.getByTitle('Download mask as NIfTI'));
  const image = await readNifti(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  expect(maskCount(image.data)).toBe(7);
  expect(image.shape).toEqual([181, 217, 181]);
  await page.getByLabel('Inspect').getByRole('button', {name: 'Compare 2 ROIs'}).click();
  await expect(page.locator('.pairs tbody td').first()).toHaveText('0 mm³');
  await expect(page.locator('.matrix tbody td').nth(1)).toHaveText('0.00');
  await button(page, 'Keep result').click();
  await page.getByLabel('Comparison grid').selectOption('2');
  await expect(page.getByText(/An ROI vanished/)).toBeVisible();
  await expect(page.locator('.matrix tbody td').nth(1)).toHaveText('—');
  await button(page, 'Keep result').click();
  await expect(page.getByText(/Original result/)).toBeVisible();
  await expect(page.getByText(/Recalculated/)).toBeVisible();
  const csv = await download(page, button(page, 'CSV'));
  expect(csv.toString()).toContain('shared_mm3,dice,jaccard');
});
test('scanner space stays in preview, retry and cancellation leave the current selection intact', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('.focus-title')).toContainText('Left Precentral');
  const dialog = await importTest(page, 1);
  await expect(dialog.getByText(/Native preview only/)).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await expect(dialog.getByRole('button', {name: 'Add to workspace'})).toHaveCount(0);
  await button(dialog, 'Cancel').click();
  await expect(page.locator('.focus-title')).toContainText('Left Precentral');
  await importTest(page, 1);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.layer')).not.toContainText(['test-private']);
});
test('same mask and study count reopen in an isolated session, with an explicit local-only link', async ({
  page,
  browser,
}) => {
  // Two separate page boots, asset validation, two file loads and a rejected
  // truncated project. Keep each individual assertion on its original budget.
  test.setTimeout(180000);
  await page.goto('/#scope=explore&c=-40,-4,44&f=r~dk~23');
  const dialog = await importTest(page);
  await dialog.getByRole('checkbox').check();
  await button(dialog, 'Add to workspace').click();
  await expect(page.locator('.focus-title')).toHaveText('test-private');
  await expect(page.getByText(/2,159 studies/)).toBeVisible();
  await expect(page).toHaveURL(/#local=1$/);
  await button(page, 'Copy a link to this view').click();
  await expect(dialog.getByText(/public link cannot restore/i)).toBeVisible();
  await dialog.getByLabel('View name').fill('With mask');
  await button(dialog, 'Save current view').click();
  await expect(dialog.getByText('With mask')).toBeVisible();
  const project = await download(page, button(dialog, 'Download project'));
  const peer = await browser.newPage({locale: 'en-US'});
  try {
    await peer.goto(page.url());
    await expect(peer.getByText(/This view needs local files/)).toBeVisible();
    await expect(peer.getByText(/Sphere of radius/)).toHaveCount(0);
    await button(peer, 'Explore built-in atlases').click();
    const restore = await openProject(peer, project);
    await button(restore, 'Open this project').click();
    await expect(peer.locator('.focus-title')).toHaveText('test-private');
    await expect(peer.getByText(/2,159 studies/)).toBeVisible();
    await button(peer, 'Project & sharing').click();
    await button(restore, 'With mask').click();
    await expect(peer.locator('.focus-title')).toHaveText('test-private');
    const bad = await openProject(peer, project.subarray(0, -12));
    await expect(bad.getByRole('alert')).toBeVisible();
    await peer.keyboard.press('Escape');
    await expect(peer.locator('.focus-title')).toHaveText('test-private');
  } finally {
    await peer.close();
  }
});
test('the map threshold, opacity, active atlas and selected rows survive a shared link', async ({
  page,
  context,
  browserName,
}) => {
  await page.goto('/#c=-40,-4,44&l=dk~f~85,yeo7~o~100&a=dk&f=t~motor&scope=explore');
  const slider = page.getByLabel('Display threshold', {exact: true});
  await slider.fill('20');
  await page.getByLabel('Opacity: motor').fill('0.68');
  const rows = page.locator('.overlap-table tbody');
  await expect(rows).toContainText('Left Superior frontal');
  const expected = await rows.locator('th,td').allInnerTexts();
  expect(expected).toEqual(['Left Superior frontal gyrus', '1%', '22.3']);
  await expect(page).toHaveURL(/o=2~20~0.68~1/);
  let url = page.url();
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await button(page, 'Copy a link to this view').click();
    await expect(page.getByRole('status').filter({hasText: 'Copied'})).toBeVisible();
    url = await page.evaluate(() => navigator.clipboard.readText());
  }
  const peer = await context.newPage();
  await peer.goto(url);
  await expect(peer.getByLabel('Display threshold', {exact: true})).toHaveValue('20');
  await expect(peer.locator('.overlap-table tbody').locator('th,td')).toHaveText(expected);
});
test('decimal input survives blur, network recovery retries the actual database request', async ({page, context}) => {
  let hits = 0;
  await context.route('**/data/v5/lit/index.json', route =>
    ++hits === 1 ? route.fulfill({status: 404, body: 'missing'}) : route.continue(),
  );
  await page.goto('/');
  await button(page, 'Try again').click();
  await expect(page.locator('.term-row').first()).toBeVisible();
  expect(hits).toBe(2);
  const input = page.getByLabel('x (mm)', {exact: true});
  await input.fill('-38.4');
  await input.press('Enter');
  await expect(input).toHaveValue('−38.4');
  await input.focus();
  await input.blur();
  await expect(page).toHaveURL(/c=-38.4,/);
});

test('coordinate draft survives atlas arrivals, supports keyboard edits, cancellation and decimal comma', async ({
  page,
}) => {
  let resume;
  const release = new Promise(resolve => {
    resume = resolve;
  });
  await page.route('**/data/v5/atlas/aal3*.gz', async route => {
    await release;
    await route.continue();
  });
  await page.goto('/');
  const input = page.getByLabel('x (mm)', {exact: true});
  await expect(input).toHaveValue('−40');
  await input.click();
  await input.press('ControlOrMeta+a');
  await input.pressSequentially('-38.4');
  await expect(input).toHaveValue('-38.4');
  resume();
  await expect(page.locator('.conc-toggle')).toHaveAttribute('aria-busy', 'false');
  await expect(input).toHaveValue('-38.4');
  await input.press('Escape');
  await expect(input).toHaveValue('−40');
  await input.click();
  await input.press('ControlOrMeta+a');
  await input.pressSequentially('-38,4');
  await input.press('Tab');
  await expect(input).toHaveValue('−38.4');
  await expect(page).toHaveURL(/c=-38.4,/);
});
