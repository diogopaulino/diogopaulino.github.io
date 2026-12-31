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
 *   interior       piso das quadras até 445 m da avenida e as ruas do mapa (REAL.roads), em
 *                  fitas com a largura da classe da via. Não há setor por cima: é o único
 *                  chão do interior. Daí até 3,8 km, um plano com telhados pintados
 *                  (cityQuilt) faz o resto da ilha.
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
import { rect, grid, cuts, landSpans, materials, BIKE_GREY } from './terrain.js';
import { createCanals, cutCanals } from './calha.js';
import { LAMPS, beachRowAt } from './lights.js';
import { glowTexture } from './props.js';
import { farKit, floraMaterial, plant } from './flora.js';
import { applyWorldUV, seeded } from '../../shared/gfx/core.js';

const DROP = 0.22;
/** Sobra do recorte do piso além da água (m): sob a borda da calha e, na pista, até o passeio. */
const BANK = 0.3;
const KERB = 1.25;
/** Onde acabam os prédios do mapa e começa a cidade pintada. */
const QUILT = -445;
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
        // na ponta cortada a fita não ganha a folga da junta, senão cobriria a pista da avenida
        let ea = h;
        let eb = h;
        if (az > la) {
            ea = 0;
            const t = (la - az) / ((bz - az) - (lb - la) || 1e-6);
            ax += (bx - ax) * t;
            az += (bz - az) * t;
        } else if (bz > lb) {
            eb = 0;
            const t = (lb - bz) / ((az - bz) - (la - lb) || 1e-6);
            bx += (ax - bx) * t;
            bz += (az - bz) * t;
        }
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const dx = (bx - ax) / len;
        const dz = (bz - az) / len;
        // meia largura a mais em cada ponta fecha a junta com o trecho seguinte
        const x0 = ax - dx * ea;
        const z0 = az - dz * ea;
        const x1 = bx + dx * eb;
        const z1 = bz + dz * eb;
        const k = pos.length / 3;
        // nenhum canto da fita passa do fundo da calçada (rua em ângulo ou quase paralela à avenida)
        for (const [px, pz] of [[x0 + dz * h, z0 - dx * h], [x0 - dz * h, z0 + dx * h], [x1 + dz * h, z1 - dx * h], [x1 - dz * h, z1 + dx * h]]) {
            pos.push(px, y, Math.min(pz, clip(px)));
        }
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
    const { surface } = materials();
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
    }
    // piso das quadras, já no corte real para abrir o vão dos canais
    for (const [x0, x1] of [[WEST_FAR, WORLD_WEST], [WORLD_WEST, WORLD_EAST]]) {
        const g = grid(cuts(x0, x1, 25), [QUILT, ZONES.inland, ZONES.cityWalk[0]], LAND_Y - 0.09, 6);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, warpZ(p.getX(i), p.getZ(i)));
        g.userData.real = true;
        G.inland.push(cutCanals(g, BANK));
    }
    // ---------- canais, da avenida ao mar: calha e água vistas de longe (cidade: calha.js) ----------
    const water = [];
    for (const c of CANALS) {
        const hw = c.width / 2 + 0.2; // dentro da espessura da parede de perto
        const end = canalEnd(c);
        const zs = [ZONES.cityWalk[0], ZONES.garden[0], ZONES.wall];
        for (let z = ZONES.wall + 14; z < end; z += 14) zs.push(z);
        zs.push(end);
        // na praia o topo da calha acompanha a areia, como na malha de perto
        const top = (z) => (z <= ZONES.wall ? y : sandY(c.x, z) + 0.28 - DROP);
        for (const side of [-1, 1]) {
            const edge = c.x + side * hw;
            const inner = edge - side * 0.01;
            const brim = c.x + side * (c.width / 2 + 0.55);
            const span = (a, b) => [Math.min(a, b), Math.max(a, b)];
            // parede, do topo até a água (a face olha para dentro do canal), e a borda dela
            G.canal.push(grid(span(edge, inner), zs, (x, z) => (x === edge ? top(z) : -0.3), 2),
                grid(span(brim, edge), zs, (x, z) => top(z), 2));
        }
        water.push(grid([c.x - hw, c.x + hw], zs, (x, z) => Math.min(-0.3, top(z) - 0.4), 4));
    }

    // ---------- píeres: laje onde a plataforma avança sobre a areia e o mar ----------
    for (const p of PLATFORMS) {
        if (p.area) {
            const g = new THREE.ShapeGeometry(new THREE.Shape(p.area.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0);
            g.userData.real = true;
            G.concrete.push(applyWorldUV(g, 3));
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
            if (g) G.roads.push(cutCanals(g, KERB));
            // passeio de 2,6 m de cada lado, por baixo da pista
            const side = kind === 'service' ? null : roadRibbon(line, width + 5.2, LAND_Y - 0.05, front);
            if (side) G.sides.push(cutCanals(side, BANK));
        }
    }

    const ground = new GroundBatch();
    ground.add(G.asphalt, S.asphalt);
    ground.add(G.roads, S.asphalt);
    ground.add(G.concrete, S.concrete, 0xdad6ce);
    ground.add(G.inland, S.concrete, 0xb9b4a9);
    ground.add(G.sides, S.concrete, 0xdad5ca);
    ground.add(G.canal, S.canal, 0xc9c7ba);
    ground.add(G.mosaic, S.mosaic);
    ground.add(G.bike, S.bike, BIKE_GREY);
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
    const canalWater = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0x2f3a2c, roughness: 0.22, envMapIntensity: 0.6 }));
    canalWater.name = 'canalFar';
    canalWater.renderOrder = 1;
    return [...meshes, canalWater];
}

/**
 * O resto da ilha visto do alto: quadras de ~100 × 88 m com lotes, telhados, copas e a sombra
 * dos prédios, pintadas num ladrilho de 900 m. Desenho genérico, não é o traçado do mapa.
 */
function cityQuilt(quality) {
    const M = 900;
    const N = quality.id === 'low' ? 1024 : 2048;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    g.scale(N / M, N / M);
    const rnd = seeded(0x5a27);
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    g.fillStyle = '#6d6e6c';
    g.fillRect(0, 0, M, M);
    const ROOF = ['#a4674a', '#93573e', '#b0785a', '#9c6a52', '#8d8a84', '#b9b5ab', '#a39d92', '#c9c5bb', '#7d7a76', '#8f9698'];
    const leaf = (x, y, r) => {
        g.fillStyle = pick(['#3c5a2c', '#49682f', '#2f4c28']);
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
    };
    for (let bx = 0; bx < 9; bx++) for (let by = 0; by < 10; by++) {
        const x0 = bx * 100 + 5;
        const y0 = by * 90 + 5;
        g.fillStyle = '#a9a59b';
        g.fillRect(x0, y0, 90, 80);
        for (const row of [0, 1]) {
            for (let x = x0 + 2; x < x0 + 86;) {
                const tower = rnd() < 0.13;
                const w = Math.min(x0 + 88 - x, tower ? 16 + rnd() * 8 : 8 + rnd() * 9);
                const d = tower ? 20 + rnd() * 9 : 20 + rnd() * 16;
                const y = row ? y0 + 78 - d : y0 + 2;
                if (w < 5) break;
                g.fillStyle = 'rgba(28,32,40,0.5)';
                const s = tower ? 11 + rnd() * 12 : 2.2;
                g.fillRect(x + 1.5, y + 1.5, w - 1 + s * 0.6, d + s * 0.7);
                g.fillStyle = tower ? pick(['#cfcbc2', '#bdb9b0', '#d8d4ca']) : pick(ROOF);
                g.fillRect(x + 0.6, y, w - 1.2, d);
                if (tower) {
                    g.fillStyle = '#8c8982';
                    g.fillRect(x + w * 0.3, y + d * 0.3, w * 0.4, d * 0.35);
                } else {
                    // água do telhado virada para a sombra
                    g.fillStyle = 'rgba(0,0,0,0.16)';
                    g.fillRect(x + w / 2, y, w / 2 - 0.6, d);
                }
                if (rnd() < 0.3) leaf(x + w * rnd(), y0 + 40 + (rnd() - 0.5) * 8, 2 + rnd() * 2.4);
                x += w;
            }
        }
        for (let k = 0; k < 7; k++) leaf(x0 + rnd() * 90, y0 + (rnd() < 0.5 ? -0.5 : 80.5), 1.6 + rnd() * 1.6);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    const x0 = WORLD_WEST - 900;
    const z0 = -3800;
    const geo = new THREE.PlaneGeometry(WORLD_EAST - x0, QUILT + 0.5 - z0).rotateX(-Math.PI / 2)
        .translate((x0 + WORLD_EAST) / 2, LAND_Y - 0.12, (z0 + QUILT + 0.5) / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) geo.attributes.uv.setXY(i, p.getX(i) / M, -p.getZ(i) / M);
    const mesh = new THREE.Mesh(cutCanals(geo, BANK), new THREE.MeshLambertMaterial({ map }));
    mesh.name = 'cidadeFar';
    mesh.renderOrder = 1;
    return mesh;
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
    root.add(...farGround(), cityQuilt(quality), createCanals(materials().surface));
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
