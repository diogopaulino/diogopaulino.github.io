/**
 * Via Cássia · Aulo Vétio.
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
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, damp, GLSL_NOISE, lerp, smoothstep } from '../../shared/gfx/core.js';
import { conjunto, textura, url } from './texturas.js';

/** Trecho (s) em que a captura "parado" fica ereta e de frente; percorrido em vaivém. */
const PAUSA = [1.7, 2.7];
const CLIPES = { parado: { vel: 0, dur: 8 }, calmo: { vel: 1.0687, dur: 1.4333 }, passo: { vel: 1.3815, dur: 1.1333 }, trote: { vel: 3.1702, dur: 0.8 } };
export const RITMO = { calmo: 1.05, passo: 1.42, trote: 3.2 };

/* ---------------------------------------------------------------- materiais */

/** A oclusão assada vem no alfa da cor de vértice. `antes` e `depois` recebem GLSL da superfície. */
function veste(m, chave, { varia = '', cor = '', normal = '', luz = '' } = {}) {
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

function repetida(t, r) {
    const c = t.clone();
    c.repeat.set(r, r);
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    if (t.image) c.needsUpdate = true;
    else {
        c.version = 0;
        const espera = setInterval(() => { if (t.image) { clearInterval(espera); c.needsUpdate = true; } }, 50);
    }
    return c;
}

function materiais() {
    const couro = conjunto('brown_leather');
    const linho = conjunto('rough_linen');
    const la = conjunto('wool_boucle');
    const peca = (set, r, extra) => {
        const m = new (extra.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: repetida(set.map, r), normalMap: repetida(set.normalMap, r), roughnessMap: repetida(set.arm, r), ...extra });
        return m;
    };
    const gasto = 'float gt = gfxNoise(vRep.xy * 23.0 + vRep.z * 31.0) * 0.6 + gfxNoise(vRep.zy * 71.0 + vRep.x * 40.0) * 0.4;';
    const couroGLSL = (base, claro) => `
        ${gasto}
        float rz = clamp(razao(map, vMapUv), 0.35, 1.9);
        vec3 cb = mix(vec3(${base}), vec3(${claro}), smoothstep(0.52, 0.80, gt) * 0.65);
        diffuseColor.rgb = cb * mix(1.0, rz, 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.235, 0.16) * rz, 0.22 * smoothstep(0.9, 0.0, vRep.y) * gt);`;
    const M = {
        preto: veste(peca(couro, 2.2, { roughness: 0.72, side: THREE.DoubleSide }), 'preto', { cor: couroGLSL('0.030, 0.026, 0.024', '0.085, 0.066, 0.050') }),
        vinho: veste(peca(couro, 2.6, { roughness: 0.80, side: THREE.DoubleSide }), 'ruivo', { cor: couroGLSL('0.155, 0.058, 0.022', '0.290, 0.130, 0.055') }),
        couro: veste(peca(couro, 2.4, { roughness: 0.85, side: THREE.DoubleSide }), 'couro', { cor: couroGLSL('0.080, 0.044, 0.024', '0.175, 0.105, 0.060') }),
        bronze: veste(new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.36, side: THREE.DoubleSide, normalMap: repetida(couro.normalMap, 5) }), 'bronze', {
            cor: `${gasto}
                vec3 br = mix(vec3(0.55, 0.335, 0.125), vec3(0.72, 0.50, 0.235), gt);
                diffuseColor.rgb = mix(vec3(0.115, 0.105, 0.062), br, smoothstep(0.22, 0.72, vColor.a * (0.65 + 0.6 * gt)));`
        }),
        manto: veste(peca(la, 13, { roughness: 1, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.07, 0.09, 0.15) }), 'manto', {
            cor: `
                float bainha = 1.0 - vCru.y;
                float fio = gfxNoise(vec2(vCru.x * 420.0, 3.0));
                if (bainha > 0.972 + 0.028 * fio) discard;
                float rz = clamp(razao(map, vMapUv), 0.4, 1.7);
                float velho = gfxFbm(vCru * vec2(9.0, 7.0));
                vec3 indigo = mix(vec3(0.0095, 0.0175, 0.041), vec3(0.022, 0.036, 0.068), velho);
                float barra = smoothstep(0.880, 0.883, bainha) * (1.0 - smoothstep(0.917, 0.920, bainha));
                barra = max(barra, smoothstep(0.928, 0.930, bainha) * (1.0 - smoothstep(0.936, 0.938, bainha)));
                vec3 ocre = vec3(0.215, 0.115, 0.028) * (0.75 + 0.4 * step(0.5, fract(vCru.x * 150.0)));
                diffuseColor.rgb = mix(indigo, ocre, barra * 0.9) * mix(1.0, rz, 0.6);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.155, 0.105) * rz, 0.38 * smoothstep(0.80, 1.0, bainha + 0.12 * velho));`,
            luz: `
                #if NUM_DIR_LIGHTS > 0
                    float ct = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 2.0);
                    reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * ct * 0.35 * oc;
                #endif`
        }),
        pele: veste(new THREE.MeshPhysicalMaterial({ map: liso('pele.webp', true), normalMap: liso('pele_n.webp'), roughness: 0.56, specularIntensity: 0.75, clearcoat: 0.10, clearcoatRoughness: 0.42 }), 'pele', {
            cor: 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.72, 0.62), 0.55 * smoothstep(0.55, 0.05, vRep.y + 0.14 * gfxNoise(vRep.xy * 30.0)));',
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

    passo(h, T, ar) {
        const { p, a, alvo, nu, nv, n } = this;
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
            p[k].lerp(alvo[k], 1 - Math.exp(-this.rigidez(v) * h));
        }
        for (let k = 0; k < nu; k++) p[k].copy(alvo[k]);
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
                    const l = _d.length();
                    if (l < r && l > 1e-5) p[k].addScaledVector(_d, (r - l) / l);
                }
            }
        }
    }

    atualiza(dt, T, ar) {
        const k0 = this.ancoras;
        for (let k = 0; k < this.n; k++) {
            const v = Math.floor(k / this.nu) / (this.nv - 1);
            k0(this.rep[k], v, this.alvo[k]);
        }
        if (!this.pronto || dt <= 0 || this.p[this.n - 1].distanceToSquared(this.alvo[this.n - 1]) > 9) {
            if (dt > 0 || !this.pronto) for (let k = 0; k < this.n; k++) { this.p[k].copy(this.alvo[k]); this.a[k].copy(this.alvo[k]); }
            this.pronto = true;
        }
        const h = 1 / 90;
        this.resto = Math.min(this.resto + dt, h * 5);
        while (this.resto >= h) {
            this.passo(h, T, ar);
            this.resto -= h;
        }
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

/* ---------------------------------------------------------------- personagem */

export async function criaAulo(stage) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url('aulo.glb'));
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
    // matriz que leva um ponto do repouso à pose atual, por osso
    const doRepouso = new Map();
    for (const nome of ['Spine1', 'Spine', 'LowerBack', 'Hips']) {
        const o = ossos.get(nome);
        doRepouso.set(nome, { o, inv: o.matrixWorld.clone().invert().multiply(armadura.matrixWorld), m: new THREE.Matrix4() });
    }
    const local = nome => armadura.worldToLocal(ossos.get(nome).getWorldPosition(new THREE.Vector3()));
    const cap = (a, b, r, da = [0, 0, 0], db = da) => ({ na: a, nb: b, r, da: new THREE.Vector3(...da), db: new THREE.Vector3(...db), a0: local(a).add(new THREE.Vector3(...da)), b0: local(b).add(new THREE.Vector3(...db)), a: new THREE.Vector3(), b: new THREE.Vector3() });
    const capsulas = {
        torso: [cap('LowerBack', 'Spine1', 0.175, [0.07, 0, 0], [0.07, 0.18, 0]), cap('LowerBack', 'Spine1', 0.175, [-0.07, 0, 0], [-0.07, 0.18, 0])],
        pernas: [cap('LeftUpLeg', 'LeftLeg', 0.165, [0, 0.03, 0]), cap('RightUpLeg', 'RightLeg', 0.165, [0, 0.03, 0]), cap('LeftLeg', 'LeftFoot', 0.10), cap('RightLeg', 'RightFoot', 0.10)],
        bracos: [cap('RightArm', 'RightForeArm', 0.085), cap('RightForeArm', 'RightHand', 0.075), cap('LeftForeArm', 'LeftHand', 0.075)]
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
    const pende = (de, ate) => {
        de.getWorldPosition(_t1);
        ate.getWorldPosition(_t3).sub(_t1);
        return Math.atan2(_t3.x * Math.sin(objeto.rotation.y) + _t3.z * Math.cos(objeto.rotation.y), _t3.y);
    };
    const giraMundo = (o, eixo, ang) => {
        o.parent.getWorldQuaternion(qp);
        qw.setFromAxisAngle(eixo, ang);
        o.quaternion.premultiply(qp.clone().invert().multiply(qw).multiply(qp));
        o.updateMatrixWorld(true);
    };
    const NOS = [['parado', 0], ['calmo', CLIPES.calmo.vel], ['passo', CLIPES.passo.vel], ['trote', CLIPES.trote.vel]];

    return {
        objeto,
        estado,
        ossos,
        malhas: corpo,
        /** Chamado no apoio de cada pé: fn('Left' | 'Right', velocidade). */
        aoPisar: null,
        /** Ponto do mundo que ele acompanha com a cabeça, ou null. */
        olha(p) { estado.olharK = p ? 1 : 0; if (p) estado.olhar.copy(p); },
        cabeca: v => cabeca.getWorldPosition(v),
        reinicia() { manto.pronto = saia.pronto = false; },
        atualiza(dt, vel, ar) {
            estado.t += dt;
            estado.vel = damp(estado.vel, vel, 5.5, dt);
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
            if (v > 0.02) estado.fase = (estado.fase + dt * v / passada) % 1;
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
