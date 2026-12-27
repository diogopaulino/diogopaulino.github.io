/** Canal 02 (sinal distante com fantasma) e canal 04 (carta de ajuste). */
import { W, H, F, TAU, clamp, layer, makeCanvas, noise, pad2, rng, text, rr, ell, vgrad } from './draw.js?v=1';
import { relogio } from '../relogio.js?v=1';

export function distantSignal() {
    const small = makeCanvas(320, 240), s = small.getContext('2d');
    const rnd = rng(9);
    const players = Array.from({ length: 14 }, (_, i) => ({ x: rnd() * 420 - 40, y: 95 + rnd() * 115, sp: 0.5 + rnd(), ph: rnd() * 6, dark: i % 2 }));
    const crowd = layer(420, 70, g => {
        g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 420, 70);
        for (let i = 0; i < 1500; i++) { const v = 50 + rnd() * 130 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * 420, rnd() * 62, 2.4, 3); }
        g.fillStyle = '#d5d5d5'; g.fillRect(0, 58, 420, 12);
        for (let i = 0; i < 5; i++) text(g, ['GUARANÁ SERRANO', 'CASA LIMA', 'RÁDIO 98', 'PNEUS BOLA 7', 'GUARANÁ SERRANO'][i], 12 + i * 88, 67, { size: 8, fill: '#333' });
    });

    function scene(t) {
        const pan = Math.sin(t * 0.35) * 40;
        s.fillStyle = '#5d5d5d'; s.fillRect(0, 0, 320, 240);
        s.drawImage(crowd, -50 - pan * 0.8, 8);
        for (let i = 0; i < 9; i++) { s.fillStyle = i % 2 ? '#7c7c7c' : '#8a8a8a'; s.beginPath(); const x = i * 54 - 80 - pan; s.moveTo(x, 78); s.lineTo(x + 54, 78); s.lineTo(x * 1.5 - 20, 240); s.lineTo(x * 1.5 - 101, 240); s.fill(); }
        s.strokeStyle = '#e8e8e8'; s.lineWidth = 2;
        s.beginPath(); s.moveTo(-60, 92); s.lineTo(400, 92); s.moveTo(160 - pan, 92); s.lineTo(150 - pan * 1.4, 240); s.stroke();
        ell(s, 156 - pan * 1.2, 150, 56, 24); s.stroke();
        const bx = 160 + Math.sin(t * 0.9) * 110 - pan * 0.4, by = 150 + Math.sin(t * 1.7) * 30;
        for (const p of players) {
            const px = p.x + Math.sin(t * 0.5 * p.sp + p.ph) * 34 - pan + (bx - p.x) * 0.16, py = p.y + Math.sin(t * 0.7 + p.ph) * 8, k = 0.65 + (py - 90) / 180;
            const step = Math.sin(t * 9 * p.sp + p.ph) * 4 * k;
            s.fillStyle = 'rgba(0,0,0,.28)'; ell(s, px + 4, py + 1, 7 * k, 2 * k); s.fill();
            s.strokeStyle = '#2c2c2c'; s.lineWidth = 2.4 * k;
            s.beginPath(); s.moveTo(px, py - 11 * k); s.lineTo(px - step, py); s.moveTo(px, py - 11 * k); s.lineTo(px + step, py); s.stroke();
            s.fillStyle = p.dark ? '#262626' : '#f4f4f4'; s.fillRect(px - 3.4 * k, py - 21 * k, 6.8 * k, 11 * k);
            s.fillStyle = '#6b5a4e'; ell(s, px, py - 24 * k, 2.8 * k); s.fill();
        }
        s.fillStyle = '#fff'; ell(s, bx, by - Math.abs(Math.sin(t * 4)) * 9, 2.4); s.fill();
        s.fillStyle = 'rgba(20,20,20,.8)'; s.fillRect(16, 16, 92, 15);
        text(s, 'SER 1 × 0 MAR', 20, 27, { size: 10 });
        text(s, `${pad2(37 + t / 60)}:${pad2(t % 60)}`, 304, 27, { size: 10, align: 'right' });
    }

    return {
        draw(g, t) {
            scene(t);
            g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, W, H);
            const roll = (t * 34) % (H + 260) - 130;
            const lose = Math.max(0, Math.sin(t * 0.43) * Math.sin(t * 1.13)); // qualidade do sinal: 0 bom, 1 quase nada
            // Imagem em fatias: cada linha atrasa um pouco (sincronismo fraco) e repete à direita (fantasma).
            for (const [dx, a] of [[0, 0.95], [34, 0.34], [-19, 0.16]]) {
                g.globalAlpha = a * (1 - lose * 0.65);
                for (let y = 0; y < H; y += 6) {
                    const near = Math.exp(-(((y - roll) / 60) ** 2));
                    const sx = dx + Math.sin(y * 0.05 + t * 5) * 3 + near * 60 * Math.sin(t * 3) + (Math.random() - 0.5) * (3 + lose * 16);
                    g.drawImage(small, 0, y / 2, 320, 3, sx - 8, y, W + 16, 6);
                }
            }
            g.globalAlpha = 1;
            noise(g, 0.26 + lose * 0.42);
            const bar = g.createLinearGradient(0, roll - 70, 0, roll + 70);
            bar.addColorStop(0, 'rgba(255,255,255,0)'); bar.addColorStop(0.5, 'rgba(255,255,255,.2)'); bar.addColorStop(0.62, 'rgba(0,0,0,.45)'); bar.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = bar; g.fillRect(0, roll - 70, W, 140);
        }
    };
}

export function testCard() {
    const bars = layer(W, H, g => {
        const c = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
        c.forEach((k, i) => { g.fillStyle = k; g.fillRect(Math.floor(i * W / 7), 0, W / 7 + 1, 320); });
        ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'].forEach((k, i) => { g.fillStyle = k; g.fillRect(Math.floor(i * W / 7), 320, W / 7 + 1, 40); });
        [['#00214c', 0, 114], ['#ffffff', 114, 114], ['#32006a', 228, 114], ['#131313', 342, 115], ['#090909', 457, 31], ['#131313', 488, 30], ['#1d1d1d', 518, 31], ['#131313', 549, 91]].forEach(([k, x, w]) => { g.fillStyle = k; g.fillRect(x, 360, w + 1, 120); });
    });
    const card = layer(W, H, g => {
        g.fillStyle = '#7b7f84'; g.fillRect(0, 0, W, H);
        g.strokeStyle = '#e9ecee'; g.lineWidth = 2;
        for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
        for (let y = 0; y <= H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#fff' : '#0a0a0a'; g.fillRect(i * 40, 0, 40, 14); g.fillRect((15 - i) * 40, H - 14, 40, 14); }
        g.save(); ell(g, W / 2, H / 2, 212); g.clip();
        g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#eef0f0'; g.fillRect(0, 28, W, 52);
        ['#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'].forEach((c, i) => { g.fillStyle = c; g.fillRect(108 + i * 71, 80, 72, 72); });
        // Grades de definição: frequência crescente da esquerda para a direita.
        const freqs = [18, 12, 8, 5, 3.2, 2];
        freqs.forEach((p, i) => { for (let x = 0; x < 71; x++) { const v = 128 + 118 * Math.sin(x / p * TAU) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(108 + i * 71 + x, 262, 1.2, 60); } });
        for (let i = 0; i < 6; i++) { const v = i * 51; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(108 + i * 71, 322, 72, 46); }
        g.fillStyle = '#c00000'; g.fillRect(0, 368, W, 100);
        g.fillStyle = '#e4d200'; g.fillRect(272, 368, 96, 100);
        g.restore();
        g.strokeStyle = '#fff'; g.lineWidth = 3; ell(g, W / 2, H / 2, 212); g.stroke();
    });
    return {
        draw(g, t, env) {
            const mode = Math.floor(t / 14) % 2;
            const now = relogio.agora(), clock = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
            if (mode === 0) {
                g.drawImage(card, 0, 0);
                text(g, 'TV ENSEADA', W / 2, 66, { size: 30, fill: '#101014', align: 'center', font: F.heavy, weight: 'normal' });
                g.fillStyle = '#050506'; g.fillRect(108, 154, 424, 106);
                text(g, clock, W / 2, 226, { size: 68, font: F.mono, align: 'center', fill: '#f4f6f4' });
                text(g, 'HORA LOCAL · CANAL 4 VHF', W / 2, 250, { size: 14, align: 'center', fill: '#c8ccca' });
                const a = (t * 0.8) % TAU;
                g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 4; g.beginPath(); g.arc(W / 2, H / 2, 220, a - 0.5, a); g.stroke();
            } else {
                g.drawImage(bars, 0, 0);
                // Franja de croma cintilando na emenda das barras.
                for (let i = 1; i < 7; i++) for (let y = (t * 60) % 8; y < 320; y += 8) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(i * W / 7 - 2, y, 4, 4); }
                rr(g, 130, 122, 380, 132, 6); g.fillStyle = 'rgba(6,6,10,.94)'; g.fill();
                text(g, 'ESTAMOS FORA DO AR', W / 2, 162, { size: 28, align: 'center', font: F.cond, max: 350 });
                text(g, 'Programação volta às 6h com', W / 2, 192, { size: 17, align: 'center', weight: 'normal', fill: '#cdd3da', max: 350 });
                text(g, '“Bom Dia, Lavoura”', W / 2, 214, { size: 17, align: 'center', fill: '#ffe27a', max: 350 });
                text(g, `TV ENSEADA  ${clock}`, W / 2, 242, { size: 15, font: F.mono, align: 'center', fill: '#fff' });
            }
            g.fillStyle = vgrad(g, 0, H, 'rgba(255,255,255,.03)', 'rgba(0,0,0,.08)'); g.fillRect(0, 0, W, H);
            noise(g, 0.05 + clamp(env.flutter || 0) * 0.2, 'overlay');
        }
    };
}
