/**
 * Direção livre: o carro do jogador é um corpo rígido no plano do chão e vai aonde couber —
 * avenida, calçadão, jardim, areia, ruas do bairro. Coordenadas reais (m, s, rad).
 *
 * Estado: posição (x, z), rumo `yaw` (frente = (sen, cos)), velocidade no referencial do carro
 * (`v` para a frente, `side` para a direita) e guinada `spin` (rad/s). Subpassos de até 1/60 s.
 *
 *   motor        a = P − k·v² − r(piso)              P e a máxima de cada tipo em frota.js; k = 0,55·P/v_máx²
 *   volante      ω* = v·tan(δ)/L, limitado pela aderência: |ω*| ≤ 0,92·μ·g/|v|
 *   pneu         a velocidade lateral some a até μ·g; com o freio de mão, a 38 % disso (derrapa)
 *   batida       impulso no ponto de contato, com massa e momento de inércia dos dois corpos:
 *                j = (1 + e)·v_n / Σ(1/m + (r × n)²/I),  atrito tangencial ≤ 0,35·j
 *
 * O piso muda μ e o arrasto (`surfaceAt`). Parede, poste e canal barram; móvel leve quebra e
 * tira energia do carro. Água acima do cubo da roda segura o carro.
 */
import {
    CANALS, CITY_NORTH, FOOTBRIDGE_Z, LAND_Y, PLATFORMS, WALK_EAST, WALK_WEST, ZONES, beachBridgeAt, canalEnd,
    fitsPlatform, groundY, hasSand, platformAt, seaDepth, shoreline, unwarpZ, warpSlope, warpZ
} from './config.js';
import { MASS, dent, reportHit } from './direcao.js';
import { FROTA, twoWheels } from './frota.js';
import { crashGlass } from './tiros.js';
import { project, streetAt } from './travessas.js';

const G = 9.81;
const FORD = 0.36;          // m de água que o carro ainda atravessa
const REVERSE = 8;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = (n, goal, k, dt) => n + (goal - n) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const ASPHALT = { id: 'asfalto', mu: 1, drag: 0, roll: 0 };
const PAVING = { id: 'piso', mu: 0.92, drag: 0.004, roll: 0.1 };
const GRASS = { id: 'grama', mu: 0.62, drag: 0.012, roll: 0.7 };
const SAND = { id: 'areia', mu: 0.52, drag: 0.0065, roll: 0.6 };
const WET_SAND = { id: 'areia-firme', mu: 0.68, drag: 0.004, roll: 0.3 };
const WATER = { id: 'água', mu: 0.5, drag: 0.06, roll: 1.6 };

/** Piso sob o ponto (x, cz do corte canônico). */
export function surfaceAt(x, cz) {
    if (cz <= ZONES.walk[1]) {
        if (cz > ZONES.median[0] && cz < ZONES.median[1] && groundY(x, cz) > LAND_Y) return GRASS;
        return cz > ZONES.walk[0] || (cz < ZONES.roadN[0] && cz > ZONES.cityWalk[0]) ? PAVING : ASPHALT;
    }
    if (platformAt(x, cz)) return PAVING;
    if (cz < ZONES.garden[0] || (cz > ZONES.garden[1] && cz < ZONES.sandTop)) return PAVING;
    if (cz <= ZONES.garden[1]) return GRASS;
    if (seaDepth(cz, x) > 0.05) return WATER;
    return cz > shoreline(x) - 16 ? WET_SAND : SAND;
}

/** Vão de canal, mar aberto, guarda-corpo de plataforma e limites do mapa para um disco de raio r. */
export function terrainStops(x, z, r, cz = unwarpZ(x, z)) {
    if (x < WALK_WEST + r || x > WALK_EAST - r || z < CITY_NORTH + r) return true;
    if (cz < ZONES.garden[0]) return false;
    const deck = platformAt(x, cz);
    if (cz > ZONES.wall) {
        if (deck?.area) { if (!fitsPlatform(deck, x, cz, r)) return true; }
        else if (deck) { if (x < deck.x0 + r || x > deck.x1 - r || cz > deck.z1 - r) return true; }
        else if (!hasSand(x)) return true;
        else for (const p of PLATFORMS) if (!p.area && x > p.x0 - r && x < p.x1 + r && cz < p.z1 + r) return true;
        if (!deck && seaDepth(cz, x) > FORD) return true;
    }
    for (const c of CANALS) {
        if (Math.abs(x - c.x) > c.width / 2 + r + 0.2) continue;
        const bridge = cz > FOOTBRIDGE_Z[0] + r && cz < FOOTBRIDGE_Z[1] - r;
        if (cz < ZONES.promenade[0] - 0.3 ? !bridge : cz > ZONES.wall && cz < canalEnd(c) + r && !beachBridgeAt(x, cz)) return true;
    }
    return false;
}

const soft = {};
/** Roda pequena ou pneu liso afunda na areia fofa: `sink` m/s² a menos, sem firmeza. */
function bog(roll) {
    soft.id = SAND.id;
    soft.mu = 0.36;
    soft.drag = 0.03;
    soft.roll = roll;
    return soft;
}
function soften(floor, k) {
    soft.id = floor.id;
    soft.mu = 1 - (1 - floor.mu) * k;
    soft.drag = floor.drag * k;
    soft.roll = floor.roll * k;
    return soft;
}

const stops = (space, x, z, r) => !!space?.solid(x, z, r) || terrainStops(x, z, r);

// ---------- corpos ----------
export const inertia = (c) => (MASS[c.kind] ?? 1.35) * (c.len * c.len + c.wid * c.wid) / 12;
// Uma moto a 58 m/s anda quase um metro a cada 1/60 s. Limitar também o
// avanço por largura impede que ela salte um poste fino ou um pedestre.
export function substeps(c, dt) {
    const speed = c.loose ? Math.hypot(c.loose.vx, c.loose.vz) : Math.hypot(c.v, c.side);
    return Math.ceil(dt * Math.max(60, speed / (0.7 * c.wid)));
}

/** Primeiro disco da carroceria que encosta em algo fixo na pose (x, z, yaw), ou null. */
export function touches(c, x, z, yaw, space, out = {}) {
    const r = c.wid * 0.47, half = c.len / 2 - r;
    const n = Math.max(2, Math.ceil(2 * half / (r * 1.1)));
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    // Das pontas para o meio: é onde a batida começa.
    for (let i = 0; i <= n; i++) {
        const k = i % 2 ? (i + 1) / 2 - 1 : n - i / 2;
        const u = -half + 2 * half * k / n;
        const px = x + sn * u, pz = z + cs * u;
        if (stops(space, px, pz, r)) return Object.assign(out, { x: px, z: pz, r, u });
    }
    return null;
}

/** Normal da superfície fixa junto ao disco: aponta do obstáculo para o carro. */
function normalAt(space, disc, vx, vz) {
    let nx = 0, nz = 0;
    for (const reach of [1.02, 0.66]) for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        const dx = Math.cos(a), dz = Math.sin(a);
        if (stops(space, disc.x + dx * disc.r * reach, disc.z + dz * disc.r * reach, 0.14)) {
            nx -= dx;
            nz -= dz;
        }
    }
    let l = Math.hypot(nx, nz);
    if (l < 0.3 || nx * vx + nz * vz > 0.4 * l * Math.hypot(vx, vz)) {
        l = Math.hypot(vx, vz) || 1;
        nx = -vx;
        nz = -vz;
    }
    return [nx / l, nz / l];
}

/** Caixas orientadas em planta: { nx, nz, depth, x, z }, normal de b para a, ou null. */
export function overlap(a, b) {
    const dx = a.x - b.x, dz = a.z - b.z;
    // Soma dos raios, usando L + W como limite superior barato para a diagonal.
    const reach = (a.len + a.wid + b.len + b.wid) * 0.5;
    if (dx * dx + dz * dz > reach * reach) return null;
    const as = Math.sin(a.yaw), ac = Math.cos(a.yaw), bs = Math.sin(b.yaw), bc = Math.cos(b.yaw);
    let depth = Infinity, nx = 0, nz = 0;
    for (const [ax, az] of [[as, ac], [ac, -as], [bs, bc], [bc, -bs]]) {
        const ra = Math.abs(as * ax + ac * az) * a.len / 2 + Math.abs(ac * ax - as * az) * a.wid / 2;
        const rb = Math.abs(bs * ax + bc * az) * b.len / 2 + Math.abs(bc * ax - bs * az) * b.wid / 2;
        const d = dx * ax + dz * az;
        const o = ra + rb - Math.abs(d);
        if (o <= 0) return null;
        if (o < depth) {
            depth = o;
            nx = d < 0 ? -ax : ax;
            nz = d < 0 ? -az : az;
        }
    }
    let x = 0, z = 0, n = 0;
    const corners = (p, s, c, o, os, oc) => {
        for (const u of [-1, 1]) for (const w of [-1, 1]) {
            const px = p.x + s * u * p.len / 2 + c * w * p.wid / 2;
            const pz = p.z + c * u * p.len / 2 - s * w * p.wid / 2;
            const qx = px - o.x, qz = pz - o.z;
            if (Math.abs(qx * os + qz * oc) <= o.len / 2 + 0.01 && Math.abs(qx * oc - qz * os) <= o.wid / 2 + 0.01) {
                x += px;
                z += pz;
                n++;
            }
        }
    };
    corners(a, as, ac, b, bs, bc);
    corners(b, bs, bc, a, as, ac);
    if (n) { x /= n; z /= n; }
    else { x = b.x + dx / 2; z = b.z + dz / 2; }
    return { nx, nz, depth, x, z };
}

/** Velocidade no plano de um carro solto, de um que segue a faixa ou de um parado. */
export function velocity(c, out = {}) {
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    if (c.loose) {
        out.x = c.loose.vx;
        out.z = c.loose.vz;
        out.w = c.loose.w;
    } else {
        const v = c.v || 0, side = c.side || 0;
        out.x = sn * v - cs * side;
        out.z = cs * v + sn * side;
        out.w = c.spin || 0;
    }
    return out;
}
function setVelocity(c, x, z, w) {
    if (c.loose) {
        c.loose.vx = x;
        c.loose.vz = z;
        c.loose.w = w;
        return;
    }
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    c.v = x * sn + z * cs;
    c.side = -x * cs + z * sn;
    c.spin = w;
}

const va = {}, vb = {};
/**
 * Choque no ponto (hit.x, hit.z). `b` nulo é obstáculo fixo. Devolve a velocidade de
 * aproximação (m/s) e grava a nova velocidade dos dois corpos.
 */
export function strike(a, b, hit) {
    const { nx, nz } = hit;
    velocity(a, va);
    if (b) velocity(b, vb);
    else vb.x = vb.z = vb.w = 0;
    const ax = hit.x - a.x, az = hit.z - a.z;
    const bx = b ? hit.x - b.x : 0, bz = b ? hit.z - b.z : 0;
    // Girar dψ leva o braço (x, z) para (x + z·dψ, z − x·dψ).
    const rx = va.x + va.w * az - vb.x - vb.w * bz;
    const rz = va.z - va.w * ax - vb.z + vb.w * bx;
    const closing = -(rx * nx + rz * nz);
    if (closing <= 0) return 0;
    const ma = MASS[a.kind] ?? 1.35, ia = inertia(a);
    const mb = b ? MASS[b.kind] ?? 1.35 : Infinity, ib = b ? inertia(b) : Infinity;
    const arm = (x, z, ux, uz) => z * ux - x * uz;
    const push = (ux, uz, goal) => {
        const ta = arm(ax, az, ux, uz), tb = arm(bx, bz, ux, uz);
        return goal / (1 / ma + 1 / mb + ta * ta / ia + tb * tb / ib);
    };
    // Lataria absorve: a volta cai de 25 % num toque a 4 % numa batida forte.
    const e = clamp(0.25 - closing * 0.02, 0.04, 0.25);
    const j = push(nx, nz, (1 + e) * closing);
    let tx = rx + closing * nx, tz = rz + closing * nz;
    const slip = Math.hypot(tx, tz);
    let f = 0;
    if (slip > 0.05) {
        tx /= -slip;
        tz /= -slip;
        f = Math.min(0.35 * j, push(tx, tz, slip));
    }
    const ix = j * nx + f * tx, iz = j * nz + f * tz;
    setVelocity(a, va.x + ix / ma, va.z + iz / ma, va.w + arm(ax, az, ix, iz) / ia);
    if (b) setVelocity(b, vb.x - ix / mb, vb.z - iz / mb, vb.w - arm(bx, bz, ix, iz) / ib);
    const front = ax * Math.sin(a.yaw) + az * Math.cos(a.yaw) >= 0;
    dent(a, front, j / ma);
    crashGlass(a, ax, az, j / ma);
    if (b) {
        dent(b, bx * Math.sin(b.yaw) + bz * Math.cos(b.yaw) >= 0, j / mb);
        crashGlass(b, bx, bz, j / mb);
    }
    return closing;
}

/**
 * Desfaz a sobreposição na proporção inversa das massas. Se um dos carros estiver
 * preso contra a parede, o outro recua tudo. A frota na faixa só muda de posição
 * no passo do trânsito: aqui podemos deslocar o segundo veículo se já estiver solto.
 */
export function separate(a, b, hit, space) {
    const ma = MASS[a.kind] ?? 1.35, mb = MASS[b.kind] ?? 1.35;
    const { nx, nz, depth } = hit;
    let db = b.loose ? depth * ma / (ma + mb) : 0;
    if (db && touches(b, b.x - nx * db, b.z - nz * db, b.yaw, space)) db = 0;
    const da = depth - db;
    if (!touches(a, a.x + nx * da, a.z + nz * da, a.yaw, space)) {
        a.x += nx * da;
        a.z += nz * da;
    } else if (db && !touches(b, b.x - nx * depth, b.z - nz * depth, b.yaw, space)) db = depth;
    if (db) {
        b.x -= nx * db;
        b.z -= nz * db;
    }
}

export const sliding = (l) => Math.hypot(l.vx, l.vz) > 0.08 || Math.abs(l.w) > 0.05;

/** Carro atingido, sem motorista no controle: desliza com as rodas travadas e gira até parar. */
export function slide(c, dt, space) {
    const l = c.loose;
    const speed = Math.hypot(l.vx, l.vz);
    const mu = surfaceAt(c.x, c.cz ?? unwarpZ(c.x, c.z)).mu;
    // Motorista sem reação: as rodas ainda giram, o carro segue o próprio rumo e perde pouco embalo.
    if (l.coast) {
        const along = l.vx * Math.sin(c.yaw) + l.vz * Math.cos(c.yaw);
        l.coast = along > 0.9 * speed && speed > 0.3;
        if (l.coast) {
            const v = Math.max(0, along - 1.3 * dt);
            l.w *= Math.exp(-0.5 * dt);
            if (v < 4) l.w *= Math.exp(-3 * dt);
            l.vx = Math.sin(c.yaw) * v;
            l.vz = Math.cos(c.yaw) * v;
        }
    }
    if (!l.coast) {
        const k = speed ? Math.max(0, speed - 6.8 * mu * dt) / speed : 0;
        l.vx *= k;
        l.vz *= k;
        l.w = Math.sign(l.w) * Math.max(0, Math.abs(l.w) - 4.6 * mu * dt);
    }
    l.age += dt;
    const x = c.x + l.vx * dt, z = c.z + l.vz * dt, yaw = c.yaw + l.w * dt;
    const disc = touches(c, x, z, yaw, space);
    if (!disc) {
        c.x = x;
        c.z = z;
        c.yaw = wrap(yaw);
    } else {
        const [nx, nz] = normalAt(space, disc, l.vx, l.vz);
        const hit = strike(c, null, { nx, nz, x: disc.x - nx * disc.r, z: disc.z - nz * disc.r });
        if (!hit) l.vx = l.vz = l.w = 0;
    }
    settle(c);
    return sliding(l);
}

/** Altura do chão sob as quatro rodas e o caimento que ela dá à carroceria. */
const wheels = {};
function footing(c) {
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    const a = c.len * 0.3, b = c.wid * 0.42;
    const at = (u, w) => {
        const x = c.x + sn * u + cs * w, z = c.z + cs * u - sn * w;
        return groundY(x, unwarpZ(x, z));
    };
    const fl = at(a, b), fr = at(a, -b), rl = at(-a, b), rr = at(-a, -b);
    wheels.y = (fl + fr + rl + rr) / 4;
    wheels.x = (rl + rr - fl - fr) / (4 * a);
    wheels.z = (fl + rl - fr - rr) / (4 * b);
    return wheels;
}

/** Pousa um carro sem motorista no terreno. */
export function settle(c) {
    const w = footing(c);
    c.cz = unwarpZ(c.x, c.z);
    c.ground = c.y = w.y;
    c.tiltX = w.x;
    c.tiltZ = w.z;
    return c;
}

// ---------- jogador ----------
/** Prepara um carro parado em qualquer pose para ser dirigido. */
export function release(c) {
    c.side ??= 0;
    c.spin ??= 0;
    c.odo ??= 0;
    c.vy = 0;
    c.stun = 0;
    c.lean = 0;
    c.foot = twoWheels(c) ? 1 : 0;
    c.tiltX = c.tiltZ = 0;
    c.pullingOut = c.end = false;
    c.cz = unwarpZ(c.x, c.z);
    c.y = c.ground = groundY(c.x, c.cz);
    c.surface = surfaceAt(c.x, c.cz);
    bearings(c);
    return c;
}

/** Campos que a sinalização, o radar, o táxi e a patrulha leem do carro. */
function bearings(c) {
    c.cz = unwarpZ(c.x, c.z);
    const east = Math.sin(c.yaw);
    if (Math.abs(east) > 0.25) c.dir = Math.sign(east);
    c.dir ||= 1;
    c.street = c.cz < ZONES.cityWalk[0] + 1 ? streetAt(c.x, c.z) : null;
    if (c.street) {
        const p = project(c, c.street);
        c.depth = p.d;
        c.offset = p.offset;
        c.outbound = Math.cos(c.yaw) > 0;
    }
    c.onRoad = c.cz > ZONES.roadN[0] - 0.5 && c.cz < ZONES.roadS[1] + 0.5;
    c.onPath = c.surface.id !== 'asfalto';
}

// Criança e contato de missão não se ferem: o carro freia sozinho e para antes deles.
function spare(c, people, dt) {
    const speed = Math.abs(c.v);
    if (speed < 0.5) return;
    const way = Math.sign(c.v);
    const sn = Math.sin(c.yaw) * way, cs = Math.cos(c.yaw) * way;
    for (const o of people) {
        if (!o.spared) continue;
        const dx = o.x - c.x, dz = o.z - c.z;
        const ahead = dx * sn + dz * cs - c.len / 2;
        const side = Math.abs(dx * cs - dz * sn);
        if (ahead < -0.4 || ahead > 1.4 + speed * speed / 18 || side > c.wid / 2 + 0.8) continue;
        c.v = way * Math.max(0, speed - 13 * dt);
        c.brake = 1;
        return;
    }
}

/**
 * Velocidade da face que toca o disco do pedestre, projetada na normal do contato.
 * u e w são as distâncias no eixo da frente e no da esquerda. Na quina, a normal
 * aponta do canto ao centro do disco. Já dentro da caixa, retrocede até a face de
 * entrada. A face mais próxima pode ser a lateral após um passo rápido de frente.
 */
export function approachSpeed(c, u, w, radius, vx, vz, sn, cs) {
    const a = Math.abs(u) - c.len / 2, b = Math.abs(w) - c.wid / 2;
    if (a > radius || b > radius) return 0;
    const along = Math.sign(u) * (vx * sn + vz * cs);
    const across = Math.sign(w) * (vx * cs - vz * sn);
    if (a < 0 && b < 0) {
        if (along <= 0) return across;
        if (across <= 0) return along;
        // Compara os tempos de penetração −a/along e −b/across sem dividir.
        return a * across >= b * along ? along : across;
    }
    if (a <= 0 || b <= 0) return a >= b ? along : across;
    const d = Math.hypot(a, b);
    return d <= radius ? (along * a + across * b) / d : 0;
}

/** Derruba quem estiver no caminho da carroceria, com motorista ou deslizando. */
export function runOver(c, people) {
    if (!people.length) return;
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    const movement = velocity(c, va);
    for (const o of people) {
        if (o.struck) continue;
        const dx = o.x - c.x, dz = o.z - c.z;
        const u = dx * sn + dz * cs, w = dx * cs - dz * sn;
        const reach = o.type === 'bike' ? 0.62 : 0.3;
        const vx = movement.x + movement.w * dz, vz = movement.z - movement.w * dx;
        const speed = approachSpeed(c, u, w, reach, vx, vz, sn, cs);
        if (speed <= 0) continue;
        if (o.spared) {
            if (!c.loose) c.v = c.side = 0;
            continue;
        }
        if (speed < 1.2) continue;
        // O corpo sai para a frente e para o lado em que foi pego.
        const kick = 0.45 * Math.sign(w) * Math.abs(w) / (c.wid / 2);
        const length = Math.hypot(vx, vz);
        o.struck = !!o.owner?.hit(o.actor, o.type, vx / length + cs * kick, vz / length - sn * kick, speed, 'car');
        if (!o.struck) continue;
        dent(c, u > 0, Math.min(5, speed * 0.24));
        if (c.loose) continue;
        if (c.victimImpact !== 'officer') c.victimImpact = o.type;
        c.impact = Math.max(c.impact, speed * 0.6);
        c.v *= o.type === 'bike' ? 0.9 : 0.94;
        c.thud = 1;
    }
}

const disc = {};
function step(c, input, cars, people, dt, space) {
    const { forward = 0, strafe = 0, jump } = input;
    const bus = c.kind === 3;
    const type = FROTA[c.kind] ?? FROTA[1];
    const two = twoWheels(c);
    // Pneu alto e tração nas quatro sentem só uma parte do piso ruim.
    const floor = c.surface === SAND && type.sink ? bog(type.sink) : c.surface.mu < 1 && type.dirt ? soften(c.surface, type.dirt) : c.surface;
    const speed = Math.abs(c.v);
    const wet = 1 - 0.22 * clamp(c.wetness || 0, 0, 1);
    // Pneu vazio tem mais arrasto, menos aderência e puxa o volante
    // para o flanco comprometido. Em marcha a ré o desvio inverte.
    const flat = c.faults & 15;
    const left = (flat & 1) + ((flat >> 2) & 1), right = ((flat >> 1) & 1) + ((flat >> 3) & 1);
    const loss = two ? (left + right) * .5 : left + right;
    const mu = floor.mu * wet * type.grip / (1 + loss * .29);
    const grip = mu * G * 0.92;

    // ---- pedais: freia até parar e só então engata a ré ----
    const braking = jump || c.v * forward < 0;
    if (forward >= 0 || jump || c.v > 0.05) c.reverseT = 0;
    else c.reverseT += dt;
    const rolling = floor.roll + floor.drag * speed * speed + loss * (.42 + .065 * speed);
    if (braking || !forward || (forward < 0 && c.reverseT < 0.16)) {
        const decel = jump ? (bus ? 6 : 7.5) * mu : braking ? type.brake * Math.abs(forward) * mu : 0.85 + 0.002 * speed * speed;
        c.v = Math.sign(c.v) * Math.max(0, speed - (decel + rolling) * dt);
    } else {
        const power = type.power * (0.45 + 0.55 * floor.mu) * (1 - 0.35 * (c.damage || 0));
        const a = forward > 0 ? power * forward - 0.55 * type.power * (speed / type.top) ** 2 : (two ? 1.6 : 3.6) * forward;
        c.v = clamp(c.v + a * dt - Math.sign(c.v) * Math.min(speed, rolling * dt), two ? -1.6 : -REVERSE, type.top);
    }
    c.brake = smooth(c.brake, braking || (forward < 0 && c.v === 0) ? 1 : 0, 16, dt);
    spare(c, people, dt);

    // ---- volante: o curso encurta com a velocidade ----
    c.steer = smooth(c.steer, clamp(strafe, -1, 1), strafe ? 7 : 11, dt);
    const base = c.len * 0.6;
    const lock = type.lock / (1 + speed * 0.045);
    c.lock = lock;
    const limit = grip * (jump ? 1.5 : 1) / Math.max(2.5, speed);
    const drift = (right - left) * .012;
    let turn = clamp(c.v * Math.tan(c.steer * lock + drift) / base, -limit, limit);
    // Volante solto na avenida: o carro acompanha a curva suave da pista.
    if (!strafe && !jump && c.onRoad && c.v > 5) {
        const off = wrap(Math.atan2(c.dir, c.dir * warpSlope(c.x, c.cz)) - c.yaw);
        if (Math.abs(off) < 0.2) turn -= clamp(off * 1.3, -0.12, 0.12);
    }
    c.stun = Math.max(0, c.stun - dt);
    // Curva à direita diminui o rumo (frente = (sen, cos), direita = (−cos, sen)).
    c.spin = smooth(c.spin, -turn, c.stun ? 2.2 : jump ? 5 : 10, dt);
    const spin = c.spin * dt;
    // O embalo continua na direção antiga enquanto a carroceria gira: vira escorregão lateral.
    const cos = Math.cos(spin), sin = Math.sin(spin);
    const v = c.v * cos - c.side * sin;
    const side = c.side * cos + c.v * sin;
    const hold = (jump ? 0.38 : c.stun ? 0.55 : 1) * mu * G * dt;
    c.v = v;
    c.side = Math.sign(side) * Math.max(0, Math.abs(side) - hold);
    c.skid = Math.abs(side);

    // ---- avanço e obstáculos fixos ----
    const yaw = c.yaw + spin;
    const sn = Math.sin(yaw), cs = Math.cos(yaw);
    let vx = sn * c.v - cs * c.side, vz = cs * c.v + sn * c.side;
    let x = c.x + vx * dt, z = c.z + vz * dt;
    // A moto deita o quanto a curva pede, φ = atan(v·ω/g); parada, o pé no chão a segura.
    if (two) {
        c.lean = smooth(c.lean || 0, clamp(Math.atan(c.v * c.spin / G), -0.85, 0.85), 9, dt);
        c.foot = smooth(c.foot || 0, speed < 0.7 && !c.vy ? 1 : 0, 9, dt);
    }
    c.contact = false;
    let fixed = touches(c, x, z, yaw, space, disc);
    for (let pass = 0; fixed && pass < 4; pass++) {
        // Encostado e acelerando, o carro empurra o móvel leve até ele ceder.
        const pace = c.push > 0.3 ? Math.max(2.8, Math.hypot(vx, vz)) : Math.hypot(vx, vz);
        const cost = pace >= 1.5 && space?.breakAt?.(disc.x, disc.z, disc.r + 0.05, pace, vx / pace, vz / pace, c);
        if (!cost) break;
        const left = Math.sqrt(Math.max(0, pace * pace - 0.55 * cost * cost)) / pace;
        c.v *= left;
        c.side *= left;
        vx *= left;
        vz *= left;
        dent(c, disc.u >= 0, 0.5 * cost);
        c.impact = Math.max(c.impact, cost + 0.16 * pace);
        c.faultImpact = Math.max(c.faultImpact, Math.min(pace, 6));
        x = c.x + vx * dt;
        z = c.z + vz * dt;
        fixed = touches(c, x, z, yaw, space, disc);
    }
    if (fixed) {
        const [nx, nz] = normalAt(space, disc, vx, vz);
        const old = c.yaw;
        c.yaw = yaw;
        const closing = strike(c, null, { nx, nz, x: disc.x - nx * disc.r, z: disc.z - nz * disc.r });
        c.yaw = old;
        c.contact = true;
        c.push = Math.abs(forward) > 0.5 && !jump && speed < 1.5 ? (c.push || 0) + dt : 0;
        if (closing > c.impact) {
            c.hitX = disc.x - nx * disc.r;
            c.hitZ = disc.z - nz * disc.r;
        }
        if (closing > 1.2) {
            c.impact = Math.max(c.impact, closing);
            c.faultImpact = Math.max(c.faultImpact, closing);
            c.stun = clamp(closing * 0.06, 0, 0.9);
        }
        // Escorrega ao longo da parede; sem espaço para girar, só anda; sem espaço para andar, só gira.
        const into = Math.min(0, vx * nx + vz * nz);
        const sx = c.x + (vx - into * nx) * dt + nx * 0.012, sz = c.z + (vz - into * nz) * dt + nz * 0.012;
        const free = [[sx, sz, yaw], [sx, sz, c.yaw], [c.x + nx * 0.03, c.z + nz * 0.03, c.yaw], [c.x, c.z, yaw]]
            .find(([px, pz, a]) => !touches(c, px, pz, a, space));
        if (free) [c.x, c.z, c.yaw] = free;
        else if (touches(c, c.x, c.z, c.yaw, space)) unstick(c, space);
        c.yaw = wrap(c.yaw);
    } else {
        if (speed > 1.5) c.push = 0;
        c.odo += Math.hypot(x - c.x, z - c.z) * Math.sign(c.v);
        c.x = x;
        c.z = z;
        c.yaw = wrap(yaw);
    }

    // ---- outros carros ----
    for (let i = 0; i < cars.length; i++) {
        let o = cars[i];
        const hit = overlap(c, o);
        if (!hit) continue;
        const moving = Math.hypot(velocity(c, va).x, va.z) > 0.6 && (va.x * -hit.nx + va.z * -hit.nz) > 0.2;
        // O trânsito pode trocar o carro atingido por um corpo solto, que desliza e gira.
        if (!o.loose) o = cars[i] = o.onStrike?.(o, c, hit) ?? o;
        const closing = strike(c, o, hit);
        // Um carro largado não guarda o empurrão: sem isto os dois velocímetros subiam sem sair do lugar.
        if (o.wreck && !o.loose && !o.hunt) o.v = o.side = o.spin = 0;
        if (closing > 0) {
            c.contact = true;
            if (closing > c.impact) {
                c.hitX = hit.x;
                c.hitZ = hit.z;
            }
            // O alvo real da pancada acompanha a troca para a carcaça, inclusive
            // quando há vários subpassos ou um segundo contato no mesmo quadro.
            if (closing > 1.5 && closing > c.hitSpeed) {
                c.hitVehicle = o;
                c.hitSpeed = closing;
            }
            c.stun = Math.max(c.stun, clamp(closing * 0.07, 0, 1.1));
            if (moving) reportHit(c, o, closing);
            else c.impact = Math.max(c.impact, closing);
            o.onCrash?.(o, closing);
        }
        separate(c, o, hit, space);
    }
    runOver(c, people);

    c.cz = unwarpZ(c.x, c.z);
    c.surface = surfaceAt(c.x, c.cz);
    ride(c, dt);
}

/** Preso dentro de algo (porta de setor recém-montado, móvel que voltou): sai pelo lado mais curto. */
function unstick(c, space) {
    for (let d = 0.25; d < 4; d += 0.25) for (let k = 0; k < 12; k++) {
        const x = c.x + Math.cos(k * Math.PI / 6) * d, z = c.z + Math.sin(k * Math.PI / 6) * d;
        if (!touches(c, x, z, c.yaw, space)) {
            c.x = x;
            c.z = z;
            c.v = c.side = c.spin = 0;
            return;
        }
    }
}

/** Altura, caimento e suspensão: as rodas seguem o chão; em degrau alto o carro sai do chão e cai. */
function ride(c, dt) {
    const foot = footing(c);
    c.ground = groundY(c.x, c.cz);
    const goal = foot.y;
    if (c.y > goal + 0.09 || c.vy < 0) {
        c.vy -= G * dt;
        c.y += c.vy * dt;
        if (c.y <= goal) {
            const drop = -c.vy;
            c.y = goal;
            c.vy = 0;
            if (drop > 1.6) {
                c.bounce = 0.28;
                c.impact = Math.max(c.impact, drop * 0.8);
            }
        }
    } else {
        const rise = goal - c.y;
        if (rise > 0.05 && !c.bounce) {
            c.bounce = 0.28;
            c.v *= 0.94;
        }
        c.y = smooth(c.y, goal, 22, dt);
    }
    c.bounce = Math.max(0, c.bounce - dt);
    const rough = Math.min(1, Math.abs(c.v) / 9) * (c.surface.mu < 0.7 ? 0.012 : 0);
    const wave = rough * Math.sin(c.odo * 2.3) + 0.03 * Math.sin(Math.PI * c.bounce / 0.28);
    c.tiltX = smooth(c.tiltX, foot.x + wave, 14, dt);
    c.tiltZ = smooth(c.tiltZ, foot.z + rough * Math.cos(c.odo * 1.7), 14, dt);
}

const crowd = [];
const fleet = [];
/** Avança o carro do jogador. `obstacles` traz carros (com `wid`) e pessoas. */
export function driveFree(c, dt, input, obstacles, space = null) {
    c.impact = c.rearImpact || 0;
    c.hitVehicle = null;
    c.hitSpeed = 0;
    c.hitX = c.hitZ = undefined;
    c.victimImpact = null;
    c.policeImpact = c.faultImpact = c.rearImpact = c.thud = 0;
    if (dt <= 0) return c;
    crowd.length = fleet.length = 0;
    for (const o of obstacles) (o.wid ? fleet : crowd).push(o);
    const { x, z, v } = c;
    const n = substeps(c, dt);
    for (let i = 0; i < n; i++) step(c, input, fleet, crowd, dt / n, space);
    bearings(c);
    c.vx = (c.x - x) / dt;
    c.vz = (c.z - z) / dt;
    c.pitch = smooth(c.pitch, clamp((c.v - v) / dt, -11, 6) * 0.0032, 9, dt);
    c.roll = smooth(c.roll, clamp(c.spin * c.v, -9, 9) * -0.0052, 7, dt);
    return c;
}

/** Vaga ao lado de um carro parado em qualquer pose para quem desce: porta do motorista primeiro. */
export function besideCar(c, space, taken, first = c.kind === 3 ? -1 : 1) {
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    const r = 0.28;
    const free = (x, z) => !space?.solid(x, z, r) && !terrainStops(x, z, r) && !(seaDepth(unwarpZ(x, z), x) > 0.26) && !taken?.(x, z, r);
    const door = c.kind === 3 ? 4.9 : 0.35;
    // Esquerda do carro = (cos, −sen). O ônibus abre as portas do lado direito.
    for (const w of [first, -first]) for (const gap of [0.55, 0.9, 1.4]) for (const u of [door, door - 0.8, door + 0.8, -door]) {
        const off = w * (c.wid / 2 + gap);
        const x = c.x + sn * u + cs * off, z = c.z + cs * u - sn * off;
        if (free(x, z)) return { x, z, yaw: c.yaw, side: w };
    }
    for (const u of [-1, 1]) for (const gap of [0.6, 1.2]) {
        const d = u * (c.len / 2 + gap);
        const x = c.x + sn * d, z = c.z + cs * d;
        if (free(x, z)) return { x, z, yaw: c.yaw, side: 0 };
    }
    return null;
}
