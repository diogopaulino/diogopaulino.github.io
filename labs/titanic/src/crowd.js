/**
 * crowd — gente animada por instância. Um desenho por corpo (homem, mulher, criança) e nível de detalhe.
 *
 * people.bin (gzip): cabeçalho JSON + malhas quantizadas + animação (quaternions de 27 ossos, 8 a 24 qps conforme o movimento).
 * As matrizes de pele ficam numa textura: uma linha por quadro, 27 ossos × 3 texels, e os três corpos lado a lado (cabe em 4096 linhas).
 * O vertex shader lê duas linhas (quadro atual e próximo, ou o movimento anterior durante a troca) e mistura.
 * Roupas: todas as variantes estão na malha; a máscara de bits da pessoa diz quais aparecem. A tinta vem do alfa do atlas.
 */
import * as THREE from 'three';
import { BASE, loadImage } from './assets.js?v=8';

const STRIDE = 20;
const TEX = 81;
const FPS = 24;

export async function loadPeople() {
    const [buf, map, normal, beard] = await Promise.all([
        fetch(BASE + 'people.bin?v=3').then((r) => { if (!r.ok) throw new Error('people.bin ' + r.status); return r.arrayBuffer(); }).then(inflate),
        loadImage('tex/people.webp?v=2', true), loadImage('tex/people_n.webp'), loadImage('tex/beard.webp')
    ]);
    const n = new DataView(buf).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const at = 4 + n;
    const rigs = h.rigs.map((r, ri) => ({
        name: r.name, height: r.height, hip: r.hip, joints: r.joints,
        geos: r.lods.map((l) => {
            const g = new THREE.InstancedBufferGeometry();
            const put = (k, A, o, c, norm) => g.setAttribute(k, new THREE.BufferAttribute(new A(buf, at + o, l.verts * c), c, norm));
            put('position', Int16Array, l.pos, 4, false);
            put('normal', Int8Array, l.nrm, 4, true);
            put('uv', Uint16Array, l.uv, 2, true);
            g.setAttribute('aJ', new THREE.BufferAttribute(new Uint8Array(buf, at + l.joints, l.verts * 4).map((j) => j + ri * 27), 4));
            put('aW', Uint8Array, l.weights, 4, true);
            put('aD', Uint8Array, l.data, 4, false);
            g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at + l.index, l.tris * 3), 1));
            g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
            return g;
        })
    }));
    const clips = {};
    h.clips.forEach((c) => { clips[c.name] = c; });
    const bones = boneTexture(h, rigs, new Int16Array(buf, at + h.quat, h.frames * 27 * 4), new Int16Array(buf, at + h.move, h.frames * 3));
    for (const t of [map, normal, beard]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    /** Tronco num instante de um movimento: giro do quadril (q) e altura dele sobre a origem (p, em tamanho 1). Serve para trocar de movimento sem o corpo saltar. */
    const D = bones.image.data; const hf = THREE.DataUtils.fromHalfFloat; const mt = new THREE.Matrix4();
    const trunk = (c, phase, rig, q, p) => {
        const f = c.once ? Math.round(Math.min(phase, 1) * (c.frames - 1)) : Math.floor(phase * c.frames) % c.frames;
        const o = ((c.start + f) * bones.image.width + rig * TEX) * 4; const g = (k) => hf(D[o + k]); const J = rigs[rig].joints[0];
        mt.set(g(0), g(1), g(2), 0, g(4), g(5), g(6), 0, g(8), g(9), g(10), 0, 0, 0, 0, 1); q.setFromRotationMatrix(mt);
        p.set(...J).applyMatrix4(mt); p.x += g(3); p.y += g(7); p.z += g(11);
    };
    /** Ponto do corpo (em repouso, tamanho 1) levado pelo osso b no mesmo instante: onde está a mão, o ombro. */
    const point = (c, phase, rig, b, p) => {
        const o = ((c.start + Math.floor(phase * c.frames) % c.frames) * bones.image.width + rig * TEX + b * 3) * 4; const g = (k) => hf(D[o + k]); const { x, y, z } = p;
        return p.set(g(0) * x + g(1) * y + g(2) * z + g(3), g(4) * x + g(5) * y + g(6) * z + g(7), g(8) * x + g(9) * y + g(10) * z + g(11));
    };
    return { rigs, clips, frames: h.frames, seat: h.seat, bones, map, normal, beard, trunk, point, bone: Object.fromEntries(h.bones.map((b, i) => [b, i])) };
}

/** gzip sem depender do cabeçalho do servidor: se já veio aberto, passa direto. */
async function inflate(b) {
    const u = new Uint8Array(b, 0, 2);
    if (u[0] !== 0x1f || u[1] !== 0x8b) return b;
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function boneTexture(h, rigs, Q, M) {
    const wide = TEX * rigs.length;
    const out = new Uint16Array(wide * h.frames * 4);
    const half = THREE.DataUtils.toHalfFloat;
    const G = Array.from({ length: 27 }, () => new Float32Array(12));
    const L = new Float32Array(9);
    const seat = new Float32Array(h.frames);                                 // altura do assento e quanto dela já vale (0 em pé, 1 sentado)
    const sits = new Float32Array(h.frames);
    for (const c of h.clips) if (c.seat) for (let i = 0; i < c.frames; i++) { seat[c.start + i] = c.seat; sits[c.start + i] = c.ramp?.[i] ?? 1; }
    rigs.forEach((r, ri) => {
        const J = r.joints;
        for (let f = 0; f < h.frames; f++) {
            for (let b = 0; b < 27; b++) {
                const i = (f * 27 + b) * 4;
                const x = Q[i] / 32767; const y = Q[i + 1] / 32767; const z = Q[i + 2] / 32767; const w = Q[i + 3] / 32767;
                L[0] = 1 - 2 * (y * y + z * z); L[1] = 2 * (x * y - z * w); L[2] = 2 * (x * z + y * w);
                L[3] = 2 * (x * y + z * w); L[4] = 1 - 2 * (x * x + z * z); L[5] = 2 * (y * z - x * w);
                L[6] = 2 * (x * z - y * w); L[7] = 2 * (y * z + x * w); L[8] = 1 - 2 * (x * x + y * y);
                const p = h.parent[b]; const g = G[b];
                if (p < 0) {
                    for (let k = 0; k < 3; k++) { g[k * 4] = L[k * 3]; g[k * 4 + 1] = L[k * 3 + 1]; g[k * 4 + 2] = L[k * 3 + 2]; g[k * 4 + 3] = J[0][k] + M[f * 3 + k] / 8192 * r.hip; }
                    g[7] += (seat[f] - r.hip) * sits[f];
                } else {
                    const P = G[p]; const a = J[b][0] - J[p][0]; const c = J[b][1] - J[p][1]; const d = J[b][2] - J[p][2];
                    for (let k = 0; k < 3; k++) {
                        const o = k * 4;
                        for (let m = 0; m < 3; m++) g[o + m] = P[o] * L[m] + P[o + 1] * L[3 + m] + P[o + 2] * L[6 + m];
                        g[o + 3] = P[o] * a + P[o + 1] * c + P[o + 2] * d + P[o + 3];
                    }
                }
                let o = (f * wide + ri * TEX + b * 3) * 4;
                for (let k = 0; k < 3; k++) {
                    const e = k * 4;
                    out[o++] = half(g[e]); out[o++] = half(g[e + 1]); out[o++] = half(g[e + 2]);
                    out[o++] = half(g[e + 3] - g[e] * J[b][0] - g[e + 1] * J[b][1] - g[e + 2] * J[b][2]);
                }
            }
        }
    });
    const t = new THREE.DataTexture(out, wide, h.frames, THREE.RGBAFormat, THREE.HalfFloatType);
    t.needsUpdate = true;
    return t;
}

const VERT = /* glsl */ `
attribute vec4 aJ, aW, aD, aP, aQ, aA, aC, aM;
uniform highp sampler2D uBones; uniform float uClock;
varying vec3 vTint; varying vec4 vAO;
vec3 qrot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void bone(float j, int row, float w, inout vec4 a, inout vec4 b, inout vec4 c){
    int x = int(j)*3; a += texelFetch(uBones, ivec2(x, row), 0)*w; b += texelFetch(uBones, ivec2(x+1, row), 0)*w; c += texelFetch(uBones, ivec2(x+2, row), 0)*w; }
void blend(int row, float k, inout vec4 a, inout vec4 b, inout vec4 c){
    #if INF == 1
        bone(aJ.x, row, k, a, b, c);
    #elif INF == 2
        float s = k/(aW.x + aW.y); bone(aJ.x, row, aW.x*s, a, b, c); bone(aJ.y, row, aW.y*s, a, b, c);
    #else
        bone(aJ.x, row, aW.x*k, a, b, c); bone(aJ.y, row, aW.y*k, a, b, c); bone(aJ.z, row, aW.z*k, a, b, c); bone(aJ.w, row, aW.w*k, a, b, c);
    #endif
}
vec3 unpack(float v){ return pow(vec3(floor(v/65536.), mod(floor(v/256.), 256.), mod(v, 256.))/255., vec3(2.2)); }
`;
const BEGIN = /* glsl */ `
    vec4 bA = vec4(0.), bB = vec4(0.), bC = vec4(0.);
    int mask = int(aM.x), var = int(aD.z), flag = int(aD.w);
    bool gone = (var > 0 && ((mask >> var) & 1) == 0) || ((flag & 2) != 0 && (mask & 2) != 0) || ((flag & 4) != 0 && (mask & 256) != 0);
    if (!gone) {
        #if INF > 2
            float cut = 1. - aM.w; blend(int(aA.x), (1. - aA.z)*cut, bA, bB, bC); if (aA.z > .001) blend(int(aA.y), aA.z*cut, bA, bB, bC); if (aM.w > .001) blend(int(aM.z), aM.w, bA, bB, bC);
        #else
            blend(int(aM.w > .5 ? aM.z : aA.z > .5 ? aA.y : aA.x), 1., bA, bB, bC);
        #endif
    }
    vec4 pr = vec4(position/16000., 1.);
    // ninguém tem o mesmo rosto: largura, queixo, altura, nariz e mento variam por pessoa; cabelo e chapéu acompanham
    float hy = pr.y - (aM.y < 2. ? 1.606 : aM.y < 4. ? 1.475 : 1.22), head = smoothstep(-.1, -.03, hy);
    if (head > 0.) {
        vec4 own = fract(aP.w*97.31*vec4(3.7, 11.3, 23.1, 41.7)) - .5;
        pr.x *= 1. + head*(own.x*.11 + own.y*.17*(1. - smoothstep(-.07, .05, hy)));
        pr.y += head*(hy + .09)*own.z*.12;
        pr.z += step(.09, pr.z)*(own.w*.016*exp(-pr.x*pr.x*4e3 - hy*hy*1.6e3) + own.y*.014*exp(-(hy + .068)*(hy + .068)*2.2e3));
    }
    vec3 crowdP = gone ? vec3(0.) : aP.xyz + qrot(aQ, vec3(dot(bA, pr), dot(bB, pr), dot(bC, pr))*aP.w);`;

/**
 * `dyed` = quanto da cor da pessoa entra no ponto. Fios menos contrastados: o ladrilho do cabelo alterna claro e escuro demais e vira listra nos grisalhos.
 * No rosto, a borda dos fios (sobrancelha, linha do cabelo) escurece antes de clarear, senão sobra uma franja cinza; a pele perde um quinto da saturação.
 */
const STRANDS = `float dyed = clamp((1. - px.a)/.75, 0., 1.);
    if (vMapUv.y < .25) { px.rgb = mix(mix(vec3(dot(px.rgb, vec3(.3, .55, .15))), px.rgb, .8), mix(vec3(.55), px.rgb, .42), dyed); vec2 ft = fract(vMapUv*4.); dyed = smoothstep(0., .5, dyed)*(1. - .16*step(.41, ft.x)*step(ft.x, .58)*step(.33, ft.y)*step(ft.y, .69)); float lid = smoothstep(.53, .56, ft.x)*(1. - smoothstep(.6, .63, ft.x))*(1. - dyed); px.rgb = mix(px.rgb, max(px.rgb, vec3(.5, .27, .17)), lid*.7); }
    else if (vMapUv.x > .25 && vMapUv.x < .375 && vMapUv.y > .75 && vMapUv.y < .875) px.rgb = mix(vec3(.55), px.rgb, .42);
    `;
/** Foguista em mangas de camisa: o paletó do atlas vira algodão encardido, sem gravata. */
const SHIRT = ' if (vAO.w > 2.5 && vMapUv.y < .397) diffuseColor.rgb = vec3(.215, .19, .155)*(px.a > .95 ? 1. : px.r*1.55)*(.72 + .4*sin(vMapUv.x*71. + vAO.z)*sin(vMapUv.y*83. + vAO.z*.7));';

/**
 * Rosto de perto. Pele com brilho próprio, barba e bigode pintados nos fios (beard.webp, por pessoa) e olhos calculados:
 * íris com cor e anel de cada um, e piscada de 0,15 s a cada 3 a 6 s. Ladrilhos do atlas: rosto na faixa de cima, olhos em (5, 9)/16.
 */
const FACE = /* glsl */ `
    float skin = 0.; vec2 ev = vMapUv*16. - vec2(5., 9.); float who = fract(vAO.z*7.13);
    if (vMapUv.y < .25) {
        skin = step(.98, px.a);
        if (vAO.w > .5 && vMapUv.x < .5) { vec3 b = texture2D(uBeard, fract(vMapUv*4.)).rgb; float h = vAO.w > 1.5 ? b.g : b.r; diffuseColor.rgb = mix(diffuseColor.rgb, vTint*(.22 + .5*b.b), h*.94); skin *= 1. - h; }
    } else if (ev.x > 0. && ev.y > 0. && ev.x < 1. && ev.y < 1.) {
        skin = 2.; float r = min(length(ev - vec2(.289, .709)), length(ev - vec2(.705, .297)))/.113;
        vec3 iris = who < .5 ? vec3(.075, .032, .014) : who < .72 ? vec3(.1, .19, .27) : who < .88 ? vec3(.11, .15, .07) : vec3(.13, .16, .18);
        iris *= .55 + .75*smoothstep(.3, .85, r); iris *= 1. - .75*smoothstep(.8, 1., r); iris *= smoothstep(.34, .42, r);
        diffuseColor.rgb = mix(iris, vec3(.56, .5, .46)*(1. - .22*smoothstep(1.2, 2.2, r)), smoothstep(.94, 1.06, r));
        float beat = fract(uClock/(3. + 3.*who) + vAO.z); if (beat > .965) { diffuseColor.rgb = vec3(.4, .2, .125); skin = 1.; }
    }`;

/**
 * Desenho imediato: begin(câmera) → add(...) por pessoa → end().
 * Limiares de detalhe em "altura na tela": distância × tan(fov/2).
 * wrap(shader): acréscimo ao material, para quem está num cômodo que alaga (flood.js).
 */
export function createCrowd(lib, { max = 2400, tier = 'high', uniforms = {}, wrap = null } = {}) {
    const group = new THREE.Group();
    const lims = { high: [2.6, 9, 34], medium: [2.3, 7, 25], low: [2.1, 5.5, 18] }[tier] ?? [1.9, 6.5, 24];
    const caps = [Math.min(max, tier === 'low' ? 30 : 90), Math.min(max, tier === 'low' ? 160 : 420), max, max];
    const U = { uBones: { value: lib.bones }, uLamp: { value: new THREE.Color(1, .72, .42) }, uClock: { value: 0 }, uBeard: { value: lib.beard }, ...uniforms };
    const inf = [4, 4, 2, 1];
    const mats = inf.map((k) => {
        const m = new THREE.MeshStandardMaterial({ map: lib.map, roughness: .86, side: k > 2 ? THREE.DoubleSide : THREE.FrontSide });
        if (k > 2) { m.normalMap = lib.normal; m.normalScale.setScalar(.8); }
        m.defines = { ...m.defines, INF: k };
        m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, U);
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)
                .replace('#include <uv_vertex>', `#include <uv_vertex>
                    if ((int(aD.w) & 1) != 0) { vMapUv.x += mod(aM.y, 2.)*.25;
                    #ifdef USE_NORMALMAP
                        vNormalMapUv.x += mod(aM.y, 2.)*.25;
                    #endif
                    }`)
                .replace('#include <beginnormal_vertex>', `${BEGIN}
                    vec3 objectNormal = qrot(aQ, vec3(dot(bA.xyz, normal), dot(bB.xyz, normal), dot(bC.xyz, normal)));
                    float sl = aD.y; vTint = sl < .5 ? vec3(1.) : unpack(sl < 1.5 ? aC.x : sl < 2.5 ? aC.y : sl < 3.5 ? aC.z : aC.w);
                    vAO = vec4(aD.x/255., aA.w*(.45 + .55*clamp(objectNormal.y*.6 + .5, 0., 1.)), aP.w*97.31, ((mask >> 9) & 1) != 0 ? 2. : ((mask >> 6) & 1) != 0 ? 1. : 0.);
                    if ((flag & 1) != 0) vAO.x = max(vAO.x, .62);                  // a sombra da pálpebra de dentro não vaza para fora do olho
                    if (aD.w < .5 && sl < 3.5) vAO.w = 0.;
                    if (sl > .5 && sl < 1.5 && ((mask >> 10) & 1) != 0) vAO.w = 3.;`)
                .replace('#include <begin_vertex>', 'vec3 transformed = crowdP;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec4 vAO; uniform vec3 uLamp; uniform float uClock;' + (k > 2 ? ' uniform sampler2D uBeard;' : ''))
                .replace('#include <map_fragment>', 'vec4 px = texture2D(map, vMapUv); ' + STRANDS + 'diffuseColor = vec4(px.rgb*mix(mix(vec3(.88, .8, .75), vec3(1.05, 1.04, 1.04), fract(vAO.z*5.3)), vTint, dyed), 1.);' + SHIRT + (k > 2 ? FACE : ''))
                .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (k > 2 ? '\nroughnessFactor = mix(roughnessFactor, skin > 1.5 ? .1 : .56, min(skin, 1.));' : ''))
                .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance += uLamp*vAO.y;')
                .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vAO.x; reflectedLight.indirectSpecular *= vAO.x*vAO.x; reflectedLight.directDiffuse *= mix(.55, 1., vAO.x);');
            wrap?.(s);
        };
        m.customProgramCacheKey = () => 'crowd' + k + (wrap ? 'w' : '');
        return m;
    });
    const depth = [0, 1].map(() => {
        const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        m.defines = { INF: 2 };
        m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, U);
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', `${BEGIN}\nvec3 transformed = crowdP;`);
        };
        m.customProgramCacheKey = () => 'crowdDepth';
        return m;
    });
    const slots = lib.rigs.map((r) => r.geos.map((src, l) => {
        const g = new THREE.InstancedBufferGeometry();
        g.index = src.index;
        for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
        g.boundingSphere = src.boundingSphere;
        const data = new Float32Array(caps[l] * STRIDE);
        const ib = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
        [['aP', 4, 0], ['aQ', 4, 4], ['aA', 4, 8], ['aC', 4, 12], ['aM', 4, 16]].forEach(([k, n, o]) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, n, o)));
        g.instanceCount = 0;
        const m = new THREE.Mesh(g, mats[l]);
        m.frustumCulled = false;
        m.castShadow = l < 2 && tier !== 'low';
        m.receiveShadow = l < 2;
        if (m.castShadow) m.customDepthMaterial = depth[l];
        group.add(m);
        return { m, g, data, ib, n: 0, cap: caps[l] };
    }));
    const fr = new THREE.Frustum();
    const pm = new THREE.Matrix4();
    const cam = new THREE.Vector3();
    let kFov = 1;
    let far = 1e9;
    const stats = { drawn: 0, tris: 0 };
    return {
        group, stats, lib, uniforms: U,
        begin(camera, height = 900) {
            U.uClock.value = performance.now() / 1000 % 3600;
            pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            fr.setFromProjectionMatrix(pm);
            camera.getWorldPosition(cam);
            kFov = 1 / camera.projectionMatrix.elements[5];
            far = height * .85 / (1.3 * kFov);
            for (const r of slots) for (const s of r) s.n = 0;
            stats.drawn = 0; stats.tris = 0;
        },
        /**
         * look: { rig, scale, tint: Float32Array(4), mask, face }; anim: { clip, phase, prev, prevPhase, mix }.
         * lamp: luz artificial recebida (0–1). Devolve o nível usado ou −1 se fora da tela.
         */
        add(look, x, y, z, qx, qy, qz, qw, anim, lamp = 0, shadowOnly = false) {
            const p = fr.planes;
            for (let i = 0; i < 6; i++) { const n = p[i]; if (n.normal.x * x + n.normal.y * (y + .9) + n.normal.z * z + n.constant < (shadowOnly ? -14 : -1.6)) return -1; }
            const d = Math.hypot(x - cam.x, y + .9 - cam.y, z - cam.z);
            if (d > far) return -1;
            const k = d * kFov;
            let l = k < lims[0] ? 0 : k < lims[1] ? 1 : k < lims[2] ? 2 : 3;
            const r = slots[look.rig];
            while (l < 3 && r[l].n >= r[l].cap) l++;
            const s = r[l];
            if (s.n >= s.cap) return -1;
            const o = s.n++ * STRIDE; const D = s.data;
            D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = look.scale;
            D[o + 4] = qx; D[o + 5] = qy; D[o + 6] = qz; D[o + 7] = qw;
            // movimento de uma vez só vai do primeiro ao último quadro e para; os outros dão a volta
            const c = anim.clip; const n = c.frames; const f = c.once ? Math.min(anim.phase, 1) * (n - 1) : anim.phase * n; const i0 = Math.floor(f) % n;
            D[o + 8] = c.start + i0;
            D[o + 9] = c.start + (c.once ? Math.min(i0 + 1, n - 1) : (i0 + 1) % n); D[o + 10] = f - Math.floor(f);
            // o movimento anterior sai de cena parado no quadro em que estava, com entrada e saída suaves
            if (anim.mix > .001) { const q = anim.prev; const e = anim.mix; D[o + 18] = q.start + (q.once ? Math.round(Math.min(anim.prevPhase, 1) * (q.frames - 1)) : Math.floor(anim.prevPhase * q.frames) % q.frames); D[o + 19] = e * e * (3 - 2 * e); } else D[o + 19] = 0;
            D[o + 11] = lamp;
            D[o + 12] = look.tint[0]; D[o + 13] = look.tint[1]; D[o + 14] = look.tint[2]; D[o + 15] = look.tint[3];
            D[o + 16] = look.mask; D[o + 17] = look.face + 2 * look.rig;
            stats.drawn++;
            return l;
        },
        end() {
            for (const r of slots) for (const s of r) {
                s.g.instanceCount = s.n;
                s.m.visible = s.n > 0;
                stats.tris += s.n * s.g.index.count / 3;
                if (!s.n) continue;
                s.ib.clearUpdateRanges();
                s.ib.addUpdateRange(0, s.n * STRIDE);
                s.ib.needsUpdate = true;
            }
        },
        dispose() { mats.forEach((m) => m.dispose()); depth.forEach((m) => m.dispose()); }
    };
}

// ---------------------------------------------------------------- guarda-roupa de 1912
const hex = (c) => ((c >> 16) & 255) * 65536 + ((c >> 8) & 255) * 256 + (c & 255);
// os tiles têm cinza médio ≈ 0,65: a cor sobe na mesma proporção
const dye = (c, k = 1) => { const f = (v) => Math.min(255, Math.round(v * 1.18 * k)); return hex((f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255)); };
const SUIT1 = [0x22242b, 0x2b2c30, 0x1d2230, 0x35322f, 0x3a3d44];
const SUIT3 = [0x3b3127, 0x2c2a2a, 0x43392c, 0x4a4234, 0x2f3540, 0x33302b, 0x51432f];
const COATS = [0x24252a, 0x2e2722, 0x3a3027, 0x41392f, 0x1c2430, 0x4b4437, 0x2a2f2b];
const GOWN1 = [0x39435c, 0x54314a, 0x6d5a70, 0x2f4a49, 0x7a6b58, 0x8d8a92, 0x5d2f35, 0x4a4b5e, 0x9a8a78];
const GOWN3 = [0x3a3430, 0x4a3b30, 0x2e3642, 0x4d4a43, 0x3d2c2c, 0x34402f, 0x5a4c3d];
const FUR = [0x3b2d26, 0x24222a, 0x4d3a30, 0x2a3040, 0x5b4a40];
const HAIR = [0x2b1c12, 0x3a2517, 0x1a1210, 0x5a3b22, 0x6d4a2a, 0x8a6236, 0x453a33, 0x8b8680];
const STRAW = [0x2b2624, 0xa8957a, 0x3a2f38, 0x54433a, 0x1f2430, 0xc0b49c];

/**
 * Aparência de uma pessoa: kind 'm' | 'w' | 'c', cls 1 | 2 | 3 | 'crew' | 'officer' | 'stoker' | 'steward' | 'band' | 'dock', r = função de sorteio 0–1.
 * belt: colete salva-vidas; night: casaco e chapéu de noite.
 */
export function wardrobe(kind, cls, r) {
    const pick = (l) => l[Math.floor(r() * l.length) % l.length];
    const tint = new Float32Array(4);
    let mask = 0;
    let scale = 1;
    const bit = (n) => { mask |= 1 << n; };
    tint[3] = dye(pick(HAIR), 1.25);
    if (kind === 'm') {
        scale = .955 + r() * .1;
        const first = cls === 1; const third = cls === 3 || cls === 'dock';
        tint[0] = dye(pick(third ? SUIT3 : SUIT1));
        tint[1] = dye(pick(COATS));
        tint[2] = dye(0x1b1a1b);
        if (cls === 'crew') { tint[0] = dye(0x1c2333); tint[1] = dye(0x1c2333); if (r() < .7) bit(4); tint[2] = dye(0x1c2333); } else if (cls === 'officer') { tint[0] = dye(0x141a28); tint[1] = dye(0x141a28); bit(1); bit(5); tint[2] = dye(0x141a28); } else if (cls === 'stoker') { tint[0] = dye(0x2d2a27); bit(10); if (r() < .5) { bit(4); tint[2] = dye(0x2a2826); } } else if (cls === 'steward') tint[0] = dye(0x23262d); else if (cls === 'band') tint[0] = dye(0x20242f); else {
            if (r() < (first ? .62 : third ? .38 : .5)) bit(1);
            const h = r();
            if (first) { if (h < .5) bit(2); else if (h < .62) bit(3); else if (h < .78) { bit(4); tint[2] = dye(pick(SUIT3)); } } else if (third) { if (h < .68) { bit(4); tint[2] = dye(pick(SUIT3)); } else if (h < .82) bit(2); } else if (h < .55) bit(2); else if (h < .82) { bit(4); tint[2] = dye(pick(SUIT3)); }
        }
        if (r() < (cls === 'steward' || cls === 'band' ? .1 : .42)) bit(6);
        else if (third && r() < .16) bit(9);
    } else if (kind === 'w') {
        scale = .95 + r() * .1;
        const first = cls === 1; const third = cls === 3 || cls === 'dock';
        tint[0] = dye(pick(third ? GOWN3 : GOWN1)); tint[1] = dye(pick(third ? COATS : FUR)); tint[2] = dye(pick(STRAW), 1.1);
        if (cls === 'crew' || cls === 'steward') tint[0] = dye(0x20242c); else {
            const h = r();
            if (r() < (first ? .72 : .5)) { bit(1); if (first && r() < .7) bit(9); } else if (third && r() < .6) { bit(6); tint[2] = dye(pick([0x4a2c2a, 0x2c3a34, 0x54483a, 0x2f2f3a])); }
            if (third) { if (h < .55) { bit(8); if (!(mask & 64)) tint[2] = dye(pick([0x6a4038, 0x8a7a62, 0x3a4a52, 0x4c3a34])); } } else if (h < .6) bit(3); else if (h < .85) bit(4);
        }
    } else {
        scale = .72 + r() * .32;
        tint[0] = dye(pick([0x2c3548, 0x5a3a34, 0x4a4334, 0x3c4a3a, 0x6b5a48]));
        tint[2] = dye(pick([0x33302c, 0x6a4038, 0x54483a]));
        if (r() < .5) bit(4); else bit(8);
    }
    return { rig: kind === 'm' ? 0 : kind === 'w' ? 1 : 2, scale, tint, mask, face: kind === 'm' && r() < .5 ? 1 : 0, bare: mask };
}
export const BELT = 1 << 7;
/** Dentro do navio: sem sobretudo nem pele; chapéu só para as senhoras no chá e bonés da terceira classe. `dinner`: à mesa, ninguém de chapéu. */
export function indoors(look, kind, cls, r, dinner = false) {
    const hats = 1 << 2 | 1 << 3 | 1 << 4;
    let off = 1 << 1;
    if (kind === 'w') { off |= 1 << 9; if (dinner || r() < .5) off |= hats; if (r() < .6) off |= 1 << 8; } else if (kind === 'm') { if (typeof cls === 'number' && (cls !== 3 || r() < .6)) off |= hats; if (dinner) off |= 1 << 5; }
    look.mask &= ~off;
    look.bare = look.mask;
    return look;
}
