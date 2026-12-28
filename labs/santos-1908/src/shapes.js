/**
 * shapes — peças de construção que o kit não tem: perfis extrudados (molduras, trilhos, cornijas),
 * paredes com vão de verdade, sombreamento por vértice e instâncias de um lote inteiro.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

/** Perfil fechado [[x, y], …] (anti-horário visto de +Z) extrudado de z0 a z1, faces planas. */
export function prism(profile, z0, z1, caps = true) {
    const pos = [];
    const n = profile.length;
    for (let i = 0; i < n; i++) {
        const [ax, ay] = profile[i];
        const [bx, by] = profile[(i + 1) % n];
        pos.push(ax, ay, z1, ax, ay, z0, bx, by, z0, ax, ay, z1, bx, by, z0, bx, by, z1);
    }
    if (caps) {
        const pts = profile.map(([x, y]) => new THREE.Vector2(x, y));
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) {
            for (const i of [a, b, c]) pos.push(profile[i][0], profile[i][1], z1);
            for (const i of [a, c, b]) pos.push(profile[i][0], profile[i][1], z0);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
}

/** Contorno de arco (verga curva): largura w, altura total h, flecha r do arco (r = w/2 → pleno). */
export function archPath(w, h, rise = w / 2, seg = 8, x = 0, y = 0, path = new THREE.Path()) {
    const hw = w / 2;
    const R = (hw * hw + rise * rise) / (2 * rise);
    const a = Math.asin(Math.min(1, hw / R));
    path.moveTo(x - hw, y);
    path.lineTo(x - hw, y + h - rise);
    for (let i = 1; i < seg; i++) {
        const t = -a + (2 * a * i) / seg;
        path.lineTo(x + Math.sin(t) * R, y + h - R + Math.cos(t) * R);
    }
    path.lineTo(x + hw, y + h - rise);
    path.lineTo(x + hw, y);
    path.closePath();
    return path;
}

/** Perfil corrido em trechos curtos: triângulo de centenas de metros perde precisão de profundidade e vaza na frente do que está perto. */
export function run(profile, z0, z1, step = 14) {
    const n = Math.max(1, Math.ceil((z1 - z0) / step));
    return merge(Array.from({ length: n }, (_, i) => prism(profile, z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n, false)));
}

/** Parede no plano XY com espessura em Z (0 → depth). `holes`: lista de THREE.Path. */
export function wall(outline, holes, depth) {
    const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes = holes;
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
}

/** Moldura de vão: anel entre o arco interno e o externo, saliente da parede. */
export function archTrim(w, h, rise, t, depth, seg = 8) {
    const out = archPath(w + 2 * t, h + t, rise * (1 + (2 * t) / w), seg, 0, 0, new THREE.Shape());
    out.holes = [archPath(w, h, rise, seg, 0, -0.001)];
    // o vão chega ao chão: contorno único em U evita aresta coincidente
    const a = archPath(w + 2 * t, h + t, rise * (1 + (2 * t) / w), seg).getPoints();
    const b = archPath(w, h, rise, seg).getPoints();
    const u = dedupe(a).concat(dedupe(b).reverse());
    const s = new THREE.Shape(u);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
}

function dedupe(pts) {
    const out = pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 1e-5);
    if (out[0].distanceTo(out[out.length - 1]) < 1e-5) out.pop();
    return out;
}

/** Cor de vértice = cor × fator(x, y, z). Serve de oclusão e de sujeira localizada. */
export function shade(geo, color, fn) {
    _c.set(color);
    const p = geo.attributes.position;
    const a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
        const k = fn(p.getX(i), p.getY(i), p.getZ(i));
        a[i * 3] = _c.r * k;
        a[i * 3 + 1] = _c.g * k;
        a[i * 3 + 2] = _c.b * k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return geo;
}

/** Tubo ao longo de pontos [[x, y, z, r], …]. */
export function tube(pts, seg = 6, closed = false) {
    const pos = [];
    const uv = [];
    const idx = [];
    const n = pts.length;
    const t = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const ref = new THREE.Vector3();
    let len = 0;
    for (let i = 0; i < n; i++) {
        const p0 = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
        const p1 = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        t.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
        if (!i) ref.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
        a.crossVectors(ref, t).normalize();
        b.crossVectors(t, a).normalize();
        ref.copy(b);
        if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
        for (let k = 0; k <= seg; k++) {
            const w = (k / seg) * Math.PI * 2;
            const r = pts[i][3];
            pos.push(pts[i][0] + (a.x * Math.cos(w) + b.x * Math.sin(w)) * r, pts[i][1] + (a.y * Math.cos(w) + b.y * Math.sin(w)) * r, pts[i][2] + (a.z * Math.cos(w) + b.z * Math.sin(w)) * r);
            uv.push(k / seg, len);
        }
    }
    const m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
        for (let k = 0; k < seg; k++) {
            const p = i * (seg + 1) + k;
            const q = ((i + 1) % n) * (seg + 1) + k;
            idx.push(p, p + 1, q, q, p + 1, q + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

export function matrixOf(o, out = new THREE.Matrix4()) {
    const s = o.s ?? 1;
    return out.compose(_p.set(o.x, o.y || 0, o.z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), _s.set(o.sx ?? s, o.sy ?? s, o.sz ?? s));
}

/** Transforma um lote (Batch) em InstancedMesh, um por material, com a mesma lista de lugares. */
export function spread(batch, list, scene, { name = 'lote', cast = true, dynamic = false } = {}) {
    const g = batch.build(null, { name });
    const out = [];
    for (const m of g.children.slice()) {
        const im = new THREE.InstancedMesh(m.geometry, m.material, list.length);
        im.name = m.name;
        im.castShadow = cast;
        im.receiveShadow = true;
        list.forEach((o, i) => im.setMatrixAt(i, o.isMatrix4 ? o : matrixOf(o, _m)));
        if (dynamic) {
            im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            im.frustumCulled = false;
        } else im.computeBoundingSphere();
        scene.add(im);
        out.push(im);
    }
    return out;
}

export function merge(list) {
    const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const g of flat) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const uv = flat.every((g) => g.attributes.uv);
    const col = flat.every((g) => g.attributes.color);
    for (const g of flat) {
        if (!uv) g.deleteAttribute('uv');
        if (!col) g.deleteAttribute('color');
    }
    return mergeGeometries(flat);
}
