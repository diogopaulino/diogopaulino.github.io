/**
 * surface — materiais PBR do porto a partir de fotos e de superfícies desenhadas em metros.
 *
 *   own:<nome>    assets/tex/<nome>{,_n,_r}.webp (tests/santos-1908/surfaces.py). O alfa da cor
 *                 é a máscara de tinta: a cor de vértice pinta a chapa e não pinta a ferrugem.
 *   <nome>        conjunto fotográfico do Poly Haven em labs/shared/assets/tex.
 *
 * Todo material recebe o mesmo desgaste, calculado no espaço do objeto (o navio leva a sujeira junto):
 *   cor *= 1 + macro·ruído(0,03–0,3 /m)        quebra a repetição do ladrilho
 *   cor *= 1 − streak·estrias verticais        escorrido de chuva em parede
 *   cor, rugosidade *= molhado(y)              faixa úmida na linha d'água e no pé da parede
 */
import * as THREE from 'three';
import { pbrSet } from '../../shared/gfx/assets.js';
import { fbm2 } from '../../shared/gfx/core.js';

const DIR = new URL('../assets/tex/', import.meta.url);
const pending = [];
const cache = new Map();
let limit = 1024;
let aniso = 4;
let noiseTex = null;

export function configureSurfaces(renderer, tier) {
    limit = tier === 'low' ? 512 : 1024;
    aniso = Math.min(tier === 'low' ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
}

/** Resolve quando todos os mapas pedidos até aqui estão na memória. */
export const surfacesReady = () => Promise.all(pending);

function load(file, srgb, max = limit) {
    if (cache.has(file)) return cache.get(file);
    // modo leve: a versão de 512 já vem pronta (tests/santos-1908/low.mjs); os mapas _r têm 512 na origem
    const path = max === 512 && !file.endsWith('_r.webp') ? file.replace(/[^/]+$/, '512/$&') : file;
    const t = new THREE.Texture();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    // createImageBitmap ignora flipY: a imagem já é decodificada invertida
    const opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' };
    pending.push(fetch(new URL(path, DIR))
        .then((r) => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.blob(); })
        .then((b) => createImageBitmap(b, opt))
        .then((img) => (img.width > max ? createImageBitmap(img, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: max, resizeHeight: Math.round(img.height * max / img.width), resizeQuality: 'high' }) : img))
        .then((img) => { t.image = img; t.flipY = false; t.needsUpdate = true; })
        .catch((err) => {
            console.warn('[santos-1908] textura', err.message);
            const c = document.createElement('canvas');
            c.width = c.height = 1;
            const g = c.getContext('2d');
            g.fillStyle = file.endsWith('_n.webp') ? '#8080ff' : '#fff';
            g.fillRect(0, 0, 1, 1);
            t.image = c;
            t.needsUpdate = true;
        }));
    cache.set(file, t);
    return t;
}

/** Ruído RGBA 256² que se repete: R macro, G fino, B estrias, A manchas. */
export function weatherNoise() {
    if (noiseTex) return noiseTex;
    const n = 256;
    const data = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const u = i / n;
            const v = j / n;
            const o = (j * n + i) * 4;
            data[o] = 255 * fbm2(u * 6, v * 6, 4, 6, 11);
            data[o + 1] = 255 * fbm2(u * 28, v * 28, 3, 28, 12);
            data[o + 2] = 255 * fbm2(u * 40, v * 5, 3, 40, 13, 0.5);
            data[o + 3] = 255 * fbm2(u * 11, v * 11, 5, 11, 14);
        }
    }
    noiseTex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
    noiseTex.magFilter = THREE.LinearFilter;
    noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
    noiseTex.generateMipmaps = true;
    noiseTex.needsUpdate = true;
    return noiseTex;
}

/**
 * Desgaste sobre qualquer MeshStandardMaterial com vertexColors.
 * @param {number} [o.macro]   variação de tom em manchas de metros (0–0,4)
 * @param {number} [o.streak]  escorrido vertical (paredes, costado)
 * @param {[number, number, number]} [o.wet] [y0, y1, força]: molhado abaixo de y0, seco acima de y1
 * @param {boolean|number} [o.puddle] piso: poças rasas onde o ruído é baixo; número = mais seco
 */
export function weather(mat, { macro = 0.16, streak = 0, wet = null, puddle = false } = {}) {
    const own = mat.userData.own === true;
    const dry = puddle === true ? 0 : puddle || 0;
    const uniforms = { uWeather: { value: weatherNoise() } };
    // as duas faces no mapa de sombra: junta entre peças não deixa passar fio de luz
    mat.shadowSide = THREE.DoubleSide;
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vObjN;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vObj = transformed; vObjN = objectNormal;
                #ifdef USE_INSTANCING
                vObj = (instanceMatrix * vec4(transformed, 1.0)).xyz; vObjN = mat3(instanceMatrix) * objectNormal;
                #endif`);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vObjN; uniform sampler2D uWeather; float gWet; float gStain;')
            .replace('#include <map_fragment>', own ? `
                vec4 texel = texture2D(map, vMapUv);
                // potência, não mistura: em tinta quase preta a média aritmética viraria manchas claras
                diffuseColor.rgb = texel.rgb * pow(max(diffuseColor.rgb, vec3(0.004)), vec3(texel.a));
                #ifdef USE_COLOR
                diffuseColor.rgb *= pow(max(vColor.rgb, vec3(0.004)), vec3(texel.a));
                #endif` : `#include <map_fragment>`)
            .replace('#include <color_fragment>', `${own ? '' : '#include <color_fragment>'}
                {
                    vec3 an = abs(normalize(vObjN));
                    vec2 q = an.y > 0.6 ? vObj.xz : vec2(vObj.x + vObj.z, vObj.y);
                    float big = texture2D(uWeather, q * 0.031).r - 0.5;
                    float mid = texture2D(uWeather, q * 0.23).a - 0.5;
                    gStain = big + mid * 0.6;
                    diffuseColor.rgb *= 1.0 + ${macro.toFixed(3)} * (big * 2.2 + mid * 1.1);
                    ${streak ? `float st = smoothstep(0.5, 0.78, texture2D(uWeather, vec2(q.x * 0.11, vObj.y * 0.05)).b) * (1.0 - an.y);
                    diffuseColor.rgb *= 1.0 - ${streak.toFixed(3)} * st;` : ''}
                    gWet = 0.0;
                    ${wet ? `gWet = (1.0 - smoothstep(${wet[0].toFixed(2)}, ${wet[1].toFixed(2)}, vObj.y + mid * ${((wet[1] - wet[0]) * 0.9).toFixed(3)})) * ${wet[2].toFixed(2)};` : ''}
                    ${puddle ? `gWet = max(gWet, smoothstep(${(0.13 + dry).toFixed(2)}, ${(0.27 + dry).toFixed(2)}, -(big * 1.1 + mid * 0.6)) * smoothstep(0.8, 0.97, an.y));` : ''}
                    diffuseColor.rgb *= 1.0 - 0.5 * gWet;
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = clamp(roughnessFactor + gStain * 0.14, 0.05, 1.0);
                roughnessFactor = mix(roughnessFactor, ${puddle ? '0.24' : '0.3'}, gWet);`)
            .replace('#include <normal_fragment_maps>', `${puddle ? 'vec3 flatN = normal;' : ''}
                #include <normal_fragment_maps>
                ${puddle ? 'normal = normalize(mix(normal, flatN, gWet * 0.85));' : ''}`)
            // a poça espelha também paredes e gente, que a luz ambiente não conhece: menos céu do que o mapa entrega
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                ${puddle ? 'reflectedLight.indirectSpecular *= 1.0 - 0.55 * gWet;' : ''}`);
    };
    mat.customProgramCacheKey = () => ['w', own, macro, streak, wet, puddle].join();
    return mat;
}

/**
 * Material pronto. UV em metros: `size` diz quantos metros cabem num ladrilho.
 * @param {string} name  'own:tijolo' ou nome do Poly Haven
 */
export function surface(name, { size = 2, color = 0xffffff, normal = 1, rough = 1, metal = 0, side = THREE.FrontSide, env = 1, ao = 1, ...wear } = {}) {
    const own = name.startsWith('own:');
    const [sx, sy] = Array.isArray(size) ? size : [size, size];
    let map, normalMap, arm;
    if (own) {
        const n = name.slice(4);
        map = load(`${n}.webp`, true);
        normalMap = load(`${n}_n.webp`, false);
        arm = load(`${n}_r.webp`, false);
    } else {
        const set = pbrSet(name);
        pending.push(set.ready);
        ({ map, normalMap, roughnessMap: arm } = set);
    }
    const m = new THREE.MeshStandardMaterial({
        map, normalMap, roughnessMap: arm, aoMap: arm, color, roughness: rough, metalness: metal, side,
        envMapIntensity: env, aoMapIntensity: ao, vertexColors: true
    });
    m.normalScale.set(normal, normal);
    m.userData.own = own;
    m.userData.size = [sx, sy];
    m.name = name;
    return weather(m, wear);
}

export { load as loadSurfaceMap };
