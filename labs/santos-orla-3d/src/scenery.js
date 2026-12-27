/**
 * Tráfego da baía e do canal do porto, em posição real (x = s − S0, z = n − N0):
 *   - navios fundeados ao largo. O fundeadouro real fica a ~10 km da praia (inventário),
 *     além do alcance da câmera: aqui eles ficam de 2,4 a 4,7 km, na névoa (ESTIMATIVA);
 *   - pelo canal do porto, entre a Ponta da Praia e a Ilha de Santo Amaro, um porta-contêineres
 *     entra com dois rebocadores e a lancha da praticagem, um graneleiro sai carregado e um
 *     cruzeiro sai atrás. A rota passa pelo meio do canal medido no mapa (cais de Santos em
 *     z ≈ 10–70, costa do Guarujá em z ≈ 400–560); velocidade de 5,5 m/s (≈ 11 nós) é estimativa.
 *     Malha dos navios em navios.js: a de perto até 1,9 km, a simples dali em diante;
 *   - veleiros na enseada, de 150 a 700 m da arrebentação;
 *   - balsa Santos–Guarujá: sai da gaveta entre os dois píeres do terminal (REAL.piers,
 *     "Terminal de Balsas") e encosta no atracadouro que a costa do mapa mostra em Vicente
 *     de Carvalho, 378 m adiante. Uma segunda balsa fica atracada na gaveta ao lado. Casco nas
 *     medidas da FB-18 (48 × 15 m). Ciclo de 190 s: 76 s de travessia (5 m/s), 19 s atracada em cada margem.
 *     A balsa espera na margem enquanto um navio cruza a rota.
 * Relevo, ilhas e a costa do Guarujá ficam em hills.js. As aves são de life.js.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, paint, smoothstep } from '../../shared/gfx/core.js';
import { CAR_KINDS, carBody, carMaterial } from './cars.js';
import { FERRY_SLOTS, ferryGeometry, launchGeometry, pilotGeometry, shipClasses, shipMaterial, tugGeometry } from './navios.js';

/** Casco indexado do veleiro. */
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

/** Distância (m) em que o navio troca a malha detalhada pela simples. */
const NEAR = 1900;
const PAINT = [0xb23a2e, 0xe4e4e2, 0x283a4c, 0x8a8f96, 0x1f6a78, 0xf4f4f2, 0x1b1d20, 0xc9ccd0];

/** @param {object} quality */
export function createScenery(quality) {
    const root = new THREE.Group();
    root.name = 'scenery';

    // ---------- navios: fundeados ao largo e em trânsito no canal ----------
    const shipMat = shipMaterial(quality.id === 'low');
    const rnd = seeded(5150);
    const lane = new THREE.CatmullRomCurve3(CHANNEL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const laneLength = lane.getLength();
    const fleet = [];
    const transit = [];
    const classes = shipClasses();
    const [container, bulk, cruise, tanker] = classes;
    // [classe, fundeados, sentido no canal (0 = não passa), posição inicial na rota]
    const third = Math.max(1, Math.round(quality.ships / 3));
    const PLAN = [[container, third, 1, 0.3], [bulk, quality.ships - 2 * third + 1, -1, 0.8], [cruise, 0, -1, 0.44], [tanker, third, 0, 0]];
    let berth = 0;
    const berths = quality.ships + 1;
    for (const [cls, moored, dir, u] of PLAN) {
        const total = moored + (dir ? 1 : 0);
        cls.meshes = [cls.near, cls.far].map((geometry, k) => {
            const mesh = new THREE.InstancedMesh(geometry, shipMat, total);
            mesh.name = `${cls.name}${k ? '-longe' : ''}`;
            mesh.frustumCulled = false;
            mesh.count = 0;
            root.add(mesh);
            return mesh;
        });
        for (let i = 0; i < moored; i++, berth++) {
            fleet.push({
                cls,
                x: -3500 + ((((berth * 5) % berths) + rnd() * 0.7) / berths) * 5400,
                z: 2400 + rnd() * 2300,
                // fundeado: a proa aponta para o vento e a corrente, com pouca variação
                yaw: 0.9 + (rnd() - 0.5) * 0.6, phase: rnd() * 6,
                // à espera de carga, o graneleiro boia alto e mostra o fundo vermelho
                lift: cls.ballast
            });
        }
        if (dir) {
            const ship = { cls, x: 0, z: 0, yaw: 0, phase: 1 + u * 7, dir, u, lift: 0 };
            fleet.push(ship);
            transit.push(ship);
        }
    }

    // rebocadores e praticagem acompanham o porta-contêineres: [ao longo, para o lado] em metros
    const lead = transit[0];
    const tugs = new THREE.InstancedMesh(tugGeometry(), shipMat, 2);
    const pilot = new THREE.Mesh(pilotGeometry(), shipMat);
    tugs.name = 'rebocadores';
    pilot.name = 'praticagem';
    tugs.frustumCulled = false;
    root.add(tugs, pilot);
    // lancha da travessia para a Ilha das Palmas, encostada na Ponte Edgard Perdigão (palmas.js: BOAT.shore)
    const launch = new THREE.Mesh(launchGeometry(), shipMat);
    launch.name = 'lanchaDaIlha';
    launch.position.set(2799, 0, 43.3);
    launch.rotation.y = Math.PI / 2;
    root.add(launch);
    const ESCORT = [[96, 46], [-118, -44], [18, 62]];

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
    const ferryYaw = Math.atan2(FERRY_B.x - FERRY_A.x, FERRY_B.z - FERRY_A.z);
    const ferryHull = ferryGeometry();
    const ferry = new THREE.Mesh(ferryHull, shipMat);
    const docked = new THREE.Mesh(ferryHull, shipMat);
    ferry.name = 'balsa';
    docked.name = 'balsaAtracada';
    for (const mesh of [ferry, docked]) {
        mesh.castShadow = mesh.receiveShadow = true;
        root.add(mesh);
    }
    docked.position.set(3879, 0, 50);
    docked.rotation.y = 0.16;
    // carros da avenida nas vagas do convés
    const carPaint = carMaterial();
    const lots = CAR_KINDS.slice(0, 3).map((kind, k) => FERRY_SLOTS.filter((_, i) => i % 3 === k && (i * 7) % 11 > 1));
    for (const [mesh, share] of [[ferry, 1], [docked, 0.5]]) lots.forEach((slots, k) => {
        const list = slots.slice(0, Math.ceil(slots.length * share));
        const g = carBody(CAR_KINDS[k]).geometry;
        g.setAttribute('aCrew', new THREE.InstancedBufferAttribute(Float32Array.from(list, () => 0.1 + rnd() * 0.9), 1));
        const cars = new THREE.InstancedMesh(g, carPaint, list.length);
        list.forEach(([x, y, z], i) => {
            cars.setMatrixAt(i, new THREE.Matrix4().makeRotationY((rnd() - 0.5) * 0.03).setPosition(x, y, z + (rnd() - 0.5) * 0.3));
            cars.setColorAt(i, new THREE.Color(rnd.pick(PAINT)));
        });
        cars.frustumCulled = false;
        mesh.add(cars);
    });
    let ferryClock = 0;

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pose = {};
    const v = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    function update(t, dt, { ocean, night, focus, camera }) {
        let first = null;
        let near = 1e9;
        let crossing = false;
        for (const cls of classes) for (const mesh of cls.meshes) mesh.count = 0;
        for (const s of fleet) {
            if (s.dir) {
                s.u = (((s.u + (s.dir * 5.5 * dt) / laneLength) % 1) + 1) % 1;
                lane.getPointAt(s.u, v);
                lane.getTangentAt(s.u, tan);
                s.yaw = Math.atan2(tan.x * s.dir, tan.z * s.dir);
                // mão dupla: cada um segue pela direita do próprio rumo
                s.x = v.x - Math.cos(s.yaw) * 34;
                s.z = v.z + Math.sin(s.yaw) * 34;
                const d = Math.hypot(s.x - focus.x, s.z - focus.z);
                if (d < near) {
                    near = d;
                    first = s;
                }
                if (Math.abs(s.x - FERRY_A.x) < 420 && s.z < 700) crossing = true;
            }
            const roll = Math.sin(t * 0.35 + s.phase) * 0.009;
            const pitch = Math.sin(t * 0.27 + s.phase * 1.7) * 0.004;
            e.set(pitch, s.yaw, roll, 'YXZ');
            q.setFromEuler(e);
            v.set(s.x, s.lift + Math.sin(t * 0.4 + s.phase) * 0.2, s.z);
            const mesh = s.cls.meshes[camera.position.distanceTo(v) < NEAR ? 0 : 1];
            mesh.setMatrixAt(mesh.count++, m.compose(v, q, one));
        }
        for (const cls of classes) for (const mesh of cls.meshes) {
            mesh.visible = mesh.count > 0;
            mesh.instanceMatrix.needsUpdate = mesh.visible;
        }
        const escort = Math.hypot(lead.x - camera.position.x, lead.z - camera.position.z) < 2600;
        tugs.visible = pilot.visible = escort;
        if (escort) {
            ESCORT.forEach(([along, side], i) => {
                const fx = Math.sin(lead.yaw);
                const fz = Math.cos(lead.yaw);
                const x = lead.x + fx * along + fz * side;
                const z = lead.z + fz * along - fx * side;
                ocean.floatAt(x, z, t, lead.yaw, i < 2 ? 12 : 6, i < 2 ? 5 : 2, pose);
                e.set(pose.pitch - (i < 2 ? 0.012 : 0.05), lead.yaw, pose.roll, 'YXZ');
                q.setFromEuler(e);
                v.set(x, pose.y, z);
                if (i < 2) tugs.setMatrixAt(i, m.compose(v, q, one));
                else {
                    pilot.position.copy(v);
                    pilot.position.y -= 0.35;
                    pilot.quaternion.copy(q);
                }
            });
            tugs.instanceMatrix.needsUpdate = true;
        }
        // esteira de Kelvin a partir da proa do navio em trânsito mais próximo de quem olha
        if (first) {
            const half = first.cls.L / 2 - 6;
            ocean.setWake(0, first.x + Math.sin(first.yaw) * half, first.z + Math.cos(first.yaw) * half, first.yaw, 0.42, first.cls.beam * 0.52, 235);
        }
        lamp.visible = night > 0.3;
        if (lamp.visible) {
            let li = 0;
            for (const s of fleet) {
                const fx = Math.sin(s.yaw);
                const fz = Math.cos(s.yaw);
                for (const [side, h, along] of s.cls.lights) {
                    v.set(s.x + fz * side + fx * along, h + s.lift, s.z - fx * side + fz * along);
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

        // o relógio da balsa para na margem enquanto um navio cruza a rota
        const cyc = (ferryClock / FERRY_CYCLE) % 1;
        const waiting = cyc >= 0.9 || (cyc >= 0.4 && cyc < 0.5);
        if (!(waiting && crossing)) ferryClock += dt;
        let k = 0;
        let moving = 0;
        let forward = 1;
        if (cyc < 0.4) { k = cyc / 0.4; moving = Math.sin(k * Math.PI); }
        else if (cyc < 0.5) k = 1;
        else if (cyc < 0.9) { k = 1 - (cyc - 0.5) / 0.4; moving = Math.sin((1 - k) * Math.PI); forward = -1; }
        const s = smoothstep(0, 1, k);
        const fx = FERRY_A.x + (FERRY_B.x - FERRY_A.x) * s;
        const fz = FERRY_A.z + (FERRY_B.z - FERRY_A.z) * s;
        ferry.position.set(fx, Math.sin(t * 0.8) * 0.06, fz);
        ferry.rotation.y = ferryYaw;
        // a mais de 2,6 km as balsas (casco de ~50 m) não passam de um ou dois pixels:
        // saem da cena; o alcance cresce com a altura da câmera (drone)
        ferry.visible = docked.visible = Math.abs(camera.position.x - FERRY_A.x) < 2600 + 8 * camera.position.y;
        ocean.setWake(1, fx, fz, forward > 0 ? ferryYaw : ferryYaw + Math.PI, moving * 0.34, 7.2, 58);
    }

    return { root, update, fleet, setNight: shipMat.setNight };
}
