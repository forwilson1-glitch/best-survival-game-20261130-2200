// Ember Isle — staged scenes for screenshots. Each one sets the world to a
// fixed, readable moment (same seed, same layout, every run), paints it, and
// the caller waits for window.__shotReady. These are real renders of the
// game's own code, never edited pictures.
import { CLOCK, FIRE, WOLF } from './config.js';

function setPlayer(world, x, y, face) {
  const state = world.state;
  state.player.x = x;
  state.player.y = y;
  state.player.face = face;
}

function give(world, wood, stone, berry, meat, torch) {
  const inv = world.state.inventory;
  inv.wood = wood;
  inv.stone = stone;
  inv.berry = berry;
  inv.meat = meat;
  inv.torch = torch;
}

function addWolf(world, x, y) {
  world.state.wolves.push({ x, y, health: WOLF.health, biteCooldown: 0, flash: 0, dead: false, pace: 0 });
}

function addFire(world, x, y, fuel) {
  world.state.fires.push({ x, y, fuel: fuel ?? FIRE.fuelSeconds });
}

/** Stage one named scene and return the screen it should be drawn on. */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'day') {
    // Midday gathering: the player mid-chop beside a pine, pack filling up.
    state.clock = CLOCK.dayLength * 0.45;
    state.day = 1;
    setPlayer(world, 800, 620, -0.4);
    give(world, 4, 2, 5, 0, 0);
    state.gathered = 11;
    const tree = state.nodes.find((n) => n.kind === 'tree');
    if (tree) {
      tree.x = 856;
      tree.y = 590;
      tree.hitsLeft = 2;
    }
    const bush = state.nodes.find((n) => n.kind === 'bush');
    if (bush) {
      bush.x = 720;
      bush.y = 700;
    }
    state.player.swing = 0.2;
    return { screen: 'play', craftOpen: false };
  }
  if (name === 'night') {
    // Night two: a lit campfire, its safe ring, three wolves pacing the edge.
    state.clock = CLOCK.dayLength + 22;
    state.day = 2;
    setPlayer(world, 800, 640, Math.PI / 2);
    give(world, 3, 1, 4, 2, 1);
    state.gathered = 26;
    state.wolvesSlain = 1;
    state.health = 82;
    state.hunger = 54;
    addFire(world, 800, 600, 120);
    addWolf(world, 800, 600 - FIRE.safeRadius - 12);
    addWolf(world, 800 + FIRE.safeRadius + 18, 620);
    addWolf(world, 800 - FIRE.safeRadius - 6, 660);
    return { screen: 'play', craftOpen: false };
  }
  if (name === 'craft') {
    // Late afternoon: a full pack, the crafting panel open, a wall already built.
    state.clock = CLOCK.dayLength - 14;
    state.day = 1;
    setPlayer(world, 780, 600, 0);
    give(world, 9, 6, 7, 2, 1);
    state.gathered = 19;
    state.hunger = 71;
    addFire(world, 700, 560, 140);
    state.walls.push({ x: 880, y: 600, angle: Math.PI / 2, health: 40 });
    state.player.swing = 0;
    return { screen: 'play', craftOpen: true };
  }
  if (name === 'title') {
    // Title screen over a bright midday island (the title's own dim overlay
    // already darkens it; a dawn backdrop made it unreadably dark).
    state.clock = CLOCK.dayLength * 0.5;
    state.day = 1;
    setPlayer(world, 800, 600, -Math.PI / 2);
    return { screen: 'title', craftOpen: false };
  }
  // Unknown shot name: fall back to the title screen.
  return { screen: 'title', craftOpen: false };
}

export function shotNames() {
  return ['day', 'night', 'craft', 'title'];
}
