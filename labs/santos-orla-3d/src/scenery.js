/**
 * Tráfego da baía e do canal do porto, em posição real (x = s − S0, z = n − N0):
 *   - navios fundeados ao largo. O fundeadouro real fica a ~10 km da praia (inventário),
 *     além do alcance da câmera: aqui eles ficam de 2,4 a 4,7 km, na névoa (ESTIMATIVA);
 *   - um porta-contêineres entrando e um graneleiro saindo pelo canal do porto, entre a
 *     Ponta da Praia e a Ilha de Santo Amaro. A rota passa pelo meio do canal medido no
 *     mapa (cais de Santos em z ≈ 10–70, costa do Guarujá em z ≈ 400–560); velocidade de
 *     5,5 m/s (≈ 11 nós) é estimativa;
 *   - veleiros na enseada, de 150 a 700 m da arrebentação;
 *   - balsa Santos–Guarujá: sai da gaveta entre os dois píeres do terminal (REAL.piers,
 *     "Terminal de Balsas") e encosta no atracadouro que a costa do mapa mostra em Vicente
 *     de Carvalho, 378 m adiante. Uma segunda balsa fica atracada na gaveta ao lado. Casco de
 *     13,2 × 44 m com duas filas de carros: proporção da FB-18 (32 veículos), medidas
 *     ESTIMADAS. Ciclo de 190 s: 76 s de travessia (5 m/s), 19 s atracada em cada margem.
 *     A balsa espera na margem enquanto um navio cruza a rota.
 * Relevo, ilhas e a costa do Guarujá ficam em hills.js. As aves são de life.js.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, paint, smoothstep } from '../../shared/gfx/core.js';
import { lit } from './batch.js';
import { P } from './props.js';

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

/** Rota do canal do porto, do largo até o cais além da balsa (pontos do mundo [x, z]). */
const CHANNEL = [[300, 4300], [1500, 1700], [2230, 540], [2640, 250], [3300, 245], [4200, 215], [4900, 40], [5800, -190], [7200, -670]];
const FERRY_A = { x: 3858, z: 54 };
const FERRY_B = { x: 3878, z: 431 };
const FERRY_CYCLE = 190;

/** Balsa de travessia: casco simétrico com rampa nas duas pontas, cabine elevada e carros. */
function ferryParts() {
    const rnd = seeded(0x1a4d);
    const parts = [
        P.box(13.2, 1.8, 44, 0, 0.3, 0, 0xf3f0e8),
        P.box(13.6, 1.5, 44.6, 0, -0.95, 0, 0x164a84),
        P.box(13.5, 0.32, 44.4, 0, 1.25, 0, 0x1e7a68),
        // rampas de embarque nas duas pontas
        P.box(11.4, 0.18, 3.2, 0, 1.15, 23.4, 0x5c6268, 0, -0.18),
        P.box(11.4, 0.18, 3.2, 0, 1.15, -23.4, 0x5c6268, 0, 0.18),
        // convés superior e cabine de comando central
        P.box(13.2, 0.26, 36, 0, 5.2, 0, 0xf3f0e8),
        P.box(4.4, 2.6, 6.4, 0, 6.6, 0, 0xf3f0e8),
        P.box(4.5, 0.9, 0.22, 0, 7.0, 3.25, 0x182834),
        P.box(4.5, 0.9, 0.22, 0, 7.0, -3.25, 0x182834),
        P.box(0.22, 0.9, 6.2, 2.22, 7.0, 0, 0x182834),
        P.box(0.22, 0.9, 6.2, -2.22, 7.0, 0, 0x182834),
        P.box(1.9, 2.2, 2.0, 0, 9.0, -1.1, 0x1e7a68),
        P.cyl(0.08, 0.1, 3.4, 0, 10.6, 0.6, 0xd8dde0, 6)
    ];
    for (const s of [-1, 1]) {
        parts.push(P.box(0.9, 1.1, 38, s * 6.1, 1.85, 0, 0xf3f0e8));
        for (let k = -3; k <= 3; k++) parts.push(P.cyl(0.14, 0.14, 3.6, s * 6.1, 3.35, k * 5.4, 0xd8d8d8, 6));
    }
    const CAR = [0xb23a2e, 0xe4e4e2, 0x283a4c, 0x8a8f96, 0x1f6a78, 0xf4f4f2];
    for (let r = 0; r < 2; r++) for (let k = -4; k <= 4; k++) {
        if (rnd() < 0.2) continue;
        const cx = -2.6 + r * 5.2;
        const cz = k * 4.6;
        parts.push(P.box(1.78, 0.72, 4.1, cx, 1.66, cz, rnd.pick(CAR)), P.box(1.52, 0.56, 2.2, cx, 2.24, cz - 0.15, 0x1c2832));
    }
    parts.push(lit(P.box(10, 0.1, 30, 0, 5.02, 0, 0xfff0d0), 6), lit(P.sphere(0.26, 0, 12.3, 0.6, 0xfff0d0), 12));
    return parts;
}

/**
 * @param {object} quality
 * @param {import('./batch.js').StaticBatch} [batch] lote estático: empresta o material à balsa
 */
export function createScenery(quality, batch) {
    const root = new THREE.Group();
    root.name = 'scenery';

    // ---------- navios: fundeados ao largo e em trânsito no canal ----------
    const shipMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.28, envMapIntensity: 1.0 });
    const rnd = seeded(5150);
    const lane = new THREE.CatmullRomCurve3(CHANNEL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const laneLength = lane.getLength();
    const fleet = [];
    const transit = [];
    const classes = [cargoShip('container', 3), cargoShip('bulk', 8)];
    const perClass = Math.ceil(quality.ships / 2);
    classes.forEach((cls, ci) => {
        const mesh = new THREE.InstancedMesh(cls.geometry, shipMat, perClass + 1);
        mesh.frustumCulled = false;
        for (let i = 0; i < perClass; i++) {
            fleet.push({
                mesh, index: i, cls,
                x: -3500 + ((i + rnd() * 0.7 + ci * 0.5) / perClass) * 5200,
                z: 2400 + rnd() * 2300,
                // fundeado: a proa aponta para o vento e a corrente, com pouca variação
                yaw: 0.9 + (rnd() - 0.5) * 0.6, phase: rnd() * 6
            });
        }
        // o contêiner entra (u cresce) e começa perto da Ponta da Praia; o graneleiro sai
        const ship = { mesh, index: perClass, cls, x: 0, z: 0, yaw: 0, phase: 1 + ci, dir: ci ? -1 : 1, u: ci ? 0.78 : 0.3 };
        fleet.push(ship);
        transit.push(ship);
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
    // ficam ao largo, fora do quadrado da sombra: projetar custaria uma chamada à toa por quadro
    sails.castShadow = false;
    const boats = [];
    for (let i = 0; i < sailCount; i++) {
        boats.push({
            x: -2600 + rnd() * 4100, z: 440 + rnd() * 520,
            yaw: rnd() * Math.PI * 2, speed: 1.2 + rnd() * 1.6, turn: (rnd() - 0.5) * 0.02, phase: rnd() * 6
        });
    }
    root.add(sails);

    // ---------- balsas ----------
    let ferry = null;
    const ferryYaw = Math.atan2(FERRY_B.x - FERRY_A.x, FERRY_B.z - FERRY_A.z);
    if (batch) {
        ferry = batch.solid(ferryParts());
        ferry.name = 'balsa';
        const docked = new THREE.Mesh(ferry.geometry, ferry.material);
        docked.name = 'balsaAtracada';
        docked.castShadow = docked.receiveShadow = true;
        docked.position.set(3879, 0.9, 50);
        docked.rotation.y = 0.16;
        root.add(ferry, docked);
        ferry.userData.docked = docked;
    }
    let ferryClock = 0;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pose = {};
    const v = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    function update(t, dt, { ocean, night, focus, camera }) {
        let lead = null;
        let near = 1e9;
        let crossing = false;
        for (const s of fleet) {
            if (s.dir) {
                s.u = (((s.u + (s.dir * 5.5 * dt) / laneLength) % 1) + 1) % 1;
                lane.getPointAt(s.u, v);
                lane.getTangentAt(s.u, tan);
                s.x = v.x;
                s.z = v.z;
                s.yaw = Math.atan2(tan.x * s.dir, tan.z * s.dir);
                const d = Math.hypot(s.x - focus.x, s.z - focus.z);
                if (d < near) {
                    near = d;
                    lead = s;
                }
                if (Math.abs(s.x - FERRY_A.x) < 420 && s.z < 700) crossing = true;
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
        // esteira de Kelvin a partir da proa do navio em trânsito mais próximo de quem olha
        if (lead) {
            const half = lead.cls.L / 2;
            ocean.setWake(0, lead.x + Math.sin(lead.yaw) * half, lead.z + Math.cos(lead.yaw) * half, lead.yaw, 0.42, 17, 235);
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
            if (b.z < 420 || b.z > 980 || b.x < -2700 || b.x > 1600) b.yaw += Math.PI * 0.6 * dt;
            ocean.floatAt(b.x, b.z, t, b.yaw, 3.5, 1.2, pose);
            const heel = Math.sin(b.yaw - 0.45) * (0.13 + 0.03 * Math.sin(t * 0.7 + b.phase));
            e.set(pose.pitch, b.yaw, heel + pose.roll * 0.8, 'YXZ');
            q.setFromEuler(e);
            v.set(b.x, pose.y, b.z);
            m.compose(v, q, one);
            sails.setMatrixAt(i, m);
        });
        sails.instanceMatrix.needsUpdate = true;

        if (ferry) {
            // o relógio da balsa para na margem enquanto um navio cruza a rota
            const cyc = (ferryClock / FERRY_CYCLE) % 1;
            const docked = cyc >= 0.9 || (cyc >= 0.4 && cyc < 0.5);
            if (!(docked && crossing)) ferryClock += dt;
            let k = 0;
            let moving = 0;
            let forward = 1;
            if (cyc < 0.4) { k = cyc / 0.4; moving = Math.sin(k * Math.PI); }
            else if (cyc < 0.5) k = 1;
            else if (cyc < 0.9) { k = 1 - (cyc - 0.5) / 0.4; moving = Math.sin((1 - k) * Math.PI); forward = -1; }
            const s = smoothstep(0, 1, k);
            const fx = FERRY_A.x + (FERRY_B.x - FERRY_A.x) * s;
            const fz = FERRY_A.z + (FERRY_B.z - FERRY_A.z) * s;
            ferry.position.set(fx, 0.9 + Math.sin(t * 0.8) * 0.06, fz);
            ferry.rotation.y = ferryYaw;
            // a mais de 2,6 km as balsas (casco de ~50 m) não passam de um ou dois pixels:
            // saem da cena; o alcance cresce com a altura da câmera (drone)
            ferry.visible = ferry.userData.docked.visible = Math.abs(camera.position.x - FERRY_A.x) < 2600 + 8 * camera.position.y;
            ocean.setWake(1, fx, fz, forward > 0 ? ferryYaw : ferryYaw + Math.PI, moving * 0.34, 7.2, 58);
        }
    }

    return { root, update, fleet };
}
