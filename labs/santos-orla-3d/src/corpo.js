/**
 * Corpo, idade e roupa de cada pessoa da orla, sorteados pelo endereço dela (`who`): a mesma
 * pessoa volta sempre igual. São 17 modelos; o resto vem daqui, sem malha nem textura a mais.
 *
 * QUEM (frações dos adultos; ESTIMATIVA a partir do perfil da cidade, uma das mais idosas do país)
 *   idoso 27% na rua e no jardim, 20% na areia · obeso 13% · acima do peso 24% · forte 16% ·
 *   magro 14% · o resto tem o corpo do modelo.
 *
 * CORPO (metros, na pose de repouso; o shader empurra o vértice pela normal)
 *   g = gordura (−0,5 a 1,25)   m = músculo (0 a 1)
 *   tronco  g·(0,022 + 0,075·barriga·frente) + m·0,02·peito − m·0,008·cintura
 *   barriga = exp(−((y − 1,08)/0,15)²)     peito = exp(−((y − 1,36)/0,12)²)
 *   braço   g·0,016 + m·0,014              coxa g·0,028 + m·0,009, some até o tornozelo
 *   os braços se afastam g·0,04 + m·0,016 para não entrar no tronco
 *
 * ROUPA DE PRAIA: nos dois modelos em traje de banho, a sunga e o biquíni mudam de cor e, por
 * cima da pele, entram bermuda ou short (até a altura `hem`), regata ou maiô. Quem está na
 * calçada quase sempre põe short; na água, só o traje de banho.
 *
 * CALOR: quem veio de calça no modelo troca por short, bermuda ou saia na maior parte das vezes
 * (`dress`): acima da barra a calça vira o pano novo, abaixo vira a pele da própria pessoa, cujo
 * tom médio é medido nas mãos de cada modelo (`TONES`). Cabelo, óculos e tatuagem: visual.js.
 *
 * TREINO: quem corre, e um em cada quatro que caminha no calçadão, vai de lycra (legging, corsário
 * ou short colado, sem a folga da bermuda), top ou regata, e tênis.
 * PÉS (`foot`): 0 o calçado do modelo · 1 descalço · 2 chinelo · 3 tênis. Areia: 70% descalços.
 */
import * as THREE from 'three';
import { inkOf, styleOf } from './visual.js';

/** Primeiro texel do corpo na linha da pessoa (o anterior guarda o matiz da roupa). */
export const BODY_TEXEL = 17 * 3 + 1;

export const BODY_VERTEX = /* glsl */ `
varying vec4 vPart;
varying vec3 vRest;
varying float vRow;
vec4 partOf(float b) {
    return b < 2.5 ? vec4(1.0, 0.0, 0.0, 0.0) : b < 4.5 ? vec4(0.0, 1.0, 0.0, 0.0) : b < 10.5 ? vec4(0.0, 0.0, 1.0, 0.0) : vec4(0.0, 0.0, 0.0, 1.0);
}
attribute vec3 aBare;
attribute vec3 aBareN;
attribute vec3 aShoe;
/** Quanto do vértice sai da roupa do modelo: x perna, pé ou braço nu · y tênis (pernas.js). */
vec2 crowdBare(float y, vec4 part) {
    int row = int(aRow + 0.5);
    float code = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 6}, row), 0).a + 0.1;
    float hem = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 1}, row), 0).a;
    if (texelFetch(uCrowd, ivec2(${BODY_TEXEL + 3}, row), 0).a > 3.5) hem = 0.8;
    float sleeve = floor(code / 8.0);
    code -= sleeve * 8.0;
    float foot = floor(code * 0.5), dress = step(0.5, code - foot * 2.0);
    float leg = dress * step(0.02, hem) * step(0.5, part.w) * (1.0 - smoothstep(hem - 0.004, hem + 0.018, y));
    if (y < 0.115) {
        if (foot > 2.5) return vec2(0.0, step(0.5, part.w));
        if (foot < 0.5) leg *= smoothstep(0.07, 0.105, y);
    }
    return vec2(max(leg, sleeve * step(0.5, part.z) * smoothstep(0.9, 0.93, y) * (1.0 - smoothstep(1.225, 1.245, y))), 0.0);
}
vec3 crowdNormal(vec3 p, vec3 n) {
    vec2 w = crowdBare(p.y, mix(partOf(aBody.z), partOf(aBody.y), aMix));
    return w.x > 0.0 ? normalize(mix(n, aBareN, w.x)) : n;
}
vec3 crowdBody(vec3 p, vec3 n) {
    int row = int(aRow + 0.5);
    vec4 who = texelFetch(uCrowd, ivec2(${BODY_TEXEL}, row), 0);
    vec4 low = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 1}, row), 0);
    vec4 top = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 2}, row), 0);
    vec4 part = mix(partOf(aBody.z), partOf(aBody.y), aMix);
    vPart = part;
    vec2 nude = crowdBare(p.y, part);
    p = mix(mix(p, aBare, nude.x), aShoe, nude.y);
    if (nude.x > 0.0) n = normalize(mix(n, aBareN, nude.x));
    vRest = p;
    vRow = aRow;
    vec4 more = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 3}, row), 0);
    float foot = floor(mod(texelFetch(uCrowd, ivec2(${BODY_TEXEL + 6}, row), 0).a + 0.1, 8.0) * 0.5);
    float g = who.x, m = who.y;
    float y = p.y;
    float belly = exp(-pow((y - 1.08) / 0.15, 2.0));
    float bust = exp(-pow((y - 1.36) / 0.12, 2.0));
    float front = 0.45 + 0.75 * max(n.z, 0.0);
    float up = part.x * (g * (0.022 + 0.075 * belly * front) + m * (0.02 * bust * (0.6 + 0.5 * abs(n.z)) - 0.008 * belly));
    up += part.z * (g * 0.016 + m * 0.014) * smoothstep(0.92, 1.12, y);
    up += part.w * (g * 0.028 + m * 0.009) * smoothstep(0.1, 0.8, y);
    up += part.y * max(g, 0.0) * 0.011 * smoothstep(1.7, 1.56, y);
    // pano solto da bermuda: 6 mm no cós, 24 mm na barra
    float leg = part.w + part.x;
    if (low.a > 0.02 && low.a < 0.8 && more.a > 3.5) up += step(0.5, leg) * step(low.a, y) * smoothstep(1.03, 1.0, y) * 0.003;
    else if (low.a > 0.02 && low.a < 0.8) up += step(0.5, leg) * smoothstep(low.a - 0.012, low.a + 0.006, y) * smoothstep(1.02, 0.98, y) * mix(0.024, 0.006, clamp((y - low.a) / (0.98 - low.a), 0.0, 1.0));
    if (part.w > 0.5) up += foot > 1.5 && foot < 2.5 ? step(y, 0.02) * 0.011 : 0.0;
    if (top.a > 0.5) up += step(0.5, part.x) * smoothstep(0.93, 0.96, y) * 0.006;
    p += n * up;
    p.x += sign(p.x) * smoothstep(0.08, 0.19, abs(p.x)) * smoothstep(0.98, 1.12, y + part.z) * (part.z + part.x) * (max(g, 0.0) * 0.04 + m * 0.016);
    // criança: cabeça grande para o corpo, olho grande, bochecha, queixo e nariz curtos
    float kid = max(-who.w, 0.0);
    if (kid > 0.0) {
        p.xz += n.xz * kid * (part.z * 0.007 + part.w * 0.008 * smoothstep(0.08, 0.2, y));
        float face = step(0.5, part.y) * smoothstep(1.55, 1.58, y);
        vec3 q = p;
        for (float s = -1.0; s < 2.0; s += 2.0) {
            vec2 d = p.xy - vec2(s * 0.034, 1.684);
            q.xy += d * 0.32 * exp(-dot(d, d) / 0.0005) * step(0.05, p.z);
        }
        float under = max(1.684 - p.y, 0.0), cheek = exp(-pow((p.y - 1.632) / 0.03, 2.0));
        q.y += under * 0.17 - smoothstep(0.0, 0.06, p.y - 1.684) * 0.004;
        q.x *= 1.0 + 0.05 * cheek * smoothstep(0.02, 0.055, abs(p.x)) - 0.13 * smoothstep(1.62, 1.565, p.y);
        q.z -= max(p.z - 0.132, 0.0) * 0.55 * (1.0 - smoothstep(0.014, 0.024, abs(p.x))) * step(p.y, 1.68);
        p = mix(p, q, face * kid);
        float skull = part.y * smoothstep(1.49, 1.57, y);
        p = mix(p, vec3(0.0, 1.54, 0.02) + (p - vec3(0.0, 1.54, 0.02)) * vec3(1.14, 1.23, 1.2), skull * kid);
    }
    return p;
}`;

export const BODY_FRAGMENT = /* glsl */ `
uniform highp sampler2D uCrowd;
uniform sampler2D uInk;
varying vec4 vPart;
varying vec3 vRest;
varying float vRow;
float inkCell(float id, vec2 uv) {
    float k = id - 1.0;
    vec2 cell = k < 4.5 ? vec2(k, 1.0) : vec2(k - 5.0, 0.0);
    return textureGrad(uInk, (cell + clamp(uv, 0.02, 0.98)) / vec2(8.0, 2.0), dFdx(uv) * vec2(0.125, 0.5), dFdy(uv) * vec2(0.125, 0.5)).a;
}
float inkOn(vec4 ink) {
    float side = vRest.x > 0.0 ? ink.x : ink.y;
    float a = 0.0;
    if (vPart.z > 0.5 && side > 0.5) {
        // braço: volta de 26 cm; fechamento do ombro ao punho, peça só no antebraço ou no alto
        float turn = atan(vRest.z, abs(vRest.x) - 0.195) / 6.2832 + 0.5;
        if (side < 5.5) a = inkCell(side, vec2(fract(turn), fract(vRest.y * 5.2))) * step(0.915, vRest.y) * step(vRest.y, 1.42);
        else {
            vec2 q = vec2((fract(turn + 0.5) - 0.5) * 2.6 + 0.5, (vRest.y - (mod(side, 2.0) < 0.5 ? 0.98 : 1.24)) / 0.11);
            if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) a = inkCell(side, q);
        }
    } else if (vPart.x > 0.5 && abs(ink.z) > 0.5 && vRest.z * ink.z > 0.0) {
        float big = ink.z < 0.0 ? 0.24 : 0.12;
        vec2 q = vec2((ink.z < 0.0 ? -vRest.x : vRest.x - 0.075) / big + 0.5, (vRest.y - (ink.z < 0.0 ? 1.19 : 1.3)) / big);
        if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) a = inkCell(abs(ink.z), q);
    } else if (vPart.w > 0.5 && ink.w > 0.5 && vRest.x > 0.0 && vRest.y < 0.46) {
        float turn = atan(vRest.z, vRest.x - 0.095) / 6.2832 + 0.5;
        vec2 q = ink.w < 5.5 ? vec2(fract(turn), fract(vRest.y * 4.6)) : vec2((fract(turn + 0.5) - 0.5) * 2.4 + 0.5, (vRest.y - 0.24) / 0.15);
        if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) a = inkCell(ink.w, q) * step(0.14, vRest.y);
    }
    return a;
}
vec3 bodyPrint(vec3 c, float id) {
    if (id < 0.5) return c;
    // lycra: brilho leve e recorte lateral mais escuro
    if (id > 3.5) return c * (0.86 + 0.2 * abs(vRest.z) / 0.12) * mix(1.0, 0.55, step(abs(vRest.z + 0.01), 0.026) * step(0.1, abs(vRest.x)));
    vec3 light = mix(c, vec3(0.86, 0.84, 0.78), 0.82);
    float seed = fract(id) * 2.2;
    if (id < 1.5) {
        // listra deitada ou em pé, larga ou fina
        float q = seed > 0.66 ? atan(vRest.x, vRest.z) * (3.0 + 6.0 * seed) : vRest.y * (9.0 + 26.0 * seed);
        return mix(c, light, smoothstep(0.4, 0.5, abs(fract(q) - 0.5) * 2.0 - 0.45 * fract(seed * 7.0)));
    }
    if (id < 2.5) {
        vec2 q = vec2(atan(vRest.x, vRest.z) * 2.6, vRest.y * 15.0) * (0.75 + 1.1 * seed) + seed * 9.0;
        vec2 i = floor(q), f = fract(q) - 0.5;
        float k = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5);
        float petal = 0.2 + 0.05 * k + (0.04 + 0.1 * fract(seed * 5.0)) * cos(atan(f.y, f.x) * (seed > 0.6 ? 3.0 : 5.0) + k * 6.0);
        return mix(c, mix(light, mix(vec3(0.75, 0.3, 0.08), c * 0.35, step(0.4, fract(seed * 3.0))), step(0.6, k)), 1.0 - smoothstep(petal - 0.05, petal + 0.03, length(f)));
    }
    return mix(c, light, step(0.13, abs(vRest.x)) * step(abs(vRest.z + 0.005), 0.022));
}
vec3 dressBody(vec3 c) {
    int row = int(vRow + 0.5);
    vec4 who = texelFetch(uCrowd, ivec2(${BODY_TEXEL}, row), 0);
    vec4 low = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 1}, row), 0);
    vec4 top = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 2}, row), 0);
    vec4 more = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 3}, row), 0);
    vec4 ink = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 4}, row), 0);
    vec4 dye = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 5}, row), 0);
    vec4 tone = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 6}, row), 0);
    float y = vRest.y, ax = abs(vRest.x);
    float peak = max(c.r, max(c.g, c.b)) + 0.004;
    float warm = smoothstep(0.24, 0.42, (c.r - c.b) / peak) * step(c.b, c.g + 0.02) * step(c.g, c.r);
    float trunk = vPart.x + vPart.w;
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    // cabelo grisalho: o que é escuro na cabeça, menos os olhos
    float eye = step(0.05, vRest.z) * step(ax, 0.056) * step(abs(y - 1.632), 0.02);
    // o rosto fica de fora: em pele escura ele tem a mesma luz do cabelo
    float face = smoothstep(-0.005, 0.03, vRest.z) * (1.0 - smoothstep(1.725, 1.748, y));
    float hair = step(0.5, vPart.y) * (1.0 - smoothstep(0.16, 0.3, lum)) * step(1.6, y) * (1.0 - eye) * (1.0 - face);
    vec3 painted = c * mix(vec3(1.0), vec3(0.37, 0.29, 0.25), who.z * warm * (1.0 - hair));
    painted = mix(painted, vec3(0.3, 0.3, 0.31) + lum * 1.3, hair * max(who.w, 0.0));
    if (dye.a > 0.5) {
        // tingido guarda os fios da textura; raspado vira pele com sombra de barba
        float scalp = step(0.5, vPart.y) * smoothstep(1.655, 1.675, y) * (1.0 - face) * (1.0 - smoothstep(0.3, 0.42, lum));
        // costeleta: dos lados o rosto já acabou, mas a máscara de cima ainda o protege
        scalp = max(scalp, step(0.5, vPart.y) * step(1.6, y) * smoothstep(0.05, 0.062, ax) * (1.0 - smoothstep(0.14, 0.26, lum)));
        // no alto não há rosto: fio com brilho também é raspado
        if (dye.a > 1.5) scalp = max(scalp, step(0.5, vPart.y) * smoothstep(1.752, 1.77, y));
        painted = dye.a < 1.5 ? mix(painted, dye.rgb * (0.55 + lum * 6.0), hair) : mix(painted, tone.rgb * mix(0.94, 0.8, smoothstep(1.77, 1.7, y)), scalp);
    }
    // camiseta e regata sem cor recebem a tinta sorteada
    float plain = (1.0 - warm) * (1.0 - smoothstep(0.05, 0.16, (peak - min(c.r, min(c.g, c.b))) / peak)) * step(0.5, vPart.x + vPart.z) * step(0.99, y + vPart.z);
    painted *= mix(vec3(1.0), more.rgb, plain * step(low.a, 0.01));
    float sleeve = floor((tone.a + 0.1) / 8.0), code = tone.a - sleeve * 8.0;
    float foot = floor(code * 0.5 + 0.1), dress = code - foot * 2.0;
    if (dress > 0.5) {
        // short no lugar da calça, camiseta de outra cor e pé descalço ou de chinelo
        float soft = 0.62 + 1.5 * min(lum, 0.5);
        float leg = max(vPart.w, vPart.x) * step(y, 0.985);
        if (leg > 0.5) {
            float fold = more.a > 3.5 ? 1.0 : 0.95 + 0.07 * sin(y * 40.0 + sin(atan(vRest.x, vRest.z) * 3.0) * 2.0);
            painted = y > low.a ? bodyPrint(low.rgb, more.a) * fold * (0.8 + 0.5 * min(lum, 0.4)) : y > 0.075 ? tone.rgb * (0.9 + 0.1 * smoothstep(0.1, 0.5, y)) : painted;
        } else if (top.a > 2.5 && vPart.y < 0.5) painted = sleeve > 0.5 && vPart.z > 0.5 ? (y > 1.235 ? top.rgb * soft * (y < 1.247 ? 0.75 : 1.0) : y > 0.915 ? tone.rgb : painted) : mix(painted, top.rgb * soft, 1.0 - warm);
    } else if (low.a > 0.01) {
        float swim = max(smoothstep(0.02, 0.1, c.b - c.g), step(0.5, trunk) * step(0.74, y) * step(y, 1.03) * (1.0 - smoothstep(0.22, 0.4, (c.r - c.b) / peak)));
        float shade = 0.72 + 0.5 * clamp(lum * 2.0, 0.0, 0.6);
        vec3 lower = bodyPrint(low.rgb, more.a);
        painted = mix(painted, (y > 1.12 ? top.rgb : lower) * shade, swim);
        float hem = low.a < 0.8 ? step(low.a, y) * step(y, more.a > 3.5 ? 1.045 : 0.985) : 0.0;
        float bodice = 0.0;
        if (top.a > 0.5 && vPart.x > 0.5) bodice = step(0.95, y) * max(step(y, 1.335 + 0.05 * smoothstep(0.05, 0.12, ax)), step(0.052, ax) * step(ax, 0.118));
        // top de treino: alça larga e barra logo abaixo do busto
        if (top.a > 3.5) bodice *= step(1.19, y);
        if (top.a > 1.5 && top.a < 3.5 && trunk > 0.5) bodice = max(bodice, step(0.8 + ax * 0.75, y) * step(y, 1.0));
        float weave = 0.94 + 0.09 * sin(y * 46.0 + sin(atan(vRest.x, vRest.z) * 3.0) * 2.4);
        if (vPart.y + vPart.z < 0.5) {
            painted = mix(painted, bodyPrint(top.rgb, top.a > 1.5 && top.a < 3.5 ? more.a : 0.0) * (top.a > 3.5 ? step(0.011, abs(y - 1.198)) * 0.3 + 0.7 : weave), bodice);
            painted = mix(painted, lower * (more.a > 3.5 ? 1.0 : weave) * (y > (more.a > 3.5 ? 1.015 : 0.955) ? 0.8 : 1.0), hem);
        }
    }
    if (foot > 0.5 && vPart.w > 0.5 && y < 0.115) {
        vec2 q = vec2(ax - 0.112, vRest.z);
        bool bare = low.a > 0.01 && dress < 0.5;
        if (foot < 2.5) {
            // no modelo calçado o pé é pintado: pele, vão dos dedos e unha
            if (!bare && y < 0.12) {
                float toe = smoothstep(0.145, 0.165, q.y);
                painted = tone.rgb * (0.86 + 0.16 * smoothstep(0.0, 0.06, y)) * (1.0 - 0.35 * toe * smoothstep(0.75, 0.98, abs(sin(q.x * 190.0))));
            }
            if (foot > 1.5) {
                float strap = step(0.022, y) * step(0.07, q.y) * step(q.y, 0.17) * step(abs(abs(q.x) - (0.17 - q.y) * 0.55), 0.0065);
                painted = mix(painted, y < 0.021 ? mix(low.rgb, vec3(0.75), step(0.012, y)) : low.rgb * 0.8 + 0.03, max(strap, step(y, 0.021)));
            }
        } else {
            vec3 shoe = mix(vec3(0.72, 0.72, 0.7), top.rgb, step(0.5, fract(who.w * 7.0 + top.r * 13.0 + low.g * 5.0)));
            float side = step(0.0, sin((q.y + y * 0.6) * 170.0)) * step(abs(q.y - 0.05), 0.028) * step(0.035, y);
            painted = y < 0.03 ? vec3(0.78) : y > 0.092 ? vec3(0.8) : mix(shoe, vec3(0.06), side * 0.8) * (0.92 + 0.08 * sin(q.y * 420.0));
        }
    }
    if (dot(abs(ink), vec4(1.0)) > 0.5) {
        float near = 1.0 - smoothstep(0.0, 0.11, distance(painted / (dot(painted, vec3(0.333)) + 0.001), tone.rgb / (dot(tone.rgb, vec3(0.333)) + 0.001)) - 0.32);
        painted = mix(painted, painted * vec3(0.16, 0.2, 0.24), inkOn(ink) * near * 0.86);
    }
    return painted;
}`;

function draw(k, salt) {
    let h = Math.imul(k | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const linear = (list) => list.map((hex) => new THREE.Color(hex).toArray());
const TRUNKS = linear([0x16181c, 0x22314a, 0x3a3e45, 0x5b6066, 0x15171c, 0x1d3f8a, 0xb3202a, 0x157a4d, 0xe0641c, 0x0e8d9c, 0x5b2a7a, 0x23272e, 0xd9b02a]);
const SHORTS = linear([0x1c1e22, 0x6b6e70, 0xb9ab8c, 0x8b8674, 0xe9e6dd, 0x3d4a5c, 0x20304e, 0x2b2f36, 0xa83232, 0x2e6fa8, 0x58684a, 0xc9b48e, 0xd9702b, 0x14776e, 0xe4e0d6, 0x3a3a3c]);
const DENIM = linear([0x5e7c9c, 0x3c5878, 0x8aa3ba, 0x25344a, 0xe8e6df, 0x2a2b2e]);
const BIKINI = linear([0x17181b, 0x17181b, 0xefece4, 0x6b4a36, 0x1e3a5c, 0x7a7f5c, 0xc2185b, 0x111317, 0xe8491d, 0xf0b81f, 0x0f8f7a, 0x1d56b0, 0xeeeae0, 0x8a1f3a, 0x5fa83a, 0x7a3fa0]);
const TANKS = linear([0xf2f0ea, 0x17181b, 0x9a9c9e, 0xd8d2c4, 0x2a3a52, 0xeeece4, 0x1c1e22, 0x2a5fa5, 0xc23a30, 0x2f8a5a, 0xe5b83a, 0x8f9499, 0xe58aa0]);
const KIDS_WEAR = linear([0xf2c230, 0xe8447a, 0x2fa0e0, 0x4fbf5a, 0xff7a2a, 0x8a5ad0, 0xeeeae0, 0xd8342c, 0x23446e, 0x1fb5a8]);
const TEES = linear([0xffffff, 0xf3d6c0, 0xcfe0f2, 0xf5e2a8, 0xd3ead0, 0xf0c3c8, 0xc9c4e6, 0xffffff]);
const NONE = [0, 0, 0];
const FIT = linear([0x15171c, 0x23272e, 0xe8447a, 0x1f8fd0, 0xf0f0ea, 0x7be04a, 0xff7a2a, 0x7b4fd0, 0x12a79a]);
/** Pele de cada modelo (sRGB, medida nas mãos, na textura) e quem veio de calça ou saia comprida. */
const TONES = { h1: 0xcd997a, h2: 0xd09c7c, h3: 0x50342a, h4: 0xc68e76, h5: 0xd1967f, h6: 0xd1967e, h7: 0xb97b5b, c1: 0x4b3128, c2: 0xd3a48b, c3: 0xd09c87, m1: 0xd2a085, m2: 0xd0a188, m3: 0xca977f, m4: 0xcc8e62, m5: 0xd2a185, m6: 0xcf9e82, m7: 0xd5a383 };
const SLEEVES = ['h3', 'h4', 'c2', 'c3'];
const TROUSERS = ['h1', 'h2', 'h3', 'h4', 'c1', 'c2', 'c3', 'm1', 'm2', 'm3', 'm6'];

// Os modelos e roupas básicas estão descritos em assets/gente/CREDITOS.md.
// Só o miolo de peças conhecidas, com folga para a gola, a manga e a barra.
// Nos trajes de banho e nas saias a cobertura é incerta.
const SHIRTS = ['h1', 'h2', 'h3', 'h4', 'h6', 'h7', 'm1', 'm2', 'm3', 'm6', 'm7'];
export const CLOTH_TEXEL = BODY_TEXEL + 7;
export function coveredByCloth(kind, look, part, { x, y }) {
    if (!look || look.kid || !SHIRTS.includes(kind)) return false;
    if (part === 'body') return Math.abs(x) < .128 && y > 1.04 && y < 1.302;
    return part === 'leg' && TROUSERS.includes(kind) && y > Math.max(.27, look.hem + .041) && y < .845;
}

/** O marcador usa o quarto canal do matiz, zerado por Crowd.dress na troca
 * de ocupante. A posição fica no primeiro texel livre da linha do avatar. */
export function stampCloth(h, mark) {
    if (!h.palette || !mark) return;
    h.palette.set(mark, CLOTH_TEXEL * 4);
    h.palette[(BODY_TEXEL - 1) * 4 + 3] = 1;
}

/**
 * Proporção de criança pela altura real, em metros: 0,88 m (2 anos) → 1; 1,44 m (10 anos) → 0,15.
 * Devolve a largura do corpo: a criança pequena é mais larga para a altura (ombro ≈ 27% contra 24%).
 */
export function childShape(body, meters) {
    const k = Math.min(1, Math.max(0, (1.44 - meters) / 0.56));
    body.kid = 0.15 + 0.85 * k;
    return 1 + 0.13 * k;
}

/**
 * Sorteia corpo e roupa. `info` vem do index.json; `place`: 'agua' | 'areia' | 'calcada' | 'rua'.
 * Devolve { old, fat, muscle, skin, grey, stoop, height, low, hem, top, bodice, tee, print }.
 */
export function bodyOf(who, info, place = 'rua', out = {}) {
    const r = (salt) => draw(who, 200 + salt);
    const child = info.faixa === 'criança';
    const swim = info.id === 'h5' || info.id === 'm5';
    const sport = info.id === 'h6' || info.id === 'm6' || info.id === 'h7';
    const woman = info.sexo === 'f';
    const beach = place === 'areia' || place === 'agua';
    out.old = place === 'veterano' || (!child && (info.faixa === 'idoso' ? r(1) < 0.85 : !(sport && place.startsWith('corrida')) && r(1) < (beach ? 0.2 : 0.25)));
    const b = r(2), amount = r(3);
    out.fat = out.muscle = 0;
    if (child) out.fat = -0.1 + 0.45 * amount * amount;
    else if (b < 0.13) out.fat = 0.8 + 0.45 * amount;
    else if (b < 0.37) out.fat = 0.3 + 0.35 * amount;
    else if (b < 0.51) out.fat = -0.5 + 0.2 * amount;
    else if (b < (out.old ? 0.54 : 0.67)) { out.muscle = 0.55 + 0.45 * amount; out.fat = -0.08; }
    else out.fat = -0.12 + 0.3 * amount;
    if (place === 'sofrido') out.fat = Math.min(out.fat, -0.2);
    if (sport || place === 'corrida' || place === 'corrida-areia') out.fat = Math.min(out.fat, 0.35);
    // pele: só escurece os modelos claros; nos outros já está na textura
    const s = r(4);
    out.skin = info.pele === 'clara' ? (s < 0.4 ? 0.08 * r(5) : s < 0.74 ? 0.22 + 0.22 * r(5) : 0.62 + 0.34 * r(5)) : 0;
    out.grey = out.old ? 0.55 + 0.45 * r(6) : 0;
    out.stoop = out.old ? 0.05 + 0.17 * r(7) : 0;
    out.height = out.old ? 0.965 : 1;
    out.tee = TEES[Math.floor(r(8) * TEES.length)];
    out.low = out.top = NONE;
    out.hem = out.bodice = out.print = out.dress = out.foot = 0;
    const base = new THREE.Color(TONES[info.id] ?? 0x8c5f48);
    out.tone = [base.r * (1 - 0.63 * out.skin), base.g * (1 - 0.71 * out.skin), base.b * (1 - 0.75 * out.skin)];
    const running = place === 'corrida' || place === 'corrida-areia';
    const fit = !child && (running || (place === 'calcada' && !out.old && r(60) < 0.26));
    const feet = r(61), loafers = !swim && !TROUSERS.includes(info.id);
    out.foot = fit ? (place === 'corrida-areia' && feet < 0.15 ? 1 : ['h1', 'h2', 'm6'].includes(info.id) ? 0 : 3)
        : beach || place === 'ducha' || place === 'parque' || place === 'pequeno' ? (feet < 0.7 ? 1 : 2)
            : loafers ? 0 : swim ? (feet < 0.12 ? 1 : feet < 0.72 ? 2 : 3) : feet < 0.05 ? 1 : feet < 0.5 ? 2 : 0;
    // manga comprida do modelo vira manga curta quando a camiseta é trocada
    out.sleeve = 0;
    out.kid = child ? 0.4 : 0;
    styleOf(out, r, info, fit ? 'treino' : place, woman, child);
    inkOf(out, r, child);
    // O motociclista ejetado ainda veste a roupa original do avatar.
    if (place === 'moto') {
        out.foot = out.skin = out.grey = out.stoop = out.fat = out.muscle = 0;
        out.hat = out.style = null;
        out.height = 1;
        return out;
    }
    if (fit) {
        const shade = (salt) => FIT[Math.floor(r(salt) * FIT.length)];
        if (TROUSERS.includes(info.id)) out.dress = 1;
        out.low = r(20) < 0.55 ? FIT[Math.floor(r(21) * 2)] : shade(21);
        // mulher: legging, corsário ou short de lycra; homem: short de corrida, às vezes sobre lycra
        const cut = r(22);
        out.hem = woman ? (cut < 0.36 ? 0.12 : cut < 0.52 ? 0.34 : 0.68) : cut < 0.25 ? 0.6 : 0.56 + 0.12 * cut;
        if (woman || cut < 0.25) out.print = 4;
        out.top = shade(25);
        if (out.dress && SLEEVES.includes(info.id)) out.sleeve = 1;
        out.bodice = out.dress ? 3 : woman ? (r(24) < 0.68 ? 4 : 1) : r(24) < 0.4 ? 0 : 1;
        if (swim || out.dress) return out;
        out.low = NONE;
        out.hem = out.bodice = 0;
        out.top = NONE;
        return out;
    }
    if (TROUSERS.includes(info.id) && r(20) < (child ? 0.97 : out.old ? 0.86 : 0.94)) {
        // dia de sol: bermuda, short ou camiseta de outra cor
        out.dress = 1;
        const list = child ? KIDS_WEAR : woman ? DENIM : SHORTS;
        out.low = list[Math.floor(r(21) * list.length)];
        out.hem = woman ? 0.66 + 0.1 * r(22) : 0.5 + 0.13 * r(22);
        const q = r(23);
        out.print = child || !woman ? (q < 0.84 ? 0 : (q < 0.93 ? 1 : 2) + 0.45 * r(26)) : 0;
        if (r(24) < 0.88 || SLEEVES.includes(info.id)) { out.bodice = 3; out.sleeve = SLEEVES.includes(info.id) ? 1 : 0; out.top = (child ? KIDS_WEAR : TANKS)[Math.floor(r(25) * (child ? KIDS_WEAR : TANKS).length)]; }
        return out;
    }
    if (!swim) return out;
    const p = r(9);
    out.print = p < 0.76 ? 0 : (p < 0.85 ? 1 : p < 0.94 ? 2 : 3) + 0.45 * r(26);
    const dressed = place === 'agua' || place === 'ducha' ? 0.12 : place === 'areia' ? 0.22 : place === 'calcada' ? 0.55 : 0.95;
    const over = r(10) < dressed;
    const any = (list, salt) => list[Math.floor(r(salt) * list.length)];
    if (woman) {
        out.top = any(BIKINI, 11);
        const suit = r(12) < (out.old ? 0.62 : 0.28);
        out.low = r(13) < 0.8 ? out.top : any(BIKINI, 14);
        out.bodice = suit ? 2 : (place === 'calcada' && r(15) < 0.22) || place === 'rua' ? 1 : 0;
        if (out.bodice === 1) out.top = any(TANKS, 16);
        out.hem = 1;                // 1 = só o traje de banho
        if (over) { out.low = any(DENIM, 17); out.hem = 0.7 + 0.07 * r(18); out.print = 0; }
    } else {
        out.low = any(TRUNKS, 11);
        out.hem = 1;
        if (over || (out.old && r(12) < 0.5)) { out.low = any(SHORTS, 13); out.hem = 0.5 + 0.2 * r(18); }
        if (place === 'rua' || r(15) < (place === 'calcada' ? 0.5 : place === 'areia' ? 0.14 : 0)) { out.bodice = 1; out.top = any(TANKS, 16); }
    }
    return out;
}

/** Grava o corpo na linha da pessoa da textura da multidão (`o`: índice do primeiro float). */
export function writeBody(data, o, b) {
    data.set([b.fat, b.muscle, b.skin, b.kid ? -b.kid : b.grey, ...b.low, b.hem, ...b.top, b.bodice, ...b.tee, b.print, ...b.ink], o);
    const c = b.hairColor;
    data.set([c?.r ?? 0, c?.g ?? 0, c?.b ?? 0, b.hairMode, ...b.tone, b.dress + 2 * b.foot + 8 * b.sleeve], o + 20);
}
