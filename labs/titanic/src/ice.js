/**
 * ice — icebergs, campo de gelo do amanhecer e a parte submersa vista através da água.
 *
 * Gelo de geleira é branco porque as bolhas espalham a luz antes que ela penetre. Onde o caminho é longo (gretas, concavidades)
 * ou não há bolhas (veios recongelados), a água absorve o vermelho e sobra o azul. O mapa `m` guarda isso por texel:
 * R = oclusão, G = azul, B = crista fina, por onde a luz atravessa. Normais no espaço do objeto, iguais em todos os níveis de detalhe.
 *
 * Água: a parte submersa é desenhada na profundidade aparente, d' = d·cosθ/√(n² − sen²θ) com n = 1,333, e perde cor por
 * Beer-Lambert. Assim ela aparece de cima, some em ângulo rasante e não exige que o mar seja transparente.
 */
import * as THREE from 'three';
import { tex } from './assets.js?v=7';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Fileira de janelas acesas do navio: (z da proa, z da popa, potência). */
export const iceLamp = { value: new THREE.Vector4() };
/** Uniformes comuns a todo o gelo. uNight 0–1, uRed: tinta do casco no esporão depois do choque, uHaze: distância da névoa (m). */
export const iceU = { uNight: { value: 0 }, uRed: { value: 0 }, uHaze: { value: 14000 }, uHazeC: { value: new THREE.Color(0, 0, 0) } };

const cache = {};
function material(name) {
    if (cache[name]) return cache[name];
    const get = (f) => { const t = tex(f); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7, normalMap: get(`ice-${name}-n`), normalMapType: THREE.ObjectSpaceNormalMap });
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, iceU, { uLamp: iceLamp, uMask: { value: get(`ice-${name}-m`) }, uGrain: { value: tex('ice-grain') } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIP, vIW; varying vec2 vIU; varying mat3 vIM;')
            .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(position + vec3(0., 4., 0.));')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                mat4 iceM = modelMatrix;
                #ifdef USE_INSTANCING
                    iceM = modelMatrix*instanceMatrix;
                #endif
                vIP = position; vIU = uv; vIW = (iceM*vec4(position, 1.)).xyz; vIM = mat3(normalize(iceM[0].xyz), normalize(iceM[1].xyz), normalize(iceM[2].xyz));`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                uniform sampler2D uMask, uGrain; uniform vec4 uLamp; uniform float uNight, uRed, uHaze; uniform vec3 uHazeC;
                varying vec3 vIP, vIW; varying vec2 vIU; varying mat3 vIM; float iceAO, iceWet, iceBlue, iceThin; vec3 iceN;`)
            .replace('#include <color_fragment>', `
                vec3 im = texture2D(uMask, vIU).rgb; iceAO = im.r; iceThin = im.b;
                iceN = normalize(texture2D(normalMap, vIU).xyz*2. - 1.);
                float idist = length(cameraPosition - vIW), near = exp(-idist*.011);
                vec3 iw = pow(abs(iceN), vec3(5.)); iw /= iw.x + iw.y + iw.z;
                vec3 gx = texture2D(uGrain, vIP.zy*.41).rgb, gy = texture2D(uGrain, vIP.xz*.41).rgb, gz = texture2D(uGrain, vIP.xy*.41).rgb;
                float gb = gx.b*iw.x + gy.b*iw.y + gz.b*iw.z;
                float broad = texture2D(uGrain, vIP.xz*.013 + vIP.y*.017).b;
                iceBlue = im.g; iceWet = smoothstep(1.7, .25, vIW.y + (broad - .5)*1.6);
                iceN = normalize(iceN + (vec3(0., gx.g - .5, gx.r - .5)*iw.x + vec3(gy.r - .5, 0., gy.g - .5)*iw.y + vec3(gz.r - .5, gz.g - .5, 0.)*iw.z)*1.15*near*(1. - .8*max(iceWet, smoothstep(.5, .9, iceBlue))));
                // bolhas (branco) → gelo denso (ciano) → gelo limpo (azul)
                vec3 ia = mix(vec3(.87, .905, .925), vec3(.50, .74, .83), smoothstep(.06, .52, iceBlue));
                ia = mix(ia, vec3(.13, .40, .56), smoothstep(.46, .98, iceBlue));
                ia *= .93 + .16*(gb - .5)*(.35 + near) + .1*(broad - .5);
                ia = mix(ia, ia*vec3(.52, .74, .78), iceWet);
                float rp = uRed*exp(-pow((vIP.z - 21.)/7., 2.))*smoothstep(18., 22., vIP.x)*smoothstep(1.5, .1, vIW.y + (gb - .5)*1.6)*smoothstep(.42, .62, texture2D(uGrain, vec2(vIP.z*.02, vIP.y*.31)).b);
                ia = mix(ia, vec3(.30, .07, .045), rp*.7);
                diffuseColor.rgb = ia;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.78, .26, smoothstep(.45, .95, iceBlue)), .07, iceWet);')
            .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mat3(viewMatrix)*(vIM*iceN)); nonPerturbedNormal = normal;')
            .replace('#include <normal_fragment_maps>', '')
            .replace('#include <aomap_fragment>', `
                // oclusão colorida: a sombra dentro do gelo recebe luz que atravessou as paredes
                vec3 ic = mix(vec3(iceAO), vec3(1.), vec3(.03, .17, .25)*(1. - iceAO));
                // sem lua, "uma massa escura, com uma franja branca só no topo" (Lee): o céu só alcança o que olha para cima
                float fringe = mix(.5, 1., smoothstep(-.1, .95, (vIM*iceN).y + iceThin*.45)*smoothstep(1., 9., vIW.y)); fringe = mix(1., fringe, uNight);
                reflectedLight.indirectDiffuse *= ic*mix(vec3(1.), vec3(.80, .97, 1.12), clamp(1.15 - iceAO*.6, 0., 1.))*mix(1., .85, uNight)*fringe;
                // claridade fria que atravessa o gelo: sem ela o bloco escuro parece rocha
                reflectedLight.indirectDiffuse += vec3(.019, .030, .037)*(.25 + .75*iceAO + iceThin)*uNight;
                // luz que voltou da parte submersa, turquesa, no entalhe das ondas
                reflectedLight.indirectDiffuse += irradiance*RECIPROCAL_PI*vec3(.04, .30, .36)*smoothstep(3.2, .2, vIW.y)*(.35 + .65*(1. - iceAO))*mix(1., .4, uNight); reflectedLight.indirectSpecular *= iceAO*iceAO*mix(1., .7, uNight);
                reflectedLight.directDiffuse *= mix(.7, 1., iceAO)*mix(1., .3, uNight)*fringe; reflectedLight.directSpecular *= iceAO;
                #if NUM_DIR_LIGHTS > 0
                { vec3 L = directionalLights[0].direction, Lc = directionalLights[0].color*mix(1., .25, uNight); float nl = dot(normal, L);
                  // meia-luz azulada na borda da sombra e brilho das cristas finas contra o sol
                  float w = clamp((nl + .42)/1.42, 0., 1.) - clamp(nl, 0., 1.);
                  reflectedLight.directDiffuse += Lc*diffuseColor.rgb*RECIPROCAL_PI*w*vec3(.16, .38, .5)*iceAO;
                  float bk = pow(clamp(dot(-L, normalize(vViewPosition))*.5 + .5, 0., 1.), 3.)*iceThin*(1. - clamp(nl, 0., 1.));
                  reflectedLight.directDiffuse += Lc*vec3(.05, .13, .16)*bk; }
                #endif
                // o bloco inteiro difunde a luz rasante do sol: laranja vira rosa
                { float l = dot(reflectedLight.directDiffuse, vec3(.3, .55, .15)); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, l*vec3(1.12, .96, .98), .5*(1. - uNight)); }
                // luz quente das janelas: linha de lâmpadas ao longo do costado
                if (uLamp.z*uLamp.w > .001) {
                  vec3 nw = vIM*iceN, sum = vec3(0.);
                  for (int k = 0; k < 3; k++) {
                    vec3 lp = vec3(-13.8, k == 0 ? 12.5 : 16.5, clamp(vIW.z + float(k - 1)*13., uLamp.y, uLamp.x)) - vIW; float ld = length(lp);
                    float wrap = max(0., (dot(nw, lp/ld) + .45)/1.45); sum += vec3(.96, .88, .78)*wrap*wrap/(ld*ld*.035 + ld*.5 + 7.)*smoothstep(190., 20., ld);
                  }
                  reflectedLight.directDiffuse += diffuseColor.rgb*sum*uLamp.z*uLamp.w*(.35 + .65*iceAO)*.62;
                }`)
            .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uHazeC, 1. - exp(-idist/uHaze));\n#include <opaque_fragment>');
    };
    return cache[name] = m;
}

/** Parte submersa vista de cima. `sea` são os uniformes do mar: céu, sol e ondulação saem de lá. */
function footMaterial(sea) {
    const own = { uSkyLut: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uAmp: { value: 0 }, uTime: { value: 0 } };
    const u = Object.fromEntries(Object.entries(own).map(([k, v]) => [k, sea?.[k] ?? v]));
    return new THREE.ShaderMaterial({
        uniforms: { ...u, uLamp: iceLamp, uNight: iceU.uNight, uRed: iceU.uRed, uGrain: { value: tex('ice-grain') } },
        transparent: true, depthWrite: true,
        vertexShader: /* glsl */ `
            uniform float uTime, uAmp; varying vec3 vW, vN, vQ, vP;
            void main(){
                mat4 iceM = modelMatrix;
                #ifdef USE_INSTANCING
                    iceM = modelMatrix*instanceMatrix;
                #endif
                vec3 w = (iceM*vec4(position, 1.)).xyz; float d = max(0., -w.y);
                vP = position; vW = w; vN = normalize(mat3(iceM)*normal);
                vec3 v = w - cameraPosition; float cs = clamp(-v.y/length(v), 0., 1.), ap = cs/sqrt(1.7769 - (1. - cs*cs));
                vec3 a = w; if (w.y < 0.) a.y = -d*ap;
                a.xz += vec2(sin(w.z*.55 + uTime*1.3 + d*.4), cos(w.x*.5 + uTime*1.1 + d*.5))*min(d, 9.)*.028*(.25 + uAmp*2.);
                vec4 c = projectionMatrix*viewMatrix*vec4(a, 1.);
                // profundidade do ponto em que o olhar fura a superfície: o navio tapa, o mar não
                float h = .1 + uAmp*.9 - d*.004, k = (cameraPosition.y - h)/max(.01, cameraPosition.y - a.y);
                vQ = cameraPosition + (a - cameraPosition)*min(k, 1.);
                vec4 q = projectionMatrix*viewMatrix*vec4(vQ, 1.);
                c.z = q.z/q.w*c.w; gl_Position = cameraPosition.y < .6 ? vec4(2., 2., 2., 1.) : c;
            }`,
        fragmentShader: /* glsl */ `
            uniform sampler2D uSkyLut, uGrain; uniform vec3 uSun, uSunC; uniform vec4 uLamp; uniform float uAmp, uNight, uRed; varying vec3 vW, vN, vQ, vP;
            vec3 skyAt(vec3 d){ return textureLod(uSkyLut, vec2(atan(d.z, d.x)*.15915494 + .5, asin(clamp(d.y, -1., 1.))*.31830989 + .5), 0.).rgb; }
            void main(){
                float d = max(0., -vW.y); vec3 V = normalize(cameraPosition - vQ), N = normalize(vN);
                float path = d/max(.62, sqrt(1. - (1. - V.y*V.y)/1.7769));
                vec3 g = texture2D(uGrain, vP.xz*.045 + vP.y*.03).rgb, K = vec3(.36, .082, .068);
                vec3 E = skyAt(vec3(0., 1., 0.)) + uSunC*max(0., uSun.y)*.318*(.4 + .6*clamp(dot(N, normalize(uSun + vec3(0., 1.2, 0.))), 0., 1.));
                { vec3 lp = vec3(-14., 13., clamp(vW.z, uLamp.y, uLamp.x)) - vW; float ld = length(lp); E += vec3(.96, .88, .78)*uLamp.z*uLamp.w*1.1/(ld*ld*.035 + ld*.5 + 7.)*step(.001, uLamp.z); }
                vec3 alb = mix(vec3(.72, .84, .88), vec3(.4, .7, .78), g.b)*(.55 + .45*clamp(N.y + .45, 0., 1.));
                alb = mix(alb, vec3(.3, .07, .045), uRed*.75*exp(-pow((vP.z - 22.)/9., 2.))*smoothstep(21., 26., vP.x)*smoothstep(.4, .6, g.b));
                vec3 T = exp(-K*(path + d*.9)); float Ta = max(max(T.r, T.g), T.b);
                float sig = sqrt(.0011 + uAmp*.02), F = .02 + .98*pow(1. - clamp(V.y, 0., 1.), 5.*exp(-2.69*sig))/(1. + 22.7*pow(sig, 1.5));
                float a = (1. - F)*Ta*smoothstep(26., 12., d)*smoothstep(.3, -.5, vW.y); if (a < .004) discard;
                gl_FragColor = vec4(alb*E*T/Ta, a);
            }`
    });
}

const meshOf = (root, name) => { let g = null; const n = root.getObjectByName(name); n?.updateWorldMatrix(true, true); n?.traverse((o) => { g ??= o.isMesh ? o : null; }); return g; };

/** Geometria em metros, pronta para instanciar (desfaz a quantização do nó). */
function metres(mesh) {
    const g = new THREE.BufferGeometry();
    if (mesh.geometry.index) g.setIndex(mesh.geometry.index);
    for (const [k, a] of Object.entries(mesh.geometry.attributes)) {
        const o = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) o[i * a.itemSize + c] = a.getComponent(i, c);
        g.setAttribute(k, new THREE.BufferAttribute(o, a.itemSize));
    }
    g.attributes.position.applyMatrix4(mesh.matrixWorld);
    g.computeBoundingSphere();
    return g;
}

/**
 * Todo o gelo da cena. root = ice.glb; sea = sea.uniforms.
 *   berg      grupo do iceberg do Titanic (LOD e parte submersa): posicione e gire o grupo
 *   showField(on)   campo do amanhecer
 *   update(camera, { night, red, haze })   troca níveis de detalhe e luz; chame a cada quadro antes de desenhar
 *   chips, floes    geometrias das lascas e placas
 */
export function createIce(root, scene, { tier = 'high', sea = null } = {}) {
    const geo = {};
    const G = (n) => geo[n] ??= metres(meshOf(root, n));
    const foot = footMaterial(sea);
    const low = tier === 'low';

    // ---- o iceberg da colisão
    const berg = new THREE.Group();
    const lods = [0, 1, 2].map((i) => {
        if (i === 0 && low) return null;
        const m = new THREE.Mesh(G(`berg_a${i}`), material('a'));
        m.castShadow = m.receiveShadow = true;
        berg.add(m);
        return m;
    });
    const under = new THREE.Mesh(G('foot_a'), foot);
    under.renderOrder = 6;
    berg.add(under);
    scene.add(berg);

    // ---- campo: grandes a 0,5–7 km, blocos soltos perto e a banquisa a oeste (à frente da proa, que aponta para 266°)
    const field = new THREE.Group();
    field.visible = false;
    scene.add(field);
    const rnd = (() => { let s = 1912; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    const LARGE = [['b', -900, 1500, 1.25, 0], ['c', 760, 2300, 1.7, 1.3], ['b', 400, 660, .85, 1.9], ['c', -470, -640, .62, 3.2], ['a', 1900, 600, 1.35, 2.6], ['c', -2300, -700, 1.6, 3.9], ['b', 1200, -1900, 1.5, 5.2], ['a', -1500, 3600, 1.7, .6], ['a', -2700, 1700, 1.5, 4.4], ['b', 2600, 2100, 1.6, 2.2], ['b', -640, 4700, 1.8, 3], ['c', 2100, 4600, 2, .4], ['a', 3700, -900, 1.9, 5], ['b', -3500, -2500, 1.7, 1], ['c', -4300, 3200, 2.1, 2], ['a', 420, -3900, 1.6, 3.6], ['b', 4600, 3500, 2, 4.8], ['c', -1200, -5200, 2.2, .9]];
    const nb = low ? 6 : tier === 'medium' ? 14 : LARGE.length;
    const list = LARGE.filter((q) => root.getObjectByName(`berg_${q[0]}0`)).slice(0, nb).map(([k, x, z, s, r]) => ({ k, p: new THREE.Vector3(x, 0, z), s, m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), new THREE.Vector3(s, s * (.9 + .2 * Math.sin(r * 7)), s)) }));
    const inst = (g, m, n, parent = field) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; parent.add(i); return i; };
    const sets = {};
    for (const k of 'abc') {
        const n = list.filter((q) => q.k === k).length;
        if (!n) continue;
        const far = k === 'a' ? 2 : 1;
        sets[k] = { near: inst(G(`berg_${k}${far - 1}`), material(k), n), far: inst(G(`berg_${k}${far}`), material(k), n), under: inst(G(`foot_${k}`), foot, n) };
        sets[k].under.renderOrder = 6;
    }
    const chipMat = chipMaterial();
    const floeMat = chipMaterial();
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3();
    const scatter = (g, n, f, mat) => {
        const i = inst(g, mat, n);
        for (let k = 0; k < n; k++) { f(); i.setMatrixAt(k, m4.compose(v4, q4.setFromEuler(e4), s4)); }
        i.count = n;
        return i;
    };
    const grow = low ? 24 : 110;
    const lie = [0, 1, 2, 3].map((c) => scatter(G(`chip_${c}`), Math.ceil(grow / 4), () => {
        const a = rnd() * 6.283, r = 170 + rnd() ** 1.6 * 1500, s = 1 + rnd() ** 3 * 9;
        v4.set(Math.cos(a) * r, -s * .1, Math.sin(a) * r); e4.set(rnd() * 6, rnd() * 6, rnd() * 6); s4.set(s * (1 + rnd() * .7), s * (.5 + rnd() * .5), s);
    }, chipMat));
    const nf = low ? 72 : tier === 'medium' ? 300 : 400;
    const pack = [0, 1, 2].map((c) => scatter(G(`floe_${c}`), Math.ceil(nf / 3), () => {
        const u = rnd(), r = 2500 + u * u * 5200, a = (rnd() - .5) * 2.3, s = (9 + rnd() ** 2 * 34) * (1 + u * 1.6);
        v4.set(Math.sin(a) * r, .04, Math.cos(a) * r); e4.set(0, rnd() * 6.28, 0); s4.set(s * 1.3, 9 + rnd() * 9, s);
    }, floeMat));
    void lie; void pack;

    const cam = new THREE.Vector3();
    const seen = new THREE.Vector3(1e9, 0, 0);
    function sortField() {
        const c = {};
        for (const k in sets) c[k] = [0, 0, 0];
        for (const b of list) {
            const s = sets[b.k], n = c[b.k], d = cam.distanceTo(b.p) / b.s;
            if (d < (low ? 90 : 460)) s.near.setMatrixAt(n[0]++, b.m); else s.far.setMatrixAt(n[1]++, b.m);
            if (d < 700) s.under.setMatrixAt(n[2]++, b.m);
        }
        for (const k in sets) ['near', 'far', 'under'].forEach((l, i) => { sets[k][l].count = c[k][i]; sets[k][l].visible = c[k][i] > 0; sets[k][l].instanceMatrix.needsUpdate = true; });
    }
    function update(camera, { night = 0, red = 0, haze = 14000, hazeColor = null } = {}) {
        iceU.uNight.value = clamp((night - .55) / .45); iceU.uRed.value = red; iceU.uHaze.value = haze;
        if (hazeColor) iceU.uHazeC.value.copy(hazeColor);
        camera.getWorldPosition(cam);
        const zoom = Math.tan(camera.fov * Math.PI / 360) / .4;
        if (berg.visible) {
            const d = cam.distanceTo(berg.position) * zoom, k = d < (tier === 'high' ? 330 : 210) && !low ? 0 : d < 900 ? 1 : 2;
            lods.forEach((m, i) => { if (m) m.visible = i === k; });
            under.visible = d < 900;
        }
        if (field.visible && seen.distanceToSquared(cam) > 900) { seen.copy(cam); sortField(); }
    }
    return { berg, field, foot, update, showField(on) { if (on !== field.visible) { field.visible = on; seen.set(1e9, 0, 0); } }, chips: [0, 1, 2, 3].map((i) => G(`chip_${i}`)), floes: [0, 1, 2].map((i) => G(`floe_${i}`)) };
}

/** Lasca recém-partida: faces planas, molhadas, com o azul de dentro. */
let chipM = null;
export function chipMaterial() {
    if (chipM) return chipM;
    chipM = new THREE.MeshStandardMaterial({ color: 0xcfe3ea, roughness: .24, flatShading: true });
    chipM.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, iceU, { uLamp: iceLamp, uGrain: { value: tex('ice-grain') } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIW, vIP;').replace('#include <begin_vertex>', `#include <begin_vertex>
            mat4 iceM = modelMatrix;
            #ifdef USE_INSTANCING
                iceM = modelMatrix*instanceMatrix;
            #endif
            vIP = position; vIW = (iceM*vec4(position, 1.)).xyz;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; uniform vec4 uLamp; uniform float uNight, uHaze; uniform vec3 uHazeC; varying vec3 vIW, vIP;')
            .replace('#include <color_fragment>', `
                vec3 cn = abs(cross(dFdx(vIP), dFdy(vIP))); vec2 cu = cn.x > max(cn.y, cn.z) ? vIP.zy : cn.y > cn.z ? vIP.xz : vIP.xy;   // face plana: projeta pelo eixo dominante
                float g = texture2D(uGrain, cu*.9).b, k = texture2D(uGrain, cu*.21 + .3).b;
                diffuseColor.rgb = mix(vec3(.8, .88, .91), vec3(.5, .73, .81), smoothstep(.25, .9, k))*(.84 + .32*g);`)
            .replace('#include <aomap_fragment>', `
                reflectedLight.indirectDiffuse *= mix(1., .8, uNight); reflectedLight.directDiffuse *= mix(1., .7, uNight);
                { float l = dot(reflectedLight.directDiffuse, vec3(.3, .55, .15)); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, l*vec3(1.12, .96, .98), .5*(1. - uNight)); }
                if (uLamp.z*uLamp.w > .001) { vec3 lp = vec3(vIW.x + 1.5, vIW.y + 9., clamp(vIW.z, uLamp.y, uLamp.x)) - vIW; float ld = length(lp); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.96, .88, .78)*uLamp.z*uLamp.w*(.4 + .6*max(0., dot(normalize(cross(dFdx(vIW), dFdy(vIW))), lp/ld)))*2.2/(ld + 14.); }`)
            .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uHazeC, 1. - exp(-length(cameraPosition - vIW)/uHaze));\n#include <opaque_fragment>');
    };
    return chipM;
}

/** Compatibilidade com quem ainda monta um iceberg avulso. */
export function createBerg(root, name, scene) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(metres(meshOf(root, `berg_${name}0`) ?? meshOf(root, `berg_${name}`)), material(name));
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    scene.add(g);
    return g;
}
