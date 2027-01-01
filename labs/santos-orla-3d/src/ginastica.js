/**
 * Estações de ginástica da areia: aparelhos, lugares e as poses de cada exercício.
 *
 * FOTO / DOCUMENTO
 *   - Conjunto de aço inox polido sobre deck de tábuas castanhas, fornecido em 2015 pela Goloni
 *     (fotos do projeto "Academia Calistênica de Inox, Santos"): pórtico de quatro colunas de
 *     tubo quadrado com vigas compridas em cima, pegadas na ponta do balanço, espaldar de cinco
 *     barras, apoio de braços, barra baixa em T e painel alto preso ao pórtico.
 *   - Prefeitura (mar. 2017): a estação de calistenia do canal 3 segue o "mesmo padrão das
 *     estações espalhadas por toda a faixa de areia", todas de inox.
 *   - Na mesma foto o parquinho de troncos fica logo ao lado (parquinho.js).
 * ESTIMATIVA
 *   - Endereço exato: uma estação perto de cada canal, junto à mureta. Medidas tiradas das fotos
 *     pela altura do painel e das pessoas. A prancha de abdominal vem do modelo do fabricante.
 *
 * Medidas (m, no referencial da estação; +z = mar):
 *   deck 6,4 × 3,6 a 0,2 da areia · viga a 2,32 · barra fixa 2,24 · paralelas 1,2, vão de 0,58
 * Poses: u = 0 embaixo … 1 em cima. Mãos e pés por cinemática inversa, presos ao aparelho.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { surf, steel, timber } from './batch.js';
import { limb } from './bike.js';
import { CANALS, PLATFORMS, ZONES, hasSand } from './config.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const BAR = 2.24, DIP = 1.2, GAP = 0.29;
const DECK = 0.2;
export const GYM = { w: 6.4, d: 3.6 };

export const GYMS = CANALS.map((c) => {
    // para o lado de dentro da praia: o canal 1 fica rente ao morro, o 7 no fim da areia
    const x = c.x + c.width / 2 + 13;
    return { x, z: ZONES.sandTop + 4.6, ry: 0 };
}).filter((g) => hasSand(g.x) && !PLATFORMS.some((p) => g.x > p.x0 - 10 && g.x < p.x1 + 10));

/** Onde se treina: x, z e giro na estação. */
export const EXERCISES = [
    { id: 'barra', name: 'Barra fixa', verb: 'Treinar na barra', x: 0.55, z: 0, ry: Math.PI / 2, time: 1.75 },
    { id: 'paralela', name: 'Paralelas', verb: 'Treinar nas paralelas', x: -2.55, z: 0.15, ry: 0, time: 1.5 },
    { id: 'abdominal', name: 'Abdominal', verb: 'Fazer abdominal', x: 2.62, z: 0.35, ry: 0, time: 1.45 },
    { id: 'flexao', name: 'Flexão', verb: 'Fazer flexão', x: -0.6, z: 0.95, ry: 0, time: 1.25 }
];
/** Lugares de quem já está treinando: [exercício, x, z, giro]. */
export const REGULARS = [['barra', 1.55, 0, -Math.PI / 2]];

/** Peças de uma estação, com o centro na origem. */
export function gymParts(batch) {
    const INOX = 0xf2f5f6, DARK_INOX = 0x8b9296;
    const { w, d } = GYM;
    const parts = [
        // caixa escura embaixo: o deck parece solto da areia, como nas fotos
        surf(P.box(w - 0.24, 0.5, d - 0.24, 0, DECK - 0.34, 0, 0x3a3734), 0.95),
        ...[-1, 1].flatMap((s) => [
            timber(P.box(w + 0.02, 0.15, 0.035, 0, DECK - 0.075, s * d / 2, 0x6e3f33)),
            timber(P.box(0.035, 0.15, d, s * w / 2, DECK - 0.075, 0, 0x6e3f33))
        ])
    ];
    // tábuas ao longo do deck, com junta aberta e tom que varia
    const n = 25, step = d / n;
    const WOOD = [0x8a6656, 0x7f5d4f, 0x957060, 0x866254, 0x785648, 0x906b5c];
    for (let k = 0; k < n; k++) {
        const z = -d / 2 + step * (k + 0.5), cut = [-1.1, 0.9, 0.1, 1.7, -0.6][k % 5];
        for (const [a, b, o] of [[-w / 2, cut, 0], [cut, w / 2, 3]]) {
            parts.push(timber(P.box(b - a - 0.008, 0.024, step - 0.012, (a + b) / 2, DECK - 0.012, z, WOOD[(k * 7 + o) % 6])));
        }
    }
    const tube = (x, y, z, sx, sy, sz, color = INOX) => parts.push(steel(P.box(sx, sy, sz, x, DECK + y, z, color), 0.13));
    const bar = (a, b, r = 0.017) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const g = P.cyl(r, r, l, 0, 0, 0, INOX, 10);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()));
        parts.push(steel(g.translate((a[0] + b[0]) / 2, DECK + (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), 0.16));
    };
    const foot = (x, z, s = 0.2) => tube(x, 0.006, z, s, 0.012, s, DARK_INOX);
    const TOP = 2.4, HZ = 0.62;
    // pórtico: quatro colunas, duas vigas que passam do último par e as travessas
    for (const x of [-1.62, 1.95]) for (const s of [-1, 1]) {
        tube(x, TOP / 2, s * HZ, 0.1, TOP, 0.1);
        foot(x, s * HZ);
        // pisante dobrado que sai da coluna
        parts.push(steel(P.box(0.24, 0.012, 0.13, x + Math.sign(x) * 0.15, DECK + 0.4, s * HZ, INOX, 0, 0, Math.sign(x) * 0.34), 0.13));
    }
    for (const s of [-1, 1]) tube(0.52, TOP + 0.03, s * HZ, 4.42, 0.06, 0.12);
    for (const x of [-1.62, -0.4, 1.95]) tube(x, TOP + 0.03, 0, 0.1, 0.06, 2 * HZ);
    // barras fixas atravessadas e as pegadas da ponta em balanço
    for (const x of [0.55, 1.55]) {
        bar([x, BAR, -HZ], [x, BAR, HZ]);
        for (const s of [-1, 1]) tube(x, (BAR + TOP) / 2 + 0.01, s * (HZ - 0.01), 0.04, TOP - BAR + 0.05, 0.03);
    }
    for (const s of [-1, 1]) {
        bar([2.7, TOP + 0.03, s * HZ], [2.98, TOP + 0.03, s * HZ], 0.016);
        bar([2.98, TOP + 0.03, s * HZ], [3.1, TOP - 0.05, s * HZ], 0.016);
        for (const z of [0.2, 0.42]) {
            bar([-0.4 - 0.14, TOP - 0.13, s * z], [-0.4 + 0.14, TOP - 0.13, s * z], 0.015);
            for (const e of [-0.12, 0.12]) bar([-0.4 + e, TOP - 0.13, s * z], [-0.4 + e, TOP + 0.02, s * z], 0.01);
        }
    }
    bar([2.71, TOP + 0.03, -HZ], [2.71, TOP + 0.03, HZ], 0.018);
    // espaldar: coluna baixa e cinco barras até o pórtico
    tube(0.62, 0.62, -HZ, 0.1, 1.24, 0.1);
    foot(0.62, -HZ);
    for (const y of [0.36, 0.56, 0.76, 0.96, 1.17]) bar([0.62, y, -HZ], [1.95, y, -HZ], 0.017);
    // apoio de braços que sai da coluna baixa
    tube(0.42, 0.4, -HZ, 0.32, 0.11, 0.1);
    for (const y of [0.46, 0.6]) bar([0.12, y, -HZ - 0.12], [0.5, y, -HZ - 0.12], 0.016);
    // barra baixa em T para prender o pé
    tube(-1.1, 0.22, -0.95, 0.05, 0.44, 0.05);
    bar([-1.1, 0.45, -1.17], [-1.1, 0.45, -0.73], 0.024);
    // paralelas
    for (const s of [-1, 1]) {
        const x = -2.55 + s * (GAP + 0.02);
        for (const z of [-0.42, 0.72]) { tube(x, (DIP - 0.02) / 2, z, 0.06, DIP - 0.02, 0.06); foot(x, z, 0.14); }
        bar([x, DIP, -0.62], [x, DIP, 0.92], 0.02);
    }
    // prancha de abdominal, de madeira, com os roletes para os pés
    const len = 1.5, tilt = Math.atan2(0.3, len);
    const bx = 2.62, bz = 0.35;
    parts.push(timber(P.box(0.42, 0.045, len, bx, DECK + 0.5, bz, 0xb98348, 0, -tilt)));
    for (const [z, h] of [[-0.62, 0.36], [0.62, 0.6]]) { tube(bx, h / 2, bz + z, 0.08, h, 0.08); foot(bx, bz + z, 0.16); }
    bar([bx - 0.22, 0.82, bz + 0.7], [bx + 0.22, 0.82, bz + 0.7], 0.03);
    bar([bx, 0.58, bz + 0.66], [bx, 0.82, bz + 0.7], 0.018);
    // apoios baixos de flexão
    for (const s of [-1, 1]) {
        const x = -0.6 + s * 0.27, z = 1.27;
        bar([x, 0.13, z - 0.1], [x, 0.13, z + 0.1], 0.016);
        for (const e of [-0.1, 0.1]) bar([x, 0, z + e], [x, 0.13, z + e], 0.012);
    }
    // painel alto de exercícios, preso ao pórtico
    const px = -1.72, pz = -1.28;
    tube(px, 1.02, pz - 0.43, 0.06, 2.04, 0.06);
    tube(px, 1.36, pz, 0.05, 1.42, 0.9);
    for (const y of [0.72, 2.0]) tube(px, y, -0.76, 0.03, 0.05, 0.24);
    const face = batch.sign(128, 200, 0.82, 1.32, (g, sw, sh) => {
        g.fillStyle = '#f2f4f3';
        g.fillRect(0, 0, sw, sh);
        g.fillStyle = '#3f8fb8';
        for (const y of [0, 50, 98, 146]) g.fillRect(0, y, sw, 9);
        g.fillStyle = '#ffffff';
        g.font = 'bold 8px Arial, sans-serif';
        ['BARRAS', 'BRAÇOS', 'ABDOMINAL', 'PERNAS'].forEach((t, i) => g.fillText(t, sw / 2, [5, 55, 103, 151][i]));
        // bonecos dos exercícios em traço
        g.strokeStyle = '#2a3238';
        g.lineWidth = 1.6;
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
            const x = 18 + c * 31, y = 20 + r * 48, k = ((r * 5 + c * 3) % 7) / 6;
            g.beginPath();
            g.arc(x, y, 3, 0, 6.3);
            g.moveTo(x, y + 3);
            g.lineTo(x + 4 * k, y + 15);
            g.lineTo(x - 5, y + 26 - 5 * k);
            g.moveTo(x + 4 * k, y + 15);
            g.lineTo(x + 7, y + 25);
            g.moveTo(x, y + 6);
            g.lineTo(x - 7, y + 8 - 12 * k);
            g.moveTo(x, y + 6);
            g.lineTo(x + 8, y + 12 - 14 * k);
            g.stroke();
        }
    }, { rough: 0.3, key: 'ginastica' });
    parts.push(face.clone().rotateY(-Math.PI / 2).translate(px - 0.027, DECK + 1.36, pz), face.rotateY(Math.PI / 2).translate(px + 0.027, DECK + 1.36, pz));
    return parts;
}

// ---------- poses ----------
const goal = new THREE.Vector3(), pole = new THREE.Vector3();
const hipM = new THREE.Matrix4(), trunk = new THREE.Matrix4();
const tip = new THREE.Quaternion(), flat = new THREE.Quaternion();
const e = new THREE.Euler();

/**
 * Pose do exercício, com o corpo no chão da estação e a frente para +z.
 * @param {number} u 0 embaixo … 1 em cima
 * @param {{ t?: number, tired?: number, trunk?: number }} o relógio, cansaço 0–1 e altura do piso sob os pés
 */
export function exercise(h, id, u, { t = 0, tired = 0, floor = DECK } = {}) {
    const b = h.bones;
    const k = 1 / h.object.scale.y;
    const shake = tired * u * 0.016 * Math.sin(t * 34);
    const breath = Math.sin(t * 2.2) * 0.012;
    const hang = (hands, reach, legs) => {
        // altura do quadril: ombros a `reach` das mãos
        const shoulder = hands.y - reach;
        b.hips.position.set(shake, (shoulder * k) - 0.465, (legs.z ?? 0) * k);
        b.hips.rotation.set(legs.lean, 0, shake);
        b.spine.rotation.set(-0.35 * legs.lean + breath, 0, 0);
        b.chest.rotation.set(-0.25 * legs.lean + legs.chest, 0, 0);
        b.neck.rotation.set(legs.look * 0.5, 0, 0);
        b.head.rotation.set(legs.look * 0.5, 0, 0);
        for (const [thigh, shin, foot, s] of [[b.thighL, b.shinL, b.footL, 1], [b.thighR, b.shinR, b.footR, -1]]) {
            thigh.rotation.set(legs.thigh + s * 0.05 * legs.cross, 0, s * 0.03);
            shin.rotation.set(legs.shin + (s > 0 ? 0.1 : 0) * legs.cross, 0, 0);
            foot.rotation.set(0.5, 0, 0);
        }
    };
    const grip = (at, towards, twist = 0) => {
        for (const s of [1, -1]) {
            const arm = s > 0 ? b.armL : b.armR, fore = s > 0 ? b.foreL : b.foreR, hand = s > 0 ? b.handL : b.handR;
            goal.set(s * at.x, at.y, at.z).multiplyScalar(k);
            pole.set(s * towards.x, towards.y, towards.z);
            limb(trunk, arm, fore, hand, goal, pole, s * twist);
            hand.rotation.set(at.bend ?? 0, 0, 0);
        }
    };
    const settle = () => {
        for (const bone of [b.hips, b.spine, b.chest]) bone.updateMatrix();
        hipM.copy(b.hips.matrix);
        trunk.multiplyMatrices(hipM, b.spine.matrix).multiply(b.chest.matrix);
    };
    if (id === 'barra') {
        const y = floor + BAR;
        hang({ y }, lerp(0.5, 0.05, u), { lean: lerp(0.02, -0.16, u), chest: -0.14 * u, look: lerp(-0.12, -0.34, u), thigh: lerp(0.1, 0.02, u) + 0.05 * Math.sin(t * 1.7) * (1 - u), shin: 0.55, cross: 1, z: lerp(0, -0.12, u) });
        settle();
        grip({ x: 0.27, y: y - 0.045, z: 0, bend: 0.25 }, { x: 0.7, y: -1, z: 0.1 });
        // dedos fechados na barra: a mão aponta para cima com a palma para a frente
    } else if (id === 'paralela') {
        const y = floor + DIP;
        hang({ y }, lerp(-0.2, -0.5, u), { lean: lerp(0.42, 0.1, u), chest: 0.05, look: lerp(-0.42, -0.1, u), thigh: lerp(0.35, 0.18, u), shin: lerp(1.75, 0.95, u), cross: 1, z: lerp(-0.1, -0.02, u) });
        settle();
        grip({ x: GAP + 0.02, y: y + 0.045, z: 0.03, bend: -1.15 }, { x: 0.35, y: 0.2, z: -1 });
    } else if (id === 'abdominal') {
        const curl = smoothstep(0, 1, u);
        b.hips.position.set(0, (floor + 0.66) * k, 0.16 * k);
        b.hips.rotation.set(lerp(-1.78, -1.12, curl), 0, 0);
        b.spine.rotation.set(0.12 + 0.52 * curl, 0, 0);
        b.chest.rotation.set(0.06 + 0.42 * curl + breath, 0, 0);
        b.neck.rotation.set(0.12 + 0.2 * curl, 0, 0);
        b.head.rotation.set(0.1 + 0.12 * curl + shake, 0, 0);
        settle();
        for (const s of [1, -1]) {
            goal.set(s * 0.1, floor + 0.78, 0.66).multiplyScalar(k);
            limb(hipM, s > 0 ? b.thighL : b.thighR, s > 0 ? b.shinL : b.shinR, s > 0 ? b.footL : b.footR, goal, pole.set(s * 0.12, 1, -0.05), 0, tip);
            flat.setFromEuler(e.set(-0.25, 0, 0));
            (s > 0 ? b.footL : b.footR).quaternion.copy(tip).invert().multiply(flat);
            const arm = s > 0 ? b.armL : b.armR, fore = s > 0 ? b.foreL : b.foreR, hand = s > 0 ? b.handL : b.handR;
            arm.rotation.set(-0.95, 0, s * 0.35);
            fore.rotation.set(-2.15, -s * 0.75, 0);
            hand.rotation.set(-0.2, 0, 0);
        }
    } else {
        // Flexão: o corpo reto gira sobre a ponta dos pés.
        const top = lerp(0.26, 0.52, u);
        const a = Math.asin(clamp((top - 0.1) / 1.33, 0, 0.9));
        const toe = -0.92;
        b.hips.position.set(shake, (floor + 0.12 + 0.88 * Math.sin(a)) * k, (toe + 0.88 * Math.cos(a)) * k);
        b.hips.rotation.set(Math.PI / 2 - a, 0, 0);
        b.spine.rotation.set(-0.03 + breath, 0, 0);
        b.chest.rotation.set(-0.03, 0, 0);
        b.neck.rotation.set(-0.32, 0, 0);
        b.head.rotation.set(-0.3, 0, 0);
        settle();
        for (const [thigh, shin, foot, s] of [[b.thighL, b.shinL, b.footL, 1], [b.thighR, b.shinR, b.footR, -1]]) {
            thigh.rotation.set(0.03, 0, s * 0.03);
            shin.rotation.set(0.04, 0, 0);
            foot.rotation.set(-0.35, 0, 0);
        }
        grip({ x: 0.27, y: floor + 0.175, z: 0.32, bend: -1.2 }, { x: 0.75, y: 0.5, z: -0.8 });
    }
}

/** Altura do corpo ao longo da repetição: força para subir, segura e desce devagar. */
export const stroke = (p) => (p < 0.42 ? smoothstep(0, 0.42, p) : p < 0.52 ? 1 : 1 - smoothstep(0.52, 1, p));

// ---------- corpo mais forte ----------
/** Volume ganho por osso com força 100, em m para fora da pele. */
const GAIN = {
    spine: 0.003, chest: 0.02, neck: 0.008, armL: 0.021, foreL: 0.011, armR: 0.021, foreR: 0.011,
    thighL: 0.011, shinL: 0.006, thighR: 0.011, shinR: 0.006
};
const rests = new WeakMap();
/** Engrossa braço, peito e perna na própria malha, ao longo da normal. `k` de 0 a 1. */
export function muscle(human, k) {
    const { geometry, skeleton } = human.object;
    const { position, normal, skinIndex, skinWeight } = geometry.attributes;
    let rest = rests.get(geometry);
    if (!rest) {
        const gains = skeleton.bones.map((bone) => GAIN[bone.name] || 0);
        const push = new Float32Array(position.count);
        for (let i = 0; i < position.count; i++) {
            const w = skinWeight.getX(i);
            push[i] = gains[skinIndex.getX(i)] * w + gains[skinIndex.getY(i)] * (1 - w);
            // No peito cresce a frente e as costas de cima, não a cintura.
            const y = position.getY(i);
            if (y > 1.05 && y < 1.5 && Math.abs(position.getX(i)) < 0.2) push[i] *= smoothstep(1.1, 1.32, y);
        }
        rest = { at: position.array.slice(), push, k: 0 };
        rests.set(geometry, rest);
    }
    if (Math.abs(rest.k - k) < 0.004) return;
    rest.k = k;
    for (let i = 0; i < position.count; i++) {
        const g = rest.push[i] * k;
        position.setXYZ(i, rest.at[i * 3] + normal.getX(i) * g, rest.at[i * 3 + 1] + normal.getY(i) * g * 0.4, rest.at[i * 3 + 2] + normal.getZ(i) * g);
    }
    position.needsUpdate = true;
}
