/**
 * Cenas do dia a dia da orla, fora dos lugares fixos (banco, quiosque, cadeira):
 *
 *   violao    alguém toca sentado no chão e um ou dois escutam (jardim e alto da areia)
 *   ducha     banho no chuveiro da praia, com a água caindo; ao lado, quem lava o pé na bica baixa
 *   domino    quatro idosos numa mesa de concreto do jardim, com as pedras na mesa
 *   castelo   criança montando castelo perto da água, com um adulto ao lado
 *   alonga    alongamento e ginástica leve no calçadão
 *   rua       pessoa em situação de rua: papelão, cobertor e sacola junto ao canto do jardim
 *   selfie    dupla tirando foto com o mar atrás
 *   balanco   crianças nos balanços do parquinho (balanco.js)
 *   parque    escorregador, gangorra e pega-pega (parque.js)
 *
 * O sorteio é por trecho fixo de orla (`CELL` m): a mesma cena está sempre no mesmo lugar.
 * Posições em metros no corpo da pessoa (+z à frente, +x à esquerda dela), divididas pela escala.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { ZONES, gardenKind, hasSand, sandWidth, onSand, worldGroundY, warpZ } from './config.js';
import { limb } from './bike.js';
import { DUSK } from './batch.js';
import { Seesaws, YARDS, kidsOf, travel } from './parque.js';
import { ROPE } from './parquinho.js';
import { SEATS, SwingSet, kidAngle, kidSpeed, swingPose, swingSet } from './balanco.js';

export const CELL = 31;
const SWING_ID = 61000;
const trunk = new THREE.Matrix4(), hipM = new THREE.Matrix4();
const goal = new THREE.Vector3(), pole = new THREE.Vector3(), v = new THREE.Vector3();
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();

function frames(b) {
    b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
    hipM.copy(b.hips.matrix);
    trunk.copy(hipM).multiply(b.spine.matrix).multiply(b.chest.matrix);
}
function hand(h, s, x, y, z, px = s * 0.8, py = -0.6, pz = -0.2) {
    const b = h.bones, k = 1 / h.object.scale.y;
    limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, goal.set(x, y, z).multiplyScalar(k), pole.set(px, py, pz));
}
function foot(h, s, x, y, z, px = s * 0.8, py = 0.7, pz = 0.4) {
    const b = h.bones, k = 1 / h.object.scale.y;
    limb(hipM, s > 0 ? b.thighL : b.thighR, s > 0 ? b.shinL : b.shinR, s > 0 ? b.footL : b.footR, goal.set(x, y, z).multiplyScalar(k), pole.set(px, py, pz));
}
function torso(b, y, z, hip, spine, chest, k) {
    b.hips.position.set(0, y * k, z * k);
    b.hips.rotation.set(hip, 0, 0);
    b.spine.rotation.set(spine, 0, 0);
    b.chest.rotation.set(chest, 0, 0);
}

/** Violão no colo, preso ao osso do peito. */
const IN_LAP = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.45, 0.12, 0.34)).setPosition(-0.04, -0.12, 0.235);

const POSES = {
    /** Pernas cruzadas no chão, batendo o pé no ritmo ou só olhando. */
    chao(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        torso(b, 0.13, -0.06, -0.12, 0.22, 0.12 + Math.sin(t * 1.1) * 0.01, k);
        b.neck.rotation.set(-0.08, Math.sin(t * 0.31) * 0.25, 0);
        b.head.rotation.set(-0.1 + Math.sin(t * 2.6) * 0.025, Math.sin(t * 0.31) * 0.2, 0);
        frames(b);
        for (const s of [1, -1]) {
            foot(h, s, -s * 0.13, 0.08, 0.3 + (s > 0 ? 0.08 : 0));
            hand(h, s, s * 0.3, 0.27, 0.22);
        }
    },
    violao(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        const beat = t * 5.2;
        torso(b, 0.13, -0.06, -0.1, 0.26, 0.14, k);
        b.chest.rotation.y = -0.12;
        b.neck.rotation.set(0.1, 0.18 * Math.sin(t * 0.4), 0);
        b.head.rotation.set(0.1 + 0.05 * Math.sin(beat / 2), 0.22 + 0.2 * Math.sin(t * 0.27), 0.05 * Math.sin(beat / 4));
        frames(b);
        for (const s of [1, -1]) foot(h, s, -s * 0.13, 0.08, 0.3 + (s > 0 ? 0.08 : 0));
        // a esquerda troca de acorde a cada dois compassos, a direita bate nas cordas
        const chord = Math.floor(beat / (Math.PI * 4)) % 3;
        const onGuitar = (s, x, y, z, px, py, pz) => limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR,
            goal.set(x, y, z).applyMatrix4(IN_LAP).applyMatrix4(trunk), pole.set(px, py, pz));
        onGuitar(1, 0.6 - chord * 0.07, -0.075, 0.0, 0.8, -1, -0.2);
        onGuitar(-1, -0.02, 0.12 + 0.05 * Math.sin(beat), 0.1, -1, 0.2, 0.1);
        b.handL.rotation.set(-0.5, 0, -0.5);
        b.handR.rotation.set(-0.25, 0, 0.3 + 0.2 * Math.sin(beat));
    },
    /** Sentado à mesa: pensa, bate a pedra e olha para os outros. */
    domino(h, t, who) {
        const b = h.bones, k = 1 / h.object.scale.y;
        const turn = ((t * 0.16 + (who % 4) * 0.25) % 1 + 1) % 1;
        const play = Math.max(0, Math.sin(turn * Math.PI * 7)) * (turn < 0.143 ? 1 : 0);
        torso(b, 0.465 + 0.133 * h.object.scale.y, 0, 0.02, 0.18 + 0.1 * play, 0.12, k);
        b.neck.rotation.set(0.14, Math.sin(t * 0.37 + who) * 0.3, 0);
        b.head.rotation.set(0.16 - 0.1 * play, Math.sin(t * 0.37 + who) * 0.25, 0);
        frames(b);
        for (const s of [1, -1]) foot(h, s, s * 0.14, 0.06, 0.42, s * 0.1, 1, 0.4);
        hand(h, 1, 0.13, 0.81, 0.36);
        hand(h, -1, -0.12 + 0.1 * play, 0.82 + 0.16 * Math.sin(play * Math.PI), 0.36 + 0.22 * play);
    },
    /** Ajoelhado, juntando areia com as mãos. */
    castelo(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        const w = Math.sin(t * 2.2);
        torso(b, 0.3, -0.18, 0.32, 0.36, 0.16, k);
        b.neck.rotation.set(-0.1, 0, 0);
        b.head.rotation.set(-0.02, 0.2 * Math.sin(t * 0.5), 0);
        frames(b);
        for (const s of [1, -1]) {
            foot(h, s, s * 0.13, 0.06, -0.34, s * 0.3, -0.2, 1);
            hand(h, s, s * (0.15 + 0.05 * w), 0.16 + 0.1 * Math.max(0, w * s), 0.36 + 0.05 * w * s);
        }
    },
    ducha(h, t, who) {
        const b = h.bones, k = 1 / h.object.scale.y;
        const phase = (t * 0.17 + who * 0.13) % 1, w = Math.sin(t * 6.4);
        torso(b, 0.955, 0, 0, phase < 0.5 ? -0.05 : 0.16, 0, k);
        b.neck.rotation.set(phase < 0.5 ? -0.25 : 0.2, 0, 0);
        b.head.rotation.set(phase < 0.5 ? -0.3 : 0.15, 0.12 * Math.sin(t), 0);
        b.thighL.rotation.set(-0.06, 0, 0.09); b.thighR.rotation.set(0.05, 0, -0.09);
        b.shinL.rotation.x = 0.08; b.shinR.rotation.x = 0.03;
        frames(b);
        if (phase < 0.5) for (const s of [1, -1]) hand(h, s, s * (0.1 + 0.02 * w * s), 1.72 + 0.03 * w * s, 0.06, s, 0.2, 0.3);
        else {
            const side = phase < 0.75 ? 1 : -1;
            hand(h, -side, side * 0.2, 1.22 + 0.14 * Math.sin(t * 3), 0.13);
            hand(h, side, side * 0.3, 1.0, 0.16);
        }
    },
    /** Um pé de cada vez embaixo da bica: enxágua, abaixa e esfrega com a mão. */
    lavape(h, t, who) {
        const b = h.bones, k = 1 / h.object.scale.y;
        const u = (t * 0.13 + (who % 9) * 0.11) % 1, side = u < 0.5 ? 1 : -1, v2 = (u * 2) % 1;
        const up = Math.min(1, v2 * 8, (1 - v2) * 8), rub = Math.max(0, Math.min(1, (v2 - 0.35) * 8, (0.85 - v2) * 8)), w = Math.sin(t * 9);
        torso(b, 0.94 - 0.05 * rub, -0.05 * rub, 0.1 + 0.62 * rub, 0.12 + 0.42 * rub, 0.08 + 0.2 * rub, k);
        b.neck.rotation.set(0.18, 0, 0); b.head.rotation.set(0.2, 0, 0);
        frames(b);
        foot(h, -side, -side * 0.1, 0.085, 0, -side * 0.1, 0.2, 1);
        foot(h, side, side * (0.1 - 0.06 * up), 0.085 + (0.13 + 0.12 * rub) * up, 0.42 * up + 0.02 * w * up * (1 - rub), side * 0.4, 0.6, 1);
        hand(h, side, side * (0.24 - 0.17 * rub), 0.92 - 0.58 * rub, 0.06 + 0.36 * rub + 0.03 * w * rub);
        hand(h, -side, -side * (0.26 - 0.04 * rub), 0.9 - 0.16 * rub, 0.05 + 0.5 * rub);
    },
    /** Quatro posturas de 6 s: lateral para os dois lados, ponta do pé e braços abertos. */
    alonga(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        const n = Math.floor(t / 6) % 4, f = Math.min(1, (t % 6) * 1.2, (6 - (t % 6)) * 1.2), ease = f * f * (3 - 2 * f);
        const side = n === 0 ? 1 : n === 1 ? -1 : 0;
        torso(b, 0.93, 0, n === 2 ? 0.7 * ease : 0, n === 2 ? 0.6 * ease : 0, n === 2 ? 0.3 * ease : 0, k);
        b.spine.rotation.z = side * 0.32 * ease;
        b.chest.rotation.z = side * 0.24 * ease;
        b.neck.rotation.set(0, 0, 0); b.head.rotation.set(n === 2 ? 0.2 : 0, 0, 0);
        frames(b);
        for (const s of [1, -1]) {
            foot(h, s, s * 0.24, 0.085, 0, s * 0.1, 0.2, 1);
            if (side) {
                if (s === -side) { b.armL.rotation.set(0, 0, 0); hand(h, s, side * 0.42 * ease + s * 0.2 * (1 - ease), 0.9 + 0.88 * ease, 0.04, s * 0.6, 0.8, 0.2); }
                else hand(h, s, s * 0.24, 0.94, 0.05);
            } else if (n === 2) hand(h, s, s * 0.14, 0.92 - 0.72 * ease, 0.16 + 0.26 * ease);
            else hand(h, s, s * (0.24 + 0.5 * ease), 0.86 + 0.56 * ease, -0.06 * ease, s * 0.2, -1, -0.2);
        }
    },
    /** Deitado de lado sobre o papelão, com a cabeça no braço. */
    dorme(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.position.set(0, 0.16 * k, 0);
        b.hips.rotation.set(0, 0, 0);
        b.hips.quaternion.setFromEuler(e.set(-Math.PI / 2, 0, 0)).premultiply(q.setFromAxisAngle(v.set(0, 0, 1), -1.35));
        b.spine.rotation.set(0.22, 0, 0);
        b.chest.rotation.set(0.2 + Math.sin(t * 1.2) * 0.018, 0, 0);
        b.neck.rotation.set(0.2, 0, 0.1); b.head.rotation.set(0.1, 0, 0.22);
        b.thighL.rotation.set(-1.05, 0, 0.05); b.shinL.rotation.set(1.35, 0, 0);
        b.thighR.rotation.set(-0.8, 0, -0.05); b.shinR.rotation.set(1.2, 0, 0);
        b.footL.rotation.set(0.3, 0, 0); b.footR.rotation.set(0.3, 0, 0);
        b.armL.rotation.set(-1.1, 0, 0.15); b.foreL.rotation.set(-1.5, 0, 0);
        b.armR.rotation.set(-1.9, 0, 0.2); b.foreR.rotation.set(-1.7, 0, 0);
    },
    /** Sentado encostado, joelhos dobrados. */
    encosta(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        torso(b, 0.13, 0, -0.32, 0.2, 0.2 + Math.sin(t) * 0.012, k);
        b.neck.rotation.set(0.12, Math.sin(t * 0.23) * 0.35, 0);
        b.head.rotation.set(0.12, Math.sin(t * 0.23) * 0.2, 0);
        frames(b);
        for (const s of [1, -1]) {
            foot(h, s, s * 0.13, 0.07, 0.5, s * 0.1, 1, 0);
            hand(h, s, s * 0.11, 0.46, 0.34);
        }
    },
    /** De bruços, queixo nas mãos, balançando os pés. */
    bruco(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.position.set(0, 0.125 * k, -0.1 * k);
        b.hips.rotation.set(1.52, 0, 0);
        b.spine.rotation.set(-0.3, 0, 0);
        b.chest.rotation.set(-0.36 + Math.sin(t * 1.3) * 0.012, 0, 0);
        b.neck.rotation.set(-0.42, Math.sin(t * 0.3) * 0.2, 0);
        b.head.rotation.set(-0.3, Math.sin(t * 0.3) * 0.25, 0);
        const kick = Math.max(0, Math.sin(t * 0.21)) ** 0.5;
        for (const [s, thigh, shin, tip] of [[1, b.thighL, b.shinL, b.footL], [-1, b.thighR, b.shinR, b.footR]]) {
            thigh.rotation.set(0.04, 0, s * 0.05);
            shin.rotation.set(kick * (1.1 + 0.4 * Math.sin(t * 2.1 + s)), 0, 0);
            tip.rotation.set(0.85, 0, 0);
        }
        frames(b);
        for (const s of [1, -1]) hand(h, s, s * 0.05, 0.27, 0.62, s * 0.9, -1, 0.6);
    },
    /** Deitado de lado, cabeça apoiada na mão. */
    lado(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.position.set(0, 0.17 * k, 0);
        b.hips.quaternion.setFromEuler(e.set(-Math.PI / 2, 0, 0)).premultiply(q.setFromAxisAngle(v.set(0, 0, 1), -1.42));
        b.spine.rotation.set(0.06, 0, 0.16);
        b.chest.rotation.set(0.04 + Math.sin(t * 1.2) * 0.012, 0, 0.24);
        b.neck.rotation.set(0.05, 0, 0.3); b.head.rotation.set(0.05, 0.12 * Math.sin(t * 0.33), 0.34);
        b.thighL.rotation.set(-0.7, 0, 0.02); b.shinL.rotation.set(1.05, 0, 0);
        b.thighR.rotation.set(-0.1, 0, 0); b.shinR.rotation.set(0.2, 0, 0);
        b.footL.rotation.set(0.35, 0, 0); b.footR.rotation.set(0.35, 0, 0);
        b.armR.rotation.set(-1.5, 0, -1.2); b.foreR.rotation.set(-2.25, 0, 0);
        b.armL.rotation.set(-0.35, 0, 0.1); b.foreL.rotation.set(-0.7, 0, 0);
    },
    /** Sentado, mãos apoiadas atrás e pernas esticadas para o sol. */
    apoio(h, t, who) {
        const b = h.bones, k = 1 / h.object.scale.y, bend = who % 3 === 0;
        torso(b, 0.13, 0, -0.42, 0.05, 0.02 + Math.sin(t * 1.1) * 0.012, k);
        b.neck.rotation.set(0.16, Math.sin(t * 0.27 + who) * 0.4, 0);
        b.head.rotation.set(0.12, Math.sin(t * 0.27 + who) * 0.25, 0);
        frames(b);
        for (const s of [1, -1]) {
            const up = bend && s > 0;
            foot(h, s, s * 0.1, 0.07, up ? 0.52 : 0.84, s * 0.1, 1, 0);
            hand(h, s, s * 0.25, 0.05, -0.4, s * 0.5, 0.3, -1);
        }
    },
    /** Pequeno de pernas abertas, batendo a pá na areia. */
    balde(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y, w = Math.sin(t * 4.2);
        torso(b, 0.13, -0.04, 0.05, 0.22, 0.14 + 0.04 * w, k);
        b.neck.rotation.set(0.05, 0.3 * Math.sin(t * 0.6), 0);
        b.head.rotation.set(0.12, 0.3 * Math.sin(t * 0.6), 0);
        frames(b);
        for (const s of [1, -1]) foot(h, s, s * 0.24, 0.07, 0.4, s * 0.3, 1, 0.1);
        hand(h, -1, -0.1, 0.17 + 0.1 * Math.max(0, w), 0.33);
        hand(h, 1, 0.16, 0.14, 0.27);
    },
    selfie(h, t) {
        const b = h.bones, k = 1 / h.object.scale.y;
        torso(b, 0.955, 0, 0, -0.03, 0, k);
        b.chest.rotation.y = -0.15;
        b.neck.rotation.set(-0.1, -0.12, 0); b.head.rotation.set(-0.14, -0.14, -0.1);
        b.thighR.rotation.set(-0.12, 0, -0.08); b.shinR.rotation.x = 0.2;
        frames(b);
        hand(h, -1, -0.34, 1.62 + 0.02 * Math.sin(t * 1.3), 0.5, -0.6, -1, 0);
        hand(h, 1, 0.22, 0.98, 0.07);
    }
};
/** Sobe a escada, desce sentado e volta correndo: o passo vem de `travel`. */
POSES.escorrega = (h, t, who, act) => {
    const b = h.bones, k = 1 / h.object.scale.y, up = act.up;
    if (act.stage === 'volta') return running(h, act.phase, act.speed);
    if (act.stage === 'sobe') {
        const w = act.k * Math.PI;
        torso(b, up + 0.6 / k, 0, 0.3, 0.12, 0.05, k);
        b.neck.rotation.set(-0.2, 0, 0); b.head.rotation.set(-0.12, 0, 0);
        frames(b);
        for (const s of [1, -1]) {
            const l = Math.max(0, Math.sin(w + (s > 0 ? 0 : Math.PI)));
            foot(h, s, s * 0.09, up + 0.05 + 0.2 * l, 0.1 + 0.08 * l, s * 0.2, 0.4, 1);
            hand(h, s, s * 0.2, up + 0.78 + 0.14 * (1 - l), 0.3);
        }
        return;
    }
    const slide = act.stage === 'desce', rise = slide ? 0 : 1 - act.k;
    torso(b, up + 0.13 + 0.3 * rise, 0, slide ? 0.06 : 0.1, 0.1, 0.05, k);
    b.neck.rotation.set(0, 0, 0); b.head.rotation.set(-0.12, 0.2 * Math.sin(t * 3), 0);
    frames(b);
    for (const s of [1, -1]) {
        foot(h, s, s * 0.09, up + (slide ? -0.13 : 0.06), 0.46 - 0.2 * rise, s * 0.1, 1, 0);
        if (slide) hand(h, s, s * 0.36, up + 0.74, 0.02 - 0.12 * act.k, s, 0.2, -0.3);
        else hand(h, s, s * 0.27, up + 0.32, 0.08);
    }
};
POSES.gangorra = (h, t, who, act) => {
    const b = h.bones, k = 1 / h.object.scale.y, y = act.up;
    torso(b, y + 0.1, -0.02, act.a * 0.7, 0.1 + 0.25 * Math.max(0, act.a), 0.08, k);
    b.neck.rotation.set(-0.05, 0, 0); b.head.rotation.set(-0.08, 0.15 * Math.sin(t * 0.8 + who), 0);
    frames(b);
    for (const s of [1, -1]) {
        foot(h, s, s * 0.2, Math.max(0.07, y - 0.36), 0.16, s * 0.5, 0.8, 0.6);
        hand(h, s, s * 0.13, y + 0.23 - act.a * 0.3, 0.33);
    }
};
/** Atrás do balanço: as mãos encontram as costas da criança quando ela volta e a mandam de novo. */
const PUSH = 1.3;
let tHand = () => 0;            // defasagem de relógio de cada pessoa, a mesma de life.js
POSES.empurra = (h, t, who) => {
    const b = h.bones, k = 1 / h.object.scale.y, id = who - SWING_ID - 500;
    const a = kidAngle(id, t - tHand(who) + tHand(id + SWING_ID)), w = kidSpeed(id, t - tHand(who) + tHand(id + SWING_ID));
    const near = PUSH - 0.17 + ROPE * Math.sin(a), touch = Math.max(0, Math.min(1, (0.72 - near) / 0.3));
    torso(b, 0.94, 0, 0.06, 0.08 + 0.14 * touch, 0.05, k);
    b.neck.rotation.set(0.12, 0, 0); b.head.rotation.set(0.1, 0, 0);
    frames(b);
    foot(h, 1, 0.12, 0.085, 0.2, 0.1, 0.2, 1); foot(h, -1, -0.13, 0.085, -0.16, -0.1, 0.2, 1);
    const z = Math.min(0.56, Math.max(0.3, near)) - (w > 0 ? 0 : 0.03);
    for (const s of [1, -1]) hand(h, s, s * 0.13, 0.92 + 0.14 * touch, 0.2 + (z - 0.2) * Math.max(0.35, touch), s, -0.6, -0.4);
};
POSES.pega = (h, t, who, act) => running(h, act.phase, act.speed);
let running = () => {};
/** life.js entrega a corrida capturada (`stride`), para não importar people.js em círculo. */
export const setRunner = (fn) => { running = fn; };
POSES.balanco = (h, t, who) => swingPose(h, kidAngle(who - SWING_ID, t), kidSpeed(who - SWING_ID, t));
export const isScene = (mode) => mode in POSES;
/** Cenas em que a pessoa não vira para olhar o visitante nem larga o que está fazendo. */
export function poseScene(h, mode, t, who, act) {
    for (const name of ['handL', 'handR', 'footL', 'footR']) h.bones[name].rotation.set(0, 0, 0);
    POSES[mode](h, t, who, act);
}

// ---------- objetos ----------
function guitarGeometry() {
    const WOOD = 0xb06a2c, DARK = 0x3a2115;
    // tampo em z+, braço para +x; origem no cavalete
    const body = (r, x, d, c, z = 0) => P.cyl(r, r, d, x, 0, z, c, 20, Math.PI / 2);
    return P.merge([
        body(0.175, -0.08, 0.09, DARK), body(0.135, 0.12, 0.09, DARK), P.box(0.16, 0.22, 0.088, 0.03, 0, 0, DARK),
        body(0.168, -0.08, 0.006, WOOD, 0.046), body(0.128, 0.12, 0.006, WOOD, 0.046), P.box(0.16, 0.2, 0.006, 0.03, 0, 0.046, WOOD),
        body(0.042, 0.08, 0.004, 0x120b08, 0.051), P.box(0.02, 0.1, 0.012, -0.1, 0, 0.054, DARK),
        P.box(0.52, 0.05, 0.022, 0.42, 0, 0.044, 0x2a1911), P.box(0.13, 0.066, 0.018, 0.74, 0, 0.034, DARK),
        P.box(0.78, 0.022, 0.002, 0.28, 0, 0.0565, 0xd8d6cc)
    ]);
}
function tableGeometry() {
    const C = 0xb4b1a8, parts = [P.cyl(0.42, 0.42, 0.06, 0, 0.74, 0, C, 20), P.cyl(0.09, 0.14, 0.72, 0, 0.36, 0, 0x9c998f, 10)];
    for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        parts.push(P.cyl(0.17, 0.17, 0.05, Math.sin(a) * 0.78, 0.44, Math.cos(a) * 0.78, C, 14), P.cyl(0.07, 0.1, 0.42, Math.sin(a) * 0.78, 0.21, Math.cos(a) * 0.78, 0x9c998f, 8));
    }
    // pedras abertas em cobra e a mão de cada um
    for (let i = 0; i < 11; i++) parts.push(P.box(0.048, 0.012, 0.024, -0.16 + (i % 6) * 0.056, 0.776, i > 5 ? 0.05 : -0.02, 0xf1ede0, i === 5 ? 1.57 : 0));
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
        const a = (i * Math.PI) / 2, o = (k - 1.5) * 0.03;
        parts.push(P.box(0.024, 0.046, 0.011, Math.sin(a) * 0.3 + Math.cos(a) * o, 0.794, Math.cos(a) * 0.3 - Math.sin(a) * o, 0xf1ede0, a));
    }
    return P.merge(parts);
}
function castleGeometry() {
    const S = 0x8f7d60, parts = [P.cyl(0.3, 0.4, 0.09, 0, 0.03, 0, S, 14), P.cyl(0.1, 0.14, 0.24, 0, 0.18, 0, S, 10), P.cyl(0.01, 0.11, 0.1, 0, 0.35, 0, S, 10)];
    for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.6;
        parts.push(P.cyl(0.055, 0.075, 0.18, Math.sin(a) * 0.23, 0.14, Math.cos(a) * 0.23, S, 8), P.cyl(0.004, 0.06, 0.07, Math.sin(a) * 0.23, 0.265, Math.cos(a) * 0.23, S, 8));
    }
    parts.push(P.cyl(0.1, 0.075, 0.17, 0.52, 0.09, 0.12, 0xd8342c, 12), P.box(0.05, 0.012, 0.26, -0.46, 0.03, 0.2, 0x1f6fc0, 0.6));
    return P.merge(parts);
}
function campGeometry() {
    const BOX = 0xa27d52, WOOL = 0x5b6472;
    return P.merge([
        P.box(0.92, 0.016, 1.95, 0, 0.012, 0, BOX, 0.03), P.box(0.7, 0.014, 0.9, 0.12, 0.024, -0.45, 0xb08a5e, -0.12),
        // cobertor dobrado, mochila, sacola e garrafa
        P.box(0.5, 0.09, 0.36, -0.08, 0.07, 0.78, WOOL, 0.1), P.box(0.5, 0.02, 0.36, -0.08, 0.125, 0.78, 0x8a4038, 0.1),
        P.sphere(0.2, 0.72, 0.17, 0.62, 0x2b3a4e, 1, 1.1, 0.75, 10, 8), P.sphere(0.17, 0.78, 0.13, 0.14, 0xd9d9d2, 1, 0.95, 0.9, 9, 7),
        P.cyl(0.035, 0.035, 0.2, 0.6, 0.11, -0.3, 0x9fc4cf, 8)
    ]);
}

export function createScenes(crowd, low) {
    const root = new THREE.Group();
    root.name = 'cenas';
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
    const batch = (geometry, n, mat = material) => {
        const mesh = new THREE.InstancedMesh(geometry, mat, n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = mat === material;
        mesh.receiveShadow = true;
        mesh.count = 0;
        root.add(mesh);
        return mesh;
    };
    const guitars = batch(guitarGeometry(), 6);
    const items = { domino: batch(tableGeometry(), 6), castelo: batch(castleGeometry(), 8), rua: batch(campGeometry(), 6) };
    const DROPS = low ? 18 : 40;
    const water = batch(new THREE.CylinderGeometry(0.0035, 0.0035, 0.13, 4), 10 * DROPS, new THREE.MeshStandardMaterial({ color: 0xdfeef5, roughness: 0.15, transparent: true, opacity: 0.55 }));
    const chest = crowd.joints.findIndex((j) => j.bone.name === 'chest');
    const swings = swingSet.current = new SwingSet();
    root.add(swings.mesh);
    const seesaws = new Seesaws();
    root.add(seesaws.mesh);
    let strings = 0, drops = 0, nearest = null;

    /**
     * Cenas a até `far` m de `fx`. `free(x, z, r)` devolve o ponto livre mais perto (z real) ou null.
     * `gather` e `place` são os de life.js; quem está à mesa ou no chão entra como sentado.
     */
    function plan(fx, far, { hash, gather, place, free, roster, within, showers }) {
        tHand = (who) => hash(who, 9) * 40;
        for (const mesh of Object.values(items)) mesh.count = 0;
        const put = (kind, x, z, ry) => {
            const mesh = items[kind];
            if (mesh.count >= mesh.instanceMatrix.count) return;
            mesh.setMatrixAt(mesh.count++, m.compose(v.set(x, worldGroundY(x, z), z), q.setFromEuler(e.set(0, ry, 0)), one));
            mesh.instanceMatrix.needsUpdate = true;
        };
        const sit = (list, who, mode, x, z, ry, lift = 0, day = false, tag = null) => place(list, who, mode, x, worldGroundY(x, z), 0, ry, lift, true, day, false, z, tag);
        for (let k = Math.ceil((fx - far) / CELL); k * CELL < fx + far; k++) {
            const x = k * CELL + hash(k, 80) * 16;
            const who = 52000 + k * 16;
            const kind = hash(k, 81);
            const green = gardenKind(x) === 0;
            const sand = hasSand(x) && sandWidth(x) > 36;
            const at = (z, r) => free(x, z, r);
            let p;
            if (kind < 0.2) {
                const beach = sand && hash(k, 82) < 0.45;
                if (!(beach || green) || !(p = at(beach ? warpZ(x, onSand(x, 6 + hash(k, 83) * 5)) : warpZ(x, ZONES.garden[1] - 4), 1.4))) continue;
                gather(x, 0.5, fx);
                const ry = beach ? 0.2 : hash(k, 84) * 6.28;
                sit(beach ? roster.beachAdult : roster.street, who, 'violao', p[0], p[1], ry, 0, beach);
                const n = 1 + (hash(k, 85) < 0.6 ? 1 : 0);
                for (let i = 0; i < n; i++) {
                    const a = ry + (i ? -0.75 : 0.65);
                    sit(beach ? roster.beachAdult : roster.street, who + 1 + i, 'chao', p[0] + Math.sin(a) * 1.35, p[1] + Math.cos(a) * 1.35, a + Math.PI, 0, beach);
                }
            } else if (kind < 0.4) {
                if (!green || !(p = at(warpZ(x, ZONES.garden[1] - 5.5), 1.5))) continue;
                gather(x, 0.55, fx);
                const ry = hash(k, 84) * 1.5;
                put('domino', p[0], p[1], ry);
                for (let i = 0; i < 4; i++) {
                    const a = ry + (i * Math.PI) / 2;
                    sit(roster.seated, who + i, 'domino', p[0] + Math.sin(a) * 0.78, p[1] + Math.cos(a) * 0.78, a + Math.PI, 0, true, 'veterano');
                }
            } else if (kind < 0.56) {
                if (!sand || !(p = at(warpZ(x, onSand(x, sandWidth(x) - 9)), 0.8))) continue;
                gather(x, 0.6, fx);
                put('castelo', p[0], p[1], hash(k, 84) * 6);
                sit(roster.kids, who, 'castelo', p[0], p[1] - 0.62, 0, 0, true);
                sit(roster.beachAdult, who + 1, 'chao', p[0] + 1.15, p[1] - 0.1, -1.3, 0, true);
            } else if (kind < 0.7) {
                if (!green || !(p = at(warpZ(x, ZONES.promenade[0] + 1.2), 0.5))) continue;
                gather(x, 0.8, fx);
                sit(roster.sport, who, 'alonga', p[0], p[1], 0.2, 0, false, hash(k, 86) < 0.5 ? 'veterano' : null);
            } else if (kind < 0.8) {
                if (!green || !(p = at(warpZ(x, ZONES.garden[0] + 2.2), 1.2))) continue;
                gather(x, 0.6, fx);
                const ry = Math.PI / 2 + (hash(k, 84) - 0.5) * 0.4;
                put('rua', p[0], p[1], ry);
                const lying = hash(k, 87) < 0.5;
                sit(roster.street, who, lying ? 'dorme' : 'encosta', p[0], p[1], lying ? ry : 0.1, 0, false, 'sofrido');
            } else if (kind < 0.94) {
                if (!sand || !(p = at(warpZ(x, ZONES.promenade[1] - 1), 0.7))) continue;
                gather(x, 0.8, fx);
                sit(roster.promenade, who, 'selfie', p[0], p[1], Math.PI, 0, true);
                sit(roster.promenade, who + 1, 'hips', p[0] + 0.5, p[1] + 0.08, Math.PI + 0.15, 0, true);
            }
        }
        // metade dos balanços com criança, e um adulto olhando
        SEATS.forEach((s, i) => {
            if (!within(s.x) || Math.abs(s.x - fx) > far || hash(i, 90) > 0.5 || swings.player?.id === i) return;
            gather(s.x, 0.4, fx);
            place(roster.kids, SWING_ID + i, 'balanco', s.x, s.y, 0, 0, 0, true, true, false, s.z, 'parque');
            if (hash(i, 91) < 0.55) place(roster.promenade, SWING_ID + 500 + i, 'empurra', s.x, s.y, 0, 0, 0, true, true, false, s.z - PUSH, 'responsavel');
        });
        YARDS.forEach((g, i) => {
            if (!within(g.x)) return;
            gather(g.x, 0.42, fx);
            for (const { who, mode } of kidsOf(i)) place(roster.kids, who, mode, g.x, g.y, 0, 0, 0, true, true, false, g.z, 'parque');
            // responsáveis na beirada, virados para quem brinca
            for (const [k, dx, dz, mode] of [[0, 0.7, 3.5, 'hips'], [1, 6.9, -2.7, 'idle'], [2, 3.2, -3.1, 'talk'], [3, 3.9, -3.4, 'talk'], [4, -7.4, 0.6, 'phone']]) {
                if (hash(i * 7 + (k === 3 ? 2 : k), 92) > 0.72) continue;
                place(roster.promenade, 63500 + i * 8 + k, mode, g.x + dx, g.y, 0, k === 2 ? 1.0 : k === 3 ? -1.0 : Math.atan2(1.5 - dx, -dz), 0, false, true, false, g.z + dz, 'responsavel');
            }
        });
        for (const s of showers) {
            if (!within(s.x)) continue;
            const id = 58000 + Math.round(s.x) * 8;
            gather(s.x, 0.5, fx);
            const always = Math.floor(hash(id, 87) * 4), first = Math.floor(hash(id, 86) * 3);
            [-1.2, -0.4, 0.4, 1.2].forEach((dx, i) => {
                if (i !== always && hash(id + i, 88) > 0.45) return;
                const x = s.x + dx, z = warpZ(s.x, s.z) - 0.46;
                place(roster.sun, id + i, 'ducha', x, worldGroundY(x, z) + 0.06, 0, hash(id + i, 89) < 0.6 ? Math.PI : 0, 0, true, true, true, z, 'ducha');
            });
            [-2.1, -2.65, -3.2].forEach((dx, i) => {
                if (i !== first && hash(id + i, 85) > 0.45) return;
                const x = s.x + dx, z = warpZ(s.x, s.z) - 0.74;
                place(roster.sun, id + 4 + i, 'lavape', x, worldGroundY(x, z) + 0.06, 0, 0, 0, true, true, false, z, 'ducha');
            });
        }
    }
    return {
        root,
        plan,
        /** Violão mais perto de quem ouve, para o som: { x, z, d }. */
        get music() { return nearest; },
        begin() { strings = drops = 0; nearest = null; },
        /** Depois de `crowd.write`: segura o violão, deixa a água cair. */
        hold(p, t, distance) {
            if (p.mode === 'balanco') swings.live.set(p.who - SWING_ID, kidAngle(p.who - SWING_ID, t + p.t0));
            if (p.mode === 'violao' && strings < guitars.instanceMatrix.count) {
                guitars.setMatrixAt(strings++, m.multiplyMatrices(crowd.joints[chest].world, IN_LAP));
                if (!nearest || distance < nearest.d) nearest = { x: p.x, z: p.z, d: distance };
            } else if (p.mode === 'lavape' && distance < 40 && drops + 14 <= water.instanceMatrix.count) {
                for (let i = 0; i < 14; i++) {
                    const f = (t * 3.1 + i / 14) % 1, y = 0.4 - 0.39 * f * (0.45 + 0.55 * f);
                    water.setMatrixAt(drops++, m.makeScale(1.6, 0.5, 1.6).setPosition(p.x + 0.006 * Math.sin(i * 5), p.y - 0.06 + y + 0.05, p.z + 0.53 - 0.03 * f));
                }
            } else if (p.mode === 'ducha' && distance < 45 && drops + DROPS <= water.instanceMatrix.count) {
                for (let i = 0; i < DROPS; i++) {
                    const a = i * 2.4, r = 0.075 * Math.sqrt((i + 0.5) / DROPS);
                    const f = (t * 1.65 + i * 0.618) % 1;
                    // sai a 1,2 m/s e cai livre; abaixo dos ombros a água escorre afastada do corpo
                    const fall = 1.2 * f * 0.55 + 4.9 * (f * 0.55) ** 2;
                    const y = 2.32 - fall, off = y < 1.6 ? 1 + (1.6 - y) * 2.1 : 1;
                    if (y < 0.05) { water.setMatrixAt(drops++, m.makeScale(0, 0, 0)); continue; }
                    water.setMatrixAt(drops++, m.makeTranslation(p.x + Math.cos(a) * r * off, p.y + y, p.z + Math.sin(a) * r * off));
                }
            }
        },
        end(night, x, t) {
            swings.draw(x, t);
            seesaws.draw(x, t, night <= DUSK);
            guitars.count = strings;
            guitars.instanceMatrix.needsUpdate = strings > 0;
            water.count = drops;
            water.instanceMatrix.needsUpdate = drops > 0;
            items.castelo.visible = night <= DUSK;
        }
    };
}
