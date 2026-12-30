/*
 * Toco, o mascote. Cada humor é uma imagem pronta (assets/toco) e ela nunca é deformada: o
 * boneco só pula, balança inteiro em volta dos pés e troca de pose. Piscar é a imagem de olhos
 * fechados por cima da outra. Com "reduzir movimento" fica parado e só o humor muda.
 */
import { audio } from './audio.js';
import { calm } from './fx.js';

const SIZE = 512;
const POSES = ['idle', 'blink', 'happy', 'think', 'sad', 'cool'];
const poseOf = (mood) => (mood === 'cheer' ? 'happy' : POSES.includes(mood) ? mood : 'idle');
const url = (pose) => `assets/toco/${pose}.webp`;
const between = (a, b) => a + Math.random() * (b - a);

const picture = (pose, cls = '') => `<img${cls && ` class="${cls}"`} src="${url(pose)}" width="${SIZE}" height="${SIZE}" alt="" draggable="false">`;
export const mascot = (mood = 'idle') => `<span class="toco" data-mood="${mood}" data-pose="${poseOf(mood)}" aria-hidden="true"><span class="toco-body">${picture(poseOf(mood))}</span></span>`;

/** Troca a imagem só depois de pronta, para ele nunca sumir por um quadro. */
function pose(el, name) {
    if (el.dataset.pose === name) return;
    el.dataset.pose = name;
    const next = new Image(SIZE, SIZE);
    next.alt = '';
    next.draggable = false;
    next.src = url(name);
    const swap = () => { if (el.dataset.pose === name) el.querySelector('img:not(.lid)').replaceWith(next); };
    next.decode().then(swap, swap);
}

/* ---------- Movimento ---------- */

const UP = 'cubic-bezier(.2, .6, .4, 1)';
const DOWN = 'cubic-bezier(.6, 0, .8, .4)';
const ACTS = {
    hop: [[{ translate: '0 0', easing: UP }, { translate: '0 -14%', easing: DOWN }, { translate: '0 0' }], 460],
    tilt: [[{ rotate: '0deg' }, { rotate: '6deg', offset: 0.3 }, { rotate: '6deg', offset: 0.7 }, { rotate: '0deg' }], 1200],
    shake: [[0, -3, 3, -2, 1, 0].map((x) => ({ translate: `${x}% 0` })), 460]
};

function act(el, name, options = {}) {
    if (calm()) return;
    const [frames, duration] = ACTS[name];
    el.firstElementChild.animate(frames, { duration, easing: 'ease-in-out', ...options });
}

const still = (el) => el.firstElementChild.getAnimations().forEach((one) => { if (!(one instanceof CSSAnimation)) one.cancel(); });

function enter(el, mood) {
    still(el);
    if (mood === 'happy') { act(el, 'hop'); act(el, 'hop', { delay: 480 }); }
    else if (mood === 'cheer') [0, 480, 960].forEach((delay) => act(el, 'hop', { delay }));
    else if (mood === 'cool') act(el, 'hop');
    else if (mood === 'sad') act(el, 'shake');
    else if (mood === 'think') act(el, 'tilt');
}

/** Parado, de tempos em tempos ele inclina a cabeça, comemora ou acena. */
function idle(el) {
    setTimeout(() => {
        if (!el.isConnected) return;
        const { mood, live } = el.dataset;
        if (!document.hidden && el.checkVisibility() && !el.borrowed) {
            if (mood === 'cheer') act(el, 'hop');
            else if (mood === 'idle' && live === 'show' && Math.random() < 0.5) flash(el, 'happy', 1.7);
            else if (['idle', 'listen', 'cool'].includes(mood)) act(el, 'tilt');
        }
        idle(el);
    }, between(4500, 8000));
}

/* ---------- Uso ---------- */

let ready = false;

/** Põe um Toco vivo no lugar. `show` deixa ele acenar sozinho; `calm` só o contém. */
export function seat(box, mood = 'idle', live = 'calm') {
    box.innerHTML = mascot(mood);
    const el = box.firstElementChild;
    el.dataset.live = live;
    if (!ready) {
        ready = true;
        POSES.forEach((name) => { new Image().src = url(name); });
    }
    if (calm()) return el;
    el.classList.add('live');
    el.firstElementChild.insertAdjacentHTML('beforeend', picture('blink', 'lid'));
    enter(el, mood);
    idle(el);
    return el;
}

function wear(el, mood) {
    clearTimeout(el.borrowed);
    el.borrowed = null;
    el.dataset.mood = mood;
    pose(el, poseOf(mood));
}

export function setMood(root, mood) {
    root?.querySelectorAll('.toco').forEach((el) => {
        const same = el.dataset.mood === mood;
        wear(el, mood);
        if (!same || mood === 'happy' || mood === 'sad') enter(el, mood);
    });
}

/** Veste um humor por alguns segundos, com um pulo, e volta ao que estava fazendo. */
export function flash(el, name, seconds = 1.6) {
    clearTimeout(el.borrowed);
    pose(el, name);
    act(el, 'hop');
    if (name === 'happy') act(el, 'hop', { delay: 480 });
    el.borrowed = setTimeout(() => wear(el, el.dataset.mood), seconds * 1000);
}

/** Toque no Toco: um pulo e um humor de surpresa. */
let poked = 0;
export function poke(el) {
    const next = ['happy', 'cool', 'think'].filter((name) => name !== el.dataset.mood)[poked++ % 2];
    audio.pop(poked % 6);
    flash(el, next);
}
