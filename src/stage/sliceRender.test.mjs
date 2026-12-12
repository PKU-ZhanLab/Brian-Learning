import test from 'node:test';
import assert from 'node:assert/strict';
import {BOUNDS, makeFrame, pixelToWorld, renderSlice, worldToPixel} from './sliceRender.js';
import {REF_GRID, REF_SIZE, refIndex} from '../engine/grid.js';

const rgb = pixel => [pixel & 255, (pixel >>> 8) & 255, (pixel >>> 16) & 255];

test('pixels and millimetres convert both ways in every view', () => {
  const cursor = [-38, -22, 56];
  for (const view of ['axial', 'coronal', 'sagittal']) {
    for (const convention of ['neuro', 'radio']) {
      const frame = makeFrame(view, cursor, 2, convention);
      const [col, row] = worldToPixel(frame, cursor);
      const back = pixelToWorld(frame, col, row, cursor);
      back.forEach((value, n) => assert.ok(Math.abs(value - cursor[n]) < 1e-9, `${view} ${convention}`));
    }
  }
});

test('left is on the left unless the radiological convention is chosen', () => {
  const left = [-50, 0, 0];
  const neuro = makeFrame('axial', [0, 0, 0], 1, 'neuro');
  const radio = makeFrame('axial', [0, 0, 0], 1, 'radio');
  assert.ok(worldToPixel(neuro, left)[0] < neuro.W / 2);
  assert.ok(worldToPixel(radio, left)[0] > radio.W / 2);
  // Sagittal views never flip: anterior stays on the right.
  const sagittal = makeFrame('sagittal', [0, 0, 0], 1, 'radio');
  assert.ok(worldToPixel(sagittal, [0, 60, 0])[0] > sagittal.W / 2);
  assert.equal(neuro.W, BOUNDS.x[1] - BOUNDS.x[0]);
});

test('renderSlice paints a label where the volume has one and background elsewhere', () => {
  const labels = new Uint8Array(REF_SIZE);
  for (let x = 10; x <= 30; x += 2) for (let y = -40; y <= -20; y += 2) labels[refIndex(x, y, 10)] = 3;
  const lut = new Uint32Array(4);
  lut[3] = ((255 << 24) | (60 << 16) | (120 << 8) | 200) >>> 0;
  const frame = makeFrame('axial', [0, 0, 10], 1, 'neuro');
  const pixels = new Uint32Array(frame.W * frame.H);
  renderSlice(pixels, frame, [{type: 'labels', grid: REF_GRID, data: labels, lut, opacity: 1, mode: 'fill'}], [12, 20, 34]);
  const at = point => {
    const [col, row] = worldToPixel(frame, point);
    return rgb(pixels[Math.floor(row) * frame.W + Math.floor(col)]);
  };
  assert.deepEqual(at([20, -30, 10]), [200, 120, 60]);
  assert.deepEqual(at([-20, -30, 10]), [12, 20, 34]);

  // An outline layer leaves the interior untouched and colours the border.
  renderSlice(pixels, frame, [{type: 'labels', grid: REF_GRID, data: labels, lut, opacity: 1, mode: 'outline'}], [12, 20, 34]);
  assert.deepEqual(at([20, -30, 10]), [12, 20, 34]);
  assert.ok(pixels.some(pixel => rgb(pixel).join() === '200,120,60'));

  // A highlighted region draws its border in the given colour.
  renderSlice(pixels, frame, [{type: 'match', grid: REF_GRID, data: labels, value: 3, color: [255, 95, 162], fill: 0, line: 1}], [0, 0, 0]);
  assert.ok(pixels.some(pixel => rgb(pixel).join() === '255,95,162'));
});

test('without a background the slice stays transparent outside the head and the template takes its tone', () => {
  const template = new Float32Array(REF_SIZE);
  for (let x = 10; x <= 30; x += 2) for (let y = -40; y <= -20; y += 2) template[refIndex(x, y, 10)] = 255;
  const tone = new Uint8Array(256 * 3);
  tone.set([250, 240, 220], 255 * 3);
  const frame = makeFrame('axial', [0, 0, 10], 1, 'neuro');
  const pixels = new Uint32Array(frame.W * frame.H);
  renderSlice(pixels, frame, [{type: 'template', grid: REF_GRID, data: template, tone}], null);
  const at = point => {
    const [col, row] = worldToPixel(frame, point);
    return pixels[Math.floor(row) * frame.W + Math.floor(col)];
  };
  assert.equal(at([-20, -30, 10]), 0);
  assert.deepEqual(rgb(at([20, -30, 10])), [250, 240, 220]);
  assert.equal(at([20, -30, 10]) >>> 24, 255);
});
