/**
 * Mobiliário que cede a um choque. Banco e lixeira se desfazem num lote temporário por setor.
 * A placa tomba inteira, com a malha dela, girando na base para o lado da batida:
 *   ω₀ = 0,35·v (até 6 rad/s), dω/dt = 1,5·g/L·sen θ (haste uniforme, L = 2,75 m)
 * Peça mais forte (poste, abrigo, árvore) não entra aqui e barra o carro.
 * `force` é a menor velocidade (m/s) que quebra a peça e também o que ela tira do carro.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { warpZ, worldGroundY } from './config.js';
import { litByLamps } from './lights.js';

const LIMIT = 48;
const BENCH = { prefix: 'b', hx: 0.93, hz: 0.33, force: 5.4 };
const BIN = { prefix: 'l', hx: 0.23, hz: 0.23, force: 3.2 };
const SIGN = { prefix: 'p', hx: 0.08, hz: 0.08, force: 3.6 };
const FLAT = 1.53;
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const color = new THREE.Color();

export function furniture(group, props, space, broken = new Set()) {
    const items = [];
    let mesh;
    const pieces = [];
    const fallen = [];

    function scatter(b, z, bench, speed, dir) {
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
                vx: impulse * dir, vy: support ? 0.4 : 1.4 + rnd() * 2.2, vz: (rnd() - 0.5) * 4,
                w: support ? 0.5 : bench ? 0.48 + rnd() * 0.54 : 0.28, h: support ? 0.16 : 0.045, d: support ? 0.22 : bench ? 0.1 : 0.33,
                tint: support ? 0x908a80 : bench ? (side > 0 ? 0x79583e : 0x543c28) : i ? 0x246040 : 0x182823,
                tilt: 0, yaw: 0, spin: (2.2 + rnd() * 6.5) * side, age: 0
            });
        }
    }

    /** Recorta do lote a malha da placa atingida e a solta com a base no chão. */
    function topple(b, z, indices, speed, dir) {
        const { geometry } = b.range;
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
        sign.name = 'placa caída';
        sign.position.set(b.x, b.y, z);
        sign.castShadow = sign.receiveShadow = true;
        group.add(sign);
        fallen.push({ mesh: sign, dir, angle: 0.05, spin: Math.min(6, 0.35 * speed), v: 0.22 * speed });
    }

    function fall(p, dt) {
        const { mesh: sign } = p;
        p.spin += 5.35 * Math.sin(p.angle) * dt;
        p.angle += p.spin * dt;
        if (p.angle > FLAT) {
            p.angle = FLAT;
            p.spin *= -0.24;
        }
        p.v = Math.max(0, p.v - 6 * dt);
        sign.position.x += p.dir * p.v * dt;
        sign.position.y = worldGroundY(sign.position.x, sign.position.z) + 0.04 * Math.min(1, p.angle);
        sign.rotation.z = -p.dir * p.angle;
        p.still = !p.v && p.angle === FLAT && Math.abs(p.spin) < 0.12;
    }

    function register(list, kind) {
        const bench = kind === BENCH;
        for (const b of list) {
            const z = warpZ(b.x, b.z);
            // Endereço estável da peça no calçadão, independente da qualidade gráfica.
            const key = kind.prefix + b.x + ',' + b.z;
            const item = space.movable(b.x, z, kind.hx, kind.hz, kind.force, (speed, dir) => {
                broken.add(key);
                hide();
                if (kind !== SIGN) scatter(b, z, bench, speed, dir);
                else if (saved) topple(b, z, saved, speed, dir);
            });
            const range = b.range;
            let saved;
            function dirty() {
                range.index.addUpdateRange(range.start, range.end - range.start);
                range.index.needsUpdate = true;
            }
            function hide() {
                if (range?.index) {
                    saved = range.index.array.slice(range.start, range.end);
                    range.index.array.fill(0, range.start, range.end);
                    dirty();
                }
                b.broken = true;
                list.splice(list.indexOf(b), 1);
            }
            items.push(() => {
                const absent = broken.has(key);
                if (absent === !!b.broken) return;
                space.setBroken(item, absent);
                if (absent) return hide();
                if (saved) {
                    range.index.array.set(saved, range.start);
                    saved = null;
                    dirty();
                }
                b.broken = false;
                list.push(b);
            });
        }
    }
    register(props.benches, BENCH);
    register(props.bins, BIN);
    if (props.signs) register(props.signs, SIGN);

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
