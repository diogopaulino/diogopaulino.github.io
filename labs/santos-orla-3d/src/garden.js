/**
 * Jardins da orla (os maiores jardins de praia do mundo, 5.335 m · Guinness):
 * palmeiras-imperiais em alameda no calçadão e no canteiro central, amendoeiras
 * (chapéu-de-sol) no gramado, oitis na calçada dos prédios, ipês amarelos e rosas,
 * coqueiros inclinados no alto da areia e canteiros ornamentais floridos dentro das
 * bordaduras brancas ao longo dos caminhos sinuosos.
 *
 * Um setor por chamada (ver config.js). As alamedas seguem uma malha global em x; o miolo
 * do gramado é sorteado em metros reais, dentro da largura que o mapa dá ao jardim naquele
 * ponto, e a quantidade acompanha a área:
 *   árvores = área do jardim no setor · quality.trees / 14.600, com 8,2 m entre troncos
 * Censo da orla inteira no nível alto (soma dos 45 setores, `census` no retorno), ao lado da
 * conta da Prefeitura:
 *   palmeiras   902 nas duas alamedas do jardim + 190 coqueiros no alto da areia = 1.092
 *               (Prefeitura: 1.088 a 1.096)
 *   árvores     720 no gramado (chapéu-de-sol, oiti, ipê)
 *   total       ≈ 1.810 (Prefeitura: 1.800, palmeiras incluídas)
 * Fora dessa conta, por não serem do jardim: 275 palmeiras do canteiro central e as árvores
 * da calçada dos prédios (oiti, chapéu-de-sol, ipê e coqueiro). Os níveis médio e baixo
 * plantam menos (alamedas de 14 e 18 m).
 */
import * as THREE from 'three';
import { palmKit, treeKit, shrubKit, plant } from './flora.js';
import { seeded } from '../../shared/gfx/core.js';
import {
    ZONES, CANALS, LAND_Y, GARDEN_KEEPOUT, PLATFORMS, PLACES, groundY, X_WEST, X_EAST, SECTOR_SEED,
    warpZ, unwarpZ, gardenKind, gardenWidth, hasSand, onSand, crossingAt, crossoverAt
} from './config.js';
import { pathA, pathB, twoPaths, crossPathsIn, MOUTHS } from './terrain.js';
import { kioskSpots, postoSpots, KIOSK_Z, BUS_STOPS } from './props.js';
import { LAMPS } from './lights.js';
import { BEDS, SPECIES_NAMES, speciesKit } from './especies.js';

const cache = new Map();
function gardenKits(quality) {
    let kits = cache.get(quality.id);
    if (kits) return kits;
    const low = quality.id === 'low';
    const fronds = quality.id === 'high' ? 19 : low ? 13 : 16;
    const density = low ? 0.7 : 1;
    cache.set(quality.id, kits = {
        imperial: [
            palmKit({ kind: 'imperial', fronds, seed: 1, near: !low }),
            palmKit({ kind: 'imperial', fronds: fronds - 2, seed: 2, dried: 2, near: !low }),
            ...(low ? [] : [palmKit({ kind: 'imperial', fronds: fronds - 4, seed: 6, dried: 1, gap: 0.3, near: true })])
        ],
        coco: [
            palmKit({ kind: 'coco', fronds: low ? 13 : 17, seed: 3, near: !low }),
            ...(low ? [] : [palmKit({ kind: 'coco', fronds: 16, seed: 8, dried: 3, gap: 0.25, near: true })])
        ],
        amendoeira: [treeKit({ kind: 'amendoeira', density, seed: 1, near: !low }), treeKit({ kind: 'amendoeira', density, seed: 5, near: !low })],
        round: [treeKit({ kind: 'round', cell: 'oiti', density, seed: 3, near: !low })],
        ipe: [treeKit({ kind: 'ipe', cell: 'ipeAmarelo', density, seed: 4, near: !low }), treeKit({ kind: 'ipe', cell: 'ipeRosa', density, seed: 7, near: !low })],
        shrub: [
            shrubKit({ seed: 1, clipped: true, near: !low })
        ],
        ...Object.fromEntries(SPECIES_NAMES.map((name, i) => [name, [speciesKit(name, i + 3, !low)]]))
    });
    return kits;
}
/** Monta as espécies antes do primeiro setor (a tela de carregamento paga esse custo). */
export const prepareGarden = gardenKits;

/** Pontos da malha global `phase + k·step` dentro do setor: [x, k]. */
function lattice(step, phase = 0) {
    const out = [];
    for (let k = Math.ceil((X_WEST - phase) / step - 1e-9); phase + k * step < X_EAST - 1e-9; k++) out.push([phase + k * step, k]);
    return out;
}
const mod = (k, n) => ((k % n) + n) % n;
/** Distância entre mudas por nível gráfico. */
const spread = (id) => (id === 'low' ? 1.7 : id === 'high' ? 1 : 1.25);

export function createGarden(quality, terrain) {
    const root = new THREE.Group();
    root.name = 'garden';
    const rnd = seeded(0x6a2d + SECTOR_SEED * 131);
    const cross = crossPathsIn(X_WEST - 6, X_EAST + 6);
    const flowerBeds = terrain?.flowerBeds || [];

    const inCanal = (x, m = 2) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + m);
    const kiosks = kioskSpots();
    const keepout = (x, z, m) => GARDEN_KEEPOUT.some((k) => (k.r
        ? (x - k.x) ** 2 + (z - k.z) ** 2 < (k.r + m) ** 2
        : x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m));
    const postos = postoSpots();
    // canteiros e caminhos estão em z real; quiosques, postos e praças, no corte canônico
    const inBed = (x, zr, m = 0.6) => flowerBeds.some((b) => Math.hypot((x - b.x) / (b.rx + m), (zr - b.z) / (b.rz + m)) < 1);
    const built = (x, zc, m) => keepout(x, zc, m)
        || postos.some((p) => Math.abs(x - p.x) < p.hx + 1.6 + m && Math.abs(zc - p.z) < p.hz + 1.6 + m)
        || kiosks.some((k) => Math.hypot(x - k.x, zc - k.z) < 8 + m);
    const free = (x, zr, m = 2.2) => !inCanal(x, m) && !built(x, unwarpZ(x, zr), m)
        && Math.abs(zr - pathA(x)) > m && (!twoPaths(x) || Math.abs(zr - pathB(x)) > m)
        && !cross.some((cx) => Math.abs(x - cx) < m + 0.6);

    // fachadas que pedem a vista livre: Basílica do Embaré e Pinacoteca
    const facadeView = (x) => Math.abs(x - PLACES.basilica.x) < 12 || Math.abs(x - PLACES.pinacoteca.x) < 10;
    const atMouth = (x, m = 1.5) => MOUTHS.some((q) => Math.abs(x - q.x) < q.half + m);
    const kits = gardenKits(quality);
    const lists = {};
    const put = (kind, variant, pl) => {
        const v = mod(variant, kits[kind].length);
        (lists[`${kind}:${v}`] ||= { kit: kits[kind][v], items: [] }).items.push(pl);
    };
    const taken = [];
    const farFrom = (x, z, d) => taken.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > d * d);
    const trunk = (x, zc) => taken.push({ x, z: warpZ(x, zc) });

    const palmStep = quality.palms >= 240 ? 11 : quality.palms >= 160 ? 14 : 18;

    // Alameda de palmeiras-imperiais: borda do calçadão, passeio da praia e canteiro central
    // cada palmeira tem idade própria: a maioria adulta, uma em cada oito replantada e ainda baixa
    const any = () => Math.floor(rnd() * 97);
    const royal = () => {
        const young = rnd() < 0.12, scale = young ? 0.42 + rnd() * 0.22 : 0.74 + rnd() ** 0.8 * 0.42;
        return { rot: rnd() * 6.28, scale, scaleY: 0.9 + rnd() * 0.24, tiltX: (rnd() - 0.5) * 0.05, tiltZ: (rnd() - 0.5) * 0.05 };
    };
    let gardenPalms = 0;
    let medianPalms = 0;
    let sidewalkTrees = 0;
    let cocoPlanted = 0;
    const edgeA = ZONES.garden[0] + 1.6;
    const edgeB = ZONES.garden[1] - 1.8;
    for (const [x, i] of lattice(palmStep, 8)) {
        const kind = gardenKind(x);
        const jx = x + (rnd() - 0.5) * 1.4;
        if (kind !== 2 && !inCanal(jx, 3) && !facadeView(jx) && Math.abs(jx - PLACES.anaCosta.x) > 4.5 && !inBed(jx, warpZ(jx, edgeA), 0.9)) {
            put('imperial', any(), { x: jx, y: LAND_Y, z: edgeA, ...royal() });
            trunk(jx, edgeA);
            gardenPalms++;
        }
        const kx = x + palmStep * 0.5 + (rnd() - 0.5) * 1.8;
        if (kind === 0 && gardenWidth(kx) > 12 && !inCanal(kx, 3) && !built(kx, edgeB, 1) && !inBed(kx, warpZ(kx, edgeB), 0.9)) {
            put('imperial', any(), { x: kx, y: LAND_Y, z: edgeB, ...royal() });
            trunk(kx, edgeB);
            gardenPalms++;
        }
        // no canteiro central, entre um poste e outro
        const mx = x + 4;
        if (mod(i, 2) === 0 && !inCanal(mx, 10) && !facadeView(mx) && crossingAt(mx, 3.4) === null && crossoverAt(mx, 8) === null && Math.abs(mod(mx - LAMPS.avenue.x0, LAMPS.avenue.step) - LAMPS.avenue.step / 2) < LAMPS.avenue.step / 2 - 2.5) {
            put('imperial', any(), { x: mx, y: LAND_Y + 0.05, z: LAMPS.avenue.z, ...royal() });
            medianPalms++;
        }
    }

    // Calçada dos prédios, fora das bocas de rua: oiti na maioria, com chapéu-de-sol, ipê e
    // coqueiro de permeio, tamanhos diferentes e falhas. O sorteio é por posição (não por
    // setor), senão a emenda repetiria a sequência.
    for (const [x, i] of lattice(12.5, 5)) {
        const h = (k) => {
            const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
            return v - Math.floor(v);
        };
        const jx = x + (h(1) - 0.5) * 3.4;
        const r = h(2);
        if (r > 0.86 || inCanal(jx, 13) || facadeView(jx) || atMouth(jx) || crossingAt(jx, 3.2) !== null
            || BUS_STOPS.some((b) => b.side < 0 && Math.abs(b.x - jx) < 5)) continue;
        const pl = { x: jx, y: LAND_Y, z: ZONES.cityWalk[1] - 1.25, rot: h(3) * 6.28, scaleY: 0.84 + h(6) * 0.34, tiltX: (h(7) - 0.5) * 0.08, tiltZ: (h(8) - 0.5) * 0.08 };
        if (r < 0.5) put('round', i, { ...pl, scale: 0.52 + h(4) * 0.3 });
        else if (r < 0.66) put('amendoeira', i, { ...pl, scale: 0.58 + h(4) * 0.22 });
        else if (r < 0.77) put('ipe', i, { ...pl, scale: 0.55 + h(4) * 0.2 });
        else put('coco', i, { ...pl, tiltX: (h(5) - 0.5) * 0.08, scale: 0.62 + h(4) * 0.22 });
        sidewalkTrees++;
    }

    // Amendoeiras (chapéu-de-sol) e ipês no miolo do gramado (fora dos canteiros bordados)
    let area = 0;
    for (let x = X_WEST + 2; x < X_EAST; x += 4) if (gardenKind(x) === 0) area += 4 * gardenWidth(x);
    const target = Math.round((area * quality.trees) / 14600);
    let tries = 0;
    let planted = 0;
    while (planted < target && tries < target * 30) {
        tries++;
        const x = X_WEST + 2 + rnd() * (X_EAST - X_WEST - 4);
        const w = gardenWidth(x);
        if (gardenKind(x) !== 0 || w < 13) continue;
        const z = warpZ(x, ZONES.garden[0]) + 4.5 + rnd() * (w - 9);
        if (!free(x, z, 3.2) || inBed(x, z, 1.8) || !farFrom(x, z, 8.2)) continue;
        taken.push({ x, z });
        const r = rnd();
        const pl = { x, y: LAND_Y, z, real: true, rot: rnd() * 6.28 };
        Object.assign(pl, { scaleY: 0.85 + rnd() * 0.32, tiltX: (rnd() - 0.5) * 0.1, tiltZ: (rnd() - 0.5) * 0.1 });
        if (r < 0.7) put('amendoeira', any(), { ...pl, scale: 0.8 + rnd() * 0.8 });
        else if (r < 0.86) put('round', planted, { ...pl, scale: 0.7 + rnd() * 0.5 });
        else put('ipe', planted, { ...pl, scale: 0.7 + rnd() * 0.5 });
        planted++;
    }

    // Coqueiros inclinados no alto da areia
    const cocoN = Math.round((quality.palms * 0.1 * (X_EAST - X_WEST)) / 790);
    for (let k = 0; k < cocoN; k++) {
        const x = X_WEST + 2 + rnd() * (X_EAST - X_WEST - 4);
        if (!hasSand(x) || inCanal(x, 5) || PLATFORMS.some((p) => x > p.x0 - 2 && x < p.x1 + 2)) continue;
        const z = onSand(x, 1.2 + rnd() * 6.5);
        cocoPlanted++;
        put('coco', k, {
            x, y: groundY(x, z) - 0.06, z, rot: rnd() * 6.28,
            tiltX: (rnd() - 0.3) * 0.2, tiltZ: (rnd() - 0.5) * 0.14, scale: 0.6 + rnd() * 0.68, scaleY: 0.85 + rnd() * 0.35
        });
    }

    // Buritis soltos no gramado, em grupos de dois ou três
    for (const [x, i] of lattice(quality.id === 'low' ? 126 : 84, 30)) {
        for (let k = 0; k < 2 + mod(i, 2); k++) {
            const bx = x + (rnd() - 0.5) * 11, w = gardenWidth(bx);
            if (bx < X_WEST || bx >= X_EAST || gardenKind(bx) !== 0 || w < 16) continue;
            const z = warpZ(bx, ZONES.garden[0]) + 3.5 + rnd() * (w - 7);
            if (!free(bx, z, 2.4) || inBed(bx, z, 1) || !farFrom(bx, z, 3.4)) continue;
            taken.push({ x: bx, z });
            put('buriti', 0, { x: bx, y: LAND_Y - 0.03, z, real: true, rot: rnd() * 6.28, scale: 0.7 + rnd() * 0.5, scaleY: 0.8 + rnd() * 0.45, tiltX: (rnd() - 0.5) * 0.07, tiltZ: (rnd() - 0.5) * 0.07 });
        }
    }

    // Canteiros: uma espécie no miolo e outra na bordadura, em mudas desencontradas. Falha uma
    // ou outra muda, e o viço muda de um lado para o outro do canteiro.
    const thin = spread(quality.id);
    for (const bed of flowerBeds) {
        const c = Math.cos(bed.rot), sn = Math.sin(bed.rot), { core, edge, gap } = BEDS[bed.mix], lush = rnd() * 6.28;
        const row = (name, step, from, to) => {
            for (let lz = -bed.rz, r = 0; lz <= bed.rz; lz += step * 0.87, r++) for (let lx = -bed.rx + (r & 1) * step * 0.5; lx <= bed.rx; lx += step) {
                const jx = lx + (rnd() - 0.5) * step * 0.4, jz = lz + (rnd() - 0.5) * step * 0.4, d = Math.hypot(jx / bed.rx, jz / bed.rz);
                if (d < from || d > to || rnd() < 0.06) continue;
                put(name, 0, { x: bed.x + jx * c - jz * sn, y: LAND_Y + 0.045, z: bed.z + jx * sn + jz * c, real: true, rot: rnd() * 6.28, scale: (0.82 + rnd() * 0.4) * (1 + 0.14 * Math.sin(jx * 1.1 + lush)), scaleY: 0.8 + rnd() * 0.4 });
            }
        };
        row(core, gap * thin, 0, 0.7);
        row(edge, 0.42 * thin, 0.7, 0.97);
    }

    // Cercas vivas podadas nas bordas do jardim junto ao passeio da praia
    const hedgeStep = quality.shrubs > 700 ? 0.92 : 1.3;
    const hedgeZ = ZONES.garden[1] - 0.65;
    /** Vão da sebe para o banco e a lixeira do passeio (mesma malha de 17 m do mobiliário). */
    const nook = (x) => { const u = mod(x - 17.5 + 1.5, 34); return u < 4; };
    for (const [x] of lattice(hedgeStep, 0.3)) {
        if (gardenKind(x) !== 0 || inCanal(x, 1.5) || cross.some((cx) => Math.abs(x - cx) < 2.2) || nook(x) || built(x, hedgeZ, 0.5)) continue;
        if (mod(Math.floor(x / 22), 3) === 0 || rnd() < 0.045) continue;          // e pés que morreram
        put('shrub', 0, { x, y: LAND_Y + 0.02, z: hedgeZ, rot: rnd() * 6.28, scale: 0.92 + rnd() * 0.3, scaleY: 0.74 + rnd() * 0.24 });
    }

    // o que barra um corpo: troncos, moitas e canteiros inteiros (coordenadas reais)
    const TRUNK = { imperial: 0.3, coco: 0.2, amendoeira: 0.3, round: 0.2, ipe: 0.2, buriti: 0.2 };
    const solids = flowerBeds.map((b) => ({ x: b.x, z: b.z, rx: b.rx + 0.25, rz: b.rz + 0.22, rot: b.rot }));
    for (const [id, { items }] of Object.entries(lists)) {
        const kind = id.split(':')[0];
        if (SPECIES_NAMES.includes(kind) && kind !== 'buriti') continue;       // o canteiro já é um corpo só
        for (const p of items) solids.push({ x: p.x, z: p.real ? p.z : warpZ(p.x, p.z), r: (TRUNK[kind] ?? 0.42) * (p.scale ?? 1) });
    }

    for (const { kit, items } of Object.values(lists)) {
        if (items.length) root.add(plant(kit, items));
    }

    // censo do setor por espécie, para conferir com o inventário da Prefeitura
    const census = { palms: gardenPalms, trees: planted, median: medianPalms, sidewalk: sidewalkTrees, cocos: cocoPlanted };
    return { root, trees: taken, solids, census, update() {}, setNight() {} };
}
