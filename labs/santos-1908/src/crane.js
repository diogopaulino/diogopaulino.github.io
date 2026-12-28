/**
 * crane — guindaste a vapor sobre pórtico, primeira geração do porto (P05).
 *
 * Três partes: o pórtico anda nos trilhos (fixo na cena), a torre gira e o moitão sobe e desce.
 * Ciclo de 88 s: içar no cais → girar 109° → arriar na chata ou no porão → voltar. O giro usa
 * smoothstep, cujo pico é 1,5 × a média: 109° / 26,4 s × 1,5 ≈ 6 °/s, o limite adotado (N04).
 */
import * as THREE from 'three';
import { smoothstep, lerp } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, box, rbox, cyl, bar, lathe, P } from './kit.js';
import { spread, tube, merge } from './shapes.js';
import { sackGeometry, sackMaterial, SACK } from './cargo.js';

const Y = LAYOUT.quayY;
const XA = 2.6;
const XB = 7.6;
const XC = (XA + XB) / 2;
const PH = 6.4;
const BASE = PH + 0.55;
const LEN = 15;
const ANG = 0.92;
export const REACH = 1.3 + Math.cos(ANG) * LEN;
const TIP = 1 + Math.sin(ANG) * LEN;
const CYCLE = 88;
const GREEN = 0x55665c;
const DARK = 0x2b2e30;

/** Viga treliçada entre dois pontos: quatro cantoneiras e diagonais em zigue-zague. */
function lattice(bt, a, b, wa, wb, ha, hb, n, color, chord = 0.055, lace = 0.024) {
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    const side = new THREE.Vector3(1, 0, 0);
    const up = new THREE.Vector3().crossVectors(dir, side).normalize();
    const at = (t, sx, sy) => new THREE.Vector3().lerpVectors(a, b, t).addScaledVector(side, (sx * lerp(wa, wb, t)) / 2).addScaledVector(up, (sy * lerp(ha, hb, t)) / 2);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) bt.add('paint', bar(at(0, sx, sy), at(1, sx, sy), chord, 4, chord * 0.75), color);
    for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const f = i % 2 ? 1 : -1;
        for (const s of [-1, 1]) {
            bt.add('paint', bar(at(t0, s, -f), at(t1, s, f), lace, 3), color);
            bt.add('paint', bar(at(t0, -f, s), at(t1, f, s), lace, 3), color);
            bt.add('paint', bar(at(t1, s, -1), at(t1, s, 1), lace, 3), color);
        }
        for (const s of [-1, 1]) bt.add('paint', bar(at(t1, -1, s), at(t1, 1, s), lace, 3), color);
    }
}

function portal(mats) {
    const bt = new Batch(mats);
    for (const x of [XA, XB]) {
        const k = x === XA ? 1 : -1;
        for (const s of [-1, 1]) {
            // perna em caixão rebitado que afina para cima, com sapata e truque de duas rodas
            const leg = new THREE.CylinderGeometry(0.3, 0.42, PH - 0.9, 4, 1).rotateY(Math.PI / 4);
            leg.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, (k * 0.3) / (PH - 0.9), (-s * 0.35) / (PH - 0.9), 0, 0));
            leg.translate(x + k * 0.15, 0.9 + (PH - 0.9) / 2, s * 2.25);
            bt.add('steel', leg, GREEN, 3);
            bt.add('steel', rbox(0.42, 0.42, 1.7, x, 0.52, s * 2.4, 0.05), DARK, 3);
            for (const w of [-0.5, 0.5]) {
                bt.add('iron', cyl(0.3, 0.3, 0.1, 0, 0, 0, 16).rotateZ(Math.PI / 2).translate(x + 0.05, 0.31, s * 2.4 + w), 0x5a5652);
                bt.add('iron', cyl(0.36, 0.36, 0.03, 0, 0, 0, 16).rotateZ(Math.PI / 2).translate(x + 0.1, 0.31, s * 2.4 + w), 0x4a4642);
                bt.add('iron', cyl(0.07, 0.07, 0.36, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(x + 0.18, 0.31, s * 2.4 + w), DARK);
            }
        }
        // contraventamento
        for (const s of [-1, 1]) bt.add('paint', bar(P(x + k * 0.06, 1.2, s * 2.3), P(x + k * 0.28, PH - 0.5, -s * 1.95), 0.05, 4), GREEN);
        bt.add('steel', box(0.18, 0.4, 4.4, x + k * 0.05, 1.05, 0), GREEN, 3);
    }
    for (const s of [-1, 1]) {
        // viga principal de alma cheia com mísulas em arco
        bt.add('steel', box(XB - XA + 0.5, 0.62, 0.28, XC, PH - 0.62, s * 1.95), GREEN, 3);
        for (const k of [-1, 1]) {
            const arc = [];
            for (let i = 0; i <= 6; i++) {
                const a = (i / 6) * Math.PI * 0.5;
                arc.push([XC + k * (2.2 - 1.5 * Math.sin(a)), PH - 2.1 + 1.5 * (1 - Math.cos(a)), s * 1.98, 0.05]);
            }
            bt.add('paint', tube(arc, 4), GREEN);
        }
    }
    for (const x of [XA + 0.4, XB - 0.4]) bt.add('steel', box(0.26, 0.6, 3.9, x, PH - 0.6, 0), GREEN, 3);
    bt.add('steel', box(5.7, 0.1, 5, XC, PH, 0), 0x4a4e4c, 3);
    bt.add('iron', lathe([[1.75, 0], [1.75, 0.14], [1.6, 0.2], [1.6, 0.42], [1.68, 0.45]], 28, XC, PH + 0.1, 0), 0x3a3836);
    // guarda-corpo e escada de marinheiro
    const c = [[XC - 2.8, -2.45], [XC + 2.8, -2.45], [XC + 2.8, 2.45], [XC - 2.8, 2.45]];
    c.forEach(([x, z], i) => {
        const [x2, z2] = c[(i + 1) % 4];
        for (const h of [0.55, 1.05]) bt.add('paint', bar(P(x, PH + h, z), P(x2, PH + h, z2), 0.022, 4), 0x9a9c94);
        for (let k = 0; k < 4; k++) bt.add('paint', bar(P(lerp(x, x2, k / 4), PH, lerp(z, z2, k / 4)), P(lerp(x, x2, k / 4), PH + 1.05, lerp(z, z2, k / 4)), 0.02, 4), 0x9a9c94);
    });
    for (const s of [-1, 1]) bt.add('paint', bar(P(XB + 0.42, 0.3, 1.2 + s * 0.24), P(XB + 0.42, PH + 1, 1.2 + s * 0.24), 0.024, 4), 0x9a9c94);
    for (let i = 0; i < 20; i++) bt.add('paint', bar(P(XB + 0.42, 0.5 + i * 0.31, 0.96), P(XB + 0.42, 0.5 + i * 0.31, 1.44), 0.014, 4), 0x9a9c94);
    return bt;
}

function tower(mats) {
    const bt = new Batch(mats);
    bt.add('steel', rbox(3, 0.34, 6.1, 0, 0, -1.4, 0.05), DARK, 3);
    // casa de máquinas: chapa rebitada com três vãos de janela e portas de correr
    const h = 2.35;
    for (const s of [-1, 1]) {
        bt.add('steel', box(0.06, 1.05, 3.4, s * 1.36, 0.34, -0.7), GREEN, 3);
        bt.add('steel', box(0.06, 0.42, 3.4, s * 1.36, 0.34 + h - 0.42, -0.7), GREEN, 3);
        for (const z of [-2.36, -1.25, -0.15, 0.96]) bt.add('steel', box(0.08, h, 0.1, s * 1.36, 0.34, z), GREEN, 3);
    }
    bt.add('steel', box(2.72, 0.95, 0.06, 0, 0.34, 0.98), GREEN, 3);
    bt.add('steel', box(2.72, 0.4, 0.06, 0, 0.34 + h - 0.4, 0.98), GREEN, 3);
    for (const x of [-1.32, -0.45, 0.45, 1.32]) bt.add('steel', box(0.09, h, 0.08, x, 0.34, 0.98), GREEN, 3);
    bt.add('steel', box(2.72, h, 0.06, 0, 0.34, -2.4), GREEN, 3);
    const roof = new THREE.CylinderGeometry(2.6, 2.6, 4, 12, 1, true, -0.62, 1.24).rotateX(-Math.PI / 2);
    roof.translate(0, 0.34 + h - 2.02, -0.7);
    bt.add('zinc', roof, 0x9c9e98, 2);
    // caldeira vertical com cintas, cúpula, chaminé e coroa
    bt.add('rust', lathe([[0.72, 0.3], [0.72, 0.5], [0.66, 0.52], [0.66, 2.7], [0.58, 2.95], [0.3, 3.15], [0.2, 3.25], [0.18, 5.1], [0.25, 5.16], [0.27, 5.4], [0.2, 5.42]], 18, 0, 0, -3.35), 0x7a7068, 1);
    for (const y of [0.9, 1.6, 2.4]) bt.add('iron', new THREE.TorusGeometry(0.67, 0.025, 4, 22).rotateX(Math.PI / 2).translate(0, y, -3.35), DARK);
    bt.add('iron', box(0.5, 0.42, 0.1, 0, 0.75, -4.03), 0x1a1918);
    bt.add('iron', tube([[0.5, 2.7, -3.2, 0.04], [0.75, 2.9, -2.9, 0.04], [0.75, 2.5, -2.3, 0.04]], 6), 0x7a5a34);
    // contrapeso de blocos e carvoeira
    for (const x of [-0.98, 0.98]) for (let i = 0; i < 3; i++) bt.add('rust', rbox(0.56, 0.36, 1.1, x, 0.34 + i * 0.37, -3.7, 0.03), 0x9a8f86, 1);
    // guincho: tambor, engrenagem e manivelas
    bt.add('iron', cyl(0.32, 0.32, 1.3, 0, 0, 0, 16).rotateZ(Math.PI / 2).translate(0.65, 1, 1.45), 0x55504a);
    for (const x of [-0.72, 0.72]) {
        bt.add('iron', cyl(0.52, 0.52, 0.08, 0, 0, 0, 22).rotateZ(Math.PI / 2).translate(x + 0.04, 1, 1.45), 0x3a3733);
        bt.add('steel', prism3([[-0.5, 0.34], [0.5, 0.34], [0.12, 1.3], [-0.12, 1.3]], x * 1.16), DARK, 3);
    }
    // lança treliçada, estais e roldana
    const foot = P(0, 1, 1.3);
    const tip = P(0, TIP, REACH);
    lattice(bt, foot, tip, 1.5, 0.42, 0.95, 0.34, 11, GREEN);
    const mast = P(0, 4.6, -1.2);
    for (const s of [-1, 1]) {
        bt.add('paint', bar(P(s * 0.9, 0.34, 0.6), P(s * 0.16, mast.y, mast.z), 0.06, 5), GREEN);
        bt.add('paint', bar(P(s * 0.9, 0.34, -2.9), P(s * 0.16, mast.y, mast.z), 0.045, 5), GREEN);
        bt.add('iron', bar(P(s * 0.16, mast.y, mast.z), P(s * 0.2, TIP, REACH - 0.2), 0.018, 4), 0x1c1b1a);
    }
    bt.add('iron', bar(P(0.1, 1.3, 1.5), P(0.05, TIP + 0.36, REACH), 0.014, 4), 0x1c1b1a);
    bt.add('iron', lathe([[0.1, -0.09], [0.42, -0.09], [0.36, 0], [0.42, 0.09], [0.1, 0.09]], 18).rotateZ(Math.PI / 2).translate(0, TIP + 0.05, REACH), 0x33302c);
    return bt;
}

function prism3(p, x) {
    const s = new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x, 0, 1.45);
}

/** Moitão com peso, gato e destorcedor; y = 0 no ponto de engate. */
function hookParts(mats) {
    const bt = new Batch(mats);
    bt.add('iron', lathe([[0, 0.95], [0.05, 0.93], [0.16, 0.78], [0.21, 0.6], [0.16, 0.42], [0.05, 0.3], [0.045, 0.2]], 12), 0x33302c);
    const g = [];
    for (let i = 0; i <= 10; i++) {
        const a = -Math.PI * 0.5 + (i / 10) * Math.PI * 1.35;
        g.push([Math.cos(a) * 0.1, 0.1 + Math.sin(a) * 0.1 - 0.0, 0, 0.032 - i * 0.0018]);
    }
    bt.add('iron', tube([[0, 0.25, 0, 0.035], [-0.09, 0.14, 0, 0.034], ...g.slice(0, 10)], 6), 0x44403a);
    return bt;
}

/** Lingada: dez sacas empilhadas em cama cruzada dentro da estropo de cabo. */
function slingGeometry(tier) {
    const list = [];
    const m = new THREE.Matrix4();
    for (let l = 0; l < 3; l++) {
        for (let i = 0; i < (l === 2 ? 2 : 4); i++) {
            const g = sackGeometry(tier === 'low' ? 4 : 7, tier === 'low' ? 2 : 4, { seed: 3 + i });
            const w = SACK.w * 0.95;
            const x = l === 2 ? (i - 0.5) * w : ((i % 2) - 0.5) * SACK.l * 0.95;
            const z = l === 2 ? 0 : (Math.floor(i / 2) - 0.5) * w;
            m.makeRotationY((l === 2 ? Math.PI / 2 : 0) + (i - 1.5) * 0.05);
            m.setPosition(x, -1.55 + l * SACK.h * 0.82, z);
            list.push(g.applyMatrix4(m));
        }
    }
    const flat = list.map((g) => g.toNonIndexed());
    const out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color', 'aMark']) {
        const n = flat[0].attributes[k].itemSize;
        const a = new Float32Array(flat.reduce((s, g) => s + g.attributes[k].array.length, 0));
        let o = 0;
        for (const g of flat) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
        out.setAttribute(k, new THREE.BufferAttribute(a, n));
    }
    return out;
}

function slingRopes() {
    const list = [];
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) list.push(tube([[0, 0.02, 0, 0.018], [sx * 0.5, -0.86, sz * 0.4, 0.018], [sx * 0.62, -1.25, sz * 0.58, 0.018], [sx * 0.5, -1.72, sz * 0.5, 0.018], [0, -1.78, 0, 0.018]], 5));
        list.push(tube([[sx * 0.62, -1.25, -0.6, 0.016], [sx * 0.66, -1.25, 0, 0.016], [sx * 0.62, -1.25, 0.6, 0.016]], 4));
    }
    return merge(list);
}

/** Onde o guindaste está no ciclo: giro (rad), altura do gato e se há carga. */
export function craneAt(t, c, out) {
    const p = ((t + c.off) / CYCLE) % 1;
    const go = smoothstep(0.2, 0.5, p);
    const back = smoothstep(0.7, 1, p);
    out.angle = lerp(c.quayAngle, c.shipAngle, go - back);
    const high = c.high;
    out.hook = p < 0.5
        ? lerp(c.quayHook, high, smoothstep(0.09, 0.24, p))
        : p < 0.72 ? lerp(high, c.shipHook, smoothstep(0.48, 0.6, p) - smoothstep(0.645, 0.72, p)) : lerp(high, c.quayHook, smoothstep(0.9, 0.99, p));
    out.loaded = p > 0.07 && p < 0.63;
    out.slew = smoothstep(0.2, 0.26, p) - smoothstep(0.44, 0.52, p) - smoothstep(0.7, 0.76, p) + smoothstep(0.94, 1, p);
    return out;
}

/**
 * @param {Array<{z:number, dir:number, off:number, shipHook:number}>} list  dir: lado do cais onde fica a pilha (±z)
 */
export function createCranes(ctx, list) {
    const { scene, mats, tier } = ctx;
    const cranes = list.map((c) => ({
        ...c, high: 13.2, quayHook: Y + 3.05,
        shipAngle: -Math.PI / 2 + c.dir * 0.12, quayAngle: -Math.PI / 2 + c.dir * 1.98,
        operator: new THREE.Matrix4()
    }));
    const at = cranes.map((c) => ({ x: 0, y: Y, z: c.z }));
    spread(portal(mats), at, scene, { name: 'portico' });
    const turn = spread(tower(mats), at, scene, { name: 'torre', dynamic: true });
    const hook = spread(hookParts(mats), at, scene, { name: 'moitao', dynamic: true });
    const inst = (geo, mat, name) => {
        const m = new THREE.InstancedMesh(geo, mat, cranes.length);
        m.name = name;
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(m);
        return m;
    };
    const load = inst(slingGeometry(tier), sackMaterial(), 'lingada');
    const white = (g, c) => { const a = new Float32Array(g.attributes.position.count * 3); const k = new THREE.Color(c); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); return g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
    const ropes = inst(white(slingRopes(), 0x8a7a58), mats.rope, 'estropo');
    const cable = inst(white(cyl(0.016, 0.016, 1, 0, 0, 0, 4, true), 0x1c1b1a), mats.iron, 'cabo');

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);
    const st = {};
    return {
        list: cranes,
        /** Boca da chaminé do guindaste i no instante t. */
        stackAt(i, t, out) {
            const c = cranes[i];
            const a = craneAt(t, c, st).angle;
            return out.set(XC - 3.35 * Math.sin(a), Y + BASE + 5.5, c.z - 3.35 * Math.cos(a));
        },
        update(t) {
            cranes.forEach((c, i) => {
                craneAt(t, c, st);
                q.setFromEuler(e.set(0, st.angle, 0));
                m.compose(p.set(XC, Y + BASE, c.z), q, s.set(1, 1, 1));
                for (const im of turn) im.setMatrixAt(i, m);
                c.operator.copy(m);
                // pêndulo: a carga atrasa no arranque do giro e balança com ω = √(g/l)
                const tipY = Y + BASE + TIP - 0.3;
                const l = Math.max(1.5, tipY - st.hook);
                const w = Math.sqrt(9.81 / l);
                const lag = -st.slew * Math.sign(c.shipAngle - c.quayAngle) * 0.045 + Math.sin(t * w + i) * 0.012;
                const rad = Math.sin(t * w * 0.93 + i * 2) * 0.01;
                const fx = Math.sin(st.angle);
                const fz = Math.cos(st.angle);
                const tx = XC + fx * REACH;
                const tz = c.z + fz * REACH;
                const dx = (fz * lag + fx * rad) * l;
                const dz = (-fx * lag + fz * rad) * l;
                const hx = tx + dx;
                const hz = tz + dz;
                q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, p.set(-dx, l, -dz).normalize());
                m.compose(p.set(hx, st.hook + 0.9, hz), q, s.set(1, l - 0.9, 1));
                cable.setMatrixAt(i, m);
                q.multiply(new THREE.Quaternion().setFromEuler(e.set(0, st.angle * 0.7 + Math.sin(t * 0.21 + i) * 0.25, 0)));
                m.compose(p.set(hx, st.hook, hz), q, s.set(1, 1, 1));
                for (const im of hook) im.setMatrixAt(i, m);
                m.compose(p, q, s.setScalar(st.loaded ? 1 : 1e-4));
                load.setMatrixAt(i, m);
                ropes.setMatrixAt(i, m);
            });
            for (const im of [...turn, ...hook, load, ropes, cable]) im.instanceMatrix.needsUpdate = true;
        }
    };
}
