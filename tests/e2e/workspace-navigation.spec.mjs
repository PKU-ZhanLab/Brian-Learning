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

test('English task and project actions share a row on phone screens',async({page})=>{
  await page.setViewportSize({width:412,height:851});
  await page.goto('/?lang=en');
  const tasks=page.getByRole('button',{name:'Research tasks',exact:true});
  const projects=page.getByRole('button',{name:'Projects & views',exact:true});
  await expect(tasks).toBeVisible();
  await expect(projects).toBeVisible();
  const a=await tasks.boundingBox(), b=await projects.boundingBox();
  expect(Math.abs((a.y+a.height/2)-(b.y+b.height/2))).toBeLessThan(3);
});
