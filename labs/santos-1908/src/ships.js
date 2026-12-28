/**
 * ships — estaleiro do porto: vapor misto, veleiro, rebocador, catraia e chata.
 *
 * Todo casco sai de hull.js; as ferragens, de deckgear.js. O arranjo do vapor (K03, K05) é descrito em
 * metros do Kasato Maru (123,4 × 15,4 m) e escalado por L e B para os outros navios.
 * `detail` 2/1/0 controla só a densidade (enfrechates, segmentos, elos), nunca a silhueta.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, seeded, fbm2 } from '../../shared/gfx/core.js';
import { Batch, box, rbox, cyl, bar, cable, lathe, P } from './kit.js';
import { surface } from './surface.js';
import { makeHull, hullPoint, hullPatch, sternPatch, markMaterial, grid, CELL } from './hull.js';
import * as G from './deckgear.js';

const T = G.TONE;
let own = null;

/** Materiais só dos navios: costado com faixa molhada na linha d'água e as marcas pintadas. */
export function shipMats(mats, tier) {
    if (own) return own;
    own = {
        ...mats,
        hull: surface('own:costado', { size: [7.2, 4.8], streak: 0.24, macro: 0.24, side: THREE.DoubleSide, env: 0.9, wet: [0.25, 1.15, 0.85] }),
        planks: surface('dark_wooden_planks', { size: 2, macro: 0.2, streak: 0.2, side: THREE.DoubleSide, wet: [0.1, 0.55, 0.8] }),
        name: markMaterial('KASATO MARU', tier),
        marks: markMaterial('', tier)
    };
    return own;
}

/** Batch que troca materiais finos por parecidos: navio de fundo sai em 6 ou 7 chamadas. */
export function slim(mats, map) {
    const bt = new Batch(mats);
    const add = bt.add.bind(bt);
    bt.add = (key, geo, color, uv) => {
        const to = map[key] || key;
        return add(to, geo, color, mats[to].userData.size ? (uv || (key !== to ? 1 : 0)) : 0);
    };
    return bt;
}
export const FAR = { iron: 'paint', brass: 'paint', rope: 'paint', burlap: 'canvas', glass: 'paint', steel: 'hull', woodDark: 'wood', deck: 'wood', zinc: 'paint' };

/** Pinta por vértice: fn(x, y, z, cor) altera a cor recebida. */
function shade(geo, base, fn) {
    const p = geo.attributes.position;
    const a = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        c.set(base);
        fn(p.getX(i), p.getY(i), p.getZ(i), c);
        c.toArray(a, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return geo;
}

/** Casco, convés, trincanizes, talabardão, buçarda e verdugo de um makeHull. */
function plate(bt, h, { hullKey = 'hull', deckKey = 'deck', deckColor = 0xffffff, cap = T.teak, step = 1.2, stays = true, inner = 0xcfc6b2 } = {}) {
    bt.add(hullKey, h.hull);
    for (const g of h.decks) bt.add(deckKey, g, deckColor);
    for (const g of h.gutters) bt.add('steel', g, 0x57504a);
    for (const g of h.walls) bt.add('steel', g, inner);
    const run = (a, b, y, w, th, inset, key, color) => {
        const n = Math.max(3, Math.round((b - a) / 2.2));
        for (const s of [1, -1]) {
            const sec = [[-w, 0], [-w, th], [0.05, th], [0.05, 0]];
            bt.add(key, grid(n, 3, (u, v) => {
                const z = lerp(a, b, u);
                const [dx, dy] = sec[Math.round(v * 3)];
                const yy = y(z);
                return [s * Math.max(0, h.halfBAt(z, yy) - inset + dx), yy + dy, z, z / 2, dx + dy];
            }, s < 0), color, key === 'wood' ? 1 : 0);
        }
    };
    for (const [a, b] of h.wells) {
        if (h.bulwark < 0.3) continue;
        run(a + 0.02, b - 0.02, h.topYAt, 0.2, 0.06, 0, 'wood', cap);
        if (!stays) continue;
        for (let z = a + 0.8; z < b - 0.4; z += step) for (const s of [1, -1]) {
            const y = h.deckYAt(z);
            const x = h.halfBAt(z, y);
            bt.add('paint', bar(P(s * (x - 0.06), y + h.bulwark - 0.05, z), P(s * (x - 0.34), y + 0.02, z), 0.022, 4), inner);
        }
    }
    // verdugo na altura do convés
    run(-h.L * 0.47, h.L * 0.485, (z) => h.deckYAt(z) - 0.16, 0.0, 0.11, -0.01, 'paint', T.black);
}

/** Antepara da quebra do castelo ou do tombadilho. */
function bulkhead(bt, h, z, dir, y0, y1, color) {
    const w = (y) => h.halfBAt(z, y) - 0.02;
    bt.add('steel', grid(6, 2, (u, v) => {
        const y = lerp(y0, y1, v);
        const x = lerp(-w(y), w(y), u);
        return [x, y, z, x / 7.2, y / 4.8];
    }, dir < 0), color);
}

/** Casario retangular: paredes de chapa, cantoneira, cobertura com aba e janelas/portas. */
function house(bt, { x = 0, z0, z1, w, y0, y1, over = 0.12, roof = 0x9d9480, doors = [], step = 2.1, windows = true, winY = 0.56, key = 'steel', color = T.house }) {
    const d = z1 - z0;
    const zc = (z0 + z1) / 2;
    const H = y1 - y0;
    bt.add(key, box(w, H, d, x, y0, zc), color, 1);
    bt.add('paint', box(w + over * 2, 0.09, d + over * 2, x, y1 - 0.02, zc), T.trim);
    bt.add('canvas', box(w + over * 2 - 0.1, 0.02, d + over * 2 - 0.1, x, y1 + 0.07, zc), roof);
    bt.add('paint', box(w + 0.05, 0.14, d + 0.05, x, y0, zc), 0x5a4636);
    for (const sx of [1, -1]) for (const z of [z0, z1]) bt.add('paint', bar(P(x + sx * w / 2, y0, z), P(x + sx * w / 2, y1, z), 0.035, 5), T.trim);
    for (const s of [1, -1]) {
        for (const [dz, open, only] of doors) if (!only || only === s) G.door(bt, x + s * w / 2, y0, dz, s, { open });
        if (!windows) continue;
        const n = Math.max(1, Math.floor((d - 1.0) / step));
        for (let i = 0; i < n; i++) {
            const z = zc + (i - (n - 1) / 2) * step;
            if (doors.some(([dz, , only]) => (!only || only === s) && Math.abs(dz - z) < 1.0)) continue;
            G.windowUnit(bt, x + s * w / 2, y0 + H * winY + 0.1, z, s * Math.PI / 2);
        }
    }
}

/** Chaminé: chapa em anéis, cintas, faixa, capuz, tubo de vapor com apito, escada e estais. */
function funnel(bt, { z, y0, h, r, rake, base, band, top, seg = 30, guyY, guyX }) {
    const n = seg;
    const lean = Math.tan(rake);
    const H = h;
    const ring = (a, b, ra, color, key = 'steel') => {
        const rows = Math.max(1, Math.round((b - a) / 0.55));
        const g = grid(n, rows, (u, v) => {
            const y = lerp(a, b, v);
            const t = u * Math.PI * 2;
            return [Math.sin(t) * ra, y0 + y, z + Math.cos(t) * ra * 1.12 - lean * y, (u * ra * 6.8) / 7.2, y / 4.8];
        }, true);
        shade(g, color, (x, y, zz, c) => {
            // fuligem que escorre da boca
            const a1 = Math.atan2(x, zz - z);
            const soot = smoothstep(H * 0.45, H, y - y0) * (0.35 + 0.65 * fbm2(a1 * 3 + 9, (y - y0) * 0.25, 3, 0, 5));
            c.lerp(SOOT, clamp(soot * 0.75, 0, 0.8));
        });
        bt.add(key, g);
    };
    const yb = H - r * 1.55;
    ring(0, yb - r * 0.62, r, base);
    ring(yb - r * 0.62, yb, r * 1.002, band);
    ring(yb, H, r * 1.004, top);
    const hoop = (y, k, w, color) => {
        const g = new THREE.TorusGeometry(r * k, w, 5, n);
        g.rotateX(Math.PI / 2);
        g.scale(1, 1, 1.12);
        g.translate(0, y0 + y, z - lean * y);
        bt.add('paint', g, color);
    };
    for (let y = 1.7; y < H - 0.6; y += 2.1) hoop(y, 1.004, 0.035, y > yb ? top : base);
    hoop(0.12, 1.12, 0.12, base);
    hoop(H - 0.05, 1.03, 0.09, top);
    // interior escuro e tubo interno
    bt.add('paint', grid(n, 1, (u, v) => {
        const t = u * Math.PI * 2;
        const y = H - 2.2 * v;
        return [Math.sin(t) * r * 0.95, y0 + y, z + Math.cos(t) * r * 1.06 - lean * y];
    }, true), 0x0b0a0a);
    bt.add('paint', new THREE.CircleGeometry(r * 0.96, n).rotateX(-Math.PI / 2).scale(1, 1, 1.1).translate(0, y0 + H - 2.1, z - lean * H), 0x050505);
    // descarga de vapor a vante com apito, e outra menor a ré
    const pz = (y, f) => z + f * (r * 1.12 + 0.2) - lean * y;
    bt.add('paint', bar(P(0.25, y0, pz(0, 1)), P(0.25, y0 + H + 0.35, pz(H, 1)), 0.13, 10), base);
    bt.add('paint', bar(P(-0.25, y0, pz(0, -1)), P(-0.25, y0 + H + 0.1, pz(H, -1)), 0.09, 8), base);
    for (let y = 1.6; y < H; y += 2.1) bt.add('iron', box(0.42, 0.05, 0.3, 0.25, y0 + y, pz(y, 1) - 0.1), T.iron);
    const wy = y0 + H * 0.62;
    const wz = pz(H * 0.62, 1) + 0.38;
    bt.add('brass', lathe([[0.03, 0], [0.03, 0.18], [0.12, 0.2], [0.12, 0.26], [0.09, 0.28], [0.12, 0.3], [0.12, 0.72], [0, 0.8]], 10, 0.25, wy, wz), T.brass);
    bt.add('brass', bar(P(0.25, wy, pz(H * 0.62, 1)), P(0.25, wy, wz), 0.035, 5), T.brass);
    G.ladder(bt, 0.55, y0 + 0.2, y0 + H - 0.3, pz(0, -1) + 0.02, { tilt: -rake });
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0.15], [-1, 0.15]]) {
        const y = H * 0.8;
        const a = P(sx * r * 0.8, y0 + y, z + sz * r * 0.8 - lean * y);
        const b = P(sx * guyX, guyY, z + sz * 6.2);
        const c = P(0, 0, 0).lerpVectors(b, a, 0.08);
        bt.add('iron', bar(b, c, 0.032, 5), T.iron);
        bt.add('rope', bar(c, a, 0.015, 4), T.wire);
    }
    return P(0, y0 + H, z - lean * H);
}
const SOOT = new THREE.Color(0x0e0d0c);

/** Escorridos de ferrugem, sal e arranhões colados no costado. */
function weathering(bt, key, h, rnd, spots) {
    for (const [z, y, w, len, side, wash] of spots) {
        const cell = wash ? CELL.wash : CELL.streak[Math.floor(rnd() * 7)];
        const y0 = Math.max(0.15, y - len);
        bt.add(key, hullPatch(h, z - w / 2, z + w / 2, y0, y, side, cell, { nz: 2, ny: 4, off: 0.012 }));
    }
}

/**
 * Vapor misto de 1900.
 * @returns {{group: THREE.Group, hull: object, funnelTop: THREE.Vector3, boatDeckY: number, bridgeY: number, flyY: number, watch: THREE.Vector3, ensign: object}}
 */
export function buildSteamer(mats, {
    L, B, draft, freeboard, detail = 2, name = false, seed = 1, cargo = false, far = false,
    hullSide = 0x1b1b1e, hullBottom = 0x6a2a22, strake = null, line = null,
    base = 0xc08f45, band = 0xe2dccb, top = 0x171718, white = T.house, canvas = 0xcfc5ab
}) {
    const rnd = seeded(seed);
    const bt = far ? slim(mats, FAR) : new Batch(mats);
    const k = L / 123.4;
    const b = B / 15.4;
    const Z = (v) => v * k;
    const mark = name ? 'name' : 'marks';
    const h = makeHull({
        L, B, draft, freeboard, side: hullSide, bottom: hullBottom, strake, line,
        fcsle: { from: 0.855, h: 2.5 }, poop: { to: 0.115, h: 2.4 },
        stations: [34, 52, 84][detail], pts: [7, 9, 13][detail]
    });
    plate(bt, h, { step: [3.2, 1.6, 1.25][detail], stays: detail > 0 });
    const dk = h.deckYAt;
    const hb = (z) => h.halfBAt(z, dk(z));
    const seg = [8, 11, 16][detail];

    // ---------- costado ----------
    const rows = [[freeboard * 0.5, -46, 50, 2.45]];
    if (!cargo) rows.push([freeboard * 0.5 - 1.75, -30, 34, 2.45]);
    const spots = [];
    for (const [y, a, c, step] of rows) {
        for (let z = Z(a); z < Z(c); z += step * (detail ? 1 : 1.6)) {
            const yy = y + (dk(z) - freeboard) * (Math.abs(z) < Z(43) ? 1 : 0.35);
            for (const s of [1, -1]) {
                const { p, n, yaw } = hullPoint(h, z, yy, s, 0.006);
                G.porthole(bt, p, yaw, { seg: [8, 10, 16][detail], tilt: Math.asin(n.y) });
                if (rnd() < 0.55) spots.push([z, yy - 0.12, 0.5 + rnd() * 0.3, 0.9 + rnd() * 1.6, s]);
            }
        }
    }
    for (const [a, c, y] of [[46.5, 54, 6.4], [-59, -49, 5.9]]) for (let z = Z(a); z < Z(c); z += 2.0) for (const s of [1, -1]) {
        const { p, n, yaw } = hullPoint(h, z, y - 4.4 + freeboard, s, 0.006);
        G.porthole(bt, p, yaw, { seg: [8, 10, 16][detail], tilt: Math.asin(n.y) });
        if (rnd() < 0.5) spots.push([z, p.y - 0.1, 0.5, 1.2 + rnd(), s]);
    }
    // saídas d'água nos poços: portinhola com dobradiças, aberta na base
    for (const [a, c] of [[19, 42], [-46, -28]]) for (let z = Z(a); z < Z(c); z += 4.4) for (const s of [1, -1]) {
        const y = dk(z) + 0.12;
        const { p, n, yaw } = hullPoint(h, z, y + 0.27, s, 0.02);
        const g = box(1.0, 0.5, 0.035, 0, -0.25, 0);
        g.rotateX(-0.14 - Math.asin(n.y));
        g.rotateY(yaw);
        g.translate(p.x, p.y, p.z);
        bt.add('paint', g, 0x262427);
        for (const q of [-0.3, 0.3]) { const r = box(0.07, 0.16, 0.06, q, 0.16, 0.02); r.rotateY(yaw); r.translate(p.x, p.y, p.z); bt.add('iron', r, 0x3b2a22); }
        spots.push([z, y, 1.0, 2.2 + rnd() * 1.6, s]);
    }
    // embornais, descargas da máquina e escovéns
    for (let z = Z(-40); z < Z(46); z += Z(6.2)) for (const s of [1, -1]) if (rnd() < 0.8) spots.push([z + rnd() * 2, dk(z) - 0.1, 0.8 + rnd() * 1.4, 2 + rnd() * 2.2, s, rnd() < 0.35]);
    for (const [z, y] of [[-6, 1.35], [-8.4, 1.15], [3.4, 1.5]]) for (const s of [1, -1]) {
        const { p, yaw } = hullPoint(h, Z(z), y, s, 0);
        bt.add('iron', lathe([[0.2, 0], [0.2, 0.07], [0.13, 0.09], [0.11, -0.06]], 12).rotateX(Math.PI / 2).rotateY(yaw).translate(p.x, p.y, p.z), 0x2f2b29);
        spots.push([Z(z), y, 1.3, 1.1, s, true]);
    }
    for (const s of [1, -1]) {
        const hz = Z(54.6);
        const { p, n } = hullPoint(h, hz, dk(hz) - 2.1, s, 0.02);
        G.stockless(bt, p, n, 1.05);
        spots.push([hz, p.y - 0.5, 1.5, 4.6, s], [hz - 0.3, p.y - 0.4, 2.6, 3.4, s], [Z(-55), 5.4, 3, 3, s]);
        bt.add(mark, hullPatch(h, Z(59.8) - 0.24, Z(59.8) + 0.24, -2.155, 2.11, s, CELL.draft, { nz: 1, ny: 8 }));
        bt.add(mark, hullPatch(h, Z(-52.5) - 0.24, Z(-52.5) + 0.24, -2.155, 2.11, s, CELL.draft, { nz: 1, ny: 8 }));
        // marcas de defensa e de lancha a meia-nau
        for (const z of [-30, -12, 8, 26]) bt.add(mark, hullPatch(h, Z(z) - 6, Z(z) + 6, 1.0 + rnd(), 2.7 + rnd(), s, CELL.scrape, { nz: 3, ny: 2, off: 0.01 }));
        if (name) bt.add(mark, hullPatch(h, 46.6, 52.4, dk(50) - 1.12, dk(50) - 0.28, s, CELL.name, { nz: 14, ny: 2, off: 0.02 }));
    }
    if (name) bt.add(mark, sternPatch(h, 5.0, dk(-60) - 1.3, dk(-60) - 0.57, CELL.stern));
    weathering(bt, mark, h, rnd, spots);

    // leme e hélices (gêmeas, K02): só o topo aparece na esteira
    bt.add('hull', box(0.3, 6.6, 2.4, 0, -6.2, Z(-57.4)), hullBottom, 1);
    if (detail) for (const s of [1, -1]) {
        bt.add('iron', bar(P(s * 2.3, -3.7, Z(-46)), P(s * 2.3, -3.7, Z(-54)), 0.3, 8), 0x3a2a22);
        for (let i = 0; i < 3; i++) {
            const g = new THREE.SphereGeometry(1, 8, 5);
            g.scale(0.5, 1.15, 0.08);
            g.rotateY(0.6 * s);
            g.translate(0, 1.2, 0);
            g.rotateZ((i / 3) * Math.PI * 2 + 0.4);
            g.translate(s * 2.3, -3.7, Z(-54.2));
            bt.add('brass', g, 0x8a6a38);
        }
    }

    // ---------- castelo de proa ----------
    const fz = h.fcZ;
    const edge = (z, s, y, inset = 0.12) => P(s * Math.max(0.02, h.halfBAt(z, y) - inset), y, z);
    const sideRail = (a, c, step, o) => {
        for (const s of [1, -1]) {
            const pts = [];
            const n = Math.max(1, Math.round(Math.abs(c - a) / step));
            for (let i = 0; i <= n; i++) { const z = lerp(a, c, i / n); pts.push(edge(z, s, h.topYAt(z))); }
            G.railing(bt, pts, o);
        }
    };
    const rods = detail ? 3 : 2;
    const post = [2.4, 1.8, 1.35][detail];
    sideRail(fz + 0.15, L / 2 - 0.5, post, { rods });
    const fy = dk(fz + 1);
    bulkhead(bt, h, fz, -1, dk(fz - 0.2), fy, white);
    G.railing(bt, [-0.92, -0.46, 0, 0.46, 0.92].map((u) => P(u * (hb(fz) - 0.1), fy, fz + 0.12)), { rods });
    for (const s of [1, -1]) {
        for (const x of [1.9, 3.4]) {
            bt.add('wood', box(0.8, 1.86, 0.06, s * x * b, dk(fz) + 0.1, fz - 0.05), 0x9a6237, 1);
            bt.add('paint', box(0.96, 2.02, 0.04, s * x * b, dk(fz) + 0.04, fz - 0.03), 0x5e4630);
        }
        G.stair(bt, P(s * 4.7 * b, dk(fz - 3), fz - 2.9), P(s * 4.7 * b, fy, fz + 0.05));
        G.bitts(bt, s * 1.9, dk(Z(56.4)), Z(56.4), s * 0.42, 0.8);
        G.bitts(bt, s * 3.6 * b, dk(Z(47.5)), Z(47.5), s * 0.2);
        for (const z of [57.8, 51]) { const e = edge(Z(z), s, h.topYAt(Z(z)), 0.05); G.fairlead(bt, e.x, e.y, e.z, hullPoint(h, Z(z), e.y - 0.3, s).yaw + Math.PI / 2); }
        G.cowl(bt, s * 2.2 * b, dk(Z(45.6)), Z(45.6), 1.5, 0.24, rnd() * 0.6 - 0.3, { seg });
        // corrente do molinete ao escovém
        const w = P(s * 0.86, dk(Z(50)) + 1.25, Z(50) + 0.3);
        const q = P(s * 1.35, dk(Z(53)) + 0.05, Z(53));
        if (detail) G.chain(bt, [w, P(s * 0.95, w.y - 0.45, Z(50) + 1.1), P(s * 1.2, q.y + 0.15, Z(52.2)), q], 0.1, detail > 1 ? 40 : 18);
        bt.add('iron', lathe([[0.32, 0], [0.3, 0.1], [0.2, 0.12], [0.18, 0.02]], 12, q.x, q.y - 0.05, q.z), T.black);
    }
    G.windlass(bt, dk(Z(50)), Z(50));
    G.capstan(bt, 0, dk(Z(54)), Z(54), 0.75);
    G.coil(bt, -0.7, dk(Z(57.4)), Z(57.4), 0.36);
    G.coil(bt, 1.0, dk(Z(52)), Z(52) + 0.3, 0.4);
    const jz = L / 2 - 0.75;
    bt.add('wood', bar(P(0, h.topYAt(jz), jz), P(0, h.topYAt(jz) + 3.4, jz), 0.045, 7, 0.03), 0xb98f57, 1);
    // sino do castelo
    const bz = Z(49);
    for (const s of [1, -1]) bt.add('iron', bar(P(s * 0.28, dk(bz), bz), P(s * 0.28, dk(bz) + 1.5, bz), 0.035, 6), T.iron);
    bt.add('iron', bar(P(-0.28, dk(bz) + 1.5, bz), P(0.28, dk(bz) + 1.5, bz), 0.035, 6), T.iron);
    bt.add('brass', lathe([[0.2, 0], [0.17, 0.05], [0.12, 0.2], [0.08, 0.28], [0, 0.31]], 14, 0, dk(bz) + 1.14, bz), T.brass);

    // ---------- tombadilho ----------
    const pz = h.poopZ;
    const py = dk(pz - 1);
    bulkhead(bt, h, pz, 1, dk(pz + 0.2), py, white);
    G.railing(bt, [-0.95, -0.6, -0.25, 0.1, 0.45, 0.8, 0.97].map((u) => P(u * (hb(pz) - 0.1), py, pz - 0.12)), { rods });
    for (const x of [-3.4, -1.6, 1.6, 3.4]) {
        bt.add('wood', box(0.8, 1.86, 0.06, x * b, dk(pz) + 0.1, pz + 0.05), 0x9a6237, 1);
        bt.add('paint', box(0.96, 2.02, 0.04, x * b, dk(pz) + 0.04, pz + 0.03), 0x5e4630);
    }
    G.stair(bt, P(-5.2 * b, dk(pz + 3), pz + 2.9), P(-5.2 * b, py, pz - 0.05));
    sideRail(pz - 0.15, Z(-56), post, { rods });
    {   // guarda-corpo acompanha a popa redonda
        const pts = [];
        const z0 = Z(-56);
        const n = detail ? 16 : 9;
        for (let i = 0; i <= n; i++) {
            const a = lerp(-Math.PI / 2, Math.PI / 2, i / n);
            const z = z0 - Math.cos(a) * (L / 2 + z0 - 0.35);
            const e = edge(z, a < 0 ? -1 : 1, h.topYAt(z), 0.16);
            if (Math.abs(a) < 0.12) e.x = Math.sin(a) * 2;
            pts.push(e);
        }
        G.railing(bt, pts, { rods });
    }
    house(bt, { z0: Z(-55.5), z1: Z(-50.2), w: 5.2 * b, y0: py, y1: py + 2.2, doors: [[Z(-51.2), rnd() < 0.5]], color: white });
    G.skylight(bt, 0, py + 2.29, Z(-53.6), 1.5, 2.2);
    const wy = dk(Z(-58));
    for (const s of [1, -1]) {
        G.bitts(bt, s * 3.7 * b, dk(Z(-57)), Z(-57), s * 0.5, 0.85);
        G.bitts(bt, s * 5.6 * b, dk(Z(-50)), Z(-50), 0);
        for (const z of [-57.6, -51.5]) { const e = edge(Z(z), s, h.topYAt(Z(z)), 0.05); G.fairlead(bt, e.x, e.y, e.z, hullPoint(h, Z(z), e.y - 0.3, s).yaw + Math.PI / 2); }
        G.cowl(bt, s * 3.3 * b, dk(Z(-49)), Z(-49), 1.5, 0.24, Math.PI + rnd() * 0.5, { seg });
    }
    {   // roda de emergência a ré, dupla, com caixa de engrenagem
        for (const q of [-0.3, 0.3]) {
            bt.add('wood', new THREE.TorusGeometry(0.62, 0.04, 6, 22).translate(0, wy + 1.0, Z(-58) + q), 0x8a5a33, 1);
            for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; bt.add('wood', bar(P(0, wy + 1, Z(-58) + q), P(Math.cos(a) * 0.8, wy + 1 + Math.sin(a) * 0.8, Z(-58) + q), 0.024, 5), 0x8a5a33, 1); }
        }
        bt.add('wood', rbox(0.7, 0.85, 1.5, 0, wy, Z(-58) - 1.1, 0.06), T.teak, 1);
    }
    G.coil(bt, 2.4 * b, wy, Z(-56.4), 0.42);
    const staff = P(0, h.topYAt(-L / 2 + 0.6), -L / 2 + 0.7);
    const staffTop = P(0, staff.y + 4.6, staff.z - 0.9);
    bt.add('wood', bar(staff, staffTop, 0.05, 7, 0.03), 0xb98f57, 1);

    // ---------- escotilhas, guinchos, mastros ----------
    const bays = [[23, 5.6, 5.4], [38, 4.6, 4.6], [-32, 5.4, 4.6], [-43, 4.9, 4.2]];
    bays.forEach(([z, w, l], i) => G.hatch(bt, dk(Z(z)) + 0.02, Z(z), w * b, l * k, { seed: seed + i, open: cargo && i % 2 === 0 }));
    for (const z of [28, 33.2, -35.4, -39.6]) for (const s of [1, -1]) if (detail || s > 0) G.winch(bt, s * 1.5 * b, dk(Z(z)) + 0.03, Z(z), z === 28 || z === -39.6 ? 0 : Math.PI, { seg: detail > 1 ? 14 : 8 });
    const rig = { shrouds: detail ? 5 : 3, ratlines: detail > 0, seg };
    const fm = G.mast(bt, h, Z(30.5), 25 * Math.sqrt(k), { ...rig, nest: true, k: b });
    const mm = G.mast(bt, h, Z(-37.5), 25 * Math.sqrt(k), { ...rig, k: b });
    G.derricks(bt, fm, 1, 9.4 * k, dk(Z(30)), { k: b, angle: 0.62 });
    G.derricks(bt, fm, -1, 9.4 * k, dk(Z(30)), { k: b, angle: 0.72 });
    G.derricks(bt, mm, 1, 8.6 * k, dk(Z(-37)), { k: b, angle: 0.78 });
    G.derricks(bt, mm, -1, 8.6 * k, dk(Z(-37)), { k: b, angle: 0.9, spread: 1.9 });
    const stay = (a, c, r = 0.02, sag = 0) => bt.add('rope', sag ? cable(a, c, sag, r, 14) : bar(a, c, r, 4), T.wire);
    stay(fm.at(0.6), P(0, h.topYAt(jz) + 0.3, jz - 0.5), 0.026);
    stay(fm.at(0.95), P(0, h.topYAt(jz) + 1.2, jz - 0.1), 0.018);
    stay(fm.at(0.93), mm.at(0.93), 0.012, 1.6);
    stay(mm.at(0.6), P(0, 9.5 - 4.4 + freeboard, Z(-21)), 0.024);
    stay(mm.at(0.95), P(0, staffTop.y - 1, staffTop.z + 0.4), 0.014);

    // ---------- casario central ----------
    const bd = freeboard + 2.66;            // convés das baleeiras
    const hz0 = Z(cargo ? -15 : -26);
    const hz1 = Z(6);
    const sideX = B / 2 - 0.3;
    const slab = (z0, z1, w, y) => {
        const d = z1 - z0;
        bt.add('paint', box(w, 0.14, d, 0, y - 0.2, (z0 + z1) / 2), T.trim);
        bt.add('deck', box(w - 0.36, 0.06, d - 0.36, 0, y - 0.06, (z0 + z1) / 2), 0xffffff, 1);
        for (const s of [1, -1]) {
            bt.add('wood', box(0.2, 0.07, d, s * (w / 2 - 0.1), y - 0.062, (z0 + z1) / 2), T.teak, 1);
            bt.add('wood', box(w, 0.07, 0.2, 0, y - 0.062, s > 0 ? z1 - 0.1 : z0 + 0.1), T.teak, 1);
        }
    };
    const doors = [];
    for (let z = hz0 + 3; z < hz1 - 1; z += 6.3) doors.push([z, rnd() < 0.35]);
    house(bt, { z0: hz0 + 0.5, z1: hz1 - 0.5, w: 10.4 * b, y0: freeboard - 0.05, y1: bd - 0.2, over: 0, doors, color: white, step: 2.1 });
    slab(hz0, hz1, sideX * 2, bd);
    for (let z = hz0 + 0.4; z <= hz1; z += (hz1 - hz0 - 0.8) / Math.round((hz1 - hz0) / 3.1)) for (const s of [1, -1]) {
        bt.add('paint', bar(P(s * (sideX - 0.1), h.topYAt(z) + 0.04, z), P(s * (sideX - 0.1), bd - 0.18, z), 0.045, 7), T.trim);
        // vaus sob o convés das baleeiras
        bt.add('paint', box(sideX - 5.2 * b, 0.12, 0.08, s * (sideX + 5.2 * b) / 2, bd - 0.32, z), T.trim);
        bt.add('paint', bar(P(s * (sideX - 0.1), bd - 0.7, z), P(s * (sideX - 0.6), bd - 0.22, z), 0.022, 5), T.trim);
    }
    const line2 = (x, z0, z1, y, step) => { const n = Math.max(1, Math.round((z1 - z0) / step)); return Array.from({ length: n + 1 }, (_, i) => P(x, y, lerp(z0, z1, i / n))); };
    for (const s of [1, -1]) G.railing(bt, line2(s * (sideX - 0.06), hz0 + 0.1, hz1 - 0.1, bd, post), { rods, wood: true });
    for (const [z, d] of [[hz0 + 0.08, 1], [hz1 - 0.08, -1]]) {
        // vãos das escadas
        for (const s of [1, -1]) {
            G.railing(bt, [4.3 * b + 0.6, sideX - 0.1].map((x) => P(s * x, bd, z)), { rods, wood: true });
            G.railing(bt, [0.6, 1.8, 4.3 * b - 0.6].map((x) => P(s * x, bd, z)), { rods, wood: true });
        }
        for (const s of cargo ? [1] : [1, -1]) G.stair(bt, P(s * 4.3 * b, dk(z - d * 3), z - d * 2.7), P(s * 4.3 * b, bd, z));
    }

    const uz0 = Z(cargo ? -11 : -21);
    const uz1 = Z(2);
    const ry = bd + 2.4;
    const uw = 8.4 * b;
    house(bt, { z0: uz0, z1: uz1, w: uw, y0: bd, y1: ry, doors: [[uz0 + 2.2, true], [uz1 - 2.4, false], [(uz0 + uz1) / 2, false]], color: white });
    const fTop = funnel(bt, { z: Z(-7), y0: ry + 0.05, h: 11.3 * (cargo ? 0.86 : 1), r: 1.72 * b, rake: 0.07, base, band, top, seg: [14, 20, 34][detail], guyY: ry + 0.1, guyX: uw / 2 - 0.1 });
    bt.add('steel', box(4.4 * b, 0.9, 6.4 * k, 0, ry + 0.05, Z(-7)), white, 1);
    G.skylight(bt, 0, ry + 0.07, Z(cargo ? 0 : -15.4), 2.4, cargo ? 2.2 : 4.2);
    for (const [x, z, a, r] of [[2.9, -2.4, 0.2, 0.4], [-2.9, -2.4, -0.3, 0.4], [2.9, -11.4, 2.7, 0.36], [-2.9, -11.4, 3.4, 0.36], [3.1, -5.6, 0.5, 0.26], [-3.1, -5.6, -0.6, 0.26]]) {
        if (cargo && z < -11) continue;
        G.cowl(bt, x * b, ry + 0.05, Z(z), r > 0.3 ? 2.5 : 1.7, r, a, { seg });
    }
    for (const [x, z] of [[4.6, 18.2], [-4.6, 18.2], [4.4, -28], [-4.4, -36.6]]) if (!(x === 4.4)) G.cowl(bt, x * b, dk(Z(z)), Z(z), 2.0, 0.28, x > 0 ? 0.4 : -0.5, { seg });
    G.railing(bt, line2(uw / 2 - 0.05, uz0 + 0.1, uz1 - 0.1, ry + 0.08, 2.4), { rods: 2, h: 0.9 });
    G.railing(bt, line2(-uw / 2 + 0.05, uz0 + 0.1, uz1 - 0.1, ry + 0.08, 2.4), { rods: 2, h: 0.9 });
    // caixas de mantimento e baldes de incêndio na cobertura
    bt.add('wood', rbox(1.6, 0.8, 0.9, 1.8, ry + 0.08, uz0 + 1.3, 0.04), 0xa8885e, 1);
    bt.add('wood', rbox(1.2, 0.7, 0.8, -2.0, ry + 0.08, uz0 + 1.4, 0.04), 0x8d7048, 1);
    if (detail) for (let i = 0; i < 6; i++) bt.add('paint', cyl(0.11, 0.15, 0.28, -0.75 + i * 0.3, ry - 0.62, uz0 - 0.2, 9), T.red);
    if (detail) bt.add('wood', box(2.1, 0.05, 0.3, 0, ry - 0.67, uz0 - 0.17), T.teak, 1);

    // baleeiras sobre picadeiros altos: o convés fica livre embaixo
    const boatsAt = cargo ? [-9, -0.5] : [-22, -6.6, 2.0];
    const bx = sideX - 1.18;
    const kY = ry + 0.02;
    for (const z of boatsAt) for (const s of [1, -1]) {
        for (const q of [-2.2, 2.2]) {
            bt.add('wood', box(sideX - uw / 2 + 0.3, 0.15, 0.2, s * (sideX + uw / 2 - 0.3) / 2, kY - 0.08, Z(z) + q), T.dark, 1);
            bt.add('paint', bar(P(s * (sideX - 0.12), bd, Z(z) + q), P(s * (sideX - 0.12), kY - 0.05, Z(z) + q), 0.05, 7), T.trim);
            if (Z(z) + q < uz0 || Z(z) + q > uz1) bt.add('paint', bar(P(s * uw / 2, bd, Z(z) + q), P(s * uw / 2, kY - 0.05, Z(z) + q), 0.05, 7), T.trim);
            const c = rbox(1.5, 0.34, 0.16, s * bx, kY + 0.05, Z(z) + q, 0.05);
            bt.add('wood', c, T.dark, 1);
        }
        G.lifeboat(bt, s * bx, kY + 1.14, Z(z), { L: 7.6 * Math.sqrt(k), ribs: [8, 12, 20][detail], color: 0xded8c8 });
        for (const q of [-3.05, 3.05]) {
            const dz = Z(z) + q * Math.sqrt(k);
            G.davit(bt, s * (sideX - 0.02), bd, s * bx, kY + 3.5, dz, s);
            G.tackle(bt, P(s * bx, kY + 3.3, dz), P(s * bx, kY + 1.65, dz), detail > 1 ? 3 : 2);
            // boça até o cunho do convés
            bt.add('rope', bar(P(s * bx, kY + 3.3, dz), P(s * (sideX - 0.05), bd + 1.0, dz + 0.15), 0.012, 3), T.hemp);
        }
    }

    // ---------- ponte de comando ----------
    const z0 = Z(10);
    const z1 = Z(17);
    const bw = 10.0 * b;
    house(bt, { z0, z1, w: bw, y0: freeboard - 0.02, y1: bd - 0.2, over: 0, doors: [[z0 + 1.6, false]], color: white, step: 1.8 });
    slab(z0 - 0.4, z1 + 0.6, sideX * 2, bd);
    for (const s of [1, -1]) {
        for (const z of [z0 - 0.2, (z0 + z1) / 2, z1 + 0.4]) bt.add('paint', bar(P(s * (sideX - 0.1), h.topYAt(z), z), P(s * (sideX - 0.1), bd - 0.18, z), 0.045, 7), T.trim);
        G.railing(bt, line2(s * (sideX - 0.06), z0 - 0.3, z1 + 0.5, bd, post), { rods, wood: true });
        G.railing(bt, [0.6, 2.4, sideX - 0.1].map((x) => P(s * x, bd, z0 - 0.32)), { rods, wood: true });
    }
    G.railing(bt, [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((u) => P(u * (sideX - 0.06), bd, z1 + 0.52)), { rods, wood: true });
    // passadiço até o casario
    bt.add('wood', box(1.1, 0.08, z0 - 0.4 - hz1, 0, bd - 0.08, (z0 - 0.4 + hz1) / 2), 0xa77b4e, 1);
    for (const s of [1, -1]) G.railing(bt, line2(s * 0.55, hz1, z0 - 0.4, bd, 1.6), { rods });
    const cw = 6.2 * b;
    const fly = bd + 2.4;
    house(bt, { z0: z0 + 1.3, z1: z1 - 0.9, w: cw, y0: bd, y1: fly - 0.1, over: 0, key: 'woodDark', color: 0xffc58a, step: 1.35, doors: [[z0 + 2.0, false]] });
    for (let i = 0; i < 5; i++) G.windowUnit(bt, (i - 2) * 1.05 * b, bd + 1.4, z1 - 0.9, 0, { w: 0.7, h: 0.8, curtain: false });
    // tijupá com asas até a borda
    const wing = [[z1 - 3.4, z1 - 0.2, sideX * 2 + 0.2], [z0 + 1.0, z1 - 3.4, cw + 0.6]];
    for (const [a, c, w] of wing) {
        bt.add('wood', box(w, 0.1, c - a, 0, fly - 0.1, (a + c) / 2), 0xb98c5c, 1);
        bt.add('paint', box(w, 0.1, 0.1, 0, fly - 0.2, c - 0.05), T.trim);
        bt.add('paint', box(w, 0.1, 0.1, 0, fly - 0.2, a + 0.05), T.trim);
    }
    const wx = sideX + 0.04;
    for (const s of [1, -1]) {
        for (const z of [z1 - 3.2, z1 - 0.4]) for (const x of [wx, 5 * b]) bt.add('paint', bar(P(s * x, bd, z), P(s * x, fly - 0.1, z), 0.045, 7), T.trim);
        G.railing(bt, [P(s * wx, fly, z1 - 3.3), P(s * wx, fly, z1 - 1.8), P(s * wx, fly, z1 - 0.3)], { rods, wood: true });
        G.railing(bt, [cw / 2 + 0.3, 5 * b, wx].map((x) => P(s * x, fly, z1 - 3.3)), { rods, wood: true });
        G.railing(bt, line2(s * (cw / 2 + 0.24), z0 + 1.1, z1 - 3.3, fly, 1.4), { rods, wood: true });
        // cabine dos faróis de navegação
        bt.add('paint', box(0.06, 0.62, 1.0, s * (wx + 0.1), fly + 0.1, z1 - 1.8), s > 0 ? 0x6a1f1a : 0x1f4a30);
        bt.add('paint', box(0.36, 0.62, 0.05, s * (wx + 0.24), fly + 0.1, z1 - 2.3), s > 0 ? 0x6a1f1a : 0x1f4a30);
        bt.add('brass', lathe([[0.13, 0], [0.13, 0.05], [0.09, 0.07], [0.09, 0.27], [0.13, 0.29], [0.06, 0.38], [0, 0.4]], 10, s * (wx + 0.26), fly + 0.14, z1 - 1.95), T.brass);
        G.stair(bt, P(s * (cw / 2 + 0.75), bd, z0 + 0.4), P(s * (cw / 2 + 0.75), fly, z1 - 3.35), 0.62);
    }
    G.railing(bt, [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((u) => P(u * wx, fly, z1 - 0.28)), { rods, wood: true });
    // sanefa de lona no guarda-corpo da frente e nas asas
    const cloth = (a, c, flip) => bt.add('canvas', grid(Math.round(a.distanceTo(c) * 5), 5, (u, v) => {
        const p = P(0, 0, 0).lerpVectors(a, c, u);
        const bay = Math.abs(Math.sin(u * Math.PI * a.distanceTo(c) / 1.6));
        const o = 0.07 * bay * Math.sin(v * Math.PI) + 0.012 * Math.sin(u * 60 + v * 4);
        const nz = Math.abs(c.x - a.x) > 1 ? 1 : 0;
        return [p.x + (nz ? 0 : o * Math.sign(a.x)), p.y + lerp(0.08, 0.98 - 0.03 * bay, v), p.z + (nz ? o : 0)];
    }, flip), canvas);
    cloth(P(-wx, fly, z1 - 0.24), P(wx, fly, z1 - 0.24), true);
    for (const s of [1, -1]) cloth(P(s * (wx + 0.03), fly, z1 - 3.3), P(s * (wx + 0.03), fly, z1 - 0.3), s > 0);
    G.bridgeGear(bt, 0, fly, z1 - 1.5);
    G.binnacle(bt, 0, fly, z0 + 2.2);
    G.awning(bt, -cw / 2 - 0.2, cw / 2 + 0.2, z0 + 1.2, z1 - 0.4, fly + 2.25, { y0: fly, color: canvas });

    // ---------- bagagem, varais, galinheiros ----------
    if (!cargo) luggage(bt, h, rnd, detail, { fm, mm, hz0 });
    else {
        G.coop(bt, -3.6 * b, dk(Z(18.4)), Z(18.4), 0.1);
        for (let i = 0; i < 5; i++) bt.add('burlap', rbox(0.95, 0.32, 0.58, 3.4 * b + (i % 2) * 0.2, dk(Z(18)) + Math.floor(i / 2) * 0.3, Z(18) + (i % 3) * 0.7, 0.13), 0xffffff, 1);
    }

    const group = bt.build(null, { name: name ? 'kasato' : 'vapor' });
    for (const m of group.children) if (/:(name|marks|glass)$/.test(m.name)) { m.castShadow = false; m.renderOrder = 1; }
    return {
        group, hull: h, funnelTop: fTop, boatDeckY: bd, bridgeY: bd, flyY: fly, roofY: ry + 0.08, sideX,
        watch: fm.watch, houseX: 5.2 * b, upperX: uw / 2, foreTop: fm.at(0.93), mainTop: mm.at(0.93), staffTop, staffBase: staff,
        steamTop: P(0.25, fTop.y + 0.4, fTop.z + 1.72 * b * 1.12 + 0.25)
    };
}

/** Bagagem dos emigrantes: trouxas, cestos de vime, baús, varais, galinheiros e barricas d'água. */
function luggage(bt, h, rnd, detail, { fm, mm, hz0 }) {
    const dk = h.deckYAt;
    const pano = [0x35456a, 0x6b5a48, 0x4a5a44, 0x7a3f38, 0xb8a888, 0x5a4a5e, 0x2f3e58, 0x9a8a68];
    const vime = [0xd9b777, 0xc7a263, 0xe0c48c, 0xb8935a];
    const baú = [0x7a5a3a, 0x4a3a2c, 0x8a6a44, 0x5c4636];
    const pile = (x, z, n, w) => {
        for (let i = 0; i < n; i++) {
            const px = x + (rnd() - 0.5) * w;
            const pz = z + (rnd() - 0.5) * w * 1.6;
            const y = dk(pz) + 0.02;
            const t = rnd();
            if (t < 0.45) G.bundle(bt, px, y, pz, 0.24 + rnd() * 0.14, rnd.pick(pano), rnd);
            else if (t < 0.78) {
                const a = rnd() * 6;
                G.hamper(bt, px, y, pz, 0.8, 0.36, 0.5, a, rnd.pick(vime));
                if (rnd() < 0.5) G.bundle(bt, px, y + 0.37, pz, 0.22, rnd.pick(pano), rnd);
            } else G.trunk(bt, px, y, pz, 0.86, 0.44, 0.48, rnd() * 6, rnd.pick(baú));
        }
    };
    const heavy = detail > 1 ? 1 : detail ? 0.7 : 0.35;
    for (const [x, z, n, w] of [
        [-4.6, -30, 6, 1.4], [-4.9, -40, 7, 1.5], [-4.6, -34.6, 5, 1.2], [4.0, -31.2, 3, 0.9], [0, -46.4, 4, 1.6],
        [-4.7, 21, 6, 1.4], [4.6, 20.4, 5, 1.2], [-4.6, 27.8, 6, 1.4], [4.7, 28.4, 5, 1.2], [-3.9, 35, 5, 1.2], [3.9, 35.6, 4, 1.1], [0, 42.2, 4, 1.6]
    ]) pile(x, z, Math.max(1, Math.round(n * heavy)), w);
    // barrica d'água e tina de lavar
    for (const [x, z] of [[-3.4, -27.9], [3.5, 18.6]]) {
        const y = dk(z) + 0.02;
        bt.add('wood', lathe([[0.27, 0], [0.33, 0.22], [0.35, 0.45], [0.33, 0.68], [0.28, 0.9], [0.25, 0.9], [0.25, 0.82], [0, 0.82]], 14, x, y, z), 0xb08a5c, 1);
        for (const [f, r] of [[0.14, 0.315], [0.34, 0.347], [0.56, 0.347], [0.76, 0.32]]) bt.add('iron', cyl(r + 0.006, r + 0.006, 0.045, x, y + f, z, 14, true), T.iron);
        bt.add('wood', lathe([[0.32, 0], [0.38, 0.32], [0.35, 0.32], [0.3, 0.06], [0, 0.06]], 14, x + 0.2, y, z - 0.95), 0xc09a68, 1);
    }
    G.coop(bt, -3.8, dk(17.9) + 0.02, 18.9, 0.05);
    if (detail) G.coop(bt, 0.4, dk(-28) + 0.02, -28.2, Math.PI);
    // varais: da enxárcia ao casario
    G.laundry(bt, P(-2.9, dk(-37) + 3.1, -36.6), P(-2.9, 4.4 + 3.1, hz0 - 0.4), rnd, detail ? 11 : 6);
    G.laundry(bt, P(1.7, dk(-37) + 3.6, -36.4), P(2.4, 4.4 + 3.6, hz0 - 0.4), rnd, detail ? 9 : 5);
    G.laundry(bt, P(-2.6, dk(29) + 3.2, 29.6), P(-3.4, 7.5, 18), rnd, detail ? 11 : 6);
    if (detail) G.laundry(bt, P(2.4, dk(31) + 3.3, 31.6), P(3.4, 8.2, 43.4), rnd, 10);
    void fm; void mm;
}

/**
 * Veleiro de carga (barca de 3 mastros, ou brigue de 2) com velas ferradas nas vergas.
 * Vergas em cada mastro: grande, gávea, joanete; o de ré arma carangueja (barca).
 */
export function buildSailer(mats, { L = 46, B = 8.6, seed = 1, side = 0x1e2a24, masts = 3, detail = 1, bottom = 0x5a3a2a, line = 0xd8cfb8 } = {}) {
    const rnd = seeded(seed * 97);
    const bt = slim(mats, { ...FAR, steel: 'planks', hull: 'planks' });
    const h = makeHull({
        L, B, draft: 4.2, freeboard: 2.3, bulwark: 1.0, sheerFwd: 1.2, sheerAft: 0.9, side, bottom, bootTop: 0.4, strake: side, line,
        poop: { to: 0.2, h: 1.1 }, stations: [26, 40, 52][detail], pts: 9, plank: true
    });
    plate(bt, h, { hullKey: 'planks', deckKey: 'wood', deckColor: 0xffe6bf, step: 1.6, stays: detail > 0, inner: 0x8fa39a });
    const dk = h.deckYAt;
    const seg = detail ? 12 : 8;
    // talha-mar, gurupés e estais de proa
    const z1 = L / 2;
    const ty = h.topYAt(z1 - 0.4);
    bt.add('wood', box(0.22, 1.7, 1.6, 0, ty - 1.9, z1 + 0.2), 0x3a2c20, 1);
    const spr = P(0, ty + 0.2, z1 - 2.2);
    const sprT = P(0, ty + 3.0, z1 + 8.4);
    bt.add('paint', bar(spr, sprT, 0.24, seg, 0.1), 0x8a6a40);
    bt.add('rope', bar(P(0, 0.9, z1 - 0.1), sprT, 0.03, 4), T.wire);
    for (const s of [1, -1]) bt.add('rope', bar(P(s * 1.4, ty - 0.5, z1 - 3), P(0, sprT.y - 0.3, sprT.z - 1), 0.02, 3), T.wire);
    // rede do gurupés e bujarronas ferradas
    furl(bt, P(0, ty + 1.1, z1 + 0.4), P(0, sprT.y - 0.1, sprT.z - 0.8), 0.17, rnd, 0.16);
    const zs = masts === 3 ? [0.27, -0.03, -0.31] : [0.2, -0.16];
    const tops = masts === 3 ? [27, 29, 23] : [23, 25];
    const pole = 0xa27b48;
    zs.forEach((f, i) => {
        const z = f * L;
        const H = tops[i] * (L / 46) ** 0.6;
        const gaff = i === masts - 1;
        const y0 = dk(z);
        const m = G.mast(bt, h, z, H, { k: 0.8, shrouds: detail ? 5 : 3, ratlines: detail > 0, color: pole, seg, lowK: 0.52, rake: -0.03 });
        if (!(gaff && masts === 3)) {
            [[0.42, 0.92], [0.6, 0.76], [0.79, 0.56]].forEach(([q, w], n) => {
                const half = B * w * 0.92;
                const p = m.at(q);
                const br = (rnd() - 0.5) * 0.16; // braceada
                const yz = p.z + m.r + 0.2;
                const a = P(-half, p.y + (rnd() - 0.5) * 0.3, yz + half * br);
                const c = P(half, p.y + (rnd() - 0.5) * 0.3, yz - half * br);
                const mid = a.clone().add(c).multiplyScalar(0.5);
                bt.add('paint', bar(mid, a, 0.17 - n * 0.03, seg, 0.07), pole);
                bt.add('paint', bar(mid, c, 0.17 - n * 0.03, seg, 0.07), pole);
                furl(bt, a.clone().lerp(c, 0.05).add(P(0, 0.17, 0.05)), c.clone().lerp(a, 0.05).add(P(0, 0.17, 0.05)), 0.24 - n * 0.045, rnd, 0.1);
                for (const e of [a, c]) {
                    bt.add('rope', bar(e, m.at(q + 0.15), 0.013, 3), T.hemp);          // amantilho
                    bt.add('rope', bar(e, P(e.x * 0.55, y0 + 1.2, z - 5 - n), 0.012, 3), T.hemp); // braço
                }
                // estribo onde o marinheiro pisa
                if (detail) for (const e of [a, c]) bt.add('rope', cable(e.clone().lerp(mid, 0.06), mid.clone().add(P(Math.sign(e.x) * 0.3, 0, 0)), 0.75, 0.011, 7), T.hemp);
            });
        }
        if (gaff) {
            const boom = P(0, y0 + 2.4, z - 0.4);
            const bE = P(0, y0 + 2.9, z - L * 0.21);
            const gf = P(0, y0 + 8.2, z - 0.4);
            const gE = P(0, y0 + 10.6, z - L * 0.15);
            bt.add('paint', bar(boom, bE, 0.13, 8, 0.08), pole);
            bt.add('paint', bar(gf, gE, 0.11, 8, 0.06), pole);
            furl(bt, boom.clone().add(P(0, 0.24, -0.2)), bE.clone().add(P(0, 0.22, 0.6)), 0.26, rnd, 0.1);
            bt.add('rope', bar(gE, m.at(0.86), 0.014, 3), T.hemp);
            bt.add('rope', bar(bE, m.at(0.8), 0.014, 3), T.hemp);
        }
        // estais de vante
        const nz = i ? zs[i - 1] * L : null;
        const foot = nz === null ? P(0, sprT.y - 0.25, sprT.z - 0.6) : P(0, dk(nz) + 1.4, nz - 0.6);
        bt.add('rope', bar(m.at(0.93), foot, 0.017, 4), T.wire);
        bt.add('rope', bar(m.at(0.5), nz === null ? P(0, ty + 0.6, z1 - 1) : foot, 0.024, 4), T.wire);
        // malagueta com cabos colhidos
        for (const s of [1, -1]) for (let q = 0; q < (detail ? 5 : 2); q++) {
            const zz = z - 1.8 + q * 0.7;
            const x = h.halfBAt(zz, dk(zz)) - 0.12;
            const g = new THREE.TorusGeometry(0.14, 0.035, 4, 10);
            g.scale(1, 1.9, 1);
            g.rotateY(Math.PI / 2);
            g.translate(s * x, dk(zz) + 0.66, zz);
            bt.add('rope', g, T.hemp);
        }
    });
    // convés: casa, escotilha, bote, roda e gaiuta
    house(bt, { z0: 0.09 * L, z1: 0.2 * L, w: B * 0.42, y0: dk(0.1 * L), y1: dk(0.1 * L) + 2, windows: true, doors: [[0.15 * L, false]], key: 'wood', color: 0xe9ddc4, step: 1.7 });
    G.lifeboat(bt, 0, dk(0.14 * L) + 3.0, 0.145 * L, { L: 5.2, B: 1.7, D: 0.7, ribs: detail ? 12 : 8, cover: false, color: 0xcfc6b0 });
    G.hatch(bt, dk(-0.1 * L), -0.11 * L, 2.6, 3, { seed });
    G.hatch(bt, dk(0.04 * L), 0.035 * L, 2.2, 2.2, { seed: seed + 3 });
    G.windlass(bt, dk(0.4 * L), 0.4 * L);
    const wz = -0.43 * L;
    bt.add('wood', new THREE.TorusGeometry(0.55, 0.04, 6, 20).translate(0, dk(wz) + 0.95, wz), 0x8a5a33, 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; bt.add('wood', bar(P(0, dk(wz) + 0.95, wz), P(Math.cos(a) * 0.72, dk(wz) + 0.95 + Math.sin(a) * 0.72, wz), 0.022, 5), 0x8a5a33, 1); }
    bt.add('wood', rbox(0.6, 0.8, 1.1, 0, dk(wz), wz - 0.75, 0.05), T.teak, 1);
    G.skylight(bt, 0, dk(-0.36 * L), -0.36 * L, 1.4, 1.8);
    const rail = [];
    for (const s of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 8; i++) { const z = lerp(h.poopZ - 0.2, -L / 2 + 0.5, i / 8); pts.push(P(s * Math.max(0.1, h.halfBAt(z, h.topYAt(z)) - 0.12), h.topYAt(z), z)); }
        rail.push(pts);
    }
    for (const p of rail) G.railing(bt, p, { rods: 2, h: 0.85, color: 0xd8cfb8, wood: true });
    // âncora de cepo no turco
    for (const s of [1, -1]) {
        const az = z1 - 5.2;
        const { p, yaw } = hullPoint(h, az, h.topYAt(az) - 0.4, s, 0.22);
        const m = new THREE.Matrix4().makeRotationY(yaw + Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(1.35)).setPosition(p.x, p.y, p.z);
        G.anchor(bt, m, 0.85);
        bt.add('wood', bar(P(s * (Math.abs(p.x) - 1.1), h.topYAt(az) + 0.1, az + 0.6), P(p.x + s * 0.5, h.topYAt(az) + 0.35, az + 0.9), 0.12, 6), T.dark, 1);
    }
    const group = bt.build(null, { name: 'veleiro' });
    return { group, hull: h, deckY: dk };
}

/** Vela ferrada: rolo de lona irregular amarrado com gaxetas. */
function furl(bt, a, b, r, rnd, sag = 0.1) {
    const n = Math.max(6, Math.round(a.distanceTo(b) * 2.4));
    const d = P(0, 0, 0).subVectors(b, a);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(P(1, 0, 0), d.clone().normalize());
    const ph = rnd() * 9;
    const v = P(0, 0, 0);
    const g = grid(n * 2, 8, (u, w) => {
        const t = w * Math.PI * 2;
        const tie = Math.pow(Math.abs(Math.sin(u * n * 0.5 * Math.PI)), 0.5);
        const end = Math.pow(Math.sin(clamp(u, 0.01, 0.99) * Math.PI), 0.35);
        const rr = r * end * (0.72 + 0.34 * tie) * (1 + 0.16 * Math.sin(t * 3 + u * 31 + ph) + 0.1 * Math.sin(t * 5 - u * 47));
        v.set(u * len, Math.sin(t) * rr * 0.86 - sag * Math.sin(u * Math.PI) * tie, Math.cos(t) * rr).applyQuaternion(q).add(a);
        return [v.x, v.y, v.z];
    }, true);
    shade(g, 0xbdb193, (x, y, z, c) => c.multiplyScalar(0.8 + 0.3 * fbm2(x * 1.3 + ph, y * 2 + z, 3, 0, 4)));
    bt.add('canvas', g);
    for (let i = 1; i < n * 0.5; i++) {
        const t = new THREE.TorusGeometry(r * 0.78, 0.018, 4, 9);
        t.rotateY(Math.PI / 2);
        t.applyQuaternion(q);
        const p = P(0, 0, 0).lerpVectors(a, b, i / (n * 0.5));
        t.translate(p.x, p.y - sag * 0.3, p.z);
        bt.add('rope', t, 0x8a744c);
    }
}

/** Rebocador de porto a vapor, 24 × 5,8 m. */
export function buildTug(mats, { detail = 1, side = 0x1c2422, base = 0xa8352a, band = 0xe2dccb } = {}) {
    const bt = slim(mats, { brass: 'paint', rope: 'paint', burlap: 'canvas', woodDark: 'wood', deck: 'wood', glass: 'glass' });
    const h = makeHull({
        L: 24, B: 5.8, draft: 2.5, freeboard: 1.25, bulwark: 0.75, sheerFwd: 1.3, sheerAft: 0.35, side, bottom: 0x6a2a22,
        stations: [24, 40, 60][detail], pts: 9, bootTop: 0.25, line: 0xd8cfb8
    });
    plate(bt, h, { deckKey: 'wood', deckColor: 0xffe2b4, step: 1.2, stays: detail > 0, inner: 0x7a8a80 });
    const dk = h.deckYAt;
    const seg = detail ? 14 : 9;
    // cinta de defensa de cabo e coxim de proa
    for (const s of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 14; i++) { const z = lerp(-11.4, 11.7, i / 14); const y = h.topYAt(z) - 0.18; pts.push(P(s * (h.halfBAt(z, y) + 0.07), y, z)); }
        bt.add('rope', G.tube(pts, 0.1, 40, 7), 0x7a6748);
        for (const z of [-7, -3.4, 0.4, 4.2, 7.6]) {
            const y = h.topYAt(z);
            const { p, yaw } = hullPoint(h, z, y - 0.6, s, 0.16);
            const g = new THREE.CapsuleGeometry(0.15, 0.55, 3, 9);
            g.rotateY(yaw);
            g.translate(p.x, p.y - 0.1, p.z);
            bt.add('rope', g, 0x6a5638);
            bt.add('rope', bar(P(p.x, p.y + 0.3, p.z), P(p.x - s * 0.12, y + 0.05, z), 0.018, 4), T.hemp);
        }
    }
    for (let i = 0; i < 5; i++) {
        const g = new THREE.TorusGeometry(0.75 - i * 0.03, 0.12, 6, 14, Math.PI);
        g.rotateX(-Math.PI / 2);
        g.rotateY(Math.PI);
        g.translate(0, h.topYAt(11.3) - 0.1 - i * 0.2, 11.35);
        bt.add('rope', g, 0x6a5638);
    }
    const y0 = dk(1);
    // casa de máquinas, camarim do leme sobre ela
    house(bt, { z0: -5.6, z1: 4.6, w: 2.9, y0: y0 - 0.05, y1: y0 + 1.95, doors: [[2.6, true], [-4.4, false]], color: 0x7a4a2c, key: 'wood', step: 1.6 });
    G.skylight(bt, 0, y0 + 2.04, -4.0, 1.3, 1.9);
    const wy = y0 + 2.02;
    bt.add('wood', rbox(2.3, 1.0, 2.2, 0, wy, 3.1, 0.12), 0x8a5a33, 1);
    for (const sx of [1, -1]) for (const z of [2.05, 4.15]) bt.add('wood', box(0.1, 0.95, 0.1, sx * 1.06, wy + 0.98, z), 0x7a4a2c, 1);
    for (const sx of [1, -1]) bt.add('glass', box(0.02, 0.78, 1.95, sx * 1.07, wy + 1.04, 3.1), 0x16232a);
    bt.add('glass', box(2.0, 0.78, 0.02, 0, wy + 1.04, 4.16), 0x16232a);
    for (const x of [-0.36, 0.36]) bt.add('wood', box(0.06, 0.95, 0.07, x, wy + 0.98, 4.16), 0x7a4a2c, 1);
    bt.add('canvas', rbox(2.7, 0.14, 2.7, 0, wy + 1.92, 3.1, 0.07), 0xc9bfa6);
    bt.add('brass', lathe([[0.16, 0], [0.16, 0.05], [0.12, 0.08], [0.12, 0.3], [0.05, 0.4], [0, 0.42]], 10, 0, wy + 2.06, 3.7), T.brass);
    const top = funnel(bt, { z: -0.6, y0: y0 + 2.0, h: 5.0, r: 0.62, rake: 0.05, base, band, top: 0x141415, seg: [12, 18, 24][detail], guyY: y0 + 2.05, guyX: 1.35 });
    for (const s of [1, -1]) {
        G.cowl(bt, s * 0.95, y0 + 2.02, 0.9, 1.3, 0.2, s * 0.3, { seg });
        G.bitts(bt, s * 1.3, dk(8.4), 8.4, 0, 0.7);
        G.bitts(bt, s * 1.5, dk(-9.4), -9.4, 0, 0.6);
    }
    // gancho de reboque, arco e cabo colhido
    G.bitts(bt, 0, dk(-6.6), -6.6, Math.PI / 2, 1.1);
    bt.add('iron', G.tube([P(-2.35, dk(-8) + 0.3, -8), P(-1.5, dk(-8) + 1.35, -8), P(0, dk(-8) + 1.6, -8), P(1.5, dk(-8) + 1.35, -8), P(2.35, dk(-8) + 0.3, -8)], 0.07, 18, 7), T.iron);
    G.coil(bt, 0.9, dk(-10), -10.2, 0.5, 5);
    G.coil(bt, -0.8, dk(9.4), 9.6, 0.34, 4);
    G.winch(bt, 0, dk(7) + 0.02, 6.9, 0, { seg: 9 });
    const mast = P(0, y0 + 2.1, 1.75);
    bt.add('wood', bar(mast, P(0, mast.y + 5.2, 1.45), 0.07, 8, 0.035), 0xb98f57, 1);
    bt.add('rope', bar(P(0, mast.y + 5, 1.47), P(0, h.topYAt(11.2), 11.2), 0.012, 3), T.wire);
    for (const s of [1, -1]) bt.add('rope', bar(P(0, mast.y + 4.4, 1.5), P(s * 1.4, y0 + 2.05, 0.4), 0.012, 3), T.wire);
    bt.add('wood', bar(P(0, h.topYAt(-11.6), -11.5), P(0, h.topYAt(-11.6) + 2.1, -11.9), 0.03, 6, 0.02), 0xb98f57, 1);
    const rnd = seeded(77);
    const spots = [];
    for (let z = -9; z < 10; z += 1.7) for (const s of [1, -1]) spots.push([z, dk(z) + 0.1, 0.7 + rnd(), 0.8 + rnd() * 0.5, s, rnd() < 0.3]);
    weathering(bt, 'marks', h, rnd, spots);
    const group = bt.build(null, { name: 'rebocador' });
    for (const m of group.children) if (/marks|glass/.test(m.name)) { m.castShadow = false; m.renderOrder = 1; }
    return { group, hull: h, funnelTop: top, wheelY: wy, staffTop: P(0, h.topYAt(-11.6) + 2.0, -11.88) };
}

/** Catraia: bote de tábua de 6,6 m com cavernas, bancadas, paneiros e chumaceiras. Devolve o Batch já fundido. */
export function buildCanoe(mats, { tone = 0x9fb0a0, detail = 1 } = {}) {
    const bt = slim(mats, { ...FAR, planks: 'planks' });
    const L = 6.6;
    const B = 1.7;
    const half = (s) => Math.pow(Math.sin(clamp(0.05 + s * 0.98, 0, 1) * Math.PI), 0.62) * B / 2 * (s < 0.5 ? 1 : 1);
    const sheer = (s) => 0.44 + 0.3 * (2 * s - 1) ** 2;
    const keel = (s) => -0.2 + 0.34 * Math.pow(Math.abs(2 * s - 1), 4);
    const skin = (inset, flip, side) => grid(18, 6, (u, v) => {
        const s = 0.005 + u * 0.99;
        const w = Math.max(0, half(s) * Math.pow(Math.sin(Math.max(v, 0.001) * Math.PI / 2), 0.6) - inset);
        return [side * w, lerp(keel(s) + inset, sheer(s), Math.pow(v, 1.3)), (s - 0.5) * L, (s * L) / 2, v * 0.55];
    }, flip);
    for (const side of [1, -1]) {
        bt.add('planks', skin(0, side > 0, side), tone);
        bt.add('planks', skin(0.03, side < 0, side), 0xb99a70);
        const pts = [];
        for (let i = 0; i <= 12; i++) { const s = 0.02 + i * 0.08; pts.push(P(side * half(s), sheer(s) + 0.01, (s - 0.5) * L)); }
        bt.add('wood', G.tube(pts, 0.035, 20, 5), 0x8a6a42, 1);
        for (const z of [-0.85, 0.95]) bt.add('iron', G.tube([P(side * 0.8, 0.5, z - 0.06), P(side * 0.84, 0.62, z - 0.05), P(side * 0.84, 0.56, z), P(side * 0.84, 0.62, z + 0.05), P(side * 0.8, 0.5, z + 0.06)], 0.012, 8, 4), T.iron);
        if (detail) for (let i = 1; i < 11; i++) {
            const s = 0.06 + i * 0.08;
            const rib = [];
            for (let j = 0; j <= 5; j++) { const v = j / 5; rib.push(P(side * Math.max(0, half(s) * Math.pow(Math.sin(Math.max(v, 0.001) * Math.PI / 2), 0.6) - 0.045), lerp(keel(s) + 0.05, sheer(s), Math.pow(v, 1.3)), (s - 0.5) * L)); }
            bt.add('wood', G.tube(rib, 0.018, 6, 4), 0x9a7a50, 1);
        }
    }
    for (const [z, w] of [[-0.35, 1.52], [1.45, 1.42], [-2.3, 1.2]]) bt.add('wood', box(w, 0.04, 0.26, 0, 0.3, z), 0xb08c5e, 1);
    for (const x of [-0.24, 0, 0.24]) bt.add('wood', box(0.2, 0.025, 4.2, x, -0.1, 0), 0x9a7a50, 1);
    G.coil(bt, 0, -0.06, 2.35, 0.2, 3);
    const group = bt.build(null, { name: 'catraia' });
    return { group };
}

/** Remo com pá, eixo em −Y → +Y; a chumaceira fica na origem. */
export function oarGeometry() {
    const bt = new Batch({ x: null });
    bt.add('x', bar(P(0, 0.95, 0), P(0, -2.0, 0), 0.026, 7, 0.022), 0xc7a878);
    const blade = new THREE.SphereGeometry(1, 8, 8);
    blade.scale(0.085, 0.42, 0.014);
    blade.translate(0, -2.3, 0);
    bt.add('x', blade, 0xb8986a);
    bt.add('x', cyl(0.036, 0.036, 0.2, 0, -0.1, 0, 7), 0x4a3322);
    return bt.build(null).children[0].geometry;
}

/** Chata de café, 19 × 6 m: casco reto de chapa, borda baixa, cabeços, pilha de sacas sob encerado. */
export function buildLighter(mats, { seed = 1, load = true, tone = 0x3a3f3a, detail = 1 } = {}) {
    const bt = slim(mats, { ...FAR, burlap: 'burlap', iron: 'paint' });
    const rnd = seeded(seed * 31);
    const L = 19;
    const B = 6;
    const deck = 0.95;
    const sec = [[-1, 1.15], [-1.0, -0.5], [-0.86, -0.8], [0.86, -0.8], [1.0, -0.5], [1, 1.15]];
    bt.add('hull', grid(24, 5, (u, v) => {
        const s = u * 2 - 1;
        const [x, y] = sec[Math.round(v * 5)];
        const rake = Math.pow(Math.abs(s), 9);
        const yy = y < 0 ? lerp(y, 0.5, rake) : y + 0.12 * Math.pow(Math.abs(s), 3);
        return [x * B / 2 * (1 - 0.12 * rake), yy, s * L / 2, s * L / 14.4, yy / 4.8];
    }, true), tone);
    for (const s of [1, -1]) bt.add('hull', grid(6, 2, (u, v) => [lerp(-1, 1, u) * B / 2 * 0.88, lerp(0.5, 1.27, v), s * (L / 2 - 0.0), u * 0.8, v * 0.2], s < 0), tone);
    bt.add('wood', box(B - 0.5, 0.08, L - 0.6, 0, deck, 0), 0xb59a74, 1);
    for (const s of [1, -1]) {
        bt.add('wood', box(0.2, 0.12, L - 0.3, s * (B / 2 - 0.1), 1.14, 0), 0x6a4c30, 1);
        for (const z of [-7.8, 7.8]) G.bitts(bt, s * 2.3, deck + 0.08, z, 0, 0.6);
        for (let z = -6; z <= 6; z += 4) {
            const g = new THREE.TorusGeometry(0.34, 0.11, 7, 14);
            g.rotateY(Math.PI / 2);
            g.translate(s * (B / 2 + 0.12), 0.72, z);
            bt.add('rope', g, 0x5a4a34);
        }
    }
    G.coil(bt, 1.4, deck + 0.08, 8.0, 0.36);
    if (load) {
        const cols = [0xffffff, 0xe8dcc4, 0xd8c8a8, 0xf2e8d6];
        for (let layer = 0; layer < 5; layer++) {
            const n = 11 - layer;
            const m = 5 - Math.floor(layer / 2);
            for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
                if (layer < 4 && i > 0 && i < n - 1 && j > 0 && j < m - 1) continue;
                const x = (j - (m - 1) / 2) * 0.94 + (rnd() - 0.5) * 0.08;
                const z = (i - (n - 1) / 2) * 0.62 - 1.4 + (rnd() - 0.5) * 0.06;
                const g = new THREE.SphereGeometry(0.5, detail ? 9 : 6, detail ? 6 : 4);
                const p = g.attributes.position;
                for (let q = 0; q < p.count; q++) for (const f of ['X', 'Y', 'Z']) { const e = p[`get${f}`](q) * 2; p[`set${f}`](q, Math.sign(e) * Math.pow(Math.abs(e), 0.5) * 0.5); }
                g.scale(0.96, 0.25, 0.6);
                g.computeVertexNormals();
                g.rotateY((rnd() - 0.5) * 0.16);
                g.translate(x, deck + 0.22 + layer * 0.25, z);
                bt.add('burlap', g, cols[Math.floor(rnd() * 4)], 1);
            }
        }
        // encerado recolhido sobre metade da pilha
        bt.add('canvas', grid(14, 14, (u, v) => {
            const x = lerp(-2.75, 2.75, v);
            const z = lerp(1.6, 5.4, u) - 1.4;
            const over = Math.max(0, Math.abs(x) - 2.0);
            const oz = Math.max(0, z - 2.1);
            return [Math.sign(x) * Math.min(Math.abs(x), 2.32), deck + 1.42 - over * 1.6 - oz * 0.55 + 0.05 * Math.sin(x * 5 + z * 3) + 0.03 * Math.sin(z * 9), Math.min(z, 3.0)];
        }, true), 0x4d5246);
    }
    const group = bt.build(null, { name: 'chata' });
    return { group, deckY: deck + 0.08 };
}
