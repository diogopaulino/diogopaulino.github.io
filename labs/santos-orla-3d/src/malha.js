/**
 * Malha viária jogável: onde o carro e o visitante podem estar, em que piso, e por onde ir.
 *
 * Interior: as ruas do mapa (REAL.roads) até DEEP = 104 m atrás da linha dos prédios. Cada trecho
 * é um corredor com a largura da classe da via; quem está a pé ganha os 2,4 m de passeio de cada
 * lado. No fim de cada rua há cavaletes de obra (`barriers`), que fecham o mundo sem parede invisível.
 * Avenida, jardim e areia seguem as regras do corte canônico: canal aberto só se cruza pela
 * avenida ou pelo passeio; a mureta só nos acessos; carro não entra em plataforma.
 *
 * Rota (`route`), pela mão da avenida: pista dos prédios para oeste, a do calçadão para leste.
 * Trocar de pista só num retorno ou faixa de pedestres:
 *   destino à frente na mão certa → segue reto;
 *   senão → o próximo retorno à frente, a outra pista e, se preciso, o retorno depois do destino.
 * A viatura usa `free`, que ignora a mão e escolhe a travessia de menor desvio.
 *
 * Coordenadas reais, como em toda a física.
 */
import { REAL } from './orla-real.js';
import {
    S0, N0, LAND_Y, ZONES, CANALS, PLATFORMS, CROSSINGS, CROSSOVERS, WALK_WEST, WALK_EAST,
    warpZ, unwarpZ, groundY, seaDepth, hasSand, canalEnd, onIsland, FOOTBRIDGE_Z
} from './config.js';
import { isOpening } from './terrain.js';
import { sideStreets } from './ruas.js';

const WIDTH = { primary: 14, secondary: 11, tertiary: 9, residential: 8 };
export const DEEP = 104;
const WALKSIDE = 2.4;
const CELL = 40;

const front = (x) => warpZ(x, ZONES.buildFront);

const cells = new Map();
/** Trechos [ax, az, bx, bz, meia largura] que tocam a faixa jogável. */
export const STREETS = [];
for (const [kind, width] of Object.entries(WIDTH)) {
    for (const road of REAL.roads[kind] || []) {
        const line = Array.isArray(road[2]) ? road[2] : road;
        for (let i = 0; i + 3 < line.length; i += 2) {
            const [ax, az, bx, bz] = [line[i] - S0, line[i + 1] - N0, line[i + 2] - S0, line[i + 3] - N0];
            const f = Math.min(front(ax), front(bx));
            if (Math.max(az, bz) < f - DEEP || Math.min(az, bz) > f + 14) continue;
            const s = [ax, az, bx, bz, width / 2];
            STREETS.push(s);
            for (let c = Math.floor((Math.min(ax, bx) - 12) / CELL); c <= Math.floor((Math.max(ax, bx) + 12) / CELL); c++) {
                if (!cells.has(c)) cells.set(c, []);
                cells.get(c).push(s);
            }
        }
    }
}

/** Distância (m) de (x, z) até dentro do leito da rua mais próxima: ≤ 0 está nela. */
export function streetGap(x, z) {
    let best = Infinity;
    for (const [ax, az, bx, bz, half] of cells.get(Math.floor(x / CELL)) || []) {
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - half);
    }
    return best;
}

/** Fim das ruas: { x, z, yaw, half } de cada fileira de cavaletes. */
export const barriers = [];
for (const [ax, az, bx, bz, half] of STREETS) {
    const cut = front((ax + bx) / 2) - DEEP;
    if ((az - cut) * (bz - cut) >= 0 || Math.abs(bz - az) < Math.abs(bx - ax) * 0.7) continue;
    const t = (cut - az) / (bz - az);
    const x = ax + (bx - ax) * t;
    if (CANALS.some((c) => Math.abs(c.x - x) < c.width / 2 + 1)) continue;
    barriers.push({ x, z: cut + 1.2, yaw: Math.atan2(bx - ax, bz - az), half });
}

function wallGap(x) {
    if (isOpening(x, 2.2)) return true;
    for (const c of CANALS) if (Math.abs(x - c.x) < c.width / 2 + 1) return true;
    return false;
}

/** Interior: o ponto está fora do que se percorre? `r` = raio; `onFoot` inclui o passeio. */
export function inlandBlocked(x, z, r, onFoot) {
    const f = front(x);
    if (z > f + 0.2) return false;
    if (z < f - DEEP + 0.6 + r) return true;
    for (const c of CANALS) if (Math.abs(x - c.x) < c.width / 2 + 0.7 + r) return true;
    return streetGap(x, z) > (onFoot ? WALKSIDE : 0.35) - r;
}

/** Regras de lugar para um ponto da carroceria (o que é volume fica com o mapa de ocupação). */
export function offLimits(x, z, r = 0.1) {
    if (x < WALK_WEST + 2 || x > WALK_EAST - 2 || onIsland(z)) return true;
    const zc = unwarpZ(x, z);
    if (inlandBlocked(x, z, r, false)) return true;
    if (Math.abs(zc - ZONES.wall) < 0.35 && !wallGap(x)) return true;
    if (zc > ZONES.wall) {
        if (!hasSand(x) || seaDepth(zc, x) > 0.9) return true;
        for (const p of PLATFORMS) if (!p.area && x > p.x0 - 0.5 && x < p.x1 + 0.5) return true;
    }
    for (const c of CANALS) {
        if (Math.abs(x - c.x) > c.width / 2 + r + 0.3) continue;
        if (zc > ZONES.garden[0] + 0.3 && zc < ZONES.promenade[0] - 0.3 && !(zc > FOOTBRIDGE_Z[0] + 0.3 && zc < FOOTBRIDGE_Z[1] - 0.3)) return true;
        if (zc > ZONES.wall + 0.1 && zc < canalEnd(c) + r) return true;
    }
    return false;
}

/** Piso sob o carro (chaves de SURFACES em veiculo.js). */
export function surfaceAt(x, z) {
    const zc = unwarpZ(x, z);
    if (zc < ZONES.cityWalk[0]) return 'road';
    if (zc > ZONES.roadN[0] && zc < ZONES.roadN[1]) return 'road';
    if (zc > ZONES.roadS[0] && zc < ZONES.roadS[1]) return 'road';
    if (zc > ZONES.wall) return seaDepth(zc, x) > 0.08 ? 'water' : 'sand';
    if (zc > ZONES.garden[0] && zc < ZONES.garden[1]) return 'grass';
    if (zc > ZONES.median[0] && zc < ZONES.median[1]) return groundY(x, zc) < LAND_Y - 0.05 ? 'road' : 'grass';
    return 'paved';
}

export const driveY = (x, z) => {
    const zc = unwarpZ(x, z);
    return zc < ZONES.cityWalk[0] ? LAND_Y - 0.012 : groundY(x, zc);
};

export const LANE_N = (ZONES.roadN[0] + ZONES.roadN[1]) / 2;
export const LANE_S = (ZONES.roadS[0] + ZONES.roadS[1]) / 2;
const TURNS = [...CROSSOVERS, ...CROSSINGS].sort((a, b) => a - b);

/** Boca da rua por onde (x, z) chega à avenida, ou null se já está nela. */
function mouthOf(x, z) {
    if (z > front(x) + 1) return null;
    let best = null;
    let bestD = Infinity;
    for (const [ax, az, bx, bz] of STREETS) {
        const top = az > bz ? [ax, az, bx, bz] : [bx, bz, ax, az];
        if (Math.abs(bz - az) < Math.abs(bx - ax) * 0.7 || top[1] < front(top[0]) - 6) continue;
        const d = Math.abs(top[0] - x);
        if (d < bestD) {
            bestD = d;
            best = top[0];
        }
    }
    return best;
}
const turnAfter = (x, dir) => {
    if (dir > 0) return TURNS.find((t) => t > x + 6) ?? TURNS.at(-1);
    for (let i = TURNS.length - 1; i >= 0; i--) if (TURNS[i] < x - 6) return TURNS[i];
    return TURNS[0];
};
const turnNear = (x0, x1) => TURNS.reduce((b, t) => (Math.abs(t - x0) + Math.abs(t - x1) < Math.abs(b - x0) + Math.abs(b - x1) ? t : b), TURNS[0]);

/** Pontos [x, z] de (x0, z0) a (x1, z1) pela malha. */
export function route(x0, z0, x1, z1, free = false) {
    const out = [[x0, z0]];
    const add = (x, zc) => out.push([x, warpZ(x, zc)]);
    // retas longas acompanham as curvas da avenida
    const along = (from, to, zc) => {
        const n = Math.max(1, Math.ceil(Math.abs(to - from) / 40));
        for (let i = 1; i <= n; i++) add(from + ((to - from) * i) / n, zc);
    };
    const m0 = mouthOf(x0, z0);
    const m1 = mouthOf(x1, z1);
    let x = x0;
    if (m0 !== null) {
        x = m0;
        add(x, LANE_N);
    }
    const goal = m1 ?? x1;
    const z1c = unwarpZ(x1, z1);
    const mid = (ZONES.median[0] + ZONES.median[1]) / 2;
    let lane = m0 !== null || unwarpZ(x0, z0) < mid ? LANE_N : LANE_S;
    const last = m1 !== null || z1c < mid ? LANE_N : LANE_S;
    const swap = (to) => {
        along(x, to, lane);
        lane = lane === LANE_N ? LANE_S : LANE_N;
        add(to, lane);
        x = to;
    };
    const dirOf = (l) => (l === LANE_N ? -1 : 1);
    if (free) {
        if (lane !== last) swap(turnNear(x, goal));
    } else {
        if (m0 === null) add(x, lane);
        for (let k = 0; k < 3; k++) {
            const d = (goal - x) * dirOf(lane);
            if (lane === last && d > -8) break;
            // na pista certa mas o destino ficou para trás, ou na outra: vai até o retorno útil
            const reach = lane !== last && d > 0 ? turnAfter(goal, dirOf(lane)) : turnAfter(x, dirOf(lane));
            swap(reach);
        }
    }
    along(x, goal, lane);
    out.push([x1, z1]);
    return out;
}

/** Comprimento (m) de uma rota. */
export const routeLength = (pts) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

const trunks = new Map();
for (const t of sideStreets().trees) {
    const k = Math.floor(t.x / 8);
    if (!trunks.has(k)) trunks.set(k, []);
    trunks.get(k).push(t);
}

/** Tronco das ruas transversais, que ficam fora do mapa de ocupação dos setores. */
export function trunkAt(x, z, r) {
    const k = Math.floor(x / 8);
    for (let i = k - 1; i <= k + 1; i++) for (const t of trunks.get(i) || []) if (Math.hypot(t.x - x, t.z - z) < (t.r || 0.3) + r) return true;
    return false;
}

/** Um pedestre da cena (não o visitante) cabe em (x, z)? O volume dos objetos fica com o mapa de ocupação. */
export function footBlocked(x, z, r = 0.3) {
    if (x < WALK_WEST + 2 || x > WALK_EAST - 2 || onIsland(z)) return true;
    const zc = unwarpZ(x, z);
    if (inlandBlocked(x, z, r, true) || (zc < ZONES.buildFront && trunkAt(x, z, r))) return true;
    if (Math.abs(zc - ZONES.wall) < 0.4 && !wallGap(x)) return true;
    if (zc > ZONES.wall && (!hasSand(x) || seaDepth(zc, x) > 0.4)) return true;
    for (const c of CANALS) {
        if (Math.abs(x - c.x) > c.width / 2 + r + 0.3) continue;
        if (zc > ZONES.garden[0] && zc < ZONES.promenade[0] && !(zc > FOOTBRIDGE_Z[0] + 0.3 && zc < FOOTBRIDGE_Z[1] - 0.3)) return true;
        if (zc > ZONES.wall && zc < canalEnd(c) + r) return true;
    }
    return false;
}
