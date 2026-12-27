/* Desenho. Dois canvas empilhados: o de trás guarda a tela pronta e só muda na
   troca de tela; o da frente é limpo e redesenhado a cada quadro com poucos
   drawImage. As cores são montadas na troca de tela e reutilizadas. */
import * as explorer from './explorer.js?v=1';
import { build, sprite } from './sprites.js?v=1';
import { TONES, css, mix, paintPit, paintRoom, pitShape, toneAt, torchX } from './scenery.js?v=1';
import { CROCS, FLOOR, GROUND, HEIGHT, OBJECT_X, PIT, VINE, WIDTH, jawsOpen, pitOpening, vineAngle } from './game.js?v=1';
import { RING, TREASURES, wrap } from './world.js?v=1';

const { PI, cos, floor, min, max, sin } = Math;
const MAX_PIXELS = 2.4e6;
const CACHE = 5;

export const ready = explorer.ready;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let back, front, bctx, fctx, stage, ratio = 0;
const cache = [];
let job = null, idle = 0;
let shown = null, tone = toneAt(0), ink = {};

export function attach(stageElement) {
    stage = stageElement;
    [back, front] = stage.querySelectorAll('canvas');
    bctx = back.getContext('2d', { alpha: false });
    fctx = front.getContext('2d');
}

/* Um pixel do canvas por pixel do aparelho, com teto para telas 4K. */
export function resize() {
    const width = stage.clientWidth;
    if (!width) return false;
    const next = min(devicePixelRatio || 1, 2) * width / WIDTH;
    const capped = min(next, Math.sqrt(MAX_PIXELS / (WIDTH * HEIGHT)));
    if (Math.abs(capped - ratio) < .001) return false;
    ratio = capped;
    for (const canvas of [back, front]) {
        canvas.width = Math.round(WIDTH * ratio);
        canvas.height = Math.round(HEIGHT * ratio);
    }
    cache.length = 0;
    job = null;
    shown = null;
    explorer.resize(ratio);
    build(ratio);
    return true;
}

/* --- Telas prontas ------------------------------------------------------- */
function start(index, step) {
    // Reaproveita o canvas mais antigo: criar e descartar canvas grandes pesa no iPhone.
    const spare = cache.length >= CACHE ? cache.shift() : null;
    const canvas = spare?.canvas ?? document.createElement('canvas');
    if (canvas.width !== back.width || canvas.height !== back.height) {
        canvas.width = back.width;
        canvas.height = back.height;
    }
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { index, step, canvas, work: paintRoom(ctx, RING[index], toneAt(step)) };
}

function finish(entry) {
    while (!entry.work.next().done);
    cache.push(entry);
    return entry;
}

const find = (index, step) => cache.find(e => e.index === index && Math.abs(e.step - step) <= 1);

function ensure(index, step) {
    const hit = find(index, step);
    if (hit) return hit;
    const entry = job?.index === index ? job : start(index, step);
    if (entry === job) job = null;
    return finish(entry);
}

const later = window.requestIdleCallback ?? (fn => setTimeout(() => fn({ timeRemaining: () => 6 }), 24));

/* Pinta os destinos possíveis nas folgas: ±1 tela na superfície, ±3 no túnel. */
export function prepare(game) {
    if (idle || !ratio) return;
    idle = later(deadline => {
        idle = 0;
        const step = stepOf(game), here = game.room.index;
        const reach = game.tunnel ? 3 : 1;
        if (!job) {
            const order = game.facing > 0 ? [reach, -reach] : [-reach, reach];
            const index = order.map(d => wrap(here + d)).find(i => !find(i, step));
            if (index === undefined) return;
            // A tela atual não pode ser a mais antiga: ela volta em uma morte.
            const current = cache.findIndex(e => e.index === here);
            if (current >= 0) cache.push(...cache.splice(current, 1));
            job = start(index, step);
        }
        do {
            if (job.work.next().done) {
                cache.push(job);
                job = null;
                break;
            }
        } while (deadline.timeRemaining() > 7);
        prepare(game);
    });
}

const stepOf = game => Math.round((1 - game.time / (game.rules.minutes * 3600)) * TONES);

function backdrop(game) {
    if (shown?.index === game.room.index) return;
    const step = stepOf(game);
    const entry = ensure(game.room.index, step);
    const from = shown;
    shown = entry;
    tone = toneAt(entry.step);
    ink = {
        rope: css(mix(mix(tone.leaf, tone.earth, .45), tone.star, .22)),
        bark: css(mix(tone.dark, tone.earth, .3)),
        leaf: css(tone.leaf),
        dust: css(mix(tone.earth, tone.star, .4), .55),
        drop: css(mix(tone.middle, [190, 240, 250], .6)),
        ripple: css(mix(tone.star, tone.middle, .3), .34),
        foam: css(mix(tone.middle, [30, 130, 140], .5), .8),
        gloss: css(tone.star, .12)
    };
    bctx.drawImage(entry.canvas, 0, 0);
    puffs.length = 0;
    if (from && !calm.matches && stage.animate) {
        const side = wrap(entry.index - from.index) < 128 ? 1 : -1;
        stage.animate([{ transform: `translateX(${side * 3}%)`, opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 170, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
}

/* --- Partículas ---------------------------------------------------------- */
const puffs = [];
const pool = Array.from({ length: 60 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, span: 0, size: 0, color: '', glow: false }));
let cursor = 0;

function puff(x, y, vx, vy, span, size, color, glow = false) {
    const p = pool[cursor = (cursor + 1) % pool.length];
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.span = span; p.size = size; p.color = color; p.glow = glow;
    if (!puffs.includes(p)) puffs.push(p);
}

const spread = n => (Math.random() - .5) * n;

export function react(event, game) {
    const { x, y } = game;
    if (event === 'land' || event === 'jump') {
        const dust = game.tunnel ? 'rgba(170,140,120,.5)' : ink.dust;
        for (let i = 0; i < 5; i++) puff(x + spread(14), y, spread(40), -Math.random() * 22, .4, 2 + Math.random() * 2.4, dust);
    } else if (event === 'treasure') {
        for (let i = 0; i < 26; i++) puff(OBJECT_X + spread(20), GROUND - 14 + spread(20), spread(170), -30 - Math.random() * 130, .6 + Math.random() * .5, 4, '', true);
    } else if (event === 'die' && ['tar', 'water', 'croc'].includes(game.cause)) {
        const drop = game.cause === 'tar' ? '#1a1620' : ink.drop;
        for (let i = 0; i < 16; i++) puff(x + spread(18), GROUND + 4, spread(90), -50 - Math.random() * 90, .7, 1.6 + Math.random() * 2, drop);
    } else if (event === 'hurt') {
        for (let i = 0; i < 3; i++) puff(x + spread(16), y - 4, spread(60), -30 - Math.random() * 30, .35, 1.8, ink.bark);
    }
}

function drawPuffs(ctx, dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life -= dt;
        if (p.life <= 0) {
            puffs[i] = puffs[puffs.length - 1];
            puffs.pop();
            continue;
        }
        p.vy += 220 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = min(1, p.life / p.span * 1.6);
        if (p.glow) sprite(ctx, 'glint', p.x, p.y);
        else {
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
    }
    ctx.globalAlpha = 1;
}

/* --- Elementos da tela --------------------------------------------------- */
function shadow(ctx, x, y, width) {
    ctx.fillStyle = 'rgba(6,10,14,.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, width, width * .2, 0, 0, PI * 2);
    ctx.fill();
}

function liquid(ctx, game, t, seconds) {
    const { room } = game;
    let [a, b] = PIT;
    if (room.shifting) {
        const inset = (1 - pitOpening(t)) * 128;
        a += inset;
        b -= inset;
        paintPit(ctx, a, b, room.pit, tone);
    }
    if (b - a < 24) return;
    ctx.save();
    pitShape(ctx, a, b);
    ctx.clip();
    if (room.pit === 'water') {
        ctx.fillStyle = ink.ripple;
        for (let i = 0; i < 9; i++) {
            const x = 192 + (i * 71 + seconds * 9) % 256, w = 12 + 7 * sin(seconds * 1.7 + i * 2);
            ctx.fillRect(x - w / 2, 244 + i * 7 % 17, w, 1.1);
        }
    } else {
        ctx.fillStyle = '#9684b0';
        for (let i = 0; i < 5; i++) {
            const k = (seconds * .45 + i * .37) % 1.4;
            if (k > 1) continue;
            const x = 214 + i * 97 % 214, r = 1 + k * 4.2;
            ctx.globalAlpha = .5 * (1 - k);
            ctx.beginPath();
            ctx.ellipse(x, 248 + i * 3 % 9, r, r * .55, 0, 0, PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = ink.gloss;
        ctx.fillRect(a + 14, 244, b - a - 28, 1.4);
    }
    ctx.restore();
}

let jaw = 0;
function crocodiles(ctx, game, t, seconds, dt) {
    jaw += ((jawsOpen(t) ? 1 : 0) - jaw) * min(1, dt * 14);
    for (let i = 0; i < 3; i++) {
        const c = CROCS[i];
        sprite(ctx, 'croc', c, GROUND + 5 + sin(seconds * 2 + i) * .5, Math.round(jaw * 5));
        ctx.fillStyle = ink.foam;
        ctx.fillRect(c - 24, 260 + sin(seconds * 3 + i) * .5, 58, 1.4);
    }
}

function vine(ctx, game, t) {
    const angle = vineAngle(t);
    const x = 320 + sin(angle) * VINE.tip, y = VINE.y + cos(angle) * VINE.tip;
    const bend = 320 + Math.tan(angle * .86) * 270;
    const top = 320 + Math.tan(angle) * 176;
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? ink.rope : ink.bark;
        ctx.lineWidth = pass ? 2.4 : 5;
        ctx.beginPath();
        ctx.moveTo(top, 56);
        ctx.quadraticCurveTo(bend, 150, x, y);
        ctx.stroke();
    }
    ctx.fillStyle = ink.leaf;
    ctx.beginPath();
    for (let i = 1; i < 6; i++) {
        const k = i / 6, u = 1 - k, side = i % 2 ? 1 : -1;
        const px = u * u * top + 2 * u * k * bend + k * k * x, py = u * u * 56 + 2 * u * k * 150 + k * k * y;
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + side * 8, py - 3, px + side * 11, py + 6);
        ctx.quadraticCurveTo(px + side * 3, py + 6, px, py);
    }
    ctx.fill();
}

function objects(ctx, game, alpha, seconds) {
    const { room } = game;
    if (room.logs.length) {
        const base = game.lastLogX + (game.logX - game.lastLogX) * alpha;
        for (const offset of room.logs) {
            const x = (base + offset + 16) % WIDTH - 16;
            const turn = room.rolling ? x / 13 : offset;
            const y = GROUND - 11 - (room.rolling ? Math.abs(sin(x * .08)) * 1.6 : 0);
            shadow(ctx, x + 6, GROUND + 2.5, 17);
            sprite(ctx, 'side', x, y);
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(turn);
            sprite(ctx, 'log', 0, 0);
            ctx.restore();
        }
    } else if (room.hazard === 'fire') {
        halo(ctx, OBJECT_X, GROUND - 16, 130 + sin(seconds * 13) * 8);
        sprite(ctx, 'fire', OBJECT_X, GROUND + 1, floor(seconds * 13));
    } else if (room.hazard === 'cobra') {
        shadow(ctx, OBJECT_X, GROUND + 1, 19);
        sprite(ctx, 'cobra', OBJECT_X, GROUND + 1, floor(seconds * 7), game.x > OBJECT_X);
    } else if (game.treasureHere) {
        const { key } = TREASURES[room.treasure];
        halo(ctx, OBJECT_X, GROUND - 14, 92 + sin(seconds * 3) * 8);
        shadow(ctx, OBJECT_X, GROUND + 1, 16);
        sprite(ctx, key, OBJECT_X, GROUND + 1);
        const k = seconds * .8 % 1;
        ctx.globalAlpha = sin(k * PI);
        sprite(ctx, 'glint', OBJECT_X - 9 + k * 18, GROUND - 22 + sin(k * 5) * 6);
        ctx.globalAlpha = 1;
    }
}

function halo(ctx, x, y, size) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.scale(size / 64, size / 64);
    sprite(ctx, 'glow', 0, 0);
    ctx.restore();
}

function hero(ctx, game, alpha, seconds, dt) {
    const x = game.lastX + (game.x - game.lastX) * alpha;
    let y = game.lastY + (game.y - game.lastY) * alpha;
    const floorY = game.tunnel ? FLOOR : GROUND;
    const sinking = game.pose === 'dead' && ['tar', 'water', 'croc'].includes(game.cause);
    if (sinking) {
        const t = min(1, game.deadTime / 58);
        y += t * t * 74;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, WIDTH, GROUND + 5);
        ctx.clip();
        explorer.draw(ctx, game, x, y, seconds, dt);
        ctx.restore();
        return;
    }
    if (game.pose !== 'vine' && game.pose !== 'ladder' && y <= floorY + 1 && !(game.pose === 'air' && game.gapAt(x) && !game.tunnel)) {
        shadow(ctx, x, floorY + 1.5, explorer.shadowWidth(y + GROUND - floorY));
    }
    explorer.draw(ctx, game, x, y + 1, seconds, dt);
}

/* Vaga-lumes à noite, poeira dourada de dia. */
function motes(ctx, seconds) {
    const count = calm.matches ? 0 : 9;
    for (let i = 0; i < count; i++) {
        const x = (i * 83 + 40 + sin(seconds * .31 + i * 1.7) * 34) % WIDTH;
        const y = 150 + i * 47 % 82 + sin(seconds * .53 + i * 2.3) * 14;
        ctx.globalAlpha = max(0, sin(seconds * (.9 + i * .07) + i * 1.9)) * (.3 + tone.night * .6);
        sprite(ctx, 'spark', x, y);
    }
    ctx.globalAlpha = 1;
}

/* alpha: fração do passo seguinte já decorrida, para telas acima de 60 Hz. */
export function draw(game, alpha, seconds, dt) {
    if (!ratio) return;
    backdrop(game);
    const ctx = fctx, { room } = game;
    const t = game.clock + alpha;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (room.pit) liquid(ctx, game, t, seconds);
    if (room.croc) crocodiles(ctx, game, t, seconds, dt);
    if (room.vine) vine(ctx, game, t);
    objects(ctx, game, alpha, seconds);
    const torch = torchX(room);
    sprite(ctx, 'torch', torch, 321, floor(seconds * 11));
    halo(ctx, torch, 312, 84 + sin(seconds * 9) * 5 + sin(seconds * 23) * 3);
    if (!room.ladder) {
        const x = game.lastScorpionX + (game.scorpionX - game.lastScorpionX) * alpha;
        shadow(ctx, x, FLOOR + 1, 15);
        sprite(ctx, 'scorpion', x, FLOOR + 1, floor(seconds * 9), game.x < x);
    }
    hero(ctx, game, alpha, seconds, dt);
    drawPuffs(ctx, dt);
    motes(ctx, seconds);
}

export const stats = () => ({ ratio, cache: cache.length, width: back.width, height: back.height });
