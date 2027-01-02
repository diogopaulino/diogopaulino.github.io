/**
 * Gente em cima da moto: a pose de pilotar, o capacete e os motociclistas do trânsito.
 *
 * O jogador é o próprio avatar com esqueleto, posado a cada quadro. Os outros são os avatares
 * da calçada congelados em duas poses (rodando e parado com o pé no chão) e desenhados em lote,
 * um para cada par de avatar e pose, na mesma matriz da moto.
 */
import * as THREE from 'three';
import { avatarMaterial, createAvatarHuman } from './avatars.js';
import { MOTOS, column } from './motos.js';
import { FROTA } from './frota.js';
import { HOLD, limb } from './bike.js';
import { P } from './props.js';

const AXIS = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const hips = new THREE.Matrix4(), trunk = new THREE.Matrix4();
const turn = new THREE.Quaternion(), tip = new THREE.Quaternion();
const target = new THREE.Vector3(), pole = new THREE.Vector3(), stem = new THREE.Vector3();

/**
 * Pose de pilotar, no referencial da moto (origem no chão, entre os eixos).
 * `steer` rad do guidão · `lean` rad da moto (+ = esquerda) · `foot` 0 a 1 com o pé esquerdo no
 * chão · `gaze` rad do rosto · `tuck` 0 a 1 deitado sobre o tanque
 */
export function pilot(h, kind, { steer = 0, lean = 0, foot = 0, gaze = 0, tuck = 0, brake = 0 } = {}) {
    const m = MOTOS[kind];
    const b = h.bones;
    const k = 1 / h.object.scale.y;
    const bend = m.lean + 0.3 * tuck - 0.1 * foot - 0.06 * brake;
    b.hips.position.set(0, (m.seat[0] + 0.085) * k, (m.seat[1] - 0.05 * tuck) * k);
    if (m.stand) b.hips.position.y -= 0.05 * k * foot;
    b.hips.rotation.set(bend * 0.55, 0, 0);
    b.spine.rotation.set(bend * 0.6, 0, lean * 0.12);
    b.chest.rotation.set(bend * 0.5, gaze * 0.1, lean * 0.1);
    const down = bend * 1.65;
    // Na curva o rosto fica no nível do horizonte.
    b.neck.rotation.set(-down * 0.35, gaze * 0.4, -lean * 0.3);
    b.head.rotation.set(-down * 0.4, gaze * 0.45, -lean * 0.32);
    for (const bone of [b.hips, b.spine, b.chest]) bone.updateMatrix();
    hips.copy(b.hips.matrix);
    trunk.multiplyMatrices(hips, b.spine.matrix).multiply(b.chest.matrix);
    turn.setFromAxisAngle(AXIS, steer);
    stem.set(0, 0, column(m));
    for (const s of [-1, 1]) {
        const L = s > 0;
        const plant = L ? foot : 0;
        // No patinete, em pé: o pé esquerdo vai na frente e o direito atravessado atrás.
        if (m.stand) target.set(s * 0.035, m.stand + 0.085, L ? 0.06 : -0.27);
        else target.set(s * m.peg[0], m.peg[1] + 0.085, m.peg[2] - 0.06);
        if (plant) {
            // sola no chão mesmo com a moto pendendo para o lado
            const wide = m.step + 0.03, up = 0.088;
            pole.set(wide * Math.cos(lean) + up * Math.sin(lean), up * Math.cos(lean) - wide * Math.sin(lean), 0.02);
            target.lerp(pole, plant);
            target.y += Math.sin(plant * Math.PI) * 0.06;
        }
        limb(hips, L ? b.thighL : b.thighR, L ? b.shinL : b.shinR, L ? b.footL : b.footR, target.multiplyScalar(k),
            pole.set(s * (m.stand ? 0.12 : m.peg[0] > 0.18 ? 0.16 : 0.1) + s * 0.25 * plant, 0.3, 1), 0, tip);
        const foots = L ? b.footL : b.footR;
        foots.quaternion.copy(tip).invert().multiply(turn.setFromAxisAngle(m.stand ? AXIS : X, m.stand ? (L ? 0.1 : -0.5) * (1 - plant) : 0.12 * (1 - plant)));

        turn.setFromAxisAngle(AXIS, steer);
        target.set(s * m.grip[0], m.grip[1] + 0.03, m.grip[2] - 0.05).sub(stem).applyQuaternion(turn).add(stem).multiplyScalar(k);
        limb(trunk, L ? b.armL : b.armR, L ? b.foreL : b.foreR, L ? b.handL : b.handR, target, pole.set(s * 0.95, -0.55, -0.35), -s * 0.75, tip);
        (L ? b.handL : b.handR).quaternion.copy(tip).invert().multiply(turn).multiply(HOLD[L ? 1 : 0]);
    }
}

/** Capacete fechado com viseira, no espaço do osso da cabeça. */
export function helmet(shell = 0xffffff, dark = 0x101214, striped = false) {
    // Faixas do capacete da patrulha: vermelha por cima, preta atrás dela, dos dois lados.
    const band = (from, wide, low, tall, color) => [0, 1].map((s) => P.geo(new THREE.SphereGeometry(0.1428, 10, 8, s ? Math.PI - from - wide : from, wide, low, tall).scale(0.945, 1.045, 1.105).translate(0, 0.095, 0.02), color));
    return P.merge([
        ...(striped ? [...band(-0.5, 0.42, 0.5, 0.95, 0xb4101c), ...band(-0.92, 0.34, 0.55, 1.05, 0x15171a)] : []),
        P.geo(new THREE.SphereGeometry(0.142, 22, 16, 0, Math.PI * 2, 0, 2.3).scale(0.94, 1.04, 1.1).translate(0, 0.095, 0.02), shell),
        P.geo(new THREE.TorusGeometry(0.103, 0.017, 8, 22).rotateX(Math.PI / 2).scale(0.95, 1, 1.12).translate(0, -0.005, 0.022), dark),
        P.geo(new THREE.SphereGeometry(0.144, 20, 8, Math.PI * 0.16, Math.PI * 0.68, 1.22, 0.55).scale(0.95, 1.02, 1.12).translate(0, 0.095, 0.022), dark)
    ]);
}
const gloss = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.1 });

/** Capacete preso à cabeça de quem pilota. */
export function wearHelmet(human, on, shell = 0x1c2024, striped = false) {
    let cap = human?.helmet;
    if (on && !cap) {
        cap = human.helmet = new THREE.Mesh(helmet(shell, 0x0a0b0c, striped), gloss());
        cap.castShadow = true;
        human.bones.head.add(cap);
    }
    if (cap) cap.visible = on;
}

const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), mat = new THREE.Matrix4(), one = new THREE.Matrix4();

/** Congela a pose atual do esqueleto numa malha comum. */
function freeze(h) {
    const mesh = h.object;
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const { position, normal, uv, skinIndex, skinWeight } = mesh.geometry.attributes;
    const bones = mesh.skeleton.bones.map((bone, i) => new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, mesh.skeleton.boneInverses[i]));
    const at = new Float32Array(position.count * 3), to = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        const w = skinWeight.getX(i);
        mat.copy(bones[skinIndex.getX(i)]).multiplyScalar(w).elements.forEach((e, j) => { one.elements[j] = e; });
        const other = bones[skinIndex.getY(i)].elements;
        for (let j = 0; j < 16; j++) one.elements[j] += other[j] * (1 - w);
        one.multiply(mesh.bindMatrix);
        p.fromBufferAttribute(position, i).applyMatrix4(one).toArray(at, i * 3);
        n.fromBufferAttribute(normal, i).applyMatrix3(nm.setFromMatrix4(one)).normalize().toArray(to, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(to, 3));
    g.setAttribute('uv', uv);
    g.setIndex(mesh.geometry.index);
    return g;
}

/** Mochila térmica de entrega: caixa mole, sem marca, com alça e faixa refletiva. */
const bag = (color) => [
    P.box(0.42, 0.42, 0.36, 0, 0.1, -0.33, color), P.box(0.43, 0.035, 0.37, 0, 0.21, -0.33, 0xe8e6dc),
    P.box(0.4, 0.02, 0.34, 0, 0.32, -0.33, 0x1b1d20), P.box(0.05, 0.36, 0.02, 0.13, 0.1, -0.14, 0x1b1d20), P.box(0.05, 0.36, 0.02, -0.13, 0.1, -0.14, 0x1b1d20)
];
const PEOPLE = {
    moto: ['h4', 'h2', 'm3'], scooter: ['m2', 'h3'], motoneta: ['h3', 'm3'], superbike: ['h2'], bigtrail: ['h4'], eletrica: ['m2']
};
const SHELLS = [0xb3261e, 0x17191c, 0xe9e7df, 0x20508c];

/** Motociclistas do trânsito: lotes instanciados, montados quando os avatares chegam. */
export class Motociclistas {
    constructor(root, max) {
        this.root = root;
        this.max = max;
        this.lots = null;
    }

    /** @param {Map<string, object>} cast avatares carregados (life.js) */
    load(cast, lod = 1) {
        if (this.lots || !cast.size) return;
        const lots = {};
        for (const kind of Object.keys(PEOPLE)) {
            const ids = PEOPLE[kind].filter((id) => cast.has(id));
            if (!ids.length) ids.push([...cast.keys()].find((id) => /^[hm]\d/.test(id)) ?? [...cast.keys()][0]);
            lots[FROTA.findIndex((k) => k.id === kind)] = ids.map((id, i) => {
                const avatar = cast.get(id);
                const material = avatarMaterial(avatar);
                return [0, 1].map((foot) => {
                    const h = createAvatarHuman(avatar, { lod, material });
                    pilot(h, kind, { foot, lean: foot ? 0.06 : 0, gaze: foot ? 0.3 : 0 });
                    const body = new THREE.InstancedMesh(freeze(h), material, this.max);
                    const cap = helmet(SHELLS[(i * 2 + kind.length) % SHELLS.length]);
                    cap.applyMatrix4(h.bones.head.matrixWorld);
                    const extras = [cap];
                    if (kind === 'moto' && i !== 1) extras.push(P.merge(bag(i ? 0xb8341f : 0x1f6b3a)).applyMatrix4(h.bones.chest.matrixWorld));
                    const gear = new THREE.InstancedMesh(P.merge(extras), gloss(), this.max);
                    for (const mesh of [body, gear]) {
                        mesh.count = 0;
                        mesh.visible = false;
                        mesh.frustumCulled = false;
                        mesh.castShadow = mesh.receiveShadow = true;
                        this.root.add(mesh);
                    }
                    h.object.skeleton.dispose();
                    return [body, gear];
                });
            });
        }
        this.lots = lots;
    }

    begin() {
        if (this.lots) for (const people of Object.values(this.lots)) for (const poses of people) for (const pair of poses) for (const mesh of pair) mesh.count = 0;
    }

    put(kind, seed, stopped, matrix) {
        const people = this.lots?.[kind];
        if (!people) return;
        for (const mesh of people[seed % people.length][stopped ? 1 : 0]) if (mesh.count < this.max) mesh.setMatrixAt(mesh.count++, matrix);
    }

    end() {
        if (this.lots) for (const people of Object.values(this.lots)) for (const poses of people) for (const pair of poses) for (const mesh of pair) {
            mesh.visible = mesh.count > 0;
            if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
        }
    }
}
