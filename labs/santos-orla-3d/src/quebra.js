/** Mobiliário que cede a um choque. Um lote temporário por setor, só após o impacto. */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { warpZ, worldGroundY } from './config.js';
import { litByLamps } from './lights.js';

const LIMIT = 48;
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

    function register(list, bench) {
        for (const b of list) {
            const z = warpZ(b.x, b.z);
            // Endereço estável da peça no calçadão, independente da qualidade gráfica.
            const key = (bench ? 'b' : 'l') + b.x + ',' + b.z;
            const item = space.movable(b.x, z, bench ? 0.93 : 0.23, bench ? 0.33 : 0.23, bench ? 5.4 : 3.2, (speed, dir) => {
                broken.add(key);
                hide();
                scatter(b, z, bench, speed, dir);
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
    register(props.benches, true);
    register(props.bins, false);

    function restore() {
        pieces.length = 0;
        if (mesh) mesh.visible = false;
        for (const sync of items) sync();
    }
    if (broken.size) restore();
    return {
        restore,
        update(t, dt) {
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
