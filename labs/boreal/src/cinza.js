/**
 * Cinza, a casca de uma estrela apagada. Não tem corpo: é um enxame de lascas de obsidiana presas
 * a um núcleo quase frio. A forma é calculada a cada quadro:
 *   tronco  espiral de lascas em volta do núcleo
 *   coroa   anel inclinado que abre com a raiva
 *   garras  duas cadeias de 15 lascas sobre curvas de Bézier, do ombro até um ponto-alvo
 */
import * as THREE from 'three';
import { damp, noise2, GLSL_NOISE } from '../../shared/gfx/core.js';
import { halo, plasmaBall } from './effects.js';

const TORSO = 46, CROWN = 16, ARM = 15, N = TORSO + CROWN + ARM * 2;
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _e = new THREE.Euler();
const FWD = new THREE.Vector3(0, 1, 0);

/** Lasca: bipirâmide irregular de 7 lados, faces planas. */
function shard() {
    const n = 7, ring = [], pos = [];
    for (let i = 0; i < n; i++) {
        const a = i / n * 6.283, r = 0.26 + 0.12 * Math.sin(i * 2.7 + 1);
        ring.push([Math.cos(a) * r, -0.12 + 0.13 * Math.sin(i * 1.9), Math.sin(a) * r * 0.55]);
    }
    for (let i = 0; i < n; i++) {
        const p = ring[i], q = ring[(i + 1) % n];
        pos.push(0.04, 1, 0.02, ...q, ...p, -0.03, -0.72, 0, ...p, ...q);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
}

export class Cinza {
    constructor(scene, sparks) {
        this.scene = scene;
        this.sparks = sparks;
        this.root = new THREE.Group();
        this.u = { uTime: { value: 0 }, uHeat: { value: 0.35 }, uGuard: { value: new THREE.Color(0, 0, 0) }, uHit: { value: 0 }, uFrost: { value: 0 } };
        const mat = new THREE.MeshPhysicalMaterial({ color: 0x14131b, roughness: 0.24, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 });
        mat.customProgramCacheKey = () => 'boreal-cinza';
        mat.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, this.u);
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; flat varying float vI;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vI = float(gl_InstanceID);');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                varying vec3 vL; flat varying float vI; uniform float uTime, uHeat, uHit, uFrost; uniform vec3 uGuard;
                ${GLSL_NOISE}`)
                .replace('#include <color_fragment>', `#include <color_fragment>
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.86, 0.94), uFrost * (0.6 + 0.4 * gfxNoise(vL.xy * 9.0)));`)
                .replace('#include <emissivemap_fragment>', `
                    vec2 q = vL.xy * 3.6 + vL.z * 2.0 + vI * 3.7;
                    float vein = 1.0 - smoothstep(0.0, 0.055, abs(gfxNoise(q) - 0.5));
                    float deep = gfxNoise(q * 0.6 + uTime * 0.25);
                    vec3 ember = mix(vec3(0.5, 0.05, 0.02), vec3(2.6, 0.75, 0.2), deep) * vein * uHeat;
                    float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
                    totalEmissiveRadiance += ember * (1.0 - uFrost) + uGuard * (0.1 + fr * 1.6) + vec3(1.0, 0.9, 0.7) * uHit * (0.2 + fr);`);
        };
        this.mesh = new THREE.InstancedMesh(shard(), mat, N);
        this.mesh.castShadow = true;
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
        this.core = plasmaBall(1.15, { gain: 0.8, detail: 4 });
        this.core.userData.u.uDark.value = 0.55;
        this.glow = halo(0x8a5cff, 26, 0.22);
        this.light = new THREE.PointLight(0xff5a26, 90, 70, 1.6);
        this.root.add(this.core, this.glow, this.light);
        scene.add(this.root);
        this.hands = [V(), V()];
        this.raise = this.rage = this.spread = 0;
        this.shape = { raise: 0, rage: 0.2, spread: 0 };
        this.yaw = 0;
        this.scale = 2.3;
        this.vel = V();
        this.old = V();
        this.ash = new THREE.Color(0.34, 0.12, 0.1);
        this.emitT = 0;
    }

    get position() { return this.root.position; }

    put(i, p, dir, w, len, spin) {
        _q.setFromUnitVectors(FWD, _d.copy(dir).normalize());
        _q.multiply(this.spinQ ??= new THREE.Quaternion());
        this.spinQ.setFromAxisAngle(FWD, spin);
        this.mesh.setMatrixAt(i, _m.compose(p, _q, _s.set(w, len, w)));
    }

    /** shape.raise ergue as garras (telegrama do ataque) · rage abre a coroa · spread desmonta o enxame (atordoado). */
    update(dt, t, look) {
        const P = this.root.position, k = this.scale;
        this.raise = damp(this.raise, this.shape.raise, 6, dt);
        this.rage = damp(this.rage, this.shape.rage, 4, dt);
        this.spread = damp(this.spread, this.shape.spread, 5, dt);
        if (dt > 0) this.vel.lerp(_a.subVectors(P, this.old).divideScalar(dt).clampLength(0, 160), 1 - Math.exp(-8 * dt));
        this.old.copy(P);
        if (look) {
            let d = Math.atan2(look.x - P.x, look.z - P.z) - this.yaw;
            d -= Math.round(d / 6.2832) * 6.2832;
            this.yaw += d * (1 - Math.exp(-5 * dt));
        }
        const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
        const world = (x, y, z, out) => out.set(P.x + (x * cy + z * sy) * k, P.y + y * k, P.z + (-x * sy + z * cy) * k);
        const lag = Math.min(1, this.vel.length() / 90);
        let i = 0;
        for (let n = 0; n < TORSO; n++) {
            const u = n / TORSO, a = n * 2.399 + t * (0.35 + u * 0.3);
            const y = 1.9 - u * 5.4;
            const r = (0.75 + 1.15 * Math.sin(Math.min(1, u * 1.35 + 0.12) * Math.PI)) * (1 + this.spread * (0.9 + noise2(n * 3.1 + 9, t * 1.4 + 9, 0, 4)));
            world(Math.cos(a) * r, y + Math.sin(t * 1.6 + n) * 0.08, Math.sin(a) * r * 0.8, _a).addScaledVector(this.vel, -0.012 * k * u * lag);
            world(Math.cos(a) * r * 0.55, y - 1.4 - u, Math.sin(a) * r * 0.5, _b).sub(_a);
            this.put(i++, _a, _b, k * (0.78 - u * 0.4), k * (0.85 + 0.35 * Math.sin(n * 1.7)), n + t * 0.4 * this.spread);
        }
        for (let n = 0; n < CROWN; n++) {
            const a = n / CROWN * 6.283 + t * 0.22;
            const r = 0.7 + this.rage * 0.55 + this.spread * 1.2;
            world(Math.cos(a) * r, 2.5 + Math.sin(a) * 0.32 + this.rage * 0.2, Math.sin(a) * r * 0.7 - 0.15, _a);
            world(Math.cos(a) * (r + 0.7 + this.rage), 3.7 + this.rage * 0.7, Math.sin(a) * (r + 0.5) * 0.8 - 0.3, _b).sub(_a);
            this.put(i++, _a, _b, k * 0.3, k * (0.62 + 0.3 * (n % 3) + this.rage * 0.35), n);
        }
        for (const s of [1, -1]) {
            const hand = this.hands[s > 0 ? 0 : 1];
            const idle = Math.sin(t * 1.3 + s) * 0.3;
            world(s * (2.5 + this.raise * 0.9 + this.spread), -1.5 + idle + this.raise * 5.6, 1.7 + this.raise * 0.6 - this.spread, _c);
            hand.lerp(_c, 1 - Math.exp(-9 * dt));
            if (hand.distanceTo(_c) > 30) hand.copy(_c);
            const shoulder = world(s * 1.35, 1.25, 0, this.sh ??= V()).clone();
            const elbow = world(s * (3 + this.raise * 0.5), 0.5 + this.raise * 2.6, -0.8, this.el ??= V()).clone();
            for (let n = 0; n < ARM; n++) {
                const u = n / (ARM - 1);
                const bez = (q, o) => o.copy(shoulder).multiplyScalar((1 - q) * (1 - q)).addScaledVector(elbow, 2 * q * (1 - q)).addScaledVector(hand, q * q);
                if (n < ARM - 4) {
                    bez(u * 1.32, _a);
                    bez(u * 1.32 + 0.05, _b).sub(_a);
                    this.put(i++, _a, _b, k * (0.5 - u * 0.22), k * 0.62, n * 1.3);
                } else {
                    // quatro dedos em leque
                    const f = n - (ARM - 4) - 1.5;
                    _a.copy(hand);
                    world(s * (2.5 + f * 0.3), -3 + this.raise * 6.4, 3 + Math.abs(f) * -0.2, _b).sub(world(s * 2.5, -1.5 + this.raise * 5.6, 1.7, _d));
                    _a.addScaledVector(_c.copy(_b).normalize(), k * 0.4);
                    this.put(i++, _a, _b, k * 0.24, k * 1.15, f);
                }
            }
        }
        this.mesh.instanceMatrix.needsUpdate = true;
        this.u.uTime.value = t;
        this.u.uHit.value *= Math.exp(-7 * dt);
        this.core.userData.u.uTime.value = t * 2;
        this.light.intensity = 60 + 160 * this.u.uHeat.value * (0.8 + 0.2 * Math.sin(t * 9));
        this.emitT += dt * (18 + 40 * this.rage);
        while (this.emitT > 1) {
            this.emitT--;
            _a.randomDirection().multiplyScalar(2.6 * k).add(P);
            this.sparks.emit(_a, _b.randomDirection().multiplyScalar(1.6).setY(1.4), this.ash, { size: 0.7 + Math.random(), life: 1.6, drag: 0.8 });
        }
    }

    dispose() {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
        this.mesh.dispose();
        this.root.removeFromParent();
        this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
}
