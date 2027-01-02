/** Os moradores decidem individualmente quando abrir e fechar o guarda-chuva.
 * A folga entre os dois limiares evita abrir e fechar com pequenas oscilações.
 * O braço direito toma a pose antes da animação de reação, que tem prioridade. */
import * as THREE from 'three';
import { P } from './props.js';

const COLORS = [0xc93635, 0x246b84, 0x273048, 0xe99631, 0x6c528d, 0x0e8a81, 0xe4e1ce];

export function cover(w, rain, dt) {
    const available = w.pedestrian && !w.run && !w.dog && !w.lane.beach && !w.mate?.covered;
    if (!available || w.fall || w.threat || w.alarm) {
        w.covered = false;
        w.opening = 0;
        return;
    }
    const threshold = .17 + (1 - w.caution) * .92;
    w.covered = rain >= threshold - (w.covered ? .12 : 0);
    w.opening = Math.min(1, Math.max(0, w.opening + dt * (w.covered ? 2.5 : -3)));
}

function model() {
    const parts = [
        P.cyl(.009, .011, 1, 0, .43, 0, 0x787e81),
        P.cyl(.018, .017, .17, 0, -.005, 0, 0x292932),
        P.cyl(.02, .02, .03, 0, .932, 0, 0x252835),
        P.cyl(.31, .57, .155, 0, .765, 0, 0xeaeaea, 8),
        P.cyl(.02, .31, .075, 0, .88, 0, 0xffffff, 8),
        P.cyl(.57, .58, .025, 0, .675, 0, 0xb4b7c1, 8)
    ];
    for (let i = 0; i < 8; i++) {
        const x = Math.sin(i * Math.PI / 4), z = Math.cos(i * Math.PI / 4);
        parts.push(P.tube([[0, .5, 0], [x * .23, .794, z * .23], [x * .564, .676, z * .564]], .005, 0x72777c, 3));
    }
    return P.merge(parts);
}

/** Um único lote para toda a calçada. A haste nasce na posição animada da mão. */
export function umbrellas(root, count) {
    const mesh = new THREE.InstancedMesh(model(),
        new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .58 }), count);
    mesh.name = 'Guarda-chuvas';
    mesh.frustumCulled = mesh.visible = false;
    root.add(mesh);
    const tmp = new THREE.Object3D();
    const color = new THREE.Color();
    let used = 0;
    return {
        grip(w) {
            const { armR, foreR } = w.h.bones;
            armR.rotation.set(-.52, 0, -.04);
            foreR.rotation.set(-1.77, .14, 0);
        },
        add(w, hand, t) {
            tmp.position.setFromMatrixPosition(hand);
            tmp.rotation.set(-.23, w.yaw, -.145 + Math.sin(w.id + t * 2) * .035, 'YXZ');
            const radius = w.opening * (.93 + .1 * w.caution);
            tmp.scale.set(radius, w.scale, radius);
            tmp.updateMatrix();
            mesh.setMatrixAt(used, tmp.matrix);
            mesh.setColorAt(used++, color.set(COLORS[(w.who >>> 0) % COLORS.length]));
        },
        finish() {
            mesh.visible = used > 0;
            mesh.count = used;
            if (used) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
            used = 0;
        }
    };
}
