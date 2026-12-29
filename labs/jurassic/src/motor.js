import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const BASE = new URL('../assets/', import.meta.url).href;
export const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const toque = matchMedia('(pointer: coarse)').matches;
const leve = toque || (navigator.deviceMemory || 8) <= 4;
export const nivel = { leve, tex: leve ? 2048 : 4096, pano: leve ? 4096 : 6144, sombra: leve ? 1024 : 2048, dpr: leve ? 1.75 : 2, escala: 1 };

export let renderer;

/**
 * Penumbra física: a sombra é nítida onde o pé toca o chão e amacia conforme o corpo se afasta dele.
 * Primeiro mede a distância média de quem tapa a luz, depois abre o filtro na mesma proporção. `radius` é o tamanho aparente do sol.
 */
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/float depth = texture2D\( shadowMap, shadowCoord\.xy \)\.r;[\s\S]*?#endif/, `
    float fi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, luzT = shadowRadius * .022, busca = luzT * .55, soma = 0., nb = 0.;
    for (int i = 0; i < ${nivel.leve ? 8 : 14}; i++) { float q = sqrt((float(i) + .5) / ${nivel.leve ? 8 : 14}.), t = float(i) * 2.39996323 + fi, z = texture2D(shadowMap, shadowCoord.xy + vec2(cos(t), sin(t)) * q * busca).r; if (z < shadowCoord.z) { soma += z; nb++; } }
    if (nb > 0.) {
        float pen = max((shadowCoord.z - soma / nb) * 3. * luzT, 1.4 / shadowMapSize.x); shadow = 0.;
        for (int i = 0; i < ${nivel.leve ? 12 : 26}; i++) { float q = sqrt((float(i) + .5) / ${nivel.leve ? 12 : 26}.), t = float(i) * 2.39996323 + fi; shadow += step(shadowCoord.z, texture2D(shadowMap, shadowCoord.xy + vec2(cos(t), sin(t)) * q * pen).r); }
        shadow /= ${nivel.leve ? 12 : 26}.;
    }`);

export function criaRenderer(canvas) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    const max = renderer.capabilities.maxTextureSize;
    nivel.tex = Math.min(nivel.tex, max);
    nivel.pano = Math.min(nivel.pano, max);
    return renderer;
}

/** Fila de carregamento: a interface acompanha `andamento` para mostrar a barra. */
export const andamento = { total: 0, feito: 0, aviso: null };
function conta(p) {
    andamento.total++;
    andamento.aviso?.();
    return p.finally(() => { andamento.feito++; andamento.aviso?.(); });
}

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
gltf.setDRACOLoader(new DRACOLoader().setDecoderPath('/labs/shared/vendor/three-0.185.1/examples/jsm/libs/draco/'));
const hdr = new HDRLoader();
const guarda = new Map();
const uma = (k, f) => {
    if (!guarda.has(k)) guarda.set(k, conta(f()).catch((e) => { guarda.delete(k); throw e; }));
    return guarda.get(k);
};

export const modelo = (url) => uma(url, () => gltf.loadAsync(url.startsWith('/') ? url : BASE + url));

/** Imagem decodificada fora da thread principal e reduzida ao limite do aparelho. */
export function textura(url, { cor = false, max = nivel.tex, repete = false, vira = false } = {}) {
    return uma(`${url}|${max}`, async () => {
        const r = await fetch(url.startsWith('http') || url.startsWith('/') ? url : BASE + url);
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        const blob = await r.blob();
        const o = { imageOrientation: vira ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
        let bmp = await createImageBitmap(blob, o);
        if (bmp.width > max) {
            const h = Math.round((bmp.height * max) / bmp.width);
            const menor = await createImageBitmap(blob, { ...o, resizeWidth: max, resizeHeight: h, resizeQuality: 'high' });
            bmp.close();
            bmp = menor;
        }
        const t = new THREE.Texture(bmp);
        t.flipY = false;
        t.colorSpace = cor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = nivel.leve ? 4 : 8;
        if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.needsUpdate = true;
        return t;
    });
}

export function luzDe(url) {
    return uma(url, async () => {
        const t = await hdr.loadAsync(BASE + url);
        t.mapping = THREE.EquirectangularReflectionMapping;
        const pm = new THREE.PMREMGenerator(renderer);
        const env = pm.fromEquirectangular(t).texture;
        pm.dispose();
        t.dispose();
        return env;
    });
}

export function solta(obj) {
    obj?.traverse?.((o) => {
        o.geometry?.dispose?.();
        for (const m of [o.material].flat()) m?.dispose?.();
    });
    obj?.removeFromParent?.();
}

export const mistura = THREE.MathUtils.lerp;
export const limita = THREE.MathUtils.clamp;
export const suave = (a, b, x) => { const t = limita((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rumo = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
