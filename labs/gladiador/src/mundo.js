/**
 * Gladiador · chão: vale, colinas, calçada romana e ribeirão.
 *
 * A calçada é geometria de verdade: cada bloco de basalto é uma célula de Voronoi do
 * próprio leito, recortada por semiplanos, encolhida para abrir a junta, com bisel e
 * tampo abaulado. As rodas gastaram dois sulcos a ±0,72 m do eixo.
 */
import * as THREE from 'three';
import { clamp, GLSL_NOISE, lerp, noise2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { altura, cobertura, COMPRIMENTO, eixo, leito, MEIA_PISTA, NIVEL_AGUA, PONTE, RIO, tabuleiro } from './caminho.js';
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
function materialChao(sol) {
    const terra = conjunto('farm_soil');
    const palha = conjunto('withered_grass');
    const estrada = conjunto('stony_dirt_path');
    const m = new THREE.MeshStandardMaterial({ roughness: 1, map: palha.map, normalMap: palha.normalMap, vertexColors: true });
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { tTerra: { value: terra.map }, tEstrada: { value: estrada.map }, tTerraN: { value: terra.normalMap }, uSolDir: sol });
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
                uniform sampler2D tTerra, tEstrada, tTerraN;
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
                chao = mix(chao, cVia, vPeso.z);
                chao *= 0.80 + 0.42 * macro;
                diffuseColor.rgb *= chao;
                if (vPeso.w > 0.001) {
                    vec3 campo = lavouras(vMundo, length(vViewPosition)) * (0.78 + 0.45 * gfxFbm(vMundo.xz * 0.03));
                    campo *= 0.74 + 0.55 * dot(palha, vec3(0.27, 0.54, 0.19));
                    diffuseColor.rgb = mix(diffuseColor.rgb, campo, vPeso.w);
                }`)
            .replace('#include <normal_fragment_maps>', `
                vec3 nT = texture2D(tTerraN, vMundo.xz * 0.34).xyz * 2.0 - 1.0;
                vec3 nP = texture2D(normalMap, vMundo.xz * 0.42).xyz * 2.0 - 1.0;
                vec3 nd = mix(nT, nP, clamp(vPeso.x + vPeso.y, 0.0, 1.0)) * (1.0 - smoothstep(20.0, 90.0, length(vViewPosition)));
                normal = normalize(normal + (viewMatrix * vec4(nd.x, 0.0, -nd.y, 0.0)).xyz * 0.75);`);
    };
    m.customProgramCacheKey = () => 'cassia-chao';
    m.defines = { USE_UV: '' };
    return m;
}

function criaTerreno(sol, leve) {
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
        // a terra socada enche a junta: só o tampo das pedras fica de fora
        alt[k] = altura(x, z) - (naPonte ? 0.6 : 0) + (Math.abs(u) < 2.2 && !naPonte ? 0.028 : 0);
    }));
    const mat = materialChao(sol);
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
                const e = Math.max(0.4, Math.abs(cols[i]) * 0.04);
                const nx = altura(x - e, z) - altura(x + e, z);
                const nz = altura(x, z - e) - altura(x, z + e);
                const l = Math.hypot(nx, 2 * e, nz);
                nor.set([nx / l, 2 * e / l, nz / l], o * 3);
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
                const sulco = Math.exp(-(((Math.abs(gx) - 0.72) / 0.26) ** 2));
                const alto = 0.055 + rnd.range(-0.018, 0.018) - 0.012 * sulco + (Math.abs(gx) > 1.75 ? 0.013 : 0);
                const tx = rnd.range(-0.034, 0.034);
                const tz = rnd.range(-0.034, 0.034);
                const poeira = smoothstep(1.36, 2.14, Math.abs(gx));
                const tom = rnd.range(0.82, 1.26) * (1 + 0.20 * poeira);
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
                        poe(u, z, tabuleiro(z) + alto + y + (u - gx) * tx + (z - gz) * tz, nn.map(v => v / h), y < -0.01 ? borda : c, ox, oz, cos, sen);
                    }
                }
                const n = Math.hypot(tx, 1, tz);
                poe(gx, gz, tabuleiro(gz) + alto + 0.004, [-tx / n, 1 / n, -tz / n], c, ox, oz, cos, sen);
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
                if (trecho.malha) trecho.malha.visible = d < alcance;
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
    const g = new THREE.PlaneGeometry(420, 20, 210, 6);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setXYZ(i, x, NIVEL_AGUA, leito(x) + p.getZ(i));
    }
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
        vertexShader: `varying vec3 vP;
            varying float vMargem;
            varying vec4 vReflexo;
            uniform mat4 uProjReflexo;
            void main() {
                vec4 mundo = modelMatrix * vec4(position, 1.0);
                vP = mundo.xyz;
                vMargem = abs(uv.y * 2.0 - 1.0);
                vReflexo = uProjReflexo * mundo;
                gl_Position = projectionMatrix * viewMatrix * mundo;
            }`,
        fragmentShader: `
            varying vec3 vP;
            varying float vMargem;
            varying vec4 vReflexo;
            uniform sampler2D uReflexo;
            uniform float uT, uReflete;
            uniform vec3 uSol, uSolCor, uCeu, uHor;
            ${GLSL_NOISE}
            void main() {
                vec3 V = normalize(cameraPosition - vP);
                vec2 p = vP.xz;
                float redemoinho = gfxNoise(p * 0.38 - vec2(uT * 0.21, 0.0));
                vec2 a = vec2(2.7, -4.2);
                vec2 b = vec2(6.8, 2.1);
                vec2 c = vec2(9.3, -15.4);
                float fa = dot(p, a) - uT * 2.5 + redemoinho * 4.0;
                float fb = dot(p, b) - uT * 3.7 + redemoinho * 3.0;
                float fc = dot(p, c) - uT * 5.2;
                // Ondas menores que um pixel viram brilho difuso, em vez de cintilar à distância.
                float wa = 1.0 - smoothstep(0.65, 2.4, fwidth(fa));
                float wb = 1.0 - smoothstep(0.55, 2.0, fwidth(fb));
                float perto = 1.0 - smoothstep(0.35, 1.2, fwidth(fc));
                vec2 d = a * (0.017 * cos(fa) * wa) + b * (0.009 * cos(fb) * wb) + c * (0.0026 * cos(fc) * perto);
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
                vec3 fundo = mix(vec3(0.021, 0.051, 0.040), vec3(0.080, 0.084, 0.047), smoothstep(0.38, 0.80, vMargem));
                float caustica = pow(0.5 + 0.5 * sin(fa * 1.8 + cos(fb)), 5.0) * perto;
                fundo *= 0.76 + 0.62 * redemoinho + 0.44 * caustica;
                float reflexo = max(dot(R, uSol), 0.0);
                float brilho = pow(reflexo, 265.0) * 1.5 + pow(reflexo, 52.0) * 0.095;
                float transparencia = mix(0.70, 0.44, smoothstep(0.44, 0.86, vMargem));
                gl_FragColor = vec4(mix(fundo, ceu, F) + uSolCor * brilho, mix(transparencia, 0.98, F));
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

export function criaMundo(stage, tempo, zInicial = 0) {
    const sol = { value: stage.sky.lightDir };
    const grupo = new THREE.Group();
    const leve = stage.tier === 'low';
    const calcada = criaCalcada(leve, zInicial);
    grupo.add(criaTerreno(sol, leve), criaLonge(leve), calcada.grupo, criaAgua(stage, tempo));
    stage.scene.add(grupo);
    return {
        grupo,
        /** Só os trechos de calçada próximos valem os triângulos. */
        atualiza(z) {
            const alcance = stage.tier === 'high' ? 170 : stage.tier === 'medium' ? 110 : 70;
            calcada.atualiza(z, alcance);
        }
    };
}
