/**
 * Trechos GLSL comuns e o material base da cidade.
 *
 * Tudo é iluminado no referencial da pista: q = (lateral, altura, s). Como os postes se repetem
 * a cada `pitch` metros, a luz de qualquer ponto sai de uma conta curta, sem luzes de cena:
 *   E = Σ cor · max(n·l, 0) · foco / (d² + 2)    somando os três pares de postes mais próximos
 * O reflexo da lataria usa o mesmo truque: o raio refletido é intersectado com o corredor de
 * fachadas em x = ±12,6 m e lê uma faixa de luzes borrada por rugosidade (textures.js#corridor).
 */

import * as THREE from 'three';
import { DISTRICTS, ROAD } from './config.js?v=30';

const list = Object.values(DISTRICTS);
const color = hex => new THREE.Color(hex);

/** Uniformes compartilhados por referência: mudar aqui muda em todos os materiais. */
export const shared = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uMirror: { value: 0 },
    uFogC: { value: color(0x2a1a3e) },
    uFogZ: { value: color(0x070a1c) },
    uFogD: { value: 0.006 },
    uLampA: { value: list.map(d => new THREE.Vector4(d.pitch, d.lampX, d.lampY, d.lampGain)) },
    uLampC: { value: list.map(d => color(d.lamp)) },
    uAmb: { value: list.map(d => color(d.ambient)) },
    uNeonA: { value: list.map(d => color(d.neonA)) },
    uNeonB: { value: list.map(d => color(d.neonB)) },
    /** Moto: x lateral, s, altura do farol e desvio lateral do facho por metro. */
    uBike: { value: new THREE.Vector4(1.75, 0, 0.8, 0) },
    uBeam: { value: 1 },
    uAccent: { value: color(0x21d4ff) },
    uCorridor: { value: null },
    uNoise: { value: null }
};

export const COMMON = /* glsl */ `
#define BLOCK ${ROAD.block.toFixed(1)}
uniform float uTime, uMirror, uFogD, uBeam;
uniform vec3 uCam, uFogC, uFogZ, uAccent;
uniform vec4 uLampA[4], uBike;
uniform vec3 uLampC[4], uAmb[4], uNeonA[4], uNeonB[4];
uniform sampler2D uNoise;

float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }

/** Schlick: (1 − x)⁵ sem sair de 0..1 por arredondamento (negativo viraria NaN no espelho). */
float graze(float x) { x = clamp(1. - x, 0., 1.); return x * x * x * x * x; }

vec3 lampLight(vec3 q, vec3 n, int d) {
    vec4 la = uLampA[d];
    float c = (floor(q.z / la.x) + .5) * la.x;
    float sum = 0.;
    for (int j = -1; j <= 1; j++) for (int k = 0; k < 2; k++) {
        vec3 l = vec3(k == 0 ? la.y : -la.y, la.z, c + float(j) * la.x) - q;
        float d2 = dot(l, l), r = inversesqrt(d2);
        float cone = d == 2 ? 1. : smoothstep(-.05, .75, l.y * r);
        sum += max(dot(n, l) * r * .85 + .15, 0.) * cone / (d2 + 2.);
    }
    // No túnel, a luz rebate na abóbada.
    float bounce = d == 1 ? .20 + .10 * n.y : 0.;
    return uLampC[d] * (sum * la.w * la.z * la.z + bounce);
}

// Farol da moto: cone largo e rasante, com corte acima da linha do horizonte.
vec3 headlight(vec3 q, vec3 n) {
    vec3 l = vec3(uBike.x + (q.z - uBike.y) * uBike.w, uBike.z, uBike.y + .7) - q;
    float ahead = -l.z;
    float w = .7 + ahead * .20;
    float beam = smoothstep(w, w * .15, abs(l.x)) * smoothstep(.2, 3.5, ahead) * exp(-ahead * .040);
    beam *= smoothstep(1.5 + ahead * .045, .5, q.y);
    return vec3(1., .93, .80) * beam * uBeam * (.30 + max(dot(n, normalize(l)), 0.));
}

vec3 skyAt(vec3 dir) {
    float h = max(dir.y, 0.);
    return mix(uFogC, uFogZ, 1. - exp(-h * 4.2));
}

vec3 fogged(vec3 col, vec3 w) {
    vec3 v = w - uCam;
    float d = length(v);
    float f = 1. - exp(-pow(d * uFogD, 1.4) * mix(1., .55, smoothstep(4., 60., w.y)));
    return clamp(mix(col, skyAt(v / d), f), vec3(0.), vec3(48.));
}
`;

/** Dobra do quarteirão reto sobre a clotoide (ver course.js). */
export const BEND = /* glsl */ `
attribute vec4 iArc;   // x0, z0, rumo, lado (1 = esquerda, girado 180°)
attribute vec4 iCur;   // k0, k1, s0, semente
attribute float iDis;  // bairro
vec3 bendP; vec2 bendR, bendF; float bendS, bendLat;
void bendAt(vec3 p) {
    float s = -p.z, lat = p.x;
    if (iArc.w > .5) { s = BLOCK - s; lat = -lat; }
    float dk = (iCur.y - iCur.x) / (2. * BLOCK);
    vec4 t = s * vec4(.0694318442, .3300094782, .6699905218, .9305681558);
    vec4 a = iArc.z + iCur.x * t + dk * t * t;
    const vec4 W = vec4(.1739274226, .3260725774, .3260725774, .1739274226);
    vec2 c = iArc.xy + s * vec2(dot(W, sin(a)), -dot(W, cos(a)));
    float th = iArc.z + iCur.x * s + dk * s * s;
    bendR = vec2(cos(th), sin(th));
    bendF = vec2(sin(th), -cos(th));
    bendP = vec3(c.x + bendR.x * lat, p.y, c.y + bendR.y * lat);
    bendS = s; bendLat = lat;
}
// Vetor do bloco reto para o referencial da pista (lateral, altura, s).
vec3 toRoad(vec3 n) { n.z = -n.z; if (iArc.w > .5) { n.x = -n.x; n.z = -n.z; } return n; }
vec3 toWorld(vec3 r) { return vec3(bendR.x * r.x + bendF.x * r.z, r.y, bendR.y * r.x + bendF.y * r.z); }
`;

/** Reflexo do corredor: r e q no referencial da pista, rug de 0 a 1. */
export const REFLECT = /* glsl */ `
uniform sampler2DArray uCorridor;
vec3 corridor(vec3 q, vec3 r, float rug, int d) {
    float lod = rug * 6.5;
    if (r.y < -.02) {
        // Chão molhado: escuro, com o rastro dos postes.
        float g = .35 + .65 * exp(-abs(fract(q.z / uLampA[d].x) - .5) * 5.);
        return (uAmb[d] * .10 + uLampC[d] * .055 * g) * (1. - .4 * rug);
    }
    float wall = d == 1 ? 9. : 12.6;
    float t = (r.x > 0. ? wall - q.x : wall + q.x) / max(abs(r.x), .02);
    float y = q.y + r.y * t, s = q.z + r.z * t;
    if (d == 1 && y > 6.) { t = (6. - q.y) / max(r.y, .02); s = q.z + r.z * t; y = 6.4; }
    vec3 c = textureLod(uCorridor, vec3(s / 48. + (r.x > 0. ? .37 : 0.), y / 26., float(d)), lod).rgb;
    float far = exp(-t * .010);
    c = c * c * 3.2 * step(y, 26.) * far;
    vec3 sky = skyAt(r) * 1.25;
    return c + sky * mix(1., .25, far * step(y, 20.));
}
vec3 lampSpec(vec3 q, vec3 n, vec3 v, float rug, int d) {
    vec4 la = uLampA[d];
    float c = (floor(q.z / la.x) + .5) * la.x;
    float p = 2. / max(rug * rug * rug * rug, .0012);
    float sum = 0.;
    for (int j = -1; j <= 1; j++) for (int k = 0; k < 2; k++) {
        vec3 l = vec3(k == 0 ? la.y : -la.y, la.z, c + float(j) * la.x) - q;
        float d2 = dot(l, l);
        l *= inversesqrt(d2);
        sum += pow(max(dot(n, normalize(l + v)), 0.), p) * max(l.y, 0.) / (d2 + 4.);
    }
    return uLampC[d] * sum * la.w * min(p, 420.) * .9;
}
`;

const OBJECT_VERT = /* glsl */ `
${COMMON}
attribute vec4 tone;    // cor base e oclusão
attribute vec2 finish;  // rugosidade e metal
attribute vec2 kind;    // tipo de luz e máscara de pintura
varying vec3 vW, vQ, vN, vVr, vCol, vPaint;
varying vec4 vFin;      // rugosidade, metal, oclusão, semente
flat varying int vDis, vKind;
#if defined(BLOCO)
    ${BEND}
#elif defined(MOTO)
    #define uModel modelMatrix
    uniform vec4 uLoc;     // lateral, s, rumo da pista, bairro
    uniform vec2 uRoot;    // x e z do ponto de apoio
#else
    attribute vec4 iPos;   // x, z do mundo, rumo da pista, escala
    attribute vec4 iLoc;   // lateral, s, giro em relação à pista, bairro
    attribute vec3 iPaint;
    attribute vec4 iLit;   // freio, seta esquerda, seta direita, faróis
    varying vec4 vLit;
#endif
void main() {
    vCol = tone.rgb * tone.rgb * (tone.rgb * .305306011 + .682171111) + tone.rgb * .012522878;
    vKind = int(kind.x * 255. + .5);
    vPaint = vec3(1.);
    #if defined(BLOCO)
        bendAt(position);
        vW = bendP;
        vN = toRoad(normal);
        vec3 e = uCam - vW;
        vVr = vec3(dot(e.xz, bendR), e.y, dot(e.xz, bendF));
        vQ = vec3(bendLat, position.y, bendS + iCur.z);
        vDis = int(iDis + .5);
        vFin = vec4(finish, tone.a, iCur.w);
    #elif defined(MOTO)
        vec4 w = uModel * vec4(position, 1.);
        vW = w.xyz;
        float c = cos(uLoc.z), s = sin(uLoc.z);
        mat3 road = mat3(c, 0., s, 0., 1., 0., s, 0., -c);
        vN = road * normalize(mat3(uModel) * normal);
        vVr = road * (uCam - vW);
        vec2 r = vW.xz - uRoot;
        vQ = vec3(uLoc.x + r.x * c + r.y * s, vW.y, uLoc.y + r.x * s - r.y * c);
        vDis = int(uLoc.w + .5);
        vFin = vec4(finish, tone.a, 0.);
    #else
        float cr = cos(iLoc.z), sr = sin(iLoc.z);
        vec3 p = position * iPos.w;
        // Giro relativo: +iLoc.z vira à direita, como o rumo da pista.
        vec3 q = vec3(p.x * cr - p.z * sr, p.y, -p.x * sr - p.z * cr);
        vN = vec3(normal.x * cr - normal.z * sr, normal.y, -normal.x * sr - normal.z * cr);
        float c = cos(iPos.z), s = sin(iPos.z);
        vW = vec3(iPos.x + c * q.x + s * q.z, q.y, iPos.y + s * q.x - c * q.z);
        vVr = mat3(c, 0., s, 0., 1., 0., s, 0., -c) * (uCam - vW);
        vQ = vec3(iLoc.x + q.x, q.y, iLoc.y + q.z);
        vDis = int(iLoc.w + .5);
        vFin = vec4(finish, tone.a, fract(iLoc.y * .137));
        vPaint = mix(vec3(1.), iPaint, kind.y);
        vLit = iLit;
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}
`;

const OBJECT_FRAG = /* glsl */ `
${COMMON}
${REFLECT}
varying vec3 vW, vQ, vN, vVr, vCol, vPaint;
varying vec4 vFin;
flat varying int vDis, vKind;
#if defined(MOTO)
    uniform vec4 uLit;
    uniform float uGhost;
    #define LIT uLit
#elif defined(BLOCO)
    #define LIT vec4(0., 0., 0., 1.)
#else
    varying vec4 vLit;
    #define LIT vLit
#endif
void main() {
    if (uMirror > .5 && vW.y < .01) discard;
    vec3 n = normalize(vN);
    float dist = length(vVr);
    #if defined(MOTO)
        if (uGhost > 0. && fract(gl_FragCoord.x * .5 + floor(gl_FragCoord.y) * .25) < uGhost) discard;
    #endif
    vec3 base = vCol * vPaint;
    float rug = vFin.x, metal = vFin.y, ao = vFin.z;
    vec3 E = lampLight(vQ, n, vDis) + headlight(vQ, n) + uAmb[vDis] * (.55 + .45 * n.y) * .60;
    // Rebatida dos letreiros: cada fachada tinge o lado que olha para ela.
    float seg = floor(vQ.z / 9.);
    vec3 side = mix(uNeonA[vDis], uNeonB[vDis], step(.5, h11(seg + (n.x > 0. ? 71. : 3.))));
    if (vDis != 1) E += side * abs(n.x) * .13 * exp(-max(vQ.y - 3., 0.) * .12);
    vec3 col = base * (1. - metal) * E * ao;
    #if !defined(BLOCO) || defined(BRILHO)
    if (dist < 90.) {
        vec3 vr = normalize(vVr);
        float nv = max(dot(n, vr), .02);
        vec3 r = reflect(-vr, n);
        vec3 f0 = mix(vec3(.045), base, metal);
        vec3 F = f0 + (max(vec3(1. - rug), f0) - f0) * graze(nv);
        col += (corridor(vQ, r, rug, vDis) * mix(1., .55, rug) + lampSpec(vQ, n, vr, max(rug, .16), vDis)) * F * mix(ao, 1., .25);
    }
    #endif
    vec4 lit = LIT;
    float seta = step(.5, fract(uTime * 1.5));
    vec3 em = vec3(0.);
    if (vKind == 1) em = base * mix(.25, 9., lit.w);
    else if (vKind == 2) em = vec3(1., .035, .025) * mix(1.5, 8.5, lit.x);
    else if (vKind == 3) em = uAccent * vCol * 2.6;
    else if (vKind == 4) em = base * lit.y * seta * 7.;
    else if (vKind == 5) em = base * lit.z * seta * 7.;
    else if (vKind == 6) em = base * 1.15;
    else if (vKind == 7) em = base * .35;
    else if (vKind == 8) em = base * 7. * (vDis == 2 ? .42 : 1.);
    col += em;
    gl_FragColor = vec4(fogged(col, vW), 1.);
}
`;

/** variant: 'BLOCO' (peças dobradas com o quarteirão), 'MOTO' ou 'INST' (carros e mobiliário). */
export function objectMaterial(variant, uniforms = {}, defines = {}) {
    return new THREE.ShaderMaterial({
        uniforms: { ...shared, ...uniforms },
        defines: { [variant]: 1, ...defines },
        vertexShader: OBJECT_VERT,
        fragmentShader: OBJECT_FRAG
    });
}

/** Troca os nomes dos atributos do GLB pelos que os shaders esperam. */
export function adoptGeometry(mesh) {
    const g = mesh.geometry;
    const out = new THREE.BufferGeometry();
    out.setIndex(g.index);
    mesh.updateMatrix();
    // A posição quantizada volta a metros aqui: o shader não conhece a matriz do nó.
    const src = g.attributes.position;
    const pos = new Float32Array(src.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < src.count; i++) {
        v.fromBufferAttribute(src, i).applyMatrix4(mesh.matrix);
        pos.set([v.x, v.y, v.z], i * 3);
    }
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', g.attributes.normal);
    out.setAttribute('tone', g.attributes.color);
    out.setAttribute('finish', g.attributes.uv);
    out.setAttribute('kind', g.attributes.uv1);
    return out;
}
