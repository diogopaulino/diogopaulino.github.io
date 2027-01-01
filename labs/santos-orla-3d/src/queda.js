/**
 * Reação articulada de um corpo da multidão ou da patrulha a um impulso no plano da rua.
 * O deslocamento é local ao esqueleto. Depois de se levantar volta ao percurso original
 * sem teletransporte nem alteração dos trilhos de travessia ou do eixo da bicicleta.
 *
 * A causa decide o desfecho:
 *   'shot'  tiro: os joelhos cedem e o corpo desaba quase no lugar. Não levanta mais.
 *   'car'   veículo a v m/s: arremesso de 0,045·v² m, com voo e giro acima de 8 m/s.
 *           A partir de 9 m/s (32 km/h) não levanta mais.
 *   demais  soco, chute, empurrão ou esbarrão: cai, espera e levanta, a menos que `luta.js` decida que
 *           apagou (`dead` e `out`: não levanta, mas respira) ou morreu (`dead`).
 * O corpo que não levanta fica no chão e só dá lugar a outra pessoa longe do jogador.
 */
import { canReach } from './space.js';
import { groundY, unwarpZ } from './config.js';
import * as THREE from 'three';
import { clamp, smoothstep } from '../../shared/gfx/core.js';

const q = new THREE.Quaternion();
const e = new THREE.Euler();

const LETHAL = 9;
const FOREVER = 1e9;

export function knockDown(p, type, dx, dz, speed = 8, space, how) {
    if (p.fall) return false;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const strength = clamp(Math.abs(speed) / 18, 0.2, 1);
    const { position, rotation } = p.h.object;
    // Não projeta o quadril para dentro de um muro ou de um poste.
    let slide = 0;
    const v = Math.abs(speed);
    const reach = how === 'shot' ? 0.32 : how === 'car' ? Math.min(13, 0.5 + 0.045 * v * v) : 0.55 + 1.2 * strength;
    for (let d = 0.12; d < reach; d += 0.12) {
        if (space?.solid(position.x + d * dx, position.z + d * dz, 0.25)) break;
        slide = d;
    }
    const side = dx * Math.cos(rotation.y) - dz * Math.sin(rotation.y) > 0 ? 1 : -1;
    const dead = how === 'shot' || (how === 'car' && v >= LETHAL);
    const fly = how === 'car' ? clamp((v - 8) / 12, 0, 1) : 0;
    p.fall = {
        age: 0, duration: dead ? FOREVER : 2.9 + 2.3 * strength, strength, slide, dx, dz, side, bike: type === 'bike',
        dead, fly, shot: how === 'shot', turn: Math.sin(position.x * 12.7 + position.z * 7.3)
    };
    return true;
}

/** Quanto do arremesso já foi percorrido, de 0 a 1. Quem levanta volta ao seu trajeto. */
function travel(f) {
    return (1 - Math.exp(-f.age * (4.5 - 2.3 * f.fly))) * (1 - rising(f));
}

/** 0 deitado, 1 de pé. Um chute na subida devolve o corpo ao chão sem salto. */
function rising(f) {
    const goal = smoothstep(f.duration - 1.35, f.duration - 0.18, f.age);
    if (f.up === undefined || goal >= f.up) f.up = goal;
    else f.up = Math.max(goal, f.up - 4 * Math.max(0, f.age - f.seen));
    f.seen = f.age;
    return f.up;
}

/** Leva o corpo para onde ele foi arremessado, sobre o piso daquele ponto. */
export function carry(p) {
    if (!p.fall) return;
    const { position } = p.h.object;
    const last = p.fall.at;
    // Quem não teve a posição reescrita neste quadro volta antes à origem.
    if (last && last.x === position.x && last.z === position.z) position.copy(last.from);
    const d = p.fall.slide * travel(p.fall);
    const from = (last?.from ?? new THREE.Vector3()).copy(position);
    const before = groundY(position.x, unwarpZ(position.x, position.z));
    position.x += p.fall.dx * d;
    position.z += p.fall.dz * d;
    position.y += (groundY(position.x, unwarpZ(position.x, position.z)) - before) * smoothstep(0, 0.6, p.fall.age);
    p.fall.at = { x: position.x, z: position.z, from };
}

export function tickFall(p, dt) {
    if (!p.fall) return false;
    p.fall.age += dt;
    if (p.fall.age >= p.fall.duration) {
        const { at } = p.fall;
        const { position } = p.h.object;
        if (at && at.x === position.x && at.z === position.z) position.copy(at.from);
        p.fall = null;
    }
    return !!p.fall;
}

/** Mistura com o passo, a postura no selim ou a pose em repouso antes de gravar os ossos. */
export function fallPose(p) {
    const { age, duration, strength, dx, dz, side, fly = 0, shot, dead, out, jolt, turn = 0 } = p.fall;
    const b = p.h.bones;
    const { rotation } = p.h.object;
    const spin = Math.sin(rotation.y), c = Math.cos(rotation.y);
    const u = dx * c - dz * spin, v = dx * spin + dz * c;
    const rise = rising(p.fall);
    const brace = Math.sin(Math.PI * rise);
    // No tiro os joelhos dobram antes de o tronco tombar.
    const air = 0.49 + 0.42 * fly;
    const buckle = shot ? smoothstep(0, 0.3, age) * (1 - smoothstep(0.3, 0.78, age)) : 0;
    const angle = shot ? smoothstep(0.16, 0.78, age) : smoothstep(0, air, age);
    const weight = smoothstep(0, 0.15, age) * (1 - smoothstep(duration - 0.58, duration, age));
    const bump = Math.max(0, 1 - Math.abs(age - air - (shot ? 0.26 : 0)) / 0.075) * 0.048 * strength;
    const arc = 4 * 1.35 * fly * clamp(age / air, 0, 1) * (1 - clamp(age / air, 0, 1));
    const drop = shot ? 0.17 + 0.79 * (1 - smoothstep(0.02, 0.74, age)) : Math.max(0.17, 0.96 - 4.905 * age * age * (0.49 / air) ** 2);
    const lift = drop + arc + bump + 0.73 * rise;
    b.hips.position.x += (0 - b.hips.position.x) * weight;
    b.hips.position.z += (0 - b.hips.position.z) * weight;
    b.hips.position.y += (lift - b.hips.position.y) * weight;
    const lean = angle * (1 - rise);
    const whirl = fly > 0.25 ? -2 * Math.PI * angle : 0;
    const kick = Math.sin(Math.PI * angle);
    // Após o primeiro apoio, os braços relaxam em tempos diferentes. Na volta
    // o cotovelo dobra antes de o tronco levantar e os pés buscam o chão.
    const settle = smoothstep(0.43, 0.95, age) * (1 - rise);
    const rotate = (bone, x, y, z) => bone.quaternion.slerp(q.setFromEuler(e.set(x, y, z, 'YXZ')), weight);
    rotate(b.hips, -1.5 * lean + whirl - 0.09 * settle + 0.36 * brace + 0.3 * buckle, (Math.atan2(-u, -v) + (dead ? 0.7 * turn : 0)) * lean, side * (0.09 * lean + 0.23 * brace));
    rotate(b.spine, 0.06 * (1 - settle) + 0.29 * brace, 0, -side * 0.1 * brace);
    rotate(b.chest, 0.08 * kick + 0.21 * brace, side * 0.1 * lean, 0);
    rotate(b.head, (dead ? 0.02 : 0.21) * lean - 0.23 * brace + 0.45 * buckle, -side * (dead ? 0.75 : 0.3) * lean, 0);
    for (const s of [-1, 1]) {
        const left = s === 1;
        // Sem vida, uma perna fica dobrada e a outra estica.
        const limp = dead ? settle * (s === side ? 0.28 : -0.17) : 0;
        const bend = 0.29 + (s === side ? 0.15 : -0.04) + (shot ? 0.2 : 0.58) * kick + 0.78 * brace + 0.75 * buckle + limp;
        rotate(left ? b.thighL : b.thighR, -bend, 0, s * (0.13 + (dead ? 0.16 * settle : 0)));
        rotate(left ? b.shinL : b.shinR, 1.48 * bend + 0.37 * settle, 0, 0);
        rotate(left ? b.footL : b.footR, -0.2 * bend, 0, 0);
        const relax = s === side ? settle : settle * settle;
        const elbow = s === side ? 1.01 : 0.53;
        rotate(left ? b.armL : b.armR, -0.4 - 0.85 * kick + 0.7 * relax, 0, s * (0.58 + 0.64 * kick + 0.16 * relax));
        rotate(left ? b.foreL : b.foreR, -elbow + (elbow - 0.14) * relax - 0.4 * brace, 0, -s * 0.1);
    }
    // Apagado, mas vivo: o peito sobe e desce.
    if (out) b.chest.rotation.x -= 0.035 * (1 + Math.sin(age * 1.9)) * settle;
    // Chute em quem está no chão: o tronco dobra sobre o golpe e volta.
    const hurt = jolt ? age - jolt.at : 1;
    if (hurt < 0.6) {
        const k = Math.sin(Math.PI * (hurt / 0.6) ** 0.5) * (dead && !out ? 0.45 : 1);
        b.spine.rotation.x += 0.5 * k;
        b.chest.rotation.x += 0.22 * k;
        b.hips.position.x += (jolt.dx * c - jolt.dz * spin) * 0.07 * k;
        b.hips.position.z += (jolt.dx * spin + jolt.dz * c) * 0.07 * k;
        for (const leg of [b.thighL, b.thighR]) leg.rotation.x -= 0.5 * k;
        for (const shin of [b.shinL, b.shinR]) shin.rotation.x += 0.7 * k;
    }
}

/** O quadro gira sobre o contato dos pneus no chão, para o lado oposto ao do ciclista. */
export function fallenBike(c, m, v, one) {
    const f = c.fall;
    const { position, rotation } = c.h.object;
    const thrown = f.slide * travel(f);
    const tilt = smoothstep(0.04, 0.57, f.age) * (1 - smoothstep(f.duration - 1.28, f.duration - 0.2, f.age));
    const slide = tilt * (0.34 + f.strength * 0.55);
    v.copy(position);
    // O corpo voa mais longe que o quadro.
    v.x += f.dx * (slide - 0.6 * thrown);
    v.z += f.dz * (slide - 0.6 * thrown);
    v.y += 0.19 * tilt;
    return m.compose(v, q.setFromEuler(e.set(0, rotation.y + 0.32 * f.side * tilt, 1.42 * tilt * f.side, 'YXZ')), one);
}

/** A pessoa para, se vira e ergue as mãos. Na entrega, a mão direita desce ao bolso e se estende. */
function threatPose(p) {
    const s = p.threat;
    const b = p.h.bones;
    const { position, rotation } = p.h.object;
    const turn = Math.atan2(s.x - position.x, s.z - position.z) - rotation.y;
    const release = smoothstep(s.time, s.time + (p.lane ? 0.45 : 1.6), s.age);
    const k = smoothstep(0, 0.28, s.age) * (1 - release);
    rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    b.spine.rotation.x += 0.21 * k;
    b.head.rotation.x += (0.1 + 0.06 * Math.sin(9 * s.age)) * k;
    const pocket = s.amount ? smoothstep(s.time - 1, s.time - 0.62, s.age) : 0;
    const offer = s.amount ? smoothstep(s.time - 0.57, s.time - 0.09, s.age) : 0;
    const bend = (bone, x, z) => bone.quaternion.slerp(q.setFromEuler(e.set(x, 0, z)), k);
    bend(b.armL, -1.14, 0.57);
    bend(b.foreL, -1.9, 0.14);
    bend(b.armR, -1.14 + 1.17 * pocket - 1.66 * offer, -0.55 + 0.38 * pocket);
    bend(b.foreR, -1.95 + 1.65 * pocket, -0.14);
}

/** A mesma lista de pessoas desenhadas vale para a mira, o veículo e o uso da bicicleta. */
export class Reacoes {
    constructor() {
        this.frame = 0;
        this.targets = [];
        this.active = new Set();
    }

    begin(dt, player, space) {
        this.frame++;
        this.player = player;
        this.space = space;
        if (this.borrowed && !player?.riding && !player?.parked) {
            this.borrowed.repaint();
            this.borrowed = null;
        }
        this.targets.length = 0;
        for (const p of this.active) {
            if (p.fall?.dead && player) {
                const { x, z } = p.h.object.position;
                const d = Math.hypot(x - player.x, z - player.z);
                // a vaga volta ao fluxo, mas o corpo continua no lugar (`corpos.js`)
                if (d > 130 || (d > 32 && p.fall.age > 20)) {
                    this.onLeave?.(p);
                    p.fall = p.alarm = null;
                    p.gone = true;
                }
            }
            if (p.alarm) {
                p.alarm.age += dt;
                if (p.alarm.age > 2.1) p.alarm = null;
            }
            if (!tickFall(p, dt) && !p.alarm) this.active.delete(p);
        }
    }

    register(p, type = 'person') {
        p.targetType = type;
        p.targetFrame = this.frame;
        carry(p);
        this.targets.push(p);
    }

    forEachTarget(fn) {
        for (const p of this.targets) if (!p.fall) fn(p, p.targetType);
    }

    /** Quem está caído, levante ou não. */
    forEachDown(fn) {
        for (const p of this.targets) if (p.fall) fn(p, p.targetType);
    }

    /** Corpos no chão, para o trânsito desviar. */
    forEachBody(fn) {
        for (const p of this.active) if (p.fall?.dead) fn(p);
    }

    startle(x, z) {
        for (const p of this.targets) {
            if (p.fall) continue;
            const pos = p.h.object.position;
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d > 25) continue;
            p.alarm = { x, z, age: -0.08 - d * 0.018, strength: 1 - d / 32 };
            this.active.add(p);
        }
    }

    hit(p, type, dx, dz, speed, how) {
        if (!p || p.targetFrame !== this.frame || p.targetType !== type || !knockDown(p, type, dx, dz, speed, this.space, how)) return false;
        p.alarm = null;
        this.active.add(p);
        this.startle(p.h.object.position.x, p.h.object.position.z);
        return true;
    }

    nearBike(x, z) {
        let best = null;
        let range = 2.45;
        for (const p of this.targets) {
            if (p.targetType !== 'bike' || p.fall || p.taken) continue;
            const pos = p.h.object.position;
            const d = Math.hypot(pos.x - x, pos.z - z);
            if (d >= range) continue;
            // A bicicleta não pode ser tirada através de muros, bancos ou canteiros.
            if (canReach(this.space, x, z, pos.x, pos.z)) {
                best = p;
                range = d;
            }
        }
        return best;
    }

    takeBike(p) {
        const me = this.player;
        if (!p || !me || me.vehicle || me.riding || me.air || p !== this.nearBike(me.x, me.z)) return false;
        p.taken = true;
        p.targetType = 'person';
        p.cur = p.walkTime = 0;
        if (!p.ev) {
            this.borrowed = me.bike;
            this.borrowed?.repaint(p.color);
        }
        this.startle(me.x, me.z);
        return true;
    }

    pose(p) {
        if (p.fall) return fallPose(p);
        if (p.threat) return threatPose(p);
        if (!p.alarm) return;
        const { age, strength, x, z } = p.alarm;
        const k = strength * smoothstep(0, 0.19, age) * (1 - smoothstep(1.05, 2.1, age));
        const b = p.h.bones;
        const { rotation, position } = p.h.object;
        const a = Math.atan2(x - position.x, z - position.z) - rotation.y;
        b.head.rotation.y += clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.93, 0.93) * k;
        b.spine.rotation.x += (p.targetType === 'bike' ? -0.1 : 0.33) * k;
        if (p.targetType === 'bike') return;
        for (const s of [-1, 1]) {
            const arm = s === 1 ? b.armL : b.armR;
            const fore = s === 1 ? b.foreL : b.foreR;
            arm.rotation.x += (-1.28 - arm.rotation.x) * k;
            arm.rotation.z += s * 0.33 * k;
            fore.rotation.x += (-1.85 - fore.rotation.x) * k;
        }
    }
}
