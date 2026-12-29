/** Horizontes fotográficos, atrás de todo relevo navegável e da geometria. */
import * as THREE from 'three';
import { own } from './world.js?v=43';

const LANDSCAPES = {
    shire: ['condado', 1.12, .32, 1.01],
    forest: ['noite', 1.5, .31, .9],
    town: ['noite', 1.5, .32, .88],
    ruins: ['noite', 1.25, .33, .9],
    ford: ['noite', 1.35, .34, .98],
    vale: ['valfenda', 1.3, .31, 1.13],
    pass: ['neve', 1.12, .31, 1.05],
    lake: ['noite', 1.2, .32, .94],
    grove: ['valfenda', 1.22, .28, .99],
    river: ['valfenda', 1.28, .32, .99],
    summit: ['valfenda', 1.2, .2, .9],
    ambush: ['valfenda', 1.33, .29, .79],
    lurtz: ['valfenda', 1.33, .29, .79]
};
const loader = new THREE.TextureLoader();
const plates = new Map();

function load(name) {
    if (!plates.has(name)) {
        const path = new URL(`../assets/horizontes/${name}.webp`, import.meta.url).href;
        const pending = loader.loadAsync(path).then(texture => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            return texture;
        }).catch(() => {
            plates.delete(name);
            return null;
        });
        plates.set(name, pending);
    }
    return plates.get(name);
}

export function addHorizon(world, chapter) {
    const view = LANDSCAPES[chapter];
    if (!view) return;
    const [name, slope, base, exposure] = view;
    const material = new THREE.ShaderMaterial({
        name: `horizonte de ${name}`,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { plate: { value: null }, slope: { value: slope }, base: { value: base }, exposure: { value: exposure } },
        vertexShader: /* glsl */ `
            varying vec3 direction;
            void main() {
                direction = position;
                vec4 clip = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 128.0, 1.0);
                gl_Position = clip.xyww;
            }
        `,
        fragmentShader: /* glsl */ `
            varying vec3 direction;
            uniform sampler2D plate;
            uniform float slope;
            uniform float base;
            uniform float exposure;
            void main() {
                vec3 ray = normalize(direction);
                float angle = atan(ray.x, ray.z) * 0.31830989;
                float u = 1.0 - abs(angle);
                float v = base + asin(ray.y) * slope;
                float opacity = smoothstep(-0.13, 0.10, v) * (1.0 - smoothstep(0.81, 1.05, v));
                vec3 color = texture2D(plate, vec2(u, v)).rgb * exposure;
                gl_FragColor = vec4(color, opacity);
            }
        `
    });
    const mesh = own(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), material));
    mesh.frustumCulled = false;
    mesh.renderOrder = -25;
    mesh.visible = false;
    world.group.add(mesh);
    world.disposers.push(() => material.dispose());
    world.pending.push(load(name).then(plate => {
        if (!plate || world.disposed) return;
        material.uniforms.plate.value = plate;
        mesh.visible = true;
    }));
}
