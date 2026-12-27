/** fx — fumaça, vapor, borrifo, foguetes e bolhas. Partículas analíticas: a posição depende só do tempo, então funcionam em qualquer velocidade da simulação. */
import * as THREE from 'three';
import { tex } from './assets.js';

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

/** Foguete de socorro: sobe ~230 m em 6 s e abre em estrelas brancas que caem por 9 s. */
export function createRockets(times) {
    const n = 46;
    const pos = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dir = Array.from({ length: n }, () => new THREE.Vector3().randomDirection().multiplyScalar(5 + Math.random() * 9));
    const m = new THREE.PointsMaterial({ color: new THREE.Color(14, 13, 11), size: 1.7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, map: glowTex() });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 30;
    const light = new THREE.PointLight(0xfff2d8, 0, 0, 1.6);
    return {
        pts, light,
        update(T, from) {
            const t0 = [...times].reverse().find((t) => T >= t && T < t + 15);
            pts.visible = t0 !== undefined;
            light.intensity = 0;
            if (!pts.visible) return 0;
            const a = T - t0;
            const top = 215;
            const h = a < 6 ? top * (1 - Math.pow(1 - a / 6, 1.8)) : top;
            const b = Math.max(0, a - 6);
            for (let i = 0; i < n; i++) {
                if (a < 6) {
                    const k = i / n * .5;
                    const hh = Math.max(0, top * (1 - Math.pow(1 - Math.max(0, a - k) / 6, 1.8)));
                    pos.set([from.x + Math.sin(i * 7) * k * .8, from.y + hh, from.z + Math.cos(i * 5) * k * .8], i * 3);
                } else {
                    const d = dir[i];
                    const q = 1 - Math.exp(-b * .9);
                    pos.set([from.x + d.x * q * 1.6, from.y + top + d.y * q * 1.6 - b * b * .9, from.z + d.z * q * 1.6], i * 3);
                }
            }
            g.attributes.position.needsUpdate = true;
            const v = a < 6 ? .5 : Math.exp(-b * .32) * 1.4;
            m.size = a < 6 ? 1.3 : 2.6;
            m.opacity = Math.min(1, v);
            light.position.set(from.x, from.y + h, from.z);
            light.intensity = a < 6 ? 60 : 5200 * Math.exp(-b * .38);
            return a < 6 ? .04 : Math.exp(-b * .38);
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

/** Céu real de abril de 1912: catálogo Hipparcos até magnitude 5,8, girado pelo tempo sideral local. */
export function createStars(list) {
    const n = list.length / 4;
    const p = new Float32Array(n * 3);
    const c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const ra = list[i * 4] * Math.PI / 180;
        const de = list[i * 4 + 1] * Math.PI / 180;
        p.set([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)], i * 3);
        const bv = Math.max(-.3, Math.min(1.8, list[i * 4 + 3]));
        const f = Math.pow(10, -.4 * (list[i * 4 + 2] - 1) * .72);
        c.set([.75 + .25 * Math.min(1, (bv + .3) / .9), .86 + .1 * (1 - Math.abs(bv - .5)), bv < .4 ? 1 : 1 - (bv - .4) * .42, f], i * 4);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('col', new THREE.BufferAttribute(c, 4));
    const u = { uM: { value: new THREE.Matrix3() }, uV: { value: 0 }, uT: { value: 0 }, uPx: { value: 1 }, uGain: { value: 1 } };
    const m = new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 col; uniform mat3 uM; uniform float uV, uT, uPx, uGain; varying vec4 vC;
            void main(){ vec3 d = uM*position; float tw = .82 + .18*sin(uT*(2. + fract(col.w*91.)*5.) + position.x*90.); float hz = smoothstep(-.005, .16, d.y);
                vC = vec4(col.rgb, uV*uGain*tw*hz*min(2.4, .35 + col.w*2.2));
                vec4 q = projectionMatrix*viewMatrix*vec4(cameraPosition + d*8000., 1.); q.z = q.w*.99999; gl_Position = q; gl_PointSize = uPx*(1.5 + 2.4*min(1.6, sqrt(col.w))); }`,
        fragmentShader: 'varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vC.rgb*vC.a, exp(-r*r*4.)); }'
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 901;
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
