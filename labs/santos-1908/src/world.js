/**
 * world — céu de inverno, relevo da Baixada Santista e água do estuário.
 *
 * Céu: atmosfera física de gfx/sky (sol de 18 de junho, 9h30) mais nuvens volumétricas pré-calculadas
 *   (assets/nuvens.webp, tests/santos-1908/clouds.py), coloridas aqui com a luz do instante:
 *   cor = sol·R² ·2 + céu·G, e a bruma do horizonte entra pela distância em B.
 * Relevo: relief.js (altura) e forest.js (material e árvores).
 * Água (G03): verde-parda, com sedimento, e reflexo planar da cena nos tiers médio e alto:
 *   câmera espelhada em y = 0, imagem lida no pixel projetado de p + n·L (a normal da onda desvia o raio).
 *   O céu e as nuvens chegam à água pelo mapa de ambiente, que a rugosidade das ondas borra.
 */
import * as THREE from 'three';
import { createSky, GLSL_SKY_LUT } from '../../shared/gfx/sky.js';
import { createOcean } from '../../shared/gfx/ocean.js';
import { fbm2, seeded } from '../../shared/gfx/core.js';
import { landHeight, coastA, coastB, DEPTH_GLSL } from './relief.js';
import { terrainMaterial, plantTrees, updateTrees, TREE } from './forest.js';
import { LAYOUT } from './config.js';

export { landHeight, DEPTH_GLSL };

const CLOUDS = (tier) => new URL(`../assets/${tier === 'low' ? '512/' : ''}nuvens.webp`, import.meta.url).href;

function createClouds(sky, scene, tier) {
    const size = tier === 'low' ? 2048 : 4096;
    const tex = new THREE.Texture();
    tex.wrapS = THREE.RepeatWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = 4;
    const ready = fetch(CLOUDS(tier)).then((r) => { if (!r.ok) throw new Error(`nuvens ${r.status}`); return r.blob(); })
        .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY', resizeWidth: size, resizeHeight: size / 4, resizeQuality: 'high' }))
        .then((img) => { tex.image = img; tex.flipY = false; tex.needsUpdate = true; mesh.visible = true; });
    const mat = new THREE.ShaderMaterial({
        name: 'nuvens',
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
            tClouds: { value: tex }, uSkyLut: { value: sky.lut }, uDrift: { value: 0 },
            uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }
        },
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
    return {
        mesh,
        ready,
        update(t) {
            const u = mat.uniforms;
            u.uSun.value.copy(sky.lightColor).multiplyScalar(sky.lightIntensity * 1.15);
            u.uAmb.value.copy(sky.zenithColor).lerp(sky.horizonColor, 0.55).multiplyScalar(1.5);
            u.uDrift.value = t * 0.00004;
        }
    };
}

/** O que fica atrás do cais ou é miúdo demais para aparecer na água encrespada. */
const DRY = /^(dormente|esquadria|rodeiro|vagao|brita|barris|caixotes|cestos|baldes|trem|via|placas|creature|sacas|carga|vassouras|lampiao|telegrafo|fios|quiosque|gente|gondola|marquise|malas|banco|relogio|arvores-praca)/;

/** Espelha a cena em y = 0 e entrega a imagem à água. */
function createMirror(ctx, ocean, hidden) {
    if (ctx.tier === 'low') return null;
    const scale = ctx.tier === 'high' ? 0.5 : 0.36;
    const { renderer, scene } = ctx;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    const cam = new THREE.PerspectiveCamera();
    const vp = new THREE.Matrix4();
    const size = new THREE.Vector2();
    const uniforms = { tMirror: { value: rt.texture }, uMirrorVP: { value: vp } };
    const base = ocean.material.onBeforeCompile;
    ocean.material.onBeforeCompile = (s, r) => {
        base(s, r);
        Object.assign(s.uniforms, uniforms);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform sampler2D tMirror; uniform mat4 uMirrorVP;')
            .replace('gfxHullShade * (1.0 - gfxOceanFoam)', 'gfxHullShade * 0.35 * (1.0 - gfxOceanFoam)')
            .replace('#include <lights_fragment_end>', `
                {
                    vec3 toEye = vViewPosition * mat3(viewMatrix);
                    vec2 at = cameraPosition.xz - toEye.xz;
                    float reach = clamp(length(toEye) * 0.22, 1.2, 26.0);
                    vec3 acc = vec3(0.0);
                    float sum = 0.0;
                    for (int i = 0; i < 3; i++) {
                        vec4 q = uMirrorVP * vec4(at.x + gfxOceanN.x * reach * (0.45 + 0.55 * float(i)), 0.0, at.y + gfxOceanN.z * reach * (0.45 + 0.55 * float(i)), 1.0);
                        vec2 uv = q.xy / q.w * 0.5 + 0.5;
                        float in01 = q.w > 0.0 ? smoothstep(-0.02, 0.03, uv.x) * smoothstep(1.02, 0.97, uv.x) * smoothstep(1.02, 0.95, uv.y) : 0.0;
                        vec4 m = texture2D(tMirror, clamp(uv, 0.002, 0.998));
                        acc += min(m.rgb, vec3(12.0)) * m.a * in01;
                        sum += m.a * in01;
                    }
                    radiance = mix(radiance, acc / max(sum, 0.001), min(1.0, sum / 3.0) * (1.0 - gfxOceanFoam));
                }
                #include <lights_fragment_end>`);
    };
    const key = ocean.material.customProgramCacheKey;
    ocean.material.customProgramCacheKey = () => `${key()}:espelho`;
    const flip = new THREE.Matrix4().makeScale(1, -1, 1);
    const flipX = new THREE.Matrix4().makeScale(1, -1, 1);
    const plane = new THREE.Plane();
    const color = new THREE.Color();
    const clip = new THREE.Vector4();
    const q = new THREE.Vector4();
    let dry = null;
    return {
        render(camera) {
            // na rua do Valongo os armazéns tapam o estuário
            if (camera.position.x > LAYOUT.whX1 && camera.position.y < 12) return;
            if (!dry) {
                dry = [];
                scene.traverse((o) => { if (DRY.test(o.name)) dry.push(o); });
                hidden.push(...dry);
            }
            renderer.getDrawingBufferSize(size);
            const w = Math.max(64, Math.round(size.x * scale));
            const h = Math.max(64, Math.round(size.y * scale));
            if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
            camera.updateMatrixWorld();
            // reflexo da câmera: M' = S·M·S mantém a mão do sistema, então o culling não inverte
            cam.matrixAutoUpdate = false;
            cam.matrixWorldAutoUpdate = false;
            cam.matrixWorld.multiplyMatrices(flip, camera.matrixWorld).multiply(flipX);
            cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
            cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale);
            cam.projectionMatrix.copy(camera.projectionMatrix);
            // plano de corte oblíquo (Lengyel): nada abaixo da água entra no reflexo
            plane.set(new THREE.Vector3(0, 1, 0), 0.05).applyMatrix4(cam.matrixWorldInverse);
            clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
            const p = cam.projectionMatrix.elements;
            q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
            clip.multiplyScalar(2 / clip.dot(q));
            p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
            cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
            vp.multiplyMatrices(camera.projectionMatrix, cam.matrixWorldInverse);
            const vis = hidden.map((o) => o.visible);
            hidden.forEach((o) => { o.visible = false; });
            const auto = renderer.shadowMap.autoUpdate;
            const prev = renderer.getRenderTarget();
            renderer.shadowMap.autoUpdate = false;
            renderer.getClearColor(color);
            const alpha = renderer.getClearAlpha();
            renderer.setClearColor(0x000000, 0);
            renderer.setRenderTarget(rt);
            renderer.clear();
            renderer.render(scene, cam);
            renderer.setRenderTarget(prev);
            renderer.setClearColor(color, alpha);
            renderer.shadowMap.autoUpdate = auto;
            hidden.forEach((o, i) => { o.visible = vis[i]; });
        }
    };
}

function heightMesh(xs, zs, mat, lift = () => 0, inside = () => true) {
    const nx = xs.length;
    const nz = zs.length;
    const pos = new Float32Array(nx * nz * 3);
    for (let j = 0, o = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
            pos[o++] = xs[i];
            pos[o++] = landHeight(xs[i], zs[j]) + lift(xs[i], zs[j]);
            pos[o++] = zs[j];
        }
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let o = 0;
    for (let j = 0; j < nz - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
            if (!inside(xs[i], zs[j])) continue;
            const a = j * nx + i;
            idx[o++] = a; idx[o++] = a + nx; idx[o++] = a + 1;
            idx[o++] = a + 1; idx[o++] = a + nx; idx[o++] = a + nx + 1;
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx.subarray(0, o), 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
}

const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

export function createWorld(ctx) {
    const { scene, renderer, tier } = ctx;

    // 18 de junho, 9h30: declinação +23,4° (solstício de inverno austral)
    const sky = createSky({
        renderer,
        scene,
        north: new THREE.Vector3(-0.7071, 0, 0.7071),
        east: new THREE.Vector3(-0.7071, 0, -0.7071),
        declination: 23.4,
        turbidity: 5.2,
        rayleigh: 1.7,
        mie: 0.006,
        mieG: 0.82,
        cloudCover: 0,
        ground: 0x57543f,
        envIntensity: 1.2
    });
    sky.setHour(9.5);
    const clouds = createClouds(sky, scene, tier);

    // ---------- relevo ----------
    // dossel do mangue na margem oposta: a malha sobe à altura das copas
    const canopy = (x, z) => { const d = coastB(z) - x; return d > 24 ? Math.min(1, (d - 24) / 20) * (4.2 + 4 * fbm2(x / 26, z / 26, 2, 0, 17)) : 0; };
    const mat = terrainMaterial();
    const NEAR = { x0: -1500, x1: 1700, z0: -1700, z1: 1900 };
    const step = { low: 40, medium: 20, high: 14 }[tier];
    const terrain = heightMesh(
        span(NEAR.x0, NEAR.x1, Math.round((NEAR.x1 - NEAR.x0) / step)),
        span(NEAR.z0, NEAR.z1, Math.round((NEAR.z1 - NEAR.z0) / step)), mat,
        canopy);
    terrain.name = 'terreno-perto';
    const n = { low: 96, medium: 150, high: 210 }[tier];
    const warped = (d) => { const u = d / 15300; return 15300 * (0.16 * u + 0.84 * u * u * u); };
    const axis = span(-15300, 15300, n).map(warped);
    // embaixo da malha próxima a distante afunda, para as duas não brigarem no z-buffer
    const far = heightMesh(axis, axis, mat, (x, z) => (x > NEAR.x0 + 60 && x < NEAR.x1 - 60 && z > NEAR.z0 + 60 && z < NEAR.z1 - 60 ? -60 : 0), (x, z) => x * x + z * z < 15300 * 15300);
    far.name = 'terreno-longe';
    scene.add(terrain, far);

    // ---------- mata ----------
    const rnd = seeded(77);
    const count = { low: 5000, medium: 14000, high: 26000 }[tier];
    const trees = [];
    for (let guard = 0; trees.length < count && guard < count * 9; guard++) {
        const x = 230 + rnd() * 1250;
        const z = -1000 + rnd() * 2500;
        const h = landHeight(x, z);
        if (h < 7 || fbm2(x / 140, z / 140, 3, 0, 61) < 0.33) continue;
        const k = rnd();
        if (k < 0.14) trees.push({ x, y: h - 0.8, z, s: 7 + rnd() * 5, kind: TREE.palmeira });
        else trees.push({ x, y: h - 2.2, z, s: 7.5 + rnd() * 7, sy: 1.05 + rnd() * 0.35, kind: k < 0.6 ? TREE.canela : TREE.figueira });
    }
    scene.add(plantTrees(trees, { seed: 5 }));
    const mangrove = [];
    const gap = { low: 4.5, medium: 2.6, high: 1.8 }[tier];
    const mangue = (x, z, k) => mangrove.push({ x, y: Math.max(0, landHeight(x, z)) - 0.5, z, s: 5 + rnd() * 4 + k, sy: 1.05 + rnd() * 0.4, kind: rnd() < 0.05 ? TREE.palmeira : TREE.mangue });
    for (let z = -1500; z < 1300; z += gap) {
        for (let r = 0; r < 3; r++) mangue(coastB(z) - 5 - r * 8 - rnd() * 8 - Math.max(0, (fbm2(z / 150, 3.7, 3, 0, 41) - 0.5) * 46), z + rnd() * gap, r * 1.2);
        if (z < -480) mangue(coastA(z) + 8 + rnd() * 26, z, 0);
    }
    for (let i = { low: 3500, medium: 12000, high: 22000 }[tier]; i > 0; i--) {
        const z = -1500 + rnd() * 2800;
        const x = coastB(z) - 34 - rnd() * rnd() * 900;
        mangrove.push({ x, y: landHeight(x, z) + canopy(x, z) - 3.4, z, s: 8 + rnd() * 7, sy: 1 + rnd() * 0.3, kind: rnd() < 0.08 ? TREE.palmeira : TREE.mangue });
    }
    scene.add(plantTrees(mangrove, { seed: 9 }));

    // ---------- estuário ----------
    const ocean = createOcean({
        tier,
        wakes: 2,
        depthGLSL: DEPTH_GLSL,
        deep: 0x17342f,       // mar aberto: verde-petróleo
        shallow: 0x4a4a2e,    // G03: pardo-esverdeado junto ao cais
        scatter: 0x4a7a58,
        deepDepth: 12,
        swash: 0,
        surf: false,
        waveScale: 0.85
    });
    scene.add(ocean.mesh);
    const mirror = createMirror(ctx, ocean, [ocean.mesh, far, sky.dome, clouds.mesh]);

    return {
        sky,
        ocean,
        terrain,
        ready: clouds.ready,
        /** Luz ambiente e reflexos com as nuvens dentro (o céu do filme não muda). */
        bakeEnvironment() {
            clouds.update(0);
            const stage = new THREE.Scene();
            stage.add(sky.dome, clouds.mesh);
            const pmrem = new THREE.PMREMGenerator(renderer);
            scene.environment = pmrem.fromScene(stage, 0, 0.1, 1000).texture;
            pmrem.dispose();
            scene.add(sky.dome, clouds.mesh);
        },
        update(t, dt) {
            sky.update(t, dt);
            updateTrees(t);
            clouds.update(t);
        },
        /** Depois da câmera e dos objetos do quadro. */
        beforeRender(t, camera, dry) {
            ocean.update(t, camera, sky.daylight);
            if (!dry) mirror?.render(camera);
        }
    };
}
