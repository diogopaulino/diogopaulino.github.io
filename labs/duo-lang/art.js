/*
 * Imagens do lab. As palavras usam o Fluent Emoji 3D (Microsoft, MIT), com o código do emoji
 * no nome do arquivo; as cidades são renders próprios e o mascote, o pássaro Toco, sai de tools/toco.py.
 */
import { audio } from './audio.js';

const source = (name) => `assets/words/${name}.webp`;

export const art = (name, cls = '') => `<img class="art ${cls}" src="${source(name)}" width="88" height="88" alt="" draggable="false">`;

/** Baixa as figuras antes da primeira questão, para nenhuma aparecer em branco. */
const ready = new Map();
export function preload(names) {
    for (const src of new Set(names.filter(Boolean).map(source))) {
        if (!ready.has(src)) ready.set(src, Object.assign(new Image(), { src }));
    }
}

const UI = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    next: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    check: '<path d="M5 13l5 5L20 7"/>',
    lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="9" rx="2.5" fill="currentColor"/>',
    speaker: '<path d="M4 10v4h3l5 4V6L7 10z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4 10v4h3l5 4V6L7 10z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11.500a6.5 6.5 0 0 0 13 0M12 18v3"/>',
    chat: '<path d="M12 4c5 0 9 3 9 7.500S17 19 12 19c-1 0-2-.1-3-.4L4 21l1-4.300c-1.3-1.3-2-3-2-5.200C3 7 7 4 12 4z" fill="currentColor"/>',
    burst: '<circle cx="9" cy="14" r="6" fill="currentColor"/><circle cx="17.5" cy="7" r="3.5" fill="currentColor"/><path d="M18 15v0M20.5 18.500v0"/>',
    review: '<path d="M20 11a8 8 0 0 0-14.5-3.500L3 10M4 13a8 8 0 0 0 14.5 3.500L21 14M3 5v5h5M21 19v-5h-5"/>',
    tune: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4v2a4 4 0 0 0 3.5 4M17 5h3v2a4 4 0 0 1-3.5 4"/>',
    book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.800c.6.5 1 1.200 1 2V16h5.200v-.2c0-.8.4-1.500 1-2A6 6 0 0 0 12 3z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5z" fill="currentColor"/><path d="M6 11.500V16c2 2 10 2 12 0v-4.500M22 9v6"/>',
    flame: '<path fill="#f0731f" stroke="none" d="M12 1c3 8 8 8.5 8 14.500A8 8 0 0 1 12 23a8 8 0 0 1-8-7.500c0-4 2.5-6 4-8.5.3 2.5 1 3.5 2 4C11.5 9 12.5 5 12 1z"/><path fill="#ffd25e" stroke="none" d="M12 12c1 3 4 3.5 4 6.500a4 4 0 0 1-8 0c0-2.5 3-3.5 4-6.500z"/>',
    heart: '<path fill="currentColor" stroke="none" d="M12 21C5 16 2 12.5 2 8.500A5.3 5.3 0 0 1 7.5 3C9.5 3 11 4 12 5.5 13 4 14.5 3 16.5 3A5.3 5.3 0 0 1 22 8.500c0 4-3 7.5-10 12.500z"/>',
    star: '<path fill="currentColor" stroke="none" d="M12 1.500l3.2 6.7 7.3 1-5.3 5.1 1.3 7.300L12 18l-6.5 3.6 1.3-7.300L1.5 9.200l7.3-1z"/>'
};
export const icon = (name, size = 22) => `<svg class="ui" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${UI[name]}</svg>`;

export const place = (code) => `<img class="place" src="assets/city/${code}.webp" width="280" height="280" alt="" decoding="async" draggable="false">`;

/** Toco: um render por humor, empilhados; o CSS mostra o de data-mood. */
const MOODS = ['idle', 'blink', 'happy', 'think', 'sad', 'cool'];
export const mascot = (mood = 'idle', all = false) => `<span class="toco" data-mood="${mood}" aria-hidden="true">${(all ? MOODS : [mood]).map((m) => `<img class="toco-${m}" src="assets/toco/${m}.webp" width="512" height="512" alt="" draggable="false">`).join('')}</span>`;

/** Toque no Toco: um pulo e um humor de surpresa; depois ele volta ao que estava fazendo. */
let poked = 0;
export function poke(el) {
    const { mood } = el.dataset;
    const next = ['happy', 'cool', 'think'].filter((m) => m !== mood)[poked++ % 2];
    audio.pop(poked % 6);
    el.classList.remove('hop', 'shiver');
    void el.getBoundingClientRect();
    el.classList.add('hop');
    if (!el.querySelector(`.toco-${next}`)) return;
    el.dataset.mood = next;
    setTimeout(() => { if (el.dataset.mood === next) el.dataset.mood = mood; }, 1100);
}

export function setMood(root, mood) {
    root?.querySelectorAll('.toco').forEach((el) => {
        el.dataset.mood = mood;
        el.classList.remove('hop', 'shiver');
        if (mood === 'happy' || mood === 'sad') {
            void el.getBoundingClientRect();
            el.classList.add(mood === 'sad' ? 'shiver' : 'hop');
        }
    });
}
