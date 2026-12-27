/* Objetos e animais, desenhados uma vez em um atlas no tamanho exato da tela.
   Na partida, cada um custa um único drawImage. */
import { linear, radial } from './scenery.js?v=1';

const { PI, sin, cos } = Math;
const TAU = PI * 2;

function shape(ctx, points, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 4) ctx.quadraticCurveTo(points[i], points[i + 1], points[i + 2], points[i + 3]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

function disc(ctx, x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
}

function flames(ctx, t, size) {
    const layers = [['#c9341c', 1], ['#f5701f', .78], ['#ffb535', .54], ['#fff0b5', .28]];
    layers.forEach(([color, k], n) => {
        const w = size * .46 * k, h = size * k;
        const a = sin(t * TAU + n) * w * .45, b = sin(t * TAU * 2 + n * 2) * w * .3;
        shape(ctx, [
            -w, 0, -w * 1.25, -h * .3, -w * .55 + b, -h * .5,
            -w * .5, -h * .68, -w * .5 + a, -h * .8, -w * .1, -h * .75, a, -h * (1 + .08 * sin(t * TAU * 2)),
            w * .15, -h * .66, w * .46 - a * .4, -h * (.66 + .1 * sin(t * TAU + 2)), w * 1.3, -h * .3, w, 0,
            0, size * .06, -w, 0
        ], color);
    });
}

function cobra(ctx, t) {
    const sway = sin(t * TAU) * 2.4;
    const skin = linear(ctx, 0, -40, 0, 0, '#c9b04a', '#6f7a2c', '#38431c');
    ctx.lineCap = 'round';
    for (const [y, w, h] of [[-4, 17, 6], [-10, 13, 5], [-15, 9, 4]]) {
        disc(ctx, 1, y, w, h, '#1f2612');
        disc(ctx, 1, y - .8, w - 1, h - 1, skin);
        ctx.strokeStyle = 'rgba(30,24,10,.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let x = -w + 4; x < w - 2; x += 4.5) {
            ctx.moveTo(x, y - h * .5);
            ctx.lineTo(x + 2.4, y + h * .5);
        }
        ctx.stroke();
    }
    ctx.strokeStyle = '#1f2612';
    ctx.lineWidth = 8;
    const neck = () => {
        ctx.beginPath();
        ctx.moveTo(4, -15);
        ctx.quadraticCurveTo(9 - sway, -25, sway, -31);
        ctx.stroke();
    };
    neck();
    ctx.strokeStyle = '#8c8a35';
    ctx.lineWidth = 6;
    neck();
    ctx.save();
    ctx.translate(sway, -34);
    ctx.lineWidth = 1;
    shape(ctx, [0, -10, -9, -9, -9.5, 0, -7, 9, 0, 11, 7, 9, 9.5, 0, 9, -9, 0, -10], linear(ctx, 0, -10, 0, 11, '#e3c65b', '#8f8a35', '#4a5424'), '#1f2612');
    shape(ctx, [0, -4, -4, -2, -3.5, 3, -2, 8, 0, 9, 2, 8, 3.5, 3, 4, -2, 0, -4], '#f0dc9a');
    shape(ctx, [-1, -14, -7, -13, -7, -8.5, -7, -5, 0, -5, 5, -5, 5, -10, 4, -14, -1, -14], '#a79a3c', '#1f2612');
    disc(ctx, -3, -10, 1.3, 1.5, '#ff5a36');
    disc(ctx, -3, -10, .5, 1.3, '#1a0d05');
    if (t > .5) {
        ctx.strokeStyle = '#e0423a';
        ctx.lineWidth = .9;
        ctx.beginPath();
        ctx.moveTo(-6.5, -7);
        ctx.lineTo(-11, -6.4);
        ctx.lineTo(-13, -8);
        ctx.moveTo(-11, -6.4);
        ctx.lineTo(-13, -5);
        ctx.stroke();
    }
    ctx.restore();
}

function scorpion(ctx, t) {
    const body = linear(ctx, 0, -12, 0, 0, '#ffb061', '#c9551f', '#5e1f12');
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7a2c15';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
        const step = sin(t * TAU + i * PI / 2) * 1.8, x = -6 + i * 4;
        ctx.moveTo(x, -5);
        ctx.quadraticCurveTo(x - 3 + step, -8, x - 4 + step * 1.4, 0);
    }
    ctx.stroke();
    ctx.strokeStyle = '#c9551f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.bezierCurveTo(-20, -8, -19, -25 + sin(t * TAU), -8, -23);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(94,31,18,.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [x, y] of [[-13, -9], [-16, -14], [-15.4, -19], [-11, -23]]) {
        ctx.moveTo(x - 2, y - 1);
        ctx.lineTo(x + 2, y + 1);
    }
    ctx.stroke();
    shape(ctx, [-9, -25, -4, -26, -1, -19, -5, -21, -9, -21, -11, -23, -9, -25], '#ffd08a');
    disc(ctx, -1, -6, 11, 4.4, '#5e1f12');
    disc(ctx, -1, -6.5, 10.2, 3.7, body);
    const grip = sin(t * TAU) * .8;
    ctx.strokeStyle = '#c9551f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(8, -6);
    ctx.quadraticCurveTo(13, -4, 15, -8);
    ctx.stroke();
    shape(ctx, [13, -9, 14, -15 - grip, 21, -14 - grip, 17, -11, 21, -9, 17, -5, 13, -9], body, '#5e1f12');
    disc(ctx, 7, -8.6, 1, 1, '#fff');
}

/* jaw: 0 fechada, 1 aberta. A cabeça fecha exatamente a faixa em que se pisa. */
function crocodile(ctx, jaw) {
    const hide = linear(ctx, 0, -8, 0, 12, '#9db84e', '#4f7a35', '#1e3f2a');
    ctx.lineWidth = 1;
    shape(ctx, [18, 4, 24, -3, 32, 5, 36, 9, 34, 12, 20, 12, 18, 4], hide, '#12261b');
    shape(ctx, [16, 3, 10, 13, -6, 11, -20, 10, -23, 5, -10, 3, 16, 3], linear(ctx, 0, 2, 0, 12, '#6b8f3f', '#234a2c'), '#12261b');
    if (jaw > .05) {
        shape(ctx, [14, 4, 2, 6, -20, 5, -6, 2 - jaw * 8, 9, 0, 13, 1, 14, 4], '#a8323a');
        ctx.fillStyle = '#fff6dc';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const x = -19 + i * 4.4;
            ctx.moveTo(x, 5.4);
            ctx.lineTo(x + 1.5, 1.2);
            ctx.lineTo(x + 3, 5.4);
        }
        ctx.fill();
    }
    ctx.save();
    ctx.translate(11, 2);
    ctx.rotate(jaw * .72);
    shape(ctx, [7, 4, 9, -5, 2, -5, -6, -4.6, -20, -3, -34, -3.6, -35, 1, -34, 3.6, -20, 3, 0, 4, 7, 4], hide, '#12261b');
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const x = -32 + i * 4.6;
        ctx.moveTo(x, 2.6);
        ctx.lineTo(x + 1.4, 6);
        ctx.lineTo(x + 2.8, 2.6);
    }
    ctx.fill();
    disc(ctx, -32, -2.6, 2.6, 1.6, '#7d9c43');
    ctx.fillStyle = 'rgba(18,38,27,.5)';
    for (let i = 0; i < 5; i++) ctx.fillRect(-26 + i * 5, -2, 2, 1);
    disc(ctx, 0, -5, 4, 3.4, '#6b8f3f');
    disc(ctx, -.8, -5.6, 2.2, 2, '#ffd84a');
    disc(ctx, -.8, -5.6, .7, 1.9, '#161006');
    ctx.restore();
}

function bar(ctx, x, y, light, base, dark) {
    shape(ctx, [x - 11, y, x - 9, y - 5, x - 8, y - 8, x, y - 8, x + 8, y - 8, x + 9, y - 5, x + 11, y, x, y, x - 11, y],
        linear(ctx, x - 10, y - 8, x + 10, y, light, base, dark), dark);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(x - 6, y - 6.8, 9, 1.3);
}

const SPRITES = {
    log: [30, 30, 15, 15, 1, ctx => {
        disc(ctx, 0, 0, 13.4, 13.4, '#2c1a10');
        disc(ctx, 0, 0, 12.4, 12.4, '#6a4326');
        disc(ctx, 0, 0, 10.4, 10.4, radial(ctx, -2, -2, 12, '#f0c888', '#d39c5c', '#a86c38'));
        ctx.strokeStyle = 'rgba(110,64,28,.7)';
        ctx.lineWidth = .9;
        for (const r of [2, 4.4, 6.6, 8.8]) {
            ctx.beginPath();
            ctx.ellipse(.5, .2, r, r * .94, r, 0, TAU);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(1, 0);
        ctx.lineTo(9, 4);
        ctx.moveTo(0, -1);
        ctx.lineTo(-6, -7);
        ctx.stroke();
        ctx.fillStyle = '#6fae48';
        ctx.beginPath();
        ctx.arc(0, 0, 13.6, -2.4, -1.2);
        ctx.arc(0, 0, 11, -1.2, -2.4, true);
        ctx.fill();
    }],
    side: [40, 30, 14, 15, 1, ctx => {
        ctx.fillStyle = linear(ctx, 0, -13, 0, 13, '#9a6a3c', '#6a4326', '#2c1a10');
        ctx.beginPath();
        ctx.moveTo(0, -13.4);
        ctx.lineTo(12, -11.6);
        ctx.ellipse(12, 0, 8, 11.6, 0, -PI / 2, PI / 2);
        ctx.lineTo(0, 13.4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(30,16,8,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const y of [-8, -3, 3, 8]) {
            ctx.moveTo(8, y);
            ctx.lineTo(18, y * .86);
        }
        ctx.stroke();
    }],
    fire: [48, 62, 24, 56, 8, (ctx, t) => {
        flames(ctx, t, 42);
        for (const [x, y, a] of [[-6, -3, .22], [6, -3, -.22]]) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(a);
            ctx.fillStyle = linear(ctx, 0, -4, 0, 4, '#7a4a28', '#24130b');
            ctx.beginPath();
            ctx.roundRect(-13, -3.4, 26, 7, 3);
            ctx.fill();
            ctx.restore();
        }
        for (const x of [-17, -9, 0, 9, 17]) disc(ctx, x, 1.5, 5, 3.2, x % 2 ? '#6d6a70' : '#514e57');
    }],
    torch: [16, 26, 8, 24, 6, (ctx, t) => flames(ctx, t, 19)],
    cobra: [42, 56, 22, 54, 8, cobra],
    scorpion: [46, 32, 23, 30, 6, scorpion],
    croc: [66, 52, 26, 36, 6, (ctx, t) => crocodile(ctx, t * 6 / 5)],
    bag: [36, 38, 18, 35, 1, ctx => {
        shape(ctx, [-5, -24, -17, -14, -15, -4, -13, 1, 0, 1, 13, 1, 15, -4, 17, -14, 5, -24, 0, -22, -5, -24],
            linear(ctx, -14, -20, 14, 0, '#f0cf93', '#c48f4e', '#77491f'), '#3d230f');
        shape(ctx, [-5, -24, -9, -31, -3, -31, 0, -28, 4, -32, 9, -31, 5, -24, 0, -22, -5, -24], '#e0b878', '#3d230f');
        ctx.fillStyle = '#b53a26';
        ctx.fillRect(-6, -25, 12, 3);
        disc(ctx, 0, -10, 6.4, 6.4, '#f7c93f');
        disc(ctx, 0, -10, 4.6, 4.6, '#d99a1e');
        ctx.fillStyle = '#fff0b0';
        ctx.fillRect(-.9, -13, 1.8, 6);
    }],
    silver: [38, 28, 19, 24, 1, ctx => {
        bar(ctx, -5, 0, '#ffffff', '#b9c7d6', '#5f7186');
        bar(ctx, 6, 0, '#f4f9ff', '#a9b8c8', '#566779');
        bar(ctx, 0, -8, '#ffffff', '#c9d6e3', '#6a7c90');
    }],
    gold: [38, 28, 19, 24, 1, ctx => {
        bar(ctx, -5, 0, '#fff2b0', '#f0b429', '#a06510');
        bar(ctx, 6, 0, '#ffeb9a', '#e5a51f', '#94590c');
        bar(ctx, 0, -8, '#fff7c8', '#f7c23c', '#ab6d14');
    }],
    ring: [32, 40, 16, 37, 1, ctx => {
        ctx.lineWidth = 4.6;
        ctx.strokeStyle = '#8f5a0c';
        ctx.beginPath();
        ctx.arc(0, -10, 10, 0, TAU);
        ctx.stroke();
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = linear(ctx, -10, -20, 10, 0, '#fff3b8', '#f2b92e', '#b8750f');
        ctx.beginPath();
        ctx.arc(0, -10, 10, 0, TAU);
        ctx.stroke();
        ctx.lineWidth = .8;
        const gem = [[-9, -29], [-5, -34], [5, -34], [9, -29], [0, -20]];
        const tint = ['#eafcff', '#9be8ff', '#c8f5ff', '#56bfe8', '#7fd8f7'];
        gem.forEach(([x, y], i) => {
            const [nx, ny] = gem[(i + 1) % 5];
            ctx.fillStyle = tint[i];
            ctx.beginPath();
            ctx.moveTo(0, -28.6);
            ctx.lineTo(x, y);
            ctx.lineTo(nx, ny);
            ctx.fill();
        });
        ctx.strokeStyle = '#2a7fa3';
        ctx.beginPath();
        gem.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.closePath();
        ctx.stroke();
    }],
    glint: [16, 16, 8, 8, 1, ctx => {
        ctx.fillStyle = '#fffbe6';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const r = i % 2 ? 1.3 : 7.6, a = i * PI / 4;
            ctx.lineTo(cos(a) * r, sin(a) * r);
        }
        ctx.fill();
    }],
    glow: [64, 64, 32, 32, 1, ctx => {
        ctx.fillStyle = radial(ctx, 0, 0, 32, 'rgba(255,214,130,.75)', 'rgba(255,170,80,.24)', 'rgba(255,140,60,0)');
        ctx.fillRect(-32, -32, 64, 64);
    }],
    spark: [12, 12, 6, 6, 1, ctx => {
        ctx.fillStyle = radial(ctx, 0, 0, 6, 'rgba(255,255,225,1)', 'rgba(214,255,140,.5)', 'rgba(170,255,120,0)');
        ctx.fillRect(-6, -6, 12, 12);
    }]
};

const PAD = 2;
let atlas = null;
const slots = {};

export function build(pixels) {
    const width = Math.ceil(420 * pixels);
    let x = PAD, y = PAD, row = 0;
    for (const [name, [w, h, ax, ay, frames]] of Object.entries(SPRITES)) {
        const pw = Math.ceil(w * pixels), ph = Math.ceil(h * pixels);
        const slot = slots[name] = { w, h, ax, ay, pw, ph, frames, x: [], y: [] };
        for (let f = 0; f < frames; f++) {
            if (x + pw + PAD > width) { x = PAD; y += row + PAD; row = 0; }
            slot.x.push(x);
            slot.y.push(y);
            x += pw + PAD;
            row = Math.max(row, ph);
        }
    }
    atlas = document.createElement('canvas');
    atlas.width = width;
    atlas.height = y + row + PAD;
    const ctx = atlas.getContext('2d');
    for (const [name, [, , ax, ay, frames, draw]] of Object.entries(SPRITES)) {
        for (let f = 0; f < frames; f++) {
            ctx.setTransform(pixels, 0, 0, pixels, slots[name].x[f] + ax * pixels, slots[name].y[f] + ay * pixels);
            ctx.lineWidth = 1;
            draw(ctx, f / frames);
        }
    }
}

export function sprite(ctx, name, x, y, frame = 0, flip = false) {
    const s = slots[name];
    const f = (frame % s.frames + s.frames) % s.frames | 0;
    if (!flip) return ctx.drawImage(atlas, s.x[f], s.y[f], s.pw, s.ph, x - s.ax, y - s.ay, s.w, s.h);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    ctx.drawImage(atlas, s.x[f], s.y[f], s.pw, s.ph, -s.ax, -s.ay, s.w, s.h);
    ctx.restore();
}
