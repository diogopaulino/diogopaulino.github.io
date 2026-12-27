// Luz do quarto: a iluminação global foi calculada no Cycles, um mapa por fonte (sol, noite, teto,
// luminária, CRT, TV). Aqui cada fonte tem um peso; a soma é linear, então acender e apagar é exato.
import * as THREE from 'three';

export const GRUPOS = ['dia', 'noite', 'teto', 'mesa', 'crt', 'tv'];
const SALAS = {
    quarto: { pos: new THREE.Vector3(.15, 1.25, .10), min: new THREE.Vector3(-1.80, 0, -1.50), max: new THREE.Vector3(1.80, 2.55, 1.95) },
    mesa: { pos: new THREE.Vector3(.10, 1.02, -.72), min: new THREE.Vector3(-1.80, .7405, -1.50), max: new THREE.Vector3(1.80, 2.55, 1.95) }
};

const COMUM = /* glsl */`
uniform vec3 uLa, uLb, uLc, uLd, uLe, uLf;
uniform vec3 uSalaPos, uSalaMin, uSalaMax;
uniform vec3 uLocal;
uniform float uVivo, uContato;
varying vec3 vMundo;
#ifdef BB_LM
uniform sampler2D uDia, uNoite, uTeto, uPack;
varying vec2 vUvLm;
vec3 bbLuz() {
    vec3 a = texture2D(uDia, vUvLm).rgb, b = texture2D(uNoite, vUvLm).rgb, c = texture2D(uTeto, vUvLm).rgb, p = texture2D(uPack, vUvLm).rgb;
    a *= a; b *= b; c *= c; p *= p;
    return PI * (a * a * uLa + b * b * uLb + c * c * uLc + p.r * p.r * uLd + p.g * p.g * uLe + p.b * p.b * uLf);
}
#endif
vec3 bbCaixa(vec3 d) {
    vec3 inv = 1.0 / (d + vec3(1e-5));
    vec3 t = max((uSalaMax - vMundo) * inv, (uSalaMin - vMundo) * inv);
    float k = max(min(min(t.x, t.y), t.z), 0.0);
    return normalize(vMundo + d * k - uSalaPos);
}
#ifdef USE_ENVMAP
vec3 bbIrr(vec3 n) { return PI * textureCubeUV(envMap, inverseTransformDirection(n, viewMatrix), 1.0).rgb; }
vec3 bbRad(vec3 v, vec3 n, float r) {
    vec3 d = reflect(-v, n);
    d = normalize(mix(d, n, r * r * r * r));
    d = inverseTransformDirection(d, viewMatrix);
    return textureCubeUV(envMap, mix(bbCaixa(d), d, r * r), r).rgb;
}
#endif
`;

const MAPAS = /* glsl */`
#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
    vec3 bbG = normalize(nonPerturbedNormal);
    vec3 bbIg = max(bbIrr(bbG), vec3(1e-4));
    float bbSombra;
    #ifdef BB_LM
        vec3 bbL = bbLuz();
        #if defined(USE_NORMALMAP_TANGENTSPACE)
            vec3 bbR = bbIrr(normal) / bbIg;
            float bbRel = dot(normal - bbG, normalize(vViewPosition) * .35 + (viewMatrix * vec4(-.55, .75, .2, 0.)).xyz);
            bbL *= clamp(bbR, .55, 1.6) * clamp(1.0 + bbRel * .9, .55, 1.5);
        #endif
        irradiance += bbL;
        bbSombra = clamp(dot(bbL, vec3(.333)) / dot(bbIg, vec3(.333)), 0.0, 1.0);
    #else
        vec3 bbI = bbIrr(normal) * uLocal;
        float bbChao = mix(1.0, .35 + .65 * smoothstep(-1.0, .55, inverseTransformDirection(normal, viewMatrix).y), uContato);
        irradiance += bbI * bbChao;
        bbSombra = clamp(dot(uLocal, vec3(.333)), 0.0, 1.0) * mix(1.0, bbChao, .7);
    #endif
    float bbOc = mix(pow(bbSombra, .75), 1.0, .18 + .25 * (1.0 - material.roughness));
    radiance += bbRad(geometryViewDir, geometryNormal, material.roughness) * bbOc;
    #ifdef USE_CLEARCOAT
        clearcoatRadiance += bbRad(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * bbOc;
    #endif
#endif`;

function carrega(loader, url) {
    return loader.loadAsync(url);
}

export class Luz {
    constructor(renderer, { base, leve }) {
        this.renderer = renderer;
        this.base = base;
        this.leve = leve;
        this.peso = Object.fromEntries(GRUPOS.map(g => [g, 0]));
        this.cor = { crt: new THREE.Color(1, 1, 1), tv: new THREE.Color(1, 1, 1) };
        this.atlas = {};
        this.amostras = {};
        this.sondas = {};
        this.sujo = true;
        this.ultimo = [];
        this.pmrem = new THREE.PMREMGenerator(renderer);
        this.materiais = new Map();
    }

    async load(manager, version) {
        const tl = new THREE.TextureLoader(manager);
        const s = this.leve ? '-leve' : '';
        const u = n => `${this.base}${n}.webp?v=${version}`;
        const meta = await (await fetch(`${this.base}luz.json?v=${version}`)).json();
        this.meta = meta;
        const jobs = [];
        for (const at of ['A', 'B']) {
            const m = this.atlas[at] = { uLa: { value: new THREE.Vector3() }, uLb: { value: new THREE.Vector3() }, uLc: { value: new THREE.Vector3() }, uLd: { value: new THREE.Vector3() }, uLe: { value: new THREE.Vector3() }, uLf: { value: new THREE.Vector3() } };
            for (const [k, g] of [['uDia', 'dia'], ['uNoite', 'noite'], ['uTeto', 'teto'], ['uPack', 'pack']]) {
                m[k] = { value: null };
                jobs.push(carrega(tl, u(`luz-${g}-${at}${s}`)).then(t => {
                    t.flipY = false;
                    t.colorSpace = THREE.NoColorSpace;
                    t.anisotropy = 4;
                    m[k].value = t;
                    this.guarda(at, k, t.image);
                }));
            }
        }
        for (const n of Object.keys(SALAS)) {
            const maps = {};
            for (const g of GRUPOS) jobs.push(carrega(tl, u(`pano-${n}-${g}`)).then(t => {
                t.colorSpace = THREE.NoColorSpace;
                t.wrapS = THREE.RepeatWrapping;
                t.generateMipmaps = false;
                t.minFilter = THREE.LinearFilter;
                maps[g] = t;
            }));
            this.sondas[n] = { maps, alvo: null };
        }
        await Promise.all(jobs);
        this.montaMistura();
    }

    // cópia pequena em CPU: objetos soltos leem a luz da superfície onde estão
    guarda(at, k, img) {
        const n = 256, c = document.createElement('canvas');
        c.width = c.height = n;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, n, n);
        (this.amostras[at] ||= {})[k] = x.getImageData(0, 0, n, n).data;
    }

    amostra(at, uv, out) {
        const a = this.amostras[at], m = this.atlas[at], n = 256;
        const i = (Math.min(n - 1, Math.max(0, uv.y * n | 0)) * n + Math.min(n - 1, Math.max(0, uv.x * n | 0))) * 4;
        const q = (k, j) => (a[k][i + j] / 255) ** 4;
        const e = ['x', 'y', 'z'];
        for (let j = 0; j < 3; j++) {
            out[e[j]] = Math.PI * (q('uDia', j) * m.uLa.value[e[j]] + q('uNoite', j) * m.uLb.value[e[j]] + q('uTeto', j) * m.uLc.value[e[j]]
                + q('uPack', 0) * m.uLd.value[e[j]] + q('uPack', 1) * m.uLe.value[e[j]] + q('uPack', 2) * m.uLf.value[e[j]]);
        }
        return out;
    }

    montaMistura() {
        const w = this.leve ? 512 : 1024;
        this.rt = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
        this.rt.texture.mapping = THREE.EquirectangularReflectionMapping;
        const un = { };
        for (const g of GRUPOS) { un['m_' + g] = { value: null }; un['k_' + g] = { value: new THREE.Vector3() }; }
        this.mix = new THREE.ShaderMaterial({
            uniforms: un, depthTest: false, depthWrite: false,
            vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
            fragmentShader: `varying vec2 vUv; ${GRUPOS.map(g => `uniform sampler2D m_${g}; uniform vec3 k_${g};`).join('')}
            void main(){ vec2 u = vec2(vUv.x + .25, vUv.y); vec3 c = vec3(0.), t; ${GRUPOS.map(g => `t = texture2D(m_${g}, u).rgb; c += t * t * t * k_${g};`).join('')} gl_FragColor = vec4(c, 1.); }`
        });
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
        this.quad.frustumCulled = false;
        this.qscene = new THREE.Scene();
        this.qscene.add(this.quad);
        this.qcam = new THREE.Camera();
    }

    // grupo → cor * escala; chamar quando peso/cor mudam
    aplica() {
        const v = [];
        for (const at of ['A', 'B']) {
            const m = this.atlas[at], s = this.meta.lm, p = this.peso;
            m.uLa.value.setScalar(s['dia' + at] * p.dia);
            m.uLb.value.setScalar(s['noite' + at] * p.noite);
            m.uLc.value.setScalar(s['teto' + at] * p.teto);
            for (const [k, g] of [['uLd', 'mesa'], ['uLe', 'crt'], ['uLf', 'tv']]) {
                const c = this.meta.cor[g + at], f = s[g + at] * p[g], t = this.cor[g];
                m[k].value.set(c[0] * f * (t ? t.r : 1), c[1] * f * (t ? t.g : 1), c[2] * f * (t ? t.b : 1));
            }
        }
        for (const g of GRUPOS) v.push(this.peso[g], ...(this.cor[g] ? this.cor[g].toArray() : []));
        let d = 0;
        for (let i = 0; i < v.length; i++) d = Math.max(d, Math.abs(v[i] - (this.ultimo[i] ?? -9)) / (.04 + Math.abs(v[i])));
        this.desvio = d;
        this.atual = v;
    }

    // refaz os reflexos; caro o bastante para só rodar quando a luz mudou de verdade
    reflexos(force) {
        if (!force && this.desvio < .06) return false;
        const r = this.renderer, old = r.getRenderTarget(), tm = r.toneMapping;
        r.toneMapping = THREE.NoToneMapping;
        for (const n of Object.keys(SALAS)) {
            const s = this.sondas[n];
            for (const g of GRUPOS) {
                const t = this.cor[g], k = this.meta.pano[`${n}-${g}`] * this.peso[g];
                this.mix.uniforms['m_' + g].value = s.maps[g];
                this.mix.uniforms['k_' + g].value.set(k * (t ? t.r : 1), k * (t ? t.g : 1), k * (t ? t.b : 1));
            }
            r.setRenderTarget(this.rt);
            r.render(this.qscene, this.qcam);
            s.alvo = this.pmrem.fromEquirectangular(this.rt.texture, s.alvo);
            for (const m of s.usam || []) if (m.envMap !== s.alvo.texture) { m.envMap = s.alvo.texture; m.needsUpdate = true; }
        }
        r.setRenderTarget(old);
        r.toneMapping = tm;
        this.ultimo = this.atual;
        this.desvio = 0;
        return true;
    }

    // clona o material para (sala, atlas) e injeta a luz assada
    material(src, sala, at, extra = {}) {
        const key = `${src.uuid}|${sala}|${at || '-'}|${extra.unico || ''}`;
        if (this.materiais.has(key)) return this.materiais.get(key);
        const m = src.clone();
        const S = SALAS[sala];
        const un = m.userData.un = {
            uSalaPos: { value: S.pos }, uSalaMin: { value: S.min }, uSalaMax: { value: S.max },
            uLocal: { value: new THREE.Vector3(1, 1, 1) }, uVivo: { value: extra.vivo ? 1 : 0 }, uContato: { value: extra.contato ?? 1 },
            ...(this.atlas[at] || {}), ...(extra.uniforms || {})
        };
        if (at) (m.defines ||= {}).BB_LM = '';
        m.onBeforeCompile = sh => {
            Object.assign(sh.uniforms, un);
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
                varying vec3 vMundo;
                #ifdef BB_LM
                attribute vec2 uv1; varying vec2 vUvLm;
                #endif
                ${extra.vertDecl || ''}`)
                .replace('#include <begin_vertex>', `#include <begin_vertex>\n${extra.vert || ''}`)
                .replace('#include <project_vertex>', `#include <project_vertex>
                vec4 bbW = vec4(transformed, 1.0);
                #ifdef USE_INSTANCING
                bbW = instanceMatrix * bbW;
                #endif
                vMundo = (modelMatrix * bbW).xyz;
                #ifdef BB_LM
                vUvLm = BBUV;
                #endif`.replace('BBUV', m.userData.lmT ? 'uv1 * uLmT.xy + uLmT.zw' : 'uv1'));
            sh.fragmentShader = sh.fragmentShader
                .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${COMUM}\n${extra.decl || ''}`)
                .replace('#include <lights_fragment_maps>', MAPAS)
                .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra.emite || ''}`)
                .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${extra.aspero || ''}`)
                .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${extra.fim || ''}\n#ifdef OPAQUE\ngl_FragColor.a = 1.0 - uVivo;\n#endif`);
        };
        m.customProgramCacheKey = () => `bb|${at ? 1 : 0}|${extra.tag || ''}`;
        const s = this.sondas[sala];
        (s.usam ||= new Set()).add(m);
        if (s.alvo) m.envMap = s.alvo.texture;
        this.materiais.set(key, m);
        return m;
    }

    // sonda → irradiância aproximada para cima (referência de uLocal)
    irradianciaSonda(sala, out) {
        const s = this.sondas[sala];
        if (!s.media) {
            s.media = {};
            const c = document.createElement('canvas');
            c.width = 64; c.height = 32;
            const x = c.getContext('2d', { willReadFrequently: true });
            for (const g of GRUPOS) {
                x.drawImage(s.maps[g].image, 0, 0, 64, 32);
                const d = x.getImageData(0, 0, 64, 32).data, v = [0, 0, 0];
                for (let j = 0; j < 16; j++) {
                    const el = (.5 - (j + .5) / 32) * Math.PI, w = Math.sin(el) * Math.cos(el) * (Math.PI / 32) * (2 * Math.PI / 64);
                    for (let i = 0; i < 64; i++) for (let k = 0; k < 3; k++) v[k] += (d[(j * 64 + i) * 4 + k] / 255) ** 3 * w;
                }
                s.media[g] = v.map(q => q * this.meta.pano[`${sala}-${g}`]);
            }
        }
        out.set(0, 0, 0);
        for (const g of GRUPOS) {
            const t = this.cor[g], p = this.peso[g], v = s.media[g];
            out.x += v[0] * p * (t ? t.r : 1); out.y += v[1] * p * (t ? t.g : 1); out.z += v[2] * p * (t ? t.b : 1);
        }
        return out;
    }
}
