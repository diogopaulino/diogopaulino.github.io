/* ==========================================================================
   Ravi 1·2·3 — cenas
   --------------------------------------------------------------------------
   A festa surpresa, na ordem dos clássicos educativos de DOS:

     sala → esquina → (viagem → fábrica | mercado | correio)* → festa

   Regra única: o número apertado é a quantidade que aparece, contada em voz
   alta. Exceções, sempre com a figura da opção no botão: placas da esquina,
   prateleira da fábrica, máquinas e convidados.

   O nível (S.max) limita os números a 3, 5 ou 9. Só aparece botão do que dá
   para fazer agora. A Nina, cachorrinha do Ravi, acompanha a história toda.

   - Ovelhas: a mesma escolha decide de quem é a festa.
   - Esquina: 1 fábrica, 2 mercado, 3 correio, só o que falta. Com os três
     feitos, só o 4: a festa.
   - Rodas: o veículo tem exatamente N rodas. 0 vai a pé.
   - Fábrica: brinquedo N da prateleira. A máquina N age N vezes. 0 embrulha.
   - Mercado: N de cada comida e N balões.
   - Correio: um convidado por carta, casa N do mapa. 0 encerra a lista.
   - Festa: cada convidado come N, até o que foi comprado. Depois N velinhas.
   ========================================================================== */

import { W, H, R, INK, WHITE, put, putScaled, sprite, textMid, digit } from './pix.js';
import { GUESTS, person, nina, wear, worn, outfit, SUITS, headOf, hatOf, elephant, toucan, capybara } from './cast.js';
import {
  TOYS, FOODS, VEHICLES, toy, food, balloon, gift, envelope, lollipop, sheep, candle, cake, tag, wheel, chassis, skate,
  tool, dough, press as pressArt, boot, cart, mailVan, hand, zed, shadow, camera, butterfly, puff, spark
} from './props.js';
import {
  place, strip, chair, cactus, fridge, banner, lamp, sign, signpost, facade, gondola, slot, counter, bag, mailbox,
  thought, bubbles, portrait, tray, dish, ladder, box, dream, logo, ADDRESS, STOPS, GROUND, ROAD
} from './places.js';
import {
  S, clock, stage, fork, join, ease, tween, glide, toss, say, tell, count, ask, listen, picked, hush, DIGITS,
  Actor, Pup, walk, hop, cast, confetti, poof, sparkle, shade, open, close, snapshot,
  frames, prepare, settle
} from './engine.js';
import { Audio } from './audio.js';
import { F, LINES, THINGS, qty } from './falas.js';

/* --------------------------------------------------------------------------
   A festa em preparo
   -------------------------------------------------------------------------- */

export const party = {};
export function reset() {
  Object.assign(party, { star: -1, toy: -1, food: null, guests: [], away: null, wheels: 0, photo: null });
}
reset();
export const checks = () => [party.toy >= 0, !!party.food, party.guests.length > 0];
const ready = () => checks().every(Boolean);

const beat = (hz, n = 2, seed = 0) => Math.floor((clock.t + seed) * hz) % n;
const spot = (n, x, y, w, h) => ({ n, x, y, w, h });
const some = (list) => list[Math.floor(Math.random() * list.length)];
const levels = () => DIGITS.slice(0, S.max);

/** Borboletas: vida no ar enquanto a cena espera. */
const flutter = (c, n, x, y, w, h) => {
  for (let i = 0; i < n; i++) {
    const t = clock.t * (0.33 + i * 0.07) + i * 2.4;
    put(c, butterfly(i, beat(9, 2, i * 0.1)), x + (0.5 + Math.sin(t) * 0.5) * w, y + (0.5 + Math.sin(t * 2.3 + i) * 0.5) * h);
  }
};

/* --------------------------------------------------------------------------
   Quarto: a fantasia do cabide, que o Ravi usa até o fim da festa
   -------------------------------------------------------------------------- */

const HOOK = (i) => 112 + i * 35;

function* closet() {
  reset();
  const ravi = new Actor('ravi', 46, 184, { pose: 'wave' }), dog = new Pup(null, 82, 190, { flip: true });
  const o = { logo: -46, gone: -1, x: 0, y: 0, k: 1 };
  stage((c) => {
    c.drawImage(place('bedroom'), 0, 0);
    SUITS.forEach((_, i) => {
      if (i === o.gone) return;
      put(c, outfit(i), HOOK(i), 46 + Math.round(Math.sin(clock.t * 1.6 + i) * 0.7));
      put(c, plaque(i + 1), HOOK(i), 122);
    });
    cast(c, dog, ravi);
    if (o.gone >= 0 && o.k > 0) putScaled(c, outfit(o.gone), o.x, o.y, o.k);
    if (o.logo > -46) {
      shade(c, 0.5 * Math.max(0, (o.logo + 46) / 118));
      cast(c, dog, ravi);
      put(c, logo(), 160, o.logo + (S.ready ? 0 : Math.sin(clock.t * 1.8) * 2));
    }
  }, 'town');
  fork(open(0.7));
  // O primeiro toque liga o som; a pergunta já sai falada.
  if (!S.ready) {
    yield* tween(0.8, (k) => { o.logo = -46 + 118 * k; }, ease.bounce);
    yield () => S.ready;
    yield* tween(0.28, (k) => { o.logo = 72 - 118 * k; }, ease.in);
  }
  dog.yap();
  ravi.pose = 'up';
  const n = yield* ask(F.suitAsk, SUITS.map((_, i) => i + 1), {
    every: true, names: Object.fromEntries(SUITS.map((_, i) => [i + 1, F.suit(i)])), icons: (i) => outfit(i - 1),
    spots: SUITS.map((_, i) => spot(i + 1, HOOK(i) - 17, 44, 34, 92))
  });
  Object.assign(o, { gone: n - 1, x: HOOK(n - 1), y: 46 });
  Audio.countStep(n);
  ravi.pose = 'catch';
  yield* toss(o, 46, 128, 34, 0.55);
  Audio.poof();
  poof(46, 152, 2);
  o.k = 0;
  wear(n - 1);
  prepare(frames('ravi', ['shock', 'cheer', 'walk', 'idle']));
  ravi.pose = 'shock';
  yield* hop(ravi, 14, 0.4);
  confetti(26, ravi.x, 130);
  Audio.fanfare();
  ravi.pose = 'cheer';
  dog.yap();
  yield* tell(F.suit(n - 1), 0.2);
  yield* tell(F.suitCool);
  dog.boss = ravi;
  yield* walk(ravi, 344, { v: 124 });
  yield* close();
  return 'room';
}
const plaque = (n) => sprite(`plaque${n}`, 20, 22, 10, 11, (g) => {
  g.rrect(-8, -9, 16, 18, 3).paint(R.white, { s: 2 });
  digit(g, n, -5, -7, 1, R.red[1], { r: 1.7, o: null });
});

/* --------------------------------------------------------------------------
   Sala: ovelhas, sonho e bom dia
   -------------------------------------------------------------------------- */

const CHAIR = [116, 164];

function drawRoom(c, o) {
  c.drawImage(place(o.night ? 'roomNight' : 'room'), 0, 0);
  put(c, chair('back'), ...CHAIR);
  if (o.sit) o.sit.draw(c);
  put(c, chair('front'), ...CHAIR);
}

function* room() {
  Object.assign(party, { star: -1 });
  const ravi = new Actor('ravi', CHAIR[0] - 2, CHAIR[1] - 17, { pose: 'awake', ground: 0 });
  const dog = new Pup(null, 192, 186, { pose: 'sleep', flip: true });
  const o = { night: true, sit: ravi, flock: [], cloud: 0, star: 0 };
  stage((c) => {
    drawRoom(c, o);
    put(c, cactus(o.night ? 3 : beat(3, 3)), 252, 188);
    dog.draw(c);
    if (!o.sit) ravi.draw(c);
    if (ravi.pose === 'sleep' && !o.cloud) {
      for (let i = 0; i < 3; i++) {
        const k = (clock.t * 0.4 + i / 3) % 1;
        put(c, zed(1 + (k > 0.5 ? 1 : 0)), 132 + k * 20 + Math.sin(k * 9) * 3, 96 - k * 24);
      }
    }
    if (o.cloud > 0) {
      putScaled(c, dream(), 128 + (1 - o.cloud) * 6, 4 + (1 - o.cloud) * 86, o.cloud);
      if (o.cloud === 1) {
        c.save();
        c.beginPath();
        c.rect(124, 6, 170, 60);
        c.clip();
        // Cada ovelha pula a cerca e fica no pasto, para a conta aparecer inteira
        for (const s of o.flock) {
          const j = Math.max(0, Math.min(1, (s.x - 172) / 66));
          put(c, sheep(s.x < s.to ? (j > 0 && j < 1 ? 1 : beat(9)) : 0), s.x, 51 + (s.y - 51) * j - Math.sin(j * Math.PI) * 26);
        }
        c.restore();
      }
    }
    if (o.star) {
      const g = GUESTS[party.star];
      put(c, bubbles(), ravi.x + 22, 84);
      putScaled(c, thought(76, 58), 172, 14, 1);
      put(c, headOf(g.id, { k: 1, hat: hatOf(party.star) }), 210, 48);
      put(c, tag(g.name), 210, 74);
    }
  }, 'lullaby');
  yield* open(0.6);
  ravi.pose = 'yawn';
  Audio.yawn();
  yield* tell(F.nap);
  yield* tween(0.35, (k) => { o.cloud = Math.max(0.01, k); }, ease.back);
  o.cloud = 1;
  ravi.pose = 'awake';
  const n = yield* ask(F.sheepAsk, DIGITS);
  ravi.pose = 'sleep';
  yield* tell(F.sheepGo, 0);
  yield* count(n, 0.85, (i, k) => {
    if (k === 0) {
      const at = i - 1, s = { x: 128, to: 286 - (at % 3) * 19, y: 47 + Math.floor(at / 3) * 7 };
      o.flock.push(s);
      Audio.sheep();
      fork(glide(s, { x: s.to }, 1.1, ease.line));
    }
  });
  yield 0.5;
  yield* tell(qty(n, THINGS.sheep));
  yield* tell(some(F.praise));
  party.star = n - 1;
  yield* tween(0.2, (k) => { o.cloud = 1 - k; }, ease.in);
  o.cloud = 0;

  // Amanhece
  yield* tween(0.25, (k) => { S.dark = k * 0.7; });
  o.night = false;
  dog.pose = 'sit';
  dog.yap();
  S.plate = -1;
  Audio.setTheme('town');
  ravi.pose = 'yawn';
  yield* tween(0.25, (k) => { S.dark = 0.7 - k * 0.7; });
  yield 0.6;
  ravi.pose = 'awake';
  yield* tell(F.morning);
  o.sit = null;
  ravi.ground = 26;
  ravi.pose = 'front';
  Audio.boing();
  yield* toss(ravi, 156, 178, 26, 0.45);
  ravi.pose = 'think';
  o.star = 1;
  Audio.magic();
  yield* tell(F.birthday(party.star), 0.4);
  o.star = 0;
  ravi.pose = 'cheer';
  Audio.success();
  yield* tell(F.partyIdea);
  ravi.pose = 'wave';
  say(F.ninaToo);
  dog.yap();
  yield 0.7;
  dog.boss = ravi;
  yield* walk(ravi, 306, { y: 172, v: 92 });
  yield* close();
  return 'corner';
}

/* --------------------------------------------------------------------------
   Esquina
   -------------------------------------------------------------------------- */

function street(c, cam) {
  c.drawImage(place('sky'), 0, 0);
  strip(c, 'trees', cam * 0.55, 12);
  strip(c, 'near', cam);
}
/* Figura de cada destino no botão. */
const GOAL_ART = [() => gift(1), () => bag(3), () => envelope(1.4), () => cake()];

function* corner() {
  const done = checks(), all = ready();
  const ravi = new Actor('ravi', -20, 161), dog = new Pup(ravi, -52, 164);
  const o = { hit: -1, wob: 0, party: all ? -40 : -99 };
  const rows = [22, 47, 72, 97];
  stage((c) => {
    street(c, 0);
    flutter(c, 2, 30, 78, 130, 34);
    put(c, lamp(), 26, GROUND - 2);
    put(c, signpost(), 226, GROUND + 4);
    for (let i = 0; i < 4; i++) {
      if (i === 3 && !all) continue;
      const w = i === o.hit ? Math.round(Math.sin(o.wob * 26) * 3 * (1 - o.wob)) : 0;
      put(c, sign(i, done[i]), 226 + (i === 3 ? -8 : 6) + w, i === 3 ? o.party : rows[i]);
    }
    cast(c, dog, ravi);
  }, 'town');
  fork(open());
  yield* walk(ravi, 116, { v: 88 });
  if (all) {
    yield* tween(0.6, (k) => { o.party = -40 + 137 * k; }, ease.bounce);
    Audio.fanfare();
    confetti(40, 220, 90);
    ravi.pose = 'cheer';
    yield 0.6;
  }
  ravi.pose = 'up';
  const left = all ? [4] : [1, 2, 3].filter((n) => !done[n - 1]);
  const n = yield* ask(all ? F.ready : F.where, left, {
    every: true, hint: left[0], names: { 1: 'fábrica', 2: 'mercado', 3: 'correio', 4: 'festa' }, icons: (i) => GOAL_ART[i - 1](),
    spots: left.map((i) => spot(i, 168, rows[i - 1] - 11, 120, 23))
  });
  o.hit = n - 1;
  S.plate = -1;
  Audio.countStep(n);
  dog.yap();
  ravi.pose = 'offer';
  ravi.flip = n === 4;
  yield* tween(0.5, (k) => { o.wob = k; });
  say(F.goTo(n - 1));
  fork(walk(ravi, n === 4 ? -30 : 350, { v: 128 }));
  yield 1.1;
  yield* close();
  if (n === 4) return 'kitchen';
  party.goal = n - 1;
  return 'travel';
}

/* --------------------------------------------------------------------------
   Viagem: N rodas viram um veículo
   -------------------------------------------------------------------------- */

const FACADE = ['toys', 'market', 'post'];
const SPOTS8 = [[-13, 1], [-5, 1], [3, 1], [11, 1], [-9, 0], [-1, 0], [7, 0], [15, 0]].map(([x, far]) => [x, far ? -5 : -3, 3.4, far]);

/** Desenha o veículo de N rodas em (x, y), com o Ravi a bordo. */
export function vehicle(c, n, x, y, roll, who = 'ravi') {
  const v = VEHICLES[n], f = Math.floor(roll / 5);
  const wheels = (far) => v.wheels.forEach((w) => { if (!!w[3] === far) put(c, wheel(w[2], ((f % 4) + 4) % 4, far), x + w[0], y + w[1]); });
  const j = Math.round(Math.abs(Math.sin(roll * 0.05)) * (v.skate ? 0 : 1));
  put(c, shadow(n === 9 ? 96 : n < 3 ? 40 : 78), x, y);
  wheels(true);
  put(c, chassis(n, 'back'), x, y - j);
  const fr = { pedal: 14, juggle: 14, skate: 5 }[v.pose];
  put(c, person(who, v.pose, fr ? Math.floor(roll / (400 / fr / 4)) % 8 : beat(5), { helmet: v.helmet }), x + v.at[0], y + v.at[1] - j);
  if (v.skate) {
    const s = Math.floor(roll / 40) % 8 < 4 ? 1 : -1;
    put(c, skate(f % 4, 1), x + 8 * s, y);
    put(c, skate(f % 4, 0), x - 8 * s, y);
  }
  put(c, chassis(n, 'front'), x, y - j);
  wheels(false);
}

function* travel() {
  const goal = party.goal ?? 0;
  const ravi = new Actor('ravi', 118, 161), dog = new Pup(ravi, 88, 164);
  const o = { cam: 0, roll: 0, veh: 0, x: 118, loose: [], end: 1e9 };
  stage((c) => {
    street(c, o.cam);
    const door = o.end - o.cam;
    for (let x = 40 - (o.cam % 260); x < Math.min(W + 20, door - 14); x += 260) put(c, lamp(), x, GROUND - 2);
    if (door < W + 10) put(c, facade(FACADE[goal]), door, GROUND - 12);
    flutter(c, 2, 60, 76, 220, 30);
    dog.draw(c);
    for (const w of o.loose) if (w[3]) put(c, wheel(w[2], w.f & 3, true), w.x, w.y);
    if (o.veh) vehicle(c, o.veh, o.x, ROAD, o.roll);
    else ravi.draw(c);
    for (const w of o.loose) if (!w[3]) put(c, wheel(w[2], w.f & 3, false), w.x, w.y);
  }, 'town');
  yield* open();
  let n = yield* ask(F.wheelsAsk, [...DIGITS, 0], { names: { 0: 'ir a pé' }, icons: (i) => (i ? null : person('ravi', 'walk', 1.5)) });

  const swap = function* () {
    if (o.veh) { poof(o.x, ROAD - 26, 2); o.veh = 0; ravi.x = o.x; }
    ravi.pose = 'float';
    Audio.boing();
    const y0 = ravi.y;
    yield* tween(0.35, (k) => { ravi.z = 12 * k; ravi.y = y0 + (ROAD - 6 - y0) * Math.min(1, k); }, ease.back);
    const fl = fork(tween(20, (k) => { ravi.z = 12 + Math.sin(k * 90) * 1.5; }));
    yield 0.5;
    const slots = n === 8 ? SPOTS8 : VEHICLES[n].wheels;
    yield* count(n, 0.5, (i, k) => {
      if (k > 0) return;
      const s = slots[i - 1], w = Object.assign([...s], { x: i & 1 ? W + 20 : -20, y: ROAD + s[1], f: 0 });
      o.loose.push(w);
      const x0 = w.x;
      Audio.swish();
      fork(tween(0.46, (q) => { w.x = x0 + (o.x + s[0] - x0) * q; w.f = Math.floor(w.x / 7) & 3; }, ease.out));
    });
    ravi.pose = 'shrug';
    yield 0.45;
    poof(o.x, ROAD - 22, 3);
    yield 0.16;
    fl.done = true;
    o.loose = [];
    ravi.z = 0;
    o.veh = n;
    party.wheels = n;
    yield* tell(qty(n, THINGS.wheel));
    yield* tell(F.ride(n));
    S.plate = -1;
  };

  o.x = ravi.x;
  let going = 0;
  for (;;) {
    if (n) yield* swap();
    else if (going === 0) { ravi.pose = 'walk'; say(F.onFoot); }
    if (n && VEHICLES[n].wheels.length) Audio.engine();
    if (n) { Audio.horn(); say(F.letsGo); }
    // Dá para trocar de rodas no caminho, até a chegada.
    const top = n ? 185 : 72, far = n ? 620 : 330;
    let v = 0, more = -1, t = 0;
    if (o.end > 1e8) o.end = o.cam + far + 150;
    S.live = true;
    yield (dt) => {
      v = Math.min(top, v + dt * 220);
      const left = o.end - 46 - o.cam;
      const s = Math.min(left, Math.max(24, Math.min(v, left * 1.9)) * dt);
      o.cam += s;
      o.roll += s;
      ravi.dist += s;
      dog.pull = s;
      const was = t;
      t += dt;
      if (was < 1.2 && t >= 1.2 && left > 260) listen(DIGITS, { free: true });
      if (left < 260 && more < 0) hush();
      const p = picked();
      if (p > 0 && p !== n) more = p;
      return more > 0 || left < 0.6;
    };
    hush();
    dog.pull = 0;
    S.live = false;
    going++;
    if (more < 0) break;
    n = more;
  }
  if (o.veh) {
    ravi.x = o.x + 6;
    ravi.pose = 'cheer';
    poof(o.x, ROAD - 22, 2);
    yield 0.14;
    o.veh = 0;
  }
  ravi.pose = 'front';
  yield* tell(F.arrived(goal));
  yield* walk(ravi, 138, { y: GROUND - 8, v: 74 });
  yield* close();
  return ['shelf', 'market', 'post'][goal];
}

/* --------------------------------------------------------------------------
   Fábrica: prateleira
   -------------------------------------------------------------------------- */

const rowY = (n) => 178 - n * 19;

/** Apaga o que está fora do nível. */
const dim = (c, x, y, w, h) => {
  if (w <= 0 || h <= 0) return;
  c.fillStyle = 'rgba(16,10,36,.72)';
  c.fillRect(x, y, w, h);
};

function* shelf() {
  const ravi = new Actor('ravi', 340, 190), dog = new Pup(ravi, 372, 194, { side: 1, gap: 34 });
  const o = { gone: -1, b: null };
  stage((c) => {
    c.drawImage(place('store'), 0, 0);
    if (o.gone >= 0) { c.fillStyle = 'rgb(48,52,84)'; c.fillRect(147, rowY(o.gone) + 3, 30, 15); }
    dim(c, 95, rowY(9) - 1, 112, (9 - S.max) * 19);
    put(c, ladder(), 192, 192);
    dog.draw(c);
    if (o.b) putScaled(c, box(o.b.i), o.b.x, o.b.y, o.b.k);
    ravi.draw(c);
    if (o.b?.front) putScaled(c, box(o.b.i), o.b.x, o.b.y, o.b.k);
  }, 'factory');
  fork(open());
  yield* walk(ravi, 246, { v: 80 });
  ravi.pose = 'up';
  ravi.flip = true;
  const n = yield* ask(F.toyAsk, DIGITS, {
    icons: (i) => toy(i - 1),
    names: Object.fromEntries(DIGITS.map((i) => [i, F.toy(i - 1)])),
    spots: DIGITS.map((i) => spot(i, 95, rowY(i) - 1, 82, 19))
  });
  yield* walk(ravi, 193, { v: 84, end: 'climb' });
  ravi.ground = 0;
  const y0 = ravi.y;
  yield* count(n, 0.42, (i, k) => {
    const y = y0 - (i - 1 + ease.out(Math.min(1, k * 1.25))) * 13;
    ravi.dist = (y0 - y) * 1;
    ravi.y = y;
  });
  ravi.pose = 'hang';
  ravi.flip = true;
  o.gone = n;
  o.b = { i: n - 1, x: 161, y: rowY(n) + 18, k: 1, front: true };
  Audio.swish();
  yield* tween(0.35, (k) => { o.b.x = 161 + 20 * k; o.b.y = rowY(n) + 18 + (ravi.y - 32 - rowY(n) - 18) * k; }, ease.both);
  S.plate = -1;
  const by = o.b.y - ravi.y;
  yield* tween(0.3 + n * 0.045, (k) => { ravi.y = y0 - n * 13 * (1 - k); o.b.y = ravi.y + by; ravi.dist = ravi.y; }, ease.in);
  Audio.stamp();
  ravi.ground = 26;
  ravi.pose = 'hold';
  ravi.flip = false;
  o.b.x = 208;
  o.b.y = ravi.y - 20;
  party.next = n - 1;
  dog.yap();
  yield* tell(F.toy(n - 1));
  say(F.build);
  fork(tween(3, () => { o.b.x = ravi.x + 15; o.b.y = ravi.y - 20; }));
  yield* walk(ravi, 350, { v: 92, pose: 'carry' });
  yield* close();
  return 'machine';
}

/* --------------------------------------------------------------------------
   Fábrica: a máquina dos nove botões
   -------------------------------------------------------------------------- */

const BELT = 150;
const DOUGH = { w: 15, h: 19 };
/** Só a ponta da máquina, sem o cabo, para o botão. */
const toolArt = (n) => {
  const s = tool(n, n === 9 ? 1 : 0), h = Math.min(s.h, 46);
  return { ...s, sy: s.sy + s.h - h, h };
};
const TOOL_HIT = [
  null,
  (d) => ({ ...d, toast: 1, wet: 0, hue: 0, hot: 0 }),
  (d) => ({ ...d, cut: 1, h: Math.max(14, d.h) }),
  (d) => ({ ...d, cut: 0 }),
  (d, i) => ({ ...d, w: Math.min(28, 16 + i * 3), h: Math.max(8, 19 - i * 2.8), cut: 0 }),
  (d, i) => ({ ...d, w: Math.max(9, 16 - i * 1.4), h: Math.min(35, 18 + i * 3.4), cut: 0 }),
  (d) => ({ ...d, wet: 1, hot: 0, toast: 0 }),
  (d, i) => ({ ...d, hot: 1, wet: 0, toast: i > 5 ? 1 : 0 }),
  (d) => ({ ...d, shine: 1, wet: 0 }),
  (d, i) => ({ ...d, hue: i, toast: 0, hot: 0, rainbow: i === 9 ? 1 : 0 })
];

function face(c, look, talk) {
  const x = 131, y = 25;
  for (const k of [-11, 11]) {
    const blink = clock.t % 4.2 < 0.14;
    c.fillStyle = '#1a1022';
    c.fillRect(x + k - 6, y - 7, 12, blink ? 0 : 14);
    c.fillStyle = '#fff';
    c.fillRect(x + k - 5, y - 6, 10, blink ? 0 : 12);
    c.fillStyle = '#1a1022';
    if (blink) c.fillRect(x + k - 5, y, 10, 2);
    else c.fillRect(x + k - 2 + look, y - 1, 5, 6);
  }
  if (talk) for (let i = 0; i < 6; i++) {
    c.fillStyle = beat(12, 3, i * 0.13) ? '#ff5a5a' : '#ffd23a';
    c.fillRect(112 + i * 6.4, 47, 4, 5);
  }
}

function* machine() {
  const kind = party.next ?? 0;
  const ravi = new Actor('ravi', 30, 197, { pose: 'up' }), dog = new Pup(null, 116, 198);
  const o = { d: { ...DOUGH }, x: 104, y: BELT, z: 0, tool: null, tx: 185, ty: -130, f: 0, lit: -1, toy: false, gift: null, press: null, boot: null, box: { x: 73, y: 60 }, kx: 1, ky: 1, show: false };
  stage((c) => {
    c.drawImage(place('machine'), 0, 0);
    if (o.lit >= 0) {
      c.fillStyle = beat(8) ? '#ffe14a' : '#fff';
      const x = o.lit ? 59 + (o.lit - 1) * 25 : 284;
      for (const [a, b, w, h] of [[x - 1, 79, 25, 2], [x - 1, 99, 25, 2], [x - 1, 79, 2, 22], [x + 22, 79, 2, 22]]) c.fillRect(a, b, w, h);
    }
    dim(c, 59 + S.max * 25, 80, (9 - S.max) * 25 - 2, 20);
    face(c, Math.max(-3, Math.min(3, (o.x - 131) / 18)), Audio.busy());
    if (o.box) {
      c.save();
      c.beginPath();
      c.rect(0, 0, W, 118);
      c.clip();
      put(c, box(kind), o.box.x, o.box.y);
      c.restore();
    }
    if (o.show && !o.toy && !o.gift) putScaled(c, dough(o.d), o.x, o.y - o.z, o.kx, o.ky);
    if (o.toy) put(c, toy(kind), o.x, o.y - o.z);
    if (o.gift) put(c, gift(kind), o.gift.x, o.gift.y);
    if (o.tool) put(c, tool(o.tool, o.f), o.tx, BELT - 18 + o.ty);
    if (o.press !== null) put(c, pressArt(o.press, o.f), o.x, BELT + o.ty);
    if (o.boot !== null) put(c, boot(o.boot), 288, 138);
    dog.draw(c);
    ravi.draw(c);
    if (o.gift?.front) put(c, gift(kind), o.gift.x, o.gift.y);
  }, 'factory');
  yield* open();
  Audio.swish();
  yield* tween(0.4, (k) => { o.box.y = 60 + 80 * k; }, ease.in);
  o.box = null;
  S.shake = 0.5;
  Audio.clank();
  yield 0.45;
  o.show = true;
  Audio.boing();
  yield* toss(o, 118, BELT, 20, 0.35);
  yield* glide(o, { x: 185 }, 0.7);

  let used = 0;
  for (;;) {
    const n = yield* ask(used ? F.toolMore : F.toolAsk, used ? [...DIGITS, 0] : DIGITS, {
      hint: used ? 0 : undefined, names: { 0: 'embrulhar', ...Object.fromEntries(DIGITS.map((i) => [i, F.tool(i)])) }, icons: (i) => (i ? toolArt(i) : gift(kind)),
      spots: [...DIGITS.map((i) => spot(i, 59 + (i - 1) * 25, 80, 23, 20)), spot(0, 284, 80, 23, 20)]
    });
    o.lit = n;
    S.plate = -1;
    if (!n) break;
    used++;
    say(F.tool(n));
    o.tool = n;
    o.f = 0;
    ravi.pose = 'idle';
    yield* tween(0.3, (k) => { o.ty = -130 + 130 * k; }, ease.out);
    yield 0.35;
    const swing = { 2: 40, 4: 44 }[n] || 0, long = n > 5;
    yield* count(n, long ? 0.46 : 0.5, (i, k) => {
      if (k === 0) {
        Audio.tool(n);
        o.hit = false;
        if (n === 9) o.f = i;
      }
      if (n === 9) o.d = TOOL_HIT[9](o.d, i);
      else o.f = n === 8 ? (k < 0.5 ? 0 : 1) : k < 0.7 ? 1 : 0;
      if (swing) o.ty = k < 0.25 ? -swing * (1 - (k / 0.25) ** 2) : -swing * ease.out((k - 0.25) / 0.75);
      const at = swing ? 0.25 : 0.12;
      if (k >= at && !o.hit) { o.hit = true; o.d = TOOL_HIT[n](o.d, i); if (n === 4) S.shake = 0.12; if (n === 8) sparkle(o.x, BELT - 10, 3); }
      if (n === 3) o.z = 34 * 4 * k * (1 - k);
      const squash = k > at && k < at + 0.3 ? Math.sin(((k - at) / 0.3) * Math.PI) * 0.22 : 0;
      o.kx = 1 + squash;
      o.ky = 1 - squash;
    });
    o.kx = o.ky = 1;
    o.z = 0;
    o.f = n === 9 ? 9 : 0;
    yield* tween(0.25, (k) => { o.ty = -130 * k; }, ease.in);
    o.tool = null;
    o.lit = -1;
    ravi.pose = 'up';
  }

  // Monta, embrulha e chuta
  say(F.making);
  o.press = 0;
  yield* tween(0.35, (k) => { o.ty = -130 + 130 * k; }, ease.out);
  Audio.clank();
  for (let i = 0; i < 6; i++) { o.f = i & 1; S.shake = 0.1; if (i % 2) Audio.tool(5); yield 0.16; }
  o.toy = true;
  yield* tween(0.35, (k) => { o.ty = -130 * k; }, ease.in);
  o.press = null;
  Audio.magic();
  sparkle(o.x, BELT - 16, 10, 24);
  ravi.pose = 'cheer';
  dog.yap();
  yield* tell(F.toy(kind), 0.4);
  ravi.pose = 'up';
  say(F.wrap);
  o.press = 1;
  yield* tween(0.3, (k) => { o.ty = -130 + 130 * k; }, ease.out);
  Audio.clank();
  S.shake = 0.15;
  yield 0.3;
  o.toy = false;
  o.gift = { x: o.x, y: BELT };
  yield* tween(0.3, (k) => { o.ty = -130 * k; }, ease.in);
  o.press = null;
  o.lit = -1;
  yield 0.2;
  o.boot = 0;
  yield* glide(o.gift, { x: 262 }, 0.55);
  yield 0.15;
  o.boot = 1;
  Audio.boing();
  o.gift.front = true;
  ravi.pose = 'catch';
  yield* toss(o.gift, ravi.x + 14, ravi.y - 44, 46, 0.75);
  Audio.stamp();
  ravi.pose = 'hold';
  o.gift.y = ravi.y - 17;
  o.gift.x = ravi.x + 15;
  yield 0.2;
  party.toy = kind;
  Audio.success();
  confetti(26, 50, 140);
  yield* tell(F.giftDone, 0.3);
  yield* close();
  return 'corner';
}

/* --------------------------------------------------------------------------
   Mercado
   -------------------------------------------------------------------------- */

const STEP = 236;
const PILE = [[-11, -13], [-2, -13], [7, -13], [14, -14], [-7, -20], [3, -20], [11, -21], [-12, -24], [-1, -26], [8, -27]];

function drawCart(c, x, y, load) {
  put(c, shadow(40), x, y);
  put(c, cart('back'), x, y);
  load.slice(-PILE.length).forEach((f, i) => put(c, food(f, 0.7), x + PILE[i][0], y + PILE[i][1]));
  put(c, cart('front'), x, y);
}
function bunch(c, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * 0.2, r = 42 + (i % 3) * 15;
    const bx = Math.round(x + Math.sin(a) * r + Math.sin(clock.t * 1.4 + i) * 2), by = Math.round(y - Math.cos(a) * r);
    c.fillStyle = '#5b6488';
    for (let q = 0; q < 1; q += 3 / r) c.fillRect(Math.round(x + (bx - x) * q), Math.round(y + (by - y) * q), 1, 3);
    put(c, balloon(i), bx, by);
  }
}

function* market() {
  const got = [0, 0, 0, 0, 0];
  const ravi = new Actor('ravi', -30, 188, { pose: 'push' }), dog = new Pup(ravi, -62, 192, { gap: 30 });
  const o = { cam: 0, load: [], fly: null, taken: [0, 0, 0, 0], blow: 0, air: null, balloons: 0, wave: false };
  const cartX = () => ravi.x + 37;
  const seller = STEP * 4 + 96;
  stage((c) => {
    strip(c, 'aisle', o.cam * 0.7);
    for (let i = 0; i < 4; i++) {
      const x = 8 + i * STEP - o.cam;
      if (x < -170 || x > W) continue;
      put(c, gondola(i), x, 170);
      for (let k = o.taken[i]; k < S.max; k++) {
        const [sx, sy] = slot(k);
        put(c, food(i), x + sx, 170 + sy + 1);
      }
    }
    const ex = seller - o.cam;
    if (ex < W + 60) {
      put(c, shadow(60), ex, 176);
      put(c, elephant(o.blow, beat(2)), ex, 176);
      if (o.air) put(c, balloon(o.air.i, -1, 0), o.air.x, o.air.y);
    }
    dog.draw(c);
    bunch(c, cartX() + 4, ravi.y - 26, o.balloons);
    drawCart(c, cartX(), ravi.y + 1, o.load);
    ravi.draw(c);
    if (o.fly) put(c, food(o.fly.f), o.fly.x, o.fly.y);
  }, 'market');
  fork(open());
  yield* walk(ravi, 206, { v: 96, pose: 'push', end: 'rest' });
  for (let i = 0; i < 4; i++) {
    ravi.pose = 'idle';
    ravi.flip = true;
    const gx = 8 + i * STEP - o.cam;
    const n = yield* ask(F.howMany(i), DIGITS, { spots: DIGITS.map((k) => { const [x, y] = slot(k - 1); return spot(k, gx + x - 14, 170 + y - 22, 28, 25); }) });
    yield 0.1;
    yield* count(n, 0.6, (k, q) => {
      if (q === 0) {
        const [x, y] = slot(k - 1);
        o.taken[i] = k;
        o.fly = { f: i, x0: gx + x, y0: 170 + y, x: gx + x, y: 170 + y };
        ravi.pose = 'grab';
        Audio.swish();
      }
      const w = o.fly;
      if (!w) return;
      const t = Math.min(1, q / 0.85), x1 = cartX() + 2, y1 = ravi.y - 20;
      w.x = w.x0 + (x1 - w.x0) * t;
      w.y = w.y0 + (y1 - w.y0) * t - 4 * t * (1 - t) * Math.max(24, w.y0 - 78);
      if (t > 0.6) ravi.pose = 'idle';
      if (t === 1) { o.fly = null; o.load.push(i); Audio.pop(); }
    });
    got[i] = n;
    ravi.flip = false;
    ravi.pose = 'rest';
    yield* tell(qty(n, THINGS.food[i]));
    if (i & 1) yield* tell(some(F.praise));
    S.plate = -1;
    if (i < 3) yield* stroll(ravi, o, STEP);
  }
  yield* stroll(ravi, o, seller - 112 - o.cam);
  yield* glide(ravi, { x: 206 }, 0.01);
  ravi.pose = 'wave';
  yield* tell(F.hiTromba);
  ravi.pose = 'rest';
  ravi.flip = false;
  const n = yield* ask(F.howMany(4), DIGITS);
  const ex = seller - o.cam;
  yield* count(n, 0.72, (i, q) => {
    if (q === 0) { Audio.blowAir(); o.air = null; }
    o.blow = q < 0.18 ? 1 : q < 0.36 ? 2 : q < 0.56 ? 3 : 0;
    if (q >= 0.56) {
      const t = ease.both((q - 0.56) / 0.44);
      o.air = { i: i - 1, x: ex - 46 + (cartX() + 4 - ex + 46) * t, y: 92 - t * 16 - Math.sin(t * Math.PI) * 10 };
    }
    if (q === 1) { o.air = null; o.balloons = i; Audio.pop(); }
  });
  got[4] = n;
  ravi.pose = 'cheer';
  yield* tell(qty(n, THINGS.food[4]));
  S.plate = -1;
  party.basket = got;
  ravi.pose = 'push';
  yield* walk(ravi, 370, { v: 104, pose: 'push' });
  yield* close();
  return 'checkout';
}

/** Anda com a câmera: o mundo passa, o Ravi fica. */
function* stroll(a, o, d) {
  const from = o.cam;
  a.pose = 'push';
  yield* tween(d / 128, (k) => { a.dist += Math.max(0, from + d * k - o.cam); o.cam = from + d * k; }, ease.both);
  a.pose = 'rest';
}

function* checkout() {
  const got = party.basket || [1, 1, 1, 1, 1];
  const list = got.flatMap((n, i) => Array(n).fill(i));
  const ravi = new Actor('ravi', 296, 192, { flip: true, pose: 'rest' }), dog = new Pup(null, 254, 196);
  const o = { sum: 0, item: null, scan: 0, bags: 0, pose: 'idle', big: 0 };
  stage((c) => {
    c.drawImage(place('aisle'), 0, 0);
    put(c, counter('back'), 44, 182);
    put(c, toucan(o.pose, o.pose === 'idle' ? (Audio.busy() ? beat(6) : 0) : beat(6)), 168, 144);
    put(c, counter('front'), 44, 182);
    const s = String(o.sum), w = s.length * 9;
    for (let i = 0; i < s.length; i++) put(c, led(+s[i]), 86 - w / 2 + i * 9, 95);
    if (o.scan > 0) { c.fillStyle = 'rgba(255,60,60,.8)'; c.fillRect(137, 116, 24, 2); }
    if (o.item) put(c, food(o.item.f), o.item.x, o.item.y);
    for (let i = 0; i < o.bags; i++) put(c, bag(3), 204 + i * 24, 124);
    dog.draw(c);
    ravi.draw(c);
    if (o.big) {
      putScaled(c, total(o.sum), 82, 60, o.big);
    }
  }, 'market');
  yield* open();
  yield* tell(F.tuca);
  o.pose = 'scan';
  const d = Math.max(0.12, Math.min(0.26, 6 / list.length));
  for (let i = 0; i < list.length; i++) {
    o.item = { f: list[i], x: 226, y: 124 };
    yield* tween(d * 0.6, (k) => { o.item.x = 226 - 78 * k; });
    o.sum = i + 1;
    o.scan = 1;
    Audio.beep();
    yield* tween(d * 0.4, (k) => { o.item.x = 148 - 18 * k; o.item.y = 124 + 8 * k; });
    o.scan = 0;
    o.item = null;
    o.bags = Math.min(3, 1 + Math.floor(((i + 1) / list.length) * 2.99));
  }
  Audio.cashRegister();
  o.pose = 'bye';
  yield* tween(0.3, (k) => { o.big = Math.max(0.01, k); }, ease.back);
  o.big = 1;
  ravi.pose = 'cheer';
  sparkle(82, 60, 12, 40);
  yield* tell(F.yummy, 0.5);
  party.food = got;
  ravi.pose = 'wave';
  yield* tell(F.byeTuca);
  yield* close();
  return 'corner';
}
const led = (n) => sprite(`led${n}`, 12, 14, 0, 0, (g) => digit(g, n, 1, 0.6, 0.78, R.green[2], { r: 1.3, o: null }));
const total = (n) => sprite(`total${n}`, 90, 50, 45, 25, (g) => {
  g.rrect(-36, -20, 72, 40, 6).paint(R.yellow, { s: 4 });
  const s = String(n);
  [...s].forEach((d, i) => digit(g, +d, -11 * s.length + i * 23, -14, 2, R.red[1], { r: 1.7, s: 2 }));
});

/* --------------------------------------------------------------------------
   Correio e mapa
   -------------------------------------------------------------------------- */

/** Lugar de cada amigo na nuvem: duas fileiras até o 9, uma só nos níveis menores. */
const CELL = (n) => {
  if (S.max > 5) { const i = n ? n - 1 : 9; return [34 + (i % 5) * 54, 9 + Math.floor(i / 5) * 37, 51, 38, 0.72]; }
  const w = 272 / (S.max + 1);
  return [24 + (n ? n - 1 : S.max) * w, 14, w - 2, 62, 0.86];
};
const listed = () => [...levels(), 0];

function* post() {
  const back = party.away;
  party.away = null;
  const ravi = new Actor('ravi', back ? 214 : -24, 163), dog = new Pup(ravi, back ? 184 : -56, 166);
  const o = { cloud: 0, capi: 0, mail: null, open: 0 };
  stage((c) => {
    c.drawImage(place('post'), 0, 0);
    if (o.capi) {
      c.save();
      c.beginPath();
      c.rect(0, 0, W, 96);
      c.clip();
      put(c, capybara(beat(3)), 266, 98 + 60 * (1 - o.capi));
      c.restore();
    }
    put(c, mailbox(o.open), 262, 160);
    cast(c, dog, ravi);
    if (o.mail) put(c, envelope(), o.mail.x, o.mail.y);
    if (o.cloud > 0) {
      putScaled(c, thought(278, 70), 21, 11, o.cloud);
      if (o.cloud === 1) {
        put(c, bubbles(), ravi.x + 21, 95);
        for (const n of listed()) drawCell(c, n);
      }
    }
  }, 'town');
  fork(open());
  yield* walk(ravi, 132, { v: 82 });
  ravi.flip = false;
  for (;;) {
    ravi.pose = 'think';
    Audio.magic();
    yield* tween(0.28, (k) => { o.cloud = Math.max(0.01, k); }, ease.back);
    o.cloud = 1;
    const came = party.guests.length, free = levels().filter((n) => n - 1 !== party.star && !party.guests.includes(n - 1));
    if (!free.length) { yield* tell(F.allCame); break; }
    const n = yield* ask(came ? F.guestMore : F.guestAsk, came ? [...free, 0] : free, {
      hint: came > 1 ? 0 : some(free), names: Object.fromEntries([...GUESTS.map((g, i) => [i + 1, g.name]), [0, 'pronto']]),
      icons: (i) => (i ? headOf(GUESTS[i - 1].id, { k: 1 }) : doorIcon()), spots: [...free, ...(came ? [0] : [])].map((i) => spot(i, ...CELL(i).slice(0, 4)))
    });
    if (!n) break;
    yield* tween(0.18, (k) => { o.cloud = 1 - k; }, ease.in);
    o.cloud = 0;
    ravi.pose = 'offer';
    o.mail = { x: ravi.x + 16, y: ravi.y - 36 };
    Audio.countStep(n);
    yield* tell(F.invite(n - 1));
    fork(tween(3, () => { if (o.mail && !o.capi) { o.mail.x = ravi.x + 14; o.mail.y = ravi.y - 30; } }));
    yield* walk(ravi, 214, { v: 84, pose: 'carry', end: 'offer' });
    Audio.boing();
    yield* tween(0.25, (k) => { o.capi = k; }, ease.back);
    o.capi = 1;
    yield* toss(o.mail, 236, 76, 14, 0.35);
    ravi.pose = 'wave';
    Audio.stamp();
    yield* tween(0.25, (k) => { o.capi = Math.max(0.001, 1 - k); o.mail.y = 76 + 60 * k; }, ease.in);
    o.capi = 0;
    o.mail = null;
    o.open = 1;
    yield 0.15;
    party.away = n - 1;
    yield* close();
    return 'map';
  }
  yield* tween(0.18, (k) => { o.cloud = 1 - k; }, ease.in);
  o.cloud = 0;
  ravi.pose = 'cheer';
  Audio.success();
  const k = party.guests.length;
  yield* tell(F.guests(k), 0.3);
  yield* walk(ravi, -30, { v: 96 });
  yield* close();
  return 'corner';
}

function drawCell(c, n) {
  const [x, y, w, h, k] = CELL(n), cx = Math.round(x + (S.max > 5 ? 33 : w / 2)), cy = y + (S.max > 5 ? 22 : 32);
  if (!n && !party.guests.length) return;
  if (S.max > 5) put(c, cellNumber(n), x, y);
  else put(c, cellNumber(n), cx - 6, y + h - 14);
  if (!n) { put(c, doorIcon(), cx, cy - 3); return; }
  const i = n - 1, g = GUESTS[i], star = i === party.star, in_ = party.guests.includes(i);
  put(c, headOf(g.id, { k, eyes: star ? 'shut' : 'open', hat: in_ ? hatOf(i) : null }), cx, cy);
  if (star) put(c, cakeIcon(), cx + 11, cy + 10);
}
const cellNumber = (n) => sprite(`cell${n}`, 20, 26, 0, 0, (g) => digit(g, n, 2, 8, 1.15, [R.purple, R.red, R.orange, R.leaf, R.teal, R.blue, R.navy, R.purple, R.pink, R.red][n][1], { r: 1.8 }));
const cakeIcon = () => sprite('cakeIcon', 20, 20, 10, 16, (g) => { g.push().sc(0.3); g.rect(-21, -30, 42, 30).paint(R.pink, { s: 0 }).rect(-22, -34, 44, 10).paint(R.white, { s: 0 }).rect(-3, -48, 6, 14).paint(R.yellow, { s: 0 }); g.pop(); });
const doorIcon = () => sprite('doorIcon', 34, 40, 17, 20, (g) => {
  g.rrect(-10, -15, 20, 30, 3).paint(R.leaf, { s: 3 }).ell(5, 1, 1.6).paint(R.yellow, { s: 0 });
  g.line([-6, -4, -2, 0, 4, -8], WHITE, 1.4);
});

function* map() {
  const who = party.away, n = who + 1, g = GUESTS[who];
  const o = { x: -30, y: 166, view: 'side', d: 0, hit: 0, mail: null, frame: 0 };
  stage((c) => {
    c.drawImage(place('map'), 0, 0);
    flutter(c, 3, 20, 100, 250, 70);
    if (o.hit) {
      const [x, y] = ADDRESS[o.hit - 1], b = Math.round(Math.abs(Math.sin(clock.t * 7)) * 3);
      put(c, arrow(), x, y - 48 - b);
    }
    put(c, mailVan(o.view, Math.floor(o.d / 6) & 3), o.x, o.y);
    if (o.mail) put(c, envelope(0.8), o.mail.x, o.mail.y);
    if (o.frame) {
      if (o.frame === 1) {
        put(c, portrait(), 160, 88);
        c.save();
        c.beginPath();
        c.rect(114, 42, 93, 93);
        c.clip();
        put(c, person(g.id, 'read', beat(2), { k: 1.7 }), 157, 158);
        c.restore();
        put(c, tag(g.name, R.yellow, R.red[0], 1), 160, 146);
      } else putScaled(c, portrait(), 160, 88, o.frame);
    }
  }, 'town');
  S.plateX = 262;
  yield* open();
  yield* tell(F.house(n));
  Audio.engine();
  const go = (x, y) => function* () {
    const d = Math.hypot(x - o.x, y - o.y);
    if (d < 1) return;
    o.view = Math.abs(x - o.x) > Math.abs(y - o.y) ? (x > o.x ? 'side' : 'left') : 'up';
    const x0 = o.x, y0 = o.y, d0 = o.d;
    yield* tween(d / 125, (k) => { o.x = x0 + (x - x0) * k; o.y = y0 + (y - y0) * k; o.d = d0 + d * k; });
  };
  for (let i = 1; i <= n; i++) {
    const [x, y] = STOPS[i - 1];
    if (i === 4) yield* go(228, 166)();
    if (i === 6) yield* go(228, 93)();
    yield* go(x, y)();
    o.hit = i;
    S.plate = i;
    S.bump = 1;
    Audio.countStep(i);
    let t = 0;
    yield (dt) => { t += dt; return t > 0.24 && (!Audio.busy() || t > 0.7); };
  }
  const [hx, hy] = ADDRESS[who];
  o.mail = { x: o.x, y: o.y - 14 };
  Audio.swish();
  yield* toss(o.mail, hx, hy - 10, 22, 0.5);
  o.mail = null;
  Audio.stamp();
  yield 0.2;
  S.plate = -1;
  yield* tween(0.3, (k) => { o.frame = Math.max(0.05, k * 0.999); }, ease.back);
  o.frame = 1;
  Audio.success();
  party.guests.push(who);
  yield* tell(F.comes(who), 0.6);
  yield* close();
  party.away = true;
  return 'post';
}
const arrow = () => sprite('arrow', 24, 24, 12, 20, (g) => g.poly([-4, -16, 4, -16, 4, -8, 9, -8, 0, 0, -9, -8, -4, -8]).paint(R.yellow, { s: 2 }));

/* --------------------------------------------------------------------------
   Festa: cozinha, sala enfeitada e surpresa
   -------------------------------------------------------------------------- */

/** Completa o que faltar, para abrir qualquer cena direto (testes). */
export function fill() {
  if (party.star < 0) party.star = 3;
  if (party.toy < 0) party.toy = 0;
  if (!party.food) party.food = [3, 4, 2, 3, 5];
  if (!party.guests.length) party.guests = [0, 1, 4, 5, 7].filter((i) => i !== party.star);
}

function* kitchen() {
  fill();
  const ravi = new Actor('ravi', 336, 188, { pose: 'carry', flip: true }), dog = new Pup(ravi, 368, 192, { side: 1 });
  const o = { open: 0, bags: true, fly: [] };
  stage((c) => {
    c.drawImage(place('kitchen'), 0, 0);
    put(c, fridge(o.open), 168, 164);
    if (o.open) for (const f of o.fly) if (f.in) put(c, food(f.f, 0.7), f.x, f.y);
    dog.draw(c);
    if (o.bags) put(c, bag(3), ravi.x - 17, ravi.y - 15);
    ravi.draw(c);
    if (o.bags) put(c, bag(3), ravi.x - 13, ravi.y - 13);
    for (const f of o.fly) if (!f.in) put(c, food(f.f, 0.7), f.x, f.y);
  }, 'party');
  fork(open());
  say(F.store);
  yield* walk(ravi, 232, { v: 100, pose: 'carry', end: 'hold' });
  o.open = 1;
  Audio.pop();
  yield 0.3;
  for (let i = 0; i < 8; i++) {
    const f = { f: i % 4, x: ravi.x - 14, y: ravi.y - 32, in: false };
    o.fly.push(f);
    Audio.swish();
    fork((function* () {
      yield* toss(f, 162 + (i % 3) * 13, 86 + Math.floor(i / 3) * 22, 14, 0.36);
      f.in = true;
      Audio.pop();
    })());
    yield 0.17;
  }
  o.bags = false;
  ravi.pose = 'idle';
  yield 0.5;
  o.open = 0;
  Audio.clank();
  ravi.pose = 'cheer';
  yield* tell(F.decor);
  yield* close();
  return 'decorate';
}

/* Lugares na sala: aniversariante no meio, convidados em volta. */
const SEATS = [[74, 178], [246, 178], [44, 166], [274, 168], [98, 164], [222, 164], [22, 184], [296, 188]];
const HANG = [[64, 74], [250, 70], [90, 60], [276, 82], [40, 92], [226, 60], [298, 60], [104, 86], [24, 66]];

function partyRoom(c, o) {
  c.drawImage(place('room'), 0, 0);
  if (o.banner > -60) put(c, banner(), 160, o.banner);
  put(c, cactus(o.dance ? beat(5, 4) : 0, 1), 216, 153);
  for (let i = 0; i < o.balloons; i++) {
    const [x, y] = HANG[i], b = o.pop === i ? Math.sin(Math.min(1, (clock.t - o.popAt) * 3) * Math.PI) * 14 : 0;
    put(c, balloon(i, o.label ? i + 1 : -1, Math.round(Math.sin(clock.t * 1.7 + i))), x, y + Math.round(Math.sin(clock.t * 1.2 + i * 2) * 2) - b);
  }
}
const table = {
  y: 184, on: true, lit: 0, candles: 0,
  draw(c) {
    put(c, shadow(70), 160, 187);
    put(c, partyTable(), 160, 186);
    if (table.cake) put(c, cake(), 160, 162);
    for (let i = 0; i < table.candles; i++) put(c, candle(i, i < table.lit ? 1 + beat(7, 2, i * 0.3) : 0), 160 + (i - (table.candles - 1) / 2) * Math.min(5, 26 / table.candles), 134 + (i & 1));
    if (table.gift) put(c, gift(party.toy, 0.8), table.gift.x, table.gift.y);
  }
};
const partyTable = () => sprite('ptable', 90, 40, 45, 36, (g) => {
  g.poly([-34, -26, 34, -26, 39, 0, -39, 0]).paint(R.cyan, { s: 3, f: (x, y, c) => ((x >> 3) & 1 ? (c === R.cyan[1] ? R.white[1] : c) : c) });
  g.ell(0, -26, 34, 5).paint(R.white, { s: 1 });
});

function* decorate() {
  fill();
  const ravi = new Actor('ravi', 54, 184, { pose: 'idle' }), dog = new Pup(null, 100, 194);
  const n = party.food[4];
  const o = { banner: -60, balloons: 0, dance: false };
  Object.assign(table, { cake: false, candles: 0, lit: 0, gift: null });
  const gang = [];
  const hero = new Actor(GUESTS[party.star].id, 300, 178, { flip: true, on: false, pose: 'tiptoe', ground: 26 });
  let up = null, dark = 0;
  stage((c) => {
    partyRoom(c, o);
    if (up) put(c, balloon(up.i, -1, 0), up.x, up.y);
    cast(c, ravi, table, gang, dog);
    if (dark) {
      shade(c, dark);
      if (dark > 0.8) for (const a of [ravi, ...gang]) eyes(c, a.x + (a.id === 'ravi' ? 1 : 0), a.y - 44, a.seed);
      if (dark > 0.8) eyes(c, dog.x, dog.y - 23, 1.1);
      if (o.door) {
        c.fillStyle = 'rgba(255,240,170,.9)';
        c.beginPath();
        c.moveTo(292, 50); c.lineTo(292 + 28 * o.door, 50 - 14 * o.door); c.lineTo(292 + 28 * o.door, 190); c.lineTo(292, 162);
        c.fill();
        c.fillStyle = 'rgba(255,240,170,.35)';
        c.beginPath();
        c.moveTo(292, 162); c.lineTo(320, 188); c.lineTo(320 - 90 * o.door, 200); c.lineTo(240 - 40 * o.door, 192);
        c.fill();
      }
    }
    hero.draw(c);
  }, 'party');
  yield* open();
  say(F.flag);
  ravi.pose = 'up';
  yield 0.5;
  yield* tween(0.7, (k) => { o.banner = -60 + 64 * k; }, ease.bounce);
  Audio.success();
  yield 0.4;
  say(F.balloons);
  yield 0.8;
  yield* count(n, 0.55, (i, k) => {
    if (k === 0) { Audio.swish(); up = { i: i - 1, x: ravi.x + 12, y: ravi.y - 44 }; ravi.pose = 'wave'; }
    const [x, y] = HANG[i - 1], q = ease.out(Math.min(1, k * 1.1));
    up.x = ravi.x + 12 + (x - ravi.x - 12) * q;
    up.y = ravi.y - 44 + (y - ravi.y + 44) * q;
    if (k === 1) { up = null; o.balloons = i; Audio.pop(); }
  });
  S.plate = -1;
  yield* tell(qty(n, THINGS.food[4]));
  ravi.pose = 'offer';
  table.gift = { x: ravi.x + 18, y: ravi.y - 24 };
  yield* toss(table.gift, 184, 163, 30, 0.5);
  Audio.stamp();
  yield 0.2;
  poof(160, 146);
  yield 0.18;
  table.cake = true;
  Audio.magic();
  yield 0.5;

  // Os amigos chegam
  say(F.friends);
  dog.yap();
  party.guests.forEach((id, i) => {
    const [x, y] = SEATS[i], a = new Actor(GUESTS[id].id, 334 + i * 22, y, { hat: hatOf(id) });
    gang.push(a);
    fork((function* () {
      yield i * 0.22;
      yield* walk(a, x, { v: 130 });
      a.flip = x > 160;
      a.pose = 'wave';
      yield 0.7;
      a.pose = 'idle';
    })());
  });
  yield* walk(ravi, 124, { y: 192, v: 60 });
  ravi.flip = false;
  yield () => gang.every((a) => a.pose === 'idle');
  ravi.pose = 'shh';
  yield* tell(F.lights);
  Audio.clank();
  yield* tween(0.3, (k) => { dark = k * 0.94; });
  yield 1.1;
  Audio.stamp();
  yield 0.25;
  Audio.stamp();
  say(F.coming);
  yield* tween(0.6, (k) => { o.door = k; });
  hero.on = true;
  hero.x = 316;
  yield* walk(hero, 226, { y: 190, v: 38, pose: 'tiptoe', end: 'front' });
  yield 0.4;
  dark = 0;
  o.door = 0;
  Audio.fanfare();
  confetti(90);
  confetti(30, 60, 90);
  confetti(30, 260, 90);
  dog.joy = clock.t + 6;
  Audio.bark();
  hero.pose = 'shock';
  S.shake = 0.25;
  [ravi, ...gang].forEach((a) => { a.pose = 'cheer'; });
  yield* tell(F.surprise, 1.1);
  hero.hat = hatOf(party.star);
  hero.pose = 'cheer';
  yield* tell(F.congrats(party.star), 0.4);

  // O presente
  [ravi, ...gang].forEach((a) => { a.pose = 'idle'; });
  say(F.open);
  yield* toss(table.gift, 206, 172, 24, 0.5);
  hero.pose = 'hold';
  yield 0.7;
  poof(206, 160);
  yield 0.16;
  const t = { x: 206, y: 174 };
  table.gift = null;
  const draw = S.draw;
  S.draw = (c) => { draw(c); put(c, toy(party.toy), t.x, t.y); };
  hero.pose = 'cheer';
  hero.flip = true;
  fork(toss(t, 226, 138, 14, 0.5));
  Audio.magic();
  sparkle(206, 156, 14, 26);
  yield* tell(F.cool, 0.6);
  yield* close();
  return 'serve';
}

function eyes(c, x, y, seed) {
  if ((clock.t + seed) % 2.7 < 0.16) return;
  c.fillStyle = '#fff';
  c.fillRect(x - 6, y, 4, 5);
  c.fillRect(x + 2, y, 4, 5);
  c.fillStyle = '#1a1022';
  c.fillRect(x - 4, y + 1, 2, 3);
  c.fillRect(x + 4, y + 1, 2, 3);
}

/* --------------------------------------------------------------------------
   Lanche: cada convidado pede uma comida
   -------------------------------------------------------------------------- */

function* serve() {
  fill();
  const stock = party.food.slice(0, 4);
  const people = [party.star, ...party.guests];
  // Nos níveis menores o lanche é curto: no máximo quatro pedidos.
  const turns = (people.length < 3 ? [...people, ...people] : people).slice(0, S.max > 5 ? 9 : 4);
  const o = { who: null, x: 160, wants: 0, plate: [], hand: null, mood: 'bust' };
  const seat = (i, n) => [160 + (i - (n - 1) / 2) * Math.min(15, 78 / n), 151 - (i & 1) * 3];
  const shelfAt = (i, n) => [160 + (i - (n - 1) / 2) * Math.min(23, 200 / n), 189 - (i & 1)];
  stage((c) => {
    c.drawImage(place('lunch'), 0, 0);
    if (o.who !== null) {
      const g = GUESTS[o.who];
      put(c, person(g.id, o.mood, o.mood === 'bust' ? (clock.t % 3 < 0.15 ? 1 : 0) : beat(6), { k: 1.6, hat: hatOf(o.who) }), o.x, 172);
    }
    flutter(c, 2, 20, 40, 280, 40);
    put(c, nina(o.mood === 'bust' ? 'sit' : 'joy', beat(7, 4)), 286, 142 - (o.mood === 'bust' ? 0 : beat(6) * 4));
    c.drawImage(place('table'), 0, 130);
    put(c, dish(), 160, 153);
    o.plate.forEach((f, i) => put(c, food(o.wants), f.x, f.y));
    put(c, tray(), 160, 188);
    const n = stock[o.wants];
    for (let i = 0; i < n; i++) put(c, food(o.wants), ...shelfAt(i, n));
    if (o.hand) put(c, hand(), o.hand.x, o.hand.y);
    if (o.who !== null && o.name) put(c, tag(GUESTS[o.who].name), 42, 116);
  }, 'party');
  yield* open();
  yield* tell(F.snack);
  for (let t = 0; t < turns.length; t++) {
    let want = t % 4;
    for (let k = 0; k < 4 && !stock[want]; k++) want = (want + 1) % 4;
    if (!stock[want]) break;
    o.who = turns[t];
    o.wants = want;
    o.plate = [];
    o.mood = 'bust';
    o.name = false;
    const g = GUESTS[o.who];
    yield* tween(0.35, (k) => { o.x = 380 - 220 * k; }, ease.out);
    o.name = true;
    const max = stock[want];
    const n = yield* ask(F.wants(o.who, want), DIGITS.slice(0, max), {
      spots: DIGITS.slice(0, max).map((i) => { const [x, y] = shelfAt(i - 1, max); return spot(i, x - 11, y - 20, 22, 22); })
    });
    yield* count(n, 0.5, (i, k) => {
      if (k === 0) {
        stock[want]--;
        Audio.swish();
        o.cur = { x: 250, y: 176 };
        o.plate.push(o.cur);
        o.hand = { x: 258, y: 172 };
      }
      const [x, y] = seat(i - 1, n), q = Math.min(1, k / 0.6);
      if (k <= 0.6) {
        o.cur.x = 250 + (x - 250) * ease.out(q);
        o.cur.y = 176 + (y - 176) * ease.out(q);
        o.hand.x = o.cur.x + 10;
        o.hand.y = o.cur.y - 5;
        if (q === 1) Audio.pop();
      } else {
        o.cur.x = x;
        o.cur.y = y;
        o.hand.x = x + 10 + 190 * ease.in((k - 0.6) / 0.4);
      }
    });
    o.hand = null;
    S.plate = -1;
    yield* tell(qty(n, THINGS.food[want]));
    o.mood = 'munch';
    const bite = Math.max(0.2, Math.min(0.42, 2 / n));
    while (o.plate.length) {
      const f = o.plate[o.plate.length - 1];
      yield* toss(f, 160, 122, 8, bite * 0.6);
      o.plate.pop();
      Audio.munch();
      yield bite * 0.4;
    }
    yield 0.35;
    o.mood = 'cheer';
    Audio.success();
    yield* tell(g.kind[0] === 'a' ? F.thanksHer : F.thanksHim);
    o.name = false;
    yield* tween(0.28, (k) => { o.x = 160 - 220 * k; }, ease.in);
    o.who = null;
  }
  yield* close();
  return 'dance';
}

/* --------------------------------------------------------------------------
   Velinhas, xilofone e foto
   -------------------------------------------------------------------------- */

function gather(o) {
  const ravi = new Actor('ravi', 122, 192, { hat: hatOf(5) });
  const hero = new Actor(GUESTS[party.star].id, 198, 192, { flip: true, hat: hatOf(party.star) });
  const gang = party.guests.map((id, i) => new Actor(GUESTS[id].id, SEATS[i][0], SEATS[i][1], { hat: hatOf(id), flip: SEATS[i][0] > 160 }));
  Object.assign(o, { banner: 4, balloons: party.food[4] });
  Object.assign(table, { cake: true, gift: null, candles: 0, lit: 0 });
  return { ravi, hero, gang, all: [hero, ravi, ...gang] };
}

function* dance() {
  fill();
  const o = { dance: false, pop: -1, popAt: 0 };
  const { hero, all } = gather(o);
  const dog = new Pup(null, 160, 198);
  let dark = 0, flash = 0;
  stage((c) => {
    partyRoom(c, o);
    cast(c, table, all, dog);
    if (dark) {
      shade(c, dark);
      for (const a of all) eyes(c, a.x, a.y - 44, a.seed);
      table.draw(c);
    }
    if (flash > 0) { c.fillStyle = `rgba(255,255,255,${flash})`; c.fillRect(0, 0, W, H); }
  }, 'party');
  yield* open();
  const n = yield* ask(F.candleAsk, DIGITS);
  yield* count(n, 0.45, (i, k) => {
    if (k > 0) return;
    table.candles = table.lit = i;
    sparkle(160, 126, 2, 14);
  });
  yield* tell(qty(n, THINGS.candle));
  S.plate = -1;
  yield* tween(0.3, (k) => { dark = k * 0.68; });
  yield* tell(F.wish(party.star));
  hero.pose = 'offer';
  Audio.blowAir();
  yield 0.3;
  for (let i = n - 1; i >= 0; i--) { table.lit = i; yield Math.min(0.12, 0.5 / n); }
  yield 0.25;
  dark = 0;
  Audio.fanfare();
  confetti(80);
  dog.yap();
  all.forEach((a) => { a.pose = 'cheer'; });
  yield* tell(F.hooray, 0.9);

  // Brincadeira livre: cada número é uma nota e uma pessoa pula
  all.forEach((a, i) => { a.pose = 'dance'; a.seed = i * 0.17; });
  o.dance = o.label = true;
  say(F.music);
  S.live = true;
  listen([...DIGITS, 0], { free: true, hint: 0, names: { 0: 'tirar a foto' }, icons: (i) => (i ? null : camera()), spots: HANG.slice(0, o.balloons).map(([x, y], i) => spot(i + 1, x - 13, y - 28, 26, 32)) });
  yield () => {
    const k = picked();
    if (k > 0) {
      Audio.stopSpeech();
      Audio.chime(k);
      const a = all[(k - 1) % all.length];
      fork(hop(a, 20, 0.42));
      o.pop = k - 1;
      o.popAt = clock.t;
      dog.joy = clock.t + 0.8;
      confetti(7, a.x, a.y - 60);
    }
    return k === 0;
  };
  hush();
  S.live = false;
  o.label = false;
  all.forEach((a) => { a.pose = 'front'; });
  say(F.smile);
  yield 0.9;
  all.forEach((a) => { a.pose = 'cheer'; });
  yield 0.35;
  party.photo = snapshot();
  Audio.shutter();
  flash = 1;
  yield* tween(0.6, (k) => { flash = 1 - k; });
  flash = 0;
  yield 0.5;
  yield* close();
  return 'bye';
}

/* --------------------------------------------------------------------------
   Despedida
   -------------------------------------------------------------------------- */

function* bye() {
  fill();
  const o = {};
  const { ravi, all } = gather(o);
  table.cake = false;
  const line = all.filter((a) => a !== ravi);
  const holders = new Set();
  const n = line.length;
  const dog = new Pup(null, 284, 196, { flip: true });
  ravi.x = 252;
  ravi.y = 194;
  ravi.flip = true;
  line.forEach((a, i) => { a.x = 214 - i * Math.min(26, 190 / n); a.y = 174 + (i & 1) * 4; a.flip = false; });
  stage((c) => {
    partyRoom(c, o);
    cast(c, line, ravi, dog);
    for (const a of holders) put(c, lollipop(), a.x + 13, a.y - 24);
  }, 'party');
  yield* open();
  yield* tell(F.lolly);
  ravi.pose = 'offer';
  yield* count(n, 0.85, (i, k) => {
    if (k > 0) return;
    const a = line[i - 1];
    holders.add(a);
    Audio.pop();
    fork((function* () {
      yield 0.12;
      yield* walk(a, 340, { v: 120, pose: 'groove', end: 'groove' });
      a.on = false;
      holders.delete(a);
    })());
    line.slice(i).forEach((b, j) => fork(walk(b, 214 - j * Math.min(26, 190 / n), { v: 60 })));
  });
  ravi.pose = 'wave';
  ravi.flip = false;
  yield* tell(F.bye, 0.5);
  S.plate = -1;
  yield* close();
  return 'rest';
}

function* rest() {
  fill();
  const ravi = new Actor('ravi', 214, 182, { flip: true }), dog = new Pup(null, 192, 188, { flip: true });
  const o = { night: false, sit: null, card: 0 };
  stage((c) => {
    drawRoom(c, o);
    put(c, cactus(3), 252, 188);
    dog.draw(c);
    if (!o.sit) ravi.draw(c);
    if (o.card) {
      shade(c, Math.min(0.72, o.card));
      putScaled(c, polaroid(), 160, 92 + (1 - o.card) * 160, 1);
      c.drawImage(party.photo || place('room'), 0, 0, W, H, 72, Math.round(20 + (1 - o.card) * 160), 176, 110);
    }
  }, 'lullaby');
  yield* open();
  yield* walk(ravi, 152, { y: 176, v: 52 });
  ravi.pose = 'front';
  yield* tell(F.nice);
  Audio.boing();
  yield* toss(ravi, CHAIR[0] - 2, CHAIR[1] - 17, 20, 0.4);
  Object.assign(ravi, { flip: false, ground: 0, pose: 'yawn' });
  o.sit = ravi;
  Audio.yawn();
  yield 1.1;
  yield* tween(0.3, (k) => { S.dark = k * 0.7; });
  o.night = true;
  dog.pose = 'sleep';
  ravi.pose = 'sleep';
  yield* tween(0.3, (k) => { S.dark = 0.7 - k * 0.7; });
  yield* tell(F.night);
  yield* tween(0.5, (k) => { o.card = Math.max(0.01, k); }, ease.out);
  yield* ask(F.again, [1], { every: true, names: { 1: 'outra festa' }, icons: () => cake() });
  yield* close();
  return 'closet';
}
const polaroid = () => sprite(`pola${party.star}`, 210, 170, 105, 85, (g) => {
  g.rect(-96, -80, 192, 152).paint(R.white, { s: 3 }).rect(-89, -73, 178, 112).paint(INK, { s: 0 });
  const g0 = GUESTS[party.star], s = `Festa ${g0.kind[0] === 'a' ? 'da' : 'do'} ${g0.name}`;
  textMid(g, s, 105, 134, R.navy[1]);
});

/* --------------------------------------------------------------------------
   Encadeamento
   -------------------------------------------------------------------------- */

export const SCENES = { closet, room, corner, travel, shelf, machine, market, checkout, post, map, kitchen, decorate, serve, dance, bye, rest };

/* Desenhos de cada cena, feitos antes de ela abrir. O que falta aqui nasce na
   hora em que aparece, um por vez. */
const ravi = (...poses) => frames('ravi', poses);
const flipped = (...poses) => frames('ravi', poses, { flip: true });
const pup = (...poses) => poses.flatMap((p) => [false, true].flatMap((flip) => Array.from({ length: p === 'run' ? 8 : 4 }, (_, f) => () => nina(p, f, flip))));
const scenery = (...names) => names.map((n) => () => place(n));
const twice = (f, n = 2) => Array.from({ length: n }, (_, i) => () => f(i));
const friends = (o, ...poses) => party.guests.flatMap((id, i) => frames(GUESTS[id].id, poses, { hat: hatOf(id), flip: SEATS[i][0] > 160, ...o }));
const star = (o, ...poses) => (party.star < 0 ? [] : frames(GUESTS[party.star].id, poses, { flip: true, hat: hatOf(party.star), ...o }));
const rides = () => DIGITS.slice(0, S.max).flatMap((n) => {
  const v = VEHICLES[n];
  return [() => chassis(n, 'back'), () => chassis(n, 'front'), ...frames('ravi', [v.pose], { helmet: v.helmet }),
    ...v.wheels.flatMap((w) => twice((f) => wheel(w[2], f, !!w[3]), 4))];
});
const sparks = () => Array.from({ length: 45 }, (_, i) => () => spark(i % 9, Math.floor(i / 9)));
const PREP = {
  closet: () => [...scenery('bedroom'), ...SUITS.map((_, i) => () => outfit(i)), ...ravi('wave', 'up', 'catch', 'idle'), ...pup('sit', 'joy', 'run'), ...twice(puff, 6)],
  room: () => [...scenery('roomNight', 'room'), ...ravi('awake', 'yawn', 'sleep', 'front', 'think', 'cheer', 'wave', 'walk'), ...pup('sleep', 'sit', 'joy', 'run'), dream, () => thought(76, 58), () => chair('back'), () => chair('front'), ...twice(cactus, 4), ...twice(sheep), ...ravi('blink', 'idle'),
    ...DIGITS.slice(0, S.max).map((n) => () => headOf(GUESTS[n - 1].id, { k: 1, hat: hatOf(n - 1) }))],
  corner: () => [...scenery('sky', 'trees', 'near'), lamp, signpost, ...[0, 1, 2, 3].flatMap((i) => [() => sign(i, false), () => sign(i, true)]), ...ravi('walk', 'up', 'offer', 'cheer'), ...pup('sit', 'run', 'joy'), ...GOAL_ART],
  travel: () => [() => facade(FACADE[party.goal ?? 0]), ...ravi('up', 'float', 'shrug', 'idle', 'walk'), ...rides(), ...pup('sit', 'run')],
  shelf: () => [...scenery('store'), ...flipped('walk', 'climb', 'grab', 'idle', 'up', 'hang'), ...ravi('hold', 'carry'), ...DIGITS.map((n) => () => toy(n - 1))],
  machine: () => [...scenery('machine'), ...ravi('up', 'cheer', 'idle', 'catch', 'hold'), ...pup('sit', 'joy'), ...DIGITS.map((n) => () => toolArt(n))],
  market: () => [...scenery('aisle'), ...ravi('push', 'rest', 'cheer', 'wave'), ...flipped('grab', 'idle'), ...twice(gondola, 4), ...twice((f) => elephant(f >> 1, f & 1), 8), ...pup('sit', 'run')],
  checkout: () => [...scenery('aisle'), ...flipped('rest', 'cheer', 'wave'), ...['idle', 'scan', 'bye'].flatMap((p) => twice((f) => toucan(p, f))), ...sparks(), ...pup('sit')],
  post: () => [...scenery('post'), ...ravi('walk', 'think', 'offer', 'carry', 'wave', 'idle'), ...flipped('walk'), ...pup('sit', 'run'), ...twice(capybara),
    ...DIGITS.slice(0, S.max).flatMap((n) => [() => headOf(GUESTS[n - 1].id, { k: CELL(1)[4], eyes: n - 1 === party.star ? 'shut' : 'open' }), () => headOf(GUESTS[n - 1].id, { k: 1 })])],
  map: () => [...scenery('map'), ...(Number.isInteger(party.away) ? frames(GUESTS[party.away].id, ['read'], { k: 1.7 }) : [])],
  kitchen: () => [...scenery('kitchen', 'room'), ...flipped('carry', 'hold', 'cheer', 'walk'), ...pup('sit', 'run')],
  decorate: () => [...ravi('idle', 'walk', 'grab', 'shh', 'cheer', 'offer'), ...pup('sit', 'joy'), ...friends({ flip: true }, 'walk'), ...friends({}, 'idle', 'wave', 'blink', 'cheer'), ...star({ hat: null }, 'tiptoe', 'shock', 'front'), ...star({}, 'cheer', 'hold', 'offer')],
  serve: () => [...scenery('lunch', 'table'), dish, tray, hand, ...friends({ k: 1.6, flip: false }, 'bust', 'munch', 'cheer'), ...star({ k: 1.6, flip: false }, 'bust', 'munch', 'cheer')],
  dance: () => [...frames('ravi', ['idle', 'dance', 'cheer', 'front'], { hat: hatOf(5) }), ...friends({}, 'idle', 'blink', 'dance', 'cheer', 'groove'), ...star({}, 'idle', 'blink', 'dance', 'cheer', 'groove', 'offer'), ...pup('joy', 'sit')],
  bye: () => [...frames('ravi', ['idle', 'offer', 'blink'], { hat: hatOf(5), flip: true }), ...friends({ flip: false }, 'idle', 'walk', 'groove'), ...star({ flip: false }, 'idle', 'walk', 'groove'), ...pup('sit')],
  rest: () => [...scenery('room', 'roomNight'), ...flipped('walk', 'front'), ...ravi('yawn', 'sleep'), ...pup('sit', 'sleep')]
};
const THEN = { closet: 'room', room: 'corner', corner: 'travel', shelf: 'machine', market: 'checkout', post: 'map', map: 'post', kitchen: 'decorate', decorate: 'serve', serve: 'dance', dance: 'bye', bye: 'rest', rest: 'closet' };
const GOALS = ['shelf', 'market', 'post'];

export function* show(name = 'closet') {
  for (let at = name; ;) {
    party.scene = at;
    Audio.prepare(LINES[at](S.max));
    if (S.ready) {
      prepare(PREP[at]());
      yield* settle();
    }
    const then = at === 'travel' ? GOALS[party.goal] : THEN[at];
    if (then) {
      Audio.prepare(LINES[then](S.max));
      prepare(PREP[then](), true);
    }
    at = yield* SCENES[at]();
  }
}
