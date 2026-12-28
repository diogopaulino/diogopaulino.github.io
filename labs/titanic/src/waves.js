/**
 * waves — superfície do mar por síntese espectral (Tessendorf, 2001) calculada na GPU com FFT de Stockham.
 *
 * Espectro de vento JONSWAP (Hasselmann, 1973), com pista F e vento U a 10 m:
 *   ωp = 22 (g² / U F)^(1/3)     α = 0,076 (U² / F g)^0,22
 *   S(ω) = α g² / ω⁵ · exp(−1,25 (ωp/ω)⁴) · 3,3^r
 * passado para o plano k por S(k,θ) = S(ω) · (dω/dk) / k · D(θ), com ω² = g k e D(θ) = 2/π · cos²θ,
 * mais uma ondulação longa (swell) estreita. Fase no tempo: h̃(k,t) = h̃₀(k) e^(−iωt) + h̃₀*(−k) e^(iωt).
 *
 * Ondas curtas (λ < 25 m): o vento manda. Com menos de 1,3 m/s elas morrem (mar de vidro da noite de 14 de abril);
 * com vento, a cauda cresce até a faixa capilar para chegar à variância de inclinação de Cox e Munk, 0,003 + 0,00512 U.
 *
 * Três malhas repetíveis cobrem faixas de k sem sobreposição. Cada uma devolve deslocamento (com crista afiada),
 * inclinação, inclinação² (para a variância nos mips) e o jacobiano J: onde J cai, a crista dobra e nasce espuma.
 *
 * `sample(x, z)` refaz no JS as duas malhas maiores (λ > 2,5 m) com a mesma semente, em FFT de 64×64: é a altura que apoia botes e gente.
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

export function createWaves(renderer, { n = 256, sizes = [397, 61, 12.7], aniso = 8 } = {}) {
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
        rt.textures[1].anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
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
            float sh = smoothstep(-2., 1.5, log(l)*1.4427); s *= mix(1., mix(.03, 1., smoothstep(1.35, 4.2, uWind)), sh)*(1. + smoothstep(3., 7., uWind)*(.9*smoothstep(1., 3.5, log(l)*1.4427) + 1.3*smoothstep(4., 8., log(l)*1.4427)));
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

    // ---- as duas malhas maiores no JS, só quando alguém pergunta a altura
    const M = 64;
    const big = [0, 1].map((c) => ({ c, L: sizes[c], dk: 6.2831853 / sizes[c], lo: c ? cut[c - 1] : 1e-4, hi: cut[c], H0: new Float32Array(M * M * 4), A: new Float32Array(M * M * 2), B: new Float32Array(M * M * 2) }));      // A = altura + i·Dx, B = Dz
    const tw = new Float32Array(M);
    for (let i = 0; i < M / 2; i++) { tw[i * 2] = Math.cos(i / M * 6.2831853); tw[i * 2 + 1] = Math.sin(i / M * 6.2831853); }
    const env = { wind: 5, fetch: 2e5, swell: 0, time: 0 };
    let have = '', at = NaN;
    /** Mesma densidade P(k) do shader. */
    function density(kx, ky) {
        const l = Math.hypot(kx, ky);
        const w = Math.sqrt(9.81 * l), dw = 9.81 / (2 * w), a = kx / l, b = ky / l, U = env.wind;
        const wp = 22 * Math.cbrt(9.81 * 9.81 / (U * env.fetch)), al = .076 * Math.pow(U * U / (env.fetch * 9.81), .22), q = w <= wp ? .07 : .09;
        const D = h0Mat.uniforms.uDir.value, S = h0Mat.uniforms.uSwellDir.value, c = a * D.x + b * D.y, cs = Math.max(0, a * S.x + b * S.y);
        let s = al * 96.236 / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** Math.exp(-((w - wp) ** 2) / (2 * q * q * wp * wp)) * ((c > 0 ? .6366 * c * c : 0) * .78 + .159 * .22);
        const st = (p, q2, v) => { const t = Math.min(1, Math.max(0, (v - p) / (q2 - p))); return t * t * (3 - 2 * t); }, calm = .03 + .97 * st(1.35, 4.2, U);
        const lg = Math.log(l) * 1.4427;
        s *= (1 + (calm - 1) * st(-2, 1.5, lg)) * (1 + st(3, 7, U) * .9 * st(1, 3.5, lg));
        s += env.swell * Math.exp(-(((w - .62) / .055) ** 2)) * cs ** 24 * 1.6;
        return Math.max(0, s) * dw / l;
    }
    function fft(d) {
        for (let pass_ = 0; pass_ < 2; pass_++) {
            const st = pass_ ? M * 2 : 2, ln = pass_ ? 2 : M * 2;
            for (let r = 0; r < M; r++) {
                const o = r * ln;
                for (let i = 1, j = 0; i < M; i++) { let b = M >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) for (let c = 0; c < 2; c++) { const x = o + i * st + c, y = o + j * st + c, t = d[x]; d[x] = d[y]; d[y] = t; } }
                for (let n2 = 1; n2 < M; n2 *= 2) for (let g = 0; g < M; g += n2 * 2) for (let i = 0; i < n2; i++) {
                    const t = i * (M / 2 / n2) * 2, wr = tw[t], wi = tw[t + 1], a = o + (g + i) * st, b = a + n2 * st, re = d[b] * wr - d[b + 1] * wi, im = d[b] * wi + d[b + 1] * wr;
                    d[b] = d[a] - re; d[b + 1] = d[a + 1] - im; d[a] += re; d[a + 1] += im;
                }
            }
        }
    }
    function solve() {
        if (have !== key) {
            have = key; at = NaN;
            for (const { c, dk, lo, hi, H0 } of big) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
                const a = x < M / 2 ? x : x - M, b = y < M / 2 ? y : y - M, o = (y * M + x) * 4, l = Math.hypot(a, b) * dk;
                if (l < lo || l >= hi || a === -M / 2 || b === -M / 2) { H0[o] = H0[o + 1] = H0[o + 2] = H0[o + 3] = 0; continue; }
                const i = (((b + n) % n) * W + c * n + (a + n) % n) * 4, j = (((n - b) % n) * W + c * n + (n - a) % n) * 4;
                const u = .7071 * Math.sqrt(density(a * dk, b * dk) * .5) * dk, v = .7071 * Math.sqrt(density(-a * dk, -b * dk) * .5) * dk;
                H0[o] = g[i] * u; H0[o + 1] = g[i + 1] * u; H0[o + 2] = g[j] * v; H0[o + 3] = -g[j + 1] * v;
            }
        }
        if (at === env.time) return;
        at = env.time;
        for (const { dk, H0, A, B } of big) {
            for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
                const o = (y * M + x) * 4, q = o / 2;
                if (!H0[o] && !H0[o + 2]) { A[q] = A[q + 1] = B[q] = B[q + 1] = 0; continue; }
                const a = (x < M / 2 ? x : x - M) * dk, b = (y < M / 2 ? y : y - M) * dk, l = Math.max(1e-4, Math.hypot(a, b));
                const p = (Math.sqrt(9.81 * l * (1 + l * l * 7.4e-6)) * at) % 6.28318531, c = Math.cos(p), s = Math.sin(p);
                const re = H0[o] * c + H0[o + 1] * s + H0[o + 2] * c - H0[o + 3] * s, im = H0[o + 1] * c - H0[o] * s + H0[o + 3] * c + H0[o + 2] * s;
                // Dx = i·kx/|k|·H; o par (altura, Dx) viaja em um só campo complexo
                A[q] = re - re * a / l; A[q + 1] = im - im * a / l; B[q] = -im * b / l; B[q + 1] = re * b / l;
            }
            fft(A); fft(B);
        }
    }
    const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    const grid = (d, c, x, y) => {
        const i = Math.floor(x), j = Math.floor(y), u = x - i, r = (k) => { const o = ((j + k) & (M - 1)) * M; return cr(d[(o + ((i - 1) & (M - 1))) * 2 + c], d[(o + (i & (M - 1))) * 2 + c], d[(o + ((i + 1) & (M - 1))) * 2 + c], d[(o + ((i + 2) & (M - 1))) * 2 + c], u); };
        return cr(r(-1), r(0), r(1), r(2), y - j);
    };
    /** Deslocamento da água (Dx, altura, Dz) no ponto de repouso (x, z); `off` é o deslizamento de cada malha. */
    function sample(x, z, off, out) {
        solve();
        out.set(0, 0, 0);
        for (const { c, L, A, B } of big) {
            const u = ((x + off[c].x) / L - .5 / n) * M, v = ((z + off[c].y) / L - .5 / n) * M;
            out.y += grid(A, 0, u, v); out.x += grid(A, 1, u, v); out.z += grid(B, 0, u, v);
        }
        return out;
    }

    /** Mar: vento U (m/s), pista F (m) e altura relativa da ondulação longa. */
    function update(time, { wind, fetch, swell }) {
        const prev = renderer.getRenderTarget();
        const auto = renderer.autoClear;
        renderer.autoClear = false;
        const now = `${wind.toFixed(2)}|${fetch.toFixed(0)}|${swell.toFixed(3)}`;
        if (now !== key) {
            key = now;
            Object.assign(env, { wind, fetch, swell });
            Object.assign(h0Mat.uniforms.uWind, { value: wind });
            h0Mat.uniforms.uFetch.value = fetch;
            h0Mat.uniforms.uSwell.value = swell;
            draw(h0Mat, h0RT);
        }
        specMat.uniforms.uTime.value = time;
        env.time = time;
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
        sizes, n, update, sample,
        disp: maps.map((m) => m.textures[0]),
        slope: maps.map((m) => m.textures[1]),
        dispose() { h0RT.dispose(); pp.forEach((r) => r.dispose()); maps.forEach((r) => r.dispose()); gauss.dispose(); quad.dispose(); }
    };
}
