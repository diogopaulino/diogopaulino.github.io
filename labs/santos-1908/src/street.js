/**
 * street — ruas do centro: calçamento de paralelepípedo com caimento para as sarjetas, passeios de
 * laje com meio-fio de granito, lampiões a gás, posteamento do telégrafo, quiosques da praça e gente.
 *
 *   caimento da rua: y = −0,07·(d/b)²  (d = distância ao eixo, b = meia largura)
 */
import * as THREE from 'three';
import { fbm2, seeded } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { landHeight } from './world.js';
import { Batch, bar, box, cyl, lathe, P } from './kit.js';
import { spread } from './shapes.js';
import { gasLamp } from './lamp.js';
import { patrol } from './walk.js';
import { createTalk, glance, idleOf } from './gaze.js';
import { Frame } from './facade.js';
import { BLOCKS_X, BLOCKS_Z } from './city.js';

const Y = LAYOUT.quayY;
const KERB = 0.16;
/** Pátio da estação: trilhos sobre lastro em vez de calçamento (rail.js). */
export const YARD = { x0: 48, x1: 56.5, z0: 258, z1: 505 };

function telegraphPole(mats) {
    const bt = new Batch(mats);
    bt.add('wood', cyl(0.15, 0.1, 8.6, 0, 0, 0, 9), 0x7a6248, 1.4);
    for (const y of [7.5, 8.05]) {
        bt.add('wood', box(1.7, 0.1, 0.09, 0, y, 0.1), 0x6e5840, 1.2);
        for (const x of [-0.75, -0.45, 0.45, 0.75]) {
            bt.add('iron', cyl(0.012, 0.012, 0.12, x, y + 0.1, 0.1, 5), 0x3a3834);
            bt.add('paint', lathe([[0.045, 0], [0.05, 0.03], [0.034, 0.05], [0.042, 0.08], [0.02, 0.11], [0, 0.115]], 8, x, y + 0.16, 0.1), 0xe8e8e2);
        }
    }
    bt.add('iron', bar(P(0, 7.05, 0.1), P(0.6, 7.52, 0.1), 0.018, 5), 0x3a3834);
    bt.add('iron', bar(P(0, 7.05, 0.1), P(-0.6, 7.52, 0.1), 0.018, 5), 0x3a3834);
    return bt;
}

/** Quiosque oitavado de madeira e ferro, comum nas praças da época. */
function kiosk(mats) {
    const bt = new Batch(mats);
    const ring = (profile) => {
        const g = lathe(profile, 8).rotateY(Math.PI / 8).toNonIndexed();
        g.computeVertexNormals();
        return g;
    };
    bt.add('ashlar', ring([[1.75, 0], [1.75, 0.18], [0, 0.18]]), 0xcfc8ba, 2);
    bt.add('wood', ring([[1.45, 0.18], [1.45, 1.15], [1.6, 1.18], [1.6, 1.26], [1.4, 1.26]]), 0x4d7a62, 1.4);
    bt.add('woodDark', ring([[1.2, 1.2], [1.2, 2.5]]), 0x3a3028, 1.4);
    bt.add('wood', ring([[1.46, 2.3], [2.25, 2.55], [2.27, 2.7], [1.5, 3.05]]), 0xe4dcc4, 1.4);
    bt.add('zinc', ring([[1.6, 3.02], [0.9, 3.4], [0.55, 3.9], [0.2, 4.05], [0.08, 4.5], [0, 4.55]]), 0x9ab0a4, 1);
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        bt.add('wood', cyl(0.05, 0.05, 1.2, Math.sin(a) * 1.44, 1.24, Math.cos(a) * 1.44, 6), 0xe4dcc4, 1);
    }
    return bt;
}

export function createStreets({ ctx, b, group, mats, blocks, sign }) {
    const { quality, crowd, tier } = ctx;
    const low = tier === 'low';
    const rnd = seeded(1839);
    const xEnd = Math.max(...blocks.map((k) => k.x1)) + 9;
    const z0 = BLOCKS_Z[0][0] - 9;
    const z1 = BLOCKS_Z[BLOCKS_Z.length - 1][1] + 9;

    // ---------- pavimento ----------
    const pave = (xa, xb, za, zb, along) => {
        const cell = low ? 16 : 7;
        const cross = low ? 2 : 4;
        const nx = along === 'z' ? cross : Math.max(1, Math.round((xb - xa) / cell));
        const nz = along === 'z' ? Math.max(1, Math.round((zb - za) / cell)) : cross;
        const at = (i, j) => {
            const x = xa + ((xb - xa) * i) / nx;
            const z = za + ((zb - za) * j) / nz;
            const d = along === 'z' ? (2 * i) / nx - 1 : (2 * j) / nz - 1;
            return { point: [x, Y - 0.07 * d * d, z], tone: (0.84 + 0.3 * fbm2(x * 0.07, z * 0.07, 3, 0, 12)) * (1 - 0.26 * d ** 4), uv: [x, z] };
        };
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
            const mx = xa + ((xb - xa) * (i + 0.5)) / nx;
            const mz = za + ((zb - za) * (j + 0.5)) / nz;
            if (landHeight(mx, mz) > Y + 0.8) continue;
            const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
            b.quad('street', ...q.map((v) => v.point), q.map((v) => v.uv), 0xd2cabb, q.map((v) => v.tone));
        }
    };
    pave(48, 64, z0, YARD.z0, 'z');
    pave(YARD.x1, 64, YARD.z0, z1, 'z');
    for (let i = 0; i < BLOCKS_X.length - 1 && BLOCKS_X[i][1] < xEnd - 9.5; i++) pave(BLOCKS_X[i][1], BLOCKS_X[i + 1][0], z0, z1, 'z');
    const gaps = [[z0, BLOCKS_Z[0][0]], ...BLOCKS_Z.slice(1).map(([a], i) => [BLOCKS_Z[i][1], a]), [BLOCKS_Z[BLOCKS_Z.length - 1][1], z1]];
    for (const [a, c] of gaps) for (const [i, [xa, xb]] of BLOCKS_X.entries()) if (xb < xEnd) pave(i ? xa : 64, xb, a, c, 'x');

    // ---------- passeios ----------
    const GRANITE = 0xcbc4b6;
    for (const k of blocks) {
        const [xa, xb] = [k.xi === 0 ? 66 : k.x0, k.x1];
        const [ax, bx, az, bz] = [xa - (k.xi === 0 ? 2 : 1.4), xb + 1.4, k.z0 - 1.4, k.z1 + 1.4];
        b.floor(k.open ? 'ashlar' : 'earth', xa, xb, k.z0, k.z1, Y + KERB - 0.01, k.open ? 0xc4bcab : 0xb8a88e, 0.9);
        const slab = (x0, x1, za, zb) => b.floor('ashlar', x0, x1, za, zb, Y + KERB, 0xbfb8a9, 0.94);
        slab(ax, xa, az, bz);
        slab(xb, bx, az, bz);
        slab(xa, xb, az, k.z0);
        slab(xa, xb, k.z1, bz);
        if (k.xi > 2) continue;
        // meio-fio: pedra de 16 cm, mais clara e gasta que o passeio
        const kerb = (x0, x1, za, zb) => b.box('ashlar', x0, x1, Y - 0.2, Y + KERB + 0.012, za, zb, GRANITE);
        kerb(ax - 0.16, ax, az, bz);
        kerb(bx, bx + 0.16, az, bz);
        kerb(ax, bx, az - 0.16, az);
        kerb(ax, bx, bz, bz + 0.16);
    }

    // ---------- lampiões, telégrafo, quiosques ----------
    const near = blocks.filter((k) => k.xi === 0 && k.zi !== 10);
    const lamps = [];
    for (const k of near) for (let z = k.z0 + 4; z < k.z1; z += 26) lamps.push({ x: 64.4, y: Y + KERB, z });
    if (!low) for (const k of blocks) if (k.xi === 1) lamps.push({ x: k.x0 - 1.1, y: Y + KERB, z: (k.z0 + k.z1) / 2 });
    spread(gasLamp(mats), lamps, group, { name: 'lampiao-rua' });

    const SPAN = 34;
    const poles = [];
    for (let z = z0 + 20; z < 230; z += SPAN) poles.push({ x: 47.6, y: Y - 0.05, z, rz: (rnd() - 0.5) * 0.025 });
    spread(telegraphPole(mats), poles, group, { name: 'telegrafo' });
    const wire = [];
    for (const a of poles.slice(0, -1)) for (const y of [7.5, 8.05]) for (const x of [-0.75, -0.45, 0.45, 0.75]) {
        // flecha de 45 cm em 34 m de vão
        for (let k = 0; k < 8; k++) for (const u of [k / 8, (k + 1) / 8]) wire.push(47.6 + x, Y + y + 0.22 - 1.8 * u * (1 - u), a.z + SPAN * u + 0.1);
    }
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    const wires = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x24262a, transparent: true, opacity: 0.55 }));
    wires.name = 'fios';
    group.add(wires);

    spread(kiosk(mats), [[70.5, 99.5], [70.5, 142.5], [100, 121]].map(([x, z]) => ({ x, y: Y + KERB, z })), group, { name: 'quiosque' });

    // tabuleta da estação na rua
    const post = new Frame(b, 63.6, Y, 259.4, 0, -1);
    for (const u of [0.2, 3.4]) post.box('woodDark', u - 0.06, u + 0.06, 0, 3.4, -0.06, 0.06, 0x7a6a58, 1, true);
    sign(post, 0.26, 3.34, 2.75, 0.34, 28, 0.05);

    // ---------- gente ----------
    const steps = [];
    const talks = [];
    const dye = () => { const k = 0.75 + rnd() * 0.45; return [new THREE.Color(k, k, k * (0.9 + rnd() * 0.15)), new THREE.Color(k * 0.95, k * 0.95, k), new THREE.Color(k, k, k)]; };
    const TOWN = [['ge1', 'walk'], ['la1', 'ladywalk'], ['ge2', 'stroll'], ['ba3', 'walk3'], ['bo1', 'walk2'], ['ve1', 'ladywalk'], ['ge1', 'walk3'], ['ba1', 'walk']];
    const n = Math.round(quality.walkers * 0.5);
    for (let i = 0; i < n; i++) {
        const k = near[(i * 5 + 2) % near.length];
        const [type, clip] = TOWN[i % TOWN.length];
        const idle = idleOf(type, rnd);
        const who = crowd.add(type, [clip, idle], { scale: 0.96 + rnd() * 0.08, tint: dye() });
        const x = [64.95, 65.45][i % 2];
        const a = k.z0 + 2 + rnd() * 14;
        const c = k.z1 - 2 - rnd() * 14;
        // um em cada quatro atravessa a rua em diagonal
        const ends = i % 4 === 3 ? [[47.6 + 5 * rnd(), Y, a], [57 + 5 * rnd(), Y, a + 26]] : [[x, Y + KERB, a], [x, Y + KERB, c]];
        steps.push(patrol(crowd, who, ends[i % 2], ends[1 - (i % 2)], { clip, idle, rest: 4 + rnd() * 7, off: rnd() * 120 }));
    }
    for (let i = 0; i < Math.round(quality.walkers * 0.14); i++) {
        const spot = i < 6 ? [72.6 + rnd() * 1.4, Y + KERB, [99.5, 142.5][i % 2] + (rnd() - 0.5) * 3] : [64.9 + rnd() * 0.4, Y + KERB, near[(i * 3 + 7) % near.length].z0 + 6 + rnd() * 20];
        const m = 2 + Math.floor(rnd() * 2);
        const a0 = rnd() * 6.28;
        const members = [];
        for (let j = 0; j < m; j++) {
            const a = a0 + (j / m) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
            const type = TOWN[Math.floor(rnd() * TOWN.length)][0];
            const clip = idleOf(type, rnd);
            const say = rnd.pick(['talk1', 'talk2']);
            const who = crowd.add(type, [clip, say], { tint: dye() });
            Object.assign(who, { x: spot[0] + Math.sin(a) * 0.45, y: spot[1], z: spot[2] + Math.cos(a) * 0.5, yaw: a + Math.PI });
            members.push({ who, clip, say });
        }
        talks.push(createTalk(members, rnd() * 50));
    }

    // largo do Valongo: quem espera, se despede ou só olha o trem sair
    const watchers = [];
    const stand = (type, x, z, yaw) => {
        const clip = idleOf(type, rnd);
        const who = crowd.add(type, [clip], { scale: 0.97 + rnd() * 0.06, tint: dye() });
        Object.assign(who, { x, y: x > 64 ? Y + KERB : Y, z, yaw });
        watchers.push({ who, ph: rnd() * 50 });
    };
    const chat = (types, x, z, r) => {
        const a0 = rnd() * 6.28;
        talks.push(createTalk(types.map((type, j) => {
            const a = a0 + (j / types.length) * Math.PI * 2;
            const clip = idleOf(type, rnd);
            const say = rnd.pick(['talk1', 'talk2']);
            const who = crowd.add(type, [clip, say], { scale: 0.97 + rnd() * 0.06, tint: dye() });
            Object.assign(who, { x: x + Math.sin(a) * r, y: x > 64 ? Y + KERB : Y, z: z + Math.cos(a) * r, yaw: a + Math.PI });
            return { who, clip, say };
        }), rnd() * 50));
    };
    chat(['ge1', 'la1', 'ge2'], 61.4, 250.6, 0.62);
    stand('la1', 60.2, 255.6, -0.5);
    stand('bo1', 59.5, 255.9, -0.5);
    stand('ge2', 65.1, 241.5, -1.1);
    if (!low) {
        chat(['ba1', 'ba5'], 47.6, 259.4, 0.5);
        chat(['ge2', 've1', 'ba3'], 62.2, 238.4, 0.62);
        stand('ge1', 61, 255.2, -0.6);
        stand('ba4', 64.9, 246.4, -1);
        for (const [type, clip, a, c, off] of [['ge1', 'walk3', [59.4, 218], [60.2, 256], 12], ['la1', 'ladywalk', [62.8, 228], [62.2, 257], 40], ['ba3', 'walk', [57.4, 226], [58.8, 253], 7]]) {
            const idle = idleOf(type, rnd);
            const who = crowd.add(type, [clip, idle], { scale: 0.97 + rnd() * 0.06, tint: dye() });
            steps.push(patrol(crowd, who, [a[0], Y, a[1]], [c[0], Y, c[1]], { clip, idle, rest: 6, off }));
        }
    }
    const train = { x: LAYOUT.streetX, y: Y + 2.4, z: 270, spread: 10, p: 0.75 };

    return {
        update(t) {
            train.z = 262 - Math.max(0, t - 152) * 1.6;
            for (const w of watchers) {
                w.who.time = t + w.ph;
                glance(w.who, t, w.ph, train, 0.4);
            }
            for (const f of steps) f(t);
            for (const f of talks) f(t);
        }
    };
}
