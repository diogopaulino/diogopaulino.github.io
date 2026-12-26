/**
 * Terreno da orla: pistas com trilhas polidas de pneus, calçadão de pedra portuguesa
 * com friso de borda, ciclovia vermelha com faixas brancas,
 * gramado dos jardins (caminhos sinuosos e canteiros bordados de branco), passeio da
 * praia, mureta e balaustrada histórica da Ponta da Praia, areia batida de Santos com
 * espraiamento reflexivo dinâmico e os canais 1–7 (calha, pontes, passarelas e comportas).
 *
 * Aqui só a geometria. Material, texturas e pintura do chão ficam em ground.js: a malha
 * inteira sai em poucas fatias de um material (a água dos canais é a única exceção).
 * Lajes horizontais recebem sombra sem auto-projetar (elimina shadow acne rasante).
 *
 * Um setor por chamada: `createTerrain` desenha só [X_WEST, X_EAST] (176 m), no corte
 * canônico. Toda faixa é cortada na malha global de 12,5 m, metade do passo do corte real,
 * para a deformação de ground.js seguir o mapa sem fresta entre faixas nem entre setores.
 * Tudo que se repete ao longo da orla (acessos da mureta, travessas do jardim) vem de uma
 * malha global em x, e não de um contador por setor, então a emenda não duplica nem pula.
 *
 * Do mapa (orla-real.js): faixas de pedestres da avenida, bocas das ruas que chegam à
 * calçada dos prédios e a largura do jardim que decide onde cabem os caminhos.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, textureSet } from '../../shared/gfx/textures.js';
import { applyWorldUV, fbm2, seeded } from '../../shared/gfx/core.js';
import { GroundBatch, S, groundMaterial } from './ground.js';
import {
    ZONES, CANALS, LAND_Y, SAND_Y0, sandY, shoreline, canalEnd, FOOTBRIDGE_Z, PLATFORMS, GARDEN_KEEPOUT, X_WEST, X_EAST,
    SECTOR_SEED, WORLD_EAST, S0, PROFILE_X0, GARDEN_EDGE, warpZ, unwarpZ, gardenKind, gardenWidth, hasSand, canalsHere
} from './config.js';
import { REAL } from './orla-real.js';
import { kioskSpots, postoSpots, KIOSK_Z } from './props.js';

export { X_WEST, X_EAST };
const ROAD_Y = LAND_Y - 0.14;

/** Cortes em x de um trecho: as duas pontas e a malha global de `step` metros entre elas. */
function cuts(x0, x1, step = 12.5) {
    const out = [x0];
    for (let x = Math.ceil((x0 - PROFILE_X0) / step + 1e-6) * step + PROFILE_X0; x < x1 - 1e-6; x += step) out.push(x);
    out.push(x1);
    return out;
}

/** Malha horizontal com colunas em `xs` e fileiras em `zs`; `y` é a cota ou y(x, z). */
function grid(xs, zs, y, uvScale) {
    const pos = new Float32Array(xs.length * zs.length * 3);
    const uv = new Float32Array(xs.length * zs.length * 2);
    const idx = [];
    let k = 0;
    for (let j = 0; j < zs.length; j++) {
        for (let i = 0; i < xs.length; i++, k++) {
            pos[k * 3] = xs[i];
            pos[k * 3 + 1] = typeof y === 'number' ? y : y(xs[i], zs[j]);
            pos[k * 3 + 2] = zs[j];
            uv[k * 2] = xs[i] / uvScale;
            uv[k * 2 + 1] = zs[j] / uvScale;
            if (i && j) {
                const a = k - xs.length - 1;
                idx.push(a, k - 1, a + 1, a + 1, k - 1, k);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Retângulo horizontal indexado com UV em metros, cortado na malha global em x. */
function rect(x0, x1, z0, z1, y, uvScale, zs = [z0, z1]) {
    return grid(cuts(x0, x1), zs, y, uvScale);
}

/** Peça que vai inteira para onde o z canônico `anchor` cai no corte real (ver ground.js). */
const anchored = (g, anchor) => {
    g.userData.anchor = anchor;
    return g;
};
/** Viga comprida ao longo de x, em lances da malha global para acompanhar o corte real. */
function beam(list, x0, x1, y0, y1, z0, z1, uvScale, anchor) {
    const xs = cuts(x0, x1);
    for (let i = 0; i < xs.length - 1; i++) {
        const g = box(xs[i], xs[i + 1], y0, y1, z0, z1, uvScale);
        list.push(anchor === undefined ? g : anchored(g, anchor));
    }
}

function box(x0, x1, y0, y1, z0, z1, uvScale = 2) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return applyWorldUV(g, uvScale);
}

/**
 * Anel baixo de concreto branco + terra escura para os canteiros ornamentais dos jardins.
 * (cx, cz) já no corte real: o canteiro não estica com o jardim.
 */
function flowerBedGeometry(cx, cz, rx, rz, rot, curbList, soilList) {
    const seg = 22;
    const w = 0.14;
    const y0 = LAND_Y + 0.015;
    const y1 = LAND_Y + 0.115;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const tx = (lx, lz) => cx + lx * c - lz * s;
    const tz = (lx, lz) => cz + lx * s + lz * c;

    // Bordadura branca chanfrada (anel fechado indexado)
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const ix = (rx - w) * ca, iz = (rz - w) * sa;
        const ox = (rx + w) * ca, oz = (rz + w) * sa;
        // 4 vértices por fatia: interno base, interno topo, externo topo, externo base
        pos.push(
            tx(ix, iz), y0, tz(ix, iz),
            tx(ix, iz), y1, tz(ix, iz),
            tx(ox, oz), y1, tz(ox, oz),
            tx(ox, oz), y0, tz(ox, oz)
        );
        const u = (i / seg) * 4;
        uv.push(u, 0, u, 0.12, u, 0.26, u, 0.38);
        if (i < seg) {
            const b = i * 4;
            // face interna, topo e face externa
            idx.push(
                b, b + 4, b + 1, b + 1, b + 4, b + 5,
                b + 1, b + 5, b + 2, b + 2, b + 5, b + 6,
                b + 2, b + 6, b + 3, b + 3, b + 6, b + 7
            );
        }
    }
    const curb = new THREE.BufferGeometry();
    curb.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    curb.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    curb.setIndex(idx);
    curb.computeVertexNormals();
    curb.userData.real = true;
    curbList.push(curb);

    // Substrato escuro de terra adubada dentro do canteiro
    const sp = [cx, LAND_Y + 0.058, cz];
    const suv = [cx / 2, cz / 2];
    const sidx = [];
    for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const px = tx((rx - w * 0.5) * Math.cos(a), (rz - w * 0.5) * Math.sin(a));
        const pz = tz((rx - w * 0.5) * Math.cos(a), (rz - w * 0.5) * Math.sin(a));
        sp.push(px, LAND_Y + 0.048, pz);
        suv.push(px / 2, pz / 2);
        if (i < seg) sidx.push(0, i + 2, i + 1);
    }
    const soil = new THREE.BufferGeometry();
    soil.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    soil.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
    soil.setIndex(sidx);
    soil.computeVertexNormals();
    soil.userData.real = true;
    soilList.push(soil);
}

// Balaustrada histórica da Ponta da Praia: vãos circulares reais na alvenaria,
// pilaretes clássicos com capitel moldurado e guarda-corpo superior boleado.
function balustrade(parts, curbParts, x0, x1) {
    const span = x1 - x0;
    const n = Math.max(1, Math.round(span / 3.5));
    const step = span / n;
    const z = ZONES.wall;
    const member = (list, a, b, y0, y1, r) => list.push(box(a, b, LAND_Y + y0, LAND_Y + y1, z - r, z + r));
    member(parts, x0, x1, 0, 0.18, 0.19);
    member(curbParts, x0, x1, 0.79, 0.93, 0.21);
    member(curbParts, x0, x1, 0.93, 0.98, 0.17);
    for (let i = 0; i <= n; i++) {
        const x = x0 + 0.16 + (span - 0.32) * i / n;
        member(parts, x - 0.16, x + 0.16, 0, 1.01, 0.23);
        member(curbParts, x - 0.21, x + 0.21, 1.01, 1.09, 0.27);
        member(curbParts, x - 0.12, x + 0.12, 1.09, 1.15, 0.18);
    }
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    profile.lineTo(0, 0.61);
    profile.lineTo(span, 0.61);
    profile.lineTo(span, 0);
    profile.closePath();
    const count = Math.max(1, Math.floor((step - 0.62) / 0.48));
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < count; j++) {
            const hole = new THREE.Path();
            const x = i * step + 0.31 + (j + 0.5) * (step - 0.62) / count;
            hole.absarc(x, 0.305, 0.185, 0, Math.PI * 2, false);
            profile.holes.push(hole);
        }
    }
    const panel = new THREE.ExtrudeGeometry(profile, { depth: 0.18, bevelEnabled: false, curveSegments: 7 });
    panel.translate(x0, LAND_Y + 0.18, z - 0.09);
    parts.push(applyWorldUV(panel, 1.6));
}

/** Faixas de X livres de canal dentro do setor (para gramado e areia). */
function landSpans(margin = 0) {
    const spans = [];
    let x = X_WEST;
    for (const c of canalsHere(margin + 1)) {
        const a = c.x - c.width / 2 - margin;
        if (a > x) spans.push([x, Math.min(a, X_EAST)]);
        x = Math.max(x, c.x + c.width / 2 + margin);
    }
    if (x < X_EAST) spans.push([x, X_EAST]);
    return spans;
}

/** Fita indexada ao longo de X seguindo z = f(x), já no corte real. */
function ribbon(x0, x1, zFn, width, y, uvScale, step = 2.5) {
    const n = Math.max(2, Math.ceil((x1 - x0) / step));
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const z = zFn(x);
        const dz = (zFn(x + 0.5) - zFn(x - 0.5));
        const il = 1 / Math.hypot(1, dz);
        const nx = -dz * il;
        const nz = il;
        for (const s of [-0.5, 0.5]) {
            const px = x + nx * width * s;
            const pz = z + nz * width * s;
            pos.push(px, y, pz);
            uv.push(px / uvScale, pz / uvScale);
        }
        if (i < n) {
            const a = i * 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.real = true;
    return g;
}

/**
 * Caminhos sinuosos do jardim, em z real. O A corre a ~10 m do calçadão e o B a ~8 m do
 * passeio da praia, sempre com as medidas reais; onde o jardim estreita os dois se
 * aproximam do meio, e abaixo de 20 m de largura sobra um só.
 */
export function pathA(x) {
    const w = gardenWidth(x);
    const k = Math.min(1, w / 33);
    return warpZ(x, ZONES.garden[0]) + Math.min(w * 0.36, 10.5 + Math.sin(x / 23) * 5.2 * k);
}
export function pathB(x) {
    const w = gardenWidth(x);
    const k = Math.min(1, w / 33);
    return warpZ(x, ZONES.garden[1]) - Math.min(w * 0.3, 8 + Math.sin(x / 31 + 1.3) * 3.6 * k);
}
/** Os mesmos caminhos no corte canônico (multidão, bancos). */
export const gardenPathA = (x) => unwarpZ(x, pathA(x));
export const gardenPathB = (x) => unwarpZ(x, pathB(x));
/** Há dois caminhos naquele x? (jardim com pelo menos 20 m) */
export const twoPaths = (x) => gardenWidth(x) >= 20;

function inCanal(x, margin = 0) {
    return CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + margin);
}

const near = (list, x, d) => {
    for (let i = 0; i < list.length; i++) if (Math.abs(list[i] - x) < d) return true;
    return false;
};
/** Pontos da malha global `phase + k·step` dentro de [x0, x1). */
function lattice(step, phase, x0 = X_WEST, x1 = X_EAST) {
    const out = [];
    for (let k = Math.ceil((x0 - phase) / step - 1e-9); phase + k * step < x1 - 1e-9; k++) out.push(phase + k * step);
    return out;
}

/** Faixas de pedestres da avenida (x), do mapa: as travessias a menos de 16 m do eixo. */
export const CROSSINGS = (() => {
    const xs = REAL.infra.crossing.filter((p) => Math.abs(p[1]) < 16).map((p) => p[0] - S0).sort((a, b) => a - b);
    const out = [];
    for (const x of xs) if (!out.length || x - out[out.length - 1] > 9) out.push(Math.round(x * 2) / 2);
    return out;
})();
/** Bocas das ruas na calçada dos prédios: { x, half } com a meia largura do leito. */
export const MOUTHS = [
    ...REAL.streets.filter((r) => r[3] !== 'sea' && r[7] < -14).map((r) => ({ x: r[0] - S0, half: r[5] / 2 + 0.4, name: r[1] })),
    ...CANALS.map((c) => ({ x: c.x, half: c.gap / 2 + 4.6, name: c.avenue, canal: true }))
].sort((a, b) => a.x - b.x);

/** Acessos da mureta à areia: malha global de 34 m, fora de canal, plataforma e cais. */
const OPEN_STEP = 34;
export function openingsIn(x0, x1) {
    return lattice(OPEN_STEP, 8, x0, x1).filter((x) => hasSand(x) && !inCanal(x, 8)
        && !PLATFORMS.some((p) => x > p.x0 - 3 && x < p.x1 + 3));
}
/** Há passagem na mureta em x? */
export function isOpening(x, half = 1.5) {
    const k = Math.round((x - 8) / OPEN_STEP) * OPEN_STEP + 8;
    return Math.abs(x - k) < half && openingsIn(k - 0.5, k + 0.5).length > 0;
}
/** Travessas do jardim (do calçadão ao passeio da praia): malha global de 31 m. */
export function crossPathsIn(x0, x1) {
    return lattice(31, 3, x0, x1).filter((x) => gardenKind(x) === 0 && !inCanal(x, 9));
}

let shared = null;
function materials() {
    if (shared) return shared;
    const uTime = { value: 0 };
    const canalNormal = textureSet('waterNormal').normalMap.clone();
    canalNormal.needsUpdate = true;
    // água de canal urbano: turva, esverdeada, com reflexo só no ângulo rasante
    const canalMat = new THREE.MeshStandardMaterial({ color: 0x333a26, roughness: 0.12, envMapIntensity: 0.62, normalMap: canalNormal });
    canalMat.normalScale.set(0.16, 0.16);
    return shared = { uTime, canalNormal, canalMat, surface: groundMaterial(512, uTime) };
}
/** Avança a animação do chão (espraiamento na areia) e da água dos canais. */
export function updateTerrain(t) {
    if (!shared) return;
    shared.uTime.value = t;
    shared.canalNormal.offset.set(t * 0.012, t * 0.035);
}

export function createTerrain(quality) {
    const root = new THREE.Group();
    root.name = 'terrain';
    const { surface, canalMat } = materials();
    const G = {
        asphalt: [], concreteFlat: [], concreteCast: [], mosaic: [], bike: [], lawn: [], sand: [],
        curb: [], wall: [], path: [], soil: [], crosswalk: [], avenue: [], canal: [], inland: [], rail: []
    };
    const canals = canalsHere(14);
    const kindAt = (a, b) => gardenKind((a + b) / 2);

    // ---------- faixas contínuas (horizontais: não auto-projetam sombra) ----------
    // calçada dos prédios, aberta na boca de cada rua do mapa
    {
        let from = X_WEST;
        for (const m of [...MOUTHS.filter((q) => q.x + q.half > X_WEST && q.x - q.half < X_EAST), { x: X_EAST + 1e3, half: 0 }]) {
            const to = Math.min(X_EAST, m.x - m.half);
            if (to > from + 0.05) {
                G.concreteFlat.push(rect(from, to, ZONES.cityWalk[0], ZONES.cityWalk[1], LAND_Y, 3));
                beam(G.curb, from, to, ROAD_Y - 0.1, LAND_Y, ZONES.roadN[0] - 0.25, ZONES.roadN[0], 1.2);
            }
            const a = Math.max(X_WEST, m.x - m.half);
            const b = Math.min(X_EAST, m.x + m.half);
            if (b > a && !m.canal) G.asphalt.push(rect(a, b, ZONES.cityWalk[0], ZONES.roadN[0], ROAD_Y, 5));
            from = Math.max(from, m.x + m.half);
        }
    }
    G.mosaic.push(rect(X_WEST, X_EAST, ZONES.walk[0], ZONES.walk[1], LAND_Y, 5.4));
    G.concreteFlat.push(rect(X_WEST, X_EAST, ZONES.walk[1], ZONES.bike[0], LAND_Y, 3));
    G.bike.push(rect(X_WEST, X_EAST, ZONES.bike[0], ZONES.bike[1], LAND_Y - 0.02, 3));
    G.concreteFlat.push(rect(X_WEST, X_EAST, ZONES.bike[1], ZONES.garden[0], LAND_Y, 3));
    G.mosaic.push(rect(X_WEST, X_EAST, ZONES.promenade[0], ZONES.wall, LAND_Y, 5.4));
    // o canteiro central vai de guia a guia: onde as pistas se afastam ele vira praça gramada
    G.lawn.push(rect(X_WEST, X_EAST, ZONES.median[0], ZONES.median[1], LAND_Y + 0.04, 4));

    // guias (meio-fio): as do canteiro são ancoradas na borda da pista para não esticar com ele
    beam(G.curb, X_WEST, X_EAST, ROAD_Y - 0.1, LAND_Y + 0.05, ZONES.roadN[1], ZONES.roadN[1] + 0.25, 1.2, ZONES.roadN[1]);
    beam(G.curb, X_WEST, X_EAST, ROAD_Y - 0.1, LAND_Y + 0.05, ZONES.roadS[0] - 0.25, ZONES.roadS[0], 1.2, ZONES.roadS[0]);
    beam(G.curb, X_WEST, X_EAST, ROAD_Y - 0.1, LAND_Y, ZONES.roadS[1], ZONES.roadS[1] + 0.25, 1.2);

    // Pista em trechos: a faixa de pedestres é um trecho próprio da malha, pintado no material.
    const crossings = CROSSINGS.filter((x) => x > X_WEST - 2 && x < X_EAST + 2);
    {
        let from = X_WEST;
        for (const x of [...crossings, X_EAST + 1e3]) {
            const to = Math.min(x - 2, X_EAST);
            for (const [z0, z1] of [ZONES.roadN, ZONES.roadS]) {
                if (to > from) G.asphalt.push(rect(from, to, z0, z1, ROAD_Y, 5));
                const a = Math.max(X_WEST, x - 2);
                const b = Math.min(X_EAST, x + 2);
                if (b > a) G.crosswalk.push(rect(a, b, z0, z1, ROAD_Y, 5));
            }
            from = Math.max(from, x + 2);
        }
    }

    // ---------- jardins ----------
    const gardenRows = [ZONES.garden[0], ZONES.garden[0] + GARDEN_EDGE, ZONES.garden[1] - GARDEN_EDGE, ZONES.garden[1]];
    for (const [x0, x1] of landSpans(0.55)) {
        // faixa construída do José Menino (prédios entre a avenida e a areia): piso, não gramado
        const xs = cuts(x0, x1);
        for (let i = 0; i < xs.length - 1; i++) {
            const built = kindAt(xs[i], xs[i + 1]) === 1;
            (built ? G.concreteFlat : G.lawn).push(grid([xs[i], xs[i + 1]], gardenRows, LAND_Y + (built ? 0 : 0.02), built ? 3 : 4));
        }
        // caminhos só onde há jardim de verdade
        let run = null;
        for (const x of [...cuts(x0 + 0.4, x1 - 0.4, 6.25), null]) {
            const ok = x !== null && gardenKind(x) === 0;
            if (ok && run === null) run = x;
            if ((!ok || x === x1 - 0.4) && run !== null) {
                const end = ok ? x : Math.max(run, x ?? x1 - 0.4);
                if (end - run > 3) {
                    G.path.push(ribbon(run, end, pathA, 2.4, LAND_Y + 0.045, 3));
                    if (twoPaths((run + end) / 2)) G.path.push(ribbon(run, end, pathB, 2.0, LAND_Y + 0.045, 3));
                }
                run = null;
            }
        }
    }
    const crossPaths = crossPathsIn(X_WEST, X_EAST);
    for (const x of crossPaths) G.path.push(grid([x - 1.3, x + 1.3], gardenRows, LAND_Y + 0.05, 3));

    // ---------- mureta com acessos à areia ----------
    const openings = openingsIn(X_WEST, X_EAST);
    // vizinhos de setor também contam para quem testa "perto de um acesso"
    const openingsNear = openingsIn(X_WEST - 40, X_EAST + 40);

    // Canteiros ornamentais com bordadura branca (assinatura dos Jardins da Orla de Santos)
    const flowerBeds = [];
    {
        const kiosks = kioskSpots();
        const postos = postoSpots();
        const keepout = (x, z, m) => GARDEN_KEEPOUT.some((k) => (k.r
            ? (x - k.x) ** 2 + (z - k.z) ** 2 < (k.r + m) ** 2
            : x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m));
        const bedStep = (quality?.shrubs ?? 520) > 700 ? 17 : (quality?.shrubs ?? 520) > 400 ? 23 : 36;
        const allCross = crossPathsIn(X_WEST - 12, X_EAST + 12);
        for (const bx of lattice(bedStep, 5)) {
            const idx = Math.round((bx - 5) / bedStep);
            const bedRnd = seeded(0x4f1b + idx * 7919);
            if (gardenKind(bx) !== 0 || gardenWidth(bx) < 16) continue;
            const useA = (((idx % 2) + 2) % 2 === 0) || !twoPaths(bx);
            const side = (((idx % 4) + 4) % 4 < 2) ? 1 : -1;
            const path = useA ? pathA : pathB;
            const rx = 2.6 + bedRnd() * 1.4;
            const rz = 1.25 + bedRnd() * 0.55;
            // em z real: o canteiro guarda a distância ao caminho, qualquer que seja a largura do jardim
            const cz = path(bx) + side * (3.6 + bedRnd() * 0.9);
            const g0 = warpZ(bx, ZONES.garden[0]);
            const g1 = warpZ(bx, ZONES.garden[1]);
            if (cz - rz < g0 + 1.2 || cz + rz > g1 - 1.4) continue;
            const zc = unwarpZ(bx, cz);
            if (inCanal(bx, rx + 2.2) || keepout(bx, zc, rx + 1.4)) continue;
            if (near(allCross, bx, rx + 2.1)) continue;
            if (kiosks.some((k) => Math.abs(bx - k.x) < 9 + rx && zc > KIOSK_Z - 9 - rz)) continue;
            if (postos.some((q) => Math.abs(bx - q.x) < 6 + rx && zc > q.z - 5 - rz)) continue;
            if (Math.abs(cz - pathA(bx)) < rz + 1.55 || (twoPaths(bx) && Math.abs(cz - pathB(bx)) < rz + 1.35)) continue;
            const rot = Math.atan2((path(bx + 1) - path(bx - 1)) * 0.5, 1);
            flowerBedGeometry(bx, cz, rx, rz, rot, G.curb, G.soil);
            flowerBeds.push({ x: bx, z: cz, rx: rx - 0.25, rz: rz - 0.22, rot, variant: 1 + (((idx % 3) + 3) % 3) });
        }
    }

    // Onde há areia: mureta baixa de sentar. No cais da Ponta da Praia: balaustrada histórica
    // sobre o muro, que desce até a água.
    const wallTop = LAND_Y + 0.62;
    {
        let wx = X_WEST;
        const wallCuts = [
            ...openings.map((x) => [x - 1.8, x + 1.8]),
            ...canals.map((c) => [c.x - c.width / 2 - 0.4, c.x + c.width / 2 + 0.4]),
            ...PLATFORMS.map((p) => [p.x0, p.x1])
        ].filter(([a, b]) => b > X_WEST && a < X_EAST).sort((a, b) => a[0] - b[0]);
        for (const [a0, b] of [...wallCuts, [X_EAST, X_EAST]]) {
            const a = Math.min(a0, X_EAST);
            const xs = a > wx ? cuts(wx, a) : [];
            for (let i = 0; i < xs.length - 1; i++) {
                const [p, q] = [xs[i], xs[i + 1]];
                if (q - p < 0.3) continue;
                if (!hasSand((p + q) / 2)) {
                    G.wall.push(box(p, q, -2, LAND_Y, ZONES.wall - 0.22, ZONES.wall + 0.22, 1.6));
                    if (q - p > 1.1) balustrade(G.wall, G.curb, p, q);
                } else {
                    G.wall.push(box(p, q, SAND_Y0 - 0.9, wallTop, ZONES.wall - 0.22, ZONES.wall + 0.22, 1.6));
                    G.curb.push(box(p, q, wallTop, wallTop + 0.08, ZONES.wall - 0.31, ZONES.wall + 0.31, 1.2));
                }
            }
            wx = Math.max(wx, b);
        }
    }
    // rampas de acesso
    for (const x of openings) {
        const g = new THREE.PlaneGeometry(3.6, 2.0, 1, 1);
        g.rotateX(-Math.PI / 2);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const z = p.getZ(i);
            p.setY(i, z < 0 ? LAND_Y : SAND_Y0 + 0.03);
        }
        g.translate(x, 0, ZONES.wall + 0.75);
        g.computeVertexNormals();
        G.concreteFlat.push(applyWorldUV(g, 3));
    }

    // ---------- areia ----------
    // fileiras em z: mais juntas no alto da praia (dunas) e na arrebentação
    const sandRows = (z0) => {
        const rows = [z0];
        for (let z = Math.max(z0 + 0.6, ZONES.sandTop); z < ZONES.waterline + 62; z += z < ZONES.sandTop + 24 ? 3 : z < ZONES.waterline - 30 ? 9 : 5) rows.push(z);
        return rows;
    };
    const sandPatch = (x0, x1, z0) => {
        if (x1 - x0 < 0.05) return;
        G.sand.push(grid(cuts(x0, x1, 6.25), sandRows(z0), (x, z) => {
            const shore = shoreline(x);
            const dune = (fbm2(x * 0.05, z * 0.05, 3, 0, 7) - 0.5) * 0.14
                * Math.min(1, Math.max(0, (z - z0) / 6))
                * Math.max(0, Math.min(1, (shore - 14 - z) / 12));
            return sandY(x, z) + dune;
        }, 5.4));
    };
    for (const [x0, x1] of landSpans()) sandPatch(x0, x1, ZONES.wall + 0.2);
    for (const c of canals) sandPatch(Math.max(X_WEST, c.x - c.width / 2), Math.min(X_EAST, c.x + c.width / 2), canalEnd(c));

    // ---------- canais 1–7 ----------
    // o canal pertence ao setor que contém o seu eixo
    const canalWater = [];
    for (const c of canals) {
        if (c.x < X_WEST || c.x >= X_EAST) continue;
        const hw = c.width / 2;
        const t = 0.42; // espessura da parede da calha
        const zN = ZONES.inland;
        const zS = canalEnd(c);
        const floorY = 0;
        // Na praia a parede da calha acompanha a areia de forma baixa e realista (+0,28 m),
        // sem criar muralhas altas sobre a faixa de areia.
        const topAt = (z) => (z <= ZONES.wall ? LAND_Y : sandY(c.x, z) + 0.28);
        const beachSteps = [];
        for (let zz = ZONES.wall + 8; zz < zS - 3; zz += 9) beachSteps.push(zz);
        const zCuts = [zN, ZONES.cityWalk[0], ZONES.garden[0], ZONES.promenade[0], ZONES.wall, ...beachSteps, zS];
        for (let i = 0; i < zCuts.length - 1; i++) {
            const za = zCuts[i];
            const zb = zCuts[i + 1];
            // sob a avenida e o passeio a parede para embaixo da laje, sem aflorar no piso
            const under = i === 1 ? ROAD_Y - 0.05 : i === 3 ? LAND_Y - 0.05 : 0;
            const ya = under || topAt(za + 0.01);
            const yb = under || topAt(zb);
            for (const s of [-1, 1]) {
                const g = new THREE.BoxGeometry(t, 1, zb - za);
                const p = g.attributes.position;
                for (let k = 0; k < p.count; k++) {
                    const top = p.getY(k) > 0;
                    const zz = p.getZ(k) > 0 ? zb : za;
                    p.setY(k, top ? (zz === zb ? yb : ya) : floorY - 0.4);
                    p.setZ(k, zz);
                    p.setX(k, c.x + s * (hw + t / 2) + p.getX(k));
                }
                g.computeVertexNormals();
                G.canal.push(applyWorldUV(g, 2.4));
            }
        }
        G.canal.push(grid([c.x - hw, c.x + hw], zCuts, floorY, 2.4));
        canalWater.push(grid([c.x - hw, c.x + hw], [zN, ZONES.cityWalk[0], ZONES.garden[0], ZONES.promenade[0], ZONES.wall], floorY + 0.9, 4));
        if (zS > ZONES.wall + 0.3) {
            const rows = [];
            for (let k = 0; k <= 14; k++) rows.push(ZONES.wall + ((zS - ZONES.wall) * k) / 14);
            canalWater.push(grid([c.x - hw, c.x + hw], rows, (x, z) => Math.min(floorY + 0.9, sandY(c.x, z) + 0.04), 4));
        }

        // lajes estruturais das pontes e passarela em arco suave no jardim
        const slab = (z0, z1, thick = 0.55) => G.concreteCast.push(box(c.x - hw - 0.5, c.x + hw + 0.5, LAND_Y - thick, ROAD_Y - 0.02, z0, z1, 3));
        slab(ZONES.cityWalk[0], ZONES.garden[0]);
        slab(ZONES.promenade[0], ZONES.wall + 0.25);
        {
            const [b0, b1] = FOOTBRIDGE_Z;
            const spanW = c.width + 2.4;
            const g = new THREE.BoxGeometry(spanW, 0.28, b1 - b0, 14, 1, 1);
            const p = g.attributes.position;
            for (let k = 0; k < p.count; k++) {
                const u = p.getX(k) / (spanW / 2);
                p.setY(k, p.getY(k) + (1 - u * u) * 0.42);
            }
            g.translate(c.x, LAND_Y - 0.11, (b0 + b1) / 2);
            g.computeVertexNormals();
            G.concreteCast.push(applyWorldUV(g, 2.6));
            // Guarda-corpos curvos da passarela do jardim
            for (const sz of [b0 + 0.12, b1 - 0.12]) {
                const pts = [];
                for (let s = 0; s <= 10; s++) {
                    const u = -1 + (2 * s) / 10;
                    pts.push(new THREE.Vector3(c.x + u * (spanW / 2), LAND_Y + 0.92 + (1 - u * u) * 0.42, sz));
                }
                const curve = new THREE.CatmullRomCurve3(pts);
                G.rail.push(applyWorldUV(new THREE.TubeGeometry(curve, 10, 0.032, 5, false), 1));
                for (let s = 1; s < 10; s += 2) {
                    const u = -1 + (2 * s) / 10;
                    const py = LAND_Y + 0.46 + (1 - u * u) * 0.42;
                    const post = new THREE.CylinderGeometry(0.026, 0.026, 0.92, 5, 1, true);
                    post.translate(c.x + u * (spanW / 2), py, sz);
                    G.rail.push(applyWorldUV(post, 1));
                }
            }
        }

        // guarda-corpos longitudinais do canal com pilaretes nos encontros das pontes (sem canos soltos!)
        const parapet = (z0, z1) => {
            for (const s of [-1, 1]) {
                const px = c.x + s * (hw + t / 2);
                G.wall.push(box(px - 0.2, px + 0.2, LAND_Y, LAND_Y + 0.52, z0, z1, 1.6));
                G.curb.push(box(px - 0.24, px + 0.24, LAND_Y + 0.52, LAND_Y + 0.58, z0, z1, 1.2));
                // Pilaretes de amarração nas extremidades
                for (const ez of [z0 + 0.2, z1 - 0.2]) {
                    G.wall.push(anchored(box(px - 0.25, px + 0.25, LAND_Y, LAND_Y + 1.02, ez - 0.22, ez + 0.22, 1.6), ez));
                    G.curb.push(anchored(box(px - 0.29, px + 0.29, LAND_Y + 1.02, LAND_Y + 1.08, ez - 0.26, ez + 0.26, 1.2), ez));
                }
                const spanLen = Math.max(0.2, (z1 - z0) - 0.4);
                const rail = new THREE.CylinderGeometry(0.034, 0.034, spanLen, 6, 1, true);
                rail.rotateX(Math.PI / 2);
                rail.translate(px, LAND_Y + 0.94, (z0 + z1) / 2);
                G.rail.push(applyWorldUV(rail, 1));
                for (let z = z0 + 1.8; z < z1 - 1.2; z += 2.2) {
                    const post = new THREE.CylinderGeometry(0.028, 0.028, 0.38, 5, 1, true);
                    post.translate(px, LAND_Y + 0.75, z);
                    G.rail.push(anchored(applyWorldUV(post, 1), z));
                }
            }
        };
        parapet(ZONES.garden[0] - 0.25, FOOTBRIDGE_Z[0]);
        parapet(FOOTBRIDGE_Z[1], ZONES.promenade[0] + 0.25);
        parapet(ZONES.inland, ZONES.cityWalk[0] + 0.25);

        // guarda-corpos transversais das pontes conectados aos pilaretes laterais
        for (const z of [ZONES.cityWalk[0] + 0.25, ZONES.garden[0] - 0.25, ZONES.promenade[0] + 0.25]) {
            const xL = c.x - (hw + t / 2);
            const xR = c.x + (hw + t / 2);
            G.wall.push(box(xL - 0.22, xR + 0.22, LAND_Y, LAND_Y + 0.52, z - 0.2, z + 0.2, 1.6));
            G.curb.push(box(xL - 0.25, xR + 0.25, LAND_Y + 0.52, LAND_Y + 0.58, z - 0.24, z + 0.24, 1.2));
            const rail = new THREE.CylinderGeometry(0.034, 0.034, xR - xL, 6, 1, true);
            rail.rotateZ(Math.PI / 2);
            rail.translate(c.x, LAND_Y + 0.94, z);
            G.rail.push(applyWorldUV(rail, 1));
            for (const dx of [-hw * 0.5, 0, hw * 0.5]) {
                const post = new THREE.CylinderGeometry(0.028, 0.028, 0.38, 5, 1, true);
                post.translate(c.x + dx, LAND_Y + 0.75, z);
                G.rail.push(applyWorldUV(post, 1));
            }
        }

        // Comporta de drenagem realista embutida sob o nível do passeio (sem bloquear a vista do mar!)
        const gz = ZONES.wall + 0.12;
        G.wall.push(box(c.x - hw - 0.48, c.x + hw + 0.48, LAND_Y - 0.35, LAND_Y + 0.52, gz - 0.26, gz + 0.26, 1.6));
        G.curb.push(box(c.x - hw - 0.52, c.x + hw + 0.52, LAND_Y + 0.52, LAND_Y + 0.59, gz - 0.3, gz + 0.3, 1.2));
        // Folhas metálicas submersas/rebaixadas sob a viga da ponte + mancais discretos de inox
        G.rail.push(box(c.x - hw + 0.06, c.x - 0.08, floorY + 0.75, LAND_Y - 0.28, gz - 0.06, gz + 0.06, 1));
        G.rail.push(box(c.x + 0.08, c.x + hw - 0.06, floorY + 0.75, LAND_Y - 0.28, gz - 0.06, gz + 0.06, 1));
        for (const sx of [-hw * 0.5, hw * 0.5]) {
            const stem = new THREE.CylinderGeometry(0.035, 0.035, 0.38, 8);
            stem.translate(c.x + sx, LAND_Y + 0.78, gz);
            const wheel = new THREE.TorusGeometry(0.14, 0.022, 6, 14);
            wheel.rotateX(Math.PI / 2);
            wheel.translate(c.x + sx, LAND_Y + 0.96, gz);
            G.rail.push(applyWorldUV(stem, 1), applyWorldUV(wheel, 1));
        }
    }

    // ---------- interior (quadras atrás da orla) ----------
    // piso das quadras; ruas, calçadas e prédios do mapa vêm por cima (ver city.js)
    for (const [x0, x1] of landSpans(0.5)) G.inland.push(rect(x0, x1, -470, ZONES.cityWalk[0], LAND_Y - 0.03, 6, [-470, ZONES.inland, ZONES.cityWalk[0]]));

    // ---------- borda leste: muro de cais da Ponta da Praia ----------
    if (X_EAST >= WORLD_EAST - 0.01) G.wall.push(box(X_EAST - 0.3, X_EAST + 0.5, -4, LAND_Y + 0.62, -470, ZONES.wall + 0.3, 1.6));

    // ---------- malha única em fatias ----------
    const ground = new GroundBatch();
    ground.add(G.concreteCast, S.concrete, 0xdad6ce, true);
    ground.add(G.curb, S.concrete, 0xf4f2ec, true);
    ground.add(G.wall, S.plaster, 0xf2efe6, true);
    ground.add(G.canal, S.canal, 0xa9aaa0, true);
    ground.add(G.rail, S.metal, 0x6f7780, true);
    ground.add(G.asphalt, S.asphalt);
    ground.add(G.crosswalk, S.crosswalk);
    ground.add(G.avenue, S.avenue);
    ground.add(G.concreteFlat, S.concrete, 0xdad6ce);
    ground.add(G.inland, S.concrete, 0x8f8f8c);
    ground.add(G.mosaic, S.mosaic);
    ground.add(G.bike, S.bike, 0xd2503c);
    ground.add(G.lawn, S.grass);
    ground.add(G.path, S.path, 0xeee3cf);
    ground.add(G.soil, S.soil, 0x5b4431);
    ground.add(G.sand, S.sand);

    if (canalWater.length) {
        const merged = mergeGeometries(canalWater);
        // a água segue a calha: mesma deformação do chão
        const p = merged.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, warpZ(p.getX(i), p.getZ(i)));
        const water = new THREE.Mesh(merged, canalMat);
        water.name = 'canalWater';
        water.receiveShadow = true;
        root.add(water);
        canalWater.forEach((g) => g.dispose());
    }
    const x0 = X_WEST;
    const x1 = X_EAST;

    return {
        root,
        ground,
        /** Fecha o lote depois que os marcos entregaram paredes, telhados e píeres. */
        seal() {
            root.add(...ground.build(surface, x0, x1, 2));
        },
        openings,
        openingsNear,
        crossPaths,
        crossings,
        flowerBeds,
        update: updateTerrain
    };
}

/** Enrocamento: pedras irregulares instanciadas (borda da Ponta da Praia e base da ilha). */
export function createRocks(list) {
    const rnd = seeded(91);
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const k = 0.78 + rnd() * 0.44;
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    applyWorldUV(g, 1.2);
    const mesh = new THREE.InstancedMesh(g, pbr('rock', { color: 0xb8b2a8 }), list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    list.forEach((r, i) => {
        e.set(rnd() * 3, rnd() * 6, rnd() * 3);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.s, r.s * (0.7 + rnd() * 0.5), r.s));
        mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}
