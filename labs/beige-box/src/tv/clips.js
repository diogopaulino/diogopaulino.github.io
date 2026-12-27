/** Canal 07: "Vibe TV" — clipes que pulsam com a batida (env.beat, 0..1). */
import { W, H, F, TAU, addGlow, clamp, easeOut, back, ell, hgrad, layer, mod, noise, poly, rgrad, rng, rr, text, vgrad } from './draw.js?v=1';
import { TRACKS } from '../catalog.js?v=1';

const WORDS = [['ALTA', 'VELOCIDADE'], ['DORME', 'NÃO'], ['VEM', 'PRA PISTA'], ['ATÉ', 'AMANHECER'], ['SOBE', 'O SOM'], ['OUTRA', 'VEZ']];
const SMS = ['Bia (Osasco): toca aquela do CD azuuul!!!', 'Leo 14: salve galera da lan house do Zé', 'Mari: Rafa eu te amoooo S2', 'Digão: vendo 2 pente de 128 MB, bate um fio', 'Tati: 8ª B manda bem demais!!', 'Fê: alguém grava esse clipe em VHS pra mim??'];

export function clips() {
    const rnd = rng(31);
    const crowd = layer(W + 120, 150, g => {
        g.fillStyle = '#050309';
        for (let r = 0; r < 3; r++) for (let i = 0; i < 26; i++) {
            const x = i * 31 + rnd() * 14 - 10, y = 46 + r * 26 + rnd() * 16;
            ell(g, x, y, 12, 14); g.fill(); g.beginPath(); g.ellipse(x, y + 42, 23, 32, 0, 0, TAU); g.fill();
            if (rnd() < 0.35) { g.lineWidth = 8; g.lineCap = 'round'; g.strokeStyle = '#050309'; g.beginPath(); g.moveTo(x + 14, y + 26); g.lineTo(x + 20 + rnd() * 8, y - 30); g.stroke(); ell(g, x + 24, y - 34, 6); g.fill(); }
        }
    });
    const flourish = layer(W, H, g => { // arabescos e setas, a cara dos vetores de 2004
        const curl = (x, y, s, dir) => { g.save(); g.translate(x, y); g.scale(s * dir, s); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(40, -90, 150, -80, 130, -10); g.bezierCurveTo(118, 34, 60, 24, 72, -8); g.stroke(); g.beginPath(); g.moveTo(52, -62); g.bezierCurveTo(60, -120, 120, -140, 138, -104); g.stroke(); g.restore(); };
        g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,.9)';
        curl(30, 440, 1.5, 1); curl(610, 440, 1.3, -1); curl(80, 260, 0.8, 1); curl(590, 230, 0.8, -1);
    });
    const halftone = layer(W, H, g => { g.fillStyle = '#000'; for (let y = 0; y < H; y += 12) for (let x = 0; x < W; x += 12) { const d = Math.hypot(x - W * 0.75, y - H * 0.2) / 620; ell(g, x + (y / 12 % 2) * 6, y, 6.5 * clamp(d)); g.fill(); } });

    // Silhueta articulada: tronco, cabeça, braços e pernas com um ângulo por junta.
    function dancer(g, x, y, s, ph, col, prop) {
        const b = Math.sin(ph), b2 = Math.sin(ph * 0.5);
        g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
        const hip = Math.abs(b) * 6, sw = b2 * 9;
        const limb = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
        limb(15, sw, -84 + hip, -16 + b * 7, -44 + hip * 0.5, -20, 0); limb(15, sw, -84 + hip, 18 + b * 7, -44 + hip * 0.5, 22, 0);
        limb(9, -20, -1, -32, 0); limb(9, 22, -1, 34, 0);
        g.beginPath(); g.moveTo(sw - 13, -82 + hip); g.lineTo(sw - 24 + b2 * 5, -146 + hip); g.quadraticCurveTo(sw, -158 + hip, sw + 24 + b2 * 5, -146 + hip); g.lineTo(sw + 13, -82 + hip); g.closePath(); g.fill();
        const nx = sw + b2 * 6, ny = -174 + hip;
        ell(g, nx, ny, 13, 16, b2 * 0.2); g.fill();
        if (prop === 'mic') {
            limb(10, sw + 20, -142 + hip, sw + 40, -128 + hip, sw + 18, -158 + hip); limb(5, sw + 19, -158 + hip, sw + 12, -168 + hip);
            limb(10, sw - 20, -142 + hip, sw - 46, -150 + hip + b * 10, sw - 58, -186 + b * 16);
            g.beginPath(); g.moveTo(nx - 14, ny - 6); g.quadraticCurveTo(nx - 32, ny + 14, nx - 20 - b * 5, ny + 36); g.quadraticCurveTo(nx, ny + 10, nx + 13, ny - 6); g.fill(); ell(g, nx, ny - 6, 16, 13); g.fill();
        } else if (prop === 'guitar') {
            limb(10, sw - 20, -142 + hip, sw - 38, -112 + hip, sw + 2, -100 + hip + Math.sin(ph * 4) * 7); limb(10, sw + 20, -142 + hip, sw + 48, -124 + hip, sw + 64, -140 + hip);
            limb(6, sw - 10, -98 + hip, sw + 84, -150 + hip); ell(g, sw - 12, -98 + hip, 24, 16, -0.5); g.fill(); ell(g, sw + 86, -151 + hip, 9, 5, -0.5); g.fill();
            g.beginPath(); for (let i = 0; i < 7; i++) { g.lineTo(nx - 16 + i * 5, ny - 14 - (i % 2) * 11); } g.lineTo(nx + 14, ny); g.lineTo(nx - 15, ny); g.fill();
        } else {
            limb(10, sw - 20, -142 + hip, sw - 46, -160 + b * 20, sw - 40 + b2 * 8, -200 + b * 10); limb(10, sw + 20, -142 + hip, sw + 50, -130 - b * 20, sw + 66, -164 - b * 24);
            ell(g, nx + 2, ny - 8, 16, 9); g.fill(); limb(5, nx + 6, ny - 6, nx + 24, ny - 4);
        }
        g.restore();
    }

    const stage = (g, t, beat, bt) => {
        g.fillStyle = vgrad(g, 0, H, '#12021f', '#4a0d5c', '#d0305e', '#1b0413'); g.fillRect(0, 0, W, H);
        const cols = ['#ff3aa8', '#37d8ff', '#ffd13a', '#8b5bff', '#48ff9a'];
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 7; i++) {
            const x = 50 + i * 90, a = Math.sin(t * 1.4 + i * 1.1) * 0.5, c = cols[(i + Math.floor(bt)) % 5];
            const gr = g.createLinearGradient(x, 0, x + Math.sin(a) * 420, 420); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
            g.globalAlpha = 0.25 + beat * 0.4; g.fillStyle = gr; poly(g, [x - 5, 0, x + 5, 0, x + Math.sin(a) * 430 + 58, 430, x + Math.sin(a) * 430 - 58, 430]); g.fill();
            addGlow(g, c, x, 8, 26 + beat * 22);
        }
        // telão de LEDs: equalizador
        for (let i = 0; i < 20; i++) { const h = 3 + Math.floor((0.25 + 0.75 * Math.abs(Math.sin(i * 1.9 + t * 5))) * (3 + beat * 9)); for (let j = 0; j < h; j++) { g.fillStyle = `hsla(${190 + j * 14},100%,60%,.5)`; g.fillRect(126 + i * 20, 262 - j * 13, 15, 9); } }
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = vgrad(g, 300, 380, '#2a0a38', '#08020e'); poly(g, [40, 330, 600, 330, 700, 400, -60, 400]); g.fill();
        dancer(g, 150, 346, 1.12, bt * Math.PI, '#06020b', 'guitar'); dancer(g, 492, 346, 1.12, bt * Math.PI + 1.2, '#06020b', 'cap'); dancer(g, 322, 366, 1.36, bt * Math.PI + 0.5, '#040107', 'mic');
        g.drawImage(crowd, -40 + Math.sin(t * 0.7) * 26, 296 - beat * 12);
        if (beat > 0.8) { g.fillStyle = `rgba(255,255,255,${(beat - 0.8) * 0.9})`; g.fillRect(0, 0, W, H); }
    };
    const tunnel = (g, t, beat, bt) => {
        const hue = (Math.floor(bt / 4) * 67) % 360;
        g.fillStyle = `hsl(${hue},80%,9%)`; g.fillRect(0, 0, W, H);
        for (let i = 16; i >= 0; i--) {
            const z = mod(i - t * 3.2, 17) + 0.35, r = 440 / z, n = 6;
            g.save(); g.translate(W / 2 + Math.sin(t * 0.9 + z * 0.3) * 60, H * 0.45 + Math.cos(t * 0.7 + z * 0.3) * 36); g.rotate(t * 0.35 + z * 0.12);
            g.beginPath(); for (let k = 0; k < n; k++) g.lineTo(Math.cos(k / n * TAU) * r, Math.sin(k / n * TAU) * r); g.closePath();
            g.lineWidth = clamp(20 / z, 1, 26) * (1 + beat); g.strokeStyle = `hsla(${hue + i * 24},100%,${46 + beat * 24}%,${clamp(1.4 - z / 14)})`; g.stroke(); g.restore();
        }
        const w = WORDS[Math.floor(bt / 2) % WORDS.length], k = mod(bt, 2) / 2, s = back(k * 5) * (1 + beat * 0.06);
        g.save(); g.translate(W / 2, 220); g.rotate(-0.09); g.scale(s, s);
        text(g, w[0], -250, -22, { size: 66, font: F.heavy, weight: 'normal', fill: '#fff', stroke: '#000', lw: 12, max: 300 });
        text(g, w[1], 262, 66, { size: 92, font: F.heavy, weight: 'normal', italic: true, fill: `hsl(${hue + 180},100%,62%)`, stroke: '#000', lw: 14, align: 'right', max: 500 });
        g.restore();
    };
    const vector = (g, t, beat, bt) => {
        const pal = [['#ff7a1a', '#ffd24a', '#5b1200'], ['#13b7c9', '#c9ff5a', '#04333c'], ['#f0418c', '#ffe1ef', '#4a0630']][Math.floor(bt / 8) % 3];
        g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
        g.save(); g.translate(W / 2, 330); g.rotate(t * 0.16); g.fillStyle = pal[1]; g.globalAlpha = 0.55; for (let i = 0; i < 14; i++) { g.rotate(TAU / 14); poly(g, [0, 0, 640, -70, 640, 70]); g.fill(); } g.restore();
        g.globalAlpha = 0.16; g.drawImage(halftone, 0, 0); g.globalAlpha = 1;
        g.save(); g.translate(W / 2, H); g.scale(1, 0.86 + beat * 0.14); g.translate(-W / 2, -H); g.drawImage(flourish, 0, 0); g.restore();
        for (let i = 0; i < 3; i++) { const r = 60 + i * 34 + beat * 26; g.strokeStyle = i % 2 ? '#fff' : pal[2]; g.lineWidth = 11 - i * 2; ell(g, W / 2, 210, r); g.stroke(); }
        for (let i = 0; i < 9; i++) { const x = i * 78 - mod(t * 60, 78); g.fillStyle = i % 2 ? pal[2] : '#fff'; poly(g, [x, 400, x + 40, 400, x + 62, 418, x + 40, 436, x, 436, x + 22, 418]); g.fill(); }
        for (const [x, p, s] of [[150, 0, 1.25], [490, 2, 1.25], [320, 1, 1.72]]) { dancer(g, x + 7, 402, s, bt * Math.PI + p, '#fff', p === 1 ? 'mic' : 'cap'); dancer(g, x, 398, s, bt * Math.PI + p, pal[2], p === 1 ? 'mic' : 'cap'); }
    };

    let phase = 0, last = 0;
    return {
        draw(g, t, env, dt) {
            // Sem áudio externo, a batida interna corre a 126 BPM e decai exponencialmente.
            phase += dt * 126 / 60;
            let beat = env.beat;
            if (beat == null || env.beatIdle) beat = Math.pow(1 - mod(phase, 1), 2.2);
            last += (beat - last) * (beat > last ? 0.8 : 0.35); beat = clamp(last);
            const sc = Math.floor(t / 7) % 3, k = mod(t, 7);
            [stage, tunnel, vector][sc](g, t, beat, phase);
            if (k < 0.12) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
            const trk = TRACKS.find(x => x.id === env.track) || TRACKS[Math.floor(t / 42) % TRACKS.length];
            const m = mod(t, 21), a = easeOut((m - 0.6) / 0.5) * clamp((9 - m) * 2);
            if (a > 0) {
                g.save(); g.translate(-(1 - a) * 330, 0);
                g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(0, 322, 300, 86); g.fillStyle = '#c8ff2e'; g.fillRect(0, 322, 8, 86);
                text(g, trk.artist, 40, 346, { size: 20, font: F.cond, fill: '#c8ff2e', max: 250 }); text(g, `“${trk.title}”`, 40, 370, { size: 20, font: F.cond, max: 250 });
                text(g, 'Direção: Clube do VHS · 2004', 40, 393, { size: 14, weight: 'normal', font: F.cond, fill: '#d6d6d6', max: 250 }); g.restore();
            }
            // selo
            g.save(); g.translate(566, 50); g.rotate(-0.1); g.scale(1 + beat * 0.12, 1 + beat * 0.12);
            rr(g, -44, -21, 88, 42, 21); g.fillStyle = '#c8ff2e'; g.fill(); text(g, 'vibe', -6, 8, { size: 27, font: F.cond, italic: true, fill: '#111', align: 'center', max: 52 }); text(g, 'TV', 29, 7, { size: 15, fill: '#111', align: 'center' }); g.restore();
            // faixa de recados
            g.fillStyle = vgrad(g, 416, 458, '#2b2b34', '#0d0d12'); g.fillRect(0, 416, W, 42); g.fillStyle = '#c8ff2e'; g.fillRect(0, 414, W, 3);
            const si = Math.floor(t / 5) % SMS.length, sk = mod(t, 5), full = SMS[si], n = Math.min(full.length, Math.floor(sk * 26));
            text(g, 'SMS 7007', 36, 443, { size: 18, font: F.cond, fill: '#c8ff2e' }); text(g, full.slice(0, n) + (mod(t, 0.6) < 0.3 ? '_' : ''), 140, 443, { size: 18, weight: 'normal', max: 470 });
            g.fillStyle = '#050507'; g.fillRect(0, 458, W, 22);
            noise(g, 0.05, 'overlay');
        }
    };
}
