/**
 * Cenário costeiro e marítimo: o relevo da baía (hills.js) e o tráfego na barra
 * (porta-contêineres, graneleiros e veleiros).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, paint, smoothstep } from '../../shared/gfx/core.js';
import { createHills } from './hills.js';

/** Casco indexado de cargueiro com faixa de linha d'água e bulbo de proa sutil. */
function shipHull(L, beam, depth, draft) {
    const st = 16;
    const seg = 12;
    const pos = [];
    const col = [];
    const idx = [];
    for (let i = 0; i <= st; i++) {
        const t = i / st;
        const z = (t - 0.5) * L;
        const fore = smoothstep(1.0, 0.70, t);
        const aft = smoothstep(0.0, 0.13, t);
        const half = (beam / 2) * Math.min(1, 0.54 + 0.46 * aft) * (0.05 + 0.95 * Math.pow(fore, 0.74));
        const sheer = depth + (t > 0.84 ? (t - 0.84) * 21 : 0) + (t < 0.1 ? (0.1 - t) * 9 : 0);
        for (let s = 0; s <= seg; s++) {
            const a = (s / seg) * Math.PI;
            const cx = Math.cos(a);
            const sx = Math.sin(a);
            const xx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.45) * half;
            const yy = -draft + (1 - Math.pow(sx, 0.4)) * (sheer + draft);
            pos.push(xx, yy, z);
            // Obra viva vermelha anti-incrustante, faixa branca na linha d'água e costado azul-marinho escuro
            if (yy < 0.95) col.push(0.46, 0.12, 0.09);
            else if (yy < 1.55) col.push(0.86, 0.86, 0.84);
            else col.push(0.08, 0.11, 0.15);
        }
    }
    const row = seg + 1;
    for (let i = 0; i < st; i++) {
        for (let s = 0; s < seg; s++) {
            const a = i * row + s;
            idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

const cbox = (w, h, d, x, y, z, color) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y + h / 2, z);
    g.deleteAttribute('uv');
    return paint(g, color);
};

function cargoShip(kind, seed) {
    const rnd = seeded(seed);
    const L = kind === 'container' ? 230 : 190;
    const beam = kind === 'container' ? 32 : 30;
    const depth = kind === 'container' ? 9 : 7.5;
    const parts = [shipHull(L, beam, depth, 6)];
    parts.push(cbox(beam * 0.92, 0.45, L * 0.86, 0, depth - 0.2, -L * 0.02, 0x4f2c22));
    const hz = -L * 0.36;
    parts.push(cbox(beam * 0.8, 9, 16, 0, depth, hz, 0xefece4));
    parts.push(cbox(beam * 0.66, 6, 13, 0, depth + 9, hz, 0xf6f3ec));
    parts.push(cbox(beam * 1.0, 2.7, 8, 0, depth + 15, hz + 1.5, 0xf6f3ec));
    parts.push(cbox(beam * 0.84, 1.1, 0.35, 0, depth + 16, hz + 5.6, 0x162430));
    parts.push(cbox(4.6, 8.2, 6, 0, depth + 15, hz - 8, kind === 'container' ? 0x1d4f8a : 0xc48828));
    parts.push(cbox(4.7, 1.2, 6.1, 0, depth + 22, hz - 8, 0x1c1e22));
    parts.push(cbox(0.45, 12, 0.45, 0, depth + 17.7, hz + 1, 0xd8d8d8));
    if (kind === 'container') {
        const cols = [0xb53b2e, 0x285b9a, 0x3b8450, 0xd99829, 0x7c848c, 0x1d6876, 0xc7c2b8, 0x8c3b2b];
        // Pilhas agrupadas por coluna (reduz vértices em 65 % mantendo silhueta e cores por fiada)
        for (let bay = 0; bay < 11; bay++) {
            const z = -L * 0.24 + bay * 14.5;
            const taper = z > L * 0.3 ? 0.7 : 1;
            const rows = Math.floor(8 * taper);
            for (let r = 0; r < rows; r++) {
                const tiers = 2 + Math.floor(rnd() * 4);
                for (let t = 0; t < tiers; t++) {
                    parts.push(cbox(2.48, 2.68, 12.3, (r - (rows - 1) / 2) * 2.78, depth + 0.28 + t * 2.72, z, rnd.pick(cols)));
                }
            }
        }
    } else {
        for (let h = 0; h < 5; h++) {
            const z = -L * 0.22 + h * 24;
            parts.push(cbox(beam * 0.64, 1.6, 17, 0, depth + 0.2, z, 0x8f432d));
            if (h < 4) {
                parts.push(cbox(1.5, 15, 1.5, 0, depth + 0.2, z + 12, 0xe4bf38));
                parts.push(cbox(0.95, 0.95, 15, 0, depth + 13.6, z + 5, 0xe4bf38));
            }
        }
    }
    parts.push(cbox(0.55, 9, 0.55, 0, depth + 3, L * 0.44, 0xd8d8d8));
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return { geometry: merged, L, beam, depth };
}

function sailboat() {
    const parts = [];
    const hull = shipHull(9.4, 2.85, 1.05, 0.6);
    const col = hull.attributes.color;
    for (let i = 0; i < col.count; i++) {
        const y = hull.attributes.position.getY(i);
        if (y < 0.15) col.setXYZ(i, 0.14, 0.26, 0.42);
        else col.setXYZ(i, 0.95, 0.95, 0.93);
    }
    parts.push(hull);
    parts.push(cbox(1.5, 0.55, 3.1, 0, 1.0, -0.5, 0xebe8e0));
    parts.push(cbox(1.1, 0.22, 1.6, 0, 1.32, -0.2, 0x223648));
    parts.push(cbox(0.09, 11.4, 0.09, 0, 1.0, 0.6, 0xd0d4d8));
    const sail = (pts, color) => {
        const g = new THREE.BufferGeometry();
        const v = [];
        for (const pt of pts) v.push(...pt);
        g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        g.setIndex([0, 1, 2, 0, 2, 1]);
        g.computeVertexNormals();
        return paint(g, color);
    };
    // Velas levemente abauladas pelo vento
    parts.push(sail([[0.12, 1.6, 0.52], [0.52, 1.72, -3.65], [0.08, 11.8, 0.56]], 0xfbfaf5));
    parts.push(sail([[0.0, 1.32, 4.35], [-0.52, 1.5, 0.82], [0.05, 10.4, 0.7]], 0xf4f1e8));
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

export function createScenery(quality) {
    const root = new THREE.Group();
    root.name = 'scenery';
    root.add(createHills(quality));

    // ---------- navios fundeados na barra ----------
    const shipMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.28, envMapIntensity: 1.0 });
    const rnd = seeded(5150);
    const fleet = [];
    const classes = [cargoShip('container', 3), cargoShip('bulk', 8)];
    const perClass = Math.ceil(quality.ships / 2);
    classes.forEach((cls, ci) => {
        const mesh = new THREE.InstancedMesh(cls.geometry, shipMat, perClass + (ci === 0 ? 1 : 0));
        mesh.frustumCulled = false;
        for (let i = 0; i < perClass; i++) {
            fleet.push({
                mesh, index: i, cls,
                x: (rnd() - 0.5) * 3600 + (ci ? 180 : -120),
                z: 900 + rnd() * 2300,
                yaw: Math.PI * (0.35 + rnd() * 0.5) * rnd.sign(),
                speed: 0, phase: rnd() * 6
            });
        }
        if (ci === 0) {
            fleet.push({ mesh, index: perClass, cls, x: 428, z: 900, yaw: Math.PI, speed: 4.2, phase: 1, transit: true });
        }
        root.add(mesh);
    });

    const lamp = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1.4, 6, 5),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.1) }),
        fleet.length * 3
    );
    lamp.frustumCulled = false;
    lamp.visible = false;
    root.add(lamp);

    // ---------- veleiros ----------
    const sailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    const sailCount = quality.id === 'low' ? 4 : 9;
    const sails = new THREE.InstancedMesh(sailboat(), sailMat, sailCount);
    sails.frustumCulled = false;
    sails.castShadow = true;
    const boats = [];
    for (let i = 0; i < sailCount; i++) {
        boats.push({
            x: -300 + rnd() * 700, z: 230 + rnd() * 380,
            yaw: rnd() * Math.PI * 2, speed: 1.2 + rnd() * 1.6, turn: (rnd() - 0.5) * 0.02, phase: rnd() * 6
        });
    }
    root.add(sails);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pose = {};
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    function update(t, dt, ocean, night) {
        for (const s of fleet) {
            if (s.transit) {
                s.z -= s.speed * dt;
                if (s.z < -520) s.z = 1500;
            }
            const roll = Math.sin(t * 0.35 + s.phase) * 0.012;
            const pitch = Math.sin(t * 0.27 + s.phase * 1.7) * 0.006;
            e.set(pitch, s.yaw, roll, 'YXZ');
            q.setFromEuler(e);
            v.set(s.x, Math.sin(t * 0.4 + s.phase) * 0.25, s.z);
            m.compose(v, q, one);
            s.mesh.setMatrixAt(s.index, m);
            s.mesh.instanceMatrix.needsUpdate = true;
        }
        lamp.visible = night > 0.3;
        if (lamp.visible) {
            let li = 0;
            for (const s of fleet) {
                const fx = Math.sin(s.yaw);
                const fz = Math.cos(s.yaw);
                const L = s.cls.L;
                for (const [along, h] of [[-0.36, s.cls.depth + 22], [0.44, s.cls.depth + 13], [-0.36, s.cls.depth + 12]]) {
                    v.set(s.x + fx * along * L, h, s.z + fz * along * L);
                    m.compose(v, q.identity(), one);
                    lamp.setMatrixAt(li++, m);
                }
            }
            lamp.instanceMatrix.needsUpdate = true;
        }
        boats.forEach((b, i) => {
            b.yaw += b.turn * dt * 6;
            b.x += Math.sin(b.yaw) * b.speed * dt;
            b.z += Math.cos(b.yaw) * b.speed * dt;
            if (b.z < 205 || b.z > 640 || b.x < -360 || b.x > 420) b.yaw += Math.PI * 0.6 * dt;
            ocean.floatAt(b.x, b.z, t, b.yaw, 3.5, 1.2, pose);
            const heel = Math.sin(b.yaw - 0.45) * (0.13 + 0.03 * Math.sin(t * 0.7 + b.phase));
            e.set(pose.pitch, b.yaw, heel + pose.roll * 0.8, 'YXZ');
            q.setFromEuler(e);
            v.set(b.x, pose.y, b.z);
            m.compose(v, q, one);
            sails.setMatrixAt(i, m);
        });
        sails.instanceMatrix.needsUpdate = true;
        return fleet.find((s) => s.transit);
    }

    return { root, update, fleet };
}
