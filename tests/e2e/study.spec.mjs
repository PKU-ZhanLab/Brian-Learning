import {test, expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {AxeBuilder} from '@axe-core/playwright';

test.use({locale: 'en-US'});
const button = (p, name) => p.getByRole('button', {name, exact: true});
const dialog = p => p.getByRole('dialog');
const ready = async p => {
  await p.goto('/');
  await expect(p.locator('.focus-title')).toHaveText('Left Precentral gyrus');
};
const learn = async (p, tab) => {
  await button(p, 'Learn').click();
  if (tab) await button(dialog(p), tab).click();
  return dialog(p);
};
const download = async (p, button) => {
  const wait = p.waitForEvent('download');
  await button.click();
  return readFile(await (await wait).path());
};

test('a chapter keeps the original work, teaches location and gives another attempt after an error', async ({page}) => {
  test.setTimeout(150000);
  await ready(page);
  await button(page, 'Pin to compare').click();
  const d = await learn(page);
  await expect(d.locator('.chapter-list li')).toHaveCount(6);
  await d.locator('.chapter-list button').first().click();
  await expect(page.locator('.lesson-task')).toContainText('central sulcus');
  await button(page, 'Next').click();
  await expect(page.locator('.focus-title')).toHaveText('Left Postcentral gyrus');
  await button(page, 'Next').click();
  await expect(page.locator('.focus-title')).toContainText('BA4a');
  await button(page, 'Test yourself').click();
  await button(page, 'Check location').click();
  await expect(page.locator('.lesson-task [role=status]')).toContainText('Try again');
  await button(page, 'Left Precentral gyrus').click();
  await button(page, 'Check location').click();
  await expect(page.locator('.lesson-task [role=status]')).toContainText('Correct');
  await button(page, 'Next').click();
  await button(page, 'Their functions must be identical').click();
  await expect(page.locator('.lesson-task [role=status]')).toContainText('different definitions');
  await button(page, 'Exit lesson and restore view').click();
  await expect(page.locator('.lesson-task')).toHaveCount(0);
  await expect(button(page, 'Unpin')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'A · Left Precentral gyrus DK #23')).toBeVisible();
  await page.reload();
  await expect(page.locator('.focus-title')).toBeVisible();
  await learn(page);
  await d.getByRole('button', {name: /Review missed/}).click();
  await expect(d.locator('.chapter-list li')).toHaveCount(1);
  await d.locator('.chapter-list button').first().click();
  await button(page, 'Some voxels are shared on the chosen grid').click();
  await button(page, 'Finish chapter').click();
  await expect(d.locator('progress')).toHaveAttribute('value', '1');
  await expect(d.locator('.chapter-list')).toContainText('Review on');
  await button(d, 'Reset progress').click();
  await button(d, 'Confirm reset').click();
  await expect(d.locator('progress')).toHaveAttribute('value', '0');
});

test('anatomy links distinguish reading-only material from a spatial tract and keep sources accessible', async ({
  page,
}) => {
  await ready(page);
  const search = page.getByRole('combobox', {name: /Search regions/});
  await search.fill('迷走神经');
  await page.getByRole('option', {name: /Left Vagus nerve.*Anatomy/}).click();
  const d = dialog(page);
  await expect(d.locator('.dictionary-detail')).toContainText('Reading only');
  await expect(d.locator('.dictionary-detail .btn-primary')).toHaveCount(0);
  await d.locator('.bookmark').first().click();
  await button(d, 'My library').click();
  await expect(d.locator('.library-row')).toContainText('Vagus nerve');
  await button(d, 'Anatomy').click();
  await d.getByLabel('Search anatomy').fill('左皮质脊髓束');
  await d.locator('.dictionary-list button').click();
  await expect(d.locator('.dictionary-detail .note-evidence a').first()).toHaveAttribute('href', /^https?:/);
  await d.getByRole('button', {name: /Locate on brain/}).click();
  await expect(page.locator('.focus-title')).toHaveText('Corticospinal tract L');
  await expect(page).toHaveURL(/f=r~jhu-tracts~3/);
  await learn(page, 'Pathways');
  await button(d, '7 networks').click();
  await expect(d.locator('.dictionary-list li')).toHaveCount(7);
  await button(d, 'Visual').click();
  await expect(page.locator('.focus-title')).toHaveText('Visual');
});

test('reading comparison keeps original-table and study boundaries, exports and opens a colour-coded shared view', async ({
  page,
  context,
}) => {
  test.setTimeout(180000);
  await ready(page);
  const d = await learn(page, 'Compare papers');
  await button(d, 'Example · Left and right FFA').click();
  await expect(d.getByText(/same paper/)).toBeVisible();
  await expect(d.locator('.study-grid')).toContainText('Bonferroni');
  await expect(d.locator('.study-grid a[href*=".t001"]')).toHaveCount(2);
  await expect(d.getByRole('button', {name: /Overlay peaks/})).toHaveCount(0);
  const csv = await download(page, button(d, 'CSV'));
  expect(csv.toString()).toContain('10.1371/journal.pone.0117126.t002');
  for (let i = 0; i < 2; i++) await button(d.locator('.study-grid'), 'Remove from comparison').first().click();
  await button(d, 'Example · Three methods for faces').click();
  await expect(d.locator('.study-grid')).toContainText('MEG');
  await expect(d.locator('.study-grid')).toContainText('Intracranial recording');
  await expect(d.locator('.study-grid')).not.toContainText(/[\u4e00-\u9fff]/);
  for (let i = 0; i < 3; i++) await button(d.locator('.study-grid'), 'Remove from comparison').first().click();
  for (const id of ['28077513', '25714434', '9405692']) {
    await d.getByLabel('Find papers to compare').fill(id);
    const first = d.locator('.candidate[data-pmid="' + id + '"]');
    await expect(first).toBeVisible();
    await button(first, 'Compare paper').click();
    await expect(d.locator('.study-grid a[href*="/' + id + '/"]')).toHaveCount(1);
  }
  await expect(d.locator('.study-grid')).toContainText('Space unknown');
  await button(d, 'Overlay peaks (2)').click();
  await expect(page.locator('.focus-title')).toHaveText('Study peaks');
  await expect(page.locator('.layer-name.is-static em')).toContainText('72 coordinates');
  await page.locator('.library-row summary').first().click();
  await page.locator('.peaks-compare button').first().click();
  await expect(page).toHaveURL(/c=-48,-38,42.*f=m~28077513~25714434/);
  const url = page.url();
  expect(url).not.toContain('9405692');
  const peer = await context.newPage();
  await peer.goto(url);
  await expect(peer.locator('.layer-name.is-static em')).toContainText('72 coordinates');
  await expect(peer.locator('.library-row')).toHaveCount(2);
  await expect(peer.locator('.peaks-compare button').first()).toHaveAttribute('aria-pressed', 'true');
  await button(peer, 'Compare papers').click();
  await expect(dialog(peer).locator('.study-grid a[href*="pubmed.ncbi.nlm.nih.gov"]')).toHaveCount(2);
  await expect(dialog(peer).locator('.study-grid')).not.toContainText('9405692');
  await button(dialog(peer), 'Project comparison (0)').click();
  await expect(dialog(peer).locator('.paper-empty')).toBeVisible();
  await peer.close();
});
test('unknown-space studies stay off a shared overlay and never receive the previous cursor', async ({page}) => {
  await page.goto('/#c=-40,-4,44&l=dk~f~85&a=dk&f=m~9405692~28077513');
  await expect(page.locator('.library-row').first()).toContainText('Space unknown');
  await expect(page.locator('.library-row').first().locator('.peaks-compare')).toHaveCount(0);
  await expect(page.locator('.layer-name.is-static em')).toContainText('60 coordinates');
  await page.locator('.scope-line').click();
  await page.getByRole('button', {name: /Exploratory estimate/}).click();
  await expect(page.locator('.library-row').first()).toContainText('treated as MNI');
  await expect(page.locator('.library-row').first().locator('.peaks-compare button').first()).toBeAttached();
  await page.locator('.scope-line').click();
  await page.getByRole('button', {name: /Reported space/}).click();
  await expect(page.locator('.layer-name.is-static em')).toContainText('60 coordinates');
});

test('recovery is opt-in, private, atomic across tabs, and removable without deleting the open project', async ({
  page,
  context,
}) => {
  test.setTimeout(180000);
  await ready(page);
  await page.locator('.bookmark').first().click();
  await learn(page, 'Compare papers');
  await button(dialog(page), 'Example · Left and right FFA').click();
  await page.keyboard.press('Escape');
  const url = page.url();
  expect(url).not.toMatch(/axelrod|recovery-test/);
  await button(page, 'Project & sharing').click();
  const d = dialog(page),
    auto = d.getByRole('checkbox', {name: /Autosave/});
  await expect(auto).not.toBeChecked();
  await d.getByLabel('Project name').fill('recovery-test');
  await auto.check();
  await expect(d.locator('.draft-state')).toContainText('Draft saved');
  const peer = await context.newPage();
  await peer.goto(url);
  await expect(peer.locator('.focus-title')).toBeVisible();
  const pd = dialog(peer);
  await button(peer, 'Project & sharing').click();
  await pd.locator('summary').filter({hasText: 'Recover a local draft'}).click();
  await pd.locator('.draft-record').getByRole('button', {name: 'Recover', exact: true}).click();
  await expect(pd).toContainText('recovery-test');
  await button(pd, 'Open this project').click();
  await button(peer, 'Project & sharing').click();
  await expect(pd.locator('.draft-state')).toContainText('Draft saved');
  await d.getByLabel('Project name').fill('different local work');
  await expect(d.getByRole('alert')).toContainText('Another tab');
  await expect(d.getByLabel('Project name')).toHaveValue('different local work');
  await pd.getByRole('checkbox', {name: /Autosave/}).uncheck();
  await pd.locator('summary').filter({hasText: 'Recover a local draft'}).click();
  await pd.getByRole('button', {name: /Delete draft/}).click();
  await button(pd, 'Confirm delete').click();
  await expect(pd.locator('.draft-record')).toHaveCount(0);
  await peer.keyboard.press('Escape');
  await learn(peer, 'My library');
  await expect(pd.locator('.library-row')).toContainText('Left Precentral gyrus');
  await pd.getByRole('button', {name: /Compare papers/}).click();
  await expect(pd.locator('.study-grid')).toContainText('Bonferroni');
  await peer.close();
});
test.describe('narrow study screen', () => {
  test.use({viewport: {width: 320, height: 700}, hasTouch: true});
  test('mobile comparison and knowledge pages remain navigable at 320 px', async ({page}) => {
    await page.goto('/?lang=zh');
    const d = dialog(page);
    await button(page, '学习').focus();
    await page.keyboard.press('Enter');
    await button(d, '论文对照').click();
    await button(d, '示例 · 左右 FFA').click();
    await expect(d.locator('.study-grid')).toContainText('左侧 FFA');
    expect(await d.locator('.paper-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await button(d, '解剖词典').click();
    await d.locator('.dictionary-list button').first().click();
    const a = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(a.violations.map(v => v.id)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(button(page, '学习')).toBeFocused();
  });
});
test('figure export retains real intersections, renders offline and leaves the camera and selection unchanged', async ({
  page,
}) => {
  test.setTimeout(150000);
  await ready(page);
  await button(page, 'Explore').click();
  await dialog(page).getByRole('button', {name: /BA4a/}).click();
  await button(page, 'Locate intersection in slices').click();
  await expect(page.locator('.intersection-color')).toBeVisible();
  await expect(page.locator('.brain-host.is-ready')).toBeVisible();
  const d = dialog(page);
  await button(page, 'Export illustrated report').click();
  await expect(d.locator('.plate-preview img')).toBeVisible();
  await d.getByRole('combobox', {name: 'Width'}).selectOption('1200');
  await d.getByRole('textbox', {name: 'Figure title'}).fill('Overlap <example>');
  const source = (await download(page, button(d, 'Download HTML'))).toString();
  expect(source).toContain('Overlap &lt;example&gt;');
  expect(source).toContain('<td>456</td>');
  expect(source).toContain('MNI152NLin6Asym');
  expect(source.match(/<image /g)).toHaveLength(5);
  expect(source).not.toContain('<script');
  await d.getByRole('combobox', {name: 'Format'}).selectOption('png');
  await d.getByRole('combobox', {name: 'Layout'}).selectOption('slices');
  const bytes = await download(page, button(d, 'Download PNG'));
  expect(bytes.readUInt32BE(16)).toBe(1200);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pairs').first()).toContainText('456 mm³');
  await expect(page).toHaveURL(/pair=0,1/);
});
