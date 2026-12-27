/**
 * Museu de Pesca (1908), na Ponta da Praia: bloco da frente, jardim e muro.
 *
 * MEDIDA
 *   - Pegada e giro do bloco (61,3 × 16 m): mapa (orla-real.js).
 *   - Desenho da frente, por foto frontal e foto aérea: corpo central saliente com três portas,
 *     sacada, frontão e balaustrada; alas com oito vãos por andar; pavilhões chanfrados nas
 *     pontas; platibanda dentada; venezianas de madeira; escada de granito e rampa.
 *
 * ESTIMATIVA
 *   - Alturas pela proporção da foto (porta central de 2 m); laterais e fundos.
 *   - Traçado dos canteiros e lugar das palmeiras, lidos da foto aérea em perspectiva.
 */
import * as THREE from 'three';
import { applyWorldUV } from '../../shared/gfx/core.js';
import { ZONES, warpZ, S0 } from './config.js';
import { surf, steel, lit } from './batch.js';
import { S } from './ground.js';
import { P } from './props.js';
import { plant } from './flora.js';
import { prepareGarden } from './garden.js';
import { Y as GROUND, DARK, bronze, stone, dressed, boxGeo, building, hipRoofGeo, place } from './masonry.js';

/** Bloco da frente no mapa: [s, n, largura, fundo, rot], prédio em REAL.buildings. */
const MUSEU = [6163.4, -40.9, 61.3, 16, 0.004];
export const MUSEU_X = MUSEU[0] - S0;

const CREAM = 0xfff3cc;
const TRIM = 0xf7e6ae;
const WOOD = 0x8a4a28;
const VOID = 0x17191c;

// alturas (m) e planos da frente (z local; a pegada vai de −8 a 8)
const BASE = 1.3;
const STRING = 5.95;
const TOP = 10.4;
const WING = 5.2;
const CORE = 6.8;
const PAV = 8;

const v2 = ([x, y]) => new THREE.Vector2(x, y);
/** Contorno de um vão com verga em arco abatido ou pleno: centro x, largura, peitoril, nascença, flecha. */
function opening([x, w, sill, spring, rise], grow = 0, n = 14) {
    const r = w / 2 + grow;
    const pts = [[x - r, sill]];
    for (let k = 0; k <= n; k++) {
        const a = Math.PI * (1 - k / n);
        pts.push([x + Math.cos(a) * r, spring + Math.sin(a) * (rise + grow)]);
    }
    pts.push([x + r, sill]);
    return pts;
}

/** Veneziana de madeira, uma folha. */
function drawLeaf(g, w, h) {
    g.fillStyle = '#7c4022';
    g.fillRect(0, 0, w, h);
    for (const [y0, y1] of [[0.04, 0.47], [0.52, 0.96]]) {
        for (let y = h * y0; y < h * y1; y += 5) {
            g.fillStyle = '#a65c33';
            g.fillRect(w * 0.12, y, w * 0.76, 2.6);
            g.fillStyle = '#4a2413';
            g.fillRect(w * 0.12, y + 3.2, w * 0.76, 1.8);
        }
    }
}

export function museuPesca(site) {
    const { ground, batch, quality } = site;
    const rich = quality.id !== 'low';
    const b = building(MUSEU, 8, -8, 1, 1, 0);
    const walls = [];
    const trims = [];
    const parts = [];
    const m4 = new THREE.Matrix4();
    const local = (x, z, ry) => m4.makeRotationY(ry).setPosition(x, 0, z).clone();
    const trim = (g) => trims.push(applyWorldUV(g, 3));
    const slab = (w, h, d, x, y, z, m) => {
        const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
        if (m) g.applyMatrix4(m);
        trim(g);
    };
    const extrude = (shape, depth, z) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, z);

    /** Balaustrada reta entre dois pontos no mesmo plano. */
    const balusters = (list, w, h, x, y, z, m = null, color = CREAM) => {
        const add = (g) => list.push(m ? g.applyMatrix4(m) : g);
        add(P.box(w, 0.14, 0.26, x, y + 0.07, z, color));
        add(P.box(w, 0.13, 0.28, x, y + h - 0.065, z, color));
        const n = Math.max(1, Math.round(w / 0.3));
        for (let k = 0; k < n; k++) {
            const px = x - w / 2 + w * (k + 0.5) / n;
            const hh = h - 0.27;
            if (!rich) { add(P.box(0.13, hh, 0.13, px, y + h / 2, z, color)); continue; }
            const g = new THREE.LatheGeometry([[0.06, 0], [0.085, hh * 0.18], [0.09, hh * 0.32], [0.045, hh * 0.62], [0.05, hh * 0.86], [0.075, hh]].map(v2), 8);
            add(P.geo(g.translate(px, y + 0.14, z), color));
        }
    };

    /**
     * Trecho de fachada com os vãos vazados na parede: vidro 24 cm para dentro, caixilho,
     * bandeira em leque e venezianas. `leaves`: 'flat' (abertas contra a parede), 'open'
     * (em ângulo) ou 'none'.
     */
    const face = (w, m, holes, top = TOP) => {
        const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, top], [-w / 2, top]].map(v2));
        for (const [hole] of holes) shape.holes.push(new THREE.Path(opening(hole).map(v2)));
        walls.push(applyWorldUV(extrude(shape, 0.36, -0.36).applyMatrix4(m), 3));
        const on = (g) => parts.push(g.applyMatrix4(m));
        for (const [hole, { leaves = 'none', door = false, hood = true, turn = 0.5 } = {}] of holes) {
            const [x, hw, sill, spring, rise] = hole;
            const high = spring + rise;
            const hh = high - sill;
            on(lit(P.box(hw + 0.1, hh + 0.05, 0.04, x, sill + hh / 2, -0.32, VOID), 7, 0.1));
            const wood = (bw, bh, bx, by, bz = -0.24) => on(P.box(bw, bh, 0.07, bx, by, bz, WOOD));
            wood(hw, 0.09, x, spring);
            for (const s of [-1, 1]) wood(0.08, spring - sill, x + s * (hw / 2 - 0.04), (sill + spring) / 2);
            // bandeira em leque
            for (const a of [0.7, 1.57, 2.44]) {
                on(P.tube([[x, spring, -0.24], [x + Math.cos(a) * hw * 0.24, spring + Math.sin(a) * rise * 0.5, -0.24], [x + Math.cos(a) * hw * 0.48, spring + Math.sin(a) * rise * 0.96, -0.24]], 0.022, WOOD, 4));
            }
            if (door) {
                // folhas almofadadas abertas para dentro
                for (const s of [-1, 1]) on(place(P.box(hw * 0.42, spring - sill, 0.07, 0, 0, 0, WOOD), x + s * hw * 0.42, (sill + spring) / 2, -0.3, s * 1.15));
            } else {
                wood(0.06, spring - sill, x, (sill + spring) / 2);
                wood(hw, 0.05, x, sill + (spring - sill) * 0.55);
                slab(hw + 0.36, 0.13, 0.24, x, sill - 0.06, 0.06, m);
            }
            if (leaves !== 'none') {
                const lw = hw * 0.5;
                for (const s of [-1, 1]) {
                    const ry = leaves === 'flat' ? s * 0.12 : s * turn;
                    const leaf = batch.sign(48, 128, lw, spring - sill, drawLeaf, { key: 'pesca-veneziana', rough: 0.62 });
                    const px = x + s * (hw / 2 + Math.cos(ry) * lw / 2);
                    const pz = 0.06 + Math.abs(Math.sin(ry)) * lw / 2;
                    on(place(P.box(lw, spring - sill, 0.045, 0, 0, 0, WOOD), px, (sill + spring) / 2, pz, -ry));
                    on(place(leaf, px + Math.sin(-ry) * 0.026, (sill + spring) / 2, pz + 0.026, -ry));
                }
            }
            if (hood) {
                const s = new THREE.Shape([...opening([x, hw, spring - 0.25, spring, rise], 0.2), ...opening([x, hw, spring - 0.25, spring, rise], 0.08).reverse()].map(v2));
                trim(extrude(s, 0.07, 0).applyMatrix4(m));
            }
        }
        // embasamento, frisos e cornija que acompanham o trecho
        slab(w + 0.06, BASE, 0.14, 0, BASE / 2, 0.05, m);
        slab(w + 0.12, 0.14, 0.24, 0, BASE, 0.08, m);
        if (top === TOP) {
            slab(w + 0.12, 0.26, 0.2, 0, STRING, 0.06, m);
            slab(w + 0.12, 0.1, 0.3, 0, STRING + 0.17, 0.09, m);
            slab(w + 0.1, 0.3, 0.16, 0, TOP - 0.75, 0.04, m);
            slab(w + 0.3, 0.16, 0.5, 0, TOP - 0.1, 0.16, m);
            slab(w + 0.4, 0.14, 0.7, 0, TOP + 0.04, 0.2, m);
            // platibanda dentada: um dente a cada 52 cm, capeado de telha
            slab(w, 0.5, 0.26, 0, TOP + 0.34, 0.1, m);
            const n = Math.round(w / 0.52);
            for (let k = 0; k < n; k++) slab(0.34, 0.26, 0.28, -w / 2 + w * (k + 0.5) / n, TOP + 0.7, 0.1, m);
        }
        // respiros do porão
        for (const [hole, opt] of holes) if (!opt.door && hole[2] < 3) on(P.box(0.7, 0.3, 0.05, hole[0], 0.62, 0.13, VOID));
    };

    const low = (x, w = 1.12) => [x, w, 2.35, 4.15, w / 2];
    const up = (x, w = 1.12) => [x, w, 7, 8.95, 0.26];
    const OPEN = { leaves: 'open' };
    const FLAT = { leaves: 'flat' };

    for (const s of [-1, 1]) {
        // ala: oito vãos a cada 2 m
        const holes = [];
        for (let k = 0; k < 8; k++) {
            const x = -7 + k * 2;
            holes.push([low(x), { ...OPEN, turn: 0.7 + ((k * 5 + (s > 0 ? 2 : 0)) % 4) * 0.16 }], [up(x, 1.06), { ...FLAT, hood: false }]);
        }
        face(16.5, local(s * 13.35, WING, 0), holes);
        // pavilhão chanfrado da ponta
        const pair = [[low(-1.45, 1.3), OPEN], [low(1.45, 1.3), OPEN]];
        const loggia = [-2.2, -0.74, 0.74, 2.2].map((x) => [up(x, 0.82), { ...FLAT, hood: true }]);
        face(5.9, local(s * 26.35, PAV, 0), [...pair, ...loggia]);
        const chamfer = (x0, z0, x1, z1) => {
            const w = Math.hypot(x1 - x0, z1 - z0);
            const ry = Math.atan2(-(z1 - z0), x1 - x0);
            face(w, local((x0 + x1) / 2, (z0 + z1) / 2, ry), [[low(0, 1.05), OPEN], [up(-0.55, 0.72), {}], [up(0.55, 0.72), {}]]);
        };
        if (s > 0) {
            chamfer(21.6, WING, 23.4, PAV);
            chamfer(29.3, PAV, 30.65, 5.6);
        } else {
            chamfer(-30.65, 5.6, -29.3, PAV);
            chamfer(-23.4, PAV, -21.6, WING);
        }
        const side = [];
        for (const z of [-5.2, -2.6, 0, 2.6, 5.2]) side.push([low(z), OPEN], [up(z), FLAT]);
        face(13.6, local(s * 30.65, -1.2, s * Math.PI / 2), side);
        // retorno do corpo central
        face(CORE - WING, local(s * 5.1, (CORE + WING) / 2, s * Math.PI / 2), []);
    }
    const back = [];
    for (let k = -9; k <= 9; k++) back.push([low(k * 3.2), {}], [up(k * 3.2), {}]);
    face(61.3, local(0, -8, Math.PI), back);

    // ----- corpo central: três portas, sacada e janelas com arquivolta -----
    face(10.2, local(0, CORE, 0), [
        [[-2.95, 1.3, BASE, 4.1, 0.65], { door: true, hood: false }], [[0, 2.05, BASE, 4.1, 0.72], { door: true, hood: false }], [[2.95, 1.3, BASE, 4.1, 0.65], { door: true, hood: false }],
        [[-2.95, 1.2, 7, 9, 0.24], { ...FLAT, hood: false }], [[-0.56, 0.82, 7, 8.9, 0.41], { hood: false }], [[0.56, 0.82, 7, 8.9, 0.41], { hood: false }], [[2.95, 1.2, 7, 9, 0.24], { ...FLAT, hood: false }]
    ]);
    const F = local(0, CORE, 0);
    const hood = (x, w, spring, rise, t, d) => {
        const s = new THREE.Shape([...opening([x, w, spring, spring, rise], t), ...opening([x, w, spring, spring, rise]).reverse()].map(v2));
        trim(extrude(s, d, 0).applyMatrix4(F));
    };
    for (const x of [-2.95, 2.95]) hood(x, 2.2, 4.25, 0.98, 0.14, 0.12);
    hood(0, 2.9, 4.25, 1.05, 0.14, 0.12);
    for (const x of [-4.2, -1.62, 1.62, 4.2]) slab(0.42, 0.14, 0.14, x, 4.2, 0.06, F);
    // moldura das janelas laterais e arco grande sobre o par central
    for (const x of [-2.95, 2.95]) {
        slab(2.1, 0.24, 0.14, x, 9.42, 0.06, F);
        for (const s of [-1, 1]) slab(0.3, 0.5, 0.12, x + s * 0.9, 9.2, 0.05, F);
        slab(0.36, 0.4, 0.2, x, 9.5, 0.08, F);
    }
    hood(0, 3.0, 8.75, 1.5, 0.2, 0.22);
    hood(0, 2.4, 8.75, 1.2, 0.09, 0.12);
    slab(0.42, 0.62, 0.36, 0, 10.32, 0.14, F);
    for (const s of [-1, 1]) {
        slab(0.44, 0.34, 0.3, s * 1.6, 8.62, 0.12, F);
        trim(new THREE.SphereGeometry(0.17, 10, 6).translate(s * 1.6, 8.36, CORE + 0.14));
    }
    trim(new THREE.TorusGeometry(0.24, 0.05, 6, 18).translate(0, 9.72, CORE + 0.04));
    slab(0.16, 2.2, 0.12, 0, 8.0, 0.02, F);
    // sacada sobre três mísulas
    slab(8.3, 0.22, 1.05, 0, 6.42, 0.5, F);
    slab(8.0, 0.16, 0.85, 0, 6.24, 0.4, F);
    for (const x of [-3, 0, 3]) {
        slab(0.42, 0.62, 0.7, x, 5.86, 0.34, F);
        trim(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 12).rotateZ(Math.PI / 2).translate(x, 5.58, CORE + 0.2));
    }
    balusters(parts, 7.1, 0.86, 0, 6.52, CORE + 0.88);
    for (const x of [-3.85, 3.85]) {
        parts.push(P.box(0.62, 0.98, 0.36, x, 7.01, CORE + 0.86, CREAM), P.box(0.62, 0.9, 0.34, x, 6.97, CORE + 0.4, CREAM));
        parts.push(P.sphere(0.13, x, 7.05, CORE + 1.05, TRIM, 1, 1, 0.4));
    }
    // ático: balaustrada, painel e frontão triangular com brasão
    slab(10.9, 0.2, 0.95, 0, TOP + 0.5, 0.2, F);
    slab(10.6, 0.5, 0.5, 0, TOP + 0.3, 0.05, F);
    for (const s of [-1, 1]) {
        balusters(parts, 2.55, 0.95, s * 3.4, TOP + 0.6, CORE + 0.1);
        slab(0.46, 1.15, 0.46, s * 4.95, TOP + 1.17, 0.1, F);
        slab(0.6, 0.12, 0.6, s * 4.95, TOP + 1.78, 0.1, F);
        trim(new THREE.SphereGeometry(0.2, 10, 7).translate(s * 4.95, TOP + 2.0, CORE + 0.1));
        griffin(parts, s * 2.75, TOP + 1.62, CORE + 0.1, s);
    }
    walls.push(applyWorldUV(new THREE.BoxGeometry(4.0, 2.3, 0.9).translate(0, TOP + 1.7, CORE - 0.1), 3));
    slab(3.2, 0.9, 0.08, 0, TOP + 1.85, 0.36, F);
    slab(4.5, 0.18, 1.2, 0, TOP + 2.92, -0.08, F);
    {
        const tri = (k, d, z) => extrude(new THREE.Shape([[-2.25 * k, 0], [2.25 * k, 0], [0, 1.15 * k]].map(v2)), d, z).translate(0, TOP + 3.0, CORE);
        trim(tri(1, 1.1, -0.65));
        walls.push(applyWorldUV(tri(0.78, 0.04, 0.45).translate(0, 0.06, 0), 3));
        trim(new THREE.SphereGeometry(0.24, 12, 8).scale(1, 1.15, 0.35).translate(0, TOP + 3.42, CORE + 0.52));
        for (const s of [-1, 1]) for (const [dx, r] of [[0.42, 0.13], [0.72, 0.09]]) trim(new THREE.TorusGeometry(r, 0.035, 5, 12).translate(s * dx, TOP + 3.28, CORE + 0.5));
    }

    // ----- cobertura de telha atrás da platibanda -----
    ground.add([
        b.ground(hipRoofGeo(60.4, 13, 2.7, 0, TOP + 0.35, -1.4, 0)),
        b.ground(hipRoofGeo(8.6, 14.6, 2.2, -26.3, TOP + 0.35, 0, 0)), b.ground(hipRoofGeo(8.6, 14.6, 2.2, 26.3, TOP + 0.35, 0, 0)),
        b.ground(hipRoofGeo(5, 7, 1.9, 0, TOP + 1.4, 3, 0))
    ], S.tile, 0xe3b597, true);

    // ----- escadaria de granito com guarda-corpo, e rampa a leste -----
    const GRANITE = 0x9aa1a8;
    const steps = 8;
    for (let k = 0; k < steps; k++) {
        const y = BASE - k * BASE / steps;
        parts.push(stone(P.box(9 + k * 0.16, y, 0.34, 0, y / 2, CORE + 1.35 + k * 0.32, GRANITE), 1, 0.45));
    }
    parts.push(stone(P.box(9, BASE, 1.3, 0, BASE / 2, CORE + 0.55, GRANITE), 1, 0.45));
    const rail = (pts, h = 0.95) => {
        for (const y of [h, h * 0.55]) parts.push(steel(P.tube(pts.map(([x, py, z]) => [x, py + y, z]), 0.028, 0xc9cdcf, 6)));
        for (const [x, y, z] of pts) parts.push(steel(P.cyl(0.028, 0.028, h, x, y + h / 2, z, 0xc9cdcf, 6)));
    };
    for (const s of [-1, 1]) {
        const cheek = new THREE.Shape([[0, 0], [3.1, 0], [3.1, 0.3], [2.6, 0.38], [0, BASE + 0.12]].map(v2));
        const g = extrude(cheek, 0.34, -0.17).rotateY(-Math.PI / 2).translate(s * 5.0, 0, CORE + 1.1);
        parts.push(stone(P.geo(g, GRANITE), 1, 0.45));
        parts.push(stone(P.cyl(0.36, 0.4, 0.34, s * 5.0, 0.17, CORE + 4.2, GRANITE, 16), 1, 0.45));
        for (const x of [s * 1.55, s * 4.72]) rail([[x, BASE, CORE + 1.1], [x, BASE * 0.5, CORE + 2.4], [x, 0.1, CORE + 3.7]]);
    }
    {
        const ramp = new THREE.Shape([[0, BASE - 0.22], [0, BASE], [12.4, 0.06], [12.4, 0], [10.4, 0]].map(v2));
        parts.push(stone(P.geo(extrude(ramp, 1.5, 0).translate(4.6, 0, CORE + 0.35), 0xb3aca0)));
        for (const x of [6.4, 8.6, 10.8]) parts.push(stone(P.box(0.24, BASE * (1 - (x - 4.6) / 12.4), 1.3, x, BASE * (1 - (x - 4.6) / 12.4) / 2 - 0.05, CORE + 1.1, 0xa9a296)));
        for (const z of [CORE + 0.42, CORE + 1.78]) rail([0, 1, 2, 3, 4, 5].map((k) => [4.8 + k * 2.4, BASE * (1 - (0.2 + k * 2.4) / 12.4), z]));
    }

    ground.add(walls.map((g) => b.ground(g)), S.wall, CREAM, true);
    ground.add(trims.map((g) => b.ground(g)), S.wall, TRIM, true);
    batch.add(dressed(parts, 0.6), b.m, { real: true });
    garden(site, b.yard, balusters);

    const c = b.yard.point(0, -8);
    site.blockers.push({ x0: c.x - 31.5, x1: c.x + 31.5, z0: c.z - 8.6, z1: c.z + 10.5 });
}

/** Grifo de bronze deitado sobre a balaustrada, voltado para o frontão. */
function griffin(parts, x, y, z, s) {
    const T = (pts, r) => parts.push(bronze(P.tube(pts.map(([a, b]) => [x + s * a, y + b, z]), r, 0x5c6152, 7)));
    T([[1.5, 0.1], [0.9, 0.2], [0.3, 0.26], [-0.2, 0.34], [-0.5, 0.62]], 0.15);
    T([[1.5, 0.1], [1.9, 0.04], [2.1, 0.2], [1.95, 0.32]], 0.06);
    T([[-0.1, 0.24], [-0.35, 0.05], [-0.62, 0.04]], 0.07);
    T([[0.8, 0.16], [0.62, 0.02], [0.4, 0.03]], 0.08);
    parts.push(bronze(P.sphere(0.17, x - s * 0.58, y + 0.72, z, 0x5c6152, 1.2, 1, 0.8)));
    parts.push(bronze(P.cyl(0.01, 0.07, 0.2, x - s * 0.8, y + 0.68, z, 0x5c6152, 6, 0, s * 1.9)));
    for (const dz of [-0.12, 0.12]) {
        const wing = new THREE.Shape([[0, 0], [0.28, 0.5], [0.85, 0.86], [0.8, 0.6], [1.0, 0.56], [0.8, 0.36], [0.9, 0.26], [0.5, 0.06]].map(v2));
        const g = new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
        if (s < 0) g.rotateY(Math.PI);
        parts.push(bronze(P.geo(g.rotateX(dz * 1.6).translate(x - s * 0.1, y + 0.32, z + dz), 0x666b5a)));
    }
}

/** Jardim da frente: pátio de asfalto, canteiros com guia caiada, palmeiras, muro e portão. */
function garden(site, f, balusters) {
    const { ground, batch } = site;
    const deep = warpZ(f.x, ZONES.cityWalk[0]) - f.z - 0.2;
    const k = deep / 18.5;
    ground.add(f.ground(boxGeo(66, 0.3, deep + 3, 0, -0.16, deep / 2 - 1.5, 3)), S.path, 0x9a9894);
    const beds = [
        [[8.2, 3.6], [15.5, 3.2], [19.4, 5.2], [18, 8.4], [12.5, 10.2], [8, 8.2]],
        [[7.5, 13.2], [13, 12.6], [19.8, 9.8], [22.6, 5], [27.5, 3.4], [31.4, 4.6], [31.4, 16.2], [7.5, 16.2]],
        [[-8.2, 3.6], [-15.5, 3.2], [-19.4, 5.2], [-18, 8.4], [-12.5, 10.2], [-8, 8.2]],
        [[-7.5, 13.2], [-13, 12.6], [-19.8, 9.8], [-22.6, 5], [-26, 3.6], [-28, 5], [-28, 16.2], [-7.5, 16.2]]
    ];
    const parts = [];
    const lawns = beds.map((pts) => {
        const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z * k)), true, 'centripetal', 0.5);
        const line = curve.getPoints(pts.length * 8);
        parts.push(P.geo(new THREE.TubeGeometry(curve, pts.length * 8, 0.085, 6, true).translate(0, 0.05, 0), 0xf0eee6));
        const g = new THREE.ShapeGeometry(new THREE.Shape(line.slice(0, -1).map((p) => new THREE.Vector2(p.x, -p.z)))).rotateX(-Math.PI / 2).translate(0, 0.07, 0);
        return f.ground(applyWorldUV(g, 3));
    });
    ground.add(lawns, S.grass, 0xffffff);

    // muro de balaústres com pilares a cada 5,3 m; portão entre x = 9,6 e 14,6
    const wz = deep - 0.35;
    const GATE = [9.6, 14.6];
    const pillar = (x, h = 1.75) => parts.push(P.box(0.52, h, 0.52, x, h / 2, wz, CREAM), P.box(0.68, 0.12, 0.68, x, h + 0.04, wz, TRIM), P.geo(new THREE.CylinderGeometry(0.02, 0.46, 0.22, 4).rotateY(Math.PI / 4).translate(x, h + 0.2, wz), CREAM));
    for (const [a, c] of [[-32.5, GATE[0]], [GATE[1], 32.5]]) {
        const n = Math.max(1, Math.round((c - a) / 5.3));
        const w = (c - a) / n;
        for (let i = 0; i < n; i++) {
            const x = a + w * (i + 0.5);
            parts.push(P.box(w - 0.5, 0.5, 0.36, x, 0.25, wz, CREAM));
            balusters(parts, w - 0.5, 0.98, x, 0.5, wz);
            if (a + w * i !== GATE[1]) pillar(a + w * i);
        }
        if (c !== GATE[0]) pillar(c);
    }
    for (const x of GATE) pillar(x, 2.5);
    const gate = [];
    for (let x = GATE[0] + 0.42; x < GATE[1] - 0.3; x += 0.14) gate.push(steel(P.cyl(0.014, 0.014, 1.95, x, 1.05, wz, DARK, 5)));
    for (const y of [0.16, 1.05, 1.9]) gate.push(steel(P.box(GATE[1] - GATE[0] - 0.5, 0.05, 0.05, (GATE[0] + GATE[1]) / 2, y, wz, DARK)));
    // guarita branca e placa do museu
    parts.push(P.box(1.5, 2.3, 1.5, -25.4, 1.15, deep * 0.62, 0xf1efe8), P.box(1.8, 0.14, 1.8, -25.4, 2.36, deep * 0.62, 0xe2dfd6));
    gate.push(lit(P.box(0.9, 0.9, 0.04, -25.4, 1.5, deep * 0.62 + 0.77, 0x2b3238), 7), lit(P.box(0.04, 0.9, 0.9, -24.63, 1.5, deep * 0.62, 0x2b3238), 7));
    gate.push(place(batch.sign(256, 128, 2.4, 1.2, (g, w, h) => {
        g.fillStyle = '#1d5c8e';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffffff';
        g.font = '700 34px Arial';
        g.fillText('MUSEU DE PESCA', w / 2, h * 0.42, w - 20);
        g.font = '500 17px Arial';
        g.fillText('Instituto de Pesca', w / 2, h * 0.74, w - 20);
    }, { key: 'pesca-placa' }), 19.5, 2.1, deep * 0.78 + 0.05));
    for (const x of [18.6, 20.4]) gate.push(steel(P.cyl(0.05, 0.05, 2.7, x, 1.35, deep * 0.78, 0x77808a, 8)));
    batch.add([...dressed(parts, 0.55), ...gate], f.m, { real: true });

    const kits = prepareGarden(site.quality);
    const put = (kind, list) => {
        const items = list.map(([x, z, scale], i) => {
            const p = f.point(x, z * k);
            return { x: p.x, y: GROUND, z: p.z, real: true, rot: i * 2.1, scale };
        });
        kits[kind].forEach((kit, v) => {
            const part = items.filter((_, i) => i % kits[kind].length === v);
            if (part.length) site.root.add(plant(kit, part));
        });
    };
    put('imperial', [[7.6, 15, 0.85], [17, 14.4, 0.9]]);
    put('coco', [[-20.6, 7.4, 0.62], [-16.4, 14.4, 0.7], [-14.6, 7.2, 0.48], [27, 13, 0.6]]);
    put('shrub', [[-10, 14.8, 0.8], [-22, 14.6, 0.8], [24, 14.9, 0.9], [29.6, 14.6, 0.8], [30, 6.4, 0.9]]);
}
