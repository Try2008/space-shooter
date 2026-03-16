/* ==============================
   SPACE INVADERS PRO - Game Engine
   ============================== */
'use strict';

// ── CONSTANTS ────────────────────────────────────────────
const COLS = 10, ROWS = 4;
const BULLET_SPEED = 9;
const ENEMY_BULLET_SPEED = 4;
const POWERUP_TYPES = ['double', 'rapid', 'shield', 'life', 'bomb'];

const DIFFICULTY = {
  easy:   { enemySpeed: 0.6, fireRate: 0.0008, bossHP: 60 },
  normal: { enemySpeed: 1.0, fireRate: 0.0015, bossHP: 100 },
  hard:   { enemySpeed: 1.6, fireRate: 0.003,  bossHP: 160 },
};

// ── STATE ────────────────────────────────────────────────
const G = {
  diff: 'normal',
  score: 0, hiScore: 0,
  lives: 3, wave: 1,
  state: 'menu',   // menu | playing | paused | gameover
  animFrame: null,
  lastTime: 0,
  musicVol: 0.6, sfxVol: 0.8,
  powerupTimer: 0, activePowerup: null,
  shieldActive: false,
  rapidActive: false,
  doubleActive: false,
  bossActive: false,
  waveTransition: false,
};

// ── CANVAS SETUP ─────────────────────────────────────────
const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');

function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight - 56;
}
window.addEventListener('resize', () => { resizeCanvas(); if (G.state === 'playing') layoutEnemies(); });
resizeCanvas();

// ── AUDIO (Web Audio API tone generator) ─────────────────
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx;
function initAudio() { if (!audioCtx) audioCtx = new AudioCtx(); }

function playTone(freq, type = 'square', dur = 0.08, vol = 0.15) {
  if (!audioCtx || G.sfxVol === 0) return;
  try {
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol * G.sfxVol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch(e) {}
}
function sfxShoot()   { playTone(880, 'square', 0.07, 0.1); }
function sfxEnemyShoot() { playTone(300, 'sawtooth', 0.07, 0.08); }
function sfxHit()     { playTone(150, 'sawtooth', 0.15, 0.2); }
function sfxExplode() { playTone(80, 'square', 0.3, 0.25); playTone(120, 'sawtooth', 0.25, 0.15); }
function sfxPowerup() { [440,550,660,880].forEach((f,i) => setTimeout(() => playTone(f,'sine',0.1,0.2), i*60)); }
function sfxBossHit() { playTone(200, 'sawtooth', 0.2, 0.3); }

// ── SVG SHAPES ────────────────────────────────────────────
function drawPlayer(cx, cy, scale = 1, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // Engine glow
  const grd = ctx.createRadialGradient(0, 12, 0, 0, 12, 18);
  grd.addColorStop(0, '#6c63ff');
  grd.addColorStop(1, 'transparent');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.ellipse(0, 14, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
  // Body
  ctx.fillStyle = '#7b73ff';
  ctx.beginPath();
  ctx.moveTo(0, -22); ctx.lineTo(14, 12); ctx.lineTo(-14, 12); ctx.closePath();
  ctx.fill();
  // Cockpit
  ctx.fillStyle = '#00d4ff';
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(7, 4); ctx.lineTo(-7, 4); ctx.closePath();
  ctx.fill();
  // Wings
  ctx.fillStyle = '#5a50e0';
  ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(-26, 20); ctx.lineTo(-10, 6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(14, 12); ctx.lineTo(26, 20); ctx.lineTo(10, 6); ctx.closePath(); ctx.fill();
  // Wing accent
  ctx.strokeStyle = '#00d4ff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-20, 17); ctx.lineTo(-10, 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, 17); ctx.lineTo(10, 8); ctx.stroke();
  // Shield bubble
  if (G.shieldActive) {
    ctx.strokeStyle = '#00d4ff88'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#00d4ff33'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawEnemy(cx, cy, type, scale = 1, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (type === 0) {
    // Basic alien - green crab
    ctx.fillStyle = '#2ed573';
    ctx.beginPath(); ctx.arc(0, -2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a9e4e';
    // Eyes
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(-5, -4, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -4, 3, 0, Math.PI * 2); ctx.fill();
    // Pupils
    ctx.fillStyle = '#2ed573';
    ctx.beginPath(); ctx.arc(-4, -5, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -5, 1.5, 0, Math.PI * 2); ctx.fill();
    // Legs
    ctx.strokeStyle = '#2ed573'; ctx.lineWidth = 2;
    [[-12, 4], [-8, 8], [8, 8], [12, 4]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.moveTo(x < 0 ? -10 : 10, 4); ctx.lineTo(x, y); ctx.stroke();
    });
    // Antennae
    ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(-10, -20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -12); ctx.lineTo(10, -20); ctx.stroke();
    ctx.fillStyle = '#2ed573';
    ctx.beginPath(); ctx.arc(-10, -20, 2, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, -20, 2, 0, Math.PI*2); ctx.fill();
  } else if (type === 1) {
    // Medium alien - orange octopus
    ctx.fillStyle = '#ff6348';
    ctx.beginPath(); ctx.ellipse(0, -4, 13, 10, 0, 0, Math.PI * 2); ctx.fill();
    // Tentacles
    ctx.strokeStyle = '#ff6348'; ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      ctx.beginPath();
      ctx.moveTo(i * 4, 6);
      ctx.quadraticCurveTo(i * 6, 14, i * 4, 20);
      ctx.stroke();
    }
    // Face
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(-5, -5, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -5, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath(); ctx.arc(-4, -6, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -6, 1.5, 0, Math.PI * 2); ctx.fill();
    // Mouth
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, -1, 5, 0.2, Math.PI - 0.2); ctx.stroke();
  } else {
    // Heavy alien - purple commander
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.lineTo(16, 8); ctx.lineTo(10, 16);
    ctx.lineTo(-10, 16); ctx.lineTo(-16, 8); ctx.closePath();
    ctx.fill();
    // Visor
    const grd = ctx.createLinearGradient(-10, -10, 10, 2);
    grd.addColorStop(0, '#00d4ff');
    grd.addColorStop(1, '#0044ff');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.ellipse(0, -4, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
    // Wings
    ctx.fillStyle = '#7c22c8';
    ctx.beginPath(); ctx.moveTo(-16, 8); ctx.lineTo(-28, 4); ctx.lineTo(-24, 16); ctx.lineTo(-10, 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(16, 8); ctx.lineTo(28, 4); ctx.lineTo(24, 16); ctx.lineTo(10, 16); ctx.closePath(); ctx.fill();
    // HP indicator (white stripe)
    ctx.fillStyle = '#ffffff33';
    ctx.fillRect(-8, 10, 16, 3);
  }
  ctx.restore();
}

function drawBoss(cx, cy, hp, maxHp) {
  const scale = 1.8;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Body
  const grd = ctx.createRadialGradient(0, 0, 5, 0, 0, 35);
  grd.addColorStop(0, '#ff4757'); grd.addColorStop(1, '#800010');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(30, 0); ctx.lineTo(25, 30);
  ctx.lineTo(-25, 30); ctx.lineTo(-30, 0); ctx.closePath();
  ctx.fill();

  // Cannons
  ctx.fillStyle = '#555';
  [[-20, 20], [20, 20]].forEach(([x, y]) => {
    ctx.fillRect(x - 4, y, 8, 16);
    ctx.fillStyle = '#ff4757';
    ctx.beginPath(); ctx.arc(x, y + 16, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#555';
  });

  // Eye array
  [[-12, -5], [0, -8], [12, -5]].forEach(([x, y]) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff4757';
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  });

  // Claws
  ctx.strokeStyle = '#cc0020'; ctx.lineWidth = 3;
  [[-30, -5], [30, -5]].forEach(([x, y]) => {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (x < 0 ? -12 : 12), y - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (x < 0 ? -12 : 12), y + 4); ctx.stroke();
  });

  ctx.restore();

  // HP bar
  const barW = 200, barH = 12;
  const bx = cx - barW / 2, by = cy - 80;
  ctx.fillStyle = '#330000';
  ctx.fillRect(bx, by, barW, barH);
  const pct = hp / maxHp;
  const hpGrd = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  hpGrd.addColorStop(0, '#ff4757'); hpGrd.addColorStop(1, '#ff8c00');
  ctx.fillStyle = hpGrd;
  ctx.fillRect(bx, by, barW * pct, barH);
  ctx.strokeStyle = '#ff475788'; ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, barW, barH);

  ctx.fillStyle = '#fff'; ctx.font = '700 11px Orbitron, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BOSS', cx, by - 6);
}

function drawBullet(x, y, isPlayer) {
  ctx.save();
  if (isPlayer) {
    ctx.shadowColor = '#00d4ff'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#00d4ff';
    ctx.fillRect(x - 2, y - 10, 4, 14);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 1, y - 10, 2, 6);
  } else {
    ctx.shadowColor = '#ff4757'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff4757';
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8c00';
    ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawPowerup(x, y, type) {
  const icons = { double:'🔫', rapid:'⚡', shield:'🛡️', life:'❤️', bomb:'💣' };
  const colors = { double:'#6c63ff', rapid:'#ffd700', shield:'#00d4ff', life:'#ff6b9d', bomb:'#ff4757' };
  ctx.save();
  ctx.shadowColor = colors[type]; ctx.shadowBlur = 15;
  ctx.fillStyle = colors[type] + '44';
  ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = colors[type]; ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = '16px serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(icons[type], x, y);
  ctx.restore();
}

// ── PARTICLES ─────────────────────────────────────────────
const particles = [];

function spawnExplosion(x, y, color = '#ff4757', count = 18) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
    const speed = 1.5 + Math.random() * 3.5;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1, decay: 0.022 + Math.random() * 0.025,
      size: 2 + Math.random() * 4,
      color,
    });
  }
}

function spawnStarBurst(x, y) {
  spawnExplosion(x, y, '#ffd700', 12);
  spawnExplosion(x, y, '#ff8c00', 8);
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.96; p.vy *= 0.96;
    p.life -= p.decay;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ── STARFIELD ─────────────────────────────────────────────
const stars = [];
function initStars() {
  stars.length = 0;
  for (let i = 0; i < 180; i++) {
    stars.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.3,
      speed: 0.2 + Math.random() * 0.8,
      alpha: 0.3 + Math.random() * 0.7,
    });
  }
}

function drawStars() {
  stars.forEach(s => {
    s.y += s.speed;
    if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
    ctx.save();
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
}

// ── PLAYER ────────────────────────────────────────────────
const player = {
  x: 0, y: 0, w: 52, h: 44,
  speed: 5, alpha: 1,
  invincible: false, invTimer: 0,
  lastShotTime: 0, fireDelay: 280,
};

function initPlayer() {
  player.x = canvas.width / 2;
  player.y = canvas.height - 70;
  player.alpha = 1; player.invincible = false; player.invTimer = 0;
}

// ── ENEMIES ───────────────────────────────────────────────
const enemies = [];
let enemyDir = 1, enemyDrop = false, enemyDropAmount = 0;
let enemyBaseSpeed, enemyCurrentSpeed, enemyDescendTimer = 0;

function initEnemies() {
  enemies.length = 0;
  enemyDir = 1; enemyDrop = false; enemyDescendTimer = 0;
  const diff = DIFFICULTY[G.diff];
  const waveBonus = (G.wave - 1) * 0.12;
  enemyBaseSpeed = (diff.enemySpeed + waveBonus) * 60;  // px/sec
  enemyCurrentSpeed = enemyBaseSpeed;
}

function layoutEnemies() {
  const cw = canvas.width;
  const cols = COLS, rows = ROWS;
  const cellW = Math.min(62, (cw - 60) / cols);
  const cellH = 52;
  const totalW = cols * cellW;
  const startX = (cw - totalW) / 2 + cellW / 2;
  const startY = 100;
  enemies.forEach((e, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    e.baseX = startX + col * cellW;
    e.baseY = startY + row * cellH;
    e.x = e.baseX; e.y = e.baseY;
  });
}

function spawnWave() {
  initEnemies();
  let idx = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const type = row === 0 ? 2 : row <= 1 ? 1 : 0;
      const hp = type === 2 ? 2 : 1;
      enemies.push({ idx, col, row, type, hp, maxHp: hp, alive: true, x: 0, y: 0, baseX: 0, baseY: 0 });
      idx++;
    }
  }
  layoutEnemies();
}

// ── BULLETS ───────────────────────────────────────────────
const playerBullets = [];
const enemyBullets  = [];

function shootPlayer() {
  const now = Date.now();
  const delay = G.rapidActive ? player.fireDelay / 2 : player.fireDelay;
  if (now - player.lastShotTime < delay) return;
  player.lastShotTime = now;
  playerBullets.push({ x: player.x, y: player.y - player.h / 2 });
  if (G.doubleActive) {
    playerBullets.push({ x: player.x - 14, y: player.y - player.h / 2 + 6 });
    playerBullets.push({ x: player.x + 14, y: player.y - player.h / 2 + 6 });
  }
  sfxShoot();
}

function enemyShoot() {
  const alive = enemies.filter(e => e.alive);
  if (!alive.length) return;
  const shooter = alive[Math.floor(Math.random() * alive.length)];
  enemyBullets.push({ x: shooter.x, y: shooter.y + 18 });
  sfxEnemyShoot();
}

// ── BOSS ──────────────────────────────────────────────────
const boss = {
  x: 0, y: 130, hp: 100, maxHp: 100,
  alive: false, speed: 80, dir: 1,
  fireTimer: 0, fireRate: 1.4, pattern: 0, patternTimer: 0,
};

function initBoss() {
  boss.x = canvas.width / 2;
  boss.y = 140;
  boss.hp = DIFFICULTY[G.diff].bossHP;
  boss.maxHp = boss.hp;
  boss.alive = true;
  boss.dir = 1; boss.pattern = 0; boss.patternTimer = 0;
  boss.fireTimer = 0;
  G.bossActive = true;
  showBossBanner();
}

function updateBoss(dt) {
  if (!boss.alive) return;
  // Move
  boss.x += boss.speed * boss.dir * dt;
  if (boss.x > canvas.width - 80) { boss.dir = -1; }
  if (boss.x < 80) { boss.dir = 1; }

  // Fire patterns
  boss.fireTimer += dt;
  boss.patternTimer += dt;
  if (boss.patternTimer > 8) { boss.pattern = (boss.pattern + 1) % 3; boss.patternTimer = 0; }

  const rate = boss.fireRate - (1 - boss.hp / boss.maxHp) * 0.6;
  if (boss.fireTimer >= Math.max(rate, 0.4)) {
    boss.fireTimer = 0;
    if (boss.pattern === 0) {
      // Single shot
      enemyBullets.push({ x: boss.x, y: boss.y + 55 });
    } else if (boss.pattern === 1) {
      // Triple spread
      [-14, 0, 14].forEach(offset => {
        enemyBullets.push({ x: boss.x + offset * 3, y: boss.y + 55, vx: offset * 0.3 });
      });
    } else {
      // Aimed at player
      const dx = player.x - boss.x;
      const dy = player.y - boss.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      enemyBullets.push({ x: boss.x, y: boss.y + 55, vx: (dx / len) * ENEMY_BULLET_SPEED, vy: (dy / len) * ENEMY_BULLET_SPEED });
    }
    sfxEnemyShoot();
  }
}

// ── POWER-UPS ─────────────────────────────────────────────
const powerups = [];

function spawnPowerup(x, y) {
  if (Math.random() > 0.22) return;
  const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
  powerups.push({ x, y, type, vy: 1.6 });
}

function applyPowerup(type) {
  sfxPowerup();
  clearPowerupTimers();
  G.activePowerup = type;
  const el = document.getElementById('hud-powerup');
  const icons = { double:'🔫 כפול', rapid:'⚡ מהיר', shield:'🛡️ מגן', bomb:'💣 פצצה' };

  if (type === 'life') {
    G.lives = Math.min(G.lives + 1, 5);
    updateLivesHUD();
    G.activePowerup = null; return;
  }
  if (type === 'bomb') {
    // Clear all enemies
    enemies.forEach(e => { if (e.alive) { spawnExplosion(e.x, e.y, '#ffd700', 12); G.score += getEnemyPoints(e.type); e.alive = false; } });
    if (boss.alive) { boss.hp -= 30; if (boss.hp <= 0) killBoss(); }
    updateScoreHUD();
    G.activePowerup = null; return;
  }
  if (type === 'double')  { G.doubleActive = true; }
  if (type === 'rapid')   { G.rapidActive  = true; }
  if (type === 'shield')  { G.shieldActive = true; }

  el.textContent = icons[type] || type;
  el.classList.remove('hidden');
  G.powerupTimer = 10;
}

function clearPowerupTimers() {
  G.doubleActive = false; G.rapidActive = false; G.shieldActive = false;
  G.activePowerup = null;
  document.getElementById('hud-powerup').classList.add('hidden');
}

function getEnemyPoints(type) { return [10, 20, 40][type] || 10; }

// ── COLLISIONS ────────────────────────────────────────────
function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax - aw/2 < bx + bw/2 && ax + aw/2 > bx - bw/2 &&
         ay - ah/2 < by + bh/2 && ay + ah/2 > by - bh/2;
}

function checkCollisions() {
  // Player bullets vs enemies
  for (let bi = playerBullets.length - 1; bi >= 0; bi--) {
    const b = playerBullets[bi];
    let hit = false;
    // vs boss
    if (boss.alive && rectsOverlap(b.x, b.y, 4, 14, boss.x, boss.y, 110, 100)) {
      boss.hp -= 1;
      sfxBossHit();
      spawnExplosion(b.x, b.y, '#ff4757', 6);
      playerBullets.splice(bi, 1);
      if (boss.hp <= 0) killBoss();
      hit = true;
    }
    if (hit) continue;
    // vs enemies
    for (let ei = 0; ei < enemies.length; ei++) {
      const e = enemies[ei];
      if (!e.alive) continue;
      if (rectsOverlap(b.x, b.y, 4, 14, e.x, e.y, 26, 26)) {
        e.hp--;
        if (e.hp <= 0) {
          e.alive = false;
          G.score += getEnemyPoints(e.type);
          spawnExplosion(e.x, e.y, e.type === 0 ? '#2ed573' : e.type === 1 ? '#ff6348' : '#a855f7', 14);
          sfxExplode();
          spawnPowerup(e.x, e.y);
          updateScoreHUD();
        } else {
          spawnExplosion(b.x, b.y, '#fff', 5);
          sfxHit();
        }
        playerBullets.splice(bi, 1); hit = true; break;
      }
    }
  }

  // Enemy bullets vs player
  for (let bi = enemyBullets.length - 1; bi >= 0; bi--) {
    const b = enemyBullets[bi];
    if (rectsOverlap(b.x, b.y, 10, 10, player.x, player.y, player.w, player.h)) {
      if (G.shieldActive) {
        G.shieldActive = false;
        clearPowerupTimers();
        spawnExplosion(b.x, b.y, '#00d4ff', 10);
        enemyBullets.splice(bi, 1); continue;
      }
      if (!player.invincible) {
        hitPlayer();
        enemyBullets.splice(bi, 1);
      }
    }
  }

  // Enemies reaching player row
  enemies.forEach(e => {
    if (!e.alive) return;
    if (e.y + 30 >= player.y - player.h / 2) {
      if (!player.invincible) hitPlayer();
      e.alive = false;
    }
  });

  // Powerups vs player
  for (let pi = powerups.length - 1; pi >= 0; pi--) {
    const p = powerups[pi];
    if (rectsOverlap(p.x, p.y, 32, 32, player.x, player.y, player.w + 16, player.h + 16)) {
      applyPowerup(p.type);
      powerups.splice(pi, 1);
    }
  }
}

function hitPlayer() {
  G.lives--;
  spawnExplosion(player.x, player.y, '#6c63ff', 20);
  sfxExplode();
  player.invincible = true; player.invTimer = 2.5;
  updateLivesHUD();
  if (G.lives <= 0) endGame(false);
}

function killBoss() {
  boss.alive = false;
  G.bossActive = false;
  spawnStarBurst(boss.x, boss.y);
  spawnExplosion(boss.x, boss.y, '#ff4757', 40);
  sfxExplode();
  G.score += 500;
  updateScoreHUD();
  setTimeout(() => nextWave(), 1800);
}

// ── WAVE LOGIC ────────────────────────────────────────────
function nextWave() {
  if (G.waveTransition) return;
  G.waveTransition = true;
  G.wave++;
  document.getElementById('hud-wave').textContent = G.wave;
  enemyBullets.length = 0; playerBullets.length = 0; powerups.length = 0;
  clearPowerupTimers();

  setTimeout(() => {
    if (G.wave % 5 === 0) {
      initBoss();
    } else {
      spawnWave();
    }
    showWaveBanner();
    G.waveTransition = false;
  }, 800);
}

// ── INPUT ─────────────────────────────────────────────────
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Escape' && G.state === 'playing') togglePause();
  if (e.code === 'KeyP' && G.state === 'playing') togglePause();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ── GAME LOOP ─────────────────────────────────────────────
function update(dt) {
  if (G.state !== 'playing') return;

  // Player movement
  if ((keys['ArrowLeft'] || keys['KeyA']) && player.x > player.w / 2)
    player.x -= player.speed * 60 * dt;
  if ((keys['ArrowRight'] || keys['KeyD']) && player.x < canvas.width - player.w / 2)
    player.x += player.speed * 60 * dt;
  if (keys['Space'] || keys['ArrowUp'] || keys['KeyW']) shootPlayer();

  // Player invincibility flash
  if (player.invincible) {
    player.invTimer -= dt;
    player.alpha = Math.sin(player.invTimer * 14) > 0 ? 1 : 0.3;
    if (player.invTimer <= 0) { player.invincible = false; player.alpha = 1; }
  }

  // Powerup timer
  if (G.powerupTimer > 0) {
    G.powerupTimer -= dt;
    if (G.powerupTimer <= 0) clearPowerupTimers();
  }

  // Player bullets
  for (let i = playerBullets.length - 1; i >= 0; i--) {
    playerBullets[i].y -= BULLET_SPEED;
    if (playerBullets[i].y < -20) playerBullets.splice(i, 1);
  }

  // Enemy bullets
  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const b = enemyBullets[i];
    b.y += b.vy !== undefined ? b.vy : ENEMY_BULLET_SPEED;
    if (b.vx) b.x += b.vx;
    if (b.y > canvas.height + 20 || b.x < -20 || b.x > canvas.width + 20)
      enemyBullets.splice(i, 1);
  }

  // Enemy movement
  if (!G.bossActive) {
    const alive = enemies.filter(e => e.alive);
    if (!alive.length) { nextWave(); return; }

    // Speed scales with fewer enemies
    const speedMult = 1 + (1 - alive.length / (COLS * ROWS)) * 1.5;
    enemyCurrentSpeed = enemyBaseSpeed * speedMult;

    // Check edge
    let hitEdge = false;
    alive.forEach(e => {
      if ((enemyDir > 0 && e.x > canvas.width - 28) || (enemyDir < 0 && e.x < 28)) hitEdge = true;
    });
    if (hitEdge) {
      enemyDir *= -1;
      alive.forEach(e => { e.y += 22; });
    }
    alive.forEach(e => { e.x += enemyCurrentSpeed * enemyDir * dt; });

    // Enemy firing
    const fireRate = DIFFICULTY[G.diff].fireRate + (G.wave - 1) * 0.0003;
    if (Math.random() < fireRate * alive.length) enemyShoot();
  }

  // Boss update
  if (G.bossActive) updateBoss(dt);

  // Powerup movement
  for (let i = powerups.length - 1; i >= 0; i--) {
    powerups[i].y += powerups[i].vy;
    if (powerups[i].y > canvas.height + 30) powerups.splice(i, 1);
  }

  checkCollisions();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawStars();

  if (G.state !== 'playing') return;

  // Player
  drawPlayer(player.x, player.y, 1, player.alpha);

  // Engine flame
  if (keys['ArrowLeft'] || keys['ArrowRight'] || keys['ArrowUp'] || keys['KeyA'] || keys['KeyD']) {
    ctx.save();
    const flameGrd = ctx.createRadialGradient(player.x, player.y + 16, 0, player.x, player.y + 16, 14);
    flameGrd.addColorStop(0, '#fff');
    flameGrd.addColorStop(0.3, '#6c63ff');
    flameGrd.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = flameGrd;
    ctx.beginPath(); ctx.ellipse(player.x, player.y + 18, 6, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Enemies
  enemies.forEach(e => {
    if (!e.alive) return;
    drawEnemy(e.x, e.y, e.type);
    // HP bar for heavy enemy
    if (e.type === 2 && e.maxHp > 1) {
      ctx.fillStyle = '#333';
      ctx.fillRect(e.x - 13, e.y + 14, 26, 3);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(e.x - 13, e.y + 14, 26 * (e.hp / e.maxHp), 3);
    }
  });

  // Boss
  if (boss.alive) drawBoss(boss.x, boss.y, boss.hp, boss.maxHp);

  // Bullets
  playerBullets.forEach(b => drawBullet(b.x, b.y, true));
  enemyBullets.forEach(b => drawBullet(b.x, b.y, false));

  // Powerups
  powerups.forEach(p => drawPowerup(p.x, p.y, p.type));

  // Particles
  updateParticles();
}

function gameLoop(ts) {
  const dt = Math.min((ts - G.lastTime) / 1000, 0.05);
  G.lastTime = ts;
  update(dt);
  draw();
  G.animFrame = requestAnimationFrame(gameLoop);
}

// ── HUD HELPERS ───────────────────────────────────────────
function updateScoreHUD() {
  document.getElementById('hud-score').textContent = G.score;
  if (G.score > G.hiScore) {
    G.hiScore = G.score;
    document.getElementById('hud-hi').textContent = G.hiScore;
  }
}

function updateLivesHUD() {
  const el = document.getElementById('hud-lives');
  el.innerHTML = '';
  for (let i = 0; i < G.lives; i++) {
    const h = document.createElement('span');
    h.className = 'life-heart'; h.textContent = '❤️';
    el.appendChild(h);
  }
}

// ── SCREENS ───────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function showWaveBanner() {
  const el = document.getElementById('wave-banner');
  el.querySelector('#wave-banner-text').textContent = G.bossActive ? '⚔️ BOSS FIGHT!' : `גל ${G.wave}`;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2200);
}

function showBossBanner() {
  const el = document.getElementById('boss-banner');
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

// ── GAME LIFECYCLE ────────────────────────────────────────
function startGame() {
  initAudio();
  G.score = 0; G.lives = 3; G.wave = 1;
  G.bossActive = false; G.waveTransition = false;
  clearPowerupTimers();
  particles.length = 0;
  playerBullets.length = 0;
  enemyBullets.length = 0;
  powerups.length = 0;
  boss.alive = false;

  // Load hi score
  const saved = localStorage.getItem('spaceHiScore');
  if (saved) G.hiScore = parseInt(saved);
  document.getElementById('hud-hi').textContent = G.hiScore;
  document.getElementById('hud-score').textContent = 0;
  document.getElementById('hud-wave').textContent = 1;
  updateLivesHUD();

  initPlayer();
  initStars();
  spawnWave();

  G.state = 'playing';
  showScreen('screen-game');
  showWaveBanner();

  cancelAnimationFrame(G.animFrame);
  G.lastTime = performance.now();
  G.animFrame = requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (G.state === 'playing') {
    G.state = 'paused';
    document.getElementById('pause-overlay').classList.remove('hidden');
    cancelAnimationFrame(G.animFrame);
  } else if (G.state === 'paused') {
    G.state = 'playing';
    document.getElementById('pause-overlay').classList.add('hidden');
    G.lastTime = performance.now();
    G.animFrame = requestAnimationFrame(gameLoop);
  }
}

function endGame(won = false) {
  G.state = 'gameover';
  cancelAnimationFrame(G.animFrame);

  // Save hi score
  if (G.score > G.hiScore) {
    G.hiScore = G.score;
    localStorage.setItem('spaceHiScore', G.hiScore);
  }

  document.getElementById('gameover-title').textContent = won ? '🏆 ניצחת!' : 'GAME OVER';
  document.getElementById('gameover-score').textContent = G.score;
  document.getElementById('gameover-hi').textContent = G.hiScore;

  // Show name input only for top scores
  const scores = getTopScores();
  const wouldMakeIt = scores.length < 5 || G.score > (scores[scores.length - 1]?.score || 0);
  const nameRow = document.getElementById('name-input-row');
  nameRow.style.display = wouldMakeIt ? 'flex' : 'none';

  setTimeout(() => showScreen('screen-gameover'), 600);
}

// ── SCORES ────────────────────────────────────────────────
function getTopScores() {
  try { return JSON.parse(localStorage.getItem('spaceScores') || '[]'); } catch { return []; }
}
function saveScore(name, score) {
  const scores = getTopScores();
  scores.push({ name, score, date: new Date().toLocaleDateString('he-IL') });
  scores.sort((a, b) => b.score - a.score);
  scores.splice(5);
  localStorage.setItem('spaceScores', JSON.stringify(scores));
}
function renderScores() {
  const list = document.getElementById('scores-list');
  const scores = getTopScores();
  if (!scores.length) {
    list.innerHTML = '<li style="justify-content:center;color:#8888aa">עדיין אין שיאים</li>';
    return;
  }
  const medals = ['🥇','🥈','🥉','4️⃣','5️⃣'];
  list.innerHTML = scores.map((s, i) =>
    `<li><span class="rank">${medals[i]}</span><span class="sname">${s.name}</span><span class="sval">${s.score}</span></li>`
  ).join('');
}

// ── MENU PREVIEW ──────────────────────────────────────────
function drawMenuPreview() {
  const svg = document.getElementById('preview-ship');
  if (!svg) return;
  // Draw tiny player ship in SVG for menu
  svg.innerHTML = `
    <polygon points="40,8 56,64 40,56 24,64" fill="#7b73ff"/>
    <polygon points="40,18 51,52 40,46 29,52" fill="#00d4ff"/>
    <polygon points="24,64 8,72 22,44" fill="#5a50e0"/>
    <polygon points="56,64 72,72 58,44" fill="#5a50e0"/>
    <ellipse cx="40" cy="70" rx="14" ry="8" fill="#6c63ff" opacity="0.4"/>
  `;
}

// ── BUTTON EVENTS ─────────────────────────────────────────
document.getElementById('btn-start').onclick      = () => startGame();
document.getElementById('btn-settings').onclick   = () => showScreen('screen-settings');
document.getElementById('btn-scores').onclick     = () => { renderScores(); showScreen('screen-scores'); };
document.getElementById('btn-back-settings').onclick = () => showScreen('screen-menu');
document.getElementById('btn-back-scores').onclick   = () => showScreen('screen-menu');
document.getElementById('btn-resume').onclick     = () => togglePause();
document.getElementById('btn-quit').onclick       = () => { G.state='menu'; cancelAnimationFrame(G.animFrame); document.getElementById('pause-overlay').classList.add('hidden'); showScreen('screen-menu'); };
document.getElementById('btn-play-again').onclick = () => startGame();
document.getElementById('btn-main-menu').onclick  = () => showScreen('screen-menu');

document.getElementById('btn-save-score').onclick = () => {
  const name = document.getElementById('player-name').value.trim() || 'אנונימי';
  saveScore(name, G.score);
  document.getElementById('name-input-row').style.display = 'none';
};

// Difficulty buttons
document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    G.diff = btn.dataset.diff;
  };
});

// Volume sliders
document.getElementById('vol-sfx').oninput = e => {
  G.sfxVol = e.target.value / 100;
};
document.getElementById('vol-music').oninput = e => {
  G.musicVol = e.target.value / 100;
};

// ── INIT ──────────────────────────────────────────────────
drawMenuPreview();
initStars();

// Draw stars on menu too
(function menuStarLoop() {
  if (G.state === 'menu' || G.state === 'gameover') {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStars();
  }
  requestAnimationFrame(menuStarLoop);
})();
