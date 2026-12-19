/** Luz da baía. O céu procedural ainda determina o sol, a lua e a iluminação
 * indireta. Do panorama CC0 do kit compartilhado usamos o relevo das nuvens,
 * sem importar uma segunda posição do sol para a cena. */
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ASSET_BASE, HDRIS } from '../../shared/gfx/assets.js';

export function addClouds(sky) {
    if (navigator.connection?.saveData) return;
    const mat = sky.dome.material;
    mat.uniforms.uPanorama = { value: null };
    mat.uniforms.uMix = { value: 0 };
    mat.fragmentShader = mat.fragmentShader
        .replace('uniform float uTime;', `uniform float uTime;
            uniform sampler2D uPanorama;
            uniform float uMix;`)
        .replace('vec4 cl = gfxClouds(dir);', `vec4 cl = gfxClouds(dir);
            float twilight = (1.0 - smoothstep(0.04, 0.37, uSunDir.y)) * (1.0 - uNight);
            float horizon = exp(-abs(dir.y) * 5.0);
            float towardSun = pow(max(mu, 0.0), 4.0);
            col *= mix(vec3(0.67,0.9,1.1), vec3(1.0), horizon + (1.0 - horizon) * uNight);
            col *= mix(vec3(1.0), vec3(1.28,0.68,0.39), twilight * horizon);
            col += vec3(1.0,0.28,0.065) * towardSun * horizon * twilight * 0.42;
            if (uMix > 0.0 && dir.y > 0.0) {
                vec2 uv = vec2(atan(dir.z, dir.x)/6.2831853 + 0.39 + uCloudOffset.x * 0.09,
                               0.5 + asin(clamp(dir.y,0.0,1.0))/3.14159265);
                vec3 sampleSky = texture2D(uPanorama, uv).rgb;
                float cloud = smoothstep(0.36, 0.93, sampleSky.r / max(sampleSky.b, 0.02));
                float detail = smoothstep(0.14, 1.2, sampleSky.r);
                vec3 lit = mix(vec3(1.65,1.53,1.39), vec3(1.9,0.61,0.22), twilight);
                vec3 shade = mix(vec3(0.29,0.41,0.54), vec3(0.23,0.16,0.19), twilight);
                vec3 skyColor = mix(shade, lit, detail);
                float alpha = cloud * (1.0 - 0.68 * towardSun) * 0.86;
                cl = mix(cl, vec4(skyColor * alpha, alpha),
                         uMix * smoothstep(0.0,0.08,dir.y) * (1.0 - uNight));
            }`);
    new HDRLoader().load(ASSET_BASE + 'hdri/' + HDRIS.day + '_1k.hdr', (map) => {
        map.wrapS = THREE.RepeatWrapping;
        mat.uniforms.uPanorama.value = map;
        mat.uniforms.uMix.value = 1;
    }, undefined, () => { /* mantém o céu procedural */ });
}

/** Estira a espuma no sentido da onda e abre clareiras no espraiamento.
 * A inclinação do rolo vem da derivada de A·sen³(fase) na direção da praia. */
export function detailSurf(ocean) {
    const material = ocean.material;
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => {
        compile(shader);
        shader.fragmentShader = shader.fragmentShader.replace('foam = clamp(foam, 0.0, 1.0);', `
            float bubbles = 0.5;
            if (dist < 210.0 && (zone > 0.0 || thick < 0.48 || foam > 0.0)) {
                float cells = gfxFbm(p * vec2(0.68, 2.2) + dn * 2.8 + vec2(-0.19,0.84) * uTime);
                bubbles = mix(cells, 0.5, smoothstep(90.0, 210.0, dist));
            }
            float front = zone * max(0.0, sin(ph));
            float wash = 1.0 - smoothstep(0.0, 0.48, thick);
            float lace = smoothstep(0.4,0.68, bubbles + (breakNoise - 0.5) * 0.46);
            foam *= mix(0.12, 1.0, lace) + 0.16 * front;
            foam += (wash + front * 0.51) * smoothstep(0.38, 0.7, foamNoise + 0.21 * lace);
            foam = clamp(foam, 0.0, 1.0);
            n.z -= 3.0 * uSurfAmp * front * max(sin(ph), 0.0) * cos(ph) * uSurf.x * 0.029;
            n.xz += dn * (0.65 + front);
        `);
    };
}
