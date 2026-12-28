/** assets — GLB (meshopt), texturas em metros e materiais a partir de mats.json. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const BASE = new URL('../assets/', import.meta.url).href;
export const manager = new THREE.LoadingManager();
const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
const later = new GLTFLoader(new THREE.LoadingManager()).setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader(manager);
const texCache = new Map();
let aniso = 4;
export const setAnisotropy = (v) => { aniso = v; };

/** `quiet`: chega em segundo plano, sem segurar quem espera o carregamento da cena. */
export const loadGLB = (name, quiet = false) => (quiet ? later : gltf).loadAsync(BASE + name).then((g) => g.scene);
export const loadJSON = (name) => fetch(BASE + name).then((r) => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); });

/** Leitura bicúbica (B-spline, 4 amostras bilineares) dos lightmaps: a borda da luz sai lisa, sem dentes de texel. */
export const BICUBIC = /* glsl */ `
    vec4 bicubic(sampler2D m, vec2 uv){
        vec2 S = vec2(textureSize(m, 0)), p = uv*S - .5, f = fract(p); p -= f;
        vec2 f2 = f*f, f3 = f2*f, w0 = (1. - 3.*f + 3.*f2 - f3)/6., w1 = (4. - 6.*f2 + 3.*f3)/6., w3 = f3/6., w2 = 1. - w0 - w1 - w3;
        vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (p - .5 + w1/g0)/S, h1 = (p + 1.5 + w3/g1)/S;
        return (textureLod(m, vec2(h0.x, h0.y), 0.)*g0.x + textureLod(m, vec2(h1.x, h0.y), 0.)*g1.x)*g0.y + (textureLod(m, vec2(h0.x, h1.y), 0.)*g0.x + textureLod(m, vec2(h1.x, h1.y), 0.)*g1.x)*g1.y;
    }`;

/** Textura repetível; `s` = metros por repetição. Clones compartilham a imagem na GPU. */
export function tex(file, s = 1, srgb = false) {
    let t = texCache.get(file);
    if (!t) {
        t = texLoader.load(`${BASE}tex/${file}.webp`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.flipY = false;
        t.anisotropy = aniso;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        texCache.set(file, t);
    }
    if (s === 1) return t;
    const key = file + '@' + s;
    let c = texCache.get(key);
    if (!c) {
        c = t.clone();
        c.repeat.set(1 / s, 1 / s);
        texCache.set(key, c);
        const sync = () => { if (t.image?.complete && t.image.naturalWidth) c.needsUpdate = true; else setTimeout(sync, 60); };
        sync();
    }
    return c;
}

export function loadImage(file, srgb = false) {
    return texLoader.loadAsync(BASE + file).then((t) => {
        t.flipY = false;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        return t;
    });
}
