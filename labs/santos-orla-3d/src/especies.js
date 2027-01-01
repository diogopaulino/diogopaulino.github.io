/**
 * Espécies dos canteiros do jardim da praia, na lista que a Prefeitura publicou ao replantar a
 * orla: clorofito, vedélia, guaimbê, primavera, azaleia roxa, acalifa, dracena vermelha,
 * hemerocale, alamanda, camarão e a palmeira buriti.
 *
 * Medidas em metros, de plantas adultas de canteiro, base na origem. Cada espécie sai em duas
 * malhas com a mesma semente: poucas folhas grandes ao longe e a folhagem completa de perto.
 * Ângulo entre folhas vizinhas: 137,5°, a filotaxia das rosetas.
 */
import * as THREE from 'three';
import { seeded, lerp, clamp } from '../../shared/gfx/core.js';
import { PlantBuilder } from './flora.js';

const GOLD = 2.39996;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Luz de moita: normal para fora do volume e sombra no miolo. */
const dome = (h, low = 0.45) => (x, y, z) => {
    const n = V(x, y * 0.8 + 0.3, z).normalize();
    return { nx: n.x, ny: n.y, nz: n.z, shade: lerp(low, 1.12, clamp(y / h, 0, 1)), wind: clamp(0.21 + y * 0.12, 0.21, 0.36) };
};
const shift = (rnd, tone, k = 0.3) => { const s = 1 - k / 2 + rnd() * k; return tone.map((v) => v * s); };

/** Folha comprida que sobe e tomba: duas lâminas emendadas no ponto alto. */
function strap(b, rnd, x, y, z, { cell = 'lamina', len, wid, yaw, pitch, fall, lit, tone }) {
    const a = len * 0.5, bend = pitch - fall;
    b.leaf(cell, x, y, z, { len: a, wid, yaw, pitch, fold: 0.16, sag: 0.02, lit, tone });
    b.leaf(cell, x + Math.sin(yaw) * Math.cos(pitch) * a, y + Math.sin(pitch) * a - a * 0.02, z + Math.cos(yaw) * Math.cos(pitch) * a,
        { len: a * 1.1, wid: wid * 0.86, yaw, pitch: bend, fold: 0.12, sag: 0.18, lit, tone });
}
function flower(b, rnd, x, y, z, { petals = 5, r = 0.03, wid = r * 0.9, open = 0.35, lit, tone, eye }) {
    const spin = rnd() * 6.3;
    for (let k = 0; k < petals; k++) b.leaf('petala', x, y, z, { len: r, wid, yaw: spin + (k / petals) * 6.283, pitch: open, fold: 0.05, sag: 0.1, lit, tone });
    if (eye) b.leaf('petala', x, y + 0.004, z - r * 0.2, { len: r * 0.42, wid: r * 0.42, yaw: 0, pitch: 0.1, fold: 0, sag: 0, lit, tone: eye });
}
/** Moita: folhas na casca de um elipsoide irregular, com flor por cima quando houver. */
function bush(b, rnd, near, { h, r, n, len, wid, cell = 'folha', tone, bloom = 0, onBloom, flat = 1, droop = 0, core = [0.95, 0.95, 0.95] }) {
    const lit = dome(h), count = Math.round(near ? n : n * 0.26), grow = near ? 1 : 1.75;
    // miolo de ramos: cachos cruzados que fecham a moita por dentro
    const deep = (x, y, z) => { const l = lit(x, y, z); return { ...l, shade: core.map((v) => v * l.shade * 0.85) }; };
    const turns = near ? 9 : 6, side = Math.min(r * 1.8, h * 1.6);
    for (let i = 0; i < turns; i++) b.card('arbusto', Math.sin(i * GOLD) * r * 0.28, h * (0.36 + (i / turns) * 0.24), Math.cos(i * GOLD) * r * 0.28, side * (0.82 + rnd() * 0.2), (rnd() - 0.5) * 1.1, i * GOLD, rnd() * 6.283, deep, i < 3);
    for (let i = 0; i < count; i++) {
        const yn = lerp(-0.7, 0.99, (i + 0.5) / count), phi = i * GOLD, rr = Math.sqrt(1 - yn * yn) ** flat;
        // galhos que escapam da forma e miolo cheio atrás da casca
        const k = (0.72 + rnd() * 0.3) * (rnd() < 0.08 ? 1.18 : 1);
        const x = Math.sin(phi) * rr * r * k, z = Math.cos(phi) * rr * r * k, y = Math.max(0.02, h * (0.5 + yn * 0.48 * k));
        if (onBloom && yn > -0.4 && rnd() < bloom) onBloom(x * 1.04, y * 1.03, z * 1.04, phi, lit);
        else b.leaf(cell, x, y, z, { len: len * grow * (0.8 + rnd() * 0.45), wid: wid * grow * (0.85 + rnd() * 0.35), yaw: phi + (rnd() - 0.5) * 1.5, pitch: yn * 0.9 + 0.25 - droop + (rnd() - 0.5) * 0.7, roll: (rnd() - 0.5) * 0.9, lit, tone: shift(rnd, tone) });
    }
    return lit;
}

const SPECIES = {
    /** Forração rasteira de flor amarela. */
    vedelia(b, rnd, near) {
        const lit = dome(0.2, 0.55), n = near ? 210 : 52, k = near ? 1 : 1.9;
        for (let i = 0; i < 3; i++) b.card('arbusto', 0, 0.045 + i * 0.03, 0, 1.0 - i * 0.12, -1.5 + (i - 1) * 0.1, i * 2, i * 1.3, lit, false);
        for (let i = 0; i < n; i++) {
            const r = Math.sqrt((i + 0.5) / n) * 0.5, a = i * GOLD, y = 0.05 + (1 - r * 1.5) * 0.09 + rnd() * 0.07;
            b.leaf(rnd() < 0.4 ? 'folhaClara' : 'folha', Math.sin(a) * r, y, Math.cos(a) * r, { len: 0.075 * k, wid: 0.042 * k, yaw: rnd() * 6.3, pitch: 0.2 + rnd() * 0.6, lit, tone: shift(rnd, [0.85, 1.12, 0.6]) });
            if (rnd() < (near ? 0.11 : 0.16)) flower(b, rnd, Math.sin(a) * r, y + 0.055, Math.cos(a) * r, { petals: near ? 8 : 4, r: 0.024 * k, lit, tone: [0.98, 0.58, 0.03], eye: near ? [0.8, 0.45, 0.04] : null });
        }
        return [0.22, 0.5];
    },
    /** Fitas arqueadas de borda branca. */
    clorofito(b, rnd, near) {
        const lit = dome(0.26, 0.5), tufts = near ? 6 : 4, n = near ? 17 : 8;
        for (let t = 0; t < tufts; t++) {
            const ra = t ? 0.3 : 0, a = t * GOLD * 1.7, x = Math.sin(a) * ra, z = Math.cos(a) * ra;
            for (let i = 0; i < n; i++) {
                const age = i / n, yaw = i * GOLD + rnd() * 0.3;
                strap(b, rnd, x, 0.02, z, { len: 0.3 + rnd() * 0.1, wid: near ? 0.024 : 0.04, yaw, pitch: lerp(1.35, 0.5, age), fall: 1.1 + rnd() * 0.4, lit, tone: i % 3 ? [1.5, 1.62, 1.1] : [0.8, 1.12, 0.6] });
            }
        }
        return [0.3, 0.5];
    },
    /** Touceira de folha em fita com lírios laranja na haste. */
    hemerocale(b, rnd, near) {
        const lit = dome(0.5, 0.45), tufts = near ? 5 : 3, n = near ? 18 : 9;
        for (let t = 0; t < tufts; t++) {
            const ra = t ? 0.27 : 0, a = t * 1.7, x = Math.sin(a) * ra, z = Math.cos(a) * ra;
            for (let i = 0; i < n; i++) strap(b, rnd, x, 0.02, z, { len: 0.52 + rnd() * 0.16, wid: near ? 0.026 : 0.045, yaw: i * GOLD + rnd() * 0.4, pitch: lerp(1.45, 0.85, i / n), fall: 0.9 + rnd() * 0.4, lit, tone: shift(rnd, [0.95, 1.2, 0.55]) });
            const fx = x + (rnd() - 0.5) * 0.12, fz = z + (rnd() - 0.5) * 0.12, h = 0.56 + rnd() * 0.16;
            b.tube([V(x, 0.05, z), V((x + fx) / 2, h * 0.6, (z + fz) / 2), V(fx, h, fz)], [0.006, 0.005, 0.004], 'folha', { segs: 3, w0: 0.2, w1: 0.32, cast: false });
            flower(b, rnd, fx, h, fz, { petals: 6, r: 0.075, wid: 0.034, open: 0.75, lit, tone: [1.15, 0.45, 0.06] });
        }
        return [0.62, 0.5];
    },
    /** Folhas enormes e recortadas em pecíolos longos. */
    guaimbe(b, rnd, near) {
        const lit = dome(0.95, 0.42), n = near ? 15 : 9, lobes = near ? 8 : 5;
        for (let i = 0; i < n; i++) {
            const age = i / n, yaw = i * GOLD, up = lerp(1.35, 0.42, age), L = 0.5 + 0.3 * rnd(), c = Math.cos(up) * L, h = 0.12 + Math.sin(up) * L;
            const ex = Math.sin(yaw) * c, ez = Math.cos(yaw) * c;
            b.tube([V(0, 0.05, 0), V(ex * 0.45, h * 0.66, ez * 0.45), V(ex, h, ez)], [0.015, 0.011, 0.008], 'folhaClara', { segs: near ? 5 : 3, w0: 0.2, w1: 0.28, cast: false });
            // lâmina: lobos dos dois lados da nervura, menores na ponta
            const tilt = -0.35 - 0.4 * age, size = 0.4 + rnd() * 0.12, tone = shift(rnd, [0.72, 0.98, 0.5]);
            for (let k = 0; k < lobes; k++) {
                const u = k / lobes, px = ex + Math.sin(yaw) * size * u * 0.75, pz = ez + Math.cos(yaw) * size * u * 0.75, py = h + tilt * size * u * 0.4;
                for (const s of [-1, 1]) b.leaf('folha', px, py, pz, { len: size * lerp(0.72, 0.36, u), wid: size * (near ? 0.17 : 0.27), yaw: yaw + s * lerp(1.95, 0.45, u), pitch: tilt * 0.5 + 0.12, roll: s * 0.2, fold: 0.1, sag: 0.16, lit, tone });
            }
        }
        return [1.05, 0.62];
    },
    /** Primavera: galhos em arco cobertos de brácteas rosa-choque. */
    primavera(b, rnd, near) {
        const tone = [0.86, 0.07, 0.36], n = near ? 620 : 560;
        bush(b, rnd, near, { h: 1.25, r: 0.78, n, len: 0.07, wid: 0.045, tone: [0.78, 1.02, 0.55], bloom: 0.62, onBloom: (x, y, z, phi, lit) => {
            const k = near ? 1 : 2.4, spin = rnd() * 6.3;
            for (let q = 0; q < 3; q++) b.leaf('petala', x, y, z, { len: 0.05 * k, wid: 0.045 * k, yaw: spin + q * 2.09, pitch: 0.5 + rnd() * 0.5, fold: 0.18, sag: 0, lit, tone: shift(rnd, tone) });
        } });
        for (let i = 0; i < 5; i++) {
            const a = i * GOLD + 0.4;
            b.tube([V(0, 0, 0), V(Math.sin(a) * 0.3, 0.75, Math.cos(a) * 0.3), V(Math.sin(a) * 0.72, 0.98, Math.cos(a) * 0.72)], [0.02, 0.013, 0.005], 'barkTree', { segs: 4, w1: 0.15 });
        }
        return [1.3, 0.8];
    },
    /** Azaleia roxa: moita baixa e fechada. */
    azaleia(b, rnd, near) {
        bush(b, rnd, near, { h: 0.68, r: 0.47, n: 330, len: 0.052, wid: 0.024, tone: [0.62, 0.86, 0.5], flat: 0.8, bloom: 0.36,
            onBloom: (x, y, z, phi, lit) => flower(b, rnd, x, y, z, { petals: near ? 5 : 3, r: near ? 0.034 : 0.075, open: 0.5, lit, tone: shift(rnd, [0.56, 0.1, 0.5]) }) });
        return [0.68, 0.48];
    },
    /** Acalifa: folha larga cor de cobre. */
    acalifa(b, rnd, near) {
        bush(b, rnd, near, { h: 0.92, r: 0.5, n: 260, len: 0.13, wid: 0.082, cell: 'petala', tone: [0.4, 0.085, 0.06], core: [1.5, 0.28, 0.3], droop: 0.35 });
        return [0.92, 0.5];
    },
    /** Dracena vermelha: varas com um penacho de folhas vinho na ponta. */
    dracena(b, rnd, near) {
        const lit = dome(1.2, 0.5), canes = near ? 6 : 5, n = near ? 20 : 9;
        for (let c = 0; c < canes; c++) {
            const a = c * GOLD, r = c ? 0.1 + rnd() * 0.18 : 0, h = 0.34 + rnd() * 0.62, x = Math.sin(a) * r, z = Math.cos(a) * r;
            b.tube([V(x * 0.7, 0, z * 0.7), V(x, h, z)], [0.013, 0.011], 'barkTree', { segs: 5, w1: 0.14 });
            for (let i = 0; i < n; i++) {
                const age = i / n;
                strap(b, rnd, x, h + 0.05 - age * 0.24, z, { cell: 'petala', len: 0.36 + rnd() * 0.12, wid: near ? 0.055 : 0.09, yaw: i * GOLD + c, pitch: lerp(1.3, 0.1, age), fall: 0.35 + rnd() * 0.35, lit, tone: shift(rnd, i % 5 ? [0.24, 0.03, 0.058] : [0.62, 0.075, 0.16]) });
            }
        }
        return [1.3, 0.5];
    },
    /** Alamanda: trombetas amarelas. */
    alamanda(b, rnd, near) {
        bush(b, rnd, near, { h: 0.85, r: 0.55, n: 300, len: 0.085, wid: 0.032, cell: 'folhaClara', tone: [0.8, 1.02, 0.55], bloom: 0.13,
            onBloom: (x, y, z, phi, lit) => flower(b, rnd, x, y, z, { petals: 5, r: near ? 0.05 : 0.085, wid: near ? 0.046 : 0.08, open: 0.62, lit, tone: [1.05, 0.62, 0.03] }) });
        return [0.85, 0.55];
    },
    /** Camarão: espigas de brácteas amarelas em pé. */
    camarao(b, rnd, near) {
        const lit = bush(b, rnd, near, { h: 0.55, r: 0.45, n: 230, len: 0.1, wid: 0.045, tone: [0.66, 0.9, 0.5] });
        for (let i = 0; i < 16; i++) {
            const a = i * GOLD, r = Math.sqrt((i + 0.5) / 16) * 0.4, y = 0.62 - r * 0.5;
            for (let k = 0; k < (near ? 9 : 3); k++) b.leaf('petala', Math.sin(a) * r, y + k * (near ? 0.012 : 0.036), Math.cos(a) * r, { len: (near ? 0.034 : 0.06) * (1 - k * 0.05), wid: near ? 0.026 : 0.05, yaw: k * 1.57 + a, pitch: 0.85, fold: 0.1, sag: 0, lit, tone: [0.95, 0.5, 0.04] });
        }
        return [0.75, 0.46];
    },
    /** Buriti: estipe liso e leques redondos de folíolos pendentes. */
    buriti(b, rnd, near) {
        const H = 5.2 + rnd() * 1.4, top = V(0.1, H, 0.06), fans = near ? 19 : 14, rays = near ? 34 : 15;
        const pts = [], rad = [], steps = near ? 40 : 6;
        for (let i = 0; i <= steps; i++) { const t = i / steps; pts.push(V(top.x * t * t, H * t, top.z * t * t)); rad.push(0.19 - 0.035 * t + 0.07 * Math.exp(-t * 14) + (near ? (i % 2) * 0.005 : 0)); }
        b.tube(pts, rad, 'barkPalm', { segs: near ? 14 : 8, w1: 0.1, repeat: 4, shade0: 0.85, shade1: 1.05 });
        const lit = (x, y, z) => { const n = V(x, y - H - 0.1, z).normalize(); return { nx: n.x, ny: n.y * 0.8 + 0.25, nz: n.z, shade: lerp(0.6, 1.1, clamp((y - H + 1.6) / 3, 0, 1)), wind: clamp(0.4 + Math.hypot(x, z) * 0.16, 0.4, 0.75) }; };
        for (let i = 0; i < fans; i++) {
            const age = i / (fans - 1), yaw = i * GOLD, up = lerp(1.35, -0.45, age ** 0.9), L = 1.25 + rnd() * 0.3;
            const dir = V(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)), end = top.clone().addScaledVector(dir, L).add(V(0, -0.16 * (1 - Math.sin(up)), 0));
            b.tube([top.clone(), top.clone().addScaledVector(dir, L * 0.55), end], [0.036, 0.024, 0.015], 'folhaClara', { segs: near ? 5 : 3, w0: 0.2, w1: 0.5 });
            const side = V(Math.cos(yaw), 0, -Math.sin(yaw)), dry = age > 0.93;
            for (let k = 0; k < rays; k++) {
                // leque de 300°, a ponta de cada folíolo cai
                const a = lerp(-2.6, 2.6, k / (rays - 1)), d = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize();
                strap(b, rnd, end.x, end.y, end.z, { cell: dry ? 'laminaSeca' : 'lamina', len: (0.95 - 0.16 * Math.abs(a) / 2.6) * (0.92 + rnd() * 0.14), wid: near ? 0.06 : 0.13, yaw: Math.atan2(d.x, d.z), pitch: Math.asin(clamp(d.y, -1, 1)), fall: 0.7 + rnd() * 0.3, lit, tone: dry ? 0.95 : shift(rnd, [0.9, 1.08, 0.7], 0.2) });
            }
        }
        return [H + 1.6, 2.1];
    }
};
export const SPECIES_NAMES = Object.keys(SPECIES);

export function speciesKit(name, seed, near) {
    const make = (detail) => {
        const b = new PlantBuilder(), [h, r] = SPECIES[name](b, seeded(seed * 131 + 7), detail);
        return b.build(h, r);
    };
    const kit = make(false);
    if (near) {
        kit.geometry.userData.near = make(true).geometry;
        if (name !== 'buriti') kit.geometry.userData.nearReach = 0.5;
    }
    return kit;
}

/** Combinações de canteiro: planta do miolo, bordadura e distância entre mudas (m). */
export const BEDS = [
    { core: 'dracena', edge: 'clorofito', gap: 0.6 },
    { core: 'hemerocale', edge: 'vedelia', gap: 0.52 },
    { core: 'primavera', edge: 'vedelia', gap: 0.95 },
    { core: 'guaimbe', edge: 'clorofito', gap: 0.85 },
    { core: 'acalifa', edge: 'vedelia', gap: 0.62 },
    { core: 'azaleia', edge: 'clorofito', gap: 0.56 },
    { core: 'camarao', edge: 'vedelia', gap: 0.55 },
    { core: 'alamanda', edge: 'clorofito', gap: 0.66 }
];
