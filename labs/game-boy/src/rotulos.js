// Arte das etiquetas dos cartuchos, desenhada em milímetros (42,5 × 37). A faixa de cima é igual em todas.
const L = 42.5, A = 37, FAIXA = 4.6;

function degrade(c, cores, y0 = FAIXA, y1 = A) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    cores.forEach((q, i) => g.addColorStop(i / (cores.length - 1), q));
    return g;
}
const caixa = (c, x, y, w, h, cor) => { c.fillStyle = cor; c.fillRect(x, y, w, h); };
const bola = (c, x, y, r, cor) => { c.fillStyle = cor; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const forma = (c, pts, cor) => { c.fillStyle = cor; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };

/** Título em corpo grande com contorno e sombra dura, ajustado à largura pedida. */
function titulo(c, t, x, y, largura, fonte, cor, { borda = '#000', grossa = 1.3, sombra = '#0008', giro = 0, inclina = 0, alto = 1 } = {}) {
    c.save();
    c.translate(x, y); c.rotate(giro); c.transform(1, 0, -inclina, 1, 0, 0);
    c.font = fonte; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const k = largura / c.measureText(t).width;
    c.scale(k, k * alto);
    c.lineWidth = grossa / k;
    c.fillStyle = c.strokeStyle = sombra; c.save(); c.translate(.55 / k, .75 / k); c.strokeText(t, 0, 0); c.fillText(t, 0, 0); c.restore();
    c.strokeStyle = borda; c.strokeText(t, 0, 0);
    c.fillStyle = cor(c); c.fillText(t, 0, 0);
    c.restore();
}
const ouro = (a, b, t = 80) => c => { const g = c.createLinearGradient(0, -t, 0, 0); g.addColorStop(.15, a); g.addColorStop(.9, b); return g; };

/** Bloco com chanfro, usado nas peças e nos tijolos. */
function bloco(c, x, y, w, h, cor, q = .5) {
    caixa(c, x, y, w, h, cor);
    forma(c, [[x, y], [x + w, y], [x + w - q, y + q], [x + q, y + q], [x + q, y + h - q], [x, y + h]], '#ffffff66');
    forma(c, [[x + w, y], [x + w, y + h], [x, y + h], [x + q, y + h - q], [x + w - q, y + h - q], [x + w - q, y + q]], '#00000055');
}
const mapa = (c, linhas, x, y, p, cor) => linhas.forEach((l, j) => [...l].forEach((q, i) => { if (q !== '.') caixa(c, x + i * p, y + j * p, p * 1.04, p * 1.04, typeof cor === 'string' ? cor : cor[q]); }));

const ARTES = {
    tetris(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#0a1a4f', '#28318f', '#c0407f', '#ff9a57']));
        for (let i = 0; i < 40; i++) bola(c, i * 17.3 % L, FAIXA + i * 7.7 % 17, .12 + i % 3 * .07, '#fff');
        // Cúpulas em contraluz.
        for (const [x, y, r] of [[8, 27.4, 2.4], [14, 24, 3.1], [21.4, 20.6, 3.8], [28.6, 24.6, 3], [34.6, 27.8, 2.3]]) {
            c.fillStyle = '#1a1040'; c.beginPath(); c.moveTo(x, y - r * 2.1); c.bezierCurveTo(x + .5, y - r * 1.2, x + r * 1.35, y - r, x + r, y + r * .3); c.lineTo(x - r, y + r * .3); c.bezierCurveTo(x - r * 1.35, y - r, x - .5, y - r * 1.2, x, y - r * 2.1); c.fill();
            caixa(c, x - r * .72, y, r * 1.44, A - y, '#1a1040'); caixa(c, x - .13, y - r * 2.7, .26, r, '#1a1040'); caixa(c, x - .5, y - r * 2.45, 1, .24, '#1a1040');
            caixa(c, x - .35, y + 2.2, .7, 1.5, '#ffcf6b');
        }
        caixa(c, 0, 31.6, L, A, '#1a1040');
        const p = 2.55;
        for (const [m, x, y, cor] of [[['111', '.1.'], 1.6, 17.6, '#b64ad6'], [['1.', '1.', '11'], 35.6, 14.6, '#ff8a1f'], [['1111'], 0, 34.45, '#28c7e8'], [['11', '11'], 10.2, 31.9, '#ffd22e'], [['.11', '11.'], 15.3, 31.9, '#45c44f'], [['1..', '111'], 22.95, 31.9, '#3e6cf0'], [['11.', '.11'], 30.6, 31.9, '#ea3b3b']]) m.forEach((l, j) => [...l].forEach((q, i) => q === '1' && bloco(c, x + i * p, y + j * p, p, p, cor, .42)));
        titulo(c, 'TETRIS', L / 2, 15.2, 34, '900 100px Outfit', ouro('#fff6c9', '#ffb21f'), { borda: '#13103f', grossa: 1.7, alto: 1.15 });
    },
    snake(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#ffe07a', '#f7b733', '#4c9a3b', '#123d25']));
        for (let i = 0; i < 9; i++) { c.save(); c.translate(i * 5.6 - 1, A + 1); c.rotate((i - 4) * .12); c.fillStyle = i & 1 ? '#1f6b36' : '#2e8a42'; c.beginPath(); c.moveTo(-2.6, 0); c.quadraticCurveTo(-1.6, -9, 0, -14 - i % 3 * 2); c.quadraticCurveTo(1.6, -9, 2.6, 0); c.fill(); c.restore(); }
        const corpo = () => { c.beginPath(); c.moveTo(-3, 33); c.bezierCurveTo(12, 38, 14, 24, 7, 23.5); c.bezierCurveTo(-1, 22.5, 6, 15.6, 18, 19); c.bezierCurveTo(30, 22.6, 20, 33, 29, 32.6); c.bezierCurveTo(37, 32, 38, 26, 33.6, 22.4); };
        c.lineCap = 'round'; c.lineJoin = 'round';
        for (const [w, cor] of [[7, '#0c2c17'], [5.8, '#3fae49'], [3.4, '#74d35d']]) { corpo(); c.lineWidth = w; c.strokeStyle = cor; c.stroke(); }
        corpo(); c.setLineDash([1.1, 2.5]); c.lineCap = 'butt'; c.lineWidth = 5.8; c.strokeStyle = '#1c6f33aa'; c.stroke(); c.setLineDash([]);
        c.save(); c.translate(32.4, 20.6); c.rotate(-.6);
        for (const [e, cor] of [[.6, '#0c2c17'], [0, '#4dbf52']]) { c.fillStyle = cor; c.beginPath(); c.ellipse(0, 0, 4.4 + e, 3.7 + e, 0, 0, 7); c.fill(); }
        for (const s of [-1, 1]) { bola(c, 1.4, s * 2, 1.35, '#fff'); bola(c, 1.8, s * 2, .72, '#111'); bola(c, 3.8, s * .7, .22, '#0c2c17'); }
        c.strokeStyle = '#e02c3c'; c.lineWidth = .6; c.beginPath(); c.moveTo(4.4, 0); c.lineTo(7, 0); c.lineTo(8, -.8); c.moveTo(7, 0); c.lineTo(8, .8); c.stroke(); c.restore();
        bola(c, 21.4, 27.6, 2.5, '#7c0f1c'); bola(c, 21.1, 27.3, 2.3, '#e8323f'); bola(c, 20.4, 26.5, .6, '#ffb3b3'); caixa(c, 21, 24, .4, 1.4, '#4a2a12'); forma(c, [[21.3, 24.6], [23.4, 23.2], [23, 25]], '#57b346');
        titulo(c, 'SNAKE', L / 2, 14.2, 31, '400 100px "Titan One"', ouro('#fbffd0', '#8fe04a'), { borda: '#123d25', grossa: 1.7 });
    },
    tijolada(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#3a0f2a', '#7d1f38', '#e2582f']));
        for (let j = 0; j < 7; j++) for (let i = -1; i < 7; i++) {
            const x = i * 7.2 + (j & 1 ? 3.6 : 0), y = FAIXA + j * 3.5, d = Math.hypot(x + 3.4 - 27, y - 25);
            if (d < 8.4) continue;
            bloco(c, x, y, 7, 3.3, ['#d9552b', '#c5442a', '#e4693a'][(i + j * 2 + 9) % 3], .4);
        }
        for (const [x, y, g, s] of [[19, 22, .5, 1.6], [34.6, 20.4, -.4, 1.9], [22.5, 28.6, .9, 1.3], [36, 27, .2, 1.4]]) { c.save(); c.translate(x, y); c.rotate(g); bloco(c, -s, -s / 2, s * 2, s, '#f0834a', .25); c.restore(); }
        forma(c, [[7, 37], [13, 37], [28.4, 22.4], [26, 20.6]], '#ffd36b66'); forma(c, [[9, 37], [12, 37], [28, 23.4], [26.4, 22]], '#fff2b0aa');
        bola(c, 27.6, 22.2, 3.3, '#7a3a10'); bola(c, 27.6, 22.2, 2.9, '#ffd447'); bola(c, 26.7, 21.2, .9, '#fff');
        c.fillStyle = '#15233f'; c.beginPath(); c.roundRect(2.6, 32.6, 17.4, 3.4, 1.7); c.fill(); c.fillStyle = '#4aa8ff'; c.beginPath(); c.roundRect(3.1, 33, 16.4, 2.5, 1.2); c.fill(); caixa(c, 5, 33.4, 12.6, .6, '#cfe8ff');
        titulo(c, 'TIJOLADA', L / 2, 15.8, 38, '400 100px "Titan One"', ouro('#ffffff', '#ffd447'), { borda: '#2a0a1d', grossa: 1.8, giro: -.05 });
    },
    invasores(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#03040d', '#0c1140', '#3a1470']));
        for (let i = 0; i < 70; i++) bola(c, i * 13.7 % L, FAIXA + i * 9.1 % 32, .08 + i % 4 * .06, i % 5 ? '#fff' : '#8fd6ff');
        c.save(); c.shadowColor = '#5cff7a'; c.shadowBlur = 40;
        mapa(c, ['..1.....1..', '...1...1...', '..1111111..', '.11.111.11.', '11111111111', '1.1111111.1', '1.1.....1.1', '...11.11...'], 13.6, 16.6, 1.4, '#6dff86'); c.restore();
        mapa(c, ['...11...', '..1111..', '.111111.', '11.11.11', '11111111', '..1..1..', '.1.11.1.', '1.1..1.1'], 2.6, 19.4, .82, '#ff6fd0');
        mapa(c, ['...1111...', '.11111111.', '1111111111', '111..11..1', '1111111111', '..11..11..', '.11.11.11.', '11......11'], 33, 20, .82, '#5fd0ff');
        for (const x of [6.2, 36.8]) { caixa(c, x, 27.4, .5, 4, '#ffe45c'); }
        caixa(c, 21, 28.6, .7, 3.2, '#fff');
        mapa(c, ['.....1.....', '....111....', '....111....', '.111111111.', '11111111111', '11111111111'], 17.4, 32.6, .72, '#ffb13d');
        titulo(c, 'INVASORES', L / 2, 13, 37, '400 100px "Press Start 2P"', ouro('#ffffff', '#6dff86'), { borda: '#101a55', grossa: 1.2, alto: 1.35 });
    },
    comecome(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#1b0b45', '#0a0a2a']));
        c.lineJoin = 'round'; c.strokeStyle = '#2f6bff'; c.lineWidth = .7;
        for (const [x, y, w, h] of [[-3, 18, 12, 4], [12.4, 18, 17.6, 4], [33.4, 18, 14, 4], [-3, 31.4, 17, 9], [17.4, 31.4, 7.6, 9], [28.4, 31.4, 18, 9]]) { c.beginPath(); c.roundRect(x, y, w, h, 1.3); c.stroke(); }
        for (let i = 0; i < 5; i++) bola(c, 24 + i * 4.2, 26.7, i === 4 ? 1.15 : .5, '#ffd9b0');
        c.fillStyle = '#ffd91f'; c.beginPath(); c.moveTo(14.6, 26.7); c.arc(16.4, 26.7, 4.3, .58, Math.PI * 2 - .58); c.fill(); bola(c, 16.8, 24.3, .55, '#1b0b45');
        [['#ff4a4a', 1.4], ['#38d6e8', 7]].forEach(([cor, x]) => {
            c.fillStyle = cor; c.beginPath(); c.arc(x + 2.5, 25.4, 2.5, Math.PI, 0); c.lineTo(x + 5, 30); for (let i = 0; i < 3; i++) { c.lineTo(x + 5 - (i + .5) * 1.667, 29.1); c.lineTo(x + 5 - (i + 1) * 1.667, 30); } c.fill();
            for (const e of [1.6, 3.6]) { bola(c, x + e, 25.4, .8, '#fff'); bola(c, x + e + .28, 25.4, .4, '#152a9c'); }
        });
        titulo(c, 'COME-COME', L / 2, 14.4, 38, '400 100px "Titan One"', ouro('#fff7a8', '#ffb400'), { borda: '#c2204a', grossa: 1.8 });
    },
    zeca(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#2aa4f4', '#8fdcff', '#e9fbff']));
        for (const [x, y, k] of [[4, 17.6, 1], [33, 19.6, 1.2]]) for (const [a, b, r] of [[0, 0, 1.8], [2.2, -.8, 2.3], [4.6, 0, 1.8]]) bola(c, x + a * k, y + b * k, r * k, '#fff');
        bola(c, 8, 42, 13, '#54b54a'); bola(c, 34, 43, 14.6, '#6cca52'); bola(c, 21, 46, 14, '#3f9a41');
        caixa(c, 0, 33, L, 4, '#8a5427'); caixa(c, 0, 32.4, L, 1.5, '#63cf4e'); for (let i = 0; i < 15; i++) caixa(c, i * 3 + i % 2, 34.7 + i % 2, 1.1, .6, '#6b3d18');
        // Boné amarelo virado para trás, camiseta listrada e bermuda jeans.
        const P = { a: '#ffc928', o: '#d98a12', b: '#d9935f', s: '#b9713f', h: '#2b1a14', e: '#fff', p: '#1c1410', v: '#1fa67a', w: '#f4f7f2', j: '#2f5fb8', k: '#234a92', t: '#e8462f', u: '#fff' };
        mapa(c, ['....aaaaa.....', '...aaaaaaa....', '.ooaaaaaaaa...', '.oohhaahbbb...', '...hbbbepbp...', '...sbbbbbbbb..', '....bbbbeeb...', 'bb.vvvvvvv....', '.bbwwwwwwwbb..', '...vvvvvvv.bb.', '...wwwwwww....', '..jjjjkjjjj...', '..jjj...jjjb..', '.bbb......bbt.', 'ttu.......uut.'], 13.6, 16.4, 1.05, P);
        for (const [x, y] of [[8.6, 25.6], [32.8, 26.6], [36.6, 24.4]]) { bola(c, x, y, 1.5, '#a86400'); bola(c, x, y, 1.2, '#ffd93b'); caixa(c, x - .25, y - .7, .5, 1.4, '#c98a00'); }
        titulo(c, 'PULA ZECA', L / 2, 14, 38, '400 100px "Titan One"', ouro('#fffbd0', '#ffc21f'), { borda: '#b3261e', grossa: 1.8, giro: -.04 });
    },
    turbo(c) {
        caixa(c, 0, 0, L, A, degrade(c, ['#2b1055', '#a8327a', '#ff7a45', '#ffd06b'], FAIXA, 25));
        bola(c, 28, 21, 5.4, '#ffe9a0');
        for (const [x, h, w, cor] of [[3, 7, 12, '#4b1a5e'], [15, 10, 15, '#5c2069'], [38, 9, 14, '#4b1a5e']]) forma(c, [[x - w / 2, 25], [x, 25 - h], [x + w / 2, 25]], cor);
        caixa(c, 0, 24.6, L, 13, '#3c6b34');
        forma(c, [[19.6, 24.6], [23, 24.6], [49, 37], [-7, 37]], '#3a3a44');
        for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + .5) / 6, f = t => 24.6 + t * t * 12.4, e = (t, s) => 21.3 + s * (1.7 + t * t * 26.5); for (const s of [-1, 1]) forma(c, [[e(a, s), f(a)], [e(a, s * .9), f(a)], [e(b, s * .9), f(b)], [e(b, s), f(b)]], i & 1 ? '#fff' : '#e23434'); }
        c.save(); c.translate(17.6, 27.6);
        caixa(c, -7.4, -3.6, 14.8, 1.7, '#fff'); caixa(c, -7.4, -2.2, 14.8, .5, '#e23434'); caixa(c, -1.6, -2, 3.2, 2, '#1c1c22');
        for (const s of [-1, 1]) { c.fillStyle = '#17171c'; c.beginPath(); c.roundRect(s * 7 - 2.1, .2, 4.2, 6, 1); c.fill(); caixa(c, s * 7 - 1.4, 1.1, 2.8, .5, '#4b4b55'); }
        forma(c, [[-4.8, 5.4], [-3.8, 1.2], [-1.8, -.6], [1.8, -.6], [3.8, 1.2], [4.8, 5.4]], '#d81f2f'); forma(c, [[-1.8, -.6], [1.8, -.6], [1.4, 1.2], [-1.4, 1.2]], '#ffd93b'); bola(c, 0, -.3, 1.25, '#fff'); caixa(c, -1.1, -.4, 2.2, .7, '#14213d'); caixa(c, -3, 3.4, 6, .9, '#8c0f1e'); caixa(c, -4.8, 5, 9.6, 1, '#15151a');
        c.restore();
        titulo(c, 'TURBO GP', L / 2, 14.4, 37, '400 100px Audiowide', ouro('#ffffff', '#ffcf3f'), { borda: '#2b1055', grossa: 1.7, inclina: .16 });
    }
};
const CODIGO = { tetris: 'TR', snake: 'SK', tijolada: 'TJ', invasores: 'IV', comecome: 'CC', zeca: 'PZ', turbo: 'TG' };

export const FONTES = ['300 10px Outfit', '500 10px Outfit', '600 10px Outfit', '800 10px Outfit', '900 10px Outfit', '700 10px Oxanium', '400 10px "Titan One"', '400 10px Audiowide', '400 10px "Press Start 2P"'];

export function rotulo(id) {
    return c => {
        c.save();
        ARTES[id](c);
        c.restore();
        caixa(c, 0, 0, L, FAIXA, '#c9c7cb');
        caixa(c, 0, FAIXA - .25, L, .25, '#0006');
        c.fillStyle = '#2d2b6b'; c.textBaseline = 'alphabetic';
        c.save(); c.scale(.1, .1);
        c.font = '800 23px Outfit'; c.fillText('Nintendo', 16, 31);
        c.save(); c.translate(122, 32); c.transform(1, 0, -.12, 1, 0, 0); c.font = '700 29px Outfit'; c.scale(.86, 1); c.fillText('GAME BOY', 0, 0); c.restore();
        c.font = '600 15px Outfit'; c.fillStyle = '#55535c'; c.textAlign = 'right'; c.fillText(`DMG-${CODIGO[id]}-BRA`, 409, 29);
        c.restore();
        // Brilho do papel couché.
        const g = c.createLinearGradient(0, 0, L, A); g.addColorStop(0, '#ffffff24'); g.addColorStop(.45, '#ffffff00'); g.addColorStop(1, '#0000001c');
        c.fillStyle = g; c.fillRect(0, 0, L, A);
    };
}
