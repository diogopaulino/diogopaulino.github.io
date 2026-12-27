/**
 * Boreal e Aru.
 *
 * Boreal: corpo do kit (hero.js), traje grafite-índigo com placas de cerâmica e, no lugar de capa,
 * duas fitas de aurora presas aos ombros e uma rosa dos ventos magnética flutuando nas costas.
 * As fitas são cadeias de pontos: cada ponto segue o anterior a uma distância fixa, com arrasto e ruído.
 *
 * Aru, o Filho do Sol: silhueta de criança feita de plasma, com arcos coronais e labaredas.
 */
import * as THREE from 'three';
import { createHero } from '../../shared/gfx/hero.js';
import { clamp, damp, noise2 } from '../../shared/gfx/core.js';
import { GLSL_PLASMA, halo } from './effects.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();

class Ribbon {
    constructor(scene, n, seg, width, seed) {
        this.n = n;
        this.seg = seg;
        this.width = width;
        this.seed = seed;
        this.p = Array.from({ length: n }, () => new THREE.Vector3());
        this.side = new THREE.Vector3(1, 0, 0);
        const g = new THREE.BufferGeometry();
        this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage);
        const uv = new Float32Array(n * 4), idx = [];
        for (let i = 0; i < n; i++) {
            uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4);
            if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        }
        g.setAttribute('position', this.pos);
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setIndex(idx);
        this.u = { uTime: { value: seed * 9 }, uGain: { value: 1 } };
        this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
            uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
            fragmentShader: `varying vec2 vUv; uniform float uTime, uGain;
                float h(float x) { return fract(sin(x * 127.1) * 43758.5); }
                float n(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
                void main() {
                    float x = vUv.x, y = vUv.y;
                    float rays = 0.4 + 0.8 * n(x * 46.0 - uTime * 3.0) * n(x * 13.0 + uTime);
                    float body = smoothstep(0.0, 0.1, y) * pow(1.0 - y, 0.8) + exp(-abs(y - 0.07) * 40.0) * 1.3;
                    vec3 c = mix(vec3(0.12, 1.0, 0.66), vec3(0.2, 0.5, 1.0), smoothstep(0.1, 0.5, x));
                    c = mix(c, vec3(0.7, 0.22, 1.0), smoothstep(0.45, 1.0, x + (y - 0.5) * 0.3));
                    gl_FragColor = vec4(c * rays * body * smoothstep(1.0, 0.55, x) * smoothstep(0.0, 0.03, x) * uGain, 1.0);
                }`
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 27;
        scene.add(this.mesh);
    }

    reset(p) { for (const v of this.p) v.copy(p); }

    update(dt, anchor, drift, side, t) {
        const { p, n, seg } = this;
        if (p[0].distanceTo(anchor) > 60) this.reset(anchor);
        p[0].copy(anchor);
        this.side.lerp(side, 1 - Math.exp(-6 * dt)).normalize();
        for (let i = 1; i < n; i++) {
            const k = i / n;
            _a.copy(p[i]).addScaledVector(drift, dt * (0.6 + k));
            const w = (noise2(t * 0.8 - i * 0.07 + 99, this.seed * 13 + 5, 0, 2) - 0.5) * 2.6 * k;
            _a.addScaledVector(this.side, w * dt);
            _a.y += (noise2(t * 0.7 - i * 0.06 + 99, this.seed * 31 + 9, 0, 6) - 0.5) * 3 * k * dt;
            // a média com os vizinhos tira dobras quando a fita afrouxa
            if (i < n - 1) _a.lerp(_b.addVectors(p[i - 1], p[i + 1]).multiplyScalar(0.5), 0.35);
            _b.subVectors(_a, p[i - 1]);
            const d = _b.length() || 1;
            p[i].copy(p[i - 1]).addScaledVector(_b, clamp(d, seg * 0.7, seg * (1 + k)) / d);
        }
        for (let i = 0; i < n; i++) {
            const k = i / n;
            _b.subVectors(p[Math.min(n - 1, i + 1)], p[Math.max(0, i - 1)]).normalize();
            _c.crossVectors(_b, this.side).normalize();
            const tw = t * 0.7 + i * 0.1 + this.seed * 4;
            _c.multiplyScalar(Math.cos(tw * 0.5) * 0.8 + 0.4).addScaledVector(this.side, Math.sin(tw * 0.5) * 0.7).normalize();
            const w = this.width * (0.25 + 1.1 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.6));
            this.pos.setXYZ(i * 2, p[i].x, p[i].y, p[i].z);
            this.pos.setXYZ(i * 2 + 1, p[i].x + _c.x * w, p[i].y + _c.y * w, p[i].z + _c.z * w);
        }
        this.pos.needsUpdate = true;
        this.u.uTime.value += dt;
    }
}

/** Placa curva de cerâmica: setor de casca esférica com espessura. */
function plate(r, phi, theta, mat) {
    const g = new THREE.SphereGeometry(r, 24, 12, Math.PI / 2 - phi / 2, phi, Math.PI / 2 - theta / 2, theta);
    return new THREE.Mesh(g, mat);
}

function suitDetails(hero) {
    const pearl = new THREE.MeshPhysicalMaterial({ color: 0xe6e9ee, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
    const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.6, 1.05) });
    const s = 1 / hero.scale;
    const bone = (name, obj, x, y, z, rx = 0, ry = 0, rz = 0) => {
        const g = new THREE.Group();
        g.scale.setScalar(s);
        g.position.set(x * s, y * s, z * s);
        g.rotation.set(rx, ry, rz);
        g.add(obj);
        hero.bones[name].add(g);
        obj.traverse((o) => { if (o.isMesh) o.castShadow = o.material === pearl; });
        return g;
    };
    // rosa dos ventos no peito: losango vertical com três ondas
    const badge = new THREE.Group();
    const d = new THREE.Shape([[0, 0.052], [0.019, 0], [0, -0.052], [-0.019, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    const gem = new THREE.Mesh(new THREE.ExtrudeGeometry(d, { depth: 0.006, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), light);
    badge.add(gem);
    for (const k of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0032, 6, 24, 1.7), light);
        w.rotation.z = k > 0 ? -0.85 : Math.PI - 0.85;
        w.position.x = k * -0.006;
        badge.add(w);
    }
    const compass = new THREE.Group();
    const ringMat = new THREE.MeshPhysicalMaterial({ color: 0xc9d2dc, roughness: 0.22, metalness: 0.9, clearcoat: 1 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.011, 10, 72), ringMat);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.0035, 6, 72), light);
    compass.add(ring, inner);
    for (let i = 0; i < 8; i++) {
        const long = i % 2 === 0;
        const n = new THREE.Mesh(new THREE.ConeGeometry(long ? 0.018 : 0.011, long ? 0.12 : 0.06, 4), i === 0 ? light : ringMat);
        const a = i * Math.PI / 4;
        n.position.set(Math.sin(a) * (long ? 0.33 : 0.3), Math.cos(a) * (long ? 0.33 : 0.3), 0);
        n.rotation.z = -a;
        n.scale.z = 0.45;
        compass.add(n);
    }
    return { bone, badge, compass, pearl, light };
}

export class Boreal {
    constructor(scene, tier) {
        this.root = new THREE.Group();
        this.tilt = new THREE.Group();
        this.root.add(this.tilt);
        const hero = this.hero = createHero({
            sex: 'f', height: 1.76, build: 0.25, detail: tier === 'low' ? 1 : 2,
            skin: 0xb9825c, hair: 0xe9edf2, hairStyle: 'ponytail', eyeColor: 0x57d9b8, lipColor: 0x9a5a4c,
            top: 'shirt', sleeves: 'long', topColor: 0x1a2038, trimColor: 0x3fe0b0, bottom: 'pants', bottomColor: 0x151a2e,
            shoes: 'tall', shoeColor: 0xd9dee6, belt: 0xd9dee6, buckle: 0x5af0c0, gloves: 'leather', gloveColor: 0xd9dee6
        });
        hero.object.position.y = -0.98;
        this.tilt.add(hero.object);
        this.details = suitDetails(hero);
        const { bone, badge, compass } = this.details;
        bone('chest', badge, 0, 0.1, 0.142, -0.12);
        this.compass = compass;
        bone('chest', compass, 0, 0.12, -0.25, 0.12);
        const shoulder = () => plate(0.092, 2.5, 1.5, this.details.pearl);
        bone('armL', shoulder(), 0.012, 0.0, 0, 0, 0, 0.9);
        bone('armR', shoulder(), -0.012, 0.0, 0, 0, Math.PI, -0.9);
        scene.add(this.root);

        this.ribbons = [new Ribbon(scene, 46, 0.2, 0.62, 1), new Ribbon(scene, 46, 0.2, 0.62, 2)];
        this.glow = new THREE.PointLight(0x5cf5c4, 5, 16, 1.6);
        this.glow.position.set(0, 0.5, -1.5);
        // luz de recorte dos planos fechados (menu e fecho); apagada em voo
        this.portrait = new THREE.PointLight(0xffe2c4, 0, 14, 1.2);
        this.root.add(this.glow);
        scene.add(this.portrait);

        // campo magnético: linhas de dipolo sobre uma casca
        this.fieldU = { uTime: { value: 0 }, uK: { value: 0 }, uHit: { value: 0 } };
        this.field = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 5), new THREE.ShaderMaterial({
            uniforms: this.fieldU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
            vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uK; void main() { vP = normalize(position); vec3 p = position * (0.6 + 0.4 * uK); vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
            fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime, uK, uHit;
                void main() {
                    float lat = asin(clamp(vP.y, -1.0, 1.0)); float lon = atan(vP.z, vP.x);
                    // r = L·cos²(latitude): a mesma linha de campo tem L constante
                    float L = 1.0 / max(0.02, cos(lat) * cos(lat));
                    float l1 = smoothstep(0.86, 1.0, sin(lon * 12.0 + L * 0.6 + uTime * 0.8));
                    float l2 = smoothstep(0.9, 1.0, sin(L * 7.0 - uTime * 3.0));
                    float rim = pow(1.0 - abs(dot(normalize(vN), vV)), 2.4);
                    vec3 c = mix(vec3(0.1, 1.0, 0.65), vec3(0.4, 0.35, 1.0), 0.5 + 0.5 * vP.y);
                    gl_FragColor = vec4(c * (rim * 1.1 + (l1 * 0.4 + l2 * 0.25) * (0.25 + rim) + uHit * 0.9) * uK, 1.0);
                }`
        }));
        this.field.visible = false;
        this.field.renderOrder = 29;
        this.root.add(this.field);

        this.state = { mode: 'idle', speed: 0, gripL: 0.15, gripR: 0.15 };
        this.lean = 0;
        this.k = 0;
        this.turbo = 0;
        this.push = 0;
        this.fist = -1;
        this.kick = 0;
        this.look = new THREE.Vector3();
        this.hitT = 0;
        this.cast = 0;
    }

    reset(p) { for (const r of this.ribbons) r.reset(p); }

    /** Série: direita, esquerda, chute. */
    punch(step) {
        this.push = step === 2 ? 0.4 : 1;
        this.kick = step === 2 ? 1 : 0;
        this.fist = step === 1 ? 1 : -1;
    }

    /** v: velocidade (m/s) · turbo e field 0–1 · roll e pitchRate em rad */
    update(dt, t, { velocity, speed, forward, yaw, pitch, roll, turbo, field, armed, spin = 0, spinDir = 1 }) {
        this.k = damp(this.k, Math.min(1, speed / 38), 4.5, dt);
        this.turbo = damp(this.turbo, turbo, 5, dt);
        this.push = Math.max(0, this.push - dt * 2.6);
        const k = this.k, tb = this.turbo;
        this.root.rotation.set(0, yaw, 0, 'YXZ');
        const lie = k * (1.32 + 0.12 * tb);
        this.tilt.rotation.set(lie - pitch * k, 0, 0);
        this.tilt.rotation.order = 'YXZ';
        // a esquiva completa um tonel: 2π com saída suave
        this.root.rotation.z = roll + spinDir * Math.PI * 2 * spin * spin * (3 - 2 * spin);
        this.kick = Math.max(0, this.kick - dt * 2.4);
        this.tilt.position.y = Math.sin(t * 1.5) * 0.1 * (1 - k);

        const h = this.hero;
        this.look.copy(forward);
        h.setLook(k > 0.3 ? null : this.look);
        h.update(dt, this.state);
        const b = h.bones;
        const sway = Math.sin(t * 1.7) * 0.05;
        const flut = Math.sin(t * 11) * 0.012 * k;
        // pescoço compensa o corpo deitado: o rosto olha para a frente
        b.neck.rotation.x = b.neck.rotation.x * (1 - k) - 0.5 * k;
        b.head.rotation.x = b.head.rotation.x * (1 - k) - 0.55 * k + pitch * 0.15 * k;
        b.head.rotation.z += -roll * 0.35;
        b.spine.rotation.x = b.spine.rotation.x * (1 - k) - 0.1 * k;
        b.chest.rotation.x = b.chest.rotation.x * (1 - k) - 0.12 * k;
        // braços para trás e abertos no cruzeiro, colados no turbo
        const open = 0.52 - 0.3 * tb;
        for (const [s, arm, fore, hand] of [[1, b.armL, b.foreL, b.handL], [-1, b.armR, b.foreR, b.handR]]) {
            const p = s === this.fist ? Math.sin(Math.min(1, this.push) * Math.PI * 0.5) : 0;
            const base = arm.rotation;
            const down = base.z;
            base.x = base.x * (1 - k) + (0.42 + 0.12 * tb + sway * s) * k;
            base.z = down * (1 - k) + (down * (1 - open) + s * 0.1) * k + flut * s;
            if (!armed && k < 0.4) base.z -= s * -0.18 * (1 - k);
            base.x += -2.1 * p * (0.3 + 0.7 * k) - 0.7 * p * (1 - k);
            fore.rotation.y *= 1 - 0.6 * k;
            fore.rotation.x += p * 0.1;
            hand.rotation.z += s * 0.18 * k;
        }
        const kick = Math.sin(t * 2.2) * 0.04;
        b.thighL.rotation.x = b.thighL.rotation.x * (1 - k) + (0.04 + kick) * k - 0.16 * (1 - k);
        b.thighR.rotation.x = b.thighR.rotation.x * (1 - k) + (-0.05 - kick - 0.22 * (1 - tb)) * k;
        const kk = Math.sin(this.kick * Math.PI);
        b.thighR.rotation.x -= 1.7 * kk;
        b.spine.rotation.x += 0.25 * kk;
        b.shinL.rotation.x += 0.1 * k + 0.42 * (1 - k);
        b.shinR.rotation.x += (0.2 + 0.42 * (1 - tb)) * k + 0.16 * (1 - k);
        b.footL.rotation.x = b.footR.rotation.x = 0.75 * k + 0.5 * (1 - k);
        b.hair1.rotation.x = 0.35 * (1 - k) + (0.42 + Math.sin(t * 9) * 0.06) * k;
        b.hair2.rotation.x = 0.12 + Math.sin(t * 7.3 + 1) * 0.09 * (0.3 + k);
        b.hair1.rotation.z = Math.sin(t * 3.1) * 0.12;

        this.compass.rotation.z = -yaw + Math.sin(t * 0.8) * 0.06;
        this.compass.scale.setScalar(1 + 0.12 * tb + 0.05 * Math.sin(t * 2.4));

        // fitas nascem dos ombros
        this.root.updateMatrixWorld(true);
        _a.copy(velocity).multiplyScalar(-0.12);
        _a.y -= 0.35 * (1 - k);
        const back = _b.set(0, 0, -1).applyQuaternion(this.root.getWorldQuaternion(_q)).multiplyScalar(2.2 * (1 - k));
        const drift = this.drift ??= new THREE.Vector3();
        drift.copy(_a).add(back);
        const right = this.right ??= new THREE.Vector3();
        right.set(1, 0, 0).applyQuaternion(_q);
        const gain = 0.8 + 0.7 * tb + 0.5 * this.push;
        const an = this.anchor ??= new THREE.Vector3();
        b.clavL.getWorldPosition(an).addScaledVector(right, 0.1);
        this.ribbons[0].u.uGain.value = this.ribbons[1].u.uGain.value = gain;
        this.ribbons[0].update(dt, an, drift, right, t);
        b.clavR.getWorldPosition(an).addScaledVector(right, -0.1);
        this.ribbons[1].update(dt, an, drift, right.negate(), t);

        this.fieldU.uK.value = damp(this.fieldU.uK.value, field, 10, dt);
        this.fieldU.uTime.value = t;
        this.fieldU.uHit.value *= Math.exp(-4 * dt);
        this.field.visible = this.fieldU.uK.value > 0.02;
        this.glow.intensity = 4 + 9 * tb + 18 * this.fieldU.uK.value + 12 * this.push;
    }

    setVisible(v) {
        this.root.visible = v;
        for (const r of this.ribbons) r.mesh.visible = v;
    }
}

export class Aru {
    constructor(scene, sparks, scale = 1) {
        this.sparks = sparks;
        this.root = new THREE.Group();
        this.body = new THREE.Group();
        this.root.add(this.body);
        const hero = this.hero = createHero({
            age: 'child', height: 1.3, detail: 1, hairStyle: 'wild', top: 'shirt', sleeves: 'long', bottom: 'pants', shoes: 'barefoot', belt: null
        });
        this.u = { uTime: { value: 0 }, uHeat: { value: 1 } };
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        mat.customProgramCacheKey = () => 'boreal-aru';
        mat.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, this.u);
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vNn; varying vec3 vVv;')
                .replace('#include <project_vertex>', `#include <project_vertex>
                    vP = position; vVv = normalize(-mvPosition.xyz);
                    vec3 on = normal;
                    #ifdef USE_SKINNING
                    mat4 sm = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix;
                    on = (sm * vec4(on, 0.0)).xyz;
                    #endif
                    vNn = normalize(normalMatrix * on);`);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                varying vec3 vP; varying vec3 vNn; varying vec3 vVv; uniform float uTime, uHeat;\n${GLSL_PLASMA}`)
                .replace('#include <opaque_fragment>', `
                    float f = plasma3(vP * 5.5 + 3.0, uTime * 0.9);
                    float rim = 1.0 - max(dot(normalize(vNn), vVv), 0.0);
                    outgoingLight = fire(clamp(f * 1.15 + rim * 0.5 - 0.1, 0.0, 1.0)) * (0.55 + 0.45 * rim) * uHeat;
                    #include <opaque_fragment>`);
        };
        hero.mesh.material = hero.mesh.material.map(() => mat);
        hero.mesh.castShadow = false;
        hero.object.position.y = -0.7;
        this.body.add(hero.object);

        // olhos: duas manchas solares, o único ponto escuro do rosto
        const dark = new THREE.MeshBasicMaterial({ color: 0x1a0500 });
        for (const n of ['eyeL', 'eyeR']) {
            const e = new THREE.Mesh(new THREE.SphereGeometry(0.021 / hero.scale, 12, 8), dark);
            e.position.z = 0.012 / hero.scale;
            hero.bones[n].add(e);
        }
        // arcos coronais
        this.loops = [];
        for (let i = 0; i < 5; i++) {
            const m = new THREE.Mesh(new THREE.TorusGeometry(0.62 + i * 0.13, 0.012, 6, 60, 2.2 + i * 0.45),
                new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4 - i * 0.3, 1.1 - i * 0.1, 0.16), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
            m.rotation.set(i * 1.3, i * 2.1, i);
            this.body.add(m);
            this.loops.push(m);
        }
        this.halo = halo(0xff8a30, 6.5, 0.75);
        this.halo2 = halo(0xffc070, 2.6, 0.5);
        this.root.add(this.halo, this.halo2);
        this.light = new THREE.PointLight(0xff7a2a, 120, 90, 1.4);
        this.root.add(this.light);
        this.root.scale.setScalar(scale);
        this.state = { mode: 'fall', speed: 1 };
        this.prev = new THREE.Vector3();
        this.lie = 0;
        this.emitT = 0;
        scene.add(this.root);
    }

    get position() { return this.root.position; }

    update(dt, t, { fly = 0, heat = 1, mode = 'fall' } = {}) {
        this.u.uTime.value = t;
        this.u.uHeat.value = damp(this.u.uHeat.value, heat, 3, dt);
        this.lie = damp(this.lie, fly, 4, dt);
        this.body.rotation.x = this.lie * 1.25;
        this.state.mode = mode;
        this.hero.update(dt, this.state);
        this.loops.forEach((l, i) => {
            l.rotation.x += dt * (0.5 + i * 0.13);
            l.rotation.y += dt * (0.8 - i * 0.21);
            l.scale.setScalar(1 + 0.12 * Math.sin(t * 2 + i * 1.7));
        });
        const s = this.root.scale.x;
        this.halo.material.opacity = 0.8 + 0.2 * Math.sin(t * 7) * Math.sin(t * 3.1);
        // labaredas soltas do corpo
        this.emitT += dt * 46;
        while (this.emitT > 1) {
            this.emitT -= 1;
            _a.randomDirection().multiplyScalar(0.55 * s).add(this.root.position);
            _b.randomDirection().multiplyScalar(1.6 * s).setY(2.2 * s);
            this.sparks.emit(_a, _b, Math.random() < 0.3 ? new THREE.Color(1.5, 0.95, 0.4) : new THREE.Color(1.2, 0.36, 0.05),
                { size: (0.2 + Math.random() * 0.45) * s, life: 0.5 + Math.random() * 0.8, drag: 1.2 });
        }
    }

    face(dir) { this.root.rotation.y = Math.atan2(dir.x, dir.z); }

    dispose() { this.root.removeFromParent(); this.hero.dispose(); }
}
