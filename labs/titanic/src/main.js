/**
 * main — costura os três mundos (viagem, cômodos, destroço) com o relógio de 1912, a narração e a interface.
 *
 * Tempo: T = segundos desde o meio-dia de 10 de abril de 1912, hora de bordo. A cada quadro, T += ritmo · dt.
 * Ritmo: fixo (1×, 10×, 60×, 600×), do roteiro (história) ou variável (Filme, ver filmRate em history.js).
 */
import * as THREE from 'three';
import { createPipeline } from '/labs/shared/gfx/post.js';
import { graphicsCapabilities } from '/labs/shared/gfx/capabilities.js';
import { manager, setAnisotropy } from './assets.js';
import { at, clock, navigate, filmRate, distNm, EVENTS, CHAPTERS, ROCKETS, BOATS, WRECK, T_HIT, T_BREAK, T_LIGHTS, T_SINK, T_END } from './history.js';
import { createVoyage } from './voyage.js';
import { createInterior, ROOMS } from './interior.js';
import { createWreck, SIGHTS } from './wreck.js';
import { createMap, coords } from './map.js';
import { createAudio } from './audio.js';
import { createControls } from './controls.js';
import { createFilm } from './film.js';
import { createDeck, DECK_T } from './deck.js';
import { STORY, TOURS, shotsFor } from './story.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = { get(k, d) { try { return localStorage.getItem('titanic.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('titanic.' + k, v); } catch { /* navegação privada */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const ICON = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12.3-7.4a1 1 0 0 0 0-1.72L8.5 3.74A1 1 0 0 0 7 4.6z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.2" height="16" rx="1.2"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"/></svg>',
    on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
    off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/></svg>'
};

const caps = graphicsCapabilities();
const quality = store.get('quality', 'auto');
const tier = quality !== 'auto' ? quality : caps.software ? 'low' : coarse || (navigator.deviceMemory ?? 8) < 6 ? 'medium' : 'high';
const RATIO = { low: 1.25, medium: 1.75, high: 2 }[tier];
const IDLE = { x: 0, y: 0, z: 0, dx: 0, dy: 0, zoom: 0 };

let renderer, post, voyage, inside, wreck, map, film, controls, deck;
const audio = createAudio();
const state = { mode: 'story', world: 'voyage', room: '', scene: 0, T: 0, rate: 0, playing: false, film: true, busy: false, elapsed: 0, walked: false, sight: 0, intro: false };
let now = 0;
let scaleK = 1;
let loading = 0;
let lastEvent = null;

function fail(message) {
    if (message) $('errorText').textContent = message;
    $('loadingOverlay').hidden = true;
    $('errorOverlay').hidden = false;
}
$('retryButton').onclick = () => location.reload();
$('retryLowButton').onclick = () => { store.set('quality', 'low'); location.reload(); };

// ---------------------------------------------------------------- tela
const canvas = $('scene');
function resize() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    const ratio = Math.min(Math.max(devicePixelRatio || 1, tier === 'high' ? 1.5 : 1), RATIO) * scaleK;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    post.setSize();
    voyage.sea.setSize(w * ratio, h * ratio, tier === 'high' ? .6 : .5);
    for (const c of [voyage.camera, inside.camera, wreck?.camera]) if (c) { c.aspect = w / h; c.updateProjectionMatrix(); }
}
/** Com o cartão aberto, o centro óptico sobe (retrato) ou vai para a direita (paisagem) para a cena não ficar atrás do texto. */
function frameLens(cam) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const card = $('card');
    const lift = h > w && !card.hidden ? Math.min(.17, card.offsetHeight / h * .42) : 0;
    const side = h <= w && !card.hidden ? Math.min(.09, card.offsetWidth / w * .2) : 0;
    if (lift || side) cam.setViewOffset(w, h, -w * side, h * lift, w, h); else if (cam.view) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
}
/** Resolução adaptativa: só desce, em degraus, quando a média de 50 quadros passa de 25 ms. */
const pace = { n: 0, sum: 0 };
function adapt(ms) {
    if (caps.software || quality !== 'auto' || document.hidden || ms > 400) return;
    pace.sum += ms;
    if (++pace.n < 50) return;
    const avg = pace.sum / pace.n;
    pace.n = pace.sum = 0;
    if (avg > 25 && scaleK > .62) { scaleK *= .87; resize(); }
}
/** Espera a fila de texturas zerar. */
async function settleTextures() {
    const t0 = performance.now();
    while (loading > 0 && performance.now() - t0 < 12000) await wait(50);
}

// ---------------------------------------------------------------- narração
const speech = { on: store.get('voice', '1') === '1', voice: null, talking: false, now: null };
function pickVoice() {
    const pt = (window.speechSynthesis?.getVoices?.() ?? []).filter((v) => /^pt/i.test(v.lang));
    speech.voice = pt.find((v) => /BR/i.test(v.lang) && /natural|neural|google|luciana|francisca|premium|enhanced/i.test(v.name)) ?? pt.find((v) => /BR/i.test(v.lang)) ?? pt[0] ?? null;
    $('voiceButton').hidden = !speech.voice || state.mode !== 'story';
}
if (window.speechSynthesis) speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
pickVoice();
function hush() { speech.now = null; speech.talking = false; window.speechSynthesis?.cancel?.(); }
function say(text) {
    hush();
    if (muted || !speech.on || !speech.voice) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = speech.voice;
    u.lang = speech.voice.lang;
    u.volume = $('volumeSlider').value / 100;
    u.rate = .96;
    u.pitch = .92;
    u.onend = u.onerror = () => { if (speech.now === u) speech.talking = false; };
    speech.now = u;
    speech.talking = true;
    speechSynthesis.speak(u);
}
const narrate = (s) => say(`${s.title.replace(/"/g, '')}. ${s.text}`);

// ---------------------------------------------------------------- interface
let toastTimer = 0;
function toast(text, ms = 3400) {
    const el = $('toast');
    clearTimeout(toastTimer);
    el.textContent = text;
    el.hidden = !text;
    if (text) toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
const veil = $('veil');
async function fade(fn) {
    if (state.busy) return;
    state.busy = true;
    veil.classList.add('on');
    await wait(calm ? 30 : 560);
    try { await fn(); } catch (e) { console.error(e); toast('Este trecho não carregou. Verifique a conexão e tente de novo.', 6000); }
    await wait(60);
    veil.classList.remove('on');
    state.busy = false;
}
function fillCard({ act, when, title, text, tip, next, prev = true, progress = true }) {
    const card = $('card');
    $('cardAct').textContent = act;
    $('cardWhen').textContent = when;
    $('cardTitle').textContent = title;
    $('cardText').textContent = text;
    $('cardTip').textContent = tip ?? '';
    $('cardTip').hidden = !tip;
    $('nextLabel').textContent = next;
    $('prevButton').disabled = !prev;
    card.lastElementChild.hidden = !progress;
    card.hidden = false;
    card.classList.remove('swap');
    void card.offsetWidth;
    card.classList.add('swap');
}
function playIcon() {
    const b = $('playButton');
    b.innerHTML = state.playing ? ICON.pause : ICON.play;
    b.setAttribute('aria-label', state.playing ? 'Pausar' : 'Reproduzir');
}
function chrome() {
    const { mode, world } = state;
    const walk = world !== 'voyage';
    Object.assign(document.body.dataset, { mode, world, play: walk ? 'walk' : 'watch' });
    $('clockTime').parentElement.hidden = walk;
    $('place').hidden = !walk;
    $('controls').hidden = mode !== 'time' && mode !== 'wreck';
    $('timeBox').hidden = mode !== 'time';
    $('sightBox').hidden = mode !== 'wreck';
    $('stick').hidden = !walk;
    $('depthPad').hidden = world !== 'wreck';
    $('enterButton').hidden = true;
    $('note').hidden = true;
    $('playButton').hidden = mode === 'rooms' || mode === 'wreck';
    $('voiceButton').hidden = !speech.voice || mode !== 'story';
    for (const b of document.querySelectorAll('[data-go]')) b.setAttribute('aria-current', String(b.dataset.go === mode));
    playIcon();
}
function link(hash) { if (location.hash !== hash) history.replaceState(null, '', hash); }

// ---------------------------------------------------------------- mundos
function jump(T) {
    state.T = T;
    voyage.update(T - .2, .1, .1);
    voyage.update(T - .1, .1, .1);
    voyage.update(T, .1, .1);
    voyage.sky.flush?.();
}
async function openRoom(id, spawn) {
    const slow = setTimeout(() => toast(`Abrindo ${ROOMS[id].name}…`, 20000), 700);
    try {
        if (id === 'deck') { deck ??= createDeck(voyage, inside); jump(DECK_T); }
        const r = await inside.enter(id, spawn);
        if (r.probe) {
            renderer.compile(r.scene, inside.camera);
            await settleTextures();
            inside.prepare();
        }
        deck?.show(id === 'deck');
        inside.forget(id);
        state.world = 'room';
        state.room = id;
        goal = null;
        nearPortal = null;
        $('placeName').textContent = ROOMS[id].name;
        $('placeDeck').textContent = ROOMS[id].deck;
        for (const m of r.marks) m.group.visible = true;
        chrome();
    } finally { clearTimeout(slow); toast(''); }
}
async function openWreck(i, settle) {
    if (!wreck) {
        const slow = setTimeout(() => toast('Descendo 3.800 metros…', 30000), 500);
        try {
            wreck = await createWreck(renderer, { tier });
            resize();
            renderer.compile(wreck.scene, wreck.camera);
            await settleTextures();
        } finally { clearTimeout(slow); toast(''); }
    }
    deck?.show(false);
    state.world = 'wreck';
    state.sight = i;
    wreck.go(i);
    if (settle) { wreck.update(.016, IDLE, now); wreck.settle(); wreck.update(.016, IDLE, now); }
    chrome();
}
function leaveRoom() { state.world = 'voyage'; deck?.show(false); }

// ---------------------------------------------------------------- modos
async function story(i) {
    const s = STORY[clamp(i, 0, STORY.length - 1)];
    hush();
    await fade(async () => {
        const deep = state.world === 'wreck';
        Object.assign(state, { mode: 'story', scene: STORY.indexOf(s), elapsed: 0, walked: false, playing: true, rate: s.rate ?? 0 });
        film.reset();
        if (s.kind === 'voyage') {
            leaveRoom();
            jump(s.T);
            film.play(s.shots);
        } else if (s.kind === 'room') {
            await openRoom(s.room);
            if (TOURS[s.room]) film.play(TOURS[s.room]); else state.walked = true;
        } else await openWreck(s.sight, !deep);
        chrome();
        fillCard({ act: s.act, when: s.when, title: s.title, text: s.text, tip: s.tip, next: s.end ? 'Andar pelo navio' : 'Continuar', prev: state.scene > 0 });
        window.speechSynthesis?.resume?.();
        narrate(s);
        link(`#historia=${s.id}`);
        const after = STORY[state.scene + 1];
        if (after?.kind === 'room') inside.load(after.room).catch(() => {});
    });
}
async function rooms(id, spawn) {
    hush();
    await fade(async () => {
        await openRoom(id, spawn);
        Object.assign(state, { mode: 'rooms', walked: true, playing: false });
        film.reset();
        $('card').hidden = true;
        chrome();
        link(`#comodo=${id}`);
    });
    if (!store.get('walked', '')) {
        toast(coarse ? 'Toque no chão para andar. Arraste para olhar.' : 'W A S D ou clique no chão para andar. Arraste para olhar.', 6500);
        store.set('walked', '1');
    }
}
async function timeline(T, rate = 'film') {
    hush();
    await fade(async () => {
        leaveRoom();
        state.mode = 'time';
        jump(T);
        film.reset();
        setRate(rate);
        lastEvent = null;
        chrome();
        showEvent();
        link('#naufragio');
    });
}
async function today(i = 0) {
    hush();
    await fade(async () => {
        await openWreck(i, true);
        state.mode = 'wreck';
        chrome();
        sightCard(i);
        link('#hoje');
    });
}
function sightCard(i) {
    const s = SIGHTS[i];
    state.sight = i;
    fillCard({ act: 'Hoje', when: `${i + 1} de ${SIGHTS.length}`, title: s.t, text: s.b, next: 'Próximo ponto', prev: i > 0, progress: false });
    for (const b of $('sightBox').querySelectorAll('[data-sight]')) {
        const on = +b.dataset.sight === i;
        b.setAttribute('aria-pressed', String(on));
        if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
    }
}
function setRate(r) {
    state.film = r === 'film';
    state.rate = state.film ? 0 : +r;
    state.playing = state.film || state.rate > 0;
    for (const b of document.querySelectorAll('[data-rate]')) b.setAttribute('aria-pressed', String(b.dataset.rate === String(r)));
    playIcon();
}

// linha do tempo: a noite do naufrágio ocupa a maior parte da barra
const KNOTS = [[0, at(10, 12)], [230, at(14, 22, 30)], [320, T_HIT - 60], [400, T_HIT + 90], [560, at(15, 0, 45)], [760, at(15, 2, 5)], [830, T_LIGHTS - 20], [930, T_SINK + 20], [1000, T_END]];
function warp(x, a, b) {
    let i = 1;
    while (i < KNOTS.length - 1 && x > KNOTS[i][a]) i++;
    const s = KNOTS[i - 1];
    const e = KNOTS[i];
    return s[b] + (e[b] - s[b]) * clamp((x - s[a]) / (e[a] - s[a]), 0, 1);
}
const eventAt = (T) => { let k = 0; while (k < EVENTS.length - 1 && EVENTS[k + 1][0] <= T) k++; return k; };
function showEvent() {
    const k = eventAt(state.T);
    if (k === lastEvent) return;
    lastEvent = k;
    const [T, title, text] = EVENTS[k];
    const c = clock(T);
    fillCard({ act: `${c.day} de abril`, when: c.time.slice(0, 5), title, text, next: 'Próximo momento', prev: k > 0, progress: false });
}

// ---------------------------------------------------------------- sons que dependem da hora
function cues(a, b) {
    if (b <= a || b - a > 900) return;
    const hit = (t) => t > a && t <= b;
    if (hit(3)) audio.fx.horn();
    if (hit(T_HIT - 36.5)) audio.fx.bell();
    if (hit(T_HIT)) audio.fx.crash();
    if (hit(T_HIT + 2.5)) audio.fx.groan();
    if (hit(at(15, 0, 15))) audio.fx.morse('CQD CQD MGY');
    if (ROCKETS.some(hit)) audio.fx.rocket();
    if (BOATS.some((x) => hit(x.t)) || hit(T_SINK - 6)) audio.fx.splash();
    if ([at(15, 1, 20), at(15, 1, 40), at(15, 2, 3), at(15, 2, 14, 10), at(15, 2, 16), T_LIGHTS + 4, T_BREAK + 40, T_BREAK + 75].some(hit)) audio.fx.groan();
    if (hit(at(15, 2, 15, 26))) audio.fx.crash();
    if (hit(T_BREAK)) audio.fx.break_();
}
const BALLROOM = new Set(['staircase', 'reception', 'dining', 'lounge', 'restaurant', 'cafe']);
let soundClock = 0;
function ambience(dt) {
    soundClock -= dt;
    if (soundClock > 0 || !audio.ready) return;
    soundClock = .3;
    if (state.world === 'wreck') { audio.set({ deep: .5 }); audio.music(null); return; }
    if (state.world === 'room' && state.room !== 'deck') {
        audio.set(state.room === 'boiler' ? { fire: .5, engine: .5, room: .2 } : { room: .13, engine: state.room === 'third' ? .2 : .06 });
        audio.music(BALLROOM.has(state.room) ? 'waltz' : null, .5);
        return;
    }
    const T = state.T;
    const way = clamp(navigate(T).kn / 22, 0, 1);
    const flat = T > at(14, 21) && T < at(15, 4);
    audio.set({
        sea: flat ? .05 + way * .12 : .2, wash: way * .16, wind: .03 + way * .06, engine: T < T_HIT + 20 ? way * .3 : 0,
        steam: T > T_HIT + 300 && T < at(15, 0, 45) ? .22 : 0, grind: T > T_HIT - 1 && T < T_HIT + 9 ? .8 : 0, deep: T > T_BREAK && T < T_SINK + 20 ? .3 : 0
    });
    audio.music(T > at(15, 0, 45) && T < T_LIGHTS ? 'hymn' : null, T > at(15, 1, 50) ? .55 : .34);
}

// ---------------------------------------------------------------- andar
let goal = null;
let nearPortal = null;
let steps = 0;
const inverse = new THREE.Matrix4();
const guided = { ...IDLE };
function takeOver() {
    if (state.walked) return;
    state.walked = true;
    film.reset();
    for (const m of inside.room.marks) m.group.visible = true;
}
function tapped(x, y) {
    if (state.world !== 'room' || state.busy) return;
    if (!state.walked) { takeOver(); return; }
    const r = canvas.getBoundingClientRect();
    const out = state.room === 'deck';
    const hit = inside.pick((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, out ? voyage.camera : inside.camera, out ? inverse.copy(voyage.ship.group.matrixWorld).invert() : null);
    if (hit) goal = { at: hit.point, portal: hit.portal, best: 1e9, stuck: 0 };
}
function travel(portal) {
    if (state.busy || !portal) return;
    goal = null;
    audio.fx.door();
    hush();
    fade(async () => {
        await openRoom(portal.to, portal.spawn ?? undefined);
        state.walked = true;
        if (state.mode === 'rooms') link(`#comodo=${portal.to}`);
    });
}
function walk(dt, input) {
    if (state.busy) { inside.update(dt, IDLE, now); return; }
    let use = input;
    if (Math.abs(input.x) + Math.abs(input.z) > .05) goal = null;
    if (goal) {
        const wx = goal.at.x - inside.pos.x;
        const wz = goal.at.z - inside.pos.z;
        const d = Math.hypot(wx, wz) || .001;
        const s = Math.sin(inside.yaw);
        const c = Math.cos(inside.yaw);
        const k = Math.min(1, d / .5) / d;
        Object.assign(guided, input, { z: (s * wx + c * wz) * k, x: (s * wz - c * wx) * k, run: d > 7 });
        if (Math.abs(input.dx) < .001 && d > .8) guided.dx = -clamp(Math.atan2(wx * c - wz * s, wx * s + wz * c), -1, 1) * Math.min(1, dt * 1.7);
        use = guided;
        if (d < goal.best - .04) { goal.best = d; goal.stuck = 0; } else goal.stuck += dt;
        if (goal.portal && d < 1.1) { travel(goal.portal); return; }
        if (d < .22 || goal.stuck > .8) goal = null;
    }
    const info = inside.update(dt, use, now);
    steps += info.moving * dt;
    if (steps > .82) { steps = 0; audio.fx.step(); }
    if (info.portal?.label !== nearPortal?.label) {
        $('enterButton').hidden = !info.portal;
        if (info.portal) $('enterLabel').textContent = info.portal.label;
    }
    nearPortal = info.portal;
    const n = state.mode === 'rooms' && !nearPortal ? info.note : null;
    $('note').hidden = !n;
    if (n && $('noteTitle').textContent !== n.t) { $('noteTitle').textContent = n.t; $('noteText').textContent = n.b; }
}

// ---------------------------------------------------------------- imagem
const LOOK = {
    voyage: { fogDensity: .00002, haze: .000035, fogFalloff: .004, ao: .5, aoRadius: .8, rays: .3, bloom: .085, vignette: .34, contrast: 1.05, saturation: .98, grain: .034, dofRange: 0 },
    room: { fogDensity: 0, haze: 0, fogFalloff: .004, ao: 0, aoRadius: .5, rays: 0, bloom: .075, vignette: .3, contrast: 1.04, saturation: 1, grain: .03, dofRange: 0 },
    wreck: { fogDensity: 0, haze: 0, fogFalloff: .004, ao: .8, aoRadius: 1.6, rays: 0, bloom: .11, vignette: .45, contrast: 1.04, saturation: .96, grain: .05, dofRange: 0 }
};
/** Autofoco: mede a distância no centro do quadro e acompanha com atraso, como um foquista. */
const lens = { focus: 6, to: 6, clock: 0, ray: new THREE.Raycaster(), centre: new THREE.Vector2() };
function refocus(dt, cam, col) {
    lens.clock -= dt;
    if (lens.clock < 0) {
        lens.clock = .25;
        lens.ray.setFromCamera(lens.centre, cam);
        lens.ray.far = 40;
        lens.to = clamp(lens.ray.intersectObjects(col, false)[0]?.distance ?? 9, 1.4, 14);
    }
    lens.focus += (lens.to - lens.focus) * (1 - Math.exp(-dt * 3.2));
    Object.assign(post.params, { dofFocus: lens.focus, dofRange: Math.max(5, lens.focus * 2.6), dofMax: .5 });
}
function drawVoyage(dt) {
    const cam = voyage.camera;
    frameLens(cam);
    voyage.ship.shared.uPixel.value = 2 * Math.tan(cam.fov * Math.PI / 360) / renderer.domElement.height;
    voyage.sea.renderReflection(cam, [voyage.sky.dome, voyage.stars.pts]);
    Object.assign(post.params, LOOK.voyage, { exposure: voyage.state.exposure });
    post.render(voyage.scene, cam, dt);
}
function drawRoom(dt, cine) {
    const cam = inside.camera;
    if (!cine) cam.fov = film.lens(66, cam.aspect * 1.25);
    frameLens(cam);
    Object.assign(post.params, LOOK.room, { exposure: inside.room.meta.expo });
    refocus(dt, cam, inside.room.col);
    post.render(inside.room.scene, cam, dt);
}

// ---------------------------------------------------------------- laço
let last = 0;
let mapClock = 0;
let hudClock = 0;
let dragging = false;
function advance(dt) {
    if (!state.playing || state.busy) return;
    const before = state.T;
    const until = state.mode === 'story' ? STORY[state.scene].until ?? T_END : T_END;
    state.T = Math.min(until, before + dt * (state.mode === 'time' && state.film ? filmRate(before) : state.rate));
    if (state.T >= T_END && state.mode === 'time') setRate(0);
    cues(before, state.T);
}
/** Tremor extra: a batida sacode a câmera por dez segundos; a ruptura, com decaimento. */
function quake(T) {
    if (calm) return 0;
    const a = T - T_HIT;
    const b = T - T_BREAK;
    return 1 + (a > 0 && a < 11 ? 5 * Math.sin(Math.PI * a / 11) : 0) + (b > 0 && b < 16 ? 7 * Math.exp(-b / 5) : 0);
}
function frameVoyage(dt, input) {
    advance(dt);
    voyage.update(state.T, dt, dt);
    if (state.mode === 'time') film.play(shotsFor(state.T));
    const held = !state.playing && state.mode === 'story';
    film.update(voyage.camera, held ? 0 : dt, input, { loop: state.mode === 'time' || !!STORY[state.scene].until, floor: 1.4, shake: quake(state.T), time: now, hold: state.mode === 'time' ? 25 : 6 });
    if (!state.intro) hud(dt);
    drawVoyage(dt);
    if (state.mode === 'time') showEvent();
}
function frameDeck(dt, input) {
    state.T += dt;
    voyage.update(state.T, dt, dt);
    walk(dt, input);
    deck.follow(inside.camera, voyage.camera);
    voyage.camera.fov = film.lens(66, voyage.camera.aspect * 1.25);
    drawVoyage(dt);
}
function frameRoom(dt, input) {
    if (!state.walked && input.active) takeOver();
    if (state.room === 'deck') { frameDeck(dt, input); return; }
    const cine = !state.walked;
    if (cine) {
        inside.update(0, IDLE, now);
        for (const m of inside.room.marks) m.group.visible = false;
        film.update(inside.camera, state.playing ? dt : 0, IDLE, { loop: false, floor: -50, shake: calm ? 0 : .5, time: now });
    } else walk(dt, input);
    drawRoom(dt, cine);
}
function frameWreck(dt, input) {
    wreck.update(dt, input, now);
    frameLens(wreck.camera);
    Object.assign(post.params, LOOK.wreck, { exposure: 1.25 });
    post.render(wreck.scene, wreck.camera, dt);
    hudClock -= dt;
    if (hudClock > 0) return;
    hudClock = .3;
    $('placeName').textContent = `${Math.round(3803 - wreck.pos.y).toLocaleString('pt-BR')} m`;
    $('placeDeck').textContent = `${coords(WRECK.lat, WRECK.lon)} · 380 atmosferas`;
}
function frame(stamp) {
    requestAnimationFrame(frame);
    const ms = stamp - last;
    if (ms < 7) return;
    last = stamp;
    const dt = Math.min(.1, ms / 1000);
    now += dt;
    if ($('roomsDialog').open) { controls.read(0); return; }
    adapt(ms);
    const input = controls.read(state.world === 'voyage' ? .005 : coarse ? .0062 : .0034);
    if (state.world === 'voyage') frameVoyage(dt, input);
    else if (state.world === 'room') frameRoom(dt, input);
    else frameWreck(dt, input);
    if (state.intro) return;
    if (state.mode === 'story') progress(dt);
    ambience(dt);
    if ($('mapDialog').open) { drawBig(); return; }
    mapClock -= dt;
    if (mapClock < 0) { mapClock = .6; drawMini(); }
}
/** Avança sozinho no fim da cena, a menos que o público esteja andando, girando a câmera ou ouvindo a narração. */
function progress(dt) {
    const s = STORY[state.scene];
    if (state.playing && !state.busy) state.elapsed += dt;
    const need = film.length || (s.kind === 'room' ? 26 : 22);
    const done = clamp(state.elapsed / need, 0, 1);
    $('cardProgress').style.transform = `scaleX(${done})`;
    const free = s.kind === 'voyage' ? film.touched : s.kind === 'room' && state.walked;
    if (done >= 1 && state.playing && !speech.talking && !free && !s.end && !state.busy) story(state.scene + 1);
}
function hud(dt) {
    hudClock -= dt;
    if (hudClock > 0) return;
    hudClock = .1;
    const c = clock(state.T);
    const n = voyage.state.nav;
    $('clockTime').textContent = c.time;
    $('clockDate').textContent = c.date;
    const kn = n.kn < .3 ? 'parado' : `${n.kn.toFixed(1).replace('.', ',')} nós`;
    $('clockInfo').textContent = state.T > T_SINK ? `${coords(WRECK.lat, WRECK.lon)} · 3.800 m` : `${coords(n.lat, n.lon)} · ${kn}`;
    if (state.mode === 'time' && !dragging) $('timeline').value = warp(state.T, 1, 0);
}

// ---------------------------------------------------------------- mapa
const view = { lat: 46, lon: -34, span: 90 };
function drawMini() {
    const deep = state.world === 'wreck';
    map.draw($('miniMap'), deep ? T_END : state.T, deep ? { lat: 44.5, lon: -51, span: 26 } : map.follow(state.T), { today: deep });
}
function drawBig() {
    const deep = state.world === 'wreck';
    map.draw($('bigMap'), deep ? T_END : state.T, view, { big: true, today: deep });
    const n = navigate(state.T);
    $('mapInfo').textContent = deep || state.T > T_SINK ? `Destroço: ${coords(WRECK.lat, WRECK.lon)}, a 3.800 m` : `${Math.round(n.nm).toLocaleString('pt-BR')} milhas percorridas · faltam ${Math.round(distNm([n.lat, n.lon], [40.5, -73.8])).toLocaleString('pt-BR')} até Nova York`;
}
function setView(kind) {
    const c = $('bigMap');
    const n = navigate(state.T);
    Object.assign(view, kind === 'whole' ? map.whole(c.clientWidth, c.clientHeight) : kind === 'wreck' ? { lat: 43.6, lon: -51.5, span: 17 } : { lat: n.lat, lon: n.lon, span: 9 });
}
function wireMap() {
    const c = $('bigMap');
    const pts = new Map();
    let gap = 0;
    const zoom = (k) => { view.span = clamp(view.span * k, 1.6, 130); };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; });
    c.addEventListener('pointermove', (e) => {
        const p = pts.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pts.size === 2) {
            const [a, b] = [...pts.values()];
            const g = Math.hypot(a.x - b.x, a.y - b.y);
            if (gap) zoom(gap / g);
            gap = g;
            return;
        }
        const k = view.span / c.clientWidth;
        view.lon = clamp(view.lon - dx * k, -90, 20);
        view.lat = clamp(view.lat + dy * k * Math.cos(view.lat * Math.PI / 180), 20, 66);
    });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, (e) => { pts.delete(e.pointerId); gap = 0; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -80, 80) * .003)); }, { passive: false });
    $('mapButton').onclick = () => { $('mapDialog').showModal(); setView(state.world === 'wreck' ? 'wreck' : 'whole'); };
    for (const b of document.querySelectorAll('[data-map]')) b.onclick = () => setView(b.dataset.map);
}

// ---------------------------------------------------------------- botões
let muted = store.get('muted', '0') === '1';
function soundIcon() {
    const b = $('soundButton');
    b.innerHTML = muted ? ICON.off : ICON.on;
    b.setAttribute('aria-pressed', String(!muted));
    b.setAttribute('aria-label', muted ? 'Ligar o som' : 'Desligar o som');
}
function next(d) {
    if (state.busy) return;
    if (state.mode === 'story') {
        if (d > 0 && STORY[state.scene].end) rooms('staircase'); else story(state.scene + d);
    } else if (state.mode === 'time') {
        const T = EVENTS[clamp(eventAt(state.T + 2) + d, 0, EVENTS.length - 1)][0];
        fade(async () => { jump(T === T_HIT && !(d > 0 && state.T >= T_HIT - 12) ? T - 12 : T); lastEvent = null; film.reset(); });
    } else if (state.mode === 'wreck') {
        const i = (state.sight + d + SIGHTS.length) % SIGHTS.length;
        wreck.go(i);
        sightCard(i);
    }
}
function togglePlay() {
    if (state.mode === 'time') { setRate(state.playing ? 0 : 'film'); return; }
    state.playing = !state.playing;
    if (state.playing) window.speechSynthesis?.resume?.(); else window.speechSynthesis?.pause?.();
    playIcon();
}
function begin() {
    state.intro = false;
    document.body.dataset.state = 'play';
    $('intro').hidden = true;
    $('hud').hidden = false;
    audio.start();
    audio.volume($('volumeSlider').value / 100);
    audio.mute(muted);
}
function go(where) {
    if (where === 'rooms') { $('roomsDialog').showModal(); return; }
    begin();
    if (where === 'story') story(state.scene);
    else if (where === 'time') timeline(T_HIT - 60);
    else today(0);
}
function onKey(code, target) {
    if (state.intro) return false;
    const onButton = !!target.closest?.('button, a, summary');
    if (code === 'Space' && !onButton) { if (state.mode === 'story' || state.mode === 'time') togglePlay(); return true; }
    if (code === 'Enter' && !onButton) { if (nearPortal && state.world === 'room') travel(nearPortal); else if (state.mode !== 'rooms') next(1); return true; }
    if (code === 'KeyM') { $('mapButton').click(); return true; }
    if (state.world === 'voyage' && (code === 'ArrowRight' || code === 'ArrowLeft')) { next(code === 'ArrowRight' ? 1 : -1); return true; }
    return false;
}
function wire() {
    $('startButton').onclick = () => { state.scene = 0; go('story'); };
    for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => go(b.dataset.start);
    for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { if (b.dataset.go !== state.mode || state.mode === 'rooms') go(b.dataset.go); };
    $('nextButton').onclick = () => next(1);
    $('prevButton').onclick = () => next(-1);
    $('playButton').onclick = togglePlay;
    $('enterButton').onclick = () => travel(nearPortal);
    $('voiceButton').setAttribute('aria-pressed', String(speech.on));
    $('voiceButton').onclick = () => {
        speech.on = !speech.on;
        store.set('voice', speech.on ? '1' : '0');
        $('voiceButton').setAttribute('aria-pressed', String(speech.on));
        if (speech.on) narrate(STORY[state.scene]); else hush();
    };
    soundIcon();
    $('soundButton').onclick = () => { muted = !muted; store.set('muted', muted ? '1' : '0'); audio.mute(muted); if (muted) hush(); soundIcon(); };
    $('volumeSlider').value = store.get('volume', '70');
    $('volumeValue').textContent = $('volumeSlider').value;
    $('volumeSlider').oninput = (e) => { store.set('volume', e.target.value); $('volumeValue').textContent = e.target.value; audio.volume(e.target.value / 100); };
    $('qualitySelect').value = quality;
    $('qualitySelect').onchange = (e) => { store.set('quality', e.target.value); location.reload(); };

    for (const b of document.querySelectorAll('[data-rate]')) b.onclick = () => setRate(b.dataset.rate);
    const bar = $('timeline');
    bar.addEventListener('pointerdown', () => { dragging = true; });
    addEventListener('pointerup', () => { dragging = false; });
    bar.addEventListener('input', () => { jump(warp(+bar.value, 0, 1)); film.reset(); showEvent(); });
    $('ticks').innerHTML = CHAPTERS.map((c) => `<i class="${/colisao|quebra/.test(c.id) ? 'hot' : ''}" style="--t:${warp(c.T, 1, 0) / 1000}"></i>`).join('');

    $('sightBox').innerHTML = `<button type="button" id="scanButton" aria-pressed="false">Ver sem a escuridão</button>${SIGHTS.map((s, i) => `<button type="button" data-sight="${i}">${s.t}</button>`).join('')}`;
    $('sightBox').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.id === 'scanButton') { wreck.scan = !wreck.scan; b.setAttribute('aria-pressed', String(wreck.scan)); audio.fx.sonar(); return; }
        wreck.go(+b.dataset.sight);
        sightCard(+b.dataset.sight);
    };
    $('roomList').innerHTML = Object.entries(ROOMS).map(([id, r]) => `<button type="button" data-room="${id}"><img src="assets/thumbs/${id}.webp" alt="" width="480" height="282" loading="lazy"><span>${r.name}<small>${r.deck}</small></span></button>`).join('');
    $('roomList').onclick = (e) => { const b = e.target.closest('[data-room]'); if (b) { $('roomsDialog').close(); begin(); rooms(b.dataset.room); } };
    wireMap();
    for (const d of document.querySelectorAll('dialog')) {
        d.querySelector('[data-close]').onclick = () => d.close();
        d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
        d.addEventListener('close', () => { controls.clear(); last = performance.now(); });
    }
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { audio.suspend(); window.speechSynthesis?.pause?.(); } else { audio.resume(); if (state.playing) window.speechSynthesis?.resume?.(); }
    });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('O navegador liberou a memória de vídeo. Recarregue para continuar, ou abra na qualidade Leve.'); });
}

/** Links diretos: #historia=<id>, #comodo=<id>, #naufragio[=segundos], #hoje[=ponto]. */
async function deepLink() {
    const [key, value] = location.hash.slice(1).split('=');
    if (!['historia', 'comodo', 'naufragio', 'hoje'].includes(key) || (key === 'comodo' && !ROOMS[value])) return false;
    begin();
    if (key === 'historia') await story(Math.max(0, STORY.findIndex((s) => s.id === value)));
    else if (key === 'comodo') await rooms(value);
    else if (key === 'naufragio') await timeline(value ? clamp(+value || 0, 0, T_END) : T_HIT - 60, value ? 1 : 'film');
    else await today(clamp(+value || 0, 0, SIGHTS.length - 1));
    return true;
}

/** Capa: fim de tarde em alto-mar. */
const INTRO_T = at(12, 18, 5);
const INTRO = [[60, [-96, 8, 186], [-74, 9, 168], [10, 17, 36], [8, 17, 26], 38]];

async function boot() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = tier !== 'low';
    renderer.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(Math.min(tier === 'high' ? 16 : 8, renderer.capabilities.getMaxAnisotropy()));
    manager.onStart = (u, a, b) => { loading = b - a; };
    manager.onProgress = (u, a, b) => { loading = b - a; $('loadProgress').style.transform = `scaleX(${clamp(a / Math.max(b, 24), .04, .96)})`; };
    manager.onLoad = () => { loading = 0; };
    film = createFilm();
    controls = createControls(canvas, { stick: $('stick'), up: $('upButton'), down: $('downButton'), onTap: tapped, onKey });
    [voyage, map] = await Promise.all([createVoyage(renderer, { tier, software: caps.software }), createMap()]);
    inside = createInterior(renderer, { tier });
    post = createPipeline(renderer, { tier, sky: voyage.sky, software: caps.software });
    resize();
    $('loadText').textContent = 'Acendendo as luzes.';
    Object.assign(state, { intro: true, playing: true, rate: 1 });
    jump(INTRO_T);
    film.play(INTRO);
    film.update(voyage.camera, 0, IDLE, {});
    await settleTextures();
    wire();
    drawVoyage(.016);
    $('loadProgress').style.transform = 'scaleX(1)';
    if (!await deepLink()) {
        $('intro').hidden = false;
        document.body.dataset.state = 'intro';
        $('startButton').focus({ preventScroll: true });
        inside.load('staircase').catch(() => {});
    }
    $('loadingOverlay').hidden = true;
    last = performance.now();
    requestAnimationFrame(frame);
}

boot().catch((e) => { console.error(e); fail(caps.webgl2 ? 'Algum arquivo do navio não carregou. Verifique a conexão e tente de novo.' : ''); });
