// Gráfico do editor de IR: frequência (com equalizador arrastável), impulso e cascata.

import { Biquad } from '../dsp/base.js';
import { curve, waterfall } from '../ir/tools.js';
import { BANDS } from '../ir/project.js';
import { pt } from './dom.js';

const LO = 20, HI = 20000, POINTS = 260, COLORS = ['#ffb454', '#5cc8ff', '#c792ff', '#7ee787'];
export const NAMES = ['Corta grave', 'Grave', 'Médio', 'Médio-agudo', 'Agudo', 'Corta agudo'];
export const LAYER_COLORS = COLORS;

export function createGraph({ canvas, changed, done, analyser }) {
    const g = canvas.getContext('2d');
    let W = 0, H = 0, view = 'freq', data = null, bands = [], pick = -1, hot = -1, hover = null, fall = null, spec = null, visible = false;
    const X = f => 38 + (W - 46) * Math.log(f / LO) / Math.log(HI / LO), F = x => LO * Math.pow(HI / LO, (x - 38) / (W - 46));
    let top = 12, bottom = -48;
    const Y = d => 10 + (H - 32) * (top - d) / (top - bottom), D = y => top - (y - 10) / (H - 32) * (top - bottom);
    const isCut = b => b.type === 'hp' || b.type === 'lp';
    const eqY = b => isCut(b) ? Y(-6) : Y(b.gain);

    function set(next) {
        const { left, right, fs } = next.ir, shape = x => { const c = curve(x, fs, { points: POINTS, lo: LO, hi: HI, octave: 1 / 14 }); return c; };
        const main = shape(left);
        const span = main.slice(Math.round(POINTS * .25), Math.round(POINTS * .8)), mean = span.reduce((a, b) => a + b, 0) / span.length;
        data = { ir: next.ir, main, right: right && shape(right), mean, layers: next.layers.map(l => ({ c: shape(l.x), color: l.color, dim: l.dim })), ref: next.ref && shape(next.ref.left) };
        bands = next.bands; fall = null; draw();
    }
    const size = () => { const r = canvas.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return; W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(); };
    new ResizeObserver(size).observe(canvas);

    function frame() {
        g.font = '600 10px Barlow, sans-serif'; g.lineWidth = 1;
        for (const f of [20, 30, 40, 50, 60, 80, 100, 200, 300, 400, 500, 600, 800, 1000, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 20000]) {
            const main = [100, 1000, 10000].includes(f), x = X(f);
            g.strokeStyle = main ? '#ffffff26' : '#ffffff0d'; g.beginPath(); g.moveTo(x, 10); g.lineTo(x, H - 22); g.stroke();
            if ([50, 100, 200, 500, 1000, 2000, 5000, 10000].includes(f)) { g.fillStyle = '#a5abb5'; g.textAlign = 'center'; g.fillText(f >= 1000 ? `${f / 1000}k` : f, x, H - 7); }
        }
        for (let d = -48; d <= 12; d += 12) { g.strokeStyle = d ? '#ffffff10' : '#ffffff38'; g.beginPath(); g.moveTo(38, Y(d)); g.lineTo(W - 8, Y(d)); g.stroke(); g.fillStyle = '#a5abb5'; g.textAlign = 'right'; g.fillText(d > 0 ? `+${d}` : String(d).replace('-', '−'), 32, Y(d) + 3); }
    }
    const trace = c => { g.beginPath(); for (let i = 0; i < POINTS; i++) { const x = 38 + (W - 46) * i / (POINTS - 1), y = Math.min(H - 20, Y(c[i] - data.mean)); if (i) g.lineTo(x, y); else g.moveTo(x, y); } };
    function drawFreq() {
        frame();
        g.save(); g.beginPath(); g.rect(38, 4, W - 46, H - 26); g.clip();
        if (spec) { g.fillStyle = '#ffffff12'; g.beginPath(); g.moveTo(38, H); for (let i = 0; i < 120; i++) g.lineTo(38 + (W - 46) * i / 119, Y(spec[i])); g.lineTo(W, H); g.fill(); }
        for (const l of data.layers) { g.strokeStyle = l.color + (l.dim ? '38' : '80'); g.lineWidth = 1.2; trace(l.c); g.stroke(); }
        if (data.ref) { g.strokeStyle = '#ffffff70'; g.setLineDash([4, 4]); trace(data.ref); g.stroke(); g.setLineDash([]); }
        if (data.right) { g.strokeStyle = '#fff3d680'; g.lineWidth = 1.4; trace(data.right); g.stroke(); }
        const fill = g.createLinearGradient(0, 0, 0, H); fill.addColorStop(0, '#ffb45440'); fill.addColorStop(1, '#ffb45400');
        g.strokeStyle = '#fff3d6'; g.lineWidth = 2.2; trace(data.main); g.stroke(); g.lineTo(W - 8, H); g.lineTo(38, H); g.fillStyle = fill; g.fill();
        // Curva do equalizador e seus pontos.
        const on = bands.filter(b => b.on && (isCut(b) || Math.abs(b.gain) > .05));
        if (on.length) {
            const { fs } = data.ir, filters = on.map(b => new Biquad().set(b.type, b.freq, b.q, b.gain, fs));
            g.strokeStyle = '#5cc8ff'; g.lineWidth = 1.6; g.beginPath();
            for (let i = 0; i <= 160; i++) { const f = LO * Math.pow(HI / LO, i / 160), y = Y(filters.reduce((a, q) => a + q.gain(f, fs), 0)); if (i) g.lineTo(X(f), y); else g.moveTo(X(f), y); }
            g.stroke();
        }
        g.restore();
        bands.forEach((b, i) => {
            const x = X(b.freq), y = eqY(b), big = i === pick || i === hot;
            g.beginPath(); g.arc(x, y, big ? 11 : 9, 0, 7); g.fillStyle = b.on ? (i === pick ? '#5cc8ff' : '#17384a') : '#1c1f24'; g.fill(); g.strokeStyle = b.on ? '#5cc8ff' : '#6b727d'; g.lineWidth = 1.6; g.stroke();
            g.fillStyle = b.on ? (i === pick ? '#04202e' : '#d5f0ff') : '#99a0ab'; g.font = '700 10px Barlow, sans-serif'; g.textAlign = 'center'; g.fillText(i + 1, x, y + 3.5);
        });
        if (hover && hot < 0) { const f = F(hover[0]), i = Math.round((POINTS - 1) * Math.log(f / LO) / Math.log(HI / LO)); if (i >= 0 && i < POINTS) tag(hover[0], `${f < 1000 ? Math.round(f) + ' Hz' : pt(f / 1000, 2) + ' kHz'} · ${pt(data.main[i] - data.mean)} dB`); }
    }
    function tag(x, text) { g.font = '600 11px Barlow, sans-serif'; const w = g.measureText(text).width + 14, left = Math.min(W - w - 8, Math.max(40, x - w / 2)); g.fillStyle = '#0b0c0fe6'; g.beginPath(); g.roundRect(left, 12, w, 20, 5); g.fill(); g.fillStyle = '#fff3d6'; g.textAlign = 'left'; g.fillText(text, left + 7, 26); g.strokeStyle = '#fff3d640'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 34); g.lineTo(x, H - 22); g.stroke(); }
    function drawTime() {
        const { left, right, fs } = data.ir, n = left.length, ms = n / fs * 1000, step = [1, 2, 5, 10, 20, 50, 100].find(s => ms / s < 9), mid = (H - 22) / 2 + 4;
        let top_ = 1e-9; for (const v of left) top_ = Math.max(top_, Math.abs(v));
        const px = t => 14 + (W - 28) * Math.pow(t / ms, .6);
        g.font = '600 10px Barlow, sans-serif';
        for (let t = 0; t <= ms; t += step) { g.strokeStyle = '#ffffff14'; g.lineWidth = 1; g.beginPath(); g.moveTo(px(t), 8); g.lineTo(px(t), H - 22); g.stroke(); g.fillStyle = '#a5abb5'; g.textAlign = 'center'; g.fillText(`${t} ms`, Math.max(16, Math.min(W - 18, px(t))), H - 7); }
        g.strokeStyle = '#ffffff30'; g.beginPath(); g.moveTo(14, mid); g.lineTo(W - 14, mid); g.stroke();
        // Escala comprimida: a cauda fica visível sem esconder o ataque.
        const y = v => mid - Math.sign(v) * Math.pow(Math.abs(v) / top_, .55) * (mid - 12);
        for (const [x, color] of [[right, '#5cc8ffb0'], [left, '#fff3d6']]) {
            if (!x) continue;
            g.strokeStyle = color; g.lineWidth = 1.4; g.beginPath(); g.moveTo(14, mid);
            for (let c = 0; c < W - 28; c++) { const a = Math.floor(n * Math.pow(c / (W - 28), 1 / .6)), b = Math.max(a + 1, Math.floor(n * Math.pow((c + 1) / (W - 28), 1 / .6))); let hi = -9, lo = 9; for (let i = a; i < b && i < n; i++) { hi = Math.max(hi, x[i]); lo = Math.min(lo, x[i]); } if (hi > -9) { g.lineTo(14 + c, y(hi)); g.lineTo(14 + c, y(lo)); } }
            g.stroke();
        }
    }
    function drawFall() {
        fall ||= waterfall(data.ir.left, data.ir.fs);
        const rows = fall.length, n = fall[0].length, dx = Math.min(3.4, W * .22 / rows), dy = (H * .42) / rows, w = W - 26 - dx * rows, h = H * .5;
        g.font = '600 10px Barlow, sans-serif';
        for (let r = 0; r < rows; r++) {
            const back = rows - 1 - r, ox = 12 + dx * back, oy = H - 24 - dy * back, c = fall[back], hue = 38 + back / rows * 170;
            g.beginPath(); g.moveTo(ox, oy);
            for (let i = 0; i < n; i++) g.lineTo(ox + w * i / (n - 1), oy - Math.max(0, (c[i] - data.mean + 40) / 52) * h);
            g.lineTo(ox + w, oy); g.closePath(); g.fillStyle = '#0d0e12'; g.fill(); g.strokeStyle = `hsl(${hue} 90% ${72 - back}%)`; g.lineWidth = 1.2; g.stroke();
        }
        g.fillStyle = '#a5abb5'; g.textAlign = 'center';
        for (const f of [100, 200, 500, 1000, 2000, 5000]) g.fillText(f >= 1000 ? `${f / 1000}k` : f, 12 + w * Math.log(f / 60) / Math.log(10000 / 60), H - 7);
        g.textAlign = 'right'; g.fillText('0 ms', W - 10 - dx * rows + 22, H - 26); g.fillText(`${Math.round(rows * .7)} ms`, W - 6, H - 28 - dy * rows);
    }
    function draw() { if (!W || !data) return; g.clearRect(0, 0, W, H); ({ freq: drawFreq, tempo: drawTime, cascata: drawFall })[view](); }

    // Espectro do que está soando, atrás da curva.
    let bins = null, running = false;
    const follow = () => { if (!running) { running = true; requestAnimationFrame(live); } };
    function live() {
        running = false;
        const a = analyser();
        if (!visible || view !== 'freq') { if (spec) { spec = null; draw(); } return; }
        follow();
        if (!a) return;
        bins ||= new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(bins);
        const next = new Float32Array(120); let loud = -200;
        for (let i = 0; i < 120; i++) { const f0 = LO * Math.pow(HI / LO, i / 120), f1 = LO * Math.pow(HI / LO, (i + 1) / 120); let m = -200; for (let b = Math.floor(f0 / a.context.sampleRate * 4096); b <= Math.ceil(f1 / a.context.sampleRate * 4096); b++) m = Math.max(m, bins[b] ?? -200); next[i] = m + 26; loud = Math.max(loud, m); }
        if (loud < -90 && !spec) return;
        spec = loud < -90 ? null : next; draw();
    }

    const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const near = ([x, y]) => { let best = -1, d = 26; bands.forEach((b, i) => { const q = Math.hypot(X(b.freq) - x, eqY(b) - y); if (q < d) { d = q; best = i; } }); return best; };
    let held = false;
    canvas.addEventListener('pointerdown', e => {
        if (view !== 'freq') return;
        const p = local(e), i = near(p);
        if (i < 0) return;
        e.preventDefault(); canvas.setPointerCapture(e.pointerId); pick = i; held = true; changed(pick, false); draw();
    });
    canvas.addEventListener('pointermove', e => {
        const p = local(e);
        if (held) { const b = bands[pick]; b.on = true; b.freq = Math.round(Math.min(18000, Math.max(25, F(p[0])))); if (!isCut(b)) b.gain = Math.round(Math.max(-18, Math.min(18, D(p[1]))) * 2) / 2; changed(pick, true); draw(); return; }
        hover = e.pointerType === 'mouse' ? p : null; hot = view === 'freq' ? near(p) : -1; canvas.style.cursor = hot < 0 ? 'default' : 'grab'; draw();
    });
    const up = () => { if (held) { held = false; done(); } };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { hover = null; hot = -1; draw(); });
    canvas.addEventListener('dblclick', e => { const i = near(local(e)); if (i < 0) return; Object.assign(bands[i], structuredClone(BANDS[i])); changed(i, true); done(); });
    canvas.addEventListener('wheel', e => { const i = near(local(e)); if (i < 0 || view !== 'freq') return; e.preventDefault(); const b = bands[i]; b.q = Math.min(8, Math.max(.3, b.q * (e.deltaY < 0 ? 1.12 : .89))); pick = i; changed(i, true); done(); }, { passive: false });
    return { set, view: v => { view = v; draw(); follow(); }, pick: i => { pick = i; draw(); }, visible: v => { visible = v; if (v) { size(); follow(); } } };
}
