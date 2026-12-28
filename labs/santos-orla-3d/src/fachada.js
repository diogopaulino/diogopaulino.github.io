/**
 * Material das torres da 1ª fila (geometria em torres.js): uma malha por setor, um material só.
 *
 * Cada quadrilátero traz a superfície em `aMat` e as medidas em metros em `aCell`:
 *   parede   aCell = (u, v, distância ao topo do pano, força do escorrido)
 *   vidro    aCell = (x, y, largura, altura) do vão;  aMat = (código, sorteio, caixilho, opções)
 *
 * Pintura, concreto e manchas vêm de fotos (assets/predios/parede.webp, 4 células de 2,6 m:
 * R = variação de cor em torno de 0,5; GB = relevo). Pastilha e granito são calculados na
 * medida real das peças (5 cm e 90 × 60 cm).
 *
 * Vidro: o raio de visão entra pelo vão e encontra a primeira face do cômodo (caixa de 4,4 m,
 * interior mapping). Na frente dele, por folha: persiana de enrolar, cortina ou nada. Cada folha
 * tem um desvio próprio de até 0,5°, que quebra o reflexo como nas esquadrias de verdade. O
 * reflexo soma ao céu do ambiente a copa do jardim (lado do mar, a 45 m) e os prédios vizinhos
 * (lado da cidade, a 24 m), achados pela direção refletida.
 */
import * as THREE from 'three';

export const MAT = { paint: 0, tile: 1, granite: 2, concrete: 3, metal: 4, wood: 5, glass: 6, mirror: 7, ac: 8, roof: 9, grille: 10, block: 11, lamp: 12, telha: 13 };
/** Opções do vão (bits de aMat.w). */
export const PANE = { transom: 1, low: 2, shutter: 4, curtain: 8, lobby: 16, dark: 32, enclosed: 64 };
/** Caixilhos: branco, preto, bronze, alumínio natural, verde, azul e madeira. */
export const FRAME = { white: 0, black: 1, bronze: 2, alu: 3, green: 4, blue: 5, wood: 6 };

let wallMap = null;
/** Fotos de superfície: 0 reboco, 1 concreto, 2 manchas verticais, 3 concreto sujo, 4 madeira (veio em x). */
export function wallTexture() {
    if (wallMap) return wallMap;
    // uma célula por camada do array: cada uma repete sozinha, com mipmap próprio
    const size = 512;
    const data = new Uint8Array(size * size * 4 * 5);
    for (let i = 0; i < data.length; i += 4) data.set([128, 128, 128, 255], i);
    wallMap = new THREE.DataArrayTexture(data, size, size, 5);
    wallMap.wrapS = wallMap.wrapT = THREE.RepeatWrapping;
    wallMap.minFilter = THREE.LinearMipmapLinearFilter;
    wallMap.magFilter = THREE.LinearFilter;
    wallMap.generateMipmaps = true;
    wallMap.anisotropy = 8;
    wallMap.needsUpdate = true;
    const photo = async (file) => {
        const img = new Image();
        img.src = new URL(`../assets/predios/${file}`, import.meta.url).href;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        return g;
    };
    Promise.all([photo('parede.webp'), photo('madeira.webp')]).then(([wall, wood]) => {
        for (let k = 0; k < 4; k++) data.set(wall.getImageData((k % 2) * size, (k >> 1) * size, size, size).data, k * size * size * 4);
        data.set(wood.getImageData(0, 0, size, size).data, 4 * size * size * 4);
        wallMap.needsUpdate = true;
    }).catch((err) => console.warn('Orla: superfícies sem a foto', err));
    return wallMap;
}

const HEAD = /* glsl */ `
    uniform highp sampler2DArray uWall;
    uniform float uNightLights;
    varying vec4 vCell;
    varying vec4 vKind;
    varying vec3 vFn;
    varying vec3 vFp;
    float fRough, fGlass, fMirror, fMetal;
    vec3 fEmit, fBump, fTint;
    float fHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
    }
    float fNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0)), f.x), f.y);
    }
    float fBand(float d, float half_, float aa) { return 1.0 - smoothstep(half_ - aa, half_ + aa, abs(d)); }`;

const SURFACE = /* glsl */ `
{
    fRough = 0.86; fGlass = 0.0; fMirror = 0.0; fMetal = 0.0;
    fEmit = vec3(0.0); fBump = vec3(0.0); fTint = vec3(1.0);
    float code = floor(vKind.x * 255.0 + 0.5);
    float sid = floor(vKind.y * 255.0 + 0.5);
    float seed = sid / 255.0;
    vec3 n = normalize(vFn);
    vec3 t = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-5, 0.0, 0.0));
    vec3 c = diffuseColor.rgb;
    if (code < 5.5 || code > 8.5) {
        vec2 uv = abs(n.y) > 0.5 ? vFp.xz : vCell.xy;
        vec2 fw = fwidth(uv) + 1e-5;
        float px = max(fw.x, fw.y);
        float near = 1.0 - smoothstep(0.012, 0.06, px);
        float layer = code > 2.5 && code < 3.5 ? 1.0 : 0.0;
        vec3 photo = texture(uWall, vec3(uv / 2.6, layer)).rgb;
        vec3 wide = texture(uWall, vec3(uv.yx / 11.0 + seed, 3.0)).rgb;
        float upright = step(abs(n.y), 0.5);
        if (code < 0.5) {
            // tinta sobre reboco: grão da foto, demãos desiguais e ondulação do pano
            c *= mix(1.0, photo.r * 2.0, 0.8) * mix(1.0, wide.r * 2.0, 0.16);
            fBump = vec3(photo.gb - 0.5, 0.0) * 1.1;
        } else if (code < 1.5) {
            // pastilha de 5 cm com rejunte de 4 mm e tom por peça
            vec2 g = uv / 0.05;
            vec2 q = abs(fract(g) - 0.5);
            float seen = 1.0 - smoothstep(0.25, 0.7, px / 0.05);
            float joint = max(smoothstep(0.42, 0.47, q.x), smoothstep(0.42, 0.47, q.y));
            float tone = fHash(floor(g) + seed * 91.0);
            c *= mix(0.96, mix(0.9 + 0.2 * tone, 0.66, joint), seen);
            c *= 0.94 + 0.12 * fNoise(uv * 0.7 + seed * 40.0);
            fRough = mix(0.5, mix(0.28, 0.9, joint), seen);
            fBump = vec3((vec2(fHash(floor(g)), fHash(floor(g) + 7.0)) - 0.5) * 0.09 * seen, 0.0);
        } else if (code < 2.5) {
            // granito polido em placas de 90 × 60 cm
            vec2 g = uv / vec2(0.9, 0.6);
            vec2 q = (0.5 - abs(fract(g) - 0.5)) * vec2(0.9, 0.6);
            float joint = 1.0 - smoothstep(0.002, 0.005 + px, min(q.x, q.y));
            float grain = fNoise(uv * 95.0) * 0.6 + fNoise(uv * 210.0) * 0.4;
            c *= mix(1.0, 0.62 + 0.76 * grain, near) * (0.92 + 0.16 * fHash(floor(g) + seed * 31.0));
            c *= 1.0 - 0.55 * joint * (1.0 - smoothstep(0.05, 0.3, px));
            fRough = 0.22 + 0.2 * joint;
            fBump = vec3((vec2(fHash(floor(g) + 3.0), fHash(floor(g) + 9.0)) - 0.5) * 0.012, 0.0);
        } else if (code < 3.5) {
            c *= mix(1.0, photo.r * 2.0, 1.15) * mix(1.0, wide.r * 2.0, 0.3);
            fBump = vec3(photo.gb - 0.5, 0.0) * 1.5;
            fRough = 0.9;
        } else if (code < 4.5) {
            fRough = 0.42; fMetal = 0.35;
            c *= 0.96 + 0.08 * photo.r;
        } else if (code < 5.5) {
            // lambri: réguas de 12 cm
            float r = uv.x / 0.12;
            float gap = smoothstep(0.44, 0.49, abs(fract(r) - 0.5)) * (1.0 - smoothstep(0.02, 0.09, px));
            c *= (0.78 + 0.4 * fHash(vec2(floor(r), seed * 60.0))) * (0.9 + 0.2 * fNoise(uv * vec2(60.0, 2.5))) * (1.0 - 0.7 * gap);
            fRough = 0.55;
        } else if (code < 9.5) {
            // manta asfáltica e proteção mecânica da cobertura
            c *= mix(1.0, wide.r * 2.0, 0.6) * (0.9 + 0.2 * fNoise(uv * 3.0));
            fRough = 0.95;
        } else if (code < 10.5) {
            // veneziana / porta de enrolar de alumínio: lâminas de 9 cm
            float y = fract(uv.y / 0.09);
            c *= mix(0.86, 0.68 + 0.4 * smoothstep(0.0, 0.9, y), 1.0 - smoothstep(0.03, 0.09, fw.y));
            fRough = 0.5; fMetal = 0.4;
        } else if (code < 11.5) {
            // cobogó de 20 cm
            vec2 g = uv / 0.2;
            vec2 q = abs(fract(g) - 0.5);
            float hole = (1.0 - smoothstep(0.3, 0.34, max(q.x, q.y))) * smoothstep(0.03, 0.06, abs(q.x - q.y));
            c *= mix(0.62, mix(1.0, 0.16, hole), 1.0 - smoothstep(0.05, 0.16, px));
        } else if (code < 12.5) {
            fEmit = c * (0.35 + 3.4 * uNightLights);
        } else {
            // telha de barro: canais de 21 cm e fiadas de 36 cm, na medida do pano inclinado
            vec2 g = vCell.xy / vec2(0.21, 0.36);
            float seen = 1.0 - smoothstep(0.03, 0.14, max(fwidth(vCell.x), fwidth(vCell.y)));
            float barrel = sin(fract(g.x) * 3.14159);
            float lap = smoothstep(0.0, 0.16, fract(g.y));
            c *= mix(0.86, (0.42 + 0.62 * barrel) * mix(0.62, 1.0, lap), seen);
            c *= 0.8 + 0.4 * fHash(floor(g) + seed * 53.0);
            c = mix(c, vec3(0.1, 0.095, 0.085), 0.42 * smoothstep(0.45, 0.85, fNoise(vCell.xy * 0.55 + seed * 20.0)));
            fRough = 0.92;
        }
        if (upright > 0.5 && code < 3.5) {
            // escorrido de chuva que nasce no peitoril e na platibanda, e sujeira que sobe do chão
            float run = texture(uWall, vec3(vec2(uv.x / 3.1 + seed, uv.y / 9.0), 2.0)).r * 2.0;
            float drip = clamp((1.02 - run) * 2.6, 0.0, 1.0) * exp(-max(vCell.z, 0.0) / 1.15) * vCell.w;
            float mold = smoothstep(0.5, 0.95, fNoise(uv * vec2(1.6, 0.5) + seed * 17.0)) * exp(-max(vCell.z, 0.0) / 0.45) * vCell.w;
            float splash = (1.0 - smoothstep(0.0, 1.3, vFp.y - 2.6)) * 0.3;
            c = mix(c, c * vec3(0.5, 0.48, 0.45), clamp(drip * 0.62 + mold * 0.5 + splash, 0.0, 0.8));
            c *= mix(1.0, clamp(run, 0.6, 1.25), 0.18);
        }
    } else if (code > 7.5) {
        // condensadora: chapa branca, grade e ventilador
        vec2 p = vCell.xy;
        vec2 aa = fwidth(p) + 1e-4;
        float seen = 1.0 - smoothstep(0.012, 0.05, aa.x);
        c *= 0.9 + 0.1 * fNoise(p * 9.0 + seed * 50.0);
        if (vCell.w > 0.0) {
            float r = length((p - vec2(vCell.z * 0.36, vCell.w * 0.5)) / vec2(vCell.w * 0.44));
            float grille = 0.35 + 0.35 * step(0.5, fract(r * 9.0));
            c *= mix(1.0, grille, (1.0 - smoothstep(0.95, 1.0, r)) * mix(0.8, 1.0, seen));
            c *= 1.0 - 0.4 * step(vCell.z * 0.76, p.x) * step(0.5, fract(p.y * 24.0)) * seen;
            c = mix(c, vec3(0.42, 0.24, 0.12), 0.35 * smoothstep(0.55, 0.9, fNoise(p * vec2(5.0, 1.5) + seed * 90.0)) * (1.0 - p.y / vCell.w));
        }
        fRough = 0.55;
    } else {
        vec2 p = vCell.xy;
        vec2 size = vCell.zw;
        vec2 aa = fwidth(p) + 1e-4;
        float seen = 1.0 - smoothstep(0.02, 0.09, max(aa.x, aa.y));
        float pack = floor(vKind.z * 255.0 + 0.5);
        float panes = max(1.0, mod(pack, 16.0));
        float fi = floor(pack / 16.0);
        int opt = int(vKind.w * 255.0 + 0.5);
        bool mirror = code > 6.5;
        bool lobby = (opt & 16) != 0;
        vec3 v = normalize(vFp - cameraPosition);
        float inward = max(0.1, -dot(v, n));
        vec2 s = vec2(dot(v, t), v.y) / inward;

        float pw = size.x / panes;
        float id = clamp(floor(p.x / pw), 0.0, panes - 1.0);
        float lx = p.x - id * pw;
        float s1 = fHash(vec2(sid, 3.0));
        float s2 = fHash(vec2(sid, 19.0));
        float leaf = fHash(vec2(sid + id * 7.0, 41.0));

        // caixilho: marco de 4,5 cm, montantes de 4 cm, travessa e peitoril de vidro
        float bw = mirror ? 0.022 : 0.045;
        float edge = min(min(p.x, size.x - p.x), min(p.y, size.y - p.y));
        float bars = 1.0 - smoothstep(bw - aa.x, bw + aa.x, edge);
        float mull = panes > 1.5 ? 1.0 - smoothstep(bw * 0.45 - aa.x, bw * 0.45 + aa.x, min(lx, pw - lx)) : 0.0;
        bars = max(bars, mull);
        if ((opt & 1) != 0) bars = max(bars, fBand(p.y - size.y * 0.76, 0.022, aa.y));
        if ((opt & 2) != 0) bars = max(bars, fBand(p.y - size.y * 0.32, 0.022, aa.y));
        bars = mix(clamp((bw * 2.0 + bw * (panes - 1.0)) / size.x, 0.0, 0.5), bars, mix(0.55, 1.0, seen));
        vec3 frameC = fi < 0.5 ? vec3(0.78, 0.78, 0.76) : fi < 1.5 ? vec3(0.025, 0.027, 0.03) : fi < 2.5 ? vec3(0.12, 0.075, 0.045)
            : fi < 3.5 ? vec3(0.46, 0.47, 0.48) : fi < 4.5 ? vec3(0.05, 0.16, 0.11) : fi < 5.5 ? vec3(0.05, 0.12, 0.32) : vec3(0.24, 0.12, 0.06);

        // cômodo: 40 cm além do vão para cada lado, forro 45 cm acima, piso no nível da laje
        float down = size.y > 1.9 ? 0.05 : 0.95;
        vec2 lo = vec2(-0.7, -down);
        vec2 hi = vec2(size.x + 0.7, size.y + 0.45);
        float deep = lobby ? 6.0 : 4.4;
        vec2 hit = (mix(lo, hi, step(vec2(0.0), s)) - p) / (sign(s) * max(abs(s), vec2(1e-3)));
        float tr = min(min(hit.x, hit.y), deep);
        vec2 at = p + s * tr;
        vec3 paintIn = lobby ? vec3(0.62, 0.54, 0.44) : s2 < 0.45 ? vec3(0.74, 0.71, 0.65) : s2 < 0.75 ? vec3(0.6, 0.64, 0.64) : vec3(0.7, 0.58, 0.45);
        vec3 face = tr > deep - 0.01 ? paintIn : hit.x < hit.y ? paintIn * 0.82 : s.y > 0.0 ? vec3(0.85) : lobby ? vec3(0.5, 0.48, 0.44) : vec3(0.34, 0.24, 0.16);
        if (tr > deep - 0.01) {
            // fundo: porta, quadro ou estante; na portaria, painel de madeira
            float k = floor(s1 * 4.0);
            vec2 o = at - vec2(size.x * (0.2 + 0.5 * s2), 0.0);
            if (lobby) face = mix(vec3(0.34, 0.2, 0.11), paintIn, step(0.55, fract(at.x / 3.2)));
            else if (k < 1.0) face = mix(face, vec3(0.3, 0.2, 0.13), step(abs(o.x), 0.42) * step(at.y, 1.2));
            else if (k < 3.0) face = mix(face, vec3(s2, 0.42 * s1 + 0.1, 0.32) * 0.6, step(abs(o.x), 0.5) * step(abs(at.y - 0.75), 0.33));
        }
        float falloff = exp(-tr * 0.42);
        vec3 room = face * mix(0.05, 0.42, falloff);
        float lampFall = 0.35 + 0.65 * exp(-0.9 * length(vec3(at - vec2(size.x * 0.5, hi.y), tr - deep * 0.5) * vec3(0.7, 1.0, 0.6)));

        // cortina 12 cm atrás do vidro
        vec3 cloth = s1 < 0.55 ? vec3(0.78, 0.75, 0.69) : s1 < 0.8 ? vec3(0.6, 0.6, 0.58) : vec3(0.62, 0.5, 0.38);
        vec2 pc = p + s * 0.12;
        float cur = 0.0;
        if ((opt & 8) != 0 && s2 > 0.3) {
            float gap = s2 > 0.75 ? 0.0 : (0.15 + 0.5 * s1) * size.x * 0.5;
            cur = step(gap, abs(pc.x - size.x * (0.35 + 0.3 * leaf)));
            cloth *= mix(0.86, 0.74 + 0.26 * sin(pc.x * 46.0 + 2.0 * sin(pc.x * 9.0 + s1 * 6.0)), seen);
        }
        vec3 inside = mix(room, cloth * 0.36, cur);

        vec3 glassC = inside * mix(vec3(1.0), c, mirror ? 0.9 : 0.5);
        if (mirror) glassC = c * 0.055 + inside * 0.1 * (0.3 + 0.7 * uNightLights);
        if ((opt & 32) != 0) glassC *= 0.5;

        // persiana de enrolar por folha: recolhida, a meia altura ou baixada
        float shut = 0.0;
        if ((opt & 4) != 0) {
            float r = fHash(vec2(sid + floor(id * 0.5) * 11.0, 77.0));
            float drop = r < 0.4 ? 0.06 : r < 0.72 ? 0.18 + 1.6 * (r - 0.4) : 1.0;
            shut = smoothstep(-aa.y, aa.y, p.y - size.y * (1.0 - drop));
        }
        float slat = fract(p.y / 0.045);
        vec3 shutC = (s1 < 0.6 ? vec3(0.62, 0.62, 0.6) : s1 < 0.85 ? vec3(0.66, 0.61, 0.52) : vec3(0.5, 0.52, 0.53)) * mix(0.86, 0.72 + 0.34 * smoothstep(0.0, 0.6, slat), seen);
        shutC *= 0.9 + 0.2 * fNoise(p * vec2(2.0, 0.8) + seed * 70.0);

        float open = 0.0;
        // folha de correr aberta: o vão mostra o cômodo sem reflexo
        if (!mirror && !lobby && panes > 1.5 && s1 > 0.55 && size.y < 2.6) open = step(abs(id - floor(s2 * panes)), 0.1) * (1.0 - bars);
        c = mix(glassC, shutC, shut);
        c = mix(c, frameC, bars);
        fGlass = (1.0 - bars) * (1.0 - shut) * (1.0 - open);
        fMirror = mirror ? fGlass : 0.0;
        fTint = mirror ? diffuseColor.rgb : vec3(0.92, 1.0, 0.98);
        fRough = mix(0.5, 0.045, fGlass);
        // desvio de cada folha e a barriga do vidro
        vec2 bend = (vec2(leaf, fHash(vec2(leaf, seed))) - 0.5) * (mirror ? 0.014 : 0.01);
        bend += (vec2(fNoise(p * 1.7 + leaf * 30.0), fNoise(p * 1.7 + 50.0 + leaf * 30.0)) - 0.5) * (mirror ? 0.022 : 0.012);
        fBump = vec3(bend * fGlass, 1.0);

        float on = lobby ? 1.0 : step(1.0 - 0.4 * uNightLights, fHash(vec2(sid, 201.0))) * step(0.02, uNightLights);
        vec3 warm = s1 > 0.8 ? vec3(0.72, 0.86, 1.0) : s1 > 0.4 ? vec3(1.0, 0.74, 0.46) : vec3(1.0, 0.58, 0.28);
        vec3 glow = mix(face * lampFall, cloth * 0.55, cur) * (1.0 - shut) * (1.0 - bars);
        fEmit = warm * glow * on * (lobby ? 0.16 + 1.7 * uNightLights : (mirror ? 0.8 : 1.5) * uNightLights);
    }
    diffuseColor.rgb = c;
}`;

// reflexo do entorno próximo por cima do céu do ambiente
const REFLECT = /* glsl */ `
#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
if (fGlass > 0.01) {
    vec3 r = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    float run = max(length(r.xz), 0.05);
    vec2 dir = r.xz / run;
    vec3 day = iblIrradiance * RECIPROCAL_PI;
    // perto do horizonte o mapa do céu tem poucos texels: lê um pouco acima e põe o mar embaixo
    vec3 up_ = normalize(vec3(r.x, max(r.y, 0.09), r.z));
    radiance = textureCubeUV(envMap, envMapRotation * up_, 0.05).rgb * envMapIntensity;
    radiance = mix(radiance, (r.z > 0.0 ? vec3(0.2, 0.27, 0.28) : vec3(0.4, 0.38, 0.34)) * day * 1.6, smoothstep(0.02, -0.02, r.y));
    float h0 = vFp.y - 2.6;
    vec3 scene;
    float cover;
    if (r.z > 0.0) {
        vec2 q = vFp.xz + dir * 45.0;
        float y = h0 + r.y / run * 45.0;
        float side = q.x + q.y * 0.4;
        float top = 6.5 + 4.5 * fNoise(vec2(side / 5.5, 3.0)) + 1.4 * fNoise(vec2(side * 1.3, y * 0.9));
        cover = 1.0 - smoothstep(top - 0.5, top + 0.4, y);
        float leaf = fNoise(vec2(side * 1.8, y * 1.8));
        scene = mix(vec3(0.05, 0.1, 0.03), vec3(0.2, 0.3, 0.09), leaf) * (0.5 + 0.09 * clamp(y, 0.0, 9.0));
        scene = mix(vec3(0.16, 0.22, 0.09), scene, smoothstep(-0.5, 1.5, y));
    } else {
        vec2 q = vFp.xz + dir * 24.0;
        float y = h0 + r.y / run * 24.0;
        float side = abs(n_.x) > 0.7 ? q.y : q.x;
        float lot = floor(side / 17.0);
        float top = 14.0 + 30.0 * fHash(vec2(lot, 5.0));
        cover = 1.0 - smoothstep(top - 0.1, top + 0.1, y);
        vec2 f = fract(vec2(side / 3.4, y / 3.0));
        float pane = step(0.2, f.x) * step(f.x, 0.8) * step(0.32, f.y) * step(f.y, 0.8);
        scene = mix(vec3(0.5, 0.48, 0.44), vec3(0.66, 0.62, 0.52), fHash(vec2(lot, 9.0))) * mix(0.75, 0.16, pane);
        scene = mix(vec3(0.14), scene, smoothstep(0.0, 0.4, y));
    }
    radiance = mix(radiance, scene * day * 1.7, cover * fGlass * 0.94);
}
#endif`;

/** @param {{value:number}} night 0 de dia, 1 de noite */
export function towerMaterial(night) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, envMapIntensity: 1.05 });
    m.name = 'orlaTorre';
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNightLights = night;
        sh.uniforms.uWall = { value: wallTexture() };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aCell;\nattribute vec4 aMat;\nvarying vec4 vCell;\nvarying vec4 vKind;\nvarying vec3 vFn;\nvarying vec3 vFp;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vCell = aCell;
                vKind = aMat;
                vFn = normal;
                vFp = (modelMatrix * vec4(position, 1.0)).xyz;
                // cor de 8 bits em sRGB: volta ao linear aqui
                vColor.rgb = mix(vColor.rgb / 12.92, pow((vColor.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, vColor.rgb));
                // o ACES da cena escurece e satura os tons médios: a tinta amostrada em foto é
                // clareada antes, mais quanto mais escura (branco e creme não mudam)
                float lum_ = dot(vColor.rgb, vec3(0.2126, 0.7152, 0.0722));
                vColor.rgb = pow(vColor.rgb, vec3(mix(0.74, 1.0, smoothstep(0.18, 0.62, lum_))));`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\n${HEAD}`)
            .replace('#include <color_fragment>', `#include <color_fragment>\n${SURFACE}`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
            .replace('#include <normal_fragment_maps>', `
                vec3 n_ = normalize(vFn);
                {
                    vec3 t_ = normalize(vec3(n_.z, 0.0, -n_.x) + vec3(1e-5, 0.0, 0.0));
                    float k = fBump.z > 0.5 ? 1.0 : 1.0 - smoothstep(0.006, 0.03, max(fwidth(vCell.x), fwidth(vCell.y)));
                    if (abs(n_.y) < 0.5) normal = normalize(normal + (viewMatrix * vec4(t_ * fBump.x + vec3(0.0, fBump.y, 0.0), 0.0)).xyz * k);
                }`)
            // vidro comum de duas faces ≈ 8 %; espelhado ≈ 45 % na cor da película
            .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
                material.specularColorBlended = mix(material.specularColorBlended, vec3(0.085), fGlass);
                material.specularColorBlended = mix(material.specularColorBlended, mix(vec3(0.62), fTint, 0.5) * 0.95, fMirror);
                // o reflexo do ambiente lê specularColor; o da luz direta, o Blended
                material.specularColor = mix(material.specularColor, material.specularColorBlended, fGlass);`)
            .replace('#include <lights_fragment_maps>', REFLECT)
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEmit;');
    };
    m.customProgramCacheKey = () => 'orlaTorreV3';
    return m;
}
