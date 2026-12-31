/**
 * Malha simplificada para quem está longe e para a sombra, e o regulador de detalhe.
 *
 * Simplificação por agrupamento: os vértices de cada cubo de `cell` metros viram um só (o primeiro
 * do cubo com a mesma cor, o mesmo material e a mesma face dominante) e o triângulo que perde área sai. Só o índice
 * muda: os atributos são os mesmos, então a versão de longe quase não ocupa memória.
 *
 * Regulador (`detail.k`, de 1 a 0,45): quando a resolução dinâmica já está no piso e o quadro segue
 * abaixo de 42 fps, encurta a distância em que o detalhe fino entra. Até `SAFE` metros nada muda.
 */
import * as THREE from 'three';

export const SAFE = 14;
export const detail = { k: 1 };
/** Distância de troca já regulada. */
export const reach = (d) => Math.max(Math.min(d, SAFE), d * detail.k);

export function simplify(geometry, cell) {
    const { position: p, normal: n } = geometry.attributes, { index } = geometry, first = new Map(), to = new Uint32Array(p.count);
    // cor, material e peça também separam: um raio cromado não vira pneu
    const marks = Object.entries(geometry.attributes).filter(([k, a]) => !['position', 'normal', 'uv'].includes(k) && !a.isInstancedBufferAttribute).map(([, a]) => a);
    for (let i = 0; i < p.count; i++) {
        const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        const face = ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
        let tone = '';
        for (const a of marks) for (let k = 0; k < a.itemSize; k++) tone += Math.round(a.getComponent(i, k) * 6) + ',';
        const id = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)},${face},${tone}`;
        if (!first.has(id)) first.set(id, i);
        to[i] = first.get(id);
    }
    const out = [], seen = new Set(), total = index ? index.count : p.count, at = index ? (i) => index.getX(i) : (i) => i;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < total; i += 3) {
        const x = to[at(i)], y = to[at(i + 1)], z = to[at(i + 2)];
        if (x === y || y === z || x === z) continue;
        a.fromBufferAttribute(p, x);
        b.fromBufferAttribute(p, y).sub(a);
        if (b.cross(d.fromBufferAttribute(p, z).sub(a)).lengthSq() < 1e-14) continue;
        const id = [x, y, z].sort((q, r) => q - r).join();
        if (seen.has(id)) continue;
        seen.add(id);
        out.push(x, y, z);
    }
    return out;
}

/**
 * Prepara `geometry` para as duas distâncias: o índice passa a ser [simplificado | completo], a
 * sombra usa a primeira parte, a tela a segunda; devolve a geometria de longe, com atributos comuns.
 */
export function split(geometry, cell) {
    const lite = simplify(geometry, cell), full = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: geometry.attributes.position.count }, (_, i) => i);
    const far = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(geometry.attributes)) if (!a.isInstancedBufferAttribute) far.setAttribute(name, a);
    far.setIndex(lite);
    geometry.setIndex([...lite, ...full]);
    geometry.setDrawRange(lite.length, full.length);
    geometry.userData.lite = lite.length;
    return far;
}

/** Na sombra, a malha dividida por `split` desenha só a parte simplificada e só quem projeta. */
export function liteShadow(mesh) {
    const { geometry: g } = mesh, { start, count } = g.drawRange;
    let full = 0;
    mesh.userData.casters = Infinity;
    mesh.onBeforeShadow = () => {
        full = mesh.count;
        mesh.count = Math.min(full, mesh.userData.casters);
        g.setDrawRange(0, g.userData.lite);
    };
    mesh.onAfterShadow = () => {
        mesh.count = full;
        g.setDrawRange(start, count);
    };
    return mesh;
}
