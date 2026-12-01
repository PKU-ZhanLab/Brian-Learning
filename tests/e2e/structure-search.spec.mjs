import {test, expect} from '@playwright/test';

test('global search retains focus while choosing a region with the keyboard', async ({page}) => {
  await page.goto('/?lang=en');
  const search = page.getByRole('combobox', {name:'Search regions, functions or conditions'});
  await expect(search).toBeVisible();
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await search.fill('frontal');
  const list = page.getByRole('listbox', {name:'Search results'});
  const options = list.getByRole('option');
  const second = options.nth(1);
  const regionName = await second.locator('strong').innerText();
  await search.press('ArrowDown');
  await expect(options.first()).toHaveAttribute('aria-selected','true');
  await search.press('ArrowDown');
  await expect(search).toHaveAttribute('aria-activedescendant',await second.getAttribute('id'));
  await expect(search).toBeFocused();
  await search.press('Enter');
  await expect(search).toHaveValue('');
  await expect(list).toHaveCount(0);
  await expect(page.locator('.right-panel')).toContainText(regionName);

  await search.fill('frontal');
  await search.press('Escape');
  await expect(search).toHaveAttribute('aria-expanded','false');
  await expect(search).toHaveValue('frontal');
  await search.press('Enter');
  await expect(search).toHaveValue('frontal');
  await search.press('ArrowUp');
  await expect(options.last()).toHaveAttribute('aria-selected','true');
  await search.press('Tab');
  await expect(list).toHaveCount(0);
  await expect(search).not.toBeFocused();
});

test('Chinese search preserves IME confirmation, BA context and pointer selection', async ({page}) => {
  await page.goto('/?lang=zh');
  const search = page.getByRole('combobox', {name:'搜索脑区、功能或疾病'});
  await search.fill('BA17');
  const list = page.getByRole('listbox', {name:'搜索结果'});
  const related = list.getByRole('option', {name:'定位相关结构'});
  await expect(related).toBeVisible();
  await expect(page.locator('.ba-search-note')).toContainText('BA17');
  await search.press('ArrowUp');
  await expect(related).toHaveAttribute('aria-selected','true');
  await search.dispatchEvent('keydown',{key:'Enter',isComposing:true,bubbles:true});
  await expect(search).toHaveValue('BA17');
  await expect(list).toBeVisible();
  await search.press('Enter');
  await expect(list).toHaveCount(0);
  await expect(page.getByLabel('选择脑图谱',{exact:true})).toHaveValue('ba');

  await search.fill('zzzzzz');
  await expect(page.locator('.search-results')).toContainText('没有匹配项');
  await page.locator('.brand').click();
  await expect(list).toHaveCount(0);
  await search.fill('frontal');
  const option = list.getByRole('option').first();
  const name = await option.locator('strong').innerText();
  await option.click();
  await expect(list).toHaveCount(0);
  await expect(page.locator('.right-panel')).toContainText(name);
});
