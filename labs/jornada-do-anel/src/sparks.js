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
        const geometry = new THREE.PlaneGeometry(.43, .43);
        const material = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
            vertexShader: /* glsl */ `
                varying vec2 point;
                void main() {
                    point = uv * 2.0 - 1.0;
                    vec4 view = modelViewMatrix * instanceMatrix[3];
                    view.xy += position.xy * instanceMatrix[0].x;
                    gl_Position = projectionMatrix * view;
                }
            `,
            fragmentShader: /* glsl */ `
                varying vec2 point;
                void main() {
                    float range = dot(point, point);
                    float core = exp(-range * 28.0);
                    float halo = exp(-range * 7.0) * (1.0 - smoothstep(.6, 1.0, range));
                    gl_FragColor = vec4(vec3(1.55, .89, .29), .78 * core + .34 * halo);
                }
            `
        });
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
            S.setScalar(s.on ? 1 + 0.12 * Math.sin(t * 5 + i * 1.7) : 0);
            this.mesh.setMatrixAt(i, M.compose(P, Q, S));
        }
        this.mesh.instanceMatrix.needsUpdate = true;
        return note;
    }
}
