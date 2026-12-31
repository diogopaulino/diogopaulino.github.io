/**
 * Cabelo, boné, chapéu, óculos escuros e tatuagem da multidão.
 *
 * CABELO E ACESSÓRIOS: malhas instanciadas no osso da cabeça, só até `REACH` m. Medidas no
 * repouso do modelo de referência (h5): crânio em (0; 1,695; 0,047) com semieixos de
 * 9,2 × 10,8 × 10,6 cm e olhos em (1,682; 0,119). Os outros modelos entram pela diferença dos olhos.
 *
 *   casca(θ, s)  θ = 0 na testa. O fio nasce no topo e desce s metros: primeiro sobre o crânio,
 *                depois solto, até a ponta ponta(θ) de cada corte. Mechas = seno em θ, no relevo e na cor.
 *
 * Só quem tem cabelo rente no modelo recebe peruca (h1, h2, h5, h6 e m5); os demais já vêm prontos.
 *
 * TATUAGEM: um atlas de 8 × 2 desenhos feito em canvas; o shader (corpo.js) o enrola no braço e
 * na panturrilha ou o assenta no peito e nas costas, sempre só sobre a pele.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const REACH = 42;
const TOP = 1.803, CY = 1.695, CZ = 0.047, RX = 0.092, RY = 0.108, RZ = 0.106;
const HEAD = [0, 1.55, 0.012];
const EYES = [1.6824, 0.1191];
export const SHAVEN = ['h1', 'h2', 'h5', 'h6', 'm5'];

const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wave = (x, y, z) => Math.sin(x * 1.7 + 4 * Math.sin(y * 0.9)) * Math.sin(y * 1.3 + 3 * Math.sin(z * 1.1)) * Math.sin(z * 1.5 + 2 * Math.sin(x));

/** tip(θ): altura da ponta · th: volume · curl: relevo dos cachos · lock: mechas na volta */
function shell({ tip, th = 0.012, curl = 0, freq = 90, lock = 46, flare = 0.12, U = 44, V = 20 }) {
    const pos = [], col = [], idx = [];
    for (let i = 0; i <= U; i++) {
        const a = (i / U) * Math.PI * 2, back = Math.abs(a > Math.PI ? 2 * Math.PI - a : a);
        const end = tip(back);
        const len = end > CY ? RY * Math.acos((end - CY) / RY) : RY * Math.PI / 2 + CY - end;
        for (let j = 0; j <= V; j++) {
            const v = j / V, s = v * len, polar = Math.min(s / RY, Math.PI / 2);
            const drop = Math.max(0, s - RY * Math.PI / 2);
            const swirl = a + 0.05 * Math.sin(v * 7 + a * 3);
            const ridge = Math.sin(swirl * lock + Math.sin(v * 5 + a * 2) * 1.5);
            // some na linha do cabelo, engrossa atrás e afina na ponta solta
            const edge = back < 1.15 ? Math.sqrt(Math.max(0, 1 - v ** 6)) : 1 - 0.55 * ramp(0.86, 1, v);
            const thick = th * (0.35 + 0.65 * ramp(0, 0.35, v)) * edge + 0.002;
            const r = Math.sin(polar), y = CY + (RY + thick) * Math.cos(polar) - drop;
            const out = 1 + flare * drop / 0.3;
            let x = Math.sin(a) * (RX + thick + ridge * 0.0024 * edge) * r * out;
            let z = CZ + Math.cos(a) * (RZ + thick + ridge * 0.0024 * edge) * r * out;
            // solto nas costas, acompanha a nuca e o ombro
            z -= Math.max(0, -Math.cos(a)) * drop * 0.16;
            let yy = y;
            const n = curl ? wave(x * freq, y * freq, z * freq) : 0;
            if (curl) {
                x += Math.sin(a) * n * curl * edge;
                z += Math.cos(a) * n * curl * edge;
                yy += n * curl * 0.5 * edge;
            }
            pos.push(x, yy, z);
            const shade = (curl ? 0.62 + 0.5 * Math.max(0, n + 0.35) : 0.7 + 0.24 * ridge) * (0.82 + 0.34 * v);
            col.push(shade, shade * (0.98 - 0.02 * v), shade * (0.96 - 0.04 * v));
            if (i < U && j < V) {
                const o = i * (V + 1) + j;
                idx.push(o, o + 1, o + V + 1, o + 1, o + V + 2, o + V + 1);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}
const plain = (g, c = [1, 1, 1]) => {
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3));
    return g;
};
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, c, w = 14, h = 10) => plain(new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z), c);
function strand(points, r, taper, beads = 0) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const n = points.length * 4, g = plain(new THREE.TubeGeometry(curve, n, r, 7));
    const { position, color } = g.attributes;
    for (let i = 0; i <= n; i++) {
        const c = curve.getPoint(i / n), k = (1 - taper * (i / n) ** 2) * (1 + beads * Math.sin(i * 2.4));
        for (let j = 0; j <= 7; j++) {
            const q = i * 8 + j, s = 0.76 + 0.24 * Math.sin(j * 2.7 + i * (beads ? 2.4 : 0.3));
            position.setXYZ(q, c.x + (position.getX(q) - c.x) * k, c.y + (position.getY(q) - c.y) * k, c.z + (position.getZ(q) - c.z) * k);
            color.setXYZ(q, s, s * 0.98, s * 0.95);
        }
    }
    g.computeVertexNormals();
    return g;
}
const join = (list) => {
    const g = list.length > 1 ? mergeGeometries(list) : list[0];
    return g.translate(-HEAD[0], -HEAD[1], -HEAD[2]);
};
const hairline = (back, side) => 1.762 - 0.012 * Math.sin(back * 2) - ramp(0.75, 1.25, back) * (1.762 - side);

const BUILD = {
    liso: () => join([shell({ tip: (b) => hairline(b, 1.66) - ramp(1.15, 1.75, b) * 0.33, th: 0.013, lock: 58 })]),
    ondulado: () => join([shell({ tip: (b) => hairline(b, 1.62) - ramp(1.1, 1.8, b) * 0.24, th: 0.022, curl: 0.009, freq: 62, lock: 30, V: 26, U: 52 })]),
    cacheado: () => join([shell({ tip: (b) => hairline(b, 1.6) - ramp(1.05, 1.7, b) * 0.15, th: 0.05, curl: 0.017, freq: 105, V: 28, U: 60 })]),
    black: () => join([shell({ tip: (b) => hairline(b, 1.61), th: 0.07, curl: 0.009, freq: 190, V: 28, U: 60 })]),
    crespo: () => join([shell({ tip: (b) => hairline(b, 1.665), th: 0.024, curl: 0.006, freq: 210, V: 22, U: 52 })]),
    surfista: () => join([shell({ tip: (b) => hairline(b, 1.65) - ramp(1.2, 2.2, b) * (0.075 + 0.02 * Math.sin(b * 23)), th: 0.015, curl: 0.007, freq: 58, lock: 40, flare: 0.3, V: 24 })]),
    coque: () => join([shell({ tip: (b) => hairline(b, 1.655), th: 0.006, lock: 64 }), ball(0.043, 0, 1.798, -0.035, 1.1, 0.95, 1, [0.92, 0.9, 0.88]), ball(0.03, 0.016, 1.812, -0.052, 1, 0.8, 1, [0.76, 0.74, 0.72])]),
    rabo: () => join([shell({ tip: (b) => hairline(b, 1.65), th: 0.007, lock: 64 }), ball(0.018, 0, 1.752, -0.066, 1, 1, 1, [0.2, 0.2, 0.22]),
        strand([[0, 1.752, -0.062], [0, 1.748, -0.108], [0.004, 1.66, -0.132], [-0.006, 1.54, -0.122], [0.004, 1.42, -0.128]], 0.026, 0.72)]),
    trancas: () => {
        const list = [shell({ tip: (b) => hairline(b, 1.645), th: 0.007, lock: 26 })];
        for (let i = 0; i < 24; i++) {
            const a = 1.35 + (i / 23) * (2 * Math.PI - 2.7), sx = Math.sin(a), cz = Math.cos(a), sway = (i % 3 - 1) * 0.008;
            list.push(strand([[sx * 0.088, 1.72, CZ + cz * 0.1], [sx * 0.104, 1.62, CZ + cz * 0.12], [sx * 0.112 + sway, 1.5, CZ + cz * 0.142], [sx * 0.116 + sway, 1.36 + (i % 4) * 0.012, CZ + cz * 0.162]], 0.0085, 0.35, 0.14));
        }
        return join(list);
    },
    bone: () => {
        const crown = shell({ tip: (b) => 1.742 - ramp(1.2, 2.6, b) * 0.034, th: 0.024, lock: 6, curl: 0, U: 30, V: 10 });
        const { color } = crown.attributes;
        for (let i = 0; i < color.count; i++) color.setXYZ(i, 1, 1, 1);
        const brim = plain(new THREE.CylinderGeometry(0.1, 0.1, 0.006, 20, 1, false, -1.05, 2.1).scale(0.92, 1, 1.12), [0.86, 0.86, 0.86]);
        const { position } = brim.attributes;
        for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i), 1.742 - (position.getX(i) / 0.1) ** 2 * 0.016 - Math.max(0, position.getZ(i)) * 0.14 + position.getY(i), position.getZ(i) + CZ + 0.082);
        brim.computeVertexNormals();
        return join([crown, brim, ball(0.008, 0, TOP + 0.013, CZ, 1, 0.6, 1, [0.8, 0.8, 0.8], 8, 6)]);
    },
    palha: () => {
        const crown = shell({ tip: () => 1.735, th: 0.02, lock: 0, U: 30, V: 10 });
        const c = crown.attributes.color, p = crown.attributes.position;
        for (let i = 0; i < c.count; i++) { const k = 0.86 + 0.14 * Math.sin(p.getY(i) * 900); c.setXYZ(i, k, k, k); }
        const brim = plain(new THREE.RingGeometry(0.09, 0.205, 34, 7).rotateX(-Math.PI / 2));
        const q = brim.attributes.position, d = brim.attributes.color;
        for (let i = 0; i < q.count; i++) {
            const x = q.getX(i), z = q.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z), k = 0.84 + 0.16 * Math.sin(r * 700);
            q.setXYZ(i, x, 1.74 - (r - 0.09) * 0.2 + 0.012 * Math.sin(a * 2 + 0.6) * ramp(0.09, 0.2, r), z * 1.05 + CZ);
            d.setXYZ(i, k, k, k);
        }
        brim.computeVertexNormals();
        const band = plain(new THREE.CylinderGeometry(0.113, 0.115, 0.024, 30, 1, true).scale(0.98, 1, 1.12).translate(0, 1.752, CZ), [0.16, 0.12, 0.1]);
        return join([crown, brim, band]);
    },
    /** Boné de aba para trás. */
    tras: () => BUILD.bone().translate(HEAD[0], HEAD[1], HEAD[2]).translate(0, 0, -CZ).rotateY(Math.PI).rotateX(0.12).translate(0, -0.004, CZ - 0.002).translate(-HEAD[0], -HEAD[1], -HEAD[2]),
    viseira: () => {
        const band = plain(new THREE.CylinderGeometry(0.1, 0.103, 0.036, 30, 1, true).scale(0.99, 1, 1.13).translate(0, 1.752, CZ), [0.92, 0.92, 0.92]);
        const cap = BUILD.bone().translate(HEAD[0], HEAD[1], HEAD[2]);
        // só a aba do boné: os vértices abaixo da linha da testa e à frente dela
        const { position, color } = cap.attributes, keep = [], src = cap.index.array;
        for (let i = 0; i < src.length; i += 3) if ([0, 1, 2].every((k) => position.getZ(src[i + k]) > CZ + 0.078 && color.getX(src[i + k]) < 0.9)) keep.push(src[i], src[i + 1], src[i + 2]);
        cap.setIndex(keep);
        return join([band, cap]);
    },
    /** Chapéu de pescador, de pano, com a aba caída. */
    balde: () => {
        const crown = shell({ tip: () => 1.75, th: 0.022, lock: 0, U: 30, V: 9 });
        crown.attributes.color.array.fill(1);
        const brim = plain(new THREE.CylinderGeometry(0.108, 0.158, 0.052, 34, 3, true).scale(0.97, 1, 1.1).translate(0, 1.727, CZ), [0.9, 0.9, 0.9]);
        const c = brim.attributes.color, p = brim.attributes.position;
        for (let i = 0; i < c.count; i++) { const k = 0.86 + 0.12 * Math.sin(p.getY(i) * 620); c.setXYZ(i, k, k, k); }
        return join([crown, brim]);
    },
    /** Bandana ou faixa de treino. */
    faixa: () => join([plain(new THREE.CylinderGeometry(0.0985, 0.1015, 0.03, 30, 1, true).rotateX(-0.12).scale(0.98, 1, 1.12).translate(0, 1.745, CZ), [0.95, 0.95, 0.95])]),
    redondo: () => {
        const list = [], M = [0.62, 0.5, 0.24];
        for (const s of [-1, 1]) {
            list.push(ball(0.023, s * 0.033, 1.681, 0.139, 1, 1, 0.3, [0.05, 0.045, 0.05]), plain(new THREE.TorusGeometry(0.0232, 0.0018, 6, 22), M).translate(s * 0.033, 1.681, 0.1425));
            list.push(plain(new THREE.BoxGeometry(0.003, 0.004, 0.1), M).rotateY(s * -0.12).translate(s * 0.08, 1.689, 0.086), plain(new THREE.BoxGeometry(0.026, 0.004, 0.004), M).rotateY(s * 0.55).translate(s * 0.068, 1.689, 0.136));
        }
        list.push(plain(new THREE.BoxGeometry(0.02, 0.003, 0.004), M).translate(0, 1.686, 0.15));
        return join(list.map((g) => (g.index ? g.toNonIndexed() : g)));
    },
    /** Esportivo espelhado: lente curva da cor da instância, armação só em cima. */
    esporte: () => {
        const list = [], K = [0.05, 0.05, 0.06];
        for (const s of [-1, 1]) list.push(ball(0.031, s * 0.0345, 1.68, 0.1365, 1.14, 0.6, 0.42, [1, 1, 1]).rotateZ(0), ball(0.0325, s * 0.035, 1.6875, 0.1335, 1.14, 0.44, 0.42, K),
            plain(new THREE.BoxGeometry(0.004, 0.009, 0.1), K).rotateY(s * -0.13).translate(s * 0.08, 1.69, 0.08));
        list.push(plain(new THREE.BoxGeometry(0.018, 0.007, 0.006), K).translate(0, 1.688, 0.15));
        return join(list.map((g) => (g.index ? g.toNonIndexed() : g)));
    },
    /** Óculos de grau: só o aro. */
    grau: () => {
        const list = [], K = [0.06, 0.05, 0.05];
        for (const s of [-1, 1]) list.push(plain(new THREE.TorusGeometry(0.0225, 0.0021, 6, 22).scale(1.12, 0.86, 1), K).translate(s * 0.034, 1.681, 0.1445),
            plain(new THREE.BoxGeometry(0.004, 0.006, 0.105), K).rotateY(s * -0.12).translate(s * 0.082, 1.689, 0.084), plain(new THREE.BoxGeometry(0.024, 0.005, 0.005), K).rotateY(s * 0.5).translate(s * 0.07, 1.689, 0.136));
        list.push(plain(new THREE.BoxGeometry(0.018, 0.004, 0.005), K).translate(0, 1.686, 0.15));
        return join(list.map((g) => (g.index ? g.toNonIndexed() : g)));
    },
    oculos: () => {
        const list = [];
        for (const s of [-1, 1]) {
            list.push(ball(0.027, s * 0.034, 1.681, 0.139, 1.08, 0.86, 0.34, [0.03, 0.035, 0.045], 14, 8));
            const arm = plain(new THREE.BoxGeometry(0.004, 0.007, 0.105), [0.05, 0.05, 0.06]);
            list.push(arm.rotateY(s * -0.12).translate(s * 0.082, 1.69, 0.084), plain(new THREE.BoxGeometry(0.024, 0.006, 0.006), [0.05, 0.05, 0.06]).rotateY(s * 0.5).translate(s * 0.07, 1.69, 0.135));
        }
        list.push(plain(new THREE.BoxGeometry(0.02, 0.005, 0.006), [0.05, 0.05, 0.06]).translate(0, 1.688, 0.152));
        return join(list.map((g) => (g.index ? g.toNonIndexed() : g)));
    }
};

const hex = (n) => new THREE.Color(n);
export const HAIR = { preto: hex(0x17120f), escuro: hex(0x2b1b13), castanho: hex(0x4a2e1c), claro: hex(0x8a6238), loiro: hex(0xc39a5a), nevou: hex(0xe6ddc4), ruivo: hex(0x7c3218), grisalho: hex(0x9b9893), rosa: hex(0xb8437a) };
const CLOTH = [0x15171c, 0xf1efe8, 0x1c3f8f, 0xb3222c, 0x2f6b45, 0xd9b23a, 0x6b6f75, 0xf1efe8].map(hex);
const MIRROR = [0x2a6fd0, 0xd8742a, 0x2c2f36, 0x3fae7a, 0xb03a6a, 0x8d9aa8].map(hex);
const EYEWEAR = ['oculos', 'redondo', 'esporte', 'grau'];
const STRAW = [0xd8bd83, 0xe9dcb8, 0x8f6a42].map(hex);

/** Sorteia cabelo, chapéu e óculos. `r(salt)` é o dado de corpo.js; grava em `out`. */
export function styleOf(out, r, info, place, woman, child) {
    out.style = out.hat = null;
    out.shades = null;
    const sport = place === 'treino', sun = sport ? 0.95 : place === 'areia' ? 1 : place === 'calcada' || place === 'responsavel' ? 0.9 : 0.55;
    if (!child && place !== 'agua' && place !== 'ducha') {
        const g = r(36), kind = r(37);
        if (g < 0.4 * sun) out.shades = sport ? (kind < 0.75 ? 'esporte' : 'oculos') : kind < 0.55 ? 'oculos' : kind < 0.78 ? 'redondo' : 'esporte';
        else if (g > (out.old ? 0.62 : 0.88)) out.shades = 'grau';
        out.lens = MIRROR[Math.floor(r(38) * MIRROR.length)];
    }
    out.hairMode = 0;
    out.hairColor = null;
    if (!SHAVEN.includes(info.id)) return;
    const wet = place === 'agua' || place === 'ducha', dark = out.skin > 0.55 ? 1 : out.skin > 0.2 ? 0.5 : 0;
    const p = r(30), c = r(31);
    const tone = out.old ? (c < 0.72 ? HAIR.grisalho : c < 0.86 ? HAIR.nevou : HAIR.castanho)
        : c < 0.34 + dark * 0.4 ? HAIR.preto : c < 0.62 + dark * 0.2 ? HAIR.escuro : c < 0.8 ? HAIR.castanho : c < 0.9 ? HAIR.claro : c < 0.97 ? HAIR.loiro : c < 0.99 || !woman ? HAIR.ruivo : HAIR.rosa;
    if (woman) {
        const curly = 0.2 + dark * 0.34;
        out.style = p < curly ? (r(32) < 0.3 + dark * 0.3 ? 'black' : 'cacheado') : p < curly + 0.16 ? 'ondulado' : p < curly + 0.3 ? 'coque' : p < curly + 0.42 ? 'rabo' : p < curly + 0.42 + dark * 0.14 ? 'trancas' : 'liso';
        if (out.old && r(33) < 0.55) out.style = 'crespo';
    } else if (!child) {
        const bald = out.old ? 0.36 : 0.15;
        if (p < bald) out.hairMode = 2;
        else if (p < bald + 0.1 + dark * 0.18) out.style = 'crespo';
        else if (p < bald + 0.13 + dark * 0.24) out.style = 'black';
        else if (p < bald + 0.2 + dark * 0.3) out.style = out.old ? null : dark ? 'trancas' : 'surfista';
        else if (p < bald + 0.27 + dark * 0.3) out.style = out.old ? null : 'cacheado';
    }
    out.hairColor = tone;
    if (out.style) out.hairMode = 2;                        // por baixo da peruca, a cabeça lisa
    else if (!out.hairMode && !out.old) out.hairMode = 1;   // o cabelo do modelo, tingido
    if (wet) return;
    const h = r(34), kind = r(39), big = ['black', 'cacheado'].includes(out.style);
    if (woman) { if (h < (sport ? 0.4 : 0.26) * sun) out.hat = sport ? (kind < 0.6 && !big ? 'viseira' : 'faixa') : big || out.style === 'coque' ? (kind < 0.5 ? 'faixa' : null) : kind < 0.5 ? 'palha' : kind < 0.7 ? 'balde' : kind < 0.87 ? 'viseira' : 'bone'; }
    else if (h < (out.old ? 0.46 : 0.42) * sun) out.hat = big ? 'faixa' : sport ? (kind < 0.6 ? 'bone' : kind < 0.85 ? 'viseira' : 'faixa') : out.old ? (kind < 0.42 ? 'palha' : kind < 0.62 ? 'balde' : 'bone') : kind < 0.55 ? 'bone' : kind < 0.75 ? 'tras' : kind < 0.9 ? 'balde' : 'palha';
    out.hatColor = out.hat === 'palha' ? STRAW[Math.floor(r(35) * 3)] : CLOTH[Math.floor(r(35) * CLOTH.length)];
    if (['bone', 'tras', 'balde'].includes(out.hat) && out.style === 'crespo') out.style = null;
}

/** Desenhos do atlas: linha 0 fecha o braço em volta; linha 1 são peças soltas. */
export const SLEEVES = 5, PIECES = 8;
export function tattooAtlas() {
    const C = 160, canvas = document.createElement('canvas');
    canvas.width = C * 8;
    canvas.height = C * 2;
    const g = canvas.getContext('2d');
    g.lineCap = g.lineJoin = 'round';
    const cell = (i, row, draw) => {
        g.save();
        g.beginPath();
        g.rect(i * C, row * C, C, C);
        g.clip();
        g.translate(i * C + C / 2, row * C + C / 2);
        g.strokeStyle = g.fillStyle = '#fff';
        g.lineWidth = 3;
        draw();
        g.restore();
    };
    const petal = (x, y, r, n, turn = 0) => {
        for (let k = 0; k < n; k++) {
            g.save();
            g.translate(x, y);
            g.rotate(turn + (k * Math.PI * 2) / n);
            g.beginPath();
            g.ellipse(0, -r * 0.62, r * 0.32, r * 0.46, 0, 0, 7);
            g.stroke();
            g.beginPath(); g.moveTo(0, -r * 0.24); g.lineTo(0, -r * 0.8); g.globalAlpha = 0.5; g.stroke();
            g.restore();
        }
        g.beginPath(); g.arc(x, y, r * 0.2, 0, 7); g.fill();
    };
    const leaf = (x, y, r, turn) => {
        g.save(); g.translate(x, y); g.rotate(turn);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.45, -r * 0.5, 0, -r); g.quadraticCurveTo(-r * 0.45, -r * 0.5, 0, 0);
        g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1; g.stroke(); g.restore();
    };
    const write = (text, size, font = 'cursive') => { g.font = `italic 700 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0, C - 14); };
    // --- fechamentos de braço ---
    cell(0, 0, () => { petal(-34, -30, 40, 6); petal(44, 34, 38, 5, 0.4); petal(-44, 58, 26, 5); for (let k = 0; k < 9; k++) leaf(-70 + (k * 53) % 150, -66 + (k * 37) % 140, 30, k * 1.3); });
    cell(1, 0, () => { for (let r = 0; r < 5; r++) for (let q = -4; q < 5; q++) { g.lineWidth = 3.4; for (const s of [18, 12, 6]) { g.beginPath(); g.arc(q * 36 + (r % 2) * 18, r * 34 - 58, s, Math.PI, 0); g.stroke(); } } });
    cell(2, 0, () => { g.lineWidth = 9; for (const y of [-60, -44, 50]) { g.beginPath(); g.moveTo(-90, y); g.lineTo(90, y); g.stroke(); } for (let k = -5; k < 6; k++) { g.beginPath(); g.moveTo(k * 32 - 16, -26); g.lineTo(k * 32, 28); g.lineTo(k * 32 + 16, -26); g.closePath(); g.fill(); } });
    cell(3, 0, () => { g.lineWidth = 2.4; for (const [x, y, r] of [[-40, -36, 36], [40, 36, 38], [44, -52, 20], [-50, 50, 22]]) { for (const n of [8, 16]) for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); } for (const q of [0.3, 0.62, 1]) { g.beginPath(); g.arc(x, y, r * q, 0, 7); g.stroke(); } } });
    cell(4, 0, () => { g.globalAlpha = 0.86; for (let k = 0; k < 5; k++) { g.beginPath(); const y = -70 + k * 34; g.moveTo(-90, y); for (let x = -90; x <= 90; x += 6) g.lineTo(x, y + Math.sin(x * 0.07 + k * 2) * 11); for (let x = 90; x >= -90; x -= 6) g.lineTo(x, y + 9 + Math.sin(x * 0.07 + k * 2 + 0.7) * 9); g.fill(); } });
    // --- peças ---
    cell(0, 1, () => { g.lineWidth = 9; g.beginPath(); g.arc(0, -52, 11, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -40); g.lineTo(0, 56); g.moveTo(-26, -20); g.lineTo(26, -20); g.stroke(); g.beginPath(); g.arc(0, 8, 48, 0.35, Math.PI - 0.35); g.stroke(); });
    cell(1, 1, () => { petal(0, -8, 46, 7); petal(0, -8, 27, 5, 0.5); leaf(-14, 24, 48, -2.3); leaf(14, 24, 48, 2.3); });
    cell(2, 1, () => { g.lineWidth = 5; g.beginPath(); g.arc(0, -8, 30, Math.PI, 0); g.stroke(); for (let k = 0; k < 7; k++) { const a = Math.PI + (k + 0.5) * Math.PI / 7; g.beginPath(); g.moveTo(Math.cos(a) * 38, -8 + Math.sin(a) * 38); g.lineTo(Math.cos(a) * 56, -8 + Math.sin(a) * 56); g.stroke(); } for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = -58; x <= 58; x += 4) g.lineTo(x, 10 + k * 17 + Math.sin(x * 0.11 + k) * 6); g.stroke(); } });
    cell(3, 1, () => write('Santos', 50, 'Georgia, serif'));
    cell(4, 1, () => { g.lineWidth = 4; for (const [x, y, s] of [[-34, -28, 24], [6, -44, 16], [30, -6, 22], [-10, 22, 14], [44, 38, 12]]) { g.beginPath(); g.moveTo(x - s, y - s * 0.3); g.quadraticCurveTo(x - s * 0.4, y - s * 0.7, x, y); g.quadraticCurveTo(x + s * 0.4, y - s * 0.7, x + s, y - s * 0.3); g.stroke(); } });
    cell(5, 1, () => { for (let k = 0; k < 8; k++) { g.save(); g.rotate((k * Math.PI) / 4); g.beginPath(); g.moveTo(0, k % 2 ? -34 : -62); g.lineTo(9, -9); g.lineTo(-9, -9); g.closePath(); k % 2 ? g.stroke() : g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 40, 0, 7); g.stroke(); });
    cell(6, 1, () => { g.lineWidth = 5; g.beginPath(); g.moveTo(0, 46); g.bezierCurveTo(-78, -8, -40, -62, 0, -28); g.bezierCurveTo(40, -62, 78, -8, 0, 46); g.stroke(); g.globalAlpha = 0.3; g.fill(); g.globalAlpha = 1; g.translate(0, 2); write('mãe', 30); });
    cell(7, 1, () => { g.lineWidth = 5; for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(s * 7, -30 + k * 4); g.quadraticCurveTo(s * (38 + k * 5), -56 + k * 9, s * (74 - k * 6), -22 + k * 12); g.stroke(); } g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 44); g.moveTo(-15, -16); g.lineTo(15, -16); g.stroke(); });
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 4;
    return texture;
}

/** Desenhos de cada um: x braço esquerdo, y direito, z tronco, w panturrilha. 1–5 fechamento, 6–13 peça. */
export function inkOf(out, r, child) {
    out.ink ||= [0, 0, 0, 0];
    out.ink.fill(0);
    if (child || r(40) > (out.old ? 0.1 : 0.42)) return;
    const piece = (s) => SLEEVES + 1 + Math.floor(r(s) * PIECES), sleeve = (s) => 1 + Math.floor(r(s) * SLEEVES);
    const how = r(41);
    if (how < 0.3) out.ink[r(42) < 0.5 ? 0 : 1] = sleeve(43);
    else if (how < 0.38) { out.ink[0] = sleeve(43); out.ink[1] = sleeve(44); }
    else if (how < 0.8) out.ink[r(42) < 0.5 ? 0 : 1] = piece(43);
    if (r(45) < 0.36 || how >= 0.8) out.ink[2] = piece(46) * (r(47) < 0.5 ? 1 : -1);        // positivo no peito, negativo nas costas
    if (r(48) < 0.3) out.ink[3] = r(49) < 0.4 ? sleeve(50) : piece(50);
}

const WHITE = new THREE.Color(1, 1, 1);
/** Perucas, chapéus e óculos, uma malha por modelo, ligadas à cabeça de cada pessoa desenhada. */
export class Adornos {
    constructor(crowd, low) {
        this.reach = low ? 24 : REACH;
        this.head = crowd.joints.find((j) => j.bone.name === 'head').world;
        this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
        this.lens = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.2 });
        this.root = new THREE.Group();
        this.root.name = 'adornos';
        this.sets = new Map();
        this.max = low ? 24 : 64;
        this.offset = new THREE.Matrix4();
        this.m = new THREE.Matrix4();
    }

    set(name) {
        let mesh = this.sets.get(name);
        if (mesh) return mesh;
        mesh = new THREE.InstancedMesh(BUILD[name](), EYEWEAR.includes(name) ? this.lens : this.material, this.max);
        mesh.name = name;
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3).fill(1), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = !EYEWEAR.includes(name);
        mesh.receiveShadow = true;
        mesh.count = 0;
        this.root.add(mesh);
        this.sets.set(name, mesh);
        return mesh;
    }

    begin() { for (const mesh of this.sets.values()) mesh.count = 0; }

    /** Logo depois de crowd.write, com o esqueleto da pessoa ainda montado. */
    wear(h, distance) {
        const { look } = h;
        if (!look || distance > this.reach || !(look.style || look.hat || look.shades)) return;
        const [ey, ez] = look.eyes;
        this.m.multiplyMatrices(this.head, this.offset.makeTranslation(0, ey - EYES[0], ez - EYES[1]));
        if (look.style) this.put(look.style, look.hairColor);
        if (look.hat) this.put(look.hat, look.hatColor);
        if (look.shades && distance < 26) this.put(look.shades, look.shades === 'esporte' ? look.lens : WHITE);
    }

    put(name, color) {
        const mesh = this.set(name);
        if (mesh.count >= this.max) return;
        if (color) mesh.setColorAt(mesh.count, color);
        mesh.setMatrixAt(mesh.count++, this.m);
    }

    end() {
        for (const mesh of this.sets.values()) {
            mesh.visible = mesh.count > 0;
            if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        }
    }
}
