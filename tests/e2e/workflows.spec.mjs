import {expect, test} from '@playwright/test';
import {maskToNifti} from '../../src/engine/export.js';
import {sphereMask} from '../../src/engine/grid.js';

test.beforeEach(async ({page}) => {
  await page.addInitScript(() =>
    localStorage.setItem('neuroatlas.prefs.v5', JSON.stringify({lang: 'en', theme: 'giverny'})),
  );
});

const inspector = page => page.getByLabel('Inspect');
const layers = page => page.getByLabel('Layers');

test('an ROI is placed in every other atlas, with curated notes and evidence', async ({page}) => {
  await page.goto('/');
  await expect(inspector(page).getByRole('heading', {name: 'Left Precentral gyrus'})).toBeVisible();

  await inspector(page).getByRole('tab', {name: 'Across atlases'}).click();
  const juelich = inspector(page).locator('.overlap-table', {hasText: 'Jülich cytoarchitectonic'});
  await expect(juelich.getByText(/Primary motor cortex BA4/).first()).toBeVisible();
  await expect(
    inspector(page).locator('.overlap-table', {hasText: 'Yeo 7 networks'}).getByText('Somatomotor'),
  ).toBeVisible();

  await inspector(page).getByRole('tab', {name: 'Curated notes'}).click();
  await expect(inspector(page).getByText('Core function')).toBeVisible();
  await expect(inspector(page).locator('.note-evidence a').first()).toHaveAttribute('href', /pubmed|doi/);

  await inspector(page).getByRole('tab', {name: 'Papers'}).click();
  await expect(inspector(page).getByText('Curated evidence')).toBeVisible();
  await expect(inspector(page).locator('.curated .chip.is-modality').first()).toBeVisible();
});

test('pinned ROIs are compared pairwise', async ({page}) => {
  await page.goto('/#c=-40,-4,44&l=dk~f~85,juelich~o~100&a=dk&f=r~dk~23');
  await inspector(page).getByRole('button', {name: 'Pin to compare'}).click();
  await page.goto('/#c=-40,-4,44&l=dk~f~85,juelich~o~100&a=dk&f=r~dk~21&p=r~dk~23,r~dk~21,s~-38~-22~56~10');
  await layers(page).getByRole('button', {name: 'Compare 3 ROIs'}).click();
  await expect(inspector(page).getByRole('heading', {name: 'Compare pinned ROIs'})).toBeVisible();
  const cells = inspector(page).locator('.matrix tbody td');
  await expect(cells).toHaveCount(9);
  // Two different DK regions never share a voxel; the sphere overlaps the precentral gyrus.
  await expect(cells.nth(1)).toHaveText('0.00');
  expect(Number(await cells.nth(2).textContent())).toBeGreaterThan(0);
});

test('a deep region turns the cortex see-through', async ({page}) => {
  await page.goto('/#c=-26,-20,-14&l=dk~f~85,ho-sub~f~90&a=ho-sub&f=r~ho-sub~9');
  await expect(inspector(page).getByRole('heading', {name: 'Left Hippocampus'})).toBeVisible();
  const glass = page.getByRole('button', {name: 'See through to deep structures'});
  await expect(glass).toHaveAttribute('aria-pressed', 'true');
  await expect(
    inspector(page)
      .getByRole('button', {name: /^memory\b/})
      .first(),
  ).toBeVisible();

  await page.goto('/#c=-40,-4,44&l=dk~f~85&a=dk&f=r~dk~23');
  await expect(inspector(page).getByRole('heading', {name: 'Left Precentral gyrus'})).toBeVisible();
  await expect(glass).toHaveAttribute('aria-pressed', 'false');
});

test('an imported mask becomes an atlas that the literature can read', async ({page}) => {
  await page.goto('/');
  await expect(inspector(page).getByRole('heading', {name: 'Left Precentral gyrus'})).toBeVisible();
  const buffer = Buffer.from(await maskToNifti(sphereMask([-24, -4, -20], 8)).arrayBuffer());
  await page
    .locator('input[type="file"]')
    .setInputFiles({name: 'my-amygdala.nii', mimeType: 'application/octet-stream', buffer});
  const preview = page.getByRole('dialog', {name: 'Native image preview'});
  await expect(preview.getByRole('button', {name: 'Add to workspace'})).toBeDisabled();
  await preview.getByRole('checkbox').check();
  await preview.getByRole('button', {name: 'Add to workspace'}).click();
  await expect(inspector(page).getByRole('heading', {name: 'my-amygdala'})).toBeVisible();
  await expect(layers(page).locator('.layer', {hasText: 'my-amygdala'})).toBeVisible();
  await expect(inspector(page).locator('.conc')).toContainText('Left Amygdala');
  await expect(
    inspector(page)
      .getByRole('button', {name: /^(emotional|fear|fearful|amygdala)\b/})
      .first(),
  ).toBeVisible();
});

// Set the dimensions when creating the context. Firefox can block while
// resizing its initial, blank window before navigation on Windows.
test.describe('narrow layout', () => {
  test.use({viewport: {width: 390, height: 844}});
  test('a phone shows the brain first and opens panels as sheets', async ({page}) => {
    await page.goto('/');
    const openInspector = page.getByRole('button', {name: /Inspect/});
    await expect(openInspector).toContainText('Left Precentral gyrus');
    expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth <= innerWidth])).toEqual([
      0,
      0,
      true,
    ]);
    await expect(page.getByRole('banner')).toBeInViewport();
    await openInspector.click();
    await expect(inspector(page).getByRole('heading', {name: 'Left Precentral gyrus'})).toBeInViewport();
    await page.getByRole('button', {name: 'Layers', exact: true}).click();
    await expect(layers(page).getByRole('button', {name: 'Add atlas'})).toBeInViewport();
  });
});
