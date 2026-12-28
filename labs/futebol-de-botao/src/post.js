/**
 * Pós-processamento em HDR: profundidade de campo discreta, brilho só no que estoura, tom fílmico,
 * vinheta e grão. A cena é desenhada num alvo com MSAA e tudo se junta num passe final.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, defines, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false
}));

export class Post {
    constructor(renderer, quality) {
        this.renderer = renderer;
        const type = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
        const target = (samples = 0, depth = false) => new THREE.WebGLRenderTarget(4, 4, { type, samples, depthBuffer: depth, stencilBuffer: false });
        this.scene = target(quality.samples, true);
        if (quality.dof) {
            this.scene.depthTexture = new THREE.DepthTexture(4, 4);
            this.scene.depthTexture.type = THREE.UnsignedIntType;
        }
        this.chain = Array.from({ length: quality.bloom }, () => target());
        this.uBlur = { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } };
        this.qBlur = pass(this.uBlur, /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uFirst;
vec3 tap(vec2 o) { return min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(16.)); }
void main() {
    vec3 c = tap(vec2(0.)) * .25 + (tap(vec2(-1.)) + tap(vec2(1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., -1.))) * .1875;
    if (uFirst > .5) c *= smoothstep(1.1, 3.2, max(c.r, max(c.g, c.b)));
    gl_FragColor = vec4(c, 1.);
}`);
        if (quality.dof) {
            this.half = target();
            this.uHalf = { tMap: { value: this.scene.texture } };
            this.qHalf = pass(this.uHalf, 'varying vec2 vUv; uniform sampler2D tMap; void main() { gl_FragColor = vec4(min(texture2D(tMap, vUv).rgb, vec3(14.)), 1.); }');
        }
        this.uniforms = {
            tHalf: { value: this.half?.texture ?? null }, tScene: { value: this.scene.texture }, tDepth: { value: this.scene.depthTexture ?? null },
            tA: { value: this.chain[0].texture }, tB: { value: this.chain.at(-1).texture },
            uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uExposure: { value: 1 },
            uNear: { value: 0.02 }, uFar: { value: 30 }, uFocus: { value: 1.5 }, uAperture: { value: 1 }, uFade: { value: 1 }, uBars: { value: 0 }
        };
        this.qFinal = pass(this.uniforms, /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene, tDepth, tA, tB, tHalf;
uniform vec2 uRes;
uniform float uTime, uExposure, uNear, uFar, uFocus, uAperture, uFade, uBars;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// AgX (Troy Sobotka), aproximação polinomial de Benjamin Wrensch.
vec3 agx(vec3 c) {
    const mat3 I = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
    const mat3 O = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
    c = clamp((log2(max(I * c, 1e-10)) + 12.47393) / 16.5, 0., 1.);
    vec3 a = c * c, b = a * a;
    c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
    c = pow(max(c, 0.), vec3(1.24));
    float l = dot(c, vec3(.2126, .7152, .0722));
    c = l + (c - l) * 1.18;
    return O * c;
}
#ifdef DOF
float dist(vec2 uv) { float z = texture2D(tDepth, uv).r; return uNear * uFar / (uFar - z * (uFar - uNear)); }
// círculo de confusão em pixels, com teto
float coc(vec2 uv) { float d = dist(uv); return clamp((1. - uFocus / d) * uAperture, -1., 1.) * uRes.y * .0105; }
#endif
void main() {
    vec2 uv = vUv;
    vec3 c = texture2D(tScene, uv).rgb;
    #ifdef DOF
    float own = coc(uv), r = abs(own);
    // ruído intercalado: cada bloco 3×3 cobre o disco inteiro e o grão quase some
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, sum = 1.;
    float reach = uRes.y * .0105;
    c = mix(c, texture2D(tHalf, uv).rgb, smoothstep(.6, 2., r));
    for (int i = 1; i <= DOF; i++) {
        float t = sqrt((float(i) - .5) / float(DOF)) * reach, a = float(i) * 2.39996 + j;
        vec2 o = uv + vec2(cos(a), sin(a)) * t / uRes;
        float q = coc(o);
        // vizinho nítido à frente não vaza para o fundo borrado
        float w = smoothstep(t - 1.6, t + .8, q > own ? min(abs(q), max(r, q < 0. ? abs(q) : r)) : abs(q));
        c += texture2D(tHalf, o).rgb * w;
        sum += w;
    }
    c /= sum;
    #endif
    c += texture2D(tA, uv).rgb * .10 + texture2D(tB, uv).rgb * .16;
    vec2 q = uv - .5;
    c *= uExposure * (1. - dot(q, q) * .62);
    c = clamp(agx(c), 0., 1.);
    c += (h21(gl_FragCoord.xy + fract(uTime * 7.) * 91.) - .5) * .014;
    c *= step(uBars * .1, min(uv.y, 1. - uv.y)) * uFade;
    gl_FragColor = vec4(c, 1.);
}`, quality.dof ? { DOF: quality.dof } : {});
    }

    setSize(w, h) {
        this.scene.setSize(w, h);
        this.half?.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
        this.uniforms.uRes.value.set(w, h);
        this.chain.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))));
    }

    render() {
        const r = this.renderer;
        let src = this.scene;
        this.chain.forEach((t, i) => {
            this.uBlur.tMap.value = src.texture;
            this.uBlur.uTexel.value.set((i ? 1 : 1.6) / src.width, (i ? 1 : 1.6) / src.height);
            this.uBlur.uFirst.value = i ? 0 : 1;
            r.setRenderTarget(t);
            this.qBlur.render(r);
            src = t;
        });
        if (this.half) {
            r.setRenderTarget(this.half);
            this.qHalf.render(r);
        }
        r.setRenderTarget(null);
        this.qFinal.render(r);
    }

    dispose() {
        this.scene.depthTexture?.dispose();
        this.scene.dispose();
        this.chain.forEach(t => t.dispose());
        this.half?.dispose();
        for (const q of [this.qBlur, this.qFinal, this.qHalf].filter(Boolean)) {
            q.material.dispose();
            q.dispose();
        }
    }
}
