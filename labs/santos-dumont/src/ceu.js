/**
 * ceu — nuvens volumétricas pré-calculadas (tests/santos-dumont/nuvens.py), coloridas pela luz do instante.
 * nuvens.webp: R luz do sol (raiz), G luz do céu, B distância, A cobertura.
 */
import * as THREE from 'three';
import { GLSL_SKY_LUT } from '../../shared/gfx/sky.js';

export function criaNuvens({ sky, scene, tier }) {
    const lado = tier === 'low' ? 2048 : 4096;
    const tex = new THREE.Texture();
    tex.wrapS = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.ShaderMaterial({
        name: 'nuvens', side: THREE.BackSide, transparent: true, depthWrite: false,
        uniforms: { tClouds: { value: tex }, uSkyLut: { value: sky.lut }, uDrift: { value: 0 }, uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() } },
        vertexShader: /* glsl */ `
            varying vec3 vDir;
            void main() {
                vDir = position;
                gl_Position = (projectionMatrix * viewMatrix * vec4(position * 100.0 + cameraPosition, 1.0)).xyww;
            }`,
        fragmentShader: /* glsl */ `
            ${GLSL_SKY_LUT}
            uniform sampler2D tClouds; uniform vec3 uSun, uAmb; uniform float uDrift;
            varying vec3 vDir;
            void main() {
                vec3 d = normalize(vDir);
                if (d.y < 0.001) discard;
                float az = atan(d.z, d.x) * 0.15915494 + 0.5;
                // a emenda do atan daria um degrau na derivada: usa a de menor salto
                vec2 uv = vec2(az + uDrift, pow(asin(d.y) * 0.63661977, 0.6666667));
                vec2 dx = dFdx(uv), dy = dFdy(uv);
                dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
                vec4 c = textureGrad(tClouds, uv, dx, dy);
                float a = smoothstep(0.02, 0.96, c.a);
                vec3 col = uSun * c.r * c.r * 2.0 + uAmb * c.g;
                vec3 air = gfxSkyLut(vec3(d.x, d.y * 0.6 + 0.02, d.z));
                col = mix(col, air, smoothstep(0.05, 0.95, c.b) * 0.86);
                gl_FragColor = vec4(col, a * smoothstep(0.0, 0.03, d.y));
            }`
    });
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 901;
    mesh.visible = false;
    mesh.name = 'nuvens';
    scene.add(mesh);
    const pronto = fetch(new URL('../assets/nuvens.webp', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`nuvens ${r.status}`); return r.blob(); })
        .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY', resizeWidth: lado, resizeHeight: lado / 4, resizeQuality: 'high' }))
        .then((img) => { tex.image = img; tex.flipY = false; tex.needsUpdate = true; mesh.visible = true; });
    return {
        mesh, pronto,
        update(t) {
            const u = mat.uniforms;
            u.uSun.value.copy(sky.lightColor).multiplyScalar(sky.lightIntensity * 1.15);
            u.uAmb.value.copy(sky.zenithColor).lerp(sky.horizonColor, 0.55).multiplyScalar(1.5);
            u.uDrift.value = t * 0.00003;
        }
    };
}
