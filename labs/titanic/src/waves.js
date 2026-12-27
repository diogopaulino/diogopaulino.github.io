/**
 * waves — superfície do mar por síntese espectral (Tessendorf, 2001) calculada na GPU com FFT de Stockham.
 *
 * Espectro de vento JONSWAP (Hasselmann, 1973), com pista F e vento U a 10 m:
 *   ωp = 22 (g² / U F)^(1/3)     α = 0,076 (U² / F g)^0,22
 *   S(ω) = α g² / ω⁵ · exp(−1,25 (ωp/ω)⁴) · 3,3^r
 * passado para o plano k por S(k,θ) = S(ω) · (dω/dk) / k · D(θ), com ω² = g k e D(θ) = 2/π · cos²θ,
 * mais uma ondulação longa (swell) estreita. Fase no tempo: h̃(k,t) = h̃₀(k) e^(−iωt) + h̃₀*(−k) e^(iωt).
 *
 * Três malhas repetíveis cobrem faixas de k sem sobreposição. Cada uma devolve deslocamento (com crista afiada),
 * inclinação, inclinação² (para a variância nos mips) e o jacobiano J: onde J cai, a crista dobra e nasce espuma.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D;';
const pass = (fragmentShader, uniforms, two = false) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `${HEAD} in vec3 position; ${VERT}`,
    fragmentShader: `${HEAD} layout(location=0) out vec4 o0; ${two ? 'layout(location=1) out vec4 o1;' : ''} ${fragmentShader}`
});

export function createWaves(renderer, { n = 256, sizes = [397, 61, 12.7] } = {}) {
    const C = sizes.length;
    const gl32 = renderer.extensions.has('EXT_color_buffer_float');
    const opts = { type: gl32 ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    const W = n * C;
    // ruído gaussiano (Box-Muller) com semente fixa: o mar é sempre o mesmo para o mesmo instante
    let seed = 912;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const g = new Float32Array(W * n * 4);
    for (let i = 0; i < g.length; i += 2) { const r = Math.sqrt(-2 * Math.log(rnd() || 1e-9)); const a = 6.2831853 * rnd(); g[i] = r * Math.cos(a); g[i + 1] = r * Math.sin(a); }
    const gauss = new THREE.DataTexture(g, W, n, THREE.RGBAFormat, THREE.FloatType);
    gauss.needsUpdate = true;

    const h0RT = new THREE.WebGLRenderTarget(W, n, opts);
    const pp = [0, 1].map(() => new THREE.WebGLRenderTarget(W, n, { ...opts, count: 2 }));
    const maps = sizes.map(() => {
        const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, count: 2, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
        for (const t of rt.textures) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.type = THREE.HalfFloatType; }
        rt.textures[1].anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return rt;
    });

    const cut = sizes.map((l, i) => (i < C - 1 ? 6.2831853 / sizes[i + 1] * 5 : 1e4));
    const K = `const int N = ${n}; const float SIZE[${C}] = float[](${sizes.map((s) => s.toFixed(3)).join(',')}); const float HI[${C}] = float[](${cut.map((s) => s.toFixed(4)).join(',')});
        vec2 kOf(ivec2 p, float l){ ivec2 q = ivec2(p.x < N/2 ? p.x : p.x - N, p.y < N/2 ? p.y : p.y - N); return vec2(q)*6.28318531/l; }`;

    const h0Mat = pass(/* glsl */ `
        uniform sampler2D tGauss; uniform float uWind, uFetch, uSwell; uniform vec2 uDir, uSwellDir; ${K}
        const float G = 9.81;
        float jonswap(float w, float wp, float a){ float s = w <= wp ? .07 : .09; float r = exp(-(w-wp)*(w-wp)/(2.*s*s*wp*wp)); return a*G*G/pow(w,5.)*exp(-1.25*pow(wp/w,4.))*pow(3.3, r); }
        float P(vec2 k){
            float l = length(k); if (l < 1e-4) return 0.;
            float w = sqrt(G*l), dw = G/(2.*w); vec2 d = k/l;
            float wp = 22.*pow(G*G/(uWind*uFetch), 1./3.), al = .076*pow(uWind*uWind/(uFetch*G), .22);
            float c = dot(d, uDir), spread = mix(c > 0. ? .6366*c*c : 0., .159, .22);
            float s = jonswap(w, wp, al)*spread;
            float cs = max(0., dot(d, uSwellDir)), sw = .62;
            s += uSwell*exp(-pow((w-sw)/.055, 2.))*pow(cs, 24.)*1.6;
            return max(0., s)*dw/l*exp(-l*l*.0000045);
        }
        void main(){
            ivec2 p = ivec2(gl_FragCoord.xy); int c = p.x/N; p.x -= c*N;
            float L = SIZE[c], dk = 6.28318531/L; vec2 k = kOf(p, L); float l = length(k);
            float lo = c == 0 ? 0. : HI[c-1];
            if (l < lo || l >= HI[c] || l < 1e-4 || p.x == N/2 || p.y == N/2) { o0 = vec4(0.); return; }
            ivec2 m = ivec2((N - p.x)%N, (N - p.y)%N);
            vec2 a = texelFetch(tGauss, ivec2(p.x + c*N, p.y), 0).rg, b = texelFetch(tGauss, ivec2(m.x + c*N, m.y), 0).rg;
            a *= .7071*sqrt(P(k)*.5)*dk; b *= .7071*sqrt(P(-k)*.5)*dk;
            o0 = vec4(a, b.x, -b.y);
        }`, { tGauss: { value: gauss }, uWind: { value: 5 }, uFetch: { value: 2e5 }, uSwell: { value: 0 }, uDir: { value: new THREE.Vector2(.35, -.94).normalize() }, uSwellDir: { value: new THREE.Vector2(-.75, -.66).normalize() } });

    const specMat = pass(/* glsl */ `
        uniform sampler2D tH0; uniform float uTime; ${K}
        void main(){
            ivec2 q = ivec2(gl_FragCoord.xy), p = q; int c = p.x/N; p.x -= c*N;
            vec2 k = kOf(p, SIZE[c]); float l = max(1e-4, length(k)), w = sqrt(9.81*l*(1. + l*l*7.4e-6));
            vec4 h = texelFetch(tH0, q, 0); float ph = mod(w*uTime, 6.28318531), cs = cos(ph), sn = sin(ph);
            vec2 H = vec2(h.x*cs + h.y*sn, h.y*cs - h.x*sn) + vec2(h.z*cs - h.w*sn, h.w*cs + h.z*sn);
            vec2 iH = vec2(-H.y, H.x), d = k/l;
            vec2 Dx = iH*d.x, Dz = iH*d.y, Dy = H, Dxz = -H*k.x*d.y, Sx = iH*k.x, Sz = iH*k.y, Dxx = -H*k.x*d.x, Dzz = -H*k.y*d.y;
            o0 = vec4(Dx.x - Dz.y, Dx.y + Dz.x, Dy.x - Dxz.y, Dy.y + Dxz.x);
            o1 = vec4(Sx.x - Sz.y, Sx.y + Sz.x, Dxx.x - Dzz.y, Dxx.y + Dzz.x);
        }`, { tH0: { value: h0RT.texture }, uTime: { value: 0 } }, true);

    const fftMat = pass(/* glsl */ `
        uniform sampler2D tA, tB; uniform int uSub; uniform bool uVert; const int N = ${n};
        vec4 mul(vec2 w, vec4 v){ return vec4(w.x*v.x - w.y*v.y, w.x*v.y + w.y*v.x, w.x*v.z - w.y*v.w, w.x*v.w + w.y*v.z); }
        void main(){
            ivec2 p = ivec2(gl_FragCoord.xy); int base = uVert ? 0 : (p.x/N)*N, i = uVert ? p.y : p.x - base;
            int e = (i/uSub)*(uSub/2) + i%(uSub/2);
            ivec2 a = uVert ? ivec2(p.x, e) : ivec2(base + e, p.y), b = uVert ? ivec2(p.x, e + N/2) : ivec2(base + e + N/2, p.y);
            float t = 6.28318531*float(i)/float(uSub); vec2 w = vec2(cos(t), sin(t));
            o0 = texelFetch(tA, a, 0) + mul(w, texelFetch(tA, b, 0));
            o1 = texelFetch(tB, a, 0) + mul(w, texelFetch(tB, b, 0));
        }`, { tA: { value: null }, tB: { value: null }, uSub: { value: 2 }, uVert: { value: false } }, true);

    const outMat = pass(/* glsl */ `
        uniform sampler2D tA, tB; uniform int uTile; uniform float uLam; const int N = ${n};
        void main(){
            ivec2 p = ivec2(gl_FragCoord.xy); p.x += uTile*N;
            vec4 a = texelFetch(tA, p, 0), b = texelFetch(tB, p, 0);
            float jx = 1. + uLam*b.z, jz = 1. + uLam*b.w, jc = uLam*a.w;
            vec2 s = clamp(b.xy/max(vec2(.25), vec2(jx, jz)), -4., 4.);
            o0 = vec4(a.x*uLam, a.z, a.y*uLam, jx*jz - jc*jc);
            o1 = vec4(s, dot(s, s), jx*jz - jc*jc);
        }`, { tA: { value: null }, tB: { value: null }, uTile: { value: 0 }, uLam: { value: 1 } }, true);

    const quad = new FullScreenQuad(h0Mat);
    const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); quad.render(renderer); };
    let key = '';

    /** Mar: vento U (m/s), pista F (m) e altura relativa da ondulação longa. */
    function update(time, { wind, fetch, swell }) {
        const prev = renderer.getRenderTarget();
        const auto = renderer.autoClear;
        renderer.autoClear = false;
        const now = `${wind.toFixed(2)}|${fetch.toFixed(0)}|${swell.toFixed(3)}`;
        if (now !== key) {
            key = now;
            Object.assign(h0Mat.uniforms.uWind, { value: wind });
            h0Mat.uniforms.uFetch.value = fetch;
            h0Mat.uniforms.uSwell.value = swell;
            draw(h0Mat, h0RT);
        }
        specMat.uniforms.uTime.value = time;
        draw(specMat, pp[0]);
        let k = 0;
        for (const vert of [false, true]) {
            for (let sub = 2; sub <= n; sub *= 2) {
                Object.assign(fftMat.uniforms.tA, { value: pp[k].textures[0] });
                fftMat.uniforms.tB.value = pp[k].textures[1];
                fftMat.uniforms.uSub.value = sub;
                fftMat.uniforms.uVert.value = vert;
                k = 1 - k;
                draw(fftMat, pp[k]);
            }
        }
        outMat.uniforms.tA.value = pp[k].textures[0];
        outMat.uniforms.tB.value = pp[k].textures[1];
        maps.forEach((rt, i) => { outMat.uniforms.uTile.value = i; draw(outMat, rt); });
        renderer.setRenderTarget(prev);
        renderer.autoClear = auto;
    }
    return {
        sizes, n, update,
        disp: maps.map((m) => m.textures[0]),
        slope: maps.map((m) => m.textures[1]),
        dispose() { h0RT.dispose(); pp.forEach((r) => r.dispose()); maps.forEach((r) => r.dispose()); gauss.dispose(); quad.dispose(); }
    };
}
