/* ==========================================================================
   Ravi 1·2·3 — entrada, botões e tamanho da tela
   --------------------------------------------------------------------------
   Feito para quem ainda não lê: só aparece botão do que dá para usar agora,
   cada botão mostra a figura ou a quantidade em bolinhas, e a dica faz um
   deles pulsar. O canvas mostra a cena; a legenda e os números são HTML.
   O laço do jogo mora em engine.js.
   ========================================================================== */

import { Audio } from './audio.js';
import { boot, play, press, tap, touch, hurry, pickable, spotAt, setFocus, setMax, pause, resume, skip, S, DIGITS } from './engine.js';
import { show, party, fill, SCENES } from './scenes.js';
import { atlas } from './pix.js';
import { paintAhead } from './places.js';

const $ = (id) => document.getElementById(id);
const canvas = $('screen');
const lens = $('lens');
const sharp = lens.getContext('2d', { alpha: false });
const app = $('app');
const pad = $('number-pad');
const counter = $('counter');
const caption = $('caption');
const menu = $('menu');
const root = document.documentElement;
const coarse = matchMedia('(pointer: coarse)');
const keys = new Map();
const memory = {
  get(k) { try { return localStorage.getItem(`ravi-${k}`); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(`ravi-${k}`, v); } catch (_) { /* sem armazenamento */ } }
};

/* --------------------------------------------------------------------------
   Começar: o primeiro toque liga o som
   -------------------------------------------------------------------------- */

function begin() {
  Audio.init();
  if (S.ready) return;
  S.ready = true;
  $('start').hidden = true;
  fit();
}
$('start').addEventListener('click', begin);

/* --------------------------------------------------------------------------
   Números
   -------------------------------------------------------------------------- */

for (const n of [...DIGITS, 0]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'key';
  b.dataset.n = n;
  b.hidden = true;
  b.ariaLabel = `Número ${n}`;
  b.innerHTML = `<canvas width="1" height="1" hidden></canvas><b>${n}</b><i aria-hidden="true">${'<s></s>'.repeat(n)}</i>`;
  // Dedo: responde ao encostar. Teclado e leitor de tela chegam como click.
  b.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    begin();
    tap(n);
  });
  b.addEventListener('click', (e) => {
    if (e.detail) return;
    begin();
    press(n);
  });
  b.addEventListener('focus', () => setFocus(n));
  b.addEventListener('blur', () => setFocus(-1));
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setFocus(n); });
  b.addEventListener('pointerleave', () => setFocus(-1));
  pad.append(b);
  keys.set(n, b);
}

/* Uma figura por quadro: os botões entram um a um, e nove desenhos de uma vez
   seguravam a animação. */
const icons = [];
function setIcon(b, s) {
  const c = b.firstChild;
  c.hidden = !s?.w;
  if (c.hidden) return;
  c.width = s.w;
  c.height = s.h;
  if (icons.push([c, s]) === 1) requestAnimationFrame(drawIcon);
}
function drawIcon() {
  if (!icons.length) return;
  const [c, s] = icons[0];
  c.getContext('2d', { willReadFrequently: true }).drawImage(s.c, s.sx, s.sy, s.w, s.h, 0, 0, s.w, s.h);
  icons.shift();
  if (icons.length) requestAnimationFrame(drawIcon);
}

let shown = 0;
/** Espaço dos números, medido em fit(): ler a cada pergunta refaz o layout. */
const area = { w: 0, h: 0 };
/** Colunas que deixam cada botão o maior possível no espaço dos números. */
function arrange() {
  if (!shown) return;
  const { w, h } = area;
  let best = 2, size = 0;
  if (root.dataset.fit === 'side') best = 2;
  else for (let c = 1; c <= shown; c++) {
    const k = Math.min(w / c, (h / Math.ceil(shown / c)) * 1.1);
    if (k >= size) { size = k; best = c; }
  }
  // Mesmo número de linhas, linhas equilibradas: 3 e 3, não 5 e 1.
  if (root.dataset.fit !== 'side') best = Math.ceil(shown / Math.ceil(shown / best));
  pad.style.setProperty('--cols', best);
  pad.style.setProperty('--rows', Math.ceil(shown / best));
  // Última linha incompleta fica no centro.
  const last = shown % best;
  [...pad.children].filter((b) => !b.hidden).forEach((b, i) => {
    b.style.gridColumnStart = root.dataset.fit !== 'side' && last && i === shown - last ? best - last + 1 : '';
  });
}

const hooks = {
  painted: magnify,
  caption(text) {
    $('line').textContent = text;
    $('announcer').textContent = text;
  },
  offer(valid, o) {
    pad.classList.toggle('open', !!valid);
    hooks.point(-1);
    if (!valid) return;
    counter.replaceChildren();
    icons.length = 0;
    shown = 0;
    for (const [n, b] of keys) {
      const on = valid.includes(n);
      b.hidden = !on;
      if (!on) continue;
      b.style.setProperty('--i', shown++);
      b.ariaLabel = `Número ${n}${o?.names?.[n] ? `, ${o.names[n]}` : ''}`;
      const icon = o?.icons?.(n);
      b.classList.toggle('pic', !!icon);
      b.classList.toggle('act', !n && !o?.zero);
      setIcon(b, icon);
    }
    arrange();
  },
  /** Contagem: uma ficha por número falado, até completar a fila. */
  count(i, total) {
    if (i === 1) {
      counter.replaceChildren(...Array.from({ length: total }, (_, k) => {
        const s = document.createElement('span');
        s.textContent = s.dataset.n = k + 1;
        return s;
      }));
    }
    counter.children[i - 1]?.classList.add('on');
  },
  point(n) {
    pad.querySelector('.hint')?.classList.remove('hint');
    keys.get(n)?.classList.add('hint');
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
  begin();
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
  begin();
  Audio.repeatLast();
}

window.addEventListener('keydown', (e) => {
  if (menu.open || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if ((key === ' ' || key === 'enter') && e.target.closest?.('button, a')) return;
  const act = {
    arrowleft: () => stepFocus(-1), arrowup: () => stepFocus(-1), arrowright: () => stepFocus(1), arrowdown: () => stepFocus(1),
    ' ': hurry, enter: hurry, r: repeat, m: toggleSound, f: toggleFullscreen
  }[key] || (/^[0-9]$/.test(key) ? () => press(Number(key)) : null);
  if (!act) return;
  e.preventDefault();
  begin();
  act();
});

const point = (e) => {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
};
canvas.addEventListener('pointerdown', (e) => {
  if (e.button || !S.ready) return;
  e.preventDefault();
  touch(...point(e), e.pointerType === 'mouse' ? 3 : 10);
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

/* Sair pede dois toques no celular: mãozinha pequena esbarra no botão. */
let leaving = 0;
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('.back-link');
  if (!a || !coarse.matches || Date.now() - leaving < 2600) return;
  e.preventDefault();
  leaving = Date.now();
  a.classList.add('sure');
  setTimeout(() => a.classList.remove('sure'), 2600);
}, true);
app.addEventListener('contextmenu', (e) => e.preventDefault());

/* --------------------------------------------------------------------------
   Ajustes dos adultos: o jogo pausa enquanto a janela está aberta
   -------------------------------------------------------------------------- */

function setLevel(n) {
  setMax(n);
  memory.set('max', n);
  menu.querySelectorAll('[data-max]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.max) === n)));
}

function setupMenu() {
  const again = $('menu-again'), full = $('btn-fs');
  $('btn-menu').addEventListener('click', () => {
    again.textContent = 'Recomeçar';
    menu.showModal();
    pause();
    Audio.suspend();
  });
  menu.querySelectorAll('[data-max]').forEach((b) => b.addEventListener('click', () => setLevel(Number(b.dataset.max))));
  setLevel([3, 5, 9].find((n) => n === Number(memory.get('max'))) || 9);
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', toggleFullscreen);
  again.addEventListener('click', () => {
    if (again.textContent === 'Recomeçar') {
      again.textContent = 'Confirmar';
      return;
    }
    play(show());
    menu.close();
  });
  menu.addEventListener('close', () => {
    if (document.hidden) return;
    if (S.ready) Audio.resume();
    resume();
  });
}

/* --------------------------------------------------------------------------
   Tamanho: múltiplo inteiro de pixel quando cabe, senão ocupa o espaço todo
   -------------------------------------------------------------------------- */

function magnify() {
  if (lens.hidden) return;
  sharp.imageSmoothingEnabled = false;
  sharp.drawImage(canvas, 0, 0, lens.width, lens.height);
}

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
  /* Com fração, uns pixels sairiam maiores que os vizinhos. A cena vai para uma
     cópia no múltiplo inteiro de cima e o navegador só reduz essa cópia. */
  lens.hidden = k === whole;
  if (!lens.hidden) {
    const n = Math.min(6, Math.ceil(k * dpr));
    if (lens.width !== canvas.width * n) {
      lens.width = canvas.width * n;
      lens.height = canvas.height * n;
    }
    magnify();
  }
  root.style.setProperty('--sw', `${canvas.width * k}px`);
  root.style.setProperty('--sh', `${canvas.height * k}px`);
  Object.assign(area, { w: pad.clientWidth, h: pad.clientHeight });
  arrange();
}

/* --------------------------------------------------------------------------
   Partida
   -------------------------------------------------------------------------- */

// Tela pequena e na memória comum: em 320×200 isso custa menos do que ida e
// volta à placa de vídeo, e um desenho novo não segura a página.
boot(canvas.getContext('2d', { alpha: false, willReadFrequently: true }), hooks);
setupMenu();
play(show());
fit();
new ResizeObserver(fit).observe(app);
skip(1 / 30);
paintAhead();
resume();

window.addEventListener('blur', () => Audio.suspend());
window.addEventListener('focus', () => { if (S.ready && !document.hidden && !menu.open) Audio.resume(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    Audio.suspend();
  } else if (!menu.open) {
    if (S.ready) Audio.resume();
    resume();
  }
});
window.addEventListener('pagehide', () => { pause(); Audio.suspend(); });
window.addEventListener('pageshow', (e) => { if (e.persisted && !menu.open) resume(); });

window.__ravi = {
  scenes: Object.keys(SCENES),
  party,
  ready: fill,
  go: (name) => {
    S.ready = true;
    $('start').hidden = true;
    play(show(name));
  },
  press,
  skip,
  atlas,
  setMax,
  get scene() { return party.scene; },
  get options() { return pickable(); },
  get counting() { return S.plate; }
};
