/**
 * Objetos soltos da rua e da praia: cones, caixas, cadeiras de plástico, bolas e cocos. O visitante
 * empurra andando, chuta com a ação e derruba com o carro.
 *
 * Lugares: endereço fixo a cada CELL = 19 m de orla, sorteado pela célula (o mesmo objeto está sempre
 *   no mesmo lugar). Só os que estão a até R m do foco ocupam as MAX vagas.
 * Mobiliário (PIECES): fica preso no lote da orla até um carro rápido o bastante encostar. Aí sai do lote, inteiro
 *   ou em pedaços, conforme o material, e o carro perde m/(m + M) da velocidade.
 * Física (corpo rígido com uma esfera de contato de raio r):
 *   v' = −g − arrasto;  quique e = 0,15 a 0,72;  no chão, atrito μ·g e rolagem ω = v / r.
 *   Carro ou corpo encostando empurra para fora com 1,15× a velocidade da borda e um pouco para cima.
 *   Parado por 0,5 s, dorme; em pé ou deitado conforme o giro acumulado.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES, CANALS, LAND_Y, warpZ, unwarpZ, hasSand, shoreline } from './config.js';
import { uproot } from './batch.js';
import { barriers, driveY, offLimits } from './malha.js';

const CELL = 19;
const R = 120;
const G = 9.81;

function hash(k, salt) {
    let h = Math.imul(k | 0, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const tint = (geo, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
};
const box = (w, h, d, x, y, z, hex) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);

/** Origem no centro de massa; `h` = altura do centro em pé. */
const TYPES = {
    cone: {
        h: 0.35, r: 0.26, mass: 3, e: 0.25, mu: 0.6,
        geo: () => mergeGeometries([
            box(0.42, 0.04, 0.42, 0, -0.33, 0, 0x1c1c1e), tint(new THREE.CylinderGeometry(0.115, 0.16, 0.24, 14).translate(0, -0.19, 0), 0xf0500f),
            tint(new THREE.CylinderGeometry(0.08, 0.115, 0.16, 14).translate(0, 0.01, 0), 0xf3f3ee), tint(new THREE.CylinderGeometry(0.03, 0.08, 0.26, 14).translate(0, 0.22, 0), 0xf0500f)])
    },
    caixa: {
        h: 0.2, r: 0.25, mass: 4, e: 0.15, mu: 0.7,
        geo: () => mergeGeometries([box(0.52, 0.4, 0.4, 0, 0, 0, 0xa87b4c), box(0.525, 0.402, 0.05, 0, 0.001, 0, 0xc9a673)])
    },
    cadeira: {
        h: 0.42, r: 0.36, mass: 3, e: 0.2, mu: 0.55,
        geo: () => mergeGeometries([
            box(0.44, 0.03, 0.42, 0, 0.02, 0, 0xf4f2ea), box(0.44, 0.4, 0.03, 0, 0.24, -0.2, 0xf4f2ea),
            ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box(0.04, 0.43, 0.04, a * 0.19, -0.205, b * 0.18, 0xe6e4db)),
            ...[-1, 1].map((a) => box(0.045, 0.03, 0.4, a * 0.22, 0.2, 0, 0xe6e4db))])
    },
    bola: {
        h: 0.11, r: 0.11, mass: 0.43, e: 0.72, mu: 0.12, round: true,
        geo: () => {
            const g = tint(new THREE.IcosahedronGeometry(0.11, 3), 0xf5f5f0);
            const p = g.attributes.position;
            const col = g.attributes.color;
            const spots = new THREE.IcosahedronGeometry(1, 0).attributes.position;
            for (let i = 0; i < p.count; i += 3) {
                const m = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 0.33);
                let near = 0;
                for (let j = 0; j < spots.count; j++) near = Math.max(near, m[0] * spots.getX(j) + m[1] * spots.getY(j) + m[2] * spots.getZ(j));
                if (near > 0.93) for (let k = 0; k < 3; k++) col.setXYZ(i + k, 0.02, 0.02, 0.025);
            }
            return g;
        }
    },
    coco: {
        h: 0.1, r: 0.1, mass: 1.6, e: 0.3, mu: 0.3, round: true,
        geo: () => mergeGeometries([tint(new THREE.SphereGeometry(0.1, 12, 9).scale(1, 1.12, 1), 0x4c7a2c), tint(new THREE.CylinderGeometry(0.035, 0.05, 0.03, 8).translate(0, 0.105, 0), 0xc8b48a)])
    }
};
const NAMES = Object.keys(TYPES);
/**
 * Mobiliário que um carro vence. `min`: m/s a partir de que ele cede (abaixo disso segura o carro como parede).
 * `brk`: m/s a partir de que se parte em até `n` pedaços; sem `brk`, sai inteiro. `dust`: o que solta.
 * O que não está aqui (poste da avenida, torre, árvore, quiosque, posto, mureta, prédio) nunca cede.
 */
const PIECES = {
    banco: { h: 0.42, r: 0.42, mass: 95, e: 0.08, mu: 0.75, near: 1, min: 3, brk: 6, n: 7, dust: 'dust' },
    lixeira: { h: 0.45, r: 0.3, mass: 16, e: 0.2, mu: 0.5, near: 0.3, min: 2 },
    placa: { h: 1.35, r: 0.2, mass: 24, e: 0.2, mu: 0.6, near: 0.2, min: 3 },
    carrinho: { h: 0.65, r: 0.55, mass: 80, e: 0.1, mu: 0.6, near: 0.8, min: 2, brk: 7, n: 7, dust: 'dust' },
    guardaSol: { h: 1.15, r: 0.5, mass: 5, e: 0.15, mu: 0.8, near: 0.35, min: 1, brk: 9, n: 3 },
    espreguicadeira: { h: 0.35, r: 0.38, mass: 4, e: 0.15, mu: 0.7, near: 0.4, min: 1, brk: 7, n: 4 },
    lata: { h: 0.05, r: 0.4, mass: 9, e: 0.32, mu: 0.6, near: 0.7 },
    bike: { h: 0.52, r: 0.32, mass: 14, e: 0.2, mu: 0.55, near: 0.8 },
    cooler: { h: 0.2, r: 0.26, mass: 9, e: 0.2, mu: 0.6, near: 0.3, min: 1 },
    totem: { h: 1, r: 0.22, mass: 45, e: 0.12, mu: 0.6, near: 0.3, min: 4, brk: 12, n: 4, dust: 'glass' },
    orelhao: { h: 1, r: 0.4, mass: 60, e: 0.12, mu: 0.6, near: 0.5, min: 4, brk: 8, n: 5, dust: 'glass' },
    luminaria: { h: 2.2, r: 0.16, mass: 120, e: 0.1, mu: 0.6, near: 0.2, min: 7, dust: 'spark' },
    letreiro: { h: 0.9, r: 0.35, mass: 90, e: 0.1, mu: 0.7, near: 1.1, min: 5, brk: 7, n: 6, dust: 'dust' },
    barraca: { h: 1.2, r: 0.5, mass: 260, e: 0.08, mu: 0.8, near: 2.2, min: 5, brk: 5, n: 9, dust: 'dust' },
    banca: { h: 1.3, r: 0.5, mass: 620, e: 0.08, mu: 0.7, near: 1.6, min: 9, brk: 9, n: 9, dust: 'spark' },
    cadeirao: { h: 1.2, r: 0.5, mass: 130, e: 0.1, mu: 0.7, near: 0.9, min: 4, brk: 6, n: 8, dust: 'dust' },
    abrigo: { h: 1.3, r: 0.5, mass: 420, e: 0.08, mu: 0.7, near: 2, min: 8, brk: 8, n: 9, dust: 'glass' },
    trave: { h: 1, r: 0.3, mass: 50, e: 0.15, mu: 0.6, near: 1.4, min: 3, brk: 10, n: 4 }
};

/** Parte a peça nos seus volumes soltos (ripa, perna, tampo); se for um só, em três fatias. */
function split(geometry, max) {
    const { index } = geometry;
    const pos = geometry.attributes.position;
    const root = Array.from({ length: pos.count }, (_, i) => i);
    const find = (i) => {
        while (root[i] !== i) i = root[i] = root[root[i]];
        return i;
    };
    const seen = new Map();
    for (let i = 0; i < pos.count; i++) {
        const id = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
        if (seen.has(id)) root[find(i)] = find(seen.get(id));
        else seen.set(id, i);
    }
    for (let k = 0; k < index.count; k += 3) {
        root[find(index.getX(k + 1))] = find(index.getX(k));
        root[find(index.getX(k + 2))] = find(index.getX(k));
    }
    let groups = new Map();
    const put = (id, k) => {
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(index.getX(k), index.getX(k + 1), index.getX(k + 2));
    };
    for (let k = 0; k < index.count; k += 3) put(find(index.getX(k)), k);
    if (groups.size < 2) {
        geometry.computeBoundingBox();
        const { min, max: top } = geometry.boundingBox;
        const wide = ['x', 'y', 'z'].reduce((a, b) => (top[a] - min[a] >= top[b] - min[b] ? a : b));
        const axis = { x: 'getX', y: 'getY', z: 'getZ' }[wide];
        groups = new Map();
        for (let k = 0; k < index.count; k += 3) {
            const at = (pos[axis](index.getX(k)) + pos[axis](index.getX(k + 1)) + pos[axis](index.getX(k + 2))) / 3;
            put(Math.min(2, Math.floor(((at - min[wide]) / (top[wide] - min[wide] || 1)) * 3)), k);
        }
    }
    const parts = [...groups.values()].map((list) => {
        const c = new THREE.Vector3();
        for (const i of list) c.add(_c.fromBufferAttribute(pos, i));
        return { list, c: c.divideScalar(list.length) };
    }).sort((a, b) => b.list.length - a.list.length);
    // o miúdo vai com o pedaço grande mais perto
    for (const small of parts.splice(max)) parts.reduce((a, b) => (a.c.distanceToSquared(small.c) < b.c.distanceToSquared(small.c) ? a : b)).list.push(...small.list);
    return parts.map(({ list }) => {
        const used = [...new Set(list)];
        const to = new Map(used.map((v, i) => [v, i]));
        const g = new THREE.BufferGeometry();
        for (const name in geometry.attributes) {
            const a = geometry.attributes[name];
            const array = new a.array.constructor(used.length * a.itemSize);
            used.forEach((v, i) => { for (let k = 0; k < a.itemSize; k++) array[i * a.itemSize + k] = a.array[v * a.itemSize + k]; });
            g.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize, a.normalized));
        }
        g.setIndex(list.map((v) => to.get(v)));
        g.computeBoundingBox();
        const at = g.boundingBox.getCenter(new THREE.Vector3());
        const size = g.boundingBox.getSize(new THREE.Vector3());
        g.translate(-at.x, -at.y, -at.z);
        const [[a, thin], [b]] = [[size.x, new THREE.Vector3(1, 0, 0)], [size.y, new THREE.Vector3(0, 1, 0)], [size.z, new THREE.Vector3(0, 0, 1)]].sort((p, q) => p[0] - q[0]);
        return { g, at, thin, r: Math.max(0.08, Math.min(0.5, b / 2)), h: Math.max(0.02, a / 2) };
    });
}
const _c = new THREE.Vector3();

/** O que existe na célula `k` da orla: tipo, x, z canônico, giro e altura extra. */
function layout(k, add) {
    const x = k * CELL + hash(k, 1) * 9;
    if (CANALS.some((c) => Math.abs(c.x - x) < c.width / 2 + 6)) return;
    const roll = hash(k, 2);
    if (roll < 0.16) {
        // reparo no asfalto junto ao meio-fio
        for (let i = 0; i < 4; i++) add('cone', x + i * 1.7, ZONES.roadN[0] + 0.7 + (i % 3 ? 0.5 : 0), 0);
    } else if (roll < 0.34) for (let i = 0; i < 3; i++) add('caixa', x + (i % 2) * 0.6, ZONES.cityWalk[0] + 1 + i * 0.05, hash(k, 5 + i) * 1.2, i === 2 ? 0.4 : 0);
    else if (roll < 0.52) for (let i = 0; i < 2; i++) add('cadeira', x + i * 1.1, ZONES.promenade[0] + 0.9, hash(k, 8 + i) * 6);
    else if (roll < 0.66) for (let i = 0; i < 4; i++) add('coco', x + (i % 2) * 0.23, ZONES.walk[0] + 1 + (i >> 1) * 0.23, 0);
    if (hasSand(x) && hash(k, 3) < 0.4) add('bola', x + 4, ZONES.sandTop + 9 + hash(k, 4) * Math.max(4, shoreline(x) - ZONES.sandTop - 24), 0);
}

export function createObjects(quality) {
    const root = new THREE.Group();
    root.name = 'objetos';
    const low = quality.id === 'low';
    const MAX = low ? 50 : 96;
    const list = Array.from({ length: MAX }, () => ({
        on: false, type: 'cone', address: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), wx: 0, wz: 0, wy: 0, awake: false, still: 0, moved: false
    }));
    const torn = [];             // peças arrancadas, da mais velha para a mais nova
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
    const meshes = {};
    for (const name of NAMES) {
        const m = meshes[name] = new THREE.InstancedMesh(TYPES[name].geo(), mat, MAX);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.castShadow = !low;
        m.receiveShadow = true;
        m.frustumCulled = m.visible = false;
        m.count = 0;
        root.add(m);
    }
    let cell = NaN;
    let onHit = null;
    let space = null;
    const up = new THREE.Vector3(0, 1, 0);
    const spin = new THREE.Quaternion();
    const axis = new THREE.Vector3();
    const top = new THREE.Vector3();
    const flat = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    function lay(fx) {
        const wanted = new Map();
        const add = (type, x, zc, yaw, lift = 0) => {
            if (Math.abs(x - fx) < R) wanted.set(`${type}${x.toFixed(1)}:${zc.toFixed(1)}:${lift}`, [type, x, warpZ(x, zc), yaw, lift]);
        };
        for (let k = Math.floor((fx - R) / CELL); k <= (fx + R) / CELL; k++) layout(k, add);
        for (const b of barriers) {
            if (Math.abs(b.x - fx) > R) continue;
            for (let i = 0; i < 2; i++) wanted.set(`b${b.x.toFixed(1)}${i}`, ['cone', b.x + (i ? 1 : -1) * b.half * 0.55, b.z + 1.6, 0, 0]);
        }
        // o que foi mexido fica onde está enquanto o visitante estiver por perto
        for (const o of list) {
            if (!o.on) continue;
            if (Math.abs(o.x - fx) > R + 20 || (!wanted.has(o.address) && !o.moved)) o.on = false;
            else wanted.delete(o.address);
        }
        const near = [...wanted].sort((a, b) => Math.abs(a[1][1] - fx) - Math.abs(b[1][1] - fx));
        for (const [address, [type, x, z, yaw, lift]] of near) {
            const o = list.find((it) => !it.on);
            if (!o) break;
            if (space?.solid(x, z, 0.2)) continue;
            Object.assign(o, { on: true, type, address, x, z, y: driveY(x, z) + TYPES[type].h + lift, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, awake: false, still: 0, moved: false });
            o.q.setFromAxisAngle(up, yaw);
        }
    }

    function push(o, vx, vy, vz) {
        const T = o.T || TYPES[o.type];
        o.vx = vx;
        o.vy = Math.max(o.vy, vy);
        o.vz = vz;
        o.wx = (vz / T.r) * 0.7;
        o.wz = (-vx / T.r) * 0.7;
        o.wy = (Math.random() - 0.5) * 5;
        o.awake = o.moved = true;
        o.still = 0;
    }

    const walled = (x, z, r) => space?.solid(x, z, r * 0.7) || offLimits(x, z, r);
    function simulate(o, dt) {
        const T = o.T || TYPES[o.type];
        const zc = unwarpZ(o.x, o.z);
        const floor = driveY(o.x, o.z);
        top.copy(T.thin || up).applyQuaternion(o.q);
        // deitado, o centro fica mais baixo que em pé; o caco assenta sempre pela face larga
        const rest = T.thin ? T.h * Math.abs(top.y) + T.r * (1 - Math.abs(top.y)) : T.round ? T.r : T.h * Math.abs(top.y) + T.r * 0.62 * (1 - Math.abs(top.y));
        o.vy -= G * dt;
        const nx = o.x + o.vx * dt;
        const nz = o.z + o.vz * dt;
        if (!walled(nx, nz, T.r)) {
            o.x = nx;
            o.z = nz;
        } else {
            const slideX = !walled(nx, o.z, T.r);
            const slideZ = !slideX && !walled(o.x, nz, T.r);
            if (slideX) o.x = nx;
            else o.vx *= -T.e;
            if (slideZ) o.z = nz;
            else o.vz *= -T.e;
        }
        o.y += o.vy * dt;
        if (o.y <= floor + rest) {
            o.y = floor + rest;
            if (o.vy < -1.1) {
                o.vy *= -T.e;
                if (o.vy > 1.6) onHit?.(o, o.vy);
            } else o.vy = 0;
            const v = Math.hypot(o.vx, o.vz);
            const drag = (T.round ? T.mu * (zc > ZONES.wall ? 2.4 : 1) : T.mu) * G * dt;
            const k = v > drag ? (v - drag) / v : 0;
            o.vx *= k;
            o.vz *= k;
            if (T.round) {
                o.wx = o.vz / T.r;
                o.wz = -o.vx / T.r;
                o.wy *= Math.exp(-2 * dt);
            } else {
                // assenta na face mais próxima: em pé se pouco inclinado, senão deitado
                const damp = Math.exp(-7 * dt);
                o.wx *= damp;
                o.wy *= damp;
                o.wz *= damp;
                if (v < 1.2) {
                    axis.set(top.x, 0, top.z);
                    if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
                    axis.normalize();
                    if (T.thin) axis.set(0, Math.sign(top.y) || 1, 0);
                    flat.setFromUnitVectors(top, top.y > 0.75 ? up : axis).multiply(o.q);
                    o.q.slerp(flat, 1 - Math.exp(-9 * dt));
                }
            }
        }
        const w = Math.hypot(o.wx, o.wy, o.wz);
        if (w > 0.01) o.q.premultiply(spin.setFromAxisAngle(axis.set(o.wx / w, o.wy / w, o.wz / w), Math.min(1, w * dt))).normalize();
        o.still = o.vx * o.vx + o.vy * o.vy + o.vz * o.vz < 0.02 ? o.still + dt : 0;
        if (o.still > 0.5) {
            o.awake = false;
            o.vx = o.vy = o.vz = o.wx = o.wy = o.wz = 0;
        }
    }

    /** Os soltos de traffic.js atropelam; o visitante a pé empurra com o corpo. */
    function update(t, dt, ctx) {
        const { focus, player, camera, world } = ctx;
        space = world.sectors.space;
        const at = Math.floor(focus.x / 24);
        if (at !== cell) {
            cell = at;
            lay(focus.x);
        }
        const free = world.parts.traffic?.free || [];
        for (const name of NAMES) meshes[name].count = 0;
        for (const o of [...torn, ...list]) {
            if (!o.on) continue;
            const T = o.T || TYPES[o.type];
            if (dt > 0) {
                for (const f of free) {
                    if (!f.on || f.v.speed < 0.4) continue;
                    const b = f.rect.box;
                    const dx = o.x - b.x;
                    const dz = o.z - b.z;
                    if (Math.abs(dx) > 8 || Math.abs(dz) > 8 || o.y > (f.v.y ?? LAND_Y) + 1.7) continue;
                    const along = dx * b.s + dz * b.c;
                    const side = dx * b.c - dz * b.s;
                    if (Math.abs(along) > b.hl + T.r || Math.abs(side) > b.hw + T.r) continue;
                    const v = f.v.speed;
                    const kick = (b.hw + T.r - Math.abs(side) < 0.4 ? Math.sign(side) : side / b.hw) * (1 + v * 0.22);
                    o.x += f.v.vx * dt;
                    o.z += f.v.vz * dt;
                    push(o, f.v.vx * 1.15 + b.c * kick, 1 + v * 0.16, f.v.vz * 1.15 - b.s * kick);
                    f.v.u *= 1 - Math.min(0.05, T.mass / f.v.mass);
                    onHit?.(o, v);
                }
                if (player && !player.car && Math.abs(player.y - o.y) < 1.2) {
                    const dx = o.x - player.x;
                    const dz = o.z - player.z;
                    const d = Math.hypot(dx, dz) || 1;
                    const v = player.speed;
                    if (d < T.r + 0.3 && v > 0.5) {
                        const k = v * (T.round ? 1.25 : 0.9) * 0.5;
                        push(o, (dx / d) * k + player.vx * 0.7, T.round ? 0.5 + v * 0.12 : 0.6, (dz / d) * k + player.vz * 0.7);
                        onHit?.(o, v * 0.5);
                    }
                }
                if (o.awake) simulate(o, dt);
            }
            const dx = o.x - camera.position.x;
            const dz = o.z - camera.position.z;
            if (dx * dx + dz * dz > 8100) continue;
            if (o.mesh) {
                o.mesh.position.set(o.x, o.y, o.z);
                o.mesh.quaternion.copy(o.q);
                continue;
            }
            const mesh = meshes[o.type];
            mesh.setMatrixAt(mesh.count++, m.compose(p.set(o.x, o.y, o.z), o.q, one));
        }
        for (const name of NAMES) {
            meshes[name].visible = meshes[name].count > 0;
            if (meshes[name].visible) meshes[name].instanceMatrix.needsUpdate = true;
        }
    }

    /** Meia planta da peça até 1,9 m de altura: { x, z, hx, hz } em volta do pé. */
    function plan(piece) {
        let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
        for (const { mesh, v, n } of piece.parts) {
            const { array } = mesh.geometry.attributes.position;
            for (let i = v; i < v + n; i++) {
                if (array[i * 3 + 1] - piece.y > 1.9) continue;
                x0 = Math.min(x0, array[i * 3]);
                x1 = Math.max(x1, array[i * 3]);
                z0 = Math.min(z0, array[i * 3 + 2]);
                z1 = Math.max(z1, array[i * 3 + 2]);
            }
        }
        return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
    }

    /** Antes da física dos carros: o que estiver no caminho cede, se for mais fraco que a pancada. */
    function smash(free, sectors, dt) {
        for (const f of free) {
            if (!f.on || f.v.speed < 1) continue;
            const { v } = f;
            const s = Math.sin(v.yaw);
            const c = Math.cos(v.yaw);
            for (const { fixed, space: map } of sectors.around(v.x, 1)) {
                for (const piece of fixed.pieces) {
                    if (piece.gone) continue;
                    const dx = piece.x - v.x;
                    const dz = piece.z - v.z;
                    if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;
                    const T = PIECES[piece.kind];
                    const hit = v.speed;
                    if (hit < T.min) continue;
                    const P = piece.plan ||= plan(piece);
                    const along = (P.x - v.x) * s + (P.z - v.z) * c;
                    const side = (P.x - v.x) * c - (P.z - v.z) * s;
                    // o mapa de ocupação tem células de 25 cm: a folga cobre uma delas e o que o carro anda no passo
                    if (Math.abs(along) > v.spec.L / 2 + P.hx * Math.abs(s) + P.hz * Math.abs(c) + 0.4 + hit * dt || Math.abs(side) > v.spec.W / 2 + P.hx * Math.abs(c) + P.hz * Math.abs(s) + 0.3) continue;
                    knock(piece, fixed.material, map, hit, v.vx, v.vz, (o, k) => push(o, v.vx * k + c * side * 1.4, 1.2 + hit * 0.13, v.vz * k - s * side * 1.4));
                    v.u *= v.mass / (v.mass + T.mass);
                    if (T.mass > 20) v.hurt(3 + hit * Math.min(0.5, T.mass / 500), along > 0);
                    onHit?.({ T, type: piece.kind, x: piece.x, y: piece.y + T.h, z: piece.z, broke: T.brk && hit >= T.brk }, hit);
                }
            }
        }
    }

    /** Tira a peça do lote e solta, inteira ou em pedaços. */
    function knock(piece, material, map, hit, vx, vz, kick) {
        const T = PIECES[piece.kind];
        const geometry = uproot(piece, T.h);
        map.wipe(geometry.attributes.position, piece.x, piece.z, -T.h);
        const base = { on: true, address: '', vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, awake: true, still: 0, moved: true };
        const shards = T.brk && hit >= T.brk ? split(geometry, low ? Math.min(4, T.n) : T.n) : [{ g: geometry, at: _c.set(0, 0, 0), r: 0 }];
        for (const { g, at, r, h, thin } of shards) {
            const mesh = new THREE.Mesh(g, material);
            mesh.castShadow = !low;
            mesh.receiveShadow = true;
            root.add(mesh);
            const o = { ...base, T: r ? { ...T, r, h, thin, mass: T.mass / shards.length } : T, type: r ? 'caco' : piece.kind, mesh, x: piece.x + at.x, y: piece.y + T.h + at.y, z: piece.z + at.z, q: new THREE.Quaternion() };
            kick(o, r ? 0.75 + Math.random() * 0.55 : 1.12);
            if (r) {
                o.vx += (Math.random() - 0.5) * hit * 0.3;
                o.vz += (Math.random() - 0.5) * hit * 0.3;
                o.vy += Math.random() * hit * 0.16;
                // pedaço comprido gira pelo tamanho dele, não pela espessura
                const spinMax = 9;
                o.wx = Math.max(-spinMax, Math.min(spinMax, o.wx));
                o.wz = Math.max(-spinMax, Math.min(spinMax, o.wz));
            }
            torn.push(o);
        }
        if (shards.length > 1) geometry.dispose();
        trim();
    }

    let bikeOf = null;           // { geometry, material } da bike da ciclovia
    /** Bike largada em (x, z), andando a (vx, vz). */
    function bike(x, z, yaw, vx, vz, color) {
        if (!bikeOf) return;
        const mesh = new THREE.Mesh(bikeOf.geometry, bikeOf.material.clone());
        if (color) mesh.material.color.copy(color);
        // a geometria nasce no chão; o giro é em volta do centro de massa
        const pivot = new THREE.Group();
        mesh.position.y = -PIECES.bike.h;
        mesh.castShadow = !low;
        pivot.add(mesh);
        root.add(pivot);
        const o = { on: true, T: PIECES.bike, type: 'bike', color, address: '', mesh: pivot, x, y: driveY(x, z) + PIECES.bike.h, z, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion().setFromAxisAngle(up, yaw), wx: 0, wy: 0, wz: 0, awake: true, still: 0, moved: true };
        push(o, vx, 0.6, vz);
        // tomba de lado, no eixo do quadro
        o.wz = Math.cos(yaw) * 2.6;
        o.wx = Math.sin(yaw) * 2.6;
        torn.push(o);
        trim();
        return o;
    }
    let scrap = null;
    /** Pedaços de lata de um carro que explodiu em (x, y, z). */
    function debris(x, y, z, n = 7) {
        scrap ||= {
            geo: [[0.95, 0.05, 1.1], [0.75, 0.62, 0.05], [0.34, 0.05, 0.6], [0.5, 0.12, 0.2]].map(([w, h, d], i) => {
                const g = new THREE.BoxGeometry(w, h, d, 4, 1, 4);
                const a = g.attributes.position;
                for (let k = 0; k < a.count; k++) a.setY(k, a.getY(k) + Math.sin(a.getX(k) * 9 + i) * 0.05 + Math.cos(a.getZ(k) * 7) * 0.04);
                g.computeVertexNormals();
                return g;
            }),
            mat: new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.88, metalness: 0.4 })
        };
        for (let i = 0; i < (low ? 4 : n); i++) {
            const mesh = new THREE.Mesh(scrap.geo[i % 4], scrap.mat);
            mesh.castShadow = !low;
            root.add(mesh);
            const a = (i / n) * 6.28 + Math.random();
            const o = { on: true, T: PIECES.lata, type: 'lata', address: '', mesh, x, y: y + 0.4, z, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion().setFromAxisAngle(up, a), wx: 0, wy: 0, wz: 0, awake: true, still: 0, moved: true };
            const v = 4 + Math.random() * 6;
            push(o, Math.cos(a) * v, 5 + Math.random() * 6, Math.sin(a) * v);
            torn.push(o);
            trim();
        }
    }
    function drop(o) {
        torn.splice(torn.indexOf(o), 1);
        root.remove(o.mesh);
        if (o.type !== 'bike' && o.type !== 'lata') o.mesh.geometry.dispose();
    }
    function trim() { while (torn.length > (low ? 26 : 64)) drop(torn[0]); }

    return {
        root, update, list, push, smash, bike, debris, drop, torn,
        set bikeOf(b) { bikeOf = b; },
        /** Bike no chão mais perto de (x, z). */
        nearestBike(x, z, reach) {
            let best = null;
            for (const o of torn) {
                const d = o.type === 'bike' ? Math.hypot(o.x - x, o.z - z) : Infinity;
                if (d < reach) {
                    reach = d;
                    best = o;
                }
            }
            return best;
        },
        /** Objeto mais perto de (x, z) a até `reach` m. */
        nearest(x, z, reach) {
            let best = null;
            for (const o of list) {
                const d = o.on ? Math.hypot(o.x - x, o.z - z) : Infinity;
                if (d < reach) {
                    reach = d;
                    best = o;
                }
            }
            return best;
        },
        /** (objeto, m/s) a cada pancada. */
        set onHit(cb) { onHit = cb; }
    };
}
