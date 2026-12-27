/**
 * Carros vistos de trás, pintados em vetor uma vez por ângulo e reusados como sprite.
 * Espaço do desenho: x −110..110, y 0 (chão) a 150 (para cima). A guinada desloca cada
 * plano em proporção à sua profundidade, o que revela a lateral ao virar.
 */
import { TAU, clamp, ell, layer, lerp, poly, rr, vgrad, hgrad, text, F } from './draw.js?v=1';

export const CARS = [
    { name: 'KAZE GT-R', paint: ['#ff5a2a', '#d42410', '#5c0906'], neon: '#ff3ab0', wing: 2, lamps: 'round', stripe: '#1a1012', top: 0.94, acc: 0.88, grip: 0.9 },
    { name: 'SAMURAI RS', paint: ['#58b4ff', '#155fd8', '#07215e'], neon: '#2fd8ff', wing: 1, lamps: 'round', stripe: '#f2f6ff', top: 0.9, acc: 0.98, grip: 0.94 },
    { name: 'LOTUS 7 COPAS', paint: ['#ffe45a', '#e8a80c', '#6d3f02'], neon: '#5dff7a', wing: 2, lamps: 'bar', stripe: '#201608', top: 0.88, acc: 0.9, grip: 1 },
    { name: 'NOITE V8', paint: ['#8a7bd8', '#3b2a86', '#120a34'], neon: '#a05bff', wing: 0, lamps: 'bar', stripe: null, top: 1, acc: 0.84, grip: 0.84 }
];
export const RIVALS = [
    { name: 'BETO', paint: ['#6dff9a', '#12a84a', '#04421c'], wing: 2, lamps: 'bar', stripe: '#0b1f12', neon: '#5dff7a' },
    { name: 'KIKA', paint: ['#ffb0e0', '#e0359a', '#5b0b3c'], wing: 1, lamps: 'round', stripe: '#fff', neon: '#ff3ab0' },
    { name: 'DODÔ', paint: ['#f4f6fa', '#aab2c0', '#4b515f'], wing: 2, lamps: 'round', stripe: '#d42410', neon: '#2fd8ff' },
    { name: 'NANDO', paint: ['#5a6170', '#23272f', '#090a0d'], wing: 0, lamps: 'bar', stripe: '#ff5a2a', neon: '#ff7a2a' },
    { name: 'YUMI', paint: ['#66f0ff', '#0d9fc0', '#04404e'], wing: 1, lamps: 'round', stripe: '#0b2a33', neon: '#a05bff' }
];
export const TRAFFIC = [
    { kind: 'hatch', paint: ['#d8dde6', '#9aa2b0', '#4c5260'] }, { kind: 'hatch', paint: ['#b84a4a', '#7a1f22', '#360a0c'] },
    { kind: 'taxi', paint: ['#ffe27a', '#e0ac1c', '#7a5506'] }, { kind: 'van', paint: ['#f2f2ee', '#c2c4c2', '#6a6c6e'] }, { kind: 'bus', paint: ['#4a90e0', '#1f56a8', '#0c2654'] }
];

const FW = 300, FH = 200; // quadro em unidades de desenho
export const FRAMES = 9;

function wheel(g, x, w, h, out) {
    g.fillStyle = '#08080b'; rr(g, x - w / 2, 0, w, h, 6); g.fill();
    g.fillStyle = hgrad(g, x - w / 2, x + w / 2, 'rgba(255,255,255,.02)', 'rgba(255,255,255,.14)', 'rgba(255,255,255,.02)'); g.fillRect(x - w / 2 + 3, 3, w - 6, h - 6);
    g.fillStyle = 'rgba(0,0,0,.6)'; for (let i = 0; i < 3; i++) g.fillRect(x - w / 2 + 4 + i * (w - 10) / 2.6, 0, 2, h);
    if (out) { g.fillStyle = '#9aa0ab'; }
}
function sideWheel(g, x, y, rx, ry) {
    g.fillStyle = '#060609'; ell(g, x, y, rx, ry); g.fill();
    g.fillStyle = '#c4cad6'; ell(g, x, y, rx * 0.66, ry * 0.7); g.fill(); g.fillStyle = '#1b1d24';
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; ell(g, x + Math.cos(a) * rx * 0.38, y + Math.sin(a) * ry * 0.42, rx * 0.17, ry * 0.18); g.fill(); }
}
export function lampSpots(c) {
    if (c.kind === 'bus') return [[-82, 34], [82, 34]];
    if (c.kind) return [[-76, 58], [76, 58]];
    return c.lamps === 'round' ? [[-70, 56], [-48, 56], [48, 56], [70, 56]] : [[-68, 58], [-44, 58], [44, 58], [68, 58]];
}

function sport(g, c, yaw) {
    const [hi, mid, lo] = c.paint, dx = yaw * 74, s = Math.sign(yaw) || 1, ay = Math.abs(yaw);
    g.fillStyle = 'rgba(0,0,0,.55)'; ell(g, dx * 0.3, 3, 112 + ay * 16, 9); g.fill();
    // bico e lateral visível
    wheel(g, -68 + dx, 24, 26); wheel(g, 68 + dx, 24, 26);
    g.fillStyle = vgrad(g, 66, 12, mid, lo, '#050308');
    poly(g, [-80 + dx, 14, 80 + dx, 14, 84 + dx, 44, 70 + dx, 56, -70 + dx, 56, -84 + dx, 44]); g.fill();
    if (ay > 0.02) {
        const x0 = s * 92, x1 = s * 84 + dx;
        g.fillStyle = vgrad(g, 70, 10, hi, mid, lo, '#050308'); poly(g, [x0, 14, x1, 14, x1, 44, x1 - s * 10, 58, s * 74, 70, x0, 60]); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(lerp(x0, x1, 0.42), 16); g.lineTo(lerp(x0, x1, 0.4), 62); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.25)'; poly(g, [x0, 50, x1, 41, x1, 43, x0, 53]); g.fill();
        sideWheel(g, lerp(x0, x1, 0.2), 19, 5 + ay * 9, 19); sideWheel(g, lerp(x0, x1, 0.84), 18, 4 + ay * 7, 17);
    }
    // cabine: vidro traseiro, colunas e teto recuados
    const rx = dx * 0.46, bx = dx * 0.12;
    if (ay > 0.02) { g.fillStyle = '#0a0d16'; poly(g, [s * 66 + bx, 70, s * 46 + rx, 104, s * 42 + dx * 0.68, 101, s * 66 + dx * 0.72, 62]); g.fill(); g.fillStyle = mid; poly(g, [s * 66 + bx, 70, s * 46 + rx, 104, s * 50 + rx, 104, s * 74 + bx, 69]); g.fill(); }
    g.fillStyle = vgrad(g, 108, 66, hi, mid, lo); poly(g, [-74 + bx, 66, 74 + bx, 66, 49 + rx, 104, 40 + rx, 108, -40 + rx, 108, -49 + rx, 104]); g.fill();
    g.fillStyle = vgrad(g, 102, 68, '#2b2350', '#0c0f1e', '#3d1f4a'); poly(g, [-62 + bx, 69, 62 + bx, 69, 42 + rx, 101, -42 + rx, 101]); g.fill();
    g.fillStyle = 'rgba(190,220,255,.20)'; poly(g, [-52 + bx, 69, -22 + bx, 69, -4 + rx, 101, -28 + rx, 101]); g.fill();
    g.strokeStyle = 'rgba(255,120,90,.25)'; g.lineWidth = 1; for (let i = 1; i < 5; i++) { const y = 69 + i * 6.4, k = i * 6.4 / 32, w = lerp(60, 41, k), xx = lerp(bx, rx, k); g.beginPath(); g.moveTo(xx - w, y); g.lineTo(xx + w, y); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.55)'; poly(g, [-36 + rx, 106.5, 36 + rx, 106.5, 38 + rx, 108.4, -38 + rx, 108.4]); g.fill();
    // tampa do porta-malas
    g.fillStyle = vgrad(g, 74, 62, hi, mid); g.beginPath(); g.moveTo(-90, 60); g.quadraticCurveTo(-84, 71, -66, 72); g.lineTo(66, 72); g.quadraticCurveTo(84, 71, 90, 60); g.closePath(); g.fill();
    // traseira
    const body = () => { g.beginPath(); g.moveTo(-90, 63); g.quadraticCurveTo(-99, 56, -98, 40); g.lineTo(-95, 20); g.quadraticCurveTo(-92, 12, -80, 11); g.lineTo(80, 11); g.quadraticCurveTo(92, 12, 95, 20); g.lineTo(98, 40); g.quadraticCurveTo(99, 56, 90, 63); g.quadraticCurveTo(0, 68, -90, 63); g.closePath(); };
    wheel(g, -80, 30, 34); wheel(g, 80, 30, 34);
    body(); g.fillStyle = vgrad(g, 66, 10, hi, mid, mid, lo); g.fill();
    g.save(); body(); g.clip();
    g.fillStyle = hgrad(g, -98, 98, 'rgba(0,0,0,.5)', 'rgba(255,255,255,.10)', 'rgba(255,255,255,0)', 'rgba(255,255,255,.10)', 'rgba(0,0,0,.5)'); g.fillRect(-100, 0, 200, 80);
    if (c.stripe) { g.fillStyle = c.stripe; g.globalAlpha = 0.9; g.fillRect(-15, 36, 10, 40); g.fillRect(5, 36, 10, 40); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-100, 36, 200, 2.2); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-100, 34.2, 200, 1.4);
    g.restore();
    if (c.stripe) { g.fillStyle = c.stripe; g.globalAlpha = 0.9; poly(g, [-15, 63, -5, 63, -4, 72, -13, 72]); g.fill(); poly(g, [5, 63, 15, 63, 13, 72, 4, 72]); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.moveTo(-84, 62); g.quadraticCurveTo(0, 68, 84, 62); g.quadraticCurveTo(0, 65, -84, 62); g.fill();
    // painel das lanternas
    g.fillStyle = '#0b0a10'; rr(g, -86, 45, 172, 18, 8); g.fill();
    if (c.stripe) { g.fillStyle = mid; g.fillRect(-28, 45, 56, 18); }
    for (const [x, y] of lampSpots(c)) {
        if (c.lamps === 'round') { g.fillStyle = '#3a0508'; ell(g, x, y - 1.5, 9.5, 8.6); g.fill(); g.fillStyle = '#ff2b2b'; ell(g, x, y - 1.5, 7.6, 6.9); g.fill(); g.fillStyle = '#ffb0a0'; ell(g, x, y - 1.5, 3.4, 3); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; ell(g, x, y - 1.5, 9.5, 8.6); g.stroke(); }
        else { g.fillStyle = '#ff2b2b'; rr(g, x - 13, y - 7, 25, 6, 3); g.fill(); g.fillStyle = '#ffc0a8'; g.fillRect(x - 9, y - 5, 17, 2); g.fillStyle = '#8c1216'; rr(g, x - 13, y - 0.5 - 12 + 1, 25, 3, 1.5); g.fill(); }
    }
    // placa, difusor e escapes
    g.fillStyle = '#d9dce2'; rr(g, -19, 38 - 14, 38, 11, 2); g.fill(); g.fillStyle = '#23262e'; for (let i = 0; i < 7; i++) if (i !== 3) g.fillRect(-15.5 + i * 4.6, 27, 3, 5);
    g.fillStyle = '#08080c'; poly(g, [-62, 8, 62, 8, 54, 22, -54, 22]); g.fill(); g.fillStyle = 'rgba(255,255,255,.14)'; for (let i = -3; i <= 3; i++) g.fillRect(i * 11 - 1, 8, 2, 13);
    for (const x of [-68, 68]) { g.fillStyle = '#dfe4ec'; ell(g, x, 16, 10, 8); g.fill(); g.fillStyle = '#070709'; ell(g, x, 16, 7.4, 5.8); g.fill(); g.fillStyle = 'rgba(255,150,60,.35)'; ell(g, x + 1, 15, 4, 3); g.fill(); }
    // aerofólio
    if (c.wing) {
        const wy = c.wing === 2 ? 92 : 79, wo = dx * 0.05;
        g.fillStyle = '#0c0b10'; for (const x of [-46, 46]) poly(g, [x - 4, 70, x + 4, 70, x + 5 + wo, wy, x - 3 + wo, wy]), g.fill();
        g.fillStyle = vgrad(g, wy + 8, wy - 3, hi, mid, lo); rr(g, -92 + wo, wy - 3, 184, 10, 4); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-86 + wo, wy + 5, 172, 1.4);
        g.fillStyle = lo; rr(g, -96 + wo, wy - 9, 7, 20, 3); g.fill(); rr(g, 89 + wo, wy - 9, 7, 20, 3); g.fill(); g.fillStyle = '#ff3a2a'; g.fillRect(-16 + wo, wy, 32, 2.4);
    }
}

function boxy(g, c, yaw) {
    const [hi, mid, lo] = c.paint, bus = c.kind === 'bus', van = c.kind === 'van', dx = yaw * (bus ? 62 : 74), s = Math.sign(yaw) || 1, ay = Math.abs(yaw);
    const hw = bus ? 98 : van ? 88 : 86, h = bus ? 172 : van ? 132 : 74, rim = '#0a0a0e';
    g.fillStyle = 'rgba(0,0,0,.55)'; ell(g, dx * 0.3, 3, hw + 20 + ay * 16, 9); g.fill();
    wheel(g, -hw + 22 + dx, 22, 24); wheel(g, hw - 22 + dx, 22, 24);
    if (ay > 0.02) {
        const x0 = s * (hw - 2), x1 = s * (hw - 10) + dx, top1 = h * 0.93;
        g.fillStyle = vgrad(g, h, 8, mid, lo, '#08070c'); poly(g, [x0, 13, x1, 15, x1, top1 - 4, x0, h - 5]); g.fill();
        if (bus || van) { g.fillStyle = bus ? '#ffe9b0' : '#10141f'; const n = bus ? 5 : 2; for (let i = 0; i < n; i++) { const a = lerp(x0, x1, (i + 0.15) / n), b = lerp(x0, x1, (i + 0.85) / n); poly(g, [a, h * 0.55, b, h * 0.54, b, h * 0.82, a, h * 0.85]); g.fill(); } }
        sideWheel(g, lerp(x0, x1, 0.2), 18, 5 + ay * 8, 18); sideWheel(g, lerp(x0, x1, 0.84), 17, 4 + ay * 6, 16);
    }
    wheel(g, -hw + 14, 28, 32); wheel(g, hw - 14, 28, 32);
    if (!bus && !van) { // cabine do hatch
        const rx = dx * 0.3; if (ay > 0.02) { g.fillStyle = '#0a0d16'; poly(g, [s * 74, 70, s * 58 + rx, 114, s * 54 + dx * 0.7, 110, s * 72 + dx * 0.72, 66]); g.fill(); }
        g.fillStyle = vgrad(g, 120, 66, hi, mid, lo); poly(g, [-82, 66, 82, 66, 62 + rx, 114, 52 + rx, 120, -52 + rx, 120, -62 + rx, 114]); g.fill();
        g.fillStyle = vgrad(g, 114, 72, '#2a3050', '#0b0d18'); poly(g, [-70, 74, 70, 74, 54 + rx, 112, -54 + rx, 112]); g.fill(); g.fillStyle = 'rgba(200,225,255,.16)'; poly(g, [-56, 74, -20, 74, 0 + rx, 112, -34 + rx, 112]); g.fill();
        if (c.kind === 'taxi') { g.fillStyle = '#fff6cf'; rr(g, -26 + rx, 120, 52, 15, 4); g.fill(); g.save(); g.translate(rx, 124); g.scale(1, -1); text(g, 'TÁXI', 0, 0, { size: 12, align: 'center', fill: '#222' }); g.restore(); }
    }
    const body = () => rr(g, -hw, 11, hw * 2, h - 11, bus ? 9 : 14);
    body(); g.fillStyle = vgrad(g, h, 10, hi, mid, lo); g.fill();
    g.save(); body(); g.clip(); g.fillStyle = hgrad(g, -hw, hw, 'rgba(0,0,0,.45)', 'rgba(255,255,255,.12)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.4)'); g.fillRect(-hw, 0, hw * 2, h); if (c.kind === 'taxi') for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#111' : '#fff'; g.fillRect(-90 + i * 10, 36, 10, 5); g.fillStyle = i % 2 ? '#fff' : '#111'; g.fillRect(-90 + i * 10, 41, 10, 5); } g.restore();
    if (bus || van) {
        g.fillStyle = vgrad(g, h * 0.9, h * 0.5, bus ? '#fff3cd' : '#2a3050', bus ? '#e0a94f' : '#0b0d18'); rr(g, -hw + 14, h * 0.52, hw * 2 - 28, h * 0.36, 6); g.fill();
        if (van) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-1, 14, 2, h - 20); } else { g.fillStyle = 'rgba(60,30,10,.55)'; for (const x of [-52, -18, 16, 50]) { ell(g, x, h * 0.6, 10, 13); g.fill(); ell(g, x, h * 0.7, 6.5, 8); g.fill(); } }
        g.save(); g.translate(0, h - (bus ? 13 : 9)); g.scale(1, -1); if (bus) { g.fillStyle = '#0a0a0a'; g.fillRect(-60, -8, 120, 15); text(g, '2004 CENTRO', 0, 5, { size: 13, align: 'center', fill: '#ffae2a', font: F.cond, max: 112 }); } else text(g, 'PÃO DO ZÉ', 0, 4, { size: 12, align: 'center', fill: '#9b2d1f', max: 120 }); g.restore();
    }
    for (const [x, y] of lampSpots(c)) { g.fillStyle = '#4c070a'; rr(g, x - 9, y - 9, 18, 18, 4); g.fill(); g.fillStyle = '#ff3128'; rr(g, x - 7, y - 1, 14, 8, 3); g.fill(); g.fillStyle = '#ffb347'; rr(g, x - 7, y - 7, 14, 5, 2); g.fill(); }
    g.fillStyle = rim; rr(g, -hw - 2, 12, hw * 2 + 4, 14, 6); g.fill(); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-hw + 4, 23, hw * 2 - 8, 1.6);
    g.fillStyle = '#d9dce2'; rr(g, -18, 27, 36, 11, 2); g.fill();
}

/** Quadros por ângulo em três resoluções (nítido de perto, sem serrilhar de longe). */
export function carSprites(c) {
    const mips = [600, 220, 80].map(px => {
        const k = px / FW;
        return Array.from({ length: FRAMES }, (_, i) => layer(px, FH * k, g => {
            g.scale(k, -k); g.translate(FW / 2, -FH + 12);
            (c.kind ? boxy : sport)(g, c, (i / (FRAMES - 1)) * 2 - 1);
        }));
    });
    return { mips, spec: c, lamps: lampSpots(c) };
}

/** Desenha o carro com `w` pixels de largura de quadro, base em (x, y). `mirror` espelha no asfalto. */
export function drawCar(g, sp, x, y, w, yaw = 0, mirror = 0) {
    const i = clamp(Math.round((yaw + 1) / 2 * (FRAMES - 1)), 0, FRAMES - 1);
    const im = sp.mips[w > 200 ? 0 : w > 66 ? 1 : 2][i], h = w * FH / FW, foot = 12 / FH * h;
    if (mirror) { g.globalAlpha = mirror; g.save(); g.translate(0, y * 2); g.scale(1, -1); g.drawImage(im, x - w / 2, y - h + foot, w, h); g.restore(); g.globalAlpha = 1; }
    g.drawImage(im, x - w / 2, y - h + foot, w, h);
}
