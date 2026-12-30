/**
 * Gladiador · chão: vale, colinas, calçada romana e ribeirão.
 *
 * A calçada é geometria de verdade: cada bloco de basalto é uma célula de Voronoi do
 * próprio leito, recortada por semiplanos, encolhida para abrir a junta, com bisel e
 * tampo abaulado. As rodas gastaram dois sulcos a ±0,72 m do eixo.
 */
import * as THREE from 'three';
import { clamp, GLSL_NOISE, lerp, noise2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { abaulamento, altura, cobertura, COMPRIMENTO, curvaLeito, eixo, leito, MEIA_PISTA, NIVEL_AGUA, PONTE, RIO, tabuleiro } from './caminho.js';
import { conjunto } from './texturas.js';

const Z0 = -70;
const Z1 = COMPRIMENTO + 90;

function colunas() {
    const meia = [0, 0.9, 1.7, 2.1, 2.5, 3.0, 3.5, 4.0, 4.6, 5.4, 6.5, 8, 10, 12.5, 15.5, 19, 23, 28, 34, 41, 50, 60, 72, 86, 102, 120, 142, 168, 200, 240];
    return [...meia.slice(1).reverse().map(v => -v), ...meia];
}

/** Colcha de campos do vale: trigo, restolho, arado e relva, com divisas arborizadas e manchas de mata. */
const GLSL_CAMPOS = /* glsl */ `
vec3 lavouras(vec3 P, float dv) {
                vec2 w = P.xz + 34.0 * vec2(gfxNoise(P.xz * 0.011), gfxNoise(P.zx * 0.011 + 9.0));
                vec2 q = mat2(0.86, 0.5, -0.5, 0.86) * w / vec2(128.0, 86.0);
                q.x += 0.37 * floor(q.y);
                vec2 celula = floor(q);
                vec2 f = fract(q);
                float h = gfxHash(celula + 3.0);
                vec3 trigo = vec3(0.36, 0.255, 0.106);
                vec3 restolho = vec3(0.40, 0.317, 0.171);
                vec3 arado = vec3(0.173, 0.118, 0.078);
                vec3 relva = vec3(0.117, 0.143, 0.064);
                vec3 campo = h < 0.40 ? trigo : h < 0.62 ? restolho : h < 0.76 ? arado : relva;
                float s = sin((h > 0.5 ? w.x * 0.9 + w.y * 0.4 : w.y * 0.8 - w.x * 0.5) * 1.15);
                float perto = 1.0 - smoothstep(200.0, 700.0, dv);
                campo *= 1.0 + 0.10 * s * perto;
                float divisa = min(min(f.x, 1.0 - f.x) * 128.0, min(f.y, 1.0 - f.y) * 86.0);
                float arv = smoothstep(0.45, 0.62, gfxNoise(w * 0.09)) * step(0.35, gfxHash(celula + 11.0));
                campo = mix(campo, vec3(0.045, 0.058, 0.022), (1.0 - smoothstep(2.0, 5.5, divisa)) * arv);
                float mata = smoothstep(0.60, 0.68, gfxFbm(P.xz * 0.0052 + 4.0));
                campo = mix(campo, vec3(0.050, 0.066, 0.026) * (0.7 + 0.7 * gfxNoise(P.xz * 0.16)), mata);
    return campo;
}
`;

/** Material do chão: terra, palha e relva misturadas por peso de vértice, sem repetição visível. */
function materialChao() {
    const terra = conjunto('farm_soil');
    const palha = conjunto('withered_grass');
    const estrada = conjunto('stony_dirt_path');
    const m = new THREE.MeshStandardMaterial({ roughness: 1, map: palha.map, normalMap: palha.normalMap, vertexColors: true });
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, {
            tTerra: { value: terra.map }, tEstrada: { value: estrada.map },
            tTerraN: { value: terra.normalMap }, tEstradaN: { value: estrada.normalMap }
        });
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 peso;
                varying vec4 vPeso;
                varying vec3 vMundo;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vPeso = peso;
                vMundo = (modelMatrix * vec4(position, 1.0)).xyz;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform sampler2D tTerra, tEstrada, tTerraN, tEstradaN;
                varying vec4 vPeso;
                varying vec3 vMundo;
                ${GLSL_NOISE}
                ${GLSL_CAMPOS}
                vec3 semRepetir(sampler2D t, vec2 p) {
                    float k = gfxNoise(p * 0.21);
                    vec3 a = texture2D(t, p).rgb;
                    vec3 b = texture2D(t, mat2(0.71, 0.70, -0.70, 0.71) * p * 0.83 + 3.7).rgb;
                    return mix(a, b, smoothstep(0.35, 0.65, k));
                }`)
            .replace('#include <map_fragment>', `
                vec2 pm = vMundo.xz * 0.42;
                float macro = gfxFbm(vMundo.xz * 0.045);
                vec3 palha = semRepetir(map, pm);
                vec3 cPalha = palha * mix(vec3(0.44, 0.41, 0.31), vec3(0.67, 0.60, 0.42), macro);
                vec3 cVerde = semRepetir(map, pm * 1.3 + 7.0) * vec3(0.47, 0.58, 0.35);
                vec3 cTerra = semRepetir(tTerra, pm * 0.8) * vec3(1.16, 0.98, 0.80);
                vec3 cVia = semRepetir(tEstrada, pm * 0.9) * vec3(1.05, 0.96, 0.84);
                vec3 chao = mix(cTerra, cPalha, smoothstep(0.18, 0.90, vPeso.x + (macro - 0.5) * 0.85));
                chao = mix(chao, cVerde, smoothstep(0.14, 0.82, vPeso.y + (macro - 0.5) * 0.65));
                float poeira = smoothstep(0.06, 0.90, vPeso.z + (gfxNoise(vMundo.xz * 2.2) - 0.5) * 0.21);
                chao = mix(chao, cVia, poeira);
                chao *= 0.80 + 0.42 * macro;
                diffuseColor.rgb *= chao;
                if (vPeso.w > 0.001) {
                    vec3 campo = lavouras(vMundo, length(vViewPosition)) * (0.78 + 0.45 * gfxFbm(vMundo.xz * 0.03));
                    campo *= 0.74 + 0.55 * dot(palha, vec3(0.27, 0.54, 0.19));
                    diffuseColor.rgb = mix(diffuseColor.rgb, campo, vPeso.w);
                }`)
            .replace('#include <normal_fragment_maps>', `
                float perto = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition));
                if (perto > 0.0) {
                    vec2 nT = texture2D(tTerraN, vMundo.xz * 0.34).xy * 2.0 - 1.0;
                    vec2 nP = texture2D(normalMap, vMundo.xz * 0.42).xy * 2.0 - 1.0;
                    vec2 nd = mix(nT, nP, clamp(vPeso.x + vPeso.y, 0.0, 1.0));
                    if (poeira > 0.0) nd = mix(nd, texture2D(tEstradaN, pm * 0.9).xy * 2.0 - 1.0, poeira);
                    normal = normalize(normal + (viewMatrix * vec4(nd.x, 0.0, -nd.y, 0.0)).xyz * (0.63 * perto));
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                float umidade = 1.0 - smoothstep(-2.30, -1.68, vMundo.y);
                roughnessFactor = mix(0.94, 0.69, umidade * (0.7 + 0.3 * macro));`);
    };
    m.customProgramCacheKey = () => 'cassia-chao';
    m.defines = { USE_UV: '' };
    return m;
}

function criaTerreno(leve) {
    const cols = colunas();
    const linhas = [];
    for (let z = Z0; z < Z1;) {
        linhas.push(z);
        z += Math.abs(z - RIO) < 22 ? 0.8 : leve ? 3 : 2;
    }
    linhas.push(Z1);
    const n = cols.length;
    const alt = new Float32Array(linhas.length * n);
    const xs = new Float32Array(alt.length);
    linhas.forEach((z, j) => cols.forEach((u, i) => {
        const x = eixo(z) + u;
        const k = j * n + i;
        xs[k] = x;
        const naPonte = Math.abs(u) < 2.6 && z > PONTE.z0 - 1 && z < PONTE.z1 + 1;
        // A terra compactada sustenta as pedras, inclusive na curva transversal da pista.
        const aterro = (0.028 + abaulamento(u)) * (1 - smoothstep(2.1, 2.55, Math.abs(u)));
        alt[k] = altura(x, z) - (naPonte ? 0.6 : 0) + (naPonte ? 0 : aterro);
    }));
    const mat = materialChao();
    const grupo = new THREE.Group();
    const passo = 48;
    for (let j0 = 0; j0 < linhas.length - 1; j0 += passo) {
        const j1 = Math.min(linhas.length - 1, j0 + passo);
        const m = j1 - j0 + 1;
        const pos = new Float32Array(m * n * 3);
        const nor = new Float32Array(m * n * 3);
        const cor = new Float32Array(m * n * 3);
        const peso = new Float32Array(m * n * 4);
        for (let j = 0; j < m; j++) {
            for (let i = 0; i < n; i++) {
                const jj = j0 + j;
                const k = jj * n + i;
                const o = j * n + i;
                const x = xs[k];
                const z = linhas[jj];
                pos.set([x, alt[k], z], o * 3);
                // Deriva a normal da grade já amostrada, corrigindo a curva no eixo longitudinal.
                const esq = Math.max(0, i - 1);
                const dir = Math.min(n - 1, i + 1);
                const antes = Math.max(0, jj - 1);
                const depois = Math.min(linhas.length - 1, jj + 1);
                const k0 = antes * n + i;
                const k1 = depois * n + i;
                const dx = (alt[jj * n + dir] - alt[jj * n + esq]) / (cols[dir] - cols[esq]);
                const dz = (alt[k1] - alt[k0] - dx * (xs[k1] - xs[k0])) / (linhas[depois] - linhas[antes]);
                const l = Math.hypot(dx, 1, dz);
                nor.set([-dx / l, 1 / l, -dz / l], o * 3);
                const c = cobertura(x, z);
                const d = Math.abs(cols[i]);
                const umido = 1 - smoothstep(3, 11, Math.abs(z - leito(x)));
                // sob o trigo o chão escurece e doura: de longe a lavoura continua onde os tufos acabam
                const t = c.trigo * smoothstep(12, 45, d);
                const fora = smoothstep(60, 200, d);
                const v = lerp(1, 0.42, umido);
                cor.set([lerp(v, 1.25, t) * lerp(1, 0.95, fora), lerp(v, 1.02, t) * lerp(1, 0.93, fora), lerp(v, 0.55, t) * lerp(1, 0.8, fora)], o * 3);
                const via = 1 - smoothstep(2.2, 3.9, d + (noise2(x * 0.8, z * 0.8, 0, 9) - 0.5) * 1.1);
                peso.set([clamp(c.capim * 0.95 + c.trigo), c.verde * (1 - c.trigo) * (1 - via), via, smoothstep(30, 75, d)], o * 4);
            }
        }
        const idx = new Uint16Array((m - 1) * (n - 1) * 6);
        let q = 0;
        for (let j = 0; j < m - 1; j++) {
            for (let i = 0; i < n - 1; i++) {
                const a = j * n + i;
                idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], q);
                q += 6;
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
        g.setAttribute('peso', new THREE.BufferAttribute(peso, 4));
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m * n * 2), 2));
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        const malha = new THREE.Mesh(g, mat);
        malha.receiveShadow = true;
        grupo.add(malha);
    }
    return grupo;
}

/** Colinas ao fundo: mesma fórmula de altura; o desenho dos campos nasce no fragmento. */
function criaLonge(leve) {
    const R = 2600;
    const N = leve ? 100 : 150;
    const g = new THREE.PlaneGeometry(1, 1, N, N);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const a = p.getX(i) * 2;
        const b = p.getY(i) * 2;
        const x = Math.sign(a) * Math.abs(a) ** 1.7 * R;
        const z = 450 + Math.sign(b) * Math.abs(b) ** 1.7 * R;
        const perto = Math.abs(x - eixo(clamp(z, Z0, Z1))) < 232 && z > Z0 + 4 && z < Z1 - 4;
        p.setXYZ(i, x, altura(x, z) - (perto ? 9 : 0.4), z);
    }
    g.index.array.reverse();
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) {
        g.index.array.reverse();
        g.computeVertexNormals();
    }
    const m = new THREE.MeshStandardMaterial({ roughness: 1 });
    m.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = position;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vMundo;
                ${GLSL_NOISE}
                ${GLSL_CAMPOS}`)
            .replace('#include <color_fragment>', `
                vec3 campo = lavouras(vMundo, length(vViewPosition));
                diffuseColor.rgb = campo * (0.78 + 0.45 * gfxFbm(vMundo.xz * 0.03));`);
    };
    m.customProgramCacheKey = () => 'cassia-longe';
    const malha = new THREE.Mesh(g, m);
    malha.name = 'longe';
    return malha;
}

/** Recorta o polígono pelo semiplano (p − m)·n ≤ 0. */
function corta(pol, mx, my, nx, ny) {
    const out = [];
    for (let i = 0; i < pol.length; i++) {
        const a = pol[i];
        const b = pol[(i + 1) % pol.length];
        const da = (a[0] - mx) * nx + (a[1] - my) * ny;
        const db = (b[0] - mx) * nx + (b[1] - my) * ny;
        if (da <= 0) out.push(a);
        if (da * db < 0) {
            const t = da / (da - db);
            out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
    }
    return out;
}

function criaCalcada(simples, zInicial) {
    const matriz = seeded(753);
    const L = 0.60;
    const nu = 7;
    const du = MEIA_PISTA * 2 / nu;
    const inicio = -46;
    const nz = Math.ceil((COMPRIMENTO + 24 - inicio) / L);
    const P = [];
    for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nu; i++) {
            P.push([-MEIA_PISTA + (i + 0.5 + ((j % 2) - 0.5) * 0.42 + matriz.range(-0.37, 0.37)) * du, inicio + (j + 0.5 + matriz.range(-0.36, 0.36)) * L]);
        }
    }
    const grupo = new THREE.Group();
    const base = conjunto('basalto');
    const mat = new THREE.MeshStandardMaterial({
        map: base.map, normalMap: base.normalMap, roughnessMap: base.arm, aoMap: base.arm,
        aoMapIntensity: 0.62, roughness: 0.93, envMapIntensity: 0.78, vertexColors: true
    });
    mat.normalScale.setScalar(0.72);
    const escalaUv = 0.26;
    const porTrecho = Math.round(20 / L);
    const comprimentoTrecho = porTrecho * L;
    const trechos = Array.from({ length: Math.ceil(nz / porTrecho) }, (_, i) => ({ z: inicio + (i + 0.5) * comprimentoTrecho, malha: null, j0: i * porTrecho }));
    const monta = ({ j0 }) => {
        const rnd = seeded(86177 + j0);
        const pos = [];
        const nor = [];
        const cor = [];
        const uv = [];
        const idx = [];
        const poe = (u, z, y, n, c, ox, oz, cos, sen) => {
            const x = eixo(z) + u;
            pos.push(x, y, z);
            nor.push(...n);
            cor.push(c[0], c[1], c[2]);
            uv.push((u * cos - z * sen) * escalaUv + ox, (u * sen + z * cos) * escalaUv + oz);
        };
        for (let j = j0; j < Math.min(nz, j0 + porTrecho); j++) {
            for (let i = 0; i < nu; i++) {
                const [cx, cz] = P[j * nu + i];
                let pol = [[-MEIA_PISTA - rnd.range(0, 0.12), cz - 1], [MEIA_PISTA + rnd.range(0, 0.12), cz - 1], [MEIA_PISTA + rnd.range(0, 0.12), cz + 1], [-MEIA_PISTA - rnd.range(0, 0.12), cz + 1]];
                for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) {
                    for (let a = Math.max(0, i - 2); a <= Math.min(nu - 1, i + 2); a++) {
                        if (a === i && b === j) continue;
                        const q = P[b * nu + a];
                        const nx = q[0] - cx;
                        const ny = q[1] - cz;
                        const l = Math.hypot(nx, ny);
                        const folga = 0.010;
                        pol = corta(pol, (q[0] + cx) / 2 - nx / l * folga, (q[1] + cz) / 2 - ny / l * folga, nx / l, ny / l);
                    }
                }
                if (pol.length < 3) continue;
                // cantos gastos: cada vértice vira dois
                const r = [];
                for (let k = 0; k < pol.length; k++) {
                    const a = pol[(k + pol.length - 1) % pol.length];
                    const p = pol[k];
                    const b = pol[(k + 1) % pol.length];
                    const f = (q, s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
                    r.push(f(a, 0.14), f(b, 0.14));
                }
                let gx = 0;
                let gz = 0;
                for (const q of r) { gx += q[0]; gz += q[1]; }
                gx /= r.length;
                gz /= r.length;
                const alto = 0.052 + rnd.range(-0.017, 0.017) + (Math.abs(gx) > 1.75 ? 0.013 : 0);
                const tx = rnd.range(-0.034, 0.034);
                const tz = rnd.range(-0.034, 0.034);
                const poeira = smoothstep(1.32, 2.14, Math.abs(gx));
                const veio = noise2(gx * 0.51 + 7, gz * 0.21, 0, 38);
                const tom = rnd.range(0.78, 1.20) * (0.78 + veio * 0.45) * (1 + 0.23 * poeira);
                const quente = rnd.range(-0.05, 0.05) + 0.04 * poeira;
                const c = [tom * (1 + quente), tom, tom * (1 - 0.8 * quente)];
                const borda = [c[0] * 0.81, c[1] * 0.77, c[2] * 0.73];
                // Amostra só a superfície de uma pedra fotografada, sem a junta da textura original.
                const amostra = rnd.int(0, 3);
                rnd(); // preserva a sequência de forma e desgaste das pedras seguintes
                const giro = rnd() * Math.PI * 2;
                const cos = Math.cos(giro);
                const sen = Math.sin(giro);
                const ox = (amostra % 2 + 0.5) * 0.5 - (gx * cos - gz * sen) * escalaUv;
                const oz = (Math.floor(amostra / 2) + 0.5) * 0.5 - (gx * sen + gz * cos) * escalaUv;
                const m = r.length;
                const ini = pos.length / 3;
                const aneis = simples ? [[1, -0.042, 0.69], [0.958, 0, 0.21]] : [[1, -0.07, 0.95], [1, -0.019, 0.72], [0.954, -0.005, 0.37], [0.84, 0.002, 0.08]];
                for (const [s, y, inc] of aneis) {
                    for (const q of r) {
                        const u = gx + (q[0] - gx) * s;
                        const z = gz + (q[1] - gz) * s;
                        const dx = q[0] - gx;
                        const dz = q[1] - gz;
                        const l = Math.hypot(dx, dz) || 1;
                        const nn = [dx / l * inc - tx, Math.sqrt(1 - inc * inc), dz / l * inc - tz];
                        const h = Math.hypot(...nn);
                        poe(u, z, tabuleiro(z) + abaulamento(u) + alto + y + (u - gx) * tx + (z - gz) * tz, nn.map(v => v / h), y < -0.01 ? borda : c, ox, oz, cos, sen);
                    }
                }
                const n = Math.hypot(tx, 1, tz);
                poe(gx, gz, tabuleiro(gz) + abaulamento(gx) + alto + 0.004, [-tx / n, 1 / n, -tz / n], c, ox, oz, cos, sen);
                const centro = pos.length / 3 - 1;
                for (let a = 0; a < aneis.length - 1; a++) {
                    for (let k = 0; k < m; k++) {
                        const p0 = ini + a * m + k;
                        const p1 = ini + a * m + (k + 1) % m;
                        idx.push(p0, p0 + m, p1, p1, p0 + m, p1 + m);
                    }
                }
                const ult = ini + (aneis.length - 1) * m;
                for (let k = 0; k < m; k++) idx.push(ult + k, centro, ult + (k + 1) % m);
            }
        }
        // Lascas de basalto sem uma chamada de desenho extra.
        const grao = seeded(14087 + j0);
        const total = simples ? 48 : 93;
        for (let i = 0; i < total; i++) {
            const z = inicio + (j0 + grao() * porTrecho) * L;
            if (z > inicio + nz * L || z > PONTE.z0 - 1 && z < PONTE.z1 + 1) continue;
            const u = grao.range(2.12, 2.98) * grao.sign();
            const y = altura(eixo(z) + u, z) - 0.035;
            const raio = grao.range(0.045, 0.113);
            const tom = grao.range(0.92, 1.42);
            const corGrao = [tom * 1.05, tom * 0.96, tom * 0.84];
            const b = pos.length / 3;
            const fase = grao() * Math.PI * 2;
            const ox = 0.25 - u * escalaUv;
            const oz = 0.25 - z * escalaUv;
            for (let j = 0; j < 5; j++) {
                const a = fase + j * Math.PI * 0.4;
                const c = Math.cos(a);
                const s = Math.sin(a);
                const r = raio * grao.range(0.76, 1.16);
                poe(u + c * r, z + s * r, y, [c * 0.8, 0.6, s * 0.8], corGrao, ox, oz, 1, 0);
            }
            poe(u + raio * 0.19, z, y + raio * grao.range(0.52, 0.83), [0, 1, 0], corGrao, ox, oz, 1, 0);
            for (let j = 0; j < 5; j++) idx.push(b + j, b + 5, b + (j + 1) % 5);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeBoundingSphere();
        const malha = new THREE.Mesh(g, mat);
        malha.receiveShadow = true;
        grupo.add(malha);
        return malha;
    };
    // Os centros de Voronoi são fixos. A malha de cada trecho independe da ordem de visita.
    for (const trecho of trechos) if (Math.abs(trecho.z - zInicial) < 52) trecho.malha = monta(trecho);
    return {
        grupo,
        atualiza(z, alcance) {
            let proximo = null;
            let distancia = alcance;
            for (const trecho of trechos) {
                const d = Math.abs(trecho.z - z);
                if (trecho.malha && d > alcance + 75) {
                    grupo.remove(trecho.malha);
                    trecho.malha.geometry.dispose();
                    trecho.malha = null;
                } else if (trecho.malha) trecho.malha.visible = d < alcance;
                else if (d < distancia) {
                    proximo = trecho;
                    distancia = d;
                }
            }
            if (proximo) proximo.malha = monta(proximo);
        }
    };
}

/** Ribeirão: normais em duas correntes, fundo que aparece de cima e céu refletido de lado. */
function criaAgua(stage, tempo) {
    const { sky } = stage;
    const g = new THREE.PlaneGeometry(420, 20, 210, 16);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const canal = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const transversal = p.getZ(i);
        const z = leito(x) + transversal;
        p.setXYZ(i, x, NIVEL_AGUA, z);
        canal.set([transversal, curvaLeito(x), NIVEL_AGUA - altura(x, z)], i * 3);
    }
    g.setAttribute('aCanal', new THREE.BufferAttribute(canal, 3));
    // A câmera refletida só é renderizada perto do rio e no perfil alto.
    const captura = stage.tier === 'high' ? new THREE.WebGLRenderTarget(640, 360, {
        type: stage.pipeline.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType
    }) : null;
    const projecao = new THREE.Matrix4();
    const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
            uReflexo: { value: captura?.texture ?? null }, uProjReflexo: { value: projecao }, uReflete: { value: 0 },
            uT: tempo, uSol: { value: sky.lightDir }, uSolCor: { value: new THREE.Color() }, uCeu: { value: sky.zenithColor }, uHor: { value: sky.horizonColor }
        },
        vertexShader: `attribute vec3 aCanal;
            varying vec3 vP, vCanal;
            varying vec4 vReflexo;
            uniform mat4 uProjReflexo;
            void main() {
                vec4 mundo = modelMatrix * vec4(position, 1.0);
                vP = mundo.xyz;
                vCanal = aCanal;
                vReflexo = uProjReflexo * mundo;
                gl_Position = projectionMatrix * viewMatrix * mundo;
            }`,
        fragmentShader: `
            varying vec3 vP, vCanal;
            varying vec4 vReflexo;
            uniform sampler2D uReflexo;
            uniform float uT, uReflete;
            uniform vec3 uSol, uSolCor, uCeu, uHor;
            ${GLSL_NOISE}
            void main() {
                vec3 V = normalize(cameraPosition - vP);
                float profundidade = max(0.0, vCanal.z);
                vec2 p = vec2(vP.x, vCanal.x);
                float velocidade = 0.30 + 0.32 * smoothstep(0.12, 0.84, profundidade);
                vec2 deriva = vec2(uT * velocidade, 0.0);
                float redemoinho = gfxNoise(p * vec2(0.48, 0.82) - vec2(uT * 0.28, 0.0));
                vec2 a = vec2(2.7, -4.2);
                vec2 b = vec2(6.8, 2.1);
                vec2 c = vec2(9.3, -15.4);
                float fa = dot(p - deriva, a) + redemoinho * 4.0;
                float fb = dot(p - deriva * 0.9, b) + redemoinho * 3.0;
                float fc = dot(p - deriva * 1.15, c);
                // Ondas menores que um pixel viram brilho difuso, em vez de cintilar à distância.
                float wa = 1.0 - smoothstep(0.65, 2.4, fwidth(fa));
                float wb = 1.0 - smoothstep(0.55, 2.0, fwidth(fb));
                float perto = 1.0 - smoothstep(0.35, 1.2, fwidth(fc));
                vec2 d = a * (0.017 * cos(fa) * wa) + b * (0.009 * cos(fb) * wb) + c * (0.0026 * cos(fc) * perto);
                d.x -= d.y * vCanal.y;
                vec3 N = normalize(vec3(-d.x, 1.0, -d.y));
                float F = 0.020 + 0.980 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
                vec3 R = reflect(-V, N);
                vec3 ceu = mix(uHor, uCeu, smoothstep(0.0, 0.6, R.y));
                ceu = mix(vec3(0.037, 0.048, 0.025), ceu, smoothstep(0.01, 0.26, R.y));
                if (uReflete > 0.5 && vReflexo.w > 0.0) {
                    vec2 uvReflexo = 0.5 + 0.5 * vReflexo.xy / vReflexo.w + d * vec2(0.025, 0.017);
                    vec2 limite = min(uvReflexo, 1.0 - uvReflexo);
                    float borda = smoothstep(0.0, 0.06, min(limite.x, limite.y));
                    ceu = mix(ceu, texture2D(uReflexo, clamp(uvReflexo, 0.0, 1.0)).rgb, borda * 0.90);
                }
                float percurso = profundidade / max(0.24, V.y);
                vec3 transmissao = exp(-vec3(2.1, 1.12, 0.72) * percurso);
                vec3 fundo = vec3(0.022, 0.065, 0.052) * (1.0 - transmissao);
                float caustica = pow(0.5 + 0.5 * sin(fa * 1.8 + cos(fb)), 5.0) * perto * exp(-profundidade * 2.9);
                fundo += vec3(0.090, 0.102, 0.066) * transmissao * (0.68 + 0.35 * redemoinho + 0.33 * caustica);
                float reflexo = max(dot(R, uSol), 0.0);
                float brilho = pow(reflexo, 265.0) * 1.5 + pow(reflexo, 52.0) * 0.095;
                float espuma = smoothstep(0.71, 0.91, redemoinho) * smoothstep(0.05, 0.19, profundidade) *
                    (1.0 - smoothstep(0.22, 0.48, profundidade)) * perto;
                float opacidade = mix(0.22, 0.76, 1.0 - exp(-percurso * 1.65));
                float margem = smoothstep(-0.08, 0.15, vCanal.z);
                vec3 cor = mix(fundo, ceu, F) + uSolCor * (brilho + espuma * 0.067);
                gl_FragColor = vec4(cor, margem * mix(opacidade, 0.98, F));
            }`
    });
    const malha = new THREE.Mesh(g, m);
    malha.name = 'ribeirao';
    malha.renderOrder = 2;
    const espelho = new THREE.PerspectiveCamera();
    const olhar = new THREE.Vector3();
    const corte = new THREE.Plane(new THREE.Vector3(0, 1, 0), -NIVEL_AGUA + 0.015);
    const planoCamera = new THREE.Plane();
    const recorte = new THREE.Vector4();
    const canto = new THREE.Vector4();
    let anterior = -1;
    malha.onBeforeRender = (renderer, scene, camera) => {
        m.uniforms.uSolCor.value.copy(sky.lightColor).multiplyScalar(Math.min(3, sky.lightIntensity));
        if (!captura || stage.tier !== 'high' || Math.abs(camera.position.z - RIO) > 90 || camera.position.y <= NIVEL_AGUA + 0.1) {
            m.uniforms.uReflete.value = 0;
            return;
        }
        const t = tempo.value;
        if (t >= anterior && t - anterior < 0.075) return;
        anterior = t;
        espelho.position.copy(camera.position);
        espelho.position.y = 2 * NIVEL_AGUA - espelho.position.y;
        camera.getWorldDirection(olhar);
        olhar.y *= -1;
        espelho.up.setFromMatrixColumn(camera.matrixWorld, 1);
        espelho.up.y *= -1;
        espelho.lookAt(olhar.add(espelho.position));
        espelho.projectionMatrix.copy(camera.projectionMatrix);
        espelho.updateMatrixWorld();

        // A superfície do rio vira o plano próximo oblíquo da câmera refletida.
        // O fundo do rio fica fora do espelho sem recompilar os materiais da cena.
        planoCamera.copy(corte).applyMatrix4(espelho.matrixWorldInverse);
        recorte.set(planoCamera.normal.x, planoCamera.normal.y, planoCamera.normal.z, planoCamera.constant);
        const p = espelho.projectionMatrix.elements;
        canto.set((Math.sign(recorte.x) + p[8]) / p[0], (Math.sign(recorte.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
        const tamanho = recorte.dot(canto);
        if (Math.abs(tamanho) < 0.001) { m.uniforms.uReflete.value = 0; return; }
        recorte.multiplyScalar(2 / tamanho);
        p[2] = recorte.x;
        p[6] = recorte.y;
        p[10] = recorte.z + 1;
        p[14] = recorte.w;
        espelho.projectionMatrixInverse.copy(espelho.projectionMatrix).invert();
        projecao.multiplyMatrices(espelho.projectionMatrix, espelho.matrixWorldInverse);

        const alvo = renderer.getRenderTarget();
        const sombras = renderer.shadowMap.autoUpdate;
        const xr = renderer.xr.enabled;
        try {
            malha.visible = false;
            renderer.xr.enabled = false;
            renderer.shadowMap.autoUpdate = false;
            renderer.setRenderTarget(captura);
            renderer.state.buffers.depth.setMask(true);
            renderer.clear();
            renderer.render(scene, espelho);
            m.uniforms.uReflete.value = 1;
        } finally {
            renderer.setRenderTarget(alvo);
            renderer.shadowMap.autoUpdate = sombras;
            renderer.xr.enabled = xr;
            malha.visible = true;
        }
    };
    return malha;
}

/** Seixos rolados, com a base enterrada no cascalho das duas margens. */
function criaSeixos(leve) {
    const geo = new THREE.IcosahedronGeometry(1, leve ? 0 : 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const d = 0.94 + 0.14 * noise2(x * 3 + y, z * 4 - y, 0, 66);
        p.setXYZ(i, x * d + y * 0.08, y * d, z * d);
    }
    geo.computeVertexNormals();
    const pedra = conjunto('rock_boulder_dry');
    const mat = new THREE.MeshStandardMaterial({
        map: pedra.map, normalMap: pedra.normalMap, roughnessMap: pedra.arm, roughness: 0.78, color: 0x999188
    });
    mat.normalScale.setScalar(0.38);
    const total = leve ? 36 : 96;
    const pedras = new THREE.InstancedMesh(geo, mat, total);
    const marca = new THREE.Object3D();
    const cor = new THREE.Color();
    const rnd = seeded(21091);
    let i = 0;
    for (let q = 0; q < total * 3 && i < total; q++) {
        const x = rnd.range(-76, 76);
        if (Math.abs(x - eixo(RIO)) < 3.0) continue;
        const z = leito(x) + rnd.sign() * rnd.range(4.4, 8.9);
        const y = altura(x, z);
        if (y < NIVEL_AGUA - 0.53 || y > NIVEL_AGUA + 0.75) continue;
        const r = rnd.range(0.09, 0.43);
        const molhada = y < NIVEL_AGUA + 0.12;
        marca.position.set(x, y - r * 0.17, z);
        marca.rotation.set(rnd.range(-0.24, 0.24), rnd.range(0, Math.PI * 2), rnd.range(-0.24, 0.24));
        marca.scale.set(r * rnd.range(1, 1.48), r * rnd.range(0.6, 0.88), r);
        marca.updateMatrix();
        pedras.setMatrixAt(i, marca.matrix);
        const v = rnd.range(0.69, 1.25) * (molhada ? 0.63 : 1);
        pedras.setColorAt(i, cor.setRGB(v * 1.03, v, v * 0.94));
        i++;
    }
    pedras.count = i;
    pedras.receiveShadow = true;
    pedras.computeBoundingSphere();
    return pedras;
}

export function criaMundo(stage, tempo, zInicial = 0) {
    const grupo = new THREE.Group();
    const leve = stage.tier === 'low';
    const calcada = criaCalcada(leve, zInicial);
    const seixos = criaSeixos(leve);
    grupo.add(criaTerreno(leve), criaLonge(leve), calcada.grupo, seixos, criaAgua(stage, tempo));
    stage.scene.add(grupo);
    return {
        grupo,
        /** Só os trechos de calçada próximos valem os triângulos. */
        atualiza(z) {
            const alcance = stage.tier === 'high' ? 170 : stage.tier === 'medium' ? 110 : 70;
            calcada.atualiza(z, alcance);
            seixos.visible = Math.abs(z - RIO) < 145;
        }
    };
}
