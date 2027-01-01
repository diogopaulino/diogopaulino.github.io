/**
 * Bicicleta compartilhada (quadro baixo, cesto, para-lamas, cobre-corrente) e o ciclista.
 *
 * Medidas em metros, +Z à frente, +X à esquerda. Aro 26" (raio externo 0,358), entre-eixos 1,06.
 * O conjunto da frente (guidão, mesa, garfo, cesto, roda) gira em torno do eixo da caixa de
 * direção, inclinado 74°; passa por HEAD na direção AXIS. A roda dianteira fica 2 cm à frente
 * desse eixo (avanço do garfo).
 *
 * Ciclista: quadril no selim e os quatro membros resolvidos por cinemática inversa de dois ossos,
 *   cos α = (l₁² + d² − l₂²) / (2·l₁·d),   joelho = S + û·l₁·cos α + p̂·l₁·sen α
 * com S = ombro ou quadril, û = rumo do alvo, p̂ = parte do polo (para onde o joelho ou o
 * cotovelo aponta) perpendicular a û. Assim a mão acompanha o punho quando o guidão vira, o pé
 * acompanha o pedal e, parado, a perna esquerda desce até o chão.
 */
import * as THREE from 'three';
import { P } from './props.js';

export const WHEEL_R = 0.358;
export const AXLE_Y = 0.36;
export const HUB = 0.53;
const CRANK = 0.16;
const BB = [0, 0.34, -0.06];
const HEAD = new THREE.Vector3(0, 0.66, 0.425);
const AXIS = new THREE.Vector3(0, 0.3, -0.085).normalize();
const GRIP = [0.265, 1.035, 0.215];

const BLACK = 0x1a1c1f;
const CHROME = 0xb8bcc0;

export function wheelGeometry(detail = false) {
    const parts = [
        P.geo(new THREE.TorusGeometry(0.33, 0.028, detail ? 10 : 6, detail ? 48 : 20).rotateY(Math.PI / 2), 0x1d1f23),
        P.geo(new THREE.TorusGeometry(0.299, 0.011, 5, detail ? 40 : 16).scale(1, 1, 1.5).rotateY(Math.PI / 2), CHROME)
    ];
    if (!detail) {
        for (let s = 0; s < 6; s++) parts.push(P.box(0.005, 0.6, 0.005, 0, 0, 0, CHROME, 0, (s * Math.PI) / 6));
        return P.merge(parts);
    }
    // raiação cruzada: cada raio sai da flange do cubo, tangente, e troca de lado no aro
    for (let s = 0; s < 28; s++) {
        const a = (s / 28) * Math.PI * 2;
        const b = a + (s % 4 < 2 ? 0.75 : -0.75);
        const x = s % 2 ? 0.028 : -0.028;
        parts.push(P.geo(new THREE.TubeGeometry(new THREE.LineCurve3(
            new THREE.Vector3(x, Math.cos(b) * 0.026, Math.sin(b) * 0.026), new THREE.Vector3(x * 0.1, Math.cos(a) * 0.294, Math.sin(a) * 0.294)
        ), 1, 0.0016, 3, false), 0xc9cdd0));
    }
    parts.push(P.cyl(0.019, 0.019, 0.1, 0, 0, 0, 0x94989d, 14, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
        parts.push(P.cyl(0.03, 0.03, 0.006, s * 0.03, 0, 0, 0xa4a8ac, 16, 0, Math.PI / 2));
        parts.push(P.box(0.012, 0.07, 0.018, 0, s * 0.235, 0, 0xf7a638));
    }
    parts.push(P.cyl(0.004, 0.004, 0.04, 0, 0, 0.278, BLACK, 6, Math.PI / 2));
    return P.merge(parts);
}

/** Para-lama: fita de largura `w` num arco de raio 0,385 em volta do cubo (0 = trás, 90° = topo). */
function fender(z, from, to, color, seg) {
    const arc = ((to - from) * Math.PI) / 180;
    const g = new THREE.TorusGeometry(0.386, 0.006, 5, seg, arc).rotateZ((from * Math.PI) / 180).rotateY(Math.PI / 2);
    return P.geo(g.scale(4.4, 1, 1).translate(0, AXLE_Y, z), color);
}

/** Selim: bico estreito à frente, assento largo atrás, borda arredondada. */
function saddle(detail) {
    const g = new THREE.SphereGeometry(1, detail ? 20 : 10, detail ? 12 : 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const wide = 0.026 + 0.066 * (0.5 - 0.5 * Math.tanh((z + 0.18) * 3.2));
        const y = p.getY(i);
        p.setXYZ(i, p.getX(i) * wide, 0.955 + (y > 0 ? 0.03 * y ** 0.7 : 0.032 * y) + 0.012 * z * z, -0.245 + z * 0.135);
    }
    g.computeVertexNormals();
    return P.geo(g, 0x232528);
}

/** Quadro e tudo que não gira com o guidão. */
function frameParts(F, A, detail) {
    const n = detail ? 10 : 6;
    const parts = [
        // tubo principal baixo, reforço, tubo do selim e caixa de direção
        P.tube([[0, 0.7, 0.413], [0, 0.56, 0.29], [0, 0.41, 0.1], BB], 0.026, F, n),
        P.tube([[0, 0.79, 0.388], [0, 0.66, 0.24], [0, 0.55, 0.02], [0, 0.54, -0.122]], 0.017, F, n),
        P.tube([BB, [0, 0.6, -0.143], [0, 0.82, -0.213]], 0.019, F, n),
        P.tube([[0, 0.64, 0.431], [0, 0.82, 0.38]], 0.024, F, n),
        P.tube([[0, 0.8, -0.206], [0, 0.94, -0.25]], 0.0135, CHROME, n),
        P.cyl(0.024, 0.024, 0.075, ...BB, BLACK, 12, 0, Math.PI / 2),
        saddle(detail),
        fender(-HUB, -28, 152, F, detail ? 26 : 10)
    ];
    for (const s of [-1, 1]) {
        parts.push(P.tube([[s * 0.02, 0.34, -0.09], [s * 0.06, 0.35, -0.3], [s * 0.062, AXLE_Y, -HUB]], 0.011, F, n - 2),
            P.tube([[s * 0.014, 0.74, -0.19], [s * 0.055, 0.6, -0.33], [s * 0.062, AXLE_Y, -HUB]], 0.0085, F, n - 2));
    }
    // cobre-corrente do lado direito, lanterna e luz traseira
    parts.push(P.geo(new THREE.CapsuleGeometry(0.056, 0.42, 4, detail ? 14 : 8).scale(0.16, 1, 1).rotateX(Math.PI / 2 + 0.03).translate(-0.062, 0.35, -0.27), BLACK));
    parts.push(P.box(0.05, 0.05, 0.022, 0, 0.66, -0.805, 0xc01c12), P.box(0.012, 0.06, 0.012, 0, 0.7, -0.79, BLACK));
    if (detail) {
        // saia do sistema: cobre os raios na metade de cima da roda traseira
        for (const s of [-1, 1]) parts.push(P.geo(new THREE.RingGeometry(0.1, 0.375, 30, 1, Math.PI * (s > 0 ? 0.06 : 0.12), Math.PI * 0.82).rotateY((s * Math.PI) / 2).translate(s * 0.036, AXLE_Y, -HUB), A));
        parts.push(P.cyl(0.088, 0.088, 0.004, -0.05, 0.34, -0.06, 0x8d9296, 28, 0, Math.PI / 2),
            P.cyl(0.034, 0.034, 0.012, -0.05, AXLE_Y, -HUB, 0x65696c, 16, 0, Math.PI / 2),
            // descanso recolhido, trilhos do selim, abraçadeira e placa de identificação
            P.tube([[0.045, 0.31, -0.11], [0.075, 0.27, -0.24], [0.08, 0.25, -0.38]], 0.008, 0x74787b, 6),
            P.tube([[0.022, 0.925, -0.34], [0.02, 0.918, -0.25], [0.012, 0.93, -0.14]], 0.0035, CHROME, 5),
            P.tube([[-0.022, 0.925, -0.34], [-0.02, 0.918, -0.25], [-0.012, 0.93, -0.14]], 0.0035, CHROME, 5),
            P.cyl(0.023, 0.023, 0.022, 0, 0.815, -0.211, BLACK, 12, -0.3),
            P.box(0.006, 0.075, 0.2, 0.028, 0.47, 0.16, 0xf4f2ec, 0, -0.68), P.box(0.006, 0.075, 0.2, -0.028, 0.47, 0.16, 0xf4f2ec, 0, -0.68),
            // cabos do freio descendo pelo tubo
            P.tube([[0.03, 0.78, 0.4], [0.03, 0.6, 0.31], [0.03, 0.44, 0.13], [0.025, 0.37, -0.02]], 0.0028, BLACK, 4));
    }
    return parts;
}

/** Guidão, mesa, garfo e cesto. */
function frontParts(F, A, detail) {
    const n = detail ? 10 : 6;
    const [gx, gy, gz] = GRIP;
    const parts = [
        P.tube([[0, 0.8, 0.385], [0, 0.96, 0.34], [0, 0.985, 0.345]], 0.0145, CHROME, n),
        P.box(0.03, 0.03, 0.05, 0, 0.99, 0.35, BLACK),
        fender(HUB, 18, 128, F, detail ? 20 : 8)
    ];
    const bar = [[0, 0.985, 0.36], [0.09, 0.99, 0.36], [0.17, 1.025, 0.32], [gx - 0.05, gy, gz + 0.05], [gx + 0.055, gy - 0.006, gz - 0.055]];
    for (const s of [-1, 1]) {
        const flip = (list) => list.map(([x, y, z]) => [x * s, y, z]);
        parts.push(P.tube(flip(bar), 0.011, CHROME, n), P.tube(flip([[gx - 0.045, gy, gz + 0.045], [gx + 0.062, gy - 0.007, gz - 0.062]]), 0.0165, BLACK, n));
        parts.push(P.tube(flip([[0.028, 0.65, 0.428], [0.056, 0.58, 0.455], [0.056, 0.46, 0.5], [0.054, AXLE_Y, HUB]]), 0.0125, F, n));
        if (detail) {
            parts.push(P.tube(flip([[gx - 0.075, gy - 0.004, gz + 0.085], [gx - 0.02, gy - 0.02, gz + 0.075], [gx + 0.045, gy - 0.034, gz + 0.012]]), 0.0045, 0x3a3e42, 5),
                P.tube(flip([[gx - 0.08, gy, gz + 0.09], [0.14, 1.06, 0.42], [0.05, 0.95, 0.44], [0.025, 0.8, 0.41]]), 0.0028, BLACK, 4));
        }
    }
    parts.push(P.box(0.07, 0.022, 0.05, 0, 0.645, 0.43, F));
    if (detail) parts.push(P.sphere(0.02, 0.12, 1.022, 0.345, 0xd7dadc, 1, 0.75, 1, 12, 8));
    // cesto de arame: aro, fundo e varetas
    const top = 0.93;
    const low = 0.74;
    const wire = A;
    const ring = (y, wx, z0, z1, r) => {
        const c = [[-wx, y, z0], [wx, y, z0], [wx, y, z1], [-wx, y, z1]];
        for (let k = 0; k < 4; k++) {
            const a = c[k];
            const b = c[(k + 1) % 4];
            parts.push(P.box(Math.abs(b[0] - a[0]) + r * 2, r * 2, Math.abs(b[2] - a[2]) + r * 2, (a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, wire));
        }
    };
    ring(top, 0.165, 0.43, 0.69, 0.005);
    ring(low, 0.13, 0.45, 0.65, 0.004);
    if (detail) {
        ring((top + low) / 2, 0.148, 0.44, 0.67, 0.0025);
        const rod = (x0, z0, x1, z1) => parts.push(P.geo(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x0, low, z0), new THREE.Vector3(x1, top, z1)), 1, 0.0022, 4, false), wire));
        for (let k = 0; k <= 6; k++) {
            const u = (k / 6) * 2 - 1;
            rod(u * 0.13, 0.45, u * 0.165, 0.43);
            rod(u * 0.13, 0.65, u * 0.165, 0.69);
            parts.push(P.box(0.004, 0.004, 0.2, u * 0.13, low, 0.55, wire));
        }
        for (const s of [-1, 1]) for (let k = 1; k < 5; k++) rod(s * 0.13, 0.45 + k * 0.04, s * 0.165, 0.43 + k * 0.052);
        parts.push(P.box(0.2, 0.085, 0.004, 0, 0.84, 0.684, 0xf4f2ec));
    } else {
        parts.push(P.box(0.29, 0.17, 0.004, 0, 0.83, 0.66, wire), P.box(0.004, 0.17, 0.22, 0.146, 0.83, 0.55, wire), P.box(0.004, 0.17, 0.22, -0.146, 0.83, 0.55, wire));
    }
    parts.push(P.cyl(0.021, 0.017, 0.035, 0, 0.7, 0.485, 0xf1f4f6, 14, Math.PI / 2), P.box(0.03, 0.02, 0.04, 0, 0.7, 0.455, BLACK));
    return parts;
}

/** Bicicleta inteira numa malha só, para os ciclistas instanciados. */
export function bikeGeometry(frameColor = 0xffffff) {
    const wheel = wheelGeometry();
    const crank = [];
    for (const s of [-1, 1]) crank.push(P.box(0.014, 0.16, 0.022, s * 0.066, 0.34 + s * 0.08, -0.06, 0x7b7f83));
    return P.merge([wheel.clone().translate(0, AXLE_Y, -HUB), wheel.translate(0, AXLE_Y, HUB), ...crank,
        ...frameParts(frameColor, frameColor, false), ...frontParts(frameColor, 0x2a2d30, false)]);
}

/** Bicicleta do visitante, com as partes móveis separadas. */
export class SharedBike {
    constructor(color, accent) {
        const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.35 });
        const rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.2 });
        const mesh = (geometry, material) => {
            const m = new THREE.Mesh(geometry, material);
            m.castShadow = m.receiveShadow = true;
            return m;
        };
        // Guarda só os intervalos pintados do lote. A transferência preserva as
        // cores do quadro sem recriar rodas, freios, pedal e guidão articulados.
        const coats = [];
        const painted = (parts, basket) => {
            const ranges = [];
            let start = 0;
            for (const g of parts) {
                const attr = g.attributes.color;
                const hex = new THREE.Color().fromBufferAttribute(attr, 0).getHex();
                if (hex === color || hex === accent) ranges.push({ start, end: start + attr.count, hex });
                start += attr.count;
            }
            const geometry = P.merge(parts);
            coats.push({ attr: geometry.attributes.color, ranges, basket });
            return mesh(geometry, paint);
        };
        this.repaint = (tint = null) => {
            const c = new THREE.Color();
            for (const { attr, ranges, basket } of coats) {
                for (const { start, end, hex } of ranges) {
                    c.set(tint == null ? hex : basket && hex === accent ? 0x2a2d30 : tint);
                    for (let i = start; i < end; i++) attr.setXYZ(i, c.r, c.g, c.b);
                }
                attr.needsUpdate = true;
            }
        };
        this.object = painted(frameParts(color, accent, true), false);
        this.object.name = 'bike';
        this.front = new THREE.Group();
        this.front.position.copy(HEAD);
        const front = painted(frontParts(color, accent, true), true);
        front.position.copy(HEAD).negate();
        const tire = wheelGeometry(true);
        this.wheelF = mesh(tire, rubber);
        this.wheelF.position.set(0, AXLE_Y, HUB).sub(HEAD);
        this.wheelR = mesh(tire, rubber);
        this.wheelR.position.set(0, AXLE_Y, -HUB);
        this.front.add(front, this.wheelF);

        const arms = [];
        for (const s of [-1, 1]) arms.push(P.box(0.013, CRANK, 0.024, s * 0.066, s * CRANK / 2, 0, 0x7b7f83), P.cyl(0.014, 0.014, 0.018, s * 0.066, s * CRANK, 0, 0x7b7f83, 12, 0, Math.PI / 2));
        this.crank = mesh(P.merge(arms), rubber);
        this.crank.position.set(...BB);
        const pedal = P.merge([P.box(0.085, 0.022, 0.075, 0, 0, 0, 0x24272a), P.box(0.06, 0.01, 0.079, 0, 0, 0, 0xf7a638), P.cyl(0.007, 0.007, 0.11, 0, 0, 0, CHROME, 8, 0, Math.PI / 2)]);
        this.pedals = [-1, 1].map((s) => {
            const p = mesh(pedal, rubber);
            p.position.set(s * 0.122, s * CRANK, 0);
            this.crank.add(p);
            return p;
        });
        this.object.add(this.front, this.wheelR, this.crank);
    }

    pose(roll, steer, phase) {
        this.wheelR.rotation.x = this.wheelF.rotation.x = roll;
        this.front.quaternion.setFromAxisAngle(AXIS, steer);
        this.crank.rotation.x = phase;
        for (const p of this.pedals) p.rotation.x = 0.12 - phase;
    }
}

// ---------- ciclista ----------
const spineM = new THREE.Matrix4();
const hipsM = new THREE.Matrix4();
const qParent = new THREE.Quaternion();
const qUpper = new THREE.Quaternion();
const qInv = new THREE.Quaternion();
const qTwist = new THREE.Quaternion();
const qSteer = new THREE.Quaternion();
const start = new THREE.Vector3();
const to = new THREE.Vector3();
const side = new THREE.Vector3();
const joint = new THREE.Vector3();
const rest = new THREE.Vector3();
const goal = new THREE.Vector3();
const pole = new THREE.Vector3();
const e = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0);

/** Dois ossos até `target` (espaço do corpo); deixa em qUpper, e em `out`, a rotação do segundo osso. */
export function limb(parent, upper, lower, end, target, towards, twist = 0, out = null) {
    qParent.setFromRotationMatrix(parent);
    start.copy(upper.position).applyMatrix4(parent);
    const l1 = lower.position.length();
    const l2 = end.position.length();
    to.subVectors(target, start);
    const d = Math.min(to.length(), (l1 + l2) * 0.998);
    to.normalize();
    const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
    side.copy(towards).addScaledVector(to, -towards.dot(to)).normalize();
    joint.copy(to).multiplyScalar(l1 * cos).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
    goal.copy(to).multiplyScalar(d).sub(joint).normalize();
    upper.quaternion.setFromUnitVectors(rest.copy(lower.position).normalize(), joint.normalize().applyQuaternion(qInv.copy(qParent).invert()));
    qUpper.multiplyQuaternions(qParent, upper.quaternion);
    lower.quaternion.setFromUnitVectors(rest.copy(end.position).normalize(), goal.applyQuaternion(qInv.copy(qUpper).invert()));
    if (twist) lower.quaternion.multiply(qTwist.setFromAxisAngle(rest, twist));
    qUpper.multiply(lower.quaternion);
    out?.copy(qUpper);
}

// mão no punho: dedos para a frente e para baixo, palma no guidão, polegar para dentro
const FINGER = new THREE.Vector3(0, -0.6, 0.8);
const PALM = new THREE.Vector3(0, -0.8, -0.6);
export const HOLD = [-1, 1].map((s) => {
    const rested = new THREE.Matrix4().makeBasis(new THREE.Vector3(-s, 0, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, s));
    const held = new THREE.Matrix4().makeBasis(PALM, FINGER, new THREE.Vector3().crossVectors(PALM, FINGER));
    return new THREE.Quaternion().setFromRotationMatrix(held.multiply(rested.invert()));
});

/**
 * Pose sobre a bicicleta.
 * @param {number} phase ângulo do pedivela (rad); 0 = pé esquerdo no alto
 * @param {{ steer?: number, up?: number, foot?: number, lean?: number, gaze?: number }} o
 *   giro do guidão (rad), 0–1 de pé nos pedais, 0–1 parado com o pé esquerdo no chão,
 *   inclinação da bike (rad, + = esquerda) e giro do rosto (rad)
 */
export function ride(h, phase, { steer = 0, up = 0, foot = 0, lean = 0, gaze = 0 } = {}) {
    const b = h.bones;
    const k = 1 / h.object.scale.y;
    const sway = Math.sin(phase);
    const bend = 0.27 + 0.2 * up - 0.16 * foot;
    b.hips.position.set((0.06 * foot - 0.022 * sway * up) * k, (1.046 + 0.07 * up - 0.115 * foot + 0.008 * Math.cos(phase * 2) * up) * k, (-0.235 + 0.13 * up + 0.16 * foot) * k);
    b.hips.rotation.set(bend, 0, sway * 0.018 * (1 - foot));
    b.spine.rotation.set(0.17 + 0.05 * up - 0.1 * foot, 0, -lean * 0.16);
    b.chest.rotation.set(0.1 + 0.06 * up, gaze * 0.12, -lean * 0.12);
    const down = b.hips.rotation.x + b.spine.rotation.x + b.chest.rotation.x;
    b.neck.rotation.set(-down * 0.42, gaze * 0.38, -lean * 0.2);
    b.head.rotation.set(-down * 0.5, gaze * 0.42, -lean * 0.3);

    b.hips.updateMatrix();
    b.spine.updateMatrix();
    b.chest.updateMatrix();
    hipsM.copy(b.hips.matrix);
    spineM.multiplyMatrices(hipsM, b.spine.matrix).multiply(b.chest.matrix);
    qSteer.setFromAxisAngle(AXIS, steer);

    const target = ride.target ||= new THREE.Vector3();
    for (const s of [-1, 1]) {
        const L = s > 0;
        // pé: a sola acompanha o pedal, com o calcanhar subindo atrás
        const c = Math.cos(phase) * s;
        const z = Math.sin(phase) * s;
        const tip = 0.2 - 0.1 * c - 0.14 * z;
        target.set(0, 0.105, -0.085).applyAxisAngle(X, tip);
        target.x += s * 0.115;
        target.y += BB[1] + c * CRANK;
        target.z += BB[2] + z * CRANK;
        const plant = L ? foot : 0;
        if (plant) {
            // ponto do chão visto do quadro inclinado
            const wx = 0.31;
            joint.set(wx * Math.cos(lean) - 0.085 * Math.sin(lean), wx * Math.sin(lean) + 0.085 * Math.cos(lean), 0.02);
            target.lerp(joint, plant);
            target.y += Math.sin(plant * Math.PI) * 0.05;
        }
        target.multiplyScalar(k);
        limb(hipsM, L ? b.thighL : b.thighR, L ? b.shinL : b.shinR, L ? b.footL : b.footR, target, pole.set(s * (0.1 + 0.25 * plant), 0.35, 1));
        (L ? b.footL : b.footR).quaternion.copy(qUpper).invert().multiply(qTwist.setFromEuler(e.set(tip * (1 - plant), s * 0.12 * (1 + plant), plant * lean)));

        // mão: segue o punho, que gira com o guidão
        target.set(s * GRIP[0], GRIP[1], GRIP[2]).sub(HEAD).applyQuaternion(qSteer).add(HEAD);
        joint.copy(FINGER).applyQuaternion(qSteer);
        target.addScaledVector(joint, -0.07);
        target.y += 0.028;
        target.multiplyScalar(k);
        limb(spineM, L ? b.armL : b.armR, L ? b.foreL : b.foreR, L ? b.handL : b.handR, target, pole.set(s * (0.75 + 0.3 * up), -0.7, -0.35), -s * 0.75);
        (L ? b.handL : b.handR).quaternion.copy(qUpper).invert().multiply(qSteer).multiply(HOLD[L ? 1 : 0]);
    }
}
