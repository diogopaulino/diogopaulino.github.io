/**
 * Iluminação pública da orla: postes de LED como luz de verdade, sem PointLights.
 *
 * Os postes seguem passo regular em x, então a luz de cada fileira sai de uma conta
 * fechada por fragmento, sem laço por lâmpada e sem textura:
 *   dx = x − x0 − passo · round((x − x0) / passo)       (poste mais próximo)
 *   E  = I · max(0; 0,8·N·L + 0,2) / (d² + 1)
 * O vizinho seguinte também soma, o que tira a quina a meio caminho entre dois postes.
 * De dia o bloco inteiro fica atrás de um desvio por uniforme (custo zero na prática).
 *
 * O z de cada fileira acompanha o corte real da orla: canteiro, calçadão e mureta mudam de
 * lugar ao longo dos 7,5 km, então o shader lê o corte numa textura de PROFILE_N × 2
 * (linha 0: linha d'água, topo da areia, eixo do canteiro, fileira do calçadão; linha 1:
 * onde existem a fileira da praia e os refletores de areia).
 *
 * `litByLamps` acrescenta o bloco a todo material Standard/Lambert da cena, preservando
 * o onBeforeCompile que ele já tinha.
 */
import * as THREE from 'three';
import { ZONES, LAND_Y, LAMP_ROW, WORLD_WEST, WORLD_EAST, PROFILE_X0, PROFILE_N, profileTexels, gardenKind, hasSand } from './config.js';

export const night = { value: 0 };

// Altura em metros sobre o piso; `power` em candelas relativas à exposição noturna do lab.
// `z` é a posição no corte canônico (o mobiliário nasce ali); o shader usa a do corte real.
const MEDIAN = (ZONES.median[0] + ZONES.median[1]) / 2;
export const LAMPS = {
    walk: { x0: 6, step: 21, z: ZONES.bike[1] + 0.2, h: 4.42, power: 58 },
    beach: { x0: 16.5, step: 21, z: ZONES.promenade[1] - 0.6, h: 4.42, power: 58 },
    avenue: { ...LAMP_ROW, z: MEDIAN, arm: 3.25, h: 9.9, power: 190 },
    // refletores de areia: torre no passeio, facho aberto sobre a faixa seca
    flood: { x0: 45, step: 90, z: ZONES.promenade[1] - 0.6, h: 19, power: 1560 }
};
/** A fileira de postes do passeio da praia só existe onde há jardim; os refletores, onde há areia. */
export const beachRowAt = (x) => gardenKind(x) !== 2;
export const floodAt = (x) => hasSand(x);

/** Corte real da orla para os shaders (lâmpadas e oceano). */
export const orlaProfile = { value: null };
{
    const cut = profileTexels();
    const data = new Float32Array(PROFILE_N * 8);
    data.set(cut);
    for (let j = 0; j < PROFILE_N; j++) {
        const x = PROFILE_X0 + j * 25;
        data[(PROFILE_N + j) * 4] = beachRowAt(x) ? 1 : 0;
        data[(PROFILE_N + j) * 4 + 1] = floodAt(x) ? 1 : 0;
    }
    const t = new THREE.DataTexture(data, PROFILE_N, 2, THREE.RGBAFormat, THREE.FloatType);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    orlaProfile.value = t;
}

const f = (v) => v.toFixed(4);
const WALL_TO_ROW = ZONES.sandTop - LAMPS.beach.z;
const GLSL = /* glsl */ `
uniform float uNight;
uniform highp sampler2D uOrlaLampCut;
float orlaLamp(vec3 p, vec3 n, float dx, float z, float h) {
    vec3 l = vec3(-dx, h - p.y, z - p.z);
    float d2 = dot(l, l);
    return max(0.0, dot(n, l) * inversesqrt(d2) * 0.8 + 0.2) / (d2 + 1.0);
}
float orlaNear(float x, float x0, float s) {
    float d = x - x0;
    return d - s * floor(d / s + 0.5);
}
vec3 orlaLamps(vec3 p, vec3 n) {
    float inside = smoothstep(${f(WORLD_WEST - 4)}, ${f(WORLD_WEST + 4)}, p.x) * (1.0 - smoothstep(${f(WORLD_EAST - 2)}, ${f(WORLD_EAST + 6)}, p.x));
    if (inside <= 0.0) return vec3(0.0);
    float cf = clamp((p.x - (${f(PROFILE_X0)})) / 25.0, 0.0, ${f(PROFILE_N - 1.001)});
    int ci = int(cf);
    vec4 cut = mix(texelFetch(uOrlaLampCut, ivec2(ci, 0), 0), texelFetch(uOrlaLampCut, ivec2(ci + 1, 0), 0), cf - float(ci));
    vec2 on = mix(texelFetch(uOrlaLampCut, ivec2(ci, 1), 0).xy, texelFetch(uOrlaLampCut, ivec2(ci + 1, 1), 0).xy, cf - float(ci));
    float zMed = cut.z;
    float zWalk = cut.w;
    float zBeach = cut.y - ${f(WALL_TO_ROW)};
    if (p.z < zMed - 56.0 || p.z > zBeach + 105.0) return vec3(0.0);
    float a = orlaNear(p.x, ${f(LAMPS.walk.x0)}, ${f(LAMPS.walk.step)});
    float b = orlaNear(p.x, ${f(LAMPS.beach.x0)}, ${f(LAMPS.beach.step)});
    float c = orlaNear(p.x, ${f(LAMPS.avenue.x0)}, ${f(LAMPS.avenue.step)});
    float s = sign(a) * ${f(LAMPS.walk.step)};
    float t = sign(b) * ${f(LAMPS.beach.step)};
    float u = sign(c) * ${f(LAMPS.avenue.step)};
    float white = ${f(LAMPS.walk.power)} * (orlaLamp(p, n, a, zWalk, ${f(LAND_Y + LAMPS.walk.h)})
        + orlaLamp(p, n, a - s, zWalk, ${f(LAND_Y + LAMPS.walk.h)})
        + on.x * (orlaLamp(p, n, b, zBeach, ${f(LAND_Y + LAMPS.beach.h)})
        + orlaLamp(p, n, b - t, zBeach, ${f(LAND_Y + LAMPS.beach.h)})));
    // luminária da avenida ilumina só para baixo (corte total acima da horizontal)
    float cut9 = 1.0 - smoothstep(${f(LAND_Y + 6)}, ${f(LAND_Y + 9.6)}, p.y);
    float road = 0.0;
    if (p.z < zMed + 38.0) road = ${f(LAMPS.avenue.power)} * cut9 * (
        orlaLamp(p, n, c, zMed - ${f(LAMPS.avenue.arm)}, ${f(LAND_Y + LAMPS.avenue.h)})
        + orlaLamp(p, n, c, zMed + ${f(LAMPS.avenue.arm)}, ${f(LAND_Y + LAMPS.avenue.h)})
        + orlaLamp(p, n, c - u, zMed, ${f(LAND_Y + LAMPS.avenue.h)}) * 2.0);
    float sand = 0.0;
    if (on.y > 0.0 && p.z > zBeach - 3.4) {
        float d = orlaNear(p.x, ${f(LAMPS.flood.x0)}, ${f(LAMPS.flood.step)});
        float aim = smoothstep(zBeach - 1.4, zBeach + 8.6, p.z);
        sand = on.y * ${f(LAMPS.flood.power)} * aim * orlaLamp(p, n, d * 0.8, zBeach + 8.0, ${f(LAND_Y + LAMPS.flood.h)});
    }
    return (vec3(1.0, 0.93, 0.8) * white + vec3(1.0, 0.95, 0.86) * road + vec3(0.92, 0.97, 1.0) * sand) * inside;
}
`;

export function litByLamps(material) {
    if (material.userData.lamps || !(material.isMeshStandardMaterial || material.isMeshLambertMaterial)) return;
    material.userData.lamps = true;
    const compile = material.onBeforeCompile;
    const cacheKey = material.customProgramCacheKey();
    material.onBeforeCompile = (sh, renderer) => {
        compile.call(material, sh, renderer);
        sh.uniforms.uNight = night;
        sh.uniforms.uOrlaLampCut = orlaProfile;
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${GLSL.replace('uniform float uNight;', sh.fragmentShader.includes('uniform float uNight;') ? '' : 'uniform float uNight;')}`)
            .replace('#include <aomap_fragment>', `
                if (uNight > 0.01) {
                    vec3 lampP = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition;
                    vec3 lampN = (vec4(normal, 0.0) * viewMatrix).xyz;
                    reflectedLight.directDiffuse += diffuseColor.rgb * orlaLamps(lampP, lampN) * (uNight * RECIPROCAL_PI);
                }
                #include <aomap_fragment>`);
    };
    material.customProgramCacheKey = () => `${cacheKey}|lamps`;
    material.needsUpdate = true;
}

export function lightScene(root, skip = []) {
    root.traverse((o) => {
        if (!o.isMesh || skip.includes(o)) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) litByLamps(m);
    });
}
