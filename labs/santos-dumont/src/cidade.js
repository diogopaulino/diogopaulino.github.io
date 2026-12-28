/**
 * cidade — prédios do cadastro do IGN, filtrados para 1901.
 *
 * paris.bin.gz traz, por quadra de 250 m, cada prédio (contorno, altura, tipo e paredes que encostam no
 * vizinho) e o contorno das quadras inteiras. Longe, só as quadras; perto, os prédios são levantados aqui,
 * uma quadra por quadro de vídeo: paredes, empenas com chaminés, mansarda de zinco e telhado.
 * A troca é feita no vértice: a quadra distante some quando a textura uPerto diz que a detalhada já existe.
 *
 * Fachada: o atlas (tests/santos-dumont/fachadas.py) tem um vão por célula. O fragmento escolhe a célula pela
 * altura (térreo, sacada corrida no 2º e no último andar, janela nos demais) e pelo sorteio do prédio.
 */
import * as THREE from 'three';
import { GLSL_SOMBRA, sombraBalao, textura } from './relevo.js';

const QUADRO = 250;
export const PAREDE = 0, EMPENA = 1, MANSARDA = 2, ZINCO = 3, TELHA = 4, CHAMINE = 5, IGREJA = 6, ARDOSIA = 7;

export async function carregaParis() {
    const r = await fetch(new URL('../assets/paris.bin.gz', import.meta.url));
    if (!r.ok) throw new Error(`paris.bin.gz ${r.status}`);
    let buf = await r.arrayBuffer();
    // alguns servidores já entregam descompactado
    const u8 = new Uint8Array(buf);
    if (u8[0] === 0x1f && u8[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    return { ...head, dv: new DataView(buf, 4 + n) };
}

class Malha {
    constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.i = []; this.v = 0; }

    vert(x, y, z, nx, ny, nz, u, v, h, k, s) {
        this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.u.push(u, v, h); this.t.push(k, s, 0, 0);
        return this.v++;
    }

    quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

    parede(x0, z0, x1, z1, y0, y1, base, h, k, s, larg = 2.6) {
        const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
        if (L < 0.05) return;
        const nx = -dz / L, nz = dx / L;
        let n = Math.round(L / larg), tipo = k;
        if (k === PAREDE && L < larg * 0.62) { tipo = EMPENA; n = L / larg; }
        if (tipo !== PAREDE) n = L / 2.6;
        const a = this.vert(x0, y0, z0, nx, 0, nz, 0, y0 - base, h, tipo, s), b = this.vert(x1, y0, z1, nx, 0, nz, n, y0 - base, h, tipo, s);
        const c = this.vert(x1, y1, z1, nx, 0, nz, n, y1 - base, h, tipo, s), d = this.vert(x0, y1, z0, nx, 0, nz, 0, y1 - base, h, tipo, s);
        this.quad(a, b, c, d);
    }

    caixa(cx, cz, ux, uz, a, b, y0, y1, k, s) {
        const vx = -uz, vz = ux;
        const c = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => [cx + ux * p + vx * q, cz + uz * p + vz * q]);
        for (let i = 0; i < 4; i++) {
            const [x0, z0] = c[i], [x1, z1] = c[(i + 1) % 4];
            this.parede(x1, z1, x0, z0, y0, y1, y0, y1 - y0, k, s);
        }
        const t = c.map(([x, z]) => this.vert(x, y1, z, 0, 1, 0, 0, y1 - y0, y1 - y0, k, s));
        this.quad(t[0], t[3], t[2], t[1]);
    }

    tampa(P, y, k, s, h) {
        const v2 = [];
        for (let i = 0; i < P.length; i += 2) v2.push(new THREE.Vector2(P[i], P[i + 1]));
        const f = THREE.ShapeUtils.triangulateShape(v2, []);
        const o = this.v;
        for (const q of v2) this.vert(q.x, y, q.y, 0, 1, 0, q.x, q.y, h, k, s);
        const sinal = THREE.ShapeUtils.area(v2) > 0;
        for (const [a, b, c] of f) sinal ? this.i.push(o + a, o + c, o + b) : this.i.push(o + a, o + b, o + c);
    }

    geometria() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true));
        g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(this.u), 3));
        g.setAttribute('aT', new THREE.BufferAttribute(new Uint8Array(this.t), 4));
        g.setIndex(new THREE.BufferAttribute(this.v > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
        return g;
    }
}

/** Contorno recuado de d metros para dentro, ou null se ele se cruza. */
function recuo(P, d) {
    const n = P.length / 2, Q = new Array(n * 2);
    for (let i = 0; i < n; i++) {
        const a = (i + n - 1) % n, c = (i + 1) % n;
        const e = (p, q) => { const x = P[q * 2] - P[p * 2], z = P[q * 2 + 1] - P[p * 2 + 1], l = Math.hypot(x, z) || 1; return [-z / l, x / l]; };
        const [ax, az] = e(a, i), [bx, bz] = e(i, c);
        const k = 1 + ax * bx + az * bz;
        if (k < 0.25) return null;
        Q[i * 2] = P[i * 2] + (ax + bx) / k * d; Q[i * 2 + 1] = P[i * 2 + 1] + (az + bz) / k * d;
    }
    for (let i = 0; i < n; i++) {
        const c = (i + 1) % n;
        const dot = (P[c * 2] - P[i * 2]) * (Q[c * 2] - Q[i * 2]) + (P[c * 2 + 1] - P[i * 2 + 1]) * (Q[c * 2 + 1] - Q[i * 2 + 1]);
        if (dot <= 0.02) return null;
    }
    return Q;
}

function predios(paris, o, n, detalhe) {
    const m = new Malha(), dv = paris.dv;
    for (let b = 0; b < n; b++) {
        const base = dv.getUint16(o, true) / 100 + paris.hmin, h = dv.getUint8(o + 2) / 7, st = dv.getUint8(o + 3), nv = dv.getUint8(o + 4);
        o += 6;
        const P = new Array(nv * 2), F = new Uint8Array(nv);
        for (let i = 0; i < nv; i++) {
            const a = dv.getInt16(o, true), c = dv.getInt16(o + 2, true);
            o += 4;
            P[i * 2] = (a & ~1) / 16; P[i * 2 + 1] = (c & ~1) / 16;
            F[i] = (a & 1) | ((c & 1) << 1);
        }
        const teto = st & 3, tipo = st >> 2;
        const s = (Math.abs(P[0] * 7919 + P[1] * 104729) | 0) % 251;
        const pe = base - 3;
        const larg = tipo === 1 ? 2.6 : 3.3;
        const kp = !detalhe ? PAREDE : tipo === 2 ? IGREJA : PAREDE;
        for (let i = 0; i < nv; i++) {
            const j = (i + 1) % nv;
            if (detalhe && F[i] === 1) continue;
            m.parede(P[j * 2], P[j * 2 + 1], P[i * 2], P[i * 2 + 1], pe, base + h, base, h, F[i] ? EMPENA : kp, s, larg);
        }
        const top = base + h;
        if (!detalhe) { m.tampa(P, top, ZINCO, s, 0); continue; }
        if (teto === 0) { m.tampa(P, top, ZINCO, s, 0); }
        const d = teto === 1 ? 1.7 : Math.min(4.5, h * 0.45 + 0.8), sobe = teto === 1 ? 2.8 : tipo === 2 ? 5 : 2.6;
        let Q = null, dd = d;
        if (teto) { for (; dd > 0.7 && !Q; dd *= 0.7) Q = recuo(P, dd); if (Q) dd /= 0.7; }
        if (teto && !Q) m.tampa(P, top, ZINCO, s, 0);
        const alto = top + sobe * (teto === 1 ? 1 : dd / d);
        if (Q) {
            const k = teto === 1 ? MANSARDA : tipo === 2 ? ARDOSIA : TELHA;
            for (let i = 0; i < nv; i++) {
                const j = (i + 1) % nv;
                const x0 = P[j * 2], z0 = P[j * 2 + 1], x1 = P[i * 2], z1 = P[i * 2 + 1];
                const L = Math.hypot(x1 - x0, z1 - z0);
                if (L < 0.1) continue;
                const nx = -(z1 - z0) / L, nz = (x1 - x0) / L, il = 1 / Math.hypot(dd, alto - top), ny = dd * il, nh = (alto - top) * il;
                const nb = Math.max(1, Math.round(L / larg));
                const kk = k === MANSARDA && L < 2 ? ZINCO : k;
                const a = m.vert(x0, top, z0, nx * nh, ny, nz * nh, 0, 0, L, kk, s), b2 = m.vert(x1, top, z1, nx * nh, ny, nz * nh, nb, 0, L, kk, s);
                // o vão segue a projeção no beiral, para as lucarnas não entortarem nos cantos
                const pr = (q) => ((Q[q * 2] - x0) * (x1 - x0) + (Q[q * 2 + 1] - z0) * (z1 - z0)) / (L * L) * nb;
                const c = m.vert(Q[i * 2], alto, Q[i * 2 + 1], nx * nh, ny, nz * nh, pr(i), 1, L, kk, s), e = m.vert(Q[j * 2], alto, Q[j * 2 + 1], nx * nh, ny, nz * nh, pr(j), 1, L, kk, s);
                m.quad(a, b2, c, e);
            }
            m.tampa(Q, alto, k === MANSARDA ? ZINCO : k, s, 0);
        }
        // chaminés sobre as paredes-meias, com a fileira de potes de barro
        if (tipo !== 2) {
            for (let i = 0; i < nv; i++) {
                if (!F[i]) continue;
                const j = (i + 1) % nv, x = P[j * 2] - P[i * 2], z = P[j * 2 + 1] - P[i * 2 + 1], L = Math.hypot(x, z);
                if (L < 5.5) continue;
                const ux = x / L, uz = z / L;
                for (let q = 0, c = L > 15 ? 2 : 1; q < c; q++) {
                    const t = c === 1 ? 0.35 + (s % 7) * 0.04 : 0.27 + 0.46 * q;
                    m.caixa(P[i * 2] + x * t - uz * 0.42, P[i * 2 + 1] + z * t + ux * 0.42, ux, uz, Math.min(1.7, L * 0.16), 0.3, top - 0.5, alto + 1.5 + (s % 5) * 0.22, CHAMINE, s);
                }
            }
        }
    }
    return m.geometria();
}

export async function criaCidade(ctx, paris) {
    const { scene, tier, cena } = ctx;
    const nx = Math.ceil((paris.x1 - paris.x0) / QUADRO), nz = Math.ceil((paris.z1 - paris.z0) / QUADRO);
    const perto = new Uint8Array(nx * nz);
    const tPerto = new THREE.DataTexture(perto, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
    tPerto.unpackAlignment = 1;
    tPerto.needsUpdate = true;
    const mat = await material(tier, { value: tPerto }, false), matP = await material(tier, { value: tPerto }, true);
    const grupo = new THREE.Group();
    grupo.name = 'cidade';
    scene.add(grupo);
    const quad = new Map();
    const super_ = new Map();
    for (const [cx, cz, oa, na, ob, nb] of paris.chunks) {
        const q = { cx, cz, x: paris.x0 + (cx + 0.5) * QUADRO, z: paris.z0 + (cz + 0.5) * QUADRO, oa, na, malha: null };
        if (na) quad.set(cz * nx + cx, q);
        if (!nb) continue;
        const k = Math.floor(cz / 6) * 64 + Math.floor(cx / 6);
        if (!super_.has(k)) super_.set(k, []);
        super_.get(k).push([q, ob, nb]);
    }
    let k = 0;
    for (const lista of super_.values()) {
        const P = [], N = [], U = [], T = [], I = [];
        let o = 0;
        const x0 = lista[0][0].x, z0 = lista[0][0].z;
        for (const [q, ob, nb] of lista) {
            const g = predios(paris, ob, nb, false);
            const p = g.attributes.position.array, t = g.attributes.aT.array;
            for (let i = 0; i < p.length; i += 3) P.push(p[i] + q.x - x0, p[i + 1], p[i + 2] + q.z - z0);
            for (let i = 0; i < t.length; i += 4) { t[i + 2] = q.cx; t[i + 3] = q.cz; }
            for (const v of g.attributes.normal.array) N.push(v);
            for (const v of g.attributes.aU.array) U.push(v);
            for (const v of t) T.push(v);
            for (const v of g.index.array) I.push(v + o);
            o += p.length / 3;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(N), 4, true));
        g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(U), 3));
        g.setAttribute('aT', new THREE.BufferAttribute(new Uint8Array(T), 4));
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
        const m = new THREE.Mesh(g, mat);
        m.position.set(x0, 0, z0);
        m.name = 'quadras';
        m.receiveShadow = true;
        grupo.add(m);
        if (++k % 6 === 0) await new Promise((r) => setTimeout(r));
    }
    function levanta(q) {
        const g = predios(paris, q.oa, q.na, true);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, matP);
        m.position.set(q.x, 0, q.z);
        m.castShadow = m.receiveShadow = true;
        m.name = 'predios';
        grupo.add(m);
        q.malha = m;
        perto[q.cz * nx + q.cx] = 255;
        tPerto.needsUpdate = true;
    }
    function derruba(q) {
        grupo.remove(q.malha);
        q.malha.geometry.dispose();
        q.malha = null;
        perto[q.cz * nx + q.cx] = 0;
        tPerto.needsUpdate = true;
    }
    return {
        grupo,
        /** Levanta até `n` quadras por chamada, da mais próxima para a mais distante. */
        update(cam, n = 1) {
            const R = cena.perto;
            const alto = Math.max(0, cam.y - 260);
            const r = Math.max(R * 0.45, R - alto * 0.5);
            const fila = [];
            for (const q of quad.values()) {
                const d = Math.hypot(q.x - cam.x, q.z - cam.z);
                if (q.malha) { if (d > r + 220) derruba(q); } else if (d < r) fila.push([d, q]);
            }
            fila.sort((a, b) => a[0] - b[0]);
            for (const [, q] of fila.slice(0, n)) levanta(q);
            return fila.length;
        }
    };
}

async function material(tier, uPerto, detalhe) {
    const lado = tier === 'low' ? 1024 : 0;
    material.atlas ??= Promise.all([textura('fachada.webp', { srgb: true, aniso: 8, lado }), textura('fachada_n.webp', { aniso: 4, lado }), textura('fachada_m.webp', { aniso: 4, lado })]);
    const [cor, nor, mas] = await material.atlas;
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.85 });
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, sombraBalao, { uCor: { value: cor }, uNor: { value: nor }, uMas: { value: mas }, uPerto });
        s.vertexShader = s.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec3 aU; attribute vec4 aT; uniform sampler2D uPerto;
                varying vec3 vU; varying vec2 vT; varying vec3 vWN; varying vec3 vW;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vU = aU; vT = aT.xy; vWN = normal; vW = (modelMatrix * vec4(position, 1.0)).xyz;`)
            .replace('#include <project_vertex>', `#include <project_vertex>
                ${detalhe ? '' : 'if (texelFetch(uPerto, ivec2(aT.zw + 0.5), 0).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);'}`);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform sampler2D uCor, uNor, uMas; varying vec3 vU; varying vec2 vT; varying vec3 vWN; varying vec3 vW;
                vec3 gN; float gRug, gMet, gAO;
                ${GLSL_SOMBRA}
                float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
                float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
                float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`)
            .replace('#include <map_fragment>', `
                float k = floor(vT.x + 0.5), sem = floor(vT.y + 0.5), s1 = h11(sem + 1.0), s2 = h11(sem + 57.0), s3 = h11(sem + 113.0);
                vec3 N = normalize(vWN), Tg = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-5, 0.0, 0.0)), Bt = cross(N, Tg);
                float dist = distance(vW, cameraPosition), lp = 1.0 - smoothstep(500.0, 1400.0, dist);
                vec3 pedra = mix(vec3(1.02, 0.97, 0.86), vec3(0.80, 0.755, 0.68), s1);
                pedra = mix(pedra, vec3(0.98, 0.90, 0.77), step(0.72, s2) * 0.7);
                float man = ruido(vW.xz * 0.13 + vW.y * 0.31 + sem), fino = ruido(vec2((vW.x + vW.z) * 2.3, vW.y * 0.35));
                vec3 c; vec3 nt = vec3(0.0, 0.0, 1.0); gRug = 0.88; gMet = 0.0; gAO = 1.0;
                if (k < 0.5 || k > 1.5 && k < 2.5 || k > 5.5 && k < 6.5) {
                    float y = vU.y, h = vU.z, lin = 0.0, v = 0.0, col, andar = 0.0, ig = step(5.5, k), casa = step(h, 12.6);
                    float g0 = mix(4.0, 3.1, casa), cor0 = 0.8, corn = 0.0;
                    if (k > 1.5 && k < 2.5) { lin = 3.0; v = y; andar = 9.0; }
                    else {
                        float nf = max(1.0, floor((h - g0 - cor0) / 3.1 + 0.5)), fh = max(2.4, (h - g0 - cor0) / nf);
                        if (y < g0) { lin = casa; v = clamp(y / g0, 0.0, 1.0); }
                        else if (y < h - cor0) { float f = (y - g0) / fh; andar = 1.0 + floor(f); v = fract(f); lin = (casa < 0.5 && (andar < 1.5 || andar > nf - 0.5)) ? 2.0 : 1.0; }
                        else { corn = clamp((y - h + cor0) / cor0, 0.001, 1.0); }
                    }
                    float vao = floor(vU.x), r = h11(vao * 3.7 + andar * 11.3 + sem * 1.9);
                    if (lin < 0.5) col = s3 < 0.52 ? floor(r * 2.0) : (h11(vao + sem) < 0.18 ? 2.0 : 3.0);
                    else if (lin > 2.5) col = s2 < 0.3 ? 2.0 : (mod(vao, 2.0) < 0.5 || s1 > 0.5 ? floor(s1 * 1.99) : 3.0);
                    else col = floor(r * 4.0);
                    vec2 cel = vec2(clamp(fract(vU.x), 0.006, 0.994), clamp(v, 0.006, 0.994));
                    vec2 a = vec2(col + cel.x, 3.0 - lin + 1.0 - cel.y) / 4.0;
                    vec2 gx = vec2(dFdx(vU.x), -dFdx(y) / 3.1) / 4.0, gy = vec2(dFdy(vU.x), -dFdy(y) / 3.1) / 4.0;
                    if (lin > 2.5) { gx.y *= 3.1; gy.y *= 3.1; }
                    vec4 tx = textureGrad(uCor, a, gx, gy); vec3 tn = textureGrad(uNor, a, gx, gy).rgb, tm = textureGrad(uMas, a, gx, gy).rgb;
                    c = tx.rgb * mix(vec3(1.0), pedra, max(tm.b, 0.35 * step(lin, 2.5)));
                    nt = vec3(tn.r * 2.0 - 1.0, tn.g * 2.0 - 1.0, 0.0); nt.z = sqrt(max(0.05, 1.0 - dot(nt.xy, nt.xy)));
                    gRug = tm.r; gMet = tm.g; gAO = tn.b;
                    if (lin > 2.5) { c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.02, 1.0, 0.97), 0.75) * (0.72 + 0.3 * man); gMet *= 0.25; gRug = max(gRug, 0.5 * step(0.2, tm.r)); }
                    if (ig > 0.5 || corn > 0.0 || h < 5.5) {
                        // cornija com dentículos; nas igrejas, cantaria lisa com contrafortes
                        c = vec3(0.68, 0.60, 0.46) * pedra; nt = vec3(0.0, 0.0, 1.0); gRug = 0.88; gMet = 0.0; gAO = 1.0;
                        if (corn > 0.0 && ig < 0.5) { float d = step(0.5, fract(vU.x * 9.0)); gAO = corn < 0.35 ? 0.55 : corn < 0.6 ? mix(0.5, 1.0, d) : 1.0; nt.y = corn > 0.6 ? 0.35 : -0.25; }
                        if (ig > 0.5) { float b = abs(fract(vU.x * 0.5) - 0.5); float j = smoothstep(0.17, 0.16, b) * step(2.2, y) * step(y, h * 0.78 - b * b * 40.0); c = mix(c, vec3(0.05, 0.055, 0.065), j); gRug = mix(gRug, 0.2, j); gAO = mix(1.0, 0.6, smoothstep(0.24, 0.17, b) * (1.0 - j)); }
                    }
                    // fuligem: escorre sob sacadas e cornija e junta no pé da parede
                    float suj = 0.55 * man * man + 0.30 * smoothstep(0.55, 0.9, fino) * smoothstep(0.0, 0.4, 1.0 - v) + 0.25 * exp(-y * 0.8);
                    c *= 1.0 - suj * 0.62 * step(lin, 2.5);
                } else if (k < 1.5) {
                    // empena cega: reboco remendado com a marca das chaminés
                    c = mix(vec3(0.52, 0.46, 0.37), vec3(0.42, 0.30, 0.22), step(0.6, s2)) * pedra;
                    float f = abs(fract(vU.x * 0.42 + s1) - 0.5);
                    c *= 0.72 + 0.4 * man + 0.12 * fino; c = mix(c, c * 0.62, smoothstep(0.12, 0.06, f) * step(0.4, s3));
                } else if (k < 3.5) {
                    // zinco em bandejas, com juntas em relevo e oxidação
                    vec2 q = mat2(cos(s1 * 6.28), sin(s1 * 6.28), -sin(s1 * 6.28), cos(s1 * 6.28)) * vW.xz;
                    float j = abs(fract(q.x / 0.62) - 0.5) * 0.62;
                    vec3 zn = mix(vec3(0.285, 0.29, 0.295), vec3(0.40, 0.40, 0.39), man) * (0.82 + 0.36 * s3);
                    zn = mix(zn, vec3(0.235, 0.225, 0.22), step(0.84, s2));
                    c = zn * (1.0 - 0.4 * smoothstep(0.05, 0.0, j) * lp) * (0.9 + 0.2 * ruido(q * vec2(1.6, 0.3)));
                    ${detalhe ? '' : `// longe: pátios, claraboias e chaminés viram grão no telhado da quadra
                    float gr = ruido(q / 5.5 + sem), g2 = ruido(q / 15.0 + sem * 1.7);
                    c *= 0.62 + 0.62 * gr; c = mix(c, vec3(0.05, 0.05, 0.055), smoothstep(0.66, 0.74, g2) * 0.75); c = mix(c, vec3(0.42, 0.33, 0.26), smoothstep(0.80, 0.86, gr) * 0.7);`}
                    gRug = 0.60; gMet = 0.08;
                } else if (k < 4.5) {
                    float fi = vU.y * 11.0 + 0.0; vec2 q = vW.xz;
                    c = mix(vec3(0.34, 0.145, 0.075), vec3(0.21, 0.12, 0.085), s1) * (0.7 + 0.6 * ruido(q * 3.0)) * (0.75 + 0.5 * man);
                    c = mix(c, vec3(0.115, 0.125, 0.145) * (0.7 + 0.6 * ruido(q * 3.0)), step(0.55, s2));
                    c *= 1.0 - 0.35 * smoothstep(0.75, 1.0, fract(fi)) * lp;
                } else if (k < 5.5) {
                    float top = vU.z - vU.y;
                    c = mix(vec3(0.40, 0.23, 0.15), vec3(0.50, 0.44, 0.35), step(0.5, s1)) * (0.7 + 0.5 * man);
                    float pote = smoothstep(0.36, 0.30, abs(fract(vU.x * 6.5) - 0.5));
                    if (top < 0.55) c = mix(vec3(0.03), vec3(0.50, 0.215, 0.11), pote);
                } else { c = vec3(0.10, 0.108, 0.125) * (0.8 + 0.5 * ruido(vW.xz * 2.0)); gRug = 0.6; }
                diffuseColor.rgb = c * mix(1.0, gAO, 0.35) * sombraBalao(vW);
                nt.xy *= 1.0 - smoothstep(350.0, 1000.0, dist);
                gN = normalize(Tg * nt.x + Bt * nt.y + N * nt.z);`)
            .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRug;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMet;')
            .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;');
    };
    m.customProgramCacheKey = () => `cidade-${detalhe}`;
    return m;
}
