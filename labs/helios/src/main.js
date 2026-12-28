/**
 * Helios: interface, relógio e gestos. A cena fica em world.js e a física em
 * orbits.js (efemérides) e gravity.js (N corpos).
 */
import * as THREE from 'three';
import { LAUNCH, PLANETS, RATES, SUN, WHATIF } from './data.js';
import { AU_KM, LIGHT_DAY_AU, daysFromMs, msFromDays, planetVelocity } from './orbits.js';
import { G, KMS_PER_AU_DAY, SUN_KG } from './gravity.js';
import { World } from './world.js';
import { Orbit } from './camera.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene'), card = $('card'), rail = $('rail'), dock = $('dock'), labels = $('labels');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 768px)'), short = matchMedia('(max-height: 520px) and (orientation: landscape)');
const TILT = 0.92;          // elevação da câmera no modo Gravidade
const CIRCULAR_PX = 110;    // arrasto que equivale à velocidade circular
const LIMIT = 12;

export const state = {
    mode: 'explorar', tool: null, focus: null, rate: 3, wide: 3, playing: true, hold: false,
    labels: true, paths: true, real: 0, ratio: 1, stale: true
};

/* ---------- renderizador ---------- */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setClearColor(0x000000, 1);
const light = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4 || renderer.capabilities.maxTextureSize < 8192;
export const world = new World(renderer, { limit: light ? 2048 : 4096, dust: light ? 2200 : 4400 });
export const orbit = new Orbit(world, reduced);
const view = { width: 1, height: 1, paths: true };

function layout() {
    const width = innerWidth, height = innerHeight;
    const bar = dock.getBoundingClientRect();
    document.documentElement.style.setProperty('--dock', Math.round(bar.height) + 'px');
    const inset = { left: 0, right: 0, top: 56, bottom: height - bar.top };
    if (!card.hidden) {
        const box = card.getBoundingClientRect();
        if (small.matches && !short.matches) inset.bottom = height - box.top;
        else inset.right = width - box.left;
    }
    if (view.width !== width || view.height !== height || view.ratio !== state.ratio) {
        const dpr = Math.min(devicePixelRatio || 1, 2) * state.ratio;
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        world.setView(width, height, dpr);
        Object.assign(view, { width, height, ratio: state.ratio });
    }
    orbit.resize(width, height, inset);
    hintRail();
    state.stale = true;
}

/* ---------- textos ---------- */

const number = (x, digits = 3) => x.toLocaleString('pt-BR', { maximumSignificantDigits: digits });
const NAMES = {
    sol: 'o Sol', terra: 'a Terra', asteroide: 'um asteroide', planeta: 'uma segunda Terra',
    gigante: 'um segundo Júpiter', estrela: 'uma estrela', buraco: 'um buraco negro'
};
const called = (body) => NAMES[body.kindId || body.id] || body.name;
const capital = (text) => text[0].toUpperCase() + text.slice(1);

function lightTime(au) {
    const s = au / LIGHT_DAY_AU * 86400;
    if (s < 90) return number(s) + ' s';
    return s < 5400 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${number(s / 3600)} h`;
}

function distance(au) {
    const km = au * AU_KM;
    if (km < 1e6) return number(km) + ' km';
    return km < 1e9 ? `${number(km / 1e6)} milhões km` : `${number(km / 1e9)} bilhões km`;
}

let toastTimer = 0;
function toast(text, ms = 3600) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').classList.add('on');
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}

const day = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

/* ---------- ficha ---------- */

const row = ([key, value], id = '') => `<div><dt>${key}</dt><dd${id && ` id="${id}"`}>${value}</dd></div>`;

function showCard() {
    const body = state.focus;
    card.hidden = !body;
    if (body) {
        const { def, parent } = body;
        const live = parent ? [`Até ${called(parent)}`, 'Diâmetro', 'Órbita']
            : body.id === 'sol' ? ['Distância da Terra', 'A luz chega em'] : ['Distância do Sol', 'Distância da Terra', 'Velocidade'];
        const facts = body.kindId ? [['Massa', def.mass > 1e29 ? number(def.mass / SUN_KG) + '× a do Sol' : number(def.mass / 5.97217e24) + '× a da Terra']] : def.facts;
        card.innerHTML = `
            ${parent ? `<button class="back" type="button" data-go="${parent.id}">← ${parent.name}</button>` : ''}
            <button class="card-head" type="button" aria-expanded="${card.classList.contains('open')}">
                <h2>${body.name}</h2>
                <svg class="more" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>
            </button>
            <p class="note">${body.kindId ? 'Lançado por você. A gravidade decide o resto.' : def.note}</p>
            <dl class="live">${live.map((key, i) => row([key, ''], 'live' + i)).join('')}</dl>
            ${facts ? `<dl>${facts.map((fact) => row(fact)).join('')}</dl>` : ''}
            ${body.moons.length ? `<div class="moons">${body.moons.map((m) => `<button type="button" data-go="${m.id}">${m.name}</button>`).join('')}</div>` : ''}`;
        card.scrollTop = 0;
        updateCard();
    }
    layout();
}

function updateCard() {
    const body = state.focus;
    if (!body || card.hidden) return;
    const far = (a, b) => Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y, a.at.z - b.at.z);
    const earth = world.find('terra'), { sun } = world;
    let values;
    if (body.parent) {
        values = [distance(Math.hypot(body.offset.x, body.offset.y, body.offset.z) / AU_KM), number(body.km * 2, 4) + ' km', number(body.def.period) + ' dias'];
    } else if (body === sun) {
        const d = far(sun, earth);
        values = earth.dead ? ['sem Terra', 'sem Terra'] : [distance(d), lightTime(d)];
    } else {
        const v = body.state ? { x: body.state.vx, y: body.state.vy, z: body.state.vz } : planetVelocity(body.def, world.days, {});
        const home = earth.dead ? 'sem Terra' : body === earth ? 'você está aqui' : distance(far(body, earth));
        values = [sun.dead ? 'sem Sol' : `${number(far(body, sun))} UA`, home, number(Math.hypot(v.x, v.y, v.z) * KMS_PER_AU_DAY) + ' km/s'];
    }
    values.forEach((text, i) => {
        const cell = $('live' + i);
        if (cell.textContent !== text) cell.textContent = text;
    });
}

/* ---------- navegação ---------- */

export function visit(id, options) {
    const body = id && world.find(id);
    if (id && (!body || body.dead)) return;
    if (!state.focus && body) state.wide = state.rate;
    state.focus = body || null;
    if (body) {
        if (state.mode !== 'explorar') setMode('explorar', true);
        world.detail(body);
        setRate(body.def.rate ?? 2);
    } else setRate(state.wide);
    showCard();
    orbit.go(state.focus, { phi: state.mode === 'gravidade' ? TILT : undefined, ...options });
    history.replaceState(null, '', body && !body.kindId ? '#' + body.id : location.pathname + location.search);
    paintRail();
    tick(0);
}

function setMode(mode, quiet) {
    if (state.mode === mode) return;
    state.mode = mode;
    for (const b of dock.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    state.tool = mode === 'gravidade' ? 'gigante' : null;
    canvas.classList.toggle('aim', Boolean(state.tool));
    buildRail();
    if (quiet) return;
    visit(null);
    if (mode === 'gravidade') toast('Toque para pôr em órbita ou arraste para lançar', 5000);
}

const thumb = (kind, i) => `<i class="thumb ${kind}"${i >= 0 ? ` style="--col:${i % 3};--row:${Math.floor(i / 3)}"` : ''}></i>`;
const SYSTEM = '<i class="thumb sistema"><svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="14" cy="14" r="12"/><circle cx="14" cy="14" r="6.500"/><circle cx="14" cy="14" r="1.800" fill="currentColor"/></svg></i>';

function buildRail() {
    const chip = (key, id, name, icon) => `<button class="chip${icon ? '' : ' plain'}" type="button" data-${key}="${id}">${icon}<span>${name}</span></button>`;
    rail.innerHTML = state.mode === 'explorar'
        ? chip('go', '', 'Sistema', SYSTEM) + chip('go', 'sol', 'Sol', thumb('sol'))
            + PLANETS.map((p, i) => chip('go', p.id, p.name, thumb(p.id === 'saturno' ? 'ring' : '', i))).join('')
        : LAUNCH.map((l) => chip('tool', l.id, l.name, thumb(l.id, PLANETS.findIndex((p) => p.id === l.like)))).join('')
            + WHATIF.map((w) => chip('what', w.id, w.name, '')).join('');
    rail.scrollLeft = 0;
    paintRail();
    hintRail();
}

function paintRail() {
    const root = state.focus?.parent || state.focus;
    for (const chip of rail.children) {
        const { go, tool } = chip.dataset;
        if (go != null) {
            const on = go === (root?.id || '');
            chip.setAttribute('aria-pressed', String(on));
            const body = go && world.find(go);
            chip.disabled = Boolean(body?.dead);
            chip.classList.toggle('lost', Boolean(body?.dead));
            if (on) rail.scrollTo({ left: chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
        } else if (tool) chip.setAttribute('aria-pressed', String(tool === state.tool));
    }
}

/** Esmaece a borda direita enquanto há mais itens para rolar. */
function hintRail() {
    rail.classList.toggle('more', rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 8);
}
rail.addEventListener('scroll', hintRail, { passive: true });

/* ---------- relógio ---------- */

function setRate(index) {
    state.rate = index;
    $('speed').value = index;
    $('speed').setAttribute('aria-valuetext', RATES[index].label);
    $('speedText').textContent = RATES[index].label;
}

function setPlaying(on) {
    state.playing = on;
    const button = $('play');
    button.querySelector('path').setAttribute('d', on ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    button.setAttribute('aria-label', on ? 'Pausar' : 'Continuar');
    button.title = (on ? 'Pausar' : 'Continuar') + ' (espaço)';
}

function setDate(ms) {
    if (world.gravity) return;
    world.days = daysFromMs(ms);
    state.stale = true;
    tick(0);
}

let shownDate = '';
function updateClock() {
    const date = new Date(msFromDays(world.days));
    const text = day.format(date).replace(/ de |\. de /g, ' ').replace('.', '') + (state.rate < 3 && !small.matches ? ', ' + clock.format(date) : '');
    if (text === shownDate) return;
    $('dateText').textContent = shownDate = text;
    if (document.activeElement !== $('date')) {
        const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
        $('date').value = local.getUTCFullYear() < 10000 && local.getUTCFullYear() > 999 ? local.toISOString().slice(0, 10) : '';
    }
}

/* ---------- gravidade ---------- */

function updateStatus() {
    const altered = Boolean(world.gravity);
    $('status').hidden = !altered;
    $('today').hidden = altered;
    $('date').disabled = altered;
    countPlanets();
    paintRail();
}

function countPlanets() {
    if (!world.gravity) return;
    const text = `${world.planetsLeft()} de 8 planetas em órbita`;
    if ($('statusText').textContent !== text) $('statusText').textContent = text;
}

function restore() {
    world.restore();
    if (state.focus?.kindId || !state.focus) visit(null);
    state.wide = 3;
    if (!state.focus) setRate(3);
    updateStatus();
    toast('Sistema Solar de volta ao normal');
    state.stale = true;
}

world.onEvent = (type, a, b) => {
    if (type === 'escape') toast(`${capital(called(a))} escapou do sistema`);
    else if (a.def.kind === 'hole') toast(`O buraco negro engoliu ${called(b)}`);
    else if (a.def.kind === 'star') toast(`${capital(called(b))} caiu ${a === world.sun ? 'no Sol' : 'na estrela'}`);
    else toast(`${capital(called(b))} colidiu com ${called(a)}`);
    updateStatus();
};

function add(id, at, v, extra) {
    if (world.launched.length >= LIMIT) return toast(`Limite de ${LIMIT} corpos. Restaure para recomeçar.`);
    const first = !world.gravity;
    const def = { ...LAUNCH.find((l) => l.id === id), ...extra };
    const body = world.launch(def, at, v);
    body.kindId = id;
    if (first) {
        state.wide = 5;
        setRate(5);
    }
    setPlaying(true);
    updateStatus();
    return body;
}

/** Velocidade circular em torno do corpo que mais puxa o ponto: v = √(G(M+m)/r). */
function circular(field, at, mass) {
    const host = field.anchor(at.x, at.y, at.z);
    if (!host) return { speed: 0, v: { vx: 0, vy: 0, vz: 0 }, host: { vx: 0, vy: 0, vz: 0 } };
    const x = at.x - host.x, y = at.y - host.y, r = Math.max(1e-3, Math.hypot(x, y));
    const speed = Math.sqrt(G * (host.m + mass) / r);
    return { host, speed, v: { vx: host.vx - y / r * speed, vy: host.vy + x / r * speed, vz: host.vz } };
}

const scenarios = {
    'sem-sol'() {
        if (world.sun.dead) return toast('O Sol já se foi');
        world.vanish(world.sun);
        toast('Sem o Sol, cada planeta segue reto na direção em que ia', 6000);
    },
    binaria() {
        const at = { x: -7.5, y: 4.5, z: 0 }, mass = 0.6;
        const { v } = circular(world.snapshot(), at, mass);
        if (add('estrela', at, v)) toast('Uma segunda estrela, com 60% da massa do Sol, entre Júpiter e Saturno', 6000);
    },
    intrusa() {
        if (add('estrela', { x: 30, y: 7, z: 4 }, { vx: -45 / KMS_PER_AU_DAY, vy: 0, vz: -5 / KMS_PER_AU_DAY })) toast('Uma estrela cruza o sistema a 45 km/s', 6000);
    },
    colapso() {
        if (world.sun.dead) return toast('O Sol já se foi');
        const { x, y, z, vx, vy, vz } = world.snapshot().bodies.find((s) => s.body === world.sun);
        world.vanish(world.sun, 2);
        if (add('buraco', { x, y, z }, { vx, vy, vz }, { mass: SUN.mass, km: 2.95 })) toast('Mesma massa, mesmas órbitas. Só a luz acabou.', 6000);
    }
};

const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3();
function onPlane(x, y) {
    ray.setFromCamera({ x: x / view.width * 2 - 1, y: 1 - y / view.height * 2 }, orbit.lens);
    return ray.ray.intersectPlane(plane, point) && point.clone();
}

let aim = null;
function startAim(e) {
    const ground = onPlane(e.clientX, e.clientY);
    if (!ground) return;
    const at = world.fromScene(ground);
    if (Math.hypot(at.x, at.y) > 90) return;
    const def = LAUNCH.find((l) => l.id === state.tool);
    aim = { id: e.pointerId, x: e.clientX, y: e.clientY, ground, at, def, mass: def.mass / SUN_KG, field: world.snapshot() };
    state.hold = true;
    moveAim(e);
}

function moveAim(e) {
    const { field, at, mass, ground, def } = aim;
    const pull = Math.hypot(e.clientX - aim.x, e.clientY - aim.y);
    const { host, speed, v } = circular(field, at, mass);
    aim.v = v;
    if (pull > 12) {
        const end = onPlane(e.clientX, e.clientY);
        if (end) {
            const dx = end.x - ground.x, dy = ground.z - end.z, length = Math.hypot(dx, dy) || 1;
            const push = speed * Math.min(2.2, pull / CIRCULAR_PX);
            aim.v = { vx: host.vx + dx / length * push, vy: host.vy + dy / length * push, vz: host.vz };
        }
    }
    const { guide } = world;
    const result = field.predict({ ...at, ...aim.v, m: mass, reach: world.reach({ def, km: def.km, at }) }, 240, guide.data);
    guide.count = result.points;
    guide.refresh();
    guide.mesh.visible = true;
    guide.uniforms.uColor.value.setRGB(...{ fall: [1, 0.42, 0.32], escape: [0.55, 0.75, 1], orbit: [1, 0.86, 0.6] }[result.end]);
    const kms = number(Math.hypot(aim.v.vx - host.vx, aim.v.vy - host.vy) * KMS_PER_AU_DAY, 3);
    const into = result.into?.body;
    aim.text = `${kms} km/s, ${result.end === 'orbit' ? 'em órbita' : result.end === 'escape' ? 'escapa' : into === world.sun ? 'cai no Sol' : 'colide'}`;
    aim.px = [e.clientX, e.clientY];
    state.stale = true;
}

function endAim(launch) {
    if (launch) add(aim.def.id, aim.at, aim.v);
    aim = null;
    state.hold = false;
    state.stale = true;
    world.guide.mesh.visible = false;
}

/* ---------- gestos ---------- */

const pointers = new Map();
let travel = 0, spread = 0;

canvas.addEventListener('pointerdown', (e) => {
    toggleOptions(false);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    orbit.held = true;
    if (pointers.size === 1) travel = 0;
    else {
        travel = 99;
        spread = 0;
        if (aim) endAim(false);
    }
    if (pointers.size === 1 && state.tool && e.button === 0 && !e.shiftKey) startAim(e);
    else canvas.classList.add('busy');
});

canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    travel += Math.hypot(dx, dy);
    last.x = e.clientX;
    last.y = e.clientY;
    if (aim) return aim.id === e.pointerId && moveAim(e);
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
    if (aim?.id === e.pointerId) endAim(e.type === 'pointerup');
    else if (e.type === 'pointerup' && travel < 8 && !pointers.size && !state.tool) pick(e.clientX, e.clientY);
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
const aimTag = Object.assign(document.createElement('span'), { className: 'aim' });
labels.append(aimTag);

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
        const p = project(body), w = tag.size / 2, y = p.y + body.pixels + 6;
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
    aimTag.classList.toggle('on', Boolean(aim));
    if (aim) {
        aimTag.textContent = aim.text;
        const x = Math.min(view.width - aimTag.offsetWidth - 8, Math.max(8, aim.px[0] - aimTag.offsetWidth / 2));
        aimTag.style.transform = `translate(${x}px, ${Math.max(64, aim.px[1] - 58)}px)`;
    }
}

/* ---------- laço ---------- */

let last = 0, slowText = 0, frames = 0, spent = 0, idle = 0;

export function tick(dt) {
    let days = state.playing && !state.hold ? RATES[state.rate].days * dt : 0;
    if (!world.gravity) {
        const next = world.days + days;
        if (next > 255669 || next < -365243) { // anos 2700 e 1000: além disso os elementos perdem o sentido
            days = 0;
            setPlaying(false);
        }
    }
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
    const creeping = days !== 0 && state.rate === 0 && !moving;
    const dirty = moving || state.stale || world.touched || world.flashes.length || (days !== 0 && (!creeping || idle > 0.1));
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
        updateCard();
        countPlanets();
    }
    // Resolução adaptativa: cai um degrau quando a média passa de 22 ms.
    if (!drawn || raw > 400) return;
    spent += raw;
    if (++frames < 45) return;
    if (spent / frames > 22 && state.adaptive !== false && state.ratio > 0.5) {
        state.ratio *= 0.82;
        layout();
    }
    frames = spent = 0;
}

/* ---------- controles ---------- */

function toggleOptions(open) {
    $('options').hidden = !open;
    document.getElementById('optionsBtn')?.setAttribute('aria-expanded', String(open));
}

document.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const { go, tool, what, mode } = button.dataset;
    if (button.id === 'optionsBtn') return toggleOptions($('options').hidden);
    if (mode) setMode(mode);
    else if (go != null) visit(go || null);
    else if (tool) {
        state.tool = state.tool === tool ? null : tool;
        canvas.classList.toggle('aim', Boolean(state.tool));
        paintRail();
    } else if (what) {
        const first = !world.gravity;
        scenarios[what]();
        if (first && world.gravity) {
            state.wide = 5;
            setRate(5);
            setPlaying(true);
        }
        updateStatus();
        state.stale = true;
    } else if (button.classList.contains('card-head') && small.matches) {
        button.setAttribute('aria-expanded', String(card.classList.toggle('open')));
        layout();
        orbit.want = orbit.fit(state.focus);
    }
});

$('play').addEventListener('click', () => setPlaying(!state.playing));
$('restore').addEventListener('click', restore);
$('speed').addEventListener('input', (e) => setRate(Number(e.target.value)));
$('today').addEventListener('click', () => setDate(Date.now()));
$('date').addEventListener('click', (e) => {
    try {
        e.target.showPicker();
    } catch { /* o próprio campo abre o calendário */ }
});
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
        if (!$('options').hidden) toggleOptions(false);
        else if (aim) endAim(false);
        else if (state.focus) visit(state.focus.parent?.id || null);
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && state.mode === 'explorar') {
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
    $('loading').querySelector('p').textContent = 'Posicionando os planetas de hoje';
    const id = location.hash.slice(1);
    try {
        world.days = daysFromMs(Date.now());
        await world.load();
        buildRail();
        setRate(3);
        setPlaying(true);
        layout();
        visit(null, { instant: true });
        tick(0);
        orbit.flatter();
        orbit.go(null, { instant: true });
        if (id && world.find(id)) visit(id, { instant: true });
        updateClock();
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
