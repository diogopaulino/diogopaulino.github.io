/* ==========================================================================
   Ravi 1·2·3 — cenários
   --------------------------------------------------------------------------
   Cada lugar é pintado uma vez, quando a cena abre atrás da cortina preta, e
   fica guardado. A rua e o mercado são faixas que se repetem: rolar o mundo
   custa duas cópias por faixa.
   ========================================================================== */

import { Pix, R, HUE, INK, WHITE, W, H, hex, mix, dith, noise, sprite, digit, tile, text, textMid } from './pix.js';
import { star, GUESTS } from './cast.js';
import { TOYS, FOODS } from './props.js';

const NONE = { o: null };
const FLAT = { o: null, s: 0 };
const CLIP = { o: null, clip: true };

/* --------------------------------------------------------------------------
   Texturas
   -------------------------------------------------------------------------- */

const bricks = (g, x, y, w, h, c, bw = 14, bh = 7) => g.tex(x, y, w, h, (i, j) => {
  const r = Math.floor(j / bh), k = i + (r & 1 ? bw >> 1 : 0), q = Math.floor(k / bw);
  const u = ((k % bw) + bw) % bw, v = j % bh;
  if (!v || !u) return c[0];
  if (v === 1 && u < bw - 1) return mix(c[1], c[2], 0.5, i, j);
  return noise(q, r) < 0.18 ? mix(c[1], c[0], 0.5, i, j) : noise(i, j) < 0.05 ? c[0] : c[1];
});

const planks = (g, x, y, w, h, c, ph = 9) => g.tex(x, y, w, h, (i, j) => {
  const r = Math.floor((j - y) / ph), v = (j - y) % ph;
  const seam = Math.floor(noise(r, 7) * 90);
  if (!v || (i + seam) % 90 === 0) return c[0];
  if (v === 1) return c[2];
  return noise((i + r * 31) >> 4, j) < 0.2 ? mix(c[1], c[0], 0.5, i, j) : c[1];
});

const tiles = (g, x, y, w, h, a, b, vx, vy) => g.tex(x, y, w, h, (i, j) => {
  // Piso xadrez em perspectiva, com ponto de fuga em (vx, vy)
  const d = 60 / (j - vy), u = Math.floor((i - vx) * d * 0.045 + 100), v = Math.floor(d * 7);
  return (u + v) & 1 ? a : b;
});

const SKY = ['#2f86e0', '#56aef2', '#8cd4ff', '#d2f2ff'].map(hex);
const sky = (g, h, cs = SKY) => g.tex(0, 0, W, h, (i, j) => {
  const t = (j / h) * (cs.length - 1), k = Math.min(cs.length - 2, Math.floor(t));
  return mix(cs[k], cs[k + 1], t - k, i, j);
});

const cloud = (g, x, y, k = 1) => g.ell(x, y, 13 * k, 5 * k).ell(x - 7 * k, y - 4 * k, 7 * k).ell(x + 3 * k, y - 7 * k, 8 * k).ell(x + 11 * k, y - 2 * k, 6 * k).paint(R.white, { o: null, s: 3 });

/** Copa em três camadas de folhas: escuro atrás, luz no alto à esquerda. */
function leaves(g, x, y, rx, ry, c = R.leaf, k = 0) {
  g.ell(x, y, rx, ry);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + k;
    g.ell(x + Math.cos(a) * rx * 0.78, y + Math.sin(a) * ry * 0.74, rx * 0.34, ry * 0.36);
  }
  g.paint(c[0], { o: INK });
  const n = Math.round(rx * ry * 0.09);
  for (const [tone, sx, sy, m] of [[c[1], -0.06, -0.08, n], [c[2], -0.26, -0.34, n >> 1]]) {
    for (let i = 0; i < m; i++) {
      const a = noise(i, k, 3) * 6.28, d = Math.sqrt(noise(i, k, 5)) * 0.9;
      const px = x + rx * (sx + Math.cos(a) * d * (tone === c[2] ? 0.6 : 1)), py = y + ry * (sy + Math.sin(a) * d * (tone === c[2] ? 0.5 : 0.95));
      g.ell(px, py, 2.4 + noise(i, 1, k) * 1.8, 1.5 + noise(i, 2, k));
    }
    g.paint(tone, CLIP);
  }
}

const trunk = (g, x, y0, y1, r) => {
  g.tube([x, y0, x - 1, (y0 + y1) / 2, x, y1], r, r * 1.3).tube([x, (y0 + y1) / 2, x - r * 3.4, y0 - 2], r * 0.6).tube([x, (y0 + y1) / 2 - 3, x + r * 3.4, y0 - 3], r * 0.6).paint(R.dark, { s: 2 });
};

const grass = (g, x, y, w, h, c = R.green) => g.tex(x, y, w, h, (i, j) => {
  const n = noise(i >> 1, j, 2);
  return n < 0.07 ? c[2] : n > 0.9 ? c[0] : c[1];
});

const flower = (g, x, y, c) => {
  g.line([x, y, x, y + 5], R.leaf[0], 0.4);
  for (const [a, b] of [[-1.6, 0], [1.6, 0], [0, -1.6], [0, 1.6]]) g.ell(x + a, y + b, 1.2);
  g.paint(c[1], NONE).dot(x, y, R.yellow[2]);
};

/** Escurece o desenho; `light(x, y)` 0..1 preserva as áreas iluminadas. */
function night(g, light) {
  const out = new Pix(g.w, g.h);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const v = g.d[y * g.w + x], l = light(x, y), q = l > dith(x, y) ? 1 : 0;
      const m = q ? 1 : l > dith(x + 2, y + 1) - 0.35 ? 0.72 : 0.44, b = q ? 1 : m + 0.2;
      out.d[y * g.w + x] = ((255 << 24) | (Math.min(255, ((v >> 16) & 255) * b + (q ? 0 : 14)) << 16) | ((((v >> 8) & 255) * m) << 8) | ((v & 255) * m)) >>> 0;
    }
  }
  return out;
}

/* --------------------------------------------------------------------------
   Casa
   -------------------------------------------------------------------------- */

const wallpaper = (g, x, y, w, h, a, b, c) => g.tex(x, y, w, h, (i, j) => {
  const u = i % 16, v = j % 14;
  if (u < 1) return c;
  if (u === 8 && (v === 3 || v === 5)) return c;
  if ((u === 7 || u === 9) && v === 4) return c;
  return u < 8 ? a : b;
});
const PAPER = ['#fff0c8', '#fbe2ac', '#eebc7c'].map(hex);

const frame = (g, x, y, w, h) => {
  g.rect(x - 3, y - 3, w + 6, h + 6).paint(R.gold, { s: 2 });
  g.rect(x, y, w, h).paint(R.cyan[1], { s: 0 });
};

const room = (dark) => () => {
  const g = new Pix(W, H);
  wallpaper(g, 0, 0, W, 138, ...PAPER);
  g.tex(0, 128, W, 10, (x, y) => (y === 128 ? R.wood[2] : y === 137 ? R.wood[0] : R.wood[1]));
  planks(g, 0, 138, W, 62, R.wood, 11);
  g.tex(0, 138, W, 3, (x, y) => mix(R.wood[1], R.wood[0], (141 - y) / 3, x, y));

  // Passagem para a cozinha
  g.tex(0, 0, 50, 138, (x, y) => (y > 84 ? (y % 9 && (x + (y > 110 ? 5 : 0)) % 11 ? R.yellow[1] : R.yellow[0]) : (x % 9 < 1 ? R.cyan[1] : R.cyan[2])));
  tiles(g, 0, 138, 50, 62, WHITE, R.navy[1], 25, 92);
  g.rect(-2, 88, 34, 50).paint(R.wood, { s: 3 }).rect(-2, 84, 38, 6).paint(R.white, { s: 2 });
  for (const y of [100, 118]) g.rect(4, y, 22, 13).paint(R.wood, { s: 1 }).ell(15, y + 6, 1.6).paint(R.gold, { s: 0 });
  g.rect(-2, 26, 30, 40).paint(R.wood, { s: 3 }).ell(22, 48, 1.6).paint(R.gold, { s: 0 });
  g.rect(48, -4, 7, 146).paint(R.white, { s: 2 });

  // Janela
  g.rect(158, 26, 52, 52).paint(R.white, { s: 3 });
  g.tex(163, 31, 42, 42, (x, y) => (dark ? mix(R.navy[0], R.navy[1], (y - 31) / 42, x, y) : mix(SKY[1], SKY[3], (y - 31) / 42, x, y)));
  if (dark) {
    g.ell(193, 43, 6.4).paint(R.yellow[2], NONE).ell(196, 41, 5.4).paint(R.navy[0], NONE);
    for (const [x, y] of [[168, 36], [176, 48], [182, 35], [170, 58], [199, 62]]) g.dot(x, y, WHITE);
  } else {
    cloud(g, 178, 46, 0.6);
    g.ell(168, 74, 12, 8).ell(198, 75, 13, 9).paint(R.leaf[1], CLIP);
  }
  g.rect(183, 30, 2.6, 44).rect(162, 51, 44, 2.6).paint(R.white, { s: 0, o: null });
  g.rect(158, 26, 52, 5).rect(158, 73, 52, 5).rect(158, 26, 5, 52).rect(205, 26, 5, 52).paint(R.white, { s: 1 });
  for (const k of [-1, 1]) g.blob([184 + k * 32, 20, 184 + k * 13, 20, 184 + k * 18, 46, 184 + k * 27, 66, 184 + k * 35, 64]).paint(R.red, { s: 3, f: (x, y, c) => (x % 5 === 0 && c === R.red[1] ? R.red[0] : c) });
  g.rect(147, 17, 74, 4).paint(R.gold, { s: 1 });
  g.rect(154, 78, 60, 5).paint(R.wood, { s: 2 });

  // Quadros na parede
  frame(g, 64, 38, 24, 18);
  g.poly([64, 56, 71, 44, 77, 51, 81, 46, 88, 56]).paint(R.leaf[1], CLIP).ell(82, 42, 2).paint(R.yellow[1], NONE);

  // Televisão sobre o móvel
  g.rect(226, 122, 46, 32).paint(R.wood, { s: 3 }).rect(230, 128, 18, 20).rect(250, 128, 18, 20).paint(R.wood, { s: 1 });
  g.line([242, 92, 230, 70], INK, 0.7).line([252, 92, 268, 68], INK, 0.7).ell(230, 70, 1.6).ell(268, 68, 1.6).paint(R.red[1], { s: 0 });
  g.rrect(224, 90, 50, 34, 4).paint(R.dark, { s: 3 }).rrect(228, 94, 33, 26, 5).paint(R.slate, { s: 0, f: (x, y, c) => (x + y < 336 ? R.slate[2] : c) });
  g.ell(267, 100, 2.4).ell(267, 108, 2.4).paint(R.gold, { s: 0 }).rect(264, 113, 7, 1).rect(264, 116, 7, 1).paint(R.dark[2], NONE);

  // Porta da rua, em perspectiva
  g.poly([286, 44, 322, 26, 322, 192, 286, 160]).paint(R.white, { s: 2 });
  g.poly([290, 49, 322, 33, 322, 188, 290, 161]).paint(R.wood, { s: 4 });
  g.poly([296, 60, 316, 51, 316, 98, 296, 102]).poly([296, 112, 316, 110, 316, 172, 296, 156]).paint(R.wood, { s: 2 });
  g.ell(294, 108, 2.6).paint(R.gold, { s: 1 });

  // Luminária e tapete
  g.line([122, 0, 122, 9], INK, 0.7).poly([116, 9, 128, 9, 137, 20, 107, 20]).ell(122, 20, 15, 3).paint(R.teal, { s: 3 });
  g.ell(136, 176, 88, 19).paint(R.red, { s: 3 }).ell(136, 176, 74, 15).paint(R.yellow[1], NONE).ell(136, 176, 64, 12.6).paint(R.red[1], NONE).ell(136, 176, 38, 7).paint(R.yellow[1], NONE).ell(136, 176, 28, 5).paint(R.orange[1], NONE);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.283;
    g.dot(136 + Math.cos(a) * 81, 176 + Math.sin(a) * 17, R.yellow[2]);
  }
  if (!dark) return g;
  return night(g, (x, y) => Math.max(1.35 - Math.hypot(x - 122, (y - 122) * 1.15) / 78, 0.8 - Math.hypot(x - 184, y - 60) / 60));
};

/** Poltrona: fundo (encosto) e frente (braço). Origem: chão, centro. */
export const chair = (part) => sprite(`chair${part}`, 90, 96, 44, 90, (g) => {
  if (part === 'back') {
    g.blob([-30, -36, -34, -74, -20, -86, 6, -84, 15, -70, 11, -32]).paint(R.red, { s: 4 });
    for (const [x, y] of [[-19, -70], [-4, -70], [-16, -54], [0, -54]]) g.ell(x, y, 1.3).paint(R.red[0], NONE).line([x - 4, y - 4, x, y, x + 4, y - 4], R.red[0], 0.35);
    g.blob([-28, -30, 24, -30, 27, -20, 24, -4, -26, -4]).paint(R.red, { s: 4 });
    g.rrect(-18, -34, 42, 11, 4).paint(R.orange, { s: 2 });
  } else {
    g.blob([-28, -14, -27, -26, -17, -29, 4, -27, 9, -21, 8, -4, -26, -4]).paint(R.red, { s: 4 });
    g.ell(3, -21, 6, 7).paint(R.red, { s: 3 }).ell(3, -21, 2.6, 3.4).paint(R.red[0], NONE);
    for (const x of [-22, 2]) g.rect(x, -4, 5, 4).paint(R.dark, { s: 0 });
  }
});

/** Cacto com olhos: pisca, dança na festa. */
export const cactus = (f, hat) => sprite(`cactus${f}|${hat ? 1 : 0}`, 40, 66, 20, 60, (g) => {
  const s = [-2, 0, 2, 0][f] || 0;
  g.tube([0, -14, s * 0.4, -26, s, -40], 7, 7.4).tube([-6, -22, -13, -25, -13, -33], 3.2).tube([6, -26, 13, -28, 13 + s * 0.4, -37], 3.2).paint(R.green, { s: 3 });
  for (const [x, y] of [[-4, -19], [4, -22], [-4, -41], [4, -44], [-13, -30], [13, -33]]) g.dot(x + (y < -38 ? s : 0), y, R.cream[2]);
  for (const k of [-3.4, 3.4]) g.ell(s + k, -34, 2.2, 3).paint(WHITE, NONE).ell(s + k + 0.4, f === 3 ? -31.6 : -33.6, 1.2, f === 3 ? 0.6 : 1.8).paint(INK, NONE);
  g.line([s - 2.4, -28.6, s, -27.2, s + 2.4, -28.6], INK, 0.5);
  if (hat) g.poly([s - 5, -46, s + 5, -46, s, -58]).paint(R.pink, { s: 2 }).ell(s, -58, 1.8).paint(R.white, { s: 0 });
  else g.ell(s, -48, 2.4).ell(s - 3, -47, 2).ell(s + 3, -47, 2).paint(R.pink, { s: 0 });
  g.poly([-10, -15, 10, -15, 7, 0, -7, 0]).paint(R.orange, { s: 3 }).rect(-11, -18, 22, 5).paint(R.orange, { s: 2 });
});

/** Quarto do Ravi: céu na parede, janela, cama e a arara das fantasias. */
const bedroom = () => {
  const g = new Pix(W, H);
  g.tex(0, 0, W, 140, (x, y) => ((x + (y % 40 > 19 ? 20 : 0)) % 40 === 6 && y % 20 === 9 ? R.yellow[1] : y > 96 ? (x % 10 ? R.cyan[1] : R.cyan[0]) : mix(R.cyan[2], WHITE, 0.4 - y / 240, x, y)));
  for (let r = 0; r < 5; r++) for (let q = 0; q < 9; q++) {
    const x = 6 + q * 40 + (r & 1 ? 20 : 0), y = 9 + r * 20;
    if (r < 4) g.dot(x - 1, y, R.yellow[2]).dot(x + 1, y, R.yellow[2]).dot(x, y - 1, R.yellow[2]).dot(x, y + 1, R.yellow[2]);
  }
  g.rect(-2, 93, W + 4, 5).paint(R.white, { s: 2 }).rect(-2, 134, W + 4, 6).paint(R.white, { s: 2 });
  planks(g, 0, 140, W, 60, R.wood, 11);
  // Janela
  g.rect(14, 22, 54, 54).paint(R.white, { s: 3 });
  g.tex(19, 27, 44, 44, (x, y) => mix(SKY[1], SKY[3], (y - 27) / 44, x, y));
  cloud(g, 38, 46, 0.7);
  g.ell(26, 71, 13, 9).ell(56, 72, 13, 10).paint(R.leaf[1], CLIP);
  g.rect(40, 26, 2.4, 46).rect(18, 47, 46, 2.4).paint(R.white, FLAT);
  g.rect(14, 71, 54, 5).rect(14, 22, 54, 5).rect(14, 22, 5, 54).rect(63, 22, 5, 54).paint(R.white, { s: 1 });
  for (const k of [-1, 1]) g.blob([41 + k * 34, 16, 41 + k * 14, 16, 41 + k * 20, 42, 41 + k * 28, 64, 41 + k * 37, 62]).paint(R.blue, { s: 3 });
  g.rect(3, 13, 76, 4).paint(R.gold, { s: 1 });
  // Tapete
  g.ell(150, 180, 130, 17).paint(R.navy, { s: 3 }).ell(150, 180, 118, 13.6).paint(R.blue[1], NONE).ell(150, 180, 108, 11).paint(R.navy[1], NONE);
  for (let i = 0; i < 9; i++) star(g, 58 + i * 23, 180 + (i & 1 ? 4 : -4), 3.4, R.yellow);
  // Arara
  g.ell(202, 150, 116, 5).paint(R.wood[0], NONE);
  for (const x of [92, 308]) g.rect(x - 2, 36, 5, 112).paint(R.gold, { s: 2 }).rrect(x - 9, 146, 19, 5, 2).paint(R.gold, { s: 1 }).ell(x + 0.5, 35, 4).paint(R.red, { s: 1 });
  g.rect(88, 40, 224, 4).paint(R.gold, { s: 1 });
  return g;
};

const kitchen = () => {
  const g = new Pix(W, H);
  g.tex(0, 0, W, 90, (x, y) => (x % 18 < 9 ? R.cyan[2] : ((x + y) & 1 ? R.cyan[2] : R.white[1])));
  g.tex(0, 90, W, 48, (x, y) => (x % 12 && (y - 90) % 12 ? ((x + y) % 12 === 3 ? R.yellow[2] : R.yellow[1]) : R.yellow[0]));
  g.rect(-2, 86, W + 4, 5).paint(R.white, { s: 2 });
  tiles(g, 0, 138, W, 62, WHITE, R.navy[1], 160, 92);
  // Janela
  g.rect(76, 22, 46, 42).paint(R.white, { s: 2 });
  g.tex(81, 27, 36, 32, (x, y) => mix(SKY[1], SKY[3], (y - 27) / 32, x, y));
  g.ell(88, 60, 9, 7).ell(108, 60, 11, 8).paint(R.leaf[1], CLIP).rect(98, 26, 2, 34).rect(80, 42, 38, 2).paint(R.white[1], NONE);
  g.rect(76, 59, 46, 5).paint(R.white, { s: 1 });
  for (const k of [-1, 1]) g.blob([99 + k * 30, 16, 99 + k * 6, 16, 99 + k * 13, 34, 99 + k * 27, 52, 99 + k * 31, 50]).paint(R.red, { s: 2, f: (x, y, c) => ((x >> 2) + (y >> 2)) & 1 && c === R.red[1] ? R.red[2] : c });
  // Panelas
  g.rect(16, 40, 44, 4).paint(R.wood, { s: 1 });
  for (const [x, r] of [[24, 6], [38, 8], [52, 5]]) g.line([x, 43, x, 52], R.grey[0], 0.7).ell(x, 52 + r, r).paint(R.steel, { s: 2 });
  // Armário, fogão e pia
  g.rect(222, 22, 78, 46).paint(R.wood, { s: 3 }).rect(228, 28, 31, 34).rect(263, 28, 31, 34).paint(R.wood, { s: 2 }).ell(255, 46, 1.8).ell(267, 46, 1.8).paint(R.gold, { s: 0 });
  g.rect(196, 94, 44, 58).paint(R.white, { s: 3 }).rrect(202, 112, 32, 28, 3).paint(R.slate, { s: 0 }).rect(202, 106, 32, 3).paint(R.grey, { s: 0 });
  for (const x of [203, 212, 221, 230]) g.ell(x, 100, 1.6).paint(R.red, { s: 0 });
  g.rect(206, 88, 24, 5).paint(R.black, { s: 0 }).ell(218, 82, 9, 6).paint(R.red, { s: 2 }).ell(218, 76, 1.8).paint(R.gold, { s: 0 });
  g.rect(244, 100, 82, 52).paint(R.wood, { s: 3 }).rect(242, 94, 84, 7).paint(R.white, { s: 2 });
  for (const x of [250, 278]) g.rect(x, 108, 24, 38).paint(R.wood, { s: 2 }).ell(x + 20, 126, 1.6).paint(R.gold, { s: 0 });
  g.tube([284, 94, 284, 82, 292, 80, 295, 86], 1.6).paint(R.grey, { s: 0 });
  return g;
};

/** Geladeira. Origem: chão, centro. */
export const fridge = (open) => sprite(`fridge${open ? 1 : 0}`, 100, 120, 60, 114, (g) => {
  g.rrect(-20, -106, 44, 104, 5).paint(R.white, { s: 4 });
  if (!open) {
    g.line([-20, -72, 24, -72], R.white[0], 0.7).rect(17, -94, 3, 14).rect(17, -64, 3, 24).paint(R.grey, { s: 1 });
    for (const [x, y, c] of [[-10, -60, R.red], [-2, -52, R.yellow], [-12, -46, R.blue]]) g.rect(x, y, 6, 6).paint(c, { s: 0 });
    return;
  }
  g.rect(-16, -102, 36, 92).paint(R.cyan[2], { s: 0 });
  for (const y of [-80, -58, -36]) g.rect(-16, y, 36, 2).paint(R.cyan, { s: 0 });
  g.poly([-20, -106, -54, -98, -54, 6, -20, -2]).paint(R.white, { s: 3 });
  for (const y of [-72, -44]) g.poly([-24, y, -50, y + 5, -50, y + 11, -24, y + 6]).paint(R.cyan, { s: 1 });
});

/** Faixa de aniversário. */
export const banner = () => sprite('banner', 190, 52, 95, 4, (g) => {
  g.poly([-88, 2, -40, 13, 0, 16, 40, 13, 88, 2, 88, 22, 40, 33, 0, 36, -40, 33, -88, 22]).paint(R.yellow, { s: 3 });
  const s = 'PARABÉNS!', cs = [R.red, R.blue, R.leaf, R.purple, R.red, R.blue, R.leaf, R.purple, R.red];
  [...s].forEach((c, i) => {
    const x = -72 + i * 17, y = 21 - Math.abs(x + 4) * 0.13;
    text(g, c, 95 + x, Math.round(4 + y - 3), cs[i][0], { k: 2, bold: false });
  });
  for (const k of [-1, 1]) g.blob([k * 88, 6, k * 92, 24, k * 87, 40, k * 82, 24]).paint(R.pink, { s: 1 });
});

/* --------------------------------------------------------------------------
   Rua
   -------------------------------------------------------------------------- */

export const GROUND = 158;
export const ROAD = 190;

const PLACES = {
  bedroom,
  room: room(false), roomNight: room(true), kitchen,

  sky: () => {
    const g = new Pix(W, H);
    sky(g, 96);
    cloud(g, 42, 24); cloud(g, 150, 15, 0.7); cloud(g, 262, 27, 1.1);
    g.tex(0, 96, W, H - 96, R.leaf[1]);
    return g;
  },

  trees: () => {
    // Desenha com sobra e dobra as bordas: a faixa emenda sozinha.
    const g = new Pix(W, 118), big = new Pix(W + 120, 118, 60, 0);
    for (let i = 0; i < 8; i++) leaves(big, i * 40 + 18, 62, 27, 19, [R.leaf[0], hex('#1a7a44'), R.leaf[1]], i);
    grass(big, 0, 78, W + 120, 40, R.leaf);
    const spots = [[4, 40, 27], [60, 48, 24], [112, 38, 28], [168, 47, 25], [222, 40, 27], [276, 47, 25]];
    for (const [x, y, r] of spots) trunk(big, x, y + 14, 94, 3.4);
    for (const [x, y, r] of [...spots, [324, 40, 27]]) if (x < 320) leaves(big, x, y, r, r * 0.74, R.green, x);
    for (let y = 0; y < 118; y++) for (let x = 0; x < W + 120; x++) {
      const v = big.d[y * (W + 120) + x], t = ((x - 60) % W + W) % W;
      if (v && (x >= 60 && x < 60 + W ? !g.d[y * W + t] || (x - 60 > 40 && x - 60 < 280) : !g.d[y * W + t] || v !== R.leaf[1])) g.d[y * W + t] = v;
    }
    return g;
  },

  near: () => {
    const g = new Pix(W, H);
    grass(g, 0, 112, W, 18);
    for (let i = 0; i < 16; i++) flower(g, 10 + i * 20 + (noise(i, 1) * 8 | 0), 118 + (noise(i, 2) * 6 | 0), [R.pink, R.yellow, R.white, R.orange][i & 3]);
    for (const y of [103, 114]) g.tex(0, y, W, 5, (x, j) => (j === y || j === y + 4 ? INK : j === y + 1 ? R.white[2] : j === y + 3 ? R.white[0] : R.white[1]));
    for (let x = 6; x < W; x += 20) g.poly([x, 126, x, 99, x + 4, 94, x + 8, 99, x + 8, 126]).paint(R.white, { s: 2 });
    // Calçadão de ondas
    g.tex(0, 130, W, 32, (x, y) => {
      const t = Math.sin((x / 40) * Math.PI) * 5 + (y - 130) * 1.2;
      const c = ((Math.floor(t / 7) % 2) + 2) % 2 ? R.steel : R.white;
      return noise(x >> 1, y >> 1, 4) < 0.16 ? c[0] : c === R.white ? hex('#e6e4e6') : c[1];
    });
    g.tex(0, 130, W, 1, INK);
    g.tex(0, 162, W, 5, (x, y) => (y === 162 ? R.white[2] : y === 166 ? INK : x % 40 === 0 ? R.grey[0] : R.grey[1]));
    g.tex(0, 167, W, 33, (x, y) => {
      const n = noise(x, y, 6);
      return y < 170 ? mix(R.road[0], R.road[1], (y - 167) / 3, x, y) : n < 0.06 ? R.road[2] : n > 0.93 ? R.road[0] : R.road[1];
    });
    g.tex(0, 182, W, 3, (x, y) => (x % 40 < 22 ? (y === 184 ? R.yellow[0] : R.yellow[1]) : 0));
    return g;
  },

  /* ------------------------------------------------------------- fábrica */
  store: () => {
    const g = new Pix(W, H);
    bricks(g, 0, 0, W, 140, R.brick);
    g.tex(0, 140, W, 60, (x, y) => (y < 143 ? INK : (y - 143) % 19 && (x + (y - 143) * 0.8 | 0) % 46 ? (noise(x, y) < 0.05 ? R.steel[2] : R.steel[1]) : R.steel[0]));
    g.tex(0, 132, W, 8, (x, y) => (y === 132 ? R.steel[2] : R.steel[0]));
    // Canos
    g.tube([-6, 16, 52, 16, 52, 40, 84, 40], 7).paint(R.grey, { s: 4 }).rect(18, 7, 6, 18).rect(43, 24, 18, 6).paint(R.grey, { s: 2 });
    g.tube([300, -6, 300, 64, 270, 64, 270, 108], 6).paint(R.teal, { s: 3 }).rect(292, 28, 16, 6).rect(262, 80, 16, 6).paint(R.teal, { s: 2 });
    g.ell(270, 114, 13, 16).paint(R.gold, { s: 4 }).ell(270, 112, 7).paint(R.white, { s: 0 }).line([270, 112, 274, 107], R.red[1], 0.7);
    // Janela alta
    g.rrect(12, 52, 40, 30, 3).paint(R.steel, { s: 2 });
    g.tex(16, 56, 32, 22, (x, y) => mix(SKY[1], SKY[3], (y - 56) / 22, x, y)).rect(31, 55, 2, 24).rect(15, 66, 34, 2).paint(R.steel[1], NONE);
    // Caixas empilhadas
    for (const [x, y, k] of [[16, 150, 1], [42, 152, 1], [28, 128, 1]]) {
      g.rect(x - 12, y - 22, 25, 22).paint(R.wood, { s: 3 }).line([x - 11, y - 21, x + 12, y - 1], R.wood[0], 0.8).line([x + 12, y - 21, x - 11, y - 1], R.wood[0], 0.8);
    }
    return g;
  },

  machine: () => {
    const g = new Pix(W, H);
    bricks(g, 0, 0, W, 108, R.brick);
    g.tex(0, 104, W, 96, (x, y) => (y < 108 ? INK : mix(R.slate[0], R.slate[1], (y - 108) / 60, x, y)));
    g.tex(0, 166, W, 34, (x, y) => (y < 168 ? INK : (y - 168) % 16 && (x + y) % 40 ? R.steel[1] : R.steel[0]));
    // Tubulação da esquerda
    g.tube([22, -6, 22, 62, 52, 80], 8).paint(R.grey, { s: 4 }).rect(12, 22, 20, 7).paint(R.grey, { s: 2 }).ell(48, 34, 8).paint(R.white, { s: 0 }).line([48, 34, 52, 30], R.red[1], 0.7);
    // Corpo
    g.poly([58, 56, 300, 56, 318, 76, 318, 104, 46, 104, 46, 70]).paint(R.purple, { s: 4 });
    g.rect(46, 72, 274, 4).paint(R.purple[2], CLIP);
    g.rrect(100, 6, 62, 52, 7).paint(R.steel, { s: 4 }).rrect(105, 11, 52, 31, 5).paint(R.cyan, { s: 3 });
    g.rrect(110, 45, 42, 9, 2).paint(R.white, { s: 0 });
    for (let x = 116; x < 152; x += 6) g.line([x, 45, x, 54], INK, 0.3);
    // Foguete-caldeira, sino e canos dourados
    g.blob([80, 14, 92, 26, 92, 54, 68, 54, 68, 26]).paint(R.red, { s: 4 }).ell(80, 34, 6).paint(R.yellow, { s: 1 }).line([80, 34, 83, 30], INK, 0.6);
    g.tube([186, 58, 186, 46], 2.4).paint(R.grey, { s: 1 }).ell(186, 34, 13).paint(R.gold, { s: 3 }).ell(186, 34, 4).paint(R.gold, { s: 1 });
    for (const x of [230, 252, 274]) g.tube([x, 56, x, 30], 3).paint(R.gold, { s: 2 }).rect(x - 6, 50, 12, 6).paint(R.steel, { s: 1 });
    // Painel: as teclas vêm de keypad()
    g.rect(56, 78, 252, 24).paint(R.navy, { s: 0 });
    g.rect(284, 80, 23, 20).paint(R.leaf, { s: 2 });
    g.push().tr(295.5, 98).sc(0.55);
    g.rect(-12, -18, 24, 18).rect(-13, -23, 26, 6).paint(R.red, { s: 2 }).rect(-2.6, -23, 5, 23).paint(R.yellow[1], NONE).blob([0, -23, -9, -30, -11, -25]).blob([0, -23, 9, -30, 11, -25]).paint(R.yellow, { s: 0 });
    g.pop();
    // Esteira e moedor
    for (const x of [92, 190, 290]) g.rect(x, 160, 5, 30).paint(R.grey, { s: 1 });
    g.rrect(70, 150, 252, 13, 6).paint(R.black, { s: 3 });
    for (const x of [84, 136, 188, 240, 292]) g.ell(x, 157, 4).paint(R.grey, { s: 1 });
    g.poly([54, 118, 92, 118, 82, 130, 64, 130]).ell(73, 118, 19, 4).paint(R.steel, { s: 3 }).ell(73, 118, 15, 2.6).paint(INK, NONE);
    g.rrect(56, 129, 34, 38, 4).paint(R.orange, { s: 4 }).ell(73, 147, 10).paint(R.dark, { s: 0 });
    g.rect(60, 167, 5, 22).rect(81, 167, 5, 22).paint(R.grey, { s: 1 });
    return g;
  },

  /* ------------------------------------------------------------- mercado */
  aisle: () => {
    const g = new Pix(W, H);
    g.tex(0, 0, W, 78, (x, y) => (y > 72 ? R.steel[0] : R.slate[1]));
    const cs = [R.red, R.yellow, R.green, R.cyan, R.pink, R.orange, R.purple, R.blue, R.cream];
    for (let s = 0; s < 4; s++) {
      g.rect(s * 80, 2, 78, 72).paint(R.steel, { s: 0 });
      for (let r = 0; r < 3; r++) {
        const y = 24 + r * 23;
        g.tex(s * 80 + 2, y - 20, 74, 21, R.navy[0]);
        let x = s * 80 + 3, i = 0;
        while (x < s * 80 + 70) {
          const q = Math.floor(noise(s, r, 9 + (i >> 1)) * 9), w = 5 + Math.floor(noise(s + 5, r, i >> 1) * 4), h = 10 + Math.floor(noise(s, r + 4, i >> 1) * 8), c = cs[q];
          if (q % 3 === 0) g.ell(x + w / 2, y - h * 0.4, w / 2, h * 0.4).rect(x + w / 2 - 1, y - h, 2, 4).paint(c, { s: 1 });
          else g.rect(x, y - h, w - 1, h).paint(c, { s: 1 }).rect(x, y - h * 0.6, w - 1, 2).paint(WHITE, CLIP);
          x += w + 1;
          i++;
        }
        g.tex(s * 80 + 1, y, 76, 2, (a, b) => (b === y ? R.grey[2] : R.grey[0]));
      }
    }
    g.tex(0, 78, W, H - 78, (x, y) => {
      const d = (y - 58), r = Math.floor(260 / d * 1.4), u = Math.floor((x + W * 4) / 40);
      const line = Math.floor(260 / (d - 1) * 1.4) !== r;
      return line || x % 40 === 0 ? R.grey[0] : (u + r) & 1 ? R.white[1] : hex('#dfe6f2');
    });
    g.tex(0, 78, W, 3, (x, y) => (y === 78 ? INK : R.grey[0]));
    return g;
  },

  /* ------------------------------------------------------------ correios */
  post: () => {
    const g = new Pix(W, H);
    g.stamp(paint('sky'), 0, 0).stamp(paint('trees'), 0, 12).stamp(paint('near'), 0, 0);
    g.tex(0, 0, 214, 130, (x, y) => (y % 9 === 0 ? R.red[0] : y % 9 === 1 ? R.red[2] : noise(x >> 3, y) < 0.08 ? mix(R.red[1], R.red[0], 0.5, x, y) : R.red[1]));
    g.rect(212, -2, 7, 134).paint(R.white, { s: 2 }).rect(-2, 122, 218, 9).paint(R.steel, { s: 2 });
    // Porta
    g.rect(6, 26, 50, 105).paint(R.white, { s: 2 }).rect(11, 31, 40, 100).paint(R.teal, { s: 4 }).rrect(18, 40, 26, 30, 3).paint(R.cyan, { s: 3 }).rect(18, 80, 26, 40).paint(R.teal, { s: 2 }).ell(46, 84, 2.4).paint(R.gold, { s: 1 });
    // Guichê com toldo
    g.rect(78, 40, 94, 48).paint(R.white, { s: 2 }).rect(83, 45, 84, 38).paint(R.wood, { s: 0 });
    for (let y = 47; y < 82; y += 5) g.tex(84, y, 82, 3, (x, j) => (j === y ? R.yellow[2] : R.yellow[1]));
    for (let i = 0; i < 8; i++) g.poly([72 + i * 13.4, 22, 85.4 + i * 13.4, 22, 85.4 + i * 13.4, 40, 78.7 + i * 13.4, 45, 72 + i * 13.4, 40]).paint(i & 1 ? R.white : R.blue, { s: 2 });
    g.rect(74, 86, 102, 5).paint(R.wood, { s: 2 });
    // Cartazes
    g.rect(66, 97, 30, 22).paint(R.cream, { s: 1 }).line([70, 102, 91, 102], R.grey[0], 0.5).line([70, 106, 91, 106], R.grey[0], 0.5).line([70, 110, 84, 110], R.grey[0], 0.5);
    g.rect(110, 97, 26, 22).paint(R.cream, { s: 1 });
    star(g, 123, 108, 7, R.yellow, INK);
    g.rect(60, 4, 126, 15).paint(R.navy, { s: 2 });
    textMid(g, 'CORREIO', 123, 8, R.yellow[2]);
    return g;
  },

  map,

  /* --------------------------------------------------------------- lanche */
  lunch: () => {
    const g = new Pix(W, H);
    sky(g, 112);
    cloud(g, 52, 30, 1.2); cloud(g, 232, 22, 1); cloud(g, 292, 48, 0.8);
    for (let i = 0; i < 8; i++) leaves(g, i * 46, 92 + (i & 1) * 5, 32, 20, R.green, i + 40);
    for (let x = -6; x < W; x += 21) g.poly([x, 140, x, 84, x + 10, 77, x + 20, 84, x + 20, 140]).paint(R.wood, { s: 3 });
    // Bandeirinhas
    const at = (x) => 8 + 13 * Math.sin((x / W) * Math.PI);
    for (let x = 0; x < W; x += 4) g.line([x, at(x), x + 4, at(x + 4)], R.white[0], 0.5);
    [R.red, R.yellow, R.blue, R.pink, R.green, R.orange, R.purple, R.cyan].forEach((c, i) => {
      const x = 18 + i * 40, y = at(x);
      g.poly([x - 8, y, x + 8, y, x + 8, y + 15, x, y + 10, x - 8, y + 15]).paint(c, { s: 2 });
    });
    return g;
  },
  table: () => {
    const g = new Pix(W, 78);
    g.tex(0, 0, W, 78, (x, y) => (y < 2 ? INK : y < 5 ? WHITE : (Math.floor((x + (x - 160) * y * 0.004) / 16) + Math.floor(y / 11)) & 1 ? R.red[1] : R.white[1]));
    return g;
  }
};

/** Pinta (sem guardar) um cenário; usado para compor outros e pelo pintor. */
export function paint(name) { return PLACES[name](); }

const baked = new Map();
/** Cenário pronto para copiar. Todos ficam guardados: 250 KB cada. */
export function place(name) {
  let c = baked.get(name);
  if (!c) baked.set(name, (c = paint(name).canvas()));
  return c;
}

/* Um cenário leva até 90 ms em celular simples: pintado no meio de uma cena,
   trava a animação. O pintor (pintor.js) faz todos em outra linha de execução,
   na ordem da história. Sem ele, cada um nasce aqui mesmo, como antes. */
const coming = new Set();
export function paintAhead() {
  const names = Object.keys(PLACES).filter((n) => !baked.has(n));
  const alone = () => coming.clear();
  try {
    const painter = new Worker(new URL('pintor.js', import.meta.url), { type: 'module' });
    names.forEach((n) => coming.add(n));
    painter.onmessage = ({ data: { name, w, h, d } }) => {
      coming.delete(name);
      if (!baked.has(name)) baked.set(name, new Pix(w, h, 0, 0, d).canvas());
      if (!coming.size) painter.terminate();
    };
    painter.onerror = alone;
    painter.postMessage(names);
  } catch (_) { alone(); }
}
/** Deixa um cenário pronto antes da cena, se o pintor não estiver com ele. */
export const placeSoon = (name) => { if (!coming.has(name)) place(name); };

/** Faixa que rola sem emenda. */
export function strip(ctx, name, scroll, y = 0) {
  const x = Math.round(((scroll % W) + W) % W), c = place(name);
  ctx.drawImage(c, -x, y);
  if (x) ctx.drawImage(c, W - x, y);
}

export const lamp = () => sprite('lamp', 40, 160, 20, 154, (g) => {
  g.rect(-2, -126, 4, 126).paint(R.leaf, { s: 1 }).rect(-5, -8, 10, 8).paint(R.leaf, { s: 2 });
  g.poly([-9, -128, 9, -128, 6, -142, -6, -142]).paint(R.yellow, { s: 2 }).poly([-10, -142, 10, -142, 0, -150]).rect(-10, -129, 20, 3).paint(R.leaf, { s: 1 });
});

/* Placas: três destinos e a festa. dir: lado da seta. */
const SIGNS = [
  { t: 'BRINQUEDOS', c: HUE[1], dir: 1, art: (g) => TOYS[0].art(g) },
  { t: 'MERCADO', c: HUE[2], dir: 1 },
  { t: 'CONVITES', c: HUE[3], dir: 1 },
  { t: 'FESTA!', c: HUE[4], dir: -1 }
];
export const sign = (i, done) => sprite(`sign${i}|${done ? 1 : 0}`, 132, 32, 66, 16, (g) => {
  const s = SIGNS[i], k = s.dir;
  g.poly([-k * 58, -11, k * 46, -11, k * 60, 0, k * 46, 11, -k * 58, 11]).paint(s.c, { s: 3 });
  const nx = k > 0 ? 30 : -46;
  if (!done) tile(g, i + 1, nx + 8, 0, 0.98);
  if (done) g.ell(-47, 0, 8).paint(R.green, { s: 1 }).line([-51, 0, -48, 3.4, -42, -4], WHITE, 1.1);
  else if (i === 0) { g.push().tr(-47, 8).sc(0.62); s.art(g); g.pop(); }
  else if (i === 1) { g.push().tr(-47, 6).sc(0.8); g.ell(-3, -6.6, 5, 6.4).ell(3, -6.6, 5, 6.4).paint(R.red, { s: 2 }).line([0, -12, 2, -16], R.dark[0], 0.8).ell(5, -15, 3, 1.6, -0.5).paint(R.green, { s: 0 }); g.pop(); }
  else if (i === 2) g.rect(-55, -5, 16, 11).paint(R.white, { s: 1 }).line([-55, -5, -47, 1, -39, -5], R.grey[0], 0.5);
  if (i === 3) star(g, 42, 0, 8, R.yellow, INK);
  textMid(g, s.t, 66 + (k > 0 ? -5 : 2), 13, WHITE, { sh: s.c[0], bold: s.t.length < 9 });
});
export const signpost = () => sprite('post', 20, 170, 10, 166, (g) => {
  g.rect(-4, -156, 8, 156).paint(R.wood, { s: 3 }).ell(0, -157, 6, 5).paint(R.gold, { s: 2 }).ell(0, -1, 9, 3).paint(R.leaf, { s: 1 });
});

/** Fachadas. Origem: canto de baixo à esquerda, na calçada. */
export const facade = (kind) => sprite(`facade${kind}`, 196, 150, 6, 146, (g) => {
  if (kind === 'toys') {
    g.rect(20, -146, 22, 40).rect(140, -146, 22, 40).paint(R.brick, { s: 3 }).rect(17, -146, 28, 6).rect(137, -146, 28, 6).paint(R.grey, { s: 2 });
    g.poly([0, -100, 28, -122, 28, -100, 62, -122, 62, -100, 96, -122, 96, -100, 130, -122, 130, -100, 164, -122, 164, -100, 184, -100, 184, 0, 0, 0]).paint(R.brick, { s: 3 });
    bricks(g, 7, 48, 182, 97, R.brick);
    g.rect(14, -92, 156, 20).paint(R.yellow, { s: 3 });
    textMid(g, 'FÁBRICA', 98, 60, R.red[0], { k: 1 });
    for (const [x, c] of [[28, R.red], [156, R.blue]]) star(g, x, -82, 7, c, INK);
    g.rect(62, -66, 60, 66).paint(R.white, { s: 2 });
    for (const x of [67, 93]) g.rect(x, -60, 24, 60).paint(R.leaf, { s: 3 }).rrect(x + 4, -54, 16, 20, 2).paint(R.cyan, { s: 2 });
    g.ell(89, -28, 1.8).ell(95, -28, 1.8).paint(R.gold, { s: 0 });
    for (const x of [16, 134]) g.rrect(x, -62, 36, 36, 3).paint(R.white, { s: 2 }).rect(x + 4, -58, 28, 28).paint(R.cyan[2], { s: 0 });
    for (const [x, i] of [[34, 0], [152, 5]]) {
      g.push().tr(x, -31);
      TOYS[i].art(g);
      g.pop();
    }
  } else if (kind === 'post') {
    g.poly([-6, -106, 92, -142, 190, -106]).paint(R.navy, { s: 4 });
    g.rect(0, -106, 184, 106).paint(R.red, { s: 3, f: (x, y, c) => (y % 9 === 0 ? R.red[0] : y % 9 === 1 ? R.red[2] : c) });
    g.rect(28, -102, 128, 19).paint(R.yellow, { s: 2 });
    textMid(g, 'CORREIO', 98, 51, R.navy[0]);
    g.rect(66, -68, 54, 68).paint(R.white, { s: 2 }).rect(71, -63, 44, 63).paint(R.teal, { s: 4 }).rrect(79, -56, 28, 26, 3).paint(R.cyan, { s: 2 }).ell(110, -26, 2).paint(R.gold, { s: 1 });
    for (const x of [14, 134]) {
      g.rect(x, -64, 36, 34).paint(R.white, { s: 2 }).rect(x + 4, -60, 28, 26).paint(R.cyan[2], { s: 0 });
      g.rect(x + 8, -52, 20, 14).paint(R.white, { s: 1 }).line([x + 8, -52, x + 18, -44, x + 28, -52], R.grey[0], 0.6);
    }
  } else {
    g.rect(0, -128, 184, 128).paint(R.cream, { s: 3 });
    g.tex(7, 18, 182, 14, (x, y) => (y < 20 ? R.leaf[2] : R.leaf[1])).rect(0, -128, 184, 6).paint(R.leaf, { s: 2 });
    g.rect(24, -122, 136, 22).paint(R.red, { s: 3 });
    textMid(g, 'MERCADO', 98, 28, WHITE, { k: 2, bold: false, sh: R.red[0] });
    for (let i = 0; i < 14; i++) g.poly([i * 13.2, -92, 13.2 + i * 13.2, -92, 13.2 + i * 13.2, -76, 6.6 + i * 13.2, -70, i * 13.2, -76]).paint(i & 1 ? R.white : R.red, { s: 2 });
    g.rect(68, -66, 50, 66).paint(R.leaf, { s: 2 }).rect(73, -61, 19, 61).rect(94, -61, 19, 61).paint(R.cyan, { s: 3 });
    for (const x of [8, 126]) {
      g.rect(x, -62, 50, 36).paint(R.leaf, { s: 2 }).rect(x + 4, -58, 42, 28).paint(R.cyan[2], { s: 0 });
      g.rect(x + 2, -22, 46, 22).paint(R.wood, { s: 3 });
      for (let i = 0; i < 12; i++) g.ell(x + 7 + (i % 6) * 7.4, -23 - (i > 5 ? 5 : 0), 4).paint([R.red, R.orange, R.green, R.yellow][(i + (x > 60 ? 2 : 0)) % 4], { s: 1 });
    }
  }
});

/* --------------------------------------------------------------------------
   Mercado: gôndola 3×3, balcão de flores e caixa
   -------------------------------------------------------------------------- */

export const gondola = (i) => sprite(`gond${i}`, 172, 136, 4, 132, (g) => {
  g.poly([40, -104, 8, -122, 8, -34, 40, 0]).paint(R.blue, { s: 2 });
  const cs = [R.red, R.yellow, R.green, R.pink, R.cyan, R.orange];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
    const x = 13 + k * 6.4, y0 = -112 + k * 3.8 + r * 27, h = 15 + k * 1.4;
    g.poly([x, y0, x + 5, y0 + 3, x + 5, y0 + h + 3, x, y0 + h]).paint(cs[(r * 2 + k + i) % 6], { s: 1 });
  }
  g.rect(40, -104, 110, 104).paint(R.blue, { s: 4 });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) g.rect(46 + k * 34, -98 + r * 30, 30, 27).paint(R.slate[1], { s: 0, f: (x, y) => ((y - 8) % 30 < 7 ? R.slate[0] : 0) });
  g.rrect(54, -130, 80, 27, 5).paint(R.yellow, { s: 3 });
  g.push().tr(94, -105).sc(1.25);
  FOODS[i].paint(g);
  g.pop();
});
/** Centro da casa n (0..8) da gôndola, na base do produto. */
export const slot = (n) => [61 + (n % 3) * 34, -73 + Math.floor(n / 3) * 30];

export const counter = (part) => sprite(`counter${part}`, 210, 160, 4, 156, (g) => {
  if (part === 'back') {
    g.rect(-4, -160, 210, 62).paint(R.white, { s: 0 });
    g.tex(2, 0, 208, 52, (x, y) => mix(SKY[1], SKY[3], y / 52, x, y));
    for (const x of [62, 128]) g.rect(x, -160, 5, 56).paint(R.leaf, { s: 1 });
    g.rect(-4, -106, 210, 8).paint(R.wood, { s: 2 });
    for (let i = 0; i < 17; i++) g.ell(4 + i * 12, -110 - (i & 1) * 3, 5).paint([R.pink, R.yellow, R.red, R.purple][i & 3], { s: 1 }).ell(4 + i * 12, -110 - (i & 1) * 3, 1.6).paint(R.yellow[2], NONE);
  } else {
    g.rect(18, -52, 186, 52).paint(R.wood, { s: 4 }).rect(14, -58, 194, 9).paint(R.black, { s: 2 });
    for (let x = 26; x < 200; x += 22) g.rect(x, -44, 17, 38).paint(R.wood, { s: 2 });
    g.rrect(20, -92, 44, 35, 4).paint(R.steel, { s: 4 }).rrect(25, -88, 34, 15, 2).paint(R.slate[0], { s: 0 });
    for (let i = 0; i < 8; i++) g.rect(26 + (i % 4) * 8, -69 + (i >> 2) * 5, 6, 3.4).paint([R.white, R.red, R.yellow][i % 3], { s: 0 });
    g.rrect(92, -61, 26, 4, 1).paint(R.cyan, { s: 0 });
  }
});
export const bag = (n) => sprite(`bag${n}`, 34, 44, 17, 40, (g) => {
  if (n) for (let i = 0; i < n; i++) g.ell(-6 + i * 6, -28 - (i & 1) * 3, 5).paint([R.orange, R.red, R.green][i], { s: 1 });
  g.poly([-13, -28, -8, -25, -3, -28, 3, -25, 8, -28, 13, -26, 12, 0, -12, 0]).paint(R.cream, { s: 3 });
  star(g, 0, -12, 5, R.red);
});

/* --------------------------------------------------------------------------
   Correios
   -------------------------------------------------------------------------- */

export const mailbox = (f) => sprite(`mbox${f}`, 50, 86, 25, 80, (g) => {
  g.rect(-14, -8, 6, 8).rect(8, -8, 6, 8).paint(R.steel, { s: 1 });
  g.poly([-18, -58, -14, -68, 0, -72, 14, -68, 18, -58, 18, -6, -18, -6]).paint(R.yellow, { s: 4 });
  g.rect(-12, -58, 24, f ? 9 : 5).paint(R.slate, { s: 0 });
  if (!f) g.rect(-13, -61, 26, 4).paint(R.yellow, { s: 1 });
  g.rect(-10, -38, 20, 14).paint(R.white, { s: 1 }).line([-10, -38, 0, -30, 10, -38], R.grey[0], 0.6);
});

/** Balão de pensamento com os dez números. */
const thoughtArt = (w, h) => {
  const g = new Pix(w + 28, h + 28, 14, 14);
  const n = Math.round(w / 22), m = Math.round(h / 20);
  for (let i = 0; i <= n; i++) g.ell((i / n) * w, 4 + (i & 1) * 3, 14, 11).ell((i / n) * w, h - 4 - (i & 1) * 3, 14, 11);
  for (let i = 0; i <= m; i++) g.ell(3, (i / m) * h, 12).ell(w - 3, (i / m) * h, 12);
  return g.rect(0, 4, w, h - 8).paint(WHITE, { s: 0 });
};
export const thought = (w, h) => sprite(`thought${w}|${h}`, w + 28, h + 28, 14, 14, (g) => g.stamp(thoughtArt(w, h), 0, 0));
export const bubbles = () => sprite('bubbles', 24, 28, 12, 2, (g) => g.ell(3, 5, 6, 4.6).ell(-2, 15, 4, 3.2).ell(-6, 22, 2.4, 2).paint(WHITE, { s: 0 }));

const roof = (g, x, y, w, h, c) => g.poly([x - w, y, x, y - h, x + w, y]).paint(c, { s: 3 });
const windowAt = (g, x, y, w = 7, h = 8) => g.rect(x - w / 2, y - h, w, h).paint(R.yellow[2], { s: 0 }).line([x, y - h, x, y - 1], INK, 0.3);
const doorAt = (g, x, c = R.dark, w = 9, h = 14) => g.rrect(x - w / 2, -h, w, h, 3).paint(c, { s: 1 });

/* As nove casas do mapa, uma por convidado. Origem: base, centro. */
const HOUSES = [
  (g) => {
    g.rect(-17, -26, 34, 26).paint(R.grey, { s: 3 });
    for (const k of [-1, 1]) g.rect(k * 19 - 6, -36, 12, 36).paint(R.grey, { s: 3 }).poly([k * 19 - 8, -36, k * 19, -48, k * 19 + 8, -36]).paint(R.blue, { s: 2 });
    for (const x of [-10, -2, 6]) g.rect(x, -30, 5, 5).paint(R.grey, { s: 0 });
    doorAt(g, 0, R.wood, 12, 16); windowAt(g, -19, -20, 4); windowAt(g, 19, -20, 4);
  },
  (g) => {
    for (const [y, w] of [[0, 17], [-17, 12]]) {
      g.rect(-w, y - 14, w * 2, 14).paint(R.cream, { s: 2 });
      g.poly([-w - 8, y - 13, -w, y - 22, w, y - 22, w + 8, y - 13]).paint(R.navy, { s: 2 });
    }
    g.line([0, -39, 0, -47], R.red[1], 1); doorAt(g, 0, R.red); windowAt(g, 0, -20);
  },
  (g) => {
    g.poly([-12, 0, -9, -34, 9, -34, 12, 0]).paint(R.purple, { s: 4 }).poly([-14, -33, 2, -58, 14, -33]).paint(R.navy, { s: 3 });
    star(g, 2, -42, 4, R.yellow); star(g, 2, -58, 4, R.yellow, INK);
    windowAt(g, 0, -20); doorAt(g, 0, R.yellow);
  },
  (g) => {
    g.blob([-24, 0, -24, -18, -12, -36, 6, -38, 22, -22, 25, 0]).paint(R.brick, { s: 4 }).ell(0, -4, 11, 15).paint(INK, NONE);
    g.tex(0, Math.round(g.T[5]), g.w, 9, 0);
    for (const x of [-12, 12]) g.blob([x, -22, x + 3, -15, x, -11, x - 3, -15]).paint(R.orange, { s: 0 });
    g.ell(-4, -10, 1.6, 2).ell(4, -10, 1.6, 2).paint(R.yellow[1], NONE);
  },
  (g) => {
    g.rect(-18, -26, 36, 26).paint(R.pink, { s: 3 }).rect(-7, -38, 14, 14).paint(R.pink, { s: 2 });
    roof(g, 0, -37, 11, 14, R.gold);
    for (const k of [-1, 1]) roof(g, k * 14, -25, 9, 11, R.gold);
    doorAt(g, 0, R.white); windowAt(g, -12, -10); windowAt(g, 12, -10); g.ell(0, -30, 2.4).paint(R.red, { s: 0 });
  },
  (g) => {
    g.rect(-18, -22, 36, 22).ell(0, -22, 18, 15).paint(R.grey, { s: 4 }).line([0, -37, 0, -46], INK, 0.8).ell(0, -47, 2.4).paint(R.red, { s: 0 });
    g.ell(-7, -24, 4.4).ell(7, -24, 4.4).paint(R.cyan, { s: 1 }); doorAt(g, 0, R.orange, 11, 13);
    for (const x of [-15, 15]) g.dot(x, -4, INK).dot(x, -18, INK);
  },
  (g) => {
    g.blob([-9, 0, -11, -14, -7, -26, 7, -26, 11, -14, 9, 0]).paint(R.cream, { s: 3 });
    g.blob([-23, -22, -16, -37, 0, -44, 16, -37, 23, -22, 0, -18]).paint(R.red, { s: 4 });
    for (const [x, y, r] of [[-11, -30, 3], [2, -36, 3.6], [12, -27, 2.6]]) g.ell(x, y, r).paint(WHITE, CLIP);
    doorAt(g, 0, R.leaf, 8, 12);
  },
  (g) => {
    g.rect(-20, -20, 40, 20).paint(R.white, { s: 2 });
    for (const x of [-13, 13]) g.line([x, -19, x, -1], R.dark[1], 0.5);
    g.blob([-28, -18, -16, -24, -10, -34, 10, -34, 16, -24, 28, -18]).paint(R.red, { s: 3 }).rect(-20, -21, 40, 2).paint(R.dark[1], NONE);
    doorAt(g, 0, R.dark, 14, 15); g.ell(-20, -10, 3, 4).ell(20, -10, 3, 4).paint(R.orange, { s: 1 });
  },
  (g) => {
    trunk(g, 0, -20, 0, 5);
    leaves(g, 0, -34, 24, 16, R.green, 77);
    g.rect(-10, -38, 20, 17).paint(R.wood, { s: 2 }); roof(g, 0, -37, 14, 10, R.orange);
    windowAt(g, 0, -25, 8, 8);
    for (let y = -18; y < 0; y += 4) g.line([8, y, 14, y], R.wood[1], 0.6);
  }
];
/* Endereço de cada casa e ponto em que o carteiro para. */
export const ADDRESS = [
  [44, 142], [106, 142], [168, 142], [278, 172], [280, 104], [196, 70], [138, 70], [82, 70], [28, 70]
];
export const STOPS = [
  [44, 166, 'side'], [106, 166, 'side'], [168, 166, 'side'], [228, 142, 'up'], [228, 104, 'up'], [196, 93, 'left'], [138, 93, 'left'], [82, 93, 'left'], [28, 93, 'left']
];

function map() {
  const g = new Pix(W, H);
  grass(g, 0, 0, W, H);
  sky(g, 16, SKY.slice(1));
  for (let i = 0; i < 9; i++) leaves(g, i * 42 - 4, 18, 26, 15, R.leaf, i + 11);
  const road = (x, y, w, h) => g.rect(x, y, w, h);
  road(-4, 74, 248, 24); road(212, 74, 32, 98); road(-4, 148, 248, 24);
  g.paint(R.white[0], { s: 0 });
  road(-4, 77, 245, 18); road(215, 77, 26, 92); road(-4, 151, 245, 18);
  g.paint(R.road, { o: null, s: 0, f: (x, y, c) => (noise(x, y, 6) < 0.06 ? R.road[2] : c) });
  for (let x = 0; x < 206; x += 16) g.rect(x, 85, 8, 1.4).rect(x, 159, 8, 1.4);
  for (let y = 100; y < 146; y += 14) g.rect(227, y, 1.4, 8);
  g.paint(R.yellow[1], FLAT);
  for (const [x, y] of [[12, 128], [76, 134], [138, 132], [198, 128], [8, 196], [58, 190], [120, 194], [182, 190], [246, 194], [304, 134], [252, 62]]) {
    trunk(g, x, y - 12, y, 1.8);
    leaves(g, x, y - 16, 10, 8, y > 180 ? R.leaf : R.green, x);
  }
  for (let i = 0; i < 20; i++) flower(g, 6 + ((i * 53) % 300), [108, 116, 180, 186][i & 3], [R.pink, R.yellow, R.white, R.orange][i % 4]);
  HOUSES.forEach((h, i) => {
    const [x, y] = ADDRESS[i];
    const s = new Pix(76, 72, 38, 62);
    h(s);
    g.stamp(s, x - 38, y - 62);
    tile(g, i + 1, x - 19.5, y - 6, 0.82);
  });
  return g;
}

/** Moldura dourada do retrato. */
export const portrait = () => sprite('portrait', 124, 124, 62, 62, (g) => {
  g.rect(-54, -54, 108, 108).paint(R.gold, { s: 0 });
  g.poly([-54, -54, 54, -54, 47, -47, -47, -47, -47, 47, -54, 54]).paint(R.yellow[2], FLAT);
  g.rect(-47, -47, 94, 94).paint(R.cyan, { s: 0, f: (x, y, c) => mix(R.pink[2], R.cyan[1], y / 110, x, y) });
  for (let i = 0; i < 9; i++) star(g, -40 + (i * 37) % 82, -40 + (i * 23) % 70, 3, WHITE);
});

export const tray = () => sprite('tray', 240, 26, 120, 13, (g) => {
  g.ell(0, 2, 114, 9).paint(R.grey, { s: 3 }).ell(0, 0, 104, 6).paint(R.white, { o: R.grey[0], s: 0 });
});
export const dish = () => sprite('dish', 90, 22, 45, 11, (g) => g.ell(0, 1, 40, 8).paint(R.white, { s: 2 }).ell(0, 0, 28, 4.6).paint(R.white[1], { o: R.white[0], s: 0 }));
export { GUESTS };

/* --------------------------------------------------------------------------
   Peças de cena
   -------------------------------------------------------------------------- */

export const ladder = () => sprite('ladder', 34, 184, 17, 182, (g) => {
  for (let y = -8; y > -178; y -= 13) g.rect(-11, y, 22, 3).paint(R.wood, { s: 1 });
  for (const x of [-13, 10]) g.rect(x, -180, 4, 180).paint(R.wood, { s: 1 });
});
export const box = (i, k = 1) => sprite(`box${i}|${k}`, 40, 24, 20, 20, (g) => {
  g.sc(k).rect(-13.5, -14, 27, 14).paint([R.yellow, R.pink, R.cyan][i % 3], { s: 2 }).rect(-2, -14, 4, 14).paint([R.red, R.white, R.navy][i % 3][1], CLIP);
});

/** Prateleira da fábrica: só as linhas do nível, e com menos linhas elas crescem. */
export const rowH = (max) => (max > 5 ? 19 : 32);
export const rowY = (n, max) => 178 - n * rowH(max);
export const rack = (max) => sprite(`rack${max}`, 126, 188, 4, 0, (g) => {
  const h = rowH(max) - (max > 5 ? 2 : 4), top = rowY(max, max) - 4;
  g.rect(0, top, 118, 182 - top).paint(R.navy, { s: 4 });
  for (let i = 0; i < max; i++) {
    const y = rowY(i + 1, max);
    g.rect(4, y, 47, h).paint(R.cream[1], { s: 0 });
    g.push().tr(max > 5 ? 17 : 20, y + h - 1).sc(max > 5 ? 0.56 : 0.88);
    TOYS[i].art(g);
    g.pop();
    tile(g, i + 1, 42, y + h / 2, max > 5 ? 0.78 : 1);
    g.rect(55, y, 59, h).paint(R.slate[0], { s: 0 });
    g.rect(56, y + h - 14, 27, 14).paint([R.yellow, R.pink, R.cyan][i % 3], { s: 2 }).rect(67, y + h - 14, 4, 14).paint([R.red, R.white, R.navy][i % 3][1], CLIP);
  }
});

/** Teclas da máquina: só as do nível, separadas, e o presente quando já dá para embrulhar. */
export const keyX = (n, max) => (n ? 59 + (n - 1) * (max > 5 ? 25 : 44) : 284);
export const keyW = (n, max) => (!n ? 23 : max <= 5 ? 36 : 21);
export const keypad = (max, wrap) => sprite(`keypad${max}|${wrap ? 1 : 0}`, 256, 28, 2, 2, (g) => {
  for (let i = 1; i <= max; i++) tile(g, i, keyX(i, max) - 56 + keyW(i, max) / 2, 12, 1.1, keyW(i, max));
  if (!wrap) g.rect(226, 1, 26, 22).paint(R.navy, FLAT);
});

/** Colina do sonho, por trás da nuvem de pensamento. */
export const dream = () => sprite('dream', 188, 84, 0, 0, (g) => {
  g.stamp(thoughtArt(164, 60), 0, 0);
  const cloud = g.d.slice(), at = (x, y) => cloud[y * g.w + x] === WHITE;
  g.tex(6, 6, g.w - 12, 80, (x, y) => {
    if (!at(x, y) || [[5, 0], [-5, 0], [0, 5], [0, -5], [4, 4], [-4, 4], [4, -4], [-4, -4]].some(([a, b]) => !at(x + a, y + b))) return 0;
    const hill = 52 - Math.sin((x - 16) / 50) * 3;
    return y > hill ? (noise(x >> 1, y) < 0.1 ? R.green[2] : R.green[1]) : mix(R.navy[1], R.purple[2], (y - 12) / 40, x, y);
  });
  for (const [x, y] of [[30, 24], [52, 34], [74, 22], [120, 26], [146, 36], [100, 32]]) star(g, x, y, 2, R.yellow[2]);
  for (const x of [84, 94, 104]) g.rect(x, 40, 4, 17).paint(R.white, { s: 1 });
  g.rect(80, 44, 32, 3).rect(80, 50, 32, 3).paint(R.white, { s: 1 });
});

/** Letreiro da abertura. */
export const logo = () => sprite('logo', 230, 64, 115, 30, (g) => {
  const cs = [R.red, R.yellow, R.leaf, R.blue];
  [...'RAVI'].forEach((ch, i) => {
    const x = 14 + i * 26, y = 17 + (i & 1 ? 3 : 0), o = { k: 4, bold: false };
    for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, 4], [2, 4], [0, 5], [-1, -1], [1, -1]]) text(g, ch, x + a, y + b, INK, o);
    text(g, ch, x, y + 2, cs[i][0], o);
    text(g, ch, x, y, cs[i][1], o);
  });
  [[1, R.pink], [2, R.cyan], [3, R.orange]].forEach(([n, c], i) => digit(g, n, 12 + i * 30, -20 + (i & 1 ? 4 : 0), 2.4, c, { r: 1.7, s: 3 }));
});
