/** Acabamento local sobre o esqueleto compartilhado. Medidas em metros, +Z à frente. */
import * as THREE from 'three';
import { createHuman, poseHuman } from '../../shared/gfx/human.js';
import { P, propMaterial } from './props.js';
import { clipOf, play, motionReady } from './motion.js';

function attach(bone, parts) {
    const mesh = new THREE.Mesh(P.merge(parts), propMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    bone.add(mesh);
    return mesh;
}

const ink = 0x17232e, canvas = 0xb45a2c, piping = 0xe5b77c;

// Tronco do kit gfx/human (biotipo padrão, de camiseta): [y, rx, rz, zOff, n], já com a folga do tecido.
const TORSO = [[1.03, 0.159, 0.115, 0.002, 2.3], [1.09, 0.149, 0.107, 0.004, 2.3], [1.18, 0.159, 0.113, 0.008, 2.4],
    [1.26, 0.173, 0.123, 0.012, 2.5], [1.33, 0.182, 0.125, 0.01, 2.5], [1.4, 0.185, 0.111, 0.004, 2.6],
    [1.44, 0.157, 0.097, 0.002, 2.4], [1.468, 0.082, 0.07, 0.004, 2.1]];
const CHEST_Y = 1.26;

/**
 * Ponto sobre o tronco, no espaço do osso do peito. Cada anel do kit é uma superelipse:
 *   x = rx · sgn(cos a) · |cos a|^(2/n)      z = zOff + rz · sgn(sin a) · |sin a|^(2/n)
 * a = 0 no flanco esquerdo, +90° no peito, −90° nas costas.
 */
function onTorso(y, a) {
    let i = 0;
    while (i < TORSO.length - 2 && y > TORSO[i + 1][0]) i++;
    const A = TORSO[i], B = TORSO[i + 1];
    const k = Math.min(1, Math.max(0, (y - A[0]) / (B[0] - A[0])));
    const at = (j) => A[j] + (B[j] - A[j]) * k;
    const e = 2 / at(4), c = Math.cos(a), sn = Math.sin(a);
    return new THREE.Vector3(at(1) * Math.sign(c) * Math.abs(c) ** e, y - CHEST_Y,
        at(3) + at(2) * Math.sign(sn) * Math.abs(sn) ** e);
}

/** Normal para fora do tronco: produto das derivadas da superfície em y e em a (diferenças centrais). */
function torsoNormal(y, a, out) {
    const da = onTorso(y, a + 0.04).sub(onTorso(y, a - 0.04));
    const dy = onTorso(y + 0.004, a).sub(onTorso(y - 0.004, a));
    out.crossVectors(dy, da).normalize();
    const p = onTorso(y, a);
    if (out.x * p.x + out.z * p.z + out.y * 0.02 < 0) out.negate();
    return out;
}

/** Fita chata assentada no tronco: passa pelos pontos [y, ângulo em graus], com largura e espessura em metros. */
function webbing(path, side, width, thick, color) {
    const ys = new THREE.SplineCurve(path.map(([y, a], i) => new THREE.Vector2(i, y)));
    const as = new THREE.SplineCurve(path.map(([, a], i) => new THREE.Vector2(i, a)));
    const n = (path.length - 1) * 5;
    const inner = [], outer = [];
    const normal = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y = ys.getPoint(t).y;
        const a = as.getPoint(t).y * Math.PI / 180;
        const ang = side > 0 ? a : Math.PI - a;
        torsoNormal(y, ang, normal);
        const p = onTorso(y, ang).addScaledVector(normal, 0.002);
        inner.push(p);
        outer.push(p.clone().addScaledVector(normal, thick));
    }
    const pos = [], idx = [];
    const tan = new THREE.Vector3(), up = new THREE.Vector3(), across = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
        tan.subVectors(inner[Math.min(n, i + 1)], inner[Math.max(0, i - 1)]).normalize();
        up.subVectors(outer[i], inner[i]).normalize();
        across.crossVectors(tan, up).normalize().multiplyScalar(width / 2);
        for (const [base, k] of [[inner[i], -1], [outer[i], -1], [outer[i], 1], [inner[i], 1]]) {
            pos.push(base.x + across.x * k, base.y + across.y * k, base.z + across.z * k);
        }
        if (i < n) {
            const o = i * 4;
            for (let f = 0; f < 3; f++) idx.push(o + f, o + f + 1, o + f + 4, o + f + 1, o + f + 5, o + f + 4);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // a normal tem de apontar para fora do corpo; a ordem dos vértices muda com o lado
    const out = new THREE.Vector3().subVectors(outer[n >> 1], inner[n >> 1]);
    const nm = g.attributes.normal;
    const mid = ((n >> 1) * 4 + 1) * 3;
    if (out.x * nm.array[mid] + out.y * nm.array[mid + 1] + out.z * nm.array[mid + 2] < 0) {
        for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
        g.setIndex(idx);
        g.computeVertexNormals();
    }
    return P.geo(g, color);
}

/** Caixa de cantos arredondados (superelipsoide de expoente e), afinando para o topo. */
function pouch(hx, hy, hz, x, y, z, color, e = 0.55, taper = 0) {
    const g = new THREE.SphereGeometry(1, 20, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
        const sy = Math.sign(vy) * Math.abs(vy) ** e;
        const k = 1 - taper * (sy * 0.5 + 0.5);
        p.setXYZ(i, Math.sign(vx) * Math.abs(vx) ** e * hx * k + x, sy * hy + y, Math.sign(vz) * Math.abs(vz) ** e * hz * k + z);
    }
    g.computeVertexNormals();
    return P.geo(g, color);
}

/**
 * Mochila de passeio (27 × 39 × 13 cm) presa ao osso do peito. As alças são fitas de 3,4 cm que
 * saem do alto da mochila, passam sobre o trapézio, descem pelo peito e voltam por baixo do braço.
 */
function daypack(b) {
    const back = -0.108;
    const pack = [
        P.box(0.2, 0.33, 0.016, 0, -0.03, back - 0.006, ink),
        pouch(0.133, 0.195, 0.064, 0, -0.03, back - 0.072, canvas, 0.55, 0.14),
        pouch(0.108, 0.088, 0.03, 0, -0.118, back - 0.132, 0x8f4526, 0.5),
        P.box(0.048, 0.037, 0.006, 0, 0.062, back - 0.137, piping, 0, 0.08),
        P.box(0.018, 0.018, 0.007, 0, 0.062, back - 0.14, 0x704027, 0, 0.08, Math.PI / 4),
        P.tube([[-0.034, 0.152, back - 0.03], [0, 0.186, back - 0.034], [0.034, 0.152, back - 0.03]], 0.006, ink),
        P.tube([[-0.092, -0.05, back - 0.156], [0, -0.036, back - 0.164], [0.092, -0.05, back - 0.156]], 0.0035, 0x5b2c1b),
        P.box(0.008, 0.026, 0.005, -0.05, -0.062, back - 0.164, 0xcab499)
    ];
    for (const s of [-1, 1]) {
        pack.push(webbing([[1.36, -70], [1.41, -62], [1.446, -36], [1.459, 0], [1.442, 40], [1.4, 60], [1.33, 63],
            [1.26, 52], [1.2, 24], [1.15, -14], [1.11, -48], [1.085, -66]], s, 0.034, 0.007, ink));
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
            light *= 0.95 + folds * 0.09;
            position.setZ(i, z * (1 + folds * 0.045));
        }
        // sombra do queixo: só na frente do pescoço, crescendo com z (sem faixa na nuca nem nos ombros)
        if (y > 1.455 && y < 1.55 && z > 0) light *= 1 - 0.24 * Math.min(1, z / 0.05);
        if (y < 0.95 && y > 0.82) light *= 1 - (y - 0.82) * 2.1;
        // entrepernas: escurece em rampa de 5 cm, sem degrau
        if (y < 0.8) light *= 1 - 0.2 * Math.min(1, Math.max(0, (0.075 - Math.abs(x)) / 0.05));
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
 * De pé no skate, de lado para o rumo: joelhos dobrados em `bend` (0 a 1), pés a 30 cm um do
 * outro, tronco torcido e rosto voltados para a frente (+x do corpo), braços abertos no balanço.
 */
export function skate(h, bend, sway) {
    const b = h.bones;
    const a = 0.3 + 0.5 * bend;
    const open = 0.3;
    const lean = 0.2 + 0.4 * bend;
    b.hips.position.set(0, 0.105 + 0.83 * Math.cos(a) * Math.cos(open), -0.1 - 0.1 * bend);
    b.hips.rotation.set(0.1 + 0.12 * bend, 0.3, 0);
    b.spine.rotation.set(lean * 0.6, 0.22, sway * 0.05);
    b.chest.rotation.set(lean * 0.4, 0.3, -sway * 0.04);
    b.neck.rotation.set(-lean * 0.5, 0.4, 0);
    b.head.rotation.set(-lean * 0.3, 0.42, 0);
    for (const s of [-1, 1]) {
        const L = s > 0;
        (L ? b.thighL : b.thighR).rotation.set(-a - 0.12 * bend, -0.2, s * open);
        (L ? b.shinL : b.shinR).rotation.set(2 * a, 0, 0);
        (L ? b.footL : b.footR).rotation.set(-a, 0, -s * open);
        (L ? b.armL : b.armR).rotation.set(-0.25 - 0.3 * bend, 0, s * (0.75 + 0.25 * bend) + sway * 0.18);
        (L ? b.foreL : b.foreR).rotation.set(-0.5 - 0.2 * bend, 0, s * 0.12);
        (L ? b.handL : b.handR).rotation.set(-0.1, 0, 0);
    }
}

/**
 * Poses paradas. As do kit (sit, lean, wave, talk, idle) servem de base; aqui entram as que
 * tiram o ar de manequim: pernas cruzadas, recostado na cadeira de praia, deitado na canga,
 * mão na cintura, celular na mão, copo na mesa.
 */
const TAKES = {
    idle: ['idle1', 'idle2', 'idle5', 'idle3'], hips: ['idle4', 'idle2', 'idle1'], phone: ['text', 'text', 'call'],
    talk: ['talk1', 'talk2', 'talk3', 'listen', 'laugh'], sit: ['sit1', 'sit2', 'sit3'], cross: ['sit2', 'sit1'], drink: ['table1', 'table2'], photo: ['photo'], stretch: ['stretch', 'idle3'], dance: ['dance']
};
/** Tomada capturada para a situação, sorteada pela pessoa; nulo quando só existe a pose calculada. */
export function takeOf(mode, sex, who) {
    const list = TAKES[mode];
    return list && motionReady() ? clipOf(sex, list[who % list.length]) : null;
}

/** Base do jogador: joelhos dobrados, tronco à frente, passos curtos de lado enquanto se desloca. */
function crouch(h, t, bend, step, moving) {
    poseHuman(h, 'idle', t);
    const b = h.bones;
    b.hips.position.y -= 0.055 * bend;
    b.spine.rotation.x = 0.22 * bend;
    b.chest.rotation.x = 0.06 * bend;
    b.head.rotation.x = -0.2 * bend;
    for (const s of [-1, 1]) {
        const L = s > 0;
        const lift = Math.max(0, Math.sin(step * Math.PI * 2 + (L ? 0 : Math.PI))) * moving;
        (L ? b.thighL : b.thighR).rotation.set(-0.46 * bend - lift * 0.5, 0, s * (0.17 + lift * 0.1));
        (L ? b.shinL : b.shinR).rotation.set(0.68 * bend + lift * 0.8, 0, 0);
        (L ? b.footL : b.footR).rotation.set(-0.22 * bend, 0, 0);
    }
}
const ease = (k) => k * k * (3 - 2 * k);

/**
 * Vôlei. `swing`: −1 → 0 é a armada (0 = contato), 0 → 1 é o acompanhamento, 1 = espera.
 * Manchete: braços esticados e juntos à frente. Toque: mãos acima da testa e extensão do corpo.
 */
export function poseVolley(h, t, swing, step, moving, set) {
    const ready = ease(1 - Math.abs(swing));
    const push = swing < 0 ? 0 : ease(Math.min(1, swing * 3)) * (1 - ease(swing));
    crouch(h, t, 1 - push * (set ? 0.9 : 0.5), step, moving);
    const b = h.bones;
    for (const s of [-1, 1]) {
        const L = s > 0;
        const arm = L ? b.armL : b.armR;
        const fore = L ? b.foreL : b.foreR;
        if (set) {
            arm.rotation.set(-0.45 - ready * 1.75 - push * 0.45, 0, s * (0.3 - ready * 0.08));
            fore.rotation.set(-1.1 - ready * 0.25 + push * 0.95, 0, -s * 0.12);
        } else {
            arm.rotation.set(-0.45 - ready * 0.5 - push * 0.4, 0, s * (0.3 - ready * 0.56));
            fore.rotation.set(-0.95 + ready * 0.88, 0, -s * 0.05);
        }
    }
    if (set) b.head.rotation.x = -0.2 - ready * 0.35;
}

/** Frescobol: raquete na direita; o tronco gira na armada e desfaz o giro na batida. */
export function posePaddle(h, t, swing, step, moving) {
    crouch(h, t, 0.8, step, moving);
    const b = h.bones;
    // −1 armada atrás · 0 contato à frente · +1 volta à espera
    const back = swing < 0 ? ease(-swing) * ease(Math.min(1, (1 + swing) * 3)) : 0;
    const through = swing < 0 ? ease(1 + swing) : 1 - ease(swing);
    b.spine.rotation.y = -0.55 * back + 0.35 * through;
    b.chest.rotation.y = -0.25 * back + 0.2 * through;
    b.armR.rotation.set(-0.55 + back * 1.0 - through * 0.55, 0, -0.35 - back * 0.5 - through * 0.25);
    b.foreR.rotation.set(-1.15 + back * 0.4 + through * 0.65, 0, 0.1);
    b.armL.rotation.set(-0.5 - through * 0.2, 0, 0.4);
    b.foreL.rotation.set(-1.0, 0, -0.2);
}

/**
 * Pose de quem está parado: a tomada capturada de `takeOf`, ou as calculadas abaixo. Quem acena
 * (`wave`) fica em repouso e levanta o braço uma vez a cada 11 s.
 */
export function pose(h, mode, t, sex = 'm', who = 0) {
    const take = takeOf(mode, sex, who);
    if (take) {
        play(h, take, t / take.dur);
        if (mode === 'cross') {
            h.bones.thighR.rotation.set(-1.72, 0.12, 0.2);
            h.bones.shinR.rotation.set(1.2, 0, 0);
            h.bones.footR.rotation.set(0.35 + Math.sin(t * 2.1) * 0.08, 0, 0);
        }
        return;
    }
    if (mode === 'wave' && motionReady()) {
        const rest = clipOf(sex, 'idle1');
        const wave = clipOf(sex, 'wave');
        const w = t % 11;
        play(h, rest, t / rest.dur);
        if (w < wave.dur) play(h, wave, w / wave.dur, Math.min(1, w * 4, (wave.dur - w) * 4));
        return;
    }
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
    } else if (mode === 'play') {
        // base baixa de quem espera a bola, com um golpe curto a cada passe
        poseHuman(h, 'idle', t);
        const hit = Math.max(0, Math.sin(t * 2.3)) ** 8;
        b.hips.position.y -= 0.07 - hit * 0.05;
        b.spine.rotation.x = 0.24 - hit * 0.12;
        b.head.rotation.x = -0.24;
        for (const s of [-1, 1]) {
            const L = s > 0;
            (L ? b.thighL : b.thighR).rotation.set(-0.5, 0, s * 0.2);
            (L ? b.shinL : b.shinR).rotation.x = 0.72;
            (L ? b.footL : b.footR).rotation.x = -0.24;
        }
        b.armR.rotation.set(-0.5 - hit * 0.9, 0, -0.3);
        b.foreR.rotation.set(-1.1 + hit * 0.7, 0, 0.1);
        b.armL.rotation.set(-0.3, 0, 0.5);
        b.foreL.rotation.set(-0.9, 0, -0.2);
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
    // Disparada (5 → 7,4 m/s): o tronco pende à frente e a cabeça compensa para olhar adiante.
    const sprint = Math.min(1, Math.max(0, (speed - 5) / 2.4));
    b.spine.rotation.x += 0.13 * sprint;
    b.chest.rotation.x += 0.07 * sprint;
    b.head.rotation.x -= 0.14 * sprint;
    // Contrabalanço ao transferir peso para o pé de apoio.
    b.hips.position.x = -Math.cos(phase) * 0.023 * effort;
    b.chest.rotation.y -= Math.sin(phase - 0.28) * 0.105 * effort;
    b.head.rotation.y += Math.sin(phase - 0.28) * 0.09 * effort;
    const bend = (run ? 0.52 : 0.15) * effort + 0.2 * sprint;
    b.armR.rotation.x += bend;
    b.armL.rotation.x += bend;
}
