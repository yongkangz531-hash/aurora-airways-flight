// input.js — keyboard + mouse flight controls.
// Arrows/WASD pitch & roll, Q/E rudder, Shift/Ctrl (or R/F… no, F is flaps)
// throttle, mouse drag also steers. One-shot keys are queued as events.

export const keys = new Set();
export const pressed = new Set(); // consumed each frame by main
export const mouse = { down: false, dx: 0, dy: 0, x: 0, y: 0, clicked: null };

export function initInput(canvas) {
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!e.repeat) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  let lastX = 0, lastY = 0;
  canvas.addEventListener("mousedown", (e) => {
    mouse.down = true; lastX = e.clientX; lastY = e.clientY;
    const r = canvas.getBoundingClientRect();
    mouse.clicked = {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 720,
    };
  });
  window.addEventListener("mouseup", () => { mouse.down = false; mouse.dx = 0; mouse.dy = 0; });
  canvas.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 1280;
    mouse.y = ((e.clientY - r.top) / r.height) * 720;
    if (mouse.down) {
      mouse.dx = (e.clientX - lastX) / r.width;
      mouse.dy = (e.clientY - lastY) / r.height;
      lastX = e.clientX; lastY = e.clientY;
    }
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    mouse.wheel = (mouse.wheel || 0) - Math.sign(e.deltaY);
  }, { passive: false });
}

// Continuous flight controls for this frame.
export function readControls() {
  let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
  if (keys.has("arrowup") || keys.has("w")) pitch -= 1;    // push = nose down
  if (keys.has("arrowdown") || keys.has("s")) pitch += 1;  // pull = nose up
  if (keys.has("arrowleft") || keys.has("a")) roll -= 1;
  if (keys.has("arrowright") || keys.has("d")) roll += 1;
  if (keys.has("q")) yaw -= 1;
  if (keys.has("e")) yaw += 1;
  if (keys.has("shift")) throttleDelta += 1;
  if (keys.has("control")) throttleDelta -= 1;
  if (mouse.down && (Math.abs(mouse.dx) > 0.001 || Math.abs(mouse.dy) > 0.001)) {
    roll += Math.max(-1, Math.min(1, mouse.dx * 14));
    pitch += Math.max(-1, Math.min(1, mouse.dy * 14));
  }
  if (mouse.wheel) { throttleDelta += mouse.wheel * 2.2; mouse.wheel = 0; }
  return {
    pitch: clamp(pitch), roll: clamp(roll), yaw: clamp(yaw),
    throttleDelta, brake: keys.has("b") || keys.has(" "),
  };
}

function clamp(v) { return Math.max(-1, Math.min(1, v)); }

// True while any flight key is held (used to skip the attract hint).
export function anyFlightKey() {
  return ["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"]
    .some((k) => keys.has(k));
}

export function consumePressed() {
  const out = new Set(pressed);
  pressed.clear();
  return out;
}
export function consumeClick() {
  const c = mouse.clicked;
  mouse.clicked = null;
  return c;
}
