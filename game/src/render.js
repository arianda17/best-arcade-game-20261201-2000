// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Neon
// glow effects via shadowBlur, animated grid, particle rendering, screen shake. Text that holds
// a number is rebuilt only when the number changes, so a frame allocates nothing.

import { FIELD, FONT, LIVES, PALETTE, SHAKE, STEP } from './config.js';
import { EVENT_ENEMY_KILLED, EVENT_HIT, EVENT_OVER, EVENT_WAVE_CLEAR } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 560, top: 120, line: 32, bottom: 60 };
const LIFE_SIZE = 22;
const LIFE_GAP = 6;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');

  // Background grid animation offset.
  let gridOffset = 0;

  // Screen shake state.
  let shakeX = 0, shakeY = 0, shakeIntensity = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align = 'left', baseline = 'top') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function drawGrid(dt) {
    gridOffset = (gridOffset + dt * 30) % 40;
    const cell = 40;
    context.strokeStyle = PALETTE.gridDark;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = -gridOffset; x <= FIELD.width; x += cell) {
      context.moveTo(x, 0); context.lineTo(x, FIELD.height);
    }
    for (let y = -gridOffset; y <= FIELD.height; y += cell) {
      context.moveTo(0, y); context.lineTo(FIELD.width, y);
    }
    context.stroke();

    // Bright accent lines.
    context.strokeStyle = PALETTE.gridAccent;
    context.lineWidth = 1.5;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += cell * 4) {
      context.moveTo(x, 0); context.lineTo(x, FIELD.height);
    }
    for (let y = 0; y <= FIELD.height; y += cell * 4) {
      context.moveTo(0, y); context.lineTo(FIELD.width, y);
    }
    context.stroke();

    // Pulsing center crosshair.
    const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 300);
    context.strokeStyle = `rgba(0, 255, 255, ${0.15 * pulse})`;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(FIELD.width / 2 - 60, FIELD.height / 2);
    context.lineTo(FIELD.width / 2 + 60, FIELD.height / 2);
    context.moveTo(FIELD.width / 2, FIELD.height / 2 - 60);
    context.lineTo(FIELD.width / 2, FIELD.height / 2 + 60);
    context.stroke();
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.dead) return;
    // Blink while invulnerable.
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0) return;

    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.angle);

    // Engine glow trail.
    const g = context.createRadialGradient(-14, 0, 0, -14, 0, 28);
    g.addColorStop(0, PALETTE.playerCore);
    g.addColorStop(0.5, PALETTE.playerGlow);
    g.addColorStop(1, 'rgba(0,255,255,0)');
    context.fillStyle = g;
    context.beginPath();
    context.ellipse(-14, 0, 28, 14, 0, 0, Math.PI * 2);
    context.fill();

    // Ship body - neon triangle with glow.
    context.shadowColor = PALETTE.playerGlow;
    context.shadowBlur = 18;
    context.fillStyle = PALETTE.playerBody;
    context.strokeStyle = PALETTE.playerGlow;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-14, -14);
    context.lineTo(-8, 0);
    context.lineTo(-14, 14);
    context.closePath();
    context.fill();
    context.stroke();
    context.shadowBlur = 0;

    // Core highlight.
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.moveTo(10, 0);
    context.lineTo(-4, -6);
    context.lineTo(-4, 6);
    context.closePath();
    context.fill();

    // Wing accents.
    context.strokeStyle = PALETTE.playerGlow;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-6, -10);
    context.lineTo(-12, -16);
    context.moveTo(-6, 10);
    context.lineTo(-12, 16);
    context.stroke();

    context.restore();
  }

  function drawEnemies(state) {
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.active) continue;

      context.save();
      context.translate(e.x, e.y);

      // Pulsing glow for bosses.
      const pulse = e.typeIndex === 3 ? 0.5 + 0.5 * Math.sin(Date.now() / 150) : 0;

      // Outer glow.
      context.shadowColor = e.glow;
      context.shadowBlur = 16 + pulse * 12;

      // Body shape varies by type.
      context.fillStyle = e.color;
      context.strokeStyle = e.glow;
      context.lineWidth = 2;

      if (e.typeIndex === 0) {
        // Basic: hexagon.
        context.beginPath();
        for (let j = 0; j < 6; j++) {
          const a = j * Math.PI / 3 + Date.now() / 1000;
          context.lineTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
        }
        context.closePath();
      } else if (e.typeIndex === 1) {
        // Seeker: diamond with cross.
        context.beginPath();
        context.moveTo(0, -e.radius);
        context.lineTo(e.radius, 0);
        context.lineTo(0, e.radius);
        context.lineTo(-e.radius, 0);
        context.closePath();
      } else if (e.typeIndex === 2) {
        // Charger: sharp triangle.
        const angle = Math.atan2(e.vy, e.vx);
        context.rotate(angle);
        context.beginPath();
        context.moveTo(e.radius, 0);
        context.lineTo(-e.radius * 0.6, -e.radius * 0.8);
        context.lineTo(-e.radius * 0.6, e.radius * 0.8);
        context.closePath();
        context.rotate(-angle);
      } else {
        // Void walker: rotating square with inner void.
        context.rotate(Date.now() / 800);
        context.beginPath();
        context.rect(-e.radius, -e.radius, e.radius * 2, e.radius * 2);
        context.closePath();
      }
      context.fill();
      context.stroke();

      // Inner detail for boss.
      if (e.typeIndex === 3) {
        context.shadowBlur = 0;
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.globalAlpha = 0.6 + 0.4 * Math.sin(Date.now() / 200);
        context.beginPath();
        context.rect(-e.radius * 0.5, -e.radius * 0.5, e.radius, e.radius);
        context.stroke();
        context.globalAlpha = 1;
      }

      // Health segments for multi-hp enemies.
      if (e.maxHp > 1) {
        context.shadowBlur = 0;
        const segW = (e.radius * 2) / e.maxHp;
        for (let h = 0; h < e.maxHp; h++) {
          context.fillStyle = h < e.hp ? PALETTE.healthFull : '#331111';
          context.fillRect(-e.radius + h * segW, -e.radius - 10, segW - 1, 5);
        }
      }

      context.shadowBlur = 0;
      context.restore();
    }
  }

  function drawOrbs(state) {
    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      if (!o.active) continue;

      context.save();
      context.translate(o.x, o.y);
      context.rotate(o.spin);

      // Pulsing glow.
      const pulse = 0.7 + 0.3 * Math.sin(Date.now() / 200);
      context.shadowColor = PALETTE.orbGlow;
      context.shadowBlur = 14 * pulse;

      // Outer ring.
      context.strokeStyle = PALETTE.orb;
      context.lineWidth = 2;
      context.globalAlpha = 0.5;
      context.beginPath();
      context.arc(0, 0, o.radius * 1.3, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;

      // Core.
      context.fillStyle = PALETTE.orb;
      context.beginPath();
      context.arc(0, 0, o.radius, 0, Math.PI * 2);
      context.fill();

      // Inner cross.
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(-o.radius * 0.5, 0);
      context.lineTo(o.radius * 0.5, 0);
      context.moveTo(0, -o.radius * 0.5);
      context.lineTo(0, o.radius * 0.5);
      context.stroke();

      context.shadowBlur = 0;
      context.restore();
    }
  }

  function drawShots(state) {
    context.shadowColor = PALETTE.playerGlow;
    context.shadowBlur = 10;
    context.fillStyle = PALETTE.playerCore;
    for (let i = 0; i < state.shots.length; i++) {
      const s = state.shots[i];
      context.beginPath();
      context.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.shadowBlur = 0;
  }

  function drawParticles(particles) {
    for (let i = 0; i < particles.pool.length; i++) {
      const p = particles.pool[i];
      if (!p.active) continue;
      const alpha = p.life / p.maxLife;
      context.globalAlpha = alpha;
      if (p.type === 1) { // explosion
        context.shadowColor = p.glow;
        context.shadowBlur = 8;
        context.fillStyle = p.color;
        context.beginPath();
        context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        context.fill();
        context.shadowBlur = 0;
      } else if (p.type === 2) { // trail
        context.fillStyle = p.color;
        context.beginPath();
        context.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    // Score top-left.
    text(scoreLabel(state.score), 24, 16, 30, PALETTE.text, 'left');
    // Wave top-center.
    text(waveLabel(state.wave), FIELD.width / 2, 16, 30, PALETTE.text, 'center');
    // Lives top-right as neon pips.
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 12, 16, 20, PALETTE.muted, 'right');
    for (let life = 0; life < LIVES; life++) {
      const lx = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      const ly = 22;
      if (life < state.lives) {
        context.shadowColor = PALETTE.playerGlow;
        context.shadowBlur = 12;
        context.fillStyle = PALETTE.playerBody;
      } else {
        context.shadowBlur = 0;
        context.fillStyle = PALETTE.gridAccent;
      }
      context.beginPath();
      context.arc(lx + LIFE_SIZE / 2, ly + LIFE_SIZE / 2, LIFE_SIZE / 2, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;

    // Panel background with neon border.
    const g = context.createLinearGradient(x, y, x, y + height);
    g.addColorStop(0, PALETTE.panel);
    g.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = g;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.shadowColor = PALETTE.playerGlow;
    context.shadowBlur = 20;
    context.strokeRect(x, y, PANEL.width, height);
    context.shadowBlur = 0;

    // Title.
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 68, 44, PALETTE.text, 'center');

    // Lines.
    for (let i = 0; i < lines.length; i++) {
      text(lines[i], FIELD.width / 2, y + PANEL.top + i * PANEL.line, 20, PALETTE.muted, 'center');
    }

    // Prompt (pulsing).
    const pulse = 0.7 + 0.3 * Math.sin(Date.now() / 300);
    text(prompt, FIELD.width / 2, y + height - 36, 22, `rgba(0, 255, 255, ${pulse})`, 'center');
  }

  const TITLE_LINES = ['Survive the pulse grid. Collect neon orbs.', 'Move: A/D or ←/→ or mouse. Fire: Space or click.', ''];
  const PAUSED_LINES = ['The grid holds its breath.'];
  const OVER_LINES = ['', ''];

  function triggerShake(intensity) {
    shakeIntensity = Math.min(SHAKE.maxIntensity, shakeIntensity + intensity);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, particles, events) {
    // Handle screen shake triggers.
    if (events & EVENT_HIT) triggerShake(8);
    if (events & EVENT_ENEMY_KILLED) triggerShake(1);
    if (events & EVENT_WAVE_CLEAR) triggerShake(4);

    // Apply shake decay.
    if (shakeIntensity > 0.3) {
      shakeX = (Math.random() - 0.5) * shakeIntensity * 2;
      shakeY = (Math.random() - 0.5) * shakeIntensity * 2;
      shakeIntensity *= SHAKE.decay;
    } else {
      shakeX = 0; shakeY = 0; shakeIntensity = 0;
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    drawGrid(STEP);
    drawParticles(particles);
    drawShots(state);
    drawOrbs(state);
    drawEnemies(state);
    drawPlayer(state);

    if (screen === SCREEN_TITLE) {
      TITLE_LINES[2] = bestLabel(best);
      drawPanel('NEON DRIFTER', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      drawPanel('GAME OVER', OVER_LINES, 'Press Space or click to drift again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}