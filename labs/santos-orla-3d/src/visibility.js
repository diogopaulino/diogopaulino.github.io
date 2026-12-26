/** Compacta os lotes estáticos sem criar um draw call por árvore.
 * A esfera do InstancedMesh original cobre a orla inteira. A seleção aqui é
 * por instância. A margem de 4 m acomoda o vento e pequenas mudanças de câmera.
 * Objetos próximos fora do campo continuam projetando sombra no chão visível.
 *
 * Ordem de saída: primeiro quem projeta sombra (o passe de sombra desenha só esse
 * prefixo, ver `shadowSubset`), depois o resto. Em cada grupo, do mais perto para o mais
 * longe, em faixas de 8 m: a folha da frente grava a profundidade e poupa as de trás.
 */
import * as THREE from 'three';

export function createVisibility(parts, quality) {
    const batches = [];
    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const small = quality.id === 'low';
    function collect(mesh, vegetation = false) {
        if (!mesh.isInstancedMesh || mesh.count < 4) return;
        const { geometry, instanceMatrix, instanceColor } = mesh;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        if (!mesh.boundingSphere) mesh.computeBoundingSphere();
        const bounds = [];
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, matrix);
            const b = geometry.boundingSphere.clone().applyMatrix4(matrix);
            b.radius += 4;
            bounds.push(b);
        }
        const order = new Int32Array(mesh.count).fill(-1);
        const initial = instanceMatrix.array.slice();
        const tint = instanceColor?.array.slice();
        instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        instanceColor?.setUsage(THREE.DynamicDrawUsage);
        const limit = geometry.boundingSphere.radius < 1.25 ? (small ? 75 : 130)
            : geometry.boundingSphere.radius < 3 ? (small ? 140 : 220) : (small ? 255 : 410);
        batches.push({ mesh, bounds, order, initial, tint, limit, vegetation });
    }
    // Os dois grupos usam coordenadas absolutas. Os demais têm lotes móveis.
    parts.garden.root.traverse(mesh => collect(mesh, true));
    parts.props.root.traverse(collect);
    // Apenas as palmeiras e rochas estáticas, nunca a balsa ou as bandeiras.
    for (const obj of parts.landmarks.root.children) {
        if (obj.userData.staticBatch) collect(obj);
    }

    const prev = new THREE.Matrix4().makeScale(0, 0, 0);
    const picked = [];
    const byRank = (a, b) => a.rank - b.rank;
    const slots = Array.from({ length: Math.max(1, ...batches.map((b) => b.bounds.length)) }, () => ({ i: 0, rank: 0 }));
    return (camera, focus, shadowRadius) => {
        camera.updateMatrixWorld();
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        if (prev.equals(matrix)) return;
        prev.copy(matrix);
        frustum.setFromProjectionMatrix(matrix);
        const aerial = camera.position.y > 26;
        const dx = focus.x - camera.position.x, dz = focus.z - camera.position.z;
        const len2 = dx * dx + dz * dz;
        for (const { mesh, bounds, order, initial, tint, limit, vegetation } of batches) {
            const dst = mesh.instanceMatrix.array;
            const colors = mesh.instanceColor?.array;
            let count = 0, casters = 0, dirty = false;
            picked.length = 0;
            // Não cortar os detalhes na vista aérea. Aumentar o alcance já na subida.
            const distance = limit + 3 * Math.max(0, camera.position.y - 5);
            for (let i = 0; i < bounds.length; i++) {
                const b = bounds[i];
                // Oculta só a árvore entre a câmera e o visitante. Usar a
                // base do tronco para suprimir folhas e madeira em conjunto.
                if (vegetation && !aerial && len2 > 0.4 && len2 < 150) {
                    const x = initial[i * 16 + 12] - camera.position.x;
                    const z = initial[i * 16 + 14] - camera.position.z;
                    const f = (x * dx + z * dz) / len2;
                    if (f > -0.1 && f < 0.96 && (x - f * dx) ** 2 + (z - f * dz) ** 2 < 0.48) continue;
                }
                const near = mesh.castShadow && b.center.distanceToSquared(focus) < (b.radius + 27) ** 2;
                if (!near) {
                    if (!aerial && b.center.distanceToSquared(camera.position) > distance ** 2) continue;
                    if (!frustum.intersectsSphere(b)) continue;
                }
                const casts = mesh.castShadow && (b.center.x - focus.x) ** 2 + (b.center.z - focus.z) ** 2 < (b.radius + shadowRadius) ** 2;
                if (casts) casters++;
                const slot = slots[picked.length];
                slot.i = i;
                slot.rank = (casts ? 0 : 1e4) + Math.floor(b.center.distanceTo(camera.position) / 8);
                picked.push(slot);
            }
            picked.sort(byRank);
            for (const { i } of picked) {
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
    };
}
