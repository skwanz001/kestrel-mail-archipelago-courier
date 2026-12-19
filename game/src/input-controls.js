// Keyboard and mouse controls. W/S work the throttle lever, arrows or A/D
// bank and pitch, and moving the mouse steers gently toward the pointer —
// the way a casual pilot expects — until a key takes over again.

export function createControls(canvas) {
  const keys = new Set();
  const state = {
    keys,
    mouseSteer: null, // {roll, pitch} while the pointer is fresh
    mouseAge: 99,
    pressed: new Set(), // edge-triggered keys, drained by the game loop
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!keys.has(key)) state.pressed.add(key);
    keys.add(key);
    state.mouseAge = 99; // a key press hands control back to the keyboard
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    const dead = 0.09;
    state.mouseSteer = {
      roll: Math.abs(nx) < dead ? 0 : Math.sign(nx) * Math.min(1, (Math.abs(nx) - dead) * 1.7),
      pitch: Math.abs(ny) < dead ? 0 : Math.sign(-ny) * Math.min(1, (Math.abs(ny) - dead) * 1.7),
    };
    state.mouseAge = 0;
  });
  canvas.addEventListener('pointerdown', () => state.pressed.add('pointer'));
  return state;
}

// Folds the raw keys and pointer into the -1..1 wishes the flight model
// reads each step. ArrowUp climbs (casual convention, said out loud on the
// briefing screen); Shift/Ctrl are the fine throttle pair.
export function readControlWishes(state, dt) {
  state.mouseAge += dt;
  const k = state.keys;
  let roll = 0;
  let pitch = 0;
  let throttle = 0;
  if (k.has('a') || k.has('arrowleft')) roll -= 1;
  if (k.has('d') || k.has('arrowright')) roll += 1;
  if (k.has('arrowup')) pitch += 1;
  if (k.has('arrowdown')) pitch -= 1;
  if (k.has('w') || k.has('shift')) throttle += 1;
  if (k.has('s') || k.has('control')) throttle -= 1;

  if (roll === 0 && pitch === 0 && state.mouseSteer && state.mouseAge < 2.5) {
    roll = state.mouseSteer.roll;
    pitch = state.mouseSteer.pitch;
  }
  return { roll, pitch, throttle };
}

export function drainPressed(state) {
  const pressed = [...state.pressed];
  state.pressed.clear();
  return pressed;
}
