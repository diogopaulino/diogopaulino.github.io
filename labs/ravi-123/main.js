/* ==========================================================================
   Ravi 1·2·3 — entrada, botões e tamanho da tela
   --------------------------------------------------------------------------
   O canvas mostra a cena; a legenda e os números são HTML, legíveis e tocáveis
   em qualquer tamanho. O laço do jogo mora em engine.js.
   ========================================================================== */

import { Audio } from './audio.js';
import { boot, play, press, hurry, pickable, spotAt, setFocus, pause, resume, skip, S, DIGITS } from './engine.js';
import { show, party, checks, reset, fill, SCENES } from './scenes.js';
import { TOYS } from './props.js';
import { person } from './cast.js';

const $ = (id) => document.getElementById(id);
const canvas = $('screen');
const app = $('app');
const pad = $('number-pad');
const caption = $('caption');
const plan = $('plan');
const root = document.documentElement;
const keys = new Map();

/* --------------------------------------------------------------------------
   Números
   -------------------------------------------------------------------------- */

for (const n of [...DIGITS, 0]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'key';
  b.dataset.n = b.textContent = n;
  b.ariaLabel = `Número ${n}`;
  b.addEventListener('click', () => press(n));
  b.addEventListener('focus', () => setFocus(n));
  b.addEventListener('blur', () => setFocus(-1));
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setFocus(n); });
  b.addEventListener('pointerleave', () => setFocus(-1));
  pad.append(b);
  keys.set(n, b);
}

let doneCount = -1;
function showPlanCount() {
  const count = checks().filter(Boolean).length;
  if (count === doneCount) return;
  doneCount = count;
  $('plan-count').textContent = `${count}/3`;
  $('btn-plan').ariaLabel = `Preparativos da festa, ${count} de 3`;
}

const hooks = {
  caption(text) {
    $('line').textContent = text;
    $('announcer').textContent = text;
  },
  offer(valid, names) {
    pad.classList.toggle('open', !!valid);
    for (const [n, b] of keys) {
      const on = !!valid?.includes(n);
      b.setAttribute('aria-disabled', String(!on));
      b.ariaLabel = `Número ${n}${on && names?.[n] ? `, ${names[n]}` : ''}`;
    }
    if (valid) showPlanCount();
  },
  count(n) {
    keys.get(n)?.animate([{ transform: 'none' }, { transform: 'translateY(-9px) scale(1.12)', filter: 'none', opacity: 1 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  }
};

/** Setas: percorrem só os números liberados nesta pergunta. */
function stepFocus(d) {
  const order = [...keys.keys()].filter((n) => pickable()?.includes(n));
  if (!order.length) return;
  const at = order.indexOf(Number(document.activeElement?.dataset?.n ?? NaN));
  keys.get(order[at < 0 ? (d > 0 ? 0 : order.length - 1) : (at + d + order.length) % order.length]).focus({ preventScroll: true });
}

/* --------------------------------------------------------------------------
   Teclado, toque e mouse
   -------------------------------------------------------------------------- */

function toggleSound() {
  Audio.init();
  const muted = Audio.toggleMute();
  const b = $('btn-sound');
  b.setAttribute('aria-pressed', String(!muted));
  b.ariaLabel = muted ? 'Ligar o som' : 'Desligar o som';
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.requestFullscreen?.();
  } catch (_) {
    /* o navegador recusou */
  }
}

function repeat() {
  Audio.init();
  Audio.repeatLast();
}

window.addEventListener('keydown', (e) => {
  if (plan.open || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if ((key === ' ' || key === 'enter') && e.target.closest?.('button, a')) return;
  const act = {
    arrowleft: () => stepFocus(-1), arrowup: () => stepFocus(-1), arrowright: () => stepFocus(1), arrowdown: () => stepFocus(1),
    ' ': hurry, enter: hurry, r: repeat, m: toggleSound, f: toggleFullscreen
  }[key] || (/^[0-9]$/.test(key) ? () => press(Number(key)) : null);
  if (!act) return;
  e.preventDefault();
  act();
});

const point = (e) => {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
};
canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  e.preventDefault();
  if (!pickable()) { hurry(); return; }
  const n = spotAt(...point(e), e.pointerType === 'mouse' ? 2 : 7);
  if (n === null) repeat();
  else press(n);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const n = spotAt(...point(e));
  canvas.style.cursor = n === null ? 'default' : 'pointer';
  setFocus(n ?? -1);
});
canvas.addEventListener('pointerleave', () => setFocus(-1));

caption.addEventListener('click', repeat);
$('btn-sound').addEventListener('click', toggleSound);
$('btn-fs').hidden = !document.fullscreenEnabled;
$('btn-fs').addEventListener('click', toggleFullscreen);

/* --------------------------------------------------------------------------
   Caderno da festa: o jogo pausa enquanto ele está aberto
   -------------------------------------------------------------------------- */

function setupPlan() {
  const again = $('plan-again');
  $('btn-plan').addEventListener('click', () => {
    const done = checks();
    const tips = [
      done[0] ? `Pronto: ${TOYS[party.toy].name}.` : 'Aperte 1 na esquina. A fábrica monta o brinquedo.',
      done[1] ? `Pronto: ${party.food.reduce((a, n) => a + n, 0)} coisas na sacola.` : 'Aperte 2 na esquina. Conte cada comida.',
      done[2] ? `Pronto: ${party.guests.length} na lista.` : 'Aperte 3 na esquina. Escolha os amigos.'
    ];
    $('plan-note').textContent = done.every(Boolean) ? 'Tudo pronto! Aperte 4 na esquina.' : 'Falta pouco. Escolha qualquer um, em qualquer ordem.';
    plan.querySelectorAll('li').forEach((li, i) => {
      li.classList.toggle('done', done[i]);
      li.querySelector('span').textContent = tips[i];
    });
    again.textContent = 'Recomeçar';
    plan.showModal();
    pause();
    Audio.suspend();
  });
  again.addEventListener('click', () => {
    if (again.textContent === 'Recomeçar') {
      again.textContent = 'Confirmar reinício';
      return;
    }
    reset();
    play(show('room'));
    plan.close();
  });
  plan.addEventListener('close', () => {
    if (document.hidden) return;
    Audio.resume();
    resume();
  });
}

/* --------------------------------------------------------------------------
   Tamanho: múltiplo inteiro de pixel quando cabe, senão ocupa o espaço todo
   -------------------------------------------------------------------------- */

function fit() {
  const side = innerWidth > innerHeight && innerHeight < 520;
  root.dataset.fit = side ? 'side' : 'stack';
  const css = getComputedStyle(app), px = (k) => parseFloat(css[k]) || 0;
  const gap = px('rowGap');
  const w = app.clientWidth - px('paddingLeft') - px('paddingRight');
  const h = app.clientHeight - px('paddingTop') - px('paddingBottom') - caption.offsetHeight - gap - (side ? 0 : pad.offsetHeight + gap);
  const max = Math.min(w / canvas.width, h / canvas.height), dpr = devicePixelRatio || 1;
  const whole = Math.floor(max * dpr) / dpr;
  const k = whole / max > 0.9 ? whole : max;
  root.style.setProperty('--sw', `${canvas.width * k}px`);
  root.style.setProperty('--sh', `${canvas.height * k}px`);
}

/* --------------------------------------------------------------------------
   Partida
   -------------------------------------------------------------------------- */

/** Adianta os quadros do Ravi andando, um por folga do navegador. */
function warm() {
  const jobs = [];
  for (const flip of [false, true]) for (const pose of ['walk', 'carry', 'push']) for (let f = 0; f < 8; f++) jobs.push([pose, f, { flip }]);
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 60));
  const work = () => {
    if (!jobs.length) return;
    const [pose, f, o] = jobs.shift();
    person('ravi', pose, f, o);
    idle(work);
  };
  idle(work);
}

boot(canvas.getContext('2d', { alpha: false }), hooks);
setupPlan();
fit();
new ResizeObserver(fit).observe(app);
play(show());
skip(1 / 30);
resume();
warm();

window.addEventListener('blur', () => Audio.suspend());
window.addEventListener('focus', () => { if (!document.hidden && !plan.open) Audio.resume(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    Audio.suspend();
  } else if (!plan.open) {
    Audio.resume();
    resume();
  }
});
window.addEventListener('pagehide', () => { pause(); Audio.suspend(); });
window.addEventListener('pageshow', (e) => { if (e.persisted && !plan.open) resume(); });

window.__ravi = {
  scenes: Object.keys(SCENES),
  party,
  ready: fill,
  go: (name) => play(show(name)),
  press,
  skip,
  get scene() { return party.scene; },
  get options() { return pickable(); },
  get counting() { return S.plate; }
};
