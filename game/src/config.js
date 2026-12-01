// Every tuning number, colour and constant in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 18,
  speed: 480,
  turnSpeed: 6.0,
  invulnerable: 1.8,
  fireRate: 0.12,
  maxFireRate: 0.04,
};

export const LIVES = 3;

export const ENEMY = {
  types: [
    // type 0: basic drifter - slow, large, predictable
    { radius: 22, speed: 80, hp: 1, score: 50, color: '#ff4466', glow: '#ff0033' },
    // type 1: pulse seeker - medium, homes weakly
    { radius: 16, speed: 140, hp: 2, score: 120, color: '#44ff88', glow: '#00ff44' },
    // type 2: neon charger - fast, low hp, dangerous
    { radius: 14, speed: 220, hp: 1, score: 200, color: '#ffaa00', glow: '#ff8800' },
    // type 3: void walker - teleports, high hp
    { radius: 26, speed: 60, hp: 4, score: 400, color: '#aa44ff', glow: '#8800ff' },
  ],
  baseSpawnInterval: 1.8,
  spawnIntervalScale: 0.92,
  minSpawnInterval: 0.35,
  maxPerWave: 18,
  waveTime: 20,
  bossWaveEvery: 5,
};

export const ORB = {
  radius: 12,
  speed: 0,
  pullRadius: 180,
  pullForce: 280,
  score: 25,
  color: '#00ffff',
  glow: '#0088ff',
  spawnChance: 0.15,
};

export const PARTICLE = {
  max: 512,
  explosionCount: 18,
  trailCount: 3,
  trailLife: 0.15,
};

export const WAVE = {
  baseDuration: 18,
  durationScale: 1.05,
  maxDuration: 28,
};

export const PALETTE = {
  backdrop: '#050508',
  gridDark: '#0a0f1a',
  gridBright: '#1a2a4a',
  gridAccent: '#004466',
  playerBody: '#00ffff',
  playerGlow: '#0088ff',
  playerCore: '#ffffff',
  orb: '#00ffff',
  orbGlow: '#0066aa',
  text: '#e8f4fd',
  muted: '#6a8aa8',
  panel: '#0a1420',
  panelBorder: '#003355',
  healthFull: '#00ff88',
  healthMid: '#ffaa00',
  healthLow: '#ff3344',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-drifter.best';

/** Screen shake configuration. */
export const SHAKE = {
  maxIntensity: 14,
  decay: 0.92,
};