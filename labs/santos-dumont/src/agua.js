/** agua — o Sena, os lagos do Bois, as pontes de cantaria e a muralha de Thiers. */
import * as THREE from 'three';
import { pbrSet } from '../../shared/gfx/assets.js';
import { chao, GLSL_SOMBRA, sombraBalao } from './relevo.js';

function forma(aneis, y) {
    const v = (a) => { const r = []; for (let i = 0; i < a.length - 2; i += 2) r.push(new THREE.Vector2(a[i], a[i + 1])); return r; };
    const fora = v(aneis[0]), furos = aneis.slice(1).map(v);
    const f = THREE.ShapeUtils.triangulateShape(fora, furos);
    const p = [fora, ...furos].flat();
    const s = THREE.ShapeUtils.area(fora) > 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap((q) => [q.x, y, q.y]), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.flatMap(() => [0, 1, 0]), 3));
    g.setIndex(f.flatMap(([a, b, c]) => (s ? [a, c, b] : [a, b, c])));
    return g;
}

export function criaAgua({ scene }, paris) {
    const tempo = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b3527, roughness: 0.07, metalness: 0, envMapIntensity: 1.35 });
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, sombraBalao, { uT: tempo });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vW; uniform float uT; ${GLSL_SOMBRA}
            float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
            vec3 nd(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
                float a = h21(i), b = h21(i + vec2(1, 0)), c = h21(i + vec2(0, 1)), d = h21(i + vec2(1, 1));
                return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }`)
            .replace('#include <map_fragment>', 'diffuseColor.rgb *= sombraBalao(vW) * (0.8 + 0.5 * nd(vW.xz / 60.0).x);')
            .replace('#include <normal_fragment_maps>', `
                float dist = distance(vW, cameraPosition);
                vec2 w = vec2(-0.6, 0.35) * uT, g = vec2(0.0);
                g += nd(vW.xz / 7.0 + w * 0.25).yz * 0.030 / (1.0 + dist / 900.0);
                g += nd(mat2(0.8, -0.6, 0.6, 0.8) * vW.xz / 2.2 - w * 0.4).yz * 0.055 / (1.0 + dist / 260.0);
                g += nd(vW.xz * 1.6 + w).yz * 0.05 / (1.0 + dist / 60.0);
                normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz);`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.06 + 0.16 * smoothstep(80.0, 2600.0, distance(vW, cameraPosition));');
    };
    for (const r of paris.rio) { const m = new THREE.Mesh(forma(r, paris.sena), mat); m.name = 'sena'; m.receiveShadow = true; scene.add(m); }
    const P = [], I = [];
    for (const [y, c] of paris.lagos) { const g = forma([c], y), o = P.length / 3; P.push(...g.attributes.position.array); for (const i of g.index.array) I.push(i + o); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    const lagos = new THREE.Mesh(g, mat); lagos.name = 'lagos'; lagos.receiveShadow = true; scene.add(lagos);
    return { update(t) { tempo.value = t; } };
}

function pedraMat(cor) {
    const p = pbrSet('plastered_wall_04');
    const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.9, envMapIntensity: 0.8 });
    m.onBeforeCompile = (s) => {
        s.uniforms.uP = { value: p.map };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform sampler2D uP;')
            .replace('#include <map_fragment>', `
                vec2 q = abs(vWN.y) > 0.7 ? vW.xz : vec2(vW.x * abs(vWN.z) + vW.z * abs(vWN.x), vW.y);
                float t = dot(texture2D(uP, q / 5.0).rgb, vec3(0.33));
                vec2 b = vec2(q.x / 1.5 + 0.5 * step(0.5, fract(q.y / 1.2)), q.y / 0.6); vec2 f = abs(fract(b) - 0.5);
                float jt = max(smoothstep(0.485, 0.5, f.x), smoothstep(0.47, 0.5, f.y)) * (1.0 - smoothstep(120.0, 300.0, distance(vW, cameraPosition)));
                diffuseColor.rgb *= (0.55 + 0.8 * t) * (1.0 - 0.45 * jt * step(abs(vWN.y), 0.7)) * mix(0.62, 1.0, smoothstep(26.0, 31.0, vW.y));`);
    };
    return m;
}

export function criaObras({ scene }, paris) {
    const P = [], N = [], I = [];
    const tri = (...v) => { // quadrilátero a b c d, normal pelo produto vetorial
        const [a, b, c] = v, e = new THREE.Vector3().subVectors(b, a), f = new THREE.Vector3().subVectors(c, a), n = e.cross(f).normalize();
        const o = P.length / 3;
        for (const p of v) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); }
        I.push(o, o + 1, o + 2); if (v.length > 3) I.push(o, o + 2, o + 3);
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const [x0, z0, x1, z1, larg] of paris.pontes) {
        const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
        const ya = Math.max(33, chao(x0 - ux * 14, z0 - uz * 14)), yb = Math.max(33, chao(x1 + ux * 14, z1 + uz * 14));
        const n = Math.max(3, Math.round(L / 27)), agua = paris.sena - 3;
        const ponto = (s, l, y) => V(x0 + ux * s - uz * l, y, z0 + uz * s + ux * l);
        const pista = (s) => ya + (yb - ya) * s / L + 1.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, s / L)));
        const w = larg / 2, ini = -18, fim = L + 18, m = n * 10;
        const arco = (s) => { // intradorso: segmento elíptico entre pilares de 3 m
            if (s <= 0 || s >= L) return agua;
            const v = L / n, q = (s % v) / v, meio = 1 - 3.2 / v, u = (q - 0.5) / (meio / 2);
            return Math.abs(u) >= 1 ? agua : paris.sena + 0.8 + (pista(s) - 1.5 - paris.sena - 0.8) * Math.sqrt(1 - u * u);
        };
        const S = [ini, 0];
        for (let k = 0; k < n; k++) { const v = L / n, a = k * v + 1.6, b = (k + 1) * v - 1.6; S.push(a - 0.01); for (let j = 0; j <= 10; j++) S.push(a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * j / 10))); S.push(b + 0.01); }
        S.push(L, fim);
        for (let k = 0; k < S.length - 1; k++) {
            const a = S[k], b = S[k + 1], pa = pista(a), pb = pista(b), aa = arco(a + 0.005), ab = arco(b - 0.005);
            tri(ponto(a, -w, pa), ponto(a, w, pa), ponto(b, w, pb), ponto(b, -w, pb));
            for (const l of [-1, 1]) {
                const q = [ponto(a, l * w, aa), ponto(b, l * w, ab), ponto(b, l * w, pb + 1), ponto(a, l * w, pa + 1)];
                tri(...(l < 0 ? q : q.reverse()));
                const r = [ponto(a, l * (w - 0.5), pa + 1), ponto(b, l * (w - 0.5), pb + 1), ponto(b, l * (w - 0.5), pb), ponto(a, l * (w - 0.5), pa)];
                tri(...(l < 0 ? r : r.reverse()));
                const c = [ponto(a, l * w, pa + 1), ponto(b, l * w, pb + 1), ponto(b, l * (w - 0.5), pb + 1), ponto(a, l * (w - 0.5), pa + 1)];
                tri(...(l < 0 ? c : c.reverse()));
                // cornija saliente
                const d = [ponto(a, l * w, pa - 0.35), ponto(b, l * w, pb - 0.35), ponto(b, l * (w + 0.35), pb), ponto(a, l * (w + 0.35), pa)];
                tri(...(l < 0 ? d : d.reverse()));
            }
            tri(ponto(a, -w, aa), ponto(b, -w, ab), ponto(b, w, ab), ponto(a, w, aa));
        }
        for (let k = 1; k < n; k++) { // talha-mares
            const s = k * L / n;
            for (const l of [-1, 1]) {
                const y1 = paris.sena + 4.5, a = [ponto(s - 1.6, l * w, agua), ponto(s, l * (w + 3), agua), ponto(s + 1.6, l * w, agua)], b = [ponto(s - 1.6, l * w, y1), ponto(s, l * (w + 3), y1), ponto(s + 1.6, l * w, y1)], t = ponto(s, l * w, y1 + 2.4);
                for (const [i, j] of [[0, 1], [1, 2]]) { const q = [a[i], b[i], b[j], a[j]]; tri(...(l < 0 ? q.reverse() : q)); const r = [b[i], t, b[j]]; tri(...(l < 0 ? r.reverse() : r)); }
            }
        }
    }
    // muros de cais em Paris: pedra até o nível da rua, parapeito e uma faixa de calçada que cobre a margem
    for (const [a] of paris.rio) {
        const q = [];
        for (let i = 0; i < a.length - 2; i += 2) q.push([a[i], a[i + 1]]);
        let ar = 0;
        q.forEach(([x, z], i) => { const [u, v] = q[(i + 1) % q.length]; ar += x * v - u * z; });
        if (ar < 0) q.reverse();
        const n = q.length, nor = q.map((_, i) => { const [x0, z0] = q[(i + n - 1) % n], [x1, z1] = q[(i + 1) % n], l = Math.hypot(x1 - x0, z1 - z0) || 1; return [(z1 - z0) / l, -(x1 - x0) / l]; });
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n, [xa, za] = q[i], [xb, zb] = q[j], L = Math.hypot(xb - xa, zb - za);
            if (Math.max(xa, xb) < -2250 || L < 0.3 || (xa > 4300 && xb > 4300)) continue;
            const passos = Math.ceil(L / 20);
            for (let k = 0; k < passos; k++) {
                const [A, B] = [k / passos, (k + 1) / passos].map((t) => {
                    const x = xa + (xb - xa) * t, z = za + (zb - za) * t, nx = nor[i][0] * (1 - t) + nor[j][0] * t, nz = nor[i][1] * (1 - t) + nor[j][1] * t;
                    let y = 0;
                    for (const d of [24, 32, 40]) y = Math.max(y, chao(x + nx * d, z + nz * d));
                    return { x, z, nx, nz, y: Math.min(37, Math.max(31, y + 0.25)) };
                });
                const p = (o, d, y) => V(o.x + o.nx * d, y, o.z + o.nz * d);
                const perfil = [[-0.6, () => 23], [0, (o) => o.y - 0.3], [-0.25, (o) => o.y - 0.25], [-0.25, (o) => o.y], [0, (o) => o.y], [0, (o) => o.y + 1], [0.5, (o) => o.y + 1], [0.5, (o) => o.y], [21, (o) => o.y], [27, (o) => o.y - 3]];
                for (let r = 0; r < perfil.length - 1; r++) { const [d0, f0] = perfil[r], [d1, f1] = perfil[r + 1]; tri(p(A, d0, f0(A)), p(A, d1, f1(A)), p(B, d1, f1(B)), p(B, d0, f0(B))); }
            }
        }
    }
    // muralha: escarpa de pedra de 10 m, cordão claro e parapeito de terra
    for (const f of paris.forte) {
        for (let i = 0; i < f.length - 2; i += 2) {
            const [xa, za, xb, zb] = [f[i], f[i + 1], f[i + 2], f[i + 3]], L = Math.hypot(xb - xa, zb - za);
            if (L < 0.5) continue;
            const nx = -(zb - za) / L, nz = (xb - xa) / L; // para fora (oeste)
            const passos = Math.ceil(L / 14);
            for (let k = 0; k < passos; k++) {
                const t0 = k / passos, t1 = (k + 1) / passos;
                const q = [[xa + (xb - xa) * t0, za + (zb - za) * t0], [xa + (xb - xa) * t1, za + (zb - za) * t1]];
                const [A, B] = q.map(([x, z]) => { const g = Math.max(chao(x + nx * 9, z + nz * 9), chao(x, z) - 6); return { x, z, g }; });
                const p = (o, d, y) => V(o.x + nx * d, o.g + y, o.z + nz * d);
                for (const [d0, y0, d1, y1] of [[1.4, -6, 0.3, 6.4], [0.3, 6.4, 0.7, 6.5], [0.7, 6.5, 0.7, 7], [0.7, 7, 0, 7.1], [0, 7.1, -0.4, 8.3], [-0.4, 8.3, -5, 8.0], [-5, 8.0, -14, 3]]) tri(p(A, d0, y0), p(A, d1, y1), p(B, d1, y1), p(B, d0, y0));
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setIndex(I);
    const mat = pedraMat(0xbfae8c);
    mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    m.name = 'pontes';
    scene.add(m);
}
