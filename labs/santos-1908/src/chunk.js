/**
 * chunk — reparte as malhas grandes e paradas em quadras, para a placa descartar o que está
 * fora da câmera, do espelho d'água e do mapa de sombra (antes a cidade inteira passava nos três).
 *
 * Malha: os vértices são compartilhados; só o índice é separado, por centro do triângulo.
 * Lado da quadra: metade do raio da malha, de 110 m para cima. Mais fino que isso, cada pedaço a menos
 * vira chamada de desenho a mais.
 * Instâncias: cada quadra leva a sua fatia de matrizes, cores e atributos por instância.
 */
import * as THREE from 'three';

const CELL = 110;
const cellOf = (x, z, size) => `${Math.floor(x / size)},${Math.floor(z / size)}`;

function like(mesh, copy) {
    copy.name = mesh.name;
    copy.castShadow = mesh.castShadow;
    copy.receiveShadow = mesh.receiveShadow;
    copy.renderOrder = mesh.renderOrder;
    copy.customDepthMaterial = mesh.customDepthMaterial;
    copy.position.copy(mesh.position);
    copy.quaternion.copy(mesh.quaternion);
    copy.scale.copy(mesh.scale);
    copy.updateMatrix();
    return copy;
}

function splitMesh(mesh, size) {
    const g = mesh.geometry;
    const p = g.attributes.position;
    const idx = g.index;
    const n = idx ? idx.count : p.count;
    const at = idx ? (i) => idx.getX(i) : (i) => i;
    const cells = new Map();
    for (let i = 0; i < n; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
        const key = cellOf((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, size);
        let list = cells.get(key);
        if (!list) cells.set(key, list = []);
        list.push(a, b, c);
    }
    if (cells.size < 2) return null;
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    return [...cells.values()].map((list) => {
        const part = new THREE.BufferGeometry();
        for (const k in g.attributes) part.setAttribute(k, g.attributes[k]);
        part.setIndex(new THREE.BufferAttribute(p.count > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1));
        box.makeEmpty();
        for (const i of list) box.expandByPoint(v.fromBufferAttribute(p, i));
        part.boundingBox = box.clone();
        part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        return like(mesh, new THREE.Mesh(part, mesh.material));
    });
}

function splitInstances(mesh, size) {
    const M = mesh.instanceMatrix.array;
    const cells = new Map();
    for (let i = 0; i < mesh.count; i++) {
        const key = cellOf(M[i * 16 + 12], M[i * 16 + 14], size);
        let list = cells.get(key);
        if (!list) cells.set(key, list = []);
        list.push(i);
    }
    if (cells.size < 2) return null;
    const slice = (attr, list) => {
        const s = attr.itemSize;
        const out = new attr.array.constructor(list.length * s);
        list.forEach((from, to) => { for (let k = 0; k < s; k++) out[to * s + k] = attr.array[from * s + k]; });
        return new THREE.InstancedBufferAttribute(out, s, attr.normalized);
    };
    const own = Object.entries(mesh.geometry.attributes).filter(([, a]) => a.isInstancedBufferAttribute);
    return [...cells.values()].map((list) => {
        let g = mesh.geometry;
        if (own.length) {
            g = new THREE.BufferGeometry();
            for (const k in mesh.geometry.attributes) g.setAttribute(k, mesh.geometry.attributes[k]);
            for (const [k, a] of own) g.setAttribute(k, slice(a, list));
            g.setIndex(mesh.geometry.index);
        }
        const part = like(mesh, new THREE.InstancedMesh(g, mesh.material, list.length));
        part.instanceMatrix = slice(mesh.instanceMatrix, list);
        if (mesh.instanceColor) part.instanceColor = slice(mesh.instanceColor, list);
        part.computeBoundingSphere();
        return part;
    });
}

/** Só o que não se mexe por conta própria: instância dinâmica vem com frustumCulled = false. */
export function chunkScene(scene, keep) {
    const big = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
        if (!o.isMesh || !o.frustumCulled || !o.visible || keep.has(o) || Array.isArray(o.material)) return;
        const g = o.geometry;
        const tris = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
        if (tris < 9000) return;
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); } else if (!g.boundingSphere) g.computeBoundingSphere();
        const r = (o.isInstancedMesh ? o.boundingSphere : g.boundingSphere).radius;
        if (r > CELL) big.push([o, Math.max(CELL, r / 2)]);
    });
    for (const [o, size] of big) {
        const parts = o.isInstancedMesh ? splitInstances(o, size) : splitMesh(o, size);
        if (!parts) continue;
        o.parent.add(...parts);
        o.removeFromParent();
    }
    return big.length;
}
