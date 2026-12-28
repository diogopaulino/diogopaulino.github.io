/**
 * arvores — 160 mil árvores do mapa real: Bois de Boulogne, avenidas, parques e quintais.
 *
 * Cartões que encaram a câmera, com a luz gravada em seis direções (sombra própria e contraluz); a técnica é a
 * do Santos 1908 e o atlas de outono sai de tests/santos-dumont/arvores.py. Uma malha por quilômetro quadrado;
 * a lista de cada uma é embaralhada, então desenhar só o começo dela ralea a mata por igual ao longe.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { chao, GLSL_SOMBRA, sombraBalao, textura } from './relevo.js';

async function materialArvore(tier) {
    const lado = tier === 'low' ? 1024 : 0;
    const [map, light] = await Promise.all([textura('arvores.webp', { srgb: true, lado }), textura('arvores_luz.webp', { lado })]);
    const card = `
        attribute vec4 aP; attribute vec4 aTree; varying vec3 vTom; // aP = pé e largura da copa; aTree = coluna, linha, espelho, tom
        varying vec2 vCell; varying vec3 vBx; varying vec3 vBz; varying float vFlip; varying vec3 vPe;`;
    // o cartão gira em torno do próprio eixo e encara quem olha (câmera, espelho d'água ou sol)
    const turn = `
        vec3 root = aP.xyz; float wide = aP.w * uCresce;
        vec3 look = isPerspectiveMatrix(projectionMatrix) ? cameraPosition - root : vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        // de cima, o cartão deita parte do caminho: a copa continua cheia
        float cai = isPerspectiveMatrix(projectionMatrix) ? clamp(normalize(look).y, 0.0, 0.92) : 0.0;
        look.y = 0.0; look = normalize(look + vec3(1e-4, 0.0, 0.0));
        vec3 cima = normalize(vec3(0.0, 1.0, 0.0) - look * cai * 1.1);
        vBz = look; vBx = vec3(look.z, 0.0, -look.x);
        vCell = (vec2(aTree.x, aTree.y) + vec2(mix(uv.x, 1.0 - uv.x, aTree.z), 1.0 - uv.y * 0.97)) / 4.0; float tm = aTree.w / 255.0; vTom = vec3(0.78 + 0.5 * tm, 0.80 + 0.42 * fract(tm * 7.3), 0.8 + 0.3 * fract(tm * 3.1));
        vFlip = 1.0 - 2.0 * aTree.z; vPe = root;
        vec3 transformed = root + (vBx * position.x + cima * position.y * 0.97) * wide;
        // vento: a copa balança, o pé não
        transformed += vBx * sin(uTime * 1.1 + root.x * 0.13 + root.z * 0.07) * 0.012 * wide * position.y * position.y;`;
    const project = `
        vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;`;
    const time = { value: 0 }, cresce = { value: 1 };
    const vertex = (src) => src
        .replace('#include <common>', `#include <common>\nuniform float uTime, uCresce;${card}`)
        .replace('#include <begin_vertex>', turn)
        .replace('#include <project_vertex>', project)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
    const head = `#include <common>
        uniform sampler2D uTree, uLight; varying vec2 vCell; varying vec3 vBx; varying vec3 vBz; varying float vFlip; varying vec3 vTom;
        ${GLSL_SOMBRA}
        varying vec3 vPe;
        // longe, o mipmap afina a copa: devolve a cobertura perdida
        float treeAlpha(float a) {
            vec2 d = fwidth(vCell) * 1536.0;
            return a * (1.0 + max(0.0, log2(max(d.x, d.y))) * 0.28);
        }`;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.7 });
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, sombraBalao, { uTree: { value: map }, uLight: { value: light }, uTime: time, uCresce: cresce });
        s.vertexShader = vertex(s.vertexShader);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', head)
            .replace('#include <map_fragment>', `
                vec4 tx = texture2D(uTree, vCell);
                if (treeAlpha(tx.a) < 0.5) discard;
                diffuseColor.rgb *= tx.rgb * vTom * sombraBalao(vPe);
                vec3 near6 = texture2D(uLight, vec2(vCell.x, vCell.y * 0.5)).rgb;
                vec3 far6 = texture2D(uLight, vec2(vCell.x, 0.5 + vCell.y * 0.5)).rgb;
                near6 *= near6; far6 *= far6;`)
            .replace('#include <normal_fragment_begin>', `
                float faceDirection = 1.0;
                vec3 normal = normalize((viewMatrix * vec4(normalize(vBz * 0.6 + vec3(0.0, 0.8, 0.0)), 0.0)).xyz);
                vec3 nonPerturbedNormal = normal;`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                {
                    // sol decomposto no referencial do cartão; os pesos somam 1
                    vec3 sun = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
                    vec3 l = vec3(dot(sun, vBx) * vFlip, sun.y, dot(sun, vBz));
                    vec3 w = l * l;
                    float lit = w.x * (l.x > 0.0 ? near6.r : near6.g) + w.y * near6.b + w.z * (l.z > 0.0 ? far6.r : far6.g);
                    reflectedLight.directDiffuse = diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * lit * 1.25;
                    reflectedLight.directSpecular = vec3(0.0);
                    reflectedLight.indirectDiffuse *= 0.12 + 0.88 * far6.b;
                    reflectedLight.indirectSpecular *= far6.b * 0.35;
                }`);
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, sombraBalao, { uTree: { value: map }, uTime: time, uCresce: cresce });
        s.vertexShader = vertex(s.vertexShader);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', head.replace(', uLight', ''))
            .replace('#include <map_fragment>', 'if (texture2D(uTree, vCell).a < 0.5) discard;');
    };
    return { mat, depth, time, cresce };
}

export async function criaArvores(ctx, paris) {
    const { scene, tier, cena } = ctx;
    const { mat, depth, time, cresce } = await materialArvore(tier);
    const rnd = seeded(19);
    const blocos = new Map();
    const dv = paris.dv;
    for (const [cx, cz, , , , , oc, nc] of paris.chunks) {
        const k = Math.floor(cz / 6) * 64 + Math.floor(cx / 6);
        if (!blocos.has(k)) blocos.set(k, []);
        const l = blocos.get(k), ox = paris.x0 + (cx + 0.5) * paris.chunk, oz = paris.z0 + (cz + 0.5) * paris.chunk;
        for (let i = 0; i < nc; i++) {
            const o = oc + i * 6;
            l.push([ox + dv.getInt16(o, true) / 100, oz + dv.getInt16(o + 2, true) / 100, dv.getUint8(o + 4) / 16, dv.getUint8(o + 5)]);
        }
    }
    const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const PORTE = [1.75, 1.5, 1.55, 2.1]; // lado do cartão em relação à copa guardada no mapa
    const lista = [];
    let total = 0;
    for (const l of blocos.values()) {
        for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
        const g = new THREE.InstancedBufferGeometry();
        g.index = base.index;
        for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, base.attributes[a]);
        const P = new Float32Array(l.length * 4), T = new Uint8Array(l.length * 4);
        const cx = new THREE.Box3();
        const v = new THREE.Vector3();
        l.forEach(([x, z, s, k], i) => {
            const y = chao(x, z) - 0.15;
            P.set([x, y, z, s * PORTE[k]], i * 4);
            const q = rnd();
            T.set([q < 0.36 ? 0 : q < 0.66 ? 1 : q < 0.87 ? 2 : 3, k, rnd() < 0.5 ? 1 : 0, Math.floor(rnd() * 256)], i * 4);
            cx.expandByPoint(v.set(x, y, z));
        });
        g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4));
        g.setAttribute('aTree', new THREE.InstancedBufferAttribute(T, 4));
        g.instanceCount = l.length;
        g.boundingSphere = cx.getBoundingSphere(new THREE.Sphere());
        g.boundingSphere.radius += 25;
        const m = new THREE.Mesh(g, mat);
        m.customDepthMaterial = depth;
        m.receiveShadow = true;
        m.name = 'arvores';
        scene.add(m);
        total += l.length;
        lista.push({ m, n: l.length, c: g.boundingSphere.center, r: g.boundingSphere.radius });
    }
    cresce.value = tier === 'low' ? 1.18 : 1;
    return {
        total,
        update(cam, t) {
            time.value = t;
            for (const b of lista) {
                const d = Math.max(0, Math.hypot(cam.x - b.c.x, cam.z - b.c.z) - b.r);
                const f = d < 500 ? cena.arvores : d < 2200 ? cena.arvores * 0.85 : cena.arvores * cena.longe * 0.6;
                b.m.geometry.instanceCount = Math.ceil(b.n * f);
                b.m.castShadow = tier !== 'low' && d < 150;
            }
        }
    };
}
