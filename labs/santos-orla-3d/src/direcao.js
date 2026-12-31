/**
 * Direção na avenida. x e cz estão no corte canônico de trânsito (metros). A câmera
 * e o desenho usam z real. v é a velocidade assinada (m/s), positiva para a frente.
 * O motorista controla a posição lateral dentro da pista e o carro segue a curva da
 * via quando o volante volta ao centro. A marcha a ré inverte também o esterço.
 */
import { LAND_Y, WALK_WEST, WALK_EAST, ZONES, groundY, warpSlope, warpZ } from './config.js';

const road = (dir) => dir > 0 ? ZONES.roadS : ZONES.roadN;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = (n, goal, k, dt) => n + (goal - n) * (1 - Math.exp(-k * dt));
const curb = (dir) => dir > 0 ? ZONES.roadS[1] : ZONES.roadN[0];

export function atCurb(dir) {
    return curb(dir) - dir * 1.15;
}

/** Mesmas restrições na listagem de partidas e na reconstrução do tráfego. */
export function validVehicle(info) {
    if (!info) return false;
    const { x, z, dir, kind, tint, frontDent, rearDent, plateId, police } = info;
    return Number.isFinite(x) && x >= WALK_WEST && x <= WALK_EAST && Number.isFinite(z) && (dir === 1 || dir === -1)
        && Number.isInteger(kind) && kind >= 0 && kind <= 3 && typeof police === 'boolean' && (!police || kind === 2)
        && Number.isInteger(plateId) && plateId >= 0 && plateId <= 5000000
        && Number.isInteger(tint) && tint >= 0 && tint <= 0xffffff
        && [frontDent, rearDent].every(d => Number.isFinite(d) && d >= 0 && d <= 1);
}

export function driver(x, dir, len, wid) {
    const cz = atCurb(dir);
    return {
        x, dir, cz, len, wid, y: LAND_Y - 0.14, z: warpZ(x, cz),
        yaw: Math.atan2(dir, dir * warpSlope(x, cz)),
        v: 0, vx: 0, vz: 0, steer: 0, brake: 0, impact: 0, reverseT: 0, pitch: 0, roll: 0,
        pullingOut: true, contact: false, end: false, passenger: false,
        frontDent: 0, rearDent: 0, damage: 0, rearImpact: 0, scrapeT: 0, policeImpact: 0, faultImpact: 0,
        victimImpact: null, onPath: false, curbT: 0, bounce: 0, ground: LAND_Y - 0.14
    };
}

/**
 * Volume em planta com folga nos para-choques. Os pedestres atravessam sem parar
 * uma vez na pista, então reservamos também o espaço para o próximo passo deles.
 */
function blocked(c, x, z, obstacles, accelerate = false) {
    for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        if (o.struck) continue;
        // Para os pedestres de life.js, len mede o percurso inteiro da travessia.
        const length = o.wid ? o.len : o.type === 'bike' ? 1.65 : 0.8;
        if (Math.abs(o.x - x) > (c.len + length) * 0.5 + 0.18) continue;
        const side = o.cz - z;
        const gap = (c.wid + (o.wid ?? 0.8)) * 0.5 + 0.12;
        // Depois de assumir o volante no trânsito, a folga pode ser menor
        // que a margem de segurança. Sempre deixar afastar os para-choques.
        if (o.wid && (Math.abs(o.x - x) > Math.abs(o.x - c.x) || Math.abs(side) > Math.abs(o.cz - c.cz))) continue;
        // O acelerador mantido cancela a assistência. Só há impacto quando
        // os volumes se tocam, nunca na posição prevista da travessia.
        if (accelerate && o.actor) {
            if (Math.abs(side) >= gap) continue;
            const speed = Math.abs(c.v);
            if (speed < 1.5) return o;
            const dir = Math.sign(c.v);
            o.struck = o.owner.hit(o.actor, o.type, Math.sin(c.yaw) * dir, Math.cos(c.yaw) * dir, speed);
            if (o.struck) {
                if (c.victimImpact !== 'officer') c.victimImpact = o.type;
                c.impact = Math.max(c.impact, speed * 0.6);
                c.v *= o.type === 'bike' ? 0.82 : 0.88;
            }
            continue;
        }
        if (Math.abs(side) < gap || (!o.wid && Math.abs(side + o.vz * 0.75) < gap)) return o;
    }
    return null;
}

// Discos sobrepostos ao longo da carroceria, usando a mesma grade do pedestre.
// A peça que cede retira energia do carro. O que estiver atrás ainda barra o avanço.
function streetFurniture(c, x, cz, space, side = false) {
    if (!space || cz + c.wid * 0.5 < ZONES.roadS[1]) return false;
    const radius = c.wid / 2;
    const length = c.len - 2 * radius;
    const n = Math.max(1, Math.ceil(length / radius));
    for (let k = 0; k <= n; k++) {
        const px = x + (k / n - 0.5) * length;
        const z = warpZ(px, cz);
        if (!space.solid(px, z, radius)) continue;
        const speed = Math.abs(c.v) * (side ? 0.6 : 1);
        const cost = speed >= 3 && space.breakAt?.(px, z, radius, speed, Math.sign(c.v) * c.dir);
        if (!cost) return true;
        c.v = Math.sign(c.v) * Math.sqrt(Math.max(0, c.v * c.v - 0.8 * cost * cost)) * 0.94;
        dent(c, (px - x) * c.dir >= 0, 0.61 * cost);
        c.impact = Math.max(c.impact, cost + 0.16 * speed);
        c.faultImpact = Math.max(c.faultImpact, speed);
        if (space.solid(px, z, radius)) return true;
    }
    return false;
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

// A IA também pode atingir o carro do jogador. Som e suspensão respondem
// aos dois casos, mas só uma manobra do jogador gera infração.
function reportHit(c, other, closing) {
    c.impact = Math.max(c.impact, closing);
    if (c.faultImpact === undefined) return;
    c.faultImpact = Math.max(c.faultImpact, closing);
    if (other.police) c.policeImpact = Math.max(c.policeImpact, closing);
}

/** Choque longitudinal com restituição de 6%. A energia que sobra empurra
 * o carro atingido; a vaga e os freios de estacionamento são barreiras fixas.
 * A simulação nunca empurra uma pessoa nem inverte a marcha de um veículo. */
export function collide(c, other) {
    const front = (other.x - c.x) * c.dir > 0;
    const reverse = c.v < 0;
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
    if (front || reverse) reportHit(c, other, closing);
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
function yieldToPeople(c, obstacles, previous, dt, accelerate) {
    const speed = Math.abs(c.v);
    const dir = Math.sign(c.v) * c.dir;
    for (const p of obstacles) {
        if (p.wid || p.struck || (accelerate && p.actor)) continue;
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
    if (Math.abs(c.v) > 1 || c.onPath) return false;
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

function step(c, input, obstacles, dt, space) {
    const { forward = 0, strafe = 0, jump } = input;
    const bus = c.kind === 3;
    const v = Math.abs(c.v);
    // Resistência de rolamento + arrasto quadrático. Frear até parar antes de
    // engatar a ré (0,3 s com o freio pressionado), para facilitar o desembarque.
    const braking = jump || c.v * forward < 0;
    if (forward >= 0 || jump || c.v > 0) c.reverseT = 0;
    else c.reverseT += dt;
    if (braking || !forward || (forward < 0 && c.reverseT < 0.3)) {
        const decel = jump ? (bus ? 8 : 11) : braking ? (bus ? 6.5 : 9) * Math.abs(forward) : 0.85 + 0.002 * v * v;
        c.v = Math.sign(c.v) * Math.max(0, v - decel * dt);
    } else {
        const power = bus ? 2.4 : 5.4;
        const a = forward > 0 ? power * forward - (c.onPath ? 0.024 : 0.0072) * v * v : 3 * forward;
        c.v = clamp(c.v + a * dt, -4.5, 28);
    }
    c.brake = smooth(c.brake, braking || (forward < 0 && c.v === 0) ? 1 : 0, 16, dt);
    const accelerate = !jump && forward * c.v > 0;
    if (c.v && !jump) yieldToPeople(c, obstacles, v, dt, accelerate);

    // Ao arrancar da vaga, alinhar com a primeira faixa. Entre dois carros
    // próximos, a assistência termina a manobra mesmo sem espaço à frente.
    const dir = c.dir;
    const [lo, hi] = road(dir);
    const mid = (lo + hi) / 2;
    if (dir > 0 && strafe > 0.75 && forward > 0) c.pullingOut = false;
    const leaving = c.pullingOut && c.v > 0;
    const hand = leaving ? -1 : strafe;
    c.steer = smooth(c.steer, hand, hand ? 9 : 14, dt);
    const speed = Math.abs(c.v);
    const slope = warpSlope(c.x, c.cz);
    const limit = bus ? 2.2 : leaving ? 3 : 4.6;
    const lateral = c.steer * Math.sign(c.v) * Math.min(limit, Math.max(speed * 0.55, c.contact ? 1.35 : 0));
    const margin = c.wid / 2 + 0.18;
    // A guia segura um toque breve. Para subir é preciso esterçar de
    // propósito por 0,24 s e acelerar no sentido do passeio.
    const mounting = !bus && dir > 0 && c.cz > hi - margin - 0.65 && strafe > 0.75 && forward > 0 && !jump;
    c.curbT = mounting ? c.curbT + dt : 0;
    const open = c.onPath || (c.curbT > 0.24 && (speed > 2 || c.contact));
    const bay = bus ? (hi - lo) / 3 : 0;
    // A roda externa pode tocar a borda da ciclovia. Quem segura a carroceria
    // junto aos postes é a geometria deles, não uma folga invisível de calçada.
    const edge = open ? ZONES.bike[1] - margin * 0.5 : hi - margin;
    let cz = clamp(c.cz + lateral * dir * dt, lo + margin + (dir < 0 ? bay : 0), edge - (dir > 0 ? bay : 0));
    if (leaving && (cz - mid) * dir < 0) cz = mid;
    const old = c.cz;
    c.scrapeT = Math.max(0, c.scrapeT - dt);
    if (cz !== old) {
        const fixed = streetFurniture(c, c.x, cz, space, true);
        const side = !fixed && blocked(c, c.x, cz, obstacles, accelerate);
        if (!fixed && !side) c.cz = cz;
        else if ((fixed || side.wid) && !leaving && !c.scrapeT && Math.abs(lateral) > 1.5) {
            // Raspar de lado tira só parte da velocidade e rebate o volante.
            reportHit(c, side, Math.abs(lateral));
            if (fixed) dent(c, c.v > 0, Math.abs(lateral) * 0.8);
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
    // Nunca atravessa o canteiro central, postes nem veículos parados.
    const dx = (dir * c.v * dt) / Math.sqrt(1 + slope * slope);
    const x = clamp(c.x + dx, WALK_WEST, WALK_EAST);
    c.end = x === WALK_WEST || x === WALK_EAST;
    const solid = streetFurniture(c, x, c.cz, space);
    const hit = !solid && blocked(c, x, c.cz, obstacles, accelerate);
    c.contact = solid || !!hit;
    if (solid) {
        c.impact = Math.max(c.impact, speed);
        c.faultImpact = Math.max(c.faultImpact, speed);
        dent(c, c.v > 0, speed);
        c.v = 0;
        c.brake = 1;
    } else if (hit) {
        if (hit.wid) collide(c, hit);
        else c.v = 0;
        c.brake = 1;
    } else {
        c.x = x;
        if (c.end) c.v = 0;
    }
    c.z = warpZ(c.x, c.cz);
    c.onPath = dir > 0 && c.cz > hi - margin;
    if (dir > 0 && (old > hi) !== (c.cz > hi)) {
        c.bounce = 0.28;
        c.v *= 0.82;
    }
    c.bounce = Math.max(0, c.bounce - dt);
    c.ground = c.onPath ? groundY(c.x, c.cz) : LAND_Y - 0.14;
    c.y = smooth(c.y, c.ground + 0.13 * Math.sin(Math.PI * c.bounce / 0.28), 32, dt);
    const lean = c.cz === old ? 0 : clamp(lateral / Math.max(6, speed), -0.32, 0.32) * Math.sign(c.v);
    c.yaw = smooth(c.yaw, Math.atan2(dir, dir * (slope + lean)), 12, dt);
    c.roll = smooth(c.roll, lean * 0.09, 8, dt);
}

/** Subpassos de até 1/60 s (avanço < 47 cm); nenhuma alocação no caminho quente. */
export function driveCar(c, dt, input, obstacles, space = null) {
    c.impact = c.rearImpact;
    c.victimImpact = null;
    c.policeImpact = c.faultImpact = 0;
    c.rearImpact = 0;
    if (dt <= 0) return c;
    const x = c.x;
    const z = c.z;
    const v = c.v;
    const n = Math.ceil(dt * 60);
    for (let i = 0; i < n; i++) step(c, input, obstacles, dt / n, space);
    c.vx = (c.x - x) / dt;
    c.vz = (c.z - z) / dt;
    c.pitch = smooth(c.pitch, clamp((c.v - v) / dt, -11, 6) * 0.0017, 9, dt);
    return c;
}
