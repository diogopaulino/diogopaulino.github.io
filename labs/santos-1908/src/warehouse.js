/**
 * warehouse — armazéns de tijolo da Companhia Docas (P06), 62 × 22 m, parede de 7,6 m.
 *
 * Um modelo só, instanciado sete vezes. Origem no pé da fachada do cais: +x para dentro, z ao longo.
 * As paredes têm 0,55 m de espessura e vãos recortados de verdade, então portas e janelas ganham
 * sombra própria e o interior aparece pelos portões abertos. Oito vãos de 7,75 m por fachada:
 * portões nos vãos ±11,6 e ±27,1 m, janelas altas nos outros quatro.
 */
import * as THREE from 'three';
import { fbm2, smoothstep } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, box, cyl, bar, P } from './kit.js';
import { prism, archPath, wall, archTrim, shade, tube } from './shapes.js';

const W = LAYOUT.whX1 - LAYOUT.whX0;
const L = LAYOUT.whLen;
const H = 7.6;
const BAY = L / 8;
const EAVE = H + 0.5;
const RISE = 5.2;
const T = 0.55;
export const DOOR = { w: 4.2, h: 5, rise: 0.85, z: [-3.5 * BAY, -1.5 * BAY, 1.5 * BAY, 3.5 * BAY] };
const WINDOW = { w: 1.7, h: 2.5, y: 3.5, rise: 0.4, z: [-2.5 * BAY, -0.5 * BAY, 0.5 * BAY, 2.5 * BAY] };
const roofY = (x) => EAVE + RISE * (1 - Math.abs(x - W / 2) / (W / 2));

/** Leva uma peça do plano da fachada (u, v, saliência) para a parede do cais (−1) ou da rua (+1). */
const onSide = (g, side, z = 0) => (side < 0 ? g.rotateY(-Math.PI / 2).translate(0, 0, z) : g.rotateY(Math.PI / 2).translate(W, 0, z));
const onEnd = (g, s) => (s > 0 ? g : g.rotateY(Math.PI)).translate(W / 2, 0, (s * L) / 2);

/** Deixa a malha virada para cima (1) ou para baixo (−1), qualquer que seja a ordem dos vértices. */
function facing(g, up) {
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) * up < 0) {
        g.setIndex(Array.from(g.index.array).reverse());
        g.computeVertexNormals();
    }
    return g;
}

/** Moldura corrida: perfil [saliência, y], de cima para baixo, extrudado ao longo de z. */
function mould(profile, side, z0, z1) {
    const p = side < 0 ? profile.map(([o, y]) => [-o, y]) : profile.map(([o, y]) => [W + o, y]);
    const area = p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0);
    return prism(area < 0 ? p.reverse() : p, z0, z1);
}

/** Pano de telha com ondulação de telhado velho; v cresce da cumeeira ao beiral. */
function slope(side, detail) {
    const nz = detail ? 20 : 6;
    const ns = detail ? 5 : 2;
    const over = 0.95;
    const pos = [];
    const uv = [];
    const idx = [];
    const half = W / 2 + over;
    const len = Math.hypot(half, (RISE * half) / (W / 2));
    for (let i = 0; i <= ns; i++) {
        for (let k = 0; k <= nz; k++) {
            const s = i / ns;
            const z = (k / nz - 0.5) * (L - 0.7);
            const dip = (fbm2(z * 0.13 + side * 7, s * 2.2, 3, 0, 5) - 0.5) * 0.16 * (i === ns ? 0.4 : 1);
            pos.push(W / 2 + side * half * s, EAVE + RISE - RISE * (half / (W / 2)) * s + dip + 0.06, z);
            uv.push(z / 2, (len * s) / 2.04);
        }
    }
    for (let i = 0; i < ns; i++) {
        for (let k = 0; k < nz; k++) {
            const a = i * (nz + 1) + k;
            const b = a + nz + 1;
            if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b);
            else idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Luz que chega dentro do galpão: cai com a distância da fachada. */
export const indoor = (x) => 0.05 + 0.3 * Math.exp(-Math.max(0, Math.min(x, W - x)) / 3.2);

function walls(bt, detail) {
    const holes = () => [
        ...DOOR.z.map((u) => archPath(DOOR.w, DOOR.h, DOOR.rise, 8, u, 0.001)),
        ...WINDOW.z.map((u) => archPath(WINDOW.w, WINDOW.h, WINDOW.rise, 6, u, WINDOW.y))
    ];
    // sujeira: respingo no pé, sombra úmida sob a cornija; por dentro, penumbra
    const grime = (y) => 0.72 + 0.28 * smoothstep(0, 2.2, y) - 0.2 * smoothstep(H - 1.1, H, y);
    for (const side of [-1, 1]) {
        const g = wall([[-L / 2, 0], [L / 2, 0], [L / 2, H], [-L / 2, H]], holes(), T).translate(0, 0, -T);
        onSide(g, side);
        shade(g, 0xffffff, (x, y) => {
            const inside = side < 0 ? x > T - 0.01 : x < W - T + 0.01;
            return inside ? 0.16 : grime(y);
        });
        bt.add('brick', g, 0xffffff, 2);
    }
    for (const s of [-1, 1]) {
        const top = EAVE + 0.55;
        const g = wall([[-W / 2, 0], [W / 2, 0], [W / 2, top], [W / 2 - 0.9, top], [0, EAVE + RISE + 0.55], [-W / 2 + 0.9, top], [-W / 2, top]], [
            archPath(DOOR.w, DOOR.h, DOOR.rise, 8, 0, 0.001),
            archPath(WINDOW.w, WINDOW.h, WINDOW.rise, 6, -6.4, WINDOW.y), archPath(WINDOW.w, WINDOW.h, WINDOW.rise, 6, 6.4, WINDOW.y),
            new THREE.Path().absarc(0, 10.3, 0.85, 0, Math.PI * 2, true)
        ], T).translate(0, 0, -T);
        onEnd(g, s);
        shade(g, 0xffffff, (x, y, z) => (Math.abs(z) < L / 2 - T + 0.01 ? 0.12 : grime(Math.min(y, H - 1.2))));
        bt.add('brick', g, 0xffffff, 2);
    }
    // pilastras com base de granito e capitel de reboco
    const pil = (x, z, w, d) => {
        bt.add('brick', shade(box(w, H - 0.55, d, x, 0, z), 0xf6ece2, (a, y) => grime(y)), 0xffffff, 2);
        bt.add('ashlar', box(w + 0.14, 1, d + 0.14, x, 0, z), 0xd6cfc2, 2);
        bt.add('plaster', box(w + 0.12, 0.2, d + 0.12, x, H - 0.78, z), 0xd9cdb6, 3);
    };
    for (let i = 0; i <= 8; i++) {
        const z = -L / 2 + i * BAY + (i === 0 ? 0.4 : i === 8 ? -0.4 : 0);
        for (const side of [-1, 1]) pil(side < 0 ? -0.13 : W + 0.13, z, 0.36, 0.86);
    }
    for (const s of [-1, 1]) for (const x of [0.4, W / 2 - 3.6, W / 2 + 3.6, W - 0.4]) pil(x, s * (L / 2 + 0.13), 0.86, 0.36);
    // embasamento de granito, interrompido nos portões
    const cuts = DOOR.z.map((z) => [z - DOOR.w / 2 - 0.36, z + DOOR.w / 2 + 0.36]);
    let from = -L / 2;
    for (const [a, b] of [...cuts, [L / 2, 0]]) {
        for (const side of [-1, 1]) bt.add('ashlar', box(0.12, 0.92, a - from, side < 0 ? -0.06 : W + 0.06, 0, (a + from) / 2), 0xcfc8ba, 2);
        from = b;
    }
    for (const s of [-1, 1]) for (const k of [-1, 1]) bt.add('ashlar', box(W / 2 - 2.5, 0.92, 0.12, W / 2 + k * (W / 4 + 1.2), 0, s * (L / 2 + 0.06)), 0xcfc8ba, 2);
}

function openings(bt, detail) {
    const door = (place) => {
        bt.add('ashlar', place(archTrim(DOOR.w, DOOR.h, DOOR.rise, 0.36, 0.16, 8)), 0xe0d9cc, 2);
        bt.add('ashlar', place(prism([[-0.24, DOOR.h - 0.12], [0.24, DOOR.h - 0.12], [0.34, DOOR.h + 0.62], [-0.34, DOOR.h + 0.62]], 0, 0.26)), 0xe8e2d6, 2);
        bt.add('ashlar', place(box(DOOR.w + 0.5, 0.12, T + 0.45, 0, 0, -T / 2 + 0.2)), 0xb9b2a4, 2);
        for (const k of [-1, 1]) bt.add('iron', place(cyl(0.13, 0.09, 0.75, k * (DOOR.w / 2 - 0.02), 0.1, 0.16, 8)), 0x24262a);
    };
    const win = (place) => {
        bt.add('plaster', place(archTrim(WINDOW.w, WINDOW.h, WINDOW.rise, 0.2, 0.1, 6).translate(0, WINDOW.y, 0)), 0xe0d4bd, 3);
        bt.add('ashlar', place(box(WINDOW.w + 0.56, 0.16, 0.3, 0, WINDOW.y - 0.16, 0.06)), 0xd2cabc, 2);
        const w = WINDOW.w;
        const h = WINDOW.h;
        const z = -0.3;
        bt.add('glass', place(new THREE.ShapeGeometry(archPath(w, h, WINDOW.rise, 6, 0, WINDOW.y, new THREE.Shape()), 1).translate(0, 0, z)), 0x2a3638);
        const f = 0x4c5a4a;
        const t = 0.07;
        for (const x of [-w / 2 + t, w / 2 - t]) bt.add('paint', place(box(0.14, h - WINDOW.rise, 0.09, x, WINDOW.y, z)), f);
        bt.add('paint', place(box(w, 0.14, 0.09, 0, WINDOW.y, z)), f);
        bt.add('paint', place(box(w, 0.1, 0.09, 0, WINDOW.y + h * 0.56, z)), f);
        if (!detail) return;
        for (const x of [-w / 6, w / 6]) bt.add('paint', place(box(0.045, h - 0.12, 0.06, x, WINDOW.y, z)), f);
        for (const y of [0.2, 0.39, 0.76]) bt.add('paint', place(box(w, 0.045, 0.06, 0, WINDOW.y + h * y, z)), f);
        // grade de ferro
        for (let i = 1; i < 7; i++) bt.add('iron', place(cyl(0.013, 0.013, h - 0.1, -w / 2 + (i * w) / 7, WINDOW.y, -0.1, 4, true)), 0x2a2623);
    };
    for (const side of [-1, 1]) {
        for (const z of DOOR.z) door((g) => onSide(g, side, z));
        for (const z of WINDOW.z) win((g) => onSide(g, side, z));
    }
    for (const s of [-1, 1]) {
        door((g) => onEnd(g, s));
        for (const x of [-6.4, 6.4]) win((g) => onEnd(g.translate(x, 0, 0), s));
        // óculo com veneziana
        const ring = new THREE.TorusGeometry(0.95, 0.13, 6, 20).translate(0, 10.3, 0.03);
        bt.add('plaster', onEnd(ring, s), 0xe0d4bd);
        bt.add('paint', onEnd(new THREE.CircleGeometry(0.86, 18).translate(0, 10.3, -0.32), s), 0x15130f);
        for (let i = -3; i <= 3; i++) bt.add('paint', onEnd(box(2 * Math.sqrt(0.74 - (i * 0.22) ** 2), 0.05, 0.16, 0, 10.28 + i * 0.22, -0.2), s), 0x55604e);
    }
}

function roof(bt, detail) {
    for (const side of [-1, 1]) {
        bt.add('roof', slope(side, detail), 0xffffff);
        // cornija em degraus, corbelas de tijolo e calha
        bt.add('plaster', mould([[0, H + 0.5], [0.52, H + 0.5], [0.5, H + 0.34], [0.36, H + 0.3], [0.28, H + 0.12], [0.16, H + 0.06], [0.14, H - 0.12], [0, H - 0.12]], side, -L / 2, L / 2), 0xdccfb6, 3);
        if (detail) for (let z = -L / 2 + 0.6; z < L / 2 - 0.3; z += 0.52) bt.add('brick', box(0.2, 0.3, 0.24, side < 0 ? -0.09 : W + 0.09, H - 0.44, z), 0xe8dccf, 2);
        const ex = side < 0 ? -1.0 : W + 1.0;
        const ey = EAVE - (RISE * 0.95) / (W / 2) + 0.02;
        bt.add('zinc', prism([[-0.09, 0.07], [-0.07, -0.06], [0.07, -0.06], [0.09, 0.07]].map(([x, y]) => [ex + x, ey + y]), -L / 2 + 0.4, L / 2 - 0.4, false), 0x9aa09e, 2);
        // forro do beiral e pontas dos caibros
        bt.add('wood', box(0.92, 0.03, L - 1, side < 0 ? -0.5 : W + 0.5, ey - 0.02, 0), 0x6e6250, 1.8);
        if (detail) for (let z = -L / 2 + 0.8; z < L / 2 - 0.5; z += 1.03) bt.add('wood', box(0.92, 0.12, 0.08, side < 0 ? -0.46 : W + 0.46, ey - 0.13, z), 0x5e5444, 1.8);
        // condutores de água
        for (const i of [0, 2, 4, 6, 8]) {
            const z = -L / 2 + i * BAY + (i === 8 ? -1.1 : 0.7);
            const x = side < 0 ? -0.12 : W + 0.12;
            bt.add('iron', tube([[ex, ey - 0.05, z, 0.055], [ex, ey - 0.3, z, 0.055], [x, H - 0.95, z, 0.055], [x, H - 1.3, z, 0.055], [x, 0.25, z, 0.055], [x + (side < 0 ? -0.18 : 0.18), 0.12, z, 0.055]], detail ? 7 : 4), 0x6c6a60);
            for (const y of [1.6, 3.6, 5.4]) bt.add('iron', box(0.14, 0.05, 0.18, x, y, z), 0x55534b);
        }
    }
    // cumeeira de telhas emborcadas
    const pts = [];
    for (let i = 0; i <= (detail ? 40 : 8); i++) pts.push([W / 2, EAVE + RISE + 0.02 + (fbm2(i * 0.5, 3, 2, 0, 9) - 0.5) * 0.06, (i / (detail ? 40 : 8) - 0.5) * (L - 0.8), 0.17]);
    bt.add('roofOld', tube(pts, 6), 0xffffff);
    // rufo das empenas
    for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
            const a = P(W / 2 + k * (W / 2 - 0.86), EAVE + 0.6, 0);
            const b = P(W / 2, EAVE + RISE + 0.62, 0);
            const g = new THREE.BoxGeometry(a.distanceTo(b) + 0.06, 0.14, 0.76);
            g.rotateZ(Math.atan2(b.y - a.y, b.x - a.x)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, s * (L / 2 - T / 2));
            bt.add('plaster', g, 0xd8ccb4, 3);
            bt.add('plaster', box(1.16, 0.18, 0.86, W / 2 + k * (W / 2 - 0.44), EAVE + 0.55, s * (L / 2 - T / 2)), 0xd8ccb4, 3);
        }
    }
    // lanternim com venezianas
    const lz = L - 10;
    const y0 = roofY(W / 2 + 1.6) - 0.05;
    const y1 = y0 + 1.35;
    for (const k of [-1, 1]) {
        const x = W / 2 + k * 1.6;
        bt.add('paint', box(0.04, y1 - y0, lz, x - k * 0.24, y0, 0), 0x0e0d0b);
        for (let i = 0; i < 6; i++) {
            const g = new THREE.BoxGeometry(0.24, 0.025, lz);
            g.rotateZ(-k * 0.65).translate(x - k * 0.05, y0 + 0.2 + i * 0.2, 0);
            bt.add('wood', g, 0x7d7462, 1.8);
        }
        for (let z = -lz / 2; z <= lz / 2 + 0.01; z += lz / 20) bt.add('wood', box(0.14, y1 - y0, 0.12, x, y0, z), 0x6a614f, 1.8);
    }
    for (const s of [-1, 1]) {
        bt.add('wood', box(3.2, y1 - y0 + 0.02, 0.08, W / 2, y0, (s * lz) / 2), 0x7d7462, 1.8);
        bt.add('wood', prism([[W / 2 - 1.6, y1], [W / 2 + 1.6, y1], [W / 2, y1 + 0.85]], (s * lz) / 2 - 0.04, (s * lz) / 2 + 0.04), 0x7d7462, 1.8);
    }
    for (const k of [-1, 1]) {
        const half = 2.15;
        const l = Math.hypot(half, 1.14);
        const g = new THREE.PlaneGeometry(lz + 0.8, l, detail ? 14 : 2, 1);
        const p = g.attributes.position;
        const uv = [];
        for (let i = 0; i < p.count; i++) {
            const z = p.getX(i);
            const s = 0.5 - p.getY(i) / l;
            p.setXYZ(i, W / 2 + k * half * s, y1 + 0.92 - 1.14 * s + (fbm2(z * 0.3, k, 2, 0, 3) - 0.5) * 0.05, z);
            uv.push(z / 2, (s * l) / 2.04);
        }
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        bt.add('roof', facing(g, 1), 0xffffff);
        bt.add('wood', box(0.05, 0.14, lz + 0.8, W / 2 + k * 2.12, y1 - 0.26, 0), 0x6a614f, 1.8);
    }
}

function awning(bt, detail) {
    const y0 = 5.95;
    const y1 = 5.25;
    const x1 = -4.25;
    const len = L - 1.4;
    const g = new THREE.PlaneGeometry(4.35, len, 1, detail ? 24 : 4);
    const p = g.attributes.position;
    const uv = [];
    for (let i = 0; i < p.count; i++) {
        const u = 0.5 - p.getX(i) / 4.35;
        const z = p.getY(i);
        p.setXYZ(i, x1 * u, y0 + (y1 - y0) * u + (fbm2(z * 0.4, u * 2, 2, 0, 21) - 0.5) * 0.05, z);
        uv.push(z / 1.52, (u * 4.35) / 2.4);
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    bt.add('zinc', facing(g, 1), 0xaeb1ae);
    // lambrequim recortado na borda
    const n = detail ? Math.round(len / 0.24) : 40;
    const pos = [];
    for (let i = 0; i < n; i++) {
        const a = -len / 2 + (i * len) / n;
        const b = a + len / n;
        const m = (a + b) / 2;
        pos.push(x1, y1 + 0.05, a, x1, y1 - 0.16, a, x1, y1 + 0.05, b, x1, y1 + 0.05, b, x1, y1 - 0.16, a, x1, y1 - 0.16, b, x1, y1 - 0.16, a, x1, y1 - 0.34, m, x1, y1 - 0.16, b);
    }
    const lam = new THREE.BufferGeometry();
    lam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    lam.computeVertexNormals();
    bt.add('zinc', lam, 0x7f8a80, 1);
    const c = 0x2c302e;
    for (const x of [-0.3, -2.1, x1 + 0.08]) bt.add('iron', box(0.07, 0.1, len, x, y0 + ((y1 - y0) * x) / x1 - 0.13, 0), c);
    const seg = detail ? 5 : 3;
    for (let i = 0; i <= 8; i++) {
        const z = -L / 2 + i * BAY + (i === 0 ? 0.75 : i === 8 ? -0.75 : 0);
        const x0 = -0.32;
        bt.add('iron', bar(P(x0, 3.6, z), P(x0, y0 - 0.1, z), 0.04, seg), c);
        bt.add('iron', bar(P(x0, y0 - 0.2, z), P(x1 + 0.05, y1 - 0.14, z), 0.035, seg), c);
        // mão-francesa curva com rosácea no canto
        const arc = [];
        for (let k = 0; k <= (detail ? 8 : 4); k++) {
            const a = (k / (detail ? 8 : 4)) * Math.PI * 0.5;
            arc.push([x0 + (x1 * 0.78 - x0) * (1 - Math.cos(a)), 3.7 + (y1 + 0.02 - 3.7) * Math.sin(a), z, 0.032]);
        }
        bt.add('iron', tube(arc, seg), c);
        if (detail) for (const [x, y, r] of [[-0.72, 5.36, 0.3], [-1.32, 5.36, 0.21], [-1.78, 5.38, 0.14]]) bt.add('iron', new THREE.TorusGeometry(r, 0.016, 4, 14).translate(x, y, z), c);
    }
}

function interior(bt, detail) {
    const dim = (g, c, k = 1) => shade(g, c, (x) => indoor(x) * k);
    const floor = new THREE.PlaneGeometry(W - 2 * T, L - 2 * T, 12, 1).rotateX(-Math.PI / 2).translate(W / 2, 0.11, 0);
    bt.add('wood', dim(floor, 0xcfc4b0), 0xffffff, 1.8);
    // telhado visto por dentro
    for (const k of [-1, 1]) {
        const g = new THREE.PlaneGeometry(L - 1, Math.hypot(W / 2, RISE));
        g.rotateX(Math.PI / 2 + k * Math.atan2(RISE, W / 2)).rotateY(Math.PI / 2);
        g.translate(W / 2 + (k * W) / 4, EAVE + RISE / 2 - 0.12, 0);
        facing(g, -1);
        bt.add('wood', shade(g, 0x8a7a62, () => 0.1), 0xffffff, 1.8);
    }
    if (!detail) return;
    for (let i = 1; i < 8; i++) {
        const z = -L / 2 + i * BAY;
        for (const x of [W / 3, (2 * W) / 3]) bt.add('iron', shade(cyl(0.12, 0.1, 7.2, x, 0.1, z, 7, true), 0x6a6a62, () => 0.35));
        bt.add('wood', shade(box(W - 1.2, 0.26, 0.2, W / 2, 7.2, z), 0x7a6a52, (x) => indoor(x)), 0xffffff, 1.8);
        for (const k of [-1, 1]) bt.add('wood', shade(bar(P(W / 2, EAVE + RISE - 0.5, z), P(W / 2 + k * (W / 2 - 0.7), 7.4, z), 0.12, 4), 0x7a6a52, () => 0.12), 0xffffff, 1.8);
    }
}

/** Peças de um armazém, prontas para instanciar em (whX0, quayY, z). */
export function warehouseParts(mats, tier) {
    const detail = tier !== 'low';
    const bt = new Batch(mats);
    walls(bt, detail);
    openings(bt, detail);
    roof(bt, detail);
    awning(bt, detail);
    interior(bt, detail);
    // plataforma de carga na rua, com degraus
    for (let i = 0; i < 4; i++) {
        const z = DOOR.z[i];
        bt.add('ashlar', box(0.95, 0.62, 6.4, W + 0.52, 0, z), 0xc6beb0, 2);
        bt.add('ashlar', box(1.02, 0.12, 6.5, W + 0.54, 0.56, z), 0xdad3c6, 2);
        for (const k of [0, 1]) bt.add('ashlar', box(0.95, 0.4 - k * 0.2, 0.32, W + 0.52, 0, z + 3.38 + k * 0.32), 0xd0c8ba, 2);
    }
    return bt;
}

/** Folhas de correr por dentro da parede. `open` de 0 (fechado) a 1; entra no lote do cais. */
export function doorLeaves(bt, x0, y, zc, side, open, color) {
    const w = DOOR.w / 2 + 0.12;
    const h = DOOR.h + 0.15;
    const x = side < 0 ? x0 + T + 0.09 : x0 + W - T - 0.09;
    const out = side < 0 ? -1 : 1;
    for (const k of [-1, 1]) {
        const z = zc + k * (w / 2 + open * (w - 0.25));
        bt.add('wood', shade(box(0.07, h, w, x, y + 0.13, z), color, (a, yy) => 0.55 + 0.35 * smoothstep(0, 1.4, yy - y)), 0xffffff, 1.8);
        const xf = x + out * 0.055;
        for (const yy of [0.35, 2.45, 4.6]) bt.add('wood', box(0.05, 0.2, w - 0.04, xf, y + yy, z), color, 1.8);
        for (const e of [-1, 1]) bt.add('wood', box(0.05, h - 0.1, 0.16, xf, y + 0.18, z + e * (w / 2 - 0.09)), color, 1.8);
        for (const [a, b] of [[0.55, 2.45], [2.65, 4.6]]) bt.add('wood', bar(P(xf, y + a, z - k * (w / 2 - 0.15)), P(xf, y + b, z + k * (w / 2 - 0.15)), 0.06, 4), color, 1.8);
        for (const e of [-1, 1]) bt.add('iron', cyl(0.11, 0.11, 0.05, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(xf, y + h + 0.24, z + e * w * 0.32), 0x33312d);
        bt.add('iron', box(0.09, 0.05, 0.22, xf + out * 0.03, y + 1.25, z - k * (w / 2 - 0.12)), 0x1e1d1b);
    }
}
