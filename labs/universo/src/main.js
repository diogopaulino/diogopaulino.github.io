/**
 * Universo: interface, relógio e gestos. A cena fica em world.js e a física em
 * orbits.js (efemérides) e gravity.js (N corpos).
 */
import * as THREE from 'three';
import { GUESTS, PLANETS, RATES, SUN, WHATIF } from './data.js';
import { daysFromMs, msFromDays } from './orbits.js';
import { G, KMS_PER_AU_DAY, SUN_KG } from './gravity.js';
import { World } from './world.js';
import { Orbit } from './camera.js';

const $ = (id) => document.getElementById(id);
let last = 0;
const canvas = $('scene'), card = $('card'), rail = $('rail'), dock = $('dock'), labels = $('labels');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 768px)'), short = matchMedia('(max-height: 520px) and (orientation: landscape)');
const TILT = 0.8;           // elevação da câmera nos cenários "E se...?"
const PACES = [-1, 0, 2];   // devagar, normal, rápido: degraus de RATES a partir do ritmo de cada cena
const WIDE = 3;             // ritmo da visão geral: 1 dia/s
const WILD = 5;             // ritmo dos cenários: 1 mês/s

export const state = {
    focus: null, what: null, base: WIDE, pace: 1, playing: true,
    labels: true, paths: false, real: 0, ratio: 1, stale: true
};
const rate = () => RATES[Math.max(0, Math.min(RATES.length - 1, state.base + PACES[state.pace]))];

/* ---------- renderizador ---------- */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setClearColor(0x000000, 1);
const light = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4 || renderer.capabilities.maxTextureSize < 8192;
export const world = new World(renderer, light ? 2048 : 4096);
export const orbit = new Orbit(world, reduced);
const view = { width: 1, height: 1, paths: false };

function layout() {
    const width = innerWidth, height = innerHeight;
    const bar = dock.getBoundingClientRect();
    document.documentElement.style.setProperty('--dock', Math.round(bar.height) + 'px');
    const inset = { left: 0, right: 0, top: $('status').hidden || short.matches ? 56 : 112, bottom: height - bar.top };
    if (!card.hidden) {
        const box = card.getBoundingClientRect();
        if (small.matches && !short.matches) inset.bottom = height - box.top;
        else inset.right = width - box.left;
    }
    const resized = view.width !== width || view.height !== height || view.ratio !== state.ratio;
    if (resized) {
        const dpr = Math.min(devicePixelRatio || 1, 2) * state.ratio;
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        world.setView(width, height, dpr);
        Object.assign(view, { width, height, ratio: state.ratio });
    }
    orbit.resize(width, height, inset);
    hintRail();
    state.stale = true;
    if (resized && last) tick(0); // mudar o tamanho apaga o canvas: redesenha antes de pintar a tela
}

/* ---------- textos ---------- */

const number = (x, digits = 3) => x.toLocaleString('pt-BR', { maximumSignificantDigits: digits });
const NAMES = { sol: 'o Sol', terra: 'a Terra' };
const called = (body) => NAMES[body.id] || (body.def.kind === 'hole' ? 'o buraco negro' : body.def.kind === 'star' ? 'a estrela' : body.name);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

let toastTimer = 0;
function toast(text, ms = 3600) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').classList.add('on');
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}

/* ---------- ficha ---------- */

function showCard() {
    const body = state.focus;
    card.hidden = !body;
    if (body) {
        const { def, parent } = body;
        const root = parent || body;
        const facts = parent
            ? [['Diâmetro', number(def.km * 2, 4) + ' km'], [`Até ${called(parent)}`, number(def.a) + ' km'], ['Uma volta', number(def.period) + ' dias']]
            : def.facts || [['Massa', number(def.mass / SUN_KG) + '× a do Sol']];
        const family = root.moons.length ? [root, ...root.moons] : [];
        card.innerHTML = `
            <h2>${body.name}</h2>
            <p class="note">${def.note || 'Chegou de fora e mudou as órbitas de todo mundo.'}</p>
            <dl>${facts.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
            ${family.length ? `<div class="moons" role="group" aria-label="${root.name} e suas luas">${family.map((b) =>
                `<button type="button" data-go="${b.id}" aria-pressed="${b === body}">${b.name}</button>`).join('')}</div>` : ''}`;
        card.scrollTop = 0;
    }
    layout();
}

/* ---------- navegação ---------- */

export function visit(id, options) {
    const body = id && world.find(id);
    if (id && (!body || body.dead)) return;
    state.focus = body || null;
    if (body) world.detail(body);
    setBase(body ? body.def.rate ?? 2 : world.gravity ? WILD : WIDE);
    showCard();
    orbit.go(state.focus, { phi: world.gravity ? TILT : undefined, ...options });
    history.replaceState(null, '', body && !body.id.startsWith('novo') ? '#' + body.id : location.pathname + location.search);
    paintRail();
    tick(0);
}

const SYSTEM = '<i class="thumb sistema"></i>';
const thumb = (kind, i) => `<i class="thumb ${kind}"${i >= 0 ? ` style="--col:${i % 3};--row:${Math.floor(i / 3)}"` : ''}></i>`;

function buildRail() {
    const chip = (id, name, icon) => `<button class="chip" type="button" data-go="${id}">${icon}<span>${name}</span></button>`;
    rail.innerHTML = chip('', 'Todos', SYSTEM) + chip('sol', 'Sol', thumb('sol'))
        + PLANETS.map((p, i) => chip(p.id, p.name, thumb(p.id === 'saturno' ? 'ring' : '', i))).join('');
    $('whatList').innerHTML = WHATIF.map((w) => `<button type="button" data-what="${w.id}">${w.name}?</button>`).join('');
    paintRail();
    hintRail();
}

function paintRail() {
    const root = state.focus?.parent || state.focus;
    for (const chip of rail.children) {
        const { go } = chip.dataset, on = go === (root?.id || ''), body = go && world.find(go);
        const turned = on && chip.getAttribute('aria-pressed') !== 'true';
        chip.setAttribute('aria-pressed', String(on));
        chip.disabled = Boolean(body?.dead);
        if (turned) rail.scrollTo({ left: chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
    }
}

/** Esmaece a borda direita enquanto há mais itens para rolar. */
function hintRail() {
    rail.classList.toggle('more', rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 8);
}
rail.addEventListener('scroll', hintRail, { passive: true });

/* ---------- relógio ---------- */

function setBase(index) {
    state.base = index;
    showPace();
}

function showPace() {
    $('paceText').textContent = rate().label;
    for (const b of $('paces').children) b.setAttribute('aria-pressed', String(Number(b.dataset.pace) === state.pace));
}

function setPlaying(on) {
    state.playing = on;
    const button = $('play'), label = on ? 'Pausar' : 'Continuar';
    button.querySelector('path').setAttribute('d', on ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    button.setAttribute('aria-label', label);
    button.title = label + ' (espaço)';
}

function setDate(ms) {
    if (world.gravity) return;
    world.days = daysFromMs(ms);
    state.stale = true;
    tick(0);
}

function updateClock() {
    const input = $('date');
    if ($('options').hidden || document.activeElement === input) return;
    const date = new Date(msFromDays(world.days)), year = date.getFullYear();
    const two = (n) => String(n).padStart(2, '0');
    const text = year > 999 && year < 10000 ? `${year}-${two(date.getMonth() + 1)}-${two(date.getDate())}` : '';
    if (input.value !== text) input.value = text;
}

/* ---------- E se...? ---------- */

function updateStatus() {
    const altered = Boolean(world.gravity);
    $('status').hidden = !altered;
    $('date').disabled = $('today').disabled = altered;
    if (altered) {
        const text = `${world.planetsLeft()} de 8 planetas em órbita`;
        if ($('statusText').textContent !== text) $('statusText').textContent = text;
    }
}

function restore() {
    world.restore();
    state.what = null;
    updateStatus();
    visit(state.focus?.id.startsWith('novo') ? null : state.focus?.id);
    toast('Tudo de volta ao normal');
    state.stale = true;
}

world.onEvent = (type, a, b) => {
    if (type === 'escape') toast(`${capital(called(a))} escapou do sistema`);
    else if (a.def.kind === 'hole') toast(`O buraco negro engoliu ${called(b)}`);
    else if (a.def.kind === 'star') toast(`${capital(called(b))} caiu ${a === world.sun ? 'no Sol' : 'na estrela'}`);
    else toast(`${capital(called(b))} colidiu com ${called(a)}`);
    updateStatus();
    paintRail();
};

const kms = (v) => v / KMS_PER_AU_DAY;
const scenarios = {
    'sem-sol'() { world.vanish(world.sun); },
    binaria() {
        // Órbita circular em torno do Sol: v = √(G(M+m)/r), perpendicular ao raio.
        const { mass } = GUESTS.estrela, at = { x: -7.5, y: 4.5, z: 0 }, r = Math.hypot(at.x, at.y);
        const v = Math.sqrt(G * (SUN.mass + mass) / SUN_KG / r);
        world.launch(GUESTS.estrela, at, { vx: -at.y / r * v, vy: at.x / r * v, vz: 0 });
    },
    intrusa() { world.launch(GUESTS.estrela, { x: 13, y: 4, z: 1.8 }, { vx: kms(-45), vy: 0, vz: kms(-5) }); },
    buraco() { world.launch(GUESTS.buraco, { x: 14, y: -7, z: 1 }, { vx: kms(-32), vy: 0, vz: 0 }); },
    colapso() {
        const { x, y, z } = world.sun.at;
        world.vanish(world.sun, 2);
        const { vx, vy, vz } = world.sun.state;
        world.launch({ ...GUESTS.buraco, mass: SUN.mass, km: 2.95 }, { x, y, z }, { vx, vy, vz });
    }
};

export function imagine(id) {
    world.restore(); // cada cenário parte do sistema intacto
    scenarios[id]();
    state.what = id;
    updateStatus();
    visit(null);
    setPlaying(true);
    toast(WHATIF.find((w) => w.id === id).text, 6000);
}

/* ---------- gestos ---------- */

const pointers = new Map();
let travel = 0, spread = 0;

canvas.addEventListener('pointerdown', (e) => {
    togglePanel(null);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    orbit.held = true;
    travel = pointers.size === 1 ? 0 : 99;
    spread = 0;
    canvas.classList.add('busy');
});

canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    travel += Math.hypot(dx, dy);
    last.x = e.clientX;
    last.y = e.clientY;
    orbit.rotate(dx / pointers.size, dy / pointers.size);
    if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], now = Math.hypot(a.x - b.x, a.y - b.y);
        if (spread) orbit.dolly(spread / Math.max(now, 1));
        spread = now;
    }
});

function release(e) {
    if (!pointers.delete(e.pointerId)) return;
    spread = 0;
    if (e.type === 'pointerup' && travel < 8 && !pointers.size) pick(e.clientX, e.clientY);
    if (pointers.size) return;
    orbit.held = false;
    canvas.classList.remove('busy');
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, release);
// A ficha abre no pointerup: sem isto o clique sintético do mesmo toque cairia nela.
canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    orbit.dolly(Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0022));
}, { passive: false });

const screen = new THREE.Vector3();
function project(body) {
    screen.copy(body.node.position).project(orbit.lens);
    return { x: (screen.x + 1) / 2 * view.width, y: (1 - screen.y) / 2 * view.height, ahead: screen.z < 1 };
}

function pick(x, y) {
    let best = null, score = Infinity;
    for (const body of world.visible || []) {
        if (body.dead) continue;
        const p = project(body), d = Math.hypot(p.x - x, p.y - y);
        if (!p.ahead || d > Math.max(body.pixels, 26)) continue;
        // Entre os que cobrem o toque, vale o centro mais próximo; à frente em caso de disco grande.
        const s = d / Math.max(body.pixels, 26) + body.dist * 1e-4;
        if (s < score) [best, score] = [body, s];
    }
    if (best && best !== state.focus) visit(best.id);
}

/* ---------- rótulos ---------- */

const tags = new Map();

function drawLabels() {
    const { focus } = state, family = focus?.parent || focus;
    const list = !state.labels ? [] : (world.visible || []).filter((b) => !b.dead && b !== focus && (!focus || b === family || b.parent === family));
    const used = new Set(list), boxes = [];
    for (const body of list) {
        if (body.def.kind !== 'star') continue;
        const { x, y } = project(body), r = body.pixels;
        boxes.push([x - r, y - r, x + r, y + r]);
    }
    for (const [body, tag] of tags) {
        if (used.has(body)) continue;
        if (world.roots.includes(body) || body.parent) tag.classList.remove('on');
        else {
            tag.remove();
            tags.delete(body);
        }
    }
    for (const body of list) {
        let tag = tags.get(body);
        if (!tag) {
            tag = document.createElement('span');
            tag.textContent = body.name;
            labels.append(tag);
            tags.set(body, tag);
            tag.size = tag.offsetWidth;
        }
        const p = project(body), w = tag.size / 2, y = p.y + body.pixels * (body.def.kind === 'hole' ? 7 : 1) + 6;
        const box = [p.x - w, y, p.x + w, y + 18];
        let on = p.ahead && y > 60 && y < view.height - 20 && box[0] > 0 && box[2] < view.width;
        if (on && family && body !== family && body.dist > family.dist) {
            const q = project(family);
            on = Math.hypot(q.x - p.x, q.y - p.y) > family.pixels;
        }
        if (on) on = !boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
        if (on) {
            boxes.push(box);
            tag.style.transform = `translate(${box[0].toFixed(1)}px, ${y.toFixed(1)}px)`;
        }
        tag.classList.toggle('on', on);
    }
}

/* ---------- laço ---------- */

let slowText = 0, frames = 0, spent = 0, idle = 0;

export function tick(dt) {
    let days = state.playing ? rate().days * dt : 0;
    if (!world.gravity) {
        const next = world.days + days;
        if (next > 255669 || next < -365243) { // anos 2700 e 1000: além disso os elementos perdem o sentido
            days = 0;
            setPlaying(false);
        }
    }
    const crawling = state.playing && rate() === RATES[0];
    days = world.step(days);
    if (state.focus?.dead) visit(null);
    if (Math.abs(world.real - state.real) > 1e-4) {
        const step = reduced ? 1 : dt / 1.8;
        world.setReal(state.real > world.real ? Math.min(state.real, world.real + step) : Math.max(state.real, world.real - step));
        orbit.moved = true;
    }
    world.arrange(state.focus, days, dt);
    const moving = orbit.update(dt);
    // Em tempo real nada anda visivelmente: dez quadros por segundo bastam.
    idle += dt;
    const dirty = moving || state.stale || world.touched || world.flashes.length || (days !== 0 && (!crawling || idle > 0.1));
    if (!dirty) return false;
    idle = 0;
    state.stale = world.touched = false;
    view.paths = state.paths;
    world.shade(orbit.lens, state.focus, days, state.playing || world.flashes.length ? dt : 0, view);
    renderer.render(world.scene, orbit.lens);
    drawLabels();
    return true;
}

function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const raw = now - last;
    last = now;
    const drawn = tick(Math.min(0.05, raw / 1000));
    if (now - slowText > 200) {
        slowText = now;
        updateClock();
        if (world.gravity) updateStatus();
    }
    // Resolução adaptativa: cai um degrau quando a média passa de 22 ms.
    if (!drawn || raw > 400) return;
    spent += raw;
    if (++frames < 45) return;
    if (spent / frames > 22 && state.adaptive !== false && Math.min(devicePixelRatio || 1, 2) * state.ratio > 0.85) {
        state.ratio *= 0.82;
        layout();
    }
    frames = spent = 0;
}

/* ---------- controles ---------- */

/** Um painel aberto por vez: 'options', 'what' ou nenhum. */
function togglePanel(id) {
    for (const name of ['options', 'what']) {
        const open = name === id && $(name).hidden;
        $(name).hidden = !open;
        $(name + 'Btn')?.setAttribute('aria-expanded', String(open));
    }
    updateClock();
}

document.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const { go, what, pace } = button.dataset;
    if (button.id === 'optionsBtn') togglePanel('options');
    else if (button.id === 'whatBtn') togglePanel('what');
    else if (go != null) {
        togglePanel(null);
        visit(go || null);
    } else if (what) {
        togglePanel(null);
        imagine(what);
    } else if (pace) {
        state.pace = Number(pace);
        showPace();
        setPlaying(true);
    }
});

$('play').addEventListener('click', () => setPlaying(!state.playing));
$('restore').addEventListener('click', restore);
$('today').addEventListener('click', () => setDate(Date.now()));
$('date').addEventListener('change', (e) => {
    const [y, m, d] = e.target.value.split('-').map(Number);
    if (y >= 1800 && y <= 2050) setDate(new Date(y, m - 1, d, 12).getTime());
});
$('optLabels').addEventListener('change', (e) => { state.labels = e.target.checked; state.stale = true; });
$('optPaths').addEventListener('change', (e) => { state.paths = e.target.checked; state.stale = true; });
$('optReal').addEventListener('change', (e) => { state.real = Number(e.target.checked); });

addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target.matches('input') && e.key !== 'Escape')) return;
    if (e.key === ' ' && !e.target.closest('button, a, summary')) {
        e.preventDefault();
        setPlaying(!state.playing);
    } else if (e.key === 'Escape') {
        const open = ['options', 'what'].find((id) => !$(id).hidden);
        if (open) {
            togglePanel(null);
            $(open + 'Btn')?.focus();
        } else if (state.focus) visit(state.focus.parent?.id || null);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const ids = ['', 'sol', ...PLANETS.map((p) => p.id)].filter((id) => !id || !world.find(id).dead);
        const at = ids.indexOf((state.focus?.parent || state.focus)?.id || '');
        visit(ids[(at + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length] || null);
    } else if (e.key === '+' || e.key === '=') orbit.dolly(0.8);
    else if (e.key === '-') orbit.dolly(1.25);
});
addEventListener('hashchange', () => visit(location.hash.slice(1) || null));
addEventListener('resize', () => {
    layout();
    if (!orbit.flight) orbit.want = Math.max(orbit.want, orbit.fit(state.focus) * 0.8);
});
new ResizeObserver(layout).observe(dock);
// Pausado nada redesenha: ao recuperar o contexto WebGL, pede um quadro.
canvas.addEventListener('webglcontextrestored', () => { state.stale = true; });

/* ---------- abertura ---------- */

async function open() {
    $('retry').hidden = true;
    $('loading').querySelector('p').textContent = 'Acendendo as estrelas';
    const id = location.hash.slice(1);
    try {
        world.days = daysFromMs(Date.now());
        await world.load();
        buildRail();
        setPlaying(true);
        layout();
        visit(null, { instant: true });
        orbit.flatter();
        orbit.go(null, { instant: true });
        if (id && world.find(id)) visit(id, { instant: true });
        await renderer.compileAsync(world.scene, orbit.lens);
        tick(0);
        $('loading').classList.add('done');
        setTimeout(() => $('loading').remove(), 800);
        last = performance.now();
        requestAnimationFrame(frame);
    } catch (error) {
        console.error(error);
        $('loading').querySelector('p').textContent = 'Não foi possível carregar os mapas. Confira a conexão.';
        $('retry').hidden = false;
    }
}
$('retry').addEventListener('click', open);
open();
