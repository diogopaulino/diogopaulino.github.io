/**
 * Parque Roberto Mário Santini (Novo Quebra-Mar), sobre a plataforma do emissário.
 *
 * Contornos e posições: mapa (coordenadas s, n em metros). Formas e cores: fotos da Prefeitura
 * da inauguração do Espaço Kids (26/1/2023) e do Santos Skatepark Chorão (10/12/2023), que tem
 * 2.400 m²: pista street de 1.220 m² e park de 650 m². Cotas verticais, arranjo dos obstáculos
 * e posição da arquibancada e da torre: estimativa pelas fotos.
 *
 * Bowl: planta polar r(θ) = elipse · (1 + 0,06·cos(2θ − 0,6) + 0,045·cos(3θ + 0,8)). A parede é um
 * arco de raio T = 2,5 m tangente ao piso; onde a altura passa de T, o resto sobe a prumo.
 *   altura(φ) = T·(1 − cos φ),  avanço(φ) = T·sen φ
 * O vulcão central segue h = 1,35·k^1,9, com k indo de 0 (pé) a 1 (mesa).
 * O piso do bowl fica 1,55 m abaixo do parque: `skateHole` abre o gramado e a camada distante.
 */
import * as THREE from 'three';
import { applyWorldUV, seeded } from '../../shared/gfx/core.js';
import { PLATFORMS, ZONES, S0, N0, warpZ, unwarpZ } from './config.js';
import { surf, steel, glass, lit, cloth, timber } from './batch.js';
import { S } from './ground.js';
import { P } from './props.js';
import { Y, WHITE, DARK, dressed, boxGeo, frame, place, arcJet, plume } from './masonry.js';
import { plant } from './flora.js';
import { prepareGarden } from './garden.js';

const CONCRETE = 0xb4afa4;
const FLOOR = 0x85878a;
const YELLOW = 0xeaa51a;
const TILE = 0x9cc3d6;
const RISER = 0xa3241f;
const TERRACOTTA = 0xb56a4e;

const SKATE = [[604.5, 309.5], [593.2, 307.5], [590.5, 307.1], [590.3, 308.6], [589.9, 311.7], [588.7, 314.1], [586.2, 316.3], [584.8, 318.5], [583.4, 321.5],
    [581.9, 324.6], [580, 333.4], [578.7, 342.2], [578.5, 347], [578.7, 352.5], [578.8, 360], [579.5, 366.8], [580.4, 369.5], [581.6, 371.9], [582.6, 373.7],
    [584.3, 375.4], [586.3, 376.8], [588.4, 377.9], [590.1, 378.5], [592, 378.9], [594.2, 379.2], [596.3, 379.1], [598.5, 378.7], [600.7, 377.8], [602.5, 376.7],
    [604.3, 375.2], [606.1, 373.9], [607.8, 372.2], [609.3, 370], [611, 364.9], [612, 359.8], [612.7, 356], [613.5, 350], [613.6, 344.6], [612.9, 337.8],
    [611.8, 331.9], [610.3, 325], [609.5, 320.6], [608.9, 316.9], [607.8, 312], [606.6, 310]];
const PUMP = [[607.2, 200.1], [616.1, 200.7], [621.7, 197.2], [624, 193.8], [627.4, 191.8], [630.4, 192.1], [634, 194.3], [635.4, 196.7], [635.5, 198.8], [633.4, 203.2],
    [626.6, 211.9], [620.7, 219.9], [615.8, 226.3], [613.8, 226.1], [612.9, 225.2], [600.2, 212], [600.9, 207.3], [601.6, 204.4], [603.3, 202]];
const ROAD = [[614.8, 118], [614.8, 151.1], [607.3, 164.7], [599.8, 175.5], [593.5, 184.7], [588.9, 196.1], [585.7, 209.4], [584.8, 222.8], [585.6, 231.8], [587.2, 253.2],
    [586.8, 264.1], [585.5, 282.7], [583.2, 297.3], [577.8, 324.9], [574.8, 343], [573.8, 354.1], [574.3, 365], [575.2, 374.8], [578.2, 384.1], [582.7, 392.7],
    [588.1, 400.4], [596.5, 408.1], [603, 412.5], [611.8, 416.6], [621.1, 419.1], [635.4, 421.7]];
// ao norte de n = 200 o eixo vai 9 m para oeste do mapa: a plataforma do modelo é reta e mais estreita ali
const WALK = [[615.6, 385.2], [621.6, 378.3], [626.5, 370.5], [630, 362], [632.1, 353.1], [632.5, 343.9], [631.7, 334.6], [620.7, 284.2], [618.2, 272.5], [617, 259.4],
    [618.4, 243.7], [621, 233.1], [626.3, 224], [633.6, 211], [637, 199], [640, 186], [642, 171], [640, 158], [636, 142], [633, 130], [636, 112], [639, 90]];

const toX = (s) => s - S0;
const toZ = (n) => n - N0;
const real = (g) => {
    g.userData.real = true;
    return g;
};

/** Vão retangular do bowl no corte canônico: { x0, x1, z0, z1 }. */
let hole = null;
export function skateHole() {
    if (hole) return hole;
    const xs = SKATE.map(([s]) => toX(s));
    const x0 = Math.min(...xs) - 1;
    const x1 = Math.max(...xs) + 1;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const x of [x0, (x0 + x1) / 2, x1]) {
        z0 = Math.min(z0, unwarpZ(x, toZ(306)));
        z1 = Math.max(z1, unwarpZ(x, toZ(380.5)));
    }
    return hole = { x0, x1, z0, z1 };
}

/** Superfície paramétrica (u, v em 0..1); com `wrap` as normais da emenda em u são igualadas. */
function sheet(fn, nu, nv, wrap = false) {
    const pos = [];
    const idx = [];
    for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
            pos.push(...fn(i / nu, j / nv));
            if (i && j) {
                const a = (j - 1) * (nu + 1) + i - 1;
                const b = a + nu + 1;
                idx.push(a, b, a + 1, a + 1, b, b + 1);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (wrap) {
        const n = g.attributes.normal;
        const v = new THREE.Vector3();
        for (let j = 0; j <= nv; j++) {
            const a = j * (nu + 1);
            const b = a + nu;
            v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
            n.setXYZ(a, v.x, v.y, v.z);
            n.setXYZ(b, v.x, v.y, v.z);
        }
    }
    return g;
}

const spline = (points, closed = false) => new THREE.CatmullRomCurve3(points.map(([s, n]) => new THREE.Vector3(toX(s), 0, toZ(n))), closed, 'centripetal');

/** Fita de piso ao longo de pontos do mapa, com os cantos arredondados pela curva. */
function lane(points, width, y, uvScale = 3) {
    const curve = spline(points);
    const n = Math.max(4, Math.round(curve.getLength() / 2));
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const g = sheet((u, v) => {
        curve.getPointAt(v, p);
        curve.getTangentAt(v, t);
        const o = (0.5 - u) * width;
        return [p.x - t.z * o, Y + y, p.z + t.x * o];
    }, 1, n);
    return real(applyWorldUV(up(g), uvScale));
}

/** Garante a face para cima numa chapa de piso. */
function up(g) {
    const n = g.attributes.normal;
    if (n.getY(0) < 0) {
        const i = g.index.array;
        for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
        g.computeVertexNormals();
    }
    return g;
}

/** Piso de contorno livre (mapa), com furos. */
function plate(points, y, holes = [], uvScale = 3) {
    const v2 = ([s, n]) => new THREE.Vector2(toX(s), -toZ(n));
    const shape = new THREE.Shape(points.map(v2));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map(v2)));
    const g = new THREE.ShapeGeometry(shape, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, Y + y, 0);
    return real(applyWorldUV(g, uvScale));
}

const ring = (s, n, rx, rz = rx, seg = 44, turn = 0) => Array.from({ length: seg }, (_, k) => {
    const a = (k / seg) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    return [s + x * Math.cos(turn) - z * Math.sin(turn), n + x * Math.sin(turn) + z * Math.cos(turn)];
});

/** Perfil 2D aberto engrossado em `t` e extrudado em `depth` (a fita amarela do playground). */
function band(points, t, depth) {
    const left = [];
    const right = [];
    points.forEach(([x, y], i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(points.length - 1, i + 1)];
        const d1 = Math.hypot(x - a[0], y - a[1]) || 1;
        const d2 = Math.hypot(b[0] - x, b[1] - y) || 1;
        const u = i ? [(x - a[0]) / d1, (y - a[1]) / d1] : [(b[0] - x) / d2, (b[1] - y) / d2];
        const w = i < points.length - 1 ? [(b[0] - x) / d2, (b[1] - y) / d2] : u;
        let nx = -(u[1] + w[1]);
        let ny = u[0] + w[0];
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
        const miter = Math.min(2, 1 / Math.max(0.3, nx * -u[1] + ny * u[0]));
        left.push(new THREE.Vector2(x + nx * t * 0.5 * miter, y + ny * t * 0.5 * miter));
        right.push(new THREE.Vector2(x - nx * t * 0.5 * miter, y - ny * t * 0.5 * miter));
    });
    const shape = new THREE.Shape([...left, ...right.reverse()]);
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -depth / 2);
}

/** Guarda-corpo tubular de três travessas ao longo de pontos [x, y, z] do mundo. */
function railing(points, color = 0xd9dcdb, h = 1.05) {
    const out = [];
    for (const y of [h, h * 0.62, h * 0.28]) out.push(steel(P.tube(points.map(([x, b, z]) => [x, b + y, z]), y === h ? 0.03 : 0.018, color, 6), 0.4));
    points.forEach(([x, b, z]) => out.push(steel(P.cyl(0.026, 0.026, h, x, b + h / 2, z, color, 6), 0.4)));
    return out;
}

/** Corrimão reto de pista: dois pés e um tubo de `a` até `b`. */
function grind(a, b, color = 0xc9cdcd) {
    const out = [steel(P.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], 0.032, color, 7), 0.32)];
    for (const k of [0.12, 0.88]) {
        const x = a[0] + (b[0] - a[0]) * k;
        const y = a[1] + (b[1] - a[1]) * k;
        const z = a[2] + (b[2] - a[2]) * k;
        out.push(steel(P.cyl(0.026, 0.026, 0.62, x, y - 0.31, z, color, 6), 0.32));
    }
    return out;
}

/** Caixote com quina de granilite azul. */
const ledge = (w, h, d, x, y, z, ry = 0) => [
    P.box(w, h - 0.05, d, x, y + (h - 0.05) / 2, z, 0xd8d5cb, ry), surf(P.box(w + 0.03, 0.05, d + 0.03, x, y + h - 0.025, z, TILE, ry), 0.3)
];

// ---------- bowl: medidas usadas na malha e na linha dos skatistas ----------
const BOWL = { x: toX(596.5), z: toZ(328), floor: -1.55, T: 2.5 };
const lipR = (a) => (1 + 0.06 * Math.cos(2 * a - 0.6) + 0.045 * Math.cos(3 * a + 0.8)) / Math.hypot(Math.cos(a) / 11, Math.sin(a) / 12.5);
const swell = (a, c, w) => {
    const d = Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c)));
    const k = Math.max(0, Math.min(1, (w - d) / 0.09));
    return k * k * (3 - 2 * k);
};
const lipH = (a) => 0.7 + 0.7 * swell(a, 1.9, 0.24) + 0.5 * swell(a, 5.2, 0.3) + 0.35 * swell(a, 3.5, 0.2);
const wallTop = (a) => Math.min(Math.PI / 2, Math.acos(Math.max(0, 1 - (lipH(a) - BOWL.floor) / BOWL.T)));
const wallFoot = (a) => lipR(a) - BOWL.T * Math.sin(wallTop(a));
const FAN = { x: toX(604), z: toZ(354.5), h: 0.85 };
const fanY = (r) => 0.035 + FAN.h * (1 - Math.max(0, Math.min(1, (r - 3.1) / 2.7))) ** 1.25;

/**
 * Linhas de quem anda de skate: posição e normal do piso em função de `u`. No bowl a linha
 * sobe a parede até φ = 1,02 rad e volta ao piso; as outras contornam a pirâmide e o leque.
 */
export const SKATE_LINES = [
    (u, p, n) => {
        const a = u;
        const phi = Math.max(0, Math.sin(a * 2.5)) ** 1.4 * 1.02;
        const r = wallFoot(a) - 1.5 * Math.max(0, -Math.sin(a * 2.5)) + BOWL.T * Math.sin(phi);
        p.set(BOWL.x + Math.cos(a) * r, Y + BOWL.floor + BOWL.T * (1 - Math.cos(phi)), BOWL.z + Math.sin(a) * r);
        n.set(-Math.cos(a) * Math.sin(phi), Math.cos(phi), -Math.sin(a) * Math.sin(phi));
    },
    (u, p, n) => {
        const lean = 0.2;
        p.set(toX(599.2) + Math.cos(u) * 4.9, Y + 0.035, toZ(366.4) + Math.sin(u) * 4.4);
        n.set(-Math.cos(u) * lean, 1, -Math.sin(u) * lean).normalize();
    },
    (u, p, n) => {
        const r = 4.9 - 1.1 * Math.max(0, Math.sin(u * 2));
        p.set(FAN.x + Math.cos(-u) * r, Y + fanY(r), FAN.z + Math.sin(-u) * r);
        n.set(Math.cos(-u) * 0.1, 1, Math.sin(-u) * 0.1).normalize();
    }
];

// ---------- medidas do street, usadas na malha e na altura do chão ----------
const STAIR = { x: toX(588.4), z: toZ(350.5), H: 0.96 };
const BOX = { x: toX(588.6), z: toZ(365.5) };
const PYRAMID = { x: toX(599.2), z: toZ(366.4) };
const QUARTER = { H: 1.35, R: 1.9, from: 13, to: 37 };
QUARTER.full = Math.acos(1 - QUARTER.H / QUARTER.R);
QUARTER.fade = (u) => Math.min(1, Math.min(u, 1 - u) / 0.07);
/** Onde o skate encaixa, de ponta a ponta: três corrimãos e as quinas de concreto. */
export const RAILS = [
    [[STAIR.x + 0.6, Y + STAIR.H + 0.72, STAIR.z + 2.7], [STAIR.x + 0.6, Y + 0.72, STAIR.z + 5.9]],
    [[FAN.x + 1.2, Y + FAN.h + 0.6, FAN.z + 1.4], [FAN.x + 3.6, Y + 0.7, FAN.z + 4.6]],
    [[toX(594), Y + 0.45, toZ(357.6)], [toX(599.4), Y + 0.45, toZ(359.4)]],
    ...[-2.1, 2.1].map((s) => [[STAIR.x + 0.6 + s, Y + 0.46 + (STAIR.H - 0.04), STAIR.z + 3.3], [STAIR.x + 0.6 + s, Y + 0.46, STAIR.z + 5.62]]),
    [[BOX.x - 2.65, Y + 0.74, BOX.z + 1.23], [BOX.x + 2.65, Y + 0.74, BOX.z + 1.23]],
    [[PYRAMID.x - 1.18, Y + 0.96, PYRAMID.z], [PYRAMID.x + 1.18, Y + 0.96, PYRAMID.z]]
];
let rim = null; // eixo da rampa curva em 120 passos: [x, z, tx, tz]

/** Vulcão do bowl: altura à distância d do centro. */
const CONE = { x: BOWL.x - 0.8, z: BOWL.z + 0.7 };
const coneY = (d) => 1.35 * Math.pow(Math.max(0, Math.min(1, (4 - d) / 2.85)), 1.9);

/**
 * Altura do piso da pista (m acima do parque) em coordenadas reais: a mesma fórmula de cada
 * peça da malha, para o visitante e a bike subirem as rampas em vez de atravessá-las.
 */
function skateY(x, z) {
    if (x < toX(577) || x > toX(614.5) || z < toZ(312) || z > toZ(380.5)) return 0;
    const bx = x - BOWL.x;
    const bz = z - BOWL.z;
    if (Math.abs(bx) < 16 && Math.abs(bz) < 16) {
        const r = Math.hypot(bx, bz);
        const a = Math.atan2(bz, bx);
        const lip = lipR(a);
        if (r < lip + 1.5) {
            if (r > lip) return lipH(a);
            const phi = Math.asin(Math.max(0, Math.min(1, (r - wallFoot(a)) / BOWL.T)));
            return BOWL.floor + Math.max(BOWL.T * (1 - Math.cos(phi)), coneY(Math.hypot(x - CONE.x, z - CONE.z)));
        }
    }
    let y = 0.03;
    // leque
    const fx = x - FAN.x;
    const fz = z - FAN.z;
    const fr = Math.hypot(fx, fz);
    if (fr < 5.8) {
        const a = Math.atan2(-fz, fx);
        return fanY(fr) + (fr > 2.13 && fr < 2.72 && a > 0.3 && a < 2.6 ? 0.445 : 0);
    }
    // patamar, escada e planos inclinados
    const sx = x - STAIR.x;
    const sz = z - STAIR.z;
    const { H } = STAIR;
    if (sx > -5.2 && sx < 7.8 && sz > -3.2 && sz < 6) {
        if (sx < 5.2 && sz < 3.2) y = Math.abs(sx + 1.4) < 2.3 && Math.abs(sz + 1.6) < 0.3 ? H + 0.42 : H;
        else if (sx >= 5.2 && sz < 3.2) y = H * (1 - (sx - 5.2) / 2.6);
        else if (Math.abs(sx - 0.6) < 1.82) y = Math.max(0.03, H - Math.max(0, Math.floor((sz - 3.2) / 0.4) + 1) * 0.16);
        else if (Math.abs(sx + 3.7) < 1.5) y = Math.max(0.03, H * (1 - (sz - 3.2) / 2.6));
        if (Math.abs(Math.abs(sx - 0.6) - 2.1) < 0.29 && sz > 2.9 && sz < 5.65) y = sz < 3.3 ? H + 0.42 : 0.46 + (H - 0.04) * ((5.65 - sz) / 2.35);
        return y;
    }
    // caixote com a mureta
    if (Math.abs(x - BOX.x) < 2.7 && Math.abs(z - BOX.z) < 1.4) {
        const d = z - BOX.z;
        return d > 1.06 ? 0.74 : Math.abs(x - BOX.x) < 2.6 && Math.abs(d) < 1.1 ? 0.36 : y;
    }
    // pirâmide
    const px = Math.abs(x - PYRAMID.x);
    const pz = Math.abs(z - PYRAMID.z);
    if (px < 2.9 && pz < 2.9) return px < 1.2 && pz < 0.25 ? 0.96 : 0.64 - 0.61 * Math.max(0, (Math.max(px, pz) - 1.34) / 1.56);
    // rampa curva da ponta
    if (z > toZ(318)) {
        if (!rim) {
            const curve = spline(SKATE.slice(QUARTER.from, QUARTER.to));
            rim = Array.from({ length: 121 }, (_, k) => {
                const p = curve.getPointAt(k / 120);
                const t = curve.getTangentAt(k / 120);
                return [p.x, p.z, t.x, t.z];
            });
        }
        let best = 9;
        let at = -1;
        for (let k = 0; k <= 120; k++) {
            const d = (x - rim[k][0]) ** 2 + (z - rim[k][1]) ** 2;
            if (d < best) {
                best = d;
                at = k;
            }
        }
        if (at > 0 && at < 120) {
            const [cx, cz, tx, tz] = rim[at];
            const off = (x - cx) * tz - (z - cz) * tx;
            const { R, full } = QUARTER;
            const k = QUARTER.fade(at / 120);
            if (off > 0 && off < 1.12) return 0.035 + QUARTER.H * k;
            const s = (1.1 + R * Math.sin(full) - off) / R;
            if (off >= 1.12 && s > 0) return 0.035 + R * (1 - Math.sqrt(Math.max(0, 1 - s * s))) * k;
        }
    }
    return y;
}
PLATFORMS[0].relief = skateY;

export const inSkatepark = (x, z) => x > toX(577) && x < toX(614.5) && z > toZ(312) && z < toZ(380.5);
/** Parede em curva (bowl e rampa da ponta), que se sobe rodando; o resto é degrau. */
export function smoothWall(x, z) {
    if (!inSkatepark(x, z)) return false;
    const bx = x - BOWL.x, bz = z - BOWL.z;
    const r = Math.hypot(bx, bz);
    if (r < 16) return r < lipR(Math.atan2(bz, bx)) + 0.02;
    const y = skateY(x, z);
    return y > 0.04 && y < QUARTER.H - 0.02 && Math.min(Math.abs(x - STAIR.x) - 7.8, Math.abs(z - STAIR.z) - 6) > 0 &&
        Math.hypot(x - FAN.x, z - FAN.z) > 5.8 && (Math.abs(x - BOX.x) > 2.7 || Math.abs(z - BOX.z) > 1.4) &&
        (Math.abs(x - PYRAMID.x) > 2.9 || Math.abs(z - PYRAMID.z) > 2.9);
}

function skatepark(site) {
    const { ground, batch, quality } = site;
    const low = quality.id === 'low';
    const cs = BOWL.x + S0;
    const cn = BOWL.z + N0;
    const cx = toX(cs);
    const cz = toZ(cn);
    const F = BOWL.floor;
    const T = BOWL.T;
    const seg = low ? 72 : 144;
    const at = (a, r, y) => [cx + Math.cos(a) * r, Y + y, cz + Math.sin(a) * r];
    const top = wallTop;
    const foot = wallFoot;
    const parts = [];
    // guarda-corpo barra o corpo; o resto se sobe
    const bar = (points) => points.slice(1).forEach(([x, , z], i) => {
        const [px, , pz] = points[i];
        const n = Math.ceil(Math.hypot(x - px, z - pz) / 0.25);
        for (let k = 0; k < n; k++) site.solids.push({ x: px + ((x - px) * k) / n, z: pz + ((z - pz) * k) / n, r: 0.06 });
    });

    // piso escuro, parede em arco, passeio da borda e muro externo branco
    parts.push(surf(P.geo(up(sheet((u, v) => at(u * 6.28319, foot(u * 6.28319) * Math.max(0.002, v), F), seg, 5, true)), 0x74777b), 0.52));
    parts.push(P.geo(sheet((u, v) => {
        const a = (1 - u) * 6.28319;
        const H = lipH(a) - F;
        const phi = top(a) * Math.min(1, v / 0.86);
        const arc = T * (1 - Math.cos(top(a)));
        const y = v < 0.86 ? T * (1 - Math.cos(phi)) : arc + (H - arc) * ((v - 0.86) / 0.14);
        return at(a, foot(a) + T * Math.sin(phi), F + y);
    }, seg, low ? 9 : 16, true), CONCRETE));
    const edge = (a) => lipR(a) + 1.5;
    parts.push(P.geo(up(sheet((u, v) => at(u * 6.28319, lipR(u * 6.28319) + 0.34 + v * 1.16, lipH(u * 6.28319)), seg, 1, true)), 0xbab6ad));
    parts.push(P.geo(sheet((u, v) => at(u * 6.28319, edge(u * 6.28319), lipH(u * 6.28319) * v - 0.02 * (1 - v)), seg, 2, true), 0xe9e6dd));
    // borda: pedras claras com a pastilha azul logo abaixo
    parts.push(surf(P.geo(up(sheet((u, v) => at(u * 6.28319, lipR(u * 6.28319) - 0.035 + v * 0.4, lipH(u * 6.28319) + 0.035), seg, 1, true)), 0xcfcdc6), 0.5));
    parts.push(surf(P.geo(sheet((u, v) => at((1 - u) * 6.28319, lipR((1 - u) * 6.28319) - 0.035, lipH((1 - u) * 6.28319) + 0.035 - v * 0.05), seg, 1, true), 0xc6c3bb), 0.5));
    parts.push(surf(P.geo(sheet((u, v) => at((1 - u) * 6.28319, lipR((1 - u) * 6.28319) - 0.012, lipH((1 - u) * 6.28319) - 0.2 + v * 0.19), seg, 1, true), TILE), 0.25));
    for (let k = 0; k < 84; k++) {
        const a = (k / 84) * 6.28319;
        const [x, y, z] = at(a, lipR(a) + 0.16, lipH(a) + 0.037);
        parts.push(P.box(0.36, 0.004, 0.018, x, y, z, 0x8f8c83, -a));
    }
    // vulcão com a mesa redonda e o emblema escuro
    const vx = CONE.x;
    const vz = CONE.z;
    const slope = coneY;
    parts.push(P.geo(up(sheet((u, v) => {
        const a = u * 6.28319;
        const d = Math.max(0.01, v * 4) * (1 + 0.07 * Math.cos(2 * a + 1) * v);
        return [vx + Math.cos(a) * d, Y + F + 0.012 + slope(v * 4), vz + Math.sin(a) * d];
    }, low ? 36 : 64, low ? 10 : 18, true)), 0xb7b3a8));
    const badge = (r0, r1, c) => surf(P.geo(new THREE.RingGeometry(r0, r1, 36).rotateX(-Math.PI / 2).translate(vx, Y + F + 1.372, vz), c), 0.6);
    parts.push(badge(0.74, 0.86, 0x3a4048), badge(0, 0.6, 0x3a4048),
        surf(P.geo(new THREE.CircleGeometry(0.17, 20).rotateX(-Math.PI / 2).translate(cx + 5.2, Y + F + 0.014, cz - 3), 0xa9adae), 0.4, 0.6));

    // ---------- street ----------
    const apron = SKATE.filter(([s, n]) => n > 306);
    const bowl = Array.from({ length: 72 }, (_, k) => {
        const a = (k / 72) * 6.28319;
        const r = lipR(a) + 1.45;
        return [cs + Math.cos(a) * r, cn + Math.sin(a) * r];
    });
    ground.add(plate(apron, 0.03, [bowl]), S.plaster, FLOOR);
    const g0 = (s, y, n) => [toX(s), Y + y, toZ(n)];

    // patamar alto com a escada de degraus vermelhos entre dois caixotes, e rampa ao lado
    {
        const { x, z, H } = STAIR;
        parts.push(P.box(10.4, H, 6.4, x, Y + H / 2, z, CONCRETE));
        for (let k = 0; k < 6; k++) {
            const y = H - (k + 1) * 0.16;
            const zz = z + 3.2 + k * 0.4;
            if (k < 5) parts.push(P.box(3.6, y, 0.4, x + 0.6, Y + y / 2, zz + 0.2, 0xe7e4db));
            parts.push(surf(P.box(3.6, 0.155, 0.02, x + 0.6, Y + y + 0.08, zz + 0.008, RISER), 0.55));
        }
        for (const sx of [-1, 1]) {
            const px = x + 0.6 + sx * 2.1;
            const wedge = new THREE.Shape([[0, 0], [0, H + 0.42], [0.4, H + 0.42], [2.75, 0.46], [2.75, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
            const g = new THREE.ExtrudeGeometry(wedge, { depth: 0.55, bevelEnabled: false }).translate(0, 0, -0.275).rotateY(-Math.PI / 2).translate(px, Y, z + 2.9);
            parts.push(P.geo(g, 0xbbb9b0));
            const len = Math.hypot(2.35, H - 0.04);
            parts.push(surf(P.box(0.58, 0.04, len, px, Y + (H + 0.42 + 0.46) / 2 + 0.01, z + 2.9 + 1.575, TILE, 0, Math.atan2(H - 0.04, 2.35)), 0.3));
        }
        parts.push(...grind(...RAILS[0], 0xe4e6e5));
        // planos inclinados de cada lado do patamar
        const bank = (w, bx, bz, ry) => {
            const s = new THREE.Shape([[0, H], [2.6, 0], [0, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
            return P.geo(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(ry).translate(bx, Y, bz), 0xb6b2a7);
        };
        parts.push(bank(3, x - 3.7, z + 3.2, -Math.PI / 2), bank(6.4, x + 5.2, z, 0));
        parts.push(...ledge(4.6, 0.42, 0.6, x - 1.4, Y + H, z - 1.6));
    }
    // leque: tronco de cone com a mesa e o caixote curvo por cima
    {
        const { x, z, h } = FAN;
        parts.push(P.geo(up(sheet((u, v) => {
            const a = u * 6.28319;
            const r = Math.max(0.01, v < 0.5 ? v * 2 * 3.1 : 3.1 + (v - 0.5) * 2 * 2.7);
            return [x + Math.cos(a) * r, Y + fanY(r), z + Math.sin(a) * r];
        }, 64, 14, true)), 0xbab5ab));
        const arc = (r0, r1, y0, y1, c, rough) => {
            const s = new THREE.Shape();
            s.absarc(0, 0, r1, 0.3, 2.6, false);
            s.absarc(0, 0, r0, 2.6, 0.3, true);
            s.closePath();
            return surf(P.geo(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2).translate(x, Y + y0, z), c), rough);
        };
        parts.push(arc(2.15, 2.7, h, h + 0.4, 0xbbb9b0, 0.8), arc(2.13, 2.72, h + 0.4, h + 0.445, TILE, 0.3));
        parts.push(...grind(...RAILS[1]));
    }
    // rampa curva que fecha a ponta da pista, com o passeio e o guarda-corpo em cima
    {
        const curve = spline(SKATE.slice(QUARTER.from, QUARTER.to));
        const p = new THREE.Vector3();
        const t = new THREE.Vector3();
        const { H, R, full, fade } = QUARTER;
        const pt = (u, off, y) => {
            curve.getPointAt(u, p);
            curve.getTangentAt(u, t);
            return [p.x + t.z * off, Y + y, p.z - t.x * off];
        };
        const n = low ? 40 : 84;
        parts.push(P.geo(up(sheet((u, v) => {
            const phi = full * v;
            return pt(u, 1.1 + R * Math.sin(full) - R * Math.sin(phi), 0.035 + R * (1 - Math.cos(phi)) * fade(u));
        }, n, 9)), CONCRETE));
        parts.push(P.geo(up(sheet((u, v) => pt(u, 1.12 - v * 1.12, 0.035 + H * fade(u)), n, 1)), 0xbcb9af));
        const wall = sheet((u, v) => pt(u, 0, H * fade(u) * v), n, 1);
        parts.push(P.geo(wall, 0xe9e6dd), P.geo(flip(wall.clone()), 0xe9e6dd));
        parts.push(surf(P.geo(up(sheet((u, v) => pt(u, 1.18 - v * 0.2, 0.06 + H * fade(u)), n, 1)), TILE), 0.3));
        const rail = [];
        for (let k = 1; k < 34; k++) rail.push(pt(k / 34, 0.12, H * fade(k / 34)));
        parts.push(...railing(rail));
        bar(rail);
    }
    // caixote baixo encostado num pedaço de mureta santista, como na pista de verdade
    {
        const { x, z } = BOX;
        parts.push(...ledge(5.2, 0.36, 2.2, x, Y, z));
        const s = new THREE.Shape([[-2.6, 0], [2.6, 0], [2.6, 0.62], [-2.6, 0.62]].map(([a, b]) => new THREE.Vector2(a, b)));
        for (let k = 0; k < 9; k++) {
            const h = new THREE.Path();
            h.absarc(-2.12 + k * 0.53, 0.3, 0.18, 0, 6.2832, false);
            s.holes.push(h);
        }
        parts.push(P.geo(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 9 }).translate(x, Y + 0.02, z + 1.12), 0xc9c2b2),
            P.box(5.4, 0.1, 0.32, x, Y + 0.69, z + 1.22, 0xd3ccbd));
        for (const k of [-2.6, 0, 2.6]) parts.push(P.box(0.3, 0.72, 0.28, x + k, Y + 0.36, z + 1.22, 0xc4bdad));
    }
    // pirâmide central e corrimão de chão
    {
        const { x, z } = PYRAMID;
        const g = new THREE.CylinderGeometry(1.9, 4.1, 0.62, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
        g.computeVertexNormals();
        g.setIndex([...Array(g.attributes.position.count).keys()]);
        parts.push(P.geo(g.translate(x, Y + 0.33, z), 0xb6b2a7), ...ledge(2.4, 0.32, 0.5, x, Y + 0.64, z));
        parts.push(...grind(...RAILS[2]));
    }
    // piso com as manchas pigmentadas em terracota
    ground.add([plate(ring(596.5, 345.8, 5.4, 2.0, 30, 0.2), 0.042), plate(ring(606.5, 365.2, 2.6, 4.4, 30, 0.3), 0.042)], S.plaster, 0xa9806c);

    // guarda-corpo na metade do passeio do bowl que dá para a rua do parque
    const deck = [];
    for (let k = 0; k <= 22; k++) {
        const a = 1.95 + (k / 22) * 2.4;
        deck.push(at(a, edge(a) - 0.12, lipH(a)));
    }
    parts.push(...railing(deck));
    bar(deck);
    // oito postes de LED em volta da pista
    for (const [s, n] of [[579, 322], [612.5, 322], [576.6, 340], [615.4, 340], [576.7, 358], [614.4, 358], [583, 378.5], [606, 377]]) {
        const x = toX(s);
        const z = toZ(n);
        const face = Math.atan2(cx - x, toZ(343) - z);
        parts.push(steel(P.cyl(0.075, 0.13, 12, x, Y + 6, z, 0xb9bfc2, 10), 0.45), P.cyl(0.24, 0.28, 0.4, x, Y + 0.2, z, 0xbdb9ae, 12), steel(place(P.box(1.9, 0.09, 0.09, 0, 0, 0, 0xb9bfc2), x, Y + 11.9, z, face), 0.45));
        for (const k of [-0.75, -0.25, 0.25, 0.75]) {
            parts.push(place(P.box(0.4, 0.3, 0.12, k, 0, 0.1, DARK, 0, 0.7), x, Y + 12.05, z, face), place(lit(P.box(0.34, 0.24, 0.02, k, -0.045, 0.157, 0xf6fbff, 0, 0.7), 14), x, Y + 12.05, z, face));
        }
        batch.halos.push({ x, y: Y + 12, z: unwarpZ(x, z), s: 3 });
        site.solids.push({ x, z, r: 0.28 });
    }
    batch.add(dressed(parts, 0.35), new THREE.Matrix4(), { real: true, ghost: true });
}

function flip(g) {
    const i = g.index.array;
    for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
    const n = g.attributes.normal;
    for (let k = 0; k < n.array.length; k++) n.array[k] = -n.array[k];
    return g;
}

/** Centro de treinamento ao lado do bowl: laje fina em balanço sobre pilares amarelos inclinados. */
function pavilion(site) {
    const { ground, batch } = site;
    const f = frame(toX(600.9), toZ(292.2), -0.161);
    const W = 16.3;
    const D = 33;
    const B = 1.05;
    ground.add(f.ground(boxGeo(W, B, D, 0, B / 2, 0, 3)), S.concrete, 0xcdc8bc, true);
    const parts = [
        P.box(W + 2.6, 0.5, D + 2.2, 0, B + 4.15, 0, 0xf1efe9), P.box(W + 2.2, 0.06, D + 1.8, 0, B + 3.87, 0, 0xe2dfd6),
        P.box(10.6, 3.86, 23, 1.2, B + 1.93, -2.6, 0x3c4247), P.box(0.24, 3.86, 23.04, -4.16, B + 1.93, -2.6, YELLOW)
    ];
    for (const [x, z, w, ry] of [[6.52, -2.6, 22, Math.PI / 2], [1.2, 8.92, 9.8, 0], [1.2, -14.12, 9.8, Math.PI]]) {
        const n = Math.round(w / 1.55);
        for (let k = 0; k < n; k++) {
            const o = ((k + 0.5) / n - 0.5) * w;
            const g = lit(P.box(w / n - 0.07, 3.2, 0.03, o, 0, 0.02, 0x2b3a42), 2.2, 0.05);
            parts.push(place(g, x, B + 1.9, z, ry), place(steel(P.box(0.06, 3.3, 0.09, o - w / n / 2, 0, 0.03, 0x202427), 0.45), x, B + 1.9, z, ry));
        }
        parts.push(place(steel(P.box(w, 0.07, 0.09, 0, 0.55, 0.035, 0x202427), 0.45), x, B + 1.9, z, ry));
    }
    // pilares em V, dois a dois
    for (let k = 0; k < 6; k++) {
        const z = -14.6 + k * 5.84;
        for (const sx of [-1, 1]) {
            for (const lean of [-0.55, 0.55]) {
                const a = new THREE.Vector3(sx * 7.5, B, z);
                const b = new THREE.Vector3(sx * (7.5 + 0.7), B + 3.95, z + lean);
                const len = a.distanceTo(b);
                const g = P.cyl(0.13, 0.15, len, 0, 0, 0, YELLOW, 12);
                g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
                parts.push(surf(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), 0.45));
                if (k > 0 && k < 5) break;
            }
        }
    }
    // luminárias da laje, escada para a pista e rampa lateral
    for (let k = 0; k < 7; k++) parts.push(lit(P.box(0.14, 0.03, 1.5, -6.2, B + 3.83, -13.5 + k * 4.4, 0xffffff), 6), lit(P.box(0.14, 0.03, 1.5, 7.4, B + 3.83, -13.5 + k * 4.4, 0xffffff), 6));
    for (let k = 0; k < 6; k++) parts.push(P.box(5, B - (k + 1) * 0.15, 0.36, -4.4, (B - (k + 1) * 0.15) / 2, D / 2 + 0.18 + k * 0.36, 0xd9d5ca));
    const ramp = new THREE.Shape([[0, 0], [13, 0], [0, B]].map(([a, b]) => new THREE.Vector2(a, b)));
    parts.push(P.geo(new THREE.ExtrudeGeometry(ramp, { depth: 1.7, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(W / 2 + 1.75, 0, -2), 0xcdc8bc));
    const L = [];
    for (let k = 0; k <= 8; k++) L.push([W / 2 + 1.7, B * (1 - k / 8), -2 + k * 1.62]);
    parts.push(...railing(L), ...railing([[-W / 2 + 0.1, B, -16], [-W / 2 + 0.1, B, -8], [-W / 2 + 0.1, B, 0], [-W / 2 + 0.1, B, 8], [-W / 2 + 0.1, B, 16.2]]),
        ...railing([[-1.6, B, 16.3], [2, B, 16.3], [5, B, 16.3], [8, B, 16.3]]));
    const name = batch.sign(512, 72, 7.2, 1.01, (g, w, h) => {
        g.fillStyle = '#eaa51a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#23282c';
        g.font = 'bold 40px Arial, sans-serif';
        g.fillText('SANTOS SKATEPARK CHORÃO', w / 2, h / 2 + 2, w - 24);
    }, { glow: 1.6, key: 'emissario:skatepark' });
    parts.push(name.rotateY(-Math.PI / 2).translate(-4.3, B + 2.9, -2.6));
    batch.add(dressed(parts, 0.7), f.m, { real: true });
    for (let k = -1; k <= 1; k++) site.blockers.push({ ...f.point(0, k * 9.5), r: 8.6 });
}

function pumpTrack(site) {
    const { ground, batch } = site;
    const c = [PUMP.reduce((a, p) => a + p[0], 0) / PUMP.length, PUMP.reduce((a, p) => a + p[1], 0) / PUMP.length];
    const inset = PUMP.map(([s, n]) => {
        const d = Math.hypot(s - c[0], n - c[1]);
        return [s + ((c[0] - s) / d) * 2.3, n + ((c[1] - n) / d) * 2.3];
    });
    const curve = spline(inset, true);
    const L = curve.getLength();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const t2 = new THREE.Vector3();
    const n = Math.round(L / 0.42);
    // ondulações a cada 4,2 m nas retas; nas curvas a pista sobe por fora (até 0,9 m)
    const turn = (u) => {
        curve.getTangentAt((u + 1 - 1.6 / L) % 1, t);
        curve.getTangentAt((u + 1.6 / L) % 1, t2);
        return Math.min(1, Math.abs(t.x * t2.z - t.z * t2.x) / 0.75);
    };
    const waves = Math.round(L / 4.2);
    const height = (u, o) => {
        const k = turn(u);
        return 0.14 + (1 - k) * 0.24 * (1 - Math.cos(u * waves * 6.28319)) + k * 0.5 * Math.max(0, o + 0.35) ** 1.6;
    };
    // lado de fora da curva fechada: sinal da área do contorno
    const out = Math.sign(inset.reduce((a, q, i) => {
        const w = inset[(i + 1) % inset.length];
        return a + q[0] * w[1] - w[0] * q[1];
    }, 0));
    const pt = (u, off, y) => {
        curve.getPointAt(u % 1, p);
        curve.getTangentAt(u % 1, t);
        return [p.x + t.z * off * out, Y + y, p.z - t.x * off * out];
    };
    const track = up(sheet((u, v) => pt(u, (v - 0.5) * 2.3, height(u, (v - 0.5) * 2)), n, 8, true));
    ground.add(real(applyWorldUV(track, 3)), S.asphalt, 0x9a9c9c, true);
    for (const sd of [-1, 1]) {
        ground.add(real(applyWorldUV(up(sheet((u, v) => pt(u, sd * (1.15 + v * (0.35 + height(u, sd) * 1.3)), height(u, sd) * (1 - v) + 0.01), n, 2, true)), 4)), S.grass);
        batch.add([surf(P.geo(up(sheet((u, v) => pt(u, sd * (1.02 + v * 0.07), height(u, sd * 0.92) + 0.012), n, 1, true)), WHITE), 0.7)], new THREE.Matrix4(), { real: true, cast: false });
    }
}

function court(site) {
    const { ground, batch, root } = site;
    const f = frame(toX(612.2), toZ(187.9), -0.17);
    ground.add(f.ground(boxGeo(14.8, 0.06, 18.4, 0, 0.03, 0, 3)), S.plaster, 0xd9ab22);
    ground.add(f.ground(boxGeo(12.6, 0.065, 16.2, 0, 0.0325, 0, 3)), S.plaster, 0x3277b8);
    ground.add([f.ground(boxGeo(4.9, 0.07, 5.8, 0, 0.035, -5.2, 3)), f.ground(boxGeo(4.9, 0.07, 5.8, 0, 0.035, 5.2, 3))], S.plaster, 0x9aa3ad);
    const line = (w, d, x, z) => P.box(w, 0.006, d, x, 0.075, z, 0xf4f4ef);
    const parts = [line(12.6, 0.05, 0, -8.08), line(12.6, 0.05, 0, 8.08), line(0.05, 16.2, -6.28, 0), line(0.05, 16.2, 6.28, 0), line(12.6, 0.05, 0, 0)];
    for (const sz of [-1, 1]) {
        parts.push(line(4.9, 0.05, 0, sz * 2.3), line(0.05, 5.8, -2.45, sz * 5.2), line(0.05, 5.8, 2.45, sz * 5.2));
        parts.push(surf(P.geo(new THREE.RingGeometry(5.7, 5.75, 40, 1, 0.12, Math.PI - 0.24).rotateX(-Math.PI / 2).rotateY(sz < 0 ? Math.PI : 0).translate(0, 0.077, sz * 7), 0xf4f4ef), 0.7));
        parts.push(steel(P.cyl(0.08, 0.1, 3.4, 0, 1.7, sz * 9, 0x3b4247, 10), 0.5), steel(P.tube([[0, 3.2, sz * 9], [0, 3.6, sz * 8.4], [0, 3.35, sz * 7.7]], 0.05, 0x3b4247), 0.5));
        const board = [glass(P.box(1.8, 1.05, 0.03, 0, 3.4, 0, 0xc4d6da)), P.box(1.86, 0.05, 0.05, 0, 3.93, 0, WHITE), P.box(1.86, 0.05, 0.05, 0, 2.87, 0, WHITE), P.box(0.05, 1.1, 0.05, -0.92, 3.4, 0, WHITE), P.box(0.05, 1.1, 0.05, 0.92, 3.4, 0, WHITE),
            P.box(0.6, 0.04, 0.04, 0, 3.52, 0.02, 0xc8361f), P.box(0.6, 0.04, 0.04, 0, 3.1, 0.02, 0xc8361f),
            steel(P.geo(new THREE.TorusGeometry(0.225, 0.014, 7, 24).rotateX(Math.PI / 2).translate(0, 3.05, 0.4), 0xd9511f), 0.4)];
        for (let k = 0; k < 10; k++) {
            const a = (k / 10) * 6.283;
            board.push(cloth(P.tube([[Math.cos(a) * 0.225, 3.04, 0.4 + Math.sin(a) * 0.225], [Math.cos(a + 0.35) * 0.15, 2.82, 0.4 + Math.sin(a + 0.35) * 0.15], [Math.cos(a + 0.2) * 0.13, 2.62, 0.4 + Math.sin(a + 0.2) * 0.13]], 0.006, 0xf2f2ee, 3)));
        }
        parts.push(...board.map((g) => place(g, 0, 0, sz * 7.7, sz > 0 ? Math.PI : 0)));
        site.solids.push({ ...f.point(0, sz * 9), r: 0.2 });
    }
    // alambrado verde de 3 m, aberto nos cantos do lado da praça
    const net = batch.kit.netMat.clone();
    net.map = net.map.clone();
    net.map.repeat.set(1, 1);
    net.map.needsUpdate = true;
    net.color.set(0x2c4a3c);
    const pos = [];
    const uv = [];
    const run = (ax, az, bx, bz) => {
        const len = Math.hypot(bx - ax, bz - az);
        const m = Math.round(len / 2.6);
        for (let k = 0; k <= m; k++) {
            const x = ax + ((bx - ax) * k) / m;
            const z = az + ((bz - az) * k) / m;
            parts.push(steel(P.cyl(0.035, 0.035, 3.1, x, 1.55, z, 0x24443a, 7), 0.5));
            site.solids.push({ ...f.point(x, z), r: 0.5 });
            if (k < m) site.solids.push({ ...f.point(x + ((bx - ax) * 0.5) / m, z + ((bz - az) * 0.5) / m), r: 0.6 });
        }
        for (const y of [3.05, 1.55, 0.1]) parts.push(steel(P.tube([[ax, y, az], [(ax + bx) / 2, y, (az + bz) / 2], [bx, y, bz]], 0.02, 0x24443a, 5), 0.5));
        const q = [[ax, 0.1, az, 0, 0], [bx, 0.1, bz, len * 5, 0], [bx, 3.05, bz, len * 5, 14.7], [ax, 3.05, az, 0, 14.7]];
        for (const i of [0, 1, 2, 0, 2, 3]) {
            pos.push(q[i][0], q[i][1], q[i][2]);
            uv.push(q[i][3], q[i][4]);
        }
    };
    run(-7.4, -9.2, 7.4, -9.2);
    run(-7.4, 9.2, 4.2, 9.2);
    run(-7.4, -9.2, -7.4, 9.2);
    run(7.4, -6.4, 7.4, 9.2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, net);
    mesh.name = 'alambrado';
    mesh.applyMatrix4(f.m);
    root.add(mesh);
    batch.add(dressed(parts, 0.3), f.m, { real: true });
}

/** Espaço Kids: piso emborrachado, árvores de corda, morro de escalada, prédios tortos e balanços. */
function playground(site) {
    const { ground, batch } = site;
    const cs = 650.5;
    const cn = 173.5;
    const area = [[645, 160], [649, 157.6], [655.5, 159.4], [656.8, 166], [656.6, 184], [655, 190.5], [648.5, 192], [645.4, 189], [646.4, 180], [646.2, 168]];
    const smooth = spline(area, true).getPoints(60).slice(0, 60).map((p) => [p.x + S0, p.z + N0]);
    ground.add(plate(smooth, 0.03), S.plaster, 0x3f5d50);
    const spot = (s, n, r, c, y = 0.036) => ground.add(plate(ring(s, n, r, r, 32), y), S.plaster, c);
    spot(650.4, 163.8, 3.5, 0xa14f35);
    spot(650.4, 163.8, 2.1, 0x2f86a3, 0.042);
    spot(653.6, 172.5, 2.2, 0x6d8c92);
    spot(649.2, 181.5, 3, 0x8aa63a);
    spot(652.6, 187.3, 2.4, 0xb4552f);
    spot(648.4, 172.4, 1.3, 0xd7a336);
    const parts = [];
    const o = (s, n) => [toX(s), toZ(n)];

    // três árvores de concreto com copa em trevo e cordas
    const rnd = seeded(81);
    for (const [s, n, h, r] of [[649.4, 163, 3.3, 0.95], [651.9, 164.6, 2.8, 0.8], [650.6, 166, 3.6, 0.72]]) {
        const [x, z] = o(s, n);
        parts.push(surf(P.cyl(0.24, 0.28, h, x, Y + h / 2, z, 0x4a2718, 20), 0.35));
        for (let k = 0; k < 4; k++) {
            const a = k * 1.571 + s;
            const lx = x + Math.cos(a) * r * 0.72;
            const lz = z + Math.sin(a) * r * 0.72;
            parts.push(P.cyl(r * 0.72, r * 0.72, 0.36, lx, Y + h, lz, 0x8d9a26, 24), P.cyl(r * 0.66, r * 0.72, 0.04, lx, Y + h + 0.2, lz, 0xc2cf33, 24));
            const kx = x + Math.cos(a) * r * 1.1;
            const kz = z + Math.sin(a) * r * 1.1;
            parts.push(cloth(P.tube([[kx, Y + h - 0.15, kz], [kx + rnd() * 0.05, Y + h * 0.5, kz], [kx + (rnd() - 0.5) * 0.12, Y + 0.25, kz]], 0.018, 0xc47a2c, 5)));
            for (let j = 0; j < 3; j++) parts.push(P.sphere(0.05, kx, Y + 0.6 + j * 0.55, kz, 0xc8402a, 1, 1.1, 1, 8, 6));
        }
        site.solids.push({ x, z, r: 0.45 });
    }
    // escorregadores curvos
    const slide = (s, n, ry, c) => {
        const [x, z] = o(s, n);
        const prof = (v) => [v * 2.4, 1.25 * (1 - v) ** 1.35 + 0.16];
        const g = sheet((u, v) => {
            const [d, y] = prof(v);
            const w = (u - 0.5) * 2;
            return [w * 0.33, y + 0.17 * Math.abs(w) ** 5, d];
        }, 10, 14);
        parts.push(place(surf(P.geo(up(g), c), 0.3), x, Y, z, ry), place(surf(P.geo(flip(up(g.clone())).translate(0, -0.03, 0), c), 0.35), x, Y, z, ry));
        for (const sx of [-0.36, 0.36]) {
            const e = [0, 0.25, 0.5, 0.75, 1].map((v) => [sx, prof(v)[1] + 0.19, prof(v)[0]]);
            parts.push(place(surf(P.tube(e, 0.035, c, 7), 0.3), x, Y, z, ry));
        }
        parts.push(place(P.box(0.8, 1.3, 0.8, 0, 0.65, -0.4, 0x8f3f2a), x, Y, z, ry));
        for (let k = 0; k < 4; k++) parts.push(place(P.box(0.7, 0.3 * (k + 1), 0.24, 0, 0.15 * (k + 1), -1.66 + k * 0.24, 0xa14f35), x, Y, z, ry));
        const end = new THREE.Vector3(0, 0, 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        site.solids.push({ x: x + end.x, z: z + end.z, r: 1.2 });
    };
    slide(647.9, 166.4, -0.9, 0xd6401f);
    slide(653, 167.8, 0.7, 0xe58a1b);
    // morro verde de escalada
    {
        const [x, z] = o(653.2, 178);
        parts.push(cloth(P.geo(up(sheet((u, v) => {
            const a = u * 6.28319;
            const d = Math.max(0.004, v);
            return [x + Math.cos(a) * d * 2.5, Y + 0.02 + 1.35 * (1 - d * d) ** 1.3, z + Math.sin(a) * d * 3.3];
        }, 40, 12, true)), 0x2f5c3c)));
        const c = [0xd6401f, 0xe8b52a, 0x2f86c4, 0xf0f0ea, 0xe06d1a];
        for (let k = 0; k < 34; k++) {
            const a = rnd() * 6.283;
            const d = 0.35 + rnd() * 0.5;
            parts.push(P.sphere(0.065, x + Math.cos(a) * d * 2.5, Y + 0.05 + 1.35 * (1 - d * d) ** 1.3, z + Math.sin(a) * d * 3.3, rnd.pick(c), 1.3, 0.8, 1, 7, 5));
        }
        site.solids.push({ x, z, r: 2.4 });
    }
    // fita amarela contínua: morros, prédios tortos, navio e farol
    {
        const wave = (x0, w, h, n = 12) => Array.from({ length: n }, (_, k) => [x0 + (w * (k + 0.5)) / n, 0.12 + h * Math.sin((Math.PI * (k + 0.5)) / n)]);
        const box = (x0, w, h, lean) => [[x0, 0.12], [x0 + lean, h], [x0 + w + lean, h], [x0 + w, 0.12]];
        const skyline = [[-0.3, 0.12], ...wave(0, 2.3, 0.75), ...wave(2.3, 1.9, 0.55), [4.35, 0.12], ...box(4.7, 0.95, 2.9, 0.24), [6, 0.12], ...box(6.05, 0.85, 2.5, -0.16), [7.3, 0.12],
            [7.5, 0.7], [8.3, 0.7], [8.35, 1.4], [9.2, 1.4], [9.25, 0.7], [10.4, 0.7], [10.7, 0.12], ...wave(10.8, 2.1, 0.62), [13.1, 0.12], [13.3, 0.12], [13.55, 2.3], [14.15, 2.3], [14.4, 0.12], [14.9, 0.12]];
        const [x, z] = o(648.2, 187.6);
        const ry = 1.42;
        parts.push(place(surf(P.geo(band(skyline, 0.26, 0.95), YELLOW), 0.6), x, Y, z, ry));
        for (let k = 0; k <= 14; k++) site.solids.push({ x: x + Math.cos(ry) * k, z: z - Math.sin(ry) * k, r: 0.6 });
    }
    // balanços de estrutura inclinada, com placas vermelhas
    for (const [s, n, seat] of [[651.6, 181.4, 0], [651.6, 185, 1]]) {
        const [x, z] = o(s, n);
        const bits = [steel(P.box(2.7, 0.09, 0.09, 0, 2.4, 0, 0xb6bcbf), 0.4)];
        for (const sx of [-1.35, 1.35]) {
            for (const sz of [-1, 1]) bits.push(steel(P.tube([[sx, 2.45, sz * 0.06], [sx * 1.06, 1.2, sz * 0.52], [sx * 1.12, 0, sz * 0.98]], 0.055, 0xb6bcbf, 8), 0.4));
            bits.push(P.box(0.14, 0.42, 0.34, sx, 2.3, 0, 0xc93325));
        }
        if (seat) {
            for (const k of [-0.55, 0.55]) {
                for (const d of [-0.2, 0.2]) bits.push(steel(P.cyl(0.008, 0.008, 1.85, k + d, 1.48, 0, 0x8d9396, 4), 0.4));
                bits.push(P.box(0.46, 0.05, 0.2, k, 0.55, 0, k < 0 ? 0x2a2d31 : 0xc93325));
            }
        } else {
            bits.push(P.geo(new THREE.TorusGeometry(0.55, 0.06, 8, 26).rotateX(Math.PI / 2).translate(0, 0.55, 0), 0x2456a6), cloth(P.cyl(0.53, 0.53, 0.02, 0, 0.54, 0, 0x2f3a48, 20)));
            for (const a of [0.7, 2.4, 3.9, 5.5]) bits.push(cloth(P.tube([[Math.cos(a) * 0.55, 0.56, Math.sin(a) * 0.55], [Math.cos(a) * 0.6, 1.4, Math.sin(a) * 0.25], [Math.sign(Math.cos(a)) * 0.95, 2.38, 0]], 0.012, 0xc93325, 4)));
        }
        parts.push(...bits.map((g) => place(g, x, Y, z, 0.12)));
        site.solids.push({ x: x - 1.4, z, r: 0.8 }, { x: x + 1.4, z, r: 0.8 });
    }
    // tartaruga de borracha
    {
        const [x, z] = o(648.6, 176.4);
        const G = 0x2f7a49;
        const t = [P.sphere(0.5, 0, 0.2, 0, G, 1, 0.56, 1.25, 20, 12), P.sphere(0.17, 0, 0.2, 0.82, G, 1, 0.9, 1.25, 14, 10)];
        for (const [a, b] of [[-0.45, 0.48], [0.45, 0.48], [-0.42, -0.5], [0.42, -0.5]]) t.push(P.sphere(0.2, a, 0.08, b, 0x3a8a55, 1.3, 0.45, 0.8, 12, 8));
        for (const [a, b, r] of [[0, 0, 0.2], [0.02, 0.36, 0.14], [0, -0.36, 0.14], [0.26, 0.12, 0.12], [-0.26, 0.12, 0.12]]) t.push(P.sphere(r, a, 0.2 + 0.29 * Math.sqrt(Math.max(0, 1 - (a / 0.5) ** 2 - (b / 0.62) ** 2)) - 0.028, b, 0xb06a2c, 1, 0.24, 1, 10, 6));
        parts.push(...t.map((g) => place(surf(g, 0.85), x, Y, z, 0.8)));
        site.solids.push({ x, z, r: 0.7 });
    }
    batch.add(dressed(parts, 0.3), new THREE.Matrix4(), { real: true });
}

/** Parque das águas: jatos no piso, em anéis, e a moldura amarela SANTOS-SP que chuvisca. */
function waterPark(site) {
    const { ground, batch } = site;
    const f = frame(toX(650), toZ(213));
    for (const [r, c, y] of [[7, 0x3d6a63, 0.03], [6.1, 0x54585a, 0.036], [4.3, 0x7f9f9c, 0.042], [3.8, 0x54585a, 0.048], [2.1, 0xa14f35, 0.054], [1.7, 0x5f6466, 0.06]]) {
        ground.add(plate(ring(650, 213, r, r, 48), y), S.plaster, c);
    }
    const parts = [];
    const jets = [[0, 0, 3.2]];
    for (let k = 0; k < 8; k++) jets.push([Math.cos(k * 0.7854) * 2.9, Math.sin(k * 0.7854) * 2.9, 2.1]);
    for (let k = 0; k < 14; k++) jets.push([Math.cos(k * 0.4488) * 5.2, Math.sin(k * 0.4488) * 5.2, k % 2 ? 1.1 : 1.7]);
    for (const [x, z, h] of jets) {
        parts.push(steel(P.cyl(0.13, 0.13, 0.02, x, 0.07, z, 0xaeb4b6, 16), 0.3), lit(P.geo(new THREE.RingGeometry(0.05, 0.1, 16).rotateX(-Math.PI / 2).translate(x, 0.083, z), 0xb18cff), 9));
        site.streams.push(plume(f, [x, 0.09, z], h, 0.07, { n: 46, r: 0.015, spread: 0.22, mist: 0.35, area: [0.02, 0.02] }));
    }
    batch.add(dressed(parts, 0), f.m, { real: true, cast: false });

    const q = frame(toX(655), toZ(226), Math.PI / 2 - 0.12);
    const W = 4.6;
    const T = 0.72;
    const D = 1.15;
    const bits = [P.box(T, W, D, -W / 2 + T / 2, W / 2, 0, YELLOW), P.box(T, W, D, W / 2 - T / 2, W / 2, 0, YELLOW), P.box(W - 2 * T, T, D, 0, W - T / 2, 0, YELLOW), P.box(W - 2 * T, 0.42, D, 0, 0.21, 0, YELLOW)].map((g) => surf(g, 0.62));
    for (const s of [0, 1]) {
        bits.push(place(batch.sign(256, 56, 2.5, 0.547, (g, w, h) => {
            g.fillStyle = '#eaa51a';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#8d8f8e';
            g.font = '600 43px Arial, sans-serif';
            g.fillText('SANTOS-SP', w / 2 + 2, h / 2 + 4);
            g.fillStyle = '#eceeed';
            g.fillText('SANTOS-SP', w / 2, h / 2 + 1);
        }, { glow: 0.8, key: 'emissario:moldura' }), 0, W - T / 2, s ? -D / 2 - 0.006 : D / 2 + 0.006, s ? Math.PI : 0));
    }
    for (const x of [-1, 0, 1]) {
        bits.push(steel(P.cyl(0.07, 0.04, 0.06, x, W - T - 0.03, 0, 0xc6cbcc, 12), 0.25), lit(P.box(0.5, 0.012, 0.09, x, 0.428, 0.35, 0xff5a3c), 7));
        site.streams.push({ ...arcJet(q, [x, W - T - 0.07, 0], [x, 0.45, 0.02], 0.02, 0.012), vel: [0, -1.2, 0], n: 44, spread: 0.42, mist: 0.6, area: [0.05, 0.05] });
    }
    batch.add(dressed(bits, 0.5), q.m, { real: true });
    for (const x of [-W / 2 + 0.36, W / 2 - 0.36]) site.solids.push({ ...q.point(x, 0), r: 0.6 });
}

/** Arquibancada de degraus brancos voltada para o mar, palco em forma de prancha e a torre dos jurados. */
function stands(site) {
    const { batch } = site;
    const x1 = PLATFORMS[0].x1;
    const f = frame(x1 - 0.9, toZ(322), 0);
    const parts = [];
    const L = 36;
    for (let k = 0; k < 5; k++) parts.push(P.box(0.95, 0.27 * (k + 1), L, -0.5 - k * 0.95, 0.135 * (k + 1), 0, 0xedebe4), P.box(0.05, 0.03, L, -0.05 - k * 0.95, 0.27 * (k + 1) - 0.01, 0, 0xc9c5ba));
    const back = sheet((u, v) => [-4.75 - 8.5 * v, 1.33 * (1 - v) ** 1.5 + 0.01, (0.5 - u) * L * (1 + 0.12 * v)], 12, 8);
    site.ground.add(f.ground(applyWorldUV(up(back), 4)), S.grass);
    for (const sz of [-1, 1]) parts.push(P.box(4.75, 1.33, 0.3, -2.4, 0.66, sz * (L / 2 + 0.14), 0xe6e3da));
    const board = new THREE.Shape();
    board.moveTo(-6, 0);
    board.bezierCurveTo(-5.2, 2.6, 5.2, 2.6, 6, 0);
    board.closePath();
    parts.push(P.geo(new THREE.ExtrudeGeometry(board, { depth: 0.42, bevelEnabled: false, curveSegments: 26 }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(-5.4, 1.12, 2), 0xf4f2ec));
    const edge = [];
    for (let k = 0; k <= 14; k++) edge.push([0.15, 0, -L / 2 + (L * k) / 14]);
    parts.push(...railing(edge));
    // torre dos jurados: três pavimentos bege com o maciço azul ondulado das caixas d'água
    const B = 0x2f6a87;
    const tz = -L / 2 - 7;
    for (const [dx, dz, h] of [[-6.6, -1.7, 9.6], [-7.2, 0.2, 9.9], [-6.6, 2.1, 9.7]]) {
        parts.push(P.cyl(1.55, 1.55, h, dx, h / 2, tz + dz, B, 30), P.cyl(1.62, 1.62, 0.1, dx, h + 0.05, tz + dz, 0x9aa7a8, 30));
    }
    parts.push(P.box(3.4, 9.3, 5.4, -4.2, 4.65, tz + 0.2, 0xa39880), P.box(3.6, 0.14, 5.6, -4.2, 9.37, tz + 0.2, 0xd5cfc1));
    for (let k = 0; k < 3; k++) {
        const y = 1.7 + k * 3.1;
        for (const [z, ry] of [[tz + 2.92, 0], [tz - 2.52, Math.PI]]) {
            parts.push(place(lit(P.box(1.9, 1.15, 0.04, 0, 0, 0, 0x31444d), 2.4, 0.08), -4.1, y, z, ry), place(P.box(2.06, 0.08, 0.12, 0, -0.62, 0.02, 0xe9e6de), -4.1, y, z, ry),
                place(P.box(2.06, 0.06, 0.1, 0, 0.6, 0.02, 0xe9e6de), -4.1, y, z, ry), place(P.box(0.05, 1.15, 0.07, 0, 0, 0.02, 0xe9e6de), -4.1, y, z, ry));
        }
        parts.push(P.box(2.7, 0.18, 6.4, -1.2, 3.1 * (k + 1) - 0.09, tz + 0.2, 0xd9d4c8));
        parts.push(lit(P.box(0.04, 2, 4.6, -2.47, y + 0.05, tz + 0.2, 0x31444d), 2.4, 0.08));
        for (let j = 0; j < 4; j++) parts.push(P.box(0.07, 2.1, 0.07, -2.44, y + 0.05, tz - 2.1 + j * 1.53, 0xe9e6de));
        if (k < 2) parts.push(...railing([[-2.4, 3.1 * (k + 1), tz - 2.9], [0.05, 3.1 * (k + 1), tz - 2.9], [0.05, 3.1 * (k + 1), tz + 0.2], [0.05, 3.1 * (k + 1), tz + 3.3], [-2.4, 3.1 * (k + 1), tz + 3.3]]));
    }
    for (const dz of [-2.8, 3.2]) parts.push(steel(P.box(0.2, 9.2, 0.2, 0.02, 4.6, tz + dz, 0x7d887f), 0.5));
    for (const [dx, dz] of [[-5.2, -1.4], [-3.4, 1.4]]) {
        const dish = new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, 0.9).rotateX(-1.9).translate(dx, 10.3, tz + dz);
        parts.push(P.geo(dish, 0xd4d6d4), P.geo(flip(dish.clone()), 0xc3c6c4), steel(P.cyl(0.03, 0.03, 0.9, dx, 9.8, tz + dz, 0x8d9396, 6), 0.5));
    }
    site.blockers.push({ ...f.point(-5.3, tz + 0.2), r: 3.9 });
    batch.add(dressed(parts, 0.4), f.m, { real: true });
    for (let k = 0; k <= 12; k++) site.solids.push({ ...f.point(-3, -L / 2 + (L * k) / 12), r: 2.4 });
}

/**
 * Museu do Surfe (Ruy Ohtake, jan/2020): caixa de vidro com caixilho preto sob uma testeira
 * clara de altura variável, tubo amarelo em senoide costurando a fachada, piso azul e a
 * prancha-totem de madeira. Contorno do mapa; medidas verticais pelas fotos da Prefeitura.
 */
function museum(site) {
    const { ground, batch } = site;
    const plan = [[637.6, 255.1], [646.2, 266.1], [643.7, 279.9], [631.9, 286.5], [627.7, 281.9], [625.6, 276.6], [628.3, 262.7], [632.7, 259]];
    const c = [635, 271];
    const inset = plan.map(([s, n]) => {
        const d = Math.hypot(s - c[0], n - c[1]);
        return [s + ((c[0] - s) / d) * 1.7, n + ((c[1] - n) / d) * 1.7];
    });
    ground.add(plate(ring(631.5, 271, 13.5, 18.5, 48, -0.1), 0.034), S.plaster, 0x6489a8);
    const parts = [];
    // laje e testeira: de 1,3 m no fundo a 2 m na quina da entrada
    const tall = ([s, n]) => 1.25 + 0.75 * Math.max(0, 1 - Math.hypot(s - 626.5, n - 270) / 17);
    const pos = [];
    const quad = (a, b, y0a, y1a, y0b, y1b) => pos.push([toX(a[0]), Y + y0a, toZ(a[1])], [toX(b[0]), Y + y1b, toZ(b[1])], [toX(a[0]), Y + y1a, toZ(a[1])], [toX(a[0]), Y + y0a, toZ(a[1])], [toX(b[0]), Y + y0b, toZ(b[1])], [toX(b[0]), Y + y1b, toZ(b[1])]);
    const U = 4.05;
    plan.forEach((a, i) => {
        const b = plan[(i + 1) % plan.length];
        quad(b, a, U, U + tall(b), U, U + tall(a));
        const m = [c[0], c[1]];
        pos.push([toX(a[0]), Y + U + tall(a), toZ(a[1])], [toX(m[0]), Y + U + 1.3, toZ(m[1])], [toX(b[0]), Y + U + tall(b), toZ(b[1])]);
        pos.push([toX(b[0]), Y + U, toZ(b[1])], [toX(m[0]), Y + U, toZ(m[1])], [toX(a[0]), Y + U, toZ(a[1])]);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos.flat(), 3));
    g.setIndex(pos.map((_, k) => k));
    g.computeVertexNormals();
    parts.push(P.geo(g, 0xdfe1e2), P.geo(flip(g.clone()), 0xdfe1e2));

    // salão visto pelo vidro: luzes do forro, mural laranja e as pranchas encostadas
    const inside = (mural) => (g2, w, h) => {
        const sky = g2.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#6d6a62');
        sky.addColorStop(0.35, '#3d4346');
        sky.addColorStop(1, '#23282b');
        g2.fillStyle = sky;
        g2.fillRect(0, 0, w, h);
        if (mural) {
            g2.fillStyle = '#c96f2c';
            g2.fillRect(w * 0.22, h * 0.36, w * 0.5, h * 0.3);
            g2.fillStyle = '#e39a3c';
            g2.beginPath();
            g2.arc(w * 0.47, h * 0.66, h * 0.24, Math.PI, 0);
            g2.fill();
            g2.fillStyle = '#7b3d22';
            g2.beginPath();
            g2.ellipse(w * 0.31, h * 0.58, w * 0.09, h * 0.12, 0, Math.PI, 0);
            g2.ellipse(w * 0.62, h * 0.6, w * 0.1, h * 0.14, 0, Math.PI, 0);
            g2.fill();
        }
        const tint = ['#e7c04a', '#d8703a', '#f0eee4', '#2f5fa0', '#c23a34', '#58a6a0', '#e9d9a8', '#f3b23a'];
        for (let k = mural ? 1 : 0; k < 15; k += mural ? 3 : 2) {
            g2.fillStyle = tint[(k * 3) % tint.length];
            g2.beginPath();
            g2.ellipse(w * (0.04 + k * 0.066), h * 0.78, w * 0.012, h * 0.2, 0.06, 0, Math.PI * 2);
            g2.fill();
        }
        // o vidro fumê escurece o salão, mais perto do piso
        const smoke = g2.createLinearGradient(0, h * 0.25, 0, h);
        smoke.addColorStop(0, 'rgba(34,40,44,0.35)');
        smoke.addColorStop(1, 'rgba(26,31,35,0.72)');
        g2.fillStyle = smoke;
        g2.fillRect(0, 0, w, h);
        g2.fillStyle = '#fff6df';
        for (let j = 0; j < 4; j++) for (let k = 0; k < 17; k++) {
            g2.beginPath();
            g2.arc(w * (k + 0.5 + (j % 2) * 0.4) / 17, h * (0.05 + j * 0.065), 1.6 + (3 - j) * 0.5, 0, Math.PI * 2);
            g2.fill();
        }
    };
    const tube = [];
    let run = 0;
    inset.forEach((a, i) => {
        const b = inset[(i + 1) % inset.length];
        const ax = toX(a[0]);
        const az = toZ(a[1]);
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const w = Math.hypot(dx, dz);
        const nx = dz / w;
        const nz = -dx / w;
        const face = Math.atan2(nx, nz);
        const mx = ax + dx / 2;
        const mz = az + dz / 2;
        if (i === 1 || i === 0) parts.push(place(P.box(w, U, 0.2, 0, U / 2, 0, 0xeceae4), mx, Y, mz, face));
        else {
            parts.push(place(batch.sign(384, 128, w, U, inside(i === 6), { glow: 2.6, key: i === 6 ? 'emissario:museu-mural' : 'emissario:museu-dentro', rough: 0.07 }), mx, Y + U / 2, mz, face));
            const n = Math.max(2, Math.round(w / 1.35));
            for (let k = 0; k <= n; k++) parts.push(place(steel(P.box(0.08, U, 0.12, (k / n - 0.5) * w, U / 2, 0.05, 0x17191b), 0.45), mx, Y, mz, face));
            for (const y of [0.05, 1, 2.25, 3.25, U - 0.06]) parts.push(place(steel(P.box(w, y === 1 || y === 2.25 ? 0.1 : 0.07, 0.11, 0, y, 0.05, 0x17191b), 0.45), mx, Y, mz, face));
        }
        for (let k = 0; k < 4; k++) parts.push(lit(P.cyl(0.07, 0.07, 0.012, ax + dx * (k + 0.5) / 4 + nx * 0.8, Y + U - 0.008, az + dz * (k + 0.5) / 4 + nz * 0.8, 0xfff4d8, 12), 11));
        // o tubo passeia 0,7 m à frente do vidro: y = 2,15 + 1,85·cos(2π·d/9,4)
        if (i >= 2) {
            const m = Math.max(2, Math.round(w / 0.55));
            for (let k = 0; k < m; k++) tube.push([ax + (dx * k) / m + nx * 0.75, Y + 2.12 - 1.86 * Math.cos((run + (w * k) / m) * 0.668), az + (dz * k) / m + nz * 0.75]);
            run += w;
        }
    });
    parts.push(surf(P.tube(tube, 0.13, 0xf2cb1e, 12), 0.35));

    // totem: longboard de madeira com quilha de alma escura e o escudo do museu
    {
        const x = toX(624.2);
        const z = toZ(265.5);
        const ry = -Math.PI / 2;
        const outline = (k) => {
            const w = 0.62 * k;
            const h = new THREE.Shape();
            h.moveTo(-w * 0.55, 0);
            h.bezierCurveTo(-w * 1.02, 1.1, -w * 1.08, 2.8, -w * 0.7, 3.9);
            h.bezierCurveTo(-w * 0.5, 4.5, w * 0.5, 4.5, w * 0.7, 3.9);
            h.bezierCurveTo(w * 1.08, 2.8, w * 1.02, 1.1, w * 0.55, 0);
            h.closePath();
            return h;
        };
        parts.push(place(timber(P.geo(new THREE.ExtrudeGeometry(outline(1), { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.05), 0xcaa06a)), x, Y + 0.05, z, ry));
        for (const [ox, w, c2] of [[0, 0.14, 0x4b3524], [-0.3, 0.09, 0x86603c], [0.3, 0.09, 0x86603c]]) parts.push(place(timber(P.box(w, 3.3 - Math.abs(ox) * 1.4, 0.012, ox, 1.75, 0.086, c2)), x, Y + 0.05, z, ry));
        const shield = new THREE.Shape();
        shield.moveTo(-0.62, 0.55);
        shield.lineTo(0.62, 0.55);
        shield.bezierCurveTo(0.66, -0.1, 0.4, -0.5, 0, -0.75);
        shield.bezierCurveTo(-0.4, -0.5, -0.66, -0.1, -0.62, 0.55);
        parts.push(place(P.geo(new THREE.ExtrudeGeometry(shield, { depth: 0.05, bevelEnabled: false, curveSegments: 12 }).translate(0, 3.2, 0.09), 0xf3e6cf), x, Y + 0.05, z, ry),
            place(P.geo(new THREE.CircleGeometry(0.3, 24).translate(0, 3.02, 0.145), 0x6fb2dc), x, Y + 0.05, z, ry),
            place(P.geo(new THREE.RingGeometry(0.16, 0.3, 24, 1, 0.4, 3.6).translate(-0.02, 2.98, 0.149), 0x2b6ea8), x, Y + 0.05, z, ry),
            place(P.geo(new THREE.CircleGeometry(0.07, 16).translate(0.28, 3.32, 0.149), 0xd8512c), x, Y + 0.05, z, ry));
        parts.push(place(batch.sign(256, 110, 1.55, 0.66, (g2, w, h) => {
            g2.fillStyle = '#e2a883';
            g2.fillRect(0, 0, w, h);
            g2.strokeStyle = '#8a4a2c';
            g2.lineWidth = 5;
            g2.strokeRect(4, 4, w - 8, h - 8);
            g2.font = '900 46px Arial, sans-serif';
            g2.lineWidth = 9;
            g2.strokeStyle = '#5a2d1c';
            g2.fillStyle = '#fffaf0';
            for (const [t, y] of [['MUSEU', 32], ['DO SURFE', 79]]) {
                g2.strokeText(t, w / 2, y, w - 26);
                g2.fillText(t, w / 2, y, w - 26);
            }
        }, { glow: 1.2, key: 'emissario:museu' }), x - 0.16, Y + 3.92, z, ry));
        site.solids.push({ x, z, r: 0.6 });
    }
    batch.add(dressed(parts, 0.3), new THREE.Matrix4(), { real: true });
    site.blockers.push({ x: toX(635.6), z: toZ(270.8), r: 9.6 }, { x: toX(637.6), z: toZ(264), r: 6.5 }, { x: toX(634), z: toZ(279), r: 5.8 });
}

/** Base da Guarda Civil (pegada e altura do mapa; fachada: estimativa). */
function guard(site) {
    const f = frame(toX(624.8), toZ(164.9), -0.145);
    const W = 13;
    const D = 21.4;
    const H = 3;
    const parts = [P.box(W, H, D, 0, H / 2, 0, 0xecebe5), P.box(W + 0.02, 0.9, D + 0.02, 0, 0.45, 0, 0x234f86), P.box(W + 0.9, 0.24, D + 0.9, 0, H + 0.12, 0, 0xf4f2ec), P.box(W + 0.3, 0.5, D + 0.3, 0, H + 0.45, 0, 0xdcd9d0),
        P.box(2.4, 0.16, 5, W / 2 + 1.2, H - 0.3, -3, 0xf4f2ec)];
    for (const dz of [-5.2, -0.8]) parts.push(steel(P.cyl(0.05, 0.05, H - 0.36, W / 2 + 2.2, (H - 0.36) / 2, dz, 0xb9bfc2, 8), 0.4));
    for (const [x, z, ry, w, y, h] of [[W / 2, -3, Math.PI / 2, 1.9, 1.12, 2.24], [W / 2, 3, Math.PI / 2, 1.8, 1.65, 1.1], [W / 2, 7, Math.PI / 2, 1.8, 1.65, 1.1], [-W / 2, -5, -Math.PI / 2, 1.8, 1.65, 1.1], [-W / 2, 0, -Math.PI / 2, 1.8, 1.65, 1.1],
        [-W / 2, 5, -Math.PI / 2, 1.8, 1.65, 1.1], [-3, -D / 2, Math.PI, 1.8, 1.65, 1.1], [3, -D / 2, Math.PI, 1.8, 1.65, 1.1], [-3, D / 2, 0, 1.8, 1.65, 1.1], [3, D / 2, 0, 1.8, 1.65, 1.1]]) {
        parts.push(place(lit(P.box(w, h, 0.03, 0, y, 0.03, 0x33444c), 2.4, 0.08), x, 0, z, ry), place(P.box(0.05, h, 0.06, 0, y, 0.05, 0xd9dcdc), x, 0, z, ry), place(P.box(w + 0.16, 0.07, 0.16, 0, y - h / 2 - 0.03, 0.05, 0xf4f2ec), x, 0, z, ry),
            place(P.box(w + 0.1, 0.06, 0.09, 0, y + h / 2 + 0.03, 0.05, 0xf4f2ec), x, 0, z, ry));
    }
    parts.push(place(site.batch.sign(384, 44, 7, 0.8, (g, w, h) => {
        g.fillStyle = '#234f86';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f5f4ee';
        g.font = 'bold 26px Arial, sans-serif';
        g.fillText('GUARDA CIVIL MUNICIPAL', w / 2, h / 2 + 1, w - 20);
    }, { glow: 1.2, key: 'emissario:gcm' }), W / 2 + 0.17, H + 0.45, 3.4, Math.PI / 2));
    for (const [x, z] of [[-3, -6], [2, 2], [-2, 7]]) parts.push(P.box(1.1, 0.8, 0.9, x, H + 1.1, z, 0xd6d8d6), steel(P.cyl(0.32, 0.32, 0.05, x, H + 1.52, z, 0x6f7678, 16), 0.5));
    site.batch.add(dressed(parts, 0.5), f.m, { real: true });
    for (const z of [-5, 0, 5]) site.blockers.push({ ...f.point(0, z), r: 7.2 });
}

function planting(site) {
    const kits = prepareGarden(site.quality);
    const rnd = seeded(0x517);
    const list = { coco: [], amendoeira: [], shrub: [], imperial: [] };
    const put = (kind, s, n, scale = 1) => {
        list[kind].push({ x: toX(s), y: Y, z: toZ(n), real: true, rot: rnd() * 6.28, scale: scale * (0.9 + rnd() * 0.2) });
        if (kind !== 'shrub') site.solids.push({ x: toX(s), z: toZ(n), r: 0.32 });
    };
    for (const [s, n] of [[607, 243], [592, 246], [624, 299], [627, 312], [628, 326], [622, 346], [621, 360], [617, 372], [596, 386], [607, 384], [646, 300], [645.5, 340], [646, 352], [645, 364], [643, 376], [593, 222],
        [592, 208], [600, 262], [575, 300], [640, 232], [640, 402], [648, 399], [580, 404], [577, 392], [636, 384]]) put('coco', s, n);
    for (const [s, n, k] of [[620.5, 318, 0.9], [619.5, 332, 0.95], [627, 236, 0.9], [596, 196, 1], [600, 166, 0.95], [623, 178.5, 0.8], [592, 176, 0.9], [589, 158, 1], [597, 145, 1], [655, 198, 0.8], [656, 154, 0.85], [648, 145, 0.95], [626, 135, 0.9],
        [606, 132, 1], [641, 246, 0.9], [651, 246, 0.85], [651.5, 262, 0.85], [605, 230, 0.8], [650.5, 283, 0.85], [589, 120, 1], [654, 118, 1], [650, 272, 0.85]]) put('amendoeira', s, n, k);
    // moitas em grupos junto aos troncos
    for (const [s, n] of [[607, 243], [624, 303], [596, 200], [623, 182], [589, 162], [648, 149], [651, 250], [600, 170], [626, 130], [646, 304]]) {
        for (let k = 0; k < 7; k++) put('shrub', s + (rnd() - 0.5) * 3.4, n + (rnd() - 0.5) * 3.4, 1);
    }
    for (const [kind, items] of Object.entries(list)) {
        kits[kind].forEach((kit, v) => {
            const part = items.filter((_, i) => i % kits[kind].length === v);
            if (part.length) site.root.add(plant(kit, part));
        });
    }
}

/** Gramado da plataforma com o vão da pista e os caminhos do parque. */
export function parkGround(site, grid, cuts, rows) {
    const { ground } = site;
    const { x0, x1, z1 } = PLATFORMS[0];
    const z0 = ZONES.wall;
    const h = skateHole();
    ground.add([
        grid(cuts(x0, x1), rows(z0, h.z0), Y, 4), grid(cuts(x0, x1), rows(h.z1, z1), Y, 4),
        grid(cuts(x0, h.x0), rows(h.z0, h.z1), Y, 4), grid(cuts(h.x1, x1), rows(h.z0, h.z1), Y, 4)
    ], S.grass);
    const rim = [];
    const N = 6;
    for (let k = 0; k <= N; k++) rim.push([h.x0 + ((h.x1 - h.x0) * k) / N, h.z0]);
    for (let k = N; k >= 0; k--) rim.push([h.x0 + ((h.x1 - h.x0) * k) / N, h.z1]);
    ground.add(plate(rim.map(([x, z]) => [x + S0, warpZ(x, z) + N0]), 0, [SKATE], 4), S.grass);

    ground.add(lane(ROAD, 4.4, 0.024), S.asphalt, 0xb9bbbb);
    ground.add(lane(WALK, 7.2, 0.026), S.concrete, TERRACOTTA);
    ground.add(lane(WALK, 5.6, 0.032), S.concrete, 0xdedad0);
    ground.add([
        lane([[603.3, 238.3], [618.4, 243.7]], 2.4, 0.028), lane([[603.3, 238.3], [585.6, 231.8]], 2.4, 0.028), lane([[619.3, 277.6], [605.6, 275.2], [597.3, 265.3], [586.8, 264.1]], 2.6, 0.028),
        lane([[615.6, 385.2], [607.4, 393.2], [602.3, 403.9], [600.5, 410.8], [599.2, 420], [601.7, 433]], 3.4, 0.028), lane([[633, 130], [622, 143], [614.8, 151.1]], 2.6, 0.028),
        lane([[632, 344], [645, 344], [650, 344]], 5, 0.027), lane([[641, 176], [647, 176]], 5, 0.027), lane([[637, 204], [645, 209]], 4, 0.027), plate(ring(635.4, 421.7, 9), 0.03)
    ], S.concrete, 0xdad6cc);
    // praça de mosaico com a palmeira no centro
    ground.add(plate(ring(607, 243, 10.5), 0.036, [ring(607, 243, 1.7, 1.7, 24)], 5.4), S.mosaic);
    ground.add(plate(ring(607, 243, 1.7, 1.7, 24), 0.05, [], 4), S.grass);
}

export function park(site) {
    skatepark(site);
    pavilion(site);
    pumpTrack(site);
    court(site);
    playground(site);
    waterPark(site);
    stands(site);
    museum(site);
    guard(site);
    planting(site);
}
