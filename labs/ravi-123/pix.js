/* ==========================================================================
   Ravi 1·2·3 — rasterizador de pixel art
   --------------------------------------------------------------------------
   Toda a arte do jogo é descrita como forma (elipse, tubo, polígono) e vira
   pixel uma única vez, em um buffer de 32 bits. Cada peça recebe contorno
   de tinta, sombra na borda de baixo e luz na de cima, como nos desenhos
   feitos à mão nos jogos de VGA. O resultado vai para um atlas; durante a
   partida o jogo só copia retângulos prontos.
   ========================================================================== */

export const W = 320;
export const H = 200;

export const hex = (s) => {
  const n = parseInt(s.slice(1), 16);
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};

/* Rampas [sombra, base, luz]. */
const ramp = (...a) => a.map(hex);
export const R = {
  skin: ramp('#d98e5f', '#ffc896', '#ffe4c0'),
  tan: ramp('#a8623a', '#d8935a', '#f0b880'),
  brown: ramp('#54301e', '#86502e', '#b0744a'),
  hair: ramp('#33190f', '#5e3119', '#95572a'),
  black: ramp('#17131f', '#2f2a3d', '#565068'),
  grey: ramp('#656a80', '#a0a7bb', '#dde2ec'),
  steel: ramp('#3c4259', '#646c88', '#9aa3bc'),
  white: ramp('#b9bfd6', '#f4f5fb', '#ffffff'),
  cream: ramp('#e0b880', '#fff0cc', '#fffbea'),
  red: ramp('#9c1530', '#e8323c', '#ff7a6b'),
  orange: ramp('#c24a12', '#ff8a24', '#ffbd5c'),
  yellow: ramp('#d08a10', '#ffcc2e', '#fff08a'),
  gold: ramp('#98580f', '#e0a024', '#ffe07a'),
  green: ramp('#15803c', '#35c04c', '#8cec6e'),
  leaf: ramp('#0f5c3a', '#239447', '#5ccb52'),
  teal: ramp('#0b6a78', '#19a8ac', '#78e4d2'),
  cyan: ramp('#2b9bd0', '#74dcf4', '#d4f8ff'),
  blue: ramp('#2038a0', '#3a6cec', '#84b4ff'),
  navy: ramp('#121640', '#25307c', '#4756b8'),
  purple: ramp('#54209c', '#8c48e0', '#c896ff'),
  pink: ramp('#c8327e', '#ff78b4', '#ffbcdc'),
  wood: ramp('#6e3818', '#a8602c', '#d89450'),
  dark: ramp('#38180e', '#602f18', '#864a26'),
  brick: ramp('#85333a', '#b8504a', '#d87a62'),
  road: ramp('#45455c', '#5c5c76', '#74748e'),
  slate: ramp('#23223a', '#36354f', '#4c4b68')
};
/** Cada número tem uma cor só, a mesma no botão (style.css) e na cena. */
export const HUE = [
  ramp('#343a5a', '#5b6488', '#8d96b8'), ramp('#a31230', '#ee3a44', '#ff8a80'), ramp('#b06a00', '#f7b21c', '#ffe07a'),
  ramp('#1c3aa8', '#3a72f0', '#84b4ff'), ramp('#136b34', '#2fb04c', '#8cec6e'), ramp('#b22d70', '#f56bab', '#ffbcdc'),
  ramp('#b04a00', '#fa8420', '#ffbd5c'), ramp('#5a22a6', '#9450e8', '#c896ff'), ramp('#0f6694', '#2aa8dc', '#8ce0ff'),
  ramp('#0a635e', '#17a398', '#78e4d2')
];
export const INK = hex('#1a1022');
export const WHITE = hex('#ffffff');

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Limiar 0..1 da trama 4×4: `t > dith(x, y)` acende t dos pixels. */
export const dith = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
export const mix = (a, b, t, x, y) => (t > dith(x, y) ? b : a);

/** Pseudoaleatório estável por posição: a textura sai igual em toda partida. */
export const noise = (x, y, k = 0) => {
  let n = Math.imul(x + 374761 * k, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

export class Pix {
  constructor(w, h, ox = 0, oy = 0, d = new Uint32Array(w * h)) {
    this.w = w;
    this.h = h;
    this.d = d;
    this.m = new Uint8Array(w * h);
    this.T = [1, 0, 0, 1, ox, oy];
    this.stack = [];
    this.v = 1;
    this.clear();
  }

  clear() {
    this.x0 = this.w; this.y0 = this.h; this.x1 = -1; this.y1 = -1;
    this.v = 1;
  }

  push() { this.stack.push(this.T.slice()); return this; }
  pop() { this.T = this.stack.pop(); return this; }
  mul(a, b, c, d, e, f) {
    const [A, B, C, D, E, F] = this.T;
    this.T = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
    return this;
  }
  tr(x, y) { return this.mul(1, 0, 0, 1, x, y); }
  sc(x, y = x) { return this.mul(x, 0, 0, y, 0, 0); }
  rot(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul(c, s, -s, c, 0, 0); }

  /* ---- formas: acumulam na máscara até o próximo paint() ---- */

  /** As próximas formas recortam a máscara em vez de somar. */
  cut() { this.v = 0; return this; }
  add() { this.v = 1; return this; }

  poly(p) {
    const [a, b, c, d, e, f] = this.T;
    const n = p.length / 2;
    const X = new Array(n), Y = new Array(n);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = p[i * 2], y = p[i * 2 + 1];
      X[i] = a * x + c * y + e;
      Y[i] = b * x + d * y + f;
      if (Y[i] < lo) lo = Y[i];
      if (Y[i] > hi) hi = Y[i];
    }
    const top = Math.max(0, Math.ceil(lo - 0.5)), end = Math.min(this.h - 1, Math.floor(hi - 0.5));
    const cross = [];
    for (let y = top; y <= end; y++) {
      const sy = y + 0.5;
      cross.length = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        if (Y[i] <= sy !== Y[j] <= sy) cross.push(X[i] + ((sy - Y[i]) / (Y[j] - Y[i])) * (X[j] - X[i]));
      }
      cross.sort((p1, p2) => p1 - p2);
      for (let k = 0; k + 1 < cross.length; k += 2) {
        const l = Math.max(0, Math.ceil(cross[k] - 0.5)), r = Math.min(this.w - 1, Math.floor(cross[k + 1] - 0.5));
        if (r < l) continue;
        this.m.fill(this.v, y * this.w + l, y * this.w + r + 1);
        if (this.v) {
          if (l < this.x0) this.x0 = l;
          if (r > this.x1) this.x1 = r;
          if (y < this.y0) this.y0 = y;
          if (y > this.y1) this.y1 = y;
        }
      }
    }
    return this;
  }

  ell(cx, cy, rx, ry = rx, rot = 0) {
    const n = Math.max(12, Math.min(40, Math.ceil((rx + ry) * 1.6)));
    const c = Math.cos(rot), s = Math.sin(rot), p = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, x = Math.cos(t) * rx, y = Math.sin(t) * ry;
      p.push(cx + x * c - y * s, cy + x * s + y * c);
    }
    return this.poly(p);
  }

  rect(x, y, w, h) { return this.poly([x, y, x + w, y, x + w, y + h, x, y + h]); }

  rrect(x, y, w, h, r = 3) {
    return this.poly([x + r, y, x + w - r, y, x + w - r * 0.3, y + r * 0.3, x + w, y + r, x + w, y + h - r, x + w - r * 0.3, y + h - r * 0.3,
      x + w - r, y + h, x + r, y + h, x + r * 0.3, y + h - r * 0.3, x, y + h - r, x, y + r, x + r * 0.3, y + r * 0.3]);
  }

  /** Tubo que segue os pontos [x, y, x, y…], com raio de r0 até r1. */
  tube(p, r0, r1 = r0) {
    const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const r = r0 + ((r1 - r0) * i) / Math.max(1, n - 1);
      this.ell(p[i * 2], p[i * 2 + 1], r);
      if (!i) continue;
      const x0 = p[i * 2 - 2], y0 = p[i * 2 - 1], x1 = p[i * 2], y1 = p[i * 2 + 1];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1, q = r0 + ((r1 - r0) * (i - 1)) / Math.max(1, n - 1);
      const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
      this.poly([x0 + nx * q, y0 + ny * q, x1 + nx * r, y1 + ny * r, x1 - nx * r, y1 - ny * r, x0 - nx * q, y0 - ny * q]);
    }
    return this;
  }

  /** Curva fechada e suave que passa pelos pontos. */
  blob(p) { return this.poly(smooth(p, true)); }

  /**
   * Pinta a máscara. `c` é uma cor ou uma rampa [sombra, base, luz].
   * o: contorno (null = sem) · s: largura da sombra · clip: só sobre o que já
   * existe · f(x, y, base): textura por pixel.
   */
  paint(c, { o = INK, s = 2, clip = false, f = null } = {}) {
    const { w, h, d, m } = this;
    const [dk, base, lt] = Array.isArray(c) ? c : [0, c, 0];
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x];
    const x0 = Math.max(0, this.x0 - 1), x1 = Math.min(w - 1, this.x1 + 1);
    const y0 = Math.max(0, this.y0 - 1), y1 = Math.min(h - 1, this.y1 + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        if (clip && !d[i]) continue;
        if (!m[i]) {
          if (o !== null && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) d[i] = o;
          continue;
        }
        let v = base;
        if (dk && s > 0) {
          if (!at(x + (s >> 1), y + s)) v = dk;
          else if (!at(x + (s >> 1) + 1, y + s + 1) && (x + y) & 1) v = dk;
          else if (lt && !at(x - 1, y - 1) && at(x - 1, y + 1)) v = lt;
          else if (lt && s > 2 && !at(x - 2, y - 2) && (x + y) & 1) v = lt;
        }
        if (f) v = f(x, y, v) || v;
        d[i] = v;
      }
    }
    for (let y = y0; y <= y1; y++) m.fill(0, y * w + x0, y * w + x1 + 1);
    this.clear();
    return this;
  }

  /** Traço fino, sem contorno. */
  line(p, c, r = 0.55) { return this.tube(p, r).paint(c, { o: null }); }

  dot(x, y, c) {
    const [a, b, k, e, tx, ty] = this.T;
    const px = Math.floor(a * x + k * y + tx), py = Math.floor(b * x + e * y + ty);
    if (px >= 0 && py >= 0 && px < this.w && py < this.h) this.d[py * this.w + px] = c;
    return this;
  }

  /** Preenche um retângulo com textura por pixel (coordenadas absolutas). */
  tex(x, y, w, h, f) {
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) {
        const v = typeof f === 'function' ? f(i, j) : f;
        if (v) this.d[j * this.w + i] = v;
      }
    }
    return this;
  }

  /** Copia outro desenho para dentro deste. */
  stamp(g, x, y) {
    for (let j = 0; j < g.h; j++) {
      for (let i = 0; i < g.w; i++) {
        const v = g.d[j * g.w + i], px = i + x, py = j + y;
        if (v && px >= 0 && py >= 0 && px < this.w && py < this.h) this.d[py * this.w + px] = v;
      }
    }
    return this;
  }

  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    c.getContext('2d', { willReadFrequently: true }).putImageData(this.image(), 0, 0);
    return c;
  }

  image() { return new ImageData(new Uint8ClampedArray(this.d.buffer), this.w, this.h); }
}

/** Catmull-Rom: arredonda uma sequência de pontos. */
export function smooth(p, closed = false, seg = 6) {
  const n = p.length / 2, out = [];
  const at = (i) => (closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < seg; k++) {
      const t = k / seg, t2 = t * t, t3 = t2 * t;
      for (const o of [0, 1]) {
        const p0 = p[a * 2 + o], p1 = p[b * 2 + o], p2 = p[c * 2 + o], p3 = p[d * 2 + o];
        out.push(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3));
      }
    }
  }
  if (!closed) out.push(p[p.length - 2], p[p.length - 1]);
  return out;
}

/* --------------------------------------------------------------------------
   Atlas: os sprites moram em poucas texturas grandes. Menos troca de textura
   na GPU e nenhum canvas por quadro de animação (o iOS limita esse total).
   -------------------------------------------------------------------------- */

/* Páginas pequenas e na memória comum (willReadFrequently): criar um sprite no
   meio da cena não obriga o navegador a reenviar uma textura enorme à placa de
   vídeo, o que travava a página. */
const PAGE = 512;
let page = null, pages = 0;

function place(w, h) {
  if (!page || page.y + Math.max(page.row, h) > PAGE || (page.x + w > PAGE && page.y + page.row + h > PAGE)) {
    const c = document.createElement('canvas');
    c.width = c.height = PAGE;
    page = { c, g: c.getContext('2d', { willReadFrequently: true }), x: 0, y: 0, row: 0 };
    pages++;
  }
  if (page.x + w > PAGE) {
    page.x = 0;
    page.y += page.row;
    page.row = 0;
  }
  const at = { c: page.c, g: page.g, sx: page.x, sy: page.y };
  page.x += w + 1;
  page.row = Math.max(page.row, h + 1);
  return at;
}

/** Desenha uma vez em (w × h), com a âncora em (ox, oy), apara e guarda. */
export function bake(w, h, ox, oy, draw) {
  const g = new Pix(w, h, ox, oy);
  draw(g);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!g.d[y * w + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { w: 0, h: 0, ox: 0, oy: 0 };
  const sw = x1 - x0 + 1, sh = y1 - y0 + 1;
  const at = place(sw, sh);
  at.g.putImageData(g.image(), at.sx - x0, at.sy - y0, x0, y0, sw, sh);
  return { c: at.c, sx: at.sx, sy: at.sy, w: sw, h: sh, ox: ox - x0, oy: oy - y0 };
}

const cache = new Map();
/** Sprite por chave, assado na primeira vez que aparece. */
export function sprite(key, w, h, ox, oy, draw) {
  let s = cache.get(key);
  if (!s) cache.set(key, (s = bake(w, h, ox, oy, draw)));
  return s;
}

/** Entre cenas: esvazia o atlas se ele passou de `max` páginas (1 MB cada). */
export function tidy(max) {
  if (pages <= max) return;
  cache.clear();
  page = null;
  pages = 0;
}
export const atlas = () => ({ pages, sprites: cache.size });

export function put(ctx, s, x, y) {
  if (s.w) ctx.drawImage(s.c, s.sx, s.sy, s.w, s.h, Math.round(x) - s.ox, Math.round(y) - s.oy, s.w, s.h);
}

/** Cópia escalada em torno da âncora: esticar, amassar, surgir. */
export function putScaled(ctx, s, x, y, kx, ky = kx) {
  if (!s.w || kx <= 0 || ky <= 0) return;
  ctx.drawImage(s.c, s.sx, s.sy, s.w, s.h,
    Math.round(x - s.ox * kx), Math.round(y - s.oy * ky), Math.max(1, Math.round(s.w * kx)), Math.max(1, Math.round(s.h * ky)));
}

/* --------------------------------------------------------------------------
   Letras 5×7 em caixa alta, com acentos, e algarismos grandes
   -------------------------------------------------------------------------- */

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .,!?:;-+=/'\"()·×%*<>_";
const ROWS = 'ehjlphe4c4444eeh1248vu11e11u26aiv22vgu11he68guhhev124888ehhehheehhf12cehhvhhhuhhuhhuehgggheuhhhhhuvgguggvvggugggehgnhhehhhvhhhv44444v72222ichikokihggggggvhrlhhhhhpljhhhehhhhheuhhugggehhhliduhhukihfgge11uv444444hhhhhhehhhhha4hhhllrhhha4ahhhha4444v1248gv000000000000cc0000cc84444404eh1640404404400440448000v000044v44000v0v0011248gg4400000aa0000024888428422248000400000ha4ahpq48m600level0248g8428421248000000v';
const FONT = new Map([...CHARS].map((c, i) => [c, [...ROWS.slice(i * 7, i * 7 + 7)].map((r) => parseInt(r, 32))]));
const MARKS = { '\u0301': [2, 4], '\u0300': [8, 4], '\u0302': [4, 10], '\u0303': [13, 18], '\u0327': null };

export const textWidth = (str, k = 1, bold = true) => str.length * (bold ? 7 : 6) * k - k;

export function text(g, str, x, y, c, { k = 1, bold = true, sh = 0 } = {}) {
  const s = str.toUpperCase();
  if (sh) text(g, s, x + k, y + k, sh, { k, bold });
  const dot = (px, py) => g.tex(px, py, k * (bold ? 2 : 1), k, c);
  for (const ch of s) {
    const [base, mark] = ch.normalize('NFD');
    const rows = FONT.get(base) || FONT.get(' ');
    const line = (bits, r) => { for (let i = 0; i < 5; i++) if (bits & (16 >> i)) dot(x + i * k, y + r * k); };
    rows.forEach(line);
    if (mark === '\u0327') { line(2, 7); line(6, 8); }
    else if (mark) MARKS[mark].forEach((bits, r) => line(bits, r - 3));
    x += (bold ? 7 : 6) * k;
  }
  return g;
}

export const textMid = (g, str, cx, y, c, o = {}) =>
  text(g, str, Math.round(cx - textWidth(str, o.k, o.bold) / 2), y, c, o);

/* Algarismos em traço, na caixa 10×14: ficam nítidos em qualquer tamanho. */
const STROKES = [
  [smooth([5, 1, 8.4, 3, 8.9, 7, 8.4, 11, 5, 13, 1.6, 11, 1.1, 7, 1.6, 3, 5, 1])],
  [[2.6, 3.2, 5.4, 1.2, 5.4, 12.8], [2.6, 12.9, 8.2, 12.9]],
  [smooth([1.5, 4, 2.6, 1.6, 5.4, 0.9, 8.3, 2.4, 8.2, 5.2, 4.8, 9, 1.5, 12.9]), [1.5, 12.9, 8.9, 12.9]],
  [smooth([1.5, 2.6, 4.8, 0.9, 8, 2.7, 7.4, 5.4, 4.4, 6.5]), smooth([4.4, 6.5, 8, 7.4, 8.7, 10.2, 5.4, 13.1, 1.3, 11.5])],
  [[6.8, 13.2, 6.8, 1.2, 1.2, 9.4, 9.2, 9.4]],
  [[8.3, 1.1, 2.7, 1.1, 2.1, 6.2], smooth([2.1, 6.2, 5.4, 5.2, 8.6, 7.6, 8.2, 11.3, 5, 13.1, 1.3, 11.7])],
  [smooth([7.9, 1.3, 4.2, 2.8, 1.7, 7, 1.7, 10.8, 5, 13.1, 8.4, 11, 8.1, 7.8, 5, 6.4, 1.9, 8.6])],
  [[1.3, 1.1, 8.7, 1.1, 4.2, 13]],
  [smooth([5, 6.6, 2, 5.2, 2.2, 2.2, 5, 0.9, 7.8, 2.2, 8, 5.2, 5, 6.6, 1.5, 8.6, 1.7, 11.8, 5, 13.1, 8.3, 11.8, 8.5, 8.6, 5, 6.6])],
  [smooth([2.1, 12.7, 5.8, 11.2, 8.3, 7, 8.3, 3.2, 5, 0.9, 1.6, 3, 1.9, 6.2, 5, 7.6, 8.1, 5.4])]
];

export function digit(g, n, x, y, k, c, { r = 1.35, o = INK, s = 0 } = {}) {
  g.push().tr(x, y).sc(k);
  for (const p of STROKES[n]) g.tube(p, r);
  g.paint(c, { o, s });
  return g.pop();
}

/** Ficha do número: a cor dele, algarismo branco. (x, y): centro. */
export function tile(g, n, x, y, k = 1, w = 16 * k) {
  g.rrect(x - w / 2, y - 9 * k, w, 18 * k, 3).paint(HUE[n], { s: 1 });
  return digit(g, n, x - 5 * k, y - 7 * k, k, WHITE, { r: 1.6, s: 0 });
}
