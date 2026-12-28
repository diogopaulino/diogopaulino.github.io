/**
 * facade — construtor de prédios: paredes com vãos abertos de verdade, cantaria, esquadrias e telhados.
 *
 * Builder acumula quadriláteros por material em buffers compactos (posição, normal, UV em metros, cor linear
 * em 16 bits) e devolve uma malha por material. Frame é o plano de uma fachada:
 *   u = para a direita de quem olha de fora, y = altura, w = para fora da parede.
 * Cada vão tira um retângulo (ou um arco) da parede e ganha umbrais de 28 cm; a esquadria fica no fundo.
 * O sombreado de contato (rodapé, beiral, umbral) vai na cor de vértice.
 */
import * as THREE from 'three';
import { smoothstep } from '../../shared/gfx/core.js';
import { weather } from './surface.js';

const _c = new THREE.Color();
const colors = new Map();
/** Cor sRGB em hexadecimal → [r, g, b] linear, com cache. */
export function lin(hex) {
    if (Array.isArray(hex)) return hex;
    let v = colors.get(hex);
    if (!v) { _c.set(hex); v = [_c.r, _c.g, _c.b]; colors.set(hex, v); }
    return v;
}
export const tone = (hex, k) => { const c = lin(hex); return [c[0] * k, c[1] * k, c[2] * k]; };

class Bin {
    constructor(size) {
        this.size = size;
        this.nv = 0;
        this.ni = 0;
        this.alloc(4096);
    }

    alloc(cap) {
        const old = this.p ? this : null;
        const next = { p: new Float32Array(cap * 3), n: new Int8Array(cap * 4), u: new Float32Array(cap * 2), c: new Uint16Array(cap * 3), i: new Uint32Array(cap * 2) };
        if (old) for (const k in next) next[k].set(this[k]);
        Object.assign(this, next);
        this.cap = cap;
    }

    vert(x, y, z, nx, ny, nz, u, v, c, k) {
        if (this.nv >= this.cap) this.alloc(this.cap * 2);
        const i = this.nv++;
        const { p, n, c: col } = this;
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
        n[i * 4] = nx * 127; n[i * 4 + 1] = ny * 127; n[i * 4 + 2] = nz * 127;
        this.u[i * 2] = u / this.size[0]; this.u[i * 2 + 1] = v / this.size[1];
        col[i * 3] = Math.min(65535, c[0] * k * 65535); col[i * 3 + 1] = Math.min(65535, c[1] * k * 65535); col[i * 3 + 2] = Math.min(65535, c[2] * k * 65535);
        return i;
    }

    tri(a, b, c) {
        if (this.ni + 3 > this.i.length) {
            const g = new Uint32Array(this.i.length * 2);
            g.set(this.i);
            this.i = g;
        }
        this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c;
    }
}

export class Builder {
    constructor(mats) {
        this.mats = mats;
        this.bins = new Map();
    }

    bin(key) {
        let b = this.bins.get(key);
        if (!b) {
            if (!this.mats[key]) throw new Error(`material ${key}`);
            b = new Bin(this.mats[key].userData.size || [1, 1]);
            this.bins.set(key, b);
        }
        return b;
    }

    /** Quadrilátero a→b→c→d anti-horário visto de fora. uv: [[u, v] × 4] em metros; k: brilho por vértice. */
    quad(key, a, b, c, d, uv, color, k = ONE) {
        const bin = this.bin(key);
        const col = lin(color);
        const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
        const fx = d[0] - a[0] || c[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2];
        let gx = c[0] - a[0], gy = c[1] - a[1], gz = c[2] - a[2];
        let nx = ey * gz - ez * gy, ny = ez * gx - ex * gz, nz = ex * gy - ey * gx;
        let l = Math.hypot(nx, ny, nz);
        if (l < 1e-7) {
            nx = gy * fz - gz * fy; ny = gz * fx - gx * fz; nz = gx * fy - gy * fx;
            l = Math.hypot(nx, ny, nz) || 1;
        }
        nx /= l; ny /= l; nz /= l;
        const i = bin.vert(a[0], a[1], a[2], nx, ny, nz, uv[0][0], uv[0][1], col, k[0]);
        bin.vert(b[0], b[1], b[2], nx, ny, nz, uv[1][0], uv[1][1], col, k[1]);
        bin.vert(c[0], c[1], c[2], nx, ny, nz, uv[2][0], uv[2][1], col, k[2]);
        bin.vert(d[0], d[1], d[2], nx, ny, nz, uv[3][0], uv[3][1], col, k[3]);
        bin.tri(i, i + 1, i + 2);
        bin.tri(i, i + 2, i + 3);
    }

    tri(key, a, b, c, uv, color, k = ONE) {
        this.quad(key, a, b, c, c, [uv[0], uv[1], uv[2], uv[2]], color, k);
        this.bins.get(key).ni -= 3;
    }

    /** Chão ou laje horizontal: retângulo x0..x1 × z0..z1 na cota y. */
    floor(key, x0, x1, z0, z1, y, color, k = 1) {
        this.quad(key, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [[x0, z0], [x0, z1], [x1, z1], [x1, z0]], color, [k, k, k, k]);
    }

    /** Geometria pronta (torneados, tubos…), com matriz opcional e UV projetado em metros. */
    geo(key, g, color, m = null, shade = null) {
        const bin = this.bin(key);
        const col = lin(color);
        const pos = g.attributes.position;
        const nor = g.attributes.normal;
        const base = bin.nv;
        const v = _v, n = _n;
        for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            n.fromBufferAttribute(nor, i);
            if (m) { v.applyMatrix4(m); n.transformDirection(m); }
            const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
            const top = ay >= ax && ay >= az;
            bin.vert(v.x, v.y, v.z, n.x, n.y, n.z, top || az > ax ? v.x : v.z, top ? v.z : v.y, col, shade ? shade(v, n) : 1);
        }
        if (g.index) for (let i = 0; i < g.index.count; i += 3) bin.tri(base + g.index.getX(i), base + g.index.getX(i + 1), base + g.index.getX(i + 2));
        else for (let i = 0; i < pos.count; i += 3) bin.tri(base + i, base + i + 1, base + i + 2);
        g.dispose();
    }

    /** Caixa alinhada aos eixos (base em y0). `skip` omite faces: 'b' fundo, 't' topo. */
    box(key, x0, x1, y0, y1, z0, z1, color, k = 1) {
        const f = new Frame(this, x0, 0, z0, -1, 0);
        f.box(key, 0, z1 - z0, y0, y1, -(x1 - x0), 0, color, k, true);
    }

    get triangles() {
        let n = 0;
        for (const b of this.bins.values()) n += b.ni / 3;
        return n;
    }

    build(parent, { name = 'predios', cast = true, noCast = [] } = {}) {
        for (const [key, b] of this.bins) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.BufferAttribute(b.p.slice(0, b.nv * 3), 3));
            g.setAttribute('normal', new THREE.BufferAttribute(b.n.slice(0, b.nv * 4), 4, true));
            g.setAttribute('uv', new THREE.BufferAttribute(b.u.slice(0, b.nv * 2), 2));
            g.setAttribute('color', new THREE.BufferAttribute(b.c.slice(0, b.nv * 3), 3, true));
            g.setIndex(new THREE.BufferAttribute(b.i.slice(0, b.ni), 1));
            g.computeBoundingSphere();
            const m = new THREE.Mesh(g, this.mats[key]);
            m.castShadow = cast && !noCast.includes(key);
            m.receiveShadow = true;
            m.name = `${name}:${key}`;
            parent.add(m);
        }
        this.bins.clear();
        return parent;
    }
}

const ONE = [1, 1, 1, 1];
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

/** Plano de fachada com origem (ox, oy, oz) e normal horizontal (nx, nz). */
export class Frame {
    constructor(b, ox, oy, oz, nx, nz, uo = 0, vo = 0) {
        Object.assign(this, { b, ox, oy, oz, nx, nz, uo, vo, ry: Math.atan2(nx, nz) });
    }

    at(u, y, w = 0) {
        return [this.ox + u * this.nz + w * this.nx, this.oy + y, this.oz - u * this.nx + w * this.nz];
    }

    /** Novo plano girado: mesma base, normal para a direita (+1) ou esquerda (−1) da fachada, começando em u. */
    side(u, w, dir) {
        const [x, , z] = this.at(u, 0, w);
        return new Frame(this.b, x, this.oy, z, dir * this.nz, -dir * this.nx, this.uo + 3.1, this.vo);
    }

    /** Parede plana vista de fora; o rodapé escurece e o topo recebe a sombra do beiral. */
    face(key, u0, u1, y0, y1, w, color, k0 = 1, k1 = k0) {
        if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return;
        const { uo, vo } = this;
        this.b.quad(key, this.at(u0, y0, w), this.at(u1, y0, w), this.at(u1, y1, w), this.at(u0, y1, w),
            [[u0 + uo, y0 + vo], [u1 + uo, y0 + vo], [u1 + uo, y1 + vo], [u0 + uo, y1 + vo]], color, [k0, k0, k1, k1]);
    }

    /** Caixa saliente: frente em w1, laterais, topo e fundo; `back` fecha também as costas. */
    box(key, u0, u1, y0, y1, w0, w1, color, k = 1, back = false) {
        const A = (u, y, w) => this.at(u, y, w);
        const { b, uo, vo } = this;
        const q = (p, uv, s) => b.quad(key, p[0], p[1], p[2], p[3], uv, color, [k * s, k * s, k * s, k * s]);
        q([A(u0, y0, w1), A(u1, y0, w1), A(u1, y1, w1), A(u0, y1, w1)], [[u0 + uo, y0 + vo], [u1 + uo, y0 + vo], [u1 + uo, y1 + vo], [u0 + uo, y1 + vo]], 1);
        q([A(u0, y0, w0), A(u0, y0, w1), A(u0, y1, w1), A(u0, y1, w0)], [[w0, y0 + vo], [w1, y0 + vo], [w1, y1 + vo], [w0, y1 + vo]], 0.96);
        q([A(u1, y0, w1), A(u1, y0, w0), A(u1, y1, w0), A(u1, y1, w1)], [[w1, y0 + vo], [w0, y0 + vo], [w0, y1 + vo], [w1, y1 + vo]], 0.96);
        q([A(u0, y1, w1), A(u1, y1, w1), A(u1, y1, w0), A(u0, y1, w0)], [[u0 + uo, w1], [u1 + uo, w1], [u1 + uo, w0], [u0 + uo, w0]], 1);
        q([A(u0, y0, w0), A(u1, y0, w0), A(u1, y0, w1), A(u0, y0, w1)], [[u0 + uo, w0], [u1 + uo, w0], [u1 + uo, w1], [u0 + uo, w1]], 0.6);
        if (back) q([A(u1, y0, w0), A(u0, y0, w0), A(u0, y1, w0), A(u1, y1, w0)], [[u1 + uo, y0 + vo], [u0 + uo, y0 + vo], [u0 + uo, y1 + vo], [u1 + uo, y1 + vo]], 1);
    }

    /** Moldura corrida: perfil [[w, y], …] de baixo para cima, extrudado em u e fechado nas pontas. */
    mould(key, u0, u1, profile, color, k = 1) {
        const { b } = this;
        let s = 0;
        for (let i = 0; i < profile.length - 1; i++) {
            const [w0, y0] = profile[i];
            const [w1, y1] = profile[i + 1];
            const d = Math.hypot(w1 - w0, y1 - y0);
            const shade = k * (w1 > w0 + 0.01 ? 0.72 : 1);
            b.quad(key, this.at(u0, y0, w0), this.at(u1, y0, w0), this.at(u1, y1, w1), this.at(u0, y1, w1),
                [[u0, s], [u1, s], [u1, s + d], [u0, s + d]], color, [shade, shade, shade, shade]);
            s += d;
        }
        const n = profile.length;
        for (const [u, dir] of [[u0, -1], [u1, 1]]) {
            for (let i = 1; i < n - 1; i++) {
                const p = [profile[0], profile[i], profile[i + 1]].map(([w, y]) => this.at(u, y, w));
                const t = [profile[0], profile[i], profile[i + 1]];
                if (dir < 0) { p.reverse(); t.reverse(); }
                b.tri(key, p[2], p[1], p[0], [t[2], t[1], t[0]], color, [k, k, k, k]);
            }
        }
    }

    /**
     * Parede de um pavimento, u0..u1 × y0..y1, com vãos. Vão: { u (centro), w, y, h, arch }.
     * `arch` é a flecha do arco acima de y + h (0 = verga reta; w/2 = arco pleno).
     */
    wall(key, u0, u1, y0, y1, openings, color, { depth = 0.28, ao0 = 1, ao1 = 1, reveal = color, revealKey = key } = {}) {
        const list = [...openings].sort((a, b) => a.u - b.u);
        const at = (y) => ao0 + (ao1 - ao0) * ((y - y0) / (y1 - y0));
        const strip = (a, b, ya, yb) => this.face(key, a, b, ya, yb, 0, color, at(ya), at(yb));
        let u = u0;
        for (const o of list) {
            const l = o.u - o.w / 2;
            const r = o.u + o.w / 2;
            strip(u, l, y0, y1);
            if (o.y > y0) strip(l, r, y0, o.y);
            const top = o.y + o.h;
            const pts = archPoints(o);
            for (let i = 0; i < pts.length - 1; i++) {
                const [ua, ya] = pts[i];
                const [ub, yb] = pts[i + 1];
                const { uo, vo } = this;
                this.b.quad(key, this.at(ua, ya), this.at(ub, yb), this.at(ub, y1), this.at(ua, y1),
                    [[ua + uo, ya + vo], [ub + uo, yb + vo], [ub + uo, y1 + vo], [ua + uo, y1 + vo]], color, [at(ya), at(yb), at(y1), at(y1)]);
                // intradorso
                const s = 0.42;
                this.b.quad(revealKey, this.at(ua, ya, -depth), this.at(ub, yb, -depth), this.at(ub, yb, 0), this.at(ua, ya, 0),
                    [[ua, 0], [ub, 0], [ub, depth], [ua, depth]], reveal, [s, s, s * 1.3, s * 1.3]);
            }
            const j = [0.62, 0.92, 0.92, 0.62];
            const j2 = [0.92, 0.62, 0.62, 0.92];
            this.b.quad(revealKey, this.at(l, o.y, 0), this.at(l, o.y, -depth), this.at(l, top, -depth), this.at(l, top, 0), [[0, o.y], [depth, o.y], [depth, top], [0, top]], reveal, j2);
            this.b.quad(revealKey, this.at(r, o.y, -depth), this.at(r, o.y, 0), this.at(r, top, 0), this.at(r, top, -depth), [[0, o.y], [depth, o.y], [depth, top], [0, top]], reveal, j);
            if (o.y > y0 + 0.02) this.b.quad(revealKey, this.at(l, o.y, 0), this.at(r, o.y, 0), this.at(r, o.y, -depth), this.at(l, o.y, -depth), [[l, 0], [r, 0], [r, depth], [l, depth]], reveal, ONE);
            u = r;
        }
        strip(u, u1, y0, y1);
    }

    /** Guarnição do vão: ombreiras, verga (reta ou em arco), peitoril e sobreverga opcional. */
    surround(key, o, color, { width = 0.16, out = 0.06, sill = true, hood = false, k = 1 } = {}) {
        const l = o.u - o.w / 2;
        const r = o.u + o.w / 2;
        const top = o.y + o.h;
        this.box(key, l - width, l, o.y, top, 0, out, color, k);
        this.box(key, r, r + width, o.y, top, 0, out, color, k);
        const pts = archPoints(o);
        if (o.arch) {
            const cx = o.u;
            const cy = top + o.arch - radius(o);
            const push = ([u, y]) => { const d = Math.hypot(u - cx, y - cy) || 1; return [u + ((u - cx) / d) * width, y + ((y - cy) / d) * width]; };
            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i], b = pts[i + 1], c = push(b), d = push(a);
                this.b.quad(key, this.at(a[0], a[1], out), this.at(b[0], b[1], out), this.at(c[0], c[1], out), this.at(d[0], d[1], out), [a, b, c, d], color, [k, k, k, k]);
                this.b.quad(key, this.at(d[0], d[1], out), this.at(c[0], c[1], out), this.at(c[0], c[1], 0), this.at(d[0], d[1], 0), [[d[0], 0], [c[0], 0], [c[0], out], [d[0], out]], color, [k, k, k, k]);
            }
        } else this.box(key, l - width, r + width, top, top + width * 1.15, 0, out, color, k);
        if (sill && o.y > 0.3) this.box(key, l - width - 0.05, r + width + 0.05, o.y - 0.13, o.y, 0, out + 0.08, color, k);
        if (hood) {
            const y = top + (o.arch || 0) + width * 1.15 + 0.12;
            this.mould(key, l - width - 0.1, r + width + 0.1, [[0, y], [0.1, y + 0.06], [0.2, y + 0.13], [0.2, y + 0.19], [0, y + 0.23]], color, k);
        }
    }

    /** Matriz que leva a unidade (x = u, y, z = w; centro na base do vão) para a fachada. */
    matrix(u, y, w, sx = 1, sy = 1, sz = 1, turn = 0, out = new THREE.Matrix4()) {
        const [x, yy, z] = this.at(u, y, w);
        return out.compose(_v.set(x, yy, z), _q.setFromEuler(_e.set(0, this.ry + turn, 0)), _s.set(sx, sy, sz));
    }
}
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

const radius = (o) => (o.w * o.w / 4 + o.arch * o.arch) / (2 * o.arch);

/** Pontos da verga, da esquerda para a direita. */
function archPoints(o) {
    const l = o.u - o.w / 2;
    const top = o.y + o.h;
    if (!o.arch) return [[l, top], [l + o.w, top]];
    const n = o.arch > o.w * 0.3 ? 8 : 5;
    const R = radius(o);
    const cy = top + o.arch - R;
    const a = Math.asin(Math.min(1, o.w / 2 / R));
    return Array.from({ length: n + 1 }, (_, i) => {
        const t = -a + (2 * a * i) / n;
        return [o.u + Math.sin(t) * R, i === 0 || i === n ? top : cy + Math.cos(t) * R];
    });
}

// ---------- esquadrias instanciadas (largura 1, altura 1, z = para fora) ----------
/** Caixa sem costas nem fundo: 4 faces visíveis de frente. */
function strip(list, x0, x1, y0, y1, z0, z1, c) { list.push([x0, x1, y0, y1, z0, z1, lin(c)]); }

function unit(boxes) {
    const pos = [], nor = [], col = [], idx = [];
    const q = (a, b, c, d, n, k, s) => {
        const i = pos.length / 3;
        for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...n); col.push(k[0] * s, k[1] * s, k[2] * s); }
        idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    for (const [x0, x1, y0, y1, z0, z1, k] of boxes) {
        q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], k, 1);
        if (z1 - z0 < 0.012) continue;
        q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], k, 0.8);
        q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], k, 0.8);
        q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], k, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx);
    return g;
}

const W = 0xffffff;
export const UNITS = {
    /** Guilhotina: caixilho, travessa de encontro e pinázios 3 × 4. */
    sash() {
        const b = [];
        strip(b, -0.5, -0.44, 0, 1, -0.05, 0.03, W); strip(b, 0.44, 0.5, 0, 1, -0.05, 0.03, W);
        strip(b, -0.44, 0.44, 0.96, 1, -0.05, 0.03, W); strip(b, -0.44, 0.44, 0, 0.045, -0.05, 0.03, W);
        strip(b, -0.44, 0.44, 0.485, 0.52, -0.04, 0.02, W);
        for (const x of [-0.147, 0.147]) strip(b, x - 0.011, x + 0.011, 0.045, 0.96, 0, 0.004, W);
        for (const y of [0.265, 0.74]) strip(b, -0.44, 0.44, y - 0.007, y + 0.007, 0, 0.004, W);
        return unit(b);
    },
    /** Porta-janela de duas folhas com almofada embaixo e bandeira. */
    french() {
        const b = [];
        strip(b, -0.5, -0.45, 0, 1, -0.05, 0.03, W); strip(b, 0.45, 0.5, 0, 1, -0.05, 0.03, W);
        strip(b, -0.45, 0.45, 0.965, 1, -0.05, 0.03, W); strip(b, -0.45, 0.45, 0.77, 0.80, -0.05, 0.03, W);
        strip(b, -0.045, 0.045, 0, 0.77, -0.03, 0.02, W);
        for (const s of [-1, 1]) {
            const a = s < 0 ? -0.45 : 0.045, c = s < 0 ? -0.045 : 0.45;
            strip(b, a, c, 0, 0.24, -0.02, 0.004, [0.82, 0.82, 0.82]);
            strip(b, a + 0.07, c - 0.07, 0.04, 0.2, 0, 0.018, W);
            strip(b, a, a + 0.045, 0.24, 0.77, 0, 0.006, W); strip(b, c - 0.045, c, 0.24, 0.77, 0, 0.006, W);
            for (const y of [0.42, 0.6]) strip(b, a, c, y - 0.007, y + 0.007, 0, 0.004, W);
        }
        strip(b, -0.012, 0.012, 0.8, 0.965, 0, 0.004, W);
        return unit(b);
    },
    /** Porta cega de duas folhas, três almofadas por folha, bandeira envidraçada. */
    door() {
        const b = [];
        strip(b, -0.5, -0.45, 0, 1, -0.05, 0.03, W); strip(b, 0.45, 0.5, 0, 1, -0.05, 0.03, W);
        strip(b, -0.45, 0.45, 0.965, 1, -0.05, 0.03, W); strip(b, -0.45, 0.45, 0.82, 0.85, -0.05, 0.03, W);
        for (const s of [-1, 1]) {
            const a = s < 0 ? -0.45 : 0.01, c = s < 0 ? -0.01 : 0.45;
            strip(b, a, c, 0, 0.82, -0.02, 0.004, [0.7, 0.7, 0.7]);
            for (const [y0, y1] of [[0.03, 0.22], [0.26, 0.5], [0.54, 0.79]]) strip(b, a + 0.06, c - 0.06, y0, y1, 0, 0.022, W);
        }
        for (const x of [-0.15, 0.15]) strip(b, x - 0.01, x + 0.01, 0.85, 0.965, 0, 0.004, W);
        return unit(b);
    },
    /** Folha de veneziana, dobradiça em x = 0 e folha para +x (largura 1). */
    shutter() {
        const b = [];
        strip(b, 0, 0.13, 0, 1, -0.03, 0.02, W); strip(b, 0.87, 1, 0, 1, -0.03, 0.02, W);
        for (const [y0, y1] of [[0, 0.06], [0.47, 0.53], [0.94, 1]]) strip(b, 0.13, 0.87, y0, y1, -0.03, 0.02, W);
        const n = 7;
        for (const [a, c] of [[0.06, 0.47], [0.53, 0.94]]) {
            for (let i = 0; i < n; i++) {
                const y = a + ((c - a) * i) / n;
                strip(b, 0.13, 0.87, y, y + ((c - a) / n) * 0.62, 0, 0.006, W);
                strip(b, 0.13, 0.87, y + ((c - a) / n) * 0.62, y + (c - a) / n, -0.02, -0.012, [0.35, 0.35, 0.35]);
            }
        }
        return unit(b);
    },
    /** Versão para as ruas de dentro: caixilho em três faixas. */
    plain() {
        const b = [];
        strip(b, -0.5, 0.5, 0.95, 1, 0, 0.004, W); strip(b, -0.5, 0.5, 0, 0.05, 0, 0.004, W);
        strip(b, -0.5, -0.43, 0.05, 0.95, 0, 0.004, W); strip(b, 0.43, 0.5, 0.05, 0.95, 0, 0.004, W);
        strip(b, -0.43, 0.43, 0.48, 0.52, 0, 0.004, W); strip(b, -0.02, 0.02, 0.05, 0.95, 0, 0.003, W);
        return unit(b);
    },
    leaf() {
        const b = [];
        strip(b, 0, 1, 0, 1, 0, 0.004, W);
        return unit(b);
    }
};

/** Vidro: plano com cortina e escuridão por trás pintadas na cor; reflexo do céu por cima. */
export function glassGeometry() {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    return g;
}

const _im = new THREE.Matrix4();
/** Lista de instâncias por tipo de esquadria; vira uma InstancedMesh por tipo. */
export class Units {
    constructor() { this.bins = new Map(); }

    add(type, matrix, color) {
        if (!this.bins.has(type)) this.bins.set(type, []);
        this.bins.get(type).push([matrix.clone(), lin(color)]);
    }

    build(parent, defs) {
        for (const [type, list] of this.bins) {
            const { geometry, material, cast = false } = defs[type];
            if (material.vertexColors && !geometry.attributes.color) geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3));
            const mesh = new THREE.InstancedMesh(geometry, material, list.length);
            list.forEach(([m, c], i) => {
                mesh.setMatrixAt(i, _im.copy(m));
                mesh.setColorAt(i, _c.setRGB(c[0], c[1], c[2]));
            });
            mesh.castShadow = cast;
            mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            mesh.name = `esquadria:${type}`;
            parent.add(mesh);
        }
    }
}

// ---------- texturas desenhadas ----------
function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}

/** Gradil de ferro batido: 1 m × 1 m, barras, volutas em C e faixa de círculos. */
function gradeTexture() {
    const t = canvas(512, 512, (g, w) => {
        g.clearRect(0, 0, w, w);
        g.strokeStyle = g.fillStyle = '#fff';
        g.lineCap = 'round';
        const arc = (x, y, r, a, b, l) => { g.lineWidth = l; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
        g.fillRect(0, 8, w, 16); g.fillRect(0, 92, w, 9); g.fillRect(0, 484, w, 18);
        for (let i = 0; i < 4; i++) {
            const x = i * 128 + 64;
            g.fillRect(x - 6, 20, 12, 470);
            g.fillRect(x + 58, 20, 12, 470);
            arc(x, 58, 25, 0, 7, 8);
            arc(x + 64, 58, 25, 0, 7, 8);
            for (const s of [-1, 1]) {
                arc(x + s * 24, 190, 22, s > 0 ? Math.PI * 0.9 : -Math.PI * 1.4, s > 0 ? Math.PI * 2.4 : Math.PI * 0.1, 8);
                arc(x + s * 24, 330, 22, s > 0 ? -Math.PI * 0.4 : Math.PI * 0.9, s > 0 ? Math.PI * 1.1 : Math.PI * 2.4, 8);
                g.lineWidth = 8;
                g.beginPath(); g.moveTo(x + s * 45, 190); g.quadraticCurveTo(x + s * 10, 260, x + s * 45, 330); g.stroke();
            }
            arc(x, 415, 12, 0, 7, 8);
        }
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
}

/** Azulejo de padrão: 4 × 4 peças de 14 cm. `hue` escolhe o esmalte. */
function tileTexture(main, light, second) {
    const t = canvas(512, 512, (g) => {
        const s = 128;
        for (let j = 0; j < 4; j++) {
            for (let i = 0; i < 4; i++) {
                g.save();
                g.translate(i * s + s / 2, j * s + s / 2);
                g.rotate(((i + j) % 2) * Math.PI / 2 + (j % 2) * Math.PI);
                const v = 0.94 + Math.abs(Math.sin(i * 7.3 + j * 3.1)) * 0.06;
                g.fillStyle = light;
                g.globalAlpha = v;
                g.fillRect(-s / 2, -s / 2, s, s);
                g.globalAlpha = 1;
                g.fillStyle = main;
                g.beginPath(); g.moveTo(-s / 2, -s / 2); g.lineTo(-s / 2 + 58, -s / 2); g.arc(-s / 2, -s / 2, 58, 0, Math.PI / 2); g.closePath(); g.fill();
                g.fillStyle = light;
                g.beginPath(); g.moveTo(-s / 2, -s / 2); g.arc(-s / 2, -s / 2, 38, 0, Math.PI / 2); g.closePath(); g.fill();
                g.fillStyle = second;
                g.beginPath(); g.moveTo(-s / 2, -s / 2); g.arc(-s / 2, -s / 2, 20, 0, Math.PI / 2); g.closePath(); g.fill();
                g.strokeStyle = main;
                g.lineWidth = 8;
                g.beginPath(); g.arc(s / 2, s / 2, 44, Math.PI, Math.PI * 1.5); g.stroke();
                g.fillStyle = main;
                g.beginPath(); g.ellipse(18, 18, 26, 9, Math.PI / 4, 0, 7); g.fill();
                g.strokeStyle = 'rgba(70,66,58,.55)';
                g.lineWidth = 2.5;
                g.strokeRect(-s / 2, -s / 2, s, s);
                g.restore();
            }
        }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

/** Letreiros em grafia da época. São ofícios e ramos genéricos, sem nome de firma real. */
export const SIGNS = [
    'COMMISSARIOS DE CAFÉ', 'ESCRIPTORIO DE CORRETAGEM', 'PHARMACIA E DROGARIA', 'SECCOS E MOLHADOS', 'PADARIA E CONFEITARIA', 'HOTEL E RESTAURANTE',
    'ALFAIATARIA', 'CHAPELARIA', 'BARBEIRO E CABELLEIREIRO', 'TYPOGRAPHIA', 'FERRAGENS E TINTAS', 'CASA DE CAMBIO', 'DESPACHANTES DA ALFANDEGA', 'CHARUTARIA',
    'BOTEQUIM', 'SAPATARIA', 'RELOJOARIA', 'LIVRARIA E PAPELARIA', 'COMPANHIA DE SEGUROS', 'AGENCIA DE VAPORES', 'HOSPEDARIA', 'FAZENDAS E ARMARINHO',
    'MOVEIS E COLCHÕES', 'LEILOEIRO', 'SACCARIA', 'BILHARES', 'SANTOS', 'ALFANDEGA', 'S. P. R. — SÃO PAULO RAILWAY', 'ARMAZEM DE CAFÉ', 'CARVÃO DE PEDRA', 'BAGAGENS'
];
const SCHEMES = [['#2b2a24', '#e4d6ae'], ['#d9ceb2', '#3a2a20'], ['#274035', '#e6d9b4'], ['#5a2620', '#ecdcb6'], ['#e2d8c0', '#5a2018'], ['#26384c', '#e8dcc0'], ['#cdbb8e', '#2a241c']];
function signTexture(size) {
    const k = size / 2048;
    return canvas(size, size, (g) => {
        g.scale(k, k);
        SIGNS.forEach((text, i) => {
            const x = (i % 2) * 1024;
            const y = Math.floor(i / 2) * 128;
            const [bg, fg] = i === 28 || i === 26 ? ['#e6dfcc', '#2a2620'] : SCHEMES[(i * 5) % SCHEMES.length];
            g.fillStyle = bg;
            g.fillRect(x, y, 1024, 128);
            g.save();
            g.beginPath(); g.rect(x, y, 1024, 128); g.clip();
            // tinta velha: riscos e manchas
            for (let n = 0; n < 130; n++) {
                g.fillStyle = `rgba(${n % 2 ? '255,245,220' : '30,22,12'},${0.02 + ((n * 37) % 7) / 180})`;
                g.fillRect(x + ((n * 263) % 1024), y + ((n * 71) % 128), 20 + ((n * 91) % 180), 1 + ((n * 13) % 5));
            }
            g.strokeStyle = fg;
            g.lineWidth = 4;
            g.strokeRect(x + 10, y + 10, 1004, 108);
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            let px = 78;
            do { g.font = `${i % 3 === 1 ? 'normal' : 'bold'} ${px}px ${i % 4 === 2 ? '"Times New Roman", serif' : 'Georgia, "Times New Roman", serif'}`; px -= 3; } while (g.measureText(text).width > 930);
            g.fillStyle = 'rgba(0,0,0,.45)';
            g.fillText(text, x + 515, y + 70);
            g.fillStyle = fg;
            g.fillText(text, x + 512, y + 67);
            g.restore();
        });
    });
}
/** UV do letreiro i na folha (ordem do quad: base esq., base dir., topo dir., topo esq.). */
export function signUV(i) {
    const u = (i % 2) * 0.5;
    const v = 1 - Math.floor(i / 2) / 16;
    return [[u + 0.002, v - 0.0615], [u + 0.498, v - 0.0615], [u + 0.498, v - 0.001], [u + 0.002, v - 0.001]];
}

/** Fachadas distantes: folha 4 × 2 com janela, porta-janela, porta e loja já desenhadas. */
function sheetTexture() {
    return canvas(1024, 512, (g) => {
        const cells = [['#e9e4d6', '#34523f', 0], ['#e9e4d6', '#5a3a28', 1], ['#d8cdb4', '#2f4658', 2], ['#cfc8b8', '#3a2a20', 3], ['#e9e4d6', '#6a5a3a', 0], ['#e9e4d6', '#28483a', 2], ['#cfc8b8', '#2c3c30', 3], ['#e9e4d6', '#54605f', 1]];
        cells.forEach(([trim, shut, kind], i) => {
            const x = (i % 4) * 256;
            const y = Math.floor(i / 4) * 256;
            g.fillStyle = trim;
            g.fillRect(x, y, 256, 256);
            g.fillStyle = '#5c574c';
            g.fillRect(x + 22, y + 22, 212, 234);
            const glass = (gx, gy, w, h, nx, ny) => {
                const gr = g.createLinearGradient(0, gy, 0, gy + h);
                gr.addColorStop(0, '#0d0f10'); gr.addColorStop(1, '#23292b');
                g.fillStyle = gr;
                g.fillRect(gx, gy, w, h);
                g.fillStyle = 'rgba(230,224,205,.34)';
                if (i % 3) { g.fillRect(gx, gy, w * 0.26, h); g.fillRect(gx + w * 0.74, gy, w * 0.26, h); }
                g.fillStyle = trim;
                for (let a = 1; a < nx; a++) g.fillRect(gx + (w * a) / nx - 3, gy, 6, h);
                for (let b = 1; b < ny; b++) g.fillRect(gx, gy + (h * b) / ny - 3, w, 6);
            };
            if (kind === 0) glass(x + 40, y + 40, 176, 210, 2, 4);
            if (kind === 1) {
                g.fillStyle = shut;
                g.fillRect(x + 34, y + 34, 188, 222);
                g.fillStyle = 'rgba(0,0,0,.35)';
                for (let s = 0; s < 26; s++) g.fillRect(x + 44 + (s % 2) * 92, y + 44 + Math.floor(s / 2) * 16, 76, 6);
                g.fillRect(x + 126, y + 34, 4, 222);
            }
            if (kind === 2) { glass(x + 40, y + 40, 176, 150, 2, 3); g.fillStyle = shut; g.fillRect(x + 40, y + 190, 84, 66); g.fillRect(x + 132, y + 190, 84, 66); }
            if (kind === 3) {
                glass(x + 40, y + 40, 176, 40, 3, 1);
                g.fillStyle = shut;
                g.fillRect(x + 40, y + 84, 86, 172); g.fillRect(x + 130, y + 84, 86, 172);
                g.fillStyle = 'rgba(0,0,0,.3)';
                for (const a of [50, 140]) for (const b of [94, 176]) g.fillRect(x + a, y + b, 66, 6);
            }
            g.fillStyle = 'rgba(20,16,10,.5)';
            g.fillRect(x + 22, y + 22, 212, 14);
        });
    });
}
export const sheetUV = (i) => {
    const u = (i % 4) * 0.25;
    const v = i < 4 ? 0.5 : 0;
    return [[u + 0.002, v + 0.002], [u + 0.248, v + 0.002], [u + 0.248, v + 0.498], [u + 0.002, v + 0.498]];
};

/** Materiais próprios da cidade somados aos do porto. */
export function cityMats(mats, tier) {
    const base = (map, extra = {}) => {
        const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.8, ...extra });
        m.userData.size = [1, 1];
        return m;
    };
    const tile = (map) => {
        const m = weather(base(map, { roughness: 0.3 }), { macro: 0.14, streak: 0.3 });
        m.userData.size = [0.56, 0.56];
        return m;
    };
    return {
        ...mats,
        azulA: tile(tileTexture('#2f4f86', '#e4e2d6', '#c9a24a')),
        azulB: tile(tileTexture('#4c7a5a', '#e9e2c8', '#b9803a')),
        grade: base(gradeTexture(), { alphaTest: 0.35, alphaToCoverage: tier !== 'low', side: THREE.DoubleSide, roughness: 0.55, metalness: 0.2 }),
        signs: base(signTexture(tier === 'low' ? 1024 : 2048), { roughness: 0.7 }),
        sheet: base(sheetTexture(), { roughness: 0.5 }),
        dark: base(null, { roughness: 1, envMapIntensity: 0.25 })
    };
}

/** Rampa de sombra do beiral e do rodapé usada nas paredes. */
export const wallShade = (y, H) => (0.66 + 0.34 * smoothstep(0, 1.5, y)) * (1 - 0.3 * smoothstep(H - 1.1, H, y));
