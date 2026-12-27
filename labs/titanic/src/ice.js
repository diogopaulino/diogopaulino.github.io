/**
 * ice — gelo de geleira: normais assadas da malha densa, sombra e exposição por vértice (tools/ice.py) e luz que atravessa o bloco.
 *
 * Gelo com bolhas espalha quase toda a luz e absorve um pouco do vermelho: quanto mais fundo o caminho, mais azul.
 * Por isso as cristas ficam brancas e as fendas, azuladas. A faixa das ondas é lisa e molhada.
 */
import * as THREE from 'three';
import { tex } from './assets.js';

/** Fileira de janelas acesas do navio: (z da proa, z da popa, potência). */
export const iceLamp = { value: new THREE.Vector4() };
const cache = {};
function material(name) {
    if (cache[name]) return cache[name];
    const n = tex(`ice_${name}_n`);
    n.wrapS = n.wrapT = THREE.ClampToEdgeWrapping;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .62, vertexColors: true, normalMap: n, normalMapType: THREE.ObjectSpaceNormalMap });
    m.onBeforeCompile = (s) => {
        s.uniforms.uGrit = { value: tex('foam_d') };
        s.uniforms.uLamp = iceLamp;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIP, vIN, vIW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIP = position; vIN = normal; vIW = (modelMatrix*vec4(position, 1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrit; uniform vec4 uLamp; varying vec3 vIP, vIN, vIW; float iceAO, iceWet;')
            .replace('#include <color_fragment>', `
                vec3 iw = pow(abs(normalize(vIN)), vec3(4.)); iw /= iw.x + iw.y + iw.z;
                vec3 ga = texture2D(uGrit, vIP.zy*.071).rgb*iw.x + texture2D(uGrit, vIP.xz*.071).rgb*iw.y + texture2D(uGrit, vIP.xy*.071).rgb*iw.z;
                vec3 gb = texture2D(uGrit, vIP.zy*.43).rgb*iw.x + texture2D(uGrit, vIP.xz*.43).rgb*iw.y + texture2D(uGrit, vIP.xy*.43).rgb*iw.z;
                iceAO = clamp(vColor.r*1.08, 0., 1.); iceWet = smoothstep(.25, .8, vColor.b + (ga.g - .5)*.5);
                float deep = clamp((1. - iceAO)*1.25 + (ga.r - .55)*.16 - vColor.g*.35, 0., 1.);
                diffuseColor.rgb = mix(vec3(.9, .93, .945), vec3(.42, .66, .76), deep)*(.93 + .1*ga.g)*(.95 + .08*gb.b);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .56, .62), iceWet*.55);`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.72, .42, vColor.g), .1, iceWet);')
            .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalMatrix*(vec3(gb.g - .5, ga.r - .5, gb.r - .5))*.42);')
            .replace('#include <aomap_fragment>', `
                reflectedLight.indirectDiffuse *= mix(vec3(iceAO), vec3(1.), .25*vec3(.3, .75, 1.)); reflectedLight.indirectSpecular *= iceAO*iceAO;
                reflectedLight.directDiffuse *= mix(.7, 1., iceAO);
                { vec3 lw = vec3(-14.2, clamp(vIW.y, 4., 17.), clamp(vIW.z, uLamp.y, uLamp.x)) - vIW; float ld = length(lw); vec3 nw = inverseTransformDirection(normal, viewMatrix);
                  float wrap = max(0., (dot(nw, lw/ld) + .7)/1.7); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1., .77, .54)*uLamp.z*uLamp.w*wrap*wrap*iceAO*1.25/(ld + 4.)*smoothstep(170., 10., ld); }`);
    };
    return cache[name] = m;
}
const meshOf = (root, name) => { let g = null; root.getObjectByName(name).traverse((o) => { g ??= o.isMesh ? o : null; }); return g; };

export function createBerg(root, name, scene) {
    const src = meshOf(root, `berg_${name}`);
    src.updateWorldMatrix(true, false);
    const g = new THREE.Group();
    const m = new THREE.Mesh(src.geometry, material(name));
    m.applyMatrix4(src.matrixWorld);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    scene.add(g);
    return g;
}
export function chipMaterial() { return new THREE.MeshStandardMaterial({ color: 0xdcebf0, roughness: .22, flatShading: true }); }
