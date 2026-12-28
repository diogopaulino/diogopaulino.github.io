/** port — cais 44 de Southampton em 10 de abril de 1912, navios vizinhos, rebocadores e o Carpathia (port.glb, gerado por tools/port.py).
 *
 * O Titanic atracou de popa, com bombordo para o cais: a terra fica em +x e o eixo do navio a 16 m da face do cais.
 * Grupos do arquivo: quay, gang (passarelas e espias), tugs, oceanic, newyork, carpathia. */
import * as THREE from 'three';
import { tex } from './assets.js';
import { at } from './history.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// cor, rugosidade, textura, metros por repetição, [força do relevo, usa a cor da textura]
const TABLE = {
    q_stone: [0xb9b2a4, .92, 'concrete', 3, 1, 1], q_brick: [0xe2d6cc, .9, 'brick', 2.4, 1, 1], q_roof: [0x83898a, .62, 'corr', 2.432, .8], q_wood: [0x9a7c58, .85, 'planks', 2, 1, 1], q_setts: [0xffffff, .88, 'setts', 2.4, 1, 1],
    hull_b: [0x121417, .4, 'shell', 9.144, .8], hull_r: [0x74281f, .68, 'shell', 9.144, .8], hull_w: [0xe9e5da, .48, 'shell', 9.144, .6], c_deck: [0xffffff, .8, 'planks', 2, 1, 1]
};
/** Terreno atrás dos armazéns: a doca fica na ponta de uma península, não numa ilha. */
function inland(own) {
    const [x0, x1, z0, z1, y] = [100, 420, -330, 214, 4.17];
    const g = new THREE.BoxGeometry(x1 - x0, y + 8, z1 - z0).translate((x0 + x1) / 2, (y - 8) / 2, (z0 + z1) / 2);
    const p = g.attributes.position; const n = g.attributes.normal; const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { if (n.getY(i) > .5) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i), p.getY(i)); }
    const stone = own('q_stone');
    const m = new THREE.Mesh(g, [stone, stone, own('q_setts'), stone, stone, stone]);
    m.receiveShadow = true;
    return m;
}
const NY_BOW = 82;                                      // o New York girou preso pela proa

export function createPort(root, scene, pixel) {
    const glow = { value: .05 };
    const cache = {};
    const own = (name) => {
        if (name === 'foam') {
            const m = new THREE.MeshStandardMaterial({ alphaMap: tex('foam_d', 9), vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 });
            m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'float fo = texture2D(alphaMap, vAlphaMapUv).g*.6 + texture2D(alphaMap, vAlphaMapUv*2.7 + .31).g*.4; diffuseColor.a = smoothstep(1.02 - vColor.a*.78, 1.12 - vColor.a*.55, fo)*.85;'); };
            return m;
        }
        if (name === 'line') {                               // cabos e guardas: nunca mais finos que ~1,3 px; a opacidade compensa (raio no alfa do vértice)
            const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .6 });
            m.onBeforeCompile = (s) => {
                s.uniforms.uPixel = pixel;
                s.vertexShader = 'uniform float uPixel; varying float vThin;\n' + s.vertexShader.replace('#include <project_vertex>', `
                    float r0 = color.a*.0625, need = -(modelViewMatrix*vec4(transformed, 1.)).z*uPixel*.65;
                    transformed += normalize(objectNormal)*max(need, r0)/length(modelMatrix[0].xyz); vThin = clamp(r0/max(need, 1e-5), .16, 1.);
                    #include <project_vertex>`);
                s.fragmentShader = 'varying float vThin;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb*vColor.rgb; diffuseColor.a *= vThin;');
            };
            return m;
        }
        if (name === 'fit' || name === 'glass') {
            const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, color: name === 'fit' ? 0xffffff : 0x0d1116, roughness: .08 });
            m.onBeforeCompile = (s) => {
                s.uniforms.uGlow = glow;
                if (name === 'glass') s.fragmentShader = 'uniform float uGlow;\n' + s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', 'vec3 vc = clamp(vColor.rgb, 0., 1.); totalEmissiveRadiance += vc*vc*16.*uGlow;');
                else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'vec4 vc = clamp(vColor, 0., 1.); diffuseColor.rgb *= vc.rgb*vc.rgb;')
                    .replace('#include <roughnessmap_fragment>', 'float metalV = step(.4995, vc.a), roughnessFactor = clamp((vc.a - metalV*.5)*2., .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalV;');
            };
            m.customProgramCacheKey = () => 'port-' + name;
            return m;
        }
        const [color, roughness, t, s, k, map] = TABLE[name] ?? [0x888888, .7];
        const m = new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
        if (t) { m.normalMap = tex(t + '_n', s); m.normalScale.setScalar(k); if (map) m.map = tex(t + '_d', s, true); }
        return m;
    };
    const g = {};
    root.updateMatrixWorld(true);
    for (const c of [...root.children]) {
        c.traverse((o) => {
            if (!o.isMesh) return;
            const n = o.material.name;
            o.material = cache[n] ??= own(n);
            o.castShadow = !['foam', 'glass', 'line'].includes(n); o.receiveShadow = true;
            if (n === 'foam') o.renderOrder = 3;
        });
        const key = c.name.split('__')[0];
        (g[key] ??= new THREE.Group()).add(c);
    }
    const quay = new THREE.Group();
    for (const k of ['quay', 'gang', 'oceanic']) if (g[k]) quay.add(g[k]);
    quay.add(inland(own));
    g.oceanic?.position.set(34.2, 0, 455);
    const pivot = new THREE.Group();
    pivot.position.set(13, 0, 452 + NY_BOW);
    g.newyork?.position.set(0, 0, -NY_BOW);
    if (g.newyork) pivot.add(g.newyork);
    quay.add(pivot);
    for (const o of [quay, g.tugs, g.carpathia]) if (o) { o.visible = false; scene.add(o); }

    return {
        quay, tugs: g.tugs, carpathia: g.carpathia,
        /** Metros já andados pelo navio desde o cais. */
        run: (T) => (T < 0 ? 0 : T < 420 ? T * T * .0022 : 388 + (T - 420) * 3.4),
        /** dawn: 0 noite → 1 dia (luzes do Carpathia). */
        update(T, day) {
            quay.visible = T < at(10, 12, 25);
            if (quay.visible) {
                const off = ss(60, 330, T) * 26;
                quay.position.set(16 + off, 0, -this.run(T));
                if (g.gang) g.gang.visible = T < 0;
                // 12h07: a sucção do Titanic arrebenta as espias do New York e a popa dele passa a pouco mais de um metro do casco
                pivot.rotation.y = .222 * ss(396, 437, T) * (1 - ss(470, 760, T));
            }
            if (g.tugs) {
                g.tugs.visible = T < 1500;
                g.tugs.position.set(16, 0, -Math.max(0, T - 760) * 1.6);
            }
            if (g.carpathia) {
                g.carpathia.visible = T > at(15, 3, 30);
                g.carpathia.position.set(330, 0, lerp(-2600, -60, ss(at(15, 3, 30), at(15, 4, 5), T)));
            }
            glow.value = quay.visible ? .05 : lerp(1, .22, day);
        }
    };
}
