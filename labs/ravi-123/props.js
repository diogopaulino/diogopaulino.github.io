/* ==========================================================================
   Ravi 1·2·3 — objetos: brinquedos, comidas, veículos, máquinas e enfeites
   --------------------------------------------------------------------------
   Regra de projeto: tudo que a criança conta aparece inteiro na tela. Por
   isso cada veículo mostra todas as suas rodas, inclusive as do outro lado.
   ========================================================================== */

import { R, INK, WHITE, sprite, text, textMid, textWidth, digit, dith } from './pix.js';
import { star } from './cast.js';

const NONE = { o: null };
const FLAT = { o: null, s: 0 };
const CLIP = { o: null, clip: true };

/* --------------------------------------------------------------------------
   Brinquedos (origem: base, centro · altura ~26)
   -------------------------------------------------------------------------- */

const eyesAt = (g, x, y, d, r = 1.1) => g.ell(x - d, y, r, r * 1.3).ell(x + d, y, r, r * 1.3).paint(INK, NONE);

const bear = (g) => {
  g.ell(-6.5, -21, 3.2).ell(6.5, -21, 3.2).paint(R.wood);
  g.ell(-7, -4, 3.6, 3).ell(7, -4, 3.6, 3).ell(-8, -10, 3, 3).ell(8, -10, 3, 3).paint(R.wood);
  g.ell(0, -7, 7, 6.6).paint(R.wood).ell(0, -6.4, 4, 4).paint(R.cream[1], NONE);
  g.ell(0, -16, 8, 7).paint(R.wood, { s: 3 }).ell(0, -13.6, 3.6, 2.6).paint(R.cream[1], NONE).ell(0, -14.8, 1.4, 1).paint(INK, NONE);
  eyesAt(g, 0, -17.4, 3.4);
  g.poly([-4, -11, 0, -9, 4, -11, 4, -7.6, 0, -9, -4, -7.6]).paint(R.red, { s: 0 });
};
const doll = (g) => {
  g.ell(0, -18, 8.6, 8).ell(-8, -12, 3).ell(8, -12, 3).paint(R.orange);
  g.poly([-3.4, -12, 3.4, -12, 9, 0, -9, 0]).paint(R.cyan, { s: 3 }).rect(-9, -2.4, 18, 1.4).paint(WHITE, CLIP);
  g.ell(0, -16.6, 6.2, 5.6).paint(R.skin);
  g.blob([-6.4, -16, -4, -21.6, 4, -21.6, 6.4, -16, 0, -19.4]).paint(R.orange, { o: null, s: 0 });
  eyesAt(g, 0, -16, 2.6);
  g.line([-1.6, -13.6, 0, -12.8, 1.6, -13.6], R.red[0], 0.4);
  g.ell(6, -23, 2.4).ell(10, -21.6, 2.2).paint(R.pink, { s: 1 });
};
const dino = (g) => {
  g.tube([-3, -7, -10, -5, -15, -9], 4, 1).paint(R.leaf);
  for (const x of [-7, -2, 3]) g.poly([x - 2.4, -12, x, -17, x + 2.4, -12]).paint(R.orange, { s: 0 });
  g.rect(-6, -5, 3.6, 5).rect(1.6, -5, 3.6, 5).ell(-1, -8, 8, 5.4).tube([4, -9, 8, -15, 8, -19], 3.6, 3).paint(R.green, { s: 3 });
  g.ell(10, -20.4, 5.6, 3.8).paint(R.green);
  g.ell(9.4, -21.6, 1, 1.3).paint(INK, NONE).line([10, -18.6, 14, -18.8], R.green[0], 0.4);
  g.ell(-3, -9, 1.3).ell(1, -6.4, 1.1).paint(R.leaf[1], NONE);
};
const rocket = (g) => {
  g.poly([-5, -8, -11, 0, -5, -1.4]).poly([5, -8, 11, 0, 5, -1.4]).paint(R.red, { s: 1 });
  g.blob([0, -27, 6, -19, 6.4, -8, 4, -2, -4, -2, -6.4, -8, -6, -19]).paint(R.white, { s: 3 });
  g.poly([0, -28, 5, -20, -5, -20]).paint(R.red, { s: 2 }).ell(0, -14, 3.4).paint(R.blue, { s: 1 }).ell(-1, -15, 1).paint(WHITE, NONE);
  g.rect(-5.6, -6.6, 11.2, 2).paint(R.yellow[1], CLIP);
};
const train = (g) => {
  g.rrect(-12, -13, 12, 10, 1).rrect(-1, -10.6, 12, 7.6, 2).paint(R.red, { s: 3 });
  g.rect(-13, -16, 14, 3).paint(R.blue, { s: 1 }).rect(-9, -11, 6, 4).paint(R.cyan[1], { s: 0 });
  g.poly([4, -11, 9, -11, 10.4, -17, 2.6, -17]).paint(R.black, { s: 1 }).ell(8, -21, 2.6).ell(4, -23, 2).paint(R.white, { s: 0 });
  g.ell(-8, -3, 3.2).ell(0, -3, 3.2).ell(7.4, -3, 3.2).paint(R.gold, { s: 1 }).ell(-8, -3, 1).ell(0, -3, 1).ell(7.4, -3, 1).paint(INK, NONE);
};
const robot = (g) => {
  g.rect(-5, -5, 3.6, 5).rect(1.4, -5, 3.6, 5).rect(-9.4, -13, 3, 7).rect(6.4, -13, 3, 7).paint(R.steel, { s: 1 });
  g.rrect(-6, -14, 12, 10, 1).paint(R.grey, { s: 3 }).rrect(-6.6, -23.6, 13.2, 9, 2).paint(R.grey, { s: 2 });
  g.line([0, -24, 0, -27], INK, 0.5).ell(0, -27.4, 1.5).paint(R.red, { s: 0 });
  g.ell(-2.8, -19.4, 1.7).ell(2.8, -19.4, 1.7).paint(R.yellow[1]).rect(-3, -16.6, 6, 1).paint(INK, NONE);
  g.rect(-3.4, -11.6, 7, 4).paint(R.blue, { s: 0 }).ell(-1.4, -9.6, 0.8).paint(R.green[2], NONE).ell(1.6, -9.6, 0.8).paint(R.red[2], NONE);
};
const trumpet = (g) => {
  g.tube([-13, -12, 6, -12], 1.4).tube([-7, -12, -8, -6, 1, -6, 3, -12], 1.4).paint(R.gold, { s: 1 });
  g.poly([4, -13.6, 13, -20, 13, -4, 4, -10.4]).paint(R.yellow, { s: 3 }).ell(13, -12, 2, 8).paint(R.gold, { s: 1 });
  for (const x of [-5, -1.6, 1.8]) g.rect(x - 0.8, -17, 1.8, 5).paint(R.gold, { s: 0 });
  g.ell(-13.4, -12, 1.4, 2.4).paint(R.gold, { s: 0 });
};
const ball = (g) => {
  g.ell(0, -11, 11).paint(R.red, { s: 4 });
  g.poly([-12, -14, 12, -14, 12, -8, -12, -8]).paint(R.white, { o: null, clip: true, s: 0 });
  g.poly([-12, -8, 12, -8, 12, 1, -12, 1]).paint(R.blue, { o: null, clip: true, s: 0 });
  star(g, 0, -11, 4.6, R.yellow, INK);
  g.ell(-5, -17, 2, 1.4, -0.6).paint(WHITE, NONE);
};
const duck = (g) => {
  g.blob([-13, -10, -8, -7, 0, -10, 9, -8, 10, -3, 5, 0, -6, 0, -11, -3]).paint(R.yellow, { s: 3 });
  g.ell(4, -16, 7, 6.6).paint(R.yellow, { s: 3 }).blob([10, -17.6, 15, -15.6, 14, -13, 10, -13.4]).paint(R.orange, { s: 1 });
  g.ell(5.6, -17.6, 1.2, 1.7).paint(INK, NONE).ell(-3, -5.4, 4.6, 2.6, 0.2).paint(R.gold[2], NONE);
};

export const TOYS = [
  { name: 'um ursinho', art: bear }, { name: 'uma boneca', art: doll }, { name: 'um dinossauro', art: dino },
  { name: 'um foguete', art: rocket }, { name: 'um trenzinho', art: train }, { name: 'um robô', art: robot },
  { name: 'uma corneta', art: trumpet }, { name: 'uma bola', art: ball }, { name: 'um patinho', art: duck }
];
export const toy = (i, k = 1) => sprite(`toy${i}|${k}`, 44, 40, 22, 36, (g) => TOYS[i].art(g.sc(k)));

/* --------------------------------------------------------------------------
   Comidas (origem: base, centro · altura ~15)
   -------------------------------------------------------------------------- */

const FOOD_ART = [
  (g) => {
    g.blob([0, -16, 2.4, -11, 6.6, -6, 5.4, -0.6, 0, 0, -5.4, -0.6, -6.6, -6, -2.4, -11]).paint(R.orange, { s: 3, f: (x, y, c) => (c === R.orange[1] && (x * 7 + y * 5) % 6 === 0 ? R.yellow[1] : c) });
    g.rect(-0.8, -18, 1.6, 3).paint(R.cream, { s: 0 });
  },
  (g) => {
    g.poly([-6.4, -6, 6.4, -6, 5, 0, -5, 0]).paint(R.pink, { s: 1 });
    for (const x of [-3.4, 0, 3.4]) g.line([x * 1.2, -5.6, x, -0.6], R.pink[0], 0.3);
    g.ell(0, -8.6, 6, 5.4).paint(R.dark, { s: 2 });
    const d = [[-3, -11, 9], [1, -12.4, 5], [3.4, -9.4, 14], [-0.6, -8.6, 12], [-4.4, -8, 16], [4, -6.6, 9]];
    const cs = [R.yellow[1], WHITE, R.cyan[1], R.pink[2], R.green[2], WHITE];
    d.forEach(([x, y], i) => g.dot(x, y, cs[i]).dot(x + 1, y, cs[i]));
  },
  (g) => {
    g.line([0.4, -11, 1.8, -15], R.dark[0], 0.7).ell(4.6, -14, 3, 1.6, -0.5).paint(R.green, { s: 0 });
    g.ell(-2.8, -6.6, 4.8, 6).ell(2.8, -6.6, 4.8, 6).paint(R.red, { s: 3 }).ell(-4, -9, 1.2, 1.8, 0.4).paint(WHITE, NONE);
  },
  (g) => {
    g.line([2, -13, 3.4, -17.6, 6, -18], R.red[1], 0.7);
    g.poly([-5, -13, 5, -13, 5, 0, -5, 0]).paint(R.orange, { s: 2 }).rect(-5, -13, 10, 2.6).paint(R.white[1], CLIP);
    g.ell(0, -5, 3).paint(R.yellow, { o: null, s: 1 }).ell(1.6, -8.6, 1.6, 0.9, -0.5).paint(R.green[1], NONE);
  },
  (g) => balloonArt(g, R.red, 0.62)
];

/* `one`/`many` seguem a concordância com o número falado. */
export const FOODS = [
  { one: 'uma coxinha', many: 'coxinhas', ask: 'Quantas coxinhas?' },
  { one: 'um brigadeiro', many: 'brigadeiros', ask: 'Quantos brigadeiros?' },
  { one: 'uma maçã', many: 'maçãs', ask: 'Quantas maçãs?' },
  { one: 'um suco', many: 'sucos', ask: 'Quantos sucos?' },
  { one: 'um balão', many: 'balões', ask: 'Quantos balões?' }
];
FOODS.forEach((f, i) => { f.paint = FOOD_ART[i]; });
export const food = (i, k = 1) => sprite(`food${i}|${k}`, Math.ceil(26 * k), Math.ceil(26 * k), Math.round(13 * k), Math.round(23 * k), (g) => FOOD_ART[i](g.sc(k)));

/* --------------------------------------------------------------------------
   Balões, presente, carta e miudezas
   -------------------------------------------------------------------------- */

export const BALLOONS = [R.red, R.yellow, R.blue, R.green, R.pink, R.orange, R.purple, R.cyan, R.teal];

function balloonArt(g, c, k = 1) {
  g.push().sc(k);
  g.poly([0, -1.6, -2.6, 1.8, 2.6, 1.8]).ell(0, -13, 10, 11.8).paint(c, { s: 4 });
  g.ell(-4, -17.6, 1.8, 3, 0.5).paint(WHITE, NONE);
  g.pop();
}
/** Balão com cordinha e, se houver, um algarismo (origem: nó). */
export const balloon = (i, n = -1, sway = 0) => sprite(`bal${i}|${n}|${sway}`, 32, 52, 16, 28, (g) => {
  g.line([0, 1, sway, 7, -sway, 13, sway * 0.5, 20], R.white[0], 0.45);
  balloonArt(g, BALLOONS[i % 9]);
  if (n >= 0) digit(g, n, -4.6, -20, 0.92, WHITE, { r: 1.6 });
});

const WRAPS = [R.blue, R.pink, R.green, R.purple, R.teal, R.orange, R.cyan, R.red, R.navy];
export const gift = (i, k = 1) => sprite(`gift${i}|${k}`, 40, 42, 20, 38, (g) => {
  const c = WRAPS[i % 9];
  g.sc(k);
  g.rect(-12, -18, 24, 18).paint(c, { s: 4, f: (x, y, v) => ((x + y * 2) % 7 === 0 && v === c[1] ? c[2] : v) });
  g.rect(-13.4, -23, 26.8, 6).paint(c, { s: 2 });
  g.rect(-2.6, -23, 5.2, 23).paint(R.yellow, { o: null, s: 0 });
  g.blob([0, -23, -9, -30, -11, -25]).blob([0, -23, 9, -30, 11, -25]).paint(R.yellow, { s: 2 }).ell(0, -23.6, 2.4).paint(R.gold, { s: 1 });
});

export const envelope = (k = 1) => sprite(`env${k}`, 28, 22, 14, 11, (g) => {
  g.sc(k).rect(-9, -6, 18, 12).paint(R.white, { s: 2 }).line([-9, -6, 0, 1, 9, -6], R.white[0], 0.5);
  g.ell(0, 0.6, 2.2).paint(R.red, { s: 0 });
});

export const lollipop = () => sprite('lolli', 18, 28, 9, 24, (g) => {
  g.rect(-0.7, -10, 1.4, 12).paint(R.white, { s: 0 }).ell(0, -14, 6).paint(R.red, { s: 2 });
  g.line([0, -14, 2, -15, 1, -17, -2.4, -16.6, -3.6, -13, -1, -10.6, 3, -11.4], WHITE, 0.6);
});

export const puff = (f) => sprite(`puff${f}`, 60, 60, 30, 30, (g) => {
  const r = [12, 18, 22, 20, 14, 7][f], k = [0, 2, 5, 9, 12, 14][f];
  const pts = [[0, 0], [-1, -0.5], [1, -0.4], [0.2, -1], [-0.4, 0.8], [0.7, 0.7]];
  for (const [x, y] of pts) g.ell(x * (6 + k), y * (6 + k), r * 0.62);
  g.paint(R.white, { o: f < 3 ? R.white[0] : null, s: 4, f: f > 2 ? (x, y, c) => (dith(x, y) < (f - 2) * 0.22 ? 1 : c) : null });
  // cor 1 (alfa 0) marca os buracos da fumaça que se desfaz
  for (let i = 0; i < g.d.length; i++) if (g.d[i] === 1) g.d[i] = 0;
});

export const spark = (c, f) => sprite(`spark${c}|${f}`, 14, 14, 7, 7, (g) => star(g, 0, 0, [2, 4, 5.4, 4, 2][f], BALLOONS[c % 9][2], null, 4));

export const shadow = (w, k = 0) => sprite(`shadow${w}|${k}`, w + 4, 14, (w >> 1) + 2, 7, (g) => {
  g.ell(0, 0, w / 2, Math.max(2, w / 9)).paint(R.slate[0], { o: null, f: (x, y) => ((x + y) & 1 || k ? R.slate[0] : 1) });
  for (let i = 0; i < g.d.length; i++) if (g.d[i] === 1) g.d[i] = 0;
});

export const sheep = (f) => sprite(`sheep${f}`, 24, 20, 12, 18, (g) => {
  const a = f ? 2 : 0;
  g.line([-4 - a, -5, -5 - a, 0], INK, 0.7).line([-1 + a, -5, -1 + a, 0], INK, 0.7).line([3 - a, -5, 3 - a, 0], INK, 0.7).line([5 + a, -5, 6 + a, 0], INK, 0.7);
  g.ell(-4, -8, 4).ell(0, -10, 4.4).ell(4, -8, 4).ell(0, -6, 4.6).paint(R.white, { s: 2 });
  g.ell(8, -10, 3, 3.4).paint(R.black, { s: 1 }).dot(8, -12, WHITE);
});

export const candle = (i, lit) => sprite(`cand${i}|${lit}`, 8, 20, 4, 16, (g) => {
  g.rect(-1.4, -8, 2.8, 8).paint(BALLOONS[i % 9], { s: 1 });
  if (lit) g.blob([0, -14 - lit, 2, -10.6, 0, -8.6, -2, -10.6]).paint(R.orange, { o: null, s: 0 }).ell(0, -10.4, 0.8, 1.4).paint(R.yellow[2], NONE);
});

export const cake = () => sprite('cake', 62, 46, 31, 42, (g) => {
  g.ell(0, -2, 28, 4).paint(R.white, { s: 2 });
  g.rect(-21, -18, 42, 15).ell(0, -3, 21, 3).paint(R.pink, { s: 4 });
  g.ell(0, -18, 21, 4).blob([-21, -18, -18, -11, -14, -15, -9, -9, -4, -14, 2, -9, 7, -14, 12, -10, 16, -15, 21, -11, 21, -18]).paint(R.white, { s: 1 });
  g.rect(-14, -30, 28, 11).ell(0, -19, 14, 2.4).paint(R.cream, { s: 3 }).ell(0, -30, 14, 3).blob([-14, -30, -11, -24, -6, -27, -1, -23, 4, -27, 9, -23, 14, -29]).paint(R.pink, { s: 1 });
  for (const x of [-17, -9, 0, 9, 17]) g.ell(x, -5.4, 1.4).paint(R.yellow[1], NONE);
});

/* --------------------------------------------------------------------------
   Placa de contagem
   -------------------------------------------------------------------------- */

export const plate = (n) => sprite(`plate${n}`, 62, 54, 4, 4, (g) => {
  g.tex(8, 8, 50, 42, (x, y) => ((x + y) & 1 ? R.slate[0] : 0));
  g.rect(0, 0, 50, 42).paint(R.gold, { s: 0 });
  g.poly([0, 0, 50, 0, 46, 4, 4, 4, 4, 38, 0, 42]).paint(R.yellow[2], FLAT);
  g.poly([50, 0, 50, 42, 0, 42, 4, 38, 46, 38, 46, 4]).paint(R.gold[0], FLAT);
  g.rect(4, 4, 42, 34).paint(R.blue[1], { o: INK, s: 0, f: (x, y) => (y > 26 && dith(x, y) < (y - 26) / 22 ? R.blue[0] : 0) });
  for (const [x, y] of [[2, 2], [48, 2], [2, 40], [48, 40]]) g.dot(x, y, WHITE);
  if (n >= 0) {
    digit(g, n, 13.6, 7.6, 2.05, R.navy[0], { r: 1.7, o: null });
    digit(g, n, 12, 6, 2.05, R.white, { r: 1.7, s: 3 });
  }
});

/** Etiqueta de texto (nomes, letreiros). */
export const tag = (str, c = R.yellow, ink = R.red[0], k = 1) => sprite(`tag${str}|${c[1]}|${k}`, textWidth(str, k) + 16, 12 + 9 * k, Math.round((textWidth(str, k) + 16) / 2), 6 + 4 * k, (g) => {
  const w = textWidth(str, k) + 10, h = 5 + 8 * k;
  g.rrect(-w / 2, -h / 2, w, h, 3).paint(c, { s: 2 });
  textMid(g, str, g.w / 2 + 0.5, Math.round(g.h / 2 - 3.5 * k), ink, { k });
});

/* --------------------------------------------------------------------------
   Veículos. wheels: [x, y, raio, lado de lá]. Origem: chão, centro.
   -------------------------------------------------------------------------- */

export const wheel = (r, f = 0, far = false) => sprite(`wheel${r}|${f}|${far ? 1 : 0}`, 26, 26, 13, 13, (g) => {
  g.ell(0, 0, r).paint(R.black, { s: far ? 0 : 2 });
  g.ell(0, 0, r * 0.62).paint(far ? R.grey[0] : R.grey, { o: null, s: r > 5 && !far ? 2 : 0 });
  if (r > 3.4) for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3 + (f * Math.PI) / 12, x = Math.cos(a) * r * 0.55, y = Math.sin(a) * r * 0.55;
    g.line([-x, -y, x, y], R.steel[0], 0.45);
  } else g.dot(Math.cos(f * 1.57) * r * 0.4, Math.sin(f * 1.57) * r * 0.4, INK);
  if (r > 3.4) g.ell(0, 0, r * 0.2).paint(R.white[1], NONE);
});

const car = (c) => ({
  back: (g) => g.poly([-20, -22, -9, -33, -7, -33, -14, -19]).paint(c, { s: 2 }),
  front: (g) => {
    g.blob([-37, -22, -26, -24, -8, -22, 0, -17, 14, -20, 34, -18, 38, -13, 36, -8, -34, -8, -38, -13]).paint(c, { s: 4 });
    g.line([10, -20, 16, -31, 18, -31], R.cyan[2], 0.9).line([8, -21, 4, -27], INK, 0.8);
    g.ell(35, -14, 2.4, 3).paint(R.yellow, { s: 1 }).rect(-39, -11, 5, 3).rect(35, -11, 5, 3).paint(R.grey, { s: 1 });
    g.line([-31, -13, 28, -12], c[2], 0.5);
  }
});
const truck = (c, spare) => ({
  back: (g) => { g.rect(-39, -20, 36, 5).paint(R.wood, { s: 1 }); if (spare) g.line([-24, -20, -24, -26], INK, 0.8); },
  front: (g) => {
    g.rect(-41, -16, 82, 4).paint(R.steel, { s: 1 });
    g.poly([-39, -28, -4, -28, -4, -15, -39, -15]).paint(R.wood, { s: 2 });
    for (const x of [-30, -21, -12]) g.line([x, -27, x, -16], R.wood[0], 0.4);
    g.poly([-3, -23, 14, -23, 20, -22, 38, -20, 41, -13, 41, -10, -3, -10]).paint(c, { s: 4 });
    g.line([15, -23, 19, -35, 21, -35], R.cyan[2], 0.9);
    g.ell(38, -16, 2.6, 3).paint(R.yellow, { s: 1 }).rect(37, -9, 7, 3.4).paint(R.grey, { s: 1 });
  }
});

export const VEHICLES = [
  null,
  { name: 'Monociclo!', pose: 'juggle', at: [0, 1], wheels: [[1, -9, 9]], front: (g) => g.line([1, -9, 0, -23], R.steel[2], 1).ell(-1, -25, 5, 1.8).paint(R.red, { s: 0 }) },
  {
    name: 'Motocicleta!', pose: 'ride', helmet: true, at: [-3, -3], wheels: [[-18, -8, 8], [19, -8, 8]],
    back: (g) => g.line([19, -8, 12, -27], R.grey[1], 1.1),
    front: (g) => {
      g.blob([-18, -20, -6, -19, 6, -22, 12, -19, 10, -12, -4, -9, -12, -13]).paint(R.blue, { s: 3 });
      g.ell(0, -8, 5, 4).paint(R.grey, { s: 2 }).line([-2, -6, -20, -4], R.grey[2], 1.1);
      g.ell(16, -24, 3, 2.6).paint(R.yellow, { s: 1 });
    }
  },
  {
    name: 'Triciclo!', pose: 'pedal', at: [3, 1], wheels: [[-15, -9, 6, 1], [-21, -6, 6], [6, -9, 9]],
    back: (g) => g.line([-18, -8, -4, -20, 6, -22], R.red[1], 1.6),
    front: (g) => g.line([6, -9, 13, -28, 17, -30], R.red[1], 1.2).ell(17, -31, 2).paint(R.yellow, { s: 0 })
  },
  { name: 'Carro!', pose: 'drive', at: [-3, 1], wheels: [[-9, -8, 7, 1], [32, -8, 7, 1], [-24, -7, 7], [17, -7, 7]], ...car(R.red) },
  { name: 'Carro com estepe!', pose: 'drive', at: [-3, 1], wheels: [[-9, -8, 7, 1], [32, -8, 7, 1], [-24, -7, 7], [17, -7, 7], [-40, -19, 7]], ...car(R.teal) },
  { name: 'Caminhão!', pose: 'drive', at: [5, -2], wheels: [[-26, -8, 6, 1], [-6, -8, 6, 1], [36, -8, 6, 1], [-36, -7, 7], [-16, -7, 7], [22, -7, 7]], ...truck(R.orange) },
  { name: 'Caminhão com estepe!', pose: 'drive', at: [5, -2], wheels: [[-26, -8, 6, 1], [-6, -8, 6, 1], [36, -8, 6, 1], [-36, -7, 7], [-16, -7, 7], [22, -7, 7], [-24, -33, 7]], ...truck(R.purple, true) },
  { name: 'Patins!', pose: 'skate', at: [0, -7], skate: true, wheels: [] },
  {
    name: 'Trenzinho!', pose: 'drive', at: [-4, -5], wheels: [[-61, -5, 5], [-49, -5, 5], [-37, -5, 5], [-25, -5, 5], [-9, -5, 5], [3, -5, 5], [15, -5, 5], [27, -5, 5], [39, -5, 5]],
    back: (g) => g.rect(-16, -46, 26, 4).paint(R.blue, { s: 1 }).line([-13, -42, -13, -20], R.blue[0], 1).line([8, -42, 8, -20], R.blue[0], 1),
    front: (g) => {
      g.rect(-68, -10, 50, 4).rect(-15, -10, 62, 4).rect(-20, -9, 6, 2).paint(R.steel, { s: 1 });
      g.poly([-67, -26, -20, -26, -22, -10, -65, -10]).paint(R.yellow, { s: 3 });
      g.ell(-56, -27, 5).ell(-45, -29, 5.6).ell(-33, -27, 5).paint(R.red, { s: 2 });
      g.rect(-16, -22, 26, 12).paint(R.blue, { s: 3 }).rrect(10, -26, 32, 16, 5).paint(R.red, { s: 4 });
      g.rect(18, -26, 2, 16).rect(32, -26, 2, 16).paint(R.gold[1], CLIP);
      g.poly([30, -26, 38, -26, 40, -38, 28, -38]).paint(R.black, { s: 2 }).ell(42, -18, 3).paint(R.yellow, { s: 1 });
      g.poly([42, -10, 52, -1, 42, -1]).paint(R.grey, { s: 1 });
    }
  }
];
export const chassis = (n, part) => sprite(`veh${n}|${part}`, 140, 60, 74, 54, (g) => VEHICLES[n][part]?.(g));

/** Um pé de patins com quatro rodinhas (origem: chão, centro do pé). */
export const skate = (f, far) => sprite(`skate${f}|${far}`, 28, 16, 14, 13, (g) => {
  g.rect(-8, -7, 17, 3).paint(far ? R.steel : R.grey, { s: 1 });
  for (let i = 0; i < 4; i++) {
    const x = -6.4 + i * 4.6;
    g.ell(x, -2, 2.2).paint(far ? R.orange[0] : R.orange[1]);
    g.dot(x + Math.cos(f * 1.57), -2 + Math.sin(f * 1.57), WHITE);
  }
});

/* --------------------------------------------------------------------------
   As nove máquinas da esteira. A máquina N age N vezes. Origem: topo da
   massa, na esteira. O cabo sobe até sair de quadro.
   -------------------------------------------------------------------------- */

const pole = (g, x, y, r = 1.6) => g.rect(x - r, -120, r * 2, 120 + y).paint(R.grey, { s: 1 });
const HUES = [R.red, R.orange, R.yellow, R.green, R.teal, R.cyan, R.blue, R.purple, R.pink];

const TOOL_ART = [
  null,
  (g, f) => {
    pole(g, 0, -30);
    g.rrect(-17, -30, 34, 24, 6).paint(R.grey, { s: 4 }).rect(-17, -10, 34, 4).paint(R.black, { s: 1 });
    g.rect(-10, -30, 20, 2).paint(INK, NONE).rect(17, f ? -14 : -25, 4, 3).paint(R.red, { s: 0 });
    eyesAt(g, 0, -20, 5, 1.6);
    g.line([-3, -15, 0, -13.6, 3, -15], INK, 0.6);
    if (f) for (const x of [-7, 0, 7]) g.ell(x, -8, 1.4).paint(R.orange[1], NONE);
  },
  (g) => {
    pole(g, 0, -36, 2.4);
    g.poly([-15, -36, 15, -36, 15, -10, -15, -3]).paint(R.grey, { s: 3 }).poly([-15, -7, 15, -14, 15, -10, -15, -3]).paint(R.white[1], CLIP);
    g.ell(9, -30, 2.4).paint(INK, NONE).rect(-16, -39, 32, 5).paint(R.red, { s: 1 });
  },
  (g, f) => {
    g.push().tr(14, -26).rot(f ? 0.5 : 0);
    g.tube([0, 0, 24, -96], 1.8).paint(R.wood, { s: 1 }).tube([0, 0, -8, 18], 1.1).paint(R.grey, { s: 0 });
    g.poly([-3, 16, -18, 20, -19, 25, -2, 21]).paint(R.grey, { s: 1 });
    g.pop();
  },
  (g) => {
    g.tube([0, -40, 0, -120], 1.2).paint(R.wood, { s: 1 });
    g.ell(0, -38, 5, 4).cut().ell(0, -38, 2.6, 2).paint(R.steel, { s: 1 });
    g.poly([-13, -35, 13, -35, 21, 0, -21, 0]).paint(R.steel, { s: 4 });
    digit(g, 4, -10, -26, 1.1, WHITE, { r: 1.7, o: null });
    text(g, 'KG', g.w / 2 + 2, g.h - 27, WHITE);
  },
  (g, f) => {
    const x = f ? 9 : 24;
    for (const k of [-1, 1]) {
      g.tube([k * x + k * 12, -120, k * x + k * 12, -16, k * x, -16], 1.8).paint(R.grey, { s: 1 });
      g.poly([k * x, -32, k * (x + 11), -26, k * (x + 11), 0, k * x, 6]).paint(R.orange, { s: 3 });
      g.line([k * (x + 3), -24, k * (x + 3), 0], R.orange[0], 0.5);
    }
  },
  (g, f) => {
    pole(g, 0, -40);
    for (const [x, c] of [[-9, R.red], [9, R.blue]]) star(g, x, -46, 5, c, INK, 6);
    g.poly([-5, -42, 5, -42, 15, -32, -15, -32]).ell(0, -32, 15, 3).paint(R.cyan, { s: 2 });
    if (f) for (let i = 0; i < 14; i++) g.line([-13 + ((i * 7) % 27), -27 + ((i * 11 + f * 5) % 26), -13 + ((i * 7) % 27), -24 + ((i * 11 + f * 5) % 26)], R.cyan[i % 3 ? 1 : 2], 0.6);
  },
  (g, f) => {
    g.tube([34, -120, 32, -60, 36, -40, 30, -24], 6, 7).paint(R.leaf, { s: 3 });
    for (const y of [-92, -76, -60, -44]) g.poly([39, y, 47, y + 5, 40, y + 9]).paint(R.orange, { s: 0 });
    g.ell(24, -22, 10, 9).blob([24, -26, 10, -22, 8, -15, 12, -11, 25, -13]).paint(R.leaf, { s: 3 });
    g.poly([20, -30, 21, -37, 25, -31]).poly([27, -30, 31, -36, 32, -28]).paint(R.yellow, { s: 0 });
    g.ell(20, -25, 3, 3.6).paint(WHITE).ell(19, -24.6, 1.5, 2.1).paint(INK, NONE).ell(12, -19, 0.8).paint(R.leaf[0], NONE);
    if (f) {
      g.blob([10, -14, -2, -16, -16, -9, -8, -7, -20, 1, -6, -1, -8, 6, 4, 0, 11, -9]).paint(R.orange, { o: R.red[1], s: 0 });
      g.blob([9, -13, 0, -12, -8, -4, 2, -3, 9, -9]).paint(R.yellow[1], FLAT);
    }
  },
  (g, f) => {
    const x = f ? 9 : -9;
    g.tube([x + 12, -120, x + 14, -44, x, -18], 1.7).paint(R.grey, { s: 1 });
    g.rrect(x - 15, -18, 30, 9, 3).paint(R.red, { s: 2 });
    for (let i = -12; i <= 12; i += 4) g.line([x + i, -9, x + i - (f ? 3 : -3), -1], R.yellow[i % 8 ? 1 : 2], 0.9);
  },
  (g, f) => {
    g.tube([40, -120, 40, -30], 1.7).paint(R.grey, { s: 1 });
    g.rrect(22, -30, 24, 12, 4).paint(R.steel, { s: 2 }).poly([32, -19, 41, -19, 44, -4, 35, -4]).paint(R.steel, { s: 2 }).rect(16, -27, 7, 5).paint(R.gold, { s: 1 });
    g.ell(35, -34, 7, 5).paint(HUES[(f || 1) - 1], { s: 2 });
    if (f) for (let i = 0; i < 22; i++) {
      const d = (i * 7) % 26, w = 2 + d * 0.36;
      g.ell(14 - d, -24 + d * 0.5 + (((i * 13) % 10) - 5) * w * 0.2, 1 + (i % 2)).paint(HUES[f - 1][i % 3 ? 1 : 2], FLAT);
    }
  }
];
export const tool = (n, f = 0) => sprite(`tool${n}|${f}`, 110, 134, 55, 122, (g) => TOOL_ART[n](g, f));

/** A massa. s: { w, h, cut, toast, wet, hot, shine, hue } */
export const dough = (s) => sprite(`dough${JSON.stringify(s)}`, 70, 44, 35, 40, (g) => {
  const c = s.hot ? R.orange : s.hue ? HUES[s.hue - 1] : s.toast ? R.wood : R.green;
  const f = s.rainbow ? (x, y, v) => (v === c[1] ? HUES[((x + (y >> 1)) >> 1) % 9][1] : v) : null;
  const one = (x, w) => {
    g.blob([x - w, -s.h * 0.35, x - w * 0.7, -s.h * 0.92, x, -s.h, x + w * 0.7, -s.h * 0.92, x + w, -s.h * 0.35, x + w * 0.8, 0, x - w * 0.8, 0]).paint(c, { s: 3, f });
    if (s.toast) for (const k of [-0.4, 0.1, 0.6]) g.line([x + k * w - 1.6, -s.h * 0.75, x + k * w, -s.h * 0.2], R.dark[0], 0.7);
    if (w > 5 && s.h > 8) { eyesAt(g, x, -s.h * 0.56, Math.min(4, w * 0.36), 1.3); g.line([x - 1.8, -s.h * 0.34, x, -s.h * 0.24, x + 1.8, -s.h * 0.34], INK, 0.5); }
  };
  if (s.cut) { one(-s.w * 0.62, s.w * 0.5); one(s.w * 0.62, s.w * 0.5); } else one(0, s.w);
  if (s.wet) for (const [x, y, r] of [[-7, -9, 2.4], [6, -12, 3], [9, -4, 2], [-10, -3, 1.8]]) g.ell(x, y * (s.h / 14), r).paint(R.cyan[2], { o: R.cyan[1], s: 0 });
  if (s.shine) star(g, -s.w * 0.7, -s.h - 2, 4.4, WHITE, null, 4);
  if (s.shine) star(g, s.w * 0.8, -s.h * 0.6, 3, WHITE, null, 4);
});

/** Máquina que monta (0) e máquina que embrulha (1). */
export const press = (k, f = 0) => sprite(`press${k}|${f}`, 80, 150, 40, 140, (g) => {
  const c = k ? R.red : R.purple;
  pole(g, 0, -40, 3);
  g.poly([-24, -46, 24, -46, 29, -34, 29, 0, -29, 0, -29, -34]).paint(R.steel, { s: 4 });
  g.poly([-24, -46, 24, -46, 29, -34, -29, -34]).paint(c, { s: 2 });
  if (k) g.rect(-4, -46, 8, 46).paint(R.yellow, { s: 1 }).blob([0, -46, -13, -56, -14, -47]).blob([0, -46, 13, -56, 14, -47]).paint(R.yellow, { s: 2 });
  else {
    g.rrect(-17, -29, 34, 15, 3).paint(R.navy, { s: 0 });
    for (const x of [-8, 8]) g.ell(x, -21.6, 4.6).paint(WHITE, NONE).ell(x + (f ? 1.6 : -1.6), -21, 2.2).paint(INK, NONE);
    g.push().tr(31, -20).rot(f * 1.57).line([0, 0, 9, 0], R.grey[1], 1.4).ell(9, 0, 2.6).paint(R.red, { s: 0 });
    g.pop();
  }
  for (const [x, y] of [[-25, -5], [25, -5], [-25, -30], [25, -30]]) g.dot(x, y, WHITE);
});

export const boot = (f) => sprite(`boot${f}`, 80, 130, 44, 116, (g) => {
  g.tube([20, -120, 22 - f * 6, -30], 1.8).paint(R.grey, { s: 1 });
  g.push().tr(22 - f * 6, -30).rot(f ? 0.7 : -0.15);
  g.poly([-6, -4, 7, -4, 7, 22, -6, 22]).paint(R.red, { s: 3 }).blob([-7, 14, 7, 14, 8, 26, -20, 26, -21, 19]).paint(R.red, { s: 3 });
  g.rect(-20, 24, 28, 3).paint(R.white, { s: 0 }).rect(-7, -6, 15, 4).paint(R.white, { s: 0 });
  g.pop();
});

/** Carrinho de compras (origem: chão, centro). */
export const cart = (part) => sprite(`cart${part}`, 56, 46, 28, 42, (g) => {
  const wire = R.yellow[1];
  if (part === 'back') {
    g.poly([-19, -28, 21, -28, 16, -11, -15, -11]).paint(R.gold[0], { s: 0 });
    return;
  }
  for (let i = 0; i <= 5; i++) g.line([-19 + i * 8, -28, -15 + i * 6.2, -11], wire, 0.4);
  for (const k of [0.35, 0.7]) g.line([-19 + 4 * k, -28 + 17 * k, 21 - 5 * k, -28 + 17 * k], wire, 0.4);
  g.tube([-26, -31, -19, -28, 21, -28], 1).paint(R.yellow, { s: 0 }).tube([-15, -11, 16, -11], 0.9).paint(R.yellow, { s: 0 });
  g.tube([-15, -11, -13, -6, 15, -6], 0.8).paint(R.yellow, { s: 0 }).ell(-26, -31, 2).paint(R.red, { s: 0 });
  for (const x of [-11, 13]) g.ell(x, -2.6, 2.6).paint(R.black, { s: 0 }).dot(x, -3, WHITE);
});

export const mailVan = (view, f = 0) => sprite(`van${view}|${f}`, 60, 40, 30, 34, (g) => {
  if (view === 'side' || view === 'left') {
    if (view === 'left') g.sc(-1, 1);
    g.rrect(-23, -22, 32, 19, 2).paint(R.blue, { s: 3 }).poly([9, -16, 17, -16, 23, -9, 23, -3, 9, -3]).paint(R.blue, { s: 2 });
    g.poly([11, -14, 16, -14, 20, -9, 11, -9]).paint(R.cyan[1], { s: 0 }).rect(-23, -12, 32, 3).paint(R.yellow[1], CLIP);
    for (const x of [-14, 14]) g.ell(x, -3, 4).paint(R.black, { s: 0 }).ell(x, -3, 1.6).paint(R.white[1], NONE).dot(x + Math.cos(f * 1.57) * 2, -3 + Math.sin(f * 1.57) * 2, WHITE);
    g.rect(-14, -20, 13, 7).paint(WHITE).line([-14, -20, -7.6, -15.6, -1, -20], R.grey[0], 0.4);
  } else {
    g.rrect(-9, -25, 18, 22, 3).paint(R.blue, { s: 3 }).rect(-6, -21, 12, 8).paint(view === 'up' ? R.navy : R.cyan, { s: 0 });
    g.rect(-9, -10, 18, 3).paint(R.yellow[1], CLIP).rect(-8, -3, 4, 3).rect(4, -3, 4, 3).paint(R.black, { s: 0 });
  }
});

/** Mão que serve: aponta para a esquerda. */
export const hand = () => sprite('hand', 90, 26, 10, 13, (g) => {
  g.tube([12, 0, 90, -4], 5.4, 6).paint(R.green, { s: 3 }).ell(8, 0, 6, 5).paint(R.skin, { s: 2 });
  g.tube([4, -3, -4, -2], 1.7).tube([4, 2, -4, 2], 1.7).paint(R.skin, { s: 1 });
});

/** Gato Mingau. f 0..1 rabo; pose: sleep, sit. */
export const cat = (pose, f = 0) => sprite(`cat${pose}|${f}`, 44, 40, 22, 36, (g) => {
  const c = R.orange;
  if (pose === 'sleep') {
    g.ell(0, -6 - f * 0.6, 13, 6.6 + f * 0.6).paint(c, { s: 3 });
    for (const x of [-3, 2, 7]) g.line([x, -12, x + 1.4, -8], c[0], 0.7);
    g.poly([-13, -11, -12, -16, -8, -12]).poly([-5, -12, -3, -16, -1, -10]).ell(-7, -7, 7, 5.6).paint(c, { s: 2 });
    g.line([-10.6, -7, -9, -6, -7.6, -7], INK, 0.4).line([-5.6, -7, -4, -6, -2.6, -7], INK, 0.4).dot(-7, -5, R.pink[0]);
    g.tube([12, -3, 6, -1.4, -2, -1.6], 1.9).paint(c, { s: 1 });
  } else {
    g.tube([7, -3, 14, -5, 15, -12 - f * 3, 12 + f * 4, -17], 2, 1.6).paint(c, { s: 1 });
    g.blob([-7, 0, -8, -9, -3, -15, 4, -15, 9, -8, 8, 0]).paint(c, { s: 3 }).ell(0, -5, 4, 5).paint(R.cream[1], NONE);
    g.poly([-8, -22, -8, -29, -2, -25]).poly([8, -22, 8, -29, 2, -25]).ell(0, -19, 9, 7.4).paint(c, { s: 3 });
    g.ell(-3.6, -19, 1.6, 2.2).ell(3.6, -19, 1.6, 2.2).paint(INK, NONE).dot(-4, -21, WHITE).dot(3, -21, WHITE).ell(0, -16, 1, 0.8).paint(R.pink[0], NONE);
    for (const x of [-1, 1]) g.line([x * 5, -15, x * 11, -16], R.white[0], 0.3);
  }
});

export const zed = (k) => bakeText('Z', WHITE, k);
const bakeText = (s, c, k) => sprite(`txt${s}|${c}|${k}`, textWidth(s, k) + 4, 12 * k, 1, 2 * k, (g) => text(g, s, 1, 2 * k, c, { k, sh: R.navy[0] }));
