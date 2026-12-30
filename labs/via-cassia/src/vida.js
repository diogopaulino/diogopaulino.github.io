/**
 * Via Cássia · o que se mexe em volta de Aulo.
 *
 * PÉTALAS    quads sem estado: posição = função do tempo, em volta de um centro móvel.
 * COTOVIAS   bandos pousados na lavoura. Levantam quando Aulo chega a 11 m e somem subindo:
 *            p(τ) = pouso + fuga·(4,2·τ) + (0, 2,6·τ + 0,35·τ², 0) + volta espiral
 * BORBOLETAS passeio de senos perto das papoulas e da giesta.
 * COLHEITA   plantas maduras ao alcance da mão, na beira da estrada. Passar com a mão estendida
 *            a menos de ALCANCE metros colhe. A coroa pede as quantidades de RECEITA.
 */
import * as THREE from 'three';
import { clamp, seeded, TAU } from '../../shared/gfx/core.js';
import { altura, eixo } from './caminho.js';

export const ALCANCE = 0.62;
export const RECEITA = { espiga: 10, papoula: 6, giesta: 4, oliveira: 4 };

/** [planta, z inicial, z final, quantas, distância ao eixo] */
const CANTEIROS = [
    ['giesta', 28, 62, 3, 3.75],
    ['espiga', 116, 256, 14, 5.05],
    ['papoula', 268, 330, 3, 3.7],
    ['papoula', 412, 520, 6, 3.95],
    ['giesta', 430, 530, 4, 4.3],
    ['oliveira', 618, 756, 7, 4.42],
    ['espiga', 782, 862, 5, 5.05]
];

export function plantaColheita() {
    const rnd = seeded(1453);
    const lista = [];
    for (const [tipo, z0, z1, n, d] of CANTEIROS) {
        let lado = rnd.sign();
        for (let i = 0; i < n; i++) {
            const z = z0 + (i + rnd.range(0.2, 0.8)) * (z1 - z0) / n;
            // o lado só troca de três em três: Aulo não precisa ziguezaguear
            if (i && i % 3 === 0) lado = -lado;
            const s = tipo === 'oliveira' ? (z < 690 ? lado : -1) : tipo === 'espiga' && z > 700 ? 1 : lado;
            const x = eixo(z) + s * d;
            lista.push({ tipo, x, z, lado: s, y: altura(x, z), colhida: false });
        }
    }
    return lista.sort((a, b) => a.z - b.z);
}

function quads(n, vertex, fragment, uniforms, { aditivo = false } = {}) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    const s = new Float32Array(n * 4);
    const rnd = seeded(n);
    for (let i = 0; i < s.length; i++) s[i] = rnd();
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide, transparent: aditivo, depthWrite: !aditivo, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    return o;
}

const GIRA = 'mat2 gira(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }';

function passaro() {
    // corpo em fuso, cauda e duas asas com dobra: aAsa diz quanto cada vértice bate
    const v = [];
    const a = [];
    const tri = (p, w) => { p.forEach(q => v.push(...q)); a.push(...w); };
    const nariz = [0, 0, 0.13];
    const costas = [0, 0.035, 0.02];
    const barriga = [0, -0.035, 0.01];
    const rabo = [0, 0, -0.12];
    for (const l of [-1, 1]) {
        const flanco = [l * 0.032, 0, 0.01];
        for (const [p, q, r] of [[nariz, costas, flanco], [nariz, barriga, flanco], [rabo, costas, flanco], [rabo, barriga, flanco]]) tri([p, q, r], [0, 0, 0]);
        tri([[0, 0.005, -0.09], [l * 0.045, 0.005, -0.20], [0, 0.005, -0.17]], [0, 0, 0]);
        tri([[l * 0.02, 0.01, 0.07], [l * 0.12, 0.01, 0.06], [l * 0.02, 0.01, -0.05]], [0, 0.5, 0]);
        tri([[l * 0.12, 0.01, 0.06], [l * 0.13, 0.01, -0.045], [l * 0.02, 0.01, -0.05]], [0.5, 0.5, 0]);
        tri([[l * 0.12, 0.01, 0.06], [l * 0.25, 0.01, -0.03], [l * 0.13, 0.01, -0.045]], [0.5, 1, 0.5]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('aAsa', new THREE.Float32BufferAttribute(a, 1));
    return g;
}

export function criaVida(stage, tempo, colheita) {
    const grupo = new THREE.Group();
    stage.scene.add(grupo);
    const luz = { value: new THREE.Color() };

    /* pétalas da arena */
    const petU = { uT: tempo, uC: { value: new THREE.Vector3() }, uQtd: { value: 0 }, uLuz: luz };
    const petalas = quads(stage.tier === 'low' ? 260 : 620, `
        attribute vec4 aS; uniform float uT, uQtd; uniform vec3 uC; varying vec2 vU; varying vec3 vCor; varying float vL;
        ${GIRA}
        void main() {
            float q = fract(uT / (7.0 + aS.w * 4.0) + aS.x);
            vec3 c = uC + vec3((aS.y - 0.5) * 34.0, 15.0 * (1.0 - q), (aS.z - 0.5) * 34.0);
            c.x += sin(uT * (1.1 + aS.w) + aS.x * 40.0) * 0.6;
            c.z += cos(uT * (0.9 + aS.y) + aS.w * 40.0) * 0.6;
            vec3 p = vec3(position.x * 0.62, position.y, 0.22 * position.x * position.x) * (0.055 + 0.035 * aS.w) * step(aS.w, uQtd);
            p.xy = gira(aS.x * 40.0 + uT * 1.7) * p.xy;
            p.yz = gira(aS.y * 40.0 + uT * (1.5 + aS.z * 2.0)) * p.yz;
            vU = uv; vL = 0.55 + 0.45 * abs(sin(aS.y * 40.0 + uT * (1.5 + aS.z * 2.0)));
            vCor = mix(vec3(0.62, 0.045, 0.05), vec3(0.86, 0.52, 0.46), step(0.62, aS.z));
            gl_Position = projectionMatrix * viewMatrix * vec4(c + p, 1.0);
        }`, `
        varying vec2 vU; varying vec3 vCor; varying float vL; uniform vec3 uLuz;
        void main() { vec2 p = vU * 2.0 - 1.0; if (dot(p, p) > 1.0 - 0.3 * p.y) discard; gl_FragColor = vec4(vCor * uLuz * vL, 1.0); }`, petU);
    petalas.visible = false;
    grupo.add(petalas);

    /* cotovias */
    const rnd = seeded(77);
    const bandos = [[96, 6], [150, -9], [214, 10], [300, -10], [446, 9], [508, -8], [600, 9], [716, -11], [806, 10]].map(([z, d]) => ({ z, x: eixo(z) + d, voou: -1, n: 9, lado: Math.sign(d) }));
    const total = bandos.reduce((s, b) => s + b.n, 0);
    const gp = new THREE.InstancedBufferGeometry();
    const pb = passaro();
    gp.setAttribute('position', pb.attributes.position);
    gp.setAttribute('aAsa', pb.attributes.aAsa);
    const pouso = new Float32Array(total * 4);
    const partida = new Float32Array(total).fill(-1);
    let k = 0;
    for (const b of bandos) {
        b.i0 = k;
        for (let i = 0; i < b.n; i++, k++) {
            const x = b.x + rnd.range(-3.2, 3.2);
            const z = b.z + rnd.range(-3.2, 3.2);
            pouso.set([x, altura(x, z) + 0.16, z, rnd()], k * 4);
        }
    }
    gp.setAttribute('iPouso', new THREE.InstancedBufferAttribute(pouso, 4));
    const atrPart = new THREE.InstancedBufferAttribute(partida, 1);
    atrPart.setUsage(THREE.DynamicDrawUsage);
    gp.setAttribute('iPart', atrPart);
    gp.instanceCount = total;
    const aves = new THREE.Mesh(gp, new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { uT: tempo, uLuz: luz },
        vertexShader: `
            attribute float aAsa, iPart; attribute vec4 iPouso; uniform float uT; varying float vC;
            ${GIRA}
            void main() {
                float s = iPouso.w;
                float tau = iPart < 0.0 ? 0.0 : max(0.0, uT - iPart - s * 0.7);
                float voa = smoothstep(0.0, 0.25, tau);
                float a = s * 2.4 - 1.2 + tau * (0.5 * sin(s * 30.0));
                vec3 p = position * 1.25;
                // bate, plana um instante e volta a bater
                float bate = sin(uT * 46.0 + s * 60.0) * smoothstep(-0.5, 0.1, sin(uT * 3.1 + s * 20.0));
                p.y += abs(p.x) * aAsa * (bate * 1.1 * voa);
                p.x *= mix(1.0 - 0.62 * step(0.01, aAsa), 1.0, voa);
                p.yz = gira(-0.35 * voa) * p.yz;
                p.xz = gira(-a) * p.xz;
                vec3 c = iPouso.xyz + vec3(sin(a), 0.0, cos(a)) * tau * (3.4 + s * 1.8);
                c.y += tau * 2.3 + 0.32 * tau * tau;
                c.x += sin(tau * 1.7 + s * 9.0) * 0.8 * voa;
                vC = 0.55 + 0.45 * smoothstep(-0.03, 0.04, position.y) + aAsa * 0.2;
                gl_Position = (tau > 9.0) ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(c + p, 1.0);
            }`,
        fragmentShader: 'varying float vC; uniform vec3 uLuz; void main() { gl_FragColor = vec4(vec3(0.24, 0.165, 0.10) * vC * uLuz, 1.0); }'
    }));
    aves.frustumCulled = false;
    grupo.add(aves);

    /* borboletas */
    const borb = quads(stage.tier === 'low' ? 14 : 34, `
        attribute vec4 aS; uniform float uT; uniform vec3 uC; varying vec2 vU; varying vec3 vCor;
        ${GIRA}
        void main() {
            float t = uT * (0.35 + aS.w * 0.2) + aS.x * 60.0;
            vec3 c = uC + vec3((aS.y - 0.5) * 15.0 + sin(t * 1.3) * 1.4, 0.75 + aS.z * 0.6 + 0.28 * sin(t * 5.1) + 0.2 * sin(t * 2.3), (aS.x - 0.5) * 20.0 + cos(t) * 1.4);
            vec3 p = vec3(position.xy, 0.0) * vec3(0.085, 0.062, 1.0);
            float b = 0.35 + 0.95 * abs(sin(uT * 13.0 + aS.x * 50.0));
            p.z = abs(p.x) * sin(b); p.x *= cos(b);
            p.yz = gira(1.15) * p.yz;
            p.xz = gira(t * 1.9) * p.xz;
            vU = uv; vCor = aS.w > 0.5 ? vec3(0.86, 0.80, 0.62) : vec3(0.80, 0.34, 0.06);
            gl_Position = projectionMatrix * viewMatrix * vec4(c + p, 1.0);
        }`, `
        varying vec2 vU; varying vec3 vCor; uniform vec3 uLuz;
        void main() {
            vec2 p = abs(vU * 2.0 - 1.0); float y = vU.y * 2.0 - 1.0;
            float asa = length((vec2(p.x, y) - vec2(0.52, 0.32)) / vec2(0.50, 0.62));
            asa = min(asa, length((vec2(p.x, y) - vec2(0.40, -0.45)) / vec2(0.38, 0.45)));
            if (asa > 1.0 && p.x > 0.07) discard;
            gl_FragColor = vec4(vCor * mix(1.0, 0.25, smoothstep(0.72, 0.98, asa) + step(p.x, 0.07)) * uLuz, 1.0);
        }`, { uT: tempo, uC: { value: new THREE.Vector3(0, -99, 0) }, uLuz: luz });
    grupo.add(borb);

    /* brilho das plantas maduras */
    const gB = new THREE.InstancedBufferGeometry();
    const plano = new THREE.PlaneGeometry(1, 1);
    gB.index = plano.index;
    gB.setAttribute('position', plano.attributes.position);
    gB.setAttribute('uv', plano.attributes.uv);
    const onde = new Float32Array(colheita.length * 4);
    const atrOnde = new THREE.InstancedBufferAttribute(onde, 4);
    atrOnde.setUsage(THREE.DynamicDrawUsage);
    gB.setAttribute('iOnde', atrOnde);
    gB.instanceCount = colheita.length;
    const brilho = new THREE.Mesh(gB, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: tempo },
        vertexShader: `
            attribute vec4 iOnde; uniform float uT; varying vec2 vU; varying float vF;
            void main() {
                vU = uv;
                vec4 c = viewMatrix * vec4(iOnde.xyz, 1.0);
                float d = -c.z;
                vF = iOnde.w * smoothstep(34.0, 20.0, d) * smoothstep(0.8, 2.2, d) * (0.55 + 0.45 * sin(uT * 2.6 + iOnde.x * 3.0));
                c.xy += position.xy * (0.30 + d * 0.012) * iOnde.w;
                gl_Position = projectionMatrix * c;
            }`,
        fragmentShader: `
            varying vec2 vU; varying float vF;
            void main() {
                vec2 p = abs(vU * 2.0 - 1.0);
                float raio = max(0.0, 1.0 - length(p));
                float estrela = 0.012 / (p.x * p.y * 6.0 + 0.012) * raio * raio;
                float f = (estrela * 0.9 + pow(raio, 5.0)) * vF;
                gl_FragColor = vec4(vec3(1.0, 0.80, 0.42) * f * 1.7, f);
            }`
    }));
    brilho.frustumCulled = false;
    grupo.add(brilho);
    const ALTO = { espiga: 1.12, papoula: 0.82, giesta: 1.02, oliveira: 1.08 };
    function marca() {
        colheita.forEach((c, i) => onde.set([c.x, c.y + ALTO[c.tipo], c.z, c.colhida ? 0 : 1], i * 4));
        atrOnde.needsUpdate = true;
    }
    marca();

    /* sementes que saltam da mão */
    const N = 90;
    const gs = new THREE.InstancedBufferGeometry();
    gs.index = plano.index;
    gs.setAttribute('position', plano.attributes.position);
    gs.setAttribute('uv', plano.attributes.uv);
    const sP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-99), 4);
    const sV = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    for (const a of [sP, sV]) a.setUsage(THREE.DynamicDrawUsage);
    gs.setAttribute('iP', sP);
    gs.setAttribute('iV', sV);
    gs.instanceCount = N;
    let prox = 0;
    const sementes = new THREE.Mesh(gs, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uT: tempo, uLuz: luz },
        vertexShader: `
            attribute vec4 iP, iV; uniform float uT; varying vec2 vU; varying float vA; varying float vT;
            void main() {
                float t = max(0.0, uT - iP.w);
                vU = uv; vT = iV.w; vA = (iP.w < 0.0 ? 0.0 : 1.0) * (1.0 - smoothstep(0.7, 1.7, t));
                vec3 c = iP.xyz + iV.xyz * (1.0 - exp(-2.2 * t)) / 2.2 + vec3(0.32 * t, -0.42 * t * t, 0.2 * t);
                vec4 v = viewMatrix * vec4(c, 1.0);
                v.xy += position.xy * (iV.w > 0.5 ? 0.030 : 0.015) * step(0.01, vA);
                gl_Position = projectionMatrix * v;
            }`,
        fragmentShader: `
            varying vec2 vU; varying float vA, vT; uniform vec3 uLuz;
            void main() { float d = length(vU * 2.0 - 1.0); if (d > 1.0) discard; gl_FragColor = vec4((vT > 0.5 ? vec3(0.95, 0.70, 0.32) : vec3(0.85, 0.68, 0.40)) * uLuz * 1.2, vA * (1.0 - d * d)); }`
    }));
    sementes.frustumCulled = false;
    grupo.add(sementes);
    function solta(p, n, festa) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU;
            const f = festa ? 0.5 + Math.random() * 0.9 : 0.15 + Math.random() * 0.35;
            sP.setXYZW(prox, p.x + (Math.random() - 0.5) * 0.14, p.y + (Math.random() - 0.3) * 0.1, p.z + (Math.random() - 0.5) * 0.14, tempo.value);
            sV.setXYZW(prox, Math.cos(a) * f, (festa ? 0.9 : 0.35) * Math.random() + 0.15, Math.sin(a) * f, festa ? 1 : 0);
            prox = (prox + 1) % N;
        }
        sP.needsUpdate = sV.needsUpdate = true;
    }

    return {
        grupo,
        petalas: petU,
        marca,
        solta,
        /** Repõe os bandos no pouso. */
        reinicia() { partida.fill(-1); atrPart.needsUpdate = true; bandos.forEach(b => { b.voou = -1; }); marca(); },
        atualiza({ x, y, z, naArena, papoulas }) {
            const s = stage.sky;
            luz.value.copy(s.lightColor).multiplyScalar(Math.min(3, s.lightIntensity) * 0.30).add(_cor.setRGB(0.22, 0.24, 0.28));
            petU.uC.value.set(x, 0, z);
            petalas.visible = naArena && petU.uQtd.value > 0.01;
            aves.visible = brilho.visible = !naArena;
            borb.visible = !naArena && papoulas > 0.05;
            if (naArena) return null;
            borb.material.uniforms.uC.value.set(eixo(z + 5), y, z + 5);
            for (const b of bandos) {
                if (b.voou >= 0 || Math.hypot(b.x - x, b.z - z) > 11) continue;
                b.voou = tempo.value;
                partida.fill(tempo.value, b.i0, b.i0 + b.n);
                atrPart.needsUpdate = true;
                return clamp((b.x - x) / 10, -1, 1);
            }
            return null;
        }
    };
}
const _cor = new THREE.Color();
