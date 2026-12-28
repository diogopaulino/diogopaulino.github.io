/**
 * deckgear — ferragens, casario e carga de convés de um vapor de 1900 (K05: tipologia de cargueiro misto
 * britânico). Cada função soma peças ao Batch já em coordenadas do navio; nada aqui se move.
 */
import * as THREE from 'three';
import { lerp, seeded } from '../../shared/gfx/core.js';
import { box, rbox, cyl, bar, cable, lathe, xform, P } from './kit.js';
import { grid } from './hull.js';

export const TONE = {
    house: 0xddd6c6, trim: 0xe9e4d8, buff: 0xc49a52, black: 0x1a1a1c, iron: 0x26282b, grey: 0x4b4e50,
    teak: 0x9c6b40, dark: 0x4a3322, wire: 0x17171a, hemp: 0x9b8258, red: 0x7a2a20, brass: 0xb98f45, cloth: 0xc7bda3
};

/** Tubo ao longo de pontos (THREE.Vector3[]), raio constante. */
export function tube(points, r, n = 10, seg = 6) {
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, seg, false);
}

/** Guarda-corpo: balaústres com pé, três vergalhões e corrimão. `pts` são pontos no convés. */
export function railing(bt, pts, { h = 1.05, rods = 3, color = TONE.trim, wood = false, seg = 5 } = {}) {
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        bt.add('paint', bar(a, P(a.x, a.y + h, a.z), 0.026, seg, 0.02), color);
        const b = pts[i + 1];
        if (!b) break;
        for (let k = 1; k <= rods; k++) {
            const y = h * (k / rods);
            const top = k === rods;
            bt.add(top && wood ? 'wood' : 'paint', bar(P(a.x, a.y + y, a.z), P(b.x, b.y + y, b.z), top ? (wood ? 0.045 : 0.026) : 0.014, top ? seg + 1 : 4), top && wood ? TONE.teak : color, top && wood ? 1 : 0);
        }
    }
}

/** Ventilador de manga: tubo e boca curva abrindo como uma campânula, vermelha por dentro. */
export function cowl(bt, x, y, z, h, r, yaw = 0, { color = TONE.buff, seg = 14 } = {}) {
    bt.add('paint', lathe([[r * 1.25, 0], [r * 1.25, 0.12], [r * 1.02, 0.16], [r, h * 0.55], [r * 1.06, h * 0.56], [r * 1.06, h * 0.6], [r, h * 0.61], [r, h]], seg, x, y, z), color);
    const R = r * 1.35;
    const rad = (u) => r * (1 + 0.95 * u * u);
    const at = (u, v, inset) => {
        const a = u * Math.PI * 0.5;
        const c = v * Math.PI * 2;
        const q = rad(u) - inset;
        // eixo curvo: sobe e vira para +Z
        const cy = h + Math.sin(a) * R;
        const cz = R - Math.cos(a) * R + Math.max(0, u - 0.8) * r * 1.6;
        const ny = -Math.sin(a);
        const nz = Math.cos(a);
        // plano da seção: X e a normal do eixo no plano YZ
        return [Math.cos(c) * q, cy - ny * Math.sin(c) * q * 1.0, cz - nz * Math.sin(c) * q, 0, 0];
    };
    const outer = grid(7, seg, (u, v) => at(u, v, 0));
    const inner = grid(6, seg, (u, v) => at(u * 0.92 + 0.08, v, 0.025), true);
    const lip = grid(1, seg, (u, v) => at(1, v, -0.03 + u * 0.055));
    for (const [g, c] of [[outer, color], [inner, TONE.red], [lip, color]]) {
        g.rotateY(yaw);
        g.translate(x, y, z);
        bt.add('paint', g, c);
    }
}

/** Escotilha: braçola com reforços, lona esticada com dobras, vergalhões e cunhas. */
export function hatch(bt, y, z, w, l, { open = false, seed = 1 } = {}) {
    const rnd = seeded(seed);
    const H = 0.85;
    for (const s of [1, -1]) {
        bt.add('steel', box(0.06, H, l, s * w / 2, y, z), TONE.grey, 1);
        bt.add('steel', box(w, H, 0.06, 0, y, z + s * l / 2), TONE.grey, 1);
        for (let k = -l / 2 + 0.5; k < l / 2; k += 0.9) {
            bt.add('iron', box(0.09, 0.05, 0.12, s * (w / 2 + 0.05), y + H * 0.62, z + k), TONE.iron);
            bt.add('wood', box(0.05, 0.06, 0.16, s * (w / 2 + 0.07), y + H * 0.68, z + k + 0.02), TONE.dark, 1);
        }
        bt.add('iron', box(0.03, 0.09, l - 0.3, s * (w / 2 + 0.045), y + H * 0.66, z), TONE.iron);
        bt.add('iron', box(w - 0.3, 0.09, 0.03, 0, y + H * 0.66, z + s * (l / 2 + 0.045)), TONE.iron);
    }
    if (open) {
        bt.add('paint', box(w - 0.1, 0.02, l - 0.1, 0, y + 0.3, z), 0x050505);
        bt.add('wood', box(w * 0.98, 0.07, l * 0.28, 0, y + H, z - l * 0.36), TONE.teak, 1);
        return;
    }
    // lona: cai pelas laterais, afunda entre as tábuas e enruga nos cantos
    const nx = 18;
    const nz = 16;
    const g = grid(nz, nx, (u, v) => {
        const hw = w / 2 + 0.07;
        const hl = l / 2 + 0.07;
        const drop = 0.34;
        const px = (v - 0.5) * 2 * (hw + drop);
        const pz = (u - 0.5) * 2 * (hl + drop);
        const ox = Math.max(0, Math.abs(px) - hw);
        const oz = Math.max(0, Math.abs(pz) - hl);
        const fold = Math.min(ox, oz) * 0.5;
        const yy = y + H + 0.05 - Math.max(ox, oz) - 0.03 * Math.abs(Math.sin(px * 5.2)) + 0.035 * Math.sin(pz * 2.1 + seed) * Math.cos(px * 1.7);
        const x = Math.sign(px) * (Math.min(Math.abs(px), hw) + fold + (ox > 0 ? 0.02 + 0.02 * Math.sin(pz * 9) : 0));
        const zz = Math.sign(pz) * (Math.min(Math.abs(pz), hl) + fold + (oz > 0 ? 0.02 + 0.02 * Math.sin(px * 9) : 0));
        return [x, yy, z + zz, x, zz];
    }, true);
    bt.add('canvas', g, [0x57584a, 0x4c4f45, 0x6a6350, 0x50524a][Math.floor(rnd() * 4)]);
    for (const k of [-0.3, 0.05, 0.34]) bt.add('iron', box(w + 0.1, 0.025, 0.08, 0, y + H + 0.055, z + k * l), TONE.iron);
}

/** Guincho a vapor de dois cilindros: tambores, engrenagem, cabeçotes e alavancas. */
export function winch(bt, x, y, z, ry = 0, { seg = 14 } = {}) {
    const g = [];
    const put = (key, geo, color) => { geo.rotateY(ry); geo.translate(x, y, z); g.push([key, geo, color]); };
    const wheel = (r, w, px, py, pz, spokes) => {
        const rim = new THREE.TorusGeometry(r, w * 0.32, 5, seg + 6);
        rim.rotateY(Math.PI / 2);
        rim.translate(px, py, pz);
        put('iron', rim, TONE.iron);
        for (let i = 0; i < spokes; i++) {
            const a = (i / spokes) * Math.PI * 2;
            put('iron', bar(P(px, py, pz), P(px, py + Math.cos(a) * r, pz + Math.sin(a) * r), 0.028, 4), TONE.iron);
        }
    };
    const roll = (r, l, px, py, pz, c = TONE.iron) => { const q = new THREE.CylinderGeometry(r, r, l, seg); q.rotateZ(Math.PI / 2); q.translate(px, py, pz); put('iron', q, c); };
    put('iron', box(2.0, 0.12, 1.7, 0, 0, 0), TONE.iron);
    for (const s of [1, -1]) {
        const side = new THREE.Shape();
        side.moveTo(-0.75, 0); side.lineTo(0.75, 0); side.lineTo(0.5, 0.5); side.lineTo(0.22, 1.05); side.lineTo(-0.3, 1.05); side.lineTo(-0.6, 0.5);
        const fr = new THREE.ExtrudeGeometry(side, { depth: 0.07, bevelEnabled: false });
        fr.rotateY(Math.PI / 2);
        fr.translate(s * 0.72 - 0.035, 0.12, 0);
        put('iron', fr, 0x33453c);
        // cabeçote côncavo
        const head = lathe([[0.12, 0], [0.24, 0.02], [0.17, 0.16], [0.17, 0.26], [0.25, 0.42], [0.25, 0.46], [0, 0.46]], seg);
        head.rotateZ(-s * Math.PI / 2);
        head.translate(s * 0.86, 0.95, 0);
        put('iron', head, 0x3a3c3e);
        const cylr = new THREE.CylinderGeometry(0.15, 0.15, 0.6, 10);
        cylr.rotateX(Math.PI / 2 - 0.35);
        cylr.translate(s * 0.86, 0.42, -0.55);
        put('iron', cylr, 0x33453c);
        put('brass', bar(P(s * 0.86, 0.5, -0.2), P(s * 0.86, 0.72, 0.36), 0.03, 6), TONE.brass);
    }
    roll(0.24, 1.2, 0, 0.95, 0);
    roll(0.36, 0.05, -0.62, 0.95, 0);
    roll(0.36, 0.05, 0.4, 0.95, 0);
    // cabo enrolado no tambor
    for (let i = 0; i < 9; i++) { const c = new THREE.TorusGeometry(0.265, 0.024, 4, seg); c.rotateY(Math.PI / 2); c.translate(-0.5 + i * 0.1, 0.95, 0); put('rope', c, 0x6d5d42); }
    wheel(0.5, 0.12, 0.56, 0.95, 0, 6);
    wheel(0.2, 0.12, 0.56, 0.52, 0.42, 4);
    put('iron', bar(P(-0.2, 0.2, 0.7), P(-0.24, 1.25, 0.86), 0.022, 5), 0x55585a);
    put('iron', bar(P(0.1, 0.2, 0.7), P(0.08, 1.2, 0.84), 0.022, 5), 0x55585a);
    for (const [k, geo, c] of g) bt.add(k, geo, c);
}

/** Cabeço duplo de amarração. */
export function bitts(bt, x, y, z, ry = 0, s = 1) {
    const add = (k, g, c) => { g.rotateY(ry); g.translate(x, y, z); bt.add(k, g, c); };
    add('iron', box(0.45 * s, 0.07, 1.25 * s), TONE.black);
    for (const k of [-0.36, 0.36]) add('iron', lathe([[0.17, 0.05], [0.14, 0.1], [0.14, 0.5], [0.2, 0.56], [0.2, 0.62], [0, 0.66]].map(([a, b]) => [a * s, b * s]), 12, 0, 0, k * s), TONE.black);
}

/** Buzina de amarração na borda. */
export function fairlead(bt, x, y, z, ry) {
    for (const s of [-1, 1]) {
        const g = lathe([[0.1, 0], [0.08, 0.1], [0.08, 0.2], [0.12, 0.28], [0, 0.3]], 8, s * 0.2, 0, 0);
        g.rotateY(ry);
        g.translate(x, y, z);
        bt.add('iron', g, TONE.black);
    }
}

/** Corrente: elos alternados sobre uma lista de pontos. */
export function chain(bt, pts, size = 0.09, max = 90) {
    const c = new THREE.CatmullRomCurve3(pts);
    const n = Math.min(max, Math.round(c.getLength() / (size * 2.1)));
    const o = new THREE.Vector3();
    const t = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const spin = new THREE.Quaternion();
    for (let i = 0; i <= n; i++) {
        c.getPointAt(i / n, o);
        c.getTangentAt(i / n, t);
        const g = new THREE.TorusGeometry(size, size * 0.3, 4, 8);
        g.scale(0.72, 1.25, 1);
        q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t);
        q.multiply(spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i & 1) * Math.PI / 2));
        g.applyQuaternion(q);
        g.translate(o.x, o.y, o.z);
        bt.add('iron', g, 0x2b2622);
    }
}

/** Âncora almirantado deitada, com cepo. */
export function anchor(bt, m, k = 1) {
    const add = (g) => { g.scale(k, k, k); g.applyMatrix4(m); bt.add('iron', g, 0x201f1f); };
    add(bar(P(0, 0, 0), P(0, 2.2, 0), 0.1, 8, 0.075));
    add(bar(P(-0.95, 2.0, 0), P(0.95, 2.0, 0), 0.07, 8, 0.05));
    const arm = tube([P(0, 0.62, -0.95), P(0, 0.1, -0.55), P(0, -0.03, 0), P(0, 0.1, 0.55), P(0, 0.62, 0.95)], 0.09, 12, 7);
    add(arm);
    for (const s of [1, -1]) { const f = box(0.42, 0.4, 0.05); f.rotateX(-s * 0.75); f.translate(0, 0.36, s * 0.78); add(f); }
    const ring = new THREE.TorusGeometry(0.17, 0.035, 6, 14);
    ring.translate(0, 2.34, 0);
    add(ring);
}

/** Molinete da âncora: tambores, coroas de Barbotin e motor. */
export function windlass(bt, y, z) {
    bt.add('iron', box(3.4, 0.14, 1.5, 0, y, z), TONE.black);
    for (const s of [1, -1]) {
        bt.add('iron', box(0.16, 1.15, 0.9, s * 1.3, y + 0.1, z), 0x33453c);
        bt.add('iron', box(0.16, 1.15, 0.9, s * 0.35, y + 0.1, z), 0x33453c);
        const w = lathe([[0.2, 0], [0.52, 0.02], [0.52, 0.12], [0.3, 0.2], [0.3, 0.42], [0.52, 0.5], [0.52, 0.6], [0.2, 0.62]], 16);
        w.rotateZ(-s * Math.PI / 2);
        w.translate(s * 0.5, y + 0.85, z);
        bt.add('iron', w, TONE.iron);
        const head = lathe([[0.15, 0], [0.34, 0.02], [0.24, 0.2], [0.24, 0.36], [0.35, 0.56], [0.35, 0.6], [0, 0.6]], 14);
        head.rotateZ(-s * Math.PI / 2);
        head.translate(s * 1.42, y + 0.85, z);
        bt.add('iron', head, 0x3a3c3e);
    }
    const gear = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 22);
    gear.rotateZ(Math.PI / 2);
    gear.translate(0, y + 0.85, z);
    bt.add('iron', gear, TONE.iron);
    bt.add('iron', box(0.5, 0.45, 1.0, 0, y + 0.1, z - 0.9), 0x33453c);
}

/** Cabrestante. */
export function capstan(bt, x, y, z, k = 1) {
    bt.add('iron', lathe([[0.62, 0], [0.62, 0.12], [0.42, 0.2], [0.3, 0.45], [0.32, 0.8], [0.5, 0.98], [0.52, 1.16], [0.4, 1.24], [0, 1.28]].map(([a, b]) => [a * k, b * k]), 18, x, y, z), TONE.iron);
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        bt.add('iron', box(0.06, 0.5 * k, 0.09, x + Math.cos(a) * 0.34 * k, y + 0.3 * k, z + Math.sin(a) * 0.34 * k, -a), 0x3a3c3e);
    }
}

/** Baleeira trincada: casco com fiadas, bordas, cinta e capa de lona com cumeeira. */
export function lifeboat(bt, x, y, z, { L = 7.8, B = 2.3, D = 0.95, ribs = 14, cover = true, color = 0xded8c8 } = {}) {
    const half = (s) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * s - 1), 2.6))) * B / 2;
    const sheer = (s) => 0.34 * (2 * s - 1) ** 2;
    const keel = (s) => -D + D * 0.55 * Math.pow(Math.abs(2 * s - 1), 5);
    const planks = 7;
    for (const side of [1, -1]) {
        // cada fiada sobrepõe a de baixo: o degrau de 1,5 cm pega a luz
        const g = grid(ribs, planks * 2, (u, v) => {
            const s = 0.004 + u * 0.992;
            const j = v * planks;
            const k = Math.floor(j + 1e-6);
            const lap = (j - k) < 0.01 && k > 0 ? 0.018 : 0;
            const a = Math.min(1, j / planks);
            const w = half(s) * Math.pow(Math.sin(a * Math.PI / 2), 0.62) + lap;
            return [x + side * w, y + lerp(keel(s), sheer(s), Math.pow(a, 1.35)), z + (s - 0.5) * L];
        }, side > 0);
        bt.add('paint', g, color);
        const rim = [];
        for (let i = 0; i <= 10; i++) { const s = 0.01 + i * 0.098; rim.push(P(x + side * (half(s) + 0.02), y + sheer(s) - 0.02, z + (s - 0.5) * L)); }
        bt.add('wood', tube(rim, 0.04, 14, 5), TONE.teak, 1);
        // cabo de salvamento em guirlanda
        const g2 = [];
        for (let i = 0; i <= 16; i++) { const s = 0.05 + i / 16 * 0.9; g2.push(P(x + side * (half(s) + 0.05), y + sheer(s) - 0.14 - (i & 1) * 0.12, z + (s - 0.5) * L)); }
        bt.add('rope', tube(g2, 0.012, 32, 3), 0xb6a47c);
    }
    bt.add('wood', bar(P(x, y - D - 0.03, z - L * 0.42), P(x, y - D - 0.03, z + L * 0.42), 0.05, 4), TONE.dark, 1);
    if (!cover) return;
    const c = grid(14, 8, (u, v) => {
        const s = 0.01 + u * 0.98;
        const k = v * 2 - 1;
        const e = Math.max(0, Math.abs(k) - 0.86) / 0.14;
        const w = half(s) + 0.045;
        const ridge = 0.34 * (1 - Math.pow(Math.abs(2 * s - 1), 3));
        const yy = sheer(s) + ridge * (1 - Math.min(1, Math.abs(k) / 0.86)) - e * 0.17 - 0.03 * Math.sin(u * 26) * (1 - Math.abs(k)) * 0.8;
        return [x + Math.sign(k) * w * Math.min(1, Math.abs(k) / 0.86), y + yy + 0.03, z + (s - 0.5) * L];
    }, true);
    bt.add('canvas', c, TONE.cloth);
}

/** Turco radial com moitões e talhas; `out` = +1 bombordo. */
export function davit(bt, xf, y0, x, yTop, z, out) {
    const R = (x - xf) * out;
    bt.add('paint', tube([P(xf, y0, z), P(xf, yTop - 0.9, z), P(xf + out * R * 0.12, yTop - 0.3, z), P(xf + out * R * 0.5, yTop + 0.02, z), P(x, yTop, z)], 0.075, 16, 8), TONE.buff);
    bt.add('paint', lathe([[0.16, 0], [0.16, 0.3], [0.1, 0.36]], 8, xf, y0, z), TONE.buff);
    bt.add('iron', new THREE.SphereGeometry(0.1, 8, 6).translate(xf, yTop - 0.02, z), TONE.iron);
}

/** Moitão com duas roldanas. */
export function block(bt, p, r = 0.12) {
    const g = new THREE.SphereGeometry(r, 7, 6);
    g.scale(0.65, 1.15, 0.9);
    g.translate(p.x, p.y, p.z);
    bt.add('wood', g, TONE.dark, 1);
}

/** Talha: cabo em várias pernas entre dois moitões. */
export function tackle(bt, a, b, legs = 3, r = 0.011) {
    block(bt, a);
    block(bt, b);
    for (let i = 0; i < legs; i++) {
        const o = (i - (legs - 1) / 2) * 0.055;
        bt.add('rope', bar(P(a.x + o, a.y, a.z), P(b.x + o, b.y, b.z), r, 3), TONE.hemp);
    }
}

/**
 * Mastro de vapor: baixo, mastaréu, vaus, ninho do vigia, enxárcias com enfrechates.
 * Devolve os pontos usados pelos estais e paus de carga.
 */
export function mast(bt, h, z, top, { k = 1, nest = false, rake = -0.045, shrouds = 5, ratlines = true, color = TONE.buff, seg = 14, lowK = 0.62, y0 = null } = {}) {
    const dy = y0 ?? h.deckYAt(z);
    const at = (f) => P(0, dy + top * f, z + Math.tan(rake) * top * f);
    const base = at(0);
    const mid = at(lowK);
    const head = at(1);
    const r = 0.36 * Math.sqrt(k);
    bt.add('paint', bar(base, mid, r, seg, r * 0.7), color);
    bt.add('paint', lathe([[r * 1.5, 0], [r * 1.5, 0.1], [r * 1.1, 0.2], [r, 0.22]], seg, 0, dy, z), TONE.iron);
    for (const f of [0.12, 0.3, 0.48]) { const p = at(f); bt.add('iron', cyl(r * 0.98, r * 0.96, 0.12, p.x, p.y, p.z, seg, true), TONE.iron); }
    bt.add('paint', bar(P(0, mid.y - 1.6, mid.z + r * 1.4), head, r * 0.5, seg - 4, 0.06), color);
    bt.add('iron', box(r * 2, 0.16, r * 3.2, 0, mid.y - 0.1, mid.z + r * 0.6), TONE.iron);
    bt.add('iron', box(r * 2, 0.16, r * 3.2, 0, mid.y - 1.5, mid.z + r * 0.6), TONE.iron);
    bt.add('wood', box(2.5 * k, 0.09, 0.2, 0, mid.y - 0.55, mid.z + 0.25), TONE.dark, 1);
    bt.add('wood', box(2.5 * k, 0.09, 0.2, 0, mid.y - 0.55, mid.z - 0.35), TONE.dark, 1);
    bt.add('brass', lathe([[0, 0], [0.12, 0.05], [0.14, 0.12], [0.05, 0.2], [0, 0.21]], 10, head.x, head.y, head.z), TONE.brass);
    // estais de galope (mastaréu) pelos vaus
    for (const s of [1, -1]) {
        const v = P(s * 1.22 * k, mid.y - 0.5, mid.z);
        bt.add('rope', bar(at(0.95), v, 0.014, 3), TONE.wire);
        const n = shrouds;
        const feet = [];
        const heads = [];
        for (let i = 0; i < n; i++) {
            const zz = z - 0.6 - (n - 1) * 0.55 + i * 1.1;
            const yt = h.topYAt(zz);
            const foot = P(s * (h.halfBAt(zz, yt) + 0.02), yt + 0.05, zz);
            const hd = P(s * r * 0.6, mid.y - 0.9 - i * 0.04, mid.z);
            feet.push(foot);
            heads.push(hd);
            // macaco (dois sapatilhos e colhedor) embaixo, cabo de aço em cima
            const d = P(lerp(foot.x, hd.x, 0.06), lerp(foot.y, hd.y, 0.06), lerp(foot.z, hd.z, 0.06));
            bt.add('iron', bar(foot, d, 0.035, 5), TONE.iron);
            bt.add('rope', bar(d, hd, 0.02, 4), TONE.wire);
        }
        if (!ratlines) continue;
        const steps = Math.floor((mid.y - 1.2 - feet[0].y) / 0.42);
        for (let q = 3; q < steps; q++) {
            const f = q / steps * 0.985;
            for (let i = 0; i < n - 1; i++) {
                if (f > 0.85 && i > 0 && i < n - 2) continue;
                const a = P(0, 0, 0).lerpVectors(feet[i], heads[i], f);
                const b = P(0, 0, 0).lerpVectors(feet[i + 1], heads[i + 1], f);
                b.y = a.y - 0.0;
                bt.add('rope', bar(a, b, 0.011, 3), 0x2a241c);
            }
        }
    }
    let watch = null;
    if (nest) {
        const p = at(0.5);
        watch = P(0, p.y, p.z + 0.62);
        bt.add('paint', cyl(0.5, 0.62, 1.1, 0, p.y, p.z + 0.62, 14, true), TONE.trim);
        const inside = new THREE.CylinderGeometry(0.6, 0.48, 1.1, 14, 1, true);
        inside.scale(-1, 1, 1);
        inside.translate(0, p.y + 0.55, p.z + 0.62);
        bt.add('paint', inside, 0x8d8573);
        bt.add('wood', cyl(0.5, 0.5, 0.06, 0, p.y, p.z + 0.62, 14), TONE.dark, 1);
        bt.add('iron', bar(P(0, p.y - 1.2, p.z + 0.2), P(0, p.y, p.z + 0.95), 0.04, 5), TONE.iron);
        bt.add('iron', new THREE.TorusGeometry(0.62, 0.025, 5, 14).rotateX(Math.PI / 2).translate(0, p.y + 1.1, p.z + 0.62), TONE.iron);
    }
    return { base, mid, head, at, r, watch };
}

/** Par de paus de carga com amantilho, guardins, cabo de carga e gato preso no convés. */
export function derricks(bt, m, dir, len, y, { k = 1, spread = 2.4, angle = 0.62 } = {}) {
    const tips = [];
    for (const s of [1, -1]) {
        const foot = P(s * 0.55, y + 1.9, m.base.z + dir * (m.r + 0.25));
        const tip = P(s * spread * k, foot.y + Math.sin(angle + s * 0.05) * len, foot.z + dir * Math.cos(angle) * len);
        const c = P(0, 0, 0).lerpVectors(foot, tip, 0.45);
        bt.add('paint', bar(foot, c, 0.11, 10, 0.16), TONE.buff);
        bt.add('paint', bar(c, tip, 0.16, 10, 0.085), TONE.buff);
        bt.add('iron', box(0.24, 0.3, 0.24, foot.x, foot.y - 0.16, foot.z - dir * 0.12), TONE.iron);
        bt.add('iron', cyl(0.1, 0.1, 0.12, tip.x, tip.y - 0.1, tip.z, 8), TONE.iron);
        const top = P(s * 0.3, m.mid.y - 0.7, m.mid.z + dir * 0.3);
        block(bt, top);
        block(bt, P(tip.x, tip.y + 0.2, tip.z));
        bt.add('rope', bar(top, P(tip.x, tip.y + 0.1, tip.z), 0.014, 3), TONE.wire);
        bt.add('rope', bar(P(top.x + 0.07, top.y, top.z), P(tip.x + 0.07, tip.y + 0.1, tip.z), 0.014, 3), TONE.wire);
        // guardim até a borda
        bt.add('rope', bar(tip, P(s * 6.6 * k, y + 1.15, tip.z - dir * 2.2), 0.012, 3), TONE.hemp);
        // cabo de carga: do gato, pela ponta do pau, até o guincho
        const hook = P(tip.x, y + 1.7, tip.z);
        bt.add('rope', bar(tip, hook, 0.014, 3), TONE.wire);
        bt.add('iron', new THREE.SphereGeometry(0.13, 8, 6).translate(hook.x, hook.y, hook.z), TONE.iron);
        bt.add('iron', tube([P(hook.x, hook.y - 0.1, hook.z), P(hook.x + 0.1, hook.y - 0.28, hook.z), P(hook.x, hook.y - 0.4, hook.z), P(hook.x - 0.09, hook.y - 0.3, hook.z)], 0.026, 8, 5), TONE.iron);
        bt.add('rope', bar(tip, P(foot.x, foot.y + 0.3, foot.z), 0.012, 3), TONE.wire);
        tips.push(tip);
    }
    return tips;
}

/** Porta de teca com almofadas, soleira, maçaneta e vigia. `n` aponta para fora (x). */
export function door(bt, x, y, z, side, { open = false } = {}) {
    const f = side;
    bt.add('wood', box(0.09, 2.02, 0.98, x + f * 0.02, y + 0.12, z), 0x6e4526, 1);
    bt.add('iron', box(0.12, 0.13, 1.0, x + f * 0.05, y, z), TONE.iron);
    if (open) {
        bt.add('paint', box(0.03, 1.86, 0.78, x + f * 0.055, y + 0.16, z), 0x070707);
        const leaf = box(0.05, 1.86, 0.78, 0, 0, 0.39);
        leaf.rotateY(-f * 1.9);
        leaf.translate(x + f * 0.07, y + 0.16, z - 0.39);
        bt.add('wood', leaf, 0x9a6237, 1);
        return;
    }
    bt.add('wood', box(0.05, 1.86, 0.78, x + f * 0.055, y + 0.16, z), 0x9a6237, 1);
    for (const [py, ph] of [[0.28, 0.6], [1.02, 0.72]]) bt.add('wood', box(0.03, ph, 0.54, x + f * 0.085, y + py, z), 0x7d4d2a, 1);
    bt.add('brass', new THREE.SphereGeometry(0.035, 7, 5).translate(x + f * 0.12, y + 1.0, z + 0.32), TONE.brass);
}

/** Gaiuta de máquinas com folhas de vidro entreabertas. */
export function skylight(bt, x, y, z, w, l) {
    bt.add('wood', rbox(w, 0.62, l, x, y, z, 0.05), TONE.teak, 1);
    const n = Math.max(2, Math.round(l / 1.1));
    for (let i = 0; i < n; i++) {
        for (const s of [1, -1]) {
            const lift = (i + (s > 0 ? 0 : 1)) % 3 === 0 ? 0.42 : 0;
            const zz = z - l / 2 + (i + 0.5) * l / n;
            const leaf = [['wood', box(w * 0.56, 0.06, l / n - 0.06, w * 0.28, 0, 0), 0x86562f], ['glass', box(w * 0.4, 0.065, l / n - 0.28, w * 0.29, 0.002, 0), 0x0f1a20]];
            for (const [k, g, c] of leaf) {
                xform(g, 0, 0, 0, 0, 0, s * 0 - 0.42 + lift);
                if (s < 0) g.rotateY(Math.PI);
                g.translate(x, y + 0.62 + w * 0.2, zz);
                bt.add(k, g, c, k === 'wood' ? 1 : 0);
            }
            for (let q = -1; q <= 1; q++) {
                const rod = box(w * 0.42, 0.02, 0.02, w * 0.29, 0.075, q * 0.2);
                xform(rod, 0, 0, 0, 0, 0, -0.42 + lift);
                if (s < 0) rod.rotateY(Math.PI);
                rod.translate(x, y + 0.62 + w * 0.2, zz);
                bt.add('brass', rod, TONE.brass);
            }
        }
    }
}

/** Escada de bordo: dois banzos, degraus e corrimão. Sobe de a até b. */
export function stair(bt, a, b, w = 0.8, { rail = true } = {}) {
    const d = P(0, 0, 0).subVectors(b, a);
    const flat = Math.hypot(d.x, d.z);
    const side = P(d.z / flat * w / 2, 0, -d.x / flat * w / 2);
    const n = Math.max(3, Math.round(d.y / 0.23));
    for (const s of [1, -1]) {
        const o = side.clone().multiplyScalar(s);
        bt.add('wood', bar(P(a.x + o.x, a.y + 0.05, a.z + o.z), P(b.x + o.x, b.y + 0.02, b.z + o.z), 0.055, 4), TONE.teak, 1);
        if (rail) {
            bt.add('brass', bar(P(a.x + o.x, a.y + 0.95, a.z + o.z), P(b.x + o.x, b.y + 0.95, b.z + o.z), 0.02, 5), TONE.brass);
            for (const f of [0.02, 0.5, 0.98]) { const q = P(0, 0, 0).lerpVectors(a, b, f).add(o); bt.add('iron', bar(q, P(q.x, q.y + 0.93, q.z), 0.015, 4), TONE.trim); }
        }
    }
    const ang = Math.atan2(d.x, d.z);
    for (let i = 1; i < n; i++) {
        const q = P(0, 0, 0).lerpVectors(a, b, i / n);
        bt.add('wood', box(w - 0.06, 0.04, 0.24, q.x, q.y, q.z, ang), 0xa77b4e, 1);
    }
}

/** Escada quebra-peito vertical de ferro. */
export function ladder(bt, x, y0, y1, z, { w = 0.38, ry = 0, tilt = 0 } = {}) {
    const g = [];
    for (const s of [1, -1]) g.push(bar(P(s * w / 2, 0, 0), P(s * w / 2, y1 - y0, 0), 0.018, 4));
    for (let y = 0.3; y < y1 - y0; y += 0.32) g.push(bar(P(-w / 2, y, 0), P(w / 2, y, 0), 0.012, 3));
    for (const q of g) { if (tilt) q.rotateX(tilt); if (ry) q.rotateY(ry); q.translate(x, y0, z); bt.add('iron', q, TONE.iron); }
}

/** Roda do leme, bitácula e telégrafo de máquinas (z = parede da casa do leme olhando para +Z). */
export function bridgeGear(bt, x, y, z) {
    const wheel = new THREE.TorusGeometry(0.52, 0.035, 7, 26).translate(x, y + 1.05, z - 0.55);
    bt.add('wood', wheel, 0x7b4a26, 1);
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        bt.add('wood', bar(P(x, y + 1.05, z - 0.55), P(x + Math.cos(a) * 0.7, y + 1.05 + Math.sin(a) * 0.7, z - 0.55), 0.022, 5), 0x7b4a26, 1);
    }
    bt.add('brass', lathe([[0.07, 0], [0.08, 0.06], [0, 0.08]], 10).rotateX(Math.PI / 2).translate(x, y + 1.05, z - 0.53), TONE.brass);
    bt.add('wood', box(0.3, 1.0, 0.3, x, y, z - 0.35), 0x7b4a26, 1);
    binnacle(bt, x, y, z + 0.3);
    telegraph(bt, x + 1.35, y, z + 0.1);
    telegraph(bt, x - 1.35, y, z + 0.1);
}

export function binnacle(bt, x, y, z) {
    bt.add('wood', lathe([[0.24, 0], [0.22, 0.1], [0.17, 0.2], [0.19, 0.9], [0.25, 0.98]], 12, x, y, z), 0x7b4a26, 1);
    bt.add('brass', lathe([[0.26, 0], [0.26, 0.08], [0.24, 0.2], [0.15, 0.34], [0.05, 0.4], [0.05, 0.46], [0, 0.48]], 14, x, y + 0.98, z), TONE.brass);
    for (const s of [1, -1]) bt.add('iron', new THREE.SphereGeometry(0.09, 9, 7).translate(x + s * 0.34, y + 0.95, z), 0x5a2320);
}

export function telegraph(bt, x, y, z) {
    bt.add('brass', lathe([[0.17, 0], [0.12, 0.08], [0.06, 0.2], [0.06, 0.85], [0.1, 0.92]], 12, x, y, z), TONE.brass);
    const face = new THREE.CylinderGeometry(0.2, 0.2, 0.11, 18).rotateX(Math.PI / 2).translate(x, y + 1.1, z);
    bt.add('brass', face, TONE.brass);
    for (const s of [1, -1]) bt.add('paint', new THREE.CircleGeometry(0.165, 18).rotateY(s > 0 ? 0 : Math.PI).translate(x, y + 1.1, z + s * 0.057), 0xe8e2d2);
    bt.add('brass', bar(P(x + 0.12, y + 1.1, z), P(x + 0.16, y + 1.42, z), 0.018, 5), TONE.brass);
}

/** Toldo de lona com catenária entre os ferros e bainha recortada. */
export function awning(bt, x0, x1, z0, z1, y, { sag = 0.1, posts = true, y0 = null, color = 0xcfc5ab, scallop = 0.16 } = {}) {
    const nx = 12;
    const nz = Math.max(6, Math.round((z1 - z0) * 1.6));
    const g = grid(nz, nx, (u, v) => {
        const x = lerp(x0, x1, v);
        const z = lerp(z0, z1, u);
        const bays = Math.max(1, Math.round((z1 - z0) / 2.4));
        const s = Math.abs(Math.sin(u * Math.PI * bays));
        return [x, y + 0.22 * (1 - (2 * v - 1) ** 2) - s * sag * (0.5 + 0.5 * Math.sin(v * Math.PI)), z];
    }, true);
    bt.add('canvas', g, color);
    for (const [xx, f] of [[x0, false], [x1, true]]) {
        const h = grid(nz * 2, 1, (u, v) => [xx + (f ? 1 : -1) * v * 0.03, y - v * (scallop * (0.7 + 0.3 * Math.abs(Math.sin(u * (z1 - z0) * 5)))) - Math.abs(Math.sin(u * Math.PI * Math.max(1, Math.round((z1 - z0) / 2.4)))) * sag * 0.5, lerp(z0, z1, u)], !f);
        bt.add('canvas', h, color);
    }
    if (!posts) return;
    for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / Math.max(1, Math.round((z1 - z0) / 2.4))) {
        for (const x of [x0, x1]) bt.add('paint', bar(P(x, y0, z), P(x, y, z), 0.028, 6), TONE.trim);
        bt.add('paint', bar(P(x0, y + 0.02, z), P((x0 + x1) / 2, y + 0.22, z), 0.022, 4), TONE.trim);
        bt.add('paint', bar(P(x1, y + 0.02, z), P((x0 + x1) / 2, y + 0.22, z), 0.022, 4), TONE.trim);
    }
}

/** Trouxa de pano amarrada (furoshiki). */
export function bundle(bt, x, y, z, r, color, rnd) {
    const g = new THREE.IcosahedronGeometry(r, 2);
    const p = g.attributes.position;
    const a = rnd() * 6;
    for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const w = 1 + 0.1 * Math.sin(vx * 9 / r * 0.5 + a) * Math.cos(vz * 7 / r * 0.5 + a) + 0.05 * Math.sin(vy * 16 / r * 0.5);
        const flat = vy < -r * 0.55 ? -r * 0.55 : vy;
        p.setXYZ(i, vx * w * 1.12, flat * 0.86 * w, vz * w);
    }
    g.computeVertexNormals();
    g.rotateY(rnd() * 6);
    g.translate(x, y + r * 0.48, z);
    bt.add('canvas', g, color);
    for (const s of [1, -1]) {
        const k = new THREE.ConeGeometry(r * 0.16, r * 0.5, 5);
        k.rotateZ(s * 1.0);
        k.rotateY(a);
        k.translate(x + Math.cos(a) * s * r * 0.16, y + r * 1.38, z - Math.sin(a) * s * r * 0.16);
        bt.add('canvas', k, color);
    }
}

/** Cesto-mala de vime (yanagi-gōri) amarrado com corda. */
export function hamper(bt, x, y, z, w, h, d, ry, tone) {
    const add = (k, g, c, uv) => { g.rotateY(ry); g.translate(x, y, z); bt.add(k, g, c, uv); };
    const b = rbox(w, h * 0.55, d, 0, 0, 0, 0.05);
    const t = rbox(w + 0.03, h * 0.5, d + 0.03, 0, h * 0.5, 0, 0.05);
    add('burlap', b, tone, 1);
    add('burlap', t, tone, 1);
    for (const k of [-0.25, 0.25]) {
        add('rope', box(0.022, h + 0.02, d + 0.06, k * w, 0, 0), 0x7d683f);
    }
    add('rope', box(w + 0.06, h + 0.02, 0.022, 0, 0, 0), 0x7d683f);
}

/** Baú de madeira com cantoneiras. */
export function trunk(bt, x, y, z, w, h, d, ry, tone) {
    const add = (k, g, c, uv) => { g.rotateY(ry); g.translate(x, y, z); bt.add(k, g, c, uv); };
    add('wood', rbox(w, h, d, 0, 0, 0, 0.025), tone, 1);
    for (const s of [1, -1]) add('iron', box(0.04, h + 0.02, d + 0.02, s * w * 0.32, -0.004, 0), TONE.iron);
    add('brass', box(0.09, 0.1, 0.02, 0, h * 0.62, d / 2 + 0.005), TONE.brass);
}

/** Varal com roupa: calças, camisas e panos com barriga de vento. */
export function laundry(bt, a, b, rnd, n = 7) {
    bt.add('rope', cable(a, b, 0.22, 0.008, 12), TONE.hemp);
    const d = P(0, 0, 0).subVectors(b, a);
    const ang = Math.atan2(d.x, d.z);
    for (let i = 0; i < n; i++) {
        const f = (i + 0.7) / (n + 0.4);
        const w = 0.42 + rnd() * 0.4;
        const h = 0.55 + rnd() * 0.5;
        const ph = rnd() * 6;
        const y = lerp(a.y, b.y, f) - Math.sin(f * Math.PI) * 0.22;
        const g = grid(7, 7, (u, v) => {
            const hang = 1 - v;
            const neck = 1 - 0.14 * Math.sin(v * Math.PI);
            return [(0.05 + 0.13 * hang) * Math.sin(hang * 2.4 + ph) + 0.03 * Math.sin(u * 9 + ph), -hang * h * (0.94 + 0.06 * Math.sin(u * 7 + ph)), (u - 0.5) * w * neck];
        });
        g.rotateY(ang);
        g.translate(lerp(a.x, b.x, f), y, lerp(a.z, b.z, f));
        bt.add('canvas', g, [0xd9d4c6, 0xb8b9b4, 0x35456a, 0x8a8578, 0x5a4a44, 0xcfc4a8][Math.floor(rnd() * 6)]);
    }
}

/** Galinheiro de convés: ripas e telhado. */
export function coop(bt, x, y, z, ry = 0) {
    const add = (k, g, c, uv) => { g.rotateY(ry); g.translate(x, y, z); bt.add(k, g, c, uv); };
    add('wood', box(1.9, 0.08, 0.8, 0, 0.25, 0), TONE.dark, 1);
    add('wood', box(2.0, 0.06, 0.95, 0, 1.12, 0), 0x8b7355, 1);
    add('paint', box(1.8, 0.8, 0.62, 0, 0.32, -0.04), 0x0d0b09);
    for (let i = 0; i <= 15; i++) add('wood', box(0.035, 0.8, 0.03, -0.92 + i * 0.1227, 0.32, 0.36), 0x9d8462, 1);
    for (const sx of [1, -1]) for (const sz of [1, -1]) add('wood', box(0.07, 1.12, 0.07, sx * 0.92, 0, sz * 0.36), TONE.dark, 1);
}

/** Rolo de cabo no convés. */
export function coil(bt, x, y, z, r = 0.42, turns = 4) {
    for (let i = 0; i < turns; i++) {
        bt.add('rope', new THREE.TorusGeometry(r - (i % 2) * 0.05, 0.045, 5, 18).rotateX(Math.PI / 2).translate(x + Math.sin(i * 2) * 0.02, y + 0.05 + i * 0.075, z), TONE.hemp);
    }
}

/** Vigia: aro abaulado, bisel de latão e vidro recuado, num ponto do costado ou de parede. `yaw` = rumo da normal. */
export function porthole(bt, p, yaw, { r = 0.17, seg = 14, rim = TONE.black, tilt = 0 } = {}) {
    const put = (key, g, c) => { g.rotateX(Math.PI / 2 - tilt); g.rotateY(yaw); g.translate(p.x, p.y, p.z); bt.add(key, g, c); };
    put('paint', lathe([[r * 1.42, 0], [r * 1.34, 0.035], [r * 1.02, 0.045], [r * 0.94, 0.012]], seg), rim);
    put('glass', new THREE.CircleGeometry(r * 0.97, seg).rotateX(-Math.PI / 2).translate(0, 0.014, 0), 0x0c1418);
}

/** Janela de casario: caixilho de teca, vidro, montante e peitoril. `yaw` = rumo da normal. */
export function windowUnit(bt, x, y, z, yaw, { w = 0.62, h = 0.84, curtain = true } = {}) {
    const put = (key, g, c, uv = 0) => { g.rotateY(yaw); g.translate(x, y, z); bt.add(key, g, c, uv); };
    const f = 0.075;
    for (const s of [1, -1]) {
        put('wood', box(f, h + f * 2, 0.07, s * (w / 2 + f / 2), -h / 2 - f, 0.03), 0x8a5a33, 1);
        put('wood', box(w, f, 0.07, 0, s * (h / 2 + f / 2) - f / 2, 0.03), 0x8a5a33, 1);
    }
    put('wood', box(w + 0.24, 0.045, 0.13, 0, -h / 2 - f - 0.045, 0.06), 0x8a5a33, 1);
    put('wood', box(w, 0.035, 0.045, 0, 0.02, 0.03), 0x8a5a33, 1);
    put('glass', new THREE.PlaneGeometry(w, h).translate(0, 0, 0.022), 0x10191d);
    if (curtain) for (const s of [1, -1]) put('canvas', new THREE.PlaneGeometry(w * 0.2, h * 0.96).translate(s * w * 0.39, 0, 0.026), 0x9d9480);
}

/** Âncora patente (sem cepo) alojada no escovém: cruz encostada na chapa, patas abertas. */
export function stockless(bt, p, n, k = 1) {
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, n), up, n).setPosition(p);
    const add = (g, c = 0x2a2523) => { g.scale(k, k, k); g.applyMatrix4(m); bt.add('iron', g, c); };
    add(lathe([[0.3, -0.1], [0.46, 0.0], [0.5, 0.08], [0.42, 0.14], [0.3, 0.1], [0.27, -0.3]], 18).rotateX(Math.PI / 2).translate(0, 0.62, 0), 0x1c1b1b);
    add(bar(P(0, 0.65, -0.25), P(0, -0.35, 0.16), 0.11, 8));
    add(rbox(0.95, 0.3, 0.34, 0, -0.62, 0.17, 0.08));
    for (const s of [1, -1]) {
        const sh = new THREE.Shape();
        sh.moveTo(-0.16, 0); sh.lineTo(0.17, 0); sh.quadraticCurveTo(0.24, 0.6, 0.0, 1.05); sh.quadraticCurveTo(-0.15, 0.6, -0.16, 0);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 5 });
        g.translate(s * 0.34, -0.45, 0.08);
        add(g);
    }
}

