import {test,expect} from '@playwright/test';

test.use({hasTouch:true,isMobile:true,viewport:{width:393,height:851}});

test('rotating back to the starting point preserves the selected anatomy, and a subsequent tap picks the surface',async({page})=>{
  await page.goto('/?lang=en');
  const query=page.locator('.voxel-info');
  await expect(query).toHaveAttribute('data-query-status','ready');
  const canvas=page.locator('.brain-scene canvas').first();
  await expect(canvas).toBeVisible();
  await expect(page.locator('.brain-scene [role=status]')).toHaveCount(0);
  await canvas.scrollIntoViewIfNeeded();
  const rect=await canvas.boundingBox();
  const x=Math.round(rect.x+rect.width/2), y=Math.round(rect.y+rect.height/2);
  const selected=page.locator('.scene-selection-names');
  const originalRegion=await selected.innerText();
  const originalCoordinate=await query.getAttribute('data-query-coordinate');
  const client=await page.context().newCDPSession(page);
  const send=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[{x,y,id:1}]);
  await send('touchMove',[{x:x+40,y,id:1}]);
  await send('touchMove',[{x,y,id:1}]);
  await send('touchEnd',[]);
  await expect(query).toHaveAttribute('data-query-coordinate',originalCoordinate);
  await expect(selected).toHaveText(originalRegion);
  await page.getByRole('button',{name:'Projects & views',exact:true}).tap();
  const dialog=page.getByRole('dialog',{name:'Save and share'});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Close save dialog'}).tap();
  await canvas.scrollIntoViewIfNeeded();
  const current=await canvas.boundingBox();
  await page.touchscreen.tap(current.x+current.width/2,current.y+current.height/2);
  await expect(query).toHaveAttribute('data-query-method','original-vertex-annotation');
  await expect(query).not.toHaveAttribute('data-query-coordinate',originalCoordinate);
});
