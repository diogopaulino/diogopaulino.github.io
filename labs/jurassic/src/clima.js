import * as THREE from 'three';
import { nivel } from './motor.js';

const N = 90;
/** Nuvenzinhas macias que nascem, crescem e somem: poeira do passo e bafo no frio. */
export class Sopro {
    constructor() {
        const g = new THREE.BufferGeometry(); this.a = {}; for (const [n, k] of [['position', 3], ['vel', 3], ['dado', 4], ['cor', 3]]) { this.a[n] = new THREE.BufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, this.a[n]); }
        this.a.dado.array.fill(-99); this.u = { t: { value: 0 }, px: { value: 1 } }; this.i = 0;
        this.o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, toneMapped: false,
            vertexShader: 'attribute vec3 vel, cor; attribute vec4 dado; uniform float t, px; varying float a, s; varying vec3 vC; void main(){ float i = t - dado.x, k = i / dado.y; vC = cor; s = dado.x * 7.; a = k < 0. || k > 1. ? 0. : dado.w * smoothstep(0., .12, k) * pow(1. - k, 1.6); vec3 p = position + vel * (1. - exp(-i * 2.2)) / 2.2; vec4 q = viewMatrix * vec4(p, 1.); gl_PointSize = a > 0. ? min(dado.z * (.35 + 1.5 * sqrt(max(k, 0.))) * px / -q.z, 420.) : 0.; gl_Position = a > 0. ? projectionMatrix * q : vec4(2., 2., 2., 1.); }',
            fragmentShader: 'varying float a, s; varying vec3 vC; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float r(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); } void main(){ vec2 p = gl_PointCoord * 2. - 1.; float d = length(p), n = r(p * 2.2 + s) * .6 + r(p * 5. - s) * .4; gl_FragColor = vec4(vC * (.85 + .3 * n), a * smoothstep(1., .1, d + (n - .5) * .7)); if (gl_FragColor.a < .004) discard;\n#include <colorspace_fragment>\n}' }));
        this.o.frustumCulled = false; this.o.renderOrder = 5;
    }

    /** @param p origem; @param v velocidade; @param o { vida, raio, forca, cor, abre, n } */
    solta(p, v, { vida = 1.4, raio = .3, forca = .3, cor, abre = .3, n = 6 }) {
        const { a, u } = this, w = () => (Math.random() - .5) * 2;
        for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % N; a.position.setXYZ(i, p.x + w() * raio * .4, p.y + Math.random() * raio * .15, p.z + w() * raio * .4); a.vel.setXYZ(i, v.x + w() * abre, v.y + Math.random() * abre * .5, v.z + w() * abre); a.dado.setXYZW(i, u.t.value + Math.random() * .08, vida * (.7 + Math.random() * .6), raio * (.7 + Math.random() * .7), forca * (.6 + Math.random() * .6)); a.cor.setXYZ(i, cor.r, cor.g, cor.b); }
        for (const q of Object.values(a)) q.needsUpdate = true;
    }

    quadro(dt, cam, H) { this.u.t.value += dt; this.u.px.value = H * cam.projectionMatrix.elements[5] * .5 * nivel.escala; }
}

const AR = { polen: { n: 170, cor: 0xfff2c4, a: .5, tam: .011, sobe: .02 }, poeira: { n: 150, cor: 0xffe3bd, a: .32, tam: .012, sobe: .05 }, frio: { n: 130, cor: 0xffffff, a: .34, tam: .012, sobe: -.09 } };
/** Pólen, poeira ou garoa fina suspensos perto da câmera. `esc` acompanha o porte da cena. */
export function particulas(tipo, esc) {
    const c = AR[tipo], n = Math.round(c.n * (nivel.leve ? .5 : 1)), p = new Float32Array(n * 3).map(() => Math.random()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const u = { t: { value: 0 }, px: { value: 1 }, L: { value: 7 * esc }, cor: { value: new THREE.Color(c.cor) }, foco: { value: new THREE.Vector3() } };
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false,
        vertexShader: `uniform float t, px, L; uniform vec3 foco; varying float a; void main(){ vec3 s = position, p = s * L + vec3(sin(t * .35 + s.y * 40.) * .25 + t * .12, t * ${c.sobe.toFixed(3)} + sin(t * .5 + s.x * 50.) * .12, cos(t * .3 + s.x * 40.) * .25) * L * .14; p = foco + mod(p - foco, L) - .5 * L; vec4 q = viewMatrix * vec4(p, 1.); float d = -q.z; a = smoothstep(.04 * L, .16 * L, d) * smoothstep(.75 * L, .4 * L, d) * smoothstep(.02, .3, p.y) * (.45 + .55 * sin(t * (.6 + s.z) + s.x * 90.)); gl_PointSize = clamp(${c.tam} * L * .14 * (.5 + s.z) * px / d, 1.2, 9.); gl_Position = projectionMatrix * q; }`,
        fragmentShader: `uniform vec3 cor; varying float a; void main(){ gl_FragColor = vec4(cor, max(a, 0.) * ${c.a} * smoothstep(1., .15, length(gl_PointCoord - .5) * 2.));\n#include <colorspace_fragment>\n}` }));
    o.frustumCulled = false; o.renderOrder = 6;
    o.quadro = (dt, cam, alvo, H) => { u.t.value += dt; u.foco.value.copy(cam.position).lerp(alvo, .5); u.px.value = H * cam.projectionMatrix.elements[5] * .5 * nivel.escala; };
    return o;
}
