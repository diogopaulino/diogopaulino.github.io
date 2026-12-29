/**
 * sea — aparência do Atlântico sobre a superfície espectral de waves.js.
 *
 * Reflexo: Fresnel médio de Bruneton (2010) com a variância das ondas menores que o pixel; céu do LUT e navio no espelho planar,
 * borrado na vertical como as ondas fazem. Sol: distribuição de inclinações de Cox e Munk (1954).
 * Perto da câmera, duas oitavas a mais da mesma malha (3,1 m e 0,83 m) dão as ondas capilares; longe, uma distorção lenta quebra a repetição.
 * Anéis na água (`ripple`): pacote com velocidade de grupo c ≈ 0,75 m/s, amplitude ∝ e^(−0,55 t)/(1 + 0,6 r).
 * Clarão (`uGlowL`): fonte pontual, E = I/d², com o mesmo lóbulo de inclinações do Sol.
 * Naufrágio: `surge.js` entrega a onda que o casco faz e a espuma que ele deixa; aqui a malha sobe com ela e a água encosta nas duas secções.
 * Esteira de Kelvin: cúspides a arcsen(1/3) = 19,47° e λ = 2πv²/g (a 22 nós, cerca de 82 m).
 */
import * as THREE from 'three';
import { tex } from './assets.js?v=8';
import { createWaves } from './waves.js?v=8';

/** Meia-boca do casco na linha d'água (m) a `s` metros da proa. */
const HULL = `float sq(float x){ return x*x; }
    float half_(float s){ return s < 0. || s > 262. ? 0. : 14.1*pow(smoothstep(0., 74., s), .72)*(1. - .82*pow(smoothstep(176., 264., s), 1.7)); }
    /** Onda de proa: crista que nasce na roda de proa e abre em V, mais o cavado a meia-nau. */
    float bow_(float s, float ax, float v){
        if (s < -6. || s > 900.) return 0.;
        float q = max(s, 0.);
        float d = ax - half_(s);
        float hug = exp(-max(0., d)*.55)*(1.05*exp(-sq((s - 8.)/8.)) - .42*exp(-sq((s - 62.)/40.)) + .3*exp(-sq((s - 150.)/42.)));
        float b = d - (s*.2 + 1.2), arm = exp(-b*b/(5. + q*.35))*smoothstep(2., 16., s)*exp(-s*.0075)*1.05;
        return (hug*smoothstep(-6., 4., s) + arm)*v*v;
    }`;

export function createSea(renderer, scene, sky, { reflect = true, size = 1024, samples = 0, tier = 'high', surge = null } = {}) {
    const rt = reflect ? new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples, generateMipmaps: true, minFilter: THREE.LinearMipmapNearestFilter, magFilter: THREE.LinearFilter }) : null;
    const waves = createWaves(renderer, { n: tier === 'low' ? 128 : 256, aniso: tier === 'low' ? 2 : tier === 'medium' ? 4 : 8 });
    const C = waves.sizes.length;
    const u = {
        uTime: { value: 0 }, uAmp: { value: .5 }, uFlow: { value: new THREE.Vector2() }, uOff: { value: waves.sizes.map(() => new THREE.Vector2()) }, uFoamOff: { value: new THREE.Vector2() },
        uDisp: { value: waves.disp }, uSlope: { value: waves.slope }, uFoamT: { value: tex('foam_d') }, uRef: { value: rt?.texture ?? null }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 },
        uSkyLut: { value: sky.lut }, uSkyR: { value: sky.rough ?? sky.lut }, uSkyE: { value: new THREE.Color() }, uRefF: { value: 400 }, uVis: { value: 15000 },
        uRip: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uRipN: { value: 0 }, uGlowL: { value: new THREE.Vector4() }, uGlowC: { value: new THREE.Color(1, .82, .6) },
        uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSpeed: { value: 0 }, uWake: { value: 1 }, uHull: { value: 1 },
        uLampC: { value: new THREE.Color() }, uBerg: { value: new THREE.Vector4(0, 0, 1, 0) }, uNight: { value: 0 }, ...surge.uniforms
    };
    // malha polar centrada na câmera: anéis geométricos, sem costura até o horizonte
    const rings = tier === 'low' ? 190 : 330;
    const seg = tier === 'low' ? 256 : tier === 'medium' ? 416 : 512;
    const SECT = 16;                                                          // setores: só os que a câmera vê são desenhados
    const pos = new Float32Array((rings + 1) * (seg + 1) * 3);
    let k = 0;
    for (let i = 0; i <= rings; i++) {
        const r = i === 0 ? 0 : .6 * Math.pow(21000 / .6, (i - 1) / (rings - 1)) + i * .12;
        for (let j = 0; j <= seg; j++) {
            const a = j / seg * Math.PI * 2;
            pos[k++] = Math.cos(a) * r; pos[k++] = 0; pos[k++] = Math.sin(a) * r;
        }
    }
    const idx = [];
    // duas voltas de índices: qualquer sequência de setores vizinhos vira uma faixa contínua, em uma chamada só
    for (let k2 = 0; k2 < SECT * 2; k2++) for (let i = 0; i < rings; i++) for (let j = (k2 % SECT) * seg / SECT; j < (k2 % SECT + 1) * seg / SECT; j++) {
        const a = i * (seg + 1) + j;
        const b = a + seg + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const each = (f) => waves.sizes.map((l, i) => f(l.toFixed(3), i)).join('\n');
    const mat = new THREE.ShaderMaterial({
        uniforms: u,
        defines: { SG_W: surge.span.toFixed(1), SG_F: surge.near.toFixed(1), SG_C: surge.at, ...(tier === 'low' ? { LEVE: 1 } : {}), TAPS: tier === 'high' ? '5.' : '3.' },
        vertexShader: /* glsl */ `
            uniform vec2 uOff[${C}]; uniform sampler2D uDisp[${C}]; uniform float uSpeed, uHull; varying vec3 vW, vP; varying float vD, vH;
            ${HULL}
            ${surge.glsl}
            void main(){
                vec3 q = position + vec3(cameraPosition.x, 0., cameraPosition.z);
                float d0 = length(position.xz), sp = max(d0*.02, .05); vec3 w = vec3(0.);
                ${each((l, i) => `w += textureLod(uDisp[${i}], (q.xz + uOff[${i}])/${l}, max(0., log2(sp*${waves.n}./${l}))).xyz*(1. - smoothstep(${(+l * .6).toFixed(0)}., ${(+l * (i ? 4.5 : 2.4)).toFixed(0)}., d0));`)}
                // o casco amortece as ondas à sua volta
                float s = 134.53 - q.z, ax = abs(q.x), near = uHull*step(-4., s)*step(s, 268.)*exp(-max(0., ax - half_(s))*.35);
                w.xz *= 1. - near; w.y *= 1. - .6*near;
                float bw = uHull*bow_(s, ax, uSpeed);
                vec3 p = q + w; p.y += bw; vP = q;
                if (uSg > 0.) { p += textureLod(uSgW, sgUv(q.xz, SG_W), 0.).xyz; p.y += sgFoam(q.xz).z; }
                vH = p.y; vW = p; vD = length(p - cameraPosition);
                gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
            }`,
        fragmentShader: /* glsl */ `
            uniform float uTime, uAmp, uRefOn, uSpeed, uWake, uHull, uNight, uRefF, uVis; uniform int uRipN; uniform vec2 uOff[${C}], uFoamOff; uniform sampler2D uSlope[${C}], uFoamT, uRef, uSkyR; uniform vec3 uSun, uSunC, uSkyE, uLampC, uGlowC; uniform mat4 uRefM; uniform vec4 uBerg, uGlowL, uRip[32];
            varying vec3 vW, vP; varying float vD, vH;
            vec3 skyL(vec3 d, float lod){ d.y = max(d.y, .004); return textureLod(uSkyR, vec2(atan(d.z, d.x)*.15915494+.5, asin(min(d.y, 1.))*.31830989+.5), lod).rgb; }
            ${HULL}
            ${surge.glsl}
            vec4 mirror(vec3 R, float reach, float lod){ vec4 q = uRefM*vec4(vW.x + R.x*reach, max(.02, R.y*reach), vW.z + R.z*reach, 1.); vec2 uv = q.xy/q.w; vec2 e = smoothstep(vec2(0.), vec2(.03), uv)*smoothstep(vec2(0.), vec2(.03), 1. - uv); vec4 c = textureLod(uRef, clamp(uv, .001, .999), lod)*e.x*e.y*step(0., q.w); c.rgb = min(c.rgb, vec3(7.)); return c; }
            // probabilidade de uma faceta refletir a luz L, com a variância que os mips esconderam (Cox e Munk)
            float lobe(vec3 L, vec3 V, vec2 sl, float vs){ vec3 Hh = L + V; float hl = length(Hh); Hh /= max(1e-4, hl); vec2 hs = -Hh.xz/max(.02, Hh.y) - sl; float D = exp(-.5*dot(hs, hs)/vs)/(6.2831853*vs), Fh = .02 + .98*pow(1. - max(0., dot(Hh, V)), 5.); return min(D*Fh/(4.*max(.12, V.y)*pow(max(.15, Hh.y), 4.)), 60.); }
            void main(){
                vec3 V = normalize(cameraPosition - vW);
                vec2 p = vP.xz, fp = p + uFoamOff, gx = dFdx(fp), gy = dFdy(fp);
                vec3 big = texture2D(uFoamT, fp/1331.).rgb;
                float paws = mix(1., mix(.45, 1.25, smoothstep(.15, .85, big.g)), .8);          // rajadas: faixas mais lisas e mais crespas
                vec2 pw = p + (big.rb - .5)*150.*smoothstep(260., 1500., vD);                 // longe, a malha se distorce e a repetição some
                vec4 m = vec4(0.); float J = 1.;
                ${each((l, i) => `{ vec4 t = texture2D(uSlope[${i}], (pw + uOff[${i}])/${l}); float g = ${i ? 'paws' : '1.'}; m.xy += t.xy*g; m.z += max(0., t.z - dot(t.xy, t.xy))*g*g; J += (t.w - 1.)*${i < 2 ? '1.45' : '.3'}; }`)}
                float fine = exp(-vD*.018); { vec4 t = texture2D(uSlope[${C - 1}], (p.yx*vec2(1., -1.) + uOff[${C - 1}].yx*vec2(1., -1.))/3.1); m.xy += vec2(-t.y, t.x)*.8*paws*fine; m.z += .5*max(0., t.z)*(1. - fine) + .5*max(0., t.z - dot(t.xy, t.xy))*fine; }
                #ifndef LEVE
                if (vD < 26.) { float k = 1. - smoothstep(8., 26., vD); vec4 t = textureLod(uSlope[${C - 1}], (mat2(.8, .6, -.6, .8)*(p + uOff[${C - 1}]))/.83, .5*log2(max(1e-6, length(gx)*length(gy))) + ${Math.log2(waves.n / .83).toFixed(2)}); m.xy += t.xy*.6*paws*k; m.z += .3*max(0., t.z - dot(t.xy, t.xy))*k; }
                #endif

                // ---- esteira no referencial do navio
                float s = clamp(134.53 - vW.z, -40., 9000.), ax = abs(vW.x), foam = 0., aer = 0., hw = half_(s), v = uSpeed;
                if (uWake*v > .02) {
                    float back = max(0., s - 258.), w = 12. + back*.05 + (big.r - .5)*6.;
                    float core = (1. - smoothstep(w*.45, w, ax))*smoothstep(246., 268., s);
                    aer += core*exp(-back*.0011)*v;
                    foam += core*v*(1.15*exp(-back*.011) + .5*exp(-back*.0019));
                    float edge = exp(-sq((ax - w*.86)/(1.6 + back*.006)))*smoothstep(252., 290., s)*exp(-back*.0016); foam += edge*.5*v;
                    float d = ax - hw, lat = step(-1., s)*step(s, 266.);
                    float beat = texture2D(uFoamT, vec2(fp.y/61. , .3 + ax*.004)).g, skirt = (.7 + max(s, 0.)*.016)*(.25 + 1.5*beat); beat = mix(1., beat, smoothstep(6., 40., s)); foam += lat*v*(exp(-sq(max(0., d)/skirt))*(1. - .5*smoothstep(26., 130., s))*(.55 + .6*beat) + .42*exp(-max(0., d)/(2.5 + max(s, 0.)*.05))*(.3 + beat));
                    float b = d - (s*.2 + 1.2); foam += lat*v*v*exp(-b*b/(3. + max(s, 0.)*.35))*smoothstep(3., 14., s)*exp(-s*.011)*1.05;
                    foam += lat*v*.4*smoothstep(1., -1.5, b)*exp(-s*.012)*smoothstep(4., 20., s);
                    aer += lat*v*exp(-max(0., d)/(3. + max(s, 0.)*.03))*.55;
                    float e = 1.; vec2 g = vec2(bow_(s, ax + e, v) - bow_(s, ax - e, v), bow_(s + e, ax, v) - bow_(s - e, ax, v))*.5; m.xy += vec2(g.x*sign(vW.x), -g.y)*uHull;
                    // Kelvin: cúspides a 19,47°, com ondas divergentes de λ = 2πv²/g · cos²θ e transversais no eixo
                    float k0 = 9.81/pow(max(3., v*11.32), 2.), kx = s*.3536, cusp = exp(-sq((ax - kx)/(7. + max(s, 0.)*.05)))*smoothstep(40., 130., s)*exp(-s*.0013);
                    float ph = k0*1.5*(s*.816 + ax*.577); m.xy += vec2(sign(vW.x)*.577, -.816)*cos(ph)*cusp*.13*v;
                    m.y += cos(back*k0)*.045*v*(1. - smoothstep(.05, .34, ax/max(1., back + 20.)))*step(1., back)*exp(-back*.0016);
                }
                if (uHull > 0. && s > -2. && s < 264.) {
                    // linha d'água: marola que bate na chapa, sobe em menisco e deixa um fio de espuma interrompido
                    float d = max(0., ax - hw), lap = texture2D(uFoamT, vec2(fp.y/9.3, uTime*.021)).g; float still = 1. - smoothstep(.05, .35, v);
                    foam += uHull*still*(exp(-d*d/(.05 + .5*uAmp))*(.3 + uAmp)*smoothstep(.3, .75, lap) + exp(-d*1.4)*uAmp*.5);
                    m.x += sign(vW.x)*uHull*still*(-.35*exp(-d*5.) + .05*sin(d*7. - uTime*2.4)*exp(-d*.45)*smoothstep(.2, .7, lap));
                }
                // ---- naufrágio: a onda do casco, a espuma que ela carrega e o contato com as duas secções
                float bo = 0.;
                if (uSg > 0.) {
                    vec2 su = sgUv(p, SG_W); vec4 sw = textureLod(uSgW, su, 0.); vec2 st = textureLod(uSgT, su, 0.).xy; float jac = 1. + sw.w, e = 1.4;
                    vec4 sf = vec4(0.); m.xy += st/max(.45, jac);
                    if (max(abs(p.x - SG_C.x), abs(p.y - SG_C.y)) < SG_F*.5) {
                        sf = sgFoam(p);
                        #ifdef LEVE
                        m.xy += vec2(sgFoam(p + vec2(e, 0.)).z - sf.z, sgFoam(p + vec2(0., e)).z - sf.z)/e;
                        #else
                        m.xy += vec2(sgFoam(p + vec2(e, 0.)).z - sgFoam(p - vec2(e, 0.)).z, sgFoam(p + vec2(0., e)).z - sgFoam(p - vec2(0., e)).z)/(2.*e);
                        #endif
                    }
                    float steep = length(st), brk = smoothstep(.2, .42, steep)*smoothstep(.02, .35, sw.y);
                    if (sf.x + sf.y + sf.w > .006) {
                    vec2 run = mix(vec2(1.), vec2(.42, 1.35), 1. - smoothstep(26., 60., abs(uSgAct.w)));                            // na batida a espuma escorre de través, com a onda: fios em vez de manchas
                    float isle = textureGrad(uFoamT, fp*run/71. + .13, gx*run/71., gy*run/71.).g*.55 + textureGrad(uFoamT, (fp*run).yx/19. + uTime*.0016, (gx*run).yx/19., (gy*run).yx/19.).g*.45;          // a mancha se rasga em ilhas e canais: só água batida agora fica branca por inteiro
                    float fresh = 1. - exp(-sf.w*1.8); foam += (1. - exp(-sf.x/(1. + sf.x*.3)*mix(mix(.2, 1.8, smoothstep(.3, .72, isle)), 1.9, fresh)))*mix(.76, 1., fresh); aer += 1. - exp(-sf.y); bo = clamp(sf.y*.7 + sf.x*.3, 0., 1.); m.z += bo*.012;
                    }
                    foam += brk*.55*smoothstep(.35, .7, big.b + .25);
                    // linha d'água: menisco, marola que lambe a chapa e fio de espuma interrompido
                    float d = 99.; if (uSecOn.x > 0.) d = min(d, secD(0, vW)); if (uSecOn.y > 0.) d = min(d, secD(1, vW));
                    if (d < 16.) {
                        // o fio de espuma tem largura, falhas e franjas próprias: três escalas de ruído, nenhuma alinhada ao casco
                        float n1 = texture2D(uFoamT, fp/37. + uTime*.0021).g, n2 = texture2D(uFoamT, fp.yx/11.3 - uTime*.0043).g, n3 = texture2D(uFoamT, fp/3.9 + uTime*.011).g, wd = .25 + 2.6*n1*n1 + 1.1*uSgAct.z;
                        foam += uSgAct.y*(exp(-d*d/(wd*wd))*smoothstep(.34, .72, n1*.45 + n2*.35 + n3*.3) + exp(-d/(1.2 + 3.*n1))*(.12 + .4*uSgAct.z)*n2); aer += uSgAct.y*exp(-d*.4)*(.2 + .4*uSgAct.z);
                    }
                }
                float ice = uBerg.w > 0. ? uBerg.w*exp(-max(0., length((vW.xz - uBerg.xy)/uBerg.z) - .82)*5.) : 0.;
                // ---- anéis de remos, corpos e destroços
                if (uRipN > 0 && vD < 240.) for (int i = 0; i < 32; i++) {
                    if (i >= uRipN) break; vec4 r = uRip[i]; if (r.w <= 0.) continue;
                    vec2 q = vW.xz - r.xy; float d2 = dot(q, q), o = .75*r.z, w = .16 + .24*r.z; if (d2 > sq(o + w*2.4)) continue;
                    float d = sqrt(d2) + 1e-3, env = exp(-sq((d - o)/w))*r.w*exp(-r.z*.55)/(1. + .6*d); m.xy += q/d*cos((d - o)*6.2832/(.26 + .13*r.z))*env*.62; foam += r.w*.8*exp(-d2*5.)*exp(-r.z*1.8);
                }

                // cristas que dobram: espuma viva no topo e renda que fica para trás
                float cap = smoothstep(.6, .22, J)*smoothstep(.2, .5, uAmp); foam += cap*1.1 + smoothstep(.85, .45, J)*.36*smoothstep(.25, .6, uAmp);
                foam = clamp(foam, 0., 1.25); float lace = 0., bub = 1.;
                if (foam > .015) {
                    vec3 fa = textureGrad(uFoamT, fp/23., gx/23., gy/23.).rgb, fb = textureGrad(uFoamT, fp.yx/7.3 + .37, gx.yx/7.3, gy.yx/7.3).rgb; lace = fa.r*.62 + fb.r*.38; m.xy += (vec2(fb.g, fa.g) - .5)*bo*.9;
                    #ifndef LEVE
                    if (vD < 90.) { float k = 1. - smoothstep(30., 90., vD); vec3 fc = textureGrad(uFoamT, fp/1.7, gx/1.7, gy/1.7).rgb, fd = textureGrad(uFoamT, fp.yx/.47, gx.yx/.47, gy.yx/.47).rgb; lace += ((fc.r - .5)*.3 + (fd.r - .5)*.14)*k; bub = 1. - (1. - (.7 + .3*fc.b)*(.72 + .42*fd.b))*k; }
                    #endif
                }

                vec2 sl = m.xy*(1. - .35*clamp(aer, 0., 1.)); float var = m.z + .0005 + .01*clamp(aer, 0., 1.);
                float sig = sqrt(var);
                vec3 N = normalize(vec3(-sl.x, 1., -sl.y));
                // facetas viradas para longe não são vistas em ângulo rasante: a normal média pende para o observador
                float graze = 1. - max(0., V.y); vec3 Vh = normalize(vec3(V.x, 0., V.z) + 1e-5);
                N = normalize(N + Vh*sig*.75*graze*graze*graze); float ndv = dot(N, V); if (ndv < .03) { N = normalize(N + V*(.03 - ndv)); ndv = .03; }
                float F = .02 + .98*pow(1. - ndv, 5.*exp(-2.69*sig))/(1. + 22.7*pow(sig, 1.5));
                vec3 R = reflect(-V, N); R.y = abs(R.y) + sig*.22; R = normalize(R);
                float rl = max(0., log2(sig*46.)); vec3 col = skyL(R, rl)*.6 + skyL(normalize(R + vec3(0., sig*1.1, 0.)), rl + .7)*.4;
                float hide = 0.;
                if (uRefOn > 0.) {
                    float reach = clamp(max(ax - 14., 0.)*1.1 + 10., 10., 160.); vec4 pr = mirror(R, reach, 4.5);
                    if (pr.a + pr.r + pr.g + pr.b > .004) {
                        // facetas inclinadas ao longo da visada esticam o reflexo na vertical; o nível de mip cobre o vão entre elas
                        float st = sig*2.75/TAPS, lod = clamp(log2(max(1., 2.*st*uRefF)) - .9, 0., 5.), jt = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; vec4 rf = vec4(0.); float tw = 0.;
                        for (float i = .5 - TAPS*.5; i < TAPS*.5; i++) { float f = i + jt*.8, w = exp(-f*f*6./(TAPS*TAPS)); vec3 Ri = reflect(-V, normalize(N + Vh*f*st)); Ri.y = abs(Ri.y); rf += mirror(Ri, reach, lod)*w; tw += w; }
                        rf /= tw; col = col*(1. - rf.a) + rf.rgb; hide = rf.a;
                    }
                }
                // luz que entra, espalha e volta: azul-petróleo do Atlântico, com leite de bolhas na esteira
                vec3 E = uSkyE + uSunC*max(0., uSun.y)*.318;
                vec3 body = E*mix(vec3(.0035, .0145, .0235), vec3(.06, .19, .2), clamp(aer, 0., 1.)*.75);
                body += E*vec3(.03, .2, .2)*ice;
                float thru = pow(max(0., dot(uSun, -V)*.5 + .5), 4.)*max(0., vH + .1)*pow(max(0., .6 - .5*dot(uSun, N)), 2.)*exp(-vD*.004);
                body += uSunC*vec3(.004, .034, .03)*thru*(.6 + 1.6*smoothstep(.02, .35, uSun.y));
                body += uNight*vec3(.0003, .0008, .0013);
                vec3 c = body*(1. - F) + col*F;
                float vs = max(.00022, var*.5);
                if (uSun.y > .001) c += uSunC*min(18., lobe(uSun, V, sl, vs)*.7)*(1. - hide);
                float lit = max(.25, dot(N, uSun)); vec3 El = uSkyE*.8 + uSunC*lit*.3*max(0., sign(uSun.y)) + uStar*.318*max(.3, dot(N, uStarD));
                if (uGlowL.w > 0.) { vec3 G = uGlowL.xyz - vW; float g2 = dot(G, G); vec3 Lg = G/sqrt(g2), I = uGlowC*uGlowL.w/(g2 + 4.); c += I*(lobe(Lg, V, sl, max(vs, .0008)) + vec3(.004, .012, .016)*max(0., Lg.y)); El += I*.3*max(.2, dot(N, Lg)); }
                // ---- espuma: a cobertura escolhe quanto da renda aparece
                if (foam > .015) {
                    float far = smoothstep(120., 900., vD), cut = 1.04 - foam;
                    float mask = mix(smoothstep(cut - .07, cut + .13, lace), clamp(foam*.75, 0., 1.), far)*smoothstep(0., .06, foam);
                    vec3 fc = (El + uLampC*(vec3(.05, .06, .08) + vec3(.2)*exp(-max(0., ax - hw)*.3)))*mix(mix(.4, .3, uNight), .8, mix(smoothstep(cut, cut + mix(.4, .75, uNight), lace), smoothstep(.22, .78, lace), .75*clamp(foam, 0., 1.)*(1. - uNight)))*bub;
                    c = mix(c, fc, clamp(mask, 0., 1.)*mix(.94, .78, uNight));
                }
                // o ar entre a câmera e o horizonte: a linha se desfaz no céu, como contaram os vigias
                if (vD > 700.) c = mix(c, skyL(vec3(-V.x, .015, -V.z), 1.5), 1. - exp(-pow((vD - 700.)/uVis, 1.5)));
                gl_FragColor = vec4(c, 1.);
            }`
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);

    // ---- reflexo planar no plano y = 0
    const vcam = new THREE.PerspectiveCamera();
    const clip = new THREE.Vector4();
    const plane = new THREE.Plane();
    const qv = new THREE.Vector4();
    const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    const clear = new THREE.Color(0, 0, 0);
    const old = new THREE.Color();

    const sea = { wind: 5, fetch: 2e5, swell: .2 };
    const eye = new THREE.Vector3();
    const fw = new THREE.Vector3();
    const ray = new THREE.Vector3();
    /** Escolhe os setores da malha dentro do campo de visão. Olhando muito para cima ou para baixo, todos. */
    function sectors(camera) {
        camera.getWorldPosition(eye);
        const m = camera.matrixWorld, th = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1), per = seg / SECT * rings * 6, TAU = Math.PI * 2;
        fw.set(0, 0, -1).transformDirection(m);
        const yaw = Math.atan2(fw.z, fw.x);
        let lo = 0, hi = 0, all = Math.abs(Math.asin(fw.y)) + Math.atan(th * Math.hypot(1, camera.aspect)) > 1.4;
        for (const x of [-1, 1]) for (const y of [-1, 1]) {
            ray.set(x * th * camera.aspect, y * th, -1).transformDirection(m);
            const d = Math.atan2(Math.sin(Math.atan2(ray.z, ray.x) - yaw), Math.cos(Math.atan2(ray.z, ray.x) - yaw));
            lo = Math.min(lo, d); hi = Math.max(hi, d);
        }
        const pad = .12 + Math.min(.6, 1.2 / Math.max(1, eye.y));
        const w = TAU / SECT, a = (((yaw + lo - pad) % TAU) + TAU) % TAU, n = Math.ceil((a % w + hi - lo + pad * 2) / w);
        all ||= n >= SECT;
        geo.setDrawRange(all ? 0 : Math.floor(a / w) * per, (all ? SECT : n) * per);
    }

    // ---- anéis na água
    let slot = 0;
    let lastTime = null;
    /** Toque na superfície em (x, z): remada, corpo, destroço. Os anéis envelhecem e somem sozinhos. */
    function ripple(x, z, force = 1) { u.uRip.value[slot].set(x, z, 0, force); slot = (slot + 1) % 32; }
    function age() {
        const dt = lastTime === null ? 0 : Math.max(0, u.uTime.value - lastTime);
        lastTime = u.uTime.value;
        const l = u.uRip.value;
        let n = 0;
        for (let i = 0; i < 32; i++) { const q = l[i]; if (q.w <= 0) continue; q.z += dt; if (q.z > 7) { q.w = 0; continue; } n = i + 1; }
        u.uRipN.value = n;
    }

    // ---- altura da água no JS
    const half_ = (s) => (s < 0 || s > 262 ? 0 : 14.1 * smooth(0, 74, s) ** .72 * (1 - .82 * smooth(176, 264, s) ** 1.7));
    const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    function bow_(s, ax, v) {
        if (s < -6 || s > 900 || v < .02) return 0;
        const q = Math.max(s, 0), d = ax - half_(s), g = (x) => Math.exp(-x * x);
        const hug = Math.exp(-Math.max(0, d) * .55) * (1.05 * g((s - 8) / 8) - .42 * g((s - 62) / 40) + .3 * g((s - 150) / 42)), b = d - (s * .2 + 1.2);
        return (hug * smooth(-6, 4, s) + Math.exp(-b * b / (5 + q * .35)) * smooth(2, 16, s) * Math.exp(-s * .0075) * 1.05) * v * v;
    }
    const wv = new THREE.Vector3();
    /** Altura (m) da água desenhada em (x, z) do mundo. Se `out` vier, recebe também a inclinação: out.set(−dy/dx, 1, −dy/dz). */
    function heightAt(x, z, out) {
        const L = waves.sizes[0];
        let qx = x, qz = z;
        for (let i = u.uAmp.value < .3 ? 1 : 0; i < 2; i++) { waves.sample(qx, qz, u.uOff.value, wv); qx = x - wv.x; qz = z - wv.z; }
        waves.sample(qx, qz, u.uOff.value, wv);
        const s = 134.53 - z, ax = Math.abs(x), near = s > -4 && s < 268 ? u.uHull.value * Math.exp(-Math.max(0, ax - half_(s)) * .35) : 0;
        const d = Math.hypot(x - eye.x, z - eye.z), y = surge.surge(x, z) + wv.y * (1 - .6 * near) * (1 - smooth(L * .6, L * 2.4, d)) + u.uHull.value * bow_(s, ax, u.uSpeed.value);
        if (out) { const e = 1.5; out.set((heightAt(x - e, z) - heightAt(x + e, z)) / (2 * e), 1, (heightAt(x, z - e) - heightAt(x, z + e)) / (2 * e)).normalize(); }
        return y;
    }
    /** Um passo da simulação. O mapa desliza com o navio: cada malha guarda o deslocamento módulo o próprio tamanho. */
    function simulate() {
        u.uSkyE.value.copy(sky.ambient ?? sky.zenithColor ?? clear);
        const a = u.uAmp.value;
        sea.wind = 1.25 + a * 12;
        sea.fetch = 2e4 + a * 4e5;
        sea.swell = .012 + a * a * 2.4;
        waves.update(u.uTime.value, sea);
        age();
        const wrap = (v, l) => ((v % l) + l) % l;
        waves.sizes.forEach((l, i) => u.uOff.value[i].set(wrap(u.uFlow.value.x, l), wrap(u.uFlow.value.y, l)));
        u.uFoamOff.value.set(wrap(u.uFlow.value.x, 1331 * 23 * 7.3 * 1.9), wrap(u.uFlow.value.y, 1331 * 23 * 7.3 * 1.9));
    }

    function renderReflection(camera, hide) {
        simulate();
        surge.render();
        sectors(camera);
        u.uRefF.value = rt ? rt.height * .5 * camera.projectionMatrix.elements[5] : 0;
        if (!rt || camera.position.y < .1) { u.uRefOn.value = 0; return; }
        vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.near = camera.near; vcam.far = camera.far;
        vcam.projectionMatrix.copy(camera.projectionMatrix);
        const S = new THREE.Matrix4().makeScale(1, -1, 1);
        vcam.matrixAutoUpdate = false;
        vcam.matrixWorld.multiplyMatrices(S, camera.matrixWorld);
        // espelhar também o eixo Y da câmera mantém a orientação dos triângulos
        vcam.matrixWorld.multiply(S);
        vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
        vcam.matrixWorldAutoUpdate = false;
        u.uRefM.value.copy(bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
        plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -.12, 0)).applyMatrix4(vcam.matrixWorldInverse);
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const p = vcam.projectionMatrix;
        qv.set((Math.sign(clip.x) + p.elements[8]) / p.elements[0], (Math.sign(clip.y) + p.elements[9]) / p.elements[5], -1, (1 + p.elements[10]) / p.elements[14]);
        clip.multiplyScalar(2 / clip.dot(qv));
        p.elements[2] = clip.x; p.elements[6] = clip.y; p.elements[10] = clip.z + 1; p.elements[14] = clip.w;
        // no mar de vidro as estrelas também se refletem; com vento viram só claridade, que já vem do mapa do céu
        if (u.uAmp.value < .12 && u.uNight.value > .5) hide = hide.filter((o) => !o.isPoints);
        const vis = hide.map((o) => o.visible);
        hide.forEach((o) => { o.visible = false; });
        mesh.visible = false;
        const prev = renderer.getRenderTarget();
        const a = renderer.getClearAlpha();
        renderer.getClearColor(old);
        renderer.setRenderTarget(rt);
        renderer.setClearColor(clear, 0);
        renderer.clear();
        renderer.shadowMap.autoUpdate = false;                       // o reflexo usa a sombra do quadro anterior: refazer o mapa dobraria o custo
        renderer.render(scene, vcam);
        renderer.shadowMap.autoUpdate = true;
        renderer.setRenderTarget(prev);
        renderer.setClearColor(old, a);
        mesh.visible = true;
        hide.forEach((o, i) => { o.visible = vis[i]; });
        u.uRefOn.value = 1;
    }

    /** Para quem desloca vértices na GPU (gente, destroços): inclua `glsl`, some `glslUniforms` e chame seaY(xz). */
    const glsl = `uniform vec2 uOff[${C}]; uniform sampler2D uDisp[${C}];
        vec3 seaW(vec2 q){ return textureLod(uDisp[0], (q + uOff[0])/${waves.sizes[0].toFixed(3)}, 0.).xyz + textureLod(uDisp[1], (q + uOff[1])/${waves.sizes[1].toFixed(3)}, 0.).xyz; }
        float seaY(vec2 x){ return seaW(x - seaW(x).xz).y; }`;
    const glslUniforms = { uOff: u.uOff, uDisp: u.uDisp };

    // o espelho borra na vertical, então basta meia altura
    return { mesh, uniforms: u, renderReflection, waves, heightAt, surge: surge.surge, ripple, glsl, glslUniforms, setSize(w, h, k = .5) { rt?.setSize(Math.max(2, w * k | 0), Math.max(2, h * k * .62 | 0)); }, dispose() { rt?.dispose(); waves.dispose(); geo.dispose(); mat.dispose(); } };
}
