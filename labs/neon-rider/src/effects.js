/** Chuva, faíscas e o rastro da lanterna. */

import * as THREE from 'three';
import { shared } from './glsl.js?v=30';

/** Quadrilátero esticado entre dois pontos na tela: base da chuva e das faíscas. */
function streakGeometry() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
}

export class Rain {
    constructor(scene, count) {
        const g = streakGeometry();
        g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
        g.instanceCount = count;
        this.uniforms = { ...shared, uVel: { value: new THREE.Vector3() }, uAmount: { value: 1 }, uTone: { value: new THREE.Color(0xffc890) } };
        this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: /* glsl */ `
attribute vec4 iSeed;
uniform float uTime, uAmount;
uniform vec3 uCam, uVel;
varying vec2 vP; varying float vA;
const vec3 BOX = vec3(26., 14., 34.);
void main() {
    vec3 fall = vec3(1.2, -10.5 - iSeed.w * 3., .6);
    vec3 p = iSeed.xyz * BOX + fall * uTime;
    p = mod(p - uCam + BOX * .5, BOX) - BOX * .5 + uCam;
    // Risco = velocidade relativa × exposição de 1/70 s.
    vec3 rel = (fall - uVel) * .014;
    vec4 a = viewMatrix * vec4(p, 1.), b = viewMatrix * vec4(p - rel, 1.);
    vec4 v = mix(a, b, position.y);
    vec2 d = b.xy / min(b.z, -.1) - a.xy / min(a.z, -.1);
    vec2 n = normalize(vec2(-d.y, d.x) + 1e-5);
    v.xy += n * position.x * max(.0045, -a.z * .0007);
    vP = position.xy;
    vA = uAmount * step(iSeed.w, uAmount) * smoothstep(.6, 2.5, -a.z) * smoothstep(17., 7., -a.z);
    gl_Position = projectionMatrix * v;
}`,
            fragmentShader: /* glsl */ `
uniform vec3 uTone;
varying vec2 vP; varying float vA;
void main() { gl_FragColor = vec4(uTone * vA * .15 * (1. - abs(vP.x)) * (1. - vP.y * .7), 1.); }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 9;
        scene.add(this.mesh);
    }
}

/** Faíscas: partículas com gravidade e quique, desenhadas como riscos na direção do movimento. */
export class Sparks {
    constructor(scene, max) {
        this.max = max;
        this.items = Array.from({ length: max }, () => ({ at: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 }));
        const g = streakGeometry();
        this.head = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        this.flow = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
        g.setAttribute('iHead', this.head);
        g.setAttribute('iFlow', this.flow);
        this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
            vertexShader: /* glsl */ `
attribute vec4 iHead; attribute vec3 iFlow;
varying float vL; varying vec2 vP;
void main() {
    vec4 a = viewMatrix * vec4(iHead.xyz, 1.), b = viewMatrix * vec4(iHead.xyz - iFlow * .022, 1.);
    vec4 v = mix(a, b, position.y);
    vec2 d = b.xy / min(b.z, -.1) - a.xy / min(a.z, -.1);
    v.xy += normalize(vec2(-d.y, d.x) + 1e-5) * position.x * .011;
    vL = iHead.w; vP = position.xy;
    gl_Position = projectionMatrix * v;
}`,
            fragmentShader: /* glsl */ `
varying float vL; varying vec2 vP;
void main() { gl_FragColor = vec4(mix(vec3(1., .22, .03), vec3(1., .82, .5), vL) * vL * 7. * (1. - abs(vP.x)) * (1. - vP.y * .8), 1.); }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 9;
        scene.add(this.mesh);
        this.next = 0;
        this.clear();
    }

    clear() {
        for (const it of this.items) it.life = 0;
        this.mesh.geometry.instanceCount = 0;
        this.mesh.visible = false;
    }

    /** Sai de (x, y, z) com a velocidade-base (vx, vz) mais um leque de abertura `spread`. */
    burst(n, x, y, z, vx, vz, spread = 3) {
        for (let k = 0; k < n; k++) {
            this.next = (this.next + 1) % this.max;
            const it = this.items[this.next], f = 0.35 + Math.random() * 0.6;
            it.at.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
            it.vel.set(vx * f + (Math.random() - 0.5) * spread, Math.random() * spread * 0.75 + 0.4, vz * f + (Math.random() - 0.5) * spread);
            it.life = 0.5 + Math.random() * 0.5;
        }
    }

    update(dt) {
        let n = 0;
        for (const it of this.items) {
            if (it.life <= 0) continue;
            it.life -= dt * 1.5;
            it.vel.y -= 9.8 * dt;
            it.at.addScaledVector(it.vel, dt);
            if (it.at.y < 0.02) {
                it.at.y = 0.02;
                it.vel.set(it.vel.x * 0.8, it.vel.y * -0.45, it.vel.z * 0.8);
            }
            this.head.setXYZW(n, it.at.x, it.at.y, it.at.z, Math.max(0, it.life));
            this.flow.setXYZ(n++, it.vel.x, it.vel.y, it.vel.z);
        }
        this.mesh.geometry.instanceCount = n;
        this.mesh.visible = n > 0;
        this.head.needsUpdate = this.flow.needsUpdate = true;
    }
}

/** Rastro da lanterna: fita com os últimos pontos por onde ela passou. */
const START = new THREE.Vector3();

export class Trail {
    constructor(scene, length = 26) {
        this.points = Array.from({ length }, () => new THREE.Vector3());
        const g = new THREE.BufferGeometry();
        this.pos = new THREE.BufferAttribute(new Float32Array(length * 2 * 3), 3);
        this.pos.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('position', this.pos);
        const uv = [], idx = [];
        for (let i = 0; i < length; i++) {
            uv.push(i / (length - 1), -1, i / (length - 1), 1);
            if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
        }
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        this.uniforms = { uPower: { value: 0 }, uColor: { value: new THREE.Color(1, 0.05, 0.06) } };
        this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
            fragmentShader: /* glsl */ `
uniform float uPower; uniform vec3 uColor; varying vec2 vUv;
void main() {
    float e = 1. - vUv.y * vUv.y;
    gl_FragColor = vec4(uColor * uPower * e * pow(1. - vUv.x, 1.7) * smoothstep(0., .06, vUv.x), 1.);
}`,
            transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 7;
        scene.add(this.mesh);
        this.t = 0;
        this.dirty = true;
    }

    reset() { this.dirty = true; }

    update(dt, tail, power, camera) {
        if (this.dirty) {
            for (const q of this.points) q.copy(tail);
            this.dirty = false;
        }
        // Um ponto a cada 16 cm: o rastro tem o mesmo comprimento em qualquer velocidade e quadro.
        const from = this.points[1], gap = from.distanceTo(tail), n = Math.min(this.points.length - 1, Math.floor(gap / 0.16));
        if (n) {
            const start = START.copy(from);
            for (let i = 1; i <= n; i++) this.points.splice(1, 0, this.points.pop().lerpVectors(start, tail, i / n));
        }
        this.points[0].copy(tail);
        const w = 0.034;
        const dx = camera.position.x - tail.x, dz = camera.position.z - tail.z, l = Math.hypot(dx, dz) || 1;
        // Largura perpendicular ao olhar.
        const sx = dz / l * w, sz = -dx / l * w;
        this.points.forEach((q, i) => {
            this.pos.setXYZ(i * 2, q.x - sx, q.y - w * 0.6, q.z - sz);
            this.pos.setXYZ(i * 2 + 1, q.x + sx, q.y + w * 0.6, q.z + sz);
        });
        this.pos.needsUpdate = true;
        this.uniforms.uPower.value = power;
        this.mesh.visible = power > 0.02;
    }
}
