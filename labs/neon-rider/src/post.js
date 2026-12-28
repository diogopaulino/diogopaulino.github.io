/**
 * Pós-processamento em HDR: brilho em pirâmide, tom fílmico, borrão radial com a velocidade e a
 * imagem de videocassete (rebobinar). Um único passe final junta tudo.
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
        this.quality = quality;
        const type = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
        const target = (samples = 0, depth = false) => new THREE.WebGLRenderTarget(4, 4, { type, samples, depthBuffer: depth, stencilBuffer: false });
        this.scene = target(quality.samples, true);
        this.down = Array.from({ length: quality.bloom }, () => target());
        this.up = Array.from({ length: quality.bloom - 1 }, () => target());

        this.uDown = { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } };
        this.qDown = pass(this.uDown, /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uFirst;
vec3 tap(vec2 o) {
    vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(24.));
    // Média de Karis no primeiro nível: um ponto muito claro não vira cintilação.
    return uFirst > .5 ? c / (1. + dot(c, vec3(.25))) : c;
}
void main() {
    vec3 c = tap(vec2(0.)) * .25 + (tap(vec2(-1.)) + tap(vec2(1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., -1.))) * .1875;
    if (uFirst > .5) {
        c /= max(1. - dot(c, vec3(.25)), .08);
        float l = max(c.r, max(c.g, c.b));
        c *= smoothstep(.55, 1.6, l);
    }
    gl_FragColor = vec4(c, 1.);
}`);
        this.uUp = { tMap: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: .5 } };
        this.qUp = pass(this.uUp, /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap, tBase;
uniform vec2 uTexel;
uniform float uMix;
void main() {
    vec3 c = texture2D(tMap, vUv).rgb * 4.;
    c += (texture2D(tMap, vUv + vec2(uTexel.x, 0.)).rgb + texture2D(tMap, vUv - vec2(uTexel.x, 0.)).rgb + texture2D(tMap, vUv + vec2(0., uTexel.y)).rgb + texture2D(tMap, vUv - vec2(0., uTexel.y)).rgb) * 2.;
    c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb + texture2D(tMap, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tMap, vUv + uTexel * vec2(-1., 1.)).rgb;
    gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, c / 16., uMix), 1.);
}`);
        this.uniforms = {
            tScene: { value: this.scene.texture },
            tBloom: { value: null },
            uTime: { value: 0 },
            uExposure: { value: 1.5 },
            uBloom: { value: .85 },
            /** Velocidade 0..1, choque 0..1 e videocassete 0..1. */
            uSpeed: { value: 0 },
            uShock: { value: 0 },
            uVhs: { value: 0 },
            uFade: { value: 1 },
            uCenter: { value: new THREE.Vector2(.5, .5) },
            uRes: { value: new THREE.Vector2(1, 1) }
        };
        this.qFinal = pass(this.uniforms, /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene, tBloom;
uniform float uTime, uExposure, uBloom, uSpeed, uShock, uVhs, uFade;
uniform vec2 uCenter, uRes;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

// ACES ajustado por Stephen Hill.
vec3 film(vec3 c) {
    c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
    vec3 a = c * (c + .0245786) - .000090537, b = c * (.983729 * c + .4329510) + .238081;
    return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b), 0., 1.);
}
vec3 look(vec2 uv) {
    vec2 d = uv - uCenter;
    float r = length(d * vec2(uRes.x / uRes.y, 1.));
    vec3 c = vec3(0.);
    #if BLUR > 1
    float k = uSpeed * smoothstep(.30, 1., r) * .034;
    float j = h21(gl_FragCoord.xy + fract(uTime) * 61.);
    for (int i = 0; i < BLUR; i++) c += texture2D(tScene, uv - d * k * (float(i) + j) / float(BLUR)).rgb;
    c /= float(BLUR);
    #else
    c = texture2D(tScene, uv).rgb;
    #endif
    float ca = (.0007 + uShock * .010 + uVhs * .004) * smoothstep(.1, .9, r);
    if (ca > .0009) {
        c.r = mix(c.r, texture2D(tScene, uv + d * ca * 2.).r, .85);
        c.b = mix(c.b, texture2D(tScene, uv - d * ca * 2.).b, .85);
    }
    return c + texture2D(tBloom, uv).rgb * uBloom;
}
void main() {
    vec2 uv = vUv;
    float band = 0.;
    if (uVhs > .001) {
        // Fita correndo para trás: faixas de ruído, linhas tremidas e cor escorrida.
        float line = floor(uv.y * 240.);
        float roll = fract(uv.y * 1.6 + uTime * 1.9);
        band = smoothstep(.10, .0, abs(roll - .5)) + smoothstep(.05, .0, abs(fract(uv.y * 2.7 + uTime * 3.1) - .3)) * .7;
        uv.x += (h21(vec2(line, floor(uTime * 60.))) - .5) * (.004 + band * .05) * uVhs;
        uv.y = fract(uv.y + uVhs * .012 * sin(uTime * 34.));
    }
    vec3 c = look(uv);
    if (uVhs > .001) {
        vec3 side = texture2D(tScene, uv + vec2(.010 * uVhs, 0.)).rgb;
        c = mix(c, vec3(side.r, c.g, texture2D(tScene, uv - vec2(.008 * uVhs, 0.)).b), .7 * uVhs);
        float snow = h21(vec2(floor(uv.x * 320.), floor(vUv.y * 240.)) + floor(uTime * 60.) * 7.1);
        c += band * uVhs * step(.55, snow) * .9;
    }
    c *= uExposure;
    vec2 q = vUv - .5;
    c *= 1. - dot(q, q) * .72;
    c = film(c);
    // Sombra puxada para o azul, luz para o âmbar.
    float l = dot(c, vec3(.2126, .7152, .0722));
    c = mix(c, c * mix(vec3(.90, .96, 1.12), vec3(1.05, 1.0, .95), smoothstep(.0, .6, l)), .8);
    c = mix(vec3(l), c, 1.08 - uVhs * .35);
    c = pow(c, vec3(1. / 2.2));
    if (uVhs > .001) c *= 1. - uVhs * .22 * step(.5, fract(vUv.y * 240.));
    c += (h21(gl_FragCoord.xy + fract(uTime * 7.) * 91.) - .5) * (.022 + uVhs * .07);
    gl_FragColor = vec4(c * uFade, 1.);
}`, { BLUR: quality.id === 'low' ? 1 : 6 });
    }

    setSize(w, h) {
        this.scene.setSize(w, h);
        this.uniforms.uRes.value.set(w, h);
        let a = w, b = h;
        this.down.forEach((t, i) => {
            a = Math.max(2, Math.ceil(a / 2));
            b = Math.max(2, Math.ceil(b / 2));
            t.setSize(a, b);
            this.up[i]?.setSize(a, b);
        });
    }

    render() {
        const r = this.renderer;
        let src = this.scene.texture, w = this.scene.width, h = this.scene.height;
        this.down.forEach((t, i) => {
            this.uDown.tMap.value = src;
            this.uDown.uTexel.value.set(1 / w, 1 / h);
            this.uDown.uFirst.value = i ? 0 : 1;
            r.setRenderTarget(t);
            this.qDown.render(r);
            src = t.texture;
            w = t.width;
            h = t.height;
        });
        for (let i = this.up.length - 1; i >= 0; i--) {
            this.uUp.tMap.value = src;
            this.uUp.tBase.value = this.down[i].texture;
            this.uUp.uTexel.value.set(1 / w, 1 / h);
            this.uUp.uMix.value = i === 0 ? .62 : .55;
            r.setRenderTarget(this.up[i]);
            this.qUp.render(r);
            src = this.up[i].texture;
            w = this.up[i].width;
            h = this.up[i].height;
        }
        this.uniforms.tBloom.value = src;
        r.setRenderTarget(null);
        this.qFinal.render(r);
    }
}
