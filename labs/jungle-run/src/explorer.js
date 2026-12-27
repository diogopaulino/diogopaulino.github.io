/* Explorador: nove recortes pintados e um esqueleto em código. Os quadros não
   ficam prontos em imagem; cada pose é um conjunto de ângulos, e a passagem de
   uma para outra é contínua. */
import { GROUND, VINE, vineAngle } from './game.js?v=1';

/* x, y, largura, altura, pivô x, pivô y, comprimento, ângulo de repouso */
const PARTS = {
    head: [37, 134, 83, 69, 31.4, 53.8],
    tail: [86, 214, 106, 29, 100.8, 25.2],
    torso: [1, 1, 133, 131, 70.6, 109.2],
    arm: [1, 214, 83, 40, 63.8, 20.2, 46, 3.093],
    fore: [1, 134, 34, 78, 17.8, 64.9, 51.9, -1.571],
    thigh: [136, 1, 51, 110, 25.3, 12.3, 76.5, 1.58],
    shin: [189, 1, 50, 90, 30.1, 20.5, 59.4, 1.721],
    boot: [122, 134, 70, 43, 15.7, 5.5]
};
const UNIT = .18;
const { PI, sin, cos, max, min, abs } = Math;
const THIGH = PARTS.thigh[6] * UNIT, SHIN = PARTS.shin[6] * UNIT, SOLE = 6.4;

/* Ângulos em radianos, a partir da vertical; positivo é para a frente. */
const JOINTS = ['lean', 'head', 'armA', 'elbowA', 'armB', 'elbowB', 'hipA', 'kneeA', 'hipB', 'kneeB', 'drop', 'spin'];
const pose = Object.fromEntries(JOINTS.map(name => [name, 0]));
const target = { ...pose };
let last = 'idle';

const image = new Image();
export const ready = new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('explorer.webp'));
    image.src = new URL('../assets/explorer.webp', import.meta.url);
});

let near = null, far = null, scale = 0;

/* O atlas é reduzido uma vez para o tamanho da tela, com boa filtragem; daí em
   diante os recortes saem quase 1:1. A cópia escura serve ao lado de trás. */
export function resize(pixels) {
    scale = min(1, pixels * UNIT);
    near = document.createElement('canvas');
    near.width = Math.ceil(image.width * scale);
    near.height = Math.ceil(image.height * scale);
    const ctx = near.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, near.width, near.height);
    far = document.createElement('canvas');
    far.width = near.width;
    far.height = near.height;
    const shade = far.getContext('2d');
    shade.drawImage(near, 0, 0);
    shade.globalCompositeOperation = 'source-atop';
    shade.fillStyle = 'rgba(14,18,34,.5)';
    shade.fillRect(0, 0, far.width, far.height);
}

function part(ctx, atlas, name, x, y, rotation) {
    const [sx, sy, w, h, px, py] = PARTS[name];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.drawImage(atlas, sx * scale, sy * scale, w * scale, h * scale, -px * UNIT, -py * UNIT, w * UNIT, h * UNIT);
    ctx.restore();
}

function leg(ctx, atlas, x, y, hip, knee) {
    const shin = hip - knee;
    const kx = x + sin(hip) * THIGH, ky = y + cos(hip) * THIGH;
    const ax = kx + sin(shin) * SHIN, ay = ky + cos(shin) * SHIN;
    part(ctx, atlas, 'boot', ax, ay, -shin * .85);
    part(ctx, atlas, 'shin', kx, ky, PI / 2 - shin - PARTS.shin[7]);
    part(ctx, atlas, 'thigh', x, y, PI / 2 - hip - PARTS.thigh[7]);
}

function arm(ctx, atlas, x, y, shoulder, elbow) {
    const ex = x + sin(shoulder) * PARTS.arm[6] * UNIT, ey = y + cos(shoulder) * PARTS.arm[6] * UNIT;
    part(ctx, atlas, 'fore', ex, ey, PI / 2 - shoulder - elbow - PARTS.fore[7]);
    part(ctx, atlas, 'arm', x, y, PI / 2 - shoulder - PARTS.arm[7]);
}

function set(lean, head, armA, elbowA, armB, elbowB, hipA, kneeA, hipB, kneeB, drop = 0, spin = 0) {
    target.lean = lean; target.head = head;
    target.armA = armA; target.elbowA = elbowA; target.armB = armB; target.elbowB = elbowB;
    target.hipA = hipA; target.kneeA = kneeA; target.hipB = hipB; target.kneeB = kneeB;
    target.drop = drop; target.spin = spin;
}

const swingKnee = p => .22 + 1.55 * max(0, sin(2 * PI * (p - .44))) ** 1.3;

function choose(game, seconds) {
    const { pose: state, vy } = game;
    if (state === 'dead') {
        const t = game.deadTime;
        if (['fire', 'cobra', 'scorpion'].includes(game.cause)) {
            set(-.35, -.3, -.9, .5, 1.9, .6, .35, .5, -.2, .3, 0, -min(1, t / 26) * 1.45);
            return 'down';
        }
        const wave = sin(t * .34) * .3;
        set(.05, -.35, 2.75 + wave, .2, 2.75 - wave, .25, .12, .2, -.12, .25);
        return 'sink';
    }
    if (state === 'hurt') {
        set(.95, .1, 1.1, 1.7, 1.4, 1.5, 1.5, 2.3, .5, 2, 0);
        return 'hurt';
    }
    if (state === 'vine') {
        const speed = cos(game.clock * 2 * PI / VINE.period);
        set(.1 - speed * .2, -.35, 2.95, .25, 2.8, .4, .5 - speed * .55, .7, .05 - speed * .6, .5);
        return 'vine';
    }
    if (state === 'ladder') {
        const k = sin(game.stride * .17);
        set(.12, -.3, 2.3 + k * .4, .75, 2.3 - k * .4, .75, .85 + k * .55, 1.5 + k * .5, .85 - k * .55, 1.5 - k * .5);
        return 'ladder';
    }
    if (state === 'air') {
        if (game.airTime > 60 || vy > 4.2) set(.1, -.1, 2.1 + sin(seconds * 17) * .25, .6, 2.4 - sin(seconds * 17) * .25, .5, .45, .7, -.15, .5);
        else set(.28, 0, -1, .7, 1.35, .5, -.5, .75 + vy * .04, 1.15, .95 - vy * .06);
        return 'air';
    }
    if (!game.stride) {
        const breath = sin(seconds * 2.1) * .03;
        set(.06 + breath, breath * .6, -.12 + breath, .42, .18 - breath, .4, .14, .1, -.13, .06);
        return 'idle';
    }
    const p = game.stride / 92 % 1, q = (p + .5) % 1;
    const hipA = .12 + .74 * cos(2 * PI * p), hipB = .12 + .74 * cos(2 * PI * q);
    set(.27, -.08, -.12 - cos(2 * PI * p) * .75, 1.5, -.05 - cos(2 * PI * q) * .8, 1.5, hipA, swingKnee(p), hipB, swingKnee(q));
    return 'run';
}

/* Da bacia até o ponto mais baixo da bota: calcanhar com a perna à frente, ponta atrás. */
function reach(hip, knee) {
    const shin = hip - knee, turn = shin * .85;
    const boot = turn > 0 ? SOLE * cos(turn) + 2.8 * sin(turn) : max(SOLE * cos(turn), 5 * cos(turn) - 9.5 * sin(turn));
    return cos(hip) * THIGH + cos(shin) * SHIN + boot;
}

/* x, y: apoio dos pés. dt em segundos. */
export function draw(ctx, game, x, y, seconds, dt) {
    const state = choose(game, seconds);
    // A corrida segue o ciclo sem atraso; as outras poses chegam em ~80 ms.
    const speed = state === 'run' && last === 'run' ? 1 : 1 - Math.exp(-dt * (state === 'down' ? 40 : 22));
    for (const name of JOINTS) pose[name] += (target[name] - pose[name]) * speed;
    last = state;

    const { lean } = pose;
    let hipY = y - max(reach(pose.hipA, pose.kneeA), reach(pose.hipB, pose.kneeB));
    if (state === 'run') hipY -= abs(sin(2 * PI * game.stride / 92)) * 1.2;
    ctx.save();
    if (state === 'vine') {
        ctx.translate(x, y - 66);
        ctx.rotate(-vineAngle(game.clock) * .8);
        ctx.translate(-x, 66 - y);
        hipY = y - 33;
    }
    if (pose.spin) {
        ctx.translate(x, y - 5 * min(1, -pose.spin));
        ctx.rotate(pose.spin * game.facing);
        ctx.translate(-x, -y);
    }
    ctx.translate(x, hipY);
    ctx.scale(game.facing, 1);

    // O tronco foi pintado já inclinado 0,3 rad para a frente.
    const turn = lean - .3;
    const c = cos(turn), s = sin(turn);
    const at = (px, py) => [px * c - py * s, px * s + py * c];
    const [nx, ny] = at(5.8, -16.4);
    const [ax, ay] = at(-2.3, -15.4);
    const [bx, by] = at(5, -14.6);
    const wind = state === 'idle' ? -.95 : state === 'air' ? max(-.6, min(.5, game.vy * .1)) : state === 'vine' ? -.7 : -.1;
    arm(ctx, far, bx, by, pose.armB + lean, pose.elbowB);
    leg(ctx, far, 1.4, 0, pose.hipB, pose.kneeB);
    part(ctx, near, 'tail', nx - 3.6, ny + 1.6, wind + sin(seconds * 9) * .1);
    part(ctx, near, 'head', nx, ny, pose.head + lean * .35);
    leg(ctx, near, -1.2, 0, pose.hipA, pose.kneeA);
    part(ctx, near, 'torso', 0, 0, turn);
    arm(ctx, near, ax, ay, pose.armA + lean, pose.elbowA);
    ctx.restore();
}

export const shadowWidth = y => max(5, 15 - (GROUND - y) * .16);
