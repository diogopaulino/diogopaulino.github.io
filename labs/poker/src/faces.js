/**
 * Arte do baralho e das fichas, desenhada em canvas e usada como textura.
 * Carta 250 × 350 unidades (5:7) com índice jumbo, legível mesmo pequena.
 */

import { RANK_LABEL, parseCard } from './engine.js?v=6';

const W = 250;
const H = 350;
const RED = '#c2141f';
const BLACK = '#14151c';
const INK = '#1a1720';
const GOLD = '#e0a92e';
const BLUE = '#1f3f8f';
const SKIN = '#f5dcbf';
const INDEX_FONT = '"Outfit", "Helvetica Neue", Arial, sans-serif';

const inkOf = (suit) => (suit === 'h' || suit === 'd' ? RED : BLACK);

/** Naipes em um quadrado de −1 a 1, com o centro óptico na origem. */
const SUIT_PATH = {
    h: 'M0 .92C-.22 .62-.95 .18-.95-.36-.95-.72-.69-.92-.45-.92-.2-.92-.05-.74 0-.52.05-.74.2-.92.45-.92.69-.92.95-.72.95-.36.95.18.22.62 0 .92Z',
    d: 'M0-1C.2-.62.46-.27.74 0 .46.27.2.62 0 1-.2.62-.46.27-.74 0-.46-.27-.2-.62 0-1Z',
    s: 'M0-.95C.2-.6.92-.2.92.28.92.62.68.78.45.78.27.78.13.68.06.52.08.74.16.87.34.95H-.34C-.16.87-.08.74-.06.52-.13.68-.27.78-.45.78-.68.78-.92.62-.92.28-.92-.2-.2-.6 0-.95Z',
    c: 'M0-.94C.27-.94.47-.74.47-.48.47-.31.39-.17.27-.08.35-.12.43-.14.52-.14.79-.14.98 .06.98.31.98.57.78.76.52.76.31.76.14.65.06.47.08.72.17.87.35.95H-.35C-.17.87-.08.72-.06.47-.14.65-.31.76-.52.76-.78.76-.98.57-.98.31-.98.06-.79-.14-.52-.14-.43-.14-.35-.12-.27-.08-.39-.17-.47-.31-.47-.48-.47-.74-.27-.94 0-.94Z'
};
const suitPaths = {};
function suitPath(suit) {
    return suitPaths[suit] ||= new Path2D(SUIT_PATH[suit]);
}

function pip(ctx, suit, x, y, size, flip = false, color = inkOf(suit)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 2, (flip ? -1 : 1) * size / 2);
    ctx.fillStyle = color;
    ctx.fill(suitPath(suit));
    ctx.restore();
}

/** Repete o desenho girado em 180°, como em toda carta de baralho. */
function twice(ctx, draw) {
    for (let i = 0; i < 2; i++) {
        ctx.save();
        if (i) {
            ctx.translate(W, H);
            ctx.rotate(Math.PI);
        }
        draw(ctx);
        ctx.restore();
    }
}

/* Colunas e linhas das pintas. A borda esquerda fica livre para o índice. */
const L = 96;
const C = 125;
const R = 154;
const PIPS = {
    2: [[C, 66]],
    3: [[C, 66]],
    4: [[L, 66], [R, 66]],
    5: [[L, 66], [R, 66]],
    6: [[L, 66], [R, 66]],
    7: [[L, 66], [R, 66]],
    8: [[L, 66], [R, 66]],
    9: [[L, 60], [R, 60], [L, 137], [R, 137]],
    T: [[L, 60], [R, 60], [L, 137], [R, 137], [C, 98]]
};
/** Pintas sobre a linha do meio ou de um lado só, fora da simetria. */
const PIPS_ONCE = { 3: [[C, 175]], 5: [[C, 175]], 6: [[L, 175], [R, 175]], 7: [[L, 175], [R, 175], [C, 120]], 8: [[L, 175], [R, 175], [C, 120], [C, 230, true]], 9: [[C, 98]] };

function index(ctx, rank, suit) {
    ctx.save();
    ctx.fillStyle = inkOf(suit);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.translate(39, 77);
    const label = RANK_LABEL[rank];
    ctx.font = `600 82px ${INDEX_FONT}`;
    const fit = Math.min(.92, 58 / ctx.measureText(label).width);
    ctx.scale(fit, 1);
    ctx.fillText(label, 0, 0);
    ctx.restore();
    pip(ctx, suit, 39, 114, 46);
}

function stroke(ctx, width = 1.6, color = INK) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
}

function shape(ctx, d, fill, width = 1.6) {
    const path = new Path2D(d);
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
    }
    if (width) {
        ctx.lineWidth = width;
        ctx.strokeStyle = INK;
        ctx.stroke(path);
    }
}

/** Faixas inclinadas dentro de um recorte, para brocados e mangas. */
function stripes(ctx, clip, colors, step, angle) {
    ctx.save();
    ctx.clip(new Path2D(clip));
    ctx.translate(60, 100);
    ctx.rotate(angle);
    for (let i = -22; i < 22; i++) {
        ctx.fillStyle = colors[(i + 44) % colors.length];
        ctx.fillRect(i * step, -200, step + .4, 400);
    }
    ctx.restore();
}

/**
 * Figura de corte em uma caixa de 120 × 119 (metade de cima). A cor do manto
 * troca com o naipe para que as doze figuras fiquem diferentes entre si.
 */
function court(ctx, rank, suit) {
    const warm = suit === 'h' || suit === 'c';
    const robe = warm ? RED : BLUE;
    const lining = warm ? BLUE : RED;
    const hair = { K: '#efe6d3', Q: '#b8641c', J: '#d99a34' }[rank];

    // Manto, mangas listradas e painel central.
    const body = 'M-2 122V96C4 80 22 72 40 67L60 74 80 67C98 72 116 80 122 96V122Z';
    shape(ctx, body, robe);
    stripes(ctx, 'M-2 122V96C4 82 16 76 26 72L34 122Z', [GOLD, robe, INK, robe], 5, .5);
    stripes(ctx, 'M122 122V96C116 82 104 76 94 72L86 122Z', [GOLD, robe, INK, robe], 5, -.5);
    shape(ctx, 'M26 72 34 122M94 72 86 122', null, 1.4);
    shape(ctx, 'M42 68 36 122H84L78 68 60 80Z', GOLD);
    stripes(ctx, 'M46 72 42 122H78L74 72 60 82Z', [lining, '#f6e7bd'], 6.5, .78);
    stripes(ctx, 'M53 79 52 122H68L67 79 60 84Z', [GOLD, INK, GOLD, robe], 3.6, -.78);
    shape(ctx, 'M46 72 42 122M74 72 78 122M53 79 52 122M67 79 68 122', null, 1.2);
    for (const y of [90, 103, 116]) pip(ctx, suit, 60, y, 8, false, '#fff6df');

    // Gola de arminho.
    shape(ctx, 'M30 74C38 88 50 93 60 94 70 93 82 88 90 74L78 64C72 72 66 75 60 75 54 75 48 72 42 64Z', '#fffaf0');
    ctx.fillStyle = INK;
    for (const [x, y] of [[40, 75], [47, 82], [55, 86], [65, 86], [73, 82], [80, 75]]) ctx.fillRect(x - .9, y - 2.6, 1.8, 5.2);

    // Cabelo atrás do rosto.
    if (rank === 'K') shape(ctx, 'M38 34C31 44 32 60 40 68 46 66 47 58 45 50M82 34C89 44 88 60 80 68 74 66 73 58 75 50', hair);
    else if (rank === 'Q') shape(ctx, 'M42 28C28 38 27 60 34 76 42 78 48 70 47 58L73 58C72 70 78 78 86 76 93 60 92 38 78 28Z', hair);
    else shape(ctx, 'M42 30C34 40 34 56 40 63 46 64 49 60 48 54L72 54C71 60 74 64 80 63 86 56 86 40 78 30Z', hair);

    // Rosto.
    shape(ctx, 'M52 62V72C56 76 64 76 68 72V62Z', SKIN, 1.2);
    shape(ctx, 'M45 34C44 52 50 66 60 67 70 66 76 52 75 34 74 28 46 28 45 34Z', SKIN);
    ctx.fillStyle = 'rgba(196, 92, 60, .22)';
    ctx.beginPath();
    ctx.ellipse(50.5, 51, 3.4, 2.6, 0, 0, 7);
    ctx.ellipse(69.5, 51, 3.4, 2.6, 0, 0, 7);
    ctx.fill();
    shape(ctx, 'M48.5 41C51 39 54 39 56 40.6M64 40.6C66 39 69 39 71.500 41', null, 1.5);
    shape(ctx, 'M49.500 45.500C51.500 43.700 54.500 43.700 56 45.500 54.500 46.900 51.500 46.900 49.500 45.500ZM64 45.500C65.500 43.700 68.500 43.700 70.500 45.500 68.500 46.900 65.500 46.900 64 45.500Z', '#fff', 1);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(53, 45.400, 1.4, 0, 7);
    ctx.arc(67.200, 45.400, 1.4, 0, 7);
    ctx.fill();
    shape(ctx, 'M61 43 63 52.500 59.500 53.500', null, 1.1);
    if (rank === 'K') {
        shape(ctx, 'M45 48C44 62 50 77 60 81 70 77 76 62 75 48 72 55 68 57.500 60 56.500 52 57.500 48 55 45 48Z', hair);
        shape(ctx, 'M51 60C53 68 56 74 60 77M69 60C67 68 64 74 60 77M60 62V78', null, .9);
        shape(ctx, 'M55.500 59.500C58 58.200 62 58.200 64.500 59.500 62 61.500 58 61.500 55.500 59.500Z', '#b5283a', .8);
    } else {
        shape(ctx, 'M55.500 58C58 56.200 59.500 57.200 60 57.600 60.500 57.200 62 56.200 64.500 58 62 60.800 58 60.800 55.500 58Z', '#b5283a', .8);
    }

    // Coroa do rei e da dama, gorro com pena do valete.
    if (rank === 'K') {
        shape(ctx, 'M38 33 33 7 46 18 60 3 74 18 87 7 82 33C68 28 52 28 38 33Z', GOLD);
        shape(ctx, 'M45 30 43 20 60 11 77 20 75 30C66 27 54 27 45 30Z', robe, 1);
        shape(ctx, 'M38 33C52 28 68 28 82 33L81 38C68 33 52 33 39 38Z', '#fffaf0');
        for (const x of [33, 60, 87]) dot(ctx, x, x === 60 ? 2.5 : 6, 3.4, lining);
    } else if (rank === 'Q') {
        shape(ctx, 'M42 31 38 13 48 21 53 9 60 19 67 9 72 21 82 13 78 31C67 27 53 27 42 31Z', GOLD);
        shape(ctx, 'M42 31C53 27 67 27 78 31L77.500 35.500C67 31 53 31 42.500 35.500Z', lining, 1.2);
        for (const [x, y] of [[38, 12], [53, 8], [67, 8], [82, 12]]) dot(ctx, x, y, 2.7, '#fffaf0');
        for (const x of [50, 60, 70]) dot(ctx, x, 31.200 - (x === 60 ? .6 : 0), 1.500, GOLD);
    } else {
        shape(ctx, 'M40 33C36 18 46 8 62 8 80 8 88 18 84 28 70 24 54 26 40 33Z', robe);
        shape(ctx, 'M40 33C54 26 70 24 84 28L83 33C70 29 54 31 41 38Z', GOLD);
        shape(ctx, 'M76 24C80 8 92 1 106 4 104 14 94 22 78 27 86 19 94 12 100 8', '#fffaf0');
    }

    // Atributo: espada, flor ou alabarda.
    if (rank === 'K') {
        shape(ctx, 'M103 80V12L107 3 111 12V80Z', '#dfe6ee');
        shape(ctx, 'M107 8V78', null, .9);
        shape(ctx, 'M95 78H119V84H95ZM104 84H110V98H104Z', GOLD);
        hand(ctx, 107, 92);
    } else if (rank === 'Q') {
        shape(ctx, 'M16 96C15 82 16 72 18 60', null, 2.2);
        shape(ctx, 'M17 78C10 76 6 71 6 65 13 66 17 71 17 78Z', '#2f7a47', 1.1);
        for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2;
            dot(ctx, 18 + Math.cos(a) * 6.2, 51 + Math.sin(a) * 6.2, 5.2, i % 2 ? '#fffaf0' : RED);
        }
        dot(ctx, 18, 51, 4.2, GOLD);
        hand(ctx, 17, 92);
    } else {
        shape(ctx, 'M12 122V6H17V122Z', '#a86a2f');
        shape(ctx, 'M14.500-2 19 10 17 22H12L10 10ZM17 14C28 12 33 20 32 34 26 27 22 26 17 28Z', '#dfe6ee');
        hand(ctx, 15, 92);
    }
}

function dot(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = fill;
    ctx.fill();
    stroke(ctx, 1);
}

function hand(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    shape(ctx, 'M-8-5C-3-8 5-8 9-5 11 0 9 7 5 9-2 10-8 7-9 2Z', SKIN, 1.2);
    shape(ctx, 'M-7-1H8M-7 3H7', null, .9);
    ctx.restore();
}

function paper(ctx) {
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);
}

export function drawFace(canvas, cardId) {
    const { rank, suit } = parseCard(cardId);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.lineJoin = ctx.lineCap = 'round';
    paper(ctx);
    if ('JQK'.includes(rank)) {
        const [x, y, w, h] = [72, 32, 106, 286];
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.fillStyle = '#fdf6e0';
        ctx.fill();
        ctx.clip();
        twice(ctx, () => {
            ctx.beginPath();
            ctx.rect(x, y, w, h / 2);
            ctx.clip();
            ctx.translate(x - 10 * 1.05, y + 10);
            ctx.scale(1.05, 1.13);
            court(ctx, rank, suit);
        });
        ctx.restore();
        ctx.strokeStyle = '#26356b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
    } else if (rank === 'A') {
        const size = suit === 's' ? 128 : 92;
        pip(ctx, suit, C + 8, H / 2, size);
        if (suit === 's') {
            pip(ctx, suit, C + 8, H / 2 + 6, 62, false, '#fbf9f3');
            pip(ctx, suit, C + 8, H / 2 + 6, 48, false, BLACK);
        }
    } else {
        const draw = (list) => { for (const [x, y, flip] of list || []) pip(ctx, suit, x, y, 47, flip); };
        twice(ctx, () => draw(PIPS[rank]));
        draw(PIPS_ONCE[rank]);
    }
    twice(ctx, () => index(ctx, rank, suit));
}

/** Verso azul-marinho com guilhochê e medalhão. */
export function drawBack(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    paper(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(13, 13, W - 26, H - 26, 9);
    ctx.fillStyle = '#7d1420';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 233, 214, .62)';
    ctx.lineWidth = 1.15;
    // Rede de círculos entrelaçados, como em cédulas e baralhos de cassino.
    const step = 23.7;
    for (let y = -1; y < 17; y++) {
        for (let x = -1; x < 12; x++) {
            for (const r of [step * .72, step * .5]) {
                ctx.beginPath();
                ctx.arc(x * step + (y % 2) * step / 2, y * step * .96, r, 0, 7);
                ctx.stroke();
            }
        }
    }
    ctx.restore();
    ctx.strokeStyle = '#fbf1e4';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(21, 21, W - 42, H - 42, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(W / 2, H / 2, 47, 60, 0, 0, 7);
    ctx.fillStyle = '#5d0c17';
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(W / 2, H / 2, 41, 54, 0, 0, 7);
    ctx.stroke();
    pip(ctx, 's', W / 2, H / 2, 54, false, '#f3cf8a');
}

/** Cor base, marcas da borda e tinta do valor em cada ficha. */
export const CHIP_STYLE = {
    1: ['#e9e4d8', '#2b5fae', '#1c2430'],
    5: ['#b3161d', '#f3ead8', '#7d0d12'],
    10: ['#1d4f9e', '#f3ead8', '#123468'],
    25: ['#14733f', '#f3ead8', '#0b4b28'],
    100: ['#17171b', '#e8dcc0', '#17171b'],
    500: ['#5b2a86', '#f1d58c', '#3d1a5c'],
    1000: ['#c98a1b', '#2a1c10', '#6e4508']
};
const SPOTS = 6;

/**
 * Textura única da ficha: o quadrado de cima é a face (512) e a faixa de
 * baixo (64) é a borda, com as marcas alinhadas às da face.
 */
export function drawChip(canvas, denom) {
    const [base, spot, ink] = CHIP_STYLE[denom];
    const ctx = canvas.getContext('2d');
    canvas.width = 512;
    canvas.height = 576;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 576);
    ctx.save();
    ctx.translate(256, 256);
    for (let i = 0; i < SPOTS; i++) {
        ctx.save();
        ctx.rotate(i / SPOTS * Math.PI * 2);
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.arc(0, 0, 262, -.17, .17);
        ctx.arc(0, 0, 196, .17, -.17, true);
        ctx.fill();
        ctx.fillStyle = base;
        ctx.beginPath();
        ctx.arc(0, 0, 244, -.055, .055);
        ctx.arc(0, 0, 212, .055, -.055, true);
        ctx.fill();
        ctx.restore();
    }
    // Relevo moldado: anel de naipes em baixo contraste.
    ctx.globalAlpha = .28;
    for (let i = 0; i < 24; i++) {
        ctx.save();
        ctx.rotate((i + .5) / 24 * Math.PI * 2);
        ctx.translate(0, -180);
        pip(ctx, 'shdc'[i % 4], 0, 0, 20, false, i % 2 ? '#000' : '#fff');
        ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const [r, color, width] of [[163, 'rgba(0,0,0,.35)', 5], [159, 'rgba(255,255,255,.25)', 2]]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 7);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 156, 0, 7);
    ctx.fillStyle = '#f6efdf';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 143, 0, 7);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${denom >= 1000 ? 112 : denom >= 100 ? 138 : 172}px ${INDEX_FONT}`;
    ctx.fillText(String(denom), 0, 8);
    for (const y of [-104, 104]) pip(ctx, 's', 0, y, 30, y > 0, ink);
    ctx.restore();

    ctx.fillStyle = base;
    ctx.fillRect(0, 512, 512, 64);
    for (let i = 0; i <= SPOTS; i++) {
        const x = i / SPOTS * 512;
        ctx.fillStyle = spot;
        ctx.fillRect(x - 15, 512, 30, 64);
        ctx.fillStyle = base;
        ctx.fillRect(x - 4, 512, 8, 64);
    }
}

export function drawDealer(canvas) {
    canvas.width = 512;
    canvas.height = 576;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f7f3e8';
    ctx.fillRect(0, 0, 512, 576);
    ctx.beginPath();
    ctx.arc(256, 256, 206, 0, 7);
    ctx.strokeStyle = '#20202a';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.fillStyle = '#15151c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 300px ${INDEX_FONT}`;
    ctx.fillText('D', 256, 272);
}
