/**
 * Gladiador · Aulo Vétio.
 *
 * ANDAR — quatro clipes de captura de movimento (CMU) tocam juntos e na mesma fase φ:
 *   φ = 0 no apoio do calcanhar esquerdo, φ = 0,5 no direito
 *   dφ/dt = v / passada,  passada = Σ peso·(velocidade do clipe · duração)
 *   pesos lineares entre parado (0) · calmo (1,07) · passo (1,38) · trote (3,17 m/s)
 *
 * PANO — manto (9 × 8 nós) e saia (16 × 5) são ossos soltos movidos por Verlet no mundo:
 *   x' = x + (x − x₋)·(1 − atrito) + (g + vento)·dt²
 * seguido de distâncias entre vizinhos, atração à forma de repouso e colisão com cápsulas
 * do corpo. O raio de cada par nó–cápsula nunca passa da folga que existe no repouso.
 * Cada nó também gira com a malha vizinha, para a luz acompanhar as dobras.
 *
 * ALCANCE — braços e pernas têm cinemática inversa de dois ossos por cima da captura. Com
 * comprimentos a, b e distância d até o alvo, a dobra (cotovelo ou joelho) fica a
 *   q = (a² + d² − b²) / 2d  ao longo da linha e  h = √(a² − q²)  para o lado do polo.
 * O braço colhe ou saúda. Na fase de apoio, o pé conserva uma âncora no mundo, acompanha o
 * desnível do piso e retorna à captura quando começa a levantar.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, damp, GLSL_NOISE, lerp, smoothstep, TAU } from '../../shared/gfx/core.js';
import { conjunto, repeteTextura, textura, url } from './texturas.js';

/** Trecho (s) em que a captura "parado" fica ereta e de frente; percorrido em vaivém. */
const PAUSA = [1.7, 2.7];
const CLIPES = { parado: { vel: 0, dur: 8 }, calmo: { vel: 1.0687, dur: 1.4333 }, passo: { vel: 1.3815, dur: 1.1333 }, trote: { vel: 3.1702, dur: 0.8 } };
export const RITMO = { calmo: 1.05, passo: 1.42, largo: 2, trote: 3.2 };

/* ---------------------------------------------------------------- materiais */

/** A oclusão assada vem no alfa da cor de vértice. `antes` e `depois` recebem GLSL da superfície. */
function veste(m, chave, { varia = '', cor = '', normal = '', aspereza = '', metal = '', luz = '' } = {}) {
    m.vertexColors = true;
    m.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec3 aRepouso;\nvarying vec3 vRep;\nvarying vec2 vCru;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRep = aRepouso;\nvCru = uv;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vRep;
                varying vec2 vCru;
                ${GLSL_NOISE}
                float razao(sampler2D t, vec2 p) {
                    vec3 a = texture2D(t, p).rgb, b = textureLod(t, p, 9.0).rgb;
                    return dot(a, vec3(0.33)) / max(dot(b, vec3(0.33)), 0.02);
                }
                ${varia}`)
            .replace('#include <color_fragment>', `${cor}\ndiffuseColor.rgb *= vColor.rgb;`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${aspereza}`)
            .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metal}`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
            .replace('#include <aomap_fragment>', `
                float oc = vColor.a;
                reflectedLight.indirectDiffuse *= oc;
                reflectedLight.indirectSpecular *= oc * oc;
                reflectedLight.directDiffuse *= mix(0.62, 1.0, oc);
                reflectedLight.directSpecular *= mix(0.25, 1.0, oc);
                ${luz}`);
    };
    m.customProgramCacheKey = () => `aulo-${chave}`;
    return m;
}

const liso = (nome, srgb = false) => {
    const t = textura(nome, { srgb, repete: false });
    t.flipY = false;
    return t;
};

function materiais() {
    const couro = conjunto('brown_leather');
    const linho = conjunto('rough_linen');
    const la = conjunto('wool_boucle');
    const peca = (set, r, extra) => {
        const m = new (extra.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: repeteTextura(set.map, r), normalMap: repeteTextura(set.normalMap, r), roughnessMap: repeteTextura(set.arm, r), ...extra });
        return m;
    };
    const gasto = 'float gt = gfxNoise(vRep.xy * 23.0 + vRep.z * 31.0) * 0.6 + gfxNoise(vRep.zy * 71.0 + vRep.x * 40.0) * 0.4;';
    const couroGLSL = (base, claro) => `
        ${gasto}
        float rz = clamp(razao(map, vMapUv), 0.35, 1.9);
        vec3 cb = mix(vec3(${base}), vec3(${claro}), smoothstep(0.52, 0.80, gt) * 0.65);
        diffuseColor.rgb = cb * mix(1.0, rz, 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.235, 0.16) * rz, 0.22 * (1.0 - smoothstep(0.0, 0.9, vRep.y)) * gt);`;
    const asperezaCouro = 'roughnessFactor = clamp(roughnessFactor + (gt - 0.35) * 0.24, 0.4, 0.95);';
    const M = {
        preto: veste(peca(couro, 2.2, { roughness: 0.72, side: THREE.DoubleSide }), 'preto', { cor: couroGLSL('0.030, 0.026, 0.024', '0.085, 0.066, 0.050'), aspereza: asperezaCouro }),
        vinho: veste(peca(couro, 2.6, { roughness: 0.80, side: THREE.DoubleSide }), 'ruivo', { cor: couroGLSL('0.155, 0.058, 0.022', '0.290, 0.130, 0.055'), aspereza: asperezaCouro }),
        couro: veste(peca(couro, 2.4, { roughness: 0.85, side: THREE.DoubleSide }), 'couro', { cor: couroGLSL('0.080, 0.044, 0.024', '0.175, 0.105, 0.060'), aspereza: asperezaCouro }),
        bronze: veste(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.38, side: THREE.DoubleSide, normalMap: repeteTextura(couro.normalMap, 5), normalScale: new THREE.Vector2(0.30, 0.30) }), 'bronze', {
            cor: `${gasto}
                float oxido = 1.0 - smoothstep(0.25, 0.78, vColor.a * (0.62 + 0.62 * gt));
                vec3 liga = mix(vec3(0.48, 0.29, 0.115), vec3(0.68, 0.46, 0.24), gt);
                vec3 patina = mix(vec3(0.12, 0.082, 0.044), vec3(0.088, 0.105, 0.071), smoothstep(0.28, 0.60, gt));
                diffuseColor.rgb = mix(liga, patina, oxido);`,
            aspereza: 'roughnessFactor = mix(0.30 + gt * 0.13, 0.79, oxido);',
            metal: 'metalnessFactor = mix(0.96, 0.18, oxido * oxido);'
        }),
        manto: veste(peca(la, 13, { roughness: 1, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.07, 0.09, 0.15) }), 'manto', {
            cor: `
                float bainha = 1.0 - vCru.y;
                float fio = gfxNoise(vec2(vCru.x * 420.0, 3.0));
                if (bainha > 0.972 + 0.028 * fio) discard;
                float rz = clamp(razao(map, vMapUv), 0.4, 1.7);
                float velho = gfxFbm(vCru * vec2(9.0, 7.0));
                float trama = 0.52 + 0.48 * sin(vCru.x * 630.0 + 0.7 * fio);
                float urdume = 0.54 + 0.46 * sin(vCru.y * 580.0 + 0.6 * fio);
                float tecido = mix(1.0, 0.86 + 0.20 * trama * urdume, 1.0 - smoothstep(0.15, 1.0, fwidth(vCru.x) * 100.0));
                vec3 indigo = mix(vec3(0.016, 0.027, 0.049), vec3(0.037, 0.051, 0.075), velho) * tecido;
                float barra = smoothstep(0.880, 0.883, bainha) * (1.0 - smoothstep(0.917, 0.920, bainha));
                barra = max(barra, smoothstep(0.928, 0.930, bainha) * (1.0 - smoothstep(0.936, 0.938, bainha)));
                float ponto = fract(vCru.x * 150.0 + vCru.y * 7.0);
                float linha = smoothstep(0.1, 0.35, ponto) * (1.0 - smoothstep(0.66, 0.94, ponto));
                vec3 ocre = vec3(0.195, 0.112, 0.049) * (0.82 + 0.32 * linha) * tecido;
                diffuseColor.rgb = mix(indigo, ocre, barra * 0.9) * mix(1.0, rz, 0.6);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.155, 0.105) * rz, 0.38 * smoothstep(0.80, 1.0, bainha + 0.12 * velho));`,
            aspereza: 'roughnessFactor = mix(roughnessFactor, 0.93, smoothstep(0.85, 1.0, bainha));',
            luz: `
                #if NUM_DIR_LIGHTS > 0
                    float ct = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 2.0);
                    reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * ct * 0.35 * oc;
                #endif`
        }),
        pele: veste(new THREE.MeshPhysicalMaterial({ map: liso('pele.webp', true), normalMap: liso('pele_n.webp'), normalScale: new THREE.Vector2(0.74, 0.74), roughness: 0.58, specularIntensity: 0.64, clearcoat: 0.025, clearcoatRoughness: 0.48 }), 'pele', {
            cor: `
                float poeira = 1.0 - smoothstep(0.05, 0.55, vRep.y + 0.14 * gfxNoise(vRep.xy * 30.0));
                float tom = gfxNoise(vRep.xy * 18.0 + vRep.z * 21.0);
                diffuseColor.rgb *= mix(vec3(0.94, 0.89, 0.87), vec3(1.06, 1.03, 0.99), tom);
                diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.72, 0.62), 0.55 * poeira);`,
            aspereza: 'roughnessFactor = clamp(0.58 + 0.10 * poeira - 0.13 * (tom - 0.40), 0.45, 0.74);',
            luz: `
                #if NUM_DIR_LIGHTS > 0
                    float nl = dot(normal, directLight.direction);
                    float franja = smoothstep(-0.30, 0.10, nl) * (1.0 - smoothstep(0.10, 0.55, nl));
                    reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(0.85, 0.20, 0.09) * franja * 0.07 * oc;
                #endif`
        }),
        cabelo: veste(new THREE.MeshStandardMaterial({ map: liso('fios.webp'), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.45 }), 'cabelo', {
            cor: 'diffuseColor.rgb = vec3(texture2D(map, vMapUv).r * 1.15) * vec3(1.05, 1.0, 0.94);'
        }),
        cilios: new THREE.MeshStandardMaterial({ map: liso('cilios.webp', true), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8, color: 0x18100c }),
        olhos: new THREE.MeshPhysicalMaterial({ map: liso('olho.webp', true), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, color: 0xd9cec6 })
    };
    const linhoGLSL = franja => `
        ${franja}
        float rz = clamp(razao(map, vMapUv), 0.4, 1.8);
        float mc = gfxFbm(vRep.xy * 7.0 + vRep.z * 5.0);
        diffuseColor.rgb = mix(vec3(0.098, 0.074, 0.048), vec3(0.168, 0.132, 0.090), mc) * mix(1.0, rz, 0.9);`;
    M.tunica = veste(peca(linho, 5, { roughness: 1, side: THREE.DoubleSide }), 'tunica', {
        cor: linhoGLSL(`
            float ang = atan(vRep.x, vRep.z);
            float dente = 0.022 * gfxNoise(vec2(ang * 9.0, 1.0)) + 0.017 * gfxNoise(vec2(ang * 95.0, 4.0));
            if (vRep.y < 0.618 + dente) discard;`)
    });
    M.pano = veste(peca(linho, 1.6, { roughness: 1, side: THREE.DoubleSide }), 'pano', { cor: linhoGLSL('') });
    return M;
}

/* ---------------------------------------------------------------- pano */

const G = new THREE.Vector3(0, -9.8, 0);

class Pano {
    constructor({ nome, nu, nv, anel, ossos, raiz, ancoras, capsulas, rigidez, vento, atrito }) {
        Object.assign(this, { nu, nv, anel, raiz, ancoras, rigidez, vento, atrito, capsulas });
        const n = this.n = nu * nv;
        this.osso = [];
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.osso.push(ossos.get(`${nome}_${i}_${j}`));
        this.rep = this.osso.map(o => o.position.clone());
        this.qRep = this.osso.map(o => o.quaternion.clone());
        this.p = this.rep.map(() => new THREE.Vector3());
        this.a = this.rep.map(() => new THREE.Vector3());
        this.alvo = this.rep.map(() => new THREE.Vector3());
        this.anterior = this.rep.map(() => new THREE.Vector3());
        this.liga = [];
        const id = (i, j) => j * nu + (anel ? (i + nu) % nu : i);
        const une = (a, b, k) => this.liga.push([a, b, this.rep[a].distanceTo(this.rep[b]), k]);
        for (let j = 0; j < nv; j++) {
            for (let i = 0; i < nu; i++) {
                if (anel || i < nu - 1) {
                    une(id(i, j), id(i + 1, j), 0.7);
                    if (j < nv - 1) { une(id(i, j), id(i + 1, j + 1), 0.25); une(id(i + 1, j), id(i, j + 1), 0.25); }
                }
                if (j < nv - 1) une(id(i, j), id(i, j + 1), 1);
            }
        }
        this.viz = [];
        for (let j = 0; j < nv; j++) {
            for (let i = 0; i < nu; i++) {
                this.viz.push([id(anel ? i - 1 : Math.max(0, i - 1), j), id(anel ? i + 1 : Math.min(nu - 1, i + 1), j), id(i, Math.max(0, j - 1)), id(i, Math.min(nv - 1, j + 1))]);
            }
        }
        const base = v => {
            const [a, b, c, d] = v;
            return quadro(this.rep[a], this.rep[b], this.rep[c], this.rep[d], new THREE.Quaternion()).invert();
        };
        this.qBase = this.viz.map(base);
        // folga de repouso entre cada nó e cada cápsula
        this.folga = this.rep.map(r => capsulas.map(c => Math.min(c.r, distSeg(r, c.a0, c.b0) * 0.985)));
        this.pronto = false;
        this.resto = 0;
        this.n = n;
    }

    passo(h, T, ar, interpolacao) {
        const { p, a, alvo, anterior, nu, nv, n } = this;
        const h2 = h * h;
        const f = 1 - this.atrito;
        for (let k = nu; k < n; k++) {
            const v = Math.floor(k / nu) / (nv - 1);
            _v.copy(p[k]);
            const raj = this.vento * v * (0.55 + 0.45 * Math.sin(T * 2.1 + k * 0.9) * Math.sin(T * 0.83 + (k % nu) * 0.7));
            p[k].x += (p[k].x - a[k].x) * f + ar.x * raj * h2;
            p[k].y += (p[k].y - a[k].y) * f + (G.y + ar.y * raj) * h2;
            p[k].z += (p[k].z - a[k].z) * f + ar.z * raj * h2;
            a[k].copy(_v);
            p[k].lerp(_f.lerpVectors(anterior[k], alvo[k], interpolacao), 1 - Math.exp(-this.rigidez(v) * h));
        }
        for (let k = 0; k < nu; k++) p[k].lerpVectors(anterior[k], alvo[k], interpolacao);
        for (let it = 0; it < 3; it++) {
            for (const [i, j, L, r] of this.liga) {
                const pi = p[i];
                const pj = p[j];
                const dx = pj.x - pi.x;
                const dy = pj.y - pi.y;
                const dz = pj.z - pi.z;
                const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
                const wi = i < nu ? 0 : 1;
                const wj = j < nu ? 0 : 1;
                if (!wi && !wj) continue;
                const c = (d - L) / d * r / (wi + wj);
                pi.x += dx * c * wi; pi.y += dy * c * wi; pi.z += dz * c * wi;
                pj.x -= dx * c * wj; pj.y -= dy * c * wj; pj.z -= dz * c * wj;
            }
            for (let k = nu; k < n; k++) {
                for (let c = 0; c < this.capsulas.length; c++) {
                    const cap = this.capsulas[c];
                    const r = this.folga[k][c];
                    const t = pontoSeg(p[k], cap.a, cap.b);
                    _c.lerpVectors(cap.a, cap.b, t);
                    _d.subVectors(p[k], _c);
                    const d2 = _d.lengthSq();
                    if (d2 < r * r && d2 > 1e-10) p[k].addScaledVector(_d, r / Math.sqrt(d2) - 1);
                }
            }
        }
    }

    atualiza(dt, T, ar) {
        const k0 = this.ancoras;
        for (let k = 0; k < this.n; k++) {
            const v = Math.floor(k / this.nu) / (this.nv - 1);
            this.anterior[k].copy(this.alvo[k]);
            k0(this.rep[k], v, this.alvo[k]);
        }
        if (!this.pronto || this.p[0].distanceToSquared(this.alvo[0]) > 1) {
            for (let k = 0; k < this.n; k++) {
                this.p[k].copy(this.alvo[k]);
                this.a[k].copy(this.alvo[k]);
                this.anterior[k].copy(this.alvo[k]);
            }
            this.pronto = true;
            this.resto = 0;
        }
        const h = 1 / 90;
        this.resto = Math.min(this.resto + dt, h * 5);
        while (this.resto >= h) {
            this.resto -= h;
            this.passo(h, T - this.resto, ar, clamp(1 - this.resto / Math.max(h, dt)));
        }
        for (let k = 0; k < this.nu; k++) this.p[k].copy(this.alvo[k]);
        _inv.copy(this.raiz.matrixWorld).invert();
        _qi.setFromRotationMatrix(_inv);
        for (let k = 0; k < this.n; k++) {
            const o = this.osso[k];
            o.position.copy(this.p[k]).applyMatrix4(_inv);
            const [a, b, c, d] = this.viz[k];
            quadro(this.p[a], this.p[b], this.p[c], this.p[d], _q);
            o.quaternion.copy(_qi).multiply(_q).multiply(this.qBase[k]).multiply(this.qRep[k]);
        }
    }
}

const _v = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _e = new THREE.Vector3();
const _f = new THREE.Vector3();
const _g = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();

/** Orientação da malha num nó: eixo u entre os vizinhos laterais, eixo v entre os verticais. */
function quadro(a, b, c, d, q) {
    _e.subVectors(b, a).normalize();
    _f.subVectors(d, c);
    _g.crossVectors(_e, _f).normalize();
    _f.crossVectors(_g, _e);
    return q.setFromRotationMatrix(_m.makeBasis(_e, _f, _g));
}

function pontoSeg(p, a, b) {
    const x = b.x - a.x;
    const y = b.y - a.y;
    const z = b.z - a.z;
    return clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / (x * x + y * y + z * z || 1));
}
const distSeg = (p, a, b) => new THREE.Vector3().lerpVectors(a, b, pontoSeg(p, a, b)).distanceTo(p);

/** Esqueleto e malhas em repouso, em metros: o elenco da arena nasce daqui. */
function moldeDe(corpo, quadril, materiais) {
    const lista = [];
    quadril.traverse(o => { if (o.isBone) lista.push(o); });
    const malhas = {};
    corpo.traverse(o => {
        if (!o.isSkinnedMesh || !['pele', 'olhos', 'cilios', 'cabelo'].includes(o.name)) return;
        const a = o.geometry.attributes;
        const g = new THREE.BufferGeometry();
        const n = a.position.count;
        const nor = new Float32Array(n * 3);
        const cor = new Float32Array(n * 4);
        const jun = new Uint8Array(n * 4);
        const pes = new Float32Array(n * 4);
        const m = new THREE.Matrix3().getNormalMatrix(new THREE.Matrix4().multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]));
        const mapa = o.skeleton.bones.map(b => Math.max(0, lista.indexOf(b)));
        for (let i = 0; i < n; i++) {
            _v.fromBufferAttribute(a.normal, i).applyMatrix3(m).normalize().toArray(nor, i * 3);
            for (let k = 0; k < 4; k++) {
                cor[i * 4 + k] = a.color ? a.color.getComponent(i, k) : 1;
                jun[i * 4 + k] = mapa[a.skinIndex.getComponent(i, k)];
                pes[i * 4 + k] = a.skinWeight.getComponent(i, k);
            }
        }
        g.setAttribute('position', new THREE.BufferAttribute(a.aRepouso.array, 3));
        g.setAttribute('aRepouso', a.aRepouso);
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('uv', a.uv);
        g.setAttribute('color', new THREE.BufferAttribute(cor, 4));
        g.setAttribute('skinIndex', new THREE.BufferAttribute(jun, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(pes, 4));
        g.setIndex(o.geometry.index);
        malhas[o.name] = g;
    });
    return {
        malhas,
        materiais,
        raiz: quadril.parent.matrixWorld.clone(),
        ossos: lista.map(o => ({ nome: o.name, pai: lista.indexOf(o.parent), pos: o.position.clone(), quat: o.quaternion.clone(), esc: o.scale.clone() }))
    };
}

/* ---------------------------------------------------------------- personagem */

export async function criaAulo(stage) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const caminho = url('aulo.glb');
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 25000);
    let dados;
    try {
        const resposta = await fetch(caminho, { signal: controle.signal });
        if (!resposta.ok) throw new Error(`Aulo indisponível (${resposta.status})`);
        dados = await resposta.arrayBuffer();
    } finally {
        clearTimeout(limite);
    }
    const gltf = await loader.parseAsync(dados, new URL('.', caminho).href);
    const corpo = gltf.scene;
    const objeto = new THREE.Group();
    objeto.add(corpo);
    stage.scene.add(objeto);
    corpo.updateMatrixWorld(true);

    const ossos = new Map();
    corpo.traverse(o => { if (o.isBone) ossos.set(o.name, o); });
    const repouso = [...ossos.values()].map(o => [o, o.position.clone(), o.quaternion.clone()]);
    const M = materiais();
    corpo.traverse(o => {
        if (!o.isSkinnedMesh) return;
        const nome = [o.name, o.parent?.name, o.material?.name?.replace(/^x_/, '')].find(k => M[k]);
        // posição em repouso, em metros: serve de coordenada para sujeira, franja e desgaste
        const p = o.geometry.attributes.position;
        const rep = new Float32Array(p.count * 3);
        _m.multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]);
        for (let i = 0; i < p.count; i++) _v.fromBufferAttribute(p, i).applyMatrix4(_m).toArray(rep, i * 3);
        o.geometry.setAttribute('aRepouso', new THREE.BufferAttribute(rep, 3));
        o.material = M[nome] || o.material;
        o.castShadow = nome !== 'cilios' && nome !== 'olhos' && !(nome === 'cabelo' && stage.tier === 'low');
        o.receiveShadow = true;
        o.frustumCulled = false;
        o.name = nome;
    });

    const mixer = new THREE.AnimationMixer(corpo);
    const acoes = {};
    for (const c of gltf.animations) {
        const a = mixer.clipAction(c);
        a.play();
        a.setEffectiveWeight(0);
        acoes[c.name] = a;
    }
    const pose = (nome, t) => {
        for (const [k, a] of Object.entries(acoes)) a.setEffectiveWeight(k === nome ? 1 : 0);
        acoes[nome].time = t;
        mixer.update(0);
        corpo.updateMatrixWorld(true);
    };
    // fase de cada clipe em que o calcanhar esquerdo toca o chão: pé mais à frente do quadril
    const defasa = {};
    for (const nome of ['calmo', 'passo', 'trote']) {
        let melhor = -1e9;
        for (let i = 0; i < 40; i++) {
            pose(nome, i / 40 * acoes[nome].getClip().duration);
            const z = ossos.get('LeftFoot').getWorldPosition(_v).z - ossos.get('RightFoot').getWorldPosition(_c).z;
            if (z > melhor) { melhor = z; defasa[nome] = i / 40; }
        }
    }

    const quadril = ossos.get('Hips');
    const armadura = ossos.get('M_0_0').parent;
    for (const a of Object.values(acoes)) a.setEffectiveWeight(0);
    mixer.stopAllAction();
    // Skeleton.pose() não serve: na malha comprimida a matriz inversa inclui a escala da quantização
    for (const [o, t, q] of repouso) { o.position.copy(t); o.quaternion.copy(q); }
    corpo.updateMatrixWorld(true);
    const molde = moldeDe(corpo, quadril, M);
    // matriz que leva um ponto do repouso à pose atual, por osso
    const doRepouso = new Map();
    for (const nome of ['Spine1', 'Spine', 'LowerBack', 'Hips']) {
        const o = ossos.get(nome);
        doRepouso.set(nome, { o, inv: o.matrixWorld.clone().invert().multiply(armadura.matrixWorld), m: new THREE.Matrix4() });
    }
    // pé plantado: tornozelo e sola como no repouso, com o bico virado para a frente
    const plantado = {};
    for (const nome of ['Left', 'Right']) {
        const o = ossos.get(`${nome}Foot`);
        const alto = o.getWorldPosition(new THREE.Vector3());
        const bico = ossos.get(`${nome}ToeBase`).getWorldPosition(new THREE.Vector3()).sub(alto);
        const q = o.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(bico.x, bico.z)));
        plantado[nome] = { alto: alto.y, q };
    }
    const local = nome => armadura.worldToLocal(ossos.get(nome).getWorldPosition(new THREE.Vector3()));
    const cap = (a, b, r, da = [0, 0, 0], db = da) => ({ na: a, nb: b, r, da: new THREE.Vector3(...da), db: new THREE.Vector3(...db), a0: local(a).add(new THREE.Vector3(...da)), b0: local(b).add(new THREE.Vector3(...db)), a: new THREE.Vector3(), b: new THREE.Vector3() });
    const capsulas = {
        torso: [cap('LowerBack', 'Spine1', 0.175, [0.07, 0, 0], [0.07, 0.18, 0]), cap('LowerBack', 'Spine1', 0.175, [-0.07, 0, 0], [-0.07, 0.18, 0])],
        pernas: [cap('LeftUpLeg', 'LeftLeg', 0.165, [0, 0.03, 0]), cap('RightUpLeg', 'RightLeg', 0.165, [0, 0.03, 0]), cap('LeftLeg', 'LeftFoot', 0.10), cap('RightLeg', 'RightFoot', 0.10)],
        bracos: [cap('RightArm', 'RightForeArm', 0.085), cap('RightForeArm', 'RightHand', 0.075), cap('LeftArm', 'LeftForeArm', 0.085), cap('LeftForeArm', 'LeftHand', 0.075)]
    };
    const todas = Object.values(capsulas).flat();
    const _t1 = new THREE.Vector3();
    const _t2 = new THREE.Vector3();
    const _t3 = new THREE.Vector3();
    const ancora = (a, b, corte) => (rep, v, out) => {
        const w = smoothstep(corte, 1, v);
        _t1.copy(rep).applyMatrix4(doRepouso.get(a).m);
        _t2.copy(rep).applyMatrix4(doRepouso.get(b).m);
        out.lerpVectors(_t1, _t2, w);
    };
    const manto = new Pano({
        nome: 'M', nu: 9, nv: 8, ossos, raiz: armadura, ancoras: ancora('Spine1', 'Hips', 0.15), vento: 5.2, atrito: 0.022,
        capsulas: [...capsulas.torso, ...capsulas.pernas, ...capsulas.bracos], rigidez: v => lerp(16, 1.0, Math.min(1, v * 1.5))
    });
    const saia = new Pano({
        nome: 'S', nu: 16, nv: 5, anel: true, ossos, raiz: armadura, ancoras: ancora('LowerBack', 'Hips', 0), vento: 1.6, atrito: 0.05,
        capsulas: capsulas.pernas.slice(0, 2), rigidez: v => lerp(30, 5, v)
    });
    for (const a of Object.values(acoes)) { a.reset().play(); a.setEffectiveWeight(0); }

    const estado = { fase: 0, vel: 0, peso: { parado: 1, calmo: 0, passo: 0, trote: 0 }, olhar: new THREE.Vector3(), olharK: 0, giroY: 0, giroX: 0, t: 0 };
    const cabeca = ossos.get('Head');
    const pescoco = ossos.get('Neck1') || ossos.get('Neck');
    const tronco = ossos.get('Spine');
    const eY = new THREE.Vector3(0, 1, 0);
    const eX = new THREE.Vector3(1, 0, 0);
    const qw = new THREE.Quaternion();
    const qp = new THREE.Quaternion();
    const qi = new THREE.Quaternion();
    const pende = (de, ate) => {
        de.getWorldPosition(_t1);
        ate.getWorldPosition(_t3).sub(_t1);
        return Math.atan2(_t3.x * Math.sin(objeto.rotation.y) + _t3.z * Math.cos(objeto.rotation.y), _t3.y);
    };
    const giraMundo = (o, eixo, ang) => {
        if (Math.abs(ang) < 1e-5) return;
        o.parent.getWorldQuaternion(qp);
        qw.setFromAxisAngle(eixo, ang);
        o.quaternion.premultiply(qi.copy(qp).invert().multiply(qw).multiply(qp));
        o.updateMatrixWorld(true);
    };
    /* ---- cinemática inversa */
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    const giraQ = (o, q) => {
        o.parent.getWorldQuaternion(qp);
        o.quaternion.premultiply(qa.copy(qp).invert().multiply(q).multiply(qp));
        o.updateMatrixWorld(true);
    };
    const kS = new THREE.Vector3();
    const kE = new THREE.Vector3();
    const kW = new THREE.Vector3();
    const kD = new THREE.Vector3();
    const kP = new THREE.Vector3();
    const kN = new THREE.Vector3();
    /** Leva a ponta oc ao alvo dobrando em ob, com a dobra apontada para o polo. */
    function dobra(oa, ob, oc, alvo, polo) {
        oa.getWorldPosition(kS);
        ob.getWorldPosition(kE);
        oc.getWorldPosition(kW);
        const a = kS.distanceTo(kE);
        const b = kE.distanceTo(kW);
        kD.subVectors(alvo, kS);
        const d = clamp(kD.length(), Math.abs(a - b) + 0.01, (a + b) * 0.992);
        kD.normalize();
        const q = (a * a + d * d - b * b) / (2 * d);
        const h = Math.sqrt(Math.max(0, a * a - q * q));
        kP.copy(polo).addScaledVector(kD, -polo.dot(kD)).normalize();
        kN.copy(kS).addScaledVector(kD, q).addScaledVector(kP, h);
        giraQ(oa, qb.setFromUnitVectors(kE.sub(kS).normalize(), kP.copy(kN).sub(kS).normalize()));
        ob.getWorldPosition(kE);
        oc.getWorldPosition(kW);
        kP.copy(kS).addScaledVector(kD, d).sub(kE).normalize();
        giraQ(ob, qb.setFromUnitVectors(kW.sub(kE).normalize(), kP));
    }
    const membro = (nome, sigla, s) => ({
        s, braco: ossos.get(`${nome}Arm`), ante: ossos.get(`${nome}ForeArm`), mao: ossos.get(`${nome}Hand`), dedos: ossos.get(`${nome}FingerBase`), polegar: ossos.get(`${sigla}Thumb`),
        coxa: ossos.get(`${nome}UpLeg`), perna: ossos.get(`${nome}Leg`), pe: ossos.get(`${nome}Foot`), bico: ossos.get(`${nome}ToeBase`), plantado: plantado[nome],
        peso: 0, alvo: 0, pisa: 0, palma: new THREE.Vector3(), apoio: new THREE.Vector3(), apoiado: false, rumoApoio: 0
    });
    const esq = membro('Left', 'L', 1);
    const dir = membro('Right', 'R', -1);
    const frente = new THREE.Vector3();
    const esquerda = new THREE.Vector3();
    const alvoM = new THREE.Vector3();
    const polo = new THREE.Vector3();
    const dDedo = new THREE.Vector3();
    const dPalma = new THREE.Vector3();
    const bx = new THREE.Vector3();
    const by = new THREE.Vector3();
    const bz = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    const q2 = new THREE.Quaternion();
    /** Base da mão: z nos dedos, y nas costas da mão. */
    const baseMao = (dedo, costas, q) => {
        bz.copy(dedo).normalize();
        bx.crossVectors(costas, bz).normalize();
        by.crossVectors(bz, bx);
        return q.setFromRotationMatrix(_m.makeBasis(bx, by, bz));
    };
    const gesto = { tipo: 'colhe', altura: 1, nivel: 1, t: 0 };
    let chaoEm = null;
    let bacia = 0;
    let rAntes = null;
    let giroV = 0;
    function braco(L, dt, vel) {
        L.peso = damp(L.peso, L.alvo, 3.4, dt);
        if (L.peso < 0.004) return;
        const w = L.peso * L.peso * (3 - 2 * L.peso);
        const T = estado.t;
        L.braco.getWorldPosition(kS);
        L.mao.getWorldPosition(kW);
        if (gesto.tipo === 'colhe') {
            // a mão corre rente ao topo das plantas, sobe e desce com elas e balança de leve no passo
            const onda = 0.018 * Math.sin(T * 5.3) + 0.012 * Math.sin(T * 8.9 + 1);
            const vaivem = 0.05 * Math.sin((estado.fase + (L.s > 0 ? 0.5 : 0)) * TAU) * Math.min(1, vel);
            alvoM.copy(kS).addScaledVector(esquerda, L.s * 0.36).addScaledVector(frente, 0.10 + vaivem);
            alvoM.y = objeto.position.y + clamp(gesto.nivel + 0.03, 0.96, 1.16) + onda;
            polo.set(0, -0.35, 0).addScaledVector(frente, -0.9).addScaledVector(esquerda, L.s * 0.35);
            dDedo.copy(frente).multiplyScalar(0.66).addScaledVector(esquerda, L.s * 0.62);
            dDedo.y = -0.30 + 0.10 * Math.sin(T * 5.3 + 0.8);
            dPalma.set(0, 1, 0).addScaledVector(esquerda, L.s * 0.18 + 0.1 * Math.sin(T * 3.1));
        } else {
            // O cotovelo abre na subida; o pulso só acena depois que a palma passa do rosto.
            const sobe = smoothstep(0.04, 0.63, gesto.t);
            const aceno = Math.sin((gesto.t - 0.52) * 6.2) * smoothstep(0.48, 0.76, gesto.t);
            alvoM.copy(kS).addScaledVector(esquerda, L.s * (0.23 + (1 - sobe) * 0.23 + 0.048 * aceno)).addScaledVector(frente, 0.15 + (1 - sobe) * 0.07);
            alvoM.y += 0.36 + 0.13 * sobe;
            polo.copy(esquerda).multiplyScalar(L.s).addScaledVector(frente, 0.20).addScaledVector(eY, -0.18 * (1 - sobe));
            dDedo.set(0, 1, 0).addScaledVector(esquerda, L.s * (0.13 + 0.21 * aceno));
            dPalma.copy(frente).negate();
        }
        alvoM.lerpVectors(kW, alvoM, w);
        dobra(L.braco, L.ante, L.mao, alvoM, polo);
        // orientação atual da mão, medida pelos dedos e pelo polegar
        L.mao.getWorldPosition(kW);
        L.dedos.getWorldPosition(kE).sub(kW);
        L.polegar.getWorldPosition(kS).sub(kW);
        kN.crossVectors(kE, kS).multiplyScalar(-L.s);
        if (kN.lengthSq() > 1e-9) {
            baseMao(kE, kN, q1);
            baseMao(dDedo, dPalma, q2);
            q2.multiply(q1.invert());
            q1.identity().slerp(q2, w);
            giraQ(L.mao, q1);
        }
        L.dedos.getWorldPosition(L.palma);
    }
    /**
     * Abertura do pé: a captura parada larga o esquerdo a mais de 45°. O ângulo entre o bico e o rumo
     * do corpo fica entre −2° e 11° para fora; a perna gira junto no eixo quadril–tornozelo.
     */
    function endireita(L) {
        L.pe.getWorldPosition(kW);
        L.bico.getWorldPosition(kE).sub(kW);
        const plano = Math.hypot(kE.x, kE.z) / (kE.length() || 1);
        const fora = L.s * Math.atan2(kE.x * esquerda.x + kE.z * esquerda.z, kE.x * frente.x + kE.z * frente.z);
        const c = L.s * (clamp(fora, -0.03, 0.19) - fora) * smoothstep(0.45, 0.8, plano);
        L.pe.getWorldQuaternion(q2);
        if (Math.abs(c) > 0.004) {
            L.coxa.getWorldPosition(kS);
            giraMundo(L.coxa, kD.subVectors(kS, kW).normalize(), c * 0.85);
            q2.premultiply(q1.setFromAxisAngle(eY, c));
        }
        // parado, a sola inteira encosta no chão
        const reto = estado.peso.parado;
        if (reto > 0.01) {
            q1.setFromAxisAngle(eY, objeto.rotation.y + L.s * 0.15).multiply(L.plantado.q);
            q2.slerp(q1, reto);
        }
        return q2;
    }
    function assenta(L, dt) {
        L.pe.getWorldPosition(kW);
        L.pisa = damp(L.pisa, clamp(chaoEm(kW.x, kW.z) - objeto.position.y, -0.16, 0.16), 14, dt);
        return L.pisa;
    }

    function fixaApoio(L, v) {
        const fase = (estado.fase + (L.s > 0 ? 0 : 0.5)) % 1;
        const solta = lerp(0.49, 0.33, estado.peso.trote);
        if (fase >= solta || v <= 0.1) { L.apoiado = false; return; }
        if (!L.apoiado) {
            L.apoiado = true;
            L.apoio.copy(alvoM);
            L.apoio.y = chaoEm(alvoM.x, alvoM.z) + L.plantado.alto;
            L.rumoApoio = objeto.rotation.y;
        }
        // A planta do pé fica onde tocou. O apoio cede se a captura ou a curva exceder o alcance.
        const giro = Math.atan2(Math.sin(L.rumoApoio - objeto.rotation.y), Math.cos(L.rumoApoio - objeto.rotation.y));
        const folga = Math.hypot(L.apoio.x - alvoM.x, L.apoio.z - alvoM.z);
        const peso = smoothstep(0, 0.075, fase) * (1 - smoothstep(solta - 0.16, solta, fase))
            * smoothstep(0.1, 0.45, v) * (1 - smoothstep(0.10, 0.26, folga)) * (1 - smoothstep(0.26, 0.8, Math.abs(giro)));
        alvoM.lerp(L.apoio, peso);
        q2.premultiply(q1.setFromAxisAngle(eY, giro * peso));
    }

    const NOS = [['parado', 0], ['calmo', CLIPES.calmo.vel], ['passo', CLIPES.passo.vel], ['trote', CLIPES.trote.vel]];

    return {
        objeto,
        estado,
        ossos,
        malhas: corpo,
        molde,
        /** Chamado no apoio de cada pé: fn('Left' | 'Right', velocidade). */
        aoPisar: null,
        /** Altura do chão em (x, z), para assentar cada pé. */
        set chao(fn) { chaoEm = fn; },
        /** lado: 1 mão esquerda, −1 direita, 0 recolhe. `altura` é o topo das plantas acima do chão. */
        estende(lado, altura = 1) {
            if (lado) gesto.tipo = 'colhe';
            gesto.altura = altura;
            esq.alvo = lado > 0 ? 1 : 0;
            dir.alvo = lado < 0 ? 1 : 0;
        },
        /** Braço esquerdo ao alto, para o público: o direito fica sob o manto. */
        sauda(v) {
            if (v && (gesto.tipo !== 'sauda' || esq.alvo === 0)) { gesto.tipo = 'sauda'; gesto.t = 0; }
            dir.alvo = 0;
            esq.alvo = v ? 1 : 0;
        },
        /** Mão que está nas plantas: ponto do mundo, peso 0–1 e lado. */
        mao() { const L = esq.peso > dir.peso ? esq : dir; return { ponto: L.palma, peso: gesto.tipo === 'colhe' ? L.peso : 0, lado: L.s }; },
        /** Ponto do mundo que ele acompanha com a cabeça, ou null. */
        olha(p) { estado.olharK = p ? 1 : 0; if (p) estado.olhar.copy(p); },
        cabeca: v => cabeca.getWorldPosition(v),
        reinicia() {
            manto.pronto = saia.pronto = false;
            bacia = giroV = 0;
            rAntes = null;
            estado.fase = estado.vel = estado.olharK = estado.giroY = estado.giroX = 0;
            gesto.t = 0;
            gesto.altura = gesto.nivel = 1;
            for (const L of [esq, dir]) { L.pisa = L.peso = L.alvo = 0; L.apoiado = false; }
        },
        atualiza(dt, vel, ar) {
            estado.t += dt;
            gesto.t += dt;
            gesto.nivel = damp(gesto.nivel, gesto.altura, 8, dt);
            const dr = rAntes === null ? 0 : Math.atan2(Math.sin(objeto.rotation.y - rAntes), Math.cos(objeto.rotation.y - rAntes));
            rAntes = objeto.rotation.y;
            if (dt > 0) giroV = damp(giroV, clamp(dr / dt, -3.8, 3.8), 7, dt);
            // Ao virar sem sair do lugar, os pés dão passos curtos em torno do quadril.
            const cadencia = Math.max(vel, Math.abs(giroV) * 0.28);
            estado.vel = damp(estado.vel, cadencia, 8.5, dt);
            const v = estado.vel < 0.02 ? 0 : estado.vel;
            let i = 1;
            while (i < NOS.length - 1 && NOS[i][1] < v) i++;
            const t = clamp((v - NOS[i - 1][1]) / (NOS[i][1] - NOS[i - 1][1]));
            for (const k of Object.keys(estado.peso)) estado.peso[k] = 0;
            estado.peso[NOS[i - 1][0]] = 1 - t;
            estado.peso[NOS[i][0]] = t;
            // a mistura parado→calmo encurta a passada sem arrastar os pés
            let passada = 0;
            let soma = 0;
            for (const k of ['calmo', 'passo', 'trote']) { passada += estado.peso[k] * CLIPES[k].vel * CLIPES[k].dur; soma += estado.peso[k]; }
            passada = soma > 0 ? passada / soma * lerp(0.45, 1, smoothstep(0, 1, soma)) : 1;
            const antes = estado.fase;
            if (cadencia > 0.02) estado.fase = (estado.fase + dt * cadencia / passada) % 1;
            if (dt > 0 && v > 0.15) {
                if (estado.fase < antes) this.aoPisar?.('Left', v);
                if (antes < 0.5 && estado.fase >= 0.5) this.aoPisar?.('Right', v);
            }
            for (const [k, a] of Object.entries(acoes)) {
                const D = a.getClip().duration;
                a.setEffectiveWeight(estado.peso[k]);
                a.time = k === 'parado' ? PAUSA[0] + (PAUSA[1] - PAUSA[0]) * (0.5 - 0.5 * Math.cos(estado.t * 0.55)) : ((estado.fase + defasa[k]) % 1) * D;
            }
            mixer.update(0);
            corpo.position.y = 0;
            objeto.updateMatrixWorld(true);

            // cabeça: 35 % no pescoço, o resto na cabeça; limite de 62° para os lados e 24° na vertical
            cabeca.getWorldPosition(_t1);
            let gy = 0;
            let gx = 0;
            if (estado.olharK) {
                _t2.subVectors(estado.olhar, _t1);
                const ry = Math.atan2(_t2.x, _t2.z) - objeto.rotation.y;
                const y = Math.atan2(Math.sin(ry), Math.cos(ry));
                if (Math.abs(y) < 1.9) {
                    gy = clamp(y, -1.08, 1.08);
                    gx = clamp(-Math.atan2(_t2.y, Math.hypot(_t2.x, _t2.z)), -0.42, 0.42);
                }
            }
            estado.giroY = damp(estado.giroY, gy, 2.6, dt);
            estado.giroX = damp(estado.giroX, gx, 2.6, dt);
            const lado = eX.set(Math.cos(objeto.rotation.y + estado.giroY), 0, -Math.sin(objeto.rotation.y + estado.giroY));
            // a captura "parado" pende para a frente: mede a inclinação θ = atan2(frente, alto) de quadril→pescoço
            // e pescoço→cabeça e devolve o que passa de 4° e 12°, na medida do peso desse clipe
            const reto = estado.peso.parado;
            _t2.set(Math.cos(objeto.rotation.y), 0, -Math.sin(objeto.rotation.y));
            if (reto > 0.01) {
                giraMundo(tronco, _t2, -Math.max(0, pende(quadril, pescoco) - 0.07) * 1.25 * reto);
                giraMundo(pescoco, _t2, -Math.max(0, pende(pescoco, cabeca) - 0.21) * reto);
            }
            giraMundo(pescoco, eY, estado.giroY * 0.35);
            giraMundo(cabeca, eY, estado.giroY * 0.65);
            giraMundo(cabeca, lado, estado.giroX * 0.8 - 0.20 + 0.015 * Math.sin(estado.t * 0.7));

            // corpo: cai para dentro da curva, baixa um ombro para alcançar a planta e assenta os pés
            frente.set(Math.sin(objeto.rotation.y), 0, Math.cos(objeto.rotation.y));
            esquerda.set(frente.z, 0, -frente.x);
            const colhe = gesto.tipo === 'colhe' ? esq.peso - dir.peso : 0;
            const inclina = clamp(giroV * v * 0.045, -0.12, 0.12) + colhe * 0.07;
            if (Math.abs(inclina) > 0.002) giraMundo(tronco, frente, -inclina);
            if (chaoEm) {
                const e = assenta(esq, dt);
                const d = assenta(dir, dt);
                bacia = damp(bacia, Math.min(0, e, d), 12, dt);
                corpo.position.y = bacia;
                corpo.updateMatrixWorld(true);
                for (const L of [esq, dir]) {
                    endireita(L);
                    L.pe.getWorldPosition(alvoM);
                    alvoM.y = lerp(alvoM.y + L.pisa - bacia, objeto.position.y + L.pisa + L.plantado.alto, estado.peso.parado);
                    fixaApoio(L, v);
                    // o joelho aponta para onde aponta o bico do pé
                    polo.copy(frente).addScaledVector(esquerda, L.s * 0.14);
                    dobra(L.coxa, L.perna, L.pe, alvoM, polo);
                    L.pe.parent.getWorldQuaternion(qp);
                    L.pe.quaternion.copy(qp.invert().multiply(q2));
                    L.pe.updateMatrixWorld(true);
                }
            }
            braco(esq, dt, v);
            braco(dir, dt, v);

            for (const r of doRepouso.values()) r.m.multiplyMatrices(r.o.matrixWorld, r.inv);
            armadura.getWorldQuaternion(qp);
            for (const c of todas) {
                ossos.get(c.na).getWorldPosition(c.a).add(_t1.copy(c.da).applyQuaternion(qp));
                ossos.get(c.nb).getWorldPosition(c.b).add(_t1.copy(c.db).applyQuaternion(qp));
            }
            manto.atualiza(dt, estado.t, ar);
            saia.atualiza(dt, estado.t, ar);
        }
    };
}
