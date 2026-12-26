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
 * `litByLamps` acrescenta o bloco a todo material Standard/Lambert da cena, preservando
 * o onBeforeCompile que ele já tinha.
 */
import * as THREE from 'three';
import { ZONES, LAND_Y, X_WEST, X_EAST } from './config.js';

export const night = { value: 0 };

const MEDIAN = (ZONES.median[0] + ZONES.median[1]) / 2;
// Altura em metros sobre o piso; `power` em candelas relativas à exposição noturna do lab.
export const LAMPS = {
    walk: { x0: X_WEST + 6, step: 21, z: ZONES.bike[1] + 0.2, h: 4.42, power: 58 },
    beach: { x0: X_WEST + 6 + 10.5, step: 21, z: ZONES.promenade[1] - 0.6, h: 4.42, power: 58 },
    avenue: { x0: X_WEST + 10, step: 30, z: MEDIAN, arm: 3.25, h: 9.34, power: 175 },
    // refletores de areia: torre no passeio, facho aberto sobre a faixa seca
    flood: { x0: -315, step: 90, z: ZONES.promenade[1] - 0.6, h: 15.5, power: 1050 }
};

const f = (v) => v.toFixed(4);
const GLSL = /* glsl */ `
uniform float uNight;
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
    float inside = smoothstep(${f(X_WEST - 4)}, ${f(X_WEST + 4)}, p.x) * (1.0 - smoothstep(${f(X_EAST - 2)}, ${f(X_EAST + 6)}, p.x));
    if (inside <= 0.0 || p.z < -70.0 || p.z > 150.0) return vec3(0.0);
    float a = orlaNear(p.x, ${f(LAMPS.walk.x0)}, ${f(LAMPS.walk.step)});
    float b = orlaNear(p.x, ${f(LAMPS.beach.x0)}, ${f(LAMPS.beach.step)});
    float c = orlaNear(p.x, ${f(LAMPS.avenue.x0)}, ${f(LAMPS.avenue.step)});
    float s = sign(a) * ${f(LAMPS.walk.step)};
    float t = sign(b) * ${f(LAMPS.beach.step)};
    float u = sign(c) * ${f(LAMPS.avenue.step)};
    float white = ${f(LAMPS.walk.power)} * (orlaLamp(p, n, a, ${f(LAMPS.walk.z)}, ${f(LAND_Y + LAMPS.walk.h)})
        + orlaLamp(p, n, a - s, ${f(LAMPS.walk.z)}, ${f(LAND_Y + LAMPS.walk.h)})
        + orlaLamp(p, n, b, ${f(LAMPS.beach.z)}, ${f(LAND_Y + LAMPS.beach.h)})
        + orlaLamp(p, n, b - t, ${f(LAMPS.beach.z)}, ${f(LAND_Y + LAMPS.beach.h)}));
    // luminária da avenida ilumina só para baixo (corte total acima da horizontal)
    float cut = 1.0 - smoothstep(${f(LAND_Y + 6)}, ${f(LAND_Y + 9.6)}, p.y);
    float road = 0.0;
    if (p.z < 22.0) road = ${f(LAMPS.avenue.power)} * cut * (
        orlaLamp(p, n, c, ${f(MEDIAN - LAMPS.avenue.arm)}, ${f(LAND_Y + LAMPS.avenue.h)})
        + orlaLamp(p, n, c, ${f(MEDIAN + LAMPS.avenue.arm)}, ${f(LAND_Y + LAMPS.avenue.h)})
        + orlaLamp(p, n, c - u, ${f(MEDIAN)}, ${f(LAND_Y + LAMPS.avenue.h)}) * 2.0);
    float sand = 0.0;
    if (p.z > ${f(ZONES.promenade[1] - 4)}) {
        float d = orlaNear(p.x, ${f(LAMPS.flood.x0)}, ${f(LAMPS.flood.step)});
        float aim = smoothstep(${f(ZONES.promenade[1] - 2)}, ${f(ZONES.promenade[1] + 8)}, p.z);
        sand = ${f(LAMPS.flood.power)} * aim * orlaLamp(p, n, d * 0.8, ${f(LAMPS.flood.z + 8)}, ${f(LAND_Y + LAMPS.flood.h)});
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
