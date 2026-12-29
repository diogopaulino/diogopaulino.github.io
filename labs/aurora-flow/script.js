/**
 * Aurora Flow: estado, controles e laço.
 * A física das cortinas está em curtains.js e o desenho em renderer.js.
 */
import { createCurtains, windSpeed } from './curtains.js?v=9';
import { QUALITY, createRenderer } from './renderer.js?v=9';

/* Cores em luz linear. O Kp de cada céu é só o ponto de partida: quem manda
   depois é o controle de vento solar. */
const SKIES = {
    fiorde: {
        name: 'Fiorde', kp: 4, swatch: ['#35f0a0', '#0c4a6e'], zenith: 0, gain: 1, stars: 1, twinkle: 1, chop: 0.32, exposure: 1.5,
        top: [0.0012, 0.0035, 0.011], low: [0.005, 0.016, 0.032], dusk: [0, 0, 0],
        green: [0.09, 1, 0.4], red: [0.42, 0.05, 0.16], violet: [0.42, 0.12, 0.85],
        moon: [0.2, 0.27, 0.4], air: [0.012, 0.028, 0.05]
    },
    calmaria: {
        name: 'Calmaria', kp: 1.2, swatch: ['#9be7c4', '#14233f'], zenith: 0, gain: 0.95, stars: 1.7, twinkle: 0.6, chop: 0.04, exposure: 1.5,
        top: [0.0008, 0.0022, 0.0085], low: [0.004, 0.012, 0.028], dusk: [0, 0, 0],
        green: [0.2, 1, 0.5], red: [0.3, 0.05, 0.12], violet: [0.3, 0.2, 0.8],
        moon: [0.07, 0.1, 0.17], air: [0.008, 0.018, 0.035]
    },
    tempestade: {
        name: 'Tempestade', kp: 8, swatch: ['#ff4f7b', '#2fe08b'], zenith: 0, gain: 0.66, stars: 0.7, twinkle: 1, chop: 0.75, exposure: 1.35,
        top: [0.004, 0.0015, 0.008], low: [0.014, 0.01, 0.026], dusk: [0, 0, 0],
        green: [0.13, 1, 0.34], red: [1.9, 0.07, 0.2], violet: [1, 0.12, 0.75],
        moon: [0.12, 0.13, 0.2], air: [0.02, 0.02, 0.04]
    },
    coroa: {
        name: 'Coroa', kp: 6.5, swatch: ['#c79bff', '#35f0a0'], zenith: 1, gain: 0.62, stars: 1.1, twinkle: 0.8, chop: 0.3, exposure: 1.4,
        top: [0.0015, 0.002, 0.009], low: [0.003, 0.006, 0.02], dusk: [0, 0, 0],
        green: [0.12, 1, 0.46], red: [1.1, 0.08, 0.36], violet: [0.8, 0.16, 1.1],
        moon: [0.15, 0.2, 0.3], air: [0.012, 0.028, 0.05]
    },
    crepusculo: {
        name: 'Crepúsculo', kp: 3.4, swatch: ['#ff9d6b', '#5b6cff'], zenith: 0, gain: 0.85, stars: 0.5, twinkle: 0.7, chop: 0.2, exposure: 1.5,
        top: [0.006, 0.014, 0.055], low: [0.045, 0.05, 0.11], dusk: [0.62, 0.2, 0.07],
        green: [0.12, 0.95, 0.5], red: [0.5, 0.12, 0.62], violet: [0.45, 0.2, 1],
        moon: [0.12, 0.13, 0.22], air: [0.055, 0.05, 0.1]
    }
};
const NAMES = Object.keys(SKIES);
// Tudo que é número ou cor transita de um céu para o outro.
const BLENDED = Object.keys(SKIES.fiorde).filter(prop => !['name', 'kp', 'swatch'].includes(prop));
const STORE = 'aurora-flow-v3';
const MOVE = 2.6;
const EYE = 0.042;

const $ = id => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (lo, hi, v) => {
    const t = clamp((v - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);

const canvas = $('canvas');
const rail = $('sceneRail');
const wind = $('wind');
const windText = $('windText');
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');

const curtains = createCurtains();
const renderer = createRenderer(canvas);

let sky = 'fiorde';
let kp = SKIES.fiorde.kp;
let goal = kp;
let base = { ...SKIES.fiorde };
let from = base;
let blend = 1;
let paused = false;
let clock = 0;
let previous = 0;
let meteor = null;
let nextMeteor = 6;
let nextSurge = 5;
const rings = [];
const ringData = new Float32Array(16);

/* ------------------------------------------------------------------ câmera */
const camera = { sin: 0, cos: 1 };

function aim(zenith) {
    // No horizonte, a água ocupa os 30% de baixo. Na coroa, o olhar vai ao zênite
    // magnético, 12° além da vertical, para onde as linhas do campo convergem.
    const low = Math.atan(renderer.lens[1] * 0.4);
    const angle = low + (Math.PI * 0.555 - low) * zenith;
    camera.sin = Math.sin(angle);
    camera.cos = Math.cos(angle);
}

function direction(clientX, clientY) {
    const x = (clientX / canvas.clientWidth * 2 - 1) * renderer.lens[0];
    const y = (1 - clientY / canvas.clientHeight * 2) * renderer.lens[1];
    const v = [x, camera.sin + y * camera.cos, camera.cos - y * camera.sin];
    const size = Math.hypot(...v);
    return v.map(n => n / size);
}

/* -------------------------------------------------------------------- cena */
function look() {
    return {
        ...base,
        rays: smooth(0.8, 4.5, kp),
        gain: base.gain * (0.6 + 0.04 * kp),
        red: base.red.map(v => v * (0.25 + 0.1 * kp)),
        violet: base.violet.map(v => v * (0.12 + 0.95 * smooth(3, 8, kp))),
        chop: clamp(base.chop + (kp - SKIES[sky].kp) * 0.03, 0.02, 1)
    };
}

function shootMeteor() {
    if (paused) return;
    const start = direction(canvas.clientWidth * (0.12 + Math.random() * 0.6), canvas.clientHeight * (0.04 + Math.random() * 0.2));
    const side = Math.random() < 0.3 ? -1 : 1;
    meteor = { start, speed: [side * (0.5 + Math.random() * 0.3), -0.28 - Math.random() * 0.16, 0], age: 0, life: 0.9 };
}

function meteorFrame() {
    if (!meteor) return null;
    const at = age => {
        const v = meteor.start.map((n, i) => n + meteor.speed[i] * age);
        const size = Math.hypot(...v);
        return v.map(n => n / size);
    };
    return { head: at(meteor.age), tail: at(Math.max(0, meteor.age - 0.32)), life: Math.sin(Math.PI * meteor.age / meteor.life) };
}

function step(dt) {
    const pace = calmMotion.matches ? 0.12 : 1;
    clock += dt * pace;
    if (blend < 1) {
        blend = calmMotion.matches ? 1 : Math.min(1, blend + dt / MOVE);
        const t = smooth(0, 1, blend);
        for (const prop of BLENDED) base[prop] = mix(from[prop], SKIES[sky][prop], t);
    }
    kp += (goal - kp) * (1 - Math.exp(-dt * 2.2));
    aim(base.zenith);

    if (!calmMotion.matches) {
        nextMeteor -= dt;
        if (nextMeteor < 0) {
            shootMeteor();
            nextMeteor = 9 + Math.random() * 16;
        }
        nextSurge -= dt * smooth(4, 8, kp);
        if (nextSurge < 0) {
            curtains.pulse(direction(canvas.clientWidth * Math.random(), canvas.clientHeight * (0.1 + Math.random() * 0.35)));
            nextSurge = 2 + Math.random() * 4;
        }
    }
    if (meteor && (meteor.age += dt) > meteor.life) meteor = null;
    for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].age += dt;
        if (rings[i].age > 4) rings.splice(i, 1);
    }
    curtains.update(dt, { kp, zenith: base.zenith, spread: renderer.lens[0], held: pointer !== null, pace });
}

function paint() {
    ringData.fill(0);
    rings.forEach(({ x, z, age, reach }, i) => ringData.set([x, z, age * reach * 0.3, 0.55 * Math.exp(-age)], i * 4));
    renderer.draw({ look: look(), tilt: [camera.sin, camera.cos], curtains, meteor: meteorFrame(), time: clock, rings: ringData });
    if (renderer.ready && !document.body.classList.contains('is-ready')) {
        document.body.classList.add('is-ready');
        stir();
    }
}

/* ---------------------------------------------------------------- qualidade
   Abaixo de ~48 quadros por segundo, desce um nível e mede de novo. Se nem o
   mais leve melhorou, o teto é do aparelho (a economia de bateria do iPhone
   trava em 30 Hz) e não da GPU: volta quase tudo e para de medir. */
const governor = { time: 0, frames: 0, first: 0, done: false };

function govern(gap) {
    if (governor.done || !renderer.ready || document.hidden || gap > 1000) return;
    governor.time += gap;
    if (++governor.frames < 8 || governor.time < 1000) return;
    const mean = governor.time / governor.frames;
    governor.time = governor.frames = 0;
    governor.first ||= mean;
    if (mean < 21) governor.done = true;
    else if (renderer.tier < QUALITY.length - 1) renderer.resize(renderer.tier + 1);
    else {
        if (mean > governor.first * 0.92) renderer.resize(1);
        governor.done = true;
    }
}

function frame(now) {
    const gap = previous ? now - previous : 16.7;
    previous = now;
    govern(gap);
    // Pausado, o laço só vive até terminar o relevo ou a troca de céu.
    step(paused && blend >= 1 ? 0 : Math.min(gap, 50) / 1000);
    paint();
    if (paused && blend >= 1 && renderer.ready) loop.stop();
}

/* --------------------------------------------------------------- interface */
function save() {
    try {
        localStorage.setItem(STORE, JSON.stringify({ scene: sky, kp: goal }));
    } catch { /* navegação privada */ }
}

function setWind(value) {
    goal = clamp(value, 0, 9);
    const text = `${Math.round(windSpeed(goal) / 5) * 5} km/s · Kp ${goal.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`;
    wind.value = goal;
    wind.setAttribute('aria-valuetext', text);
    wind.style.setProperty('--fill', goal / 9 * 100 + '%');
    windText.textContent = text;
}

function wake() {
    if (loop.isRunning()) return;
    previous = 0;
    loop.start();
}

function choose(name, strength = SKIES[name].kp) {
    sky = name;
    from = { ...base };
    blend = 0;
    setWind(strength);
    for (const chip of rail.children) {
        const on = chip.dataset.scene === name;
        chip.setAttribute('aria-selected', on);
        chip.tabIndex = on ? 0 : -1;
        if (on) rail.scrollTo({ left: chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2, behavior: calmMotion.matches ? 'auto' : 'smooth' });
    }
    save();
    wake();
}

let toastTimer = 0;
function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

let idleTimer = 0;
function stir() {
    document.body.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!paused) document.body.classList.add('is-idle'); }, 6000);
}

function togglePause() {
    paused = !paused;
    const button = $('playPause');
    $('meteor').disabled = paused;
    const label = paused ? 'Retomar' : 'Pausar';
    button.classList.toggle('is-paused', paused);
    button.title = `${label} (Espaço)`;
    button.setAttribute('aria-label', label);
    if (paused) loop.stop();
    else wake();
    stir();
}

async function saveImage() {
    const button = $('saveImage');
    if (!renderer.ready || button.disabled) return;
    button.disabled = true;
    const { tier } = renderer;
    try {
        const { saveCanvas } = await import('../shared/save-canvas.js');
        // O buffer do WebGL só é legível na mesma tarefa em que foi pintado.
        renderer.resize(0);
        paint();
        await saveCanvas(canvas, `aurora-flow-${Date.now()}.png`);
        toast('Imagem salva');
    } catch {
        toast('Não foi possível salvar a imagem');
    } finally {
        button.disabled = false;
        renderer.resize(tier);
        paint();
    }
}

/* ------------------------------------------------------------------- toque */
let pointer = null;
let grip = null;
let moved = false;

function tap(d) {
    if (d[1] > -0.012 || base.zenith > 0.5) {
        curtains.pulse(d);
        return;
    }
    const reach = EYE / -d[1];
    rings.push({ x: d[0] * reach, z: d[2] * reach, age: 0, reach });
    if (rings.length > 4) rings.shift();
}

canvas.addEventListener('pointerdown', event => {
    if (pointer !== null || (event.pointerType === 'mouse' && event.button)) return;
    pointer = event.pointerId;
    try { canvas.setPointerCapture(pointer); } catch { /* ponteiro sintético */ }
    grip = { x: event.clientX, y: event.clientY, d: direction(event.clientX, event.clientY) };
    moved = false;
    $('hint').classList.add('is-gone');
});
canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    if (!moved && Math.hypot(event.clientX - grip.x, event.clientY - grip.y) < 8) return;
    moved = true;
    const d = direction(event.clientX, event.clientY);
    curtains.drag(grip.d, d);
    grip.d = d;
});
function release(event, cancelled) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (!moved && !cancelled) tap(grip.d);
}
canvas.addEventListener('pointerup', event => release(event, false));
canvas.addEventListener('pointercancel', event => release(event, true));
for (const type of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(type, stir, { passive: true });

/* ---------------------------------------------------------------- controles */
rail.append(...NAMES.map(name => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.scene = name;
    chip.setAttribute('role', 'option');
    chip.style.setProperty('--from', SKIES[name].swatch[0]);
    chip.style.setProperty('--to', SKIES[name].swatch[1]);
    chip.textContent = SKIES[name].name;
    return chip;
}));
rail.addEventListener('click', event => {
    const chip = event.target.closest('[data-scene]');
    if (chip) choose(chip.dataset.scene);
});
rail.addEventListener('keydown', event => {
    const at = NAMES.indexOf(sky);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: NAMES.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    choose(NAMES[(to + NAMES.length) % NAMES.length]);
    rail.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
});
wind.addEventListener('input', () => {
    setWind(+wind.value);
    if (paused) {
        kp = goal;
        wake();
    }
});
wind.addEventListener('change', save);
$('meteor').addEventListener('click', shootMeteor);
$('playPause').addEventListener('click', togglePause);
$('saveImage').addEventListener('click', saveImage);

addEventListener('keydown', event => {
    if (!renderer || event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing) return;
    const pressed = event.key.toLowerCase();
    if (pressed === ' ' && !event.target.closest?.('button, a')) {
        event.preventDefault();
        togglePause();
    } else if (pressed === 'm') shootMeteor();
    else if (pressed === 's') saveImage();
    else if (pressed === 'f') document.querySelector('.header-actions .lab-icon-btn')?.click();
    else if (NAMES[pressed - 1]) choose(NAMES[pressed - 1]);
});

/* ------------------------------------------------------------------ partida */
const loop = window.LabRuntime.createLoop(frame, { maxFps: 60 });

function restore() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(STORE));
    } catch { /* começa no padrão */ }
    const name = saved && Object.hasOwn(SKIES, saved.scene) ? saved.scene : sky;
    base = { ...SKIES[name] };
    choose(name, saved && Number.isFinite(saved.kp) ? saved.kp : undefined);
    blend = 1;
    kp = goal;
}

if (renderer) {
    restore();
    window.LabRuntime.debounceResize(() => {
        renderer.resize();
        wake();
    });
    canvas.addEventListener('webglcontextlost', event => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
        renderer.restore();
        wake();
    });
    document.addEventListener('visibilitychange', () => { previous = 0; });
    setTimeout(() => $('hint').classList.add('is-gone'), 8000);
} else {
    document.body.classList.add('no-gl');
}
