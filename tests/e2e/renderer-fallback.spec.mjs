import {test, expect} from '@playwright/test';
import {decodeView, encodeView} from '../../src/lib/workspace-project.js';
import manifest from '../../public/data/manifest.json' with {type:'json'};

test.use({launchOptions:{args:['--disable-webgl']}});

test('a shared ROI view without WebGL restores inputs, results, and saved camera across tasks', async ({page,browser,baseURL}) => {
  const camera = {position:[110,202,83],target:[1,2,3],up:[0,0,1],zoom:1,frameExtent:100};
  const {encoded} = encodeView({
    language:'en', mode:'roi', atlas:'dk', camera, coordinate:[1,2,3],
    coordinateSpace:'brain', coordinateOrigin:{kind:'manual',cameraSensitive:false,explorerSensitive:false,imported:false},
    roi:{aAtlas:'dk',bAtlas:'ba-histology',aLabels:[23],bLabels:[47],resolutionMm:2}
  });
  expect(decodeView(encoded).camera).toEqual(camera);
  await page.goto('/?lang=en#view='+encoded);
  await expect(page.getByRole('alert').filter({hasText:/WebGL/})).toBeAttached();
  const calculate = page.getByRole('button',{name:'Compute ROI overlap',exact:true});
  await expect(calculate).toBeEnabled();
  await expect(page.locator('.scene-wrap')).toHaveAttribute('aria-busy','false');
  await calculate.click();
  await expect(page.locator('.roi-result-summary')).toContainText('57 voxels');

  const nav = page.getByRole('navigation',{name:'Main navigation'});
  await nav.getByRole('button',{name:'Evidence library',exact:true}).click();
  await expect(page.getByRole('region',{name:'Literature workspace',exact:true})).toBeVisible();
  await nav.getByRole('button',{name:'Slices',exact:true}).click();
  await expect(page.locator('.slice-card').first()).toBeVisible();
  await page.getByRole('button',{name:'Projects & views',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'Save and share',exact:true});
  await dialog.getByRole('button',{name:'Export project',exact:true}).click();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button',{name:'Confirm download',exact:true}).click();
  const chunks=[];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk);
  const project=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(project.view.camera).toEqual(camera);
  expect(project.roiSnapshot.metrics.intersectionVoxels).toBe(57);

  const fresh = await browser.newContext({baseURL});
  try {
    const next = await fresh.newPage();
    await next.goto('/?lang=en');
    await next.getByRole('button',{name:'Projects & views',exact:true}).click();
    const files = next.getByRole('dialog',{name:'Save and share',exact:true});
    await files.locator('input[type=file]').setInputFiles({
      name:'fallback.neuroatlas',mimeType:'application/json',buffer:Buffer.concat(chunks)
    });
    await files.getByRole('button',{name:'Confirm open',exact:true}).click();
    await files.getByRole('button',{name:'Close save dialog',exact:true}).click();
    await next.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'ROI comparison',exact:true}).click();
    await expect(next.locator('.roi-result-summary')).toContainText('57 voxels');
    await expect(next.locator('.scene-wrap')).toHaveAttribute('aria-busy','false');
  } finally {
    await fresh.close();
  }
});

test('region links query the requested coordinates without a 3D renderer', async ({page}) => {
  const region = manifest.atlases.dk.labels.find(item => item.structureId === 'lingual-l');
  await page.goto('/?lang=en&region='+region.structureId);
  await expect(page.getByRole('alert').filter({hasText:/WebGL/})).toBeVisible();
  await expect(page.locator('.voxel-info')).toHaveAttribute('data-query-coordinate',JSON.stringify(region.surfaceAnchor));
  await expect(page.locator('.voxel-info')).toHaveAttribute('data-query-status','ready');
});
