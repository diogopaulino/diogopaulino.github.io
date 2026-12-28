/**
 * Asfalto, calçada e o espelho d'água.
 *
 * O reflexo é a cidade desenhada de novo por uma câmera espelhada no plano y = 0 (não é uma
 * textura inventada): por isso letreiro, farol e janela aparecem no lugar certo do chão.
 *   câmera' = (x, −y, z) com a base (−M·direita, M·cima, M·trás)
 * Essa base continua sendo uma rotação, então as faces não se invertem; em troca a imagem sai
 * trocada na horizontal e é lida em (1 − u, v). A rugosidade vira um borrão vertical, mais longo
 * no asfalto e curto na poça, com peso de Fresnel (Schlick, F0 = 0,02).
 */

import * as THREE from 'three';
import { ROAD } from './config.js?v=30';
import { BEND, COMMON, REFLECT, shared } from './glsl.js?v=30';

const L = ROAD.block, H = ROAD.half, W = ROAD.wall, GAP = ROAD.gap;
export const CURB = 0.15;

function blockGeometry() {
    const pos = [], nor = [], idx = [];
    const strip = (pts, s0, s1, n) => {
        for (let j = 0; j < pts.length - 1; j++) {
            const [x0, y0] = pts[j], [x1, y1] = pts[j + 1];
            const len = Math.hypot(x1 - x0, y1 - y0) || 1;
            const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
            for (let i = 0; i < n; i++) {
                const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, k = pos.length / 3;
                pos.push(x0, y0, -a, x1, y1, -a, x1, y1, -b, x0, y0, -b);
                for (let q = 0; q < 4; q++) nor.push(nx, ny, 0);
                idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
            }
        }
    };
    const cap = (x0, x1, s, dir) => {
        const k = pos.length / 3, a = dir < 0 ? x0 : x1, b = dir < 0 ? x1 : x0;
        pos.push(a, 0, -s, b, 0, -s, b, CURB, -s, a, CURB, -s);
        for (let q = 0; q < 4; q++) nor.push(0, 0, -dir);
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    strip([[-H, 0], [0, 0], [H, 0]], 0, L, 12);
    for (const side of [-1, 1]) {
        const walk = side > 0 ? [[H, 0], [H, CURB], [W + 3, CURB]] : [[-W - 3, CURB], [-H, CURB], [-H, 0]];
        strip(walk, GAP, L - GAP, 10);
        // Transversal: asfalto que segue até o fim da rua lateral.
        const cross = side > 0 ? [[H, 0], [W, 0], [82, 0]] : [[-82, 0], [-W, 0], [-H, 0]];
        strip(cross, 0, GAP, 1);
        strip(cross, L - GAP, L, 1);
        const [a, b] = side > 0 ? [H, W + 3] : [-W - 3, -H];
        cap(a, b, GAP, -1);
        cap(a, b, L - GAP, 1);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
}

const VERT = /* glsl */ `
${COMMON}
${BEND}
varying vec3 vW, vQ, vVr, vN;
varying float vU;
flat varying int vDis;
void main() {
    bendAt(position);
    vW = bendP;
    vN = toRoad(normal);
    vec3 e = uCam - vW;
    vVr = vec3(dot(e.xz, bendR), e.y, dot(e.xz, bendF));
    vQ = vec3(bendLat, position.y, bendS + iCur.z);
    vU = bendS;
    vDis = int(iDis + .5);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

const FRAG = /* glsl */ `
${COMMON}
${REFLECT}
uniform sampler2D uMirrorMap;
uniform vec2 uRes;
uniform float uWet, uGoal;
varying vec3 vW, vQ, vVr, vN;
varying float vU;
flat varying int vDis;

float aa(float d, float w) { return clamp(.5 - d / max(w, 1e-4), 0., 1.); }

vec3 mirrorAt(vec2 uv, float spread, float lod) {
    // Borrão vertical: gotas e grãos espalham a luz na direção de quem olha.
    vec3 sum = vec3(0.);
    float total = 0.;
    float j = h31(vec3(gl_FragCoord.xy, 1.)) - .5;
    for (int i = 0; i < TAPS; i++) {
        float t = (float(i) + .5 + j * .9) / float(TAPS) * 2. - 1.;
        float w = exp(-t * t * 2.2);
        sum += min(textureLod(uMirrorMap, clamp(uv + vec2(0., t * spread), .002, .998), lod).rgb, vec3(9.)) * w;
        total += w;
    }
    return sum / total;
}

void main() {
    float x = vQ.x, s = vQ.z, ax = abs(x);
    if (vDis == 3 && ax > 9.5) discard;
    if (vDis == 1 && ax > 9.05) discard;
    float dist = length(vVr);
    vec3 v = vVr / dist;
    vec3 n = normalize(vN);
    vec2 p = vec2(x, s);
    vec2 fw = fwidth(p);
    float px = max(fw.x, fw.y * .35);
    vec4 g0 = texture2D(uNoise, p * vec2(.021, .013));
    vec4 g1 = texture2D(uNoise, p * vec2(.31, .23));
    vec4 g2 = texture2D(uNoise, p * 2.1);
    bool walk = vW.y > .02;
    bool curb = n.y < .5;
    bool gap = vDis != 1 && vDis != 3 && (vU < 7. || vU > 113.);
    vec3 base;
    float rug, puddle = 0.;

    if (walk || curb) {
        if (curb) base = mix(vec3(.30, .29, .28), vec3(.42, .34, .10), 0.) * (.75 + .5 * g1.g);
        else if (vDis == 1 || vDis == 3) base = vec3(.20, .19, .18) * (.7 + .6 * g1.g);
        else {
            // Calçada portuguesa: ondas em pedra preta e branca, com rejunte.
            float edge = smoothstep(8.0, 8.1, ax);
            float wave = sin(s * 1.9 + sin(ax * 3.1) * 1.25);
            float dark = smoothstep(-.12, .12, wave);
            vec2 cell = p / .085;
            float stone = h31(vec3(floor(cell), 2.));
            vec2 jn = abs(fract(cell) - .5);
            float lod = smoothstep(.7, .15, px / .085);
            base = mix(vec3(.36, .34, .31), vec3(.11, .11, .115), dark);
            base *= mix(1., (.8 + .4 * stone) * (1. - .45 * step(.42, max(jn.x, jn.y))), lod);
            base = mix(vec3(.27, .26, .25), base, edge) * (.72 + .5 * g0.b);
        }
        rug = .42 - .16 * g1.b;
        puddle = smoothstep(.60, .72, g0.g) * (curb ? 0. : .7);
    } else {
        float grain = g2.r * .55 + g1.r * .45;
        base = vec3(.040, .040, .044) * (.55 + .9 * grain) * (.8 + .5 * g0.b);
        // Trilha dos pneus, mais lisa e escura, em cada faixa.
        float lane = abs(mod(ax, 3.5) - 1.75);
        float track = exp(-pow((lane - .78) * 3.2, 2.));
        base *= 1. - .22 * track;
        // Remendos de asfalto.
        vec2 pc = vec2(floor(x / 3.5), floor(s / 23.));
        float ph = h31(vec3(pc, 4.));
        vec2 pf = vec2(fract(x / 3.5) * 3.5, fract(s / 23.) * 23.);
        float patch_ = step(.72, ph) * step(.5, pf.x) * step(pf.x, 3.) * step(4., pf.y) * step(pf.y, 7. + ph * 6.);
        base *= 1. - .30 * patch_;
        // Tampa de ferro.
        float mh = length(vec2(pf.x - 1.2, pf.y - 15.)) - .33;
        float lid = step(ph, .16) * aa(mh, px);
        base = mix(base, vec3(.05) * (.7 + .6 * step(.5, fract((pf.x + pf.y) * 9.))), lid);

        // ---- pintura da pista ----
        float wear = .55 + .45 * smoothstep(.30, .62, g1.g + g2.g * .25);
        float white = 0., yellow = 0.;
        if (!gap || vDis == 1 || vDis == 3) {
            float dash = aa(abs(mod(s, 12.) - 2.) - 2., fw.y);
            white = max(aa(abs(ax - 3.5) - .07, px) * dash, aa(abs(ax - 7.05) - .07, px));
            yellow = aa(abs(ax - .16) - .065, px);
        }
        if (vDis != 1 && vDis != 3) {
            // Faixa de pedestres e linha de retenção em cada esquina.
            float u = min(vU, 120. - vU);
            float zebra = aa(abs(u - 8.9) - 1.5, fw.y) * aa(abs(mod(ax, 1.1) - .55) - .28, px) * step(ax, 7.);
            float stop = aa(abs(u - 11.8) - .2, fw.y) * step(ax, 7.);
            if (u > 7.) { white = max(white * step(12.2, u), max(zebra, stop)); yellow *= step(12.2, u); }
        }
        // Quadriculado da chegada.
        float fin = abs(s - uGoal);
        if (fin < 1.6) {
            float ck = mod(floor(x / .8) + floor((s - uGoal) / .8), 2.);
            white = ck;
            base = mix(vec3(.02), base, .3);
            yellow = 0.;
        }
        base = mix(base, vec3(.52, .52, .50) * wear, white * wear);
        base = mix(base, vec3(.55, .34, .04) * wear, yellow * wear);
        // Poças: baixadas junto ao meio-fio e onde o ruído largo afunda.
        float low = g0.g + .16 * smoothstep(5.6, 7.5, ax) + .06 * track - .05 * g1.b;
        puddle = smoothstep(.56, .66, low);
        if (vDis == 1) puddle *= .45 * smoothstep(20., 0., min(abs(s - floor(s / 1000.) * 1000.), 1e3)) + .12;
        rug = mix(.27 - .08 * track + .10 * grain, .26, max(white, yellow));
    }
    puddle *= uWet;
    rug = mix(rug, .045, puddle);
    base *= mix(1., .62, uWet) * mix(1., .55, puddle);

    // ---- luz direta ----
    vec3 E = lampLight(vQ, n, vDis) + headlight(vQ, n) * 1.5 + uAmb[vDis] * .40;
    if (vDis == 0 || vDis == 2) {
        // Vitrines derramam luz na calçada.
        float shop = h11(floor(s / 5.4) + (x > 0. ? 13. : 71.));
        vec3 tint = shop < .6 ? vec3(1., .68, .36) : mix(uNeonA[vDis], uNeonB[vDis], step(.8, shop));
        E += tint * .9 * smoothstep(6., 12.6, ax) * smoothstep(82., 12.6, ax) * step(.2, shop) * (gap ? .25 : 1.);
    }
    vec3 col = base * E;

    // ---- reflexo ----
    if (uMirror < .5 && !curb) {
        // Gotas: anéis que nascem e somem dentro da poça.
        vec2 rn = vec2(0.);
        #if RIPPLES
        if (dist < 26. && uWet > .5 && vDis != 1) {
            for (int k = 0; k < 2; k++) {
                vec2 q = p * (1.9 + float(k) * .9) + float(k) * 7.3;
                vec2 ci = floor(q);
                vec3 h = h33(vec3(ci, float(k)));
                float t = fract(uTime * (1.1 + h.z * .7) + h.x);
                vec2 d = fract(q) - .5 - (h.xy - .5) * .45;
                float r = length(d);
                float ring = sin((r - t * .42) * 46.) * exp(-abs(r - t * .42) * 15.) * (1. - t);
                rn += d / max(r, .02) * ring * .22;
            }
            rn *= smoothstep(26., 8., dist) * (.18 + .82 * puddle);
        }
        #endif
        vec2 bump = (g2.gb - .5) * mix(.10, .006, puddle) + (g1.gb - .5) * mix(.05, .010, puddle) + rn;
        bump *= smoothstep(140., 10., dist);
        float nv = max(v.y, .012);
        float F = .02 + .98 * graze(nv);
        F = mix(F * mix(1.1, .62, clamp(rug * 1.7, 0., 1.)) + .035, F * 1.1 + .02, puddle);
        vec2 uv = gl_FragCoord.xy / uRes;
        uv.x = 1. - uv.x;
        float persp = clamp(9. / dist, .02, 1.);
        uv += vec2(bump.x, bump.y * 1.6) * (.10 + .55 * persp);
        // A calçada está 15 cm acima do espelho: desloca o que lê.
        float spread = rug * rug * mix(.55, 1.15, persp) * .9 + .0015;
        vec3 m = mirrorAt(uv, spread, clamp(rug * 7.5 - .3, 0., 5.));
        col += m * F * uWet * (walk ? .8 : 1.6);
        vec3 ln = normalize(n + vec3(bump.x, 0., bump.y) * 1.5);
        col += lampSpec(vQ, ln, v, max(rug, .13), vDis) * (F * .5 + .02) * uWet;
    }
    // Tachão refletivo: responde ao farol da moto.
    if (!walk && !curb && !gap) {
        vec2 cat = vec2(ax - 3.5, mod(s + 6., 12.) - 2.);
        float eye = aa(max(abs(cat.x) - .05, abs(cat.y) - .05), px);
        col += eye * (vec3(1., .85, .5) * dot(headlight(vQ, vec3(0., .2, -1.)), vec3(.6)) * 3.4);
    }
    gl_FragColor = vec4(fogged(col, vW), 1.);
}`;

export class Road {
    constructor(scene, quality) {
        this.quality = quality;
        const geo = blockGeometry();
        const max = 12;
        this.arc = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        this.cur = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        this.dis = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
        geo.setAttribute('iArc', this.arc);
        geo.setAttribute('iCur', this.cur);
        geo.setAttribute('iDis', this.dis);
        this.target = new THREE.WebGLRenderTarget(4, 4, {
            type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter
        });
        this.material = new THREE.ShaderMaterial({
            uniforms: {
                ...shared,
                uMirrorMap: { value: this.target.texture },
                uRes: { value: new THREE.Vector2(1, 1) },
                uWet: { value: 1 },
                uGoal: { value: 1e6 }
            },
            defines: { TAPS: quality.taps, RIPPLES: quality.rooms ? 1 : 0 },
            vertexShader: VERT,
            fragmentShader: FRAG
        });
        this.mesh = new THREE.Mesh(geo, this.material);
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
        this.camera = new THREE.PerspectiveCamera();
        this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
        this.at = null;
    }

    setCourse(course) {
        this.course = course;
        this.at = null;
        this.material.uniforms.uGoal.value = course.goal;
    }

    setSize(w, h) {
        const k = this.quality.mirror;
        this.target.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
        this.material.uniforms.uRes.value.set(w, h);
    }

    update(s) {
        const { blocks } = this.course, i = this.course.blockAt(s).i;
        if (i === this.at) return;
        this.at = i;
        let n = 0;
        const ids = { centro: 0, tunel: 1, liberdade: 2, ponte: 3 };
        for (let j = Math.max(0, i - 1); j <= Math.min(blocks.length - 1, i + this.quality.view); j++, n++) {
            const b = blocks[j];
            this.arc.setXYZW(n, b.x, b.z, b.a, 0);
            this.cur.setXYZW(n, b.k0, b.k1, b.s0, b.seed);
            this.dis.setX(n, ids[b.district]);
        }
        this.mesh.geometry.instanceCount = n;
        this.arc.needsUpdate = this.cur.needsUpdate = this.dis.needsUpdate = true;
    }

    /** Desenha a cena espelhada. `hide` some durante o passe (chuva, faíscas, o próprio chão). */
    renderMirror(renderer, scene, camera, hide) {
        const e = camera.matrixWorld.elements, c = this.camera;
        // Colunas: −M·direita, M·cima, M·trás e M·posição, com M = diag(1, −1, 1).
        c.matrixWorld.set(
            -e[0], e[4], e[8], e[12],
            e[1], -e[5], -e[9], -e[13],
            -e[2], e[6], e[10], e[14],
            0, 0, 0, 1
        );
        c.matrixWorldInverse.copy(c.matrixWorld).invert();
        c.projectionMatrix.copy(camera.projectionMatrix);
        c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        const seen = hide.map(o => o.visible);
        this.mesh.visible = false;
        hide.forEach(o => { o.visible = false; });
        shared.uMirror.value = 1;
        shared.uCam.value.setFromMatrixPosition(c.matrixWorld);
        renderer.setRenderTarget(this.target);
        renderer.clear();
        renderer.render(scene, c);
        renderer.setRenderTarget(null);
        shared.uMirror.value = 0;
        shared.uCam.value.setFromMatrixPosition(camera.matrixWorld);
        hide.forEach((o, i) => { o.visible = seen[i]; });
        this.mesh.visible = true;
    }
}
