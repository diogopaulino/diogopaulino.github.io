/* Cenário desenhado em código, em unidades da tela (640 × 400).
   Cada tela é pintada uma única vez em um canvas próprio; a partida só copia o
   resultado. A luz segue o relógio: amanhece no início e anoitece no fim. */
import { CENTER, FLOOR, GROUND, HEIGHT, HOLES, PIT, WIDTH, wallX } from './game.js?v=1';

export const SOIL = 276;
const TAU = Math.PI * 2;
const PATH = 238;

export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const css = (c, alpha = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
const hex = value => [value >> 16, value >> 8 & 255, value & 255];

export function random(seed) {
    let s = seed * 2654435761 >>> 0;
    return () => {
        s = s + 0x6D2B79F5 >>> 0;
        let t = Math.imul(s ^ s >>> 15, 1 | s);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

/* [momento, céu alto, céu médio, horizonte, névoa, folha clara, folha, folha
   escura, terra, astro, altura do astro, noite] */
const DAY = [
    [0, 0x3d6f8e, 0xe9a879, 0xffe0a3, 0xf0c493, 0x8fae4a, 0x3f7a44, 0x12352c, 0x9a6b43, 0xfff0c0, 150, 0],
    [.3, 0x2b86a8, 0x86cfc6, 0xe6f2c8, 0xbfe2c4, 0x9acb52, 0x3c8a48, 0x0f3a2c, 0xa8774a, 0xfffbe0, 62, 0],
    [.6, 0x3f7fa3, 0xf0b46a, 0xffe39a, 0xf3cf8e, 0xb3b84a, 0x4b8040, 0x173a28, 0xa86f3f, 0xfff0b8, 96, 0],
    [.8, 0x2f2f63, 0xc85f5f, 0xffa766, 0xd98a72, 0x8f7f4a, 0x3a5f48, 0x122a30, 0x84543f, 0xffc48a, 168, .25],
    [1, 0x060d24, 0x143a56, 0x4f8a8c, 0x3d6f7c, 0x3f7f6a, 0x1d4f4c, 0x071a24, 0x4a4346, 0xf2f6ff, 78, 1]
].map(([at, ...values]) => ({ at, colors: values.slice(0, 9).map(hex), sun: values[9], night: values[10] }));

export const TONES = 24;
export function toneAt(step) {
    const t = Math.min(1, step / TONES);
    let i = 0;
    while (i < DAY.length - 2 && DAY[i + 1].at < t) i++;
    const a = DAY[i], b = DAY[i + 1];
    const k = (t - a.at) / (b.at - a.at);
    const [high, middle, low, haze, lit, leaf, dark, earth, star] = a.colors.map((c, n) => mix(c, b.colors[n], k));
    return {
        high, middle, low, haze, lit, leaf, dark, earth, star,
        sun: a.sun + (b.sun - a.sun) * k, night: a.night + (b.night - a.night) * k
    };
}

export function linear(ctx, x0, y0, x1, y1, ...stops) {
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
    return gradient;
}
export function radial(ctx, x, y, r, ...stops) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
    return gradient;
}

/* --- Folhagem. As funções só acumulam contornos no caminho atual: centenas de
   folhas saem em um único fill por tom. */
function leaf(ctx, x, y, angle, length, width) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const mx = x + c * length * .45, my = y + s * length * .45;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx - s * width, my + c * width, x + c * length, y + s * length);
    ctx.quadraticCurveTo(mx + s * width, my - c * width, x, y);
}

function frond(ctx, x, y, angle, length, droop) {
    const count = 15;
    let px = x, py = y, a = angle;
    for (let i = 0; i < count; i++) {
        const t = i / count;
        a += droop / count * (Math.cos(angle) < 0 ? -1 : 1);
        px += Math.cos(a) * length / count;
        py += Math.sin(a) * length / count;
        const size = length * .3 * Math.sin(Math.PI * (t * .82 + .16));
        leaf(ctx, px, py, a + 1 - t * .5, size, size * .13);
        leaf(ctx, px, py, a - 1 + t * .5, size, size * .13);
    }
    leaf(ctx, x, y, angle + droop * .5 * (Math.cos(angle) < 0 ? -1 : 1), length * .96, 2);
}

function palm(ctx, x, base, height, rng) {
    const lean = (rng() - .5) * height * .3;
    const top = base - height, w = height * .032 + 1;
    ctx.beginPath();
    ctx.moveTo(x - w * 1.5, base);
    ctx.quadraticCurveTo(x + lean * .2 - w, base - height * .5, x + lean - w * .7, top);
    ctx.lineTo(x + lean + w * .7, top);
    ctx.quadraticCurveTo(x + lean * .2 + w, base - height * .5, x + w * 1.5, base);
    const fronds = 8 + (rng() * 3 | 0);
    for (let i = 0; i < fronds; i++) {
        const angle = -Math.PI * (.02 + .96 * (i + .5) / fronds) + (rng() - .5) * .2;
        frond(ctx, x + lean, top, angle, height * (.4 + rng() * .14), 1.25 + rng() * .5);
    }
    ctx.fill();
}

function ridge(ctx, base, amplitude, rng) {
    const a = rng() * TAU, b = rng() * TAU;
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    for (let x = 0; x <= WIDTH; x += 8) {
        ctx.lineTo(x, base - amplitude * (.5 * Math.sin(x * .011 + a) + .3 * Math.sin(x * .027 + b) + .12 * Math.sin(x * .09 + a)));
    }
    ctx.lineTo(WIDTH, GROUND);
    ctx.fill();
}

/* Marcos ao longe: ajudam a lembrar onde a tela fica no anel. */
const LANDMARKS = [
    function temple(ctx, x, lit) {
        for (let i = 0; i < 6; i++) {
            const w = 74 - i * 11, y = 214 - i * 15;
            ctx.fillRect(x - w, y, w * 2, 16);
        }
        ctx.fillRect(x - 13, 112, 26, 18);
        ctx.fillRect(x - 17, 108, 34, 5);
        ctx.fillStyle = lit;
        for (let i = 0; i < 6; i++) ctx.fillRect(x - 74 + i * 11, 214 - i * 15, 5, 14);
        ctx.fillRect(x - 5, 118, 10, 12);
    },
    function waterfall(ctx, x, lit) {
        ctx.beginPath();
        ctx.moveTo(x - 92, GROUND);
        ctx.quadraticCurveTo(x - 74, 96, x - 30, 92);
        ctx.lineTo(x + 26, 88);
        ctx.quadraticCurveTo(x + 82, 104, x + 96, GROUND);
        ctx.fill();
        ctx.fillStyle = linear(ctx, 0, 92, 0, 232, lit, 'rgba(255,255,255,.75)', 'rgba(255,255,255,.15)');
        ctx.fillRect(x - 13, 91, 26, 145);
        ctx.fillRect(x - 21, 128, 5, 108);
    },
    function idol(ctx, x, lit) {
        ctx.beginPath();
        ctx.roundRect(x - 33, 118, 66, 120, [24, 24, 8, 8]);
        ctx.roundRect(x - 42, 146, 84, 22, 8);
        ctx.fill();
        ctx.fillStyle = lit;
        ctx.beginPath();
        ctx.roundRect(x - 22, 152, 14, 7, 3);
        ctx.roundRect(x + 8, 152, 14, 7, 3);
        ctx.roundRect(x - 6, 160, 12, 26, 4);
        ctx.roundRect(x - 18, 198, 36, 9, 3);
        ctx.fill();
    },
    function arch(ctx, x, lit) {
        ctx.beginPath();
        ctx.rect(x - 58, 138, 22, 100);
        ctx.rect(x + 36, 138, 22, 100);
        ctx.rect(x - 68, 122, 136, 18);
        ctx.rect(x - 50, 110, 62, 13);
        ctx.fill();
        ctx.fillStyle = lit;
        ctx.fillRect(x - 58, 141, 4, 92);
        ctx.fillRect(x + 36, 141, 4, 92);
    }
];

function sky(ctx, room, tone, rng) {
    ctx.fillStyle = linear(ctx, 0, 0, 0, GROUND, css(tone.high), css(tone.middle), css(tone.low));
    ctx.fillRect(0, 0, WIDTH, GROUND);
    if (tone.night > .3) {
        ctx.fillStyle = css([230, 240, 255], (tone.night - .3) * .9);
        for (let i = 0; i < 46; i++) ctx.fillRect(rng() * WIDTH, rng() * 150, .7 + rng(), .7 + rng());
    }
    const x = 150 + (room.trees * 113 + room.index * 5) % 340;
    ctx.fillStyle = radial(ctx, x, tone.sun, 170, css(tone.star, .75), css(tone.star, .2), css(tone.star, 0));
    ctx.fillRect(0, 0, WIDTH, GROUND);
    ctx.fillStyle = css(tone.star, .95);
    ctx.beginPath();
    ctx.arc(x, tone.sun, 15, 0, TAU);
    ctx.fill();
    return x;
}

function* distance(ctx, room, tone, rng) {
    ctx.fillStyle = css(mix(tone.haze, tone.high, .34));
    ridge(ctx, 168, 34, rng);
    ctx.fillStyle = css(mix(tone.haze, tone.leaf, .3));
    ridge(ctx, 194, 22, rng);
    if (room.index % 5 === 2) {
        ctx.fillStyle = css(mix(tone.haze, tone.leaf, .5));
        LANDMARKS[room.index / 5 % 4 | 0](ctx, 230 + room.index * 37 % 200, css(tone.star, .5));
    }
    for (const [depth, count, low, high] of [[.42, 9, 74, 120], [.66, 6, 104, 160]]) {
        ctx.fillStyle = css(mix(tone.haze, mix(tone.leaf, tone.dark, .35), depth));
        for (let i = 0; i < count; i++) {
            palm(ctx, (i + rng()) * WIDTH / count, 246, low + rng() * (high - low), rng);
        }
        ctx.fillStyle = linear(ctx, 0, 130, 0, GROUND, css(tone.haze, 0), css(tone.haze, .5));
        ctx.fillRect(0, 130, WIDTH, GROUND - 130);
        yield;
    }
}

const TRUNKS = [[74, 206, 434, 572], [38, 152, 488, 604], [112, 238, 402, 530], [62, 166, 474, 578]];

function trunks(ctx, room, tone, rng) {
    const bark = mix(tone.earth, tone.dark, .5);
    for (const x of TRUNKS[room.trees]) {
        const w = 11 + rng() * 5, lean = (rng() - .5) * 18;
        const shape = () => {
            ctx.beginPath();
            ctx.moveTo(x - w - 13, 243);
            ctx.quadraticCurveTo(x - w, 226, x - w + lean * .4, 130);
            ctx.lineTo(x - w + lean, 0);
            ctx.lineTo(x + w + lean, 0);
            ctx.lineTo(x + w + lean * .4, 130);
            ctx.quadraticCurveTo(x + w, 226, x + w + 15, 243);
            ctx.quadraticCurveTo(x + 6, 234, x, 243);
            ctx.quadraticCurveTo(x - 7, 234, x - w - 13, 243);
        };
        shape();
        ctx.fillStyle = linear(ctx, x - w - 6, 0, x + w + 8, 0,
            css(mix(bark, tone.star, .34)), css(bark), css(mix(bark, tone.dark, .75)));
        ctx.fill();
        ctx.save();
        shape();
        ctx.clip();
        ctx.lineCap = 'round';
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = css(tone.dark, .5);
        ctx.beginPath();
        for (let i = 0; i < 30; i++) {
            const y = rng() * 236, px = x - w + rng() * w * 2 + lean * (1 - y / 240);
            ctx.moveTo(px, y);
            ctx.quadraticCurveTo(px + (rng() - .5) * 5, y + 9, px + (rng() - .5) * 3, y + 10 + rng() * 16);
        }
        ctx.stroke();
        ctx.fillStyle = css(tone.leaf, .85);
        ctx.beginPath();
        for (let i = 0; i < 34; i++) {
            const y = 120 + Math.sqrt(rng()) * 120, side = rng() < .7 ? -1 : 1;
            leaf(ctx, x + side * w * (1.25 - rng() * .5), y, Math.PI * (.35 + rng() * .3), 5 + rng() * 7, 3);
        }
        ctx.fill();
        ctx.fillStyle = linear(ctx, 0, 70, 0, 160, css(tone.dark, .75), css(tone.dark, 0));
        ctx.fillRect(x - 60, 0, 120, 160);
        ctx.restore();
    }
}

function undergrowth(ctx, tone, rng) {
    for (const [depth, size, count] of [[.2, 34, 34], [.55, 28, 40]]) {
        const color = mix(mix(tone.leaf, tone.haze, .2), tone.dark, depth);
        ctx.fillStyle = css(color);
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
            const x = (i + rng()) * WIDTH / count;
            for (let k = 0; k < 4; k++) leaf(ctx, x, 246, -Math.PI * (.14 + rng() * .72), size * (.55 + rng() * .6), 5 + rng() * 3);
        }
        ctx.fill();
        ctx.strokeStyle = css(mix(color, tone.lit, .55), .55);
        ctx.lineWidth = .7;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
            const x = rng() * WIDTH, a = -Math.PI * (.2 + rng() * .6), l = size * .7;
            ctx.moveTo(x, 244);
            ctx.lineTo(x + Math.cos(a) * l, 244 + Math.sin(a) * l);
        }
        ctx.stroke();
    }
}

function* canopy(ctx, tone, rng) {
    const layers = [
        [mix(tone.leaf, tone.haze, .28), 92, 120, 27],
        [tone.leaf, 76, 120, 30],
        [mix(tone.leaf, tone.dark, .5), 58, 110, 32],
        [mix(tone.leaf, tone.dark, .82), 36, 90, 34]
    ];
    for (const [color, bottom, count, size] of layers) {
        const phase = rng() * TAU;
        const edge = x => bottom + 9 * Math.sin(x * .021 + phase) + 6 * Math.sin(x * .067 + phase * 2);
        ctx.fillStyle = css(color);
        ctx.beginPath();
        ctx.moveTo(0, -4);
        for (let x = 0; x <= WIDTH; x += 16) ctx.lineTo(x, edge(x) - 16);
        ctx.lineTo(WIDTH, -4);
        for (let i = 0; i < count; i++) {
            const x = rng() * (WIDTH + 40) - 20, y = edge(x) - 8 - rng() * 26;
            leaf(ctx, x, y, Math.PI * (.12 + rng() * .76), size * (.6 + rng() * .6), 6 + rng() * 5);
        }
        ctx.fill();
        ctx.fillStyle = css(mix(color, tone.lit, .62), .5);
        ctx.beginPath();
        for (let i = 0; i < count * .34; i++) {
            const x = rng() * WIDTH, y = edge(x) - 12 - rng() * 18;
            leaf(ctx, x, y, Math.PI * (.2 + rng() * .6), size * (.4 + rng() * .5), 3 + rng() * 3);
        }
        ctx.fill();
        yield;
    }
    ctx.strokeStyle = css(mix(tone.leaf, tone.dark, .55), .9);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const x = rng() * WIDTH, w = 20 + rng() * 50, d = 16 + rng() * 26;
        if (Math.abs(x + w / 2 - CENTER) < 70) continue;
        ctx.moveTo(x, 52);
        ctx.quadraticCurveTo(x + w / 2, 70 + d * 2, x + w, 52);
    }
    ctx.stroke();
}

function rays(ctx, x, tone) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = linear(ctx, 0, 60, 0, GROUND, css(tone.star, .12 - tone.night * .05), css(tone.star, 0));
    for (const [offset, spread] of [[-150, 30], [-60, 18], [30, 40], [130, 22]]) {
        ctx.beginPath();
        ctx.moveTo(x + offset * .4, 40);
        ctx.lineTo(x + offset * .4 + spread * .5, 40);
        ctx.lineTo(x + offset * 1.5 + spread * 2, GROUND);
        ctx.lineTo(x + offset * 1.5, GROUND);
        ctx.fill();
    }
    ctx.restore();
}

/* --- Chão --------------------------------------------------------------- */
export function pitShape(ctx, a, b) {
    const r = Math.min(14, (b - a) / 2);
    ctx.beginPath();
    ctx.moveTo(a + r * .4, PATH + 4);
    ctx.lineTo(b - r * .4, PATH + 4);
    ctx.quadraticCurveTo(b + 2, PATH + 8, b - 2, PATH + 15);
    ctx.quadraticCurveTo(b - r * .6, PATH + 24, b - r * 1.6, PATH + 24);
    ctx.lineTo(a + r * 1.6, PATH + 24);
    ctx.quadraticCurveTo(a + r * .6, PATH + 24, a + 2, PATH + 15);
    ctx.quadraticCurveTo(a - 2, PATH + 8, a + r * .4, PATH + 4);
    ctx.closePath();
}

export function paintPit(ctx, a, b, kind, tone) {
    if (b - a < 4) return;
    pitShape(ctx, a - 3, b + 3);
    ctx.fillStyle = css(mix(tone.earth, tone.dark, .66));
    ctx.fill();
    pitShape(ctx, a, b);
    ctx.fillStyle = kind === 'tar'
        ? linear(ctx, 0, PATH + 3, 0, PATH + 24, '#2a2433', '#0d0b12', '#050408')
        : linear(ctx, 0, PATH + 3, 0, PATH + 24, css(mix(tone.middle, [20, 120, 130], .45)), css(mix(tone.high, [8, 70, 90], .6)), css(mix(tone.dark, [4, 40, 56], .6)));
    ctx.fill();
}

function ground(ctx, room, tone, rng) {
    ctx.fillStyle = linear(ctx, 0, PATH, 0, 262, css(mix(tone.earth, tone.star, .24)), css(tone.earth));
    ctx.fillRect(0, PATH, WIDTH, 24);
    ctx.fillStyle = css(mix(tone.earth, tone.dark, .5), .4);
    ctx.beginPath();
    for (let i = 0; i < 44; i++) {
        const x = rng() * WIDTH, y = 243 + rng() * 17, w = 2 + rng() * 9;
        ctx.moveTo(x + w, y);
        ctx.ellipse(x, y, w, .7 + rng() * 1.1, 0, 0, TAU);
    }
    ctx.fill();
    ctx.fillStyle = linear(ctx, 0, 262, 0, SOIL, css(mix(tone.earth, tone.dark, .42)), css(mix(tone.earth, tone.dark, .88)));
    ctx.fillRect(0, 262, WIDTH, SOIL - 262);
    grass(ctx, PATH + 3, tone, rng, 170, 9, .15);

    if (room.ladder) for (const hole of HOLES[room.holes]) shaft(ctx, hole, tone);
    else if (!room.shifting) paintPit(ctx, ...PIT, room.pit, tone);
    grass(ctx, 264, tone, rng, 210, 8, .45, room);
}

/* Tufos sem invadir o vão dos buracos e dos poços. */
function grass(ctx, base, tone, rng, count, size, depth, room) {
    const gaps = !room ? [] : room.ladder ? HOLES[room.holes] : [];
    for (const shade of [depth + .25, depth]) {
        ctx.fillStyle = css(mix(tone.leaf, shade > depth ? tone.dark : tone.lit, shade));
        ctx.beginPath();
        for (let i = 0; i < count / 2; i++) {
            const x = rng() * WIDTH, a = -Math.PI * (.3 + rng() * .4), l = size * (.5 + rng() * .8);
            if (gaps.some(([from, to]) => x > from - 5 && x < to + 5)) continue;
            leaf(ctx, x, base, a, l, 1.4);
            if (room && i % 3 === 0) leaf(ctx, x, base - 1, Math.PI * (.35 + rng() * .3), l * .9, 1.6);
        }
        ctx.fill();
    }
}

function shaft(ctx, [a, b], tone) {
    ctx.fillStyle = css(mix(tone.earth, tone.dark, .8));
    ctx.beginPath();
    ctx.roundRect(a - 3, 241, b - a + 6, 22, [7, 7, 0, 0]);
    ctx.fill();
    ctx.fillStyle = linear(ctx, 0, 243, 0, SOIL + 2, '#1b1410', '#0c0a0d', '#17131a');
    ctx.beginPath();
    ctx.roundRect(a, 244, b - a, SOIL + 2 - 244, [6, 6, 0, 0]);
    ctx.fill();
}

/* --- Túnel --------------------------------------------------------------- */
function brick(ctx, x, y, w, h, color, rng) {
    ctx.fillStyle = css(mix(color, rng() < .5 ? [0, 0, 0] : [255, 225, 190], rng() * .12));
    ctx.beginPath();
    ctx.roundRect(x + .6, y + .6, w - 1.2, h - 1.2, 2);
    ctx.fill();
}

export const torchX = room => room.wall ? CENTER - room.wall * 150 : room.byte & 1 ? 132 : 508;

function tunnel(ctx, room, tone, rng) {
    ctx.fillStyle = '#0d0a10';
    ctx.fillRect(0, SOIL, WIDTH, HEIGHT - SOIL);
    for (let row = 0; row < 7; row++) {
        const y = SOIL + 2 + row * 14;
        for (let x = -((row % 2) * 19) - rng() * 6; x < WIDTH;) {
            const w = 28 + rng() * 16;
            brick(ctx, x, y, w, 14, [44, 36, 47], rng);
            x += w;
        }
    }
    const x = torchX(room);
    ctx.fillStyle = radial(ctx, x, 316, 190, 'rgba(255,158,72,.42)', 'rgba(210,92,40,.16)', 'rgba(120,40,20,0)');
    ctx.fillRect(x - 190, SOIL, 380, HEIGHT - SOIL);
    ctx.fillStyle = linear(ctx, 0, SOIL, 0, SOIL + 30, 'rgba(5,3,8,.85)', 'rgba(5,3,8,0)');
    ctx.fillRect(0, SOIL, WIDTH, 30);
    ctx.fillStyle = '#5a3d26';
    ctx.fillRect(x - 1.6, 322, 3.2, 17);
    ctx.fillStyle = '#8b6b3e';
    ctx.fillRect(x - 4, 320, 8, 4);

    // Raízes que atravessam o teto e musgo que brilha no escuro.
    ctx.strokeStyle = '#3a2a22';
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
        const rx = rng() * WIDTH, l = 8 + rng() * 22;
        if (Math.abs(rx - CENTER) < 30) continue;
        ctx.lineWidth = 1 + rng() * 1.6;
        ctx.beginPath();
        ctx.moveTo(rx, SOIL);
        ctx.quadraticCurveTo(rx + (rng() - .5) * 14, SOIL + l * .6, rx + (rng() - .5) * 16, SOIL + l);
        ctx.stroke();
    }
    const glow = 60 + rng() * 520;
    ctx.fillStyle = radial(ctx, glow, FLOOR - 2, 34, 'rgba(94,240,200,.34)', 'rgba(94,240,200,0)');
    ctx.fillRect(glow - 34, FLOOR - 36, 68, 36);
    ctx.fillStyle = '#7ff0cf';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
        const mx = glow - 9 + i * 6, h = 3 + rng() * 5;
        ctx.rect(mx - .6, FLOOR - h, 1.2, h);
        ctx.ellipse(mx, FLOOR - h, 3, 2, 0, Math.PI, TAU);
    }
    ctx.fill();

    for (let bx = -8; bx < WIDTH;) {
        const w = 34 + rng() * 22;
        brick(ctx, bx, FLOOR - 1, w, 13, [92, 74, 66], rng);
        brick(ctx, bx + 12, FLOOR + 12, w, 18, [52, 41, 45], rng);
        bx += w;
    }
    ctx.fillStyle = 'rgba(255,214,160,.2)';
    ctx.fillRect(0, FLOOR - 1, WIDTH, 1.2);

    if (room.wall) wall(ctx, wallX(room.wall), rng);
    if (room.ladder) {
        ctx.fillStyle = linear(ctx, 0, SOIL, 0, FLOOR, css(tone.star, .3 - tone.night * .16), css(tone.star, 0));
        ctx.beginPath();
        ctx.moveTo(304, SOIL);
        ctx.lineTo(336, SOIL);
        ctx.lineTo(352, FLOOR);
        ctx.lineTo(288, FLOOR);
        ctx.fill();
        ladder(ctx);
    }
}

function wall(ctx, x, rng) {
    for (let row = 0; row < 8; row++) {
        const y = SOIL + row * 12;
        for (let i = 0; i < 2; i++) brick(ctx, x - 14 + i * 14 - (row % 2) * 4, y, 14 + (row % 2) * 4, 12, [150, 84, 58], rng);
    }
    ctx.fillStyle = linear(ctx, x - 18, 0, x + 14, 0, 'rgba(255,190,130,.22)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.5)');
    ctx.fillRect(x - 18, SOIL, 32, FLOOR - SOIL);
}

function ladder(ctx) {
    const top = 233;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(309, top + 4, 4, FLOOR - top - 4);
    ctx.fillRect(331, top + 4, 4, FLOOR - top - 4);
    ctx.fillStyle = '#a8713c';
    for (let y = top + 8; y < FLOOR - 4; y += 11) ctx.fillRect(309, y, 23, 3);
    ctx.fillStyle = 'rgba(255,226,170,.4)';
    for (let y = top + 8; y < FLOOR - 4; y += 11) ctx.fillRect(309, y, 23, .9);
    for (const x of [307, 329]) {
        ctx.fillStyle = linear(ctx, x, 0, x + 4.4, 0, '#d79a57', '#a56b35', '#6d4320');
        ctx.beginPath();
        ctx.roundRect(x, top, 4.4, FLOOR - top, 2);
        ctx.fill();
    }
}

/* Uma camada por vez: as telas vizinhas são pintadas aos poucos, nas folgas
   entre os quadros, e a troca de tela não espera nada. */
export function* paintRoom(ctx, room, tone) {
    const rng = random(room.byte + 7);
    const sun = sky(ctx, room, tone, rng);
    yield* distance(ctx, room, tone, rng);
    trunks(ctx, room, tone, rng);
    yield;
    undergrowth(ctx, tone, rng);
    rays(ctx, sun, tone);
    yield;
    yield* canopy(ctx, tone, rng);
    ground(ctx, room, tone, rng);
    yield;
    tunnel(ctx, room, tone, rng);
}
