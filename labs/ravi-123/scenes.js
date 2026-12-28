/* ==========================================================================
   Ravi 1·2·3 — cenas
   --------------------------------------------------------------------------
   A festa surpresa, na ordem dos clássicos educativos de DOS:

     quarto → sala → esquina → (viagem → fábrica | mercado | correio)* → festa

   Regra única: o número apertado é a quantidade que aparece, contada em voz
   alta. Exceções, sempre com a figura da opção no botão: placas da esquina,
   prateleira da fábrica, máquinas e convidados.

   O nível (S.max) limita os números a 3, 5 ou 9. Só aparece botão do que dá
   para fazer agora. A Nina, cachorrinha do Ravi, acompanha a história toda.

   Um número, uma cor: a mesma no botão e na cena (HUE, em pix.js). Escolhas
   ficam em cartões separados, e quem já foi escolhido sai da lista.

   - Quarto: a fantasia do cabide vale até o fim da festa e tem um poder.
   - Ovelhas: a mesma escolha decide de quem é a festa.
   - Esquina: 1 fábrica, 2 mercado, 3 correio, só o que falta. Com os três
     feitos, só o 4: a festa.
   - Rodas: o veículo tem exatamente N rodas. 0 vai a pé. No caminho, estrelas
     para pegar e lombadas; tocar na cena faz o veículo pular.
   - Fábrica: brinquedo N da prateleira. A máquina N age N vezes. 0 embrulha.
   - Mercado: N de cada comida e N balões.
   - Correio: um convidado por carta, casa N do mapa. 0 encerra a lista.
   - Festa: cada convidado come N, até o que foi comprado. Depois N velinhas.
   ========================================================================== */

import { W, H, R, INK, WHITE, put, putScaled, sprite, textMid, digit, tile, tidy, HUE } from './pix.js';
import { star as starArt, GUESTS, person, nina, wear, worn, outfit, SUITS, headOf, hatOf, elephant, toucan, capybara } from './cast.js';
import {
  TOYS, FOODS, VEHICLES, toy, food, balloon, gift, envelope, lollipop, sheep, candle, cake, tag, wheel, chassis, skate,
  tool, dough, plate, press as pressArt, boot, cart, mailVan, hand, zed, shadow, camera, butterfly, puff, spark
} from './props.js';
import {
  place, placeSoon, strip, chair, cactus, fridge, banner, lamp, sign, signpost, facade, gondola, slot, counter, bag, mailbox,
  thought, bubbles, rack, rowH, rowY, keypad, keyX, keyW, portrait, tray, dish, ladder, box, dream, logo, ADDRESS, STOPS, GROUND, ROAD
} from './places.js';
import {
  S, clock, stage, fork, join, ease, tween, glide, toss, say, tell, count, ask, listen, picked, hush, DIGITS,
  Actor, Pup, walk, hop, cast, confetti, poof, sparkle, shade, open, close, snapshot,
  frames, prepare, settle,
  jolt, spring, putSpring, land, burst, steam, DUST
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
  prepare(frames('ravi', ['shock', 'cheer', 'walk', 'idle', 'float']));
  ravi.pose = 'shock';
  yield* hop(ravi, 14, 0.4);
  confetti(26, ravi.x, 130);
  Audio.fanfare();
  ravi.pose = 'cheer';
  dog.yap();
  yield* tell(F.suit(n - 1), 0.2);
  yield* tell(F.suitCool);
  dog.boss = ravi;
  if ((yield* POWER[n - 1](ravi)) !== 'gone') yield* walk(ravi, 344, { v: 124 });
  yield* close();
  return 'room';
}
/* O poder de cada fantasia, na mesma ordem do cabide. */
const POWER = [
  function* (a) { yield* hop(a, 18); confetti(18, a.x, 130); },
  function* (a) {
    for (let i = 0; i < 2; i++) { yield* hop(a, 24, 0.42); S.shake = 0.3; Audio.tool(4); burst(a.x, a.y, DUST, 14); yield 0.12; }
  },
  function* (a) {
    a.pose = 'float';
    Audio.engine();
    let t = 0;
    yield* tween(1.3, (k) => {
      a.z = Math.sin(k * Math.PI) * 40;
      if (clock.t - t > 0.09) { t = clock.t; if (a.z > 20) steam(a.x, a.y + 2); burst(a.x, a.y - a.z, ['#ffd23a', '#ff8a24', '#fff'], 2, 0.4); }
    });
    a.z = 0;
    land(a, 0.25);
  },
  function* (a) {
    a.pose = 'float';
    yield* tween(0.2, (k) => { a.y = 184 + 3 * k; }, ease.out);
    land(a, 0.25);
    Audio.swish();
    const x = a.x;
    yield* tween(1.1, (k) => { a.z = 60 * ease.out(Math.min(1, k * 1.6)); a.x = x + 320 * k * k; });
    return 'gone';
  },
  function* (a) {
    for (const h of [20, 44]) { Audio.boing(); yield* hop(a, h, 0.3 + h / 160); }
    sparkle(a.x, 130, 8, 24);
  },
  function* (a) {
    yield* tween(0.25, (k) => { S.dark = k * 0.7; });
    Audio.magic();
    yield 0.35;
    S.dark = 0;
    S.shake = 0.15;
    yield* hop(a, 26, 0.45);
  }
];
const plaque = (n) => sprite(`plaque${n}`, 20, 22, 10, 11, (g) => tile(g, n, 0, 0));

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
          putSpring(c, sheep(s.x < s.to ? (j > 0 && j < 1 ? 1 : beat(9)) : 0), s.x, 51 + (s.y - 51) * j - Math.sin(j * Math.PI) * 26, s);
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
      fork((function* () {
        yield* glide(s, { x: s.to }, 1.1, ease.line);
        jolt(s, 0.2);
      })());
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
  land(ravi, 0.25);
  ravi.pose = 'think';
  o.star = 1;
  Audio.magic();
  yield* tell(F.birthday(party.star), 0.4);
  o.star = 0;
  ravi.pose = 'cheer';
  Audio.success();
  fork(hop(ravi, 16));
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
  sparkle(226, n === 4 ? 97 : rows[n - 1], 9, 34);
  fork(hop(ravi, 14));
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
/** lift: altura do conjunto; body: altura só da carroceria, para montar e balançar. */
export function vehicle(c, n, x, y, roll, { lift = 0, body = 0 } = {}) {
  const v = VEHICLES[n], f = Math.floor(roll / 5);
  const wheels = (far) => v.wheels.forEach((w) => { if (!!w[3] === far) put(c, wheel(w[2], ((f % 4) + 4) % 4, far), x + w[0], y + w[1]); });
  const j = Math.round(Math.abs(Math.sin(roll * 0.05)) * (v.skate ? 0 : 1) + body);
  put(c, shadow(n === 9 ? 96 : n < 3 ? 40 : 78), x, y);
  y -= Math.round(lift);
  wheels(true);
  put(c, chassis(n, 'back'), x, y - j);
  const fr = { pedal: 14, juggle: 14, skate: 5 }[v.pose];
  put(c, person('ravi', v.pose, fr ? Math.floor(roll / (400 / fr / 4)) % 8 : beat(5), { helmet: v.helmet }), x + v.at[0], y + v.at[1] - j);
  if (v.skate) {
    const s = Math.floor(roll / 40) % 8 < 4 ? 1 : -1;
    put(c, skate(f % 4, 1), x + 8 * s, y);
    put(c, skate(f % 4, 0), x - 8 * s, y);
  }
  put(c, chassis(n, 'front'), x, y - j);
  wheels(false);
}

const goldStar = () => sprite('goldStar', 22, 22, 11, 11, (g) => starArt(g, 0, 0, 8.5, R.yellow, INK));

function* travel() {
  const goal = party.goal ?? 0;
  const ravi = new Actor('ravi', 118, 161), dog = new Pup(ravi, 88, 164);
  const o = { cam: 0, roll: 0, veh: 0, x: 118, loose: [], end: 1e9, body: 0, bumpAt: -9, stars: [], fast: 0 };
  // Lombadas no asfalto a cada 170 px: o veículo salta em cima de cada uma.
  const BUMP = 170;
  stage((c) => {
    street(c, o.cam);
    const door = o.end - o.cam;
    for (let x = 40 - (o.cam % 260); x < Math.min(W + 20, door - 14); x += 260) put(c, lamp(), x, GROUND - 2);
    if (door < W + 10) put(c, facade(FACADE[goal]), door, GROUND - 12);
    flutter(c, 2, 60, 76, 220, 30);
    for (let x = BUMP - (o.cam % BUMP); x < W + 10; x += BUMP) {
      c.fillStyle = '#1a1022';
      c.fillRect(Math.round(x) - 7, ROAD - 2, 14, 3);
      c.fillStyle = '#ffcc2e';
      c.fillRect(Math.round(x) - 5, ROAD - 3, 10, 2);
    }
    for (const s of o.stars) if (s.x - o.cam < W + 10) put(c, goldStar(), s.x - o.cam, s.y + Math.sin(clock.t * 5 + s.c) * 3);
    if (o.fast > 0.75) {
      c.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 4; i++) c.fillRect(Math.round(W - ((o.cam * 1.7 + i * 97) % (W + 60))), [70, 96, 122, 142][i], 26, 1);
    }
    dog.draw(c);
    for (const w of o.loose) if (w[3]) put(c, wheel(w[2], w.f & 3, true), w.x, w.y);
    if (o.veh) vehicle(c, o.veh, o.x, ROAD, o.roll, { lift: ravi.z + Math.max(0, Math.sin(Math.min(1, (clock.t - o.bumpAt) / 0.24) * Math.PI)) * 6, body: o.body - spring(ravi) * 12 });
    else ravi.draw(c);
    for (const w of o.loose) if (!w[3]) put(c, wheel(w[2], w.f & 3, false), w.x, w.y);
  }, 'town');
  yield* open();
  let n = yield* ask(F.wheelsAsk, [...DIGITS, 0], { zero: true, names: { 0: 'ir a pé' }, icons: (i) => (i ? null : person('ravi', 'walk', 1.5)) });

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
      fork((function* () {
        yield* tween(0.46, (q) => { w.x = x0 + (o.x + s[0] - x0) * q; w.y = ROAD + s[1] - Math.abs(Math.sin(q * Math.PI * 2)) * 14 * (1 - q); w.f = Math.floor(w.x / 7) & 3; }, ease.out);
        burst(w.x, ROAD, DUST, 4, 0.4);
        sparkle(w.x, w.y, 2, 8);
      })());
    });
    ravi.pose = 'shrug';
    yield 0.35;
    // As rodas ficam no chão e a carroceria cai em cima delas
    poof(o.x, ROAD - 40, 3);
    yield 0.16;
    fl.done = true;
    o.loose = [];
    ravi.z = 0;
    o.veh = n;
    party.wheels = n;
    let hit = false;
    yield* tween(0.5, (k, t) => {
      o.body = 44 * (1 - k);
      if (t > 0.55 && !hit) { hit = true; Audio.clank(); S.shake = 0.14; burst(o.x, ROAD, DUST, 14, 0.9); }
    }, ease.bounce);
    o.body = 0;
    jolt(ravi, 0.3);
    yield* tell(qty(n, THINGS.wheel));
    S.plate = -1;
  };

  o.x = ravi.x;
  let going = 0;
  for (;;) {
    if (n) yield* swap();
    else if (going === 0) { ravi.pose = 'walk'; say(F.onFoot); }
    if (n && VEHICLES[n].wheels.length) Audio.engine();
    if (n) { Audio.horn(); say(F.ride(n)); say(F.letsGo); }
    // Dá para trocar de rodas no caminho, até a chegada.
    const top = n ? 185 : 72, far = n ? 900 : 360;
    let v = 0, more = -1, t = 0, bump = Math.floor((o.cam + o.x + 20) / BUMP), smoke = 0;
    if (o.end > 1e8) {
      o.end = o.cam + far + 150;
      for (let i = 0, x = o.cam + 290; x < o.end - 60; x += n ? 62 : 80) o.stars.push({ x, y: 112 - Math.sin(i * 0.9) * 12, c: i++ });
    }
    const base = ravi.x;
    // Pega impulso para trás antes de arrancar
    if (n) {
      yield* glide(o, { x: base - 9 }, 0.26, ease.out);
      burst(o.x - 16, ROAD, DUST, 10, 0.7);
    }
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
      o.fast = n ? v / 185 * Math.min(1, left / 90) : 0;
      o.x += (base + (n && left > 120 ? 12 : 0) - o.x) * Math.min(1, dt * 5);
      const at = Math.floor((o.cam + o.x + 20) / BUMP);
      if (n && at > bump) { bump = at; o.bumpAt = clock.t; burst(o.x + 16, ROAD, DUST, 5, 0.5); }
      if (n && (smoke += dt) > 0.13) { smoke = 0; burst(o.x - 24, ROAD, DUST, 1, 0.35); }
      while (o.stars.length && o.stars[0].x - o.cam < o.x + 16) {
        const s = o.stars.shift();
        sparkle(s.x - o.cam, s.y, 4, 9);
        Audio.twinkle(s.c);
      }
      if (was < 1.2 && t >= 1.2 && left > 260) listen(DIGITS, { free: true });
      if (left < 260 && more < 0) hush();
      const p = picked();
      if (p > 0 && p !== n) more = p;
      return more > 0 || left < 0.6;
    };
    hush();
    dog.pull = 0;
    going++;
    if (more < 0) break;
    n = more;
  }
  if (o.veh) {
    // Freada, e o Ravi salta para a calçada
    jolt(ravi, 0.35);
    burst(o.x + 22, ROAD, DUST, 14, 0.8);
    yield 0.3;
    ravi.x = o.x + 6;
    ravi.pose = 'cheer';
    poof(o.x, ROAD - 22, 2);
    yield 0.14;
    o.veh = 0;
    yield* hop(ravi, 24, 0.42);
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

function* shelf() {
  const ravi = new Actor('ravi', 340, 190), dog = new Pup(ravi, 372, 194, { side: 1, gap: 34 });
  // O nível pode mudar no menu: a prateleira acompanha até a caixa sair.
  const o = { gone: -1, b: null, max: 0 }, bottom = (n) => rowY(n, o.max) + rowH(o.max) - (o.max > 5 ? 2 : 4);
  stage((c) => {
    c.drawImage(place('store'), 0, 0);
    if (o.gone < 0) o.max = Math.max(S.max, o.b?.i + 1 || 0);
    put(c, rack(o.max), 92, 0);
    if (o.gone >= 0) { c.fillStyle = 'rgb(48,52,84)'; c.fillRect(147, bottom(o.gone) - 15, 30, 15); }
    if (o.stuck) { c.fillStyle = 'rgb(48,52,84)'; c.fillRect(147, bottom(o.stuck.n) - 15, 30, 15); put(c, box(o.stuck.n - 1), o.stuck.x, bottom(o.stuck.n)); }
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
    spots: () => DIGITS.map((i) => spot(i, 95, rowY(i, S.max) - 1, 112, rowH(S.max)))
  });
  yield* walk(ravi, 193, { v: 84, end: 'climb' });
  ravi.ground = 0;
  const y0 = ravi.y;
  yield* count(n, 0.42, (i, k) => {
    const y = y0 - (i - 1 + ease.out(Math.min(1, k * 1.25))) * rowH(o.max) * 0.68;
    ravi.dist = (y0 - y) * 1;
    ravi.y = y;
  });
  ravi.pose = 'hang';
  ravi.flip = true;
  // A caixa está presa: balança, balança e sai
  const stuck = { x: 161 };
  o.stuck = stuck;
  yield* tween(0.42, (k) => { stuck.x = 161 + Math.sin(k * 26) * 2; stuck.n = n; });
  o.stuck = null;
  Audio.pop();
  burst(172, bottom(n), DUST, 10, 0.7);
  o.gone = n;
  o.b = { i: n - 1, x: 161, y: bottom(n), k: 1, front: true };
  Audio.swish();
  yield* tween(0.35, (k) => { o.b.x = 161 + 20 * k; o.b.y = bottom(n) + (ravi.y - 32 - bottom(n)) * k; }, ease.both);
  S.plate = -1;
  const by = o.b.y - ravi.y;
  const high = y0 - ravi.y;
  Audio.swish();
  yield* tween(0.3 + n * 0.045, (k) => { ravi.y = y0 - high * (1 - k); o.b.y = ravi.y + by; ravi.dist = ravi.y; }, ease.in);
  Audio.stamp();
  S.shake = 0.12;
  land(ravi, 0.32);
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

function face(c, look, talk, ouch) {
  const x = 131, y = 25;
  for (const k of [-11, 11]) {
    const blink = ouch || clock.t % 4.2 < 0.14;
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

/* Estilhaços de cada máquina, na cor do que ela faz. */
const CHIPS = [
  null, ['#ffe0a0', '#c8803c'], ['#ffffff', '#c8d0e0'], ['#fff08a', '#ffcc2e'], DUST, ['#ffbcdc', '#ff78b4'], ['#74dcf4', '#d4f8ff'],
  ['#8cec6e', '#35c04c'], ['#fff08a', '#ffffff'], ['#ff5a5a', '#ffd23a', '#3a6cec', '#35c04c', '#ff78b4']
];
/** O que se mexe na máquina: esteira, pistões e ponteiro. */
function works(c, o) {
  c.fillStyle = '#6b7391';
  for (let x = 76 + (((o.belt % 14) + 14) % 14); x < 314; x += 14) c.fillRect(Math.round(x), 151, 6, 1);
  for (let i = 0; i < 3; i++) {
    const y = Math.round(o.work ? 40 + Math.sin(clock.t * 16 + i * 2) * 8 : 47);
    c.fillStyle = '#1a1022';
    c.fillRect(223 + i * 22, y, 14, 6);
    c.fillStyle = o.work ? '#ffe07a' : '#e0a024';
    c.fillRect(224 + i * 22, y + 1, 12, 4);
  }
  const a = o.work ? clock.t * 12 : -0.8;
  c.fillStyle = '#1a1022';
  for (let r = 0; r < 9; r += 2) c.fillRect(Math.round(185 + Math.cos(a) * r), Math.round(33 + Math.sin(a) * r), 2, 2);
}

function* machine() {
  const kind = party.next ?? 0;
  const ravi = new Actor('ravi', 30, 197, { pose: 'up' }), dog = new Pup(null, 116, 198);
  const o = { d: { ...DOUGH }, x: 104, y: BELT, z: 0, tool: null, tx: 185, ty: -130, f: 0, lit: -1, toy: false, gift: null, press: null, boot: null, box: { x: 73, y: 60 }, show: false, wrap: false, belt: 0, work: true, size: 1, sq: {} };
  /** A esteira anda junto com o que está em cima. */
  const carry = function* (what, x, dur) {
    let was = what.x;
    const go = glide(what, { x }, dur);
    fork(tween(dur + 0.05, () => { o.belt += what.x - was; was = what.x; }));
    yield* go;
  };
  let puffed = 0;
  stage((c) => {
    c.drawImage(place('machine'), 0, 0);
    works(c, o);
    put(c, keypad(S.max, o.wrap), 56, 78);
    if (o.lit >= 0) {
      c.fillStyle = beat(8) ? '#ffe14a' : '#fff';
      const x = keyX(o.lit, S.max), w = keyW(o.lit, S.max);
      for (const [a, b, p, h] of [[x - 1, 79, w + 2, 2], [x - 1, 99, w + 2, 2], [x - 1, 79, 2, 22], [x + w - 1, 79, 2, 22]]) c.fillRect(a, b, p, h);
    }
    face(c, Math.max(-3, Math.min(3, (o.x - 131) / 18)), Audio.busy(), Math.abs(spring(o.sq)) > 0.08);
    if (o.work && clock.t - puffed > 0.34) { puffed = clock.t; steam(80, 16); }
    if (o.box) {
      c.save();
      c.beginPath();
      c.rect(0, 0, W, 118);
      c.clip();
      put(c, box(kind), o.box.x, o.box.y);
      c.restore();
    }
    if (o.show && !o.toy && !o.gift) putSpring(c, dough(o.d), o.x, o.y - o.z, o.sq);
    if (o.toy) putScaled(c, toy(kind), o.x, o.y - o.z - (o.size === 1 ? Math.abs(Math.sin(clock.t * 7)) * 5 : 0), o.size * (1 + spring(o.sq)), o.size * (1 - spring(o.sq)));
    if (o.gift) putSpring(c, gift(kind), o.gift.x, o.gift.y, o.gift);
    if (o.tool) put(c, tool(o.tool, o.f), o.tx, BELT - 18 + o.ty);
    if (o.press !== null) put(c, pressArt(o.press, o.f), o.x, BELT + o.ty);
    if (o.boot !== null) put(c, boot(o.boot), 288, 138);
    dog.draw(c);
    ravi.draw(c);
    if (o.gift?.front) putSpring(c, gift(kind), o.gift.x, o.gift.y, o.gift);
  }, 'factory');
  yield* open();
  Audio.swish();
  yield* tween(0.4, (k) => { o.box.y = 60 + 80 * k; }, ease.in);
  o.box = null;
  S.shake = 0.5;
  Audio.clank();
  burst(73, 112, ['#ffcc2e', '#ff78b4', '#ffffff'], 16);
  yield 0.45;
  o.show = true;
  Audio.boing();
  yield* toss(o, 118, BELT, 26, 0.38);
  jolt(o.sq, 0.4);
  yield* carry(o, 185, 0.7);
  jolt(o.sq, 0.18);
  o.work = false;

  let used = 0;
  for (;;) {
    o.wrap = used > 0;
    const n = yield* ask(used ? F.toolMore : F.toolAsk, used ? [...DIGITS, 0] : DIGITS, {
      hint: used ? 0 : undefined, names: { 0: 'embrulhar', ...Object.fromEntries(DIGITS.map((i) => [i, F.tool(i)])) }, icons: (i) => (i ? toolArt(i) : gift(kind)),
      spots: () => [...DIGITS, 0].map((i) => spot(i, keyX(i, S.max), 80, keyW(i, S.max), 20))
    });
    o.lit = n;
    S.plate = -1;
    if (!n) break;
    used++;
    say(F.tool(n));
    o.tool = n;
    o.f = 0;
    ravi.pose = 'idle';
    o.work = true;
    o.tx = 185;
    fork(hop(ravi, 14));
    sparkle(keyX(n, S.max) + keyW(n, S.max) / 2, 90, 5, 14);
    yield* tween(0.38, (k) => { o.ty = -130 + 130 * k; }, ease.back);
    yield 0.25;
    const swing = { 2: 40, 4: 44 }[n] || 0, long = n > 5;
    yield* count(n, long ? 0.46 : 0.5, (i, k) => {
      if (k === 0) {
        Audio.tool(n);
        o.hit = false;
        if (n === 9) o.f = i;
      }
      if (n === 9) o.d = TOOL_HIT[9](o.d, i);
      else o.f = n === 8 ? (k < 0.5 ? 0 : 1) : k < 0.7 ? 1 : 0;
      if (n === 1 || n === 5 || n === 7) o.ty = k < 0.12 ? -14 * (1 - k / 0.12) : -14 * ease.out((k - 0.12) / 0.88);
      if (n === 6 || n > 7) o.tx = 185 + Math.sin(k * Math.PI * 2) * 7;
      if (swing) o.ty = k < 0.25 ? -swing * (1 - (k / 0.25) ** 2) : -swing * ease.out((k - 0.25) / 0.75);
      const at = swing ? 0.25 : 0.12;
      if (k >= at && !o.hit) { o.hit = true; if (n !== 9) o.d = TOOL_HIT[n](o.d, i);
        jolt(o.sq, n === 4 ? 0.45 : swing ? 0.32 : 0.24);
        burst(o.x, BELT - 12, CHIPS[n], n === 4 ? 12 : 7, 0.8);
        steam(80, 16);
        fork(hop(ravi, 7, 0.28));
        if (n === 4) S.shake = 0.14;
        if (n === 8) sparkle(o.x, BELT - 10, 3);
      }
      if (n === 3) o.z = 34 * 4 * k * (1 - k);
    });
    o.z = 0;
    o.tx = 185;
    o.f = n === 9 ? 9 : 0;
    yield* tween(0.25, (k) => { o.ty = -130 * k; }, ease.in);
    o.tool = null;
    o.lit = -1;
    o.work = false;
    ravi.pose = 'up';
  }

  // Monta, embrulha e chuta
  say(F.making);
  o.press = 0;
  o.work = true;
  yield* tween(0.35, (k) => { o.ty = -130 + 130 * k; }, ease.out);
  Audio.clank();
  for (let i = 0; i < 6; i++) { o.f = i & 1; S.shake = 0.1; steam(o.x + (i & 1 ? 26 : -26), BELT - 6); burst(o.x, BELT - 20, CHIPS[9], 4, 0.8); if (i % 2) Audio.tool(5); yield 0.16; }
  o.toy = true;
  o.size = 0.2;
  yield* tween(0.3, (k) => { o.ty = -130 * k; }, ease.in);
  o.press = null;
  o.work = false;
  Audio.magic();
  confetti(24, o.x, BELT - 20);
  yield* tween(0.36, (k, t) => { o.size = 0.2 + 0.8 * k; o.z = 80 * t * (1 - t); }, ease.back);
  o.size = 1;
  o.z = 0;
  jolt(o.sq, 0.3);
  sparkle(o.x, BELT - 16, 10, 24);
  ravi.pose = 'cheer';
  fork(hop(ravi, 18, 0.42));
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
  jolt(o.gift, 0.35);
  yield* tween(0.3, (k) => { o.ty = -130 * k; }, ease.in);
  o.press = null;
  o.lit = -1;
  yield 0.2;
  o.boot = 0;
  yield* carry(o.gift, 262, 0.55);
  jolt(o.gift, 0.12);
  yield 0.3;
  o.boot = 1;
  Audio.boing();
  jolt(o.gift, 0.45);
  burst(270, BELT - 10, CHIPS[3], 12);
  o.gift.front = true;
  ravi.pose = 'catch';
  yield* toss(o.gift, ravi.x + 14, ravi.y - 44, 46, 0.75);
  Audio.stamp();
  land(ravi, 0.3);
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

function drawCart(c, x, y, load, up = 0) {
  put(c, shadow(40), x, y);
  y -= Math.round(up);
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
  const o = { cam: 0, load: [], fly: null, taken: [0, 0, 0, 0], blow: 0, air: null, balloons: 0, wave: false, sink: {} };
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
    // O carrinho afunda com o peso, treme andando e fica leve com os balões
    drawCart(c, cartX(), ravi.y + 1, o.load, (ravi.pose === 'push' ? beat(11) : 0) - spring(o.sink) * 10 + Math.min(5, o.balloons * 0.6) * (0.8 + Math.sin(clock.t * 3) * 0.2));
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
      // Balança na prateleira antes de pular
      const t = Math.max(0, Math.min(1, (q - 0.12) / 0.73)), x1 = cartX() + 2, y1 = ravi.y - 20;
      w.x = w.x0 + (x1 - w.x0) * t;
      w.y = w.y0 + (y1 - w.y0) * t + (q < 0.12 ? 2 : 0) - 4 * t * (1 - t) * Math.max(24, w.y0 - 78);
      if (t > 0.6) ravi.pose = 'idle';
      if (t === 1) { o.fly = null; o.load.push(i); Audio.pop(); jolt(o.sink, 0.35); sparkle(x1, y1 - 4, 3, 10); }
    });
    got[i] = n;
    ravi.flip = false;
    ravi.pose = 'cheer';
    fork(hop(ravi, 14));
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
    if (q === 1) { o.air = null; o.balloons = i; Audio.pop(); sparkle(cartX() + 4, 76, 3, 14); }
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
  const o = { sum: 0, item: null, scan: 0, bags: 0, pose: 'idle', big: 0, led: {}, bag: {} };
  stage((c) => {
    c.drawImage(place('aisle'), 0, 0);
    put(c, counter('back'), 44, 182);
    put(c, toucan(o.pose, o.pose === 'idle' ? (Audio.busy() ? beat(6) : 0) : beat(6)), 168, 144);
    put(c, counter('front'), 44, 182);
    const s = String(o.sum), w = s.length * 9;
    for (let i = 0; i < s.length; i++) put(c, led(+s[i]), 86 - w / 2 + i * 9, 95 - Math.abs(spring(o.led)) * 14);
    if (o.scan > 0) { c.fillStyle = 'rgba(255,60,60,.8)'; c.fillRect(137, 116, 24, 2); }
    if (o.item) put(c, food(o.item.f), o.item.x, o.item.y);
    for (let i = 0; i < o.bags; i++) putSpring(c, bag(3), 204 + i * 24, 124, i === o.bags - 1 ? o.bag : {});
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
    jolt(o.led, 0.3);
    yield* tween(d * 0.4, (k) => { o.item.x = 148 - 18 * k; o.item.y = 124 + 8 * k; });
    o.scan = 0;
    o.item = null;
    const bags = Math.min(3, 1 + Math.floor(((i + 1) / list.length) * 2.99));
    if (bags > o.bags) { o.bags = bags; jolt(o.bag, 0.35); burst(204 + (bags - 1) * 24, 122, DUST, 6, 0.6); }
  }
  Audio.cashRegister();
  o.pose = 'bye';
  yield* tween(0.3, (k) => { o.big = Math.max(0.01, k); }, ease.back);
  o.big = 1;
  ravi.pose = 'cheer';
  fork(hop(ravi, 18, 0.42));
  confetti(24, 82, 60);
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

/** Cartões na nuvem: só quem ainda pode vir. Até cinco, uma fileira de cartões
 *  altos; com mais gente, duas fileiras de cartões deitados. */
const deck = () => {
  const free = levels().filter((n) => n - 1 !== party.star && !party.guests.includes(n - 1));
  return free.length && party.guests.length ? [...free, 0] : free;
};
const cardAt = (i, total) => {
  if (total <= 5) return [160 + (i - (total - 1) / 2) * 54 - 22, 13, 44, 66];
  const top = Math.ceil(total / 2), row = i < top ? 0 : 1, n = row ? total - top : top;
  const step = Math.min(64, 270 / top);
  return [160 + (i - row * top - (n - 1) / 2) * step - 25, 9 + row * 45, 50, 40];
};

function* post() {
  const back = party.away;
  party.away = null;
  const ravi = new Actor('ravi', back ? 214 : -24, 163), dog = new Pup(ravi, back ? 184 : -56, 166);
  const o = { cloud: 0, capi: 0, mail: null, open: 0, cards: [], at: 0, pick: -1, pickAt: 0, box: {} };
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
    putSpring(c, mailbox(o.open), 262, 160, o.box);
    cast(c, dog, ravi);
    if (o.mail) put(c, envelope(), o.mail.x, o.mail.y);
    if (o.cloud > 0) {
      const tall = o.cards.length > 5 ? 90 : 70;
      putScaled(c, thought(278, tall), 21, tall > 70 ? 7 : 11, o.cloud);
      if (o.cloud === 1) {
        put(c, bubbles(), ravi.x + 21, 95);
        o.cards.forEach((n, i) => {
          // Um cartão por vez; o escolhido pula
          const k = (clock.t - o.at - i * 0.05) / 0.2;
          if (k > 0) drawCard(c, n, i, o.cards.length, (k < 1 ? (1 - ease.back(k)) * -16 : 0) - (n === o.pick ? Math.sin(Math.min(1, (clock.t - o.pickAt) / 0.3) * Math.PI) * 9 : 0));
        });
      }
    }
  }, 'town');
  fork(open());
  yield* walk(ravi, 132, { v: 82 });
  ravi.flip = false;
  for (;;) {
    ravi.pose = 'think';
    o.cards = deck();
    Audio.magic();
    yield* tween(0.28, (k) => { o.cloud = Math.max(0.01, k); }, ease.back);
    o.cloud = 1;
    o.at = clock.t;
    o.pick = -1;
    const came = party.guests.length;
    if (!o.cards.length) { yield* tell(F.allCame); break; }
    const n = yield* ask(came ? F.guestMore : F.guestAsk, o.cards, {
      every: true, hint: came > 1 ? 0 : some(o.cards.filter(Boolean)), names: Object.fromEntries([...GUESTS.map((g, i) => [i + 1, g.name]), [0, 'pronto']]),
      icons: (i) => (i ? headOf(GUESTS[i - 1].id, { k: 1 }) : okIcon()), spots: o.cards.map((n, i) => spot(n, ...cardAt(i, o.cards.length)))
    });
    if (!n) break;
    const [px, py, pw, ph] = cardAt(o.cards.indexOf(n), o.cards.length);
    o.pick = n;
    o.pickAt = clock.t;
    sparkle(px + pw / 2, py + ph / 2, 8, 22);
    fork(hop(ravi, 14));
    yield 0.42;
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
    jolt(o.box, 0.3);
    burst(262, 120, ['#ffffff', '#ffcc2e'], 10, 0.8);
    yield 0.35;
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

/** Cartão do amigo: moldura e ficha na cor do número, coladas no rosto. */
const card = (n, big) => sprite(`card${n}|${big ? 1 : 0}`, 54, 70, 2, 2, (g) => {
  const [w, h] = big ? [44, 66] : [50, 40];
  g.rrect(0, 0, w, h, 5).paint(HUE[n || 4], { s: 0 });
  if (!n) g.rrect(3, 3, w - 6, h - 6, 3);
  else if (big) g.rrect(3, 3, w - 6, 43, 3);
  else g.rrect(16, 3, w - 19, h - 6, 3);
  g.paint(R.cream[1], { o: null, s: 0 });
  if (n) digit(g, n, big ? 17 : 3, big ? 49 : 13, 1, WHITE, { r: 1.7, s: 0 });
});
function drawCard(c, n, i, total, dy = 0) {
  const [x, y0, w, h] = cardAt(i, total), big = total <= 5, y = y0 + Math.round(dy);
  put(c, card(n, big), x, y);
  if (!n) put(c, okIcon(), x + w / 2, y + h / 2);
  else put(c, headOf(GUESTS[n - 1].id, { k: big ? 0.86 : 0.7 }), x + (big ? 22 : 32), y + (big ? 27 : 22));
}
/** Pronto: o "sim" verde, sem número. */
const okIcon = () => sprite('okIcon', 34, 34, 17, 17, (g) => {
  g.ell(0, 0, 14, 14).paint(HUE[4], { s: 3 }).line([-6, 0, -2, 5, 7, -6], WHITE, 2.4);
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
    putSpring(c, mailVan(o.view, Math.floor(o.d / 6) & 3), o.x, o.y - (o.move ? beat(12) : 0), o);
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
    let puff = d0;
    o.move = true;
    yield* tween(d / 125, (k) => { o.x = x0 + (x - x0) * k; o.y = y0 + (y - y0) * k; o.d = d0 + d * k; if (o.d - puff > 11) { puff = o.d; burst(o.x - (o.view === 'side' ? 14 : o.view === 'left' ? -14 : 0), o.y, DUST, 2, 0.3); } });
    o.move = false;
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
    jolt(o, 0.22);
    sparkle(ADDRESS[i - 1][0], ADDRESS[i - 1][1] - 16, 3, 14);
    let t = 0;
    yield (dt) => { t += dt; return t > 0.24 && (!Audio.busy() || t > 0.7); };
  }
  const [hx, hy] = ADDRESS[who];
  o.mail = { x: o.x, y: o.y - 14 };
  Audio.swish();
  yield* toss(o.mail, hx, hy - 10, 22, 0.5);
  o.mail = null;
  Audio.stamp();
  confetti(22, hx, hy - 16);
  yield 0.35;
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
  const o = { open: 0, bags: true, fly: [], box: {} };
  stage((c) => {
    c.drawImage(place('kitchen'), 0, 0);
    putSpring(c, fridge(o.open), 168, 164, o.box);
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
      jolt(o.box, 0.05);
      Audio.pop();
    })());
    yield 0.17;
  }
  o.bags = false;
  ravi.pose = 'idle';
  yield 0.5;
  o.open = 0;
  Audio.clank();
  jolt(o.box, 0.14);
  S.shake = 0.12;
  burst(168, 164, DUST, 12, 0.8);
  ravi.pose = 'cheer';
  fork(hop(ravi, 16));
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
    if (table.cake) putSpring(c, cake(), 160, 162, table);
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
  confetti(24, 160, 30);
  fork(hop(ravi, 14));
  yield 0.4;
  say(F.balloons);
  yield 0.8;
  yield* count(n, 0.55, (i, k) => {
    if (k === 0) { Audio.swish(); up = { i: i - 1, x: ravi.x + 12, y: ravi.y - 44 }; ravi.pose = 'wave'; }
    const [x, y] = HANG[i - 1], q = ease.out(Math.min(1, k * 1.1));
    up.x = ravi.x + 12 + (x - ravi.x - 12) * q;
    up.y = ravi.y - 44 + (y - ravi.y + 44) * q;
    if (k === 1) { up = null; o.balloons = i; o.pop = i - 1; o.popAt = clock.t; sparkle(x, y - 12, 4, 12); Audio.pop(); }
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
  jolt(table, 0.4);
  sparkle(160, 140, 10, 26);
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
  [ravi, ...gang].forEach((a, i) => { a.pose = 'cheer'; fork(cheers(a, i)); });
  fork(hop(hero, 26, 0.45));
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
  const t = { x: 206, y: 174, k: 0.2 };
  table.gift = null;
  const draw = S.draw;
  S.draw = (c) => { draw(c); putScaled(c, toy(party.toy), t.x, t.y, t.k); };
  hero.pose = 'cheer';
  hero.flip = true;
  fork(toss(t, 226, 138, 14, 0.5));
  fork(glide(t, { k: 1 }, 0.5, ease.back));
  confetti(24, 206, 150);
  Audio.magic();
  sparkle(206, 156, 14, 26);
  yield* tell(F.cool, 0.6);
  yield* close();
  return 'serve';
}

/** Ola: cada um pula um pouco depois do vizinho, três vezes. */
function* cheers(a, i) {
  yield (i % 5) * 0.08;
  for (let k = 0; k < 3; k++) { yield* hop(a, 14, 0.36); yield 0.12; }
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
  const o = { who: null, x: 160, wants: 0, plate: [], hand: null, mood: 'bust', dish: {}, me: {} };
  const seat = (i, n) => [160 + (i - (n - 1) / 2) * Math.min(15, 78 / n), 151 - (i & 1) * 3];
  const shelfAt = (i, n) => [160 + (i - (n - 1) / 2) * Math.min(23, 200 / n), 189 - (i & 1)];
  stage((c) => {
    c.drawImage(place('lunch'), 0, 0);
    if (o.who !== null) {
      const g = GUESTS[o.who];
      putSpring(c, person(g.id, o.mood, o.mood === 'bust' ? (clock.t % 3 < 0.15 ? 1 : 0) : beat(6), { k: 1.6, hat: hatOf(o.who) }), o.x, 172 - (o.mood === 'cheer' ? Math.abs(Math.sin(clock.t * 8)) * 7 : 0), o.me);
    }
    flutter(c, 2, 20, 40, 280, 40);
    put(c, nina(o.mood === 'bust' ? 'sit' : 'joy', beat(7, 4)), 286, 142 - (o.mood === 'bust' ? 0 : beat(6) * 4));
    c.drawImage(place('table'), 0, 130);
    putSpring(c, dish(), 160, 153, o.dish);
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
    jolt(o.me, 0.12);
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
        if (q === 1 && o.done !== o.cur) { o.done = o.cur; Audio.pop(); jolt(o.dish, 0.16); sparkle(x, y - 6, 2, 8); }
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
      jolt(o.me, 0.09);
      burst(160, 122, CHIPS[1], 6, 0.6);
      yield bite * 0.4;
    }
    yield 0.35;
    o.mood = 'cheer';
    Audio.success();
    sparkle(160, 90, 10, 44);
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
    jolt(table, 0.16);
    sparkle(160, 126, 3, 14);
  });
  yield* tell(qty(n, THINGS.candle));
  S.plate = -1;
  yield* tween(0.3, (k) => { dark = k * 0.68; });
  yield* tell(F.wish(party.star));
  hero.pose = 'offer';
  Audio.blowAir();
  yield 0.3;
  for (let i = n - 1; i >= 0; i--) { table.lit = i; steam(160 + (i - (n - 1) / 2) * Math.min(5, 26 / n), 128); yield Math.min(0.12, 0.5 / n); }
  yield 0.25;
  dark = 0;
  Audio.fanfare();
  confetti(80);
  dog.yap();
  all.forEach((a, i) => { a.pose = 'cheer'; fork(cheers(a, i)); });
  yield* tell(F.hooray, 0.9);

  // Brincadeira livre: cada número é uma nota e uma pessoa pula
  all.forEach((a, i) => { a.pose = 'dance'; a.seed = i * 0.17; });
  o.dance = o.label = true;
  say(F.music);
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
    sparkle(a.x + 13, a.y - 34, 4, 10);
    jolt(ravi, 0.12);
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
  yield* tween(0.5, (k) => { o.card = Math.max(0.01, k); }, ease.back);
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
const scenery = (...names) => names.map((n) => () => placeSoon(n));
const twice = (f, n = 2) => Array.from({ length: n }, (_, i) => () => f(i));
const friends = (o, ...poses) => party.guests.flatMap((id, i) => frames(GUESTS[id].id, poses, { hat: hatOf(id), flip: SEATS[i][0] > 160, ...o }));
const star = (o, ...poses) => (party.star < 0 ? [] : frames(GUESTS[party.star].id, poses, { flip: true, hat: hatOf(party.star), ...o }));
const rides = () => DIGITS.slice(0, S.max).flatMap((n) => {
  const v = VEHICLES[n];
  return [() => chassis(n, 'back'), () => chassis(n, 'front'), ...frames('ravi', [v.pose], { helmet: v.helmet }),
    ...v.wheels.flatMap((w) => twice((f) => wheel(w[2], f, !!w[3]), 4))];
});
const sparks = () => Array.from({ length: 45 }, (_, i) => () => spark(i % 9, Math.floor(i / 9)));
const hung = (named) => twice((i) => i, party.food?.[4] || 0).flatMap((_, i) => [-1, 0, 1].map((w) => () => balloon(i, named ? i + 1 : -1, w)));
const plates = () => DIGITS.slice(0, S.max).map((n) => () => plate(n));
const names = () => DIGITS.slice(0, S.max).map((n) => () => tag(GUESTS[n - 1].name));
const flies = () => twice((i) => butterfly(i >> 1, i & 1), 6);
const PREP = {
  closet: () => [...SUITS.map((_, i) => () => plaque(i + 1)), logo, ...scenery('bedroom'), ...SUITS.map((_, i) => () => outfit(i)), ...ravi('wave', 'up', 'catch', 'idle'), ...pup('sit', 'joy', 'run'), ...twice(puff, 6)],
  room: () => [bubbles, () => zed(1), () => zed(2), ...plates(), ...names(), ...scenery('roomNight', 'room'), ...ravi('awake', 'yawn', 'sleep', 'front', 'think', 'cheer', 'wave', 'walk'), ...pup('sleep', 'sit', 'joy', 'run'), dream, () => thought(76, 58), () => chair('back'), () => chair('front'), ...twice(cactus, 4), ...twice(sheep), ...ravi('blink', 'idle'),
    ...DIGITS.slice(0, S.max).map((n) => () => headOf(GUESTS[n - 1].id, { k: 1, hat: hatOf(n - 1) }))],
  corner: () => [...flies(), ...scenery('sky', 'trees', 'near'), lamp, signpost, ...[0, 1, 2, 3].flatMap((i) => [() => sign(i, false), () => sign(i, true)]), ...ravi('walk', 'up', 'offer', 'cheer'), ...flipped('offer'), ...pup('sit', 'run', 'joy'), ...GOAL_ART],
  travel: () => [...flipped('idle', 'blink'), ...plates(), ...flies(), ...[40, 78, 96].map((w) => () => shadow(w)), ...twice((i) => skate(i >> 1, i & 1), 8), ...twice((i) => wheel(3.4, i >> 1, !!(i & 1)), 8), ...sparks(), goldStar, ...twice(puff, 6), () => facade(FACADE[party.goal ?? 0]), ...ravi('up', 'float', 'shrug', 'idle', 'walk'), ...rides(), ...pup('sit', 'run')],
  shelf: () => [...scenery('store'), ladder, ...twice((i) => box(i), 9), () => rack(S.max), ...flipped('walk', 'climb', 'grab', 'idle', 'up', 'hang'), ...ravi('hold', 'carry'), ...DIGITS.map((n) => () => toy(n - 1))],
  machine: () => [...plates(), ...twice((i) => pressArt(i >> 1, i & 1), 4), ...twice(boot), ...DIGITS.map((n) => () => tool(n, 1)), () => gift(party.next ?? 0), ...scenery('machine'), () => keypad(S.max, false), () => keypad(S.max, true), ...ravi('up', 'cheer', 'idle', 'catch', 'hold'), ...pup('sit', 'joy'), ...DIGITS.map((n) => () => toolArt(n))],
  market: () => [...plates(), () => shadow(60), ...scenery('aisle'), ...twice((i) => food(i), 4), ...twice((i) => food(i, 0.7), 4), () => cart('back'), () => cart('front'), ...twice((i) => balloon(i, -1, 0), S.max), ...sparks(), ...ravi('push', 'rest', 'cheer', 'wave'), ...flipped('grab', 'idle', 'blink'), ...twice(gondola, 4), ...twice((f) => elephant(f >> 1, f & 1), 8), ...pup('sit', 'run')],
  checkout: () => [...scenery('aisle'), () => counter('back'), () => counter('front'), ...twice(led, 10), ...twice((i) => food(i), 5), () => bag(3), ...flipped('rest', 'cheer', 'wave'), ...['idle', 'scan', 'bye'].flatMap((p) => twice((f) => toucan(p, f))), ...sparks(), ...pup('sit')],
  post: () => [...flipped('idle', 'blink'), () => thought(278, 90), () => thought(278, 70), ...scenery('post'), ...twice(mailbox), envelope, bubbles, ...sparks(), ...ravi('walk', 'think', 'offer', 'carry', 'wave', 'idle'), ...flipped('walk'), ...pup('sit', 'run'), ...twice(capybara),
    okIcon, ...deck().flatMap((n, i, all) => [() => card(n, all.length <= 5), ...(n ? [1, all.length <= 5 ? 0.86 : 0.7].map((k) => () => headOf(GUESTS[n - 1].id, { k })) : [])])],
  map: () => [...plates(), ...names(), ...flies(), ...scenery('map'), arrow, portrait, () => envelope(0.8), ...['side', 'up', 'left'].flatMap((v) => twice((f) => mailVan(v, f), 4)), ...(Number.isInteger(party.away) ? frames(GUESTS[party.away].id, ['read'], { k: 1.7 }) : [])],
  kitchen: () => [...scenery('kitchen', 'room'), ...twice(fridge), ...twice((i) => food(i, 0.7), 4), () => bag(3), ...flipped('carry', 'hold', 'cheer', 'walk'), ...pup('sit', 'run')],
  decorate: () => [...twice(cactus, 4), () => shadow(70), banner, partyTable, cake, () => gift(party.toy, 0.8), ...hung(), ...sparks(), ...ravi('idle', 'walk', 'grab', 'shh', 'cheer', 'offer'), ...pup('sit', 'joy'), ...friends({ flip: true }, 'walk'), ...friends({}, 'idle', 'wave', 'blink', 'cheer'), ...star({ hat: null }, 'tiptoe', 'shock', 'front'), ...star({}, 'cheer', 'hold', 'offer')],
  serve: () => [...scenery('lunch', 'table'), dish, tray, hand, ...friends({ k: 1.6, flip: false }, 'bust', 'munch', 'cheer'), ...star({ k: 1.6, flip: false }, 'bust', 'munch', 'cheer')],
  dance: () => [camera, ...twice(cactus, 4), ...hung(), ...hung(true), ...DIGITS.slice(0, S.max).flatMap((n) => twice((f) => candle(n - 1, f), 3)), ...frames('ravi', ['idle', 'blink', 'dance', 'cheer', 'front'], { hat: hatOf(5) }), ...friends({}, 'idle', 'blink', 'dance', 'cheer', 'groove', 'front'), ...star({}, 'idle', 'blink', 'dance', 'cheer', 'groove', 'offer', 'front'), ...pup('joy', 'sit')],
  bye: () => [lollipop, ...frames('ravi', ['wave'], { hat: hatOf(5) }), ...frames('ravi', ['idle', 'offer', 'blink'], { hat: hatOf(5), flip: true }), ...friends({ flip: false }, 'idle', 'blink', 'walk', 'groove'), ...star({ flip: false }, 'idle', 'blink', 'walk', 'groove'), ...pup('sit')],
  rest: () => [polaroid, () => chair('back'), () => chair('front'), () => cactus(3), cake, ...flipped('idle', 'blink'), ...scenery('room', 'roomNight'), ...flipped('walk', 'front'), ...ravi('yawn', 'sleep'), ...pup('sit', 'sleep')]
};
const THEN = { closet: 'room', room: 'corner', corner: 'travel', shelf: 'machine', market: 'checkout', post: 'map', map: 'post', kitchen: 'decorate', decorate: 'serve', serve: 'dance', dance: 'bye', bye: 'rest', rest: 'closet' };
const GOALS = ['shelf', 'market', 'post'];

export function* show(name = 'closet') {
  for (let at = name; ;) {
    party.scene = at;
    Audio.prepare(LINES[at](S.max));
    // Uma festa enche umas 20 páginas do atlas. Limpa no descanso, antes de
    // preparar: depois apagaria os desenhos recém-feitos e a cena travaria.
    tidy(at === 'rest' ? 8 : 40);
    prepare(PREP[at]());
    if (S.ready) yield* settle();
    const then = at === 'travel' ? GOALS[party.goal] : THEN[at];
    if (then) {
      Audio.prepare(LINES[then](S.max));
      prepare(PREP[then](), true);
    }
    at = yield* SCENES[at]();
  }
}
