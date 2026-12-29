/**
 * Shaders do Universo. Tudo é calculado no referencial do próprio astro: origem
 * no centro, eixos da cena e distâncias em raios equatoriais. Assim a precisão
 * de 32 bits basta tanto para Fobos quanto para o Sol.
 */
export const SCALE_GLSL = /* glsl */ `
uniform float uReal;
// UA na eclíptica → cena. Precisa ser igual a World.stretch().
vec3 toScene(vec3 p) {
    float r = max(length(p), 1e-6);
    float k = mix(9.0 * log(1.0 + 2.0 * r) / r, 10.0, uReal);
    return vec3(p.x, p.z, -p.y) * k;
}
`;

const FILM = /* glsl */ `
vec4 film(vec3 c, float a) {
    c = max(c, 0.0) * 0.82;
    c = clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
    return vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), a);
}
`;

export const GLOBE_VERT = /* glsl */ `
uniform mat3 uBasis;
uniform vec3 uShape;
varying vec3 vP;
varying vec3 vN;
varying vec3 vB;
varying vec2 vMap;
void main() {
    vB = position;
    vMap = uv;
    vec3 s = position * uShape;
    vP = uBasis * s;
    vN = uBasis * (position / uShape);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(s, 1.0);
}
`;

/**
 * Superfície. ROCK usa Lunar-Lambert (Lommel-Seeliger + Lambert), que deixa a
 * borda iluminada sem escurecer, como na Lua cheia. GAS usa Minnaert,
 * I = A·μ₀^k·μ^(k−1), que escurece a borda. EARTH soma mar, nuvens e cidades.
 */
export const GLOBE_FRAG = /* glsl */ `
uniform mat3 uBasis;
uniform vec3 uShape;
uniform vec3 uCam;
uniform vec3 uSun;
uniform float uLight;
uniform float uAmbient;
uniform float uSunSize;
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uHasMap;
uniform vec4 uCaster[4];
uniform vec3 uShade;
#ifdef RELIEF
uniform sampler2D uRelief;
uniform float uHeight;
#endif
#ifdef GAS
uniform float uLimb;
uniform float uFlow;
uniform float uShear;
#endif
#ifdef EARTH
uniform sampler2D uNight;
uniform sampler2D uCloud;
uniform float uDrift;
#endif
#ifdef RINGS
uniform sampler2D uRing;
uniform vec2 uSpan;
uniform vec3 uPole;
#endif
varying vec3 vP;
varying vec3 vN;
varying vec3 vB;
varying vec2 vMap;
${FILM}

// Sombra de luas (ou do planeta, quando o astro é uma lua), com penumbra.
vec3 eclipses(vec3 p) {
    vec3 light = vec3(1.0);
    for (int i = 0; i < 4; i++) {
        float r = uCaster[i].w;
        if (r <= 0.0) continue;
        vec3 d = uCaster[i].xyz - p;
        float t = dot(d, uSun);
        if (t <= 0.0) continue;
        float pen = max(t * uSunSize, 1e-3);
        float lit = smoothstep(r - pen, r + pen, length(d - uSun * t));
        light *= mix(uShade, vec3(1.0), 1.0 - (1.0 - lit) * min(1.0, r * r / (pen * pen)));
    }
    return light;
}

#ifdef RINGS
// Com o Sol rente ao plano, um pixel do globo cobre uma faixa larga do anel:
// o nível do mipmap acompanha essa largura.
float ringShadow(vec3 p) {
    float slant = dot(uSun, uPole);
    float t = -dot(p, uPole) / slant;
    float u = (length(p + uSun * t) - uSpan.x) / (uSpan.y - uSpan.x);
    float w = clamp(fwidth(u), 1e-3, 0.25);
    if (t <= 0.0) return 1.0;
    float a = textureLod(uRing, vec2(clamp(u, 0.0, 1.0), 0.5), log2(w * 2048.0)).a;
    a *= smoothstep(-w, w, u) * smoothstep(-w, w, 1.0 - u);
    return pow(1.0 - 0.94 * a, min(3.0, 0.6 / max(abs(slant), 0.05)));
}
#endif

#ifdef RELIEF
// O mapa de relevo empilha camadas: declive leste, declive norte e, na Terra, a água.
float layer(float k) {
    #ifdef EARTH
    const float n = 3.0;
    #else
    const float n = 2.0;
    #endif
    return texture2D(uRelief, vec2(vMap.x, (clamp(vMap.y, 0.006, 0.994) + n - 1.0 - k) / n)).r;
}
#endif

#ifdef PLAIN
vec3 hash3(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
}
// Declive (xyz) e brilho (w) de um campo de crateras: fundo raso, borda alta.
vec4 craters(vec3 q, float scale) {
    vec3 x = q * scale, cell = floor(x);
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 27; i++) {
        vec3 c = cell + vec3(i % 3, (i / 3) % 3, i / 9) - 1.0;
        vec3 h = hash3(c + scale);
        vec3 d = x - (c + 0.2 + 0.6 * h);
        float r = 0.14 + 0.4 * h.x * h.y, t = length(d) / r;
        if (t > 1.6) continue;
        float rise = t < 1.0 ? smoothstep(0.35, 0.95, t) : -0.8 * exp(-(t - 1.0) * 5.0);
        sum += vec4(normalize(d) * rise, exp(-t * t * 2.0) * (h.z - 0.35)) * smoothstep(1.6, 1.1, t);
    }
    return sum;
}
#endif

void main() {
    vec3 G = normalize(vN);
    vec3 N = G;
    vec3 V = normalize(uCam - vP);
    vec3 q = normalize(vB);
    float mu = max(dot(G, V), 0.02);
    float facing = dot(G, uSun);
    vec3 light = eclipses(vP) * uLight;
    #ifdef RINGS
    light *= ringShadow(uBasis * (q * uShape));
    #endif

    #ifdef RELIEF
    vec3 east = normalize(vec3(q.z, 0.0, -q.x) + 1e-6);
    vec3 north = cross(q, east);
    vec2 slope = (vec2(layer(0.0), layer(1.0)) - 0.5) * 2.0 * uHeight;
    N = normalize(uBasis * ((q - slope.x * east - slope.y * north) / uShape));
    #endif

    #ifdef EARTH
    vec3 ground = texture2D(uMap, vMap).rgb;
    float sea = layer(2.0);
    vec2 wind = vMap + vec2(uDrift, 0.0);
    float cloud = texture2D(uCloud, wind).r * uHasMap;
    // A sombra da nuvem cai deslocada na direção oposta à do Sol.
    vec3 s = uSun * uBasis;
    vec2 away = vec2(dot(s, vec3(q.z, 0.0, -q.x)), s.y) * 0.0024;
    float shade = texture2D(uCloud, wind + away).r * uHasMap;
    float day = smoothstep(-0.06, 0.14, facing);
    float lit = max(dot(mix(N, G, sea), uSun), 0.0) * smoothstep(-0.02, 0.05, facing);
    // Perto do terminador a luz atravessa mais ar e chega avermelhada.
    vec3 sunlight = mix(vec3(1.0, 0.62, 0.4), vec3(1.0, 0.985, 0.96), smoothstep(-0.02, 0.2, facing)) * light;
    vec3 H = normalize(uSun + V);
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    // Reflexo do Sol no mar: distribuição GGX, larga por causa das ondas.
    float nh = max(dot(G, H), 0.0);
    float lobe = nh * nh * (0.05 - 1.0) + 1.0;
    float glint = 0.05 / (3.14159 * lobe * lobe) * fresnel * 0.62 * sea * smoothstep(0.0, 0.2, facing);
    vec3 water = mix(ground * 0.7, vec3(0.003, 0.012, 0.03), 0.6);
    vec3 color = mix(ground * 1.12, water, sea) * (lit * (1.0 - 0.62 * shade) + uAmbient);
    color = color * mix(vec3(uAmbient), sunlight, step(0.0, lit)) + glint * sunlight * (1.0 - cloud);
    // Topo das nuvens: o lado voltado para o Sol clareia, o oposto escurece.
    float puff = pow(max(facing * 0.95 + 0.05, 0.0), 0.85) * clamp(1.0 + 1.5 * (cloud - shade), 0.62, 1.2);
    color = mix(color, vec3(0.9, 0.92, 0.95) * (puff * sunlight + uAmbient * 0.25), smoothstep(0.03, 0.8, cloud) * 0.97);
    vec3 night = texture2D(uNight, vMap).rgb;
    float city = max(0.0, night.r - 0.5 * night.b);
    color += vec3(1.0, 0.62, 0.27) * city * 5.0 * (1.0 - day) * (1.0 - 0.75 * cloud) * uHasMap;
    gl_FragColor = film(color * 1.6, 1.0);
    #else

    #ifdef GAS
    vec3 albedo;
    if (uShear > 0.0) {
        // Ventos zonais: duas fases defasadas escondem o reinício do arrasto.
        float lat = (vMap.y - 0.5) * 3.14159;
        float jet = 0.5 * sin(lat * 13.0) + 1.1 * exp(-lat * lat * 70.0);
        float a = fract(uFlow), b = fract(uFlow + 0.5);
        albedo = mix(texture2D(uMap, vMap + vec2(jet * uShear * (a - 0.5), 0.0)).rgb,
                     texture2D(uMap, vMap + vec2(jet * uShear * (b - 0.5), 0.0)).rgb, abs(1.0 - 2.0 * a));
    } else albedo = texture2D(uMap, vMap).rgb;
    // Nuvens profundas: a luz morre aos poucos na passagem para a noite.
    float mu0 = max(facing, 0.0) * smoothstep(-0.02, 0.5, facing);
    vec3 color = albedo * (pow(mu0, uLimb) * pow(mu, uLimb - 1.0) * light + uAmbient * 0.6);
    gl_FragColor = film(color * 1.3, 1.0);
    #else

    vec3 albedo = texture2D(uMap, vMap).rgb;
    #ifdef PLAIN
    vec4 field = craters(q, 2.6) + 0.8 * craters(q, 6.0) + 0.6 * craters(q, 15.0);
    albedo = uTint * uTint * (1.0 + 0.3 * field.w);
    N = normalize(G - 0.42 * (uBasis * field.xyz));
    #else
    albedo = mix(uTint * uTint, albedo, uHasMap);
    #endif
    float mu0 = max(dot(N, uSun), 0.0) * smoothstep(-0.015, 0.05, facing);
    float surface = 1.3 * mu0 / (mu0 + mu + 1e-3) + 0.35 * mu0;
    vec3 color = albedo * (surface * light + uAmbient);
    gl_FragColor = film(color * 1.42, 1.0);
    #endif
    #endif
}
`;

/**
 * Atmosfera: espalhamento simples ao longo do raio, com profundidade óptica
 * até o Sol pela função de Chapman (aproximação de Schüler). Saída com alfa
 * pré-multiplicado: soma a luz espalhada e escurece o que está atrás.
 */
export const AIR_FRAG = /* glsl */ `
uniform vec3 uCam;
uniform vec3 uSun;
uniform vec3 uPole;
uniform vec3 uBeta;
uniform float uSquash;
uniform float uH;
uniform float uTop;
uniform float uG;
uniform float uLight;
varying vec3 vP;
${FILM}
vec3 round3(vec3 p) { return p + uPole * dot(p, uPole) * uSquash; }

float chapman(float x, float c) {
    float k = sqrt(1.5708 * x);
    if (c >= 0.0) return k / ((k - 1.0) * c + 1.0);
    float s = sqrt(max(0.0, 1.0 - c * c));
    return 2.0 * k * sqrt(s) * exp(min(x * (1.0 - s), 30.0)) - k / ((k - 1.0) * -c + 1.0);
}

void main() {
    vec3 o = round3(uCam), d = normalize(round3(vP) - o);
    float b = dot(o, d), c2 = dot(o, o) - b * b;
    if (c2 >= uTop * uTop) discard;
    float half1 = sqrt(uTop * uTop - c2);
    float t0 = max(-b - half1, 0.0), t1 = -b + half1;
    bool ground = c2 < 1.0;
    if (ground) t1 = -b - sqrt(1.0 - c2);
    // De frente o caminho é curto e quase uniforme: menos amostras bastam.
    int steps = ground ? 4 : 10;
    float dt = (t1 - t0) / float(steps);
    vec3 sum = vec3(0.0), view = vec3(0.0);
    for (int i = 0; i < steps; i++) {
        vec3 p = o + d * (t0 + (float(i) + 0.5) * dt);
        float r = length(p);
        float rho = exp(-max(r - 1.0, 0.0) / uH) * dt;
        view += uBeta * rho * 0.5;
        float c = dot(p, uSun) / r;
        float x = r / uH;
        vec3 sun = uBeta * uH * exp(-max(r - 1.0, 0.0) / uH) * chapman(x, c);
        // O planeta tapa o Sol: sem isto sobra um arco de luz na borda da noite.
        float graze = c < 0.0 ? r * sqrt(1.0 - c * c) : 2.0;
        sum += rho * exp(-sun - view) * smoothstep(1.0 - 1.5 * uH, 1.0 + 1.5 * uH, graze) * smoothstep(-0.1, 0.3, c);
        view += uBeta * rho * 0.5;
    }
    float cs = dot(d, uSun);
    float rayleigh = 0.75 * (1.0 + cs * cs);
    float mie = (1.0 - uG * uG) / pow(1.0 + uG * uG - 2.0 * uG * cs, 1.5);
    vec3 glow = sum * uBeta * 0.25 * (rayleigh + 0.14 * mie) * uLight * 1.6 * mix(0.42, 1.0, smoothstep(0.35, 1.0, c2));
    float a = dot(1.0 - exp(-view), vec3(0.3333));
    gl_FragColor = film(glow, a);
}
`;

export const RING_VERT = /* glsl */ `
uniform mat3 uBasis;
varying vec3 vP;
varying float vR;
void main() {
    vP = uBasis * position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Anéis: partículas de gelo. O lado oposto ao Sol só recebe a luz que passa. */
export const RING_FRAG = /* glsl */ `
uniform sampler2D uRing;
uniform vec2 uSpan;
uniform vec3 uCam;
uniform vec3 uSun;
uniform vec3 uPole;
uniform float uLight;
uniform float uSquash;
uniform float uSunSize;
varying vec3 vP;
${FILM}
void main() {
    float r = length(vP);
    float u = (r - uSpan.x) / (uSpan.y - uSpan.x);
    if (u <= 0.0 || u >= 1.0) discard;
    vec4 t = texture2D(uRing, vec2(u, 0.5));
    vec3 V = normalize(uCam - vP);
    float sv = dot(V, uPole), sl = dot(uSun, uPole);
    float through = pow(max(1.0 - 0.96 * t.a, 0.004), 0.55 / max(abs(sv), 0.12));
    float alpha = 1.0 - through;
    float phase = 0.82 + 0.5 * pow(max(dot(V, uSun), 0.0), 6.0) + 0.9 * pow(max(-dot(V, uSun), 0.0), 9.0);
    float lit = sv * sl > 0.0 ? 0.55 + 0.45 * smoothstep(0.0, 0.3, abs(sl)) : 1.5 * t.a * (1.08 - t.a) + 0.05;
    vec3 p = vP + uPole * dot(vP, uPole) * uSquash;
    vec3 s = normalize(uSun + uPole * sl * uSquash);
    float along = dot(p, s);
    if (along < 0.0) {
        float pen = max(0.012, -along * uSunSize);
        lit *= smoothstep(1.0 - pen, 1.0 + pen, length(p - s * along));
    }
    vec3 color = film(t.rgb * (lit * phase * uLight * 2.6 + 0.01), 1.0).rgb;
    gl_FragColor = vec4(color * alpha, alpha);
}
`;

/**
 * Fotosfera: manchas e regiões ativas do mapa, grânulos em convecção (células
 * de Worley que derivam) e escurecimento de borda, mais forte no azul.
 */
export const STAR_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uCam;
uniform vec3 uTint;
uniform float uTime;
uniform float uBright;
varying vec3 vP;
varying vec3 vN;
varying vec3 vB;
varying vec2 vMap;
${FILM}
vec3 hash3(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
}
float cells(vec3 x) {
    vec3 base = floor(x - 0.5);
    float near = 1.0;
    for (int i = 0; i < 8; i++) {
        vec3 c = base + vec3(i & 1, (i >> 1) & 1, i >> 2);
        vec3 h = hash3(c + 90.0);
        vec3 d = c + 0.5 + 0.38 * sin(6.2831 * h + uTime * (0.25 + 0.35 * h.x)) - x;
        near = min(near, dot(d, d));
    }
    return sqrt(near);
}
float heat(vec2 p) { return dot(texture2D(uMap, p).rgb, vec3(0.3, 0.55, 0.15)); }
void main() {
    float mu = max(dot(normalize(vN), normalize(uCam - vP)), 0.0);
    vec3 q = normalize(vB);
    vec2 sway = (vec2(heat(vMap * 2.0 + uTime * 0.0009), heat(vMap * 2.0 + 0.37 - uTime * 0.0011)) - 0.3) * 0.006;
    float t = heat(vMap + sway);
    float detail = clamp(1.0 - fwidth(q.x + q.y + q.z) * 30.0, 0.0, 1.0);
    float grain = (0.55 - cells(q * 42.0 + sway.xyx * 40.0)) * detail + (0.55 - cells(q * 17.0)) * 0.5;
    t = clamp(t * 1.05 + grain * 0.22 * (0.4 + t), 0.0, 1.3);
    vec3 hot = mix(vec3(0.42, 0.055, 0.004), vec3(1.0, 0.3, 0.03), smoothstep(0.02, 0.3, t));
    hot = mix(hot, vec3(1.0, 0.66, 0.2), smoothstep(0.25, 0.6, t));
    hot = mix(hot, vec3(1.0, 0.93, 0.72), smoothstep(0.55, 1.1, t));
    vec3 limb = pow(vec3(max(mu, 0.02)), vec3(0.34, 0.72, 1.15));
    // Visto de longe o Sol estoura a exposição e fica quase branco.
    vec3 color = mix(hot * (0.6 + 0.9 * t), vec3(1.0, 0.96, 0.88), smoothstep(1.4, 4.0, uBright)) * uTint * limb;
    gl_FragColor = film(color * uBright, 1.0);
}
`;

const BILLBOARD_HEAD = /* glsl */ `
varying vec2 vUv2;
uniform float uSize;
void main() {
    vUv2 = position.xy;
    vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    c.xy += position.xy * uSize * length(modelMatrix[0].xyz);
`;
export const GLARE_VERT = BILLBOARD_HEAD + `
    gl_Position = projectionMatrix * c;
}
`;

/**
 * Coroa e brilho da estrela na lente. uCore é o raio do disco: perto aparecem
 * os jatos da coroa; de longe, só o halo. Substitui um passe de bloom.
 */
export const GLARE_FRAG = /* glsl */ `
uniform vec3 uTint;
uniform float uPower;
uniform float uCore;
uniform float uNear;
uniform float uTime;
varying vec2 vUv2;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float wave(float x, float n) {
    float i = floor(x), f = fract(x);
    return mix(hash(mod(i, n)), hash(mod(i + 1.0, n)), f * f * (3.0 - 2.0 * f));
}
void main() {
    float r = length(vUv2);
    if (r > 1.0) discard;
    float edge = (1.0 - r) * (1.0 - r);
    float near = uCore / (r + uCore);
    float halo = 1.5 * pow(near, 1.7) * edge;
    vec3 color = mix(uTint * uTint * uTint, vec3(1.0), clamp(near * near * 2.2, 0.0, 1.0)) * halo * uPower;
    if (uNear > 0.0) {
        float a = atan(vUv2.y, vUv2.x) / 6.2831853 + 0.5, h = max(r / uCore - 1.0, 0.0);
        float jets = wave(a * 14.0 + uTime * 0.01, 14.0) * 0.6 + wave(a * 47.0 - uTime * 0.015, 47.0) * 0.4;
        float corona = exp(-h * mix(4.6, 1.7, jets)) * 0.34 + exp(-h * 16.0) * 0.3;
        color += vec3(1.0, 0.42, 0.13) * corona * uNear * edge * smoothstep(0.985, 1.0, r / uCore);
    }
    gl_FragColor = vec4(color, 0.0);
}
`;

/** Clarão de colisão: núcleo que apaga e onda que abre. */
export const FLASH_FRAG = /* glsl */ `
uniform float uAge;
uniform vec3 uTint;
varying vec2 vUv2;
void main() {
    float r = length(vUv2);
    float fade = (1.0 - uAge) * (1.0 - uAge);
    float core = exp(-r * r * mix(60.0, 14.0, uAge)) * fade * 2.4;
    float d = (r - 0.88 * sqrt(uAge)) * 13.0;
    float wave = exp(-d * d) * fade * 0.7;
    gl_FragColor = vec4(mix(uTint, vec3(1.0), core * 0.6) * (core + wave) * step(r, 1.0), 0.0);
}
`;

/**
 * Buraco negro sem rotação: segue cada raio de luz pela geodésica de
 * Schwarzschild, d²x/dλ² = −(3/2)·r_s·h²·x/r⁵ (com r_s = 1), até cair no
 * horizonte, cruzar o disco de acreção ou escapar para o céu.
 */
export const HOLE_FRAG = /* glsl */ `
uniform sampler2D uSky;
uniform mat3 uGalaxy;
uniform vec3 uCam;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uPole;
uniform float uSize;
uniform float uTime;
varying vec2 vUv2;
${FILM}
const float FAR = 13.0;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float streak(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
vec4 disk(vec3 p, vec3 dir) {
    float r = length(p);
    if (r < 2.6 || r > 8.5) return vec4(0.0);
    vec3 e = normalize(cross(uPole, p));
    vec3 x = normalize(cross(uPole, vec3(0.31, 0.2, 0.93)));
    float a = atan(dot(p, cross(uPole, x)), dot(p, x)) - uTime * 2.2 / pow(r, 1.5);
    float n = streak(r * 5.0 + 0.5 * sin(a)) * 0.55 + streak(r * 13.0 + sin(a * 2.0)) * 0.3 + 0.15 * sin(a * 3.0 + r * 2.0);
    float body = smoothstep(2.6, 3.4, r) * smoothstep(8.5, 4.6, r);
    float boost = pow(1.0 - 0.52 * dot(e, dir) * -1.0 / sqrt(r - 1.0), 3.0);
    vec3 heat = mix(vec3(1.0, 0.4, 0.12), vec3(1.0, 0.87, 0.7), smoothstep(6.8, 3.0, r) * min(boost, 1.3) * 0.8);
    return vec4(heat * boost * (0.45 + n) * 2.4 * body, body * 0.86);
}
void main() {
    vec3 d = normalize((uRight * vUv2.x + uUp * vUv2.y) * uSize - uCam);
    float b = dot(uCam, d);
    float miss = length(uCam - d * b);
    float fine = max(smoothstep(0.16, 0.05, fwidth(miss)), smoothstep(3.2, 4.0, miss));
    if (miss >= FAR) discard;
    vec3 p = uCam + d * max(0.0, -b - sqrt(FAR * FAR - miss * miss)), v = d;
    vec3 hv = cross(p, v);
    float h2 = dot(hv, hv);
    vec3 light = vec3(0.0);
    float open = 1.0;
    int hits = 0;
    bool fell = false;
    for (int i = 0; i < 110; i++) {
        float r2 = dot(p, p), r = sqrt(r2);
        if (r < 1.0) { fell = true; break; }
        if (r > FAR && dot(p, v) > 0.0) break;
        float dt = clamp((r - 0.7) * 0.16, 0.035, 0.7);
        v -= 1.5 * h2 * p / (r2 * r2 * r) * dt;
        vec3 q = p + v * dt;
        float s0 = dot(p, uPole), s1 = dot(q, uPole);
        // Imagens refletidas mais finas que um pixel virariam um anel pontilhado.
        if (s0 * s1 < 0.0 && hits < 2) {
            vec4 c = disk(mix(p, q, s0 / (s0 - s1)), normalize(v)) * (hits++ == 0 ? 1.0 : fine);
            light += c.rgb * open;
            open *= 1.0 - c.a;
        }
        p = q;
    }
    if (!fell) {
        vec3 g = normalize(v) * uGalaxy;
        vec3 sky = texture2D(uSky, vec2(0.5 - atan(g.y, g.x) * 0.15915494, 0.5 + asin(clamp(g.z, -1.0, 1.0)) * 0.31830989)).rgb;
        light += pow(sky, vec3(3.6)) * 0.09 * open;
    }
    gl_FragColor = film(light, smoothstep(FAR, FAR * 0.8, miss));
}
`;

export const STARS_VERT = /* glsl */ `
attribute vec2 aStar;
uniform float uDpr;
varying vec3 vColor;
void main() {
    float flux = pow(10.0, -0.4 * (aStar.x - 2.4));
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = p.xyww;
    gl_PointSize = uDpr * clamp(1.15 + 1.5 * sqrt(flux), 1.25, 6.5);
    // Índice de cor B−V: de azul (−0,3) a laranja (1,8).
    float t = clamp((aStar.y + 0.3) / 2.1, 0.0, 1.0);
    vec3 tint = t < 0.35 ? mix(vec3(0.62, 0.75, 1.0), vec3(1.0, 0.98, 0.95), t / 0.35) : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.66, 0.38), (t - 0.35) / 0.65);
    vColor = tint * clamp(0.05 + 0.95 * pow(flux, 0.42), 0.05, 1.3);
}
`;
export const STARS_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vColor;
void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float d = dot(p, p);
    if (d > 1.0) discard;
    gl_FragColor = vec4(vColor * exp(-3.2 * d) * 1.35 * uFade, 0.0);
}
`;

export const SKY_VERT = /* glsl */ `
varying vec2 vMap;
void main() {
    vMap = uv;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = p.xyww;
}
`;
/** O mapa guarda a raiz do brilho, para não perder tons escuros; o ruído evita faixas. */
export const SKY_FRAG = /* glsl */ `
uniform sampler2D uSky;
uniform float uFade;
varying vec2 vMap;
void main() {
    vec3 c = texture2D(uSky, vMap).rgb;
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor = vec4(c * c * (0.95 * uFade) + grain / 255.0, 1.0);
}
`;

/** Linha com espessura constante em pixels: um quadrilátero por segmento. */
export const LINE_VERT = /* glsl */ `
attribute vec3 aFrom;
attribute vec3 aTo;
uniform vec2 uView;
uniform float uWidth;
uniform float uCount;
varying float vT;
varying float vSide;
${SCALE_GLSL}
void main() {
    vec4 a = modelViewMatrix * vec4(toScene(aFrom), 1.0);
    vec4 b = modelViewMatrix * vec4(toScene(aTo), 1.0);
    float cut = -0.02;
    if (a.z > cut && b.z > cut) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (a.z > cut) a = mix(a, b, (cut - a.z) / (b.z - a.z));
    if (b.z > cut) b = mix(b, a, (cut - b.z) / (a.z - b.z));
    vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;
    vec2 dir = (cb.xy / cb.w - ca.xy / ca.w) * uView;
    dir = dot(dir, dir) > 1e-8 ? normalize(dir) : vec2(1.0, 0.0);
    vec4 c = position.x < 0.5 ? ca : cb;
    c.xy += vec2(-dir.y, dir.x) * position.y * uWidth / uView * c.w;
    vT = (float(gl_InstanceID) + position.x) / uCount;
    vSide = position.y;
    gl_Position = c;
}
`;
export const LINE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uHead;
uniform float uAlpha;
uniform float uFloor;
varying float vT;
varying float vSide;
void main() {
    // 1 junto do astro, caindo para o passado da trajetória.
    float age = fract(vT - uHead);
    float a = mix(uFloor, 1.0, age * age * age) * uAlpha;
    a *= 1.0 - smoothstep(0.3, 1.0, abs(vSide));
    gl_FragColor = vec4(uColor * a, 0.0);
}
`;
