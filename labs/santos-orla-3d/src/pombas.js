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
import { liteShadow, split } from './lod.js';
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
/** Corpo por seções ao longo do dorso: [z, y do centro, meia largura, meia altura, papel da cabeça]. */
const SPINE = [
    [0.131, 0.2165, 0.0008, 0.0008, 1], [0.124, 0.2185, 0.0036, 0.0034, 1], [0.112, 0.2225, 0.0052, 0.0058, 1], [0.106, 0.2255, 0.0095, 0.0125, 1],
    [0.095, 0.2285, 0.0172, 0.0195, 1], [0.081, 0.2275, 0.0202, 0.0225, 1], [0.068, 0.2215, 0.0196, 0.0232, 0.95], [0.06, 0.2065, 0.021, 0.026, 0.8],
    [0.058, 0.188, 0.0262, 0.0315, 0.6], [0.054, 0.167, 0.0345, 0.0405, 0.38], [0.043, 0.147, 0.0435, 0.0495, 0.18], [0.022, 0.1295, 0.0515, 0.0555, 0.05],
    [-0.008, 0.1185, 0.054, 0.0555, 0], [-0.04, 0.114, 0.0505, 0.0495, 0], [-0.07, 0.1125, 0.0415, 0.0385, 0], [-0.095, 0.1125, 0.0305, 0.026, 0], [-0.115, 0.112, 0.021, 0.0135, 0], [-0.128, 0.111, 0.014, 0.006, 0]
];
function loft(seg = 16) {
    const pos = [], idx = [], head = [], color = [];
    const c = new THREE.Color(), d = new THREE.Color();
    SPINE.forEach(([z, y, w, h, role], i) => {
        const p = SPINE[Math.max(0, i - 1)], n = SPINE[Math.min(SPINE.length - 1, i + 1)];
        const tz = n[0] - p[0], ty = n[1] - p[1], len = Math.hypot(tz, ty) || 1;
        for (let k = 0; k <= seg; k++) {
            const a = (k / seg) * Math.PI * 2, up = Math.cos(a), side = Math.sin(a);
            // a seção fica perpendicular ao dorso: no pescoço ela deita, no corpo fica em pé
            const px = side * w, py = y + up * h * (-tz / len), pz = z + up * h * (ty / len);
            pos.push(px, py, pz);
            head.push(role);
            const barb = 0.93 + 0.07 * Math.sin(k * 5.3 + i * 4.1) * Math.sin(i * 7.7);
            if (i < 3) c.set(0x2e2d2f);
            else if (i < 7) c.set(0x4d5a69).lerp(d.set(0x6d7987), Math.max(0, -up) * 0.4);
            else if (i < 9) c.set(0x2f6a55).lerp(d.set(0x3d5870), 0.5 + 0.5 * side * side);
            else if (i < 11) c.set(0x5d4470).lerp(d.set(0x37705c), up > 0.2 ? 0.45 : 0.1);
            else c.set(up > 0.55 && i > 14 ? 0xc9ced2 : 0x79858f).lerp(d.set(0x8f9aa3), Math.max(0, -up) * 0.7);
            color.push(c.r * barb, c.g * barb, c.b * barb);
            if (i < SPINE.length - 1 && k < seg) { const o = i * (seg + 1) + k; idx.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); }
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(head.flatMap((v) => [0, v]), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}
/** Pena chata e pontuda, da raiz (0, 0, 0) para −z; `bend` curva a ponta para baixo. */
function feather(len, wid, color, tip = color, bend = 0) {
    const pos = [], idx = [], col = [], c = new THREE.Color(), d = new THREE.Color(tip), N = 6;
    for (let i = 0; i <= N; i++) {
        const u = i / N, w = wid * Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.72)) ** 0.7 * (u > 0.97 ? 0.35 : 1);
        for (const s of [-1, 0, 1]) {
            pos.push(s * w, (s ? 0 : wid * 0.16) - bend * u * u, -u * len);
            c.set(color).lerp(d, Math.max(0, (u - 0.62) / 0.38)).multiplyScalar(s ? 1 : 0.84);
            col.push(c.r, c.g, c.b);
        }
        if (i < N) for (const o of [i * 3, i * 3 + 1]) idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}
/** Um pombo-doméstico de 33 cm e 65 cm de asa aberta, bico em +z, pés em y = 0. */
function pigeon(open) {
    const PALE = 0xa6b0b8, MID = 0x8a959f, DARK = 0x2b3037, BAR = 0x24282e, LEG = 0xb2483f;
    const ell = (r, sx, sy, sz, x, y, z, c, h = 1, w = 10) => flag(paint(new THREE.SphereGeometry(r, w, 8).scale(sx, sy, sz).translate(x, y, z), c), null, h);
    const list = [loft()];
    // cauda em leque com a faixa escura na ponta
    for (let k = 0; k < 9; k++) {
        const a = (k - 4) * (open ? 0.13 : 0.035);
        list.push(feather(0.098, 0.0125, 0x86929c, DARK).rotateX(-0.05).rotateY(a).translate((k - 4) * 0.0032, 0.1165 - Math.abs(k - 4) * 0.0009, -0.1));
    }
    for (const s of [-1, 1]) {
        // olho laranja, pupila, pálpebra e a cera branca do bico
        list.push(ell(0.0044, 0.55, 1, 1, s * 0.0186, 0.2315, 0.0935, 0xe8e2d8), ell(0.0038, 0.6, 1, 1, s * 0.0192, 0.2315, 0.0938, 0xe2621c), ell(0.002, 0.7, 1, 1, s * 0.021, 0.2315, 0.094, 0x0c0a0a, 1, 7),
            ell(0.0042, 0.7, 0.62, 1.15, s * 0.0032, 0.2275, 0.1115, 0xe4e1da));
        // asa: ombro, coberteiras, duas faixas pretas e as remiges
        const wing = [];
        if (!open) {
            for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) {
                const u = k / 5;
                wing.push(feather(0.036 + r * 0.004, 0.0098, PALE, MID, 0.002).rotateZ(-0.95 + u * 0.75 + r * 0.05).translate(0.047 - u * 0.024 + r * 0.001 - r * r * 0.0012, 0.099 + u * 0.053 - r * 0.0015, 0.034 - r * 0.0185 - u * 0.006));
            }
            for (const [z0, y0] of [[-0.047, 0.0], [-0.072, -0.004]]) for (let k = 0; k < 6; k++) { const u = k / 5; wing.push(feather(0.032, 0.0098, BAR, k % 2 ? BAR : 0x343a42, 0.001).rotateZ(-0.95 + u * 0.78).translate(0.0465 - u * 0.027 - (z0 < -0.06 ? 0.006 : 0), 0.1 + u * 0.05 + y0, z0 + 0.012 - u * 0.004)); }
            for (let k = 0; k < 6; k++) wing.push(feather(0.05, 0.0105, MID, 0x9aa5ae).rotateZ(-0.85 + k * 0.13).rotateX(-0.03).translate(0.038 - k * 0.0045, 0.101 + k * 0.0075, -0.078));
            for (let k = 0; k < 7; k++) wing.push(feather(0.095 + k * 0.006, 0.0085, DARK, 0x16181c).rotateZ(-0.75).rotateY(-0.12 - k * 0.012).rotateX(0.02).translate(0.037 - k * 0.003, 0.108 + k * 0.0022, -0.07));
        } else {
            const put = (x, z, len, wid, turn, c, t) => wing.push(feather(len, wid, c, t, 0.002).rotateY(-turn).translate(x, 0.152 - x * 0.02, z));
            for (let k = 0; k < 11; k++) put(0.035 + k * 0.012, 0.012, 0.094, 0.013, 0.04 + k * 0.012, k > 1 ? 0x9da8b1 : MID, 0x4a525b);
            for (let k = 0; k < 10; k++) put(0.166 + k * 0.0068, 0.02 + k * 0.001, 0.105 + 0.016 * Math.sin(k * 0.34), 0.0118, 0.22 + k * 0.122, 0x6f7a84, DARK);
            for (const [z, c] of [[0.034, BAR], [0.05, PALE], [0.066, PALE]]) for (let k = 0; k < 13; k++) put(0.032 + k * 0.0125, z - (k > 9 ? (k - 9) * 0.004 : 0), 0.05, 0.0118, 0.05 + k * 0.02, c, c === BAR ? BAR : MID);
            wing.push(paint(new THREE.CapsuleGeometry(0.0095, 0.13, 4, 8).rotateZ(Math.PI / 2 - 0.06).translate(0.1, 0.152, 0.061), PALE), paint(new THREE.CapsuleGeometry(0.0065, 0.07, 4, 8).rotateZ(Math.PI / 2).rotateY(0.3).translate(0.205, 0.148, 0.05), MID));
        }
        for (const g of wing) {
            if (s < 0) {
                g.scale(-1, 1, 1);
                const { array } = g.index;
                for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
                g.computeVertexNormals();
            }
            list.push(flag(g, open ? (x) => Math.max(0, (Math.abs(x) - 0.03) / 0.29) : null, 0));
        }
        // coxa emplumada, canela e quatro dedos com unha; no voo as pernas recolhem
        const bone = (x0, y0, z0, x1, y1, z1, r, c = LEG) => {
            const p = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), g = new THREE.CylinderGeometry(r * 0.8, r, p.length(), 7);
            g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.normalize())).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
            list.push(flag(paint(g, c), null, 0));
        };
        const X = s * 0.0215;
        if (open) { bone(X, 0.075, -0.01, X, 0.082, -0.075, 0.0035); continue; }
        list.push(ell(0.0165, 0.8, 1.35, 1, X, 0.063, -0.002, 0x7a858f, 0));
        bone(X, 0.052, -0.006, X, 0.007, 0.002, 0.0036);
        for (const [a, l] of [[-0.5, 0.024], [0, 0.029], [0.5, 0.024], [Math.PI, 0.015]]) {
            const dx = Math.sin(a), dz = Math.cos(a);
            bone(X, 0.006, 0.002, X + dx * l, 0.003, 0.002 + dz * l, 0.0027);
            bone(X + dx * l, 0.0035, 0.002 + dz * l, X + dx * (l + 0.005), 0.001, 0.002 + dz * (l + 0.005), 0.0014, 0x1d1a19);
        }
    }
    return mergeGeometries(list.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
}
function material(fly) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
        // pescoço furta-cor: do verde ao roxo conforme o ângulo de quem olha
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vNeck;')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                float sheen = dot(normalize(vNormal), normalize(vViewPosition));
                diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.2, 0.05, 0.22), vec3(0.03, 0.24, 0.14), smoothstep(0.35, 0.85, sheen)), vNeck * 0.72);
                roughnessFactor = mix(roughnessFactor, 0.32, vNeck);`);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aPart;\nattribute vec2 aMove;\nvarying float vNeck;')
            // no chão, x = bicada (0–1) e y = avanço da cabeça; no voo, x = fase da batida e y = planeio
            .replace('#include <begin_vertex>', fly
                ? `#include <begin_vertex>
                vNeck = smoothstep(0.12, 0.38, aPart.y) * (1.0 - smoothstep(0.72, 0.94, aPart.y));
                float beat = sin(aMove.x) * (1.0 - aMove.y);
                transformed.y += aPart.x * (beat * 0.17 + 0.03 + aMove.y * 0.07) + aPart.x * aPart.x * beat * 0.08;
                transformed.x *= 1.0 - aPart.x * abs(beat) * 0.28;`
                : `#include <begin_vertex>
                vNeck = smoothstep(0.12, 0.38, aPart.y) * (1.0 - smoothstep(0.72, 0.94, aPart.y));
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
    const max = low ? 40 : 110;
    const flocks = new Map();
    const lite = [];
    const mesh = [false, true].map((fly) => {
        const g = pigeon(fly);
        lite.push(split(g, 0.021));
        g.setAttribute('aMove', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage));
        const it = new THREE.InstancedMesh(g, material(fly), max);
        it.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
        it.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        it.frustumCulled = false;
        it.castShadow = !low;
        it.count = 0;
        root.add(it);
        return liteShadow(it);
    });
    // a partir de 13 m a ave tem poucos pixels de altura: malha simplificada, sem sombra
    const far = mesh.map((it, i) => {
        const o = new THREE.InstancedMesh(lite[i], it.material, max);
        o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
        o.geometry.setAttribute('aMove', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage));
        o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        o.frustumCulled = false;
        o.count = 0;
        root.add(o);
        return o;
    });
    const all = [...mesh, ...far];
    const bounds = new THREE.Sphere(new THREE.Vector3(), 0.65);
    const count = [0, 0, 0, 0];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const HUES = [[1.55, 0xffffff], [1.9, 0xe4e6e6], [1.35, 0xd3b7a2], [3.4, 0xffffff], [0.8, 0xc9ced4]].map(([k, c]) => new THREE.Color(c).multiplyScalar(k));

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
    function update(dt, x, z, { threats, noise, kiosks, space, night, rain, frustum }) {
        const show = night < 0.7 && rain < 0.5;
        root.visible = show;
        let sound = null;
        if (!show) return sound;
        const lo = Math.ceil((x - REACH) / CELL), hi = Math.floor((x + REACH) / CELL);
        for (const k of flocks.keys()) if (k < lo - 2 || k > hi + 2) flocks.delete(k);
        for (let k = lo; k <= hi; k++) if (!flocks.has(k)) flocks.set(k, hatch(k, kiosks, space));
        count.fill(0);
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
                const d2 = (b.x - x) ** 2 + (b.z - z) ** 2;
                if (d2 > REACH ** 2) continue;
                // O bando continua a reagir fora da tela, mas só envia matrizes de
                // aves visíveis ou que projetam sombra. A esfera inclui as asas abertas.
                const slot = +fly + (d2 > 13 ** 2 ? 2 : 0), it = all[slot], n = count[slot];
                if (!it.castShadow && frustum) {
                    bounds.center.set(b.x, b.y + 0.2, b.z);
                    if (!frustum.intersectsSphere(bounds)) continue;
                }
                if (n >= max) continue;
                const { aMove } = it.geometry.attributes;
                if (fly) aMove.setXY(n, b.step, b.fly > 0.82 ? (b.fly - 0.82) / 0.18 : 0);
                // a cabeça avança num estalo e fica parada enquanto o corpo a alcança
                else aMove.setXY(n, b.peck, b.walk ? 1 - (b.step / 6.283 % 1) * 2 : 0);
                m.compose(v.set(b.x, b.y, b.z), q.setFromEuler(e.set(fly ? -0.25 * Math.cos(b.fly * Math.PI) : b.peck * 0.42, b.yaw, 0, 'YXZ')), s.setScalar(1.06));
                it.setMatrixAt(n, m);
                it.setColorAt(n, b.hue);
                count[slot]++;
            }
        }
        all.forEach((it, i) => {
            it.count = count[i];
            it.visible = count[i] > 0;
            if (it.visible) it.instanceMatrix.needsUpdate = it.instanceColor.needsUpdate = it.geometry.attributes.aMove.needsUpdate = true;
        });
        return sound;
    }
    return { root, update, flocks, materials: mesh.map((it) => it.material) };
}
