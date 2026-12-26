/**
 * Mobiliário urbano e de praia da orla de Santos:
 *   - Postes da avenida, globos do calçadão/passeio e torres de refletor da areia;
 *   - Bancos de madeira e ferro, lixeiras, relógios/termômetros digitais da orla (27°C);
 *   - Quiosques com balcão, geladeiras, cardápio, mesas e ombrelones;
 *   - Os 7 postos de salvamento numerados, com torre de observação, escada e mastro;
 *   - Barracas de lona na areia, cadeirões de guarda-vidas, carrinhos e bancas de jornal;
 *   - Guarda-sóis de gomos, cadeiras de alumínio, cangas, coolers, bolas e baldinhos;
 *   - Traves de futebol, redes de vôlei/futevôlei, chuveiros e abrigos de ônibus.
 *
 * Tudo que é opaco entra no `StaticBatch` (1 material, fatias de 88 m). Fora dele ficam só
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
 */
import * as THREE from 'three';
import { installLifebuoys } from '../../shared/gfx/lifebuoy.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, seeded } from '../../shared/gfx/core.js';
import { surf, steel, glass, lit, cloth } from './batch.js';
import { LAMPS, beachRowAt, floodAt } from './lights.js';
import {
    ZONES, CANALS, BEACHES, LAND_Y, GARDEN_KEEPOUT, PLATFORMS, groundY, shoreline, X_WEST, X_EAST, SECTOR_SEED, S0, N0,
    warpZ, unwarpZ, bandScale, gardenKind, hasSand
} from './config.js';
import { REAL } from './orla-real.js';
import { gardenPathA, openingsIn, CROSSINGS } from './terrain.js';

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
        if (!real && bandScale(it.x, it.z) < 0.3) return;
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
 * Os 7 postos de salvamento, onde o mapa os mostra. 3, 5 (Gibiteca), 6 e 7 são construções
 * com nome; 1, 2 e 4 vêm da construção sem nome mais próxima do ponto marcado no mapa.
 */
const POSTOS = [[521, 55], [1465, 64], [2240, 35], [2738, 39], [3458, 43], [4662, 51], [5403, 35]]
    .map(([s, n], i) => ({ ...fromMap(s, n), id: i + 1 }));
export function postoSpots(margin = 30) {
    return inRange(POSTOS, margin);
}

/**
 * Quiosques: as construções sem nome de 6,5 a 14 m de lado que o mapa mostra no jardim, a
 * menos de 120 m de um canal. São 23 módulos nos canais 1 a 6 (a Prefeitura conta 30 módulos
 * duplos, 60 quiosques); as menores no mesmo grupo são sanitários e depósitos.
 */
export const KIOSK_Z = 33.4;
const SEASIDE = REAL.seaside.filter((r) => r[8] === 'sea' && !r[7] && !r[6] && r[0] > 540 && r[0] < 5800);
const nearCanal = (x, d) => CANALS.some((c) => Math.abs(x - c.x) < d);
const KIOSKS = SEASIDE.filter((r) => !r[10] && Math.min(r[2], r[3]) >= 6.5 && Math.max(r[2], r[3]) <= 14 && nearCanal(r[0] - S0, 120))
    .map((r) => ({ ...fromMap(r[0], r[1]), ry: -r[4] }))
    .filter((k) => k.z > ZONES.garden[0] + 2 && k.z < ZONES.wall - 2 && !POSTOS.some((q) => Math.hypot(q.x - k.x, q.z - k.z) < 14));
export function kioskSpots(margin = 30) {
    return inRange(KIOSKS, margin);
}
/** Barracas fixas na areia (associações, aluguel de cadeiras): construções do mapa sobre a faixa de areia. */
const TENTS = SEASIDE.filter((r) => r[10] && Math.min(r[2], r[3]) >= 4.5 && Math.max(r[2], r[3]) <= 16)
    .map((r) => ({ ...fromMap(r[0], r[1]), ry: -r[4] })).filter((t) => t.z > ZONES.sandTop + 2 && t.z < ZONES.waterline - 20);
/** Pontos de ônibus da avenida: [x, lado] com lado −1 = calçada dos prédios, +1 = calçadão. */
const BUS_STOPS = REAL.infra.bus_stop.filter((b) => Math.abs(b[1]) < 30).map((b) => ({ x: b[0] - S0, side: b[1] < 0 ? -1 : 1 }));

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
 * Posto de salvamento: térreo com garagem de equipamentos, terraço com guarda-corpo e torre
 * de observação envidraçada nos quatro lados. Frente = +Z (areia), fundos = −Z (jardim).
 */
function postoParts(WHITE, DARK) {
    const BLUE = 0x1c5fa8;
    const NAVY = 0x164f8b;
    const PANE = 0x1b2c38;
    const parts = [
        P.box(7.9, 0.14, 5.2, 0, 0.07, 0, 0xc9c5ba),
        P.box(7.5, 2.9, 4.6, 0, 1.45, 0, WHITE),
        P.box(7.54, 0.42, 4.64, 0, 0.26, 0, NAVY),
        P.box(7.54, 0.09, 4.64, 0, 0.56, 0, 0x2f9ab8),
        P.box(8.1, 0.24, 5.2, 0, 3.0, 0, 0xe9e6dd),
        P.box(8.14, 0.1, 5.24, 0, 3.06, 0, BLUE),
        // torre
        P.box(3.3, 1.05, 3.1, -1.5, 3.62, 0, WHITE),
        P.box(3.3, 0.38, 3.1, -1.5, 5.5, 0, WHITE),
        P.box(3.94, 0.18, 3.74, -1.5, 5.78, 0, BLUE),
        P.box(3.7, 0.06, 3.5, -1.5, 5.9, 0, 0xdedbd2),
        glass(P.box(3.18, 1.2, 2.98, -1.5, 4.73, 0, PANE)),
        // painel solar e caixa d'água na cobertura
        glass(P.box(1.7, 0.05, 1.05, -1.9, 6.14, -0.5, 0x15223a, 0, -0.32)),
        P.cyl(0.42, 0.46, 0.62, -0.5, 6.22, 0.8, 0x3f79b4, 12)
    ];
    // montantes da torre
    for (const x of [-3.1, -2.03, -0.97, 0.1]) for (const z of [-1.5, 1.5]) parts.push(P.box(0.1, 1.24, 0.1, x, 4.73, z, WHITE));
    for (const x of [-3.1, 0.1]) for (const z of [-0.5, 0.5]) parts.push(P.box(0.1, 1.24, 0.08, x, 4.73, z, WHITE));
    // aberturas: [x, y, z, largura, altura, face]
    const pane = (x, y, z, w, h, side) => {
        const across = side === 'x';
        const d = 0.05;
        parts.push(P.box(across ? d : w + 0.16, h + 0.16, across ? w + 0.16 : d, x, y, z, 0xd4d1c8));
        const out = Math.sign(across ? x : z) * 0.02;
        parts.push(glass(P.box(across ? d : w, h, across ? w : d, x + (across ? out : 0), y, z + (across ? 0 : out), PANE)));
        for (let k = 1; k < Math.round(w / 0.7); k++) {
            const o = -w / 2 + (k * w) / Math.round(w / 0.7);
            parts.push(P.box(across ? 0.06 : 0.045, h, across ? 0.045 : 0.06, x + (across ? out : o), y, z + (across ? o : out), 0xd4d1c8));
        }
        parts.push(P.box(across ? 0.2 : w + 0.3, 0.06, across ? w + 0.3 : 0.2, x + out * 3, y - h / 2 - 0.09, z + (across ? 0 : out * 3), 0xb8b5ac));
    };
    pane(-1.75, 1.75, 2.3, 2.1, 0.95, 'z');
    pane(-2.2, 1.95, -2.3, 2.1, 0.7, 'z');
    pane(1.0, 1.95, -2.3, 2.1, 0.7, 'z');
    pane(3.75, 1.85, 0.2, 2.1, 0.8, 'x');
    pane(-3.75, 1.85, 0, 2.6, 0.8, 'x');
    // portas: enrolar (garagem) na frente, comum nos fundos
    parts.push(steel(P.box(1.9, 2.2, 0.06, 2.35, 1.12, 2.31, 0x9fb0bd), 0.5));
    for (let k = 0; k < 9; k++) parts.push(steel(P.box(1.88, 0.03, 0.05, 2.35, 0.24 + k * 0.23, 2.345, 0x7e909e), 0.5));
    parts.push(P.box(0.95, 2.1, 0.06, 2.95, 1.12, -2.31, 0x2a5f92), steel(P.sphere(0.035, 2.6, 1.1, -2.37, 0xd0d4d8)));
    // marquise da entrada
    parts.push(P.box(2.4, 0.1, 0.9, 2.35, 2.5, 2.7, BLUE));
    // guarda-corpo do terraço
    const rail = (x0, z0, x1, z1) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
        for (const h of [0.35, 0.68, 1.02]) {
            parts.push(steel(P.box(alongX ? len : 0.035, 0.035, alongX ? 0.035 : len, (x0 + x1) / 2, 3.12 + h, (z0 + z1) / 2, 0xd3d8dc)));
        }
        const n = Math.max(1, Math.round(len / 1.3));
        for (let k = 0; k <= n; k++) {
            parts.push(steel(P.box(0.045, 1.04, 0.045, x0 + ((x1 - x0) * k) / n, 3.64, z0 + ((z1 - z0) * k) / n, 0xc9cfd4)));
        }
    };
    rail(-3.95, 2.5, 3.95, 2.5);
    rail(-3.95, -2.5, 2.6, -2.5);
    rail(-3.95, -2.5, -3.95, 2.5);
    rail(3.95, -1.2, 3.95, 2.5);
    // escada externa em aço no lado leste
    for (let k = 0; k < 11; k++) parts.push(steel(P.box(0.9, 0.045, 0.27, 4.42, 0.28 + k * 0.265, 1.9 - k * 0.31, 0x8f979d), 0.55));
    for (const x of [3.98, 4.86]) parts.push(steel(P.box(0.05, 0.16, 4.35, x, 1.52, 0.42, 0x6d767d, 0, 0.707), 0.55));
    // mastro com bandeira de aviso, birutas e antena
    parts.push(steel(P.cyl(0.035, 0.05, 4.4, 3.4, 5.2, 1.9, 0xdadada, 6)), steel(P.cyl(0.012, 0.012, 2.2, -2.9, 7.0, 1.2, DARK, 4)));
    parts.push(...twoSided(cloth(quads([[[[3.44, 7.3, 1.9], [4.05, 7.24, 2.02], [4.5, 7.27, 1.86], [4.5, 6.65, 1.86]], 0xd8281e], [[[3.44, 7.3, 1.9], [4.5, 6.65, 1.86], [4.05, 6.6, 2.02], [3.44, 6.68, 1.9]], 0xd8281e]])), 0.8));
    // pranchão, rack e holofotes
    parts.push(P.sphere(1, -3.98, 1.35, 1.3, 0xf2c230, 0.07, 1.25, 0.27, 8, 10), P.sphere(1, -3.98, 1.35, 0.6, 0xd8281e, 0.07, 1.25, 0.27, 8, 10));
    for (const x of [-3.3, 0.3]) parts.push(lit(P.box(0.32, 0.2, 0.14, x, 5.62, 1.98, 0xfff6e6), 11), P.box(0.36, 0.24, 0.12, x, 5.62, 1.9, DARK));
    parts.push(lit(P.box(2.9, 0.06, 2.7, -1.5, 5.28, 0, 0xffedd2), 3.2));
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
const TENT = [0x1f62ab, 0x2d8a57, 0xd9a92c, 0xc93a31];
const KIOSK_NAMES = ['ÁGUA DE COCO', 'PASTEL · CALDO DE CANA', 'PORÇÕES · CHOPP', 'AÇAÍ · SUCOS'];

/** Peças-modelo do mobiliário: montadas uma vez por lote e reaproveitadas em todo setor. */
function templates(batch) {
    if (batch.kit) return batch.kit;
    const T = batch.kit = {};

    // ---------- iluminação pública (passo e altura vêm de LAMPS, que alimenta o shader) ----------
    T.avenuePole = [
        steel(P.cyl(0.085, 0.15, 9.2, 0, 4.6, 0, GALV, 8), 0.5),
        P.cyl(0.24, 0.28, 0.3, 0, 0.15, 0, 0x8d8a82, 8),
        steel(P.tube([[0, 8.6, 0], [0, 9.32, 0.6], [0, 9.5, 1.8], [0, 9.46, 3.0]], 0.05, GALV), 0.5),
        steel(P.tube([[0, 8.6, 0], [0, 9.32, -0.6], [0, 9.5, -1.8], [0, 9.46, -3.0]], 0.05, GALV), 0.5)
    ];
    for (const s of [-1, 1]) {
        T.avenuePole.push(steel(P.box(0.32, 0.09, 0.92, 0, 9.44, s * 3.3, 0x4a5157), 0.5), lit(P.box(0.24, 0.03, 0.66, 0, 9.385, s * 3.35, 0xfff3dc), 13));
    }
    T.walkPole = [
        steel(P.cyl(0.05, 0.075, 3.7, 0, 2.2, 0, DARK, 8), 0.5),
        steel(P.cyl(0.085, 0.16, 0.62, 0, 0.31, 0, DARK, 10), 0.5),
        steel(P.cyl(0.075, 0.075, 0.06, 0, 0.66, 0, DARK, 10), 0.5),
        steel(P.cyl(0.13, 0.05, 0.16, 0, 4.13, 0, DARK, 10), 0.5),
        lit(P.sphere(0.21, 0, 4.42, 0, 0xfbf6ea, 1, 1, 1, 12, 9), 10, 0.22),
        steel(P.cyl(0.03, 0.12, 0.07, 0, 4.63, 0, DARK, 10), 0.5)
    ];
    T.tower = [
        steel(P.cyl(0.11, 0.24, 15.2, 0, 7.6, 0, 0xb9bfc4, 10), 0.45),
        P.cyl(0.34, 0.38, 0.5, 0, 0.25, 0, 0xbdb9af, 10),
        steel(P.box(1.9, 0.09, 0.09, 0, 15.1, 0.05, 0x8d959b), 0.45),
        steel(P.box(1.9, 0.09, 0.09, 0, 14.45, 0.05, 0x8d959b), 0.45)
    ];
    for (const x of [-0.7, 0, 0.7]) for (const y of [15.1, 14.45]) {
        T.tower.push(P.box(0.44, 0.36, 0.16, x, y, 0.16, DARK, 0, 0.62), lit(P.box(0.36, 0.28, 0.02, x, y - 0.05, 0.255, 0xf6faff, 0, 0.62), 14));
    }
    T.poolGeo = new THREE.PlaneGeometry(1, 1);
    T.poolGeo.rotateX(-Math.PI / 2);
    T.poolMat = new THREE.MeshBasicMaterial({
        map: glowTexture(), color: 0xffc890, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });

    // ---------- relógios / termômetros digitais clássicos da orla de Santos ----------
    {
        const face = batch.sign(256, 96, 0.86, 0.42, (g, w, h) => {
            g.fillStyle = '#0c1114';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#ffb844';
            g.font = 'bold 34px monospace';
            g.fillText('27°C · SANTOS', w / 2, h / 2 + 2);
        }, { glow: 5, rough: 0.25, key: 'relogio' });
        T.clock = [
            steel(P.cyl(0.08, 0.1, 2.7, 0, 1.35, 0, DARK, 8), 0.5),
            P.box(0.96, 0.56, 0.14, 0, 2.95, 0, 0x1e242a),
            P.box(1.02, 0.08, 0.18, 0, 3.26, 0, 0x185494),
            face.clone().translate(0, 2.95, 0.075),
            face.rotateY(Math.PI).translate(0, 2.95, -0.075)
        ];
    }
    // totem azul da ciclovia (referência de posição para quem pedala)
    T.totem = [
        P.box(0.22, 1.5, 0.1, 0, 0.75, 0, 0x1d5fa6), P.box(0.24, 0.1, 0.12, 0, 1.52, 0, 0x154a84),
        P.box(0.16, 0.2, 0.012, 0, 1.2, 0.056, 0xf4f6f8), P.box(0.16, 0.2, 0.012, 0, 1.2, -0.056, 0xf4f6f8)
    ];

    // ---------- bancos e lixeiras ----------
    T.bench = [];
    for (const s of [-0.75, 0.75]) {
        T.bench.push(steel(P.box(0.06, 0.05, 0.52, s, 0.41, 0, DARK), 0.6), steel(P.box(0.06, 0.42, 0.06, s, 0.2, 0.2, DARK), 0.6),
            steel(P.box(0.06, 0.42, 0.06, s, 0.2, -0.2, DARK), 0.6), steel(P.box(0.06, 0.54, 0.05, s, 0.66, -0.26, DARK, 0, -0.2), 0.6),
            steel(P.box(0.06, 0.04, 0.42, s, 0.64, 0.0, DARK), 0.6));
    }
    for (let k = 0; k < 4; k++) T.bench.push(P.box(1.8, 0.035, 0.1, 0, 0.46, -0.17 + k * 0.125, k % 2 ? WOOD : 0x93623a));
    for (let k = 0; k < 3; k++) T.bench.push(P.box(1.8, 0.1, 0.035, 0, 0.6 + k * 0.13, -0.25 - k * 0.026, k % 2 ? 0x93623a : WOOD));
    T.bin = [
        P.cyl(0.24, 0.2, 0.66, 0, 0.56, 0, 0x2b6a48, 12),
        P.cyl(0.255, 0.255, 0.05, 0, 0.9, 0, 0x1f4d35, 12),
        surf(P.cyl(0.19, 0.19, 0.02, 0, 0.925, 0, 0x0c0e0f, 12), 0.95),
        steel(P.cyl(0.035, 0.035, 0.5, 0, 0.25, 0, DARK, 6)),
        P.box(0.2, 0.16, 0.01, 0, 0.6, 0.232, 0xe8ece8)
    ];

    // ---------- quiosques ----------
    const hex = (r, h, y, color, seg = 6, r2 = r) => {
        const g = new THREE.CylinderGeometry(r2, r, h, seg);
        g.rotateY(Math.PI / 6);
        g.translate(0, y, 0);
        return paint(strip(g), color);
    };
    const kioskParts = [
        hex(7.4, 0.07, 0.04, 0xcfc9bb, 12),
        hex(2.44, 1.02, 0.55, WHITE),
        surf(hex(2.62, 0.07, 1.1, 0x6e4a2c), 0.35),
        surf(hex(2.08, 1.5, 1.84, 0x2c2520), 0.8),
        hex(2.5, 0.42, 2.66, 0x2f6b56),
        surf(hex(4.42, 0.07, 2.93, 0x8f6440), 0.7),
        hex(4.5, 0.1, 3.02, WHITE),
        hex(4.4, 0.62, 3.38, 0xb8bdb9, 6, 1.1),
        hex(1.12, 0.34, 3.84, 0xe6e4dc),
        lit(hex(2.24, 0.1, 2.4, 0xffdfae), 7)
    ];
    // ripado de madeira no balcão, prateleiras, geladeiras e coqueiros gelados
    for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const m = a + Math.PI / 6;
        const ry = -m + Math.PI / 2;
        const at = (r, off) => [Math.cos(m) * r - Math.sin(m) * off, Math.sin(m) * r + Math.cos(m) * off];
        kioskParts.push(steel(P.cyl(0.055, 0.055, 2.9, Math.cos(a) * 2.5, 1.45, Math.sin(a) * 2.5, 0x424a50, 6), 0.5));
        for (let j = -4; j <= 4; j++) {
            const [x, z] = at(2.15, j * 0.25);
            kioskParts.push(P.box(0.2, 0.86, 0.04, x, 0.55, z, j % 2 ? 0x8f6440 : 0x7c5434, ry));
        }
        const [sx, sz] = at(3.05, 0.55);
        kioskParts.push(steel(P.cyl(0.03, 0.03, 0.7, sx, 0.35, sz, 0x9aa1a6, 5)), P.cyl(0.18, 0.18, 0.05, sx, 0.73, sz, k % 2 ? 0x2f6b56 : 0xd6483a, 10));
        const [bx, bz] = at(1.86, 0);
        if (k % 2) {
            kioskParts.push(lit(P.box(0.95, 1.0, 0.1, bx, 1.72, bz, k === 1 ? 0xc7e4f2 : 0xf3dfc0, ry), 2.6, 0.12));
            for (let j = 0; j < 3; j++) kioskParts.push(P.box(0.86, 0.2, 0.06, at(1.93, 0)[0], 1.42 + j * 0.3, at(1.93, 0)[1], [0xd8402f, 0x2f8f55, 0xe5a526][j], ry));
        } else {
            for (let j = -1; j <= 1; j++) kioskParts.push(P.sphere(0.12, at(2.35, j * 0.3)[0], 1.25, at(2.35, j * 0.3)[1], 0x5c8a3a, 1, 1.1, 1, 8, 6));
        }
    }
    const tableSet = (tx, tz, color) => {
        const canopy = P.cyl(0.05, 1.52, 0.5, tx, 2.42, tz, color, 8);
        const parts = [
            P.cyl(0.46, 0.46, 0.03, tx, 0.74, tz, 0xebe8e0, 14),
            steel(P.cyl(0.03, 0.03, 0.74, tx, 0.37, tz, 0xb4babf, 6)),
            steel(P.cyl(0.02, 0.02, 2.6, tx, 1.3, tz, 0xd8d8d8, 6)),
            cloth(canopy), cloth(P.cyl(1.52, 1.53, 0.14, tx, 2.11, tz, WHITE, 8)),
            surf(P.cyl(0.035, 0.035, 0.22, tx + 0.16, 0.86, tz + 0.1, 0x6a3a18, 8), 0.1),
            surf(P.cyl(0.035, 0.03, 0.13, tx - 0.14, 0.82, tz + 0.12, 0xe8c86a, 8), 0.1)
        ];
        for (let c = 0; c < 4; c++) {
            const a = (c / 4) * Math.PI * 2 + 0.6;
            const cx = tx + Math.cos(a) * 0.82;
            const cz = tz + Math.sin(a) * 0.82;
            parts.push(
                P.box(0.4, 0.03, 0.4, cx, 0.44, cz, 0xf4f1ea, -a),
                P.box(0.4, 0.4, 0.03, cx + Math.cos(a) * 0.2, 0.67, cz + Math.sin(a) * 0.2, 0xf4f1ea, -a + Math.PI / 2)
            );
            for (const [ox, oz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
                parts.push(P.box(0.03, 0.44, 0.03, cx + ox * Math.cos(a) - oz * Math.sin(a), 0.22, cz + ox * Math.sin(a) + oz * Math.cos(a), 0xe4e1da));
            }
        }
        return parts;
    };
    kioskParts.push(...tableSet(4.4, 2.6, 0xe8c648), ...tableSet(-4.4, 2.4, 0xd6483a), ...tableSet(4.6, -1.2, 0x2b7ab2), ...tableSet(-4.5, -1.4, 0x2e8562));
    T.kiosk = kioskParts;
    T.kioskSign = KIOSK_NAMES.map((name) => batch.sign(256, 48, 2.05, 0.36, (g, w, h) => {
        g.fillStyle = '#214f40';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff1cf';
        g.font = `bold ${name.length > 14 ? 19 : 27}px Arial, sans-serif`;
        g.fillText(name, w / 2, h / 2 + 1);
    }, { glow: 2.2, key: `quiosque:${name}` }).translate(0, 2.66, 2.19));

    // ---------- postos de salvamento (1–7) ----------
    T.posto = postoParts(WHITE, DARK);
    T.postoSign = [1, 2, 3, 4, 5, 6, 7].map((id) => {
        const face = batch.sign(256, 96, 2.3, 0.86, (g, w, h) => {
            g.fillStyle = '#1a5ca6';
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
        return [
            face.clone().translate(1.85, 3.66, 2.56),
            face.clone().rotateY(Math.PI).translate(1.2, 3.66, -2.56),
            face.rotateY(-Math.PI / 2).translate(-4.02, 3.66, 0)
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

    // ---------- barracas de lona na areia (associações e aluguel de cadeiras) ----------
    const stripes = (a) => {
        const list = [];
        const n = 8;
        for (let k = 0; k < n; k++) {
            const x0 = -2.5 + (k * 5) / n;
            const x1 = x0 + 5 / n;
            const c = k % 2 ? 0xf3efe5 : a;
            for (const s of [1, -1]) {
                list.push([s > 0 ? [[x0, 2.18, 1.9], [x1, 2.18, 1.9], [x1, 2.95, 0], [x0, 2.95, 0]] : [[x1, 2.18, -1.9], [x0, 2.18, -1.9], [x0, 2.95, 0], [x1, 2.95, 0]], c]);
                list.push([s > 0 ? [[x0, 1.92, 1.93], [x1, 1.92, 1.93], [x1, 2.18, 1.9], [x0, 2.18, 1.9]] : [[x1, 1.92, -1.93], [x0, 1.92, -1.93], [x0, 2.18, -1.9], [x1, 2.18, -1.9]], c]);
            }
        }
        for (const s of [1, -1]) list.push([s > 0 ? [[2.5, 2.18, 1.9], [2.5, 2.18, -1.9], [2.5, 2.95, 0]] : [[-2.5, 2.18, -1.9], [-2.5, 2.18, 1.9], [-2.5, 2.95, 0]], a]);
        return cloth(quads(list));
    };
    const tentFrame = [];
    for (const x of [-2.4, 2.4]) for (const z of [-1.8, 1.8]) tentFrame.push(steel(P.cyl(0.025, 0.025, 2.2, x, 1.1, z, 0xc6ccd0, 6)));
    tentFrame.push(P.box(1.9, 0.05, 0.7, -0.9, 0.76, -1.0, 0xeae6dc), P.box(0.06, 0.74, 0.6, -1.75, 0.37, -1.0, 0xc9c4b8), P.box(0.06, 0.74, 0.6, -0.05, 0.37, -1.0, 0xc9c4b8),
        P.box(0.9, 0.5, 0.55, 1.4, 0.25, -1.1, 0xd9dde0), P.box(0.92, 0.09, 0.57, 1.4, 0.54, -1.1, 0x2a72b5));
    // cadeiras empilhadas para alugar
    for (let k = 0; k < 5; k++) tentFrame.push(P.box(0.52, 0.05, 0.6, 1.5, 0.12 + k * 0.1, 0.9, [0x2b7ab2, 0xe8c648][k % 2]), P.box(0.52, 0.5, 0.05, 1.5, 0.42 + k * 0.1, 0.58, [0x2b7ab2, 0xe8c648][k % 2], 0, -0.3));
    T.tent = TENT.map((color) => [...twoSided(stripes(color), 0.7), ...tentFrame]);

    // ---------- carrinhos (milho, sorvete, coco) no passeio ----------
    const cartFor = (color, label) => {
        const face = batch.sign(192, 48, 1.16, 0.29, (g, w, h) => {
            g.fillStyle = '#fffaf0';
            g.fillRect(0, 0, w, h);
            g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
            g.font = 'bold 27px Arial, sans-serif';
            g.fillText(label, w / 2, h / 2 + 1);
        }, { key: `carrinho:${label}` });
        const parts = [
            P.box(1.3, 0.62, 0.72, 0, 0.72, 0, color), surf(P.box(1.38, 0.05, 0.8, 0, 1.05, 0, 0xdfe2e4), 0.25, 0.7),
            surf(P.cyl(0.2, 0.2, 0.26, -0.3, 1.2, 0, 0xc8ccd0, 12), 0.25, 0.8), surf(P.cyl(0.16, 0.16, 0.2, 0.2, 1.17, 0.05, 0xc8ccd0, 12), 0.25, 0.8),
            steel(P.cyl(0.018, 0.018, 1.5, 0.52, 1.75, 0, 0xd0d4d6, 6)), cloth(P.cyl(0.05, 1.05, 0.36, 0.52, 2.45, 0, color, 8)), cloth(P.cyl(1.05, 1.06, 0.1, 0.52, 2.24, 0, WHITE, 8)),
            face.clone().translate(0, 0.74, 0.366), face.rotateY(Math.PI).translate(0, 0.74, -0.366),
            steel(P.box(0.03, 0.03, 0.72, -0.78, 1.0, 0, 0x9aa1a6)), P.box(0.05, 0.42, 0.05, -0.5, 0.21, 0, DARK)
        ];
        for (const s of [-1, 1]) {
            const wheel = new THREE.TorusGeometry(0.27, 0.035, 5, 16);
            parts.push(P.geo(wheel.translate(0.32, 0.3, s * 0.4), 0x1c1e21));
            for (let k = 0; k < 3; k++) parts.push(steel(P.box(0.5, 0.012, 0.012, 0.32, 0.3, s * 0.4, 0xb8bcc0, 0, 0, (k * Math.PI) / 3)));
        }
        return parts;
    };
    T.cart = [[0xd8a51f, 'MILHO'], [0xc93a4a, 'SORVETE'], [0x2f8a4d, 'COCO GELADO']].map(([color, label]) => cartFor(color, label));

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
    const rim = (k, r, y) => [r * Math.sin((k * Math.PI) / 4), y, r * Math.cos((k * Math.PI) / 4)];
    for (let k = 0; k < 8; k++) {
        const list = k % 2 ? whites : gores;
        list.push([[[0, 2.3, 0], rim(k, 0.72, 2.11), rim(k + 1, 0.72, 2.11)], 0xffffff]);
        list.push([[rim(k, 0.72, 2.11), rim(k, 1.3, 1.82), rim(k + 1, 1.3, 1.82), rim(k + 1, 0.72, 2.11)], 0xffffff]);
        list.push([[rim(k, 1.3, 1.82), rim(k, 1.31, 1.68), rim(k + 1, 1.31, 1.68), rim(k + 1, 1.3, 1.82)], 0xe6e6e6]);
    }
    const goreParts = twoSided(cloth(quads(gores)), 0.66);
    const whiteParts = [...twoSided(cloth(quads(whites)), 0.66), steel(P.cyl(0.019, 0.019, 2.34, 0, 1.15, 0, 0xe4e6e8, 5)), P.cyl(0.02, 0.03, 0.09, 0, 2.33, 0, WHITE, 5)];
    // cadeira de alumínio com lona listrada
    const chairCloth = [];
    const chairFrame = [];
    for (let k = 0; k < 4; k++) {
        const c = k % 2 ? 0xf2f2ee : 0xffffff;
        (k % 2 ? chairFrame : chairCloth).push(cloth(P.box(0.115, 0.015, 0.46, -0.18 + k * 0.12, 0.27, 0.02, c, 0, -0.12)), cloth(P.box(0.115, 0.62, 0.015, -0.18 + k * 0.12, 0.57, -0.33, c, 0, -0.42)));
    }
    for (const s of [-0.26, 0.26]) {
        chairFrame.push(steel(P.box(0.022, 0.022, 0.62, s, 0.27, 0, 0xc9ced2, 0, -0.12)), steel(P.box(0.022, 0.72, 0.022, s, 0.56, -0.34, 0xc9ced2, 0, -0.42)),
            steel(P.box(0.022, 0.5, 0.022, s, 0.24, 0.1, 0xc9ced2, 0, 0.42)), steel(P.box(0.022, 0.5, 0.022, s, 0.2, -0.12, 0xc9ced2, 0, -0.5)), P.box(0.04, 0.025, 0.4, s, 0.48, -0.02, 0xf0eee8));
    }
    const towelGeo = [
        cloth(P.box(0.86, 0.014, 1.62, 0, 0.015, 0, 0xffffff)),
        cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, 0.62, 0xf6f3ec)), cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, 0.38, 0x3a3f46)),
        cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, -0.62, 0xf6f3ec)), cloth(P.box(0.865, 0.016, 0.1, 0, 0.016, -0.38, 0x3a3f46))
    ];
    const cooler = [P.box(0.5, 0.32, 0.34, 0, 0.16, 0, 0xffffff), P.box(0.53, 0.07, 0.37, 0, 0.35, 0, 0xf4f4f0), P.box(0.4, 0.025, 0.03, 0, 0.42, 0, 0xf4f4f0)];
    const bucket = [P.cyl(0.11, 0.08, 0.16, 0, 0.08, 0, 0xffffff, 8), P.box(0.03, 0.015, 0.26, 0.22, 0.02, 0.05, 0xf2c230, 0.5)];
    const ball = [P.sphere(0.12, 0, 0.12, 0, 0xffffff, 1, 1, 1, 10, 7), P.cyl(0.1215, 0.1215, 0.035, 0, 0.12, 0, 0xf4f1ea, 10, 0.4, 0.3)];

    Object.assign(T, { goreParts, whiteParts, chairCloth, chairFrame, towelGeo, cooler, bucket, ball });

    // ---------- traves e redes de vôlei/futevôlei (redes numa malha só) ----------
    T.goal = [
        P.cyl(0.05, 0.05, 2.2, -2.5, 1.1, 0, WHITE, 8),
        P.cyl(0.05, 0.05, 2.2, 2.5, 1.1, 0, WHITE, 8),
        P.cyl(0.05, 0.05, 5.1, 0, 2.2, 0, WHITE, 8, 0, Math.PI / 2)
    ];
    const netTex = netTexture();
    netTex.repeat.set(40, 5);
    T.netMat = new THREE.MeshLambertMaterial({ map: netTex, alphaTest: 0.3, side: THREE.DoubleSide });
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
    const stopGeo = [
        P.box(4.3, 0.09, 1.7, 0, 2.52, 0.05, 0x2f3a44), P.box(4.34, 0.16, 0.06, 0, 2.5, 0.9, 0x1c5fa8),
        glass(P.box(2.7, 1.8, 0.03, -0.62, 1.42, -0.7, 0x7f9ba6)),
        P.box(1.22, 1.8, 0.12, 1.38, 1.42, -0.68, 0x3a4249), ad.clone().translate(1.38, 1.42, -0.612), ad.rotateY(Math.PI).translate(1.38, 1.42, -0.748),
        lit(P.box(3.6, 0.03, 0.12, 0, 2.46, 0.2, 0xffffff), 5)
    ];
    for (const x of [-2.0, 0.74, 2.0]) stopGeo.push(steel(P.box(0.07, 2.5, 0.07, x, 1.25, -0.7, 0x4a5258)));
    for (let k = 0; k < 3; k++) stopGeo.push(P.box(2.5, 0.03, 0.1, -0.62, 0.48, -0.48 + k * 0.125, WOOD));
    stopGeo.push(steel(P.box(0.05, 0.46, 0.3, -1.6, 0.24, -0.36, 0x4a5258)), steel(P.box(0.05, 0.46, 0.3, 0.36, 0.24, -0.36, 0x4a5258)));
    T.stop = stopGeo;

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
    const T = templates(batch);
    const kiosks = kioskSpots(0).map((k) => ({ x: k.x, y: LAND_Y, z: k.z, ry: k.ry }));
    const kiosksNear = kioskSpots(30);
    const postos = postoSpots(0).map((p) => ({ ...p, y: LAND_Y, ry: 0 }));
    const postosNear = postoSpots(30);
    const taken = (x, z, m) => kiosksNear.some((k) => Math.hypot(k.x - x, k.z - z) < 7.6 + m)
        || postosNear.some((q) => Math.abs(q.x - x) < 5.5 + m && Math.abs(q.z - z) < 4.5 + m);

    // ---------- iluminação pública (passo e altura vêm de LAMPS, que alimenta o shader) ----------
    const avenue = [];
    const walk = [];
    const { halos } = batch;
    const pools = [];
    for (const [x] of lattice(LAMPS.avenue.step, LAMPS.avenue.x0)) {
        const z = LAMPS.avenue.z;
        avenue.push({ x, y: LAND_Y, z });
        for (const s of [-1, 1]) halos.push({ x, y: LAND_Y + 9.3, z: z + s * 3.3, s: 2.2 });
    }
    for (const row of [LAMPS.walk, LAMPS.beach]) {
        for (const [x] of lattice(row.step, row.x0)) {
            if (inCanal(x, 1.2) || (row === LAMPS.beach && !beachRowAt(x))) continue;
            walk.push({ x, y: LAND_Y, z: row.z });
            halos.push({ x, y: LAND_Y + row.h, z: row.z, s: 1.5 });
        }
    }
    batch.add(T.avenuePole, avenue);
    batch.add(T.walkPole, walk);

    const towers = [];
    for (const [x] of lattice(LAMPS.flood.step, LAMPS.flood.x0)) {
        if (!floodAt(x)) continue;
        towers.push({ x, y: LAND_Y, z: LAMPS.flood.z });
        halos.push({ x, y: LAND_Y + 14.8, z: LAMPS.flood.z + 0.4, s: 4.6 });
    }
    batch.add(T.tower, towers);

    // relógios a cada ~780 m e totens azuis da ciclovia a cada 51 m (96 em 4,9 km)
    batch.add(T.clock, lattice(780, 95).filter(([x]) => !inCanal(x, 6)).map(([x]) => ({ x, y: LAND_Y, z: ZONES.bike[1] + 0.35 })));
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
    for (const [x, k] of lattice(14, 9)) {
        if (inCanal(x, 3)) continue;
        if (!CROSSINGS.some((c) => Math.abs(c - x) < 3)) benches.push({ x, y: LAND_Y, z: ZONES.walk[0] + 0.7, ry: 0 });
        if (mod(k, 2) === 0 && !nearOpening(x + 7, 3) && gardenKind(x + 7) !== 2 && !taken(x + 7, ZONES.promenade[0] + 0.8, 0)) {
            benches.push({ x: x + 7, y: LAND_Y, z: ZONES.promenade[0] + 0.8, ry: 0 });
        }
        if (mod(k, 3) === 0 && gardenKind(x + 3.5) === 0) {
            const bx = x + 3.5;
            const bz = gardenPathA(bx) - 1.9 / Math.max(0.5, bandScale(bx, gardenPathA(bx) - 1));
            if (!taken(bx, bz, 1)) benches.push({ x: bx, y: LAND_Y, z: bz, ry: 0 });
        }
        if (mod(k, 2) === 0) bins.push({ x: x + 1.6, y: LAND_Y, z: ZONES.walk[0] + 0.6 });
        else if (gardenKind(x + 4.2) !== 2) bins.push({ x: x + 4.2, y: LAND_Y, z: ZONES.promenade[0] + 0.7 });
    }
    batch.add(T.bench, benches, { small: true });
    batch.add(T.bin, bins, { small: true });

    // ---------- quiosques ----------
    batch.add(T.kiosk, kiosks);
    // cadeiras das mesas, viradas para o centro de cada uma (mesma conta de tableSet)
    const seats = kiosks.flatMap((k) => [[4.4, 2.6], [-4.4, 2.4], [4.6, -1.2], [-4.5, -1.4]].flatMap(([tx, tz]) => [0, 1, 2, 3].map((c) => {
        const a = (c / 4) * Math.PI * 2 + 0.6;
        const lx = tx + Math.cos(a) * 0.8;
        const lz = tz + Math.sin(a) * 0.8;
        const cs = Math.cos(k.ry);
        const sn = Math.sin(k.ry);
        return { x: k.x + lx * cs + lz * sn, z: k.z - lx * sn + lz * cs, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) + k.ry };
    })));
    kiosks.forEach((k) => {
        const face = T.kioskSign[mod(Math.round(k.x / 9), 4)];
        for (const a of [0, Math.PI]) batch.add(face, [{ ...k, ry: k.ry + a }]);
        pools.push({ x: k.x, y: LAND_Y + 0.1, z: k.z, s: 15.5 });
    });

    // ---------- postos de salvamento (1–7) ----------
    batch.add(T.posto, postos);
    if (postos.length) {
        const buoys = new THREE.Group();
        installLifebuoys(buoys, postos.map((p) => [p.x + 0.3, LAND_Y + 1.6, warpZ(p.x, p.z) + 2.43]), low);
        buoys.traverse((o) => { o.userData.keep = true; });
        root.add(buoys);
    }
    for (const p of postos) batch.add(T.postoSign[p.id - 1], [p]);
    batch.add(T.chairTower, postos.filter((p) => hasSand(p.x + 9)).map((p) => ({ x: p.x + 9, y: groundY(p.x + 9, 78), z: 78 })), { small: true });

    // ---------- chuveiros: um conjunto a cada três acessos (~100 m) ----------
    batch.add(T.shower, openings.filter((x) => mod(Math.round((x - 8) / 34), 3) === 0)
        .map((x) => ({ x: x + 4.2, y: groundY(x, ZONES.sandTop + 1), z: ZONES.sandTop + 1, ry: Math.PI })), { small: true });

    // ---------- barracas de lona na areia (associações e aluguel de cadeiras) ----------
    const tents = [];
    inRange(TENTS).forEach((t) => {
        const at = { x: t.x, y: groundY(t.x, t.z) - 0.03, z: t.z, ry: (rnd() - 0.5) * 0.16 };
        if (inCanal(t.x, 6) || onPlatform(t.x, 4)) return;
        tents.push(at);
        batch.add(T.tent[mod(Math.round(t.x / 7), 4)], [at]);
    });

    // ---------- carrinhos (milho, sorvete, coco) no passeio ----------
    const carts = [];
    T.cart.forEach((parts, i) => {
        const spots = lattice(186, 40 + i * 62).filter(([x]) => gardenKind(x) === 0 && !inCanal(x, 3) && !nearOpening(x, 2.5) && !taken(x, ZONES.promenade[1] - 1.7, 0))
            .map(([x]) => ({ x, y: LAND_Y, z: ZONES.promenade[1] - 1.7, ry: (rnd() - 0.5) * 0.3 }));
        carts.push(...spots);
        batch.add(parts, spots, { small: true });
    });

    // ---------- bancas de jornal na calçada dos prédios ----------
    const stands = lattice(410, 150).filter(([x]) => !inCanal(x, 16)).map(([x]) => ({ x, y: LAND_Y, z: ZONES.cityWalk[0] + 1.75 }));
    batch.add(T.stand, stands);

    // ---------- areia: guarda-sóis, cadeiras, cangas e coolers ----------
    const umbrellas = [];
    const chairs = [];
    const towels = [];
    const coolers = [];
    const buckets = [];
    const balls = [];
    const beachSpots = [];
    // mesma lotação da faixa de areia por metro de orla, onde há areia seca
    const sets = Math.round((quality.beachSets * (X_EAST - X_WEST)) / 670);
    let guard = 0;
    while (umbrellas.length < sets && guard++ < sets * 8) {
        const x = X_WEST + rnd() * (X_EAST - X_WEST);
        const z = 58 + Math.pow(rnd(), 0.8) * 118;
        if (!hasSand(x) || z > shoreline(x) - 6.5 || inCanal(x, 5) || onPlatform(x)) continue;
        // a distância mínima é em metros reais: onde a areia é estreita o corte canônico encolhe
        const k = Math.max(0.35, bandScale(x, z));
        if (beachSpots.some((b) => Math.hypot(b.x - x, (b.z - z) * k) < 4.3)) continue;
        if (tents.some((t) => Math.hypot(t.x - x, (t.z - z) * k) < 5)) continue;
        const y = groundY(x, z);
        const color = rnd.pick(UMB);
        beachSpots.push({ x, z });
        umbrellas.push({ x, y, z, ry: rnd() * 6, rz: (rnd() - 0.5) * 0.18, color, s: 0.95 + rnd() * 0.2 });
        const n = 1 + Math.floor(rnd() * 3);
        for (let c = 0; c < n; c++) {
            const offset = c - (n - 1) / 2;
            const cx = x + offset * 0.95;
            const cz = z + (0.86 - Math.abs(offset) * 0.3 + rnd() * 0.22) / k;
            chairs.push({ x: cx, y: groundY(cx, cz), z: cz, ry: -offset * 0.46, color: rnd.pick(UMB) });
        }
        if (rnd() < 0.58) {
            const tx = x + (rnd() < 0.5 ? -1.45 : 1.45);
            const tz = z + (0.5 + rnd() * 0.8) / k;
            if (tz < shoreline(tx) - 5) {
                towels.push({ x: tx, y: groundY(tx, tz), z: tz, ry: (rnd() - 0.5) * 0.5, rx: 0.028, color: rnd.pick(UMB) });
            }
        }
        const near = (dx, dz) => ({ x: x + dx, y: groundY(x + dx, z + dz / k), z: z + dz / k, ry: rnd() * 6 });
        if (rnd() < 0.55) coolers.push({ ...near(-0.5 + rnd() * 0.3, 0.12), color: rnd.pick([0x2a72b5, 0xc9402f, 0xe9e6de, 0x2d8a57]) });
        if (rnd() < 0.24) buckets.push({ ...near(1.1, 1.9 + rnd()), color: rnd.pick(UMB) });
        if (rnd() < 0.16) balls.push({ ...near(-1.2 - rnd() * 2, 2 + rnd() * 2), color: rnd.pick(UMB) });
    }
    const plain = (list) => list.map(({ color, ...it }) => it);
    const small = { small: true };
    batch.add(T.goreParts, umbrellas);
    batch.add(T.whiteParts, plain(umbrellas));
    batch.add(T.chairCloth, chairs, small);
    batch.add(T.chairFrame, plain(chairs), small);
    batch.add(T.towelGeo, towels, small);
    batch.add(T.cooler, coolers, small);
    batch.add(T.bucket, buckets, small);
    batch.add(T.ball, balls, small);

    // ---------- traves e redes de vôlei/futevôlei (redes numa malha só) ----------
    const goals = [];
    const nets = [];
    for (const [x] of lattice(62, 10)) {
        if (inCanal(x, 34) || !hasSand(x) || onPlatform(x, 20)) continue;
        const z = 74 + rnd() * 8;
        goals.push({ x: x - 16, y: groundY(x - 16, z), z, ry: Math.PI / 2 }, { x: x + 16, y: groundY(x + 16, z), z, ry: Math.PI / 2 });
        nets.push({ x: x + 6 + rnd() * 10, z: 60 + rnd() * 4 });
    }
    batch.add(T.goal, goals);
    if (nets.length) {
        const netPlanes = nets.map((n) => new THREE.PlaneGeometry(9, 1).rotateY(Math.PI / 2).translate(n.x, groundY(n.x, n.z) + 1.95, warpZ(n.x, n.z)));
        root.add(new THREE.Mesh(mergeGeometries(netPlanes), T.netMat));
        netPlanes.forEach((g) => g.dispose());
    }
    batch.add(T.court, nets.map((n) => ({ x: n.x, y: groundY(n.x, n.z), z: n.z, rx: 0.0285 })));

    // ---------- abrigos de ônibus: os pontos do mapa na avenida ----------
    const stops = inRange(BUS_STOPS).filter((b) => !inCanal(b.x, 14)).map((b) => (b.side < 0
        ? { x: b.x, y: LAND_Y, z: ZONES.cityWalk[1] - 0.9, ry: 0 }
        : { x: b.x, y: LAND_Y, z: ZONES.walk[0] + 0.3, ry: Math.PI }));
    batch.add(T.stop, stops);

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
        chairs,
        seats,
        towels,
        kiosks,
        postos,
        beachSpots,
        bins,
        tents,
        carts,
        poles: [...walk, ...avenue, ...towers],
        solids: [
            ...tents.map((t) => ({ x0: t.x - 2.5, x1: t.x + 2.5, z0: t.z - 1.5, z1: t.z - 0.6, h: 0.9 })),
            ...carts.map((c) => ({ x0: c.x - 0.7, x1: c.x + 0.7, z0: c.z - 0.42, z1: c.z + 0.42, h: 1.2 })),
            ...stands.map((s) => ({ x0: s.x - 1.75, x1: s.x + 1.75, z0: s.z - 1.2, z1: s.z + 1.2, h: 2.6 })),
            ...stops.map((s) => ({ x0: s.x - 2.1, x1: s.x + 2.1, z0: s.z - 0.85, z1: s.z + 0.2, h: 2.5 }))
        ],
        update() {},
        setNight(k) {
            T.poolMat.opacity = k * 0.2;
        }
    };
}
