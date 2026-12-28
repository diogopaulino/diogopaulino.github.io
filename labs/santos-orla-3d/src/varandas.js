/**
 * Volumes de planta livre das fachadas: varanda curva, em serrilha ou que dobra a esquina, pano
 * envidraçado ondulado, quina redonda, pilar, frontão, arco e telhado de telha.
 *
 * Uma planta é uma linha de pontos [u, d] na fachada: u corre da esquerda para a direita de quem
 * olha, d sai da parede. O lado de fora fica à esquerda de quem percorre a linha, ou seja, a
 * normal do trecho (du, dd) é (−dd, du). Por pavimento a linha vira testeira, laje, peitoril e
 * vidro. Tudo entra na malha do setor (Shell, torres.js).
 */
import { MAT, PANE, FRAME } from './fachada.js';

const X = (f, p) => f.ox + f.tx * p[0] + f.nx * p[1];
const Z = (f, p) => f.oz + f.tz * p[0] + f.nz * p[1];
const byte = (v) => Math.floor(v * 255);

/** Linha afastada `e` metros para fora (negativo = para dentro). */
export const grow = (path, e) => path.map((p, k) => {
    const a = path[Math.max(0, k - 1)];
    const b = path[Math.min(path.length - 1, k + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - (b[1] - a[1]) / l * e, p[1] + (b[0] - a[0]) / l * e];
});

/** Curva d = fn(t), t de 0 a 1, em n trechos entre u0 e u1. */
export const wave = (u0, u1, fn, n = 12) => Array.from({ length: n + 1 }, (_, k) => [u0 + (u1 - u0) * k / n, fn(k / n)]);

/** Quarto de volta de raio r: dobra a quina da direita (centro em [cu, cd]) ou chega da esquerda. */
export const bend = (cu, cd, r, left = false, n = 6) => Array.from({ length: n + 1 }, (_, k) => {
    const a = (k / n) * Math.PI / 2;
    return left ? [cu - Math.cos(a) * r, cd + Math.sin(a) * r] : [cu + Math.sin(a) * r, cd + Math.cos(a) * r];
});

/** Pano vertical ao longo da linha. */
export function strip(f, path, v0, v1, color, code = MAT.paint, { drip = 0, back = false } = {}) {
    const h = v1 - v0;
    if (h < 0.004) return;
    let run = 0;
    for (let k = 1; k < path.length; k++) {
        const p = back ? path[k] : path[k - 1];
        const q = back ? path[k - 1] : path[k];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 0.004) continue;
        const x = X(f, p);
        const z = Z(f, p);
        f.shell.quad(x, v0, z, X(f, q) - x, 0, Z(f, q) - z, 0, h, 0, color, [code, f.seed, 0, 0], [[run, v0, h, drip], [run + l, v0, h, drip], [run + l, v1, 0, drip], [run, v1, 0, drip]]);
        run += l;
    }
}

/** Vidro ao longo da linha: uma folha a cada `pane` metros; o cômodo muda a cada três trechos. */
export function glassStrip(f, path, v0, v1, rnd, frame, opt = PANE.curtain, pane = 0.8) {
    const h = v1 - v0;
    if (h < 0.1) return;
    let seed = rnd();
    for (let k = 1; k < path.length; k++) {
        const [p, q] = [path[k - 1], path[k]];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 0.02) continue;
        if (k % 3 === 0) seed = rnd();
        const x = X(f, p);
        const z = Z(f, p);
        f.shell.quad(x, v0, z, X(f, q) - x, 0, Z(f, q) - z, 0, h, 0, 0xffffff, [MAT.glass, byte(seed), Math.min(15, Math.max(1, Math.round(l / pane))) + frame * 16, opt], [[0, 0, l, h], [l, 0, l, h], [l, h, l, h], [0, h, l, h]]);
    }
}

/** Laje entre duas linhas com o mesmo número de pontos; up = 1 olha para cima, −1 para baixo. */
export function plate(f, out, inn, v, up, color, code = MAT.paint) {
    for (let k = 1; k < out.length; k++) {
        const ring = up > 0 ? [out[k - 1], out[k], inn[k], inn[k - 1]] : [inn[k - 1], inn[k], out[k], out[k - 1]];
        f.shell.poly(ring.map((p) => [X(f, p), v, Z(f, p)]), [0, up, 0], color, [code, f.seed, 0, 0], ring.map((p) => [p[0], p[1], 0, 0]));
    }
}

/** Guarda-corpo leve ao longo da linha, em planos instanciados (city.js). */
export function railStrip(ctx, f, path, v, h, kind, tint) {
    for (let k = 1; k < path.length; k++) {
        const [p, q] = [path[k - 1], path[k]];
        const du = q[0] - p[0];
        const dd = q[1] - p[1];
        const w = Math.hypot(du, dd);
        if (w < 0.05) continue;
        ctx.rails.push({ face: f, u: (p[0] + q[0]) / 2, at: (p[1] + q[1]) / 2, v, w, h, d: 0.02, kind, tint, turn: -Math.atan2(dd, du) });
    }
}

const RAIL = { glass: 0, iron: 1, tube: 3 };

/**
 * Fundo da varanda, da esquerda para a direita, em faixas `w`: 'pano' cego ou 'vidro' por
 * pavimento (porta de `door` metros). Sem lista, porta de correr de ponta a ponta.
 */
function backdrop(ctx, face, u0, u1, s, from, to) {
    const { G, H, wall, code, flat, rnd } = ctx;
    const wc = s.wall ?? wall;
    const list = s.fundo ?? [{ w: 0.35, t: 'pano' }, { w: Math.max(0.8, u1 - u0 - 0.7), t: 'vidro' }, { w: 0.35, t: 'pano' }];
    const sum = list.reduce((k, it) => k + it.w, 0);
    const R = flat ? 0 : 0.12;
    let u = u0;
    for (const it of list) {
        const a = u;
        const b = u = a + (it.w / sum) * (u1 - u0);
        const c = it.color ?? wc;
        const cc = it.code ?? s.code ?? code;
        if (it.t === 'pano') {
            face.wall(a, b, ctx.base, ctx.top, 0, c, cc, 0.3);
            continue;
        }
        let last = ctx.base;
        for (let f = from; f < to; f++) {
            const v0 = G + (f - 1) * H + (it.sill ?? 0.04);
            const v1 = Math.min(v0 + (it.door ?? s.door ?? 2.3), G + f * H - 0.22);
            face.wall(a, b, last, v0, 0, c, cc, 0);
            face.glass(a, b, v0, v1, -R, 0xffffff, rnd(), it.panes ?? Math.max(1, Math.round((b - a) / 0.95)), it.frame ?? s.frame ?? ctx.frame, it.opt ?? PANE.curtain);
            if (R) face.reveal(a, b, v0, v1, -R, 0, c, cc);
            last = v1;
        }
        face.wall(a, b, last, ctx.top, 0, c, cc, 0.4);
    }
}

/**
 * Varanda de planta livre. `path(W)` devolve a linha de fora; `inner(W)` a de dentro, quando a
 * varanda dobra a quina. rail: 'wall' peitoril cheio, 'mista' peitoril com tubo, 'iron', 'glass',
 * 'tube'. `fillet` é o filete pintado na testeira; `blocos`, a fiada de consolos sob o peitoril.
 */
export function plan(ctx, face, u0, u1, s) {
    const { G, H, floors, rnd } = ctx;
    const W = u1 - u0;
    const move = ([u, d]) => [u0 + u, d];
    const out = s.path(W).map(move);
    const inn = s.inner ? s.inner(W).map(move) : out.map(([u, d]) => [Math.min(u1, Math.max(u0, u)), Math.min(0, d)]);
    const from = s.from ?? 1;
    const to = Math.min(s.to ?? floors, floors);
    if (s.fundo !== null) backdrop(ctx, face, u0, u1, s, from, to);
    const t = s.thick ?? 0.18;
    const edge = s.edge ?? ctx.slab;
    const rail = s.rail ?? 'iron';
    const ph = s.ph ?? (rail === 'mista' ? 0.72 : 1.0);
    const solid = rail === 'wall' || rail === 'mista';
    const inside = grow(out, -0.12);
    const pane = grow(out, -0.05);
    const line = s.fillet !== undefined ? grow(out, 0.012) : null;
    const top = s.lid ? to + 1 : to;
    for (let f = from; f < top; f++) {
        const v = G + (f - 1) * H;
        const floor = f < to;
        strip(face, out, v - t, v + 0.02, edge, s.edgeCode ?? MAT.paint, { drip: 1 });
        plate(face, out, inn, v - t, -1, s.under ?? 0xe7e3d9);
        plate(face, out, inn, v + 0.02, 1, floor ? 0xb9b3a6 : 0xa9a69c, floor ? MAT.paint : MAT.roof);
        if (line) strip(face, line, v - t * 0.62, v - t * 0.3, s.fillet);
        if (!floor) continue;
        if (s.blocos !== undefined) strip(face, grow(out, 0.03), v - t - 0.2, v - t, s.blocos, MAT.block);
        if (solid) {
            const c = s.railTint ?? edge;
            const code = s.railCode ?? s.edgeCode ?? MAT.paint;
            strip(face, out, v + 0.02, v + ph, c, code, { drip: 1 });
            strip(face, inside, v + 0.02, v + ph, c, code, { back: true });
            plate(face, out, inside, v + ph, 1, s.cope ?? c, code);
            if (rail === 'mista') railStrip(ctx, face, grow(out, -0.06), v + ph, 0.32, RAIL.tube, s.tubo ?? 0xf2f2ee);
        } else railStrip(ctx, face, grow(out, -0.04), v + 0.02, ph, RAIL[rail], s.railTint ?? (rail === 'glass' ? 0xcfe3e2 : 0x23282a));
        if (rnd() < (s.closed ?? 0.2)) {
            const v0 = v + (solid ? ph : 0.04);
            glassStrip(face, pane, v0, v + H - t - 0.01, rnd, s.closedFrame ?? ctx.closedFrame, PANE.curtain | PANE.enclosed | (solid ? 0 : PANE.low), s.pane ?? 0.85);
        }
    }
    // pilares finos na beira da laje, em frações da largura
    for (const k of s.pilares ?? []) face.box(u0 + W * k - 0.09, u0 + W * k + 0.09, G, G + (to - 1) * H, (s.pilarD ?? 1.3) - 0.34, (s.pilarD ?? 1.3) - 0.16, s.pilarTint ?? edge, MAT.paint, { bottom: false, top: false });
}

/**
 * Corpo envidraçado saliente de planta livre, contínuo do 1º pavimento ao topo. `solid(k, n)`
 * diz quais trechos são cegos; `band` = { h, color, out } é a faixa que contorna cada laje.
 */
export function volume(ctx, face, u0, u1, s) {
    const { G, H, floors, wall, code, rnd } = ctx;
    const W = u1 - u0;
    const out = s.path(W).map(([u, d]) => [u0 + u, d]);
    const inn = s.inner ? s.inner(W).map(([u, d]) => [u0 + u, d]) : out.map(([u, d]) => [Math.min(u1, Math.max(u0, u)), Math.min(0, d)]);
    const from = s.from ?? 1;
    const to = Math.min(s.to ?? floors, floors);
    const y0 = from > 1 ? G + (from - 1) * H - 0.1 : ctx.base;
    const y1 = (s.cap === undefined ? G + (to - 1) * H : ctx.top + s.cap);
    facade(ctx, face, out, y0, y1, s, from, to);
    plate(face, out, inn, y0, -1, s.under ?? 0xe7e3d9);
    plate(face, out, inn, y1, 1, 0xa9a69c, MAT.roof);
    if (!s.livre) {
        // parede atrás, só o que aparece acima do corpo
        if (y1 < ctx.top) face.wall(u0, u1, y1, ctx.top, 0, wall, code, 0.4);
        if (y0 > ctx.base) face.wall(u0, u1, ctx.base, y0, 0, wall, code, 0.2);
    }
}

/** Peitoril, vidro e verga por pavimento ao longo de uma linha, de y0 a y1. */
export function facade(ctx, face, out, y0, y1, s, from = 1, to = ctx.floors) {
    const { G, H, wall, code, rnd } = ctx;
    const n = out.length - 1;
    const c = s.parapet ?? s.wall ?? wall;
    const cc = s.code ?? code;
    const sill = s.sill ?? 0.9;
    const hh = Math.min(s.hh ?? 1.5, H - sill - 0.12);
    const cut = (blind) => {
        // trechos seguidos do mesmo tipo viram uma linha só
        const list = [];
        for (let k = 1; k <= n; k++) {
            if (!!s.solid?.(k, n) !== blind) continue;
            const last = list[list.length - 1];
            if (last && last[last.length - 1] === out[k - 1]) last.push(out[k]);
            else list.push([out[k - 1], out[k]]);
        }
        return list;
    };
    const open = cut(false);
    const shut = cut(true);
    const sc = s.solidTint ?? s.wall ?? wall;
    for (const p of shut) strip(face, p, y0, y1, sc, s.solidCode ?? cc, { drip: 0.4 });
    let last = y0;
    for (let f = from; f < to; f++) {
        const v0 = G + (f - 1) * H + sill;
        for (const p of open) {
            strip(face, p, last, v0, c, cc, { drip: 0.8 });
            glassStrip(face, p, v0, v0 + hh, rnd, s.frame ?? ctx.frame, s.opt ?? (PANE.curtain | PANE.transom), s.pane ?? 0.85);
        }
        last = v0 + hh;
    }
    for (const p of open) strip(face, p, last, y1, c, cc, { drip: 0.4 });
    if (s.band) {
        const b = grow(out, s.band.out ?? 0.08);
        for (let f = from; f <= to; f++) {
            const v = G + (f - 1) * H + (s.band.at ?? 0);
            const h = s.band.h ?? 0.3;
            strip(face, b, v - h / 2, v + h / 2, s.band.color, s.band.code ?? MAT.paint, { drip: 1 });
            plate(face, b, out, v + h / 2, 1, s.band.color);
            plate(face, b, out, v - h / 2, -1, s.band.color);
        }
    }
}

/** Pilar redondo. */
export function pillar(face, u, d, r, v0, v1, color, code = MAT.paint, n = 10) {
    const ring = Array.from({ length: n + 1 }, (_, k) => {
        const a = Math.PI - (k / n) * Math.PI * 2;
        return [u + Math.cos(a) * r, d + Math.sin(a) * r];
    });
    strip(face, ring, v0, v1, color, code);
}

/** Placa recortada: base em v0 e contorno de cima em `top` = [[u, v]…], entre d0 e d1. */
export function profile(face, top, v0, d0, d1, color, code = MAT.paint, cope = color) {
    const P = (u, v, d) => [X(face, [u, d]), v, Z(face, [u, d])];
    const mat = [code, face.seed, 0, 0];
    const F = [face.nx, 0, face.nz];
    const B = [-face.nx, 0, -face.nz];
    for (let k = 1; k < top.length; k++) {
        const [a, va] = top[k - 1];
        const [b, vb] = top[k];
        const cells = [[a, v0, va - v0, 0.6], [b, v0, vb - v0, 0.6], [b, vb, 0, 0.6], [a, va, 0, 0.6]];
        if (b - a > 0.003) {
            face.shell.poly([P(a, v0, d1), P(b, v0, d1), P(b, vb, d1), P(a, va, d1)], F, color, mat, cells);
            face.shell.poly([P(b, v0, d0), P(a, v0, d0), P(a, va, d0), P(b, vb, d0)], B, color, mat, [cells[1], cells[0], cells[3], cells[2]]);
        }
        const l = Math.hypot(b - a, vb - va) || 1;
        const s = -(vb - va) / l;
        face.shell.poly([P(a, va, d1), P(b, vb, d1), P(b, vb, d0), P(a, va, d0)], [face.tx * s, (b - a) / l, face.tz * s], cope, mat, [[0, 0, 0, 0], [l, 0, 0, 0], [l, d1 - d0, 0, 0], [0, d1 - d0, 0, 0]]);
    }
    const [u0, h0] = top[0];
    const [u1, h1] = top[top.length - 1];
    face.side(u0, v0, h0, d0, d1, -1, color, code);
    face.side(u1, v0, h1, d0, d1, 1, color, code);
}

/** Vão em arco: retângulo de vidro com meia-lua em cima e moldura saliente. */
export function arched(face, c, w, v0, v1, d, rnd, frame, ring, { panes = 2, rise = 0.5, opt = PANE.curtain } = {}) {
    const N = 8;
    const h = v1 - v0;
    const r = w / 2;
    const spring = v1 - r * rise * 2;
    const H = v1 - v0;
    const seed = byte(rnd());
    const mat = [MAT.glass, seed, panes + frame * 16, opt];
    const arc = Array.from({ length: N + 1 }, (_, k) => {
        const a = Math.PI - (k / N) * Math.PI;
        return [c + Math.cos(a) * r, spring + Math.sin(a) * r * rise * 2];
    });
    const P = (u, v, dd) => [X(face, [u, dd]), v, Z(face, [u, dd])];
    const cell = (u, v) => [u - c + r, v - v0, w, h];
    for (let k = 1; k <= N; k++) {
        const [a, va] = arc[k - 1];
        const [b, vb] = arc[k];
        face.shell.poly([P(a, v0, d + 0.02), P(b, v0, d + 0.02), P(b, vb, d + 0.02), P(a, va, d + 0.02)], [face.nx, 0, face.nz], 0xffffff, mat, [cell(a, v0), cell(b, v0), cell(b, vb), cell(a, va)]);
        if (ring === undefined) continue;
        // arquivolta: anel de 14 cm em relevo
        const g = (u, v) => [c + (u - c) * (1 + 0.28 / w), spring + (v - spring) * (1 + 0.28 / H)];
        const [ga, gva] = g(a, va);
        const [gb, gvb] = g(b, vb);
        face.shell.poly([P(a, va, d + 0.09), P(b, vb, d + 0.09), P(gb, gvb, d + 0.09), P(ga, gva, d + 0.09)], [face.nx, 0, face.nz], ring, [MAT.paint, face.seed, 0, 0], [[a, 0, 0, 0], [b, 0, 0, 0], [b, 0.1, 0, 0], [a, 0.1, 0, 0]]);
    }
    if (ring !== undefined) {
        for (const s of [-1, 1]) face.box(c + s * r + (s < 0 ? -0.14 : 0), c + s * r + (s < 0 ? 0 : 0.14), v0, spring, d, d + 0.09, ring, MAT.paint, { bottom: false, top: false });
        face.box(c - r - 0.2, c + r + 0.2, v0 - 0.14, v0, d, d + 0.14, ring);
    }
}

/** Telhado de quatro águas (ou duas, com `gable`) sobre o retângulo [u0, u1] × [d0, d1]. */
export function roof(face, u0, u1, d0, d1, v, h, over, color, { gable = false, white = 0xe9e6dc } = {}) {
    const [a, b, c, e] = [u0 - over, u1 + over, d0 - over, d1 + over];
    const wide = b - a >= e - c;
    const inset = gable ? 0 : Math.min(b - a, e - c) / 2;
    const r = wide ? [[a + inset, (c + e) / 2], [b - inset, (c + e) / 2]] : [[(a + b) / 2, e - inset], [(a + b) / 2, c + inset]];
    const P = (p, y) => [X(face, p), y, Z(face, p)];
    const slope = (p, q, m, n) => {
        // p → q é o beiral visto de fora; m, n a cumeeira
        const dx = q[0] - p[0];
        const dd = q[1] - p[1];
        const l = Math.hypot(dx, dd);
        const out = [-dd / l, dx / l];
        const run = Math.abs((m[0] - p[0]) * out[0] + (m[1] - p[1]) * out[1]) || 0.01;
        const k = Math.hypot(run, h);
        const N = [(face.tx * out[0] + face.nx * out[1]) * h / k, run / k, (face.tz * out[0] + face.nz * out[1]) * h / k];
        const at = (pt) => ((pt[0] - p[0]) * dx + (pt[1] - p[1]) * dd) / l;
        face.shell.poly([P(p, v), P(q, v), P(n, v + h), P(m, v + h)], N, color, [MAT.telha, face.seed, 0, 0], [[0, 0, 0, 0], [l, 0, 0, 0], [at(n), k, 0, 0], [at(m), k, 0, 0]]);
    };
    const [fl, fr, bl, br] = [[a, e], [b, e], [a, c], [b, c]];
    if (wide) {
        slope(fl, fr, r[0], r[1]);
        slope(br, bl, r[1], r[0]);
        slope(fr, br, r[1], r[1]);
        slope(bl, fl, r[0], r[0]);
    } else {
        slope(fl, fr, r[0], r[0]);
        slope(br, bl, r[1], r[1]);
        slope(fr, br, r[0], r[1]);
        slope(bl, fl, r[1], r[0]);
    }
    // testeira e forro do beiral
    const eave = [fl, fr, br, bl, fl];
    strip(face, eave, v - 0.16, v + 0.02, white);
    plate(face, [fl, fr], [bl, br], v - 0.16, -1, white);
}
