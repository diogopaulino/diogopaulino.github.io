/** Canal 11: "Compre Já" — vendas por telefone do liquidificador Mixomatic. */
import { W, H, F, TAU, addGlow, back, clamp, ell, hgrad, layer, mod, noise, pad2, poly, rgrad, rng, rr, smooth, text, vgrad } from './draw.js?v=1';

const FRUITS = [['#ff4b3a', '#8f1010', 'maçã'], ['#ffb11f', '#b35c00', 'laranja'], ['#8fd63a', '#3a7a10', 'limão'], ['#ffd94a', '#a87a00', 'manga'], ['#b04ad8', '#4c0f6e', 'uva']];

export function shop() {
    const rnd = rng(4);
    const bg = layer(W, H, g => {
        g.fillStyle = rgrad(g, W * 0.36, 230, 30, 480, '#ffe05a', '#ff9d1f', '#e3322b', '#8c0d2c'); g.fillRect(0, 0, W, H);
    });
    const stars = Array.from({ length: 14 }, () => [rnd() * W, rnd() * 400, rnd() * 6]);

    function fruit(g, x, y, r, i, rot) {
        const f = FRUITS[i % FRUITS.length];
        g.save(); g.translate(x, y); g.rotate(rot);
        if (i % 5 === 4) { for (const [a, b] of [[-0.5, -0.4], [0.5, -0.4], [0, 0.1], [-0.4, 0.5], [0.4, 0.5], [0, 0.9]]) { g.fillStyle = rgrad(g, a * r - r * 0.15, b * r - r * 0.2, 1, r * 0.55, '#e3a6f7', f[0], f[1]); ell(g, a * r, b * r, r * 0.46); g.fill(); } }
        else { g.fillStyle = rgrad(g, -r * 0.35, -r * 0.4, r * 0.05, r * 1.25, '#fff4d8', f[0], f[1]); ell(g, 0, 0, r, r * 0.93); g.fill(); g.strokeStyle = '#4a2a10'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -r * 0.8); g.lineTo(3, -r * 1.2); g.stroke(); g.fillStyle = '#4c9a2a'; ell(g, 9, -r * 1.1, 9, 4, -0.4); g.fill(); }
        g.restore();
    }
    function blender(g, cx, by, s, t, on, lid = true) {
        const j = on ? Math.sin(t * 90) * 1.2 : 0;
        g.save(); g.translate(cx + j, by); g.scale(s, s);
        g.fillStyle = 'rgba(60,0,0,.35)'; ell(g, 0, 4, 92, 14); g.fill();
        // copo e conteúdo girando
        const top = -262, bot = -104, wT = 62, wB = 44;
        const cup = () => { g.beginPath(); g.moveTo(-wT, top); g.lineTo(-wB, bot); g.lineTo(wB, bot); g.lineTo(wT, top); g.closePath(); };
        cup(); g.fillStyle = 'rgba(235,250,255,.42)'; g.fill();
        g.save(); cup(); g.clip();
        const lvl = -214, sw = on ? 16 : 2;
        g.fillStyle = hgrad(g, -60, 60, '#d9285a', '#ff7a5a', '#ffc04a', '#ff5a6a', '#c81c50'); g.beginPath(); g.moveTo(-70, bot); g.lineTo(-70, lvl); for (let x = -70; x <= 70; x += 5) g.lineTo(x, lvl + Math.sin(x * 0.09 + t * 17) * sw * 0.35 + (1 - Math.abs(x) / 70) * sw); g.lineTo(70, bot); g.fill();
        g.lineWidth = 6; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const p = mod(t * (on ? 2.6 : 0.2) + i / 9, 1), y = lvl + 18 + i * 10.5; g.strokeStyle = i % 2 ? 'rgba(255,240,190,.5)' : 'rgba(150,0,50,.35)'; g.beginPath(); g.ellipse(0, y, 50 - i * 2.4, 8, 0, p * TAU, p * TAU + 1.7); g.stroke(); }
        g.restore();
        g.fillStyle = 'rgba(255,255,255,.55)'; poly(g, [-50, top + 8, -40, top + 8, -31, bot - 8, -36, bot - 8]); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; cup(); g.stroke();
        g.strokeStyle = '#e9f0f4'; g.lineWidth = 12; g.beginPath(); g.moveTo(wT - 3, top + 26); g.bezierCurveTo(wT + 42, top + 26, wT + 34, bot - 34, wB + 5, bot - 22); g.stroke();
        g.fillStyle = 'rgba(60,40,40,.55)'; g.font = `bold 9px ${F.sans}`; g.textAlign = 'right'; ['1,5 L', '1,0', '0,5'].forEach((l, i) => { g.fillText(l, 44 - i * 4, -226 + i * 38); g.fillRect(30 - i * 4, -222 + i * 38, 12, 2); });
        if (lid) { g.fillStyle = vgrad(g, top - 20, top, '#4a4f58', '#16181d'); rr(g, -wT - 5, top - 14, wT * 2 + 10, 18, 7); g.fill(); rr(g, -18, top - 27, 36, 16, 6); g.fill(); }
        // base cromada
        g.fillStyle = hgrad(g, -76, 76, '#6d7681', '#f7fafc', '#9aa5b1', '#ffffff', '#5b6570'); g.beginPath(); g.moveTo(-48, -106); g.lineTo(48, -106); g.quadraticCurveTo(62, -60, 80, -10); g.quadraticCurveTo(80, 2, 66, 2); g.lineTo(-66, 2); g.quadraticCurveTo(-80, 2, -80, -10); g.quadraticCurveTo(-62, -60, -48, -106); g.fill();
        g.fillStyle = '#c3172c'; rr(g, -44, -80, 88, 22, 5); g.fill(); text(g, 'MIXOMATIC', 0, -64, { size: 14, font: F.heavy, weight: 'normal', align: 'center', max: 80 });
        g.fillStyle = rgrad(g, -4, -34, 2, 20, '#5a616b', '#14161a'); ell(g, 0, -30, 18); g.fill(); g.strokeStyle = on ? '#ff5a3a' : '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -30); g.lineTo(Math.cos(on ? 0.4 : -2.4) * 14, -30 + Math.sin(on ? 0.4 : -2.4) * 14); g.stroke();
        for (const sx of [-44, 44]) { g.fillStyle = on ? '#ff4a2a' : '#5b1a10'; ell(g, sx, -26, 4.5); g.fill(); }
        g.restore();
    }
    const burst = (g, x, y, r, rot, c1, c2) => { g.save(); g.translate(x, y); g.rotate(rot); for (const [k, c] of [[1.07, 'rgba(90,0,20,.5)'], [1, c1], [0.86, c2]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, q = r * k * (i % 2 ? 0.84 : 1); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); } g.restore(); };

    return {
        draw(g, t) {
            const c = mod(t, 21), scene = c < 8 ? 0 : c < 14 ? 1 : 2;
            g.drawImage(bg, 0, 0);
            g.save(); g.translate(W * 0.36, 230); g.rotate(t * 0.22); g.fillStyle = 'rgba(255,240,150,.2)'; for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); poly(g, [0, 0, 720, -66, 720, 66]); g.fill(); } g.restore();
            g.globalCompositeOperation = 'lighter'; for (const [x, y, p] of stars) addGlow(g, '#fff3b0', x, y, 12 + 8 * Math.sin(t * 3 + p), 0.5 + 0.5 * Math.sin(t * 3 + p)); g.globalCompositeOperation = 'source-over';
            if (scene === 0) {
                g.fillStyle = vgrad(g, 352, 400, '#fff', '#e8c9a8'); ell(g, 210, 366, 170, 26); g.fill();
                for (let i = 0; i < 5; i++) { const u = mod(t * 0.62 + i / 5, 1); fruit(g, 206 + Math.sin(i * 2.4) * 120 * (1 - u) ** 1.4, -30 + u * u * 200, 21, i, t * 3 + i); }
                blender(g, 206, 372, 1.02, t, true, false);
                text(g, 'MIXOMATIC', 612, 96, { size: 62, font: F.heavy, weight: 'normal', italic: true, align: 'right', stroke: '#6d0a1c', lw: 14, fill: '#fff', max: 300 });
                text(g, 'TURBO 3000', 612, 146, { size: 50, font: F.heavy, weight: 'normal', italic: true, align: 'right', stroke: '#6d0a1c', lw: 12, fill: '#ffe23a', max: 300 });
                ['Tritura até gelo!', '12 velocidades + pulsar', 'Lava em 10 segundos'].forEach((l, i) => { const a = back((c - 1.2 - i * 0.7) * 3); if (a <= 0) return; g.save(); g.translate(358, 190 + i * 36); g.scale(a, a); g.fillStyle = '#1b8f3a'; ell(g, 0, -6, 13); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-6, -6); g.lineTo(-1, 0); g.lineTo(7, -12); g.stroke(); text(g, l, 22, 0, { size: 20, font: F.cond, stroke: '#7a0c1e', lw: 6, max: 230 }); g.restore(); });
            } else if (scene === 1) { // antes e depois
                const k = c - 8;
                for (const [x, old] of [[40, true], [330, false]]) {
                    g.save(); g.beginPath(); g.rect(x, 74, 270, 282); g.clip();
                    if (old) { g.fillStyle = '#6d6d6d'; g.fillRect(x, 74, 270, 282); g.fillStyle = '#4b4b4b'; g.fillRect(x, 300, 270, 60); // cena triste em cinza
                        g.fillStyle = '#9a9a9a'; ell(g, x + 135, 290, 92, 22); g.fill(); for (let i = 0; i < 9; i++) { g.fillStyle = `hsl(0,0%,${30 + i * 5}%)`; ell(g, x + 70 + (i * 37) % 130, 276 - (i * 13) % 26, 15, 12); g.fill(); }
                        g.save(); g.translate(x + 150, 236 + Math.sin(t * 9) * 14); g.rotate(0.6 + Math.sin(t * 9) * 0.2); g.fillStyle = '#ddd'; g.fillRect(-6, -8, 78, 15); g.fillStyle = '#333'; rr(g, -50, -9, 48, 18, 7); g.fill(); g.restore();
                        for (let i = 0; i < 4; i++) { const u = mod(t * 0.9 + i / 4, 1); g.fillStyle = `rgba(230,230,230,${1 - u})`; ell(g, x + 135 + Math.cos(i * 1.8) * u * 110, 260 - u * 70 + u * u * 90, 5); g.fill(); }
                    } else { g.fillStyle = rgrad(g, x + 135, 200, 10, 220, '#fff8d8', '#7fd0ff', '#1b7fd1'); g.fillRect(x, 74, 270, 282); g.fillStyle = '#f7efe2'; g.fillRect(x, 318, 270, 40); blender(g, x + 100, 342, 0.86, t, true);
                        for (const [gx, cl] of [[196, '#ff5a6a'], [236, '#ffb42e']]) { g.fillStyle = 'rgba(255,255,255,.6)'; poly(g, [x + gx - 17, 262, x + gx + 17, 262, x + gx + 13, 336, x + gx - 13, 336]); g.fill(); g.fillStyle = cl; poly(g, [x + gx - 15, 278, x + gx + 15, 278, x + gx + 12, 333, x + gx - 12, 333]); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + gx + 2, 300); g.lineTo(x + gx + 14, 240); g.stroke(); } }
                    g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(x, 74, 270, 282);
                }
                if (mod(k, 1) < 0.72) { g.strokeStyle = '#e01b34'; g.lineWidth = 18; g.lineCap = 'round'; g.beginPath(); g.moveTo(84, 120); g.lineTo(266, 310); g.moveTo(266, 120); g.lineTo(84, 310); g.stroke(); }
                text(g, 'ANTES', 175, 62, { size: 34, font: F.heavy, weight: 'normal', align: 'center', stroke: '#6d0a1c', lw: 9 }); text(g, 'DEPOIS!', 465, 62, { size: 34, font: F.heavy, weight: 'normal', align: 'center', stroke: '#6d0a1c', lw: 9, fill: '#ffe23a' });
            } else {
                const k = c - 14;
                blender(g, 118, 372, 0.8, t, false); blender(g, 252, 376, 0.8, t + 1, false);
                const s = back(k * 2.2); text(g, 'LEVE 2, PAGUE 1!', 36, 78, { size: 50, font: F.heavy, weight: 'normal', italic: true, stroke: '#6d0a1c', lw: 13, fill: '#ffe23a', max: 330 });
                g.save(); g.translate(474, 214); g.scale(s, s); burst(g, 0, 0, 152, t * 0.25, '#fff', '#e01b34');
                text(g, 'de R$ 299,90 por', 0, -58, { size: 18, align: 'center', font: F.cond, fill: '#ffe9b0' }); g.strokeStyle = '#ffe23a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-34, -56); g.lineTo(28, -70); g.stroke();
                text(g, '12x', -96, 10, { size: 30, font: F.heavy, weight: 'normal' }); text(g, 'R$', -44, -12, { size: 21, font: F.heavy, weight: 'normal' }); text(g, '12', -44, 48, { size: 84, font: F.heavy, weight: 'normal', max: 84 }); text(g, ',49', 42, 8, { size: 38, font: F.heavy, weight: 'normal', max: 60 }); text(g, 'sem juros*', 0, 84, { size: 22, align: 'center', fill: '#ffe23a', font: F.cond }); g.restore();
            }
            // rodapé fixo: telefone, estoque e relógio da oferta
            const blink = mod(t, 0.8) < 0.5;
            g.fillStyle = vgrad(g, 380, 458, '#1238a8', '#071a5e'); g.fillRect(0, 384, W, 72); g.fillStyle = '#ffe23a'; g.fillRect(0, 380, W, 5);
            g.save(); g.translate(64, 420); g.rotate(blink ? Math.sin(t * 60) * 0.12 : 0); g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.arc(0, 10, 23, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.fillStyle = '#fff'; rr(g, -32, 2, 18, 14, 5); g.fill(); rr(g, 14, 2, 18, 14, 5); g.fill(); g.restore();
            text(g, 'LIGUE JÁ!', 106, 404, { size: 16, font: F.cond, fill: '#ffe23a' }); text(g, '0800 77 3000', 104, 443, { size: 38, font: F.heavy, weight: 'normal', fill: blink ? '#fff' : '#ffe23a', max: 270 });
            const left = 599 - Math.floor(mod(t, 600)), stock = 213 - Math.floor(mod(t * 0.8, 200));
            text(g, 'A OFERTA ACABA EM', 500, 404, { size: 13, align: 'center', fill: '#cfe0ff', font: F.cond }); text(g, `${pad2(left / 60)}:${pad2(left % 60)}`, 500, 432, { size: 30, font: F.mono, align: 'center', fill: '#ff6a5a' }); text(g, `restam ${stock} unidades`, 500, 449, { size: 13, align: 'center', font: F.cond });
            g.fillStyle = '#04082a'; g.fillRect(0, 456, W, 24); text(g, '*Juros incluídos no preço. Imagens ilustrativas. Frutas não acompanham o produto.', W / 2, 470, { size: 11, weight: 'normal', align: 'center', fill: '#9fb0e0', max: 590 });
            if (scene !== 1) text(g, 'COMPRE JÁ', 604, 36, { size: 15, align: 'right', font: F.cond, fill: 'rgba(255,255,255,.8)' });
            noise(g, 0.05, 'overlay');
        }
    };
}
