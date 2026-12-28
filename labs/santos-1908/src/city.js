/**
 * city — Santos de 1908 atrás do cais: quadras de sobrados em lotes estreitos, Alfândega (P07), praça com a
 * matriz de duas torres, capela do Monte Serrat com a escadaria em zigue-zague e as ruas (street.js).
 *
 * Quadra: 40 m de fundo por 60–80 m, lotes de 5,5–11 m de frente encostados uns nos outros, casas de 12–17 m de
 * fundo, quintal no miolo. Regras de fachada:
 *   vão a cada ~2,1 m;  pé-direito 4,3 / 3,9 / 3,6 m;  térreo de portas, andares de janelas ou sacadas
 *   colonial: beiral e telha capa-canal · eclético: platibanda, cornija e telha francesa · térrea: porta e janela
 * Detalhe por distância ao cais: 0 = vãos, cantaria e venezianas em volume; 1 = vãos com caixilho simples;
 *   2 = janela desenhada na parede; 3 = bloco com telhado.
 */
import * as THREE from 'three';
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { createPalmKit, createTreeKit, instanceKit } from '../../shared/gfx/flora.js';
import { LAYOUT } from './config.js';
import { landHeight } from './world.js';
import { Builder, Frame, Units, UNITS, SIGNS, cityMats, glassGeometry, lin, sheetUV, signUV, tone, wallShade } from './facade.js';
import { createStreets } from './street.js';
import { buildStation } from './station.js';

const Y = LAYOUT.quayY;
const WALLS = [0xf4efe2, 0xf0ebdd, 0xefdfb6, 0xe6bd78, 0xdba285, 0xd8b0a4, 0xaebfc8, 0xb9c6a6, 0xcac5b8, 0xcf9a58, 0xb8684e, 0xe9d3a0, 0xf2ead4, 0xc9d3d2];
const WOOD = [0x2c4a3a, 0x33506a, 0x5e3426, 0x6d5a3c, 0x24382c, 0x7a7668, 0x44302a, 0x8a4a34, 0x9aa49a];
const TILE = [0xffffff, 0xeee2d6, 0xdccabc, 0xc9b6a8, 0xf4dcc8];
const TRIM = 0xf3eee0;
const GRANITE = 0xd8d2c6;

export const BLOCKS_Z = [[-440, -372], [-364, -286], [-278, -204], [-196, -134], [-126, -58], [-50, 14], [22, 86], [94, 148], [156, 208], [216, 256], [264, 345], [353, 425], [433, 505]];
export const BLOCKS_X = [[66, 106], [115, 155], [164, 204], [213, 253], [262, 302], [311, 351], [360, 400], [409, 449]];

/** Telhado de duas águas com cumeeira paralela à rua: telha desce para os beirais, cumeeira com barriga. */
function gable(f, W, D, H, rise, { key, color, over = 0.6, back = 0.45, start = 0, side = 0.02, segs = 2, rnd }) {
    const { b } = f;
    const mid = -D * (0.46 + rnd() * 0.08);
    const sag = Array.from({ length: segs + 1 }, (_, i) => (i && i < segs ? -0.05 - rnd() * 0.09 : rnd() * 0.04));
    const uo = rnd() * 7;
    const slope = (w0, y0, w1, y1, s0) => {
        // w0,y0 na cumeeira; w1,y1 no beiral
        const len = Math.hypot(w1 - w0, y1 - y0);
        for (let i = 0; i < segs; i++) {
            const ua = -side + ((W + 2 * side) * i) / segs;
            const ub = -side + ((W + 2 * side) * (i + 1)) / segs;
            const A = f.at(ua, y0 + sag[i], w0), B = f.at(ub, y0 + sag[i + 1], w0);
            const C = f.at(ub, y1, w1), E = f.at(ua, y1, w1);
            if (s0 > 0) b.quad(key, E, C, B, A, [[ua + uo, -len], [ub + uo, -len], [ub + uo, 0], [ua + uo, 0]], color, [0.9, 0.9, 1, 1]);
            else b.quad(key, A, B, C, E, [[-ua + uo, 0], [-ub + uo, 0], [-ub + uo, -len], [-ua + uo, -len]], color, [1, 1, 0.9, 0.9]);
        }
    };
    const front = start - over * (start ? 0 : -1);
    const drop = (rise / Math.abs(mid)) * (start ? 0 : over);
    slope(mid, H + rise, front, H - drop, 1);
    const kb = rise / (D + mid);
    slope(mid, H + rise, -D - back, H - kb * back, -1);
    // cumeeira: telhas assentadas em argamassa
    for (let i = 0; i < segs; i++) {
        const ua = (W * i) / segs, ub = (W * (i + 1)) / segs;
        const ya = H + rise + sag[i], yb = H + rise + sag[i + 1];
        const pr = [[-0.17, -0.06], [-0.1, 0.09], [0.1, 0.09], [0.17, -0.06]];
        for (let j = 0; j < 3; j++) {
            const [w0, y0] = pr[j], [w1, y1] = pr[j + 1];
            b.quad(key, f.at(ua, ya + y1, mid + w1), f.at(ub, yb + y1, mid + w1), f.at(ub, yb + y0, mid + w0), f.at(ua, ya + y0, mid + w0), [[ua, 0], [ub, 0], [ub, 0.2], [ua, 0.2]], tone(color, 1.12), ONE);
        }
    }
    return { mid, drop };
}
const ONE = [1, 1, 1, 1];

export function createCity(ctx, world) {
    const { scene, tier, quality } = ctx;
    const group = new THREE.Group();
    group.name = 'cidade';
    scene.add(group);
    const mats = cityMats(ctx.mats, tier);
    const b = new Builder(mats);
    const units = new Units();
    const trees = [];
    const palms = [];
    const lines = [];
    const low = tier === 'low';
    const high = tier === 'high';

    // ---------- peças ----------
    const glassTone = (rnd) => tone([0.030, 0.034, 0.036], 0.5 + rnd() * 1.6);
    const fill = (f, o, type, color, rnd, detail) => {
        const w = -0.2;
        units.add(detail ? type : 'plain', f.matrix(o.u, o.y, w, o.w, o.h, 1), color);
        if (type !== 'door' || !detail) units.add('glass', f.matrix(o.u, o.y, w - 0.012, o.w, o.h, 1), glassTone(rnd));
        else units.add('glass', f.matrix(o.u, o.y + o.h * 0.84, w - 0.012, o.w, o.h * 0.14, 1), glassTone(rnd));
        if (detail && type !== 'door' && rnd() < 0.55) {
            // cortina branca atrás do vidro, com a luz que entra
            const c = tone(0xe8e0cc, 0.32 + rnd() * 0.25);
            const cw = o.w * (0.16 + rnd() * 0.14);
            for (const s of [-1, 1]) units.add('leaf', f.matrix(o.u + (s < 0 ? -o.w / 2 + 0.06 : o.w / 2 - 0.06 - cw), o.y + 0.05, w - 0.006, cw, o.h - 0.1, 1), c);
        }
        if (o.arch) {
            const n = 8;
            const R = (o.w * o.w / 4 + o.arch * o.arch) / (2 * o.arch);
            const cy = o.y + o.h + o.arch - R;
            const a0 = Math.asin(Math.min(1, o.w / 2 / R));
            for (let i = 0; i < n; i++) {
                const p = [i, i + 1].map((k) => { const a = -a0 + (2 * a0 * k) / n; return [o.u + Math.sin(a) * R, cy + Math.cos(a) * R]; });
                b.tri('glass', f.at(o.u, o.y + o.h, w), f.at(p[1][0], p[1][1], w), f.at(p[0][0], p[0][1], w), [[0, 0], [1, 0], [0, 1]], glassTone(rnd));
            }
            if (detail) for (const a of [-0.9, -0.3, 0.3, 0.9]) {
                const e = [o.u + Math.sin(a) * o.arch * 0.97, o.y + o.h + Math.cos(a) * o.arch * 0.97];
                const d = 0.02;
                b.quad('paint', f.at(o.u - d, o.y + o.h, w + 0.01), f.at(o.u + d, o.y + o.h, w + 0.01), f.at(e[0] + d, e[1], w + 0.01), f.at(e[0] - d, e[1], w + 0.01), UV0, color);
            }
            f.box('paint', o.u - o.w / 2, o.u + o.w / 2, o.y + o.h - 0.05, o.y + o.h + 0.05, w - 0.02, w + 0.04, color);
        }
    };
    const shutters = (f, o, color, rnd) => {
        const lw = o.w / 2 - 0.01;
        const pose = rnd();
        for (const s of [-1, 1]) {
            // 0° = fechada; ~172° = encostada na parede
            const a = pose < 0.16 ? 0.03 : pose < 0.3 ? 1.2 + rnd() * 0.7 : 2.86 + rnd() * 0.2;
            const m = f.matrix(o.u + s * o.w / 2, o.y + 0.02, 0.05, lw, o.h - 0.04, 1, s > 0 ? Math.PI + a : -a);
            if (s > 0) m.multiply(FLIP);
            units.add('shutter', m, color);
        }
    };
    const FLIP = new THREE.Matrix4().makeRotationY(0);
    const balcony = (f, u0, u1, y, rnd) => {
        const p = 0.62;
        f.box('ashlar', u0 - 0.12, u1 + 0.12, y - 0.14, y, 0, p, GRANITE, 0.95);
        for (const u of [u0 + 0.1, u1 - 0.1]) f.mould('ashlar', u - 0.08, u + 0.08, [[0, y - 0.62], [0.12, y - 0.56], [0.16, y - 0.36], [0.44, y - 0.2], [0.44, y - 0.14], [0, y - 0.14]], GRANITE, 0.85);
        const h = 0.98;
        const iron = 0x20231f;
        const wq = p - 0.05;
        b.quad('grade', f.at(u0, y, wq), f.at(u1, y, wq), f.at(u1, y + h, wq), f.at(u0, y + h, wq), [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], iron);
        for (const u of [u0, u1]) b.quad('grade', f.at(u, y, 0), f.at(u, y, wq), f.at(u, y + h, wq), f.at(u, y + h, 0), [[0, 0], [wq, 0], [wq, 1], [0, 1]], iron);
        f.box('iron', u0 - 0.02, u1 + 0.02, y + h, y + h + 0.045, wq - 0.03, wq + 0.03, iron);
        void rnd;
    };
    const cornice = (f, W, y, color, big = 1) => {
        const s = 0.3 * big;
        f.mould('plasterClean', -0.02, W + 0.02, [[0, y - 0.62 * big], [0.05, y - 0.56 * big], [0.05, y - 0.4 * big], [s * 0.4, y - 0.3 * big], [s * 0.45, y - 0.2 * big], [s, y - 0.12 * big], [s * 1.12, y], [0, y + 0.05]], color, 0.97);
    };
    const shopDoor = (f, o, color, rnd) => {
        // porta aberta: vão escuro com fundo de prateleiras, folhas recolhidas para dentro
        const l = o.u - o.w / 2 + 0.02, r = o.u + o.w / 2 - 0.02, d = -2.4, t = o.y + o.h + (o.arch || 0) * 0.6;
        const q = (p, c, k) => b.quad('dark', p[0], p[1], p[2], p[3], UV0, c, k);
        q([f.at(l, 0, d), f.at(r, 0, d), f.at(r, t, d), f.at(l, t, d)], 0x2a2018, ONE);
        q([f.at(l, 0.02, -0.02), f.at(r, 0.02, -0.02), f.at(r, 0.02, d), f.at(l, 0.02, d)], 0x54473a, [0.9, 0.9, 0.25, 0.25]);
        q([f.at(l, 0, -0.28), f.at(l, 0, d), f.at(l, t, d), f.at(l, t, -0.28)], 0x4a3c2e, [0.6, 0.2, 0.2, 0.6]);
        q([f.at(r, 0, d), f.at(r, 0, -0.28), f.at(r, t, -0.28), f.at(r, t, d)], 0x4a3c2e, [0.2, 0.6, 0.6, 0.2]);
        for (let i = 0; i < 4; i++) f.box('dark', l, r, 0.7 + i * 0.55, 0.74 + i * 0.55, d, d + 0.35, 0x5a452e, 0.4);
        for (let i = 0; i < 9; i++) {
            const u = l + 0.12 + rnd() * (r - l - 0.3), y = 0.74 + Math.floor(rnd() * 4) * 0.55, s = 0.1 + rnd() * 0.12;
            f.box('dark', u, u + s, y, y + s * 1.8, d + 0.05, d + 0.25, [0x8a6a3a, 0x6a7a5a, 0x9a4a34, 0xb0a078][i % 4], 0.5);
        }
        for (const s of [-1, 1]) units.add('leaf', f.matrix(o.u + s * (o.w / 2 - 0.03), o.y, -0.3, 0.7, o.h, 1, s > 0 ? 1.45 : Math.PI - 1.45 - Math.PI), color);
    };
    const UV0 = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const sign = (f, u0, u1, y, h, i, w = 0.08) => {
        f.box('woodDark', u0 - 0.05, u1 + 0.05, y - 0.05, y + h + 0.05, 0, w, 0x6a5a48);
        b.quad('signs', f.at(u0, y, w + 0.012), f.at(u1, y, w + 0.012), f.at(u1, y + h, w + 0.012), f.at(u0, y + h, w + 0.012), signUV(i).map((v) => v), 0xffffff);
    };
    const awning = (f, u0, u1, y, color) => {
        const n = Math.max(3, Math.round((u1 - u0) / 0.34));
        for (let i = 0; i < n; i++) {
            const a = u0 + ((u1 - u0) * i) / n, c = u0 + ((u1 - u0) * (i + 1)) / n;
            const col = i % 2 ? 0xe9e0c8 : color;
            b.quad('canvas', f.at(a, y - 0.55, 1.45), f.at(c, y - 0.55, 1.45), f.at(c, y, 0.05), f.at(a, y, 0.05), UV0, col);
            b.quad('canvas', f.at(a, y - 0.78, 1.46), f.at(c, y - 0.78, 1.46), f.at(c, y - 0.55, 1.45), f.at(a, y - 0.55, 1.45), UV0, tone(col, 0.9));
        }
        for (const u of [u0 + 0.05, u1 - 0.05]) f.box('iron', u - 0.015, u + 0.015, y - 0.58, y - 0.55, 0, 1.44, 0x2a2a28);
    };

    // ---------- sobrado ----------
    function house(f, s, rnd) {
        const { W, D, floors, lod, style, left, right } = s;
        const FH = [4.3, 3.9, 3.6].map((h) => h * (0.94 + rnd() * 0.12));
        const H = FH.slice(0, floors).reduce((a, h) => a + h, 0) + (style === 'ecletico' ? 0.25 : 0);
        const color = lin(WALLS[Math.floor(rnd() * WALLS.length)]);
        const wood = WOOD[Math.floor(rnd() * WOOD.length)];
        const trim = rnd() < 0.7 ? TRIM : 0xd9cfb8;
        const azul = style === 'ecletico' && rnd() < 0.3 ? (rnd() < 0.6 ? 'azulA' : 'azulB') : null;
        const old = style !== 'ecletico' || rnd() < 0.35;
        const wallKey = old && !azul ? 'plaster' : azul && lod < 2 ? azul : lod > 1 ? 'plaster' : 'plasterClean';
        const wcol = wallKey === azul ? lin(0xffffff) : wallKey === 'plasterClean' ? tone(color, 0.92) : color;
        const sideCol = tone(rnd() < 0.5 ? color : 0xe6dfd0, 0.86);
        const n = Math.max(2, Math.round((W - 0.7) / (2.0 + rnd() * 0.35)));
        const step = (W - 0.7) / n;
        const at = (i) => 0.35 + (i + 0.5) * step;
        const arched = rnd() < 0.42;
        const shops = s.shop ?? rnd() < 0.6;
        const stoneKey = rnd() < 0.55 ? 'ashlar' : 'plasterClean';
        const stone = stoneKey === 'ashlar' ? GRANITE : trim;
        let y = 0;
        for (let fl = 0; fl < floors; fl++) {
            const h = FH[fl];
            const y1 = fl === floors - 1 ? H : y + h;
            const sh0 = fl === 0 ? 0.68 : 0.97, sh1 = fl === floors - 1 && style !== 'ecletico' ? 0.62 : 0.97;
            if (lod >= 2) {
                f.face(wallKey, 0, W, y, y1, 0, wcol, sh0, sh1);
                if (lod === 2) for (let i = 0; i < n; i++) {
                    const door = fl === 0 && (shops || i % 2 === 0);
                    const w = door ? 1.35 : 1.2, oh = door ? 2.95 : 2.05, oy = y + (door ? 0 : fl ? 0.75 : 1.1);
                    const cell = door ? (i % 2 ? 3 : 6) : [0, 1, 2, 4, 5, 7][Math.floor(rnd() * 6)];
                    b.quad('sheet', f.at(at(i) - w / 2, oy, 0.03), f.at(at(i) + w / 2, oy, 0.03), f.at(at(i) + w / 2, oy + oh, 0.03), f.at(at(i) - w / 2, oy + oh, 0.03), sheetUV(cell), 0xffffff);
                }
                y = y1;
                continue;
            }
            const list = [];
            const bal = fl > 0 && (style === 'ecletico' || rnd() < 0.45);
            const every = rnd() < 0.55 ? 1 : 2;
            for (let i = 0; i < n; i++) {
                const door = fl === 0 && (shops || (i + (n > 2 ? 0 : 1)) % 2 === 0);
                const french = bal && i % every === 0;
                const w = Math.min(door ? (shops ? 1.5 : 1.25) : 1.12, step - 0.5);
                const arc = arched && (door || fl > 0) ? (style === 'colonial' ? 0.2 : w / 2) : 0;
                const oh = door ? 3.0 - (arc > 0.3 ? 0.35 : 0) : french ? 2.75 - (arc > 0.3 ? 0.4 : 0) : 1.95 - (arc > 0.3 ? 0.3 : 0);
                list.push({ u: at(i), w, y: y + (door || french ? (fl ? 0.12 : 0.02) : fl ? 0.95 : 1.15), h: Math.min(oh, y1 - y - 1.2), arch: arc, door, french });
            }
            f.wall(wallKey, 0, W, y, y1, list, wcol, { ao0: sh0, ao1: sh1, reveal: azul ? tone(trim, 0.9) : wcol, revealKey: azul ? 'plasterClean' : wallKey });
            for (const o of list) {
                const open = o.door && shops && lod === 0 && rnd() < 0.55;
                if (open) shopDoor(f, o, wood, rnd);
                else fill(f, o, o.door ? 'door' : o.french ? 'french' : 'sash', o.door ? wood : rnd() < 0.8 ? trim : wood, rnd, lod === 0);
                if (lod === 0) {
                    f.surround(stoneKey, o, stone, { hood: style === 'ecletico' && fl > 0, width: style === 'colonial' ? 0.19 : 0.15 });
                    if (!o.door && style !== 'ecletico') shutters(f, o, wood, rnd);
                } else if (!o.arch) f.box(stoneKey, o.u - o.w / 2 - 0.12, o.u + o.w / 2 + 0.12, o.y + o.h, o.y + o.h + 0.16, 0, 0.05, stone);
            }
            if (fl > 0 && bal) {
                if (every === 1 && n < 5 && rnd() < 0.45) balcony(f, at(0) - 0.8, at(n - 1) + 0.8, y + 0.1, rnd);
                else for (const o of list) if (o.french) balcony(f, o.u - o.w / 2 - 0.28, o.u + o.w / 2 + 0.28, y + 0.1, rnd);
            }
            if (fl > 0 && lod === 0) f.mould('plasterClean', 0, W, [[0, y - 0.14], [0.08, y - 0.1], [0.12, y - 0.02], [0.12, y + 0.05], [0, y + 0.08]], trim);
            y = y1;
        }
        if (lod < 2) {
            // embasamento de granito entre as portas e cunhais
            let u = 0;
            const ds = Array.from({ length: n }, (_, i) => i).filter((i) => shops || (i + (n > 2 ? 0 : 1)) % 2 === 0);
            const dw = Math.min(shops ? 1.5 : 1.25, step - 0.5) / 2 + 0.2;
            for (const i of [...ds, -1]) {
                const e = i < 0 ? W : at(i) - dw;
                if (e - u > 0.1) f.box('ashlar', u, e, 0, 0.62, 0, 0.05, GRANITE, 0.86);
                if (i >= 0) u = at(i) + dw;
            }
            const pk = style === 'ecletico' ? 0.42 : 0.26;
            for (const u0 of [0, W - pk]) f.box(style === 'colonial' ? stoneKey : 'plasterClean', u0, u0 + pk, 0.62, H - 0.3, 0, 0.07, style === 'colonial' ? stone : trim, 0.95);
            if (lod === 0 && rnd() < 0.5) f.box('iron', W - 0.16, W - 0.06, 0.2, H, 0.07, 0.17, 0x4a4c48);
        }
        // letreiro e toldo do comércio
        if (lod < 2 && shops) {
            const y0 = FH[0] - 0.72;
            const i = Math.floor(rnd() * 25);
            if (rnd() < 0.62) { const w = Math.min(W - 1, 5.2); sign(f, W / 2 - w / 2, W / 2 + w / 2, y0 + 0.02, w / 9, i, 0.1); } else if (rnd() < 0.7) awning(f, 0.4, W - 0.4, y0 + 0.2, [0x8a3a2c, 0x3a5a6a, 0x4a6a44, 0xa8782c][Math.floor(rnd() * 4)]);
        }

        // ---------- coberta ----------
        const rise = D * (0.17 + rnd() * 0.07);
        const key = old ? 'roofOld' : 'roof';
        const rcol = tone(TILE[Math.floor(rnd() * TILE.length)], 0.86 + rnd() * 0.24);
        const par = style === 'ecletico';
        const { mid } = gable(f, W, D, H, rise, { key, color: rcol, start: par ? -0.35 : 0, over: 0.65, segs: lod > 1 ? 1 : 3, rnd });
        if (!par && lod < 2) {
            // beira-seveira: três fiadas em balanço sob a telha
            f.mould('plaster', 0, W, [[0, H - 0.52], [0.14, H - 0.46], [0.14, H - 0.36], [0.3, H - 0.3], [0.3, H - 0.2], [0.5, H - 0.16], [0.52, H - 0.1]], tone(trim, 0.85), 0.72);
        }
        if (par) {
            const ph = 0.95 + rnd() * 0.5;
            cornice(f, W, H, trim, lod > 1 ? 0.8 : 1);
            f.box('plasterClean', 0, W, H, H + ph, -0.32, 0, tone(color, 0.95), 1, true);
            f.box('plasterClean', -0.03, W + 0.03, H + ph, H + ph + 0.12, -0.38, 0.09, trim, 1, true);
            if (lod < 2) {
                for (let i = 0; i < n; i++) f.box('plasterClean', at(i) - step * 0.34, at(i) + step * 0.34, H + 0.22, H + ph - 0.16, 0, 0.035, trim);
                const orn = rnd() < 0.5 ? 'vase' : 'pinha';
                for (const u of rnd() < 0.5 ? [0.25, W - 0.25] : [0.25, W / 2, W - 0.25]) units.add(orn, f.matrix(u, H + ph + 0.12, -0.14, 1, 1, 1), trim);
                if (rnd() < 0.3) {
                    // frontão de coroamento com a data da obra
                    const c = W / 2, hw = Math.min(1.7, W * 0.22);
                    b.quad('plasterClean', f.at(c - hw, H + ph, 0.02), f.at(c + hw, H + ph, 0.02), f.at(c + hw * 0.45, H + ph + 0.85, 0.02), f.at(c - hw * 0.45, H + ph + 0.85, 0.02), [[0, 0], [2 * hw, 0], [1.4 * hw, 0.8], [0.6 * hw, 0.8]], trim);
                    b.quad('plasterClean', f.at(c + hw, H + ph, -0.24), f.at(c - hw, H + ph, -0.24), f.at(c - hw * 0.45, H + ph + 0.85, -0.24), f.at(c + hw * 0.45, H + ph + 0.85, -0.24), [[0, 0], [2 * hw, 0], [1.4 * hw, 0.8], [0.6 * hw, 0.8]], trim);
                    b.quad('plasterClean', f.at(c - hw * 0.45, H + ph + 0.85, 0.02), f.at(c + hw * 0.45, H + ph + 0.85, 0.02), f.at(c + hw * 0.45, H + ph + 0.85, -0.24), f.at(c - hw * 0.45, H + ph + 0.85, -0.24), UV0, trim);
                    for (const sg of [-1, 1]) {
                        const p = [f.at(c + sg * hw, H + ph, 0.02), f.at(c + sg * hw, H + ph, -0.24), f.at(c + sg * hw * 0.45, H + ph + 0.85, -0.24), f.at(c + sg * hw * 0.45, H + ph + 0.85, 0.02)];
                        b.quad('plasterClean', ...(sg > 0 ? p : [p[1], p[0], p[3], p[2]]), UV0, trim);
                    }
                }
            }
        }
        // empenas laterais: pano liso acima do vizinho, com espigão corta-fogo em parte das casas
        const fire = rnd() < 0.5 ? 0.32 : 0.0;
        for (const [u, dir, exposed] of [[0, -1, left], [W, 1, right]]) {
            const sf = dir < 0 ? new Frame(b, ...f.at(0, 0, -D), -f.nz, f.nx, 5, 0) : new Frame(b, ...f.at(W, 0, 0), f.nz, -f.nx, 9, 0);
            // u' corre do fundo para a frente (dir −1) ou da frente para o fundo (dir +1)
            const m = dir < 0 ? D + mid : -mid;
            const kb = 'plaster';
            if (exposed && lod < 3) {
                const k = Math.max(2, Math.floor(D / 3.4));
                let yy = 0;
                for (let fl = 0; fl < floors; fl++) {
                    const y1 = fl === floors - 1 ? H : yy + FH[fl];
                    const list = Array.from({ length: k }, (_, i) => ({ u: ((i + 0.5) * D) / k, w: 1.1, y: yy + (fl ? 0.95 : 1.2), h: 1.9, arch: 0 }));
                    if (lod < 2) {
                        sf.wall(wallKey === azul ? 'plaster' : wallKey, 0, D, yy, y1, list, color, { ao0: fl ? 0.97 : 0.68, ao1: 0.97 });
                        for (const o of list) {
                            fill(sf, o, 'sash', trim, rnd, lod === 0);
                            if (lod === 0) { sf.surround(stoneKey, o, stone); if (rnd() < 0.8) shutters(sf, o, wood, rnd); }
                        }
                    } else {
                        sf.face(kb, 0, D, yy, y1, 0, color, fl ? 0.97 : 0.68, 0.97);
                        for (const o of list) b.quad('sheet', sf.at(o.u - 0.6, o.y, 0.03), sf.at(o.u + 0.6, o.y, 0.03), sf.at(o.u + 0.6, o.y + 2.05, 0.03), sf.at(o.u - 0.6, o.y + 2.05, 0.03), sheetUV([0, 1, 5, 7][Math.floor(rnd() * 4)]), 0xffffff);
                    }
                    yy = y1;
                }
            } else sf.face(kb, 0, D, 0, H, 0, sideCol, 0.6, 1);
            b.tri(kb, sf.at(0, H), sf.at(D, H), sf.at(m, H + rise + fire), [[0, H], [D, H], [m, H + rise]], exposed ? color : sideCol);
            if (fire && lod < 3) {
                const t = 0.26;
                for (const [a, ya, c, yc] of [[0, H + fire * 0.6, m, H + rise + fire], [m, H + rise + fire, D, H + fire * 0.6]]) {
                    b.quad(kb, sf.at(a, ya, 0), sf.at(c, yc, 0), sf.at(c, yc, -t), sf.at(a, ya, -t), [[a, 0], [c, 0], [c, t], [a, t]], tone(trim, 0.7));
                    b.quad(kb, sf.at(c, yc - fire - 0.1, -t), sf.at(a, ya - fire - 0.1, -t), sf.at(a, ya, -t), sf.at(c, yc, -t), [[c, 0], [a, 0], [a, 0.4], [c, 0.4]], sideCol);
                }
                b.tri(kb, sf.at(0, H), sf.at(m, H + rise + fire), sf.at(0, H + fire * 0.6), [[0, 0], [m, 1], [0, 1]], sideCol);
                b.tri(kb, sf.at(D, H), sf.at(D, H + fire * 0.6), sf.at(m, H + rise + fire), [[0, 0], [0, 1], [m, 1]], sideCol);
            }
        }
        // fundos
        const back = new Frame(b, ...f.at(W, 0, -D), -f.nx, -f.nz, 13, 0);
        back.face('plaster', 0, W, 0, H, 0, sideCol, 0.62, 0.8);
        if (lod < 3) for (let fl = 0; fl < floors; fl++) for (let i = 0; i < n; i++) {
            if (rnd() < 0.25) continue;
            const oy = FH.slice(0, fl).reduce((a, h) => a + h, 0) + (fl ? 0.95 : 0.9);
            b.quad('sheet', back.at(at(i) - 0.52, oy, 0.03), back.at(at(i) + 0.52, oy, 0.03), back.at(at(i) + 0.52, oy + 1.9, 0.03), back.at(at(i) - 0.52, oy + 1.9, 0.03), sheetUV([0, 1, 5, 7][Math.floor(rnd() * 4)]), 0xffffff);
        }
        if (lod < 3 && rnd() < 0.45) {
            const u = 0.8 + rnd() * (W - 1.8), w = mid * (0.5 + rnd() * 1.0), yb = H + rise * 0.4, top = H + rise + 0.7 + rnd() * 0.7;
            f.box('brick', u, u + 0.62, yb, top, w, w + 0.62, 0xc9b4a4, 0.9, true);
            f.box('brick', u - 0.07, u + 0.69, top, top + 0.14, w - 0.07, w + 0.69, 0xb09a8a, 0.9, true);
        }
        if (lod < 2 && rnd() < 0.14) {
            // claraboia sobre a escada
            const u = W * (0.3 + rnd() * 0.4);
            f.box('plaster', u - 0.7, u + 0.7, H + rise * 0.6, H + rise + 0.35, mid - 0.9, mid + 0.9, trim, 0.9, true);
            b.quad('glass', f.at(u - 0.75, H + rise + 0.36, mid + 0.95), f.at(u + 0.75, H + rise + 0.36, mid + 0.95), f.at(u + 0.75, H + rise + 0.75, mid), f.at(u - 0.75, H + rise + 0.75, mid), UV0, 0x39444a);
            b.quad('glass', f.at(u + 0.75, H + rise + 0.36, mid - 0.95), f.at(u - 0.75, H + rise + 0.36, mid - 0.95), f.at(u - 0.75, H + rise + 0.75, mid), f.at(u + 0.75, H + rise + 0.75, mid), UV0, 0x39444a);
        }

        // ---------- quintal ----------
        const yard = s.yard;
        if (yard < 2 || lod > 2) return;
        const wl = Math.min(yard - 0.4, 3 + rnd() * 5);
        const ww = W * (0.38 + rnd() * 0.16);
        const wh = rnd() < 0.3 && floors > 1 ? 6.2 : 3.3;
        const flip = rnd() < 0.5;
        const wu = flip ? 0 : W - ww;
        f.box('plaster', wu, wu + ww, 0, wh, -D - wl, -D, sideCol, 0.86);
        const wb = new Frame(b, ...f.at(wu + ww, 0, -D - wl), -f.nx, -f.nz, 3, 1);
        wb.face('plaster', 0, ww, 0, wh, 0, sideCol, 0.62, 0.9);
        const zk = rnd() < 0.25 ? 'zinc' : 'roofOld';
        const zc = zk === 'zinc' ? 0xd8d4cc : rcol;
        const [e0, e1] = flip ? [ww + 0.35, -0.02] : [wu - 0.35, W + 0.02];
        const pts = [f.at(Math.min(e0, e1), wh + (flip ? 1.2 : -0.1), -D - wl - 0.3), f.at(Math.min(e0, e1), wh + (flip ? 1.2 : -0.1), -D + 0.02), f.at(Math.max(e0, e1), wh + (flip ? -0.1 : 1.2), -D + 0.02), f.at(Math.max(e0, e1), wh + (flip ? -0.1 : 1.2), -D - wl - 0.3)];
        b.quad(zk, pts[0], pts[1], pts[2], pts[3], flip ? [[0, 0], [wl, 0], [wl, -ww], [0, -ww]] : [[0, -ww], [wl, -ww], [wl, 0], [0, 0]], zc);
        if (rnd() < 0.5) f.box('brick', wu + ww * 0.4, wu + ww * 0.4 + 0.5, wh, wh + 2, -D - wl * 0.7, -D - wl * 0.7 + 0.5, 0xb8a090, 0.85, true);
        f.box('plasterOld', W - 0.12, W + 0.12, 0, 2.3, -D - yard / 2, -D, 0xd8cdb8, 0.85);
        f.box('roofOld', W - 0.2, W + 0.2, 2.3, 2.38, -D - yard / 2, -D, rcol, 0.8);
        const free = flip ? [ww + 0.6, W - 0.6] : [0.6, wu - 0.6];
        if (rnd() < 0.42 && free[1] - free[0] > 1) {
            const [tx, ty, tz] = f.at((free[0] + free[1]) / 2, 0, -D - yard * (0.3 + rnd() * 0.15));
            trees.push({ x: tx, y: ty, z: tz, scale: 0.55 + rnd() * 0.45, rot: rnd() * 6 });
        } else if (free[1] - free[0] > 1.4 && rnd() < 0.55) lines.push({ f, u0: free[0], u1: free[1], w: -D - 1.2 - rnd() * 2, seed: rnd() });
        if (rnd() < 0.3) f.box('zinc', free[0], free[0] + 1.4, 0, 2.1, -D - yard / 2 + 0.1, -D - yard / 2 + 1.5, 0xb8b0a4, 0.8, true);
    }

    // ---------- malha urbana ----------
    const reserved = (xi, zi) => (xi === 0 && (zi === 3 || zi === 7 || zi === 10)) || (xi === 1 && zi === 7);
    const styles = ['colonial', 'ecletico', 'ecletico', 'armazem', 'colonial', 'terrea'];
    const cols = { low: 5, medium: 7, high: 8 }[tier];
    const blocks = [];
    for (let xi = 0; xi < cols; xi++) {
        const [bx0, bx1] = BLOCKS_X[xi];
        BLOCKS_Z.forEach(([z0, z1], zi) => {
            const hill = Math.max(landHeight(bx0, z0), landHeight(bx1, z0), landHeight(bx0, z1), landHeight(bx1, z1), landHeight((bx0 + bx1) / 2, (z0 + z1) / 2));
            if (hill > Y + 0.2) return;
            const x0 = xi === 0 && zi === 10 ? 88 : bx0;
            blocks.push({ x0, x1: bx1, z0, z1, xi, zi, open: reserved(xi, zi) });
            if (reserved(xi, zi) && !(xi === 0 && zi === 10)) return;
            const rnd = seeded(1867 + xi * 131 + zi * 17);
            const mid = Math.abs((z0 + z1) / 2 - 60);
            const row = (dir) => {
                // dir −1: fachada para o cais (x0); +1: fachada para a rua de trás (x1)
                let lod = xi === 0 ? (dir < 0 ? 0 : 1) : xi === 1 ? 1 : xi === 2 ? 2 : 3;
                if (xi === 2 && mid > 260) lod = 3;
                if (!high) { if (lod === 0 && mid > 260) lod = 1; else if (lod === 1 && (mid > 190 || xi === 1)) lod = 2; }
                if (low) lod = lod === 0 && z0 > 150 && z0 < 260 ? 1 : Math.max(2, lod);
                const list = [];
                let z = z0;
                while (z1 - z > 4.6) {
                    let W = (xi ? 5.6 : 6.2) + rnd() * 5.2;
                    if (z1 - z - W < 5.2) W = z1 - z;
                    if (W > 12.5) W /= 2;
                    list.push([z, W]);
                    z += W;
                }
                list.forEach(([z, W], i) => {
                    const first = i === 0, last = i === list.length - 1;
                    let D = 11.5 + rnd() * 5;
                    if (xi === 0 && zi === 10) D = 8;
                    let floors = xi === 0 ? (rnd() < 0.62 ? 2 : 3) : rnd() < 0.26 ? 1 : rnd() < 0.82 ? 2 : 3;
                    let style = styles[Math.floor(rnd() * styles.length)];
                    if (style === 'terrea') { floors = xi === 0 && dir < 0 ? 2 : 1; style = 'colonial'; }
                    if (style === 'armazem') floors = Math.min(floors, 2);
                    const f = dir < 0 ? new Frame(b, x0, Y + 0.16, z, -1, 0, rnd() * 40, 0) : new Frame(b, x1Of(xi), Y + 0.16, z + W, 1, 0, rnd() * 40, 0);
                    const depthLeft = (x1Of(xi) - x0) - 2 * 14.5;
                    house(f, { W, D, floors, lod, style, yard: Math.max(0, depthLeft + 2 * (14.5 - D)) / 2 + 1.5, left: dir < 0 ? first : last, right: dir < 0 ? last : first, shop: style === 'armazem' ? true : undefined }, rnd);
                });
            };
            row(-1);
            row(1);
            // muros do quintal nas ruas transversais
            for (const [z, dir] of [[z0, -1], [z1, 1]]) {
                const f = dir < 0 ? new Frame(b, x1Of(xi) - 11, Y + 0.16, z + 0.3, 0, -1, 0, 0) : new Frame(b, x0 + 11, Y + 0.16, z - 0.3, 0, 1, 0, 0);
                const L = x1Of(xi) - x0 - 22;
                if (L > 2) {
                    f.box('plasterOld', 0, L, 0, 2.7, -0.3, 0, 0xd6cab2, 0.85, true);
                    f.box('roofOld', -0.05, L + 0.05, 2.7, 2.8, -0.42, 0.12, 0xe0d0c0, 0.85, true);
                }
            }
        });
    }
    function x1Of(xi) { return BLOCKS_X[xi][1]; }

    alfandega();
    matriz();
    monteSerrat();
    const clock = buildStation({ ctx, b, units, group, mats, fill, surround: null, balcony, cornice, sign, tone, trees });

    // ---------- Alfândega (P07) ----------
    function alfandega() {
        const rnd = seeded(77);
        const col = lin(0xe9cf92);
        const L = 58, D = 27, H1 = 5.6, H = 11.2;
        const f = new Frame(b, 69, Y + 0.16, -194, -1, 0, 0, 0);
        const body = (fr, W, n, central) => {
            const st = W / n;
            for (const [y0, y1, arch] of [[0, H1, true], [H1, H, false]]) {
                const list = Array.from({ length: n }, (_, i) => {
                    const door = arch && central && i % 2 === 1;
                    return { u: (i + 0.5) * st, w: 1.5, y: y0 + (door ? 0.02 : arch ? 1.3 : 1.0), h: door ? 3.4 : arch ? 2.1 : 2.4, arch: arch ? 0.75 : 0, door };
                });
                fr.wall('plasterClean', 0, W, y0, y1, list, col, { ao0: y0 ? 0.97 : 0.7, ao1: 0.95, depth: 0.4 });
                for (const o of list) {
                    fill(fr, o, o.door ? 'door' : arch ? 'sash' : 'french', o.door ? 0x3c2a20 : TRIM, rnd, !low);
                    fr.surround(arch ? 'ashlar' : 'plasterClean', o, arch ? GRANITE : TRIM, { width: 0.22, out: 0.09, hood: !arch });
                }
            }
            for (let i = 0; i <= n; i += central ? 1 : n) {
                const u = Math.min(W - 0.7, Math.max(0, i * st - 0.35));
                fr.box('plasterClean', u, u + 0.7, 1.1, H - 0.7, 0, 0.16, TRIM);
                fr.box('plasterClean', u - 0.08, u + 0.78, H - 1.05, H - 0.72, 0, 0.24, TRIM);
            }
            fr.box('ashlar', 0, W, 0, 1.1, 0, 0.14, GRANITE, 0.86);
            fr.mould('plasterClean', 0, W, [[0, H1 - 0.3], [0.16, H1 - 0.2], [0.24, H1 - 0.02], [0.24, H1 + 0.08], [0, H1 + 0.14]], TRIM);
            cornice(fr, W, H, TRIM, 1.6);
            // platibanda de balaústres
            fr.box('plasterClean', 0, W, H, H + 0.3, -0.45, 0.1, TRIM, 1, true);
            fr.box('plasterClean', 0, W, H + 1.05, H + 1.25, -0.45, 0.12, TRIM, 1, true);
            for (let u = 0.2; u < W; u += low ? 0.9 : 0.36) units.add('balaustre', fr.matrix(u, H + 0.3, -0.17, 1, 1, 1), TRIM);
            for (let i = 0; i <= n; i += 2) { const u = Math.min(W - 0.4, i * st); fr.box('plasterClean', u, u + 0.4, H + 0.3, H + 1.25, -0.42, 0.06, TRIM, 1, true); units.add('vase', fr.matrix(u + 0.2, H + 1.25, -0.17, 1.2, 1.2, 1.2), TRIM); }
        };
        body(f, L, 15, false);
        body(f.side(0, 0, -1).b && new Frame(b, 69 + D, Y + 0.16, -194, 0, -1), D, 7, false);
        body(new Frame(b, 69, Y + 0.16, -194 + L, 0, 1), D, 7, false);
        body(new Frame(b, 69 + D, Y + 0.16, -194 + L, 1, 0), L, 15, false);
        // corpo central com frontão
        const c = new Frame(b, 66.6, Y + 0.16, -194 + L / 2 - 9, -1, 0);
        body(c, 18, 5, true);
        for (const s of [0, 1]) { const sf = s ? new Frame(b, 66.6, Y + 0.16, -194 + L / 2 + 9, 0, 1) : new Frame(b, 69, Y + 0.16, -194 + L / 2 - 9, 0, -1); sf.face('plasterClean', 0, 2.4, 0, H + 1.25, 0, col, 0.7, 1); }
        const pb = H + 1.25;
        b.tri('plasterClean', c.at(1, pb, 0), c.at(17, pb, 0), c.at(9, pb + 3, 0), [[0, 0], [16, 0], [8, 3]], col);
        for (const s of [-1, 1]) {
            const p = [c.at(9 + s * 8.6, pb - 0.1, 0.4), c.at(9 + s * 8.6, pb - 0.1, -2), c.at(9, pb + 3.3, -2), c.at(9, pb + 3.3, 0.4)];
            b.quad('plasterClean', ...(s > 0 ? p : [p[1], p[0], p[3], p[2]]), UV0, TRIM);
            const q = [c.at(9 + s * 8.6, pb - 0.1, 0.4), c.at(9, pb + 3.3, 0.4), c.at(9, pb + 2.8, 0.4), c.at(9 + s * 7.3, pb - 0.1, 0.4)];
            b.quad('plasterClean', ...(s < 0 ? q.reverse() : q).reverse(), UV0, tone(TRIM, 0.95));
        }
        for (const s of [-1, 1]) f.box('ashlar', L / 2 + s * 0 - 5, L / 2 + 5, 0, 0.18 * (s + 2), 2.4, 2.9 + (1 - s) * 0.4, GRANITE);
        sign(c, 5.6, 12.4, H1 - 0.02 + 0.2, 0.55, 27, 0.2);
        const roof = new Frame(b, 69.4, Y + 0.16, -193.6, -1, 0);
        hip(roof, L - 0.8, D - 0.8, H + 0.35, 3.4, 'roof', 0xe8dcd0);
        b.geo('paint', new THREE.CylinderGeometry(0.05, 0.08, 7, 6), 0xe8e2d2, new THREE.Matrix4().makeTranslation(67.5, Y + H + 7.6, -165));
        flags.push([67.5, Y + H + 10.9, -165]);
    }

    /** Quatro águas com cumeeira ao longo de u. */
    function hip(f, W, D, H, rise, key, color, over = 0) {
        const m = D / 2;
        const A = f.at(-over, H, over), B = f.at(W + over, H, over), C = f.at(W + over, H, -D - over), E = f.at(-over, H, -D - over);
        const R0 = f.at(m, H + rise, -m), R1 = f.at(W - m, H + rise, -m);
        const s = Math.hypot(m, rise);
        b.quad(key, A, B, R1, R0, [[0, -s], [W, -s], [W - m, 0], [m, 0]], color);
        b.quad(key, C, E, R0, R1, [[W, -s], [0, -s], [m, 0], [W - m, 0]], color);
        b.tri(key, B, C, R1, [[0, -s], [D, -s], [m, 0]], color);
        b.tri(key, E, A, R0, [[0, -s], [D, -s], [m, 0]], color);
        for (const [p, q] of [[R0, R1], [A, R0], [E, R0], [B, R1], [C, R1]]) ridge(p, q, key, color);
    }
    function ridge(p, q, key, color) {
        const a = new THREE.Vector3(...p), c = new THREE.Vector3(...q);
        const g = new THREE.CylinderGeometry(0.16, 0.16, a.distanceTo(c), 6, 1, true);
        b.geo(key, g, tone(color, 1.1), new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1)));
    }

    // ---------- matriz de duas torres e praça ----------
    function matriz() {
        const rnd = seeded(5);
        const w = lin(0xf5f0e4);
        const X0 = 117, Zc = 121;
        const f = new Frame(b, X0, Y + 0.5, Zc - 13, -1, 0);
        // torres nas pontas (6 m), corpo de 14 m
        const wallR = (fr, u0, u1, y0, y1, list) => fr.wall('plasterClean', u0, u1, y0, y1, list, w, { ao0: y0 ? 0.98 : 0.72, ao1: 0.98, depth: 0.4 });
        const portal = { u: 13, w: 3, y: 0, h: 4.4, arch: 1.5 };
        const sides = [{ u: 8.6, w: 1.8, y: 0, h: 3.2, arch: 0.9 }, { u: 17.4, w: 1.8, y: 0, h: 3.2, arch: 0.9 }];
        wallR(f, 6, 20, 0, 6.6, [portal, ...sides]);
        const win = [8.6, 13, 17.4].map((u) => ({ u, w: 1.5, y: 8, h: 2.3, arch: 0.75 }));
        wallR(f, 6, 20, 6.6, 12.6, win);
        for (const o of [portal, ...sides]) { fill(f, o, 'door', 0x4a3222, rnd, true); f.surround('ashlar', o, GRANITE, { width: 0.32, out: 0.14 }); }
        for (const o of win) { fill(f, o, 'sash', 0x6a7a72, rnd, true); f.surround('ashlar', o, GRANITE, { width: 0.24, out: 0.1, hood: true }); }
        cornice(f, 26, 12.6, 0xe6dfd0, 1.5);
        f.mould('ashlar', 0, 26, [[0, 6.3], [0.2, 6.42], [0.26, 6.6], [0, 6.75]], GRANITE);
        // frontispício em volutas com óculo e cruz
        const prof = [[7, 0], [7.3, 1.1], [8.6, 1.5], [9.4, 2.6], [10.6, 3.3], [11.4, 4.4], [13, 5.0], [14.6, 4.4], [15.4, 3.3], [16.6, 2.6], [17.4, 1.5], [18.7, 1.1], [19, 0]];
        for (let i = 0; i < prof.length - 1; i++) {
            const [a, ya] = prof[i], [c, yc] = prof[i + 1];
            for (const [ww, fl] of [[0, 0], [-0.7, 1]]) {
                const p = [f.at(a, 12.6, ww), f.at(c, 12.6, ww), f.at(c, 12.6 + yc, ww), f.at(a, 12.6 + ya, ww)];
                b.quad('plasterClean', ...(fl ? [p[1], p[0], p[3], p[2]] : p), [[a, 0], [c, 0], [c, yc], [a, ya]], w);
            }
            b.quad('ashlar', f.at(a, 12.6 + ya, 0.14), f.at(c, 12.6 + yc, 0.14), f.at(c, 12.6 + yc, -0.8), f.at(a, 12.6 + ya, -0.8), [[a, 0], [c, 0], [c, 0.9], [a, 0.9]], GRANITE);
            b.quad('ashlar', f.at(a, 12.4 + ya, 0.14), f.at(c, 12.4 + yc, 0.14), f.at(c, 12.6 + yc, 0.14), f.at(a, 12.6 + ya, 0.14), [[a, 0], [c, 0], [c, 0.2], [a, 0.2]], GRANITE);
        }
        const oc = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(...f.at(13, 14.7, 0.05));
        b.geo('ashlar', new THREE.TorusGeometry(0.85, 0.14, 6, 20), GRANITE, oc);
        b.geo('glass', new THREE.CircleGeometry(0.85, 20), 0x20262a, oc);
        cross(f, 13, 17.6, -0.35, 1.7);
        for (const u0 of [0, 20]) {
            for (const [nx, nz] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
                const o = [X0 + 3, Zc - 13 + u0 + 3];
                const fr = new Frame(b, o[0] + nx * 3 - 3 * nz, Y + 0.5, o[1] + nz * 3 + 3 * nx, nx, nz, u0, 0);
                const small = { u: 3, w: 1.1, y: 3.6, h: 1.7, arch: 0.55 }, m2 = { u: 3, w: 1.2, y: 8, h: 2, arch: 0.6 };
                wallR(fr, 0, 6, 0, 6.6, nx < 0 ? [small] : []);
                wallR(fr, 0, 6, 6.6, 12.6, nx <= 0 ? [m2] : []);
                if (nx < 0) { fill(fr, small, 'sash', 0x6a7a72, rnd, true); fr.surround('ashlar', small, GRANITE, { width: 0.2 }); }
                if (nx <= 0) { fill(fr, m2, 'sash', 0x6a7a72, rnd, true); fr.surround('ashlar', m2, GRANITE, { width: 0.2 }); }
                const bell = { u: 3, w: 1.9, y: 14.2, h: 2.4, arch: 0.95 };
                wallR(fr, 0, 6, 12.6, 19, [bell]);
                fr.surround('ashlar', bell, GRANITE, { width: 0.22, out: 0.1 });
                for (const u of [0, 5.45]) fr.box('ashlar', u, u + 0.55, 0, 18.4, 0, 0.12, GRANITE, 0.95);
                cornice(fr, 6, 12.6, 0xe6dfd0, 1.5);
                cornice(fr, 6, 19, 0xe6dfd0, 1.5);
            }
            const cx = X0 + 3, cz = Zc - 13 + u0 + 3;
            const T = (y) => new THREE.Matrix4().makeTranslation(cx, Y + 0.5 + y, cz);
            b.floor('dark', cx - 2.7, cx + 2.7, cz - 2.7, cz + 2.7, Y + 0.5 + 14, 0x5a5448, 0.6);
            b.geo('brass', new THREE.LatheGeometry([[0.72, 0], [0.62, 0.16], [0.46, 0.55], [0.36, 0.85], [0.14, 1], [0, 1.02]].map(([r, y]) => new THREE.Vector2(r, y)), 14), 0x8a6a34, T(15.2));
            b.geo('wood', new THREE.BoxGeometry(5.6, 0.22, 0.22), 0x6a5644, T(16.4));
            b.geo('plasterClean', new THREE.LatheGeometry([[3.05, 0], [3.15, 0.35], [2.95, 0.7], [2.85, 1.6], [2.35, 2.7], [1.5, 3.5], [0.85, 4.0], [0.72, 4.8], [0.85, 4.95], [0.4, 5.5], [0, 6.1]].map(([r, y]) => new THREE.Vector2(r, y)), 16), 0xd9d5c8, T(19));
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) units.add('pinha', new THREE.Matrix4().makeScale(1.7, 1.7, 1.7).setPosition(cx + sx * 2.8, Y + 0.5 + 19.05, cz + sz * 2.8), TRIM);
            cross(f, u0 + 3, 25, -3, 1.6);
        }
        // nave, sacristia e telhado
        const nave = new Frame(b, X0 + 6, Y + 0.5, Zc - 7, -1, 0);
        for (const [z, nz] of [[Zc - 8, -1], [Zc + 8, 1]]) {
            const fr = nz < 0 ? new Frame(b, X0 + 36, Y + 0.5, z, 0, -1) : new Frame(b, X0 + 6, Y + 0.5, z, 0, 1);
            const list = [3, 8.5, 14, 19.5, 25].map((u) => ({ u, w: 1.3, y: 6.4, h: 1.9, arch: 0.65 }));
            wallR(fr, 0, 30, 0, 11.4, list);
            for (const o of list) { fill(fr, o, 'sash', 0x6a7a72, rnd, false); fr.surround('ashlar', o, GRANITE, { width: 0.18 }); }
            cornice(fr, 30, 11.4, 0xe6dfd0, 1);
        }
        new Frame(b, X0 + 36, Y + 0.5, Zc + 8, 1, 0).face('plasterClean', 0, 16, 0, 11.4, 0, w, 0.7, 1);
        const rf = new Frame(b, X0 + 36.4, Y + 0.5, Zc - 8, 0, -1);
        gable(rf, 33, 16, 11.4, 4.6, { key: 'roofOld', color: lin(0xf0e2d4), over: 0.5, segs: 4, rnd });
        const g = new Frame(b, X0 + 36, Y + 0.5, Zc + 8, 1, 0);
        b.tri('plasterClean', g.at(0, 11.4), g.at(16, 11.4), g.at(8, 16), [[0, 0], [16, 0], [8, 4.6]], w);
        void nave;
        // adro com degraus
        for (let i = 0; i < 3; i++) b.box('ashlar', X0 - 5 + i * 0.4, X0, Y, Y + 0.17 * (i + 1), Zc - 12 + i * 0.4, Zc + 12 - i * 0.4, GRANITE);

        // praça: canteiros, chafariz, bancos, palmeiras imperiais, quiosques
        const px = 85;
        b.floor('earth', 67, 105, 95, 147, Y + 0.17, 0xd8ccb8);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            const x0 = px + (sx < 0 ? -16 : 4), z0 = Zc + (sz < 0 ? -23 : 5);
            b.box('ashlar', x0 - 0.15, x0 + 12.15, Y + 0.1, Y + 0.34, z0 - 0.15, z0 + 18.15, GRANITE);
            b.floor('rock', x0, x0 + 12, z0, z0 + 18, Y + 0.36, 0x9aa070);
            for (const [dx, dz] of [[2, 2.5], [10, 2.5], [2, 15.5], [10, 15.5]]) palms.push({ x: x0 + dx, y: Y + 0.2, z: z0 + dz, scale: 0.92 + rnd() * 0.22, rot: rnd() * 6 });
            trees.push({ x: x0 + 6, y: Y + 0.2, z: z0 + 9, scale: 0.75 + rnd() * 0.2, rot: rnd() * 6 });
            for (const dz of [4, 14]) bench(x0 + (sx < 0 ? 13 : -1), z0 + dz);
        }
        const L = (p, seg = 24) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
        b.geo('ashlar', L([[3.4, 0], [3.4, 0.25], [3.1, 0.3], [3.0, 0.75], [3.2, 0.85], [3.2, 0.95], [2.85, 0.95], [2.8, 0.3]]), GRANITE, new THREE.Matrix4().makeTranslation(px, Y + 0.16, Zc));
        b.geo('glass', new THREE.CircleGeometry(2.82, 24).rotateX(-Math.PI / 2), 0x3a463c, new THREE.Matrix4().makeTranslation(px, Y + 0.95, Zc));
        b.geo('iron', L([[0.7, 0.7], [0.5, 1.1], [0.32, 1.5], [0.26, 2.3], [1.25, 2.75], [1.4, 2.95], [1.3, 2.92], [0.3, 2.7], [0.18, 3.2], [0.2, 3.7], [0.62, 3.95], [0.7, 4.05], [0.2, 4.0], [0.1, 4.5], [0, 4.7]], 18), 0x33473c, new THREE.Matrix4().makeTranslation(px, Y + 0.16, Zc));
    }
    function cross(f, u, y, w, s) {
        f.box('iron', u - 0.05, u + 0.05, y, y + s, w - 0.05, w + 0.05, 0x24262a, 1, true);
        f.box('iron', u - s * 0.28, u + s * 0.28, y + s * 0.62, y + s * 0.62 + 0.09, w - 0.05, w + 0.05, 0x24262a, 1, true);
    }
    function bench(x, z) {
        for (let i = 0; i < 4; i++) b.box('wood', x - 0.22 + i * 0.12, x - 0.12 + i * 0.12, Y + 0.58, Y + 0.62, z - 1, z + 1, 0x8a7458);
        for (let i = 0; i < 3; i++) b.box('wood', x + 0.27, x + 0.3, Y + 0.72 + i * 0.13, Y + 0.82 + i * 0.13, z - 1, z + 1, 0x8a7458);
        for (const d of [-0.85, 0.85]) b.box('iron', x - 0.22, x + 0.3, Y + 0.16, Y + 0.58, z + d - 0.03, z + d + 0.03, 0x24302a);
    }

    // ---------- capela e escadaria do Monte Serrat ----------
    function monteSerrat() {
        // ponto mais alto da crista que olha para o porto
        let top = [0, 0, -1];
        for (let x = 640; x < 800; x += 10) for (let z = -70; z < 120; z += 10) { const h = landHeight(x, z) - (x - 640) * 0.16; if (h > top[2]) top = [x, z, h]; }
        const [hx, hz] = top;
        const hy = landHeight(hx, hz);
        const w = 0xf6f1e4;
        const f = new Frame(b, hx - 6, hy + 0.5, hz - 5, -1, 0);
        b.box('rock', hx - 12, hx + 16, hy - 9, hy + 0.5, hz - 10, hz + 10, 0xb8b0a0);
        b.box('plasterClean', hx - 6, hx + 11, hy + 0.5, hy + 8, hz - 5, hz + 5, w);
        gable(new Frame(b, hx + 11, hy + 0.5, hz - 5, 0, -1), 17, 10, 7.5, 3, { key: 'roofOld', color: lin(0xf0e2d4), over: 0.4, segs: 2, rnd: seeded(3) });
        b.tri('plasterClean', f.at(0, 7.5), f.at(10, 7.5), f.at(5, 10.9), UV0, w);
        b.box('plasterClean', hx - 7, hx - 3, hy + 0.5, hy + 14.5, hz + 5, hz + 9, w);
        b.geo('plasterClean', new THREE.ConeGeometry(2.7, 4.4, 4).rotateY(Math.PI / 4), 0xd0c8b8, new THREE.Matrix4().makeTranslation(hx - 5, hy + 16.7, hz + 7));
        const dk = (u0, u1, y0, y1) => f.box('dark', u0, u1, y0, y1, 0, 0.04, 0x2a2622);
        dk(4, 6, 0, 3.4); dk(1.6, 2.7, 4, 5.8); dk(7.3, 8.4, 4, 5.8); dk(11.3, 12.7, 9.5, 12);
        b.box('plasterClean', hx - 4, hx + 14, hy + 0.5, hy + 6.5, hz - 16, hz - 7, 0xefe4c8);
        gable(new Frame(b, hx + 14, hy + 0.5, hz - 16, 0, -1), 18, 9, 6, 2.2, { key: 'roofOld', color: lin(0xe8d8c8), over: 0.4, segs: 2, rnd: seeded(4) });
        for (let i = 0; i < 5; i++) b.box('dark', hx - 4.04, hx - 4, hy + 2.6, hy + 4.6, hz - 15 + i * 1.7, hz - 14 + i * 1.7, 0x3a332c);
        // escadaria: 14 lances em zigue-zague subindo a encosta
        const foot = 548;
        const turns = 14;
        let prev = null;
        for (let i = 0; i <= turns; i++) {
            const x = foot + ((hx - 14 - foot) * i) / turns;
            const z = hz + (i % 2 ? 26 : -26) * (1 - i / turns * 0.55) + Math.sin(i * 1.7) * 4;
            if (prev) {
                const n = 5;
                for (let k = 0; k < n; k++) {
                    const p = [k, k + 1].map((q) => { const px = prev[0] + ((x - prev[0]) * q) / n, pz = prev[1] + ((z - prev[1]) * q) / n; return [px, landHeight(px, pz) + 1.5, pz]; });
                    const W2 = 2.2;
                    const [a, c] = p;
                    const up = (q, d) => [q[0] + d, q[1], q[2]];
                    const v = [up(a, -W2), up(c, -W2), up(c, W2), up(a, W2)];
                    const fwd = c[2] > a[2];
                    b.quad('ashlar', ...(fwd ? v : [v[1], v[0], v[3], v[2]]), UV0, 0xe6dfce);
                    // muro caiado do lado do vale: é ele que se vê do porto
                    const lo = (q) => [q[0] - W2, q[1] - 3.2, q[2]], hi = (q) => [q[0] - W2, q[1] + 1.0, q[2]];
                    b.quad('plasterClean', ...(fwd ? [lo(a), lo(c), hi(c), hi(a)] : [lo(c), lo(a), hi(a), hi(c)]), [[0, 0], [6, 0], [6, 4], [0, 4]], 0xf0eadb);
                    b.quad('plasterClean', ...(fwd ? [hi(c), hi(a), lo(a), lo(c)] : [hi(a), hi(c), lo(c), lo(a)]).reverse(), [[0, 0], [6, 0], [6, 4], [0, 4]], 0xe0d8c8);
                }
                if (i % 2 === 0) b.box('plasterClean', x - 2, x + 2, landHeight(x, z), landHeight(x, z) + 5, z - 2, z + 2, 0xf4efe2);
            }
            prev = [x, z];
        }
    }

    // ---------- varais ----------
    {
        const CLOTH = [0xf0ece0, 0xe6e0d0, 0xb8c4cc, 0xd8c8b0, 0xc09a90, 0xf4f0e6];
        for (const l of lines) {
            const rnd = seeded(Math.floor(l.seed * 1e6));
            l.f.box('rope', l.u0, l.u1, 2.05, 2.065, l.w, l.w + 0.015, 0xb8ab90);
            for (let u = l.u0 + 0.15; u < l.u1 - 0.5;) {
                const cw = 0.4 + rnd() * 0.7, ch = 0.6 + rnd() * 0.8;
                if (u + cw > l.u1) break;
                b.quad('canvas', l.f.at(u, 2.05 - ch, l.w + 0.05), l.f.at(u + cw, 2.05 - ch * 0.96, l.w - 0.04), l.f.at(u + cw, 2.05, l.w), l.f.at(u, 2.05, l.w), UV0, CLOTH[Math.floor(rnd() * CLOTH.length)]);
                u += cw + 0.08;
            }
        }
    }

    const streets = createStreets({ ctx, world, b, units, group, mats, blocks, palms, trees, bench, sign, awning, frame: (...a) => new Frame(b, ...a) });

    b.build(group, { name: 'cidade', noCast: ['street', 'earth', 'sheet', 'glass', 'dark', 'rock', 'signs'] });

    const lathe = (p, seg) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const paint = { material: mats.paint };
    units.build(group, {
        sash: { geometry: UNITS.sash(), ...paint }, french: { geometry: UNITS.french(), ...paint }, door: { geometry: UNITS.door(), ...paint },
        shutter: { geometry: UNITS.shutter(), ...paint, cast: high }, plain: { geometry: UNITS.plain(), ...paint }, leaf: { geometry: UNITS.leaf(), material: doubleSided(mats.paint) },
        glass: { geometry: glassGeometry(), material: mats.glass },
        vase: { geometry: lathe([[0.16, 0], [0.16, 0.08], [0.07, 0.14], [0.09, 0.22], [0.22, 0.42], [0.24, 0.62], [0.17, 0.7], [0.2, 0.76], [0, 0.78]], 8), material: mats.plasterClean, cast: true },
        pinha: { geometry: lathe([[0.17, 0], [0.17, 0.1], [0.08, 0.16], [0.17, 0.32], [0.19, 0.46], [0.12, 0.66], [0, 0.82]], 8), material: mats.plasterClean, cast: true },
        balaustre: { geometry: lathe([[0.08, 0], [0.05, 0.1], [0.09, 0.28], [0.045, 0.5], [0.08, 0.75]], 6), material: mats.plasterClean },
        ...streets.defs
    });
    if (palms.length) group.add(instanceKit(createPalmKit({ kind: 'imperial', seed: 3 }), palms));
    if (trees.length) group.add(instanceKit(createTreeKit({ kind: 'round', seed: 8 }), low ? trees.filter((_, i) => i % 3 === 0) : trees, { castShadow: !low }));

    const banners = flags.map((p) => createFlag(group, p));
    return {
        update(t, dt, camera) {
            streets.update(t, dt, camera);
            clock?.update?.(t);
            for (const f of banners) f(t);
        }
    };
}
const flags = [];

function doubleSided(m) {
    const c = m.clone();
    c.side = THREE.DoubleSide;
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    return c;
}

/** Bandeira brasileira de 1889: pano 2,2 × 1,5 m, onda que cresce da tralha à ponta. */
function createFlag(parent, [x, y, z]) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 180;
    const g = c.getContext('2d');
    g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, 256, 180);
    g.fillStyle = '#d9b02c'; g.beginPath(); g.moveTo(24, 90); g.lineTo(128, 18); g.lineTo(232, 90); g.lineTo(128, 162); g.fill();
    g.fillStyle = '#22386e'; g.beginPath(); g.arc(128, 90, 42, 0, 7); g.fill();
    g.strokeStyle = '#e8e4d6'; g.lineWidth = 7; g.beginPath(); g.arc(112, 176, 88, -1.9, -1.02); g.stroke();
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(2.2, 1.5, 12, 4).translate(1.1, -0.75, 0);
    const rest = geo.attributes.position.array.slice();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85 }));
    m.position.set(x, y, z);
    m.rotation.y = -0.9;
    m.castShadow = true;
    parent.add(m);
    return (t) => {
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const u = rest[i * 3], v = rest[i * 3 + 1], k = u / 2.2;
            const w = Math.sin(u * 3.1 - t * 5.2 + v * 0.8) * 0.16 * k + Math.sin(u * 1.3 - t * 2.3) * 0.2 * k;
            p.setXYZ(i, u * 0.96, v - k * k * 0.32 + Math.sin(u * 2 - t * 3) * 0.04 * k, w);
        }
        p.needsUpdate = true;
        geo.computeVertexNormals();
    };
}

void smoothstep;
void wallShade;
void SIGNS;
