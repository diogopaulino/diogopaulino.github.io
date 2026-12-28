/**
 * pecas — modelos assados no Blender (tests/santos-dumont/) e o material que os veste.
 *
 * Cada vértice traz cor, oclusão, rugosidade, metal e a família do material. O fragmento soma, por família, o que
 * o vértice não guarda: trama da seda, palhinha do vime, veio do pinho, nós do bambu, cantaria, juntas do zinco.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLSL_SOMBRA, sombraBalao } from './relevo.js';

const GLSL = /* glsl */ `
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float h31(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

function veste(m, { escala = 1, mundo = false } = {}) {
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, sombraBalao);
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 tom; attribute vec2 acab; attribute vec2 fam; varying vec4 vTom; varying vec2 vAcab; varying float vFam; varying vec3 vP; varying vec3 vPn; varying vec3 vMW;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTom = tom; vAcab = acab; vFam = fam.x; vP = position; vPn = normal; vMW = (modelMatrix * vec4(position, 1.0)).xyz;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec4 vTom; varying vec2 vAcab; varying float vFam; varying vec3 vP; varying vec3 vPn; varying vec3 vMW; float gR, gM; vec3 gB;
                ${GLSL} ${mundo ? GLSL_SOMBRA : ''}`)
            .replace('#include <map_fragment>', `
                vec3 c = pow(vTom.rgb, vec3(2.2)); gR = vAcab.x; gM = vAcab.y; gB = vec3(0.0);
                float f = floor(vFam * 255.0 + 0.5); vec3 p = vP * ${escala.toFixed(2)}, an = abs(vPn);
                vec2 q = an.y > max(an.x, an.z) ? p.xz : an.x > an.z ? p.zy : p.xy;
                float d = distance(vMW, cameraPosition), perto = 1.0 - smoothstep(4.0, 22.0, d);
                float n = n3(p * 3.1), g = n3(p * 23.0);
                if (f == 10.0) { // seda envernizada: trama fina, manchas do verniz e poeira nas costuras
                    float t = sin(q.x * 900.0) * sin(q.y * 900.0); c *= 0.86 + 0.18 * n + 0.05 * t * perto; c = mix(c, c * vec3(0.86, 0.74, 0.52), smoothstep(0.55, 0.9, n3(p * 1.3 + 9.0)) * 0.55); gR += 0.12 * (g - 0.5);
                } else if (f == 11.0) { // vime: fibras alternadas
                    float k = n3(vec3(p.x * 14.0, p.y * 60.0, p.z * 14.0)); c *= 0.55 + 0.75 * k; c *= 0.8 + 0.35 * n; gR += 0.1 * (k - 0.5);
                } else if (f == 12.0) { // pinho: veio esticado no sentido mais comprido
                    float v = n3(vec3(p.x * 46.0, p.y * 46.0, p.z * 3.0)); float w = n3(vec3(p.x * 9.0, p.y * 9.0, p.z * 0.8)); c *= 0.66 + 0.42 * v + 0.2 * w; gR += 0.14 * (v - 0.5);
                } else if (f == 13.0) { // bambu: nós escuros
                    float no = smoothstep(0.06, 0.0, abs(fract(p.z * 3.3 + p.x * 1.1) - 0.5)); c *= (0.78 + 0.3 * n) * (1.0 - 0.45 * no); gB.x += no * 0.2;
                } else if (f == 14.0) { c *= 0.78 + 0.34 * n; gR += 0.22 * (g - 0.4) * n; c = mix(c, vec3(0.13, 0.08, 0.035), smoothstep(0.72, 0.95, n3(p * 9.0)) * 0.6); }
                else if (f == 15.0) { c *= 0.75 + 0.4 * n; gR += 0.25 * (g - 0.4); }
                else if (f == 16.0 || f == 20.0) { // cantaria: fiadas de 60 cm, fuligem escorrida
                    vec2 b = f == 20.0 ? vec2(q.x / 0.44, q.y / 0.13) : vec2(q.x / 1.5, q.y / 0.6); b.x += 0.5 * step(0.5, fract(b.y * 0.5)); vec2 e = abs(fract(b) - 0.5);
                    float j = max(smoothstep(0.485, 0.5, e.x), smoothstep(0.46, 0.5, e.y)) * step(an.y, 0.7) * (1.0 - smoothstep(60.0, 220.0, d));
                    float bl = h21(floor(b)); float es = n3(vec3(p.x * 0.9, p.y * 0.12, p.z * 0.9));
                    c *= (0.80 + 0.22 * bl) * (0.72 + 0.4 * es) * (1.0 - 0.35 * j) * (0.86 + 0.22 * n3(p * 0.7)); gB.y -= j * 0.3;
                } else if (f == 17.0) { c *= 0.75 + 0.45 * n3(vec3(p.x * 0.7, p.y * 0.2, p.z * 0.7)); gR += 0.15 * (n3(p) - 0.5); }
                else if (f == 18.0) { c *= 0.8 + 0.4 * h21(floor(q / 0.7)); gR = 0.07 + 0.08 * h21(floor(q / 0.7) + 3.0); gB.xy += (vec2(h21(floor(q / 0.7)), h21(floor(q / 0.7) + 7.0)) - 0.5) * 0.035; }
                else if (f == 19.0) { c *= 0.7 + 0.5 * n3(p * 40.0); gR += 0.2 * (n - 0.5); }
                else if (f == 21.0) { c *= 0.8 + 0.3 * n3(p * 1.4); gR += 0.12 * (n3(p * 2.0) - 0.4); }
                else if (f == 22.0) { c *= 0.75 + 0.35 * g; }
                diffuseColor.rgb = c ${mundo ? '* sombraBalao(vMW)' : ''};`)
            .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gB, 0.0)).xyz);')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, 0.05, 1.0);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
            .replace('#include <aomap_fragment>', 'float oc = floor(vFam * 255.0 + 0.5) == 10.0 ? 0.55 + 0.45 * vTom.a : vTom.a; reflectedLight.indirectDiffuse *= oc; reflectedLight.indirectSpecular *= oc; reflectedLight.directDiffuse *= 0.45 + 0.55 * oc;');
    };
    m.customProgramCacheKey = () => `peca-${escala}-${mundo}`;
    return m;
}

const cache = {};
function material(opts) {
    const k = JSON.stringify(opts);
    return (cache[k] ??= veste(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: 1 }), opts));
}

/** Carrega um .glb e devolve um grupo com os nós pelo nome (eixo do modelo: −Z para a frente). */
export async function carregaPeca(nome, opts = {}) {
    const g = await new GLTFLoader().loadAsync(new URL(`../assets/${nome}.glb`, import.meta.url).href);
    const grupo = new THREE.Group(), nos = {};
    grupo.name = nome;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const a = o.geometry.attributes, geo = new THREE.BufferGeometry(), pai = o.parent;
        const pos = new Float32Array(a.position.count * 3), v = new THREE.Vector3();
        for (let i = 0; i < a.position.count; i++) v.fromBufferAttribute(a.position, i).multiply(o.scale).add(o.position).toArray(pos, i * 3);
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', a.normal);
        geo.setAttribute('tom', a.color); geo.setAttribute('acab', a.uv); geo.setAttribute('fam', a.uv1);
        geo.setIndex(o.geometry.index);
        const m = new THREE.Mesh(geo, material(opts));
        m.name = pai.name;
        m.position.copy(pai.position);
        m.castShadow = m.receiveShadow = true;
        nos[pai.name] = m;
        grupo.add(m);
    });
    return { grupo, nos };
}
