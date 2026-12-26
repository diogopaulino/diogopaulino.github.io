/** Luz da baía. O céu procedural ainda determina o sol, a lua e a iluminação
 * indireta. Do panorama CC0 do kit compartilhado usamos o relevo das nuvens,
 * sem importar uma segunda posição do sol para a cena. */
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ASSET_BASE, HDRIS } from '../../shared/gfx/assets.js';
import { platformAt, seaDepth, SAND_SLOPE } from './config.js';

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
            // o azul profundo do zênite vale para o dia; no crepúsculo ele puxa para o violeta
            vec3 zenith = mix(vec3(0.67,0.9,1.1), vec3(0.92,0.97,1.3), twilight);
            col *= mix(zenith, vec3(1.0), horizon + (1.0 - horizon) * uNight);
            col *= mix(vec3(1.0), vec3(1.28,0.68,0.39), twilight * horizon);
            col += vec3(1.0,0.28,0.065) * towardSun * horizon * twilight * 0.42;
            if (uMix > 0.0 && dir.y > 0.0) {
                vec2 uv = vec2(atan(dir.z, dir.x)/6.2831853 + 0.39 + uCloudOffset.x * 0.09,
                               0.5 + asin(clamp(dir.y,0.0,1.0))/3.14159265);
                vec3 sampleSky = texture2D(uPanorama, uv).rgb;
                float cloud = smoothstep(0.36, 0.93, sampleSky.r / max(sampleSky.b, 0.02));
                float detail = smoothstep(0.14, 1.2, sampleSky.r);
                vec3 lit = mix(vec3(1.65,1.53,1.39), vec3(1.62,0.76,0.42), twilight);
                vec3 shade = mix(vec3(0.29,0.41,0.54), vec3(0.33,0.25,0.33), twilight);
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
    // Cada contato de pé cria uma frente circular. Reutilizamos as cinco
    // entradas do uniforme e pulamos o laço inteiro longe das pegadas.
    const steps = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, -10, 0));
    const last = new THREE.Vector4(0, 0, -10, 0);
    let index = 0;
    let previous = -1;
    material.onBeforeCompile = (shader) => {
        compile(shader);
        shader.uniforms.uSteps = { value: steps };
        shader.uniforms.uLast = { value: last };
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
            #include <common>
            uniform vec4 uSteps[5];
            uniform vec4 uLast;
        `).replace('foam = clamp(foam, 0.0, 1.0);', `
            float front = zone * max(0.0, sin(ph));
            float wash = 1.0 - smoothstep(0.0, 0.48, thick);
            // Alongue as bolhas na frente da onda com o ruído do mapa de normais.
            if (zone > 0.0 || wash > 0.0) {
                vec2 uv = p * vec2(0.043, 0.138) + dn * 0.18 + vec2(-0.012, 0.052) * uTime;
                float bubbles = textureLod(uOceanNormal, uv, clamp(dist * 0.026, 0.0, 6.0)).a;
                float lace = smoothstep(0.36, 0.68, bubbles + (breakNoise - 0.5) * 0.46);
                foam *= mix(0.12, 1.0, lace) + 0.16 * front;
                foam += (wash + front * 0.51) * smoothstep(0.38, 0.7, foamNoise + 0.21 * lace);
                n.z -= 3.0 * uSurfAmp * front * max(sin(ph), 0.0) * cos(ph) * uSurf.x * ${SAND_SLOPE.toFixed(6)};
            }
            n.xz += dn * (0.65 + front);
            if (uTime - uLast.z < 1.2 && distance(pos, uLast.xy) < 8.0) {
                for (int j = 0; j < 5; j++) {
                    float age = uTime - uSteps[j].z;
                    if (age < 0.0 || age >= 1.2) continue;
                    vec2 offset = pos - uSteps[j].xy;
                    float r = length(offset);
                    float wave = r - 0.08 - age * 1.45;
                    float amp = uSteps[j].w * (1.0 - smoothstep(0.0, 1.2, age));
                    float envelope = 1.0 - smoothstep(0.0, 0.32, abs(wave));
                    n.xz += offset / max(r, 0.04) * (cos(wave * 26.0) * amp * envelope * 0.36);
                    foam += amp * (1.0 - smoothstep(0.0, 0.09, abs(wave))) * (0.24 + foamNoise);
                }
            }
            foam = clamp(foam, 0.0, 1.0);
        `);
    };
    return (t, player) => {
        if (!player) return;
        // A marcha avança π por passo. Em repouso ou após teleporte,
        // mantenha a fase, sem inventar um novo respingo.
        const step = Math.floor(player.phase / Math.PI);
        const crossed = previous >= 0 && step !== previous;
        previous = step;
        if (!crossed || player.riding || player.speed < 0.15) return;
        const { x, z, cz, vx, vz, speed } = player;
        if (seaDepth(cz, x) < 0.01 || platformAt(x, cz)) return;
        const side = step % 2 ? 0.11 : -0.11;
        last.set(x + vz / speed * side, z - vx / speed * side, t, Math.min(1, 0.3 + speed * 0.2));
        steps[index].copy(last);
        index = (index + 1) % steps.length;
    };
}
