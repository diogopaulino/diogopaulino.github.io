/**
 * flood — o mar dentro dos cômodos: água, jatos, vidros, portas e tudo o que escorrega ou boia.
 *
 * O cômodo não se mexe: quem inclina é a vertical `up` (nights.js). A água é o plano dot(up, p) = nível, com ondas curtas em cima.
 * Debaixo dela, cada material do cômodo perde luz por absorção no trecho molhado do olhar (Beer–Lambert) e ganha a cor da água:
 *   cor = cor · e^(−k·trecho) + turvo · (1 − e^(−k·trecho))
 * Objetos soltos são caixas com peso, atrito, empuxo e arrasto. Com f = fração submersa e d = densidade relativa,
 * a força na vertical é g·(f/d − 1): boiam com f = d. No seco, escorregam quando tan(inclinação) passa do atrito.
 */
import * as THREE from 'three';
import { tex } from './assets.js?v=8';
import { NIGHTS, nightAt, DRY } from './nights.js?v=8';
import { T_HIT, T_BREAK, T_LIGHTS, at, power } from './history.js?v=8';

const G = 9.8;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Uniformes comuns a todos os materiais dos cômodos. uSea = (vertical, nível); uOut = nível do mar lá fora, no mesmo eixo. */
export const SEA = {
    uSea: { value: new THREE.Vector4(0, 1, 0, DRY) }, uOut: { value: DRY }, uMurk: { value: new THREE.Color(.02, .026, .023) }, uFroth: { value: new THREE.Color(.3, .31, .3) }, uDark: { value: 0 }, uSeaT: { value: 0 },
    uNight: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uStir: { value: 0 }
};
const SOAK = /* glsl */ `
uniform vec4 uSea; uniform vec3 uMurk; uniform float uSeaT; varying vec3 vSeaP;
float caustic(vec2 p){
    vec2 i = p; float c = 0.;
    for (int n = 0; n < 3; n++) { float a = uSeaT*(1. - 3.2/float(n + 1)); i = p + vec2(cos(a - i.x) + sin(a + i.y), sin(a - i.y) + cos(a + i.x)); c += 1./length(vec2(p.x/(sin(i.x + a)*180.), p.y/(cos(i.y + a)*180.))); }
    c = 1.17 - pow(c/3., 1.4); return pow(abs(c), 8.);
}
vec3 drown(vec3 col, vec3 n){
    float d = uSea.w - dot(uSea.xyz, vSeaP);
    if (d < 0.) return col*mix(.6, 1., smoothstep(.02, .3 + .12*sin(vSeaP.x*3.1 + vSeaP.z*2.3), -d + step(uSea.w, -50.)));
    float e = uSea.w - dot(uSea.xyz, cameraPosition), len = distance(cameraPosition, vSeaP);
    if (e < 0.) len *= d/(d - e);
    vec3 through = exp(-vec3(.6, .4, .42)*(len + d*.45));
    col *= 1. + 1.5*min(caustic(mod(vSeaP.xz*1.3, 6.2831) - 250.), 2.)*exp(-d*.7)*smoothstep(.1, .8, n.y);
    return col*through + uMurk*(1. - exp(-.6*len));
}`;
/** Faz um material sentir a água. Chamado no fim do onBeforeCompile. `hot`: brasa e fogo, que se apagam quando ela chega. */
export function soak(sh, hot = false) {
    for (const k of ['uSea', 'uMurk', 'uSeaT']) sh.uniforms[k] = SEA[k];
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeaP;').replace('#include <project_vertex>', `#include <project_vertex>
    vec4 seaP = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
        seaP = instanceMatrix*seaP;
    #endif
    vSeaP = (modelMatrix*seaP).xyz;`);
    const lit = sh.fragmentShader.includes('#include <normal_fragment_maps>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SOAK)
        .replace('#include <opaque_fragment>', `${hot === true ? 'outgoingLight *= smoothstep(.12, -.03, uSea.w - dot(uSea.xyz, vSeaP));' : ''}
    outgoingLight = drown(outgoingLight, ${lit ? 'inverseTransformDirection(normal, viewMatrix)' : 'vec3(0.)'});\n#include <opaque_fragment>`);
}
/** Vista das janelas: de dia a pintura do mar; de noite, estrelas até o horizonte do mundo, e a água que sobe pelo lado de fora do vidro. */
export function outlook(sh) {
    soak(sh, false);
    sh.uniforms.uNight = SEA.uNight;
    sh.uniforms.uOut = SEA.uOut;
    sh.fragmentShader = sh.fragmentShader.replace('vec3 drown(', `uniform float uNight, uOut;
vec3 starry(vec3 d){
    float h = dot(d, uSea.xyz); if (h < 0.) return vec3(.0022, .0036, .0058);
    vec3 q = d*150., c = floor(q), r = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6))))*43758.5453);
    return mix(vec3(.011, .017, .03), vec3(.004, .0065, .014), smoothstep(0., .5, h)) + vec3(.8, .88, 1.)*step(.965, r.x)*smoothstep(.34, .0, length(q - c - .3 - .4*r))*r.y*r.y*smoothstep(0., .08, h)*1.6;
}
vec3 drown(`)
        .replace('outgoingLight = drown(', `outgoingLight = mix(outgoingLight, starry(normalize(vSeaP - cameraPosition)), uNight);
    float over = uOut - dot(uSea.xyz, vSeaP) + .03*sin(vSeaP.x*2.7 + vSeaP.z*3.3 + uSeaT*1.9);
    outgoingLight = mix(outgoingLight, uMurk*(1.5*exp(-over*.6) + .12), smoothstep(-.01, .02, over));
    outgoingLight = drown(`);
}

/** Luz típica do cômodo, para o que não tem luz assada (água, gente, destroços): entre a mediana e o terço claro da luz assada, meio caminho entre a cor dela e o branco. */
export function roomLight(r) {
    if (!r.light) return new THREE.Color(.3, .28, .24);                       // elevador: sem mapa de luz
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(r.light.image, 0, 0, 48, 48);
    const d = g.getImageData(0, 0, 48, 48).data;
    const l = [];
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
        const q = [0, 1, 2].map((k) => (d[i + k] / 255) ** 2 * r.meta.scale);
        const y = (q[0] + q[1] + q[2]) / 3;
        if (y < .004 * r.meta.scale) continue;
        l.push(y);
        q.forEach((e, k) => { sum[k] += e; });
    }
    l.sort((a, b) => a - b);
    const y = l.length ? Math.sqrt(l[l.length >> 1] * l[Math.floor(l.length * .75)]) : .2;
    const all = (sum[0] + sum[1] + sum[2]) / 3 || 1;
    return new THREE.Color(...sum.map((e) => y * (.5 + .5 * e / all)));
}

/** O que se solta: [densidade, atrito, tombo ao boiar em radianos]. O resto do mobiliário era pesado ou preso ao piso. */
const LOOSE = {
    chair: [.42, .42, 1.45], wchair: [.3, .36, 1.6], cadeira: [.42, .4, 1.5], banqueta: [.42, .4, 1.55], tub: [.42, .5, 1.2], bergere: [.45, .5, 1], faut: [.45, .5, 1.2], sqs: [.45, .45, 1.3], oval: [.45, .45, 1.4], arm_blue: [.5, .55, .7],
    sofa_blue: [.55, .6, .12], chester: [.55, .6, .12], couch: [.5, .6, .12], banco: [.5, .55, .3], camp: [.35, .4, .5], sofa: [.55, .6, .1],
    wtable: [.4, .45, 1.5], wicker_table: [.4, .45, 1.5], dtable: [.45, .45, 1.4], tab: [.5, .55, 1.3], table: [.55, .55, 1.2], tabl: [.55, .6, .2], ped: [.5, .45, 1.5],
    saco0: [.72, .75, .3], saco1: [.72, .75, .3], saco2: [.72, .75, .3], vintage_suitcase: [.5, .5, 1.5], trunk: [.62, .55, .25], balde: [.35, .4, 1.4], palm: [.6, .5, 1.5], barrow: [6, .5, 0], shovel: [6, .35, 0],
    tea_set_01: [5, .2, 0], cards: [5, .18, 0], mantel_clock_01: [5, .4, 0], extintor: [3, .4, 0]
};
const BREAKS = new Set(['tea_set_01', 'mantel_clock_01', 'cards']);
/** Destroços miúdos que a água traz: [papéis, tábuas, coletes, chapéus]. */
const LITTER = { mail: [170, 6, 0, 0], third: [10, 3, 2, 2], scotland: [40, 14, 7, 9], reception: [40, 5, 5, 4], dining: [70, 4, 4, 0], staircase: [40, 10, 9, 6], pool: [6, 8, 0, 0], turkish: [10, 5, 1, 0], boiler: [0, 26, 0, 4], bridge: [22, 5, 2, 2], marconi: [45, 2, 1, 1], suite: [30, 3, 2, 3], writing: [70, 4, 2, 2], gym: [10, 4, 4, 2], lounge: [40, 4, 2, 2], engine: [0, 20, 0, 0] };

export function createFlood(renderer, { tier = 'high' } = {}) {
    const events = [];
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3(1, 0, 0);
    const ahead = new THREE.Vector3(0, 0, 1);
    const Y = new THREE.Vector3(0, 1, 0);
    const lean = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const w = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const q2 = new THREE.Quaternion();
    const m4 = new THREE.Matrix4();
    const m5 = new THREE.Matrix4();
    let level = DRY;
    let now = 0;
    let here = null;                                                          // cômodo com água montada
    let rate = 0;                                                             // subida em m/s de tela, para agitar a superfície
    let stir = 0;
    let kick = 0;                                                             // pancada recente (porta, janela, quebra)

    // ---------------------------------------------------------------- superfície
    const scale = { high: .65, medium: .5, low: .42 }[tier] ?? .5;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, samples: { high: 4, medium: 2 }[tier] ?? 0 });
    const mirror = new THREE.PerspectiveCamera();
    mirror.matrixAutoUpdate = mirror.matrixWorldAutoUpdate = false;
    const JETS = 5;
    const foamU = Array.from({ length: JETS + 1 }, () => new THREE.Vector4(0, 0, 0, 0));
    const su = {
        ...SEA, tRef: { value: rt.texture }, uRefM: { value: new THREE.Matrix4() }, uUp: { value: up }, uX: { value: right }, uZ: { value: ahead }, uFoam: { value: foamU }, tFoam: { value: tex('foam_d') }, uTexel: { value: new THREE.Vector2() }, uRefOn: { value: 0 }
    };
    /** Renda de espuma: a cobertura `k` escolhe quanto dela aparece, como no mar aberto (sea.js). Devolve (cobertura, claridade). */
    const LACE = /* glsl */ `
vec2 lace(sampler2D t, vec2 p, float k, float far){
    vec3 a = texture2D(t, p*.31 + uSeaT*.004).rgb, b = texture2D(t, p.yx*.97 - uSeaT*.009 + .37).rgb, c = texture2D(t, p*3.7 + .11).rgb;
    float l = a.r*.42 + b.r*.4 + mix(c.r, .5, far)*.24, cut = 1.06 - k;
    float d = texture2D(t, p*9.3 + .53).r; return vec2(smoothstep(cut - .05, cut + .16, l + (d - .5)*.12*(1. - far))*smoothstep(0., .1, k), (.42 + .58*smoothstep(cut, cut + .45, l))*mix(.5 + .55*c.r + .35*(d - .4), 1., far));
}`;
    const WAVES = /* glsl */ `
uniform float uSeaT, uStir; uniform vec4 uFoam[${JETS + 1}];
/** Altura e inclinação da água em coordenadas do plano. */
vec3 waves(vec2 p, float fine){
    float h = 0.; vec2 s = vec2(0.); float amp = .004 + .03*uStir;
    for (int i = 0; i < 5; i++) { float f = float(i), a = f*2.39 + .6, k = 1.1 + f*.95; vec2 d = vec2(cos(a), sin(a)); float x = dot(p, d)*k + uSeaT*sqrt(9.8*k)*.8 + f*1.9, A = amp/(1. + f*.7); h += A*sin(x); s += d*A*k*cos(x); }
    if (fine > 0.) for (int i = 0; i < 7; i++) { float f = float(i), a = f*2.39 + 1.7, k = 7. + f*5.3; vec2 d = vec2(cos(a), sin(a)); s += d*cos(dot(p + s*.15, d)*k + uSeaT*sqrt(9.8*k)*.7 + f*1.3)*(.008 + .03*uStir)*fine/(1. + f*.25); }
    for (int i = 0; i < ${JETS + 1}; i++) { vec4 j = uFoam[i]; if (j.w < .01) continue; vec2 q = p - j.xy; float r = length(q) + .001, e = exp(-r*r/(j.z*j.z*5.)), x = r*7. - uSeaT*9.; h += j.w*.05*e*sin(x); s += q/r*j.w*(.05*7.*e*cos(x))*.6; }
    return vec3(h, s);
}`;
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, tier === 'low' ? 60 : 110, tier === 'low' ? 60 : 110).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        uniforms: su, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `${WAVES}
varying vec3 vP; varying vec4 vR; varying vec2 vQ; uniform vec3 uX, uZ, uUp; uniform mat4 uRefM;
void main(){
    vec4 p = modelMatrix*vec4(position, 1.); vQ = vec2(dot(p.xyz, uX), dot(p.xyz, uZ));
    p.xyz += uUp*waves(vQ, 0.).x; vP = p.xyz; vR = uRefM*vec4(p.xyz, 1.); gl_Position = projectionMatrix*viewMatrix*p;
}`,
        fragmentShader: /* glsl */ `${WAVES}${LACE}
uniform vec3 uFroth; varying vec3 vP; varying vec4 vR; varying vec2 vQ; uniform vec3 uX, uZ, uUp, uMurk; uniform sampler2D tRef, tFoam; uniform float uRefOn;
void main(){
    vec3 V = cameraPosition - vP; float far = length(V); V /= far;
    vec2 s = waves(vQ, 1./(1. + far*.09)).yz;
    vec3 N = normalize(uUp - uX*s.x - uZ*s.y);
    bool below = dot(V, uUp) < 0.; if (below) N = -N;
    float c = clamp(dot(N, V), .02, 1.), F; vec3 R;
    if (below) { float k = 1. - 1.77*(1. - c*c); F = k < 0. ? 1. : .02 + .98*pow(1. - sqrt(k), 5.); R = uMurk*(.7 + 1.5*max(0., N.y + s.x*3.)); F *= .94; }
    else { F = .02 + .98*pow(1. - c, 5.); vec2 uv = vR.xy/vR.w + s*vec2(.35, .5)/(1. + far*.12); R = texture2D(tRef, clamp(uv, .002, .998)).rgb*uRefOn + uMurk*(1. - uRefOn); }
    float k = .12 + .3*uStir;
    for (int i = 0; i < ${JETS + 1}; i++) { vec4 j = uFoam[i]; if (j.w < .01) continue; float r = length(vQ - j.xy)/j.z; k += j.w*(.5*exp(-r*r*.7) + .2*exp(-r*.6)); }
    vec2 w = lace(tFoam, vQ + s*.5, min(k, .68), smoothstep(3., 16., far)); float a = w.x*.86;
    vec3 col = mix(R*F, uFroth*w.y*(.62 + .5*clamp(dot(N, normalize(uUp + uX*.7 - uZ*.4)), 0., 1.)), a); float o = mix(F, 1., a);
    gl_FragColor = vec4(col, o);
}`
    }));
    surface.frustumCulled = false;
    surface.renderOrder = 5;
    surface.visible = false;

    // ---------------------------------------------------------------- respingos
    const DROPS = tier === 'low' ? 420 : 1100;
    const drops = new THREE.BufferGeometry();
    const dp = new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const dv = new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const db = new THREE.BufferAttribute(new Float32Array(DROPS * 3).fill(-9), 3).setUsage(THREE.DynamicDrawUsage);
    drops.setAttribute('position', dp).setAttribute('aV', dv).setAttribute('aB', db);
    const du = { ...SEA, uUp: { value: up }, uH: { value: 700 } };
    const spray = new THREE.Points(drops, new THREE.ShaderMaterial({
        uniforms: du, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `attribute vec3 aV, aB; uniform float uSeaT, uH; uniform vec3 uUp; uniform vec4 uSea; varying float vA;
void main(){
    float a = uSeaT - aB.x, k = a/aB.y; vec3 p = position + aV*a - uUp*4.9*a*a*(1. - aB.z*2.);
    float wet = dot(uUp, p) - uSea.w; vA = k < 0. || k > 1. || wet < -.03 ? 0. : (1. - k)*smoothstep(0., .08, k)*mix(.55, .16, smoothstep(.02, .3, aB.z));
    vec4 mv = viewMatrix*vec4(p, 1.); gl_Position = vA > 0. ? projectionMatrix*mv : vec4(2., 2., 2., 1.); gl_PointSize = clamp(uH*projectionMatrix[1][1]*aB.z*(1. + 1.6*k)/max(.2, -mv.z), 1., 220.);
}`,
        fragmentShader: /* glsl */ `uniform vec3 uFroth; varying float vA; void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = dot(q, q); if (r > 1.) discard; float a = vA*pow(1. - r, 1.6); gl_FragColor = vec4(uFroth*.9*a, a); }`
    }));
    spray.frustumCulled = false;
    spray.renderOrder = 7;
    spray.visible = false;
    let slot = 0;
    /** n gotas saindo de p com velocidade d e espalhamento k; size em metros. */
    function emit(n, p, d, k, size = .03, life = .8) {
        if (!spray.visible) return;
        for (let i = 0; i < n; i++) {
            const r = () => (Math.random() + Math.random() - 1) * k;
            dp.setXYZ(slot, p.x + r() * .12, p.y + r() * .12, p.z + r() * .12);
            dv.setXYZ(slot, d.x + r(), d.y + r(), d.z + r());
            db.setXYZ(slot, now - Math.random() * .016, life * (.5 + Math.random()), size * (.5 + Math.random()));
            slot = (slot + 1) % DROPS;
        }
        dp.needsUpdate = dv.needsUpdate = db.needsUpdate = true;
    }

    // ---------------------------------------------------------------- jatos
    // água branca: tufos de espuma que percorrem a parábola e esticam com a velocidade, sobre um véu de água lisa (o cano)
    const pipe = new THREE.PlaneGeometry(1, 1, 14, 30);
    const TUFTS = { high: 360, medium: 240, low: 96 }[tier] ?? 240;
    const tuft = new THREE.InstancedBufferGeometry();
    tuft.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)).setIndex([0, 1, 2, 0, 2, 3]);
    tuft.setAttribute('aS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: TUFTS * 4 }, (_, i) => (i % 4 ? Math.random() : i / 4 / TUFTS)), 4));
    tuft.instanceCount = TUFTS;
    const over = { transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const jets = Array.from({ length: JETS }, () => {
        const u = { ...SEA, uUp: { value: up }, uO: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector2(.1, .1) }, uL: { value: 1 }, uK: { value: 0 }, uPh: { value: 0 }, uB: { value: 1.5 }, tFoam: su.tFoam };
        const mesh = new THREE.Mesh(pipe, new THREE.ShaderMaterial({
            uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            vertexShader: /* glsl */ `uniform vec3 uUp, uO, uV; uniform vec2 uR; uniform float uL, uSeaT; varying vec3 vN, vW; varying vec2 vU;
void main(){
    float a = (position.x + .5)*6.28318, u = position.y + .5, t = u*uL; vec3 g = -uUp*9.8, c = uO + uV*t + .5*g*t*t, d = normalize(uV + g*t + 1e-4);
    vec3 s = normalize(cross(d, abs(d.y) > .96 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), b = cross(s, d);
    float wob = 1. + .07*sin(a*3. + u*9. - uSeaT*17.) + .07*sin(a*7. - u*23. + uSeaT*29.); vec3 e = s*cos(a)*uR.x + b*sin(a)*uR.y;
    vN = normalize(s*cos(a)/uR.x + b*sin(a)/uR.y); vec3 p = c + e*(1. + 1.5*u)*wob; vW = p; vU = vec2(a/6.28318, t); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}`,
            fragmentShader: /* glsl */ `uniform sampler2D tFoam; uniform vec3 uFroth, uMurk; uniform vec4 uSea; uniform vec3 uV; uniform float uK, uL, uSeaT, uB; varying vec3 vN, vW; varying vec2 vU;
void main(){
    float wet = dot(uSea.xyz, vW) - uSea.w; if (wet < 0.) discard;
    // a queda acelera: o desenho da água estica na direção do jato
    float sp = length(uV) + 4.*vU.y, z = vU.y*sp*.16 - uSeaT*(1.1 + .12*length(uV)), f = texture2D(tFoam, vec2(vU.x*2. + .05*sin(z*3.), z)).r, g = texture2D(tFoam, vec2(vU.x*5. + .3, z*2.1)).r, h = texture2D(tFoam, vec2(vU.x*13., z*4.7)).b, e = f*.5 + g*.34 + h*.24;
    float face = abs(dot(normalize(vN), normalize(cameraPosition - vW))), t = vU.y/uL, a = smoothstep(.02, .5, face)*smoothstep(.26 + .2*t, .62 + .16*t, e + .2*face)*uK*.62;
    gl_FragColor = vec4(mix(uMurk*2., uFroth*uB, .2 + .7*smoothstep(.3, .75, e))*a, a);
}`
        }));
        mesh.frustumCulled = false;
        mesh.renderOrder = 6;
        mesh.visible = false;
        const white = new THREE.Mesh(tuft, new THREE.ShaderMaterial({
            uniforms: u, ...over,
            vertexShader: /* glsl */ `attribute vec4 aS; uniform vec3 uUp, uO, uV; uniform vec2 uR; uniform float uL, uPh, uSeaT, uK; varying vec3 vX, vY, vZ, vW; varying vec4 vS; varying vec2 vQ; varying float vL;
void main(){
    float u = fract(aS.x + uPh), t = u*uL; vec3 g = -uUp*9.8, c = uO + uV*t + .5*g*t*t, d = uV + g*t; float sp = length(d); d /= sp + 1e-4;
    vec3 s = normalize(cross(d, abs(d.y) > .96 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), b = cross(s, d); float a = aS.y*6.28318, r = sqrt(aS.z), big = smoothstep(.16, .42, uR.x + uR.y);
    // queda larga: a borda se desfaz em respingos, os fios se juntam em cordas, o volume pulsa enquanto desce e vira névoa onde bate
    float born = uSeaT - t; r *= 1. + big*(.75*pow(aS.w, 5.) + .16*sin(born*3.1 + a*2.) + .12*sin(born*7.3 - a)); a += big*.3*sin(a*4. + born*1.7)*(.4 + u);
    float rope = smoothstep(.2, .85, .5 + .5*sin(a*3. + born*2.3 + 1.6*sin(born*5.1 + a*2.))); vL = mix(1., (.4 + .75*rope)*(.65 + .7*aS.w), big);
    c += (s*cos(a)*uR.x + b*sin(a)*uR.y)*r*(.8 + 1.7*u*(1. - .35*big));
    vZ = normalize(cameraPosition - c); vX = normalize(cross(d, vZ) + 1e-4); vY = cross(vZ, vX);
    float mist = big*smoothstep(.82, 1., u); float w = (.035 + .15*(uR.x + uR.y))*(.5 + aS.w)*(.75 + 1.2*u)*(1. + 2.2*mist), l = w*.9 + sp*.085*sqrt(max(.04, 1. - pow(dot(d, vZ), 2.)));
    vQ = position.xy; vS = vec4(aS.yz*7.3, smoothstep(0., .06, u)*(1. - smoothstep(mix(.86, .93, big), 1., u))*(1. - .72*mist)*(.55 + .45*aS.w)*smoothstep(.2, 1.1, distance(cameraPosition, c))*(1. - .55*big*smoothstep(.85, 1.35, r))*mix(1., .22 + .78*rope, big), w/l);
    vW = c + vX*position.x*w + vY*position.y*l; gl_Position = vS.z*uK < .012 ? vec4(2., 2., 2., 1.) : projectionMatrix*viewMatrix*vec4(vW, 1.);
}`,
            fragmentShader: /* glsl */ `uniform sampler2D tFoam; uniform vec3 uFroth, uMurk, uUp; uniform vec4 uSea; uniform float uK, uB; varying vec3 vX, vY, vZ, vW; varying vec4 vS; varying vec2 vQ; varying float vL;
void main(){
    float r = dot(vQ, vQ), wet = dot(uSea.xyz, vW) - uSea.w; if (r > 1. || wet < 0.) discard;
    float n = texture2D(tFoam, vS.xy + vQ*vec2(.1 + .1*vS.w, .11)).r, m = texture2D(tFoam, vS.yx + vQ*vec2(.3 + .2*vS.w, .3)).r, a = smoothstep(.1, .72, (1. - r) + (n*.65 + m*.45 - .62)*1.5)*vS.z*uK*smoothstep(0., .15, wet);
    vec3 N = normalize(vX*vQ.x + vY*vQ.y*.6 + vZ*sqrt(1. - r) + (n - .5)*vX); float lit = .5 + .5*clamp(dot(N, normalize(uUp + vX*.5))*.6 + .4, 0., 1.);
    gl_FragColor = vec4(mix(uMurk*3., uFroth*uB*lit*vL*(.7 + .55*m), smoothstep(0., .5, a))*a, a);
}`
        }));
        white.frustumCulled = false;
        white.renderOrder = 7;
        mesh.add(white);
        return { mesh, u, land: new THREE.Vector3(), k: 0, floor: 0 };
    });

    // ---------------------------------------------------------------- água que escorre pela escada
    // lâmina sobre os degraus: corre com a ladeira que sobra depois que o navio inclina, v = .55·√(2·g·s·sen θ)
    const wu = { ...SEA, tFoam: su.tFoam, uK: { value: 0 }, uPh: { value: 0 }, uHead: { value: 0 }, uB: { value: 3 } };
    const wash = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
        uniforms: wu, ...over,
        vertexShader: /* glsl */ `attribute float aS; varying vec3 vP; varying float vS; void main(){ vP = position; vS = aS; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `uniform sampler2D tFoam; uniform vec3 uFroth, uMurk; uniform vec4 uSea; uniform float uK, uPh, uHead, uB; varying vec3 vP; varying float vS;
void main(){
    float wet = dot(uSea.xyz, vP) - uSea.w; if (wet < 0.) discard;
    float s = vS - uPh, f = texture2D(tFoam, vec2(vP.x*.42, s*.17)).r, g = texture2D(tFoam, vec2(vP.x*1.3 + .3 + .12*f, s*.46)).r, h = texture2D(tFoam, vec2(vP.x*3.1, s*1.05)).b, e = f*.45 + g*.36 + h*.26;
    // no piso a lâmina abre, afina e se desfaz em dedos
    float open = smoothstep(.5, -1.2, vP.z), q = texture2D(tFoam, vP.xz*.31).r;
    float edge = smoothstep(2.02, 1.35, abs(vP.x) + .55*(f - .5) + .9*open*(q - .35))*smoothstep(-1.75, -.1, vP.z + 1.5*(q - .55)), front = smoothstep(0., .9, uHead - vS + .8*(g - .5)), foam = smoothstep(.34 + .16*open, .72 + .1*open, e);
    float a = edge*front*uK*(.24 + .7*foam); gl_FragColor = vec4(mix(uMurk*1.8 + uFroth*uB*.12*smoothstep(.62, .8, g), uFroth*uB*(.35 + .8*h), foam)*a, a);
}`
    }));
    wash.frustumCulled = false;
    wash.renderOrder = 4;
    wash.visible = false;
    /** Perfil da escada medido na colisão, do patamar até o piso. */
    function slab(r) {
        const pos = []; const arc = []; const idx = [];
        const rows = 30; const cols = 10;
        let s = 0; let last = 0;
        for (let i = 0; i <= rows; i++) {
            const z = 4.1 - i / rows * 6;
            const y = (cast(r, 1.2, 5.4, z, 0, -1, 0, 8)?.y ?? 0) + .055;
            if (i) s += Math.hypot(6 / rows, y - last);
            last = y;
            for (let k = 0; k <= cols; k++) {
                pos.push(-2.05 + k / cols * 4.1, y, z);
                arc.push(s);
                if (i && k) { const a = i * (cols + 1) + k; const b = a - cols - 1; idx.push(a, a - 1, b, a - 1, b - 1, b); }
            }
        }
        wash.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('aS', new THREE.Float32BufferAttribute(arc, 1)).setIndex(idx);
        r.flood.stair = Math.atan2(1.68, 2.95);
    }
    const troupe = [surface, spray, wash, ...jets.map((j) => j.mesh)];

    // ---------------------------------------------------------------- objetos soltos
    /** Reúne os móveis que se soltam e marca, na colisão, os triângulos que são deles. */
    function gather(r) {
        const bodies = [];
        const box = new THREE.Box3();
        const one = new THREE.Box3();
        for (const [name, set] of Object.entries(r.sets ?? {})) {
            const spec = LOOSE[name];
            if (!spec || !set.parts.length) continue;
            box.makeEmpty();
            for (const { im, part } of set.parts) { im.geometry.computeBoundingBox(); box.union(one.copy(im.geometry.boundingBox).applyMatrix4(part)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
            for (let i = 0; i < set.rest.length; i++) {
                const rest = set.rest[i];
                const c = box.getCenter(new THREE.Vector3());
                const half = box.getSize(new THREE.Vector3()).multiplyScalar(.5);
                rest.decompose(v, q, w);
                half.set(half.x * w.x, half.y * w.y, half.z * w.z);
                c.applyMatrix4(rest);
                bodies.push({
                    name, set, i, spec, half, c, turn: q.clone(), back: new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z).multiply(rest), r: Math.max(.14, Math.min(half.x, half.z) * .55 + Math.max(half.x, half.z) * .4),
                    p: c.clone(), q: new THREE.Quaternion(), to: new THREE.Quaternion(), v: new THREE.Vector3(), spin: 0, awake: false, floor: 0, moved: false, tris: [], seed: (i * 7.31 + name.length * 1.7) % 6.28, down: half.y, broken: false, perched: false,
                    // tomba quando a vertical do centro de massa sai da base: tan θ > meia-base / altura do centro
                    topple: Math.atan2(Math.min(half.x, half.z), half.y * .95) * 57.3 * (.86 + .1 * Math.sin(i * 3.7))
                });
            }
        }
        const col = r.col;
        const base = NIGHTS[r.id].floor ?? 0;
        if (col?.soup) {
            col.off ??= new Uint8Array(col.triangles);
            const S = col.soup;
            const id = new Map();
            const link = [];
            const root = (a) => { while (link[a] !== a) a = link[a] = link[link[a]]; return a; };
            const of = new Int32Array(col.triangles);
            for (let t = 0; t < col.triangles; t++) for (let k = 0; k < 3; k++) {
                const o = t * 9 + k * 3;
                const key = `${Math.round(S[o] * 500)},${Math.round(S[o + 1] * 500)},${Math.round(S[o + 2] * 500)}`;
                let a = id.get(key);
                if (a === undefined) { a = link.length; link.push(a); id.set(key, a); }
                if (k) link[root(a)] = root(of[t]); else of[t] = a;
            }
            const groups = new Map();
            for (let t = 0; t < col.triangles; t++) {
                const g = root(of[t]);
                let e = groups.get(g);
                if (!e) groups.set(g, e = { t: [], box: new THREE.Box3() });
                e.t.push(t);
                for (let k = 0; k < 3; k++) e.box.expandByPoint(v.fromArray(S, t * 9 + k * 3));
            }
            for (const e of groups.values()) {
                e.box.getCenter(v);
                e.box.getSize(w);
                if (Math.max(w.x, w.z) > 3.4) continue;
                const b = bodies.find((k) => Math.hypot(k.c.x - v.x, k.c.z - v.z) < .16 + k.r * .35 && Math.abs(k.c.y - v.y) < k.half.y + .3 && w.x < k.half.x * 2.6 + k.half.z * 2.6);
                if (b) { b.tris.push(...e.t); for (const t of e.t) col.off[t] = 1; }
            }
        }
        for (const b of bodies) {
            b.floor = ground(r, b);
            b.perched = b.c.y - b.half.y > base + .35;
        }
        return bodies;
    }
    const cast = (r, x, y, z, dx, dy, dz, far) => { const c = r.col; const keep = c.pass; c.pass = 1; const hit = c.cast(x, y, z, dx, dy, dz, far); c.pass = keep; return hit; };
    const ground = (r, b) => cast(r, b.p.x, b.p.y + .15, b.p.z, 0, -1, 0, 8)?.y ?? b.c.y - b.half.y;
    /** Meia-altura do objeto na vertical do cômodo, já girado. */
    function reach(b) {
        q.copy(b.q).multiply(b.turn);
        const { x, y, z, w: s } = q;
        return Math.abs(2 * (x * y + s * z)) * b.half.x + Math.abs(1 - 2 * (x * x + z * z)) * b.half.y + Math.abs(2 * (y * z - s * x)) * b.half.z;
    }
    const cells = new Map();
    function step(r, dt, slope, loud) {
        const { bodies, bounds } = r.flood;
        const drag = Math.min(1, dt * 1.6);
        cells.clear();
        let hits = 0;
        r.flood.turn = (r.flood.turn + 1) % 4;
        for (let i = 0; i < bodies.length; i++) {
            const b = bodies[i];
            const [rho, mu, tip] = b.spec;
            const deep = level - (up.x * b.p.x + up.y * (b.p.y - b.down) + up.z * b.p.z);
            if (!b.awake) {
                if (deep < .05 && slope < Math.atan(mu * (b.perched ? .8 : 1)) * 57.3 * (.92 + .16 * Math.sin(b.seed * 9))) continue;
                b.awake = true;
                b.moved = true;
                for (const t of b.tris) r.col.off[t] = 2;
                w.set(Math.sin(b.seed * 5), 0, Math.cos(b.seed * 5));
                b.to.setFromAxisAngle(w, tip * (.8 + .3 * Math.sin(b.seed * 3)));
            }
            const f = clamp(deep / (b.down * 2 || .1));
            const lift = f / rho;
            // gravidade menos empuxo, na vertical do mundo
            const net = G * (lift - 1);
            b.v.addScaledVector(up, clamp(net, -G, 6) * dt);
            const wet = Math.min(1, f * 1.5);
            if (wet > 0) {
                const t = now * .05;
                const fx = (Math.sin(b.p.z * .5 + t * 2.1 + b.seed) + Math.sin(b.p.x * .31 - t * 3.3)) * (.05 + stir * .22);
                const fz = (Math.cos(b.p.x * .47 - t * 1.7 + b.seed) + Math.sin(b.p.z * .27 + t * 2.7)) * (.05 + stir * .22);
                // arrasto da água: parcela viscosa mais ½·ρ·Cd·A·u²/m
                const pull = dt * wet * (.6 + 8 * Math.hypot(fx - b.v.x, fz - b.v.z));
                b.v.x += (fx - b.v.x) * pull / (1 + pull);
                b.v.z += (fz - b.v.z) * pull / (1 + pull);
                const rise = up.x * b.v.x + up.y * b.v.y + up.z * b.v.z;
                b.v.addScaledVector(up, -rise * Math.min(1, dt * 3.4) * wet);
                b.spin += ((Math.sin(b.seed + now * .11) * .22) * (.3 + stir) - b.spin) * drag;
            } else b.spin *= 1 - Math.min(1, dt * 3);
            // pousado no piso: atrito contra o peso que sobra
            if ((i & 3) === r.flood.turn) b.floor = ground(r, b);
            b.p.addScaledVector(b.v, dt);
            const rest = b.floor + b.down;
            const ground_ = b.p.y <= rest + .004;
            if (ground_) {
                if (b.v.y < -1.6 && loud) { hits = Math.max(hits, Math.min(1, -b.v.y / 5)); if (BREAKS.has(b.name) && !b.broken) { b.broken = true; events.push(['china', .5]); } }
                b.p.y = rest;
                if (b.v.y < 0) b.v.y = 0;
                const grip = mu * G * Math.max(0, up.y * (1 - Math.min(1, lift))) * dt;
                const sp = Math.hypot(b.v.x, b.v.z);
                const k = sp > grip ? (sp - grip) / sp : 0;
                b.v.x *= k; b.v.z *= k;
                b.spin *= .9;
            }
            const roof = bounds.max.y - b.down * .6;
            if (b.p.y > roof) { b.p.y = roof; if (b.v.y > 0) b.v.y = 0; }
            // paredes: raio na direção do movimento, e a caixa do cômodo como garantia
            const sp = Math.hypot(b.v.x, b.v.z);
            if (sp > .03 && ((i + 1) & 3) === r.flood.turn) {
                const hit = cast(r, b.p.x, b.p.y, b.p.z, b.v.x / sp, 0, b.v.z / sp, b.r + sp * dt * 4 + .05);
                if (hit) {
                    const l = Math.hypot(hit.nx, hit.nz);
                    if (l > .3) {
                        const nx = hit.nx / l; const nz = hit.nz / l; const into = b.v.x * nx + b.v.z * nz;
                        if (into < 0) { if (loud && into < -1.1) hits = Math.max(hits, Math.min(1, -into / 4)); b.v.x -= nx * into * 1.25; b.v.z -= nz * into * 1.25; }
                        const gap = b.r - hit.t;
                        if (gap > 0) { b.p.x += nx * gap * .5; b.p.z += nz * gap * .5; }
                    }
                }
            }
            b.p.x = clamp(b.p.x, bounds.min.x + b.r * .8, bounds.max.x - b.r * .8);
            b.p.z = clamp(b.p.z, bounds.min.z + b.r * .8, bounds.max.z - b.r * .8);
            // postura: em pé no piso, tombado quando boia ou quando a ladeira passa do ponto de tombar
            const floats = lift > 1 && !ground_;
            const falls = slope > b.topple && tip > .6;
            if (floats || falls) { q2.copy(b.to); if (falls && !floats) q2.setFromAxisAngle(w.set(-up.z, 0, up.x).normalize(), -1.45); b.q.slerp(q2, 1 - Math.exp(-dt * (falls && !floats ? 3 : .7))); }
            if (Math.abs(b.spin) > .001) { q.setFromAxisAngle(Y, b.spin * dt); b.q.premultiply(q); b.to.premultiply(q); }
            if (floats) { const a = now * 1.3 + b.seed; q.setFromAxisAngle(w.set(Math.sin(b.seed), 0, Math.cos(b.seed)), Math.cos(a) * .05 * dt * (1 + stir * 3)); b.q.premultiply(q); }
            b.q.normalize();
            b.down += (reach(b) - b.down) * Math.min(1, dt * 10);
            const key = Math.floor(b.p.x) * 512 + Math.floor(b.p.z);
            const cell = cells.get(key);
            if (cell) cell.push(b); else cells.set(key, [b]);
        }
        // um não atravessa o outro
        for (const [key, cell] of cells) for (const a of cell) for (const d of [0, 1, 512, 513, 511]) {
            const list = d ? cells.get(key + d) : cell;
            if (!list) continue;
            for (const b of list) {
                if (a === b || (!d && a.i * 31 + a.name.length >= b.i * 31 + b.name.length)) continue;
                const x = b.p.x - a.p.x; const z = b.p.z - a.p.z; const l = Math.hypot(x, z); const min = (a.r + b.r) * .82;
                if (l >= min || l < 1e-4 || Math.abs(a.p.y - b.p.y) > (a.down + b.down) * .8) continue;
                const k = (min - l) / l * Math.min(.5, dt * 6);
                a.p.x -= x * k; a.p.z -= z * k; b.p.x += x * k; b.p.z += z * k;
            }
        }
        if (hits > .15) events.push(['knock', hits]);
    }
    /** Quem anda abre caminho entre o que boia. */
    function shove(r, x, z) {
        for (const b of r.flood.bodies) {
            if (!b.awake) continue;
            const dx = b.p.x - x; const dz = b.p.z - z; const l = Math.hypot(dx, dz) || 1; const min = b.r + .38;
            if (l < min) { b.v.x += dx / l * (min - l) * 3; b.v.z += dz / l * (min - l) * 3; }
        }
    }
    function pose(r, force) {
        const dirty = new Set();
        for (const b of r.flood.bodies) {
            if (!b.awake && !force) continue;
            m4.compose(b.p, b.q, w.set(1, 1, 1)).multiply(b.back);
            for (const { im, part } of b.set.parts) { im.setMatrixAt(b.i, m5.multiplyMatrices(m4, part)); dirty.add(im); }
        }
        for (const im of dirty) { im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; }
    }

    // ---------------------------------------------------------------- miudezas na água
    const paper = () => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 80;
        const g = c.getContext('2d');
        g.fillStyle = '#e6dcc4'; g.fillRect(0, 0, 128, 80);
        g.strokeStyle = '#b8a98a'; g.strokeRect(1, 1, 126, 78);
        g.fillStyle = '#8a3126'; g.fillRect(104, 7, 16, 20);
        g.strokeStyle = 'rgba(40,40,70,.75)'; g.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) { g.beginPath(); for (let x = 0; x <= 60 - i * 9; x += 3) g.lineTo(26 + x, 36 + i * 10 + Math.sin(x * 1.3 + i) * 2); g.stroke(); }
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
    };
    let kinds = null;
    function litter(r) {
        const count = LITTER[r.id];
        if (!count) return [];
        kinds ??= (() => {
            const sheet = new THREE.PlaneGeometry(.17, .105, 4, 2).rotateX(-Math.PI / 2);
            const sp = sheet.attributes.position;
            for (let i = 0; i < sp.count; i++) sp.setY(i, .006 * Math.sin(sp.getX(i) * 40));
            const plank = new THREE.BoxGeometry(.9, .035, .13);
            const belt = new THREE.BoxGeometry(.42, .07, .5, 6, 1, 4);
            const bp = belt.attributes.position;
            for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); if (Math.abs(x) < .08) bp.setY(i, bp.getY(i) * .35); else bp.setY(i, bp.getY(i) * (1 - .3 * Math.abs(Math.sin(x * 22)))); }
            belt.computeVertexNormals();
            const hat = new THREE.LatheGeometry([[0, .13], [.07, .128], [.088, .1], [.095, .02], [.15, .012], [.155, 0], [.1, -.004]].map((p) => new THREE.Vector2(...p)), 20);
            return [[sheet, { map: paper(), side: THREE.DoubleSide, roughness: .8 }], [plank, { color: 0x6d4f33, roughness: .75 }], [belt, { color: 0xd8d2c2, roughness: .9 }], [hat, { color: 0x2b2724, roughness: .85, side: THREE.DoubleSide }]];
        })();
        return kinds.map(([g, look], k) => {
            if (!count[k]) return null;
            const mat = new THREE.MeshStandardMaterial(look);
            mat.onBeforeCompile = (sh) => {
                soak(sh);
                sh.uniforms.uFroth = SEA.uFroth;
                sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFroth;').replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += uFroth*(2.6 + 1.6*dot(normal, normalize(vec3(viewMatrix[1]))));\niblIrradiance *= 0.; radiance *= 0.;');
            };
            mat.customProgramCacheKey = () => 'litter';
            const im = new THREE.InstancedMesh(g, mat, count[k]);
            im.frustumCulled = false;
            im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            r.scene.add(im);
            const b = r.flood.bounds;
            const bits = Array.from({ length: count[k] }, () => ({ x: b.min.x + .3 + Math.random() * (b.max.x - b.min.x - .6), z: b.min.z + .3 + Math.random() * (b.max.z - b.min.z - .6), a: Math.random() * 6.28, s: .85 + Math.random() * .35, o: Math.random() * 6.28, k: 0, floor: null }));
            for (const n of bits) n.floor = cast(r, n.x, b.max.y - .3, n.z, 0, -1, 0, 20)?.y ?? 0;
            return { im, bits, flat: k ? .1 : .03, sink: k === 2 ? .01 : 0 };
        }).filter(Boolean);
    }
    function drift(r, dt, eye) {
        const b = r.flood.bounds;
        for (const l of r.flood.litter) {
            l.im.visible = level > DRY + 1;
            if (!l.im.visible) continue;
            l.bits.forEach((n, i) => {
                const t = now * .05;
                n.x += (Math.sin(n.z * .5 + t * 2.1 + n.o) + Math.sin(n.x * .31 - t * 3.3)) * (.04 + stir * .2) * dt;
                n.z += (Math.cos(n.x * .47 - t * 1.7 + n.o) + Math.sin(n.z * .27 + t * 2.7)) * (.04 + stir * .2) * dt;
                if (eye) { const dx = n.x - eye.x; const dz = n.z - eye.z; const l = Math.hypot(dx, dz) || 1; if (l < .8) { n.x += dx / l * (.8 - l); n.z += dz / l * (.8 - l); } }
                if (n.x < b.min.x + .25 || n.x > b.max.x - .25) n.x = clamp(n.x, b.min.x + .25, b.max.x - .25);
                if (n.z < b.min.z + .25 || n.z > b.max.z - .25) n.z = clamp(n.z, b.min.z + .25, b.max.z - .25);
                if (((i + r.flood.turn) & 31) === 0) n.floor = cast(r, n.x, b.max.y - .3, n.z, 0, -1, 0, 20)?.y ?? n.floor;
                n.a += Math.sin(n.o + now * .07) * .1 * dt;
                const y = (level - up.x * n.x - up.z * n.z) / up.y;
                n.k += (clamp((y - n.floor) * 14) - n.k) * Math.min(1, dt * 3);
                v.set(n.x, Math.min(y, b.max.y - .03) + .012 + l.sink + Math.sin(now * 1.7 + n.o) * .012 * (1 + stir), n.z);
                q.setFromAxisAngle(Y, n.a).premultiply(lean);
                q2.setFromAxisAngle(w.set(Math.sin(n.o), 0, Math.cos(n.o)), Math.sin(now * 1.1 + n.o) * l.flat);
                l.im.setMatrixAt(i, m4.compose(v, q.multiply(q2), w.setScalar(n.k * n.s + 1e-5)));
            });
            l.im.instanceMatrix.needsUpdate = true;
        }
    }

    // ---------------------------------------------------------------- vidros
    /** Divide triângulos grandes até cada caco ficar menor que uns 12 cm, com cortes fora do meio para não parecer ladrilho. */
    function chip(g) {
        const keys_ = Object.keys(g.attributes).filter((k) => k === 'position' || k === 'uv' || k === 'normal');
        const size = keys_.map((k) => g.attributes[k].itemSize);
        const at_ = [];
        for (let s = 0, i = 0; i < size.length; s += size[i++]) at_.push(s);
        const P = at_[keys_.indexOf('position')];
        const read = (i) => keys_.flatMap((k, a) => Array.from({ length: size[a] }, (_, c) => g.attributes[k].getComponent(i, c)));
        g.computeBoundingBox();
        const limit = g.boundingBox.getSize(new THREE.Vector3()).length() * .016;
        const out = [];
        const far = (a, b) => Math.hypot(a[P] - b[P], a[P + 1] - b[P + 1], a[P + 2] - b[P + 2]);
        const cut = (a, b) => { const h = Math.abs(Math.sin((a[P] + b[P]) * 91.7 + (a[P + 1] + b[P + 1]) * 47.3 + (a[P + 2] + b[P + 2]) * 13.1)) * .36 + .32; const f = a[P] + a[P + 1] * .7 + a[P + 2] * .3 < b[P] + b[P + 1] * .7 + b[P + 2] * .3 ? h : 1 - h; return a.map((q, i) => q + (b[i] - q) * f); };
        const split = (a, b, c, deep) => {
            const l = [far(a, b), far(b, c), far(c, a)];
            const m = Math.max(...l);
            if (m < limit || deep > 7) { out.push(a, b, c); return; }
            if (m === l[0]) { const k = cut(a, b); split(a, k, c, deep + 1); split(k, b, c, deep + 1); } else if (m === l[1]) { const k = cut(b, c); split(a, b, k, deep + 1); split(a, k, c, deep + 1); } else { const k = cut(c, a); split(a, b, k, deep + 1); split(k, b, c, deep + 1); }
        };
        for (let i = 0; i < g.attributes.position.count; i += 3) split(read(i), read(i + 1), read(i + 2), 0);
        const r = new THREE.BufferGeometry();
        keys_.forEach((k, a) => r.setAttribute(k, new THREE.BufferAttribute(new Float32Array(out.flatMap((q) => q.slice(at_[a], at_[a] + size[a]))), size[a])));
        return r;
    }
    /** Recorta uma malha de vidro em cacos: cada triângulo cai sozinho, com giro e atraso próprios. */
    function shatter(geometry, matrix, material, spread, push, fine = false) {
        const whole = geometry.index ? geometry.toNonIndexed() : geometry.clone();
        const src = fine ? chip(whole) : whole;
        const n = src.attributes.position.count;
        const P = new Float32Array(n * 3);
        const C = new Float32Array(n * 3);
        const S = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(matrix).toArray(P, i * 3);
        const mid = new THREE.Vector3();
        for (let i = 0; i < n * 3; i++) mid.setComponent(i % 3, mid.getComponent(i % 3) + P[i] / n);
        for (let t = 0; t < n; t += 3) {
            const c = [0, 1, 2].map((k) => (P[t * 3 + k] + P[t * 3 + 3 + k] + P[t * 3 + 6 + k]) / 3);
            const cell = Math.round(c[0] * 3) * 7 + Math.round(c[2] * 3) * 13 + Math.round(c[1] * 3);
            const late = (Math.abs(Math.sin(cell * 12.9898) * 43758.5453) % 1) * spread;
            for (let k = 0; k < 3; k++) { C.set(c, (t + k) * 3); S.set([late, Math.random(), Math.random(), Math.random()], (t + k) * 4); if (k) S.copyWithin((t + k) * 4, t * 4, t * 4 + 4); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(P, 3));
        for (const k of ['normal', 'uv']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]);
        g.setAttribute('aC', new THREE.BufferAttribute(C, 3)).setAttribute('aS', new THREE.BufferAttribute(S, 4));
        const u = { uAge: { value: -1 }, uUp: { value: up }, uPush: { value: push } };
        const before = material.onBeforeCompile;
        material.side = THREE.DoubleSide;
        material.onBeforeCompile = (sh) => {
            before?.call(material, sh);
            Object.assign(sh.uniforms, u, { uSea: SEA.uSea });
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; attribute vec4 aS; uniform float uAge; uniform vec3 uUp, uPush; uniform vec4 uSea; varying float vShard;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
    float age = uAge - aS.x; vShard = 1.;
    if (age > 0.) {
        vec3 e = position - aC, ax = normalize(aS.yzw - .5); float an = age*(4. + 9.*aS.w); vShard = .06 + .55*pow(abs(sin(an + aS.y*6.)), 6.); e *= step(.45, fract(aS.y*7.7 + aS.z*3.1))*(.3 + .6*aS.w); e = e*cos(an) + cross(ax, e)*sin(an) + ax*dot(ax, e)*(1. - cos(an));
        transformed = aC + e + uPush*age*(.4 + aS.y) + (aS.yzw - .5)*vec3(1.6, .8, 1.6)*age - uUp*4.9*age*age;
        if (dot(uUp, transformed) < uSea.w - 1.6 || age > 2.6) transformed = aC*0.;
    }`);
        };
        const prior = material.onBeforeCompile;
        material.onBeforeCompile = (sh) => {
            prior.call(material, sh);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShard;').replace('#include <opaque_fragment>', 'outgoingLight *= vShard;\n#include <opaque_fragment>');
        };
        material.customProgramCacheKey = () => 'shard' + material.type;
        const mesh = new THREE.Mesh(g, material);
        mesh.frustumCulled = false;
        return { mesh, u, mid };
    }
    /** Janelas que dão para o mar: um retângulo por vidro, separado da pintura da vista. */
    function windows(r) {
        const out = [];
        const views = [];
        r.scene.traverse((o) => { if (o.isMesh && o.name === 'sea_view') views.push(o); });
        for (const o of views) {
            const P = o.geometry.attributes.position;
            const ix = o.geometry.index;
            const n = ix ? ix.count : P.count;
            const pts = [];
            for (let t = 0; t + 5 < n; t += 6) {
                const b = new THREE.Box3();
                for (let k = 0; k < 6; k++) b.expandByPoint(v.fromBufferAttribute(P, ix ? ix.getX(t + k) : t + k).applyMatrix4(o.matrixWorld));
                pts.push(b);
            }
            for (const b of pts) {
                const s = b.getSize(new THREE.Vector3());
                const c = b.getCenter(new THREE.Vector3());
                const flat = s.x < s.z;                                         // vidro voltado para ±x
                const wide = flat ? s.z : s.x;
                const inward = new THREE.Vector3(flat ? -Math.sign(c.x - r.flood.mid.x) : 0, 0, flat ? 0 : -Math.sign(c.z - r.flood.mid.z));
                const g = new THREE.PlaneGeometry(wide, s.y, Math.max(3, Math.round(wide * 7)), Math.max(3, Math.round(s.y * 7)));
                const gp = g.attributes.position;
                for (let i = 0; i < gp.count; i++) { const x = gp.getX(i); const y = gp.getY(i); if (Math.abs(Math.abs(x) - wide / 2) > .01) gp.setX(i, x + (Math.random() - .5) * .1); if (Math.abs(Math.abs(y) - s.y / 2) > .01) gp.setY(i, y + (Math.random() - .5) * .1); }
                const mat = new THREE.MeshStandardMaterial({ color: 0xbfd2cf, roughness: .06, transparent: true, opacity: .16, depthWrite: false });
                mat.onBeforeCompile = (sh) => soak(sh);
                m4.makeRotationY(Math.atan2(inward.x, inward.z)).setPosition(c.x + inward.x * .06, c.y, c.z + inward.z * .06);
                const pane = shatter(g, m4, mat, .22, inward.clone().multiplyScalar(4));
                pane.mesh.renderOrder = 4;
                pane.mesh.visible = false;
                r.scene.add(pane.mesh);
                out.push({ ...pane, at: c, inward, wide, age: -1 });
            }
        }
        return out;
    }

    // ---------------------------------------------------------------- montagem
    function attach(r) {
        if (r.flood || !NIGHTS[r.id]) return;
        const n = NIGHTS[r.id];
        r.scene.updateMatrixWorld(true);
        const bounds = new THREE.Box3();
        r.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.name && !/^(sea_view|night)$/.test(o.name)) bounds.union(new THREE.Box3().setFromObject(o)); });
        // trecho por onde se anda, não o casco do cômodo inteiro
        const spawn = r.meta.spawn;
        const lane = (dx, dz) => cast(r, spawn[0], spawn[1] + 1.9, spawn[2], dx, 0, dz, 40)?.t ?? 40;
        const inner = bounds.clone();
        inner.min.x = Math.max(bounds.min.x, spawn[0] - lane(-1, 0)); inner.max.x = Math.min(bounds.max.x, spawn[0] + lane(1, 0));
        inner.min.z = Math.max(bounds.min.z, spawn[2] - lane(0, -1)); inner.max.z = Math.min(bounds.max.z, spawn[2] + lane(0, 1));
        if (r.id !== 'staircase' && r.id !== 'engine') for (const b of Object.values(r.sets ?? {})) for (const t of b.rest) inner.expandByPoint(v.setFromMatrixPosition(t));
        inner.max.y = n.top;
        r.flood = { bodies: [], litter: [], panes: [], dome: null, bounds: inner, mid: inner.getCenter(new THREE.Vector3()), turn: 0, T: null, doors: [], light: r.lit };
        r.flood.bodies = gather(r);
        r.flood.litter = litter(r);
        r.flood.panes = windows(r);
        r.flood.pool = [];
        r.scene.traverse((o) => { if (o.isMesh && o.name === 'water') r.flood.pool.push(o); });
        if (n.dome) {
            r.scene.traverse((o) => {
                if (o.isMesh && o.name === 'milkglass_dome' && !r.flood.dome) {
                    const mat = o.material.clone();
                    mat.onBeforeCompile = o.material.onBeforeCompile;
                    r.glow.push([mat, r.glow.find((g) => g[0] === o.material)?.[1] ?? mat.color.clone()]);
                    r.flood.dome = { ...shatter(o.geometry, o.matrixWorld, mat, 5, new THREE.Vector3(), true), old: o, age: -1 };
                }
            });
            if (r.flood.dome) { r.flood.dome.old.visible = false; r.scene.add(r.flood.dome.mesh); }
            slab(r);
        }
        const size = Math.hypot(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) + 3;
        r.flood.size = size;
        r.flood.centre = bounds.getCenter(new THREE.Vector3()).setY(0);
        // portas que o mar abre: hora em que a água encosta na altura marcada
        for (const [to, h] of n.doors ?? []) {
            const i = r.meta.portals.findIndex((p) => p.to === to);
            const leaf = (r.doors ?? []).filter((d) => d.portal === i);
            if (i < 0 || !leaf.length) continue;
            const [x, y, z] = r.meta.portals[i].p;
            r.flood.doors.push({ leaf, h, at: new THREE.Vector3(x, y, z), open: false, burst: 0 });
        }
    }
    /** Devolve os móveis ao lugar. */
    function restore(r) {
        for (const b of r.flood.bodies) { b.p.copy(b.c); b.q.identity(); b.v.set(0, 0, 0); b.spin = 0; b.awake = false; b.broken = false; b.down = b.half.y; b.floor = ground(r, b); for (const t of b.tris) r.col.off[t] = 1; }
        for (const d of r.flood.doors) { if (d.open) for (const l of d.leaf) { l.to = l.k = 0; l.fast = false; for (const { pivot } of l.leaves) pivot.rotation.y = 0; } d.open = false; d.burst = 0; }
        for (const p of r.flood.panes) p.age = -1;
        if (r.flood.dome) r.flood.dome.age = -1;
        for (const l of r.flood.litter) for (const n of l.bits) n.k = 0;
        pose(r, true);
    }

    const state = { slope: 0, level: DRY, dark: false, depth: 0 };
    const heightOn = (p) => level - (up.x * p.x + up.y * p.y + up.z * p.z);
    /** Um quadro. T = hora; dt em segundos de tela; `leap` = a hora saltou (linha do tempo), refaz tudo já assentado. */
    function update(r, T, dt, { leap = false, eye = null, feet = null } = {}) {
        const night = T >= T_HIT && NIGHTS[r.id];
        if (r !== here) { here?.scene.remove(...troupe); here = r; r.scene.add(...troupe); }
        now += dt;
        SEA.uSeaT.value = now % 3600;
        const hour = ((T / 3600 + 12) % 24 + 24) % 24;
        SEA.uNight.value = Math.max(ss(18.6, 19.6, hour), 1 - ss(4.6, 5.8, hour));
        if (!night) {
            if (T > T_HIT - 180 && T < T_HIT) attach(r);                             // vidros, papéis e tábuas prontos antes da batida, não no instante dela
            if (r.flood?.T !== null && r.flood) { restore(r); r.flood.T = null; }
            up.set(0, 1, 0); lean.identity(); level = DRY; SEA.uSea.value.set(0, 1, 0, DRY); SEA.uOut.value = DRY; SEA.uTint.value.setRGB(1, 1, 1);
            surface.visible = spray.visible = wash.visible = false;
            for (const j of jets) j.mesh.visible = false;
            for (const o of r.flood?.pool ?? []) o.visible = true;
            for (const p of r.flood?.panes ?? []) p.mesh.visible = false;
            for (const l of r.flood?.litter ?? []) l.im.visible = false;
            SEA.uDark.value = 0;
            Object.assign(state, { slope: 0, level: DRY, power: 1, lamp: 1, dark: false, depth: 0, under: -1, drowned: false, stir: 0 });
            return state;
        }
        attach(r);
        const F = r.flood;
        const N = NIGHTS[r.id];
        const was = F.T;
        if (was === null || leap || T < was - .5) restore(r);
        const fresh = was === null || leap || T < was - .5;
        const s = nightAt(r.id, T);
        const old = level;
        up.set(...s.up);
        // estalo do casco: a vertical treme quando ele se parte
        const jolt = T > T_BREAK ? Math.exp(-(T - T_BREAK) * .35) : T > T_HIT ? Math.exp(-(T - T_HIT) * .5) * .2 : 0;
        if (jolt > .01) { up.x += Math.sin(now * 21) * .012 * jolt; up.z += Math.sin(now * 17 + 1) * .014 * jolt; up.normalize(); }
        level = s.level;
        lean.setFromUnitVectors(Y, up);
        right.set(1, 0, 0).applyQuaternion(lean);
        ahead.set(0, 0, 1).applyQuaternion(lean);
        SEA.uSea.value.set(up.x, up.y, up.z, level);
        SEA.uOut.value = s.sea;
        const speed = fresh || dt < 1e-4 ? 0 : clamp((level - old) / dt, 0, 1);
        rate += (speed - rate) * Math.min(1, dt * 2);
        kick *= Math.exp(-dt * .55);
        stir += (clamp(rate * 5 + kick + (T > T_BREAK ? .6 : 0), .06, 1) - stir) * Math.min(1, dt * 1.6);
        SEA.uStir.value = stir;

        // luz: o dínamo enfraquece e avermelha no fim; lâmpada submersa dura uns minutos
        let p = power(T);
        const drowned = level > N.top + .3;
        F.under = drowned ? (F.under ?? 0) + dt : 0;
        if (N.keys && T > N.keys.at(-1)[0]) p *= 1 - .9 * ss(0, 420, T - N.keys.at(-1)[0]);
        if (T > at(15, 2, 8) && T < T_LIGHTS) p *= 1 - .3 * clamp(Math.sin(now * 13) * Math.sin(now * 7.3) * Math.sin(now * 2.1) * 3 - .9);
        const tired = clamp((1 - p) * 1.35);
        SEA.uTint.value.setRGB(1, 1 - .3 * tired, 1 - .52 * tired);
        const dark = p < .1;
        const sight = (1 + .7 * ss(T_LIGHTS, T_LIGHTS + 12, T)) * (N.wood ? 1.8 : 1);          // o olho se adapta ao escuro; lambri escuro pede mais
        const glow = Math.max(p, dark ? .055 * sight : 0);
        if (dark) SEA.uTint.value.setRGB(.55, .78, 1.15);
        const lit = dark ? .1 * sight : .12 + .88 * p;
        // espuma e turvo devolvem a luz média do próprio cômodo
        SEA.uFroth.value.copy(F.light).multiply(SEA.uTint.value).multiplyScalar(.62 * lit);
        SEA.uMurk.value.setRGB(.046, .064, .056).multiply(F.light).multiplyScalar(lit);
        SEA.uDark.value += ((dark ? 1 : 0) - SEA.uDark.value) * (fresh ? 1 : Math.min(1, dt * 9));

        // superfície
        const lowest = (N.floor ?? 0) - N.half * Math.sin(s.slope * Math.PI / 180) - .4;
        const wet = level > lowest;
        surface.visible = wet;
        spray.visible = wet || T > T_HIT;
        for (const o of F.pool) o.visible = false;
        if (wet) {
            surface.scale.set(F.size, 1, F.size);
            surface.quaternion.copy(lean);
            v.copy(F.centre);
            surface.position.copy(v).addScaledVector(up, level - v.dot(up));
        }

        // portas
        for (const d of F.doors) {
            const h = heightOn(d.at);
            if (!d.open && h > d.h) {
                d.open = true;
                for (const l of d.leaf) { l.to = 1; l.fast = true; if (fresh) { l.k = 1; l.set = true; } }
                if (!fresh) { d.burst = 1; kick = 1; events.push(['burst', 1]); }
            }
            d.burst *= Math.exp(-dt * .28);
        }
        // janelas
        for (const o of F.panes) {
            const h = s.sea - (up.x * o.at.x + up.y * o.at.y + up.z * o.at.z);
            const near = h > -1.5 && h - Math.max(0, heightOn(o.at)) < 30;
            if (o.age < 0) {
                o.mesh.visible = near;
                if (h > .45 + .25 * Math.sin(o.at.x * 3 + o.at.z * 5)) {
                    o.age = fresh ? 9 : 0;
                    if (!fresh) { events.push(['glass', 1]); kick = 1; for (let k = 0; k < 3; k++) emit(26, v.copy(o.at).addScaledVector(o.inward, .1), w.copy(o.inward).multiplyScalar(4.5), 2.4, .035, 1); }
                }
            } else o.age += dt;
            o.u.uAge.value = o.age;
            if (o.age > 3) o.mesh.visible = false;
        }
        // domo
        if (F.dome) {
            if (T >= N.dome) { if (F.dome.age < 0) { F.dome.age = fresh ? 9 : 0; if (!fresh) { events.push(['glass', 1], ['glass', .8], ['burst', 1]); kick = 1; } } else F.dome.age += dt; }
            F.dome.u.uAge.value = F.dome.age;
            F.dome.mesh.visible = F.dome.age < 8;
        }

        // jatos: cada fonte ocupa um cano; o ponto de queda agita e espuma a água
        const sources = springs(r, T, s);
        jets.forEach((j, i) => {
            const src = sources[i];
            const to = src?.k ?? 0;
            j.k += (to - j.k) * Math.min(1, dt * (to > j.k ? 5 : 1.5));
            if (fresh) j.k = to;
            j.mesh.visible = j.k > .02 && !!(src || j.src);
            if (src) { j.src = src; j.u.uO.value.set(...src.p); j.u.uV.value.set(...src.v); j.u.uR.value.set(src.r[0], src.r[1]); }
            const f = foamU[i];
            if (!j.mesh.visible) { f.w = 0; return; }
            const o = j.u.uO.value; const V = j.u.uV.value;
            const rise = up.dot(V);
            if (j.k < .05) j.land.copy(o);
            // ponto de queda: parábola até o piso ou degrau que existe ali, ou até a água; converge em poucas voltas
            let life = 0;
            for (let n = fresh ? 4 : 1; n--;) {
                const base = up.x * j.land.x + up.z * j.land.z + (j.src.fall ? j.floor : N.floor ?? 0) * up.y;
                const drop = Math.max(-.05, up.dot(o) - Math.max(level, base));
                life = clamp((rise + Math.sqrt(Math.max(0, rise * rise + 2 * G * drop))) / G, .06, 2.2);
                j.land.copy(o).addScaledVector(V, life).addScaledVector(up, -.5 * G * life * life);
                if (j.src.fall) j.floor = cast(r, j.land.x, 5.4, j.land.z, 0, -1, 0, 8)?.y ?? 0;
            }
            j.u.uL.value = life;
            j.u.uK.value = j.k;
            j.u.uPh.value = (j.u.uPh.value + dt / life) % 1;
            j.u.uB.value = j.src.glow ?? 1.7;
            f.set(j.land.dot(right), j.land.dot(ahead), .5 + 4 * Math.max(...j.src.r), wet && up.dot(j.land) < level + .15 ? j.k : 0);
            if (!dt) return;
            // gotas por segundo, não por quadro; o respingo sobe com uma fração da velocidade de impacto
            const wide = Math.max(...j.src.r);
            const hit = w.copy(V).addScaledVector(up, -G * life).length();
            const share = DROPS / Math.max(3, sources.length) * j.k * clamp(.35 + wide * 2.4);
            const some = (x) => Math.floor(x * dt + Math.random());
            const near = () => v.copy(j.land).addScaledVector(right, (Math.random() - .5) * wide * 4).addScaledVector(ahead, (Math.random() - .5) * wide * 4);
            const t = life * Math.random();
            emit(some(share * .3), v.copy(o).addScaledVector(V, t).addScaledVector(up, -.5 * G * t * t), w.copy(V).addScaledVector(up, -G * t).multiplyScalar(.85), .7, .02, .4);
            for (let n = 0; n < 3; n++) emit(some(share * .3), near(), w.copy(up).multiplyScalar(hit * (.1 + .22 * Math.random())), hit * .17, .026, .65);
            emit(some(share * .09), near(), w.copy(up).multiplyScalar(.4 + .06 * hit), .4 + .12 * hit, .3 + .9 * wide, 1.6);
        });
        // água do domo descendo os degraus
        const poured = F.stair ? T - N.dome - .8 : -1;
        wash.visible = poured > 0;
        if (wash.visible) {
            const hill = up.y * Math.sin(F.stair) + up.z * Math.cos(F.stair);
            const run = Math.sign(hill) * Math.sqrt(2 * G * 1.2 * Math.abs(hill)) * .55;
            wu.uPh.value += run * dt;
            wu.uHead.value = fresh ? poured * 1.6 : wu.uHead.value + Math.max(.5, run) * dt;
            wu.uK.value = ss(0, 1.5, poured) * (.55 + .45 * ss(0, .12, hill));
            if (dt && hill > 0) for (let n = 0; n < 4; n++) { const z = Math.random() * 2.95; emit(Math.floor(DROPS * .05 * dt + Math.random()), v.set((Math.random() - .5) * 3.4, .1 + z * .57, z), w.set(0, .7, -run), .7, .02, .4); }
        } else wu.uHead.value = 0;
        // porta recém-arrombada: água branca no vão
        const loud = F.doors.reduce((a, d) => (d.burst > (a?.burst ?? .04) ? d : a), null);
        const f = foamU[JETS];
        if (loud && wet) { f.set(loud.at.dot(right), loud.at.dot(ahead), 1.5, loud.burst); if (dt && loud.burst > .3) emit(5, v.copy(loud.at).addScaledVector(up, Math.max(0, heightOn(loud.at))), w.copy(up).multiplyScalar(2.2), 2, .04, .8); } else f.w = 0;

        // corpos
        if (fresh) { if (F.bodies.length) { const keep = now; for (let i = 0; i < 70; i++) { now += .06; step(r, .06, s.slope, false); } now = keep; scatter(r, T); } for (const l of F.litter) for (const n of l.bits) n.k = 1; pose(r, true); drift(r, 0, eye); } else {
            if (feet && heightOn(feet) > .15) shove(r, feet.x, feet.z);
            const sub = Math.min(3, Math.ceil(dt / .034));
            for (let i = 0; i < sub; i++) step(r, dt / sub, s.slope, true);
            pose(r, false);
            drift(r, dt, eye);
        }
        F.T = T;
        Object.assign(state, { slope: s.slope, level, sea: s.sea, power: glow, lamp: dark ? 0 : p, dark, depth: feet ? heightOn(feet) : 0, under: eye ? heightOn(eye) : -1, drowned, stir });
        return state;
    }
    /** Ao cair no meio da noite, o que já boiava há tempos aparece espalhado, não em fila. */
    function scatter(r) {
        for (const b of r.flood.bodies) {
            if (!b.awake || b.p.y - b.down < b.floor + .05) continue;
            b.p.x = clamp(b.p.x + Math.sin(b.seed * 11) * 1.2, r.flood.bounds.min.x + b.r, r.flood.bounds.max.x - b.r);
            b.p.z = clamp(b.p.z + Math.cos(b.seed * 13) * 1.2, r.flood.bounds.min.z + b.r, r.flood.bounds.max.z - b.r);
            b.q.copy(b.to);
        }
        for (let i = 0; i < 12; i++) step(r, .06, 0, false);
    }
    /** Fontes de água de cada cômodo: posição, velocidade, raios e força, conforme a hora. */
    function springs(r, T, s) {
        const F = r.flood;
        const out = [];
        const N = NIGHTS[r.id];
        const add = (p, V, size, k, glow, fall) => { if (k > .02) out.push({ p, v: V, r: size, k, glow, fall }); };
        // Torricelli: v = C·√(2·g·h), com h entre o mar lá fora e a boca, ou a água de dentro se já a cobriu
        const rush = (x, y, z, C) => C * Math.sqrt(2 * G * clamp(s.sea - Math.max(level, up.x * x + up.y * y + up.z * z), 0, 16));
        if (r.id === 'boiler') {
            // costuras abertas a boreste, a uns 60 cm do piso
            const k = ss(T_HIT, T_HIT + 1.5, T) * (1 - ss(2.6, 4.2, level) * .7);
            const q = rush(F.bounds.max.x, .62, 0, .6);
            for (const [z, kk] of [[-4.6, .8], [-1.2, 1], [2.4, .9]]) add([F.bounds.max.x - .15, .62, z], [-q + z * .15, q * .18, .5], [.1, .3], k * kk);
        } else if (r.id === 'staircase') {
            // cada gomo do domo cede num instante e vira uma queda própria: [x, z, força, raios]
            [[.1, .6, 1, .27, .2], [-1.45, 1.4, .85, .15, .11], [1.4, -.2, .9, .18, .12], [.75, 1.9, .8, .12, .1], [-.7, -.6, .7, .1, .08]].forEach(([x, z, a, rx, rz], i) => {
                add([x, 6.1, z], [x * .25, -1.8, .2], [rx, rz], ss(i * .7 - .4, i * .7 + 1.8, T - N.dome) * a * (.86 + .14 * Math.sin(now * (1.3 + i * .37) + i * 2)), 3.4, true);
            });
        } else if (r.id === 'engine') {
            const k = ss(T_BREAK, T_BREAK + .8, T);
            for (const x of [-5, -1.8, 1.8, 5]) add([x, 5 + Math.abs(x) * .3, F.bounds.max.z - .4], [-x * .2, .5, -Math.max(7, rush(x, 5, F.bounds.max.z, .9))], [.7, .9], k);
        } else {
            // água que espirra pelos batentes antes de a porta ceder
            for (const d of F.doors) {
                if (d.open || out.length > 2) continue;
                const push = clamp((level - (up.x * d.at.x + up.y * d.at.y + up.z * d.at.z)) / d.h);
                if (push <= .05) continue;
                v.copy(F.mid).sub(d.at).setY(0).normalize();
                const q = .8 * Math.sqrt(2 * G * push * d.h * .5);
                add([d.at.x - v.x * .55, d.at.y + .3 + d.h * push * .3, d.at.z - v.z * .55], [v.x * q, .3, v.z * q], [.02, .3], push * .8);
            }
        }
        for (const o of F.panes) {
            if (o.age < 0 || out.length >= JETS) continue;
            const q = Math.max(1.4, rush(o.at.x, o.at.y, o.at.z, .9));
            add([o.at.x, o.at.y, o.at.z], [o.inward.x * q, .2, o.inward.z * q], [Math.min(.5, o.wide * .4), .3], clamp(s.sea - level, 0, 1) * (1 - ss(-.2, .5, heightOn(o.at))));
        }
        return out;
    }

    // ---------------------------------------------------------------- reflexo
    const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    const S = new THREE.Matrix4();
    const flip = new THREE.Matrix4().makeScale(1, -1, 1);
    const plane = new THREE.Plane();
    const clip = new THREE.Vector4();
    const qv = new THREE.Vector4();
    const size = new THREE.Vector2();
    /** Desenha a sala vista de baixo do plano da água, para o espelho da superfície. */
    function reflect(r, camera) {
        renderer.getDrawingBufferSize(size);
        du.uH.value = size.y * .5;
        const eye = camera.getWorldPosition(v);
        su.uRefOn.value = 0;
        if (!surface.visible || level - up.dot(eye) > -.01) return;
        const W = Math.max(16, Math.round(size.x * scale)); const H = Math.max(16, Math.round(size.y * scale));
        if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
        const { x, y, z } = up; const d = level;
        S.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, 2 * d * x, -2 * x * y, 1 - 2 * y * y, -2 * y * z, 2 * d * y, -2 * x * z, -2 * y * z, 1 - 2 * z * z, 2 * d * z, 0, 0, 0, 1);
        mirror.projectionMatrix.copy(camera.projectionMatrix);
        mirror.near = camera.near; mirror.far = camera.far;
        // espelhar também o eixo Y da câmera mantém a orientação dos triângulos
        mirror.matrixWorld.multiplyMatrices(S, camera.matrixWorld).multiply(flip);
        mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
        su.uRefM.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
        plane.setComponents(x, y, z, -d + .02).applyMatrix4(mirror.matrixWorldInverse);
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const e = mirror.projectionMatrix.elements;
        qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
        clip.multiplyScalar(2 / clip.dot(qv));
        e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
        mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
        const marks = r.marks.map((k) => k.group.visible);
        for (const k of r.marks) k.group.visible = false;
        surface.visible = spray.visible = false;
        const shadow = renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate = false;
        const target = renderer.getRenderTarget();
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(r.scene, mirror);
        renderer.setRenderTarget(target);
        renderer.shadowMap.autoUpdate = shadow;
        r.marks.forEach((k, i) => { k.group.visible = marks[i]; });
        surface.visible = spray.visible = true;
        su.uRefOn.value = 1;
    }
    return {
        update, reflect, state, events, up, lean, emit,
        get level() { return level; },
        /** Profundidade da água sobre um ponto do cômodo (negativa = seco). */
        depth: heightOn,
        dispose(r) { if (here === r) { r.scene.remove(...troupe); here = null; } }
    };
}
