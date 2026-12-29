import * as THREE from 'three';
import { CAUSTICA } from './mar.js';
import { modelo, textura, mistura, limita, suave, rumo, nivel } from './motor.js';

const V = () => new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), ID = new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
const G = 9.81;
const PLANO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let macia;
function sombraMacia() {
    if (macia) return macia;
    const n = 128, d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { const x = (i % n) / (n - 1) * 2 - 1, y = Math.floor(i / n) / (n - 1) * 2 - 1, r = Math.min(Math.hypot(x, y), 1); d[i * 4 + 3] = 255 * Math.pow(1 - r * r, 2); }
    macia = new THREE.DataTexture(d, n, n); macia.magFilter = macia.minFilter = THREE.LinearFilter; macia.needsUpdate = true;
    return macia;
}

/** Pálpebras de pele em volta de olho saltado: casca com abertura em amêndoa, escamas, dobras em anel e borda úmida. `fecha` vai de 0 a 1. */
function palpebras(r, pele) {
    const m = new THREE.MeshPhysicalMaterial({ color: pele, roughness: .9, specularIntensity: .12, side: THREE.DoubleSide }), fecha = { value: 0 };
    m.customProgramCacheKey = () => `palpebra${r}`;
    m.onBeforeCompile = (s) => {
        s.uniforms.fecha = fecha;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = normalize(position);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vO; uniform float fecha;
            float borda(vec3 v){ float y = v.y + v.x * .12, arco = 1. - v.x * v.x / .6; return v.z < 0. ? 1. : max(y - .5 * arco * (1. - fecha * 1.7), -y - .46 * arco * (1. - fecha * .3)); }
            vec2 sorte(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
            float dobra(vec3 v){
                vec2 p = v.xy * vec2(8., 12.), c = floor(p); float f1 = 9., f2 = 9.;
                for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 q = c + vec2(i, j); float d = distance(p, q + sorte(q)); if (d < f1) { f2 = f1; f1 = d; } else f2 = min(f2, d); }
                return smoothstep(0., .3, f2 - f1) + .5 * smoothstep(-1., 1., sin(borda(v) * 24. + v.x * 2.));
            }`)
            .replace('#include <map_fragment>', `float b = borda(vO); if (b < 0.) discard; float h = dobra(vO);
            diffuseColor.rgb *= (.6 + .3 * h) * mix(.25, 1., smoothstep(0., .12, b)) * mix(.12, 1., smoothstep(.25, .75, vO.z));`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.5, roughnessFactor, smoothstep(0., .05, b));')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), e = ${(r * .02).toFixed(5)};
            normal = normalize(abs(det) * normal - sign(det) * e * ((dobra(vO + dFdx(vO)) - h) * r1 + (dobra(vO + dFdy(vO)) - h) * r2)); }`);
    };
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m); c.fecha = fecha; return c;
}

/** Globo ocular: íris com fibras, pupila redonda (0) ou em fenda (1), córnea molhada e pálpebra que pisca. */
function globo(r, cor, fenda, pele, capa) {
    const m = new THREE.MeshPhysicalMaterial({ color: cor, roughness: .4, specularIntensity: .12, clearcoat: .22, clearcoatRoughness: .04 }), g = new THREE.Group();
    m.customProgramCacheKey = () => `olho${fenda}`;
    m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = normalize(position);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <map_fragment>', `float a = atan(vO.y, vO.x), d = acos(clamp(vO.z, -1., 1.));
            float fi = .72 + .16 * sin(a * 41. + sin(a * 13.) * 2.) + .12 * sin(a * 97. + sin(a * 29. + d * 9.) * 2.5);
            float pup = smoothstep(.34, .29, length(vec2(vO.x * ${(1 + fenda * 1.9).toFixed(2)}, vO.y)));
            diffuseColor.rgb *= fi * mix(.5, 1.2, smoothstep(.75, .3, d)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.5, .38, .3), smoothstep(.1, .0, abs(d - .5)) * .5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .01, .008), max(pup, smoothstep(.70, .84, d)));`);
    };
    g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m));
    if (capa) { g.capa = palpebras(r * 1.12, pele); g.add(g.capa); }
    else if (pele) { g.palpebra = new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(pele).multiplyScalar(.55), roughness: 1, side: THREE.DoubleSide })); g.add(g.palpebra); }
    return g;
}

/** Passada relativa de Alexander (1976) para achar o comprimento do passo a uma velocidade dada. */
export const passadaDe = (v, h) => h * 2.3 * Math.pow(Math.max(v * v, 1e-6) / (G * h), .3);
/** Velocidade a partir da pegada: v = 0,25·g^0,5·P^1,67·h^-1,17 (Alexander, Nature 261, 1976). */
export const velocidadeDe = (P, h) => .25 * Math.sqrt(G) * Math.pow(P, 1.67) * Math.pow(h, -1.17);

/** Membro de três segmentos com o pé plantado: quadril, joelho, tornozelo e base dos dedos. */
class Membro {
    constructor(an, nomes, lado, fase, frente) {
        this.an = an; this.o = nomes.map((n) => an.ossos[n + lado]); this.fase = fase; this.dobra = frente ? -1 : 1;
        this.r = this.o.map((o) => an.repouso[o.name]);
        if (an.f.desce) this.r = this.r.map((v, i) => i === 3 ? v.clone().setY(v.y - an.f.desce[frente ? 1 : 0]) : v);
        this.t = nomes.length > 3 ? an.fim[nomes[3] + lado] : null;
        const [A, B, C] = this.r, D = an.repouso[nomes[3] + lado];
        this.l1 = A.distanceTo(B); this.l2 = B.distanceTo(C); this.vm = D.clone().sub(C); this.uA = B.clone().sub(A).normalize(); this.uB = C.clone().sub(B).normalize(); this.uM = this.vm.clone().normalize();
        this.dedo = this.t ? D.distanceTo(new THREE.Vector3(...this.t)) : this.vm.length() * .4;
        this.pe = D.clone(); this.toca = false; this.u = 0;
    }

    passo(fase, S, beta, peso, elev) {
        const u = (fase + this.fase) % 1, D = this.r[3];
        this.u = u;
        let z, y, am, at;
        if (u < beta) {
            const s = u / beta, k = suave(.72, 1, s);
            z = S * beta * (.5 - s); y = this.dedo * .22 * k; am = -.12 + .3 * s + .5 * k; at = 0;
        } else {
            const t = (u - beta) / (1 - beta), g = t * t * (3 - 2 * t), s = Math.sin(Math.PI * t);
            z = S * beta * (g - .5); y = this.dedo * .22 * (1 - suave(0, .4, t)) + elev * Math.pow(s, .8); am = mistura(.68, -.12, g) + .55 * s; at = 1.0 * s * (1 - t * .5);
        }
        this.pisa = u < beta;
        const zc = mistura(D.z, this.centro + z, peso);
        this.pe.set(D.x, D.y + y * peso, zc);
        this.am = am * peso; this.at = at * peso;
    }

    resolve() {
        const { an, o } = this, inv = an.inv, pai = o[0].parent;
        m4.multiplyMatrices(inv, pai.matrixWorld);
        a.copy(o[0].position).applyMatrix4(m4);
        q1.setFromRotationMatrix(m4);
        q2.setFromAxisAngle(X, this.am);
        c.copy(this.vm).applyQuaternion(q2);
        d.copy(this.pe).sub(c).sub(a);
        const L = limita(d.length(), Math.abs(this.l1 - this.l2) * 1.02, (this.l1 + this.l2) * .995);
        d.normalize();
        const x = (this.l1 * this.l1 - this.l2 * this.l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(this.l1 * this.l1 - x * x, 0));
        e.set(.05, 0, this.dobra); e.addScaledVector(d, -e.dot(d)).normalize();
        b.copy(d).multiplyScalar(x).addScaledVector(e, h);
        const u1 = e.copy(b).normalize();
        q3.setFromUnitVectors(this.uA, u1);
        o[0].quaternion.copy(q1).invert().multiply(q3);
        d.multiplyScalar(L).sub(b).normalize();
        const qs = new THREE.Quaternion().setFromUnitVectors(this.uB, d);
        o[1].quaternion.copy(q3).invert().multiply(qs);
        o[2].quaternion.copy(qs).invert().multiply(q2);
        if (o[3]) o[3].quaternion.copy(q2).invert().multiply(q3.setFromAxisAngle(X, this.at));
    }
}

/** Fecha a gola que sobra onde a cabeça encaixa no pescoço: o raio em volta do eixo A→B cresce suave de r0 a r1. */
const gola = ([A, B, r0, r1], k) => { const v = (p) => `vec3(${p.map((x) => x.toFixed(4)).join(',')})`; return `
                { vec3 A = ${v(A)}, e = ${v(B.map((x, i) => x - A[i]))}; float u = dot(vB - A, e) / dot(e, e), lim = mix(${r0.toFixed(3)}, ${r1.toFixed(3)}, smoothstep(.1, 1., u)); vec3 q = vB - A - e * u; float r = length(q), x = max(r - lim * .8, 0.) / (lim * .2); if (u > -.1 && u < 1.05) transformed += q / max(r, .001) * (min(r, lim * .8) + lim * .2 * (1. - exp(-x)) - r) * smoothstep(-.1, .1, u) * smoothstep(1.05, .75, u) / ${k.toFixed(5)}; }`; };

export class Animal {
    constructor(id, ficha) {
        this.id = id; this.f = ficha; this.g = new THREE.Group(); this.g.name = id;
        this.t = Math.random() * 20; this.fase = 0; this.vel = 0; this.velAlvo = 0; this.peso = 0;
        this.boca = 0; this.bocaAlvo = 0; this.olhar = new THREE.Vector2(); this.olharAlvo = new THREE.Vector2(); this.alerta = 0; this.gira = 0;
        this.u = { uCorte: { value: -1e3 }, uDir: { value: 1 }, uTempo: { value: 0 }, uResp: { value: 0 }, uPeito: { value: V() }, uRaio: { value: 1 }, uEscama: { value: 1 }, uMicro: { value: .5 }, uMolhado: { value: 0 }, uFibra: { value: null }, uEsc: { value: null }, uCouro: { value: null }, uCEsc: { value: 1 }, uDobra: { value: 0 }, uDorso: { value: new THREE.Vector4(1, 1, 1, 0) }, uMancha: { value: new THREE.Vector4(1, 1, 1, 0) }, uMEsc: { value: 1 }, uClaro: { value: 1 }, uGanho: { value: 1 }, uSeco: { value: 0 }, uAgua: { value: 0 }, uSat: { value: 1 }, uOsso: { value: 0 }, uTodo: { value: 0 }, uLama: { value: new THREE.Vector4(.1, .08, .05, 0) }, uAlt: { value: 1 }, uMarT: { value: 0 } };
    }

    async carrega() {
        const p = `animais/${this.id}`;
        const [g, cor, rel, orm, esc, fib, couro] = await Promise.all([modelo(`${p}.glb`), textura(`${p}-cor.webp`, { cor: true }), textura(`${p}-relevo.jpg`), textura(`${p}-orm.jpg`), textura(`tex/escamas${nivel.leve ? '-m' : ''}.webp`, { repete: true }), textura('tex/fibra.jpg', { repete: true }), textura(`tex/couro${nivel.leve ? '-m' : ''}.webp`, { repete: true })]);
        const { SkeletonUtils } = await import('./esqueleto.js');
        const raiz = SkeletonUtils.clone(g.scene), ex = g.parser.json.extras;
        this.meta = ex; this.alt = ex.alt; this.fim = ex.fim; this.ossos = {}; this.repouso = {};
        raiz.updateMatrixWorld(true);
        raiz.traverse((o) => {
            if (o.isBone) { this.ossos[o.name] = o; this.repouso[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); }
            if (o.isSkinnedMesh) this.pele = o;
        });
        this.g.add(raiz); this.raiz = raiz;
        this.u.uEsc.value = esc; this.u.uFibra.value = fib; this.u.uCouro.value = couro;
        this.mat = this.material(cor, rel, orm);
        this.pele.material = this.mat; this.pele.castShadow = this.pele.receiveShadow = true; this.pele.frustumCulled = false;
        if (this.f.pelo) this.pelagem(cor);
        this.prepara();
        return this;
    }

    material(map, normalMap, orm) {
        const f = this.f, m = new THREE.MeshPhysicalMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, metalness: 0, roughness: 1, aoMapIntensity: 1, specularIntensity: f.brilho ?? .6, side: THREE.DoubleSide, shadowSide: f.dupla ? THREE.DoubleSide : THREE.BackSide });
        m.normalScale.setScalar(f.relevo ?? 1);
        const u = this.u, k = this.meta.k, lo = this.meta.lo;
        u.uEscama.value = 1 / (f.escama ?? this.meta.dim[2] * .045); u.uMicro.value = f.micro ?? .45; u.uGanho.value = f.ganho ?? 1; u.uSeco.value = f.seco ?? .25; u.uClaro.value = f.claro ?? 1; u.uSat.value = f.sat ?? 1; u.uOsso.value = f.osso ?? 0; u.uTodo.value = f.todo ?? 0; u.uAlt.value = this.alt; u.uCEsc.value = 1 / (f.couro ?? this.alt * .5); u.uDobra.value = f.dobra ?? .7;
        const cor4 = (q, o) => { if (q) { const k = new THREE.Color(q[0]); o.value.set(k.r, k.g, k.b, q[1]); } };
        cor4(f.dorso, u.uDorso); cor4(f.mancha, u.uMancha); u.uMEsc.value = 1 / (f.mancha?.[2] ?? this.alt * .16);
        m.customProgramCacheKey = () => `pele${this.id}`;
        m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, u);
            s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
                attribute vec3 _fibra; varying vec3 vB, vNB, vF, vMundo; uniform float uResp, uRaio; uniform vec3 uPeito;`)
                .replace('#include <project_vertex>', `#include <project_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.)).xyz;`)
                .replace('#include <begin_vertex>', `#include <begin_vertex>
                vB = position * ${k.toFixed(5)} + vec3(${lo.map((x) => x.toFixed(5)).join(',')}); vNB = normal; vF = _fibra;
                vec3 dp = vB - uPeito; transformed += normal * uResp * exp(-dot(dp, dp) / (uRaio * uRaio)) / ${k.toFixed(5)};${f.gola ? gola(f.gola, k) : ''}`);
            s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                varying vec3 vB, vNB, vF, vMundo; uniform float uAgua, uMarT, uCorte, uDir, uTempo, uEscama, uMicro, uMolhado, uMEsc, uClaro, uGanho, uSeco, uSat, uOsso, uTodo, uAlt, uCEsc, uDobra; uniform vec4 uDorso, uMancha, uLama; uniform sampler2D uFibra, uEsc, uCouro;
                float carne, borda, umido; vec3 fibraN; float fibraH; vec3 micro, ruga;
                float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
                ${CAUSTICA}
                float rd(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
                    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
                .replace('#include <map_fragment>', `#include <map_fragment>
                vec3 nb = normalize(vNB), torce = vec3(rd(vB * uEscama * .8), rd(vB * uEscama * .8 + 19.), rd(vB * uEscama * .8 + 41.)) - .5, pb = vB * uEscama + torce * .45, bl = pow(abs(nb), vec3(4.)); bl /= bl.x + bl.y + bl.z;
                vec3 tx = texture2D(uEsc, pb.zy).xyz, ty = texture2D(uEsc, pb.xz).xyz, tz = texture2D(uEsc, pb.xy).xyz;
                micro = vec3(0., tx.y - .5, tx.x - .5) * bl.x + vec3(ty.x - .5, 0., ty.y - .5) * bl.y + vec3(tz.x - .5, tz.y - .5, 0.) * bl.z;
                float alturaE = tx.z * bl.x + ty.z * bl.y + tz.z * bl.z;
                /* couro: rachaduras e dobras de poucos centímetros a um palmo, as que se leem com o corpo inteiro no quadro */
                vec3 pc = vB * uCEsc + torce * .12, kx = texture2D(uCouro, pc.zy).xyz, ky = texture2D(uCouro, pc.xz).xyz, kz = texture2D(uCouro, pc.xy).xyz;
                ruga = vec3(0., kx.y - .5, kx.x - .5) * bl.x + vec3(ky.x - .5, 0., ky.y - .5) * bl.y + vec3(kz.x - .5, kz.y - .5, 0.) * bl.z;
                float fundo = kx.z * bl.x + ky.z * bl.y + kz.z * bl.z;
                /* curvatura do relevo esculpido: sulco escurece, crista gasta clareia */
                vec2 px1 = vec2(1.6 / float(textureSize(normalMap, 0).x), 0.); float crista = clamp((texture2D(normalMap, vMapUv + px1).x - texture2D(normalMap, vMapUv - px1).x - texture2D(normalMap, vMapUv + px1.yx).y + texture2D(normalMap, vMapUv - px1.yx).y) * 1.5, -1., 1.);
                float n0 = rd(vB * uMEsc) * .65 + rd(vB * uMEsc * 2.7) * .25 + rd(vB * uMEsc * 9.) * .1, alto = smoothstep(-.15, .75, nb.y + (n0 - .5) * .8);
                /* azul do ORM: .4 boca, .7 dente, 1 olho; essas partes ficam molhadas e sem escamas */
                umido = texture2D(roughnessMap, vMapUv).b;${this.f.olhos?.capa ? ' if (umido > .8) { umido = 0.; diffuseColor.rgb = vec3(.03, .024, .018); }' : ''} float seca = 1. - smoothstep(.2, .34, umido); vec3 crua = diffuseColor.rgb; micro *= seca; ruga *= seca;
                float lum = dot(diffuseColor.rgb, vec3(.3, .6, .1));
                diffuseColor.rgb = mix(diffuseColor.rgb, uDorso.rgb * lum * 3.2, uDorso.a * mix(alto, 1., uTodo));
                diffuseColor.rgb = mix(diffuseColor.rgb, uMancha.rgb * lum * 3., uMancha.a * smoothstep(.50, .62, n0) * (.35 + .65 * mix(alto, 1., uTodo)));
                diffuseColor.rgb = pow(diffuseColor.rgb, vec3(uClaro)) * uGanho;
                /* cada escama tem o seu tom; as pintas seguem o contorno delas em vez de borrar por cima */
                float pinta = smoothstep(.50, .60, rd(vB * uMEsc * 7.) * .7 + rd(vB * uEscama * 2.2) * .3 + (alturaE - .45) * .22), fino = rd(vB * uMEsc * 3.1 + 5.);
                diffuseColor.rgb *= mix(1., .50 + 1.08 * alturaE, uMicro) * mix(1., .50 + .66 * fundo, uDobra) * (1. + .42 * crista) * mix(1., .80, pinta * .8) * mix(1.10, .92, smoothstep(-.7, .6, nb.y));
                diffuseColor.rgb *= mix(vec3(1.09, 1., .86), vec3(.92, 1., 1.05), fino);
                diffuseColor.rgb = max(mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, uSat), 0.);
                /* terra do cenário: grossa nas patas, fina na barriga e no que olha para cima */
                float lama = uLama.a * clamp(smoothstep(.62, .0, vB.y / uAlt + (n0 - .5) * .7) * (.35 + .65 * smoothstep(.3, .62, rd(vB * uEscama * .55) * .6 + (1. - alturaE) * .4)) + .16 * alto * n0, 0., 1.);
                diffuseColor.rgb = mix(diffuseColor.rgb, uLama.rgb * (.55 + .5 * n0), lama);
                diffuseColor.rgb = mix(crua, diffuseColor.rgb, seca);
                /* chifre, unha e placa envelhecem: base escura, veios e manchas de uso */
                { float L = dot(diffuseColor.rgb, vec3(.3, .6, .1)), C = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), o = uOsso * smoothstep(.22, .42, L) * smoothstep(.32, .12, C / max(L, .01) * .5); diffuseColor.rgb = mix(diffuseColor.rgb, L * vec3(.62, .47, .30) * (.55 + .75 * n0) * mix(.7, 1.1, alturaE), o); }
                float n1 = torce.x * .6 + .3 + rd(vB * uEscama * 5.) * .4;
                float sd = (vB.z - uCorte) * uDir + (n1 - .5) * .9 / uEscama;
                carne = step(0., sd) * step(.5, seca); borda = smoothstep(.35 / uEscama, 0., abs(sd)) * seca;
                vec3 T = normalize(vF + 1e-4), B = normalize(cross(nb, T));
                vec2 fu = vec2(dot(vB, T) * .35, dot(vB, B)) * uEscama * .55;
                vec3 ft = texture2D(uFibra, fu).xyz; fibraH = ft.z; fibraN = B * (ft.y - .5) + T * (ft.x - .5) * .3;
                if (sd > -1.5 / uEscama) {
                float junta = 1. - smoothstep(0., ${(this.alt * .5).toFixed(3)}, vB.y), feixe = rd(vec3(fu.x * .9, fu.y * 5., nb.y * 2.)), sulco = smoothstep(0., .07, abs(rd(vB * uEscama * .34 + 7.) - .5));
                float tend = smoothstep(.62, .86, feixe * .55 + n1 * .25 + junta * .34);
                vec3 musc = mix(vec3(.030, .0035, .003), vec3(.135, .017, .012), fibraH * .75 + feixe * .35) * (.65 + .6 * n1) * (.38 + .62 * sulco);
                musc = mix(musc, vec3(.235, .175, .125) * (.45 + .6 * fibraH), tend * .62);
                diffuseColor.rgb = mix(diffuseColor.rgb, musc, carne);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .13, .08), borda * .4); }
                diffuseColor.rgb *= 1. - .35 * uMolhado * (1. - carne);`)
                .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                if (uAgua > 0.) { float ca = caustica(vMundo.xz * .8 + vMundo.y * .25, uMarT); reflectedLight.directDiffuse *= .45 + 2.6 * ca; reflectedLight.directSpecular *= .3 + ca; }
                /* a luz entra na pele e sai avermelhada na passagem para a sombra */
                { float cl = dot(reflectedLight.directDiffuse, vec3(.3, .6, .1)) / (dot(diffuseColor.rgb, vec3(.3, .6, .1)) + .02); reflectedLight.directDiffuse *= mix(vec3(1.22, .93, .82), vec3(1.), smoothstep(0., .7, cl)); }`)
                .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, .88, uSeco);
                roughnessFactor = mix(roughnessFactor, .95, lama);
                roughnessFactor = mix(clamp(roughnessFactor + (.45 - alturaE) * .55 * uMicro + (.7 - fundo) * .3 * uDobra, .3, 1.), .30 + .22 * (1. - fibraH), carne);
                roughnessFactor = clamp(mix(roughnessFactor, roughnessFactor * .42, uMolhado), .06, 1.);
                roughnessFactor = mix(roughnessFactor, umido > .86 ? .07 : umido > .55 ? .24 : .33, smoothstep(.2, .34, umido));`)
                .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                { vec3 dv = mix(micro * uMicro * 1.5 + ruga * uDobra * 1.5, fibraN * 1.7, carne);
                  vec3 dx = dFdx(vB), dy = dFdy(vB), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
                  /* leva o desvio do espaço de repouso para o da câmera pelas derivadas da posição */
                  vec3 nn = normalize(cross(dx, dy)); mat3 A = mat3(dx, dy, nn * length(dx)); mat3 C = mat3(px, py, normalize(cross(px, py)) * length(px));
                  if (abs(determinant(A)) > 1e-20) normal = normalize(normal + C * (inverse(A) * dv)); }`);
        };
        return m;
    }

    /** Pelo em cascas: camadas finas da própria pele, cada uma com fios mais ralos e mais curtos que a de baixo. */
    pelagem(map) {
        const { c, d, x = 0, cor, bico = .22 } = this.f.pelo, { k, lo, fim } = this.meta, r = this.repouso, N = nivel.leve ? 7 : 14, zb = r.head.z + (fim.head[2] - r.head.z) * bico, xm = x || 1e3, u = this.u, tom = new THREE.Color(cor || '#ffffff');
        for (let i = 1; i <= N; i++) {
            const m = new THREE.MeshStandardMaterial({ map, roughness: .92 }), casca = { value: i / N };
            m.customProgramCacheKey = () => `pelo${this.id}`;
            m.onBeforeCompile = (s) => {
                Object.assign(s.uniforms, { casca, uCorte: u.uCorte, uDir: u.uDir, uGanho: u.uGanho, uSat: u.uSat });
                s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB, vNB; varying float vF; uniform float casca;')
                    .replace('#include <begin_vertex>', `#include <begin_vertex>
                    vB = position * ${k.toFixed(5)} + vec3(${lo.map((v) => v.toFixed(5)).join(',')}); vNB = normal; vF = smoothstep(${xm.toFixed(3)}, ${(xm * .55).toFixed(3)}, abs(vB.x)) * smoothstep(${zb.toFixed(3)}, ${(zb - (fim.head[2] - r.head.z) * .7).toFixed(3)}, vB.z);
                    transformed += (normal * casca + vec3(0., -.35, -.95) * casca * casca * .9) * ${c.toFixed(4)} * vF / ${k.toFixed(5)};`);
                s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
                    varying vec3 vB, vNB; varying float vF; uniform float casca, uCorte, uDir, uGanho, uSat; vec3 sorte(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }`)
                    .replace('#include <map_fragment>', `#include <map_fragment>
                    if (vF < .04 || (vB.z - uCorte) * uDir > 0.) discard;
                    vec3 n = abs(vNB); vec2 p = (n.x > n.y && n.x > n.z ? vB.zy : n.y > n.z ? vB.xz : vB.xy) * ${d.toFixed(1)}, q = floor(p); vec3 s = sorte(q); vec2 e = fract(p) - .5 - (s.xy - .5) * .5;
                    float tufo = sorte(floor(p * .16) + 7.).x; if (casca > vF * (.35 + .65 * s.z) * (.7 + .3 * tufo) || length(e) > .52 * (1.05 - casca * .8)) discard;
                    diffuseColor.rgb *= uGanho * vec3(${tom.r.toFixed(4)}, ${tom.g.toFixed(4)}, ${tom.b.toFixed(4)}) * mix(.38, 1.35, casca) * (.72 + .5 * s.x) * (.85 + .3 * tufo); diffuseColor.rgb = max(mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, uSat * .8), 0.);`);
            };
            const o = new THREE.SkinnedMesh(this.pele.geometry, m); o.bind(this.pele.skeleton, this.pele.bindMatrix); o.position.copy(this.pele.position); o.quaternion.copy(this.pele.quaternion); o.scale.copy(this.pele.scale); o.receiveShadow = true; o.frustumCulled = false; this.pele.parent.add(o);
        }
    }

    /** Cobre as patas e a barriga com a terra do lugar. */
    suja(cor, k) { this.u.uLama.value.set(cor.r, cor.g, cor.b, k); }

    get ritmoResp() { return 1.5 / Math.pow(this.alt, .3); }

    prepara() {
        const o = this.ossos, r = this.repouso, h = this.alt, f = this.f;
        this.lista = (p) => Object.keys(o).filter((n) => n.startsWith(p) && /\d$/.test(n)).sort((x, y) => parseInt(x.replace(/\D/g, ''), 10) - parseInt(y.replace(/\D/g, ''), 10)).map((n) => o[n]);
        this.cauda = this.lista('tail'); this.pescoco = this.lista('neck'); this.corpo = this.lista('spine');
        this.membros = [];
        if (o.thighL) {
            const q = !!o.fthighL;
            this.membros.push(new Membro(this, ['thigh', 'shin', 'meta', 'toe'], 'L', 0), new Membro(this, ['thigh', 'shin', 'meta', 'toe'], 'R', .5));
            if (q) this.membros.push(new Membro(this, ['fthigh', 'fshin', 'fmeta', 'ftoe'], 'L', .25, true), new Membro(this, ['fthigh', 'fshin', 'fmeta', 'ftoe'], 'R', .75, true));
            for (const m of this.membros) {
                const par = this.membros.filter((n) => n.dobra === m.dobra);
                m.centro = par.reduce((s, n) => s + n.r[3].z, 0) / par.length;
                m.centro = mistura(m.centro, m.r[0].z + (q ? .05 : .12) * h, .6);
            }
        }
        if (this.membros.length && f.modo !== 'nada' && f.modo !== 'voa') {
            const base = new THREE.MeshBasicMaterial({ map: sombraMacia(), color: 0x000000, transparent: true, depthWrite: false, toneMapped: false });
            this.contatos = this.membros.map((mb) => {
                const q = new THREE.Mesh(PLANO, base.clone()); q.renderOrder = 2; q.userData.m = mb; q.userData.r = (mb.dedo * 1.5 + h * .10); this.raiz.add(q); return q;
            });
            this.corpoSombra = new THREE.Mesh(PLANO, base.clone()); this.corpoSombra.renderOrder = 2; this.corpoSombra.material.opacity = f.sombraCorpo ?? .42; this.corpoSombra.scale.set(this.meta.dim[0] * 1.5, 1, h * 2.4); this.raiz.add(this.corpoSombra);
        }
        const [e0, e1] = [...(f.olhos?.p || [])].sort((a, b) => a[0] - b[0]), guinada = e1 ? -Math.atan2(e1[2] - e0[2], e1[0] - e0[0]) : 0;
        this.olhos = (f.olhos?.p || []).map(([x, y, z]) => { const { r: raio, cor, fenda = 0, pele, lado = 1.32, capa } = f.olhos, e = globo(raio, cor, fenda, pele, capa); e.position.set(x, y, z).sub(r.head); e.rotation.set(0, guinada + (x === e1[0] ? 1 : -1) * lado, 0); o.head.add(e); return e; }); this.pisca = 2;
        this.guina = {};
        const fio = (ns, sinal, ini) => ns.reduce((ant, n, i) => {
            const A = r[n], B = i + 1 < ns.length ? r[ns[i + 1]] : new THREE.Vector3(...this.fim[n]), y = sinal > 0 ? -Math.atan2(B.x - A.x, B.z - A.z) : Math.atan2(B.x - A.x, A.z - B.z);
            this.guina[n] = y - ant; return y;
        }, ini);
        if (Math.abs(this.meta.fim.head[0] - r.hips.x) > this.alt * .1 || f.modo === 'nada') {
            fio(['hips', ...this.corpo.map((x) => x.name), ...this.pescoco.map((x) => x.name), 'head'], 1, 0);
            fio(this.cauda.map((x) => x.name), -1, this.guina.hips);
        }
        this.raiz.position.x = -r.hips.x;
        if (f.reta) {
            let ant = 0;
            this.enrola = this.cauda.map((bn, i) => {
                const A = r[bn.name], B = this.cauda[i + 1] ? r[this.cauda[i + 1].name] : new THREE.Vector3(...this.fim[bn.name]);
                let ang = Math.atan2(B.y - A.y, A.z - B.z); if (ang < -Math.PI / 2) ang += 2 * Math.PI;
                const alvo = mistura(ang, .02 + i * .012, f.reta), giro = alvo - ang, loc = giro - ant; ant = giro; return loc;
            });
        }
        const p = this.corpo.at(-1) ? r[this.corpo.at(-1).name] : r.hips;
        this.u.uPeito.value.set(0, p.y - h * .12, p.z + h * .1); this.u.uRaio.value = h * .27;
        this.quadril0 = o.hips.position.clone();
        this.centroCorpo = new THREE.Vector3(0, r.hips.y, (r.hips.z + p.z) / 2);
        this.comp = this.meta.dim[2] * (f.tam ?? 1); this.camada = 0;
        this.g.scale.setScalar(f.tam ?? 1);
    }

    /** Camadas: 0 mostra a pele inteira, 1 a musculatura inteira. */
    set camada(k) { const L = this.meta.dim[2], z0 = this.meta.base[2], m = .5 / this.u.uEscama.value + L * .02; this.u.uDir.value = 1; this.u.uCorte.value = k <= 0 ? 1e6 : z0 + L + m - (L + 2 * m) * k; }

    ruge(forca = 1) { this.rugido = { t: 0, f: forca }; }
    /** Vocalização de boca fechada: o papo infla e a cabeça baixa. */
    murmura() { this.rugido = { t: 0, f: -.6, fechada: true }; }
    morde() { this.mordida = { t: 0 }; }

    update(dt) {
        dt = Math.min(dt, .05); this.t += dt;
        this.pisca -= dt; if (this.pisca < -.26) this.pisca = 2.5 + Math.random() * 5;
        { const k = this.pisca < 0 ? Math.sin(-this.pisca / .26 * Math.PI) : 0; for (const e of this.olhos) if (e.capa) e.capa.fecha.value = k; else if (e.palpebra) e.palpebra.rotation.x = mistura(-.85, 1.25, k); }
        const { t, ossos: o, f } = this, h = this.alt;
        this.vel = rumo(this.vel, this.velAlvo, 2.2, dt); this.peso = rumo(this.peso, this.velAlvo > .02 ? 1 : 0, 3, dt);
        let boca = this.bocaAlvo, ergue = 0, treme = 0;
        if (this.rugido) {
            const r = this.rugido; r.t += dt; const k = suave(0, .35, r.t) * (1 - suave(1.9, 2.7, r.t));
            if (!r.fechada) boca = Math.max(boca, k); ergue = k * .22 * r.f; this.papo = r.fechada ? k : 0; treme = k * Math.sin(t * 46) * .006; if (r.t > 2.8) this.rugido = null;
        }
        if (this.mordida) {
            const m = this.mordida; m.t += dt; const ab = suave(0, .35, m.t), fe = suave(.42, .5, m.t);
            boca = ab * (1 - fe); ergue = .12 * ab - .3 * fe * (1 - suave(.7, 1.2, m.t)); if (m.t > 1.3) this.mordida = null;
        }
        this.boca = rumo(this.boca, boca, this.mordida ? 30 : 9, dt);
        this.olhar.x = rumo(this.olhar.x, this.olharAlvo.x, 2.4, dt); this.olhar.y = rumo(this.olhar.y, this.olharAlvo.y, 2.4, dt);
        const resp = Math.sin(t * this.ritmoResp);
        this.u.uResp.value = h * (.011 * (resp + .2) + .024 * (this.papo || 0)); this.u.uTempo.value = t; if (this.tempoMar) this.u.uMarT.value = this.tempoMar.value;
        if (o.jaw) o.jaw.rotation.x = mistura(-(f.fecha ?? 0), f.abre ?? .5, this.boca * (f.boca ?? 1)) + resp * .006;
        this[f.modo ?? 'anda'](dt, ergue, treme);
    }

    anda(dt, ergue, treme) {
        const { t, ossos: o, peso: w, f } = this, vel = this.vel / (f.tam ?? 1), h = this.alt, S = Math.min(passadaDe(vel, h), h * 3), beta = mistura(.66, .5, suave(.5, 3, (vel * vel) / (G * h) * 4));
        this.fase = (this.fase + (dt * vel) / Math.max(S, .01)) % 1; this.passada = S;
        const F = this.fase * 2 * Math.PI, quad = this.membros.length > 2, c2 = Math.cos(2 * F), s1 = Math.sin(F);
        o.hips.position.copy(this.quadril0);
        o.hips.position.y += w * h * (-.035 + .014 * c2) + Math.sin(t * .7) * h * .003; o.hips.position.x += w * h * .025 * Math.cos(F);
        o.hips.rotation.set(w * .012 * c2 - ergue * .25, w * .07 * s1, w * .03 * Math.cos(F) + this.gira * .04);
        const nb = this.corpo.length, nn = this.pescoco.length, nt = this.cauda.length, L = this.olhar;
        this.corpo.forEach((b, i) => b.rotation.set(-ergue * .3 / nb, (-w * .10 * s1 + this.gira * .12) / nb, -w * .035 * Math.cos(F) / nb));
        const pz = f.pescoco ?? 0;
        this.pescoco.forEach((b, i) => { const k = 1 / (nn + 1), g = (i + 1) / nn; b.rotation.set((-L.y - ergue * .8 + pz) * k + w * .02 * Math.cos(2 * F - g) + Math.sin(t * .5 + g) * .012, (L.x + w * .05 * s1) * k + Math.sin(t * .31 + g * 1.4) * .02, 0); });
        const ca = f.cabeca ?? 0;
        o.head.rotation.set((-L.y - ergue * .4) / (nn + 1) + ca - pz * .5 - w * .02 * c2 + treme, L.x / (nn + 1) + Math.sin(t * .43) * .03 + treme, L.x * -.12 + Math.sin(t * .37 + 1) * .02);
        const cr = f.cauda ?? 0;
        this.cauda.forEach((b, i) => { const g = i / nt; b.rotation.set((this.enrola ? this.enrola[i] : 0) + (cr + Math.sin(t * .6 - g * 2) * .025 - ergue * .1) / nt * 2 + w * .012 * Math.cos(2 * F - g * 3), Math.sin(t * .55 - g * 2.6) * .045 + w * .055 * Math.sin(F - g * 3.4) - this.gira * .09, 0); });
        for (const s of ['L', 'R']) {
            const k = s === 'L' ? 1 : -1, u = o['uparm' + s];
            if (u && !o['wing1' + s]) { u.rotation.set(Math.sin(t * .8 + k) * .03 + w * .06 * Math.sin(2 * F), 0, 0); o['fore' + s].rotation.x = Math.sin(t * .7 + k * .5) * .04; o['hand' + s].rotation.x = Math.sin(t * .9 + k) * .06; }
        }
        this.g.updateMatrixWorld(true); this.inv = m4.clone().copy(this.raiz.matrixWorld).invert();
        const elev = h * (quad ? .10 : .13);
        for (const m of this.membros) { m.passo(this.fase, S, quad ? .68 : beta, w, elev); const antes = m.toca; m.toca = m.pisa && w > .5; if (m.toca && !antes) this.aoPisar?.(m); m.resolve(); }
        this.contatos?.forEach((q) => { const m = q.userData.m, y = Math.max(m.pe.y - m.r[3].y, 0) / h, k = 1 / (1 + y * 9); q.position.set(m.pe.x, .018, m.pe.z + m.dedo * .35); q.scale.setScalar(q.userData.r * (1.9 + y * 3)); q.material.opacity = .95 * k * k; });
        if (this.corpoSombra) this.corpoSombra.position.set(this.quadril0.x, .016, this.centroCorpo.z);
    }

    /** Natação: onda no corpo (mosassauros, ictiossauros, peixes) ou voo submarino (plesiossauros). */
    nada(dt, ergue) {
        const { t, ossos: o, f, guina: g0 } = this, gy = (b) => g0[b.name] || 0, w = t * (f.ritmo ?? 2) * (.6 + this.vel * .12), am = f.onda ?? .12, r = f.remo ?? .2, nt = this.cauda.length;
        o.hips.rotation.set(0, gy(o.hips) + Math.sin(w) * am * .25, this.gira * .3);
        this.corpo.forEach((b) => b.rotation.set(0, gy(b) - Math.sin(w + .5) * am * .28, 0));
        this.pescoco.forEach((b, i) => b.rotation.set((-this.olhar.y - ergue) / this.pescoco.length + Math.sin(t * .4 + i * .3) * .02, gy(b) - Math.sin(w + .8) * am * .22 / this.pescoco.length + this.olhar.x / this.pescoco.length + Math.sin(t * .33 - i * .35) * .035 * (f.pescocoSolto ?? 0), 0));
        o.head.rotation.set(-ergue * .5, gy(o.head) - Math.sin(w + 1) * am * .2 + this.olhar.x * .2, 0);
        this.cauda.forEach((b, i) => b.rotation.set(0, gy(b) + Math.sin(w - (i / nt) * 2.6) * am * (.35 + 1.1 * i / nt) - this.gira * .06, 0));
        for (const s of ['L', 'R']) {
            const k = s === 'L' ? 1 : -1;
            for (const [n, a0] of [['ffin', 0], ['hfin', f.defasa ?? 1.4]]) {
                const p = o[n + '1' + s]; if (!p) continue;
                const y = Math.sin(w * (f.batida ?? .5) - a0);
                p.rotation.set(Math.cos(w * (f.batida ?? .5) - a0) * r * .6, 0, k * y * r); o[n + '2' + s].rotation.z = k * Math.sin(w * (f.batida ?? .5) - a0 - .7) * r * .7;
            }
            const g = o['thigh' + s]; if (g) { g.rotation.x = Math.sin(w * .5 + k) * .12; o['shin' + s].rotation.x = .1 + Math.sin(w * .5 + k - .6) * .14; }
        }
    }

    /** Voo: batidas curtas intercaladas com planeio, como as aves planadoras grandes. */
    voa(dt, ergue) {
        const { t, ossos: o, f } = this, ciclo = (t * .11) % 1, bate = this.bateAlvo ?? (suave(.0, .06, ciclo) * (1 - suave(.42, .52, ciclo)));
        this.bate = rumo(this.bate ?? 0, bate, 2, dt);
        const w = t * (f.ritmo ?? 3.4), A = this.bate, s0 = Math.sin(w), s1 = Math.sin(w - .7), di = f.diedro ?? .06;
        o.hips.position.y = this.quadril0.y - A * s0 * this.alt * .10; o.hips.rotation.set((f.arfagem ?? 0) - .04 * A * Math.cos(w), 0, -this.gira * .5);
        for (const s of ['L', 'R']) {
            const k = s === 'L' ? 1 : -1;
            o['uparm' + s].rotation.z = k * (di + s0 * .48 * A + Math.sin(t * .9 + k) * .015); o['fore' + s].rotation.z = k * (-di * .6 + s1 * .22 * A - .12 * A);
            o['wing1' + s].rotation.set(0, k * .12 * A * Math.max(0, -s1), k * (-di * .5 + s1 * .24 * A + Math.sin(t * 1.3) * .01)); o['wing2' + s].rotation.z = k * (Math.sin(w - 1.3) * .26 * A + .05);
            const g = o['thigh' + s]; if (g) g.rotation.x = .05 * Math.sin(w - 1);
        }
        const nn = this.pescoco.length || 1; this.pescoco.forEach((b, i) => b.rotation.set((-this.olhar.y - ergue + (f.pescoco ?? 0)) / nn + A * .03 * s0, this.olhar.x / nn + Math.sin(t * .4 + i * .3) * .03, 0));
        o.head.rotation.set((f.cabeca ?? 0) - A * .04 * s0, this.olhar.x * .3, 0);
    }
}
