/**
 * Skyline da orla — a "muralha" de torres residenciais de Santos, nas pegadas do mapa.
 *
 * Posição, largura, profundidade e rumo de cada prédio vêm de REAL.buildings (5.145 pegadas
 * de Overture/OSM, Google Open Buildings e Microsoft ML Buildings, do lado da cidade, até
 * 500 m da avenida). Pegadas tiradas de imagem aérea desenham a cobertura, não a base: em
 * torre alta podem estar alguns metros fora do lugar. O mapa registra altura ou pavimentos
 * em ~9 % das pegadas. Sem registro ou retrato, a altura é ESTIMATIVA, nesta ordem:
 *
 *   tipologia de casa no OSM   casa ou sobrado, 1 a 2 pavimentos (semente = índice)
 *   pegada < 130 m²            idem
 *   leitura de satélite        REAL.buildingSat, erro médio de 2 a 3 pavimentos; até 8 em
 *                              pegada < 200 m² fora da 1ª fila
 *   sem leitura (raro)         1ª fila com pegada ≥ 220 m²: quantil das medidas (p25 23 m, mediana
 *                              34 m, p75 41 m, p95 71 m); demais: 2 a 16 pavimentos, mais
 *                              baixos quanto mais longe da praia
 *
 * Pegada que invade a calçada da avenida (erro do mapa) é recuada até 1,5 m atrás dela.
 * O horizonte usa uma seleção adicional de pegadas de 530 m a 1,3 km (horizonte.js).
 *
 * Três tipologias reais da Av. Vicente de Carvalho / Presidente Wilson / Bartolomeu de Gusmão:
 *   kind 0 — edifícios residenciais com varandas contínuas ou moduladas, portas-balcão de vidro,
 *            forro amadeirado nas sacadas e pastilhas cerâmicas;
 *   kind 1 — torres modernistas dos anos 60–80 (incluindo os famosos "prédios tortos" entre os
 *            canais 3 e 6, inclinados 1,3–2,2° sobre argila marinha), janelas recuadas, brises,
 *            venezianas e pilotis no térreo;
 *   kind 2 — edifícios contemporâneos envidraçados com pele de vidro laminado verde-azulado.
 * Inclinação só onde há referência individual em retratos.js.
 *
 * Otimizações:
 *   - uma chamada para caixas instanciadas e uma para os contornos irregulares do OSM;
 *     janelas, espaletas e cômodos são do fragmento;
 *   - coroamentos, marquises e pilares da frente entram no lote estático do setor (batch.js);
 *   - guarda-corpos (vidro, ferro, alvenaria), lajes de varanda e gradis dos jardins são
 *     instanciados por setor e somados num lote global (visibility.js).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indexSurface, touchMesh } from './superficies.js';
import { sectorOf, ZONES, LAND_Y, S0, N0, X_WEST, X_EAST, PLACES, CANALS, warpZ, warpSlope, unwarpZ } from './config.js';
import { REAL } from './orla-real.js';
import { EDIFICIOS } from './edificios-osm.js';
import { HORIZONTE } from './horizonte.js';
import { contornos } from './contornos.js';
import { S } from './ground.js';
import { P } from './props.js';
import { NAMES, LOOKS, LOOK, PALETTE, SHOPS, streetNumber } from './fachadas.js';
import { RETRATOS } from './retratos.js';
import { sideStreets } from './ruas.js';
import { canalDistance, canalRings, clearCanal } from './canais.js';
import { cutCanals } from './calha.js';
import { TRAVESSAS, streetAt } from './travessas.js';
import { Shell, raise, towerSkin, streetFloor } from './torres.js';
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
/** Cores aproximadas para nomes do OSM. Se o mapa dá o RGB, ele tem precedência. */
const PAINT = { orange: 0xdf833e, white: 0xffffff, yellow: 0xf2d769, brown: 0x895a41, red: 0xac4d36, maroon: 0x78362d, grey: 0x888784 };
const mappedPaint = (key) => key?.startsWith('#') ? parseInt(key.slice(1), 16) : PAINT[key];
/** Sem registro, telha cerâmica em 70% do casario baixo. */
function clayRoof(b) {
    if (b.osm?.shape === 'flat' || b.osm?.type === 'roof' || b.osm?.roof === 'grey') return null;
    if (b.osm?.roof) return mappedPaint(b.osm.roof);
    if (b.h <= 10 && (b.seed * 5.3) % 1 >= 0.3) return (b.seed * 9.1) % 1 >= 0.5 ? 0x804531 : 0x99543a;
    return null;
}
/** Casa atrás da primeira fila ganha volume até esta distância: é o que aparece entre os prédios. */
const HOUSES_Z = -92;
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

// marcos com modelo próprio (landmarks.js): a pegada do mapa fica de fora
// O ponto do Museu de Pesca cai no miolo do lote; o bloco da frente (61,3 × 16 m no mapa) tem
// centro próprio e sai pelo último item.
const OWNED = [[PLACES.basilica, 44], [PLACES.pinacoteca, 26], [PLACES.museuPesca, 30], [{ x: 2403.4, z: -56.9 }, 6],
    // modelos de shops.js: McDonald's, Tertúlia, posto Rede Sete e Escolástica Rosa
    [{ x: 4970.9 - S0, z: -46.7 - N0 }, 5], [{ x: 4977.8 - S0, z: -19.2 - N0 }, 3],
    [{ x: 6076 - S0, z: -38 - N0 }, 9], [{ x: 6091.4 - S0, z: -6.5 - N0 }, 3], [{ x: 6105.4 - S0, z: -37.3 - N0 }, 3], [{ x: 5332.6 - S0, z: -29 - N0 }, 11], [{ x: 5040 - S0, z: -30 - N0 }, 14]].filter(([p]) => p);

/** Desenho dos prédios sem foto: a maioria lisa, com molduras, painéis, fitas e grelhas na proporção das fotos. */
const lookOf = (r, kind) => (kind === 2 ? LOOK.plain : r < 0.5 ? LOOK.plain : r < 0.68 ? LOOK.trim : r < 0.78 ? LOOK.panel : r < 0.88 ? LOOK.ribbon : LOOK.grid);

/** O retângulo estimado pela cobertura às vezes entra na transversal
 * (paralaxe da imagem aérea). O leito mapeado tem precedência nesse caso.
 * Recorta só a lateral que o invade, sem mudar contornos vetoriais do OSM. */
function clearStreet(b) {
    if (b.osm?.outline || b.known || b.osm?.type === 'roof') return;
    const cs = Math.cos(b.ry), sn = Math.sin(b.ry);
    const radius = Math.hypot(b.w, b.d) / 2 + 7;
    for (const s of TRAVESSAS) {
        if (b.z > s.z + radius || b.z < s.points.at(-1).z - radius || Math.abs(b.x - s.x) > radius + 70) continue;
        let near = Infinity;
        for (const p of s.points) {
            const dx = p.x - b.x, dz = p.z - b.z;
            const v = dx * sn + dz * cs;
            if (Math.abs(v) > b.d / 2 + 1.5) continue;
            const u = dx * cs - dz * sn;
            if (Math.abs(u) < Math.abs(near)) near = u;
        }
        const over = b.w / 2 + s.width / 2 + 0.25 - Math.abs(near);
        if (over <= 0 || over > 7) continue;
        // As casas mais estreitas conservam pelo menos 4 m de frente.
        const trim = Math.min(over, Math.max(0, b.w - 4));
        const offset = (over - trim / 2) * Math.sign(near || 1);
        b.w -= trim;
        b.x -= cs * offset;
        b.z += sn * offset;
    }
}

// Lateral que dá para uma transversal acessível, inclusive em prédios
// sem fachada para a orla. Não sobrepõe portas a contornos assimétricos.
function sideFacingStreet(b) {
    if ((!b.first && b.osm?.outline) || b.d < 6 || b.h < 2.7 || b.osm?.type === 'roof' ||
        b.z + b.d / 2 < warpZ(b.x, ZONES.buildFront) - 110) return 0;
    const cs = Math.cos(b.ry), sn = Math.sin(b.ry);
    for (const side of [-1, 1]) {
        const x = b.x + side * b.w / 2 * cs;
        const z = b.z - side * b.w / 2 * sn;
        const street = streetAt(x, z, -9);
        if (!street) continue;
        const axis = street.points.find(p => p.z <= z) || street.points.at(-1);
        if ((axis.x - x) * side > street.width / 2 - 0.4) return side;
    }
    return 0;
}

/** Prédios do mapa, já em coordenadas do mundo e com o que o modelo estima. */
export const BUILDINGS = (() => {
    const src = REAL.buildings;
    const list = [];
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
        const osm = EDIFICIOS[i];
        const known = src[o + 5] > 0;
        const sat = parseInt(REAL.buildingSat[i], 36);
        const heightSource = !known ? (sat ? 'satelite' : 'estimativa') : osm?.height ? 'height' : osm?.levels ? 'levels' : 'mapa';
        const area = w * d;
        const depth = Math.min(1, Math.max(0, (-z - 60) / 440));
        let floors;
        if (osm?.type === 'roof') floors = 1;
        else if (known) {
            // Há conflitos nos próprios registros (ex.: 13 pavimentos em 23 m).
            // Conserva a altura e só usa a contagem se couberem os vãos de torres.js.
            const h = src[o + 5] / 10;
            const levels = osm?.levels;
            const step = (h - 3.4) / (levels - 1);
            floors = levels === 1 || (step >= 2.25 && step <= 6) ? levels : Math.max(1, Math.round(h / FLOOR_H));
        } else if (['house', 'detached', 'semidetached_house'].includes(osm?.type) || area < 130) floors = 1 + Math.floor(hash(i, 1) * 2);
        else if (sat) floors = Math.min(sat, area < 200 && !first ? 8 : 35);
        else if (first && area >= 220) floors = Math.round(frontFloors(0.2 + 0.8 * hash(i, 1)));
        else floors = Math.round(2 + hash(i, 1) ** 1.6 * (area > 300 ? 14 : 7) * (1 - depth * 0.5));
        const h = known ? src[o + 5] / 10 : osm?.type === 'roof' ? 5.5 : floors * FLOOR_H;
        const tall = floors >= 5;
        const r = hash(i, 2);
        const kind = osm?.material === 'glass' ? 2 : !tall ? 1 : first ? (r < 0.72 ? 0 : r < 0.89 ? 1 : 2) : (r < 0.4 ? 0 : r < 0.75 ? 1 : 2);
        list.push({
            i, x, z, w, d, ry: -src[o + 4] / 1000, h, floors, known, heightSource, first, kind, osm,
            tint: mappedPaint(osm?.colour) ?? paint(hash(i, 3)), seed: hash(i, 4), look: lookOf(hash(i, 12), kind), lean: 0, leanDir: 0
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
        // Uma foto identificada pode separar, por exemplo, o shopping das torres.
        // Uma atribuição só pela ordem na foto não substitui medidas do mapa.
        if (!b.known || !p.src) {
            if (p.h != null && p.h !== b.h) {
                b.h = p.h;
                b.heightSource = p.est ? 'estimativa' : p.src ?? 'foto';
            }
            b.floors = p.fl ?? b.floors;
        }
        Object.assign(b, { fixo: true, retrato: p.st, partes: p.partes, style: p.style, loja: p.loja, frente: p.frente, numero: p.numero });
        if (p.nome) b.name = p.nome;
        for (const key of ['tint', 'accent']) if (p[key] !== undefined) b[key] = p[key];
        if (p.torto) [b.lean, b.leanDir] = [THREE.MathUtils.degToRad(p.torto[0]), p.torto[1]];
        if (p.partes) b.retrato = p.partes[0].st;
        // A versão distante usa a tinta do retrato em vez de sortear outra cor.
        if (b.retrato) b.tint = b.retrato(b, (k) => hash(b.i, 10 + k)).wall ?? b.tint;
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
    for (const b of list) clearStreet(b);
    for (let k = list.length - 1; k >= 0; k--) if (!(list[k].osm?.outline && !list[k].first) && !clearCanal(list[k])) list.splice(k, 1);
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
        if (it.h && !b.known) Object.assign(b, { h: it.h, floors: Math.round(it.h / FLOOR_H), heightSource: it.src });
    }
    for (const [s, n, name] of NAMES) {
        const b = nearest(s, n, 16);
        if (b) b.name ??= name;
    }
    for (const b of list) {
        b.sideStreet = sideFacingStreet(b);
        b.name ??= REAL.buildingNames[b.i];
        b.roofColor = mappedPaint(b.osm?.roof) ?? clayRoof(b) ?? 0xaeaba4;
        b.known = b.heightSource === 'height' || b.heightSource === 'mapa' || b.heightSource === 'levels';
    }
    for (const [s, name, type] of SHOPS) {
        let best = null;
        let cost = 26;
        for (const b of front) {
            // térreo de retrato sem comércio fica como na foto
            if ((b.retrato && !b.loja) || b.osm?.type === 'roof') continue;
            const back = Math.max(0, warpZ(b.x, ZONES.buildFront) - b.z - b.d / 2);
            const e = Math.max(0, Math.abs(b.x + S0 - s) - b.w / 2) + Math.max(0, back - 8) * 0.8 + (b.shops?.length || 0) * 3 + (b.w < 7 ? 8 : 0);
            if (e < cost && (b.shops?.length || 0) < Math.max(1, Math.floor(b.w / 4.2))) [best, cost] = [b, e];
        }
        if (best) (best.shops ||= []).push({ s, name, type });
    }
    for (const b of front) {
        if (b.loja && !b.shops && b.loja.lojas) b.shops = b.loja.lojas.map((name) => ({ s: b.x + S0, name, type: /rest/i.test(name) ? 'comida' : 'servico' }));
        // Se o endereço do OSM diverge do cadastro ou da foto, omitir a placa.
        const number = b.numero ?? streetNumber(b.i);
        const osmNumber = b.osm?.number;
        b.numero = number != null && osmNumber != null && number !== osmNumber ? undefined : number ?? osmNumber;
    }
    return list;
})();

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

/** A silhueta distante fica em lotes globais, fora da varredura do setor.
 * Projeta no solo inclusive as casas que ficam só nessa camada no celular.
 * Cruza a divisa pelo tamanho da planta, não pelo setor que contém o centro. */
export function occupyCity(space) {
    const ring = [];
    for (const b of BUILDINGS) {
        const margin = (b.w + b.d) * 0.5;
        if (b.x < space.x0 - margin || b.x > space.x1 + margin || b.z < space.z0 - margin || b.osm?.type === 'roof') continue;
        const c = Math.cos(b.ry), s = Math.sin(b.ry);
        ring.length = 0;
        const point = (x, z) => ring.push(b.x + c * x + s * z, b.z + c * z - s * x);
        const outline = b.osm?.outline;
        if (outline && !b.first) {
            for (let i = 0; i < outline.length; i += 2) point(outline[i] / 10, outline[i + 1] / 10);
        } else {
            const x = b.w / 2, z = b.d / 2;
            point(-x, -z);
            point(x, -z);
            point(x, z);
            point(-x, z);
        }
        space.polygon(ring);
    }
    for (const t of sideStreets().trees) {
        if (t.x >= space.x0 - 1 && t.x <= space.x1 + 1) space.fill({ x: t.x, z: t.z, r: 0.19 });
    }
    for (const c of CANALS) {
        for (const ring of canalRings(c, 0.45)) space.polygon(ring);
    }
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
                attribute vec4 aInfo;
                attribute vec3 aRoof;
                varying vec2 vFacUv;
                varying vec3 vInfo;
                varying vec3 vFacN;
                varying vec3 vFacP;
                varying vec3 vFacTop;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vInfo = aInfo.xyz;
                vFacTop = aRoof;
                #ifdef USE_INSTANCING
                    // Caixa unitária: largura da instância e número de andares registrado por prédio.
                    vec3 facSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                    float facRun = abs(normal.x) > 0.5 ? facSize.z : facSize.x;
                    vFacUv = abs(normal.y) > 0.5 ? uv * facSize.xz * 0.25 : uv * vec2(max(2.0, floor(facRun / ${BAY.toFixed(1)} + 0.5)), aInfo.w);
                    vFacN = normalize(mat3(instanceMatrix) * normal);
                    vFacP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
                #else
                    // Contorno já erguido em coordenadas do mundo (contornos.js).
                    vFacUv = uv;
                    vFacN = normal;
                    vFacP = position;
                #endif`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uNightLights;
                varying vec2 vFacUv;
                varying vec3 vInfo;
                varying vec3 vFacN;
                varying vec3 vFacP;
                varying vec3 vFacTop;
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
                        diffuseColor.rgb = mix(wall * 0.86, vFacTop, roof) * (0.94 + 0.12 * n);
                    } else {
                        vec2 cell = floor(vFacUv);
                        vec2 f = fract(vFacUv);
                        vec2 aa = fwidth(vFacUv) * 0.8 + 0.0005;
                        float detail = 1.0 - smoothstep(0.02, 0.11, max(aa.x, aa.y));
                        float h1 = facHash(cell + seed * 17.0);
                        float h2 = facHash(cell * 1.7 + seed * 5.0 + 3.0);
                        float ground = step(vFacUv.y, 1.0);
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
                        float open = facBox(f, a, b, aa);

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
                        // sombra curta sob o peitoril
                        w *= 1.0 - 0.18 * facBox(f, vec2(a.x, a.y - 0.05), vec2(b.x, a.y), aa) * detail;

                        if (kind > 0.5 && kind < 1.5 && ground < 0.5 && h1 > 0.5) {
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
    m.customProgramCacheKey = () => 'orlaFacadeV4';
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
        treeBed: [
            P.cyl(0.76, 0.77, 0.085, 0, -0.024, 0, 0x8e8878, 14),
            P.cyl(0.68, 0.68, 0.024, 0, 0.009, 0, 0x64543e, 14),
            P.cyl(0.42, 0.5, 0.018, 0, 0.022, 0, 0x493f31, 10)
        ],
        facade: facadeMaterial(uNight),
        railMat: railMaterial(),
        tpl: new Map()
    };
}

/** Estimativa do horizonte só onde o mapa não informa altura nem número de pavimentos. */
function addHorizon(list, quality) {
    const reach = quality.id === 'low' ? 650 : quality.id === 'medium' ? 900 : 1300;
    for (let k = 0; k < HORIZONTE.length; k += 7) {
        if (-HORIZONTE[k + 1] > reach) break;
        const i = 100000 + k / 7;
        const x = HORIZONTE[k] - S0;
        const z = HORIZONTE[k + 1] - N0;
        const w = HORIZONTE[k + 2];
        const d = HORIZONTE[k + 3];
        const ry = -HORIZONTE[k + 4] / 100;
        const height = HORIZONTE[k + 5];
        const levels = HORIZONTE[k + 6];
        const floors = levels || (height ? Math.max(1, Math.round(height / FLOOR_H))
            : Math.round(1 + hash(i, 1) ** 1.6 * (w * d > 300 ? 8 : 3)));
        const b = { i, x, z, w, d, ry, h: height || floors * FLOOR_H, floors, seed: hash(i, 4), kind: 1, tint: paint(hash(i, 3)), look: 0, lean: 0, leanDir: 0 };
        b.roofColor = clayRoof(b) ?? 0xaeaba4;
        list.push(b);
    }
}

/** As mesmas pegadas da orla em todas as qualidades. Muda o alcance da silhueta ao fundo. */
export function createCity(quality) {
    const K = cityKit();
    const list = BUILDINGS.filter((b) => !b.osm?.outline);
    addHorizon(list, quality);
    const irregular = contornos(BUILDINGS.filter((b) => b.osm?.outline), K.facade, buildingFrame, BAY);
    const mesh = new THREE.InstancedMesh(K.box, K.facade, list.length);
    mesh.name = 'skyline';
    mesh.add(irregular.mesh);
    // As casas afastadas permanecem na camada global mesmo no celular.
    // O raio usa o contorno OSM ou a mesma caixa girada da instância.
    // Guardamos o índice antes que cover() oculte a primeira fila.
    indexSurface(irregular.mesh);
    const rows = new Map();
    function keep(b, index, cut) {
        const key = sectorOf(b.x);
        let row = rows.get(key);
        if (!row) rows.set(key, row = { maxZ: -Infinity, cells: [] });
        let radius = Math.hypot(b.w, b.d) * .5;
        const outline = b.osm?.outline;
        if (outline) for (let i=0; i<outline.length; i+=2) {
            radius = Math.max(radius, Math.hypot(outline[i], outline[i+1]) / 10);
        }
        radius += .01 + b.h * Math.abs(b.lean);
        row.maxZ = Math.max(row.maxZ, b.z + radius);
        row.cells.push({ x: b.x, z: b.z, radius, index, cut });
    }
    for (const [b, cut] of irregular.cuts) keep(b, -1, cut);
    const proxy = new THREE.Mesh(K.box, K.facade);
    indexSurface(proxy);
    const info = new Float32Array(list.length * 4);
    const roof = new Float32Array(list.length * 3);
    const m = new THREE.Matrix4();
    const sc = new THREE.Matrix4();
    const col = new THREE.Color();
    list.forEach((b, k) => {
        mesh.setMatrixAt(k, buildingFrame(b, m).multiply(sc.makeScale(b.w, b.h, b.d)));
        keep(b, k);
        mesh.setColorAt(k, col.set(b.tint));
        info.set([b.seed, b.kind, b.look, b.floors], k * 4);
        col.set(b.roofColor).toArray(roof, k * 3);
    });
    // o atributo por instância fica numa cópia da caixa (a original serve aos coroamentos)
    const geo = K.box.clone();
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
    geo.setAttribute('aRoof', new THREE.InstancedBufferAttribute(roof, 3));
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
            if (k === undefined) {
                irregular.cover(b, on);
                continue;
            }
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
        count: BUILDINGS.length,
        surface(ray, limit) {
            const { x, z } = ray.origin, i = sectorOf(x);
            const dx = ray.direction.x, dz = ray.direction.z;
            const horizontal = dx*dx + dz*dz;
            let best = null;
            for (let j = i - 1; j <= i + 1; j++) {
                const row = rows.get(j);
                if (!row || z + Math.min(0, dz * limit) > row.maxZ) continue;
                for (const cell of row.cells) {
                    const u = cell.x - x, v = cell.z - z;
                    const t = horizontal > 0 ? Math.max(0, Math.min(limit, (u*dx + v*dz) / horizontal)) : 0;
                    if ((u-t*dx)**2 + (v-t*dz)**2 > cell.radius**2) continue;
                    let h;
                    if (cell.cut) {
                        h = touchMesh(ray, irregular.mesh, limit, cell.cut[0], cell.cut[1]);
                    } else {
                        if (!mesh.instanceMatrix.array[cell.index*16+5]) continue;
                        mesh.getMatrixAt(cell.index, proxy.matrixWorld);
                        h = touchMesh(ray, proxy, limit);
                        // A caixa é compartilhada. A marca fica no espaço do mundo.
                        if (h) h.mesh = mesh;
                    }
                    if (!h) continue;
                    best = h;
                    limit = h.distance;
                }
            }
            return best;
        },
        setNight(k) {
            uNight.value = k;
        }
    };
}

/**
 * Prédios do setor que se veem da avenida. A 1ª fila troca a caixa instanciada por uma torre com
 * volume (torres.js) e ganha portaria, jardim de frente e gradil (portaria.js); a caixa some só
 * quando a torre entra na tela. Quem está atrás, a até 70 m da calçada, ganha coroamento.
 */
export function* citySector({ quality, batch, terrain }) {
    const K = cityKit();
    const near = BUILDINGS.filter((b) => b.x >= X_WEST && b.x < X_EAST && (b.first || b.sideStreet || b.z > warpZ(b.x, ZONES.buildFront) - 70));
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

    let count = 0;
    for (const b of near) {
        if (++count % 8 === 0) yield;
        // Nas fileiras de trás o contorno do mapa permanece visível em qualquer distância.
        if (b.osm?.type === 'roof' || (!b.first && b.osm?.outline)) continue;
        buildingFrame(b, base);
        const { w, d, h, seed, tint, floors } = b;
        const r = (k) => hash(b.i, 10 + k);
        const clay = clayRoof(b);
        const built = b.first || (deep && (floors >= 5 || b.z > HOUSES_Z));
        if (b.sideStreet) {
            shell.m.copy(base);
            streetFloor(shell, b);
        }
        if (built) solid.push(b);
        if (!built) {
            pb(w + 0.34, 0.95, d + 0.34, 0, h, 0, tint);
            // casario com telha: a cobertura fica um palmo acima da platibanda, com beiral
            if (clay) pb(w + 0.7, 0.14, d + 0.7, 0, h + 0.95, 0, clay);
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
        if (clay && (floors < 4 || b.osm?.shape === 'hipped') && !b.retrato) {
            const g = hipRoofGeo(w, d, Math.min(2.4, Math.min(w, d) * 0.24), 0, h + 0.45, 0, 0.5);
            g.applyMatrix4(base);
            g.userData.real = true;
            terrain.ground.add([g], S.tile, b.osm?.roof ? clay : 0xc98a70, true);
        }
        if (!b.first) continue;

        // frente do lote: do fundo da calçada até a fachada
        buildingFrame({ ...b, lean: 0 }, base);
        const cs = Math.cos(b.ry);
        const sn = Math.sin(b.ry);
        const faceX = b.x + sn * (d / 2);
        const faceZ = b.z + cs * (d / 2);
        const gap = warpZ(faceX, ZONES.buildFront) - faceZ;
        // Nas esquinas, esticar o jardim de um prédio recuado até a avenida
        // pode atravessar o leito da rua. Não cria o gradil nesse trecho.
        if (gap > 4 && [-w / 2, 0, w / 2].some(u => {
            const x = faceX + cs * u;
            return streetAt(x, warpZ(x, ZONES.buildFront - 1), 2);
        })) continue;
        // muro e gradil são retos e paralelos à fachada: em prédio enviesado vale o menor recuo
        // entre o meio e as pontas, senão a quina do muro sai pela calçada e entra na pista
        const reach = Math.min(...[-w / 2, 0, w / 2].map((u) => {
            const x = faceX + cs * u;
            const z = faceZ - sn * u;
            let t = 0;
            for (let k = 0; k < 4; k++) t = (warpZ(x + sn * t, ZONES.buildFront) - z) / cs;
            return t;
        }));
        // lote de esquina com canal: o muro para na borda da calha e o jardim perde o vão dela
        const canal = CANALS.find((c) => Math.abs(c.x - faceX) < w / 2 + 25);
        const side = [-w / 2, w / 2];
        if (canal) for (const s of [0, 1]) {
            const wet = (u) => [0.5, 1].some((t) => canalDistance(canal, faceX + cs * u + sn * reach * t, faceZ - sn * u + cs * reach * t) < canal.inner / 2 + 1);
            const step = s ? -0.5 : 0.5;
            let u = side[s];
            for (let k = 0, last = 0; k < 80; k++) {
                u += step;
                if (wet(u)) last = k + 1;
                else if (k - last > 16) {
                    if (last) side[s] += step * (last + 1);
                    break;
                }
            }
        }
        const site = {
            batch, base, side,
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
    const dry = (g) => {
        const x = g.attributes.position.getX(0);
        return CANALS.some((c) => Math.abs(c.x - x) < 90) ? cutCanals(g, 0.35) : g;
    };
    terrain.ground.add(lawns.map(dry), S.grass);
    terrain.ground.add(paths.map(dry), S.concrete, 0xcfcac0);
    for (const t of sideStreets().trees) {
        if (t.x < X_WEST || t.x >= X_EAST) continue;
        batch.add(K.treeBed, { x: t.x, y: LAND_Y, z: t.z }, { real: true, small: true, cast: false });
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
        occupy: occupyCity,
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
