/**
 * Fogo de lenha da Sala da Lareira: toras com casca, brasas e labaredas.
 *
 * Tora: cilindro cujo raio varia com o ângulo e o comprimento,
 *   r(a, u) = r0 · (1 + 0,10·sin(3a + φ) + 0,07·sin(7a + 9u + φ) + 0,05·sin(23a + 4u))
 * Labareda: três planos em leque; o recorte vem de ruído que sobe com o tempo,
 *   chama = smoothstep(0; 0,35; (1 − v)^0,8 · perfil(x) + ruído · 0,55 − 0,42·v − 0,12)
 * Brasa: o brilho pulsa por instância, 0,55 + 0,45·sin(1,7t + fase).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_NOISE, seeded } from '../../../shared/gfx/core.js';

const BARK = new THREE.Color(0x3d2a1c);
const CHAR = new THREE.Color(0x0b0807);
const WOOD = new THREE.Color(0xa9794a);

function logGeometry(radius, length, phase) {
    const around = 28;
    const along = 18;
    const geo = new THREE.CylinderGeometry(radius, radius * 1.08, length, around, along);
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const colors = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        const u = p.getY(i) / length;
        const cap = Math.abs(n.getY(i)) > 0.9;
        const k = 1 + 0.1 * Math.sin(3 * a + phase) + 0.07 * Math.sin(7 * a + 9 * u + phase) + 0.05 * Math.sin(23 * a + 4 * u);
        p.setX(i, p.getX(i) * k + Math.sin(u * 3 + phase) * radius * 0.22);
        p.setZ(i, p.getZ(i) * k);
        if (cap) c.copy(WOOD).multiplyScalar(0.55 + 0.45 * Math.hypot(p.getX(i), p.getZ(i)) / radius);
        else {
            const crack = 0.5 + 0.5 * Math.sin(23 * a + 4 * u + 2 * Math.sin(u * 14 + phase));
            c.copy(BARK).multiplyScalar(0.55 + 0.75 * crack);
            c.lerp(CHAR, THREE.MathUtils.smoothstep(0.42 - Math.abs(u), 0, 0.3) * 0.9);
        }
        c.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo.rotateZ(Math.PI / 2);
}

function buildLogs() {
    const list = [[0, 0.32, -0.08, 0.1, 0.02, 0.4], [0.02, 0.33, 0.08, -0.16, -0.03, 2.1], [-0.03, 0.445, 0, 0.42, 0.06, 4.4]];
    const m = new THREE.Matrix4();
    const geo = mergeGeometries(list.map(([x, y, z, ry, rz, phase], i) => logGeometry(0.068 - i * 0.006, 0.8 - i * 0.06, phase)
        .applyMatrix4(m.makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z))));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
}

function buildEmbers(uTime) {
    const rnd = seeded(41);
    const count = 90;
    const mat = new THREE.MeshStandardMaterial({ color: 0x17110e, roughness: 1 });
    mat.onBeforeCompile = (s) => {
        s.uniforms.uTime = uTime;
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aHeat;\nvarying float vHeat;\nvarying vec3 vCoal;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;\nvCoal = position * 14.0 + aHeat * 40.0;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying float vHeat;\nvarying vec3 vCoal;\n${GLSL_NOISE}`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    float glow = vHeat * (0.55 + 0.45 * sin(uTime * 1.7 + vHeat * 31.0)) * smoothstep(0.35, 0.8, gfxNoise(vCoal.xy + vCoal.z));
    totalEmissiveRadiance += vec3(3.4, 0.62, 0.07) * glow;`);
    };
    const geo = new THREE.DodecahedronGeometry(0.036, 0);
    const heat = new Float32Array(count);
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd());
        o.position.set(Math.cos(a) * r * 0.42, 0.155 + (1 - r) * 0.075, Math.sin(a) * r * 0.2);
        o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
        o.scale.set(0.6 + rnd() * 0.8, 0.45 + rnd() * 0.5, 0.6 + rnd() * 0.8);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        heat[i] = Math.max(0, 1.15 - r) * (0.4 + rnd() * 0.6);
    }
    geo.setAttribute('aHeat', new THREE.InstancedBufferAttribute(heat, 1));
    return mesh;
}

function buildFlames(uTime) {
    const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTime },
        vertexShader: 'varying vec2 vUv; varying float vSeed; void main() { vUv = uv; vSeed = position.z * 7.0 + position.x * 0.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
            varying vec2 vUv; varying float vSeed; uniform float uTime;
            ${GLSL_NOISE}
            void main() {
                float x = (vUv.x - 0.5) * 2.0, v = vUv.y;
                float t = uTime * 1.35;
                x += (gfxNoise(vec2(v * 3.0 - t * 1.6, vSeed)) - 0.5) * 0.5 * v;
                float n = gfxNoise(vec2(x * 3.2 + vSeed, v * 2.4 - t * 2.1)) * 0.65 + gfxNoise(vec2(x * 7.5 - vSeed, v * 5.0 - t * 3.6)) * 0.35;
                float tongues = 0.72 + 0.28 * cos(x * 7.0 + vSeed + sin(uTime * 0.9 + vSeed) * 0.8);
                float shape = pow(max(1.0 - v, 0.0), 0.8) * (1.0 - x * x) * tongues + n * 0.55 - 0.42 * v - 0.12;
                float f = smoothstep(0.0, 0.35, shape - 0.12) * smoothstep(0.0, 0.32, v) * smoothstep(1.0, 0.8, abs(x));
                vec3 hot = mix(vec3(1.5, 0.27, 0.03), vec3(2.3, 1.15, 0.26), smoothstep(0.15, 0.75, shape));
                gl_FragColor = vec4(hot * f, f * 0.8);
            }`
    });
    const geo = mergeGeometries([[-0.11, 0.86, 0.62], [0, 0.94, 0.76], [0.1, 0.72, 0.5]].map(([z, w, h], i) =>
        new THREE.PlaneGeometry(w, h).translate(0, h / 2 + 0.2, z).rotateY((i - 1) * 0.16)));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    return mesh;
}

/** Lenha acesa em (x, z), com a base no plano y. Devolve peças no formato de `makeFire`. */
export function makeHearth(parent, x, y, z) {
    const uTime = { value: 0 };
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.add(buildLogs(), buildEmbers(uTime), buildFlames(uTime));
    for (const m of group.children) m.userData.ownGeo = true;
    parent.add(group);
    return { mesh: group, update(t) { uTime.value = t; } };
}
