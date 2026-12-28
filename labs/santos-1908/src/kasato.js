/**
 * kasato — o Kasato Maru (K01–K06): navio, emigrantes na amurada, tripulação, fumaça e esteira.
 *
 * Passageiros em passengers.js.
 * Bandeiras: a do Japão na popa e a brasileira no mastro de vante, cortesia usual em porto
 * estrangeiro (K08); não há registro fotográfico delas naquele dia.
 */
import * as THREE from 'three';
import { installLifebuoys } from '../../shared/gfx/lifebuoy.js';
import { seeded, clamp, smoothstep } from '../../shared/gfx/core.js';
import { buildSteamer, shipMats } from './ships.js';
import { createFlag } from './flag.js';
import { patrol } from './walk.js';
import { RAIL } from './crowd.js';
import { createPassengers } from './passengers.js';
import { glance } from './gaze.js';
import { shipTrack } from './smoke.js';
import { kasatoPose, LAYOUT, SHIP_DYN } from './config.js';

const PORT = Math.PI / 2;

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
    const deckFrame = g.matrixWorld;
    const passengers = createPassengers(ctx, ship);
    const rnd = seeded(1908);
    const sailors = [];
    // tripulação: tijupá, asas, castelo e tombadilho
    const dk = ship.hull.deckYAt;
    const crew = (type, clips, [x, y, z, yaw]) => {
        const who = crowd.add(type, clips, { scale: 0.97 + rnd() * 0.05 });
        Object.assign(who, { x, y, z, yaw, parent: deckFrame });
        const q = { who, clip: clips[0], ph: rnd() * 40, rate: 0.9 + rnd() * 0.2 };
        sailors.push(q);
        return q;
    };
    crew('cr2', ['wait3'], [0, ship.flyY, 14.75, 0]);
    crew('cr1', ['behind'], [1.7, ship.flyY, 15.4, 0.5]);
    crew('ge1', ['point'], [-1.5, ship.flyY, 15.7, 0.35]);
    crew('cr1', ['amurada'], [ship.sideX - 0.06 - RAIL.D, ship.flyY, 15.1, PORT]);
    crew('cr2', ['sombra'], [ship.watch.x, ship.watch.y, ship.watch.z, 0]);
    crew('cr1', ['wait1'], [2.4, dk(54.2), 54.2, 0.9]);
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

            const heave = smoothstep(103, 104.5, t) * (1 - smoothstep(126, 128, t));
            for (const q of sailors) {
                q.who.clip = q.clip;
                q.who.time = t * q.rate + q.ph;
                q.who.mix = 0;
                q.who.clipB = null;
                glance(q.who, t, q.ph);
            }
            for (const { who, ph } of hands) {
                if (heave > 0) { who.clipB = 'haul'; who.timeB = t + ph; who.mix = heave; who.look = who.nod = 0; }
            }
            passengers.update(t);
            for (const r of rounds) r(t);
        }
    };
}
