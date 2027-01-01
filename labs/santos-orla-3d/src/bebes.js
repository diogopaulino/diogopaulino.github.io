/**
 * Bebês da orla: no carrinho, no colo e o pequeno que anda de mão dada.
 *
 *   carrinho   vai 0,62 m à frente de quem empurra; as rodas giram com o caminho (ω = v / r)
 *   colo       só de quem está sentado (banco ou canga na sombra), apoiado na coxa e no braço,
 *              com o carrinho vazio parado ao lado
 *   mão dada   as mãos dos dois se encontram no meio, na altura do ombro do pequeno
 */
import * as THREE from 'three';
import { P } from './props.js';
import { limb } from './bike.js';

const trunk = new THREE.Matrix4(), goal = new THREE.Vector3(), pole = new THREE.Vector3();
const m = new THREE.Matrix4(), r = new THREE.Matrix4();
const WHEEL = 0.095, AHEAD = 0.62;
export const HOLD = 0.62;      // m entre o adulto e o pequeno

/** Bebê de uns nove meses, sentado; origem no quadril, rosto em +z. */
function baby(suit, hat, skin = 0xc68f6e) {
    const ball = (rad, x, y, z, c, sx = 1, sy = 1, sz = 1) => P.sphere(rad, x, y, z, c, sx, sy, sz, 14, 11);
    const parts = [
        ball(0.082, 0, 0.09, 0, suit, 1, 1.28, 0.84), ball(0.075, 0, 0.255, 0.01, skin, 0.94, 1.04, 0.98),
        ball(0.078, 0, 0.272, -0.004, hat, 0.98, 0.94, 1.02), P.cyl(0.108, 0.112, 0.008, 0, 0.283, 0.004, hat, 18, 0.12),
        ball(0.011, 0, 0.247, 0.084, 0xb67a5c), ball(0.024, -0.034, 0.236, 0.058, 0xd59c7e), ball(0.024, 0.034, 0.236, 0.058, 0xd59c7e),
        P.box(0.024, 0.005, 0.006, 0, 0.222, 0.077, 0x9b4a45)
    ];
    for (const s of [-1, 1]) parts.push(
        ball(0.0095, s * 0.027, 0.262, 0.074, 0xf4f1ea), ball(0.0062, s * 0.027, 0.262, 0.0805, 0x2a1a12), ball(0.016, s * 0.073, 0.25, 0.005, skin),
        P.tube([[s * 0.065, 0.155, 0.01], [s * 0.115, 0.09, 0.05], [s * 0.075, 0.05, 0.115]], 0.024, skin, 8), ball(0.026, s * 0.07, 0.047, 0.125, skin),
        P.tube([[s * 0.045, 0.0, 0.01], [s * 0.075, 0.03, 0.11], [s * 0.07, -0.05, 0.19]], 0.036, skin, 8), ball(0.031, s * 0.07, -0.068, 0.205, skin, 0.85, 0.75, 1.35));
    return parts;
}
function stroller(full = true) {
    const TUBE = 0x2a2d31, FABRIC = 0x2f4a63, IN = 0x55708a;
    const parts = [];
    for (const s of [-1, 1]) {
        parts.push(P.tube([[s * 0.23, 1.0, -0.42], [s * 0.23, 0.86, -0.32], [s * 0.23, 0.45, 0.02], [s * 0.22, 0.12, 0.34]], 0.013, TUBE, 8),
            P.tube([[s * 0.23, 0.5, -0.02], [s * 0.23, 0.12, -0.3]], 0.012, TUBE, 8));
    }
    // capota: casca de cilindro com avesso e quatro arcos marcando os gomos
    for (const [rad, flip, color] of [[0.3, false, FABRIC], [0.294, true, IN]]) {
        const g = new THREE.CylinderGeometry(rad, rad, 0.44, 22, 1, true, 0.1, 1.95).rotateZ(Math.PI / 2).rotateX(-0.35);
        if (flip) {
            const { array } = g.index;
            for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
            g.computeVertexNormals();
        }
        parts.push(P.geo(g.translate(0, 0.7, -0.12), color));
    }
    for (let k = 0; k < 4; k++) {
        const a = 0.1 + k * 0.65 + 0.35;
        parts.push(P.box(0.455, 0.014, 0.018, 0, 0.7 + Math.cos(a - 0.35) * 0.302, -0.12 + Math.sin(a - 0.35) * 0.302, 0x1d2f40));
    }
    parts.push(P.cyl(0.016, 0.016, 0.47, 0, 1.0, -0.42, 0x15171a, 10, 0, Math.PI / 2),
        P.box(0.4, 0.05, 0.34, 0, 0.44, 0.06, IN), P.box(0.4, 0.42, 0.05, 0, 0.64, -0.16, IN, 0, -0.42), P.box(0.4, 0.04, 0.24, 0, 0.32, 0.29, FABRIC, 0, 0.9),
        P.box(0.36, 0.13, 0.3, 0, 0.2, -0.03, FABRIC), P.cyl(0.013, 0.013, 0.42, 0, 0.62, 0.23, 0x15171a, 8, 0, Math.PI / 2));
    if (full) for (const g of baby(0xf2c84b, 0xf4f1e8)) { g.translate(0, 0.5, 0.02); parts.push(g); }
    return P.merge(parts);
}
function wheels(z) {
    const parts = [];
    for (const x of [-0.24, 0.24]) {
        parts.push(P.cyl(WHEEL, WHEEL, 0.032, x, 0, 0, 0x1a1b1d, 18, 0, Math.PI / 2), P.cyl(WHEEL * 0.62, WHEEL * 0.62, 0.036, x, 0, 0, 0xb9bec3, 12, 0, Math.PI / 2));
        for (let k = 0; k < 3; k++) parts.push(P.box(0.039, WHEEL * 1.5, 0.014, x, 0, 0, 0x3a3e44, 0, k * 1.047));
    }
    return Object.assign(P.merge(parts), { axle: z });
}

export function createBabies(crowd, low) {
    const root = new THREE.Group();
    root.name = 'bebes';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
    const batch = (g, n) => {
        const mesh = new THREE.InstancedMesh(g, mat, n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = !low;
        mesh.count = 0;
        root.add(mesh);
        return mesh;
    };
    const cart = batch(stroller(), 10), empty = batch(stroller(false), 6), front = batch(wheels(0.34), 16), back = batch(wheels(-0.3), 16);
    const laps = [batch(P.merge(baby(0xe9ecee, 0xe58aa0)), 8), batch(P.merge(baby(0x7fc0d8, 0xf2e2a8, 0x8a5a3f)), 8)];
    const hips = crowd.joints.findIndex((j) => j.bone.name === 'hips');
    const onLap = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.18, -0.5, 0.05)).setPosition(0.03, 0.075, 0.2);
    const reach = (h, s, x, y, z, px = s * 0.8, py = -0.8, pz = -0.4) => {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
        trunk.copy(b.hips.matrix).multiply(b.spine.matrix).multiply(b.chest.matrix);
        limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, goal.set(x, y, z).multiplyScalar(k), pole.set(px, py, pz));
    };
    return {
        root,
        begin() { empty.count = cart.count = front.count = back.count = laps[0].count = laps[1].count = 0; },
        /** Antes de `crowd.write`: braços de quem empurra, carrega ou dá a mão. */
        pose(w, other) {
            if (w.baby === 'carrinho') for (const s of [1, -1]) reach(w.h, s, s * 0.17, 1.02, AHEAD - 0.42);
            else if (w.baby === 'colo') this.cradle(w);
            if (!other) return;
            const dx = (other.lx - w.lx) / 2, dz = (other.lz - w.lz) / 2;
            if (dx * dx + dz * dz > 0.36) return;
            const c = Math.cos(w.yaw), s = Math.sin(w.yaw), small = Math.min(w.scale, other.scale);
            const side = dx * c - dz * s, ahead = dx * s + dz * c;
            reach(w.h, side > 0 ? 1 : -1, side * 0.92, (w.child ? 0.86 : 0.9) * Math.max(0.8, small * 1.05) * 0.92, ahead * 0.8 + 0.04, Math.sign(side), -1, -0.3);
        },
        /** Um braço por trás das costas do bebê, o outro na frente da barriga. */
        cradle(p) {
            const b = p.h.bones, k = p.h.object.scale.y;
            b.neck.rotation.x += 0.12; b.head.rotation.x += 0.2;
            trunk.copy(b.hips.matrix);
            const y = b.hips.position.y * k, z = b.hips.position.z * k;
            reach(p.h, 1, 0.1, y + 0.21, z + 0.23, 1, -0.7, -0.4);
            reach(p.h, -1, 0.0, y + 0.14, z + 0.31, -1, -0.7, -0.3);
        },
        /** Carrinho parado ao lado de quem segura o bebê; `x`, `z` reais. */
        park(x, y, z, yaw) {
            if (empty.count >= 6) return;
            const n = empty.count++;
            empty.setMatrixAt(n, m.makeRotationY(yaw).setPosition(x, y, z));
            for (const [mesh, dz] of [[front, 0.34], [back, -0.3]]) if (mesh.count < 16) mesh.setMatrixAt(mesh.count++, r.makeTranslation(0, WHEEL, dz).premultiply(m));
        },
        /** Depois de `crowd.write`. */
        hold(w) {
            if (w.baby === 'colo') {
                const mesh = laps[w.who & 1];
                if (mesh.count < 8) mesh.setMatrixAt(mesh.count++, m.multiplyMatrices(crowd.joints[hips].world, onLap));
            } else if (w.baby === 'carrinho' && cart.count < 10) {
                const { position: p } = w.h.object, s = Math.sin(w.yaw), c = Math.cos(w.yaw), n = cart.count++;
                m.makeRotationY(w.yaw).setPosition(p.x + s * AHEAD, p.y, p.z + c * AHEAD);
                cart.setMatrixAt(n, m);
                for (const [mesh, z] of [[front, 0.34], [back, -0.3]]) mesh.setMatrixAt(mesh.count++, r.makeRotationX(w.dir * w.x / WHEEL).setPosition(0, WHEEL, z).premultiply(m));
            }
        },
        end() {
            for (const mesh of [cart, empty, front, back, ...laps]) {
                mesh.visible = mesh.count > 0;
                if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
            }
        }
    };
}
