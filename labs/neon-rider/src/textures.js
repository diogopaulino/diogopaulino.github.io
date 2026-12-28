/**
 * Texturas desenhadas em canvas no carregamento: letreiros, cartazes, ruído e o
 * corredor de luzes que a lataria reflete. Nenhuma marca real.
 */

import * as THREE from 'three';
import { DISTRICTS } from './config.js?v=30';
import { mulberry32 } from './utils.js?v=30';

const DISPLAY = '"Audiowide", "Outfit", sans-serif';
const SANS = '"Outfit", system-ui, sans-serif';
const ROUND = '"Titan One", "Outfit", sans-serif';
const PIXEL = '"Press Start 2P", monospace';

/** Katakana em traços: o néon é um tubo, não uma fonte. Coordenadas em uma grade 10 × 10. */
const KANA = {
    'ラ': [[[2.4, 1.8], [7.6, 1.8]], [[1.6, 4], [8.2, 4], [7.4, 6.6], [5.4, 8.6], [3.4, 9.4]]],
    'ー': [[[1.2, 5.2], [8.8, 5.2]]],
    'メ': [[[7.8, 1.2], [6.2, 5.2], [1.6, 9.2]], [[2.8, 3.4], [7.8, 7.8]]],
    'ン': [[[1.8, 2.2], [4, 3.8]], [[2, 8.8], [5.2, 7.6], [8.6, 3]]],
    'カ': [[[1.4, 3.4], [8.2, 3.4], [7.8, 7.6], [6.8, 9], [5.6, 8.4]], [[4.8, 1], [4.4, 5.4], [1.8, 9.2]]],
    'オ': [[[1.4, 3.6], [8.8, 3.6]], [[6, 1], [6, 9], [4.8, 8.4]], [[5.8, 3.8], [1.6, 8]]],
    'ケ': [[[3.6, 1], [2.8, 3.6], [1.2, 5.6]], [[3, 3.4], [8.8, 3.4]], [[6.4, 3.6], [5.8, 6.8], [3.6, 9.2]]],
    'ホ': [[[1.4, 3.4], [8.6, 3.4]], [[5, 1], [5, 9], [4, 8.4]], [[2.9, 5.2], [1.4, 7.6]], [[7.1, 5.2], [8.6, 7.6]]],
    'テ': [[[2.4, 1.8], [7.6, 1.8]], [[1.2, 4.4], [8.8, 4.4]], [[5.2, 4.6], [4.8, 7], [2.8, 9.2]]],
    'ル': [[[3, 1.6], [2.9, 6], [1.2, 8.8]], [[5.6, 1.4], [5.6, 8.6], [8.9, 5.8]]],
    'バ': [[[3, 3], [2.4, 6], [1, 8.6]], [[6, 3], [7.8, 5.8], [8.6, 8.6]], [[7.2, 1], [7.9, 2.2]], [[8.6, .7], [9.3, 1.9]]],
    'ゲ': [[[3.2, 1.4], [2.4, 3.8], [1, 5.6]], [[2.6, 3.8], [8, 3.8]], [[5.8, 4], [5.2, 7], [3.2, 9.2]], [[7.4, .9], [8, 2]], [[8.8, .6], [9.4, 1.7]]],
    'ム': [[[4.6, 1.2], [2, 8.4], [8, 7.4]], [[6.2, 5], [8.8, 9.2]]]
};

function glowStroke(g, tint, width, path) {
    g.lineCap = g.lineJoin = 'round';
    for (const [w, blur, alpha, c] of [[width * 1.9, width * 4.2, .55, tint], [width * 1.15, width * 1.6, 1, tint], [width * .42, 0, .92, '#fff8f0']]) {
        g.strokeStyle = c;
        g.shadowColor = tint;
        g.shadowBlur = blur;
        g.globalAlpha = alpha;
        g.lineWidth = w;
        g.beginPath();
        path(g);
        g.stroke();
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
}

function neonText(g, text, x, y, size, tint, font = DISPLAY, width = size * .07) {
    g.font = `400 ${size}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const [w, blur, alpha, c] of [[width * 1.8, size * .30, .6, tint], [width, size * .10, 1, tint], [width * .34, 0, .95, '#fff6ee']]) {
        g.strokeStyle = c;
        g.shadowColor = tint;
        g.shadowBlur = blur;
        g.globalAlpha = alpha;
        g.lineWidth = w;
        g.strokeText(text, x, y);
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
}

function fit(g, text, font, max, size, weight = 400) {
    g.font = `${weight} ${size}px ${font}`;
    const w = g.measureText(text).width;
    return w > max ? size * max / w : size;
}

function kana(g, word, x, y, cell, tint, vertical) {
    [...word].forEach((ch, i) => {
        const ox = x + (vertical ? 0 : i * cell), oy = y + (vertical ? i * cell : 0);
        const u = cell / 10;
        for (const line of KANA[ch]) {
            // O traço longo vira de lado na escrita vertical.
            const pts = ch === 'ー' && vertical ? line.map(([a, b]) => [b, a]) : line;
            glowStroke(g, tint, cell * .075, c => pts.forEach(([a, b], k) => c[k ? 'lineTo' : 'moveTo'](ox + a * u, oy + b * u)));
        }
    });
}

const ICONS = {
    taca(g, x, y, s, t) {
        glowStroke(g, t, s * .06, c => { c.moveTo(x - s * .4, y - s * .36); c.lineTo(x + s * .4, y - s * .36); c.lineTo(x, y + s * .06); c.closePath(); c.moveTo(x, y + s * .06); c.lineTo(x, y + s * .42); c.moveTo(x - s * .22, y + s * .43); c.lineTo(x + s * .22, y + s * .43); });
        glowStroke(g, '#ffd23f', s * .05, c => { c.moveTo(x + s * .02, y - s * .12); c.lineTo(x + s * .34, y - s * .56); });
    },
    tigela(g, x, y, s, t) {
        glowStroke(g, t, s * .06, c => { c.moveTo(x - s * .44, y); c.lineTo(x + s * .44, y); c.quadraticCurveTo(x + s * .36, y + s * .40, x + s * .16, y + s * .42); c.lineTo(x - s * .16, y + s * .42); c.quadraticCurveTo(x - s * .36, y + s * .40, x - s * .44, y); });
        glowStroke(g, '#fff0d0', s * .04, c => { for (const k of [-.18, 0, .18]) { c.moveTo(x + s * k, y - s * .10); c.quadraticCurveTo(x + s * (k + .10), y - s * .22, x + s * k, y - s * .33); c.quadraticCurveTo(x + s * (k - .08), y - s * .42, x + s * k, y - s * .50); } });
    },
    fita(g, x, y, s, t) {
        glowStroke(g, t, s * .06, c => { c.roundRect(x - s * .46, y - s * .30, s * .92, s * .60, s * .06); c.moveTo(x - s * .08, y); c.arc(x - s * .2, y, s * .12, 0, 7); c.moveTo(x + s * .32, y); c.arc(x + s * .2, y, s * .12, 0, 7); });
    },
    seta(g, x, y, s, t) {
        glowStroke(g, t, s * .08, c => { c.moveTo(x - s * .1, y - s * .45); c.lineTo(x - s * .1, y + s * .1); c.lineTo(x - s * .36, y + s * .1); c.lineTo(x + s * .02, y + s * .46); c.lineTo(x + s * .40, y + s * .1); c.lineTo(x + s * .14, y + s * .1); c.lineTo(x + s * .14, y - s * .45); });
    },
    raio(g, x, y, s, t) {
        glowStroke(g, t, s * .07, c => { c.moveTo(x + s * .1, y - s * .46); c.lineTo(x - s * .24, y + s * .06); c.lineTo(x + s * .02, y + s * .06); c.lineTo(x - s * .1, y + s * .46); c.lineTo(x + s * .26, y - s * .10); c.lineTo(x + s * .02, y - s * .10); c.closePath(); });
    },
    palma(g, x, y, s, t) {
        glowStroke(g, '#ff9a3d', s * .06, c => { c.moveTo(x - s * .06, y + s * .46); c.quadraticCurveTo(x + s * .06, y + s * .1, x, y - s * .16); });
        glowStroke(g, t, s * .06, c => { for (const [a, b] of [[-.44, .04], [-.38, -.30], [-.08, -.46], [.30, -.36], [.44, -.02]]) { c.moveTo(x, y - s * .16); c.quadraticCurveTo(x + s * a * .5, y + s * (b - .22), x + s * a, y + s * b); } });
    },
    peixe(g, x, y, s, t) {
        glowStroke(g, t, s * .06, c => { c.moveTo(x - s * .44, y); c.quadraticCurveTo(x - s * .06, y - s * .38, x + s * .24, y); c.quadraticCurveTo(x - s * .06, y + s * .38, x - s * .44, y); c.moveTo(x + s * .22, y); c.lineTo(x + s * .46, y - s * .22); c.lineTo(x + s * .46, y + s * .22); c.closePath(); c.moveTo(x - s * .26, y - s * .06); c.arc(x - s * .27, y - s * .06, s * .02, 0, 7); });
    }
};

/* ---------------- atlas de letreiros ---------------- */

const CYAN = '#2fe3ff', PINK = '#ff3b92', RED = '#ff3a2c', AMBER = '#ffae2b', GREEN = '#37ffa1', VIOLET = '#a06bff', WHITE = '#ffe9cf';

/** Faixas de loja: [texto, estilo, cor de fundo, cor da letra]. */
const FASCIAS = [
    ['PADARIA AURORA', 'box', '#ffe9b5', '#b3261e'], ['FLIPERAMA', 'neon', CYAN], ['DISCOS WAVE', 'box', '#ff3b92', '#fff3f8'], ['LANCHONETE 24H', 'box', '#ffd23f', '#b3261e'],
    ['VIDEOLOCADORA', 'neon', PINK], ['FARMÁCIA', 'box', '#e8fff2', '#0f8a4b'], ['FOTO 1 HORA', 'box', '#ffcf2e', '#c22218'], ['RELOJOARIA', 'neon', AMBER],
    ['ELETRÔNICA', 'box', '#1c56c8', '#ffffff'], ['PASTEL & CALDO', 'box', '#d7261e', '#ffe9b5'], ['SINUCA', 'neon', GREEN], ['LIVRARIA', 'box', '#f3ead6', '#22335c'],
    ['TINTURARIA', 'neon', VIOLET], ['CHAVEIRO', 'box', '#ffffff', '#c22218'], ['LÁMEN DO KENJI', 'box', '#c1121f', '#fff1d8'], ['SUSHI BAR', 'neon', RED],
    ['KARAOKÊ', 'neon', VIOLET], ['CHÁ & DOCES', 'box', '#2f6b4a', '#f6f0d8'], ['ARCADE', 'pixel', '#101630', GREEN], ['GELATO', 'neon', '#ff8fc7']
];
/** Lâminas verticais presas à fachada. */
const BLADES = [
    ['HOTEL', 'neon', RED], ['CINE', 'bulbs', AMBER], ['DANCING', 'neon', PINK], ['CAFÉ', 'neon', AMBER, 'raio'], ['ラーメン', 'kana', RED, 'tigela'], ['カラオケ', 'kana', PINK],
    ['ホテル', 'kana', CYAN], ['ゲーム', 'kana', GREEN, 'raio'], ['バー', 'kana', VIOLET, 'taca'], ['DRINKS', 'neon', CYAN, 'taca'], ['BOLICHE', 'neon', GREEN], ['DISCOS', 'neon', VIOLET, 'fita'],
    ['SUSHI', 'neon', WHITE, 'peixe'], ['JAZZ', 'neon', CYAN, 'palma'], ['PIZZA', 'neon', RED, 'seta'], ['VÍDEO', 'neon', PINK, 'fita']
];

export const ATLAS = { size: 2048, fascias: [], blades: [], posters: [], misc: {} };

function drawFascia(g, x, y, w, h, [text, style, a, b]) {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    if (style === 'box') {
        const grad = g.createLinearGradient(0, y, 0, y + h);
        grad.addColorStop(0, a);
        grad.addColorStop(1, a);
        g.fillStyle = grad;
        g.fillRect(x, y, w, h);
        // Tubos por trás do acrílico: três faixas mais claras.
        for (let i = 0; i < 3; i++) {
            const yy = y + h * (.22 + i * .28);
            const t = g.createLinearGradient(0, yy - h * .13, 0, yy + h * .13);
            t.addColorStop(0, '#ffffff00');
            t.addColorStop(.5, '#ffffff55');
            t.addColorStop(1, '#ffffff00');
            g.fillStyle = t;
            g.fillRect(x, yy - h * .13, w, h * .26);
        }
        g.fillStyle = b;
        const size = fit(g, text, ROUND, w * .86, h * .60);
        g.font = `400 ${size}px ${ROUND}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, x + w / 2, y + h * .54);
        g.strokeStyle = b;
        g.lineWidth = h * .05;
        g.strokeRect(x + h * .07, y + h * .07, w - h * .14, h - h * .14);
    } else {
        g.fillStyle = style === 'pixel' ? a : '#0b0a14';
        g.fillRect(x, y, w, h);
        if (style === 'pixel') {
            const size = fit(g, text, PIXEL, w * .70, h * .5);
            neonText(g, text, x + w / 2, y + h * .56, size, b, PIXEL, size * .05);
            for (let i = 0; i < 14; i++) {
                g.fillStyle = i % 2 ? '#ff3b92' : '#ffd23f';
                g.fillRect(x + w * (i + .3) / 14, y + h * .06, w * .03, h * .07);
                g.fillRect(x + w * (i + .3) / 14, y + h * .87, w * .03, h * .07);
            }
        } else {
            const size = fit(g, text, DISPLAY, w * .80, h * .58);
            neonText(g, text, x + w / 2, y + h * .54, size, a);
            glowStroke(g, a === CYAN ? PINK : CYAN, h * .035, c => c.roundRect(x + h * .12, y + h * .13, w - h * .24, h - h * .26, h * .14));
        }
    }
    g.restore();
}

function drawBlade(g, x, y, w, h, [text, style, tint, icon]) {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const bulbs = style === 'bulbs';
    g.fillStyle = bulbs ? '#8f1220' : '#0a0912';
    g.fillRect(x, y, w, h);
    let top = y + w * .22;
    if (icon) {
        ICONS[icon](g, x + w / 2, y + w * .58, w * .72, tint === RED ? AMBER : tint === CYAN ? PINK : CYAN);
        top = y + w * 1.12;
    }
    const chars = [...text];
    const room = y + h - w * .2 - top;
    const cell = Math.min(room / chars.length, w * .92);
    const start = top + (room - cell * chars.length) / 2;
    if (style === 'kana') kana(g, text, x + (w - cell * .92) / 2, start, cell, tint, true);
    else {
        chars.forEach((ch, i) => {
            const cy = start + cell * (i + .52);
            if (bulbs) {
                g.fillStyle = '#fff3cf';
                g.font = `400 ${cell * .92}px ${ROUND}`;
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.shadowColor = tint;
                g.shadowBlur = cell * .2;
                g.fillText(ch, x + w / 2, cy);
                g.shadowBlur = 0;
            } else neonText(g, ch, x + w / 2, cy, cell * .86, tint);
        });
    }
    if (bulbs) {
        g.fillStyle = '#fff0c0';
        g.shadowColor = '#ffb52e';
        g.shadowBlur = w * .07;
        const n = Math.round(h / (w * .14));
        for (let i = 0; i <= n; i++) for (const xx of [x + w * .07, x + w * .93]) { g.beginPath(); g.arc(xx, y + h * i / n, w * .030, 0, 7); g.fill(); }
        g.shadowBlur = 0;
    } else glowStroke(g, tint === PINK ? CYAN : PINK, w * .030, c => c.roundRect(x + w * .07, y + w * .07, w * .86, h - w * .14, w * .10));
    g.restore();
}

/** Outdoors: cinco anúncios fictícios de 1984. */
const POSTERS = [
    (g, w, h) => { // sol, mar e avião
        const s = g.createLinearGradient(0, 0, 0, h);
        for (const [p, c] of [[0, '#1b1464'], [.35, '#a6268f'], [.62, '#ff6b4a'], [.64, '#1a2f7a'], [1, '#0a1238']]) s.addColorStop(p, c);
        g.fillStyle = s; g.fillRect(0, 0, w, h);
        const r = h * .30, cx = w * .28, cy = h * .60;
        const sun = g.createLinearGradient(0, cy - r, 0, cy);
        sun.addColorStop(0, '#ffe45c'); sun.addColorStop(1, '#ff4f8b');
        g.save(); g.beginPath(); g.rect(0, 0, w, h * .635); g.clip();
        g.fillStyle = sun; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
        g.fillStyle = '#c5377f'; for (let i = 0; i < 5; i++) g.fillRect(cx - r, cy - r * .55 + i * r * .22, r * 2, r * (.03 + i * .018));
        g.restore();
        g.fillStyle = '#ff9a6a'; for (let i = 0; i < 9; i++) g.fillRect(cx - r * (.9 - i * .09), h * (.66 + i * .035), r * (1.8 - i * .18), h * .010);
        g.fillStyle = '#fff'; g.font = `400 ${h * .25}px ${DISPLAY}`; g.textAlign = 'right'; g.textBaseline = 'middle';
        g.fillText('COSTA SOL', w * .96, h * .30); g.font = `600 ${h * .10}px ${SANS}`; g.fillText('voe hoje à noite, acorde na praia', w * .96, h * .50);
    },
    (g, w, h) => { // fita cassete
        g.fillStyle = '#f4e7cf'; g.fillRect(0, 0, w, h);
        for (const [i, c] of ['#e4312b', '#ff8a1f', '#ffc72e', '#1f9f8a', '#2456a6'].entries()) { g.fillStyle = c; g.fillRect(0, h * (.62 + i * .076), w, h * .078); }
        const x = w * .05, y = h * .14, cw = w * .40, ch = h * .68;
        g.fillStyle = '#17161c'; g.beginPath(); g.roundRect(x, y, cw, ch, h * .04); g.fill();
        g.fillStyle = '#f4e7cf'; g.fillRect(x + cw * .08, y + ch * .10, cw * .84, ch * .56);
        g.fillStyle = '#e4312b'; g.fillRect(x + cw * .08, y + ch * .36, cw * .84, ch * .22);
        g.fillStyle = '#17161c'; g.beginPath(); g.roundRect(x + cw * .24, y + ch * .33, cw * .52, ch * .28, h * .05); g.fill();
        g.fillStyle = '#fff'; for (const k of [.34, .66]) { g.beginPath(); g.arc(x + cw * k, y + ch * .47, ch * .085, 0, 7); g.fill(); }
        g.fillStyle = '#17161c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `400 ${h * .26}px ${ROUND}`; g.fillText('AURORA C-90', w * .49, h * .28); g.font = `600 ${h * .105}px ${SANS}`; g.fillText('noventa minutos de estrada', w * .49, h * .49);
    },
    (g, w, h) => { // refrigerante
        const s = g.createLinearGradient(0, 0, w, h);
        s.addColorStop(0, '#0b8f5a'); s.addColorStop(1, '#033b2c');
        g.fillStyle = s; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#ffffff2a'; g.lineWidth = h * .05; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(w * i * .14, h); g.lineTo(w * (i * .14 + .22), 0); g.stroke(); }
        g.save(); g.translate(w * .20, h * .52); g.rotate(-.16);
        g.fillStyle = '#e8edf0'; g.beginPath(); g.roundRect(-h * .19, -h * .40, h * .38, h * .80, h * .05); g.fill();
        g.fillStyle = '#ffb21f'; g.fillRect(-h * .19, -h * .30, h * .38, h * .60);
        g.fillStyle = '#d7261e'; g.beginPath(); g.arc(0, 0, h * .14, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.font = `400 ${h * .10}px ${ROUND}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TUCÃ', 0, 0); g.restore();
        g.fillStyle = '#ffe45c'; g.textAlign = 'left'; g.font = `400 ${h * .32}px ${ROUND}`; g.fillText('TUCÃ', w * .40, h * .36); g.fillStyle = '#fff'; g.font = `600 ${h * .12}px ${SANS}`; g.fillText('o refresco que acende a cidade', w * .40, h * .66);
    },
    (g, w, h) => { // rádio
        g.fillStyle = '#0c0820'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#ff2f9d'; g.lineWidth = 2; for (let i = 0; i < 12; i++) { const y = h * (.60 + .40 * (i / 12) ** 1.8); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(w / 2 + i * w * .03, h * .60); g.lineTo(w / 2 + i * w * .13, h); g.stroke(); }
        neonText(g, 'WAVE 84', w * .5, h * .32, h * .36, CYAN); g.fillStyle = '#ffd6ef'; g.font = `600 ${h * .115}px ${SANS}`; g.textAlign = 'center'; g.fillText('FM · a rádio da madrugada', w * .5, h * .74);
    },
    (g, w, h) => { // cinema
        const s = g.createRadialGradient(w * .75, h * .5, 0, w * .75, h * .5, w * .6);
        s.addColorStop(0, '#ff8a2b'); s.addColorStop(.5, '#a01a3a'); s.addColorStop(1, '#170914');
        g.fillStyle = s; g.fillRect(0, 0, w, h);
        g.fillStyle = '#12060e'; g.beginPath(); g.moveTo(w * .58, h); g.lineTo(w * .73, h * .52); g.lineTo(w * .77, h * .52); g.lineTo(w * .92, h); g.fill();
        g.beginPath(); g.ellipse(w * .75, h * .46, h * .07, h * .16, 0, 0, 7); g.fill(); g.beginPath(); g.arc(w * .75, h * .26, h * .055, 0, 7); g.fill();
        g.fillStyle = '#ffe9cf'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `400 ${h * .20}px ${DISPLAY}`; g.fillText('RUA SEM', w * .05, h * .30); g.fillText('SAÍDA', w * .05, h * .54); g.font = `600 ${h * .09}px ${SANS}`; g.fillText('sexta, no Cine Ópera', w * .05, h * .78);
    }
];

export function signAtlas(renderer, scale = 1) {
    const S = ATLAS.size;
    const c = document.createElement('canvas');
    c.width = c.height = S * scale;
    const g = c.getContext('2d');
    g.scale(scale, scale);
    g.fillStyle = '#05040a';
    g.fillRect(0, 0, S, S);
    const uv = (x, y, w, h) => [(x + 2) / S, 1 - (y + h - 2) / S, (x + w - 2) / S, 1 - (y + 2) / S];
    ATLAS.fascias = FASCIAS.map((f, i) => {
        const w = 512, h = 96, x = (i % 4) * w, y = Math.floor(i / 4) * h;
        drawFascia(g, x, y, w, h, f);
        return { uv: uv(x, y, w, h), aspect: w / h, tint: f[2], neon: f[1] !== 'box' };
    });
    ATLAS.blades = BLADES.map((b, i) => {
        const w = 128, h = 640, x = i * w, y = 480;
        drawBlade(g, x, y, w, h, b);
        return { uv: uv(x, y, w, h), aspect: w / h, tint: b[2], kana: b[1] === 'kana' };
    });
    ATLAS.posters = POSTERS.map((p, i) => {
        const w = 768, h = 288, x = i < 4 ? (i % 2) * w : 0, y = 1120 + (i < 4 ? Math.floor(i / 2) : 2) * h;
        g.save();
        g.translate(x, y);
        g.beginPath();
        g.rect(0, 0, w, h);
        g.clip();
        p(g, w, h);
        g.restore();
        return { uv: uv(x, y, w, h), aspect: w / h, tint: ['#ff6b6a', '#ffd9a0', '#3fdc8a', '#4fa8ff', '#ff6a3a'][i] };
    });
    // Peças avulsas: placas de rodovia, curva perigosa, chegada e pontos de controle.
    const misc = (name, x, y, w, h, draw) => {
        g.save();
        g.translate(x, y);
        g.beginPath();
        g.rect(0, 0, w, h);
        g.clip();
        draw(w, h);
        g.restore();
        ATLAS.misc[name] = { uv: uv(x, y, w, h), aspect: w / h };
    };
    const road = (title, sub, arrow) => (w, h) => {
        g.fillStyle = '#0d5a3c'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#eafff4'; g.lineWidth = 6; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 16); g.stroke();
        g.fillStyle = '#f2fff8'; g.textAlign = 'left'; g.textBaseline = 'middle'; const s = fit(g, title, SANS, w * .62, h * .34, 700);
        g.font = `700 ${s}px ${SANS}`; g.fillText(title, w * .07, h * .38); g.font = `600 ${h * .17}px ${SANS}`; g.fillText(sub, w * .07, h * .70);
        g.font = `700 ${h * .60}px ${SANS}`; g.textAlign = 'center'; g.fillText(arrow, w * .85, h * .52);
    };
    misc('centro', 1536, 1120, 512, 144, road('CENTRO', 'Av. Aurora', '↑'));
    misc('tunel', 1536, 1264, 512, 144, road('TÚNEL AURORA', 'acenda o farol', '↑'));
    misc('lanternas', 1536, 1408, 512, 144, road('LANTERNAS', 'lámen e karaokê', '↑'));
    misc('ponte', 1536, 1552, 512, 144, road('PONTE', 'vento lateral', '↑'));
    misc('chevron', 1536, 1696, 128, 128, (w, h) => {
        g.fillStyle = '#ffc21f'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#121212'; g.beginPath(); g.moveTo(w * .28, h * .12); g.lineTo(w * .56, h * .12); g.lineTo(w * .84, h * .5); g.lineTo(w * .56, h * .88); g.lineTo(w * .28, h * .88); g.lineTo(w * .56, h * .5); g.closePath(); g.fill();
    });
    misc('xadrez', 1664, 1696, 384, 48, (w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#0c0a14' : '#fff8ec'; g.fillRect(i * w / 16, j * h / 2, w / 16, h / 2); } });
    misc('chegada', 768, 1696, 768, 144, (w, h) => { g.fillStyle = '#0a0814'; g.fillRect(0, 0, w, h); neonText(g, 'CHEGADA', w / 2, h * .53, h * .70, AMBER); });
    misc('tempo', 768, 1840, 768, 144, (w, h) => { g.fillStyle = '#0a0814'; g.fillRect(0, 0, w, h); neonText(g, 'TEMPO EXTRA', w / 2, h * .53, h * .58, GREEN); });
    misc('cine', 1536, 1824, 512, 160, (w, h) => {
        g.fillStyle = '#fff4d6'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c8b893'; for (let i = 1; i < 3; i++) g.fillRect(0, h * i / 3 - 1, w, 3);
        g.fillStyle = '#1a1416'; g.textAlign = 'center'; g.textBaseline = 'middle';
        ['RUA SEM SAÍDA', 'SESSÕES 20H 22H 24H', 'HOJE · PRÉ-ESTREIA'].forEach((t, i) => { g.font = `700 ${h * .22}px ${SANS}`; g.fillText(t, w / 2, h * (i + .54) / 3); });
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
}

/** Ruído RGBA que se repete: grão fino, manchas médias, manchas largas e riscos. */
export function noiseTexture() {
    const n = 256;
    const random = mulberry32(1984);
    const layer = (cells) => {
        const grid = Float32Array.from({ length: cells * cells }, random);
        return (x, y) => {
            const u = x / n * cells, v = y / n * cells;
            const i = Math.floor(u), j = Math.floor(v);
            const f = u - i, h = v - j;
            const a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h);
            const at = (p, q) => grid[(q % cells) * cells + (p % cells)];
            return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
        };
    };
    const l = [8, 16, 32, 64, 128].map(layer);
    const w = [4, 8, 16, 32].map(layer);
    const out = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4;
        out[k] = 255 * (random() * .6 + l[4](x, y) * .4);
        out[k + 1] = 255 * (l[0](x, y) * .5 + l[1](x, y) * .28 + l[2](x, y) * .14 + l[3](x, y) * .08);
        out[k + 2] = 255 * (w[0](x, y) * .5 + w[1](x, y) * .28 + w[2](x, y) * .14 + w[3](x, y) * .08);
        out[k + 3] = 255 * (l[3](x, y * .06) * .6 + l[4](x, y * .1) * .4);
    }
    const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

/** Uma camada por bairro com as luzes das fachadas, já em baixa resolução: serve só de reflexo. */
export function corridorTexture() {
    const w = 256, h = 128;
    const districts = Object.values(DISTRICTS);
    const data = new Uint8Array(w * h * 4 * districts.length);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    const css = hex => '#' + hex.toString(16).padStart(6, '0');
    districts.forEach((d, layer) => {
        const r = mulberry32(77 + layer);
        g.globalAlpha = 1;
        g.fillStyle = '#04040a';
        g.fillRect(0, 0, w, h);
        const box = (x, y, bw, bh, tint, a = 1) => { g.globalAlpha = a; g.fillStyle = tint; g.fillRect(x, y, bw, bh); g.fillRect(x - w, y, bw, bh); };
        if (d.id === 1) {
            for (let i = 0; i < 24; i++) box(i * w / 24, h * .70, w / 40, 7, '#ffc070');
            box(0, h * .86, w, 3, '#7a4a20', .8);
        } else if (d.id === 3) {
            for (let i = 0; i < 60; i++) box(r() * w, h * (.80 + r() * .12), 2, 3, r() < .3 ? css(d.neonB) : '#cfe4ff', .8);
            box(0, h * .955, w, 3, css(d.neonA), .9);
        } else {
            // Vitrines embaixo, janelas soltas em cima e letreiros altos.
            for (let x = 0; x < w; x += 14 + r() * 18) box(x, h * .86, 8 + r() * 12, 13, r() < .6 ? '#ffd9a0' : css(r() < .5 ? d.neonA : d.neonB), .9);
            for (let i = 0; i < 190; i++) box(r() * w, r() * h * .8, 3 + r() * 3, 2.5, r() < .7 ? '#ffcf96' : '#bcd6ff', .35 + r() * .5);
            for (let i = 0; i < (d.id === 2 ? 26 : 13); i++) box(r() * w, h * (.30 + r() * .38), 4 + r() * 3, 14 + r() * 26, css(r() < .5 ? d.neonA : d.neonB));
            for (let i = 0; i < 7; i++) box(r() * w, h * (.72 + r() * .08), 20 + r() * 16, 6, css(r() < .5 ? d.neonB : d.neonA));
        }
        // A linha 0 da textura é o chão.
        const px = g.getImageData(0, 0, w, h).data;
        for (let y = 0; y < h; y++) data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), (layer * h + y) * w * 4);
    });
    const t = new THREE.DataArrayTexture(data, w, h, districts.length);
    t.format = THREE.RGBAFormat;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
}
