/**
 * A sala e a luz. A geometria e a iluminação vêm prontas do Blender (tests/blender/futebol-de-botao):
 *   luz.webp      irradiância/π por texel, 8 bits em curva cúbica: L = max · v³
 *   cor de vértice a mesma conta nas malhas densas
 *   mesa-luz.webp céu e rebatimento sobre o tampo, sem o sol e sem o lustre, que são luzes de verdade
 *   sol.webp      desenho da janela no tampo, usado como máscara do sol
 *   pano.webp     equirretangular a 22 cm do tampo em escala log: L = (2^(v·log2(1 + 16·max)) − 1) / 16
 *
 * Eixos do three: x no comprimento da mesa, y para cima com o tampo em 0, z = −y da física. Metros.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const BASE = new URL('../assets/', import.meta.url).href;
const PANO_Y = 0.22;
/** Direção em que o sol caminha, a mesma do bake. */
export const SUN = new THREE.Vector3(0.86, -0.62, -0.5).normalize();
/** Altura da lâmpada do lustre sobre o tampo. */
const LAMP_Y = 1.364;

const SUN_GLSL = /* glsl */ `
uniform sampler2D uSol;
varying vec3 vPw;
float sunMask() {
    vec2 p = vPw.xz - vec2(${(SUN.x / SUN.y).toFixed(5)}, ${(SUN.z / SUN.y).toFixed(5)}) * vPw.y;
    vec2 uv = vec2((p.x + .915) / 1.83, (.6 - p.y) / 1.2);
    return texture2D(uSol, clamp(uv, .004, .996)).r;
}
`;

const ROOM_VERT = /* glsl */ `
attribute vec2 uv1;
#ifdef VERTEX_LIGHT
attribute vec4 color;
varying vec3 vLight;
#endif
varying vec2 vUv, vUv1;
varying vec3 vP, vN;
uniform float uMax;
void main() {
    vUv = uv;
    vUv1 = uv1;
    vec4 w = modelMatrix * vec4(position, 1.);
    vP = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    #ifdef VERTEX_LIGHT
    vLight = color.rgb * color.rgb * color.rgb * uMax;
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
}`;

const ROOM_FRAG = /* glsl */ `
varying vec2 vUv, vUv1;
varying vec3 vP, vN;
uniform vec3 uCor;
uniform float uMax, uRug, uMetal, uEscala, uLods;
uniform sampler2D tMapa, tRelevo, tLuz, tPano;
#ifdef VERTEX_LIGHT
varying vec3 vLight;
#endif
#ifdef GLOSS
vec3 pano(vec3 d, float lod) {
    vec2 uv = vec2(atan(d.z, d.x) * .15915494 + .5, asin(clamp(d.y, -1., 1.)) * .31830989 + .5);
    return textureLod(tPano, uv, lod).rgb;
}
#endif
void main() {
    vec4 a = vec4(uCor, 1.);
    #ifdef MAPA
    a *= texture2D(tMapa, vUv * uEscala);
    #endif
    #ifdef RECORTE
    if (a.a < .5) discard;
    #endif
    #ifdef EMISSIVO
    gl_FragColor = vec4(a.rgb * 5., 1.);
    return;
    #endif
    #ifdef VERTEX_LIGHT
    vec3 light = vLight;
    #else
    vec3 light = texture2D(tLuz, vUv1).rgb;
    light = light * light * light * uMax;
    #endif
    vec3 c = a.rgb * light * (1. - uMetal);
    #ifdef GLOSS
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    #ifdef DOIS
    if (dot(n, v) < 0.) n = -n;
    #endif
    float rough = uRug;
    #ifdef RELEVO
    vec3 q = texture2D(tRelevo, vUv * uEscala).rgb;
    rough = q.b;
    vec3 e1 = dFdx(vP), e2 = dFdy(vP);
    vec2 d1 = dFdx(vUv), d2 = dFdy(vUv);
    float det = d1.x * d2.y - d2.x * d1.y;
    if (abs(det) > 1e-14) {
        vec3 T = normalize((e1 * d2.y - e2 * d1.y) * sign(det)), B = normalize((e2 * d1.x - e1 * d2.x) * sign(det));
        vec2 k = q.rg * 2. - 1.;
        n = normalize(n * sqrt(max(0., 1. - dot(k, k))) + (T * k.x + B * k.y));
        // o relevo muda também a luz difusa: inclinação contra a claridade da janela
        c *= 1. + dot(T * k.x + B * k.y, vec3(-.62, .5, .2)) * .55;
    }
    #endif
    vec3 r = reflect(-v, n);
    // paralaxe de caixa: o reflexo sai do ponto real da parede, não do infinito
    vec3 lo = (vec3(-2.55, -.78, -2.35) - vP) / r, hi = (vec3(2.65, 1.94, 2.35) - vP) / r, far = max(lo, hi);
    float t = min(far.x, min(far.y, far.z));
    vec3 d = normalize(vP + r * max(t, 0.) - vec3(0., ${PANO_Y.toFixed(2)}, 0.));
    float nv = clamp(dot(n, v), 0., 1.);
    vec3 F0 = mix(vec3(.04), a.rgb, uMetal), F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.);
    // sombra de contato no reflexo: onde a luz assada é fraca, o brilho também some
    float occ = mix(clamp(dot(light, vec3(1.1)), .06, 1.), 1., uMetal * .6);
    c += pano(d, sqrt(rough) * uLods) * F * occ;
    #endif
    gl_FragColor = vec4(c, 1.);
}`;

async function image(url) {
    const blob = await fetch(url).then(r => {
        if (!r.ok) throw new Error(`${r.status} em ${url}`);
        return r.blob();
    });
    return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

export class Room {
    constructor(renderer, quality) {
        this.renderer = renderer;
        this.quality = quality;
        this.owned = [];
        this.sunUniform = { value: null };
    }

    async texture(name, { srgb = false, flip = false, repeat = true, big = false } = {}) {
        const dir = big || this.quality.id !== 'low' ? 'g' : 'p';
        const bitmap = await image(`${BASE}${dir}/${name}.webp`);
        const t = new THREE.Texture(bitmap);
        t.flipY = false;
        if (flip) {
            // ImageBitmap ignora flipY: a inversão é feita no canvas
            const c = new OffscreenCanvas(bitmap.width, bitmap.height), g = c.getContext('2d');
            g.translate(0, bitmap.height);
            g.scale(1, -1);
            g.drawImage(bitmap, 0, 0);
            t.image = c.transferToImageBitmap();
        }
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = this.quality.aniso;
        t.needsUpdate = true;
        this.owned.push(t);
        return t;
    }

    async load(progress = () => {}) {
        const total = 5;
        let done = 0;
        const tick = v => { progress(++done / total); return v; };
        const info = await fetch(`${BASE}sala.json`).then(r => r.json());
        this.info = info;
        const draco = new DRACOLoader().setDecoderPath('/labs/shared/vendor/three-0.185.1/examples/jsm/libs/draco/').setWorkerLimit(2);
        const maps = new Map();
        const want = (name, srgb) => {
            const key = name + srgb;
            if (!maps.has(key)) maps.set(key, this.texture(name, { srgb }));
            return maps.get(key);
        };
        for (const m of Object.values(info.materiais)) {
            if (m.mapa) want(m.mapa, true);
            if (m.relevo && this.quality.id !== 'low') want(m.relevo, false);
        }
        const [gltf, light, sun, desk] = await Promise.all([
            new GLTFLoader().setDRACOLoader(draco).loadAsync(`${BASE}sala.glb`).then(tick),
            this.texture('luz', { repeat: false }).then(tick),
            this.texture('sol', { repeat: false, flip: true, big: true }).then(tick),
            this.texture('mesa-luz', { repeat: false, flip: true, big: true }).then(tick),
            this.panorama().then(tick)
        ]);
        await Promise.all(maps.values());
        draco.dispose();
        this.sunUniform.value = sun;
        this.deskLight = desk;
        this.group = gltf.scene;
        this.group.position.y = -0.78;
        const cache = new Map();
        const meshes = [];
        this.group.traverse(o => { if (o.isMesh) meshes.push(o); });
        for (const mesh of meshes) {
            const name = mesh.material.name, set = ['atlas', 'vert', 'lustre', 'vidro', 'fora'].find(k => mesh.name.startsWith(k) || mesh.parent.name.startsWith(k));
            mesh.material.dispose();
            const key = `${set}/${name}`;
            if (!cache.has(key)) cache.set(key, set === 'vidro' ? this.glass(name) : await this.material(info.materiais[name], set, light, want));
            mesh.material = cache.get(key);
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            if (set === 'lustre') (this.lamp ??= []).push(mesh);
            this.owned.push(mesh.geometry, mesh.material);
        }
        this.lights();
        return this;
    }

    async material(m, set, light, want) {
        const { id } = this.quality, defines = {}, vert = set === 'vert' || set === 'lustre';
        const gloss = !m.emissivo && (id !== 'low' || m.metal > 0.5 || m.mapa === 'diagonal_parquet');
        if (vert) defines.VERTEX_LIGHT = 1;
        if (m.mapa) defines.MAPA = 1;
        if (m.recorte) defines.RECORTE = 1;
        if (m.emissivo) defines.EMISSIVO = 1;
        if (gloss) defines.GLOSS = 1;
        const relief = gloss && m.relevo && id !== 'low';
        if (relief) defines.RELEVO = 1;
        const two = m.recorte || /cortina|algodao|leaves|croche/.test(m.mapa ?? '') || m.mapa === 'fabric_pattern_05' || set === 'lustre';
        if (two) defines.DOIS = 1;
        return new THREE.ShaderMaterial({
            defines, vertexShader: ROOM_VERT, fragmentShader: ROOM_FRAG, side: two ? THREE.DoubleSide : THREE.FrontSide,
            uniforms: {
                uCor: { value: new THREE.Vector3(...m.cor) }, uMax: { value: this.info.luz[vert ? set : 'sala'] ?? 1 },
                uRug: { value: m.rug }, uMetal: { value: m.metal }, uEscala: { value: m.escala ?? 1 }, uLods: { value: this.lods },
                tMapa: { value: m.mapa ? await want(m.mapa, true) : null }, tRelevo: { value: relief ? await want(m.relevo, false) : null },
                tLuz: { value: light }, tPano: { value: this.pano }
            }
        });
    }

    glass(name) {
        const tea = name === 'guarana';
        return new THREE.MeshPhysicalMaterial({
            color: tea ? '#8a3a08' : '#e8f2ee', roughness: 0.05, transparent: true, opacity: tea ? 0.8 : 0.22,
            depthWrite: tea, envMapIntensity: 1.2, clearcoat: 1
        });
    }

    /** Decodifica o panorama para meio-float: vira o reflexo dos móveis e o ambiente (PMREM) das peças. */
    async panorama() {
        const bitmap = await image(`${BASE}g/pano.webp`), w = bitmap.width, h = bitmap.height;
        const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(bitmap, 0, 0);
        const px = g.getImageData(0, 0, w, h).data, k = Math.log2(1 + 16 * this.info.luz.pano), out = new Uint16Array(w * h * 4), lut = new Uint16Array(256);
        for (let i = 0; i < 256; i++) lut[i] = THREE.DataUtils.toHalfFloat((2 ** (i / 255 * k) - 1) / 16);
        const one = THREE.DataUtils.toHalfFloat(1);
        // o centro do bake olha para −z; no three o centro do equirretangular é +x: um quarto de volta
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = (y * w + (x + w / 4) % w) * 4, o = ((h - 1 - y) * w + x) * 4;
            out[o] = lut[px[i]];
            out[o + 1] = lut[px[i + 1]];
            out[o + 2] = lut[px[i + 2]];
            out[o + 3] = one;
        }
        const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.wrapS = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
        this.pano = t;
        this.lods = Math.log2(w) - 2;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.env = pmrem.fromEquirectangular(t).texture;
        pmrem.dispose();
        this.owned.push(t, this.env);
    }

    /** Sol e lustre de verdade: só eles projetam a sombra das peças. */
    lights() {
        const { luz } = this.info, { shadow } = this.quality;
        const sun = this.sun = new THREE.DirectionalLight();
        const peak = Math.max(...luz.sol);
        sun.color.setRGB(...luz.sol.map(v => v / peak));
        sun.intensity = peak * Math.PI;
        sun.position.copy(SUN).multiplyScalar(-2);
        sun.castShadow = true;
        sun.shadow.mapSize.set(shadow, shadow);
        Object.assign(sun.shadow.camera, { left: -1.02, right: 1.02, top: 0.86, bottom: -0.86, near: 0.6, far: 3.6 });
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.0012;
        const lamp = this.lampLight = new THREE.SpotLight(), top = Math.max(...luz.lustreCentro);
        lamp.color.setRGB(...luz.lustreCentro.map(v => v / top));
        lamp.intensity = top * Math.PI * LAMP_Y ** 2;
        lamp.position.set(0, LAMP_Y, 0);
        lamp.angle = 0.86;
        lamp.penumbra = 0.5;
        lamp.castShadow = this.quality.id !== 'low';
        lamp.shadow.mapSize.set(shadow, shadow);
        lamp.shadow.camera.near = 0.5;
        lamp.shadow.camera.far = 2.2;
        lamp.shadow.radius = 5;
        lamp.shadow.bias = -0.0003;
        lamp.shadow.normalBias = 0.001;
        this.group.updateMatrixWorld(true);
        this.lightGroup = new THREE.Group();
        this.lightGroup.add(sun, sun.target, lamp, lamp.target);
    }

    /** Faz um material padrão do three respeitar o desenho da janela no sol. */
    sunlit(material, hook = null) {
        material.onBeforeCompile = shader => {
            shader.uniforms.uSol = this.sunUniform;
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;')
                .replace('#include <project_vertex>', `#include <project_vertex>
vec4 pw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
pw = instanceMatrix * pw;
#endif
vPw = (modelMatrix * pw).xyz;`);
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${SUN_GLSL}`)
                .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
                    'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= sunMask();'));
            hook?.(shader);
        };
        return material;
    }

    dispose() {
        for (const o of this.owned) o.dispose?.();
        this.sun?.shadow.map?.dispose();
        this.lampLight?.shadow.map?.dispose();
    }
}
