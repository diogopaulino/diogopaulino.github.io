/**
 * Céu, silhueta distante da cidade e água sob a ponte, tudo em um domo ao redor da câmera.
 * Prédios distantes são faixas no azimute θ: três camadas, cada célula sorteia altura e janelas.
 */

import * as THREE from 'three';
import { COMMON, shared } from './glsl.js?v=30';

export class Sky {
    constructor(scene) {
        this.uniforms = { ...shared, uBridge: { value: 0 }, uGlow: { value: new THREE.Color(0x5a2a5a) } };
        const material = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: /* glsl */ `
varying vec3 vD;
void main() {
    vD = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = p.xyww;
}`,
            fragmentShader: /* glsl */ `
${COMMON}
uniform float uBridge;
uniform vec3 uGlow;
varying vec3 vD;

void layer(inout vec3 col, float th, float el, float n, float hi, float seed, float haze, float px) {
    float u = th / 6.2831853 * n, i = floor(u), f = fract(u) - .5;
    float k = h11(i * 1.31 + seed), w = .30 + .19 * h11(i * 2.17 + seed);
    float H = hi * (.22 + .78 * k * k);
    float step2 = H * (1. + .16 * step(.5, h11(i + seed * 3.)));
    float top = abs(f) < w * .45 ? step2 : H;
    float in_ = step(abs(f), w) * smoothstep(px, -px, el - top);
    if (in_ <= 0.) return;
    vec2 g = vec2((f + .5) * floor(9. + 9. * h11(i * 3.3 + seed)), el / .0062);
    vec2 c = floor(g), q = fract(g);
    float r = h31(vec3(c, i + seed));
    float lit = step(.70, r) * smoothstep(.12, .3, q.x) * smoothstep(.88, .7, q.x) * smoothstep(.15, .4, q.y) * smoothstep(.95, .7, q.y);
    vec3 tone = mix(vec3(1., .72, .42), vec3(.65, .82, 1.), step(.90, r));
    vec3 body = uFogC * (.32 + .25 * k) + tone * lit * (.30 + .9 * fract(r * 17.)) * .75;
    float edge = exp(-abs(el - top) * 900.) * step(.72, h11(i * 5.1 + seed));
    body += mix(uAccent, uGlow * 3., step(.5, k)) * edge * .55;
    col = mix(col, mix(body, uFogC, haze * exp(-el * 9.)), in_);
}

vec3 firmament(vec3 d, float px) {
    float el = d.y / max(length(d.xz), 1e-3), th = atan(d.x, -d.z);
    float h = max(d.y, 0.);
    vec3 col = mix(uFogC, uFogZ, 1. - exp(-h * 4.2));
    // Nuvens baixas acesas por baixo pela cidade.
    vec2 cp = d.xz / (h + .16);
    float c1 = texture2D(uNoise, cp * .034 + uTime * .0006).b, c2 = texture2D(uNoise, cp * .11 - uTime * .0011).g;
    float cl = smoothstep(.42, .78, c1 * .68 + c2 * .42);
    col += mix(uGlow, uFogC, .35) * cl * exp(-h * 3.4) * .62;
    col *= 1. - .30 * cl * smoothstep(.1, .5, h);
    // Lua atrás do véu.
    vec3 m = normalize(vec3(-.42, .36, -.83));
    float md = acos(clamp(dot(normalize(d), m), -1., 1.));
    float disc = smoothstep(.0305, .0285, md);
    float crater = texture2D(uNoise, (d.xy - m.xy) * 3.1).g;
    col += vec3(.92, .86, .78) * disc * (.35 + .75 * crater) * (1. - cl * .75);
    col += vec3(.36, .33, .42) * exp(-md * 9.) * .34 * (1. - cl * .5);
    // Estrelas onde não há nuvem.
    vec2 sp = vec2(th * 210., d.y * 260.);
    float st = h31(vec3(floor(sp), 3.));
    col += step(.994, st) * smoothstep(.45, .05, length(fract(sp) - .5)) * h * (1. - cl) * (.2 + 60. * (st - .994));
    if (el > -.01) {
        float tall = mix(.105, .13, uBridge);
        layer(col, th, el, 150., tall * .55, 11., .85, px);
        layer(col, th + .021, el, 104., tall * .80, 29., .62, px);
        layer(col, th + .013, el, 67., tall, 53., .40, px);
    }
    return col;
}

void main() {
    vec3 d = normalize(vD);
    float px = fwidth(d.y);
    vec3 col;
    if (d.y >= 0. || uBridge < .02) col = firmament(vec3(d.x, max(d.y, 0.), d.z), px);
    else {
        // Água: a silhueta virada, esticada pelas ondas.
        float t = 20. / max(-d.y, .004);
        vec2 w = uCam.xz + d.xz * t;
        float amp = clamp(60. / t, .03, 1.);
        float n1 = texture2D(uNoise, w * .012 + uTime * .010).g - .5, n2 = texture2D(uNoise, w * .055 - uTime * .021).b - .5;
        vec3 r = vec3(d.x + n2 * .02, -d.y * (.55 + .9 * (n1 + n2) * .6) + abs(n1) * .02, d.z);
        vec3 a = firmament(normalize(r), px * 3.), b = firmament(normalize(vec3(r.x, r.y * .45, r.z)), px * 3.);
        float F = mix(.08, .85, pow(1. - clamp(-d.y, 0., 1.), 5.));
        col = mix(a, b, .5) * F * (.75 + n2 * 1.4 * amp) + uFogZ * .35;
        col = mix(col, uFogC, exp(-(-d.y) * 60.) * .55);
    }
    gl_FragColor = vec4(col, 1.);
}`
        });
        this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
        this.mesh.frustumCulled = false;
        // Por último entre os opacos: só pinta o que sobrou.
        this.mesh.renderOrder = 3;
        scene.add(this.mesh);
    }
}
