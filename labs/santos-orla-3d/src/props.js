/**
 * Mobiliário urbano e de praia da orla de Santos:
 *   - Postes da avenida, globos do calçadão/passeio e torres de refletor da areia;
 *   - Bancos de madeira e ferro e lixeiras (relógio digital, placas e fiação em avenida.js);
 *   - Quiosques duplos de concreto com nome real, balcão, geladeiras e mesas (kiosks.js);
 *   - Os 7 postos de salvamento numerados, com torre de observação, escada e mastro;
 *   - Barracas de lona na areia, cadeirões de guarda-vidas, carrinhos e bancas de jornal;
 *   - Guarda-sóis de gomos, cadeiras de alumínio, cangas, coolers, bolas e baldinhos;
 *   - Traves de futebol, redes de vôlei/futevôlei, chuveiros e abrigos de ônibus.
 *
 * Tudo que é opaco entra no `StaticBatch` (1 material, uma fatia por setor). Fora dele ficam só
 * as redes (alfa), os halos e as poças de luz dos quiosques.
 *
 * Um setor por chamada (ver config.js): as peças-modelo são montadas uma vez e guardadas no
 * lote; cada chamada só decide onde elas vão dentro de [X_WEST, X_EAST].
 *
 * Do mapa (orla-real.js) vêm as posições dos quiosques (construções de ~9 × 9 m no jardim,
 * agrupadas junto aos canais), dos 7 postos de salvamento, das barracas fixas na areia e
 * dos pontos de ônibus. O restante segue o inventário da Prefeitura, em quantidade por
 * metro de orla: 658 bancos e 400 lixeiras em 4,9 km de jardim, um conjunto de duchas a
 * cada ~100 m (48 conjuntos) e os 96 totens azuis da ciclovia (um a cada ~51 m).
 *
 * Também têm endereço no mapa, na faixa entre a avenida e a areia: 9 estações do Bike Santos,
 * 7 sanitários e 10 paraciclos. A posição ao longo da orla é a do mapa; a
 * estação e o paraciclo encostam na ciclovia. O desenho de cada um é do modelo (bicicleta
 * branca de saia e cesto laranja e paraciclo amarelo em "U" seguem as fotos).
 */
import * as THREE from 'three';
import { installLifebuoys } from '../../shared/gfx/lifebuoy.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, paint, seeded } from '../../shared/gfx/core.js';
import { surf, timber, steel, glass, lit, cloth, fragile, joint } from './batch.js';
import { LAMPS, beachRowAt, floodAt } from './lights.js';
import {
    WALK_EAST, WALK_WEST, ZONES, CANALS, BEACHES, LAND_Y, GARDEN_KEEPOUT, PLATFORMS, groundY, shoreline, X_WEST, X_EAST, SECTOR_SEED, S0, N0,
    warpZ, unwarpZ, bandScale, bandGone, gardenKind, hasSand, sandWidth, onSand, crossingAt, MOUTHS, mapX, mapZ
} from './config.js';
import { GYM, GYMS, gymParts } from './ginastica.js';
import { FITNESS, PLAYGROUNDS, SHOWERS } from './pontos.js';
import { YARD, yardParts } from './parquinho.js';
import { CANVAS, HUES, clubBanner, clubTables, clubTent, coolerBox, drinkCart, familyTent, foodCart, menuBoard, plasticSet } from './areia.js';
import { summerCamps } from './veraneio.js';
import { cartMenu, CART_MENUS, MENUS } from './cardapio.js';
import { REAL } from './orla-real.js';
import { culturalEntrance, culturalSign } from './postos-culturais.js';
import { gardenPathA, openingsIn, crossPathsIn, CROSSINGS } from './terrain.js';
import { CANGA_HUES, groupParts, makeGroup } from './turma.js';
import { KIOSK_GROUPS, KIOSK_TABLES, KIOSK_BAY, kioskNames, kioskParts, kioskSign, kioskTint } from './kiosks.js';

const strip = (g) => {
    for (const k of Object.keys(g.attributes)) {
        if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) {
        const count = g.attributes.position.count;
        const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
        for (let i = 0; i < count; i++) arr[i] = i;
        g.setIndex(new THREE.BufferAttribute(arr, 1));
    }
    return g;
};

export const P = {
    box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) {
        const g = new THREE.BoxGeometry(w, h, d);
        if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
        g.translate(x, y, z);
        return paint(strip(g), color);
    },
    cyl(rt, rb, h, x, y, z, color, seg = 8, rx = 0, rz = 0) {
        const g = new THREE.CylinderGeometry(rt, rb, h, seg);
        if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
        g.translate(x, y, z);
        return paint(strip(g), color);
    },
    sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1, ws = 10, hs = 7) {
        const g = new THREE.SphereGeometry(r, ws, hs);
        g.scale(sx, sy, sz);
        g.translate(x, y, z);
        return paint(strip(g), color);
    },
    tube(points, r, color, seg = 6) {
        const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
        return paint(strip(new THREE.TubeGeometry(curve, points.length * 4, r, seg, false)), color);
    },
    geo(g, color) {
        return paint(strip(g), color);
    },
    merge(parts) {
        const g = mergeGeometries(parts);
        parts.forEach((p) => p.dispose());
        return g;
    }
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Instâncias no corte canônico, levadas ao real aqui (`real: true` para quem já está nele). */
export function instances(geometry, material, list, { cast = true, receive = false, colors = false, real = false } = {}) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
    const c = new THREE.Color();
    let n = 0;
    list.forEach((it) => {
        if (!real && bandGone(it.x, it.z)) return;
        _e.set(it.rx || 0, it.ry || 0, it.rz || 0);
        _q.setFromEuler(_e);
        const sc = it.s ?? 1;
        _m.compose(_p.set(it.x, it.y, real ? it.z : warpZ(it.x, it.z)), _q, _s.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc));
        mesh.setMatrixAt(n, _m);
        if (colors) mesh.setColorAt(n, c.set(it.color ?? 0xffffff));
        n++;
    });
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.computeBoundingSphere();
    return mesh;
}

let _propMat = null;
export function propMaterial() {
    if (!_propMat) {
        _propMat = new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: 0.64, metalness: 0.1, envMapIntensity: 0.95
        });
    }
    return _propMat;
}

function signTexture(lines, { w = 256, h = 128, bg = '#1c5fa8', fg = '#ffffff', font = 'bold 54px Arial' } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 0.5)) / lines.length + 2));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
export { signTexture };

export function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.32, 'rgba(255,244,218,0.45)');
    gr.addColorStop(1, 'rgba(255,235,190,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function netTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(245,245,240,0.95)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

/** Ponto do mapa (s, n) no corte canônico, onde os geradores trabalham. */
const fromMap = (s, n) => ({ x: s - S0, z: unwarpZ(s - S0, n - N0) });
const inRange = (list, margin = 0) => list.filter((it) => it.x >= X_WEST - margin && it.x < X_EAST + margin);

/**
 * Os 7 postos de salvamento, onde o mapa os mostra: [s, n, largura, fundo, rumo (rad)] da
 * pegada. 3, 5 (Gibiteca), 6 e 7 são construções com nome; 1, 2 e 4 vêm da construção sem nome
 * mais próxima do ponto marcado no mapa. `hx`/`hz` = meia pegada no corte canônico (o fundo
 * encolhe com a faixa do jardim), para reservas de espaço e colisão.
 */
const POSTOS = [
    [521, 55, 11.3, 25.1, 0.078], [1465, 64, 9.4, 19.9, 0.011], [2240, 35, 11.1, 21, -0.083], [2738, 39, 7.2, 15.5, -0.038],
    [3458, 43, 9.3, 17.4, 0.195], [4662, 51, 8.9, 17.8, 0.126], [5403, 35, 7.2, 20.8, -0.085]
].map(([s, n, w, d, rot], i) => {
    const at = fromMap(s, n);
    return { ...at, id: i + 1, w, d, ry: -rot, hx: w / 2 + 0.4, hz: (d / 2 + 0.4) / Math.max(0.5, bandScale(at.x, at.z)) };
});
/** Prisão e resgate podem ocorrer entre duas fatias de montagem, quando
 * X_WEST/X_EAST ainda são a janela de um setor distante. Consulte os sete. */
export function nearestPost(x, skip = 0) {
    let nearest, best = Infinity;
    for (const p of POSTOS) {
        const d = Math.abs(p.x - x);
        if ((skip && d <= skip) || d >= best) continue;
        nearest = p;
        best = d;
    }
    return nearest;
}

export function postoSpots(margin = 30) {
    return inRange(POSTOS, margin);
}

/**
 * Quiosques: 30 módulos duplos (60 quiosques), por grupo (`KIOSK_GROUPS`, kiosks.js). O mapa
 * mostra parte deles: construções sem nome de 6,5 a 14 m de lado no jardim, a menos de 120 m
 * do canal (as menores no mesmo grupo são sanitários e depósitos), mais os pontos em `mapped`.
 * Os que o mapa não tem entram na praça de quiosques, em posição ESTIMADA: fila junto ao
 * passeio da praia, 13 m de eixo a eixo, alternando os dois lados do centro do grupo.
 */
// Também protege o palco e a arquibancada da Concha no preenchimento do Canal 3.
const reserved = (x, z, m) => GARDEN_KEEPOUT.some((k) => (k.r
    ? (x - k.x) ** 2 + (z - k.z) ** 2 < (k.r + m) ** 2
    : x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m));
export const KIOSK_Z = 33.4;
const SEASIDE = REAL.seaside.filter((r) => r[8] === 'sea' && !r[7] && !r[6] && r[0] > 540 && r[0] < 5800);
const nearCanal = (x, d) => CANALS.some((c) => Math.abs(x - c.x) < d);
const KIOSKS = (() => {
    const mapped = SEASIDE.filter((r) => !r[10] && Math.min(r[2], r[3]) >= 6.5 && Math.max(r[2], r[3]) <= 14 && nearCanal(r[0] - S0, 120))
        .map((r) => ({ ...fromMap(r[0], r[1]), ry: -r[4] }))
        .filter((k) => k.z > ZONES.garden[0] + 2 && k.z < ZONES.wall - 2 && !POSTOS.some((q) => Math.hypot(q.x - k.x, q.z - k.z) < 14));
    const list = [];
    KIOSK_GROUPS.forEach((group) => {
        const quota = group.modules;
        const c = { x: group.s ? group.s - S0 : CANALS[group.canal].x };
        const known = [...(group.mapped || []).map(([s, n]) => ({ ...fromMap(s, n), ry: 0 })), ...(group.s ? [] : mapped)];
        const own = known.filter((k) => Math.abs(k.x - c.x) < 120).sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x)).slice(0, quota);
        for (let j = 0; own.length < quota && j < 24; j++) {
            const x = c.x + (j % 2 ? 1 : -1) * (21 + 13 * Math.floor(j / 2));
            const free = [...own, ...list].every((k) => Math.hypot(k.x - x, (k.z - KIOSK_Z) * bandScale(x, KIOSK_Z)) > 11.5)
                && POSTOS.every((q) => Math.abs(q.x - x) > q.hx + 7);
            if (free && !reserved(x, KIOSK_Z, 7) && gardenKind(x) === 0 && bandScale(x, KIOSK_Z) > 0.5) own.push({ x, z: KIOSK_Z, ry: 0, estimated: true });
        }
        own.sort((a, b) => a.x - b.x);
        const names = kioskNames(group);
        own.forEach((k, i) => { k.names = [names[i * 2], names[i * 2 + 1]]; });
        // o D’boa tem endereço no mapa: o letreiro vai para o módulo desse ponto
        if (group.pin) {
            const at = fromMap(...group.mapped[0]).x, home = own.reduce((a, b) => (Math.abs(a.x - at) < Math.abs(b.x - at) ? a : b)), now = own.find((k) => k.names.includes(group.pin));
            [home.names, now.names] = [now.names, home.names];
        }
        list.push(...own);
    });
    return list;
})();
export function kioskSpots(margin = 30) {
    return inRange(KIOSKS, margin);
}
/**
 * Barracas da areia com nome, no ponto em que o diretório de lugares (Overture) as coloca:
 * [s, n, nome]. O recuo no sentido do mar vem de cadastros feitos por celular e pode variar.
 */
const BEACH_TENTS = [
    [829, 128, 'ELIAS BATIDAS'], [1259, 130, 'BARRACA DO MARGARIDO'], [1416, 112, 'BILU BEACH & DRINKS'], [1448, 104, 'BARRACA ITAÚ'],
    [1486, 114, 'SANTA AREIA'], [1503, 128, 'ZÉ DAS BATIDAS'], [1574, 126, 'BARRACA DO INÁCIO'], [1610, 129, 'TOA A TOA'], [1660, 90, 'BARRACA DA MAZINHA'],
    [1933, 104, 'NOVO MILÊNIO'], [2010, 122, 'O PIRATA'], [2149, 118, 'NANI BATIDAS'], [2220, 82, 'BARRACA 007'], [2445, 101, 'BARRACA GONZAGA'],
    [2555, 84, 'AABB SANTOS'], [2645, 108, 'PÉ NA AREIA'], [2772, 86, 'ACARAÍ PRAIA CLUBE'], [2900, 126, 'BARRACA DA DILMA'], [2915, 112, 'MAR DE FRUTAS'],
    [2929, 98, 'PASTÉIS DO TONINHO'], [2972, 84, 'BARRACA S. MAGALHÃES'], [2994, 106, 'PRAIA SHOW'], [3016, 82, 'GABI SUCOS E AÇAÍ'], [3052, 96, 'ARNALDO BATIDAS'],
    [3192, 101, 'ASSIS DRINKS'], [3374, 116, 'BARRACA CAMPINEIRA'], [3449, 112, 'ESTAÇÃO 013'], [3782, 78, 'BARRACA DOS BANCÁRIOS'], [3859, 85, 'RD DRINKS'],
    [4094, 82, 'MOINHO PACÍFICO'], [4304, 98, 'MAR E SOL DRINKS'], [4930, 78, 'CREPE DA BIA'], [5128, 72, 'C. I. DE REGATAS'], [5197, 90, 'CLUBE DO ALEMÃO'],
    [5217, 72, 'VASCO DA GAMA'], [5249, 92, 'CARRINHO DO MÁRIO'], [5262, 76, 'BARRACA MÁRIO'], [5276, 74, 'ZELITOS LA PLAYA'], [5313, 73, 'PASTEL DA CIDA']
];
const SELLS = /BATIDAS|DRINKS|PAST|CREPE|CARRINHO|SUCOS|FRUTAS|MARGARIDO|PIRATA|TOA A TOA|PÉ NA AREIA|DILMA|INÁCIO|MAZINHA|NOVO MILÊNIO|SANTA AREIA/;
const FRIES = /PAST|CREPE/;
/**
 * Tendas de clube e associação (construções do mapa sobre a areia + as que têm nome) e carrinhos
 * com nome. A tenda usa o comprimento do mapa quando ele existe.
 */
const toWater = (x, z) => warpZ(x, ZONES.waterline) - warpZ(x, z);
const [TENTS, STALLS] = (() => {
    const list = SEASIDE.filter((r) => r[10] && Math.min(r[2], r[3]) >= 4.5 && Math.max(r[2], r[3]) <= 16)
        .map((r) => ({ ...fromMap(r[0], r[1]), len: clamp(Math.max(r[2], r[3]), 7, 12) }));
    const stalls = [];
    for (const [s, n, name] of BEACH_TENTS) {
        const at = fromMap(s, n);
        if (SELLS.test(name)) {
            stalls.push({ ...at, name, food: FRIES.test(name) ? 'pastel' : null });
            continue;
        }
        const near = list.find((t) => !t.name && Math.abs(t.x - at.x) < 9 && Math.abs(warpZ(t.x, t.z) - warpZ(at.x, at.z)) < 22);
        if (near) near.name = name;
        else list.push({ ...at, len: 10, name });
    }
    const dry = (t) => t.z > ZONES.sandTop + 1 && toWater(t.x, t.z) > 14;
    const tents = [];
    // a lona é larga: quem cairia por cima da vizinha anda para o lado
    for (const t of list.filter(dry).sort((a, b) => a.x - b.x)) {
        const last = tents[tents.length - 1];
        if (last && t.x - last.x < 6.6 && Math.abs(warpZ(t.x, t.z) - warpZ(last.x, last.z)) < 13) t.x = last.x + 6.6;
        t.z = Math.max(t.z, unwarpZ(t.x, warpZ(t.x, ZONES.sandTop) + t.len / 2 + 1.5));
        tents.push(t);
    }
    return [tents, stalls.filter(dry)];
})();
const clearOf = (x, z, dx, dz) => TENTS.every((t) => Math.abs(t.x - x) > dx + 2.8 || Math.abs(warpZ(t.x, t.z) - warpZ(x, z)) > dz + t.len / 2)
    && STALLS.every((t) => Math.abs(t.x - x) > dx + 1.4 || Math.abs(warpZ(t.x, t.z) - warpZ(x, z)) > dz + 1.4);
/** Lugar livre mais perto do pedido, andando de 4 em 4 m ao longo da areia. */
const settleAt = (g, m, dx, dz, busy = []) => {
    for (let k = 0; k < 16; k++) {
        const x = g.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4;
        const z = onSand(x, m);
        if (hasSand(x) && sandWidth(x) > 34 && !CANALS.some((c) => Math.abs(c.x - x) < c.width / 2 + dx + 2) && clearOf(x, z, dx, dz)
            && busy.every((b) => Math.abs(b.x - x) > dx + b.w / 2 + 1)) return { ...g, x, z };
    }
    return null;
};
/** Ponto do mapa na areia, com o conjunto inteiro para fora da guia. */
const mappedSpot = ([s, n], d) => {
    const x = mapX(s);
    const z = mapZ(n);
    return { x, z: unwarpZ(x, unwarpZ(x, z) < 40 ? z : Math.max(z, warpZ(x, ZONES.sandTop) + d / 2 + 0.8)), ry: 0 };
};
/** Academia de inox e parquinho de troncos: os mapeados no lugar exato, os outros perto de cada canal. */
export const GYM_SPOTS = FITNESS.map((p) => mappedSpot(p, GYM.d));
export const YARD_SPOTS = PLAYGROUNDS.map((p) => mappedSpot(p, YARD.d));
for (const g of GYMS) {
    const busy = () => [...GYM_SPOTS.map((q) => ({ x: q.x, w: GYM.w })), ...YARD_SPOTS.map((q) => ({ x: q.x, w: YARD.w }))];
    let at = GYM_SPOTS.find((q) => Math.abs(q.x - g.x) < 90);
    if (!at) {
        at = settleAt(g, 4.2, GYM.w / 2, GYM.d / 2, busy());
        if (!at) continue;
        GYM_SPOTS.push(at);
    }
    if (YARD_SPOTS.some((q) => Math.abs(q.x - at.x) < 90)) continue;
    const yard = settleAt({ x: at.x + GYM.w / 2 + 3 + YARD.w / 2, ry: 0 }, 5.5, YARD.w / 2, YARD.d / 2, busy());
    if (yard) YARD_SPOTS.push(yard);
}
/**
 * Conjuntos de ducha: os 16 com posição no OpenStreetMap e, nos vãos, um a cada ~112 m no começo da
 * areia (ESTIMADO), até perto dos 47 que a prefeitura informa.
 */
export const SHOWER_SPOTS = (() => {
    const list = SHOWERS.map(([s, n]) => ({ x: mapX(s), z: unwarpZ(mapX(s), mapZ(n)) }));
    for (let x = WALK_WEST + 60; x < WALK_EAST - 60; x += 112) {
        const near = (q, w) => Math.abs(q.x - x) < w / 2 + 5;
        if (!hasSand(x) || sandWidth(x) < 22 || CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + 7) || GYM_SPOTS.some((q) => near(q, GYM.w)) || YARD_SPOTS.some((q) => near(q, YARD.w)) || list.some((q) => Math.abs(q.x - x) < 78)) continue;
        const z = ZONES.sandTop + 1.4 / Math.max(0.3, bandScale(x, ZONES.sandTop + 2));
        if (clearOf(x, z, 4, 2)) list.push({ x, z });
    }
    return list;
})();
/** Pontos de ônibus da avenida: [x, lado] com lado −1 = calçada dos prédios, +1 = calçadão. */
// o abrigo de 4,5 m não cai na faixa, na boca de rua nem no retorno: anda até 14 m para o lado livre
export const BUS_STOPS = REAL.infra.bus_stop.filter((b) => Math.abs(b[1]) < 30).map((b) => {
    const side = b[1] < 0 ? -1 : 1;
    const x0 = b[0] - S0;
    for (let d = 0; d <= 14; d++) for (const x of [x0 + d, x0 - d]) {
        if (crossingAt(x, 6.2) === null && (side > 0 || !MOUTHS.some((m) => Math.abs(m.x - x) < m.half + 3.2))) return { x, side };
    }
    return { x: x0, side };
});

/** Duplica a face com a normal invertida: lona e tecido vistos por baixo sem DoubleSide. */
export function twoSided(g, inner = 0.62) {
    const n = g.attributes.position.count;
    const back = g.clone();
    const nor = back.attributes.normal.array;
    const col = back.attributes.color.array;
    for (let i = 0; i < n * 3; i++) {
        nor[i] = -nor[i];
        col[i] *= inner;
    }
    const idx = back.index.array;
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    return [g, back];
}

/** Superfície dobrável a partir de quadriláteros [[a, b, c, d], cor]. */
export function quads(list) {
    const pos = [];
    const col = [];
    const idx = [];
    const c = new THREE.Color();
    for (const [q, color] of list) {
        const base = pos.length / 3;
        c.set(color);
        for (const v of q) {
            pos.push(...v);
            col.push(c.r, c.g, c.b);
        }
        idx.push(base, base + 1, base + 2);
        if (q.length > 3) idx.push(base, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/**
 * Posto de salvamento na medida do mapa (largura `w` ao longo da praia × fundo `d`, de 7 a 11 m
 * por 15 a 25 m). Como nas fotos do Posto 4: caixa térrea branca de concreto com um pano de
 * pedra, laje de cobertura usada como terraço, guarda-corpo de tubo vermelho e uma torre
 * esguia com a cruz do salvamento. `upper` acrescenta o pavimento superior recuado com a sala
 * de observação (só o Posto 7 tem 6,2 m de altura no mapa; os demais têm 3,1 m ou não trazem
 * altura e ficam térreos). Frente = +Z (areia), fundos = −Z (jardim). O ritmo das janelas é
 * do modelo: o mapa só traz a pegada.
 */
function postoParts(q, WHITE, DARK) {
    const { w, d, id } = q, upper = id === 7;
    const culture = id === 4 || id === 5;
    const RED = 0xc23a2e;
    const TRIM = 0xe9e6dd;
    const PANE = 0x1b2c38;
    const hw = w / 2;
    const hd = d / 2;
    const F0 = 0.14;          // piso do térreo
    const F1 = 3.46;          // piso do terraço e do pavimento superior
    const d2 = d * 0.56;      // fundo do pavimento superior
    const z2 = -hd + d2 / 2;  // centro dele
    const zFront2 = -hd + d2; // fachada do superior voltada para o mar
    const parts = [
        // embasamento: desce abaixo do piso para fechar o desnível onde o posto avança na areia
        P.box(w + 0.6, 1.7, d + 0.6, 0, F0 - 0.85, 0, 0xc9c5ba),
        P.box(w, F1 - F0, d, 0, (F0 + F1) / 2, 0, WHITE),
        P.box(w + 0.04, 0.5, d + 0.04, 0, F0 + 0.25, 0, RED),
        P.box(w + 0.8, 0.22, d + 0.8, 0, F1 - 0.11, 0, TRIM),
        P.box(w + 0.84, 0.09, d + 0.84, 0, F1 - 0.06, 0, RED),
        // pano de pedra aparelhada na fachada do mar, ao lado da entrada
        surf(P.box(w * 0.34, F1 - F0 - 0.5, 0.12, -hw * 0.58, (F0 + F1) / 2 + 0.2, hd + 0.02, 0x6f7175), 0.9)
    ];
    if (upper) {
        parts.push(
            // pavimento superior e cobertura
            P.box(w - 0.5, 2.8, d2 - 0.25, 0, F1 + 1.4, z2 - 0.12, WHITE),
            P.box(w + 0.5, 0.2, d2 + 1.4, 0, F1 + 2.9, z2 + 0.4, TRIM),
            P.box(w + 0.54, 0.09, d2 + 1.44, 0, F1 + 2.94, z2 + 0.4, RED),
            // sala de observação: faixa envidraçada na frente do superior
            glass(P.box(w - 1.1, 1.25, 0.06, 0, F1 + 1.65, zFront2 - 0.2, PANE)),
            lit(P.box(w - 1.4, 0.06, 2.2, 0, F1 + 2.72, zFront2 - 1.5, 0xffedd2), 3.2),
            // caixa d'água e painel solar
            P.cyl(0.55, 0.6, 0.8, hw * 0.4, F1 + 3.4, z2 - d2 * 0.2, 0x3f79b4, 12),
            glass(P.box(Math.min(3, w * 0.4), 0.05, 1.6, -hw * 0.35, F1 + 3.16, z2, 0x15223a, 0, -0.3))
        );
        for (let k = 0; k <= Math.round((w - 1.1) / 1.1); k++) {
            parts.push(P.box(0.08, 1.3, 0.08, -(w - 1.1) / 2 + (k * (w - 1.1)) / Math.round((w - 1.1) / 1.1), F1 + 1.65, zFront2 - 0.18, WHITE));
        }
    } else {
        // torre esguia com a cruz do salvamento nas duas faces e a casa da escada ao lado
        const tx = hw * 0.3;
        const tz = hd - 1.4;
        parts.push(
            P.box(1.3, 3.4, 1.3, tx, F1 + 1.7, tz, WHITE),
            P.box(1.7, 0.14, 1.7, tx, F1 + 3.45, tz, TRIM),
            P.box(1.74, 0.07, 1.74, tx, F1 + 3.5, tz, RED),
            P.box(2.6, 2.3, 2.4, tx - 2.2, F1 + 1.15, tz - 0.4, WHITE),
            P.box(3.0, 0.14, 2.8, tx - 2.2, F1 + 2.35, tz - 0.4, TRIM)
        );
        for (const face of [1, -1]) {
            parts.push(
                P.box(0.86, 0.86, 0.04, tx, F1 + 2.55, tz + face * 0.67, 0x2c3034),
                lit(P.box(0.6, 0.2, 0.05, tx, F1 + 2.55, tz + face * 0.69, 0xf3f1ea), 1.4),
                lit(P.box(0.2, 0.6, 0.05, tx, F1 + 2.55, tz + face * 0.69, 0xf3f1ea), 1.4)
            );
        }
    }
    // aberturas: [x, y, z, largura, altura, face]
    const pane = (x, y, z, pw, h, side) => {
        const across = side === 'x';
        const t = 0.05;
        parts.push(P.box(across ? t : pw + 0.16, h + 0.16, across ? pw + 0.16 : t, x, y, z, 0xd4d1c8));
        const out = Math.sign(across ? x : z) * 0.02;
        parts.push(glass(P.box(across ? t : pw, h, across ? pw : t, x + (across ? out : 0), y, z + (across ? 0 : out), PANE)));
        for (let k = 1; k < Math.round(pw / 0.7); k++) {
            const o = -pw / 2 + (k * pw) / Math.round(pw / 0.7);
            parts.push(P.box(across ? 0.06 : 0.045, h, across ? 0.045 : 0.06, x + (across ? out : o), y, z + (across ? o : out), 0xd4d1c8));
        }
        parts.push(P.box(across ? 0.2 : pw + 0.3, 0.06, across ? pw + 0.3 : 0.2, x + out * 3, y - h / 2 - 0.09, z + (across ? 0 : out * 3), 0xb8b5ac));
    };
    // janelas em fita nas laterais: uma a cada ~3,4 m no térreo e no superior
    const bays = Math.max(3, Math.round(d / 3.4));
    for (let k = 0; k < bays; k++) {
        const z = -hd + ((k + 0.5) * d) / bays;
        for (const side of [-1, 1]) {
            pane(side * (hw + 0.01), 2.05, z, Math.min(2.1, d / bays - 1), 0.8, 'x');
            if (upper && z < zFront2 - 1.4) pane(side * (hw - 0.24), F1 + 1.6, z - 0.12, Math.min(2.1, d / bays - 1), 1.0, 'x');
        }
    }
    // portas: enrolar (garagem dos equipamentos) na frente, comum nos fundos sob marquise
    const gx = hw * 0.42;
    parts.push(steel(P.box(2.6, 2.4, 0.06, gx, F0 + 1.2, hd + 0.02, 0x9fb0bd), 0.5));
    for (let k = 0; k < 10; k++) parts.push(steel(P.box(2.58, 0.03, 0.05, gx, F0 + 0.14 + k * 0.23, hd + 0.055, 0x7e909e), 0.5));
    parts.push(P.box(3.0, 0.1, 1.0, gx, F0 + 2.62, hd + 0.5, RED));
    if (culture) parts.push(...culturalEntrance(P, q));
    else {
        pane(-hw * 0.45, 2.0, -hd - 0.01, Math.min(2.1, w * 0.28), 0.7, 'z');
        parts.push(P.box(0.95, 2.1, 0.06, gx, F0 + 1.05, -hd - 0.02, 0x8f2a22), steel(P.sphere(0.035, gx - 0.36, F0 + 1.05, -hd - 0.07, 0xd0d4d8)));
        parts.push(P.box(2.2, 0.1, 1.1, gx, F0 + 2.4, -hd - 0.55, RED));
    }
    // guarda-corpo de tubo vermelho no terraço: a laje inteira no posto térreo, só a parte da
    // frente quando há pavimento superior
    const rail = (x0, z0, x1, z1) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
        for (const h of [0.35, 0.68, 1.02]) {
            parts.push(steel(P.box(alongX ? len : 0.045, 0.045, alongX ? 0.045 : len, (x0 + x1) / 2, F1 + h, (z0 + z1) / 2, RED), 0.45));
        }
        const n = Math.max(1, Math.round(len / 1.6));
        for (let k = 0; k <= n; k++) {
            parts.push(steel(P.box(0.05, 1.04, 0.05, x0 + ((x1 - x0) * k) / n, F1 + 0.52, z0 + ((z1 - z0) * k) / n, RED), 0.45));
        }
    };
    const back = upper ? zFront2 : -hd - 0.25;
    rail(-hw - 0.25, hd + 0.25, hw + 0.25, hd + 0.25);
    rail(-hw - 0.25, back, -hw - 0.25, hd + 0.25);
    rail(hw + 0.25, zFront2 + 3.6, hw + 0.25, hd + 0.25);
    if (!upper) {
        rail(-hw - 0.25, back, hw + 0.25, back);
        rail(hw + 0.25, back, hw + 0.25, zFront2);
    }
    // escada externa em aço no lado leste, do piso ao terraço
    const steps = 13;
    for (let k = 0; k < steps; k++) {
        parts.push(steel(P.box(1.0, 0.045, 0.27, hw + 0.9, F0 + 0.2 + (k * (F1 - F0 - 0.2)) / (steps - 1), zFront2 + 3.9 - k * 0.3, 0x8f979d), 0.55));
    }
    // banzos (as duas vigas inclinadas que seguram os degraus) e o patamar junto ao terraço
    const rise = F1 - F0 - 0.2;
    for (const x of [hw + 0.42, hw + 1.38]) {
        parts.push(steel(P.box(0.05, 0.18, Math.hypot(3.6, rise) + 0.3, x, F0 + 0.12 + rise / 2, zFront2 + 2.1, 0x6d767d, 0, Math.atan2(rise, 3.6)), 0.55));
    }
    // mastro com a bandeira de aviso, antena, pranchão de resgate e holofotes
    const mx = -hw + 0.6;
    const mz = hd - 0.4;
    parts.push(steel(P.cyl(0.035, 0.05, 4.6, mx, F1 + 2.3, mz, 0xdadada, 6)));
    if (upper) parts.push(steel(P.cyl(0.012, 0.012, 2.4, hw * 0.5, F1 + 4.2, z2, DARK, 4)));
    parts.push(...twoSided(cloth(quads([[[[mx, F1 + 4.5, mz], [mx + 1.05, F1 + 4.46, mz - 0.05], [mx + 1.05, F1 + 3.84, mz - 0.05], [mx, F1 + 3.88, mz]], 0xd8281e]]))));
    parts.push(P.sphere(1, -hw - 0.05, 1.45, hd * 0.5, 0xf2c230, 0.07, 1.25, 0.27, 8, 10), P.sphere(1, -hw - 0.05, 1.45, hd * 0.5 - 0.7, 0xd8281e, 0.07, 1.25, 0.27, 8, 10));
    if (upper) for (const x of [-hw * 0.6, hw * 0.6]) parts.push(lit(P.box(0.32, 0.2, 0.14, x, F1 + 2.72, z2 + d2 / 2 + 1.06, 0xfff6e6), 11), P.box(0.36, 0.24, 0.12, x, F1 + 2.72, z2 + d2 / 2 + 0.98, DARK));
    // letreiro iluminado sobre a porta da frente
    parts.push(lit(P.box(2.7, 0.05, 0.5, gx, F0 + 2.55, hd + 0.5, 0xffe9c4), 2.4));
    return parts;
}

/** Halos ao redor de toda luminária acesa da orla (billboard no shader, 1 draw call). */
let haloMat = null;
let haloGeo = null;
export function createHalos(halos) {
    if (!haloMat) {
        haloMat = new THREE.MeshBasicMaterial({
            map: glowTexture(), color: 0xffecd0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
        });
        haloMat.onBeforeCompile = (sh) => {
            sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
                vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
                vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
                vec3 transformed = camRight * position.x + camUp * position.y;
            `);
        };
        haloMat.customProgramCacheKey = () => 'orlaLampHalo';
        haloGeo = new THREE.PlaneGeometry(1, 1);
    }
    const haloMesh = instances(haloGeo, haloMat, halos, { cast: false });
    haloMesh.renderOrder = 10;
    haloMesh.name = 'halos';
    // lote único para a orla inteira, sem seleção por instância e só à noite (ver visibility.js)
    haloMesh.userData.fixed = haloMesh.userData.nightOnly = true;
    return {
        root: haloMesh,
        setNight(k) {
            haloMat.opacity = k * 0.34;
        }
    };
}

const DARK = 0x2a2e33;
const WOOD = 0x8a5a34;
const WHITE = 0xf1eee6;
const GALV = 0x7b838a;
const UMB = [0xc9342f, 0xe3b02c, 0x226fb6, 0x268a5c, 0xdb6b22, 0xb63f7e, 0x1b5494, 0x2aa0a4];
// lona listrada com branco: verde é a cadeira de aluguel mais comum nas fotos
const CHAIR = [0x1d6b45, 0x1d6b45, 0x1d6b45, 0x24589e, 0x24589e, 0xc23a2e];
/** Sorteio fixo por endereço, 0–1. */
const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const WHITE_BOX = 0xeceae2;

/** Peças-modelo do mobiliário: montadas uma vez por lote e reaproveitadas em todo setor. */
function templates(batch) {
    if (batch.kit) return batch.kit;
    const T = batch.kit = {};

    // ---------- iluminação pública (passo e altura vêm de LAMPS, que alimenta o shader) ----------
    // Avenida: mastro de 13 m, asa de gaivota côncava com duas luminárias em cada ponta e dois
    // tirantes do topo até elas; os 2 m de baixo são caiados.
    const MAST = 0xa9aeac;
    T.avenuePole = [
        surf(P.cyl(0.07, 0.15, 10.9, 0, 7.4, 0, MAST, 12), 0.5, 0.2),
        surf(P.cyl(0.152, 0.165, 1.95, 0, 0.98, 0, 0xe9e7df, 12), 0.85),
        surf(P.cyl(0.26, 0.3, 0.2, 0, 0.1, 0, 0x8d8a82, 12), 0.9),
        surf(P.cyl(0.13, 0.13, 0.34, 0, 9.55, 0, MAST, 12), 0.5, 0.2)
    ];
    for (const s of [-1, 1]) {
        T.avenuePole.push(
            surf(P.tube([[0, 9.55, 0], [0, 9.42, s * 0.9], [0, 9.55, s * 2.0], [0, 9.98, s * 3.55]], 0.055, MAST, 7), 0.5, 0.2),
            surf(P.cyl(0.012, 0.012, 4.45, 0, 11.42, s * 1.68, 0x7c8283, 4, s * -0.858), 0.5, 0.3)
        );
        for (const [z, y, rx] of [[2.35, 9.63, 0.24], [3.3, 9.92, 0.3]]) {
            T.avenuePole.push(surf(P.cyl(.091, .15, .105, 0, 0, 0, 0x5b6164, 12).scale(1,1,2.6).rotateX(-s*rx).translate(0,y,s*z), 0.45, 0.2), fragile(lit(P.cyl(.12,.095,.044,0,0,0,0xfff3dc,12).scale(1,1,2.52).rotateX(-s*rx).translate(0,y-.069,s*(z+.02)), 13), 'lamp'));
        }
    }
    // Calçadão: poste preto de 4,5 m com dois refletores em asa, virados para baixo
    T.walkPole = [
        steel(P.cyl(0.05, 0.062, 4.3, 0, 2.35, 0, DARK, 10), 0.55),
        steel(P.cyl(0.075, 0.14, 0.42, 0, 0.21, 0, DARK, 10), 0.55),
        steel(P.sphere(0.06, 0, 4.55, 0, DARK), 0.55)
    ];
    for (const s of [-1, 1]) {
        T.walkPole.push(
            steel(P.tube([[s * 0.04, 4.28, 0], [s * 0.36, 4.24, 0], [s * 0.72, 4.42, 0]], 0.026, DARK, 6), 0.55),
            steel(P.tube([[s * 0.04, 3.96, 0], [s * 0.2, 4.0, 0], [s * 0.38, 4.23, 0]], 0.018, DARK, 5), 0.55),
            steel(P.cyl(.086,.15,.083,0,0,0,DARK,14).scale(2.1,1,1).rotateZ(s*.3).translate(s*.72,4.47,0), 0.5),
            fragile(lit(P.cyl(.131,.114,.036,0,0,0,0xfbf6ea,14).scale(2.1,1,1).rotateZ(s*.3).translate(s*.738,4.417,0), 10, .22), 'lamp')
        );
    }
    // Praia: mastro de concreto de 19 m com oito projetores em duas fileiras
    T.tower = [
        surf(P.cyl(0.13, 0.27, 17, 0, 10.5, 0, 0xa7a79f, 12), 0.88),
        surf(P.cyl(0.275, 0.29, 2, 0, 1, 0, 0xe9e7df, 12), 0.88),
        surf(P.cyl(0.4, 0.44, 0.3, 0, 0.15, 0, 0xbdb9af, 12), 0.9),
        steel(P.box(2.5, 0.09, 0.09, 0, 18.75, 0.05, 0x8d959b), 0.45),
        steel(P.box(2.5, 0.09, 0.09, 0, 18.05, 0.05, 0x8d959b), 0.45),
        steel(P.box(0.06, 1.0, 0.06, -1.0, 18.4, 0.02, 0x8d959b), 0.45), steel(P.box(0.06, 1.0, 0.06, 1.0, 18.4, 0.02, 0x8d959b), 0.45)
    ];
    for (const x of [-1.05, -0.35, 0.35, 1.05]) for (const y of [18.75, 18.05]) {
        T.tower.push(P.box(0.5, 0.42, 0.18, x, y, 0.18, DARK, 0, 0.62), lit(P.box(0.42, 0.34, 0.02, x, y - 0.055, 0.285, 0xf6faff, 0, 0.62), 14));
    }
    T.poolGeo = new THREE.PlaneGeometry(1, 1);
    T.poolGeo.rotateX(-Math.PI / 2);
    T.poolMat = new THREE.MeshBasicMaterial({
        map: glowTexture(), color: 0xffc890, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });

    // totem azul da ciclovia (referência de posição para quem pedala)
    T.totem = [
        P.box(0.22, 1.5, 0.1, 0, 0.75, 0, 0x1d5fa6), P.box(0.24, 0.1, 0.12, 0, 1.52, 0, 0x154a84),
        P.box(0.16, 0.2, 0.012, 0, 1.2, 0.056, 0xf4f6f8), P.box(0.16, 0.2, 0.012, 0, 1.2, -0.056, 0xf4f6f8)
    ];

    // ---------- bancos e lixeiras ----------
    // Banco e lixeira medidos em foto da Prefeitura (troca do mobiliário do jardim, 2020): banco de
    // duas laterais de concreto com um furo redondo e dois rasgos, tampo e encosto de uma prancha só;
    // lixeira quadrada de concreto, borda arredondada e painéis verdes com "lixo" à mão.
    // Medidas estimadas pela proporção com o assento.
    const flank = new THREE.Shape();
    flank.moveTo(-0.34, 0);
    flank.lineTo(-0.36, 0.8);
    flank.quadraticCurveTo(-0.355, 0.82, -0.33, 0.82);
    flank.lineTo(-0.272, 0.82);
    flank.lineTo(-0.16, 0.38);
    flank.lineTo(0.3, 0.38);
    flank.lineTo(0.2, 0.02);
    flank.quadraticCurveTo(0.193, 0, 0.17, 0);
    const slot = (z) => {
        const hole = new THREE.Path();
        hole.moveTo(z - 0.011, 0.1); hole.lineTo(z + 0.011, 0.1); hole.lineTo(z + 0.011, 0.27); hole.lineTo(z - 0.011, 0.27);
        return hole;
    };
    flank.holes.push(new THREE.Path().absarc(-0.05, 0.185, 0.088, 0, Math.PI * 2, true), slot(-0.215), slot(0.105));
    T.bench = [];
    for (const x of [-0.8, 0.8]) {
        const g = new THREE.ExtrudeGeometry(flank, { depth: 0.115, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 1, curveSegments: 9 });
        g.translate(0, 0, -0.0575);
        g.rotateY(-Math.PI / 2);
        g.translate(x, 0, 0);
        T.bench.push(surf(P.geo(g, 0xb3b0a7), 0.88));
    }
    /** Prancha com as quinas de cima arredondadas; perfil em (z, y). */
    const plank = (depth, thick, r) => {
        const p = new THREE.Shape();
        p.moveTo(-depth / 2, 0); p.lineTo(depth / 2, 0); p.lineTo(depth / 2, thick - r);
        p.quadraticCurveTo(depth / 2, thick, depth / 2 - r, thick); p.lineTo(-depth / 2 + r, thick);
        p.quadraticCurveTo(-depth / 2, thick, -depth / 2, thick - r);
        const g = new THREE.ExtrudeGeometry(p, { depth: 1.78, bevelEnabled: false, curveSegments: 3 });
        g.translate(0, 0, -0.89);
        return g.rotateY(-Math.PI / 2);
    };
    const board = 0x6b3a2c;
    T.bench.push(timber(P.geo(plank(0.47, 0.065, 0.022).translate(0, 0.381, 0.075), board)));
    // encosto deitado na face inclinada das laterais: 14,3° e 5 cm de espessura
    T.bench.push(timber(P.geo(plank(0.29, 0.05, 0.016).rotateX(Math.PI / 2 - 0.25).translate(0, 0.665, -0.2335), board)));
    for (const x of [-0.8, 0.8]) for (const [y, z] of [[0.585, -0.162], [0.665, -0.182], [0.745, -0.202]]) T.bench.push(P.cyl(0.011, 0.011, 0.006, x, y, z, 0x2a1712, 7, Math.PI / 2 - 0.25));

    joint('pé-esq', T.bench[0]);
    joint('pé-dir', T.bench[1]);
    joint('encosto', ...T.bench.slice(3));

    const lid = new THREE.Shape(), mouth = new THREE.Path();
    const rounded = (p, a, r) => {
        p.moveTo(-a + r, -a); p.lineTo(a - r, -a); p.quadraticCurveTo(a, -a, a, -a + r); p.lineTo(a, a - r); p.quadraticCurveTo(a, a, a - r, a);
        p.lineTo(-a + r, a); p.quadraticCurveTo(-a, a, -a, a - r); p.lineTo(-a, -a + r); p.quadraticCurveTo(-a, -a, -a + r, -a);
    };
    rounded(lid, 0.262, 0.05);
    rounded(mouth, 0.2, 0.03);
    lid.holes.push(mouth);
    const lip = new THREE.ExtrudeGeometry(lid, { depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, 0.72, 0);
    const CONCRETE = 0xaeaba1;
    T.bin = [
        surf(P.geo(lip, CONCRETE), 0.9),
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => surf(P.box(0.07, 0.72, 0.07, a * 0.248, 0.36, b * 0.248, CONCRETE), 0.9)),
        surf(P.box(0.55, 0.12, 0.55, 0, 0.06, 0, CONCRETE), 0.9),
        surf(P.box(0.44, 0.02, 0.44, 0, 0.59, 0, 0x191b20), 0.95)
    ];
    joint('aro', T.bin[0]);
    // Dentro da abertura de 40 cm. O rótulo, a tampa e o copo caem juntos.
    T.bin.push(
        ...joint('copo', P.cyl(.046, .033, .13, -.09, .672, -.085, 0xe9e6dc, 8, 0, .38),
            P.cyl(.047, .043, .068, -.09, .679, -.085, 0xad4834, 8, 0, .38),
            P.cyl(.051, .051, .013, -.115, .733, -.085, 0xeaecec, 8, 0, .38)),
        ...joint('lata', steel(P.cyl(.032, .032, .12, .075, .649, .09, 0xc69a33, 9, 1.44), .45),
            steel(P.cyl(.03, .033, .014, .075, .657, .15, 0xc9c6bc, 9, 1.44), .38)),
        ...joint('papel', P.sphere(.097, -.086, .646, .085, 0xccbfa6, 1, .62, .74, 5, 3)),
        ...joint('garrafa', surf(P.cyl(.038, .042, .146, .086, .679, -.082, 0x87acb2, 7, .45), .2),
            P.cyl(.039, .041, .065, .086, .663, -.09, 0xe0edef, 7, .45),
            P.cyl(.015, .038, .043, .086, .759, -.043, 0x92afb5, 7, .45),
            P.cyl(.016, .016, .026, .086, .79, -.029, 0x2354b4, 7, .45))
    );
    for (let k = 0; k < 4; k++) {
        const face = batch.sign(256, 320, 0.43, 0.6, (g, w, h) => {
            g.fillStyle = '#2c6b49';
            g.fillRect(0, 0, w, h);
            g.strokeStyle = g.fillStyle = '#f3f5ef';
            g.lineCap = g.lineJoin = 'round';
            g.lineWidth = 9;
            g.beginPath();
            g.moveTo(52, 168); g.bezierCurveTo(92, 146, 104, 92, 84, 92); g.bezierCurveTo(66, 92, 62, 178, 84, 180);
            g.bezierCurveTo(98, 180, 106, 156, 112, 138); g.bezierCurveTo(104, 166, 108, 182, 122, 180); g.bezierCurveTo(134, 178, 140, 160, 146, 142);
            g.moveTo(144, 142); g.bezierCurveTo(162, 136, 158, 184, 178, 178); g.moveTo(182, 140); g.bezierCurveTo(164, 146, 160, 178, 142, 182);
            g.moveTo(206, 142); g.bezierCurveTo(182, 142, 182, 182, 202, 182); g.bezierCurveTo(222, 180, 222, 142, 204, 142); g.quadraticCurveTo(214, 154, 230, 146);
            g.stroke();
            g.beginPath(); g.arc(118, 114, 6, 0, 7); g.fill();
        }, { key: 'lixeira', rough: 0.8 });
        face.translate(0, 0.42, 0.252).rotateY((k * Math.PI) / 2);
        // A chapa fina tem verso visível quando se desprende.
        const back = P.box(.426, .594, .008, 0, .42, .247, 0x204f39).rotateY(k * Math.PI / 2);
        T.bin.push(...joint('painel' + k, face, back));
    }

    // ---------- quiosques ----------
    T.kiosk = kioskParts(P);
    // testeira pendente de um balcão: caixa branca que recebe a cor de cada quiosque
    T.kioskFace = [P.box(4.3, 0.66, 0.1, 0, 2.72, 2.62, 0xffffff), P.box(4.3, 0.1, 0.9, 0, 2.42, 2.22, 0xffffff)];

    // ---------- postos de salvamento (1–7) ----------
    T.posto = POSTOS.map((q) => postoParts(q, WHITE, DARK));
    T.postoSign = POSTOS.map(({ id, w: pw, d: pd }) => {
        const face = batch.sign(256, 96, 2.3, 0.86, (g, w, h) => {
            g.fillStyle = '#b3261d';
            g.fillRect(0, 0, w, h);
            g.strokeStyle = 'rgba(255,255,255,0.85)';
            g.lineWidth = 4;
            g.strokeRect(6, 6, w - 12, h - 12);
            g.fillStyle = '#ffffff';
            g.font = 'bold 46px Arial, sans-serif';
            g.fillText(`POSTO ${id}`, w / 2, 41);
            g.font = '600 15px Arial, sans-serif';
            g.fillText('GUARDA-VIDAS', w / 2, 76);
        }, { glow: 0.9, key: `posto:${id}` });
        // frente (mar), fundos (jardim) e lateral oeste, na altura da platibanda do térreo
        return [
            face.clone().translate(-pw * 0.2, 2.86, pd / 2 + 0.04),
            id === 4 || id === 5
                ? face.clone().scale(.54, .54, 1).rotateY(Math.PI).translate(pw * .15, 5.22, pd / 2 - 2.06)
                : face.clone().rotateY(Math.PI).translate(-pw * 0.2, 2.86, -pd / 2 - 0.08),
            face.rotateY(-Math.PI / 2).translate(-pw / 2 - 0.04, 2.86, -pd * 0.22)
        ];
    });
    // cadeirão de guarda-vidas na areia, com bandeira e boia
    const chairTower = [];
    for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) chairTower.push(P.box(0.08, 2.3, 0.08, x * 1.2, 1.15, z * 1.2, 0xe8e4da, 0, z * -0.09, x * 0.09));
    for (let k = 1; k < 5; k++) chairTower.push(P.box(0.92, 0.06, 0.08, 0, k * 0.44, 0.56, 0xe8e4da));
    chairTower.push(P.box(1.05, 0.08, 1.05, 0, 2.28, 0, 0xc9402f), P.box(0.72, 0.06, 0.5, 0, 2.62, -0.1, 0xf0ede4), P.box(0.72, 0.62, 0.06, 0, 2.95, -0.36, 0xf0ede4),
        steel(P.cyl(0.02, 0.02, 2.1, 0.5, 3.2, -0.46, 0xd6d6d6, 5)), cloth(P.cyl(0.04, 1.0, 0.36, 0, 4.25, -0.1, 0xc9402f, 8)), steel(P.cyl(0.02, 0.02, 2.0, 0, 3.3, -0.4, 0xd6d6d6, 5)));
    T.chairTower = chairTower;

    // ---------- chuveiros nos acessos: conjunto de 4 duchas sobre a mesma base ----------
    T.shower = [surf(P.box(3.4, 0.06, 1.3, 0, 0.03, 0.2, 0x9a9c98), 0.3)];
    for (const x of [-1.2, -0.4, 0.4, 1.2]) {
        T.shower.push(
            steel(P.cyl(0.05, 0.05, 2.4, x, 1.2, 0, 0xc8cdd0, 8), 0.25),
            steel(P.tube([[x, 2.3, 0], [x, 2.5, 0.2], [x, 2.4, 0.45]], 0.03, 0xc8cdd0), 0.25),
            steel(P.cyl(0.09, 0.05, 0.06, x, 2.36, 0.47, 0xc8cdd0, 8), 0.25)
        );
    }

    // lava-pés na ponta do conjunto: mureta baixa com três bicas a 48 cm e piso com ralo.
    // A prefeitura anunciou um por conjunto; o desenho é estimado, sem foto de referência.
    T.shower.push(surf(P.box(1.9, 0.06, 1.3, 2.65, 0.03, 0.2, 0x9a9c98), 0.3), surf(P.box(1.7, 0.62, 0.16, 2.65, 0.31, -0.02, 0xd9d6cc), 0.6), surf(P.box(1.76, 0.05, 0.24, 2.65, 0.64, -0.02, 0xb9b6ac), 0.5),
        P.box(1.5, 0.006, 0.12, 2.65, 0.063, 0.42, 0x4a4d50));
    for (const x of [2.1, 2.65, 3.2]) T.shower.push(steel(P.tube([[x, 0.5, 0.06], [x, 0.51, 0.17], [x, 0.46, 0.21]], 0.014, 0xc8cdd0), 0.25), steel(P.cyl(0.024, 0.024, 0.02, x, 0.56, 0.08, 0xc8cdd0, 10), 0.25));

    // ---------- equipamentos com endereço no mapa ----------
    // Estação do Bike Santos: 8 vagas em linha (bicicleta atravessada, roda dianteira na trava),
    // 6 bicicletas brancas de saia e cesto laranja e o totem do sistema com painel solar.
    const ORANGE = 0xe8581c;
    const bikeAt = (x) => [
        steel(P.cyl(0.33, 0.33, 0.035, x, 0.33, 0.1, 0x1c1d20, 14, 0, Math.PI / 2), 0.6),
        steel(P.cyl(0.33, 0.33, 0.035, x, 0.33, 1.14, 0x1c1d20, 14, 0, Math.PI / 2), 0.6),
        // saia laranja: meia-lua sobre a metade de cima da roda traseira
        P.geo(new THREE.CylinderGeometry(0.36, 0.36, 0.075, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, 0.35, 1.14), ORANGE),
        steel(P.tube([[x, 0.33, 1.14], [x, 0.3, 0.72], [x, 0.44, 0.4], [x, 0.84, 0.16]], 0.03, 0xf0f1f0), 0.35),
        steel(P.tube([[x, 0.3, 0.72], [x, 0.66, 0.82], [x, 0.96, 0.88]], 0.024, 0xf0f1f0), 0.35),
        steel(P.tube([[x, 0.33, 0.1], [x, 0.84, 0.16], [x, 1.04, 0.24]], 0.022, 0xd9dcdc), 0.3),
        P.box(0.5, 0.035, 0.035, x, 1.04, 0.24, 0x1c1d20),
        P.box(0.16, 0.06, 0.26, x, 0.98, 0.9, 0x1c1d20),
        P.box(0.3, 0.2, 0.24, x, 0.92, -0.02, ORANGE)
    ];
    T.bikeStation = [
        surf(P.box(8.8, 0.06, 1.9, 0, 0.03, 0.55, 0x8f8f8b), 0.85),
        P.box(8.4, 0.16, 0.3, 0, 0.14, -0.22, 0x55585c),
        P.box(0.34, 2.2, 0.2, -4.9, 1.1, -0.2, ORANGE),
        lit(P.box(0.26, 0.4, 0.02, -4.9, 1.5, -0.09, 0xf4f6f8), 0.9),
        steel(P.cyl(0.03, 0.03, 0.7, -4.9, 2.55, -0.2, 0x8d9094, 6), 0.4),
        glass(P.box(0.6, 0.03, 0.5, -4.9, 2.9, -0.2, 0x15223a, 0, -0.35))
    ];
    for (let k = 0; k < 8; k++) {
        const x = -3.85 + k * 1.1;
        T.bikeStation.push(P.box(0.14, 0.78, 0.2, x, 0.45, -0.22, 0xdfe2e4), P.box(0.16, 0.1, 0.22, x, 0.86, -0.22, ORANGE));
        if (k !== 2 && k !== 6) T.bikeStation.push(...bikeAt(x));
    }
    // paraciclo: cinco arcos de tubo amarelo, como os do lado do Posto 4
    T.bikeRack = [];
    for (let k = 0; k < 5; k++) {
        const x = -1.8 + k * 0.9;
        T.bikeRack.push(steel(P.tube([[x, 0, -0.32], [x, 0.74, -0.3], [x, 0.86, 0], [x, 0.74, 0.3], [x, 0, 0.32]], 0.028, 0xe2b322), 0.45));
    }
    // sanitário público: bloco de alvenaria de 4,6 × 3,2 m, laje em balanço, duas portas e venezianas altas
    T.toilet = [
        surf(P.box(5.4, 0.08, 4.0, 0, 0.04, 0, 0x9a9c98), 0.85),
        P.box(4.6, 2.6, 3.2, 0, 1.38, 0, WHITE),
        P.box(4.64, 0.42, 3.24, 0, 0.3, 0, 0x2c6aa6),
        P.box(5.3, 0.16, 3.9, 0, 2.76, 0, 0xe6e3da),
        P.box(0.85, 2.0, 0.05, -1.2, 1.1, 1.61, 0x2c6aa6), P.box(0.85, 2.0, 0.05, 1.2, 1.1, 1.61, 0x2c6aa6),
        P.box(0.12, 2.3, 0.9, 0, 1.2, 2.0, WHITE),
        glass(P.box(1.5, 0.34, 0.04, -1.2, 2.35, -1.61, 0x1a2734)), glass(P.box(1.5, 0.34, 0.04, 1.2, 2.35, -1.61, 0x1a2734)),
        lit(P.box(0.5, 0.05, 0.3, 0, 2.66, 1.75, 0xfff1d6), 2.2)
    ];
    T.toiletSign = batch.sign(256, 48, 1.7, 0.32, (g, w, h) => {
        g.fillStyle = '#1f5c96';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f4f6f8';
        g.font = 'bold 26px Arial, sans-serif';
        g.fillText('SANITÁRIOS', w / 2, h / 2 + 1);
    }, { key: 'sanitarios' }).translate(0, 2.5, 1.63);

    // ---------- tendas de clube, carrinhos e mesas de plástico: montados sob demanda ----------
    const kept = new Map();
    const once = (key, make) => kept.get(key) || kept.set(key, batch.pin(make)).get(key);
    T.gazebo = k => once(`gazebo:${k}`, () => familyTent(P, quads, twoSided, k));
    T.tent = (k, len) => once(`tenda:${k}:${len}`, () => clubTent(P, quads, twoSided, k, len));
    T.tentSign = (name, k, len) => once(`faixa:${name}`, () => {
        const face = clubBanner(batch, name, k);
        return [face.clone().translate(0, 1.92, len / 2 + 0.03), face.rotateY(Math.PI).translate(0, 1.92, -len / 2 - 0.03)];
    });
    T.drink = (name, hue) => once(`bebida:${name}:${hue}`, () => drinkCart(P, batch, quads, twoSided, name, HUES[hue]));
    T.food = (kind) => once(`comida:${kind}`, () => foodCart(P, batch, quads, twoSided, kind));
    T.board = (kind) => once(`cardapio:${kind}`, () => menuBoard(P, batch, MENUS[kind].name.toUpperCase(), MENUS[kind].items.map((q) => [q.name, q.price]), kind));
    T.plastic = plasticSet(P);
    // placa vermelha "PERIGO" em haste amarela e bandeira de balneabilidade, na beira da água
    {
        const face = batch.sign(96, 40, 0.84, 0.35, (g, w, h) => {
            g.fillStyle = '#d3261c';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#ffd94a';
            g.font = 'bold 23px Arial, sans-serif';
            g.fillText('PERIGO', w / 2, h / 2 + 1);
        }, { key: 'praia:perigo' });
        T.danger = [
            P.cyl(0.035, 0.045, 3.1, 0, 1.35, 0, 0xe3b52c, 7),
            P.box(0.9, 0.4, 0.03, 0.1, 2.72, 0, 0xd3261c), P.geo(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 3).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2).translate(0.62, 2.72, 0), 0xd3261c),
            face.clone().translate(0.08, 2.72, 0.022), face.rotateY(Math.PI).translate(0.08, 2.72, -0.022)
        ];
    }

    // ---------- bancas de jornal na calçada dos prédios ----------
    {
        const covers = batch.sign(192, 96, 2.5, 1.25, (g, w, h) => {
            g.fillStyle = '#1b2226';
            g.fillRect(0, 0, w, h);
            const c = seeded(91);
            for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) {
                g.fillStyle = `hsl(${c() * 360}, ${45 + c() * 35}%, ${42 + c() * 34}%)`;
                g.fillRect(4 + k * 17, 4 + r * 23, 14, 19);
                g.fillStyle = 'rgba(255,255,255,0.75)';
                g.fillRect(5 + k * 17, 6 + r * 23, 12, 3);
            }
        }, { glow: 1.4, key: 'banca:capas' });
        const head = batch.sign(192, 40, 3.2, 0.42, (g, w, h) => {
            g.fillStyle = '#0f6a4b';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#ffffff';
            g.font = 'bold 21px Arial, sans-serif';
            g.fillText('JORNAIS E REVISTAS', w / 2, h / 2 + 1);
        }, { glow: 1.8, key: 'banca:letreiro' });
        T.stand = [
            surf(P.box(3.4, 2.5, 1.7, 0, 1.25, -0.3, 0xb9c0c2), 0.42, 0.5), P.box(3.7, 0.1, 2.7, 0, 2.62, 0.1, 0x0f6a4b),
            covers.translate(0, 1.42, 0.562), head.translate(0, 2.36, 1.452), P.box(3.4, 0.46, 0.06, 0, 2.36, 1.41, 0x0f6a4b),
            P.box(2.7, 0.5, 0.6, 0, 0.25, 0.8, 0x7e8a8c), P.box(2.6, 0.05, 0.56, 0, 0.53, 0.82, 0xe8d9b0),
            lit(P.box(3.0, 0.04, 0.3, 0, 2.55, 0.9, 0xffffff), 5)
        ];
    }

    // ---------- areia: guarda-sóis, cadeiras, cangas e coolers ----------
    const gores = [];
    const whites = [];
    const rainbow = [];
    const rim = (k, r, y) => [r * Math.sin((k * Math.PI) / 4), y, r * Math.cos((k * Math.PI) / 4)];
    for (let k = 0; k < 8; k++) {
        const list = k % 2 ? whites : gores;
        list.push([[[0, 2.3, 0], rim(k, 0.72, 2.11), rim(k + 1, 0.72, 2.11)], 0xffffff]);
        list.push([[rim(k, 0.72, 2.11), rim(k, 1.3, 1.82), rim(k + 1, 1.3, 1.82), rim(k + 1, 0.72, 2.11)], 0xffffff]);
        // A bainha cede entre as duas varetas. Um vértice a mais por
        // painel basta para quebrar a linha reta da borda.
        const edge = [rim(k, 1.3, 1.82), rim(k, 1.31, 1.71), rim(k + .5, 1.225, 1.625), rim(k + 1, 1.31, 1.71), rim(k + 1, 1.3, 1.82)];
        const hem = (panels, tint) => panels.push([edge.slice(0, 3), tint], [[edge[0], ...edge.slice(2)], tint]);
        hem(list, 0xe6e6e6);
        // o guarda-sol de aluguel das fotos: gomos vermelhos, amarelos e azuis, com faixa clara no meio
        const [a, b] = [[0xd32f26, 0xf0c224], [0xf0c224, 0x1f56a8], [0x1f56a8, 0xf4f1ea], [0xf4f1ea, 0xd32f26]][k % 4];
        rainbow.push([[[0, 2.3, 0], rim(k, 0.72, 2.11), rim(k + 1, 0.72, 2.11)], a]);
        rainbow.push([[rim(k, 0.72, 2.11), rim(k, 0.92, 2.02), rim(k + 1, 0.92, 2.02), rim(k + 1, 0.72, 2.11)], b]);
        rainbow.push([[rim(k, 0.92, 2.02), rim(k, 1.3, 1.82), rim(k + 1, 1.3, 1.82), rim(k + 1, 0.92, 2.02)], a]);
        hem(rainbow, b);
    }
    const goreParts = twoSided(cloth(quads(gores)), 0.66);
    // guarda-sol de uma cor só, o das fileiras dos carrinhos: a lona recebe a cor, a haste não
    const plainParts = twoSided(cloth(quads([...gores, ...whites])), 0.72);
    // Tubos de alumínio ocos. Não há tampas internas nos cruzamentos.
    const tube = (r, h, x, y, z, angle, tint) => steel(P.geo(new THREE.CylinderGeometry(r, r, h, 4, 1, true)
        .rotateX(angle).translate(x, y, z), tint));
    const poleParts = [tube(.02, 2.34, 0, 1.15, 0, 0, 0xe4e6e8), P.cyl(.016, .033, .074, 0, 2.318, 0, WHITE, 4)];
    const rainbowParts = [...twoSided(cloth(quads(rainbow)), 0.66), ...poleParts];
    const whiteParts = [...twoSided(cloth(quads(whites)), 0.66), ...poleParts];
    // cadeira de alumínio com lona listrada
    const chairCloth = [];
    const chairFrame = [];
    for (let k = 0; k < 4; k++) {
        const c = k % 2 ? 0xf2f2ee : 0xffffff;
        // Listras são faixas contínuas de tecido, sem faces internas entre
        // uma e outra. A dobra no meio assenta a lona no quadro de alumínio.
        const l = -.24 + k * .12, r = l + .12;
        const strip = (y, z, y2, z2) => [[[l, y, z], [r, y, z], [r, y2, z2], [l, y2, z2]], c];
        const canvas = quads([strip(.3, .25, .25, .035), strip(.25, .035, .248, -.193),
            strip(.248, -.193, .56, -.359), strip(.56, -.359, .86, -.46)]);
        (k % 2 ? chairFrame : chairCloth).push(...twoSided(cloth(canvas), .74));
    }
    for (const s of [-0.26, 0.26]) {
        const bar = (h, y, z, tilt) => tube(.014, h, s, y, z, tilt, 0xc9ced2);
        chairFrame.push(bar(.62, .27, 0, Math.PI / 2 - .12), bar(.72, .56, -.34, -.42),
            bar(.55, .24, .1, -.42), bar(.5, .2, -.12, .5), P.box(.04, .025, .4, s, .48, -.02, 0xf0eee8));
    }
    const towelGeo = [
        cloth(P.box(0.86, 0.014, 1.62, 0, 0.015, 0, 0xffffff)),
        cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, 0.62, 0xf6f3ec)), cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, 0.38, 0x3a3f46)),
        cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, -0.62, 0xf6f3ec)), cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, -0.38, 0x3a3f46))
    ];
    const cooler = coolerBox(P, quads);
    const bucket = [P.cyl(0.11, 0.08, 0.16, 0, 0.08, 0, 0xffffff, 8), P.box(0.03, 0.015, 0.26, 0.22, 0.02, 0.05, 0xf2c230, 0.5)];

    Object.assign(T, { plainParts, poleParts, goreParts, whiteParts, rainbowParts, chairCloth, chairFrame, towelGeo, cooler, bucket });
    T.group = groupParts();

    // ---------- traves e redes de vôlei/futevôlei (redes numa malha só) ----------
    T.goal = [
        P.cyl(0.05, 0.05, 2.2, -2.5, 1.1, 0, WHITE, 8),
        P.cyl(0.05, 0.05, 2.2, 2.5, 1.1, 0, WHITE, 8),
        P.cyl(0.05, 0.05, 5.1, 0, 2.2, 0, WHITE, 8, 0, Math.PI / 2)
    ];
    const netTex = netTexture();
    netTex.repeat.set(40, 5);
    T.netMat = new THREE.MeshLambertMaterial({ map: netTex, transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide });
    T.court = [
        P.cyl(0.05, 0.05, 2.5, 0, 1.25, -4.5, 0xf2d24a, 8), P.cyl(0.05, 0.05, 2.5, 0, 1.25, 4.5, 0xf2d24a, 8),
        P.box(0.02, 0.07, 9, 0, 2.45, 0, 0xf2d24a),
        ...[[0, -8, 0.05, 9], [0, 8, 0.05, 9]].map(([, x, w, d]) => cloth(P.box(w, 0.012, d, x, 0.012, 0, 0x2a72b5))),
        ...[-4.5, 4.5].map((z) => cloth(P.box(16, 0.012, 0.05, 0, 0.012, z, 0x2a72b5)))
    ];

    // ---------- abrigos de ônibus ----------
    const ad = batch.sign(96, 144, 1.1, 1.66, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#f6b545');
        gr.addColorStop(0.55, '#e8683c');
        gr.addColorStop(1, '#174f74');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffe9b0';
        g.beginPath();
        g.arc(w / 2, 62, 17, 0, 6.3);
        g.fill();
        g.fillStyle = '#0f3e5e';
        g.fillRect(0, 84, w, h);
        g.fillStyle = '#ffffff';
        g.font = 'bold 19px Arial, sans-serif';
        g.fillText('SANTOS', w / 2, 112);
        g.font = '11px Arial, sans-serif';
        g.fillText('orla dos jardins', w / 2, 129);
    }, { glow: 4, rough: 0.15, key: 'abrigo' });
    // cobertura branca fina e curva sobre dois pórticos, banco, vidro no fundo e painel de anúncio
    const roof = [];
    const ROOF = [[-0.86, 2.4], [-0.5, 2.5], [-0.05, 2.56], [0.45, 2.55], [0.92, 2.46]];
    for (let k = 0; k < ROOF.length - 1; k++) {
        const [[z0, y0], [z1, y1]] = [ROOF[k], ROOF[k + 1]];
        roof.push(surf(P.box(4.5, 0.045, Math.hypot(z1 - z0, y1 - y0) + 0.012, 0, (y0 + y1) / 2, (z0 + z1) / 2, 0xf3f3ef, 0, -Math.atan2(y1 - y0, z1 - z0)), 0.4));
    }
    const FRAME = 0x6d7477;
    const shelter = (frame, cover) => {
        const parts = [
            ...cover, surf(P.box(4.5, 0.07, 0.05, 0, 2.455, 0.93, frame), 0.5, 0.2),
            surf(P.box(2.74, 0.05, 0.05, -0.62, 2.33, -0.7, frame), 0.5, 0.2), surf(P.box(2.74, 0.05, 0.05, -0.62, 0.52, -0.7, frame), 0.5, 0.2),
            P.box(1.22, 1.8, 0.12, 1.38, 1.42, -0.68, 0x3a4249), ad.clone().translate(1.38, 1.42, -0.612), ad.clone().rotateY(Math.PI).translate(1.38, 1.42, -0.748),
            lit(P.box(3.6, 0.03, 0.1, 0, 2.44, 0.1, 0xffffff), 5)
        ];
        for (const x of [-2.0, 0.74, 2.0]) parts.push(surf(P.cyl(0.045, 0.045, 2.42, x, 1.21, -0.7, frame, 10), 0.5, 0.2), surf(P.tube([[x, 2.34, -0.7], [x, 2.46, -0.4], [x, 2.5, 0.2], [x, 2.44, 0.9]], 0.032, frame, 6), 0.5, 0.2));
        for (let k = 0; k < 3; k++) parts.push(timber(P.box(2.5, 0.03, 0.1, -0.62, 0.48, -0.48 + k * 0.125, WOOD)));
        parts.push(surf(P.box(0.05, 0.46, 0.3, -1.6, 0.24, -0.36, frame), 0.5, 0.2), surf(P.box(0.05, 0.46, 0.3, 0.36, 0.24, -0.36, frame), 0.5, 0.2));
        // haste do ponto, com a placa azul do ônibus
        parts.push(surf(P.cyl(0.03, 0.03, 2.9, 2.75, 1.45, 0.55, FRAME, 8), 0.5, 0.2), stopSign.clone().rotateY(Math.PI / 2).translate(2.768, 2.6, 0.55), stopSign.clone().rotateY(-Math.PI / 2).translate(2.732, 2.6, 0.55));
        return parts;
    };
    const stopSign = batch.sign(64, 80, 0.44, 0.55, (g, w, h) => {
        g.fillStyle = '#1550a0';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffffff';
        g.fillRect(12, 14, 40, 40);
        g.fillStyle = '#16181a';
        g.fillRect(18, 19, 28, 24);
        g.fillStyle = '#ffffff';
        g.fillRect(21, 24, 22, 9);
        g.fillStyle = '#16181a';
        g.fillRect(20, 43, 6, 6);
        g.fillRect(38, 43, 6, 6);
        g.fillStyle = '#ffffff';
        g.font = 'bold 13px Arial, sans-serif';
        g.fillText('ÔNIBUS', w / 2, 67);
    }, { key: 'ponto' });
    T.stop = shelter(FRAME, roof);
    // em frente à Escolástica Rosa a estrutura é verde
    T.stopGreen = shelter(0x1f6b45, roof.map((g) => g.clone()));
    T.stopPane = new THREE.BoxGeometry(2.64, 1.76, 0.012).translate(-0.62, 1.425, -0.7);
    T.stopGlass = new THREE.MeshStandardMaterial({ color: 0xa9c4c6, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.6, depthWrite: false });

    // ---------- placas das sete praias, encostadas na mureta ----------
    T.beachSign = BEACHES.map(({ name }) => {
        const label = name.toUpperCase();
        const face = batch.sign(256, 72, 2.3, 0.65, (g, w, h) => {
            g.fillStyle = '#0d5f8f';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#f2c43a';
            g.fillRect(0, h - 9, w, 9);
            g.fillStyle = '#ffffff';
            g.font = '600 15px Arial, sans-serif';
            g.fillText('PRAIA', w / 2, 16);
            g.font = `bold ${label.length > 11 ? 26 : 30}px Arial, sans-serif`;
            g.fillText(label, w / 2, 42);
        }, { key: `praia:${name}` });
        return [
            face.clone().translate(0, 2.35, 0.035),
            face.rotateY(Math.PI).translate(0, 2.35, -0.035),
            P.box(2.38, 0.72, 0.05, 0, 2.35, 0, 0xe4e6e6),
            steel(P.cyl(0.04, 0.045, 2.72, -1.0, 1.36, 0, GALV, 8)),
            steel(P.cyl(0.04, 0.045, 2.72, 1.0, 1.36, 0, GALV, 8))
        ];
    });
    return T;
}

/** Pontos da malha global `phase + k·step` dentro do setor: [x, k]. */
function lattice(step, phase = 0, x0 = X_WEST, x1 = X_EAST) {
    const out = [];
    for (let k = Math.ceil((x0 - phase) / step - 1e-9); phase + k * step < x1 - 1e-9; k++) out.push([phase + k * step, k]);
    return out;
}
const mod = (k, n) => ((k % n) + n) % n;

export function createProps(quality, terrain, batch) {
    const root = new THREE.Group();
    root.name = 'props';
    const rnd = seeded(0xb0a7 + SECTOR_SEED * 977);
    const inCanal = (x, m = 2) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + m);
    const onPlatform = (x, m = 3) => PLATFORMS.some((p) => x > p.x0 - m && x < p.x1 + m);
    const openings = terrain?.openings || [];
    const openingsNear = terrain?.openingsNear || openings;
    const nearOpening = (x, m = 3) => openingsNear.some((o) => Math.abs(o - x) < m);
    const low = quality.id === 'low';
    const T = batch.pin(() => templates(batch));
    const kiosks = kioskSpots(0).map((k) => ({ x: k.x, y: LAND_Y, z: k.z, ry: k.ry, names: k.names }));
    const kiosksNear = kioskSpots(30);
    const postos = postoSpots(0).map((p) => ({ ...p, y: LAND_Y }));
    const postosNear = postoSpots(30);
    // praças e marcos do jardim (fonte, concha, bonde): o banco do caminho não entra neles
    const taken = (x, z, m) => kiosksNear.some((k) => Math.hypot(k.x - x, k.z - z) < 7.6 + m)
        || postosNear.some((q) => Math.abs(q.x - x) < q.hx + 1.6 + m && Math.abs(q.z - z) < q.hz + 1.6 + m);

    // ---------- iluminação pública (passo e altura vêm de LAMPS, que alimenta o shader) ----------
    const avenue = [];
    const walk = [];
    const { halos } = batch;
    const pools = [];
    for (const [x] of lattice(LAMPS.avenue.step, LAMPS.avenue.x0)) {
        const z = LAMPS.avenue.z;
        avenue.push({ x, y: LAND_Y, z });
        for (const s of [-1, 1]) halos.push({ x, y: LAND_Y + 9.75, z: z + s * 2.85, s: 2.4 });
    }
    for (const row of [LAMPS.walk, LAMPS.beach]) {
        for (const [x] of lattice(row.step, row.x0)) {
            if (inCanal(x, 1.2) || (row === LAMPS.beach && !beachRowAt(x))) continue;
            walk.push({ x, y: LAND_Y, z: row.z });
            halos.push({ x, y: LAND_Y + row.h, z: row.z, s: 1.5 });
        }
    }
    batch.add(T.avenuePole, avenue, { unique: 0 });
    batch.add(T.walkPole, walk, { unique: 0.006 });

    const towers = [];
    for (const [x] of lattice(LAMPS.flood.step, LAMPS.flood.x0)) {
        if (!floodAt(x)) continue;
        towers.push({ x, y: LAND_Y, z: LAMPS.flood.z });
        halos.push({ x, y: LAND_Y + 18.4, z: LAMPS.flood.z + 0.4, s: 5 });
    }
    batch.add(T.tower, towers);

    // totens azuis da ciclovia a cada 51 m (96 em 4,9 km)
    batch.add(T.totem, lattice(51, 12).filter(([x]) => gardenKind(x) === 0 && !inCanal(x, 4))
        .map(([x]) => ({ x, y: LAND_Y, z: ZONES.bike[1] + 0.22, ry: Math.PI / 2 })), { small: true });

    // ---------- placas das sete praias, encostadas na mureta ----------
    BEACHES.forEach((b, i) => {
        let x = (b.x0 + b.x1) / 2;
        while (inCanal(x, 6) || onPlatform(x, 6)) x += 9;
        if (x >= X_WEST && x < X_EAST) batch.add(T.beachSign[i], [{ x, y: LAND_Y, z: ZONES.promenade[1] - 0.5 }]);
    });

    // ---------- bancos e lixeiras ----------
    const benches = [];
    const bins = [];
    const travessas = crossPathsIn(-1e4, 1e4);
    /** Meia largura do caminho do jardim, e recuo do banco do passeio no canteiro (m). */
    const PATH_HALF = 1.2, NICHE = 0.12;
    /** Longe da travessa do jardim em x: banco nenhum fica no meio do caminho. */
    const clear = (x, half) => !travessas.some((c) => Math.abs(c - x) < 1.3 + half * 0.5 + 0.4);
    // malha de 17 m: soma 658 bancos e 400 lixeiras na orla inteira, a conta da Prefeitura
    for (const [x, k] of lattice(17, 9)) {
        if (inCanal(x, 3)) continue;
        // o calçadão da avenida não tem banco: eles ficam na grama, dos dois lados do caminho
        const far = unwarpZ(x, warpZ(x, gardenPathA(x)) + PATH_HALF + 0.36);
        if (gardenKind(x) === 0 && clear(x, 3) && !taken(x, far, 1) && !reserved(x, far, 1)) benches.push({ x, y: LAND_Y, z: far, ry: Math.PI });
        // passeio da praia: recuado num nicho do canteiro, de frente para o mar
        const px = x + 8.5;
        if (mod(k, 2) === 0 && clear(px, 3) && !nearOpening(px, 3) && gardenKind(px) === 0 && !taken(px, ZONES.promenade[0], 0) && !reserved(px, ZONES.promenade[0] - 0.5, 1)) {
            benches.push({ x: px, y: LAND_Y, z: unwarpZ(px, warpZ(px, ZONES.promenade[0]) - NICHE), ry: 0, niche: true });
        }
        if (mod(k, 3) === 0 && gardenKind(x + 5.5) === 0) {
            const bx = x + 5.5;
            // caminho do jardim: na grama, com a frente do tampo na beira do piso
            const bz = unwarpZ(bx, warpZ(bx, gardenPathA(bx)) - PATH_HALF - 0.36);
            if (clear(bx, 3) && !taken(bx, bz, 1) && !reserved(bx, bz, 1)) benches.push({ x: bx, y: LAND_Y, z: bz, ry: 0 });
        }
        if (mod(k, 2) === 0) {
            if (clear(x + 1.7, 1.8) && !CROSSINGS.some((c) => Math.abs(c - x - 1.7) < 3.4)) bins.push({ x: x + 1.7, y: LAND_Y, z: ZONES.walk[0] + 0.95 });
        } else {
            // ao lado do banco do trecho vizinho, no mesmo nicho
            const bx = x + 8.5 + 1.75 - 17;
            if (gardenKind(bx) !== 2 && clear(bx, 1.8) && !nearOpening(bx, 1.5)) bins.push({ x: bx, y: LAND_Y, z: unwarpZ(bx, warpZ(bx, ZONES.promenade[0]) - NICHE + 0.05) });
        }
    }
    // chão batido de concreto sob o banco do passeio, no nicho do canteiro
    batch.add([surf(P.box(2.3, 0.05, 0.95, 0, -0.018, -0.12, 0xa9a49a), 0.95)], benches.filter((b) => b.niche), { small: true, cast: false });
    batch.add(T.bench, benches, { small: true, removable: true, unique: 0.004 });
    batch.add(T.bin, bins, { small: true, removable: true, unique: 0.012 });

    // ---------- quiosques ----------
    batch.add(T.kiosk, kiosks);
    // cadeiras das mesas, viradas para o centro de cada uma (mesma conta de kioskParts)
    const seats = kiosks.flatMap((k) => KIOSK_TABLES.flatMap(([tx, tz]) => [0, 1, 2, 3].map((c) => {
        const a = (c / 4) * Math.PI * 2 + 0.6;
        const lx = tx + Math.cos(a) * 0.8;
        const lz = tz + Math.sin(a) * 0.8;
        const cs = Math.cos(k.ry);
        const sn = Math.sin(k.ry);
        return { x: k.x + lx * cs + lz * sn, z: k.z - lx * sn + lz * cs, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) + k.ry };
    })));
    kiosks.forEach((k) => {
        k.names.forEach((name, i) => {
            const lx = i ? KIOSK_BAY : -KIOSK_BAY;
            const spot = { x: k.x + lx * Math.cos(k.ry), y: LAND_Y, z: k.z - lx * Math.sin(k.ry), ry: k.ry };
            batch.add(T.kioskFace, [{ ...spot, color: kioskTint(name) }]);
            // nome para o mar e, na testeira dos fundos, para a avenida
            batch.add([kioskSign(batch, name).translate(0, 2.74, 2.68), kioskSign(batch, name).rotateY(Math.PI).translate(0, 2.7, -2.02)], [spot], { cast: false });
        });
        pools.push({ x: k.x, y: LAND_Y + 0.1, z: k.z, s: 15.5 });
    });

    // ---------- postos de salvamento (1–7) ----------
    for (const p of postos) {
        // A pegada já está em metros reais. Deformar peça por peça pelo
        // estreitamento do jardim colocava as portas dentro das paredes.
        const at = { ...p, z: warpZ(p.x, p.z) };
        batch.add(T.posto[p.id - 1], [at], { real: true });
        batch.add(T.postoSign[p.id - 1], [at], { real: true });
        if (p.id === 4 || p.id === 5) batch.add(culturalSign(batch, p), [at], { real: true });
    }
    if (postos.length) {
        const buoys = new THREE.Group();
        // boia na fachada do mar, entre a janela e a garagem (ponto local girado pelo rumo do posto)
        installLifebuoys(buoys, postos.map((p) => {
            const lz = p.d / 2 + 0.07;
            return [p.x + lz * Math.sin(p.ry), LAND_Y + 1.6, warpZ(p.x, p.z) + lz * Math.cos(p.ry)];
        }), low);
        buoys.traverse((o) => { o.userData.keep = true; });
        root.add(buoys);
    }
    batch.add(T.chairTower, postos.filter((p) => hasSand(p.x + 9)).map((p) => {
        const x = p.x + 9;
        const z = onSand(x, Math.min(31, sandWidth(x) * 0.55));
        return { x, y: groundY(x, z), z };
    }), { small: true });

    // ---------- chuveiros com lava-pés: 16 do mapa e os que faltam para os 47 conjuntos ----------
    const showers = SHOWER_SPOTS
        .filter((q) => q.x >= X_WEST && q.x < X_EAST && !inCanal(q.x, 2))
        .map((q) => ({ ...q, y: groundY(q.x, q.z), ry: Math.PI }));
    batch.add(T.shower, showers, { small: true });


    // ---------- equipamentos com endereço no mapa (estações, paraciclos, sanitários) ----------
    // (s, n) do mapa → corte canônico. Só a faixa entre a avenida e a areia; o que está no
    // Emissário ou do lado da cidade fica de fora. Quem cai na pista da ciclovia ou no
    // calçadão vai para a borda do gramado (ou para junto do meio-fio onde não há jardim).
    const mapped = (list, edge) => list.filter((q) => q[1] > -16 && q[1] < 120).map((q) => {
        let x = q[0] - S0;
        const zc = unwarpZ(x, q[1] - N0);
        // o endereço do mapa pode cair na margem de um canal: sai para o lado em que já estava
        const canal = CANALS.find((c) => Math.abs(x - c.x) < c.width / 2 + 9);
        if (canal) x = canal.x + (x < canal.x ? -1 : 1) * (canal.width / 2 + 9);
        const garden = gardenKind(x) === 0;
        const lo = garden ? ZONES.bike[1] + (edge ? 1.5 : 3) : ZONES.walk[0] + 1.3;
        const hi = garden ? ZONES.promenade[0] - 3 : ZONES.walk[1] - 1;
        return { x, y: LAND_Y, z: edge && garden ? lo : Math.min(hi, Math.max(lo, zc)) };
    }).filter((q) => q.x >= X_WEST && q.x < X_EAST && !taken(q.x, q.z, 3));
    batch.add(T.bikeStation, mapped(REAL.infra.bicycle_rental, true));
    batch.add(T.bikeRack, mapped(REAL.infra.bicycle_parking, true).map((q) => ({ ...q, z: q.z + 0.4 })), { small: true });
    const toilets = mapped(REAL.infra.toilets, false).map((q) => ({ ...q, ry: Math.PI }));
    batch.add(T.toilet, toilets);
    batch.add(T.toiletSign, toilets);

    // ---------- areia: tendas de clube, com mesas embaixo ----------
    const beachSets = [];           // mesas de plástico: { x, z, ry }
    const tents = [];
    inRange(TENTS).forEach((t) => {
        if (inCanal(t.x, 6) || onPlatform(t.x, 4)) return;
        const k = mod(Math.round(t.x / 6.6), CANVAS.length);
        const len = Math.round(t.len);
        const at = { x: t.x, y: groundY(t.x, t.z) - 0.03, z: t.z, ry: 0, len, name: t.name };
        tents.push(at);
        // A armação é rígida em metros reais. Guarda a faixa da lona e
        // da faixa publicitária para soltá-las juntas quando um pé ceder.
        const frame = { ...at, z: warpZ(at.x, at.z) };
        batch.add(T.tent(k, len), [frame], { real: true, removable: true });
        at.range = frame.range;
        if (t.name) {
            batch.add(T.tentSign(t.name, k, len), [frame], { real: true, removable: true, cast: false });
            at.banner = frame.range;
        }
        const bs = Math.max(0.15, bandScale(t.x, t.z));
        for (const [dx, dz] of clubTables(len)) beachSets.push({ x: t.x + dx, z: t.z + dz / bs, ry: rnd() * 0.5 - 0.25, club: true, shelter: at });
    });

    // ---------- carrinhos no passeio e na areia ----------
    // Cada um guarda o que vende (`sells`), para quem chega comprar (comercio.js).
    const carts = [];
    const boards = [];
    const cart = (kind, x, z, extra = {}) => {
        const at = { x, y: groundY(x, z), z, ry: (rnd() - 0.5) * 0.24, sells: kind, day: true, ...extra };
        carts.push(at);
        boards.push({ kind: cartMenu(kind, at.name), x: x - 1.35, y: groundY(x - 1.35, z + 0.75), z: z + 0.75, ry: 0.25 });
        return at;
    };
    CART_MENUS.forEach((kind, i) => {
        lattice(248, 40 + i * 62).filter(([x]) => gardenKind(x) === 0 && !inCanal(x, 3) && !nearOpening(x, 3.6) && !taken(x, ZONES.promenade[1] - 1.7, 0))
            .forEach(([x]) => cart(kind, x, ZONES.promenade[1] - 1.7));
    });
    const crew = [];                // carrinhos que põem guarda-sol na areia
    const sandy = (x, z) => hasSand(x) && !inCanal(x, 7) && !onPlatform(x, 6) && z > ZONES.sandTop && toWater(x, z) > 17;
    const roomFor = (x, z, r) => clearOf(x, z, r, r) && carts.every((c) => Math.hypot(c.x - x, warpZ(c.x, c.z) - warpZ(x, z)) > r + 2.5)
        && [...GYM_SPOTS, ...YARD_SPOTS].every((g) => Math.abs(g.x - x) > 11 || Math.abs(warpZ(g.x, g.z) - warpZ(x, z)) > 7.5);
    inRange(STALLS).forEach((t) => {
        if (!hasSand(t.x) || inCanal(t.x, 6) || onPlatform(t.x, 4)) return;
        const c = cart(t.food ? 'pastel' : 'bebida', t.x, t.z, { name: t.name, hue: mod(Math.round(t.x / 23), HUES.length) });
        crew.push(c);
    });
    // Sem nome no mapa: completam a praia no ritmo da foto aérea, em posição estimada.
    const OWNERS = ['DO BAIXINHO', 'TIA NENÊ', 'DOIS IRMÃOS', 'MARÉ MANSA', 'DO CEARÁ', 'SOL E MAR', 'DA LURDES', 'BOA ONDA', 'CANTO DO SIRI', 'DO TIÃO', 'MARESIA', 'DA CIDINHA'];
    for (const [x0] of lattice(46, 21)) {
        // na praia larga o carrinho fica a uns 50 m da água; na estreita, logo depois da mureta
        const x = x0 + (rnd() - 0.5) * 10, w = sandWidth(x);
        const z = onSand(x, w > 95 ? w - 62 + rnd() * 18 : 9.5 + rnd() * 3);
        if (!sandy(x, z) || !roomFor(x, z, 9) || crew.some((c) => Math.abs(c.x - x) < 21)) continue;
        const n = mod(Math.round(x0 / 46), 97);
        crew.push(n % 4 === 2 ? cart('pastel', x, z, { hue: mod(n * 3, HUES.length) }) : cart('bebida', x, z, { name: OWNERS[n % OWNERS.length], hue: mod(n * 3 + 1, HUES.length) }));
    }
    for (const [x0] of lattice(58, 44)) {
        const x = x0 + (rnd() - 0.5) * 18, z = onSand(x, 9 + rnd() * Math.max(0, sandWidth(x) - 34));
        if (sandy(x, z) && roomFor(x, z, 1.6)) cart(CART_MENUS[mod(Math.round(x0 / 58), CART_MENUS.length)], x, z);
    }
    for (const c of carts) batch.add(c.sells === 'bebida' ? T.drink(c.name, c.hue) : T.food(cartMenu(c.sells, c.name)), [c], { small: c.sells !== 'bebida', day: true, removable: true });
    for (const kind of new Set(boards.map((b) => b.kind))) batch.add(T.board(kind), boards.filter((b) => b.kind === kind), { small: true, day: true, cast: false, removable: true });

    // ---------- bancas de jornal na calçada dos prédios ----------
    const stands = lattice(410, 150).filter(([x]) => !inCanal(x, 16)).map(([x]) => ({ x, y: LAND_Y, z: ZONES.cityWalk[0] + 1.75 }));
    batch.add(T.stand, stands);

    // ---------- quadras e traves: reservam a areia antes dos guarda-sóis ----------
    const goals = [];
    const nets = [];
    for (const [x] of lattice(62, 10)) {
        if (inCanal(x, 34) || !hasSand(x) || onPlatform(x, 20)) continue;
        const room = sandWidth(x);
        const z = onSand(x, 28 + rnd() * 8);
        const net = { x: x + 6 + rnd() * 10 };
        net.z = onSand(net.x, 15 + rnd() * 4);
        // onde a faixa de areia é estreita a quadra de 16 × 9 m não cabe
        const clear = (at, dx, dz) => clearOf(at.x, at.z, dx + 0.5, dz + 1) && carts.every((c) => Math.abs(c.x - at.x) > dx + 2 || Math.abs(warpZ(c.x, c.z) - warpZ(at.x, at.z)) > dz + 2);
        const wide = room > 78;
        for (const gx of [x - 16, x + 16]) if (room > 105 && clear({ x: gx, z }, 1.5, 4)) goals.push({ x: gx, y: groundY(gx, z), z, ry: Math.PI / 2 });
        if (wide && clear(net, 9, 5.5)) nets.push(net);
    }
    const gyms = inRange(GYM_SPOTS).map((g) => ({ ...g, y: groundY(g.x, g.z) }));
    if (gyms.length) batch.add(gymParts(batch), gyms);
    const yards = inRange(YARD_SPOTS).map((g) => ({ ...g, y: groundY(g.x, g.z) }));
    if (yards.length) batch.add(T.yard ||= yardParts(), yards);
    /** Areia ocupada por jogo: a quadra com 2 m de escape e a boca das traves. */
    const inPlay = (x, z) => {
        const zr = warpZ(x, z);
        return nets.some((n) => Math.abs(x - n.x) < 10.5 && Math.abs(zr - warpZ(n.x, n.z)) < 7)
            || goals.some((g) => Math.abs(x - g.x) < 3.5 && Math.abs(zr - warpZ(g.x, g.z)) < 4.5)
            || gyms.some((g) => Math.abs(x - g.x) < GYM.w / 2 + 2 && Math.abs(zr - warpZ(g.x, g.z)) < GYM.d / 2 + 2)
            || yards.some((g) => Math.abs(x - g.x) < YARD.w / 2 + 2 && Math.abs(zr - warpZ(g.x, g.z)) < YARD.d / 2 + 2)
            || showers.some((q) => Math.abs(x - q.x) < 5 && Math.abs(zr - warpZ(q.x, q.z)) < 3)
            || tents.some((t) => Math.abs(x - t.x) < 4.2 && Math.abs(zr - warpZ(t.x, t.z)) < t.len / 2 + 1.6);
    };

    // ---------- areia: guarda-sóis, cadeiras, cangas e coolers ----------
    const umbrellas = [];
    const rentals = [];
    const chairs = [];
    const towels = [];
    const coolers = [];
    const buckets = [];
    const beachSpots = [];
    // mesma lotação da faixa de areia por metro de orla, onde há areia seca
    const sets = Math.round((quality.beachSets * (X_EAST - X_WEST)) / 670);
    const room4 = (x, z) => hasSand(x) && x >= X_WEST && x < X_EAST && z > ZONES.sandTop && toWater(x, z) > 9 && !inCanal(x, 4) && !onPlatform(x) && !inPlay(x, z);
    // ---------- fileiras de cada carrinho: guarda-sóis da mesma cor até perto da água ----------
    const solids = [];
    let spare = Math.round(sets * 0.72);
    for (const c of crew) {
        const food = c.sells === 'pastel';
        const hue = HUES[c.hue];
        const bs = Math.max(0.15, bandScale(c.x, c.z));
        const quota = Math.min(food ? 15 : 40, spare, Math.round((food ? 13 : 32) * Math.min(1, sets / 110)));
        const cols = food ? 5 : 8, gapX = food ? 3.3 : 2.9, gapZ = food ? 3.4 : 3.1;
        let put = 0;
        for (let r = 0; r < 9 && put < quota; r++) for (let q = 0; q < cols && put < quota; q++) {
            const x = c.x + (q - (cols - 1) / 2) * gapX + (r % 2 ? 0.7 : -0.7) + (rnd() - 0.5) * 1.5;
            const z = c.z + (4.6 + r * gapZ + (rnd() - 0.5) * 1.5) / bs;
            if (!room4(x, z) || beachSpots.some((b) => Math.hypot(b.x - x, (b.z - z) * bs) < 2.15) || carts.some((o) => Math.hypot(o.x - x, (o.z - z) * bs) < 2.6)) continue;
            const y = groundY(x, z);
            put++;
            spare--;
            beachSpots.push({ x, z });
            solids.push({ x, y, z, ry: rnd() * 6, rz: (rnd() - 0.5) * 0.07, s: food ? 1.02 : 0.92 + rnd() * 0.14, shut: rnd() < 0.05, color: food && c.hue % 2 ? 0x59626b : hue.shade });
            if (food) {
                beachSets.push({ x: x + 0.1, z: z + 0.15 / bs, ry: (rnd() - 0.5) * 0.5 });
                continue;
            }
            const n = 2 + (rnd() < 0.4 ? 1 : 0);
            for (let k = 0; k < n; k++) {
                const off = k - (n - 1) / 2;
                const cx = x + off * 0.8 + (rnd() - 0.5) * 0.16, cz = z + (0.62 - Math.abs(off) * 0.2 + (rnd() - 0.3) * 0.4) / bs;
                chairs.push({ x: cx, y: groundY(cx, cz), z: cz, ry: -off * 0.3 + (rnd() - 0.5) * 0.7, color: hue.chair, lead: k === 0 });
            }
            if (rnd() < 0.35) coolers.push({ x: x - 0.55, y: groundY(x - 0.55, z), z, ry: rnd() * 6, color: WHITE_BOX });
        }
    }
    let guard = 0;
    while (umbrellas.length + rentals.length < sets - solids.length && guard++ < sets * 8) {
        // o resto da praia: cada um com o seu guarda-sol, espalhado
        const host = rnd() < 0.3;
        const x = X_WEST + rnd() * (X_EAST - X_WEST);
        const z = onSand(x, 7 + Math.pow(rnd(), 0.7) * Math.max(0, sandWidth(x) - 18));
        if (x < X_WEST || x >= X_EAST) continue;
        if (!hasSand(x) || toWater(x, z) < 9 || inCanal(x, 5) || onPlatform(x)) continue;
        // onde a areia real é uma nesga cabe menos gente (e a cadeira do corte canônico não sai)
        const room = bandScale(x, z);
        if (rnd() > room * 1.2 + 0.35) continue;
        // a distância mínima é em metros reais: onde a areia é estreita o corte canônico encolhe
        const k = room;
        if (beachSpots.some((b) => Math.hypot(b.x - x, (b.z - z) * k) < 4.3)) continue;
        if (inPlay(x, z) || carts.some((c) => Math.hypot(c.x - x, (c.z - z) * k) < 3.2)) continue;
        const y = groundY(x, z);
        const color = rnd.pick(UMB);
        beachSpots.push({ x, z });
        const shade = { x, y, z, ry: rnd() * 6, rz: (rnd() - 0.5) * 0.18, s: 0.95 + rnd() * 0.2 };
        if (host) rentals.push(shade);
        else umbrellas.push({ ...shade, color });
        const n = 1 + Math.floor(rnd() * 3);
        for (let c = 0; c < n; c++) {
            const offset = c - (n - 1) / 2;
            const cx = x + offset * 0.95 + (rnd() - 0.5) * 0.2;
            const cz = z + (0.86 - Math.abs(offset) * 0.3 + rnd() * 0.22) / k;
            chairs.push({ x: cx, y: groundY(cx, cz), z: cz, ry: -offset * 0.46 + (rnd() - 0.5) * 0.6, color: rnd.pick(CHAIR), lead: c === 0 });
        }
        if (rnd() < 0.58) {
            const tx = x + (rnd() < 0.5 ? -1.45 : 1.45);
            const tz = z + (0.5 + rnd() * 0.8) / k;
            if (toWater(tx, tz) > 8) {
                towels.push({ x: tx, y: groundY(tx, tz), z: tz, ry: (rnd() - 0.5) * 0.5, rx: 0.028, color: rnd.pick(UMB) });
            }
        }
        const near = (dx, dz) => ({ x: x + dx, y: groundY(x + dx, z + dz / k), z: z + dz / k, ry: rnd() * 6 });
        if (rnd() < 0.55) coolers.push({ ...near(-0.5 + rnd() * 0.3, 0.12), color: rnd.pick([0x2a72b5, 0xc9402f, 0xe9e6de, 0x2d8a57]) });
        if (rnd() < 0.24) buckets.push({ ...near(0.55 + rnd() * 0.3, 0.5 + rnd() * 0.3), color: rnd.pick(UMB) });
    }
    // ---------- quem leva a própria canga, com ou sem guarda-sol (turma.js) ----------
    const groups = [];
    const cangas = T.group.canga.map(() => []);
    const things = { bolsa: [], chinelo: [], som: [], bola: [], balde: [], pazinha: [] };
    const wanted = Math.round(sets * 0.62);
    for (let tries = 0; groups.length < wanted && tries < wanted * 7; tries++) {
        const x = X_WEST + rnd() * (X_EAST - X_WEST);
        const g = makeGroup(rnd);
        // turma e família preferem perto da água; quem quer sossego fica no alto
        const z = onSand(x, 6 + Math.pow(rnd(), g.seats.length > 2 ? 0.55 : 0.85) * Math.max(0, sandWidth(x) - 15));
        const bs = bandScale(x, z);
        if (bs < 0.2 || !room4(x, z) || toWater(x, z) < 7 + g.radius) continue;
        if (beachSpots.some((b) => Math.hypot(b.x - x, (b.z - z) * bs) < g.radius + 1.3 + (b.r || 0)) || carts.some((c) => Math.hypot(c.x - x, (c.z - z) * bs) < g.radius + 2.4)) continue;
        beachSpots.push({ x, z, r: g.radius });
        const put = (dx, dz, it) => { const px = x + dx, pz = z + dz / bs; return { x: px, y: groundY(px, pz), z: pz, ...it }; };
        for (const t of g.towels) cangas[t.style].push(put(t.dx, t.dz, { ry: t.ry, rx: 0.02, color: CANGA_HUES[Math.floor(t.hue * CANGA_HUES.length)] }));
        for (const [name, dx, dz] of g.stuff) {
            if (name === 'caixa') coolers.push(put(dx, dz, { ry: rnd() * 6, color: rnd.pick([0x2a72b5, 0xc9402f, 0xe9e6de, 0x2d8a57]) }));
            else things[name].push(put(dx, dz, { ry: rnd() * 6, color: name === 'bolsa' ? rnd.pick([0xffffff, 0xd9e4ea, 0xf0c9b0]) : name === 'bola' ? 0xffffff : rnd.pick(CANGA_HUES) }));
        }
        if (g.shade) umbrellas.push(put(rnd() < 0.5 ? -0.95 : 0.95, -0.75, { ry: rnd() * 6, rz: (rnd() - 0.5) * 0.2, s: 0.95 + rnd() * 0.2, color: rnd.pick(UMB) }));
        groups.push({ x, z, zr: warpZ(x, z), seats: g.seats });
    }
    // As vagas temporárias usam as mesmas peças removíveis dos conjuntos
    // originais, com as mesmas colisões e sem criar um lote por grupo.
    const gazebos = [];
    for (const camp of summerCamps(X_WEST, X_EAST, room4, beachSpots, carts, quality.id)) {
        const { x, y, z, ry, radius, tent, hue, style } = camp;
        const k = Math.floor(hue * HUES.length);
        beachSpots.push({ x, z, r: radius });
        if (tent) {
            const gazebo = { x, y, z, ry, day: true, hue: k };
            gazebos.push(gazebo);
            const frame = { ...gazebo, z: warpZ(x, z) };
            batch.add(T.gazebo(k), [frame], { day: true, real: true, removable: true });
            gazebo.range = frame.range;
        } else {
            const color = UMB[Math.floor(hue * UMB.length)];
            const shade = { x, y, z, ry: ry + style * 2, s: .9 + .15 * hue };
            if (style < .25) rentals.push(shade);
            else if (style < .52) solids.push({ ...shade, color });
            else umbrellas.push({ ...shade, color });
        }
        for (const c of camp.chairs) {
            c.color = HUES[k].chair;
            c.summer = true;
            if (tent) c.shelter = gazebos.at(-1);
            c.host = hash(x, z);
            chairs.push(c);
        }
        if (camp.box) coolers.push({ ...camp.box, color: style < .4 ? WHITE_BOX : 0x356eac });
    }
    const plain = (list) => list.map(({ color, ...it }) => it);
    // cada peça e a cópia sem cor dela quebram juntas (quebra.js)
    const twin = (list) => {
        const copy = plain(list);
        list.forEach((it, i) => { it.extra = [copy[i]]; });
        return copy;
    };
    // nenhum exemplar sai igual ao outro: forma, inclinação e desbotado de cada um (batch.js, `unique`)
    for (const list of [umbrellas, rentals, solids]) for (const it of list) {
        const h = (k) => hash(it.x * 3.1 + k, it.z * 1.7);
        it.sy = it.s * (0.93 + 0.13 * h(1));
        it.y -= 0.16 * h(2);                    // haste mais ou menos enterrada
        it.rx = (h(3) - 0.5) * 0.2;
        it.rz = (h(4) - 0.5) * 0.24;
        it.fade = 0.34 * h(5) ** 1.6;
    }
    for (const it of chairs) {
        const h = (k) => hash(it.x * 2.3 + k, it.z * 1.9);
        it.lean = (h(1) - 0.4) * 0.22;
        it.rz = (h(2) - 0.5) * 0.07;            // pés afundados na areia por igual, nunca
        it.rx = (h(3) - 0.5) * 0.06;
        it.y -= 0.025 * h(4);
        it.fade = 0.3 * h(5) ** 2;
    }
    const small = { small: true, day: true, unique: 0.012 };
    const loose = { small: true, day: true, removable: true, unique: 0.012 };
    const shade = { day: true, removable: true, unique: 0.05 };
    batch.add(T.goreParts, umbrellas, shade);
    batch.add(T.whiteParts, twin(umbrellas), shade);
    batch.add(T.rainbowParts, rentals, shade);
    batch.add(T.plainParts, solids, shade);
    batch.add(T.poleParts, twin(solids), shade);
    // mesas e cadeiras de plástico: as da tenda ficam, as do carrinho se recolhem à noite
    const plasticSeats = [];
    const tables = [];
    for (const m of beachSets) {
        // No lado do balcão o primeiro conjunto fecharia a passagem do freguês.
        // Reserva o vão sem mudar a sequência de sorteios dos carrinhos do setor.
        if (m.shelter && m.x < m.shelter.x && warpZ(m.x, m.z) - warpZ(m.shelter.x, m.shelter.z) + m.shelter.len / 2 < 3.9) continue;
        const y = groundY(m.x, m.z);
        const bs = Math.max(0.15, bandScale(m.x, m.z));
        tables.push({ x: m.x, y, z: m.z, ry: m.ry });
        for (let k = 0; k < 4; k++) {
            if (hash(m.x * 7 + k, m.z) < 0.14) continue;
            const a = m.ry + (k * Math.PI) / 2 + (hash(m.x + k, m.z * 3) - 0.5) * 0.3;
            const d = 0.6 + 0.26 * hash(m.x * 5 + k, m.z * 2);
            const cx = m.x + Math.sin(a) * d, cz = m.z + (Math.cos(a) * d) / bs;
            plasticSeats.push({ rz: (hash(cx, 3) - 0.5) * 0.05, x: cx, y: groundY(cx, cz), z: cz, ry: a + Math.PI + (hash(m.x + k * 3, m.z * 7) - 0.5) * 0.5, lead: k === 0, club: m.club, shelter: m.shelter });
        }
    }
    batch.add(T.plastic.table, tables, loose);
    batch.add(T.plastic.chair, plasticSeats, loose);
    batch.add(T.danger, lattice(230, 95).filter(([x]) => hasSand(x) && !inCanal(x, 8) && !onPlatform(x, 8))
        .map(([x]) => ({ x, y: groundY(x, shoreline(x) + 3), z: shoreline(x) + 3, ry: Math.PI })), { small: true });
    batch.add(T.chairCloth, chairs, loose);
    batch.add(T.chairFrame, twin(chairs), loose);
    batch.add(T.towelGeo, towels, small);
    cangas.forEach((list, i) => {
        batch.add(T.group.base, list, small);
        batch.add(T.group.canga[i], plain(list), { ...small, cast: false });
    });
    for (const [name, list] of Object.entries(things)) batch.add(T.group[name], list, small);
    batch.add(T.cooler.body, coolers, loose);
    batch.add(T.cooler.lid, twin(coolers), loose);
    batch.add(T.bucket, buckets, small);

    // ---------- traves e redes de vôlei/futevôlei (redes numa malha só) ----------
    batch.add(T.goal, goals);
    if (nets.length) {
        const netPlanes = nets.map((n) => new THREE.PlaneGeometry(9, 1).rotateY(Math.PI / 2).translate(n.x, groundY(n.x, n.z) + 1.95, warpZ(n.x, n.z)));
        const net = new THREE.Mesh(mergeGeometries(netPlanes), T.netMat);
        // a 240 m a rede (9 × 1 m) já é menor que um pixel: o setor a esconde (sectors.tick)
        net.userData.reach = 240;
        root.add(net);
        netPlanes.forEach((g) => g.dispose());
    }
    batch.add(T.court, nets.map((n) => ({ x: n.x, y: groundY(n.x, n.z), z: n.z, rx: 0.0285 })));

    // ---------- abrigos de ônibus: os pontos do mapa na avenida ----------
    const stops = inRange(BUS_STOPS).filter((b) => !inCanal(b.x, 14)).map((b) => (b.side < 0
        ? { x: b.x, y: LAND_Y, z: ZONES.cityWalk[1] - 0.9, ry: 0 }
        : { x: b.x, y: LAND_Y, z: ZONES.walk[0] + 0.82, ry: Math.PI }));
    const green = (b) => Math.abs(b.x + S0 - 5046) < 30;
    batch.add(T.stop, stops.filter((b) => !green(b)));
    batch.add(T.stopGreen, stops.filter(green));
    if (stops.length) {
        const panes = instances(T.stopPane, T.stopGlass, stops, { cast: false });
        panes.name = 'abrigoVidro';
        root.add(panes);
    }

    // Luz quente dos quiosques no piso (as demais lâmpadas iluminam pelo shader, ver lights.js)
    if (pools.length) {
        const poolFinal = instances(T.poolGeo, T.poolMat, pools, { cast: false });
        poolFinal.renderOrder = 3;
        poolFinal.name = 'kioskLight';
        poolFinal.userData.fixed = poolFinal.userData.nightOnly = true;
        root.add(poolFinal);
    }

    return {
        root,
        benches,
        signs: [],
        chairs,
        seats,
        towels,
        groups,
        kiosks,
        postos,
        beachSpots,
        shades: [...umbrellas, ...rentals, ...solids],
        plasticSeats,
        tables,
        yards,
        showers,
        coolers,
        bins,
        tents, gazebos,
        courts: nets,
        gyms,
        carts, boards,
        counters: stands.map(s => ({
            name: 'Banca de jornal', menu: 'postal', ry: 0, x: s.x + 1.05, z: warpZ(s.x, s.z) + 1.55
        })),
        stops,
        daySolids: [],
        poles: [...walk, ...avenue, ...towers],
        solids: [

            ...stands.map((s) => ({ x0: s.x - 1.75, x1: s.x + 1.75, z0: s.z - 1.2, z1: s.z + 1.2, h: 2.6 })),
            // A parede de vidro fica no fundo. No lado do mar o abrigo está
            // girado e o retângulo de colisão também precisa acompanhar a rotação.
            ...stops.map((s) => ({ x0: s.x - 2.1, x1: s.x + 2.1, z0: s.z + (s.ry ? -0.2 : -0.85), z1: s.z + (s.ry ? 0.85 : 0.2), h: 2.5 })),
            ...toilets.map((s) => ({ x0: s.x - 2.4, x1: s.x + 2.4, z0: s.z - 1.7, z1: s.z + 1.7, h: 2.8 }))
        ],
        update() {},
        setNight(k) {
            T.poolMat.opacity = k * 0.2;
        }
    };
}
