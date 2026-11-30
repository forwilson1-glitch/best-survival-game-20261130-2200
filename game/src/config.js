// Ember Isle — tuning numbers and the colour system in one place.
// Palette tokens (better-colors): one neutral ramp for panels, one warm
// amber accent for fire and primary actions, and one status hue per meaning
// (health red, hunger orange, night indigo). No token is borrowed for a
// role it was not made for.
export const WORLD = {
  width: 1600,
  height: 1200,
};

/** Fixed simulation step: the world advances in 1/60 s slices. */
export const STEP = 1 / 60;

/** localStorage key for the best run (days survived). */
export const BEST_KEY = 'ember-isle-best-days';

export const PLAYER = {
  radius: 16,
  speed: 175,
  gatherRange: 78,
  attackRange: 72,
  attackArc: 1.9, // radians of swing in front of the player
  attackDamage: 15,
  attackCooldown: 0.45,
};

export const CLOCK = {
  dayLength: 100, // seconds of daylight
  nightLength: 60, // seconds of night
  dawnLength: 8, // seconds of dawn/dusk blend at each edge
};

export const NEEDS = {
  hungerMax: 100,
  healthMax: 100,
  // Hunger drains over ~4 minutes of daylight; night outside firelight burns twice as fast.
  hungerDrainPerSecond: 100 / 240,
  nightHungerMultiplier: 2,
  healthRegenPerSecond: 1.4,
  regenHungerFloor: 40, // health only regrows while hunger stays above this
  starveDamagePerSecond: 2.5, // health lost while hunger sits at zero
  berryHunger: 18,
  meatHunger: 14,
  meatHealthCost: 2, // raw meat is filling but rough on the stomach
};

export const WOLF = {
  radius: 15,
  speed: 98,
  health: 30,
  biteDamage: 8,
  biteCooldown: 1.1,
  spawnPerNight: 2, // plus one more for each day already survived
  maxAlive: 7,
  // Wolves will not step inside a lit campfire's safe ring.
  fireSafeRadius: 150,
};

export const FIRE = {
  lightRadius: 175,
  safeRadius: 150,
  fuelSeconds: 150, // a campfire burns this long before it needs more wood
  refuelWood: 2, // wood spent to stoke a dying fire back to full
};

export const TORCH = {
  lightRadius: 115,
};

export const WALL = {
  health: 40,
  width: 46,
  height: 14,
};

// Crafting recipes: what each build costs and what it gives. The panel and
// the keys 1/2/3 share this one table, so costs can never drift apart.
export const RECIPES = [
  {
    id: 'campfire',
    key: '1',
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    blurb: 'Warm light. Wolves will not enter its ring.',
  },
  {
    id: 'torch',
    key: '2',
    name: 'Torch',
    cost: { wood: 2 },
    blurb: 'Carried light for the dark. Wolves still come.',
  },
  {
    id: 'wall',
    key: '3',
    name: 'Log Wall',
    cost: { wood: 4 },
    blurb: 'Blocks wolves. They will chew through it.',
  },
];

// Resource nodes scattered over the island. yieldPerHit is 1; hitsToEmpty is
// how many gathers a node survives before it is spent and regrows elsewhere.
export const NODES = {
  tree: { count: 14, hitsToEmpty: 3, gives: 'wood', label: 'Pine' },
  rock: { count: 9, hitsToEmpty: 3, gives: 'stone', label: 'Rock' },
  bush: { count: 10, hitsToEmpty: 3, gives: 'berry', label: 'Berry Bush' },
};

export const COLORS = {
  // Neutrals (panels, ink, paper)
  panel: 'rgba(14, 22, 18, 0.78)',
  panelEdge: 'rgba(245, 239, 221, 0.22)',
  ink: '#f5efdd',
  inkDim: '#cfc8ae',
  // Accent (fire amber) — the one primary action colour in the whole game
  accent: '#ffb347',
  accentDeep: '#ff7b24',
  // Status hues, each with exactly one meaning
  health: '#e05d4d',
  hunger: '#f0a13c',
  night: '#1a2340',
  // World
  grassA: '#4d7d3d',
  grassB: '#5d8f47',
  sand: '#d9c27a',
  water: '#2f6f8f',
  waterDeep: '#245a75',
  leaf: '#2e5d33',
  leafLight: '#6fae4e',
  trunk: '#6b4a2f',
  rock: '#8a8f98',
  rockDark: '#6a6f78',
  berry: '#c0392b',
  wolf: '#7d8590',
  wolfDark: '#565d68',
  playerShirt: '#c96f3b',
  playerSkin: '#e8b98a',
};

export const FONT = {
  // One family stack, system faces only: nothing to download, nothing to fail.
  ui: '"Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif',
  display: '"Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif',
};
