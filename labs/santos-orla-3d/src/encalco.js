/**
 * Viatura fora da faixa. Quando o suspeito sai da pista, entra na contramão ou para longe dela,
 * a patrulha deixa a fila do trânsito e segue com a mesma física do carro do jogador (livre.js):
 * calçadão, jardim, areia e transversais, batendo, derrapando e quebrando o que for leve.
 *
 * Destino: o suspeito quando visto; senão, o último ponto informado pelo rádio. Há dois desvios:
 *   transversal   entra e sai pela boca da rua, que é a única abertura entre os prédios
 *   areia         passa pela rampa mais próxima da mureta
 * Entre obstáculos, uma busca em largura numa malha de 2 m (±40 m), refeita a cada 1,2 s, dá o
 * caminho livre; a viatura mira o ponto mais adiante que enxerga dele.
 * Volante: a cada 0,12 s compara sete arcos de até 16 m e fica com o de menor custo
 *   custo = distância do fim do arco ao destino + 26·(parte do arco bloqueada) + 0,8·|volante|
 * Velocidade: de carro, a do suspeito + 3 + 0,3·L, entre 11 + L e 18 + 1,6·L m/s. Atrás de
 *   quem está a pé, 9 + 0,7·L, para chegar sem atropelar o calçadão. A moto anda 2 m/s a mais.
 * Preso por 0,9 s com o pé no acelerador, dá ré com o volante invertido.
 */
import { WALK_EAST, WALK_WEST, ZONES, unwarpZ, warpZ } from './config.js';
import { isOpening } from './terrain.js';
import { twoWheels } from './frota.js';
import { project, streetAt } from './travessas.js';
import { driveFree, release, terrainStops, touches } from './livre.js';

const ARCS = [0, 0.3, -0.3, 0.62, -0.62, 1, -1];
const REACH = 150;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const inland = (z) => z < ZONES.cityWalk[0];

/** O alvo está onde o trânsito não alcança, ou no sentido contrário ao da viatura? */
export function strayed(state, target, dir) {
    if (!state.level) return false;
    const cz = unwarpZ(state.x, state.z);
    if (cz < ZONES.roadN[0] - 1 || cz > ZONES.roadS[1] + 1.2) return !!target.vehicle || inland(cz) || cz > ZONES.garden[0];
    return !!target.vehicle && state.seen && dir !== state.dir;
}

export function hunt(w) {
    for (const k of ['steer', 'reverseT', 'pitch', 'roll', 'impact', 'faultImpact', 'rearImpact', 'wetness', 'bounce']) w[k] = 0;
    release(w);
    w.hunt = { strafe: 0, think: 0, stuck: 0, back: 0, age: 0, lost: 0 };
    w.wait = 0;
    return w;
}

export const inReach = (p, state) => Math.hypot(p.x - state.x, p.z - state.z) < REACH;

function ramp(x) {
    for (let d = 0; d < 260; d += 2) for (const s of [1, -1]) {
        const at = x + s * d;
        if (at > WALK_WEST + 4 && at < WALK_EAST - 4 && isOpening(at - 1.1) && isOpening(at + 1.1)) return at;
    }
    return x;
}

const goal = {};
function destination(w, state, target) {
    const car = target.vehicle;
    const lead = state.seen && car ? 0.55 : 0;
    goal.x = state.seen ? target.x + lead * (car?.vx || 0) : state.x;
    goal.z = state.seen ? target.z + lead * (car?.vz || 0) : state.z;
    goal.final = true;
    const there = unwarpZ(goal.x, goal.z);
    const mine = inland(w.cz) ? streetAt(w.x, w.z) : null;
    const theirs = inland(there) ? streetAt(goal.x, goal.z) : null;
    const via = (street, d) => {
        const { points } = street;
        let i = 1;
        while (i < points.length - 1 && points[i].d < d) i++;
        const a = points[i - 1], b = points[i];
        const k = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d)));
        goal.x = a.x + (b.x - a.x) * k;
        goal.z = a.z + (b.z - a.z) * k;
        goal.final = false;
    };
    if (mine && mine !== theirs) {
        const at = project(w, mine).d;
        if (at > 9) via(mine, at - 9);
        else {
            goal.x = mine.x + Math.sign(goal.x - mine.x) * 7;
            goal.z = warpZ(goal.x, (ZONES.roadN[0] + ZONES.roadN[1]) / 2);
            goal.final = false;
        }
    } else if (mine) {
        const a = project(w, mine).d, b = project(goal, mine).d;
        if (Math.abs(b - a) > 14) via(mine, a + Math.sign(b - a) * 11);
    } else if (theirs) {
        if (Math.abs(w.x - theirs.x) > 9 || w.cz > ZONES.roadN[1]) {
            goal.x = theirs.x;
            goal.z = warpZ(theirs.x, ZONES.roadN[0] + 3);
        } else via(theirs, 12);
        goal.final = false;
    } else if ((w.cz > ZONES.wall) !== (there > ZONES.wall)) {
        // Fica com a mesma rampa até cruzar: trocar a cada metro faria a viatura ir e voltar.
        const h = w.hunt;
        if (h.ramp == null || Math.abs(w.x - h.ramp) > 90) h.ramp = ramp(w.x + (goal.x - w.x) * 0.35);
        const out = there > ZONES.wall;
        const near = Math.abs(w.x - h.ramp) < 26;
        goal.x = h.ramp;
        goal.z = warpZ(h.ramp, ZONES.wall + (near === out ? 7 : -7));
        goal.final = false;
    }
    if ((w.cz > ZONES.wall) === (there > ZONES.wall)) w.hunt.ramp = null;
    return goal;
}

// Malha local, reaproveitada entre as viaturas.
const SIDE = 41, HALF = 20, CELL = 2;
const queue = new Int16Array(SIDE * SIDE);
const parent = new Int16Array(SIDE * SIDE);
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const shut = (space, x, z) => !!space?.solid(x, z, 1.15) || terrainStops(x, z, 1.15);
function open(space, ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.1);
    for (let i = 1; i <= n; i++) if (shut(space, ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
    return true;
}
/** Troca o destino por um ponto visível do caminho livre até ele. */
function thread(w, to, dt, space) {
    const h = w.hunt;
    h.plan = (h.plan || 0) - dt;
    if (h.plan <= 0) {
        h.plan = 1.2;
        h.path = null;
        const d = Math.hypot(to.x - w.x, to.z - w.z);
        const k = Math.min(1, 30 / d);
        if (!open(space, w.x, w.z, w.x + (to.x - w.x) * k, w.z + (to.z - w.z) * k)) {
            parent.fill(-1);
            const px = (i) => w.x + (i % SIDE - HALF) * CELL, pz = (i) => w.z + (Math.floor(i / SIDE) - HALF) * CELL;
            const first = HALF * SIDE + HALF;
            parent[first] = first;
            queue[0] = first;
            let size = 1, best = first, score = d;
            for (let q = 0; q < size && score > 2.5; q++) {
                const from = queue[q], cx = from % SIDE, cz = Math.floor(from / SIDE);
                for (const [dx, dz] of STEPS) {
                    const nx = cx + dx, nz = cz + dz, i = nz * SIDE + nx;
                    if (nx < 0 || nz < 0 || nx >= SIDE || nz >= SIDE || parent[i] !== -1) continue;
                    if (shut(space, px(i), pz(i))) { parent[i] = -2; continue; }
                    parent[i] = from;
                    queue[size++] = i;
                    const left = Math.hypot(to.x - px(i), to.z - pz(i));
                    if (left < score) { score = left; best = i; }
                }
            }
            h.path = [];
            for (let i = best; i !== first; i = parent[i]) h.path.push({ x: px(i), z: pz(i) });
        }
    }
    if (!h.path?.length) return to;
    const at = h.path.find((p) => Math.hypot(p.x - w.x, p.z - w.z) < 24 && open(space, w.x, w.z, p.x, p.z)) ?? h.path.at(-1);
    to.x = at.x;
    to.z = at.z;
    to.final = false;
    return to;
}

const pose = {};
function choose(w, to, space, obstacles) {
    const speed = Math.max(4, Math.abs(w.v));
    const length = Math.min(16, 5 + speed * 0.8);
    const base = w.len * 0.6;
    const tight = Math.min(0.6 / (1 + speed * 0.045), Math.atan(base * 5.2 / (speed * speed)));
    let best = 0, least = Infinity;
    for (const s of ARCS) {
        let x = w.x, z = w.z, yaw = w.yaw, clear = length;
        const bend = -Math.tan(s * tight) / base;
        for (let d = 1.6; d <= length; d += 1.6) {
            yaw += bend * 1.6;
            x += Math.sin(yaw) * 1.6;
            z += Math.cos(yaw) * 1.6;
            const hit = touches(w, x, z, yaw, space, pose) || obstacles.some((o) => o !== w && o.wid && (o.x - x) ** 2 + (o.z - z) ** 2 < 5.3);
            if (hit) { clear = d - 1.6; break; }
        }
        const turnLeft = Math.abs(wrap(Math.atan2(to.x - x, to.z - z) - yaw));
        const cost = Math.hypot(to.x - x, to.z - z) + 26 * (1 - clear / length) + 0.8 * Math.abs(s) + 3 * turnLeft;
        if (cost < least) { least = cost; best = s; }
    }
    w.hunt.free = least;
    return best;
}

const input = {};
/** Um quadro da viatura solta. Devolve true quando ela desiste. */
export function pursue(w, dt, state, target, space, obstacles) {
    const h = w.hunt;
    h.age += dt;
    const to = thread(w, destination(w, state, target), dt, space);
    const d = Math.hypot(to.x - w.x, to.z - w.z);
    const car = target.vehicle;
    const pace = car ? Math.abs(car.v) : target.speed || 0;
    w.responding = true;
    w.role = to.final ? 'chase' : 'search';
    if ((h.think -= dt) <= 0) {
        h.think = 0.12;
        h.strafe = choose(w, to, space, obstacles);
    }
    const bearing = wrap(Math.atan2(to.x - w.x, to.z - w.z) - w.yaw);
    const bike = twoWheels(w);
    const cap = (bike ? 2 : 0) + (car ? Math.min(18 + state.level * 1.6, Math.max(11 + state.level, pace + 3 + state.level * 0.3)) : 9 + state.level * 0.7);
    let top = cap * (w.surface?.mu < 0.7 ? 0.82 : 1);
    if (!to.final) top = Math.min(top, 5 + d * 0.55);
    if (Math.abs(bearing) > 0.6) top = Math.min(top, 7.5);
    // A moto escolta a 7 m: encostar num carro derruba o piloto.
    if (bike && car && to.final) top = Math.min(top, Math.max(0, pace + (d - 7) * 0.7));
    // A pé, para ao alcance de um desembarque. De carro parado, encosta e bloqueia.
    const stop = to.final && (pace < 2.5 || !car) ? (car ? 6.4 : 8.5) : -1;
    if (stop > 0) top = Math.min(top, Math.sqrt(Math.max(0, 2 * 5 * (d - stop))));
    input.jump = false;
    input.strafe = h.strafe;
    input.forward = w.deployed || top < 0.4 ? 0 : w.v > top + 1.5 ? -0.7 : w.v > top ? 0 : 1;
    if (w.deployed || top < 0.4) input.jump = true;
    if (h.back > 0) {
        h.back -= dt;
        input.jump = false;
        input.forward = -1;
        input.strafe = -h.turn;
        if (h.back <= 0) h.stuck = h.think = 0;
    } else if (input.forward > 0 && Math.abs(w.v) < 0.9) {
        h.stuck += dt;
        if (h.stuck > 0.9) {
            h.back = 1.3;
            h.turn = Math.sign(bearing) ? -Math.sign(bearing) : 1;
            h.lost++;
        }
    } else h.stuck = Math.max(0, h.stuck - dt);
    driveFree(w, dt, input, obstacles, space);
    if (to.final && d < 20) h.lost = 0;
    return h.lost > 7;
}
