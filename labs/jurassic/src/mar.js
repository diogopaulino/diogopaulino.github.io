import * as THREE from 'three';
import { textura, nivel } from './motor.js';

/** Rede de cáusticas: borda de células de Voronoi que se movem, em duas camadas. */
export const CAUSTICA = `
vec2 h22(vec2 p){ vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float celula(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float d = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = .5 + .42 * sin(t + 6.2831 * h22(i + g)); vec2 r = g + o - f; d = min(d, dot(r, r)); }
    return sqrt(d); }
float caustica(vec2 p, float t){ p += .22 * vec2(sin(p.y * 2.1 + t * .7), sin(p.x * 1.9 - t * .6)); float a = celula(p, t * 1.1), b = celula(p * 1.37 + 5.2, t * .9 + 2.); return pow(min(a, b) * 1.35, 3.2) * 2.2; }`;

const TIPOS = {
    mar: { raso: 0x3fa5c4, fundo: 0x06283e, nevoa: 0x0d4a63, dens: .021, chao: 'areia', sol: 0xcfefff, forca: 3.2, luz: .75, sup: 9 },
    rio: { raso: 0x9fb36a, fundo: 0x1c2411, nevoa: 0x47542c, dens: .03, chao: 'lodo', sol: 0xfff0b8, forca: 3.4, luz: .95, sup: 9.4 },
};

const hemis = (a, b, c) => {
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, c: { value: c } }, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 v; uniform vec3 a, b; uniform float c; void main(){ vec3 d = normalize(v); gl_FragColor = vec4(mix(b, a, smoothstep(-.5, .9, d.y)) + a * c * smoothstep(.72, .98, d.y), 1.); }' });
    s.add(new THREE.Mesh(g, m)); return s;
};

/** Mundo submerso sem fim: areia, superfície vista por baixo, feixes de luz e partículas seguem a câmera. */
export class Mar {
    constructor(scene, tipo = 'mar') {
        const c = this.c = TIPOS[tipo]; this.scene = scene; this.g = new THREE.Group(); scene.add(this.g);
        this.u = { t: { value: 0 }, raso: { value: new THREE.Color(c.raso) }, fundo: { value: new THREE.Color(c.fundo) }, nevoa: { value: new THREE.Color(c.nevoa) }, cam: { value: new THREE.Vector3() } };
        scene.fog = new THREE.FogExp2(c.nevoa, c.dens);
        this.vazio = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), new THREE.MeshBasicMaterial({ color: c.nevoa, side: THREE.BackSide, fog: false, depthWrite: false })); this.vazio.renderOrder = -2; this.vazio.frustumCulled = false; this.g.add(this.vazio);
        this.sol = new THREE.DirectionalLight(c.sol, c.forca); this.sol.castShadow = true; this.sol.shadow.mapSize.setScalar(nivel.sombra); this.sol.shadow.radius = 10; this.sol.shadow.bias = -.001; this.sol.shadow.normalBias = .05;
        const s = this.sol.shadow.camera; s.left = s.bottom = -10; s.right = s.top = 10; s.far = 60;
        this.g.add(this.sol, this.sol.target);
        this.g.add(new THREE.HemisphereLight(c.raso, c.fundo, .9));
    }

    async monta(renderer) {
        const { c, u, g } = this, dir = `tex/${c.chao}`;
        const [cor, rel, orm] = await Promise.all([textura(`${dir}-cor.jpg`, { cor: true, repete: true }), textura(`${dir}-relevo.jpg`, { repete: true }), textura(`${dir}-orm.jpg`, { repete: true })]);
        const pm = new THREE.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(hemis(c.raso, c.fundo, 2.4), .02).texture; this.scene.environmentIntensity = c.luz; pm.dispose();

        const geo = new THREE.PlaneGeometry(120, 120, 160, 160).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardMaterial({ map: cor, normalMap: rel, roughnessMap: orm, aoMap: orm, metalness: 0 });
        mat.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, { uT: u.t });
            s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
                varying vec2 vXZ; float duna(vec2 p){ return sin(p.x * .21 + sin(p.y * .13) * 1.7) * .32 + sin(p.y * .37 + p.x * .11) * .16 + sin(p.x * .9 + p.y * .7) * .035; }`)
                .replace('#include <uv_vertex>', `vec2 xz = (modelMatrix * vec4(position, 1.)).xz; vXZ = xz; vec2 uvM = xz / 3.2; vMapUv = uvM; vNormalMapUv = uvM; vRoughnessMapUv = uvM; vAoMapUv = uvM;`)
                .replace('#include <beginnormal_vertex>', 'float e0 = .2; vec3 objectNormal = normalize(vec3(duna(xz - vec2(e0, 0.)) - duna(xz + vec2(e0, 0.)), 2. * e0, duna(xz - vec2(0., e0)) - duna(xz + vec2(0., e0))));')
                .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += duna(xz);');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vXZ; uniform float uT; ${CAUSTICA}`)
                .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 outra = texture2D(map, vXZ.yx / 11.7).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, outra, .45);')
                .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= .5 + 2.4 * caustica(vXZ * .55, uT);');
        };
        this.chao = new THREE.Mesh(geo, mat); this.chao.receiveShadow = true; this.chao.frustumCulled = false; this.chao.position.y = 0; g.add(this.chao);

        const onda = 'float alt(vec2 p, float t){ float a = 0., k = .55, w = .5; for (int i = 0; i < 6; i++) { vec2 d = vec2(sin(float(i) * 2.4 + .3), cos(float(i) * 2.4 + .3)); a += w * sin(dot(p, d) * k + t * sqrt(k) * 1.6); k *= 1.75; w *= .6; } return a; }';
        this.sup = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
            fragmentShader: `varying vec3 w; uniform float t; uniform vec3 raso, fundo, nevoa, cam; ${onda} ${CAUSTICA}
            void main(){ vec2 p = w.xz; float e = .05, a = alt(p, t); vec3 n = normalize(vec3((alt(p + vec2(e, 0.), t) - a) / e * -.16, 1., (alt(p + vec2(0., e), t) - a) / e * -.16));
                vec3 v = normalize(w - cam); float D = length(w - cam), c = clamp(dot(v, n), 0., 1.);
                /* janela de Snell: acima do ângulo crítico (48,6°) a superfície espelha o fundo */
                float k = 1. - 1.77 * (1. - c * c), jan = smoothstep(-.06, .12, k), fres = pow(1. - sqrt(max(k, 0.)), 4.);
                vec3 r = vec3(v.x * 1.33, sqrt(max(k, 0.)), v.z * 1.33); float sol = pow(max(dot(normalize(r + n * vec3(.6, 0., .6)), normalize(vec3(.35, 1., .3))), 0.), 60.);
                vec3 ceu = mix(raso * 1.5, vec3(.85, .95, 1.), .45) * 1.5 + vec3(5.) * sol, esp = mix(fundo, raso, .28) * (.75 + .42 * caustica(p * .4, t));
                vec3 cor = mix(esp, ceu, jan * (1. - fres)); cor = mix(nevoa, cor, exp(-D * D * ${(c.dens * c.dens).toFixed(6)})); gl_FragColor = vec4(cor, 1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }` }));
        this.sup.position.y = c.sup; this.sup.frustumCulled = false; g.add(this.sup);

        const fg = new THREE.PlaneGeometry(1, 1), fm = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
            vertexShader: 'attribute float sem; varying vec2 v; varying float s, d; void main(){ v = uv; s = sem; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }',
            fragmentShader: 'varying vec2 v; varying float s, d; uniform float t; uniform vec3 raso; void main(){ float x = v.x * 2. - 1., l = exp(-x * x * 7.) * (1. - x * x); float f = .55 + .45 * sin(v.x * 23. + s * 40. + t * .5) * sin(v.x * 11. - t * .33 + s * 9.); float a = l * f * pow(v.y, 1.4) * (1. - smoothstep(.93, 1., v.y)) * (.55 + .45 * sin(t * .4 + s * 30.)) * smoothstep(2., 9., d) * .20; gl_FragColor = vec4(raso * a, 1.); }' });
        const nF = nivel.leve ? 12 : 22; this.feixes = new THREE.InstancedMesh(fg, fm, nF); this.feixes.frustumCulled = false; const sem = new Float32Array(nF); this.pf = [];
        for (let i = 0; i < nF; i++) { sem[i] = Math.random(); this.pf.push([(Math.random() - .5) * 46, (Math.random() - .5) * 46, 1.2 + Math.random() * 3.2]); }
        fg.setAttribute('sem', new THREE.InstancedBufferAttribute(sem, 1)); g.add(this.feixes);

        const n = nivel.leve ? 500 : 1100, pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = Math.random() * 24;
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.pontos = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: { ...u, px: { value: 1 } }, transparent: true, depthWrite: false,
            vertexShader: 'uniform float t, px; uniform vec3 cam; varying float a; void main(){ vec3 p = position + vec3(sin(t * .3 + position.y) * .3, -t * .05, cos(t * .25 + position.x) * .3); p = cam + mod(p - cam, 24.) - 12.; vec4 q = viewMatrix * vec4(p, 1.); float d = -q.z; a = smoothstep(.3, 1.6, d) * smoothstep(12., 5., d); gl_PointSize = clamp((.012 + .02 * fract(position.z * 7.3)) * px / d, 1., 7.); gl_Position = projectionMatrix * q; }',
            fragmentShader: 'uniform vec3 raso; varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(raso, vec3(1.), .5), a * .5 * smoothstep(1., .2, r)); }' }));
        this.pontos.frustumCulled = false; g.add(this.pontos);
        return this;
    }

    quadro(dt, cam, alvo, alcance) {
        const { u, c } = this; u.t.value += dt; u.cam.value.copy(cam.position); this.vazio.position.copy(cam.position);
        const x = alvo.x, z = alvo.z, q = 120 / 160;
        this.chao.position.set(Math.round(x / q) * q, 0, Math.round(z / q) * q); this.sup.position.x = x; this.sup.position.z = z;
        this.sol.target.position.copy(alvo); this.sol.position.set(alvo.x + 7, alvo.y + 26, alvo.z + 6); const s = this.sol.shadow.camera; if (s.right !== alcance) { s.left = s.bottom = -alcance; s.right = s.top = alcance; s.updateProjectionMatrix(); }
        this.pontos.material.uniforms.px.value = innerHeight * Math.min(devicePixelRatio, 2) * 1.7;
        const m = new THREE.Matrix4(), e = new THREE.Euler(), qq = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3();
        this.pf.forEach(([a, b, l], i) => { const w = (v, o) => o + ((((v - o + 23) % 46) + 46) % 46) - 23, px = w(a, x), pz = w(b, z); e.set(0, Math.atan2(cam.position.x - px, cam.position.z - pz), .24, 'YXZ'); m.compose(p.set(px, c.sup * .5, pz), qq.setFromEuler(e), k.set(l, c.sup * 1.12, 1)); this.feixes.setMatrixAt(i, m); });
        this.feixes.instanceMatrix.needsUpdate = true;
    }
}
