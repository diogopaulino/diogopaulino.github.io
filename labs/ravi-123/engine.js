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
   - Pergunta: espera o tempo que for, sem relógio, e repete a voz a cada 11 s,
     no máximo duas vezes.
   - Toque na tela durante a animação: acelera 2,4× até a próxima pergunta.
     Nunca pula uma contagem.

   Regras de desempenho
   - Com algo em movimento: um desenho por quadro do monitor, até 60 por
     segundo. Parado, esperando resposta: 10 por segundo.
   ========================================================================== */

import { W, H, R, put, dith } from './pix.js';
import { STRIDE, person } from './cast.js';
import { shadow, plate, puff, spark } from './props.js';
import { Audio } from './audio.js';

const FAST = 2.4;
const FRAME = 1000 / 62;
const IDLE_MS = 100;

/* --------------------------------------------------------------------------
   Estado do motor
   -------------------------------------------------------------------------- */

export const S = { shake: 0, bump: 0 };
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
  S.dark = 1;
  S.shake = 0;
  S.live = false;
  forks = [];
  bits = [];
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
  const read = 0.7 + text.length * 0.038;
  let t = 0;
  yield (dt) => {
    t += dt;
    return t >= read + extra && (fast || !Audio.busy() || t > read + 3);
  };
}

/** Conta de 1 a n. `step(i, k)`: k começa em 0 e chega a 1, uma vez cada, em todo passo. */
export function* count(n, dur, step) {
  for (let i = 1; i <= n; i++) {
    S.plate = i;
    S.bump = 1;
    ui.count(i);
    Audio.countStep(i);
    let t = 0, k = 0;
    step?.(i, 0);
    yield (dt) => {
      t += dt;
      if (dt && k < 1) step?.(i, (k = Math.min(1, t / dur)));
      return k === 1 && (fast || !Audio.busy() || t >= dur + 0.5);
    };
  }
  yield 0.25;
}

const gate = { valid: null, names: null, spots: null, picked: -1, deny: null };
export const pickable = () => gate.valid;

/** Libera números sem travar o roteiro; `picked()` diz o que veio. */
export function listen(valid, { names = {}, spots = [], deny = null } = {}) {
  gate.valid = valid;
  gate.spots = spots;
  gate.picked = -1;
  gate.deny = deny;
  ui.offer(valid, names);
}
export function picked() {
  const n = gate.picked;
  gate.picked = -1;
  return n;
}
export function hush() {
  gate.valid = null;
  gate.spots = null;
  ui.offer(null);
}

/** Pergunta e espera um número válido. */
export function* ask(text, valid, o = {}) {
  fast = false;
  say(text);
  listen(valid, o);
  let idle = 0, again = 0, n = -1;
  yield (dt) => {
    idle += dt;
    if (idle > 11 && again < 2) { idle = 0; again++; Audio.speak(text); }
    n = picked();
    return n >= 0;
  };
  hush();
  Audio.stopSpeech();
  Audio.pop();
  return n;
}

export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Número vindo do teclado, dos botões ou da cena. */
export function press(n) {
  Audio.init();
  if (!gate.valid || gate.picked >= 0) return false;
  if (gate.valid.includes(n)) {
    gate.picked = n;
    wake();
    return true;
  }
  Audio.bonk();
  S.shake = 0.3;
  gate.deny?.(n);
  wake();
  return false;
}

/** Toque fora dos números: acelera a animação. */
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
const MOVES = new Set(['walk', 'tiptoe', 'carry', 'push', 'climb']);

export class Actor {
  constructor(id, x, y, o = {}) {
    Object.assign(this, { id, x, y, z: 0, pose: 'idle', flip: false, dist: 0, on: true, ground: 26, seed: x * 0.37 }, o);
  }

  get frame() {
    if (this.pose === 'climb') return Math.floor(this.dist / 13) & 1;
    if (MOVES.has(this.pose)) return Math.floor((this.dist / STRIDE) * 8) & 7;
    const n = FRAMES[this.pose] || 2;
    return Math.floor((clock.t + this.seed) * (FPS[this.pose] || 1)) % n;
  }

  draw(c) {
    if (!this.on) return;
    if (this.ground) put(c, shadow(this.ground), this.x, this.y);
    let pose = this.pose, f = this.frame;
    if (pose === 'idle' && (clock.t + this.seed) % 3.6 < 0.14) { pose = 'blink'; f = 0; }
    if (pose === 'bust') f = (clock.t + this.seed) % 3.2 < 0.16 ? 1 : 0;
    put(c, person(this.id, pose, f, this), this.x, this.y - this.z);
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
   Cortina: some por pontilhado 4×4, como nos VGA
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
export function* open(dur = 0.38) { yield* tween(dur, (k) => { S.dark = 1 - k; }); }
export function* close(dur = 0.32) {
  yield* tween(dur, (k) => { S.dark = k; });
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
  if (focus >= 0 && gate.spots) {
    const s = gate.spots.find((q) => q.n === focus);
    if (s && clock.t % 0.6 < 0.42) corner(c, s);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  veil(c, S.dark);
}

function step(dt) {
  clock.t += dt;
  S.shake = Math.max(0, S.shake - dt);
  S.bump = Math.max(0, S.bump - dt * 5);
  moveBits(dt);
  const d = gate.valid ? dt : dt * (fast ? FAST : 1);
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
  c.getContext('2d').drawImage(ctx.canvas, 0, 0);
  return c;
}

/** Avança o jogo sem esperar o relógio (testes e capturas). */
export function skip(seconds) {
  for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30);
  paint();
}
