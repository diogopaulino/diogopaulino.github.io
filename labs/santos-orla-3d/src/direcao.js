/**
 * Direção na avenida. x e cz estão no corte canônico de trânsito (metros). A câmera
 * e o desenho usam z real. v é a velocidade assinada (m/s), positiva para a frente.
 * O motorista controla a posição lateral dentro da pista e o carro segue a curva da
 * via quando o volante volta ao centro. A marcha a ré inverte também o esterço.
 */
import { validPunctures } from './tiros.js';
import { FROTA, PATROL_CAR, twoWheels } from './frota.js';
import { LAND_Y, WALK_WEST, WALK_EAST, ZONES, groundY, streetY, warpSlope, warpZ, unwarpZ } from './config.js';
import { TURN_LANE, TURN_SPEED, corner, nextStreet, streetPoint, streetPose } from './travessas.js';

const road = (dir) => dir > 0 ? ZONES.roadS : ZONES.roadN;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = (n, goal, k, dt) => n + (goal - n) * (1 - Math.exp(-k * dt));
const curb = (dir) => dir > 0 ? ZONES.roadS[1] : ZONES.roadN[0];

export function atCurb(dir) {
    return curb(dir) - dir * 1.15;
}

/** A visibilidade acompanha a chuva, enquanto a aderência volta mais
 * devagar. Aplicar uma vez por quadro aos perfis de todos os motoristas. */
export function trafficConditions(rain = 0, wet = 0, night = 0, out = {}) {
    rain = clamp(rain, 0, 1);
    wet = clamp(wet, 0, 1);
    out.pace = 1 - 0.14 * rain - 0.06 * wet;
    out.headway = 1 + 0.2 * rain + 0.25 * wet;
    out.wet = Math.max(wet, 0.6 * rain);
    out.lamps = Math.max(night, 0.75 * clamp((rain - 0.04) * 2.4, 0, 1));
    return out;
}

/** Mesmas restrições na listagem de partidas e na reconstrução do tráfego. */
export function validVehicle(info) {
    if (!info) return false;
    const { x, z, dir, kind, tint, frontDent, rearDent, plateId, police } = info;
    return Number.isFinite(x) && x >= WALK_WEST && x <= WALK_EAST && Number.isFinite(z) && (dir === 1 || dir === -1)
        && Number.isInteger(kind) && kind >= 0 && kind < FROTA.length && typeof police === 'boolean' && (!police || kind === PATROL_CAR || twoWheels({ kind }))
        && Number.isInteger(plateId) && plateId >= 0 && plateId <= 5000000
        && Number.isInteger(tint) && tint >= 0 && tint <= 0xffffff
        && validPunctures(info.punctures)
        && (info.faults === undefined || Number.isInteger(info.faults) && info.faults >= 0 && info.faults <= 255)
        && (info.panes === undefined || Number.isInteger(info.panes) && info.panes >= 0 && info.panes <= (kind === 3 ? 0x3ffff : 63))
        && (info.holes === undefined || Number.isInteger(info.holes) && info.holes >= 0 && info.holes <= 0xffffffff)
        && (info.holeOffsets === undefined || Number.isInteger(info.holeOffsets) && info.holeOffsets >= 0 && info.holeOffsets <= 0xffffffff)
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
        const cost = speed >= 3 && space.breakAt?.(px, z, radius, speed, Math.sign(c.v) * c.dir, 0, c);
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
export const MASS = FROTA.map((k) => k.mass);
export function dent(c, front, delta) {
    if (delta < 1.5) return;
    const key = front ? 'frontDent' : 'rearDent';
    c[key] = Math.min(1, (c[key] || 0) + (delta / 13) ** 2);
    c.damage = Math.min(1, (c.frontDent || 0) + (c.rearDent || 0));
}

// A IA também pode atingir o carro do jogador. Som e suspensão respondem
// aos dois casos, mas só uma manobra do jogador gera infração.
export function reportHit(c, other, closing) {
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
    if (c.street) {
        if (c.depth < 3) return false;
        c.outbound = !c.outbound;
        c.corner = corner(c.street, c.outbound);
        c.yaw += c.outbound ? Math.PI : -Math.PI;
        c.v = c.steer = 0;
        c.end = false;
        return true;
    }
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

// Colisão no referencial local da rua. Os discos sobrepostos seguem a
// carroceria inclusive na curva, sem tratar carro estacionado como eixo X.
const pose = {};
export function streetObstacle(c, point, obstacles, space) {
    const radius = c.wid * 0.5;
    const half = c.len * 0.5 - radius;
    const dx = Math.sin(point.yaw), dz = Math.cos(point.yaw);
    for (let k = -2; k <= 2; k++) {
        const x = point.x + dx * k * half * 0.5;
        const z = point.z + dz * k * half * 0.5;
        if (space?.solid(x, z, radius)) return true;
        for (const o of obstacles) {
            if (o.struck || Math.abs(x - o.x) > 8) continue;
            const px = x - o.x, pz = z - (o.z ?? warpZ(o.x, o.cz));
            if (!o.wid) {
                if (px * px + pz * pz < (radius + 0.43) ** 2) return o;
            } else if (Math.abs(pz) < 8) {
                const sn = Math.sin(o.yaw), cs = Math.cos(o.yaw);
                const u = Math.max(0, Math.abs(px * sn + pz * cs) - o.len / 2);
                const v = Math.max(0, Math.abs(px * cs - pz * sn) - o.wid / 2);
                if (u * u + v * v < radius * radius) return o;
            }
        }
    }
    return null;
}

function locate(c, depth, offset, point) {
    c.x = point.x;
    c.z = point.z;
    c.yaw = point.yaw;
    c.cz = unwarpZ(c.x, c.z);
    c.depth = depth;
    c.offset = offset;
    c.ground = c.y = streetY(c.cz);
}

export function placeInStreet(c, street, depth, outbound, offset, obstacles, space) {
    if (depth < 3 || depth > street.length - 4 || c.kind === 3) return false;
    streetPoint(street, depth, offset, pose);
    if (streetObstacle(c, pose, obstacles, space)) return false;
    c.street = street;
    c.outbound = outbound;
    c.pullingOut = Math.abs(offset) > 0.3;
    c.corner = corner(street, outbound);
    if (outbound) pose.yaw += Math.PI;
    locate(c, depth, offset, pose);
    return true;
}

function enterStreet(c, street) {
    c.street = street;
    c.outbound = c.pullingOut = false;
    c.corner = corner(street, false, c.x - street.x, c.cz);
    c.depth = -c.corner.length;
    c.offset = 0;
    c.centerSteering = true;
}

function streetStep(c, dt, hand, accelerate, obstacles, space) {
    // Há 4 m de reserva para desembarcar, inverter o sentido e ver o fim
    // do trecho. Na volta, alinhar com a guia antes de ceder à avenida.
    const end = c.street.length - 4;
    const sign = c.outbound ? -1 : 1;
    const motion = c.v * sign;
    const limit = c.depth < 3 ? 6 : 12;
    const remaining = motion > 0 ? end - c.depth : c.depth + c.corner.length;
    c.v = Math.sign(c.v) * Math.min(Math.abs(c.v), limit, Math.sqrt(14 * Math.max(0, remaining)));
    const d = clamp(c.depth + c.v * sign * dt, -c.corner.length, end);
    if (Math.abs(hand) < 0.35) c.centerSteering = false;
    const steering = c.pullingOut ? -Math.sign(c.offset * motion) : c.centerSteering || d < 2 ? 0 : hand;
    c.steer = smooth(c.steer, d < 0 ? 0.9 : steering, 12, dt);
    const edge = (c.street.width - c.wid) / 2 - 0.2;
    const lateral = c.pullingOut ? -Math.sign(c.offset) * Math.min(Math.abs(c.offset), Math.abs(c.v) * dt, 3 * dt)
        : steering * Math.sign(motion) * Math.min(Math.abs(c.v) * 0.45, 2.4) * dt;
    const offset = clamp(c.offset + lateral, -edge, edge) * (d < 5 && d < c.depth ? Math.max(0, d - 1) / Math.max(0.001, c.depth - 1) : 1);
    streetPose(c, d, offset, pose);
    let hit = streetObstacle(c, pose, obstacles, space);
    let next = offset;
    // Mesmo numa vaga curta, terminar o deslocamento lateral antes
    // de avançar sobre o próximo para-choque da fila.
    if (hit && c.pullingOut && lateral) {
        streetPose(c, c.depth, offset, pose);
        if (!streetObstacle(c, pose, obstacles, space)) {
            locate(c, c.depth, offset, pose);
            c.v = clamp(c.v, -2, 2);
            if (!offset) c.pullingOut = false;
            return;
        }
    }
    if (hit && lateral) {
        // Deixar o motorista soltar a lateral e seguir paralelo à fila.
        streetPose(c, d, c.offset, pose);
        const straight = streetObstacle(c, pose, obstacles, space);
        if (!straight) {
            next = c.offset;
            c.v *= 0.985;
            hit = null;
        }
    }
    if (hit?.actor && accelerate && Math.abs(c.v) >= 1.5) {
        const direction = Math.sign(c.v);
        hit.struck = hit.owner.hit(hit.actor, hit.type, Math.sin(c.yaw) * direction, Math.cos(c.yaw) * direction, Math.abs(c.v));
        if (hit.struck) {
            c.victimImpact = hit.type;
            c.impact = Math.max(c.impact, Math.abs(c.v) * 0.6);
            c.v *= 0.85;
            return;
        }
    }
    c.contact = !!hit;
    if (hit) {
        if (hit === true || hit.wid) {
            reportHit(c, hit, Math.abs(c.v));
            dent(c, c.v > 0, Math.abs(c.v));
            if (hit.wid) dent(hit, false, Math.abs(c.v) * 0.6);
        }
        c.v = 0;
        c.brake = 1;
        return;
    }
    locate(c, d, next, pose);
    if (!next) c.pullingOut = false;
    c.end = d >= end;
    if (c.end) c.v = 0;
    if (d <= -c.corner.length && motion < 0) {
        c.pullingOut = true;
        c.street = null;
        c.cooldown = 1;
        c.steer = 0;
        c.reverseT = 0;
        c.v = Math.max(0, c.v);
        c.yaw = Math.atan2(-1, -warpSlope(c.x, c.cz));
    }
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
        // Aderência 22% menor sob chuva forte, sem mudar o arrasto ao soltar o pedal.
        const grip = 1 - 0.22 * clamp(c.wetness || 0, 0, 1);
        const decel = jump ? (bus ? 8 : 11) * grip : braking ? (bus ? 6.5 : 9) * Math.abs(forward) * grip : 0.85 + 0.002 * v * v;
        c.v = Math.sign(c.v) * Math.max(0, v - decel * dt);
    } else {
        const power = bus ? 2.4 : 5.4;
        const a = forward > 0 ? power * forward - (c.onPath ? 0.024 : 0.0072) * v * v : 3 * forward;
        c.v = clamp(c.v + a * dt, -4.5, 28);
    }
    c.brake = smooth(c.brake, braking || (forward < 0 && c.v === 0) ? 1 : 0, 16, dt);
    const accelerate = !jump && forward * c.v > 0;
    if (c.cooldown > 0) c.cooldown -= dt;
    if (!c.street && !bus && c.dir < 0 && !jump && forward >= 0 && strafe > 0.7 &&
        c.v > 0 && c.v <= TURN_SPEED && c.cz < TURN_LANE && !(c.cooldown > 0)) {
        const street = nextStreet(c, 5.1);
        if (street) enterStreet(c, street);
    }
    if (c.street) return streetStep(c, dt, strafe, accelerate, obstacles, space);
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
