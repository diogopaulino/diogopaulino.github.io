/**
 * yard — o que fica sobre o cais e nele encosta: vagões de carga da SPR no desvio, chatas de
 * madeira amarradas sob os guindastes, carrinhos de mão, balança, rolos de cabo, lonas e fardos.
 */
import * as THREE from 'three';
import { fbm2, smoothstep, clamp } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { Batch, box, rbox, cyl, bar, lathe, P } from './kit.js';
import { merge, spread, tube, prism, shade } from './shapes.js';

const Y = LAYOUT.quayY;

function wheelset(bt, z, r = 0.46) {
    for (const s of [-0.8, 0.8]) {
        const spin = (g) => g.rotateZ(-Math.PI / 2).translate(s, r, z);
        const k = Math.sign(s);
        bt.add('iron', spin(lathe([[r - 0.09, -0.06], [r, -0.06], [r - 0.005, 0.05], [r + 0.03, 0.055], [r + 0.03, 0.08], [r - 0.09, 0.08]].map(([a, b]) => [a, b * -k]), 24)), 0x4d4842);
        bt.add('iron', spin(cyl(0.12, 0.12, 0.18, 0, -0.09, 0, 10)), 0x2c2927);
        for (let i = 0; i < 9; i++) bt.add('iron', spin(box(0.06, r - 0.12, 0.05, 0, 0.06, 0).rotateZ(0).rotateX(Math.PI / 2).rotateY((i / 9) * Math.PI * 2)), 0x2c2927);
        // caixa de graxa e mola de lâminas
        bt.add('iron', rbox(0.2, 0.26, 0.26, s * 1.24, r - 0.1, z, 0.03), 0x26241f);
        for (let i = 0; i < 4; i++) bt.add('iron', box(0.09, 0.025, 1.1 - i * 0.22, s * 1.24, r + 0.22 + i * 0.028, z), 0x2f2c28);
        for (const e of [-0.5, 0.5]) bt.add('iron', bar(P(s * 1.24, r + 0.24, z + e), P(s * 1.24, r + 0.5, z + e * 1.12), 0.025, 4), 0x26241f);
    }
    bt.add('iron', cyl(0.06, 0.06, 2.3, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(1.15, r, z), 0x2c2927);
}

function underframe(bt, len) {
    const c = 0x3a342c;
    for (const s of [-1, 1]) {
        bt.add('wood', box(0.14, 0.28, len, s * 1.2, 0.86, 0), 0x5a4c3c, 1.8);
        for (const e of [-1, 1]) {
            bt.add('iron', cyl(0.07, 0.07, 0.42, 0, 0, 0, 8).rotateX(Math.PI / 2).translate(s * 0.88, 1, e * (len / 2 + 0.12)), c);
            bt.add('iron', cyl(0.2, 0.2, 0.05, 0, 0, 0, 14).rotateX(Math.PI / 2).translate(s * 0.88, 1, e * (len / 2 + 0.53)), 0x4d4842);
        }
        // tirante de reforço
        bt.add('iron', bar(P(s * 1.05, 0.9, -len / 2 + 0.9), P(s * 1.05, 0.5, -0.9), 0.022, 4), c);
        bt.add('iron', bar(P(s * 1.05, 0.5, -0.9), P(s * 1.05, 0.5, 0.9), 0.022, 4), c);
        bt.add('iron', bar(P(s * 1.05, 0.5, 0.9), P(s * 1.05, 0.9, len / 2 - 0.9), 0.022, 4), c);
    }
    for (const e of [-1, 1]) {
        bt.add('wood', box(2.6, 0.32, 0.16, 0, 0.84, (e * len) / 2), 0x5a4c3c, 1.8);
        for (let i = 0; i < 3; i++) bt.add('iron', new THREE.TorusGeometry(0.07, 0.018, 5, 10).scale(1, 1.5, 1).rotateY(i % 2 ? Math.PI / 2 : 0).translate(0, 0.86 - i * 0.15, e * (len / 2 + 0.16 + (i === 0 ? 0.03 : 0.02))), 0x3a352f);
    }
    bt.add('iron', bar(P(1.32, 0.92, -0.4), P(1.36, 0.66, 1.2), 0.025, 4), 0x8a8474);
    for (const z of [-len / 2 + 1.5, len / 2 - 1.5]) wheelset(bt, z);
}

/** Vagão fechado de tábuas, com travessas em X, porta de correr e teto de lona breada. */
function boxcar(mats) {
    const bt = new Batch(mats);
    const len = 7.4;
    const h = 2.25;
    const c = 0x8c5646;
    underframe(bt, len);
    bt.add('wood', shade(box(2.56, h, len, 0, 1.14, 0), c, (x, y) => 0.6 + 0.4 * smoothstep(1.1, 2.1, y)), 0xffffff, 1.8);
    for (const s of [-1, 1]) {
        const x = s * 1.31;
        for (const z of [-len / 2 + 0.06, -2.35, -1.05, 1.05, 2.35, len / 2 - 0.06]) bt.add('wood', box(0.08, h, 0.12, x, 1.14, z), 0x7a4a3c, 1.8);
        bt.add('wood', box(0.08, 0.12, len, x, 1.14, 0), 0x7a4a3c, 1.8);
        bt.add('wood', box(0.08, 0.12, len, x, 1.14 + h - 0.12, 0), 0x7a4a3c, 1.8);
        for (const k of [-1, 1]) {
            bt.add('wood', bar(P(x, 1.2, k * 3.6), P(x, 3.3, k * 2.4), 0.05, 4), 0x7a4a3c, 1.8);
            bt.add('wood', bar(P(x, 3.3, k * 2.3), P(x, 1.2, k * 1.1), 0.05, 4), 0x7a4a3c, 1.8);
        }
        bt.add('wood', box(0.07, h - 0.25, 1.9, s * 1.37, 1.26, 0), 0x83503f, 1.8);
        for (const y of [1.4, 2.2, 3]) bt.add('iron', box(0.03, 0.07, 1.9, s * 1.42, y, 0), 0x322c26);
        bt.add('iron', box(0.05, 0.05, 3.9, s * 1.38, 1.14 + h - 0.06, 0.95), 0x322c26);
        bt.add('iron', box(0.05, 0.16, 0.1, s * 1.44, 2.15, 0.85), 0x1d1a17);
    }
    for (const e of [-1, 1]) for (const x of [-1.2, 0, 1.2]) bt.add('wood', box(0.12, h, 0.08, x, 1.14, (e * len) / 2 + e * 0.03), 0x7a4a3c, 1.8);
    const roof = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * 2; roof.push([a * 1.42, 3.4 + 0.3 * (1 - a * a)]); }
    bt.add('canvas', prism([...roof].reverse().concat([[-1.42, 3.34], [1.42, 3.34]]), -len / 2 - 0.12, len / 2 + 0.12), 0x4a463e, 2);
    return bt;
}

/** Vagão raso de bordas baixas. */
function gondola(mats) {
    const bt = new Batch(mats);
    const len = 6.8;
    underframe(bt, len);
    bt.add('wood', box(2.5, 0.08, len, 0, 1.12, 0), 0xb09a7c, 1.8);
    for (const s of [-1, 1]) {
        bt.add('wood', box(0.06, 0.5, len, s * 1.26, 1.16, 0), 0x8c6a54, 1.8);
        for (let i = 0; i < 6; i++) bt.add('iron', box(0.05, 0.56, 0.08, s * 1.31, 1.12, -len / 2 + 0.3 + i * ((len - 0.6) / 5)), 0x322c26);
        bt.add('wood', box(2.5, 0.5, 0.06, 0, 1.16, (s * len) / 2 - s * 0.03), 0x8c6a54, 1.8);
    }
    return bt;
}

export function placeWagons(ctx) {
    const { scene, mats, tier } = ctx;
    const X1 = 5.1;
    const X2 = 11.2;
    const box = [[50.8, 291], [50.8, 299.5], [50.8, 308], [X2, -96.5], [X2, -105], [X2, -113.5], [X2, -166], [X2, -174.5], [X1, 24], [X2, 112], [X2, 120.5], [X2, 129], [X1, 232], [X1, 240.5]];
    const flat = [[X1, -108], [X1, -116], [X2, -158], [X1, 40], [X1, 48], [X2, 104], [X2, 176]];
    const cut = tier === 'low' ? 0.6 : 1;
    const put = (l) => l.slice(0, Math.ceil(l.length * cut)).map(([x, z], i) => ({ x, y: Y + 0.02, z, ry: i % 2 ? Math.PI : 0 }));
    spread(boxcar(mats), put(box), scene, { name: 'vagao' });
    spread(gondola(mats), put(flat), scene, { name: 'gondola' });
    return { flat: put(flat) };
}

/** Chata: casco de madeira de fundo raso, proa e popa lançadas, coberta com porão aberto. */
export const LIGHTER = { l: 19, b: 5.4, deck: 1.15, hold: 0.35 };
export function lighterParts(mats) {
    const bt = new Batch(mats);
    const { l, b, deck } = LIGHTER;
    const n = 14;
    const pos = [];
    const idx = [];
    const ring = (z) => {
        const u = Math.abs(z) / (l / 2);
        const w = (b / 2) * (1 - 0.32 * Math.pow(u, 5));
        const lift = 1.5 * Math.pow(u, 7);
        const sheer = 0.35 * u * u;
        return [[-w, deck + 0.28 + sheer], [-w, 0.25 + sheer * 0.6], [-w * 0.9, -0.55 + lift], [w * 0.9, -0.55 + lift], [w, 0.25 + sheer * 0.6], [w, deck + 0.28 + sheer]];
    };
    for (let i = 0; i <= n; i++) {
        const z = (i / n - 0.5) * l;
        for (const [x, y] of ring(z)) pos.push(x, y, z);
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k; idx.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); }
    for (const e of [0, n]) for (let k = 1; k < 5; k++) idx.push(...(e ? [e * 6, e * 6 + k, e * 6 + k + 1] : [0, k + 1, k]));
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hull.setIndex(idx);
    const h = hull.toNonIndexed();
    h.computeVertexNormals();
    bt.add('woodDark', shade(h, 0x9a8a74, (x, y) => 0.45 + 0.55 * smoothstep(0.05, 0.5, y)), 0xffffff, 2);
    bt.add('wood', box(b * 0.94, 0.06, 4, 0, deck, -l / 2 + 2.5), 0xa8947a, 1.8);
    bt.add('wood', box(b * 0.94, 0.06, 3, 0, deck, l / 2 - 2), 0xa8947a, 1.8);
    for (const s of [-1, 1]) bt.add('wood', box(0.62, 0.06, l - 5, s * (b / 2 - 0.34), deck, -0.2), 0xa8947a, 1.8);
    bt.add('wood', box(b - 1.2, 0.05, l - 6, 0, LIGHTER.hold, -0.2), 0x5a4c3c, 1.8);
    for (const s of [-1, 1]) {
        bt.add('wood', box(0.1, 0.45, l - 5.6, s * (b / 2 - 0.68), deck - 0.1, -0.2), 0x6a5a46, 1.8);
        for (const z of [-l / 2 + 1.6, l / 2 - 1.4]) bt.add('iron', lathe([[0.13, 0], [0.11, 0.3], [0.17, 0.36], [0, 0.42]], 8, s * (b / 2 - 0.5), deck + 0.05, z), 0x2c2a27);
        const belt = [];
        for (let i = 0; i <= n; i++) { const r = ring((i / n - 0.5) * l)[s < 0 ? 0 : 5]; belt.push([r[0] + s * 0.04, r[1] - 0.1, (i / n - 0.5) * l, 0.09]); }
        bt.add('wood', tube(belt, 5), 0x7a6850, 1.8);
    }
    return bt;
}

/** Rolo de cabo de manilha: espiral em camadas. */
function coil() {
    const pts = [];
    const turns = 11;
    for (let i = 0; i <= turns * 14; i++) {
        const u = i / 14;
        const layer = Math.floor(u / 3.67);
        const k = (u % 3.67) / 3.67;
        const r = 0.24 + (layer % 2 ? 1 - k : k) * 0.23;
        const a = u * Math.PI * 2;
        pts.push([Math.cos(a) * r, 0.045 + layer * 0.075 + Math.sin(i * 1.7) * 0.006, Math.sin(a) * r, 0.036]);
    }
    pts.push([0.6, 0.04, 0.35, 0.036], [1, 0.036, 0.3, 0.036], [1.5, 0.036, 0.62, 0.036]);
    return tube(pts, 5);
}

/** Lona alcatroada sobre uma pilha w × h × l: topo irregular, cai em pregas e assenta no chão. */
function tarp(w, h, l, seed) {
    const n = 26;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let j = 0; j <= n; j++) {
        for (let i = 0; i <= n; i++) {
            const a = (i / n) * 2 - 1;
            const b = (j / n) * 2 - 1;
            const X = a * (w / 2 + h * 1.02);
            const Z = b * (l / 2 + h * 1.02);
            const ox = Math.max(0, Math.abs(X) - w / 2);
            const oz = Math.max(0, Math.abs(Z) - l / 2);
            const drop = Math.min(h, Math.hypot(ox, oz));
            const over = Math.max(0, Math.hypot(ox, oz) - h);
            const along = Math.abs(ox) > Math.abs(oz) ? Z : X;
            const pleat = (Math.sin(along * 7 + seed) * 0.5 + fbm2(along * 2.2, seed, 2) - 0.5) * 0.09 * smoothstep(0.1, 0.9, drop / h);
            const flare = 0.04 + pleat + 0.16 * Math.pow(drop / h, 2) + over;
            const sx = Math.sign(X) * (Math.min(Math.abs(X), w / 2) + (ox > 0 ? flare * clamp(ox / (ox + oz + 1e-3), 0, 1) : 0));
            const sz = Math.sign(Z) * (Math.min(Math.abs(Z), l / 2) + (oz > 0 ? flare * clamp(oz / (ox + oz + 1e-3), 0, 1) : 0));
            const lump = (fbm2(X * 2.4 + seed, Z * 2.4, 3, 0, seed) - 0.5) * 0.17 * (1 - drop / h);
            pos.push(sx, Math.max(0.015, h - drop + lump), sz);
            uv.push(X / 2, Z / 2);
        }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

const at = (g, x, z, ry = 0, y = Y) => g.rotateY(ry).translate(x, y, z);

/** Carrinho de mão de duas rodas, deitado sobre as pernas. */
function handTruck(bt, x, z, ry) {
    const put = (k, g, c, uv = 0) => bt.add(k, at(g, x, z, ry), c, uv);
    for (const s of [-1, 1]) {
        put('wood', bar(P(s * 0.22, 0.24, -0.1), P(s * 0.27, 0.62, 1.35), 0.032, 6), 0xa88a62, 1);
        put('iron', cyl(0.16, 0.16, 0.05, 0, 0, 0, 14).rotateZ(Math.PI / 2).translate(s * 0.32, 0.16, 0), 0x2f2b27);
        put('wood', box(0.05, 0.5, 0.05, s * 0.25, 0, 0.95), 0x9a7c56, 1);
    }
    for (const t of [0.12, 0.38, 0.64, 0.86]) put('wood', bar(P(-0.27, 0.24 + 0.38 * t, -0.1 + 1.45 * t), P(0.27, 0.24 + 0.38 * t, -0.1 + 1.45 * t), 0.022, 5), 0x9a7c56, 1);
    put('iron', box(0.52, 0.02, 0.22, 0, 0.2, -0.24), 0x2f2b27);
}

/** Balança de plataforma, com coluna, travessão e pesos. */
function scale(bt, x, z, ry) {
    const put = (k, g, c, uv = 0) => bt.add(k, at(g, x, z, ry), c, uv);
    put('wood', rbox(0.95, 0.2, 1.2, 0, 0.05, 0, 0.02), 0x8a6a48, 1.4);
    put('iron', box(0.8, 0.02, 1.02, 0, 0.255, 0), 0x55524c);
    put('wood', box(0.16, 1.25, 0.12, 0, 0.1, -0.55), 0x6e2f22, 1.4);
    put('brass', bar(P(-0.42, 1.36, -0.55), P(0.42, 1.36, -0.55), 0.018, 6), 0xc09a4a);
    put('iron', cyl(0.012, 0.012, 0.35, 0.38, 1, -0.55, 5), 0x2a2825);
    for (let i = 0; i < 3; i++) put('iron', cyl(0.075, 0.075, 0.05, 0.38, 0.95 + i * 0.055, -0.55, 12), 0x3b3833);
    for (const s of [-1, 1]) for (const e of [-1, 1]) put('iron', cyl(0.07, 0.07, 0.05, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(s * 0.42, 0.07, e * 0.45), 0x2a2825);
}

/** Fardo prensado com cintas de ferro. */
function bale(bt, x, y, z, ry, c) {
    bt.add('burlap', at(rbox(1.15, 0.62, 0.68, 0, 0, 0, 0.09), x, z, ry, y), c, 0.44);
    for (const k of [-0.38, 0, 0.38]) bt.add('iron', at(rbox(0.035, 0.65, 0.71, k, -0.015, 0, 0.012), x, z, ry, y), 0x4a4238);
}

export function dressYard(ctx, bt, rnd) {
    const { scene, mats, tier } = ctx;
    // rolos de cabo junto aos cabeços
    const coils = [];
    for (let z = -454; z < 420; z += 54) coils.push({ x: 1.9 + rnd() * 0.5, y: Y, z: z + 1.7 + rnd() * 3, ry: rnd() * 6 });
    for (const [x, z] of [[2.0, -33.4], [1.7, -71], [1.8, -76.6], [1.9, 60.6], [1.6, 79.6], [1.8, 83.4]]) coils.push({ x, y: Y, z, ry: rnd() * 6 });
    const cb = new Batch(mats);
    cb.add('rope', coil(), 0xb39c70);
    spread(cb, coils, scene, { name: 'cabo' });

    for (const [x, z, w, h, l, ry] of [[14.9, -98, 2.6, 1.25, 4.2, 0.05], [9, 78, 1.9, 1.1, 3.6, 0], [20.6, 41, 2.6, 1.3, 3.4, 0.1], [15.2, 170, 2.8, 1.4, 5, 0]]) {
        const g = tarp(w, h, l, x);
        bt.add('canvas', shade(at(g, x, z, ry), 0x6b6249, (a, y) => 0.6 + 0.4 * smoothstep(0, 0.8, y - Y)));
        // corda passada por cima
        for (const k of [-0.28, 0.28]) {
            const pts = [[-w / 2 - 0.3, 0.03, k * l, 0.018], [-w / 2 - 0.12, h * 0.5, k * l, 0.018], [-w / 2, h + 0.06, k * l, 0.018], [0, h + 0.12, k * l, 0.018], [w / 2, h + 0.06, k * l, 0.018], [w / 2 + 0.12, h * 0.5, k * l, 0.018], [w / 2 + 0.3, 0.03, k * l, 0.018]];
            bt.add('rope', at(tube(pts, 4), x, z, ry), 0xa89468);
        }
    }
    for (const [x, z, ry] of [[15.2, -29.5, 0.5], [19.4, -58.5, 2.2], [8.1, -28, -0.4], [18.6, 26, 1.1], [7.2, 57.5, 2.7], [16.5, -8, 1.9]]) handTruck(bt, x, z, ry);
    for (const [x, z, ry] of [[19.2, -51.6, 0.3], [19.3, 18.4, -0.5], [18.9, 95, 0.2]]) scale(bt, x, z, ry);
    const bl = [[20.6, -20.4, 2, 3], [20.9, 58, 2, 2], [15.3, -88.6, 2, 2]];
    for (const [x, z, n, m] of bl) {
        for (let l = 0; l < m; l++) for (let i = 0; i < n; i++) for (let j = 0; j < (l === m - 1 ? 1 : 2); j++) bale(bt, x + (j - 0.5) * 1.2 + rnd() * 0.05, Y + l * 0.63, z + i * 0.74 + rnd() * 0.04, (rnd() - 0.5) * 0.08, [0xc4bfb2, 0xb2ab9c, 0xd0cabc][Math.floor(rnd() * 3)]);
    }
    // monte de carvão para as caldeiras
    for (const [x, z, r] of [[9.4, -79.5, 1.1], [9.3, 95.5, 1], [9.4, -123, 1.2]]) {
        const lumps = [new THREE.ConeGeometry(r * 1.05, r * 0.52, 16, 1, true).translate(0, r * 0.26, 0).toNonIndexed()];
        const n = tier === 'low' ? 90 : 420;
        for (let i = 0; i < n; i++) {
            // ângulo de repouso do carvão, ~30°; os pedaços maiores rolam para a base
            const k = Math.sqrt(rnd());
            const a = rnd() * Math.PI * 2;
            const s = 0.045 + 0.06 * k * rnd() + (tier === 'low' ? 0.06 : 0);
            const g = new THREE.IcosahedronGeometry(s, 0).scale(1, 0.7 + rnd() * 0.3, 0.7 + rnd() * 0.4).rotateY(rnd() * 6).rotateX(rnd() * 3);
            lumps.push(g.translate(Math.cos(a) * r * k * 1.12, Math.max(s * 0.4, r * 0.54 * (1 - k)), Math.sin(a) * r * k * 1.12));
        }
        bt.add('iron', merge(lumps).translate(x, Y, z), 0x1b1b1f);
        bt.add('wood', bar(P(x + r * 0.7, Y + 0.1, z), P(x + r * 0.2, Y + 1.25, z + 0.35), 0.02, 5), 0x9a7c56, 1);
    }
}
