/**
 * Golpes: tempo, dano, desfecho e corpo de quem bate, apanha, segura ou é segurado.
 *
 * TEMPO     cada golpe tem uma duração e um instante de contato (fração dela). O dano só existe no
 *           contato, medido com a distância daquele quadro: dá para recuar e ver o soco passar.
 * DANO      sorteio entre os dois valores da tabela, dividido pelo porte de quem apanha
 *             porte = 1 + 0,3·músculo − 0,35 se idoso
 *           contragolpe (o outro estava armando o dele) ×1,4 · no ritmo ×1,25 · bloqueado ×0,25
 * DESFECHO  com d = quanto já foi perdido de 100, em cada golpe:
 *             apaga  ko·(1 + d/60)    12% desses são fatais: a cabeça bate na calçada
 *             cai    down·(1 + d/50), no máximo 85%; levanta em 3 a 6 s
 *             vida 0 não levanta mais: morre em 40% dos casos, mais 1,5% por ponto abaixo de zero
 *           Quem apagou continua respirando no chão. Mais 25 de dano e morre.
 *
 * O corpo é resolvido por cinemática inversa: os pés ficam plantados, o quadril gira, e a mão ou o
 * pé chega ao ponto do alvo. Frente +Z, esquerda +X, base canhota à frente.
 */
import * as THREE from 'three';
import { clamp, smoothstep } from '../../shared/gfx/core.js';
import { limb } from './bike.js';

/** s, contato (0 a 1), dano [de, até], chance de apagar, chance de cair, alcance (m), altura do alvo. */
export const GOLPES = {
    jab: { dur: 0.36, at: 0.4, hurt: [11, 16], ko: 0.01, down: 0.02, reach: 1.15, zone: 'head', hand: 1 },
    direto: { dur: 0.44, at: 0.42, hurt: [17, 25], ko: 0.05, down: 0.1, reach: 1.2, zone: 'head', hand: -1 },
    cruzado: { dur: 0.48, at: 0.45, hurt: [21, 31], ko: 0.09, down: 0.2, reach: 1.1, zone: 'head', hand: 1 },
    gancho: { dur: 0.54, at: 0.48, hurt: [25, 37], ko: 0.14, down: 0.36, reach: 1.05, zone: 'head', hand: -1 },
    baixo: { dur: 0.56, at: 0.44, hurt: [13, 19], ko: 0, down: 0.14, reach: 1.35, zone: 'leg', foot: true },
    frontal: { dur: 0.66, at: 0.46, hurt: [16, 24], ko: 0, down: 0.5, reach: 1.3, zone: 'gut', foot: true },
    rodado: { dur: 0.72, at: 0.47, hurt: [28, 40], ko: 0.24, down: 0.6, reach: 1.1, zone: 'head', high: 1.53, foot: true },
    chao: { dur: 0.52, at: 0.45, hurt: [22, 34], ko: 0.1, down: 0, reach: 1, zone: 'body', foot: true },
    pisao: { dur: 0.6, at: 0.5, hurt: [26, 40], ko: 0.14, down: 0, reach: 0.95, zone: 'body', foot: true }
};
const HIGH = { head: 1.6, gut: 1.08, leg: 0.5, body: 0.28 };
/** Altura do contato (m) num corpo de 1,75 m. */
export const height = (kind) => GOLPES[kind]?.high ?? HIGH[GOLPES[kind]?.zone] ?? HIGH.head;
/** Altura no alvo. Em guarda, joelhos e queixo baixam a cabeça cerca de 8 cm. */
export function contactHeight(kind, target) {
    const guard = target.flee?.foe?.role === 'briga' && GOLPES[kind].zone === 'head';
    return (height(kind) - (guard ? 0.08 : 0)) * (target.scale || 1);
}
/** Centro do corpo para a pose e para o teste de contato. No chão o tronco se estende 30 cm no rumo da queda. */
export function bodyAt(p) {
    const pos = p.h.object.position, f = p.fall;
    return f ? { x: pos.x + f.dx * 0.3, y: pos.y, z: pos.z + f.dz * 0.3 } : pos;
}
export const SOCOS = ['jab', 'direto', 'cruzado', 'gancho'];
export const CHUTES = ['baixo', 'frontal', 'rodado'];
/** Sequências do botão único: os socos abrem a guarda e o chute entra no meio ou fecha. */
export const SERIES = [
    ['jab', 'direto', 'cruzado', 'frontal'],
    ['jab', 'direto', 'baixo', 'gancho'],
    ['direto', 'cruzado', 'jab', 'rodado']
];
/** Golpe da vez. Alvo no chão leva chute e pisão; quem chega correndo entra com o chute frontal. */
export function pick(combo, serie, { low, rush } = {}) {
    if (low) return combo % 2 ? 'pisao' : 'chao';
    if (rush && !combo) return 'frontal';
    return SERIES[serie % SERIES.length][combo % 4];
}

const build = (p) => 1 + 0.3 * (p.body?.muscle ?? 0) - (p.body?.old ? 0.35 : 0);

export function damage(kind, p, { power = 0, counter, perfect, block } = {}, rnd = Math.random) {
    const [a, b] = GOLPES[kind].hurt;
    return (a + (b - a) * rnd()) * (1 + 0.6 * power) * (counter ? 1.4 : 1) * (perfect ? 1.25 : 1) * (block ? 0.25 : 1) / build(p);
}

/** Desconta a vida e decide: 'stand', 'down', 'out' (apagou) ou 'dead'. */
export function outcome(p, kind, dmg, { block } = {}, rnd = Math.random) {
    const g = GOLPES[kind];
    p.hp = (p.hp ?? 100) - dmg;
    const lost = 100 - p.hp;
    if (p.fall?.out) return p.hp <= -25 ? 'dead' : 'out';
    if (p.hp <= 0) return rnd() < 0.4 - 0.015 * p.hp ? 'dead' : 'out';
    if (block) return 'stand';
    const roll = rnd(), ko = g.ko * (1 + lost / 60);
    if (roll < ko) {
        p.hp = 0;
        return roll < 0.12 * ko ? 'dead' : 'out';
    }
    if (p.fall) return 'down';
    return roll < ko + Math.min(0.85, g.down * (1 + lost / 50)) ? 'down' : 'stand';
}

// ---------- corpo ----------
const REST = { L: [0.13, 0.085, 0.2], R: [-0.14, 0.1, -0.2] };
const GUARD = { L: [0.13, 1.47, 0.36], R: [-0.1, 1.46, 0.25] };
/**
 * Giro do quadril e dos ombros (rad, + = para a esquerda), inclinação, tombo lateral e quanto
 * o quadril baixa e avança (m) no contato. Em `from`, onde a mão ou o pé passa ao armar.
 */
const CORPO = {
    jab: { hip: -0.08, trunk: -0.3, lean: 0.09, tilt: 0, sink: 0.01, push: 0.11, from: [0.14, 1.44, 0.26] },
    direto: { hip: 0.62, trunk: 0.5, lean: 0.16, tilt: 0.04, sink: 0.03, push: 0.14, from: [-0.17, 1.42, 0.1] },
    cruzado: { hip: -0.34, trunk: -0.42, lean: 0.07, tilt: 0.05, sink: 0.03, push: 0.1, from: [0.42, 1.4, 0.16], arc: 0.3 },
    gancho: { hip: 0.5, trunk: 0.36, lean: -0.06, tilt: 0, sink: -0.04, push: 0.13, dip: 0.12, from: [-0.2, 1.02, 0.16], lift: -0.16 },
    baixo: { hip: 1.0, trunk: -0.34, lean: 0.03, tilt: 0.14, sink: 0, push: 0.15, from: [-0.3, 0.36, -0.12] },
    frontal: { hip: 0.42, trunk: -0.2, lean: -0.4, tilt: 0, sink: -0.02, push: 0.11, from: [-0.1, 0.65, 0.27] },
    rodado: { hip: 1.35, trunk: -0.55, lean: -0.16, tilt: 0.52, sink: -0.02, push: 0.12, from: [-0.34, 0.72, 0.06] },
    chao: { hip: 0.55, trunk: -0.3, lean: 0.12, tilt: 0.04, sink: 0.02, push: 0.1, from: [-0.18, 0.34, -0.42] },
    pisao: { hip: 0.3, trunk: -0.1, lean: 0.2, tilt: 0, sink: 0, push: 0.09, from: [-0.1, 0.72, 0.28] }
};
const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const before = NAMES.map(() => new THREE.Quaternion());
const spot = new THREE.Vector3(), target = new THREE.Vector3(), pole = new THREE.Vector3(), mid = new THREE.Vector3();
const hips = new THREE.Matrix4(), trunk = new THREE.Matrix4();
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler();
const Y = new THREE.Vector3(0, 1, 0);

const closed = new Map();
/** Abre as mãos de quem parou de lutar. Uma vez por quadro. */
export function unclench() {
    for (const [h, left] of closed) {
        if (left > 0) { closed.set(h, left - 1); continue; }
        h.bones.handL.scale.setScalar(1);
        h.bones.handR.scale.setScalar(1);
        closed.delete(h);
    }
}

/** Armar e bater: pesos de 0 a 1 no instante `u` do golpe. */
export function swing(kind, u) {
    const { at, foot } = GOLPES[kind];
    // A bacia começa a girar antes do ombro. No chute a perna arma,
    // estende e recolhe com o joelho ainda no alto antes de voltar à base.
    return {
        wind: smoothstep(0, 0.42 * at, u) * (1 - smoothstep(0.42 * at, at, u)),
        drive: smoothstep(0.25 * at, 0.91 * at, u) * (1 - smoothstep(at + 0.04, 0.94, u)),
        chamber: foot ? smoothstep(0, 0.53 * at, u) * (1 - smoothstep(0.67, 0.96, u)) : 0,
        hit: u < at ? smoothstep((foot ? 0.49 : 0.34) * at, at, u) ** 1.2 : 1 - smoothstep(at + 0.03, foot ? 0.79 : 0.89, u)
    };
}

/**
 * Base de luta e golpe sobre a pose atual.
 * @param {{ k?: number, t?: number, plant?: number, blow?: string, u?: number, reach?: number, high?: number, block?: number }} o
 *   peso, relógio do balanço, pés plantados, golpe e instante (0 a 1), distância e altura do
 *   ponto de contato em metros a partir dos pés, e braços fechados na defesa
 */
export function fight(h, { k = 1, t = 0, plant = 1, blow = '', u = 0, reach = 0.8, high = 1.6, block = 0 }) {
    if (k < 0.01) return;
    const b = h.bones;
    if (k > 0.5) closed.set(h, 2);
    const unit = 1 / (h.object?.scale?.y || 1);
    const c = blow ? CORPO[blow] : null, g = blow ? GOLPES[blow] : null;
    const { wind, hit, drive, chamber } = blow ? swing(blow, u) : { wind: 0, hit: 0, drive: 0, chamber: 0 };
    const kick = !!g?.foot;
    NAMES.forEach((n, i) => before[i].copy(b[n].quaternion));
    spot.copy(b.hips.position);

    const sway = Math.sin(t), bob = Math.abs(Math.sin(t)) * 0.012;
    const legs = Math.max(plant, chamber, drive);
    const hip = -0.3 + (c ? c.hip * drive - 0.18 * Math.sign(c.hip) * wind : 0);
    const chest = -0.16 + (c ? c.trunk * hit - 0.3 * Math.sign(c.trunk) * wind : 0);
    const lean = 0.13 + 0.12 * block + (c ? c.lean * hit : 0);
    const tilt = c ? c.tilt * hit : 0;
    const drop = 0.055 + bob + 0.03 * block + (c ? c.sink * hit + (c.dip || 0) * wind : 0);
    const over = kick ? 0.13 * chamber : 0.035 * (drive - wind);
    const forward = c ? c.push * drive - (kick ? 0 : 0.04 * wind) : 0;
    b.hips.position.set(0.02 * sway * (1 - drive) + over, 0.96 - drop, 0.015 + forward);
    b.hips.rotation.set(lean * 0.25, hip, -tilt * 0.55);
    b.spine.rotation.set(lean * 0.45, chest * 0.45, -tilt * 0.3);
    b.chest.rotation.set(lean * 0.5, chest * 0.55, -tilt * 0.15);
    // O rosto não sai do alvo; o queixo fica guardado.
    const face = -(hip + chest);
    b.neck.rotation.set(-lean * 0.3, clamp(face * 0.45, -0.7, 0.7), tilt * 0.35);
    b.head.rotation.set(-lean * 0.35 + 0.1 + 0.12 * block, clamp(face * 0.5, -0.8, 0.8), tilt * 0.35);
    for (const bone of [b.hips, b.spine, b.chest]) bone.updateMatrix();
    hips.copy(b.hips.matrix);
    trunk.multiplyMatrices(hips, b.spine.matrix).multiply(b.chest.matrix);

    for (const s of [1, -1]) {
        const L = s > 0, side = L ? 'L' : 'R';
        // mão: guarda junto ao queixo, que gira com os ombros
        mid.fromArray(GUARD[side]);
        mid.y += 0.012 * Math.sin(t * 2 + s) + 0.05 * block - drop;
        mid.x *= 1 - 0.35 * block;
        mid.z -= 0.1 * block;
        mid.applyAxisAngle(Y, (hip + chest) * (kick ? 0.5 : 0.72));
        mid.x += over;
        mid.z += forward;
        if (kick) {
            // no chute os braços abrem para equilibrar
            mid.x += s * (L ? 0.08 : 0.31) * drive;
            mid.y -= (L ? 0.02 : 0.28) * drive;
            mid.z -= (L ? 0.02 : 0.39) * drive;
        }
        const mine = g && !kick && g.hand === s;
        let wide = 0.3;
        if (mine) {
            target.fromArray(c.from);
            mid.lerp(target, wind);
            target.set(0, high, reach).multiplyScalar(unit);
            mid.lerp(target, hit);
            const pass = Math.sin(Math.PI * Math.min(1, hit)) * (u < g.at ? 1 : 0.35);
            mid.x += s * (c.arc || 0) * pass;
            mid.y += (c.lift || 0) * pass;
            wide = c.arc ? 1.1 : c.lift ? 0.25 : 0.45;
        }
        limb(trunk, b['arm' + side], b['fore' + side], b['hand' + side], mid, pole.set(s * wide, mine && c.arc ? -0.15 : -1, -0.25), mine ? -s * 0.9 * hit : 0, q2);
        const hand = b['hand' + side];
        hand.quaternion.identity();
        // A mão tem um só osso. Compacta os dedos e alinha os nós com o antebraço.
        if (k > 0.5) hand.scale.set(1.32, 0.46, 0.78);
        if (mine) {
            q.setFromEuler(e.set(-Math.PI / 2, 0, s * (c.lift ? 0.24 : 1.1), 'ZXY'));
            hand.quaternion.slerp(q2.invert().multiply(q), hit);
        }

        // pé
        if (legs < 0.01) continue;
        mid.fromArray(REST[side]);
        if (!L && !kick) mid.y += 0.05 * drive;
        let knee = pole.set(s * 0.22, 0.25, 1), tip = L ? 0 : 0.16 + 0.35 * drive, yaw = L ? -0.12 : -0.55 + 0.5 * drive;
        if (kick && L) yaw += c.hip * 0.8 * drive;
        const point = kick && !L;
        if (point) {
            target.fromArray(c.from);
            mid.lerp(target, chamber);
            target.set(blow === 'rodado' || blow === 'baixo' ? 0.1 : 0, high, reach).multiplyScalar(unit);
            mid.lerp(target, hit);
            const pass = Math.sin(Math.PI * Math.min(1, hit)) * (u < g.at ? 1 : 0.3);
            if (blow === 'rodado' || blow === 'baixo') mid.x -= 0.34 * pass;
            if (blow === 'frontal') mid.y += 0.08 * pass;
            if (blow === 'pisao') mid.y += 0.3 * pass;
            knee = blow === 'rodado' ? pole.set(-0.5 + 0.7 * hit, 0.7, 0.5) : pole.set(-0.25, 0.6, 1);
            tip = 0.16 * (1 - chamber) - (blow === 'frontal' ? 1.32 * hit + 0.2 * chamber : 0.15 * chamber);
            yaw = -0.55 * (1 - chamber);
        }
        limb(hips, b['thigh' + side], b['shin' + side], b['foot' + side], mid, knee, 0, q2);
        const foot = b['foot' + side];
        foot.quaternion.copy(q2).invert().multiply(q.setFromEuler(e.set(tip, yaw, 0, 'YXZ')));
        if (point && blow !== 'frontal' && blow !== 'pisao') foot.quaternion.slerp(q.setFromEuler(e.set(0.3 + 0.35 * hit, 0, 0)), chamber);
    }

    // mistura com a pose que estava: as pernas seguem a passada quando há deslocamento
    NAMES.forEach((n, i) => {
        const w = /thigh|shin|foot/.test(n) ? k * legs : k;
        q.copy(b[n].quaternion);
        b[n].quaternion.copy(before[i]).slerp(q, w);
    });
    b.hips.position.lerpVectors(spot, mid.copy(b.hips.position), k * (0.25 + 0.75 * legs));
}

/** Quem levou: `zone` decide o movimento. `u` de 0 a 1, `amp` a força. */
export function recoil(b, zone, u, side, amp = 1) {
    const k = Math.sin(Math.PI * Math.min(1, u) ** 0.5) * amp;
    if (zone === 'block') {
        // Absorve nos braços junto ao rosto, sem o chicote de um soco no queixo.
        b.hips.position.z -= 0.055 * k;
        b.spine.rotation.x -= 0.13 * k;
        b.chest.rotation.y += side * 0.1 * k;
        b.foreL.rotation.x -= 0.19 * k;
        b.foreR.rotation.x -= 0.19 * k;
    } else if (zone === 'head') {
        b.neck.rotation.y += side * 0.4 * k;
        b.head.rotation.y += side * 0.6 * k;
        b.head.rotation.x -= 0.38 * k;
        b.head.rotation.z += side * 0.22 * k;
        b.chest.rotation.y += side * 0.36 * k;
        b.spine.rotation.x -= 0.24 * k;
        b.spine.rotation.z += side * 0.1 * k;
    } else if (zone === 'leg') {
        b.thighL.rotation.x -= 0.55 * k;
        b.shinL.rotation.x += 0.95 * k;
        b.hips.position.y -= 0.11 * k;
        b.hips.rotation.z += 0.16 * k;
        b.spine.rotation.x += 0.3 * k;
        b.armL.rotation.x += (-0.5 - b.armL.rotation.x) * 0.6 * k;
    } else {
        b.spine.rotation.x += 0.52 * k;
        b.chest.rotation.x += 0.3 * k;
        b.hips.position.z -= 0.12 * k;
        b.hips.rotation.x += 0.1 * k;
        b.head.rotation.x += 0.2 * k;
        for (const s of [1, -1]) {
            const arm = s > 0 ? b.armL : b.armR, fore = s > 0 ? b.foreL : b.foreR;
            arm.rotation.x += (-0.5 - arm.rotation.x) * k;
            arm.rotation.z += (-s * 0.3 - arm.rotation.z) * k;
            fore.rotation.x += (-1.45 - fore.rotation.x) * k;
        }
    }
}

const reachTo = (h, s, x, y, z, k, bend) => {
    const b = h.bones, side = s > 0 ? 'L' : 'R';
    const arm = b['arm' + side], fore = b['fore' + side], hand = b['hand' + side];
    q.copy(arm.quaternion);
    q2.copy(fore.quaternion);
    limb(trunk, arm, fore, hand, target.set(x, y, z), pole.set(s * bend, -0.55, -0.2));
    arm.quaternion.slerp(q, 1 - k);
    fore.quaternion.slerp(q2, 1 - k);
};
function trunkOf(b) {
    for (const bone of [b.hips, b.spine, b.chest]) bone.updateMatrix();
    trunk.multiplyMatrices(b.hips.matrix, b.spine.matrix).multiply(b.chest.matrix);
}

/** Abraço por trás: as mãos se fecham na frente do peito de quem é segurado. */
export function grab(h, k, pull) {
    const b = h.bones;
    b.spine.rotation.x += (-0.06 - 0.14 * pull - b.spine.rotation.x) * k;
    b.hips.position.y -= 0.05 * k;
    b.hips.rotation.z += 0.05 * Math.sin(pull * 17) * k;
    b.head.rotation.y += 0.3 * k;
    trunkOf(b);
    for (const s of [1, -1]) reachTo(h, s, s * 0.05, 1.24 - s * 0.05, 0.5, k, 1.1);
}

/** Preso: braços colados e o corpo torcendo a cada tentativa de sair. */
export function caught(h, k, t, effort) {
    const b = h.bones;
    const twist = Math.sin(t * 13) * (0.1 + 0.4 * effort);
    b.hips.rotation.y += twist * 0.5 * k;
    b.chest.rotation.y -= twist * k;
    b.spine.rotation.x += (0.2 + 0.25 * effort) * k;
    b.head.rotation.x -= 0.2 * k;
    b.head.rotation.y += twist * 0.8 * k;
    trunkOf(b);
    for (const s of [1, -1]) reachTo(h, s, s * 0.15, 1.14, 0.24, k, 1);
}

/** Algemado: punhos juntos nas costas, peito aberto e cabeça baixa. */
export function render(h, k, t) {
    const b = h.bones, breath = 0.03 * Math.sin(t * 2.1);
    b.spine.rotation.x += (0.16 + breath - b.spine.rotation.x) * k;
    b.neck.rotation.x += 0.2 * k;
    b.head.rotation.x += 0.28 * k;
    trunkOf(b);
    for (const s of [1, -1]) reachTo(h, s, s * 0.035, 0.98, -0.2, k, 1.3);
}

/** Celular na altura dos olhos, com as duas mãos. */
export function film(h, k, t) {
    const b = h.bones, drift = 0.02 * Math.sin(t * 1.3);
    trunkOf(b);
    reachTo(h, -1, -0.03, 1.56 + drift, 0.4, k, 0.5);
    reachTo(h, 1, 0.05, 1.5 + drift, 0.38, k, 0.5);
    b.head.rotation.x += 0.04 * k;
}
