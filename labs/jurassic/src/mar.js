import * as THREE from 'three';
import { modelo, textura, nivel } from './motor.js';

/** Rede de cáusticas: borda de células de Voronoi que se movem, em duas camadas. */
export const CAUSTICA = `
vec2 h22(vec2 p){ vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float celula(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float d = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = .5 + .42 * sin(t + 6.2831 * h22(i + g)); vec2 r = g + o - f; d = min(d, dot(r, r)); }
    return sqrt(d); }
float caustica(vec2 p, float t){ p += .22 * vec2(sin(p.y * 2.1 + t * .7), sin(p.x * 1.9 - t * .6)); float a = celula(p, t * 1.1), b = celula(p * 1.37 + 5.2, t * .9 + 2.); float f = celula(p * 2.7 - 3.1, t * 1.4 + 1.); return pow(min(a, b) * 1.3, 3.4) * 1.5 * (.55 + .9 * f) + pow(f * 1.2, 4.) * .28; }`;

const TIPOS = {
    mar: { raso: 0x3fa5c4, fundo: 0x06283e, nevoa: 0x0d4a63, dens: .021, chao: 'areia', sol: 0xcfefff, forca: 3.2, luz: .75, sup: 9 },
    rio: { raso: 0xb7ab72, fundo: 0x221f13, nevoa: 0x544f31, dens: .032, chao: 'lodo', sol: 0xfff0c8, forca: 3.4, luz: .95, sup: 9.4 },
};

const hemis = (a, b, c) => {
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, c: { value: c } }, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 v; uniform vec3 a, b; uniform float c; void main(){ vec3 d = normalize(v); gl_FragColor = vec4(mix(b, a, smoothstep(-.5, .9, d.y)) + a * c * smoothstep(.72, .98, d.y), 1.); }' });
    s.add(new THREE.Mesh(g, m)); return s;
};

/** Peixe prateado: corpo liso em fuso, dorsal, anal, peitorais e cauda em forquilha com raios. Nada para +z, comprimento 1; `parte` separa corpo (0) de nadadeira (0 a 1 da raiz à ponta, somado de 1). */
function peixe() {
    const M = 22, N = 14, p = [], t = [], ix = [], alt = (k) => .112 * Math.pow(Math.sin(Math.PI * Math.pow(k, .62)), .9) + .019 * k + .004, V = (x, y, z, q) => { p.push(x, y, z); t.push(q); return p.length / 3 - 1; };
    for (let s = 0; s <= M; s++) { const k = s / M, h = alt(k), l = h * (.56 - .3 * k * k), z = .5 - k * .9; for (let i = 0; i < N; i++) { const a = i / N * 6.2832; V(Math.cos(a) * l, Math.sin(a) * h * (Math.sin(a) < 0 ? 1.12 : 1), z, 0); } }
    for (let s = 0; s < M; s++) for (let i = 0; i < N; i++) { const a = s * N + i, b = s * N + (i + 1) % N; ix.push(a, a + N, b, b, a + N, b + N); }
    /* nadadeira: leque de raios entre uma raiz e uma borda curva */
    const leque = (raiz, ponta, n = 7) => { const b = p.length / 3; for (let i = 0; i <= n; i++) { const k = i / n, A = raiz(k), B = ponta(k); for (let q = 0; q < 3; q++) { const e = q / 2; V(...A.map((v, c) => v + (B[c] - v) * e), 1 + e); } if (i) for (let q = 0; q < 2; q++) { const c = b + i * 3 + q; ix.push(c - 3, c - 2, c, c - 2, c + 1, c); } } };
    for (const s of [1, -1]) leque((k) => [0, s * .018 * k, -.385], (k) => [0, s * (.015 + .175 * k), -.43 - .13 * Math.pow(k, 1.4) - .02 * Math.sin(k * 3.1)]);
    leque((k) => [0, .100 - .035 * k, .10 - .24 * k], (k) => [0, .185 - .10 * Math.pow(k, .6), .03 - .24 * k]); leque((k) => [0, -.085 + .045 * k, -.12 - .18 * k], (k) => [0, -.145 + .085 * k, -.19 - .16 * k]);
    for (const s of [1, -1]) leque((k) => [s * .062, -.045 - .02 * k, .235 - .02 * k], (k) => [s * (.12 - .02 * k), -.085 - .05 * k, .10 + .02 * k], 4);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('parte', new THREE.Float32BufferAttribute(t, 1)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** Fita de alga com base em y = 0 e altura 1, em moitas. */
function alga(folhas, r) {
    const p = [], n = [], ix = [];
    for (let f = 0; f < folhas; f++) { const a = r() * 6.283, d = Math.sqrt(r()) * .16, g = r() * 6.283, h = .5 + r() * .5, l = .016 + r() * .014, b = p.length / 3, c = Math.cos(g), s = Math.sin(g), v = (r() - .3) * .25;
        for (let i = 0; i <= 7; i++) { const k = i / 7, w = l * Math.sin(Math.PI * Math.min(.16 + k * .84, .985)) * (1 + .35 * Math.sin(k * 17 + f)); for (const q of [-1, 1]) { p.push(Math.cos(a) * d + s * v * k * k - c * w * q, k * h, Math.sin(a) * d + c * v * k * k + s * w * q); n.push(s, .35, c); } if (i) { const j = b + i * 2; ix.push(j - 2, j - 1, j, j - 1, j + 1, j); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}
const DUNA = 'float duna(vec2 p){ return sin(p.x * .21 + sin(p.y * .13) * 1.7) * .32 + sin(p.y * .37 + p.x * .11) * .16 + sin(p.x * .9 + p.y * .7) * .035; }';
const SORTE = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

/** Mundo submerso sem fim: areia, superfície vista por baixo, feixes de luz e partículas seguem a câmera. */
export class Mar {
    constructor(scene, tipo = 'mar') {
        const c = this.c = TIPOS[tipo]; this.scene = scene; this.g = new THREE.Group(); scene.add(this.g);
        this.u = { t: { value: 0 }, raso: { value: new THREE.Color(c.raso) }, fundo: { value: new THREE.Color(c.fundo) }, nevoa: { value: new THREE.Color(c.nevoa) }, cam: { value: new THREE.Vector3() } };
        scene.fog = new THREE.FogExp2(c.nevoa, c.dens);
        this.vazio = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 v; uniform vec3 raso, fundo, nevoa; void main(){ float y = normalize(v).y; vec3 c = mix(nevoa, mix(nevoa, raso, .55) * 1.15, smoothstep(.0, .7, y)); c = mix(c, mix(nevoa, fundo, .8), smoothstep(-.02, -.6, y)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.vazio.renderOrder = -2; this.vazio.frustumCulled = false; this.g.add(this.vazio);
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
                varying vec2 vXZ; ${DUNA}`)
                .replace('#include <uv_vertex>', `vec2 xz = (modelMatrix * vec4(position, 1.)).xz; vXZ = xz; vec2 uvM = xz / 3.2; vMapUv = uvM; vNormalMapUv = uvM; vRoughnessMapUv = uvM; vAoMapUv = uvM;`)
                .replace('#include <beginnormal_vertex>', 'float e0 = .2; vec3 objectNormal = normalize(vec3(duna(xz - vec2(e0, 0.)) - duna(xz + vec2(e0, 0.)), 2. * e0, duna(xz - vec2(0., e0)) - duna(xz + vec2(0., e0))));')
                .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += duna(xz);');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vXZ; uniform float uT; ${CAUSTICA}`)
                .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 outra = texture2D(map, vXZ.yx / 11.7).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, outra, .45);')
                .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= .62 + 2. * caustica(vXZ * .7, uT);');
        };
        this.chao = new THREE.Mesh(geo, mat); this.chao.receiveShadow = true; this.chao.frustumCulled = false; this.chao.position.y = 0; g.add(this.chao);

        await this.vida(c);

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

    /** Algas, pedras e um cardume que contorna o animal. */
    async vida(c) {
        const { u, g } = this, rio = c.chao === 'lodo', L = 44, r = SORTE(19), leve = nivel.leve, centro = this.centro = { value: new THREE.Vector2() };
        const espalha = (geo, mat, N, tam) => { const q = new THREE.InstancedBufferGeometry(); q.index = geo.index; for (const k in geo.attributes) q.setAttribute(k, geo.attributes[k]); const a = new Float32Array(N * 4); let mx = 0, mz = 0; for (let i = 0; i < N; i++) { if (i % 7 === 0) { mx = r() * L; mz = r() * L; } a.set([mx + (r() - .5) * 3.4, mz + (r() - .5) * 3.4, r() * 6.283, tam * (.5 + r() * r() * 1.3)], i * 4); } q.setAttribute('muda', new THREE.InstancedBufferAttribute(a, 4)); q.instanceCount = N; const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.receiveShadow = true; g.add(m); };
        const poe = (mat, mexe) => { mat.customProgramCacheKey = () => `vida${mexe}`; mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uT: u.t, centro }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 muda; uniform float uT; uniform vec2 centro; varying vec3 vM; varying float vA; ${DUNA}`)
            .replace('#include <beginnormal_vertex>', 'float gc = cos(muda.z), gs = sin(muda.z); mat3 gira = mat3(gc, 0., -gs, 0., 1., 0., gs, 0., gc); vec3 objectNormal = gira * normal;')
            .replace('#include <begin_vertex>', `vec2 q = centro + mod(muda.xy - centro + ${(L / 2).toFixed(1)}, ${L.toFixed(1)}) - ${(L / 2).toFixed(1)}; float viva = smoothstep(${(L / 2).toFixed(1)}, ${(L * .36).toFixed(1)}, length(q - centro)) * smoothstep(1.2, 3., distance(q, cameraPosition.xz)); vA = position.y; vec3 transformed = gira * position * muda.w * viva; ${mexe ? 'float k = position.y * position.y * muda.w; transformed.xz += (vec2(sin(uT * .9 + q.x * .35 + position.y * 2.2), cos(uT * .7 + q.y * .4 + position.y * 1.8)) * .2 + vec2(.12, .05)) * k;' : 'transformed.y -= muda.w * viva * .22;'} transformed += vec3(q.x, duna(q), q.y); vM = transformed;`);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uT; varying vec3 vM; varying float vA; ${CAUSTICA}`).replace('#include <map_fragment>', `#include <map_fragment>\n${mexe ? 'diffuseColor.rgb *= mix(.35, 1.25, smoothstep(0., .8, vA));' : `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${rio ? '.10, .09, .04' : '.10, .13, .10'}), .45);`}`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= .6 + 2. * caustica(vM.xz * .7 + vM.y * .2, uT);'); }; return mat; };
        for (const cor of rio ? [0x4d5a22, 0x6b5a2a] : [0x3d5c2c, 0x5c4a22]) espalha(alga(rio ? 14 : 9, r), poe(new THREE.MeshStandardMaterial({ color: cor, roughness: .7, side: THREE.DoubleSide }), true), leve ? 60 : 130, rio ? 1.3 : 1.7);
        const pd = await modelo('/labs/shared/assets/models/rock_09/rock_09.gltf'); pd.scene.updateMatrixWorld(true); const gs = []; let mp; pd.scene.traverse((o) => { if (o.isMesh && /LOD0$/.test(o.name) && gs.length < 3) { mp = o.material; const q = o.geometry.clone(); q.computeBoundingBox(); const b = q.boundingBox, m = b.getCenter(new THREE.Vector3()), k = 1 / Math.max(...b.getSize(new THREE.Vector3()).toArray()); gs.push(q.translate(-m.x, -b.min.y, -m.z).scale(k, k, k)); } });
        const cf = mp.clone(); cf.side = THREE.FrontSide; poe(cf, false); for (const q of gs) espalha(q, cf, leve ? 34 : 70, rio ? .7 : .9);

        const NP = leve ? 60 : 150, pg = new THREE.InstancedBufferGeometry(), base = peixe(); pg.index = base.index; for (const k in base.attributes) pg.setAttribute(k, base.attributes[k]); const sm = new Float32Array(NP * 4); for (let i = 0; i < NP; i++) sm.set([r(), r(), r(), r()], i * 4); pg.setAttribute('sem', new THREE.InstancedBufferAttribute(sm, 4)); pg.instanceCount = NP;
        const pm = new THREE.MeshPhysicalMaterial({ color: rio ? 0x8a8058 : 0x9fb4bd, roughness: .38, metalness: .15, side: THREE.DoubleSide }), bando = this.bando = { value: new THREE.Vector4() };
        pm.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uT: u.t, bando }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
                attribute vec4 sem; attribute float parte; uniform float uT; uniform vec4 bando; varying vec3 vP; varying float vParte;
                vec3 rota(float t){ float a = t * .11 + sem.x * 1.1, r = bando.w * (1.25 + .22 * sem.y + .18 * sin(t * .23 + sem.x * 2.)); return vec3(cos(a) * r, (sem.z - .5) * 1.9 + .5 * sin(t * .31 + sem.x * 3.), sin(a) * r * .85) + vec3(sin(t * .9 + sem.w * 40.), cos(t * .7 + sem.y * 40.), sin(t * .8 + sem.z * 40.)) * .10; }`)
            .replace('#include <beginnormal_vertex>', 'vec3 c0 = rota(uT), ft = normalize(rota(uT + .12) - c0), ld = normalize(cross(vec3(0., 1., 0.), ft)); mat3 gira = mat3(ld, cross(ft, ld), ft); vec3 objectNormal = gira * normal;')
            .replace('#include <begin_vertex>', 'float tm = .15 + .13 * sem.w; vec3 pp = position; vP = position; vParte = parte; tm *= smoothstep(.72, .92, distance(bando.xyz + c0, cameraPosition) / distance(bando.xyz, cameraPosition)); pp.x += sin(uT * (9. + 4. * sem.y) + sem.w * 30. - position.z * -4.) * .09 * smoothstep(.3, -.5, position.z); vec3 transformed = bando.xyz + c0 + gira * pp * tm;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vParte;').replace('#include <map_fragment>', `#include <map_fragment>
                float nad = step(.5, vParte), raioN = .5 + .5 * sin(atan(vP.y, vP.z + .3) * 90. + vP.z * 60.);
                vec2 e = vec2(vP.z * 62., vP.y * 74.); e.x += .5 * step(1., mod(floor(e.y), 2.) + .5); vec2 f = fract(e) - vec2(.5, .5); float esc = smoothstep(.62, .3, length(f * vec2(1., .9))) * smoothstep(.26, .2, vP.z);
                float dorso = smoothstep(.0, .065, vP.y + .012 * sin(vP.z * 46.)), olho = length(vec2(vP.z - .405, vP.y - .016)), guelra = smoothstep(.006, .0, abs(length(vec2(vP.z - .36, vP.y * .85)) - .105)) * step(vP.z, .33);
                diffuseColor.rgb *= mix(1.45, .20, dorso) * mix(1., .72 + .5 * esc, .8) * (1. - .55 * guelra) * (1. - .25 * smoothstep(.006, .0, abs(vP.y - .02)));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .40, .30), smoothstep(.019, .016, olho)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.01), smoothstep(.011, .009, olho));
                diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vec3(.42, .44, .40) * (.55 + .6 * raioN), nad); if (vParte > 1.72 + .26 * raioN) discard;`); };
        const cd = new THREE.Mesh(pg, pm); cd.frustumCulled = false; g.add(cd);
    }

    quadro(dt, cam, alvo, alcance) {
        const { u, c } = this; u.t.value += dt; u.cam.value.copy(cam.position); this.vazio.position.copy(cam.position);
        const x = alvo.x, z = alvo.z, q = 120 / 160;
        this.chao.position.set(Math.round(x / q) * q, 0, Math.round(z / q) * q); this.sup.position.x = x; this.sup.position.z = z; this.centro?.value.set(x, z); this.bando?.value.set(x, Math.max(alvo.y + alcance * .12, 2.2), z, Math.max(alcance, 4));
        this.sol.target.position.copy(alvo); this.sol.position.set(alvo.x + 7, alvo.y + 26, alvo.z + 6); const s = this.sol.shadow.camera; if (s.right !== alcance) { s.left = s.bottom = -alcance; s.right = s.top = alcance; s.updateProjectionMatrix(); }
        this.pontos.material.uniforms.px.value = innerHeight * Math.min(devicePixelRatio, 2) * 1.7;
        const m = new THREE.Matrix4(), e = new THREE.Euler(), qq = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3();
        this.pf.forEach(([a, b, l], i) => { const w = (v, o) => o + ((((v - o + 23) % 46) + 46) % 46) - 23, px = w(a, x), pz = w(b, z); e.set(0, Math.atan2(cam.position.x - px, cam.position.z - pz), .24, 'YXZ'); m.compose(p.set(px, c.sup * .5, pz), qq.setFromEuler(e), k.set(l, c.sup * 1.12, 1)); this.feixes.setMatrixAt(i, m); });
        this.feixes.instanceMatrix.needsUpdate = true;
    }
}
