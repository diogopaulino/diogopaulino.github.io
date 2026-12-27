/** Fotos e papéis de parede procedurais, com ruído e vinheta de câmera digital de 2 megapixels. */
import { blob, font, grad, makeCanvas, path, rect, rgrad, rrect, seeded, vgrad } from './gfx.js?v=1';
import { bust, shade } from './icons.js?v=1';

const BW = 480;
const BH = 360;

/** Pessoas recorrentes: os mesmos rostos aparecem no Papo, na Ciranda, no flog e nas fotos. */
export const PEOPLE = {
    ju: { hair: '#6b2f14', style: 'longo', shirt: '#d8437f', skin: '#efc3a0', brinco: true, batom: '#c94a5a', seed: 1, bg: ['#ffd9ea', '#e2709f'] },
    thiago: { hair: '#15100c', style: 'bone', bone: '#a81e1e', shirt: '#2b2f3a', skin: '#b97e55', barba: true, seed: 2, bg: ['#c9d6e8', '#4b617f'] },
    carol: { hair: '#1f120c', style: 'cacheado', shirt: '#3f9a4a', skin: '#8f5a38', brinco: true, eye: '#2a1608', seed: 5, bg: ['#fff0b8', '#e8a52c'] },
    beto: { hair: '#5a4632', style: 'curto', shirt: '#4a4f9e', skin: '#e9bb95', oculos: true, seed: 6, bg: ['#d5f3cf', '#4f9a55'] },
    mae: { hair: '#7a4a22', style: 'coque', shirt: '#8d3f7a', skin: '#e6b48c', brinco: true, batom: '#b03040', seed: 8, bg: ['#ffe5cf', '#d78a56'] },
    rafa: { hair: '#4a2a14', style: 'espeta', shirt: '#e07a1a', skin: '#edbd96', seed: 3, bg: ['#c5e6ff', '#3a82d4'] },
    dani: { hair: '#c99a3c', style: 'longo', shirt: '#5a4fc0', skin: '#f4d0b0', eye: '#3d6f8f', seed: 9, bg: ['#d9d4ff', '#6d62cc'] },
    marcao: { hair: '#0f0b08', style: 'curto', shirt: '#1d7a4a', skin: '#6d4128', barba: true, seed: 11, bg: ['#cfe9d9', '#2c7a55'] },
    prof: { hair: '#8d8d92', style: 'coque', shirt: '#3a4a5c', skin: '#e3b490', oculos: true, seed: 12, bg: ['#e5e8ee', '#7f8ca0'] }
};

const avCache = new Map();
export function avatar(who, size) {
    const id = `${who}@${size}`;
    let cv = avCache.get(id);
    if (!cv) {
        const p = PEOPLE[who] || PEOPLE.rafa;
        const [k, c] = makeCanvas(size, size);
        rect(c, 0, 0, size, size, rgrad(c, size * 0.35, size * 0.25, size * 1.1, p.bg[0], p.bg[1]));
        bust(c, size / 2, size * 1.06, size / 98, p);
        c.fillStyle = grad(c, 0, 0, size, size, 'rgba(255,255,255,.18)', 'rgba(255,255,255,0)', 'rgba(0,0,30,.16)');
        c.fillRect(0, 0, size, size);
        cv = k;
        avCache.set(id, cv);
    }
    return cv;
}

const water = (c, r, y0, y1, a, b) => {
    rect(c, 0, y0, BW, y1 - y0, vgrad(c, y0, y1, a, b));
    for (let i = 0; i < 260; i++) {
        const y = y0 + r() ** 1.6 * (y1 - y0);
        const k = (y - y0) / (y1 - y0);
        c.fillStyle = r() > 0.4 ? `rgba(255,255,255,${0.08 + k * 0.16})` : 'rgba(0,40,70,.14)';
        c.fillRect(r() * BW, y, 8 + r() * 40 * (0.3 + k), 0.8 + k * 1.8);
    }
};
const clouds = (c, r, n, y, h, a = 0.5) => {
    for (let i = 0; i < n; i++) {
        const cx = r() * BW;
        const cy = y + r() * h;
        const s = 18 + r() * 34;
        for (let j = 0; j < 12; j++) {
            const px = cx + (r() - 0.5) * s * 4;
            const py = cy + (r() - 0.5) * s * 0.7;
            const pr = s * (0.35 + r() * 0.5);
            c.fillStyle = rgrad(c, px, py, pr, `rgba(255,255,255,${a * 0.55})`, `rgba(255,255,255,${a * 0.2})`, 'rgba(255,255,255,0)');
            c.fillRect(px - pr, py - pr, pr * 2, pr * 2);
        }
    }
};
const bokeh = (c, r, n, cols, y0, y1, big = 26) => {
    for (let i = 0; i < n; i++) {
        const x = r() * BW;
        const y = y0 + r() * (y1 - y0);
        const s = 5 + r() * big;
        c.globalAlpha = 0.12 + r() * 0.3;
        blob(c, x, y, s, s, cols[(r() * cols.length) | 0]);
    }
    c.globalAlpha = 1;
};
const flash = (c, x, y, s) => {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = rgrad(c, x, y, s, [0, 'rgba(255,255,255,1)'], [0.12, 'rgba(235,245,255,.85)'], [0.4, 'rgba(160,190,255,.25)'], [1, 'rgba(120,160,255,0)']);
    c.fillRect(0, 0, BW, BH);
    c.restore();
};
const grass = (c, r, y0, base, n = 1600) => {
    for (let i = 0; i < n; i++) {
        const y = y0 + r() ** 0.7 * (BH - y0);
        const k = (y - y0) / (BH - y0);
        const h = 3 + k * 16;
        c.strokeStyle = shade(base, r() * 0.5 - 0.3);
        c.lineWidth = 0.7 + k * 1.3;
        c.beginPath();
        const x = r() * BW;
        c.moveTo(x, y);
        c.quadraticCurveTo(x + (r() - 0.5) * 4, y - h * 0.6, x + (r() - 0.5) * 9, y - h);
        c.stroke();
    }
};

const SCENES = {
    praia(c, r) {
        rect(c, 0, 0, BW, 170, vgrad(c, 0, 170, '#2f7fc4', '#7db9e2', '#f7dcb0', '#ffb978'));
        clouds(c, r, 7, 20, 100, 0.55);
        blob(c, 330, 140, 90, 90, rgrad(c, 330, 140, 90, 'rgba(255,250,210,1)', 'rgba(255,220,130,.5)', 'rgba(255,180,90,0)'));
        path(c, 'M0 168L40 132Q70 108 104 134L140 150Q170 128 200 158L230 168Z', vgrad(c, 108, 168, '#4b6a5c', '#7d8c78'));
        water(c, r, 166, 262, '#e9a86d', '#1f6f8c');
        path(c, 'M0 262Q120 246 240 262T480 256V360H0Z', vgrad(c, 250, 360, '#f1ddb4', '#d5b27c'));
        path(c, 'M0 260Q120 244 240 260T480 254V262Q360 268 240 270T0 270Z', 'rgba(255,255,255,.75)');
        for (let i = 0; i < 900; i++) {
            c.fillStyle = r() > 0.5 ? 'rgba(120,80,30,.16)' : 'rgba(255,255,240,.25)';
            c.fillRect(r() * BW, 268 + r() * 92, 1.4, 1);
        }
        // guarda-sol
        path(c, 'M96 330L112 214', null, '#e9e4d6', 4);
        blob(c, 100, 332, 56, 9, 'rgba(80,50,20,.3)');
        for (let i = 0; i < 6; i++) {
            const a = Math.PI + (i * Math.PI) / 6;
            c.beginPath();
            c.moveTo(113, 206);
            c.arc(113, 232, 62, a, a + Math.PI / 6);
            c.closePath();
            c.fillStyle = i % 2 ? '#fff' : '#d8392d';
            c.fill();
        }
        bust(c, 250, 352, 1.35, PEOPLE.rafa);
        bust(c, 352, 358, 1.3, PEOPLE.ju);
    },
    show(c, r) {
        rect(c, 0, 0, BW, BH, vgrad(c, 0, BH, '#0b0720', '#2a0f3e', '#0a0410'));
        c.globalCompositeOperation = 'lighter';
        [[60, '#ff2f6d'], [150, '#3f7dff'], [250, '#ffae2f'], [340, '#29e0b0'], [430, '#c447ff']].forEach(([x, k], i) => {
            c.fillStyle = vgrad(c, 0, 300, k, 'rgba(0,0,0,0)');
            c.globalAlpha = 0.4;
            const t = 60 + ((i * 97) % 340);
            c.beginPath();
            c.moveTo(x - 6, 0);
            c.lineTo(x + 6, 0);
            c.lineTo(t + 70, 300);
            c.lineTo(t - 30, 300);
            c.fill();
        });
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 5; i++) blob(c, 60 + i * 92, 6, 11, 7, '#fff', '#222', 2);
        rect(c, 40, 208, 400, 26, vgrad(c, 208, 234, '#33283c', '#0e0a14'));
        const mus = (x, k, s) => {
            c.save();
            c.translate(x, 210);
            c.scale(s, s);
            path(c, 'M-10 0L-8 -36L8 -36L12 0H4L0 -24L-4 0Z', '#0d0a14');
            path(c, 'M-14 -34Q-14 -66 0 -66Q14 -66 14 -34Z', k);
            blob(c, 0, -76, 9, 11, '#e0a884');
            path(c, 'M-10 -74Q-13 -92 0 -92Q13 -92 10 -72Q6 -84 -10 -74Z', '#170d08');
            c.restore();
        };
        mus(130, '#7a1f2c', 1);
        mus(350, '#2c5a8a', 1);
        path(c, 'M330 158L386 132M100 170L160 150', null, '#7a4a1c', 5);
        path(c, 'M100 158Q88 176 104 184Q122 184 118 166Z', '#d3451c', '#3a0d02', 1);
        path(c, 'M332 150Q318 164 332 174Q350 176 348 158Z', '#1f7ac0', '#021c33', 1);
        rrect(c, 206, 172, 70, 40, 6, vgrad(c, 172, 212, '#c22b2b', '#4c0a0a'), '#eee', 2);
        blob(c, 241, 190, 24, 24, rgrad(c, 236, 184, 26, '#fff', '#d9d4e4'), '#c22b2b', 3);
        c.font = font(9, true);
        c.fillStyle = '#7a1212';
        c.textAlign = 'center';
        c.fillText('BANDA', 241, 188);
        c.fillText('LARGA', 241, 199);
        mus(240, '#e9e4f0', 1.12);
        path(c, 'M222 128L212 118', null, '#ccc', 3);
        for (let i = 0; i < 90; i++) {
            const x = r() * BW;
            const y = 262 + r() * 98;
            blob(c, x, y, 13 + r() * 6, 15 + r() * 6, `rgb(${8 + r() * 14},${5 + r() * 8},${14 + r() * 18})`);
            if (r() > 0.72) path(c, `M${x} ${y}L${x + (r() - 0.5) * 24} ${y - 50 - r() * 30}`, null, '#0d0915', 7);
        }
        bokeh(c, r, 26, ['#ff5a8c', '#5a9bff', '#ffd05a'], 0, 260, 12);
        flash(c, 96, 296, 60);
    },
    galera(c, r) {
        rect(c, 0, 0, BW, BH, vgrad(c, 0, BH, '#6d5b4a', '#a48b6c', '#5d4a38'));
        bokeh(c, r, 40, ['#ffd98a', '#ff9d5a', '#fff2cf', '#7fd0ff'], 0, 190, 22);
        rect(c, 0, 250, BW, 110, 'rgba(40,24,12,.35)');
        bust(c, 92, 352, 1.55, PEOPLE.thiago);
        bust(c, 384, 352, 1.5, PEOPLE.carol);
        bust(c, 186, 372, 1.75, PEOPLE.rafa);
        bust(c, 292, 374, 1.7, PEOPLE.ju);
        path(c, 'M30 330Q26 300 34 280L40 262Q46 256 49 264L46 286L56 260Q64 256 64 266L56 296Q58 320 52 336Z', '#b97e55', 'rgba(60,30,10,.5)', 1.4);
        flash(c, 240, 10, 160);
        c.fillStyle = 'rgba(255,240,215,.12)';
        c.fillRect(0, 0, BW, BH);
    },
    cachorro(c, r) {
        rect(c, 0, 0, BW, 170, vgrad(c, 0, 170, '#c9b18c', '#a88b62'));
        for (let x = 0; x < BW; x += 48) rect(c, x, 0, 2, 170, 'rgba(70,45,20,.35)');
        rect(c, 0, 160, BW, 200, vgrad(c, 160, 360, '#4f8a35', '#7cb84f'));
        grass(c, r, 164, '#4f9a35');
        blob(c, 250, 318, 120, 20, 'rgba(20,40,10,.4)');
        const fur = (d, k) => path(c, d, k, 'rgba(90,50,15,.6)', 1.5);
        fur('M330 250Q392 214 388 176Q400 220 356 268Z', '#d79a4a');
        fur('M182 210Q196 190 260 194Q340 196 350 246Q356 290 338 316H184Q160 280 182 210Z', vgrad(c, 190, 316, '#e6ad5c', '#b87830'));
        fur('M190 280V326Q190 336 176 336H164Q160 326 168 322L166 262Z', '#e0a552');
        fur('M322 282L330 326Q332 336 316 336H302Q300 326 308 322L296 280Z', '#cf9040');
        fur('M226 288V330Q226 338 214 338H200Q198 328 206 324L204 280Z', '#e6ad5c');
        fur('M130 128Q140 92 190 92Q240 92 246 134Q250 190 220 212Q190 230 158 210Q126 184 130 128Z', rgrad(c, 176, 130, 110, '#f6c67e', '#dfa04c', '#b87830'));
        fur('M136 108Q104 100 104 146Q106 190 128 180Q142 160 140 126Z', '#8d5522');
        fur('M240 108Q272 100 272 146Q270 190 248 180Q236 160 236 126Z', '#8d5522');
        blob(c, 188, 176, 34, 26, rgrad(c, 184, 166, 40, '#fff2dd', '#e9c999'));
        blob(c, 188, 160, 12, 8.6, rgrad(c, 184, 156, 14, '#6d5a50', '#120c0a'));
        path(c, 'M188 168V180Q176 192 164 184M188 180Q200 192 212 184', null, '#3c2210', 2.6);
        path(c, 'M180 187H198V204Q189 216 180 204Z', '#f0798c', '#a83a50', 1.4);
        for (const x of [164, 212]) {
            blob(c, x, 136, 8, 9, '#2a170a');
            blob(c, x - 2, 132, 2.8, 2.8, '#fff');
        }
        path(c, 'M136 206Q188 236 244 200L246 212Q190 250 136 218Z', '#c4252b');
        blob(c, 190, 238, 9, 9, '#ffd45a', '#8a5a00', 1.4);
    },
    espelho(c, r) {
        rect(c, 0, 0, BW, BH, vgrad(c, 0, BH, '#8fa9b8', '#5f7888'));
        for (let y = 0; y < BH; y += 40) for (let x = 0; x < BW; x += 40) rrect(c, x + 1, y + 1, 38, 38, 1, r() > 0.86 ? '#b9ced8' : '#a6bfcc', 'rgba(255,255,255,.35)');
        rrect(c, 60, 14, 360, 300, 8, vgrad(c, 14, 314, '#d6e3e8', '#8ba2ae'), '#e8edf0', 5);
        c.save();
        rrect(c, 64, 18, 352, 292, 6);
        c.clip();
        rect(c, 300, 18, 116, 292, 'rgba(255,255,255,.18)');
        bust(c, 226, 330, 2.5, PEOPLE.ju);
        path(c, 'M300 330Q330 250 300 214L286 200Q280 220 288 236L270 330Z', '#efc3a0', 'rgba(120,60,30,.5)', 1.5);
        rrect(c, 258, 176, 68, 46, 7, vgrad(c, 176, 222, '#e9edf2', '#8f9aa8'), '#4a5361', 1.6);
        blob(c, 294, 200, 15, 15, '#333b47', '#111', 1.4);
        c.restore();
        flash(c, 272, 186, 200);
        rrect(c, 0, 316, BW, 44, 0, vgrad(c, 316, 360, '#f5f7f8', '#b9c6cd'));
        rrect(c, 90, 286, 16, 40, 4, '#e85a8c', '#8c2048');
        rrect(c, 380, 278, 22, 48, 5, '#5ac0e8', '#1f6d8c');
    },
    skate(c, r) {
        rect(c, 0, 0, BW, 210, vgrad(c, 0, 210, '#5a9ad6', '#c4dcec'));
        clouds(c, r, 5, 20, 80, 0.6);
        path(c, 'M0 210V120H60V96H110V140H170V104H214V150H290V118H350V84H400V130H480V210Z', vgrad(c, 84, 210, '#8f98a5', '#b4b9c0'));
        c.fillStyle = 'rgba(60,70,90,.4)';
        for (let i = 0; i < 90; i++) c.fillRect(6 + (i % 30) * 16, 128 + ((i / 30) | 0) * 24, 6, 9);
        path(c, 'M0 206H480V360H0Z', vgrad(c, 206, 360, '#a9a59d', '#77736b'));
        path(c, 'M250 360Q400 340 480 200V360Z', grad(c, 300, 200, 480, 360, '#d5d0c5', '#8d887e'));
        path(c, 'M250 360Q400 340 480 200', null, '#efe9dc', 4);
        c.font = font(26, true, true, 'Impact, "DejaVu Sans", sans-serif');
        c.save();
        c.translate(20, 306);
        c.rotate(-0.06);
        c.fillStyle = '#d3318a';
        c.fillText('SK8 OU NADA', 0, 0);
        c.strokeStyle = '#fff';
        c.lineWidth = 1;
        c.strokeText('SK8 OU NADA', 0, 0);
        c.restore();
        c.save();
        c.translate(236, 150);
        c.rotate(-0.22);
        path(c, 'M-10 6L-40 44L-26 62L12 26L40 50L34 72H50L58 46L20 2Z', '#33435e', '#141c2c', 1.4);
        path(c, 'M-22 -46Q0 -60 20 -46L24 6H-16Z', '#d8392d', '#5a0f08', 1.4);
        path(c, 'M-18 -40L-62 -58L-66 -48L-20 -22ZM18 -40L56 -76L64 -68L24 -20Z', '#b97e55', '#4c2a12', 1.2);
        blob(c, 0, -70, 15, 17, '#b97e55', '#4c2a12', 1.2);
        path(c, 'M-17 -72Q-16 -94 2 -92Q18 -90 16 -74L30 -68L14 -72Z', '#15181f');
        path(c, 'M-52 72Q-40 82 -20 76L56 82Q70 84 72 74', null, '#c98a3a', 7);
        blob(c, -26, 86, 6, 6, '#f4f0e2', '#444', 1.6);
        blob(c, 46, 92, 6, 6, '#f4f0e2', '#444', 1.6);
        c.restore();
        blob(c, 260, 330, 80, 9, 'rgba(30,30,30,.35)');
    },
    lan(c, r) {
        rect(c, 0, 0, BW, BH, vgrad(c, 0, BH, '#0c1424', '#182a48', '#070b14'));
        for (let i = 0; i < 5; i++) {
            const s = 1 - i * 0.14;
            const x = 20 + i * 96;
            const y = 90 + i * 14;
            c.fillStyle = rgrad(c, x + 50 * s, y + 40 * s, 120 * s, 'rgba(110,200,255,.35)', 'rgba(110,200,255,0)');
            c.fillRect(x - 60, y - 60, 240, 240);
            rrect(c, x, y, 104 * s, 84 * s, 6 * s, '#1d222b', '#48525f', 1.4);
            rect(c, x + 7 * s, y + 7 * s, 90 * s, 66 * s, vgrad(c, y, y + 70, ['#7ab4d8', '#5a8a4a', '#c08a4a', '#7a5ac0', '#4ab0a0'][i], '#3a3222'));
            path(c, `M${x + 50 * s} ${y + 30 * s}v${20 * s}M${x + 40 * s} ${y + 40 * s}h${20 * s}`, null, '#6dff7a', 1.5);
            rect(c, x + 60 * s, y + 52 * s, 26 * s, 18 * s, '#2a2a2e');
            rrect(c, x + 14 * s, y + 118 * s, 76 * s, 110 * s, 10, '#0a0d14', '#242c3a');
            blob(c, x + 52 * s, y + 102 * s, 20 * s, 23 * s, ['#3a2114', '#15100c', '#6b4a22', '#0f0b08', '#2a1a10'][i], 'rgba(120,200,255,.55)', 1.6);
            path(c, `M${x + 30 * s} ${y + 102 * s}Q${x + 52 * s} ${y + 66 * s} ${x + 74 * s} ${y + 102 * s}`, null, '#20242e', 5 * s);
        }
        c.save();
        c.font = font(34, true, false, 'Impact, "Arial Black", "DejaVu Sans", sans-serif');
        c.shadowColor = '#ff2fa0';
        c.shadowBlur = 18;
        c.fillStyle = '#ffc0e6';
        c.fillText('LAN HOUSE', 128, 52);
        c.shadowColor = '#2fd0ff';
        c.fillStyle = '#c9f4ff';
        c.font = font(16, true);
        c.fillText('R$ 2,00 a hora', 174, 76);
        c.restore();
        bokeh(c, r, 14, ['#6dd0ff', '#ff7ac0'], 200, 360, 14);
    },
    gato(c, r) {
        rect(c, 0, 0, BW, BH, vgrad(c, 0, BH, '#d9c7a8', '#a98d66'));
        rrect(c, 60, 40, 330, 236, 14, vgrad(c, 40, 276, '#eee7d3', '#c3b99d'), '#8d8468', 2);
        rrect(c, 88, 64, 274, 176, 10, rgrad(c, 200, 120, 240, '#4a6d9c', '#0b1a34'), '#5d573f', 3);
        path(c, 'M94 70H250L150 200H94Z', 'rgba(255,255,255,.12)');
        blob(c, 230, 336, 170, 26, 'rgba(60,40,20,.4)');
        const f = vgrad(c, 20, 80, '#5b5b62', '#2c2c32');
        path(c, 'M80 58Q120 6 230 16Q330 14 372 58Q390 40 400 84Q412 160 398 196Q388 204 386 184Q392 120 372 78Q240 92 110 78Q84 84 80 58Z', f, '#17171b', 1.5);
        path(c, 'M88 60Q60 58 56 20L78 34Q96 20 116 34L136 18Q138 56 112 66Z', '#4a4a52', '#17171b', 1.5);
        blob(c, 84, 46, 5, 6, '#c9e35a');
        blob(c, 110, 46, 5, 6, '#c9e35a');
        blob(c, 84, 46, 1.6, 5.4, '#0c0c0c');
        blob(c, 110, 46, 1.6, 5.4, '#0c0c0c');
        path(c, 'M94 55L100 55L97 59Z', '#e08a94');
        path(c, 'M70 56L44 50M70 60L44 62M124 56L150 50M124 60L150 62', null, 'rgba(255,255,255,.7)', 1);
        for (let i = 0; i < 7; i++) path(c, `M${170 + i * 26} 20q8 14 2 30`, null, 'rgba(10,10,14,.45)', 5);
        rrect(c, 120, 286, 220, 40, 6, vgrad(c, 286, 326, '#eee7d3', '#b9af92'), '#8d8468', 1.6);
        for (let i = 0; i < 48; i++) rrect(c, 130 + (i % 16) * 12.6, 292 + ((i / 16) | 0) * 10, 10.6, 8, 1.4, '#faf6e8', 'rgba(110,100,70,.5)');
        bokeh(c, r, 8, ['#fff'], 80, 230, 6);
    },
    antena(c, r) {
        rect(c, 0, 0, BW, BH, vgrad(c, 0, BH, '#1d2550', '#6d3d78', '#e2674e', '#ffc06a'));
        clouds(c, r, 6, 60, 140, 0.35);
        blob(c, 150, 262, 40, 40, rgrad(c, 150, 262, 40, '#fff6c9', '#ffd36a', 'rgba(255,190,90,0)'));
        path(c, 'M0 360V290L50 268L100 290V262H170V240L214 220L258 240V280H330V250L380 228L430 250V276H480V360Z', '#120c1c');
        const ant = (x, y, s) => {
            path(c, `M${x} ${y}V${y - 90 * s}`, null, '#0c0814', 3 * s);
            for (let i = 0; i < 7; i++) path(c, `M${x - (26 - i * 2.6) * s} ${y - (86 - i * 9) * s}L${x + (26 - i * 2.6) * s} ${y - (92 - i * 9) * s}`, null, '#0c0814', 1.8 * s);
        };
        ant(214, 224, 1.3);
        ant(380, 232, 0.9);
        ant(60, 272, 0.8);
        path(c, 'M0 200Q240 250 480 190M0 214Q240 264 480 206', null, 'rgba(10,6,16,.85)', 1.6);
        for (const [x, y] of [[96, 226], [110, 228], [128, 230], [322, 226]]) blob(c, x, y - 5, 4, 5.4, '#0c0814');
    },
    futebol(c, r) {
        rect(c, 0, 0, BW, 130, vgrad(c, 0, 130, '#4d8cc8', '#cfe3f0'));
        path(c, 'M0 130V96Q40 70 80 100Q110 74 150 98Q200 60 240 100Q290 72 330 98Q390 66 430 100Q460 84 480 100V130Z', vgrad(c, 66, 130, '#2f6a35', '#4f8a45'));
        rect(c, 0, 128, BW, 232, vgrad(c, 128, 360, '#b98a55', '#9a6a38'));
        grass(c, r, 200, '#6d8a35', 420);
        path(c, 'M150 190V96H330V190', null, '#f2f2ea', 5);
        c.strokeStyle = 'rgba(255,255,255,.35)';
        c.lineWidth = 0.8;
        for (let i = 0; i < 14; i++) {
            c.strokeRect(152 + i * 12.6, 98, 0.1, 90);
            if (i < 8) c.strokeRect(152, 98 + i * 12, 176, 0.1);
        }
        const pl = (x, y, s, k, sk, f) => {
            c.save();
            c.translate(x, y);
            c.scale(s * f, s);
            blob(c, 0, 2, 26, 5, 'rgba(50,30,10,.4)');
            path(c, 'M-8 -40L-14 0H-6L0 -26L14 -18L26 -4L32 -10L18 -34L10 -44Z', sk, 'rgba(50,20,0,.4)', 1);
            path(c, 'M-12 -52L-12 -30L2 -28L16 -34L12 -54Z', '#fff', 'rgba(0,0,0,.3)', 1);
            path(c, 'M-13 -86Q0 -92 13 -86L13 -50H-13Z', k, 'rgba(0,0,0,.35)', 1);
            path(c, 'M-12 -84L-30 -62L-25 -58L-10 -72ZM12 -84L32 -72L34 -78L16 -88Z', sk);
            blob(c, 0, -98, 9, 11, sk);
            path(c, 'M-10 -98Q-10 -112 1 -111Q11 -110 10 -98Q4 -106 -10 -98Z', '#1a100a');
            c.restore();
        };
        pl(190, 232, 0.8, '#2a5fc0', '#8f5a38', 1);
        pl(330, 280, 1.15, '#f0c419', '#d59a6c', -1);
        pl(120, 326, 1.3, '#f0c419', '#7a4a2c', 1);
        blob(c, 236, 312, 15, 5, 'rgba(50,30,10,.4)');
        blob(c, 236, 298, 14, 14, rgrad(c, 231, 292, 18, '#fff', '#d3d3cc'), '#333', 1);
        path(c, 'M232 292L240 292L243 299L236 304L229 299Z', '#222');
        path(c, 'M236 304V311M243 299L249 301M229 299L223 301', null, '#222', 1.2);
    },
    caderno(c, r) {
        rect(c, 0, 0, BW, BH, '#fdfbf2');
        for (let y = 40; y < BH; y += 22) rect(c, 0, y, BW, 1, '#a9c6ea');
        rect(c, 60, 0, 1.5, BH, '#e58a8a');
        c.font = font(27, false, true, '"Comic Sans MS", "Segoe Print", "DejaVu Sans", cursive');
        c.fillStyle = '#1f3f9c';
        c.fillText('Rafa ♥ Ju', 84, 88);
        c.font = font(17, false, true, '"Comic Sans MS", "Segoe Print", "DejaVu Sans", cursive');
        c.fillText('prova de matemática 5ª feira!!!', 84, 142);
        c.fillStyle = '#c22b2b';
        c.fillText('(estudar) (sério)', 84, 186);
        path(c, 'M300 60Q280 34 262 58Q252 84 300 112Q348 84 338 58Q320 34 300 60Z', null, '#c22b2b', 2.4);
        path(c, 'M320 250l28 -14l28 14l-28 14ZM320 250v30l28 14v-30M376 250v30l-28 14M330 218l18 -9l18 9', null, '#1f3f9c', 1.6);
        for (let i = 0; i < 5; i++) blob(c, 116 + i * 30, 262 + (i % 2) * 14, 10, 10, null, '#1f3f9c', 1.6);
        for (let i = 0; i < 9; i++) blob(c, 18, 24 + i * 40, 7, 7, '#7a7468');
    }
};
const DATES = { praia: "04 1 18", show: "04 8 21", galera: "04 10 2", cachorro: "04 6 13", espelho: "04 9 27", skate: "04 7 11", lan: "04 9 4", gato: "04 5 30", antena: "04 10 9", futebol: "04 3 14" };

const cache = new Map();
/** Foto pronta (480×360). A câmera mais barata da loja: ruído, vinheta e data laranja. */
export function photo(name) {
    let cv = cache.get(name);
    if (cv) return cv;
    const [k, c] = makeCanvas(BW, BH);
    const r = seeded(name.length * 977 + name.charCodeAt(0) * 31);
    c.save();
    c.lineCap = c.lineJoin = 'round';
    (SCENES[name] || SCENES.antena)(c, r);
    c.restore();
    if (name !== 'caderno') {
        c.fillStyle = rgrad(c, BW / 2, BH / 2, 320, [0, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,16,.38)']);
        c.fillRect(0, 0, BW, BH);
    }
    grain(c, BW, BH, 11, r);
    if (DATES[name]) {
        c.font = font(17, true, false, '"Courier New", "DejaVu Sans Mono", monospace');
        c.textAlign = 'right';
        c.textBaseline = 'alphabetic';
        c.shadowColor = '#ff4a00';
        c.shadowBlur = 5;
        c.fillStyle = '#ffb04a';
        c.fillText(`'${DATES[name]}`, BW - 14, BH - 14);
        c.shadowBlur = 0;
    }
    cache.set(name, k);
    return k;
}

function grain(c, w, h, amp, r) {
    const im = c.getImageData(0, 0, w, h);
    const d = im.data;
    for (let i = 0; i < d.length; i += 4) {
        const n = (r() - 0.5) * amp * 2;
        d[i] += n;
        d[i + 1] += n * 0.8;
        d[i + 2] += n * 1.3;
    }
    c.putImageData(im, 0, 0);
}

export const PHOTO_NAMES = Object.keys(SCENES);

/** Papéis de parede alternativos, pintados em 1024×768. */
export const WALLS = {
    colina: 'Colina (padrão)',
    noite: 'Noite de lua',
    aqua: 'Fluxo azul',
    espaco: 'Galáxia',
    azul: 'Azul liso'
};
export function paintWall(c, id, w, h) {
    const r = seeded(id.length * 131);
    if (id === 'azul') {
        rect(c, 0, 0, w, h, '#3a6ea5');
        return;
    }
    if (id === 'espaco') {
        rect(c, 0, 0, w, h, grad(c, 0, 0, w, h, '#04030d', '#150a33', '#03060f'));
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 260; i++) {
            const a = i * 0.13;
            const d = i * 1.75;
            const x = w * 0.56 + Math.cos(a) * d * 1.25 + (r() - 0.5) * 60;
            const y = h * 0.46 + Math.sin(a) * d * 0.62 + (r() - 0.5) * 50;
            const s = 30 + r() * 70;
            c.fillStyle = rgrad(c, x, y, s, ['rgba(120,80,255,.09)', 'rgba(255,90,160,.08)', 'rgba(70,160,255,.09)'][i % 3], 'rgba(0,0,0,0)');
            c.fillRect(x - s, y - s, s * 2, s * 2);
        }
        c.fillStyle = rgrad(c, w * 0.56, h * 0.46, 150, 'rgba(255,240,210,.9)', 'rgba(255,190,140,.25)', 'rgba(0,0,0,0)');
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
            c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.8})`;
            const s = r() > 0.97 ? 2 : 1;
            c.fillRect(r() * w, r() * h, s, s);
        }
        c.globalCompositeOperation = 'source-over';
        return;
    }
    if (id === 'aqua') {
        rect(c, 0, 0, w, h, grad(c, 0, 0, w, h, '#0b3f8c', '#2f8fe0', '#0a4a9c'));
        for (let i = 0; i < 16; i++) {
            const y = h * (0.15 + i * 0.05);
            c.beginPath();
            c.moveTo(0, y + 120);
            c.bezierCurveTo(w * 0.3, y - 190 + i * 16, w * 0.6, y + 250 - i * 12, w, y - 60);
            c.lineTo(w, y - 40 + i * 3);
            c.bezierCurveTo(w * 0.6, y + 290 - i * 12, w * 0.3, y - 150 + i * 16, 0, y + 150);
            c.fillStyle = `rgba(190,232,255,${0.035 + (i % 4) * 0.02})`;
            c.fill();
        }
        return;
    }
    const night = id === 'noite';
    rect(c, 0, 0, w, h, night ? vgrad(c, 0, h * 0.72, '#050a24', '#12265c', '#3f5f9c') : vgrad(c, 0, h * 0.66, '#2f74d4', '#6fa9ea', '#cfe5f8'));
    if (night) {
        for (let i = 0; i < 420; i++) rect(c, r() * w, r() * h * 0.6, 1.4, 1.4, `rgba(255,255,255,${0.2 + r() * 0.7})`);
        blob(c, 760, 150, 200, 200, rgrad(c, 760, 150, 200, 'rgba(200,220,255,.45)', 'rgba(200,220,255,0)'));
        blob(c, 760, 150, 52, 52, rgrad(c, 745, 136, 74, '#fffdf0', '#dfe4ee', '#a9b4c8'));
        for (const [x, y, s] of [[742, 140, 10], [776, 164, 13], [764, 122, 7], [746, 174, 6]]) blob(c, x, y, s, s * 0.9, 'rgba(120,130,155,.28)');
    }
    c.save();
    c.scale(w / BW, h / BH);
    clouds(c, r, night ? 4 : 10, 20, 120, night ? 0.12 : 0.62);
    c.restore();
    const hill = (d, a, b) => path(c, d, vgrad(c, h * 0.5, h, a, b));
    hill(`M0 ${h * 0.7}Q${w * 0.3} ${h * 0.56} ${w * 0.62} ${h * 0.68}T${w} ${h * 0.6}V${h}H0Z`, night ? '#1a3a4a' : '#7db955', night ? '#0a1a22' : '#4f8f32');
    hill(`M0 ${h * 0.82}Q${w * 0.32} ${h * 0.58} ${w * 0.7} ${h * 0.74}T${w} ${h * 0.78}V${h}H0Z`, night ? '#143038' : '#8fcc55', night ? '#060f12' : '#3f8426');
    c.save();
    c.globalAlpha = 0.25;
    for (let i = 0; i < 2600; i++) {
        const x = r() * w;
        const y = h * 0.74 + r() * h * 0.26;
        c.strokeStyle = night ? '#2a5a5a' : r() > 0.5 ? '#b4e07a' : '#2f6d1c';
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (r() - 0.5) * 6, y - 4 - r() * 8);
        c.stroke();
    }
    c.restore();
}
