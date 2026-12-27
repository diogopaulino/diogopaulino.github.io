/**
 * Camada distante: o que a orla inteira mostra de longe (drone, mapa, horizonte do calçadão).
 *
 * Os setores (sectors.js) só existem em volta do foco. Esta camada cobre os 7,5 km o tempo
 * todo, com pouca geometria, e fica por baixo deles:
 *
 *   chão da orla   as mesmas faixas do corte (pistas, canteiro, calçadão, ciclovia, jardim,
 *                  passeio, areia) numa malha de 25 m, pintadas pelo mesmo material do chão.
 *                  Fica DROP = 0,22 m abaixo da cota real: onde há setor montado, o chão dele
 *                  cobre este sem disputa de profundidade (a duna da areia oscila ±0,07 m).
 *   canais         calha rasa e água 0,3 m abaixo do fundo da calha de verdade (cota 0).
 *   interior       piso das quadras até 560 m da avenida e as ruas do mapa (REAL.roads), em
 *                  fitas com a largura da classe da via. Não há setor por cima: é o único
 *                  chão do interior. Daí até 3,8 km, um plano liso faz o resto da ilha.
 *   luzes          um ponto de luz por poste da avenida e do calçadão em toda a orla. O
 *                  trecho com setores montados já tem os seus: o vértice some quando o x cai
 *                  no intervalo `hole` (um uniforme, sem refazer o lote).
 *   arvoredo       silhuetas de palmeira e de copa (flora.farKit, 68 e 48 triângulos) nas
 *                  alamedas e no gramado da orla inteira, com o mesmo `hole`. Densidade:
 *                  metade das alamedas e 60 % das árvores do jardim (garden.js), o bastante
 *                  para o jardim não acabar onde acabam os setores.
 *
 * Largura das ruas por classe (m): estimativa de projeto, o mapa só traz o eixo.
 *   primary 14 · secondary 11 · tertiary 9 · residential 8 · pedestrian 5 · service 4
 */
import * as THREE from 'three';
import {
    ZONES, LAND_Y, S0, N0, WORLD_WEST, WORLD_EAST, CANALS, PLATFORMS, SECTOR, SECTOR_ORIGIN,
    setRange, warpZ, gardenKind, gardenWidth, sandY, canalEnd
} from './config.js';
import { REAL } from './orla-real.js';
import { skateHole } from './emissario.js';
import { GroundBatch, S } from './ground.js';
import { rect, grid, cuts, landSpans, materials } from './terrain.js';
import { LAMPS, beachRowAt } from './lights.js';
import { glowTexture } from './props.js';
import { farKit, floraMaterial, plant } from './flora.js';
import { seeded } from '../../shared/gfx/core.js';

const DROP = 0.22;
const INLAND = -560;
// a oeste da divisa a orla continua como Praia do Itararé (São Vicente): mesmas faixas, sem setor
const WEST_FAR = WORLD_WEST - 900;
const ROAD_WIDTH = { primary: 14, secondary: 11, tertiary: 9, residential: 8, pedestrian: 5, service: 4 };

/** Fita plana ao longo de uma linha do mapa [s, n, s, n, …], já em coordenadas reais. */
function roadRibbon(line, width, y, clip) {
    const pos = [];
    const uv = [];
    const idx = [];
    const h = width / 2;
    for (let i = 0; i + 3 < line.length; i += 2) {
        let ax = line[i] - S0;
        let az = line[i + 1] - N0;
        let bx = line[i + 2] - S0;
        let bz = line[i + 3] - N0;
        // a avenida e o calçadão são dos setores: a rua para na linha de fundo da calçada
        const la = clip(ax);
        const lb = clip(bx);
        if (az > la && bz > lb) continue;
        if (az > la) {
            const t = (la - az) / ((bz - az) - (lb - la) || 1e-6);
            ax += (bx - ax) * t;
            az += (bz - az) * t;
        } else if (bz > lb) {
            const t = (lb - bz) / ((az - bz) - (la - lb) || 1e-6);
            bx += (ax - bx) * t;
            bz += (az - bz) * t;
        }
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const dx = (bx - ax) / len;
        const dz = (bz - az) / len;
        // meia largura a mais em cada ponta fecha a junta com o trecho seguinte
        const x0 = ax - dx * h;
        const z0 = az - dz * h;
        const x1 = bx + dx * h;
        const z1 = bz + dz * h;
        const k = pos.length / 3;
        pos.push(x0 + dz * h, y, z0 - dx * h, x0 - dz * h, y, z0 + dx * h, x1 + dz * h, y, z1 - dx * h, x1 - dz * h, y, z1 + dx * h);
        uv.push(0, 0, width / 5, 0, 0, len / 5, width / 5, len / 5);
        idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.real = true;
    return g;
}

function farGround() {
    const { surface, canalMat } = materials();
    const G = { asphalt: [], concrete: [], mosaic: [], bike: [], lawn: [], sand: [], inland: [], roads: [], sides: [], canal: [] };
    const y = LAND_Y - DROP;
    const band = (list, z0, z1, uv, x0 = WEST_FAR, x1 = WORLD_EAST, step = 25) => list.push(grid(cuts(x0, x1, step), [z0, z1], y, uv));

    // ---------- faixas da orla, do fundo da calçada dos prédios até a mureta ----------
    band(G.concrete, ZONES.cityWalk[0], ZONES.cityWalk[1], 3);
    band(G.asphalt, ZONES.roadN[0], ZONES.roadN[1], 5);
    band(G.lawn, ZONES.median[0], ZONES.median[1], 4);
    band(G.asphalt, ZONES.roadS[0], ZONES.roadS[1], 5);
    band(G.mosaic, ZONES.walk[0], ZONES.walk[1], 5.4);
    band(G.concrete, ZONES.walk[1], ZONES.bike[0], 3);
    band(G.bike, ZONES.bike[0], ZONES.bike[1], 3);
    band(G.concrete, ZONES.bike[1], ZONES.garden[0], 3);
    band(G.mosaic, ZONES.promenade[0], ZONES.wall, 5.4);

    const rows = [ZONES.garden[0], ZONES.garden[0] + 9, ZONES.garden[1] - 9, ZONES.garden[1]];
    const sandRows = [ZONES.wall + 0.2, ZONES.sandTop, ZONES.sandTop + 30, ZONES.waterline - 40, ZONES.waterline, ZONES.waterline + 62];
    for (const [x0, x1] of [[WEST_FAR, WORLD_WEST], ...landSpans(0.55)]) {
        const xs = cuts(x0, x1, 25);
        for (let i = 0; i < xs.length - 1; i++) {
            const mid = (xs[i] + xs[i + 1]) / 2;
            (gardenKind(mid) === 1 ? G.concrete : G.lawn).push(grid([xs[i], xs[i + 1]], rows, y, 4));
        }
        G.sand.push(grid(xs, sandRows, (x, z) => sandY(x, z) - DROP, 5.4));
        // piso das quadras
        G.inland.push(grid(xs, [INLAND, ZONES.inland, ZONES.cityWalk[0]], LAND_Y - 0.09, 6));
    }
    // o resto da ilha de São Vicente, até onde a névoa fecha o horizonte
    {
        const far = grid([WORLD_WEST - 900, WORLD_EAST], [-3800, INLAND + 0.5], LAND_Y - 0.12, 6);
        far.userData.real = true;
        G.inland.push(far);
    }

    // ---------- canais: calha e água vistas de longe ----------
    const water = [];
    for (const c of CANALS) {
        const hw = c.width / 2 + 0.55;
        const end = canalEnd(c);
        const zs = [INLAND, ZONES.inland, ZONES.cityWalk[0], ZONES.garden[0], ZONES.wall, end];
        for (const side of [-1, 1]) {
            // parede da calha, do piso até a água (a face olha para dentro do canal)
            const edge = c.x + side * hw;
            const xs = side < 0 ? [edge, edge + 0.01] : [edge - 0.01, edge];
            G.canal.push(grid(xs, zs, (x) => (x === edge ? y : -0.3), 2));
        }
        water.push(grid([c.x - hw, c.x + hw], zs, -0.3, 4));
    }

    // ---------- píeres: laje onde a plataforma avança sobre a areia e o mar ----------
    for (const p of PLATFORMS) {
        if (p.id !== 'emissario') {
            G.concrete.push(grid([p.x0, p.x1], [ZONES.wall, (ZONES.wall + p.z1) / 2, p.z1], y, 3));
            continue;
        }
        // o bowl da pista desce abaixo do piso: a laje de longe também tem o vão
        const h = skateHole();
        G.concrete.push(grid([p.x0, p.x1], [ZONES.wall, h.z0], y, 3), grid([p.x0, p.x1], [h.z1, p.z1], y, 3),
            grid([p.x0, h.x0], [h.z0, h.z1], y, 3), grid([h.x1, p.x1], [h.z0, h.z1], y, 3));
    }

    // ---------- ruas do mapa ----------
    const front = (x) => warpZ(x, ZONES.cityWalk[0]) - 0.2;
    for (const [kind, width] of Object.entries(ROAD_WIDTH)) {
        for (const road of REAL.roads[kind] || []) {
            const line = Array.isArray(road[2]) ? road[2] : road;
            const g = roadRibbon(line, width, LAND_Y - 0.012, front);
            if (g) G.roads.push(g);
            // passeio de 2,6 m de cada lado, por baixo da pista
            const side = kind === 'service' ? null : roadRibbon(line, width + 5.2, LAND_Y - 0.05, front);
            if (side) G.sides.push(side);
        }
    }

    const ground = new GroundBatch();
    ground.add(G.asphalt, S.asphalt);
    ground.add(G.roads, S.asphalt);
    ground.add(G.concrete, S.concrete, 0xdad6ce);
    ground.add(G.inland, S.concrete, 0xb9b4a9);
    ground.add(G.sides, S.concrete, 0xdad5ca);
    ground.add(G.canal, S.canal, 0xa9aaa0);
    ground.add(G.mosaic, S.mosaic);
    ground.add(G.bike, S.bike, 0xd2503c);
    ground.add(G.lawn, S.grass);
    ground.add(G.sand, S.sand);
    // uma malha só para a orla inteira: são ~15 mil triângulos, e fatiar para o descarte por
    // campo de visão custava até cinco draw calls para poupar poucos vértices
    const meshes = ground.build(surface, WEST_FAR, WORLD_EAST, 1);
    // desenhado depois dos setores: onde eles cobrem, o teste de profundidade descarta cedo
    for (const m of meshes) {
        m.renderOrder = 1;
        m.castShadow = false;
    }

    const merged = new THREE.BufferGeometry();
    const pos = [];
    const idx = [];
    for (const g of water) {
        const base = pos.length / 3;
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), warpZ(p.getX(i), p.getZ(i)));
        for (const i of g.index.array) idx.push(base + i);
        g.dispose();
    }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1).map((v) => v / 4), 2));
    merged.setIndex(idx);
    merged.computeVertexNormals();
    const canalWater = new THREE.Mesh(merged, canalMat);
    canalWater.name = 'canalFar';
    canalWater.renderOrder = 1;
    return [...meshes, canalWater];
}

/** Pontos de luz dos postes da orla inteira; `hole` esconde o trecho que os setores já acendem. */
function farLamps(quality) {
    const hole = { value: new THREE.Vector2(1, 0) };
    const list = [];
    for (let x = LAMPS.avenue.x0 + Math.ceil((WORLD_WEST - LAMPS.avenue.x0) / LAMPS.avenue.step) * LAMPS.avenue.step; x < WORLD_EAST; x += LAMPS.avenue.step) {
        for (const s of [-1, 1]) list.push(x, LAND_Y + 9.3, warpZ(x, LAMPS.avenue.z + s * 3.3), 2.2);
    }
    const sparse = quality.id === 'low' ? 2 : 1;
    for (const row of [LAMPS.walk, LAMPS.beach]) {
        for (let x = row.x0 + Math.ceil((WORLD_WEST - row.x0) / row.step) * row.step, k = 0; x < WORLD_EAST; x += row.step, k++) {
            if (k % sparse || (row === LAMPS.beach && !beachRowAt(x))) continue;
            list.push(x, LAND_Y + row.h, warpZ(x, row.z), 1.5);
        }
    }
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    geo.setAttribute('uv', quad.attributes.uv);
    geo.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(list), 4));
    geo.instanceCount = list.length / 4;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 9000);
    const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: glowTexture() }, uHole: hole, uOpacity: { value: 0 } },
        vertexShader: `
            attribute vec4 aLamp;
            uniform vec2 uHole;
            varying vec2 vUv;
            void main() {
                vUv = uv;
                vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
                vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
                // de longe o halo não encolhe abaixo de ~1,5 px: o poste vira um ponto de luz
                float dist = distance(cameraPosition, aLamp.xyz);
                float size = max(aLamp.w, dist * 0.0032);
                vec3 p = aLamp.xyz + (right * position.x + up * position.y) * size;
                gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
                if (aLamp.x > uHole.x && aLamp.x < uHole.y) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            }`,
        fragmentShader: `
            uniform sampler2D map;
            uniform float uOpacity;
            varying vec2 vUv;
            void main() {
                gl_FragColor = vec4(vec3(1.0, 0.925, 0.816) * texture2D(map, vUv).rgb * uOpacity, 1.0);
            }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'lampsFar';
    mesh.renderOrder = 10;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return { mesh, hole, mat };
}

/** Alamedas e copas do jardim vistas de longe. */
function farFlora(quality, hole) {
    const rnd = seeded(0xfa12);
    const inCanal = (x, m) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + m);
    const step = (quality.palms >= 240 ? 11 : quality.palms >= 160 ? 14 : 18) * 2;
    const palms = [];
    for (let x = WORLD_WEST + 8, k = 0; x < WORLD_EAST; x += step, k++) {
        const kind = gardenKind(x);
        if (inCanal(x, 3)) continue;
        if (kind !== 2) palms.push({ x, y: LAND_Y, z: ZONES.garden[0] + 1.6, rot: rnd() * 6.28, scale: 0.94 + rnd() * 0.2 });
        if (kind === 0 && gardenWidth(x) > 12) palms.push({ x: x + step / 2, y: LAND_Y, z: ZONES.garden[1] - 1.8, rot: rnd() * 6.28, scale: 0.86 + rnd() * 0.24 });
        if (k % 2 === 0) palms.push({ x: x + 4, y: LAND_Y, z: LAMPS.avenue.z, rot: rnd() * 6.28, scale: 0.82 + rnd() * 0.14 });
    }
    const trees = [];
    for (let x0 = WORLD_WEST; x0 < WORLD_EAST; x0 += 50) {
        const w = gardenWidth(x0 + 25);
        if (gardenKind(x0 + 25) !== 0 || w < 13) continue;
        const n = Math.round(((50 * w * quality.trees) / 14600) * 0.6);
        for (let k = 0; k < n; k++) {
            const x = x0 + rnd() * 50;
            if (inCanal(x, 4)) continue;
            trees.push({ x, y: LAND_Y, z: warpZ(x, ZONES.garden[0]) + 4.5 + rnd() * (gardenWidth(x) - 9), real: true, rot: rnd() * 6.28, scale: 0.9 + rnd() * 0.45 });
        }
    }
    const material = floraMaterial(hole);
    return [plant(farKit('palm'), palms, { cast: false, material }), plant(farKit('tree'), trees, { cast: false, material })].map((mesh) => {
        mesh.name = 'floraFar';
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        return mesh;
    });
}

export function createFar(quality) {
    const root = new THREE.Group();
    root.name = 'far';
    setRange(WORLD_WEST, WORLD_EAST, 0);
    root.add(...farGround());
    const lamps = farLamps(quality);
    root.add(lamps.mesh);
    root.add(...farFlora(quality, lamps.hole));
    setRange();
    return {
        root,
        /** Intervalo de setores montados em volta do foco: [primeiro, último] (índices). */
        setHole(first, last) {
            if (first > last) lamps.hole.value.set(1, 0);
            else lamps.hole.value.set(SECTOR_ORIGIN + first * SECTOR, SECTOR_ORIGIN + (last + 1) * SECTOR);
        },
        setNight(k) {
            lamps.mat.uniforms.uOpacity.value = k * 0.34;
            lamps.mesh.visible = k > 0.02;
        }
    };
}
