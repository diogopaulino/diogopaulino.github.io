/**
 * mules — carroças de duas rodas puxadas por mula, o frete do porto em 1908 (P04).
 *
 * Mula: cavalo do kit compartilhado (creature.js) com as proporções do cruzamento, 1,40 m de
 * cernelha: orelha longa, crina curta em pé, cauda fina de tufo, focinho claro. A passada segue a
 * distância: φ = 2π·s / passada, então o casco não escorrega.
 */
import * as THREE from 'three';
import { createCreature, poseCreature, CREATURES } from '../../shared/gfx/creature.js';
import { seeded } from '../../shared/gfx/core.js';
import { Batch, box, rbox, cyl, bar, lathe, P } from './kit.js';
import { merge, shade, spread, tube } from './shapes.js';
import { sackGeometry, sackMaterial } from './cargo.js';

const H = CREATURES.horse;
const COATS = [
    { base: 0x5d4632, belly: 0x9a8264, mane: 0x1c1511, socks: 0x2a1f18, sockH: 0.45, muzzle: 0xa48f74, tail: 0x1c1511 },
    { base: 0x37291f, belly: 0x6e5640, mane: 0x120e0c, socks: 0x1a1411, sockH: 0.5, muzzle: 0x8a7258, tail: 0x120e0c },
    { base: 0x857a6c, belly: 0xb4aa9a, mane: 0x3a332c, socks: 0x3c342e, sockH: 0.42, muzzle: 0xc2b8a8, tail: 0x3a332c },
    { base: 0x6e4527, belly: 0x9e7a54, mane: 0x241811, socks: 0x2c1e16, sockH: 0.4, muzzle: 0xb09676, tail: 0x241811 }
];
const SCALE = 0.9;

export function createMule(i, tier) {
    const spec = {
        ...H, label: 'mula', variant: null,
        coat: { ...H.coat, ...COATS[i % COATS.length] },
        head: { ...H.head, ears: { ...H.head.ears, len: 0.31, w: 0.1, out: 0.34, back: 0.1 } },
        tail: { ...H.tail, prof: [[0, 0.034, 0.034], [0.3, 0.026, 0.026], [0.6, 0.03, 0.03], [0.82, 0.052, 0.046], [1, 0.012, 0.012]] },
        extras: { ...H.extras, mane: { n: 14, len: 0.075, t0: 0, t1: 0.95, forelock: true } }
    };
    const c = createCreature(spec, { seed: i + 2, scale: SCALE, detail: tier === 'high' ? 2 : tier === 'medium' ? 1 : 0, mods: { girth: 0.95, head: 1.06 } });
    c.object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return c;
}

/** Arreio: coalheira acolchoada, tirantes, selote e retranca, no espaço da mula (já em escala). */
function harness(mats) {
    const bt = new Batch(mats);
    const collar = [];
    for (let i = 0; i <= 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const y = 1.18 + Math.cos(a) * 0.34;
        collar.push([Math.sin(a) * (0.225 - 0.05 * Math.cos(a)), y, 1.13 + (1.18 - y) * -0.34, 0.052]);
    }
    bt.add('leather', tube(collar, 8), 0x8a6246, 1);
    for (const s of [-1, 1]) {
        bt.add('wood', tube(collar.filter((_, i) => (s > 0 ? i > 1 && i < 8 : i > 10 && i < 17)).map(([x, y, z]) => [x * 1.24, y, z + 0.02, 0.022]), 6), 0x8a6a42, 1);
        bt.add('leather', tube([[s * 0.29, 1.12, 1.1, 0.02], [s * 0.36, 1.08, 0.55, 0.018], [s * 0.38, 1.02, -0.2, 0.018], [s * 0.42, 0.98, -0.6, 0.018]], 5), 0x4e3526, 1);
        bt.add('leather', tube([[s * 0.13, 1.42, 0.5, 0.02], [s * 0.27, 1.22, 0.5, 0.02], [s * 0.29, 0.95, 0.5, 0.02], [s * 0.14, 0.73, 0.5, 0.02]], 5), 0x4e3526, 1);
        bt.add('leather', tube([[s * 0.1, 1.42, 0.45, 0.014], [s * 0.2, 1.38, 0, 0.014], [s * 0.27, 1.12, -0.28, 0.014], [s * 0.2, 1.05, -0.42, 0.016], [0, 1.02, -0.46, 0.016]], 5), 0x4e3526, 1);
        // cabeçada e rédea
        bt.add('leather', tube([[s * 0.1, 1.62, 1.58, 0.01], [s * 0.2, 1.46, 1.2, 0.01], [s * 0.2, 1.42, 0.55, 0.01], [s * 0.3, 1.3, -0.7, 0.01]], 4), 0x33241a, 1);
    }
    bt.add('leather', rbox(0.34, 0.09, 0.3, 0, 1.38, 0.5, 0.04), 0x7a563c, 1);
    return bt;
}

const WHEEL = { r: 0.74, x: 0.88, y: 0.74, z: -0.15 };

function cartBody(mats) {
    const bt = new Batch(mats);
    const plank = [0xb49468, 0xa58658, 0xc0a074, 0x9c7e54];
    for (let i = 0; i < 6; i++) bt.add('wood', box(0.235, 0.05, 2.7, -0.61 + i * 0.244, 0.98, -0.15), plank[i % 4], 1.4);
    for (const s of [-1, 1]) {
        bt.add('wood', box(0.09, 0.12, 5.1, s * 0.52, 0.86, 0.95), 0x7a5a38, 1.4);
        for (let i = 0; i < 3; i++) bt.add('wood', box(0.04, 0.13, 2.7, s * 0.76, 1.05 + i * 0.15, -0.15), plank[(i + 1) % 4], 1.4);
        for (const z of [-1.4, -0.55, 0.3, 1.1]) bt.add('wood', box(0.06, 0.56, 0.06, s * 0.8, 0.95, z), 0x6a4c2e, 1.4);
        // varal afina e abre um pouco até a coalheira
        bt.add('wood', bar(P(s * 0.52, 0.94, 1.6), P(s * 0.44, 1.02, 3.55), 0.05, 7, 0.034), 0x8a6a42, 1);
        bt.add('iron', cyl(0.075, 0.075, 0.03, s * 0.44, 0.985, 3.35, 10), 0x2a2623);
        bt.add('iron', bar(P(s * 0.52, 0.86, -0.15), P(s * 0.52, 0.72, -0.15), 0.05, 6), 0x2a2623);
    }
    for (const z of [-1.52, 1.22]) for (let i = 0; i < 3; i++) bt.add('wood', box(1.5, 0.13, 0.04, 0, 1.05 + i * 0.15, z), plank[i], 1.4);
    bt.add('wood', bar(P(-0.4, 0.9, 1.75), P(-0.5, 0.18, 1.6), 0.03, 6), 0x6a4c2e, 1);
    return bt;
}

function cartWheels(mats) {
    const bt = new Batch(mats);
    const { r } = WHEEL;
    for (const s of [-1, 1]) {
        const put = (g) => g.rotateZ(Math.PI / 2).translate(s * WHEEL.x, 0, 0);
        bt.add('wood', put(lathe([[r - 0.09, -0.04], [r - 0.012, -0.04], [r - 0.012, 0.04], [r - 0.09, 0.04], [r - 0.09, -0.04]], 28)), 0x8a6a42, 1.2);
        bt.add('iron', put(lathe([[r - 0.012, -0.042], [r, -0.038], [r, 0.038], [r - 0.012, 0.042]], 28)), 0x6a635a);
        bt.add('wood', put(lathe([[0, -0.2], [0.07, -0.2], [0.1, -0.12], [0.13, 0], [0.1, 0.12], [0.06, 0.16], [0, 0.16]], 14)), 0x6e4e30, 1);
        bt.add('iron', put(lathe([[0.115, -0.09], [0.125, -0.09], [0.125, -0.06], [0.115, -0.06]], 14)), 0x2a2623);
        for (let i = 0; i < 12; i++) {
            const g = shade(cyl(0.026, 0.02, r - 0.17, 0, 0.1, 0, 6), 0x94744a, (x, y) => 0.75 + 0.25 * Math.min(1, y * 2));
            bt.add('wood', g.rotateX((i / 12) * Math.PI * 2).translate(s * WHEEL.x, 0, 0), 0xffffff, 1);
        }
    }
    bt.add('iron', bar(P(-0.85, 0, 0), P(0.85, 0, 0), 0.04, 8), 0x2a2623);
    return bt;
}

/** Carga de 14 sacas em três fiadas, no espaço da carroça. */
function cartLoad() {
    const rnd = seeded(41);
    const list = [];
    for (let l = 0; l < 3; l++) {
        const rows = 3 - (l === 2 ? 1 : 0);
        for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) {
            const g = sackGeometry(6, 4, { seed: 1 + ((i + j + l) % 3) });
            g.rotateY(rnd() * 0.2 - 0.1).rotateX((rnd() - 0.5) * 0.12);
            list.push(g.translate((j - 0.5) * 0.74, 1.11 + l * 0.215, -1.0 + (i + l * 0.3) * 0.62 + l * 0.12));
        }
    }
    return merge(list);
}

/**
 * Comboio de `n` carroças. `place(i, t, out)` dá { x, y, z, yaw, s } da carroça i (s = distância andada).
 * O carroceiro anda ao lado da cabeça da mula, com o passo acertado à velocidade dela.
 */
export function createCarts(ctx, n, place, { types = ['ba3', 've1', 'ba4', 'ba1'] } = {}) {
    const { scene, mats, tier, crowd } = ctx;
    const at = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0 }));
    const body = spread(cartBody(mats), at, scene, { name: 'carroca', dynamic: true });
    const wheels = spread(cartWheels(mats), at, scene, { name: 'roda', dynamic: true });
    const gear = spread(harness(mats), at, scene, { name: 'arreio', dynamic: true });
    const load = new THREE.InstancedMesh(cartLoad(), sackMaterial(), n);
    load.castShadow = load.receiveShadow = true;
    load.frustumCulled = false;
    load.name = 'carga';
    scene.add(load);
    const teams = at.map((_, i) => {
        const mule = createMule(i, tier);
        scene.add(mule.object);
        const man = crowd.add(types[i % types.length], ['walk']);
        return { mule, man, out: {} };
    });
    const m = new THREE.Matrix4();
    const w = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    return {
        update(t, dt, camera) {
            teams.forEach((c, i) => {
                const o = place(i, t, c.out);
                const stride = c.mule.gaits.walk.stride * SCALE;
                const ph = (o.s / stride) * Math.PI * 2;
                const f = [Math.sin(o.yaw), Math.cos(o.yaw)];
                // calçamento irregular: a caixa balança pouco e devagar
                q.setFromEuler(e.set(Math.sin(o.s * 2.1) * 0.006, o.yaw, Math.sin(o.s * 1.7 + i) * 0.008, 'YXZ'));
                m.compose(v.set(o.x, o.y, o.z), q, one);
                for (const im of body) im.setMatrixAt(i, m);
                load.setMatrixAt(i, m);
                w.makeRotationX(o.s / WHEEL.r).setPosition(0, WHEEL.y, WHEEL.z).premultiply(m);
                for (const im of wheels) im.setMatrixAt(i, w);
                const { object } = c.mule;
                object.position.set(o.x + f[0] * 2.75, o.y, o.z + f[1] * 2.75);
                object.rotation.y = o.yaw;
                const near = camera.position.distanceToSquared(object.position) < 240 * 240;
                object.visible = near;
                if (near) poseCreature(c.mule, 'walk', ph, { time: t + i * 7 });
                q.setFromEuler(e.set(0, o.yaw, 0));
                m.compose(v.set(object.position.x, o.y + Math.abs(Math.sin(ph)) * 0.012, object.position.z), q, one);
                for (const im of gear) im.setMatrixAt(i, m);
                const { man } = c;
                man.x = o.x + f[0] * 3.9 + f[1] * 0.85;
                man.y = o.y;
                man.z = o.z + f[1] * 3.9 - f[0] * 0.85;
                man.yaw = o.yaw;
                man.time = o.s / crowd.pace(man, 'walk');
            });
            for (const im of [...body, ...wheels, ...gear, load]) im.instanceMatrix.needsUpdate = true;
        }
    };
}
