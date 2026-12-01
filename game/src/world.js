// The game's rules and state, with no drawing and no browser in it: the player ship, enemies,
// orbs, player shots, spawning, collisions, score, lives and wave number. step() advances one
// fixed step and returns event bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import { FIELD, PLAYER, LIVES, ENEMY, ORB, PARTICLE, WAVE } from './config.js';

export const EVENT_HIT = 1;       // player hit by enemy
export const EVENT_ORB = 2;       // player collected an orb
export const EVENT_ENEMY_KILLED = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE_CLEAR = 16;

function overlapsCircle(cx, cy, cr, rx, ry, rw, rh) {
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  return (cx - nearestX) ** 2 + (cy - nearestY) ** 2 < cr * cr;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0, vy: 0,
    radius: PLAYER.radius,
    angle: 0,
    invulnerable: 0,
    fireTimer: 0,
    dead: false,
  };
  const enemies = [];
  const orbs = [];
  const shots = [];
  const state = {
    player, enemies, orbs, shots,
    score: 0, lives: LIVES, wave: 1, waveTime: WAVE.baseDuration,
    elapsed: 0, spawnTimer: ENEMY.baseSpawnInterval, orbTimer: 1.0,
    livesSinceBoss: 0,
    maxEnemies: ENEMY.maxPerWave,
    gameOver: false,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0;
    player.angle = 0;
    player.invulnerable = 0;
    player.fireTimer = 0;
    player.dead = false;
    enemies.length = 0;
    orbs.length = 0;
    shots.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.waveTime = WAVE.baseDuration;
    state.elapsed = 0;
    state.spawnTimer = ENEMY.baseSpawnInterval;
    state.orbTimer = 1.0;
    state.livesSinceBoss = 0;
    state.maxEnemies = ENEMY.maxPerWave;
    state.gameOver = false;
  }

  function spawnEnemy(wave) {
    const typeCount = ENEMY.types.length;
    // Higher waves can spawn more dangerous types.
    const maxType = Math.min(typeCount - 1, Math.floor(wave / 3));
    const typeIndex = Math.floor(random() * (maxType + 1));
    const type = ENEMY.types[typeIndex];
    // Spawn from a random edge.
    const edge = Math.floor(random() * 4);
    let x, y;
    if (edge === 0) { x = random() * FIELD.width; y = -type.radius * 2; }
    else if (edge === 1) { x = FIELD.width + type.radius * 2; y = random() * FIELD.height; }
    else if (edge === 2) { x = random() * FIELD.width; y = FIELD.height + type.radius * 2; }
    else { x = -type.radius * 2; y = random() * FIELD.height; }

    // Enemies home weakly on the player.
    const dx = player.x - x;
    const dy = player.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = type.speed * (1 + 0.08 * (wave - 1));

    enemies.push({
      x, y, radius: type.radius, typeIndex, hp: type.hp, maxHp: type.hp,
      vx: (dx / dist) * speed, vy: (dy / dist) * speed,
      color: type.color, glow: type.glow, scoreValue: type.score,
      teleportTimer: typeIndex === 3 ? 2.5 + random() * 2.5 : 0,
    });
  }

  function spawnOrb() {
    const edge = Math.floor(random() * 4);
    let x, y;
    if (edge === 0) { x = random() * FIELD.width; y = -ORB.radius * 2; }
    else if (edge === 1) { x = FIELD.width + ORB.radius * 2; y = random() * FIELD.height; }
    else if (edge === 2) { x = random() * FIELD.width; y = FIELD.height + ORB.radius * 2; }
    else { x = -ORB.radius * 2; y = random() * FIELD.height; }
    orbs.push({ x, y, radius: ORB.radius, active: true, spin: random() * Math.PI * 2 });
  }

  function fireShot(tx, ty) {
    if (player.fireTimer > 0) return;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    shots.push({
      x: player.x, y: player.y,
      vx: (dx / dist) * 600, vy: (dy / dist) * 600,
      radius: 4, life: 1.2,
    });
    player.fireTimer = Math.max(PLAYER.maxFireRate, PLAYER.fireRate - 0.008 * (state.wave - 1));
  }

  function updateTargeting(dt) {
    // Boss teleports occasionally.
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.teleportTimer > 0) {
        e.teleportTimer -= dt;
        if (e.teleportTimer <= 0) {
          e.x = random() * FIELD.width;
          e.y = random() * FIELD.height;
          e.vx = 0; e.vy = 0;
          e.teleportTimer = 3 + random() * 3;
        }
      }
    }
  }

  function step(dt, dxDir, dyDir, fireTargetX, fireTargetY, harmless) {
    let events = 0;
    state.elapsed += dt;

    // Wave clock: advance wave number periodically.
    state.waveTime -= dt;
    if (state.waveTime <= 0 && !state.gameOver) {
      state.wave += 1;
      state.waveTime = Math.min(WAVE.maxDuration, WAVE.baseDuration * WAVE.durationScale ** (state.wave - 1));
      events |= EVENT_WAVE_CLEAR;
    }

    // Player movement.
    const speed = PLAYER.speed * (player.invulnerable > 0 ? 0.6 : 1);
    player.vx = dxDir * speed;
    player.vy = dyDir * speed;
    player.x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + player.vy * dt));

    // Aim toward mouse/target if provided, else face movement direction.
    if (fireTargetX !== null && fireTargetY !== null) {
      const da = Math.atan2(fireTargetY - player.y, fireTargetX - player.x);
      player.angle = da;
    } else if (dxDir !== 0 || dyDir !== 0) {
      player.angle = Math.atan2(dyDir, dxDir);
    }

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.fireTimer > 0) player.fireTimer = Math.max(0, player.fireTimer - dt);

    updateTargeting(dt);

    // Spawn enemies.
    const spawnInterval = Math.max(ENEMY.minSpawnInterval, ENEMY.baseSpawnInterval * ENEMY.spawnIntervalScale ** (state.wave - 1));
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && !state.gameOver && enemies.length < state.maxEnemies) {
      spawnEnemy(state.wave);
      state.spawnTimer += spawnInterval;
    }

    // Spawn orbs.
    state.orbTimer -= dt;
    if (state.orbTimer <= 0 && !state.gameOver && orbs.length < 6) {
      spawnOrb();
      state.orbTimer = 1.5 + random() * 2.5;
    }

    // Enemies move and collide.
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      // Weak homing toward player (bosses move less).
      const home = e.typeIndex === 3 ? 0.4 : 0.9;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      e.vx += (dx / dist) * home * dt * 120;
      e.vy += (dy / dist) * home * dt * 120;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= 0.99; e.vy *= 0.99;
      if (e.x < -e.radius * 3 || e.x > FIELD.width + e.radius * 3 ||
          e.y < -e.radius * 3 || e.y > FIELD.height + e.radius * 3) e.active = false;
      if (!harmless && !player.dead && !overlapsCircle(player.x, player.y, player.radius, e.x - e.radius, e.y - e.radius, e.radius * 2, e.radius * 2)) continue;
      if (!harmless && !player.dead) {
        if (player.invulnerable === 0) {
          player.invulnerable = PLAYER.invulnerable;
          state.lives -= 1;
          events |= EVENT_HIT;
          if (state.lives <= 0) { player.dead = true; state.gameOver = true; events |= EVENT_OVER; }
        }
        e.active = false;
      }
    }

    // Shots move and collide with enemies.
    for (let s = 0; s < shots.length; s++) {
      const sh = shots[s];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      if (sh.life <= 0 || sh.x < -50 || sh.x > FIELD.width + 50 || sh.y < -50 || sh.y > FIELD.height + 50) {
        shots.splice(s, 1); s--; continue;
      }
      if (!harmless) {
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (!e.active) continue;
          if ((sh.x - e.x) ** 2 + (sh.y - e.y) ** 2 < (sh.radius + e.radius) ** 2) {
            e.hp -= 1;
            shots.splice(s, 1); s--;
            if (e.hp <= 0) {
              e.active = false;
              state.score += e.scoreValue;
              events |= EVENT_ENEMY_KILLED;
            }
            break;
          }
        }
      }
    }

    // Orbs move down slowly, pull toward player, and are collected.
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (!o.active) continue;
      o.spin += dt * 4;
      o.y += 60 * dt;
      const dx = player.x - o.x;
      const dy = player.y - o.y;
      const dist = Math.hypot(dx, dy);
      if (dist < ORB.pullRadius && dist > 0) {
        o.x += (dx / dist) * ORB.pullForce * dt;
        o.y += (dy / dist) * ORB.pullForce * dt;
      }
      if (dist < player.radius + o.radius && !state.gameOver) {
        o.active = false;
        state.score += ORB.score;
        events |= EVENT_ORB;
      }
      if (o.y > FIELD.height + o.radius) o.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step, fireShot };
}