/** Acabamento local sobre o esqueleto compartilhado. Medidas em metros, +Z à frente. */
import * as THREE from 'three';
import { createHuman, poseHuman } from '../../shared/gfx/human.js';
import { P, propMaterial } from './props.js';

function attach(bone, parts) {
    const mesh = new THREE.Mesh(P.merge(parts), propMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    bone.add(mesh);
    return mesh;
}

const ink = 0x17232e, canvas = 0xb45a2c, piping = 0xe5b77c;
function daypack(b) {
    const pack = [
        P.sphere(1, 0, -0.039, -0.146, ink, 0.148, 0.218, 0.084, 22, 14),
        P.sphere(1, 0, -0.046, -0.166, canvas, 0.137, 0.202, 0.083, 22, 14),
        P.sphere(1, 0, -0.13, -0.211, 0x813b23, 0.119, 0.095, 0.056, 18, 10),
        P.box(0.048, 0.037, 0.006, 0, 0.022, -0.244, piping, 0, 0.27),
        P.box(0.018, 0.018, 0.007, 0, 0.022, -0.247, 0x704027, 0, 0.27, Math.PI / 4),
        P.tube([[-0.04, 0.135, -0.152], [0, 0.184, -0.153], [0.04, 0.135, -0.152]], 0.008, ink),
        P.tube([[-0.108, -0.11, -0.229], [0, -0.087, -0.263], [0.108, -0.11, -0.229]], 0.005, ink),
        P.box(0.009, 0.028, 0.006, -0.055, -0.107, -0.262, 0xcab499)
    ];
    for (const s of [-1, 1]) {
        pack.push(P.tube([[s * 0.11, 0.05, -0.15], [s * 0.12, 0.201, 0], [s * 0.135, 0.108, 0.109],
            [s * 0.156, -0.055, 0.069], [s * 0.14, -0.162, -0.114]], 0.018, ink));
        pack.push(P.tube([[s * 0.12, -0.16, -0.191], [s * 0.13, 0.014, -0.187],
            [s * 0.088, 0.108, -0.191], [0, 0.14, -0.194]], 0.004, 0x512b1f));
        const laces = [];
        for (let j = 0; j < 4; j++) laces.push(P.box(0.059, 0.004, 0.008, s * 0.002, 0.024 - j * 0.008, 0.026 + j * 0.014, 0xfff8ed, 0.14 * (-1) ** j));
        laces.push(P.box(0.058, 0.024, 0.008, 0, -0.024, -0.062, canvas), P.box(0.006, 0.015, 0.085, s * 0.046, -0.043, 0.047, ink, 0, 0.23));
        attach(s > 0 ? b.footL : b.footR, laces);
    }
    attach(b.chest, pack);
    attach(b.foreL, [P.cyl(0.033, 0.033, 0.026, 0.005, -0.198, 0.006, ink, 14),
        P.cyl(0.021, 0.021, 0.012, 0.036, -0.198, 0.006, 0x849598, 16, 0, Math.PI / 2)]);
}

export function person(options, hero = false) {
    const h = createHuman(options);
    h.object.receiveShadow = true;
    const geo = h.object.geometry;
    const { position, color, skinIndex } = geo.attributes;
    const skin = new THREE.Color(h.opts.skin);
    const shirt = new THREE.Color(h.opts.topColor);
    const hair = new THREE.Color(h.opts.hair);
    const c = new THREE.Color();
    // Dobras no tecido, oclusão sob o queixo, cós e pequenas variações
    // de cor no cabelo. Tudo gravado uma vez nos vértices de repouso.
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        c.fromBufferAttribute(color, i);
        let light = 1;
        if (skinIndex.getX(i) === 4 && y > 1.55) {
            // A frente da cabeça é elipsoidal. Trazer olhos e boca até a pele.
            if (z > 0.088 && z < 0.104 && ((y > 1.648 && y < 1.689) || (y > 1.586 && y < 1.598)) && !h.opts.child && Math.abs(c.r - skin.r) > 0.0001) {
                position.setZ(i, z + (y < 1.61 ? 0.019 : 0.011));
            }
            if (Math.abs(c.r - hair.r) < 0.0001) {
                light *= 0.84 + 0.26 * Math.sin(196 * x + 63 * y) + 0.15 * Math.cos(278 * z);
            }
        }
        if (Math.abs(c.r - shirt.r) < 0.0001 && y > 0.91 && y < 1.5) {
            const folds = Math.sin(55 * y + 16 * x + z * 4) * Math.sin(10 * x + 19 * y);
            light *= 0.92 + folds * 0.19;
            position.setZ(i, z * (1 + folds * 0.045));
        }
        if (y > 1.44 && y < 1.55) light *= 0.76;
        if (y < 0.95 && y > 0.82) light *= 1 - (y - 0.82) * 2.1;
        if (y < 0.8 && Math.abs(x) < 0.055) light *= 0.8;
        color.setXYZ(i, c.r * light, c.g * light, c.b * light);
    }
    if (hero) {
        daypack(h.bones);
        const glasses = [P.box(0.037, 0.004, 0.006, 0, 0.113, 0.105, ink)];
        for (const s of [-1, 1]) {
            glasses.push(P.sphere(1, s * 0.036, 0.109, 0.099, 0x172532, 0.033, 0.022, 0.009, 14, 8),
                P.box(0.005, 0.006, 0.1, s * 0.076, 0.115, 0.048, ink, -s * 0.18));
        }
        attach(h.bones.head, glasses);
    }
    return h;
}

/** O selim fica 0,98 m acima da roda no chão. A pelve repousa logo acima.
 * Cada tornozelo persegue um pedal de raio 16 cm. Lei dos cossenos para
 * duas hastes de 41,5 cm, corrigindo a rotação herdada da pelve. */
export function ride(h, phase) {
    const b = h.bones;
    const scale = h.object.scale.y;
    const tilt = 0.29;
    b.hips.position.set(0, 1.046 / scale, -0.23 / scale);
    b.hips.rotation.set(tilt, 0, Math.sin(phase) * 0.016);
    b.spine.rotation.set(0.18, 0, 0);
    b.chest.rotation.set(0.1, 0, 0);
    b.neck.rotation.set(-0.23, 0, 0);
    b.head.rotation.set(-0.28, 0, 0);
    for (const s of [-1, 1]) {
        const dz = (0.17 + s * 0.16 * Math.sin(phase) - 0.072) / scale + 0.045 * Math.sin(tilt);
        const dy = (1.046 - 0.34 - 0.085 - s * 0.16 * Math.cos(phase)) / scale - 0.045 * Math.cos(tilt);
        const half = Math.acos(Math.min(1, Math.hypot(dy, dz) / 0.83));
        const thigh = -Math.atan2(dz, dy) - half;
        const left = s > 0;
        (left ? b.thighL : b.thighR).rotation.set(thigh - tilt, 0, s * 0.036);
        (left ? b.shinL : b.shinR).rotation.set(2 * half, 0, 0);
        (left ? b.footL : b.footR).rotation.set(-thigh - 2 * half, 0, 0);
        (left ? b.armL : b.armR).rotation.set(-0.97, 0, s * 0.045);
        (left ? b.foreL : b.foreR).rotation.set(-0.65, 0, 0);
        (left ? b.handL : b.handR).rotation.set(-0.42, 0, 0);
    }
}

/**
 * Poses paradas. As do kit (sit, lean, wave, talk, idle) servem de base; aqui entram as que
 * tiram o ar de manequim: pernas cruzadas, recostado na cadeira de praia, deitado na canga,
 * mão na cintura, celular na mão, copo na mesa.
 */
export function pose(h, mode, t) {
    const b = h.bones;
    const breath = Math.sin(t * 1.3);
    if (mode === 'cross' || mode === 'drink') {
        poseHuman(h, 'sit', t);
        if (mode === 'cross') {
            b.thighR.rotation.set(-1.72, 0.12, 0.2);
            b.shinR.rotation.x = 1.2;
            b.footR.rotation.x = 0.35 + Math.sin(t * 2.1) * 0.08;
            b.armL.rotation.set(-0.2, 0, 0.32);
            b.foreL.rotation.set(-1.0, 0, -0.55);
        } else {
            const sip = Math.max(0, Math.sin(t * 0.42)) ** 6;
            b.armR.rotation.set(-0.62 - sip * 0.5, 0, -0.1 + sip * 0.12);
            b.foreR.rotation.set(-0.95 - sip * 1.2, 0, 0.3 * sip);
            b.spine.rotation.x = 0.16;
        }
    } else if (mode === 'lounge') {
        poseHuman(h, 'sit', t);
        b.hips.rotation.x = -0.5;
        b.spine.rotation.x = 0.02;
        b.chest.rotation.x = 0.04 + breath * 0.008;
        b.neck.rotation.x = 0.16;
        for (const s of [-1, 1]) {
            const L = s > 0;
            (L ? b.thighL : b.thighR).rotation.set(-0.98 - (L ? 0.12 : 0), 0, s * 0.1);
            (L ? b.shinL : b.shinR).rotation.x = L ? 1.02 : 0.72;
            (L ? b.footL : b.footR).rotation.x = -0.1;
            (L ? b.armL : b.armR).rotation.set(-0.12, 0, s * 0.2);
            (L ? b.foreL : b.foreR).rotation.set(-0.92, 0, -s * 0.12);
        }
    } else if (mode === 'lie') {
        poseHuman(h, 'idle', t, 1);
        b.hips.position.set(0, 0.13, 0.02);
        b.hips.rotation.set(-Math.PI / 2, 0, 0);
        b.spine.rotation.set(0.03, 0, 0);
        b.chest.rotation.set(0.05 + breath * 0.01, 0, 0);
        b.neck.rotation.set(0.12, 0, 0);
        b.head.rotation.set(0.1, 0.3, 0);
        b.thighL.rotation.set(-0.72, 0, 0.1);
        b.shinL.rotation.set(1.32, 0, 0);
        b.footL.rotation.set(0.3, 0, 0);
        b.thighR.rotation.set(-0.03, 0, -0.08);
        b.shinR.rotation.set(0.05, 0, 0);
        b.footR.rotation.set(0.5, 0, 0);
        b.armL.rotation.set(-0.1, 0, 2.5);
        b.foreL.rotation.set(0, 0, 1.5);
        b.armR.rotation.set(0.04, 0, -0.3);
        b.foreR.rotation.set(-0.25, 0, 0.6);
    } else if (mode === 'hips' || mode === 'phone') {
        poseHuman(h, 'idle', t);
        // peso em uma perna só: quadril cai para o lado livre e o tronco compensa
        b.hips.rotation.z = 0.07;
        b.spine.rotation.z = -0.07;
        b.thighL.rotation.z = -0.03;
        b.thighR.rotation.set(-0.16, 0, -0.14);
        b.shinR.rotation.x = 0.26;
        if (mode === 'hips') {
            b.armL.rotation.set(0.3, 0, 0.62);
            b.foreL.rotation.set(-0.5, 0, -1.35);
        } else {
            b.armR.rotation.set(-0.42, 0, 0.04);
            b.foreR.rotation.set(-1.72, 0, 0.36);
            b.head.rotation.set(0.3 + breath * 0.01, -0.12, 0);
            b.neck.rotation.set(0.14, -0.1, 0);
        }
    } else poseHuman(h, mode, t);
}

export function stride(h, phase, speed) {
    const run = speed > 2.4;
    const effort = Math.min(1, speed / (run ? 4.2 : 1.4));
    poseHuman(h, run ? 'run' : 'walk', phase, 0.32 + 0.68 * effort);
    const b = h.bones;
    // Contrabalanço ao transferir peso para o pé de apoio.
    b.hips.position.x = -Math.cos(phase) * 0.023 * effort;
    b.chest.rotation.y -= Math.sin(phase - 0.28) * 0.105 * effort;
    b.head.rotation.y += Math.sin(phase - 0.28) * 0.09 * effort;
    const bend = (run ? 0.52 : 0.15) * effort;
    b.armR.rotation.x += bend;
    b.armL.rotation.x += bend;
}
