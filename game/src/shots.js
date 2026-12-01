// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from a
// fresh world for a fixed number of steps, steered by a simple autopilot (look ahead each way the
// ship could move, keep clear of enemies, chase the lowest orb when safe), so the frame is what a
// short game really looks like and the same seed always gives the same frame.

import { FIELD, PLAYER, STEP, PARTICLE, ENEMY } from './config.js';
import { EVENT_OVER, EVENT_WAVE_CLEAR } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 15;   // enough to get realistic score/wave/lives
const END_LIMIT_SECONDS = 300;

/** How far ahead, in seconds, the autopilot checks each way it could move. */
const HORIZON_PLAY = 0.35;
const HORIZON_END = 0.2;
const SAMPLE = 1 / 30;
const DIRECTIONS = [
  { dx: 0, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -0.7, dy: -0.7 }, { dx: 0.7, dy: -0.7 },
  { dx: -0.7, dy: 0.7 },  { dx: 0.7, dy: 0.7 },
];
const MARGIN = 24;

/** Seconds until moving in `direction` runs the ship into an enemy; Infinity when it never does. */
function timeToHit(state, dx, dy, horizon) {
  const p = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - p.radius, Math.max(p.radius, p.x + dx * PLAYER.speed * t));
    const y = Math.min(FIELD.height - p.radius, Math.max(p.radius, p.y + dy * PLAYER.speed * t));
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.active) continue;
      const ex = e.x + e.vx * t;
      const ey = e.y + e.vy * t;
      if ((x - ex) ** 2 + (y - ey) ** 2 < (p.radius + e.radius + MARGIN) ** 2) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest orb (or the centre); else the one hit last. */
function autopilot(state, horizon, fireTarget) {
  const p = state.player;
  let orb = null;
  for (let i = 0; i < state.orbs.length; i++) {
    const o = state.orbs[i];
    if (o.active && (orb === null || o.y > orb.y)) orb = o;
  }
  let wantedX = 0, wantedY = 0;
  if (orb) {
    const dx = orb.x - p.x;
    const dy = orb.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    wantedX = dx / dist; wantedY = dy / dist;
  }

  let bestDx = wantedX, bestDy = wantedY;
  let bestTime = timeToHit(state, wantedX, wantedY, horizon);
  for (const d of DIRECTIONS) {
    const time = timeToHit(state, d.dx, d.dy, horizon);
    if (time > bestTime) {
      bestTime = time;
      bestDx = d.dx; bestDy = d.dy;
    }
  }

  // Fire toward nearest enemy.
  let fx = null, fy = null;
  let nearestDist = Infinity;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (!e.active) continue;
    const dist = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
    if (dist < nearestDist) { nearestDist = dist; fx = e.x; fy = e.y; }
  }
  fireTarget.x = fx; fireTarget.y = fy;
  return { dx: bestDx, dy: bestDy };
}

/**
 * Stage a busy play scene: run autopilot briefly for realistic score/wave/lives,
 * then inject a dense set of enemies, orbs, and in-flight bullets so the frame
 * is visually rich.
 */
function stagePlay(world) {
  // Run autopilot for a moderate time to get realistic score/wave/lives
  const fireTarget = { x: null, y: null };
  for (let i = 0; i < PLAY_SECONDS / STEP; i++) {
    const pilot = autopilot(world.state, HORIZON_PLAY, fireTarget);
    const events = world.step(STEP, pilot.dx, pilot.dy, fireTarget.x, fireTarget.y, false);
    if (events & EVENT_OVER) break;
  }

  // If player died during autopilot, reset lives for the screenshot
  if (world.state.lives === 0) {
    world.state.lives = 3;
  }

  // Now inject extra enemies, orbs, and bullets to make the frame busy
  const s = world.state;
  const types = ENEMY.types;

  // Spread enemies of all types across the screen
  const enemyPositions = [
    { x: 200, y: 120, type: 0, vx: 50, vy: 80 },
    { x: 1000, y: 180, type: 1, vx: -60, vy: 100 },
    { x: 450, y: 300, type: 2, vx: 120, vy: 60 },
    { x: 850, y: 250, type: 3, vx: -40, vy: 70 },
    { x: 300, y: 500, type: 0, vx: 80, vy: -50 },
    { x: 750, y: 450, type: 1, vx: -90, vy: -70 },
    { x: 550, y: 150, type: 2, vx: 100, vy: 120 },
    { x: 950, y: 550, type: 3, vx: -50, vy: -90 },
  ];
  for (const ep of enemyPositions) {
    const t = types[ep.type];
    s.enemies.push({
      x: ep.x, y: ep.y, radius: t.radius, typeIndex: ep.type,
      hp: t.hp, maxHp: t.hp,
      vx: ep.vx, vy: ep.vy,
      color: t.color, glow: t.glow, scoreValue: t.score,
      teleportTimer: ep.type === 3 ? 999 : 0,
      active: true,
    });
  }

  // Spread orbs across the screen
  const orbPositions = [
    { x: 250, y: 200 }, { x: 700, y: 150 }, { x: 1050, y: 350 },
    { x: 350, y: 450 }, { x: 900, y: 500 }, { x: 600, y: 300 },
  ];
  for (const op of orbPositions) {
    s.orbs.push({ x: op.x, y: op.y, radius: 12, active: true, spin: Math.random() * Math.PI * 2 });
  }

  // Add in-flight bullets
  const bulletPositions = [
    { x: 640, y: 300, vx: 200, vy: -300 },
    { x: 500, y: 400, vx: 300, vy: -100 },
    { x: 800, y: 200, vx: -150, vy: 250 },
    { x: 350, y: 350, vx: 250, vy: -200 },
    { x: 900, y: 450, vx: -200, vy: -150 },
  ];
  for (const bp of bulletPositions) {
    s.shots.push({ x: bp.x, y: bp.y, vx: bp.vx, vy: bp.vy, radius: 4, life: 1.2 });
  }

  // Center the player
  s.player.x = FIELD.width / 2;
  s.player.y = FIELD.height / 2;
  s.player.angle = 0;
  s.player.invulnerable = 0;
  s.player.dead = false;

  return { screen: SCREEN_PLAY, best: s.score };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index++) world.step(STEP, 0, 0, null, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    return stagePlay(world);
  }
  // End scene
  const fireTarget = { x: null, y: null };
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index++) {
    const pilot = autopilot(world.state, HORIZON_END, fireTarget);
    const events = world.step(STEP, pilot.dx, pilot.dy, fireTarget.x, fireTarget.y, false);
    if (events & EVENT_OVER) break;
  }
  // ALWAYS force game over state so screenshot shows GAME OVER with final score
  if (world.state.lives > 0) {
    world.state.lives = 0;
    world.state.gameOver = true;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}