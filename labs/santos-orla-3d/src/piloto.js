/**
 * Gente em cima da moto: a pose de pilotar, o capacete e os motociclistas do trânsito.
 *
 * O jogador é o próprio avatar com esqueleto, posado a cada quadro. Os outros são os avatares
 * da calçada congelados em duas poses (rodando e parado com o pé no chão) e desenhados em lote,
 * um para cada par de avatar e pose, na mesma matriz da moto.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { avatarMaterial, createAvatarHuman } from './avatars.js';
import { MOTOS, column } from './motos.js';
import { FROTA } from './frota.js';
import { worldGroundY } from './config.js';
import { HOLD, limb } from './bike.js';
import { P } from './props.js';
import { nearest } from './alvos.js';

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

const originals = new WeakMap();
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
    originals.set(g, mesh.geometry);
    g.setIndex(mesh.geometry.index);
    return g;
}

/** Mochila de entrega. A tampa, o vivo refletivo e o bolso usam a
 * mesma geometria tanto nas costas quanto quando escorregam pelo chão. */
function bag(color) {
    const trim = 0x1b1d20;
    const soft = (w, h, d, y, z, r, tone) => P.geo(new RoundedBoxGeometry(w, h, d, 1, r).translate(0, y, z), tone);
    const parts = [
        soft(.42,.41,.36,.095,-.33,.036,color),
        soft(.428,.039,.367,.209,-.33,.018,0xe0dfd2),
        soft(.429,.049,.37,.298,-.33,.021,trim),
        soft(.326,.18,.047,.033,-.508,.02,color),
        P.box(.303,.008,.005,0,.092,-.533,trim),
        P.box(.012,.031,.008,-.133,.08,-.538,0xc7cace),
        P.tube([[-.056,.321,-.33],[-.042,.347,-.33],[.042,.347,-.33],[.056,.321,-.33]], .008, trim)
    ];
    for (const s of [-1, 1]) {
        parts.push(P.box(.043,.354,.021,s*.125,.1,-.143,trim));
        parts.push(P.box(.009,.216,.033,s*.209,.04,-.401,trim));
    }
    return parts;
}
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
            if (!ids.length) ids.push([...cast.keys()].sort().find((id) => /^[hm]\d/.test(id)) ?? [...cast.keys()][0]);
            lots[FROTA.findIndex((k) => k.id === kind)] = ids.map((id, i) => {
                const avatar = cast.get(id);
                const material = avatarMaterial(avatar);
                return [0, 1].map((foot) => {
                    const h = createAvatarHuman(avatar, { lod, material });
                    pilot(h, kind, { foot, lean: foot ? 0.06 : 0, gaze: foot ? 0.3 : 0 });
                    const body = new THREE.InstancedMesh(freeze(h), material, this.max);
                    const shell = SHELLS[(i * 2 + kind.length) % SHELLS.length];
                    const pack = kind === 'moto' && i !== 1 ? (i ? 0xb8341f : 0x1f6b3a) : 0;
                    body.geometry.userData.rider = { avatar: id, shell, pack };
                    const cap = helmet(shell);
                    cap.applyMatrix4(h.bones.head.matrixWorld);
                    const extras = [cap];
                    if (pack) extras.push(P.merge(bag(pack)).applyMatrix4(h.bones.chest.matrixWorld));
                    const helmetCount = cap.index?.count ?? cap.attributes.position.count;
                    const gear = new THREE.InstancedMesh(P.merge(extras), gloss(), this.max);
                    gear.geometry.userData.helmetCount = helmetCount;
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

    rider(c) {
        const people = this.lots?.[c.kind];
        return people?.[c.plateId % people.length][0][0].geometry.userData.rider;
    }

    /** Mesmo corpo e capacete exibidos na moto, já posados no referencial dela.
     * A mochila de entrega não aumenta artificialmente o volume do piloto. */
    contact(c, ray, limit) {
        const people = this.lots?.[c.kind];
        if (!people || !c.lane) return undefined;
        const [{ geometry: body }, { geometry: gear }] = people[c.plateId % people.length][c.v < .4 ? 1 : 0];
        // A pose congelada e a original têm a mesma topologia. O ponto
        // de contato volta ao tecido, acompanhando a pose depois da queda.
        const clothing = { kind: body.userData.rider.avatar, h: { look: { hem: 0 } } };
        const person = nearest(originals.get(body) ?? body, body.attributes.position.array, ray, limit, false, clothing);
        const cap = { index: gear.index, drawRange: { start: 0, count: gear.userData.helmetCount } };
        const helmet = nearest(cap, gear.attributes.position.array, ray, person?.distance ?? limit, true);
        if (!person && !helmet) return null;
        const part = helmet ? 'head' : person.part;
        return { victim: 0, head: part === 'head', part, cloth: helmet ? null : person.cloth, ...body.userData.rider, distance: (helmet || person).distance };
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

/** Equipamentos continuam nos ossos certos durante a queda e a fuga.
 * Criar só as cores usadas nas quatro vagas para quem saltou do veículo. */
export class RiderGear {
    constructor(root, max) {
        this.root = root;
        this.max = max;
        this.lots = new Map();
        this.center = new THREE.Matrix4().makeTranslation(0,-.1,.33);
        this.tilt = new THREE.Euler();
    }
    cargo(color, from, age) {
        const t = Math.max(0, age), a = 1 - Math.max(0, 1 - t / .89) ** 2;
        const x = from.x + from.dx * a, z = from.z + from.dz * a;
        const airborne = Math.max(0, 1.03 - 4.905 * t * t);
        const bounce = Math.max(0, .051 - 4.905 * (t - .56) ** 2);
        const y = worldGroundY(x,z) + .215 + airborne + bounce;
        const rock = .25 * Math.sin(12 * t) * Math.exp(-4 * t);
        this.tilt.set(.29 * Math.exp(-7 * t), from.yaw + a * 1.45, rock, 'YXZ');
        mat.makeRotationFromEuler(this.tilt).setPosition(x,y,z).multiply(this.center);
        this.put(color, mat, true);
    }
    put(color, bone, pack = false) {
        if (!color) return;
        let mesh = this.lots.get(color);
        if (!mesh) {
            const geometry = pack ? P.merge(bag(color)) : helmet(color);
            mesh = new THREE.InstancedMesh(geometry, gloss(), this.max);
            mesh.count = 0;
            mesh.frustumCulled = false;
            mesh.castShadow = mesh.receiveShadow = true;
            this.lots.set(color, mesh);
            this.root.add(mesh);
        }
        mesh.setMatrixAt(mesh.count++, bone);
    }
    begin() {
        for (const mesh of this.lots.values()) mesh.count = 0;
    }
    end() {
        for (const mesh of this.lots.values()) {
            mesh.visible = mesh.count > 0;
            if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
        }
    }
}
