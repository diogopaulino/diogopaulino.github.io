/**
 * Trânsito da avenida da praia: carros esculpidos (hatch, sedã, SUV) e ônibus municipais.
 *
 * Carrocerias em cars.js: um material, um desenho por tipo (3 carros + ônibus). A cada
 * quadro só entram no lote os veículos no campo de visão ou perto o bastante para projetar
 * sombra. Sob cada um, sombra de contato suave; à noite, facho dos faróis no asfalto.
 *
 * Dinâmica: Intelligent Driver Model (Treiber, 2000) com respeito ao pedestre e buzina.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y } from './config.js';
import { X_WEST, X_EAST } from './terrain.js';
import { CAR_KINDS, carBody, carMaterial } from './cars.js';
import { shadowSubset } from './flora.js';

const ROAD_Y = LAND_Y - 0.14;
const CAST = 38; // m: além disso a sombra do sol fica só na sombra de contato

function carShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 64, 8, 32, 64, 60);
    gr.addColorStop(0, 'rgba(0,0,0,0.68)');
    gr.addColorStop(0.62, 'rgba(0,0,0,0.42)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 128);
    return new THREE.CanvasTexture(c);
}

function headlightBeamTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, 'rgba(255,244,214,0.55)');
    gr.addColorStop(0.35, 'rgba(255,238,196,0.24)');
    gr.addColorStop(1, 'rgba(255,232,180,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(42, 252);
    g.lineTo(86, 252);
    g.lineTo(126, 4);
    g.lineTo(2, 4);
    g.closePath();
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

const PAINT = [
    0xf4f4f2, 0xeeeeea, 0xd8dce0, 0xb5bcc4, 0x7e858e, 0x30353c, 0x181b20,
    0xa6221c, 0x1d437c, 0x5c7482, 0x783222, 0xcbc3b2, 0x2b5c54
];

export function createTraffic(quality) {
    const root = new THREE.Group();
    root.name = 'traffic';
    const rnd = seeded(0xca55);

    const kinds = CAR_KINDS.map(carBody);

    const laneW = (ZONES.roadN[1] - ZONES.roadN[0]) / 3;
    const lanes = [];
    for (let l = 0; l < 2; l++) {
        lanes.push({ z: ZONES.roadS[0] + laneW * (l + 0.5), dir: 1, v0: l ? 11.6 : 13.4, cars: [] });
        lanes.push({ z: ZONES.roadN[1] - laneW * (l + 0.5), dir: -1, v0: l ? 11.6 : 13.4, cars: [] });
    }
    const span = X_EAST - X_WEST - 6;
    const cars = [];
    const perLane = Math.ceil(quality.cars / lanes.length);
    lanes.forEach((lane, li) => {
        const gap = span / perLane;
        for (let i = 0; i < perLane; i++) {
            const isBus = i === 0 && li >= 2;
            const kind = isBus ? 3 : Math.floor(rnd() * 3);
            const car = {
                lane, x: X_WEST + 3 + gap * i + rnd() * gap * 0.55, kind,
                color: isBus ? 0xf5f5f3 : rnd.pick(PAINT),
                v0: isBus ? 10.5 : lane.v0 * (0.94 + rnd() * 0.12),
                amax: isBus ? 0.9 : 1.5 + rnd() * 0.4,
                v: 0, len: 0, honkT: 0, leader: null,
                rect: { x0: 0, x1: 0, z0: 0, z1: 0 }
            };
            car.v = car.v0 * 0.9;
            cars.push(car);
            lane.cars.push(car);
        }
        lane.cars.sort((a, b) => (a.x - b.x) * lane.dir);
        lane.cars.forEach((c, i) => { c.leader = lane.cars[(i + 1) % lane.cars.length]; });
    });

    const parked = [];
    const inCanal = (x) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + 13);
    for (let i = 0; i < quality.parked; i++) {
        const north = i % 2 === 0;
        const x = X_WEST + 8 + rnd() * (span - 10);
        if (inCanal(x) || parked.some((p) => p.north === north && Math.abs(p.x - x) < 5.6)) continue;
        parked.push({ north, x, kind: Math.floor(rnd() * 3), color: rnd.pick(PAINT) });
    }

    // vaga parada = veículo com posição fixa; o resto do laço de desenho é o mesmo
    const fleet = [
        ...parked.map((p) => ({ kind: p.kind, x: p.x, z: p.north ? ZONES.roadN[0] + 1.15 : ZONES.roadS[1] - 1.15, dir: p.north ? -1 : 1, tint: new THREE.Color(p.color) })),
        ...cars.map((c) => ({ kind: c.kind, car: c, dir: c.lane.dir, z: c.lane.z, tint: new THREE.Color(c.color) }))
    ];
    const material = carMaterial();
    const meshes = kinds.map((k, ki) => {
        const n = fleet.filter((v) => v.kind === ki).length;
        const m = new THREE.InstancedMesh(k.geometry, material, Math.max(1, n));
        m.name = CAR_KINDS[ki];
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.count = 0;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        shadowSubset(m);
        root.add(m);
        return m;
    });

    // Sombra de contato (AO) sob todos os veículos (estacionados + em movimento) → 1 draw call
    const totalVehicles = parked.length + cars.length;
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
        map: carShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
    });
    const contactShadows = new THREE.InstancedMesh(shadowGeo, shadowMat, Math.max(1, totalVehicles));
    contactShadows.count = totalVehicles;
    contactShadows.frustumCulled = false;
    root.add(contactShadows);

    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    const one = new THREE.Vector3(1, 1, 1);
    for (const c of cars) {
        c.len = kinds[c.kind].L;
        c.wid = kinds[c.kind].W;
    }

    const footprints = [];
    for (const p of parked) {
        const k = kinds[p.kind];
        const z = p.north ? ZONES.roadN[0] + 1.15 : ZONES.roadS[1] - 1.15;
        footprints.push({ x0: p.x - k.L / 2, x1: p.x + k.L / 2, z0: z - k.W / 2, z1: z + k.W / 2 });
    }
    for (const c of cars) footprints.push(c.rect);

    // Facho dos faróis no asfalto (as luzes em si são emissivas no material)
    const beamGeo = new THREE.PlaneGeometry(3.2, 11.5);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, 5.9);
    const beamMat = new THREE.MeshBasicMaterial({
        map: headlightBeamTexture(),
        color: 0xffe6b0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
    });
    const beams = new THREE.InstancedMesh(beamGeo, beamMat, Math.max(1, cars.length));
    beams.frustumCulled = beams.visible = false;
    root.add(beams);

    let night = 0;

    const S0 = 2.0;
    const T_HEAD = 1.3;
    const B_COMF = 2.5;
    const B_MAX = 8;
    let onHonk = null;

    function playerGap(c, player) {
        if (!player) return Infinity;
        const lane = c.lane;
        if (Math.abs(player.z - lane.z) > laneW / 2 + 0.55) return Infinity;
        const d = (player.x - c.x) * lane.dir;
        if (d < c.len * 0.5 - 0.3 || d > 70) return Infinity;
        return d - c.len * 0.5 - 0.9;
    }

    function update(t, dt, ctx) {
        const player = ctx?.player;
        if (dt > 0) {
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                const L = c.leader;
                let gap = Infinity;
                let vl = 0;
                if (L !== c) {
                    let d = (L.x - c.x) * c.lane.dir;
                    if (d < 0) d += span;
                    gap = d - (c.len + L.len) * 0.5;
                    vl = L.v;
                }
                const pg = playerGap(c, player);
                let byPlayer = false;
                if (pg < gap) { gap = pg; vl = 0; byPlayer = true; }
                let acc;
                if (gap <= 0.05) {
                    acc = -B_MAX * 4;
                } else {
                    const ss = S0 + Math.max(0, c.v * T_HEAD + (c.v * (c.v - vl)) / (2 * Math.sqrt(c.amax * B_COMF)));
                    acc = c.amax * (1 - (c.v / c.v0) ** 4 - (ss / gap) ** 2);
                }
                acc = Math.max(-B_MAX, acc);
                c.v = Math.max(0, c.v + acc * dt);
                const step = Math.min(c.v * dt, Math.max(0, gap));
                if (step < c.v * dt) c.v = step / dt;
                c.x += c.lane.dir * step;
                if (c.x > X_EAST - 3) c.x -= span;
                if (c.x < X_WEST + 3) c.x += span;
                c.honkT = Math.max(0, c.honkT - dt);
                if (byPlayer && acc < -3.5 && c.v > 2 && c.honkT <= 0) {
                    c.honkT = 6;
                    onHonk?.(c.x, c.lane.z);
                }
            }
        }
        for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            const r = c.rect;
            r.x0 = c.x - c.len * 0.5;
            r.x1 = c.x + c.len * 0.5;
            r.z0 = c.lane.z - c.wid * 0.5;
            r.z1 = c.lane.z + c.wid * 0.5;
        }
        if (ctx?.camera) draw(ctx.camera);
    }

    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const ball = new THREE.Sphere();
    const counts = [0, 0, 0, 0];
    function put(v, x, lit) {
        const k = kinds[v.kind];
        const mesh = meshes[v.kind];
        const i = counts[v.kind]++;
        q.setFromAxisAngle(up, v.dir * Math.PI / 2);
        mesh.setMatrixAt(i, mtx.compose(pos.set(x, ROAD_Y, v.z), q, one));
        mesh.setColorAt(i, v.tint);
        contactShadows.setMatrixAt(contactShadows.count++, mtx.compose(pos.set(x, ROAD_Y + 0.018, v.z), q, scale.set(k.W * 1.16, 1, k.L * 1.1)));
        if (lit) beams.setMatrixAt(beams.count++, mtx.compose(pos.set(x + v.dir * (k.L / 2 - 0.14), ROAD_Y + 0.024, v.z), q, one));
    }
    function draw(camera) {
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix);
        counts.fill(0);
        contactShadows.count = beams.count = 0;
        // dois passes: primeiro quem projeta sombra (prefixo do lote), depois o resto visível
        for (let pass = 0; pass < 2; pass++) {
            for (const v of fleet) {
                const x = v.car ? v.car.x : v.x;
                const far = Math.hypot(x - camera.position.x, v.z - camera.position.z) - kinds[v.kind].L / 2;
                const casts = far < CAST;
                if (casts !== (pass === 0)) continue;
                ball.set(pos.set(x, ROAD_Y + 1, v.z), kinds[v.kind].L * 0.56);
                const seen = frustum.intersectsSphere(ball);
                if (!seen && !casts) continue;
                put(v, x, seen && v.car && night > 0.05);
            }
            if (pass === 0) meshes.forEach((m, i) => { m.userData.casters = counts[i]; });
        }
        meshes.forEach((m, i) => {
            m.count = counts[i];
            m.visible = m.count > 0;
            m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
        });
        contactShadows.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
    }
    update(0, 0);

    return {
        root,
        update,
        footprints,
        cars,
        set onHonk(cb) { onHonk = cb; },
        setNight(k) {
            night = k;
            beams.visible = k > 0.05;
            beamMat.opacity = k * 0.42;
            shadowMat.opacity = 0.72 - k * 0.24;
        }
    };
}
