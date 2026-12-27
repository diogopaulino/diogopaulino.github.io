/** Utilitários de desenho das telas de TV (640×480). */
import { FONT5, plot, measure } from './bitfont.js?v=1';

export const W = 640, H = 480;
export const TAU = Math.PI * 2;

export const F = {
    sans: 'Arial, Helvetica, "Liberation Sans", sans-serif',
    cond: '"Arial Narrow", "Liberation Sans Narrow", "Roboto Condensed", sans-serif-condensed, "Helvetica Neue", Arial, sans-serif',
    heavy: 'Impact, Haettenschweiler, "Liberation Sans Narrow", "Arial Narrow", "Roboto Condensed", sans-serif-condensed, sans-serif',
    serif: 'Georgia, "Times New Roman", "Liberation Serif", serif',
    mono: '"Courier New", "Liberation Mono", monospace'
};

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
export const back = t => { t = clamp(t) - 1; return 1 + t * t * (2.7 * t + 1.7); };
export const mod = (a, n) => ((a % n) + n) % n;
export const pad2 = n => String(Math.floor(n)).padStart(2, '0');

export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
}

/** Camada pintada uma única vez. */
export function layer(w, h, paint) {
    const c = makeCanvas(w, h);
    paint(c.getContext('2d'), w, h);
    return c;
}

export function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
}

export function poly(g, pts) {
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
}

export function quad(g, x1, y1, x2, y2, x3, y3, x4, y4) {
    g.beginPath();
    g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4);
    g.closePath(); g.fill();
}

export function ell(g, x, y, rx, ry = rx, rot = 0) {
    g.beginPath();
    g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
}

export function vgrad(g, y0, y1, ...stops) {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
}
export function hgrad(g, x0, x1, ...stops) {
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
}
export function rgrad(g, x, y, r0, r1, ...stops) {
    const gr = g.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
}

// Sem Impact no sistema (Android, Linux), a reserva condensada precisa do peso máximo para encorpar.
let heavyWeight = null;
function weightOf(g) {
    if (!heavyWeight) {
        g.font = '40px monospace'; const a = g.measureText('MWil').width;
        g.font = '40px Impact, monospace'; heavyWeight = Math.abs(g.measureText('MWil').width - a) > 0.5 ? 'normal' : '900';
    }
    return heavyWeight;
}

/** Texto com contorno opcional; `max` limita a largura quando a fonte do sistema é mais larga. */
export function text(g, str, x, y, { size = 20, font = F.sans, weight = 'bold', italic = false, fill = '#fff', stroke = null, lw = 4, align = 'left', base = 'alphabetic', max } = {}) {
    if (font === F.heavy) weight = weightOf(g);
    g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${font}`;
    g.textAlign = align; g.textBaseline = base;
    if (stroke) {
        g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = stroke;
        max ? g.strokeText(str, x, y, max) : g.strokeText(str, x, y);
    }
    g.fillStyle = fill;
    max ? g.fillText(str, x, y, max) : g.fillText(str, x, y);
}

/** Halo radial pré-renderizado, para somar com `lighter`. */
const glows = new Map();
export function glow(color) {
    let c = glows.get(color);
    if (!c) {
        c = layer(64, 64, g => {
            const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
            gr.addColorStop(0, color); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
            g.globalAlpha = 0.35; g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
            const g2 = g.createRadialGradient(32, 32, 0, 32, 32, 14);
            g2.addColorStop(0, '#fff'); g2.addColorStop(0.35, color); g2.addColorStop(1, 'rgba(0,0,0,0)');
            g.globalAlpha = 0.9; g.fillStyle = g2; g.fillRect(0, 0, 64, 64);
        });
        // Transparência por luminância: evita halo escuro fora do modo aditivo.
        glows.set(color, c);
    }
    return c;
}
export function addGlow(g, color, x, y, r, a = 1) {
    g.globalAlpha = clamp(a);
    g.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
}

/** Chuvisco: 5 azulejos sorteados uma vez e reposicionados a cada quadro. */
let noiseTiles = null;
export function noise(g, alpha = 1, mode = 'source-over', zoom = 1.7) {
    if (!noiseTiles) {
        const rnd = rng(77);
        noiseTiles = Array.from({ length: 5 }, () => layer(400, 300, n => {
            const im = n.createImageData(400, 300), d = im.data;
            for (let i = 0; i < d.length; i += 4) {
                // Metade do valor vem do vizinho: grão alongado na horizontal, como no sinal real.
                const prev = i % 1600 ? d[i - 4] : 0;
                const v = clamp((rnd() ** 1.6 * 255 * 0.75 + prev * 0.35), 0, 255);
                d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
            }
            n.putImageData(im, 0, 0);
        }));
    }
    const t = noiseTiles[(Math.random() * 5) | 0];
    const w = 400 * zoom, h = 300 * zoom;
    g.save();
    g.globalAlpha = alpha; g.globalCompositeOperation = mode;
    const ox = -Math.random() * w, oy = -Math.random() * h;
    for (let y = oy; y < H; y += h) for (let x = ox; x < W; x += w) g.drawImage(t, x, y, w, h);
    g.restore();
}

/** Texto bitmap ampliado, com sombra dura: o OSD das TVs da época. */
export function osd(g, str, x, y, { scale = 4, color = '#35ff5a', shadow = 'rgba(0,30,0,.75)', align = 'left' } = {}) {
    if (align === 'right') x -= measure(FONT5, str) * scale;
    else if (align === 'center') x -= measure(FONT5, str) * scale / 2;
    x = Math.round(x);
    if (shadow) { g.fillStyle = shadow; plot(FONT5, str, 0, 0, (px, py) => g.fillRect(x + px * scale + 2, y + py * scale + 2, scale, scale)); }
    g.fillStyle = color;
    plot(FONT5, str, 0, 0, (px, py) => g.fillRect(x + px * scale, y + py * scale, scale, scale));
}

export const store = {
    get(k, d) { try { const v = localStorage.getItem('beige-box:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('beige-box:' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } }
};

export function fmtTime(s) {
    if (s == null || !isFinite(s)) return "-'--\"--";
    return `${Math.floor(s / 60)}'${pad2(s % 60)}"${pad2((s * 100) % 100)}`;
}
