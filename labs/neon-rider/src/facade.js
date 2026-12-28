/**
 * Material das construções. Uma malha só por quarteirão: o estilo vem em cada vértice.
 *
 * A parede é medida em metros (wuv), então janela, porta e andar têm o mesmo tamanho em qualquer
 * prédio. Os cômodos acesos não têm geometria: o raio de visão entra pelo vidro e é cortado com
 * as seis faces de uma sala em coordenadas da fachada (interior mapping):
 *   t = min(t_parede, t_teto, t_fundo)      ponto = vidro − v · t
 * O vão da janela usa a mesma ideia com 22 cm de profundidade, o que dá a sombra do batente.
 */

import * as THREE from 'three';
import { BEND, COMMON, REFLECT, shared } from './glsl.js?v=30';

export const STYLE = {
    LISO: 0, JANELA: 1, FAIXA: 2, VIDRO: 3, VITRINE: 4, PORTA: 5,
    GARAGEM: 6, AZULEJO: 7, BRISE: 8, EMPENA: 9, LETREIRO: 10
};

const VERT = /* glsl */ `
${COMMON}
${BEND}
attribute vec2 wuv;     // metros ao longo da parede e acima da base (ou uv do atlas)
attribute vec4 wst;     // célula (m), estilo e semente
attribute vec4 tint;    // cor sRGB e padrão do revestimento
varying vec3 vW, vQ, vVr, vN, vT, vTint;
varying vec2 vUv;
flat varying vec4 vSt;
flat varying int vDis, vStyle;
flat varying float vPat;
void main() {
    bendAt(position);
    vW = bendP;
    vN = toRoad(normal);
    vT = toRoad(vec3(normal.z, 0., -normal.x));
    vec3 e = uCam - vW;
    vVr = vec3(dot(e.xz, bendR), e.y, dot(e.xz, bendF));
    vQ = vec3(bendLat, position.y, bendS + iCur.z);
    vUv = wuv;
    vStyle = int(wst.z + .5);
    vSt = vec4(wst.xy, wst.z, fract(wst.w + iCur.w));
    vTint = tint.rgb * tint.rgb * (tint.rgb * .305306011 + .682171111) + tint.rgb * .012522878;
    vPat = tint.a;
    vDis = int(iDis + .5);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}
`;

const FRAG = /* glsl */ `
${COMMON}
${REFLECT}
uniform sampler2D uSigns;
varying vec3 vW, vQ, vVr, vN, vT, vTint;
varying vec2 vUv;
flat varying vec4 vSt;
flat varying int vDis, vStyle;
flat varying float vPat;

// Retângulo com borda filtrada pelo tamanho do pixel.
float rect(vec2 p, vec2 lo, vec2 hi, vec2 w) {
    vec2 a = smoothstep(lo - w, lo + w, p) * (1. - smoothstep(hi - w, hi + w, p));
    return a.x * a.y;
}
float line(float d, float half_, float w) { return 1. - smoothstep(half_ - w, half_ + w, abs(d)); }

vec3 lampTone(float r) {
    return r < .52 ? vec3(1., .70, .36) : r < .74 ? vec3(1., .82, .58) : r < .90 ? vec3(.72, .88, 1.) : mix(uNeonA[vDis], uNeonB[vDis], step(.95, r));
}

/** p: ponto no vidro (m) · v: direção até a câmera na base da fachada · c: sala · D: fundo. */
vec3 room(vec2 p, vec3 v, vec2 c, float D, vec3 r, vec3 lamp, float goods) {
    vec3 d = vec3(-v.xy, max(v.z, .06));
    float tx = (d.x > 0. ? c.x - p.x : p.x) / max(abs(d.x), 1e-3);
    float ty = (d.y > 0. ? c.y - p.y : p.y) / max(abs(d.y), 1e-3);
    float tz = D / d.z;
    float t = min(tx, min(ty, tz));
    vec3 h = vec3(p, 0.) + d * t;
    vec3 paint = mix(vec3(.62, .52, .38), mix(vec3(.40, .50, .52), vec3(.60, .36, .32), step(.6, r.z)), r.y);
    vec3 k, glow = vec3(0.);
    // Lojas: 0 mercado, 1 lanchonete, 2 fliperama, 3 discos e cartazes.
    float shop = goods > .5 ? floor(r.z * 3.999) : -1.;
    if (shop == 1.) paint = mix(vec3(.34, .56, .50), vec3(.70, .30, .24), step(.5, r.y));
    if (shop == 2.) { paint = vec3(.10, .07, .16); lamp *= .30; }
    if (shop == 3.) paint = vec3(.52, .46, .56);
    if (t == tz) {
        k = paint;
        if (shop == 1.) {
            // Azulejo até meia altura, garrafas contra a luz e cardápio.
            vec2 q = fract(h.xy / .22);
            k = mix(paint, vec3(.80, .74, .62) * (1. - .3 * step(.9, max(q.x, q.y))), step(h.y, 1.25));
            vec3 b = h33(vec3(floor(h.x * 9.), floor(h.y * 2.6), r.x * 53.));
            float shelf = step(1.5, h.y) * step(h.y, 2.65);
            float neck = abs(fract(h.x * 9.) - .5) * 2.;
            float bottle = step(neck, .62 - .34 * smoothstep(.45, .7, fract(h.y * 2.6))) * step(fract(h.y * 2.6), .55 + .35 * b.y);
            k = mix(k, vec3(.95, .80, .52), shelf * .55);
            k = mix(k, mix(vec3(.10, .42, .20), mix(vec3(.62, .20, .06), vec3(.75, .62, .40), step(.6, b.x)), step(.34, b.x)), shelf * bottle);
        } else if (shop == 2.) {
            // Gabinetes lado a lado, cada um com a sua tela.
            vec2 q = vec2(fract(h.x / .92) * .92, h.y);
            vec3 b = h33(vec3(floor(h.x / .92), r.x * 37., 4.));
            k = mix(paint, vec3(.05, .04, .08) + b * b * .20, rect(q, vec2(.08, 0.), vec2(.84, 1.85), vec2(.012)));
            vec3 tone = mix(vec3(.10, .85, 1.), mix(vec3(1., .22, .55), vec3(1., .78, .15), step(.66, b.x)), step(.33, b.x));
            float blink = .75 + .25 * sin(uTime * (3. + b.y * 6.) + b.z * 40.) * step(.4, h11(floor(h.y * 26.) + floor(uTime * 4.) + b.x * 9.));
            glow = tone * (rect(q, vec2(.18, 1.02), vec2(.74, 1.42), vec2(.012)) * 1.5 * blink + rect(q, vec2(.14, 1.60), vec2(.78, 1.78), vec2(.012)) * .9);
        } else if (shop == 3.) {
            vec2 q = fract(vec2(h.x / .72, (h.y - .95) / .82));
            vec3 b = h33(vec3(floor(h.x / .72), floor((h.y - .95) / .82), r.x * 71.));
            float art = rect(q, vec2(.10, .10), vec2(.90, .90), vec2(.02)) * step(.95, h.y) * step(h.y, 2.55);
            vec3 ink = mix(mix(vec3(.85, .22, .30), vec3(.95, .70, .20), step(.5, b.x)), vec3(.12, .40, .62), step(.7, b.y));
            k = mix(paint, mix(ink, vec3(.93, .88, .78), step(length(q - vec2(.5, .55 + .1 * b.z)), .16 + .12 * b.z)), art);
            k = mix(k, vec3(.30, .18, .12) * (.8 + .4 * step(.5, fract(h.x * 5.))), step(h.y, .85));
        } else if (goods > .5) {
            // Prateleiras: caixas coloridas em quatro alturas.
            vec2 q = vec2(h.x * 5.6 + floor(h.y * 2.1) * .37, h.y * 2.1);
            vec3 b = h33(vec3(floor(q), r.x * 91.));
            vec2 f = fract(q);
            float box = step(.10, f.x) * step(f.x, .92) * step(.10, f.y) * step(f.y, .35 + b.z * .5) * step(h.y, 2.5);
            vec3 brand = h33(vec3(floor(h.x * .8), floor(h.y * 2.1), r.x * 19.));
            vec3 pack = mix(mix(vec3(.70, .13, .10), vec3(.88, .60, .14), step(.4, brand.x)), mix(vec3(.12, .38, .52), vec3(.20, .46, .24), step(.5, brand.y)), step(.45, brand.z));
            pack = mix(pack, vec3(.80, .74, .62), step(.72, b.x));
            k = mix(k * .30, pack * (.45 + .75 * b.y), box);
        } else {
            float pic = rect(h.xy, vec2(c.x * (.18 + r.z * .3), 1.35), vec2(c.x * (.18 + r.z * .3) + .75, 1.95), vec2(.01));
            k = mix(k, vec3(.16, .13, .12) + r * .18, pic);
            float sofa = step(h.y, .55 + .35 * step(.5, fract(h.x * .31 + r.x)));
            k = mix(k, vec3(.12, .07, .05) * (1. + r.y * 2.), sofa);
        }
    } else if (t == ty) k = d.y > 0. ? vec3(.68) : vec3(.20, .13, .08);
    else {
        k = paint * .82;
        if (shop == 0.) {
            vec3 b = h33(vec3(floor(vec2(h.z * 4., h.y * 2.1)), r.y * 57.));
            k = mix(k * .4, mix(vec3(.60, .48, .32), vec3(.30, .20, .24), b.x) * (.5 + .7 * b.y), step(.22, fract(h.y * 2.1)) * step(h.y, 2.4));
        }
    }
    vec3 L = vec3(c.x * .5, c.y - .45, D * .45);
    vec3 e = L - h;
    vec3 o = k * lamp * (1.9 / (1. + dot(e, e) * .32) + .10) + glow;
    // Globo da luminária.
    vec3 m = L - vec3(p, 0.);
    float along = clamp(dot(m, d) / dot(d, d), 0., t);
    float miss = length(m - d * along);
    o += lamp * (smoothstep(.17, .10, miss) * 3. + .05 / (.12 + miss * miss));
    if (goods > .5) {
        // Balcão atravessado no meio da loja.
        float tb = D * .52 / d.z;
        vec3 b = vec3(p, 0.) + d * tb;
        if (tb < t && b.y < 1.02 && b.y > 0. && fract(b.x / c.x + r.y) > .28 && shop != 2.) o = lamp * mix(vec3(.34, .22, .14), vec3(.5), step(.92, b.y)) * .55;
    }
    return o;
}

void main() {
    if (uMirror > .5 && vW.y < .01) discard;
    vec3 n = normalize(vN), T = normalize(vT + 1e-5);
    float dist = length(vVr);
    vec3 vr = vVr / dist;
    vec3 v = vec3(dot(vr, T), vr.y, max(dot(vr, n), .02));
    vec2 uv = vUv, dx = dFdx(vUv), dy = dFdy(vUv);
    vec2 fw = max(abs(dx) + abs(dy), 1e-4);
    float seed = vSt.w;
    vec4 g0 = texture2D(uNoise, uv * .043 + seed * 7.);
    vec4 g1 = texture2D(uNoise, uv * .37 + seed * 3.);
    float streak = texture2D(uNoise, vec2(uv.x * .21 + seed, uv.y * .011)).a;
    vec3 col;

    if (vStyle == 10) {
        vec3 t = textureGrad(uSigns, uv, dx, dy).rgb;
        float on = vSt.y > .86 ? step(.16, h11(floor(uTime * 13.) + floor(seed * 97.))) * .7 + .3 : 1.;
        col = t * vSt.x * on;
        gl_FragColor = vec4(fogged(col, vW), 1.);
        return;
    }

    vec3 E = lampLight(vQ, n, vDis) + headlight(vQ, n) + uAmb[vDis] * (.60 + .40 * n.y) * .80;
    float spill = h11(floor(vQ.z / 11.) + (vQ.x > 0. ? 9. : 57.));
    vec3 neon = mix(uNeonA[vDis], uNeonB[vDis], step(.5, spill));
    if (vDis != 1) E += neon * .20 * exp(-abs(vQ.y - 5.) * .095) * (.35 + .65 * abs(n.x));
    vec3 base = vTint;

    if (vStyle == 0) {
        col = base * E * .92 + base * vSt.x;
        if (vSt.x < .01 && dist < 70.) {
            vec3 r = reflect(-vr, n);
            col += corridor(vQ, r, .55, vDis) * (.03 + .30 * graze(v.z)) * vSt.y;
        }
        gl_FragColor = vec4(fogged(col, vW), 1.);
        return;
    }

    // ---- revestimento ----
    float dirt = smoothstep(.45, .85, streak) * .34 + (g0.b - .5) * .5;
    base *= 1. - dirt * .75;
    base *= .88 + .24 * g1.g;
    if (vPat > .8) {          // granito em placas
        vec2 j = abs(fract(uv / vec2(1.25, .9)) - .5);
        base *= 1. - .45 * max(line(j.x - .5, .008, fw.x), line(j.y - .5, .011, fw.y)) * smoothstep(.5, .05, fw.y);
        base *= .75 + .5 * g1.r;
    } else if (vPat > .5) {   // tijolo aparente
        vec2 b = uv / vec2(.24, .075);
        b.x += .5 * mod(floor(b.y), 2.);
        vec2 j = abs(fract(b) - .5);
        float lod = smoothstep(.7, .1, max(fw.x / .24, fw.y / .075));
        base *= mix(1., (.72 + .5 * h31(vec3(floor(b), seed))) * (1. - .5 * max(step(.46, j.x), step(.40, j.y))), lod);
    } else if (vPat > .2) {   // pastilha
        vec2 j = abs(fract(uv / .105) - .5);
        float lod = smoothstep(.6, .1, fw.x / .105);
        base *= mix(1., (.86 + .28 * h31(vec3(floor(uv / .105), seed))) * (1. - .35 * step(.43, max(j.x, j.y))), lod);
    }
    base *= mix(.62, 1., smoothstep(0., 1.6, vQ.y));
    vec3 wall = base * E;

    vec2 c = vSt.xy;
    vec2 id = floor(uv / c), f = uv - id * c;
    // Longe, a célula cabe em poucos pixels: a máscara cede para a média.
    float far = smoothstep(.22, .75, max(fw.x / c.x, fw.y / c.y));
    vec3 r = h33(vec3(id, seed * 311.));
    float tower = h11(seed * 53.);
    vec2 slope = v.xy / v.z;

    if (vStyle == 9) {
        // Empena: marca de laje a cada andar e prumadas de basculantes de banheiro.
        vec2 q = vec2(mod(uv.x, 7.), mod(uv.y, 3.1)), cell = vec2(floor(uv.x / 7.), floor(uv.y / 3.1));
        float lod = smoothstep(.5, .06, fw.y);
        col = wall * (1. - .30 * line(q.y - .06, .06, fw.y) * lod);
        vec3 b = h33(vec3(cell, seed * 211.));
        float has = step(.35, h11(cell.x * 5.3 + seed * 91.)) * step(4., uv.y);
        vec2 at = vec2(2.6, 1.5);
        float hole = rect(q, at, at + vec2(1.15, .80), fw) * has;
        float slat = line(fract((q.y - at.y) / .27) - .5, .40, fw.y / .27);
        vec3 pane = mix(vec3(.012, .014, .020), lampTone(b.y) * .55 * (.6 + .4 * b.z), step(b.x, .34)) * mix(1., .35 + .65 * slat, lod);
        col = mix(col, pane + corridor(vQ, reflect(-vr, n), .35, vDis) * .05, hole);
        col *= 1. - .30 * rect(q, vec2(at.x, -1.), vec2(at.x + 1.15, at.y), fw * 4.) * has * streak;
    }
    else if (vStyle == 5) {
        // Porta de enrolar.
        float rib = sin(uv.y * 72.) * smoothstep(.09, .02, fw.y);
        vec3 metal = mix(vec3(.20, .21, .24), base * 1.4, step(.45, tower)) * (.80 + .22 * rib) * (1. - dirt * .8);
        float open = rect(f, vec2(.16, 0.), vec2(c.x - .16, c.y - .30), fw);
        col = mix(wall, metal * E, open);
        col *= 1. - .6 * line(f.y - .03, .03, fw.y) * open;
    } else if (vStyle == 7) {
        // Túnel: azulejo creme, faixa âmbar e rodapé de fuligem.
        vec2 j = abs(fract(uv / vec2(.30, .15)) - .5);
        float lod = smoothstep(.7, .1, fw.x / .30);
        vec3 tile = mix(vec3(.58, .49, .34), vec3(.44, .23, .07), smoothstep(1.55 - fw.y, 1.55, uv.y) - smoothstep(1.95, 1.95 + fw.y, uv.y));
        tile *= mix(1., (.90 + .20 * h31(vec3(floor(uv / vec2(.30, .15)), 3.))) * (1. - .28 * step(.455, max(j.x, j.y))), lod);
        tile *= (1. - .55 * smoothstep(1.4, .1, uv.y)) * (1. - dirt * .5);
        col = tile * E;
        vec3 rr = reflect(-vr, normalize(n + vec3(0., (g1.r - .5) * .05, (g1.g - .5) * .05)));
        col += lampSpec(vQ, n, vr, .34, vDis) * .10 + corridor(vQ, rr, .30, vDis) * (.05 + .55 * graze(v.z));
    } else if (vStyle == 6) {
        // Edifício-garagem: laje, vão escuro e tubos fluorescentes lá dentro.
        float gap = rect(f, vec2(-1., 1.05), vec2(c.x + 1., c.y - .32), fw);
        vec2 p = f - slope * .3;
        vec3 d = vec3(-v.xy, v.z);
        float ty = (d.y > 0. ? c.y - .3 - p.y : p.y) / max(abs(d.y), 1e-3);
        float tz = 11. / d.z;
        vec3 h = vec3(uv.x - slope.x * .3, p.y, 0.) + d * min(ty, tz);
        float tube = step(.72, fract(h.z * .30)) * line(fract(h.x / 6.) - .5, .16, .02) * step(ty, tz) * step(0., d.y);
        vec3 inside = vec3(.62, .95, .84) * (.035 + tube * 2.4 + .10 * exp(-h.z * .15));
        vec2 cp = vec2(h.x / 2.6, h.y);
        float car = step(tz, ty) * smoothstep(1.35, 1.25, h.y + .9 * pow(abs(fract(cp.x) - .5) * 2., 3.));
        inside = mix(inside, h33(vec3(floor(cp.x), id.y, 7.)) * .045, car);
        col = mix(wall, mix(inside, vec3(.05, .07, .065), far), gap);
    } else if (vStyle == 8) {
        // Brise horizontal: lâminas claras e frestas com luz.
        float per = .62;
        float y = fract(uv.y / per);
        float blade = smoothstep(.0, fw.y / per, y) * (1. - smoothstep(.52, .52 + fw.y / per, y));
        float shade = mix(.35, 1.15, smoothstep(.0, .52, y));
        float lodb = smoothstep(.8, .25, fw.y / per);
        float lit = step(.62, r.x);
        vec3 gap = lampTone(r.y) * lit * .55 + vec3(.008);
        vec3 fine = mix(gap, wall * shade * 1.15, blade);
        col = mix(mix(gap, wall, .62), fine, lodb);
        col = mix(col, wall * 1.1, line(f.x, .10, fw.x) + line(c.x - f.x, .10, fw.x));
    } else {
        // ---- janelas, faixas, pele de vidro e vitrines ----
        vec2 lo, hi;
        float deep = .22, D = 4.2, goods = 0., gain = 1.;
        vec2 bars = vec2(1., 0.);
        float frame = .045;
        vec3 metal = tower < .5 ? vec3(.05, .05, .055) : vec3(.40, .39, .37);
        if (vStyle == 1) {
            float w = c.x * mix(.44, .74, h11(seed * 17.3));
            lo = vec2((c.x - w) * .5, c.y * .30);
            hi = vec2((c.x + w) * .5, c.y * mix(.76, .86, tower));
            bars = vec2(w > 1.5 ? 2. : 1., step(.6, tower));
        } else if (vStyle == 2) {
            lo = vec2(-1., c.y * .30);
            hi = vec2(c.x + 1., c.y * .80);
            deep = .16;
            D = 7.;
        } else if (vStyle == 3) {
            lo = vec2(-1., c.y * .13);
            hi = vec2(c.x + 1., c.y * .985);
            deep = .05;
            D = 8.;
        } else {
            lo = vec2(.18, .34);
            hi = vec2(c.x - .18, c.y - .30);
            deep = .12;
            D = 5.5;
            goods = 1.;
            bars = vec2(max(1., floor(c.x / 1.7)), 0.);
            frame = .035;
        }
        vec2 g = f - slope * deep;
        float hole = rect(f, lo, hi, fw * .7);
        float glass = rect(g, lo, hi, fw * .7);
        // Montantes e travessas.
        float bar = 0.;
        vec2 span = hi - lo;
        if (vStyle == 2 || vStyle == 3) {
            bar = max(line(g.x, frame, fw.x), line(g.x - c.x, frame, fw.x));
            if (vStyle == 3) bar = max(bar, line(g.y - c.y * .36, frame * .7, fw.y));
        } else {
            vec2 q = (g - lo) / span;
            float bx = fract(q.x * bars.x + .5) - .5;
            bar = line(bx * span.x / bars.x, frame, fw.x);
            if (bars.y > .5) bar = max(bar, line(q.y - .68, frame / span.y, fw.y / span.y));
            bar = max(bar, max(line(q.y, frame / span.y, fw.y / span.y), line(q.y - 1., frame / span.y, fw.y / span.y)));
        }

        // Quem está acordado: apartamento é sorteio por janela, escritório é por andar.
        float prob = vStyle == 1 ? mix(.20, .46, h11(seed * 29.)) : vStyle == 4 ? .86 : .30;
        float on = step(r.x, prob);
        if (vStyle == 2 || vStyle == 3) {
            float floorOn = step(h11(id.y * 7.7 + seed * 130.), .36);
            on = max(floorOn * step(.14, r.x), step(r.x, .07));
        }
        vec3 lamp = lampTone(vStyle == 1 ? r.y : vStyle == 4 ? h11(id.x * 3.1 + seed * 71.) : .60 + .32 * h11(seed * 41.));
        gain = vStyle == 4 ? 1.35 : mix(.45, 1.05, r.z);
        vec3 mean = lamp * gain * (vStyle == 4 ? .52 : .40);
        vec3 inner = mean;
        // No perfil leve só as vitrines têm interior.
        if ((ROOMS == 1 || goods > .5) && uMirror < .5 && far < .9 && dist < 130.) {
            vec3 m = room(clamp(g, vec2(.02), c - .02), v, c, D, r, lamp, goods) * gain;
            inner = mix(m, mean, max(far, smoothstep(70., 130., dist)));
        }
        // Cortina de pano ou persiana, translúcida contra a luz do cômodo.
        if (vStyle == 1) {
            vec3 k = h33(vec3(id.yx, seed * 77.));
            float q = (g.x - lo.x) / span.x;
            float cloth = k.x < .55 ? max(step(q, k.y * .55), step(1. - k.z * .55, q)) : step(1. - k.y * .8, (g.y - lo.y) / span.y);
            float fold = .72 + .28 * sin((k.x < .55 ? g.x : g.y * 2.2) * 46.) * smoothstep(.06, .015, fw.x);
            inner = mix(inner, lamp * gain * mix(vec3(.50, .40, .30), vec3(.52, .20, .16), step(.7, k.z)) * fold, cloth * .92 * (1. - far));
            // Televisão ligada no escuro.
            if (on < .5 && r.z > .93) { on = 1.; inner = vec3(.18, .34, .75) * (.35 + .35 * h11(floor(uTime * 5.) + r.x * 40.)); }
        }
        vec3 light = inner * on + base * .010 + uAmb[vDis] * .012;

        // O vidro reflete o outro lado da rua.
        vec3 gn = normalize(n + T * (h31(vec3(id, 5.)) - .5) * .035 + vec3(0., (h31(vec3(id, 9.)) - .5) * .03, 0.));
        vec3 rr = reflect(-vr, gn);
        float fres = .045 + .85 * graze(dot(gn, vr));
        if (vStyle == 3) fres = .16 + .80 * graze(dot(gn, vr));
        light += corridor(vQ, rr, vStyle == 3 ? .20 : .28, vDis) * fres;
        vec3 pane = mix(light, metal * E * .9, bar * (1. - far));
        // Batente: a lateral do vão recebe menos luz que a fachada; o peitoril, mais.
        vec3 jamb = wall * mix(.38, .85, step(lo.y, g.y) * step(g.y, lo.y + .01) + step(g.y, lo.y));
        vec3 open = mix(jamb, pane, glass);
        float avg = clamp(span.x, 0., c.x) / c.x * span.y / c.y;
        col = mix(mix(wall, open, hole), mix(wall, light, min(avg, 1.)), far * .85);
        if (vStyle == 1) {
            // Peitoril saliente e escorrido de chuva.
            float sill = rect(f, vec2(lo.x - .10, lo.y - .10), vec2(hi.x + .10, lo.y), fw);
            col = mix(col, wall * 1.35, sill * (1. - far));
            col *= 1. - .28 * rect(f, vec2(lo.x, -1.), vec2(hi.x, lo.y - .12), fw * 3.) * streak;
        }
        if (vStyle == 2) col *= 1. - .35 * rect(f, vec2(-1., lo.y - .28), vec2(c.x + 1., lo.y), fw * 2.) * (1. - far);
        if (vStyle == 3) col = mix(col, wall * .55, rect(f, vec2(-1.), vec2(c.x + 1., lo.y), fw) * .5);
    }
    gl_FragColor = vec4(fogged(col, vW), 1.);
}
`;

export function facadeMaterial(signs, rooms) {
    return new THREE.ShaderMaterial({
        uniforms: { ...shared, uSigns: { value: signs } },
        defines: { ROOMS: rooms ? 1 : 0 },
        vertexShader: VERT,
        fragmentShader: FRAG
    });
}

/** Halo dos letreiros: um gradiente somado sobre a parede, no lugar de uma luz por placa. */
export function glowMaterial() {
    return new THREE.ShaderMaterial({
        uniforms: { ...shared },
        vertexShader: /* glsl */ `
${COMMON}
${BEND}
attribute vec2 wuv;
attribute vec4 tint;
varying vec3 vW, vTint;
varying vec2 vUv;
void main() {
    bendAt(position);
    vW = bendP;
    vUv = wuv;
    vTint = tint.rgb * tint.rgb * tint.a;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`,
        fragmentShader: /* glsl */ `
${COMMON}
varying vec3 vW, vTint;
varying vec2 vUv;
void main() {
    if (uMirror > .5 && vW.y < .01) discard;
    float d = length(vUv);
    float k = exp(-d * d * 3.6) * smoothstep(1., .7, d);
    float fog = exp(-pow(length(vW - uCam) * uFogD, 1.4));
    gl_FragColor = vec4(vTint * k * fog, 1.);
}`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
}
