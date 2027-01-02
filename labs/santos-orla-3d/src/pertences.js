/**
 * O que cada pessoa leva: sorteado pelo endereço dela, sempre o mesmo.
 *
 *   mão direita   sacola de mercado, sacola de papel, coco com canudo, picolé, garrafa, celular
 *   ombro         bolsa de palha com toalha · nas costas: mochila · debaixo do braço: prancha,
 *                 bodyboard, cadeira de praia dobrada
 * Mão e braço vão para a pose do objeto antes de `crowd.write`; o objeto segue a matriz do osso depois.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { limb } from './bike.js';

const trunk = new THREE.Matrix4(), goal = new THREE.Vector3(), pole = new THREE.Vector3(), m = new THREE.Matrix4(), up = new THREE.Matrix4();
const place = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);

function bag(color, w, h, d, handle, paper) {
    // o fundo pesa: a sacola abre embaixo e franze na alça
    const g = new THREE.BoxGeometry(w, h, d, 6, 6, 4), { position } = g.attributes;
    for (let i = 0; i < position.count; i++) {
        const u = (h / 2 - position.getY(i)) / h, k = paper ? 1 : 0.52 + 0.48 * Math.sin(Math.min(1, u * 1.35) * Math.PI / 2);
        const crease = paper ? 0 : 0.008 * Math.sin(position.getX(i) * 90 + position.getY(i) * 30);
        position.setXYZ(i, position.getX(i) * k + crease, position.getY(i) - handle - h / 2, position.getZ(i) * k + crease);
    }
    g.computeVertexNormals();
    const strap = paper ? 0x9c7c4f : color;
    return [P.geo(g, color), ...[-1, 1].map((s) => P.tube([[-w * 0.24, -handle, s * d * 0.22], [-w * 0.12, -0.02, s * 0.01], [w * 0.12, -0.02, s * 0.01], [w * 0.24, -handle, s * d * 0.22]], 0.006, strap))];
}
const BUILD = {
    sacola: () => bag(0xf4f5f4, 0.3, 0.34, 0.15, 0.15),
    papel: () => [...bag(0xc39a63, 0.28, 0.32, 0.13, 0.13, true), P.box(0.1, 0.05, 0.132, 0, -0.29, 0, 0xf4efe2)],
    coco: () => [P.sphere(0.072, 0, 0, 0.055, 0x5e8a34, 1, 1.12, 1, 16, 12), P.cyl(0.036, 0.05, 0.022, 0, 0.073, 0.055, 0xf2ecd6, 12), P.cyl(0.024, 0.024, 0.004, 0, 0.085, 0.055, 0xcfc7a8, 12), P.cyl(0.0035, 0.0035, 0.15, 0.014, 0.14, 0.062, 0xe8443a, 7, 0.12)],
    picole: () => [P.box(0.044, 0.09, 0.02, 0, 0.085, 0.02, 0xe85a6e), P.cyl(0.022, 0.022, 0.02, 0, 0.13, 0.02, 0xe85a6e, 12, Math.PI / 2), P.box(0.01, 0.06, 0.004, 0, 0.012, 0.02, 0xe2c48e)],
    garrafa: () => [P.cyl(0.031, 0.031, 0.17, 0, 0.01, 0.045, 0x8fd0e4, 12), P.cyl(0.014, 0.03, 0.03, 0, 0.11, 0.045, 0x8fd0e4, 12), P.cyl(0.015, 0.015, 0.02, 0, 0.133, 0.045, 0x1f5fb0, 10), P.cyl(0.0315, 0.0315, 0.05, 0, 0.02, 0.045, 0xf2f4f4, 12)],
    celular: () => [P.box(0.073, 0.15, 0.009, 0, 0.045, 0.028, 0x14161a), P.box(0.066, 0.138, 0.002, 0, 0.045, 0.0332, 0x3f7fc4)],
    palha: () => {
        const parts = [P.geo(new THREE.CylinderGeometry(0.2, 0.15, 0.28, 18, 6).scale(1, 1, 0.5), 0xc9a565)];
        const { color, position } = parts[0].attributes;
        for (let i = 0; i < color.count; i++) { const k = 0.82 + 0.18 * Math.sin(position.getY(i) * 170 + Math.atan2(position.getX(i), position.getZ(i)) * 22); color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k); }
        parts.push(P.box(0.24, 0.1, 0.1, 0, 0.15, 0, 0x3fa7c4, 0.2, 0, 0.1), P.box(0.41, 0.02, 0.21, 0, 0.13, 0, 0xa07f45));
        for (const s of [-1, 1]) parts.push(P.tube([[-0.13, 0.12, s * 0.08], [-0.09, 0.38, s * 0.03], [0.09, 0.38, s * 0.03], [0.13, 0.12, s * 0.08]], 0.01, 0x9a7440));
        return parts;
    },
    mochila: () => [P.sphere(0.2, 0, -0.06, -0.21, 0xffffff, 0.8, 1.12, 0.5, 16, 12), P.box(0.22, 0.17, 0.06, 0, -0.14, -0.3, 0xd8d8d8), P.box(0.23, 0.012, 0.064, 0, -0.07, -0.3, 0x24262a),
        ...[-1, 1].map((s) => P.tube([[s * 0.09, 0.13, -0.15], [s * 0.105, 0.155, 0.0], [s * 0.115, 0.05, 0.115], [s * 0.14, -0.14, 0.05], [s * 0.13, -0.2, -0.12]], 0.013, 0x24262a))],
    prancha: () => {
        // 1,83 m, bico para a frente, três quilhas
        const g = new THREE.SphereGeometry(1, 30, 12), { position } = g.attributes;
        for (let i = 0; i < position.count; i++) {
            const z = position.getZ(i), w = 0.255 * Math.sqrt(Math.max(0, 1 - Math.abs(z) ** 2.6)) * (z > 0 ? 1 - 0.14 * z : 1);
            const r = Math.sqrt(Math.max(1e-6, 1 - z * z));
            position.setXYZ(i, (position.getX(i) / r) * 0.03 * Math.sqrt(Math.max(0, 1 - z ** 4)) + 0.05 * z * z * z, (position.getY(i) / r) * w, z * 0.92);
        }
        g.computeVertexNormals();
        return [P.geo(g, 0xf6f4ec), P.box(0.062, 0.022, 1.5, 0, 0, -0.05, 0xffffff), ...[-0.09, 0, 0.09].map((y) => P.box(0.1, 0.006, 0.09, -0.06, y, y ? -0.62 : -0.72, 0x202428))];
    },
    body: () => [P.box(0.055, 0.5, 0.86, 0, 0, 0, 0xffffff), P.box(0.058, 0.36, 0.14, 0, 0, 0.47, 0xffffff), P.box(0.06, 0.44, 0.1, 0, 0, -0.2, 0x202428), P.box(0.06, 0.44, 0.03, 0, 0, 0.2, 0x202428)],
    cadeira: () => [...[-0.24, 0.24].flatMap((x) => [P.tube([[0.02, x, -0.45], [0.03, x, 0.42]], 0.011, 0xd9dcde, 8), P.tube([[-0.02, x * 0.94, -0.36], [-0.03, x * 0.94, 0.36]], 0.011, 0xd9dcde, 8)]),
        ...[-0.42, 0.4].map((z) => P.tube([[0.02, -0.24, z], [0.02, 0.24, z]], 0.011, 0xd9dcde, 8)), ...Array.from({ length: 6 }, (_, k) => P.box(0.012, 0.075, 0.74, 0.012, -0.2 + k * 0.08, 0, k % 2 ? 0xf4f1e6 : 0x2468b4))]
};
const HOLD = {
    // [osso, encaixe]; `pende` fica a prumo embaixo da mão
    sacola: ['handR', place(0, -0.09, 0.01), true], papel: ['handR', place(0, -0.09, 0.01), true],
    coco: ['handR', place(0.0, -0.075, 0.0, -1.3)], picole: ['handR', place(0, -0.075, 0.0, -0.9)], garrafa: ['handR', place(0, -0.085, 0, -1.35)], celular: ['handR', place(0.01, -0.09, 0, -0.75)],
    palha: ['chest', place(-0.27, -0.24, -0.02, 0, Math.PI / 2 - 0.1, 0.05)], mochila: ['chest', place(0, 0, 0.02)],
    prancha: ['chest', place(-0.255, -0.21, 0.02, -0.06, 0.03, 0.08)], body: ['chest', place(-0.255, -0.2, 0.05, -0.05, 0.03, 0.08)], cadeira: ['chest', place(-0.25, -0.24, 0, 0.04, 0.02, 0.08)]
};
const TINT = [0xffffff, 0x2f6fb5, 0x23262c, 0xc23a3a, 0x3f7f5a, 0xd9a531, 0x6a4a8c].map((c) => new THREE.Color(c));
const ANY = new THREE.Color(1, 1, 1);

/** O que a pessoa carrega, ou null. `u`, `v`: dados 0–1 dela. */
export function belongings(u, v, place, child, running) {
    const pick = (list) => list[Math.min(list.length - 1, Math.floor(v * list.length))];
    if (child) return u < 0.12 ? 'picole' : null;
    if (running) return u < 0.22 ? 'garrafa' : null;
    if (place === 'areia') return u < 0.62 ? pick(['celular', 'coco', 'palha', 'body', 'prancha', 'cadeira', 'picole', 'garrafa']) : null;
    if (place === 'calcada') return u < 0.64 ? pick(['celular', 'celular', 'celular', 'coco', 'palha', 'palha', 'sacola', 'mochila', 'cadeira', 'prancha', 'picole', 'garrafa', 'body']) : null;
    return u < 0.6 ? pick(['celular', 'celular', 'celular', 'sacola', 'sacola', 'papel', 'mochila', 'mochila', 'garrafa', 'palha']) : null;
}

export function createBelongings(crowd, low) {
    const root = new THREE.Group();
    root.name = 'pertences';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    const sets = new Map(), max = low ? 10 : 22, reach = low ? 30 : 48;
    const bone = Object.fromEntries(['handR', 'chest'].map((n) => [n, crowd.joints.find((j) => j.bone.name === n).world]));
    const set = (name) => {
        let mesh = sets.get(name);
        if (mesh) return mesh;
        mesh = new THREE.InstancedMesh(P.merge(BUILD[name]()), mat, max);
        mesh.name = name;
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = !low;
        mesh.count = 0;
        root.add(mesh);
        sets.set(name, mesh);
        return mesh;
    };
    const arm = (h, x, y, z, px = -0.8, py = -0.8, pz = -0.4) => {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
        trunk.copy(b.hips.matrix).multiply(b.spine.matrix).multiply(b.chest.matrix);
        limb(trunk, b.armR, b.foreR, b.handR, goal.set(x, y, z).multiplyScalar(k), pole.set(px, py, pz));
    };
    return {
        root,
        begin() { for (const mesh of sets.values()) mesh.count = 0; },
        /** Antes de `crowd.write`. `sway` 0–1: ciclo do passo, para o braço não congelar. */
        pose(p, t, sway) {
            const { h, item } = p, s = h.object.scale.y, b = h.bones;
            const sip = Math.max(0, Math.sin(t * 0.55 + ((p.who >>> 0) % 17))) ** 6;       // leva à boca de vez em quando
            if (item === 'celular') {
                arm(h, -0.12, 1.16 * s, 0.33 * s);
                b.neck.rotation.x += 0.2; b.head.rotation.x += 0.26; b.head.rotation.y -= 0.12;
            } else if (item === 'coco' || item === 'picole' || item === 'garrafa') arm(h, -0.17 + 0.13 * sip, (1.06 + 0.36 * sip) * s, (0.27 - 0.07 * sip) * s);
            else if (item === 'sacola' || item === 'papel') arm(h, -0.29, 0.84 * s, 0.03 + 0.06 * sway, -0.6, -0.3, -1);
            else if (item === 'palha') arm(h, -0.16, 1.2 * s, 0.15, -1, -0.8, -0.3);
            else if (item !== 'mochila') arm(h, -0.27, 0.86 * s, 0.09, -1, -0.2, -0.6);
        },
        /** Depois de `crowd.write`. */
        hold(p, distance) {
            if (distance > reach) return;
            const mesh = set(p.item);
            if (mesh.count >= max) return;
            const [name, fit, hangs] = HOLD[p.item];
            if (hangs) {
                const e = bone[name].elements;
                up.makeRotationY(Math.atan2(e[8], e[10])).setPosition(e[12], e[13] - 0.075, e[14]);
                m.copy(up);
            } else m.multiplyMatrices(bone[name], fit);
            mesh.setColorAt(mesh.count, ['mochila', 'body'].includes(p.item) ? TINT[(p.who >>> 0) % TINT.length] : p.item === 'prancha' ? TINT[[0, 0, 5, 0, 1][(p.who >>> 0) % 5]] : ANY);
            mesh.setMatrixAt(mesh.count++, m);
        },
        end() {
            for (const mesh of sets.values()) {
                mesh.visible = mesh.count > 0;
                if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
            }
        }
    };
}
