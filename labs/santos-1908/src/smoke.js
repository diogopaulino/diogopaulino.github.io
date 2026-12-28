/**
 * smoke — fumaça de carvão e vapor d'água iluminados pelo sol, uma chamada de desenho por conjunto.
 *
 * Função pura do tempo do filme. O baforo i de uma fonte com vida T:
 *   idade      a = (t + i·T/n) mod T          nascimento  tb = t − a
 *   origem     fonte(tb)                      a chaminé anda, a fumaça velha fica para trás
 *   arrasto    τ(a) = T₀·(1 − e^(−a/T₀))      o ar freia o jato em T₀ = 0,9 s
 *   posição    fonte(tb) + v_navio·τ + vento·(a − τ) + empuxo·a^(2/3)·ŷ + turbilhão(a)
 *   raio       r = r₀ + k·a^0,75              a pluma abre por mistura
 *   opacidade  α = α₀·(1 − e^(−5a))·(1 − a/T)^1,6·(2,6·r₀/r)^0,8
 * Os baforos são ordenados de trás para a frente a cada quadro: o quadro repetido é idêntico.
 */
import * as THREE from 'three';
import { fbm2, seeded, clamp, smoothstep } from '../../shared/gfx/core.js';
import { CUTS, kasatoPose } from './config.js';

export const WIND = new THREE.Vector3(1.1, 0, -1.5); // brisa leve de NW, m/s
const T0 = 0.9;
let atlas = null;

/** 2 × 2 baforos: RG normal, B espessura, A silhueta. */
function puffAtlas(size) {
    if (atlas) return atlas;
    const n = size;
    const h = new Float32Array(n * n);
    const cell = n / 2;
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const cx = Math.floor(i / cell);
            const cy = Math.floor(j / cell);
            const u = (i % cell + 0.5) / cell * 2 - 1;
            const v = (j % cell + 0.5) / cell * 2 - 1;
            const seed = 31 + cx * 17 + cy * 53;
            const wx = fbm2(u * 1.6 + seed, v * 1.6, 3, 0, seed) - 0.5;
            const wy = fbm2(u * 1.6, v * 1.6 + seed, 3, 0, seed + 1) - 0.5;
            const r = Math.hypot(u + wx * 0.75, v + wy * 0.75);
            const billow = 1 - Math.abs(fbm2(u * 2.6 + wx * 2 + seed, v * 2.6 + wy * 2, 4, 0, seed + 2) * 2 - 1);
            const edge = 1 - smoothstep(0.72, 1, Math.hypot(u, v));
            h[j * n + i] = Math.max(0, (1 - r * r * 1.25) * 0.62 + (billow - 0.55) * 0.75) * edge;
        }
    }
    // desfoque curto: o detalhe miúdo da fumaça some na mistura, só fica o rolo grande
    const R = Math.max(1, Math.round(n / 128));
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 0], [0, 1]]) {
        const src = h.slice();
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            let sum = 0;
            for (let k = -R; k <= R; k++) sum += src[Math.min(n - 1, Math.max(0, j + dy * k)) * n + Math.min(n - 1, Math.max(0, i + dx * k))];
            h[j * n + i] = sum / (2 * R + 1);
        }
    }
    const data = new Uint8Array(n * n * 4);
    const at = (i, j) => h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const o = (j * n + i) * 4;
            const dx = (at(i - 1, j) - at(i + 1, j)) * cell * 0.2;
            const dy = (at(i, j - 1) - at(i, j + 1)) * cell * 0.2;
            const l = Math.hypot(dx, dy, 1);
            data[o] = 127.5 + 127.5 * dx / l;
            data[o + 1] = 127.5 + 127.5 * dy / l;
            data[o + 2] = 255 * clamp(at(i, j) * 1.2, 0, 1);
            data[o + 3] = 255 * smoothstep(0, 0.72, at(i, j));
        }
    }
    atlas = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.magFilter = THREE.LinearFilter;
    atlas.generateMipmaps = true;
    atlas.needsUpdate = true;
    return atlas;
}

/**
 * Pose do Kasato em qualquer instante, inclusive antes do corte: dentro do plano corrente o
 * navio vinha em linha reta à velocidade de agora, senão a fumaça saltaria junto com o filme.
 */
export function shipTrack(tb, t, out) {
    let c = 0;
    for (const k of CUTS) if (k <= t) c = k;
    kasatoPose(Math.max(tb, c), out);
    if (tb < c) {
        out.x += Math.sin(out.heading) * out.speed * (tb - c);
        out.z += Math.cos(out.heading) * out.speed * (tb - c);
    }
    return out;
}

export class SmokeField {
    /** @param {number} max  baforos no total */
    constructor(max, tier) {
        this.max = max;
        this.sources = [];
        this.used = 0;
        const quad = new THREE.PlaneGeometry(2, 2);
        const geo = new THREE.InstancedBufferGeometry();
        geo.index = quad.index;
        geo.setAttribute('position', quad.attributes.position);
        const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aPos', attr(4));   // xyz, raio
        geo.setAttribute('aLook', attr(4));  // giro, célula, opacidade, idade 0–1
        geo.setAttribute('aTone', attr(4));  // albedo rgb, transmissão
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
        this.uniforms = {
            uMap: { value: puffAtlas(tier === 'low' ? 256 : 512) },
            uSunDir: { value: new THREE.Vector3(-0.86, 0.5, 0.07) },
            uSun: { value: new THREE.Color() },
            uZenith: { value: new THREE.Color() },
            uHorizon: { value: new THREE.Color() }
        };
        this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            transparent: true,
            depthWrite: false,
            vertexShader: /* glsl */ `
                attribute vec4 aPos, aLook, aTone;
                varying vec2 vUv; varying vec4 vTone; varying vec3 vView; varying float vA; varying vec2 vRot, vQuad;
                void main() {
                    vQuad = position.xy;
                    float c = cos(aLook.x), s = sin(aLook.x);
                    vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
                    vView = mv.xyz;
                    mv.xy += mat2(c, s, -s, c) * position.xy * aPos.w;
                    // chega para a câmera meio raio: o baforo não é cortado pelo casco em que encosta
                    mv.z += aPos.w * 0.35;
                    gl_Position = projectionMatrix * mv;
                    vec2 cell = vec2(mod(aLook.y, 2.0), floor(aLook.y * 0.5));
                    vUv = (position.xy * 0.485 + 0.5 + cell) * 0.5;
                    vRot = vec2(c, s); vTone = aTone; vA = aLook.z;
                }`,
            fragmentShader: /* glsl */ `
                uniform sampler2D uMap; uniform vec3 uSunDir, uSun, uZenith, uHorizon;
                varying vec2 vUv; varying vec4 vTone; varying vec3 vView; varying float vA; varying vec2 vRot, vQuad;
                void main() {
                    vec4 m = texture2D(uMap, vUv);
                    float a = m.a * vA;
                    if (a < 0.004) discard;
                    // volume da bola somado ao relevo do baforo: só o relevo parece pedra
                    vec2 q = (m.rg * 2.0 - 1.0) * 0.55 + vQuad * 0.6;
                    vec3 n = normalize(vec3(mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * q, sqrt(max(0.05, 1.0 - dot(q, q)))));
                    vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
                    vec3 l = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
                    float wrap = clamp(dot(n, l) * 0.6 + 0.4, 0.0, 1.0);
                    // contraluz: a borda fina acende, o miolo espesso não
                    float mu = max(dot(normalize(vView), l), 0.0);
                    float thin = (1.0 - m.b) * vTone.a;
                    vec3 sun = uSun * (wrap * (0.55 + 0.45 * thin) + thin * (0.35 * pow(mu, 3.0) + 1.6 * pow(mu, 24.0)));
                    vec3 amb = mix(uHorizon * 0.6, uZenith * 1.3, dot(n, up) * 0.5 + 0.5);
                    gl_FragColor = vec4(vTone.rgb * (sun + amb * (0.7 + 0.3 * thin)), a);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 20;
        this.mesh.name = 'fumaça';
        this.order = [];
    }

    /**
     * @param {object} o
     * @param {number} o.n  baforos      @param {number} o.life  segundos
     * @param {(tb: number, t: number, out: THREE.Vector3) => (void|THREE.Vector3)} o.at  boca da fonte no instante tb; devolve a velocidade dela
     * @param {(tb: number, t: number) => number} [o.gate]  0–1: vazão no instante do nascimento
     */
    add({ n, life, at, gate = null, rise = 2.2, jet = [0, 0, 0], r0 = 0.6, grow = 1.6, alpha = 0.5, tone = [0.12, 0.11, 0.1], thin = 0.35, wander = 1, seed = 1 }) {
        n = Math.min(n, this.max - this.used);
        const rnd = seeded(seed * 7919);
        const puffs = Array.from({ length: n }, (_, i) => ({ off: (i + rnd() * 0.7) * life / n, a: rnd() * 6.283, b: rnd() * 6.283, s: 0.75 + rnd() * 0.5, v: rnd() - 0.5, c: Math.floor(rnd() * 4), k: 0.85 + rnd() * 0.3 }));
        const src = { life, at, gate, rise, jet, r0, grow, alpha, tone, thin, wander, puffs, first: this.used };
        this.used += n;
        this.sources.push(src);
        return src;
    }

    update(t, camera, sky) {
        const u = this.uniforms;
        u.uSunDir.value.copy(sky.sunDir);
        u.uSun.value.copy(sky.lightColor).multiplyScalar(sky.lightIntensity / Math.PI);
        u.uZenith.value.copy(sky.zenithColor);
        u.uHorizon.value.copy(sky.horizonColor);
        const list = this.order;
        list.length = 0;
        const o = new THREE.Vector3();
        const cam = camera.position;
        for (const s of this.sources) {
            for (const p of s.puffs) {
                const age = (((t + p.off) % s.life) + s.life) % s.life;
                const tb = t - age;
                const flow = s.gate ? s.gate(tb, t) : 1;
                if (flow < 0.02) continue;
                const v = s.at(tb, t, o);
                const f = age / s.life;
                const drag = T0 * (1 - Math.exp(-age / T0));
                const w = age - drag;
                const lift = s.rise * Math.pow(age, 2 / 3) * (0.86 + p.v * 0.3);
                const sw = s.wander * Math.pow(age, 0.8);
                const x = o.x + (s.jet[0] + (v ? v.x : 0)) * drag + WIND.x * w * p.k + Math.sin(age * 0.7 + p.a) * sw * 0.36;
                const y = o.y + s.jet[1] * drag + lift + Math.sin(age * 0.9 + p.b) * sw * 0.22;
                const z = o.z + (s.jet[2] + (v ? v.z : 0)) * drag + WIND.z * w * p.k + Math.cos(age * 0.6 + p.b) * sw * 0.36;
                const r = (s.r0 + s.grow * Math.pow(age, 0.75)) * p.s;
                const al = s.alpha * flow * (1 - Math.exp(-5 * age)) * Math.pow(1 - f, 1.6) * Math.min(1, Math.pow(s.r0 * 2.6 / r, 0.8));
                if (al < 0.004) continue;
                list.push({ x, y, z, r, al, rot: p.a + age * p.v * 0.5, c: p.c, f, s, d: (x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2 });
            }
        }
        list.sort((a, b) => b.d - a.d);
        const g = this.mesh.geometry;
        const P = g.attributes.aPos;
        const L = g.attributes.aLook;
        const C = g.attributes.aTone;
        list.forEach((q, i) => {
            P.setXYZW(i, q.x, q.y, q.z, q.r);
            L.setXYZW(i, q.rot, q.c, q.al, q.f);
            // o carvão clareia ao se diluir
            const k = 1 + q.f * 0.9;
            C.setXYZW(i, q.s.tone[0] * k, q.s.tone[1] * k, q.s.tone[2] * k, q.s.thin);
        });
        g.instanceCount = list.length;
        this.mesh.visible = list.length > 0;
        P.needsUpdate = L.needsUpdate = C.needsUpdate = true;
    }
}
