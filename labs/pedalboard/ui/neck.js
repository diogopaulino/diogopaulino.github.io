// Braço do instrumento: toque uma casa, arraste para o lado para escorregar, para
// cima ou para baixo para levantar a corda (bend). Passar o dedo pelas cordas, na
// faixa da direita, toca o acorde escolhido.

import { TUNINGS } from '../dsp/sampler.js';
import { noteName } from './chords.js';
import { el } from './dom.js';

const WOOD = { guitarra: ['#3b2216', '#2a170e'], baixo: ['#33201a', '#22130e'], violao: ['#2d1c14', '#1d110b'] };
const KEYS = ['zxcvbnm,./', 'asdfghjkl;', 'qwertyuiop', '1234567890'];

export function createNeck({ canvas, state, play, label }) {
    const g = canvas.getContext('2d'), touches = new Map(), ring = new Float32Array(6), lit = new Map();
    let W = 0, H = 0, frets = 12, first = 0, chord = null, queued = false, art = '', force = .8, body = 0;
    const strings = () => TUNINGS[state().kind][state().tuning] || TUNINGS[state().kind].std;
    const lane = () => H / strings().length;
    // Casas ficam mais estreitas em direção ao corpo, como no braço de verdade.
    const place = i => { const k = n => 1 - Math.pow(2, -n / 22); return body * k(i) / k(frets); };
    const at = (x, y) => {
        const n = strings().length, s = n - 1 - Math.min(n - 1, Math.max(0, Math.floor(y / lane())));
        if (x >= body) return { s, strum: true };
        let i = 0; while (i < frets && place(i + 1) < x) i++;
        return { s, f: first + i };
    };
    function size() {
        const r = canvas.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
        if (!r.width) return;
        W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
        body = W - Math.max(64, W * .11); frets = Math.max(5, Math.min(16, Math.round(body / 58))); redraw();
        first = Math.min(first, 20 - frets + 1); label?.(first, frets);
    }
    new ResizeObserver(size).observe(canvas);

    // Só há quadro novo enquanto alguma corda vibra ou algo mudou.
    const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    function draw() {
        queued = false;
        if (!W) return;
        for (let i = 0; i < 6; i++) if (ring[i] > .01) { ring[i] *= .965; redraw(); }
        const open = strings(), n = open.length, h = lane(), [c1, c2] = WOOD[state().kind];
        g.clearRect(0, 0, W, H);
        const wood = g.createLinearGradient(0, 0, 0, H); wood.addColorStop(0, c1); wood.addColorStop(.5, c2); wood.addColorStop(1, c1);
        g.fillStyle = wood; g.fillRect(0, 0, body, H);
        g.globalAlpha = .1; g.strokeStyle = '#000';
        for (let i = 0; i < 46; i++) { const y = (i * 37.7) % H; g.lineWidth = .5 + (i % 3) * .5; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(body * .3, y + 5 * Math.sin(i), body * .6, y - 5 * Math.cos(i * 2), body, y + 3); g.stroke(); }
        g.globalAlpha = 1;
        // Boca ou captadores, onde a mão direita toca.
        const plate = g.createLinearGradient(body, 0, W, 0); plate.addColorStop(0, '#0c0d10'); plate.addColorStop(1, '#1a1c21');
        g.fillStyle = plate; g.fillRect(body, 0, W - body, H);
        g.fillStyle = '#ffffff0a'; for (let s = 0; s < n; s++) { g.beginPath(); g.arc((body + W) / 2, (s + .5) * h, Math.min(5, h * .2), 0, 7); g.fill(); }
        for (let i = 0; i <= frets; i++) {
            const f = first + i, x = place(i);
            if (i) { const m = g.createLinearGradient(x - 3, 0, x + 2, 0); m.addColorStop(0, '#6e6a62'); m.addColorStop(.45, '#efe9db'); m.addColorStop(1, '#55514a'); g.fillStyle = m; g.fillRect(x - 2.5, 0, 3.5, H); }
            if (i < frets) {
                const mid = (place(i) + place(i + 1)) / 2;
                g.fillStyle = '#e9e2cfb8';
                if ([3, 5, 7, 9, 15, 17, 19].includes(f)) { g.beginPath(); g.arc(mid, H / 2, 4.5, 0, 7); g.fill(); }
                if (f === 12) for (const y of [.25, .75]) { g.beginPath(); g.arc(mid, H * y, 4.5, 0, 7); g.fill(); }
                if (f === 0) { g.fillStyle = '#e9e2cf'; g.fillRect(place(1) - 6, 0, 6, H); g.fillStyle = '#0006'; g.fillRect(0, 0, place(1) - 6, H); }
                g.fillStyle = '#ffffff70'; g.font = '600 10px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText(f || 'solta', mid, H - 4);
            }
        }
        const t = performance.now() / 1000;
        for (let s = 0; s < n; s++) {
            const y = (n - 1 - s + .5) * h, thick = n === 4 ? 4.4 - s * .8 : 3.1 - s * .4, nylon = state().bank === 'nylon' && s > 2, a = ring[s];
            const metal = g.createLinearGradient(0, y - thick, 0, y + thick);
            for (const [k, c] of nylon ? [[0, '#fffdf2'], [1, '#b9b19c']] : s < (n === 4 ? 4 : 3) ? [[0, '#f3dfb0'], [.5, '#a88448'], [1, '#4a3416']] : [[0, '#fff'], [.5, '#aeb4bb'], [1, '#4d5258']]) metal.addColorStop(k, c);
            g.strokeStyle = '#0008'; g.lineWidth = thick; g.beginPath(); g.moveTo(0, y + 3); g.lineTo(W, y + 3); g.stroke();
            g.strokeStyle = metal; g.lineWidth = thick;
            g.beginPath(); g.moveTo(0, y);
            if (a > .02) for (let i = 1; i <= 24; i++) g.lineTo(W * i / 24, y + Math.sin(i / 24 * Math.PI) * Math.sin(t * 190 + s) * a * 4.5); else g.lineTo(W, y);
            g.stroke();
            const dot = (f, color, text) => {
                const i = f - first; if (i < 0 || i >= frets) return;
                const x = (place(i) + place(i + 1)) / 2, r = Math.min(13, h * .42);
                g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
                g.fillStyle = '#14100a'; g.font = `700 ${Math.round(r * .95)}px Barlow, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + .5); g.textBaseline = 'alphabetic';
            };
            if (chord && chord[s] >= 0) dot(chord[s], '#ffb454c4', noteName(open[s] + chord[s]));
            if (chord && chord[s] < 0) { g.fillStyle = '#ff7a6b'; g.font = '700 12px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText('×', body + 12, y + 4); }
            if (lit.has(s)) dot(lit.get(s), '#fff3d6', noteName(open[s] + lit.get(s)));
        }
    }

    const velocity = () => Math.min(1, force * (.93 + Math.random() * .12));
    const pluck = (s, f, a = art, v = velocity()) => { play({ type: 'note', s, f, v, art: a }); mark(s, f, v); };
    function mark(s, f, v = .8) { ring[s] = v; if (f === null) lit.delete(s); else lit.set(s, f); redraw(); }
    const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const strum = s => { const f = chord ? chord[s] : 0; if (f >= 0) pluck(s, f); };
    canvas.addEventListener('pointerdown', e => {
        if (e.button) return;
        e.preventDefault(); canvas.focus({ preventScroll: true }); canvas.setPointerCapture(e.pointerId);
        const [x, y] = local(e), hit = at(x, y);
        if (hit.strum) strum(hit.s); else pluck(hit.s, hit.f);
        touches.set(e.pointerId, { ...hit, y, last: hit.s, bend: 0 });
    });
    canvas.addEventListener('pointermove', e => {
        const t = touches.get(e.pointerId); if (!t) return;
        const [x, y] = local(e), hit = at(x, y);
        if (t.strum) { while (t.last !== hit.s) { t.last += Math.sign(hit.s - t.last); strum(t.last); } return; }
        if (hit.f !== undefined && hit.f !== t.f) { t.f = hit.f; play({ type: 'note', s: t.s, f: hit.f, v: .8, art: 'slide' }); mark(t.s, hit.f, .9); }
        const bend = Math.min(3, Math.max(0, (Math.abs(y - t.y) - 7) / Math.max(26, lane()) * 1.6));
        if (Math.abs(bend - t.bend) > .02) { t.bend = bend; play({ type: 'note', s: t.s, bend }); }
    });
    const lift = e => {
        const t = touches.get(e.pointerId); if (!t) return;
        touches.delete(e.pointerId);
        if (t.strum) return;
        if (t.bend) play({ type: 'note', s: t.s, bend: 0 });
        if (![...touches.values()].some(o => o.s === t.s)) { play({ type: 'note', s: t.s, off: true, ms: 160 }); mark(t.s, null, ring[t.s] * .5); }
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, lift);

    // Teclado: cada fileira é uma corda; as setas mudam a posição da mão.
    const held = new Map();
    function key(e, down) {
        const k = e.key.toLowerCase(), row = KEYS.findIndex(r => r.includes(k));
        if (row < 0 || k.length !== 1) return false;
        const n = strings().length, s = n === 4 ? row : row + 1, f = first + KEYS[row].indexOf(k);
        if (down) { if (e.repeat || held.has(k)) return true; held.set(k, [s, f]); pluck(s, f, e.shiftKey ? 'mute' : art); } else if (held.has(k)) {
            held.delete(k);
            const under = [...held.values()].filter(h => h[0] === s).pop();
            if (under) { play({ type: 'note', s, f: under[1], v: .7, art: 'legato' }); mark(s, under[1], .7); } else { play({ type: 'note', s, off: true, ms: 120 }); mark(s, null, ring[s] * .5); }
        }
        return true;
    }
    return {
        key, mark, pluck, size,
        release: () => {
            const strings = new Set([...held.values()].map(([s]) => s));
            for (const touch of touches.values()) if (!touch.strum) strings.add(touch.s);
            for (const s of strings) play({ type: 'note', s, off: true, ms: 120 });
            held.clear(); touches.clear(); lit.clear(); redraw();
        },
        move: d => { first = Math.min(21 - frets, Math.max(0, first + d)); redraw(); label?.(first, frets); },
        chord: c => { chord = c; redraw(); },
        art: a => { art = a; }, force: v => { force = v; }, redraw,
        get frets() { return frets; }, get first() { return first; }
    };
}
