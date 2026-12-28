/* GLSL ES 3.00 da Aurora Flow. A ordem dos passes está em renderer.js. */

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/* Câmera fixa num tripé: só a inclinação (uTilt = seno, cosseno) muda. */
const CAMERA = `
uniform vec2 uTilt;
uniform vec2 uLens;
vec3 viewDir(vec2 uv) {
    vec2 p = (uv * 2. - 1.) * uLens;
    return normalize(vec3(p.x, uTilt.x + p.y * uTilt.y, uTilt.y - p.y * uTilt.x));
}
vec3 toView(vec3 v) {
    return vec3(v.x, v.y * uTilt.y - v.z * uTilt.x, v.y * uTilt.x + v.z * uTilt.y);
}
vec2 project(vec3 v) {
    vec3 q = toView(v);
    return q.xy / (max(q.z, 1e-3) * uLens) * .5 + .5;
}
`;

/* O panorama do fiorde vive no plano z = 1: x/z na horizontal, y/z na vertical. */
export const PANO = { bottom: -0.46, top: 0.46 };
const PANORAMA = `
uniform float uSpan;
vec2 panoUV(vec3 d) {
    vec2 p = d.xy / max(d.z, 1e-3);
    return vec2(p.x / uSpan * .5 + .5, (p.y - (${PANO.bottom})) / ${(PANO.top - PANO.bottom).toFixed(2)});
}
`;

export const SCREEN_VS = `${HEAD}
out vec2 vUv;
void main() {
    vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`;

/* ---------------------------------------------------------------- cortinas
   Os raios verticais dependem só da posição ao longo da linha. Um passe de
   2048×6 os calcula de uma vez e poupa três leituras de ruído por fragmento.
   R = intensidade, G = altura, B = ondulação da borda. */
export const RAY_FS = `${HEAD}
uniform sampler2D uNoise;
uniform float uLength[CURTAINS];
uniform float uClock, uRays;
in vec2 vUv;
out vec4 outColor;
void main() {
    int curtain = int(gl_FragCoord.y);
    float s = (vUv.x * 2. - 1.) * uLength[curtain];
    float seed = float(curtain) * 3.17, drift = uClock * .011;
    float broad = textureLod(uNoise, vec2(s * .052 + drift * .6, seed * .31 + uClock * .004), 0.).r;
    float fine = textureLod(uNoise, vec2(s * .33 - drift, seed * .47 + uClock * .012), 0.).g;
    float hair = textureLod(uNoise, vec2(s * 1.15 + drift * 1.7, seed * .23 - uClock * .02), 0.).b;
    float ray = smoothstep(.27, .82, broad * .42 + fine * .4 + hair * .28);
    outColor = vec4(mix(vec2(.5, .3), vec2(ray, .08 + .92 * ray * ray), uRays), .5 + (broad - .5) * uRays, 1.);
}`;

/* Cada segmento da linha vira um quadrilátero que sobe pela linha do campo
   magnético. Trechos apagados saem no vértice e o topo acompanha a altura dos
   raios: o que não brilha não chega a virar pixel. */
export const CURTAIN_VS = `${HEAD}
uniform sampler2D uCurve, uRay;
uniform vec2 uTilt, uLens;
uniform float uLength[CURTAINS];
uniform int uShells;
out vec3 vPos;
out vec3 vNormal;
out vec4 vData;
const vec3 FIELD = vec3(0., .97866, -.20552);
const int SEGMENTS = (POINTS - 1) * 2;
vec4 at(int j, int c) { return texelFetch(uCurve, ivec2(clamp(j, 0, POINTS - 1), c), 0); }
void main() {
    int layer = gl_InstanceID / SEGMENTS, segment = gl_InstanceID % SEGMENTS;
    int curtain = layer / uShells, shell = layer % uShells, j = segment / 2;
    vec4 b = at(j, curtain), c = at(j + 1, curtain);
    gl_Position = vec4(2., 2., 2., 1.);
    if (max(b.z, c.z) < .012) return;
    vec4 a = at(j - 1, curtain), d = at(j + 2, curtain);
    float f = float(segment - j * 2 + (gl_VertexID & 1)) * .5;
    vec4 q1 = c - a, q2 = 2. * a - 5. * b + 4. * c - d, q3 = 3. * (b - c) + d - a;
    vec4 p = b + .5 * f * (q1 + f * (q2 + f * q3));
    vec2 along = .5 * (q1.xy + f * (2. * q2.xy + 3. * f * q3.xy)) + vec2(1e-5, 0.);
    vec2 tangent = normalize(along);
    float u = (float(j) + f) / float(POINTS - 1);
    // Numa cúspide a linha para e volta. Apagar ali evita uma quina dura no céu.
    float stretch = length(along) * float(POINTS - 1) / (2. * uLength[curtain]);
    float s = (u * 2. - 1.) * uLength[curtain];
    float seed = float(curtain * 5 + shell);
    float side = uShells > 1 ? float(shell) / float(uShells - 1) * 2. - 1. : 0.;
    float gap = side * (.05 + .045 * sin(s * 1.7 + seed)) + .02 * sin(s * 4.3 + seed * 1.8);
    float tall = textureLod(uRay, vec2(u, (float(curtain) + .5) / float(CURTAINS)), 5.).g;
    float reach = min(1.75 + 2.5 * tall, 3.9);
    float up = float(gl_VertexID >> 1);
    float altitude = mix(.88, reach, up);
    vec2 base = p.xy + vec2(-tangent.y, tangent.x) * gap;
    vPos = vec3(base.x, altitude, base.y - .21 * (altitude - 1.));
    vNormal = normalize(cross(vec3(tangent.x, 0., tangent.y), FIELD));
    vData = vec4(u + side * .013, (float(curtain) + .5) / float(CURTAINS), max(p.z, 0.) * (1. + p.w) * smoothstep(.04, .75, stretch), up);
    vec3 q = vec3(vPos.x, vPos.y * uTilt.y - vPos.z * uTilt.x, vPos.y * uTilt.x + vPos.z * uTilt.y);
    gl_Position = vec4(q.xy / uLens, 0., q.z);
}`;

/* Gás opticamente fino: uma lâmina vista de perfil acumula mais luz na linha de
   visada, 1/|n·v|. Na borda de uma dobra o brilho esmaece, o que imita a
   espessura do gás e dispensa antisserrilhado. O perfil vertical das três
   linhas de emissão vem pronto de uma tabela (profile(), em renderer.js). */
export const CURTAIN_FS = `${HEAD}
uniform sampler2D uRay, uProfile;
uniform float uGain;
uniform vec3 uGreen, uRed, uViolet;
in vec3 vPos;
in vec3 vNormal;
in vec4 vData;
out vec4 outColor;
void main() {
    vec3 ray = textureLod(uRay, vData.xy, 0.).rgb;
    float above = vPos.y - 1. - .07 * (ray.b - .5);
    vec4 band = texture(uProfile, vec2(sqrt(max(above + .14, 0.) / ${(3.1).toFixed(1)}), ray.g));
    float len = dot(vPos, vPos), along = dot(vPos, vec3(0., .97866, -.20552)), side = dot(vNormal, vPos);
    float turn = abs(side) * inversesqrt(max(len - along * along, 1e-4));
    float path = smoothstep(0., .6, turn) * inversesqrt(side * side / len + .1);
    vec3 light = uGreen * (band.g + .1 * ray.r * band.a) * (.3 + 1.15 * ray.r)
        + uRed * band.r * ray.r
        + uViolet * (band.b * (.35 + ray.r) + .05 * ray.r * band.a);
    outColor = vec4(light * vData.z * path * uGain * (1. - smoothstep(.7, 1., vData.w)), 1.);
}`;

/* Meteoro: um traço entre duas direções, no mesmo buffer da aurora, para
   ganhar o halo e o reflexo na água sem custo extra. */
export const METEOR_VS = `${HEAD}
${CAMERA}
uniform vec3 uHead, uTail;
uniform float uWidth;
out vec2 vUv;
void main() {
    vec3 a = toView(uTail), b = toView(uHead);
    vec2 pa = a.xy / (a.z * uLens), pb = b.xy / (b.z * uLens);
    float ratio = uLens.x / uLens.y;
    vec2 along = normalize((pb - pa) * vec2(ratio, 1.));
    vUv = vec2(gl_VertexID & 1, (gl_VertexID >> 1) * 2 - 1);
    vec2 p = mix(pa, pb, vUv.x) + vec2(-along.y / ratio, along.x) * vUv.y * uWidth;
    gl_Position = vec4(p, 0., min(a.z, b.z) > 0. ? 1. : -1.);
}`;
export const METEOR_FS = `${HEAD}
uniform float uLife;
in vec2 vUv;
out vec4 outColor;
void main() {
    float core = exp(-vUv.y * vUv.y * 5.) * pow(vUv.x, 3.) * uLife;
    outColor = vec4(mix(vec3(.25, .9, .7), vec3(1.), vUv.x) * core * 3., 1.);
}`;

/* Halo: reduz e borra em separado. Serve ao brilho em volta das cortinas, ao
   reflexo na água e, nos níveis menores de mipmap, à luz que cai na neve. */
export const BLUR_FS = `${HEAD}
uniform sampler2D uImage;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
    vec3 c = texture(uImage, vUv).rgb * .227;
    c += (texture(uImage, vUv + uStep * 1.385).rgb + texture(uImage, vUv - uStep * 1.385).rgb) * .316;
    c += (texture(uImage, vUv + uStep * 3.231).rgb + texture(uImage, vUv - uStep * 3.231).rgb) * .0705;
    outColor = vec4(c, 1.);
}`;

/* ----------------------------------------------------------------- relevo
   Feito uma única vez. O mapa de alturas usa (x/z, √z), a mesma projeção da
   câmera: cada raio percorre uma coluna do mapa e a resolução é uniforme. */
const LAND = `
uniform float uSpan;
const float FAR = 26.;
uint mixBits(uvec2 q) {
    q = q * 1664525u + 1013904223u;
    q.x += q.y * 1664525u; q.y += q.x * 1664525u;
    q ^= q >> 16u;
    q.x += q.y * 1664525u; q.y += q.x * 1664525u;
    return q.x ^ (q.y >> 16u);
}
float hash(vec2 p) { return float(mixBits(uvec2(ivec2(p) + 32768)) >> 8u) / 16777216.; }
vec2 lattice(vec2 i) { float a = hash(i) * 6.2831853; return vec2(cos(a), sin(a)); }
float gradient(vec2 p) {
    vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
    float a = dot(lattice(i), f), b = dot(lattice(i + vec2(1, 0)), f - vec2(1, 0));
    float c = dot(lattice(i + vec2(0, 1)), f - vec2(0, 1)), d = dot(lattice(i + 1.), f - 1.);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.41;
}
vec3 valueNoise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
    float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
    float k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y,
        du * (vec2(b - a, c - a) + k * u.yx));
}
const mat2 TURN = mat2(.8, .6, -.6, .8);
vec2 mapUV(vec2 p) { return vec2(p.x / max(p.y, .05) / uSpan * .5 + .5, sqrt(max(p.y, 0.) / FAR)); }
`;

export const HEIGHT_FS = `${HEAD}
${LAND}
in vec2 vUv;
out vec4 outColor;
void main() {
    float z = vUv.y * vUv.y * FAR;
    vec2 p = vec2((vUv.x * 2. - 1.) * uSpan * z, z);
    // O fiorde serpenteia: as encostas se cruzam e escondem o fim do canal.
    float axis = 1.05 * sin(z * .52 + .35) * smoothstep(.6, 3.5, z) + .25 * sin(z * 1.7);
    float width = 1. + .06 * z - .0075 * z * z;
    float shore = abs(p.x - axis) - max(width, .25);
    shore = max(shore, z - 12.);
    shore += .3 * gradient(p * 1.3) + .08 * gradient(p * 5.);
    float headland = exp(-pow((z - 1.9) / .24, 2.)) * smoothstep(.09, .3, p.x + .06 * gradient(p * 9.));
    shore = max(shore, mix(-1., .05, headland));

    // Multifractal de cristas: cada oitava só pesa onde a anterior já é crista,
    // o que separa picos vincados de vales lisos.
    vec2 q = p * .42 + vec2(3.7, 9.2);
    float sum = 0., amp = .62, carry = 1.;
    for (int i = 0; i < 9; i++) {
        float n = 1. - abs(gradient(q));
        n *= n;
        sum += n * amp * carry;
        carry = clamp(n * 1.35, 0., 1.);
        amp *= .47;
        q = TURN * q * 2.07 + 1.7;
    }
    float inland = max(shore, 0.);
    float rise = 1. - exp(-inland * 1.05);
    float summit = smoothstep(-.35, .55, gradient(p * .27 + 4.1));
    float h = rise * (.12 + 1.5 * pow(sum, 1.45) * mix(.45, 1.15, summit)) * (1. + .045 * z);
    h += .03 * smoothstep(0., .1, inland) * (.6 + .8 * valueNoise(p * 14.).x);
    outColor = vec4(shore > 0. ? h + .002 : max(shore, -4.) * .6, 0., 0., 1.);
}`;

/* Altura máxima de cada faixa de distância, com um texel de folga para a
   interpolação do mapa. Mesma largura do panorama: cada raio lê só a sua coluna. */
export const PEAK_FS = `${HEAD}
uniform sampler2D uHeight;
out vec4 outColor;
void main() {
    ivec2 at = ivec2(gl_FragCoord.xy), size = textureSize(uHeight, 0);
    int rows = size.y / int(PEAK_ROWS);
    float top = -9.;
    for (int y = -1; y <= rows; y++)
        for (int x = -1; x <= 1; x++)
            top = max(top, texelFetch(uHeight, clamp(ivec2(at.x + x, at.y * rows + y), ivec2(0), size - 1), 0).r);
    outColor = vec4(top, 0., 0., 1.);
}`;

/* R = luz da Lua, G = luz do céu, B = janelas, A = cobertura.
   Segundo alvo: R = água, G = distância. O reflexo nasce do mesmo raio:
   abaixo do nível do mar basta espelhar a altura, y = |c + v·z|. */
export const BAKE_FS = `${HEAD}
${LAND}
uniform sampler2D uHeight;
uniform sampler2D uPeak;
uniform vec2 uTexel;
uniform vec3 uMoonDir;
in vec2 vUv;
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outMask;
const float EYE = .042;
float height(vec2 p) { return textureLod(uHeight, mapUV(p), 0.).r; }
float bump(vec2 p) {
    return valueNoise(p * 38.).x * .5 + valueNoise(TURN * p * 83.).x * .25 + valueNoise(p * 190.).x * .14 + valueNoise(TURN * p * 430.).x * .09;
}
void house(vec2 p, float z, float x, float ground, float size, float tone, inout vec4 color) {
    vec2 q = (p - vec2(x, ground)) / size;
    float px = uTexel.y * z / size;
    float wall = max(abs(q.x) - 1., max(q.y - .72, -q.y - .3));
    float roof = max(abs(q.x) * .74 + q.y - 1.62, max(.66 - q.y, abs(q.x) - 1.16));
    float body = 1. - smoothstep(-px, px, min(wall, roof));
    if (body <= 0.) return;
    float snow = smoothstep(.66, .78, q.y);
    vec3 lit = mix(vec3(.05, .06, .0) + .05 * tone, vec3(.5, .62, 0.), snow);
    vec2 pane = abs(vec2(fract(q.x * 1.5 + .25) - .5, q.y - .32));
    float window = (1. - smoothstep(.13, .13 + px * 1.5, pane.x)) * (1. - smoothstep(.17, .17 + px, pane.y));
    window *= step(abs(q.x), .92) * step(.25, hash(vec2(floor(q.x * 1.5 + .25) + 9., x * 911.)));
    lit.z = window * .95;
    color = mix(color, vec4(lit, 1.), body);
}
void main() {
    vec2 view = vec2((vUv.x * 2. - 1.) * uSpan, mix(${PANO.bottom.toFixed(2)}, ${PANO.top.toFixed(2)}, vUv.y));
    float cone = uTexel.y;
    float z = .1, best = 1e3, bestZ = z, coverage = 0.;
    for (int i = 0; i < 720 && z < FAR; i++) {
        float row = floor(sqrt(z / FAR) * PEAK_ROWS);
        float end = pow((row + 1.) / PEAK_ROWS, 2.) * FAR * 1.0001;
        float here = EYE + view.y * z, there = EYE + view.y * end;
        float roof = texelFetch(uPeak, ivec2(gl_FragCoord.x, row), 0).r;
        // Se a faixa inteira passa abaixo do raio, ele a atravessa de uma vez.
        if (here * there > 0. && min(abs(here), abs(there)) > roof + end * cone) { z = end; continue; }
        float y = abs(here);
        float gap = y - height(vec2(view.x * z, z));
        float miss = gap / (z * cone);
        if (miss < best) { best = miss; bestZ = z; }
        if (gap < 0.) { coverage = 1.; break; }
        z += clamp(gap * .22, z * .0013, z * .008);
    }
    if (coverage > 0.) {
        float lo = bestZ - max(bestZ * .004, .001), hi = z;
        for (int i = 0; i < 6; i++) {
            float mid = (lo + hi) * .5;
            if (abs(EYE + view.y * mid) < height(vec2(view.x * mid, mid))) hi = mid; else lo = mid;
        }
        bestZ = hi;
    } else coverage = clamp(1. - best, 0., 1.);

    vec2 p = vec2(view.x * bestZ, bestZ);
    float h = height(p);
    float e = max(bestZ * .0022, .004);
    vec2 grad = vec2(height(p + vec2(e, 0.)) - height(p - vec2(e, 0.)), height(p + vec2(0., e)) - height(p - vec2(0., e))) / (2. * e);
    float relief = bump(p);
    vec2 rough = vec2(bump(p + vec2(.003, 0.)), bump(p + vec2(0., .003))) - relief;
    vec3 n = normalize(vec3(-grad.x - rough.x * 3.4, 1., -grad.y - rough.y * 3.4));

    float shadow = 1.;
    for (int i = 1; i < 26; i++) {
        float t = .012 * pow(1.26, float(i));
        vec3 q = vec3(p.x, h, p.y) + uMoonDir * t;
        if (q.z < .1) break;
        shadow = min(shadow, clamp(.5 + 9. * (q.y - height(q.xz)) / t, 0., 1.));
    }
    float wide = max(bestZ * .01, .03);
    vec2 broad = vec2(height(p + vec2(wide, 0.)) - height(p - vec2(wide, 0.)), height(p + vec2(0., wide)) - height(p - vec2(0., wide))) / (2. * wide);
    float steep = 1. - inversesqrt(1. + dot(broad, broad)) + (1. - n.y) * .35;
    float snow = smoothstep(.62, .4, steep + (relief - .43) * .22) * smoothstep(0., .02, h);
    float forest = smoothstep(.24, .08, h + (relief - .4) * .2) * smoothstep(.01, .03, h);
    forest *= smoothstep(.38, .5, valueNoise(p * 7.).x + .3 * (valueNoise(p * 45.).x - .5));
    float albedo = mix(.05 + .07 * relief, .8, snow);
    albedo = mix(albedo, .03 + .06 * valueNoise(p * 150.).x, forest * .9);
    float direct = max(dot(n, uMoonDir), 0.) * shadow;
    float ambient = .25 + .75 * n.y * n.y;
    vec4 color = vec4(albedo * direct, albedo * ambient, 0., coverage);

    float haze = 1. - exp(-bestZ * .06);
    color.r = mix(color.r, .05, haze);
    color.g = mix(color.g, .2, haze);

    // Vila na ponta de terra: doze casas de pescador com a frente para a água.
    for (int i = 11; i >= 0; i--) {
        float k = float(i);
        float hz = 1.72 + .1 * hash(vec2(k, 3.)) + .1 * step(7., k);
        float hx = .3 + .052 * (k - 7. * step(7., k)) + .02 * hash(vec2(k, 8.));
        float ground = max(height(vec2(hx, hz)), .002);
        float size = .011 + .005 * hash(vec2(k, 5.));
        vec2 q = vec2(view.x * hz, abs(EYE + view.y * hz));
        if (bestZ > hz - .04 || coverage < 1.) house(q, hz, hx, ground + size * .3, size, hash(vec2(k, 13.)), color);
        vec2 glow = (q - vec2(hx, ground)) / vec2(.022, .01);
        color.b += .02 * exp(-dot(glow, glow)) * color.a;
    }

    bool wet = view.y < 0. && EYE + view.y * bestZ < 0.;
    bool open = view.y < 0. && color.a < 1.;
    outLight = vec4(sqrt(clamp(color.rgb, 0., 1.)), color.a);
    outMask = vec4(wet || open ? 1. : 0., clamp(bestZ / FAR, 0., 1.), 0., 1.);
}`;

/* ---------------------------------------------------------------- estrelas */
export const STAR_VS = `${HEAD}
${CAMERA}
${PANORAMA}
uniform sampler2D uLand, uSky;
uniform float uTime, uPixel, uStars, uCalm;
out vec4 vColor;
float hash(int n) {
    uint x = uint(n) * 747796405u + 2891336453u;
    x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
    return float((x >> 22u) ^ x) / 4294967295.;
}
void main() {
    int id = gl_VertexID * 6;
    float a = hash(id) * 6.2831853, u = hash(id + 1), bright = pow(hash(id + 2), 9.);
    vec3 d = vec3(cos(a) * sqrt(1. - u * u), u, sin(a) * sqrt(1. - u * u));
    // 45% formam a faixa da Via Láctea, um círculo máximo inclinado.
    if (hash(id + 3) < .45) {
        vec3 e1 = normalize(vec3(.75, .25, .6)), e2 = normalize(cross(vec3(-.55, .1, .8), e1)), e3 = cross(e1, e2);
        d = normalize(e1 * cos(a) + e2 * sin(a) + e3 * (u + hash(id + 4) - 1.) * .32);
        d.y = abs(d.y);
        bright *= .6;
    }
    bool mirrored = gl_InstanceID == 1;
    vec3 seen = mirrored ? vec3(d.x, -d.y, d.z) : d;
    vec3 q = toView(seen);
    gl_Position = vec4(q.xy / uLens, 0., q.z);
    vec2 pano = panoUV(seen);
    float land = seen.z > .02 && pano.y > 0. && pano.y < 1. ? textureLod(uLand, pano, 0.).a : 0.;
    vec3 glow = textureLod(uSky, project(d), 0.).rgb;
    float dim = (1. - land) * smoothstep(0., .22, d.y) / (1. + 5. * dot(glow, vec3(.33)));
    float wave = sin(uTime * (1.5 + 3. * hash(id + 5)) + a * 9.) * .5 + .5;
    dim *= 1. - uCalm * .55 * wave * (1. - d.y);
    if (mirrored) dim *= .22 * step(.05, bright) * (.6 + .4 * wave);
    float size = (1.7 + 2.4 * bright) * uPixel;
    vec3 tint = mix(vec3(1., .82, .64), vec3(.68, .82, 1.), smoothstep(.15, .7, hash(id + 5)));
    vColor = vec4(tint * (.3 * hash(id + 2) + 1.4 * bright) * dim * uStars, 1.);
    gl_PointSize = max(size, 1.);
    if (max(vColor.r, vColor.b) < .012) gl_Position = vec4(2., 2., 2., 1.);
}`;
export const STAR_FS = `${HEAD}
in vec4 vColor;
out vec4 outColor;
void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    outColor = vec4(vColor.rgb * exp(-dot(p, p) * 3.2), 0.);
}`;

/* ------------------------------------------------------------- composição */
/* O céu é liso: gradiente, cortinas e halo se somam em meia resolução. */
export const SKY_FS = `${HEAD}
${CAMERA}
uniform sampler2D uAurora, uGlow;
uniform vec3 uTop, uLow, uDusk;
in vec2 vUv;
out vec4 outColor;
void main() {
    vec3 d = viewDir(vUv);
    float up = max(d.y, 0.), side = d.x - .25;
    vec3 color = mix(uLow, uTop, 1. - exp(-up * 3.6)) + uDusk * exp(-up * 7.5) * (.35 + .65 * exp(-side * side * 3.));
    vec3 halo = texture(uGlow, vUv).rgb;
    outColor = vec4(color + texture(uAurora, vUv).rgb * (1. - exp(-up * 13.)) + halo * .22, 1.);
}`;

export const SCENE_FS = `${HEAD}
${CAMERA}
${PANORAMA}
uniform sampler2D uLand, uMask, uSky, uGlow, uNoise;
uniform vec3 uLow, uMoon, uAir;
uniform float uTime, uWind, uExposure;
uniform vec4 uRings[4];
in vec2 vUv;
out vec4 outColor;

void main() {
    vec3 d = viewDir(vUv);
    vec2 pano = panoUV(d);
    vec3 color;
    if (d.z < .02 || pano.y > 1.) color = texture(uSky, vUv).rgb;
    else {
        vec4 baked = texture(uLand, pano);
        vec3 spill = baked.a > 0. || d.y < .06 ? textureLod(uGlow, vec2(vUv.x, .7), 3.).rgb : vec3(0.);
        vec3 air = uAir + spill * .3;
        #define LAND(k) ((k).r * (k).r * uMoon + (k).g * (k).g * air + (k).b * (k).b * vec3(2.6, 1.15, .36))
        float water = d.y < 0. ? texture(uMask, pano).r : 0.;
        if (water > 0.) {
            // A inclinação das ondas desvia o raio refletido. Longe, muitas ondas
            // cabem num pixel e viram um borrão vertical.
            vec2 p = .042 / -d.y * d.xz;
            float fade = 1. / (1. + length(p) * 2.2);
            vec2 flow = vec2(.4, 1.) * uTime * .012 * (.5 + uWind);
            vec2 w = (texture(uNoise, p * vec2(.9, 2.6) + flow).rg - .5) * .5
                + (texture(uNoise, p * vec2(3.1, 7.) - flow * 2.1).gb - .5) * .7 * fade;
            w *= .018 + .1 * uWind;
            for (int i = 0; i < 4; i++) {
                if (uRings[i].w <= 0.) break;
                vec2 r = p - uRings[i].xy;
                float len = length(r) + 1e-4, front = (len - uRings[i].z) / (.012 + uRings[i].z * .12);
                w += r / len * sin(front * 5.) * exp(-front * front) * uRings[i].w;
            }
            vec4 mirror = texture(uLand, pano + vec2(w.x * .12, -abs(w.y) * .34));
            vec2 at = clamp(project(vec3(d.x + w.x * .35, -d.y + abs(w.y) * .55 + w.y * .25, d.z)), 0., 1.);
            vec3 up = texture(uSky, at).rgb * .6 + texture(uGlow, at).rgb * .4;
            float graze = 1. + d.y;
            float fresnel = .06 + .94 * graze * graze * graze * graze;
            color = mix(uLow * .14 + spill * .02, mix(up, LAND(mirror), mirror.a), fresnel);
            color = mix(color, LAND(baked), 1. - water);
        } else {
            if (baked.a < 1.) color = texture(uSky, vUv).rgb;
            color = mix(color, LAND(baked), baked.a);
        }
        // Névoa rente à água, tingida pelo próprio céu.
        float mist = max(0., 1. - abs(d.y) * 17.);
        color += (uAir * .5 + spill * .16) * mist * mist * mist * .55;
    }

    vec2 c = vUv - .5;
    color *= uExposure * (1. - dot(c, c) * .5);
    // Curva fílmica (ajuste de Narkowicz para o ACES): sombras fundas, luz sem estourar.
    color = clamp(color * (2.51 * color + .03) / (color * (2.43 * color + .59) + .14), 0., 1.);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    outColor = vec4(sqrt(color) + (grain - .5) / 255., 1.);
}`;
