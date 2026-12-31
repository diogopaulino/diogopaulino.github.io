/**
 * Direção na avenida. x e cz estão no corte canônico de trânsito (metros). A câmera
 * e o desenho usam z real. v é a velocidade assinada (m/s), positiva para a frente.
 * O motorista controla a posição lateral dentro da pista e o carro segue a curva da
 * via quando o volante volta ao centro. A marcha a ré inverte também o esterço.
 */
import { LAND_Y, WALK_WEST, WALK_EAST, ZONES, warpSlope, warpZ } from './config.js';

const road = (dir) => dir > 0 ? ZONES.roadS : ZONES.roadN;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = (n, goal, k, dt) => n + (goal - n) * (1 - Math.exp(-k * dt));
const curb = (dir) => dir > 0 ? ZONES.roadS[1] : ZONES.roadN[0];

export function atCurb(dir) {
    return curb(dir) - dir * 1.15;
}

export function driver(x, dir, len, wid) {
    const cz = atCurb(dir);
    return {
        x, dir, cz, len, wid, y: LAND_Y - 0.14, z: warpZ(x, cz),
        yaw: Math.atan2(dir, dir * warpSlope(x, cz)),
        v: 0, vx: 0, vz: 0, steer: 0, brake: 0, impact: 0, reverseT: 0, pitch: 0, roll: 0,
        pullingOut: true, contact: false, end: false, passenger: false,
        frontDent: 0, rearDent: 0, damage: 0, rearImpact: 0, scrapeT: 0
    };
}

/**
 * Volume em planta com folga nos para-choques. Os pedestres atravessam sem parar
 * uma vez na pista, então reservamos também o espaço para o próximo passo deles.
 */
function blocked(c, x, z, obstacles) {
    for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        // Para os pedestres de life.js, len mede o percurso inteiro da travessia.
        const length = o.wid ? o.len : 0.8;
        if (Math.abs(o.x - x) > (c.len + length) * 0.5 + 0.18) continue;
        const side = o.cz - z;
        const gap = (c.wid + (o.wid ?? 0.8)) * 0.5 + 0.12;
        if (Math.abs(side) < gap || (!o.wid && Math.abs(side + o.vz * 0.75) < gap)) return o;
    }
    return null;
}

// Massas aproximadas em toneladas. Ao encostar em fila sem velocidade relativa
// não há dano. A deformação plástica cresce com a energia dissipada (Δv²).
const MASS = [1.1, 1.35, 1.68, 11.7];
function dent(c, front, delta) {
    if (delta < 1.5) return;
    const key = front ? 'frontDent' : 'rearDent';
    c[key] = Math.min(1, (c[key] || 0) + (delta / 13) ** 2);
    c.damage = Math.min(1, (c.frontDent || 0) + (c.rearDent || 0));
}

/** Choque longitudinal com restituição de 6%. A energia que sobra empurra
 * o carro atingido; a vaga e os freios de estacionamento são barreiras fixas.
 * A simulação nunca empurra uma pessoa nem inverte a marcha de um veículo. */
export function collide(c, other) {
    const front = (other.x - c.x) * c.dir > 0;
    const sign = front ? 1 : -1;
    const moving = other.v !== undefined;
    const closing = (c.v - (other.v || 0)) * sign;
    if (closing <= 0) return;
    const a = MASS[c.kind] ?? 1.35;
    const b = MASS[other.kind] ?? 1.35;
    const impulse = moving ? 1.06 * closing * a * b / (a + b) : closing * a;
    const after = c.v - sign * impulse / a;
    c.v = c.v < 0 ? Math.min(0, after) : Math.max(0, after);
    if (moving) other.v = Math.max(0, other.v + sign * impulse / b);
    if (front || c.reverseT > 0) c.impact = Math.max(c.impact, closing);
    else c.rearImpact = Math.max(c.rearImpact, closing);
    dent(c, front, impulse / a);
    dent(other, !front, impulse / b);
}

/** Uma troca de faixa reserva tanto a origem quanto o destino. Conferir o vão
 * na frente e atrás, incluindo quem se aproxima pelo outro lado do anel. */
export function mergeSafe(c, cars, vehicle, span) {
    const target = c.lane.other;
    for (let i = 0; i < cars.length + (vehicle ? 1 : 0); i++) {
        const o = cars[i] ?? vehicle;
        if (o === c || o.dir !== c.dir) continue;
        if (o === vehicle ? Math.abs(target.z - o.cz) > 2.4 : o.lane !== target && o.from !== target) continue;
        let dx = (o.x - c.x) * c.dir;
        if (Math.abs(dx) > span / 2) dx -= Math.sign(dx) * span;
        const gap = Math.abs(dx) - (o.len + c.len) / 2;
        const follower = dx > 0 ? c.v : o.v;
        const closing = dx > 0 ? c.v - o.v : o.v - c.v;
        if (gap < 3 + follower * 0.8 + Math.max(0, closing) * 1.4) return false;
    }
    return true;
}

/** Freio de emergência na faixa. Começa a reduzir quando a distância livre
 * cai abaixo de v² / (2a), com a = 8 m/s² e 1,2 m de folga para o pedestre. */
function yieldToPeople(c, obstacles, previous, dt) {
    const speed = Math.abs(c.v);
    const dir = Math.sign(c.v) * c.dir;
    for (const p of obstacles) {
        if (p.wid) continue;
        const d = (p.x - c.x) * dir;
        const gap = d - c.len * 0.5 - 1.2;
        if (d <= 0 || gap > speed * speed / 16) continue;
        const side = p.cz - c.cz;
        const soon = side + p.vz * Math.min(1.5, Math.max(0, gap) / Math.max(1, speed));
        if (Math.min(Math.abs(side), Math.abs(soon)) > c.wid * 0.5 + 0.65 && side * soon > 0) continue;
        c.v = Math.sign(c.v) * Math.max(0, previous - 10 * dt);
        c.brake = 1;
        return;
    }
}

/** Retorno assistido: precisa caber na pista oposta, sem cortar a frente de quem vem. */
export function returnLane(c, obstacles) {
    if (Math.abs(c.v) > 1) return false;
    const dir = -c.dir;
    const z = road(dir);
    const w = (z[1] - z[0]) / 3;
    for (const lane of [0.5, 1.5]) {
        const cz = curb(dir) - dir * (3 - lane) * w;
        if (blocked(c, c.x, cz, obstacles)) continue;
        if (obstacles.some((o) => o.wid && o.dir === dir && Math.abs(o.cz - cz) < 2.5 && (c.x - o.x) * dir > 0
            && (c.x - o.x) * dir < (o.len + c.len) / 2 + 2 + o.v * 1.5)) continue;
        const { passenger, frontDent, rearDent, damage } = c;
        Object.assign(c, driver(c.x, dir, c.len, c.wid), {
            cz, z: warpZ(c.x, cz), yaw: Math.atan2(dir, dir * warpSlope(c.x, cz)),
            passenger, pullingOut: false, frontDent, rearDent, damage
        });
        return true;
    }
    return false;
}

function step(c, input, obstacles, dt) {
    const { forward = 0, strafe = 0, jump } = input;
    const v = Math.abs(c.v);
    // Resistência de rolamento + arrasto quadrático. Frear até parar antes de
    // engatar a ré (0,3 s com o freio pressionado), para facilitar o desembarque.
    const braking = jump || c.v * forward < 0;
    if (forward >= 0 || jump || c.v > 0) c.reverseT = 0;
    else c.reverseT += dt;
    if (braking || !forward || (forward < 0 && c.reverseT < 0.3)) {
        const decel = jump ? 11 : braking ? 9 * Math.abs(forward) : 0.85 + 0.002 * v * v;
        c.v = Math.sign(c.v) * Math.max(0, v - decel * dt);
    } else {
        const a = forward > 0 ? 5.4 * forward - 0.0072 * v * v : 3 * forward;
        c.v = clamp(c.v + a * dt, -4.5, 28);
    }
    c.brake = smooth(c.brake, braking || (forward < 0 && c.v === 0) ? 1 : 0, 16, dt);
    if (c.v && !jump) yieldToPeople(c, obstacles, v, dt);

    // Ao arrancar da vaga, alinhar com a primeira faixa. Entre dois carros
    // próximos, a assistência termina a manobra mesmo sem espaço à frente.
    const dir = c.dir;
    const [lo, hi] = road(dir);
    const mid = (lo + hi) / 2;
    const leaving = c.pullingOut && c.v > 0;
    const hand = leaving ? -1 : strafe;
    c.steer = smooth(c.steer, hand, hand ? 9 : 14, dt);
    const speed = Math.abs(c.v);
    const slope = warpSlope(c.x, c.cz);
    const limit = leaving ? 3 : 4.6;
    const lateral = c.steer * Math.sign(c.v) * Math.min(limit, Math.max(speed * 0.55, c.contact ? 1.35 : 0));
    const margin = c.wid / 2 + 0.18;
    let cz = clamp(c.cz + lateral * dir * dt, lo + margin, hi - margin);
    if (leaving && (cz - mid) * dir < 0) cz = mid;
    const old = c.cz;
    c.scrapeT = Math.max(0, c.scrapeT - dt);
    if (cz !== old) {
        const side = blocked(c, c.x, cz, obstacles);
        if (!side) c.cz = cz;
        else if (side.wid && !leaving && !c.scrapeT && Math.abs(lateral) > 1.5) {
            // Raspar de lado tira só parte da velocidade e rebate o volante.
            c.impact = Math.max(c.impact, Math.abs(lateral));
            c.v *= 0.88;
            c.steer *= -0.24;
            c.scrapeT = 0.45;
        }
    }
    if (c.pullingOut && (c.cz - mid) * dir <= 0.05) {
        c.pullingOut = false;
        c.steer = 0;
    }

    // Separar deslocamentos permite sair de uma batida de frente esterçando.
    // Não atravessa a guia, o canteiro, veículos parados nem a multidão.
    const dx = (dir * c.v * dt) / Math.sqrt(1 + slope * slope);
    const x = clamp(c.x + dx, WALK_WEST, WALK_EAST);
    c.end = x === WALK_WEST || x === WALK_EAST;
    const hit = blocked(c, x, c.cz, obstacles);
    c.contact = !!hit;
    if (hit) {
        if (hit.wid) collide(c, hit);
        else c.v = 0;
        c.brake = 1;
    } else {
        c.x = x;
        if (c.end) c.v = 0;
    }
    c.z = warpZ(c.x, c.cz);
    const lean = c.cz === old ? 0 : clamp(lateral / Math.max(6, speed), -0.32, 0.32) * Math.sign(c.v);
    c.yaw = smooth(c.yaw, Math.atan2(dir, dir * (slope + lean)), 12, dt);
    c.roll = smooth(c.roll, lean * 0.09, 8, dt);
}

/** Subpassos de até 1/60 s (avanço < 47 cm); nenhuma alocação no caminho quente. */
export function driveCar(c, dt, input, obstacles) {
    c.impact = c.rearImpact;
    c.rearImpact = 0;
    if (dt <= 0) return c;
    const x = c.x;
    const z = c.z;
    const v = c.v;
    const n = Math.ceil(dt * 60);
    for (let i = 0; i < n; i++) step(c, input, obstacles, dt / n);
    c.vx = (c.x - x) / dt;
    c.vz = (c.z - z) / dt;
    c.pitch = smooth(c.pitch, clamp((c.v - v) / dt, -11, 6) * 0.0017, 9, dt);
    return c;
}
