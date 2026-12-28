/**
 * vessels — as outras embarcações do porto do café: vapores atracados e fundeados, veleiros de
 * carga com velas ferradas, o rebocador que acompanha o Kasato Maru e catraias a remo cruzando
 * o estuário (contagem inventada com plausibilidade, §6).
 *
 * Remo: o punho segue as mãos do remador e a chumaceira é o apoio, então a pá descreve o arco
 * oposto. Uma remada dura 2,6 s (ciclo do clipe `row`) e empurra o bote a ~1,3 m/s.
 */
import * as THREE from 'three';
import { clamp, lerp, seeded, smoothstep } from '../../shared/gfx/core.js';
import { BONE, GESTURES, RAIL } from './crowd.js';
import { glance } from './gaze.js';
import { createFlag } from './flag.js';
import { shipTrack } from './smoke.js';
import { shipMats, buildSteamer, buildSailer, buildTug, buildCanoe, oarGeometry } from './ships.js';
import { kasatoPose, SHIP_DYN } from './config.js';

const ROW = 1.3;

/** Rebocador: na amura de boreste do Kasato até a manobra; depois se afasta. */
function tugPose(pose, t, out) {
    const away = smoothstep(96, 118, t);
    const lx = lerp(-16, -80, away);
    const lz = lerp(104, 150, away);
    const c = Math.cos(pose.heading);
    const s = Math.sin(pose.heading);
    out.x = pose.x + lx * c + lz * s;
    out.z = pose.z - lx * s + lz * c;
    out.yaw = pose.heading - away * 0.9;
    out.away = away;
    return out;
}

export function createVessels(ctx, world) {
    const { scene, quality, crowd, smoke, tier } = ctx;
    const low = tier === 'low';
    const detail = low ? 0 : 1;
    const mats = shipMats(ctx.mats, tier);
    const rnd = seeded(77);
    const floats = [];
    const flags = [];
    const add = (group, x, z, heading, bob = 1) => {
        group.position.set(x, 0, z);
        group.rotation.y = heading;
        group.updateMatrixWorld();
        scene.add(group);
        floats.push({ group, x, z, bob, ph: x * 0.13 + z * 0.07 });
        return group;
    };
    const hands = [];
    const man = (group, type, clip, x, y, z, yaw) => {
        const who = crowd.add(type, [clip]);
        Object.assign(who, { x, y, z, yaw, parent: group.matrixWorld, clip });
        hands.push({ who, ph: rnd() * 30 });
    };

    // vapores: dois atracados (um a NW carregando café, um a SE) e um fundeado ao largo
    const specs = [
        { L: 98, B: 12.8, seed: 11, hullSide: 0x18181b, base: 0x9a2a22, band: 0x1c1c1e, x: -7.4, z: 152, h: 0, flag: 'inglesa', cargo: true },
        { L: 88, B: 12, seed: 23, hullSide: 0x3a3f44, hullBottom: 0x4a2a22, base: 0xd8c27a, band: 0x1c1c1e, x: -7.0, z: -292, h: Math.PI, flag: 'inglesa', cargo: true },
        { L: 104, B: 13.4, seed: 37, hullSide: 0x1a1c20, base: 0x1c1c1e, band: 0xe6e0d0, line: 0xd8cfb8, x: -262, z: 236, h: 0.55, flag: 'inglesa', far: true }
    ];
    for (const { x, z, h, flag, ...sp } of low ? specs.slice(0, 2) : specs) {
        const st = buildSteamer(mats, { ...sp, draft: 6, freeboard: 3.9, detail: sp.far ? 0 : detail });
        const g = add(st.group, x, z, h, 0.4);
        flags.push(createFlag(g, st.staffTop.toArray(), { kind: flag, w: 2.4, h: 1.5, yaw: 0.9 - h }));
        const top = st.funnelTop.clone().applyMatrix4(g.matrixWorld);
        smoke.add({
            n: Math.round(quality.smoke * 0.32), life: 20, at: (tb, t, out) => { out.copy(top); }, rise: 1.7, jet: [0, 1.4, 0],
            r0: 0.7, grow: 0.95, alpha: 0.24, tone: [0.11, 0.1, 0.09], wander: 1.5, seed: sp.seed
        });
        if (sp.far) continue;
        const { deckYAt, halfBAt } = st.hull;
        for (const [zz, type, clip] of [[-30, 'cr2', 'debruca'], [-27.5, 'cr1', 'amurada'], [23, 'cr2', 'lift'], [30, 'ba2', 'point'], [20, 'ba4', 'wait3'], [43, 'cr2', 'coil']]) {
            const side = h ? -1 : 1;
            const y = deckYAt(zz);
            man(g, type, clip, side * (halfBAt(zz, st.hull.topYAt(zz)) - (GESTURES[clip] ? 0.09 + RAIL.D : 1.7)), y, zz, side * Math.PI / 2 + (rnd() - 0.5) * (GESTURES[clip] ? 0.05 : 0.6));
        }
    }

    // veleiros
    for (const { x, z, h, bob, ...sp } of [
        { L: 46, B: 8.6, side: 0x1e2a24, masts: 3, seed: 1, x: -5.4, z: 292, h: 0, bob: 0.5 },
        { L: 38, B: 7.6, side: 0x2a2420, masts: 2, seed: 2, x: -5.0, z: 356, h: Math.PI, bob: 0.5 },
        { L: 50, B: 9, side: 0xd8d2c2, masts: 3, seed: 3, x: -305, z: -150, h: 2.6, bob: 1 }
    ].slice(0, low ? 1 : 3)) add(buildSailer(mats, { ...sp, detail }).group, x, z, h, bob);

    // rebocador de escolta
    const tug = buildTug(mats, { detail: low ? 0 : tier === 'high' ? 2 : 1 });
    scene.add(tug.group);
    const dk = tug.hull.deckYAt;
    man(tug.group, 'cr1', 'behind', 0.2, tug.wheelY + 0.02, 2.95, 0);
    man(tug.group, 'cr2', 'sombra', 1.0, dk(8.9), 8.6, 0.4);
    man(tug.group, 'cr2', 'coil', -1.1, dk(-8.8), -8.9, 2.4);
    if (!low) man(tug.group, 'ba5', 'wait2', 1.75, dk(-2), -2, 1.3);
    flags.push(createFlag(tug.group, tug.staffTop.toArray(), { kind: 'brasil', w: 1.3, h: 0.9 }));
    const track = {};
    const tb0 = {};
    const vel = new THREE.Vector3();
    smoke.add({
        n: Math.round(quality.smoke * 0.55), life: 14, rise: 1.8, jet: [0, 2.2, 0], r0: 0.5, grow: 0.75, alpha: 0.42, tone: [0.1, 0.09, 0.08], thin: 0.3, seed: 5,
        at(tb, t, out) {
            tugPose(shipTrack(tb, t, track), tb, tb0);
            const c = Math.cos(tb0.yaw);
            const s = Math.sin(tb0.yaw);
            const f = tug.funnelTop;
            out.set(tb0.x + f.x * c + f.z * s, f.y, tb0.z - f.x * s + f.z * c);
            return vel.set(s * track.speed, 0, c * track.speed);
        },
        gate: (tb) => 0.6 + 0.4 * Math.sin(tb * 1.7) * Math.sin(tb * 0.6)
    });

    // catraias a remo: travessias retas, sem cruzar a rota do vapor no mesmo instante
    const lines = [
        { a: [-196, 26], b: [-60, 250], rowers: 2, tone: 0xb9cbbb },
        { a: [-58, -236], b: [-232, -92], rowers: 1, tone: 0xe0c89c },
        { a: [-34, 262], b: [-240, 168], rowers: 2, tone: 0x9db4c0 }
    ].slice(0, low ? 1 : 3);
    const oars = new THREE.InstancedMesh(oarGeometry(), ctx.mats.wood, lines.reduce((n, l) => n + l.rowers * 2, 0));
    oars.frustumCulled = false;
    oars.castShadow = true;
    oars.name = 'remos';
    scene.add(oars);
    const boats = lines.map((l, i) => {
        const { group } = buildCanoe({ ...mats, planks: mats.wood }, { tone: l.tone, detail });
        scene.add(group);
        const rowers = [];
        for (let k = 0; k < l.rowers; k++) {
            const seat = k ? 1.45 : -0.35;
            const who = crowd.add(rnd.pick(['ba1', 'ba3', 'ba4', 'ba2']), ['row']);
            Object.assign(who, { x: 0, y: 0.2, z: seat, yaw: Math.PI, parent: group.matrixWorld });
            rowers.push({ who, lock: seat - 0.5 });
        }
        return { group, rowers, a: l.a, yaw: Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]), off: i * 0.9 };
    });

    const pose = {};
    const tp = {};
    const float = {};
    const tmp = new THREE.Vector3();
    const hand = new THREE.Vector3();
    const lock = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const m = new THREE.Matrix4();
    const inv = new THREE.Matrix4();
    return {
        update(t) {
            const oc = world.ocean;
            for (const f of floats) {
                f.group.position.y = oc.heightAt(f.x, f.z, t, 0.25) * f.bob;
                f.group.rotation.z = Math.sin(t * 0.4 + f.ph) * 0.008 * f.bob;
                f.group.rotation.x = Math.sin(t * 0.33 + f.ph * 1.7) * 0.004 * f.bob;
                f.group.updateMatrixWorld();
            }
            for (const f of flags) f(t);

            kasatoPose(t, pose);
            tugPose(pose, t, tp);
            const g = tug.group;
            oc.floatAt(tp.x, tp.z, t, tp.yaw, 9.2, 2.6, float, 0.86 - 0.5 * smoothstep(-780, -430, tp.z));
            g.position.set(tp.x, float.y, tp.z);
            g.rotation.set(float.pitch, tp.yaw, float.roll * 0.7, 'YXZ');
            g.updateMatrixWorld();
            const sp = clamp(pose.speed / SHIP_DYN.vmax + tp.away * (1 - smoothstep(116, 124, t)) * 0.6, 0, 1);
            tmp.set(0, 0, 12).applyMatrix4(g.matrixWorld);
            oc.setWake(1, tmp.x, tmp.z, tp.yaw, sp * 0.3, 2.9, 24);
            for (const h of hands) {
                h.who.time = t + h.ph;
                if (h.who.clip !== 'coil' && h.who.clip !== 'lift') glance(h.who, t, h.ph);
            }

            let n = 0;
            for (const b of boats) {
                const phase = ((t + b.off) * Math.PI * 2) / 2.6;
                // o bote ganha velocidade na puxada e perde na volta
                const d = ROW * t - Math.cos(phase) * 0.16;
                const x = b.a[0] + Math.sin(b.yaw) * d;
                const z = b.a[1] + Math.cos(b.yaw) * d;
                oc.floatAt(x, z, t, b.yaw, 2.5, 0.7, float, 0.4);
                b.group.position.set(x, float.y + 0.02, z);
                b.group.rotation.set(float.pitch + Math.sin(phase) * 0.012, b.yaw, float.roll, 'YXZ');
                b.group.updateMatrixWorld();
                for (const r of b.rowers) {
                    r.who.time = t + b.off;
                    crowd.pose(r.who);
                    inv.copy(b.group.matrixWorld).invert();
                    for (const [bone, side] of [[BONE.LeftHand, -1], [BONE.RightHand, 1]]) {
                        crowd.bone(r.who, bone, m);
                        hand.fromArray(r.who.type.joints[bone]).applyMatrix4(m).applyMatrix4(inv);
                        // punho alto = pá na água; a faixa é a que deixa a pá entre −0,2 e +0,4 m
                        hand.y = 0.64 + (hand.y - 0.38) * 0.42;
                        hand.z = r.lock + (hand.z - r.lock) * 1.9 - 0.12;
                        hand.applyMatrix4(b.group.matrixWorld);
                        lock.set(side * 0.84, 0.6, r.lock).applyMatrix4(b.group.matrixWorld);
                        q.setFromUnitVectors(up, tmp.subVectors(hand, lock).normalize());
                        oars.setMatrixAt(n++, m.compose(lock, q, one));
                    }
                }
            }
            oars.instanceMatrix.needsUpdate = true;
        }
    };
}
