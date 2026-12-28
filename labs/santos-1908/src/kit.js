/**
 * kit — materiais PBR do lab e ajudantes de modelagem.
 *
 * Batch: junta geometrias por material e funde tudo no final (1 draw call por
 * material por módulo). Cada peça entra já posicionada, com UV em metros
 * (applyWorldUV) e cor de vértice, então o custo de cena fica previsível.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { applyWorldUV, paint, normalizeForMerge } from '../../shared/gfx/core.js';
import { surface, weather } from './surface.js';

export function createMats() {
    // textura escura de foto: ganho que leva o albedo médio à refletância real do material
    const white = (k) => new THREE.Color().setRGB(k, k, k);
    const std = (color, roughness = 0.7, metalness = 0, extra = {}, wear = {}) =>
        weather(new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...extra }), { macro: 0.1, ...wear });
    return {
        brick: surface('own:tijolo', { size: 2, streak: 0.22, macro: 0.2 }),
        ashlar: surface('own:granito', { size: [3.2, 2], streak: 0.25, macro: 0.2 }),
        // muro do cais: algas e umidade até a maré alta
        quayWall: surface('own:granito', { size: [3.2, 2], streak: 0.35, macro: 0.3, wet: [0.3, 1.5, 1] }),
        cobble: surface('cobblestone_floor_08', { size: 2.6, macro: 0.3, puddle: 0.05, color: 0xb9b2a4 }),
        street: surface('mossy_cobblestone', { size: 2.4, macro: 0.3, puddle: 0.13, color: 0xd6cdbb }),
        plaster: surface('own:cal', { size: 6, streak: 0.28, macro: 0.16 }),
        plasterClean: surface('plastered_wall_04', { size: 4, streak: 0.2, macro: 0.14, color: white(2.9) }),
        plasterOld: surface('rough_plaster_03', { size: 3, streak: 0.24, macro: 0.2, color: white(2.3) }),
        roof: surface('own:marselha', { size: [2, 2.04], macro: 0.26 }),
        roofOld: surface('own:capacanal', { size: [1.98, 2], macro: 0.3 }),
        wood: surface('weathered_brown_planks', { size: 1.8, macro: 0.14, color: white(1.5) }),
        woodDark: surface('dark_wooden_planks', { size: 2, macro: 0.14, color: white(1.5) }),
        deck: surface('own:conves', { size: [2.08, 4.16], macro: 0.16 }),
        hull: surface('own:costado', { size: [7.2, 4.8], streak: 0.2, macro: 0.2, side: THREE.DoubleSide, env: 0.9 }),
        steel: surface('own:costado', { size: [7.2, 4.8], streak: 0.16, macro: 0.12, metal: 0.1 }),
        zinc: surface('own:zinco', { size: [1.52, 2.4], metal: 0.25, side: THREE.DoubleSide, macro: 0.14 }),
        burlap: surface('own:juta', { size: 0.44, macro: 0.12 }),
        canvas: std(0xffffff, 0.92, 0, { side: THREE.DoubleSide }),
        earth: surface('dirt_floor', { size: 3, macro: 0.3, puddle: 0.16, color: 0x9aa0a4 }),
        rock: surface('mossy_rock', { size: 3, macro: 0.2 }),
        rust: surface('rusty_metal_02', { size: 1.4, macro: 0.1, metal: 0.2 }),
        leather: surface('brown_leather', { size: 0.6, macro: 0.05 }),
        iron: std(0xffffff, 0.52, 0.35),
        paint: std(0xffffff, 0.55, 0),
        brass: std(0xffffff, 0.3, 0.9),
        glass: std(0xffffff, 0.08, 0.1, { envMapIntensity: 1.6 }, { macro: 0 }),
        rope: std(0xffffff, 0.95, 0),
        glow: new THREE.MeshStandardMaterial({ color: 0x2a2014, emissive: 0xffb45a, emissiveIntensity: 0.22, roughness: 0.4 })
    };
}

export class Batch {
    constructor(mats) {
        this.mats = mats;
        this.bins = new Map();
    }

    /**
     * @param {string} key      material (chave de createMats)
     * @param {THREE.BufferGeometry} geo  já em coordenadas finais do grupo
     * @param {number} [color]  cor de vértice (tinge o mapa)
     * @param {number} [uv]     > 0 projeta o UV em metros no tamanho natural do ladrilho (0 = mantém o próprio)
     */
    add(key, geo, color = 0xffffff, uv = 0) {
        if (!geo) return this;
        if (uv > 0) {
            applyWorldUV(geo, 1);
            const [sx, sy] = this.mats[key].userData.size || [uv, uv];
            const a = geo.attributes.uv.array;
            for (let i = 0; i < a.length; i += 2) { a[i] /= sx; a[i + 1] /= sy; }
        }
        if (!geo.attributes.color) paint(geo, color);
        if (!this.bins.has(key)) this.bins.set(key, []);
        this.bins.get(key).push(geo);
        return this;
    }

    build(parent, { cast = true, receive = true, name = 'batch' } = {}) {
        const group = parent || new THREE.Group();
        for (const [key, list] of this.bins) {
            const merged = mergeGeometries(normalizeForMerge(list));
            list.forEach((g) => g.dispose());
            if (!merged) continue;
            merged.computeBoundingSphere();
            const mesh = new THREE.Mesh(merged, this.mats[key]);
            mesh.castShadow = cast;
            mesh.receiveShadow = receive;
            mesh.name = `${name}:${key}`;
            group.add(mesh);
        }
        this.bins.clear();
        return group;
    }
}

// ---------- geometria ----------
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** Caixa com base em y (não centrada em Y). */
export function box(w, h, d, x = 0, y = 0, z = 0, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return g;
}

/** Caixa chanfrada (base em y). */
export function rbox(w, h, d, x = 0, y = 0, z = 0, r = 0.06, ry = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
    g.translate(0, h / 2, 0);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return g;
}

/** Cilindro/tronco de cone com base em y. */
export function cyl(r0, r1, h, x = 0, y = 0, z = 0, seg = 12, open = false) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open);
    g.translate(x, y + h / 2, z);
    return g;
}

/** Barra cilíndrica entre dois pontos. */
export function bar(a, b, r = 0.05, seg = 6, r2 = r) {
    const d = _v.subVectors(b, a);
    const len = d.length();
    const g = new THREE.CylinderGeometry(r2, r, len, seg, 1);
    _q.setFromUnitVectors(UP, d.clone().normalize());
    _m.compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), _q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(_m);
    return g;
}

export const P = (x, y, z) => new THREE.Vector3(x, y, z);

/** Cabo em catenária entre dois pontos (flecha `sag`). */
export function cable(a, b, sag = 1, r = 0.04, n = 8) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = new THREE.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        pts.push(p);
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 5, false);
}

/** Torneado: perfil [[raio, y], …]. */
export function lathe(profile, seg = 16, x = 0, y = 0, z = 0) {
    const g = new THREE.LatheGeometry(profile.map(([r, yy]) => new THREE.Vector2(r, yy)), seg);
    g.translate(x, y, z);
    return g;
}

export function xform(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(s, s, s));
    g.applyMatrix4(_m);
    return g;
}

/**
 * Telhado de duas águas. Cumeeira ao longo de Z (ou X se ridgeX).
 * UV: u = ao longo da cumeeira, v = descida da água (telha capa-canal corre para o beiral).
 * Retorna { roof, gables } — empenas vão no material da parede.
 */
export function gableRoof(span, len, rise, over = 0.6, ridgeX = false) {
    const hs = span / 2 + over;
    const hl = len / 2 + over;
    const slope = Math.hypot(hs, rise * (hs / (span / 2)));
    const yEave = -rise * (over / (span / 2));
    const pos = [];
    const uv = [];
    const quad = (a, b, c, d, uvs) => {
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        uv.push(...uvs[0], ...uvs[1], ...uvs[2], ...uvs[0], ...uvs[2], ...uvs[3]);
    };
    const U = (2 * hl) / 2.4;
    const Vv = slope / 2.4;
    // água +X
    quad([0, rise, -hl], [0, rise, hl], [hs, yEave, hl], [hs, yEave, -hl], [[0, 0], [U, 0], [U, Vv], [0, Vv]]);
    // água −X
    quad([0, rise, hl], [0, rise, -hl], [-hs, yEave, -hl], [-hs, yEave, hl], [[0, 0], [U, 0], [U, Vv], [0, Vv]]);
    const roof = new THREE.BufferGeometry();
    roof.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    roof.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    roof.computeVertexNormals();
    const gp = [];
    const h2 = span / 2;
    const l2 = len / 2;
    gp.push(-h2, 0, l2, h2, 0, l2, 0, rise, l2, h2, 0, -l2, -h2, 0, -l2, 0, rise, -l2);
    const gables = new THREE.BufferGeometry();
    gables.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gables.computeVertexNormals();
    if (ridgeX) {
        roof.rotateY(Math.PI / 2);
        gables.rotateY(Math.PI / 2);
    }
    return { roof, gables };
}

