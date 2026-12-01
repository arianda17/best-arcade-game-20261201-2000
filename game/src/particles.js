// A simple pooled particle system for explosions, ship trails, orb sparks and ambient
// background particles. No allocation after createParticles returns.

import { PARTICLE } from './config.js';

export function createParticles() {
  const pool = [];
  for (let i = 0; i < PARTICLE.max; i++) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: '', glow: '', type: 0 });
  }
  let cursor = 0;

  function spawn(x, y, vx, vy, life, size, color, glow, type = 0) {
    // Find an inactive slot, or wrap to cursor.
    for (let i = 0; i < pool.length; i++) {
      const idx = (cursor + i) % pool.length;
      if (!pool[idx].active) {
        const p = pool[idx];
        p.active = true;
        p.x = x; p.y = y;
        p.vx = vx; p.vy = vy;
        p.life = life; p.maxLife = life;
        p.size = size; p.color = color; p.glow = glow;
        p.type = type;
        cursor = (idx + 1) % pool.length;
        return;
      }
    }
  }

  function explosion(x, y, count, baseColor, baseGlow, speedRange) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * (speedRange || 200);
      const life = 0.3 + Math.random() * 0.4;
      const size = 2 + Math.random() * 4;
      const col = Math.random() < 0.3 ? '#ffffff' : baseColor;
      spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, life, size, col, baseGlow, 1);
    }
  }

  function trail(x, y, color, glow, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 10 + Math.random() * 40;
      spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed,
        PARTICLE.trailLife, 1.5 + Math.random() * 2, color, glow, 2);
    }
  }

  function spark(x, y, color, glow) {
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 60;
      spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed,
        0.2 + Math.random() * 0.2, 1 + Math.random() * 2, color, glow, 1);
    }
  }

  function update(dt) {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  return { pool, spawn, explosion, trail, spark, update };
}