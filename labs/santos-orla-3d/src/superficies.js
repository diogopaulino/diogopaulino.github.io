/**
 * A grade de pedestres guarda uma ocupação por coluna, sem a altura de
 * cada obstáculo. Para os disparos conservamos o vão e a face atingida.
 * Um bloco de 64 triângulos custa seis floats (0,375 byte por triângulo).
 * O índice pertence à geometria do setor e sai da memória junto com ela.
 */
import * as THREE from 'three';
import { MAT } from './fachada.js';
import { onIsland, worldGroundY, seaDepth, unwarpZ } from './config.js';

const STRIDE = 3 * 64;
const ranges = new WeakMap();
const box = new THREE.Box3(), a = new THREE.Vector3(), b = a.clone(), c = a.clone();
const p = a.clone(), q = a.clone(), ab = a.clone(), ac = a.clone();
const inverse = new THREE.Matrix4(), local = new THREE.Ray(), normals = new THREE.Matrix3();

export function indexSurface(mesh) {
    const g = mesh.geometry;
    if (!mesh.isMesh || mesh.isInstancedMesh || g.isInstancedBufferGeometry || !g.attributes.position) return false;
    if (ranges.has(g)) return true;
    const pos = g.attributes.position, ix = g.index?.array;
    const end = ix?.length ?? pos.count;
    const blocks = new Float32Array(Math.ceil(end / STRIDE) * 6);
    if (!g.boundingBox) g.computeBoundingBox();
    for (let i = 0, j = 0; i < end; i += STRIDE, j += 6) {
        const stop = Math.min(i + STRIDE, end);
        let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let k = i; k < stop; k++) {
            const v = ix ? ix[k] : k;
            const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
            x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
            x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
        }
        blocks[j] = x0; blocks[j+1] = y0; blocks[j+2] = z0;
        blocks[j+3] = x1; blocks[j+4] = y1; blocks[j+5] = z1;
    }
    ranges.set(g, blocks);
    return true;
}

function materialOf(g, vertex) {
    const { uv, aSurf, aMat } = g.attributes;
    if (aSurf && uv?.getX(vertex) >= 1.5) return 'wood';
    if (aMat) {
        const type = Math.round(aMat.getX(vertex) * 255);
        if (type === MAT.glass || type === MAT.mirror) return 'glass';
        if (type === MAT.metal || type === MAT.grille || type === MAT.ac) return 'metal';
        if (type === MAT.wood) return 'wood';
    }
    if (!aSurf) return 'wall';
    if (aSurf.getY(vertex) > .32) return 'metal';
    if (aSurf.getX(vertex) < .095) return 'glass';
    if (Math.abs(aSurf.getX(vertex) - .92) < .003) return 'cloth';
    return 'wall';
}

// A busca inclui faces vistas por trás. A normal do impacto sempre aponta
// para o lado de entrada. Testar o índice atual respeita móveis removidos.
export function touchMesh(ray, mesh, limit, from = 0, to = Infinity) {
    if (!mesh.visible) return null;
    const g = mesh.geometry, blocks = ranges.get(g);
    const pos = g.attributes.position, ix = g.index?.array;
    const count = ix?.length ?? pos.count;
    if (!count) return null;
    if (!blocks) mesh.updateWorldMatrix(true, false);
    local.copy(ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    if (blocks && !local.intersectsBox(g.boundingBox)) return null;
    const start = Math.max(from, g.drawRange.start);
    const end = Math.min(to, count, g.drawRange.start + g.drawRange.count);
    let nearest = -1, distance = limit;
    const step = blocks ? STRIDE : count;
    for (let i = Math.floor(start / step) * step; i < end; i += step) {
        if (blocks) {
            const j = i / STRIDE * 6;
            box.min.fromArray(blocks, j);
            box.max.fromArray(blocks, j + 3);
            if (!local.intersectBox(box, p)) continue;
            if (distance < Infinity && !box.containsPoint(local.origin) &&
                p.applyMatrix4(mesh.matrixWorld).distanceToSquared(ray.origin) > distance * distance + .001) continue;
        }
        const stop = Math.min(end, i + step);
        for (let k = Math.max(i, start); k < stop; k += 3) {
            const ia = ix ? ix[k] : k, ib = ix ? ix[k+1] : k+1, ic = ix ? ix[k+2] : k+2;
            if (ia === ib) continue;
            a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
            if (!local.intersectTriangle(a, b, c, false, p)) continue;
            const d = q.copy(p).applyMatrix4(mesh.matrixWorld).distanceTo(ray.origin);
            if (d < .002 || d > distance) continue;
            nearest = k;
            distance = d;
        }
    }
    if (nearest < 0) return null;
    const i = nearest, ia = ix ? ix[i] : i;
    a.fromBufferAttribute(pos, ia);
    b.fromBufferAttribute(pos, ix ? ix[i+1] : i+1);
    c.fromBufferAttribute(pos, ix ? ix[i+2] : i+2);
    const normal = new THREE.Vector3().crossVectors(ab.subVectors(b,a), ac.subVectors(c,a))
        .applyNormalMatrix(normals.getNormalMatrix(mesh.matrixWorld));
    if (normal.dot(ray.direction) > 0) normal.negate();
    const part = g.userData.fragile?.find(r => i >= r.start && i < r.end);
    const moving = g.userData.removable?.find(r => i >= r.start && i < r.end);
    const kind = part?.kind ?? materialOf(g, ia);
    return { distance, normal, kind, mesh, index: i, part, moving };
}

function trunk(ray, t, limit) {
    const { origin: o, direction: d } = ray;
    const x = o.x - t.x, z = o.z - t.z, l = d.x*d.x + d.z*d.z;
    const k = x*d.x + z*d.z, disc = k*k - l * (x*x + z*z - t.r*t.r);
    if (l < 1e-8 || k > 0 || disc < 0) return null;
    const distance = (-k - Math.sqrt(disc)) / l;
    if (distance < 0 || distance > limit) return null;
    const y = o.y + d.y * distance - worldGroundY(t.x, t.z);
    if (y < 0 || y > 5.5) return null;
    return { distance, kind: 'wood', normal: new THREE.Vector3(x+d.x*distance, 0, z+d.z*distance).normalize() };
}

/** null indica linha livre. undefined mantém o teste clássico para a ilha
 * e para espaços que ainda não têm a geometria montada. */
export function shotSurface(world, ray, limit) {
    if (onIsland(ray.origin.z)) {
        const island = world.parts?.palmas;
        if (!island?.surfaces) return;
        let hit = null;
        for (const mesh of island.surfaces) {
            const h = touchMesh(ray, mesh, limit);
            if (h) { hit = h; limit = h.distance; }
        }
        for (const tree of island.trees) {
            const h = trunk(ray, tree, limit);
            if (h) { hit = h; limit = h.distance; }
        }
        return hit;
    }
    if (!world.sectors?.around) return;
    const sectors = world.sectors.around(ray.origin.x, 1);
    if (!sectors.some(s => s.surfaces)) return;
    let hit = null;
    for (const s of sectors) {
        if (!s.surfaces) continue;
        for (const mesh of s.surfaces) {
            const h = touchMesh(ray, mesh, limit);
            if (h) { hit = h; limit = h.distance; }
        }
        for (const mesh of s.group.children) {
            if (!mesh.userData.fallen) continue;
            const h = touchMesh(ray, mesh, limit);
            if (h) { hit = h; limit = h.distance; }
        }
        for (const tree of s.garden.solids) {
            if (!tree.r) continue;
            const h = trunk(ray, tree, limit);
            if (h) { hit = h; limit = h.distance; }
        }
    }
    return world.parts?.city?.surface?.(ray, limit) ?? hit;
}

export function waterLevel(world, x, z, time) {
    if (!world.ocean?.surfaceAt) return 0;
    return world.ocean.surfaceAt(x, z, time, seaDepth(unwarpZ(x, z), x));
}
