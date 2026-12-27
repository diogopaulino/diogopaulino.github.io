/* ==========================================================================
   Ravi 1·2·3 — boot, loop e entrada
   --------------------------------------------------------------------------
   Um único requestAnimationFrame com delta time real e passo lógico fixo.
   ========================================================================== */

import { initScreen, fit, toBuffer } from './screen.js';
import { Audio } from './audio.js';
import { hitTest } from './scenes.js';
import { initGame, update, draw, handleNumber, currentSpots, debugApi, setHover, chooseSpot, partyPlan, restart } from './game.js';
import { buildSprites } from './sprites.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

let ctx = null;
let accumulator = 0;
let last = 0;
let running = true;
let rafId = 0;
const plan = document.getElementById('plan');
const pad = document.getElementById('number-pad');
const planCount = document.getElementById('plan-count');
let previousSpots;
let previousCount = -1;

function refreshChoices() {
  const spots = currentSpots();
  if (spots === previousSpots) return;
  previousSpots = spots;
  const count = partyPlan().checks.filter(Boolean).length;
  if (previousCount !== count) {
    previousCount = count;
    planCount.textContent = count + '/3';
    document.getElementById('btn-plan').setAttribute('aria-label', `Preparativos da festa, ${count} de 3`);
  }
  pad.replaceChildren();
  for (const spot of spots || []) {
    if (spot.n < 0 || spot.w >= 200) continue;
    const button = document.createElement('button');
    button.className = 'hud-btn';
    button.type = 'button';
    button.textContent = spot.n;
    button.addEventListener('click', () => handleNumber(spot.n));
    pad.append(button);
  }
}

function setupPlan() {
  const again = document.getElementById('plan-again');
  document.getElementById('btn-plan').addEventListener('click', () => {
    const { checks, note, tips } = partyPlan();
    document.getElementById('plan-note').textContent = note;
    plan.querySelectorAll('li').forEach((li, i) => {
      li.classList.toggle('done', checks[i]);
      li.querySelector('span').textContent = tips[i];
    });
    again.textContent = 'Recomeçar';
    plan.showModal();
    Audio.suspend();
  });
  again.addEventListener('click', () => {
    if (again.textContent === 'Recomeçar') {
      again.textContent = 'Confirmar reinício';
      return;
    }
    restart();
    plan.close();
  });
  plan.addEventListener('close', () => {
    last = 0;
    accumulator = 0;
    if (!document.hidden) {
      Audio.resume();
      if (currentSpots()) Audio.repeatLast();
      startLoop();
    }
  });
}

function loop(now) {
  if (!running || plan.open) {
    rafId = 0;
    return;
  }

  const seconds = now / 1000;
  let delta = last ? seconds - last : STEP;
  last = seconds;
  if (delta > MAX_FRAME) delta = MAX_FRAME;

  accumulator += delta;
  let guard = 0;
  while (accumulator >= STEP && guard < 8) {
    update(STEP);
    accumulator -= STEP;
    guard++;
  }
  if (guard === 8) accumulator = 0;

  draw(ctx);
  refreshChoices();
  rafId = requestAnimationFrame(loop);
}

function startLoop() {
  if (rafId) return;
  rafId = requestAnimationFrame(loop);
}

/* --------------------------------------------------------------------------
   Entrada
   -------------------------------------------------------------------------- */

function onKeyDown(event) {
  if (plan.open || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.target.closest?.('button, a') && (event.key === ' ' || event.key === 'Enter')) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const n = chooseSpot(event.key === 'ArrowLeft' ? -1 : 1);
    if (n !== null) {
      event.preventDefault();
      const screen = document.getElementById('screen');
      screen.setAttribute('aria-label', `Número ${n}. Enter para confirmar.`);
      screen.focus({ preventScroll: true });
    }
    return;
  }
  if (/^[0-9]$/.test(event.key)) {
    event.preventDefault();
    handleNumber(Number(event.key));
    return;
  }
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    handleNumber(event.target.id === 'screen' ? chooseSpot() ?? -1 : -1);
    return;
  }
  if (event.key === 'r' || event.key === 'R') {
    event.preventDefault();
    handleNumber(-2);
    return;
  }
  if (event.key === 'm' || event.key === 'M') {
    event.preventDefault();
    Audio.init();
    syncSoundButton(document.getElementById('btn-sound'), Audio.toggleMute());
    return;
  }
  if (event.key === 'f' || event.key === 'F') {
    event.preventDefault();
    toggleFullscreen();
  }
}

function onPointerDown(event) {
  if (!event.isPrimary || event.button !== 0) return;
  const point = toBuffer(event.clientX, event.clientY);
  if (!point) return;
  // Dedo (criança pequena) ganha margem maior que o mouse.
  const n = hitTest(currentSpots(), point.x, point.y, event.pointerType === 'mouse' ? 5 : 10);
  event.preventDefault();
  handleNumber(n === null ? -1 : n);
}

/** Mouse sobre um botão numerado: o jogo desenha a moldura de destaque. */
function onPointerMove(event) {
  if (event.pointerType !== 'mouse') return;
  const point = toBuffer(event.clientX, event.clientY);
  const n = point ? hitTest(currentSpots(), point.x, point.y, 0) : null;
  setHover(n !== null && n >= 0 ? n : null);
}

function syncSoundButton(btn, muted) {
  if (!btn) return;
  btn.textContent = muted ? '♪̸' : '♪';
  btn.setAttribute('aria-pressed', String(!muted));
  btn.setAttribute('aria-label', muted ? 'Ligar o som' : 'Desligar o som');
}

async function toggleFullscreen() {
  const root = document.documentElement;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (root.requestFullscreen) await root.requestFullscreen();
  } catch (_) {
    /* ignore */
  }
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

async function boot() {
  const canvas = document.getElementById('screen');
  ctx = initScreen(canvas);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.font = '10px sans-serif';
  ctx.fillText('CARREGANDO...', 120, 100);

  try {
    await buildSprites();
    initGame();
    setupPlan();
    if (typeof window !== 'undefined') window.__ravi = debugApi();

    window.addEventListener('keydown', onKeyDown);
    const help = canvas.getAttribute('aria-label');
    canvas.addEventListener('blur', () => { setHover(null); canvas.setAttribute('aria-label', help); });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', () => setHover(null));

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(fit, 80);
    });

    // Perdeu o foco (outra janela/app): som suspende; volta ao focar.
    window.addEventListener('blur', () => Audio.suspend());
    window.addEventListener('focus', () => { if (!document.hidden && !plan.open) Audio.resume(); });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        running = false;
        if (rafId) {
          const id = rafId;
          rafId = 0;
          cancelAnimationFrame(id);
        }
        Audio.suspend();
      } else {
        running = true;
        last = 0;
        accumulator = 0;
        if (!plan.open) Audio.resume();
        startLoop();
      }
    });

    document.getElementById('btn-sound').addEventListener('click', (event) => {
      Audio.init();
      syncSoundButton(event.currentTarget, Audio.toggleMute());
    });
    const fullscreenButton = document.getElementById('btn-fs');
    fullscreenButton.hidden = !document.fullscreenEnabled;
    fullscreenButton.addEventListener('click', toggleFullscreen);

    document.addEventListener('fullscreenchange', fit);

    startLoop();
  } catch (err) {
    ctx.fillStyle = 'red';
    ctx.fillText('ERRO: ' + err.message, 20, 120);
    console.error(err);
  }
}

window.addEventListener('pagehide', () => {
  if (rafId) {
    const id = rafId;
    rafId = 0;
    cancelAnimationFrame(id);
  }
  Audio.suspend();
});

boot();
