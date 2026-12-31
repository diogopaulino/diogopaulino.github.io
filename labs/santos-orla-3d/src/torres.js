/**
 * Torres da 1ª fila com volume de verdade: janela recuada na parede, sacada com laje e parapeito,
 * persiana, condensadora, platibanda, casa de máquinas e portaria. Cor, altura e nome vêm de
 * city.js; o desenho da fachada vem dos tipos abaixo, cada um tirado de prédios das fotos da orla
 * (Wikimedia Commons: vistas da Aparecida, do Embaré, do José Menino, do canal 4 e da Praça das
 * Bandeiras).
 *
 * Uma fachada é uma fila de COLUNAS (`t` = tipo, `w` = largura relativa) repetida por pavimento:
 *   win    janela com peitoril de 0,95 m; ring = moldura pintada, ledge = peitoril saliente,
 *          spandrel = pano colorido entre pavimentos, ac = chance de condensadora
 *   balc   sacada em balanço com porta de correr; parte delas fechada com vidro
 *   logg   sacada recuada, com parapeito de concreto na linha da fachada
 *   bay    caixa envidraçada saliente
 *   wall   pano cego
 *   plan   sacada de planta livre: curva, serrilha, chanfro, volta na quina (varandas.js)
 *   volume corpo envidraçado de planta livre
 * Medidas: pé-direito H = (altura − térreo) / (pavimentos − 1); térreo de 3,4 m com portaria ou
 * 4,2 m com loja. Recuo do vidro 16 cm, peitoril 95 cm, porta de sacada 2,25 m.
 *
 * Prédio com retrato (retratos.js) traz a própria descrição em `b.retrato`, com três campos a mais:
 * `west`/`east` para as laterais, `coroa(K)` para o topo e `terreo(K)` para o piso da rua.
 *
 * Tudo entra numa malha por setor (fachada.js). Em `low` as laterais ficam sem espaleta.
 */
import * as THREE from 'three';
import { LAND_Y } from './config.js';
import { MAT, PANE, FRAME, towerMaterial } from './fachada.js';
import { plan, volume, roof as tiles } from './varandas.js';

const REC = 0.16;
const rgb = new Map();
const bytes = (hex) => {
    let c = rgb.get(hex);
    if (!c) rgb.set(hex, c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]);
    return c;
};
const shade = (hex, k) => {
    const [r, g, b] = bytes(hex);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return (f(r) << 16) | (f(g) << 8) | f(b);
};

/** Malha que cresce aos poucos; tudo em quadriláteros já no mundo. */
export class Shell {
    constructor() {
        this.size = 0;
        this.reserve(4096);
        this.m = new THREE.Matrix4();
    }

    reserve(quads) {
        const grow = (Type, k, old) => {
            const a = new Type(quads * 4 * k);
            if (old) a.set(old);
            return a;
        };
        this.pos = grow(Float32Array, 3, this.pos);
        this.nor = grow(Int8Array, 4, this.nor);
        this.col = grow(Uint8Array, 4, this.col);
        this.cell = grow(Float32Array, 4, this.cell);
        this.mat = grow(Uint8Array, 4, this.mat);
        this.cap = quads;
    }

    /**
     * Quadrilátero em coordenadas do prédio: canto p, lado `a` (horizontal) e lado `b`.
     * cells = [c0, c1, c2, c3] na ordem (p, p+a, p+a+b, p+b).
     */
    quad(px, py, pz, ax, ay, az, bx, by, bz, color, mat, cells) {
        if (this.size >= this.cap) this.reserve(this.cap * 2);
        const e = this.m.elements;
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        const wx = Math.round((e[0] * nx + e[4] * ny + e[8] * nz) * 127);
        const wy = Math.round((e[1] * nx + e[5] * ny + e[9] * nz) * 127);
        const wz = Math.round((e[2] * nx + e[6] * ny + e[10] * nz) * 127);
        const c = bytes(color);
        for (let k = 0; k < 4; k++) {
            const u = k === 1 || k === 2 ? 1 : 0;
            const v = k > 1 ? 1 : 0;
            const x = px + ax * u + bx * v;
            const y = py + ay * u + by * v;
            const z = pz + az * u + bz * v;
            const o = (this.size * 4 + k);
            this.pos[o * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
            this.pos[o * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
            this.pos[o * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
            this.nor.set([wx, wy, wz, 0], o * 4);
            this.col.set([c[0], c[1], c[2], 255], o * 4);
            this.cell.set(cells[k], o * 4);
            this.mat.set(mat, o * 4);
        }
        this.size++;
    }

    /**
     * Quatro cantos quaisquer em volta do pano; `n` é a normal no referencial do prédio e decide
     * o lado visível, então a ordem dos pontos pode vir em qualquer sentido.
     */
    poly(pts, n, color, mat, cells) {
        const [a, b, c, d] = pts;
        const [ux, uy, uz, vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2], d[0] - b[0], d[1] - b[1], d[2] - b[2]];
        const [gx, gy, gz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        if (gx * gx + gy * gy + gz * gz < 1e-9) return;
        if (gx * n[0] + gy * n[1] + gz * n[2] < 0) {
            pts = [a, d, c, b];
            cells = [cells[0], cells[3], cells[2], cells[1]];
        }
        if (this.size >= this.cap) this.reserve(this.cap * 2);
        const e = this.m.elements;
        const l = 127 / (Math.hypot(n[0], n[1], n[2]) || 1);
        const nor = [0, 1, 2].map((k) => Math.round((e[k] * n[0] + e[4 + k] * n[1] + e[8 + k] * n[2]) * l));
        const rgb_ = bytes(color);
        for (let k = 0; k < 4; k++) {
            const [x, y, z] = pts[k];
            const o = this.size * 4 + k;
            for (let j = 0; j < 3; j++) this.pos[o * 3 + j] = e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j];
            this.nor.set([...nor, 0], o * 4);
            this.col.set([...rgb_, 255], o * 4);
            this.cell.set(cells[k], o * 4);
            this.mat.set(mat, o * 4);
        }
        this.size++;
    }

    build(material) {
        const n = this.size;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 12), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 16), 4, true));
        g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 16), 4, true));
        g.setAttribute('aCell', new THREE.BufferAttribute(this.cell.slice(0, n * 16), 4));
        g.setAttribute('aMat', new THREE.BufferAttribute(this.mat.slice(0, n * 16), 4, true));
        const idx = new Uint32Array(n * 6);
        for (let k = 0; k < n; k++) idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, material);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.name = 'torres';
        return mesh;
    }
}

/** Uma fachada: u ao longo da parede (da esquerda para a direita de quem olha), v = altura, d = para fora. */
export class Face {
    constructor(shell, ox, oz, tx, tz, L, seed) {
        Object.assign(this, { shell, ox, oz, tx, tz, L, seed });
        // n = t × up: frente (t = +x) olha para +z
        this.nx = -tz;
        this.nz = tx;
    }

    /** Pano vertical voltado para fora, na profundidade d. */
    wall(u0, u1, v0, v1, d, color, code = MAT.paint, drip = 0, opt = null) {
        if (u1 - u0 < 0.004 || v1 - v0 < 0.004) return;
        const w = u1 - u0;
        const h = v1 - v0;
        const { ox, oz, tx, tz, nx, nz } = this;
        const cells = opt
            ? [[0, 0, w, h], [w, 0, w, h], [w, h, w, h], [0, h, w, h]]
            : [[u0, v0, h, drip], [u1, v0, h, drip], [u1, v1, 0, drip], [u0, v1, 0, drip]];
        this.shell.quad(ox + tx * u0 + nx * d, v0, oz + tz * u0 + nz * d, tx * w, 0, tz * w, 0, h, 0, color, opt || [code, this.seed, 0, 0], cells);
    }

    /** Vidro de um vão: panes = folhas, frame = caixilho, opt = bits de PANE. */
    glass(u0, u1, v0, v1, d, tint, seed, panes, frame, opt, mirror = false) {
        this.wall(u0, u1, v0, v1, d, tint, 0, 0, [mirror ? MAT.mirror : MAT.glass, seed, Math.min(15, panes) + frame * 16, opt]);
    }

    /** Plano horizontal; up = 1 olha para cima, −1 para baixo. */
    flat(u0, u1, d0, d1, v, up, color, code = MAT.paint) {
        const { ox, oz, tx, tz, nx, nz } = this;
        const w = u1 - u0;
        const h = d1 - d0;
        const cells = [[u0, d0, 0, 0], [u1, d0, 0, 0], [u1, d1, 0, 0], [u0, d1, 0, 0]];
        if (up > 0) this.shell.quad(ox + tx * u0 + nx * d1, v, oz + tz * u0 + nz * d1, tx * w, 0, tz * w, -nx * h, 0, -nz * h, color, [code, this.seed, 0, 0], cells);
        else this.shell.quad(ox + tx * u0 + nx * d0, v, oz + tz * u0 + nz * d0, tx * w, 0, tz * w, nx * h, 0, nz * h, color, [code, this.seed, 0, 0], cells);
    }

    /** Lateral: side = 1 olha para +u, −1 para −u. */
    side(u, v0, v1, d0, d1, side, color, code = MAT.paint) {
        const { ox, oz, tx, tz, nx, nz } = this;
        const h = d1 - d0;
        const cells = [[0, v0, v1 - v0, 0], [h, v0, v1 - v0, 0], [h, v1, 0, 0], [0, v1, 0, 0]];
        const at = side > 0 ? d1 : d0;
        const s = side > 0 ? -1 : 1;
        this.shell.quad(ox + tx * u + nx * at, v0, oz + tz * u + nz * at, nx * h * s, 0, nz * h * s, 0, v1 - v0, 0, color, [code, this.seed, 0, 0], cells);
    }

    /** Caixa encostada na parede; sem o fundo. */
    box(u0, u1, v0, v1, d0, d1, color, code = MAT.paint, { bottom = true, top = true, drip = 0, under = color } = {}) {
        this.wall(u0, u1, v0, v1, d1, color, code, drip);
        this.side(u0, v0, v1, d0, d1, -1, color, code);
        this.side(u1, v0, v1, d0, d1, 1, color, code);
        if (top) this.flat(u0, u1, d0, d1, v1, 1, color, code);
        if (bottom) this.flat(u0, u1, d0, d1, v0, -1, under, code);
    }

    /** Espaleta: o que liga a parede ao vidro recuado. */
    reveal(u0, u1, v0, v1, d0, d1, color, code) {
        this.side(u0, v0, v1, d0, d1, 1, color, code);
        this.side(u1, v0, v1, d0, d1, -1, color, code);
        this.flat(u0, u1, d0, d1, v0, 1, color, code);
        this.flat(u0, u1, d0, d1, v1, -1, color, code);
    }

    ac(u, v, d, seed) {
        const w = 0.78;
        const h = 0.54;
        this.wall(u - w / 2, u + w / 2, v, v + h, d + 0.32, 0xe4e2dc, 0, 0, [MAT.ac, seed, 0, 0]);
        this.side(u - w / 2, v, v + h, d, d + 0.32, -1, 0xd8d6cf, MAT.metal);
        this.side(u + w / 2, v, v + h, d, d + 0.32, 1, 0xd8d6cf, MAT.metal);
        this.flat(u - w / 2, u + w / 2, d, d + 0.32, v + h, 1, 0xd8d6cf, MAT.metal);
        this.flat(u - w / 2, u + w / 2, d, d + 0.32, v, -1, 0xa9a7a0, MAT.metal);
    }
}

/* ---------- colunas ---------- */

/** Coluna de janelas de peitoril; serve também a banheiro, janelão e fita. */
function windows(ctx, face, u0, u1, s) {
    const { H, G, floors, wall, code, flat, rnd } = ctx;
    const gap = s.gap ?? 0.45;
    const ww = Math.min(u1 - u0 - gap * 2, s.ww ?? 9);
    const c = (u0 + u1) / 2 + (s.shift ?? 0);
    const a = c - ww / 2;
    const b = c + ww / 2;
    const sill = s.sill ?? 0.95;
    const hh = Math.min(s.hh ?? 1.25, H - sill - 0.2);
    const from = s.from ?? 1;
    const to = Math.min(s.to ?? floors, floors);
    const y0 = ctx.base;
    const y1 = ctx.top;
    const w = s.wall ?? wall;
    const wc = s.code ?? code;
    face.wall(u0, a, y0, y1, 0, w, wc, 0.5);
    face.wall(b, u1, y0, y1, 0, w, wc, 0.5);
    let last = y0;
    for (let f = from; f < to; f++) {
        const v0 = G + (f - 1) * H + sill;
        const v1 = v0 + hh;
        if (s.spandrel !== undefined && f > from) {
            // peitoril colorido entre a verga de baixo e o vão
            face.wall(a, b, last, v0, s.pop ?? 0.015, s.spandrel, s.spandrelCode ?? MAT.paint, 0.8);
        } else face.wall(a, b, last, v0, 0, w, wc, 1);
        const seed = rnd();
        const opt = (s.opt ?? (PANE.shutter | PANE.curtain));
        const glassAt = flat ? 0.0 : -REC;
        const panes = s.panes ?? Math.max(1, Math.round(ww / 0.8));
        if (s.shutters !== undefined) {
            // folhas de veneziana abertas ao lado do vão
            for (const [x0, x1] of [[a - 0.5, a - 0.04], [b + 0.04, b + 0.5]]) face.box(x0, x1, v0, v1, 0, 0.06, s.shutters, MAT.grille);
        }
        face.glass(a, b, v0, v1, glassAt, 0xffffff, seed, panes, s.frame ?? ctx.frame, opt);
        if (!flat) face.reveal(a, b, v0, v1, -REC, 0, s.ring ?? w, wc);
        if (s.ring !== undefined) {
            const r = 0.11;
            const o = 0.07;
            face.box(a - r, b + r, v1, v1 + r, 0, o, s.ring);
            face.box(a - r, b + r, v0 - r, v0, 0, o, s.ring);
            face.box(a - r, a, v0, v1, 0, o, s.ring, MAT.paint, { top: false, bottom: false });
            face.box(b, b + r, v0, v1, 0, o, s.ring, MAT.paint, { top: false, bottom: false });
        }
        if (s.ledge !== undefined) face.box(a - 0.08, b + 0.08, v0 - 0.12, v0, 0, 0.14, s.ledge);
        else if (!flat && s.ring === undefined && sill > 0.3) face.box(a - 0.04, b + 0.04, v0 - 0.05, v0, 0, 0.07, 0xcac7bf, MAT.granite, { bottom: false });
        if (s.ac && rnd() < s.ac && sill > 0.7) {
            const at = ww > 1.5 ? c + (rnd() < 0.5 ? -1 : 1) * (ww / 2 - 0.45) : c;
            face.ac(at, v0 - 0.72, 0, rnd());
        }
        last = v1;
    }
    face.wall(a, b, last, y1, 0, w, wc, 0.4);
}

/** Parapeito, laje e porta de uma sacada que cobre [a, b]; compartilhada por balc e corrida. */
function balcony(ctx, face, a, b, v, s, seed) {
    const { H, rails, rnd } = ctx;
    const dep = s.depth ?? 1.25;
    const edge = s.edge ?? ctx.slab;
    face.box(a, b, v - 0.16, v + 0.02, 0, dep, edge, s.edgeCode ?? MAT.paint, { drip: 1, under: s.under ?? 0xe7e3d9 });
    const kind = s.rail ?? 'iron';
    if (kind === 'wall') {
        face.box(a, b, v + 0.02, v + 1.02, dep - 0.13, dep, s.railTint ?? edge, s.railCode ?? MAT.paint, { drip: 1, bottom: false });
        face.box(a, a + 0.12, v + 0.02, v + 1.02, 0, dep - 0.13, s.railTint ?? edge, MAT.paint, { bottom: false });
        face.box(b - 0.12, b, v + 0.02, v + 1.02, 0, dep - 0.13, s.railTint ?? edge, MAT.paint, { bottom: false });
    } else rails.push({ face, u: (a + b) / 2, v: v + 0.02, w: b - a - 0.06, d: dep, kind: kind === 'glass' ? 0 : 1, tint: s.railTint ?? (kind === 'glass' ? 0xcfe3e2 : 0x23282a) });
    // sacada fechada com vidro: o morador pôs esquadria até a laje de cima
    if (seed < (s.closed ?? 0.28)) {
        const top = v + H - 0.17;
        const from = v + (kind === 'wall' ? 1.02 : 0.05);
        const panes = Math.max(2, Math.round((b - a) / 0.85));
        const fr = ctx.closedFrame;
        const o = PANE.curtain | PANE.enclosed | (kind === 'wall' ? 0 : PANE.low);
        face.glass(a + 0.04, b - 0.04, from, top, dep - 0.06, 0xffffff, rnd(), panes, fr, o);
        ctx.sideGlass(face, a + 0.04, from, top, dep - 0.06, -1, fr);
        ctx.sideGlass(face, b - 0.04, from, top, dep - 0.06, 1, fr);
    }
}

function balconies(ctx, face, u0, u1, s) {
    const { H, G, floors, wall, code, flat, rnd } = ctx;
    const inset = s.inset ?? 0.35;
    const a = u0 + inset;
    const b = u1 - inset;
    const y1 = ctx.top;
    face.wall(u0, a, ctx.base, y1, 0, s.wall ?? wall, s.code ?? code, 0.5);
    face.wall(b, u1, ctx.base, y1, 0, s.wall ?? wall, s.code ?? code, 0.5);
    let last = ctx.base;
    const to = Math.min(s.to ?? floors, floors);
    for (let f = 1; f < to; f++) {
        const v = G + (f - 1) * H;
        face.wall(a, b, last, v + 0.04, 0, s.wall ?? wall, s.code ?? code, 0);
        const v0 = v + 0.04;
        const v1 = Math.min(v + (s.door ?? 2.25), v + H - 0.22);
        face.glass(a, b, v0, v1, flat ? 0 : -REC, 0xffffff, rnd(), Math.max(2, Math.round((b - a) / 0.95)), s.frame ?? ctx.frame, PANE.curtain | (s.shutter ? PANE.shutter : 0));
        if (!flat) face.reveal(a, b, v0, v1, -REC, 0, s.wall ?? wall, s.code ?? code);
        balcony(ctx, face, u0 + (s.margin ?? 0.06), u1 - (s.margin ?? 0.06), v, s, rnd());
        last = v1;
    }
    face.wall(a, b, last, y1, 0, s.wall ?? wall, s.code ?? code, 0.4);
}

/** Sacada recuada: fundo a 1,35 m, parapeito de concreto na linha da fachada. */
function loggias(ctx, face, u0, u1, s) {
    const { H, G, floors, wall, code, rnd } = ctx;
    const R = s.depth ?? 1.35;
    const w = s.wall ?? wall;
    const par = s.parapet ?? ctx.slab;
    const pc = s.parapetCode ?? MAT.concrete;
    face.wall(u0, u1, ctx.base, G - 0.16, 0, w, code, 0);
    const out = s.out ?? 0.06;
    for (let f = 1; f < floors; f++) {
        const v = G + (f - 1) * H;
        const v1 = v + H - 0.16;
        face.wall(u0, u1, v, v1, -R, shade(w, 0.9), code, 0);
        const panes = Math.max(2, Math.round((u1 - u0 - 0.8) / 1.0));
        face.glass(u0 + 0.4, u1 - 0.4, v + 0.05, Math.min(v + 2.25, v1), -R + 0.02, 0xffffff, rnd(), panes, s.frame ?? ctx.frame, PANE.curtain | PANE.dark);
        face.side(u0, v, v1, -R, 0, 1, w, code);
        face.side(u1, v, v1, -R, 0, -1, w, code);
        face.flat(u0, u1, -R, 0, v, 1, 0xb9b3a6, MAT.paint);
        face.flat(u0, u1, -R, 0, v1, -1, 0xe5e1d6, MAT.paint);
        if (s.rail === 'iron') {
            face.box(u0, u1, v - 0.16, v + 0.02, 0, out, par, pc, { drip: 1 });
            ctx.rails.push({ face, u: (u0 + u1) / 2, v: v + 0.02, w: u1 - u0 - 0.04, d: 0.06, kind: 1, tint: s.railTint ?? 0x2b2220 });
        } else {
            face.box(u0, u1, v - 0.16, v + (s.ph ?? 0.95), 0, out, par, pc, { drip: 1 });
            // parapeito visto de dentro
            const e = face;
            e.shell.quad(e.ox + e.tx * u1 - e.nx * 0.06, v, e.oz + e.tz * u1 - e.nz * 0.06, -e.tx * (u1 - u0), 0, -e.tz * (u1 - u0), 0, s.ph ?? 0.95, 0, shade(par, 0.85), [pc, e.seed, 0, 0], [[u0, 0, 1, 0], [u1, 0, 1, 0], [u1, 1, 0, 0], [u0, 1, 0, 0]]);
        }
        if (rnd() < (s.closed ?? 0.2)) face.glass(u0, u1, v + (s.rail === 'iron' ? 0.02 : s.ph ?? 0.95), v1, -0.05, 0xffffff, rnd(), panes + 1, ctx.closedFrame, PANE.curtain);
    }
    const crown = G + (floors - 1) * H - 0.16;
    face.wall(u0, u1, crown, ctx.top, 0, w, code, 0.6);
}

/** Caixa envidraçada saliente (janelão): vidro na frente e nos lados, peitoril cheio. */
function bays(ctx, face, u0, u1, s) {
    const { H, G, floors, wall, code, rnd } = ctx;
    const d = s.depth ?? 0.6;
    const a = u0 + 0.12;
    const b = u1 - 0.12;
    face.wall(u0, a, ctx.base, ctx.top, 0, wall, code, 0.5);
    face.wall(b, u1, ctx.base, ctx.top, 0, wall, code, 0.5);
    face.wall(a, b, ctx.base, G - 0.1, 0, wall, code, 0);
    const ph = s.ph ?? 0.55;
    for (let f = 1; f < floors; f++) {
        const v = G + (f - 1) * H;
        const top = v + H - 0.12;
        face.box(a, b, v - 0.12, v + ph, 0, d, s.panel ?? wall, code, { top: false, bottom: f === 1, drip: 1 });
        face.glass(a, b, v + ph, top, d, 0xffffff, rnd(), Math.max(3, Math.round((b - a) / 0.75)), s.frame ?? ctx.frame, PANE.curtain | PANE.transom | PANE.low);
        ctx.sideGlass(face, a, v + ph, top, d, -1, s.frame ?? ctx.frame);
        ctx.sideGlass(face, b, v + ph, top, d, 1, s.frame ?? ctx.frame);
    }
    const end = G + (floors - 1) * H - 0.12;
    face.flat(a, b, 0, d, end, 1, 0xbdb9ae, MAT.concrete);
    face.wall(a, b, end, ctx.top, 0, wall, code, 0.4);
}

const COLUMN = {
    win: windows, balc: balconies, logg: loggias, bay: bays, plan, volume,
    wall(ctx, face, u0, u1, s) {
        const d = s.d ?? 0;
        const c = s.wall ?? ctx.wall;
        const code = s.code ?? ctx.code;
        face.wall(u0, u1, ctx.base, ctx.top, d, c, code, 0.7);
        if (!d) return;
        face.side(u0, ctx.base, ctx.top, 0, d, -1, c, code);
        face.side(u1, ctx.base, ctx.top, 0, d, 1, c, code);
    }
};

/* ---------- tipos de fachada ---------- */

const W = (o = {}) => ({ t: 'win', w: 3.2, ...o });
const BATH = (o = {}) => ({ t: 'win', w: 1.7, ww: 0.62, hh: 0.62, sill: 1.55, panes: 1, opt: 0, ...o });
const PLAIN = (w = 1.2, o = {}) => ({ t: 'wall', w, ...o });
/** Lateral padrão: janelas de quarto e de serviço alternadas, com condensadoras. */
const flank = (o = {}) => (L) => {
    const out = [PLAIN(1.0)];
    for (let n = Math.max(1, Math.round((L - 2) / 6.4)); n > 0; n--) out.push(W({ ww: 1.5, ac: 0.42, ...o }), BATH(), PLAIN(1.3));
    out.push(PLAIN(0.8));
    return out;
};
const fill = (module, size, edge = 0) => (L) => {
    const n = Math.max(1, Math.round((L - edge * 2) / size));
    const out = [];
    if (edge) out.push(PLAIN(edge));
    for (let k = 0; k < n; k++) out.push(...(typeof module === 'function' ? module(k, n) : module));
    if (edge) out.push(PLAIN(edge));
    return out;
};
/** Repete colunas centradas: laterais iguais e miolo repetido pela largura. */
const framed = (edge, mid, size) => (L) => {
    const e = edge.reduce((k, c) => k + c.w, 0);
    const n = Math.max(1, Math.round((L - e * 2) / size));
    return [...edge, ...Array.from({ length: n }, () => mid).flat(), ...[...edge].reverse()];
};

/**
 * Cada tipo devolve o que muda de um prédio para outro. `accent` é a cor de detalhe; quando o
 * prédio tem cor registrada (LOOKS), ela entra em `wall` e o resto acompanha.
 */
export const STYLES = {
    // concreto claro, pares de sacada com borda verde-água e caixa d'água na mesma cor
    verdeAgua: (b, r) => {
        const accent = r(1) < 0.6 ? 0x9cc7c0 : r(1) < 0.8 ? 0xc9b48a : 0x9fb2c4;
        return {
            code: MAT.concrete, wall: 0xd3d1c8, accent, slab: accent, frame: FRAME.white, band: accent,
            front: fill([{ t: 'balc', w: 4.2, edge: accent, rail: 'iron', railTint: 0xb9c4c2, closed: 0.22, inset: 0.2, shutter: true }], 4.2),
            side: flank({ opt: PANE.shutter }), roof: accent
        };
    },
    // miolo envidraçado de caixilho branco e janelas laterais com peitoril azul
    central: (b, r) => {
        const accent = b.accent ?? [0x7f9bbd, 0x6fa08c, 0xb5624e][Math.floor(r(1) * 3)];
        const wide = { t: 'win', w: 3.0, gap: 0.1, sill: 0.42, hh: 2.1, panes: 3, opt: PANE.transom | PANE.low | PANE.curtain, ac: 0, frame: FRAME.white };
        return {
            wall: b.tint, accent, slab: 0xe6e5e0, frame: FRAME.white, roof: accent, lattice: true,
            front: framed([W({ w: 3.4, gap: 0.08, spandrel: accent, ac: 0.3 })], [wide], 3.0), side: flank()
        };
    },
    // parede creme com molduras e peitoris cor de vinho; topo escalonado
    moldura: (b, r) => {
        const accent = b.accent ?? [0x9b4a3d, 0x4c5a86, 0x6b4a34, 0x5c5f62][Math.floor(r(1) * 4)];
        return {
            wall: b.tint, accent, slab: accent, frame: FRAME.alu, cap: accent, step: 0.3,
            front: (L) => [W({ w: 3.6, ww: 2.5, ring: accent, panes: 4 }), ...Array.from({ length: Math.max(1, Math.round((L - 3.6) / 3.1)) }, () => W({ w: 3.1, ww: 2.2, ledge: accent, panes: 4 }))],
            side: (L) => [W({ w: 3, ww: 1.4, ledge: accent }), ...fill([{ t: 'logg', w: 5, depth: 1.1, closed: 0.08, parapet: b.tint, parapetCode: MAT.paint }, BATH(), W({ w: 2.6, ww: 1.3 })], 9.3)(L - 3)]
        };
    },
    // brutalista: varandão recuado com parapeito maciço, torre de pastilha branca, coroa de concreto
    brutal: (b, r) => ({
        code: MAT.tile, wall: 0xe9e9e6, accent: 0xa7a59c, slab: 0xaaa89f, frame: FRAME.black, crown: 0xa7a59c, roof: 0xa7a59c,
        front: (L) => {
            const g = { t: 'logg', w: Math.max(4, L * 0.46), depth: 1.5, parapet: 0xaaa89f, closed: 0.1, out: 0.35 };
            const rest = fill([W({ w: 2.9, ww: 1.5, ledge: 0xaaa89f, frame: FRAME.black, opt: PANE.curtain, panes: 3 })], 2.9)(L * 0.54);
            return r(2) < 0.5 ? [g, ...rest] : [...rest, g];
        },
        side: flank({ frame: FRAME.black, ledge: 0xaaa89f, opt: PANE.curtain })
    }),
    // pano branco com janelão preto saliente no eixo
    janelao: (b, r) => ({
        wall: b.tint, accent: 0x8f8c86, slab: 0xdedbd3, frame: r(1) < 0.65 ? FRAME.black : FRAME.white,
        front: (L) => (L < 9 ? [W({ ac: 0.3, w: 2.4 }), { t: 'bay', w: 3.6 }, PLAIN(0.6)] : framed([W({ ac: 0.4, frame: FRAME.white })], [{ t: 'bay', w: 4.0 }, W({ w: 2.6, ww: 1.4, ac: 0.4, frame: FRAME.white })], 6.6)(L)),
        side: flank({ frame: FRAME.white, ac: 0.6 })
    }),
    // torre cega de granito avermelhado e fitas de vidro com peitoril amarelado
    granito: (b, r) => ({
        wall: 0xe4e2da, accent: [0x6d3a41, 0x3f4247, 0x7d5a48][Math.floor(r(1) * 3)], slab: 0xe2dfd4, frame: FRAME.alu, roof: 0x9db5b0, tanks: true,
        front(L) { return [PLAIN(Math.max(2.4, L * 0.24), { code: MAT.granite, wall: this.accent, d: 0.25 }), PLAIN(0.7, { wall: 0x24262c, d: 0.25, code: MAT.granite }), ...fill([W({ w: 3.4, gap: 0.02, sill: 0.85, hh: 1.5, panes: 5, spandrel: 0xcfcaa0, pop: 0.12, ac: 0.12, opt: PANE.curtain | PANE.shutter })], 3.4)(L * 0.72)]; },
        side: flank()
    }),
    // grelha de vigas e pilares claros em relevo, janelas quadradas
    grelha: (b, r) => ({
        wall: b.tint, accent: 0xe9e8e2, slab: 0xe9e8e2, frame: r(1) < 0.6 ? FRAME.white : FRAME.alu, grid: b.accent ?? 0xecebe5,
        front: fill([W({ w: 3.1, gap: 0.3, sill: 0.8, hh: 1.6, panes: 4, opt: PANE.shutter | PANE.curtain | PANE.transom, ac: 0.16 })], 3.1), side: flank()
    }),
    // sacada corrida de lado a lado, ferro preto e vidro escuro
    corrida: (b, r) => ({
        wall: b.tint, accent: 0x4b3f38, slab: r(1) < 0.6 ? 0xe9e6de : 0xb3b1a9, frame: FRAME.black, roof: b.tint,
        front: (L) => [{ t: 'balc', w: L, inset: 0.5, margin: 0, depth: 1.45, rail: r(2) < 0.6 ? 'iron' : 'wall', railTint: r(2) < 0.6 ? 0x1f2324 : undefined, closed: 0.14, edge: r(1) < 0.6 ? 0xe9e6de : 0xb3b1a9 }],
        side: flank({ frame: FRAME.black, opt: PANE.curtain })
    }),
    // edifício verde-claro do canal 4: sacadas nas pontas, boa parte fechada, janela no eixo
    alternado: (b, r) => ({
        wall: b.tint, accent: shade(b.tint, 0.84), slab: 0xf0efe8, frame: FRAME.white, step: 0.22,
        front: (L) => {
            const e = { t: 'balc', w: 4.4, rail: 'wall', railTint: shade(b.tint, 1.04), edge: 0xf0efe8, closed: 0.6, depth: 1.1 };
            const n = Math.max(1, Math.round((L - 8.8) / 6.6));
            const out = [e];
            for (let k = 0; k < n; k++) out.push(W({ w: 2.4, ww: 1.7, ring: 0xf4f3ee, panes: 2 }), ...(k < n - 1 ? [e] : []));
            return [...out, e];
        },
        side: flank({ ledge: 0xf0efe8 })
    }),
    // lançamentos recentes: laje branca que dá a volta, guarda-corpo de vidro, vidro escuro
    contemporaneo: (b, r) => ({
        wall: r(1) < 0.55 ? 0xf0efeb : 0xd6cfc4, accent: b.accent ?? [0x8a5a3c, 0x55585c, 0x7a3b34][Math.floor(r(3) * 3)], slab: 0xf4f3ef, frame: FRAME.black, penthouse: true, podium: true,
        front: (L) => {
            const e = { t: 'balc', w: 6.2, inset: 0.3, margin: 0.0, depth: 1.9, rail: 'glass', closed: 0.1, edge: 0xf4f3ef, under: 0xc9a77e, door: 2.5 };
            const n = Math.max(1, Math.round(L / 8.2));
            const strip = { t: 'win', w: 2.0, gap: 0.05, ww: 1.4, sill: 0.3, hh: 2.3, panes: 2, opt: PANE.curtain, frame: FRAME.black, wall: undefined };
            const out = [];
            for (let k = 0; k < n; k++) out.push(e, ...(k < n - 1 || n === 1 ? [{ ...strip }] : []));
            return out;
        },
        side: (L) => fill([{ t: 'win', w: 4.2, ww: 2.6, sill: 0.4, hh: 2.1, panes: 3, frame: FRAME.black, opt: PANE.curtain }, PLAIN(1.8, { d: 0.12, accent: true }), BATH({ frame: FRAME.black })], 7.7)(L)
    }),
    // pele de vidro espelhado com pano lateral de granito
    espelhado: (b, r) => ({ wall: 0xe8e7e3, accent: 0x5a5d61, slab: 0xd9d8d3, frame: FRAME.alu, mirror: b.look === 5 ? b.tint : [0x7fb4c9, 0x86b7a6, 0x9fb4c4][Math.floor(r(1) * 3)], front: () => [], side: () => [], roof: 0xd5d6d4 }),
    // sacadas curvas de laje clara com filete pintado
    ondas: (b, r) => {
        const accent = b.accent ?? [0xb99a55, 0x7a3440, 0x5f8f9c, 0x6f7a5e][Math.floor(r(1) * 4)];
        const v = { t: 'plan', w: 6, path: (W) => [[0.1, 0], ...Array.from({ length: 11 }, (_, k) => [0.1 + ((W - 0.2) * k) / 10, 0.85 + 0.85 * Math.sin((k / 10) * Math.PI)]), [W - 0.1, 0]], rail: r(2) < 0.5 ? 'iron' : 'glass', railTint: r(2) < 0.5 ? 0xe9ebea : undefined, fillet: accent, edge: 0xf3f1ea, closed: 0.24, thick: 0.24 };
        return { wall: b.tint, accent, slab: 0xf3f1ea, frame: FRAME.white, cap: accent, front: (L) => (L < 11 ? [{ ...v, w: L }] : framed([], [v, W({ w: 2.4, ww: 1.4, ac: 0.2 })], 8.4)(L).slice(0, -1)), side: flank() };
    },
    // corpos envidraçados de quina chanfrada, com faixa pintada em cada laje
    chanfrado: (b, r) => {
        const accent = b.accent ?? [0x4f74b5, 0x2f3b5c, 0x8f4a45, 0x6b8791][Math.floor(r(1) * 4)];
        const v = { t: 'volume', w: 5, path: (W) => [[0.2, 0], [1.2, 1.1], [W - 1.2, 1.1], [W - 0.2, 0]], sill: 0.95, hh: 1.4, pane: 0.95, opt: PANE.curtain | PANE.shutter, solid: (k) => r(3) < 0.5 && k !== 2, band: { h: 0.24, color: accent, out: 0.05 } };
        return { wall: b.tint, accent, slab: 0xf0efe9, frame: r(2) < 0.6 ? FRAME.white : FRAME.alu, cap: accent, front: (L) => { const n = Math.max(1, Math.round(L / 6)); return Array.from({ length: n }, (_, k) => [v, ...(k < n - 1 ? [PLAIN(0.7)] : [])]).flat(); }, side: flank() };
    },
    // varandas de peitoril cheio em cor viva, janela de quarto ao lado
    peitoril: (b, r) => {
        const accent = b.accent ?? [0xa8323a, 0xc97f4f, 0x5fae92, 0x4f7fb8, 0x7d5a45][Math.floor(r(1) * 5)];
        const v = { t: 'plan', w: 4.6, path: r(2) < 0.5 ? (W) => [[0.05, 0], [0.05, 1.2], [W - 0.05, 1.2], [W - 0.05, 0]] : (W) => [[0.05, 0], [0.7, 1.3], [W - 0.7, 1.3], [W - 0.05, 0]], rail: 'wall', ph: 0.95, railTint: accent, edge: 0xf0efe9, closed: 0.34 };
        return { wall: b.tint, accent, slab: 0xf0efe9, frame: FRAME.white, front: framed([v], [W({ w: 3, ww: 1.8, ac: 0.35 })], 3), side: flank({ ledge: 0xf0efe9 }) };
    },
    // varanda que dobra a quina, laje fina e guarda-corpo de tubo
    quina: (b, r) => {
        const east = r(1) < 0.5;
        const v = { t: 'plan', w: 5.4, path: east ? (W) => [[0, 0], [0, 1.4], [W + 1.4, 1.4], [W + 1.4, -3.4], [W, -3.4]] : (W) => [[0, -3.4], [-1.4, -3.4], [-1.4, 1.4], [W, 1.4], [W, 0]], rail: r(2) < 0.6 ? 'iron' : 'wall', railTint: r(2) < 0.6 ? 0x2b2e30 : b.tint, edge: 0xecebe5, closed: 0.26 };
        const rest = (L) => fill([W({ w: 3.2, ww: 2, panes: 3, ac: 0.3, spandrel: r(3) < 0.5 ? shade(b.tint, 0.84) : undefined })], 3.2)(L);
        return { wall: b.tint, accent: shade(b.tint, 0.7), slab: 0xecebe5, frame: r(4) < 0.5 ? FRAME.alu : FRAME.white, front: (L) => (east ? [...rest(Math.max(2, L - 5.4)), v] : [v, ...rest(Math.max(2, L - 5.4))]), side: flank() };
    },
    // fitas contínuas de janela, brise e peitoril claro
    fita: (b, r) => ({
        wall: b.tint, accent: 0x5c5f63, slab: 0xefeee9, frame: r(1) < 0.5 ? FRAME.alu : FRAME.bronze, fins: r(2) < 0.45,
        front: fill([W({ w: 3.3, gap: 0.0, sill: 1.0, hh: 1.45, panes: 4, spandrel: 0xf0efe9, pop: 0.2, opt: PANE.curtain | PANE.shutter, ac: 0.08 })], 3.3, 0.5), side: flank()
    }),
    // painéis coloridos entre as janelas do mesmo pavimento
    painel: (b, r) => {
        const p = b.accent ?? [0xb67f3e, 0x74503a, 0x6b8791, 0x9a5b4b][Math.floor(r(1) * 4)];
        return {
            wall: b.tint, accent: p, slab: 0xeceae3, frame: FRAME.white,
            front: framed([W({ w: 3.4, ww: 2.2, ac: 0.25 })], [PLAIN(1.1, { wall: p, d: 0.03, code: MAT.tile }), W({ w: 3.0, ww: 2.2, ledge: 0xeceae3, ac: 0.3 })], 4.1), side: flank()
        };
    },
    // Atlântico Hotel: creme, venezianas azuis, cornijas
    classico: (b, r) => ({
        wall: 0xf1ead6, accent: 0x2f5b9e, slab: 0xf7f4ea, frame: FRAME.white, cornice: 0xf7f4ea, mansard: 0x9a4f38,
        front: fill([W({ w: 3.3, ww: 1.15, sill: 0.7, hh: 1.75, panes: 2, opt: PANE.curtain | PANE.transom, shutters: 0x2f5b9e, ledge: 0xf7f4ea })], 3.3, 0.6),
        side: fill([W({ w: 3.3, ww: 1.15, sill: 0.7, hh: 1.75, panes: 2, opt: PANE.curtain | PANE.transom, shutters: 0x2f5b9e, ledge: 0xf7f4ea })], 3.3, 0.6)
    }),
    // conjunto do Parque Balneário: pano branco, sacadas de ferro marrom e peitoris cor de vinho
    parque: (b, r) => ({
        wall: 0xf4f3ef, accent: 0x6e2f2a, slab: 0xf4f3ef, frame: FRAME.white,
        front: (L) => {
            const n = Math.max(1, Math.round((L - 7) / 7.4));
            const out = [W({ w: 1.9, ww: 0.6, hh: 1.1, panes: 1, opt: 0 }), W({ w: 3.0, gap: 0.12, sill: 0.85, hh: 1.45, panes: 3, spandrel: 0x6e2f2a, pop: 0.03 })];
            for (let k = 0; k < n; k++) out.push({ t: 'balc', w: 4.8, rail: 'iron', railTint: 0x4e2620, edge: 0xefeee9, closed: 0, depth: 1.4, inset: 0.5, shutter: false }, ...(k < n - 1 ? [W({ w: 2.6, gap: 0.12, sill: 0.85, hh: 1.45, panes: 3, spandrel: 0x6e2f2a, pop: 0.03 })] : []));
            return [...out, PLAIN(1.2)];
        },
        side: flank({ ww: 1.1, ac: 0.25 })
    }),
    // sobrado e prédio baixo: colonial de veneziana, moderno de cobogó ou caixa simples
    baixo: (b, r) => {
        const kind = r(5) < 0.45 ? 'colonial' : r(5) < 0.72 ? 'moderno' : 'caixa';
        const folha = [0x2f5d4a, 0x35597a, 0x6b4a35, 0xf0eee6][Math.floor(r(6) * 4)];
        const trim = 0xf0eee6;
        const o = kind === 'colonial' ? { ww: 1.15, sill: 0.8, hh: 1.6, panes: 2, opt: PANE.curtain, shutters: folha, ledge: trim } : kind === 'moderno' ? { ww: 2.3, sill: 0.95, hh: 1.2, panes: 4, opt: PANE.curtain | PANE.shutter } : { ww: 1.7, ledge: trim };
        const frame = kind === 'colonial' ? (folha === trim ? FRAME.white : FRAME.wood) : [FRAME.white, FRAME.alu][Math.floor(r(1) * 2)];
        return {
            wall: b.tint, accent: shade(b.tint, 0.8), slab: trim, frame, low: true,
            front: (L) => (L > 7 && r(2) < 0.55 ? [{ t: 'balc', w: 4, rail: r(3) < 0.5 ? 'iron' : 'wall', depth: 1.1, closed: 0.1 }, ...fill([W({ w: 3, ...o })], 3)(L - 4)] : kind === 'moderno' && L > 6 ? [PLAIN(1.8, { wall: trim, code: MAT.block, d: 0.03 }), ...fill([W({ w: 3.1, ...o })], 3.1)(L - 1.8)] : fill([W({ w: 3.1, ...o })], 3.1)(L)),
            side: fill([W({ w: 3.6, ww: 1.3, ...(kind === 'colonial' ? o : {}) }), PLAIN(1.6)], 5.2),
            pele({ faces, F, G, w, b: lot }) {
                // cimalha no alto e entre os pisos; o colonial leva uma aba de telha sobre o térreo
                for (const f of [faces[0], faces[1], faces[3]]) {
                    f.box(-0.12, f.L + 0.12, lot.h - 0.05, lot.h + 0.16, 0, 0.2, trim);
                    if (lot.floors > 1) f.box(-0.05, f.L + 0.05, G - 0.1, G + 0.08, 0, 0.09, trim);
                }
                if (kind === 'colonial' && lot.floors > 1 && !lot.shops) tiles(F, 0.1, w - 0.1, -0.5, 0.5, G - 0.42, 0.5, 0.12, 0xa8553a);
                if (kind === 'moderno' && !lot.shops) F.box(-0.2, w + 0.2, G - 0.3, G - 0.12, 0, 0.9, trim, MAT.paint, { drip: 0.6 });
            },
            terreo(K) {
                // casa: porta de madeira, janelas do mesmo tipo do piso de cima e portão de garagem
                const { F, w, G, ctx, st } = K;
                for (const k of [1, 2, 3]) K.saia(k, 0, K.faces[k].L);
                F.wall(0, w, -0.4, G, 0, st.wall, ctx.code, 0.4);
                F.box(0, w, -0.4, 0.5, 0, 0.05, st.accent);
                const garage = w > 8.5 ? [w - 3.5, w - 0.7] : null;
                const span = garage ? garage[0] - 0.3 : w;
                const n = Math.max(1, Math.round(span / 3));
                const door = Math.floor(r(7) * n);
                if (garage) F.wall(...garage, 0, 2.5, 0.02, 0xd9d6cc, MAT.grille, 0);
                for (let k = 0; k < n; k++) {
                    const c = (span * (k + 0.5)) / n;
                    if (k === door) {
                        F.wall(c - 0.5, c + 0.5, 0.05, 2.25, 0.03, 0x6a4429, MAT.wood, 0);
                        F.box(c - 0.62, c + 0.62, 2.25, 2.38, 0, 0.1, trim);
                        continue;
                    }
                    const h = Math.min(kind === 'moderno' ? 1.05 : 0.62, span / n / 2 - 0.5);
                    if (h < 0.3) continue;
                    F.glass(c - h, c + h, 0.95, 2.3, 0.02, 0xffffff, ctx.rnd(), kind === 'moderno' ? 4 : 2, frame, PANE.curtain);
                    F.box(c - h - 0.1, c + h + 0.1, 0.85, 0.95, 0, 0.12, trim);
                    F.box(c - h - 0.1, c + h + 0.1, 2.3, 2.4, 0, 0.1, trim);
                    if (kind === 'colonial') for (const s of [-1, 1]) F.box(c + s * (h + 0.24) - 0.2, c + s * (h + 0.24) + 0.2, 0.95, 2.3, 0, 0.06, folha, MAT.grille);
                }
                return { u: (span * (door + 0.5)) / n, half: 0.6, deep: 0, garage };
            }
        };
    }
};

/** Tipo de fachada sem foto: sorteio pela proporção vista nas fotos, respeitando `kind` e `look`. */
export function styleOf(b, r) {
    if (b.style) return b.style;
    if (b.floors < 5) return 'baixo';
    if (b.look === 5) return 'espelhado';
    if (b.kind === 2) return r(21) < 0.62 ? 'contemporaneo' : 'espelhado';
    if (b.floors >= 21) return r(21) < 0.75 ? 'contemporaneo' : 'corrida';
    if (b.look === 1) return r(21) < 0.7 ? 'moldura' : 'alternado';
    if (b.look === 2) return 'painel';
    if (b.look === 3) return r(21) < 0.6 ? 'fita' : 'granito';
    if (b.look === 4) return 'grelha';
    const p = b.kind === 0
        ? [['verdeAgua', 10], ['corrida', 14], ['alternado', 12], ['brutal', 8], ['janelao', 8], ['central', 6], ['ondas', 12], ['peitoril', 14], ['quina', 16]]
        : [['janelao', 14], ['central', 14], ['moldura', 12], ['alternado', 10], ['brutal', 6], ['granito', 6], ['verdeAgua', 6], ['chanfrado', 18], ['peitoril', 8], ['quina', 6]];
    let k = r(21) * p.reduce((n, [, w]) => n + w, 0);
    for (const [name, w] of p) if ((k -= w) < 0) return name;
    return 'janelao';
}

/**
 * Ergue uma torre no referencial do prédio (frente em +z, base em y = 0).
 * @param {Shell} shell malha do setor
 * @param {object} b prédio de BUILDINGS
 * @param {Function} r sorteio estável: r(k) em [0, 1)
 * @param {object} out recebe rails e o que a portaria precisa saber
 */
export function raise(shell, b, r, low) {
    const { w, d } = b;
    const floors = Math.max(1, b.floors);
    const name = b.retrato ? 'retrato' : styleOf(b, r);
    const st = b.retrato ? b.retrato(b, r) : STYLES[name](b, r);
    let n = Math.floor(r(31) * 1e6);
    const rnd = () => {
        n = (Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
        n ^= n >>> 13;
        return ((n >>> 0) % 251) / 251;
    };
    const G = st.G ?? (floors < 2 ? b.h : b.shops ? 4.2 : floors < 5 ? Math.min(3.1, b.h / floors) : 3.4);
    const H = floors < 2 ? 3 : (b.h - G) / (floors - 1);
    const top = b.h + (st.platibanda ?? (st.low ? 0.5 : 0.95));
    const rails = [];
    const seedByte = Math.floor(b.seed * 251) / 255;
    const byte = (v) => Math.floor(v * 255);
    const ctx = {
        G, H, floors, top, base: G - 0.001, wall: st.wall, code: st.code ?? MAT.paint, slab: st.slab, frame: st.frame, closedFrame: st.closedFrame ?? (r(33) < 0.6 ? FRAME.white : FRAME.alu),
        rails, flat: false, rnd,
        sideGlass(face, u, v0, v1, dep, side, frame) {
            // vidro lateral da sacada fechada: mesma pele, girada 90°
            const { ox, oz, tx, tz, nx, nz } = face;
            const at = side > 0 ? dep : 0;
            const s = side > 0 ? -1 : 1;
            const h = v1 - v0;
            shell.quad(ox + tx * u + nx * at, v0, oz + tz * u + nz * at, nx * dep * s, 0, nz * dep * s, 0, h, 0, 0xffffff, [MAT.glass, byte(rnd()), 1 + frame * 16, PANE.curtain],
                [[0, 0, dep, h], [dep, 0, dep, h], [dep, h, dep, h], [0, h, dep, h]]);
        }
    };
    const S = byte(seedByte);
    const face = (k) => (k === 0 ? new Face(shell, -w / 2, d / 2, 1, 0, w, S) : k === 1 ? new Face(shell, w / 2, d / 2, 0, -1, d, S)
        : k === 2 ? new Face(shell, w / 2, -d / 2, -1, 0, w, S) : new Face(shell, -w / 2, -d / 2, 0, 1, d, S));
    const faces = [0, 1, 2, 3].map(face);
    // o vidro grava o sorteio em byte
    for (const f of faces) {
        const raw = f.glass.bind(f);
        f.glass = (u0, u1, v0, v1, dd, tint, seed, panes, fr, opt, mirror) => raw(u0, u1, v0, v1, dd, tint, byte(seed), panes, fr, opt, mirror);
        const rawAc = f.ac.bind(f);
        f.ac = (u, v, dd, seed) => rawAc(u, v, dd, byte(seed));
    }

    const lay = (f, list, opts) => {
        const c = { ...ctx, ...opts };
        const sum = list.reduce((k, s) => k + s.w, 0);
        let u = 0;
        for (const s of list) {
            const u1 = u + (s.w / sum) * f.L;
            if (s.accent) s.wall = st.accent;
            (s.desenha ?? COLUMN[s.t])(c, f, u, u1, s);
            u = u1;
        }
    };

    if (floors > 1) {
        if (st.mirror !== undefined) skin(faces, st, ctx, d);
        else {
            lay(faces[0], st.front(w), {});
            const side = st.side ?? flank();
            lay(faces[1], (st.east ?? side)(d), { flat: low });
            // a lateral oeste corre do fundo para a frente: a lista vem da frente para o fundo
            lay(faces[3], st.west ? st.west(d).reverse() : side(d), { flat: low });
            lay(faces[2], flank()(w), { flat: true });
        }
    }
    const K = {
        shell, faces, F: faces[0], st, ctx, w, d, b, r, G, H, floors, top, rails, S,
        saia: (k, from, to) => skirt(faces[k], from, to, st, ctx, st.accent, st.code ?? MAT.paint)
    };
    trims(faces, st, ctx, w, d, b);
    st.pele?.(K);
    if (!st.semTopo) crown(shell, faces, st, ctx, w, d, b, r, K);
    const lobby = b.chao ? b.chao(K) : st.terreo ? st.terreo(K) : ground(faces, st, ctx, w, d, b, r);
    return { rails, st, name, G, H, top, lobby };
}

/** Pele de vidro: panos de 1,5 × meio pavimento, com testada de laje entre andares. */
function skin(faces, st, ctx, d) {
    const { G, H, floors, top, rnd } = ctx;
    faces.forEach((f, k) => {
        const side = Math.min(2.2, f.L * 0.16);
        const from = k === 0 ? side : f.L * 0.1;
        const to = f.L - (k === 0 ? side : f.L * 0.1);
        f.wall(0, from, G, top, 0.05, st.accent, MAT.granite, 0.3);
        f.wall(to, f.L, G, top, 0.05, st.accent, MAT.granite, 0.3);
        f.side(from, G, top, 0, 0.05, 1, st.accent, MAT.granite);
        f.side(to, G, top, 0, 0.05, -1, st.accent, MAT.granite);
        const cols = Math.max(1, Math.round((to - from) / 4.5));
        for (let i = 0; i < floors - 1; i++) {
            const v = G + i * H;
            for (let c = 0; c < cols; c++) {
                const a = from + ((to - from) * c) / cols;
                const b = from + ((to - from) * (c + 1)) / cols;
                f.glass(a, b, v, v + 0.85, 0, shade(st.mirror, 0.82), rnd(), 3, st.frame, 0, true);
                f.glass(a, b, v + 0.85, v + H, 0, st.mirror, rnd(), 3, st.frame, PANE.curtain, true);
            }
        }
        f.wall(from, to, G + (floors - 1) * H, top, 0, st.accent, MAT.metal, 0);
    });
}

/** O que corre a fachada inteira: frisos de laje, grelha, brises, cornijas e quinas. */
function trims(faces, st, ctx, w, d, b) {
    const { G, H, floors } = ctx;
    if (floors < 3) return;
    const at = (f) => G + (f - 1) * H;
    if (st.band) for (const k of [1, 2, 3]) for (let f = 1; f <= floors; f++) faces[k].box(0, faces[k].L, at(f) - 0.12, at(f) + 0.12, 0, 0.05, st.band, MAT.paint, { drip: 1 });
    if (st.grid) {
        const F = faces[0];
        const n = Math.max(1, Math.round(F.L / 3.1));
        for (let k = 0; k <= n; k++) {
            const u = Math.min(F.L - 0.3, Math.max(0, (F.L * k) / n - 0.15));
            F.box(u, u + 0.3, G, at(floors) + 0.2, 0, 0.34, st.grid, MAT.paint, { bottom: false });
        }
        for (let f = 1; f <= floors; f++) F.box(0, F.L, at(f) - 0.16, at(f) + 0.16, 0, 0.3, st.grid, MAT.paint, { drip: 1 });
    }
    if (st.fins) {
        const F = faces[0];
        const n = Math.max(2, Math.round(F.L / 1.65));
        for (let k = 0; k <= n; k++) {
            const u = Math.min(F.L - 0.1, (F.L * k) / n);
            F.box(u, u + 0.09, G, at(floors), 0.18, 0.62, st.accent, MAT.metal, { bottom: false });
        }
    }
    if (st.cornice) {
        for (const F of faces) {
            for (const f of [1, floors]) F.box(-0.3, F.L + 0.3, at(f) - 0.28, at(f) + 0.02, 0, 0.42, st.cornice);
            for (const u of [0, F.L - 0.55]) F.box(u, u + 0.55, G, at(floors), 0, 0.12, st.cornice, MAT.paint, { bottom: false });
        }
    }
    if (st.lattice) for (let f = 1; f <= floors; f++) faces[0].box(0, faces[0].L, at(f) - 0.1, at(f) + 0.06, 0, 0.1, st.slab, MAT.paint, { drip: 1 });
}

/** Platibanda com espessura, laje de cobertura, casa de máquinas, caixa d'água e cobertura recuada. */
function crown(shell, faces, st, ctx, w, d, b, r, K) {
    const { top, H, G, floors } = ctx;
    const roof = b.h + 0.02;
    const t = 0.18;
    const cap = st.cap ?? (st.crown ? st.crown : 0xcfccc3);
    for (const F of faces) {
        // capa da platibanda e face de dentro
        F.box(-0.05, F.L + 0.05, top - 0.02, top + 0.06, -t, 0.06, cap, st.crown ? MAT.concrete : MAT.paint);
        F.shell.quad(F.ox + F.tx * (F.L - t) - F.nx * t, roof, F.oz + F.tz * (F.L - t) - F.nz * t, -F.tx * (F.L - 2 * t), 0, -F.tz * (F.L - 2 * t), 0, top - roof, 0, shade(st.wall, 0.86), [MAT.paint, F.seed, 0, 0], [[0, 0, 1, 1], [F.L, 0, 1, 1], [F.L, 1, 0, 1], [0, 1, 0, 1]]);
        if (st.crown) {
            // coroa inclinada de concreto
            F.shell.quad(F.ox + F.nx * 0.5, b.h - 0.35, F.oz + F.nz * 0.5, F.tx * F.L, 0, F.tz * F.L, -F.nx * 0.5, 1.6, -F.nz * 0.5, st.crown, [MAT.concrete, F.seed, 0, 0], [[0, 0, 1.6, 1], [F.L, 0, 1.6, 1], [F.L, 1.6, 0, 1], [0, 1.6, 0, 1]]);
            F.flat(0, F.L, 0, 0.5, b.h - 0.35, -1, st.crown, MAT.concrete);
        }
    }
    const F = faces[0];
    F.flat(t, w - t, -d + t, -t, roof, 1, 0x8b8982, MAT.roof);
    if (floors < 5 && !st.coroa) return;
    const block = (cx, cz, bw, bd, y, h, color, code = MAT.paint) => {
        const x0 = cx - bw / 2;
        const z1 = cz + bd / 2;
        const list = [new Face(shell, x0, z1, 1, 0, bw, F.seed), new Face(shell, x0 + bw, z1, 0, -1, bd, F.seed), new Face(shell, x0 + bw, z1 - bd, -1, 0, bw, F.seed), new Face(shell, x0, z1 - bd, 0, 1, bd, F.seed)];
        for (const f of list) f.wall(0, f.L, y, y + h, 0, color, code, 1);
        list[0].flat(0, bw, -bd, 0, y + h, 1, 0x8b8982, MAT.roof);
        return list;
    };
    const tone = st.roof ?? st.wall;
    if (st.coroa) {
        st.coroa({ ...K, roof, block, tank: (x, z, rad, h, color) => tank(shell, x, z, roof, rad, h, color) });
        return;
    }
    if (st.penthouse) {
        // cobertura recuada com vidro corrido, laje fina e pérgola
        const pw = w * 0.74;
        const pd = d * 0.6;
        const list = block(0, -d * 0.1, pw, pd, roof, 3.1, st.wall);
        const g = list[0];
        g.wall(0.3, pw - 0.3, roof + 0.05, roof + 2.6, 0.03, 0xffffff, 0, 0, [MAT.glass, 120, Math.min(15, Math.max(3, Math.round(pw / 1.4))) + FRAME.black * 16, PANE.curtain]);
        for (const f of list) f.box(-0.5, f.L + 0.5, roof + 3.05, roof + 3.3, -0.2, 0.7, 0xf4f3ef);
        for (let k = 0; k <= 7; k++) g.box((pw * k) / 7 - 0.08, (pw * k) / 7 + 0.08, roof + 2.7, roof + 2.95, 0.7, Math.min(4, d * 0.24), 0xf4f3ef);
        block(w * 0.08, -d * 0.18, Math.min(7, w * 0.3), Math.min(8, d * 0.24), roof + 3.2, 3.4, st.accent);
        return;
    }
    if (st.mansard) {
        const list = faces;
        for (const f of list) f.shell.quad(f.ox - f.nx * 0.2, top, f.oz - f.nz * 0.2, f.tx * f.L, 0, f.tz * f.L, -f.nx * 2.4, 2.2, -f.nz * 2.4, st.mansard, [MAT.grille, f.seed, 0, 0], [[0, 0, 0, 0], [f.L, 0, 0, 0], [f.L, 3, 0, 0], [0, 3, 0, 0]]);
        return;
    }
    const cx = (r(41) - 0.5) * w * 0.2;
    const mw = Math.min(8.5, Math.max(3.6, w * 0.4));
    const md = Math.min(9, Math.max(3.6, d * 0.26));
    const mz = d * (0.02 + r(42) * 0.14);
    const list = block(cx, mz, mw, md, roof, 3.0, tone);
    list[0].wall(mw * 0.3, mw * 0.3 + 1.6, roof + 1.6, roof + 2.1, 0.02, 0xffffff, 0, 0, [MAT.glass, 60, 3, PANE.dark]);
    block(cx + (r(43) - 0.5) * mw * 0.3, mz, mw * 0.62, md * 0.62, roof + 3, 2.1, shade(tone, 0.96));
    if (st.tanks || r(44) < 0.35) {
        // reservatórios redondos de cimento-amianto ou polietileno azul
        for (let k = 0; k < 2; k++) tank(shell, -w * 0.28 + k * 2.3, -d * 0.2, roof, 0.95, 1.7, r(45) < 0.5 ? 0x3f6fae : 0xa9aca8);
    }
    if (d > 40) block(cx, -d * 0.3, mw * 0.8, md * 0.8, roof, 3.4, tone);
    if (r(46) < 0.4) {
        // cobertura com varanda na frente
        const pw = w * 0.86;
        const p = block(0, d / 2 - 3 - 2.2, pw, 4.4, roof, 2.8, st.wall);
        p[0].wall(0.4, pw - 0.4, roof + 0.05, roof + 2.35, 0.02, 0xffffff, 0, 0, [MAT.glass, 77, Math.min(15, Math.max(3, Math.round(pw / 1.2))) + st.frame * 16, PANE.curtain]);
        p[0].box(-0.2, pw + 0.2, roof + 2.75, roof + 2.95, -4.5, 0.6, st.slab);
    }
}

function tank(shell, x, z, y, rad, h, color) {
    const N = 14;
    for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2;
        const b = ((k + 1) / N) * Math.PI * 2;
        const [x0, z0, x1, z1] = [Math.sin(a) * rad, Math.cos(a) * rad, Math.sin(b) * rad, Math.cos(b) * rad];
        const m = [MAT.metal, 90, 0, 0];
        const u = [[a * rad, 0, h, 0], [b * rad, 0, h, 0], [b * rad, h, 0, 0], [a * rad, h, 0, 0]];
        shell.quad(x + x0, y, z + z0, x1 - x0, 0, z1 - z0, 0, h, 0, color, m, u);
        shell.quad(x + x0, y + h, z + z0, x1 - x0, 0, z1 - z0, -x1 * 0.9, 0.3, -z1 * 0.9, color, m, u);
    }
}

/** Acabamento estimado do térreo voltado à transversal, sem letreiros
 * nem numeração. Só os primeiros 2,7 m entram no lote da rua. O resto
 * continua na fachada detalhada ou no conjunto instanciado da cidade. */
export function streetFloor(shell, b) {
    const side = b.sideStreet;
    const seed = Math.floor(b.seed * 251);
    const F = new Face(shell, side * b.w / 2, side * b.d / 2, 0, -side, b.d, seed);
    const n = Math.max(1, Math.floor(b.d / 5.4));
    const bay = b.d / n;
    const trim = shade(b.tint, 0.9);
    const metal = [0x3f4a53, 0x5e6564, 0x53524d, 0x405957][seed % 4];
    const stone = [0x9c9285, 0x76706a, 0x887965, 0x757e83][seed % 4];
    const fabric = [0x8d4035, 0x2e625a, 0x305477, 0xbf753e][seed % 4];
    const door = seed % Math.min(n, 5);
    const garage = n > 2 ? (door + 2) % n : -1;
    F.box(0, b.d, 2.58, 2.69, 0, 0.18, trim, MAT.paint, { drip: 0.65 });
    for (let i = 0; i < n; i++) {
        const p = i * bay, q = p + bay, c = (p + q) / 2;
        const gate = i === garage;
        const entry = !gate && (i === door || (i > door && (i - door) % 6 === 0));
        const span = gate ? 1.73 : entry ? 1.13 : Math.min(1.52, bay * 0.25);
        const u = c - span, v = c + span;
        const foot = gate || entry ? 0.06 : 1;
        const head = gate ? 2.38 : 2.27;
        // Painéis entre os vãos, soco de pedra e ombreiras. O plano do
        // vidro fica 12 cm atrás da moldura mesmo na qualidade baixa.
        F.wall(p, q, -0.12, 2.58, 0.046, b.tint, MAT.paint, 0.5);
        F.box(p, p + 0.15, 0, 2.58, 0.045, 0.21, trim, MAT.paint, { bottom: false });
        F.wall(p + 0.15, u, -0.12, 0.59, 0.067, stone, MAT.granite);
        F.wall(v, q, -0.12, 0.59, 0.067, stone, MAT.granite);
        if (foot > 0.5) F.wall(u, v, -0.12, 0.59, 0.067, stone, MAT.granite);
        F.wall(u - 0.085, u, foot, head, 0.188, trim);
        F.wall(v, v + 0.085, foot, head, 0.188, trim);
        F.wall(u - 0.085, v + 0.085, head, head + 0.085, 0.188, trim, MAT.paint, 0.8);
        F.reveal(u, v, foot, head, 0.075, 0.19, stone, MAT.granite);
        F.box(u - 0.13, v + 0.13, foot - 0.1, foot, 0.05, entry ? 0.51 : 0.26, stone, MAT.granite);
        if (gate) {
            F.wall(u, v, foot, head, 0.077, metal, MAT.grille);
            F.box(u - 0.15, v + 0.15, head, head + 0.18, 0.05, 0.27, metal, MAT.metal);
            F.box(c - 0.04, c + 0.04, foot, head, 0.08, 0.135, metal, MAT.metal);
        } else {
            F.glass(u, v, foot, head, 0.077, 0xffffff, (seed + i * 73) % 251, entry ? 2 : 4,
                FRAME.black, entry ? PANE.lobby | PANE.transom : PANE.curtain | PANE.shutter);
            if (entry) {
                F.box(u - 0.35, v + 0.35, head + 0.11, head + 0.28, 0.05, 0.96, fabric, MAT.paint, { under: 0xdecbb4 });
                F.flat(c - 0.24, c + 0.24, 0.4, 0.56, head + 0.105, -1, 0xfff0bf, MAT.lamp);
                F.box(v + 0.31, v + 0.53, 1.24, 1.61, 0.05, 0.12, metal, MAT.metal);
                F.box(c + 0.09, c + 0.124, 0.76, 1.35, 0.09, 0.16, 0xd4c7b1, MAT.metal);
            }
        }
    }
}

/** Lateral do térreo entre `from` e `to`: embasamento de 90 cm, pano liso e basculantes altos da garagem. */
function skirt(F, from, to, st, ctx, base, stone) {
    const { G } = ctx;
    if (to - from < 0.05) return;
    F.wall(from, to, -0.4, 0.9, 0.03, base, stone, 0);
    F.flat(from, to, 0, 0.03, 0.9, 1, base, stone);
    const n = Math.floor((to - from) / 5.2);
    let u = from;
    for (let i = 0; i < n; i++) {
        const c = from + ((to - from) * (i + 0.5)) / n;
        F.wall(u, c - 0.9, 0.9, G, 0, st.wall, ctx.code, 0.3);
        F.wall(c - 0.9, c + 0.9, 0.9, G - 1.1, 0, st.wall, ctx.code, 0.3);
        F.glass(c - 0.9, c + 0.9, G - 1.1, G - 0.5, -0.02, 0xffffff, ctx.rnd(), 4, FRAME.alu, PANE.dark);
        F.wall(c - 0.9, c + 0.9, G - 0.5, G, 0, st.wall, ctx.code, 0.3);
        u = c + 0.9;
    }
    F.wall(u, to, 0.9, G, 0, st.wall, ctx.code, 0.3);
}

/** Térreo: pilotis com hall de vidro, garagem e embasamento; com loja, só o pano atrás das vitrines. */
function ground(faces, st, ctx, w, d, b, r) {
    const { G, floors } = ctx;
    const base = st.code === MAT.tile || st.code === MAT.concrete ? st.accent : [0x5b5752, 0x77706a, 0x8c8378, 0x494b4d][Math.floor(r(51) * 4)];
    const stone = r(52) < 0.55 ? MAT.granite : MAT.tile;
    for (const k of [1, 2, 3]) skirt(faces[k], 0, faces[k].L, st, ctx, base, stone);
    const F = faces[0];
    if (b.shops) {
        F.wall(0, w, -0.4, G, 0, shade(st.wall, 0.9), ctx.code, 0.3);
        return null;
    }
    if (floors < 5) {
        // casa ou sobrado: porta, janela larga e soleira
        const door = w * (r(53) < 0.5 ? 0.24 : 0.7);
        const win = w - door;
        const wood = r(54) < 0.5 ? 0x5e3a22 : 0xe9e7e1;
        const ww = Math.min(1.3, w * 0.12 + 0.4);
        const cuts = [[door - 0.5, door + 0.5, 0.05, 2.2, 'door'], [win - ww, win + ww, 0.95, 2.25, 'win']].sort((p, q) => p[0] - q[0]);
        let u = 0;
        for (const [a, c, v0, v1, t] of cuts) {
            F.wall(u, a, -0.3, G, 0, st.wall, ctx.code, 0.3);
            F.wall(a, c, -0.3, v0, 0, st.wall, ctx.code, 0);
            F.wall(a, c, v1, G, 0, st.wall, ctx.code, 0.3);
            F.reveal(a, c, v0, v1, -REC, 0, st.wall, ctx.code);
            if (t === 'door') F.wall(a, c, v0, v1, -REC, wood, MAT.wood, 0);
            else F.glass(a, c, v0, v1, -REC, 0xffffff, ctx.rnd(), 4, st.frame, PANE.curtain | PANE.shutter);
            u = c;
        }
        F.wall(u, w, -0.3, G, 0, st.wall, ctx.code, 0.3);
        return { u: door, half: 0.6, deep: 0 };
    }
    // hall recuado sob pilotis; garagem numa ponta quando a frente comporta
    const deep = Math.min(3.4, d * 0.3);
    const garage = w > 10.5 ? 3.4 : 0;
    const right = r(55) < 0.5;
    const g0 = right ? w - garage - 0.5 : 0.5;
    const h0 = garage && !right ? garage + 1.0 : 0.45;
    const h1 = garage && right ? w - garage - 1.0 : w - 0.45;
    const wood = r(56) < 0.45;
    const liner = wood ? 0x8a5a36 : base;
    const lc = wood ? MAT.wood : stone;
    const top = G - 0.35;
    F.wall(0, w, top, G, 0, st.slab, MAT.paint, 0.6);
    F.wall(0, h0, -0.4, top, 0, base, stone, 0);
    F.wall(h1, w, -0.4, top, 0, base, stone, 0);
    if (garage) {
        // portão de lâminas da garagem, no plano da fachada
        const gx0 = g0;
        const gx1 = g0 + garage;
        F.box(gx0, gx1, 0.02, 2.55, 0, 0.05, 0x6a6d6e, MAT.grille);
        F.box(gx0 - 0.12, gx1 + 0.12, 2.55, 2.75, 0, 0.12, 0x3c3e40, MAT.metal);
    }
    F.side(h0, 0, top, -deep, 0, 1, liner, lc);
    F.side(h1, 0, top, -deep, 0, -1, liner, lc);
    F.flat(h0, h1, -deep, 0, 0.02, 1, 0xb9b2a4, MAT.granite);
    F.flat(h0, h1, -deep, 0, top, -1, 0xf1efe8, MAT.paint);
    const c = (h0 + h1) / 2;
    const half = Math.min((h1 - h0) / 2 - 0.3, 3.2);
    F.wall(h0, c - half, 0, top, -deep, liner, lc, 0);
    F.wall(c + half, h1, 0, top, -deep, liner, lc, 0);
    F.glass(c - half, c + half, 0.02, top, -deep + 0.02, 0xffffff, ctx.rnd(), Math.max(2, 2 * Math.round(half / 1.1)), st.frame === FRAME.white ? FRAME.alu : st.frame, PANE.lobby | PANE.transom);
    // spots do forro
    for (let u = h0 + 0.9; u < h1 - 0.4; u += 1.7) for (const dd of [-0.8, -deep + 0.9]) F.flat(u - 0.09, u + 0.09, dd - 0.09, dd + 0.09, top - 0.012, -1, 0xfff1d8, MAT.lamp);
    // pilotis na linha da frente
    const n = Math.max(1, Math.round((h1 - h0) / 4.6));
    for (let k = 1; k < n; k++) {
        const u = h0 + ((h1 - h0) * k) / n;
        if (Math.abs(u - c) < 1.0) continue;
        F.box(u - 0.24, u + 0.24, 0, top, -0.52, -0.02, base, stone, { bottom: false, top: false });
        F.shell.quad(F.ox + F.tx * (u + 0.24) - F.nx * 0.52, 0, F.oz + F.tz * (u + 0.24) - F.nz * 0.52, -F.tx * 0.48, 0, -F.tz * 0.48, 0, top, 0, base, [stone, F.seed, 0, 0], [[0, 0, 1, 0], [0.48, 0, 1, 0], [0.48, top, 1, 0], [0, top, 1, 0]]);
    }
    return { u: c, half, deep, garage: garage ? [g0, g0 + garage] : null, h0, h1 };
}

let material = null;
export const towerSkin = (night) => (material ||= towerMaterial(night));
export const TOWER_Y = LAND_Y;
