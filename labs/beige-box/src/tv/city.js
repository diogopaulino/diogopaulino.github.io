/** Cenário noturno de Turbo Noturno: fachadas, letreiros, postes, céu e reflexos. */
import { W, F, TAU, clamp, ell, hgrad, layer, poly, rgrad, rng, rr, text, vgrad } from './draw.js?v=1';

export const HAZE = [64, 24, 92];
export const TEX = { cols: 8, rows: 12, cell: 32 };
export const FOGS = 5;

const NEONS = ['#ff3aa8', '#35e0ff', '#ffb12e', '#6dff7a', '#b06bff', '#ff5040'];
export const SMEAR_COLORS = [...NEONS, '#ffd9a0', '#ff2b2b', '#d8ecff'];

function facade(kind, rnd) {
    const S = TEX.cell, w = TEX.cols * S, h = TEX.rows * S;
    return layer(w, h, g => {
        const base = [['#2a2438', '#1c1828'], ['#10182c', '#0a1020'], ['#3a1f2c', '#24121c'], ['#1d2a34', '#121b22'], ['#241636', '#150c22'], ['#33302c', '#1f1d1b']][kind];
        g.fillStyle = vgrad(g, 0, h, base[0], base[1]); g.fillRect(0, 0, w, h);
        const warm = ['#ffd98a', '#ffbf5e', '#ffe9b8', '#ffa94d'], cool = ['#8fd8ff', '#bfe8ff', '#5fb0f0', '#d9f2ff'];
        for (let r = 0; r < TEX.rows - 1; r++) {
            const officeRow = rnd() < 0.55;
            for (let c = 0; c < TEX.cols; c++) {
                const x = c * S, y = r * S;
                if (kind === 1 || kind === 4) { // pele de vidro: andares inteiros acesos
                    const lit = officeRow && rnd() < 0.8;
                    g.fillStyle = lit ? (kind === 1 ? cool : warm)[(rnd() * 4) | 0] : `rgba(120,150,220,${0.05 + rnd() * 0.08})`; g.globalAlpha = lit ? 0.45 + rnd() * 0.5 : 1; g.fillRect(x + 1, y + 7, S - 2, 17); g.globalAlpha = 1;
                    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 15, y + 7, 2, 17); if (lit && rnd() < 0.4) { g.fillStyle = 'rgba(10,8,20,.5)'; g.fillRect(x + 4 + rnd() * 14, y + 15, 7, 9); }
                } else {
                    const lit = rnd() < 0.42;
                    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + 6, y + 6, 20, 21);
                    if (lit) { g.fillStyle = (rnd() < 0.72 ? warm : cool)[(rnd() * 4) | 0]; g.globalAlpha = 0.6 + rnd() * 0.4; g.fillRect(x + 8, y + 8, 16, 17); g.globalAlpha = 1; g.fillStyle = 'rgba(60,20,20,.45)'; if (rnd() < 0.5) g.fillRect(x + 8, y + 8, 5 + rnd() * 5, 17); else g.fillRect(x + 8, y + 8, 16, 4 + rnd() * 6); }
                    else { g.fillStyle = 'rgba(110,130,190,.13)'; g.fillRect(x + 8, y + 8, 16, 17); }
                    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x + 15, y + 8, 2, 17);
                    if (kind === 0 || kind === 5) { g.fillStyle = 'rgba(200,190,220,.16)'; g.fillRect(x + 3, y + 25, 26, 5); }
                    if (kind === 2) { g.fillStyle = 'rgba(255,200,170,.10)'; g.fillRect(x, y + 30, S, 2); }
                    if (rnd() < 0.18) { g.fillStyle = 'rgba(190,195,210,.35)'; g.fillRect(x + 20, y + 22, 8, 6); } // ar-condicionado
                }
            }
        }
        // térreo: vitrine acesa, toldo e testeira de neon
        const y = (TEX.rows - 1) * S, c = NEONS[kind];
        g.fillStyle = '#07060c'; g.fillRect(0, y, w, S);
        for (let i = 0; i < 4; i++) { const x = i * 64; g.fillStyle = vgrad(g, y + 9, y + S, '#fff2cf', '#e8a65a'); g.globalAlpha = i % 3 === 2 ? 0.25 : 0.85; g.fillRect(x + 6, y + 11, 52, 19); g.globalAlpha = 1; g.fillStyle = 'rgba(40,16,30,.7)'; g.fillRect(x + 31, y + 11, 2, 19); for (let k = 0; k < 3; k++) { g.fillRect(x + 10 + rnd() * 42, y + 18, 4, 12); } }
        g.fillStyle = c; g.fillRect(0, y + 1, w, 6); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(0, y + 3, w, 2);
        // platibanda
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, w, 4);
    });
}

function sign(str, color, vertical) {
    const w = vertical ? 72 : 256, h = vertical ? 40 + str.length * 44 : 84;
    return layer(w, h, g => {
        rr(g, 5, 5, w - 10, h - 10, 10); g.fillStyle = 'rgba(10,5,18,.92)'; g.fill();
        g.shadowColor = color; g.shadowBlur = 11; g.strokeStyle = color; g.lineWidth = 5; g.stroke(); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; g.stroke();
        const put = (s, x, y, size, max) => { g.shadowColor = color; g.shadowBlur = 13; text(g, s, x, y, { size, font: F.heavy, weight: 'normal', align: 'center', fill: color, max }); g.shadowBlur = 4; text(g, s, x, y, { size, font: F.heavy, weight: 'normal', align: 'center', fill: '#fff6fb', max }); g.shadowBlur = 0; };
        if (vertical) [...str].forEach((c, i) => put(c, w / 2, 58 + i * 44, 40)); else put(str, w / 2, 58, 46, 222);
    });
}

export function buildCity() {
    const rnd = rng(1313);
    const haze = `rgb(${HAZE.join(',')})`;
    const facades = Array.from({ length: 6 }, (_, k) => {
        const base = facade(k, rnd);
        // Neblina pré-aplicada em 5 níveis; escolhe-se o nível pela distância.
        return Array.from({ length: FOGS }, (_, f) => layer(base.width, base.height, g => { g.drawImage(base, 0, 0); g.globalAlpha = f / FOGS * 0.98; g.fillStyle = haze; g.fillRect(0, 0, base.width, base.height); }));
    });
    const fronts = facades.map(levels => levels.map(t => layer(t.width, t.height, g => { g.drawImage(t, 0, 0); g.fillStyle = 'rgba(8,4,18,.42)'; g.fillRect(0, 0, t.width, t.height); })));
    const names = ['PASTEL', 'HOTEL', 'KARAOKÊ', 'FLIPER', 'LAN', 'SUSHI', 'CINE', 'BAR', 'DISCOS', 'LANCHES', 'CD-R', 'PNEUS'];
    const signs = names.map((n, i) => ({ im: sign(n, NEONS[i % 6], true), c: i % 6 }));
    const lamp = layer(150, 256, g => {
        g.strokeStyle = '#17131f'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(18, 256); g.lineTo(18, 40); g.quadraticCurveTo(18, 14, 48, 13); g.lineTo(112, 20); g.stroke();
        g.strokeStyle = 'rgba(255,190,140,.4)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(21, 256); g.lineTo(21, 40); g.quadraticCurveTo(22, 17, 50, 16); g.stroke();
        g.fillStyle = '#0d0b14'; g.fillRect(8, 236, 20, 20); g.fillStyle = '#211b2c'; poly(g, [86, 12, 134, 17, 130, 28, 86, 24]); g.fill(); g.fillStyle = '#fff4d8'; ell(g, 109, 26, 21, 5, 0.09); g.fill();
    });
    const palm = layer(200, 300, g => {
        g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const t = i / 25; g.fillStyle = i % 2 ? '#2a1c2c' : '#3a2838'; ell(g, 98 + Math.sin(t * 2.2) * 9, 300 - t * 210, 8.5 - t * 3, 5.5); g.fill(); }
        for (let i = 0; i < 13; i++) { const a = -Math.PI * (0.02 + 0.96 * i / 12), L = 80 + (i % 3) * 8, x0 = 105, y0 = 88, mx = x0 + Math.cos(a) * L * 0.6, my = y0 + Math.sin(a) * L * 0.62 - 12, ex = x0 + Math.cos(a) * L, ey = y0 + Math.sin(a) * L * 0.42 + 26; g.strokeStyle = i % 2 ? '#123a34' : '#0d2a2a'; for (let k = 0; k < 15; k++) { const t = k / 14, u = 1 - t, x = u * u * x0 + 2 * u * t * mx + t * t * ex, y = u * u * y0 + 2 * u * t * my + t * t * ey, l = 17 * Math.sin(Math.PI * (0.16 + t * 0.8)); g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7 - 2, y + l); g.stroke(); } g.strokeStyle = 'rgba(255,90,180,.5)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, ex, ey); g.stroke(); }
    });
    const gantry = (labels, color) => layer(1024, 300, g => {
        g.fillStyle = '#1a1624'; g.fillRect(16, 40, 20, 260); g.fillRect(988, 40, 20, 260); g.fillRect(16, 40, 992, 14); g.fillRect(16, 112, 992, 10); g.strokeStyle = '#2b2438'; g.lineWidth = 6; g.beginPath(); for (let i = 0; i < 24; i++) { g.moveTo(36 + i * 40, 52); g.lineTo(56 + i * 40, 114); g.lineTo(76 + i * 40, 52); } g.stroke();
        labels.forEach((l, i) => { const w = 870 / labels.length, x = 76 + i * w; rr(g, x, 22, w - 18, 112, 10); g.fillStyle = color; g.fill(); g.strokeStyle = '#f4fff4'; g.lineWidth = 4; rr(g, x + 7, 29, w - 32, 98, 7); g.stroke(); text(g, l, x + (w - 18) / 2, 96, { size: 46, font: F.cond, align: 'center', max: w - 54 }); });
    });
    const arch = layer(1024, 360, g => { // pórtico de largada
        for (const x of [12, 972]) { g.fillStyle = hgrad(g, x, x + 40, '#141020', '#4a3a68', '#141020'); g.fillRect(x, 20, 40, 340); g.fillStyle = '#ff3aa8'; g.fillRect(x + 17, 40, 6, 320); g.fillStyle = '#ffd6ee'; g.fillRect(x + 19, 40, 2, 320); }
        g.fillStyle = '#0c0914'; g.fillRect(8, 12, 1008, 116); for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#0b0b0f' : '#f2f2f6'; g.fillRect(i * 16, 104 + j * 13, 16, 13); }
        g.shadowColor = '#35e0ff'; g.shadowBlur = 20; text(g, 'TURBO NOTURNO GP', 512, 80, { size: 66, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: '#bff6ff', max: 900 }); g.shadowBlur = 0;
        g.strokeStyle = '#ff3aa8'; g.lineWidth = 5; g.strokeRect(8, 12, 1008, 88);
    });
    const smears = SMEAR_COLORS.map(c => layer(48, 160, g => {
        // Reflexo no asfalto molhado: a luz se alonga na vertical e quebra em ondulações.
        for (let y = 0; y < 160; y++) {
            const k = 1 - y / 160, w = 10 + 10 * Math.sin(y * 0.5) * Math.sin(y * 0.13) + y * 0.05;
            g.globalAlpha = clamp(k * k * (0.35 + 0.35 * Math.sin(y * 0.9 + Math.sin(y * 0.23) * 3)));
            g.fillStyle = hgrad(g, 24 - w - 3, 24 + w + 3, 'rgba(0,0,0,0)', c, 'rgba(0,0,0,0)'); g.fillRect(0, y, 48, 1.4);
        }
    }));
    const pool = layer(128, 64, g => { g.scale(1, 0.5); g.fillStyle = rgrad(g, 64, 64, 0, 64, 'rgba(255,196,130,.62)', 'rgba(255,150,90,.22)', 'rgba(0,0,0,0)'); g.fillRect(0, 0, 128, 128); });
    const puff = layer(64, 64, g => { g.fillStyle = rgrad(g, 32, 32, 2, 32, 'rgba(214,204,232,.5)', 'rgba(190,178,214,.26)', 'rgba(170,160,200,0)'); g.fillRect(0, 0, 64, 64); });
    const SKYW = 1440;
    const sky = layer(W, 260, g => {
        g.fillStyle = vgrad(g, 0, 200, '#05040f', '#130a2e', '#3a1560', '#8c2a78', '#e0567a'); g.fillRect(0, 0, W, 260);
        for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.7})`; const r = rnd() * 1.2 + 0.3; ell(g, rnd() * W, rnd() * rnd() * 130, r); g.fill(); }
    });
    const clouds = layer(SKYW, 200, g => {
        for (let i = 0; i < 26; i++) { const x = rnd() * SKYW, y = 60 + rnd() * 110, w = 90 + rnd() * 190; for (const o of [-SKYW, 0, SKYW]) { g.fillStyle = rgrad(g, 0, 0, 1, 1, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)'); g.save(); g.translate(x + o, y); g.scale(1, 0.12); g.fillStyle = rgrad(g, 0, 0, 0, w, `rgba(255,120,170,${0.10 + rnd() * 0.12})`, 'rgba(120,40,140,.05)', 'rgba(0,0,0,0)'); ell(g, 0, 0, w); g.fill(); g.restore(); } }
    });
    const skyline = [0, 1].map(l => layer(SKYW, 170, g => {
        let x = 0; while (x < SKYW) {
            const w = Math.min(26 + rnd() * 48, SKYW - x), h = (l ? 30 : 60) + rnd() * (l ? 58 : 84);
            g.fillStyle = l ? vgrad(g, 170 - h, 170, '#2a1248', '#4a1c6a') : vgrad(g, 170 - h, 170, '#4a1c6e', '#8a2f82'); g.fillRect(x, 170 - h, w + 1, h);
            if (rnd() < 0.3) { g.fillRect(x + w / 2 - 1, 170 - h - 22, 2, 22); g.fillStyle = '#ff4040'; ell(g, x + w / 2, 170 - h - 22, 1.8); g.fill(); }
            for (let yy = 176 - h; yy < 166; yy += 7) for (let xx = x + 4; xx < x + w - 4; xx += 6) if (rnd() < (l ? 0.34 : 0.2)) { g.fillStyle = rnd() < 0.7 ? 'rgba(255,214,140,.8)' : 'rgba(150,225,255,.8)'; g.fillRect(xx, yy, 2.4, 3); }
            x += w + (rnd() < 0.2 ? rnd() * 20 : 0);
        }
    }));
    return { facades, fronts, signs, lamp, palm, arch, gantries: [gantry(['CENTRO  ↑', 'PORTO  ↗'], '#0c6b3c'), gantry(['←  PRAIA', 'AEROPORTO  ↑', 'LAN 24H  →'], '#0c6b3c'), gantry(['RETORNO A 2004 M'], '#1d4a9c')], smears, pool, puff, sky, clouds, skyline, SKYW, NEONS };
}
