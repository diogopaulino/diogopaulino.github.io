/**
 * Trânsito da avenida da praia: carros esculpidos (hatch, sedã, SUV) e ônibus municipais.
 *
 * Modelagem realista em 4 lotes instanciados:
 *   - perfil lateral curvo (Bezier) com arcos de roda recortados e caixas de roda internas escuras;
 *   - pneus de borracha fosca + rodas de liga leve em relevo;
 *   - shader físico diferencia automaticamente no mesmo material:
 *       lataria pintada (verniz clearcoat metálico), vidros espelhados (roughness 0,04) e pneus foscos;
 *   - sombra de contato suave (AO) sob cada veículo (1 draw call instanciado para toda a frota);
 *   - cones de luz dos faróis projetados no asfalto à noite + lanternas traseiras em HDR.
 *
 * Dinâmica: Intelligent Driver Model (Treiber, 2000) com respeito ao pedestre e buzina.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y } from './config.js';
import { X_WEST, X_EAST } from './terrain.js';
import { P } from './props.js';

const ROAD_Y = LAND_Y - 0.14;
// Cores-chave reconhecidas pelo shader do material automotivo:
const BODY_KEY = 0xffffff;  // recebe a tinta metálica da instância
const GLASS_KEY = 0x132432; // vidro automotivo espelhado (b > r + 0.05)
const TIRE_KEY = 0x111214;  // borracha fosca (sem clearcoat)

function ensureIndexed(g) {
    if (!g.index) {
        const count = g.attributes.position.count;
        const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
        for (let i = 0; i < count; i++) arr[i] = i;
        g.setIndex(new THREE.BufferAttribute(arr, 1));
    }
    return g;
}

function extrudeShape(shape, width, bevel, color, curveSegments = 8) {
    const g = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.02, width - bevel * 2),
        bevelEnabled: bevel > 0,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 3,
        curveSegments
    });
    g.translate(0, 0, -Math.max(0.02, width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2); // comprimento em Z, frente em +Z
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return paint(ensureIndexed(g), color);
}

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

function wheelAssembly(x, y, z, radius, width) {
    const parts = [
        // Pneu de borracha com ombro chanfrado
        P.cyl(radius, radius, width, x, y, z, TIRE_KEY, 18, 0, Math.PI / 2),
        // Disco interno escuro
        P.cyl(radius * 0.68, radius * 0.68, width + 0.012, x, y, z, 0x262a30, 14, 0, Math.PI / 2),
        // Aro externo e cubo metálico de liga leve
        P.cyl(radius * 0.62, radius * 0.62, width + 0.02, x, y, z, 0xc6cdd4, 14, 0, Math.PI / 2),
        P.cyl(radius * 0.22, radius * 0.22, width + 0.032, x, y, z, 0xdce2e8, 10, 0, Math.PI / 2)
    ];
    return parts;
}

function carGeometry(kind) {
    const isSuv = kind === 'suv';
    const isSedan = kind === 'sedan';
    const L = isSuv ? 4.56 : isSedan ? 4.54 : 4.06;
    const W = isSuv ? 1.88 : 1.78;
    const belt = isSuv ? 0.96 : 0.80;
    const roof = isSuv ? 1.68 : 1.43;
    const g0 = isSuv ? 0.25 : 0.19;
    const f = L / 2;
    const zRearW = -f + 0.78;
    const zFrontW = f - 0.80;
    const wArch = 0.39;
    const parts = [];

    // Perfil lateral curvo com arcos de roda recortados e traseira afilada
    const body = new THREE.Shape();
    body.moveTo(-f + 0.10, g0 + 0.06);
    body.quadraticCurveTo(-f - 0.02, g0 + 0.24, -f + 0.06, belt - 0.12);
    body.quadraticCurveTo(-f + 0.22, belt - 0.01, -f + 0.58, belt + 0.01);
    body.lineTo(f - 1.15, belt + 0.01);
    // Capô curvo descendo até a grade dianteira
    body.quadraticCurveTo(f - 0.35, belt - 0.04, f - 0.05, belt - 0.24);
    body.quadraticCurveTo(f + 0.04, g0 + 0.22, f - 0.08, g0 + 0.03);
    // Arco da roda dianteira
    body.lineTo(zFrontW + wArch, g0 + 0.02);
    body.absarc(zFrontW, g0 + 0.13, wArch, 0, Math.PI, false);
    // Soleira entre-eixos
    body.lineTo(zRearW + wArch, g0 + 0.02);
    // Arco da roda traseira
    body.absarc(zRearW, g0 + 0.13, wArch, 0, Math.PI, false);
    body.closePath();
    parts.push(extrudeShape(body, W, 0.095, BODY_KEY, 8));

    // Caixas de roda internas escuras (evitam vazamento de luz atrás das rodas)
    parts.push(
        P.cyl(wArch - 0.02, wArch - 0.02, W - 0.12, 0, g0 + 0.13, zFrontW, TIRE_KEY, 14, 0, Math.PI / 2),
        P.cyl(wArch - 0.02, wArch - 0.02, W - 0.12, 0, g0 + 0.13, zRearW, TIRE_KEY, 14, 0, Math.PI / 2),
        P.box(W - 0.24, 0.12, L - 0.55, 0, g0 + 0.08, 0, TIRE_KEY)
    );

    // Cabine envidraçada aerodinâmica
    const a0 = isSedan ? -f + 0.88 : -f + 0.26;
    const a1 = isSedan ? -f + 1.48 : -f + 0.66;
    const b1 = f - 1.68;
    const b0 = f - 0.96;
    const cabin = new THREE.Shape();
    cabin.moveTo(a0, belt - 0.02);
    cabin.quadraticCurveTo(a0 + (a1 - a0) * 0.45, roof - 0.06, a1, roof - 0.03);
    cabin.quadraticCurveTo((a1 + b1) * 0.5, roof + 0.03, b1, roof - 0.03);
    cabin.quadraticCurveTo(b1 + (b0 - b1) * 0.55, roof - 0.08, b0, belt - 0.02);
    cabin.closePath();
    parts.push(extrudeShape(cabin, W - 0.22, 0.075, GLASS_KEY, 8));

    // Teto pintado sobre a cabine + rack discreto nos SUVs
    const roofCap = new THREE.Shape();
    roofCap.moveTo(a1 - 0.05, roof - 0.055);
    roofCap.quadraticCurveTo((a1 + b1) * 0.5, roof + 0.045, b1 + 0.05, roof - 0.055);
    roofCap.lineTo(b1 - 0.02, roof - 0.085);
    roofCap.quadraticCurveTo((a1 + b1) * 0.5, roof + 0.005, a1 + 0.02, roof - 0.085);
    roofCap.closePath();
    parts.push(extrudeShape(roofCap, W - 0.28, 0.045, BODY_KEY, 8));
    if (isSuv) {
        for (const s of [-1, 1]) {
            parts.push(P.box(0.04, 0.035, b1 - a1 - 0.2, s * (W / 2 - 0.26), roof + 0.025, (a1 + b1) / 2, 0xb8c0c8));
        }
    }

    // Colunas A, B e C, frisos, maçanetas, grade, faróis/lanternas, placas e retrovisores
    for (const s of [-1, 1]) {
        const side = s * (W / 2 - 0.13);
        const dy = roof - belt;
        // Coluna B central escura
        parts.push(P.box(0.045, dy * 0.92, 0.09, side, (roof + belt) / 2 - 0.02, (a1 + b1) / 2 + 0.12, 0x1a1e24));
        // Colunas A e C na cor da carroceria
        for (const [lo, hi] of [[a0 + 0.04, a1], [b0 - 0.04, b1]]) {
            parts.push(P.box(0.075, Math.hypot(dy, hi - lo) * 0.96, 0.085, side,
                (belt + roof) / 2 - 0.01, (lo + hi) / 2, BODY_KEY, 0, Math.atan2(hi - lo, dy)));
        }
        // Friso cromado sob os vidros e maçanetas
        parts.push(P.box(0.035, 0.032, b0 - a0 - 0.12, side + s * 0.01, belt + 0.025, (b0 + a0) / 2, 0xb8c0c6));
        for (const z of [b0 - 0.82, a0 + 0.42]) {
            parts.push(P.box(0.042, 0.036, 0.18, s * (W / 2 - 0.01), belt - 0.08, z, 0x383d44));
        }
        // Faróis dianteiros com refletor cristalino e lanternas traseiras horizontais em rubi
        parts.push(
            P.box(0.38, 0.12, 0.10, s * (W / 2 - 0.28), belt - 0.22, f - 0.02, 0xeaf1f7),
            P.box(0.44, 0.105, 0.10, s * (W / 2 - 0.27), belt - 0.17, -f + 0.035, 0xb8181e),
            P.box(0.22, 0.032, 0.105, s * (W / 2 - 0.23), belt - 0.135, -f + 0.038, 0xf4e4e0)
        );
        // Retrovisores aerodinâmicos
        parts.push(P.box(0.17, 0.095, 0.11, s * (W / 2 + 0.04), belt + 0.07, b0 - 0.18, BODY_KEY));
    }
    // Grade dianteira, entradas inferiores, para-choques e placas Mercosul
    parts.push(
        P.box(0.82, 0.19, 0.09, 0, belt - 0.25, f - 0.005, 0x181c22),
        P.box(0.84, 0.03, 0.10, 0, belt - 0.16, f + 0.002, 0xc8cfd6),
        P.box(W - 0.22, 0.10, 0.08, 0, g0 + 0.09, f - 0.01, 0x1c2026),
        P.box(W - 0.20, 0.13, 0.09, 0, g0 + 0.10, -f + 0.01, 0x1c2026),
        P.box(0.42, 0.13, 0.04, 0, g0 + 0.20, f + 0.025, 0xf0efe8),
        P.box(0.42, 0.032, 0.044, 0, g0 + 0.248, f + 0.026, 0x1a4b9c),
        P.box(0.42, 0.13, 0.04, 0, belt - 0.26, -f - 0.02, 0xf0efe8),
        P.box(0.42, 0.032, 0.044, 0, belt - 0.212, -f - 0.021, 0x1a4b9c)
    );

    const wR = isSuv ? 0.35 : 0.325;
    for (const z of [zRearW, zFrontW]) {
        for (const s of [-1, 1]) {
            parts.push(...wheelAssembly(s * (W / 2 - 0.11), wR, z, wR, 0.22));
        }
    }

    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return { geometry: merged, L, W, h: belt };
}

function busGeometry() {
    const L = 12.2;
    const W = 2.52;
    const f = L / 2;
    const parts = [];
    const body = new THREE.Shape();
    body.moveTo(-f + 0.08, 0.42);
    body.lineTo(-f + 0.02, 2.92);
    body.quadraticCurveTo(-f + 0.05, 3.12, -f + 0.32, 3.14);
    body.lineTo(f - 0.55, 3.14);
    body.quadraticCurveTo(f - 0.06, 3.10, f - 0.02, 2.65);
    body.lineTo(f + 0.02, 0.46);
    body.lineTo(f - 2.1, 0.42);
    body.absarc(f - 2.6, 0.48, 0.54, 0, Math.PI, false);
    body.lineTo(-f + 2.94, 0.42);
    body.absarc(-f + 2.4, 0.48, 0.54, 0, Math.PI, false);
    body.closePath();
    parts.push(extrudeShape(body, W, 0.1, BODY_KEY, 8));

    // Ar-condicionado no teto + caixas de roda
    parts.push(
        P.box(1.65, 0.24, 3.6, 0, 3.24, -0.4, 0xe8eaec),
        P.cyl(0.52, 0.52, W - 0.12, 0, 0.48, f - 2.6, TIRE_KEY, 14, 0, Math.PI / 2),
        P.cyl(0.52, 0.52, W - 0.12, 0, 0.48, -f + 2.4, TIRE_KEY, 14, 0, Math.PI / 2)
    );

    for (const s of [-1, 1]) {
        parts.push(
            P.box(0.04, 1.02, L - 1.5, s * (W / 2 + 0.005), 2.08, -0.15, GLASS_KEY),
            P.box(0.04, 0.54, L - 0.5, s * (W / 2 + 0.006), 1.02, 0, 0x1966ad),
            P.box(0.04, 0.10, L - 0.5, s * (W / 2 + 0.007), 1.34, 0, 0x29a0b8)
        );
        for (const z of [-f + 2.4, f - 2.6]) {
            parts.push(...wheelAssembly(s * (W / 2 - 0.14), 0.48, z, 0.48, 0.28));
        }
    }
    parts.push(
        P.box(W - 0.22, 1.32, 0.06, 0, 2.06, f - 0.05, GLASS_KEY, 0, -0.08),
        P.box(W - 0.34, 0.32, 0.06, 0, 2.90, f - 0.04, 0x181a16),
        P.box(1.4, 0.14, 0.07, 0, 2.90, f - 0.02, 0xf2b830), // letreiro LED âmbar
        P.box(W - 0.24, 0.88, 0.06, 0, 2.22, -f - 0.01, GLASS_KEY)
    );
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return { geometry: merged, L, W };
}

const PAINT = [
    0xf4f4f2, 0xeeeeea, 0xd8dce0, 0xb5bcc4, 0x7e858e, 0x30353c, 0x181b20,
    0xa6221c, 0x1d437c, 0x5c7482, 0x783222, 0xcbc3b2, 0x2b5c54
];

export function createTraffic(quality) {
    const root = new THREE.Group();
    root.name = 'traffic';
    const rnd = seeded(0xca55);

    const mat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.24,
        metalness: 0.42,
        clearcoat: 0.88,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.25
    });
    mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRawPartCol;')
            .replace('#include <color_vertex>', `
                vRawPartCol = color.rgb;
                #include <color_vertex>
                if (min(color.r, min(color.g, color.b)) < 0.999) vColor.rgb = color.rgb;
            `);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRawPartCol;\nfloat carIsGlass;\nfloat carIsTire;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                carIsGlass = step(0.045, vRawPartCol.b - vRawPartCol.r) * step(vRawPartCol.r, 0.16);
                carIsTire = step(max(vRawPartCol.r, max(vRawPartCol.g, vRawPartCol.b)), 0.09);`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.045, carIsGlass);
                roughnessFactor = mix(roughnessFactor, 0.88, carIsTire);`)
            .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
                metalnessFactor = mix(metalnessFactor, 0.65, carIsGlass);
                metalnessFactor = mix(metalnessFactor, 0.02, carIsTire);`);
    };
    mat.customProgramCacheKey = () => 'orlaTrafficV2';

    const kinds = [carGeometry('hatch'), carGeometry('sedan'), carGeometry('suv')];
    const bus = busGeometry();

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

    const meshes = [...kinds, bus].map((k, ki) => {
        const n = cars.filter((c) => c.kind === ki).length + parked.filter((p) => p.kind === ki).length;
        const m = new THREE.InstancedMesh(k.geometry, mat, Math.max(1, n));
        m.count = n;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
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

    const counters = [0, 0, 0, 0];
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    const one = new THREE.Vector3(1, 1, 1);
    const col = new THREE.Color();

    parked.forEach((p, pi) => {
        const idx = counters[p.kind]++;
        const k = kinds[p.kind];
        const z = p.north ? ZONES.roadN[0] + 1.15 : ZONES.roadS[1] - 1.15;
        const yaw = p.north ? -Math.PI / 2 : Math.PI / 2;
        q.setFromAxisAngle(up, yaw);
        mtx.compose(pos.set(p.x, ROAD_Y, z), q, one);
        meshes[p.kind].setMatrixAt(idx, mtx);
        meshes[p.kind].setColorAt(idx, col.set(p.color));
        mtx.compose(pos.set(p.x, ROAD_Y + 0.018, z), q, scale.set(k.W * 1.16, 1, k.L * 1.12));
        contactShadows.setMatrixAt(pi, mtx);
    });
    for (const c of cars) {
        c.index = counters[c.kind]++;
        c.len = c.kind === 3 ? bus.L : kinds[c.kind].L;
        c.wid = c.kind === 3 ? bus.W : kinds[c.kind].W;
        meshes[c.kind].setColorAt(c.index, col.set(c.color));
    }

    const footprints = [];
    for (const p of parked) {
        const k = kinds[p.kind];
        const z = p.north ? ZONES.roadN[0] + 1.15 : ZONES.roadS[1] - 1.15;
        footprints.push({ x0: p.x - k.L / 2, x1: p.x + k.L / 2, z0: z - k.W / 2, z1: z + k.W / 2 });
    }
    for (const c of cars) footprints.push(c.rect);
    meshes.forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });

    // Faróis, lanternas e feixes projetados no asfalto à noite
    const lampGeo = new THREE.PlaneGeometry(0.34, 0.13);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0, depthWrite: false });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2414, transparent: true, opacity: 0, depthWrite: false });
    const heads = new THREE.InstancedMesh(lampGeo, headMat, cars.length * 2);
    const tails = new THREE.InstancedMesh(lampGeo, tailMat, cars.length * 2);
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
    heads.frustumCulled = tails.frustumCulled = beams.frustumCulled = false;
    heads.visible = tails.visible = beams.visible = false;
    root.add(heads, tails, beams);

    const qf = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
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
        const shadowBase = parked.length;
        for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            const yaw = c.lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
            q.setFromAxisAngle(up, yaw);
            mtx.compose(pos.set(c.x, ROAD_Y, c.lane.z), q, one);
            meshes[c.kind].setMatrixAt(c.index, mtx);

            mtx.compose(pos.set(c.x, ROAD_Y + 0.018, c.lane.z), q, scale.set(c.wid * 1.16, 1, c.len * 1.10));
            contactShadows.setMatrixAt(shadowBase + i, mtx);

            const r = c.rect;
            r.x0 = c.x - c.len * 0.5;
            r.x1 = c.x + c.len * 0.5;
            r.z0 = c.lane.z - c.wid * 0.5;
            r.z1 = c.lane.z + c.wid * 0.5;
            if (night > 0.05) {
                const k = c.kind === 3 ? bus : kinds[c.kind];
                const half = k.L / 2 + 0.06;
                const y = ROAD_Y + (c.kind === 3 ? 0.75 : 0.58);
                qf.setFromAxisAngle(up, yaw);
                qb.setFromAxisAngle(up, yaw + Math.PI);
                for (let s = 0; s < 2; s++) {
                    const side = (s ? 1 : -1) * (k.W / 2 - 0.28);
                    mtx.compose(pos.set(c.x + c.lane.dir * half, y, c.lane.z + side), qf, one);
                    heads.setMatrixAt(i * 2 + s, mtx);
                    mtx.compose(pos.set(c.x - c.lane.dir * half, y + 0.1, c.lane.z + side), qb, one);
                    tails.setMatrixAt(i * 2 + s, mtx);
                }
                mtx.compose(pos.set(c.x + c.lane.dir * (half - 0.2), ROAD_Y + 0.024, c.lane.z), qf, one);
                beams.setMatrixAt(i, mtx);
            }
        }
        for (let i = 0; i < meshes.length; i++) meshes[i].instanceMatrix.needsUpdate = true;
        contactShadows.instanceMatrix.needsUpdate = true;
        if (night > 0.05) {
            heads.instanceMatrix.needsUpdate = true;
            tails.instanceMatrix.needsUpdate = true;
            beams.instanceMatrix.needsUpdate = true;
        }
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
            heads.visible = tails.visible = beams.visible = k > 0.05;
            headMat.opacity = Math.min(1, k * 1.4);
            tailMat.opacity = Math.min(1, k * 1.4);
            beamMat.opacity = k * 0.42;
            shadowMat.opacity = 0.72 - k * 0.24;
            headMat.color.setRGB(5.8, 5.2, 4.1);
            tailMat.color.setRGB(4.8, 0.35, 0.16);
        }
    };
}
