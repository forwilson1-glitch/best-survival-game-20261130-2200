// Ember Isle — everything the eye sees, drawn on one canvas. The world is
// painted top-down (water, island, nodes, walls, fires, wolves, the player,
// particles, rain), then a night overlay with light punched out around every
// flame, then the HUD in the same art as the world: health and hunger bars,
// a day dial, inventory slots and a crafting panel. Clickable HUD regions
// register themselves with the input each frame they are drawn.
import { CLOCK, COLORS, FIRE, FONT, NEEDS, RECIPES, TORCH, WALL, WOLF, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW_W = 1280;
const VIEW_H = 800;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, fraction, fill, label, valueText) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  if (fraction > 0) {
    roundRect(ctx, x + 2, y + 2, Math.max(6, (w - 4) * fraction), h - 4, (h - 4) / 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 12px ${FONT.ui}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 10, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 10, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW_W;
  dark.height = VIEW_H;
  const dctx = dark.getContext('2d');
  const grassTufts = [];
  for (let i = 0; i < 90; i += 1) {
    grassTufts.push({
      x: 40 + ((i * 137.5) % (WORLD.width - 80)),
      y: 40 + ((i * 89.3) % (WORLD.height - 80)),
      s: 0.7 + ((i * 7) % 10) / 14,
    });
  }

  function drawWater(camX, camY) {
    ctx.fillStyle = COLORS.waterDeep;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = COLORS.water;
    ctx.beginPath();
    ctx.ellipse(
      WORLD.width / 2 - camX, WORLD.height / 2 - camY,
      WORLD.width / 2 + 90, WORLD.height / 2 + 70, 0, 0, Math.PI * 2,
    );
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const t = (performance.now() / 2400 + i * 0.7) % 1;
      ctx.globalAlpha = 0.35 * (1 - t);
      ctx.beginPath();
      ctx.ellipse(
        WORLD.width / 2 - camX, WORLD.height / 2 - camY,
        (WORLD.width / 2 + 100) * (0.55 + t * 0.45), (WORLD.height / 2 + 80) * (0.55 + t * 0.45),
        0, 0, Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawIsland(camX, camY, daylight) {
    ctx.fillStyle = COLORS.sand;
    ctx.beginPath();
    ctx.ellipse(WORLD.width / 2 - camX, WORLD.height / 2 - camY, WORLD.width / 2, WORLD.height / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = daylight > 0.5 ? COLORS.grassB : COLORS.grassA;
    ctx.beginPath();
    ctx.ellipse(
      WORLD.width / 2 - camX, WORLD.height / 2 - camY,
      WORLD.width / 2 - 34, WORLD.height / 2 - 30, 0, 0, Math.PI * 2,
    );
    ctx.fill();
    ctx.strokeStyle = 'rgba(46, 93, 51, 0.5)';
    ctx.lineWidth = 3;
    for (const tuft of grassTufts) {
      const x = tuft.x - camX;
      const y = tuft.y - camY;
      if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
      ctx.beginPath();
      ctx.moveTo(x - 4 * tuft.s, y);
      ctx.lineTo(x - 1 * tuft.s, y - 8 * tuft.s);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1 * tuft.s, y - 9 * tuft.s);
      ctx.moveTo(x + 4 * tuft.s, y);
      ctx.lineTo(x + 5 * tuft.s, y - 7 * tuft.s);
      ctx.stroke();
    }
  }

  function drawNode(node, camX, camY, time) {
    const x = node.x - camX;
    const y = node.y - camY;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
    const sway = Math.sin(time * 1.2 + node.sway) * 2;
    const spent = node.hitsLeft <= 0;
    ctx.globalAlpha = spent ? 0.25 : 1;
    if (node.kind === 'tree') {
      ctx.fillStyle = COLORS.trunk;
      ctx.fillRect(x - 4, y - 6, 8, 18);
      ctx.fillStyle = COLORS.leaf;
      ctx.beginPath();
      ctx.arc(x + sway, y - 22, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.leafLight;
      ctx.beginPath();
      ctx.arc(x + sway - 6, y - 28, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = COLORS.rockDark;
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 8);
      ctx.lineTo(x - 10, y - 14);
      ctx.lineTo(x + 8, y - 16);
      ctx.lineTo(x + 18, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.rock;
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 4);
      ctx.lineTo(x - 7, y - 10);
      ctx.lineTo(x + 6, y - 11);
      ctx.lineTo(x + 12, y + 4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = COLORS.leaf;
      ctx.beginPath();
      ctx.arc(x - 8, y, 11, 0, Math.PI * 2);
      ctx.arc(x + 8, y - 2, 11, 0, Math.PI * 2);
      ctx.arc(x, y - 9, 12, 0, Math.PI * 2);
      ctx.fill();
      if (node.hitsLeft > 0) {
        ctx.fillStyle = COLORS.berry;
        ctx.beginPath();
        ctx.arc(x - 9, y - 6, 3.5, 0, Math.PI * 2);
        ctx.arc(x + 7, y - 10, 3.5, 0, Math.PI * 2);
        ctx.arc(x + 2, y - 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (!spent && node.hitsLeft < node.hitsTotal) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(x - 14, y + 14, 28, 4);
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(x - 14, y + 14, 28 * (node.hitsLeft / node.hitsTotal), 4);
    }
  }

  function drawWall(wall, camX, camY) {
    ctx.save();
    ctx.translate(wall.x - camX, wall.y - camY);
    ctx.rotate(wall.angle);
    ctx.fillStyle = '#7a5230';
    roundRect(ctx, -WALL.width / 2, -WALL.height / 2, WALL.width, WALL.height, 6);
    ctx.fill();
    ctx.fillStyle = '#9c6b3f';
    for (let i = -1; i <= 1; i += 1) {
      ctx.fillRect(-WALL.width / 2 + 4 + i * 14, -WALL.height / 2 + 2, 10, WALL.height - 4);
    }
    ctx.restore();
    if (wall.health < WALL.health) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(wall.x - camX - 20, wall.y - camY - 26, 40, 5);
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(wall.x - camX - 20, wall.y - camY - 26, 40 * (wall.health / WALL.health), 5);
    }
  }

  function drawFire(fire, camX, camY, time) {
    const x = fire.x - camX;
    const y = fire.y - camY;
    const lit = fire.fuel > 0;
    const flicker = lit ? 1 + Math.sin(time * 9 + fire.x) * 0.12 : 0;
    const glowR = FIRE.lightRadius * flicker;
    const glow = ctx.createRadialGradient(x, y, 8, x, y, glowR);
    glow.addColorStop(0, lit ? 'rgba(255, 179, 71, 0.5)' : 'rgba(120,120,120,0.10)');
    glow.addColorStop(1, 'rgba(255, 123, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();
    // Stone ring.
    ctx.fillStyle = COLORS.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 11, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Log teepee.
    ctx.strokeStyle = COLORS.trunk;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 4);
    ctx.lineTo(x + 2, y - 8);
    ctx.moveTo(x + 10, y + 4);
    ctx.lineTo(x - 2, y - 8);
    ctx.stroke();
    if (lit) {
      ctx.fillStyle = COLORS.accentDeep;
      ctx.beginPath();
      ctx.moveTo(x, y - 20 * flicker);
      ctx.quadraticCurveTo(x + 9, y - 4, x, y + 4);
      ctx.quadraticCurveTo(x - 9, y - 4, x, y - 20 * flicker);
      ctx.fill();
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.moveTo(x, y - 12 * flicker);
      ctx.quadraticCurveTo(x + 5, y - 2, x, y + 4);
      ctx.quadraticCurveTo(x - 5, y - 2, x, y - 12 * flicker);
      ctx.fill();
      if (fire.fuel < 40) {
        ctx.fillStyle = COLORS.ink;
        ctx.font = `700 11px ${FONT.ui}`;
        ctx.textAlign = 'center';
        ctx.fillText('LOW — press E to stoke', x, y - 30);
      }
    }
    // The safe ring, faintly drawn so the player can read it.
    if (lit) {
      ctx.strokeStyle = 'rgba(255, 179, 71, 0.35)';
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, FIRE.safeRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawWolf(wolf, camX, camY, time) {
    const x = wolf.x - camX;
    const y = wolf.y - camY;
    if (x < -50 || x > VIEW_W + 50 || y < -50 || y > VIEW_H + 50) return;
    const bob = Math.sin(time * 10 + wolf.x) * 2;
    const body = wolf.flash > 0 ? '#d8d8d8' : COLORS.wolf;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.wolfDark;
    ctx.beginPath();
    ctx.arc(x + 18, y - 6 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 12, y - 12 + bob);
    ctx.lineTo(x + 15, y - 20 + bob);
    ctx.lineTo(x + 19, y - 13 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.arc(x + 21, y - 8 + bob, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = body;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 6 + bob);
    ctx.lineTo(x - 16, y + 14);
    ctx.moveTo(x + 10, y + 6 + bob);
    ctx.lineTo(x + 14, y + 14);
    ctx.stroke();
    if (wolf.health < WOLF.health) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 16, y - 28 + bob, 32, 5);
      ctx.fillStyle = COLORS.health;
      ctx.fillRect(x - 16, y - 28 + bob, 32 * (wolf.health / WOLF.health), 5);
    }
  }

  function drawPlayer(player, camX, camY, time, daylight) {
    const x = player.x - camX;
    const y = player.y - camY;
    const bob = Math.sin(time * 8) * 1.5;
    // Torch glow follows the player when one is carried.
    if (player.torchCarried) {
      const glow = ctx.createRadialGradient(x, y, 6, x, y, TORCH.lightRadius);
      glow.addColorStop(0, 'rgba(255, 179, 71, 0.30)');
      glow.addColorStop(1, 'rgba(255, 123, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, TORCH.lightRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a survivor in a rust-orange jacket with a pack.
    ctx.fillStyle = '#5d4a33';
    ctx.beginPath();
    ctx.arc(x - 6, y + 2 + bob, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.playerShirt;
    ctx.beginPath();
    ctx.arc(x, y + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.playerSkin;
    ctx.beginPath();
    ctx.arc(x, y - 12 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    // Wide-brim hat.
    ctx.fillStyle = '#8a6b3f';
    ctx.beginPath();
    ctx.ellipse(x, y - 16 + bob, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - 18 + bob, 6, Math.PI, 0);
    ctx.fill();
    // Axe swing arc while gathering or fighting.
    if (player.swing > 0) {
      const sweep = (0.3 - player.swing) / 0.3;
      const a0 = player.face - 1.1 + sweep * 1.6;
      ctx.strokeStyle = 'rgba(245,239,221,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 34, a0, a0 + 0.7);
      ctx.stroke();
      ctx.fillStyle = '#c8ccd4';
      const hx = x + Math.cos(a0 + 0.35) * 34;
      const hy = y + Math.sin(a0 + 0.35) * 34;
      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (player.hurtFlash > 0) {
      ctx.fillStyle = `rgba(224, 93, 77, ${player.hurtFlash * 0.9})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    void daylight;
  }

  function drawParticles(particles, camX, camY) {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      if (p.kind === 'spark') ctx.fillStyle = '#ffcf6e';
      else if (p.kind === 'leaf') ctx.fillStyle = COLORS.leafLight;
      else if (p.kind === 'hit') ctx.fillStyle = '#ffffff';
      else if (p.kind === 'wood') ctx.fillStyle = '#9c6b3f';
      else if (p.kind === 'tree') ctx.fillStyle = COLORS.leafLight;
      else if (p.kind === 'rock') ctx.fillStyle = COLORS.rock;
      else ctx.fillStyle = COLORS.berry;
      ctx.fillRect(p.x - camX - p.size / 2, p.y - camY - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawRain(rain, time) {
    if (rain <= 0) return;
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const rx = ((i * 173 + time * 420) % (VIEW_W + 40)) - 20;
      const ry = ((i * 97 + time * 640) % (VIEW_H + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 14);
    }
    ctx.stroke();
  }

  function drawNight(state, camX, camY) {
    const daylight = state.daylightValue;
    const darkness = (1 - daylight) * 0.66;
    if (darkness <= 0.01) return;
    dctx.clearRect(0, 0, VIEW_W, VIEW_H);
    dctx.fillStyle = `rgba(16, 22, 54, ${darkness})`;
    dctx.fillRect(0, 0, VIEW_W, VIEW_H);
    dctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const fire of state.fires) {
      if (fire.fuel > 0) holes.push({ x: fire.x - camX, y: fire.y - camY, r: FIRE.lightRadius });
    }
    if (state.inventory.torch > 0) {
      holes.push({ x: state.player.x - camX, y: state.player.y - camY, r: TORCH.lightRadius });
    }
    for (const hole of holes) {
      const g = dctx.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath();
      dctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      dctx.fill();
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
    // Stars prick through once it is truly dark.
    if (daylight < 0.25) {
      ctx.fillStyle = `rgba(255,255,255,${(0.25 - daylight) * 2.4})`;
      for (let i = 0; i < 40; i += 1) {
        const sx = (i * 211) % VIEW_W;
        const sy = (i * 131) % 260;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }

  function drawInventory(state, input, mouse) {
    const slots = [
      { id: 'wood', label: 'Wood', count: state.inventory.wood, color: '#9c6b3f' },
      { id: 'stone', label: 'Stone', count: state.inventory.stone, color: COLORS.rock },
      { id: 'berry', label: 'Berry', count: state.inventory.berry, color: COLORS.berry, click: 'eatBerry', hint: 'Q to eat' },
      { id: 'meat', label: 'Meat', count: state.inventory.meat, color: '#b06a5a', click: 'eatMeat', hint: 'R to eat' },
      { id: 'torch', label: 'Torch', count: state.inventory.torch, color: COLORS.accent },
    ];
    const slotW = 86;
    const slotH = 52;
    const gap = 8;
    const x0 = 16;
    const y0 = VIEW_H - slotH - 16;
    ctx.font = `700 12px ${FONT.ui}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // The label sits over the island's sand edge, where dim ink on pale sand
    // fails contrast: give it the same dark pill the toasts use.
    const label = 'PACK — click food to eat';
    const labelW = ctx.measureText(label).width + 20;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, x0 - 6, y0 - 24, labelW, 20, 8);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(label, x0 + 4, y0 - 9);
    slots.forEach((slot, i) => {
      const x = x0 + i * (slotW + gap);
      const hover = mouse.x >= x && mouse.x <= x + slotW && mouse.y >= y0 && mouse.y <= y0 + slotH;
      ctx.fillStyle = hover && slot.click ? 'rgba(255, 179, 71, 0.22)' : COLORS.panel;
      roundRect(ctx, x, y0, slotW, slotH, 10);
      ctx.fill();
      ctx.strokeStyle = COLORS.panelEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = slot.color;
      ctx.beginPath();
      ctx.arc(x + 16, y0 + 18, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 15px ${FONT.ui}`;
      ctx.fillText(String(slot.count), x + 30, y0 + 23);
      ctx.fillStyle = COLORS.inkDim;
      ctx.font = `400 11px ${FONT.ui}`;
      ctx.fillText(slot.label, x + 10, y0 + 42);
      if (slot.click) input.registerClickRegion(slot.click, x, y0, slotW, slotH);
    });
  }

  function drawCraftPanel(state, input, mouse, open) {
    if (!open) {
      ctx.fillStyle = COLORS.panel;
      roundRect(ctx, VIEW_W - 218, 16, 202, 34, 10);
      ctx.fill();
      ctx.strokeStyle = COLORS.panelEdge;
      ctx.stroke();
      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 13px ${FONT.ui}`;
      ctx.textAlign = 'left';
      ctx.fillText('Craft  [C]', VIEW_W - 204, 38);
      input.registerClickRegion('toggleCraft', VIEW_W - 218, 16, 202, 34);
      return;
    }
    const w = 268;
    const h = 34 + RECIPES.length * 64 + 12;
    const x = VIEW_W - w - 16;
    const y = 16;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 14px ${FONT.ui}`;
    ctx.textAlign = 'left';
    ctx.fillText('Craft  [C to close]', x + 14, y + 24);
    RECIPES.forEach((recipe, i) => {
      const ry = y + 34 + i * 64;
      const affordable = Object.entries(recipe.cost).every(([item, n]) => state.inventory[item] >= n);
      const hover = mouse.x >= x + 8 && mouse.x <= x + w - 8 && mouse.y >= ry && mouse.y <= ry + 56;
      ctx.fillStyle = hover ? 'rgba(255, 179, 71, 0.16)' : 'rgba(255,255,255,0.04)';
      roundRect(ctx, x + 8, ry, w - 16, 56, 8);
      ctx.fill();
      ctx.fillStyle = affordable ? COLORS.accent : COLORS.inkDim;
      ctx.font = `700 13px ${FONT.ui}`;
      ctx.fillText(`[${recipe.key}] ${recipe.name}`, x + 20, ry + 20);
      ctx.fillStyle = COLORS.inkDim;
      ctx.font = `400 11px ${FONT.ui}`;
      const costText = Object.entries(recipe.cost).map(([item, n]) => `${n} ${item}`).join(' + ');
      ctx.fillText(costText, x + 20, ry + 38);
      ctx.fillText(affordable ? 'Ready' : 'Need more', x + w - 66, ry + 20);
      input.registerClickRegion(`craft:${recipe.id}`, x + 8, ry, w - 16, 56);
    });
  }

  function drawHud(state, input, mouse, craftOpen) {
    // Top-left: vitals.
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, 16, 16, 300, 86, 12);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    bar(ctx, 28, 28, 276, 20, state.health / NEEDS.healthMax, COLORS.health, 'HEALTH', String(Math.ceil(state.health)));
    bar(ctx, 28, 54, 276, 20, state.hunger / NEEDS.hungerMax, COLORS.hunger, 'HUNGER', String(Math.ceil(state.hunger)));
    ctx.fillStyle = COLORS.inkDim;
    ctx.font = `400 11px ${FONT.ui}`;
    ctx.textAlign = 'left';
    ctx.fillText(state.hunger <= 0 ? 'Starving! Eat something — Q for berries' : 'Berries restore hunger · Q to eat', 28, 92);

    // Day dial: sun and moon on a small arc.
    const cx = 352;
    const cy = 56;
    ctx.fillStyle = COLORS.panel;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    const cycle = CLOCK.dayLength + CLOCK.nightLength;
    const angle = (state.clock / cycle) * Math.PI * 2 - Math.PI / 2;
    const ox = cx + Math.cos(angle) * 20;
    const oy = cy + Math.sin(angle) * 20;
    if (state.clock < CLOCK.dayLength) {
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.arc(ox, oy, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#dfe6ff';
      ctx.beginPath();
      ctx.arc(ox, oy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.panel;
      ctx.beginPath();
      ctx.arc(ox + 3, oy - 2, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 13px ${FONT.ui}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day}`, cx, cy + 52);
    ctx.font = `400 11px ${FONT.ui}`;
    ctx.fillStyle = COLORS.inkDim;
    ctx.fillText(state.clock < CLOCK.dayLength ? 'Daylight' : 'Night — wolves hunt', cx, cy + 68);

    // Top-centre: score strip.
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, VIEW_W / 2 - 150, 16, 300, 30, 10);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 13px ${FONT.ui}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `Survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'}  ·  ${state.gathered} gathered  ·  ${state.wolvesSlain} wolves driven off`,
      VIEW_W / 2, 36,
    );

    drawInventory(state, input, mouse);
    drawCraftPanel(state, input, mouse, craftOpen);

    // Toasts, newest last, fading.
    ctx.textAlign = 'center';
    state.toasts.forEach((toast, i) => {
      const alpha = Math.min(1, toast.ttl);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = COLORS.panel;
      const tw = ctx.measureText(toast.text).width + 28;
      roundRect(ctx, VIEW_W / 2 - tw / 2, 64 + i * 30, tw, 24, 8);
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.font = `400 13px ${FONT.ui}`;
      ctx.fillText(toast.text, VIEW_W / 2, 64 + i * 30 + 17);
      ctx.globalAlpha = 1;
    });

    // Controls hint, bottom-right: pill background, same contrast reason as the pack label.
    const hint = 'WASD move · E gather / stoke · Space swing axe · C craft · P pause · M sound';
    ctx.textAlign = 'right';
    ctx.font = `400 12px ${FONT.ui}`;
    const hintW = ctx.measureText(hint).width + 20;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, VIEW_W - 16 - hintW, VIEW_H - 30, hintW, 20, 8);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(hint, VIEW_W - 26, VIEW_H - 15);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10, 18, 26, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.accent;
    ctx.font = `800 64px ${FONT.display}`;
    ctx.fillText('EMBER ISLE', VIEW_W / 2, 250);
    ctx.fillStyle = COLORS.ink;
    ctx.font = `400 20px ${FONT.ui}`;
    ctx.fillText('One survivor. One island. Survive the nights.', VIEW_W / 2, 292);
    ctx.fillStyle = COLORS.inkDim;
    ctx.font = `400 15px ${FONT.ui}`;
    ctx.fillText('Gather wood, stone and berries by day. Build a campfire before dark —', VIEW_W / 2, 350);
    ctx.fillText('wolves will not enter its ring. Eat to stay alive. See how many dawns you reach.', VIEW_W / 2, 374);
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 18px ${FONT.ui}`;
    ctx.fillText('Press Enter or click to play', VIEW_W / 2, 440);
    ctx.fillStyle = COLORS.inkDim;
    ctx.font = `400 14px ${FONT.ui}`;
    ctx.fillText('WASD / arrows — move    E — gather & stoke    Space — swing axe', VIEW_W / 2, 486);
    ctx.fillText('Q — eat berry    R — eat meat    C — craft    P — pause', VIEW_W / 2, 510);
    if (best > 0) {
      ctx.fillStyle = COLORS.ink;
      ctx.font = `700 15px ${FONT.ui}`;
      ctx.fillText(`Best run: ${best} day${best === 1 ? '' : 's'} survived`, VIEW_W / 2, 556);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 18, 26, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.ink;
    ctx.font = `800 44px ${FONT.display}`;
    ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.fillStyle = COLORS.inkDim;
    ctx.font = `400 16px ${FONT.ui}`;
    ctx.fillText('Press P to keep surviving', VIEW_W / 2, VIEW_H / 2 + 26);
  }

  function drawGameOver(state) {
    ctx.fillStyle = 'rgba(20, 8, 8, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.health;
    ctx.font = `800 52px ${FONT.display}`;
    ctx.fillText('The island keeps you.', VIEW_W / 2, 300);
    ctx.fillStyle = COLORS.ink;
    ctx.font = `400 19px ${FONT.ui}`;
    ctx.fillText(
      `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'}, gathered ${state.gathered} resources and drove off ${state.wolvesSlain} wolves.`,
      VIEW_W / 2, 348,
    );
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 18px ${FONT.ui}`;
    ctx.fillText('Press Enter to try again', VIEW_W / 2, 410);
  }

  function draw(state, screen, ui) {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const time = performance.now() / 1000;
    const player = state.player;
    const camX = Math.max(0, Math.min(WORLD.width - VIEW_W, player.x - VIEW_W / 2));
    const camY = Math.max(0, Math.min(WORLD.height - VIEW_H, player.y - VIEW_H / 2));
    const daylight = state.daylightValue;

    drawWater(camX, camY);
    drawIsland(camX, camY, daylight);
    for (const node of state.nodes) drawNode(node, camX, camY, time);
    for (const wall of state.walls) drawWall(wall, camX, camY);
    for (const fire of state.fires) drawFire(fire, camX, camY, time);
    for (const wolf of state.wolves) drawWolf(wolf, camX, camY, time);
    player.torchCarried = state.inventory.torch > 0;
    drawPlayer(player, camX, camY, time, daylight);
    drawParticles(state.particles, camX, camY);
    drawRain(state.rain, time);
    drawNight(state, camX, camY);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, ui.input, ui.mouse, ui.craftOpen);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, ui.best);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawGameOver(state);
  }

  return { draw, VIEW_W, VIEW_H };
}
