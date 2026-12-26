/**
 * Corpo humano da multidão: malha torneada em anéis sobre o esqueleto de 17 ossos do kit
 * gfx/human (mesma pose de repouso, mesmas animações), com roupa solta de verdade.
 *
 * Medidas em metros, 1,75 m de altura, frente = +Z, esquerda = +X.
 *
 * Nada de cor na malha: cada vértice guarda a *peça* (pele, cabelo, camisa…), a oclusão
 * assada e dois ossos. A cor vem da paleta de cada pessoa, então dez corpos vestem todo mundo.
 *
 *   Caimento da camisa: r(y) = max(corpo(y) + 1 cm, reta entre o peito e a barra)
 *   (o tecido pende do peito em vez de colar na cintura).
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

export const PART = { ink: 0, skin: 1, hair: 2, top: 3, bottom: 4, shoe: 5, hat: 6, white: 7, lip: 8 };

// ossos: [nome, pai, x, y, z] em repouso, na mesma ordem do kit gfx/human
export const BONES = [
    ['hips', -1, 0, 0.96, 0], ['spine', 0, 0, 1.08, 0], ['chest', 1, 0, 1.26, 0], ['neck', 2, 0, 1.47, 0.005], ['head', 3, 0, 1.55, 0.012],
    ['armL', 2, 0.188, 1.425, 0], ['foreL', 5, 0.2, 1.14, 0], ['handL', 6, 0.205, 0.885, 0.008],
    ['armR', 2, -0.188, 1.425, 0], ['foreR', 8, -0.2, 1.14, 0], ['handR', 9, -0.205, 0.885, 0.008],
    ['thighL', 0, 0.09, 0.915, 0], ['shinL', 11, 0.095, 0.5, 0.004], ['footL', 12, 0.095, 0.085, -0.008],
    ['thighR', 0, -0.09, 0.915, 0], ['shinR', 14, -0.095, 0.5, 0.004], ['footR', 15, -0.095, 0.085, -0.008]
];
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

// tronco: [y, meia-largura, frente, costas, centro z]
const MALE = [
    [0.83, 0.1, 0.07, 0.08, -0.004], [0.87, 0.146, 0.098, 0.116, -0.004], [0.92, 0.163, 0.106, 0.124, -0.004],
    [0.98, 0.16, 0.106, 0.108, 0], [1.05, 0.148, 0.104, 0.09, 0.002], [1.12, 0.15, 0.106, 0.09, 0.004],
    [1.2, 0.161, 0.112, 0.097, 0.004], [1.28, 0.173, 0.122, 0.104, 0.004], [1.35, 0.178, 0.12, 0.108, 0.002],
    [1.4, 0.166, 0.103, 0.103, 0], [1.43, 0.138, 0.082, 0.09, -0.002], [1.462, 0.1, 0.064, 0.074, 0], [1.5, 0.062, 0.053, 0.06, 0.004]
];
const FEMALE = [
    [0.83, 0.104, 0.07, 0.084, -0.004], [0.87, 0.158, 0.096, 0.126, -0.006], [0.92, 0.174, 0.104, 0.132, -0.006],
    [0.98, 0.162, 0.102, 0.11, 0], [1.05, 0.134, 0.092, 0.082, 0.004], [1.12, 0.126, 0.088, 0.078, 0.004],
    [1.2, 0.137, 0.098, 0.084, 0.004], [1.27, 0.15, 0.132, 0.092, 0.004], [1.32, 0.155, 0.128, 0.096, 0.002],
    [1.38, 0.15, 0.1, 0.094, 0], [1.425, 0.126, 0.076, 0.083, -0.002], [1.46, 0.086, 0.058, 0.068, 0], [1.5, 0.052, 0.047, 0.054, 0.004]
];

class Body {
    constructor(lod) {
        this.lod = lod;
        this.segT = [22, 14, 8][lod];
        this.segL = [14, 9, 5][lod];
        this.pos = [];
        this.body = [];
        this.mix = [];
        this.idx = [];
    }

    vert(x, y, z, part, light, w) {
        const k = typeof w === 'function' ? w(x, y, z) : w;
        this.pos.push(x, y, z);
        this.body.push(part, k[0], k.length > 1 ? k[2] : k[0], clamp(light, 0, 1.25) * 200);
        this.mix.push(k.length > 1 ? clamp(k[1], 0, 1) * 255 : 255);
        return this.pos.length / 3 - 1;
    }

    /** Anel: { y, x?, z?, r | (rx, rf, rb), n?, light?, w }. `along: 'z'` torneia o pé. */
    loft(rings, segs, part, { start = false, end = false, along = 'y', floor = -1 } = {}) {
        const rows = rings.map((r) => {
            const rx = r.rx ?? r.r;
            const rf = r.rf ?? r.r;
            const rb = r.rb ?? rf;
            const n = 2 / (r.n || 2);
            const row = [];
            for (let i = 0; i < segs; i++) {
                const t = (i / segs) * Math.PI * 2;
                const c = Math.cos(t);
                const s = Math.sin(t);
                const px = (r.x || 0) + Math.sign(c) * Math.abs(c) ** n * rx;
                const off = Math.sign(s) * Math.abs(s) ** n * (s > 0 ? rf : rb);
                const light = typeof r.light === 'function' ? r.light(c, s) : r.light ?? 1;
                if (along === 'z') row.push(this.vert(px, Math.max(floor, r.y + off), r.z, r.part ?? part, light, r.w));
                else row.push(this.vert(px, r.y + (r.dip ? r.dip(c, s) : 0), (r.z || 0) + off, r.part ?? part, light, r.w));
            }
            return row;
        });
        const a = rings[0];
        const z = rings[rings.length - 1];
        const flip = along === 'z' ? z.z > a.z : z.y < a.y;
        const tri = (p, q, r) => (flip ? this.idx.push(p, r, q) : this.idx.push(p, q, r));
        for (let k = 0; k < rows.length - 1; k++) {
            for (let i = 0; i < segs; i++) {
                const j = (i + 1) % segs;
                tri(rows[k][i], rows[k + 1][i], rows[k][j]);
                tri(rows[k][j], rows[k + 1][i], rows[k + 1][j]);
            }
        }
        const cap = (ring, row, out) => {
            const y = along === 'z' ? ring.y : ring.y + (ring.lift || 0);
            const c = this.vert(ring.x || 0, y, ring.z || 0, ring.part ?? part, typeof ring.light === 'number' ? ring.light : 1, ring.w);
            for (let i = 0; i < segs; i++) {
                const j = (i + 1) % segs;
                if (out) tri(c, row[j], row[i]);
                else tri(c, row[i], row[j]);
            }
        };
        if (start) cap(a, rows[0], false);
        if (end) cap(z, rows[rows.length - 1], true);
    }

    rigid(geo, part, w, light = 1) {
        const p = geo.attributes.position;
        const base = this.pos.length / 3;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            this.vert(x, y, z, part, typeof light === 'function' ? light(x, y, z) : light, w);
        }
        for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
        geo.dispose();
    }

    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('aBody', new THREE.BufferAttribute(new Uint8Array(this.body), 4));
        g.setAttribute('aMix', new THREE.BufferAttribute(new Uint8Array(this.mix), 1, true));
        g.setIndex(this.idx);
        g.computeVertexNormals();
        return g;
    }
}

const ball = (rx, ry, rz, x, y, z, ws = 8, hs = 6) => new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz).translate(x, y, z);
const block = (w, h, d, x, y, z, rx = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z);
const cord = (pts, r, n = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 4, false);

const HEAD_Y = 1.636;
/** Crânio esculpido a partir da esfera: mandíbula, nuca, órbitas e maçãs do rosto. */
function skull(dx, dy, dz, k = 1) {
    let x = dx * 0.0745;
    let y = dy * 0.113;
    let z = dz * 0.096;
    if (dy < 0) {
        const j = -dy;
        x *= 1 - 0.34 * j * j - 0.06 * j;
        z *= dz > 0 ? 1 - 0.13 * j * j : 1 - 0.42 * j;
        if (dz > 0.2) z += 0.012 * smoothstep(0.55, 0.95, j) * dz;
    }
    if (dz > 0.4) {
        const eye = Math.exp(-(((Math.abs(x) - 0.03) / 0.014) ** 2) - ((y - 0.012) / 0.011) ** 2);
        const cheek = Math.exp(-(((Math.abs(x) - 0.043) / 0.018) ** 2) - ((y + 0.016) / 0.016) ** 2);
        z += cheek * 0.004 - eye * 0.008;
    }
    return [x * k, HEAD_Y + y * k + (k - 1) * 0.07, 0.014 + z * k];
}

function head(b, o) {
    const { lod } = b;
    const k = o.child ? 1.2 : o.female ? 0.965 : 1;
    const [ws, hs] = [[24, 18], [14, 11], [7, 6]][lod];
    const W = [B.head];
    const shape = (g, fn) => {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i), p.getY(i), p.getZ(i)));
        return g;
    };
    b.loft([
        { y: 1.42, rx: 0.07, rf: 0.05, rb: 0.06, w: [B.chest], light: 0.8 },
        { y: 1.47, rx: o.female ? 0.05 : 0.059, rf: 0.05, rb: 0.056, z: 0.002, w: [B.chest, 0.4, B.neck], light: 0.82 },
        { y: 1.525, rx: o.female ? 0.044 : 0.054, rf: 0.047, rb: 0.052, z: 0.006, w: [B.neck], light: 0.7 },
        { y: 1.585, rx: o.female ? 0.044 : 0.053, rf: 0.045, rb: 0.056, z: 0.004, w: [B.neck, 0.3, B.head], light: 0.66 }
    ], lod === 2 ? 5 : 10, PART.skin);
    b.rigid(shape(new THREE.SphereGeometry(1, ws, hs), (x, y, z) => skull(x, y, z, k)), PART.skin, W,
        (x, y) => (y < HEAD_Y - 0.095 ? 0.82 : 1));
    const at = (x, y, z) => [x * k, HEAD_Y + y * k + (k - 1) * 0.07, 0.014 + z * k];
    if (lod < 2) {
        b.rigid(ball(0.0095 * k, 0.019 * k, 0.012 * k, ...at(0, -0.012, 0.092), 6, 5), PART.skin, W);
        b.rigid(ball(0.0125 * k, 0.0075 * k, 0.01 * k, ...at(0, -0.026, 0.094), 6, 4), PART.skin, W, 0.95);
        b.rigid(ball(0.0215 * k, 0.0064 * k, 0.008 * k, ...at(0, -0.054, 0.0835), 8, 4), PART.lip, W);
        for (const s of [1, -1]) {
            b.rigid(ball(0.0135 * k, 0.0058 * k, 0.006 * k, ...at(s * 0.031, 0.0115, 0.0805), 7, 4), PART.white, W, 0.72);
            b.rigid(ball(0.0062 * k, 0.0062 * k, 0.005 * k, ...at(s * 0.0305, 0.0118, 0.0828), 6, 4), PART.ink, W);
            b.rigid(block(0.031 * k, 0.0055 * k, 0.008 * k, ...at(s * 0.032, 0.0275, 0.0855), 0.2, s * -0.1), PART.hair, W, 0.9);
            b.rigid(ball(0.007 * k, 0.021 * k, 0.013 * k, ...at(s * 0.077, -0.002, -0.006), 5, 5), PART.skin, W, 0.86);
        }
    }
    if (o.shades) {
        for (const s of [1, -1]) b.rigid(ball(0.0235 * k, 0.0175 * k, 0.008 * k, ...at(s * 0.031, 0.01, 0.0865), 8, 5), PART.ink, W);
        b.rigid(block(0.15 * k, 0.005, 0.004, ...at(0, 0.017, 0.083)), PART.ink, W);
        for (const s of [1, -1]) b.rigid(block(0.004, 0.006, 0.09 * k, ...at(s * 0.077, 0.016, 0.042)), PART.ink, W);
    }

    if (o.hair !== 'bald') {
        const thick = { buzz: 0.045, short: 0.12, curly: 0.4, long: 0.12, pony: 0.08, bun: 0.08 }[o.hair];
        const wave = o.hair === 'curly' ? 0.09 : o.hair === 'buzz' ? 0 : 0.022;
        const g = shape(new THREE.SphereGeometry(1, ws, hs), (x, y, z) => {
            // linha do cabelo: alta na testa, passa sobre a orelha e desce até a nuca
            const line = z > 0 ? lerp(0.02, 0.56, Math.pow(z, 1.4)) : lerp(0.02, -0.62, Math.pow(-z, 0.8));
            const m = smoothstep(-0.04, 0.16, y - line);
            const lump = 1 + wave * Math.sin(x * 21 + y * 13) * Math.cos(z * 19 + y * 7);
            const s = lerp(0.9, (1 + thick * (0.55 + 0.45 * Math.max(0, y))) * lump, m);
            const p = skull(x, y, z, k);
            const c = at(0, 0, 0);
            return p.map((v, i) => c[i] + (v - c[i]) * s);
        });
        b.rigid(g, PART.hair, W, (x, y, z) => 0.82 + 0.2 * Math.sin(x * 210 + z * 60) * Math.sin(y * 40 + z * 90));
        const nape = [B.head, 0.45, B.chest];
        if (o.hair === 'long') {
            b.loft([
                { y: HEAD_Y + 0.05, rx: 0.08 * k, rf: 0.05, rb: 0.066, z: -0.034, w: W },
                { y: HEAD_Y - 0.03, rx: 0.088 * k, rf: 0.042, rb: 0.062, z: -0.04, w: W, light: 0.94 },
                { y: HEAD_Y - 0.12, rx: 0.092, rf: 0.036, rb: 0.056, z: -0.05, w: [B.head, 0.7, B.chest], light: 0.86 },
                { y: 1.43, rx: 0.104, rf: 0.03, rb: 0.044, z: -0.084, w: nape, light: 0.9 },
                { y: 1.34, rx: 0.088, rf: 0.02, rb: 0.03, z: -0.108, w: [B.chest], light: 0.96 },
                { y: 1.29, rx: 0.05, rf: 0.01, rb: 0.014, z: -0.11, w: [B.chest] }
            ], b.segL + 2, PART.hair, { end: true });
        } else if (o.hair === 'pony') {
            b.loft([
                { y: HEAD_Y + 0.045, r: 0.022, z: -0.1, w: W, light: 0.8 }, { y: HEAD_Y + 0.01, r: 0.034, z: -0.132, w: W },
                { y: HEAD_Y - 0.08, r: 0.034, z: -0.136, w: W }, { y: 1.46, r: 0.026, z: -0.118, w: nape }, { y: 1.4, r: 0.008, z: -0.112, w: nape }
            ], b.segL, PART.hair, { start: true, end: true });
        } else if (o.hair === 'bun') {
            b.rigid(ball(0.04, 0.038, 0.036, ...at(0, 0.07, -0.098), 9, 7), PART.hair, W);
        }
    }

    if (o.hat === 'cap') {
        b.rigid(shape(new THREE.SphereGeometry(1, ws, Math.ceil(hs / 2), 0, Math.PI * 2, 0, Math.PI * 0.5),
            (x, y, z) => at(x * 0.0865, 0.036 + y * 0.09, z * 0.111 - 0.002)), PART.hat, W);
        b.rigid(shape(new THREE.BoxGeometry(0.13, 0.006, 0.086, 6, 1, 2), (x, y, z) => at(x * (1 - Math.max(0, z) * 5), 0.04 + y - x * x * 3.4 - (z + 0.043) * 0.16, 0.142 + z)), PART.hat, W, 0.92);
    } else if (o.hat === 'straw') {
        b.loft([
            { y: at(0, 0.052, 0)[1], rx: 0.088 * k, rf: 0.106 * k, z: 0.012, w: W, light: 0.75 },
            { y: at(0, 0.118, 0)[1], rx: 0.079 * k, rf: 0.095 * k, z: 0.012, w: W }, { y: at(0, 0.135, 0)[1], rx: 0.05 * k, rf: 0.062 * k, z: 0.012, w: W }
        ], b.segL + 3, PART.hat, { end: true });
        const y = at(0, 0.054, 0)[1];
        const brim = { rx: 0.205, rf: 0.215, z: 0.012, w: W, dip: (c, s) => -0.016 - 0.02 * c * c + 0.004 * s };
        b.loft([{ y: y - 0.006, rx: 0.08, rf: 0.1, z: 0.012, w: W, light: 0.55 }, { ...brim, y: y - 0.006, light: 0.62 }], b.segL + 5, PART.hat, {});
        b.loft([{ ...brim, y }, { y: y + 0.003, rx: 0.08, rf: 0.1, z: 0.012, w: W }], b.segL + 5, PART.hat, {});
        b.loft([{ y: y + 0.004, rx: 0.0895 * k, rf: 0.1075 * k, z: 0.012, w: W }, { y: y + 0.022, rx: 0.088 * k, rf: 0.106 * k, z: 0.012, w: W }], b.segL + 3, PART.ink);
    }
}

export function figure(options = {}, lod = 1) {
    const o = { female: false, child: false, top: 'tee', bottom: 'shorts', hair: 'short', hat: 'none', shoes: 'sneaker', belly: 0, shades: false, bag: 'none', ...options };
    const b = new Body(lod);
    const table = (o.female ? FEMALE : MALE).map(([y, rx, rf, rb, z]) => {
        const g = o.belly * Math.exp(-(((y - 1.07) / 0.12) ** 2));
        return { y, rx: rx * (o.child ? 0.86 : 1) + g * 0.03, rf: rf * (o.child ? 0.95 : 1) + g * 0.07, rb: rb * (o.child ? 0.9 : 1) + g * 0.012, z };
    });
    const at = (y) => {
        let i = 0;
        while (i < table.length - 2 && table[i + 1].y < y) i++;
        const p = table[i];
        const q = table[i + 1];
        const t = clamp((y - p.y) / (q.y - p.y), 0, 1);
        return { y, rx: lerp(p.rx, q.rx, t), rf: lerp(p.rf, q.rf, t), rb: lerp(p.rb, q.rb, t), z: lerp(p.z, q.z, t) };
    };
    const trunkW = (x, y) => {
        if (y < 1.0) return [B.hips];
        if (y < 1.12) return [B.hips, (1.12 - y) / 0.12, B.spine];
        if (y < 1.26) return [B.spine, (1.26 - y) / 0.14, B.chest];
        return [B.chest];
    };
    const step = lod === 2 ? 2 : 1;
    const bare = ['none', 'bikini', 'swimsuit'].includes(o.top);
    const loose = !bare && o.top !== 'rash';
    const N = 2.35;

    // ---------- tronco de pele (só o que aparece) ----------
    if (bare || o.top === 'tank' || o.top === 'dress') {
        const from = bare ? 0 : 7;
        b.loft(table.filter((_, i) => i >= from && (i % step === 0 || i === table.length - 1))
            .map((r) => ({ ...r, n: N, w: trunkW, light: r.y > 1.44 ? 0.88 : r.y < 0.9 ? 0.7 : (c, s) => 1 - 0.1 * Math.exp(-((c / 0.16) ** 2)) * (s > 0 ? 0.6 : 1) })), b.segT, PART.skin, { start: bare });
        if (o.top === 'none' && lod < 2) for (const s of [1, -1]) b.rigid(ball(0.006, 0.006, 0.004, s * 0.072, 1.292, 0.114, 5, 4), PART.lip, [B.chest], 0.8);
    }
    const shell = (y0, y1, infl, part, n = 4) => {
        const rings = [];
        for (let i = 0; i <= n; i++) {
            const r = at(lerp(y0, y1, i / n));
            rings.push({ ...r, rx: r.rx + infl, rf: r.rf + infl, rb: r.rb + infl, n: N, w: trunkW, light: 0.96 });
        }
        b.loft(rings, b.segT, part);
    };
    if (o.top === 'bikini') {
        shell(1.225, 1.252, 0.004, PART.top, 1);
        for (const s of [1, -1]) {
            b.rigid(ball(0.055, 0.052, 0.034, s * 0.066, 1.276, 0.1, 9, 7), PART.top, [B.chest]);
            if (lod < 2) b.rigid(cord([[s * 0.075, 1.31, 0.118], [s * 0.08, 1.4, 0.085], [s * 0.05, 1.47, 0.02], [s * 0.03, 1.485, -0.045]], 0.004, 6), PART.top, [B.chest]);
        }
    } else if (o.top === 'swimsuit') {
        shell(0.86, 1.335, 0.004, PART.top, 7);
        for (const s of [1, -1]) if (lod < 2) b.rigid(cord([[s * 0.09, 1.33, 0.11], [s * 0.095, 1.42, 0.06], [s * 0.095, 1.44, -0.03], [s * 0.08, 1.33, -0.098]], 0.009, 8), PART.top, [B.chest]);
    }

    // ---------- camisa / vestido ----------
    if (loose || o.top === 'rash') {
        const tight = o.top === 'rash' ? 0.004 : o.top === 'tank' ? 0.007 : 0.012;
        const hem = o.top === 'dress' ? 0.98 : o.top === 'rash' ? 0.94 : o.crop ? 1.0 : 0.875;
        const chest = at(o.female ? 1.27 : 1.33);
        const low = at(Math.max(hem, 0.92));
        const slack = o.top === 'rash' || o.top === 'dress' ? 0 : o.top === 'tank' ? 0.018 : 0.026;
        const topY = o.top === 'tank' || o.top === 'dress' ? 1.4 : 1.474;
        const rings = [];
        const n = lod === 2 ? 5 : 11;
        for (let i = 0; i <= n; i++) {
            const y = lerp(hem, topY, i / n);
            const r = at(y);
            const t = clamp((y - hem) / (chest.y - hem), 0, 1);
            const hang = (key) => (slack && y < chest.y ? Math.max(r[key] + tight, lerp(low[key] + slack, chest[key] + tight, t)) : r[key] + tight);
            const crease = slack * 0.18 * Math.sin(y * 47 + 1);
            rings.push({
                y, z: r.z, rx: hang('rx') + crease * 0.5, rf: hang('rf') + crease, rb: hang('rb') - crease * 0.6, n: N, w: trunkW,
                light: (c) => (y > 1.36 && Math.abs(c) > 0.8 ? 0.84 : 1) * (y > 1.45 ? 0.94 : 1)
            });
        }
        // barra virada para dentro: fecha a abertura com sombra
        const h0 = rings[0];
        if (o.top !== 'dress') rings.unshift({ ...h0, y: hem + 0.02, rx: h0.rx - 0.02, rf: h0.rf - 0.02, rb: h0.rb - 0.02, light: 0.3 });
        b.loft(rings, b.segT, PART.top);
        if (o.top === 'tank' || o.top === 'dress') {
            for (const s of [1, -1]) {
                b.rigid(cord([[s * 0.1, 1.385, 0.09], [s * 0.106, 1.428, 0.045], [s * 0.106, 1.437, -0.02], [s * 0.1, 1.385, -0.092]], 0.011, 7), PART.top, [B.chest]);
            }
        }
        if (o.top === 'polo') b.loft([{ y: 1.468, rx: 0.074, rf: 0.064, rb: 0.072, w: [B.chest], light: 0.9 }, { y: 1.5, rx: 0.07, rf: 0.06, rb: 0.068, z: 0.004, w: [B.chest, 0.6, B.neck], light: 1.1 }], b.segL + 2, PART.top);
    }

    // ---------- braços ----------
    const armK = o.female ? 0.86 : o.child ? 0.84 : 1;
    const sleeve = { tee: 1.225, polo: 1.215, long: 0.93, rash: 0.915 }[o.top];
    for (const s of [1, -1]) {
        const [arm, fore, hand] = s > 0 ? [B.armL, B.foreL, B.handL] : [B.armR, B.foreR, B.handR];
        const xk = o.female || o.child ? 0.93 : 1;
        const ring = (x, y, r, w, more) => ({ x: s * x * (y > 1.2 ? lerp(1, xk, clamp((y - 1.2) / 0.2, 0, 1)) : 1), y, r, w, ...more });
        const skinRings = [
            ring(0.128, 1.436, 0.024 * armK, [B.chest, 0.7, arm], { light: 0.95 }), ring(0.154, 1.421, 0.043 * armK, [B.chest, 0.42, arm]),
            ring(0.176, 1.386, 0.051 * armK, [arm, 0.82, B.chest]), ring(0.187, 1.33, 0.05 * armK, [arm]),
            ring(0.196, 1.26, 0.046 * armK, [arm]), ring(0.199, 1.18, 0.039 * armK, [arm, 0.85, fore]),
            ring(0.2, 1.14, 0.037 * armK, [arm, 0.5, fore]), ring(0.201, 1.09, 0.04 * armK, [fore, 0.85, arm]),
            ring(0.203, 1.03, 0.037 * armK, [fore]), ring(0.205, 0.96, 0.029 * armK, [fore]), ring(0.205, 0.892, 0.0235 * armK, [fore, 0.5, hand])
        ].filter((r, i) => (lod < 2 || i % 2 === 0) && (!sleeve || r.y < sleeve + 0.06));
        b.loft(skinRings, b.segL, PART.skin, { start: true });
        if (sleeve) {
            const open = o.top === 'rash' ? 0.004 : 0.013;
            const cut = [
                ring(0.112, 1.446, 0.022, [B.chest], { light: 0.94 }), ring(0.148, 1.43, 0.045 * armK, [B.chest, 0.5, arm]),
                ring(0.174, 1.39, 0.053 * armK + open * 0.5, [arm, 0.8, B.chest]), ring(0.188, 1.325, 0.051 * armK + open * 0.8, [arm]),
                ring(0.198, 1.225, 0.045 * armK + open * 1.3, [arm])
            ];
            if (sleeve < 1) cut.push(ring(0.2, 1.14, 0.039 * armK + open, [arm, 0.5, fore]), ring(0.203, 1.03, 0.038 * armK + open * 0.8, [fore]), ring(0.205, sleeve, 0.029 * armK + open * 0.5, [fore]));
            const e = cut[cut.length - 1];
            cut.push({ ...e, y: e.y + 0.012, r: e.r - 0.014, light: 0.28 });
            b.loft(cut, b.segL, PART.top, { start: true });
        }
        // mão em repouso: palma, dedos levemente fechados e polegar
        b.loft([
            { x: s * 0.205, y: 0.895, z: 0.003, rx: 0.019, rf: 0.024, w: [hand] }, { x: s * 0.206, y: 0.855, z: 0.007, rx: 0.017, rf: 0.037, w: [hand] },
            { x: s * 0.204, y: 0.815, z: 0.011, rx: 0.0155, rf: 0.036, w: [hand] }, { x: s * 0.196, y: 0.775, z: 0.016, rx: 0.0125, rf: 0.031, w: [hand], light: 0.93 },
            { x: s * 0.184, y: 0.748, z: 0.019, rx: 0.009, rf: 0.02, w: [hand], light: 0.86 }
        ], lod === 2 ? 4 : 8, PART.skin, { end: true });
        if (lod < 2) b.rigid(ball(0.0095, 0.029, 0.0105, s * 0.196, 0.838, 0.046, 5, 5), PART.skin, [hand]);
    }

    // ---------- pernas ----------
    const legK = o.female ? 1.04 : o.child ? 0.86 : 1;
    const hemY = { shorts: 0.6, bermuda: 0.485, pants: 0.075, trunks: 0.7, leggings: 0.16, rash: 0.13 }[o.bottom];
    for (const s of [1, -1]) {
        const [thigh, shin, foot] = s > 0 ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
        const leg = [
            [0.9, 0.084, 0.082, 0, [B.hips, 0.6, thigh]], [0.84, 0.087, 0.081, 0, [thigh, 0.8, B.hips]], [0.75, 0.09, 0.075, 0.003, [thigh]],
            [0.64, 0.093, 0.063, 0.004, [thigh]], [0.555, 0.095, 0.053, 0.004, [thigh, 0.75, shin]], [0.505, 0.095, 0.051, 0.008, [thigh, 0.5, shin]],
            [0.455, 0.095, 0.048, 0.002, [shin, 0.8, thigh]], [0.385, 0.096, 0.054, -0.012, [shin]], [0.31, 0.096, 0.049, -0.011, [shin]],
            [0.2, 0.095, 0.036, -0.006, [shin]], [0.12, 0.095, 0.0315, -0.006, [shin, 0.8, foot]], [0.07, 0.095, 0.034, -0.008, [foot]]
        ];
        const rings = leg.filter((_, i) => lod < 2 || i % 2 === 0 || i === 11).filter(([y]) => hemY === undefined || y < hemY + 0.07)
            .map(([y, x, r, z, w]) => ({ y, x: s * x, z, r: r * legK, w, light: y > 0.8 ? 0.78 : y < 0.1 ? 0.88 : 1 }));
        if (rings.length > 1) b.loft(rings, b.segL, PART.skin, { end: true });
        if (hemY !== undefined) {
            const snug = o.bottom === 'leggings' || o.bottom === 'rash';
            const pants = o.bottom === 'pants';
            const cloth = leg.filter(([y]) => y > hemY + 0.03);
            const lastR = leg.find(([y]) => y <= hemY + 0.03) || leg[11];
            cloth.push([hemY, lastR[1], pants ? 0.055 : lastR[2], lastR[3], hemY > 0.5 ? [thigh] : lastR[4]]);
            const cut = cloth.map(([y, x, r, z, w], i) => {
                const t = i / (cloth.length - 1);
                const ease = snug ? 0.004 : pants ? 0.011 + 0.006 * Math.sin(y * 30) : 0.008 + 0.02 * t;
                return { y, x: s * (x + (snug ? 0 : 0.004)), z, r: Math.max(r * legK + ease, snug || pants ? 0 : 0.082 * legK), w, light: y > 0.8 ? 0.84 : 0.98 };
            });
            const e = cut[cut.length - 1];
            cut.push({ ...e, y: e.y + 0.014, r: e.r * 0.72, light: 0.26 });
            b.loft(cut, b.segL, PART.bottom);
        }

        // pé e calçado
        const flat = o.shoes !== 'sneaker';
        const F = flat
            ? [[-0.072, 0.024, 0.022, 0.03], [-0.045, 0.034, 0.04, 0.043], [0, 0.036, 0.046, 0.047], [0.055, 0.041, 0.032, 0.034], [0.11, 0.046, 0.02, 0.023], [0.15, 0.043, 0.013, 0.017], [0.176, 0.026, 0.009, 0.013]]
            : [[-0.082, 0.03, 0.03, 0.042], [-0.055, 0.041, 0.05, 0.053], [0, 0.043, 0.054, 0.058], [0.055, 0.047, 0.041, 0.046], [0.115, 0.05, 0.029, 0.034], [0.162, 0.044, 0.022, 0.027], [0.19, 0.027, 0.014, 0.022]];
        const lift = o.shoes === 'flip' ? 0.012 : 0.0;
        b.loft(F.filter((_, i) => lod < 2 || i % 2 === 0).map(([z, rx, ry, y]) => ({ x: s * 0.097, y: y + lift, z, rx, rf: ry, w: [foot] })),
            lod === 2 ? 5 : 8, flat ? PART.skin : PART.shoe, { start: true, end: true, along: 'z', floor: 0.003 + lift });
        if (o.shoes !== 'bare') {
            const sole = new THREE.CylinderGeometry(1, 1, 1, lod === 2 ? 6 : 12).scale(0.05, o.shoes === 'flip' ? 0.013 : 0.022, 0.143).translate(s * 0.097, o.shoes === 'flip' ? 0.007 : 0.011, 0.053);
            b.rigid(sole, o.shoes === 'flip' ? PART.shoe : PART.white, [foot], 0.95);
            if (o.shoes === 'flip' && lod < 2) for (const t of [1, -1]) b.rigid(cord([[s * 0.097 + t * 0.04, 0.025, 0.03], [s * 0.097 + t * 0.026, 0.062, 0.075], [s * 0.097, 0.044, 0.128]], 0.004, 4), PART.shoe, [foot]);
            if (o.shoes === 'sneaker' && lod < 2) b.loft([{ x: s * 0.095, y: 0.115, z: -0.006, r: 0.036, w: [foot, 0.6, shin], light: 1 }, { x: s * 0.095, y: 0.075, z: -0.004, r: 0.043, w: [foot], light: 0.9 }], 8, PART.white);
        }
    }

    // ---------- cós, sunga, biquíni ----------
    if (hemY !== undefined) {
        const infl = o.bottom === 'leggings' || o.bottom === 'rash' ? 0.005 : loose ? 0.008 : 0.011;
        const rings = [0.83, 0.87, 0.92, ...(loose && !o.crop && o.top !== 'dress' ? [0.95] : [0.98, 0.995])].map((y) => {
            const r = at(y);
            return { ...r, rx: r.rx + infl, rf: r.rf + infl, rb: r.rb + infl, n: N, w: [B.hips], light: y < 0.88 ? 0.72 : 1 };
        });
        b.loft(rings, b.segT, PART.bottom, { start: true });
        const top = rings[rings.length - 1];
        b.loft([{ ...top, y: top.y - 0.028, rx: top.rx + 0.003, rf: top.rf + 0.003, rb: top.rb + 0.003, light: 1.1 }, { ...top, y: top.y + 0.002, light: 0.8 }], b.segT, PART.bottom);
    } else if (o.bottom === 'briefs') {
        const rings = [0.828, 0.865, 0.9, 0.945].map((y) => {
            const r = at(y);
            return { ...r, rx: r.rx + 0.005, rf: r.rf + 0.005, rb: r.rb + 0.005, n: N, w: [B.hips], light: y < 0.87 ? 0.8 : 1 };
        });
        b.loft(rings, b.segT, PART.bottom, { start: true });
    }

    // ---------- saia, vestido e canga ----------
    if (o.bottom === 'skirt' || o.bottom === 'sarong') {
        const len = o.bottom === 'sarong' ? 0.42 : 0.55;
        const flare = o.bottom === 'sarong' ? 0.045 : 0.1;
        const rings = [];
        const n = lod === 2 ? 3 : 7;
        const sway = (x, y) => {
            const t = clamp((0.94 - y) / 0.4, 0, 1);
            const side = clamp(Math.abs(x) / 0.12, 0, 1);
            return [B.hips, 1 - 0.62 * t * (0.35 + 0.65 * side), x > 0 ? B.thighL : B.thighR];
        };
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const y = lerp(o.bottom === 'sarong' ? 0.965 : 1.0, len, t);
            const r = at(Math.max(0.92, y));
            const add = 0.012 + flare * Math.pow(t, 1.2);
            rings.push({
                y, z: r.z * (1 - t), rx: r.rx + add, rf: r.rf + add * 0.9, rb: r.rb + add * 0.7, n: 2.1, w: sway,
                light: (c, s) => 0.93 + 0.12 * Math.sin(Math.atan2(s, c) * 9 + t * 2) * t, dip: o.bottom === 'sarong' ? (c) => -0.05 * t * c : undefined
            });
        }
        const e = rings[n];
        rings.push({ ...e, y: e.y + 0.02, rx: e.rx * 0.8, rf: e.rf * 0.8, rb: e.rb * 0.8, light: 0.24 });
        b.loft(rings, b.segT, o.top === 'dress' ? PART.top : PART.bottom);
    }

    // ---------- acessórios ----------
    if (o.bag === 'tote' && lod < 2) {
        const w = [B.hips, 0.5, B.spine];
        b.loft([
            { x: -0.225, y: 0.72, rx: 0.045, rf: 0.14, n: 3.4, w, light: 0.8 }, { x: -0.235, y: 0.76, rx: 0.062, rf: 0.155, n: 3.4, w },
            { x: -0.235, y: 0.92, rx: 0.05, rf: 0.15, n: 3.4, w }, { x: -0.23, y: 1.0, rx: 0.03, rf: 0.145, n: 3.4, w, light: 1.05 }
        ], 10, PART.hat, { start: true, end: true });
        for (const z of [0.07, -0.07]) b.rigid(cord([[-0.23, 0.99, z], [-0.21, 1.2, z * 0.7], [-0.14, 1.455, z * 0.3], [-0.12, 1.47, 0]], 0.0065, 8), PART.hat, [B.chest, 0.6, B.spine], 0.8);
    } else if (o.bag === 'pack' && lod < 2) {
        b.rigid(ball(0.135, 0.19, 0.075, 0, 1.24, -0.155, 12, 9), PART.hat, [B.chest]);
        b.rigid(ball(0.1, 0.085, 0.05, 0, 1.15, -0.21, 10, 6), PART.hat, [B.chest], 0.8);
        for (const s of [1, -1]) b.rigid(cord([[s * 0.1, 1.38, -0.11], [s * 0.115, 1.462, -0.01], [s * 0.125, 1.4, 0.098], [s * 0.145, 1.25, 0.09], [s * 0.14, 1.14, -0.08]], 0.014, 10), PART.ink, [B.chest]);
    }
    head(b, o);
    return b.build();
}
