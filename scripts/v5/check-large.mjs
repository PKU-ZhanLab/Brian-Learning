// End-to-end regression of real File/Blob transfers. No research files used.
// Start the production preview first. BASE_URL may point to a local Pages build.
import {chromium, expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {maskToNifti} from '../../src/engine/export.js';
import {makeGrid} from '../../src/engine/grid.js';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4298/';
const dir = resolve('output', 'large-project');
await mkdir(dir, {recursive: true});
const path = resolve(dir, 'synthetic-128MB.nii');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const measurements = {};

async function makeImage() {
  const grid = makeGrid([400, 400, 200], [0.5, 0, 0, -100, 0, 0.5, 0, -120, 0, 0, 1, -80, 0, 0, 0, 1]);
  const output = Buffer.alloc(352 + grid.size * 4);
  Buffer.from(await maskToNifti(new Uint8Array(grid.size), grid).slice(0, 352).arrayBuffer()).copy(output);
  output.writeInt16LE(16, 70);
  output.writeInt16LE(32, 72);
  for (let k = 55; k < 66; k++)
    for (let j = 224; j < 241; j++)
      for (let i = 144; i < 161; i++) {
        output.writeFloatLE(i < 150 ? -0.015 : 0.021, 352 + 4 * (i + 400 * (j + 400 * k)));
      }
  measurements.payloadBytes = grid.size * 4;
  measurements.inputSha256 = hash(output);
  await writeFile(path, output);
}

const browser = await chromium.launch({args: ['--enable-unsafe-swiftshader']});
const button = (p, name) => p.getByRole('button', {name, exact: true});
const workers = [];
const errors = [];
function observe(p) {
  p.setDefaultTimeout(45000);
  p.on('worker', w => {
    if (/image.worker/.test(w.url())) workers.push(w.url());
  });
  p.on('pageerror', e => errors.push(e.message));
  p.on('request', r => {
    if (r.method() !== 'GET' || (r.url().startsWith('http') && !r.url().startsWith(baseURL)))
      errors.push(r.method() + ' ' + r.url());
  });
}
try {
  await makeImage();
  const p = await browser.newPage({baseURL, locale: 'en-US', viewport: {width: 1440, height: 900}});
  observe(p);
  await p.goto('./');
  await expect(p.locator('.focus-title')).toHaveText('Left Precentral gyrus');
  const t0 = performance.now();
  await p.locator('input[accept*=".nii"]').setInputFiles(path);
  const dialog = p.getByRole('dialog');
  await dialog.getByRole('checkbox').check();
  await button(dialog, 'Add to workspace').click();
  const slider = p.getByLabel('Display threshold', {exact: true});
  await expect(slider).toBeVisible();
  measurements.importReadyMs = Math.round(performance.now() - t0);
  expect(Number(await slider.inputValue())).toBeGreaterThan(0);
  const values = ['0.005', '0.01'];
  for (const v of values) {
    await slider.fill(v);
    await button(p, 'Project & sharing').click();
    await dialog.getByLabel('View name').fill('Cutoff ' + v);
    await button(dialog, 'Save current view').click();
    await expect(button(dialog, 'Cutoff ' + v)).toBeVisible();
    await p.keyboard.press('Escape');
  }
  const pre = workers.length;
  const canvas = await p.locator('.brain-host.is-ready canvas').elementHandle();
  measurements.namedViewRestoreMs = [];
  for (const v of [...values, ...values]) {
    await button(p, 'Project & sharing').click();
    const start = performance.now();
    await button(dialog, 'Cutoff ' + v).click();
    await expect(slider).toHaveValue(v);
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    expect(await canvas.evaluate(el => el.isConnected && el.clientWidth > 0)).toBe(true);
    measurements.namedViewRestoreMs.push(Math.round(performance.now() - start));
  }
  measurements.additionalDecodes = workers.length - pre;
  expect(measurements.additionalDecodes).toBe(0);
  expect(pre).toBe(1);
  await button(p, 'Project & sharing').click();
  const pending = p.waitForEvent('download');
  const t1 = performance.now();
  await button(dialog, 'Download project').click();
  const download = await pending;
  const projectPath = resolve(dir, 'large.neuroatlas');
  await download.saveAs(projectPath);
  measurements.saveAndWriteMs = Math.round(performance.now() - t1);
  const projectBytes = await readFile(projectPath);
  measurements.projectBytes = projectBytes.length;
  expect(measurements.projectBytes).toBeLessThan(measurements.payloadBytes + 50000);
  expect(hash(projectBytes.subarray(76 + projectBytes.readUInt32LE(8)))).toBe(measurements.inputSha256);
  await p.close();
  const peer = await browser.newPage({baseURL, locale: 'en-US', viewport: {width: 1440, height: 900}});
  observe(peer);
  await peer.goto('./');
  await button(peer, 'Project & sharing').click();
  const open = peer.getByRole('dialog');
  const t2 = performance.now();
  await open.locator('input[type=file]').setInputFiles(projectPath);
  await button(open, 'Open this project').click();
  await expect(peer.getByLabel('Display threshold', {exact: true})).toHaveValue(values[1]);
  measurements.openAndVerifyMs = Math.round(performance.now() - t2);
  await button(peer, 'Project & sharing').click();
  await open
    .locator('summary')
    .filter({hasText: /Local images/})
    .click();
  const original = peer.waitForEvent('download');
  await open.getByRole('button', {name: /Download original/}).click();
  const bytes = await readFile(await (await original).path());
  measurements.outputSha256 = hash(bytes);
  expect(measurements.outputSha256).toBe(measurements.inputSha256);
  expect(workers).toHaveLength(2);
  expect(errors).toEqual([]);
  console.log(JSON.stringify(measurements, null, 2));
  await writeFile(resolve(dir, 'report.json'), JSON.stringify(measurements, null, 2));
} finally {
  await browser.close();
}
