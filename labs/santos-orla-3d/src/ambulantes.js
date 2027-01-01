/**
 * Quem vende andando pela areia: carrinho de milho e de sorvete empurrados a pé e os galões de
 * mate e de suco de abacaxi no ombro.
 *
 * São pessoas do mesmo fluxo de pedestres (`life.js`), num trilho a 9 m da linha d'água, a 0,55 a
 * 0,8 m/s. O carrinho vai 0,95 m à frente; a roda gira com o caminho (ω = v / r). Se a pessoa foge,
 * o carrinho fica onde estava. Desenho e medidas estimados a partir de fotos da orla.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { limb } from './bike.js';

const AHEAD = 0.95, WHEEL = 0.27, MAX = 6;
export const HAWKS = ['milho', 'mate', 'sorvete', 'mate'];
const trunk = new THREE.Matrix4(), goal = new THREE.Vector3(), pole = new THREE.Vector3(), m = new THREE.Matrix4(), r = new THREE.Matrix4();

/** Guarda-sol de gomos alternados. */
function shade(y, rad, a, b) {
    const parts = [P.cyl(0.013, 0.013, y - 0.7, 0, (y + 0.7) / 2, 0, 0xe8eaec, 8)];
    for (let k = 0; k < 8; k++) parts.push(P.geo(new THREE.ConeGeometry(rad, 0.3, 3, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, y, 0), k % 2 ? a : b),
        P.geo(new THREE.CylinderGeometry(rad, rad, 0.09, 3, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, y - 0.19, 0), k % 2 ? a : b));
    return parts;
}
const frame = () => [
    ...[-1, 1].flatMap((s) => [P.tube([[s * 0.24, 0.62, -0.3], [s * 0.24, 0.93, -0.5], [s * 0.24, 0.98, -0.62]], 0.014, 0xc9ced2, 8), P.box(0.03, 0.03, 0.66, s * 0.25, 0.37, 0, 0x7d8388), P.cyl(0.013, 0.013, 0.34, s * 0.22, 0.19, -0.27, 0x7d8388, 8)]),
    P.cyl(0.015, 0.015, 0.5, 0, 0.98, -0.62, 0x23262a, 10, 0, Math.PI / 2), P.cyl(0.011, 0.011, 0.74, 0, WHEEL, 0.12, 0x8d9398, 8, 0, Math.PI / 2)
];
const CARTS = {
    milho: () => [...frame(), P.box(0.6, 0.46, 0.66, 0, 0.62, 0, 0x4f9e35), P.box(0.62, 0.03, 0.68, 0, 0.86, 0, 0xd4d9dc), P.box(0.605, 0.05, 0.665, 0, 0.42, 0, 0xf0cf3b),
        // panela no fogareiro, tampa meio aberta, espigas e pratos
        P.cyl(0.17, 0.165, 0.2, -0.08, 0.975, 0.1, 0xc3c9cd, 22), P.cyl(0.176, 0.176, 0.012, -0.08, 1.078, 0.1, 0xdde1e4, 22), P.cyl(0.15, 0.15, 0.012, -0.08, 1.07, 0.1, 0xd8c56a, 20),
        ...Array.from({ length: 6 }, (_, i) => P.geo(new THREE.CapsuleGeometry(0.021, 0.12, 4, 9).rotateX(Math.PI / 2 - 0.25).rotateY(i * 1.05).translate(-0.08 + 0.07 * Math.sin(i * 1.05), 1.095, 0.1 + 0.07 * Math.cos(i * 1.05)), 0xf4c93a)),
        ...Array.from({ length: 5 }, (_, i) => P.geo(new THREE.CapsuleGeometry(0.024, 0.13, 4, 8).rotateZ(Math.PI / 2 + (i % 2) * 0.3).translate(0.1, 0.9 + Math.floor(i / 3) * 0.04, -0.27 + (i % 3) * 0.055), i % 2 ? 0x8fb552 : 0xf1cb48)),
        P.cyl(0.075, 0.075, 0.08, 0.2, 0.915, 0.2, 0xffffff, 16), P.cyl(0.028, 0.034, 0.11, 0.2, 0.93, 0.02, 0xf3e27a, 12), ...shade(2.15, 0.82, 0x3f9a45, 0xf6e05a)],
    sorvete: () => [...frame(), P.box(0.58, 0.5, 0.7, 0, 0.64, 0, 0xf7f5f0), P.box(0.585, 0.07, 0.705, 0, 0.45, 0, 0xd8407e), P.box(0.6, 0.05, 0.72, 0, 0.905, 0, 0xe9ecee),
        ...[-0.16, 0.17].map((z) => P.cyl(0.115, 0.12, 0.05, 0, 0.945, z, 0xb9c1c6, 20)), ...[-0.16, 0.17].map((z) => P.sphere(0.02, 0, 0.98, z, 0x30353a, 1, 1, 1, 10, 8)),
        ...Array.from({ length: 6 }, (_, i) => P.geo(new THREE.ConeGeometry(0.022, 0.09, 10).rotateX(Math.PI).translate(0.24, 0.98 + i * 0.022, 0.28), 0xd9a55a)), ...shade(2.1, 0.8, 0xd8407e, 0xffffff)]
};
/** Galão de inox com tampa, torneira e alça: origem no fundo. */
const drum = (band) => [P.cyl(0.13, 0.13, 0.4, 0, 0.2, 0, 0xcfd5d9, 24), P.cyl(0.133, 0.133, 0.13, 0, 0.2, 0, band, 24), P.cyl(0.09, 0.13, 0.05, 0, 0.425, 0, 0xdfe3e6, 24), P.cyl(0.06, 0.06, 0.03, 0, 0.46, 0, 0x2a2e33, 18),
    P.tube([[-0.09, 0.42, 0], [-0.07, 0.5, 0], [0.07, 0.5, 0], [0.09, 0.42, 0]], 0.009, 0x8b9196, 8), P.cyl(0.011, 0.011, 0.05, 0, 0.06, 0.15, 0x30353a, 8, Math.PI / 2), P.box(0.012, 0.035, 0.012, 0, 0.075, 0.17, 0xc8332b)];

const wheel = () => [P.geo(new THREE.TorusGeometry(WHEEL - 0.022, 0.022, 8, 26).rotateY(Math.PI / 2), 0x1c1e20), P.cyl(0.03, 0.03, 0.05, 0, 0, 0, 0x9aa1a6, 10, 0, Math.PI / 2),
    ...Array.from({ length: 7 }, (_, k) => P.box(0.005, (WHEEL - 0.03) * 2, 0.005, 0, 0, 0, 0xb9c0c5, 0, k * 0.449))];

function board(text, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.font = '900 52px Arial, sans-serif';
    g.fillText(text[0], 128, 62, 236);
    g.font = '700 27px Arial, sans-serif';
    g.fillText(text[1], 128, 102, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}

export function createHawkers(low) {
    const root = new THREE.Group();
    root.name = 'ambulantes';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    const batch = (g, n, material = mat) => {
        const mesh = new THREE.InstancedMesh(g, material, n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = !low && material === mat;
        mesh.count = 0;
        root.add(mesh);
        return mesh;
    };
    const carts = Object.fromEntries(Object.entries(CARTS).map(([k, make]) => [k, batch(P.merge(make()), MAX)]));
    const plate = (w, h, d, y) => {
        const a = new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2).translate(d, y, 0);
        return [a, new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2).translate(-d, y, 0)];
    };
    const signs = {
        milho: plate(0.62, 0.31, 0.306, 0.64).map((g) => batch(g, MAX, board(['MILHO VERDE', 'no prato · espiga'], '#f6dc3f', '#1f6b2c'))),
        sorvete: plate(0.64, 0.32, 0.297, 0.68).map((g) => batch(g, MAX, board(['SORVETE', 'picolé · geladinho'], '#ffffff', '#c62368')))
    };
    const drums = [batch(P.merge(drum(0xd9661f)), MAX), batch(P.merge(drum(0xf2c12e)), MAX)], strap = batch(P.merge([P.tube([[-0.31, 1.0, 0], [-0.17, 1.44, -0.03], [0, 1.47, -0.09], [0.17, 1.44, -0.03], [0.31, 1.0, 0]], 0.014, 0x2d3237, 8)]), MAX), wheels = batch(P.merge(wheel()), MAX * 4);
    const all = [...Object.values(carts), ...Object.values(signs).flat(), ...drums, strap, wheels];
    const reach = (h, s, x, y, z) => {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
        trunk.copy(b.hips.matrix).multiply(b.spine.matrix).multiply(b.chest.matrix);
        limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, goal.set(x, y, z).multiplyScalar(k), pole.set(s * 0.8, -0.8, -0.4));
    };
    const cart = (kind, x, y, z, yaw, roll) => {
        const mesh = carts[kind];
        if (mesh.count >= MAX) return;
        m.makeRotationY(yaw).setPosition(x, y, z);
        mesh.setMatrixAt(mesh.count++, m);
        for (const s of signs[kind]) s.setMatrixAt(s.count++, m);
        for (const s of [-1, 1]) wheels.setMatrixAt(wheels.count++, r.makeRotationX(roll).setPosition(s * 0.35, WHEEL, 0.12).premultiply(m));
    };
    return {
        root,
        begin() { for (const mesh of all) mesh.count = 0; },
        /** Antes de `crowd.write`: mãos na barra do carrinho ou na alça dos galões. */
        pose(w) {
            for (const s of [1, -1]) w.hawk === 'mate' ? reach(w.h, s, s * 0.31, 0.97, 0.02) : reach(w.h, s, s * 0.17, 0.98, AHEAD - 0.62);
        },
        hold(w) {
            const { position: p } = w.h.object, s = Math.sin(w.yaw), c = Math.cos(w.yaw), k = w.h.object.scale.y;
            if (w.hawk === 'mate') {
                if (strap.count >= MAX) return;
                m.makeRotationY(w.yaw).setPosition(p.x, p.y, p.z);
                strap.setMatrixAt(strap.count++, r.makeScale(1, k, 1).premultiply(m));
                const swing = 0.02 * Math.sin((w.phase || 0) * 6.28);
                drums.forEach((d, i) => d.setMatrixAt(d.count++, r.makeRotationX(swing * (i ? 1 : -1) * 2).setPosition(i ? 0.31 : -0.31, 0.49 * k, swing).premultiply(m)));
                return;
            }
            const at = w.left ??= {};
            Object.assign(at, { x: p.x + s * AHEAD, y: p.y, z: p.z + c * AHEAD, yaw: w.yaw, roll: (w.dir * w.x) / WHEEL });
            cart(w.hawk, at.x, at.y, at.z, at.yaw, at.roll);
        },
        /** A pessoa largou o carrinho e correu. */
        left(w) { if (w.left) cart(w.hawk, w.left.x, w.left.y, w.left.z, w.left.yaw, w.left.roll); },
        end() {
            for (const mesh of all) {
                mesh.visible = mesh.count > 0;
                if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
            }
        }
    };
}
