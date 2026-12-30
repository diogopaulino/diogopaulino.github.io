/**
 * Gladiador · vegetação.
 *
 * COBERTURA (trigo, capim, papoula, giesta) — tufos em cartões cruzados, instanciados em
 * trechos de 12 m. A densidade cai com a distância lateral d e o tamanho compensa:
 *   passo da malha: 0,30 m (d < 7) · 0,46 m (d < 17) · 0,95 m (d < 44), ajustado pelo tier.
 * VENTO — uma frente de rajada corre o campo: curvatura ∝ (0,12 + 0,55·rajada)·y².
 * MÃO — a palma em uMao empurra as pontas para a frente (uPasso). Atrás dela, a x metros,
 *   a haste volta oscilando: e^(−1,9·x)·cos(7,5·x).
 * CONTRALUZ — folha fina deixa passar luz: soma albedo·sol·(−V·L)³, já com a sombra aplicada.
 * ÁRVORES — cipreste, oliveira, pinheiro-manso e salgueiro: tronco em tubos e copa de ramos do atlas,
 * com normais esféricas. Dois níveis de detalhe trocados pela distância à câmera.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_NOISE, lerp, noise2, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { pbrMaterial } from '../../shared/gfx/assets.js';
import { altura, cobertura, COMPRIMENTO, eixo, leito, MEIA_PISTA, PONTE, RIO } from './caminho.js';
import { atlasPlantas, textura } from './texturas.js';

const TIPO = { trigo1: 0, trigo2: 1, capim: 2, papoula: 3, cipreste: 4, oliveira: 5, pinheiro: 6, giesta: 7 };
const MEDIDA = [[0.46, 0.98], [0.46, 0.98], [0.5, 0.72], [0.46, 0.72], [0.5, 0.86], [0.62, 0.86], [0.62, 0.68], [0.6, 0.95]];

const VENTO = /* glsl */ `
    uniform float uT, uVento;
    float rajada(vec2 p) {
        vec2 q = p * 0.055 - vec2(0.33, 0.21) * uT;
        return gfxNoise(q) * 0.7 + gfxNoise(q * 2.7 + 5.0) * 0.3;
    }
`;

function materialPlanta(uni, cobre, colheita = false) {
    const m = new THREE.MeshStandardMaterial({
        map: atlasPlantas(), alphaTest: cobre ? 0.30 : 0.36, side: THREE.DoubleSide, roughness: 0.82, vertexColors: !cobre, envMapIntensity: 0.88
    });
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uni, { tN: { value: textura('plantas_n.webp', { repete: false }) } });
        shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
            ${GLSL_NOISE}
            ${VENTO}
            uniform vec3 uAulo;
            uniform vec4 uMao;
            uniform vec2 uPasso;
            varying float vAlto;
            varying vec3 vLado;
            varying vec3 vTom;
            varying float vSat;
            ${cobre ? 'attribute vec4 iPos; attribute vec4 iDat;' : 'attribute float aVento;'}
            ${colheita ? 'attribute float iCorte; varying float vCorte;' : ''}`);
        if (cobre) {
            shader.vertexShader = shader.vertexShader
                .replace('#include <uv_vertex>', `
                    float tipo = floor(iDat.z + 0.5);
                    vec2 cel = vec2(mod(tipo, 4.0), 1.0 - floor(tipo / 4.0));
                    vMapUv = (vec2(iDat.w > 0.5 ? 1.0 - uv.x : uv.x, uv.y) + cel) * vec2(0.25, 0.5);`)
                .replace('#include <beginnormal_vertex>', `
                    float cr = cos(iPos.w), sr = sin(iPos.w);
                    mat2 giro = mat2(cr, -sr, sr, cr);
                    vec2 lado = giro * vec2(position.x, position.z);
                    vec2 nxz = giro * vec2(normal.x, normal.z);
                    vLado = vec3(giro * vec2(normal.z, -normal.x), 0.0).xzy;
                    vec3 objectNormal = normalize(vec3(nxz.x * 0.55, 1.0, nxz.y * 0.55));`)
                .replace('#include <begin_vertex>', `
                    float y = position.y;
                    vec3 transformed = iPos.xyz + vec3(lado.x * iDat.x, y * iDat.y, lado.y * iDat.x);
                    float g = rajada(iPos.xz);
                    float fino = sin(uT * 5.2 + iPos.x * 3.1 + iPos.z * 2.3) * 0.035 * (0.4 + g);
                    float dobra = (0.10 + 0.55 * g * g + fino) * uVento * y * y * iDat.y * (tipo > 6.5 ? 0.35 : 0.62);
                    transformed.xz += normalize(vec2(0.85, 0.52)) * dobra;
                    transformed.y -= dobra * dobra * 0.55 / max(iDat.y, 0.2);
                    vec2 foge = iPos.xz - uAulo.xz;
                    float df = length(foge);
                    float emp = (1.0 - smoothstep(0.25, 0.95, df)) * y;
                    transformed.xz += foge / max(df, 0.05) * emp * 0.42;
                    transformed.y -= emp * 0.22 * iDat.y;
                    // a mão deita as pontas para a frente; atrás dela as hastes voltam balançando
                    vec2 dm = iPos.xz - uMao.xz;
                    float atras = -dot(dm, uPasso);
                    float largo = length(dm + uPasso * clamp(atras, 0.0, 2.2));
                    float toque = uMao.w * (1.0 - smoothstep(0.10, 0.46, largo)) * y * y;
                    float volta = exp(-max(atras, 0.0) * 1.9) * cos(max(atras, 0.0) * 7.5) * smoothstep(-0.34, 0.02, atras);
                    transformed.xz += (uPasso * 0.30 + dm / max(length(dm), 0.08) * 0.07) * toque * volta;
                    transformed.y -= abs(volta) * toque * 0.10;
                    vAlto = y;
                    ${colheita ? 'vCorte = iCorte;' : ''}
                    vSat = tipo < 1.5 ? 0.64 : tipo < 2.5 ? 0.66 : tipo > 6.5 ? 0.86 : 0.95;
                    float r1 = gfxHash(iPos.xz * 7.13), r2 = gfxHash(iPos.zx * 3.77);
                    float mancha = gfxNoise(iPos.xz * 0.085);
                    vTom = vec3(0.80 + 0.40 * r1);
                    if (tipo < 1.5) vTom *= mix(vec3(1.10, 1.12, 0.74), vec3(0.92, 1.02, 0.58), mancha) * (0.84 + 0.30 * g);
                    else if (tipo < 2.5) vTom *= mix(vec3(1.07, 0.97, 0.71), vec3(0.64, 0.89, 0.50), clamp(iDat.w > 0.5 ? iDat.w * 2.0 - 1.0 : iDat.w * 2.0, 0.0, 1.0));`);
        } else {
            shader.vertexShader = shader.vertexShader
                .replace('#include <begin_vertex>', `
                    vec3 transformed = position;
                    vec3 raiz = instanceMatrix[3].xyz;
                    float g = rajada(raiz.xz);
                    float ph = raiz.x * 0.7 + raiz.z * 0.4;
                    transformed.x += (sin(uT * 1.1 + ph) * 0.3 + g) * uVento * 0.0016 * position.y * position.y;
                    transformed += normal * sin(uT * 3.4 + ph + position.y * 1.9 + position.x * 2.3) * 0.028 * aVento * uVento * (0.4 + g);
                    vAlto = 1.0;
                    vSat = 0.85;
                    vLado = normalize(mat3(instanceMatrix) * cross(vec3(0.0, 1.0, 0.0), normal + vec3(0.001)));
                    float r1 = gfxHash(raiz.xz * 0.713);
                    vTom = vec3(0.86 + 0.28 * r1);`);
        }
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                varying float vAlto;
                varying vec3 vLado;
                varying vec3 vTom;
                varying float vSat;
                uniform sampler2D tN;
                ${colheita ? 'varying float vCorte;' : ''}`)
            .replace('#include <map_fragment>', `
                ${colheita ? 'if (vAlto > vCorte) discard;' : ''}
                vec4 txl = texture2D(map, vMapUv);
                vec2 atlas = vec2(textureSize(map, 0));
                vec2 dx = dFdx(vMapUv) * atlas, dy = dFdy(vMapUv) * atlas;
                float mip = 0.5 * log2(max(1.0, max(dot(dx, dx), dot(dy, dy))));
                txl.a *= 1.0 + min(1.22, mip * 0.33);
                txl.rgb = mix(vec3(dot(txl.rgb, vec3(0.35, 0.5, 0.15))), txl.rgb, vSat);
                diffuseColor *= txl;
                diffuseColor.rgb *= vTom * ${cobre ? 'mix(0.56, 1.0, smoothstep(0.0, 0.62, vAlto))' : '1.30'};`)
            .replace('#include <normal_fragment_begin>', `
                float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
                vec3 normal = normalize(vNormal);
                vec3 nt = texture2D(tN, vMapUv).xyz * 2.0 - 1.0;
                vec3 relevo = vLado * nt.x * faceDirection + vec3(0.0, nt.y, 0.0);
                normal = normalize(normal + (viewMatrix * vec4(relevo, 0.0)).xyz * 0.48);
                vec3 nonPerturbedNormal = normal;`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                #if NUM_DIR_LIGHTS > 0
                    float contra = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 3.0);
                    reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.0, 0.80, 0.42) * (contra * ${cobre ? '0.44 * vAlto' : '0.42'} + 0.05);
                #endif`);
    };
    m.customProgramCacheKey = () => `gladiador-planta-${cobre}-${colheita}`;
    return m;
}

function cartao(cruzado, seg) {
    const pos = [];
    const nor = [];
    const uv = [];
    const idx = [];
    const planos = cruzado ? [0, Math.PI / 2 + 0.25] : [0];
    for (const a of planos) {
        const b = pos.length / 3;
        for (let j = 0; j <= seg; j++) {
            for (const s of [-0.5, 0.5]) {
                pos.push(Math.cos(a) * s, j / seg, Math.sin(a) * s);
                nor.push(-Math.sin(a), 0, Math.cos(a));
                uv.push(0.012 + (s + 0.5) * 0.976, 0.004 + j / seg * 0.99);
            }
            if (j) {
                const k = b + (j - 1) * 2;
                idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
}

/* ---------------------------------------------------------------- cobertura do chão */

const TRECHO = 12;

function semeia(z0, k, rnd) {
    const perto = [[], []];
    const longe = [[], []];
    const planta = (lista, x, z, tipo, esc, larg = 1, tom = rnd()) => {
        const [w, h] = MEDIDA[tipo];
        lista[0].push(x, altura(x, z) - 0.03, z, rnd() * TAU);
        lista[1].push(w * esc * larg, h * esc * rnd.range(0.84, 1.14), tipo, tom);
    };
    for (const [d0, d1, passo] of [[MEIA_PISTA + 0.24, 7, 0.28], [7, 17, 0.46], [17, 44, 0.95]]) {
        const s = passo * k;
        const lista = d1 > 17 ? longe : perto;
        const esc = passo > 0.9 ? 1.18 : 1;
        const larg = passo > 0.9 ? 2.1 : passo > 0.4 ? 1.5 : 1.12;
        for (const lado of [-1, 1]) {
            for (let zz = z0; zz < z0 + TRECHO; zz += s) {
                for (let d = d0; d < d1; d += s) {
                    const z = zz + rnd() * s;
                    const x = eixo(z) + lado * (d + rnd() * s);
                    const naPonte = z > PONTE.z0 - 1.5 && z < PONTE.z1 + 1.5 && d < 3.4;
                    if (naPonte) continue;
                    const c = cobertura(x, z);
                    const r = rnd();
                    if (r < c.trigo) {
                        planta(lista, x, z, rnd() < 0.5 ? 0 : 1, esc * 1.04, larg);
                        if (rnd() < 0.018) planta(lista, x, z, TIPO.papoula, 1.28);
                    } else if (c.trigo < 0.5) {
                        const q = rnd();
                        if (q < c.papoula * 0.42) planta(lista, x, z, TIPO.papoula, rnd.range(0.62, 0.95), larg);
                        else if (q > 1 - c.giesta * 0.055 * (passo / 0.3) ** 2) planta(lista, x, z, TIPO.giesta, rnd.range(1.1, 1.9), 1.35);
                        else if (rnd() < c.capim * 0.96) {
                            const alto = rnd.range(0.44, 1.18) * (0.59 + 0.75 * noise2(x * 0.19, z * 0.19, 0, 31)) * lerp(0.68, 1, smoothstep(2.4, 4.4, d));
                            // tom guarda o verde (0–1) no intervalo que também decide o espelhamento
                            const verde = Math.min(0.98, c.verde * 0.95 + rnd() * 0.12);
                            planta(lista, x, z, TIPO.capim, alto * esc * 1.25, larg * 1.15, rnd() < 0.5 ? verde * 0.5 : 0.505 + verde * 0.49);
                        }
                    }
                }
            }
        }
    }
    return { perto, longe };
}

export function criaCobertura(stage, uni) {
    const grupo = new THREE.Group();
    stage.scene.add(grupo);
    const leve = stage.tier === 'low';
    const cruz = cartao(true, leve ? 2 : 3);
    const simples = cartao(false, leve ? 1 : 2);
    const mat = materialPlanta(uni, true);
    const trechos = [];
    const k = stage.tier === 'high' ? 1 : stage.tier === 'medium' ? 1.22 : 1.65;
    const alcance = () => (stage.tier === 'high' ? 130 : stage.tier === 'medium' ? 95 : 62);

    function malha(base, [a, b], centro) {
        const n = a.length / 4;
        if (!n) return null;
        const g = new THREE.InstancedBufferGeometry();
        g.index = base.index;
        for (const nome of ['position', 'normal', 'uv']) g.setAttribute(nome, base.attributes[nome]);
        g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
        g.setAttribute('iDat', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
        g.instanceCount = n;
        g.boundingSphere = new THREE.Sphere(centro, 48);
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        return m;
    }

    const fila = [];
    for (let z = -48; z < COMPRIMENTO + 48; z += TRECHO) fila.push(z);
    function faz(z) {
        const rnd = seeded(9100 + Math.round(z));
        const { perto, longe } = semeia(z, k, rnd);
        const zc = z + TRECHO / 2;
        const centro = new THREE.Vector3(eixo(zc), altura(eixo(zc), zc), zc);
        const t = { z: zc, perto: malha(cruz, perto, centro), longe: malha(simples, longe, centro) };
        for (const m of [t.perto, t.longe]) if (m) grupo.add(m);
        trechos.push(t);
        return t;
    }
    /** Semeia primeiro o que está mais perto; o resto entra aos poucos durante a caminhada. */
    function proximo(z) {
        if (!fila.length) return false;
        // A câmera fica atrás de Aulo. Semeia primeiro o chão à frente que entra no quadro.
        const prioridade = q => Math.abs(q + TRECHO / 2 - z) + (q + TRECHO / 2 < z ? TRECHO * 1.15 : 0);
        let i = 0;
        for (let j = 1; j < fila.length; j++) if (prioridade(fila[j]) < prioridade(fila[i])) i = j;
        const [q] = fila.splice(i, 1);
        faz(q);
        return true;
    }
    return {
        grupo,
        proximo,
        falta: z => fila.some(q => Math.abs(q - z) < alcance() + TRECHO),
        atualiza(z) {
            const a = alcance();
            for (const t of trechos) {
                const d = Math.abs(t.z - z);
                if (t.perto) t.perto.visible = d < a;
                if (t.longe) t.longe.visible = d < a * 1.25;
            }
        }
    };
}

/** Plantas maduras da colheita: os mesmos tufos da lavoura, um a um. */
export function criaColheita(stage, uni, lista) {
    const base = cartao(true, 3);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    for (const nome of ['position', 'normal', 'uv']) g.setAttribute(nome, base.attributes[nome]);
    const tipos = { espiga: [TIPO.trigo1, 1.16], papoula: [TIPO.papoula, 1.14], giesta: [TIPO.giesta, 1.12], oliveira: [TIPO.oliveira, 1.28] };
    const pos = new Float32Array(lista.length * 4);
    const dat = new Float32Array(lista.length * 4);
    lista.forEach((c, i) => {
        const [t, e] = tipos[c.tipo];
        const [w, h] = MEDIDA[t];
        pos.set([c.x, c.y - 0.03, c.z, i * 1.7], i * 4);
        dat.set([w * e, h * e, t, (i * 0.37) % 1], i * 4);
    });
    const corte = new Float32Array(lista.length).fill(1);
    const atrCorte = new THREE.InstancedBufferAttribute(corte, 1);
    atrCorte.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4));
    g.setAttribute('iDat', new THREE.InstancedBufferAttribute(dat, 4));
    g.setAttribute('iCorte', atrCorte);
    g.instanceCount = lista.length;
    const malha = new THREE.Mesh(g, materialPlanta(uni, true, true));
    malha.frustumCulled = false;
    malha.receiveShadow = true;
    stage.scene.add(malha);
    const cortes = { espiga: 0.28, papoula: 0.31, giesta: 0.51, oliveira: 0.59 };
    return {
        malha,
        corta(i) {
            corte[i] = cortes[lista[i].tipo];
            atrCorte.needsUpdate = true;
        },
        repoe() { corte.fill(1); atrCorte.needsUpdate = true; }
    };
}

/* ---------------------------------------------------------------- árvores */

const CLAREIA = { 4: 2.02, 5: 0.86, 6: 1.65 };

class Copa {
    constructor() {
        this.pos = [];
        this.nor = [];
        this.uv = [];
        this.cor = [];
        this.ven = [];
        this.idx = [];
    }

    /** Ramo do atlas: base p, direção d, normal de luz n. O cartão curva para fora na ponta. */
    ramo(p, d, n, w, h, tipo, claro, vento = 1) {
        const b = this.pos.length / 3;
        const lado = new THREE.Vector3().crossVectors(d, n).normalize();
        const cu = tipo % 4;
        const cv = tipo < 4 ? 1 : 0;
        for (let j = 0; j < 3; j++) {
            const t = j / 2;
            for (const s of [-0.5, 0.5]) {
                const arco = h * 0.16 * t * t + w * s * t * 0.18;
                const q = p.clone().addScaledVector(d, h * t).addScaledVector(lado, w * s).addScaledVector(n, arco);
                this.pos.push(q.x, q.y, q.z);
                this.nor.push(n.x, n.y, n.z);
                this.uv.push((cu + 0.012 + (s + 0.5) * 0.976) / 4, (cv + 0.004 + t * 0.99) / 2);
                const c = claro * lerp(0.51, 1.08, t) * CLAREIA[tipo];
                const tom = noise2(p.x + p.y * 0.37, p.z - p.y * 0.62, 0, 37);
                this.cor.push(c * (0.91 + 0.17 * tom), c, c * (1.09 - 0.15 * tom));
                this.ven.push(t * vento);
            }
            if (j) {
                const k = b + (j - 1) * 2;
                this.idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
            }
        }
    }

    geometria() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.cor, 3));
        g.setAttribute('aVento', new THREE.Float32BufferAttribute(this.ven, 1));
        g.setIndex(this.idx);
        return g;
    }
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Tronco ou galho: tubo afinado, com nós e sulcos. */
function galho(pontos, r0, r1, lados, rnd, rugas = 0.12) {
    const curva = new THREE.CatmullRomCurve3(pontos);
    const L = curva.getLength();
    const seg = Math.max(3, Math.round(L / 0.35));
    const g = new THREE.TubeGeometry(curva, seg, 1, lados, false);
    const p = g.attributes.position;
    const c = V(0, 0, 0);
    const fase = rnd() * 9;
    const cor = new Float32Array(p.count * 3).fill(1);
    for (let i = 0; i < p.count; i++) {
        const t = Math.floor(i / (lados + 1)) / seg;
        curva.getPointAt(Math.min(1, t), c);
        const a = (i % (lados + 1)) / lados * TAU;
        const pe = 1 + 0.55 * Math.exp(-t * 11);
        const r = lerp(r0, r1, t ** 0.8) * pe * (1 + rugas * Math.sin(a * 3 + t * 6 + fase) + rugas * 0.6 * Math.sin(a * 5 - t * 11 + fase * 2));
        p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
        const sulco = Math.sin(a * 3 + t * 6 + fase);
        const raiz = 1 - smoothstep(0.05, 0.7, p.getY(i));
        const luz = 0.91 + 0.10 * sulco - 0.15 * raiz;
        cor.set([luz * (1 - 0.05 * raiz), luz, luz * (1 - 0.10 * raiz)], i * 3);
    }
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * Math.max(1, Math.round(r0 * 5)), uv.getX(i) * L * 0.6);
    g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    g.computeVertexNormals();
    return g;
}

/** Massa escura no miolo da copa: fecha os vãos sem custar folhas. */
function miolo(pts, cor, lados = 11) {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), lados);
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
        const f = 1 + (noise2(p.getX(i) * 3 + 20, p.getY(i) * 2 + p.getZ(i) * 3 + 20, 0, 2) - 0.5) * 0.35;
        p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
        const luz = 0.68 + 0.42 * f + 0.23 * noise2(p.getX(i) * 5, p.getY(i) * 3 + p.getZ(i), 0, 507);
        c.set(cor.map(v => v * luz), i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
}

const OURO = Math.PI * (3 - Math.sqrt(5));

function cipreste(detalhe, rnd) {
    const H = 11;
    const perfil = t => 0.98 * Math.sin(Math.PI * Math.min(1, t) ** 0.62) ** 0.7 * (1 - 0.35 * t);
    const c = new Copa();
    const n = Math.round((detalhe < 0.4 ? 330 : 405) * detalhe);
    const esc = detalhe < 0.4 ? 1.50 : 1.10;
    for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) ** 0.88;
        const a = i * OURO + rnd.range(-0.3, 0.3);
        const r = perfil(t) * rnd.range(0.50, 0.89) * (1 + 0.15 * Math.sin(t * 14 + a * 1.7));
        const fora = V(Math.cos(a), 0, Math.sin(a));
        const p = V(fora.x * r + 0.29 * t * t, 0.65 + t * (H - 1.5), fora.z * r - 0.19 * t * t);
        const d = fora.clone().multiplyScalar(rnd.range(0.16, 0.43) * (1 - t * 0.7)).add(V(rnd.range(-0.14, 0.14), 1, rnd.range(-0.14, 0.14))).normalize();
        const normal = fora.clone().add(V(0, rnd.range(0.27, 0.64), 0)).normalize();
        const s = rnd.range(0.74, 1.16) * esc * lerp(1.05, 0.58, t);
        c.ramo(p, d, normal, 0.53 * s, 0.95 * s, TIPO.cipreste, rnd.range(0.78, 1.19), 0.5);
    }
    const pts = [];
    for (let i = 0; i <= 11; i++) pts.push([Math.max(0.01, perfil(i / 11) * 0.62), 0.5 + i / 11 * (H - 0.9)]);
    const madeira = galho([V(0, -0.4, 0), V(0.03, 0.8, 0.02), V(0, 2, 0)], 0.17, 0.1, 8, rnd);
    return { folhas: c.geometria(), madeira, folhagem: miolo(pts, [0.037, 0.055, 0.025], detalhe < 0.4 ? 7 : 11) };
}

const limpa = g => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k);
    return q;
};

function oliveira(detalhe, rnd) {
    const c = new Copa();
    const madeira = [];
    const lados = detalhe < 1 ? 5 : 9;
    // tronco velho: três fustes torcidos que se separam
    const blocos = [];
    for (let k = 0; k < 3; k++) {
        const a = k / 3 * TAU + rnd() * 0.8;
        const f = V(Math.cos(a), 0, Math.sin(a));
        const topo = V(f.x * rnd.range(0.6, 1.0), rnd.range(1.7, 2.2), f.z * rnd.range(0.6, 1.0));
        madeira.push(galho([V(f.x * 0.10, -0.3, f.z * 0.10), V(f.x * 0.07 + 0.08, 0.5, f.z * 0.07 - 0.05), V(f.x * 0.24 - 0.05, 1.05, f.z * 0.24 + 0.04), topo], 0.25, 0.10, lados, rnd, 0.2));
        for (let j = 0; j < 3; j++) {
            const b = a + rnd.range(-1.1, 1.1);
            const r = rnd.range(0.9, 1.6);
            const alvo = V(Math.cos(b) * r, rnd.range(2.3, 3.5), Math.sin(b) * r);
            if (detalhe === 1) madeira.push(galho([topo.clone(), topo.clone().lerp(alvo, 0.5).add(V(0, 0.12, 0)), alvo], 0.075, 0.02, 5, rnd));
            blocos.push([alvo, rnd.range(0.62, 0.95)]);
        }
    }
    blocos.push([V(0, 3.3, 0), 0.95]);
    const n = Math.round(460 * detalhe);
    const esc = detalhe < 1 ? 1.7 : 1;
    for (let i = 0; i < n; i++) {
        const [o, R] = blocos[i % blocos.length];
        const y = rnd.range(-0.75, 1);
        const a = rnd() * TAU;
        const h = Math.sqrt(1 - y * y);
        const fora = V(Math.cos(a) * h, y * 0.8, Math.sin(a) * h);
        const p = o.clone().addScaledVector(fora, R * rnd.range(0.25, 0.75));
        const d = fora.clone().add(V(rnd.range(-0.5, 0.5), 0.35, rnd.range(-0.5, 0.5))).normalize();
        const normal = fora.clone().multiplyScalar(0.7).add(o.clone().sub(V(0, 2.1, 0)).normalize().multiplyScalar(0.6)).normalize();
        const q = Math.abs(d.dot(normal)) > 0.96 ? V(-d.z, 0.4, d.x).normalize() : normal;
        const s = rnd.range(0.8, 1.2) * esc;
        c.ramo(p, d, q, 0.62 * s, 0.76 * s, TIPO.oliveira, rnd.range(0.8, 1.35) * (0.6 + 0.4 * smoothstep(-0.6, 0.6, y)), 1);
    }
    return { folhas: c.geometria(), madeira: mergeGeometries(madeira.map(limpa)) };
}

function pinheiro(detalhe, rnd) {
    const c = new Copa();
    const H = 11.5;
    const topo = V(0.5, H * 0.82, 0.2);
    const madeira = [galho([V(0, -0.5, 0), V(0.12, 3, -0.08), V(0.42, 6.4, 0.10), topo], 0.36, 0.20, detalhe < 1 ? 6 : 11, rnd, 0.06)];
    const massas = [];
    const blocos = [];
    for (let k = 0; k < 16; k++) {
        const a = k * OURO;
        const r = 3.85 * Math.sqrt((k + 0.4) / 16);
        const alvo = V(topo.x + Math.cos(a) * r, H - 0.26 - r * r * 0.047 + rnd.range(-0.24, 0.24), topo.z + Math.sin(a) * r);
        if (detalhe === 1 || k % 2) madeira.push(galho([topo.clone().add(V(0, -rnd.range(0, 1.4), 0)), topo.clone().lerp(alvo, 0.55).add(V(0, -0.35, 0)), alvo], 0.13, 0.035, 5, rnd));
        blocos.push([alvo, rnd.range(1.15, 1.6)]);
        if (detalhe >= 0.4 || k % 2 === 0) {
            massas.push(miolo([[0.01, -0.31], [0.63, -0.13], [0.84, 0.15], [0.69, 0.38], [0.31, 0.62], [0.01, 0.68]],
                [0.040, 0.057, 0.029], detalhe < 0.4 ? 7 : 11).rotateY(a).translate(alvo.x, alvo.y + 0.11, alvo.z));
        }
    }
    const n = Math.round(620 * detalhe);
    const esc = detalhe < 1 ? 1.75 : 1;
    for (let i = 0; i < n; i++) {
        const [o, R] = blocos[i % blocos.length];
        const y = rnd.range(-0.42, 1);
        const a = rnd() * TAU;
        const h = Math.sqrt(1 - y * y);
        const fora = V(Math.cos(a) * h, y * 0.62, Math.sin(a) * h);
        const p = o.clone().addScaledVector(fora, R * rnd.range(0.30, 0.66));
        const d = fora.clone().add(V(rnd.range(-0.4, 0.4), 0.65, rnd.range(-0.4, 0.4))).normalize();
        const normal = fora.clone().add(V(0, 0.55, 0)).normalize();
        const q = Math.abs(d.dot(normal)) > 0.95 ? V(-d.z, 0.5, d.x).normalize() : normal;
        const s = rnd.range(0.8, 1.2) * esc;
        c.ramo(p, d, q, 0.86 * s, 0.90 * s, TIPO.pinheiro, rnd.range(0.8, 1.25) * (0.5 + 0.5 * smoothstep(-0.4, 0.7, y)), 0.7);
    }
    return { folhas: c.geometria(), madeira: mergeGeometries(madeira.map(limpa)), folhagem: mergeGeometries(massas) };
}

/** O salgueiro branco da várzea tem fustes delgados, ramagem baixa e extremidades pendentes. */
function salgueiro(detalhe, rnd) {
    const copa = new Copa();
    const madeira = [];
    const ramos = [];
    for (let i = 0; i < 6; i++) {
        const ang = i * OURO + rnd.range(-0.22, 0.22);
        const x = Math.cos(ang);
        const z = Math.sin(ang);
        const saida = V(x * 0.25, rnd.range(0.65, 1.25), z * 0.23);
        const alto = V(x * rnd.range(1.0, 1.95), rnd.range(3.7, 4.8), z * rnd.range(1.1, 1.9));
        const ponta = alto.clone().add(V(x * 1.25, -0.82, z * 1.2));
        madeira.push(galho([V(x * 0.14, -0.44, z * 0.14), saida, alto, ponta], 0.19, 0.035, detalhe < 0.6 ? 5 : 8, rnd));
        ramos.push([saida.clone().lerp(alto, 0.64), alto, ponta]);
    }
    const n = Math.round(385 * detalhe);
    const escala = detalhe < 0.5 ? 1.55 : 1;
    for (let i = 0; i < n; i++) {
        const [base, alto, ponta] = ramos[i % ramos.length];
        const t = rnd();
        const ramo = t < 0.55 ? base.clone().lerp(alto, t / 0.55) : alto.clone().lerp(ponta, (t - 0.55) / 0.45);
        ramo.add(V(rnd.range(-0.75, 0.75), rnd.range(-0.13, 0.38), rnd.range(-0.75, 0.75)));
        const d = V(rnd.range(-0.7, 0.7), rnd.range(-1.0, -0.12), rnd.range(-0.7, 0.7)).normalize();
        const norm = V(-d.z, rnd.range(0.35, 0.8), d.x).normalize();
        copa.ramo(ramo, d, norm, 0.34 * escala, rnd.range(0.61, 1.19) * escala, TIPO.oliveira, rnd.range(0.86, 1.24), 1.25);
    }
    return { folhas: copa.geometria(), madeira: mergeGeometries(madeira.map(limpa)) };
}

/** Onde nasce cada árvore. s é a escala, sy estica a altura. */
function pomar() {
    const rnd = seeded(44);
    const L = { cipreste: [], oliveira: [], pinheiro: [], salgueiro: [] };
    const poe = (k, x, z, s, sy = 1, tom = 1) => L[k].push({ x, y: altura(x, z) - 0.05, z, s, sy, ry: rnd() * TAU, tom });
    for (let z = 266, i = 0; z < 408; z += 7.4, i++) {
        for (const l of [-1, 1]) poe('cipreste', eixo(z) + l * rnd.range(4.7, 5.0), z + rnd.range(-0.4, 0.4), rnd.range(0.88, 1.08), rnd.range(0.95, 1.18));
    }
    for (const [z, d, s] of [[4, -9, 1.02], [24, 11, 0.94], [41, -13, 1.1], [57, -8.6, 0.9], [66, 15, 1.12], [84, 9.6, 1.0], [98, -16, 1.05], [-18, 14, 1.05], [-30, -11, 0.95], [535, -14, 0.92], [588, 16, 1.0], [842, -13, 1.0], [905, 20, 1.05]]) poe('pinheiro', eixo(z) + d, z, s);
    for (let z = 612; z < 764; z += 8.6) {
        for (const l of [-1, 1]) {
            for (let d = 8.8; d < 62; d += 8.2) {
                const zz = z + rnd.range(-0.9, 0.9);
                poe('oliveira', eixo(zz) + l * (d + rnd.range(-0.8, 0.8)), zz, rnd.range(0.85, 1.22), rnd.range(0.88, 1.08));
            }
        }
    }
    // salgueiros baixos na várzea
    for (let i = 0; i < 26; i++) {
        const l = rnd.sign();
        const x = eixo(RIO) + l * rnd.range(11, 100);
        poe('salgueiro', x, leito(x) + rnd.sign() * rnd.range(9.5, 13), rnd.range(1.1, 1.7), rnd.range(1, 1.25), 0.72);
    }
    for (const [z, d] of [[846, 9], [854, 9.5], [862, 9], [870, 9.4], [878, 9], [852, -9], [861, -9.4], [870, -9]]) poe('cipreste', eixo(z) + d, z, rnd.range(0.8, 0.95), 1.05);
    // fileiras nas cristas e casas distantes
    for (let f = 0; f < 17; f++) {
        const a = rnd() * TAU;
        const r = rnd.range(150, 620);
        const x0 = Math.cos(a) * r;
        const z0 = 450 + Math.sin(a) * r * 1.35;
        const rumoF = rnd() * TAU;
        const n = rnd.int(5, 17);
        for (let i = 0; i < n; i++) {
            const x = x0 + Math.cos(rumoF) * i * 7.5;
            const z = z0 + Math.sin(rumoF) * i * 7.5;
            if (Math.abs(x - eixo(z)) < 58) continue;
            poe('cipreste', x, z, rnd.range(0.85, 1.25), rnd.range(0.95, 1.2));
        }
    }
    return L;
}

export function criaArvores(stage, uni, L = pomar()) {
    const folha = materialPlanta(uni, false);
    const miolos = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, envMapIntensity: 0.94 });
    miolos.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vCopa;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCopa = position;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vCopa;
                ${GLSL_NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                float gris = gfxNoise(vCopa.xz * 11.0 + vec2(vCopa.y * 9.0, -vCopa.y * 7.0));
                float detalhe = 1.0 - smoothstep(15.0, 70.0, length(vViewPosition));
                diffuseColor.rgb *= mix(0.94, 0.63 + gris * 0.58, detalhe);`);
    };
    const casca = { cipreste: 'bark_brown_02', oliveira: 'bark_brown_02', pinheiro: 'pine_bark', salgueiro: 'bark_brown_02' };
    const tomCasca = { cipreste: 0xb8a68f, oliveira: 0xb9b3a4, pinheiro: 0xc9a688, salgueiro: 0xafa998 };
    const faz = { cipreste, oliveira, pinheiro, salgueiro };
    const quantas = { cipreste: 46, oliveira: 34, pinheiro: 9, salgueiro: 10 };
    const limite = { cipreste: 62, oliveira: 34, pinheiro: 80, salgueiro: 52 };
    const grupo = new THREE.Group();
    stage.scene.add(grupo);
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const prumo = new THREE.Euler(0, 0, 0, 'YXZ');
    const baixo = stage.tier === 'low';
    const especies = Object.keys(L).map(nome => {
        const mad = pbrMaterial(casca[nome], { color: tomCasca[nome], vertexColors: true });
        const nivel = (detalhe, cap, sombra) => {
            const { folhas, madeira, folhagem } = faz[nome](detalhe, seeded(nome.length * 77));
            return [[folhas, folha], [madeira, mad], [folhagem, miolos]].filter(([g]) => g).map(([g, m]) => {
                const q = new THREE.InstancedMesh(g, m, cap);
                q.castShadow = sombra && !(baixo && g === folhas && folhagem);
                q.receiveShadow = true;
                q.frustumCulled = false;
                q.count = 0;
                grupo.add(q);
                return q;
            });
        };
        const mats = L[nome].map(a => {
            const inclinacao = (noise2(a.x * 0.38, a.z * 0.38, 0, 88) - 0.5) * 0.126;
            const largura = 0.83 + 0.34 * noise2(a.x * 0.89, a.z * 0.72, 0, 52);
            prumo.set(inclinacao, a.ry, inclinacao * 0.61);
            return M.compose(V(a.x, a.y, a.z), Q.setFromEuler(prumo), V(a.s * largura, a.s * a.sy, a.s / largura)).clone();
        });
        const cores = L[nome].map(a => {
            const tom = a.tom ?? 1;
            const nu = noise2(a.x * 0.089, a.z * 0.064, 0, 452);
            return new THREE.Color().setRGB(lerp(0.80, 1.13, nu), lerp(0.84, 1.06, nu) * (0.84 + 0.16 * tom), lerp(0.69, 1.11, nu));
        });
        return { nome, arv: L[nome], mats, cores, perto: nivel(baixo ? 0.55 : 1, quantas[nome], true), longe: nivel(baixo ? 0.16 : 0.26, L[nome].length, false) };
    });
    const ultimo = V(1e9, 0, 0);
    const frente = V(0, 0, 0);
    const anterior = V(0, 0, 0);
    const recorte = new THREE.Frustum();
    const cameraVP = new THREE.Matrix4();
    const esfera = new THREE.Sphere();
    let ultimoTier;
    let ultimoAspecto;
    return {
        grupo,
        lista: L,
        /** Redistribui instâncias após deslocamento, mudança de enquadramento ou perfil. */
        atualiza(cam, forca = false) {
            const camera = stage.camera;
            camera.getWorldDirection(frente);
            if (!forca && ultimo.distanceToSquared(cam) < 16 && anterior.dot(frente) > 0.996
                && ultimoTier === stage.tier && ultimoAspecto === camera.aspect) return;
            ultimo.copy(cam);
            anterior.copy(frente);
            ultimoTier = stage.tier;
            ultimoAspecto = camera.aspect;
            cameraVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            recorte.setFromProjectionMatrix(cameraVP);
            const corta = stage.tier === 'high' ? 1 : stage.tier === 'medium' ? 0.75 : 0.5;
            const max = stage.tier === 'low' ? 510 : stage.tier === 'medium' ? 800 : 1100;
            for (const e of especies) {
                const lim = (limite[e.nome] * corta) ** 2;
                const ordem = [];
                for (let i = 0; i < e.arv.length; i++) {
                    const a = e.arv[i];
                    const d = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
                    if (d > max * max) continue;
                    // Mantém o entorno da câmera para as sombras e a reflexão do ribeirão.
                    if (d > 88 * 88) {
                        esfera.center.set(a.x, a.y + 5.5 * a.s, a.z);
                        esfera.radius = 9 * a.s + 5 + Math.sqrt(d) * 0.10;
                        if (!recorte.intersectsSphere(esfera)) continue;
                    }
                    ordem.push([d, i]);
                }
                ordem.sort((a, b) => a[0] - b[0]);
                let p = 0;
                let l = 0;
                for (const [d, i] of ordem) {
                    if (d < lim && p < e.perto[0].instanceMatrix.count) {
                        for (const m of e.perto) { m.setMatrixAt(p, e.mats[i]); m.setColorAt(p, e.cores[i]); }
                        p++;
                    } else {
                        for (const m of e.longe) { m.setMatrixAt(l, e.mats[i]); m.setColorAt(l, e.cores[i]); }
                        l++;
                    }
                }
                for (const [nivel, total] of [[e.perto, p], [e.longe, l]]) for (const m of nivel) {
                    m.count = total;
                    m.visible = total > 0;
                    m.instanceMatrix.needsUpdate = true;
                    if (m.instanceColor) m.instanceColor.needsUpdate = true;
                }
            }
        }
    };
}
