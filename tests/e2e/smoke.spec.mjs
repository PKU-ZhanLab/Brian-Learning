import {expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('neuroatlas.prefs.v5', JSON.stringify({lang: 'en', theme: 'giverny'})));
});

const inspector = page => page.getByLabel('Inspect');
const searchBox = page => page.getByPlaceholder('Search regions, coordinates, papers or functions');
const results = page => page.locator('#search-results').getByRole('option');

test('opens on a region and says what every atlas calls it', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(inspector(page).getByRole('heading', {name: 'Left Precentral gyrus'})).toBeVisible();
  const table = inspector(page).locator('.conc');
  await expect(table.getByText('AAL3', {exact: true})).toBeVisible();
  await expect(table.getByText('Precentral_L').first()).toBeVisible();
  await expect(table.getByText('Left Precentral Gyrus', {exact: true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('decodes function from the literature and opens a term map', async ({page}) => {
  await page.goto('/');
  const motor = inspector(page).getByRole('button', {name: /^motor\b/}).first();
  await expect(motor).toBeVisible();
  await motor.click();
  await expect(inspector(page).getByRole('heading', {name: 'motor', exact: true})).toBeVisible();
  await expect(page.getByLabel('Layers').getByText('motor', {exact: true})).toBeVisible();
  await expect(inspector(page).locator('.overlap-table tbody tr').first()).toBeVisible();
  await expect(inspector(page).locator('.paper').first()).toBeVisible();
});

test('lists papers for a region and opens one', async ({page}) => {
  await page.goto('/#c=-24,-4,-20&l=ho-sub~f~85&a=ho-sub&f=r~ho-sub~10&tab=papers');
  await expect(inspector(page).getByRole('heading', {name: 'Left Amygdala'})).toBeVisible();
  const paper = inspector(page).locator('.paper').first();
  await expect(paper).toBeVisible();
  await paper.click();
  await expect(inspector(page).getByRole('link', {name: /PubMed/})).toBeVisible();
  await expect(inspector(page).locator('.peak-table tr').first()).toBeVisible();
});

test('search finds regions, coordinates and terms', async ({page}) => {
  await page.goto('/');
  const search = searchBox(page);
  await search.click();
  await expect(search).toBeFocused();
  await search.fill('hippocampus');
  await expect(search).toHaveValue('hippocampus');
  await results(page).first().click();
  await expect(inspector(page).locator('.focus-title')).toContainText(/hippocamp/i);
  await expect(page).toHaveURL(/f=r~/);

  await search.fill('-24 -4 -20');
  await results(page).first().click();
  await expect(inspector(page).locator('.conc')).toContainText('Left Amygdala');

  await search.fill('working mem');
  await expect(results(page).filter({hasText: 'working memory'}).first()).toBeVisible();
});

test('atlases stack: add one from the library and switch to it', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: 'Add atlas'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', {name: 'AAL3'})).toBeVisible();
  await dialog.locator('.library-item').filter({has: page.getByRole('heading', {name: 'AAL3', exact: true})}).getByRole('button', {name: 'Add to layers'}).click();
  await page.keyboard.press('Escape');
  const layers = page.getByLabel('Layers');
  await expect(layers.locator('.layer', {hasText: 'AAL3'})).toBeVisible();
  await expect(layers.getByPlaceholder(/Filter 166 regions/)).toBeVisible();
});

test('a shared link restores layers, selection and language switch', async ({page}) => {
  await page.goto('/#c=-45,-60,40&l=yeo7~f~80,juelich~o~100&a=yeo7&f=r~yeo7~7');
  await expect(inspector(page).getByRole('heading', {name: 'Default mode'})).toBeVisible();
  const layers = page.getByLabel('Layers');
  await expect(layers.locator('.layer', {hasText: 'Jülich cytoarchitectonic'})).toBeVisible();
  await page.getByRole('button', {name: '中文'}).click();
  await expect(page.getByRole('heading', {name: '默认模式网络'})).toBeVisible();
});
