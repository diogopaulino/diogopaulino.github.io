/**
 * Centelhas — luzes douradas ao longo da trilha de cada capítulo. Mostram o
 * caminho seguro e recompensam quem o percorre.
 *
 *   distância   uma a cada `step` m do traçado, em zigue-zague de 0,7 m
 *   ímã         a menos de `pull` m ela voa até o portador (12 m/s)
 *   sequência   cada coleta em até 1,6 s sobe uma nota da escala
 *   coração     dez centelhas recuperam um coração
 *
 * Uma malha instanciada por capítulo: um único desenho para todas.
 */
import * as THREE from 'three';

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

export class Sparks {
    /** `route`: pontos [x, z] ou [x, z, altura]. Altura acima do chão, padrão 0,75 m. */
    constructor(world, route, { step = 4, sway = 0.7, pull = 2.3 } = {}) {
        this.items = [];
        this.pull = pull;
        this.taken = 0;
        this.chain = 0;
        this.chainT = 0;
        let rest = step * 1.5;
        for (let i = 0; i + 1 < route.length; i++) {
            const [ax, az, ah = 0.75] = route[i];
            const [bx, bz, bh = 0.75] = route[i + 1];
            const length = Math.hypot(bx - ax, bz - az);
            for (; rest <= length; rest += step) {
                const k = rest / length;
                const side = sway * Math.sin(this.items.length * 1.1);
                const x = ax + (bx - ax) * k + side * (bz - az) / length;
                const z = az + (bz - az) * k - side * (bx - ax) / length;
                if (world.blockedAt(x, z, 0.5)) continue;
                this.items.push({ x, z, y: world.heightAt(x, z) + ah + (bh - ah) * k, on: true });
            }
            rest -= length;
        }
        this.total = this.items.length;
        const geometry = new THREE.OctahedronGeometry(0.13);
        const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.55), fog: false });
        this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, this.total));
        this.mesh.count = this.total;
        this.mesh.frustumCulled = false;
        this.mesh.userData.own = true;
        world.group.add(this.mesh);
        world.disposers.push(() => {
            material.dispose();
            this.mesh.dispose();
        });
    }

    /** Devolve a posição da nota na sequência (1, 2, 3…) ao recolher, ou 0. */
    update(dt, t, player) {
        let note = 0;
        if (this.chainT > 0 && (this.chainT -= dt) <= 0) this.chain = 0;
        const py = player.y + 0.7;
        for (let i = 0; i < this.items.length; i++) {
            const s = this.items[i];
            if (s.on) {
                const dx = player.x - s.x, dy = py - s.y, dz = player.z - s.z;
                const d = Math.hypot(dx, dy, dz);
                if (d < 0.55) {
                    s.on = false;
                    this.taken++;
                    this.chainT = 1.6;
                    note = ++this.chain;
                } else if (d < this.pull) {
                    const k = Math.min(1, 12 * dt / d);
                    s.x += dx * k;
                    s.y += dy * k;
                    s.z += dz * k;
                }
            }
            P.set(s.x, s.y + 0.09 * Math.sin(t * 2.4 + i), s.z);
            Q.setFromEuler(E.set(0, t * 2 + i, 0));
            S.set(1, 1.55, 1).multiplyScalar(s.on ? 1 + 0.12 * Math.sin(t * 5 + i * 1.7) : 0);
            this.mesh.setMatrixAt(i, M.compose(P, Q, S));
        }
        this.mesh.instanceMatrix.needsUpdate = true;
        return note;
    }
}
