/**
 * Mobiliário que cede a um choque. Banco, lixeira e carrinho se desfazem num lote temporário
 * por setor. Placa e guarda-sol tombam inteiros, com a malha deles, girando na base para o lado
 * da batida:
 *   ω₀ = 0,35·v (até 6 rad/s), dω/dt = 1,5·g/L·sen θ (haste uniforme, L = 2,75 m)
 * Cadeira e cooler são leves: saem voando com 0,7·v, rolam no ar e param deitados.
 * Peça mais forte (poste, abrigo, árvore) não entra aqui e barra o carro.
 * `force` é a menor velocidade (m/s) que quebra a peça e também o que ela tira do carro.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { warpZ, worldGroundY } from './config.js';
import { litByLamps } from './lights.js';
import { DUSK } from './batch.js';

const LIMIT = 48;
const BENCH = { prefix: 'b', hx: 0.9, hz: 0.33, force: 5.8 };
const BIN = { prefix: 'l', hx: 0.28, hz: 0.28, force: 4.8 };
const SIGN = { prefix: 'p', hx: 0.08, hz: 0.08, force: 3.6, whole: true };
const SHADE = { prefix: 'g', hx: 0.1, hz: 0.1, force: 1.5, whole: true, day: true };
const CHAIR = { prefix: 'c', hx: 0.24, hz: 0.26, force: 1.2, whole: true, toss: 0.34, day: true };
const COOLER = { prefix: 'i', hx: 0.22, hz: 0.18, force: 1.2, whole: true, toss: 0.2, day: true };
const CART = { prefix: 'k', hx: 0.68, hz: 0.4, force: 4.6, day: true };
const PLASTIC = { prefix: 'm', hx: 0.24, hz: 0.24, force: 1.1, whole: true, toss: 0.24, day: true };
const TABLE = { prefix: 't', hx: 0.34, hz: 0.34, force: 1.8, whole: true, toss: 0.36, day: true };
// carrinho de bebida pesa bem mais que o de sorvete
const TRAILER = { prefix: 'k', hx: 1.02, hz: 0.62, force: 7.5, day: true };
const LYING = 22;           // peças inteiras no chão por setor
const FLAT = 1.53;
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const color = new THREE.Color();
const axis = new THREE.Vector3();

export function furniture(group, props, space, broken = new Set()) {
    const items = [];
    let mesh;
    const pieces = [];
    const fallen = [];

    function scatter(b, z, kind, speed, dx, dz) {
        const bench = kind !== BIN;
        if (!mesh) {
            const material = new THREE.MeshStandardMaterial({ roughness: 0.85 });
            litByLamps(material);
            mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, LIMIT);
            mesh.name = 'destroços';
            mesh.frustumCulled = false;
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = 0;
            group.add(mesh);
        }
        const rnd = seeded(Math.round(b.x * 37));
        const count = bench ? 14 : 6;
        for (let i = 0; i < count; i++) {
            const support = bench && i < 2;
            const side = i % 2 ? -1 : 1;
            const impulse = (support ? 0.08 : 0.18 + rnd() * 0.28) * speed;
            if (pieces.length >= LIMIT) pieces.shift();
            pieces.push({
                x: b.x + side * (bench ? 0.44 : 0.11), y: b.y + 0.25 + rnd() * 0.48, z: z + (rnd() - 0.5) * 0.43,
                vx: impulse * dx - dz * (rnd() - 0.5) * 4, vy: support ? 0.4 : 1.4 + rnd() * 2.2, vz: impulse * dz + dx * (rnd() - 0.5) * 4,
                w: support ? 0.5 : bench ? 0.48 + rnd() * 0.54 : 0.28, h: support ? 0.16 : bench ? 0.045 : 0.09, d: support ? 0.22 : bench ? 0.1 : 0.33,
                tint: support ? 0x908a80 : kind === CART || kind === TRAILER ? [0xf2efe6, 0xe0b23a, 0xb8432f][i % 3] : bench ? (side > 0 ? 0x74412f : 0x563022) : i % 3 ? 0xaeaba1 : 0x2c6b49,
                tilt: 0, yaw: 0, spin: (2.2 + rnd() * 6.5) * side, age: 0
            });
        }
    }

    /** Recorta do lote a malha da peça atingida e a solta com a base no chão. */
    function topple(b, z, geometry, indices, speed, dx, dz, kind) {
        const slot = new Map();
        const index = Array.from(indices, (i) => {
            if (!slot.has(i)) slot.set(i, slot.size);
            return slot.get(i);
        });
        const g = new THREE.BufferGeometry();
        for (const [name, a] of Object.entries(geometry.attributes)) {
            const out = new a.array.constructor(slot.size * a.itemSize);
            for (const [from, to] of slot) for (let k = 0; k < a.itemSize; k++) out[to * a.itemSize + k] = a.array[from * a.itemSize + k];
            g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
        }
        g.setIndex(index);
        g.translate(-b.x, -b.y, -z);
        let material;
        group.traverse((o) => { if (o.geometry === geometry) material = o.material; });
        const sign = new THREE.Mesh(g, material);
        sign.name = kind === SIGN ? 'placa caída' : 'peça caída';
        sign.userData.day = kind.day;
        sign.position.set(b.x, b.y, z);
        sign.castShadow = sign.receiveShadow = true;
        group.add(sign);
        if (fallen.length >= LYING) {
            const old = fallen.shift().mesh;
            old.removeFromParent();
            old.geometry.dispose();
        }
        fallen.push(kind.toss
            ? { mesh: sign, dx, dz, angle: 0, spin: 3 + 0.5 * speed, v: 0.7 * speed, vy: 1.6 + 0.16 * speed, lift: kind.toss }
            : { mesh: sign, dx, dz, angle: 0.05, spin: Math.min(6, 0.35 * speed), v: 0.22 * speed });
    }

    function fall(p, dt) {
        const { mesh: sign } = p;
        axis.set(p.dz, 0, -p.dx);
        if (p.lift) {
            p.vy -= 9.81 * dt;
            sign.position.x += p.dx * p.v * dt;
            sign.position.z += p.dz * p.v * dt;
            sign.position.y += p.vy * dt;
            p.angle += p.spin * dt;
            const floor = worldGroundY(sign.position.x, sign.position.z) + p.lift * Math.abs(Math.sin(p.angle));
            if (sign.position.y < floor) {
                sign.position.y = floor;
                p.vy = Math.abs(p.vy) * 0.3;
                p.v *= 0.55;
                p.spin *= 0.5;
                if (p.vy < 0.5) {
                    // Deitada de costas ou de lado, nunca em pé de novo.
                    p.angle = (Math.round(p.angle / Math.PI - 0.5) + 0.5) * Math.PI;
                    sign.position.y = worldGroundY(sign.position.x, sign.position.z) + p.lift;
                    p.still = true;
                }
            }
            sign.quaternion.setFromAxisAngle(axis, p.angle);
            return;
        }
        p.spin += 5.35 * Math.sin(p.angle) * dt;
        p.angle += p.spin * dt;
        if (p.angle > FLAT) {
            p.angle = FLAT;
            p.spin *= -0.24;
        }
        p.v = Math.max(0, p.v - 6 * dt);
        sign.position.x += p.dx * p.v * dt;
        sign.position.z += p.dz * p.v * dt;
        sign.position.y = worldGroundY(sign.position.x, sign.position.z) + 0.04 * Math.min(1, p.angle);
        sign.quaternion.setFromAxisAngle(axis, p.angle);
        p.still = !p.v && p.angle === FLAT && Math.abs(p.spin) < 0.12;
    }

    function register(list, kind, only) {
        for (const b of only ? list.filter(only) : [...list]) {
            const ranges = [b, ...(b.extra || [])].map((e) => e.range).filter((r) => r?.index);
            if (b.range && !ranges.length) continue;
            const z = warpZ(b.x, b.z);
            // Endereço estável da peça no calçadão, independente da qualidade gráfica.
            const key = kind.prefix + b.x + ',' + b.z;
            const item = space.movable(b.x, z, kind.hx, kind.hz, kind.force, (speed, dx, dz) => {
                broken.add(key);
                hide();
                if (!kind.whole) scatter(b, z, kind, speed, dx, dz);
                else ranges.forEach((r, i) => topple(b, z, r.geometry, saved[i], speed, dx, dz, kind));
            }, kind.day);
            let saved;
            function dirty(range) {
                range.index.addUpdateRange(range.start, range.end - range.start);
                range.index.needsUpdate = true;
            }
            function hide() {
                saved = ranges.map((range) => {
                    const kept = range.index.array.slice(range.start, range.end);
                    range.index.array.fill(0, range.start, range.end);
                    dirty(range);
                    return kept;
                });
                b.broken = true;
                list.splice(list.indexOf(b), 1);
            }
            items.push(() => {
                const absent = broken.has(key);
                if (absent === !!b.broken) return;
                space.setBroken(item, absent);
                if (absent) return hide();
                if (saved) {
                    ranges.forEach((range, i) => {
                        range.index.array.set(saved[i], range.start);
                        dirty(range);
                    });
                    saved = null;
                }
                b.broken = false;
                list.push(b);
            });
        }
    }
    register(props.benches, BENCH);
    register(props.bins, BIN);
    if (props.signs) register(props.signs, SIGN);
    if (props.shades) register(props.shades, SHADE);
    if (props.chairs) register(props.chairs, CHAIR);
    if (props.coolers) register(props.coolers, COOLER);
    if (props.carts) {
        register(props.carts, TRAILER, (c) => c.sells === 'bebida');
        register(props.carts, CART, (c) => c.sells !== 'bebida');
    }
    if (props.plasticSeats) register(props.plasticSeats, PLASTIC);
    if (props.tables) register(props.tables, TABLE);

    function restore() {
        pieces.length = 0;
        for (const { mesh: sign } of fallen.splice(0)) {
            sign.removeFromParent();
            sign.geometry.dispose();
        }
        if (mesh) mesh.visible = false;
        for (const sync of items) sync();
    }
    if (broken.size) restore();
    return {
        restore,
        setNight(k) {
            for (const { mesh: m } of fallen) if (m.userData.day) m.visible = k <= DUSK;
        },
        update(t, dt) {
            for (const p of fallen) if (!p.still) fall(p, dt);
            if (!pieces.length) return;
            let n = 0;
            for (const p of pieces) {
                p.age += dt;
                if (p.age >= 9) continue;
                if (!p.still) {
                    p.vy -= 9.81 * dt;
                    p.x += p.vx * dt;
                    p.z += p.vz * dt;
                    p.y += p.vy * dt;
                    p.yaw += p.spin * dt;
                    p.tilt += p.spin * dt * 0.77;
                    const floor = worldGroundY(p.x, p.z) + p.h / 2 + 0.005;
                    if (p.y < floor) {
                        p.y = floor;
                        p.tilt = 0;
                        p.vy *= -0.29;
                        p.vx *= 0.56;
                        p.vz *= 0.56;
                        p.spin *= 0.44;
                        if (p.vy < 0.22) p.still = true;
                    }
                }
                pieces[n] = p;
                scale.set(p.w, p.h, p.d).multiplyScalar(Math.min(1, 9 - p.age));
                quaternion.setFromEuler(euler.set(0, p.yaw, p.tilt));
                mesh.setMatrixAt(n, matrix.compose(position.set(p.x, p.y, p.z), quaternion, scale));
                mesh.setColorAt(n++, color.set(p.tint));
            }
            pieces.length = mesh.count = n;
            mesh.visible = n > 0;
            mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        },
        dispose() {
            if (!mesh) return;
            mesh.dispose();
            mesh.material.dispose();
        }
    };
}
