// Imagem: MSAA na captura e, com a câmera parada, soma de quadros com deslocamento de subpixel e de lente.
// Cada pixel guarda no alfa quantas amostras já somou; o que se move (telas, LEDs, peças) sai com alfa 0
// e nunca contamina o fundo.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const MAXN = 96;

const pass = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

export class Imagem {
    constructor(renderer, { samples = 4, bloom = 5, max = MAXN } = {}) {
        this.r = renderer;
        this.max = max;
        this.samples = samples;
        const mk = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
        this.cena = mk({ samples, depthBuffer: true });
        this.hist = [mk(), mk()];
        this.pir = Array.from({ length: bloom }, () => mk());
        this.sobe = Array.from({ length: bloom - 1 }, () => mk());
        this.n = 0;
        this.giro = 0;
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
        this.quad.frustumCulled = false;
        this.qs = new THREE.Scene();
        this.qs.add(this.quad);
        this.qc = new THREE.Camera();
        this.acc = pass(`varying vec2 vUv; uniform sampler2D tA, tH; uniform float zera, vivo, teto;
            void main(){
                vec4 c = texture2D(tA, vUv), h = texture2D(tH, vUv);
                c.rgb = min(c.rgb, vec3(60.));
                if (zera > .5) h.a = 0.;
                if (c.a < .5) {
                    float k = h.a < 0. ? vivo : 1.;
                    gl_FragColor = vec4(mix(h.rgb, c.rgb, k), -1.);
                } else {
                    float n = max(h.a, 0.);
                    gl_FragColor = vec4(mix(h.rgb, c.rgb, max(1. / (n + 1.), 1. / teto)), min(n + 1., teto));
                }
            }`, { tA: { value: null }, tH: { value: null }, zera: { value: 1 }, vivo: { value: .5 }, teto: { value: max } });
        this.desce = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float prim;
            vec3 s(float x, float y){ vec3 c = texture2D(t, vUv + vec2(x, y) * px).rgb; return prim > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .12) : c; }
            void main(){
                vec3 c = s(0., 0.) * .125 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125
                    + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * .0625 + (s(-2., -2.) + s(2., -2.) + s(-2., 2.) + s(2., 2.)) * .03125;
                gl_FragColor = vec4(c, 1.);
            }`, { t: { value: null }, px: { value: new THREE.Vector2() }, prim: { value: 0 } });
        this.somaB = pass(`varying vec2 vUv; uniform sampler2D t, b; uniform vec2 px; uniform float k;
            void main(){ vec3 c = vec3(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) c += texture2D(t, vUv + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j)));
            gl_FragColor = vec4(mix(texture2D(b, vUv).rgb, c / 16., k), 1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .55 } });
        this.fim = pass(`varying vec2 vUv; uniform sampler2D t, b; uniform float exp, brilho, seed, flash, preto, sat, contraste; uniform vec2 res; uniform vec3 wb;
            vec3 curva(vec3 x){ vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232; }
            vec3 agx(vec3 c){
                const mat3 A = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859);
                const mat3 B = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405);
                const mat3 S = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956);
                const mat3 T = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187);
                c = A * (S * c);
                c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.);
                c = curva(c);
                float l = dot(c, vec3(.2126, .7152, .0722));
                c = pow(max(c, 0.), vec3(contraste)) * 1.02;
                c = l + sat * (c - l);
                c = B * c;
                c = pow(max(c, 0.), vec3(2.2));
                return clamp(T * c, 0., 1.);
            }
            float rnd(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
            void main(){
                vec3 c = texture2D(t, vUv).rgb;
                c = mix(c, texture2D(b, vUv).rgb, brilho);
                vec2 q = (vUv - .5) * vec2(min(res.x / res.y, 1.6), 1.);
                c *= exp * wb * mix(1., .72, smoothstep(.25, 1.15, dot(q, q) * 1.7));
                c += flash;
                c = agx(c);
                c = pow(c, vec3(1. / 2.2));
                float g = rnd(gl_FragCoord.xy + seed) + rnd(gl_FragCoord.yx * 1.37 + seed * 1.7) - 1.;
                c += g * (.011 + .012 * (1. - c));
                gl_FragColor = vec4(c * (1. - preto), 1.);
            }`, { t: { value: null }, b: { value: null }, exp: { value: 1 }, brilho: { value: .045 }, seed: { value: 0 }, flash: { value: 0 }, preto: { value: 0 }, sat: { value: 1.12 }, contraste: { value: 1.22 }, res: { value: new THREE.Vector2() }, wb: { value: new THREE.Vector3(1, 1, 1) } });
    }

    resize(w, h) {
        if (this.w === w && this.h === h) return;
        this.w = w; this.h = h;
        this.cena.setSize(w, h);
        this.hist.forEach(t => t.setSize(w, h));
        let a = w, b = h;
        this.pir.forEach((t, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); if (this.sobe[i]) this.sobe[i].setSize(a, b); });
        this.fim.uniforms.res.value.set(w, h);
        this.reset();
    }

    reset() { this.n = 0; }
    get pronta() { return this.n >= this.max; }

    q(m, alvo) {
        this.quad.material = m;
        this.r.setRenderTarget(alvo);
        this.r.render(this.qs, this.qc);
    }

    // lente: { raio em metros, foco em metros }; modo: 'camera' recomeça a soma, 'peca' guarda só os últimos quadros
    render(scene, camera, lente, modo) {
        const r = this.r;
        if (modo === 'camera') this.n = 0;
        else if (modo === 'peca') { this.n = Math.min(this.n, 3); lente = null; }
        const i = modo === 'peca' ? this.n + this.giro++ % 16 : this.n;
        const proj = camera.projectionMatrix, pos = camera.position, guarda = [proj.elements[8], proj.elements[9], pos.x, pos.y, pos.z];
        if (i > 0) {
            const jx = halton(i, 2) - .5, jy = halton(i, 3) - .5;
            proj.elements[8] += 2 * jx / this.w;
            proj.elements[9] += 2 * jy / this.h;
            if (lente && lente.raio > 0) {
                const a = i * 2.39996323, q = Math.sqrt((i % this.max + .5) / this.max) * lente.raio, dx = Math.cos(a) * q, dy = Math.sin(a) * q;
                const e = camera.matrixWorld.elements;
                camera.position.x += e[0] * dx + e[4] * dy;
                camera.position.y += e[1] * dx + e[5] * dy;
                camera.position.z += e[2] * dx + e[6] * dy;
                proj.elements[8] -= proj.elements[0] * dx / lente.foco;
                proj.elements[9] -= proj.elements[5] * dy / lente.foco;
            }
            camera.projectionMatrixInverse.copy(proj).invert();
            camera.updateMatrixWorld();
        }
        r.setRenderTarget(this.cena);
        r.render(scene, camera);
        if (i > 0) {
            proj.elements[8] = guarda[0]; proj.elements[9] = guarda[1];
            pos.set(guarda[2], guarda[3], guarda[4]);
            camera.projectionMatrixInverse.copy(proj).invert();
            camera.updateMatrixWorld();
        }
        const u = this.acc.uniforms;
        u.tA.value = this.cena.texture;
        u.tH.value = this.hist[0].texture;
        u.zera.value = this.n === 0 ? 1 : 0;
        u.teto.value = modo === 'peca' ? 4 : this.max;
        this.q(this.acc, this.hist[1]);
        this.hist.reverse();
        if (modo !== 'camera') this.n = Math.min(this.n + 1, this.max);
        this.compoe();
    }

    compoe() {
        const d = this.desce.uniforms;
        let src = this.hist[0], w = this.w, h = this.h;
        this.pir.forEach((t, i) => {
            d.t.value = src.texture;
            d.px.value.set(1 / w, 1 / h);
            d.prim.value = i === 0 ? 1 : 0;
            this.q(this.desce, t);
            src = t; w = t.width; h = t.height;
        });
        const s = this.somaB.uniforms;
        for (let i = this.pir.length - 2; i >= 0; i--) {
            s.t.value = src.texture;
            s.px.value.set(1 / src.width, 1 / src.height);
            s.b.value = this.pir[i].texture;
            this.q(this.somaB, this.sobe[i]);
            src = this.sobe[i];
        }
        const f = this.fim.uniforms;
        f.t.value = this.hist[0].texture;
        f.b.value = src.texture;
        f.seed.value = (f.seed.value + 17.13) % 911;
        this.q(this.fim, null);
    }
}
