/**
 * mooring — amarras e prancha de desembarque do Kasato (D05: cabos passados às 9h30).
 *
 * Cada cabo é um tubo com o ponto de cima preso ao navio (sobe e desce com ele) e o de baixo no
 * cabeço. A curva é a parábola da catenária rasa: y(u) = reta − 4·f·u·(1 − u), com flecha
 *   f = mín(1,1; 0,045·L) m, mais frouxa enquanto o navio ainda chega.
 * O primeiro cabo de proa voa do castelo ao cais em 1,4 s, como a retinida lançada à mão.
 */
import * as THREE from 'three';
import { smoothstep, lerp } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, box, bar, P } from './kit.js';

const Y = LAYOUT.quayY;
const SEG = 16;
const SIDES = 5;

/** ship: ponto no navio; z: cabeço (múltiplo da malha de 18 m); at: quando o cabo chega ao cais. */
const LINES = [
    { ship: [3.0, 7.9, 55.5], z: 81, at: 103.4 }, { ship: [4.9, 7.6, 50], z: 63, at: 105.6 },
    { ship: [4.6, 6.7, -56.5], z: -81, at: 108.5 }, { ship: [5.6, 6.5, -52], z: -63, at: 109.2 }
];

function rope(n) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (SEG + 1) * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * (SEG + 1) * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * (SEG + 1) * SIDES * 3).fill(0.42), 3));
    const c = g.attributes.color;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, 0.36, 0.27, 0.15);
    const idx = [];
    for (let k = 0; k < n; k++) for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) {
        const o = k * (SEG + 1) * SIDES;
        const a = o + i * SIDES + j;
        const b = o + i * SIDES + ((j + 1) % SIDES);
        idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 140);
    return g;
}

/** Prancha de 1,15 m com sarrafos, balaústres e corda de mão; origem no pé, sobe para +Z. */
function gangway(mats, len) {
    const bt = new Batch(mats);
    bt.add('wood', box(1.15, 0.07, len, 0, 0, len / 2), 0xd8bc8c, 1.2);
    for (const s of [-1, 1]) {
        bt.add('wood', box(0.07, 0.16, len, s * 0.55, -0.06, len / 2), 0xb0905e, 1.2);
        const pts = [];
        for (let i = 0; i <= 6; i++) {
            const z = 0.25 + (i / 6) * (len - 0.5);
            bt.add('paint', bar(P(s * 0.56, 0, z), P(s * 0.6, 1.02, z), 0.02, 6), 0xe8e4da);
            pts.push(P(s * 0.6, 1.02, z));
        }
        for (let i = 0; i < 6; i++) {
            const mid = pts[i].clone().lerp(pts[i + 1], 0.5);
            mid.y -= 0.07;
            bt.add('rope', bar(pts[i], mid, 0.016, 5), 0xc8b88a);
            bt.add('rope', bar(mid, pts[i + 1], 0.016, 5), 0xc8b88a);
        }
    }
    for (let z = 0.35; z < len - 0.2; z += 0.42) bt.add('wood', box(1.06, 0.035, 0.05, 0, 0.07, z), 0x9a7c54, 1.2);
    return bt.build(null, { name: 'prancha' });
}

export function createMoorings(ctx, kasato) {
    const { scene, mats } = ctx;
    const geo = rope(LINES.length);
    const mesh = new THREE.Mesh(geo, mats.rope);
    mesh.name = 'amarras';
    mesh.castShadow = true;
    scene.add(mesh);
    const base = LAYOUT.quayZ0 + 9;
    const lines = LINES.map((l) => ({ ...l, bollard: P(0.85, Y + 0.86, base + Math.round((l.z - base) / 18) * 18) }));
    // voltas do cabo nos cabeços
    const turns = lines.map((l) => {
        const bt = new Batch(mats);
        for (let i = 0; i < 3; i++) bt.add('rope', new THREE.TorusGeometry(0.29, 0.042, 6, 20).rotateX(Math.PI / 2 + 0.05 * (i - 1)).translate(l.bollard.x, l.bollard.y - 0.08 - i * 0.082, l.bollard.z), i === 2 ? 0x8a7650 : 0xb2a17b);
        const g = bt.build(null, { name: 'volta' });
        scene.add(g);
        return g;
    });

    const foot = P(2.6, Y + 0.05, -45);
    const top = P(-0.75, 5.75, -36.4);
    const len = foot.distanceTo(top) + 0.5;
    const board = gangway(mats, len);
    board.position.copy(foot);
    board.rotation.order = 'YXZ';
    board.rotation.y = Math.atan2(top.x - foot.x, top.z - foot.z);
    scene.add(board);
    const tilt = -Math.asin((top.y - foot.y) / foot.distanceTo(top));

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const p = new THREE.Vector3();
    const d = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    return {
        /** pé e topo da prancha, para quem passa por ela */
        gangway: { foot, top },
        update(t) {
            const pos = geo.attributes.position;
            const nor = geo.attributes.normal;
            let n = 0;
            mesh.visible = !!kasato && t > lines[0].at;
            lines.forEach((l, k) => {
                const thrown = smoothstep(l.at, l.at + 1.4, t);
                turns[k].visible = t > l.at + 2.2;
                if (!mesh.visible) return;
                a.fromArray(l.ship).applyMatrix4(kasato.group.matrixWorld);
                // o chicote sobe em arco e cai no cabeço
                b.lerpVectors(a, l.bollard, thrown);
                b.y += Math.sin(thrown * Math.PI) * 2.4;
                const L = a.distanceTo(b);
                const sag = Math.min(1.1, L * 0.045) * (1 + 1.4 * (1 - smoothstep(l.at + 2, 113, t)));
                const r = t > l.at ? 0.045 : 0;
                for (let i = 0; i <= SEG; i++) {
                    const u = i / SEG;
                    p.lerpVectors(a, b, u);
                    p.y = Math.max(p.y - 4 * sag * u * (1 - u), u > 0.85 ? Y : -5);
                    d.subVectors(b, a);
                    d.y -= 4 * sag * (1 - 2 * u);
                    side.set(d.z, 0, -d.x).normalize();
                    up.crossVectors(side, d).normalize().negate();
                    for (let j = 0; j < SIDES; j++) {
                        const h = (j / SIDES) * Math.PI * 2;
                        const c = Math.cos(h);
                        const s = Math.sin(h);
                        const nx = side.x * c + up.x * s;
                        const ny = side.y * c + up.y * s;
                        const nz = side.z * c + up.z * s;
                        pos.setXYZ(n, p.x + nx * r, p.y + ny * r, p.z + nz * r);
                        nor.setXYZ(n++, nx, ny, nz);
                    }
                }
            });
            pos.needsUpdate = nor.needsUpdate = true;
            // a prancha desce do turco do navio e assenta na borda entre 113,5 e 119 s
            board.visible = t >= 110;
            const k = smoothstep(113.5, 119, t);
            board.rotation.x = lerp(-1.32, tilt, k) + Math.sin(t * 2.1) * 0.02 * (1 - k);
        }
    };
}
