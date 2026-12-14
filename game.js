/* ====================================================
   NeoCore — Neon Runner  |  game.js
   Full canvas game engine
   ==================================================== */
'use strict';

const heroImg = new Image();
heroImg.src = 'hero.png?v=8';

/* ─── Canvas & Scale ──────────────────────────────── */
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let gSC = 1;               // game → canvas scale
const GW = 390, GH = 680;      // internal game resolution

/* ─── Layout ─────────────────────────────────────── */
const GROUND = GH * 0.80;
const CEIL = GH * 0.175;
const PLX = 68;
const PLW = 24;
const PLH = 44;
const PLH_S = 20;

/* ─── Physics ────────────────────────────────────── */
const GRAV = 0.40;
const JUMP_V = -8.2;
const INVIC_D = 1400;   // ms
const SHAKE_D = 380;    // ms

/* ─── Speed ──────────────────────────────────────── */
const BASE_SPD = 4.2;
const MAX_SPD = 12.0;
const SPD_INC = 0.00030;

/* ─── NCR Economy ────────────────────────────────── */
const NCR_PER_CRYSTAL = 1;
const NCR_DIST_500 = 5;   // bonus per 500m
const MAX_NCR_RUN = 300; // cap per run

/* ─── Palette ────────────────────────────────────── */
const C = {
  bg: '#07071a',
  purple: '#7c3aed',
  pL: '#a855f7',
  cyan: '#06b6d4',
  cL: '#22d3ee',
  gold: '#f59e0b',
  gL: '#fbbf24',
  red: '#ef4444',
  green: '#10b981',
  white: '#f1f5f9',
};

/* ═══════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════ */
let GS = {
  phase: 'idle',  // idle | countdown | running | over
  frame: 0,
  spd: BASE_SPD,
  scroll: 0,
  meters: 0,
  crystalNCR: 0,
  distNCR: 0,
  lives: 3,
  maxLives: 3,
  shake: 0,
  sx: 0, sy: 0,
  tunnelOff: 0,
  spawnTimer: 0,
  countdown: 3,
  cdTimer: 0,
  overDelay: 0,
};

let PL = {
  y: GROUND - PLH,
  vy: 0,
  jumps: 0,
  sliding: false,
  slideMs: 0,
  invicMs: 0,
  trail: [],
};

let obstacles = [], crystals = [], particles = [], bgNodes = [];

/* ═══════════════════════════════════════════════════
   UTILS
═══════════════════════════════════════════════════ */
function rr(x, y, w, h, r = 5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function aabb(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}
function lerp(a, b, t) { return a + (b - a) * t; }

/* ═══════════════════════════════════════════════════
   BACKGROUND
═══════════════════════════════════════════════════ */
function initBgNodes() {
  bgNodes = Array.from({ length: 38 }, () => ({
    x: Math.random() * GW,
    y: Math.random() * (GROUND - CEIL) + CEIL,
    r: Math.random() * 1.5 + 0.3,
    a: Math.random() * 0.4 + 0.05,
    spd: Math.random() * 0.5 + 0.1,
  }));
}

function drawBg() {
  /* solid */
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, GW, GH);

  /* ambient radial */
  const ag = ctx.createRadialGradient(GW / 2, GH * 0.48, 0, GW / 2, GH * 0.48, GW * 0.75);
  ag.addColorStop(0, 'rgba(124,58,237,0.07)');
  ag.addColorStop(1, 'transparent');
  ctx.fillStyle = ag;
  ctx.fillRect(0, 0, GW, GH);

  /* floating bg nodes */
  bgNodes.forEach(n => {
    ctx.save();
    ctx.shadowColor = C.purple;
    ctx.shadowBlur = 5;
    ctx.fillStyle = `rgba(124,58,237,${n.a})`;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  /* speed lines */
  const ratio = Math.max(0, (GS.spd - BASE_SPD) / (MAX_SPD - BASE_SPD));
  if (ratio > 0.04) {
    ctx.save();
    for (let i = 0; i < 20; i++) {
      const ly = CEIL + Math.random() * (GROUND - CEIL);
      const len = (20 + Math.random() * 90) * ratio;
      const lx = ((GS.frame * GS.spd * 0.6 + i * 197) % (GW + 120)) - 60;
      ctx.globalAlpha = ratio * 0.32;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.random() * 0.9 + 0.3;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - len, ly); ctx.stroke();
    }
    ctx.restore();
  }

  /* floor perspective grid */
  const flH = GH - GROUND;
  ctx.save();
  for (let i = 0; i <= 12; i++) {
    const bx = (GW / 12) * i;
    const a = 0.04 + (1 - Math.abs(i / 6 - 1)) * 0.055;
    ctx.strokeStyle = `rgba(124,58,237,${a})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(GW / 2, GROUND); ctx.lineTo(bx, GH); ctx.stroke();
  }
  for (let j = 0; j < 7; j++) {
    const t = ((GS.tunnelOff + j / 7) % 1);
    const ly = GROUND + flH * t;
    const hw = (GW / 2) * t;
    ctx.strokeStyle = `rgba(124,58,237,${t * 0.20})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(GW / 2 - hw, ly); ctx.lineTo(GW / 2 + hw, ly); ctx.stroke();
  }
  const fg = ctx.createLinearGradient(0, GROUND, 0, GH);
  fg.addColorStop(0, 'rgba(124,58,237,0.04)'); fg.addColorStop(1, 'rgba(6,182,212,0.01)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, GROUND, GW, flH);
  ctx.restore();

  /* side vignettes + wall strips */
  [{ side: 'left', ox: 0, dir: 1 }, { side: 'right', ox: GW, dir: -1 }].forEach(({ side, ox, dir }) => {
    const vg = ctx.createLinearGradient(ox, 0, ox + dir * 30, 0);
    vg.addColorStop(0, 'rgba(7,7,26,0.88)'); vg.addColorStop(1, 'rgba(7,7,26,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(side === 'left' ? 0 : GW - 30, CEIL, 30, GROUND - CEIL);
    ctx.save();
    ctx.shadowColor = C.purple; ctx.shadowBlur = 10;
    ctx.strokeStyle = 'rgba(124,58,237,0.28)'; ctx.lineWidth = 1;
    const sx = side === 'left' ? 10 : GW - 10;
    ctx.beginPath(); ctx.moveTo(sx, CEIL); ctx.lineTo(sx, GROUND); ctx.stroke();
    ctx.restore();
  });

  /* ceiling strip */
  ctx.save();
  ctx.shadowColor = C.purple; ctx.shadowBlur = 16;
  ctx.strokeStyle = 'rgba(124,58,237,0.55)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(0, CEIL); ctx.lineTo(GW, CEIL); ctx.stroke();
  ctx.restore();

  /* ground strip */
  ctx.save();
  ctx.shadowColor = C.cyan; ctx.shadowBlur = 18;
  ctx.strokeStyle = 'rgba(6,182,212,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.lineTo(GW, GROUND); ctx.stroke();
  // ground glow pool
  const gg = ctx.createLinearGradient(0, GROUND, 0, GROUND + 18);
  gg.addColorStop(0, 'rgba(6,182,212,0.12)'); gg.addColorStop(1, 'transparent');
  ctx.fillStyle = gg;
  ctx.fillRect(0, GROUND, GW, 18);
  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   PLAYER
═══════════════════════════════════════════════════ */
function drawPlayer() {
  const ph = PLH;
  const py = PL.y;
  const pcx = PLX + PLW / 2;
  const pcy = py + ph / 2;

  /* invicibility flicker */
  if (PL.invicMs > 0 && Math.floor(PL.invicMs / 75) % 2 === 0) return;

  /* Skin Logic */
  const skinId = (typeof state !== 'undefined') ? state.equippedSkin : 'default';
  const glowColor = (typeof getSkinById === 'function') ? (getSkinById(skinId)?.color || C.purple) : C.purple;
  const filterStr = (typeof getSkinFilter === 'function') ? getSkinFilter(skinId) : 'none';

  /* trail */
  PL.trail.push({ x: pcx, y: pcy });
  if (PL.trail.length > 18) PL.trail.shift();
  ctx.save();
  PL.trail.forEach((t, i) => {
    const f = i / PL.trail.length;
    ctx.globalAlpha = f * 0.5;
    ctx.shadowColor = glowColor; ctx.shadowBlur = 12;
    ctx.fillStyle = glowColor;
    ctx.beginPath(); ctx.arc(t.x, t.y, f * 5 + 1, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();

  /* Character */
  ctx.save();
  ctx.translate(pcx, pcy);

  // Tilt based on velocity
  ctx.rotate(Math.max(-0.2, Math.min(0.2, PL.vy * 0.03)));

  // Squash and stretch
  let squishX = 1, squishY = 1;
  if (PL.vy < -2) { squishX = 0.9; squishY = 1.1; }
  else if (PL.vy > 3) { squishX = 1.1; squishY = 0.9; }
  ctx.scale(squishX, squishY);

  /* Draw Image */
  if (heroImg.complete && heroImg.naturalWidth !== 0) {
    const w = 96; // width to render
    const h = 140; // height to render

    ctx.filter = filterStr;
    ctx.shadowColor = glowColor; ctx.shadowBlur = 20;
    ctx.drawImage(heroImg, -w / 2, -h / 2 + 10, w, h);
  } else {
    // Fallback if image not loaded yet
    ctx.fillStyle = glowColor;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   OBSTACLES
═══════════════════════════════════════════════════ */
function spawnObs() {
  const x = GW + 24;

  /* GATE — gap in the middle (Flappy Bird style) */
  const midY = CEIL + (GROUND - CEIL) * (0.2 + Math.random() * 0.6);
  // Gap width narrows down as speed increases
  const gapH = Math.max(140, 200 - GS.frame * 0.03);

  const topH = midY - gapH / 2 - CEIL;
  const botY = midY + gapH / 2;
  const botH = GROUND - botY;

  if (topH > 10) obstacles.push({ type: 'GATE_T', x, y: CEIL, w: 26, h: topH, color: '#0e7490', glow: '#06b6d4', pulse: 0 });
  if (botH > 10) obstacles.push({ type: 'GATE_B', x, y: botY, w: 26, h: botH, color: '#0e7490', glow: '#06b6d4', pulse: 0 });

  /* scatter NCR crystals inside/after the gap */
  const n = Math.floor(Math.random() * 2) + 1;
  for (let i = 0; i < n; i++) {
    crystals.push({
      x: x + 12 + i * 40,
      y: midY + (Math.random() - 0.5) * (gapH * 0.5),
      r: 8, rot: 0, done: false,
    });
  }
}

function drawObs(o) {
  const gb = 10 + Math.sin(o.pulse) * 7;
  const la = 0.055 + Math.sin(o.pulse) * 0.035;

  ctx.save();
  /* laser tint */
  ctx.globalAlpha = la;
  ctx.fillStyle = o.glow;
  ctx.fillRect(0, o.y, GW, o.h);
  ctx.globalAlpha = 1;

  /* block */
  ctx.shadowColor = o.glow; ctx.shadowBlur = gb;
  ctx.fillStyle = o.color;
  rr(o.x, o.y, o.w, o.h, 5); ctx.fill();

  /* top highlight */
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  rr(o.x + 2, o.y + 2, o.w - 4, Math.min(9, o.h * 0.35), 2); ctx.fill();

  /* edge */
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.8;
  rr(o.x, o.y, o.w, o.h, 5); ctx.stroke();

  /* danger chevrons */
  const stripeH = 6, stripes = Math.floor(o.h / (stripeH * 2));
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let s = 0; s < stripes; s++) {
    const sy = o.y + 4 + s * stripeH * 2;
    if (sy + stripeH <= o.y + o.h - 4) {
      ctx.fillRect(o.x + 3, sy, o.w - 6, stripeH);
    }
  }
  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   CRYSTALS (NCR)
═══════════════════════════════════════════════════ */
function drawCrystal(c) {
  if (c.done) return;
  const pulse = 0.75 + Math.sin(c.rot * 1.8) * 0.25;

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.rot);
  ctx.shadowColor = C.gold; ctx.shadowBlur = 16 * pulse;

  /* outer hex */
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    i === 0 ? ctx.moveTo(Math.cos(a) * c.r, Math.sin(a) * c.r)
      : ctx.lineTo(Math.cos(a) * c.r, Math.sin(a) * c.r);
  }
  ctx.closePath();
  ctx.fillStyle = `rgba(245,158,11,0.22)`; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 1.8; ctx.stroke();

  /* inner gem hex */
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    i === 0 ? ctx.moveTo(Math.cos(a) * c.r * 0.48, Math.sin(a) * c.r * 0.48)
      : ctx.lineTo(Math.cos(a) * c.r * 0.48, Math.sin(a) * c.r * 0.48);
  }
  ctx.closePath();
  ctx.fillStyle = C.gL; ctx.fill();

  /* center dot */
  ctx.shadowBlur = 6; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   PARTICLES
═══════════════════════════════════════════════════ */
function burst(x, y, color, n = 10, speed = 4) {
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 / n) * i + Math.random() * 0.6;
    const s = speed * (0.7 + Math.random() * 0.6);
    particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5,
      life: 1, decay: 0.028 + Math.random() * 0.025, r: 2.5 + Math.random() * 3, c: color
    });
  }
}

function drawParticle(p) {
  if (p.life <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, p.life);
  ctx.shadowColor = p.c; ctx.shadowBlur = 9;
  ctx.fillStyle = p.c;
  ctx.beginPath();
  ctx.arc(p.x, p.y, Math.max(0.1, p.r * p.life), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   HUD
═══════════════════════════════════════════════════ */
function drawHUD() {
  /* backdrop */
  const hbg = ctx.createLinearGradient(0, 0, 0, CEIL + 6);
  hbg.addColorStop(0, 'rgba(7,7,26,0.95)'); hbg.addColorStop(1, 'rgba(7,7,26,0)');
  ctx.fillStyle = hbg; ctx.fillRect(0, 0, GW, CEIL + 6);

  const my = CEIL * 0.5 + 3;

  /* DISTANCE */
  ctx.save();
  ctx.shadowColor = C.white; ctx.shadowBlur = 5;
  ctx.fillStyle = C.white;
  ctx.font = '700 15px Orbitron, monospace';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.floor(GS.meters)}m`, 16, my);
  ctx.restore();

  /* NCR */
  ctx.save();
  ctx.shadowColor = C.gold; ctx.shadowBlur = 10;
  ctx.fillStyle = C.gold;
  ctx.font = '700 14px Orbitron, monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`◈ ${GS.crystalNCR}`, GW / 2, my);
  ctx.restore();

  /* LIVES */
  for (let i = 0; i < GS.maxLives; i++) {
    ctx.save();
    if (i < GS.lives) { ctx.shadowColor = C.red; ctx.shadowBlur = 10; ctx.fillStyle = C.red; }
    else { ctx.fillStyle = 'rgba(255,255,255,0.1)'; }
    drawHeart(GW - 16 - i * 20, my, 5.5);
    ctx.restore();
  }

  /* separator line */
  ctx.save();
  ctx.shadowColor = C.purple; ctx.shadowBlur = 8;
  ctx.strokeStyle = 'rgba(124,58,237,0.4)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, CEIL); ctx.lineTo(GW, CEIL); ctx.stroke();
  ctx.restore();
}

function drawHeart(x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.25);
  ctx.bezierCurveTo(x, y - s * 0.5, x - s * 1.25, y - s * 0.5, x - s, y + s * 0.3);
  ctx.bezierCurveTo(x - s, y + s * 1.05, x, y + s * 1.55, x, y + s * 1.75);
  ctx.bezierCurveTo(x, y + s * 1.55, x + s, y + s * 1.05, x + s, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 1.25, y - s * 0.5, x, y - s * 0.5, x, y + s * 0.25);
  ctx.fill();
}

/* ═══════════════════════════════════════════════════
   OVERLAY SCREENS
═══════════════════════════════════════════════════ */
function drawIdle() {
  drawBg();
  ctx.save();
  ctx.fillStyle = 'rgba(7,7,26,0.74)';
  ctx.fillRect(0, 0, GW, GH);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  /* NEON RUNNER title */
  ctx.shadowColor = C.cyan; ctx.shadowBlur = 38;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Orbitron, monospace';
  ctx.fillText('NEON', GW / 2, GH * 0.29);

  ctx.shadowColor = C.purple; ctx.shadowBlur = 32;
  ctx.fillStyle = C.pL;
  ctx.fillText('RUNNER', GW / 2, GH * 0.29 + 50);

  /* subtitle */
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(148,163,184,0.7)';
  ctx.font = '400 11px Inter, sans-serif';
  ctx.fillText('Уклоняйся · Собирай NCR · Будь лучшим', GW / 2, GH * 0.29 + 94);

  /* floating mini hero */
  const heroY = GH * 0.51 + Math.sin(GS.frame * 0.045) * 7;
  drawMiniHero(GW / 2, heroY, GS.frame);

  /* START button */
  const bx = GW / 2 - 88, by = GH * 0.67;
  ctx.shadowColor = C.purple; ctx.shadowBlur = 24;
  ctx.fillStyle = 'rgba(124,58,237,0.25)';
  rr(bx, by, 176, 50, 14); ctx.fill();
  ctx.strokeStyle = C.pL; ctx.lineWidth = 1.8;
  rr(bx, by, 176, 50, 14); ctx.stroke();
  ctx.shadowBlur = 12; ctx.fillStyle = '#fff';
  ctx.font = '700 17px Orbitron, monospace';
  ctx.fillText('НАЧАТЬ', GW / 2, by + 25);

  /* controls hint */
  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(100,116,139,0.55)';
  ctx.font = '400 11px Inter, sans-serif';
  ctx.fillText('Тап (Пробел) — прыжок · Не касайся земли', GW / 2, GH * 0.80);

  /* best */
  const best = +localStorage.getItem('neocore_best') || 0;
  if (best > 0) {
    ctx.shadowColor = C.gold; ctx.shadowBlur = 8; ctx.fillStyle = C.gold;
    ctx.font = '600 12px Orbitron, monospace';
    ctx.fillText(`◈  РЕКОРД: ${best}м`, GW / 2, GH * 0.87);
  }
  ctx.restore();
}

function drawMiniHero(cx, cy, frame) {
  ctx.save();
  ctx.translate(cx, cy);

  const bounce = Math.sin(frame * 0.05) * 5;
  ctx.translate(0, bounce);

  /* Skin Logic */
  const skinId = (typeof state !== 'undefined') ? state.equippedSkin : 'default';
  const glowColor = (typeof getSkinById === 'function') ? (getSkinById(skinId)?.color || C.purple) : C.purple;
  const filterStr = (typeof getSkinFilter === 'function') ? getSkinFilter(skinId) : 'none';

  /* Draw Image */
  if (heroImg.complete && heroImg.naturalWidth !== 0) {
    const w = 160;
    const h = 240;
    ctx.filter = filterStr;
    ctx.shadowColor = glowColor; ctx.shadowBlur = 20;
    ctx.drawImage(heroImg, -w / 2, -h / 2 + 25, w, h);
  }

  ctx.restore();
}

function drawCountdown() {
  drawBg(); drawPlayer();
  ctx.save();
  ctx.fillStyle = 'rgba(7,7,26,0.65)'; ctx.fillRect(0, 0, GW, GH);

  const n = Math.ceil(GS.countdown);
  const str = n > 0 ? String(n) : 'GO!';
  const pulse = 1 + Math.sin(GS.cdTimer * 0.01) * 0.12;

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(GW / 2, GH / 2);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = n > 0 ? C.red : C.cyan; ctx.shadowBlur = 45;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 80px Orbitron, monospace';
  ctx.fillText(str, 0, 0);
  ctx.restore(); ctx.restore();
}

function drawOver() {
  drawBg();
  ctx.save();
  ctx.fillStyle = 'rgba(7,7,26,0.80)'; ctx.fillRect(0, 0, GW, GH);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  /* GAME OVER */
  ctx.shadowColor = C.red; ctx.shadowBlur = 28;
  ctx.fillStyle = '#fff';
  ctx.font = '900 30px Orbitron, monospace';
  ctx.fillText('GAME', GW / 2, GH * 0.24);
  ctx.fillStyle = C.red;
  ctx.fillText('OVER', GW / 2, GH * 0.24 + 42);

  /* stats card */
  const cx = GW / 2 - 100, cy = GH * 0.40, cw = 200, ch = 110;
  ctx.shadowColor = C.purple; ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(124,58,237,0.12)';
  rr(cx, cy, cw, ch, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(124,58,237,0.38)'; ctx.lineWidth = 1;
  rr(cx, cy, cw, ch, 16); ctx.stroke();

  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(148,163,184,0.65)';
  ctx.font = '400 11px Inter, sans-serif';
  ctx.fillText('ДИСТАНЦИЯ', GW / 2, cy + 22);

  ctx.shadowColor = C.cyan; ctx.shadowBlur = 12;
  ctx.fillStyle = C.cL;
  ctx.font = '700 28px Orbitron, monospace';
  ctx.fillText(`${Math.floor(GS.meters)}м`, GW / 2, cy + 55);

  ctx.shadowColor = C.gold; ctx.shadowBlur = 10;
  ctx.fillStyle = C.gold;
  ctx.font = '700 15px Orbitron, monospace';
  ctx.fillText(`+${GS.crystalNCR + GS.distNCR} NCR`, GW / 2, cy + 90);

  /* record */
  const best = +localStorage.getItem('neocore_best') || 0;
  const isNew = Math.floor(GS.meters) >= best && best > 0;
  if (isNew || Math.floor(GS.meters) > 0) {
    ctx.shadowColor = isNew ? C.gold : 'transparent'; ctx.shadowBlur = isNew ? 14 : 0;
    ctx.fillStyle = isNew ? C.gold : 'rgba(100,116,139,0.6)';
    ctx.font = isNew ? '700 13px Orbitron, monospace' : '400 12px Inter, sans-serif';
    ctx.fillText(isNew ? '🏆  НОВЫЙ РЕКОРД!' : `Рекорд: ${best}м`, GW / 2, GH * 0.61);
  }

  /* AGAIN button */
  const ax = GW / 2 - 82, ay = GH * 0.675;
  ctx.shadowColor = C.purple; ctx.shadowBlur = 22;
  ctx.fillStyle = 'rgba(124,58,237,0.28)';
  rr(ax, ay, 164, 50, 14); ctx.fill();
  ctx.strokeStyle = C.pL; ctx.lineWidth = 1.8;
  rr(ax, ay, 164, 50, 14); ctx.stroke();
  ctx.shadowBlur = 10; ctx.fillStyle = '#fff';
  ctx.font = '700 15px Orbitron, monospace';
  ctx.fillText('ЕЩЁ РАЗ', GW / 2, ay + 25);

  /* MENU button */
  const mx = GW / 2 - 60, my = GH * 0.785;
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(100,116,139,0.4)'; ctx.lineWidth = 1;
  rr(mx, my, 120, 38, 10); ctx.stroke();
  ctx.fillStyle = 'rgba(100,116,139,0.6)';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.fillText('В МЕНЮ', GW / 2, my + 19);

  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   UPDATE / PHYSICS
═══════════════════════════════════════════════════ */
function update(dt) {
  GS.frame++;

  if (GS.phase === 'idle') return;

  if (GS.phase === 'countdown') {
    GS.cdTimer += dt;
    GS.countdown -= dt / 850;
    if (GS.countdown <= -0.4) startRun();
    return;
  }

  if (GS.phase === 'over') {
    GS.overDelay -= dt;
    return;
  }

  /* running */
  GS.spd = Math.min(BASE_SPD + GS.frame * SPD_INC, MAX_SPD);
  GS.scroll += GS.spd;
  GS.meters = GS.scroll / 6.2;

  /* distance NCR bonus (every 500m) */
  const dBonus = Math.floor(GS.meters / 500) * NCR_DIST_500;
  GS.distNCR = Math.min(dBonus, MAX_NCR_RUN);

  /* screen shake */
  if (GS.shake > 0) {
    GS.shake -= dt;
    GS.sx = (Math.random() - 0.5) * 8;
    GS.sy = (Math.random() - 0.5) * 5;
  } else { GS.sx = 0; GS.sy = 0; }

  /* player physics */
  PL.y += PL.vy;
  PL.vy += GRAV;

  if (PL.y >= GROUND - PLH) {
    PL.y = GROUND - PLH;
    PL.vy = 0;
    PL.jumps = 0;
  }
  if (PL.y < CEIL) { PL.y = CEIL; PL.vy = Math.max(0, PL.vy); }

  if (PL.invicMs > 0) PL.invicMs -= dt;

  /* obstacle spawn */
  GS.spawnTimer += GS.spd;
  const gap = Math.max(240, 440 - GS.frame * 0.06);
  if (GS.spawnTimer >= gap) { spawnObs(); GS.spawnTimer = 0; }

  /* move & collide obstacles */
  obstacles = obstacles.filter(o => o.x + o.w + 80 > 0);
  for (const o of obstacles) {
    o.x -= GS.spd;
    o.pulse = (o.pulse + 0.065) % (Math.PI * 2);
    if (PL.invicMs <= 0) {
      const ph = PL.sliding ? PLH_S : PLH;
      const py = PL.sliding ? PL.y + (PLH - PLH_S) : PL.y;
      if (aabb(PLX + 5, py + 4, PLW - 10, ph - 8, o.x, o.y, o.w, o.h)) {
        hitPlayer();
      }
    }
  }

  /* bg animation */
  GS.tunnelOff = (GS.tunnelOff + GS.spd * 0.0085) % 1;
  bgNodes.forEach(n => {
    n.x -= n.spd * GS.spd * 0.11;
    if (n.x < -2) { n.x = GW + 2; n.y = Math.random() * (GROUND - CEIL) + CEIL; }
  });

  /* move & collect crystals */
  crystals = crystals.filter(c => c.x + 20 > 0);
  for (const c of crystals) {
    c.x -= GS.spd;
    c.rot += 0.048;
    if (!c.done && aabb(PLX, PL.y, PLW, PLH, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2)) {
      c.done = true;
      GS.crystalNCR = Math.min(GS.crystalNCR + NCR_PER_CRYSTAL, MAX_NCR_RUN);
      burst(c.x, c.y, C.gold, 9, 3.5);
      tg?.HapticFeedback?.impactOccurred('light');
    }
  }

  /* particles */
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life -= p.decay;
  }
}

function hitPlayer() {
  GS.lives--;
  PL.invicMs = INVIC_D;
  GS.shake = SHAKE_D;
  PL.vy = -9;
  tg?.HapticFeedback?.impactOccurred('heavy');
  burst(PLX + PLW / 2, PL.y + PLH / 2, C.red, 16, 5);
  burst(PLX + PLW / 2, PL.y + PLH / 2, '#ff8800', 8, 3);
  if (GS.lives <= 0) {
    GS.phase = 'over';
    GS.overDelay = 600;
    saveResult();
  }
}

function saveResult() {
  const totalNCR = Math.min(GS.crystalNCR + GS.distNCR, MAX_NCR_RUN);
  const meters = Math.floor(GS.meters);
  // Call the new unified API in app.js
  if (typeof window.onGameEnd === 'function') window.onGameEnd(meters, totalNCR);
  const best = +localStorage.getItem('neocore_best') || 0;
  if (meters > best) localStorage.setItem('neocore_best', String(meters));
}

/* ═══════════════════════════════════════════════════
   RENDER
═══════════════════════════════════════════════════ */
function render() {
  ctx.save();
  ctx.translate(GS.sx, GS.sy);

  if (GS.phase === 'idle') { drawIdle(); }
  else if (GS.phase === 'countdown') { drawCountdown(); }
  else if (GS.phase === 'running') {
    drawBg();
    obstacles.forEach(drawObs);
    crystals.forEach(drawCrystal);
    particles.forEach(drawParticle);
    drawPlayer();
    drawHUD();
  }
  else if (GS.phase === 'over') { drawOver(); }

  ctx.restore();
}

/* ═══════════════════════════════════════════════════
   GAME LOOP
═══════════════════════════════════════════════════ */
let lastTs = 0;
let accumulator = 0;
function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(ts - lastTs, 50);
  lastTs = ts;
  accumulator += dt;
  
  ctx.setTransform(gSC, 0, 0, gSC, 0, 0);
  while (accumulator >= 16.666) {
    update(16.666);
    accumulator -= 16.666;
  }
  
  render();
  requestAnimationFrame(loop);
}

/* ═══════════════════════════════════════════════════
   CONTROLS
═══════════════════════════════════════════════════ */
let touchY0 = 0, touchX0 = 0;

function doJump() {
  if (GS.phase !== 'running') return;
  // Infinite jumps (Flappy Bird style)
  PL.vy = JUMP_V;
  PL.jumps++;
  tg?.HapticFeedback?.impactOccurred('medium');
  burst(PLX + PLW / 2, PL.y + PLH, C.cyan, 5, 2);
}
function doSlide() {
  // Disabled in Flappy Bird mode
}

function handleTap(cx, cy) {
  if (GS.phase === 'idle') { startCountdown(); return; }
  if (GS.phase === 'running') { doJump(); return; }
  if (GS.phase === 'over') {
    const gx = cx / (canvas.clientWidth / GW);
    const gy = cy / (canvas.clientHeight / GH);
    /* AGAIN */
    if (gx > GW / 2 - 82 && gx < GW / 2 + 82 && gy > GH * 0.675 && gy < GH * 0.675 + 50) { startCountdown(); }
    /* MENU */
    if (gx > GW / 2 - 60 && gx < GW / 2 + 60 && gy > GH * 0.785 && gy < GH * 0.785 + 38) { leaveGame(); }
  }
}

function initControls() {
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    touchY0 = e.touches[0].clientY;
    touchX0 = e.touches[0].clientX;
  }, { passive: false });

  canvas.addEventListener('touchend', e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.changedTouches[0];
    const dy = touch.clientY - touchY0;
    const dx = Math.abs(touch.clientX - touchX0);
    if (dy > 45 && dx < 60) { doSlide(); }
    else if (Math.abs(dy) < 35) { handleTap(touch.clientX - rect.left, touch.clientY - rect.top); }
  }, { passive: false });

  canvas.addEventListener('mousedown', e => { touchY0 = e.clientY; touchX0 = e.clientX; });
  canvas.addEventListener('mouseup', e => {
    const rect = canvas.getBoundingClientRect();
    const dy = e.clientY - touchY0;
    if (dy > 45) doSlide();
    else if (Math.abs(dy) < 15) handleTap(e.clientX - rect.left, e.clientY - rect.top);
  });

  window.addEventListener('keydown', e => {
    if (!document.getElementById('screen-game')?.classList.contains('active')) return;
    if (e.key === ' ' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (GS.phase === 'idle') startCountdown();
      else doJump();
    }
    if (e.key === 'ArrowDown' || e.key === 's') { e.preventDefault(); doSlide(); }
    if (e.key === 'Enter' && GS.phase === 'idle') startCountdown();
    if (e.key === 'r' && GS.phase === 'over') startCountdown();
    if (e.key === 'Escape') leaveGame();
  });
}

/* ═══════════════════════════════════════════════════
   GAME MANAGEMENT
═══════════════════════════════════════════════════ */
function startCountdown() {
  GS.phase = 'countdown';
  GS.countdown = 3;
  GS.cdTimer = 0;
  resetRunState();
}

function startRun() {
  GS.phase = 'running';
}

function resetRunState() {
  GS.scroll = 0;
  GS.meters = 0;
  GS.crystalNCR = 0;
  GS.distNCR = 0;
  GS.lives = GS.maxLives;
  GS.spd = BASE_SPD;
  GS.frame = 0;
  GS.shake = 0;
  GS.sx = GS.sy = 0;
  GS.tunnelOff = 0;
  GS.spawnTimer = 0;
  obstacles = [];
  crystals = [];
  particles = [];
  PL.y = GROUND - PLH;
  PL.vy = 0;
  PL.jumps = 0;
  PL.sliding = false;
  PL.invicMs = 0;
  PL.trail = [];
}

function leaveGame() {
  GS.phase = 'idle';
  if (typeof navigate === 'function') navigate('home');
}

/* ═══════════════════════════════════════════════════
   RESIZE
═══════════════════════════════════════════════════ */
function resizeCanvas() {
  const el = canvas.parentElement;
  const w = el.clientWidth;
  const h = el.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  gSC = (w * dpr) / GW;
}

/* ═══════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════ */
function initGame() {
  resizeCanvas();
  initBgNodes();
  initControls();
  window.addEventListener('resize', resizeCanvas);
  requestAnimationFrame(loop);
}

/* Public API for app.js */
window.openGame = function () {
  resizeCanvas();
  if (GS.phase === 'over') GS.phase = 'idle';
};

// addGameNCR replaced by window.onGameEnd defined in app.js

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGame);
} else {
  initGame();
}
