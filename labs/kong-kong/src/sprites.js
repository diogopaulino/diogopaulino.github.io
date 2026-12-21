/**
 * Desenho estilo ACM / Super Nintendo: formas suaves, luz quente, lenço vermelho.
 * Origem do Kong: pés no chão, centro horizontal do hitbox.
 */

import { PAL, THEMES, TILE, VIEW_W, VIEW_H, hash2 } from './config.js?v=5';

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) ctx.fillStyle = fill;
  ctx.fill();
}

function radGrad(ctx, x, y, r, c1, c2, ox = -0.35, oy = -0.4) {
  const g = ctx.createRadialGradient(x + r * ox, y + r * oy, r * 0.12, x, y, r);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

function drawScarf(ctx, t, wind, rolling) {
  const flutter = Math.sin(t * 10) * (rolling ? 0.4 : 1.6);
  const flutter2 = Math.sin(t * 10 + 1.3) * (rolling ? 0.3 : 1.9);
  ctx.fillStyle = PAL.scarfD;
  ellipse(ctx, 0.2, -13.2, 7.1, 2.6);
  ctx.fillStyle = PAL.scarf;
  ellipse(ctx, 0, -13.6, 6.6, 2.3);
  ctx.fillStyle = PAL.scarfL;
  ellipse(ctx, -1.6, -14.4, 2.4, 0.8);

  ctx.fillStyle = PAL.scarfD;
  ellipse(ctx, 5.8, -12.6, 2.6, 2.7);
  ctx.fillStyle = PAL.scarf;
  ellipse(ctx, 5.4, -13, 2.2, 2.3);
  ctx.fillStyle = PAL.scarfL;
  ellipse(ctx, 4.6, -13.6, 0.8, 0.7);

  const ends = [
    { x: 6.2, y: -12.2, w: flutter + wind, len: 8.5 },
    { x: 6.6, y: -11.4, w: flutter2 + wind * 0.7, len: 7.2 }
  ];
  for (const e of ends) {
    ctx.fillStyle = PAL.scarfD;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.quadraticCurveTo(e.x + 4 + e.w, e.y + e.len * 0.45, e.x + 5.5 + e.w, e.y + e.len);
    ctx.lineTo(e.x + 2.8 + e.w, e.y + e.len + 0.4);
    ctx.quadraticCurveTo(e.x + 2.4 + e.w * 0.5, e.y + e.len * 0.5, e.x - 0.4, e.y + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PAL.scarf;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.quadraticCurveTo(e.x + 3.2 + e.w, e.y + e.len * 0.42, e.x + 4.4 + e.w, e.y + e.len - 0.6);
    ctx.lineTo(e.x + 2.4 + e.w, e.y + e.len - 0.4);
    ctx.quadraticCurveTo(e.x + 2 + e.w * 0.4, e.y + e.len * 0.48, e.x, e.y + 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Kong Kong. `opt`: facing (-1|1), t, state, scarf, frame, flash
 * state: idle|run|jump|fall|roll|climb|hurt|swim|barrel
 */
export function drawKong(ctx, x, y, opt) {
  const facing = opt.facing < 0 ? -1 : 1;
  const t = opt.t || 0;
  const state = opt.state || 'idle';
  const scarf = opt.scarf !== false;
  const flash = opt.flash && Math.floor(t * 20) % 2 === 0;
  if (flash) return;

  const stride = opt.stride ?? t * 16;
  const bob = state === 'run' ? -Math.abs(Math.sin(stride)) * 1.2
    : state === 'idle' ? Math.sin(t * 3) * 0.6
    : state === 'climb' ? Math.sin(t * 10) * 1
    : 0;
  const roll = state === 'roll';
  const wind = facing * (state === 'run' || roll ? 2.2 : 0.4);
  const squash = opt.squash || 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * (1 + squash * 0.16), 1 - squash * 0.22);
  if (opt.grounded) ellipse(ctx, 0, 2, 9, 2.4, 'rgba(0,0,0,0.32)');
  if (roll) {
    // Pivô no centro do corpo. O sombreamento permanece no chão.
    ctx.translate(0, -10);
    ctx.rotate(opt.spin ?? t * 18);
    ctx.scale(.84, .75);
    ctx.translate(0, 13);
  }

  const legSwing = state === 'run' ? Math.sin(stride) * 5
    : state === 'climb' ? Math.sin(t * 10) * 4
    : 0;
  if (!roll) {
    ctx.fillStyle = PAL.furD;
    ellipse(ctx, -4.2, -2 + bob + Math.max(0, -legSwing * 0.15), 3.1, 4.2);
    ellipse(ctx, 3.8, -2 + bob + Math.max(0, legSwing * 0.15), 3.1, 4.2);
    ctx.fillStyle = PAL.fur;
    ellipse(ctx, -4, -2.6 + bob + Math.max(0, -legSwing * 0.15), 2.6, 3.6);
    ellipse(ctx, 4, -2.6 + bob + Math.max(0, legSwing * 0.15), 2.6, 3.6);
    ctx.fillStyle = PAL.skin;
    ellipse(ctx, -4.2 - legSwing * .35, 1.2 + bob - Math.max(0, legSwing * .4), 2.2, 1.5);
    ellipse(ctx, 4.2 + legSwing * .35, 1.2 + bob - Math.max(0, -legSwing * .4), 2.2, 1.5);
  }

  const by = -9 + bob;
  ctx.fillStyle = radGrad(ctx, 0, by, 11, PAL.furL, PAL.furD);
  ellipse(ctx, 0, by, 8.4, 7.6);
  ctx.fillStyle = PAL.skin;
  ellipse(ctx, 0.6, by + 2.2, 4.6, 3.8);

  const armSwing = state === 'run' ? -Math.sin(stride) * 28
    : state === 'jump' ? -84 : state === 'fall' ? -50
    : state === 'climb' ? Math.sin(t * 10 + Math.PI) * 6
    : 2;
  if (!roll) {
    ctx.fillStyle = PAL.fur;
    ctx.save();
    ctx.translate(-7, by);
    ctx.rotate((-armSwing * Math.PI) / 180);
    ellipse(ctx, 0, 4, 2.4, 4.4);
    ctx.fillStyle = PAL.skin;
    ellipse(ctx, 0.2, 8, 2.1, 1.8);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = PAL.fur;
    ctx.translate(7, by);
    ctx.rotate((armSwing * Math.PI) / 180);
    ellipse(ctx, 0, 4, 2.4, 4.4);
    ctx.fillStyle = PAL.skin;
    ellipse(ctx, -0.2, 8, 2.1, 1.8);
    ctx.restore();
  }

  const hy = -18 + bob;
  ctx.fillStyle = PAL.furD;
  ellipse(ctx, -6.4, hy - 4.2, 3.3, 3.1);
  ellipse(ctx, 6.4, hy - 4.2, 3.3, 3.1);
  ctx.fillStyle = PAL.skin;
  ellipse(ctx, -6.2, hy - 4, 1.8, 1.6);
  ellipse(ctx, 6.2, hy - 4, 1.8, 1.6);

  ctx.fillStyle = radGrad(ctx, 0, hy, 9, PAL.furL, PAL.furD, -0.25, -0.45);
  ellipse(ctx, 0, hy, 8.2, 7.4);

  ctx.fillStyle = PAL.skin;
  ellipse(ctx, 0.8, hy + 1.6, 5.4, 4.4);
  ctx.fillStyle = PAL.skinD;
  ellipse(ctx, 1.6, hy + 3.4, 2.4, 1.6);

  ctx.fillStyle = PAL.white;
  ellipse(ctx, -1.6, hy - 0.6, 2.3, 2.5);
  ellipse(ctx, 3.2, hy - 0.6, 2.3, 2.5);
  ctx.fillStyle = PAL.eye;
  const look = state === 'hurt' ? 0.6 : 0;
  ellipse(ctx, -1.3 + look, hy - 0.3, 1.15, 1.35);
  ellipse(ctx, 3.5 + look, hy - 0.3, 1.15, 1.35);
  ctx.fillStyle = '#fff';
  ellipse(ctx, -1.8, hy - 1, 0.55, 0.55);
  ellipse(ctx, 3, hy - 1, 0.55, 0.55);

  if (state === 'hurt') {
    ctx.strokeStyle = PAL.eye;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0.4, hy + 3.6);
    ctx.quadraticCurveTo(1.4, hy + 2.8, 2.6, hy + 3.6);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#c45a48';
    ellipse(ctx, 1.6, hy + 3.8, 1.3, 0.7);
  }

  if (scarf) drawScarf(ctx, t, wind, roll);
  else {
    ctx.fillStyle = 'rgba(80,40,20,0.35)';
    ellipse(ctx, 0, -13.4, 5.2, 1.4);
  }

  ctx.restore();
}

export function drawScarfPickup(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 5) * 2);
  ctx.rotate(Math.sin(t * 3) * 0.25);
  ctx.fillStyle = PAL.scarfD;
  roundRect(ctx, -7, -3, 14, 6, 2);
  ctx.fill();
  ctx.fillStyle = PAL.scarf;
  roundRect(ctx, -6.5, -3.4, 13, 5.4, 2);
  ctx.fill();
  ctx.fillStyle = PAL.scarfL;
  ctx.fillRect(-4, -2.4, 6, 1.2);
  ctx.restore();
}

export function drawBanana(ctx, x, y, t, bunch = false) {
  const bob = Math.sin(t * 4 + x * 0.05) * 1.6;
  ctx.save();
  ctx.translate(x, y + bob);
  const n = bunch ? 3 : 1;
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(bunch ? (i - 1) * 3.2 : 0, bunch ? Math.abs(i - 1) * 1.4 : 0);
    ctx.rotate(-0.5 + i * 0.45);
    ctx.fillStyle = PAL.bananaD;
    ctx.beginPath();
    ctx.ellipse(0, 2, 3.4, 6.2, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAL.banana;
    ctx.beginPath();
    ctx.ellipse(-0.3, 1.6, 2.8, 5.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6b0';
    ctx.beginPath();
    ctx.ellipse(-1, 0.4, 1, 2.2, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2410';
    ellipse(ctx, 0.2, -4.2, 1.1, 1.1);
    ctx.restore();
  }
  ctx.restore();
}

export function drawLetter(ctx, x, y, ch, t) {
  const bob = Math.sin(t * 3 + ch.charCodeAt(0)) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = 'rgba(255, 210, 60, 0.28)';
  ellipse(ctx, 0, 0, 9, 9);
  ctx.fillStyle = '#f6d03a';
  roundRect(ctx, -7, -8, 14, 16, 3);
  ctx.fill();
  ctx.fillStyle = '#7a4a08';
  ctx.font = 'bold 12px "Titan One", "Lilita One", system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, 0, 1);
  ctx.restore();
}

export function drawBalloon(ctx, x, y, t) {
  const bob = Math.sin(t * 3) * 2.4;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = '#fff6ea';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.quadraticCurveTo(4, 14, 0, 20);
  ctx.stroke();
  ctx.fillStyle = '#e31b23';
  ellipse(ctx, 0, 0, 7, 8.4);
  ctx.fillStyle = '#ff6b6b';
  ellipse(ctx, -2, -2, 2.4, 3);
  ctx.fillStyle = '#8e1018';
  ctx.beginPath();
  ctx.moveTo(-2, 8);
  ctx.lineTo(2, 8);
  ctx.lineTo(0, 10.5);
  ctx.fill();
  ctx.restore();
}

export function drawBarrel(ctx, x, y, kind, t, angle = 0, charge = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'cannon' || kind === 'cannonUp' || kind === 'cannonDiag') {
    ctx.rotate(angle);
    if (charge > 0) {
      const pulse = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * (10 + charge * 26)));
      ctx.fillStyle = `rgba(255,210,80,${pulse * charge})`;
      ellipse(ctx, 16, 0, 5 + charge * 5, 7 + charge * 5);
    }
    ctx.fillStyle = '#4a2a12';
    roundRect(ctx, -6, -8, 22, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#7a4a22';
    roundRect(ctx, -5, -7, 20, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#1a1008';
    ellipse(ctx, 16, 0, 4, 6);
    ctx.fillStyle = '#c07838';
    ellipse(ctx, -4, 0, 8, 9);
    ctx.fillStyle = '#6a3418';
    ellipse(ctx, -4, 0, 5, 6);
    ctx.restore();
    return;
  }
  const body = kind === 'tnt' ? '#b43a28' : kind === 'bounce' ? '#3a8a48' : '#c07838';
  const band = kind === 'tnt' ? '#f0e0a0' : '#5a3418';
  if (kind === 'tnt' && charge > 0) {
    const pulse = 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(t * (8 + charge * 30)));
    ctx.fillStyle = `rgba(255,90,40,${pulse * charge})`;
    ellipse(ctx, 0, 0, 13 + charge * 4, 14 + charge * 4);
  }
  ctx.fillStyle = '#4a2a10';
  ellipse(ctx, 0, 1, 11, 12);
  ctx.fillStyle = body;
  ellipse(ctx, 0, 0, 10, 11);
  ctx.fillStyle = band;
  ctx.fillRect(-10, -3, 20, 3);
  ctx.fillRect(-10, 4, 20, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ellipse(ctx, -3, -4, 3, 4);
  if (kind === 'tnt') {
    ctx.fillStyle = '#f0e0a0';
    ctx.font = 'bold 7px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 0.5);
  }
  if (kind === 'dk') {
    ctx.fillStyle = PAL.scarf;
    ellipse(ctx, 0, -1, 4, 4);
    ctx.fillStyle = PAL.white;
    ctx.font = 'bold 6px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('K', 0, 1);
  }
  ctx.restore();
}

export function drawEnemy(ctx, e, t) {
  ctx.save();
  ctx.translate(e.x + e.w / 2, e.y + e.h);
  const face = e.vx < 0 ? -1 : 1;
  ctx.scale(face, 1);
  const bob = Math.sin(t * 8 + e.x) * 0.8;

  if (e.type === 'bee') {
    ctx.translate(0, -8 + Math.sin(t * 6 + e.x) * 3);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ellipse(ctx, 0, 10, 6, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ellipse(ctx, -5, -4, 5, 3);
    ellipse(ctx, 5, -4, 5, 3);
    ctx.fillStyle = '#f0c030';
    ellipse(ctx, 0, 0, 7, 5.5);
    ctx.fillStyle = '#2a2218';
    ctx.fillRect(-7, -1.2, 14, 2.4);
    ctx.fillStyle = PAL.white;
    ellipse(ctx, 3, -1, 1.6, 1.8);
    ctx.fillStyle = PAL.eye;
    ellipse(ctx, 3.4, -1, 0.8, 0.9);
    ctx.fillStyle = PAL.scarf;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(10, -1);
    ctx.lineTo(7, 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (e.type === 'quill') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ellipse(ctx, 0, 1, 8, 2);
    ctx.fillStyle = '#c8b090';
    ellipse(ctx, 0, -6 + bob, 8, 6);
    ctx.fillStyle = '#6a5030';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 2, -8);
      ctx.lineTo(i * 2 + 0.5, -16);
      ctx.lineTo(i * 2 + 1.6, -8);
      ctx.fill();
    }
    ctx.fillStyle = PAL.white;
    ellipse(ctx, 3, -7 + bob, 1.6, 1.7);
    ctx.fillStyle = PAL.eye;
    ellipse(ctx, 3.4, -7 + bob, 0.8, 0.9);
    ctx.restore();
    return;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ellipse(ctx, 0, 1, 8, 2.2);
  ctx.fillStyle = '#3a8a48';
  ellipse(ctx, -4, -3 + bob, 3, 3.4);
  ellipse(ctx, 4, -3 + bob, 3, 3.4);
  ctx.fillStyle = '#4cb05a';
  ellipse(ctx, 0, -8 + bob, 8.5, 7);
  ctx.fillStyle = '#d8e070';
  ellipse(ctx, 2, -6 + bob, 4, 3.4);
  ctx.fillStyle = PAL.white;
  ellipse(ctx, 3.2, -9 + bob, 1.8, 2);
  ctx.fillStyle = PAL.eye;
  ellipse(ctx, 3.6, -8.8 + bob, 0.9, 1);
  ctx.fillStyle = '#2a5028';
  ellipse(ctx, 7, -7 + bob, 2.4, 1.4);
  ctx.restore();
}

export function drawBoss(ctx, b, t) {
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h);
  const face = b.vx < 0 ? -1 : 1;
  ctx.scale(face, 1);
  const bob = Math.sin(t * 4) * 1.2;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ellipse(ctx, 0, 2, 18, 4);
  ctx.fillStyle = '#2f6a38';
  ellipse(ctx, -10, -6 + bob, 6, 7);
  ellipse(ctx, 10, -6 + bob, 6, 7);
  ctx.fillStyle = '#3d8a44';
  ellipse(ctx, 0, -16 + bob, 20, 16);
  ctx.fillStyle = '#c8d878';
  ellipse(ctx, 6, -12 + bob, 10, 8);
  ctx.fillStyle = PAL.white;
  ellipse(ctx, 8, -20 + bob, 4, 4.4);
  ctx.fillStyle = PAL.eye;
  ellipse(ctx, 9, -19.4 + bob, 2, 2.2);
  ctx.fillStyle = '#1a3018';
  roundRect(ctx, 10, -10 + bob, 14, 5, 2);
  ctx.fill();
  ctx.fillStyle = PAL.white;
  for (let i = 0; i < 4; i++) ellipse(ctx, 12 + i * 3, -8.4 + bob, 1, 1.6);
  ctx.fillStyle = '#f0c030';
  ctx.beginPath();
  ctx.moveTo(-6, -30 + bob);
  ctx.lineTo(0, -40 + bob);
  ctx.lineTo(6, -30 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PAL.scarf;
  ellipse(ctx, 0, -38 + bob, 3, 3);
  ctx.restore();
}

export function drawExit(ctx, x, y, t) {
  const glow = 0.45 + Math.sin(t * 4) * 0.15;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = `rgba(246, 208, 58, ${glow})`;
  ellipse(ctx, 0, -10, 16, 18);
  ctx.fillStyle = '#6b3a1c';
  roundRect(ctx, -12, -28, 24, 28, 4);
  ctx.fill();
  ctx.fillStyle = '#3e2110';
  roundRect(ctx, -8, -24, 16, 20, 3);
  ctx.fill();
  ctx.fillStyle = PAL.banana;
  ellipse(ctx, 0, -16, 5, 5);
  // Bandeira vermelha + seta pulando: "o fim da fase é aqui" (fácil de ler para crianças).
  ctx.fillStyle = '#4a2a12';
  ctx.fillRect(15, -46, 2.5, 46);
  const wave = Math.sin(t * 6) * 2;
  ctx.fillStyle = PAL.scarf;
  ctx.beginPath();
  ctx.moveTo(17.5, -46);
  ctx.quadraticCurveTo(26, -44 + wave, 34, -41);
  ctx.quadraticCurveTo(26, -37 - wave, 17.5, -35);
  ctx.closePath();
  ctx.fill();
  const hop = Math.abs(Math.sin(t * 4)) * 5;
  ctx.fillStyle = '#fff6ea';
  ctx.beginPath();
  ctx.moveTo(-6, -48 - hop);
  ctx.lineTo(6, -48 - hop);
  ctx.lineTo(0, -40 - hop);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Barril rolado pelo Rei Croco (obstáculo). Gira conforme anda. */
export function drawRollBarrel(ctx, x, y, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#4a2a10';
  ellipse(ctx, 0, 0, 8, 8);
  ctx.fillStyle = '#c07838';
  ellipse(ctx, 0, 0, 7, 7);
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(-7, -1.2, 14, 2.4);
  ctx.fillRect(-1.2, -7, 2.4, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ellipse(ctx, -2.5, -2.5, 2, 2);
  ctx.restore();
}

// Uma faixa contínua de floresta por distância. Desenhamos só quando muda o
// bioma. Os 3 períodos senoidais fecham em 960 px, inclusive na volta da câmera.
const STRIP = VIEW_W * 2;
let scenery;
// Recortes da ilha em duas profundidades, pré-renderizados na troca de bioma.
function landscape(theme, cavern, rim) {
  const layer = document.createElement('canvas');
  layer.width = STRIP;
  layer.height = VIEW_H;
  const g = layer.getContext('2d');
  if (rim) {
    for (let n = 0; n < 24; n++) {
      const x = n * 40;
      const height = 10 + Math.floor(28 * hash2(n, 85));
      for (const dx of [x, x + STRIP]) {
        g.fillStyle = theme.mid;
        g.fillRect(dx, 0, 1, height);
        for (let y = height; y > 5; y -= 6) {
          g.fillStyle = theme.grass;
          g.fillRect(dx + (y % 4 ? 1 : -3), y - 2, 3, 4);
        }
        for (let j = -3; j < 4; j++) {
          const len = Math.floor(8 + hash2(n, j + 4) * 18);
          g.save();
          g.translate(dx, -3);
          g.rotate(j * .46);
          g.beginPath();
          g.moveTo(-4, 0);
          g.quadraticCurveTo(-9, len * .7, 0, len);
          g.quadraticCurveTo(7, len * .6, 5, 0);
          g.fillStyle = j % 2 ? theme.mid : '#0a352c';
          g.fill();
          g.fillStyle = '#dfff731f';
          g.fillRect(-1, 0, 1, len - 3);
          g.restore();
        }
      }
    }
    return layer;
  }
  for (let n = 0; n < 7; n++) {
    const x = 48 + n * 141;
    const y = 23 + Math.floor(40 * hash2(n, 9));
    if (cavern) {
      // Cristais iluminados entre as colunas de basalto.
      const glow = theme === THEMES.throne ? '#ff9e37' : '#41f7f8';
      g.fillStyle = radGrad(g, x, y, 46, glow + '88', glow + '00', 0, 0);
      g.fillRect(x - 46, y - 46, 92, 92);
      for (let j = 0; j < 5; j++) {
        const p = x + j * 12 - 30;
        const h = Math.floor(26 * hash2(j, n));
        g.fillStyle = theme.mid;
        g.fillRect(p, 0, 12, h);
        g.fillStyle = glow + '77';
        g.fillRect(p, h, 12, 3);
        g.fillRect(p + 3, h, 2, 12 + h);
      }
      continue;
    }
    // Paredões de arenito com nascentes, rachaduras e patamares.
    const stone = theme === THEMES.ruins ? '#aa6240' : '#438595';
    g.fillStyle = stone;
    g.fillRect(x - 31, y, 62, 134);
    for (let j = -7; j <= 7; j++) {
      const px = x + j * 5;
      const py = y + Math.floor(16 * hash2(j + 7, n) + .55 * j * j);
      g.fillStyle = stone;
      g.fillRect(px, py, 6, 110);
      g.fillStyle = j < 1 ? '#09204b35' : '#fffed238';
      g.fillRect(px, py, 3, Math.floor(24 + 56 * hash2(n, j)));
      g.fillStyle = theme.far;
      g.fillRect(px, py - 4, 7, 10);
      g.fillStyle = theme.grassL;
      g.fillRect(px - 1, py - 5, 8, 3);
    }
    g.fillStyle = theme.far;
    g.fillRect(x - 33, y - 3, 66, 11);
    g.fillStyle = theme.grassL;
    g.fillRect(x - 33, y - 4, 66, 4);
    if (theme === THEMES.ruins) {
      for (let k = 0; k < 3; k++) {
        g.fillStyle = stone;
        g.fillRect(x - 19 + k * 6, y - k * 7 - 11, 38 - k * 12, 7);
        g.fillStyle = '#66392d';
        g.fillRect(x - 21 + k * 6, y - k * 7 - 11, 42 - k * 12, 2);
      }
    } else if (n % 2 === 0 || theme === THEMES.falls) {
      g.fillStyle = '#72d9de';
      g.fillRect(x - 8, y - 4, 16, 114);
      for (let k = 0; k < 7; k++) {
        g.fillStyle = k % 2 ? '#d9ffe9' : '#9fefff';
        g.fillRect(x + k * 2 - 7, y - 4, 2, Math.floor(hash2(k, n) * 54) + 10);
      }
    }
  }
  return layer;
}

function forest(theme, near, cavern) {
  const layer = document.createElement('canvas');
  layer.width = STRIP;
  layer.height = VIEW_H;
  const g = layer.getContext('2d');
  const color = near ? theme.mid : theme.far;
  const slope = x => {
    const a = x * 2 * Math.PI / STRIP;
    return Math.floor((near ? 172 : 118) + 22 * Math.sin(3 * a) + 14 * Math.sin(7 * a + near) + 5 * Math.sin(15 * a));
  };
  for (let x = 0; x < STRIP; x += 2) {
    const y = slope(x) + Math.floor(hash2(x, 4) * 5);
    g.fillStyle = color;
    g.fillRect(x, y, 2, VIEW_H - y);
    g.fillStyle = 'rgba(255,249,209,.08)';
    g.fillRect(x, y, 2, 4 + Math.floor(12 * hash2(x, 3)));
  }
  for (let i = 0; i < 94; i++) {
    const x = Math.floor(hash2(i, 3) * STRIP);
    const y = slope(x);
    const h = Math.floor(hash2(i, 7) ** 3 * (near ? 66 : 31)) + 9;
    // Reproduzir as copas que atravessam a emenda do cenário.
    for (const dx of [x, x - STRIP, x + STRIP]) {
      if (dx < -30 || dx > STRIP + 30) continue;
      g.fillStyle = color;
      if (cavern) {
        g.fillRect(dx, y - h, 12, h + 18);
        g.fillStyle = '#ffffff13';
        g.fillRect(dx, y - h, 3, h);
        continue;
      }
      g.fillRect(dx, y - h, near ? 4 : 2, h + 12);
      for (let j = 0; j < 7; j++) {
        const px = dx + Math.floor(hash2(i, j) * 26) - 13;
        const py = y - h + Math.floor(hash2(j, i) * 12);
        const r = 4 + Math.floor(hash2(j + 6, i) * 9);
        g.fillStyle = color;
        ellipse(g, px, py, r, r * .7);
        g.fillStyle = '#ffffbc24';
        g.fillRect(px - 3, py - Math.floor(.7 * r), 6, 2);
        if (j % 3 === 0) g.fillRect(px + r, py, 1, r + 6);
      }
    }
  }
  const haze = g.createLinearGradient(0, near ? 120 : 55, 0, VIEW_H);
  haze.addColorStop(0, 'transparent');
  haze.addColorStop(1, theme.sky[2]);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = near ? .36 : .84;
  g.fillStyle = haze;
  g.fillRect(0, 0, STRIP, VIEW_H);
  return layer;
}

// O mosaico só define a colisão. Uma textura contínua de terra e raízes evita
// que o padrão de quadrados seja visível por baixo das plataformas.
function soil(theme) {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 128;
  const g = atlas.getContext('2d');
  g.fillStyle = theme.dirtD;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(hash2(i, 45) * 128);
    const y = Math.floor(hash2(i, 51) * 128);
    const w = 1 + Math.floor(9 * hash2(i, 0));
    g.fillStyle = i % 3 ? theme.dirt : '#180e1e4d';
    g.fillRect(x, y, w, 3);
    g.fillStyle = '#ffca742b';
    g.fillRect(x, y, w >> 1, 1);
  }
  return atlas;
}

export function drawTile(ctx, ch, tx, ty, theme, t) {
  const x = tx * TILE;
  const y = ty * TILE;
  if (ch === '.' || ch === 'S' || ch === 'X') return;

  if (ch === '~') {
    const wave = Math.sin(t * 3 + tx) * 1.4;
    ctx.fillStyle = theme.water;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + 4 + wave, TILE, TILE);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#b8ecff';
    ctx.fillRect(x, y + 4 + wave, TILE, 2);
    ctx.globalAlpha = 1;
    return;
  }

  if (ch === '|') {
    ctx.strokeStyle = '#6a3a18';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + 8 + Math.sin(t * 2 + ty) * 1.2, y + TILE);
    ctx.stroke();
    ctx.strokeStyle = '#4aaa3a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 6);
    ctx.quadraticCurveTo(x + 8, y + 8, x + 12, y + 5);
    ctx.stroke();
    return;
  }

  if (ch === '^') {
    ctx.fillStyle = '#8a8a90';
    ctx.beginPath();
    ctx.moveTo(x, y + TILE);
    ctx.lineTo(x + 4, y + 2);
    ctx.lineTo(x + 8, y + TILE);
    ctx.lineTo(x + 12, y + 2);
    ctx.lineTo(x + 16, y + TILE);
    ctx.fill();
    return;
  }

  if (ch === '-') {
    ctx.fillStyle = theme.grass;
    roundRect(ctx, x, y + 4, TILE, 5, 2);
    ctx.fill();
    ctx.fillStyle = theme.grassL;
    ctx.fillRect(x + 1, y + 5, TILE - 2, 2);
    return;
  }

  if (ch === '@' || ch === '*') {
    ctx.fillStyle = '#8a5a28';
    roundRect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, 2);
    ctx.fill();
    ctx.strokeStyle = '#4a2a10';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
    return;
  }

  ctx.drawImage(scenery.soil, x & 127, y & 127, TILE, TILE, x, y, TILE, TILE);
  if (ch === '=') {
    ctx.fillStyle = '#210e1680';
    ctx.fillRect(x, y + 4, TILE, 4);
    ctx.fillStyle = theme.grass;
    ctx.fillRect(x, y, TILE, 5);
    ctx.fillStyle = theme.grassL;
    ctx.fillRect(x, y, TILE, 2);
    for (let i = 0; i < TILE; i += 3) {
      const tuft = Math.floor(4 * hash2(tx, ty + i));
      ctx.fillStyle = theme.grass;
      ctx.fillRect(x + i, y + 3, 2, 2 + tuft);
      ctx.fillStyle = theme.grassL;
      ctx.fillRect(x + i, y - tuft, 1, tuft);
    }
  }
}

// Gradiente do céu é fixo por tema: cria uma vez e reusa (antes era 1 por frame).
let skyCtx = null;
const skyCache = new Map();

function skyGradient(ctx, themeName, theme) {
  if (skyCtx !== ctx) {
    skyCtx = ctx;
    skyCache.clear();
  }
  let sky = skyCache.get(themeName);
  if (!sky) {
    sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, theme.sky[0]);
    sky.addColorStop(0.55, theme.sky[1]);
    sky.addColorStop(1, theme.sky[2]);
    skyCache.set(themeName, sky);
  }
  return sky;
}

export function drawBackground(ctx, themeName, camX, camY, t) {
  const theme = THEMES[themeName] || THEMES.jungle;
  ctx.fillStyle = skyGradient(ctx, themeName, theme);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (themeName === 'jungle' || themeName === 'canopy' || themeName === 'ruins') {
    ctx.fillStyle = 'rgba(255, 236, 160, 0.12)';
    ctx.beginPath();
    ctx.arc(360, 40, 50, 0, Math.PI * 2);
    ctx.fill();
  }

  const cloudColors = {
    jungle: 'rgba(255,255,255,0.4)',
    canopy: 'rgba(255,255,255,0.32)',
    ruins: 'rgba(255,235,205,0.28)',
    falls: 'rgba(255,255,255,0.45)',
    throne: 'rgba(255,160,120,0.12)'
  };
  const cloudColor = cloudColors[themeName];
  if (cloudColor) {
    ctx.fillStyle = cloudColor;
    const parC = camX * 0.08;
    for (let i = -1; i < 6; i++) {
      const cx = i * 160 - (parC % 160);
      const cy = 26 + (i % 3) * 14;
      ellipse(ctx, cx + 30, cy, 26, 9);
      ellipse(ctx, cx + 55, cy + 4, 18, 7);
      ellipse(ctx, cx + 10, cy + 5, 16, 6);
    }
  }

  if (scenery?.theme !== theme) {
    const cavern = themeName === 'mine' || themeName === 'throne';
    scenery = {
      theme,
      horizon: landscape(theme, cavern, false),
      fringe: cavern ? null : landscape(theme, cavern, true),
      far: forest(theme, false, cavern), near: forest(theme, true, cavern), soil: soil(theme)
    };
  }
  const scroll = (strip, speed) => {
    const x = Math.floor(camX * speed) % STRIP;
    ctx.drawImage(strip, -x, 0);
    if (x + VIEW_W > STRIP) ctx.drawImage(strip, STRIP - x, 0);
  };
  scroll(scenery.horizon, .12);
  scroll(scenery.far, .18);
  scroll(scenery.near, .4);

  if (themeName === 'falls') {
    ctx.fillStyle = 'rgba(180, 230, 255, 0.22)';
    for (let i = 0; i < 4; i++) {
      const wx = 80 + i * 110 - ((camX * 0.3) % 110);
      ctx.fillRect(wx, 0, 18, VIEW_H);
    }
  }

  if (themeName === 'mine') {
    ctx.fillStyle = 'rgba(255, 180, 60, 0.08)';
    for (let i = 0; i < 6; i++) {
      const lx = 40 + i * 90 - ((camX * 0.2) % 90);
      ctx.beginPath();
      ctx.arc(lx, 50, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = theme.fog;
  ctx.fillRect(0, VIEW_H - 70, VIEW_W, 70);
}

export function drawForeground(ctx, themeName, camX, t) {
  if (themeName === 'mine' || themeName === 'throne') return;
  const x = Math.floor(camX * .92) % STRIP;
  ctx.drawImage(scenery.fringe, -x, 0);
  if (x + VIEW_W > STRIP) ctx.drawImage(scenery.fringe, STRIP - x, 0);
}

export function drawWorldMap(ctx, save, cursor, t) {
  drawBackground(ctx, 'jungle', t * 12, 0, t);
  ctx.fillStyle = '#0f7880';
  ctx.fillRect(0, 92, VIEW_W, VIEW_H - 92);
  for (let i = 1; i < 64; i++) {
    ctx.fillStyle = i % 3 ? '#94fcde66' : '#2aaab9';
    ctx.fillRect((hash2(i, 0) * VIEW_W + t * 5) % VIEW_W, 94 + 164 * hash2(i, 2), i % 13 + 4, 1);
  }
  for (let i = 0; i < 3; i++) {
    const c = ['#65dbc2', '#eec674', '#318352'][i];
    ellipse(ctx, 222, 162 - 3 * i, 197 - i * 6, 68 - i * 6, c);
    ellipse(ctx, 364, 142 - 3 * i, 99 - i * 6, 51 - i * 6, c);
    ellipse(ctx, 117, 160 - 3 * i, 88 - i * 6, 52 - i * 6, c);
  }
  for (let i = 0; i < 18; i++) {
    const x = 96 + i * 15;
    const y = 123 - 14 * Math.sin(i * .28);
    ctx.fillStyle = '#754528';
    ctx.fillRect(x, y - 10, 4, 13);
    ellipse(ctx, x + 2, y - 9, 8, 6, '#16603e');
    ellipse(ctx, x, y - 13, 8, 4, '#72b741');
  }

  const nodes = [
    { x: 90, y: 176, name: 'Trilha' },
    { x: 150, y: 148, name: 'Cipós' },
    { x: 220, y: 168, name: 'Canhões' },
    { x: 290, y: 140, name: 'Mina' },
    { x: 350, y: 166, name: 'Catarata' },
    { x: 410, y: 132, name: 'Trono' }
  ];

  ctx.strokeStyle = '#f0d48a';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length; i++) ctx.lineTo(nodes[i].x, nodes[i].y);
  ctx.stroke();
  ctx.setLineDash([]);

  nodes.forEach((n, i) => {
    const unlocked = i < save.unlocked;
    const cleared = save.clear.includes(i);
    ctx.fillStyle = unlocked ? '#f6d03a' : '#5a5a5a';
    ellipse(ctx, n.x, n.y, 12, 12);
    ctx.fillStyle = unlocked ? '#7a4a08' : '#2a2a2a';
    ctx.font = 'bold 10px "Titan One", system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), n.x, n.y + 1);
    if (cleared) {
      ctx.fillStyle = PAL.scarf;
      ellipse(ctx, n.x + 8, n.y - 8, 4, 4);
    }
    ctx.fillStyle = '#fff6ea';
    ctx.font = 'bold 9px "Nunito", system-ui';
    ctx.strokeStyle = '#16353b';
    ctx.lineWidth = 3;
    ctx.strokeText(n.name, n.x, n.y + 20);
    ctx.fillText(n.name, n.x, n.y + 20);
    if (i === cursor) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 14 + Math.sin(t * 6), 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  const c = nodes[cursor];
  drawKong(ctx, c.x, c.y - 22, { facing: 1, t, state: 'idle', scarf: true });

  ctx.fillStyle = '#fff6ea';
  ctx.font = '22px "Titan One", "Lilita One", system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#402510';
  ctx.lineWidth = 5;
  ctx.strokeText('ILHA DO LENÇO', 240, 30);
  ctx.fillText('ILHA DO LENÇO', 240, 30);
  ctx.font = 'bold 11px "Nunito", system-ui';
  ctx.fillStyle = 'rgba(255,246,234,0.9)';
  const progress = `${save.clear.length} / ${nodes.length} fases concluídas`;
  ctx.strokeText(progress, 240, 54);
  ctx.fillText(progress, 240, 54);
}

/** Fundo animado da tela inicial; título, regras e botões ficam no painel HTML. */
export function drawTitle(ctx, t) {
  drawBackground(ctx, 'jungle', t * 20, 0, t);
  drawForeground(ctx, 'jungle', t * 20, t);
  for (let i = 0; i < 8; i++) {
    drawBanana(ctx, 40 + i * 56, 36 + Math.sin(t * 2 + i) * 6, t, i % 3 === 0);
  }
  for (let x = 0; x < VIEW_W; x += TILE) {
    drawTile(ctx, '=', x / TILE, 15, THEMES.jungle, t);
    drawTile(ctx, '#', x / TILE, 16, THEMES.jungle, t);
  }
  const run = (t * 70) % (VIEW_W + 60) - 30;
  drawKong(ctx, run, 240, { facing: 1, t, state: 'run', scarf: true });
}

/**
 * HUD: vidas (ícone + número, cabe qualquer quantidade), bananas, letras K-O-N-G,
 * aviso do lenço e barra de vida do Rei Croco. Fontes ≥ 12 px de jogo para ler no celular.
 */
export function drawHud(ctx, snap) {
  ctx.textBaseline = 'middle';
  // Vidas
  ctx.fillStyle = 'rgba(12, 20, 10, 0.55)';
  roundRect(ctx, 8, 8, 66, 28, 14);
  ctx.fill();
  ctx.save();
  ctx.translate(23, 31);
  ctx.scale(0.5, 0.5);
  drawKong(ctx, 0, 0, { facing: 1, t: 0, state: 'idle', scarf: true });
  ctx.restore();
  ctx.fillStyle = '#fff6ea';
  ctx.font = '15px "Titan One", system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('×' + snap.lives, 36, 23);

  // Bananas
  ctx.fillStyle = 'rgba(12, 20, 10, 0.55)';
  roundRect(ctx, 80, 8, 70, 28, 14);
  ctx.fill();
  drawBanana(ctx, 96, 22, snap.t, false);
  ctx.fillStyle = '#f6d03a';
  ctx.font = '15px "Titan One", system-ui';
  ctx.fillText(String(snap.bananas), 108, 23);

  // Letras K O N G
  ctx.fillStyle = 'rgba(12, 20, 10, 0.55)';
  roundRect(ctx, 156, 8, 76, 28, 14);
  ctx.fill();
  const letters = ['K', 'O', 'N', 'G'];
  ctx.textAlign = 'center';
  ctx.font = '12px "Titan One", system-ui';
  for (let i = 0; i < 4; i++) {
    const on = snap.letters[letters[i]];
    const cx = 170 + i * 16;
    ctx.fillStyle = on ? '#f6d03a' : 'rgba(255,255,255,0.12)';
    ellipse(ctx, cx, 22, 7, 7);
    ctx.fillStyle = on ? '#7a4a08' : 'rgba(255,255,255,0.45)';
    ctx.fillText(letters[i], cx, 23);
  }

  if (!snap.scarf) {
    const blink = 0.65 + 0.35 * Math.sin(snap.t * 6);
    ctx.globalAlpha = blink;
    ctx.fillStyle = 'rgba(227, 27, 35, 0.92)';
    roundRect(ctx, 8, 41, 112, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#fff6ea';
    ctx.font = 'bold 11px "Nunito", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Pegue o lenço!', 64, 50);
    ctx.globalAlpha = 1;
  }

  if (snap.bossHp >= 0 && snap.bossMax > 0) {
    const w = 120;
    const x = VIEW_W / 2 - w / 2;
    const y = VIEW_H - 22;
    ctx.fillStyle = 'rgba(12, 20, 10, 0.6)';
    roundRect(ctx, x - 4, y - 4, w + 8, 16, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, x, y, w, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#4cb05a';
    roundRect(ctx, x, y, Math.max(0.01, (w * snap.bossHp) / snap.bossMax), 8, 4);
    ctx.fill();
    ctx.fillStyle = '#fff6ea';
    ctx.font = 'bold 9px "Nunito", system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('REI CROCO', VIEW_W / 2, y - 10);
  }
}
