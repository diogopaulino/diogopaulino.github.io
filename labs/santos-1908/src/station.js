/**
 * station — Estação do Valongo da São Paulo Railway (V01): dois pavimentos, corpo central saliente com
 * frontão e relógio, pavilhões nas pontas cobertos em quatro águas e marquise de ferro e zinco sobre a
 * plataforma. Fachada tratada como na reforma de 1895–1899; as medidas são estimativa por fotografia.
 *
 * Relógio: 9h40 em t = 148 s, avançando em tempo real (30°/h e 6°/min, sentido horário).
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, bar, box, lathe, rbox, P } from './kit.js';
import { merge, prism, spread } from './shapes.js';
import { gasLamp } from './lamp.js';
import { Frame } from './facade.js';
import { glance, idleOf } from './gaze.js';

const Y = LAYOUT.quayY;
export const PLATFORM = { x0: 56.75, x1: 66, y: Y + 0.62, z0: 262, z1: 346 };

function dial() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#ece6d6';
    g.fillRect(0, 0, 256, 256);
    g.translate(128, 128);
    g.strokeStyle = g.fillStyle = '#1c1a18';
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke();
    g.beginPath(); g.arc(0, 0, 106, 0, 7); g.lineWidth = 1.5; g.stroke();
    g.font = 'bold 27px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => {
        g.save();
        g.rotate((i / 12) * Math.PI * 2);
        g.fillText(s, 0, -86);
        g.restore();
    });
    for (let i = 0; i < 60; i++) {
        g.save();
        g.rotate((i / 60) * Math.PI * 2);
        g.fillRect(-1, -118, 2, i % 5 ? 11 : 16);
        g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

/** Vão da marquise (5 m): coluna de ferro fundido, mãos-francesas, viga treliçada e lambrequim. */
function canopyBay(mats, bay) {
    const bt = new Batch(mats);
    const GREEN = 0x3c5a4a;
    const X = -4.6;
    bt.add('iron', lathe([[0.2, 0], [0.2, 0.14], [0.13, 0.22], [0.12, 0.75], [0.085, 0.85], [0.07, 3.2], [0.1, 3.26], [0.08, 3.34], [0.15, 3.52], [0.15, 3.6]], 12, X, 0, 0), GREEN);
    const arm = (dx, dz) => {
        const g = [];
        const pts = [];
        for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI / 2;
            const out = (1 - Math.cos(a)) * 1.2;
            pts.push(P(X + dx * out, 2.55 + Math.sin(a) * 1.05, dz * out));
        }
        for (let i = 0; i < 8; i++) g.push(bar(pts[i], pts[i + 1], 0.025, 5));
        const ring = new THREE.TorusGeometry(0.17, 0.016, 5, 14);
        g.push(dx ? ring.translate(X + dx * 0.3, 3.3, 0) : ring.rotateY(Math.PI / 2).translate(X, 3.3, dz * 0.3));
        return merge(g);
    };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bt.add('iron', arm(dx, dz), GREEN);
    bt.add('iron', box(0.1, 0.09, bay, X, 3.58, bay / 2), GREEN);
    bt.add('iron', box(0.08, 0.06, bay, X, 3.95, bay / 2), GREEN);
    for (let i = 0; i < 8; i++) bt.add('iron', bar(P(X, i % 2 ? 3.95 : 3.65, (i / 8) * bay), P(X, i % 2 ? 3.65 : 3.95, ((i + 1) / 8) * bay), 0.014, 4), GREEN);
    // tesoura da parede ao beiral: sobe para fora, a água escorre para a calha junto à parede
    bt.add('iron', bar(P(X - 1.8, 4.42, 0), P(0, 3.98, 0), 0.035, 5), GREEN);
    bt.add('iron', bar(P(X, 3.65, 0), P(0, 3.7, 0), 0.02, 5), GREEN);
    for (let i = 1; i < 5; i++) bt.add('iron', bar(P(X + i * 0.92, 3.66, 0), P(X + i * 0.92, 4.28 - i * 0.06, 0), 0.014, 4), GREEN);
    const sheet = (flip) => {
        const g = new THREE.PlaneGeometry(6.55, bay).rotateX(flip ? Math.PI / 2 : -Math.PI / 2);
        return g.rotateZ(-Math.atan2(0.44, 6.4)).translate(-3.2, flip ? 4.2 : 4.24, bay / 2);
    };
    bt.add('zinc', sheet(false), 0xc2c6c2, 1);
    bt.add('zinc', sheet(true), 0x8a8e8a, 1);
    const teeth = [];
    for (let i = 0; i < 20; i++) {
        const low = -0.34 + (i % 2) * 0.09;
        teeth.push(prism([[-0.012, low], [0.012, low], [0.012, 0], [-0.012, 0]], (i / 20) * bay, ((i + 0.93) / 20) * bay).translate(-6.46, 4.5, 0));
    }
    bt.add('wood', merge(teeth), 0xe0d8c0, 1);
    return bt;
}

function benchParts(mats) {
    const bt = new Batch(mats);
    for (let i = 0; i < 5; i++) bt.add('wood', rbox(0.09, 0.035, 2, -0.24 + i * 0.105, 0.43, 0, 0.012), 0x9a7650, 1.2);
    for (let i = 0; i < 4; i++) bt.add('wood', rbox(0.03, 0.09, 2, 0.24 + i * 0.03, 0.55 + i * 0.12, 0, 0.012), 0x9a7650, 1.2);
    for (const s of [-0.85, 0, 0.85]) {
        bt.add('iron', bar(P(-0.24, 0, s), P(-0.18, 0.43, s), 0.022, 6), 0x24302a);
        bt.add('iron', bar(P(0.26, 0, s), P(0.18, 0.43, s), 0.022, 6), 0x24302a);
        bt.add('iron', bar(P(0.2, 0.43, s), P(0.36, 0.98, s), 0.02, 6), 0x24302a);
    }
    return bt;
}

function trunkParts(mats) {
    const bt = new Batch(mats);
    bt.add('leather', rbox(0.3, 0.42, 0.62, 0, 0, 0, 0.035), 0xffffff, 0.8);
    for (const z of [-0.18, 0.18]) bt.add('leather', box(0.31, 0.425, 0.035, 0, 0, z), 0x5a4030, 0.8);
    bt.add('leather', new THREE.TorusGeometry(0.07, 0.013, 5, 10, Math.PI).rotateY(Math.PI / 2).translate(0, 0.42, 0), 0x4a3426);
    return bt;
}

export function buildStation({ ctx, b, units, group, mats, fill, cornice, sign, hip }) {
    const { crowd, tier, quality } = ctx;
    const low = tier === 'low';
    const rnd = seeded(1867);
    const TRIM = 0xf1ebdc;
    const COL = 0xe8c98c;
    const GRANITE = 0xd2cbbd;
    const { x0, x1, z0, z1, y: y0 } = PLATFORM;
    const H1 = 5.3;
    const H = 10.4;

    // ---------- plataforma ----------
    b.floor('ashlar', x0, x1 + 1, z0, z1, y0, 0xc4bcac, 0.96);
    b.box('ashlar', x0 - 0.12, x0 + 0.5, y0 - 0.16, y0 + 0.012, z0, z1, 0xe0dace);
    b.box('brick', x0, x0 + 0.35, Y - 0.4, y0 - 0.16, z0, z1, 0xc8b8a8, 0.8);
    b.box('ashlar', x0, x1, Y - 0.4, y0 - 0.002, z0 - 0.3, z0, GRANITE);
    for (let i = 0; i < 3; i++) b.box('ashlar', x0 + 0.6, x1 - 0.4, Y - 0.2, y0 - (i + 1) * 0.155, z0 - 0.3 - (i + 1) * 0.34, z0 - 0.3 - i * 0.34, GRANITE, 0.95);

    // ---------- corpos ----------
    const D = 15;
    /** Corpo com n eixos na frente; `out` = quanto avança sobre a plataforma. */
    const body = (za, zb, n, out, rise, grand = false) => {
        const W = zb - za;
        const X = 66 - out;
        const front = new Frame(b, X, y0, za, -1, 0, za, 0);
        const faces = [
            [front, W, n, true],
            [new Frame(b, 66 + D, y0, zb, 1, 0, za, 0), W, n, true],
            [new Frame(b, 66 + D, y0, za, 0, -1, 0, 0), D + out, 5, za < 268],
            [new Frame(b, X, y0, zb, 0, 1, 0, 0), D + out, 5, zb > 338]
        ];
        for (const [f, w, k, pierced] of faces) {
            if (!pierced) { f.face('plasterClean', 0, w, 0, H + 1, 0, COL, 0.75, 1); continue; }
            const st = w / k;
            for (const [ya, yb, arch] of [[0, H1, true], [H1, H, false]]) {
                const list = Array.from({ length: k }, (_, i) => {
                    const door = arch && f === front && (grand || i % 2 === 0);
                    return { u: (i + 0.5) * st, w: Math.min(1.7, st - 0.8), y: ya + (door ? 0.02 : 0.95), h: door ? 2.95 : arch ? 2 : 2.3, arch: arch ? Math.min(0.85, (st - 0.8) / 2) : 0.22, door };
                });
                f.wall('plasterClean', 0, w, ya, yb, list, COL, { ao0: ya ? 0.97 : 0.7, ao1: 0.95, depth: 0.36 });
                for (const o of list) {
                    fill(f, o, o.door ? 'door' : 'sash', o.door ? 0x3a4a3c : TRIM, rnd, !low);
                    f.surround('plasterClean', o, TRIM, { width: 0.2, out: 0.08, hood: !arch });
                    if (arch) f.box('plasterClean', o.u - 0.16, o.u + 0.16, o.y + o.h + o.arch - 0.05, o.y + o.h + o.arch + 0.42, 0, 0.16, TRIM);
                }
            }
            // cunhais de almofadas alternadas
            for (let i = 0; i < 16; i++) {
                const q = i % 2 ? 0.4 : 0.55;
                f.box('plasterClean', 0, q, 0.75 + i * 0.6, 1.32 + i * 0.6, 0, 0.09, TRIM);
                f.box('plasterClean', w - q, w, 0.75 + i * 0.6, 1.32 + i * 0.6, 0, 0.09, TRIM);
            }
            f.box('ashlar', 0, w, 0, 0.72, 0, 0.1, GRANITE, 0.86);
            f.mould('plasterClean', 0, w, [[0, H1 - 0.32], [0.14, H1 - 0.22], [0.2, H1 - 0.04], [0.2, H1 + 0.08], [0, H1 + 0.13]], TRIM);
            cornice(f, w, H, TRIM, 1.3);
            f.box('plasterClean', 0, w, H, H + 0.95, -0.35, 0, COL, 1, true);
            f.box('plasterClean', -0.05, w + 0.05, H + 0.95, H + 1.1, -0.42, 0.1, TRIM, 1, true);
        }
        hip(new Frame(b, X + 0.4, y0, za + 0.4, -1, 0), W - 0.8, D + out - 0.8, H + 0.55, rise, 'roof', 0xe2d2c6);
        return front;
    };
    const flank = body(267, 276, 3, 0.9, 4.4);
    body(276, 297, 7, 0, 3.2);
    const c = body(297, 313, 5, 1.4, 4.2, true);
    body(313, 334, 7, 0, 3.2);
    body(334, 343, 3, 0.9, 4.4);

    // ---------- frontão curvo com relógio ----------
    const P0 = H + 1.1;
    const prof = [[2.4, 0], [2.7, 1.0], [4.2, 1.5], [5.2, 2.9], [6.4, 3.9], [8, 4.35], [9.6, 3.9], [10.8, 2.9], [11.8, 1.5], [13.3, 1.0], [13.6, 0]];
    for (let i = 0; i < prof.length - 1; i++) {
        const [a, ya] = prof[i];
        const [d, yd] = prof[i + 1];
        b.quad('plasterClean', c.at(a, P0, 0.02), c.at(d, P0, 0.02), c.at(d, P0 + yd, 0.02), c.at(a, P0 + ya, 0.02), [[a, 0], [d, 0], [d, yd], [a, ya]], COL);
        b.quad('plasterClean', c.at(d, P0, -0.6), c.at(a, P0, -0.6), c.at(a, P0 + ya, -0.6), c.at(d, P0 + yd, -0.6), [[d, 0], [a, 0], [a, ya], [d, yd]], COL);
        b.quad('plasterClean', c.at(a, P0 + ya, 0.18), c.at(d, P0 + yd, 0.18), c.at(d, P0 + yd, -0.7), c.at(a, P0 + ya, -0.7), [[a, 0], [d, 0], [d, 0.9], [a, 0.9]], TRIM);
        b.quad('plasterClean', c.at(a, P0 + ya - 0.26, 0.18), c.at(d, P0 + yd - 0.26, 0.18), c.at(d, P0 + yd, 0.18), c.at(a, P0 + ya, 0.18), [[a, 0], [d, 0], [d, 0.26], [a, 0.26]], TRIM);
    }
    for (const u of [1.2, 14.8]) units.add('vase', c.matrix(u, P0, -0.16, 1.8, 1.8, 1.8), TRIM);
    const [cx, cy, cz] = c.at(8, P0 + 2.15, 0.06);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.98, 40), new THREE.MeshStandardMaterial({ map: dial(), roughness: 0.35 }));
    face.position.set(cx, cy, cz);
    face.rotation.y = -Math.PI / 2;
    face.name = 'relogio';
    group.add(face);
    b.geo('plasterClean', new THREE.TorusGeometry(1.06, 0.13, 8, 40), TRIM, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(cx, cy, cz));
    const handMat = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.5 });
    const hand = (len, w, z) => {
        const s = new THREE.Shape([[-w, -0.18], [w, -0.18], [w * 0.6, len], [0, len + 0.07], [-w * 0.6, len]].map(([x, y]) => new THREE.Vector2(x, y)));
        const m = new THREE.Mesh(new THREE.ShapeGeometry(s), handMat);
        m.position.z = z;
        face.add(m);
        return m;
    };
    const hour = hand(0.5, 0.05, 0.02);
    const minute = hand(0.78, 0.035, 0.03);
    sign(c, 3.6, 12.4, H1 + 0.18, 0.62, 28, 0.12);
    sign(flank, 2.2, 6.8, H1 + 0.18, 0.5, 26, 0.12);

    // ---------- marquise, lampiões, bancos, bagagem ----------
    const bays = [];
    for (let z = z0 + 6; z < 341; z += 5) bays.push({ x: 65.6, y: y0, z });
    spread(canopyBay(mats, 5), bays, group, { name: 'marquise' });
    spread(gasLamp(mats), [{ x: 57.7, y: y0, z: 264 }, { x: 57.7, y: y0, z: 344.6 }], group, { name: 'lampiao-estacao' });
    spread(benchParts(mats), [271.5, 280.5, 290.5, 319.5, 329.5].map((z) => ({ x: 64.4, y: y0, z })), group, { name: 'banco' });
    const luggage = [];
    for (let i = 0; i < (low ? 10 : 26); i++) {
        const under = i % 5 === 4 ? luggage[i - 1] : null;
        luggage.push({
            x: under ? under.x : 58.9 + (i % 3) * 0.42 + rnd() * 0.2,
            y: under ? y0 + 0.42 * under.s : y0,
            z: under ? under.z : [269, 277, 284, 293, 300, 311, 325][i % 7] + rnd() * 1.6,
            ry: rnd() * 1.4, s: 0.85 + rnd() * 0.35
        });
    }
    spread(trunkParts(mats), luggage, group, { name: 'malas' });

    // ---------- gente na plataforma ----------
    const people = [];
    const put = (type, clip, x, z, yaw, hail = false) => {
        const k = 0.8 + rnd() * 0.4;
        const wave = hail && (rnd() < 0.6 ? 'wave' : 'wave2');
        const who = crowd.add(type, wave ? [clip, wave] : [clip], { scale: 0.96 + rnd() * 0.08, tint: [0, 1, 2].map(() => new THREE.Color(k, k, k)) });
        Object.assign(who, { x, y: y0, z, yaw });
        people.push({ who, clip, wave, phase: rnd() * 30 });
    };
    put('cu1', 'point', 57.9, 266.4, -2.2);
    put('cu1', 'behind', 58.3, 296, -1.9);
    put('bo1', 'wait3', 58.2, 270.5, -1.5, true);
    const KIND = ['ge1', 'la1', 'ge2', 'ba3', 'la1', 've1', 'ge1', 'bo1'];
    const train = { x: LAYOUT.streetX, y: y0 + 1.9, z: 285, spread: 14, p: 0.7 };
    const n = Math.round(quality.walkers * 0.42);
    for (let i = 0; i < n; i++) {
        const z = 268 + ((i + rnd() * 0.8) / n) * 66;
        const type = KIND[i % KIND.length];
        put(type, idleOf(type, rnd), 57.8 + rnd() * 2.2, z, -Math.PI / 2 + (rnd() - 0.5) * 1.1, rnd() < 0.55);
    }

    return {
        update(t) {
            const m = 9 * 60 + 40 + (t - 148) / 60;
            minute.rotation.z = -((m % 60) / 60) * Math.PI * 2;
            hour.rotation.z = -((m % 720) / 720) * Math.PI * 2;
            train.z = 285 - Math.max(0, t - 152) * 1.4;
            for (const { who, clip, wave, phase } of people) {
                glance(who, t, phase, train, 0.4);
                // depois do apito, quem fica acena até o trem sair da plataforma
                const k = wave ? Math.min(1, Math.max(0, (t - 149 - (phase % 3)) / 0.5)) * Math.min(1, Math.max(0, (172 - t) / 0.5)) : 0;
                who.clip = k >= 1 ? wave : clip;
                who.time = t + phase;
                who.clipB = k > 0 && k < 1 ? wave : null;
                who.timeB = t + phase;
                who.mix = k;
            }
        }
    };
}
