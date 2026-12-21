/**
 * Cidade infinita: o chão e o céu seguem a moto; quarteirões são reciclados
 * para a frente quando ficam para trás da câmera.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { windowTexture } from './textures.js?v=17';
import { CHUNK, ROAD } from './config.js?v=17';
import { hash, mulberry32 } from './utils.js?v=17';
import {
    createBuilding, createLamp, createPalm, createBillboard, tintMaterials
} from './models.js?v=19';

export function createSky() {
    const uniforms = {
        uHorizon: { value: new THREE.Color(0xff3eb5) },
        uZenith: { value: new THREE.Color(0x06010c) },
        uGround: { value: new THREE.Color(0x04020a) }
    };
    const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms,
        vertexShader: /* glsl */ `
            varying vec3 vPos;
            void main() {
                vPos = position;
                // O céu fica no plano distante mesmo com distância de desenho reduzida.
                vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                gl_Position = clip.xyww;
            }
        `,
        fragmentShader: /* glsl */ `
            varying vec3 vPos;
            uniform vec3 uHorizon;
            uniform vec3 uZenith;
            uniform vec3 uGround;
            float hash21(vec2 p) {
                vec3 h = fract(p.xyx * vec3(0.1331, 0.1217, 0.1093));
                h += dot(h, h.yzx + 19.19);
                return fract((h.x + h.z) * h.y);
            }
            void main() {
                vec3 dir = normalize(vPos);
                float h = dir.y;
                vec3 col = mix(uHorizon * 0.40, uZenith, smoothstep(-0.04, 0.39, h));
                float azimuth = atan(dir.x, -dir.z);
                // Duas fileiras ao longe, além dos quarteirões transitáveis.
                for (int i = 0; i < 2; i++) {
                    float layer = float(i);
                    float u = azimuth * (28.0 - layer * 14.0) + layer * 4.8;
                    float height = 0.035 + hash21(vec2(floor(u), layer)) * (0.28 - layer * 0.09);
                    // Recuo dos últimos andares e antenas das torres.
                    float edge = abs(fract(u) - 0.5);
                    height += 0.022 * step(edge, 0.32) + 0.035 * step(edge, 0.022);
                    vec2 window = vec2(u * 8.0, h * 135.0);
                    vec2 uv = abs(fract(window) - 0.5);
                    float lit = step(0.71, hash21(floor(window))) * (1.0 - smoothstep(0.17, 0.29, max(uv.x, uv.y)));
                    vec3 towers = mix(uGround, uHorizon, 0.11 - layer * 0.07) + lit * vec3(0.14, 0.105, 0.06);
                    towers += vec3(0.85,0.08,0.02) * step(height-0.005, h) * step(edge, 0.022);
                    towers += uHorizon * smoothstep(0.465, 0.496, edge) * 0.15;
                    col = mix(col, towers, 1.0 - smoothstep(height, height + 0.002, h));
                }
                float alt = (h - 0.015) * 15.0;
                col += uHorizon * exp(-alt * alt) * 0.14;
                col = mix(uGround, col, smoothstep(-0.06, 0.005, h));
                gl_FragColor = vec4(col, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(480, 48, 32), mat);
    mesh.frustumCulled = false;
    return { mesh, uniforms };
}

// O grão usa mipmaps para que o asfalto não cintile com a velocidade.
// 64 KiB em R8 antes dos mipmaps, compartilhados pelas três escalas.
function roadGrain() {
    const random = mulberry32(1791);
    const pixels = Uint8Array.from({ length: 256 * 256 }, () => random() * 256);
    const map = new THREE.DataTexture(pixels, 256, 256, THREE.RedFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
}

export function createRoad(station, fogDensity = 0.008, lamps = 0) {
    const uniforms = {
        uBike: { value: new THREE.Vector3() },
        uGrain: { value: roadGrain() },
        uFacade: { value: windowTexture(THREE).map },
        uLamp: { value: new THREE.Color(station.lamp) },
        uPosts: { value: Array.from({ length: lamps }, () => new THREE.Vector3()) },
        uNeonA: { value: new THREE.Color(station.neonA) },
        uNeonB: { value: new THREE.Color(station.neonB) },
        uAsphalt: { value: new THREE.Color(station.asphalt) },
        uFogColor: { value: new THREE.Color(station.fog) },
        uFogDensity: { value: fogDensity }
    };

    const mat = new THREE.ShaderMaterial({
        uniforms,
        defines: { POST_COUNT: lamps },
        vertexShader: /* glsl */ `
            varying vec3 vWorld;
            void main() {
                vec4 world = modelMatrix * vec4(position, 1.0);
                vWorld = world.xyz;
                gl_Position = projectionMatrix * viewMatrix * world;
            }
        `,
        fragmentShader: /* glsl */ `
            varying vec3 vWorld;
            uniform sampler2D uGrain, uFacade;
            uniform vec3 uBike, uLamp, uNeonA, uNeonB, uAsphalt, uFogColor;
            uniform float uFogDensity;
            #if POST_COUNT > 0
                uniform vec3 uPosts[POST_COUNT];
            #endif

            float line(float d, float width, float aa) {
                return 1.0 - smoothstep(width - aa, width + aa, abs(d));
            }

            void main() {
                // A malha segue a moto, mas a tinta pertence ao mundo.
                vec2 p = vWorld.xz;
                float x = abs(p.x);
                vec3 view = cameraPosition - vWorld;
                float dist = length(view);
                vec3 V = view / max(dist, 0.01);
                float grit = texture2D(uGrain, p * 0.14).r;
                float streak = texture2D(uGrain, p * vec2(0.052, 0.009)).r;
                float wet = smoothstep(0.18, 0.88, texture2D(uGrain, p * 0.002).r * 0.72 + 0.28 * streak);
                float track = line(abs(x - 1.86) - 0.74, 0.24, 0.23);
                float aa = clamp(fwidth(p.x), 0.01, 0.23);
                float longAA = clamp(fwidth(p.y), 0.02, 1.2);
                float curb = smoothstep(7.55, 7.85, x);
                float asphalt = (0.48 + grit + 0.38 * streak) * (1.0 - 0.4 * wet - 0.21 * track);
                vec3 col = mix(uAsphalt * asphalt, vec3(0.035, 0.03, 0.052), curb);

                float crosswalk = line(mod(-p.y + 42.0, 104.0) - 52.0, 3.75, longAA);
                float dash = line(mod(-p.y, 11.0) - 5.5, 2.45, longAA);
                float stripe = line(fract(p.x * 0.55) - 0.5, 0.255, aa * 0.55);
                float paint = max(crosswalk * stripe * step(x, 7.25), line(x - 3.6, 0.072, aa) * dash);
                col = mix(col, vec3(0.4, 0.43, 0.52), paint * (0.46 + 0.45 * grit));
                float center = line(x - 0.145, 0.055, aa) * (1.0 - crosswalk);
                float edge = line(x - 7.35, 0.087, aa);
                col += (center * uNeonA + edge * uNeonB) * (0.56 + 0.48 * grit);

                // F0 de uma superfície dielétrica. O reflexo se alonga em ângulos rasantes.
                float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
                float ripple = (streak - 0.5) * 0.6 + (grit - 0.5) * 0.28;
                float sheen = (0.13 + 0.87 * wet) * (0.38 + 0.84 * streak);
                float band = 1.0 / (1.0 + 1.4 * pow(abs(x - 5.9 + ripple), 2.0));
                vec3 tint = mix(uNeonA, uNeonB, smoothstep(-5.0, 5.0, p.x));
                col += tint * (0.065 + band * 0.62) * sheen * (0.15 + fresnel);

                // Reflexo aproximado na água. O raio espelhado encontra uma
                // fachada virtual em x = ±12 m. Reutiliza o atlas dos prédios
                // sem câmera extra. O grão quebra as linhas retas das janelas.
                float t = max(12.0 - x, 0.0) / max(abs(V.x), 0.05);
                vec2 facade = vec2(p.y - V.z * t, V.y * t) / vec2(18.0, 24.0);
                vec3 windows = texture2D(uFacade, facade + vec2(.048, .024) * ripple).rgb;
                float side = smoothstep(.02, .26, abs(V.x)) * (1.0 - curb);
                col += (windows * uLamp + .055 * tint) * side * sheen * (.18 + fresnel);

                // Olhos de gato a cada 11 m e grelhas na sarjeta. A largura
                // projetada suaviza as bordas quando se aproximam do horizonte.
                float stud = line(x - 3.6, .105, aa) * line(mod(p.y + 2.75, 11.0) - 2.75, .085, longAA);
                col += uLamp * stud * (1.0 - crosswalk) * (1.0 - smoothstep(.12, .55, longAA)) * 1.8;
                float drain = line(x - 8.38, .21, aa) * line(mod(p.y, 13.0) - 6.5, .6, longAA);
                col *= 1.0 - drain * (.5 + .4 * cos(p.y * 65.0) * (1.0 - smoothstep(.02, .08, longAA)));

                // Farol alinhado ao movimento lateral da moto e manchas dos postes reais.
                float ahead = uBike.y - p.y;
                float beamX = abs(p.x - uBike.x - ahead * uBike.z);
                float width = 0.8 + clamp(ahead, 0.0, 35.0) * 0.21;
                float light = (1.0 - smoothstep(0.2 * width, width, beamX))
                    * smoothstep(0.4, 4.2, ahead) * (1.0 - smoothstep(7.0, 32.0, ahead));
                col += vec3(0.105, 0.104, 0.09) * light * asphalt;
                #if POST_COUNT > 0
                    for (int i = 0; i < POST_COUNT; i++) {
                        vec2 d = p - uPosts[i].xy;
                        d.x += ripple;
                        float pool = 1.0 / (1.0 + dot(d, d) * 0.22);
                        float gloss = 1.0 / (1.0 + dot(d * vec2(2.1, 0.15), d));
                        col += uLamp * uPosts[i].z * (0.13 * pool + 0.4 * gloss * sheen);
                    }
                #endif
                col = mix(uFogColor, col, exp(-uFogDensity * uFogDensity * dist * dist));
                gl_FragColor = vec4(col, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
    mat.addEventListener('dispose', () => uniforms.uGrain.value.dispose());

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(22, 420, 1, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;

    // As juntas da calçada ficam presas às coordenadas da rua mesmo
    // quando o grupo é recentralizado. Inclui o meio-fio refletivo.
    const sidewalkMat = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: mat.vertexShader,
        fragmentShader: /* glsl */ `
            varying vec3 vWorld;
            uniform vec3 uNeonA, uNeonB, uFogColor;
            uniform float uFogDensity;
            uniform sampler2D uGrain;
            void main() {
                vec2 p = vec2(abs(vWorld.x) - 8.7, vWorld.z);
                vec2 tile = vec2((p.x - .26) / 1.15, p.y / 1.7);
                vec2 gap = abs(fract(tile + .5) - .5);
                vec2 joint = smoothstep(vec2(.007), .014 + fwidth(tile), gap);
                float grit = texture2D(uGrain, p * .09).r;
                float pool = .5 + .5 * cos(p.y * .35);
                vec3 tint = vWorld.x < 0.0 ? uNeonA : uNeonB;
                vec3 col = vec3(.045, .042, .066) + tint * (.026 + .035 * pool);
                col *= (.5 + .8 * grit) * (.32 + .68 * joint.x * joint.y);
                float curb = 1.0 - smoothstep(.21, .26, p.x);
                col += curb * mix(tint, vec3(.08), smoothstep(.46, .54, fract(p.y * .33))) * .41;
                float dist = distance(cameraPosition, vWorld);
                col = mix(uFogColor, col, exp(-uFogDensity * uFogDensity * dist * dist));
                gl_FragColor = vec4(col, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
    const left = new THREE.Mesh(new THREE.BoxGeometry(9, 0.28, 420), sidewalkMat);
    left.position.set(-13.2, 0.12, 0);
    left.receiveShadow = true;
    const right = left.clone();
    right.position.x = 13.2;

    const group = new THREE.Group();
    group.add(mesh, left, right);
    return { group, uniforms, sidewalkMat };
}

// Passarela com vigas trianguladas, guarda-corpo e sinalização suspensa.
// Cada cor vira uma única malha compartilhada por todas as passarelas.
function viaduct(mats) {
    const group = new THREE.Group();
    const parts = new Map();
    const beam = (mat, x, y, z, w, h, d, roll = 0) => {
        if (!parts.has(mat)) parts.set(mat, []);
        parts.get(mat).push(new THREE.BoxGeometry(w, h, d).rotateZ(roll).translate(x, y, z));
    };
    beam(mats.dark, 0, 6.2, 0, 27, .62, 3.6);
    beam(mats.dark, 0, 8.25, 0, 27, .23, 3.6);
    for (const side of [-1, 1]) {
        const lamp = side < 0 ? mats.neonA : mats.neonB;
        const x = side * 8.55;
        beam(mats.dark, x, 3, 0, .6, 6, 2);
        beam(mats.dark, side * 7.48, 5.42, 0, 2.9, .38, 1.5, -.56 * side);
        beam(lamp, x, 3.1, 1.01, .13, 5.2, .06);
        beam(lamp, side * 6.6, 6.34, 1.8, 13.2, .1, .08);
        beam(lamp, side * 6.6, 8.22, 1.8, 13.2, .07, .08);
        for (let i = 0; i < 7; i++) {
            beam(mats.dark, side * (i * 1.9 + .95), 7.31, 1.62, 2.56, .13, .18, side * (i % 2 ? .73 : -.73));
        }
        for (const lane of [1.8, 5.4]) {
            beam(mats.dark, side * lane, 5.82, 1.7, 1.6, .82, .27);
            for (const s of [-1, 1]) beam(lamp, side * lane + s * .22, 5.82, 1.86, .62, .13, .05, s * .64);
        }
    }
    for (const [mat, list] of parts) {
        group.add(new THREE.Mesh(mergeGeometries(list), mat));
        for (const part of list) part.dispose();
    }
    return group;
}

export class City {
    constructor(scene, quality, mats) {
        this.scene = scene;
        this.quality = quality;
        this.mats = mats;
        this.chunks = [];
        this.lampLights = [];
        this.seed = 1;
        this.bridge = viaduct(mats);

        for (let i = 0; i < CHUNK.count; i++) {
            const chunk = this.buildChunk(i);
            chunk.position.z = -i * CHUNK.length;
            scene.add(chunk);
            this.chunks.push(chunk);
        }

        const lampCount = quality.lamps;
        for (let i = 0; i < lampCount; i++) {
            const light = new THREE.PointLight(0xffe7b0, 2.4, 22, 1.8);
            light.castShadow = false;
            scene.add(light);
            this.lampLights.push(light);
        }
    }

    buildChunk(index) {
        const group = new THREE.Group();
        group.userData.index = index;
        this.populateChunk(group, index);
        return group;
    }

    populateChunk(group, index) {
        // geometrias, texturas e materiais são compartilhados (cache em models.js): só desanexa
        while (group.children.length) group.remove(group.children[group.children.length - 1]);

        const rng = mulberry32((this.seed * 104729 + index * 7919) | 0);
        const density = this.quality.chunkProps;

        const addSide = (side) => {
            const count = 1 + Math.floor(rng() * 2 * density + 0.4);
            for (let i = 0; i < count; i++) {
                const b = createBuilding(this.mats, rng, density, side);
                const z = (i - (count - 1) / 2) * (CHUNK.length / Math.max(count, 1)) * 0.7;
                b.position.set(side * (ROAD.buildingGap + 4 + rng() * 3.5), 0, z);
                group.add(b);
            }

            if (rng() < 0.7 * density) {
                const palm = createPalm(this.mats);
                palm.position.set(side * 9.6, 0, (rng() - 0.5) * CHUNK.length * 0.6);
                palm.scale.setScalar(0.75 + rng() * 0.45);
                group.add(palm);
            }

            if (rng() < 0.85) {
                const lamp = createLamp(this.mats);
                lamp.position.set(side * 8.9, 0, (rng() - 0.5) * CHUNK.length * 0.5);
                lamp.rotation.y = side > 0 ? Math.PI : 0;
                lamp.userData.isLamp = true;
                group.add(lamp);
            }
        };

        addSide(-1);
        addSide(1);

        if (hash(index + this.seed * 13) > 0.72) {
            const board = createBillboard(this.mats, pickBillboard(index));
            board.position.set((hash(index) > 0.5 ? 1 : -1) * 9.8, 0, 0);
            group.add(board);
        }
        this.mergeChunk(group);
        if (index % 4 === 1) {
            const crossing = this.bridge.clone();
            crossing.position.z = 19;
            group.add(crossing);
        }
    }

    /**
     * Funde o quarteirão em uma malha por material (≈ 100 draw calls → ≈ 12 por quarteirão).
     * Os materiais são compartilhados, então a troca de estação (tintMaterials) continua valendo.
     * Postes viram marcadores vazios (Object3D com isLamp) para updateLights achar a posição.
     * As geometrias fundidas são do quarteirão: liberadas na próxima reciclagem.
     */
    mergeChunk(group) {
        for (const g of group.userData.merged || []) g.dispose();
        const z = group.position.z;
        group.position.z = 0;
        group.updateMatrixWorld(true);
        const buckets = new Map();
        const lamps = [];
        for (const child of group.children) {
            if (child.userData.isLamp) lamps.push(child);
            child.traverse((o) => {
                if (!o.isMesh) return;
                const key = `${o.material.uuid}|${o.geometry.index ? 1 : 0}`;
                let b = buckets.get(key);
                if (!b) buckets.set(key, (b = { material: o.material, cast: false, list: [] }));
                b.cast ||= o.castShadow;
                b.list.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
            });
        }
        while (group.children.length) group.remove(group.children[group.children.length - 1]);
        const merged = [];
        const add = (geo, b) => {
            const m = new THREE.Mesh(geo, b.material);
            m.castShadow = b.cast;
            m.receiveShadow = true;
            m.matrixAutoUpdate = false;
            group.add(m);
            merged.push(geo);
        };
        for (const b of buckets.values()) {
            const geo = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
            if (geo) {
                if (b.list.length > 1) for (const g of b.list) g.dispose();
                add(geo, b);
            } else {
                // atributos incompatíveis: mantém as peças soltas (já em coordenadas do quarteirão)
                for (const g of b.list) add(g, b);
            }
        }
        for (const lamp of lamps) {
            const marker = new THREE.Object3D();
            marker.position.copy(lamp.position);
            marker.userData.isLamp = true;
            group.add(marker);
        }
        group.userData.merged = merged;
        group.position.z = z;
        group.updateMatrixWorld(true);
    }

    recycle(playerZ) {
        const span = CHUNK.count * CHUNK.length;
        for (const chunk of this.chunks) {
            if (chunk.position.z > playerZ + CHUNK.length * 1.2) {
                chunk.position.z -= span;
                chunk.userData.index += CHUNK.count;
                this.populateChunk(chunk, chunk.userData.index);
            }
        }
    }

    updateLights(playerZ) {
        if (!this.lampLights.length) return;
        // array reaproveitado entre quadros (antes: um array novo + sort com closure a cada quadro)
        const lamps = this._lamps || (this._lamps = []);
        lamps.length = 0;
        for (const chunk of this.chunks) {
            for (const child of chunk.children) {
                if (child.userData.isLamp) {
                    child.userData.dz = Math.abs(chunk.position.z + child.position.z - playerZ);
                    lamps.push(child);
                }
            }
        }
        lamps.sort(byDistance);
        for (let i = 0; i < this.lampLights.length; i++) {
            const lamp = lamps[i];
            const light = this.lampLights[i];
            if (!lamp) {
                light.intensity = 0;
                continue;
            }
            const world = lamp.getWorldPosition(light.position);
            light.position.copy(world);
            light.position.y = 5.05;
            const towardRoad = lamp.position.x > 0 ? -1.05 : 1.05;
            light.position.x += towardRoad;
            light.intensity = 2.2;
        }
    }

    setStation(station) {
        tintMaterials(this.mats, station);
        for (const light of this.lampLights) {
            light.color.setHex(station.lamp);
        }
        for (const chunk of this.chunks) {
            for (const child of chunk.children) {
                const sign = child.userData.signMat;
                if (!sign) continue;
                const next = hash(child.id) > 0.5 ? station.neonA : station.neonB;
                child.userData.signColor = next;
            }
        }
    }

    reset(seed = 1) {
        this.seed = seed;
        for (let i = 0; i < this.chunks.length; i++) {
            const chunk = this.chunks[i];
            chunk.position.z = -i * CHUNK.length;
            chunk.userData.index = i;
            this.populateChunk(chunk, i);
        }
    }
}

function byDistance(a, b) {
    return a.userData.dz - b.userData.dz;
}

function pickBillboard(index) {
    const words = ['NEON RIDER', 'WAVE 84', 'ARCADE', 'VHS NIGHT', 'INSERT COIN', 'WALKMAN'];
    return words[index % words.length];
}
