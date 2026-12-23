import {expect, test} from '@playwright/test';

const button = (root, name) => root.getByRole('button', {name, exact: true});
const input = page => page.locator('.search input');
const first = page => page.locator('#search-results [role=option]').first();
const dialog = page => page.getByRole('dialog');
const title = page => page.locator('.side-right .focus-title');
test.use({locale: 'en-US'});

test('PFC is a concept, then a specific HCP parcel, its other hemisphere and the same filtered list', async ({
  page,
}) => {
  await page.goto('/?lang=en');
  const search = input(page);
  await search.fill('PFcm');
  await expect(first(page)).toContainText('PFcm');
  await search.fill('PFC');
  await expect(first(page)).toContainText('PFC · Prefrontal cortex');
  await expect(page.locator('.search-item.kind-region')).toHaveCount(0);
  await search.press('Enter');
  const d = dialog(page);
  await expect(d).toContainText('spans multiple areas');
  await expect(d).not.toContainText('PFcm');
  await expect(d.locator('a[href*="29739891"]')).toBeVisible();
  await expect(d.locator('.concept-atlas button').nth(0)).toHaveText('Left 9-46d');
  await expect(d.locator('.concept-atlas button').nth(1)).toHaveText('Right 9-46d');
  await button(d, 'dlPFC').click();
  await d.getByLabel('Filter by atlas').selectOption('hcp');
  await button(d, 'Left').click();
  await expect(d.locator('.concept-atlas button')).toHaveCount(6);
  await button(d, 'Left 9-46d').click();
  await expect(title(page)).toHaveText('Left 9-46d');
  await expect(page).toHaveURL(/f=r~hcp~86/);
  await button(page, 'View right').click();
  await expect(title(page)).toHaveText('Right 9-46d');
  await expect(page).toHaveURL(/f=r~hcp~266/);
  await button(page, 'Back to dlPFC parcels').click();
  await expect(d.getByLabel('Filter by atlas')).toHaveValue('hcp');
  await expect(button(d, 'Left')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await search.focus();
  await expect(page.locator('.search-hint')).toContainText('Recent');
  await button(page, 'Clear').click();
  await expect(search).toBeFocused();
  await expect(page.locator('.search-hint')).not.toContainText('Recent');
  await search.press('Escape');
  await search.focus();
  await expect(page.locator('.search-hint')).not.toContainText('Recent');
});

test.describe('Narrow screens', () => {
  test.use({viewport: {width: 390, height: 844}});
  test('narrow-screen concept links restore only the chosen atlas and side, leaving 4.x links intact', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async url => {
            window.copied = url;
          },
        },
      }),
    );
    await page.goto('/?lang=zh&irrelevant=private');
    await input(page).click();
    await expect(input(page)).toBeFocused();
    await input(page).fill('左侧背外侧前额叶');
    await expect(input(page)).toHaveValue('左侧背外侧前额叶');
    await first(page).click();
    const d = dialog(page);
    await d.getByLabel('筛选图谱').selectOption('hcp');
    await button(d, '复制词条链接').click();
    await expect.poll(() => page.evaluate(() => window.copied)).toContain('concept=dlPFC&inAtlas=hcp&hemi=L');
    const link = await page.evaluate(() => window.copied);
    expect(link).not.toContain('private');
    await page.goto(link);
    await expect(d).toHaveAccessibleName('dlPFC · 背外侧前额叶皮层');
    await expect(d.locator('.concept-atlas button')).toHaveCount(6);
    expect(await d.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    await button(d, '左9-46d').click();
    await expect(title(page)).toBeVisible();
    await expect(title(page)).toHaveText('左9-46d');
    await expect(page).not.toHaveURL(/concept=|inAtlas=|classic/);
    await page.goto('/?lang=zh&atlas=dk');
    await expect(page).toHaveURL(/\/classic\//);
  });
});

test('peak labels follow the active atlas even when a second atlas covers more points', async ({page}) => {
  await page.goto('/?lang=en#c=30,50,24&l=dk~f~78,hcp~f~85&a=hcp&f=p~16731517');
  const labels = page.getByRole('combobox', {name: 'Atlas for peak labels'});
  const rows = page.locator('.peak-table tr');
  await expect(rows).toHaveCount(47);
  await expect(labels).toHaveValue('hcp');
  await expect(page.locator('.paper-head')).toContainText('Talairach to MNI');
  await expect(page.locator('.paper-head')).toContainText('outside HCP-MMP');
  const coords = await rows.locator('button').allTextContents();
  const original = await rows.locator('.where').allTextContents();
  expect(original.some(name => name.includes('9-46d'))).toBe(true);
  await labels.selectOption('dk');
  await expect(page.locator('.paper-head')).toContainText('outside DK');
  await expect(page).toHaveURL(/a=dk&f=p~16731517/);
  expect(await rows.locator('button').allTextContents()).toEqual(coords);
  expect(await rows.locator('.where').allTextContents()).not.toEqual(original);
  await page.reload();
  await expect(labels).toHaveValue('dk');
  await labels.selectOption('hcp');
  await expect(rows.locator('.where')).toHaveText(original);
});

test('atlas filter, network ambiguity and functional localizers stay distinct', async ({page}) => {
  await page.goto('/?lang=en');
  const local = page.locator('.regions-head input');
  await local.fill('left PFC');
  await expect(page.locator('.region-row').first()).toContainText('Left');
  await expect(page.locator('.region-row').filter({hasText: 'Right'})).toHaveCount(0);
  await page.locator('.regions-concept button').click();
  const d = dialog(page);
  await expect(button(d, 'Left')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await input(page).fill('SN');
  await expect(page.locator('.search-item.kind-concept')).toHaveCount(2);
  await page.getByRole('option', {name: /Salience network/}).click();
  await expect(d).toContainText('cannot isolate either network');
  await d.getByLabel('Filter by atlas').selectOption('yeo7');
  await expect(button(d, 'Right')).toBeDisabled();
  await expect(d.locator('.concept-atlas button')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await input(page).fill('right FFA');
  await first(page).click();
  await expect(d).toContainText('functional localizer');
  await expect(d.locator('.concept-sources button')).toHaveCount(1);
  await d.locator('.concept-sources button').click();
  await expect(page.locator('body')).toContainText('Face identity decoding in right FFA');
});

test('pasted coordinates honor axis order, reject Talairach and resolve copied literature links', async ({page}) => {
  await page.goto('/?lang=en');
  const search = input(page);
  await search.fill('Talairach (-24, -4, -20)');
  await expect(page.locator('.search-none')).toContainText('Convert Talairach');
  await expect(first(page)).toHaveCount(0);
  await search.fill('MNI (−220, -4, -20)');
  await expect(page.locator('.search-none')).toContainText('Outside');
  await search.fill('z=-20, x=−24, y=-4');
  await expect(first(page)).toContainText('Go to this coordinate');
  await search.press('Enter');
  await expect(page.locator('.side-right .conc')).toContainText('Left Amygdala');
  for (const text of [
    'https://pubmed.ncbi.nlm.nih.gov/25714434/?link=1',
    'https://doi.org/10.1371/journal.pone.0117126',
  ]) {
    await search.fill(text);
    await expect(first(page)).toContainText('Face identity decoding in right FFA');
  }
});
