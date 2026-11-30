// Ember Isle — keyboard and mouse, kept apart from the rules so the world
// never learns about DOM events. The game reads a plain snapshot each frame
// (which movement keys are held, which action keys were just pressed, where
// the mouse is and what it just clicked). Clickable canvas regions register
// themselves with registerClickRegion and are hit-tested here.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_GATHER = 'gather';
export const ACTION_ATTACK = 'attack';
export const ACTION_EAT_BERRY = 'eatBerry';
export const ACTION_EAT_MEAT = 'eatMeat';
export const ACTION_CRAFT_PANEL = 'craftPanel';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_ATTACK,
  e: ACTION_GATHER,
  E: ACTION_GATHER,
  q: ACTION_EAT_BERRY,
  Q: ACTION_EAT_BERRY,
  r: ACTION_EAT_MEAT,
  R: ACTION_EAT_MEAT,
  c: ACTION_CRAFT_PANEL,
  C: ACTION_CRAFT_PANEL,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
};

const KEY_CRAFT = { 1: 'campfire', 2: 'torch', 3: 'wall' };

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false };
  const clickRegions = [];
  let craftRequest = null;

  function keyName(event) {
    if (event.key === ' ') return ' ';
    return event.key;
  }

  function onKeyDown(event) {
    const key = keyName(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      const action = KEY_ACTIONS[key];
      if (action) pressed.add(action);
      if (KEY_CRAFT[key]) craftRequest = KEY_CRAFT[key];
      if (key === 'Enter') pressed.add(ACTION_RESTART);
    }
    held.add(key.toLowerCase());
    held.add(key);
  }

  function onKeyUp(event) {
    const key = keyName(event);
    held.delete(key.toLowerCase());
    held.delete(key);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
  }

  function matchClick() {
    for (let i = clickRegions.length - 1; i >= 0; i -= 1) {
      const region = clickRegions[i];
      if (
        mouse.x >= region.x && mouse.x <= region.x + region.width &&
        mouse.y >= region.y && mouse.y <= region.y + region.height
      ) {
        return region.id;
      }
    }
    return 'world';
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** Movement vector for this frame, normalised, from WASD or arrows. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (held.has('a') || held.has('arrowleft')) x -= 1;
      if (held.has('d') || held.has('arrowright')) x += 1;
      if (held.has('w') || held.has('arrowup')) y -= 1;
      if (held.has('s') || held.has('arrowdown')) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    /** True once for the frame an action key went down; clears after read. */
    wasPressed(action) {
      return pressed.has(action);
    },
    /** Recipe id requested by keys 1/2/3 this frame, or null. */
    takeCraftRequest() {
      const request = craftRequest;
      craftRequest = null;
      return request;
    },
    /** Mouse position in canvas pixels. */
    mouse() {
      return { x: mouse.x, y: mouse.y };
    },
    /** A click this frame, already matched to a registered region id. */
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return matchClick();
    },
    /** The region a pending click would hit, without consuming the click. */
    peekClick() {
      if (!mouse.clicked) return null;
      return matchClick();
    },
    /** Test hook: pretend an action key was pressed this frame. */
    debugPress(action) {
      pressed.add(action);
    },
    /** Test hook: pretend the named region was clicked this frame. */
    debugClick(id) {
      mouse.clicked = true;
      clickRegions.push({ id, x: mouse.x, y: mouse.y, width: 1, height: 1 });
    },
    /** A renderer registers one clickable rectangle per frame. */
    registerClickRegion(id, x, y, width, height) {
      clickRegions.push({ id, x, y, width, height });
    },
    clearClickRegions() {
      clickRegions.length = 0;
    },
    /** End-of-frame housekeeping: pressed keys are one-frame events. */
    endFrame() {
      pressed.clear();
    },
  };
}
