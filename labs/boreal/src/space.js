/** Órbita: Terra com dia e noite (mapas da NASA em shared/assets), estrelas, Lua e o Sol. */
import * as THREE from 'three';
import { GLSL_NOISE, disposeObject } from '../../shared/gfx/core.js';
import { halo } from './effects.js';

const ASSETS = new URL('../../shared/assets/', import.meta.url).href;

export async function createSpace(sunDir) {
    const loader = new THREE.TextureLoader();
    const load = async (f) => {
        const t = await loader.loadAsync(ASSETS + f);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
    };
    const [day, night, moonMap] = await Promise.all(['earth.webp', 'earth-night.webp', 'moon.webp'].map(load));
    const group = new THREE.Group();
    const u = { uTime: { value: 0 }, uSun: { value: sunDir.clone() }, uDay: { value: day }, uNight: { value: night } };

    const stars = new THREE.Mesh(new THREE.IcosahedronGeometry(8200, 4), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vD; ${GLSL_NOISE}
            float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
            float layer(vec3 d, float s, float cut) {
                vec3 p = d * s, c = floor(p); float h = h3(c);
                return smoothstep(cut, 1.0, h) * smoothstep(0.34, 0.0, length(fract(p) - 0.5));
            }
            void main() {
                vec3 d = normalize(vD);
                float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.82, 0.45))), 2.0) * 16.0);
                float dust = gfxFbm(d.xz * 5.0 + d.y * 3.0);
                vec3 c = vec3(0.9, 0.95, 1.0) * (layer(d, 170.0, 0.985) * 2.2 + layer(d, 330.0, 0.982 - band * 0.05) * 0.9);
                c += mix(vec3(0.05, 0.045, 0.075), vec3(0.11, 0.075, 0.06), dust) * band * smoothstep(0.25, 0.75, dust) * 0.75;
                gl_FragColor = vec4(c, 1.0);
            }`
    }));
    stars.renderOrder = -10;
    group.add(stars);

    const R = 2600;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 100), new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW;
            uniform sampler2D uDay, uNight; uniform vec3 uSun; uniform float uTime; ${GLSL_NOISE}
            void main() {
                vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
                float l = dot(n, uSun);
                float day = smoothstep(-0.08, 0.22, l);
                vec3 base = texture2D(uDay, vUv).rgb;
                float sea = smoothstep(0.02, 0.14, base.b - base.r);
                vec2 q = vUv * vec2(26.0, 13.0) + uTime * 0.004;
                float cl = gfxFbm(q + gfxFbm(q * 1.7) * 1.4);
                cl = smoothstep(0.5, 0.82, cl);
                float spec = pow(max(dot(reflect(-uSun, n), v), 0.0), 42.0) * sea * (1.0 - cl);
                vec3 c = mix(base * 1.5, vec3(0.95), cl * 0.85) * max(l, 0.0) * 1.5 + vec3(1.0, 0.7, 0.45) * spec * 1.4;
                c += vec3(1.0, 0.36, 0.12) * exp(-pow((l - 0.03) * 13.0, 2.0)) * 0.16;
                vec3 city = pow(texture2D(uNight, vUv).rgb, vec3(1.5)) * vec3(1.7, 1.25, 0.8) * 2.6;
                c += city * (1.0 - day) * (1.0 - cl * 0.7);
                // oval auroral em volta do polo norte
                float ov = exp(-pow((n.y - 0.93 - 0.015 * sin(atan(n.z, n.x) * 5.0 + uTime * 0.2)) * 30.0, 2.0));
                c += mix(vec3(0.1, 1.0, 0.55), vec3(0.5, 0.2, 1.0), gfxNoise(vUv * 60.0)) * ov * (0.4 + gfxNoise(vec2(vUv.x * 240.0, uTime * 0.6))) * (1.0 - day * 0.8) * 0.8;
                float rim = pow(1.0 - max(dot(n, v), 0.0), 3.2);
                c = mix(c, vec3(0.22, 0.5, 1.0) * (0.08 + 1.5 * day), rim * 0.8);
                gl_FragColor = vec4(c, 1.0);
            }`
    }));
    earth.position.set(300, -2860, -900);
    earth.rotation.set(0.75, 2.7, 0.2);
    const air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.022, 128, 80), new THREE.ShaderMaterial({
        uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec3 vN; varying vec3 vW; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 uSun; void main() {
            vec3 v = normalize(cameraPosition - vW); float k = clamp(-dot(vN, v) * 4.6, 0.0, 1.0);
            float day = smoothstep(-0.25, 0.3, dot(vN, uSun));
            gl_FragColor = vec4(mix(vec3(0.9, 0.35, 0.12), vec3(0.25, 0.55, 1.0), smoothstep(0.0, 0.4, day)) * pow(k, 2.3) * (0.03 + 1.5 * day), 1.0); }`
    }));
    air.position.copy(earth.position);
    group.add(earth, air);

    const moon = new THREE.Mesh(new THREE.SphereGeometry(190, 64, 40), new THREE.MeshStandardMaterial({ map: moonMap, roughness: 1 }));
    moon.position.set(-3600, 1500, -2600);
    group.add(moon);

    const sun = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.SphereGeometry(240, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 12.5, 8) }));
    sun.add(disc, halo(0xffc37a, 3600, 1.1), halo(0xff8a3a, 8200, 0.35));
    group.add(sun);

    return {
        group,
        update(dt, cam) {
            u.uTime.value += dt;
            earth.rotation.y += dt * 0.0035;
            stars.position.copy(cam);
            // o Sol fica à mesma distância: a estrada nunca termina de verdade
            sun.position.copy(cam).addScaledVector(u.uSun.value, 7200);
        },
        dispose() {
            group.removeFromParent();
            disposeObject(group);
            for (const t of [day, night, moonMap]) t.dispose();
        }
    };
}
