/**
 * Sentar de verdade: o corpo encosta no móvel em vez de atravessar.
 *
 * Cada assento é medido na malha dele, em metros, com a origem no chão e +z para a frente:
 *   h     altura do tampo embaixo do quadril   back   z do encosto na altura do tampo
 *   tilt  inclinação do encosto (rad)          reach  quanto o pé avança do joelho
 * Medidas do corpo (malhas dos avatares, em pé, escala 1): do osso do quadril até embaixo da
 * coxa 0,133 m; até as costas da bacia 0,125 m (homem) e 0,145 m (mulher). Então
 *   quadril_y = h + 0,133·e      quadril_z = back − tan(tilt)·0,133·e + bacia·e
 * As pernas vão por cinemática inversa até o chão (tornozelo a 8 cm da sola) e as mãos, até a coxa.
 */
import * as THREE from 'three';
import { limb } from './bike.js';
import { pose } from './people.js';

export const ASSENTO = {
    banco: { h: 0.445, back: -0.12, tilt: 0.25, reach: 0.04 },
    quiosque: { h: 0.458, back: -0.205, tilt: 0.04, reach: 0 },
    plastico: { h: 0.435, back: -0.178, tilt: 0.16, reach: 0.06 },
    praia: { h: 0.262, back: -0.2, tilt: 0.42, reach: 0.24, low: true },
    pedra: { h: 0.465, back: -9, tilt: 0, reach: -0.02 }
};

const UNDER = 0.133, ANKLE = 0.08;
const hip = new THREE.Matrix4(), trunk = new THREE.Matrix4(), skull = new THREE.Matrix4();
const goal = new THREE.Vector3(), pole = new THREE.Vector3(), turn = new THREE.Quaternion(), pitch = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);

/**
 * @param {object} seat um de ASSENTO
 * @param {string} mode sit · cross (perna cruzada) · drink (leva o copo à boca) · lounge
 * @param {{ sex?: string, who?: number, fat?: number }} body
 */
export function sitOn(h, seat, mode, t, { sex = 'm', who = 0, fat = 0 } = {}) {
    const b = h.bones, e = h.object.scale.y, k = 1 / e;
    pose(h, mode === 'lounge' ? 'sit' : mode, t, sex, who);
    const thick = 0.03 * Math.max(0, fat), under = (UNDER + thick) * e, wide = ((sex === 'f' ? 0.145 : 0.125) + thick) * e;
    const y = seat.h + under;
    const z = seat.back < -1 ? 0 : seat.back - Math.tan(seat.tilt) * under + wide + 0.012;
    // o rosto continua olhando à frente por mais deitado que seja o encosto
    const lean = seat.tilt + 0.04, breath = Math.sin(t * 1.3 + who) * 0.008;
    b.hips.position.set(0, y * k, z * k);
    b.hips.rotation.set(-lean, 0, 0);
    b.spine.rotation.set(0.05, b.spine.rotation.y * 0.5, 0);
    b.chest.rotation.set(0.04 + breath, b.chest.rotation.y * 0.5, 0);
    b.neck.rotation.x = lean * 0.45 - 0.04;
    b.head.rotation.x = lean * 0.4 - 0.04;
    b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
    hip.copy(b.hips.matrix);
    trunk.copy(hip).multiply(b.spine.matrix).multiply(b.chest.matrix);

    const wide2 = (who % 5) * 0.012 + thick, knee = z + 0.4 * e;
    for (const s of [1, -1]) {
        const over = mode === 'cross' && s < 0;
        const ahead = seat.reach + (seat.low ? 0.1 * (s > 0 ? 1 : -0.4) : 0.03 * s * ((who % 3) - 1));
        if (over) goal.set(0.07, seat.h + 0.2 * e, knee + 0.2 * e);
        else goal.set(s * (0.1 + wide2) * (mode === 'cross' ? 0.7 : 1), ANKLE * e, knee + ahead);
        limb(hip, s > 0 ? b.thighL : b.thighR, s > 0 ? b.shinL : b.shinR, s > 0 ? b.footL : b.footR, goal.multiplyScalar(k), pole.set(s * 0.12, 1, 0.5), 0, turn);
        const foot = s > 0 ? b.footL : b.footR;
        foot.quaternion.copy(turn.invert());
        if (over) foot.quaternion.multiply(pitch.setFromAxisAngle(X, 0.45 + 0.08 * Math.sin(t * 2.1)));
        else if (seat.low && s > 0) foot.quaternion.multiply(pitch.setFromAxisAngle(X, -0.35));
    }
    const sip = mode === 'drink' ? Math.max(0, Math.sin(t * 0.42 + who)) ** 6 : 0;
    for (const s of [1, -1]) {
        const drink = mode === 'drink' && s < 0;
        // mão na coxa; quem bebe segura o copo à frente do peito e leva à boca
        if (drink) goal.set(-0.12 + 0.09 * sip, y + (0.3 + 0.27 * sip) * e, z + (0.34 - 0.13 * sip) * e);
        else goal.set(s * (seat.low ? 0.2 : 0.12 + wide2), y + (seat.low ? 0.15 : 0.085 + thick) * e, z + (seat.low ? 0.2 : 0.2 + 0.05 * s) * e);
        limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, goal.multiplyScalar(k), pole.set(s, -0.5, -0.7));
    }
}

/** Encolhido de medo: quase de cócoras, tronco sobre os joelhos e as mãos cobrindo a nuca. */
export function cower(h, t, who = 0) {
    const b = h.bones, shake = Math.sin(t * 23 + who) * 0.012, sway = Math.sin(t * 1.7 + who) * 0.03;
    pose(h, 'idle', t, 'm', who);
    b.hips.position.set(0, 0.36, -0.12);
    b.hips.rotation.set(0.5 + shake, 0, sway);
    b.spine.rotation.set(0.42, 0, 0);
    b.chest.rotation.set(0.3, sway, 0);
    b.neck.rotation.set(0.25, 0, 0);
    b.head.rotation.set(0.28 + shake * 2, sway, 0);
    for (const n of [b.hips, b.spine, b.chest, b.neck, b.head]) n.updateMatrix();
    hip.copy(b.hips.matrix);
    trunk.copy(hip).multiply(b.spine.matrix).multiply(b.chest.matrix);
    turn.setFromRotationMatrix(skull.copy(trunk).multiply(b.neck.matrix).multiply(b.head.matrix));
    for (const s of [1, -1]) {
        const foot = s > 0 ? b.footL : b.footR;
        goal.set(s * 0.12, ANKLE, s > 0 ? 0.12 : -0.1);
        limb(hip, s > 0 ? b.thighL : b.thighR, s > 0 ? b.shinL : b.shinR, foot, goal, pole.set(s * 0.25, 0.7, 1), 0, turn);
        foot.quaternion.copy(turn.invert());
        goal.set(s * 0.07, 0.17, -0.09).applyMatrix4(skull);
        limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, goal, pole.set(s, 0.1, 0.6));
    }
}
