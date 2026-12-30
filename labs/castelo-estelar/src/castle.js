/**
 * Castelo Estelar — arquitetura original de conto de fadas, modelada peça a peça e
 * fundida por material.
 *
 * Silhueta: tudo converge para a menagem. A cada andar o corpo estreita e as torres
 * ficam mais finas e mais altas, com cones de ardósia azul-real e remates dourados:
 *   muralha (7 m) → portaria com relógio → palácio (15 m) → segundo corpo (25 m) →
 *   menagem (44 m) → tambor (50 m) → agulha (68 m) → estrela.
 * A simetria é só aparente: as torres laterais têm alturas diferentes de propósito,
 * para o contorno não ficar carimbado. Duas alas com flecha fecham a base.
 *
 * Convenções
 *   - unidades em metros; y = 0 é o nível do platô (o grupo é posto em y = PLATEAU_Y);
 *   - rotação ry leva o +Z local para (sin ry, 0, cos ry) — a normal "para fora";
 *   - UV em metros: sólidos de revolução usam u = arco (nº inteiro de repetições) e
 *     v = comprimento do perfil; o resto usa projeção por face (ver `faceUV`).
 *
 * Custo: 7 malhas fundidas + vidros + bandeiras + estrela. Nenhum modelo externo.
 * Os holofotes são calculados no material do castelo (`washed`), sem luz na cena.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrMaterial } from '../../shared/gfx/assets.js';
import { seeded } from '../../shared/gfx/core.js';
import { glassAtlas, bannerTexture } from './textures.js?v=7';

const TAU = Math.PI * 2;
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);

/** Direção do vento (as bandeiras voam todas para o mesmo lado). */
export const WIND = new THREE.Vector3(0.93, 0, 0.37).normalize();

/**
 * Torres da muralha em volta do castelo, no sentido horário a partir do sudoeste
 * (as duas com `gate` são as torretas do portão). A colisão do passeio usa esta lista.
 */
export const WALL = [
    { x: -20.5, z: 18.5, r: 2.7, h: 12.6, roof: 9.4, flag: true },
    { x: -5.6, z: 26.3, r: 2.15, h: 16.4, roof: 9.6, gate: true },
    { x: 5.6, z: 26.3, r: 2.15, h: 16.4, roof: 9.6, gate: true },
    { x: 20.5, z: 18.5, r: 2.7, h: 12.6, roof: 9.4, flag: true },
    { x: 26, z: 3, r: 2.4, h: 14.4, roof: 8.8 },
    { x: 19, z: -17, r: 2.7, h: 16.2, roof: 9.8, flag: true },
    { x: 0, z: -25, r: 2.5, h: 13.4, roof: 8.8 },
    { x: -19, z: -17, r: 2.7, h: 17.4, roof: 10.2, flag: true },
    { x: -26, z: 3, r: 2.4, h: 14.4, roof: 8.8 }
];

/** Aplica rotação (YXZ) + translação a uma geometria e a devolve. */
function xf(geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q, _s));
    return geo;
}

/**
 * UV por face, em metros / `scale`:
 *   faces deitadas (|n.y| > 0,7): (x, z)
 *   faces em pé: u = p · t, com t = (−n.z, 0, n.x)/|…| (tangente horizontal), v = y
 * Assim uma parede em qualquer ângulo recebe a fiada de pedra sem esticar.
 */
function faceUV(geo, scale) {
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        const nx = nor.getX(i);
        const ny = nor.getY(i);
        const nz = nor.getZ(i);
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        if (Math.abs(ny) > 0.7) {
            uv[i * 2] = x / scale;
            uv[i * 2 + 1] = z / scale;
        } else {
            const l = Math.hypot(nx, nz) || 1;
            uv[i * 2] = (x * (-nz / l) + z * (nx / l)) / scale;
            uv[i * 2 + 1] = y / scale;
        }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
}

/**
 * Sólido de revolução com UV em metros.
 *   u = (i / segs) · round(2π·r_ref / tex)      (repetições inteiras: sem emenda)
 *   v = comprimento acumulado do perfil / tex
 * `flat` deixa as faces planas (telhados facetados de ardósia).
 */
function lathe(profile, segs, { tex = 3, flat = false, phiStart = 0, phiLength = TAU, rRef = null } = {}) {
    const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y));
    const g = new THREE.LatheGeometry(pts, segs, phiStart, phiLength);
    const n = pts.length;
    const cum = [0];
    let rMax = 0;
    for (let j = 1; j < n; j++) cum.push(cum[j - 1] + pts[j].distanceTo(pts[j - 1]));
    for (const p of pts) rMax = Math.max(rMax, p.x);
    const reps = Math.max(1, Math.round((TAU * (rRef ?? rMax)) / tex)) * (phiLength / TAU);
    const uv = g.attributes.uv;
    for (let i = 0; i <= segs; i++) {
        for (let j = 0; j < n; j++) uv.setXY(i * n + j, (i / segs) * reps, cum[j] / tex);
    }
    if (!flat) return g.toNonIndexed();
    const out = g.toNonIndexed();
    out.computeVertexNormals();
    return out;
}

function box(w, h, d) {
    return new THREE.BoxGeometry(w, h, d).toNonIndexed();
}

/**
 * Arco ogival (gótico) como caminho 2D: ombreiras retas até a imposta e dois
 * arcos de raio = largura, centrados na imposta oposta (arco equilátero):
 *   altura do arco = w · √3/2
 * `rect` > 0 troca por verga reta; `round` faz um círculo de raio w/2.
 */
function archPath(x, y, w, h, kind = 'gothic') {
    const p = new THREE.Path();
    if (kind === 'round') {
        p.absarc(x, y + h / 2, w / 2, 0, TAU, false);
        return p;
    }
    if (kind === 'rect') {
        p.moveTo(x - w / 2, y);
        p.lineTo(x + w / 2, y);
        p.lineTo(x + w / 2, y + h);
        p.lineTo(x - w / 2, y + h);
        p.closePath();
        return p;
    }
    const rise = Math.min(h * 0.6, w * 0.866);
    const ys = y + h - rise;
    p.moveTo(x - w / 2, y);
    p.lineTo(x + w / 2, y);
    p.lineTo(x + w / 2, ys);
    p.quadraticCurveTo(x + w / 2, ys + rise * 0.62, x, y + h);
    p.quadraticCurveTo(x - w / 2, ys + rise * 0.62, x - w / 2, ys);
    p.closePath();
    return p;
}

function archShape(x, y, w, h, kind) {
    const s = new THREE.Shape();
    const p = archPath(x, y, w, h, kind);
    s.curves = p.curves;
    s.currentPoint = p.currentPoint;
    return s;
}

/** Canto (coluna, linha) de cada janela no atlas de 3 × 2 células. */
const ATLAS = { lattice: [0, 0], stained: [1, 0], clock: [2, 0], rose: [0, 1], house: [1, 1], royal: [2, 1] };

/** Coletor de geometrias por material + vidros, bandeiras, luzes falsas e âncoras. */
class Builder {
    constructor(seed = 11) {
        this.rnd = seeded(seed);
        const keys = ['stone', 'rampart', 'block', 'slate', 'gold', 'wood', 'iron', 'dark', 'plaster', 'tile'];
        this.b = Object.fromEntries(keys.map((k) => [k, []]));
        this.pre = Object.fromEntries(keys.map((k) => [k, []]));
        this.glass = [];
        this.flags = [];
        this.lamps = [];
    }

    /** Geometria que ainda vai receber UV por face. */
    add(bucket, geo) {
        this.b[bucket].push(geo);
        return geo;
    }

    /** Geometria que já tem UV próprio (sólidos de revolução). */
    addUV(bucket, geo) {
        this.pre[bucket].push(geo);
        return geo;
    }

    box(bucket, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
        return this.add(bucket, xf(box(w, h, d), x, y, z, ry, rx, rz));
    }

    /**
     * Vidro de janela: forma do vão, UV no quadrante do atlas, semente de
     * acendimento (a janela acende quando `uGlow` passa de 0,85·seed).
     */
    glassPane(x, y, w, h, kind, tex, place, seed = this.rnd()) {
        const g = new THREE.ShapeGeometry(archShape(x, y, w, h, kind), 6).toNonIndexed();
        const pos = g.attributes.position;
        const uv = g.attributes.uv;
        const [qx, qy] = ATLAS[tex];
        for (let i = 0; i < pos.count; i++) {
            const u = (pos.getX(i) - (x - w / 2)) / w;
            const v = (pos.getY(i) - y) / h;
            uv.setXY(i, (qx + 0.024 + u * 0.952) / 3, (qy + 0.024 + v * 0.952) / 2);
        }
        const seeds = new Float32Array(pos.count).fill(seed);
        g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
        g.deleteAttribute('normal');
        place(g);
        this.glass.push(g);
    }

    /**
     * Pano de parede com vãos recortados (ExtrudeGeometry com furos).
     * Local: x ao longo, y para cima, face externa em z = 0 e interna em z = −t.
     * holes: [{ x, y, w, h, kind, tex, seed, frame }]
     * `gable` > 0 acrescenta a empena triangular (cumeeira em y = h + gable).
     */
    slab(bucket, w, h, t, holes, x, y, z, ry, { gable = 0, glassDepth = 0.6 } = {}) {
        const s = new THREE.Shape();
        s.moveTo(-w / 2, 0);
        s.lineTo(w / 2, 0);
        s.lineTo(w / 2, h);
        if (gable > 0) s.lineTo(0, h + gable);
        s.lineTo(-w / 2, h);
        s.closePath();
        for (const o of holes) s.holes.push(archPath(o.x, o.y, o.w, o.h, o.kind));
        const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 7 });
        g.translate(0, 0, -t);
        this.add(bucket, xf(g, x, y, z, ry));
        for (const o of holes) {
            if (o.tex) {
                this.glassPane(o.x, o.y, o.w, o.h, o.kind, o.tex, (gg) => {
                    gg.translate(0, 0, -t * glassDepth);
                    xf(gg, x, y, z, ry);
                }, o.seed);
            }
            if (o.kind !== 'round' && o.w > 1.3 && o.tex) {
                // mainel central e travessa de pedra
                this.add('block', xf(xf(box(0.16, o.h * 0.9, 0.22), o.x, o.y + o.h * 0.45, -t * 0.42), x, y, z, ry));
                this.add('block', xf(xf(box(o.w, 0.14, 0.22), o.x, o.y + o.h * 0.5, -t * 0.42), x, y, z, ry));
            }
            if (o.frame !== false) {
                // moldura saliente (arquivolta) em volta do vão
                const f = archShape(o.x, o.y - (o.kind === 'round' ? 0.14 : 0), o.w + 0.36, o.h + (o.kind === 'round' ? 0.28 : 0.2), o.kind);
                f.holes.push(archPath(o.x, o.y, o.w, o.h, o.kind));
                const fg = new THREE.ExtrudeGeometry(f, { depth: 0.14, bevelEnabled: false, curveSegments: 7 });
                this.add('block', xf(fg, x, y, z, ry));
            }
        }
    }

    /** Janela aplicada em torre redonda: moldura saliente + vidro + peitoril. */
    towerWindow(cx, cz, r, a, y, w, h, tex = 'lattice', seed) {
        const ox = Math.sin(a);
        const oz = Math.cos(a);
        const f = archShape(0, 0, w + 0.4, h + 0.26, 'gothic');
        f.holes.push(archPath(0, 0.06, w, h, 'gothic'));
        const fg = new THREE.ExtrudeGeometry(f, { depth: 0.3, bevelEnabled: false, curveSegments: 6 });
        this.add('block', xf(fg, cx + ox * (r - 0.14), y, cz + oz * (r - 0.14), a));
        this.box('block', w + 0.6, 0.14, 0.42, cx + ox * (r + 0.05), y - 0.05, cz + oz * (r + 0.05), a);
        this.glassPane(0, 0.06, w, h, 'gothic', tex, (g) => xf(g, cx + ox * (r + 0.035), y, cz + oz * (r + 0.035), a), seed);
    }

    /** Anel de merlões sobre um parapeito circular. */
    merlonRing(cx, cz, r, y, { h = 0.9, t = 0.4, pitch = 1.7, mat = 'stone' } = {}) {
        const n = Math.max(6, Math.round((TAU * r) / pitch));
        const w = ((TAU * r) / n) * 0.56;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            this.box(mat, w, h, t, cx + Math.sin(a) * r, y + h / 2, cz + Math.cos(a) * r, a);
            this.box('block', w + 0.1, 0.1, t + 0.1, cx + Math.sin(a) * r, y + h + 0.05, cz + Math.cos(a) * r, a);
        }
    }

    /** Anel de mísulas (cachorros) sob um ressalto. */
    corbelRing(cx, cz, r, y, { h = 0.6, d = 0.5, pitch = 0.95 } = {}) {
        const n = Math.max(8, Math.round((TAU * r) / pitch));
        for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            this.box('block', 0.3, h, d, cx + Math.sin(a) * r, y + h / 2, cz + Math.cos(a) * r, a, 0.32);
        }
    }

    /** Remate dourado: disco, colo, esfera e agulha. Devolve a altura do topo. */
    finial(x, y, z, s = 1) {
        const prof = [[0.02, 0], [0.2, 0.04], [0.08, 0.3], [0.2, 0.46], [0.27, 0.62], [0.2, 0.78], [0.06, 0.92], [0.035, 1.7], [0.0, 1.85]]
            .map(([r, yy]) => [r * s, yy * s]);
        this.addUV('gold', xf(lathe(prof, 10, { tex: 1 }), x, y, z));
        return y + 1.85 * s;
    }

    /** Mastro + estandarte (o pano é animado no shader). */
    flag(x, y, z, { pole = 2.6, len = 2.2, hgt = 1.1 } = {}) {
        this.addUV('iron', xf(lathe([[0.045, 0], [0.035, pole], [0.0, pole + 0.02]], 6, { tex: 1 }), x, y, z));
        this.addUV('gold', xf(lathe([[0.0, 0], [0.09, 0.06], [0.09, 0.16], [0.0, 0.24]], 8, { tex: 1 }), x, y + pole, z));
        this.flags.push({ x, y: y + pole - 0.08, z, len, hgt, phase: this.rnd() * TAU });
    }

    /** Luz falsa (ponto aditivo com halo): tochas, lampiões, braseiros. */
    lamp(x, y, z, size = 1, color = 0xffb054) {
        this.lamps.push({ x, y, z, size, color });
    }

    /**
     * Cone de ardósia com beiral em sino, friso dourado e remate.
     *   raio(y): beiral r + 0,85 → 0,72·r a 1/3 da altura → agulha quase reta até o topo
     * Devolve a altura da ponta do remate.
     */
    cone(x, y, z, r, roof, { segs = 18, finial = 1 } = {}) {
        const prof = [[r + 0.85, 0], [r + 0.42, roof * 0.075], [r * 0.74, roof * 0.3], [r * 0.36, roof * 0.64], [0.09, roof]]
            .map(([a, b]) => [a, y + b]);
        this.addUV('slate', xf(lathe(prof, segs, { tex: 4.2, rRef: r }), x, 0, z));
        this.addUV('gold', xf(lathe([[r + 0.8, y - 0.16], [r + 0.93, y - 0.1], [r + 0.93, y + 0.04], [r + 0.8, y + 0.08]], segs, { tex: 1 }), x, 0, z));
        return this.finial(x, y + roof - 0.08, z, finial);
    }

    /**
     * Torre redonda.
     *   base ≤ 0: sapata em talude (1,22·r); base > 0: nasce reta de um telhado ou terraço
     *   hang: base em mísula cônica, para torretas penduradas numa parede (base = nível do piso)
     *   topo: ressalto em mísulas (r + 0,45); roof > 0 fecha em cone, senão terraço com ameias
     */
    tower({ x, z, r, h, roof = 0, flag = false, windows = [], base = -6, segs = 24, corbels = true, finialScale = 1, hang = false, mat = 'stone' }) {
        const lip = Math.min(0.45, r * 0.24);
        const foot = hang ? [[0.08, base - r * 2.3], [r * 0.5, base - r * 1.5], [r * 0.66, base - r * 1.35], [r, base]]
            : base > 0 ? [[r, base]] : [[r * 1.22, base], [r * 1.07, 0.9], [r, 2.1]];
        const prof = [...foot, [r, h - 1.5], [r + lip, h - 0.8], [r + lip, h]];
        if (roof > 0) prof.push([r + 0.75, h + 0.02]);
        else prof.push([r + lip, h + 0.95], [r + 0.1, h + 0.95], [r + 0.1, h + 0.06], [0, h + 0.06]);
        this.addUV(mat, xf(lathe(prof, segs, { rRef: r }), x, 0, z));
        // cordões de pedra
        const first = hang || base > 0 ? base + 0.1 : 2.1;
        for (const yy of [first, h - 2.3]) {
            this.addUV('block', xf(lathe([[r + 0.02, yy], [r + 0.16, yy + 0.08], [r + 0.16, yy + 0.28], [r + 0.02, yy + 0.36]], segs, { rRef: r }), x, 0, z));
        }
        if (corbels) this.corbelRing(x, z, r + lip * 0.6, h - 1.4, { h: 0.55, d: 0.5 });
        let top = h + 0.95;
        if (roof > 0) {
            top = this.cone(x, h + 0.04, z, r, roof, { segs: Math.max(12, segs - 6), finial: finialScale });
            if (flag) this.flag(x, top - 0.3, z);
        } else {
            this.merlonRing(x, z, r + lip - 0.18, h + 0.95, { mat });
            if (flag) {
                this.flag(x, h + 0.06, z, { pole: 5.2, len: 2.6, hgt: 1.3 });
                top = h + 5.3;
            }
        }
        for (const w of windows) this.towerWindow(x, z, r, w.a, w.y, w.w ?? 0.8, w.h ?? 1.9, w.tex ?? 'lattice', w.seed);
        return top;
    }

    /**
     * Telhado de quatro águas com beiral em sino, sobre planta w × d (x × z).
     *   anéis: beiral (w + 1,2) → quebra a 14 % da altura → cumeeira de comprimento max(0,5; w − d)
     */
    hipRoof(w, d, h, x, y, z) {
        const ring = (a, b, yy) => [[-a, yy, b], [a, yy, b], [a, yy, -b], [-a, yy, -b]];
        const rx = Math.max(0.25, (w - d) / 2);
        const rings = [ring(w / 2 + 0.6, d / 2 + 0.6, 0), ring(w / 2 - 0.1, d / 2 - 0.1, h * 0.14), ring(rx, 0.12, h)];
        const pos = [];
        for (let k = 0; k < 2; k++) {
            for (let i = 0; i < 4; i++) {
                const j = (i + 1) % 4;
                const [a, b, c, e] = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]];
                pos.push(...a, ...b, ...c, ...a, ...c, ...e);
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        this.add('slate', xf(g, x, y, z));
        this.box('gold', rx * 2 + 0.2, 0.18, 0.3, x, y + h + 0.05, z);
        for (const s of [-1, 1]) this.finial(x + s * rx, y + h, z, 0.75);
    }

    /** Lucarna: janela com empena própria saindo da água do telhado (face em +Z local). */
    dormer(x, y, z, ry, s = 1, seed) {
        const ox = Math.sin(ry);
        const oz = Math.cos(ry);
        const w = 1.5 * s;
        const h = 1.5 * s;
        this.slab('stone', w, h, 0.26, [{ x: 0, y: 0.22 * s, w: 0.72 * s, h: 1.45 * s, kind: 'gothic', tex: 'lattice', frame: false, seed }], x, y, z, ry, { gable: 1.2 * s });
        this.box('stone', w, h, 1.5 * s, x - ox * 0.86 * s, y + h / 2, z - oz * 0.86 * s, ry);
        this.gableRoof(w, 1.2 * s, 2.2 * s, x - ox * 0.95 * s, y + h, z - oz * 0.95 * s, ry, { over: 0.2 * s, thick: 0.12 });
        this.finial(x + ox * 0.1, y + h + 1.15 * s, z + oz * 0.1, 0.42 * s);
    }

    /** Parapeito com ameias em volta de um terraço retangular w × d. */
    battlement(w, d, x, y, z, mat = 'stone') {
        for (const [px, pz, len, ry] of [[0, d / 2, w, 0], [0, -d / 2, w, Math.PI], [w / 2, 0, d, Math.PI / 2], [-w / 2, 0, d, -Math.PI / 2]]) {
            const tx = Math.cos(ry);
            const tz = -Math.sin(ry);
            this.box(mat, len + 0.3, 0.9, 0.34, x + px, y + 0.45, z + pz, ry);
            this.box('block', len + 0.5, 0.24, 0.62, x + px, y - 0.12, z + pz, ry);
            const n = Math.max(2, Math.floor(len / 1.7));
            for (let i = 0; i < n; i++) {
                const u = -len / 2 + (i + 0.5) * (len / n);
                this.box(mat, 0.86, 0.7, 0.34, x + px + tx * u, y + 1.25, z + pz + tz * u, ry);
            }
        }
    }

    /**
     * Telhado de duas águas com espessura: perfil em "V" invertido extrudado.
     * Local: cumeeira ao longo de +Z (comprimento L), vão W em X, altura H.
     */
    gableRoof(W, H, L, x, y, z, ry, { over = 0.7, thick = 0.28, bucket = 'slate' } = {}) {
        const k = H / (W / 2);
        const s = new THREE.Shape();
        s.moveTo(-W / 2 - over, -over * k);
        s.lineTo(0, H);
        s.lineTo(W / 2 + over, -over * k);
        s.lineTo(W / 2 + over, -over * k - thick);
        s.lineTo(0, H - thick * 1.6);
        s.lineTo(-W / 2 - over, -over * k - thick);
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false });
        g.translate(0, 0, -L / 2);
        this.add(bucket, xf(g, x, y, z, ry));
        // cumeeira
        this.box(bucket === 'slate' ? 'gold' : bucket, 0.26, 0.22, L + 0.1, x, y + H + 0.05, z, ry);
    }

    /** Pináculo gótico (agulha de 4 faces) sobre contraforte. */
    pinnacle(x, y, z, s = 1) {
        const prof = [[0.42, 0], [0.42, 0.9], [0.56, 1.0], [0.56, 1.15], [0.3, 1.3], [0.0, 3.1]].map(([r, yy]) => [r * s, yy * s]);
        this.addUV('block', xf(lathe(prof, 4, { tex: 1.5, flat: true }), x, y, z, Math.PI / 4));
        this.addUV('gold', xf(lathe([[0, 0], [0.1, 0.08], [0.0, 0.34]], 6, { tex: 1 }), x, y + 3.05 * s, z));
    }

    /** Contraforte escalonado encostado a uma parede (z local = para fora). */
    buttress(x, y, z, ry, h, { w = 0.95, d = 1.1, pin = false, mat = 'block' } = {}) {
        const ox = Math.sin(ry);
        const oz = Math.cos(ry);
        this.box(mat, w, h * 0.55, d, x + ox * d * 0.5, y + h * 0.275, z + oz * d * 0.5, ry);
        this.box(mat, w * 0.85, h * 0.45, d * 0.62, x + ox * d * 0.31, y + h * 0.775, z + oz * d * 0.31, ry);
        // chapéus inclinados
        this.box(mat, w + 0.08, 0.14, d * 0.6, x + ox * d * 0.78, y + h * 0.55 + 0.12, z + oz * d * 0.78, ry, 0.6);
        this.box(mat, w * 0.9, 0.14, d * 0.8, x + ox * d * 0.32, y + h + 0.1, z + oz * d * 0.32, ry, 0.55);
        if (pin) this.pinnacle(x + ox * 0.25, y + h + 0.1, z + oz * 0.25, 0.8);
    }

    /** Funde tudo: devolve { [bucket]: BufferGeometry }. */
    merged(scales) {
        const out = {};
        for (const key of Object.keys(this.b)) {
            const list = [];
            if (this.b[key].length) {
                const tri = mergeGeometries(this.b[key].map(strip));
                faceUV(tri, scales[key] ?? 3);
                list.push(tri);
            }
            for (const g of this.pre[key]) list.push(strip(g));
            if (!list.length) continue;
            out[key] = list.length === 1 ? list[0] : mergeGeometries(list);
            for (const g of this.b[key]) g.dispose();
            for (const g of this.pre[key]) g.dispose();
        }
        return out;
    }
}

/** Deixa só position/normal/uv (não indexado) para a fusão. */
function strip(g) {
    const out = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(out.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') out.deleteAttribute(name);
    }
    if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
    if (!out.attributes.normal) out.computeVertexNormals();
    return out;
}

// ═══════════════════════════════════════════════════════════════════════════
// Materiais
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Holofotes do castelo, calculados no próprio material (só quem é castelo paga):
 *   E = Σ_i cor_i · sat(0,72·N·L_i + 0,28)^1,4 · g_i(y)       (luz envolvente, sem sombra)
 *     frente  L = (0,45; −0,3; 1)   âmbar → rosado no alto:  g = 1 − 0,5·smoothstep(0, 62, y)
 *     oeste   L = (−1; −0,15; 0,15) violeta      leste L = (1; −0,15; −0,1) azul
 *     fundo   L = (0; 0,1; −1)      índigo
 *   ribalta: e^(−(y − y_k)/4,5) acima de cada terraço y_k (0 · 16 · 28 · 46), só nas faces em pé
 *   saída += albedo · E · uWash · ganho
 * O mapa difuso dos conjuntos entra só como variação de tom em volta da cor escolhida:
 *   albedo = cor · (a + b·luminância(mapa))
 */
function createWash() {
    return { uWash: { value: 0 }, uTime: { value: 0 } };
}

function washed(mat, wash, [a, b], gain = 1) {
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWash = wash.uWash;
        shader.uniforms.uTime = wash.uTime;
        shader.uniforms.uTone = { value: new THREE.Vector3(a, b, gain) };
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vWashY;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWashY = position.y;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', /* glsl */ `#include <common>
                varying float vWashY;
                uniform float uWash, uTime;
                uniform vec3 uTone;
                float washLobe(vec3 n, vec3 l) { return pow(saturate(dot(n, normalize(l)) * 0.72 + 0.28), 1.4); }`)
            .replace('#include <map_fragment>', /* glsl */ `
                #ifdef USE_MAP
                diffuseColor.rgb *= uTone.x + uTone.y * dot(texture2D(map, vMapUv).rgb, vec3(0.3333));
                #endif`)
            .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
                if (uWash > 0.001) {
                    vec3 wn = inverseTransformDirection(normal, viewMatrix);
                    float up = smoothstep(0.0, 62.0, vWashY);
                    vec3 e = mix(vec3(1.0, 0.7, 0.4), vec3(0.92, 0.62, 0.78), up) * washLobe(wn, vec3(0.45, -0.3, 1.0)) * (1.0 - 0.5 * up);
                    e += vec3(0.5, 0.2, 0.95) * washLobe(wn, vec3(-1.0, -0.15, 0.15)) * 0.7;
                    e += vec3(0.12, 0.4, 1.0) * washLobe(wn, vec3(1.0, -0.15, -0.1)) * 0.7;
                    e += vec3(0.2, 0.24, 0.8) * washLobe(wn, vec3(0.0, 0.1, -1.0)) * 0.35;
                    vec4 h = vec4(vWashY) - vec4(0.0, 16.0, 28.0, 46.0);
                    vec4 foot = exp(-max(h, 0.0) / 4.5) * step(0.0, h);
                    e += vec3(1.0, 0.62, 0.3) * dot(foot, vec4(0.75)) * (1.0 - abs(wn.y)) * (0.25 + 0.75 * saturate(wn.z));
                    totalEmissiveRadiance += diffuseColor.rgb * e * uWash * uTone.z;
                }`);
    };
    mat.customProgramCacheKey = () => 'castelo-wash';
    return mat;
}

function makeMaterials(wash = createWash()) {
    // um só conjunto de cantaria para as três pedras: muda a cor e a escala do UV
    const stone = (color, tone, normalScale) => washed(pbrMaterial('castle_brick_02_white', { color, normalScale }), wash, tone, 0.27);
    return {
        stone: stone(0xf1e8dd, [0.72, 0.55], 0.75),
        rampart: stone(0xb9b1b8, [0.6, 0.8], 1.1),
        block: stone(0xe2d8ca, [0.72, 0.5], 0.8),
        slate: washed(pbrMaterial('roof_slates_02', { color: 0x3565b0, normalScale: 1.5, roughness: 0.7 }), wash, [0.18, 2.6], 0.2),
        wood: pbrMaterial('dark_wooden_planks', { color: 0xcbb69a }),
        gold: new THREE.MeshStandardMaterial({ color: 0xf0bd52, metalness: 1, roughness: 0.28, emissive: 0x6a470e, emissiveIntensity: 0.6 }),
        iron: new THREE.MeshStandardMaterial({ color: 0x23262c, metalness: 0.85, roughness: 0.5 }),
        dark: new THREE.MeshStandardMaterial({ color: 0x06070a, roughness: 1, metalness: 0 }),
        plaster: null,
        tile: null
    };
}

/** Casario da aldeia: reboco e telha só são baixados por quem usa. */
function hamletMaterials() {
    return {
        ...makeMaterials(),
        plaster: pbrMaterial('plastered_wall_04', { color: 0xe6dcc8 }),
        tile: pbrMaterial('clay_roof_tiles_02', { color: 0xc9a48c })
    };
}

/**
 * Vidro das janelas — emissivo, sem luz da cena:
 *   aceso = smoothstep(0,85·s, 0,85·s + 0,12, uGlow)        (s = semente da janela)
 *   cor   = mix(frio · reflexo da lua, atlas · uGain · tremor, aceso)
 * O tremor (±6 %) imita vela/lareira; `uGain` fica abaixo de 1,6 para o bloom
 * não comer a treliça.
 */
function makeGlassMaterial() {
    return new THREE.ShaderMaterial({
        name: 'castleGlass',
        uniforms: {
            uAtlas: { value: glassAtlas() },
            uGlow: { value: 0 },
            uGain: { value: 1.25 },
            uTime: { value: 0 },
            uCold: { value: new THREE.Color(0.012, 0.02, 0.04) }
        },
        vertexShader: /* glsl */ `
            attribute float aSeed;
            varying vec2 vUv;
            varying float vSeed;
            void main() {
                vUv = uv;
                vSeed = aSeed;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D uAtlas;
            uniform float uGlow, uGain, uTime;
            uniform vec3 uCold;
            varying vec2 vUv;
            varying float vSeed;
            void main() {
                vec3 tex = texture2D(uAtlas, vUv).rgb;
                float lit = smoothstep(vSeed * 0.85, vSeed * 0.85 + 0.12, uGlow);
                float flick = 0.94 + 0.06 * sin(uTime * (2.0 + vSeed * 5.0) + vSeed * 40.0);
                float lum = dot(tex, vec3(0.3, 0.6, 0.1));
                vec3 warm = tex * uGain * flick;
                vec3 cold = uCold * (0.5 + lum);
                gl_FragColor = vec4(mix(cold, warm, lit), 1.0);
            }
        `,
        side: THREE.DoubleSide
    });
}

/**
 * Estandartes: pano animado no vértice (MeshStandardMaterial estendido).
 *   onda(u) = 0,75·sin(6,5u − 5,2t + φ) + 0,35·sin(11u − 7,9t + 1,7φ + 2v)
 *   p' = p + N·onda·A(u)·L − ŷ·0,18·u²·L,     A(u) = u·(0,22 + 0,1·sin(0,7t + φ))
 *   normal ≈ normalize(N − W·∂onda/∂u·A)       (u = 0 no mastro, que não se move)
 * N = perpendicular horizontal ao vento W; L = comprimento do pano.
 */
function makeFlagMesh(flags) {
    const N = new THREE.Vector3(-WIND.z, 0, WIND.x);
    const sx = 14;
    const sy = 5;
    const per = (sx + 1) * (sy + 1);
    const pos = new Float32Array(flags.length * per * 3);
    const uv = new Float32Array(flags.length * per * 2);
    const aux = new Float32Array(flags.length * per * 2);
    const nor = new Float32Array(flags.length * per * 3);
    const idx = [];
    flags.forEach((f, k) => {
        for (let j = 0; j <= sy; j++) {
            for (let i = 0; i <= sx; i++) {
                const o = k * per + j * (sx + 1) + i;
                const u = i / sx;
                const v = j / sy;
                pos[o * 3] = f.x + WIND.x * u * f.len;
                pos[o * 3 + 1] = f.y - v * f.hgt;
                pos[o * 3 + 2] = f.z + WIND.z * u * f.len;
                uv[o * 2] = u;
                uv[o * 2 + 1] = 1 - v;
                aux[o * 2] = f.phase;
                aux[o * 2 + 1] = f.len;
                nor[o * 3] = N.x;
                nor[o * 3 + 2] = N.z;
            }
        }
        for (let j = 0; j < sy; j++) {
            for (let i = 0; i < sx; i++) {
                const a = k * per + j * (sx + 1) + i;
                idx.push(a, a + sx + 1, a + 1, a + 1, a + sx + 1, a + sx + 2);
            }
        }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aFlag', new THREE.BufferAttribute(aux, 2));
    geo.setIndex(idx);
    const time = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({
        map: bannerTexture(), emissiveMap: bannerTexture(), emissive: 0xffffff, emissiveIntensity: 0.16, side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.82, metalness: 0
    });
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time;
        shader.uniforms.uFlagN = { value: N };
        shader.uniforms.uFlagW = { value: WIND };
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', /* glsl */ `#include <common>
                attribute vec2 aFlag;
                uniform float uTime;
                uniform vec3 uFlagN, uFlagW;`)
            .replace('#include <beginnormal_vertex>', /* glsl */ `
                float fu = uv.x;
                float fph = aFlag.x;
                float fa1 = fu * 6.5 - uTime * 5.2 + fph;
                float fa2 = fu * 11.0 - uTime * 7.9 + fph * 1.7 + uv.y * 2.0;
                float fAmp = fu * (0.22 + 0.1 * sin(uTime * 0.7 + fph));
                float fWave = 0.75 * sin(fa1) + 0.35 * sin(fa2);
                float fSlope = (0.75 * 6.5 * cos(fa1) + 0.35 * 11.0 * cos(fa2)) * fAmp;
                vec3 objectNormal = normalize(uFlagN - uFlagW * fSlope);
                #ifdef USE_TANGENT
                vec3 objectTangent = vec3(tangent.xyz);
                #endif`)
            .replace('#include <begin_vertex>', /* glsl */ `
                vec3 transformed = position + uFlagN * fWave * fAmp * aFlag.y
                    - vec3(0.0, 1.0, 0.0) * fu * fu * 0.18 * aFlag.y;`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'bandeiras';
    mesh.frustumCulled = false;
    return { mesh, time };
}

// ═══════════════════════════════════════════════════════════════════════════
// Partes
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Lanço de muralha de A a B: corpo, soco em pedra maior, cordão, adarve com
 * parapeito em mísulas (balanço de 25 cm), merlões com capeamento, contrafortes
 * e seteiras.
 */
function curtain(B, ax, az, bx, bz, { h = 7.5, t = 2.0 } = {}) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const cx = (ax + bx) / 2;
    const cz = (az + bz) / 2;
    let ox = dz / len;
    let oz = -dx / len;
    if (ox * cx + oz * cz < 0) {
        ox = -ox;
        oz = -oz;
    }
    const ry = Math.atan2(ox, oz);
    const tx = Math.cos(ry);
    const tz = -Math.sin(ry);
    const at = (u, v, w) => [cx + tx * u + ox * w, v, cz + tz * u + oz * w];
    const put = (bucket, bw, bh, bd, u, v, w, rx = 0) => B.box(bucket, bw, bh, bd, ...at(u, v, w), ry, rx);

    put('rampart', len, h + 6, t, 0, (h - 6) / 2, 0);
    put('rampart', len, 7.4, t + 0.7, 0, -2.3, 0);
    put('block', len, 0.16, t + 0.9, 0, 1.46, 0, 0);
    put('block', len, 0.3, t + 0.3, 0, h - 1.0, 0);
    // parapeito externo em balanço + interno baixo
    put('rampart', len, 0.95, 0.4, 0, h + 0.47, t / 2 + 0.05);
    put('rampart', len, 0.8, 0.26, 0, h + 0.4, -t / 2 + 0.13);
    put('block', len, 0.12, 2.5, 0, h - 0.02, 0.06);
    const nCorb = Math.floor(len / 0.95);
    for (let i = 0; i < nCorb; i++) {
        const u = -len / 2 + (i + 0.5) * (len / nCorb);
        put('block', 0.3, 0.5, 0.42, u, h - 0.36, t / 2 + 0.12, 0.3);
    }
    const nMer = Math.max(2, Math.floor(len / 1.9));
    for (let i = 0; i < nMer; i++) {
        const u = -len / 2 + (i + 0.5) * (len / nMer);
        put('rampart', 1.0, 0.9, 0.4, u, h + 1.4, t / 2 + 0.05);
        put('block', 1.1, 0.1, 0.52, u, h + 1.9, t / 2 + 0.05);
    }
    const nBut = Math.max(1, Math.round(len / 7.5));
    for (let i = 0; i < nBut; i++) {
        const u = -len / 2 + (i + 0.5) * (len / nBut);
        const [px, , pz] = at(u, 0, t / 2);
        B.buttress(px, -6, pz, ry, 10.5, { w: 1.15, d: 1.3, mat: 'rampart' });
        // seteiras entre contrafortes
        for (const du of [-1.9, 1.9]) {
            if (Math.abs(u + du) > len / 2 - 1.2) continue;
            put('dark', 0.16, 1.5, 0.06, u + du, 4.3, t / 2 + 0.005);
            put('dark', 0.5, 0.16, 0.06, u + du, 4.3, t / 2 + 0.005);
        }
    }
}

/** Portaria: passagem ogival entre duas torretas, com o relógio do castelo na empena azul. */
function gatehouse(B, R) {
    const zf = 27.6; // face frontal
    const zb = 20.4; // face posterior
    const zc = (zf + zb) / 2;
    const W = 8.6;
    const H = 10.6;
    const arch = { x: 0, y: 6, w: 4.2, h: 6.0, kind: 'gothic', frame: true };
    // y = −6 é a base do pano; o vão começa no nível do pátio (y local 6)
    B.slab('stone', W, H + 6, 1.5, [arch, { x: -2.75, y: 13.2, w: 0.8, h: 2.0, kind: 'gothic', tex: 'lattice' }, { x: 2.75, y: 13.2, w: 0.8, h: 2.0, kind: 'gothic', tex: 'lattice' },
        { x: 0, y: 13.0, w: 1.6, h: 2.5, kind: 'gothic', tex: 'stained', seed: 0.05 }], 0, -6, zf, 0);
    B.slab('stone', W, H + 6, 1.5, [{ ...arch, frame: false }], 0, -6, zb, Math.PI);
    for (const s of [-1, 1]) {
        B.box('stone', 1.6, H + 6, zf - zb - 3, s * (W / 2 - 0.8), H / 2 - 3, zc);
        B.box('block', 2.4, 7.2, zf - zb + 0.8, s * (W / 2 - 0.8), -2.4, zc);
    }
    // interior da passagem: teto escuro e piso de laje
    B.box('dark', W - 3.2, 0.3, zf - zb - 3, 0, 6.3, zc);
    B.box('block', W - 3.2, 0.3, zf - zb + 3, 0, -0.14, zc + 1.5);
    // terraço em mísulas com ameias
    for (let i = 0; i < 9; i++) B.box('block', 0.32, 0.7, 0.55, -W / 2 + (i + 0.5) * (W / 9), H - 0.55, zf + 0.18, 0, 0.3);
    B.box('block', W + 0.6, 0.2, zf - zb + 0.6, 0, H - 0.05, zc);
    B.battlement(W + 0.4, zf - zb + 0.6, 0, H + 0.1, zc);

    // corpo do relógio, recuado atrás das ameias
    const cw = 5.4;
    const cz = zf - 1.5;
    B.slab('stone', cw, 5.8, 0.5, [{ x: 0, y: 2.2, w: 3.1, h: 3.1, kind: 'round', tex: 'clock', seed: 0, frame: false }], 0, H, cz, 0, { gable: 4.4, glassDepth: 0.2 });
    B.box('stone', cw, 5.8, zf - zb - 2.4, 0, H + 2.9, zc - 0.7);
    B.gableRoof(cw, 4.4, zf - zb - 1.2, 0, H + 5.8, zc - 0.35, 0, { over: 0.55 });
    B.add('gold', xf(new THREE.TorusGeometry(1.62, 0.13, 6, 32).toNonIndexed(), 0, H + 3.75, cz + 0.06));
    B.add('gold', xf(new THREE.ExtrudeGeometry(starShape(0.5, 0.21, 8), { depth: 0.1, bevelEnabled: false }), 0, H + 7.1, cz + 0.02));
    for (const s of [-1, 1]) B.pinnacle(s * (cw / 2 + 0.2), H + 0.9, cz - 0.1, 1.25);
    const top = B.finial(0, H + 10.2, cz - 0.2, 1.1);
    B.flag(0, top - 0.3, cz - 0.2, { len: 2.8, hgt: 1.4, pole: 2.6 });

    // archotes ao lado do portal
    for (const s of [-1, 1]) {
        B.box('iron', 0.1, 0.1, 0.6, s * 2.75, 4.3, zf + 0.3);
        B.addUV('iron', xf(lathe([[0.05, 0], [0.2, 0.3], [0.22, 0.42]], 6, { tex: 1 }), s * 2.75, 4.2, zf + 0.6));
        B.lamp(s * 2.75, 4.85, zf + 0.6, 1.5, 0xff9a3a);
    }
    B.add('gold', xf(new THREE.ExtrudeGeometry(starShape(0.55, 0.23, 8), { depth: 0.1, bevelEnabled: false }), 0, 6.5, zf + 0.14));

    // grade levadiça erguida: só as pontas aparecem no alto do arco
    for (let i = 0; i < 7; i++) {
        B.box('iron', 0.11, 2.5, 0.11, -1.8 + i * 0.6, 4.9, zf - 0.8);
        B.addUV('iron', xf(lathe([[0, 0], [0.1, 0.26], [0.055, 0.3]], 4, { tex: 1, flat: true }), -1.8 + i * 0.6, 3.38, zf - 0.8));
    }
    for (const y of [4.0, 4.8, 5.6]) B.box('iron', 4.2, 0.1, 0.09, 0, y, zf - 0.8);

    // porta dupla de carvalho, entreaberta, com ferragens
    for (const s of [-1, 1]) {
        const ry = s * 0.5;
        const c = Math.cos(ry);
        const n = Math.sin(ry);
        const at = (u, y, w) => [s * 2.1 - s * c * u + n * w, y, zb + 1.7 + Math.abs(n) * u + c * w];
        B.box('wood', 2.1, 5.2, 0.16, ...at(1.05, 2.6, 0), ry);
        for (const y of [0.9, 2.6, 4.3]) B.box('iron', 1.9, 0.16, 0.22, ...at(1.0, y, 0), ry);
        B.addUV('gold', xf(lathe([[0, 0], [0.11, 0.04], [0.11, 0.16], [0, 0.2]], 8, { tex: 1 }), ...at(1.85, 2.2, 0.16), ry, Math.PI / 2));
    }
    // luz quente no fundo da passagem
    B.lamp(0, 3.2, zb + 2.4, 2.4, 0xffa040);
    R.gate = { x: 0, z: zf, zBack: zb, width: arch.w, height: arch.h };
}

function starShape(r1, r0, points) {
    const s = new THREE.Shape();
    for (let i = 0; i < points * 2; i++) {
        const a = (i / (points * 2)) * TAU + Math.PI / 2;
        const r = i % 2 ? r0 : r1;
        if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    return s;
}

/** Janelas em espiral pelo fuste de uma torre: n janelas a partir de y0, dy por janela. */
function spiral(n, y0, dy, a0, da, opt = {}) {
    return Array.from({ length: n }, (_, i) => ({ a: a0 + i * da, y: y0 + i * dy, w: 0.7, h: 1.8, ...opt }));
}

/**
 * Palácio: corpo nobre (15 m), frontispício com rosácea entre duas torretas e o
 * segundo corpo (27 m), menor, com torretas penduradas nos cantos.
 */
function palace(B) {
    // corpo nobre
    const W = 25;
    const D = 15;
    const z = -4.5;
    const H = 16;
    const zf = z + D / 2;
    const royal = (x, y, h, seed, w = 1.5) => ({ x, y, w, h, kind: 'gothic', tex: 'royal', seed });
    B.slab('stone', W, H, 1.1, [-10.2, -7.4, 7.4, 10.2].flatMap((x, i) => [royal(x, 8.6, 5.0, 0.26 + i * 0.05), { x, y: 3.4, w: 1.0, h: 2.6, kind: 'gothic', tex: 'lattice' }]), 0, 0, zf, 0);
    B.slab('stone', W, H, 1.1, [-9, -4.5, 0, 4.5, 9].map((x, i) => royal(x, 7.6, 5.0, 0.4 + i * 0.05)), 0, 0, z - D / 2, Math.PI);
    for (const s of [-1, 1]) B.slab('stone', D - 0.02, H, 1.1, [-4.4, 0, 4.4].map((x, i) => royal(x, 8.0, 5.0, 0.35 + i * 0.06)), s * W / 2, 0, z, s * Math.PI / 2);
    B.box('block', W + 0.4, 0.3, D + 0.4, 0, 7.4, z);
    B.box('block', W - 0.6, 0.3, D - 0.6, 0, H - 0.1, z);
    B.battlement(W, D, 0, H + 0.1, z);
    for (const x of [-8.8, 8.8]) B.buttress(x, 0, zf, 0, 13.4, { pin: true, w: 0.8, d: 0.9 });

    // frontispício: rosácea e três lancetas sob uma empena íngreme
    const FH = 21.5;
    const fz = 7.2;
    const FW = 9.4;
    const GH = 8.2;
    B.slab('stone', FW, FH, 1.2, [
        { x: 0, y: 17.0, w: 4.6, h: 4.6, kind: 'round', tex: 'rose', seed: 0.42 },
        ...[-2.7, 0, 2.7].map((x, i) => royal(x, 9.4, 6.4, 0.3 + i * 0.04, 1.7)),
        { x: 0, y: 23.4, w: 1.1, h: 2.6, kind: 'gothic', tex: 'lattice', seed: 0.6 }
    ], 0, 0, fz, 0, { gable: GH });
    for (const s of [-1, 1]) B.box('stone', 1.0, FH, fz - zf + 4, s * (FW / 2 - 0.5), FH / 2, (fz + zf) / 2 - 1.6);
    B.gableRoof(FW, GH, fz + 3.6, 0, FH, fz / 2 - 1.8, 0, { over: 0.7 });
    B.box('block', FW + 0.3, 0.3, 0.5, 0, 16.4, fz + 0.1);
    B.finial(0, FH + GH + 0.1, fz + 0.1, 1.25);
    for (const s of [-1, 1]) {
        B.tower({ x: s * 5.5, z: fz - 0.5, r: 1.35, h: 25, roof: 9, segs: 18, finialScale: 0.8, windows: spiral(4, 9.5, 3.7, s * 0.55, -s * 0.25, { w: 0.6, h: 1.6 }) });
        // cantos do corpo nobre
        B.tower({ x: s * 12.4, z: zf - 0.2, r: 2.0, h: 21, roof: 10, segs: 22, finialScale: 0.9, flag: s < 0, windows: spiral(4, 9, 2.9, s * 0.9, -s * 0.55) });
        B.tower({ x: s * 12.2, z: z - D / 2 + 0.4, r: 1.8, h: s < 0 ? 27 : 23.5, roof: 9.4, segs: 20, finialScale: 0.85, windows: spiral(4, 9, 3.6, s * 1.4, s * 0.5) });
    }

    // segundo corpo
    const W2 = 15.5;
    const D2 = 11;
    const z2 = -5.8;
    const H2 = 12;
    const f2 = z2 + D2 / 2;
    B.slab('stone', W2, H2, 0.9, [-5.8, 5.8].map((x, i) => royal(x, 4.6, 5.2, 0.5 + i * 0.06)), 0, H, f2, 0);
    B.slab('stone', W2, H2, 0.9, [-4.6, 0, 4.6].map((x, i) => royal(x, 4.2, 5.0, 0.52 + i * 0.05)), 0, H, z2 - D2 / 2, Math.PI);
    for (const s of [-1, 1]) B.slab('stone', D2 - 0.02, H2, 0.9, [-2.8, 2.8].map((x, i) => royal(x, 4.4, 5.0, 0.5 + i * 0.07)), s * W2 / 2, H, z2, s * Math.PI / 2);
    B.box('block', W2 + 0.7, 0.4, D2 + 0.7, 0, H + H2 - 0.2, z2);
    B.hipRoof(W2, D2, 8.4, 0, H + H2, z2);
    for (const s of [-1, 1]) {
        B.dormer(s * 5.2, H + H2 + 1.7, f2 - 0.55, 0, 1.15, 0.62);
        B.dormer(s * (W2 / 2 - 0.9), H + H2 + 1.9, z2 - 0.4, s * Math.PI / 2, 1.1, 0.66);
        B.tower({ x: s * (W2 / 2), z: f2, r: 1.25, h: 31.5, base: 21, hang: true, roof: 8.2, segs: 16, finialScale: 0.7, corbels: false, windows: spiral(2, 23.2, 4, s * 0.6, -s * 0.5, { w: 0.55, h: 1.6 }) });
        B.tower({ x: s * (W2 / 2 - 0.3), z: z2 - D2 / 2, r: 1.25, h: 33, base: 21, hang: true, roof: 8.2, segs: 16, finialScale: 0.7, corbels: false, windows: spiral(2, 24, 4, s * 2.2, s * 0.5, { w: 0.55, h: 1.6 }) });
    }
}

/**
 * Menagem: fuste que abre em galeria ameada (47 m), tambor de janelas altas, agulha de
 * 17 m e a estrela. Em volta dela sobem as torres menores que dão o contorno em leque.
 */
function donjon(B, R) {
    const x = 0;
    const z = -6.4;
    const r = 4.0;
    const y0 = 26;
    const g = 46;
    B.addUV('stone', xf(lathe([[r, y0], [r, g - 4.2], [r + 0.35, g - 3.4], [r + 1.05, g - 1.2], [r + 1.05, g], [r + 0.7, g], [r + 0.7, g - 0.9], [0, g - 0.9]], 36, { rRef: r }), x, 0, z));
    for (const yy of [35.6, g - 4.6]) {
        B.addUV('block', xf(lathe([[r + 0.02, yy], [r + 0.2, yy + 0.08], [r + 0.2, yy + 0.32], [r + 0.02, yy + 0.42]], 36, { rRef: r }), x, 0, z));
    }
    B.addUV('gold', xf(lathe([[r + 1.04, g - 1.05], [r + 1.17, g - 0.98], [r + 1.17, g - 0.8], [r + 1.04, g - 0.74]], 36, { tex: 1 }), x, 0, z));
    B.corbelRing(x, z, r + 0.6, g - 2.5, { h: 1.1, d: 0.9, pitch: 0.95 });
    B.merlonRing(x, z, r + 0.87, g, { h: 1.0, pitch: 1.75 });
    // tambor recuado, com coroa de janelas altas
    const r2 = 3.05;
    const t2 = 53;
    B.addUV('stone', xf(lathe([[r2, g - 0.9], [r2, t2 - 1], [r2 + 0.5, t2 - 0.3], [r2 + 0.5, t2], [r2 + 0.75, t2 + 0.02]], 30, { rRef: r2 }), x, 0, z));
    B.corbelRing(x, z, r2 + 0.3, t2 - 0.95, { h: 0.55, d: 0.45, pitch: 0.8 });
    for (let i = 0; i < 8; i++) B.towerWindow(x, z, r2, i * (TAU / 8), g + 1.4, 0.95, 3.4, 'royal', 0.72 + (i % 4) * 0.03);
    const top = B.cone(x, t2 + 0.04, z, r2, 17, { segs: 28, finial: 1.6 });
    for (let i = 0; i < 4; i++) {
        const a = i * (TAU / 4) + TAU / 8;
        B.dormer(x + Math.sin(a) * 3.3, t2 + 2.1, z + Math.cos(a) * 3.3, a, 0.8, 0.8);
    }
    R.star.set(x, top + 0.9, z);
    B.flag(x, top - 1.6, z, { pole: 0.4, len: 3.4, hgt: 1.6 });
    // janelas do fuste: três fiadas voltadas para fora, defasadas
    const rnd = seeded(5);
    for (const [yy, a0] of [[31.4, 0.42], [37.2, 0], [31.4, 0.42 + Math.PI], [37.2, Math.PI]]) {
        for (let i = -1; i <= 1; i++) B.towerWindow(x, z, r, a0 + i * 0.84, yy, 0.95, 2.5, i ? 'lattice' : 'royal', 0.6 + rnd() * 0.3);
    }

    const polar = (a, d) => ({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d });
    // torretas penduradas na menagem
    B.tower({ ...polar(0.98, r + 0.55), r: 1.15, base: 36.5, hang: true, h: 44.8, roof: 7.6, segs: 16, corbels: false, finialScale: 0.7, windows: spiral(2, 38, 3.4, 0.9, -0.5, { w: 0.5, h: 1.5 }) });
    B.tower({ ...polar(-0.98, r + 0.55), r: 1.25, base: 32.5, hang: true, h: 41, roof: 8, segs: 16, corbels: false, finialScale: 0.7, windows: spiral(2, 34, 3.4, -0.9, 0.5, { w: 0.5, h: 1.5 }) });
    // torres-irmãs, encostadas ao fuste e em alturas diferentes
    B.tower({ ...polar(-1.95, r + 1.2), r: 1.75, base: 27, h: 49.5, roof: 11, segs: 20, flag: true, windows: spiral(5, 36, 2.5, -1.4, 0.4, { w: 0.6, h: 1.7 }) });
    B.tower({ ...polar(2.05, r + 1.1), r: 1.5, base: 27, h: 45, roof: 9.6, segs: 18, finialScale: 0.8, windows: spiral(4, 34.5, 2.5, 1.5, -0.4, { w: 0.55, h: 1.6 }) });
    // torres laterais altas, com galeria
    B.tower({ x: -10.3, z: -7.2, r: 2.25, base: 16, h: 36.5, roof: 12, flag: true, windows: [...spiral(5, 19, 2.6, -0.2, -0.5), ...spiral(4, 33, 0, -0.6, 0.6, { w: 0.65, h: 1.7 })] });
    B.tower({ x: 10.4, z: -6.6, r: 2.05, base: 16, h: 32, roof: 11, flag: true, windows: [...spiral(4, 19, 2.6, 0.2, 0.5), ...spiral(3, 28.6, 0, 0, 0.6, { w: 0.65, h: 1.7 })] });
    B.tower({ x: -11.2, z: -4.2, r: 1.0, base: 24, hang: true, h: 30.5, roof: 6.6, segs: 14, corbels: false, finialScale: 0.6, windows: spiral(1, 26.4, 0, -0.4, 0, { w: 0.5, h: 1.5 }) });
    R.donjon = { x, z, r, top: top + 0.9, gallery: g };
}

/**
 * Passadiço entre uma torre lateral e o segundo corpo: um arco abatido,
 *   intradorso y(u) = y_imp + f·(1 − (2u/L)²)        (parábola, flecha f)
 */
function skyBridge(B, x0, x1, z, deck) {
    const L = x1 - x0;
    const cx = (x0 + x1) / 2;
    const s = new THREE.Shape();
    s.moveTo(-L / 2, deck - 3.4);
    for (let i = 1; i <= 12; i++) {
        const u = -L / 2 + (i / 12) * L;
        s.lineTo(u, deck - 3.4 + 2.5 * (1 - Math.pow((2 * u) / L, 2)));
    }
    s.lineTo(L / 2, deck);
    s.lineTo(-L / 2, deck);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false });
    g.translate(0, 0, -0.75);
    B.add('stone', xf(g, cx, 0, z));
    for (const sgn of [-1, 1]) B.box('stone', L, 0.8, 0.24, cx, deck + 0.4, z + sgn * 0.72);
}

/** Ala lateral: nave com rosácea, lancetas, telhado azul e flecha. `s` = lado (−1 oeste, +1 leste). */
function wing(B, s) {
    const cx = s * 15;
    const cz = 9;
    const W = 6.4;
    const L = 10.5;
    const H = 9.2;
    const RH = 6.4;
    B.slab('stone', W, H, 0.9, [{ x: 0, y: 5.6, w: 3.0, h: 3.0, kind: 'round', tex: 'rose', seed: 0.3 },
        { x: 0, y: 0.2, w: 1.6, h: 3.4, kind: 'gothic', frame: true }], cx, 0, cz + L / 2, 0, { gable: RH });
    B.box('wood', 1.6, 3.4, 0.12, cx, 1.7, cz + L / 2 - 0.45);
    B.slab('stone', W, H, 0.9, [], cx, 0, cz - L / 2, Math.PI, { gable: RH });
    for (const k of [-1, 1]) {
        B.slab('stone', L - 0.01, H, 0.9, [-3.2, 0, 3.2].map((x, i) => ({ x, y: 3.4, w: 1.1, h: 4.4, kind: 'gothic', tex: 'stained', seed: 0.25 + i * 0.05 })), cx + k * W / 2, 0, cz, k * Math.PI / 2);
        for (const u of [-1.6, 1.6]) B.buttress(cx + k * W / 2, 0, cz + u, k * Math.PI / 2, 8.4, { w: 0.7, d: 0.8 });
        B.pinnacle(cx + k * (W / 2 - 0.1), H - 0.4, cz + L / 2 - 0.2, 1.15);
    }
    B.gableRoof(W, RH, L + 0.9, cx, H, cz, 0, { over: 0.6 });
    // flecha sobre a cumeeira
    const fz = cz + 0.6;
    B.addUV('stone', xf(lathe([[0.85, -0.9], [0.85, 2.0], [1.1, 2.2], [1.1, 2.4]], 14, { tex: 1.5 }), cx, H + RH, fz));
    for (let i = 0; i < 4; i++) B.towerWindow(cx, fz, 0.85, i * (TAU / 4), H + RH + 0.35, 0.45, 1.3, 'lattice', 0.35);
    B.cone(cx, H + RH + 2.4, fz, 0.8, s < 0 ? 7.4 : 8.6, { segs: 14, finial: 0.7 });
    B.finial(cx, H + RH + 0.1, cz + L / 2 + 0.1, 0.8);
}

// ═══════════════════════════════════════════════════════════════════════════
// Castelo
// ═══════════════════════════════════════════════════════════════════════════

/**
 * @returns {{ group, glass, flagTime, lamps, anchors, setGlow(k), update(t) }}
 *   anchors (coordenadas locais do castelo): star, donjon, gate
 */
export function createCastle() {
    const B = new Builder(31);
    const R = { star: new THREE.Vector3(), gate: null, donjon: null };

    // --- muralha: torres nos vértices, lanços entre elas (o portão fica entre as torretas) ---
    const rnd = seeded(3);
    for (const t of WALL) {
        const out = Math.atan2(t.x, t.z);
        const windows = (t.gate
            ? [{ a: Math.sign(t.x) * 0.45, y: 5.2 }, { a: Math.sign(t.x) * 0.2, y: 9.2 }, { a: Math.sign(t.x) * 0.8, y: 12.0 }]
            : [{ a: out + 0.5, y: 4.8 }, { a: out - 0.6, y: 7.4 }, { a: out + 0.1, y: t.h - 3.6, w: 0.7, h: 1.6 }, { a: out + Math.PI * 0.9, y: 8.6 }]
        ).map((w) => ({ ...w, seed: 0.08 + rnd() * 0.5 }));
        B.tower({ ...t, windows, mat: t.gate ? 'stone' : 'rampart' });
    }
    for (let i = 0; i < WALL.length; i++) {
        const a = WALL[i];
        const b = WALL[(i + 1) % WALL.length];
        if (a.gate && b.gate) continue;
        // encurta o lanço para morrer dentro das torres
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const ra = a.r * 0.6;
        const rb = b.r * 0.6;
        curtain(B, a.x + (dx / len) * ra, a.z + (dz / len) * ra, b.x - (dx / len) * rb, b.z - (dz / len) * rb, { h: 6.8 });
    }

    gatehouse(B, R);
    palace(B);
    donjon(B, R);
    skyBridge(B, -8.6, -5.4, -7.2, 30.5);
    skyBridge(B, 5.4, 8.8, -6.6, 30);
    wing(B, -1);
    wing(B, 1);

    // --- materiais e malhas fundidas ---
    const wash = createWash();
    const mats = makeMaterials(wash);
    const scales = { stone: 3.2, rampart: 3.2, block: 2.6, slate: 4.2, wood: 2, gold: 1, iron: 1, dark: 1 };
    const geos = B.merged(scales);
    const group = new THREE.Group();
    group.name = 'castelo';
    for (const [key, geo] of Object.entries(geos)) {
        const mesh = new THREE.Mesh(geo, mats[key]);
        mesh.name = `castelo:${key}`;
        mesh.castShadow = key !== 'dark' && key !== 'iron';
        mesh.receiveShadow = true;
        group.add(mesh);
    }

    // --- vidros ---
    const glassMat = makeGlassMaterial();
    const glass = new THREE.Mesh(mergeGeometries(B.glass), glassMat);
    glass.name = 'castelo:vidros';
    group.add(glass);
    for (const g of B.glass) g.dispose();

    // --- bandeiras ---
    const flags = makeFlagMesh(B.flags);
    group.add(flags.mesh);

    // --- estrela do topo (malha própria: acende quando a fada a toca) ---
    const starGeo = new THREE.ExtrudeGeometry(starShape(1.35, 0.54, 8), { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
    starGeo.translate(0, 0, -0.11);
    const starMat = new THREE.MeshStandardMaterial({ color: 0xf2c45a, metalness: 1, roughness: 0.22, emissive: 0xffd27a, emissiveIntensity: 0.06 });
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.copy(R.star);
    star.name = 'castelo:estrela';
    group.add(star);

    return {
        group,
        star,
        lamps: B.lamps,
        anchors: R,
        /** k ∈ [0, 1]: fração de janelas acesas; os holofotes entram com k². */
        setGlow(k) {
            glassMat.uniforms.uGlow.value = k;
            wash.uWash.value = k * k;
        },
        /** Brilho da estrela do topo (0 apagada … 1 acesa). */
        setStar(k) {
            starMat.emissiveIntensity = 0.06 + k * 2.2;
        },
        update(t) {
            flags.time.value = t;
            glassMat.uniforms.uTime.value = t;
            wash.uTime.value = t;
            star.rotation.y = t * 0.4;
        }
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// Ponte de pedra sobre o lago
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Viaduto de pedra em arcos de volta perfeita, com tabuleiro em rampa.
 *   tabuleiro: y(u) = ay + (by − ay)·u/L
 *   arco i: raio = vão/2, imposta em y(u_i) − folga − raio (nunca abaixo de 0,6 m da água)
 * Pilares descem até `floor` (abaixo do leito), com talha-mares em cunha.
 *
 * @returns {{ group, lamps: Array<{x,y,z,size,color}> }}  (coordenadas de mundo)
 */
export function createStoneBridge({ ax, az, ay, bx, bz, by, floor = -9, width = 4.4, spans = 9 }) {
    const B = new Builder(57);
    const dx = bx - ax;
    const dz = bz - az;
    const L = Math.hypot(dx, dz);
    const ry = Math.atan2(-dz, dx); // +X local → direção A→B
    const deckY = (u) => ay + ((by - ay) * u) / L;
    const pier = 2.3;
    const abut = 4.5;
    const span = (L - 2 * abut - pier * (spans - 1)) / spans;
    const s = new THREE.Shape();
    s.moveTo(0, floor);
    s.lineTo(abut, floor);
    let u = abut;
    for (let i = 0; i < spans; i++) {
        const r = span / 2;
        const ys = Math.max(0.6, deckY(u + r) - 1.25 - r);
        s.lineTo(u, ys);
        s.absarc(u + r, ys, r, Math.PI, 0, true);
        s.lineTo(u + span, floor);
        u += span;
        if (i < spans - 1) {
            s.lineTo(u + pier, floor);
            u += pier;
        }
    }
    s.lineTo(L, floor);
    s.lineTo(L, deckY(L));
    s.lineTo(0, deckY(0));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -width / 2);
    B.add('stone', xf(g, ax, 0, az, ry));

    const world = (uu, y, w) => [ax + Math.cos(ry) * uu + Math.sin(ry) * w, y, az - Math.sin(ry) * uu + Math.cos(ry) * w];
    const slope = Math.atan2(by - ay, L);
    // tabuleiro (lajes), cordão e parapeitos acompanham a rampa
    B.box('block', L, 0.22, width + 0.5, ...world(L / 2, deckY(L / 2) + 0.02, 0), ry, 0, slope);
    for (const sgn of [-1, 1]) {
        B.box('stone', L, 1.0, 0.4, ...world(L / 2, deckY(L / 2) + 0.6, sgn * (width / 2 + 0.02)), ry, 0, slope);
        B.box('block', L, 0.14, 0.56, ...world(L / 2, deckY(L / 2) + 1.14, sgn * (width / 2 + 0.02)), ry, 0, slope);
    }
    // talha-mares e lampiões sobre cada pilar
    const lamps = [];
    u = abut + span;
    for (let i = 0; i < spans - 1; i++) {
        const uc = u + pier / 2;
        for (const sgn of [-1, 1]) {
            const [px, , pz] = world(uc, 0, sgn * (width / 2 + 0.2));
            B.addUV('block', xf(lathe([[1.5, floor], [1.5, deckY(uc) - 3.4], [0.2, deckY(uc) - 1.6]], 3, { tex: 2.4, flat: true }), px, 0, pz, ry + (sgn > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI / 6));
        }
        if (i % 2 === 0) {
            for (const sgn of [-1, 1]) {
                const [lx, ly, lz] = world(uc, deckY(uc) + 1.2, sgn * (width / 2 + 0.02));
                B.addUV('iron', xf(lathe([[0.09, 0], [0.05, 0.2], [0.04, 2.3], [0.16, 2.4], [0.16, 2.44]], 6, { tex: 1 }), lx, ly, lz));
                B.box('iron', 0.34, 0.06, 0.34, lx, ly + 2.98, lz);
                B.addUV('iron', xf(lathe([[0.2, 0], [0.0, 0.22]], 4, { tex: 1, flat: true }), lx, ly + 3.0, lz, Math.PI / 4));
                lamps.push({ x: lx, y: ly + 2.7, z: lz, size: 1.25, color: 0xffb25a });
            }
        }
        u += pier + span;
    }
    const mats = makeMaterials();
    const geos = B.merged({ stone: 3.2, block: 2.6 });
    const group = new THREE.Group();
    group.name = 'ponte';
    for (const [key, geo] of Object.entries(geos)) {
        const mesh = new THREE.Mesh(geo, mats[key]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
    }
    return { group, lamps, length: L, deckY, world };
}

// ═══════════════════════════════════════════════════════════════════════════
// Aldeia distante
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Carpintaria e cantaria de uma casa: embasamento de pedra, montantes, escoras,
 * empena, caixilho com peitoril e folhas de madeira em cada janela, porta com
 * degrau e alpendre. Cada fachada usa u (ao longo), v (altura) e d (para fora).
 */
function hamletDetails(B, { at, ry, w, l, h, rh, front, side }) {
    const face = (f, len, half) => (bucket, bw, bh, bd, u, v, d, rz = 0) => {
        const p = f === 0 ? at(u, v, half + d) : f === 2 ? at(-u, v, -half - d) : f === 1 ? at(half + d, v, -u) : at(-half - d, v, u);
        B.box(bucket, bw, bh, bd, ...p, ry + f * Math.PI / 2, 0, rz);
    };
    const window = (put, q, door) => {
        const y = q.y - 1.5;
        put('wood', q.w + 0.3, 0.12, 0.16, q.x, y + q.h + 0.05, 0.05);
        put('wood', q.w + 0.42, 0.1, 0.3, q.x, y - 0.06, 0.1);
        for (const s of [-1, 1]) {
            put('wood', 0.1, q.h, 0.14, q.x + s * (q.w / 2 + 0.05), y + q.h / 2, 0.04);
            // a folha de dentro bateria na porta
            if (door && y < 2 && Math.abs(q.x + s * q.w) < 0.95) continue;
            put('wood', q.w * 0.52, q.h + 0.06, 0.05, q.x + s * (q.w * 0.76 + 0.14), y + q.h / 2, 0.05);
        }
    };
    const walls = [[0, w, l / 2, front], [2, w, l / 2, [{ x: 0, y: 2.4, w: 0.8, h: 1 }]], [1, l, w / 2, side], [3, l, w / 2, side]];
    const rail = h * 0.52;
    for (const [f, len, half, wins] of walls) {
        const put = face(f, len, half);
        put('block', len + 0.26, 2.05, 0.16, 0, -0.475, 0.05);
        put('stone', len + 0.34, 0.12, 0.26, 0, 0.6, 0.06);
        for (const q of wins) window(put, q, f === 0);
        // escoras em "K" nos cantos, do frechal ao cunhal
        const bh = h - rail, a = Math.atan2(bh, 1.15), size = Math.hypot(bh, 1.15);
        for (const s of [-1, 1]) put('wood', size, 0.17, 0.13, s * (len / 2 - 0.68), rail + bh / 2, 0.03, s * a);
        const n = Math.max(1, Math.round(len / 2.6));
        for (let i = 1; i < n; i++) put('wood', 0.17, h - rail, 0.14, -len / 2 + i * (len / n), (h + rail) / 2, 0.03);
        if (f === 1 || f === 3) put('wood', len, 0.22, 0.2, 0, h - 0.1, 0.02);
        else {
            put('wood', 0.18, rh * 0.92, 0.14, 0, h + rh * 0.46, 0.03);
            put('wood', w * 0.5, 0.17, 0.14, 0, h + rh * 0.48, 0.04);
            const g = Math.atan2(rh, w / 2), gl = Math.hypot(rh, w / 2);
            for (const s of [-1, 1]) put('wood', gl, 0.2, 0.16, s * w * 0.25, h + rh * 0.5 - 0.12, 0.04, -s * g);
        }
    }
    const put = face(0, w, l / 2);
    put('wood', 0.96, 1.95, 0.12, 0, 0.98, 0.14);
    for (const s of [-1, 1]) put('wood', 0.15, 2.1, 0.24, s * 0.56, 1.05, 0.14);
    for (const y of [0.45, 1.5]) put('iron', 0.8, 0.07, 0.05, 0, y, 0.21);
    put('block', 1.7, 0.5, 0.9, 0, -0.12, 0.5);
    put('tile', 1.9, 0.1, 0.5, 0, 2.26, 0.34);
    put('wood', 1.7, 0.12, 0.14, 0, 2.12, 0.5);
}

/**
 * Casario de enxaimel na margem leste: reboco, vigas de madeira, telha de barro,
 * chaminés e janelas acesas; uma igrejinha com torre sineira fecha o conjunto.
 * Fica a ~150–250 m da câmera: a geometria é simples, mas tem empena, beiral e
 * vãos recortados de verdade.
 *
 * @param {Array<{x,y,z,ry,w,l,h,church?}>} houses  (coordenadas de mundo; y = chão)
 * @returns {{ group, lamps }}
 */
export function createHamlet(houses) {
    const B = new Builder(91);
    for (const o of houses) {
        const { x, y, z, ry, w, l, h } = o;
        const c = Math.cos(ry);
        const s = Math.sin(ry);
        const at = (u, v, d) => [x + c * u + s * d, y + v, z - s * u + c * d];
        const rh = w * 0.62;
        const win = (wx, wy) => ({ x: wx, y: wy, w: 0.8, h: 1.0, kind: 'rect', tex: 'house', frame: false, seed: B.rnd() * 0.4 });
        const front = [win(-w * 0.26, 2.3), win(w * 0.26, 2.3)];
        if (h > 4.2) front.push(win(0, 4.6));
        // empenas (frente/fundo) e panos laterais; 1,5 m enterrado para acompanhar o declive
        B.slab(o.church ? 'stone' : 'plaster', w, h + 1.5, 0.35, front, ...at(0, -1.5, l / 2), ry, { gable: rh });
        B.slab(o.church ? 'stone' : 'plaster', w, h + 1.5, 0.35, [win(0, 2.4)], ...at(0, -1.5, -l / 2), ry + Math.PI, { gable: rh });
        const side = [];
        for (let i = 0; i < Math.max(1, Math.round(l / 3.2)); i++) side.push(win(-l / 2 + (i + 0.5) * (l / Math.max(1, Math.round(l / 3.2))), 2.3));
        B.slab(o.church ? 'stone' : 'plaster', l - 0.02, h + 1.5, 0.35, side, ...at(w / 2, -1.5, 0), ry + Math.PI / 2);
        B.slab(o.church ? 'stone' : 'plaster', l - 0.02, h + 1.5, 0.35, side.map((q) => ({ ...q, seed: B.rnd() * 0.4 })), ...at(-w / 2, -1.5, 0), ry - Math.PI / 2);
        B.gableRoof(w, rh, l + 0.9, ...at(0, h, 0), ry, { over: 0.5, thick: 0.2, bucket: 'tile' });
        if (!o.church) {
            // enxaimel: cunhais, frechal e travessas
            for (const sx of [-1, 1]) {
                for (const sz of [-1, 1]) B.box('wood', 0.24, h + 0.2, 0.24, ...at(sx * (w / 2 - 0.02), h / 2, sz * (l / 2 - 0.02)), ry);
                B.box('wood', 0.2, 0.22, l, ...at(sx * (w / 2 + 0.02), h * 0.52, 0), ry);
            }
            for (const sz of [-1, 1]) {
                B.box('wood', w, 0.22, 0.2, ...at(0, h * 0.52, sz * (l / 2 + 0.02)), ry);
                B.box('wood', w, 0.22, 0.2, ...at(0, h, sz * (l / 2 + 0.02)), ry);
            }
            B.box('block', 0.8, rh + 1.6, 0.8, ...at(w * 0.2, h + rh * 0.5, -l * 0.2), ry);
            hamletDetails(B, { at, ry, w, l, h, rh, front, side });
            B.lamp(...at(0.9, 2.2, l / 2 + 0.5), 0.9, 0xffa040);
        } else {
            // torre sineira com agulha de telha
            const [tx, ty, tz] = at(0, 0, l / 2 + 1.6);
            B.box('stone', 3.2, h + rh + 6, 3.2, tx, ty + (h + rh + 6) / 2 - 1.5, tz, ry);
            B.addUV('tile', xf(lathe([[2.5, 0], [1.9, 0.7], [0.6, 4.6], [0.05, 7.4]], 4, { tex: 2.2, flat: true }), tx, ty + h + rh + 4.4, tz, ry + Math.PI / 4));
            B.finial(tx, ty + h + rh + 11.7, tz, 0.7);
            B.glassPane(0, 0, 0.9, 1.6, 'gothic', 'lattice', (g) => xf(g, ...at(0, h + rh + 1.4, l / 2 + 3.22), ry), 0.2);
            B.lamp(tx, ty + h + rh + 2.2, tz + 1.7, 1.2, 0xffb860);
        }
    }
    const mats = hamletMaterials();
    const geos = B.merged({ plaster: 3, tile: 2.2, wood: 2, block: 2.6, stone: 3.2 });
    const group = new THREE.Group();
    group.name = 'aldeia';
    for (const [key, geo] of Object.entries(geos)) {
        const mesh = new THREE.Mesh(geo, mats[key]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
    }
    const glassMat = makeGlassMaterial();
    glassMat.uniforms.uGlow.value = 1;
    glassMat.uniforms.uGain.value = 1.5;
    if (B.glass.length) group.add(new THREE.Mesh(mergeGeometries(B.glass), glassMat));
    return { group, lamps: B.lamps, glass: glassMat };
}
