/**
 * main — costura os três mundos (viagem, cômodos, destroço) com o relógio de 1912, a narração e a interface.
 *
 * Tempo: T = segundos desde o meio-dia de 10 de abril de 1912, hora de bordo. A cada quadro, T += ritmo · dt.
 * Ritmo: o do roteiro (história) ou o de filmRate em history.js (linha do tempo solta), vezes a velocidade escolhida
 * (1×, 2×, 3×, 5×). "Tempo real" ignora os dois: um segundo na tela é um segundo de 1912.
 */
import * as THREE from 'three';
import { createPipeline } from '/labs/shared/gfx/post.js';
import { graphicsCapabilities } from '/labs/shared/gfx/capabilities.js';
import { manager, setAnisotropy } from './assets.js?v=8';
import { at, clock, navigate, filmRate, BOARDING, FILM_BOARDING, distNm, keys, ROCKETS, BOATS, WRECK, T_HIT, T_BREAK, T_LIGHTS, T_SINK, T_START, T_END } from './history.js?v=8';
import { createVoyage } from './voyage.js?v=8';
import { createInterior, ROOMS } from './interior.js?v=8';
import { createWreck, SIGHTS } from './wreck.js?v=8';
import { createMap, coords } from './map.js?v=8';
import { createAudio } from './audio.js?v=8';
import { createControls } from './controls.js?v=8';
import { createFilm } from './film.js?v=8';
import { createDeck, areaAt, OUTDOOR, DECK_T } from './deck.js?v=8';
import { STORY, TOURS, shotsFor } from './story.js?v=8';
import { EVENTS, FACTS, ROOM_FACTS } from './facts.js?v=8';
import { NIGHTS, ORDER, WATER, moments, condition, nightRate } from './nights.js?v=8';
import { createMenu } from './menu.js?v=8';
import { createPlan } from './plan.js?v=8';
import { createThings } from './things.js?v=8';
import { FLOORS } from './lift.js?v=8';
import { createVoice, spoken } from './voice.js?v=8';
import { MID } from './ship.js?v=8';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = { get(k, d) { try { return localStorage.getItem('titanic.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('titanic.' + k, v); } catch { /* navegação privada */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SPEAKER = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>';
const ICON = {
    play: svg('<path d="M7.5 5v14l11-7z" fill="currentColor"/>'),
    pause: svg('<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.6"/>'),
    sound: svg(`${SPEAKER}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>`),
    mute: svg(`${SPEAKER}<path d="m16 9.5 5 5m0-5-5 5"/>`),
    voice: svg('<path d="M4 5.5h16v10.5H12l-4.5 3.5V16H4z"/><path d="M8 9.3h8M8 12.3h5"/>'),
    voiceOff: svg('<path d="M4 5.5h16v10.5H12l-4.5 3.5V16H4zM3.5 21 20.5 3"/>'),
    walk: svg('<circle cx="13" cy="4.2" r="1.7" fill="currentColor"/><path d="m12.5 8-1.3 5.5 3 3 1.3 4.5M11.2 13.5 9.5 17 6.5 20.5M12.5 8 8.5 10l-1 3M12.5 8l2.5 3 3 1"/>'),
    plan: svg('<path d="M2.5 12c3-4.5 6-5.5 9.5-5.5s6.5 1 9.5 5.5c-3 4.5-6 5.5-9.5 5.5S5.5 16.5 2.5 12zM9 7v10M15 7v10M9 12h6"/>'),
    ship: svg('<path d="M3 14.5h18l-2.5 4.5h-13zM6 14.5V11h12v3.5M9 11V7.5M12 11V6.5M15 11V7.5"/>'),
    route: svg('<circle cx="5.5" cy="17.5" r="2.2"/><circle cx="18.5" cy="6.5" r="2.2"/><path d="M7.7 17.5H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-5h7.3"/>'),
    wave: svg('<path d="M3 9.5c1.5 0 1.5-1.6 3-1.6s1.5 1.6 3 1.6 1.5-1.6 3-1.6 1.5 1.6 3 1.6 1.5-1.6 3-1.6 1.5 1.6 3 1.6M3 15.5c1.5 0 1.5-1.6 3-1.6s1.5 1.6 3 1.6 1.5-1.6 3-1.6 1.5 1.6 3 1.6 1.5-1.6 3-1.6 1.5 1.6 3 1.6"/>'),
    star: svg('<path d="M12 4.5a5.5 5.5 0 0 0-3 10.1V17h6v-2.4a5.5 5.5 0 0 0-3-10.1zM10 20h4"/>'),
    tune: svg('<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>'),
    close: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
    prev: svg('<path d="M17.5 6.5v11L9 12z" fill="currentColor"/><path d="M6.5 6.5v11"/>'),
    next: svg('<path d="M6.5 6.5v11L15 12z" fill="currentColor"/><path d="M17.5 6.5v11"/>'),
    out: svg('<path d="M3 14.5h18l-2.5 4.5h-13zM6 14.5V11h12v3.5M9 11V7.5M12 11V6.5M15 11V7.5"/>'),
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    left: svg('<path d="m14.5 6-6 6 6 6"/>'),
    right: svg('<path d="m9.5 6 6 6-6 6"/>'),
    up: svg('<path d="m6 14.5 6-6 6 6"/>'),
    down: svg('<path d="m6 9.5 6 6 6-6"/>')
};

const caps = graphicsCapabilities();
const saved = store.get('quality', 'auto');
const quality = ['low', 'medium', 'high'].includes(saved) ? saved : 'auto';
const tier = quality !== 'auto' ? quality : caps.software ? 'low' : coarse || (navigator.deviceMemory ?? 8) < 6 ? 'medium' : 'high';
const RATIO = { low: 1.5, medium: 2, high: 2 }[tier];
const IDLE = { x: 0, y: 0, z: 0, dx: 0, dy: 0, zoom: 0 };

let renderer, post, voyage, inside, wreck, map, film, controls, deck;
const audio = createAudio();
const state = { mode: 'story', world: 'voyage', room: '', scene: 0, T: 0, playing: false, speed: 1, seek: null, busy: false, elapsed: 0, walked: false, sight: 0, intro: false };
let now = 0;
let scaleK = 1;
let stale = false;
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
    const ratio = Math.min(Math.max(devicePixelRatio || 1, tier === 'high' ? 1.5 : tier === 'medium' ? 1.25 : 1), RATIO) * scaleK;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    post.setSize();
    voyage.sea.setSize(w * ratio, h * ratio, tier === 'high' ? .6 : .5);
    for (const c of [voyage.camera, inside.camera, wreck?.camera]) if (c) { c.aspect = w / h; c.updateProjectionMatrix(); }
    stale = chartDirty = true;
}
/** Com o cartão aberto, o centro óptico sobe (retrato) ou vai para a direita (paisagem) para a cena não ficar atrás do texto. */
function frameLens(cam) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const card = $('card');
    const lift = h <= w ? 0 : state.intro ? .2 : card.hidden ? 0 : Math.min(.17, card.offsetHeight / h * .42);
    const side = h <= w && !card.hidden ? Math.min(.09, card.offsetWidth / w * .2) : 0;
    if (lift || side) cam.setViewOffset(w, h, -w * side, h * lift, w, h); else if (cam.view) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
}
/**
 * Resolução adaptativa: desce em degraus quando a média de 50 quadros passa de 25 ms e volta, no máximo três vezes, depois de uns oito segundos de folga.
 * O piso evita menos de um ponto desenhado por ponto da página: abaixo disso a borda serrilha.
 */
const pace = { n: 0, sum: 0, easy: 0, rises: 0 };
function adapt(ms) {
    if (caps.software || quality !== 'auto' || document.hidden || ms > 400) return;
    pace.sum += ms;
    if (++pace.n < 50) return;
    const avg = pace.sum / pace.n;
    pace.n = pace.sum = 0;
    pace.easy = avg < 18 ? pace.easy + 1 : 0;
    const floor = tier === 'low' ? .8 : .7;
    if (avg > 25 && scaleK > floor) { scaleK = Math.max(floor, scaleK * .87); resize(); }
    else if (pace.easy > 9 && scaleK < 1 && pace.rises < 3) { scaleK = Math.min(1, scaleK / .87); pace.easy = 0; pace.rises++; resize(); }
}
/** Espera a fila de texturas zerar. */
async function settleTextures() {
    const t0 = performance.now();
    while (loading > 0 && performance.now() - t0 < 12000) await wait(50);
}

// ---------------------------------------------------------------- narração
const speech = createVoice({ volume: () => $('volumeSlider').value / 100, muted: () => muted, speed: () => state.speed, onReady: () => voiceIcon() });
speech.on = store.get('voice', '1') === '1';
const hush = () => speech.hush();
const say = (...parts) => speech.say(...parts);
const narrate = (s) => say(spoken(s.title, s.text), s.quote?.text);

// ---------------------------------------------------------------- interface
/**
 * Tela limpa: alguns segundos depois do último toque ou movimento do mouse os comandos somem e fica só a cena.
 * Um toque ou o mouse traz tudo de volta. O texto da cena aparece no começo, pelo tempo de leitura, e recolhe.
 */
const compact = matchMedia('(max-width: 768px), (max-height: 520px) and (orientation: landscape)');
const reading = (text) => clamp(text.length / 13, 6, 20);
let awake = 0;
let fresh = 0;
function wake(s = 4.5) { awake = Math.max(awake, now + s); settle(); }
function settle() {
    const c = document.body.classList;
    const busy = menu?.open || dragging || $('card').classList.contains('open') || $('speed').classList.contains('open') || !!document.querySelector('.hud :focus-visible') || (!coarse && !!document.querySelector('.dock :hover, .chips :hover'));
    const calm = !state.intro && now > awake && !busy && (state.playing || onFoot());
    if (c.contains('calm') !== calm) { c.toggle('calm', calm); c.toggle('playing', calm && !onFoot()); }
    if ($('card').classList.contains('fresh') !== now < fresh) $('card').classList.toggle('fresh', now < fresh);
}
let toastTimer = 0;
function toast(text, ms = 3400) {
    const el = $('toast');
    clearTimeout(toastTimer);
    el.textContent = text;
    el.hidden = !text;
    if (text) toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
/** Cardápio ou telegrama na mão do visitante. */
function paper(title, text) {
    $('paperTitle').textContent = title;
    $('paperText').textContent = text;
    controls.unlock();
    $('paper').showModal();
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
function fillCard({ act, when, title, text, quote, fact, prev = true }) {
    const card = $('card');
    $('cardAct').textContent = act;
    $('cardWhen').textContent = when;
    $('cardTitle').textContent = title;
    $('cardText').textContent = text;
    $('cardQuote').hidden = !quote;
    if (quote) { $('quoteText').textContent = quote.text; $('quoteWho').textContent = quote.who; }
    $('cardFact').textContent = fact ?? '';
    $('cardFact').hidden = !fact;
    $('prevButton').disabled = !prev;
    $('playButton').style.setProperty('--p', 0);
    fresh = now + reading(text);
    settle();
    card.hidden = false;
    card.classList.remove('swap');
    void card.offsetWidth;
    card.classList.add('swap');
}
/** No celular o cartão começa com duas linhas; "Ler mais" abre o texto, o relato e a curiosidade. */
function readMore(on) {
    $('card').classList.toggle('open', on);
    $('moreButton').textContent = on ? 'Recolher' : 'Ler mais';
    $('moreButton').setAttribute('aria-expanded', String(on));
}
function playIcon() {
    const b = $('playButton');
    b.firstElementChild.innerHTML = state.playing ? ICON.pause : ICON.play;
    b.lastElementChild.textContent = state.playing ? 'Pausar' : 'Tocar';
}
function setSpeed(v) {
    state.speed = v === 'real' ? 'real' : +v;
    const name = state.speed === 'real' ? 'Real' : `${state.speed}×`;
    $('speedValue').textContent = name;
    $('speedButton').setAttribute('aria-label', `Velocidade: ${state.speed === 'real' ? 'tempo real' : name}`);
    [...document.querySelectorAll('[data-speed]')].forEach((b, i) => {
        const on = b.dataset.speed === String(state.speed);
        b.setAttribute('aria-pressed', String(on));
        if (on) $('speedMenu').style.setProperty('--turn', `${(i - 2) * 38}deg`);
    });
    speech.tune();
    openSpeed(false);
}
function openSpeed(on) { $('speed').classList.toggle('open', on); $('speedButton').setAttribute('aria-expanded', String(on)); }
const onFoot = () => (state.world === 'room' && state.walked) || state.world === 'wreck';
function chrome() {
    const { mode, world, room } = state;
    const ship = world === 'room';
    Object.assign(document.body.dataset, { mode, world, room: ship ? room : '' });
    $('clock').hidden = world !== 'voyage';
    $('place').hidden = world === 'voyage';
    $('sightBox').hidden = mode !== 'wreck';
    $('liftBox').hidden = !(world === 'room' && state.room === 'elevator');
    $('enterButton').hidden = true;
    $('note').hidden = true;
    const aboard = mode === 'rooms';
    const deep = world === 'wreck';
    $('walkButton').firstElementChild.innerHTML = aboard || deep ? ICON.out : ICON.walk;
    $('walkButton').lastElementChild.textContent = deep ? 'Voltar a 1912' : aboard ? 'Ver de fora' : 'Andar';
    $('planButton').hidden = !ship;
    // dentro de um cômodo: ligar ou desligar a noite do naufrágio; de fora, entrar onde o mar está chegando
    const indoors = ship && NIGHTS[room];
    document.body.dataset.night = sinking() ? 'on' : indoors ? 'off' : '';
    const dive = !aboard && !ship && !deep && state.T >= T_HIT && state.T < T_BREAK - 5;
    $('sinkButton').hidden = !(aboard && indoors) && !(mode === 'time' && dive);
    $('sinkButton').firstElementChild.innerHTML = aboard && sinking() ? ICON.out : ICON.wave;
    $('sinkButton').lastElementChild.textContent = !aboard ? 'Por dentro' : sinking() ? 'Em viagem' : 'Ver afundar';
    $('nightBox').hidden = !(aboard && sinking() && state.T >= NIGHTS[room].to);
    setAxis(aboard && indoors ? room : '');
    if (deep) census();
    footing();
    playIcon();
    wake(ship || world === 'wreck' ? 5 : 3);
}
/** Controles de quem anda: aparecem quando a câmera passa a ser do visitante. */
function footing() {
    const on = onFoot();
    const deep = state.world === 'wreck';
    $('pads').hidden = !on;
    $('aim').hidden = !on || deep || coarse;
    $('upButton').setAttribute('aria-label', deep ? 'Subir' : 'Pular');
    $('downButton').setAttribute('aria-label', deep ? 'Descer' : 'Agachar');
    controls.walk(on && !deep);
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
let landing = null;
const land = () => landing ??= voyage.dock().then(settleTextures);
/** Antes da partida e nas duas escalas, a cena espera o porto ficar pronto. */
async function ashore(T) {
    const call = (T > at(10, 17, 40) && T < at(10, 21)) || (T > at(11, 10, 30) && T < at(11, 15));
    if (T >= at(10, 12, 25) && !call) return;
    const slow = setTimeout(() => toast('Chegando ao porto…', 20000), 700);
    await (call ? voyage.visit() : land());
    clearTimeout(slow);
    if ($('toast').textContent === 'Chegando ao porto…') $('toast').hidden = true;
}
/**
 * Compila os programas de uma cena sem travar a tela. Um programa novo no meio de uma cena custa um engasgo de até um segundo.
 * O alvo de ponto flutuante é o mesmo tipo do desenho de verdade: sem ele o three.js faria outra versão de cada programa.
 */
let kettle = null;
const brewed = new Set();
function brew(scene, camera) {
    if (caps.software) return Promise.resolve();
    renderer.setRenderTarget(kettle ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    const job = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    return Promise.race([job, new Promise((ok) => setTimeout(ok, 8000))]).catch(() => {});
}
/** O Convés dos Botes a pé acompanha a hora da linha do tempo, até o mar chegar à ponte. */
const DECK_END = at(15, 2, 11);
async function openRoom(place, spawn, level) {
    const id = place in OUTDOOR ? 'deck' : place;
    const opening = `Abrindo ${ROOMS[place].name}…`;
    const slow = setTimeout(() => toast(opening, 20000), 700);
    try {
        if (id === 'deck') await ashore(state.T >= T_START ? state.T : DECK_T);
        if (id === 'deck') { deck ??= createDeck(voyage, inside); jump(state.T >= T_START && state.T <= DECK_END ? state.T : DECK_T); }
        const v = floods(id) && NIGHTS[id]?.view;
        const r = await inside.enter(id, spawn ?? (id === 'deck' ? deck.spawn(place) : v ? [v[0], 0, v[1], v[2]] : undefined));
        if (r.probe) {
            await brew(r.scene, inside.camera);
            await settleTextures();
            inside.prepare();
        }
        if (id !== 'deck') {
            inside.night(state.T, 0, true);
            inside.company(inside.camera, 0, true, canvas.height, false);
            const key = `${id}${floods(id) ? ' noite' : ''}`;
            if (!brewed.has(key)) { brewed.add(key); await brew(r.scene, inside.camera); }
        }
        deck?.show(id === 'deck');
        inside.forget(id);
        state.world = 'room';
        state.room = id;
        goal = null;
        nearPortal = null;
        if (id !== 'deck') { cut = true; lastCard = null; }
        things.open(r);
        if (r.lift) ride(r.lift, level);
        placed(place);
        for (const m of r.marks) m.group.visible = true;
        chrome();
    } finally { clearTimeout(slow); if ($('toast').textContent === opening) toast(''); }
}
/** Painel do elevador: um botão por convés, ou as teclas 1 a 5. */
function ride(lift, level = 'A') {
    lift.set(level);
    $('liftBox').innerHTML = lift.names.map((n, i) => `<button type="button" data-floor="${n}"><kbd aria-hidden="true">${i + 1}</kbd>Convés ${n}</button>`).join('');
    const mark = () => { for (const b of $('liftBox').children) b.setAttribute('aria-pressed', String(b.dataset.floor === lift.level)); };
    lift.on = (what, value) => {
        mark();
        if (what === 'close' || what === 'arrive') audio.fx.gate();
        if (what === 'start') audio.fx.lift(value);
        if (what === 'arrive') { audio.fx.gong(1); toast(FLOORS[value].say, 5000); say(FLOORS[value].say); }
    };
    mark();
}
const callLift = (n) => { const lift = state.room === 'elevator' && inside.room.lift; return !!lift && lift.go(n); };
/** Nome do lugar no alto da tela; ao ar livre muda conforme a pessoa caminha. */
function placed(id) {
    state.area = id;
    $('placeName').textContent = ROOMS[id].name;
    $('placeDeck').textContent = ROOMS[id].deck;
}
async function openWreck(i, settle) {
    if (!wreck) {
        const slow = setTimeout(() => toast('Descendo 3.800 metros…', 30000), 500);
        try {
            wreck = await createWreck(renderer, { tier });
            resize();
            await brew(wreck.scene, wreck.camera);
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
        Object.assign(state, { mode: 'story', scene: STORY.indexOf(s), elapsed: 0, walked: false, playing: true, opening: false, seek: null });
        film.reset();
        if (s.kind === 'voyage') {
            await ashore(s.T);
            leaveRoom();
            state.opening = !!s.board;
            jump((s.board ?? s).T);
            film.play((s.board ?? s).shots);
        } else if (s.kind === 'room') {
            state.T = SCENE_T[state.scene];
            await openRoom(s.room);
            const tour = s.tour ?? TOURS[s.room];
            if (tour) film.play(tour); else state.walked = true;
        } else await openWreck(s.sight, !deep);
        chrome();
        readMore(false);
        fillCard({ ...s, prev: state.scene > 0 });
        window.speechSynthesis?.resume?.();
        narrate(s);
        link(`#historia=${s.id}`);
        const after = STORY[state.scene + 1];
        if (after?.kind === 'room') inside.load(after.room).catch(() => {});
    });
}
/**
 * `T`: hora em que a visita começa. Sem ela, vale o relógio: durante o naufrágio o cômodo aparece como estava naquele minuto;
 * se o mar já o tomou, a noite volta até a hora em que a água chega ali.
 */
async function rooms(id, spawn, T = state.T) {
    hush();
    const n = NIGHTS[id];
    const back = n && T >= n.to && T < T_SINK;
    if (n) T = T >= T_SINK || T < T_START ? CALM : back ? n.from : T;
    await fade(async () => {
        if (n) state.T = T;
        await openRoom(id, spawn);
        Object.assign(state, { mode: 'rooms', walked: true, playing: state.room === 'deck' || sinking() });
        film.reset();
        $('card').hidden = true;
        chrome();
        link(`#comodo=${id}${n && sinking() ? '=noite' : ''}`);
        if (sinking()) nightCard();
    });
    if (back) toast(`Às ${clock(n.from).time.slice(0, 5)}, quando o mar chega aqui.`, 4500);
    if (n && sinking()) return;
    if (!store.get('walked', '')) {
        toast(coarse ? 'O polegar esquerdo anda, o direito olha. Os comandos somem sozinhos: um toque na tela mostra tudo.' : 'Clique na cena para olhar com o mouse. W A S D anda, Shift corre, E abre portas, Esc solta o mouse.', 9000);
        store.set('walked', '1');
    } else about(id);
}
/** Escolha no menu: o lugar em viagem ou na noite do naufrágio, na hora do relógio se o mar ainda não o tomou. */
function visit(id, when) {
    begin();
    const n = NIGHTS[id];
    const T = state.T;
    if (when !== 'night') { if (!n) state.T = CALM; rooms(id, undefined, CALM); return; }
    if (n) rooms(id, undefined, T >= n.from && T < n.to ? T : n.from);
    else { if (T < T_HIT || T > DECK_END) state.T = at(15, 1, 10); rooms(id); }
}
/** Ao entrar, apresenta o lugar; depois as notas aparecem conforme a pessoa se aproxima das coisas. */
let intro = 0;
let noteAt = '';
let noteEnd = 0;
function about(id) {
    const t = ROOM_FACTS[id]?.[0];
    if (!t) return;
    $('noteTitle').textContent = ROOMS[id].name;
    $('noteText').textContent = t;
    $('note').hidden = false;
    intro = now + 9;
    if (!speech.talking) say(spoken(ROOMS[id].name, t));
}
// ---------------------------------------------------------------- naufrágio por dentro (nights.js)
/** Hora de uma visita sem naufrágio: tarde de 12 de abril. */
const CALM = DECK_T;
/** Dentro de um cômodo o relógio só corre a partir daqui. */
const DUSK = T_HIT - 60;
const floods = (id) => !!NIGHTS[id] && state.T >= DUSK && state.T < T_SINK;
const sinking = () => state.world === 'room' && floods(state.room);
let lastCard = null;
/** Legenda do cômodo naquela hora, com narração. */
function nightCard() {
    const l = NIGHTS[state.room].cards;
    let c = null;
    for (const k of l) if (k[0] <= state.T + .5) c = k;
    if (!c || c === lastCard) return;
    lastCard = c;
    $('noteTitle').textContent = `${clock(Math.max(c[0], T_HIT - 24)).time.slice(0, 5)} · ${c[1]}`;
    $('noteText').textContent = c[2];
    $('note').hidden = false;
    intro = now + reading(c[2]) + 3;
    noteEnd = 0;
    say(spoken(c[1], c[2]));
}
/** Começa a noite neste cômodo, um pouco antes de o mar chegar. */
function sink(id = state.room) { rooms(id, id === state.room ? here() : undefined, NIGHTS[id].from); }
const here = () => [inside.pos.x, inside.feet, inside.pos.z, inside.yaw];
/** Cômodo que mais vale ver naquela hora. */
function where(T) {
    const open = ORDER.slice(0, 10).filter((id) => NIGHTS[id].from <= T && T < NIGHTS[id].to - 25);
    return open.at(-1) ?? ORDER.find((id) => NIGHTS[id].from > T) ?? 'staircase';
}
/** O botão "Próximo" segue a ordem em que o mar tomou o navio. */
function nextRoom(d) { const i = ORDER.indexOf(state.room); return ORDER[(i + d + ORDER.length) % ORDER.length]; }
function calmDown() { rooms(state.room, here(), CALM); }
/** Fim do trecho: o cômodo está debaixo d'água ou o navio se partiu. */
function nightEnd() {
    state.playing = false;
    playIcon();
    const id = nextRoom(1);
    $('nightBox').innerHTML = `<button type="button" data-night="next">Próximo: ${ROOMS[id].name}</button><button type="button" data-night="out">Ver de fora</button><button type="button" data-night="again">Rever</button>`;
    chrome();
}
/** Relógio e sons dentro do cômodo. */
function runNight(dt) {
    if (!sinking()) return;
    const n = NIGHTS[state.room];
    const before = state.T;
    if (state.playing && !state.busy && before < n.to) {
        state.T = Math.min(n.to, before + dt * (state.speed === 'real' ? 1 : state.speed * (state.mode === 'story' ? STORY[state.scene].rate ?? 1 : nightRate(state.room, before))));
        cues(before, state.T);
        if (state.mode === 'rooms') nightCard();
        if (state.T >= n.to && state.mode === 'rooms') nightEnd();
    }
}

async function timeline(T) {
    hush();
    await fade(async () => {
        await ashore(T);
        leaveRoom();
        Object.assign(state, { mode: 'time', playing: true, seek: null });
        jump(T);
        film.reset();
        lastEvent = null;
        readMore(false);
        chrome();
        showEvent();
        link('#naufragio');
    });
}
/** Arrasto na linha do tempo: vai direto, sem corte. A pé no Convés dos Botes, muda a hora sem sair dele. */
function seek(T) {
    if (state.busy) return;
    if (state.world === 'room' && state.room === 'deck') { jump(Math.min(T, DECK_END)); return; }
    if (axis.id) {
        const was = sinking();
        state.T = T < DUSK ? CALM : T;
        hush();
        lastCard = null;
        leap = true;
        if (sinking()) { if (!was) state.playing = true; nightCard(); if (T >= NIGHTS[axis.id].to) { nightEnd(); return; } } else $('note').hidden = true;
        chrome();
        return;
    }
    if (state.world !== 'voyage') leaveRoom();
    if (state.mode !== 'time') { hush(); state.mode = 'time'; state.playing = true; readMore(false); chrome(); link('#naufragio'); }
    jump(T);
    film.reset();
    showEvent();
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
    fillCard({ act: 'Hoje', when: `${i + 1} de ${SIGHTS.length}`, title: s.t, text: s.b, prev: i > 0 });
    say(spoken(s.t, s.b));
    for (const b of $('sightBox').querySelectorAll('[data-sight]')) {
        const on = +b.dataset.sight === i;
        b.setAttribute('aria-pressed', String(on));
        if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
    }
}
// linha do tempo: a noite do naufrágio ocupa a maior parte da barra
const KNOTS = [[0, T_START], [58, at(10, 12)], [104, at(10, 19)], [162, at(11, 12, 30)], [225, at(13, 12)], [272, at(14, 22, 30)], [305, T_HIT - 60], [335, T_HIT + 90], [500, at(15, 0, 40)], [690, at(15, 2, 5)], [748, T_LIGHTS - 20], [835, T_SINK + 20], [925, at(15, 4, 10)], [1000, T_END]];
/** Paradas com nome na barra: [rótulo, T, destaque, some em barra curta]. */
const STOPS = [['Embarque', T_START], ['Partida', at(10, 12), 0, 1], ['Cherbourg', at(10, 19), 0, 1], ['Queenstown', at(11, 12, 30), 0, 1], ['Atlântico', at(13, 12), 0, 1], ['Iceberg', T_HIT - 30, 1], ['Botes', at(15, 0, 40)], ['A proa some', at(15, 1, 27), 0, 1], ['Quebra', T_BREAK - 12, 1], ['Resgate', at(15, 4, 10)]];
/** Eixo em uso: a viagem inteira ou, dentro de um cômodo (`id`), só a noite dele. */
const axis = { id: null, knots: KNOTS, stops: STOPS };
let leap = false;
let cut = false;
function setAxis(id) {
    if (axis.id === id) return;
    axis.id = id;
    if (!id) Object.assign(axis, { knots: KNOTS, stops: STOPS }); else {
        // passo da barra proporcional ao tempo de tela: o navio anda na linha em velocidade constante
        const n = NIGHTS[id];
        const m = moments(id);
        const lap = [[0, n.from]];
        for (let T = n.from, t = 0; T < n.to;) { t += .5; T = Math.min(n.to, T + nightRate(id, T) * .5); lap.push([t, T]); }
        const end = lap.at(-1)[0];
        axis.knots = [[0, CALM], [28, DUSK], [70, Math.max(DUSK + 1, n.from - 1)], ...lap.filter((_, i) => i % 4 === 0 || i === lap.length - 1).map(([t, T]) => [90 + 910 * t / end, T])];
        axis.stops = [['Em viagem', CALM], n.from <= T_HIT && ['Colisão', T_HIT, 1], m.wet && m.wet > T_HIT + 60 && ['Água entra', m.wet, 1], m.deep && ['Na cintura', m.deep], n.dome && ['O domo cede', n.dome, 1], m.under && ['Até o teto', m.under, !n.dome], n.to > T_LIGHTS && ['Luzes', T_LIGHTS, 0, 1], n.to > T_BREAK && ['Quebra', T_BREAK, 1]].filter(Boolean).sort((a, b) => a[1] - b[1]);
    }
    lastStop = -1;
    drawStops();
}
function drawStops() {
    $('stops').innerHTML = axis.stops.map(([name, T, hot, far]) => `<b class="${hot ? 'hot ' : ''}${far ? 'far' : ''}" style="--t:${warp(T, 1, 0) / 1000}">${name}</b>`).join('');
    fitStops();
}
function warp(x, a, b) {
    const { knots } = axis;
    let i = 1;
    while (i < knots.length - 1 && x > knots[i][a]) i++;
    const s = knots[i - 1];
    const e = knots[i];
    return s[b] + (e[b] - s[b]) * clamp((x - s[a]) / (e[a] - s[a]), 0, 1);
}
/** Hora de cada cena: as de cômodo ficam entre as cenas de viagem vizinhas. */
const SCENE_T = STORY.map((s) => s.T ?? (s.kind === 'wreck' ? T_END : null));
SCENE_T.forEach((T, i) => {
    if (T !== null) return;
    let b = i;
    while (SCENE_T[b] === null) b++;
    const a = SCENE_T[i - 1];
    SCENE_T[i] = a + (SCENE_T[b] - a) / (b - i + 1);
});
const eventAt = (T) => { let k = 0; while (k < EVENTS.length - 1 && EVENTS[k + 1][0] <= T) k++; return k; };
function showEvent() {
    const k = eventAt(state.T);
    if (k === lastEvent) return;
    lastEvent = k;
    const [T, title, text] = EVENTS[k];
    const c = clock(T);
    const l = FACTS.filter((f) => T >= f[0] && T < f[1]);
    fillCard({ act: `${c.day} de abril`, when: c.time.slice(0, 5), title, text, fact: l.length ? l[k % l.length][2] : '' });
    if (!speech.talking && state.playing) say(spoken(title, text));
}

// ---------------------------------------------------------------- sons que dependem da hora
function cues(a, b) {
    if (b <= a || b - a > 900) return;
    const hit = (t) => t > a && t <= b;
    if (hit(-600) || hit(3)) audio.fx.horn();
    if (hit(T_HIT - 36.5)) audio.fx.bell();
    if (hit(T_HIT)) audio.fx.crash();
    if (hit(T_HIT + 9)) audio.fx.groan();
    if (hit(at(15, 0, 15))) audio.fx.morse('CQD CQD MGY');
    if (ROCKETS.some(hit)) audio.fx.rocket();
    if (BOATS.some((x) => hit(x.t)) || hit(T_SINK - 6)) audio.fx.splash();
    if ([at(15, 1, 20), at(15, 1, 40), at(15, 2, 3), at(15, 2, 14, 10), at(15, 2, 16), T_LIGHTS + 4, T_BREAK + 40, T_BREAK + 75].some(hit)) audio.fx.groan();
    // o som da queda começa antes para o baque cair junto com a chaminé
    if (hit(at(15, 2, 15, 25.2)) || hit(at(15, 2, 17, 9.7))) audio.fx.funnel();
    if (hit(at(15, 2, 15, 20.5)) || hit(at(15, 2, 17, 4.5))) audio.fx.snap();
    if (hit(T_LIGHTS) || hit(T_BREAK + .3) || hit(T_BREAK + 1.6)) audio.fx.spark();
    if (hit(T_BREAK)) audio.fx.break_();
    if (hit(T_BREAK + 107)) audio.fx.plunge();
    if (hit(at(15, 4, 0))) audio.fx.horn();
}
/** Gente caindo: baque no convés e mergulho, mais fracos com a distância. */
function bodies() {
    const { splash, thud } = voyage.people.live;
    if (thud > .15) audio.fx.body(thud);
    const eye = voyage.camera.position;
    let near = 0;
    for (const [x, z, k] of splash) near = Math.max(near, k * Math.min(1, 45 / (20 + Math.hypot(x - eye.x, z - eye.z, eye.y))));
    if (near > .08) audio.fx.dive(Math.min(1, near));
}
const BALLROOM = new Set(['staircase', 'reception', 'dining', 'lounge', 'restaurant', 'cafe']);
/** Música dos cômodos: o trio na recepção e nos salões, a festa da 3ª classe no salão geral, o entardecer na escadaria. */
const ROOM_SONG = {
    staircase: ['dusk', .4], reception: ['waltz', .5], dining: ['waltz', .5], lounge: ['waltz', .3], restaurant: ['waltz', .4], cafe: ['waltz', .4],
    general: ['ceili', .6], third: ['ceili', .12], scotland: ['ceili', .16], boiler: ['voyage', .2], engine: ['voyage', .2], suite: ['dusk', .22]
};
let soundClock = 0;
/**
 * Trilha por momento. Coro e flauta na abertura e no resgate; partida em movimento; o entardecer de Cherbourg e do último domingo;
 * tensão no quase choque com o New York, na batida e nas luzes que caem. Entre 0h15 e 2h15 quem toca é a orquestra de Wallace Hartley no convés:
 * música alegre primeiro, valsa depois, o hino no fim. Dos últimos minutos sobra só o som do navio.
 */
function score(T) {
    if (state.intro) return ['theme', .5];
    if (T > 396 && T < 520) return ['impact', .3];
    if ((T > at(10, 17, 30) && T < at(10, 21)) || (T > at(14, 17, 30) && T < at(14, 20))) return ['dusk', .5];
    if (T < at(14, 22, 30)) return ['voyage', .4];
    if (T < T_HIT - 38) return ['dread', .3];
    if (T < T_HIT + 60) return ['impact', .5];
    if (T < at(15, 0, 15)) return ['dread', .2];
    if (T < at(15, 1, 20)) return ['galop', .4];
    if (T < at(15, 1, 50)) return ['waltz', .4];
    if (T < T_LIGHTS) return ['hymn', .55];
    if (T < T_BREAK + 20) return ['impact', .4];
    if (T < T_SINK + 6) return [null];
    return T < at(15, 4) ? ['elegy', .42] : ['theme', .45];
}
/** Níveis dos laços ao longo da noite: [T, valor] interpolados por keys (history.js). */
/** Som de fundo dos cômodos que fogem do padrão: [camada]: volume. */
const ROOM_SOUND = {
    boiler: { fire: .5, engine: .5, room: .2 }, engine: { engine: 1, room: .2 }, mail: { room: .2, engine: .35 }, third: { room: .13, engine: .2 },
    scotland: { room: .16, crowd: .1, engine: .16 }, general: { room: .13, crowd: .15, engine: .12 }
};
const TRACKS = {
    crowd: [[T_HIT, .1], [at(15, 0, 5), .3], [at(15, 0, 45), .4], [at(15, 2, 5), .3], [T_SINK, 0]],
    panic: [[at(15, 0, 45), 0], [at(15, 1, 15), .15], [at(15, 2, 0), .5], [at(15, 2, 10), .7], [T_BREAK, .9], [T_SINK, .75], [T_SINK + 420, .4], [T_SINK + 1800, .08], [T_SINK + 2700, 0]],
    creak: [[T_HIT - 1, 0], [T_HIT, .3], [T_HIT + 60, .1], [at(15, 0, 45), .2], [at(15, 2, 5), .5], [T_LIGHTS, .8], [T_BREAK + 60, .5], [T_SINK, 0]],
    flood: [[T_HIT + 60, 0], [T_HIT + 400, .2], [at(15, 2, 5), .5], [T_SINK, .5], [T_SINK + 60, 0]],
    oars: [[at(15, 0, 45), 0], [at(15, 1, 0), .15], [T_SINK, .2], [T_SINK + 300, .4], [at(15, 5, 40), .4], [at(15, 6, 10), .1]]
};
let cry = 6;
function ambience(dt) {
    cry -= dt;
    soundClock -= dt;
    if (soundClock > 0 || !audio.ready) return;
    soundClock = .3;
    const T = state.T;
    const indoors = state.world === 'room' && state.room !== 'deck';
    if (state.world === 'wreck') { audio.distance(0); audio.set({ deep: .5 }); audio.music('depths', .4); return; }
    if (indoors && sinking()) {
        const n = NIGHTS[state.room];
        const high = n.h > 25;
        const gone = wet?.drowned && wet.under > 0;
        audio.distance(gone ? 260 : high ? 30 : 70);
        const near = clamp((wet?.level ?? -9) + 3.5, 0, 3) / 3;
        audio.set({ room: .13 * (T < T_LIGHTS ? 1 : 0), flood: clamp(.12 + (wet?.stir ?? 0) * .75, 0, .8) * near, creak: keys(TRACKS.creak, T) * 1.25, crowd: gone ? 0 : keys(TRACKS.crowd, T) * (high ? .8 : .3), panic: gone ? 0 : keys(TRACKS.panic, T) * (high ? .6 : .2), engine: state.room === 'engine' && T < T_LIGHTS ? .35 : T < T_HIT ? .3 : 0, steam: state.room === 'boiler' ? .3 : T < at(15, 0, 45) ? .06 : 0, deep: gone ? .5 : 0 });
        const [song, v = 0] = score(T);
        audio.music(song, gone ? v * .3 : ['galop', 'waltz', 'hymn'].includes(song) ? v * (high ? .5 : .16) : v);
        return;
    }
    if (indoors) {
        const dance = BALLROOM.has(state.room);
        audio.distance(0);
        audio.set(ROOM_SOUND[state.room] ?? { room: .13, crowd: dance ? .15 : 0, engine: .06 });
        audio.music(...(ROOM_SONG[state.room] ?? [null]));
        return;
    }
    const c = voyage.camera.position;
    audio.distance(state.world === 'room' ? 0 : Math.max(0, Math.hypot(c.x, c.y - 12, Math.max(0, Math.abs(c.z) - 134)) - 16));
    const way = clamp(navigate(T).kn / 22, 0, 1);
    const flat = T > at(14, 21) && T < at(15, 4);
    const levels = {
        sea: flat ? .05 + way * .06 : .2, wash: way * .16, wind: .03 + way * .05, engine: T < T_HIT + 20 ? way * .3 : 0, port: T < at(10, 12, 20) ? .5 : 0,
        steam: T > T_HIT + 300 && T < at(15, 0, 45) ? .22 : 0, grind: voyage.crash.state.rub * .3, deep: T > T_BREAK && T < T_SINK + 20 ? .3 : 0
    };
    if (T > T_HIT - 2) for (const k in TRACKS) levels[k] = keys(TRACKS[k], T); else if (T < at(10, 12, 20)) levels.crowd = .4;
    audio.set(levels);
    audio.music(...score(T));
    // apitos dos oficiais e gritos soltos, mais frequentes com o pânico
    if (cry < 0 && state.playing && T > at(15, 0, 20) && T < T_SINK + 900) {
        if (Math.random() < .35 && T < T_BREAK) audio.fx.whistle(); else audio.fx.shout();
        cry = 3 + (1 - (levels.panic ?? 0)) * 14 * (.5 + Math.random());
    }
}

// ---------------------------------------------------------------- andar
let goal = null;
let nearPortal = null;
let nearThing = null;
let crossing = false;
let things;
let steps = 0;
const inverse = new THREE.Matrix4();
const guided = { ...IDLE };
function takeOver() {
    if (state.walked) return;
    state.walked = true;
    film.reset();
    for (const m of inside.room.marks) m.group.visible = true;
    footing();
}
function tapped(x, y) {
    const hidden = document.body.classList.contains('calm');
    if (compact.matches && !hidden && state.world === 'voyage' && state.playing) { awake = 0; return; }
    wake();
    if (hidden && !onFoot()) return;
    if (state.world !== 'room' || state.busy) return;
    if (!state.walked) { takeOver(); return; }
    const r = canvas.getBoundingClientRect();
    const out = state.room === 'deck';
    const hit = inside.pick((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, out ? voyage.camera : inside.camera, out ? inverse.copy(voyage.ship.group.matrixWorld).invert() : null);
    if (hit) goal = { at: hit.point, portal: hit.portal, best: 1e9, stuck: 0 };
}
/** Atravessa uma passagem: a porta gira, a cena escurece e a pessoa sai do outro lado, com a porta se fechando atrás. */
async function travel(portal) {
    if (state.busy || crossing || !portal) return;
    crossing = true;
    goal = null;
    nearPortal = nearThing = null;
    $('enterButton').hidden = true;
    const wait = inside.openDoor(portal.to);
    if (portal.to === 'elevator' || state.room === 'elevator') audio.fx.gate(); else audio.fx.door();
    hush();
    if (wait) await new Promise((r) => setTimeout(r, wait * 1000));
    crossing = false;
    const origin = state.area;
    const indoors = state.room !== 'deck';
    await fade(async () => {
        await openRoom(portal.to, portal.spawn ?? undefined, portal.level);
        inside.closeBehind(origin);
        state.walked = true;
        if (state.mode === 'rooms') {
            if (state.room === 'deck' ? indoors : sinking() && state.T < NIGHTS[state.room].to) { state.playing = true; playIcon(); }
            link(`#comodo=${portal.to}${sinking() ? '=noite' : ''}`);
        }
    });
    if (state.mode !== 'rooms') return;
    if (!sinking()) about(state.area); else if (state.T < NIGHTS[state.room].to) nightCard(); else nightEnd();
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
        Object.assign(guided, input, { z: (s * wx + c * wz) * k, x: (s * wz - c * wx) * k, run: d > 6 });
        if (Math.abs(input.dx) < .001 && d > .8) guided.dx = -clamp(Math.atan2(wx * c - wz * s, wx * s + wz * c), -1, 1) * Math.min(1, dt * 1.7);
        use = guided;
        if (d < goal.best - .04) { goal.best = d; goal.stuck = 0; } else goal.stuck += dt;
        if (goal.portal && d < 1.1) { travel(goal.portal); return; }
        if (d < .22 || goal.stuck > .8) goal = null;
    }
    const info = inside.update(dt, use, now);
    steps += info.moving * dt;
    if (steps > (info.moving > 4.4 ? 1.45 : .95) || info.landed > 2) { steps = 0; audio.fx.step(); }
    nearPortal = info.portal;
    nearThing = nearPortal || info.seated || state.busy ? null : things.near(inside.pos, inside.feet, inside.yaw);
    const label = nearPortal?.label ?? nearThing?.verb ?? '';
    if (label !== $('enterLabel').textContent) $('enterLabel').textContent = label;
    $('enterButton').hidden = !label;
    if (now < intro) return;
    const n = !nearPortal && !sinking() ? info.note : null;
    if (n && noteAt !== n.t) noteEnd = now + reading(n.b) + 2;
    noteAt = n?.t ?? '';
    $('note').hidden = !n || (compact.matches && now > noteEnd);
    if (n && $('noteTitle').textContent !== n.t) {
        $('noteTitle').textContent = n.t;
        $('noteText').textContent = n.b;
        if (state.mode === 'rooms' && !speech.talking && !sinking()) say(spoken(n.t, n.b));
    }
}

// ---------------------------------------------------------------- imagem
const LOOK = {
    voyage: { fogDensity: .00002, haze: .000035, fogFalloff: .004, ao: .5, aoRadius: .8, rays: .3, bloom: .085, vignette: .34, contrast: 1.05, saturation: .98, grain: .034, dofRange: 0 },
    room: { fogDensity: 0, haze: 0, fogFalloff: .004, ao: 0, aoRadius: .5, rays: 0, bloom: .075, vignette: .3, contrast: 1.04, saturation: 1, grain: .03, dofRange: 0 },
    under: { bloom: .16, vignette: .55, saturation: .92, contrast: .98, grain: .045, dofRange: 0 },
    wreck: { fogDensity: 0, haze: 0, fogFalloff: .004, ao: .8, aoRadius: 1.6, rays: 0, bloom: .11, vignette: .45, contrast: 1.04, saturation: .96, grain: .05, dofRange: 0 }
};
/** Autofoco: mede a distância no centro do quadro e acompanha com atraso, como um foquista. */
let wet = null;                                                               // água do cômodo neste quadro (flood.js)
const lens = { eye: 1, dark: 0, focus: 6, to: 6, clock: 0, ray: new THREE.Raycaster(), centre: new THREE.Vector2() };
function refocus(dt, cam, col) {
    lens.clock -= dt;
    if (lens.clock < 0) {
        lens.clock = .25;
        lens.ray.setFromCamera(lens.centre, cam);
        const { origin: o, direction: d } = lens.ray.ray;
        lens.to = clamp(col.cast(o.x, o.y, o.z, d.x, d.y, d.z, 40)?.t ?? 9, 1.4, 14);
    }
    lens.focus += (lens.to - lens.focus) * (1 - Math.exp(-dt * 3.2));
    Object.assign(post.params, { dofFocus: lens.focus, dofRange: Math.max(5, lens.focus * 2.6), dofMax: .5 });
}
function drawVoyage(dt) {
    const cam = voyage.camera;
    frameLens(cam);
    voyage.ship.shared.uPixel.value = 2 * Math.tan(cam.fov * Math.PI / 360) / renderer.domElement.height;
    voyage.sea.renderReflection(cam, voyage.unmirrored());
    // a pé, o olho se acostuma com a sombra do passeio coberto
    const shade = state.world === 'room' && state.area === 'promenade' ? 2.4 : 1;
    lens.eye += (shade - lens.eye) * (1 - Math.exp(-dt * 1.6));
    Object.assign(post.params, LOOK.voyage, { exposure: voyage.state.exposure * lens.eye });
    post.render(voyage.scene, cam, dt);
}
function drawRoom(dt, cine) {
    const cam = inside.camera;
    if (!cine) cam.fov = film.lens(66, cam.aspect * 1.25);
    frameLens(cam);
    const w = wet;
    // apagadas as luzes, o olho se adapta ao escuro
    lens.dark += ((w?.dark ? 1 : 0) - lens.dark) * (1 - Math.exp(-dt * .5));
    Object.assign(post.params, LOOK.room, { exposure: inside.room.meta.expo * (1 + 1.6 * lens.dark) });
    if (w?.under > 0) Object.assign(post.params, LOOK.under);
    refocus(dt, cam, inside.room.col);
    inside.company(cam, dt, cut, renderer.domElement.height, true);
    cut = false;
    inside.reflect(cam);
    post.render(inside.room.scene, cam, dt);
}

// ---------------------------------------------------------------- laço
let last = 0;
let hudClock = 0;
let dragging = false;
function advance(dt) {
    if (!state.playing || state.busy) return;
    const before = state.T;
    // Fim da abertura: corte para a cena. Quem está girando a câmera continua vendo o embarque.
    if (state.opening && state.mode === 'story' && before >= STORY[state.scene].board.end && !film.touched) {
        state.opening = false;
        jump(STORY[state.scene].T);
        film.play(STORY[state.scene].shots);
        return;
    }
    const until = state.mode === 'story' ? STORY[state.scene].until ?? T_END : T_END;
    const k = state.speed;
    state.T = Math.min(until, before + dt * (k === 'real' ? 1 : k * (state.mode === 'time' ? filmRate(before) : state.opening ? 1 : STORY[state.scene].rate ?? 1)));
    // O acelerado para no começo do trecho em tempo real; no corte de câmera, cada um volta ao lugar que a hora manda.
    const stop = state.mode === 'time' ? FILM_BOARDING.find((t) => before < t && state.T > t) : 0;
    if (stop) { if (state.T - before > .5) voyage.people.cut(); state.T = stop; }
    if (state.T >= T_END && state.mode === 'time') { state.playing = false; playIcon(); }
    cues(before, state.T);
}
/** Tremor extra: a raspada no gelo sacode a câmera (collision.js); a ruptura, com decaimento. */
function quake(T) {
    if (calm) return 0;
    const b = T - T_BREAK;
    return 1 + 5 * voyage.crash.state.shake + (b > 0 && b < 16 ? 7 * Math.exp(-b / 5) : 0);
}
/** Câmera e roteiro também aceleram com a velocidade escolhida. */
const tempo = () => (state.speed === 'real' ? 1 : state.speed);
function frameVoyage(dt, input) {
    advance(dt);
    voyage.update(state.T, dt, dt);
    bodies();
    if (state.mode === 'time') film.play(shotsFor(state.T));
    const held = !state.playing && state.mode === 'story';
    film.update(voyage.camera, held ? 0 : dt * (state.mode === 'story' ? tempo() : 1), input, { loop: state.mode === 'time' || !!STORY[state.scene].until, floor: 1.4 + Math.max(0, voyage.sea.surge(voyage.camera.position.x, voyage.camera.position.z)), shake: quake(state.T), time: now, hold: state.mode === 'time' ? 25 : 6, anchor: (voyage.ship.stern?.visible ? voyage.ship.stern : voyage.ship.group).matrixWorld, boat: (n) => voyage.ship.boats.find((b) => b.n === n)?.g.position });
    if (!state.intro) hud(dt);
    drawVoyage(dt);
    if (state.mode === 'time') showEvent();
}
/** Sons do que a água faz com o cômodo. */
function gush() {
    const l = inside.flood.events;
    for (const [what, k] of l) audio.fx[what]?.(k);
    l.length = 0;
}
/** O mar alcançou quem anda: sobe para o próximo lugar seco. */
function flee() {
    const dry = ['deck', 'stern'].find((id) => { const [x, y, z] = deck.spawn(id); return deck.flooded(x, y, z) < -.3; });
    if (!dry) { timeline(state.T); return; }
    travel({ to: dry });
    toast('O mar chegou aqui. Para cima.', 4500);
}
function frameDeck(dt, input) {
    const before = state.T;
    if (state.playing) state.T = Math.min(DECK_END, before + dt * tempo());
    cues(before, state.T);
    voyage.state.walking = true;
    voyage.update(state.T, dt, dt);
    bodies();
    voyage.state.walking = false;
    walk(dt, input);
    if (!state.busy && state.world === 'room') {
        const { x, z } = inside.pos;
        const area = areaAt(x, inside.feet, z);
        if (area !== state.area) { placed(area); if (state.mode === 'rooms') { link(`#comodo=${area}`); about(area); } }
        if (deck.flooded(x, inside.feet, z) > .35) flee();
    }
    deck.follow(inside.camera, voyage.camera);
    voyage.camera.fov = film.lens(66, voyage.camera.aspect * 1.25);
    hud(dt);
    drawVoyage(dt);
}
function frameRoom(dt, input) {
    if (!state.walked && input.active) takeOver();
    if (state.room === 'deck') { frameDeck(dt, input); return; }
    const cine = !state.walked;
    runNight(dt);
    wet = inside.night(state.T, dt, leap);
    if (leap) cut = true;
    leap = false;
    gush(dt);
    if (cine) {
        inside.update(0, IDLE, now);
        for (const m of inside.room.marks) m.group.visible = false;
        film.update(inside.camera, state.playing ? dt * tempo() : 0, IDLE, { loop: false, floor: -50, shake: calm ? 0 : .5 + 3 * (wet?.stir ?? 0) * (sinking() ? 1 : 0), time: now, up: inside.flood.up });
    } else walk(dt, input);
    if (NIGHTS[state.room]) hud(dt);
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
    settle();
    if (menu.open && !stale) { controls.read(0); if (!$('pane-moments').hidden) drawBig(); return; }
    stale = false;
    adapt(ms);
    if (state.seek !== null) { seek(state.seek); state.seek = null; }
    const input = controls.read((state.world === 'voyage' ? .005 : coarse ? .0062 : .0032) * (state.world === 'voyage' ? 1 : $('lookSlider').value / 5));
    if (state.world === 'voyage') frameVoyage(dt, input);
    else if (state.world === 'room') frameRoom(dt, input);
    else frameWreck(dt, input);
    if (state.intro) return;
    if (state.mode === 'story') progress(dt);
    ambience(dt);
}
/** Avança sozinho no fim da cena, a menos que o público esteja andando, girando a câmera ou ouvindo a narração. */
function progress(dt) {
    const s = STORY[state.scene];
    if (state.playing && !state.busy) state.elapsed += dt * tempo();
    const need = (state.opening ? film.length + s.shots.reduce((t, x) => t + x[0], 0) : film.length + (s.board ? BOARDING.span : 0)) || (s.kind === 'room' ? 26 : 22);
    const done = clamp(state.elapsed / need, 0, 1);
    $('playButton').style.setProperty('--p', done);
    const free = s.kind === 'voyage' ? film.touched : s.kind === 'room' && state.walked;
    if (done >= 1 && state.playing && (!speech.talking || tempo() > 2) && !free && !s.end && !state.busy) story(state.scene + 1);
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
    if (state.world === 'room' && state.room !== 'deck') { $('placeDeck').textContent = sinking() ? `${c.short} · ${c.time} · ${WATER[condition(state.room, state.T)]}` : ROOMS[state.room].deck; $('placeDeck').classList.toggle('live', sinking()); }
    else if (state.world === 'room') $('placeDeck').textContent = `${c.short} · ${c.time.slice(0, 5)} · ${n.kn < .3 ? 'navio parado' : kn}`;
    if (!dragging) placeThumb(warp(state.T, 1, 0));
    census();
}
function placeThumb(x) {
    const bar = $('timeline');
    bar.value = x;
    bar.style.setProperty('--fill', `${x / 10}%`);
    bar.classList.toggle('boats', !axis.id && state.T >= T_SINK);
    bar.setAttribute('aria-valuetext', `${clock(state.T).short}, ${clock(state.T).time.slice(0, 5)}`);
    let k = 0;
    axis.stops.forEach((s, i) => { if (state.T >= s[1] - 5) k = i; });
    if (k !== lastStop) { lastStop = k; [...$('stops').children].forEach((b, i) => b.classList.toggle('on', i === k)); }
}
let lastStop = -1;
const nf = (v) => v.toLocaleString('pt-BR');
/** Contagem ao vivo a partir da última escala. Lotação dos botes estimada; fecha em 712 sobreviventes e 1.496 mortos. */
function census() {
    // no destroço, só faz sentido depois do naufrágio
    const on = state.T >= at(11, 13, 30) && (state.world !== 'wreck' || state.T > T_SINK) && (state.world !== 'room' || state.room === 'deck' || sinking());
    $('census').hidden = !on;
    if (!on) return;
    const c = voyage.people.census(state.T);
    const over = state.T > T_SINK && c.sea < 1;
    $('nAboard').textContent = nf(c.aboard);
    $('nBoats').textContent = nf(c.boats);
    $('nSea').textContent = nf(over ? c.lost : c.sea);
    $('seaLabel').textContent = over ? 'Mortos' : 'Na água';
    $('seaRow').hidden = !over && !c.sea;
    $('nBoats').parentElement.hidden = state.T < T_HIT;
}

// ---------------------------------------------------------------- mapa
const view = { lat: 46, lon: -34, span: 90 };
let chartDirty = true;
function drawBig() {
    if (!chartDirty) return;
    chartDirty = false;
    const deep = state.world === 'wreck';
    map.draw($('bigMap'), deep ? T_END : state.T, view, { big: true, today: deep });
    const n = navigate(state.T);
    $('mapInfo').textContent = deep || state.T > T_SINK ? `Destroço: ${coords(WRECK.lat, WRECK.lon)}, a 3.800 m` : `${Math.round(n.nm).toLocaleString('pt-BR')} milhas percorridas · faltam ${Math.round(distNm([n.lat, n.lon], [40.5, -73.8])).toLocaleString('pt-BR')} até Nova York`;
}
function setView(kind) {
    const c = $('bigMap');
    const n = navigate(state.T);
    Object.assign(view, kind === 'whole' ? map.whole(c.clientWidth, c.clientHeight) : kind === 'wreck' ? { lat: 43.6, lon: -51.5, span: 17 } : { lat: n.lat, lon: n.lon, span: 9 });
    chartDirty = true;
}
let plan = null;
/** Planta do navio: carrega ao abrir a aba e mostra onde o visitante está. */
async function showPlan() {
    plan ??= createPlan($('planBox'), { rooms: ROOMS, onRoom(id) { $('menuDialog').close(); visit(id, menu.when); } });
    try { await plan; } catch { plan = null; $('planBox').innerHTML = '<p class="map-info">A planta não carregou. Verifique a conexão e abra de novo.</p>'; return; }
    const inRoom = state.world === 'room';
    const at = inRoom && state.area === 'deck' ? { s: MID - inside.pos.z, x: inside.pos.x } : null;
    (await plan).show({ room: inRoom ? state.area : null, at });
}
/** Lugares em fotos ou na planta. */
function places(kind) {
    $('placesList').hidden = kind === 'plan';
    $('planBox').hidden = kind !== 'plan';
    for (const b of document.querySelectorAll('[data-places]')) b.setAttribute('aria-pressed', String(b.dataset.places === kind));
    if (kind === 'plan') showPlan();
}
/** Carta do Atlântico, na aba Viagem. */
function chart(kind) {
    for (const b of document.querySelectorAll('[data-map]')) b.setAttribute('aria-pressed', String(b.dataset.map === kind));
    setView(kind);
}
function wireMap() {
    const c = $('bigMap');
    const pts = new Map();
    let gap = 0;
    const zoom = (k) => { view.span = clamp(view.span * k, 1.6, 130); chartDirty = true; };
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
    for (const b of document.querySelectorAll('[data-map]')) b.onclick = () => chart(b.dataset.map);
    for (const b of document.querySelectorAll('[data-places]')) b.onclick = () => places(b.dataset.places);
}

// ---------------------------------------------------------------- botões
let menu;
let muted = store.get('muted', '0') === '1';
function toggle(id, on, icon) {
    const b = $(id);
    b.setAttribute('aria-pressed', String(on));
    b.firstElementChild.innerHTML = icon;
}
const soundIcon = () => toggle('soundButton', !muted, muted ? ICON.mute : ICON.sound);
function voiceIcon() { toggle('voiceButton', speech.on && speech.ready, speech.on && speech.ready ? ICON.voice : ICON.voiceOff); }
function switchVoice() {
    if (!speech.ready) { toast('A narração em português não carregou. Confira a conexão.', 4000); return; }
    speech.on = !speech.on;
    store.set('voice', speech.on ? '1' : '0');
    voiceIcon();
    toast(speech.on ? 'Narração ligada' : 'Narração desligada', 1600);
    if (!speech.on) hush(); else if (state.mode === 'story') narrate(STORY[state.scene]); else if (state.mode !== 'rooms') say(spoken($('cardTitle').textContent, $('cardText').textContent));
}
/** Anterior e próximo andam pela história. Vindo da linha do tempo solta, entram na cena mais perto daquela hora. */
function next(d) {
    if (state.busy) return;
    if (axis.id) { sink(nextRoom(d)); return; }
    if (state.mode === 'wreck') {
        const i = (state.sight + d + SIGHTS.length) % SIGHTS.length;
        wreck.go(i);
        sightCard(i);
    } else if (state.mode === 'time') {
        const i = d > 0 ? SCENE_T.findIndex((T) => T > state.T + 1) : SCENE_T.findLastIndex((T) => T < state.T - 8);
        story(i < 0 ? (d > 0 ? STORY.length - 1 : 0) : i);
    } else if (d > 0 && STORY[state.scene].end) rooms('staircase');
    else story(state.scene + d);
}
function togglePlay() {
    if (axis.id && !sinking()) { sink(); return; }
    if (axis.id && !state.playing && state.T >= NIGHTS[state.room].to) { sink(); return; }
    if (state.mode === 'time' && !state.playing && state.T >= T_END) jump(T_START);
    state.playing = !state.playing;
    speech.hold(!state.playing);
    playIcon();
    wake();
}
/** Andar: entra a pé onde a cena está. Da viagem, sobe ao Convés dos Botes na mesma hora. */
function walkToggle() {
    if (state.busy) return;
    if (state.world === 'wreck') { timeline(state.T < T_END ? state.T : T_HIT - 60); return; }
    if (state.mode === 'rooms') { timeline(state.T); return; }
    rooms(state.world === 'room' ? state.area : 'deck');
}
function use() {
    if (state.world !== 'room' || state.busy) return;
    if (nearPortal) travel(nearPortal); else if (nearThing) things.use(nearThing);
}
function begin() {
    state.intro = false;
    document.body.dataset.state = 'play';
    $('intro').hidden = true;
    $('hud').hidden = false;
    audio.start();
    speech.prime();
    audio.volume($('volumeSlider').value / 100);
    audio.mute(muted);
    if (!store.get('hint', '')) { setTimeout(() => toast(compact.matches ? 'Os comandos somem para a cena aparecer. Toque na tela para trazê-los de volta.' : 'Arraste o navio na linha para mudar a hora. Clique em Andar para subir a bordo.', 7000), 5200); store.set('hint', '1'); }
}
function go(where) {
    begin();
    if (where === 'story') story(state.scene);
    else if (where === 'time') timeline(T_HIT - 60);
    else if (where === 'rooms') rooms('staircase', undefined, CALM);
    else if (where === 'inside') sink('boiler');
    else today(0);
}
function openMenu(tab) { menu.toggle(tab, { room: state.world === 'room' ? state.area : '', scene: state.mode === 'story' ? state.scene : -1, T: state.T, night: state.T >= DUSK && state.T < T_SINK }); }
function onKey(code, target) {
    if (state.intro) return false;
    const onButton = !!target.closest?.('button, a, summary');
    if (code === 'KeyM' || code === 'Tab' && controls.locked()) { openMenu(); return true; }
    if (code === 'KeyP') { togglePlay(); return true; }
    if (code === 'KeyN') { switchVoice(); return true; }
    if (code === 'KeyE' && state.world === 'room') { use(); return true; }
    if (code === 'KeyV') { walkToggle(); return true; }
    if (code === 'KeyF' && !$('sinkButton').hidden) { $('sinkButton').click(); return true; }
    if (/^Digit[1-5]$/.test(code) && state.room === 'elevator') { callLift('ABCDE'[code.at(-1) - 1]); return true; }
    if (onFoot()) return false;
    if (code === 'Space' && !onButton) { togglePlay(); return true; }
    if (code === 'Enter' && !onButton) { next(1); return true; }
    if ((state.world === 'voyage' || state.mode === 'story') && (code === 'ArrowRight' || code === 'ArrowLeft')) { next(code === 'ArrowRight' ? 1 : -1); return true; }
    return false;
}
/** Rótulo que encostaria no vizinho vira só um risco; ficam primeiro as pontas e os momentos marcados. */
function fitStops() {
    const all = [...$('stops').children];
    const rank = (b, i) => (i === 0 || i === all.length - 1 ? 0 : b.classList.contains('hot') ? 1 : b.classList.contains('far') ? 3 : 2);
    const kept = [];
    for (const b of all.map((b, i) => [rank(b, i), b]).sort((a, c) => a[0] - c[0]).map((x) => x[1])) {
        const r = b.getBoundingClientRect();
        const clash = kept.some((k) => r.left < k.right + 9 && r.right > k.left - 9);
        b.classList.toggle('bare', clash);
        if (!clash && r.width) kept.push(r);
    }
}
function wireTimeline() {
    const bar = $('timeline');
    const bubble = $('bubble');
    const tell = () => {
        const x = +bar.value;
        const T = warp(x, 0, 1);
        const c = clock(T);
        const what = !axis.id ? EVENTS[eventAt(T)][1] : T < DUSK ? '' : NIGHTS[axis.id].cards.findLast((k) => k[0] <= T)?.[1] ?? WATER[condition(axis.id, T)];
        bubble.textContent = what ? `${c.short}, ${c.time.slice(0, 5)} · ${what}` : 'Em viagem';
        bubble.style.setProperty('--t', x / 1000);
        bar.style.setProperty('--fill', `${x / 10}%`);
        bubble.hidden = false;
        return T;
    };
    drawStops();
    new ResizeObserver(fitStops).observe(bar);
    document.fonts?.ready.then(fitStops);
    let pulled = false;
    bar.addEventListener('pointerdown', () => { dragging = pulled = true; });
    bar.addEventListener('keydown', () => { pulled = false; });
    bar.addEventListener('input', () => { state.seek = tell(); });
    // solta com o ponteiro perto de uma parada com nome, a barra encaixa nela; pelo teclado, ficaria presa ali
    bar.addEventListener('change', () => {
        const w = bar.clientWidth;
        const s = pulled && axis.stops.find((k) => Math.abs(warp(k[1], 1, 0) - bar.value) / 1000 * w < 16);
        if (s) state.seek = s[1];
        dragging = false;
        bubble.hidden = true;
    });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { dragging = false; bubble.hidden = true; });
}
function wire() {
    for (const [id, icon] of [['prevButton', 'prev'], ['nextButton', 'next'], ['upButton', 'up'], ['downButton', 'down']]) $(id).innerHTML = ICON[icon];
    for (const [id, icon] of [['menuButton', 'menu'], ['planButton', 'plan'], ['tab-places', 'ship'], ['tab-moments', 'route'], ['tab-facts', 'star'], ['tab-settings', 'tune']]) $(id).firstElementChild.innerHTML = ICON[icon];
    document.querySelector('.sheet .close').innerHTML = ICON.close;
    places('photos');
    menu = createMenu({
        rooms: ROOMS, sights: SIGHTS,
        onRoom: visit,
        onScene(i) { begin(); story(i); },
        onSight(i) { begin(); today(i); },
        onTab(tab) { if (tab === 'moments') chart(state.world === 'wreck' ? 'wreck' : 'whole'); },
        onOpen() { controls.unlock(); },
        onClose() { controls.clear(); last = performance.now(); }
    });
    $('startButton').onclick = () => { state.scene = 0; go('story'); };
    for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => go(b.dataset.start);
    $('introMenu').onclick = () => openMenu('settings');
    $('menuButton').onclick = () => { places('photos'); openMenu(); };
    $('planButton').onclick = () => { places('plan'); openMenu(); };
    $('walkButton').onclick = walkToggle;
    $('sinkButton').onclick = () => { if (state.busy) return; if (!axis.id) rooms(where(state.T)); else if (sinking()) calmDown(); else sink(); };
    $('nightBox').onclick = (e) => { const b = e.target.closest('[data-night]')?.dataset.night; if (state.busy || !b) return; if (b === 'next') next(1); else if (b === 'again') sink(); else timeline(state.T); };
    $('todayButton').onclick = () => { if (!state.busy) today(0); };
    $('nextButton').onclick = () => next(1);
    $('prevButton').onclick = () => next(-1);
    // no toque, arrastar o cartão para o lado passa de cena; tocar nele abre o texto inteiro
    let grip = null;
    $('card').addEventListener('pointerdown', (e) => { grip = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; });
    $('card').addEventListener('pointerup', (e) => {
        const dx = grip ? e.clientX - grip.x : 0;
        const dy = grip ? e.clientY - grip.y : 0;
        if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(dy)) next(dx < 0 ? 1 : -1);
        else if (grip && Math.hypot(dx, dy) < 10 && !e.target.closest('button, a')) { wake(); if ($('moreButton').offsetParent) $('moreButton').click(); }
        grip = null;
    });
    $('moreButton').onclick = () => readMore(!$('card').classList.contains('open'));
    $('playButton').onclick = togglePlay;
    $('enterButton').onclick = use;
    $('liftBox').onclick = (e) => { const b = e.target.closest('[data-floor]'); if (b) callLift(b.dataset.floor); };
    $('paper').onclick = (e) => { if (e.target === $('paper') || e.target.closest('button')) $('paper').close(); };
    $('paper').onkeydown = (e) => { if (e.code === 'KeyE') $('paper').close(); };
    $('paper').onclose = () => { controls.clear(); last = performance.now(); };
    $('voiceButton').onclick = switchVoice;
    voiceIcon();
    soundIcon();
    $('soundButton').onclick = () => { muted = !muted; store.set('muted', muted ? '1' : '0'); audio.mute(muted); if (muted) hush(); soundIcon(); };
    $('speedButton').onclick = () => openSpeed(!$('speed').classList.contains('open'));
    $('speedMenu').onclick = (e) => { const b = e.target.closest('[data-speed]'); if (b) setSpeed(b.dataset.speed); };
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#speed')) openSpeed(false); if (e.target.closest('header, .hud-bottom button, .hud-bottom input')) wake(); });
    setSpeed(1);
    for (const [id, out, d] of [['volumeSlider', 'volumeValue', '70'], ['lookSlider', 'lookValue', '5']]) {
        const el = $(id);
        el.value = store.get(id === 'volumeSlider' ? 'volume' : 'look', d);
        $(out).textContent = el.value;
        el.oninput = () => { store.set(id === 'volumeSlider' ? 'volume' : 'look', el.value); $(out).textContent = el.value; audio.volume($('volumeSlider').value / 100); speech.tune(); };
    }
    $('qualitySelect').value = quality;
    $('qualitySelect').onchange = (e) => { store.set('quality', e.target.value); location.reload(); };
    wireTimeline();

    $('sightBox').innerHTML = `<button type="button" id="scanButton" aria-pressed="false">Ver sem a escuridão</button>${SIGHTS.map((s, i) => `<button type="button" data-sight="${i}">${s.t}</button>`).join('')}`;
    $('sightBox').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.id === 'scanButton') { wreck.scan = !wreck.scan; b.setAttribute('aria-pressed', String(wreck.scan)); audio.fx.sonar(); return; }
        wreck.go(+b.dataset.sight);
        sightCard(+b.dataset.sight);
    };
    wireMap();
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !controls.locked() && Math.abs(e.movementX) + Math.abs(e.movementY) > 1 && awake < now + 2.5) wake(3.5); }, { passive: true });
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
        speech.away(document.hidden);
        if (document.hidden) audio.suspend(); else audio.resume();
    });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('O navegador liberou a memória de vídeo. Recarregue para continuar, ou abra na qualidade Leve.'); });
}

/** Links diretos: #historia=<id>, #comodo=<id>[=noite], #naufragio[=segundos], #hoje[=ponto]. */
async function deepLink() {
    const [key, value, extra] = location.hash.slice(1).split('=');
    if (!['historia', 'comodo', 'naufragio', 'hoje'].includes(key) || (key === 'comodo' && !ROOMS[value])) return false;
    begin();
    if (key === 'historia') await story(Math.max(0, STORY.findIndex((s) => s.id === value)));
    else if (key === 'comodo') await rooms(value, undefined, extra === 'noite' && NIGHTS[value] ? NIGHTS[value].from : CALM);
    else if (key === 'naufragio') await timeline(value ? clamp(+value || 0, T_START, T_END) : T_HIT - 60);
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
    controls = createControls(canvas, { stick: $('stick'), up: $('upButton'), down: $('downButton'), onTap: tapped, onUse: use, onKey });
    [voyage, map] = await Promise.all([createVoyage(renderer, { tier, software: caps.software }), createMap()]);
    inside = createInterior(renderer, { tier, people: voyage.people.lib });
    things = createThings({ inside, audio, toast, paper });
    post = createPipeline(renderer, { tier, sky: voyage.sky, software: caps.software, smooth: true });
    resize();
    $('loadText').textContent = 'Acendendo as luzes.';
    Object.assign(state, { intro: true, playing: true });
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
    }
    $('loadingOverlay').hidden = true;
    // A escadaria pesa 30 MB: no celular ou com economia de dados, só desce quando a visita chega perto dela.
    const leve = coarse || navigator.connection?.saveData;
    voyage.onWaves(() => brew(voyage.scene, voyage.camera));
    brew(voyage.scene, voyage.camera).then(land).then(voyage.ship.loadNear).then(() => brew(voyage.scene, voyage.camera)).then(() => state.intro && !leve && inside.load('staircase')).catch(() => {});
    last = performance.now();
    requestAnimationFrame(frame);
}

boot().catch((e) => { console.error(e); fail(caps.webgl2 ? 'Algum arquivo do navio não carregou. Verifique a conexão e tente de novo.' : ''); });
