// A camera drag can finish at its starting point. Once it leaves the tap
// tolerance, or a second contact joins, lifting a finger must not pick data.
export function createTapTracker(tolerance = 5) {
  let origin;
  function cancel() {
    origin = null;
  }
  function begin(event) {
    if (event.button !== 0 || event.isPrimary === false || (origin && origin.id !== event.pointerId)) {
      cancel();
      return false;
    }
    origin = {id: event.pointerId, x: event.clientX, y: event.clientY};
    return true;
  }
  function movedOutside(point) {
    return Math.hypot(point.clientX - origin.x, point.clientY - origin.y) > tolerance;
  }
  function move(event) {
    if (!origin || origin.id !== event.pointerId) return;
    if (movedOutside(event) || event.getCoalescedEvents?.().some(movedOutside)) cancel();
  }
  function finish(event) {
    if (!origin || origin.id !== event.pointerId) return false;
    const tap = event.button === 0 && !movedOutside(event);
    cancel();
    return tap;
  }
  return {begin, move, finish, cancel};
}

// OrbitControls owns the canvas gesture. Letting the browser also start a
// native fling can consume the very next tap on a toolbar button.
export function preventCanvasTouchDefault(event) {
  if (event.cancelable) event.preventDefault();
}

export function listenForCanvasTap(element, onTap) {
  const tracker = createTapTracker();
  const handlers = {
    pointerdown: tracker.begin,
    pointermove: tracker.move,
    pointerup: event => {
      if (tracker.finish(event)) onTap(event);
    },
    pointercancel: tracker.cancel,
    lostpointercapture: tracker.cancel,
  };
  for (const [type, handler] of Object.entries(handlers)) element.addEventListener(type, handler);
  element.addEventListener('touchstart', preventCanvasTouchDefault, {passive: false});
  return () => {
    for (const [type, handler] of Object.entries(handlers)) element.removeEventListener(type, handler);
    element.removeEventListener('touchstart', preventCanvasTouchDefault);
    tracker.cancel();
  };
}
