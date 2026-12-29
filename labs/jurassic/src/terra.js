import * as THREE from 'three';
import { modelo, textura } from './motor.js';

const RUIDO = `float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rd(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return rd(p) * .5 + rd(p * 2.1) * .27 + rd(p * 4.3) * .15 + rd(p * 8.9) * .08; }`;

export const IDADES = [230, 200, 150, 100, 66, 0];
/** Direção na esfera de uma latitude e longitude em graus. */
export const naEsfera = (lat, lon) => { const a = THREE.MathUtils.degToRad(lat), o = THREE.MathUtils.degToRad(lon); return new THREE.Vector3(Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)); };

export class Terra {
    constructor(scene, sol = new THREE.Vector3(.55, .28, .8)) {
        this.g = new THREE.Group(); scene.add(this.g); scene.background = new THREE.Color(0x010204);
        this.u = { a: { value: null }, b: { value: null }, ma: { value: null }, mb: { value: null }, nuv: { value: null }, k: { value: 0 }, t: { value: 0 }, sol: { value: sol.clone().normalize() }, fuligem: { value: 0 }, calor: { value: 0 }, fogo: { value: 0 }, imp: { value: new THREE.Vector3(1, 0, 0) }, onda: { value: -1 }, pluma: { value: 0 }, cratera: { value: 0 }, frio: { value: 0 } };
        const vs = 'varying vec3 p, w; void main(){ p = normalize(position); vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }';
        this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vs, fragmentShader: `varying vec3 p, w; uniform sampler2D a, b, ma, mb, nuv; uniform float k, t, fuligem, calor, fogo, onda, pluma, cratera, frio; uniform vec3 sol, imp; ${RUIDO}
            vec4 am(sampler2D s, vec2 uv, vec2 dx, vec2 dy){ return textureGrad(s, vec2(fract(uv.x), uv.y), dx, dy); }
            void main(){ vec3 n = normalize(p), v = normalize(cameraPosition - w); vec2 uv = vec2(atan(-n.z, n.x) / 6.2831853 + .5, acos(clamp(n.y, -1., 1.)) / 3.14159265), dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
                vec3 c = mix(am(a, uv, dx, dy).rgb, am(b, uv, dx, dy).rgb, k); vec3 m = mix(am(ma, uv, dx, dy).rgb, am(mb, uv, dx, dy).rgb, k); float terra = m.r;
                c *= .82 + .36 * fbm(n * 46.); c = mix(c, vec3(.55, .58, .62), frio * terra * .55 * smoothstep(.2, .6, fbm(n * 7.) + abs(n.y) * .4));
                float ang = acos(clamp(dot(n, imp), -1., 1.)), rr = ang + (fbm(n * 30.) - .5) * .02; c = mix(c, vec3(.05, .035, .03), smoothstep(cratera * 2.4, cratera * .6, rr) * step(1e-4, cratera));
                float l = dot(n, sol), dia = smoothstep(-.12, .22, l), luz = max(l, 0.);
                vec3 h = normalize(sol + v); float esp = pow(max(dot(n, h), 0.), 70.) * (1. - terra) * .07 * (.6 + .8 * fbm(n * 120.)) + pow(max(dot(n, h), 0.), 24.) * (1. - terra) * .012;
                float nu = am(nuv, uv + vec2(t * .0009, 0.), dx, dy).r; nu = clamp(nu + (fbm(n * 58. + vec3(t * .01, 0., 0.)) - .5) * 1.1 * nu * (1.25 - nu), 0., 1.); float so = am(nuv, uv + vec2(t * .0009 - .0022, .0016), dx, dy).r;
                vec3 cor = c * (luz * 1.75 * (1. - so * .55) + .012) + vec3(1., .9, .75) * esp * (1. - nu); float vol = clamp(1. + (nu - so) * 1.5, .45, 1.3); cor = mix(cor, vec3(luz * 1.5 * vol + .012) * vec3(1., 1., 1.02), nu * .93); cor *= mix(vec3(1.), vec3(1.15, .72, .5), (1. - smoothstep(0., .3, l)) * dia * .8);
                /* onda de choque, chuva de ejeção incandescente e incêndios */
                float fr = exp(-pow((ang - onda) / .035, 2.)) * step(0., onda) * smoothstep(3.1, .6, ang); cor += vec3(1.2, .55, .2) * fr * .8;
                float br = pow(fbm(n * 24. + t * .15), 3.) * 5.; cor += vec3(1.6, .32, .05) * calor * (.25 + br) * (.35 + .65 * smoothstep(onda + .15, onda - .3, ang));
                cor += vec3(1.8, .55, .12) * fogo * terra * smoothstep(.60, .75, fbm(n * 38.) + .12 * sin(t * 2. + fbm(n * 9.) * 20.) * .3) * (1.2 - dia * .7);
                /* véu de poeira e fuligem que se espalha a partir do impacto */
                float vz = fbm(n * 5. + vec3(t * .02, 0., 0.)) * .7 + fbm(n * 14. - t * .012) * .3, cob = clamp(smoothstep(0., .5, fuligem * 1.6 - ang * .33 * (1. - fuligem) + (vz - .5) * .8), 0., 1.) * min(1., fuligem * 1.4);
                cor = mix(cor, vec3(.060, .046, .038) * (luz * 1.4 + .06) * (.55 + vz), cob * .985);
                float ra = pow(1. - max(dot(n, v), 0.), 3.2); cor += mix(vec3(.16, .38, .95), vec3(.35, .16, .06), cob) * ra * (dia * 1.05) * .8;
                gl_FragColor = vec4(cor, 1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }` });
        this.esfera = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 128), this.mat); this.g.add(this.esfera);
        this.ar = new THREE.Mesh(new THREE.SphereGeometry(1.045, 128, 96), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: vs, fragmentShader: 'varying vec3 p, w; uniform vec3 sol; uniform float fuligem; void main(){ vec3 v = normalize(cameraPosition - w); vec3 c = cameraPosition - v * dot(cameraPosition, v); float r = length(c), a = exp(-max(r - 1., 0.) * 95.) * smoothstep(1.045, 1.02, r); float d = smoothstep(-.25, .5, dot(normalize(c), sol)); gl_FragColor = vec4(mix(vec3(.22, .48, 1.), vec3(.42, .20, .08), fuligem) * a * d * 1.15, 1.); }' }));
        this.g.add(this.ar);
        const n = 2600, pos = new Float32Array(n * 3), cor = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color();
        for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(300); if (i % 3) v.y *= .25 + Math.random() * .3; v.setLength(300).toArray(pos, i * 3); const b = Math.pow(Math.random(), 5) * .95 + .06; c.setHSL(Math.random() < .5 ? .6 : .09, .35, .75).multiplyScalar(b).toArray(cor, i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
        this.estrelas = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, toneMapped: false })); scene.add(this.estrelas);
    }

    async mapa(i) { const ma = IDADES[i]; return Promise.all([textura(`terra/${ma}.webp`, { cor: true, repete: true }), textura(`terra/${ma}-m.jpg`, { repete: true })]); }

    async carrega(todas = false) {
        this.mapas = await Promise.all(IDADES.map((_, i) => (todas || i === 4 ? this.mapa(i) : null)));
        this.u.nuv.value = await textura('terra/nuvens.webp', { repete: true });
        const m = this.mapas[4]; this.u.a.value = this.u.b.value = m[0]; this.u.ma.value = this.u.mb.value = m[1]; return this;
    }

    /** Mistura os dois mapas vizinhos de uma idade em milhões de anos. */
    idade(ma) {
        let i = IDADES.findIndex((x) => x <= ma); if (i <= 0) i = i < 0 ? IDADES.length - 1 : 1; const A = IDADES[i - 1], B = IDADES[i], k = THREE.MathUtils.clamp((A - ma) / (A - B), 0, 1), u = this.u;
        u.a.value = this.mapas[i - 1][0]; u.ma.value = this.mapas[i - 1][1]; u.b.value = this.mapas[i][0]; u.mb.value = this.mapas[i][1]; u.k.value = k * k * (3 - 2 * k);
    }

    quadro(dt) { this.u.t.value += dt; }
}

/** Asteroide: rocha fotoescaneada, escura como um condrito carbonáceo, sem cauda (condritos têm pouco gelo). */
export async function asteroide() {
    const g = await modelo('/labs/shared/assets/models/moon_rock_01/moon_rock_01.gltf'); let o; g.scene.updateMatrixWorld(true); g.scene.traverse((x) => { if (x.isMesh && !o) o = x; });
    const q = o.geometry.clone().applyMatrix4(o.matrixWorld); q.computeBoundingSphere(); const { center: c, radius: r } = q.boundingSphere; q.translate(-c.x, -c.y, -c.z); q.computeBoundingBox(); const e = q.boundingBox.getSize(new THREE.Vector3()).toArray(), M = Math.max(...e); q.scale(...e.map((x) => Math.pow(M / x, .72) / r));
    const m = new THREE.ShaderMaterial({ uniforms: { cor: { value: o.material.map }, rel: { value: o.material.normalMap }, sol: { value: new THREE.Vector3() }, brasa: { value: 0 } },
        vertexShader: 'varying vec3 p, n, w; varying vec2 u; void main(){ p = position; u = uv; n = normalize(mat3(modelMatrix) * normal); w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
        fragmentShader: `varying vec3 p, n, w; varying vec2 u; uniform sampler2D cor, rel; uniform vec3 sol; uniform float brasa; ${RUIDO} void main(){ vec3 N = normalize(n), a = dFdx(w), b = dFdy(w); vec2 da = dFdx(u), db = dFdy(u); vec3 T = normalize(a * db.y - b * da.y + 1e-9), B = normalize(cross(N, T)), r = texture2D(rel, u).xyz * 2. - 1.; N = normalize(T * r.x * 1.4 - B * r.y * 1.4 + N * r.z); vec3 c = texture2D(cor, u).rgb; float t = dot(c, vec3(.3, .6, .1)), l = max(dot(N, sol), 0.); c = mix(vec3(t), c, .5) * vec3(.62, .56, .5); gl_FragColor = vec4(c * (l * 2.6 + .015) + vec3(3., .7, .12) * brasa * pow(fbm(p * 9.), 2.) * (.4 + t), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }` });
    return new THREE.Mesh(q, m);
}
