/**
 * Pombos da cidade: bandos no calçadão, nas praças e em volta dos quiosques.
 *
 * Cada bando tem endereço fixo (um sorteio por trecho de `CELL` m) e vive em três estados:
 *   chão    anda em passos curtos, com a cabeça que trava e avança a cada passo, e bica o piso
 *   susto   alguém a menos de 1,9 m, veículo a menos de 6 m, tiro ou buzina: o bando levanta,
 *           cada um com até 0,35 s de atraso, na direção oposta ao perigo
 *   voo     arco de 2,6 a 4 s até um piso livre a 12–26 m; bate as asas a 9 Hz e plana ao pousar
 * Desenho em duas malhas instanciadas: asa fechada no chão e asa aberta, que o shader bate.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES, gardenKind, worldGroundY, warpZ } from './config.js';

const CELL = 21, FLOCK = 11, REACH = 75;
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

function paint(g, fn) {
    g.deleteAttribute('uv');
    const { position } = g.attributes, c = new THREE.Color(), out = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) c.set(typeof fn === 'function' ? fn(position.getX(i), position.getY(i), position.getZ(i)) : fn).toArray(out, i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(out, 3));
}
const flag = (g, wing, head) => {
    const n = g.attributes.position.count, a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { a[i * 2] = wing ? wing(g.attributes.position.getX(i)) : 0; a[i * 2 + 1] = head; }
    return g.setAttribute('aPart', new THREE.BufferAttribute(a, 2));
};
/** Um pombo de 32 cm, bico em +z, pés em y = 0. */
function pigeon(open) {
    const SLATE = 0x7f8b98, PALE = 0xa9b3bb, DARK = 0x2c3138, LEG = 0xb4524a;
    const ell = (rx, ry, rz, x, y, z, w = 14, h = 10) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz).translate(x, y, z);
    const list = [
        flag(paint(ell(0.052, 0.056, 0.105, 0, 0.115, -0.01).rotateX(-0.12), (x, y) => (y < 0.09 ? PALE : SLATE)), null, 0),
        flag(paint(ell(0.034, 0.052, 0.04, 0, 0.175, 0.075), (x, y) => (y > 0.18 ? 0x3f7a5e : 0x6b4a78)), null, 0.6),
        flag(paint(ell(0.0235, 0.024, 0.028, 0, 0.226, 0.094, 12, 9), 0x5b6875), null, 1),
        flag(paint(new THREE.ConeGeometry(0.0055, 0.026, 6).rotateX(Math.PI / 2 + 0.2).translate(0, 0.219, 0.131), 0x2b2a2a), null, 1),
        flag(paint(ell(0.0075, 0.0045, 0.007, 0, 0.226, 0.121, 6, 5), 0xe9e6df), null, 1),
        flag(paint(new THREE.BoxGeometry(0.052, 0.008, 0.1).rotateX(0.16).translate(0, 0.115, -0.145), (x, y, z) => (z < -0.165 ? DARK : SLATE)), null, 0)
    ];
    for (const s of [-1, 1]) {
        list.push(flag(paint(ell(0.0045, 0.0045, 0.0045, s * 0.0205, 0.23, 0.101, 6, 5), 0xe0701f), null, 1));
        if (!open) {
            list.push(flag(paint(ell(0.013, 0.04, 0.105, s * 0.047, 0.126, -0.03, 10, 8).rotateX(-0.06), (x, y, z) => (z < -0.1 ? DARK : (z > -0.075 && z < -0.056) || (z > -0.045 && z < -0.03) ? 0x353b43 : PALE)), null, 0));
            for (const [w, h, d, y, z] of [[0.007, 0.06, 0.007, 0.034, 0.0], [0.007, 0.005, 0.045, 0.004, 0.014], [0.034, 0.005, 0.007, 0.004, 0.016]]) list.push(flag(paint(new THREE.BoxGeometry(w, h, d).translate(s * 0.02, y, z), LEG), null, 0));
        } else {
            const wing = new THREE.BufferGeometry();
            const at = [[0.03, 0.07], [0.03, -0.06], [0.13, 0.085], [0.13, -0.06], [0.22, 0.05], [0.22, -0.075], [0.315, -0.045]];
            wing.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, z]) => [s * x, 0.15, z]), 3));
            wing.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5]);
            wing.computeVertexNormals();
            list.push(flag(paint(wing, (x, y, z) => (Math.abs(x) > 0.2 || z < -0.055 ? DARK : PALE)), (x) => (Math.abs(x) - 0.03) / 0.285, 0));
        }
    }
    return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
}
function material(fly) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aPart;\nattribute vec2 aMove;')
            // no chão, x = bicada (0–1) e y = avanço da cabeça; no voo, x = fase da batida e y = planeio
            .replace('#include <begin_vertex>', fly
                ? `#include <begin_vertex>
                float beat = sin(aMove.x) * (1.0 - aMove.y);
                transformed.y += aPart.x * (beat * 0.2 + aMove.y * 0.09) + aPart.x * aPart.x * beat * 0.08;
                transformed.x *= 1.0 - aPart.x * abs(beat) * 0.28;`
                : `#include <begin_vertex>
                float dip = aMove.x * aPart.y;
                transformed.y -= dip * 0.165;
                transformed.z += dip * 0.05 + aMove.y * aPart.y * 0.022;`);
    };
    mat.customProgramCacheKey = () => 'pombo' + fly;
    return mat;
}

export function createPigeons(low) {
    const root = new THREE.Group();
    root.name = 'pombos';
    const max = low ? 40 : 120;
    const flocks = new Map();
    const mesh = [false, true].map((fly) => {
        const g = pigeon(fly);
        g.setAttribute('aMove', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage));
        const it = new THREE.InstancedMesh(g, material(fly), max);
        it.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
        it.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        it.frustumCulled = false;
        it.castShadow = !low;
        it.count = 0;
        root.add(it);
        return it;
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const HUES = [0xffffff, 0xd9dee2, 0xb9a79a, 0xf4f3ee, 0x8d949b].map((c) => new THREE.Color(c));

    function hatch(k, kiosks, space) {
        const r = hash(k, 1);
        if (r > 0.72) return null;
        let x = k * CELL + hash(k, 2) * 14;
        let z = r < 0.38 && gardenKind(x) === 0 ? warpZ(x, ZONES.garden[1] - 3.5 - hash(k, 3) * 3) : warpZ(x, ZONES.promenade[0] + 1 + hash(k, 3) * 3);
        const stand = kiosks.find((p) => Math.abs(p.x - x) < CELL / 2);
        if (stand) { x = stand.x + (hash(k, 4) - 0.5) * 9; z = stand.z + (hash(k, 5) < 0.5 ? -1 : 1) * 6.5; }
        const at = space.nearest(x, z, 1.1);
        if (!at) return null;
        const n = 5 + Math.floor(hash(k, 6) * (FLOCK - 4));
        return { x: at[0], z: at[1], wary: 0, birds: Array.from({ length: n }, (_, i) => {
            const a = hash(k, i + 10) * 6.28, d = Math.sqrt(hash(k, i + 40)) * 1.9;
            const bx = at[0] + Math.cos(a) * d, bz = at[1] + Math.sin(a) * d;
            return { x: bx, z: bz, y: worldGroundY(bx, bz), yaw: a * 3, goal: a, turn: hash(k, i + 70) * 2, walk: 0, step: i, peck: 0, fly: 0, hue: HUES[hash(k, i + 90) < 0.66 ? 0 : 1 + (i % 4)] };
        }) };
    }
    /** O bando levanta para longe de (x, z). */
    function lift(f, x, z, space) {
        const away = Math.atan2(f.x - x, f.z - z);
        for (let k = 0; k < 9; k++) {
            const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42, d = 13 + ((k * 7) % 13);
            const at = space.nearest(f.x + Math.sin(a) * d, f.z + Math.cos(a) * d, 1.2, 4);
            if (!at) continue;
            f.birds.forEach((b, i) => {
                const u = (i / f.birds.length) * 6.28 * 2.4, r = 0.4 + (i % 4) * 0.42;
                b.from = [b.x, b.y, b.z];
                const tx = at[0] + Math.cos(u) * r, tz = at[1] + Math.sin(u) * r;
                b.to = [tx, worldGroundY(tx, tz), tz];
                b.time = 2.6 + 1.4 * hash(i, tx);
                b.fly = -0.35 * hash(i, tz) - 0.001;
                b.high = 2.6 + 3 * hash(tz, i);
                b.side = (hash(tx, i) - 0.5) * 5;
                b.peck = 0;
            });
            f.x = at[0];
            f.z = at[1];
            f.wary = 5;
            return true;
        }
        return false;
    }

    /** `threats`: [{ x, z, r }] gente, carros e bikes perto; `noise(x, z)` 0–1 de tiro ou buzina. */
    function update(dt, x, z, { threats, noise, kiosks, space, night, rain }) {
        const show = night < 0.7 && rain < 0.5;
        root.visible = show;
        let sound = null;
        if (!show) return sound;
        const lo = Math.ceil((x - REACH) / CELL), hi = Math.floor((x + REACH) / CELL);
        for (const k of flocks.keys()) if (k < lo - 2 || k > hi + 2) flocks.delete(k);
        for (let k = lo; k <= hi; k++) if (!flocks.has(k)) flocks.set(k, hatch(k, kiosks, space));
        const count = [0, 0];
        for (const f of flocks.values()) {
            if (!f) continue;
            f.wary -= dt;
            if (!f.birds.some((b) => b.fly)) {
                let scare = noise(f.x, f.z) > 0.25 ? { x, z } : null;
                for (let i = 0; !scare && i < threats.length; i++) {
                    const p = threats[i];
                    if (Math.abs(p.x - f.x) > p.r + 2.4 || Math.abs(p.z - f.z) > p.r + 2.4) continue;
                    if (f.birds.some((b) => (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < p.r * p.r)) scare = p;
                }
                if (scare && lift(f, scare.x, scare.z, space) && Math.hypot(f.x - x, f.z - z) < 40) sound = { x: scare.x, z: scare.z };
            }
            for (const b of f.birds) {
                let fly = false;
                if (b.fly) {
                    const was = b.fly;
                    b.fly += was < 0 ? dt : dt / b.time;
                    if (was < 0 && b.fly >= 0) b.fly = 0.0001;
                    if (b.fly >= 1) { b.fly = 0; [b.x, b.y, b.z] = b.to; b.goal = b.yaw; }
                    else if (b.fly > 0) {
                        fly = true;
                        const u = b.fly, go = u * u * (3 - 2 * u), px = b.x, pz = b.z;
                        const dx = b.to[0] - b.from[0], dz = b.to[2] - b.from[2], len = Math.hypot(dx, dz) || 1, bow = Math.sin(u * Math.PI) * b.side;
                        b.x = b.from[0] + dx * go - dz / len * bow;
                        b.z = b.from[2] + dz * go + dx / len * bow;
                        b.y = b.from[1] + (b.to[1] - b.from[1]) * go + b.high * Math.sin(Math.PI * u ** 0.75);
                        if (Math.hypot(b.x - px, b.z - pz) > 1e-4) b.yaw = Math.atan2(b.x - px, b.z - pz);
                        b.step += dt * 57;
                    }
                }
                if (!fly) {
                    b.turn -= dt;
                    if (b.turn < 0) {
                        b.turn = 0.5 + Math.random() * 1.9;
                        b.walk = Math.random() < 0.6 ? 0.16 + Math.random() * 0.2 : 0;
                        b.pecks = !b.walk && Math.random() < 0.8;
                        const home = Math.atan2(f.x - b.x, f.z - b.z);
                        b.goal = Math.hypot(f.x - b.x, f.z - b.z) > 2.1 ? home : b.yaw + (Math.random() - 0.5) * 2.6;
                    }
                    const d = Math.atan2(Math.sin(b.goal - b.yaw), Math.cos(b.goal - b.yaw));
                    b.yaw += Math.max(-4 * dt, Math.min(4 * dt, d));
                    if (b.walk) {
                        const nx = b.x + Math.sin(b.yaw) * b.walk * dt, nz = b.z + Math.cos(b.yaw) * b.walk * dt;
                        if (space.solid(nx, nz, 0.12)) b.turn = 0;
                        else { b.x = nx; b.z = nz; b.y = worldGroundY(nx, nz); }
                        b.step += b.walk * dt * 34;
                    }
                    const dip = b.pecks ? Math.max(0, Math.sin(b.turn * 9)) ** 2 : 0;
                    b.peck += (dip - b.peck) * Math.min(1, dt * 22);
                }
                if (Math.hypot(b.x - x, b.z - z) > REACH) continue;
                const it = mesh[+fly], n = count[+fly];
                if (n >= max) continue;
                const { aMove } = it.geometry.attributes;
                if (fly) aMove.setXY(n, b.step, b.fly > 0.82 ? (b.fly - 0.82) / 0.18 : 0);
                // a cabeça avança num estalo e fica parada enquanto o corpo a alcança
                else aMove.setXY(n, b.peck, b.walk ? 1 - (b.step / 6.283 % 1) * 2 : 0);
                m.compose(v.set(b.x, b.y, b.z), q.setFromEuler(e.set(fly ? -0.25 * Math.cos(b.fly * Math.PI) : b.peck * 0.42, b.yaw, 0, 'YXZ')), s.setScalar(1.06));
                it.setMatrixAt(n, m);
                it.setColorAt(n, b.hue);
                count[+fly]++;
            }
        }
        mesh.forEach((it, i) => {
            it.count = count[i];
            it.visible = count[i] > 0;
            if (it.visible) it.instanceMatrix.needsUpdate = it.instanceColor.needsUpdate = it.geometry.attributes.aMove.needsUpdate = true;
        });
        return sound;
    }
    return { root, update, flocks, materials: mesh.map((it) => it.material) };
}
