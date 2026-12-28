/**
 * kasato — o Kasato Maru (K01–K06): navio, emigrantes na amurada, tripulação, fumaça e esteira.
 *
 * Passageiros (H02, D02): 781 pessoas no navio real; aqui uma amostra por tier, quase toda no
 * bordo de bombordo, que é o lado do cais. Do apito (96 s) em diante parte deles acena.
 * Bandeiras: a do Japão na popa e a brasileira no mastro de vante, cortesia usual em porto
 * estrangeiro (K08); não há registro fotográfico delas naquele dia.
 */
import * as THREE from 'three';
import { installLifebuoys } from '../../shared/gfx/lifebuoy.js';
import { seeded, clamp, smoothstep } from '../../shared/gfx/core.js';
import { buildSteamer, shipMats } from './ships.js';
import { createFlag } from './flag.js';
import { patrol } from './walk.js';
import { shipTrack } from './smoke.js';
import { kasatoPose, LAYOUT, SHIP_DYN } from './config.js';

const PORT = Math.PI / 2;

/** Lugares na amurada, [x, y, z, rumo], por trecho do navio. */
function places(ship) {
    const { hull: h, sideX, boatDeckY } = ship;
    const at = (z) => h.halfBAt(z, h.deckYAt(z)) - 0.52;
    const list = { rail: [], well: [], under: [], ends: [], back: [], off: [] };
    for (let z = -25.2; z < 5.4; z += 0.6) {
        list.rail.push([sideX - 0.5, boatDeckY, z, PORT]);
        list.back.push([sideX - 1.25, boatDeckY, z + 0.3, PORT]);
        if (z < 4.6) list.under.push([at(z), h.deckYAt(z), z, PORT]);
        list.off.push([-sideX + 0.5, boatDeckY, z, -PORT]);
    }
    for (let z = -45.6; z < -27; z += 0.62) {
        list.well.push([at(z), h.deckYAt(z), z, PORT]);
        list.off.push([-at(z), h.deckYAt(z), z, -PORT]);
    }
    for (let z = 19; z < 42; z += 0.62) {
        list.well.push([at(z), h.deckYAt(z), z, PORT]);
        if (z > 20 && z < 34) list.back.push([at(z) - 0.8, h.deckYAt(z), z + 0.3, PORT]);
    }
    for (let z = -56; z < -48.4; z += 0.7) list.ends.push([at(z), h.deckYAt(z), z, PORT]);
    for (let z = 10.6; z < 14; z += 0.7) list.ends.push([sideX - 0.5, boatDeckY, z, PORT]);
    return list;
}

export function createKasato(ctx, world) {
    const { scene, quality, crowd, smoke, tier } = ctx;
    const low = tier === 'low';
    const ship = buildSteamer(shipMats(ctx.mats, tier), {
        L: LAYOUT.kasatoLength, B: LAYOUT.kasatoBeam, draft: 7.2, freeboard: 4.4, detail: { low: 0, medium: 1, high: 2 }[tier],
        name: 'KASATO MARU', seed: 1908
    });
    const g = ship.group;
    g.name = 'kasato';
    scene.add(g);
    const rings = [];
    for (const side of [-1, 1]) for (const z of [-26, -9, 3]) rings.push([side * ship.sideX, ship.boatDeckY + 0.64, z, side * PORT]);
    installLifebuoys(g, rings, low);

    // ---------- gente ----------
    const rnd = seeded(1908);
    const deckFrame = g.matrixWorld;
    const people = [];
    const lists = places(ship);
    const tone = (lo, hi) => { const k = lo + rnd() * (hi - lo); return new THREE.Color(k * (0.94 + rnd() * 0.12), k, k * (0.9 + rnd() * 0.16)); };
    const put = (type, clips, [x, y, z, yaw], { tint = null, wave = false } = {}) => {
        const who = crowd.add(type, clips, { scale: 0.96 + rnd() * 0.08, tint: tint || [tone(0.75, 1.2), tone(0.7, 1.25), tone(0.8, 1.15)] });
        Object.assign(who, { x, y, z, yaw, parent: deckFrame });
        const q = { who, clip: clips[0], ph: rnd() * 40, rate: 0.9 + rnd() * 0.2, wave: wave ? rnd() * 6.28 : null };
        people.push(q);
        return q;
    };
    for (const [key, part] of [['rail', 0.3], ['well', 0.3], ['under', 0.12], ['back', 0.14], ['ends', 0.05], ['off', 0.09]]) {
        const spots = lists[key];
        const n = Math.min(spots.length, Math.round(quality.passengers * part));
        const front = key === 'rail' || key === 'well' || key === 'under';
        // amostra espaçada com folga sorteada: aglomera sem formar fila de soldado
        for (let i = 0; i < n; i++) {
            const s = spots[Math.floor((i + rnd() * 0.9) * spots.length / n)];
            const r = rnd();
            const child = r < 0.09;
            const type = child ? rnd.pick(['jg', 'jb']) : r < 0.34 ? rnd.pick(['jf1', 'jf2', 'jf3', 'jf3']) : rnd.pick(['jm1', 'jm2', 'jm3', 'jm1', 'jm3', 'jm4']);
            const c = rnd();
            const clip = child ? (c < 0.6 ? 'look' : 'wait1') : front && c < 0.42 ? 'rail' : front && c < 0.72 ? 'rail2' : c < 0.8 ? 'look' : c < 0.88 ? 'clasp' : c < 0.94 ? 'talk1' : 'wait2';
            const turn = clip === 'talk1' ? (rnd() < 0.5 ? 1 : -1) * (0.9 + rnd() * 0.5) : (rnd() - 0.5) * 0.5;
            const wave = key !== 'off' && rnd() < 0.3;
            const reach = (clip === 'rail' ? -0.04 : 0.08) * (key === 'off' ? -1 : 1);
            put(type, wave ? [clip, 'wave'] : [clip], [s[0] + reach + (rnd() - 0.5) * 0.08, s[1], s[2] + (rnd() - 0.5) * 0.24, s[3] + turn], { wave });
        }
    }
    // rodas de conversa nos poços, longe das escotilhas e da câmera do plano de 125 s
    if (!low) for (const [x, z] of [[-4.6, -37.4], [4.7, 24.2], [-4.9, 24.8], [3.6, 32.4], [-3.4, 40], [-4.4, -26.9], [4.9, -28.2]]) {
        const y = ship.hull.deckYAt(z);
        const a = rnd() * 6.28;
        const n = 2 + Math.floor(rnd() * 2);
        for (let i = 0; i < n; i++) {
            const b = a + (i * 6.283) / n;
            put(rnd.pick(['jm1', 'jm2', 'jm3', 'jm4', 'jf1', 'jf3']), [rnd.pick(['talk1', 'talk2', 'clasp', 'behind'])], [x + Math.sin(b) * 0.55, y, z + Math.cos(b) * 0.55, b + Math.PI]);
        }
    }
    // tripulação: tijupá, asas, castelo e tombadilho
    const dk = ship.hull.deckYAt;
    const plain = [0, 0, 0].map(() => new THREE.Color(1, 1, 1));
    const crew = (type, clips, at) => put(type, clips, at, { tint: plain });
    crew('cr2', ['rail2'], [0, ship.flyY, 14.75, 0]);
    crew('cr1', ['behind'], [1.7, ship.flyY, 15.4, 0.5]);
    crew('ge1', ['point'], [-1.5, ship.flyY, 15.7, 0.35]);
    crew('cr1', ['rail2'], [ship.sideX - 0.5, ship.flyY, 15.1, PORT]);
    crew('cr2', ['look'], [ship.watch.x, ship.watch.y, ship.watch.z, 0]);
    crew('cr1', ['look'], [2.4, dk(54.2), 54.2, 0.9]);
    const hands = [
        crew('cr2', ['wait1', 'haul'], [4.0, dk(48.9), 48.9, 1.1]), crew('cr2', ['wait2', 'haul'], [3.3, dk(48.4), 48.4, 1.1]),
        crew('cr2', ['wait1', 'haul'], [4.2, dk(-55.2), -55.2, 2.0]), crew('cr2', ['wait2', 'haul'], [3.5, dk(-54.7), -54.7, 2.0])
    ];
    const rounds = [];
    for (const [a, b, off] of [[[5.1, ship.boatDeckY, -23.5], [5.1, ship.boatDeckY, 4.2], 0], [[-5.4, ship.boatDeckY, 3.8], [-5.4, ship.boatDeckY, -23], 17]]) {
        const who = crowd.add('cr2', ['walk', 'wait1']);
        who.parent = deckFrame;
        rounds.push(patrol(crowd, who, a, b, { off, rest: 6 }));
    }

    const flags = [
        createFlag(g, ship.staffTop.toArray(), { kind: 'japao', w: 2.7, h: 1.8, yaw: PORT }),
        createFlag(g, ship.foreTop.toArray(), { kind: 'brasil', w: 1.9, h: 1.3, yaw: PORT })
    ];

    // ---------- fumaça de carvão, vapor do apito e da válvula ----------
    const track = {};
    const vel = new THREE.Vector3();
    const from = (top) => (tb, t, out) => {
        shipTrack(tb, t, track);
        const c = Math.cos(track.heading);
        const s = Math.sin(track.heading);
        out.set(track.x + top.x * c + top.z * s, top.y, track.z - top.x * s + top.z * c);
        return vel.set(s * track.speed, 0, c * track.speed);
    };
    const drive = {};
    smoke.add({
        n: quality.smoke, life: 26, at: from(ship.funnelTop), rise: 1.9, jet: [0, 3, 0], r0: 0.95, grow: 0.95, alpha: 0.5,
        tone: [0.105, 0.095, 0.083], thin: 0.4, wander: 1.6, seed: 3,
        gate: (tb, t) => { shipTrack(tb, t, drive); return 0.28 + 0.62 * clamp(drive.speed / SHIP_DYN.vmax, 0, 1) * (0.75 + 0.25 * Math.sin(tb * 0.9) * Math.sin(tb * 0.37)); }
    });
    smoke.add({
        n: low ? 12 : 30, life: 4.5, at: from(ship.steamTop), rise: 1.6, jet: [0, 6, 0.6], r0: 0.4, grow: 1.5, alpha: 0.75,
        tone: [0.8, 0.8, 0.8], thin: 0.9, seed: 9,
        // apitos do som (audio.js) e, atracado, a válvula de segurança soprando
        gate: (tb) => ((tb > 96 && tb < 99.2) || (tb > 101.5 && tb < 102.9) ? 1 : tb > 113 && tb < 160 ? 0.3 : 0)
    });

    const pose = {};
    const float = {};
    const bow = new THREE.Vector3();
    return {
        ship,
        group: g,
        update(t) {
            kasatoPose(t, pose);
            const moving = clamp(pose.speed / SHIP_DYN.vmax, 0, 1);
            // O vapor responde menos à ondulação no canal abrigado e junto ao cais.
            const swell = (1 - 0.6 * smoothstep(-780, -430, pose.z)) * (0.11 + moving * 0.36);
            world.ocean.floatAt(pose.x, pose.z, t, pose.heading, LAYOUT.kasatoLength * 0.36, LAYOUT.kasatoBeam * 0.47, float, swell);
            g.position.set(pose.x, float.y, pose.z);
            g.rotation.set(float.pitch, pose.heading, float.roll * 0.55, 'YXZ');
            g.updateMatrixWorld();
            bow.set(0, 0, LAYOUT.kasatoLength / 2).applyMatrix4(deckFrame);
            world.ocean.setWake(0, bow.x, bow.z, pose.heading, moving * 0.51, LAYOUT.kasatoBeam / 2, LAYOUT.kasatoLength);

            // vento aparente: navegando, o pano corre para a popa; atracado, segue a brisa
            for (const f of flags) f(t, 0.94 + (PORT - 0.94) * moving);

            const hail = smoothstep(96.5, 99, t) * (1 - smoothstep(158, 162, t));
            const heave = smoothstep(103, 104.5, t) * (1 - smoothstep(126, 128, t));
            const blend = (q, clip, k) => {
                if (k >= 1) { q.who.clip = clip; q.who.time = t + q.ph; } else if (k > 0) { q.who.clipB = clip; q.who.timeB = t + q.ph; q.who.mix = k; }
            };
            for (const q of people) {
                q.who.clip = q.clip;
                q.who.time = t * q.rate + q.ph;
                q.who.clipB = null;
                q.who.mix = 0;
                if (q.wave !== null) blend(q, 'wave', hail * smoothstep(-0.05, 0.25, Math.sin(t * 0.42 + q.wave)));
            }
            for (const q of hands) blend(q, 'haul', heave);
            for (const r of rounds) r(t);
        }
    };
}
