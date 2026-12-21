/**
 * Shaders GLSL compartilhados do Orbis.
 *
 * Ruído 3D em value-noise interpolado + FBM / ridged, usados para
 * continentes, faixas de gigantes, granulação estelar e nébula.
 */
export const NOISE_GLSL = /* glsl */ `
vec3 hash3(vec3 p) {
    p = vec3(
        dot(p, vec3(127.1, 311.7, 74.7)),
        dot(p, vec3(269.5, 183.3, 246.1)),
        dot(p, vec3(113.5, 271.9, 124.6))
    );
    return fract(sin(p) * 43758.5453123);
}

float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
            mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
        mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
            mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
        f.z
    );
}

float fbm(vec3 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < 5; i++) {
        s += a * noise(p);
        p = p * 2.07 + vec3(1.7, 9.2, 3.4);
        a *= 0.5;
    }
    return s;
}

float ridged(vec3 p) {
    float a = 0.5;
    float s = 0.0;
    float w = 1.0;
    for (int i = 0; i < 4; i++) {
        float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
        n *= n * w;
        s += n * a;
        w = clamp(n * 2.0, 0.0, 1.0);
        p = p * 2.18 + vec3(4.1, 1.3, 7.9);
        a *= 0.5;
    }
    return s;
}
`;

export const PLANET_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

void main() {
    vObj = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    // A escala polar dos gigantes exige a inversa transposta. A matriz
    // normal do Three já a fornece no espaço da câmera.
    vN = normalize(vec3(vec4(normalMatrix * normal, 0.0) * viewMatrix));
    gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// A derivada de U na emenda de longitude cruza 1→0. Tire a volta
// inteira antes de selecionar o mip, evitando uma faixa borrada no globo.
const SURFACE_GLSL = /* glsl */ `
vec3 sampleSphere(sampler2D atlas, vec2 uv) {
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    return textureGrad(atlas, uv, dx, dy).rgb;
}

// dh/dx e dh/dy estão no espaço da tela. Projete o gradiente no plano
// tangente em coordenadas de mundo antes de combinar com a direção solar.
vec3 reliefNormal(vec3 n, vec3 positionWorld, float height, float strength) {
    vec3 dx = dFdx(positionWorld), dy = dFdy(positionWorld);
    vec3 tx = cross(dy, n), ty = cross(n, dx);
    float det = dot(dx, tx);
    vec3 slope = dFdx(height) * tx + dFdy(height) * ty;
    float scale = sqrt(max(0.0, abs(det)));
    return normalize(n - sign(det) * slope * strength / max(1e-7, scale));
}
`;

export const PLANET_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uKind;
uniform float uWater;
uniform float uIce;
uniform float uTemp;
uniform float uMountain;
uniform float uWarp;
uniform float uCities;
uniform float uEmissive;
uniform float uBump;
uniform vec3 uOceanDeep;
uniform vec3 uOceanShallow;
uniform vec3 uLandA;
uniform vec3 uLandB;
uniform vec3 uDesert;
uniform vec3 uSnow;
uniform vec3 uLava;
uniform vec3 uSunPos;
uniform sampler2D uMap;
uniform float uUseMap;
uniform bool uEarth;
uniform sampler2D uNightMap;
uniform float uPaint;
uniform float uSpecGain;

varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

${NOISE_GLSL}

${SURFACE_GLSL}

// Mapa equiretangular → esfera. +Y local = polo norte, +X = longitude 0 e o
// leste cresce no sentido anti-horário visto do norte (−Z), como no globo real.
// O CanvasTexture sobe com flipY, então a linha 0 do canvas (norte) fica em v = 1.
vec2 sphereUv(vec3 dir) {
    return vec2(
        atan(-dir.z, dir.x) * 0.15915494 + 0.5,
        0.5 + asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989
    );
}

vec3 terrainColor(vec3 p, float h, float lat) {
    float moisture = fbm(p * 3.1 + 17.0);
    float heat = clamp(uTemp * 1.35 - lat * 1.15 + h * 0.25, 0.0, 1.0);
    vec3 rock = mix(uLandB, uLandA, moisture);
    vec3 bio = mix(uDesert, rock, smoothstep(0.28, 0.62, moisture + (1.0 - heat) * 0.2));
    bio = mix(bio, uLandA * 1.15, smoothstep(0.55, 0.82, moisture) * (1.0 - heat * 0.35));
    float snowLine = mix(0.42, 0.92, heat);
    float snow = smoothstep(snowLine - 0.08, snowLine + 0.04, h + lat * uIce);
    snow = max(snow, (1.0 - smoothstep(0.22, 0.55, heat)) * smoothstep(0.35, 0.7, lat + uIce * 0.5));
    return mix(bio, uSnow, clamp(snow, 0.0, 1.0));
}

void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 L = normalize(uSunPos - vWorld);
    float ndotl = dot(N, L);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);

    if (uUseMap > 0.5 && uPaint > 0.97) {
        vec3 dir = normalize(vObj);
        vec3 albedo = sampleSphere(uMap, sphereUv(dir));
        if (uEarth) {
            // Transição no terminador. Black Marble também traz relevo azul,
            // então só o excesso de vermelho sobre azul emite luz de cidade.
            vec3 night = sampleSphere(uNightMap, sphereUv(dir));
            float city = max(0.0, night.r - 0.7 * night.b);
            float day = smoothstep(-0.12, 0.16, ndotl);
            float ocean = smoothstep(0.012, 0.04, albedo.b - max(albedo.r, albedo.g));
            float spec = pow(max(0.0, dot(N, normalize(V + L))), 155.0) * ocean * uSpecGain * 0.56;
            vec3 sea = vec3(0.005, 0.05, 0.12) * ocean;
            vec3 surface = (albedo + sea) * (0.035 + max(0.0, ndotl) * 1.35);
            vec3 lights = vec3(1.0, 0.64, 0.28) * city * uCities * 5.0;
            vec3 air = vec3(0.14, 0.42, 0.92) * fres * (0.08 + 0.85 * day);
            gl_FragColor = vec4(surface + air + mix(lights, vec3(spec), day), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return;
        }
        float lum = dot(albedo, vec3(0.3, 0.59, 0.11));
        float relief = (1.0 - step(0.5, uKind)) * (0.45 + uMountain * 0.55);
        N = reliefNormal(N, vWorld, lum, relief);
        float light = pow(max(dot(N, L), 0.0), 0.85);
        float wrap = dot(N, L) * 0.5 + 0.5;
        float night = (1.0 - smoothstep(-0.08, 0.18, dot(N, L)));
        float iceCap = smoothstep(0.78, 0.96, abs(dir.y)) * clamp(uIce * 1.35, 0.0, 1.0) * (1.0 - step(0.5, uKind));
        albedo = mix(albedo, vec3(0.95, 0.97, 1.0), iceCap);
        float landish = smoothstep(0.02, 0.2, albedo.g - albedo.b * 0.65);
        float spec = pow(max(dot(normalize(L + V), N), 0.0), mix(18.0, 64.0, uSpecGain)) * uSpecGain;
        vec3 city = vec3(1.0, 0.84, 0.52) * uCities * night * landish;
        city *= smoothstep(0.55, 0.8, noise(dir * 42.0));
        vec3 ambient = albedo * 0.1;
        vec3 diffuse = albedo * (light * 0.94 + wrap * 0.1);
        vec3 rim = vec3(0.62, 0.78, 1.0) * fres * 0.16;
        gl_FragColor = vec4(ambient + diffuse + spec * vec3(1.0, 0.97, 0.9) + rim + city, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return;
    }

    vec3 p = normalize(vObj);
    vec3 seed = vec3(uSeed * 0.137, uSeed * 0.071, uSeed * 0.219);
    vec3 q = p * 2.4 + seed;

    float warp = fbm(q * 1.15);
    vec3 pw = q + (warp - 0.5) * uWarp * 1.8;

    float h = fbm(pw * 1.8);
    h = mix(h, ridged(pw * 2.4), uMountain * 0.55);

    float lat = abs(p.y);
    N = reliefNormal(N, vWorld, h, (uMountain * 1.8 + 0.15) * uBump);

    ndotl = dot(N, L);
    float wrap = ndotl * 0.5 + 0.5;
    float light = pow(max(ndotl, 0.0), 0.85);
    float night = (1.0 - smoothstep(-0.08, 0.18, ndotl));
    fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);

    vec3 col;
    float spec = 0.0;
    float emit = 0.0;

    if (uKind > 0.5) {
        float bands = p.y * (7.0 + uMountain * 8.0) + fbm(vec3(p.x, p.y * 2.2, p.z) * 2.6 + seed) * 1.6;
        float b = 0.5 + 0.5 * sin(bands * 3.14159);
        float storm = fbm(p * 5.0 + seed * 2.0);
        col = mix(uOceanDeep, uLandA, b);
        col = mix(col, uLandB, storm * 0.35);
        col = mix(col, uDesert, smoothstep(0.62, 0.85, fbm(p * 3.0 + 9.0)) * 0.45);
        vec2 spot = vec2(p.x - 0.42, p.y * 1.7 - 0.18);
        float spotD = 1.0 - smoothstep(0.08, 0.22, length(spot));
        col = mix(col, uLava * 0.55 + uLandB, spotD * 0.55);
        spec = pow(max(dot(normalize(L + V), N), 0.0), 24.0) * 0.18;
        emit = uEmissive * 0.12 * storm;
    } else {
        float waterLine = mix(0.22, 0.72, uWater);
        float ocean = 1.0 - smoothstep(waterLine - 0.016, waterLine + 0.018, h);
        float depth = (1.0 - smoothstep(waterLine - 0.22, waterLine, h));
        vec3 oceanCol = mix(uOceanShallow, uOceanDeep, depth);
        oceanCol += vec3(0.05, 0.12, 0.16) * pow(max(ndotl, 0.0), 3.0);

        vec3 land = terrainColor(pw, h, lat);
        col = mix(land, oceanCol, ocean);

        spec = pow(max(dot(normalize(L + V), N), 0.0), mix(12.0, 52.0, ocean)) * mix(0.04, 0.65, ocean);

        float cracks = ridged(pw * 6.5);
        cracks = smoothstep(0.72, 0.92, cracks);
        emit = cracks * uEmissive;
        col = mix(col, uLava, cracks * uEmissive * (1.0 - ocean) * 0.65);

        float city = smoothstep(0.64, 0.8, noise(p * 48.0 + seed));
        city *= (1.0 - smoothstep(0.02, 0.08, ocean));
        city *= (1.0 - smoothstep(0.42, 0.72, lat));
        city *= uCities;
        col += vec3(1.0, 0.82, 0.52) * city * night * 1.6;
        col += vec3(0.45, 0.7, 1.0) * city * night * 0.35 * noise(p * 90.0);
    }

    float cloudShadow = 0.0;
    float cloudN = fbm(p * 3.2 + vec3(uTime * 0.017, 0.0, uSeed * 0.01));
    cloudShadow = smoothstep(0.48, 0.72, cloudN) * 0.22;

    if (uUseMap > 0.5) {
        vec3 albedo = sampleSphere(uMap, sphereUv(normalize(vObj)));
        col = mix(col, albedo, uPaint);
    }

    vec3 ambient = col * 0.045;
    vec3 diffuse = col * (light * (1.0 - cloudShadow) + wrap * 0.12);
    vec3 rim = vec3(0.35, 0.5, 0.8) * fres * 0.22 * (1.0 - night * 0.4);

    vec3 outc = ambient + diffuse + spec * vec3(0.85, 0.9, 1.0) + rim + uLava * emit * 1.8;
    outc += col * night * 0.03;

    gl_FragColor = vec4(outc, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

export const CLOUD_VERT = PLANET_VERT;

export const CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uCover;
uniform vec3 uSunPos;
uniform vec3 uColor;

varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

${NOISE_GLSL}

void main() {
    if (uCover < 0.01) discard;
    vec3 p = normalize(vObj);
    float n = fbm(p * 3.4 + vec3(uTime * 0.02, uSeed * 0.05, -uTime * 0.01));
    float n2 = fbm(p * 7.0 + 12.0);
    // Recortes de alta frequência acompanham a mesma rotação das nuvens.
    float detail = noise(p * 95.0);
    float c = smoothstep(0.9 - uCover * 1.03, 0.94 - uCover * 0.55,
                         n * 0.56 + n2 * 0.35 + detail * 0.09);
    c *= mix(0.65, 1.0, n2);
    if (c < 0.04) discard;

    vec3 N = normalize(vN);
    vec3 L = normalize(uSunPos - vWorld);
    float light = pow(max(dot(N, L), 0.0), 0.7) * 0.85 + 0.15;
    float night = (1.0 - smoothstep(-0.2, 0.15, dot(N, L)));
    vec3 col = mix(uColor * 0.16, uColor, light);
    col = mix(col, uColor * vec3(0.04, 0.055, 0.09), night);

    gl_FragColor = vec4(col, c * 0.82);
}
`;

export const ATMOS_VERT = PLANET_VERT;

export const ATMOS_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDensity;
uniform float uAurora;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform vec3 uSunPos;

varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

${NOISE_GLSL}

void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 p = normalize(vObj);
    float ndotv = abs(dot(N, V));
    float fres = pow(1.0 - ndotv, 2.4);
    // Distância mínima do raio ao centro, em raios planetários.
    // O halo perde densidade em altitude e termina antes da borda da casca.
    float height = max(0.0, 1.12 * sqrt(max(0.0, 1.0 - ndotv * ndotv)) - 1.0);
    float falloff = exp(-height * 41.0) * smoothstep(0.0, 0.1, ndotv);

    vec3 L = normalize(uSunPos - vWorld);
    float sun = pow(max(dot(V, -L), 0.0), 8.0);
    // Sol na origem. Use a direção relativa, no mesmo espaço da normal.
    float day = smoothstep(-0.25, 0.55, dot(N, L));

    vec3 col = mix(uColor, uColor2, fres);
    col += uColor2 * sun * 0.85;
    col *= 0.35 + day * 0.75;

    float polar = smoothstep(0.72, 0.9, abs(p.y)) * (1.0 - day);
    float aur = polar * uAurora * (0.45 + 0.55 * fbm(p * 6.0 + vec3(0.0, uTime * 0.12, uTime * 0.07)));
    vec3 aurCol = mix(vec3(0.15, 1.0, 0.55), vec3(0.75, 0.25, 1.0), fbm(p * 3.0 + 8.0));
    col += aurCol * aur * 1.4;

    float alpha = (0.8 + aur * 0.35) * falloff * uDensity;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
}
`;

export const RING_VERT = /* glsl */ `
varying vec3 vPos;
varying vec3 vWorld;

void main() {
    vPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const RING_FRAG = /* glsl */ `
uniform float uInner;
uniform float uOuter;
uniform float uOpacity;
uniform vec3 uColor;
uniform vec3 uSunPos;
uniform vec3 uPlanetPos;
uniform float uPlanetRadius;
uniform float uSeed;
uniform vec2 uGap;

varying vec3 vPos;
varying vec3 vWorld;

${NOISE_GLSL}

void main() {
    float r = length(vPos.xy);
    float u = (r - uInner) / max(uOuter - uInner, 0.0001);
    if (u < 0.0 || u > 1.0) discard;

    float edge = smoothstep(0.0, 0.03, u) * (1.0 - smoothstep(0.97, 1.0, u));
    float bands = 0.55 + 0.45 * sin(u * 48.0 + uSeed);
    bands *= 0.6 + 0.4 * sin(u * 17.0 - uSeed * 2.0);
    // uGap = início/fim da divisão principal (Cassini em Saturno), em fração da largura.
    float gw = (uGap.y - uGap.x) * 0.3;
    float cassini = 1.0 - smoothstep(uGap.x, uGap.x + gw, u) * (1.0 - smoothstep(uGap.y - gw, uGap.y, u));
    float n = 0.65 + 0.35 * noise(vec3(vPos.xy * 6.0, uSeed));
    float alpha = edge * bands * cassini * n * uOpacity;
    if (alpha < 0.02) discard;

    vec3 L = normalize(uSunPos - vWorld);
    vec3 oc = vWorld - uPlanetPos;
    float b = dot(oc, L);
    float c = dot(oc, oc) - uPlanetRadius * uPlanetRadius;
    float h = b * b - c;
    float umbra = 0.0;
    if (h > 0.0) {
        float t = -b - sqrt(h);
        umbra = step(0.0, t);
    }
    vec3 col = uColor * mix(1.0, 0.16, umbra);
    col *= 0.5 + 0.5 * max(dot(normalize(vWorld - uPlanetPos), L), 0.0);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
}
`;

export const STAR_VERT = PLANET_VERT;

export const STAR_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uLimb;
uniform float uSpot;
uniform vec3 uColor;

varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

${NOISE_GLSL}

void main() {
    vec3 p = normalize(vObj);
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    float ndotv = max(dot(N, V), 0.0);
    float limb = mix(1.0, pow(ndotv, 0.65), uLimb);

    float gran = fbm(p * 8.0 + vec3(uTime * 0.03, uSeed, -uTime * 0.02));
    float gran2 = fbm(p * 18.0 - uTime * 0.04);
    vec3 col = uColor * (0.72 + gran * 0.4 + gran2 * 0.12);

    float spots = ridged(p * 4.5 + uSeed);
    spots = smoothstep(0.78, 0.92, spots) * uSpot;
    col *= 1.0 - spots * 0.55;

    // Granulação da fotosfera. O aquecimento aparente cresce em
    // direção ao centro pelo escurecimento do limbo.
    float cell = smoothstep(0.16, 0.85, gran2);
    col *= vec3(1.0, 0.37 + cell * 0.5, 0.09 + cell * 0.53);
    col *= limb * (0.82 + cell * 0.78);
    col += uColor * pow(ndotv, 4.0) * 0.16;

    gl_FragColor = vec4(col, 1.0);
}
`;

export const CORONA_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uDensity;

varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - abs(dot(N, V)), 3.4);
    float alpha = fres * uDensity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor, alpha);
}
`;

export const NEBULA_VERT = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform float uSeed;
uniform float uTime;

varying vec4 vVeil;

${NOISE_GLSL}

void main() {
    // A nébula varia suavemente. Interpole a cor na malha da esfera
    // em vez de refazer dez oitavas de ruído em cada pixel do fundo.
    vec3 d = normalize(position);
    float n = fbm(d * 2.2 + uSeed);
    float n2 = fbm(d * 5.0 + vec3(uTime * 0.004, uSeed, 0.0));
    // Faixa de poeira inclinada, deformada pela nébula. O sulco
    // central absorve luz. A esfera gira só com a câmera.
    float plane = dot(d, normalize(vec3(0.28, 1.0, -0.27))) + (n2 - 0.5) * 0.39;
    float dust = exp(-abs(plane) * 7.5);
    float gap = smoothstep(0.0, 0.062, abs(plane + (n - 0.5) * 0.15));
    vec3 col = mix(uA, uB, n) * (0.65 + n2);
    col += mix(vec3(0.055, 0.136, 0.24), vec3(0.23, 0.115, 0.095), n)
        * dust * gap * (0.42 + n2);
    float veil = 0.04 + n * 0.14 + dust * (0.20 + 0.29 * gap);
    vVeil = vec4(col, veil);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const NEBULA_FRAG = /* glsl */ `
varying vec4 vVeil;
void main() {
    gl_FragColor = vVeil;
}
`;

export const STARFIELD_VERT = /* glsl */ `
attribute float aSize;
attribute float aTwinkle;
attribute vec3 aColor;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vTw;

void main() {
    vColor = aColor;
    vTw = aTwinkle;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uPixelRatio * min(5.0, aSize * 120.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
}
`;

export const STARFIELD_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vColor;
varying float vTw;

void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = (1.0 - smoothstep(0.0, 0.5, d));
    float spark = pow(core, 3.2);
    float tw = 0.55 + 0.45 * sin(uTime * vTw);
    vec3 col = vColor * (core * 0.85 + spark * 1.4) * tw;
    gl_FragColor = vec4(col, core * tw);
}
`;

export const MOON_FRAG = /* glsl */ `
uniform float uSeed;
uniform vec3 uColor;
uniform vec3 uSunPos;
uniform sampler2D uMap;

varying vec3 vObj;
varying vec3 vWorld;
varying vec3 vN;

${NOISE_GLSL}

${SURFACE_GLSL}

void main() {
    vec3 p = normalize(vObj);
    vec2 uv = vec2(
        atan(-p.z, p.x) * 0.15915494 + 0.5,
        0.5 + asin(clamp(p.y, -1.0, 1.0)) * 0.31830989
    );
    vec3 col = sampleSphere(uMap, uv) * uColor;
    float lum = dot(col, vec3(0.3, 0.59, 0.11));
    vec3 N = reliefNormal(normalize(vN), vWorld, lum, 1.4);
    vec3 L = normalize(uSunPos - vWorld);
    float light = pow(max(dot(N, L), 0.0), 0.9);
    col = col * (0.025 + light * 0.975);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;
