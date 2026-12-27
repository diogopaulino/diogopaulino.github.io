/* ==========================================================================
   Ravi 1·2·3 — elenco articulado
   --------------------------------------------------------------------------
   Um único esqueleto desenha todo mundo: quadril, tronco, cabeça, braços e
   pernas de mangueira. Cada pose é uma lista de posições de mão e pé, então
   o mesmo código anda, sobe escada, dança, dirige e vira retrato em close.
   Origem do boneco: meio dos pés. Altura do Ravi: cerca de 62 px.

   Caminhada: ciclo de 16 quadros e 36 px. O quadro sai da distância andada,
   não do relógio, por isso o pé não desliza no chão.
   ========================================================================== */

import { R, INK, WHITE, hex, sprite } from './pix.js';

export const STRIDE = 36;
const PINK = hex('#ff9c8c');
const CURLY = ['#321a10', '#623820', '#9c6438'].map(hex);
const NONE = { o: null };
const CLIP = { o: null, clip: true };
const MOUTH = hex('#8a1c34');
const TONGUE = hex('#ff6f7c');

/* --------------------------------------------------------------------------
   Poses
   -------------------------------------------------------------------------- */

const step = (t) => {
  t = ((t % 1) + 1) % 1;
  if (t < 0.5) return [9 - 36 * t, 0];
  const k = (t - 0.5) * 2;
  return [-9 + 18 * (k * k * (3 - 2 * k)), -5.5 * Math.sin(k * Math.PI)];
};

const stand = () => ({
  look: 0, near: [-5, 0], far: [5, 0], toe: [-1, 1], aN: [-3.5, 14, -2], aF: [3.5, 14, 2],
  hip: [0, 0], lean: 0, hd: [0, 0], tilt: 0, mouth: 'smile', eyes: 'open', gaze: 0
});

const gait = (f, o = {}) => {
  const t = f / 8, a = step(t), b = step(t + 0.5), c = Math.cos(t * Math.PI * 2);
  return {
    ...stand(), look: 3.6, near: a, far: b, toe: [1, 1], aN: [-7 * c, 12.5, 3], aF: [7 * c, 12.5, 3],
    hip: [0, -1.6 * Math.abs(Math.sin(t * Math.PI * 2))], lean: 1.6, hd: [0.8, 0], ...o
  };
};

export const POSES = {
  idle: (f) => ({ ...stand(), look: 1.6, hip: [0, 0], hd: [0, f % 2 ? 0.9 : 0], aN: [-3.5, 14 + (f % 2) * 0.6, -2] }),
  blink: () => ({ ...stand(), look: 1.6, eyes: 'shut' }),
  front: (f) => ({ ...stand(), hd: [0, f % 2 ? 0.9 : 0] }),
  away: () => ({ ...stand(), look: 3.4, aN: [3, 9, 5], aF: [3.5, 14, 2], gaze: 1 }),
  up: () => ({ ...stand(), look: 2.4, hd: [0.4, -0.4], tilt: -0.16, gaze: 1, aN: [-3, 13, -3], aF: [4, 13, 2] }),
  walk: (f) => gait(f),
  tiptoe: (f) => gait(f, { aN: [6, 2, 4], aF: [9, 3, 4], hip: [0, -1], lean: 3, mouth: 'flat', gaze: 1 }),
  carry: (f) => gait(f, { aN: [12, 5, 5], aF: [10, 5, 4], lean: -1, hd: [-0.6, 0] }),
  hold: () => ({ ...stand(), look: 3, aN: [12, 5, 5], aF: [10, 5, 4], lean: -1 }),
  push: (f) => gait(f, { aN: [13, 4, 4], aF: [11, 4, 3], lean: 2.6 }),
  rest: (f) => ({ ...stand(), look: 3, aN: [13, 4, 4], aF: [11, 4, 3], hd: [0, f % 2 ? 0.8 : 0] }),
  grab: () => ({ ...stand(), look: 3.4, aN: [17, -6, 5], aF: [12, 4, 3], hd: [0.6, -0.5], gaze: 1 }),
  think: (f) => ({ ...stand(), look: 2.2, aN: [10, 2.4, 9], aF: [-4, 9, 4], hd: [0, f % 2 ? 0.7 : 0], tilt: 0.06, mouth: 'flat', gaze: 1 }),
  wave: (f) => ({ ...stand(), aF: [f % 2 ? 14 : 10, f % 2 ? -9 : -13, 4], mouth: 'open' }),
  offer: (f) => ({ ...stand(), aF: [12, -1 - (f % 2), 4], hd: [0, f % 2 ? 0.8 : 0] }),
  cheer: (f) => f % 2
    ? { ...stand(), aN: [-10, -15, -3], aF: [10, -15, 3], near: [-5, -5], far: [5, -5], hip: [0, -6], mouth: 'open', eyes: 'happy' }
    : { ...stand(), aN: [-12, -7, -4], aF: [12, -7, 4], near: [-6, 0], far: [6, 0], hip: [0, 1.6], mouth: 'open' },
  dance: (f) => [
    { ...stand(), hip: [-3, 0.8], lean: 3, tilt: 0.12, aN: [-11, -12, -4], aF: [9, 6, 3], far: [7, 0], mouth: 'open', eyes: 'happy' },
    { ...stand(), hip: [0, -4], near: [-4, -4], far: [4, -2], aN: [-11, -1, -4], aF: [11, -1, 4], mouth: 'open' },
    { ...stand(), hip: [3, 0.8], lean: -3, tilt: -0.12, aN: [-9, 6, -3], aF: [11, -12, 4], near: [-7, 0], mouth: 'open', eyes: 'happy' },
    { ...stand(), hip: [0, -4], near: [-4, -2], far: [4, -4], aN: [-11, -1, -4], aF: [11, -1, 4], mouth: 'open' }
  ][f % 4],
  groove: (f) => gait(f, { aN: [4 - 5 * Math.cos(f * 0.785), -9 + 5 * Math.sin(f * 1.57), 4], aF: [9, -4 - 6 * Math.sin(f * 1.57), 3],
    hip: [0, -3 * Math.abs(Math.sin(f * 0.785))], mouth: 'open', eyes: f % 4 < 2 ? 'happy' : 'open' }),
  shock: (f) => ({ ...stand(), aN: [-12, -9, -4], aF: [12, -9, 4], hip: [0, f % 2 ? -5 : 0], near: [-6, f % 2 ? -5 : 0], far: [6, f % 2 ? -5 : 0], mouth: 'wow', eyes: 'wide' }),
  shh: () => ({ ...stand(), look: 1.4, aN: [8.6, -1, 9], aF: [-3, 9, 4], mouth: 'o', gaze: 1 }),
  climb: (f) => ({ ...stand(), back: true, aN: [-2, f % 2 ? -12 : -3, -3], aF: [2, f % 2 ? -3 : -12, 3],
    near: [-4, f % 2 ? 0 : -8], far: [4, f % 2 ? -8 : 0], toe: [-0.4, 0.4], lean: f % 2 ? 0.8 : -0.8 }),
  back: () => ({ ...stand(), back: true, aN: [-1, 4, -6], aF: [1, 4, 6], toe: [-0.6, 0.6] }),
  hang: (f) => ({ ...stand(), back: true, aN: [-5, -13, -2], aF: [f % 2 ? 6 : 9, f % 2 ? -14 : -9, 2], toe: [-0.6, 0.6], hip: [0, f % 2 ? -1.5 : 0] }),
  // Suspenso no ar, pernas esticadas, esperando as rodas chegarem
  float: (f) => ({ ...stand(), look: 2.6, hip: [-5, 7], lean: -3, near: [18, -7 - (f % 2)], far: [19, -11 + (f % 2)], toe: [1, 1], kick: 1,
    aN: [-8, 9, -3], aF: [-1, 11, 2], hd: [1, 0], gaze: 1, mouth: 'smile' }),
  shrug: () => ({ ...stand(), look: 0.4, hip: [-5, 7], lean: -3, near: [18, -8], far: [19, -10], toe: [1, 1], kick: 1,
    aN: [-10, -1, -4], aF: [11, -1, 4], hd: [1, 1.4], mouth: 'open' }),
  drive: (f) => ({ ...stand(), look: 3.4, sit: 1, aN: [13, 5, 4], aF: [12, 4, 3], hd: [0.6, f % 2 ? 0.8 : 0] }),
  lookout: () => ({ ...stand(), look: 0.6, sit: 1, aN: [13, 5, 4], aF: [12, -11, 4], mouth: 'open' }),
  pedal: (f) => {
    const a = (f / 8) * Math.PI * 2, r = 5;
    return { ...stand(), look: 3.4, hip: [0, -9], near: [3 + Math.cos(a) * r, -9 + Math.sin(a) * r], far: [3 - Math.cos(a) * r, -9 - Math.sin(a) * r],
      toe: [1, 1], aN: [13, 5, 4], aF: [12, 4, 3], lean: 2 };
  },
  ride: (f) => ({ ...stand(), look: 3.4, hip: [-3, 1], near: [7, -5], far: [8, -5], toe: [1, 1], aN: [15, 4, 4], aF: [14, 3, 3], lean: 3, hd: [0.4, f % 2 ? 0.8 : 0] }),
  juggle: (f) => {
    const a = (f / 8) * Math.PI * 2, r = 5;
    return { ...stand(), look: 3, hip: [0, -10], near: [1 + Math.cos(a) * r, -10 + Math.sin(a) * r], far: [1 - Math.cos(a) * r, -10 - Math.sin(a) * r],
      toe: [1, 1], aN: [-10, 1 + 3 * Math.sin(a), -3], aF: [10, 1 - 3 * Math.sin(a), 3], lean: Math.sin(a), mouth: 'open' };
  },
  skate: (f) => ({ ...stand(), look: 3.5, near: [f < 4 ? -8 : 7, 0], far: [f < 4 ? 8 : -6, 0], toe: [1, 1], hip: [0, 1.4], lean: 4,
    aN: [f < 4 ? 8 : -9, 7, 3], aF: [f < 4 ? -8 : 9, 7, 3] }),
  sleep: (f) => ({ ...stand(), look: 2, hip: [-4, 6], lean: -5, near: [15, -3], far: [17, -4], toe: [1, 1], kick: 1,
    aN: [9, 11, 3], aF: [7, 11, 2], tilt: -0.2, hd: [-1, f % 2 ? 1 : 0], eyes: 'shut', mouth: f % 2 ? 'o' : 'flat' }),
  yawn: () => ({ ...stand(), look: 1.6, hip: [-4, 6], lean: -4, near: [15, -3], far: [17, -4], toe: [1, 1], kick: 1,
    aN: [-13, -6, -4], aF: [13, -11, 4], tilt: -0.12, eyes: 'happy', mouth: 'wow' }),
  awake: () => ({ ...stand(), look: 2.4, hip: [-4, 6], lean: -3, near: [15, -3], far: [17, -4], toe: [1, 1], kick: 1,
    aN: [9, 11, 3], aF: [7, 11, 2], eyes: 'wide', mouth: 'smile' }),
  catch: () => ({ ...stand(), look: 3.4, aN: [16, -12, 5], aF: [14, -14, 4], tilt: -0.12, gaze: 1, mouth: 'open' }),
  // Retratos
  bust: (f) => ({ ...stand(), look: 0.8, eyes: f % 2 ? 'shut' : 'open' }),
  read: (f) => ({ ...stand(), look: -1.6, aN: [-3, 8, -5], aF: [-4, 9, 5], gaze: -1, tilt: -0.05, mouth: f ? 'open' : 'smile', eyes: f ? 'happy' : 'open' }),
  munch: (f) => ({ ...stand(), look: 0.4, aN: [2, 9, -4], aF: [-2, 9, 4], mouth: f % 2 ? 'chew' : 'open', eyes: 'happy', hd: [0, f % 2 ? 1 : 0] })
};

/* --------------------------------------------------------------------------
   Esqueleto
   -------------------------------------------------------------------------- */

function limb(x0, y0, x1, y1, bend) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const mx = (x0 + x1) / 2 - ((y1 - y0) / len) * bend, my = (y0 + y1) / 2 + ((x1 - x0) / len) * bend;
  const p = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, u = 1 - t;
    p.push(u * u * x0 + 2 * u * t * mx + t * t * x1, u * u * y0 + 2 * u * t * my + t * t * y1);
  }
  return p;
}

function leg(g, S, p, hx, hy, foot, toe, bend) {
  const [fx, fy] = foot;
  const ax = p.kick ? fx - 1 : fx - toe * 0.6, ay = p.kick ? fy - 1 : fy - 4;
  const path = limb(hx, hy, ax, ay, bend);
  const thin = S.legR || 2.5;
  g.tube(path, thin).paint(S.shorts ? S.skin : S.pants);
  if (S.shorts) g.tube(path.slice(0, 8), 3.5, 3.9).paint(S.pants);
  if (S.sock) g.tube(path.slice(-6), thin + 0.3).paint(S.sock);
  g.push().tr(ax, ay + 3.4);
  if (p.kick) g.rot(-1.15).tr(0.5, 1.5);
  g.ell(toe * 2.1, -2, 5, 2.9).ell(-toe * 0.4, -2.8, 3, 3).paint(S.shoe, { s: 2 });
  g.rect(toe * 2.1 - 4.5, -0.2, 9, 1).paint(S.sole || WHITE, { o: null, clip: true });
  g.pop();
}

function arm(g, S, sx, sy, a, sleeve = true) {
  const [hx, hy, bend] = a;
  const path = limb(sx, sy, sx + hx, sy + hy, -bend);
  g.tube(path, 2.1).paint(S.long ? S.sleeve || S.shirt : S.skin);
  if (sleeve && !S.long) g.tube(path.slice(0, 6), 3, 3.4).paint(S.sleeve || S.shirt);
  g.ell(sx + hx, sy + hy, 2.9).paint(S.glove || S.skin);
}

function eyes(g, S, p) {
  const l = p.look, y = 0.6;
  const spread = 4.5 - Math.abs(l) * 0.24;
  for (const k of [-1, 1]) {
    const x = l * 0.86 + k * spread, w = 2.7 - (Math.sign(l) === k ? Math.abs(l) * 0.14 : 0);
    if (p.eyes === 'shut') {
      g.line([x - 2.2, y + 0.6, x, y + 1.8, x + 2.2, y + 0.6], INK, 0.6);
    } else if (p.eyes === 'happy') {
      g.line([x - 2.3, y + 1.5, x, y - 1, x + 2.3, y + 1.5], INK, 0.7);
    } else {
      const big = p.eyes === 'wide' ? 0.8 : 0;
      g.ell(x, y, w + big * 0.5, 3.7 + big).paint(WHITE, { o: null });
      const px = x + l * 0.22 + (p.gaze || 0) * 0.7;
      g.ell(px, y + 0.4, 1.9, 2.8).paint(INK, { o: null });
      if (S.iris) g.ell(px + 0.2, y + 2, 1.3, 1).paint(S.iris, { o: null });
      g.ell(px - 0.5, y - 1, 0.9, 1.1).paint(WHITE, { o: null });
      if (S.lash) g.line([x + k * 2, y - 2.6, x + k * 3.6, y - 3.6], INK, 0.5);
    }
  }
  if (S.brow) for (const k of [-1, 1]) {
    const x = l * 0.86 + k * spread, up = p.eyes === 'wide' ? 2 : 0;
    g.line([x - 1.8, y - 5.2 - up, x + 1.8, y - 5.4 - up], S.brow, 0.55);
  }
}

function mouth(g, S, p) {
  const x = p.look * 1.1, y = 5.8;
  switch (p.mouth) {
    case 'open':
      g.poly([x - 3.6, y - 0.8, x + 3.6, y - 0.8, x + 2.4, y + 2.4, x, y + 3.2, x - 2.4, y + 2.4]).paint(MOUTH, { o: INK });
      g.ell(x, y + 2.4, 1.6, 0.9).paint(TONGUE, { o: null, clip: true });
      break;
    case 'wow': g.ell(x, y + 1.2, 2.4, 3).paint(MOUTH); break;
    case 'o': g.ell(x, y + 0.6, 1.1, 1.3).paint(MOUTH, { o: null }); break;
    case 'flat': g.line([x - 1.8, y + 0.4, x + 1.8, y + 0.2], INK, 0.5); break;
    case 'chew': g.line([x - 2.6, y, x - 0.6, y + 1.3, x + 1, y, x + 2.6, y + 1], INK, 0.6); break;
    default: g.line([x - 3, y - 0.6, x - 1.4, y + 1, x + 1.4, y + 1, x + 3, y - 0.6], INK, 0.55);
  }
}

export function toon(g, S, pose) {
  const p = { ...stand(), ...pose };
  const l = p.look;
  const hx = p.hip[0], hy = p.hip[1] - 20;
  const nx = hx + p.lean, ny = hy - 15;
  const hipN = [hx - 3.4 + l * 0.35, hy + 1], hipF = [hx + 3.4 - l * 0.35, hy + 1];
  const shN = [nx - 6.6 + l * 0.8, ny + 2.4], shF = [nx + 6.6 - l * 0.7, ny + 2.4];
  const geo = { hx, hy, nx, ny, shN, shF, p };

  if (S.behind) S.behind(g, geo);
  const armFirst = l > 1.8 || p.back;
  if (armFirst) arm(g, S, ...shF, p.aF);
  if (p.back) arm(g, S, ...shN, p.aN);
  if (!p.sit) {
    const kn = p.kick ? -4 : l > 2 ? -2.6 : 0;
    leg(g, S, p, ...hipF, p.far, p.toe[1], kn);
    leg(g, S, p, ...hipN, p.near, p.toe[0], kn);
  }

  if (S.body) S.body(g, geo);
  else {
    g.poly([hx - 6.6, hy + 3.4, hx + 6.6, hy + 3.4, hx + 6.2, hy - 3, hx - 6.2, hy - 3]).ell(hx, hy + 1.5, 6.6, 3.6).paint(S.pants);
    g.poly([nx - 6.4, ny + 1, nx + 6.4, ny + 1, hx + 6.6, hy, hx - 6.6, hy]).ell(nx, ny + 3, 7.6, 4).ell(hx, hy - 0.6, 6.7, 2.4).paint(S.shirt, { s: 3 });
    if (S.chest && !p.back) S.chest(g, geo);
  }

  g.push().tr(nx + p.hd[0], ny - 9.4 + p.hd[1]).rot(p.tilt);
  if (S.head) S.head(g, p);
  else {
    if (S.hairBack) S.hairBack(g, p);
    if (!p.back) {
      if (l < 3) g.ell(11 - Math.abs(l) * 0.6, 1.4, 2.4, 2.8).paint(S.skin);
      g.ell(-11 + l * 0.9, 1.4, 2.4, 2.8).paint(S.skin);
    }
    g.ell(0, 0, 11, 10.4).ell(l * 0.6, 4, 9.4, 6.8).paint(S.skin, { s: 3 });
    if (!p.back) {
      g.ell(l * 0.9 - 7.2, 4.8, 1.8, 1.2).ell(l * 0.9 + 7.2, 4.8, 1.8, 1.2).paint(PINK, { o: null, clip: true });
      eyes(g, S, p);
      g.ell(l * 1.5, 3.2, 1.2, 0.9).paint(S.skin[0], { o: null });
      mouth(g, S, p);
    }
    if (S.hair) S.hair(g, p);
  }
  if (p.hat) partyHat(g, p.hat, S.hatY || 0);
  g.pop();

  if (!armFirst) arm(g, S, ...shF, p.aF);
  if (!p.back) arm(g, S, ...shN, p.aN);
  if (S.over) S.over(g, geo);
}

function partyHat(g, c, y) {
  g.push().tr(1, y);
  g.poly([-6.5, -8.6, 7, -8.6, 1.6, -23]).paint(c, { s: 3 });
  g.poly([-4.6, -12, 5.6, -13, 4.7, -15, -3.4, -14.4]).poly([-1.6, -17.6, 3.6, -18.4, 3, -20, -0.6, -19.8]).paint(R.yellow[1], { o: null, clip: true });
  g.ell(1.6, -23.4, 2.3).paint(R.white);
  g.pop();
}

/* --------------------------------------------------------------------------
   Ravi
   -------------------------------------------------------------------------- */

const CURLS = [[-10, 2, 3.2], [-11.2, -3, 3.8], [-9, -8.2, 4.4], [-4.2, -11.6, 4.6], [1.6, -12.4, 4.8], [7.2, -10, 4.5], [10.8, -4.8, 4], [10.8, 1, 3]];
const FRINGE = [[-8.2, -6.6, 3.1], [-3.6, -8.4, 3.4], [1.4, -7.8, 3.4], [6.4, -7.4, 3.1]];
const NAPE = [[-6, 1, 4], [0, 0, 4.4], [6, 1, 4], [-3.4, 5.6, 3.6], [3.4, 5.6, 3.6]];

/** Cachos: massa de cabelo e, em cada um, a voltinha de luz e a de sombra. */
function curls(g, list, dx, c) {
  for (const [x, y, r] of list) g.ell(x + dx, y, r);
  g.paint(c, { s: 2 });
  for (const [x, y, r] of list) {
    const q = x + dx;
    g.line([q - r * 0.55, y + r * 0.1, q - r * 0.3, y - r * 0.5, q + r * 0.35, y - r * 0.45], c[2], 0.5);
    g.line([q + r * 0.6, y + r * 0.1, q + r * 0.25, y + r * 0.55], c[0], 0.5);
  }
}

const nape = (g) => {
  g.ell(0, -1, 11, 10).paint(CURLY[1], NONE);
  curls(g, [...CURLS, ...FRINGE, ...NAPE], 0, CURLY);
};

/** O Ravi: cachos castanhos, olhos escuros, camiseta branca com listras retrô e short azul-marinho. */
export const RAVI = {
  id: 'ravi', skin: ['#dc9468', '#ffcca0', '#ffe8cc'].map(hex), shirt: R.white, pants: R.navy, shorts: true, shoe: R.red, sock: R.white, brow: CURLY[0], iris: hex('#7a4424'),
  hairBack: (g, p) => curls(g, CURLS, -p.look * 0.5, CURLY),
  hair: (g, p) => {
    if (p.back) nape(g);
    else {
      curls(g, FRINGE, p.look * 0.7, CURLY);
      g.line([p.look * 0.7 - 1, -5, p.look * 0.7 + 0.4, -3.6], CURLY[0], 0.6);
    }
    if (p.helmet) {
      g.poly([-12.4, -1.6, 12.6, -1.6, 12, -7, 8, -12.6, 0, -15, -8, -12.6, -12, -7]).paint(R.red, { s: 3 });
      g.poly([-2, -15, 3, -15, 4, -1.6, -2.6, -1.6]).paint(R.white[1], CLIP);
    }
  },
  chest: (g, { nx, ny, p }) => {
    const x = nx + p.look * 0.5;
    ['#1d2340', '#1d2340', '#e8323c', '#ff8a24', '#5cc8f2', '#2a5cd8'].forEach((c, i) => g.rect(x - 4.5 - (i > 1 ? 0.6 : 0), ny + 5 + i, 9 + (i > 1 ? 1.2 : 0), 1).paint(hex(c), CLIP));
    // Vãos claros: a faixa escura vira 1·2·3
    for (const [a, b] of [[-3, 5], [-3, 6], [0, 5], [0, 6]]) g.dot(x + a, ny + b, R.white[1]);
  }
};

/* --------------------------------------------------------------------------
   Fantasias do cabide: o Ravi por baixo é sempre o mesmo, com os cachos e o
   rosto à mostra. Os emblemas são versões do jogo (o do Superman leva um R).
   -------------------------------------------------------------------------- */

const cape = (c, len = 15) => ({
  behind: (g, { nx, ny, hx, hy, p }) => {
    if (!p.back) g.blob([nx - 6, ny + 1, nx + 6, ny + 1, hx + 11, hy + len - 2, hx, hy + len, hx - 11, hy + len - 2]).paint(c, { s: 3 });
  },
  over: (g, { nx, ny, hx, hy, p }) => {
    if (p.back) g.blob([nx - 7, ny + 1, nx + 7, ny + 1, hx + 9, hy + len - 3, hx, hy + len, hx - 9, hy + len - 3]).paint(c, { s: 3 });
  }
});
const belt = (g, { hx, hy }, c, buckle) => {
  g.rect(hx - 6.8, hy - 2.4, 13.6, 2.6).paint(c, { s: 0, clip: true, o: null });
  if (buckle) g.rrect(hx - 2, hy - 3, 4, 3.8, 1).paint(buckle, { s: 0 });
};
const HULK = ['#2f7d32', '#5cc04a', '#a5ea7c'].map(hex);

const hood = (c, trace) => (g, p) => {
  if (p.back) { nape(g); return; }
  const x = p.look * 0.7;
  g.poly([-12.4, 7, -12.6, -3, -9.6, -9.6, 0, -12.6, 9.6, -9.6, 12.6, -3, 12.4, 7, 7, 11, -7, 11]).cut().ell(x, 1.6, 9.6, 8.4).paint(c, { s: 3 });
  if (trace) trace(g);
  curls(g, [[x - 4, -8.2, 2.8], [x + 0.6, -8.8, 3], [x + 5, -8, 2.6]], 0, CURLY);
};

export const SUITS = [
  RAVI,
  {
    ...RAVI, skin: HULK, shirt: HULK, pants: R.purple, sock: null, shoe: HULK, sole: HULK[0], legR: 3, brow: hex('#16301c'), iris: hex('#2f7d32'),
    chest: (g, { nx, ny, hx, hy, p }) => {
      const x = nx + p.look * 0.5;
      g.line([x - 5, ny + 6.4, x - 1, ny + 7, x, ny + 6, x + 1, ny + 7, x + 5, ny + 6.4], HULK[0], 0.6).line([x, ny + 8, x, ny + 13], HULK[0], 0.4);
      g.poly([hx - 7, hy - 2.6, hx + 7, hy - 2.6, hx + 7, hy + 0.6, hx + 4, hy - 0.8, hx + 1, hy + 0.8, hx - 3, hy - 0.8, hx - 7, hy + 0.6]).paint(R.purple[0], CLIP);
    }
  },
  {
    ...RAVI, shirt: R.red, long: true, sleeve: R.gold, glove: R.red, pants: R.red, shorts: false, sock: R.gold, shoe: R.red, sole: R.gold[0],
    chest: (g, { nx, ny, hx, hy, p }) => {
      const x = nx + p.look * 0.5;
      g.poly([x - 6, ny + 9.4, x + 6, ny + 9.4, hx + 4.6, hy - 1, hx - 4.6, hy - 1]).paint(R.gold[1], CLIP);
      g.line([x - 6.4, ny + 3, x - 3, ny + 9], R.red[0], 0.4).line([x + 6.4, ny + 3, x + 3, ny + 9], R.red[0], 0.4);
      g.ell(x, ny + 6.4, 3).paint(R.cyan, { s: 0 }).ell(x, ny + 6.4, 1.5).paint(WHITE, NONE);
    },
    hair: (g, p) => {
      RAVI.hair(g, p);
      if (p.back) return;
      g.poly([-11.8, -4.6, 11.8, -4.6, 11.4, -1.9, 3.4, -1.9, 0, -0.5, -3.4, -1.9, -11.4, -1.9]).paint(R.gold, { s: 1 });
      for (const k of [-1, 1]) g.ell(k * 11.6, 1.6, 2.8, 5).paint(R.red, { s: 1 }).ell(k * 11.6, 1.6, 1).paint(R.gold[2], NONE);
    }
  },
  {
    ...RAVI, shirt: R.blue, long: true, glove: null, pants: R.blue, shorts: false, sock: R.red, shoe: R.red, sole: R.red[0], ...cape(R.red),
    chest: (g, geo) => {
      const { nx, ny, hx, hy, p } = geo, x = nx + p.look * 0.5;
      g.poly([x - 5, ny + 3, x + 5, ny + 3, x + 5.6, ny + 6, x, ny + 12, x - 5.6, ny + 6]).paint(R.yellow, { s: 0 });
      for (const [a, b] of [[-2, 4], [-1, 4], [0, 4], [1, 5], [-2, 5], [-2, 6], [-1, 6], [0, 6], [-2, 7], [0, 7], [-2, 8], [1, 8]]) g.dot(x + a, ny + b, R.red[1]);
      g.rect(hx - 7, hy - 0.6, 14, 6).paint(R.red[1], CLIP);
      belt(g, geo, R.yellow[1]);
    }
  },
  {
    ...RAVI, shirt: R.red, long: true, sleeve: R.red, glove: R.red, pants: R.blue, shorts: false, sock: R.red, shoe: R.red, sole: R.red[0],
    chest: (g, { nx, ny, hx, hy, p }) => {
      const x = nx + p.look * 0.5;
      for (const k of [-1, 1]) g.poly([nx + k * 8, ny + 6, nx + k * 4.6, ny + 9, hx + k * 4, hy, hx + k * 8, hy]).paint(R.blue[1], CLIP);
      for (const y of [4, 8, 12]) g.line([x - 6, ny + y - 1, x, ny + y + 0.6, x + 6, ny + y - 1], R.red[0], 0.35);
      g.ell(x, ny + 7, 1.6, 2.2).paint(INK, NONE);
      for (const k of [-1, 1]) for (const [a, b] of [[-3, 3.4], [-0.6, 4.4], [2, 4.2], [4.4, 3]]) g.line([x, ny + 7, x + k * 2.6, ny + 7 + a * 0.5, x + k * b, ny + 7 + a], INK, 0.35);
    },
    hair: hood(R.red, (g) => {
      for (const k of [-1, 1]) g.line([k * 12, -2, k * 9.4, 0], R.red[0], 0.4).line([k * 11.6, 5, k * 9, 4.6], R.red[0], 0.4).line([k * 7.6, 10.4, k * 6, 8.6], R.red[0], 0.4);
    })
  },
  {
    ...RAVI, shirt: R.steel, long: true, glove: R.black, pants: R.steel, shorts: false, sock: R.black, shoe: R.black, sole: R.black[2], ...cape(R.black, 16),
    chest: (g, geo) => {
      const { nx, ny, p } = geo, x = nx + p.look * 0.5;
      g.ell(x, ny + 6.6, 5.4, 3.2).paint(R.yellow, { s: 0 });
      g.poly([x - 4.6, ny + 5.4, x - 1.4, ny + 6, x - 0.8, ny + 4.6, x + 0.8, ny + 4.6, x + 1.4, ny + 6, x + 4.6, ny + 5.4, x + 2.6, ny + 8.6, x, ny + 9.4, x - 2.6, ny + 8.6]).paint(INK, CLIP);
      belt(g, geo, R.yellow[1], R.gold);
    },
    hair: (g, p) => {
      for (const k of [-1, 1]) g.poly([k * 11.4, -5, k * 10.4, -18, k * 4.6, -10]).paint(R.black, { s: 1 });
      hood(R.black)(g, p);
    }
  }
];

/** Veste o Ravi para todas as cenas. */
let suit = 0;
export const wear = (i) => { ALL.ravi = SUITS[suit = i]; };
export const worn = () => suit;

/** A fantasia no cabide. Origem: o gancho. */
export const outfit = (i) => sprite(`outfit${i}`, 48, 64, 24, 8, (g) => {
  const S = SUITS[i], p = stand(), geo = { hx: 0, hy: 27, nx: 0, ny: 8, p };
  g.line([0, 6, 0, 2, 2, 0, 0, -2, -1.6, -1], R.grey[0], 0.7).line([-8, 11, 0, 6, 8, 11], R.wood[0], 0.9);
  if (S.behind) g.blob([-6, 9, 6, 9, 13, 44, 0, 47, -13, 44]).paint(i === 5 ? R.black : R.red, { s: 3 });
  const sl = S.sleeve || S.shirt;
  for (const k of [-1, 1]) {
    if (S.long) g.tube([k * 6, 11, k * 12, 19, k * 14, 29], 3.2, 2.6).paint(sl).ell(k * 14, 30, 2.8).paint(S.glove || S.shirt);
    else if (i === 1) g.tube([k * 6, 12, k * 12, 20, k * 13, 28], 4, 3).paint(sl);
    else g.tube([k * 6, 11, k * 12, 17], 3.6, 3.8).paint(sl);
    g.poly([k * 0.4, 26, k * 7.4, 26, k * 8.6, S.shorts ? 38 : 48, k * 1.4, S.shorts ? 38 : 48]).paint(S.pants, { s: 2 });
    if (!S.shorts) g.rect(k > 0 ? 1.4 : -8.6, 44, 7.2, 4.6).paint(S.sock, { s: 1 });
  }
  g.poly([-6.4, 9, 6.4, 9, 7.6, 27, -7.6, 27]).ell(0, 11, 7.8, 3.6).paint(S.shirt, { s: 3 });
  S.chest(g, geo);
  return g.ell(0, 8.4, 3, 1.4).paint(S.shirt[0], NONE);
});

export function star(g, x, y, r, c, o = null, n = 5) {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n, k = i % 2 ? r * 0.45 : r;
    p.push(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  return g.poly(p).paint(Array.isArray(c) ? c[1] : c, { o });
}

/* --------------------------------------------------------------------------
   Os nove convidados
   -------------------------------------------------------------------------- */

const robe = (c, trim, len = 5) => (g, { hx, hy, nx, ny }) => {
  const b = hy + 20 - len;
  g.poly([nx - 5.6, ny + 1, nx + 5.6, ny + 1, hx + 7, hy - 1, hx + 11, b, hx - 11, b, hx - 7, hy - 1]).ell(nx, ny + 3, 7, 4).ell(hx, b, 11, 2).paint(c, { s: 3 });
  if (trim) {
    g.poly([hx - 11, b - 1.4, hx + 11, b - 1.4, hx + 11, b + 1, hx - 11, b + 1]).ell(hx, b + 0.6, 11, 1.6).paint(trim, { o: null, clip: true });
    g.rect(hx - 6.6, hy - 3.4, 13.2, 2.2).paint(trim, { o: null, clip: true });
  }
};

const cap = (g, c, y = -3.4, f) => g.poly([-11.6, y, 11.6, y, 11, -7, 7, -11, 0, -12.4, -7, -11, -11, -7]).paint(c, { s: 3, f });

export const GUESTS = [
  {
    id: 'leo', name: 'Leo', kind: 'o cavaleiro', skin: R.tan, shirt: R.steel, long: true, pants: R.navy, shoe: R.grey, glove: R.grey, brow: R.brown[0],
    behind: (g, { nx, ny, hx, hy }) => g.blob([nx - 6, ny + 1, nx + 6, ny + 1, hx + 10, hy + 13, hx, hy + 15, hx - 10, hy + 13]).paint(R.red, { s: 3 }),
    chest: (g, { nx, ny }) => {
      g.poly([nx - 4.6, ny + 3, nx + 4.6, ny + 3, nx + 4, ny + 9, nx, ny + 12.6, nx - 4, ny + 9]).paint(R.blue, { s: 2 });
      star(g, nx, ny + 7, 3, R.yellow);
    },
    hair: (g, p) => {
      g.blob([1, -11, -3, -17, -11, -19, -15, -14, -13, -9, -7, -11]).paint(R.red, { s: 3 });
      g.poly([-12.4, 5, -12.4, -4, -9, -11, 0, -13.6, 9, -11, 12.4, -4, 12.4, 5, 9.4, 5, 9.4, -4.4, -9.4, -4.4, -9.4, 5]).paint(R.grey, { s: 3 });
      g.rect(-12, -5.6, 24, 1.8).paint(R.gold[1], { o: null, clip: true });
      if (p.back) g.ell(0, 0, 11.4, 10.4).paint(R.grey);
    }
  },
  {
    id: 'mia', name: 'Mia', kind: 'a ninja', skin: R.skin, shirt: R.navy, long: true, pants: R.navy, shoe: R.black, glove: R.skin, brow: R.black[0], lash: true, sole: R.black[2],
    behind: (g, { nx, ny }) => g.tube([nx - 9, ny - 13, nx - 16, ny - 10, nx - 20, ny - 13], 1.7, 1).tube([nx - 9, ny - 13, nx - 15, ny - 6, nx - 19, ny - 5], 1.7, 1).paint(R.red),
    chest: (g, { nx, ny, hx, hy }) => {
      g.poly([nx - 5, ny + 1, nx + 2, ny + 1, nx + 5, hy - 2, nx + 2, hy - 2]).paint(R.navy[2], { o: null, clip: true });
      g.rect(hx - 6.6, hy - 2.6, 13.2, 3).paint(R.red, { s: 1 });
    },
    hair: (g) => {
      g.poly([-12, 8, -12.2, -4, -8, -11, 0, -13, 8, -11, 12.2, -4, 12, 8, 7, 10.6, -7, 10.6]).cut().rrect(-9.4, -5, 18.8, 9.4, 3).paint(R.navy, { s: 3 });
      g.poly([-12, -7.6, 12, -7.6, 12, -4.2, -12, -4.2]).paint(R.red, { s: 1 });
    }
  },
  {
    id: 'luna', name: 'Luna', kind: 'a maga', skin: R.skin, shirt: R.purple, long: true, pants: R.purple, shoe: R.navy, brow: R.navy[1], lash: true, hatY: -3,
    body: robe(R.purple, R.yellow[1]),
    hairBack: (g) => g.blob([-11, -6, 0, -12, 11, -6, 13, 6, 11, 15, 5, 11, -5, 11, -11, 15, -13, 6]).paint(R.cyan, { s: 3 }),
    hair: (g, p) => {
      g.blob([-10.6, -2, -7, -8, 7, -8, 10.6, -2, 5, -5.4, 0, -4.4, -5, -5.4]).paint(R.cyan, { s: 1 });
      if (p.hat) return;
      g.blob([-8, -8, -4, -17, 3, -25, 11, -27, 7, -20, 8.6, -8]).paint(R.purple, { s: 3 });
      g.ell(0, -7.6, 15.4, 3).paint(R.purple, { s: 2 });
      g.rect(-8, -11.4, 17, 2.6).paint(R.yellow[1], { o: null, clip: true });
      star(g, 1.6, -15.6, 3, R.yellow);
    }
  },
  {
    id: 'draco', name: 'Draco', kind: 'o dragão', skin: R.leaf, shirt: R.leaf, long: true, pants: R.leaf, shoe: R.leaf, sole: R.yellow[1], glove: R.leaf, legR: 3.4,
    behind: (g, { nx, ny, hx, hy }) => {
      g.tube([hx - 3, hy, hx - 13, hy + 9, hx - 20, hy + 7, hx - 23, hy], 4, 1).paint(R.leaf);
      g.poly([hx - 26, hy + 1, hx - 23.4, hy - 6, hx - 19.6, hy]).paint(R.orange, { s: 1 });
      for (const k of [-1, 1]) g.poly([nx + k * 3, ny + 5, nx + k * 17, ny - 6, nx + k * 19, ny + 3, nx + k * 14, ny + 4, nx + k * 13, ny + 10, nx + k * 8, ny + 8]).paint(R.orange);
    },
    body: (g, { hx, hy, nx, ny, p }) => {
      g.ell(nx, ny + 5, 7, 6).ell(hx, hy - 1, 9.4, 8).paint(R.leaf, { s: 3 });
      if (p.back) return;
      const x = hx + p.look * 0.7;
      g.ell(x, hy, 6, 7).ell(x, hy - 7, 4.4, 4).paint(R.yellow, { o: null, s: 2 });
      for (const y of [-7, -3, 1, 5]) g.line([x - 4.4, hy + y, x + 4.4, hy + y], R.yellow[0], 0.4);
    },
    head: (g, p) => {
      const l = p.look;
      for (const k of [-1, 1]) g.poly([k * 5 - 2, -7, k * 8, -15, k * 5 + 3, -7]).paint(R.yellow, { s: 1 });
      g.poly([-3, -9, 0, -14.6, 3, -9]).paint(R.orange, { s: 1 });
      g.ell(0, -1, 11.6, 10).ell(l * 1.4, 5.4, 9.4, 5.6).paint(R.leaf, { s: 3 });
      if (p.back) return;
      g.ell(l * 1.6, 6.2, 7.6, 3.8).paint(R.green[2], { o: null });
      g.ell(l * 1.6 - 2.6, 3.6, 0.9).ell(l * 1.6 + 2.6, 3.6, 0.9).paint(R.leaf[0], { o: null });
      eyes(g, {}, { ...p, look: l });
      g.push().tr(l * 0.2, 1.2);
      mouth(g, {}, p);
      g.pop();
    }
  },
  {
    id: 'bela', name: 'Bela', kind: 'a princesa', skin: R.brown, shirt: R.pink, pants: R.pink, shoe: R.pink, brow: R.black[0], lash: true, hatY: -4,
    body: robe(R.pink, R.white[1], 4),
    hairBack: (g) => g.ell(-11, -8, 7).ell(11, -8, 7).ell(0, -4, 12, 10).paint(R.black, { s: 3 }),
    hair: (g, p) => {
      g.blob([-11, 0, -8, -9, 0, -11.6, 8, -9, 11, 0, 7, -5, 0, -6.6, -7, -5]).paint(R.black, { s: 1 });
      if (!p.hat) {
        g.poly([-7, -9, -8, -17, -3.6, -13, 0, -19, 3.6, -13, 8, -17, 7, -9]).paint(R.gold, { s: 2 });
        g.ell(0, -12, 1.4).paint(R.red[1], { o: null });
      }
      g.ell(-10.6, 5.6, 1.4).ell(11 - p.look * 0.6, 5.6, 1.4).paint(R.gold[2], { o: null });
    }
  },
  {
    id: 'max', name: 'Max', kind: 'o robô', skin: R.grey, shirt: R.grey, long: true, sleeve: R.steel, pants: R.steel, shoe: R.orange, sole: R.orange[0], glove: R.orange, hatY: -2,
    body: (g, { hx, hy, nx, ny, p }) => {
      g.poly([nx - 9, ny, nx + 9, ny, hx + 8, hy + 3, hx - 8, hy + 3]).paint(R.grey, { s: 3 });
      if (p.back) return;
      g.rrect(nx - 6, ny + 3.4, 12, 8, 2).paint(R.navy, { s: 0 });
      g.ell(nx - 3.4, ny + 6, 1.1).paint(R.red[1], { o: null }).ell(nx, ny + 6, 1.1).paint(R.yellow[1], { o: null }).ell(nx + 3.4, ny + 6, 1.1).paint(R.green[1], { o: null });
      g.rect(nx - 4.4, ny + 8.6, 9, 1).paint(R.cyan[1], { o: null });
    },
    head: (g, p) => {
      const l = p.look;
      g.line([0, -9, 0, -15], INK, 1).ell(0, -16, 2.3).paint(R.red);
      g.ell(-12, 0, 2.6, 3.4).ell(12, 0, 2.6, 3.4).paint(R.orange);
      g.rrect(-11.6, -10, 23.2, 20.4, 5).paint(R.grey, { s: 3 });
      if (p.back) return;
      g.rrect(l * 0.8 - 8.6, -6.6, 17.2, 13.4, 3).paint(R.navy, { s: 0 });
      const c = R.cyan[1];
      for (const k of [-1, 1]) {
        const x = l + k * 3.8;
        if (p.eyes === 'shut' || p.eyes === 'happy') g.line([x - 1.6, -1, x, p.eyes === 'shut' ? 0 : -2.4, x + 1.6, -1], c, 0.6);
        else g.ell(x, -1.6, 1.7, p.eyes === 'wide' ? 3 : 2.4).paint(c, { o: null });
      }
      if (p.mouth === 'open' || p.mouth === 'wow') g.ell(l, 3.8, 2.6, 1.6).paint(c, { o: null });
      else g.line([l - 2.6, 3, l, 4.2, l + 2.6, 3], c, 0.5);
    }
  },
  {
    id: 'lili', name: 'Lili', kind: 'a fada', skin: R.tan, shirt: R.green, pants: R.tan, shoe: R.leaf, brow: R.pink[0], lash: true, hatY: -4,
    behind: (g, { nx, ny }) => {
      for (const k of [-1, 1]) g.blob([nx + k * 2, ny + 5, nx + k * 13, ny - 7, nx + k * 20, ny - 3, nx + k * 16, ny + 5, nx + k * 19, ny + 12, nx + k * 12, ny + 15]).paint(R.cyan, { s: 2 });
    },
    body: (g, { hx, hy, nx, ny }) => {
      g.poly([nx - 5, ny + 1, nx + 5, ny + 1, hx + 6, hy - 2, hx + 11, hy + 6, hx + 7, hy + 10, hx + 4, hy + 7, hx, hy + 11, hx - 4, hy + 7, hx - 7, hy + 10, hx - 11, hy + 6, hx - 6, hy - 2]).ell(nx, ny + 3, 6.4, 3.6).paint(R.green, { s: 3 });
      g.rect(hx - 6, hy - 3.6, 12, 2).paint(R.yellow[1], { o: null, clip: true });
    },
    hairBack: (g) => g.ell(0, -2, 12.6, 11.4).ell(-8, 8, 4.4).ell(8, 8, 4.4).paint(R.pink, { s: 3 }),
    hair: (g, p) => {
      g.blob([-11, 1, -9, -8, 0, -11.4, 9, -8, 11, 1, 6, -5, -2, -3.6, -7, -4]).paint(R.pink, { s: 1 });
      if (p.hat) return;
      g.ell(1, -13.4, 5.4, 4.6).paint(R.pink, { s: 2 });
      g.ell(-7, -9, 2).ell(-10, -7, 2).ell(-7, -5, 2).paint(R.white, { s: 0 }).ell(-8, -7, 1.2).paint(R.yellow[1], { o: null });
    }
  },
  {
    id: 'ken', name: 'Ken', kind: 'o samurai', skin: R.skin, shirt: R.red, long: true, pants: R.black, shoe: R.wood, sole: R.wood[0], brow: R.black[0], hatY: -3,
    behind: (g, { nx, ny }) => g.tube([nx + 9, ny - 5, nx - 12, ny + 15], 1.6).paint(R.navy).tube([nx + 9, ny - 5, nx + 13, ny - 9], 1.6).paint(R.gold),
    chest: (g, { nx, ny, hx, hy }) => {
      g.poly([nx - 4, ny + 0.6, nx + 4, ny + 0.6, nx + 1, ny + 8, nx - 0.6, ny + 8]).paint(R.white[1], { o: null, clip: true });
      g.line([nx - 4, ny + 1, nx + 2, ny + 10], R.red[0], 0.5);
      g.rect(hx - 6.8, hy - 3, 13.6, 4).paint(R.gold, { s: 1 });
    },
    hair: (g, p) => {
      if (p.back) g.ell(0, 0, 11.6, 10.6).paint(R.black);
      if (!p.hat) g.ell(-2, -15, 3.6, 4.6).paint(R.black).rect(-5, -12.6, 6, 2).paint(R.red, { s: 0 });
      cap(g, R.black, -4.4);
      g.poly([-11.6, -6.4, 11.6, -6.4, 11.6, -3.6, -11.6, -3.6]).paint(R.white, { s: 1 });
      g.ell(p.look * 0.8, -5, 1.6).paint(R.red[1], { o: null });
    }
  },
  {
    id: 'tom', name: 'Tom', kind: 'o arqueiro', skin: R.skin, shirt: R.leaf, sleeve: R.cream, long: true, pants: R.wood, shoe: R.dark, sole: R.dark[0], brow: R.orange[0], hatY: -3,
    behind: (g, { nx, ny }) => {
      for (const k of [0, 3, 6]) g.line([nx + 5 + k, ny + 2, nx + 7 + k, ny - 9 + k], R.wood[2], 0.7).ell(nx + 7 + k, ny - 9 + k, 1.6, 2.4).paint(R.red, { s: 0 });
      g.tube([nx + 7, ny + 1, nx + 2, ny + 13], 3.6).paint(R.wood);
    },
    chest: (g, { nx, ny, hx, hy }) => {
      g.line([nx - 6, ny + 2, hx + 6, hy - 2], R.dark[1], 0.9);
      g.rect(hx - 6.8, hy - 2.6, 13.6, 2.8).paint(R.dark, { s: 1 });
    },
    hairBack: (g) => g.ell(0, -1, 12.4, 10.6).paint(R.orange, { s: 2 }),
    hair: (g, p) => {
      g.blob([-11, 2, -9.6, -6, 0, -9, 9.6, -6, 11, 2, 6.4, -3.6, 1, -5, -5, -2.6]).paint(R.orange, { s: 1 });
      if (p.hat) return;
      g.blob([6, -13, 12, -24, 14, -20, 9, -10]).paint(R.red, { s: 2 });
      g.poly([-13.6, -4.6, -9, -14, 1, -18, 9, -12, 17, -4.4, 8, -7, -6, -7]).paint(R.leaf, { s: 3 });
    }
  }
];

const HATS = [R.red, R.cyan, R.yellow, R.pink, R.blue, R.purple, R.orange, R.green, R.teal];
export const hatOf = (i) => HATS[i % HATS.length];
const ALL = { ravi: RAVI };
GUESTS.forEach((s) => { ALL[s.id] = s; });

/** Sprite de uma pose. `o`: flip, k (escala), hat, helmet. */
export function person(id, pose, f = 0, o = {}) {
  const k = o.k || 1;
  return sprite(`${id === 'ravi' ? `ravi${suit}` : id}|${pose}|${f}|${o.flip ? 1 : 0}|${k}|${o.hat ? HATS.indexOf(o.hat) : ''}|${o.helmet ? 1 : 0}`,
    Math.ceil(76 * k), Math.ceil(92 * k), Math.round(38 * k), Math.round(84 * k), (g) => {
      g.sc(o.flip ? -k : k, k);
      toon(g, ALL[id], { ...POSES[pose](f), hat: o.hat, helmet: o.helmet });
    });
}

/** Só a cabeça, para o balão de convidados. */
export function headOf(id, o = {}) {
  const k = o.k || 0.86;
  return sprite(`${id === 'ravi' ? `ravi${suit}` : id}|head|${o.hat ? HATS.indexOf(o.hat) : ''}|${o.eyes || ''}|${k}`, 44, 48, 22, 30, (g) => {
    g.sc(k);
    const S = ALL[id];
    // Desenha o boneco inteiro deslocado e apaga tudo abaixo do queixo.
    g.push().tr(0, 44.4);
    toon(g, { ...S, behind: null, body: () => {}, chest: null }, { ...stand(), look: 0.8, sit: 1, aN: [0, 0, 0], aF: [0, 0, 0], hat: o.hat, eyes: o.eyes || 'open' });
    g.pop();
    const cut = Math.round(30 + 10.8 * k);
    g.tex(0, cut, 44, 48 - cut, () => 0);
    for (let y = cut; y < 48; y++) g.d.fill(0, y * 44, (y + 1) * 44);
  });
}

/* --------------------------------------------------------------------------
   Gente da cidade: o elefante dos balões, a tucana do caixa e a capivara
   carteira
   -------------------------------------------------------------------------- */

/** Seu Tromba. blow 0..3: quanto encheu o balão na ponta da tromba. */
export const elephant = (blow = 0, f = 0) => sprite(`eleph|${blow}|${f}`, 120, 124, 60, 118, (g) => {
  const puff = blow ? 1.6 : 0;
  for (const [x, t] of [[-13, -1], [13, 1]]) {
    g.tube([x, -28, x + t, -6], 8.6, 8).paint(R.blue, { s: 3 });
    g.ell(x + t * 3, -4, 11, 5).paint(R.dark, { s: 2 });
  }
  g.ell(0, -44, 25, 25).paint(R.cream, { s: 4 });
  g.poly([-24, -46, 24, -46, 24, -28, 17, -19, -17, -19, -24, -28]).ell(0, -30, 24.6, 13).paint(R.blue, { s: 4 });
  g.poly([-16, -66, -10, -67, -9, -44, -17, -44]).poly([16, -66, 10, -67, 9, -44, 17, -44]).paint(R.blue, { s: 1 });
  g.ell(-13, -44, 2).ell(13, -44, 2).paint(R.gold[2], { o: null });
  g.tube([23, -56, 31, -44, 33, -33], 6.6, 5).paint(R.grey, { s: 3 });
  g.tube([23, -57, 28, -51], 8, 7.6).paint(R.cream, { s: 3 });
  for (const k of [-1, 1]) {
    g.blob([k * 13, -92, k * 29, -98 + f, k * 36, -84, k * 31, -69, k * 18, -67]).paint(R.grey, { s: 3 });
    g.blob([k * 18, -89, k * 28, -92 + f, k * 31, -83, k * 27, -74, k * 19, -72]).paint(R.pink, { o: null, s: 1 });
  }
  g.ell(0, -82, 19 + puff, 17).paint(R.grey, { s: 4 });
  g.poly([-17, -92, 17, -92, 14, -103, 0, -107, -14, -103]).ell(0, -93, 21, 3.4).paint(R.red, { s: 3 });
  for (const x of [-9, 9]) {
    g.ell(x, -86, 3.4, 4.4).paint(WHITE);
    g.ell(x - 1, -85, 1.8, 2.4).paint(INK, { o: null }).ell(x - 1.4, -86.4, 0.7).paint(WHITE, { o: null });
  }
  g.ell(-14, -77, 3 + puff, 2.4).ell(14, -77, 3 + puff, 2.4).paint(R.pink[1], { o: null, clip: true });
  const trunk = blow ? [0, -78, -9, -67, -22, -66, -33, -71] : [0, -78, -6, -66, -10, -56, -18, -53];
  g.tube(trunk, 7, 4).paint(R.grey, { s: 3 });
  for (let i = 2; i < 6; i += 2) g.line([trunk[i] - 2, trunk[i + 1] + 3, trunk[i] + 3, trunk[i + 1] - 3], R.grey[0], 0.4);
  g.tube([-23, -56, -31, -44, -25, -34], 6.6, 5).paint(R.grey, { s: 3 });
  g.tube([-23, -57, -28, -51], 8, 7.6).paint(R.cream, { s: 3 });
  if (blow) {
    const r = [0, 4, 9, 13][blow];
    g.poly([-34, -73, -39, -70, -37, -77]).ell(-35 - r * 0.7, -74 - r * 0.8, r, r * 1.12).paint(R.red, { s: 3 });
    g.ell(-35 - r * 1.05, -74 - r * 1.2, r * 0.24, r * 0.3).paint(WHITE, { o: null });
  }
});

/** Dona Tuca. pose: idle, scan (asa no leitor), bye. */
export const toucan = (pose = 'idle', f = 0) => sprite(`tuca|${pose}|${f}`, 100, 92, 46, 88, (g) => {
  g.ell(0, -20, 22, 26).paint(R.black, { s: 4 });
  g.poly([-19, -30, 19, -30, 17, 2, -17, 2]).paint(R.red, { s: 3 });
  g.rrect(-11, -22, 22, 13, 2).paint(R.white, { s: 2 });
  g.poly([-5, -16, 0, -19, 5, -16, 0, -13]).paint(R.orange[1], { o: null });
  g.ell(0, -44, 15, 13).ell(1, -57, 15.4, 14.6).paint(R.black, { s: 4 });
  g.ell(-2, -47, 11.6, 9).ell(-3, -56, 10.6, 9.4).paint(R.white, { s: 2, o: null });
  const o = f ? 3 : 0;
  g.blob([-9, -61, -20, -65, -33, -59, -37, -49, -31, -52 - o * 0.3, -10, -52]).paint(R.orange, { s: 3 });
  g.blob([-10, -52, -29, -52 + o * 0.6, -31, -49 + o, -20, -46 + o, -9, -47]).paint(R.yellow, { s: 2 });
  g.blob([-31, -60, -37, -49, -32, -52, -28, -58]).paint(R.black, { o: null, s: 0 });
  g.ell(-1, -61, 5.6).paint(R.cyan, { s: 1 }).ell(-2, -61, 3).paint(WHITE, { o: null }).ell(-2.6, -60.6, 1.8, 2.2).paint(INK, { o: null }).dot(-4, -62, WHITE);
  g.poly([-12, -66, 15, -68, 13, -75, 2, -78, -9, -74]).paint(R.red, { s: 3 }).ell(-13, -66, 8, 2.4).paint(R.red, { s: 1 });
  const wing = { idle: [15, -36, 21, -24, 12, -14], scan: [-13, -36, -24, -24, -22, -10], bye: [15, -38, 28, -50, 34, -64 + f * 3] }[pose];
  g.tube(wing, 6.4, 4.4).paint(R.black, { s: 3 });
  if (pose !== 'scan') g.tube([-15, -36, -22, -26, -16, -16], 6.4, 4.4).paint(R.black, { s: 3 });
});

/** Capivara carteira, só da cintura para cima, surgindo de trás da caixa. */
export const capybara = (f = 0) => sprite(`capi|${f}`, 76, 70, 38, 66, (g) => {
  g.blob([-17, 2, -18, -18, -10, -26, 12, -26, 20, -16, 20, 2]).paint(R.blue, { s: 4 });
  g.line([1, -24, 1, 2], R.navy[0], 0.5).ell(4, -16, 1.2).ell(4, -8, 1.2).paint(R.gold[2], { o: null });
  g.tube([-8, -20, -20, -16, -30, -20 - f * 4], 4.6, 3.8).paint(R.blue, { s: 2 }).ell(-32, -21 - f * 4, 3.8).paint(R.wood, { s: 2 });
  g.ell(13, -52, 3.4, 3).paint(R.wood).ell(-1, -53, 3.4, 3).paint(R.wood);
  g.blob([-26, -45, -24, -51, -8, -53, 8, -55, 18, -48, 19, -34, 10, -26, -4, -27, -22, -29, -27, -34]).paint(R.wood, { s: 4 });
  g.blob([-27, -44, -23, -49, -17, -48, -16, -36, -21, -32, -27, -35]).paint(R.dark, { s: 2, o: null });
  g.ell(-24, -44, 1).ell(-20, -44, 1).paint(INK, { o: null });
  g.line([-25, -34, -19, -32, -13, -33], INK, 0.6);
  g.ell(-5, -45, 2.6, 3.2).paint(WHITE).ell(-5.6, -44.6, 1.5, 2).paint(INK, { o: null }).dot(-7, -46, WHITE);
  g.ell(1, -38, 2.6, 1.8).paint(R.pink[1], { o: null, clip: true });
  g.poly([-11, -52, 16, -54, 14, -63, 2, -65, -9, -62]).paint(R.blue, { s: 3 }).ell(-12, -52, 9, 2.4).paint(R.navy, { s: 1 }).rect(-1, -61, 6, 4).paint(R.gold, { s: 0 });
});

/* --------------------------------------------------------------------------
   Nina, a cachorrinha do Ravi: chihuahua de pelo longo, caramelo.
   sit (f 0..3: rabo) · run (f 0..7) · sleep (f 0..1) · bark (f 0..1).
   Origem: chão, centro. Olha para a direita.
   -------------------------------------------------------------------------- */

const CARAMEL = ['#a8591c', '#e09a4c', '#ffcf8a'].map(hex);
const FLUFF = ['#d9a768', '#fbe3bb', '#fff6e2'].map(hex);

/** Tufo: pelo comprido em pontas, da raiz (x, y) para o ângulo a. */
const tuft = (g, x, y, a, len, wide, n = 3) => {
  for (let i = 0; i < n; i++) {
    const b = a + (i - (n - 1) / 2) * 0.42, l = len * (1 - Math.abs(i - (n - 1) / 2) * 0.16);
    g.poly([x - Math.sin(b) * wide, y + Math.cos(b) * wide, x + Math.cos(b - 0.16) * l * 0.6 + Math.sin(b) * -wide * 0.7, y + Math.sin(b - 0.16) * l * 0.6 + Math.cos(b) * wide * 0.7,
      x + Math.cos(b) * l, y + Math.sin(b) * l, x + Math.cos(b + 0.1) * l * 0.55 + Math.sin(b) * wide * 0.8, y + Math.sin(b + 0.1) * l * 0.55 - Math.cos(b) * wide * 0.8, x + Math.sin(b) * wide, y - Math.cos(b) * wide]);
  }
  return g;
};

function dogHead(g, { eyes: e = 'open', bark = 0, ear = 0 } = {}) {
  for (const k of [-1, 1]) {
    // Orelhas enormes, com franja
    const x = k * 5.2;
    tuft(g, x + k * 5, -5, k > 0 ? 0.75 : 2.4, 7, 1.6, 3).paint(CARAMEL, { s: 1 });
    g.blob([x - k * 3.4, -5, x + k * 1, -12 - ear, x + k * 7.4, -17 - ear, x + k * 7.2, -8, x + k * 3.6, -2]).paint(CARAMEL, { s: 2 });
    g.blob([x - k * 0.4, -6, x + k * 2.4, -11 - ear, x + k * 6, -14 - ear, x + k * 5.6, -8, x + k * 3, -4]).paint(hex('#f5a58e'), NONE);
  }
  tuft(g, -6.6, 2.6, 2.3, 7, 2, 3);
  tuft(g, 6.6, 2.6, 0.84, 7, 2, 3).paint(CARAMEL, { s: 1 });
  g.ell(0, -1.6, 9, 8).ell(0.6, 2.4, 6.6, 4.6).paint(CARAMEL, { s: 2 });
  g.blob([-1, -9.4, 1.8, -9.4, 1.6, -3, 4.6, 1.6, 4.4, 5.2, 0.6, 6.6, -3.4, 5.2, -3.6, 1.6, -0.8, -3]).paint(FLUFF, { o: null, s: 1 });
  for (const k of [-1, 1]) {
    const x = 0.5 + k * 4.5;
    if (e === 'shut') g.line([x - 1.9, -0.4, x, 0.9, x + 1.9, -0.4], INK, 0.5);
    else if (e === 'happy') g.line([x - 2, 0.6, x, -1.6, x + 2, 0.6], INK, 0.55);
    else g.ell(x, -0.6, 2.4, 2.7).paint(INK, NONE).ell(x - 0.8, -1.7, 0.85).ell(x + 0.8, 0.6, 0.4).paint(WHITE, NONE);
  }
  if (bark) g.blob([-1.8, 4, 0.6, 3.8, 3, 4, 2.2, 7.4, 0.6, 8.2, -1, 7.4]).paint(MOUTH, { s: 0 }).ell(0.6, 6.8, 1.3, 1.2).paint(TONGUE, CLIP);
  else g.line([-1.8, 4.2, -0.4, 5.2, 0.6, 4, 1.6, 5.2, 3, 4.2], INK, 0.38);
  g.ell(0.6, 2.4, 1.6, 1.15).paint(INK, NONE).dot(0.1, 2, WHITE);
}

export const nina = (pose = 'sit', f = 0, flip = false) => sprite(`nina|${pose}|${f}|${flip ? 1 : 0}`, 72, 56, 36, 50, (g) => {
  g.sc(flip ? -1 : 1, 1);
  const paw = (x, y) => g.ell(x + 0.8, y - 1.3, 2.3, 1.6);
  if (pose === 'sleep') {
    tuft(g, 9, -5, -0.3 + f * 0.06, 13, 3, 4).paint(CARAMEL, { s: 2 });
    g.ell(2, -6 - f * 0.4, 12, 6.4 + f * 0.4).paint(CARAMEL, { s: 3 });
    tuft(g, 8, -3, 0.35, 7, 2, 3).paint(FLUFF, { o: null, s: 1 });
    paw(-13, 0);
    paw(-8, 0).paint(FLUFF, { s: 1 });
    g.push().tr(-8, -8 - f * 0.3).rot(-0.12).sc(0.92);
    dogHead(g, { eyes: 'shut' });
    g.pop();
    return;
  }
  const run = pose === 'run', t = (f / 8) * Math.PI * 2, up = run ? Math.abs(Math.sin(t)) * 2.6 : pose === 'bark' ? f * 1.6 : 0;
  const wag = run ? Math.sin(t) * 0.25 : [0, 0.32, 0, -0.32][f % 4];
  if (run) {
    tuft(g, -9, -13 - up, -2.2 + wag, 15, 3, 4).paint(CARAMEL, { s: 2 });
    const legs = [[-7, 1.1], [-5, 0.4], [6, 3.2], [8, 2.5]];
    legs.forEach(([x, q], i) => {
      const s = Math.sin(t + q * 1.9) * 5.4, z = Math.max(0, Math.cos(t + q * 1.9)) * 3;
      g.tube([x, -9 - up, x + s * 0.5, -5 - up * 0.5, x + s, -1.8 - z], 2, 1.5);
      paw(x + s, -z).paint(i % 2 ? FLUFF : CARAMEL, { s: 1 });
    });
    g.blob([-11, -13 - up, -4, -16.4 - up, 5, -17 - up, 10, -12 - up, 6, -7 - up, -6, -6.6 - up]).paint(CARAMEL, { s: 3 });
    tuft(g, -2, -8 - up, 1.7, 5, 2.4, 4).paint(CARAMEL, { o: null, s: 0 });
    tuft(g, 8.4, -12 - up, 1.3, 8, 2.8, 4).paint(FLUFF, { s: 1 });
    g.tube([6.4, -15.6 - up, 11, -12 - up], 1.2).paint(R.pink, { s: 0 });
    g.push().tr(11, -20.5 - up).rot(-0.05 + wag * 0.2);
    dogHead(g, { bark: 1, ear: -Math.sin(t) * 1.4 });
    g.pop();
    return;
  }
  // Sentada, de frente para quem joga
  tuft(g, -7, -5, -2.5 + wag, 15, 3, 4).paint(CARAMEL, { s: 2 });
  g.blob([-8.6, 0, -9, -7, -5, -15, 3.6, -15, 8, -7, 7.6, 0]).paint(CARAMEL, { s: 3 });
  paw(-8, 0);
  paw(6.6, 0).paint(CARAMEL, { s: 1 });
  g.tube([-2.6, -8, -2.8, -1.8], 2, 1.7).tube([3, -8, 3.2, -1.8], 2, 1.7).paint(CARAMEL, { s: 1 });
  paw(-3.4, 0);
  paw(2.6, 0).paint(FLUFF, { s: 1 });
  tuft(g, 0.2, -13, 1.57, 9.4, 4.4, 5).paint(FLUFF, { s: 1 });
  g.tube([-5, -14, 0.4, -12.4, 5.6, -14], 1.2).paint(R.pink, { s: 0 });
  g.ell(0.4, -11, 1.5).paint(R.yellow, { s: 0 });
  g.push().tr(0.4, -21.6 - up).rot(wag * 0.12);
  dogHead(g, { eyes: pose === 'joy' ? 'happy' : 'open', bark: pose === 'bark' || pose === 'joy' ? 1 : 0 });
  g.pop();
});
