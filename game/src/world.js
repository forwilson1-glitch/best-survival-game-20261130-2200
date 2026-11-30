// Ember Isle — the game's rules and state, with no drawing and no browser
// in it. step() advances one fixed step and returns the events that happened
// (gathered, crafted, bitten, slain, dawn, nightfall, over), so the caller
// can play sounds and show toasts without the world knowing about screens.
// Nothing here allocates after createWorld returns, except event strings.
//
// The loop: gather wood, stone and berries by day; spend them on a campfire,
// a torch or log walls; at night wolves come out of the dark and will not
// enter a campfire's ring, so the day's work is the night's safety. Hunger
// falls all the time and twice as fast on a cold night outside the light.
import { CLOCK, FIRE, NEEDS, NODES, PLAYER, RECIPES, TORCH, WALL, WOLF, WORLD } from './config.js';

export const EVENT_GATHERED = 'gathered';
export const EVENT_CRAFTED = 'crafted';
export const EVENT_BITTEN = 'bitten';
export const EVENT_SLAIN = 'slain';
export const EVENT_WALL_BROKEN = 'wallBroken';
export const EVENT_FIRE_OUT = 'fireOut';
export const EVENT_DAWN = 'dawn';
export const EVENT_NIGHTFALL = 'nightfall';
export const EVENT_ATE = 'ate';
export const EVENT_OVER = 'over';
export const EVENT_TOO_FAR = 'tooFar';
export const EVENT_TOO_POOR = 'tooPoor';

const CYCLE = CLOCK.dayLength + CLOCK.nightLength;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    face: -Math.PI / 2,
    attackCooldown: 0,
    gatherCooldown: 0,
    swing: 0, // counts down while the axe swing is drawn
    hurtFlash: 0,
  };
  const inventory = { wood: 0, stone: 0, berry: 2, meat: 0, torch: 0 };
  const state = {
    player,
    inventory,
    health: NEEDS.healthMax,
    hunger: NEEDS.hungerMax,
    day: 1,
    clock: 0, // seconds into the current day/night cycle
    wasNight: false,
    over: false,
    nodes: [],
    wolves: [],
    fires: [],
    walls: [],
    particles: [],
    toasts: [],
    rain: 0, // seconds of rain left, 0 when dry
    rainTimer: 40,
    spawnTimer: 0,
    gathered: 0,
    wolvesSlain: 0,
    crafted: 0,
    bestDay: 0,
  };

  function scatterNodes() {
    state.nodes = [];
    for (const [kind, spec] of Object.entries(NODES)) {
      for (let i = 0; i < spec.count; i += 1) {
        state.nodes.push(makeNode(kind, spec));
      }
    }
  }

  function makeNode(kind, spec) {
    return {
      kind,
      x: random.range(70, WORLD.width - 70),
      y: random.range(70, WORLD.height - 70),
      hitsLeft: spec.hitsToEmpty,
      hitsTotal: spec.hitsToEmpty,
      respawnIn: 0,
      sway: random.range(0, Math.PI * 2),
    };
  }

  function toast(text) {
    state.toasts.push({ text, ttl: 3 });
    if (state.toasts.length > 4) state.toasts.shift();
  }

  function spawnParticle(x, y, kind, count) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x,
        y,
        vx: random.range(-40, 40),
        vy: random.range(-70, -10),
        life: random.range(0.4, 0.9),
        maxLife: 0.9,
        kind,
        size: random.range(2, 5),
      });
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.face = -Math.PI / 2;
    player.attackCooldown = 0;
    player.gatherCooldown = 0;
    player.swing = 0;
    player.hurtFlash = 0;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 2;
    inventory.meat = 0;
    inventory.torch = 0;
    state.health = NEEDS.healthMax;
    state.hunger = NEEDS.hungerMax;
    state.day = 1;
    state.clock = 0;
    state.wasNight = false;
    state.over = false;
    state.wolves = [];
    state.fires = [];
    state.walls = [];
    state.particles = [];
    state.toasts = [];
    state.rain = 0;
    state.rainTimer = 40;
    state.spawnTimer = 0;
    state.gathered = 0;
    state.wolvesSlain = 0;
    state.crafted = 0;
    scatterNodes();
  }

  function daylight() {
    // 1 in full day, 0 in full night, blending across dawn and dusk.
    const t = state.clock;
    const dawn = CLOCK.dawnLength;
    const dayEnd = CLOCK.dayLength;
    if (t < dawn) return t / dawn;
    if (t < dayEnd - dawn) return 1;
    if (t < dayEnd) return 1 - (t - (dayEnd - dawn)) / dawn;
    if (t < dayEnd + dawn) return (t - dayEnd) / dawn;
    return 0;
  }

  function isNight() {
    return state.clock >= CLOCK.dayLength;
  }

  function litFireNear(x, y, radius) {
    for (const fire of state.fires) {
      if (fire.fuel > 0 && distance(x, y, fire.x, fire.y) < radius) return fire;
    }
    return null;
  }

  function playerInFirelight() {
    return litFireNear(player.x, player.y, FIRE.safeRadius) !== null;
  }

  function nearestNode() {
    let best = null;
    let bestDist = PLAYER.gatherRange;
    for (const node of state.nodes) {
      if (node.hitsLeft <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y);
      if (d < bestDist) {
        best = node;
        bestDist = d;
      }
    }
    return best;
  }

  function nearestFire() {
    let best = null;
    let bestDist = 90;
    for (const fire of state.fires) {
      const d = distance(player.x, player.y, fire.x, fire.y);
      if (d < bestDist) {
        best = fire;
        bestDist = d;
      }
    }
    return best;
  }

  /** E key: stoke a dying campfire first, otherwise gather the nearest node. */
  function gather(events) {
    if (player.gatherCooldown > 0) return;
    const fire = nearestFire();
    if (fire && fire.fuel < 60 && inventory.wood >= FIRE.refuelWood) {
      inventory.wood -= FIRE.refuelWood;
      fire.fuel = FIRE.fuelSeconds;
      player.gatherCooldown = 0.35;
      toast('Stoked the campfire (+2 wood)');
      spawnParticle(fire.x, fire.y - 8, 'spark', 10);
      events.push(EVENT_CRAFTED);
      return;
    }
    const node = nearestNode();
    if (!node) {
      events.push(EVENT_TOO_FAR);
      return;
    }
    const spec = NODES[node.kind];
    player.gatherCooldown = 0.4;
    player.swing = 0.25;
    player.face = Math.atan2(node.y - player.y, node.x - player.x);
    node.hitsLeft -= 1;
    inventory[spec.gives] += 1;
    state.gathered += 1;
    spawnParticle(node.x, node.y - 10, node.kind === 'tree' ? 'leaf' : node.kind, 6);
    if (node.hitsLeft <= 0) {
      node.respawnIn = 45;
      toast(`${spec.label} spent — it will regrow elsewhere`);
    } else {
      toast(`+1 ${spec.gives}  (${node.hitsLeft} left on this ${spec.label.toLowerCase()})`);
    }
    events.push(EVENT_GATHERED);
  }

  /** Space or click: swing the axe at wolves in front of the player. */
  function attack(events) {
    if (player.attackCooldown > 0) return;
    player.attackCooldown = PLAYER.attackCooldown;
    player.swing = 0.3;
    let hitAny = false;
    for (const wolf of state.wolves) {
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d > PLAYER.attackRange + WOLF.radius) continue;
      const angleTo = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      let diff = Math.abs(angleTo - player.face);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.attackArc / 2 + 0.35) continue;
      wolf.health -= PLAYER.attackDamage;
      wolf.flash = 0.18;
      wolf.x += Math.cos(angleTo) * 14;
      wolf.y += Math.sin(angleTo) * 14;
      hitAny = true;
      spawnParticle(wolf.x, wolf.y, 'hit', 5);
      if (wolf.health <= 0) {
        wolf.dead = true;
        state.wolvesSlain += 1;
        inventory.meat += 2;
        toast('Wolf driven off — +2 meat (raw: filling, but rough)');
        events.push(EVENT_SLAIN);
      }
    }
    if (!hitAny) events.push(EVENT_TOO_FAR);
  }

  /** Build a recipe at the player's feet (campfire, wall) or into the pack (torch). */
  function craft(recipeId, events) {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    for (const [item, amount] of Object.entries(recipe.cost)) {
      if (inventory[item] < amount) {
        toast(`Need ${amount} ${item} for a ${recipe.name} (have ${inventory[item]})`);
        events.push(EVENT_TOO_POOR);
        return;
      }
    }
    for (const [item, amount] of Object.entries(recipe.cost)) inventory[item] -= amount;
    state.crafted += 1;
    if (recipeId === 'campfire') {
      const x = player.x + Math.cos(player.face) * 44;
      const y = player.y + Math.sin(player.face) * 44;
      state.fires.push({ x: clamp(x, 60, WORLD.width - 60), y: clamp(y, 60, WORLD.height - 60), fuel: FIRE.fuelSeconds });
      spawnParticle(x, y - 8, 'spark', 14);
      toast('Campfire lit — its ring is safe tonight');
    } else if (recipeId === 'torch') {
      inventory.torch += 1;
      toast('Torch ready — carried light for the dark');
    } else if (recipeId === 'wall') {
      const x = player.x + Math.cos(player.face) * 52;
      const y = player.y + Math.sin(player.face) * 52;
      state.walls.push({
        x: clamp(x, 40, WORLD.width - 40),
        y: clamp(y, 40, WORLD.height - 40),
        angle: player.face,
        health: WALL.health,
      });
      toast('Log wall raised — wolves must chew through it');
    }
    events.push(EVENT_CRAFTED);
  }

  function eat(kind, events) {
    if (kind === 'berry' && inventory.berry > 0) {
      inventory.berry -= 1;
      state.hunger = clamp(state.hunger + NEEDS.berryHunger, 0, NEEDS.hungerMax);
      toast('Ate a berry (+18 hunger)');
      events.push(EVENT_ATE);
    } else if (kind === 'meat' && inventory.meat > 0) {
      inventory.meat -= 1;
      state.hunger = clamp(state.hunger + NEEDS.meatHunger, 0, NEEDS.hungerMax);
      state.health = clamp(state.health - NEEDS.meatHealthCost, 0, NEEDS.healthMax);
      toast('Ate raw meat (+14 hunger, −2 health)');
      events.push(EVENT_ATE);
    }
  }

  function spawnWolf() {
    const edge = random.int(0, 3);
    let x;
    let y;
    if (edge === 0) { x = random.range(40, WORLD.width - 40); y = 40; }
    else if (edge === 1) { x = random.range(40, WORLD.width - 40); y = WORLD.height - 40; }
    else if (edge === 2) { x = 40; y = random.range(40, WORLD.height - 40); }
    else { x = WORLD.width - 40; y = random.range(40, WORLD.height - 40); }
    state.wolves.push({
      x, y, health: WOLF.health, biteCooldown: 0, flash: 0, dead: false,
      pace: random.range(0, Math.PI * 2),
    });
  }

  function stepWolves(dt, events) {
    for (const wolf of state.wolves) {
      if (wolf.dead) continue;
      wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
      wolf.flash = Math.max(0, wolf.flash - dt);
      const dPlayer = distance(wolf.x, wolf.y, player.x, player.y);
      const fire = litFireNear(wolf.x, wolf.y, FIRE.safeRadius + 6);
      let tx = player.x;
      let ty = player.y;
      let speed = WOLF.speed;
      if (fire) {
        // The ring holds: pace around the fire's edge instead of stepping in.
        const angle = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
        wolf.pace += dt * 0.7;
        tx = fire.x + Math.cos(angle + 0.35) * (FIRE.safeRadius + 8);
        ty = fire.y + Math.sin(angle + 0.35) * (FIRE.safeRadius + 8);
        speed = WOLF.speed * 0.55;
      }
      // A wall in the way gets chewed, not walked through.
      let blocked = false;
      for (const wall of state.walls) {
        const dx = wolf.x - wall.x;
        const dy = wolf.y - wall.y;
        const along = Math.abs(dx * Math.cos(wall.angle) + dy * Math.sin(wall.angle));
        const across = Math.abs(-dx * Math.sin(wall.angle) + dy * Math.cos(wall.angle));
        if (along < WALL.width / 2 + WOLF.radius && across < WALL.height / 2 + WOLF.radius) {
          blocked = true;
          if (wolf.biteCooldown <= 0) {
            wolf.biteCooldown = WOLF.biteCooldown;
            wall.health -= 10;
            spawnParticle(wall.x, wall.y, 'wood', 4);
            if (wall.health <= 0) {
              wall.broken = true;
              toast('A log wall was chewed through!');
              events.push(EVENT_WALL_BROKEN);
            }
          }
          break;
        }
      }
      if (blocked) continue;
      const d = Math.hypot(tx - wolf.x, ty - wolf.y);
      if (d > 1) {
        wolf.x += ((tx - wolf.x) / d) * speed * dt;
        wolf.y += ((ty - wolf.y) / d) * speed * dt;
      }
      wolf.x = clamp(wolf.x, 20, WORLD.width - 20);
      wolf.y = clamp(wolf.y, 20, WORLD.height - 20);
      if (!fire && dPlayer < WOLF.radius + PLAYER.radius + 8 && wolf.biteCooldown <= 0) {
        wolf.biteCooldown = WOLF.biteCooldown;
        state.health = clamp(state.health - WOLF.biteDamage, 0, NEEDS.healthMax);
        player.hurtFlash = 0.35;
        const away = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        player.x = clamp(player.x + Math.cos(away) * 18, 20, WORLD.width - 20);
        player.y = clamp(player.y + Math.sin(away) * 18, 20, WORLD.height - 20);
        toast('A wolf bit you! (−8 health)');
        events.push(EVENT_BITTEN);
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead);
    state.walls = state.walls.filter((w) => !w.broken);
  }

  function step(dt, input) {
    const events = [];
    if (state.over) return events;

    // --- the clock: dawn, day, dusk, night, then a new day ---
    state.clock += dt;
    if (state.clock >= CYCLE) {
      state.clock -= CYCLE;
      state.day += 1;
      events.push(EVENT_DAWN);
      toast(`Day ${state.day} — the island wakes`);
    }
    const night = isNight();
    if (night && !state.wasNight) {
      events.push(EVENT_NIGHTFALL);
      toast('Night falls — wolves hunt. Get to the fire!');
      state.spawnTimer = 1.5;
    }
    if (!night && state.wasNight) {
      state.wolves = [];
      toast('Dawn breaks — the wolves melt back into the trees');
    }
    state.wasNight = night;

    // --- weather: occasional daytime showers ---
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      if (state.rain > 0) {
        state.rain = 0;
        state.rainTimer = random.range(35, 70);
      } else if (!night && random.next() < 0.45) {
        state.rain = random.range(8, 18);
        state.rainTimer = state.rain;
        toast('Rain rolls in — the island drinks');
      } else {
        state.rainTimer = random.range(25, 50);
      }
    }
    if (state.rain > 0) state.rain -= dt;

    // --- movement ---
    const move = input.moveVector();
    if (move.x !== 0 || move.y !== 0) {
      player.face = Math.atan2(move.y, move.x);
      const nx = clamp(player.x + move.x * PLAYER.speed * dt, 24, WORLD.width - 24);
      const ny = clamp(player.y + move.y * PLAYER.speed * dt, 24, WORLD.height - 24);
      // Walls block the player too.
      let blocked = false;
      for (const wall of state.walls) {
        const dx = nx - wall.x;
        const dy = ny - wall.y;
        const along = Math.abs(dx * Math.cos(wall.angle) + dy * Math.sin(wall.angle));
        const across = Math.abs(-dx * Math.sin(wall.angle) + dy * Math.cos(wall.angle));
        if (along < WALL.width / 2 + PLAYER.radius && across < WALL.height / 2 + PLAYER.radius) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        player.x = nx;
        player.y = ny;
      }
    }
    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.gatherCooldown = Math.max(0, player.gatherCooldown - dt);
    player.swing = Math.max(0, player.swing - dt);
    player.hurtFlash = Math.max(0, player.hurtFlash - dt);

    // --- actions ---
    if (input.wasPressed('gather')) gather(events);
    if (input.wasPressed('attack')) attack(events);
    if (input.wasPressed('eatBerry')) eat('berry', events);
    if (input.wasPressed('eatMeat')) eat('meat', events);
    const craftRequest = input.takeCraftRequest();
    if (craftRequest) craft(craftRequest, events);
    const click = input.takeClick();
    if (click && click.startsWith('craft:')) craft(click.slice(6), events);
    else if (click === 'eatBerry') eat('berry', events);
    else if (click === 'eatMeat') eat('meat', events);
    else if (click === 'world') attack(events); // a click on the world swings the axe there

    // --- needs: hunger always falls; health follows ---
    const inLight = playerInFirelight();
    const drain = NEEDS.hungerDrainPerSecond * (night && !inLight ? NEEDS.nightHungerMultiplier : 1) * dt;
    state.hunger = clamp(state.hunger - drain, 0, NEEDS.hungerMax);
    if (state.hunger <= 0) {
      state.health = clamp(state.health - NEEDS.starveDamagePerSecond * dt, 0, NEEDS.healthMax);
    } else if (!night && state.hunger > NEEDS.regenHungerFloor) {
      state.health = clamp(state.health + NEEDS.healthRegenPerSecond * dt, 0, NEEDS.healthMax);
    }

    // --- campfires burn down ---
    for (const fire of state.fires) {
      fire.fuel = Math.max(0, fire.fuel - dt);
      if (fire.fuel > 0 && random.next() < dt * 6) {
        spawnParticle(fire.x + random.range(-8, 8), fire.y - 6, 'spark', 1);
      }
      if (fire.fuel <= 0 && !fire.announced) {
        fire.announced = true;
        toast('A campfire burned out — stoke it or build anew');
        events.push(EVENT_FIRE_OUT);
      }
    }

    // --- nodes regrow elsewhere after a while ---
    for (const node of state.nodes) {
      if (node.hitsLeft <= 0) {
        node.respawnIn -= dt;
        if (node.respawnIn <= 0) {
          const spec = NODES[node.kind];
          const fresh = makeNode(node.kind, spec);
          node.x = fresh.x;
          node.y = fresh.y;
          node.hitsLeft = spec.hitsToEmpty;
        }
      }
    }

    // --- wolves: more arrive through the night ---
    if (night) {
      state.spawnTimer -= dt;
      const wanted = Math.min(WOLF.spawnPerNight + state.day - 1, WOLF.maxAlive);
      if (state.spawnTimer <= 0 && state.wolves.length < wanted) {
        spawnWolf();
        state.spawnTimer = random.range(6, 11);
      }
    }
    stepWolves(dt, events);

    // --- particles and toasts age out ---
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
      state.toasts[i].ttl -= dt;
      if (state.toasts[i].ttl <= 0) state.toasts.splice(i, 1);
    }

    if (state.health <= 0) {
      state.over = true;
      state.bestDay = Math.max(state.bestDay, state.day);
      events.push(EVENT_OVER);
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    gather,
    attack,
    craft,
    eat,
    daylight,
    isNight,
    playerInFirelight,
    nearestNode,
  };
}
