/**
 * Cidades procedurais: malha de quadras, fachadas em shader, tráfego, água, relevo e marcos.
 *
 * Custo: todos os prédios saem em poucos draw calls (InstancedMesh). Janelas, salas acesas e
 * vitrines são calculadas no fragmento, em metros, então a fachada mantém a escala em qualquer
 * tamanho de prédio. A largura do pixel (fwidth) dissolve a grade na média ao longe: sem isso,
 * milhares de janelas distantes cintilam.
 *
 * ENERGIA: `power[0..7]` multiplica as luzes de cada bairro. O apagão do Rio só mexe nesse vetor.
 */
import * as THREE from 'three';
import { seeded, clamp, lerp, smoothstep, noise2, fbm2, GLSL_NOISE, disposeObject } from '../../shared/gfx/core.js';
import { containers } from './ships.js';

const CELL = 110;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function matrix(x, y, z, sx, sy, sz, ry = 0) {
    _q.setFromAxisAngle(UP, ry);
    return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Caixa de 1 m com a base em y = 0. */
function unitBox() {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    return g;
}

/** Telhado de mansarda: tronco de pirâmide com 72 % da base no topo. */
function mansard() {
    const g = unitBox();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > 0.5) p.setXYZ(i, p.getX(i) * 0.8, 1, p.getZ(i) * 0.8);
    }
    g.computeVertexNormals();
    return g;
}

function facadeMaterial(shared, cfg, rich) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
    mat.customProgramCacheKey = () => `boreal-facade-${rich ? 1 : 0}`;
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, shared, { uGlass: { value: new THREE.Color(cfg.glass) }, uNeon: { value: cfg.neon } });
        s.vertexShader = s.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aFacade;
                attribute float aBase;
                varying vec3 vFp; flat varying vec3 vFn; flat varying vec4 vFa; varying vec3 vFv; flat varying float vFh;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vec3 fs = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
                vFp = vec3(position.x * fs.x, position.y * fs.y + aBase, position.z * fs.z);
                vFn = normal; vFa = aFacade; vFh = fs.y + aBase;
                vec3 wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
                vFv = transpose(mat3(instanceMatrix[0].xyz / fs.x, instanceMatrix[1].xyz / fs.y, instanceMatrix[2].xyz / fs.z)) * (wp - cameraPosition);`);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uPower[8]; uniform vec3 uGlass; uniform float uNeon; uniform float uNight; uniform float uTime;
                uniform float uLit;
                varying vec3 vFp; flat varying vec3 vFn; flat varying vec4 vFa; varying vec3 vFv; flat varying float vFh;
                ${GLSL_NOISE}
                vec3 fEmis; float fRough; float fMetal; vec2 fBump;
                float fBox(vec2 p, vec2 a, vec2 b, float w) {
                    vec2 q = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p));
                    return q.x * q.y;
                }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                fEmis = vec3(0.0); fRough = 0.86; fMetal = 0.0; fBump = vec2(0.0);
                float pw = uPower[int(vFa.z + 0.5)];
                float stain = gfxNoise(vec2(vFp.x + vFp.z, vFp.y * 0.12) * 0.55 + vFa.y * 91.0);
                diffuseColor.rgb *= 0.78 + 0.3 * stain;
                if (abs(vFn.y) < 0.6) {
                    bool sideX = abs(vFn.x) > 0.5;
                    vec2 p = sideX ? vec2(-vFp.z * sign(vFn.x), vFp.y) : vec2(vFp.x * sign(vFn.z), vFp.y);
                    vec3 rd = normalize(vec3(sideX ? -vFv.z * sign(vFn.x) : vFv.x * sign(vFn.z), vFv.y,
                        -abs(sideX ? vFv.x : vFv.z)));
                    float st = vFa.x;
                    vec2 cs = st < 0.5 ? vec2(3.4, 3.4) : st < 1.5 ? vec2(1.9, 3.8) : st < 2.5 ? vec2(3.1, 3.1) : vec2(2.9, 3.7);
                    vec4 wr = st < 0.5 ? vec4(0.03, 0.34, 0.97, 0.88) : st < 1.5 ? vec4(0.045, 0.05, 0.955, 0.97)
                        : st < 2.5 ? vec4(0.2, 0.26, 0.8, 0.84) : vec4(0.27, 0.06, 0.73, 0.8);
                    vec2 g = p / cs + vec2(floor(vFa.y * 37.0), 0.0);
                    vec2 id = floor(g); vec2 f = fract(g);
                    vec2 fw = fwidth(g);
                    float w = max(fw.x, fw.y);
                    float near = 1.0 - smoothstep(0.28, 0.95, w);
                    float cover = (wr.z - wr.x) * (wr.w - wr.y);
                    float win = mix(cover, fBox(f, wr.xy, wr.zw, clamp(w, 0.012, 0.3)), near);
                    float top = smoothstep(vFh - 0.4, vFh - 1.4, vFp.y);
                    win *= top;
                    float rnd = gfxHash(id + vFa.y * 57.0);
                    float rnd2 = gfxHash(id * 1.7 + 11.3 + vFa.y * 13.0);
                    // laje e montante
                    float slab = (1.0 - smoothstep(0.03, 0.06 + w, f.y)) * near;
                    diffuseColor.rgb *= 1.0 - 0.32 * slab;
                    if (st > 2.5) {
                        // sacadas corridas no 2.º e no 5.º piso
                        float fl = mod(id.y, 7.0);
                        float rail = (fl == 2.0 || fl == 5.0) ? fBox(f, vec2(-1.0, 0.02), vec2(2.0, 0.27), 0.02 + w) : 0.0;
                        float bars = mix(0.55, step(0.5, fract(p.x * 7.0)), 1.0 - smoothstep(0.01, 0.06, fw.x));
                        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035), rail * near * (0.35 + 0.6 * bars));
                        win *= 1.0 - rail * bars * near;
                        // junta horizontal da pedra
                        diffuseColor.rgb *= 1.0 - 0.1 * near * (1.0 - smoothstep(0.02, 0.08, abs(fract(p.y * 1.6) - 0.5)));
                    }
                    // sala por trás do vidro: paralaxe de caixa (1 célula de fundo)
                    vec3 room = vec3(0.55);
                    float back = 0.5;
                    #ifdef RICH
                    {
                        vec3 ro = vec3(f, 0.0);
                        vec3 d = vec3(rd.x / cs.x, rd.y / cs.y, rd.z / 4.5);
                        vec2 ds = mix(vec2(-1.0), vec2(1.0), step(0.0, d.xy)) * max(abs(d.xy), 1e-4);
                        vec3 t3 = vec3((step(0.0, d.xy) - ro.xy) / ds, -1.0 / min(d.z, -1e-4));
                        float t = min(t3.x, min(t3.y, t3.z));
                        vec3 h = ro + d * t;
                        back = 0.35 + 0.65 * exp(h.z * 0.9);
                        room = t3.y < t3.x && t3.y < t3.z ? (d.y > 0.0 ? vec3(1.25) : vec3(0.28, 0.22, 0.18)) : vec3(0.72, 0.68, 0.62);
                        // móveis em silhueta
                        room *= 1.0 - 0.55 * step(h.y, 0.25 + 0.3 * gfxHash(id + 3.0)) * step(0.35, fract(h.x * 1.7 + rnd * 5.0));
                    }
                    #endif
                    float curtain = step(0.62, rnd2) * step(f.x, wr.x + (wr.z - wr.x) * (0.25 + 0.6 * rnd));
                    float lit = step(1.0 - uLit * vFa.w, rnd);
                    lit = mix(uLit * vFa.w, lit, near);
                    vec3 warm = mix(vec3(1.0, 0.62, 0.3), vec3(0.8, 0.9, 1.0), step(0.72, rnd2));
                    vec3 inside = warm * mix(room * back, vec3(0.75, 0.6, 0.45), curtain * 0.7) * (0.55 + 0.9 * fract(rnd * 17.0));
                    float glassy = win * (1.0 - curtain * 0.5);
                    diffuseColor.rgb = mix(diffuseColor.rgb, uGlass * (0.35 + 0.5 * rnd2), win);
                    fRough = mix(fRough, 0.09 + 0.12 * rnd2, glassy);
                    fMetal = mix(0.0, 0.55, glassy);
                    fEmis += inside * win * lit * pw * (0.12 + 1.15 * uNight);
                    fBump = (vec2(rnd, rnd2) - 0.5) * 0.05 * glassy * near;
                    // térreo: vitrine e marquise
                    if (vFp.y < 4.4) {
                        vec2 sf = vec2(fract(p.x / 6.4), vFp.y / 4.4);
                        float shop = fBox(sf, vec2(0.05, 0.08), vec2(0.95, 0.72), 0.02);
                        float sid = gfxHash(vec2(floor(p.x / 6.4), vFa.y * 77.0));
                        vec3 sc = mix(vec3(1.0, 0.75, 0.46), 0.5 + 0.5 * cos(6.283 * (sid + vec3(0.0, 0.33, 0.67))), 0.25 + 0.5 * uNeon);
                        diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, vec3(0.04), shop);
                        fEmis = sc * shop * step(0.25, sid) * pw * (0.15 + 1.5 * uNight) * (0.5 + 0.5 * gfxNoise(p * 2.3));
                        fRough = mix(0.8, 0.12, shop);
                        float marq = fBox(sf, vec2(-1.0, 0.76), vec2(2.0, 0.92), 0.02);
                        fEmis += sc * marq * pw * uNight * 0.5 * (0.6 + uNeon);
                    }
                } else {
                    // cobertura: manta, manchas e guarda-corpo
                    float r = gfxFbm(vFp.xz * 0.35 + vFa.y * 40.0);
                    diffuseColor.rgb = mix(diffuseColor.rgb * 0.55, vec3(0.2, 0.2, 0.21), 0.6) * (0.65 + 0.7 * r);
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                normal = normalize(normal + vec3(fBump, 0.0));`)
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEmis;');
        if (rich) s.fragmentShader = '#define RICH\n' + s.fragmentShader;
    };
    return mat;
}

function groundMaterial(shared, cfg) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    mat.customProgramCacheKey = () => 'boreal-ground-' + cfg.landmark;
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, shared, {
            uGrid: { value: new THREE.Vector4(cfg.bx + cfg.road, cfg.bz + cfg.road, cfg.road, cfg.radius) },
            uAsphalt: { value: new THREE.Color(cfg.ground) }, uSand: { value: cfg.landmark === 'rio' ? 1 : 0 },
            uNeon: { value: cfg.neon }
        });
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vG;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(position, 1.0)).xz;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec2 vG; uniform vec4 uGrid; uniform vec3 uAsphalt; uniform float uSand; uniform float uNight;
                uniform float uPower[8]; uniform float uNeon;
                ${GLSL_NOISE}
                vec3 gEmis; float gRough;
                float shore(vec2 p) { return ${cfg.shore.glsl}; }`)
            .replace('#include <color_fragment>', `
                float sh = shore(vG);
                if (sh < 0.0) discard;
                gEmis = vec3(0.0); gRough = 0.94;
                vec2 pitch = uGrid.xy; float rw = uGrid.z * 0.5;
                vec2 c = mod(vG + pitch * 0.5, pitch) - pitch * 0.5;       // 0 no eixo da rua
                vec2 ac = abs(c);
                float px = max(fwidth(vG.x), fwidth(vG.y));
                float fine = 1.0 - smoothstep(0.12, 0.6, px);
                float n = gfxFbm(vG * 0.09); float n2 = gfxNoise(vG * 3.1);
                bool rx = ac.x < rw; bool rz = ac.y < rw;
                float walk = 3.6;
                vec3 col;
                float far = smoothstep(uGrid.w * 0.96, uGrid.w * 1.06, length(vG));
                if (rx || rz) {
                    col = uAsphalt * (0.55 + 0.3 * n + 0.12 * n2);
                    gRough = 0.74 + 0.2 * n;
                    bool cross = rx && rz;
                    float across = rx ? c.x : c.y; float along = rx ? c.y : c.x;
                    float half_ = rw - walk;
                    if (!cross) {
                        if (abs(across) > half_) {
                            col = vec3(0.36, 0.35, 0.33) * (0.75 + 0.3 * n);
                            vec2 tl = abs(fract(vG * 0.7) - 0.5);
                            col *= 1.0 - 0.16 * fine * step(0.46, max(tl.x, tl.y));
                        } else {
                            float w = max(0.09, px * 0.6);
                            float mid = 1.0 - smoothstep(w, w * 2.0, abs(abs(across) - 0.22));
                            float lane = (1.0 - smoothstep(w, w * 2.0, abs(abs(across) - half_ * 0.5))) * step(0.5, fract(along / 7.0));
                            col = mix(col, vec3(0.78, 0.62, 0.2), mid * 0.75 * (1.0 - smoothstep(0.3, 1.4, px)));
                            col = mix(col, vec3(0.75), lane * 0.7 * (1.0 - smoothstep(0.3, 1.4, px)));
                            float edge = (rx ? pitch.y : pitch.x) * 0.5 - 0.0;
                            float toCross = abs(along) - rw;
                            float zebra = step(1.0, toCross) * step(toCross, 4.2) * step(0.5, fract(across * 0.85));
                            col = mix(col, vec3(0.72), zebra * 0.75 * (1.0 - smoothstep(0.3, 1.2, px)));
                        }
                    }
                    // poças de luz dos postes, duas fileiras alternadas
                    float per = 26.0;
                    vec2 lp = vec2(abs(abs(across) - (half_ + 0.6)), abs(fract(along / per + (across > 0.0 ? 0.5 : 0.0)) - 0.5) * per);
                    float pool = exp(-dot(lp, lp) * 0.012);
                    float district = clamp(floor((vG.x + uGrid.w) / (uGrid.w * 2.0) * 5.0), 0.0, 4.0);
                    float pw = uPower[int(district)];
                    vec3 lamp = mix(vec3(1.0, 0.6, 0.26), vec3(0.72, 0.84, 1.0), uNeon * 0.7);
                    gEmis += lamp * col * pool * uNight * pw * 5.5;
                } else {
                    vec2 b = floor((vG + 0.0) / pitch);
                    float park = step(gfxHash(b * 1.37 + 4.1), 0.0);
                    col = mix(vec3(0.27, 0.27, 0.26), vec3(0.12, 0.17, 0.07), smoothstep(0.42, 0.6, n)) * (0.7 + 0.5 * n2);
                }
                // fora da malha detalhada: manchas de bairros e vegetação
                vec3 sub = mix(vec3(0.27, 0.25, 0.22), vec3(0.1, 0.145, 0.065), smoothstep(0.4, 0.62, gfxFbm(vG * 0.006)));
                col = mix(col, sub * (0.6 + 0.8 * n), far);
                float beach = (1.0 - smoothstep(26.0, 44.0, sh)) * uSand;
                col = mix(col, vec3(0.76, 0.66, 0.48) * (0.8 + 0.3 * n), beach);
                gEmis *= (1.0 - far) * (1.0 - beach);
                float wet = 1.0 - smoothstep(0.0, 7.0, sh);
                col *= 1.0 - 0.45 * wet; gRough = mix(gRough, 0.25, wet * uSand);
                diffuseColor.rgb = col;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmis;');
    };
    return mat;
}

/** Plataforma de gelo: neve com sulcos de vento, placas polidas e fendas azuis. */
function iceMaterial(shared) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    mat.customProgramCacheKey = () => 'boreal-ice';
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, shared);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(position, 1.0)).xz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                varying vec2 vG; float iRough; float iFine;
                ${GLSL_NOISE}
                float drift(vec2 p) { return gfxFbm(p * vec2(0.035, 0.14) + gfxNoise(p * 0.02) * 2.0) + 0.3 * gfxNoise(p * vec2(0.5, 1.7)); }`)
            .replace('#include <color_fragment>', `
                float px = max(fwidth(vG.x), fwidth(vG.y));
                iFine = 1.0 - smoothstep(0.3, 2.5, px);
                float n = gfxFbm(vG * 0.012);
                float bare = smoothstep(0.52, 0.6, n) * (0.55 + 0.45 * gfxFbm(vG * 0.09));
                vec2 q = vG * 0.02 + gfxFbm(vG * 0.03) * 1.4;
                float crack = 1.0 - smoothstep(0.0, 0.02 + px * 0.02, abs(gfxNoise(q) - 0.5));
                float fine = 1.0 - smoothstep(0.0, 0.03 + px * 0.1, abs(gfxNoise(vG * 0.13 + 7.0) - 0.5));
                vec3 snow = vec3(0.84, 0.89, 0.95) * (0.82 + 0.2 * gfxNoise(vG * 1.3));
                vec3 glaze = mix(vec3(0.16, 0.36, 0.46), vec3(0.42, 0.63, 0.72), gfxFbm(vG * 0.05));
                glaze = mix(glaze, vec3(0.85, 0.93, 0.97), fine * 0.22 * iFine * gfxNoise(vG * 0.05 + 3.0));
                diffuseColor.rgb = mix(snow, glaze, bare);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.16, 0.26), crack * 0.75 * bare);
                iRough = mix(0.86, 0.13, bare);`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = iRough;')
            .replace('#include <normal_fragment_maps>', `{
                float e = 0.35; float h0 = drift(vG); float k = 0.5 * iFine * (iRough + 0.05);
                vec3 wn = normalize(vec3((h0 - drift(vG + vec2(e, 0.0))) * k / e, 1.0, (h0 - drift(vG + vec2(0.0, e))) * k / e));
                normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
            }`);
    };
    return mat;
}

function waterMaterial(shared) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b2a36, roughness: 0.1, metalness: 0.05, envMapIntensity: 1.2 });
    mat.customProgramCacheKey = () => 'boreal-water';
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, shared);
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vW; uniform float uTime, uStorm;
                ${GLSL_NOISE}
                float wh(vec2 p) {
                    return gfxNoise(p * 0.11 + uTime * vec2(0.35, 0.2)) * 0.6 + gfxNoise(p * 0.31 - uTime * vec2(0.2, 0.5)) * 0.28
                        + gfxNoise(p * 0.9 + uTime * 0.8) * 0.12;
                }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                if (uStorm > 0.0) {
                    float far = 1.0 - smoothstep(120.0, 700.0, length(vW - cameraPosition));
                    float crest = smoothstep(0.6, 0.78, gfxNoise(vW.xz * vec2(0.045, 0.1) + uTime * vec2(0.22, 0.34)));
                    float lace = smoothstep(0.45, 0.8, gfxFbm(vW.xz * 0.55 + uTime * 0.25));
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.7, 0.74), crest * lace * 0.75 * uStorm * far);
                }`)
            .replace('#include <normal_fragment_maps>', `
                {
                    float dist = length(vW - cameraPosition);
                    float k = (1.5 + 0.9 * uStorm) / (1.0 + dist * 0.006);
                    float e = 0.35 + dist * 0.004;
                    float h0 = wh(vW.xz);
                    vec3 wn = normalize(vec3((h0 - wh(vW.xz + vec2(e, 0.0))) * k / e, 1.0, (h0 - wh(vW.xz + vec2(0.0, e))) * k / e));
                    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
                }`);
    };
    return mat;
}

/** Tronco treliçado: 4 pernas cujo afastamento é width(t), com anéis e diagonais (InstancedMesh). */
function latticeTower({ height, width, levels = 26, beam = 1, material, arch = 0 }) {
    const beams = [];
    const at = (i, k) => {
        const t = i / levels;
        const w = width(t);
        const sx = k === 0 || k === 3 ? 1 : -1;
        const sz = k < 2 ? 1 : -1;
        return new THREE.Vector3(sx * w, t * height, sz * w);
    };
    const add = (a, b, r) => beams.push([a, b, r]);
    for (let i = 0; i < levels; i++) {
        const thick = beam * lerp(1, 0.4, i / levels);
        for (let k = 0; k < 4; k++) {
            const n = (k + 1) % 4;
            const a0 = at(i, k), a1 = at(i + 1, k), b0 = at(i, n), b1 = at(i + 1, n);
            add(a0, a1, thick);
            if (i / levels < arch) {
                // perna aberta: treliça própria em cada pé, vão livre no meio
                const w = width(i / levels) * 0.42;
                const inn = (v, s) => new THREE.Vector3(v.x - Math.sign(v.x) * w * s[0], v.y, v.z - Math.sign(v.z) * w * s[1]);
                add(inn(a0, [1, 0]), inn(a1, [0.96, 0]), thick * 0.8);
                add(inn(a0, [0, 1]), inn(a1, [0, 0.96]), thick * 0.8);
                add(inn(a0, [1, 1]), inn(a1, [0.96, 0.96]), thick * 0.7);
                add(a0, inn(a1, [0.96, 0]), thick * 0.4);
                add(inn(a0, [1, 0]), a1, thick * 0.4);
                add(a0, inn(a1, [0, 0.96]), thick * 0.4);
                add(inn(a0, [0, 1]), a1, thick * 0.4);
            } else {
                add(a1, b1, thick * 0.6);
                const m0 = a0.clone().lerp(b0, 0.5), m1 = a1.clone().lerp(b1, 0.5);
                add(a0, m1, thick * 0.42);
                add(b0, m1, thick * 0.42);
                add(m0, m1, thick * 0.3);
            }
        }
    }
    const mesh = new THREE.InstancedMesh(unitBox(), material, beams.length);
    const dir = new THREE.Vector3();
    beams.forEach(([a, b, r], i) => {
        dir.subVectors(b, a);
        const len = dir.length();
        _q.setFromUnitVectors(UP, dir.divideScalar(len));
        mesh.setMatrixAt(i, _m.compose(a, _q, _s.set(r, len, r)));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
}

/** Copas: esferas amassadas por ruído, uma malha por árvore, cor por instância. */
function treeGeometry(rnd) {
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.16, 0.26, 3.4, 6).toNonIndexed();
    trunk.translate(0, 1.7, 0);
    parts.push([trunk, 0.32, 0.22, 0.14]);
    for (let b = 0; b < 5; b++) {
        const g = new THREE.IcosahedronGeometry(1.7 - b * 0.12, 1);
        const p = g.attributes.position, nrm = g.attributes.normal;
        const o = b * 7.3;
        for (let i = 0; i < p.count; i++) {
            _p.fromBufferAttribute(p, i);
            const k = 0.78 + 0.5 * noise2(_p.x * 1.9 + o + 40, _p.y * 1.9 + _p.z * 1.7 + 40, 0, 3);
            p.setXYZ(i, _p.x * k, _p.y * k * 0.82, _p.z * k);
            _p.multiplyScalar(k).normalize();
            nrm.setXYZ(i, _p.x, _p.y, _p.z);
        }
        const a = b * 1.9;
        g.translate(Math.cos(a) * 1.15 * (b ? 1 : 0), 4.3 + (b % 2) * 0.9 + b * 0.12, Math.sin(a) * 1.15 * (b ? 1 : 0));
        parts.push([g, 0.17 + rnd() * 0.03, 0.27 + rnd() * 0.04, 0.09]);
    }
    let n = 0;
    for (const [g] of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let o = 0;
    for (const [g, r, gg, bb] of parts) {
        pos.set(g.attributes.position.array, o * 3);
        nor.set(g.attributes.normal.array, o * 3);
        for (let i = 0; i < g.attributes.position.count; i++) {
            // sombra interna: a base da copa recebe menos céu
            const y = g.attributes.position.getY(i);
            const k = y > 3 ? 0.55 + 0.5 * smoothstep(3, 6.4, y) : 0.8;
            col.set([r * k, gg * k, bb * k], (o + i) * 3);
        }
        o += g.attributes.position.count;
        g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
}

/** Carro de baixo custo: carroceria, cabine e faróis em cor de vértice (alfa da cor = emissão). */
function carGeometry() {
    const box = (w, h, d, x, y, z, c, e = 0) => {
        const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
        g.translate(x, y, z);
        return [g, c, e];
    };
    const parts = [
        box(1.8, 0.62, 4.3, 0, 0.62, 0, [1, 1, 1]),
        box(1.55, 0.52, 2.1, 0, 1.18, -0.2, [0.03, 0.04, 0.05]),
        box(1.9, 0.42, 0.7, 0, 0.32, 1.35, [0.02, 0.02, 0.02]),
        box(1.9, 0.42, 0.7, 0, 0.32, -1.35, [0.02, 0.02, 0.02]),
        box(1.6, 0.2, 0.12, 0, 0.72, 2.16, [1, 0.92, 0.75], 1),
        box(1.6, 0.18, 0.12, 0, 0.76, -2.16, [1, 0.05, 0.03], 1)
    ];
    let n = 0;
    for (const [g] of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4);
    let o = 0;
    for (const [g, c, e] of parts) {
        const k = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        nor.set(g.attributes.normal.array, o * 3);
        for (let i = 0; i < k; i++) col.set([c[0], c[1], c[2], e], (o + i) * 4);
        o += k;
        g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('aTint', new THREE.BufferAttribute(col, 4));
    return out;
}

export class City {
    constructor(cfg, { tier = 'medium', night = 0 } = {}) {
        this.cfg = cfg;
        this.group = new THREE.Group();
        this.roofs = [];
        this.cells = new Map();
        this.hills = [];
        this.px = cfg.bx + cfg.road;
        this.pz = cfg.bz + cfg.road;
        this.power = new Float32Array(8).fill(cfg.power);
        this.powerTarget = new Float32Array(8).fill(cfg.power);
        this.uniforms = {
            uPower: { value: this.power }, uNight: { value: night }, uTime: { value: 0 }, uLit: { value: cfg.lit }, uStorm: { value: 0 }
        };
        this.rich = tier !== 'low';
        this.scale = tier === 'low' ? 0.72 : 1;
        this.rnd = seeded(cfg.seed);
        this.boxes = [];
        this.mansards = [];
        this.trees = [];
        this.reserved = [];
        this.facade = facadeMaterial(this.uniforms, cfg, this.rich);

        LANDMARKS[cfg.landmark](this);
        this.buildBlocks();
        this.buildGround();
        if (!cfg.wild) this.buildTraffic(tier === 'low' ? 160 : tier === 'medium' ? 320 : 520);
        this.flushBuildings();
        this.flushTrees();
    }

    land(x, z) { return this.cfg.shore.js(x, z); }

    /** Área sem prédios (marcos, praças). */
    reserve(x, z, r) { this.reserved.push([x, z, r]); }

    isFree(x, z, m) {
        for (const [a, b, r] of this.reserved) if (Math.hypot(x - a, z - b) < r + m) return false;
        if (z > (this.cfg.yard ?? Infinity) && this.land(x, z) > 0 && this.land(x, z) < 400) return false;
        return this.land(x, z) > 12 + m && this.heightAt(x, z) < 1.5;
    }

    district(x) { return clamp(Math.floor((x + this.cfg.radius) / (this.cfg.radius * 2) * 5), 0, 4); }

    addBox(x, z, w, d, h, { base = 0, style = 0, color = 0xffffff, lit = 1, seed = this.rnd(), ry = 0, collide = true, far = false } = {}) {
        this.boxes.push({ x, z, w, d, h, base, style, color, lit, seed, ry, far });
        if (collide) this.collider(x, z, w, d, base + h);
    }

    collider(x, z, w, d, top, bottom = 0) {
        const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top, bottom };
        for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++) {
            for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) {
                const k = i * 4096 + j;
                let list = this.cells.get(k);
                if (!list) this.cells.set(k, list = []);
                list.push(c);
            }
        }
    }

    near(x, z) { return this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); }

    inside(x, y, z, m = 0) {
        if (y < this.heightAt(x, z) + m) return true;
        const list = this.near(x, z);
        if (!list) return false;
        for (const c of list) {
            if (x > c.x0 - m && x < c.x1 + m && z > c.z0 - m && z < c.z1 + m && y < c.top + m && y > c.bottom - m) return true;
        }
        return false;
    }

    /** Empurra a esfera para fora de prédios e do relevo. Devolve a normal do contato ou null. */
    resolve(p, r, out) {
        let hit = null;
        const g = this.heightAt(p.x, p.z);
        if (p.y < g + r) {
            const e = 1.5;
            out.set(this.heightAt(p.x - e, p.z) - this.heightAt(p.x + e, p.z), 2 * e,
                this.heightAt(p.x, p.z - e) - this.heightAt(p.x, p.z + e)).normalize();
            p.addScaledVector(out, (g + r - p.y) * out.y + 0.01);
            hit = out;
        }
        const list = this.near(p.x, p.z);
        if (list) for (const c of list) {
            if (p.y > c.top + r || p.y < c.bottom - r) continue;
            const dx0 = p.x - (c.x0 - r), dx1 = (c.x1 + r) - p.x, dz0 = p.z - (c.z0 - r), dz1 = (c.z1 + r) - p.z;
            if (dx0 < 0 || dx1 < 0 || dz0 < 0 || dz1 < 0) continue;
            const dy = c.top + r - p.y;
            const dyb = c.bottom > 0 ? p.y - (c.bottom - r) : Infinity;
            const m = Math.min(dx0, dx1, dz0, dz1, dy, dyb);
            if (m === dy) { p.y += dy; out.set(0, 1, 0); }
            else if (m === dyb) { p.y -= dyb; out.set(0, -1, 0); }
            else if (m === dx0) { p.x -= dx0; out.set(-1, 0, 0); }
            else if (m === dx1) { p.x += dx1; out.set(1, 0, 0); }
            else if (m === dz0) { p.z -= dz0; out.set(0, 0, -1); }
            else { p.z += dz1; out.set(0, 0, 1); }
            hit = out;
        }
        return hit;
    }

    /** Morros: h = H·(1 − r^a)^b, com r deformado por ruído; 0 fora deles. */
    heightAt(x, z) {
        let h = this.land(x, z) > 0 ? 0 : -1.2;
        for (const m of this.hills) {
            const dx = (x - m.x) / m.rx, dz = (z - m.z) / m.rz;
            const d2 = dx * dx + dz * dz;
            if (d2 > 1.7) continue;
            const wob = 1 + 0.22 * (fbm2(x * 0.012 + 50, z * 0.012 + 50, 3, 0, m.seed) - 0.5) * 2;
            const r = Math.sqrt(d2) * wob;
            if (r >= 1) continue;
            const y = m.h * Math.pow(1 - Math.pow(r, m.a), m.b);
            if (y > h) h = y;
        }
        return h;
    }

    addHill(o) { this.hills.push({ a: 2.4, b: 0.8, seed: 5, ...o }); }

    /** Malha polar por morro: anéis mais densos na encosta. */
    buildHills() {
        if (!this.hills.length) return;
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
        const ice = !!this.cfg.wild;
        mat.customProgramCacheKey = () => 'boreal-rock' + ice;
        mat.onBeforeCompile = (s) => {
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRn;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = (modelMatrix * vec4(position, 1.0)).xyz; vRn = normal;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; varying vec3 vRn;\n${GLSL_NOISE}`)
                .replace('#include <color_fragment>', `#include <color_fragment>
                    float flat_ = smoothstep(0.42, 0.72, vRn.y + 0.22 * (gfxFbm(vR.xz * 0.05) - 0.5));
                    float streak = gfxFbm(vec2((vR.x + vR.z) * 0.09, vR.y * 0.018));
                    float g = gfxFbm(vR.xz * 0.22 + vR.y * 0.13);
                    vec3 rock = mix(vec3(0.17, 0.155, 0.14), vec3(0.4, 0.37, 0.33), streak) * (0.65 + 0.6 * g);
                    vec3 bush = mix(vec3(0.025, 0.05, 0.018), vec3(0.09, 0.14, 0.045), g);
                    ${ice ? 'rock = mix(vec3(0.2, 0.36, 0.48), vec3(0.62, 0.76, 0.86), streak) * (0.7 + 0.45 * g); bush = vec3(0.86, 0.9, 0.96) * (0.82 + 0.22 * g);' : ''}
                    diffuseColor.rgb = mix(rock, bush, flat_);`)
                .replace('#include <normal_fragment_maps>', `
                    float bh = gfxFbm(vR.xz * 0.35 + vR.y * 0.21);
                    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
                    vec3 bg = cross(dpy, normal) * dFdx(bh) + cross(normal, dpx) * dFdy(bh);
                    normal = normalize(abs(dot(dpx, cross(dpy, normal))) * normal - sign(dot(dpx, cross(dpy, normal))) * bg * 1.6);`);
        };
        for (const m of this.hills) {
            const seg = this.rich ? 120 : 72, rings = this.rich ? 54 : 30;
            const pos = [], idx = [], col = [];
            for (let j = 0; j <= rings; j++) {
                const t = Math.pow(j / rings, 0.72) * 1.28;
                for (let i = 0; i <= seg; i++) {
                    const a = i / seg * Math.PI * 2;
                    const x = m.x + Math.cos(a) * m.rx * t, z = m.z + Math.sin(a) * m.rz * t;
                    let y = this.heightAt(x, z);
                    if (y <= 0) y = -3;
                    pos.push(x, y, z);
                    col.push(1, 1, 1);
                    if (j < rings && i < seg) {
                        const a0 = j * (seg + 1) + i;
                        idx.push(a0, a0 + 1, a0 + seg + 1, a0 + 1, a0 + seg + 2, a0 + seg + 1);
                    }
                }
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
            g.setIndex(idx);
            g.computeVertexNormals();
            const mesh = new THREE.Mesh(g, mat);
            mesh.castShadow = m.h < 260;
            mesh.receiveShadow = true;
            this.group.add(mesh);
        }
    }

    buildBlocks() {
        if (this.cfg.wild) { this.buildHills(); return; }
        const { cfg, rnd } = this;
        const R = cfg.radius * this.scale;
        const total = cfg.styles.reduce((a, b) => a + b, 0);
        const pickStyle = () => {
            let r = rnd() * total;
            for (let i = 0; i < 4; i++) if ((r -= cfg.styles[i]) < 0) return i;
            return 2;
        };
        const ni = Math.ceil(R / this.px), nj = Math.ceil(R / this.pz);
        for (let i = -ni; i < ni; i++) for (let j = -nj; j < nj; j++) {
            const cx = (i + 0.5) * this.px, cz = (j + 0.5) * this.pz;
            const dist = Math.hypot(cx, cz);
            if (dist > R) continue;
            if (rnd() < cfg.park) {
                for (let k = 0; k < 13; k++) {
                    this.tree(cx + (rnd() - 0.5) * cfg.bx * 0.86, cz + (rnd() - 0.5) * cfg.bz * 0.86, 1 + rnd() * 0.8);
                }
                continue;
            }
            const nx = cfg.landmark === 'paris' ? 3 : 2 + (rnd() < 0.55 ? 1 : 0), nz = 2;
            const w = cfg.bx / nx, d = cfg.bz / nz;
            const inset = 1.2;
            for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
                const x = cx - cfg.bx / 2 + w * (a + 0.5), z = cz - cfg.bz / 2 + d * (b + 0.5);
                if (!this.isFree(x, z, Math.max(w, d) * 0.5)) continue;
                const color = _c.set(rnd.pick(cfg.colors)).multiplyScalar(0.8 + rnd() * 0.3).getHex();
                const near = 1 - smoothstep(0, R * 0.8, dist);
                const [h0, h1, ex] = cfg.height;
                if (cfg.landmark === 'paris') {
                    const h = lerp(h0, h1, rnd());
                    this.addBox(x, z, w - 0.1, d - 0.4, h, { style: 3, color, lit: 0.5 + rnd() });
                    this.mansards.push({ x, z, w: w - 0.1, d: d - 0.4, y: h, h: 5 + rnd() * 1.5 });
                    this.collider(x, z, w * 0.9, d * 0.9, h + 6);
                    if (rnd() < 0.6) this.addBox(x + (rnd() - 0.5) * w * 0.5, z, 2.4, 0.9, 3.4, { base: h + 5, color: 0xa8674a, style: 2, lit: 0, collide: false });
                    if (rnd() < 0.25) this.roofs.push({ x, y: h + 6.5, z });
                    continue;
                }
                const gap = inset + rnd() * 5;
                const bw = w - gap, bd = d - gap;
                let h = h0 + (h1 - h0) * Math.pow(rnd(), ex) * (1 - cfg.core + cfg.core * near * 1.5);
                h = Math.min(h, h1);
                const style = pickStyle(), lit = 0.35 + rnd() * 1.3, seed = rnd();
                let tw = bw, td = bd, base = 0;
                const tiers = h > 70 ? (rnd() < 0.6 ? 3 : 2) : h > 38 && rnd() < 0.45 ? 2 : 1;
                for (let t = 0; t < tiers; t++) {
                    const th = tiers === 1 ? h : t === 0 ? h * (0.32 + rnd() * 0.3) : t === tiers - 1 ? h - base : (h - base) * 0.62;
                    this.addBox(x, z, tw, td, th, { base, style, color, lit, seed });
                    base += th;
                    tw *= 0.74 + rnd() * 0.14;
                    td *= 0.74 + rnd() * 0.14;
                }
                this.roofs.push({ x, y: h, z });
                // caixa d'água, casa de máquinas, dutos e antena
                const top = Math.min(tw, td) * 1.1;
                this.addBox(x + top * 0.12, z - top * 0.1, top * 0.42, top * 0.36, 3.6, { base: h, style: 2, color: 0x9a978f, lit: 0, collide: false });
                for (let k = 0; k < 3; k++) {
                    this.addBox(x + (rnd() - 0.5) * top * 0.75, z + (rnd() - 0.5) * top * 0.75, 1.4 + rnd() * 1.8, 1.2 + rnd() * 1.6, 1 + rnd() * 1.2,
                        { base: h, style: 2, color: 0x80827f, lit: 0, collide: false });
                }
                if (h > 75 && rnd() < 0.5) this.addBox(x, z, 0.5, 0.5, 14 + rnd() * 22, { base: h, color: 0xb0b0b0, lit: 0, collide: false });
                if (cfg.neon && h > 30 && rnd() < 0.55) this.neonSign(x, z, bw, bd, h);
            }
            for (let k = 0; k < 4; k++) {
                const side = k % 2 ? 1 : -1;
                const x = cx + side * (cfg.bx / 2 + 1.7), z = cz + (k < 2 ? -0.22 : 0.22) * cfg.bz;
                if (rnd() < 0.55 && this.isFree(x, z, 1)) this.tree(x, z, 0.7 + rnd() * 0.35);
            }
        }
        this.buildHills();
        // anel distante: só silhueta, sem sombra nem colisão
        const n = this.scale < 1 ? 900 : 2400;
        for (let k = 0; k < n; k++) {
            const a = rnd() * Math.PI * 2, r = R + 40 + Math.pow(rnd(), 0.8) * 1500;
            const x = Math.cos(a) * r, z = Math.sin(a) * r;
            if (!this.isFree(x, z, 40)) continue;
            const w = 16 + rnd() * 26;
            const h = cfg.landmark === 'paris' ? 14 + rnd() * 9 : 10 + Math.pow(rnd(), 3) * cfg.height[1] * 0.7;
            this.addBox(x, z, w, 14 + rnd() * 22, h, {
                style: pickStyle(), color: rnd.pick(cfg.colors), lit: 0.4 + rnd(), collide: false, far: true
            });
        }
    }

    neonSign(x, z, w, d, h) {
        const rnd = this.rnd;
        this.signs ??= [];
        const side = Math.floor(rnd() * 4);
        const sh = 8 + rnd() * Math.min(26, h * 0.4), sw = 2.2 + rnd() * 3.4;
        const y = 7 + rnd() * Math.max(1, h * 0.55 - sh);
        const off = 0.35;
        const s = side < 2 ? 1 : -1;
        const alongX = side % 2 === 0;
        this.signs.push({
            x: alongX ? x + (rnd() - 0.5) * w * 0.6 : x + s * (w / 2 + off), y,
            z: alongX ? z + s * (d / 2 + off) : z + (rnd() - 0.5) * d * 0.6,
            w: sw, h: sh, ry: alongX ? (s > 0 ? 0 : Math.PI) : s * Math.PI / 2, seed: rnd(), d: this.district(x)
        });
    }

    tree(x, z, s) {
        if (this.land(x, z) > 6 && z < (this.cfg.yard ?? Infinity)) this.trees.push([x, this.heightAt(x, z), z, s * (0.9 + this.rnd() * 0.4)]);
    }

    flushBuildings() {
        const write = (list, geometry, material, cast) => {
            if (!list.length) return;
            const mesh = new THREE.InstancedMesh(geometry, material, list.length);
            const fac = new Float32Array(list.length * 4), base = new Float32Array(list.length);
            list.forEach((b, i) => {
                mesh.setMatrixAt(i, matrix(b.x, b.base, b.z, b.w, b.h, b.d, b.ry));
                mesh.setColorAt(i, _c.set(b.color));
                fac.set([b.style, b.seed, this.district(b.x), b.lit], i * 4);
                base[i] = b.base;
            });
            geometry.setAttribute('aFacade', new THREE.InstancedBufferAttribute(fac, 4));
            geometry.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 1));
            mesh.castShadow = cast;
            mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            this.group.add(mesh);
        };
        // setores de 90°: o frustum descarta metade da cidade
        const near = [[], [], [], []];
        for (const b of this.boxes) if (!b.far) near[(b.x > 0 ? 1 : 0) + (b.z > 0 ? 2 : 0)].push(b);
        near.forEach((list) => write(list, unitBox(), this.facade, true));
        write(this.boxes.filter((b) => b.far), unitBox(), this.facade, false);
        this.boxes.length = 0;

        if (this.mansards.length) {
            const zinc = new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.42, metalness: 0.55 });
            const mesh = new THREE.InstancedMesh(mansard(), zinc, this.mansards.length);
            this.mansards.forEach((b, i) => {
                mesh.setMatrixAt(i, matrix(b.x, b.y, b.z, b.w, b.h, b.d));
                mesh.setColorAt(i, _c.setHSL(0.56, 0.08, 0.5 + this.rnd() * 0.25));
            });
            mesh.castShadow = mesh.receiveShadow = true;
            this.group.add(mesh);
        }
        if (this.signs?.length) this.group.add(this.signMesh());
    }

    /** Letreiros abstratos: barras, anéis e ondas. Sem texto, para não imitar marcas. */
    signMesh() {
        const g = new THREE.PlaneGeometry(1, 1);
        g.translate(0, 0.5, 0);
        const seed = new Float32Array(this.signs.length * 4);
        const mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms, side: THREE.DoubleSide,
            vertexShader: `attribute vec4 aSign; varying vec2 vUv; flat varying vec4 vS;
                void main() { vUv = uv; vS = aSign; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
            fragmentShader: `varying vec2 vUv; flat varying vec4 vS; uniform float uTime; uniform float uPower[8]; uniform float uNight;
                float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
                void main() {
                    vec2 p = vec2(vUv.x, vUv.y * vS.y);
                    float row = floor(p.y); vec2 f = vec2(p.x, fract(p.y)) - 0.5;
                    float r = h(vec2(row, vS.x * 91.0));
                    float d = 1.0;
                    if (r < 0.3) d = abs(length(f) - 0.26);
                    else if (r < 0.55) d = min(abs(f.y - 0.2), min(abs(f.y + 0.2), abs(f.x)));
                    else if (r < 0.8) d = abs(f.y - 0.16 * sin(f.x * 14.0 + uTime * 2.0));
                    else d = min(abs(f.x - f.y), abs(f.x + f.y));
                    d = max(d, max(abs(f.x), abs(f.y)) - 0.36);
                    float tube = exp(-max(d, 0.0) * 26.0);
                    float frame = exp(-abs(max(abs(vUv.x - 0.5) * 2.0, abs(vUv.y - 0.5) * 2.0) - 0.95) * 34.0);
                    vec3 a = 0.5 + 0.5 * cos(6.283 * (vS.x + vec3(0.0, 0.36, 0.62)));
                    vec3 b = 0.5 + 0.5 * cos(6.283 * (vS.x + 0.4 + vec3(0.0, 0.36, 0.62)));
                    float fl = step(0.03, fract(uTime * 0.37 + vS.x * 9.0)) * uPower[int(vS.z)];
                    vec3 c = vec3(0.012) + (a * tube * 3.4 + b * frame * 1.6 + a * 0.06) * fl * (0.3 + uNight);
                    gl_FragColor = vec4(c, 1.0);
                }`
        });
        const mesh = new THREE.InstancedMesh(g, mat, this.signs.length);
        this.signs.forEach((s, i) => {
            mesh.setMatrixAt(i, matrix(s.x, s.y, s.z, s.w, s.h, 1, s.ry));
            seed.set([s.seed, Math.max(2, Math.round(s.h / s.w)), s.d, 0], i * 4);
        });
        g.setAttribute('aSign', new THREE.InstancedBufferAttribute(seed, 4));
        return mesh;
    }

    flushTrees() {
        if (!this.trees.length) return;
        const list = this.scale < 1 ? this.trees.filter((_, i) => i % 2) : this.trees;
        const mesh = new THREE.InstancedMesh(treeGeometry(this.rnd), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), list.length);
        list.forEach(([x, y, z, s], i) => {
            mesh.setMatrixAt(i, matrix(x, y - 0.1, z, s, s * (0.9 + this.rnd() * 0.35), s, this.rnd() * 6.28));
            mesh.setColorAt(i, _c.setHSL(0.24 + this.rnd() * 0.07, 0.2, 0.68 + this.rnd() * 0.3));
        });
        mesh.castShadow = mesh.receiveShadow = true;
        this.group.add(mesh);
    }

    buildGround() {
        const g = new THREE.PlaneGeometry(9000, 9000);
        g.rotateX(-Math.PI / 2);
        const ground = new THREE.Mesh(g, this.cfg.wild ? iceMaterial(this.uniforms) : groundMaterial(this.uniforms, this.cfg));
        ground.receiveShadow = true;
        this.group.add(ground);
        if (this.land(0, 5000) < 0 || this.land(0, 640) < 0 || this.land(0, 330) < 0) {
            const w = new THREE.Mesh(g.clone(), waterMaterial(this.uniforms));
            w.position.y = -1.2;
            w.receiveShadow = true;
            this.group.add(w);
        }
    }

    /**
     * Tráfego: cada carro percorre um trecho reto e reaparece no início. A posição é função do
     * tempo no vértice: s = mod(fase + v·t, comprimento) − comprimento/2.
     */
    buildTraffic(count) {
        const { cfg, rnd } = this;
        const R = cfg.radius * this.scale * 0.92;
        const cars = [];
        for (let tries = 0; cars.length < count && tries < count * 8; tries++) {
            const alongX = rnd() < 0.5;
            const pitch = alongX ? this.pz : this.px;
            const line = Math.round((rnd() - 0.5) * 2 * R / pitch) * pitch;
            const len = 300 + rnd() * 500;
            const mid = (rnd() - 0.5) * 2 * Math.max(0, R - len * 0.7);
            const dir = rnd() < 0.5 ? 1 : -1;
            const lane = (cfg.road / 2 - 3.6) * (rnd() < 0.5 ? 0.26 : 0.74) * dir * (alongX ? 1 : -1);
            let ok = true;
            for (let k = -4; k <= 4 && ok; k++) {
                const s = mid + k / 8 * len;
                const x = alongX ? s : line, z = alongX ? line : s;
                ok = this.land(x, z) > 10 && this.heightAt(x, z) < 1 && !this.reserved.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
            }
            if (ok) cars.push([alongX ? 1 : 0, line + lane, mid, len, dir * (9 + rnd() * 8), rnd() * len, rnd()]);
        }
        const geo = carGeometry();
        const a = new Float32Array(cars.length * 4), b = new Float32Array(cars.length * 4);
        cars.forEach((c, i) => {
            a.set([c[0], c[1], c[2], c[3]], i * 4);
            b.set([c[4], c[5], c[6], this.district(c[0] ? c[2] : c[1])], i * 4);
        });
        geo.setAttribute('aRoad', new THREE.InstancedBufferAttribute(a, 4));
        geo.setAttribute('aCar', new THREE.InstancedBufferAttribute(b, 4));
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.35 });
        mat.customProgramCacheKey = () => 'boreal-cars';
        mat.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, this.uniforms);
            s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
                attribute vec4 aRoad; attribute vec4 aCar; attribute vec4 aTint; uniform float uTime; varying vec4 vTint;
                vec3 carTurn(vec3 p) {
                    float d = sign(aCar.x);
                    return aRoad.x > 0.5 ? vec3(p.z * d, p.y, -p.x * d) : vec3(p.x * d, p.y, p.z * d);
                }`)
                .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = carTurn(normal);')
                .replace('#include <begin_vertex>', `
                    float s = mod(aCar.y + aCar.x * uTime, aRoad.w) - aRoad.w * 0.5 + aRoad.z;
                    vec3 transformed = carTurn(position) + (aRoad.x > 0.5 ? vec3(s, 0.0, aRoad.y) : vec3(aRoad.y, 0.0, s));
                    vec3 body = aCar.z < 0.3 ? vec3(0.75) : aCar.z < 0.55 ? vec3(0.03) : aCar.z < 0.75 ? vec3(0.25, 0.26, 0.28)
                        : aCar.z < 0.88 ? vec3(0.35, 0.03, 0.03) : vec3(0.05, 0.12, 0.3);
                    vTint = vec4(aTint.r > 0.99 && aTint.a < 0.5 ? body : aTint.rgb, aTint.a);`);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; uniform float uNight;')
                .replace('#include <color_fragment>', 'diffuseColor.rgb = vTint.rgb;')
                .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint.rgb * vTint.a * (0.3 + 5.0 * uNight);');
        };
        const mesh = new THREE.InstancedMesh(geo, mat, cars.length);
        for (let i = 0; i < cars.length; i++) mesh.setMatrixAt(i, _m.identity());
        mesh.frustumCulled = false;
        this.group.add(mesh);
    }

    setPower(district, v) { this.powerTarget[district] = v; }

    update(dt, t) {
        this.uniforms.uTime.value = t;
        for (let i = 0; i < 8; i++) {
            const d = this.powerTarget[i] - this.power[i];
            if (d) this.power[i] = Math.abs(d) < 0.004 ? this.powerTarget[i] : this.power[i] + d * (1 - Math.exp(-1.8 * dt));
        }
    }

    dispose() {
        this.group.removeFromParent();
        disposeObject(this.group);
        this.group.traverse((o) => o.isInstancedMesh && o.dispose());
    }
}

/** Ponto de luz de balizamento no topo de torres. */
function beaconLight(city, x, y, z, color = 0xff2a18, size = 1.1) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(5) }));
    m.position.set(x, y, z);
    city.group.add(m);
}

/** Lista de caixas { x, y, z, w, h, d, rx, ry, rz } num único draw call. */
function boxSet(list, material) {
    const m = new THREE.InstancedMesh(unitBox(), material, list.length);
    const q = new THREE.Quaternion();
    list.forEach((b, i) => m.setMatrixAt(i, _m.compose(_p.set(b.x, b.y, b.z), q.setFromEuler(_e.set(b.rx || 0, b.ry || 0, b.rz || 0)), _s.set(b.w, b.h, b.d))));
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    return m;
}

const LANDMARKS = {
    santos(c) {
        // cais: muro, defensas e trilhos dos guindastes
        const R = c.cfg.radius * c.scale, quay = 252;
        const wall = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.9 });
        c.group.add(boxSet([{ x: 0, y: -7, z: quay, w: 3200, h: 7.5, d: 5 }], wall));
        const rail = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.4, metalness: 0.8 });
        c.group.add(boxSet([-1, 1].map((k) => ({ x: 0, y: 0.02, z: 226 + k * 13, w: 2 * R, h: 0.14, d: 0.35 })), rail));
        const fender = [];
        for (let x = -R; x < R; x += 14) fender.push({ x, y: -2.4, z: quay + 2.7, w: 1.1, h: 2.6, d: 0.7 });
        c.group.add(boxSet(fender, new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.95 })));

        // piso do pátio: placas de concreto com juntas, óleo e faixas de manobra
        const slab = new THREE.MeshStandardMaterial({ color: 0x8b8983, roughness: 0.42 });
        slab.customProgramCacheKey = () => 'boreal-slab';
        slab.onBeforeCompile = (s) => {
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(position, 1.0)).xz;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vG; float sWet;\n${GLSL_NOISE}`)
                .replace('#include <color_fragment>', `
                    float px = max(fwidth(vG.x), fwidth(vG.y));
                    vec2 j = abs(fract(vG / 7.0) - 0.5) * 7.0;
                    float joint = smoothstep(3.5 - 0.05 - px, 3.5, max(j.x, j.y)) * (1.0 - smoothstep(0.4, 2.0, px));
                    float n = gfxFbm(vG * 0.08), g = gfxNoise(vG * 2.1);
                    sWet = smoothstep(0.42, 0.62, n);
                    diffuseColor.rgb *= (0.62 + 0.4 * g * (1.0 - smoothstep(0.3, 1.5, px)) + 0.25 * n) * (1.0 - 0.45 * joint) * (1.0 - 0.42 * sWet);
                    float lane = step(abs(abs(vG.y - 226.0) - 17.0), 0.18);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.55, 0.1), lane * 0.8);`)
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.7, 0.08, sWet);');
        };
        const yard = new THREE.Mesh(new THREE.PlaneGeometry(2 * R + 900, quay - 66).rotateX(-Math.PI / 2), slab);
        yard.position.set(0, 0.06, (quay + 66) / 2);
        yard.receiveShadow = true;
        c.group.add(yard);

        // guindastes de cais: pórtico, lança em balanço e tirantes
        const beams = [];
        c.cranes = [-420, -210, 130, 330, 520];
        for (const x of c.cranes) {
            for (const sx of [-9, 9]) for (const sz of [-13, 13]) {
                beams.push({ x: x + sx, y: 0, z: 226 + sz, w: 1.7, h: 44, d: 1.7 });
                c.collider(x + sx, 226 + sz, 2.4, 2.4, 44);
            }
            for (const sx of [-9, 9]) {
                beams.push({ x: x + sx, y: 14, z: 226, w: 1.3, h: 1.6, d: 26 }, { x: x + sx, y: 43, z: 226, w: 1.5, h: 1.8, d: 28 });
                beams.push({ x: x + sx, y: 14.5, z: 214, w: 0.9, h: 38, d: 0.9, rx: 0.72 });
            }
            for (const k of [-3, 3]) beams.push({ x: x + k, y: 44, z: 240, w: 1.1, h: 2.2, d: 104 });
            for (let k = -10; k <= 10; k++) beams.push({ x, y: 45, z: 240 + k * 5, w: 6, h: 0.5, d: 0.5 });
            beams.push({ x: x - 3, y: 44, z: 234, w: 1.1, h: 22, d: 1.1 }, { x: x + 3, y: 44, z: 234, w: 1.1, h: 22, d: 1.1 }, { x, y: 65.4, z: 234, w: 7.4, h: 1, d: 1 });
            for (const k of [-3, 3]) {
                beams.push({ x: x + k, y: 65.6, z: 234, w: 0.4, h: 55, d: 0.4, rx: 1.95 }, { x: x + k, y: 65.6, z: 234, w: 0.4, h: 47, d: 0.4, rx: -2.03 });
            }
            beams.push({ x, y: 46, z: 204, w: 9, h: 5, d: 11 }, { x: x + 5.4, y: 40.6, z: 248, w: 2.6, h: 2.8, d: 3.4 });
            c.collider(x, 240, 8, 104, 47, 43.5);
            beaconLight(c, x, 66.8, 234, 0xff3a20, 0.8);
        }
        c.group.add(boxSet(beams, new THREE.MeshStandardMaterial({ color: 0xc77a2a, roughness: 0.5, metalness: 0.35 })));

        // pátio de contêineres: pilhas de 3 × 6 com ruas para as empilhadeiras
        const colors = [0x9c3a2a, 0x2f5f86, 0xc9c3b4, 0x3c7350, 0xc98a2e, 0x5a5f66, 0x7b2f45], list = [];
        for (let i = -14; i < 14; i++) for (let j = 0; j < 4; j++) {
            const x = i * 34 + 17, z = 88 + j * 28;
            if (Math.abs(x) > R * 0.92 || c.rnd() < 0.12) continue;
            let top = 0;
            for (let a = 0; a < 2; a++) for (let b = 0; b < 6; b++) {
                const n = 1 + Math.floor(c.rnd() * 4.6);
                top = Math.max(top, n);
                for (let y = 0; y < n; y++) list.push([x + (a - 0.5) * 12.5, y * 2.62, z + (b - 2.5) * 2.75, c.rnd.pick(colors)]);
            }
            c.collider(x, z, 25, 17, top * 2.62);
        }
        const boxes = containers(list.map(([x, y, z, k]) => [x, y, z, k, Math.PI / 2]), 2.55, 2.55, 12.1);
        boxes.castShadow = boxes.receiveShadow = true;
        c.group.add(boxes);

        // torres de iluminação do pátio
        const poles = [];
        for (let x = -R * 0.9; x < R; x += 170) for (const z of [72, 198]) {
            poles.push({ x, y: 0, z, w: 0.8, h: 31, d: 0.8 }, { x, y: 30.5, z, w: 5, h: 0.6, d: 1.4 });
            c.collider(x, z, 1.2, 1.2, 31);
            const lamp = new THREE.Mesh(unitBox(), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 3.2) }));
            lamp.scale.set(4.6, 0.24, 1);
            lamp.position.set(x, 30.2, z);
            c.group.add(lamp);
        }
        c.group.add(boxSet(poles, rail));

        // ilha do outro lado do canal e serra ao fundo
        c.addHill({ x: -520, z: 1080, rx: 560, rz: 260, h: 150, a: 1.7, b: 0.95, seed: 31 });
        c.addHill({ x: 560, z: 1160, rx: 480, rz: 280, h: 210, a: 1.6, b: 1.0, seed: 34 });
        c.addHill({ x: -500, z: -1650, rx: 1100, rz: 420, h: 480, a: 1.4, b: 1.1, seed: 37 });
        c.addHill({ x: 900, z: -1700, rx: 1000, rz: 430, h: 440, a: 1.4, b: 1.1, seed: 41 });
        c.uniforms.uStorm.value = 1;
    },

    polo(c) {
        // base sobre pernas hidráulicas: três módulos ligados por passarelas
        const shape = new THREE.Shape();
        const w = 5.2, h = 3.1, r = 2;
        shape.moveTo(-w + r, -h); shape.lineTo(w - r, -h); shape.quadraticCurveTo(w, -h, w, -h + r); shape.lineTo(w * 0.86, h - r);
        shape.quadraticCurveTo(w * 0.8, h, w * 0.8 - r, h); shape.lineTo(-w * 0.8 + r, h); shape.quadraticCurveTo(-w * 0.8, h, -w * 0.86, h - r);
        shape.lineTo(-w, -h + r); shape.quadraticCurveTo(-w, -h, -w + r, -h);
        const len = 26;
        const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelSize: 0.7, bevelThickness: 0.9, bevelSegments: 4, curveSegments: 10 });
        geo.translate(0, 0, -len / 2);
        const legs = [], panes = [];
        const steel = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.45, metalness: 0.7 });
        c.modules = [];
        for (const [x, z, color] of [[-62, 0, 0xc4502a], [0, -26, 0xd9dde0], [62, 0, 0xc4502a]]) {
            const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.15, clearcoat: 0.5 }));
            m.position.set(x, 9, z);
            m.rotation.y = Math.PI / 2;
            m.castShadow = m.receiveShadow = true;
            c.group.add(m);
            for (const a of [-10, 0, 10]) for (const b of [-3.6, 3.6]) {
                legs.push({ x: x + a, y: -0.5, z: z + b, w: 0.7, h: 7, d: 0.7 }, { x: x + a, y: -0.2, z: z + b, w: 2, h: 0.5, d: 2.6 });
            }
            for (let k = -5; k <= 5; k++) for (const s of [-1, 1]) panes.push({ x: x + k * 2.3, y: 8.9, z: z + s * 5.38, w: 1.5, h: 1.15, d: 0.5, rx: -s * 0.1 });
            c.collider(x, z, len + 3, 11.5, 12.6, 5.4);
            const heat = new THREE.PointLight(0xffa860, 260, 60, 1.7);
            heat.position.set(x, 5, z + 9);
            c.group.add(heat);
            c.modules.push({ p: new THREE.Vector3(x, 13, z), light: heat });
        }
        for (const s of [-1, 1]) legs.push({ x: s * 31, y: 8.6, z: -13, w: 45, h: 2.6, d: 2.6, ry: -s * 0.62 });
        c.group.add(boxSet(legs, steel));
        c.panes = boxSet(panes, new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.1, emissive: 0xffb469, emissiveIntensity: 3.2 }));
        c.group.add(c.panes);
        // antena, cúpula do radar e tambores de combustível
        const mast = latticeTower({ height: 62, width: (k) => lerp(4, 0.7, k), levels: 20, beam: 0.36, material: steel });
        mast.position.set(24, 0, -64);
        c.group.add(mast);
        c.collider(24, -64, 4, 4, 62);
        beaconLight(c, 24, 63, -64, 0xff3018, 0.7);
        const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(7, 3), new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.5, flatShading: true }));
        dome.position.set(-34, 5.5, -58);
        dome.castShadow = true;
        c.group.add(dome);
        c.collider(-34, -58, 12, 12, 12);
        const drums = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 1.2, 18).translate(0, 0.6, 0), new THREE.MeshStandardMaterial({ color: 0x2c6a8c, roughness: 0.5, metalness: 0.4 }), 36);
        for (let i = 0; i < 36; i++) drums.setMatrixAt(i, matrix(-20 + (i % 9) * 1.1, 0, 22 + Math.floor(i / 9) * 1.1, 1, 1, 1));
        drums.castShadow = true;
        c.group.add(drums);
        // paredão de gelo em volta e montanhas longe
        for (let i = 0; i < 9; i++) {
            const a = i / 9 * Math.PI * 2 + 0.3, d = 560 + c.rnd() * 160;
            c.addHill({ x: Math.cos(a) * d, z: Math.sin(a) * d, rx: 90 + c.rnd() * 90, rz: 60 + c.rnd() * 80, h: 50 + c.rnd() * 85, a: i % 3 ? 1.8 : 3.2, b: i % 3 ? 1.0 : 0.55, seed: 50 + i });
        }
        for (let i = 0; i < 5; i++) {
            const a = i / 5 * Math.PI * 2, d = 1900;
            c.addHill({ x: Math.cos(a) * d, z: Math.sin(a) * d, rx: 760, rz: 520, h: 420 + c.rnd() * 220, a: 1.3, b: 1.2, seed: 70 + i });
        }
    },

    saopaulo(c) {
        const steel = new THREE.MeshStandardMaterial({ color: 0xc8c6c0, roughness: 0.5, metalness: 0.55 });
        const zAv = Math.round(0 / c.pz) * c.pz;
        // antenas da avenida
        for (const [i, side, h] of [[-3, 1, 118], [2, -1, 104], [5, 1, 92]]) {
            const x = (i + 0.5) * c.px, z = zAv + side * (c.cfg.road / 2 + 20);
            c.reserve(x, z, 17);
            c.addBox(x, z, 34, 30, 62, { style: 0, color: 0xb9b2a4, lit: 1.2 });
            const t = latticeTower({ height: h, width: (k) => lerp(6.5, 0.5, Math.pow(k, 0.8)), levels: 22, beam: 0.62, material: steel });
            t.position.set(x, 62, z);
            c.group.add(t);
            c.collider(x, z, 7, 7, 62 + h);
            beaconLight(c, x, 63 + h, z);
            c.roofs.push({ x, y: 62 + h, z, tall: true });
        }
        // museu suspenso por dois pórticos
        {
            const x = -0.5 * c.px, z = zAv + c.cfg.road / 2 + 26;
            c.reserve(x, z, 44);
            const red = new THREE.MeshStandardMaterial({ color: 0x9e1f17, roughness: 0.55 });
            for (const s of [-1, 1]) {
                const beam = new THREE.Mesh(unitBox(), red);
                beam.scale.set(78, 3, 3.2);
                beam.position.set(x, 21.5, z + s * 12);
                c.group.add(beam);
                for (const k of [-1, 1]) {
                    const leg = new THREE.Mesh(unitBox(), red);
                    leg.scale.set(4, 21.5, 3.2);
                    leg.position.set(x + k * 37, 0, z + s * 12);
                    leg.castShadow = true;
                    c.group.add(leg);
                    c.collider(x + k * 37, z + s * 12, 4, 3.2, 22);
                }
                beam.castShadow = true;
            }
            c.addBox(x, z, 69, 27, 12.6, { base: 8.4, style: 1, color: 0x55595c, lit: 1.6, collide: false });
            c.collider(x, z, 78, 30, 24.5, 8.4);
        }
        // edifício em onda com brises horizontais
        {
            const x0 = -4 * c.px, z0 = -3.5 * c.pz, len = 150;
            c.reserve(x0 - 38, z0, 48);
            c.reserve(x0 + 38, z0, 48);
            const curve = (t) => Math.sin(t * Math.PI * 2 - 0.4) * 17;
            const floors = 34, seg = 60, pos = [], idx = [];
            const slab = new THREE.MeshStandardMaterial({ color: 0xd2cbbd, roughness: 0.8, side: THREE.DoubleSide });
            for (let f = 0; f <= floors; f++) {
                for (let i = 0; i <= seg; i++) {
                    const t = i / seg, x = (t - 0.5) * len, z = curve(t), y = f * 3.4;
                    const o = pos.length / 3;
                    pos.push(x, y, z + 11.5, x, y + 0.9, z + 11.5, x, y + 0.9, z - 9.5, x, y, z - 9.5);
                    if (i < seg) for (let k = 0; k < 4; k++) {
                        const n = (k + 1) % 4;
                        idx.push(o + k, o + 4 + k, o + n, o + n, o + 4 + k, o + 4 + n);
                    }
                }
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setIndex(idx);
            const flat = g.toNonIndexed();
            flat.computeVertexNormals();
            const m = new THREE.Mesh(flat, slab);
            m.position.set(x0, 0, z0);
            m.castShadow = m.receiveShadow = true;
            c.group.add(m);
            for (let i = 0; i < 26; i++) {
                const t = (i + 0.5) / 26;
                const dz = curve((i + 1) / 26) - curve(i / 26);
                c.addBox(x0 + (t - 0.5) * len, z0 + curve(t) + 0.5, len / 26 + 0.6, 18, floors * 3.4, {
                    style: 0, color: 0xbdb5a6, lit: 1.1, seed: 0.31, ry: -Math.atan2(dz, len / 26), collide: false
                });
                c.collider(x0 + (t - 0.5) * len, z0 + curve(t) + 1, len / 26 + 1, 22, floors * 3.4 + 1);
            }
            c.roofs.push({ x: x0 + 20, y: floors * 3.4 + 1, z: z0 + 10, tall: true });
        }
    },

    rio(c) {
        // morro de granito na boca da baía, com o irmão menor ao lado
        c.addHill({ x: 760, z: 860, rx: 150, rz: 128, h: 330, a: 2.9, b: 0.62, seed: 3 });
        c.addHill({ x: 520, z: 700, rx: 190, rz: 110, h: 150, a: 2.2, b: 0.8, seed: 9 });
        // serra atrás da cidade
        c.addHill({ x: -240, z: -900, rx: 420, rz: 250, h: 380, a: 1.5, b: 1.15, seed: 12 });
        c.addHill({ x: 430, z: -1050, rx: 520, rz: 280, h: 300, a: 1.6, b: 1.1, seed: 15 });
        c.addHill({ x: -1050, z: -560, rx: 330, rz: 380, h: 330, a: 1.7, b: 1.0, seed: 19 });
        c.addHill({ x: -1200, z: 520, rx: 230, rz: 200, h: 260, a: 2.5, b: 0.72, seed: 22 });
        c.addHill({ x: 1350, z: -420, rx: 380, rz: 430, h: 270, a: 1.6, b: 1.1, seed: 27 });
        c.summit = { x: 760, y: c.heightAt(760, 860), z: 860 };
        // teleférico: cabo em catenária aproximada por parábola e duas cabines
        const a = new THREE.Vector3(520, c.heightAt(520, 700) + 5, 700), b = new THREE.Vector3(735, c.heightAt(735, 850) + 5, 850);
        const pts = [];
        for (let i = 0; i <= 24; i++) {
            const t = i / 24, p = a.clone().lerp(b, t);
            p.y -= 26 * 4 * t * (1 - t);
            pts.push(p);
        }
        const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.16, 5), new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.5, metalness: 0.8 }));
        c.group.add(cable);
        const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.12, metalness: 0.5, emissive: 0xffc890, emissiveIntensity: 0.5 });
        for (const i of [7, 17]) {
            const car = new THREE.Mesh(new THREE.CapsuleGeometry(1.7, 3.4, 6, 14), glass);
            car.rotation.z = Math.PI / 2;
            car.position.copy(pts[i]);
            car.position.y -= 3.6;
            c.group.add(car);
        }
        for (const p of [[a.x, a.y - 5, a.z], [b.x + 20, c.summit.y - 1, b.z + 8]]) {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 6, 28), new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.7 }));
            st.position.set(p[0], p[1] + 2, p[2]);
            st.castShadow = true;
            c.group.add(st);
        }
        // veleiros fundeados
        const hull = new THREE.CapsuleGeometry(1.3, 6, 4, 10);
        hull.rotateX(Math.PI / 2);
        hull.scale(1, 0.6, 1);
        const boats = new THREE.InstancedMesh(hull, new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.4 }), 60);
        for (let i = 0; i < 60; i++) {
            const x = c.rnd.range(-420, 460), z = c.rnd.range(560, 760);
            boats.setMatrixAt(i, matrix(x, -0.9, z, 1, 1, 1, c.rnd() * 0.6));
        }
        c.group.add(boats);
    },

    toquio(c) {
        // torre de treliça laranja e branca com dois mirantes
        const x = 2 * c.px, z = -1.5 * c.pz - c.cfg.road / 2;
        c.reserve(x, z, 62);
        const H = 300;
        const w = (t) => 40 * Math.pow(1 - t, 2.3) + 1.2;
        const orange = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, emissive: 0xff7a3a, emissiveIntensity: 0.34 });
        const tower = latticeTower({ height: H, width: w, levels: 34, beam: 2.2, material: orange, arch: 0.16 });
        for (let i = 0; i < tower.count; i++) {
            tower.getMatrixAt(i, _m);
            const y = _m.elements[13] / H;
            tower.setColorAt(i, _c.set(y > 0.55 && Math.floor(y * 14) % 2 ? 0xf2ede4 : 0xd8461c));
        }
        tower.position.set(x, 0, z);
        c.group.add(tower);
        const deck = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.4, emissive: 0xffd9a0, emissiveIntensity: 0.55 });
        for (const [y, s, h] of [[132, 21, 9], [222, 9, 6]]) {
            const d = new THREE.Mesh(unitBox(), deck);
            d.scale.set(s, h, s);
            d.position.set(x, y, z);
            c.group.add(d);
            c.collider(x, z, s, s, y + h, y);
        }
        c.collider(x, z, 11, 11, H, 60);
        beaconLight(c, x, H + 1, z, 0xff3a1a, 1.6);
        c.tower = { x, z, h: H };
        // viaduto curvo sobre o canal
        const pts = [];
        for (let i = 0; i <= 24; i++) pts.push(new THREE.Vector3(-1100 + i * 92, 15 + 3 * Math.sin(i * 0.6), 505 + 26 * Math.sin(i * 0.45)));
        const curve = new THREE.CatmullRomCurve3(pts);
        const shape = new THREE.Shape([[-1.4, -7], [0, -7], [0, 7], [-1.4, 7]].map(([a, b]) => new THREE.Vector2(a, b)));
        const via = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { steps: 160, extrudePath: curve, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0x8d8f92, roughness: 0.85 }));
        via.castShadow = via.receiveShadow = true;
        c.group.add(via);
        for (let i = 1; i < 24; i++) {
            c.reserve(pts[i].x, pts[i].z, 11);
            const col = new THREE.Mesh(unitBox(), via.material);
            col.scale.set(3, pts[i].y - 1, 3);
            col.position.set(pts[i].x, 0, pts[i].z);
            if (c.land(pts[i].x, pts[i].z) > -4) c.group.add(col);
        }
        // montanha cônica no horizonte
        const f = new THREE.ConeGeometry(1500, 780, 64, 20, true);
        const p = f.attributes.position, colr = [];
        for (let i = 0; i < p.count; i++) {
            const y = (p.getY(i) + 390) / 780;
            const k = 1 - 0.42 * Math.sin(Math.PI * y) - (y > 0.93 ? 0.1 : 0);
            const n = noise2(Math.atan2(p.getZ(i), p.getX(i)) * 6 + 20, y * 4 + 9, 0, 4);
            p.setXYZ(i, p.getX(i) * k + (y > 0.95 ? p.getX(i) * 3 : 0), Math.min(p.getY(i), 340), p.getZ(i) * k + (y > 0.95 ? p.getZ(i) * 3 : 0));
            const snow = smoothstep(0.55, 0.72, y + (n - 0.5) * 0.3);
            colr.push(lerp(0.1, 0.8, snow), lerp(0.12, 0.84, snow), lerp(0.17, 0.92, snow));
        }
        f.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
        f.computeVertexNormals();
        const fuji = new THREE.Mesh(f, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
        fuji.position.set(-2300, 380, -3300);
        c.group.add(fuji);
    },

    paris(c) {
        // torre de ferro: perfil exponencial, quatro pés abertos e três plataformas
        const x = -2 * c.px, z = 2.5 * c.pz - c.cfg.road / 2 - 60;
        c.reserve(x, z, 118);
        const H = 312;
        const w = (t) => 58 * Math.exp(-4.1 * t) + 1.6 * (1 - t) + 0.5;
        const iron = new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: 0.6, metalness: 0.45 });
        const tower = latticeTower({ height: H, width: w, levels: 44, beam: 2.3, material: iron, arch: 0.2 });
        tower.position.set(x, 0, z);
        c.group.add(tower);
        for (const [y, t] of [[57, 0.185], [115, 0.37], [276, 0.885]]) {
            const s = w(t) * 2 + 5;
            const d = new THREE.Mesh(unitBox(), iron);
            d.scale.set(s, 4.5, s);
            d.position.set(x, y, z);
            d.castShadow = true;
            c.group.add(d);
            if (y !== 57) c.collider(x, z, s, s, y + 4.5, y);
        }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            c.collider(x + sx * 40, z + sz * 40, 22, 22, 34);
        }
        for (let k = 0; k < 4; k++) {
            const arc = new THREE.Mesh(new THREE.TorusGeometry(31, 1.1, 8, 40, Math.PI), iron);
            const a = k * Math.PI / 2;
            arc.position.set(x + Math.sin(a) * 41, 14, z + Math.cos(a) * 41);
            arc.rotation.y = a;
            arc.scale.y = 1.15;
            c.group.add(arc);
        }
        c.collider(x, z, 9, 9, H, 62);
        c.tower = { x, z, h: H };
        for (let i = 0; i < 90; i++) {
            const a = c.rnd() * 6.28, r = 74 + c.rnd() * 40;
            c.tree(x + Math.cos(a) * r, z + Math.sin(a) * r, 1 + c.rnd() * 0.7);
        }
        // arco monumental no eixo da avenida
        const ax = 3 * c.px, az = 0;
        c.reserve(ax, az, 40);
        const stone = new THREE.MeshStandardMaterial({ color: 0xd8ccb2, roughness: 0.85 });
        const shape = new THREE.Shape();
        shape.moveTo(-22, 0); shape.lineTo(-22, 46); shape.lineTo(22, 46); shape.lineTo(22, 0); shape.lineTo(7.4, 0); shape.lineTo(7.4, 21);
        shape.absarc(0, 21, 7.4, 0, Math.PI, false);
        shape.lineTo(-7.4, 0); shape.lineTo(-22, 0);
        const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 22, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, bevelSegments: 2 }), stone);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(ax - 11, 0, az);
        arch.castShadow = arch.receiveShadow = true;
        c.group.add(arch);
        for (const [y, s] of [[31, 1.5], [36.5, 1.2], [46, 2.2]]) {
            const m = new THREE.Mesh(unitBox(), stone);
            m.scale.set(23 + s * 2, 1.2, 44 + s * 2);
            m.position.set(ax, y, az);
            m.castShadow = true;
            c.group.add(m);
        }
        c.collider(ax, az - 14.7, 23, 14.6, 48);
        c.collider(ax, az + 14.7, 23, 14.6, 48);
        c.collider(ax, az, 23, 16, 48, 28.5);
        c.arch = { x: ax, z: az };
        // pontes sobre o rio
        const deck = new THREE.MeshStandardMaterial({ color: 0xcabfa8, roughness: 0.85 });
        for (let i = -8; i <= 8; i += 2) {
            const bx = i * c.px;
            const mid = 330 + 60 * Math.sin(bx * 0.0034);
            const b = new THREE.Mesh(unitBox(), deck);
            b.scale.set(17, 1.6, 128);
            b.position.set(bx, 0.2, mid);
            b.castShadow = b.receiveShadow = true;
            c.group.add(b);
            for (const s of [-1, 1]) {
                const r = new THREE.Mesh(unitBox(), deck);
                r.scale.set(0.5, 1.1, 128);
                r.position.set(bx + s * 8.2, 1.8, mid);
                c.group.add(r);
            }
            for (let k = -1; k <= 1; k++) {
                const pier = new THREE.Mesh(unitBox(), deck);
                pier.scale.set(19, 5, 5);
                pier.position.set(bx, -4, mid + k * 34);
                c.group.add(pier);
            }
        }
    }
};
