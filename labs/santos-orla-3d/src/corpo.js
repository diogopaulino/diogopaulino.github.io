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
 */
import * as THREE from 'three';

/** Primeiro texel do corpo na linha da pessoa (o anterior guarda o matiz da roupa). */
export const BODY_TEXEL = 17 * 3 + 1;

export const BODY_VERTEX = /* glsl */ `
varying vec4 vPart;
varying vec3 vRest;
varying float vRow;
vec4 partOf(float b) {
    return b < 2.5 ? vec4(1.0, 0.0, 0.0, 0.0) : b < 4.5 ? vec4(0.0, 1.0, 0.0, 0.0) : b < 10.5 ? vec4(0.0, 0.0, 1.0, 0.0) : vec4(0.0, 0.0, 0.0, 1.0);
}
vec3 crowdBody(vec3 p, vec3 n) {
    int row = int(aRow + 0.5);
    vec4 who = texelFetch(uCrowd, ivec2(${BODY_TEXEL}, row), 0);
    vec4 low = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 1}, row), 0);
    vec4 top = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 2}, row), 0);
    vec4 part = mix(partOf(aBody.z), partOf(aBody.y), aMix);
    vPart = part;
    vRest = p;
    vRow = aRow;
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
    if (low.a > 0.02 && low.a < 0.8) up += step(0.5, leg) * smoothstep(low.a - 0.012, low.a + 0.006, y) * smoothstep(1.02, 0.98, y) * mix(0.024, 0.006, clamp((y - low.a) / (0.98 - low.a), 0.0, 1.0));
    if (top.a > 0.5) up += step(0.5, part.x) * smoothstep(0.93, 0.96, y) * 0.006;
    p += n * up;
    p.x += sign(p.x) * smoothstep(0.08, 0.19, abs(p.x)) * smoothstep(0.98, 1.12, y + part.z) * (part.z + part.x) * (max(g, 0.0) * 0.04 + m * 0.016);
    return p;
}`;

export const BODY_FRAGMENT = /* glsl */ `
uniform highp sampler2D uCrowd;
varying vec4 vPart;
varying vec3 vRest;
varying float vRow;
vec3 bodyPrint(vec3 c, float id) {
    if (id < 0.5) return c;
    vec3 light = mix(c, vec3(0.86, 0.84, 0.78), 0.82);
    if (id < 1.5) return mix(c, light, smoothstep(0.4, 0.5, abs(fract(vRest.y * 14.0) - 0.5) * 2.0 - 0.15));
    if (id < 2.5) {
        vec2 q = vec2(atan(vRest.x, vRest.z) * 2.6, vRest.y * 15.0);
        vec2 i = floor(q), f = fract(q) - 0.5;
        float k = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5);
        float petal = 0.25 + 0.1 * cos(atan(f.y, f.x) * 5.0 + k * 6.0);
        return mix(c, mix(light, vec3(0.8, 0.3, 0.08), step(0.6, k)), 1.0 - smoothstep(petal - 0.05, petal + 0.03, length(f)));
    }
    return mix(c, light, step(0.13, abs(vRest.x)) * step(abs(vRest.z + 0.005), 0.022));
}
vec3 dressBody(vec3 c) {
    int row = int(vRow + 0.5);
    vec4 who = texelFetch(uCrowd, ivec2(${BODY_TEXEL}, row), 0);
    vec4 low = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 1}, row), 0);
    vec4 top = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 2}, row), 0);
    vec4 more = texelFetch(uCrowd, ivec2(${BODY_TEXEL + 3}, row), 0);
    float y = vRest.y, ax = abs(vRest.x);
    float peak = max(c.r, max(c.g, c.b)) + 0.004;
    float warm = smoothstep(0.24, 0.42, (c.r - c.b) / peak) * step(c.b, c.g + 0.02) * step(c.g, c.r);
    float trunk = vPart.x + vPart.w;
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    // cabelo grisalho: o que é escuro na cabeça, menos os olhos
    float eye = step(0.05, vRest.z) * step(ax, 0.056) * step(abs(y - 1.632), 0.02);
    float hair = step(0.5, vPart.y) * (1.0 - smoothstep(0.16, 0.3, lum)) * step(1.5, y) * (1.0 - eye);
    vec3 painted = c * mix(vec3(1.0), vec3(0.37, 0.29, 0.25), who.z * warm * (1.0 - hair));
    painted = mix(painted, vec3(0.3, 0.3, 0.31) + lum * 1.3, hair * who.w);
    // camiseta e regata sem cor recebem a tinta sorteada
    float plain = (1.0 - warm) * (1.0 - smoothstep(0.05, 0.16, (peak - min(c.r, min(c.g, c.b))) / peak)) * step(0.5, vPart.x + vPart.z) * step(0.99, y + vPart.z);
    painted *= mix(vec3(1.0), more.rgb, plain * step(low.a, 0.01));
    if (low.a > 0.01) {
        float swim = max(smoothstep(0.02, 0.1, c.b - c.g), step(0.5, trunk) * step(0.74, y) * step(y, 1.03) * (1.0 - smoothstep(0.22, 0.4, (c.r - c.b) / peak)));
        float shade = 0.72 + 0.5 * clamp(lum * 2.0, 0.0, 0.6);
        vec3 lower = bodyPrint(low.rgb, more.a);
        painted = mix(painted, (y > 1.12 ? top.rgb : lower) * shade, swim);
        float hem = low.a < 0.8 ? step(low.a, y) * step(y, 0.985) : 0.0;
        float bodice = 0.0;
        if (top.a > 0.5 && vPart.x > 0.5) bodice = step(0.95, y) * max(step(y, 1.335 + 0.05 * smoothstep(0.05, 0.12, ax)), step(0.052, ax) * step(ax, 0.118));
        if (top.a > 1.5 && trunk > 0.5) bodice = max(bodice, step(0.8 + ax * 0.75, y) * step(y, 1.0));
        float weave = 0.94 + 0.09 * sin(y * 46.0 + sin(atan(vRest.x, vRest.z) * 3.0) * 2.4);
        if (vPart.y + vPart.z < 0.5) {
            painted = mix(painted, bodyPrint(top.rgb, top.a > 1.5 ? more.a : 0.0) * weave, bodice);
            painted = mix(painted, lower * weave * (y > 0.955 ? 0.8 : 1.0), hem);
        }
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
const TRUNKS = linear([0x15171c, 0x1d3f8a, 0xb3202a, 0x157a4d, 0xe0641c, 0x0e8d9c, 0x5b2a7a, 0x23272e, 0xd9b02a]);
const SHORTS = linear([0x20304e, 0x2b2f36, 0xa83232, 0x2e6fa8, 0x58684a, 0xc9b48e, 0xd9702b, 0x14776e, 0xe4e0d6, 0x3a3a3c]);
const DENIM = linear([0x5e7c9c, 0x3c5878, 0x8aa3ba, 0x25344a, 0xe8e6df, 0x2a2b2e]);
const BIKINI = linear([0xc2185b, 0x111317, 0xe8491d, 0xf0b81f, 0x0f8f7a, 0x1d56b0, 0xeeeae0, 0x8a1f3a, 0x5fa83a, 0x7a3fa0]);
const TANKS = linear([0xeeece4, 0x1c1e22, 0x2a5fa5, 0xc23a30, 0x2f8a5a, 0xe5b83a, 0x8f9499, 0xe58aa0]);
const TEES = linear([0xffffff, 0xf3d6c0, 0xcfe0f2, 0xf5e2a8, 0xd3ead0, 0xf0c3c8, 0xc9c4e6, 0xffffff]);
const NONE = [0, 0, 0];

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
    out.old = place === 'veterano' || (!child && (info.faixa === 'idoso' ? r(1) < 0.85 : !(sport && place === 'corrida') && r(1) < (beach ? 0.2 : 0.25)));
    const b = r(2), amount = r(3);
    out.fat = out.muscle = 0;
    if (child) out.fat = -0.1 + 0.45 * amount * amount;
    else if (b < 0.13) out.fat = 0.8 + 0.45 * amount;
    else if (b < 0.37) out.fat = 0.3 + 0.35 * amount;
    else if (b < 0.51) out.fat = -0.5 + 0.2 * amount;
    else if (b < (out.old ? 0.54 : 0.67)) { out.muscle = 0.55 + 0.45 * amount; out.fat = -0.08; }
    else out.fat = -0.12 + 0.3 * amount;
    if (place === 'sofrido') out.fat = Math.min(out.fat, -0.2);
    if (sport || place === 'corrida') out.fat = Math.min(out.fat, 0.35);
    // pele: só escurece os modelos claros; nos outros já está na textura
    const s = r(4);
    out.skin = info.pele === 'clara' ? (s < 0.4 ? 0.08 * r(5) : s < 0.74 ? 0.22 + 0.22 * r(5) : 0.62 + 0.34 * r(5)) : 0;
    out.grey = out.old ? 0.55 + 0.45 * r(6) : 0;
    out.stoop = out.old ? 0.05 + 0.17 * r(7) : 0;
    out.height = out.old ? 0.965 : 1;
    out.tee = TEES[Math.floor(r(8) * TEES.length)];
    out.low = out.top = NONE;
    out.hem = out.bodice = out.print = 0;
    if (!swim) return out;
    const p = r(9);
    out.print = p < 0.5 ? 0 : p < 0.66 ? 1 : p < 0.88 ? 2 : 3;
    const dressed = place === 'agua' || place === 'ducha' ? 0.12 : place === 'areia' ? 0.34 : 0.86;
    const over = r(10) < dressed;
    const any = (list, salt) => list[Math.floor(r(salt) * list.length)];
    if (woman) {
        out.top = any(BIKINI, 11);
        const suit = r(12) < (out.old ? 0.62 : 0.16);
        out.low = r(13) < 0.8 ? out.top : any(BIKINI, 14);
        out.bodice = suit ? 2 : place === 'calcada' && r(15) < 0.35 ? 1 : 0;
        if (out.bodice === 1) out.top = any(TANKS, 16);
        out.hem = 1;                // 1 = só o traje de banho
        if (over) { out.low = any(DENIM, 17); out.hem = 0.7 + 0.07 * r(18); out.print = 0; }
    } else {
        out.low = any(TRUNKS, 11);
        out.hem = 1;
        if (over || (out.old && r(12) < 0.5)) { out.low = any(SHORTS, 13); out.hem = 0.5 + 0.2 * r(18); }
        if (place === 'calcada' && r(15) < 0.38) { out.bodice = 1; out.top = any(TANKS, 16); }
    }
    return out;
}

/** Grava o corpo na linha da pessoa da textura da multidão (`o`: índice do primeiro float). */
export function writeBody(data, o, b) {
    data.set([b.fat, b.muscle, b.skin, b.grey, ...b.low, b.hem, ...b.top, b.bodice, ...b.tee, b.print], o);
}
