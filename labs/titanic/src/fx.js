/** fx — fumaça, vapor, borrifo, foguetes e bolhas. Partículas analíticas: a posição depende só do tempo, então funcionam em qualquer velocidade da simulação. */
import * as THREE from 'three';
import { tex } from './assets.js?v=7';

/**
 * Pluma: n partículas de vida `life` s, nascidas em `origins` (até 4 pontos do mundo).
 * p(a) = o + v·a + ½·g·a² + vento·a·(1 − e^(−a/3)) + turbulência(a)
 */
export function createPlume({ n = 160, life = 12, size = [3, 16], color = 0x2a2826, alpha = .5, vel = [0, 5, 0], spread = 1.2, gravity = 0, wind = 1, additive = false, lit = 1, order = 20 } = {}) {
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { seed[i * 4] = i / n; seed[i * 4 + 1] = Math.random(); seed[i * 4 + 2] = Math.random(); seed[i * 4 + 3] = i % 4; }
    q.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    q.instanceCount = n;
    const u = {
        uT: { value: 0 }, uLife: { value: life }, uSize: { value: new THREE.Vector2(...size) }, uCol: { value: new THREE.Color(color) }, uA: { value: alpha }, uVel: { value: new THREE.Vector3(...vel) }, uSpread: { value: spread }, uG: { value: gravity }, uWind: { value: new THREE.Vector3() }, uWk: { value: wind },
        uO: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uW: { value: new THREE.Vector4(1, 1, 1, 1) }, uTex: { value: tex('foam_d') }, uLight: { value: new THREE.Color(1, 1, 1) }, uLit: { value: lit }
    };
    const m = new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: /* glsl */ `
            attribute vec4 seed; uniform float uT, uLife, uSpread, uG, uWk, uA; uniform vec2 uSize; uniform vec3 uVel, uWind, uO[4]; uniform vec4 uW; varying vec2 vUv; varying float vA; varying vec4 vS;
            void main(){
                float k = fract(seed.x + uT/uLife), a = k*uLife, s1 = seed.y*6.283, s2 = seed.z;
                int i = int(seed.w + .5);
                float w = i==0?uW.x:i==1?uW.y:i==2?uW.z:uW.w;
                vec3 o = uO[i];
                vec3 d = vec3(cos(s1), 0., sin(s1))*sqrt(s2)*uSpread;
                vec3 p = o + uVel*a*(1. - .25*k) + d*(.35 + a*.32) + vec3(0., .5*uG*a*a, 0.) + uWind*uWk*a*(1. - exp(-a/3.));
                p += vec3(sin(a*.7 + s1), cos(a*.5 + s1*2.)*.5, sin(a*.6 + s1*3.))*a*.06*uSize.x*.5;
                float sz = mix(uSize.x, uSize.y, pow(k, .75))*(.75 + .5*s2);
                vec4 mv = viewMatrix*vec4(p, 1.);
                float r = s1 + a*.12*(s2 - .5), c = cos(r), s = sin(r);
                mv.xy += mat2(c, s, -s, c)*position.xy*sz;
                gl_Position = projectionMatrix*mv; vUv = position.xy*.5 + .5; vS = vec4(c, s, s1, k);
                vA = uA*w*smoothstep(0., .05, k)*pow(1. - k, 1.3);
            }`,
        fragmentShader: /* glsl */ `
            uniform sampler2D uTex; uniform vec3 uCol, uLight; uniform float uLit; varying vec2 vUv; varying float vA; varying vec4 vS;
            // volutas: a borda do disco é roída por ruído fractal e o relevo do ruído recebe luz de cima
            void main(){
                vec2 q = vUv*2. - 1., o = vec2(vS.z*.37, vS.z*.71); float r = length(q); if (r > 1.) discard;
                float n = texture2D(uTex, vUv*.21 + o).g, f = texture2D(uTex, vUv*.55 + o.yx).g;
                float a = smoothstep(.02, .8, 1. - r + (n - .5)*1.1 + (f - .5)*.45 - .1 - .22*vS.w)*(1. - r*r)*vA; if (a < .004) discard;
                vec2 up = vec2(vS.y, vS.x)*.03; float g = (texture2D(uTex, vUv*.21 + o - up*.4).g - n)*2.2 + (texture2D(uTex, (vUv - up)*.55 + o.yx).g - f)*.9;
                float lit = clamp(.86 + g + .3*(q.y*vS.x + q.x*vS.y), .3, 1.6);
                gl_FragColor = vec4(uCol*mix(vec3(1.), uLight*lit, uLit), a);
            }`
    });
    const mesh = new THREE.Mesh(q, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return { mesh, u, set(t, origins, weights, wind, light) {
        u.uT.value = t;
        origins.forEach((o, i) => u.uO.value[i].copy(o));
        weights.forEach((w, i) => u.uW.value.setComponent(i, w));
        if (wind) u.uWind.value.copy(wind);
        if (light) u.uLight.value.copy(light);
        mesh.visible = weights.some((w) => w > .01);
    } };
}

/**
 * Sinais de socorro: morteiro de ponte da White Star. O projétil sobe a ~215 m em 6 s, estoura com um tiro seco
 * e solta doze estrelas brancas que descem devagar. uA = segundos desde o disparo; b = desde o estouro.
 */
export function createRockets(times, tier) {
    const TRAIL = tier === 'low' ? 60 : 140;
    const STARS = 12;
    const SPARKS = tier === 'low' ? 50 : 120;
    const n = 2 + TRAIL + STARS * 6 + SPARKS;
    const dir = new Float32Array(n * 3);
    const kind = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
        let k = 0;
        let r = 0;
        let j = 0;
        if (i < 2) k = i;
        else if (i < 2 + TRAIL) { k = 2; r = (i - 2) / TRAIL; v.randomDirection(); } else if (i < 2 + TRAIL + STARS * 6) {
            // cada estrela é uma cabeça e cinco pontos de rastro
            const s = i - 2 - TRAIL;
            k = 3;
            j = s % 6;
            r = Math.floor(s / 6) / STARS;
            if (!j) v.setFromSphericalCoords(.85 + .3 * Math.random(), Math.acos(1 - 1.5 * (r + .5 / STARS)), r * STARS * 2.4);
        } else { k = 4; v.randomDirection().multiplyScalar(.4 + .9 * Math.random()); }
        dir.set([v.x, v.y, v.z], i * 3);
        kind.set([k, r, j], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(kind, 3));
    const u = { uA: { value: 0 }, uH: { value: 800 }, uFrom: { value: new THREE.Vector3() } };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
        vertexShader: `attribute vec3 aK; uniform float uA, uH; uniform vec3 uFrom; varying vec3 vC; varying float vS;
            float rise(float t) { return 215.*(1. - pow(1. - clamp(t/6., 0., 1.), 1.8)); }
            void main() {
                float b = uA - 6., sz = 0., k = aK.x; vec3 w = uFrom; vC = vec3(0.); vS = 0.;
                if (k < .5) { w.y += rise(uA); sz = b < 0. ? 5. : 0.; vC = vec3(9., 7.4, 5.); vS = 1.; }
                else if (k < 1.5) { w.y += 215.; if (b > 0.) { sz = 46. + 60.*exp(-b*3.); vC = vec3(5., 4.8, 4.4)*(3.*exp(-b*7.) + .5*exp(-b*.5)); vS = 1.; } }
                else if (k < 2.5) { float e = aK.y*5.9, l = uA - e; if (l > 0. && l < 2.4) { w.y += rise(e) - l*l*1.6; w += position*l*1.3; w.x += l*.8; sz = 1.1; vC = mix(vec3(7., 4.6, 2.), vec3(1.4, .3, .05), l/2.4)*(1. - l/2.4); } }
                else if (k < 3.5) { float c = b - aK.z*.13; if (c > 0. && c < 8.) { w.y += 215.; w += position*34.*(1. - exp(-c*1.5)); w.y -= 5.2*(c - (1. - exp(-c*.9))/.9); w.x += c*1.2; sz = aK.z < .5 ? 3.4 : 1.8; vC = vec3(9., 8.8, 8.4)*(1. - smoothstep(5.5, 8., c))*(aK.z < .5 ? 1. : .3*(1. - aK.z/6.)); } }
                else if (b > 0. && b < 1.7) { w.y += 215. - b*b*4.; w += position*48.*(1. - exp(-b*2.6)); sz = 1.2; vC = vec3(8., 7., 5.5)*pow(1. - b/1.7, 2.); }
                vec4 mv = viewMatrix*vec4(w, 1.); gl_Position = projectionMatrix*mv;
                float px = sz*uH*projectionMatrix[1][1]*.5/max(1., -mv.z);
                gl_PointSize = sz > 0. ? clamp(px, 2., 420.) : 0.; vC *= min(1., .35 + px/3.); if (sz <= 0.) gl_Position = vec4(2., 2., 2., 1.);
            }`,
        fragmentShader: 'varying vec3 vC; varying float vS; void main() { float d = 2.*length(gl_PointCoord - .5), f = max(0., 1. - d); gl_FragColor = vec4(vC*(vS > .5 ? f*f*f*.5 + .012*f*f/(d*d + .006) : f*f*2.), 0.); }'
    }));
    pts.frustumCulled = false;
    pts.renderOrder = 30;
    pts.visible = false;
    return {
        pts,
        /** `flare`: luz pontual partilhada com a quebra. Devolve a força do clarão (0 a 1). */
        update(T, from, height, flare) {
            const t0 = times.findLast((t) => T >= t && T < t + 15);
            pts.visible = t0 !== undefined;
            if (!pts.visible) return 0;
            const a = T - t0;
            const b = a - 6;
            u.uA.value = a;
            u.uH.value = height;
            u.uFrom.value.copy(from);
            const k = b < 0 ? .015 : (1.6 * Math.exp(-b * 5) + Math.exp(-b * .34)) * (1 - Math.max(0, b - 7) / 2);
            flare.color.setRGB(1, .95, .86);
            flare.position.set(from.x, from.y + (b < 0 ? 217 * (1 - (1 - a / 6) ** 1.8) : 215 - b * 4), from.z);
            flare.intensity = b < 0 ? 90 : 9000 * k;
            return Math.min(1, k);
        }
    };
}

let glow;
export function glowTex() {
    if (glow) return glow;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, 'rgba(255,255,255,1)');
    q.addColorStop(.25, 'rgba(255,255,255,.5)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = q;
    x.fillRect(0, 0, 64, 64);
    return (glow = new THREE.CanvasTexture(c));
}

/** Planetas em 15 de abril de 1912 (elementos keplerianos J2000): Vênus ao lado da Lua minguante na aurora, Júpiter alto na madrugada. */
const PLANETS = [4.83, .41, -3.9, .82, 255.16, -21.93, -2.4, .83, 97.32, 25.07, 1.3, 1.45, 49.33, 16.17, 1.1, .95];

/**
 * Céu real de abril de 1912: catálogo Hipparcos até magnitude 5,8, girado pelo tempo sideral local.
 * Brilho: F = 10^(−0,4 (m − 1) · 0,8), a lei de Pogson um pouco comprimida para caber na tela. Extinção: e^(−0,1 X), X = 1/(sen h + 0,05).
 * A cintilação cresce perto do horizonte, onde o ar atravessado é maior, e ali também muda a cor.
 */
export function createStars(list) {
    const all = [...list, ...PLANETS];
    const n = all.length / 4;
    const p = new Float32Array(n * 3);
    const c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const ra = all[i * 4] * Math.PI / 180;
        const de = all[i * 4 + 1] * Math.PI / 180;
        p.set([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)], i * 3);
        const bv = Math.max(-.3, Math.min(1.8, all[i * 4 + 3]));
        const f = Math.pow(10, -.4 * (all[i * 4 + 2] - 1) * .8);
        c.set([.68 + .32 * Math.min(1, (bv + .3) / .8), .82 + .14 * (1 - Math.abs(bv - .5)), bv < .35 ? 1 : 1 - (bv - .35) * .5, f], i * 4);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('col', new THREE.BufferAttribute(c, 4));
    const u = { uM: { value: new THREE.Matrix3() }, uV: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 }, uGain: { value: 1 } };
    const m = new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        vertexShader: `attribute vec4 col; uniform mat3 uM; uniform float uV, uT, uPx, uGain; varying vec4 vC;
            void main(){
                vec3 d = uM*position; float air = 1./(max(0., d.y) + .05), a = .05 + .02*air, id = fract(col.w*91.7)*6.283 + position.x*90.;
                float tw = 1. + a*(sin(uT*(5. + id*.7) + id) + .6*sin(uT*(11.3 + id*.4) + id*3.1)); vec3 hue = 1. + a*.55*vec3(sin(uT*7.1 + id), sin(uT*8.3 + id*2.), sin(uT*9.7 + id*3.));
                float ext = exp(-.1*(air - 1.))*smoothstep(-.004, .004, d.y), l = uV*uGain*tw*ext*col.w; vC = vec4(col.rgb*hue*vec3(1., exp(-.006*air), exp(-.016*air)), min(3.4, l*3.2));
                vec4 q = projectionMatrix*viewMatrix*vec4(cameraPosition + d*8000., 1.); q.z = q.w*.99999; gl_Position = l < .004 ? vec4(2., 2., 2., 1.) : q; gl_PointSize = uPx*(2.6 + 1.9*min(1.8, pow(col.w, .45))); }`,
        fragmentShader: 'varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC.rgb*vC.a*(exp(-r*r*9.) + .04*exp(-r*2.5))*smoothstep(1., .8, r), 0.); }'
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 901;
    // o tamanho acompanha a altura do alvo: igual em tela retina, celular e no espelho do mar
    const buf = new THREE.Vector2();
    pts.onBeforeRender = (r) => { const h = r.getRenderTarget()?.height ?? r.getDrawingBufferSize(buf).y; u.uPx.value = Math.max(.55, Math.min(2.6, h / 820)); };
    return {
        pts, u,
        /** Base equatorial → mundo, para latitude `lat`, tempo sideral `lst` e eixos norte/leste do mundo. */
        orient(lat, lst, north, east) {
            const sl = Math.sin(lat);
            const cl = Math.cos(lat);
            const s = Math.sin(lst);
            const k = Math.cos(lst);
            const E = [-s, k, 0];
            const N = [-sl * k, -sl * s, cl];
            const U = [cl * k, cl * s, sl];
            const r = (a) => [north[a] * N[0] + east[a] * E[0] + (a === 'y' ? U[0] : 0), north[a] * N[1] + east[a] * E[1] + (a === 'y' ? U[1] : 0), north[a] * N[2] + east[a] * E[2] + (a === 'y' ? U[2] : 0)];
            u.uM.value.set(...r('x'), ...r('y'), ...r('z'));
        }
    };
}
