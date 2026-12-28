/**
 * rail — trem de passageiros da São Paulo Railway no Valongo (P08, V01–V02): locomotiva inglesa 2-6-0
 * com tênder, bagageiro e carros de madeira com plataformas abertas; via embutida na rua e sobre lastro
 * no pátio da estação.
 *
 * Rodagem: θ = s/r (s = distância andada).
 * Biela de acoplamento: liga os pinos das três rodas, translada em círculo de raio m sem girar.
 * Biela motriz: do pino (m·sen θ, m·cos θ) à cruzeta, que só corre na horizontal:
 *   z_cruzeta = m·cos θ − √(L² − m²·sen²θ);  os dois lados vão defasados de 90° (quarteamento).
 * Escape: quatro baforadas por volta da roda motriz.
 * Partida (N04): aceleração sobe de 0 a A = 0,22 m/s² em J = 2 s e segue até V = 3,5 m/s, manobra de pátio.
 */
import * as THREE from 'three';
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, bar, box, cyl, lathe, rbox, P } from './kit.js';
import { merge, prism, run, shade, spread, tube } from './shapes.js';
import { YARD } from './street.js';
import { glance, idleOf } from './gaze.js';

const Y = LAYOUT.quayY;
const X = LAYOUT.streetX;
const SIDING = 50.8;
const RW = 0.78;
const RB = 0.5;
const PIN = 0.29;
const ROD = 2.35;
const DRIVERS = [-2.6, -0.95, 0.7];
const MAIN = -0.95;
const BOILER = 2.24;

const GREEN = 0x24432f;
const BLACK = 0x1a1b1d;
const STEEL = 0xa9acae;
const RED = 0x8a2a22;

/** Rodeiro completo: aro com friso para dentro, raios afinados, cubo, contrapeso e eixo. */
function wheelset(mats, r, spokes, color, weight) {
    const bt = new Batch(mats);
    const parts = [];
    for (const s of [-1, 1]) {
        const put = (g) => (s < 0 ? g.rotateY(Math.PI) : g).translate(s * 0.8, 0, 0);
        const tyre = lathe([[r - 0.11, -0.05], [r - 0.03, -0.055], [r + 0.028, -0.05], [r + 0.028, -0.03], [r, -0.02], [r - 0.004, 0.06], [r - 0.09, 0.065], [r - 0.11, 0.05], [r - 0.11, -0.05]], 36).rotateZ(-Math.PI / 2);
        bt.add('iron', put(tyre), 0x4e4c4a);
        const disc = [];
        for (let i = 0; i < spokes; i++) {
            const g = new THREE.CylinderGeometry(0.021, 0.034, r - 0.16, 6).scale(1, 1, 1.35).translate(0, (r - 0.16) / 2 + 0.07, 0);
            disc.push(g.rotateX((i / spokes) * Math.PI * 2));
        }
        disc.push(lathe([[0, -0.09], [0.13, -0.09], [0.15, -0.05], [0.15, 0.08], [0.11, 0.12], [0, 0.12]], 18).rotateZ(-Math.PI / 2));
        if (weight) {
            const a = new THREE.Shape();
            a.absarc(0, 0, r - 0.1, Math.PI * 0.72, Math.PI * 1.28, false);
            a.closePath();
            // oposto ao pino, que fica em +z com θ = 0 (o lado direito vai 90° adiantado)
            const g = new THREE.ExtrudeGeometry(a, { depth: 0.07, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -0.035).rotateY(Math.PI / 2);
            disc.push(s < 0 ? g.rotateX(Math.PI) : g.rotateX(Math.PI / 2 + Math.PI));
            disc.push(cyl(0.085, 0.085, 0.16, 0, 0, 0, 12).rotateZ(-Math.PI / 2).translate(0, s < 0 ? 0 : -PIN, s < 0 ? -PIN : 0));
        }
        parts.push(put(merge(disc)));
    }
    bt.add('paint', merge(parts), color);
    bt.add('iron', new THREE.CylinderGeometry(0.075, 0.075, 1.6, 10).rotateZ(Math.PI / 2), 0x3a3a3c);
    return bt;
}

const drum = (r, z0, z1, y = BOILER, seg = 36) => new THREE.CylinderGeometry(r, r, z1 - z0, seg, 1).rotateX(Math.PI / 2).translate(0, y, (z0 + z1) / 2);

/** Para-choques de mola e gancho de engate numa cabeceira em z; dir = ±1 para fora. */
function buffers(bt, z, dir, y = 1.02) {
    for (const s of [-1, 1]) {
        const g = lathe([[0.15, 0], [0.15, 0.04], [0.1, 0.06], [0.1, 0.24], [0.06, 0.25], [0.06, 0.36], [0.19, 0.38], [0.21, 0.4], [0.15, 0.43], [0, 0.44]], 18).rotateX(dir * Math.PI / 2);
        bt.add('iron', g.translate(s * 0.88, y, z), 0x4a4a4c);
    }
    bt.add('iron', new THREE.TorusGeometry(0.075, 0.028, 6, 12, Math.PI * 1.5).rotateY(Math.PI / 2).translate(0, y, z + dir * 0.16), 0x3a3a3c);
    for (let i = 0; i < 3; i++) bt.add('iron', new THREE.TorusGeometry(0.055, 0.017, 5, 10).scale(1, 1.4, 1).rotateY(i % 2 ? 0 : Math.PI / 2).translate(0, y - 0.13 - i * 0.12, z + dir * 0.17), 0x3a3a3c);
}

function locomotive(mats) {
    const bt = new Batch(mats);
    const soot = (g, c) => shade(g, c, (x, y) => 0.72 + 0.28 * smoothstep(1, 2.6, y));

    // caldeira com cintas, caixa de fumaça rebitada, fornalha
    bt.add('paint', soot(drum(0.7, -3.75, 0.95), GREEN), 0xffffff);
    for (const z of [-3.72, -2.75, -1.55, -0.45, 0.4]) bt.add('brass', drum(0.708, z - 0.03, z + 0.03), 0xc9a45a);
    bt.add('paint', drum(0.76, -4.95, -3.75), BLACK);
    bt.add('iron', drum(0.78, -3.8, -3.72), 0x2a2a2c);
    const rivets = [];
    for (const z of [-4.88, -3.86]) for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        rivets.push(new THREE.OctahedronGeometry(0.014).translate(Math.cos(a) * 0.763, BOILER + Math.sin(a) * 0.763, z));
    }
    bt.add('iron', merge(rivets), 0x3a3a3c);
    bt.add('paint', box(1.24, 1.15, 1.75, 0, 0.98, 0.05), BLACK);
    // porta da caixa de fumaça: calota, dobradiças compridas e volante duplo
    bt.add('paint', lathe([[0.62, 0], [0.61, 0.05], [0.5, 0.1], [0.28, 0.14], [0, 0.155]], 32).rotateX(-Math.PI / 2).translate(0, BOILER, -4.95), 0x232427);
    bt.add('iron', new THREE.TorusGeometry(0.63, 0.022, 6, 36).translate(0, BOILER, -4.96), 0x4a4a4c);
    for (const y of [-0.26, 0.26]) bt.add('iron', box(0.95, 0.06, 0.03, 0.12, BOILER + y - 0.03, -5.09), 0x55565a);
    bt.add('iron', new THREE.TorusGeometry(0.15, 0.014, 6, 24).translate(0, BOILER, -5.2), 0x7c7c7a);
    for (let i = 0; i < 4; i++) bt.add('iron', bar(P(0, BOILER, -5.19), P(Math.cos(i * 1.571 + 0.4) * 0.15, BOILER + Math.sin(i * 1.571 + 0.4) * 0.15, -5.2), 0.01, 5), 0x7c7c7a);
    bt.add('iron', cyl(0.03, 0.03, 0.12, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(0, BOILER, -5.17), 0x7c7c7a);
    bt.add('brass', lathe([[0.16, 0], [0.16, 0.03], [0, 0.035]], 20).rotateX(-Math.PI / 2).translate(0, BOILER - 0.42, -5.07), 0xc9a45a);

    // chaminé com coroa de cobre, domo, válvulas de segurança, apito
    bt.add('paint', lathe([[0.34, -0.12], [0.3, 0], [0.225, 0.12], [0.205, 0.3], [0.225, 1.02]], 28, 0, BOILER + 0.76, -4.35), BLACK);
    bt.add('brass', lathe([[0.225, 1.02], [0.29, 1.08], [0.31, 1.16], [0.28, 1.24], [0.23, 1.25], [0.2, 1.2]], 28, 0, BOILER + 0.76, -4.35), 0xb87848);
    bt.add('brass', lathe([[0.42, -0.14], [0.37, -0.02], [0.33, 0.1], [0.33, 0.38], [0.29, 0.55], [0.17, 0.68], [0, 0.72]], 28, 0, BOILER + 0.7, -1.95), 0xc9a45a);
    bt.add('brass', lathe([[0.26, -0.1], [0.2, 0.05], [0.18, 0.28], [0.21, 0.32], [0, 0.33]], 20, 0, BOILER + 0.7, 0.15), 0xc9a45a);
    for (const s of [-1, 1]) bt.add('brass', cyl(0.045, 0.045, 0.34, s * 0.09, BOILER + 1, 0.15, 10), 0xc9a45a);
    bt.add('brass', lathe([[0.03, 0], [0.03, 0.2], [0.055, 0.22], [0.055, 0.42], [0, 0.44]], 10, 0.32, BOILER + 0.62, 0.7), 0xc9a45a);

    // longarinas, testeira, passadiço, para-lamas das motrizes
    for (const s of [-1, 1]) {
        bt.add('paint', box(0.05, 0.62, 7.55, s * 0.6, 0.62, -1.65), 0x3a1f1b);
        bt.add('paint', box(0.62, 0.05, 6.75, s * 1.05, 1.5, -2.15), BLACK);
        bt.add('paint', box(0.04, 0.16, 6.75, s * 1.35, 1.39, -2.15), 0x34533f);
        for (const z of DRIVERS) {
            const arc = new THREE.CylinderGeometry(RW + 0.09, RW + 0.09, 0.34, 20, 1, true, -1.02, 2.04).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
            bt.add('paint', arc.translate(s * 0.93, RW, z), 0x34533f);
            const side = new THREE.Shape();
            side.absarc(0, 0, RW + 0.09, Math.PI * 0.235, Math.PI * 0.765, false);
            side.closePath();
            bt.add('paint', new THREE.ShapeGeometry(side, 12).rotateY(s * Math.PI / 2).translate(s * 1.1, RW, z), GREEN);
        }
        // cilindro, tampas, gaveta, guias da cruzeta, tubos de areia e injetor
        bt.add('paint', drum(0.29, -4.85, -3.95, RW + 0.02, 24).translate(s * 1.12, 0, 0), GREEN);
        for (const z of [-4.87, -3.97]) bt.add('iron', drum(0.31, z - 0.02, z + 0.06, RW + 0.02, 24).translate(s * 1.12, 0, 0), STEEL);
        bt.add('paint', box(0.42, 0.3, 0.8, s * 1.02, RW + 0.28, -4.4), BLACK);
        for (const y of [0.13, -0.13]) bt.add('iron', box(0.09, 0.035, 1.35, s * 1.12, RW + 0.02 + y - 0.017, -3.28), STEEL);
        bt.add('paint', box(0.14, 0.62, 0.08, s * 1.1, RW - 0.02, -2.62), BLACK);
        bt.add('brass', tube([[s * 0.74, 2.3, -3.6, 0.022], [s * 0.8, 1.9, -3.3, 0.022], [s * 0.8, 1.6, -3.25, 0.022], [s * 0.8, 0.3, -3.35, 0.02]], 6), 0xb87848);
        bt.add('brass', tube([[s * 0.62, 2.62, 0.9, 0.024], [s * 0.76, 2.5, -1, 0.024], [s * 0.76, 2.5, -3.6, 0.024]], 6), 0xd8c08a);
        for (const z of [-3.4, -2, -0.6]) bt.add('brass', new THREE.OctahedronGeometry(0.035).translate(s * 0.74, 2.5, z), 0xc9a45a);
        bt.add('iron', box(0.34, 0.03, 0.26, s * 1.2, 0.55, 1.75), 0x3a3a3c);
        bt.add('iron', bar(P(s * 1.32, 1.45, 1.42), P(s * 1.32, 2.7, 1.42), 0.016, 6), STEEL);
    }
    bt.add('paint', box(2.62, 0.4, 0.11, 0, 0.84, -5.48), RED);
    bt.add('paint', box(2.5, 0.05, 0.62, 0, 1.5, -5.2), BLACK);
    buffers(bt, -5.53, -1);
    // lanternas de testa e guarda-corpo
    for (const [x, y, z] of [[-0.92, 1.55, -5.36], [0.92, 1.55, -5.36], [0, BOILER + 0.77, -4.86]]) {
        bt.add('paint', rbox(0.17, 0.22, 0.17, x, y, z, 0.03), 0x26282b);
        bt.add('brass', lathe([[0.075, 0], [0.085, 0.02], [0.07, 0.04]], 14).rotateX(-Math.PI / 2).translate(x, y + 0.11, z - 0.08), 0xc9a45a);
        bt.add('glass', new THREE.CircleGeometry(0.07, 14).rotateY(Math.PI).translate(x, y + 0.11, z - 0.1), 0x9aa0a0);
        bt.add('paint', cyl(0.05, 0.035, 0.09, x, y + 0.2, z, 8), 0x26282b);
    }

    // cabine com vigias e lados abertos
    const face = new THREE.Shape([[-1.28, 1.5], [1.28, 1.5], [1.28, 3.24], [0, 3.52], [-1.28, 3.24]].map(([x, y]) => new THREE.Vector2(x, y)));
    face.holes = [-1, 1].map((s) => { const h = new THREE.Path(); h.absellipse(s * 0.93, 2.72, 0.19, 0.27, 0, Math.PI * 2, true); return h; });
    bt.add('paint', new THREE.ExtrudeGeometry(face, { depth: 0.04, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, 0.95), GREEN);
    for (const s of [-1, 1]) {
        bt.add('brass', new THREE.TorusGeometry(0.23, 0.02, 6, 24).scale(0.85, 1.2, 1).translate(s * 0.93, 2.72, 0.94), 0xc9a45a);
        bt.add('glass', new THREE.CircleGeometry(0.2, 18).scale(0.9, 1.3, 1).rotateY(Math.PI).translate(s * 0.93, 2.72, 0.965), 0x2a3236);
        const side = new THREE.Shape([[0, 1.05], [1.55, 1.05], [1.55, 1.5], [1.42, 2.1], [0.95, 2.25], [0.62, 2.6], [0.62, 3.24], [0, 3.24]].map(([z, y]) => new THREE.Vector2(z, y)));
        bt.add('paint', new THREE.ExtrudeGeometry(side, { depth: 0.04, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(s * 1.28 + 0.02, 0, 0.97), GREEN);
        bt.add('brass', tube([[s * 1.31, 1.52, 2.52, 0.014], [s * 1.31, 2.1, 2.39, 0.014], [s * 1.31, 2.25, 1.92, 0.014], [s * 1.31, 2.6, 1.59, 0.014], [s * 1.31, 3.22, 1.59, 0.014]], 5), 0xc9a45a);
    }
    const roof = new THREE.CylinderGeometry(3.1, 3.1, 2.1, 16, 1, true, -0.47, 0.94).rotateX(-Math.PI / 2);
    bt.add('paint', merge([roof, roof.clone().scale(0.985, 0.985, 1)]).translate(0, 0.43, 1.92), 0x2c2e30);
    bt.add('wood', box(2.5, 0.06, 1.9, 0, 1.44, 1.95), 0x5a4a3a);
    // caldeira por dentro da cabine: manômetro, alavancas e porta da fornalha
    bt.add('paint', drum(0.68, 0.98, 1.12), 0x202022);
    bt.add('iron', box(0.46, 0.34, 0.05, 0, 1.78, 1.13), 0x3a3a3c);
    for (const [x, y] of [[-0.25, 2.62], [0.12, 2.7], [0.38, 2.5]]) bt.add('brass', lathe([[0.09, 0], [0.09, 0.05], [0, 0.05]], 14).rotateX(Math.PI / 2).translate(x, y, 1.12), 0xc9a45a);
    bt.add('iron', bar(P(-0.1, 2.35, 1.18), P(0.34, 2.45, 1.3), 0.016, 6), STEEL);
    return bt;
}

function tender(mats) {
    const bt = new Batch(mats);
    const rnd = seeded(33);
    const [z0, z1] = [3.0, 6.95];
    const L = z1 - z0;
    const zc = (z0 + z1) / 2;
    bt.add('paint', box(1.5, 0.5, L + 0.2, 0, 0.72, zc), 0x3a1f1b);
    bt.add('paint', box(2.6, 0.07, L + 0.3, 0, 1.2, zc), BLACK);
    // caixa-d'água com borda aberta para fora
    const prof = [[-1.22, 1.27], [1.22, 1.27], [1.22, 2.35], [1.38, 2.56], [1.33, 2.58], [1.16, 2.38], [-1.16, 2.38], [-1.33, 2.58], [-1.38, 2.56], [-1.22, 2.35]];
    bt.add('paint', shade(prism(prof, z0, z1), GREEN, (x, y) => 0.7 + 0.3 * smoothstep(1.2, 1.9, y)), 0xffffff);
    for (const s of [-1, 1]) {
        // filete vermelho e dourado do painel
        for (const [k, c] of [[0, 0xc9a45a], [0.04, RED]]) {
            const w = 0.014;
            for (const y of [1.42 + k, 2.2 - k]) bt.add('paint', box(0.012, w, L - 0.5 - 2 * k, s * 1.224, y, zc), c);
            for (const z of [z0 + 0.25 + k, z1 - 0.25 - k]) bt.add('paint', box(0.012, 0.78 - 2 * k, w, s * 1.224, 1.42 + k, z), c);
        }
        for (const z of [3.65, 4.98, 6.3]) {
            bt.add('iron', rbox(0.1, 0.3, 0.3, s * 1.0, 0.36, z, 0.03), 0x3a3a3c);
            for (let i = 0; i < 4; i++) bt.add('iron', box(0.08, 0.035, 0.95 - i * 0.17, s * 1.0, 0.72 + i * 0.037, z), 0x4a4a4c);
        }
    }
    const coal = [];
    for (let i = 0; i < 260; i++) {
        const u = rnd() * 2 - 1;
        const v = rnd();
        const h = (1 - u * u) * 0.42 * (1 - Math.abs(v - 0.45));
        coal.push(new THREE.IcosahedronGeometry(0.07 + rnd() * 0.08, 0).scale(1, 0.75, 0.85).rotateY(rnd() * 6).rotateX(rnd() * 3).translate(u * 1.05, 2.4 + h, z0 + 0.15 + v * 2.9));
    }
    bt.add('iron', merge(coal), 0x1b1b1f);
    bt.add('paint', cyl(0.24, 0.24, 0.24, 0, 2.38, z1 - 0.45, 18), BLACK);
    bt.add('paint', box(2.6, 0.36, 0.1, 0, 0.84, z1 + 0.1), RED);
    buffers(bt, z1 + 0.15, 1);
    return bt;
}

const COACH = { l: 11.6, body: 9.9, w: 1.32, floor: 1.14 };
const WINDOWS = Array.from({ length: 8 }, (_, i) => -4.2 + i * 1.2);

/** Carro de madeira: caixa de tábuas envernizadas, janelas, lanternim, plataformas abertas, truques. */
function coach(mats, van) {
    const bt = new Batch(mats);
    const { l, body, w, floor } = COACH;
    const TEAK = van ? 0x7a5a44 : 0x9a6238;
    const h = body / 2;
    bt.add('paint', box(2.3, 0.26, l, 0, floor - 0.3, 0), 0x242426);
    bt.add('wood', box(2.6, 0.06, l, 0, floor - 0.05, 0), 0x6a5844, 1.4);
    for (const s of [-1, 1]) {
        const plank = (y0, y1, z0, z1, c = TEAK) => bt.add('wood', box(0.05, y1 - y0, z1 - z0, s * w, y0, (z0 + z1) / 2), c, 1.3);
        if (van) {
            plank(floor, 3.2, -h, h);
            for (const z of [-2.4, 2.4]) {
                bt.add('wood', box(0.06, 1.9, 1.7, s * (w + 0.05), floor + 0.04, z), 0x6a4c38, 1.3);
                bt.add('iron', box(0.03, 0.05, 3.4, s * (w + 0.09), 3.08, z), 0x2a2a2c);
            }
        } else {
            plank(floor, 1.96, -h, h);
            plank(2.82, 3.2, -h, h);
            const edges = [-h, ...WINDOWS.flatMap((z) => [z - 0.4, z + 0.4]), h];
            for (let i = 0; i < edges.length; i += 2) plank(1.96, 2.82, edges[i], edges[i + 1]);
            WINDOWS.forEach((z, i) => {
                bt.add('wood', box(0.09, 0.05, 0.92, s * (w + 0.02), 1.93, z), 0x7a4a28, 1);
                bt.add('wood', box(0.07, 0.04, 0.9, s * (w + 0.015), 2.82, z), 0x7a4a28, 1);
                // vidraça de guilhotina: aberta nas janelas com gente
                const y = OPEN(i) ? 2.42 : 1.98;
                const top = 2.82;
                bt.add('glass', box(0.012, top - y, 0.78, s * (w - 0.03), y, z), 0x2a3236);
                bt.add('wood', box(0.035, 0.045, 0.8, s * (w - 0.02), y - 0.02, z), 0xb98a58, 1);
            });
            bt.add('paint', box(0.012, 0.03, body, s * (w + 0.027), 1.84, 0), 0xd8b868);
            bt.add('paint', box(0.012, 0.03, body, s * (w + 0.027), 2.93, 0), 0xd8b868);
        }
        for (let z = -h; z <= h + 0.01; z += body / 8) bt.add('wood', box(0.03, 0.8, 0.05, s * (w + 0.03), floor + 0.02, z), 0x7a4a28, 1);
        // tirantes de reforço sob o estrado
        bt.add('iron', bar(P(s * 1.05, floor - 0.3, -3.4), P(s * 1.05, 0.5, -1.2), 0.022, 6), 0x2a2a2c);
        bt.add('iron', bar(P(s * 1.05, 0.5, -1.2), P(s * 1.05, 0.5, 1.2), 0.022, 6), 0x2a2a2c);
        bt.add('iron', bar(P(s * 1.05, floor - 0.3, 3.4), P(s * 1.05, 0.5, 1.2), 0.022, 6), 0x2a2a2c);
        for (const z of [-3.95, 3.95]) {
            bt.add('iron', box(0.09, 0.2, 2.1, s * 1.02, 0.5, z), 0x343436);
            for (const d of [-0.85, 0.85]) bt.add('iron', rbox(0.13, 0.3, 0.26, s * 1.03, 0.36, z + d, 0.03), 0x2c2c2e);
            for (let i = 0; i < 4; i++) bt.add('iron', box(0.08, 0.04, 0.9 - i * 0.16, s * 1.03, 0.7 + i * 0.042, z), 0x4a4a4c);
        }
        // plataformas: guarda-corpo, pega-mão, estribos
        for (const d of [-1, 1]) {
            const e = d * (l / 2);
            bt.add('iron', bar(P(s * 1.24, floor, e), P(s * 1.24, 3.22, e), 0.022, 6), 0x26282a);
            bt.add('iron', bar(P(s * 0.42, floor + 0.95, e), P(s * 1.24, floor + 0.95, e), 0.02, 6), 0x26282a);
            for (let i = 0; i < 6; i++) bt.add('iron', bar(P(s * (0.42 + i * 0.16), floor, e), P(s * (0.42 + i * 0.16), floor + 0.95, e), 0.011, 5), 0x26282a);
            for (let i = 0; i < 2; i++) bt.add('wood', box(0.3, 0.04, 0.62, s * (1.18 + i * 0.12), floor - 0.38 - i * 0.32, d * (h + 0.42)), 0x5a4a3a, 1);
        }
    }
    for (const d of [-1, 1]) {
        bt.add('wood', box(2.62, 3.24 - floor, 0.05, 0, floor, d * h), TEAK, 1.3);
        bt.add('wood', box(0.72, 1.92, 0.04, 0, floor + 0.02, d * (h + 0.035)), 0x6e4226, 1.2);
        bt.add('glass', box(0.46, 0.7, 0.02, 0, floor + 1.02, d * (h + 0.06)), 0x2a3236);
        buffers(bt, d * (l / 2), d);
    }
    // miolo escuro: divisória no eixo e bancos, para a janela aberta não atravessar o carro
    bt.add('woodDark', box(0.04, 2, body - 0.1, 0, floor, 0), 0x3a2a1e, 1.4);
    // teto abaulado e lanternim
    const vault = (half, rise, y, len, lip) => {
        const pts = [];
        for (let i = 0; i <= 12; i++) { const u = (i / 12) * 2 - 1; pts.push([u * half, y + rise * (1 - u * u)]); }
        for (let i = 12; i >= 0; i--) { const u = (i / 12) * 2 - 1; pts.push([u * (half - 0.02), y - lip + rise * (1 - u * u)]); }
        return prism(pts, -len / 2, len / 2);
    };
    bt.add('zinc', vault(1.46, 0.34, 3.2, l + 0.1, 0.05), 0xc4bfb2, 1);
    if (!van) {
        bt.add('wood', box(1.3, 0.36, body - 0.8, 0, 3.42, 0), 0x8a5632, 1.3);
        for (const s of [-1, 1]) for (const z of WINDOWS) bt.add('glass', box(0.02, 0.17, 0.72, s * 0.655, 3.55, z), 0x4a565a);
        bt.add('zinc', vault(0.78, 0.13, 3.77, body - 0.5, 0.04), 0xc4bfb2, 1);
        for (const z of [-3, 0, 3]) bt.add('iron', lathe([[0.07, 0], [0.07, 0.12], [0.13, 0.16], [0.1, 0.22], [0, 0.24]], 10, 0, 3.88, z), 0x3a3a3c);
    }
    return bt;
}
const OPEN = (i) => i % 3 !== 1;

export function createRail(ctx) {
    const { scene, mats, tier, quality, smoke, crowd } = ctx;
    const low = tier === 'low';
    const rnd = seeded(1867);

    // ---------- via permanente ----------
    const way = new Batch(mats);
    const profile = [[-0.07, -0.13], [0.07, -0.13], [0.07, -0.115], [0.012, -0.1], [0.012, -0.025], [0.035, -0.012], [0.035, 0.022], [0.024, 0.03], [-0.024, 0.03], [-0.035, 0.022], [-0.035, -0.012], [-0.012, -0.025], [-0.012, -0.1], [-0.07, -0.115]];
    for (const cx of [X, SIDING]) for (const s of [-0.8, 0.8]) {
        way.add('iron', run(profile, -452, 505).translate(cx + s, Y, 0), 0x948c80);
        way.add('iron', run([[-0.035, -0.006], [0.035, -0.006], [0.035, 0.006], [-0.035, 0.006]], -452, YARD.z0).translate(cx + s + (s < 0 ? 0.075 : -0.075), Y, 0), 0x17140f);
    }
    const bed = new THREE.PlaneGeometry(YARD.x1 - YARD.x0 + 0.3, YARD.z1 - YARD.z0, 12, low ? 20 : 80).rotateX(-Math.PI / 2).translate((YARD.x0 + YARD.x1) / 2, Y - 0.14, (YARD.z0 + YARD.z1) / 2);
    const wheel = (x) => Math.min(Math.abs(Math.abs(x - X) - 0.8), Math.abs(Math.abs(x - SIDING) - 0.8));
    way.add('earth', shade(bed, 0x9a948a, (x, y, z) => (0.55 + 0.45 * smoothstep(0, 0.5, wheel(x))) * (0.85 + 0.3 * Math.sin(z * 0.7) * Math.sin(x * 3 + z))), 0xffffff, 1.6);
    scene.add(way.build(null, { name: 'via' }));
    const ties = [];
    for (let z = YARD.z0 + 0.4; z < YARD.z1; z += 0.76) for (const x of [X, SIDING]) ties.push({ x: x + (rnd() - 0.5) * 0.08, y: Y - 0.3, z, ry: (rnd() - 0.5) * 0.03 });
    const tie = new Batch(mats);
    tie.add('woodDark', box(2.5, 0.18, 0.25, 0, 0, 0), 0x8a7a68, 1.2);
    spread(tie, ties, scene, { name: 'dormente', cast: false });
    if (!low) {
        const pebble = new Batch(mats);
        pebble.add('paint', new THREE.IcosahedronGeometry(0.045, 0).scale(1.25, 0.7, 1), 0x3d3a35);
        const stones = [];
        for (let i = 0; i < (tier === 'high' ? 5200 : 2200); i++) stones.push({ x: YARD.x0 + rnd() * 8.4, y: Y - 0.13, z: YARD.z0 + rnd() ** 1.5 * 90, rx: rnd() * 6, ry: rnd() * 6, s: 0.6 + rnd() * 0.9 });
        spread(pebble, stones, scene, { name: 'brita', cast: false });
    }

    // ---------- trem ----------
    const train = new THREE.Group();
    train.name = 'trem';
    train.position.set(X, Y + 0.03, 262);
    scene.add(train);
    train.add(locomotive(mats).build(null, { name: 'loco' }), tender(mats).build(null, { name: 'tender' }));
    const GAP = COACH.l + 0.9;
    const first = 7.1 + 0.9 + COACH.l / 2;
    const cars = Array.from({ length: 5 }, (_, i) => first + i * GAP);
    spread(coach(mats, true), [{ x: 0, z: cars[0] }], train, { name: 'bagageiro' });
    spread(coach(mats, false), cars.slice(1).map((z) => ({ x: 0, z })), train, { name: 'carro' });

    const big = DRIVERS;
    const small = [-4.42, 3.65, 4.98, 6.3, ...cars.flatMap((z) => [-3.95, 3.95].flatMap((d) => [z + d - 0.85, z + d + 0.85]))];
    const drivers = spread(wheelset(mats, RW, 15, 0x3f2a22, true), big.map((z) => ({ x: 0, z })), train, { name: 'motriz', dynamic: true });
    const idle = spread(wheelset(mats, RB, 9, 0x232426, false), small.map((z) => ({ x: 0, z })), train, { name: 'rodeiro', dynamic: true });

    const side = new Batch(mats);
    side.add('iron', rbox(0.05, 0.11, 3.3, 0, -0.055, 0, 0.015), STEEL);
    for (const z of DRIVERS) side.add('iron', cyl(0.1, 0.1, 0.1, 0, -0.05, 0, 16).rotateZ(Math.PI / 2).translate(0, 0, z - MAIN), 0xc4c6c8);
    const coupling = spread(side, [{ x: 0, z: 0 }, { x: 0, z: 0 }], train, { name: 'biela', dynamic: true });
    const mainRod = new Batch(mats);
    mainRod.add('iron', bar(P(0, 0, 0), P(0, 0, -ROD), 0.05, 8, 0.036), 0xc4c6c8);
    for (const z of [0, -ROD]) mainRod.add('iron', cyl(z ? 0.075 : 0.11, z ? 0.075 : 0.11, 0.1, 0, -0.05, 0, 16).rotateZ(Math.PI / 2).translate(0, 0, z), 0xc4c6c8);
    const motion = spread(mainRod, [{ x: 0, z: 0 }, { x: 0, z: 0 }], train, { name: 'biela-motriz', dynamic: true });
    const slide = new Batch(mats);
    slide.add('iron', rbox(0.14, 0.22, 0.24, 0, -0.11, 0, 0.02), 0xc4c6c8);
    slide.add('iron', bar(P(0, 0, 0), P(0, 0, -0.95), 0.028, 10), 0xd8dadc);
    const piston = spread(slide, [{ x: 0, z: 0 }, { x: 0, z: 0 }], train, { name: 'cruzeta', dynamic: true });

    // ---------- maquinista, foguista e passageiros ----------
    const aboard = [];
    const ride = (type, clip, x, y, z, yaw, hail) => {
        const k = 0.8 + rnd() * 0.4;
        const wave = hail && (rnd() < 0.6 ? 'wave' : 'wave2');
        const who = crowd.add(type, wave ? [clip, wave] : [clip], { scale: 0.95 + rnd() * 0.06, tint: [0, 1, 2].map(() => new THREE.Color(k, k, k)) });
        Object.assign(who, { x, y, z, yaw, parent: train.matrixWorld });
        aboard.push({ who, clip, wave, phase: rnd() * 30 });
    };
    ride('ba3', 'drive', -0.72, 1.5, 1.75, Math.PI);
    ride('ba5', 'wait1', 0.5, 1.5, 2.35, Math.PI * 0.8);
    const KIND = ['ge1', 'la1', 'bo1', 've1', 'ge2', 'la1', 'ba3', 'ge1'];
    cars.slice(1).forEach((zc, c) => WINDOWS.forEach((z, i) => {
        if (!OPEN(i) || (low && (i + c) % 2)) return;
        for (const s of [-1, 1]) {
            if (rnd() < 0.34) continue;
            const type = KIND[Math.floor(rnd() * KIND.length)];
            ride(type, idleOf(type, rnd), s * 0.82, COACH.floor, zc + z, (s * Math.PI) / 2 + (rnd() - 0.5) * 0.5, rnd() < 0.6);
        }
    }));

    // ---------- cinemática ----------
    const A = 0.22;
    const J = 2;
    const V = 3.5;
    const sJ = (A * J * J) / 6;
    const vJ = (A * J) / 2;
    const tV = J + (V - vJ) / A;
    const sV = sJ + vJ * (tV - J) + 0.5 * A * (tV - J) * (tV - J);
    const travel = (t) => {
        const u = Math.max(0, t - 150);
        if (u < J) return (A * u * u * u) / (6 * J);
        if (u < tV) return sJ + vJ * (u - J) + 0.5 * A * (u - J) * (u - J);
        return sV + V * (u - tV);
    };

    // ---------- fumaça e vapor ----------
    const at = (x, y, z) => (tb, t, out) => { out.set(X + x, Y + y, 262 - travel(tb) + z); };
    const beat = (tb) => 0.25 + 0.75 * Math.abs(Math.sin((travel(tb) / RW) * 2)) ** 1.5;
    smoke.add({ n: Math.round(quality.smoke * 0.85), life: 6, at: at(0, 4.3, -4.35), jet: [0, 2.6, 0], rise: 1.15, r0: 0.34, grow: 0.95, alpha: 0.72, tone: [0.56, 0.55, 0.54], thin: 0.75, seed: 61, gate: (tb) => (tb < 150 ? 0.22 : beat(tb)) });
    smoke.add({ n: Math.round(quality.smoke * 0.12), life: 3.4, at: at(0.32, 3.35, 0.7), jet: [0, 6, 0], rise: 1.2, r0: 0.09, grow: 1, alpha: 0.6, tone: [0.86, 0.86, 0.86], thin: 0.9, seed: 62, gate: (tb) => (tb > 148.4 && tb < 149.8 ? 1 : 0) });
    // purgadores dos cilindros abertos nos primeiros metros
    for (const s of [-1, 1]) smoke.add({ n: Math.round(quality.smoke * 0.16), life: 2.6, at: at(s * 1.25, 0.62, -4.7), jet: [s * 2.6, 0.2, -1.2], rise: 0.6, r0: 0.12, grow: 0.95, alpha: 0.5, tone: [0.86, 0.86, 0.86], thin: 0.9, seed: 64 + s, gate: (tb) => (tb > 150 && tb < 158 ? beat(tb) * (1 - smoothstep(156, 158, tb)) : 0) });

    const m = new THREE.Matrix4();
    const put = (list, i) => { for (const im of list) im.setMatrixAt(i, m); };
    return {
        train,
        update(t) {
            const s = travel(t);
            train.position.z = 262 - s;
            train.updateMatrixWorld(true);
            const th = s / RW;
            big.forEach((z, i) => { m.makeRotationX(-th).setPosition(0, RW, z); put(drivers, i); });
            small.forEach((z, i) => { m.makeRotationX(-s / RB + i).setPosition(0, RB, z); put(idle, i); });
            [-1, 1].forEach((k, i) => {
                const a = th + (k < 0 ? 0 : Math.PI / 2);
                const py = Math.sin(a) * PIN;
                const pz = Math.cos(a) * PIN;
                m.makeTranslation(k * 0.98, RW + py, MAIN + pz);
                put(coupling, i);
                m.makeRotationX(Math.asin((0.02 - py) / ROD)).setPosition(k * 1.12, RW + py, MAIN + pz);
                put(motion, i);
                m.makeTranslation(k * 1.12, RW + 0.02, MAIN + pz - Math.sqrt(ROD * ROD - (py - 0.02) ** 2));
                put(piston, i);
            });
            for (const im of [...drivers, ...idle, ...coupling, ...motion, ...piston]) im.instanceMatrix.needsUpdate = true;
            for (const { who, clip, wave, phase } of aboard) {
                const k = wave ? smoothstep(149.5 + (phase % 4), 150.1 + (phase % 4), t) : 0;
                if (clip !== 'drive') glance(who, t, phase, null, 0.5);
                who.clip = k >= 1 ? wave : clip;
                who.time = t + phase;
                who.clipB = k > 0 && k < 1 ? wave : null;
                who.timeB = t + phase;
                who.mix = k;
            }
        }
    };
}
