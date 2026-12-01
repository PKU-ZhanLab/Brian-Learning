import {test, expect} from '@playwright/test';

test('all workspaces fit at 320px and reopening Slices keeps the active workspace', async ({page}) => {
  await page.setViewportSize({width:320, height:768});
  await page.goto('/?lang=en');
  const navigation=page.getByRole('navigation',{name:'Main navigation'});
  await expect(navigation.getByRole('button')).toHaveCount(5);
  for (const button of await navigation.getByRole('button').all()) {
    const visibleLabel = (await button.innerText()).trim();
    expect(visibleLabel.length).toBeGreaterThan(0);
    expect(await button.getAttribute('aria-label')).toContain(visibleLabel);
    const box=await button.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(320);
  }
  const slices=navigation.getByRole('button',{name:'Slices',exact:true});
  await slices.click();
  await expect(slices).toHaveAttribute('aria-current','page');
  await slices.click();
  await expect(slices).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('button',{name:'Slice planes',exact:true})).toHaveAttribute('aria-pressed','true');
});
