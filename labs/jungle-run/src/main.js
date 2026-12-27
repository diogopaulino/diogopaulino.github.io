import { DOWN, Game, JUMP, LEFT, MODES, RIGHT, UP } from './game.js?v=1';
import { RING, ROOMS, TREASURES, nearestTreasure } from './world.js?v=1';
import * as view from './view.js?v=1';

const $ = id => document.getElementById(id);
const play = $('play'), stage = $('stage');
const number = new Intl.NumberFormat('pt-BR');
const audio = window.LabAudio;

/* --- Memória do navegador ------------------------------------------------ */
const store = {
    read(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    write(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* navegação privada */ }
    },
    clear(key) {
        try { localStorage.removeItem(key); } catch { /* navegação privada */ }
    }
};
const SAVE = 'jungleRun:expedition', BEST = 'jungleRun:best', MODE = 'jungleRun:mode';

function readSave() {
    const saved = store.read(SAVE, null);
    const whole = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
    const valid = saved && MODES[saved.mode] && whole(saved.room, ROOMS - 1) && whole(saved.found, 0xFFFFFFFF)
        && whole(saved.score, 114000) && whole(saved.lives, MODES[saved.mode].lives) && saved.lives > 0
        && whole(saved.time, MODES[saved.mode].minutes * 3600) && saved.time > 0
        && Array.isArray(saved.visited) && saved.visited.every(room => whole(room, ROOMS - 1));
    return valid ? saved : null;
}

/* --- Estado -------------------------------------------------------------- */
let mode = MODES[store.read(MODE, 'easy')] ? store.read(MODE, 'easy') : 'easy';
let game = new Game(mode);
let screen = 'loading', live = false;
let held = 0, debt = 0, before = 0, seconds = 0, steps = 0, nextBird = 3, lockedUntil = 0;

const PANELS = { menu: $('menu'), pause: $('pause'), over: $('over') };

function show(next) {
    screen = next;
    play.dataset.screen = next;
    for (const [name, panel] of Object.entries(PANELS)) panel.hidden = name !== next;
    // Evita que o toque de pular aceite sozinho o botão da tela seguinte.
    lockedUntil = performance.now() + 450;
    controls.clear();
    if (next === 'playing' || next === 'menu') loop.start();
    else loop.stop();
    fit();
    if (next !== 'playing' && next !== 'loading') PANELS[next].querySelector('.primary').focus({ preventScroll: true });
    else document.activeElement?.blur?.();
    // No celular o menu pode rolar a página; a partida sempre começa com o palco inteiro.
    if (next === 'playing') scrollTo(0, 0);
}

const unlocked = action => () => { if (performance.now() >= lockedUntil) action(); };

function begin(saved = null) {
    if (saved) mode = saved.mode;
    game = new Game(mode, saved);
    live = true;
    hudCache.fill(null);
    persist();
    show('playing');
    note(saved ? 'Expedição retomada' : 'Boa sorte!');
}

function persist() {
    if (live && game.state === 'playing') store.write(SAVE, game.save());
}

function pause() {
    if (screen !== 'playing') return;
    persist();
    show('pause');
    drawMap();
}

function toMenu() {
    persist();
    live = false;
    game = new Game(mode);
    refreshMenu();
    show('menu');
}

function refreshMenu() {
    for (const button of document.querySelectorAll('[data-mode]')) {
        const chosen = button.dataset.mode === mode;
        button.setAttribute('aria-checked', String(chosen));
        button.tabIndex = chosen ? 0 : -1;
    }
    const best = store.read(BEST, {})[mode] || 0;
    $('best').textContent = number.format(best);
    $('best').parentElement.hidden = !best;
    const saved = readSave();
    const resume = $('resumeSaveBtn'), start = $('startBtn');
    resume.hidden = !saved;
    if (saved) {
        let count = 0;
        for (let bits = saved.found; bits; bits &= bits - 1) count++;
        resume.textContent = `Continuar: ${count}/32 tesouros, ${clock(saved.time)}`;
    }
    start.disabled = false;
    start.textContent = saved ? 'Nova expedição' : 'Começar expedição';
}

const RANKS = [
    [114000, 'Partida perfeita'], [100000, 'Lenda da selva'], [60000, 'Guia de expedição'],
    [20000, 'Clube dos Exploradores'], [0, 'Aprendiz de trilha']
];
const ENDINGS = {
    complete: ['Os 32 tesouros são seus', 'Você deu conta da selva inteira antes do anoitecer.'],
    time: ['Anoiteceu na selva', 'O tempo acabou. Os túneis encurtam a volta na próxima.'],
    lives: ['A selva venceu desta vez', 'Observe o ritmo de cada perigo antes de atravessar.']
};

function finish() {
    live = false;
    store.clear(SAVE);
    const best = store.read(BEST, {});
    const record = game.score > (best[mode] || 0);
    if (record) store.write(BEST, { ...best, [mode]: game.score });
    const [title, text] = ENDINGS[game.reason];
    $('overTitle').textContent = title;
    $('overText').textContent = text;
    $('overRank').textContent = RANKS.find(([points]) => game.score >= points)[1] + (record ? ' · novo recorde' : '');
    $('overScore').textContent = number.format(game.score);
    $('overTreasures').textContent = `${game.count}/32`;
    $('overRooms').textContent = `${seen()}/${ROOMS}`;
    show('over');
}

const seen = () => game.visited.reduce((sum, value) => sum + value, 0);

/* --- Painel -------------------------------------------------------------- */
const hudCache = new Array(5).fill(null);
const HAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 15c3 2.500 7 3.500 11 3.500s8-1 11-3.500c-1.500-.8-3-1-4.500-1C18 9 16.500 6 14.500 6c-1 0-1.500.8-2.500.8S10.500 6 9.500 6C7.500 6 6 9 5.500 14c-1.500 0-3 .2-4.500 1z"/></svg>';

const clock = frames => {
    const total = Math.ceil(frames / 60);
    return `${total / 60 | 0}:${String(total % 60).padStart(2, '0')}`;
};

function put(slot, value, write) {
    if (hudCache[slot] === value) return;
    hudCache[slot] = value;
    write(value);
}

function updateHud() {
    put(0, game.score, value => { $('score').textContent = number.format(value); });
    put(1, game.count, value => { $('treasures').textContent = value; });
    put(2, Math.ceil(game.time / 60), value => {
        $('time').textContent = clock(game.time);
        $('time').classList.toggle('late', value <= 60);
        if (value <= 10 && value > 0 && screen === 'playing') audio?.tone({ freq: 880, duration: .05, gain: .06, type: 'triangle' });
    });
    put(3, game.lives, value => {
        $('lives').innerHTML = HAT.repeat(value);
        $('lives').setAttribute('aria-label', value === 1 ? '1 vida' : `${value} vidas`);
    });
    if (!game.rules.compass) return put(4, '', value => { $('compass').textContent = value; });
    put(4, game.room.index * 64 + game.count, () => {
        const side = nearestTreasure(game.room.index, game.found);
        $('compass').textContent = !side ? 'tesouro aqui' : side < 0 ? `◀ tesouro a ${-side}` : `tesouro a ${side} ▶`;
    });
}

let toastTimer = 0;
function note(text, tone = '') {
    const toast = $('toast');
    toast.textContent = text;
    toast.className = `toast show ${tone}`;
    $('announcer').textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.className = 'toast'; }, 1700);
}

/* --- Mapa: as 255 telas em um anel, com a partida no topo ----------------- */
function drawMap() {
    const canvas = $('map'), ctx = canvas.getContext('2d');
    const size = canvas.width, c = size / 2, turn = Math.PI * 2 / ROOMS;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(c, c);
    for (const room of RING) {
        const known = game.visited[room.index];
        const found = room.treasure >= 0 && game.found >>> room.treasureId & 1;
        const here = room === game.room;
        ctx.save();
        ctx.rotate(room.index * turn);
        ctx.fillStyle = known ? '#8fd07a' : 'rgba(214,236,206,.16)';
        ctx.fillRect(-2.1, -c + 34, 4.2, known ? 44 : 26);
        if (known && room.treasure >= 0) {
            ctx.beginPath();
            ctx.arc(0, -c + 96, 7, 0, Math.PI * 2);
            ctx.fillStyle = ctx.strokeStyle = '#ffd25e';
            ctx.lineWidth = 3;
            if (found) ctx.fill();
            else ctx.stroke();
        }
        if (here) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.moveTo(0, -c + 30);
            ctx.lineTo(-12, -c + 6);
            ctx.lineTo(12, -c + 6);
            ctx.fill();
        }
        ctx.restore();
    }
    ctx.restore();
    $('mapSeen').textContent = seen();
}

/* --- Som ----------------------------------------------------------------- */
const SOUNDS = {
    jump: () => audio.tone({ freq: 240, slideTo: 520, duration: .13, gain: .07, type: 'triangle' }),
    land: () => audio.noise({ duration: .07, gain: .05, filter: 420 }),
    fall: () => audio.tone({ freq: 620, slideTo: 120, duration: .5, gain: .09, type: 'triangle' }),
    hurt: () => audio.tone({ freq: 130, slideTo: 80, duration: .09, gain: .08, type: 'square' }),
    wall: () => audio.noise({ duration: .06, gain: .07, filter: 260 }),
    release: () => audio.tone({ freq: 380, slideTo: 240, duration: .12, gain: .05, type: 'triangle' }),
    vine() {
        [392, 523, 440, 587, 494, 392].forEach((freq, i) => audio.tone({
            freq, slideTo: freq * 1.12, duration: .15, delay: i * .12, gain: .06, type: 'sawtooth', attack: .03
        }));
    },
    treasure: () => audio.sequence([523, 659, 784, 1047, 1319], { step: .075, duration: .16, gain: .1, type: 'triangle' }),
    die: () => audio.sequence([392, 330, 262, 196, 147], { step: .13, duration: .2, gain: .1, type: 'triangle' }),
    over: () => audio.sequence([262, 247, 220, 196], { step: .2, duration: .34, gain: .09, type: 'triangle' }),
    complete: () => audio.sequence([523, 659, 784, 659, 784, 1047, 1319, 1568], { step: .12, duration: .3, gain: .1, type: 'triangle' })
};

function ambience() {
    if (seconds < nextBird) return;
    nextBird = seconds + 2.5 + Math.random() * 6;
    if (game.tunnel) return audio?.tone({ freq: 1400, slideTo: 900, duration: .06, gain: .02, type: 'sine', pan: Math.random() * 2 - 1 });
    const night = game.time < game.rules.minutes * 540;
    const base = night ? 4100 : 1700 + Math.random() * 1400, pan = Math.random() * 2 - 1;
    for (let i = 0; i < (night ? 5 : 2 + Math.random() * 3 | 0); i++) {
        audio?.tone({ freq: base, slideTo: base * (night ? 1 : 1.35), duration: night ? .035 : .09, delay: i * (night ? .06 : .13), gain: .014, type: 'sine', pan });
    }
}

const DEATHS = {
    tar: 'O piche engoliu você', water: 'A correnteza levou você', croc: 'O jacaré fechou a boca',
    fire: 'Você se queimou', cobra: 'A cobra deu o bote', scorpion: 'O escorpião picou você'
};

function handle(events) {
    for (const event of events) {
        view.react(event, game);
        if (screen !== 'playing') continue;
        if (audio && !audio.isMuted()) SOUNDS[event]?.();
        if (event === 'treasure') {
            const { name, points } = TREASURES[game.room.treasure];
            note(`${name}: +${number.format(points)}`, 'gold');
            persist();
        } else if (event === 'fall') note('−100 pontos', 'bad');
        else if (event === 'die') {
            note(DEATHS[game.cause], 'bad');
            navigator.vibrate?.(120);
        } else if (event === 'over' || event === 'complete') finish();
    }
    events.length = 0;
}

/* --- Laço ---------------------------------------------------------------- */
function advance(input) {
    const stride = game.stride;
    game.step(input);
    if (screen === 'playing' && game.pose === 'ground' && (stride / 46 | 0) !== (game.stride / 46 | 0) && game.stride) {
        audio?.noise({ duration: .035, gain: game.tunnel ? .035 : .022, filter: game.tunnel ? 900 : 500 });
    }
    if (game.events.length) handle(game.events);
}

function frame(now) {
    const dt = Math.min(.1, (now - before) / 1000 || 0);
    before = now;
    seconds += dt;
    // O menu mostra a primeira tela viva, sem gastar o relógio da partida.
    const input = screen === 'playing' ? held : 0;
    debt = Math.min(6, debt + dt * 60);
    for (; debt >= 1; debt--) advance(input);
    if (screen === 'playing') {
        updateHud();
        ambience();
    }
    view.draw(game, debt, seconds, dt);
    if (++steps % 6 === 0) view.prepare(game);
}

const loop = window.LabRuntime.createLoop(frame);

/* --- Comandos ------------------------------------------------------------ */
const BITS = { left: LEFT, right: RIGHT, up: UP, down: DOWN, jump: JUMP };
const buttons = Object.fromEntries(Object.keys(BITS).map(action => [action, $(`${action}Btn`)]));
const controls = window.LabControls.sources((action, down) => {
    held = down ? held | BITS[action] : held & ~BITS[action];
    buttons[action].classList.toggle('is-active', down);
});

const KEYS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down', Space: 'jump', KeyK: 'jump'
};

function togglePause() {
    if (screen === 'playing') pause();
    else if (screen === 'pause') show('playing');
}

addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyP' || event.code === 'Escape') {
        if (!event.repeat) togglePause();
        return;
    }
    const action = KEYS[event.code];
    if (!action || screen !== 'playing') return;
    event.preventDefault();
    if (!event.repeat) controls.set(action, event.code, true);
});
addEventListener('keyup', event => {
    const action = KEYS[event.code];
    if (action) controls.set(action, event.code, false);
});

/* Direcional: o polegar desliza entre as setas sem levantar. Cada dedo guarda a
   seta em que está; soltar um dedo não solta o outro. */
const pad = $('pad'), fingers = new Map();
function arrow(event) {
    const box = pad.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
    if (Math.abs(x) < 10 && Math.abs(y) < 10) return null;
    return Math.abs(y) > Math.abs(x) * 1.25 ? (y < 0 ? 'up' : 'down') : x < 0 ? 'left' : 'right';
}
function move(id, action) {
    const old = fingers.get(id);
    if (old === action) return;
    if (action) controls.set(action, `finger${id}`, true);
    if (old) controls.set(old, `finger${id}`, false);
    if (action) fingers.set(id, action);
    else fingers.delete(id);
}
pad.addEventListener('pointerdown', event => {
    if (event.button) return;
    event.preventDefault();
    try { pad.setPointerCapture(event.pointerId); } catch { /* toque já encerrado */ }
    move(event.pointerId, event.target.closest('button')?.dataset.action ?? arrow(event));
});
pad.addEventListener('pointermove', event => {
    if (!fingers.has(event.pointerId)) return;
    const action = arrow(event);
    if (action) move(event.pointerId, action);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, event => move(event.pointerId, null));
pad.addEventListener('contextmenu', event => event.preventDefault());
window.LabControls.hold(buttons.jump, down => controls.set('jump', 'touch', down));

window.LabControls.pad({ left: 14, right: 15, up: 12, down: 13, jump: 0, pause: 9 }, (action, down) => {
    if (action === 'pause') {
        if (down) togglePause();
    } else if (screen === 'playing') controls.set(action, 'pad', down);
    else if (down && action === 'jump' && screen !== 'loading') unlocked(() => PANELS[screen].querySelector('.primary').click())();
});

function release() {
    fingers.clear();
    controls.clear();
}
addEventListener('blur', release);
window.LabVisibility.whenHidden(() => {
    release();
    pause();
});
addEventListener('pagehide', persist);

/* --- Botões -------------------------------------------------------------- */
$('startBtn').addEventListener('click', () => begin());
$('resumeSaveBtn').addEventListener('click', () => begin(readSave()));
$('pauseBtn').addEventListener('click', pause);
$('resumeBtn').addEventListener('click', () => show('playing'));
$('quitBtn').addEventListener('click', toMenu);
$('restartBtn').addEventListener('click', unlocked(() => begin()));
$('menuBtn').addEventListener('click', unlocked(toMenu));

const choices = [...document.querySelectorAll('[data-mode]')];
function choose(button) {
    mode = button.dataset.mode;
    store.write(MODE, mode);
    game = new Game(mode);
    refreshMenu();
}
choices.forEach((button, i) => {
    button.addEventListener('click', () => choose(button));
    button.addEventListener('keydown', event => {
        if (!event.key.startsWith('Arrow')) return;
        event.preventDefault();
        const other = choices[(i + 1) % choices.length];
        choose(other);
        other.focus();
    });
});

audio?.configure({ storageKey: 'jungleRunMuted', volume: .5 });
audio?.mountToggle('[data-lab-header] .header-actions');

view.attach(stage);
function fit() {
    if (view.resize() && screen !== 'loading') view.draw(game, 0, seconds, 0);
}
new ResizeObserver(fit).observe(stage);

view.ready.then(() => {
    refreshMenu();
    show('menu');
}, () => {
    $('startBtn').textContent = 'Recarregar a página';
    $('startBtn').disabled = false;
    $('startBtn').addEventListener('click', event => {
        event.stopImmediatePropagation();
        location.reload();
    }, { capture: true });
});

if (new URLSearchParams(location.search).has('debug')) {
    window.__lab = {
        get game() { return game; },
        get screen() { return screen; },
        view, loop, begin,
        advance(count = 1) {
            for (let i = 0; i < count && screen === 'playing'; i++) advance(held);
        }
    };
}
