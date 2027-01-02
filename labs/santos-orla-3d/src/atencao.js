/** Reações locais de quem anda na orla. As coordenadas e as velocidades são no plano real. */
import { clamp, damp, smoothstep } from '../../shared/gfx/core.js';

/** Só assusta quem está perto. Uma batida que derruba vários objetos não reinicia o susto. */
export function impacto(reactions, x, z, speed = 8) {
    const force = clamp(Math.abs(speed) / 15);
    const range = 7 + 18 * force;
    reactions.forEachTarget(p => {
        if (p.threat || p.flee || p.game || p.water || p.mode === 'lie') return;
        const at = p.h.object.position;
        const d2 = (at.x - x) ** 2 + (at.z - z) ** 2;
        if (d2 >= range * range) return;
        const d = Math.sqrt(d2);
        const strength = (0.45 + 0.55 * force) * (1 - d2 / (range * range));
        if (p.alarm && (p.alarm.age < 0.65 || p.alarm.strength >= strength)) return;
        // O som chega primeiro a quem está perto. A atenção de cada um varia.
        const age = -0.09 - 0.22 * (1 - p.caution) - d / 343;
        p.alarm = { x, z, age, strength };
        reactions.active.add(p);
    });
}

/**
 * A frente (ou traseira, na ré) vai alcançar o trilho do pedestre no próximo segundo?
 * Projeta no eixo de movimento relativo. Usa o suporte do retângulo do carro nos dois
 * eixos, para distinguir uma derrapagem lateral de um carro seguindo a pista ao lado.
 */
export function antecipa(w, car, vx, vz, slope) {
    const dx = car.x - w.prevX, dz = car.z - (w.prevZ - w.dodge);
    const rx = vx - w.dir * w.pace, rz = vz - w.dir * w.pace * slope;
    const closing = -(dx * rx + dz * rz);
    if (closing <= 0) return;
    const speed = Math.sqrt(rx * rx + rz * rz);
    const nx = rx / speed, nz = rz / speed;
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
    const front = Math.abs(s * nx + c * nz), side = Math.abs(s * nz - c * nx);
    const margin = (car.wid * front + car.len * side) / 2 + 0.4 + 0.26 * w.caution;
    const lateral = dz * nx - dx * nz;
    if (Math.abs(lateral) >= margin) return;
    const eta = (closing / speed - (car.len * front + car.wid * side) / 2 - 0.35) / speed;
    if (eta > 0.8 + 0.47 * w.caution || (w.danger && eta >= w.eta)) return;
    w.danger = car;
    w.eta = eta;
    // Se o carro corta o passeio e ainda há espaço para parar, freie antes da trajetória.
    // No sentido da orla, dê um passo para o lado mais próximo, mantendo o lado até passar.
    const cross = Math.abs(nx) < 0.6;
    if (cross) {
        w.wait = dx * w.dir > (Math.abs(c) * car.wid + Math.abs(s) * car.len) / 2 + 0.35;
        // Quem já está na frente do veículo termina a travessia, afastando-se do para-choque.
        w.escape = w.wait ? 0 : Math.sign(rz) * 0.65;
    } else {
        const sign = Math.abs(lateral) < 0.12 ? (Math.sign(w.dodge) || w.dir) : -Math.sign(lateral * nx);
        w.escape = sign * Math.min(2.35, margin - Math.abs(lateral) + 0.3);
        w.wait = true;
    }
}

/** O ambulante dá tempo de escolher o pedido a quem se aproxima devagar e olha para ele. */
export function atender(w, player, dt) {
    if (!player || player.vehicle || player.riding || player.air || player.seat || w.danger ||
        w.alarm || w.panic > 0 || w.threat || w.fall || !w.seen) {
        w.service = w.greeting = w.patience = 0;
        return false;
    }
    const dx = w.lx - player.x, dz = w.lz - player.z;
    const d2 = dx * dx + dz * dz;
    const watching = d2 < 3.2 ** 2 && player.speed < 1.7 &&
        (d2 < 0.9 ** 2 || dx * Math.sin(player.look) + dz * Math.cos(player.look) > 0.45 * Math.sqrt(d2));
    if (watching || w.talk > 0) {
        if (!w.service) w.waveSide = dz * Math.sin(w.yaw) > dx * Math.cos(w.yaw) ? 1 : -1;
        w.service += dt;
        w.patience = 0.5;
    } else if ((w.patience -= dt) <= 0) w.service = 0;
    else w.service += dt;
    const age = w.service - 0.15 - 0.18 * (1 - w.caution);
    // Um aceno por abordagem. A outra mão continua no carrinho.
    const wave = smoothstep(0, 0.38, age) * (1 - smoothstep(1.05, 1.46, age));
    w.greeting = damp(w.greeting, wave, 14, dt);
    return age > 0 || w.talk > 0;
}

/** A cabeça acompanha o alvo com inércia e sem uma volta completa quando ele passa atrás. */
export function olhar(p, yaw, dx, dz, weight, dt, pitch = 0) {
    let target = 0;
    if (weight > 0) {
        const a = Math.atan2(dx, dz) - yaw;
        const angle = Math.atan2(Math.sin(a), Math.cos(a));
        target = clamp(angle, -1.26, 1.26) * weight * clamp((Math.PI - Math.abs(angle)) * 1.8);
    } else if (Math.abs(p.gaze) + Math.abs(p.tilt) < 0.001) return;
    p.gaze = damp(p.gaze, target, 8 + 5 * p.caution, dt);
    p.tilt = damp(p.tilt, pitch * weight, 8, dt);
    const b = p.h.bones;
    b.neck.rotation.y += p.gaze * 0.4;
    b.head.rotation.y += p.gaze * 0.6;
    b.head.rotation.x += p.tilt;
}
