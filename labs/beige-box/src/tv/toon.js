/** Canal 09: desenho animado "Tatu Tufão" — perseguição no cerrado. */
import { W, H, F, TAU, back, clamp, easeOut, ell, layer, mod, noise, poly, rgrad, rng, rr, smooth, text, vgrad } from './draw.js?v=1';

const INK = '#2b1410';

export function toon() {
    const rnd = rng(12);
    const wide = 1280;
    const loopDraw = (w, fn) => { for (const o of [-w, 0, w]) fn(o); };
    const far = layer(wide, H, g => { // chapadas
        for (const [y, c, a, s] of [[214, '#f0a08a', 34, 3], [244, '#d77a72', 26, 5]]) {
            g.fillStyle = c; g.beginPath(); g.moveTo(0, H);
            for (let x = 0; x <= wide; x += 8) { const u = x / wide * TAU; const m = Math.sin(u * s) + 0.5 * Math.sin(u * s * 2 + 1); g.lineTo(x, y - Math.max(-0.3, Math.min(0.75, m)) * a * 1.6); }
            g.lineTo(wide, H); g.fill();
        }
    });
    const ipe = (g, x, y, s, c1, c2) => {
        g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = INK; g.lineJoin = g.lineCap = 'round';
        g.lineWidth = 21; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-14, -50, 4, -96); g.moveTo(-3, -58); g.quadraticCurveTo(24, -74, 36, -104); g.stroke();
        g.lineWidth = 14; g.strokeStyle = '#8a5236'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-14, -50, 4, -96); g.moveTo(-3, -58); g.quadraticCurveTo(24, -74, 36, -104); g.stroke();
        const blobs = [[-34, -112, 32], [0, -140, 38], [42, -120, 34], [6, -106, 34]];
        g.fillStyle = INK; for (const [a, b, r] of blobs) { ell(g, a, b, r + 3.5); g.fill(); }
        g.fillStyle = c1; for (const [a, b, r] of blobs) { ell(g, a, b, r); g.fill(); }
        g.fillStyle = c2; for (const [a, b, r] of blobs) { ell(g, a - r * 0.25, b - r * 0.3, r * 0.5, r * 0.38); g.fill(); }
        g.restore();
    };
    const mid = layer(wide, H, g => {
        loopDraw(wide, o => {
            g.fillStyle = '#e2b04e'; g.beginPath(); g.moveTo(o, H); for (let x = 0; x <= wide; x += 10) g.lineTo(o + x, 300 + Math.sin(x / wide * TAU * 4) * 9); g.lineTo(o + wide, H); g.fill();
            ipe(g, o + 160, 306, 1.05, '#ffcb1f', '#ffe983'); ipe(g, o + 610, 300, 0.8, '#e86bb4', '#ffb0dc'); ipe(g, o + 1010, 306, 1.15, '#ffcb1f', '#ffe983');
            for (const [x, s] of [[380, 1], [820, 0.8], [1190, 0.9]]) { // cupinzeiros
                g.beginPath(); g.moveTo(o + x - 30 * s, 312); g.quadraticCurveTo(o + x - 24 * s, 312 - 66 * s, o + x + 2, 312 - 72 * s); g.quadraticCurveTo(o + x + 26 * s, 312 - 56 * s, o + x + 32 * s, 312); g.closePath();
                g.fillStyle = '#b8623a'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
            }
        });
    });
    const near = layer(wide, 180, g => {
        g.fillStyle = vgrad(g, 0, 180, '#f3c768', '#d08f3a'); g.fillRect(0, 0, wide, 180);
        g.fillStyle = '#e8b450'; for (let i = 0; i < 24; i++) { ell(g, rnd() * wide, 14 + rnd() * 100, 30 + rnd() * 40, 5); g.fill(); }
        g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 2); g.lineTo(wide, 2); g.stroke();
        loopDraw(wide, o => { for (let i = 0; i < 16; i++) { const x = o + (i * 83 + 20) % wide, y = 30 + (i * 37) % 80; g.lineWidth = 4; g.lineCap = 'round'; for (const d of [-9, 0, 9]) { g.strokeStyle = INK; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d, y - 16 + Math.abs(d) * 0.4); g.stroke(); } } });
    });

    function shell(g, r) { // casco com faixas
        g.fillStyle = rgrad(g, -r * 0.3, -r * 0.4, r * 0.1, r * 1.2, '#c9b28e', '#8f7450'); ell(g, 0, 0, r); g.fill();
        g.lineWidth = 4.5; g.strokeStyle = INK; g.stroke();
        g.lineWidth = 3; for (const k of [-0.5, -0.17, 0.17, 0.5]) { g.beginPath(); g.ellipse(k * r * 1.1, 0, r * 0.16, r * Math.sqrt(1 - k * k * 1.1), 0, -Math.PI / 2, Math.PI / 2); g.stroke(); }
    }
    function tatu(g, x, y, t, ball, scared) {
        g.save(); g.translate(x, y);
        g.fillStyle = 'rgba(80,40,10,.25)'; ell(g, 0, 4, 46, 8); g.fill();
        if (ball) {
            g.translate(0, -38); g.rotate(t * 15); shell(g, 40);
            g.fillStyle = '#fff'; g.beginPath(); g.arc(12, 14, 8, 0, TAU); g.fill(); g.stroke(); g.fillStyle = INK; ell(g, 13, 15, 3); g.fill(); g.restore(); return;
        }
        const ph = t * 19, bob = Math.abs(Math.sin(ph)) * 6; g.translate(0, -36 - bob);
        g.lineCap = 'round'; // pernas em leque
        for (let i = 0; i < 4; i++) { const a = ph + i * TAU / 4, lx = (i < 2 ? -20 : 16) + Math.cos(a) * 17, ly = 34 + Math.sin(a) * 9; g.strokeStyle = INK; g.lineWidth = 15; g.beginPath(); g.moveTo(i < 2 ? -18 : 15, 12); g.lineTo(lx, ly); g.lineTo(lx + 8, ly); g.stroke(); g.strokeStyle = '#e9b38c'; g.lineWidth = 8; g.beginPath(); g.moveTo(i < 2 ? -18 : 15, 12); g.lineTo(lx, ly); g.lineTo(lx + 8, ly); g.stroke(); }
        g.strokeStyle = INK; g.lineWidth = 13; g.beginPath(); g.moveTo(-34, 2); g.quadraticCurveTo(-66, -4 + Math.sin(ph) * 6, -82, -16 + Math.sin(ph) * 8); g.stroke(); g.strokeStyle = '#a98c66'; g.lineWidth = 6; g.stroke();
        g.save(); g.scale(1.12, 0.92); shell(g, 38); g.restore();
        // cabeça
        g.save(); g.translate(46, -22 + Math.sin(ph + 1) * 2);
        for (const e of [-13, 2]) { g.save(); g.translate(e, -20); g.rotate(-0.5 + Math.sin(ph) * 0.15); g.fillStyle = '#d99a78'; ell(g, 0, -15, 8, 20); g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); g.restore(); }
        g.fillStyle = '#efbf97'; g.beginPath(); g.moveTo(-24, -4); g.bezierCurveTo(-22, -32, 20, -30, 26, -10); g.quadraticCurveTo(52, -6, 58, 6); g.quadraticCurveTo(44, 24, 6, 22); g.quadraticCurveTo(-24, 20, -24, -4); g.fill(); g.lineWidth = 4.5; g.strokeStyle = INK; g.stroke();
        g.fillStyle = INK; ell(g, 57, 3, 6, 5); g.fill();
        g.fillStyle = '#fff'; ell(g, 11, -12, 10, 13); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = INK; ell(g, scared ? 7 : 15, -11, 4, 6); g.fill();
        if (scared) { g.fillStyle = '#7a1b20'; ell(g, 30, 13, 9, 7); g.fill(); g.stroke(); } else { g.beginPath(); g.moveTo(20, 11); g.quadraticCurveTo(34, 18, 44, 8); g.stroke(); }
        g.fillStyle = '#d6322b'; rr(g, -27, 15, 34, 12, 6); g.fill(); g.lineWidth = 3.5; g.stroke(); // lenço
        g.beginPath(); g.moveTo(-24, 20); g.quadraticCurveTo(-48, 12 + Math.sin(ph) * 6, -62, 22 + Math.sin(ph + 1) * 8); g.lineTo(-52, 30 + Math.sin(ph) * 6); g.closePath(); g.fill(); g.stroke();
        g.restore(); g.restore();
    }
    function urubu(g, x, y, t, hit) {
        const f = hit ? 0.4 : Math.sin(t * 11);
        g.save(); g.translate(x, y); if (hit) g.rotate(0.5); g.strokeStyle = INK; g.lineWidth = 4.5; g.lineJoin = 'round';
        for (const s of [0, 1]) { g.fillStyle = s ? '#4a4458' : '#322d40'; g.beginPath(); g.moveTo(-6 + s * 10, -4); g.quadraticCurveTo(-46, -44 * f - 16, -104 + s * 14, -56 * f - 6); g.lineTo(-86 + s * 14, -36 * f + 6); g.lineTo(-76 + s * 14, -30 * f + 14); g.lineTo(-56, -14 * f + 18); g.lineTo(-10, 18); g.closePath(); g.fill(); g.stroke(); if (!s) { g.fillStyle = '#4a4458'; g.beginPath(); g.ellipse(0, 6, 38, 25, 0.15, 0, TAU); g.fill(); g.stroke(); } }
        g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35, r = i % 2 ? 23 : 15; g.lineTo(32 + Math.cos(a) * r * 0.7, -10 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = INK; g.lineWidth = 17; g.beginPath(); g.moveTo(32, -8); g.quadraticCurveTo(48, -22, 52, -38); g.stroke(); g.strokeStyle = '#e07f77'; g.lineWidth = 9; g.stroke();
        g.fillStyle = '#e07f77'; g.strokeStyle = INK; g.lineWidth = 4; ell(g, 56, -46, 17, 15); g.fill(); g.stroke();
        g.fillStyle = '#f2c33c'; g.beginPath(); g.moveTo(68, -54); g.quadraticCurveTo(104, -56, 98, -26); g.quadraticCurveTo(88, -36, 68, -38); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#23303f'; g.beginPath(); g.moveTo(34, -58); g.lineTo(76, -64); g.lineTo(78, -58); g.lineTo(34, -51); g.closePath(); g.fill(); g.stroke(); rr(g, 40, -82, 30, 22, 4); g.fill(); g.stroke(); g.fillStyle = '#e8b53a'; g.fillRect(41, -66, 28, 5);
        if (hit) { g.lineWidth = 4; g.beginPath(); g.moveTo(52, -54); g.lineTo(62, -44); g.moveTo(62, -54); g.lineTo(52, -44); g.stroke(); }
        else { g.fillStyle = '#fff'; ell(g, 60, -49, 7, 8); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = INK; ell(g, 63, -47, 2.8); g.fill(); g.lineWidth = 4; g.beginPath(); g.moveTo(50, -60); g.lineTo(67, -54); g.stroke(); }
        g.restore();
        if (!hit) { // rede de caça
            g.save(); g.translate(x + 26, y + 22); g.rotate(0.25 + Math.sin(t * 3) * 0.12); g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(-8, 0); g.lineTo(80, 14); g.stroke(); g.strokeStyle = '#b57b3f'; g.lineWidth = 4; g.stroke();
            g.fillStyle = 'rgba(255,255,255,.45)'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(80, -10); g.quadraticCurveTo(52, 60, 104, 62); g.quadraticCurveTo(124, 40, 108, -6); g.closePath(); g.fill(); g.stroke(); g.lineWidth = 1.4; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(76 + i * 8, -6); g.lineTo(76 + i * 10, 58); g.moveTo(72, i * 14); g.lineTo(114, i * 13); g.stroke(); } g.restore();
        }
    }
    const boom = (g, x, y, s, word) => {
        g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.12);
        for (const [r, c] of [[1.12, INK], [1, '#ffe13a'], [0.72, '#ff7a2a']]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, q = (i % 2 ? 62 : 108 + (i * 7) % 24) * r; g.lineTo(Math.cos(a) * q * 1.25, Math.sin(a) * q * 0.8); } g.closePath(); g.fill(); }
        text(g, word, 0, 17, { size: 50, font: F.heavy, weight: 'normal', align: 'center', stroke: INK, lw: 11 }); g.restore();
    };

    return {
        draw(g, t) {
            const c = mod(t, 24);
            if (c < 3.6) { // cartela de abertura
                g.fillStyle = '#e4572e'; g.fillRect(0, 0, W, H);
                g.save(); g.translate(W / 2, 240); g.rotate(t * 0.25); g.fillStyle = '#ffb42e'; for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); poly(g, [0, 0, 560, -74, 560, 74]); g.fill(); } g.restore();
                for (const [r, k] of [[190, INK], [184, '#ffe9b8'], [160, '#3fb6a8']]) { g.fillStyle = k; ell(g, W / 2, 236, r); g.fill(); }
                g.save(); ell(g, W / 2, 236, 160); g.clip(); g.fillStyle = '#2a8f86'; ell(g, W / 2, 430, 220, 90); g.fill(); g.save(); g.translate(300, 356); g.scale(1.55, 1.55); tatu(g, 0, 0, t * 0.75, false, false); g.restore(); g.restore();
                const s = back(c / 0.7);
                g.save(); g.translate(W / 2, 110); g.scale(s, s); g.rotate(-0.06);
                text(g, 'TATU TUFÃO', 0, 0, { size: 82, font: F.heavy, weight: 'normal', align: 'center', fill: '#fff', stroke: INK, lw: 20, max: 520 }); text(g, 'TATU TUFÃO', 0, -3, { size: 82, font: F.heavy, weight: 'normal', align: 'center', fill: '#ffe13a', max: 520 }); g.restore();
                text(g, 'em “Rede Furada”', W / 2, 432, { size: 30, font: F.serif, italic: true, align: 'center', stroke: INK, lw: 8 });
            } else {
                const k = c - 3.6, speed = 330, stop = smooth(16.2, 16.6, k), sx = speed * (Math.min(k, 16.4));
                g.fillStyle = vgrad(g, 0, 300, '#58c7e8', '#bfeee0', '#ffe9b0'); g.fillRect(0, 0, W, H);
                g.fillStyle = '#fff6c8'; ell(g, 520, 84, 40); g.fill(); g.fillStyle = 'rgba(255,246,200,.35)'; ell(g, 520, 84, 58); g.fill();
                for (let i = 0; i < 4; i++) { const x = mod(i * 230 - sx * 0.05, 920) - 140, y = 58 + i * 27 % 70; g.fillStyle = '#fff'; ell(g, x, y, 34, 15); g.fill(); ell(g, x + 26, y - 9, 27, 18); g.fill(); ell(g, x + 54, y, 32, 14); g.fill(); }
                const lay = (im, v, y) => { const o = mod(sx * v, wide); g.drawImage(im, -o, y); if (o > wide - W) g.drawImage(im, wide - o, y); };
                lay(far, 0.12, 0); lay(mid, 0.42, 0); lay(near, 1, 340);
                // troncos no caminho: ele rola por baixo nos instantes 5, 9 e 13 s
                let ball = false;
                for (const at of [5, 9, 13]) {
                    const lx = 396 + (at - k) * speed; if (Math.abs(k - at) < 0.75) ball = true;
                    if (lx > -160 && lx < W + 160) { g.lineWidth = 5; g.strokeStyle = INK; g.fillStyle = '#9b5c37'; for (const s of [-62, 50]) { rr(g, lx + s, 300, 18, 96, 6); g.fill(); g.stroke(); } rr(g, lx - 88, 268, 180, 38, 17); g.fill(); g.stroke(); g.fillStyle = '#e8b987'; ell(g, lx + 82, 287, 12, 19); g.fill(); g.stroke(); ell(g, lx + 82, 287, 5, 9); g.stroke(); }
                }
                const hitT = k - 16.3, hit = hitT > 0;
                const signX = 560 + Math.max(0, 16.3 - k) * speed; // placa final
                if (signX < W + 120) { g.strokeStyle = INK; g.lineWidth = 5; g.fillStyle = '#a56a3c'; rr(g, signX - 8, 170, 18, 230, 5); g.fill(); g.stroke(); g.fillStyle = '#f6e3b0'; rr(g, signX - 72, 120, 146, 74, 8); g.fill(); g.stroke(); text(g, 'CUIDADO', signX, 150, { size: 24, font: F.heavy, weight: 'normal', align: 'center', fill: '#c42a22' }); text(g, 'placa baixa', signX, 178, { size: 19, align: 'center', fill: INK, font: F.cond }); }
                for (let i = 0; i < 7; i++) { const u = mod(t * 2.4 + i / 7, 1); g.globalAlpha = (1 - u) * 0.8 * (1 - stop); g.fillStyle = '#fff3d2'; ell(g, 330 - u * 170 + i * 4, 398 - u * 22, 10 + u * 18, 7 + u * 13); g.fill(); } g.globalAlpha = 1;
                const run = hit ? hitT * 260 : 0;
                tatu(g, 392 + run + Math.sin(k * 1.3) * 26, 402 + (ball ? 0 : 0), t, ball, !hit && Math.sin(k * 1.3) < 0);
                const ux = hit ? 484 : 118 + Math.sin(k * 0.9) * 46 + smooth(14.6, 16.3, k) * 330, uy = hit ? 190 + Math.min(200, Math.max(0, hitT - 0.8) ** 2 * 420) : 214 + Math.sin(k * 2.2) * 22 - smooth(14.6, 16.3, k) * 34;
                urubu(g, ux, uy, t, hit);
                if (hit && hitT < 1.7) boom(g, 470, 160, back(hitT * 5) * (hitT > 1.4 ? 1 - (hitT - 1.4) * 3 : 1), 'BLONK!');
                if (hitT > 1.8) { const r = (1 - easeOut((hitT - 1.8) / 1.2)) * 470; g.fillStyle = '#150a08'; g.beginPath(); g.rect(0, 0, W, H); g.arc(500, 330, Math.max(0, r), 0, TAU, true); g.fill(); if (hitT > 2.8) text(g, 'Fim… por hoje!', W / 2, 256, { size: 48, font: F.serif, italic: true, align: 'center', fill: '#ffe9b8' }); }
            }
            if (c >= 3.6) text(g, 'tvK', 602, 48, { size: 24, font: F.heavy, weight: 'normal', align: 'right', fill: 'rgba(255,255,255,.65)' });
            noise(g, 0.04, 'overlay');
        }
    };
}
