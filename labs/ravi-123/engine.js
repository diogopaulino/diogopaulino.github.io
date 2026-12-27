/* ==========================================================================
   Ravi 1·2·3 — motor
   --------------------------------------------------------------------------
   Cada cena é um roteiro (generator) lido de cima para baixo. O que ele
   entrega diz ao motor quanto esperar:
     yield 0.4              espera 0,4 s
     yield (dt) => bool     roda a cada quadro até devolver true
     yield* tween(...)      movimentos, falas, perguntas e contagens prontos

   Regras de tempo
   - Contagem: cada passo dura no mínimo `dur` e só avança quando a voz termina
     o número, com teto de dur + 0,5 s. Número, nota, placa e objeto mudam no
     mesmo quadro.
   - Pergunta: espera o tempo que for, sem relógio. Com 3,5 s de dúvida, a
     mãozinha aponta uma resposta; a cada 9 s a voz repete, até três vezes.
   - Dedo repetido: nos primeiros 0,4 s da pergunta o toque não responde.
   - Toque fora de um número: faísca e pulinho, e a mãozinha aparece na hora.
     No terceiro seguido, o Ravi escolhe o número apontado: ninguém fica preso.
   - Toque durante a animação: faísca com nota, e a cena acelera 1,6×. A
     contagem e a voz nunca aceleram.

   Regras de desempenho
   - Com algo em movimento: um desenho por quadro do monitor, até 60 por
     segundo. Parado, esperando resposta: 20 por segundo.
   ========================================================================== */

import { W, H, R, put, putScaled, dith, tidy } from './pix.js';
import { STRIDE, person, nina } from './cast.js';
import { shadow, plate, puff, spark, finger } from './props.js';
import { Audio } from './audio.js';
import { F } from './falas.js';

const FAST = 1.6;
const FRAME = 1000 / 62;
const IDLE_MS = 34;

/* --------------------------------------------------------------------------
   Estado do motor
   -------------------------------------------------------------------------- */

export const S = { shake: 0, bump: 0, iris: 1, dark: 0, max: 9 };
export const clock = { t: 0 };
let ctx = null;
let script = null;
let wait = null;
let forks = [];
let bits = [];
let fast = false;
let ui = null;

/** Zera o palco. Toda cena começa por aqui. */
export function stage(draw, theme) {
  S.draw = draw;
  S.plate = -1;
  S.plateX = 8;
  S.bump = 0;
  tidy();
  S.dark = 0;
  S.iris = 1;
  S.counting = false;
  S.shake = 0;
  S.live = false;
  forks = [];
  bits = [];
  ui.offer(null);
  if (theme) Audio.setTheme(theme);
}

/* --------------------------------------------------------------------------
   Roteiro
   -------------------------------------------------------------------------- */

function* run(gen, box) {
  yield* gen;
  if (box) box.done = true;
}

/** Avança um generator em dt. Devolve true quando ele termina. */
function advance(slot, dt) {
  for (let guard = 0; guard < 40; guard++) {
    if (!slot.wait) {
      const r = slot.gen.next();
      if (r.done) return true;
      slot.wait = typeof r.value === 'number' ? { left: r.value } : { fn: r.value };
    }
    const w = slot.wait;
    if (w.fn) {
      if (w.fn(dt) !== true) return false;
      dt = 0;
    } else {
      if (w.left > dt) { w.left -= dt; return false; }
      dt -= w.left;
    }
    slot.wait = null;
  }
  return false;
}

/** Roda algo em paralelo ao roteiro. */
export function fork(gen) {
  const box = { done: false };
  forks.push({ gen: run(gen, box), wait: null, box });
  return box;
}
export const join = (...boxes) => () => boxes.every((b) => b.done);

export const ease = {
  line: (k) => k,
  out: (k) => 1 - (1 - k) * (1 - k),
  in: (k) => k * k,
  both: (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)),
  back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2,
  bounce: (k) => {
    if (k < 0.55) return (k / 0.55) ** 2;
    if (k < 0.82) return 1 - 0.18 * (1 - ((k - 0.685) / 0.135) ** 2);
    return 1 - 0.05 * (1 - ((k - 0.91) / 0.09) ** 2);
  }
};

export function* tween(dur, fn, e = ease.line) {
  let t = 0;
  fn(0);
  yield (dt) => {
    t += dt;
    const k = Math.min(1, t / dur);
    fn(e(k), k);
    return k === 1;
  };
}

/* Mola: quem pousa ou leva uma pancada amassa e volta balançando. Só guarda a
 * hora do impacto; o balanço sai do relógio e some sozinho. */
export function jolt(o, amp = 0.2) {
  o.jolt = amp;
  o.joltAt = clock.t;
  wake();
}
export function spring(o) {
  const t = clock.t - o.joltAt;
  return t >= 0 && t < 0.7 ? o.jolt * Math.exp(-t * 7) * Math.cos(t * 26) : 0;
}
/** Desenha com a mola aplicada, em torno do pé do desenho. */
export function putSpring(c, s, x, y, o) {
  const q = spring(o);
  if (Math.abs(q) < 0.02) put(c, s, x, y);
  else putScaled(c, s, x, y, 1 + q, 1 - q);
}

/** Leva props de `o` até os valores de `to`. */
export function* glide(o, to, dur, e = ease.both) {
  const from = {};
  for (const k in to) from[k] = o[k];
  yield* tween(dur, (k) => { for (const p in to) o[p] = from[p] + (to[p] - from[p]) * k; }, e);
}

/** Arco balístico até (x, y), com `h` de altura. */
export function* toss(o, x, y, h, dur) {
  const x0 = o.x, y0 = o.y;
  yield* tween(dur, (k) => {
    o.x = x0 + (x - x0) * k;
    o.y = y0 + (y - y0) * k - h * 4 * k * (1 - k);
  });
}

/* --------------------------------------------------------------------------
   Fala, contagem e pergunta
   -------------------------------------------------------------------------- */

/** Mostra e fala sem travar o roteiro. */
export function say(text, silent) {
  ui.caption(text);
  if (!silent) Audio.speak(text);
}

/** Fala e espera: a voz terminar ou o tempo de leitura, o que for maior. */
export function* tell(text, extra = 0.15) {
  say(text);
  const read = 0.5 + text.length * 0.034;
  let t = 0;
  yield (dt) => {
    t += dt;
    return t >= read + extra && (!Audio.busy() || t > read + 3);
  };
}

/** Conta de 1 a n. `step(i, k)`: k começa em 0 e chega a 1, uma vez cada, em todo passo. */
export function* count(n, dur, step) {
  S.counting = true;
  for (let i = 1; i <= n; i++) {
    S.plate = i;
    S.bump = 1;
    ui.count(i, n);
    Audio.countStep(i);
    let t = 0, k = 0;
    step?.(i, 0);
    yield (dt) => {
      t += dt;
      if (dt && k < 1) step?.(i, (k = Math.min(1, t / dur)));
      return k === 1 && (!Audio.busy() || t >= dur + 0.5);
    };
  }
  S.counting = false;
  confetti(14, S.plateX + 25, 34);
  yield 0.25;
}

const gate = { valid: null, all: null, o: null, spots: null, picked: -1, hint: -1, idle: 0, miss: 0 };
export const pickable = () => gate.valid;
/** Escolhas do nível atual: até 3, até 5 ou até 9. O 0 sempre vale. */
const within = (valid, every) => {
  const few = every ? valid : valid.filter((n) => n <= S.max);
  // O nível baixou no meio da pergunta e não sobrou número: vale a lista toda.
  return few.some((n) => n > 0) ? few : valid;
};

function offer() {
  const { all, o } = gate;
  gate.valid = within(all, o.every);
  gate.spots = (typeof o.spots === 'function' ? o.spots() : o.spots || []).filter((s) => gate.valid.includes(s.n));
  const real = gate.valid.filter((n) => n > 0);
  gate.since = performance.now();
  gate.hint = gate.valid.includes(o.hint) ? o.hint : real[Math.floor(Math.random() * Math.min(5, real.length))];
  ui.offer(gate.valid, o);
}

/**
 * Libera números sem travar o roteiro; `picked()` diz o que veio.
 * names: rótulos · icons(n): figura do botão · spots: áreas tocáveis na cena, lista ou função ·
 * hint: resposta que a mãozinha aponta · every: ignora o nível ·
 * zero: o 0 é quantidade (sem isso ele é ação e aparece sem algarismo).
 */
export function listen(valid, o = {}) {
  Object.assign(gate, { all: valid, o, picked: -1, idle: 0, miss: 0, shown: false });
  offer();
}
export function picked() {
  const n = gate.picked;
  gate.picked = -1;
  return n;
}
export function hush() {
  gate.valid = gate.spots = null;
  ui.offer(null);
}
/** Troca o maior número em jogo; vale já para a pergunta que está no ar. */
export function setMax(n) {
  S.max = n;
  if (gate.valid) offer();
  wake();
}
const point = () => { if (gate.valid && gate.hint >= 0) { gate.shown = true; ui.point(gate.hint); } };

/** Pergunta e espera um número válido. */
export function* ask(text, valid, o = {}) {
  fast = false;
  say(text);
  listen(valid, o);
  let again = 0, talk = 0, n = -1;
  yield (dt) => {
    gate.idle += dt;
    talk += dt;
    if (gate.idle > 3.5) point();
    if (talk > 9 && again < 3) { talk = 0; Audio.speak(again++ % 2 ? text : F.touch); }
    n = picked();
    return n >= 0;
  };
  hush();
  Audio.stopSpeech();
  Audio.pop();
  return n;
}

export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Dedo que ainda batucava quando a pergunta apareceu: não vale como resposta. */
const soon = () => gate.valid && performance.now() - gate.since < 400;
/** Dedo ou mouse num botão. */
export function tap(n) {
  if (soon()) return false;
  return press(n);
}

/** Número vindo do teclado, dos botões ou da cena. */
export function press(n) {
  Audio.init();
  if (!gate.valid || gate.picked >= 0) return false;
  if (!gate.valid.includes(n)) { astray(); return false; }
  gate.picked = n;
  gate.idle = gate.miss = 0;
  ui.point(-1);
  wake();
  return true;
}

/** Toque que não é resposta: brinca, mostra o caminho e, no terceiro, resolve. */
function astray() {
  Audio.boing();
  if (S.ravi && !S.ravi.z) fork(hop(S.ravi, 9, 0.32));
  point();
  if (++gate.miss < 3 || gate.o.free) return;
  press(gate.hint);
}

let sparkNote = 0;
/** Toque na cena, em coordenadas do palco. */
export function touch(x, y, pad) {
  Audio.init();
  sparkle(x, y, 5, 9);
  wake();
  if (!gate.valid) {
    fast = true;
    Audio.twinkle(sparkNote++);
    return;
  }
  if (soon()) return;
  const n = spotAt(x, y, pad);
  if (n === null) astray();
  else press(n);
}
/** Barra de espaço e Enter: aceleram a animação. */
export function hurry() {
  Audio.init();
  if (!gate.valid) fast = true;
}

export function spotAt(x, y, pad = 0) {
  let best = null, near = 1e9;
  for (const s of gate.spots || []) {
    if (x < s.x - pad || x > s.x + s.w + pad || y < s.y - pad || y > s.y + s.h + pad) continue;
    const d = (x - s.x - s.w / 2) ** 2 + (y - s.y - s.h / 2) ** 2;
    if (d < near) { near = d; best = s; }
  }
  return best ? best.n : null;
}

let focus = -1;
export function setFocus(n) {
  if (n === focus) return;
  focus = n;
  wake();
}

/* --------------------------------------------------------------------------
   Atores
   -------------------------------------------------------------------------- */

/* Quadros por segundo de cada pose. O que anda ou sobe não está aqui: o quadro
   sai da distância percorrida, e por isso o pé não escorrega. */
const FPS = {
  idle: 1.7, front: 1.7, think: 1.7, rest: 2, sleep: 0.9, cheer: 5, dance: 5, groove: 11, wave: 6, shock: 8, float: 5,
  drive: 5, pedal: 10, juggle: 10, ride: 6, skate: 5, munch: 6, offer: 3, hang: 4, read: 2
};
const FRAMES = { groove: 8, dance: 4, pedal: 8, juggle: 8, skate: 8 };
const GAIT = 16;
/** Lista de desenhos de uma pose, para prepare(). */
export const frames = (id, poses, o = {}) => poses.flatMap((pose) => {
  const gait = MOVES.has(pose) && pose !== 'climb';
  return Array.from({ length: gait ? GAIT : FRAMES[pose] || 2 }, (_, i) => () => person(id, pose, gait ? i / 2 : i, o));
});
const MOVES = new Set(['walk', 'tiptoe', 'carry', 'push', 'climb']);

export class Actor {
  constructor(id, x, y, o = {}) {
    Object.assign(this, { id, x, y, z: 0, pose: 'idle', flip: false, dist: 0, on: true, ground: 26, seed: x * 0.37 }, o);
    if (id === 'ravi') S.ravi = this;
  }

  get frame() {
    if (this.pose === 'climb') return Math.floor(this.dist / 13) & 1;
    if (MOVES.has(this.pose)) return (Math.floor((this.dist / STRIDE) * GAIT) & (GAIT - 1)) / 2;
    const n = FRAMES[this.pose] || 2;
    return Math.floor((clock.t + this.seed) * (FPS[this.pose] || 1)) % n;
  }

  draw(c) {
    if (!this.on) return;
    if (this.ground) put(c, shadow(this.ground), this.x, this.y);
    let pose = this.pose, f = this.frame;
    if (pose === 'idle' && (clock.t + this.seed) % 4.6 < 0.11) { pose = 'blink'; f = 0; }
    if (pose === 'bust') f = (clock.t + this.seed) % 4.2 < 0.12 ? 1 : 0;
    putSpring(c, person(this.id, pose, f, this), this.x, this.y - this.z, this);
  }
}

/**
 * Nina, a cachorrinha: segue o Ravi por conta própria. Corre quando ele se
 * afasta, senta e abana o rabo quando ele para, e comemora junto.
 */
export class Pup {
  constructor(boss, x, y, o = {}) {
    Object.assign(this, { boss, x, y, on: true, flip: false, at: clock.t, joy: 0, gap: 27, side: -1 }, o);
  }

  /** Um pulinho com latido. */
  yap() {
    this.joy = clock.t + 0.9;
    Audio.bark();
  }

  draw(c) {
    const dt = clock.t - this.at, b = this.boss;
    this.at = clock.t;
    if (!this.on) return;
    let run = false;
    if (b) {
      const back = MOVES.has(b.pose) ? (b.flip ? 1 : -1) : this.side, went = b.dist !== this.seen;
      this.seen = b.dist;
      const dx = b.x + back * this.gap - this.x, dy = b.y + 3 - this.y;
      if (dt > 0.4) { this.x += dx; this.y += dy; }
      else if (Math.abs(dx) > (this.busy ? 1 : 7)) {
        run = this.busy = true;
        this.x += Math.sign(dx) * Math.min(Math.abs(dx), Math.max(34, Math.abs(dx) * 3.4) * dt);
        this.y += dy * Math.min(1, dt * 6);
        this.flip = dx < 0;
      } else {
        if (this.busy) this.flip = b.x < this.x;
        this.busy = false;
        // O mundo passa e ela fica no lugar: corre junto
        run = went && (this.pull > 0 || b.pose === 'push');
        if (run) this.flip = false;
      }
    }
    const glad = clock.t < this.joy || (b && !run && ['cheer', 'dance'].includes(b.pose));
    const hopping = glad ? Math.abs(Math.sin(clock.t * 11)) * 6 : 0;
    put(c, shadow(20), this.x, this.y);
    const pose = run ? 'run' : glad ? 'joy' : this.pose || 'sit';
    put(c, nina(pose, Math.floor(clock.t * (run ? 15 : pose === 'sleep' ? 1.2 : 7)) % (run ? 8 : pose === 'sleep' ? 2 : 4), this.flip), this.x, this.y - hopping);
  }
}

/** Anda até (x, y) em velocidade constante, com o quadro preso ao passo. */
export function* walk(a, x, { y = a.y, v = 66, pose = 'walk', end = 'idle', turn = true } = {}) {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d < 1) return;
  if (turn && Math.abs(dx) > 2) a.flip = dx < 0;
  a.pose = pose;
  const x0 = a.x, y0 = a.y;
  let p = 0;
  yield (dt) => {
    const s = Math.min(d - p, v * dt);
    p += s;
    a.dist += s;
    a.x = x0 + (dx * p) / d;
    a.y = y0 + (dy * p) / d;
    return p >= d - 0.01;
  };
  if (end) a.pose = end;
}

export function* hop(a, h = 14, dur = 0.36) {
  yield* tween(dur, (k) => { a.z = h * 4 * k * (1 - k); });
  a.z = 0;
  land(a, h / 90);
}
/** Pouso: amassa e levanta poeira. */
export function land(a, amp = 0.2) {
  jolt(a, amp);
  if (amp > 0.12) burst(a.x, a.y, DUST, 6, 0.5);
}

/** Desenha atores e objetos em ordem de profundidade. */
export function cast(c, ...list) {
  list.flat().filter((a) => a && a.on !== false).sort((a, b) => a.y - b.y).forEach((a) => a.draw(c));
}

/* --------------------------------------------------------------------------
   Partículas
   -------------------------------------------------------------------------- */

const PAPER = [R.red, R.yellow, R.blue, R.green, R.pink, R.orange, R.purple, R.cyan].map((r) => {
  const v = r[1];
  return `rgb(${v & 255},${(v >> 8) & 255},${(v >> 16) & 255})`;
});

export function confetti(n = 60, x = -1, y = -8) {
  for (let i = 0; i < n; i++) {
    const burst = x >= 0;
    bits.push({
      kind: 0, x: burst ? x : Math.random() * W, y: burst ? y : y - Math.random() * 90,
      vx: burst ? (Math.random() - 0.5) * 190 : 0, vy: burst ? -60 - Math.random() * 120 : 34 + Math.random() * 34,
      g: burst ? 210 : 0, c: PAPER[i & 7], s: Math.random() * 6, life: burst ? 1.5 : 5
    });
  }
}
export const DUST = ['#e8d8b8', '#cdb894', '#fff4dc'];
/** Estilhaços do impacto: saem do ponto e caem logo. */
export function burst(x, y, colors, n = 8, power = 1) {
  for (let i = 0; i < n && bits.length < 240; i++) {
    bits.push({
      kind: 0, x, y, vx: (Math.random() - 0.5) * 170 * power, vy: -(30 + Math.random() * 110) * power,
      g: 300, c: colors[i % colors.length], s: Math.random() * 6, life: 0.35 + Math.random() * 0.3
    });
  }
}
/** Fumacinha sem som. */
export function steam(x, y, n = 1) {
  for (let i = 0; i < n && bits.length < 240; i++) bits.push({ kind: 1, x: x + (Math.random() - 0.5) * 10, y, age: -i * 0.09, life: 0.6 });
}
export function poof(x, y, n = 1) {
  Audio.poof();
  for (let i = 0; i < n; i++) bits.push({ kind: 1, x: x + (n > 1 ? (i - (n - 1) / 2) * 40 : 0), y: y - (i & 1) * 12, age: -i * 0.04, life: 0.6 });
}
export function sparkle(x, y, n = 6, r = 16) {
  for (let i = 0; i < n; i++) {
    bits.push({ kind: 2, x: x + (Math.random() - 0.5) * r * 2, y: y + (Math.random() - 0.5) * r * 2, age: -i * 0.05, life: 0.45, c: i });
  }
}

function moveBits(dt) {
  let live = 0;
  for (const b of bits) {
    b.age = (b.age || 0) + dt;
    if (b.age > b.life || b.y > H + 6) continue;
    bits[live++] = b;
    if (b.kind) continue;
    b.vy += b.g * dt;
    b.y += b.vy * dt;
    b.x += (b.vx + Math.sin(b.age * 4 + b.s) * 22) * dt;
  }
  bits.length = live;
}

function drawBits(c) {
  for (const b of bits) {
    if (b.age === undefined || b.age < 0) continue;
    if (b.kind === 1) put(c, puff(Math.min(5, Math.floor((b.age / b.life) * 6))), b.x, b.y - b.age * 14);
    else if (b.kind === 2) put(c, spark(b.c, Math.min(4, Math.floor((b.age / b.life) * 5))), b.x, b.y);
    else {
      const flat = Math.sin(b.age * 9 + b.s) > 0;
      c.fillStyle = b.c;
      c.fillRect(b.x | 0, b.y | 0, flat ? 3 : 2, flat ? 2 : 3);
    }
  }
}

/* --------------------------------------------------------------------------
   Cortinas: pontilhado 4×4, como nos VGA, para a luz; íris entre as cenas
   -------------------------------------------------------------------------- */

const veils = [];
/** Cobre a tela com `level` 0..1 da cor pedida, em pontos. */
export function veil(c, level, color = 'rgb(16,10,24)') {
  const n = Math.round(level * 16);
  if (n <= 0) return;
  if (n < 16) {
    const key = color + n;
    let p = veils[key];
    if (!p) {
      const t = document.createElement('canvas');
      t.width = t.height = 4;
      const g = t.getContext('2d');
      g.fillStyle = color;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (n / 16 > dith(x, y)) g.fillRect(x, y, 1, 1);
      p = veils[key] = c.createPattern(t, 'repeat');
    }
    c.fillStyle = p;
  } else c.fillStyle = color;
  c.fillRect(0, 0, W, H);
}
/** Escurece por igual, sem pontilhado (luz apagada em cena). */
export function shade(c, a) {
  c.fillStyle = `rgba(14,12,44,${a})`;
  c.fillRect(0, 0, W, H);
}
/** Íris de desenho animado, linha a linha, centrada no Ravi. */
function iris(c, k) {
  if (k <= 0) return;
  const a = S.ravi, x = a ? Math.max(50, Math.min(W - 50, a.x)) : W / 2, y = a ? Math.max(60, Math.min(H - 50, a.y - 34)) : H / 2;
  const r = (1 - k) * 250;
  for (const [q, color] of [[r, '#ffcc2e'], [r + 3, 'rgb(16,10,24)']]) {
    c.fillStyle = color;
    for (let j = 0; j < H; j++) {
      const h = q * q - (j - y) ** 2, w = h > 0 && k < 1 ? Math.round(Math.sqrt(h)) : -1;
      if (w < 0) { c.fillRect(0, j, W, 1); continue; }
      if (x - w > 0) c.fillRect(0, j, x - w, 1);
      if (x + w < W) c.fillRect(x + w, j, W - x - w, 1);
    }
  }
}
export function* open(dur = 0.5) { yield* tween(dur, (k) => { S.iris = 1 - k; }, ease.out); S.iris = 0; }
export function* close(dur = 0.42) {
  yield* tween(dur, (k) => { S.iris = k; }, ease.out);
  yield 0.05;
}

/* --------------------------------------------------------------------------
   Laço
   -------------------------------------------------------------------------- */

const corner = (c, s) => {
  const x = s.x - 2, y = s.y - 2, w = s.w + 4, h = s.h + 4, l = 6;
  for (const [o, col] of [[1, '#1a1022'], [0, '#fff3a8']]) {
    c.fillStyle = col;
    for (const [px, py, a, b] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
      c.fillRect(a > 0 ? px + o : px - l + o, py + (b > 0 ? 0 : -2) + o, l, 2);
      c.fillRect(px + (a > 0 ? 0 : -2) + o, b > 0 ? py + o : py - l + o, 2, l);
    }
  }
};

function paint() {
  const c = ctx;
  c.setTransform(1, 0, 0, 1, S.shake > 0 ? Math.round(Math.sin(S.shake * 60) * 2) : 0, 0);
  S.draw?.(c);
  if (S.plate >= 0) {
    put(c, plate(S.plate), S.plateX, 8 - Math.round(Math.sin(S.bump * Math.PI) * 5));
  }
  drawBits(c);
  if (gate.spots) {
    const at = focus >= 0 ? focus : gate.shown ? gate.hint : -1, s = at >= 0 && gate.spots.find((q) => q.n === at);
    if (s && clock.t % 0.6 < 0.42) corner(c, s);
    if (s && gate.shown && at === gate.hint) put(c, finger(), Math.min(W - 14, s.x + s.w / 2 + 3), Math.min(H - 16, s.y + s.h * 0.62) + Math.abs(Math.sin(clock.t * 4)) * 5);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  veil(c, S.dark);
  iris(c, S.iris);
}

function step(dt) {
  clock.t += dt;
  S.shake = Math.max(0, S.shake - dt);
  S.bump = Math.max(0, S.bump - dt * 5);
  moveBits(dt);
  const d = gate.valid || S.counting ? dt : dt * (fast ? FAST : 1);
  const now = forks;
  forks = [];
  const alive = now.filter((f) => !f.box.done && !advance(f, d));
  forks = alive.concat(forks);
  const slot = { gen: script, wait };
  const over = advance(slot, d);
  wait = slot.wait;
  return over;
}

/** Quieto: só a pergunta no ar, sem nada em movimento. */
const still = () => gate.valid && !forks.length && !bits.length && !S.live && S.shake <= 0;

/* Desenhos feitos antes da hora, no tempo que sobra de cada quadro. */
let jobs = [];
/** Agenda desenhos: os da cena que vai abrir trocam a fila; `after` vai para o fim. */
export function prepare(list, after) { jobs = after ? jobs.concat(list) : list; }
function advanceJobs(until) {
  while (jobs.length && performance.now() < until) jobs.shift()();
}
/** Termina a fila de uma vez: só com a tela coberta, em fatias por quadro. */
export function* settle(max = 1.2) {
  let t = 0;
  yield (dt) => {
    t += dt;
    advanceJobs(performance.now() + 12);
    return !jobs.length || t > max;
  };
}

let raf = 0, timer = 0, last = 0, paused = true;

function loop(now) {
  raf = 0;
  if (paused) return;
  const gap = now - last;
  if (gap >= FRAME - 3) {
    const dt = last ? Math.min(gap, 120) / 1000 : 1 / 60;
    last = now;
    step(dt);
    paint();
  }
  advanceJobs(performance.now() + 4);
  if (still()) timer = setTimeout(() => { timer = 0; next(); }, IDLE_MS);
  else next();
}
const next = () => { if (!raf && !paused) raf = requestAnimationFrame(loop); };

export function wake() {
  if (!timer) return;
  clearTimeout(timer);
  timer = 0;
  next();
}
export function pause() {
  paused = true;
  cancelAnimationFrame(raf);
  clearTimeout(timer);
  raf = timer = 0;
}
export function resume() {
  if (!paused) return;
  paused = false;
  last = 0;
  next();
}

/** Troca o roteiro inteiro (início, reinício e testes). */
export function play(gen) {
  script = gen;
  S.counting = false;
  wait = null;
  fast = false;
  forks = [];
  bits = [];
  hush();
  Audio.stopSpeech();
  wake();
}

export function boot(context, hooks) {
  ctx = context;
  ui = hooks;
}

/** Foto da tela atual, sem moldura. */
export function snapshot() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  c.getContext('2d', { willReadFrequently: true }).drawImage(ctx.canvas, 0, 0);
  return c;
}

/** Avança o jogo sem esperar o relógio (testes e capturas). */
export function skip(seconds) {
  for (let t = 0; t < seconds; t += 1 / 30) {
    step(1 / 30);
    advanceJobs(performance.now() + 4);
  }
  paint();
}
