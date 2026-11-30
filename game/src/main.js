// Ember Isle — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the island layout. ?shot=day|night|craft|title (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot. window.__ember exposes the
// live state for play-testing (never used by the game itself).
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_CRAFT_PANEL, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(text) {
  status.textContent = text;
}

function playEventSound(event) {
  if (event === 'gathered') sound.gather();
  else if (event === 'crafted') sound.craft();
  else if (event === 'bitten') sound.bite();
  else if (event === 'slain') sound.slain();
  else if (event === 'ate') sound.eat();
  else if (event === 'nightfall') sound.nightfall();
  else if (event === 'dawn') sound.dawn();
  else if (event === 'over') sound.over();
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.daylightValue = world.daylight();
  const shotInput = createInput(canvas);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {
      input: shotInput,
      mouse: { x: -1, y: -1 },
      craftOpen: scene.craftOpen,
      best: readBest(),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let craftOpen = false;
  let accumulator = 0;
  let last = performance.now();

  // Test hook: the live world, screen and helpers a play-test can drive.
  window.__ember = {
    state: world.state,
    get screen() {
      return screen;
    },
    start() {
      screen = SCREEN_PLAY;
    },
    press(action) {
      input.debugPress(action);
    },
  };

  function startPlay() {
    world.reset();
    screen = SCREEN_PLAY;
    craftOpen = false;
    announce('Day 1 — gather wood, stone and berries before dark.');
  }

  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    if (input.wasPressed(ACTION_MUTE)) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }

    if (screen === SCREEN_TITLE) {
      if (input.wasPressed(ACTION_CONFIRM) || input.takeClick() === 'world') startPlay();
    } else if (screen === SCREEN_PLAY) {
      if (input.wasPressed(ACTION_PAUSE)) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else {
        if (input.wasPressed(ACTION_CRAFT_PANEL)) craftOpen = !craftOpen;
        // Peek only: the world consumes the click itself (craft buttons,
        // food slots, or an axe swing at the clicked spot).
        if (input.peekClick() === 'toggleCraft') craftOpen = !craftOpen;
        accumulator += elapsed;
        while (accumulator >= STEP) {
          accumulator -= STEP;
          const events = world.step(STEP, input);
          for (const event of events) playEventSound(event);
          if (events.includes('over')) {
            screen = SCREEN_OVER;
            if (world.state.day - 1 > best) {
              best = world.state.day - 1;
              saveBest(best);
            }
            announce(`The island keeps you. You survived ${world.state.day - 1} nights.`);
          }
        }
        // The HUD reads the light level every frame.
        world.state.daylightValue = world.daylight();
        const hp = Math.ceil(world.state.health);
        const hg = Math.ceil(world.state.hunger);
        announce(
          `Day ${world.state.day}, ${world.isNight() ? 'night' : 'day'}. Health ${hp}, hunger ${hg}. ` +
          `Wood ${world.state.inventory.wood}, stone ${world.state.inventory.stone}, ` +
          `berries ${world.state.inventory.berry}.`,
        );
      }
    } else if (screen === SCREEN_PAUSED) {
      if (input.wasPressed(ACTION_PAUSE)) {
        screen = SCREEN_PLAY;
        announce('Back to the island.');
      }
    } else if (screen === SCREEN_OVER) {
      if (input.wasPressed(ACTION_RESTART)) startPlay();
    }

    input.clearClickRegions();
    renderer.draw(world.state, screen, {
      input,
      mouse: input.mouse(),
      craftOpen,
      best,
    });
    input.endFrame();
    requestAnimationFrame(frame);
  }

  world.state.daylightValue = world.daylight();
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
