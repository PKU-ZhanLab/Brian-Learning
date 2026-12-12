import test from 'node:test';
import assert from 'node:assert/strict';
import {createTapTracker, listenForCanvasTap} from './canvas-tap.js';

const point = (x, extra = {}) => ({clientX: x, clientY: 10, pointerId: 1, isPrimary: true, button: 0, ...extra});

test('camera motion invalidates a tap even when all movement was coalesced and the pointer returns', () => {
  const tracker = createTapTracker();
  tracker.begin(point(10));
  tracker.move(point(10, {getCoalescedEvents: () => [point(40), point(10)]}));
  assert.equal(tracker.finish(point(10)), false);
  tracker.begin(point(20));
  tracker.move(point(22));
  assert.equal(tracker.finish(point(22)), true);
  assert.equal(tracker.finish(point(22)), false);
});

test('secondary contacts, cancelled gestures and non-primary buttons cannot pick a result', () => {
  const tracker = createTapTracker();
  tracker.begin(point(10));
  const second = point(35, {pointerId: 2, isPrimary: false});
  assert.equal(tracker.begin(second), false);
  assert.equal(tracker.finish(second), false);
  assert.equal(tracker.finish(point(10)), false);
  tracker.begin(point(10));
  tracker.cancel();
  assert.equal(tracker.finish(point(10)), false);
  assert.equal(tracker.begin(point(10, {button: 2})), false);
  assert.equal(tracker.finish(point(10, {button: 2})), false);
});

test('atlas and paper canvas listeners release cancelled gestures and detach on close', () => {
  const element = new EventTarget();
  const picked = [];
  const send = (type, x) => element.dispatchEvent(Object.assign(new Event(type), point(x)));
  const stop = listenForCanvasTap(element, event => picked.push(event.clientX));
  send('pointerdown', 10);
  send('pointermove', 43);
  send('pointermove', 10);
  send('pointerup', 10);
  send('pointerdown', 15);
  send('lostpointercapture', 15);
  send('pointerup', 15);
  send('pointerdown', 18);
  send('pointercancel', 18);
  send('pointerup', 18);
  send('pointerdown', 20);
  send('pointerup', 21);
  stop();
  send('pointerdown', 30);
  send('pointerup', 30);
  assert.deepEqual(picked, [21]);
});
