/** Compacta os lotes estáticos sem criar um draw call por árvore.
 * A esfera do InstancedMesh original cobre a orla inteira. A seleção aqui é
 * por instância. A margem de 4 m acomoda o vento e pequenas mudanças de câmera.
 * Objetos próximos fora do campo continuam projetando sombra no chão visível.
 *
 * Ordem de saída: primeiro quem projeta sombra (o passe de sombra desenha só esse
 * prefixo, ver `shadowSubset`), depois o resto. Em cada grupo, do mais perto para o mais
 * longe, em faixas de 8 m: a folha da frente grava a profundidade e poupa as de trás.
 *
 * A orla é montada por setores, mas cada espécie continua num lote só: `take` recolhe os
 * InstancedMesh que um setor acabou de gerar (mesma geometria e material = mesmo lote) e
 * `drop` devolve as vagas quando o setor sai de cena. O número de draw calls não cresce
 * com a quantidade de setores carregados.
 *
 * Espécie com `geometry.userData.near` tem um segundo lote: quem está a menos de NEAR metros
 * (ou a 40 % disso no nível médio; `nearReach` encurta por espécie) sai na malha detalhada
 * e o resto na comum.
 */
import * as THREE from 'three';
import { shadowSubset } from './flora.js';

const NEAR = 54;

export function createVisibility(quality) {
    const root = new THREE.Group();
    root.name = 'instances';
    const batches = new Map();
    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const sphere = new THREE.Sphere();
    const small = quality.id === 'low';
    const prev = new THREE.Matrix4().makeScale(0, 0, 0);
    const picked = [];
    const close = [];
    const slots = [];
    const nearReach = quality.id === 'high' ? NEAR : NEAR * 0.4;
    const byRank = (a, b) => a.rank - b.rank;
    let night = 0;

    function allocate(b, geometry, old) {
        const mesh = new THREE.InstancedMesh(geometry, b.material, b.capacity);
        if (b.colored) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.capacity * 3).fill(1), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = b.cast;
        mesh.receiveShadow = b.receive;
        mesh.renderOrder = b.renderOrder;
        mesh.frustumCulled = false;
        mesh.name = b.name;
        if (b.cast) shadowSubset(mesh);
        if (old) {
            root.remove(old);
            old.dispose();
        }
        root.add(mesh);
        return mesh;
    }

    /** Grava no lote só as vagas cujo ocupante mudou desde o último quadro. */
    function write(b, mesh, order, list, casters) {
        const { initial, tint } = b;
        const dst = mesh.instanceMatrix.array;
        const colors = mesh.instanceColor?.array;
        let count = 0, dirty = false;
        for (const { i } of list) {
            if (order[count] !== i) {
                order[count] = i;
                for (let j = 0; j < 16; j++) dst[count * 16 + j] = initial[i * 16 + j];
                if (tint) for (let j = 0; j < 3; j++) colors[count * 3 + j] = tint[i * 3 + j];
                dirty = true;
            }
            count++;
        }
        mesh.count = count;
        mesh.userData.casters = casters;
        if (dirty) {
            mesh.instanceMatrix.needsUpdate = true;
            if (tint) mesh.instanceColor.needsUpdate = true;
        }
    }

    function rebuild(b) {
        let total = 0;
        for (const part of b.parts.values()) total += part.count;
        b.total = total;
        if (total > b.capacity || !b.mesh) {
            b.capacity = Math.max(16, Math.ceil(total * 1.35));
            b.mesh = allocate(b, b.geometry, b.mesh);
            if (b.near) {
                b.nearMesh = allocate(b, b.near, b.nearMesh);
                b.nearOrder = new Int32Array(b.capacity);
            }
            b.order = new Int32Array(b.capacity);
        }
        b.initial = new Float32Array(total * 16);
        b.tint = b.colored ? new Float32Array(total * 3) : null;
        b.bounds = new Float32Array(total * 4);
        let at = 0;
        const base = b.geometry.boundingSphere;
        for (const part of b.parts.values()) {
            b.initial.set(part.matrix, at * 16);
            if (b.tint) b.tint.set(part.color, at * 3);
            for (let i = 0; i < part.count; i++) {
                matrix.fromArray(part.matrix, i * 16);
                sphere.copy(base).applyMatrix4(matrix);
                const o = (at + i) * 4;
                b.bounds[o] = sphere.center.x;
                b.bounds[o + 1] = sphere.center.y;
                b.bounds[o + 2] = sphere.center.z;
                b.bounds[o + 3] = sphere.radius + 4;
            }
            at += part.count;
        }
        b.order.fill(-1);
        b.nearOrder?.fill(-1);
        while (slots.length < total) slots.push({ i: 0, rank: 0 });
        if (b.fixed) {
            b.mesh.instanceMatrix.array.set(b.initial);
            if (b.tint) b.mesh.instanceColor.array.set(b.tint);
            b.mesh.instanceMatrix.needsUpdate = true;
            if (b.tint) b.mesh.instanceColor.needsUpdate = true;
            b.mesh.count = total;
        }
        b.mesh.visible = total > 0 && (!b.nightOnly || night > 0.04);
        if (b.nearMesh) b.nearMesh.visible = b.mesh.visible;
        prev.makeScale(0, 0, 0);
    }

    return {
        root,
        /**
         * Recolhe os InstancedMesh de `group` no lote global da espécie e os tira do grupo.
         * `userData.fixed` deixa o lote sem seleção por instância (halos, luz no piso);
         * `userData.nightOnly` só desenha à noite; `userData.keep` deixa a malha onde está.
         */
        take(group, sector, vegetation = false) {
            const found = [];
            group.traverse((o) => {
                if (o.isInstancedMesh && !o.userData.keep) found.push(o);
            });
            const touched = new Set();
            for (const m of found) {
                m.parent?.remove(m);
                if (!m.count) continue;
                const key = `${m.geometry.uuid}:${m.material.uuid}:${m.castShadow ? 1 : 0}`;
                let b = batches.get(key);
                if (!b) {
                    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
                    const r = m.geometry.boundingSphere.radius;
                    batches.set(key, b = {
                        geometry: m.geometry, near: m.geometry.userData.near, nearLimit: (nearReach * (m.geometry.userData.nearReach ?? 1)) ** 2, material: m.material, parts: new Map(), capacity: 0, mesh: null,
                        cast: m.castShadow, receive: m.receiveShadow, renderOrder: m.renderOrder, colored: !!m.instanceColor,
                        name: m.name || 'lote', vegetation, fixed: !!m.userData.fixed, nightOnly: !!m.userData.nightOnly,
                        // peça unitária esticada pela instância (varanda, gradil) informa o próprio alcance
                        limit: m.userData.reach ?? (r < 1.25 ? (small ? 75 : 130) : r < 3 ? (small ? 140 : 220) : (small ? 255 : 410))
                    });
                }
                const had = b.parts.get(sector);
                const count = m.count + (had?.count || 0);
                const mat = new Float32Array(count * 16);
                const col = b.colored ? new Float32Array(count * 3).fill(1) : null;
                if (had) {
                    mat.set(had.matrix);
                    col?.set(had.color);
                }
                const from = had?.count || 0;
                mat.set(m.instanceMatrix.array.subarray(0, m.count * 16), from * 16);
                if (col && m.instanceColor) col.set(m.instanceColor.array.subarray(0, m.count * 3), from * 3);
                b.parts.set(sector, { count, matrix: mat, color: col });
                touched.add(b);
            }
            for (const b of touched) rebuild(b);
        },
        drop(sector) {
            for (const b of batches.values()) if (b.parts.delete(sector)) rebuild(b);
        },
        /** Apaga os halos a até `reach` m de (x, z): o poste caiu. */
        douse(x, z, reach) {
            for (const b of batches.values()) {
                if (b.name !== 'halos') continue;
                let hit = false;
                for (const { count, matrix: m } of b.parts.values()) {
                    for (let o = 0; o < count * 16; o += 16) {
                        if (!m[o] || Math.hypot(m[o + 12] - x, m[o + 14] - z) > reach) continue;
                        m[o] = m[o + 5] = m[o + 10] = 0;
                        hit = true;
                    }
                }
                if (hit) rebuild(b);
            }
        },
        setNight(k) {
            night = k;
            for (const b of batches.values()) if (b.nightOnly && b.mesh) b.mesh.visible = b.total > 0 && k > 0.04;
        },
        cull(camera, focus, shadowRadius) {
            camera.updateMatrixWorld();
            matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            if (prev.equals(matrix)) return;
            prev.copy(matrix);
            frustum.setFromProjectionMatrix(matrix);
            const cam = camera.position;
            const aerial = cam.y > 26;
            const dx = focus.x - cam.x, dz = focus.z - cam.z;
            const len2 = dx * dx + dz * dz;
            for (const b of batches.values()) {
                if (b.fixed || !b.total || !b.mesh.visible) continue;
                const { mesh, bounds, order, initial, limit, vegetation } = b;
                let casters = 0, nearCasters = 0;
                picked.length = close.length = 0;
                // Não cortar os detalhes na vista aérea. Aumentar o alcance já na subida.
                const distance = limit + 3 * Math.max(0, cam.y - 5);
                for (let i = 0; i < b.total; i++) {
                    const o = i * 4;
                    const bx = bounds[o], by = bounds[o + 1], bz = bounds[o + 2], br = bounds[o + 3];
                    // Oculta só a árvore entre a câmera e o visitante. Usar a
                    // base do tronco para suprimir folhas e madeira em conjunto.
                    if (vegetation && !aerial && len2 > 0.4 && len2 < 150) {
                        const x = initial[i * 16 + 12] - cam.x;
                        const z = initial[i * 16 + 14] - cam.z;
                        const f = (x * dx + z * dz) / len2;
                        if (f > -0.1 && f < 0.96 && (x - f * dx) ** 2 + (z - f * dz) ** 2 < 0.48) continue;
                    }
                    const fx = bx - focus.x, fy = by - focus.y, fz = bz - focus.z;
                    const near = mesh.castShadow && fx * fx + fy * fy + fz * fz < (br + 27) ** 2;
                    const cx = bx - cam.x, cy = by - cam.y, cz = bz - cam.z;
                    const d2 = cx * cx + cy * cy + cz * cz;
                    if (!near) {
                        if (!aerial && d2 > distance * distance) continue;
                        sphere.center.set(bx, by, bz);
                        sphere.radius = br;
                        if (!frustum.intersectsSphere(sphere)) continue;
                    }
                    const casts = mesh.castShadow && fx * fx + fz * fz < (br + shadowRadius) ** 2;
                    const list = b.near && d2 < b.nearLimit ? close : picked;
                    if (casts) list === close ? nearCasters++ : casters++;
                    const slot = slots[picked.length + close.length];
                    slot.i = i;
                    slot.rank = (casts ? 0 : 1e4) + Math.floor(Math.sqrt(d2) / 8);
                    list.push(slot);
                }
                picked.sort(byRank);
                write(b, mesh, order, picked, casters);
                if (b.near) {
                    close.sort(byRank);
                    write(b, b.nearMesh, b.nearOrder, close, nearCasters);
                }
            }
        }
    };
}
