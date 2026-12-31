/**
 * Skyline da orla — a "muralha" de torres residenciais de Santos, nas pegadas do mapa.
 *
 * Posição, largura, profundidade e rumo de cada prédio vêm de REAL.buildings (5.145 pegadas
 * de Overture/OSM, Google Open Buildings e Microsoft ML Buildings, do lado da cidade, até
 * 500 m da avenida). Pegadas tiradas de imagem aérea desenham a cobertura, não a base: em
 * torre alta podem estar alguns metros fora do lugar. Pavimentos e altura, na ordem:
 *
 *   FOTO        retrato com pavimentos contados (retratos.js)
 *   REGISTRO    building:levels do OpenStreetMap (REAL.buildingLevels); a altura é a do mapa ou,
 *               sem ela, 3 m por pavimento
 *   MEDIDA      só a altura do mapa: pavimentos = altura ÷ 3 m
 *   ESTIMATIVA  altura vista por satélite (REAL.buildingSat), com erro médio de 2 a 3 pavimentos;
 *               limitada a 3 pavimentos em pegada < 130 m² (60 m² na 1ª fila) e, atrás dela, a 8
 *               em pegada < 200 m²
 *   SORTEIO     os 5 prédios sem leitura de satélite
 *
 * `b.fonte` guarda qual delas valeu. Pegada que invade a calçada da avenida (erro do mapa) é
 * recuada até 1,5 m atrás dela, e a que invade o leito de uma rua é aparada ou afastada
 * (`clearRoads`). A casa atrás da 1ª fila olha para a rua mais próxima (`faceStreet`).
 * Além dos 500 m mapeados, até 1,3 km da avenida, a cidade é ENCHIMENTO genérico em quadras
 * de 104 × 90 m (só para o horizonte do drone e do mapa); não representa prédios reais.
 *
 * Três tipologias reais da Av. Vicente de Carvalho / Presidente Wilson / Bartolomeu de Gusmão:
 *   kind 0 — edifícios residenciais com varandas contínuas ou moduladas, portas-balcão de vidro,
 *            forro amadeirado nas sacadas e pastilhas cerâmicas;
 *   kind 1 — torres modernistas dos anos 60–80 (incluindo os famosos "prédios tortos" entre os
 *            canais 3 e 6, inclinados 1,3–2,2° sobre argila marinha), janelas recuadas, brises,
 *            venezianas e pilotis no térreo;
 *   kind 2 — edifícios contemporâneos envidraçados com pele de vidro laminado verde-azulado.
 * Prédios tortos: a Prefeitura conta 65. O mapa não diz quais são; o modelo inclina os 65
 * prédios antigos (10 a 18 pavimentos) da 1ª fila entre os canais 3 e 6 de menor sorteio.
 *
 * Otimizações:
 *   - a cidade inteira é uma malha instanciada: caixa sem a face inferior, 10 triângulos por
 *     prédio e uma chamada de desenho; janelas, espaletas e cômodos são do fragmento;
 *   - coroamentos, marquises e pilares da frente entram no lote estático do setor (batch.js);
 *   - guarda-corpos (vidro, ferro, alvenaria), lajes de varanda e gradis dos jardins são
 *     instanciados por setor e somados num lote global (visibility.js).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES, CANALS, LAND_Y, S0, N0, X_WEST, X_EAST, WORLD_WEST, WORLD_EAST, PLACES, warpZ, warpSlope, unwarpZ } from './config.js';
import { REAL } from './orla-real.js';
import { S } from './ground.js';
import { P } from './props.js';
import { NAMES, LOOKS, LOOK, PALETTE, SHOPS, streetNumber } from './fachadas.js';
import { RETRATOS } from './retratos.js';
import { sideStreets } from './ruas.js';
import { Shell, raise, towerSkin } from './torres.js';
import { portaria } from './portaria.js';
import { hipRoofGeo } from './masonry.js';
import { prepareGarden } from './garden.js';
import { plant } from './flora.js';

const FLOOR_H = 3.0;
const BAY = 3.4;

const PAINT_SUM = PALETTE.reduce((n, [, w]) => n + w, 0);
/** Tinta sorteada pela proporção de cores das fotos (fachadas.js). */
function paint(r) {
    let left = r * PAINT_SUM;
    for (const [color, w] of PALETTE) if ((left -= w) < 0) return color;
    return PALETTE[0][0];
}
/**
 * Telhado do casario: prédios de até TILE_MAX_H (3 pavimentos) levam telha cerâmica em 70 %
 * dos casos; o resto fica com laje ou fibrocimento cinza. Proporção e cores são estimativa
 * (o mapa não traz cobertura); a mesma conta roda no shader da fachada (vFacTile).
 */
const TILE_MAX_H = 10;
const TILE_SKIP = 0.3;
const CLAY = [0x99543a, 0x804531];
/** Casa atrás da primeira fila ganha volume até esta distância: é o que aparece entre os prédios. */
const HOUSES_Z = -92;
const clayRoof = (b) => (b.h <= TILE_MAX_H && (b.seed * 5.3) % 1 >= TILE_SKIP ? CLAY[(b.seed * 9.1) % 1 >= 0.5 ? 1 : 0] : null);
// Tons arquitetônicos sóbrios (concreto aparente, pastilha grafite, ardósia, calcário escuro)
const ACCENTS = [0x8b9296, 0x9b9286, 0x6f7b84, 0xa8a49b, 0x7c847c, 0x8e7c6c, 0x5c6770];

/** Sorteio estável por prédio: hash inteiro → [0, 1). `k` separa os usos (altura, cor…). */
function hash(i, k = 0) {
    let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
// quantis das alturas medidas na 1ª fila, em pavimentos de 3 m: [probabilidade, pavimentos]
const FRONT_Q = [[0, 2], [0.05, 2.3], [0.25, 7.7], [0.5, 11.3], [0.75, 13.7], [0.95, 23.7], [1, 30]];
function frontFloors(r) {
    for (let k = 1; k < FRONT_Q.length; k++) {
        if (r <= FRONT_Q[k][0]) {
            const [p0, f0] = FRONT_Q[k - 1];
            const [p1, f1] = FRONT_Q[k];
            return f0 + ((f1 - f0) * (r - p0)) / (p1 - p0);
        }
    }
    return 30;
}

/** Largura do leito por classe de rua, em metros (a mesma de ruas.js). */
const ROAD_W = { primary: 14, secondary: 11, tertiary: 9, residential: 8 };
/** Folga entre o meio-fio e o prédio: cabe a árvore do passeio, a 0,9 m do meio-fio. */
const KERB = 1.6;
/** Calçada da rua lateral: o muro da casa fica a esta distância do meio-fio. */
const SIDEWALK = 2;
let segs = null;
/** Trechos de rua [ax, az, bx, bz, meia largura] em quadras de 50 m, no mundo. */
function roadsNear(x, z) {
    if (!segs) {
        segs = new Map();
        for (const [kind, width] of Object.entries(ROAD_W)) for (const road of REAL.roads[kind] || []) {
            const line = Array.isArray(road[2]) ? road[2] : road;
            for (let i = 0; i + 3 < line.length; i += 2) {
                const it = [line[i] - S0, line[i + 1] - N0, line[i + 2] - S0, line[i + 3] - N0, width / 2];
                const cell = (a, b, f) => [Math.floor((Math.min(a, b) - 60) / 50), Math.floor((Math.max(a, b) + 60) / 50)][f];
                for (let u = cell(it[0], it[2], 0); u <= cell(it[0], it[2], 1); u++) for (let v = cell(it[1], it[3], 0); v <= cell(it[1], it[3], 1); v++) {
                    const key = u * 4096 + v;
                    if (!segs.has(key)) segs.set(key, []);
                    segs.get(key).push(it);
                }
            }
        }
    }
    return segs.get(Math.floor(x / 50) * 4096 + Math.floor(z / 50)) || [];
}

/** Polígono cortado pelo semiplano a·x + b·y ≤ c. */
function clip(poly, a, b, c) {
    const out = [];
    poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length];
        const [e, f] = [a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c];
        if (e <= 0) out.push(p);
        if (e * f < 0) out.push([p[0] + ((q[0] - p[0]) * e) / (e - f), p[1] + ((q[1] - p[1]) * e) / (e - f)]);
    });
    return out;
}

/**
 * Tira o prédio do leito das ruas. O corredor de cada trecho (leito + KERB) é recortado no
 * retângulo do prédio; sobra o maior dos quatro pedaços à frente, atrás ou aos lados dele. Quando o
 * corte levaria mais de 40 % do lote, o prédio inteiro anda na perpendicular da rua. Devolve
 * false para a pegada que está quase toda dentro da rua (erro do mapa).
 */
function clearRoads(b) {
    const area = b.w * b.d;
    const [x0, z0] = [b.x, b.z];
    for (let turn = 0; turn < 16; turn++) {
        let worst = null;
        const [c, s] = [Math.cos(b.ry), Math.sin(b.ry)];
        const [hw, hd] = [b.w / 2, b.d / 2];
        for (const [ax, az, bx, bz, half] of roadsNear(b.x, b.z)) {
            const len = Math.hypot(bx - ax, bz - az);
            if (len < 0.5) continue;
            const [tx, tz] = [(bx - ax) / len, (bz - az) / len];
            // trecho no referencial do prédio (u à direita, v à frente)
            const to = (x, z) => [(x - b.x) * c - (z - b.z) * s, (x - b.x) * s + (z - b.z) * c];
            const [p, q] = [to(ax, az), to(bx, bz)];
            const [du, dv] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
            const e = half + KERB;
            const mid = -dv * p[0] + du * p[1];
            const run = du * p[0] + dv * p[1];
            let poly = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
            for (const [a, k, lim] of [[-dv, du, mid + e], [dv, -du, e - mid], [du, dv, run + len + 1], [-du, -dv, 1 - run]]) poly = clip(poly, a, k, lim);
            if (poly.length < 3) continue;
            const us = poly.map((it) => it[0]);
            const vs = poly.map((it) => it[1]);
            const cuts = [[Math.max(...us), hw, -hd, hd], [-hw, Math.min(...us), -hd, hd], [-hw, hw, Math.max(...vs), hd], [-hw, hw, -hd, Math.min(...vs)]];
            const left = cuts.map(([u0, u1, v0, v1]) => Math.max(0, u1 - u0) * Math.max(0, v1 - v0));
            const best = left.indexOf(Math.max(...left));
            const loss = 1 - left[best] / (4 * hw * hd);
            if (loss * 4 * hw * hd < 0.3 || (worst && worst.loss >= loss)) continue;
            // quanto andar para sair do corredor pelo lado em que o centro do prédio já está
            const off = tx * (b.z - az) - tz * (b.x - ax);
            const side = off < 0 ? -1 : 1;
            const ext = Math.abs(du) * hd + Math.abs(dv) * hw;
            worst = { loss, cut: cuts[best], go: Math.max(0, e + ext - Math.abs(off)) + 0.02, nx: -tz * side, nz: tx * side };
        }
        if (!worst) return true;
        const [u0, u1, v0, v1] = worst.cut;
        const [w, d] = [u1 - u0, v1 - v0];
        const slim = Math.min(w, d) < 5;
        if (!b.partes && !slim && (w * d >= area * 0.6 || ((worst.go > 9 || area > 1500) && w * d >= Math.min(400, area * 0.35)))) {
            const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
            Object.assign(b, { x: b.x + s * v + c * u, z: b.z + c * v - s * u, w, d });
        } else if (worst.go <= 9 || b.fixo) {
            b.x += worst.nx * worst.go;
            b.z += worst.nz * worst.go;
            if (!b.fixo && Math.hypot(b.x - x0, b.z - z0) > 16) return false;
        } else return worst.loss < 0.5;
    }
    return area >= 130;
}

/** Vira a casa para a rua mais próxima, em quartos de volta; `b.rua` = metros da fachada ao meio-fio. */
function faceStreet(b) {
    let best = null;
    for (const [ax, az, bx, bz, half] of roadsNear(b.x, b.z)) {
        const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
        const t = l2 ? Math.min(1, Math.max(0, ((b.x - ax) * (bx - ax) + (b.z - az) * (bz - az)) / l2)) : 0;
        const [dx, dz] = [ax + (bx - ax) * t - b.x, az + (bz - az) * t - b.z];
        const dist = Math.hypot(dx, dz) - half;
        if (!best || dist < best.dist) best = { dist, dx, dz, half };
    }
    if (!best || best.dist > Math.max(b.w, b.d) / 2 + 14) return;
    const turn = ((Math.round((Math.atan2(best.dx, best.dz) - b.ry) / (Math.PI / 2)) % 4) + 4) % 4;
    b.ry += (turn * Math.PI) / 2;
    if (turn % 2) [b.w, b.d] = [b.d, b.w];
    b.rua = (best.dist + best.half) * Math.cos(Math.atan2(best.dx, best.dz) - b.ry) - best.half - b.d / 2;
}
/** Ponto sobre o leito de alguma rua? */
const onRoad = (x, z) => roadsNear(x, z).some(([ax, az, bx, bz, half]) => {
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
    return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < half + 0.6;
});

// marcos com modelo próprio (landmarks.js): a pegada do mapa fica de fora
// O ponto do Museu de Pesca cai no miolo do lote; o bloco da frente (61,3 × 16 m no mapa) tem
// centro próprio e sai pelo último item.
const OWNED = [[PLACES.basilica, 44], [PLACES.pinacoteca, 26], [PLACES.museuPesca, 30], [{ x: 2403.4, z: -56.9 }, 6],
    // modelos de shops.js: McDonald's, Tertúlia, posto Rede Sete e Escolástica Rosa
    [{ x: 4970.9 - S0, z: -46.7 - N0 }, 5], [{ x: 4977.8 - S0, z: -19.2 - N0 }, 3],
    [{ x: 6076 - S0, z: -38 - N0 }, 9], [{ x: 6091.4 - S0, z: -6.5 - N0 }, 3], [{ x: 6105.4 - S0, z: -37.3 - N0 }, 3], [{ x: 5332.6 - S0, z: -29 - N0 }, 11], [{ x: 5040 - S0, z: -30 - N0 }, 14]].filter(([p]) => p);

/** Desenho dos prédios sem foto: a maioria lisa, com molduras, painéis, fitas e grelhas na proporção das fotos. */
const lookOf = (r, kind) => (kind === 2 ? LOOK.plain : r < 0.5 ? LOOK.plain : r < 0.68 ? LOOK.trim : r < 0.78 ? LOOK.panel : r < 0.88 ? LOOK.ribbon : LOOK.grid);

/** Prédios do mapa, já em coordenadas do mundo e com o que o modelo estima. */
export const BUILDINGS = (() => {
    const src = REAL.buildings;
    const list = [];
    const levels = new Map();
    for (let k = 0; k < REAL.buildingLevels.length; k += 2) levels.set(REAL.buildingLevels[k], REAL.buildingLevels[k + 1]);
    const tiled = new Set(REAL.buildingTile);
    const c3 = CANALS[2].x;
    const c6 = CANALS[5].x;
    for (let i = 0; i * 7 < src.length; i++) {
        const o = i * 7;
        const x = src[o] / 10 - S0;
        let z = src[o + 1] / 10 - N0;
        if (OWNED.some(([p, r]) => Math.hypot(x - p.x, z - p.z) < r)) continue;
        const w = src[o + 2] / 10;
        const d = src[o + 3] / 10;
        const first = (src[o + 6] & 1) === 1;
        if (first) {
            // os dois cantos da frente ficam pelo menos 1,5 m atrás do fundo da calçada
            const rot = -src[o + 4] / 1000;
            let over = 0;
            for (const u of [-w / 2, w / 2]) {
                const cx = x + Math.sin(rot) * (d / 2) + Math.cos(rot) * u;
                const cz = z + Math.cos(rot) * (d / 2) - Math.sin(rot) * u;
                over = Math.max(over, cz - (warpZ(cx, ZONES.buildFront) - 1.5));
            }
            z -= over;
        }
        const known = src[o + 5] > 0;
        const lv = levels.get(i);
        const sat = parseInt(REAL.buildingSat[i], 36);
        const area = w * d;
        const depth = Math.min(1, Math.max(0, (-z - 60) / 440));
        let floors;
        if (lv) floors = lv;
        else if (known) floors = Math.max(1, Math.round(src[o + 5] / 10 / FLOOR_H));
        else if (sat) floors = Math.min(sat, area < (first ? 60 : 130) ? 3 : area < 200 && !first ? 8 : 35);
        else if (area < 130) floors = 1 + Math.floor(hash(i, 1) * 2);
        else if (first && area >= 220) floors = Math.round(frontFloors(0.2 + 0.8 * hash(i, 1)));
        else floors = Math.round(2 + hash(i, 1) ** 1.6 * (area > 300 ? 14 : 7) * (1 - depth * 0.5));
        const h = known ? src[o + 5] / 10 : floors * FLOOR_H;
        const tall = floors >= 5;
        const r = hash(i, 2);
        // telhado de água no mapa: a semente cai na faixa que clayRoof e o shader pintam de telha
        let seed = hash(i, 4);
        if (tiled.has(i) && (seed * 5.3) % 1 < TILE_SKIP) seed += seed < 0.9 ? 0.1 : -0.1;
        const kind = !tall ? 1 : first ? (r < 0.72 ? 0 : r < 0.89 ? 1 : 2) : (r < 0.4 ? 0 : r < 0.75 ? 1 : 2);
        list.push({
            i, x, z, w, d, ry: -src[o + 4] / 1000, h, floors, known: known || !!lv, first, kind,
            fonte: lv ? 'registro' : known ? 'medida' : sat ? 'satelite' : 'sorteio',
            tint: paint(hash(i, 3)), seed, look: lookOf(hash(i, 12), kind), lean: 0, leanDir: 0
        });
    }
    // retratos: prédios identificados em foto, com pegada, altura e desenho próprios (retratos.js)
    const byId = new Map(list.map((b) => [b.i, b]));
    const gone = new Set(RETRATOS.flatMap((p) => p.tira || []));
    RETRATOS.forEach((p, k) => {
        let b = byId.get(p.i);
        if (p.lote) {
            // lote novo: frente paralela à calçada, `recuo` metros atrás dela
            const [w, d] = [p.lote[1] - p.lote[0], p.fundo];
            const x = (p.lote[0] + p.lote[1]) / 2 - S0;
            const ry = -Math.atan(warpSlope(x, ZONES.buildFront));
            const z = warpZ(x, ZONES.buildFront) - p.recuo;
            const i = 900000 + k;
            b = { i, x: x - Math.sin(ry) * d / 2, z: z - Math.cos(ry) * d / 2, w, d, ry, first: true, look: LOOK.plain, lean: 0, leanDir: 0, seed: hash(i, 4), tint: paint(hash(i, 3)), kind: 0 };
            list.push(b);
        }
        if (!b) return;
        if (p.fl) b.fonte = p.est || p.src === 'texto' ? 'estimativa' : 'foto';
        Object.assign(b, { h: p.h ?? b.h, floors: p.fl ?? b.floors, known: true, fixo: true, retrato: p.st, partes: p.partes, style: p.style, loja: p.loja, frente: p.frente, numero: p.numero });
        if (p.nome) b.name = p.nome;
        for (const key of ['tint', 'accent']) if (p[key] !== undefined) b[key] = p[key];
        if (p.torto) [b.lean, b.leanDir] = [THREE.MathUtils.degToRad(p.torto[0]), p.torto[1]];
        if (p.partes) b.retrato = p.partes[0].st;
    });
    // pegada pequena do mapa que cai dentro de um retrato mais alto é parte dele
    const fixed = list.filter((b) => b.fixo);
    const swallowed = (b) => !b.fixo && fixed.some((f) => {
        const dx = b.x - f.x;
        const dz = b.z - f.z;
        const u = dx * Math.cos(f.ry) - dz * Math.sin(f.ry);
        const v = dx * Math.sin(f.ry) + dz * Math.cos(f.ry);
        return b.h < f.h && b.w * b.d < f.w * f.d * 0.4 && Math.abs(u) < f.w / 2 && Math.abs(v) < f.d / 2;
    });
    for (let k = list.length - 1; k >= 0; k--) if (gone.has(list[k].i) || swallowed(list[k])) list.splice(k, 1);
    // ninguém no leito das ruas; a casa de trás olha para a rua dela
    for (let k = list.length - 1; k >= 0; k--) {
        const b = list[k];
        if (!clearRoads(b)) list.splice(k, 1);
        else if (!b.first && b.floors < 5 && b.z > -190) faceStreet(b);
    }
    // os 65 prédios tortos: antigos, de 10 a 18 pavimentos, na 1ª fila entre os canais 3 e 6
    list.filter((b) => b.first && !b.fixo && b.x > c3 && b.x < c6 && b.floors >= 10 && b.floors <= 18)
        .sort((a, b) => hash(a.i, 5) - hash(b.i, 5)).slice(0, 65)
        .forEach((b) => {
            b.lean = THREE.MathUtils.degToRad(1.3 + hash(b.i, 6) * 0.9);
            b.leanDir = hash(b.i, 7) * Math.PI * 2;
            b.kind = 1;
        });
    // fachadas conhecidas: nome, cor, desenho e comércio do térreo
    const front = list.filter((b) => b.first);
    const nearest = (s, n, max) => {
        let best = null;
        let dist = max;
        for (const b of front) {
            const e = Math.hypot(b.x + S0 - s, b.z + N0 - n);
            if (e < dist) [best, dist] = [b, e];
        }
        return best;
    };
    for (const it of LOOKS) {
        const b = nearest(it.s, it.n, 16);
        if (!b || b.fixo) continue;
        Object.assign(b, { tint: it.tint ?? b.tint, look: it.look ?? b.look, kind: it.kind ?? b.kind, seed: it.seed ?? b.seed, style: it.style, accent: it.accent });
        if (it.h && !b.known) Object.assign(b, { h: it.h, floors: Math.round(it.h / FLOOR_H) });
        else if (it.look === LOOK.curtain) b.h = it.h;
    }
    for (const [s, n, name] of NAMES) {
        const b = nearest(s, n, 16);
        if (b) b.name ??= name;
    }
    for (const [s, name, type] of SHOPS) {
        let best = null;
        let cost = 26;
        for (const b of front) {
            // térreo de retrato sem comércio fica como na foto
            if (b.retrato && !b.loja) continue;
            const back = Math.max(0, warpZ(b.x, ZONES.buildFront) - b.z - b.d / 2);
            const e = Math.max(0, Math.abs(b.x + S0 - s) - b.w / 2) + Math.max(0, back - 8) * 0.8 + (b.shops?.length || 0) * 3 + (b.w < 7 ? 8 : 0);
            if (e < cost && (b.shops?.length || 0) < Math.max(1, Math.floor(b.w / 4.2))) [best, cost] = [b, e];
        }
        if (best) (best.shops ||= []).push({ s, name, type });
    }
    for (const b of front) {
        if (b.loja && !b.shops && b.loja.lojas) b.shops = b.loja.lojas.map((name) => ({ s: b.x + S0, name, type: /rest/i.test(name) ? 'comida' : 'servico' }));
        b.numero ??= streetNumber(b.i, b.x + S0);
    }
    return list;
})();

/** Enchimento além da faixa mapeada: quadras regulares, casario baixo e algumas torres. */
function filler(depth) {
    const list = [];
    for (let z = -545; z > depth; z -= 30) {
        if (((-z) % 90) < 14) continue;
        for (let x = WORLD_WEST + 8, k = 0; x < WORLD_EAST - 8; x += 26, k++) {
            const i = 100000 + k * 64 + Math.round(-z / 30);
            // quadra inteira mais rala ou mais cheia (praça, galpão, miolo de casas)
            const block = hash(Math.floor((x - WORLD_WEST) / 104) * 31 + Math.floor(-z / 90), 9);
            if ((((x - WORLD_WEST) % 104) < 13) || hash(i, 0) < 0.1 + block * 0.45 || CANALS.some((c) => Math.abs(c.x - x) < 16)) continue;
            const r = hash(i, 1);
            const floors = r > 0.9 ? 8 + Math.floor(hash(i, 2) * 12) : 1 + Math.floor(r * 4.4);
            list.push({
                i, x: x + (hash(i, 3) - 0.5) * 5, z: z + (hash(i, 4) - 0.5) * 6, w: 12 + hash(i, 5) * 10, d: 14 + hash(i, 6) * 10, ry: 0,
                h: floors * FLOOR_H, floors, known: false, first: false, kind: floors >= 5 ? (r > 0.96 ? 2 : 0) : 1,
                tint: paint(hash(i, 7)), seed: hash(i, 8), look: 0, lean: 0, leanDir: 0
            });
        }
    }
    return list;
}

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qy = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** Base do prédio no mundo (rumo do mapa + inclinação dos tortos), sem escala. */
export function buildingFrame(b, out) {
    _e.set(Math.sin(b.leanDir) * b.lean, 0, Math.cos(b.leanDir) * b.lean);
    _q.setFromEuler(_e).multiply(_qy.setFromAxisAngle(UP, b.ry));
    return out.compose(_p.set(b.x, LAND_Y, b.z), _q, _s.set(1, 1, 1));
}

/**
 * Fachada desenhada no fragmento, com profundidade de verdade:
 *
 *   vão recuado   o vidro fica R metros atrás da parede. O raio de visão, em coordenadas do
 *                 vão, avança s·R (s = d.xy / d.z); se sai da abertura, o pixel é a espaleta.
 *   cômodo        do vidro para dentro o mesmo raio encontra a primeira face de uma caixa de
 *                 4 m (interior mapping): teto, piso, laterais e fundo, com luz caindo em
 *                 exp(−t/2). À noite a mesma caixa serve de ambiente aceso.
 *
 * Tudo some suavemente quando o vão ocupa poucos pixels, então a torre distante custa só a
 * grade de janelas.
 */
function facadeMaterial(nightUniform) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0, envMapIntensity: 1.05 });
    m.name = 'orlaFacade';
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNightLights = nightUniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec3 aInfo;
                varying vec2 vFacUv;
                varying vec3 vInfo;
                varying vec3 vFacN;
                varying vec3 vFacP;
                varying float vFacTile;
                varying float vFacHome;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                // torre instanciada: caixa unitária; vãos × pavimentos saem da escala da instância
                vec3 facSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                float facFloors = max(1.0, floor(aInfo.z / 8.0));
                float facRun = abs(normal.x) > 0.5 ? facSize.z : facSize.x;
                vFacUv = abs(normal.y) > 0.5 ? uv * facSize.xz * 0.25 : uv * vec2(max(2.0, floor(facRun / ${BAY.toFixed(1)} + 0.5)), facFloors);
                vInfo = vec3(aInfo.xy, mod(aInfo.z, 8.0));
                // casario de até 3 pavimentos: 7 em 10 têm telhado de telha (mesma conta de clayRoof)
                vFacTile = step(facSize.y, ${TILE_MAX_H.toFixed(1)}) * step(${TILE_SKIP.toFixed(1)}, fract(aInfo.x * 5.3));
                // casa: em 8 de 10 casos o térreo é de moradia, com janela e porta (ESTIMATIVA)
                vFacHome = step(facFloors, 4.0) * step(0.2, fract(aInfo.x * 11.3));
                vFacN = normalize(mat3(instanceMatrix) * normal);
                vFacP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uNightLights;
                varying vec2 vFacUv;
                varying vec3 vInfo;
                varying vec3 vFacN;
                varying vec3 vFacP;
                varying float vFacTile;
                varying float vFacHome;
                float facGlass;
                float facRough;
                vec3 facEmit;
                float facHash(vec2 p) {
                    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                    p3 += dot(p3, p3.yzx + 33.33);
                    return fract((p3.x + p3.y) * p3.z);
                }
                float facBox(vec2 p, vec2 a, vec2 b, vec2 aa) {
                    vec2 k = smoothstep(a - aa, a + aa, p) * (1.0 - smoothstep(b - aa, b + aa, p));
                    return k.x * k.y;
                }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    facGlass = 0.0; facRough = 0.86; facEmit = vec3(0.0);
                    vec3 wall = diffuseColor.rgb;
                    float kind = vInfo.y;
                    float seed = vInfo.x;
                    if (abs(vFacN.y) > 0.5 || kind > 2.5) {
                        float roof = step(0.5, abs(vFacN.y));
                        float n = facHash(floor(vFacUv * 5.0) + seed);
                        // laje impermeabilizada nas torres; telha cerâmica (duas queimas) no casario
                        vec3 clay = mix(vec3(0.6, 0.33, 0.22), vec3(0.5, 0.27, 0.19), step(0.5, fract(seed * 9.1)));
                        vec3 top = mix(vec3(0.42, 0.41, 0.39), clay, vFacTile);
                        diffuseColor.rgb = mix(wall * 0.86, top, roof * mix(0.72, 0.94, vFacTile)) * (0.94 + 0.12 * n);
                    } else {
                        vec2 cell = floor(vFacUv);
                        vec2 f = fract(vFacUv);
                        vec2 aa = fwidth(vFacUv) * 0.8 + 0.0005;
                        float detail = 1.0 - smoothstep(0.02, 0.11, max(aa.x, aa.y));
                        float h1 = facHash(cell + seed * 17.0);
                        float h2 = facHash(cell * 1.7 + seed * 5.0 + 3.0);
                        float street = step(vFacUv.y, 1.0) * step(0.5, vFacHome);
                        float ground = step(vFacUv.y, 1.0) - street;
                        // porta de madeira ou portão da garagem no lugar de uma das janelas
                        float door = street * step(abs(mod(cell.x + floor(seed * 7.0), 3.0)), 0.5);
                        float col3 = mod(cell.x + floor(seed * 3.0), 3.0);

                        // proporção do vão por tipologia; a cada três colunas, banheiro ou serviço
                        float slim = seed * 0.09;
                        vec2 a = kind < 0.5 ? vec2(0.09 + slim, 0.05) : kind < 1.5 ? vec2(0.15 + slim, 0.3) : vec2(0.03, 0.07);
                        vec2 b = kind < 0.5 ? vec2(0.91 - slim, 0.8) : kind < 1.5 ? vec2(0.85 - slim, 0.8) : vec2(0.97, 0.94);
                        float look = vInfo.z;
                        float ribbon = step(2.5, look) * step(look, 3.5);
                        float grid = step(3.5, look) * step(look, 4.5);
                        float curtain = step(4.5, look);
                        a = mix(a, vec2(-0.1, 0.4), ribbon);
                        b = mix(b, vec2(1.1, 0.9), ribbon);
                        a = mix(a, vec2(0.08, 0.1), grid);
                        b = mix(b, vec2(0.92, 0.9), grid);
                        a = mix(a, vec2(0.012, 0.02), curtain);
                        b = mix(b, vec2(0.988, 0.98), curtain);
                        float service = look < 2.5 && kind > 0.5 && kind < 1.5 && seed > 0.35 ? step(col3, 0.5) * (1.0 - ground) : 0.0;
                        a = mix(a, vec2(0.36, 0.5), service);
                        b = mix(b, vec2(0.64, 0.8), service);
                        a = mix(a, vec2(0.12, 0.02), ground);
                        b = mix(b, vec2(0.88, 0.86), ground);
                        float open = facBox(f, a, b, aa) * (1.0 - door);

                        // ---- parede: pintura, faixas de pastilha, laje, escorridos ----
                        float band = step(0.7, facHash(vec2(cell.x, seed * 13.0)));
                        vec3 tile = seed < 0.35 ? vec3(0.5, 0.63, 0.66) : seed < 0.7 ? vec3(0.72, 0.58, 0.47) : vec3(0.6, 0.66, 0.55);
                        vec3 w = wall * mix(vec3(1.0), tile, band * 0.5);
                        // peitoril ou vão entre janelas em tom mais escuro: cada prédio com seu ritmo
                        float spandrel = step(0.5, fract(seed * 7.3)) * (1.0 - smoothstep(a.y - aa.y, a.y + aa.y, f.y)) * (1.0 - ground);
                        w *= 1.0 - spandrel * 0.2;
                        if (detail > 0.0) {
                            vec2 g = fract(vFacUv * vec2(34.0, 30.0));
                            float grout = (1.0 - step(0.12, g.x) * step(0.12, g.y)) * band;
                            w *= 1.0 - grout * 0.16 * detail;
                        }
                        float slab = 1.0 - smoothstep(0.05, 0.05 + aa.y, f.y);
                        w = mix(w, wall * 1.06, slab * (1.0 - ground) * step(0.3, fract(seed * 3.7)));
                        if (ground < 0.5) {
                            // moldura pintada em volta da janela (azul, marrom, cinza ou verde)
                            float ring = facBox(f, a - vec2(0.045, 0.05), b + vec2(0.045, 0.05), aa);
                            vec3 trimC = seed < 0.4 ? vec3(0.27, 0.33, 0.56) : seed < 0.6 ? vec3(0.42, 0.29, 0.2) : seed < 0.8 ? vec3(0.36, 0.38, 0.4) : vec3(0.3, 0.45, 0.4);
                            if (look > 0.5 && look < 1.5) w = mix(w, trimC, ring * 0.92);
                            // painel colorido entre as janelas do mesmo pavimento
                            float row_ = smoothstep(a.y - aa.y, a.y + aa.y, f.y) * (1.0 - smoothstep(b.y - aa.y, b.y + aa.y, f.y));
                            vec3 panelC = seed < 0.6 ? vec3(0.72, 0.5, 0.24) : seed < 0.8 ? vec3(0.45, 0.3, 0.22) : vec3(0.42, 0.52, 0.55);
                            if (look > 1.5 && look < 2.5) w = mix(w, panelC, row_ * 0.85);
                            // fita: peitoril claro contínuo; grelha: montantes claros em relevo
                            if (ribbon > 0.5) w = mix(w, vec3(0.93, 0.92, 0.9), smoothstep(0.08 - aa.y, 0.08 + aa.y, f.y) * (1.0 - smoothstep(0.3 - aa.y, 0.3 + aa.y, f.y)));
                        }
                        w *= 0.95 + 0.07 * facHash(vec2(cell.y, seed));
                        float streak = facHash(vec2(floor(vFacUv.x * 11.0), seed)) * smoothstep(0.75, 0.05, f.y);
                        w *= 1.0 - 0.09 * streak * streak;
                        w *= 0.82 + 0.18 * smoothstep(0.6, 4.0, vFacUv.y);
                        w = mix(w, mix(vec3(0.2, 0.2, 0.205), wall * 0.72, step(0.55, fract(seed * 5.1))), ground * 0.8);
                        float gateW = fract(seed * 23.0) < 0.4 ? 0.4 : 0.15;
                        vec3 leaf = gateW > 0.3 ? vec3(0.62, 0.62, 0.6) * (0.8 + 0.2 * step(0.2, fract(f.y * 18.0))) : vec3(0.24, 0.14, 0.09);
                        w = mix(w, leaf, door * facBox(f, vec2(0.5 - gateW, -0.1), vec2(0.5 + gateW, 0.74), aa));
                        // sombra curta sob o peitoril
                        w *= 1.0 - 0.18 * facBox(f, vec2(a.x, a.y - 0.05), vec2(b.x, a.y), aa) * detail;

                        if (kind > 0.5 && kind < 1.5 && ground + street < 0.5 && h1 > 0.5) {
                            // condensadora de ar sob a janela
                            float ac = facBox(f, vec2(0.24, 0.07), vec2(0.46, 0.23), aa);
                            float fan = length((f - vec2(0.38, 0.15)) * vec2(3.4, 3.0));
                            w = mix(w, vec3(0.62, 0.62, 0.6) * (fan < 0.19 ? 0.5 + 0.25 * step(0.5, fract(fan * 26.0)) : 1.0), ac * detail);
                        }

                        vec3 color = w;
                        if (open > 0.001) {
                            // raio de visão no referencial da fachada (metros → fração do vão)
                            vec3 v = normalize(vFacP - cameraPosition);
                            vec3 n = normalize(vFacN);
                            float inward = max(0.12, -dot(v, n));
                            vec2 s = vec2(dot(v, vec3(n.z, 0.0, -n.x)) / 3.4, v.y / 3.0) / inward;
                            vec2 p = f + s * mix(0.0, kind < 1.5 ? 0.2 : 0.07, detail);
                            float pane = facBox(p, a, b, aa);
                            vec3 reveal = w * (p.y > b.y ? 0.34 : p.y < a.y ? 0.95 : 0.62);

                            // caixilho: borda, montante central e travessa nas janelas antigas
                            vec2 fr = vec2(0.016, 0.02);
                            float inner = facBox(p, a + fr, b - fr, aa);
                            float mull = 1.0 - smoothstep(0.007, 0.007 + aa.x, abs(p.x - 0.5));
                            if (kind < 0.5) mull = max(mull, 1.0 - smoothstep(0.006, 0.006 + aa.x, abs(abs(p.x - 0.5) - (b.x - a.x) * 0.25)));
                            float glass = pane * mix(1.0, inner * (1.0 - mull), detail);
                            vec3 frameCol = seed < 0.4 ? vec3(0.09, 0.095, 0.1) : seed < 0.75 ? vec3(0.7, 0.7, 0.68) : vec3(0.3, 0.2, 0.13);

                            // cômodo atrás do vidro
                            vec3 paintIn = h2 < 0.4 ? vec3(0.72, 0.68, 0.6) : h2 < 0.75 ? vec3(0.62, 0.66, 0.66) : vec3(0.7, 0.55, 0.42);
                            vec3 room = paintIn * 0.2;
                            float lampFall = 0.55;
                            if (detail > 0.0) {
                                vec2 hit = (step(vec2(0.0), s) - p) / (sign(s) * max(abs(s), vec2(1e-3)));
                                float t = min(min(hit.x, hit.y), 4.2);
                                vec2 q = p + s * t;
                                vec3 face = t > 4.19 ? paintIn : hit.x < hit.y ? paintIn * 0.8 : s.y > 0.0 ? vec3(0.84) : vec3(0.32, 0.22, 0.14);
                                // fundo com quadro/estante em parte dos apartamentos
                                if (t > 4.19 && h1 > 0.35) face = mix(face, vec3(h2, 0.4 * h1, 0.3) * 0.5, facBox(q, vec2(0.3, 0.34), vec2(0.62, 0.62), aa * 4.0));
                                room = mix(room, face * mix(0.12, 0.62, exp(-t * 0.5)), detail);
                                lampFall = mix(lampFall, 0.35 + 0.65 * exp(-1.6 * length(q - vec2(0.5, 0.95))), detail);
                            }
                            // cortina de linho, persiana baixada ou vidro livre
                            float drape = step(0.46, h1) * (1.0 - ground);
                            float side = step(abs(p.x - 0.5) / (b.x - a.x), 0.5 - 0.42 * h2);
                            float shade = h1 > 0.82 ? step(mix(a.y, b.y, 0.25 + 0.6 * h2), p.y) : 1.0 - side;
                            float cur = drape * shade;
                            vec3 linen = mix(vec3(0.72, 0.68, 0.6), vec3(0.55, 0.57, 0.58), step(0.5, h2));
                            float fold = h1 > 0.82 ? 0.82 + 0.18 * step(0.35, fract(p.y * 26.0)) : 0.8 + 0.2 * sin(p.x * 70.0 + h1 * 6.0);
                            linen *= mix(0.88, fold, detail) * 0.52;
                            vec3 behind = mix(room, linen, cur);
                            behind *= 1.0 - 0.5 * smoothstep(b.y - 0.16, b.y, p.y);
                            // pele de vidro azul: o cômodo só aparece à noite
                            behind = mix(behind, wall * (0.62 + 0.14 * h1), curtain * (1.0 - 0.7 * uNightLights));

                            color = mix(w, mix(reveal, mix(frameCol, behind, glass / max(pane, 1e-3)), pane), open);
                            facGlass = open * glass;
                            facRough = mix(0.86, 0.07, facGlass);

                            // noite: parte dos apartamentos acesa; portaria sempre
                            float lit = step(1.0 - 0.36 * uNightLights, h2) * step(0.02, uNightLights) * (1.0 - ground);
                            vec3 warm = h1 > 0.86 ? vec3(0.66, 0.82, 1.0) : h1 > 0.5 ? vec3(1.0, 0.72, 0.42) : vec3(1.0, 0.56, 0.26);
                            vec3 glow = mix(room * 3.4 + 0.05, linen * 1.5, cur) * lampFall;
                            facEmit = warm * glow * facGlass * uNightLights * (lit * (0.8 + 1.5 * h1) + ground * 1.5);
                            facEmit += vec3(1.0, 0.8, 0.56) * room * facGlass * ground * 0.5;
                        }
                        diffuseColor.rgb = color;
                    }
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = facRough;')
            // vidro laminado: reflete mais que os 4 % de um dielétrico comum
            .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
                material.specularColorBlended = mix(material.specularColorBlended, vec3(0.12, 0.135, 0.14), facGlass);
                material.specularColor = mix(material.specularColor, vec3(0.12, 0.135, 0.14), facGlass);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += facEmit;`);
    };
    m.customProgramCacheKey = () => 'orlaFacadeV5';
    return m;
}

/**
 * Guarda-corpo em U (frente e laterais) e gradil de jardim, na mesma malha instanciada.
 * Tipo: 0 vidro laminado · 1 barras de ferro · 2 mureta de alvenaria · 3 tubo sobre pinos.
 * Corrimão no topo.
 * O tipo viaja no vermelho da cor da instância (cor + 2 × tipo, ver `RAIL_KIND`): assim os
 * quatro tipos saem num draw call só, em vez de um lote por geometria.
 */
const RAIL_KIND = 2;
function railMaterial() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.3, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.15 });
    m.name = 'orlaRail';
    // planos finos: uma passada só (o padrão desenha verso e frente em duas chamadas)
    m.forceSinglePass = true;
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRail;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float along = abs(normal.x) > 0.5 ? position.z * length(instanceMatrix[2].xyz) : position.x * length(instanceMatrix[0].xyz);
                float railKind = 0.0;
                #ifdef USE_INSTANCING_COLOR
                    railKind = floor(instanceColor.r / ${RAIL_KIND.toFixed(1)} + 0.25);
                    vColor.r -= railKind * ${RAIL_KIND.toFixed(1)};
                #endif
                vRail = vec3(along, uv.y, railKind);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRail;\nfloat railGlass;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    float ax = fwidth(vRail.x) + 1e-4;
                    float ay = fwidth(vRail.y) + 1e-4;
                    float top = smoothstep(0.945 - ay, 0.945 + ay, vRail.y);
                    float low = 1.0 - smoothstep(0.07 - ay, 0.07 + ay, vRail.y);
                    railGlass = 0.0;
                    if (vRail.z < 0.5) {
                        float post = 1.0 - smoothstep(0.022, 0.022 + ax, abs(fract(vRail.x / 1.25) - 0.5) * 1.25);
                        float solid = max(max(top, low), post * 0.9);
                        railGlass = 1.0 - solid;
                        diffuseColor = mix(vec4(diffuseColor.rgb * 0.5, 0.36), vec4(0.5, 0.52, 0.53, 1.0), solid);
                    } else if (vRail.z < 1.5) {
                        float w = ax / 0.12;
                        float d = abs(fract(vRail.x / 0.12) - 0.5);
                        float bar = mix(1.0 - smoothstep(0.075 - w * 0.5, 0.075 + w * 0.5, d), 0.17, clamp(w - 0.35, 0.0, 1.0));
                        diffuseColor.a = max(max(top, low), bar);
                    } else if (vRail.z > 2.5) {
                        // tubo branco sobre pinos curtos, a cada 90 cm
                        float bar = smoothstep(0.78 - ay, 0.78 + ay, vRail.y);
                        float w = ax / 0.9;
                        float pin = mix(1.0 - smoothstep(0.02, 0.02 + w, abs(fract(vRail.x / 0.9) - 0.5)), 0.05, clamp(w * 4.0 - 0.6, 0.0, 1.0));
                        diffuseColor.a = max(bar, pin);
                    } else {
                        float cope = smoothstep(0.9 - ay, 0.9 + ay, vRail.y);
                        diffuseColor.rgb *= mix(0.93, 1.08, cope) * (1.0 - 0.12 * smoothstep(0.35, 0.0, vRail.y));
                    }
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRail.z > 1.5 && vRail.z < 2.5 ? 0.85 : mix(0.42, 0.06, railGlass);');
    };
    m.customProgramCacheKey = () => 'orlaRailV2';
    return m;
}

const uNight = { value: 0 };
let kit = null;
let skyline = null;
/** Materiais e geometrias de vida longa: os setores entram e saem, isto fica. */
function cityKit() {
    if (kit) return kit;
    // caixa unitária sem a face inferior (enterrada), base em y = 0
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const keep = [];
    for (let f = 0; f < 6; f++) if (f !== 3) for (let k = 0; k < 6; k++) keep.push(box.index.array[f * 6 + k]);
    box.setIndex(keep);
    box.setAttribute('color', new THREE.BufferAttribute(new Float32Array(box.attributes.position.count * 3).fill(1), 3));
    // U de três planos, base em y = 0: frente em +z e as duas laterais
    const rail = mergeGeometries([
        new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0.5),
        new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0.5, 0.5, 0),
        new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2).translate(-0.5, 0.5, 0)
    ]);
    return kit = {
        box, rail,
        facade: facadeMaterial(uNight),
        railMat: railMaterial(),
        tpl: new Map()
    };
}

/** A cidade inteira: uma torre instanciada por pegada do mapa. */
export function createCity(quality) {
    const K = cityKit();
    const reach = quality.id === 'low' ? -300 : quality.id === 'medium' ? -420 : -1e9;
    const list = BUILDINGS.filter((b) => b.first || b.z > reach);
    const mapped = list.length;
    if (quality.id !== 'low') list.push(...filler(quality.id === 'medium' ? -900 : -1330));
    const mesh = new THREE.InstancedMesh(K.box, K.facade, list.length);
    mesh.name = 'skyline';
    const info = new Float32Array(list.length * 3);
    const m = new THREE.Matrix4();
    const sc = new THREE.Matrix4();
    const col = new THREE.Color();
    list.forEach((b, k) => {
        mesh.setMatrixAt(k, buildingFrame(b, m).multiply(sc.makeScale(b.w, b.h, b.d)));
        mesh.setColorAt(k, col.set(b.tint));
        info[k * 3] = b.seed;
        info[k * 3 + 1] = b.kind;
        // desenho (0 a 7) e pavimentos no mesmo número
        info[k * 3 + 2] = b.look + 8 * b.floors;
    });
    // o atributo por instância fica numa cópia da caixa (a original serve aos coroamentos)
    const geo = K.box.clone();
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
    mesh.geometry = geo;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    const at = new Map(list.map((b, k) => [b, k]));
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    /** Esconde (ou devolve) as caixas dos prédios que têm torre montada. */
    const cover = (hidden, on) => {
        for (const b of hidden) {
            const k = at.get(b);
            if (k === undefined) continue;
            mesh.setMatrixAt(k, on ? none : buildingFrame(b, m).multiply(sc.makeScale(b.w, b.h, b.d)));
            mesh.instanceMatrix.addUpdateRange(k * 16, 16);
        }
        mesh.instanceMatrix.needsUpdate = true;
    };
    mesh.onAfterRender = () => mesh.instanceMatrix.clearUpdateRanges();
    return skyline = {
        root: mesh,
        cover,
        facade: K.facade,
        count: mapped,
        // no mapa (câmera a quilômetros) só entra o que é do mapa: o enchimento fica de fora
        update(t, dt, ctx) {
            mesh.count = ctx.camera.position.y > 2500 ? mapped : list.length;
        },
        setNight(k) {
            uNight.value = k;
        }
    };
}

/**
 * Prédios do setor que se veem da avenida. A 1ª fila troca a caixa instanciada por uma torre com
 * volume (torres.js) e ganha portaria, jardim de frente e gradil (portaria.js); a caixa some só
 * quando a torre entra na tela. Quem está atrás, a até 70 m da calçada, ganha coroamento; a casa
 * de rua lateral, até 115 m, ganha telhado de água, muro, gradil e portão (ESTIMATIVA: o mapa só
 * traz o contorno). O muro fica onde sobra recuo entre a fachada e a calçada de 2 m.
 */
export function citySector({ quality, batch, terrain }) {
    const K = cityKit();
    const near = BUILDINGS.filter((b) => b.x >= X_WEST && b.x < X_EAST && (b.first || b.z > warpZ(b.x, ZONES.buildFront) - (b.floors < 5 ? 115 : 70)));
    if (!near.length) return null;
    const root = new THREE.Group();
    root.name = 'cityDetail';
    const boxes = new Map();
    const rails = [];
    const shell = new Shell();
    const base = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    /** Caixa com base em y, no referencial do prédio. */
    const pb = (w, h, d, x, y, z, color) => {
        let list = boxes.get(color);
        if (!list) boxes.set(color, list = []);
        list.push(new THREE.Matrix4().multiplyMatrices(base, local.compose(p.set(x, y, z), q.identity(), sc.set(w, h, d))));
    };
    const rail = (x, y, z, w, h, d, ry, kind, tint) => {
        rails.push({ m: new THREE.Matrix4().multiplyMatrices(base, local.compose(p.set(x, y, z), q.setFromAxisAngle(UP, ry), sc.set(w, h, d))), kind, tint });
    };
    const lawns = [];
    const paths = [];
    // quem está atrás e aparece entre os da frente também ganha volume, com laterais lisas
    const deep = quality.id !== 'low';
    const solid = [];
    const plants = {};
    const kits = prepareGarden(quality);

    /** Muro baixo com gradil e portão na divisa com a calçada da rua lateral. */
    const houseFront = (b, r) => {
        const z = b.d / 2 + Math.min(5, b.rua - SIDEWALK);
        const hw = b.w / 2;
        const [c, s] = [Math.cos(b.ry), Math.sin(b.ry)];
        // casa de esquina ou de rua curva: o muro não atravessa a pista nem a calçada da avenida
        if ([-hw, 0, hw].some((u) => {
            const [x, y] = [b.x + s * z + c * u, b.z + c * z - s * u];
            return onRoad(x, y) || y > warpZ(x, ZONES.buildFront);
        })) return;
        const gate = Math.min(3, b.w * 0.45);
        const right = r(70) < 0.5;
        const [a, e] = right ? [-hw, hw - gate] : [gate - hw, hw];
        const iron = r(71) < 0.6 ? 0x1f2426 : 0xe6e6e2;
        const full = r(72) < 0.3;
        // parte das casas fecha a frente com muro alto; as outras, mureta e gradil
        pb(e - a, full ? 2.1 : 0.8, 0.16, (a + e) / 2, 0, z, r(73) < 0.5 ? b.tint : 0xe6e1d6);
        if (!full) rail((a + e) / 2, 0.8, z, e - a, 1.2, 0.04, 0, 1, iron);
        rail(right ? hw - gate / 2 : gate / 2 - hw, 0.05, z, gate, 1.95, 0.04, 0, full ? 2 : 1, iron);
    };
    for (const b of near) {
        buildingFrame(b, base);
        const { w, d, h, seed, tint, floors } = b;
        const r = (k) => hash(b.i, 10 + k);
        const clay = clayRoof(b);
        const built = b.first || (deep && (floors >= 5 || b.z > HOUSES_Z));
        if (built) solid.push(b);
        const tiledRoof = clay && floors < 4 && !b.retrato;
        if (tiledRoof) {
            const g = hipRoofGeo(w, d, Math.min(2.4, Math.min(w, d) * 0.24), 0, built ? h + 0.45 : h - 0.02, 0, 0.5);
            g.applyMatrix4(base);
            g.userData.real = true;
            terrain.ground.add([g], S.tile, 0xc98a70, true);
        }
        if (b.rua > SIDEWALK + 0.8) houseFront(b, r);
        if (!built) {
            // casario com telha: o beiral cobre o topo da parede; sem telha, platibanda
            if (!tiledRoof) pb(w + 0.34, floors < 5 ? 0.5 : 0.95, d + 0.34, 0, h, 0, tint);
            if (floors >= 5) {
                pb(w * 0.34, 3.1, d * 0.38, (r(1) - 0.5) * w * 0.28, h + 0.95, (r(2) - 0.5) * d * 0.2, ACCENTS[Math.floor(r(0) * ACCENTS.length)]);
                pb(w * 0.18, 2.2, d * 0.22, (r(3) - 0.5) * w * 0.46, h + 0.95, (r(4) - 0.5) * d * 0.45, 0xc8cac6);
            }
            continue;
        }
        shell.m.copy(base);
        const low = !b.first || quality.id === 'low';
        let tower = null;
        for (const part of b.partes || [b]) {
            // corpo de um prédio composto: medidas próprias no referencial do lote
            const c = part === b ? b : { ...b, w: part.w ?? w, d: part.d ?? d, h: part.h, floors: part.fl, retrato: part.st, chao: part.chao, i: b.i * 8 + b.partes.indexOf(part) };
            if (part !== b) {
                buildingFrame(b, base).multiply(local.makeTranslation(part.dx ?? 0, part.y0 ?? 0, d / 2 - (part.df ?? 0) - c.d / 2));
                shell.m.copy(base);
            }
            const made = raise(shell, c, r, low);
            for (const it of made.rails) {
                const f = it.face;
                const mid = it.at ?? it.d / 2;
                rail(f.ox + f.tx * it.u + f.nx * mid, it.v, f.oz + f.tz * it.u + f.nz * mid, it.w, it.h ?? 1.02, it.d, Math.atan2(f.nx, f.nz) + (it.turn ?? 0), it.kind, it.tint);
            }
            // a portaria é a do corpo principal, com a posição corrigida para o lote
            if (!tower) {
                tower = made;
                if (made.lobby && part !== b) {
                    const off = w / 2 + (part.dx ?? 0) - c.w / 2;
                    made.lobby.u += off;
                    if (made.lobby.garage) made.lobby.garage = made.lobby.garage.map((u) => u + off);
                }
            }
        }
        if (!b.first) continue;

        // frente do lote: do fundo da calçada até a fachada
        buildingFrame({ ...b, lean: 0 }, base);
        const cs = Math.cos(b.ry);
        const sn = Math.sin(b.ry);
        const faceX = b.x + sn * (d / 2);
        const faceZ = b.z + cs * (d / 2);
        const gap = warpZ(faceX, ZONES.buildFront) - faceZ;
        // muro e gradil são retos e paralelos à fachada: em prédio enviesado vale o menor recuo
        // entre o meio e as pontas, senão a quina do muro sai pela calçada e entra na pista
        const reach = Math.min(...[-w / 2, 0, w / 2].map((u) => {
            const x = faceX + cs * u;
            const z = faceZ - sn * u;
            let t = 0;
            for (let k = 0; k < 4; k++) t = (warpZ(x + sn * t, ZONES.buildFront) - z) / cs;
            return t;
        }));
        const site = {
            batch, base,
            rails: { push: (it) => rail(it.x, it.y, it.z - 0.02, it.w, it.h, 0.04, 0, it.kind, it.tint) },
            halo: (x, y, z, s) => {
                p.set(x, y, z).applyMatrix4(base);
                batch.halos.push({ x: p.x, y: p.y, z: unwarpZ(p.x, p.z), s });
            },
            plant(kind, variant, x, y, z, scale) {
                p.set(x, y, z).applyMatrix4(base);
                (plants[`${kind}:${variant}`] ||= []).push({ x: p.x, y: p.y + 0.02, z: p.z, real: true, rot: hash(b.i, Math.round(x * 13) + 900) * 6.28, scale });
            }
        };
        if (tower.lobby) portaria(site, b, tower.lobby, Math.min(reach, 40), tower.st, r);
        if (gap > 0.6 && gap < 60) {
            const hw = w / 2;
            // o canteiro segue o rumo do prédio; só o lado da calçada acompanha a linha dela
            const corner = (u, t) => {
                const x = faceX + cs * u;
                const zf = faceZ - sn * u;
                return [x, zf + (warpZ(x, ZONES.buildFront) + 0.02 - zf) * t];
            };
            const quad = (u0, u1, y, list) => {
                const [ax, az] = corner(u0, 0);
                const [bx, bz] = corner(u1, 0);
                const [cx, cz] = corner(u0, 1);
                const [dx, dz] = corner(u1, 1);
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute([ax, y, az, bx, y, bz, cx, y, cz, dx, y, dz], 3));
                g.setAttribute('uv', new THREE.Float32BufferAttribute([ax / 4, az / 4, bx / 4, bz / 4, cx / 4, cz / 4, dx / 4, dz / 4], 2));
                g.setIndex([0, 2, 1, 1, 2, 3]);
                g.computeVertexNormals();
                g.userData.real = true;
                list.push(g);
            };
            quad(-hw, hw, LAND_Y - 0.005, b.shops || floors < 5 || gap < 2.4 ? paths : lawns);
            const lobby = tower.lobby;
            if (lobby && floors >= 5) {
                quad(lobby.u - hw - 1.1, lobby.u - hw + 1.1, LAND_Y + 0.012, paths);
                if (lobby.garage) quad(lobby.garage[0] - hw, lobby.garage[1] - hw, LAND_Y + 0.012, paths);
            }
        }
    }

    // coroamentos no lote estático do setor: um modelo de caixa por cor
    for (const [color, list] of boxes) {
        let tpl = K.tpl.get(color);
        if (!tpl) K.tpl.set(color, tpl = P.box(1, 1, 1, 0, 0.5, 0, color));
        batch.add(tpl, list, { real: true });
    }
    terrain.ground.add(lawns, S.grass);
    terrain.ground.add(paths, S.concrete, 0xcfcac0);
    for (const t of sideStreets().trees) {
        if (t.x < X_WEST || t.x >= X_EAST) continue;
        const kind = t.r < 0.55 ? 'round:0' : t.r < 0.8 ? 'amendoeira:1' : 'ipe:' + (t.r < 0.9 ? 0 : 1);
        (plants[kind] ||= []).push({ x: t.x, y: LAND_Y, z: t.z, real: true, rot: t.r * 40, scale: 0.62 + ((t.r * 9.7) % 1) * 0.3 });
    }
    for (const [id, items] of Object.entries(plants)) {
        const [kind, v] = id.split(':');
        root.add(plant(kits[kind][v % kits[kind].length], items));
    }

    if (shell.size) root.add(shell.build(towerSkin(uNight)));
    if (rails.length) {
        const mesh = new THREE.InstancedMesh(K.rail, K.railMat, rails.length);
        const col = new THREE.Color();
        rails.forEach((it, k) => {
            mesh.setMatrixAt(k, it.m);
            col.set(it.tint);
            col.r += it.kind * RAIL_KIND;
            mesh.setColorAt(k, col);
        });
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.userData.sharedGeometry = true;
        mesh.userData.reach = 420;
        root.add(mesh);
    }
    let shown = false;
    return {
        root,
        update() {
            if (shown) return;
            shown = true;
            skyline?.cover(solid, true);
        },
        dispose() {
            if (shown) skyline?.cover(solid, false);
        }
    };
}
