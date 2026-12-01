// Keyboard and mouse input. Held keys give steering and firing; mouse moves the ship directly
// and clicking fires. One-shot presses (start, restart, pause) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let firing = false;
  let mouseX = null;
  let mouseY = null;
  let actions = 0;

  function onKey(event, isDown) {
    if (LEFT.has(event.code)) { left = isDown; event.preventDefault(); return; }
    if (RIGHT.has(event.code)) { right = isDown; event.preventDefault(); return; }
    if (UP.has(event.code)) { up = isDown; event.preventDefault(); return; }
    if (DOWN.has(event.code)) { down = isDown; event.preventDefault(); return; }
  }

  window.addEventListener('keydown', (event) => {
    onKey(event, true);
    if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; event.preventDefault(); }
    if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; event.preventDefault(); }
  });
  window.addEventListener('keyup', (event) => { onKey(event, false); });
  window.addEventListener('blur', () => { left = false; right = false; up = false; down = false; firing = false; });

  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    mouseX = (event.clientX - rect.left) * dpr;
    mouseY = (event.clientY - rect.top) * dpr;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    mouseX = (event.clientX - rect.left) * dpr;
    mouseY = (event.clientY - rect.top) * dpr;
    actions |= ACTION_CONFIRM;
    firing = true;
  });
  target.addEventListener('pointerup', () => { firing = false; });

  return {
    direction() {
      const dx = (right ? 1 : 0) - (left ? 1 : 0);
      const dy = (down ? 1 : 0) - (up ? 1 : 0);
      return { dx, dy };
    },
    mouseX() { return mouseX; },
    mouseY() { return mouseY; },
    isFiring() { return firing; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}