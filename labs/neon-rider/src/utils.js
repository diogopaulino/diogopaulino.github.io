import { detectSoftwareGL } from '../../shared/gfx/capabilities.js';
/** Utilitários numéricos, detecção de dispositivo e sorteio determinístico. */

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));

export function mulberry32(seed) {
    let a = seed | 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function formatKm(meters) {
    if (meters < 1000) return `${Math.floor(meters)} m`;
    return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
}

/** m:ss, ou m:ss,d com `tenths` (cronômetro de corrida). */
export function formatTime(seconds, tenths = false) {
    const total = Math.max(0, seconds);
    const s = Math.floor(total);
    const base = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return tenths ? `${base},${Math.floor((total - s) * 10)}` : base;
}

export function detectMobile() {
    if (typeof navigator === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 760;
    return Boolean(coarse && narrow) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export { detectSoftwareGL };
