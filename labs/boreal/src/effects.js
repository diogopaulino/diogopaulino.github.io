/** Partículas, ondas de choque, anéis de aurora, plasma, cortinas no céu e linhas de velocidade. */
import * as THREE from 'three';
import { GLSL_NOISE, lerp } from '../../shared/gfx/core.js';

export const AURORA = { a: new THREE.Color(0.1, 1.0, 0.62), b: new THREE.Color(0.25, 0.55, 1.0), c: new THREE.Color(0.72, 0.25, 1.0) };
export const SOLAR = new THREE.Color(1.0, 0.46, 0.1);

const _v = new THREE.Vector3();

export const GLSL_PLASMA = /* glsl */ `
    ${GLSL_NOISE}
    float plasma3(vec3 p, float t) {
        float a = gfxFbm(p.xy * 1.0 + vec2(p.z * 0.7, -t));
        float b = gfxFbm(p.zy * 1.1 + vec2(a * 1.6 + t * 0.4, -t * 0.8));
        return a * 0.5 + b * 0.6;
    }
    vec3 fire(float h) {
        return mix(mix(vec3(0.55, 0.05, 0.0), vec3(2.6, 0.62, 0.06), smoothstep(0.2, 0.55, h)), vec3(5.2, 3.4, 1.4), smoothstep(0.55, 0.9, h));
    }
`;

/**
 * Faíscas em anel fixo: emitir escreve só o próximo intervalo; a trajetória é função do tempo.
 *   p = p0 + v·(1 − e^(−k·τ))/k + ½·g·τ²
 */
export class Sparks {
    constructor(scene, max = 1400) {
        this.max = max;
        this.head = 0;
        this.t = 0;
        const g = new THREE.BufferGeometry();
        this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
        this.vel = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
        this.col = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
        this.meta = new THREE.BufferAttribute(new Float32Array(max * 3).fill(-1e3), 3);
        g.setAttribute('position', this.pos);
        g.setAttribute('aVel', this.vel);
        g.setAttribute('aCol', this.col);
        g.setAttribute('aMeta', this.meta);
        this.u = { uTime: { value: 0 }, uScale: { value: 600 } };
        this.points = new THREE.Points(g, new THREE.ShaderMaterial({
            uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: `attribute vec4 aVel; attribute vec4 aCol; attribute vec3 aMeta; uniform float uTime; uniform float uScale; varying vec4 vC;
                void main() {
                    float tau = uTime - aMeta.x; float k = tau / max(aMeta.y, 0.001);
                    vec3 p = position + aVel.xyz * (1.0 - exp(-aVel.w * tau)) / max(aVel.w, 0.01);
                    p.y -= aCol.a * tau * tau * 0.5;
                    vec4 mv = viewMatrix * vec4(p, 1.0);
                    float live = step(0.0, tau) * step(k, 1.0);
                    vC = vec4(aCol.rgb, live * pow(1.0 - clamp(k, 0.0, 1.0), 1.5));
                    gl_Position = live > 0.5 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
                    gl_PointSize = clamp(aMeta.z * uScale / max(-mv.z, 0.5), 1.0, 160.0);
                }`,
            fragmentShader: `varying vec4 vC; void main() {
                float d = length(gl_PointCoord - 0.5) * 2.0;
                float a = pow(max(0.0, 1.0 - d), 2.2);
                gl_FragColor = vec4(vC.rgb * a * vC.a * 2.6, 1.0); }`
        }));
        this.points.frustumCulled = false;
        this.points.renderOrder = 30;
        scene.add(this.points);
        this.from = max;
        this.to = 0;
    }

    emit(p, v, color, { size = 0.6, life = 0.8, drag = 1.5, gravity = 0 } = {}) {
        const i = this.head;
        this.head = (i + 1) % this.max;
        this.pos.setXYZ(i, p.x, p.y, p.z);
        this.vel.setXYZW(i, v.x, v.y, v.z, drag);
        this.col.setXYZW(i, color.r, color.g, color.b, gravity);
        this.meta.setXYZ(i, this.t, life, size);
        this.dirty = true;
    }

    burst(p, n, speed, color, opts) {
        for (let i = 0; i < n; i++) {
            _v.randomDirection().multiplyScalar(speed * (0.25 + Math.random()));
            this.emit(p, _v, color, opts);
        }
    }

    update(dt, height, fov) {
        this.t += dt;
        this.u.uTime.value = this.t;
        this.u.uScale.value = height / (2 * Math.tan(fov * Math.PI / 360));
        if (this.dirty) {
            this.pos.needsUpdate = this.vel.needsUpdate = this.col.needsUpdate = this.meta.needsUpdate = true;
            this.dirty = false;
        }
    }
}

/** Ondas de choque: cascas de Fresnel que crescem e somem. */
export class Shocks {
    constructor(scene, n = 10) {
        const g = new THREE.SphereGeometry(1, 64, 40);
        this.items = Array.from({ length: n }, () => {
            const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
                uniforms: { uC: { value: new THREE.Color() }, uK: { value: 1 } },
                transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
                vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
                fragmentShader: 'varying vec3 vN; varying vec3 vV; uniform vec3 uC; uniform float uK; void main() { float f = pow(1.0 - abs(dot(normalize(vN), vV)), 3.0); gl_FragColor = vec4(uC * f * (1.0 - uK) * 3.0, 1.0); }'
            }));
            m.visible = false;
            m.frustumCulled = false;
            m.renderOrder = 28;
            scene.add(m);
            return { m, t: 0, life: 1, size: 1 };
        });
        this.i = 0;
    }

    fire(p, color, size = 20, life = 0.7) {
        const s = this.items[this.i = (this.i + 1) % this.items.length];
        s.m.position.copy(p);
        s.m.material.uniforms.uC.value.copy(color);
        Object.assign(s, { t: 0, life, size });
        s.m.visible = true;
    }

    update(dt) {
        for (const s of this.items) {
            if (!s.m.visible) continue;
            s.t += dt;
            const k = s.t / s.life;
            if (k >= 1) { s.m.visible = false; continue; }
            s.m.scale.setScalar(s.size * (1 - Math.pow(1 - k, 3)) + 0.01);
            s.m.material.uniforms.uK.value = k;
        }
    }
}

const haloTexture = (() => {
    let tex;
    return () => {
        if (tex) return tex;
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(0.18, 'rgba(255,255,255,.5)');
        r.addColorStop(0.45, 'rgba(255,255,255,.13)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, 128, 128);
        return tex = new THREE.CanvasTexture(c);
    };
})();

export function halo(color, size, gain = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTexture(), color: new THREE.Color(color).multiplyScalar(gain), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    s.scale.setScalar(size);
    s.renderOrder = 26;
    return s;
}

/** Esfera de plasma solar com halo. */
export function plasmaBall(radius, { gain = 1, detail = 3 } = {}) {
    const g = new THREE.Group();
    const u = { uTime: { value: Math.random() * 50 }, uGain: { value: gain }, uFreq: { value: 2.2 }, uDark: { value: 0 } };
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, detail), new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main() { vP = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime, uGain, uFreq, uDark;
            ${GLSL_PLASMA}
            void main() {
                float f = plasma3(vP * uFreq + 7.0, uTime * 0.35);
                float rim = pow(1.0 - max(dot(normalize(vN), vV), 0.0), 2.0);
                vec3 c = fire(clamp(f * 1.25 - 0.08 + rim * 0.4, 0.0, 1.0));
                gl_FragColor = vec4(mix(c * uGain, vec3(0.09, 0.012, 0.0) + vec3(1.6, 0.2, 0.02) * rim, uDark), 1.0);
            }`
    }));
    const h = halo(0xff7a22, radius * 7, 0.9 * gain);
    g.add(core, h);
    g.userData = { u, core, halo: h };
    return g;
}

/** Anel de aurora por onde se voa. */
export class Ring {
    constructor(scene, p, dir, radius = 13) {
        this.radius = radius;
        this.group = new THREE.Group();
        this.group.position.copy(p);
        this.group.lookAt(_v.copy(p).add(dir));
        this.dir = dir.clone().normalize();
        this.u = { uTime: { value: 0 }, uOn: { value: 0.35 }, uHit: { value: 0 } };
        const mat = new THREE.ShaderMaterial({
            uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `varying vec2 vUv; uniform float uTime, uOn, uHit;
                ${GLSL_NOISE}
                void main() {
                    vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float a = atan(p.y, p.x);
                    float wave = gfxNoise(vec2(cos(a), sin(a)) * 2.6 + uTime * 0.6);
                    float rad = 0.8 + (wave - 0.5) * 0.05;
                    float line = exp(-abs(r - rad) * 62.0) * 2.2;
                    float veil = smoothstep(rad, rad - 0.34, r) < 1.0 && r < rad ? exp(-(rad - r) * 7.0) * (0.35 + 0.65 * gfxNoise(vec2(a * 9.0, uTime * 1.4))) : 0.0;
                    float glow = exp(-abs(r - rad) * 11.0) * 0.32;
                    float ticks = step(0.93, cos(a * 24.0)) * smoothstep(0.03, 0.0, abs(r - 0.91));
                    vec3 c = mix(vec3(0.1, 1.0, 0.62), mix(vec3(0.2, 0.55, 1.0), vec3(0.75, 0.25, 1.0), wave), 0.5 + 0.5 * sin(a * 2.0 + uTime));
                    float edge = smoothstep(1.0, 0.94, r);
                    gl_FragColor = vec4(c * (line + veil * 0.55 + glow + ticks) * edge * (uOn + uHit * 2.0) * (1.0 - uHit * 0.35), 1.0);
                }`
        });
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.5, radius * 2.5), mat);
        this.group.add(this.mesh);
        scene.add(this.group);
        this.hit = false;
        this.scene = scene;
    }

    /** Cruzou o plano do anel dentro do raio entre a e b? */
    crossed(a, b) {
        const c = this.group.position;
        const da = _v.subVectors(a, c).dot(this.dir), db = _v.subVectors(b, c).dot(this.dir);
        if (da * db > 0 || da === db) return false;
        const k = da / (da - db);
        _v.lerpVectors(a, b, k);
        return _v.distanceTo(c) < this.radius * 1.02;
    }

    update(dt, active) {
        this.u.uTime.value += dt;
        this.u.uOn.value += ((active ? 1.5 : 0.3) - this.u.uOn.value) * Math.min(1, dt * 5);
        if (this.hit) {
            this.u.uHit.value += dt * 1.7;
            this.group.scale.setScalar(1 + this.u.uHit.value * 0.7);
            this.u.uOn.value *= Math.exp(-dt * 6);
            if (this.u.uHit.value > 1) this.dispose();
        }
        this.mesh.rotation.z += dt * 0.12;
    }

    dispose() {
        this.group.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
        this.dead = true;
    }
}

/** Coluna de luz que sinaliza objetivos grandes. */
export function pillar(color, radius = 9, height = 420) {
    const u = { uTime: { value: 0 }, uC: { value: new THREE.Color(color) }, uA: { value: 1 } };
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 40, 1, true).translate(0, height / 2, 0), new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uTime, uA; uniform vec3 uC;
            ${GLSL_NOISE}
            void main() {
                float n = gfxNoise(vec2(vUv.x * 18.0, vUv.y * 5.0 - uTime * 0.9)) * gfxNoise(vec2(vUv.x * 41.0, uTime * 0.6));
                float soft = pow(abs(dot(normalize(vN), vV)), 1.4);
                gl_FragColor = vec4(uC * (0.16 + n * 1.5) * soft * pow(1.0 - vUv.y, 1.7) * uA, 1.0);
            }`
    }));
    m.frustumCulled = false;
    m.renderOrder = 24;
    m.userData.u = u;
    return m;
}

/** Cortinas de aurora no céu. `level` sobe quando um capítulo termina. */
export class Curtains {
    constructor(scene) {
        this.u = { uTime: { value: 0 }, uLevel: { value: 0 } };
        this.level = 0;
        const mat = new THREE.ShaderMaterial({
            uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
            vertexShader: `varying vec2 vUv; uniform float uTime;
                void main() { vUv = uv; vec3 p = position;
                    p.z += sin(p.x * 0.0019 + uTime * 0.12) * 260.0 + sin(p.x * 0.0051 - uTime * 0.17) * 90.0;
                    p.x += sin(p.x * 0.003 + uTime * 0.09) * 120.0;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
            fragmentShader: `varying vec2 vUv; uniform float uTime, uLevel;
                ${GLSL_NOISE}
                void main() {
                    float rays = gfxNoise(vec2(vUv.x * 160.0, uTime * 0.25)) * 0.6 + gfxNoise(vec2(vUv.x * 47.0 - uTime * 0.12, 3.0)) * 0.6;
                    float band = smoothstep(0.12, 0.85, gfxNoise(vec2(vUv.x * 7.0 + uTime * 0.05, uTime * 0.04)));
                    float y = vUv.y;
                    float v = smoothstep(0.0, 0.07, y) * pow(1.0 - y, 2.0);
                    vec3 c = mix(vec3(0.08, 0.95, 0.5), vec3(0.45, 0.2, 0.95), smoothstep(0.12, 0.7, y + rays * 0.12));
                    float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
                    gl_FragColor = vec4(c * v * (0.25 + rays) * band * ends * uLevel, 1.0);
                }`
        });
        this.group = new THREE.Group();
        for (const [z, ry, y] of [[-1500, 0, 520], [-1900, 1.9, 620], [-1700, -2.1, 560]]) {
            const g = new THREE.PlaneGeometry(4600, 900, 160, 1);
            const m = new THREE.Mesh(g, mat);
            const h = new THREE.Group();
            m.position.set(0, y + 260, z);
            m.frustumCulled = false;
            m.renderOrder = 910;
            h.rotation.y = ry;
            h.add(m);
            this.group.add(h);
        }
        scene.add(this.group);
        this.group.visible = false;
    }

    update(dt, cam) {
        this.u.uTime.value += dt;
        this.u.uLevel.value = lerp(this.u.uLevel.value, this.level, 1 - Math.exp(-dt * 0.9));
        this.group.visible = this.u.uLevel.value > 0.005;
        this.group.position.set(cam.x, 0, cam.z);
    }
}

/** Riscos de velocidade em volta da câmera, na direção do voo. */
export class SpeedLines {
    constructor(scene, n = 140) {
        const g = new THREE.BufferGeometry();
        const p = new Float32Array(n * 6), s = new Float32Array(n * 2), e = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.283, r = 5 + Math.random() * 26, z = Math.random();
            for (let k = 0; k < 2; k++) {
                p.set([Math.cos(a) * r, Math.sin(a) * r, 0], (i * 2 + k) * 3);
                s[i * 2 + k] = z;
                e[i * 2 + k] = k;
            }
        }
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
        g.setAttribute('aE', new THREE.BufferAttribute(e, 1));
        this.u = { uT: { value: 0 }, uK: { value: 0 } };
        this.lines = new THREE.LineSegments(g, new THREE.ShaderMaterial({
            uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: `attribute float aS, aE; uniform float uT, uK; varying float vA;
                void main() { float z = fract(aS + uT) * 130.0 - 100.0; vec3 p = vec3(position.xy, z + aE * (3.0 + 15.0 * uK));
                    vA = uK * (1.0 - aE) * smoothstep(-100.0, -60.0, z); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
            fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(0.5, 0.85, 0.95) * vA * 0.4, 1.0); }'
        }));
        this.lines.frustumCulled = false;
        this.lines.renderOrder = 31;
        scene.add(this.lines);
    }

    update(dt, cam, k) {
        this.lines.visible = k > 0.02;
        this.u.uK.value = k;
        this.u.uT.value = (this.u.uT.value + dt * (0.5 + k * 1.7)) % 1;
        this.lines.position.copy(cam.position);
        this.lines.quaternion.copy(cam.quaternion);
    }
}

/**
 * Chuva ou neve em volta da câmera. Cada risco é função do tempo no vértice:
 * p = mod(base·caixa + v·t − câmera, caixa) − caixa/2, então nada nasce nem morre.
 */
const WEATHER = {
    chuva: { v: [9, -42, 5], box: [70, 50, 70], len: 0.03, color: [0.62, 0.72, 0.82], a: 0.34 },
    neve: { v: [8, -2.2, 3.5], box: [60, 40, 60], len: 0.022, color: [0.9, 0.96, 1], a: 0.7 }
};
export class Weather {
    constructor(scene, n) {
        const g = new THREE.BufferGeometry();
        const b = new Float32Array(n * 6), e = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            const p = [Math.random(), Math.random(), Math.random()];
            b.set([...p, ...p], i * 6);
            e[i * 2 + 1] = 1;
        }
        g.setAttribute('position', new THREE.BufferAttribute(b, 3));
        g.setAttribute('aE', new THREE.BufferAttribute(e, 1));
        this.u = { uT: { value: 0 }, uV: { value: _v.clone() }, uBox: { value: _v.clone() }, uLen: { value: 0 }, uC: { value: new THREE.Vector4() }, uMove: { value: _v.clone() } };
        this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
            uniforms: this.u, transparent: true, depthWrite: false,
            vertexShader: `attribute float aE; uniform float uT, uLen; uniform vec3 uV, uBox, uMove; varying float vA;
                void main() {
                    vec3 p = mod(position * uBox + uV * uT - cameraPosition, uBox) - uBox * 0.5;
                    vA = (1.0 - smoothstep(0.55, 1.0, length(p) / (uBox.x * 0.5))) * smoothstep(1.5, 5.0, length(p)) * (0.35 + 0.65 * aE);
                    p += cameraPosition - (uV - uMove * 0.5) * uLen * (1.0 - aE);
                    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
                }`,
            fragmentShader: 'uniform vec4 uC; varying float vA; void main() { gl_FragColor = vec4(uC.rgb, uC.a * vA); }'
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 32;
        this.mesh.visible = false;
        scene.add(this.mesh);
    }

    set(kind) {
        const w = WEATHER[kind];
        this.kind = w ? kind : '';
        this.mesh.visible = !!w;
        if (!w) return;
        this.u.uV.value.fromArray(w.v);
        this.u.uBox.value.fromArray(w.box);
        this.u.uLen.value = w.len;
        this.u.uC.value.set(...w.color, w.a);
    }

    update(dt, velocity) {
        this.u.uT.value = (this.u.uT.value + dt) % 600;
        this.u.uMove.value.copy(velocity);
    }
}

/** Raio: tronco quebrado com ramos, em fitas voltadas para a câmera. Apaga em 0,35 s com duas repiques. */
export class Lightning {
    constructor(scene) {
        this.scene = scene;
        this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.6, 7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.level = 0;
        this.t = 9;
        scene.add(this.mesh);
    }

    fire(at, camera) {
        const pos = [];
        const side = _v.subVectors(at, camera.position).setY(0).normalize();
        const sx = -side.z, sz = side.x;
        const branch = (x, y, z, drift, w, end) => {
            while (y > end) {
                const ny = y - 14 - Math.random() * 26;
                const nx = x + (Math.random() - 0.5) * 34 + drift, nz = z + (Math.random() - 0.5) * 34;
                const a = [x - sx * w, y, z - sz * w, x + sx * w, y, z + sz * w], b = [nx - sx * w * 0.8, ny, nz - sz * w * 0.8, nx + sx * w * 0.8, ny, nz + sz * w * 0.8];
                pos.push(...a, ...b.slice(0, 3), ...a.slice(3), ...a.slice(3), ...b.slice(0, 3), ...b.slice(3));
                if (w > 0.7 && Math.random() < 0.3) branch(nx, ny, nz, (Math.random() - 0.5) * 40, w * 0.4, ny - 120);
                x = nx; y = ny; z = nz;
            }
        };
        branch(at.x, 620, at.z, 0, 1.5, at.y);
        this.mesh.geometry.dispose();
        this.mesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        this.mesh.visible = true;
        this.t = 0;
    }

    update(dt) {
        this.t += dt;
        const t = this.t;
        this.level = t < 0.4 ? Math.exp(-t * 9) * (0.55 + 0.45 * Math.sin(t * 62)) : 0;
        this.mat.opacity = this.level;
        this.mesh.visible = this.level > 0.01;
    }

    dispose() {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mat.dispose();
    }
}
