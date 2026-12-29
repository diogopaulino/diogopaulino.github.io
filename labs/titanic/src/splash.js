/**
 * splash — a água que sai do mar no naufrágio: lâminas no costado que bate, jatos dos respiros e gotas que caem.
 *
 * Tudo nasce das tabelas de surge.js e é função fechada de T, sem estado:
 *   gota    p(a) = p₀ + v·(1 − e^(−κa))/κ − ½·g·a²·(1 − κa/3),  κ = 0,22 1/s (arrasto do ar), até voltar a y = 0
 *   lâmina  P(u, a) = c(u, t − a) + v(u, t − a)·a − ½·g·a²: cada linha é água que saiu do contorno há `a` segundos; o furo cresce com a idade
 * Luz: a do céu e a das estrelas, as mesmas que iluminam o navio e a espuma, e o clarão dos arcos pela lei 1/d². Sem fonte, a água fica escura.
 */
import * as THREE from 'three';
import { tex } from './assets.js?v=8';
import { T_BREAK } from './history.js?v=8';
import { RIM, ROWS_T, ROW_DT, VIEW, dataTex } from './surge.js?v=8';

const hash = (n) => { const s = Math.sin(n * 91.7 + 47.3) * 43758.5453; return s - Math.floor(s); };
const LIFE = 5;                                                               // voo mais longo (s)

const LIGHT = `uniform vec3 uSkyE, uGlowC, uStar; uniform vec4 uGlowL;
    vec3 wet(vec3 w, vec3 sky){ vec3 c = (uSkyE + uStar*.318)*sky; if (uGlowL.w > 0.) { vec3 g = uGlowL.xyz - w; c += uGlowC*uGlowL.w/(dot(g, g) + 40.)*.11; } return c; }`;

export function createSplash(scene, sea, surge, tier) {
    const TOTAL = tier === 'low' ? 7000 : tier === 'medium' ? 16000 : 30000;
    const light = { uSkyE: sea.uniforms.uSkyE, uStar: sea.uniforms.uStar, uGlowL: sea.uniforms.uGlowL, uGlowC: sea.uniforms.uGlowC, uNoise: { value: tex('foam_d') } };
    let made = null;

    function make() {
        const { shots, table } = surge.make();
        // sorteio estratificado pela energia de cada lançamento: mais gotas onde bate mais água
        let sum = 0;
        for (const s of shots) sum += s.w;
        const W = 512;
        const H = Math.ceil(TOTAL * 2 / W);
        const data = new Float32Array(W * H * 4);
        const drops = [];
        let acc = 0;
        let k = 0;
        for (const s of shots) {
            acc += s.w / sum * TOTAL;
            for (; k < acc && k < TOTAL; k++) {
                const a = hash(k) * 6.283;
                const r = Math.sqrt(hash(k + .3)) * s.r * .6;
                const f = Math.pow(hash(k + .7), 1.7);                            // poucas vão longe; a maior parte mal sai
                const g = .25 + .95 * f;
                const wide = s.up ? .42 : .22;
                const v = Math.hypot(s.vx, s.vy, s.vz);
                // o sorteio e a altura de partida (múltiplos de 1/4 m) viajam no mesmo número
                const seed = Math.floor((s.y ?? .1) * 4) + hash(k + .9) * .99;
                drops.push([s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, s.T - T_BREAK + hash(k + .5) * .5, seed, s.vx * g + (hash(k + 1.1) - .5) * v * wide * 2, s.drip ? s.vy : Math.max(.8, s.vy * (.35 + .8 * hash(k + 1.7)) * (.6 + .5 * f)), s.vz * g + (hash(k + 1.3) - .5) * v * wide * 2, (.45 + .9 * hash(k + 2.1) ** 2 + .045 * v) * (s.drip ? .42 : 1)]);
            }
        }
        drops.sort((x, y) => x[2] - y[2]);
        drops.forEach((d, i) => data.set(d, i * 8));
        const born = Float64Array.from(drops, (d) => d[2]);

        const quad = new THREE.InstancedBufferGeometry();
        quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
        quad.setIndex([0, 1, 2, 0, 2, 3]);
        const du = { ...light, uDrops: { value: dataTex(data, W, H) }, uFirst: { value: 0 }, uT: { value: 0 } };
        const rain = new THREE.Mesh(quad, new THREE.ShaderMaterial({
            uniforms: du, transparent: true, depthWrite: false,
            vertexShader: /* glsl */ `
                precision highp sampler2D; uniform sampler2D uDrops; uniform int uFirst; uniform float uT; varying vec2 vQ; varying vec4 vS; varying vec3 vC; varying float vA; ${LIGHT}
                vec4 at(int i){ return texelFetch(uDrops, ivec2(i%${W}, i/${W}), 0); }
                vec3 fly(vec4 a, vec3 v, float t){ return vec3(a.x, .1 + floor(a.w)*.25, a.y) + v*(1. - exp(-.22*t))/.22 + vec3(0., -4.9*t*t*(1. - .073*t), 0.); }
                void main(){
                    int i = (uFirst + gl_InstanceID)*2; vec4 a = at(i), b = at(i + 1); float t = uT - a.z; gl_Position = vec4(2., 2., 2., 1.); vQ = position.xy; vS = vec4(0.); vC = vec3(0.); vA = 0.;
                    if (t < 0. || t > ${LIFE.toFixed(1)}) return;
                    vec3 p = fly(a, b.xyz, t); if (p.y < -.35) return;
                    vec3 m0 = (viewMatrix*vec4(p, 1.)).xyz, m1 = (viewMatrix*vec4(fly(a, b.xyz, t + .045), 1.)).xyz;
                    vec2 d = m1.xy - m0.xy; float l = length(d), sz = b.w*(1. + .55*t); d = l > 1e-4 ? d/l : vec2(0., 1.);
                    // nunca menor que ~1 px: some por transparência, não por cintilação
                    float px = projectionMatrix[1][1]*400./max(1., -m0.z), w = max(sz, .9/px); vA = (sz/w)*smoothstep(-.35, .1, p.y)*(1. - .55*smoothstep(1.4, 3.6, t));
                    m0.xy += d*position.y*(w + l*2.) + vec2(d.y, -d.x)*position.x*w; gl_Position = projectionMatrix*vec4(m0, 1.);
                    vS = vec4(fract(a.w), t, l*2./w, 0.); vC = wet(p, vec3(.72, .76, .8));
                }`,
            fragmentShader: /* glsl */ `
                varying vec2 vQ; varying vec4 vS; varying vec3 vC; varying float vA;
                vec4 h4(vec2 p){ vec4 q = fract(vec4(p.xyxy)*vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw)*q.zywx); }
                void main(){
                    float r = dot(vQ, vQ); if (r > 1.) discard;
                    // um punhado de pingos por quadro, cada um esticado no sentido do voo; de longe são menos e maiores, com a mesma cobertura, para nunca virar névoa lisa
                    vec2 q = vQ*clamp(.6/fwidth(vQ.x), 1.2, 5.)*vec2(1., 1./(1. + vS.z*2.2)) + vS.x*3.7, id = floor(q); vec4 h = h4(id + vS.x*91.7); float den = (1. - r)*(1.15 - .5*min(1., vS.y*.4));
                    float s = .14 + .34*h.z*h.z, d = length((fract(q) - .5 - (h.xy - .5)*.55)*vec2(1., .5 + .5/(1. + vS.z)))/s;
                    float a = smoothstep(1., .4, d)*step(h.w, den)*vA; if (a < .008) discard;
                    gl_FragColor = vec4(vC, min(.9, a));
                }`
        }));
        rain.frustumCulled = false;
        rain.renderOrder = 22;
        scene.add(rain);

        // ---- lâminas: uma por secção, anel do contorno × idade
        const AGES = tier === 'low' ? 7 : 11;
        const pos = [];
        const ix = [];
        for (const j of [0, 1]) for (let a = 0; a < AGES; a++) for (let i = 0; i <= RIM; i++) pos.push(i, a / (AGES - 1), j);
        for (const j of [0, 1]) for (let a = 0; a < AGES - 1; a++) for (let i = 0; i < RIM; i++) { const o = (j * AGES + a) * (RIM + 1) + i; ix.push(o, o + 1, o + RIM + 1, o + RIM + 1, o + 1, o + RIM + 2); }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        sg.setIndex(ix);
        const cu = { ...light, uSgF: surge.uniforms.uSgF, uSgW: surge.uniforms.uSgW, uRim: { value: dataTex(table, RIM * 2, ROWS_T * 2) }, uT: { value: 0 }, uFrom: { value: surge.make().from } };
        const curtain = new THREE.Mesh(sg, new THREE.ShaderMaterial({
            uniforms: cu, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            vertexShader: /* glsl */ `
                precision highp sampler2D; uniform sampler2D uRim, uSgF, uSgW; uniform float uT, uFrom; varying vec3 vW; varying vec4 vK; varying float vB;
                void main(){
                    float age = position.y*position.y*2.4, tb = uT - age, row = (tb - uFrom)/${ROW_DT.toFixed(1)}; int i = int(mod(position.x, ${RIM}.)), j = int(position.z), r = int(floor(row)); float f = fract(row);
                    gl_Position = vec4(2., 2., 2., 1.); vK = vec4(0.); vW = vec3(0.); vB = tb;
                    if (r < 0 || r >= ${ROWS_T - 1} || (tb < 0.) != (uT < 0.)) { vK.x = -1.; return; }
                    vec4 a0 = texelFetch(uRim, ivec2(i*2, r*2 + j), 0), a1 = texelFetch(uRim, ivec2(i*2, r*2 + 2 + j), 0), b0 = texelFetch(uRim, ivec2(i*2 + 1, r*2 + j), 0), b1 = texelFetch(uRim, ivec2(i*2 + 1, r*2 + 2 + j), 0);
                    vec4 a = mix(a0, a1, f), b = mix(b0, b1, f); if (a0.w*a1.w == 0.) { vK.x = -1.; return; }
                    vec3 p = vec3(a.x, -.15, a.y) + b.xyz*(1. - exp(-.22*age))/.22 - vec3(0., 4.9*age*age, 0.);
                    // sai da água já erguida pela onda, e não do nível médio
                    vec2 c = a.xy - vec2(${VIEW.x.toFixed(1)}, ${VIEW.z.toFixed(1)}); p.y += (textureLod(uSgF, c/${VIEW.foam.toFixed(1)} + .5, 0.).z + textureLod(uSgW, c/${VIEW.wave.toFixed(1)} + .5, 0.).y)*exp(-age*1.2);
                    vW = p; vK = vec4(a.z, age, position.x*max(.6, a.w), p.y); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
                }`,
            fragmentShader: /* glsl */ `
                uniform sampler2D uNoise; varying vec3 vW; varying vec4 vK; varying float vB; ${LIGHT}
                void main(){
                    if (vK.x < .02 || vW.y < -.3) discard;
                    // o desenho viaja com a água: coordenada = metro do contorno × instante em que ela saiu
                    vec2 q = vec2(vK.z/13., vB*.21); float n = texture2D(uNoise, q).r*.55 + texture2D(uNoise, q*vec2(3.1, 1.7) + .3).r*.45, g = texture2D(uNoise, q*.37 + .6).g;
                    float hole = .1 + .42*smoothstep(.1, 1.7, vK.y) + .4*(1. - smoothstep(0., .5, vK.x)) - .35*(g - .5);
                    float a = smoothstep(hole - .06, hole + .2, n)*smoothstep(-.3, .1, vW.y); if (a < .01) discard;
                    vec3 N = normalize(cross(dFdx(vW), dFdy(vW))), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.) N = -N;
                    float fr = .02 + .98*pow(1. - max(0., dot(N, V)), 5.), thick = smoothstep(hole, hole + .45, n);
                    vec3 c = wet(vW, vec3(.68, .73, .78)*(.45 + .55*thick)*(.75 + .35*N.y) + vec3(.5)*fr);
                    gl_FragColor = vec4(c, a*mix(.35, .82, thick));
                }`
        }));
        curtain.frustumCulled = false;
        curtain.renderOrder = 21;
        scene.add(curtain);
        return made = { rain, quad, du, born, curtain, cu, n: drops.length };
    }

    return {
        get made() { return made; },
        make: () => made ?? make(),
        update(T) {
            const t = T - T_BREAK;
            if (!surge.on || t > 260) { if (made) made.rain.visible = made.curtain.visible = false; return; }
            const m = made ?? make();
            // só as gotas no ar entram na chamada
            const find = (v) => { let a = 0; let b = m.n; while (a < b) { const c = a + b >> 1; if (m.born[c] < v) a = c + 1; else b = c; } return a; };
            const a = find(t - LIFE);
            const b = find(t);
            m.rain.visible = b > a;
            m.quad.instanceCount = b - a;
            m.du.uFirst.value = a;
            m.du.uT.value = m.cu.uT.value = t;
            m.curtain.visible = t > -70 && t < 126;
        }
    };
}
