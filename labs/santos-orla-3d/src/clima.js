/**
 * Tempo de jogo, sem dados meteorológicos em tempo real. A garoa começa antes
 * de a pista encharcar. A água escoa devagar quando o céu abre, inclusive no
 * intervalo entre as duas pancadas da frente fria.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';

const clamp = n => Math.max(0, Math.min(1, n));
export const weatherModes = ['sol', 'garoa', 'chuva', 'frente'];
export const wetGround = { value: 0 };

export class Clima {
    constructor(mode) {
        this.mode = weatherModes.includes(mode) ? mode : 'sol';
        this.clock = 0;
        this.rain = this.wet = this.intensity();
    }

    intensity() {
        if (this.mode === 'sol') return 0;
        if (this.mode === 'garoa') return .36;
        if (this.mode === 'chuva') return 1;
        // Frente de cinco minutos. Variar o vento mais depressa do que a cobertura.
        const t = this.clock;
        return clamp(.38 - .57 * Math.cos(t * Math.PI / 150) + .23 * Math.sin(t * Math.PI / 42));
    }

    advance(dt, squall = 0) {
        this.clock = (this.clock + dt) % 2100;
        const next = Math.max(this.intensity(), squall);
        const approach = (a, b, time) => Math.abs(a - b) < .0005 ? b : b + (a - b) * Math.exp(-dt / time);
        this.rain = approach(this.rain, next, 2.3);
        this.wet = approach(this.wet, this.rain, this.wet < this.rain ? 6 : 19);
    }

    archive() {
        const { mode, clock, rain, wet } = this;
        return { mode, clock, rain, wet };
    }

    restore(data) {
        if (data && weatherModes.includes(data.mode) && [data.rain, data.wet].every(n => n >= 0 && n <= 1 && Number.isFinite(n))
            && Number.isFinite(data.clock) && data.clock >= 0 && data.clock < 2100) Object.assign(this, new Clima(data.mode), {
            clock: data.clock, rain: data.rain, wet: data.wet
        });
    }
}

// A nuvem cruza o disco solar também no modo de economia de dados, sem HDR externo.
export function weatherSky(sky) {
    const mat = sky.dome.material;
    const cloud = mat.uniforms.uSquall = { value: 0 };
    mat.fragmentShader = mat.fragmentShader
        .replace('uniform float uTime;', 'uniform float uTime;\nuniform float uSquall;')
        .replace('gl_FragColor = vec4(col, 1.0);', `
            if (uSquall > 0.0) {
                vec3 gray = vec3(.24,.31,.385) * (1.0 - uNight * .945);
                float edge = pow(max(0., 1. - abs(dir.y)), 5.);
                float relief = dot(min(col, vec3(1.6)), vec3(.21,.58,.21));
                vec3 storm = gray * (.56 + edge * .7 + .32 * cl.a) + vec3(.15,.17,.18) * relief;
                col = mix(col, storm, sqrt(uSquall));
            }
            gl_FragColor = vec4(col, 1.0);`);
    return cloud;
}

/** Um único lote para todas as gotas, em coordenadas de mundo. A câmera
 * atravessa a chuva sem arrastar as gotas que já estavam à sua frente. */
function precipitation(count) {
    const geometry = new THREE.BufferGeometry();
    const data = new Float32Array(count * 6);
    const end = new Float32Array(count * 2);
    const rnd = seeded(70);
    for (let i = 0; i < count; i++) {
        for (let k = 0; k < 3; k++) data[i * 6 + 3 + k] = data[i * 6 + k] = rnd();
        end[i * 2 + 1] = 1;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(data, 3));
    geometry.setAttribute('endPoint', new THREE.BufferAttribute(end, 1));
    const material = new THREE.ShaderMaterial({
        uniforms: { speed: { value: 0 }, power: { value: 0 }, light: { value: 1 } },
        transparent: true, depthWrite: false,
        vertexShader: `
            uniform float speed, power;
            attribute float endPoint;
            varying float alpha;
            void main() {
                vec3 box = vec3(28., 21., 28.);
                vec3 wind = vec3(2.4 + position.y, -10.5 - position.z * 3., -1.8);
                vec3 q = mod((position + .5) * box + wind * speed - cameraPosition, box) - .5 * box;
                float d = length(q);
                alpha = (.12 + .14 * position.x) * (.4 + .6 * power) * (1. - .72 * endPoint)
                    * smoothstep(.9, 3., d) * (1. - smoothstep(8., 14., d));
                q += wind * (.017 + power * .011) * endPoint;
                gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * q, 1.0);
            }`,
        fragmentShader: `
            uniform float light;
            varying float alpha;
            void main() { gl_FragColor = vec4(vec3(.63,.78,.96) * light, alpha); }`
    });
    const drops = new THREE.LineSegments(geometry, material);
    drops.name = 'chuva';
    drops.frustumCulled = false;
    drops.renderOrder = 8;
    return drops;
}

export class WeatherScene {
    constructor(scene, quality, sky) {
        this.cloud = weatherSky(sky);
        this.scene = scene;
        this.max = quality.id === 'low' ? 2400 : quality.id === 'medium' ? 4200 : 6500;
        if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) this.max = 720;
    }

    update(climate, camera, night) {
        const { rain, wet, clock } = climate;
        this.cloud.value = rain;
        wetGround.value = wet;
        if (rain < .02 || camera.position.y > 65) {
            if (this.drops) this.drops.visible = false;
            return;
        }
        if (!this.drops) {
            this.drops = precipitation(this.max);
            this.scene.add(this.drops);
        }
        this.drops.visible = true;
        const u = this.drops.material.uniforms;
        u.speed.value = clock;
        u.power.value = rain;
        u.light.value = .8 - .47 * night;
        this.drops.geometry.setDrawRange(0, 2 * Math.floor(this.max * rain));
    }
}
