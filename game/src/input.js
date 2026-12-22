// Keyboard driving (arrows / WASD, Space or Shift for the item, P pause,
// R restart, Enter start, M mute) plus clickable on-screen buttons and a
// press-and-hold steer assist for the mouse.

import { VIEW } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const buttons = []; // { id, x, y, w, h } in logical 1280x720 coords
  let mouse = { x: 0, y: 0, down: false };
  let clickedButton = null;

  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * VIEW.width,
      y: (event.clientY - rect.top) / rect.height * VIEW.height,
    };
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!event.repeat) pressed.add(key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => { mouse = { ...mouse, ...toLogical(event) }; });
  canvas.addEventListener('pointerdown', (event) => {
    mouse = { ...toLogical(event), down: true };
    for (const button of buttons) {
      if (mouse.x >= button.x && mouse.x <= button.x + button.w &&
          mouse.y >= button.y && mouse.y <= button.y + button.h) {
        clickedButton = button.id;
      }
    }
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  const held = (...names) => names.some((name) => keys.has(name));

  return {
    /** Driving control for the player kart this step. */
    driveControl() {
      let throttle = 0, steer = 0;
      if (held('arrowup', 'w')) throttle += 1;
      if (held('arrowdown', 's')) throttle -= 1;
      if (held('arrowleft', 'a')) steer -= 1;
      if (held('arrowright', 'd')) steer += 1;
      // Mouse assist: hold left/right half of the screen to steer,
      // hold near the top to accelerate. Keyboard always wins.
      if (mouse.down && steer === 0 && throttle === 0) {
        steer = mouse.x < VIEW.width / 2 ? -0.9 : 0.9;
        throttle = 1;
      }
      return { throttle, steer };
    },
    /** One-shot actions since the last call. */
    takeActions() {
      const actions = {
        start: pressed.has('enter') || clickedButton === 'start' || clickedButton === 'restart',
        restart: pressed.has('r') || clickedButton === 'restart',
        pause: pressed.has('p') || pressed.has('escape'),
        item: pressed.has(' ') || pressed.has('shift'),
        mute: pressed.has('m'),
        clicked: clickedButton,
      };
      pressed.clear();
      clickedButton = null;
      return actions;
    },
    /** HUD registers its buttons each frame so clicks line up. */
    setButtons(list) {
      buttons.length = 0;
      buttons.push(...list);
    },
    mousePos() { return mouse; },
  };
}
