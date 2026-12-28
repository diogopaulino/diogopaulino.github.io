/**
 * A cidade: quarteirões modelados retos (120 m) e dobrados na placa de vídeo (glsl.js#BEND).
 *
 * Cada bairro tem algumas variações de um LADO da rua, feitas para a direita. O lado esquerdo é
 * a mesma peça girada 180° (s → 120 − s, x → −x), então quatro variações rendem dezesseis
 * combinações sem repetir a mesma cena à vista. Um quarteirão visível = duas instâncias.
 *
 * Referencial da peça: x para longe da pista, y para cima, z = −s. A fachada fica em x = 12,6 m
 * e as transversais ocupam os 7 m de cada ponta.
 */

import * as THREE from 'three';
import { ROAD } from './config.js?v=30';
import { ATLAS } from './textures.js?v=30';
import { STYLE, facadeMaterial, glowMaterial } from './facade.js?v=30';
import { mulberry32 } from './utils.js?v=30';

const L = ROAD.block;
const GAP = ROAD.gap;
const X = ROAD.wall;
const { LISO, JANELA, FAIXA, VIDRO, VITRINE, PORTA, GARAGEM, AZULEJO, BRISE, EMPENA, LETREIRO } = STYLE;

const rgb = hex => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
const css = s => rgb(parseInt(s.slice(1), 16));

/** Rebocos, pastilhas e pedras: tons de cidade velha, dessaturados e nunca escuros demais. */
const PLASTER = [0xb9ab93, 0xa79a8c, 0x9aa39c, 0xc2a98b, 0x8f8a86, 0xb58f78, 0x9fa8b0, 0xc4bca8];
const TILE = [0x8fa6a8, 0xc9c3b4, 0xa8b39a, 0xb98d7a, 0x7d93a8, 0xcab98f];
const STONE = [0x6f6a68, 0x847a70, 0x59606a, 0x9a8f82];
const PLAIN = 0, TILED = 0.35, BRICK = 0.65, GRANITE = 1;

/** Acumula quadriláteros de fachada em um único BufferGeometry. */
class Mesh {
    constructor() {
        this.pos = [];
        this.nor = [];
        this.uv = [];
        this.st = [];
        this.tint = [];
        this.idx = [];
        this.glow = { pos: [], uv: [], tint: [], idx: [] };
    }

    /** p: quatro cantos [x, y, s] em ordem anti-horária para quem olha de frente; uv idem. */
    quad(p, n, uv, st, tint) {
        const base = this.pos.length / 3;
        for (let i = 0; i < 4; i++) {
            this.pos.push(p[i][0], p[i][1], -p[i][2]);
            this.nor.push(n[0], n[1], -n[2]);
            this.uv.push(uv[i][0], uv[i][1]);
            this.st.push(st[0], st[1], st[2], st[3]);
            this.tint.push(tint[0], tint[1], tint[2], tint[3] ?? 0);
        }
        this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    /**
     * Parede vertical. face: 'rua' (olha para a pista), 'fundo', 'antes' (olha para quem chega)
     * ou 'depois'. a0..a1 é o trecho em s ('rua'/'fundo') ou em x ('antes'/'depois'); at é a
     * coordenada fixa. style = [largura e altura da célula, estilo, semente].
     */
    wall(face, a0, a1, y0, y1, at, style, tint, { uvy = 0, fit = true, step = 12 } = {}) {
        const w = a1 - a0;
        if (w <= 0.01 || y1 - y0 <= 0.01) return;
        const st = [...style];
        if (fit && st[2] !== LISO && st[2] !== EMPENA && st[2] !== LETREIRO) st[0] = w / Math.max(1, Math.round(w / st[0]));
        const along = face === 'rua' || face === 'fundo';
        const n = Math.max(1, along ? Math.ceil(w / step) : 1);
        const flip = face === 'rua' || face === 'depois';
        for (let i = 0; i < n; i++) {
            // u cresce para a direita de quem olha a parede.
            const u0 = w * i / n, u1 = w * (i + 1) / n;
            const at0 = flip ? a1 - u0 : a0 + u0, at1 = flip ? a1 - u1 : a0 + u1;
            const P = (a, y) => along ? [at, y, a] : [a, y, at];
            const N = face === 'rua' ? [-1, 0, 0] : face === 'fundo' ? [1, 0, 0] : face === 'antes' ? [0, 0, -1] : [0, 0, 1];
            this.quad([P(at0, y0), P(at1, y0), P(at1, y1), P(at0, y1)], N,
                [[u0, uvy], [u1, uvy], [u1, uvy + y1 - y0], [u0, uvy + y1 - y0]], st, tint);
        }
    }

    top(x0, x1, s0, s1, y, tint, glow = 0, down = false) {
        const n = Math.max(1, Math.ceil((s1 - s0) / 12));
        for (let i = 0; i < n; i++) {
            const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n;
            const p = [[x0, y, a], [x1, y, a], [x1, y, b], [x0, y, b]];
            const uv = [[x0, a], [x1, a], [x1, b], [x0, b]];
            if (down) this.quad([p[3], p[2], p[1], p[0]], [0, -1, 0], [uv[3], uv[2], uv[1], uv[0]], [glow, 0, LISO, 0], tint);
            else this.quad(p, [0, 1, 0], uv, [glow, 0, LISO, 0], tint);
        }
    }

    /** Caixa lisa. skip: faces a omitir (r = rua, f = fundo, a = antes, d = depois, t = topo, b = baixo). */
    box(x0, x1, y0, y1, s0, s1, tint, { glow = 0, gloss = 0, skip = 'f', step = 12 } = {}) {
        const st = [glow, gloss, LISO, 0];
        const o = { fit: false, step };
        if (!skip.includes('r')) this.wall('rua', s0, s1, y0, y1, x0, st, tint, o);
        if (!skip.includes('f')) this.wall('fundo', s0, s1, y0, y1, x1, st, tint, o);
        if (!skip.includes('a')) this.wall('antes', x0, x1, y0, y1, s0, st, tint, o);
        if (!skip.includes('d')) this.wall('depois', x0, x1, y0, y1, s1, st, tint, o);
        if (!skip.includes('t')) this.top(x0, x1, s0, s1, y1, tint, glow);
        if (!skip.includes('b')) this.top(x0, x1, s0, s1, y0, tint, glow, true);
    }

    /** Letreiro do atlas em uma parede; gain = brilho. */
    sign(face, a0, a1, y0, y1, at, item, gain, seed = 0) {
        const [u0, v0, u1, v1] = item.uv;
        const along = face === 'rua' || face === 'fundo';
        const flip = face === 'rua' || face === 'depois';
        const l = flip ? a1 : a0, r = flip ? a0 : a1;
        const P = (a, y) => along ? [at, y, a] : [a, y, at];
        const N = face === 'rua' ? [-1, 0, 0] : face === 'fundo' ? [1, 0, 0] : face === 'antes' ? [0, 0, -1] : [0, 0, 1];
        this.quad([P(l, y0), P(r, y0), P(r, y1), P(l, y1)], N, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [gain, seed, LETREIRO, seed], [1, 1, 1, 0]);
    }

    halo(face, a, y, at, ra, ry, color, k = 1) {
        const g = this.glow, base = g.pos.length / 3;
        const along = face === 'rua';
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const p = along ? [at, y + j * ry, a - i * ra] : [a + i * ra * (face === 'antes' ? 1 : -1), y + j * ry, at];
            g.pos.push(p[0], p[1], -p[2]);
            g.uv.push(i, j);
            g.tint.push(color[0], color[1], color[2], k);
        }
        g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    /** Peça do Blender fundida como superfície lisa. rot em torno de y; x, y, s na peça. */
    piece(geo, x, y, s, rot = 0, scale = 1) {
        const base = this.pos.length / 3;
        const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.tone, f = geo.attributes.finish;
        const c = Math.cos(rot) * scale, q = Math.sin(rot) * scale;
        for (let i = 0; i < p.count; i++) {
            const px = p.getX(i), pz = p.getZ(i), nx = n.getX(i), nz = n.getZ(i);
            this.pos.push(x + px * c + pz * q, y + p.getY(i) * scale, -s - px * q + pz * c);
            this.nor.push((nx * c + nz * q) / scale, n.getY(i), (-nx * q + nz * c) / scale);
            this.uv.push(px, p.getY(i));
            this.st.push(0, 1 - f.getX(i), LISO, 0);
            const ao = t.getW(i);
            this.tint.push(t.getX(i) * ao, t.getY(i) * ao, t.getZ(i) * ao, 0);
        }
        for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    }

    /** Espelha em x (portal e setas do lado esquerdo), corrigindo o sentido das faces. */
    mirror() {
        for (const [p, idx] of [[this.pos, this.idx], [this.glow.pos, this.glow.idx]]) {
            for (let i = 0; i < p.length; i += 3) p[i] = -p[i];
            for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
        }
        for (let i = 0; i < this.nor.length; i += 3) this.nor[i] = -this.nor[i];
        return this;
    }

    build() {
        const g = new THREE.InstancedBufferGeometry();
        const f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
        g.setAttribute('position', f(this.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor.map(v => Math.round(v * 127))), 3, true));
        g.setAttribute('wuv', f(this.uv, 2));
        g.setAttribute('wst', f(this.st, 4));
        g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(this.tint.map(v => Math.round(Math.min(1, v) * 255))), 4, true));
        g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
        const h = new THREE.InstancedBufferGeometry();
        h.setAttribute('position', f(this.glow.pos, 3));
        h.setAttribute('wuv', f(this.glow.uv, 2));
        h.setAttribute('tint', f(this.glow.tint, 4));
        h.setIndex(this.glow.idx);
        return { solid: g, glow: this.glow.idx.length ? h : null };
    }
}

/* ---------------- peças de rua: letreiros, toldos, varandas ---------------- */

/** Lâmina vertical perpendicular à fachada, lida por quem vem chegando. */
function blade(m, r, s, y, h, item, at = X, out = 1.35) {
    const w = Math.min(h * item.aspect, out);
    h = w / item.aspect;
    const x0 = at - 0.28 - w, x1 = at - 0.28;
    const c = css(item.tint);
    const seed = r();
    m.sign('antes', x0, x1, y, y + h, s - 0.14, item, 2.7, seed);
    m.sign('depois', x0, x1, y, y + h, s + 0.14, item, 2.7, seed);
    m.box(x0 - 0.04, x1 + 0.04, y - 0.05, y + h + 0.05, s - 0.13, s + 0.13, [0.10, 0.10, 0.12, 0], { skip: '' });
    for (const yy of [y + h * 0.15, y + h * 0.82]) m.box(x1, at, yy, yy + 0.07, s - 0.035, s + 0.035, [0.18, 0.18, 0.2, 0], { skip: 'rf' });
    m.halo('rua', s, y + h / 2, at - 0.05, h * 0.62, h * 0.95, c, 0.42);
    return h;
}

/** Faixa de loja sobre a marquise, com o halo que ela joga na parede. */
function fascia(m, r, s0, s1, y, item, at) {
    const w = s1 - s0;
    const h = Math.min(1.25, w / item.aspect);
    const half = Math.min(w / 2 - 0.1, h * item.aspect / 2);
    const mid = (s0 + s1) / 2;
    m.box(at - 0.20, at, y - 0.03, y + h + 0.03, mid - half - 0.04, mid + half + 0.04, [0.12, 0.12, 0.13, 0], { skip: 'f' });
    m.sign('rua', mid - half, mid + half, y, y + h, at - 0.215, item, item.neon ? 2.6 : 1.55, r() < 0.12 ? 0.9 : r() * 0.8);
    m.halo('rua', mid, y + h / 2, at - 0.23, half * 1.35, h * 2.4, css(item.tint), item.neon ? 0.34 : 0.22);
}

function awning(m, r, s0, s1, y, at) {
    const [a, b] = [[0xb3261e, 0xe9e0cf], [0x1f5c46, 0xe9e0cf], [0x234f86, 0xe9e0cf], [0xd08a1e, 0x7a2a18]][Math.floor(r() * 4)].map(rgb);
    const n = Math.max(4, Math.round((s1 - s0) / 0.55));
    const d = 1.45, drop = 0.62;
    for (let i = 0; i < n; i++) {
        const u0 = s0 + (s1 - s0) * i / n, u1 = s0 + (s1 - s0) * (i + 1) / n;
        const c = i % 2 ? a : b;
        const N = [-drop / Math.hypot(d, drop), d / Math.hypot(d, drop), 0];
        m.quad([[at - d, y - drop, u0], [at, y, u0], [at, y, u1], [at - d, y - drop, u1]], N, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.03, 0, LISO, 0], c);
        m.quad([[at - d, y - drop, u1], [at, y, u1], [at, y, u0], [at - d, y - drop, u0]], N.map(v => -v), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.22, 0, LISO, 0], c);
        m.quad([[at - d, y - drop - 0.24, u1], [at - d, y - drop - 0.24, u0], [at - d, y - drop, u0], [at - d, y - drop, u1]], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.08, 0, LISO, 0], c);
    }
}

/** Térreo comercial: vitrines, portas de enrolar, marquise e toldos. Devolve a altura. */
function storefront(m, r, s0, s1, at, tint, { closed = 0.22, h = 3.5, signs = ATLAS.fascias, marquee = true } = {}) {
    const w = s1 - s0;
    const n = Math.max(1, Math.round(w / 5.4));
    const step = w / n;
    for (let i = 0; i < n; i++) {
        const a = s0 + i * step, b = a + step;
        const shut = r() < closed;
        m.wall('rua', a, b, 0.12, h, at, [step, h - 0.12, shut ? PORTA : VITRINE, r()], tint, { fit: false });
        const item = signs[Math.floor(r() * signs.length)];
        if (!shut || r() < 0.4) fascia(m, r, a + 0.3, b - 0.3, h + 0.16, item, at);
        if (!shut && r() < 0.45) awning(m, r, a + 0.35, b - 0.35, h + 0.02, at);
        else if (!shut) m.halo('rua', (a + b) / 2, 1.2, at - 0.4, step * 0.62, 2.6, [1, 0.72, 0.4], 0.07);
        m.box(at - 0.12, at + 0.02, 0, h + 0.1, a - 0.16, a + 0.16, tint, { skip: 'ftb' });
    }
    if (marquee) m.box(at - 0.36, at, h, h + 0.14, s0, s1, tint.map((v, i) => i < 3 ? v * 0.8 : v), { skip: 'f' });
    return h + 0.12;
}

function rail(m, x0, x1, s0, s1, y, tint, solid) {
    if (solid) {
        m.box(x0, x0 + 0.09, y, y + 1.0, s0, s1, tint, { skip: 'b' });
        m.box(x0 + 0.09, x1, y, y + 1.0, s0, s0 + 0.09, tint, { skip: 'rfb' });
        m.box(x0 + 0.09, x1, y, y + 1.0, s1 - 0.09, s1, tint, { skip: 'rfb' });
        return;
    }
    const c = [0.16, 0.16, 0.18, 0];
    m.box(x0, x0 + 0.05, y + 0.95, y + 1.02, s0, s1, c, { skip: 'f' });
    const n = Math.max(3, Math.round((s1 - s0) / 0.42));
    for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n;
        m.wall('rua', s - 0.02, s + 0.02, y, y + 0.95, x0 + 0.02, [0, 0, LISO, 0], c, { fit: false });
    }
}

function ledge(m, s0, s1, y, at, out, h, tint, x1 = at + 0.5) {
    m.box(at - out, x1, y, y + h, s0 - out * 0.6, s1 + out * 0.6, tint, { skip: 'f' });
}

/** Laterais e fundo de um volume. A empena cega às vezes vira outdoor. */
function flanks(m, r, s0, s1, x0, x1, y0, y1, style, tint, { ad = 0, blind = false } = {}) {
    const st = blind ? [6, 3, EMPENA, r()] : style;
    const o = { uvy: 0 };
    m.wall('antes', x0, x1, y0, y1, s0, st, tint, o);
    m.wall('depois', x0, x1, y0, y1, s1, st, tint, o);
    if (ad && y1 - y0 > 9 && x1 - x0 > 9) {
        const item = ATLAS.posters[Math.floor(r() * ATLAS.posters.length)];
        const w = Math.min(x1 - x0 - 2.4, 15), h = w / item.aspect;
        const y = Math.max(y0 + 1.5, y1 - h - 2 - r() * 4), a = x0 + 1.2;
        for (const [face, at, off] of [['antes', s0, -0.12], ['depois', s1, 0.12]]) {
            m.sign(face, a, a + w, y, y + h, at + off, item, 1.25, 0.1);
            m.halo(face, a + w / 2, y + h / 2, at + off * 1.4, w * 0.75, h * 1.5, css(item.tint), 0.16);
        }
    }
}

function roofKit(m, r, kit, s0, s1, x0, x1, y) {
    if (!kit) return;
    const s = s0 + 2 + r() * Math.max(0.1, s1 - s0 - 4);
    if (r() < 0.55) m.piece(kit.agua, Math.min(x0 + 3.5, x1 - 2), y, s, 0, 1);
    if (r() < 0.75) m.piece(kit.antena, Math.min(x0 + 1.4 + r() * 3, x1 - 0.5), y, s0 + 1 + r() * (s1 - s0 - 2), r() * 6, 1);
}

function parapet(m, s0, s1, x0, x1, y, tint, h = 0.9) {
    m.box(x0, x0 + 0.2, y, y + h, s0, s1, tint, { skip: 'b' });
    m.wall('antes', x0 + 0.2, x1, y, y + h, s0, [0, 0, LISO, 0], tint, { fit: false });
    m.wall('depois', x0 + 0.2, x1, y, y + h, s1, [0, 0, LISO, 0], tint, { fit: false });
    m.top(x0 + 0.2, x1, s0, s1, y + 0.05, [0.22, 0.21, 0.22, 0]);
}

/** Outdoor em cunha no telhado: uma face para cada sentido da avenida. */
function billboard(m, r, s0, s1, x, y) {
    const mid = (s0 + s1) / 2, half = Math.min((s1 - s0) / 2 - 0.4, 9), y0 = y + 1.7;
    for (const [p, q] of [[[x + 0.5, mid - 0.1], [x + 4.4, mid - half]], [[x + 4.4, mid + half], [x + 0.5, mid + 0.1]]]) {
        const item = ATLAS.posters[Math.floor(r() * ATLAS.posters.length)];
        const [u0, v0, u1, v1] = item.uv;
        const dx = q[0] - p[0], ds = q[1] - p[1], len = Math.hypot(dx, ds), h = len / item.aspect;
        const N = [ds / len, 0, -dx / len];
        m.quad([[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y0 + h, q[1]], [p[0], y0 + h, p[1]]], N, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [1.35, 0.1, LETREIRO, 0], [1, 1, 1, 0]);
        for (let i = 0; i <= 4; i++) {
            const t = i / 4, px = p[0] + dx * t - N[0] * 0.2, ps = p[1] + ds * t - N[2] * 0.2;
            m.box(px - 0.07, px + 0.07, y, y0 + h, ps - 0.07, ps + 0.07, [0.14, 0.14, 0.15, 0], { skip: 'tb' });
        }
    }
}

/* ---------------- arquétipos do Centro ---------------- */

const pick = (r, list) => list[Math.floor(r() * list.length)];
const paint = (r, list, pat) => [...rgb(pick(r, list)), pat];

const TYPES = {
    sobrado(m, r, s0, s1, kit) {
        const D = 16, floors = 2 + Math.floor(r() * 2), fh = 3.9;
        const t = paint(r, PLASTER, PLAIN), trim = t.map((v, i) => i < 3 ? Math.min(1, v * 1.18) : v);
        const y0 = storefront(m, r, s0, s1, X, t);
        const y1 = y0 + floors * fh;
        const st = [2.5, fh, JANELA, r()];
        m.wall('rua', s0, s1, y0, y1, X, st, t);
        flanks(m, r, s0, s1, X, X + D, 0, y1, st, t, { blind: true, ad: 0.3 });
        for (let f = 1; f <= floors; f++) ledge(m, s0, s1, y0 + f * fh - 0.18, X, f === floors ? 0.55 : 0.16, f === floors ? 0.42 : 0.18, trim);
        const n = Math.round((s1 - s0) / 5);
        for (let i = 0; i <= n; i++) m.box(X - 0.12, X, y0, y1, s0 + (s1 - s0) * i / n - 0.22, s0 + (s1 - s0) * i / n + 0.22, trim, { skip: 'ftb' });
        parapet(m, s0, s1, X, X + D, y1 + 0.24, t, 1.0);
        if (r() < 0.55) billboard(m, r, s0, s1, X + 1, y1 + 0.3);
        else roofKit(m, r, kit, s0, s1, X, X + D, y1 + 0.3);
        if (r() < 0.8) blade(m, r, s0 + 1, y0 + 0.6, 5.6, pick(r, ATLAS.blades.slice(0, 4)));
        return y1;
    },

    residencial(m, r, s0, s1, kit) {
        const D = 20, floors = 9 + Math.floor(r() * 7), fh = 2.95;
        const t = paint(r, r() < 0.6 ? TILE : PLASTER, r() < 0.65 ? TILED : PLAIN);
        const trim = r() < 0.5 ? [0.78, 0.75, 0.70, 0] : t;
        const y0 = storefront(m, r, s0, s1, X, t, { closed: 0.3 });
        const y1 = y0 + floors * fh;
        const st = [3.1, fh, JANELA, r()];
        m.wall('rua', s0, s1, y0, y1, X, st, t);
        flanks(m, r, s0, s1, X, X + D, 0, y1, st, t, { blind: r() < 0.6, ad: 0.6 });
        // Uma ou duas prumadas de varanda.
        const solid = r() < 0.5;
        const w = s1 - s0, bays = w > 15 ? [[0.06, 0.34], [0.66, 0.94]] : [[0.28, 0.72]];
        for (let f = 0; f < floors; f++) {
            const y = y0 + f * fh;
            for (const [a, b] of bays) {
                const p = s0 + w * a, q = s0 + w * b;
                m.box(X - 1.25, X, y - 0.09, y + 0.09, p, q, trim, { skip: 'f' });
                rail(m, X - 1.25, X, p, q, y + 0.09, solid ? t : trim, solid);
            }
            if (kit && r() < 0.5) m.piece(kit.ar, X, y + 0.55, s0 + w * (0.38 + r() * 0.24), 0, 1);
        }
        parapet(m, s0, s1, X, X + D, y1, t);
        m.box(X + 5, X + 11, y1, y1 + 4.2, (s0 + s1) / 2 - 3, (s0 + s1) / 2 + 3, t, { skip: 'b' });
        roofKit(m, r, kit, s0, s1, X, X + D, y1 + 0.1);
        return y1;
    },

    escritorio(m, r, s0, s1, kit) {
        const D = 26, floors = 11 + Math.floor(r() * 9), fh = 3.4;
        const glass = r() < 0.45;
        const t = glass ? paint(r, [0x3c4650, 0x4a4540, 0x35424a], GRANITE) : paint(r, STONE, GRANITE);
        const y0 = storefront(m, r, s0, s1, X + 1.4, t, { closed: 0.12, h: 4.4, marquee: false });
        const y1 = y0 + 0.5 + floors * fh;
        const st = [glass ? 1.7 : 1.5, fh, glass ? VIDRO : FAIXA, r()];
        // O corpo avança sobre a galeria do térreo, apoiado em pilares.
        m.top(X, X + 1.4, s0, s1, y0 + 0.5, t, 0.10, true);
        m.wall('rua', s0, s1, y0 + 0.5, y1, X, st, t);
        m.box(X - 0.05, X + 0.5, y0 + 0.2, y0 + 1.0, s0, s1, t, { skip: 'f' });
        const cols = Math.max(2, Math.round((s1 - s0) / 6));
        for (let i = 0; i <= cols; i++) {
            const s = s0 + 0.4 + (s1 - s0 - 0.8) * i / cols;
            m.box(X, X + 0.7, 0, y0 + 0.5, s - 0.35, s + 0.35, t, { skip: 'tb' });
        }
        flanks(m, r, s0, s1, X, X + D, y0 + 0.5, y1, st, t);
        m.wall('antes', X + 1.4, X + D, 0, y0 + 0.5, s0, [6, 3, EMPENA, 0.3], t);
        m.wall('depois', X + 1.4, X + D, 0, y0 + 0.5, s1, [6, 3, EMPENA, 0.3], t);
        if (!glass) {
            const n = Math.round((s1 - s0) / 3);
            for (let i = 0; i <= n; i++) {
                const s = s0 + (s1 - s0) * i / n;
                m.box(X - 0.42, X, y0 + 1, y1 + 0.6, s - 0.13, s + 0.13, [0.72, 0.68, 0.62, 0], { skip: 'fb' });
            }
        }
        parapet(m, s0, s1, X, X + D, y1, t, 1.4);
        m.box(X + 6, X + 16, y1, y1 + 5, s0 + 4, s1 - 4, t, { skip: 'b' });
        roofKit(m, r, kit, s0, s1, X, X + D, y1 + 0.1);
        // Fio de néon na coroa do prédio.
        const c = css(pick(r, ['#ff3b92', '#2fe3ff', '#ffae2b']));
        m.box(X - 0.10, X, y1 + 0.95, y1 + 1.07, s0, s1, [...c, 0], { glow: 3.4, skip: 'fb' });
        m.halo('rua', (s0 + s1) / 2, y1 + 0.6, X - 0.12, (s1 - s0) * 0.62, 3.4, c, 0.22);
        return y1;
    },

    copan(m, r, s0, s1, kit) {
        const D = 24, floors = 13 + Math.floor(r() * 5), fh = 3.0;
        const t = [0.70, 0.67, 0.61, 0];
        const y0 = storefront(m, r, s0, s1, X + 1.6, t, { closed: 0.15, h: 4.0, marquee: false });
        const n = Math.round((s1 - s0) / 2.2);
        const wave = s => 0.75 + 0.85 * Math.sin((s - s0) / (s1 - s0) * Math.PI * 2 + 0.6);
        const y1 = y0 + floors * fh;
        m.wall('rua', s0, s1, y0, y1, X + 1.6, [2.8, fh, JANELA, r()], t);
        flanks(m, r, s0, s1, X + 1.6, X + D, 0, y1, null, t, { blind: true, ad: 0.8 });
        for (let f = 0; f <= floors; f++) {
            for (const [dy, th] of f < floors ? [[0, 0.24], [0.98, 0.12], [1.75, 0.12]] : [[0, 0.5]]) {
                const y = y0 + f * fh + dy;
                for (let i = 0; i < n; i++) {
                    const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n;
                    const deep = dy ? 0.55 : 0;
                    const xa = X - wave(a) + 0.5, xb = X - wave(b) + 0.5;
                    const q = Math.hypot(b - a, xb - xa), N = [(a - b) / q, 0, (xb - xa) / q];
                    m.quad([[xb, y, b], [xa, y, a], [xa, y + th, a], [xb, y + th, b]], N, [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, LISO, 0], t);
                    const back = dy ? [xa + deep, xb + deep] : [X + 1.6, X + 1.6];
                    m.quad([[xa, y + th, a], [back[0], y + th, a], [back[1], y + th, b], [xb, y + th, b]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, LISO, 0], t);
                    m.quad([[xb, y, b], [back[1], y, b], [back[0], y, a], [xa, y, a]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.035, 0, LISO, 0], t);
                }
            }
        }
        m.top(X + 1.6, X + D, s0, s1, y1 + 0.2, [0.22, 0.21, 0.22, 0]);
        roofKit(m, r, kit, s0, s1, X + 2, X + D, y1 + 0.2);
        return y1;
    },

    deco(m, r, s0, s1, kit) {
        const D = 22, fh = 3.3;
        const t = paint(r, [0xb7a98f, 0xa08f7c, 0x8e8c90], PLAIN);
        const y0 = storefront(m, r, s0, s1, X, t, { h: 4.0 });
        const seed = r();
        const c = css(pick(r, ['#ff3b92', '#ffae2b', '#2fe3ff']));
        let y = y0, a = s0, b = s1, x = X;
        for (const floors of [8, 4, 3]) {
            const top = y + floors * fh;
            const st = [2.4, fh, JANELA, seed];
            m.wall('rua', a, b, y, top, x, st, t);
            flanks(m, r, a, b, x, X + D, y === y0 ? 0 : y, top, st, t);
            const n = Math.max(2, Math.round((b - a) / 2.4));
            for (let i = 0; i <= n; i++) {
                const s = a + (b - a) * i / n;
                m.box(x - 0.26, x, y, top + 0.9, s - 0.20, s + 0.20, t, { skip: 'fb' });
            }
            parapet(m, a, b, x, X + D, top, t, 0.6);
            m.box(x - 0.16, x, top - 0.1, top + 0.02, a, b, [...c, 0], { glow: 3.2, skip: 'fb' });
            m.halo('rua', (a + b) / 2, top - 0.4, x - 0.29, (b - a) * 0.6, 2.6, c, 0.18);
            y = top;
            a += (s1 - s0) * 0.14;
            b -= (s1 - s0) * 0.14;
            x += 1.8;
        }
        const mid = (s0 + s1) / 2;
        m.box(x + 1, x + 3.4, y, y + 5, mid - 1.2, mid + 1.2, t, { skip: 'b' });
        m.box(x + 2.1, x + 2.3, y + 5, y + 13, mid - 0.1, mid + 0.1, [...c, 0], { glow: 3, skip: 'b' });
        if (r() < 0.7) blade(m, r, s0 + 0.8, y0 + 1, 7.5, ATLAS.blades[0], X - 0.2, 1.5);
        void kit;
        return y;
    },

    garagem(m, r, s0, s1) {
        const D = 26, floors = 6, fh = 3.0;
        const t = [0.52, 0.50, 0.47, 0];
        const st = [6, fh, GARAGEM, r()];
        const y1 = floors * fh + 0.3;
        m.wall('rua', s0, s1, 0.3, y1, X, st, t);
        flanks(m, r, s0, s1, X, X + D, 0.3, y1, st, t);
        for (let f = 0; f <= floors; f++) m.box(X - 0.18, X, 0.3 + f * fh - 0.10, 0.3 + f * fh + 0.10, s0, s1, t, { skip: 'f' });
        m.top(X, X + D, s0, s1, y1, [0.25, 0.24, 0.24, 0]);
        // Entrada com zebra e o E de estacionamento.
        m.box(X - 0.14, X, 0, 3.2, s0 + 1, s0 + 1.5, [0.95, 0.72, 0.1, 0], { glow: 0.2, skip: 'fb' });
        m.box(X - 0.14, X, 0, 3.2, s0 + 6.5, s0 + 7, [0.95, 0.72, 0.1, 0], { glow: 0.2, skip: 'fb' });
        billboard(m, r, s0, s1, X + 1, y1);
        return y1;
    },

    cinema(m, r, s0, s1) {
        const D = 28, y1 = 13.5, mid = (s0 + s1) / 2;
        const t = [0.62, 0.36, 0.30, PLAIN];
        m.wall('rua', s0, s1, 0.12, 3.9, X + 1.8, [s1 - s0, 3.8, VITRINE, 0.41], [0.4, 0.2, 0.16, GRANITE], { fit: false });
        m.wall('rua', s0, s1, 3.9, y1, X, [6, 3, EMPENA, 0.2], t);
        m.top(X, X + 1.8, s0, s1, 3.9, [1, 0.85, 0.6, 0], 0.55, true);
        flanks(m, r, s0, s1, X, X + D, 0, y1, null, t, { blind: true });
        const n = Math.round((s1 - s0) / 1.4);
        for (let i = 0; i <= n; i++) {
            const s = s0 + (s1 - s0) * i / n;
            const h = y1 + 2.8 * Math.max(0, 1 - Math.abs(s - mid) / ((s1 - s0) * 0.4));
            m.box(X - 0.3, X, 5.8, h, s - 0.24, s + 0.24, t, { skip: 'fb' });
        }
        // Marquise com letreiro de filmes e lâmpadas correndo na borda.
        const a = s0 + 1, b = s1 - 1, out = 3.1;
        m.box(X - out, X, 4.2, 5.7, a, b, [0.5, 0.07, 0.10, 0], { skip: 'f' });
        m.sign('rua', a + 0.4, b - 0.4, 4.38, 5.52, X - out - 0.03, ATLAS.misc.cine, 1.5);
        m.sign('antes', X - out + 0.2, X - 0.1, 4.45, 5.45, a - 0.03, ATLAS.misc.cine, 1.5);
        m.sign('depois', X - out + 0.2, X - 0.1, 4.45, 5.45, b + 0.03, ATLAS.misc.cine, 1.5);
        for (let i = 0; i <= 26; i++) {
            const s = a + (b - a) * i / 26;
            for (const y of [4.22, 5.68]) m.box(X - out - 0.10, X - out, y - 0.05, y + 0.05, s - 0.05, s + 0.05, [1, 0.78, 0.36, 0], { glow: 7, skip: 'ftb' });
        }
        m.top(X - out, X, a, b, 4.19, [1, 0.8, 0.5, 0], 1.3, true);
        m.halo('rua', mid, 4.6, X - 0.35, (b - a) * 0.75, 5.5, [1, 0.62, 0.3], 0.34);
        blade(m, r, mid, 6.4, 9, ATLAS.blades[1], X - 0.35, 1.9);
        m.top(X, X + D, s0, s1, y1, [0.22, 0.21, 0.22, 0]);
        return y1;
    }
};

/* ---------------- segunda linha, transversais ---------------- */

function backdrop(m, r, s0, s1, { count = 3, low = 38, high = 84 } = {}) {
    const step = (s1 - s0) / count;
    for (let i = 0; i < count; i++) {
        const w = step * (0.5 + r() * 0.3), a = s0 + i * step + r() * (step - w), x = X + 30 + r() * 24, h = low + r() * (high - low);
        const kind = r();
        const t = kind < 0.4 ? paint(r, [0x3f4954, 0x49444a], GRANITE) : paint(r, [...PLASTER, ...TILE], PLAIN);
        const st = kind < 0.4 ? [1.7, 3.4, VIDRO, r()] : kind < 0.65 ? [1.5, 3.2, FAIXA, r()] : [3.0, 3.0, JANELA, r()];
        m.wall('rua', a, a + w, 0, h, x, st, t, { step: 20 });
        m.wall('antes', x, x + 20, 0, h, a, st, t);
        m.wall('depois', x, x + 20, 0, h, a + w, st, t);
        m.box(x + 3, x + 10, h, h + 4, a + w * 0.25, a + w * 0.75, t, { skip: 'fb' });
        if (r() < 0.6) {
            // Luz de obstáculo e um letreiro de cobertura.
            m.box(x + 6, x + 6.12, h + 4, h + 13, a + w / 2 - 0.06, a + w / 2 + 0.06, [0.3, 0.3, 0.32, 0], { skip: 'b' });
            m.box(x + 5.9, x + 6.2, h + 13, h + 13.3, a + w / 2 - 0.15, a + w / 2 + 0.15, [1, 0.06, 0.03, 0], { glow: 9, skip: '' });
        }
        if (r() < 0.5) {
            const c = css(pick(r, ['#ff3b92', '#2fe3ff', '#ffae2b', '#a06bff']));
            m.box(x - 0.15, x, h - 0.5, h - 0.2, a, a + w, [...c, 0], { glow: 2.6, skip: 'fb', step: 20 });
        }
    }
}

/** Fecha a transversal: fachadas ao longo dela e um prédio no fim da rua. */
function sideStreet(m, r, end) {
    // end: 'antes' (s = 7) ou 'depois' (s = 113). As laterais dos prédios de esquina vão até X + 16.
    const s = end === 'antes' ? GAP : L - GAP;
    let x = X + 16;
    while (x < 78) {
        const w = 12 + r() * 10, h = 10 + r() * 26;
        const t = paint(r, [...PLASTER, ...TILE], r() < 0.4 ? TILED : PLAIN);
        const at = s + (end === 'antes' ? 0.4 : -0.4);
        m.wall(end, x, x + w, 3.4, h, at, [2.9, 3, JANELA, r()], t);
        m.wall(end, x, x + w, 0.1, 3.4, at, [4.6, 3.3, r() < 0.4 ? PORTA : VITRINE, r()], t);
        m.top(x, x + w, end === 'antes' ? s : s - 9, end === 'antes' ? s + 9 : s, h, [0.2, 0.2, 0.2, 0]);
        if (r() < 0.75) {
            const item = pick(r, ATLAS.fascias), fw = Math.min(w - 2, 6);
            m.sign(end, x + 1, x + 1 + fw, 3.4, 3.4 + fw / item.aspect, at + (end === 'antes' ? -0.1 : 0.1), item, 2);
        }
        x += w;
    }
    if (end === 'antes') {
        // O fecho da rua cobre os dois quarteirões vizinhos: vai de −7 a 7.
        const t = paint(r, PLASTER, PLAIN);
        m.wall('rua', -GAP, GAP, 0, 24 + r() * 16, 80, [2.8, 3, JANELA, r()], t);
    }
}

/* ---------------- bairros ---------------- */

function fillRow(m, r, order, kit) {
    let s = GAP;
    const span = L - 2 * GAP;
    const total = order.reduce((sum, [, w]) => sum + w, 0);
    for (const [type, w] of order) {
        const width = w * span / total;
        TYPES[type](m, r, s, s + width, kit);
        s += width;
    }
}

const CENTRO = [
    [['escritorio', 22], ['sobrado', 15], ['residencial', 18], ['cinema', 21], ['deco', 18], ['sobrado', 12]],
    [['residencial', 19], ['copan', 34], ['sobrado', 14], ['escritorio', 22], ['residencial', 17]],
    [['deco', 20], ['garagem', 22], ['residencial', 17], ['sobrado', 13], ['escritorio', 20], ['sobrado', 14]],
    [['sobrado', 14], ['residencial', 20], ['escritorio', 24], ['sobrado', 13], ['deco', 18], ['residencial', 17]]
];

function buildCentro(variant, kit) {
    const m = new Mesh(), r = mulberry32(840 + variant * 37);
    fillRow(m, r, CENTRO[variant], kit);
    backdrop(m, r, 4, L - 4, { count: 3 });
    sideStreet(m, r, 'antes');
    sideStreet(m, r, 'depois');
    return m.build();
}

/** Bairro das Lanternas: lotes estreitos, letreiro sobre letreiro e varais de lanternas. */
function buildLanternas(variant, kit) {
    const m = new Mesh(), r = mulberry32(4400 + variant * 91);
    const kana = ATLAS.blades.filter(b => b.kana), latin = ATLAS.blades.filter(b => !b.kana);
    const shops = ATLAS.fascias.filter((_, i) => i > 12 || i === 9 || i === 1 || i === 10);
    let s = GAP;
    while (s < L - GAP - 0.1) {
        let w = 6.5 + r() * 4.5;
        if (L - GAP - s - w < 6) w = L - GAP - s;
        const floors = 3 + Math.floor(r() * 5), fh = 2.9, at = X + r() * 0.5, D = 14;
        const t = r() < 0.35 ? paint(r, [0x9a5644, 0x8a5a48], BRICK) : paint(r, [...PLASTER, 0x7f4d47, 0x586f6a], r() < 0.4 ? TILED : PLAIN);
        const y0 = storefront(m, r, s, s + w, at, t, { closed: 0.08, signs: shops, h: 3.2 });
        const y1 = y0 + floors * fh;
        const st = [2.3, fh, JANELA, r()];
        m.wall('rua', s, s + w, y0, y1, at, st, t);
        flanks(m, r, s, s + w, at, X + D, 0, y1, st, t, { blind: true });
        // Prumada de letreiros: um por andar, cada um de um inquilino.
        const side = r() < 0.5 ? s + 0.5 : s + w - 0.5;
        let y = y0 + 0.5;
        while (y < y1 - 2.4) y += blade(m, r, side, y, 3.4 + r() * 3, pick(r, r() < 0.62 ? kana : latin), at, 0.75 + r() * 0.55) + 0.35;
        if (r() < 0.5) {
            const yy = y0 + fh * (1 + Math.floor(r() * (floors - 1))) + 0.4;
            fascia(m, r, s + 1, s + w - 1, yy, pick(r, shops), at);
        }
        if (r() < 0.45) {
            // Beiral de telhas sobre a loja.
            const c = [[0.16, 0.30, 0.27, 0], [0.42, 0.12, 0.10, 0], [0.14, 0.15, 0.20, 0]][Math.floor(r() * 3)];
            const yb = y0 + 1.35, d = 1.25;
            m.quad([[at - d, yb, s + 0.1], [at, yb + 0.75, s + 0.1], [at, yb + 0.75, s + w - 0.1], [at - d, yb, s + w - 0.1]], [-0.51, 0.86, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0.6, LISO, 0], c);
            m.box(at - d - 0.06, at - d + 0.06, yb - 0.10, yb + 0.06, s + 0.05, s + w - 0.05, c.map(v => v * 0.7), { skip: 'f' });
            m.top(at - d, at, s + 0.1, s + w - 0.1, yb - 0.02, [0.5, 0.28, 0.16, 0], 0.18, true);
            for (let q = s + 0.9; q < s + w - 0.6; q += 1.5) lantern(m, at - d + 0.15, yb - 0.45, q, 0.17);
        }
        if (kit) for (let f = 0; f < floors; f++) if (r() < 0.5) m.piece(kit.ar, at, y0 + f * fh + 0.45, s + w * (0.3 + r() * 0.4), 0, 1);
        parapet(m, s, s + w, at, X + D, y1, t, 0.7 + r() * 0.8);
        roofKit(m, r, kit, s, s + w, at, X + D, y1 + 0.1);
        s += w;
    }
    // Varais de lanternas até o eixo da avenida; o lado oposto completa o arco.
    for (const at of [22, 46, 70, 94]) {
        const n = 7;
        for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n, x = X * (1 - t);
            lantern(m, x, 7.4 - Math.sin((t * 0.5 + 0.0) * Math.PI) * 0.9 - 0.5, at, 0.30, i % 3 === 1);
        }
        for (let i = 0; i < 8; i++) {
            const a = i / 8, b = (i + 1) / 8, y = q => 7.4 - Math.sin(q * 0.5 * Math.PI) * 0.9;
            const p = X * (1 - a), q = X * (1 - b);
            for (const [f, nz] of [[-0.02, -1], [0.02, 1]]) {
                const v = [[q, y(b), at + f], [p, y(a), at + f], [p, y(a) + 0.04, at + f], [q, y(b) + 0.04, at + f]];
                m.quad(nz < 0 ? v : [v[1], v[0], v[3], v[2]], [0, 0, nz], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, LISO, 0], [0.06, 0.06, 0.07, 0]);
            }
        }
    }
    backdrop(m, r, 4, L - 4, { count: 2, low: 30, high: 62 });
    sideStreet(m, r, 'antes');
    sideStreet(m, r, 'depois');
    return m.build();
}

/** Lanterna de papel: prisma de oito lados com barriga. */
function lantern(m, x, y, s, rad, pale = false) {
    const c = pale ? [1, 0.80, 0.52, 0] : [1, 0.17, 0.08, 0];
    const rings = [[0.55, 0], [1, 0.35], [1, 0.85], [0.55, 1.2]];
    const n = 7;
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
        const a = i / n * 6.2832, b = (i + 1) / n * 6.2832;
        const [r0, y0] = rings[j], [r1, y1] = rings[j + 1];
        const p = (q, k, h) => [x + Math.cos(q) * rad * k, y + h * rad * 1.5, s + Math.sin(q) * rad * k];
        const mid = (a + b) / 2;
        m.quad([p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1)], [Math.cos(mid), 0, Math.sin(mid)], [[0, 0], [1, 0], [1, 1], [0, 1]], [j === 1 ? 2.5 : 1.5, 0, LISO, 0], c);
    }
    m.box(x - rad * 0.4, x + rad * 0.4, y - 0.05, y, s - rad * 0.4, s + rad * 0.4, [0.08, 0.06, 0.05, 0], { skip: '' });
    m.box(x - rad * 0.4, x + rad * 0.4, y + rad * 1.8, y + rad * 1.8 + 0.05, s - rad * 0.4, s + rad * 0.4, [0.08, 0.06, 0.05, 0], { skip: '' });
}

/** Meia seção do túnel: passeio, parede de azulejo e abóbada até o eixo. */
const TUNNEL = [[9.0, 0], [9.0, 3.6], [8.75, 4.6], [8.0, 5.6], [6.8, 6.3], [5.0, 6.75], [2.6, 6.95], [0, 7.0]];

function buildTunel(portal, left = false) {
    const m = new Mesh();
    let u = 0;
    for (let j = 0; j < TUNNEL.length - 1; j++) {
        const [x0, y0] = TUNNEL[j], [x1, y1] = TUNNEL[j + 1];
        const len = Math.hypot(x1 - x0, y1 - y0), n = [-(y1 - y0) / len, (x1 - x0) / len, 0];
        const tile = j === 0;
        const c = tile ? [1, 1, 1, 0] : [0.42, 0.37, 0.31, 0];
        for (let i = 0; i < 16; i++) {
            const a = L * i / 16, b = L * (i + 1) / 16;
            m.quad([[x0, y0, b], [x0, y0, a], [x1, y1, a], [x1, y1, b]], n, [[-b, u], [-a, u], [-a, u + len], [-b, u + len]],
                tile ? [2, 3, AZULEJO, 0.3] : [0, 0.5, LISO, 0], c);
        }
        u += len;
    }
    for (let i = 0; i < 12; i++) {
        const s = i * 10 + 5;
        // Luminária dupla, guia de emergência e juntas de dilatação.
        m.box(3.0, 3.75, 5.95, 6.10, s - 2.2, s + 2.2, [0.25, 0.24, 0.22, 0], { skip: 'tb' });
        m.top(3.0, 3.75, s - 2.2, s + 2.2, 5.95, [1, 0.72, 0.36, 0], 6.5, true);
        m.box(8.9, 9, 0.95, 1.05, s - 0.5, s + 0.5, [1, 0.62, 0.2, 0], { glow: 3.5, skip: 'f' });
        if (i % 3 === 1) {
            m.box(8.82, 9, 2.4, 2.8, s + 3, s + 4.1, [0.05, 0.9, 0.45, 0], { glow: 1.6, skip: 'f' });
            m.halo('rua', s + 3.5, 2.6, 8.8, 1.6, 1.4, [0.05, 0.9, 0.45], 0.3);
        }
        if (i % 6 === 2) {
            // Ventilador de jato pendurado no teto.
            const k = 10;
            for (let q = 0; q < k; q++) {
                const a = q / k * 6.2832, b = (q + 1) / k * 6.2832, R = 0.55, cx = 1.5, cy = 6.15;
                const P = (t, z) => [cx + Math.cos(t) * R, cy + Math.sin(t) * R, z];
                m.quad([P(b, s + 3), P(a, s + 3), P(a, s + 6), P(b, s + 6)], [Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0.7, LISO, 0], [0.42, 0.42, 0.44, 0]);
                m.quad([[cx, cy, s + 3.05], P(a, s + 3.05), P(b, s + 3.05), [cx, cy, s + 3.05]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, LISO, 0], [0.05, 0.05, 0.05, 0]);
            }
        }
    }
    const r = mulberry32(900);
    backdrop(m, r, 14, L - 6, { count: 3, low: 34, high: 70 });
    // A laje do túnel, vista de cima do portal.
    m.top(0, 90, 0, L, 11.5, [0.16, 0.18, 0.15, 0]);
    if (portal) {
        const t = [0.56, 0.52, 0.47, GRANITE], st = [6, 3, EMPENA, 0.4];
        m.wall('antes', 10.2, 92, 0, 13, 0, st, t);
        for (let j = 1; j < TUNNEL.length - 1; j++) {
            const [x0, y0] = TUNNEL[j], [x1, y1] = TUNNEL[j + 1];
            m.quad([[x1, y1, 0], [x0, y0, 0], [x0, 13, 0], [x1, 13, 0]], [0, 0, -1], [[x1, y1], [x0, y0], [x0, 13], [x1, 13]], st, t);
        }
        m.wall('antes', 9, 10.2, 0, 13, 0, st, t);
        m.box(0, 92, 12.6, 13.5, -0.5, 0.6, [0.62, 0.58, 0.52, 0], { skip: '' });
        // Aro de néon acompanhando a boca do túnel.
        for (let j = 0; j < TUNNEL.length - 1; j++) {
            const [x0, y0] = TUNNEL[j], [x1, y1] = TUNNEL[j + 1];
            const grow = 0.35, k = [[x0 + (x0 ? grow : 0), y0 + (j ? grow * 0.6 : 0)], [x1 + (x1 ? grow : 0), y1 + grow * 0.6]];
            const c = [1, 0.45, 0.12, 0];
            m.quad([[k[1][0], k[1][1], -0.2], [k[0][0], k[0][1], -0.2], [k[0][0] + (j ? 0.1 : 0.16), k[0][1] + (j ? 0.16 : 0), -0.2], [k[1][0] + 0.1, k[1][1] + 0.16, -0.2]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], [4, 0, LISO, 0], c);
        }
        m.halo('antes', 6, 6, -0.25, 9, 6, [1, 0.42, 0.12], 0.30);
    }
    if (left) m.mirror();
    return m.build();
}

/** Ponte estaiada: mureta, viga, mastro e estais acesos. */
function buildPonte(pylon) {
    const m = new Mesh();
    const c = [0.58, 0.60, 0.64, 0];
    m.box(8.5, 8.85, 0.0, 0.86, 0, L, c, { skip: 'b' });
    m.box(8.52, 8.60, 1.10, 1.17, 0, L, [0.55, 0.57, 0.6, 0], { skip: '' });
    for (let s = 2; s < L; s += 4) m.box(8.52, 8.60, 0.86, 1.10, s - 0.05, s + 0.05, [0.5, 0.5, 0.52, 0], { skip: 'tb' });
    m.box(9.6, 10.2, -1.7, 0.10, 0, L, c, { skip: '' });
    m.top(8.85, 9.6, 0, L, 0.05, [0.3, 0.3, 0.32, 0]);
    // Fita de luz contínua sob o guarda-corpo.
    m.box(8.47, 8.5, 0.66, 0.74, 0, L, [0.18, 0.72, 1, 0], { glow: 1.5, skip: 'ftb' });
    for (let s = 6; s < L; s += 12) m.halo('rua', s, 0.7, 8.44, 7, 0.7, [0.18, 0.65, 1], 0.20);
    if (!pylon) return m.build();
    const mid = 60, H = 58, base = 10.6;
    const lean = y => base + 1.6 - Math.max(0, y - 12) * 0.155;
    // Perna do pórtico em A: as duas pernas se encontram acima da pista.
    const steps = 12;
    for (let i = 0; i < steps; i++) {
        const y0 = -18 + (H + 18) * i / steps, y1 = -18 + (H + 18) * (i + 1) / steps;
        const x0 = lean(y0), x1 = lean(y1), w0 = 1.5 - i * 0.045, w1 = 1.5 - (i + 1) * 0.045, d = 1.5;
        const st = [0, 0.2, LISO, 0];
        const P = [[0, 0], [1, 0], [1, 1], [0, 1]];
        m.quad([[x0 - w0, y0, mid + d], [x0 - w0, y0, mid - d], [x1 - w1, y1, mid - d], [x1 - w1, y1, mid + d]], [-1, 0, 0], P, st, c);
        m.quad([[x0 + w0, y0, mid - d], [x0 + w0, y0, mid + d], [x1 + w1, y1, mid + d], [x1 + w1, y1, mid - d]], [1, 0, 0], P, st, c);
        m.quad([[x0 - w0, y0, mid - d], [x0 + w0, y0, mid - d], [x1 + w1, y1, mid - d], [x1 - w1, y1, mid - d]], [0, 0, -1], P, st, c);
        m.quad([[x0 + w0, y0, mid + d], [x0 - w0, y0, mid + d], [x1 - w1, y1, mid + d], [x1 + w1, y1, mid + d]], [0, 0, 1], P, st, c);
        // Luz rasante de baixo para cima, perdendo força com a altura.
        if (y0 > 0) for (const [f, z] of [['antes', mid - d - 0.05], ['depois', mid + d + 0.05]]) m.halo(f, (x0 + x1) / 2, (y0 + y1) / 2, z, 1.7, 4.2, i % 2 ? [0.2, 0.6, 1] : [0.75, 0.3, 1], 0.75);
    }
    m.box(0, lean(26), 25, 27, mid - 1, mid + 1, c, { skip: 'f' });
    m.box(0, 3.6, H - 2, H + 3, mid - 1.4, mid + 1.4, c, { skip: 'f' });
    m.box(-0.15, 0.15, H + 3, H + 9, mid - 0.1, mid + 0.1, [0.4, 0.4, 0.42, 0], { skip: 'b' });
    m.box(-0.25, 0.25, H + 9, H + 9.5, mid - 0.25, mid + 0.25, [1, 0.06, 0.03, 0], { glow: 10, skip: '' });
    for (let i = 0; i < 9; i++) for (const dir of [-1, 1]) {
        const foot = [9.9, 0.1, mid + dir * (8 + i * 5.7)], y = 30 + i * 3.1, head = [lean(y), y, mid + dir * 1.2];
        const seg = 6, w = 0.055;
        for (let j = 0; j < seg; j++) {
            const at = t => foot.map((v, k) => v + (head[k] - v) * t);
            const a = at(j / seg), b = at((j + 1) / seg);
            // Fita cruzada: o estai aparece de qualquer ângulo.
            const st = [0.16 + 0.34 * (1 - j / seg), 0, LISO, 0], col = [0.55, 0.78, 1, 0];
            const P = [[0, 0], [1, 0], [1, 1], [0, 1]];
            m.quad([[a[0], a[1], a[2] + w], [a[0], a[1], a[2] - w], [b[0], b[1], b[2] - w], [b[0], b[1], b[2] + w]], [-1, 0, 0], P, st, col);
            m.quad([[a[0], a[1], a[2] - w], [a[0], a[1], a[2] + w], [b[0], b[1], b[2] + w], [b[0], b[1], b[2] - w]], [1, 0, 0], P, st, col);
            m.quad([[a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [b[0] + w, b[1], b[2]], [b[0] - w, b[1], b[2]]], [0, 0, -1], P, st, col);
            m.quad([[a[0] + w, a[1], a[2]], [a[0] - w, a[1], a[2]], [b[0] - w, b[1], b[2]], [b[0] + w, b[1], b[2]]], [0, 0, 1], P, st, col);
        }
    }
    return m.build();
}

/* ---------------- pórticos sobre a pista ---------------- */

/** Peças de largura total, montadas em s = 0 e deslocadas com iArc/iCur do quarteirão. */
function buildGantry(kind) {
    const m = new Mesh();
    if (kind === 'torii') {
        const red = [0.78, 0.12, 0.08, 0], dark = [0.10, 0.09, 0.10, 0];
        for (const x of [-9.4, 9.4]) {
            m.box(x - 0.42, x + 0.42, 0, 9.6, -0.42, 0.42, red, { gloss: 0.4, skip: 'tb' });
            m.box(x - 0.56, x + 0.56, 0, 0.9, -0.56, 0.56, dark, { skip: 'b' });
        }
        m.box(-10.6, 10.6, 7.6, 8.25, -0.3, 0.3, red, { skip: '' });
        for (let i = 0; i < 12; i++) {
            const a = -12.2 + 24.4 * i / 12, b = a + 24.4 / 12, up = q => 9.5 + 0.007 * q * q;
            for (const [dy, h, z, c, g] of [[0, 0.62, 0.42, red, 0], [0.62, 0.30, 0.62, dark, 0]]) {
                const P = [[0, 0], [1, 0], [1, 1], [0, 1]], y = q => up(q) + dy;
                m.quad([[a, y(a), -z], [b, y(b), -z], [b, y(b) + h, -z], [a, y(a) + h, -z]], [0, 0, -1], P, [g, 0.4, LISO, 0], c);
                m.quad([[b, y(b), z], [a, y(a), z], [a, y(a) + h, z], [b, y(b) + h, z]], [0, 0, 1], P, [g, 0.4, LISO, 0], c);
                m.quad([[b, y(b), -z], [a, y(a), -z], [a, y(a), z], [b, y(b), z]], [0, -1, 0], P, [g + 0.05, 0, LISO, 0], c);
            }
        }
        m.box(-0.9, 0.9, 8.25, 9.55, -0.34, 0.34, dark, { skip: '' });
        for (const [f, z] of [['antes', -0.36], ['depois', 0.36]]) m.sign(f, -0.55, 0.55, 8.42, 9.4, z, { uv: [ATLAS.blades[4].uv[0] + 0.006, ATLAS.blades[4].uv[3] - 0.055, ATLAS.blades[4].uv[2] - 0.006, ATLAS.blades[4].uv[3] - 0.006] }, 2.4);
        for (const x of [-6, -3, 3, 6]) lantern(m, x, 6.2, 0, 0.42);
        for (const [f, z] of [['antes', -0.5], ['depois', 0.5]]) m.halo(f, 0, 8.6, z, 13, 3.4, [1, 0.2, 0.1], 0.16);
        return m.build();
    }
    if (kind.startsWith('placa-')) {
        const item = ATLAS.misc[kind.slice(6)], steel = [0.42, 0.44, 0.46, 0];
        m.box(8.3, 8.6, 0, 7.4, -0.15, 0.15, steel, { gloss: 0.5, skip: 'b' });
        m.box(0.6, 8.6, 7.2, 7.4, -0.1, 0.1, steel, { gloss: 0.5, skip: '' });
        m.box(0.6, 8.6, 6.3, 6.45, -0.1, 0.1, steel, { gloss: 0.5, skip: '' });
        m.sign('antes', 1.0, 8.0, 5.6, 5.6 + 7 / item.aspect, -0.16, item, 0.95);
        m.box(1.0, 8.0, 5.6, 5.6 + 7 / item.aspect, -0.15, -0.05, steel, { skip: 'a' });
        return m.build();
    }
    // Largada/controle/chegada: treliça com letreiro e faixa de luz.
    const green = kind === 'tempo';
    const item = green ? ATLAS.misc.tempo : ATLAS.misc.chegada;
    const c = green ? [0.2, 1, 0.6, 0] : [1, 0.66, 0.16, 0], steel = [0.35, 0.36, 0.40, 0];
    for (const x of [-8.0, 8.0]) {
        for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) m.box(x + a - 0.06, x + a + 0.06, 0, 7.6, b - 0.06, b + 0.06, steel, { gloss: 0.5, skip: 'tb' });
        for (let y = 0.4; y < 7.4; y += 0.7) m.box(x - 0.35, x + 0.35, y, y + 0.06, -0.35, 0.35, steel, { gloss: 0.5, skip: '' });
        m.box(x - 0.05, x + 0.05, 0, 7.4, -0.44, -0.40, c, { glow: 4, skip: '' });
    }
    m.box(-8.4, 8.4, 5.7, 7.6, -0.3, 0.3, [0.06, 0.05, 0.08, 0], { skip: '' });
    for (const [f, z] of [['antes', -0.32], ['depois', 0.32]]) {
        m.sign(f, -4.9, 4.9, 5.75, 7.55, z, item, 2.8);
        m.halo(f, 0, 6.6, z * 1.5, 10, 4, c, 0.20);
    }
    m.box(-8.4, 8.4, 5.56, 5.68, -0.34, 0.34, c, { glow: 4, skip: '' });
    if (!green) for (const f of [['antes', -0.34], ['depois', 0.34]]) {
        m.sign(f[0], -8.2, -5.1, 5.8, 7.5, f[1], ATLAS.misc.xadrez, 1.1);
        m.sign(f[0], 5.1, 8.2, 5.8, 7.5, f[1], ATLAS.misc.xadrez, 1.1);
    }
    return m.build();
}

/** Setas de curva perigosa, no lado de fora. */
function buildChevron(left) {
    const m = new Mesh();
    for (let i = 0; i < 3; i++) {
        const s = i * 9;
        m.box(8.15, 8.23, 0, 1.5, s - 0.04, s + 0.04, [0.5, 0.5, 0.5, 0], { skip: 'tb' });
        const { uv } = ATLAS.misc.chevron;
        m.sign('antes', 7.75, 8.65, 0.9, 1.8, s - 0.06, { uv: [uv[2], uv[1], uv[0], uv[3]] }, 1.0);
        m.box(7.75, 8.65, 0.9, 1.8, s - 0.05, s - 0.02, [0.3, 0.3, 0.3, 0], { skip: 'a' });
    }
    if (left) m.mirror();
    return m.build();
}

/* ---------------- montagem ---------------- */

const MAX = 24;

/** Uma peça de quarteirão com suas instâncias (sólido + halo compartilham os atributos). */
class Piece {
    constructor(parent, { solid, glow }, mats) {
        this.arc = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
        this.cur = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
        this.dis = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
        this.meshes = [];
        for (const [g, mat] of [[solid, mats.solid], [glow, mats.glow]]) {
            if (!g) continue;
            g.setAttribute('iArc', this.arc);
            g.setAttribute('iCur', this.cur);
            g.setAttribute('iDis', this.dis);
            const mesh = new THREE.Mesh(g, mat);
            mesh.frustumCulled = false;
            mesh.renderOrder = mat === mats.glow ? 5 : 0;
            parent.add(mesh);
            this.meshes.push(mesh);
        }
        this.count = 0;
    }

    begin() { this.count = 0; }

    add(b, side, shift = 0, dis = b.id) {
        const i = this.count++;
        if (i >= MAX) return;
        this.arc.setXYZW(i, b.x, b.z, b.a, side);
        this.cur.setXYZW(i, b.k0, b.k1, b.s0 + shift, (b.seed * (side ? 3.7 : 1)) % 1);
        this.dis.setX(i, dis);
    }

    end() {
        const n = Math.min(this.count, MAX);
        this.arc.needsUpdate = this.cur.needsUpdate = this.dis.needsUpdate = true;
        for (const m of this.meshes) {
            m.geometry.instanceCount = n;
            m.visible = n > 0;
        }
    }
}

const ID = { centro: 0, tunel: 1, liberdade: 2, ponte: 3 };

export class City {
    constructor(scene, quality, signs, kit) {
        this.group = new THREE.Group();
        scene.add(this.group);
        this.view = quality.view;
        const mats = { solid: facadeMaterial(signs, quality.rooms), glow: glowMaterial() };
        const piece = g => new Piece(this.group, g, mats);
        this.pieces = {
            centro: [0, 1, 2, 3].map(i => piece(buildCentro(i, kit))),
            liberdade: [0, 1, 2, 3].map(i => piece(buildLanternas(i, kit))),
            tunel: [piece(buildTunel(false)), piece(buildTunel(true)), piece(buildTunel(true, true))],
            ponte: [piece(buildPonte(true)), piece(buildPonte(false))],
            gantry: {}
        };
        for (const k of ['torii', 'placa-tunel', 'placa-lanternas', 'placa-ponte', 'tempo', 'chegada']) this.pieces.gantry[k] = piece(buildGantry(k));
        this.pieces.chevron = [piece(buildChevron(false)), piece(buildChevron(true))];
        this.all = [...this.pieces.centro, ...this.pieces.liberdade, ...this.pieces.tunel, ...this.pieces.ponte, ...Object.values(this.pieces.gantry), ...this.pieces.chevron];
        this.at = null;
    }

    setCourse(course) {
        this.course = course;
        this.at = null;
        // Pórticos e placas em posições fixas da pista.
        const [centro, lanternas, ponte] = course.sectors;
        const tunnel = course.blocks.find(b => b.district === 'tunel');
        this.marks = [
            ['placa-tunel', tunnel.s0 - 170], ['tempo', centro.end], ['torii', centro.end + 9],
            ['placa-lanternas', centro.end + 128], ['tempo', lanternas.end], ['placa-ponte', lanternas.end - 190], ['chegada', ponte.end]
        ];
        // Curvas fechadas ganham setas do lado de fora, no começo do aperto.
        this.chevrons = [];
        for (const b of course.blocks) {
            if (b.district === 'tunel' || Math.abs(b.k1) < 0.0021 || Math.abs(b.k0) > Math.abs(b.k1)) continue;
            this.chevrons.push({ b, s: b.s0 + 74, side: b.k1 > 0 ? 1 : 0 });
        }
    }

    /** Refaz as instâncias só quando a moto troca de quarteirão. */
    update(s) {
        const i = this.course.blockAt(s).i;
        if (i === this.at) return;
        this.at = i;
        for (const p of this.all) p.begin();
        const { blocks } = this.course;
        const last = Math.min(blocks.length - 1, i + this.view);
        for (let j = Math.max(0, i - 1); j <= last; j++) {
            const b = blocks[j];
            b.id = ID[b.district];
            const set = this.pieces[b.district];
            if (b.district === 'tunel') {
                // O portal só existe na entrada: a metade esquerda precisa ser espelhada, não girada.
                const inside = blocks[j - 1]?.district === 'tunel';
                set[inside ? 0 : 1].add(b, 0);
                set[inside ? 0 : 2].add(b, inside ? 1 : 0);
            } else if (b.district === 'ponte') {
                const p = set[j % 2];
                p.add(b, 0);
                p.add(b, 1);
            } else {
                set[(j * 5 + 1) % 4].add(b, 0);
                set[(j * 7 + 3 + (j >> 2)) % 4].add(b, 1);
            }
        }
        const s1 = blocks[last].s0 + L, s0 = blocks[Math.max(0, i - 1)].s0;
        const place = (piece, s) => {
            if (s < s0 || s > s1) return;
            const b = this.course.blockAt(s), u = s - b.s0, p = this.course.local(b, u, {});
            piece.add({ x: p.x, z: p.z, a: p.a, k0: this.course.curvature(s), k1: this.course.curvature(s), s0: s, seed: b.seed, id: ID[b.district] }, 0);
        };
        for (const [k, s] of this.marks) place(this.pieces.gantry[k], s);
        for (const c of this.chevrons) place(this.pieces.chevron[c.side], c.s);
        for (const p of this.all) p.end();
    }
}
