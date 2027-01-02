/**
 * Gladiador · Anfiteatro Flávio, o Coliseu.
 *
 * PLANTA — tudo nasce de uma elipse. O ponto a s metros da arena, no ângulo θ, é
 *   x = (24 + s)·sen θ     z = (41,5 + s)·cos θ
 *   arena 83 × 48 m · muro externo 188 × 153 m (s = 52,5) · altura 48,5 m
 * ARQUIBANCADA — um único perfil (s, y) varrido em θ: pódio, primum, secundum, summum e pórtico.
 * TOLDO — a sombra do velário é analítica: o raio que sai de P na direção do sol cruza a altura
 *   do anel em Q = P + L·(h / L.y); há sol se Q cai dentro da abertura elíptica.
 * PÚBLICO — gente instanciada em 24 cunhas com dois níveis de detalhe. Cada pessoa tem um limiar
 *   sorteado: levanta quando o clamor do seu quadrante passa dele.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldUV, clamp, damp, GLSL_NOISE, lerp, noise2, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { pbrMaterial } from '../../shared/gfx/assets.js';
import { conjunto, repeteTextura } from './texturas.js';
import { AX, AZ, CENTRO_Z, FORA, SAIDA } from './medidas-arena.js';
export { AX, AZ, CENTRO_Z, FORA, SAIDA } from './medidas-arena.js';

const VAO = 2.2;
const ABERTURA = 14;
const ALTO_TOLDO = 44;
const FIM_TUNEL = AZ + FORA + 0.6;
const SOL_SEM_TOLDO = { value: 0 };
export const ponto = (s, t, y = 0) => new THREE.Vector3((AX + s) * Math.sin(t), y, (AZ + s) * Math.cos(t));
export const normalDe = (s, t) => new THREE.Vector3(Math.sin(t) / (AX + s), 0, Math.cos(t) / (AZ + s)).normalize();
export const arco = (s, t) => Math.hypot((AX + s) * Math.cos(t), (AZ + s) * Math.sin(t));

const limpa = g => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    return q;
};
export const junta = (lista, escala = 2.4) => {
    const g = mergeGeometries(lista.map(limpa));
    applyWorldUV(g, escala);
    return g;
};
export const caixa = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/* ---------------------------------------------------------------- perfil */

/** Percorre o corte da arquibancada e guarda os degraus em que há gente. */
function corte() {
    const P = [[0, 0]];
    const filas = [];
    const bocas = [];
    let s = 0;
    let y = 0;
    const vai = (ds, dy) => { s += ds; y += dy; P.push([s, y]); };
    const passagemEm = (altura, largura, passagem) => {
        bocas.push({ s, y, largura, passagem, face: P.length - 1 });
        vai(0, passagem);
        vai(0, altura - passagem);
    };
    const degraus = (n, h, d, classe) => {
        for (let i = 0; i < n; i++) {
            vai(0, h);
            filas.push({ s: s + d * 0.55, y, d, h, classe });
            vai(d, 0);
        }
    };
    vai(0, 4.2); vai(0.32, 0); vai(0, -0.6); vai(0.9, 0);
    degraus(3, 0.36, 1.2, 0);
    vai(0, 1.25); vai(1.1, 0);
    degraus(14, 0.42, 0.78, 1);
    vai(1, 0); passagemEm(1.9, 1.45, 1.74); vai(1, 0);
    degraus(20, 0.46, 0.78, 2);
    vai(1, 0); passagemEm(5, 2.4, 2.83); vai(1, 0);
    degraus(10, 0.62, 0.80, 3);
    const portico = { s, y };
    vai(4.4, 0); vai(0, 9.4);
    return { P, filas, portico, bocas };
}

export function angulos(n, bordas = []) {
    const lista = Array.from({ length: n }, (_, i) => i / n * TAU);
    for (const b of bordas) {
        const alvo = ((b % TAU) + TAU) % TAU;
        if (alvo > 0.0001 && TAU - alvo > 0.0001 && !lista.some(t => Math.abs(t - alvo) < 0.0001)) lista.push(alvo);
    }
    lista.sort((a, b) => a - b);
    lista.push(lista[0] + TAU);
    return lista;
}

/** Varre o perfil na elipse. Quina viva entre degraus, curva suave ao longo da fila. */
export function varre(perfil, ts, { pula = null, angulosDaFace = null, uv = 2.4, sombra = true } = {}) {
    const pos = [];
    const nor = [];
    const cor = [];
    const tex = [];
    const idx = [];
    const porFace = [0];
    let v = 0;
    for (let k = 0; k < perfil.length - 1; k++) {
        const [s0, y0] = perfil[k];
        const [s1, y1] = perfil[k + 1];
        const l = Math.hypot(s1 - s0, y1 - y0);
        const ns = -(y1 - y0) / l;
        const ny = (s1 - s0) / l;
        const base = pos.length / 3;
        let u = 0;
        const volta = angulosDaFace?.get(k) ?? ts;
        volta.forEach((t, i) => {
            if (i) u += arco(s0, t) * (t - volta[i - 1]);
            const n = normalDe(s0, t);
            const a = ponto(s0, t, y0);
            const b = ponto(s1, t, y1);
            pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
            for (let q = 0; q < 2; q++) nor.push(n.x * ns, ny, n.z * ns);
            // canto interno do degrau recebe menos céu
            const espelho = Math.abs(y1 - y0) > Math.abs(s1 - s0);
            const c = sombra ? (espelho ? [0.62, 1] : [1, 0.70]) : [1, 1];
            cor.push(c[0], c[0], c[0], c[1], c[1], c[1]);
            tex.push(u / uv, v / uv, u / uv, (v + l) / uv);
        });
        for (let i = 0; i < volta.length - 1; i++) {
            if (pula?.((volta[i] + volta[i + 1]) / 2, k)) continue;
            const a = base + i * 2;
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        porFace.push(idx.length);
        v += l;
    }
    // confere o sentido pela primeira face
    const p = i => new THREE.Vector3().fromArray(pos, idx[i] * 3);
    const f = p(1).sub(p(0)).cross(p(2).sub(p(0)));
    if (f.dot(new THREE.Vector3().fromArray(nor, idx[0] * 3)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
    g.setIndex(idx);
    g.userData.porFace = porFace;
    return g;
}

/* ---------------------------------------------------------------- luz do velário */

const GLSL_TOLDO = /* glsl */ `
    uniform vec3 uSol;
    uniform float uVelario;
    varying vec3 vAr;
    float solNoToldo(vec3 P) {
        float h = max(${ALTO_TOLDO.toFixed(1)} - P.y, 0.0);
        vec2 q = P.xz + uSol.xz / max(uSol.y, 0.06) * h;
        float e = length(q / vec2(${(AX + ABERTURA).toFixed(1)}, ${(AZ + ABERTURA).toFixed(1)}));
        float fora = length(P.xz / vec2(${(AX + FORA).toFixed(1)}, ${(AZ + FORA).toFixed(1)}));
        float m = 0.010 + h * 0.00065;
        float sombra = smoothstep(1.0 - m, 1.0 + m, e) * (1.0 - smoothstep(0.92, 1.0, fora));
        return 1.0 - uVelario * sombra;
    }
`;

const VERT_AR = `
    vec4 pAr = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
        pAr = instanceMatrix * pAr;
    #endif
    vAr = (modelMatrix * pAr).xyz - vec3(0.0, 0.0, ${CENTRO_Z.toFixed(1)});`;

export function sobToldo(m, sol, chave, { cor = '', luz = '', topo = '' } = {}) {
    m.onBeforeCompile = shader => {
        shader.uniforms.uSol = sol.direcao;
        shader.uniforms.uVelario = sol.velario;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vAr;')
            .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_AR}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${GLSL_TOLDO}\n${topo}`)
            .replace('#include <color_fragment>', `#include <color_fragment>\n${cor}`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                float passa = solNoToldo(vAr);
                reflectedLight.directDiffuse *= mix(0.10, 1.0, passa);
                reflectedLight.directSpecular *= passa;
                // luz coada pelo linho: quente e mais fraca que o céu aberto
                reflectedLight.indirectDiffuse *= mix(vec3(1.66, 1.42, 1.19), vec3(1.04, 1.02, 1.0), passa);
                ${luz}`);
    };
    m.customProgramCacheKey = () => `cassia-arena-${chave}`;
    return m;
}

/** Grão do travertino: poros deitados, manchas e escorridos. */
const GRAO = `
    float lt = atan(vAr.x, vAr.z) * 46.0 + length(vAr.xz) * 0.8;
    vec2 poros = vec2(lt * 4.0, vAr.y * 22.0);
    vec2 pixel = fwidth(poros);
    float detalhe = 1.0 - smoothstep(0.35, 1.2, max(pixel.x, pixel.y));
    float pr = detalhe * smoothstep(0.62, 0.82, gfxNoise(poros) * (0.6 + 0.6 * gfxNoise(vec2(lt, vAr.y * 2.0))));
    float mn = gfxFbm(vec2(lt * 0.7, vAr.y * 0.9));
    diffuseColor.rgb *= (0.74 + 0.46 * mn) * (1.0 - 0.38 * pr);`;

/** Areia peneirada: o mapa entra pela metade, sem as rachaduras, e o grão aparece de perto. */
export const AREIA_FINA = `
    vec3 media = vec3(0.400, 0.268, 0.146);
    diffuseColor.rgb = mix(media, max(diffuseColor.rgb, media * 0.62), 0.48);
    vec2 graoP = vAr.xz * 240.0;
    float graoV = 1.0 - smoothstep(0.35, 1.1, max(fwidth(graoP.x), fwidth(graoP.y)));
    diffuseColor.rgb *= 1.0 + graoV * (0.26 * (gfxNoise(graoP) - 0.5) - 0.30 * smoothstep(0.90, 0.97, gfxHash(floor(graoP * 0.5))));
    diffuseColor.rgb *= 0.93 + 0.14 * gfxFbm(vAr.xz * 2.7);`;

/* ---------------------------------------------------------------- público */

function pessoa(fina, caminha = false, silhueta = false) {
    const pos = [];
    const nor = [];
    const tipo = [];
    const indices = [];
    const add = (g, t) => {
        const base = pos.length / 3;
        const n = g.attributes.position.count;
        pos.push(...g.attributes.position.array);
        nor.push(...g.attributes.normal.array);
        for (let i = 0; i < n; i++) tipo.push(t);
        if (g.index) for (const i of g.index.array) indices.push(base + i);
        else for (let i = 0; i < n; i++) indices.push(base + i);
    };
    const lados = fina ? 8 : silhueta ? 3 : 4;
    const base = caminha ? 0.61 : 0;
    const perfil = fina ? [[0.23, base], [0.25, (base + 0.72) * 0.5], [0.185, 0.79], [0.23, 1.10], [0.19, 1.24], [0.076, 1.31]]
        : silhueta ? [[0.25, 0], [0.22, 1.16], [0.075, 1.30]]
        : [[0.22, base], [0.19, 0.75], [0.222, 1.16], [0.075, 1.30]];
    const corpo = perfil.map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(corpo, lados).scale(1, 1, 0.69), 0);
    const cabeca = silhueta ? new THREE.OctahedronGeometry(0.122) : fina ? new THREE.SphereGeometry(0.113, 10, 7) : new THREE.IcosahedronGeometry(0.113);
    if (fina) {
        const p = cabeca.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const face = smoothstep(0.032, 0.096, z);
            const queixo = 1.0 - smoothstep(-0.090, -0.043, y);
            const testa = smoothstep(0.004, 0.080, y);
            p.setXYZ(i, x * (1 - 0.20 * queixo), y, z + face * (testa * 0.008 - queixo * 0.016));
        }
        cabeca.computeVertexNormals();
    }
    add(cabeca.scale(0.90, 1.16, 0.94).translate(0, 1.447, 0.018), 1);
    if (fina) {
        add(new THREE.CylinderGeometry(0.056, 0.062, 0.14, 7, 1, true).translate(0, 1.33, 0.009), 10);
        add(new THREE.IcosahedronGeometry(0.031).scale(0.59, 1.12, 0.86).rotateX(-0.22).translate(0, 1.454, 0.125), 10);
        add(new THREE.SphereGeometry(0.114, 10, 4, 0, TAU, 0, Math.PI * 0.48)
            .scale(0.95, 1.23, 1.0).rotateX(-0.30).translate(0, 1.45, 0.011), 8);
        for (const l of [-1, 1]) add(new THREE.IcosahedronGeometry(0.028).scale(0.58, 1.14, 0.71).translate(l * 0.094, 1.439, 0.017), 10);
    }
    for (const l of [-1, 1]) {
        const lado = l < 0 ? 0 : 1;
        if (silhueta) add(new THREE.PlaneGeometry(0.10, 0.52).translate(l * 0.221, 0.915, 0.023), 2 + lado);
        else {
            const faces = fina ? 5 : 3;
            const braco = new THREE.CylinderGeometry(0.071, 0.041, 0.30, faces, 1, true);
            add(braco.rotateZ(l * 0.08).translate(l * 0.22, 1.02, 0.023), 2 + lado);
            const antebraco = new THREE.CylinderGeometry(0.043, 0.028, 0.26, faces, 1, true);
            add(antebraco.translate(l * 0.233, 0.748, 0.034), 6 + lado);
            if (fina) add(new THREE.IcosahedronGeometry(0.042).scale(0.79, 1.35, 0.75).translate(l * 0.233, 0.61, 0.037), 6 + lado);
        }
        if (!caminha) continue;
        const perna = new THREE.CylinderGeometry(0.075, 0.043, 0.63, fina ? 5 : 4, 1, !fina).translate(l * 0.104, 0.351, 0.003);
        const sandalia = new THREE.IcosahedronGeometry(0.09).scale(0.62, 0.45, 1.35).translate(l * 0.104, 0.060, 0.063);
        add(perna, l < 0 ? 4 : 5);
        add(sandalia, l < 0 ? 4 : 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aTipo', new THREE.Float32BufferAttribute(tipo, 1));
    g.setIndex(indices);
    return g;
}

function materialGente(sol, uni, caminha = false) {
    const m = new THREE.MeshLambertMaterial();
    if (caminha) m.defines = { CAMINHA: 1 };
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uni, { uSol: sol.direcao, uVelario: sol.velario });
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
                attribute float aTipo;
                attribute vec4 iPos, iDat;
                attribute vec4 iCor;
                attribute vec4 iJeito;
                uniform float uT, uGeral, uOnda;
                uniform vec4 uChamou;
                varying vec3 vAr;
                varying vec3 vRoupa;
                varying vec3 vDobra;
                varying vec4 vTraje;
                mat2 gira(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
                float chamada(float th) {
                    vec4 perto = max(vec4(cos(th), sin(th), -cos(th), -sin(th)), 0.0);
                    vec4 idade = uT - uChamou - iJeito.y * 1.04;
                    vec4 ergue = smoothstep(0.02, 0.36 + iJeito.w * 0.23, idade);
                    vec4 senta = 1.0 - smoothstep(1.62 + iJeito.w * 1.1, 3.10 + iJeito.w * 1.68, idade);
                    float avanca = mod(th - uOnda + 6.2831853 + iJeito.y * 0.42, 6.2831853);
                    float d = min(avanca, 6.2831853 - avanca);
                    return max(dot(perto * perto, ergue * senta), 0.96 * step(0.0, uOnda) * exp(-d * d * 7.0));
                }
                void moveBraco(inout vec3 p, float lado, float abre, float frente, float dobra, float antebraco, float pivota) {
                    vec2 cotovelo = vec2(lado * 0.233, 0.878) * pivota;
                    p.xy = cotovelo + gira(dobra * lado * antebraco) * (p.xy - cotovelo);
                    vec2 ombroX = vec2(lado * 0.202, 1.167) * pivota;
                    vec2 ombroZ = vec2(1.167, 0.021) * pivota;
                    p.xy = ombroX + gira(-abre * lado) * (p.xy - ombroX);
                    p.yz = ombroZ + gira(frente) * (p.yz - ombroZ);
                }
                #ifdef CAMINHA
                // Dois percursos retos na praça, ligados por curvas suaves nos extremos.
                vec3 caminhoDaPraca(float velocidade) {
                    float reta = 33.0;
                    float r = 1.48 + 0.27 * iJeito.w;
                    float curva = r * 3.14159265;
                    float volta = 2.0 * (reta + curva);
                    float d = mod((iPos.z - 100.0) * volta / 90.0 + uT * velocidade, volta);
                    if (d < reta) return vec3(r, d, 0.0);
                    if (d < reta + curva) {
                        float a = (d - reta) / r;
                        return vec3(r * cos(a), reta + r * sin(a), -a);
                    }
                    if (d < 2.0 * reta + curva) return vec3(-r, 2.0 * reta + curva - d, 3.14159265);
                    float a = (d - 2.0 * reta - curva) / r;
                    return vec3(-r * cos(a), -r * sin(a), 3.14159265 - a);
                }
                #endif`)
            .replace('#include <beginnormal_vertex>', `
                float rumo = iPos.w;
                vec3 objectNormal = normal;
                float ehPerna = step(3.5, aTipo) * (1.0 - step(5.5, aTipo));
                float ehBraco = step(1.5, aTipo) * (1.0 - step(7.5, aTipo)) - ehPerna;
                float ehCabeca = (1.0 - step(1.5, aTipo)) * step(0.5, aTipo) + step(7.5, aTipo);
                float antebraco = step(5.5, aTipo);
                float ladoB = mod(aTipo, 2.0) * 2.0 - 1.0;
                float oscilacao = uT * (0.57 + iDat.x * 0.74) + iDat.x * 39.0;
                float conversa = smoothstep(0.27, 0.67, sin(oscilacao * 0.52));
                float olhar = (iJeito.y - 0.5) * 0.36 + conversa * 0.34 * (iDat.w - 0.5) + sin(oscilacao * 0.7) * 0.09;
                #ifdef CAMINHA
                    float velocidade = 0.70 + 0.51 * iJeito.y;
                    float passo = uT * velocidade * 6.1 + iDat.x * 24.0;
                    float ab = ladoB * sin(passo) * (ehPerna * 0.30 - ehBraco * 0.22);
                    vec3 caminho = caminhoDaPraca(velocidade);
                    rumo = caminho.z;
                    objectNormal.yz = gira(ab) * objectNormal.yz;
                #else
                    float gesto = chamada(iDat.y);
                    float animo = smoothstep(0.09 + iDat.x * 0.54, 0.34 + iDat.x * 0.65, gesto);
                    float reacao = smoothstep(0.32 + iJeito.y * 0.24, 0.72 + iJeito.y * 0.18, uGeral);
                    animo = max(animo, reacao * (0.30 + 0.30 * sin(oscilacao * 2.1)));
                    float postura = smoothstep(0.74, 0.97, iJeito.w);
                    float levantou = max(postura, animo * (0.31 + 0.69 * step(0.24, iJeito.z)));
                    float lider = iDat.w < 0.46 ? -1.0 : 1.0;
                    float alterna = sin(uT * (4.25 + iJeito.w * 4.4) + iDat.x * 38.0 + ladoB * 0.5);
                    float acena = step(0.26, iJeito.z) * (1.0 - step(0.76, iJeito.z));
                    float aplaude = step(0.76, iJeito.z);
                    float gesticula = (1.0 - animo) * conversa * step(0.60, iDat.x) * step(0.0, lider * ladoB);
                    float abre = 0.10 + gesticula * 0.16 + animo * acena * (lider == ladoB ? 1.60 + 0.36 * alterna : 0.23 + 0.11 * alterna);
                    float frente = 0.09 + 0.18 * (1.0 - levantou) + gesticula * 0.28 + animo * (aplaude * (1.28 + 0.25 * alterna) + acena * 0.19);
                    float dobra = 0.04 + gesticula * 0.36 + animo * (0.39 * acena + (0.71 + 0.24 * alterna) * aplaude);
                    olhar *= 1.0 - 0.77 * animo;
                    if (ehBraco > 0.5) moveBraco(objectNormal, ladoB, abre, frente, dobra, antebraco, 0.0);
                #endif
                if (ehCabeca > 0.5) objectNormal.xz = gira(olhar) * objectNormal.xz;
                objectNormal.xz = gira(rumo) * objectNormal.xz;`)
            .replace('#include <begin_vertex>', `
                vec3 q = position;
                vec3 deslocamento = iPos.xyz;
                float lado = atan(position.x, position.z + 0.0001);
                if (ehCabeca > 0.5) {
                    q.xz = gira(olhar) * q.xz;
                    if (aTipo > 7.5 && aTipo < 8.5) {
                        q.y -= 0.021 * smoothstep(0.78, 0.91, iJeito.w);
                        q.z *= 1.0 + 0.15 * smoothstep(0.51, 0.83, iJeito.x);
                    }
                }
                if (aTipo < 0.5) {
                    float toga = step(1.5, iJeito.x);
                    float manto = step(0.5, iJeito.x) * (1.0 - toga);
                    float cintura = 1.0 - smoothstep(0.0, 0.28, abs(q.y - 0.76));
                    float barra = 1.0 - smoothstep(0.25, 0.96, q.y);
                    float drapeado = sin(lado * 1.3 - q.y * 2.5 + iDat.x * 1.9);
                    q.x *= 0.86 + iJeito.w * 0.26 - 0.16 * cintura * (1.0 - toga - manto) + 0.27 * toga * barra;
                    q.x += 0.067 * (manto + toga) * drapeado;
                    q.z *= 1.0 + 0.20 * toga * barra + 0.13 * manto * sin(lado + q.y * 1.1);
                    q.y += (1.0 - step(0.5, iJeito.x)) * 0.042 * barra + manto * max(0.0, drapeado) * 0.079 * barra;
                }
                #ifdef CAMINHA
                    float articula = ehPerna * 0.63 + ehBraco * 1.13;
                    q.yz = vec2(articula, 0.0) + gira(ab) * (q.yz - vec2(articula, 0.0));
                    q.y = (q.y + 0.018 * abs(sin(passo))) * iDat.z;
                    deslocamento.x += caminho.x;
                    deslocamento.z = 104.0 + caminho.y;
                #else
                    if (ehBraco > 0.5) moveBraco(q, ladoB, abre, frente, dobra, antebraco, 1.0);
                    // Ao sentar, o tronco desce e o tecido se apoia nos joelhos projetados à frente.
                    float senta = 1.0 - levantou;
                    q.y = (q.y - senta * 0.31 * smoothstep(0.05, 0.82, q.y)) * iDat.z;
                    q.z += senta * (0.25 * (1.0 - smoothstep(0.26, 0.82, q.y)) + 0.068 * q.y);
                    q.x += sin(oscilacao) * (0.017 + uGeral * 0.018) * q.y;
                #endif
                q.xz = gira(rumo) * q.xz;
                vec3 transformed = deslocamento + q;
                vDobra = vec3(lado, position.y, iDat.x);
                vec3 pele = mix(vec3(0.13, 0.055, 0.027), vec3(0.53, 0.33, 0.22), pow(iDat.w, 0.64));
                vec3 cabelo = mix(vec3(0.016, 0.011, 0.008), vec3(0.15, 0.095, 0.046), iDat.x * iDat.x);
                cabelo = mix(cabelo, vec3(0.22, 0.207, 0.18), smoothstep(0.80, 0.97, iJeito.w));
                vRoupa = aTipo < 0.5 ? iCor.rgb : aTipo < 1.5 ? mix(pele, cabelo, smoothstep(1.47, 1.52, position.y - position.z * 0.7)) : mix(pele, iCor.rgb, step(1.02, position.y));
                if (aTipo >= 7.5) {
                    vRoupa = aTipo < 8.5 ? cabelo * (0.85 + 0.26 * sin(lado * 13.0 + position.y * 31.0)) : pele;
                }
                vTraje = vec4(aTipo < 0.5 ? iCor.a : 0.0, iJeito.x, 1.0 - step(0.5, aTipo), aTipo == 1.0 ? 1.0 : 0.0);
                #ifdef CAMINHA
                    if (ehPerna > 0.5) vRoupa = mix(vec3(0.075, 0.040, 0.024), pele, smoothstep(0.08, 0.15, position.y));
                #endif`)
            .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_AR}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${GLSL_TOLDO}\nvarying vec3 vRoupa;\nvarying vec3 vDobra;\nvarying vec4 vTraje;`)
            .replace('#include <color_fragment>', `
                float dobra = 0.5 + 0.5 * sin(vDobra.x * 7.0 + vDobra.y * (3.0 + vDobra.z * 9.0) + vDobra.z * 40.0);
                float pano = vTraje.z;
                float toga = step(1.5, vTraje.y);
                float manto = step(0.5, vTraje.y) - toga;
                float largura = vTraje.x > 1.5 ? 0.19 : 0.075;
                float faixa = (1.0 - smoothstep(largura * 0.66, largura, abs(abs(vDobra.x) - 0.66))) * step(0.5, vTraje.x);
                float andadura = abs(vDobra.x + 1.25 - vDobra.y * 1.12);
                float girado = 1.0 - smoothstep(0.44, 0.59, andadura);
                float cinta = (1.0 - smoothstep(0.018, 0.047 + fwidth(vDobra.y), abs(vDobra.y - 0.76))) * (1.0 - toga - manto);
                float trama = sin(vDobra.x * 71.0) * sin(vDobra.y * 165.0);
                float nitidez = 1.0 - smoothstep(0.012, 0.036, fwidth(vDobra.y));
                vec3 tingido = mix(vRoupa, vec3(0.166, 0.038, 0.066), faixa * 0.91);
                tingido *= 1.0 + pano * (girado * (0.17 * toga - 0.25 * manto) - 0.55 * cinta + 0.055 * trama * nitidez);
                float olho = length(vec2((abs(vDobra.x) - 0.30) * 4.4, (vDobra.y - 1.474) * 61.0));
                float boca = length(vec2(vDobra.x * 3.6, (vDobra.y - 1.405) * 84.0));
                float rosto = (1.0 - smoothstep(0.15, 0.21, fwidth(vDobra.x))) * vTraje.w;
                float barba = smoothstep(0.57, 0.77, vDobra.z) * (1.0 - smoothstep(1.374, 1.431, vDobra.y));
                float sobrancelha = length(vec2((abs(vDobra.x) - 0.32) * 3.3, (vDobra.y - 1.498) * 102.0));
                tingido *= 1.0 - rosto * (0.47 * (1.0 - smoothstep(0.64, 1.06, olho))
                    + 0.26 * (1.0 - smoothstep(0.54, 1.0, sobrancelha))
                    + 0.20 * (1.0 - smoothstep(0.57, 1.0, boca)) + 0.31 * barba);
                diffuseColor.rgb = tingido * mix(0.45, 1.0, smoothstep(0.0, 0.95, vDobra.y)) * mix(1.0, 0.80 + 0.22 * dobra, pano);`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                float passa = solNoToldo(vAr);
                reflectedLight.directDiffuse *= mix(0.10, 1.0, passa);
                reflectedLight.indirectDiffuse *= mix(vec3(1.66, 1.42, 1.19), vec3(1.04, 1.02, 1.0), passa);`);
    };
    m.customProgramCacheKey = () => caminha ? 'cassia-passantes' : 'cassia-gente';
    return m;
}

// Lã em tons naturais e tingimentos terrosos. As faixas mais largas aparecem nas primeiras filas.
const ROUPAS = [
    [0xd9cdb3, 0xcbb99b, 0xe2d9c6, 0xc2b8aa],
    [0xb29f80, 0xcdbea1, 0xb9a485, 0xcbbfb1, 0xa29b8e],
    [0xaea084, 0x86654b, 0x82473c, 0x62674a, 0xa47a46, 0x545c70, 0xc7b897, 0x665249, 0xa88b76, 0xaa9c81],
    [0x8c8366, 0x68584d, 0x8a7158, 0x626065, 0x784a40, 0xaaa084, 0x574f43, 0xb49a77, 0x8f867c]
].map(fila => fila.map(cor => new THREE.Color(cor).toArray()));

const CUNHAS = 16;

export function criaGente(filas, sol, uni, tier, vago = null) {
    const grupo = new THREE.Group();
    const mat = materialGente(sol, uni);
    const simples = pessoa(false);
    const finas = pessoa(true);
    const silhueta = pessoa(false, false, true);
    const observador = new THREE.Vector3();
    const rnd = seeded(80);
    const formas = seeded(182);
    const setores = Array.from({ length: CUNHAS * 3 }, () => ({ pos: [], dat: [], cor: [], jeito: [] }));
    const passo = tier === 'high' ? 0.84 : tier === 'medium' ? 1.24 : 1.90;
    const assenta = (x, y, z, r, classe, t, altura = rnd.range(0.90, 1.13)) => {
        const faixa = Math.max(0, classe - 1);
        const cunha = Math.floor((((t % TAU) + TAU) % TAU) / TAU * CUNHAS) % CUNHAS;
        const k = setores[faixa * CUNHAS + cunha];
        const c = ROUPAS[classe][Math.floor(rnd() * ROUPAS[classe].length)];
        const f = rnd.range(0.82, 1.12);
        k.pos.push(x, y, z, r);
        k.dat.push(rnd(), ((t % TAU) + TAU) % TAU, altura, rnd());
        k.cor.push(c[0] * f, c[1] * f, c[2] * f, classe < 2 ? 2 - classe : 0);
        const veste = formas();
        const traje = classe === 0 || classe === 1 && veste < 0.35 ? 2 : classe > 0 && veste > 0.67 ? 1 : 0;
        k.jeito.push(traje, formas(), THREE.MathUtils.clamp(formas() + 0.07 * classe - 0.10, 0, 1), formas());
    };
    for (const { s, y, classe } of filas) {
        const dist = passo * (classe === 0 ? 1.35 : classe === 3 && tier === 'low' ? 1.25 : 1);
        for (let t = rnd() * 0.01; t < TAU;) {
            const l = arco(s, t);
            const cunha = Math.abs(((t / TAU * CUNHAS + 0.5) % 1) - 0.5) / CUNHAS * TAU * l;
            const p = ponto(s, t, y);
            const portal = Math.abs(p.x) < 3.1 && s < 6.2;
            const tribuna = vago ? vago(p) : classe === 0 && Math.abs(p.z) < 5.2 && p.x > 0;
            if (cunha > 0.72 && !portal && !tribuna && rnd() < 0.95) {
                const n = normalDe(s, t);
                assenta(p.x + rnd.range(-0.06, 0.06), y - 0.02, p.z + rnd.range(-0.06, 0.06), Math.atan2(-n.x, -n.z) + rnd.range(-0.35, 0.35), classe, t);
            }
            t += dist * rnd.range(0.82, 1.18) / l;
        }
    }
    const pecas = setores.filter(q => q.pos.length).map(q => {
        const n = q.pos.length / 4;
        const iPos = new THREE.InstancedBufferAttribute(new Float32Array(q.pos), 4);
        const iDat = new THREE.InstancedBufferAttribute(new Float32Array(q.dat), 4);
        const iCor = new THREE.InstancedBufferAttribute(new Float32Array(q.cor), 4);
        const iJeito = new THREE.InstancedBufferAttribute(new Float32Array(q.jeito), 4);
        const caixaG = new THREE.Box3();
        for (let i = 0; i < n; i++) caixaG.expandByPoint(new THREE.Vector3(q.pos[i * 4], q.pos[i * 4 + 1], q.pos[i * 4 + 2]));
        const esfera = caixaG.getBoundingSphere(new THREE.Sphere());
        esfera.radius += 2;
        const faz = base => {
            const g = new THREE.InstancedBufferGeometry();
            g.setIndex(base.index);
            for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
            g.setAttribute('iPos', iPos);
            g.setAttribute('iDat', iDat);
            g.setAttribute('iCor', iCor);
            g.setAttribute('iJeito', iJeito);
            g.instanceCount = n;
            g.boundingSphere = esfera;
            return g;
        };
        const perto = faz(finas);
        const meio = faz(simples);
        const longe = faz(silhueta);
        const o = new THREE.Mesh(longe, mat);
        grupo.add(o);
        return { o, perto, meio, longe, caixaG, n };
    });
    return {
        grupo,
        total: pecas.reduce((s, p) => s + p.n, 0),
        /** As cunhas vizinhas da câmera usam a figura detalhada. */
        nivel(cx, cy, cz) {
            const lim = tier === 'high' ? 20 : tier === 'medium' ? 13 : 7;
            const limiteDistante = tier === 'low' ? 26 : tier === 'medium' ? 47 : 73;
            observador.set(cx, cy, cz);
            for (const p of pecas) {
                const d = p.caixaG.distanceToPoint(observador) - 1.4;
                const margem = p.o.geometry === p.meio || p.o.geometry === p.perto ? 2 : 0;
                if (d < lim + (p.o.geometry === p.perto ? 2 : 0)) p.o.geometry = p.perto;
                else p.o.geometry = d < limiteDistante + margem ? p.meio : p.longe;
            }
        }
    };
}

/** Gente a pé na praça: a mesma figura, sem arquibancada. */
export function criaPassantes(sol, uni, leve) {
    const rnd = seeded(31);
    const base = pessoa(!leve, true);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(base.index);
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    const pos = [];
    const dat = [];
    const cor = [];
    const jeito = [];
    const formas = seeded(76);
    for (let i = 0; i < (leve ? 42 : 90); i++) {
        const lado = rnd.sign();
        const z = rnd.range(AZ + FORA + 5, 190);
        const x = lado * (i % 3 ? rnd.range(6.8, 9.4) : rnd.range(17.5, 27));
        const c = ROUPAS[2][Math.floor(rnd() * ROUPAS[2].length)];
        const pessoas = rnd.int(1, 3);
        for (let k = 0; k < pessoas; k++) {
            pos.push(x + rnd.range(-0.9, 0.9), 0, z + rnd.range(-0.9, 0.9), rnd() * TAU);
            dat.push(rnd(), 0, rnd.range(0.94, 1.19), rnd());
            cor.push(...c.map(v => v * rnd.range(0.8, 1.1)), 0);
            jeito.push(formas() < 0.28 ? 1 : 0, formas(), formas(), formas());
        }
    }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(pos), 4));
    g.setAttribute('iDat', new THREE.InstancedBufferAttribute(new Float32Array(dat), 4));
    g.setAttribute('iCor', new THREE.InstancedBufferAttribute(new Float32Array(cor), 4));
    g.setAttribute('iJeito', new THREE.InstancedBufferAttribute(new Float32Array(jeito), 4));
    g.instanceCount = pos.length / 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 120.5), 38);
    const m = new THREE.Mesh(g, materialGente({ direcao: sol.direcao, velario: SOL_SEM_TOLDO }, uni, true));
    m.castShadow = false;
    return m;
}

/* ---------------------------------------------------------------- fachada */

/** Um vão da fachada: pilar com arco, meia-coluna e entablamento. */
export function vao(h, largura, ordem, leve = false) {
    const w = largura;
    const r = 2.15;
    const nasce = h * 0.66 - r;
    const forma = new THREE.Shape([[-w / 2, 0], [-r, 0], [-r, nasce]].map(([x, y]) => new THREE.Vector2(x, y)));
    forma.absarc(0, nasce, r, Math.PI, 0, true);
    for (const [x, y] of [[r, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]) forma.lineTo(x, y);
    const segmentos = leve ? 5 : 7;
    const pecas = [new THREE.ExtrudeGeometry(forma, { depth: 2.3, bevelEnabled: false, curveSegments: segmentos }).translate(0, 0, -2.3)];
    // arquivolta e impostas
    const volta = new THREE.Shape();
    volta.absarc(0, 0, r + 0.42, Math.PI, 0, true);
    volta.absarc(0, 0, r, 0, Math.PI, false);
    pecas.push(new THREE.ExtrudeGeometry(volta, { depth: 0.12, bevelEnabled: false, curveSegments: segmentos }).translate(0, nasce, 0));
    for (const l of [-1, 1]) pecas.push(caixa(0.7, 0.26, 0.2, l * (r + 0.28), nasce - 0.12, 0.08));
    const fuste = h - 2.3;
    pecas.push(new THREE.CylinderGeometry(0.42, 0.50, fuste, leve ? 7 : 12, 1, true, -Math.PI / 2, Math.PI).translate(-w / 2, 0.5 + fuste / 2, 0.02));
    pecas.push(caixa(1.24, 0.42, 0.66, -w / 2, 0.21, 0.3), caixa(1.16, 0.24, 0.64, -w / 2, h - 1.44, 0.28));
    const capitel = new THREE.LatheGeometry([[0.44, 0], [ordem ? 0.52 : 0.47, 0.22], [0.55, 0.34], [0.55, 0.41]].map(p => new THREE.Vector2(...p)), leve ? 6 : 10, -Math.PI / 2, Math.PI);
    pecas.push(capitel.translate(-w / 2, h - 1.94, 0.04));
    if (ordem === 1) {
        for (const x of [-0.43, 0.43]) pecas.push(new THREE.TorusGeometry(0.135, 0.051, leve ? 3 : 5, leve ? 6 : 9).translate(-w / 2 + x, h - 1.67, 0.44));
    } else if (ordem === 2) {
        for (const x of [-0.32, 0, 0.32]) pecas.push(new THREE.IcosahedronGeometry(0.145).scale(0.57, 1.61, 0.45).rotateZ(-x).translate(-w / 2 + x, h - 1.72, 0.47));
    }
    pecas.push(caixa(w, 0.62, 0.42, 0, h - 1.08, 0.2), caixa(w, 0.24, 0.95, 0, h - 0.62, 0.45), caixa(w, 0.5, 0.3, 0, h - 0.25, 0.14));
    return junta(pecas, 3.2);
}

export function atico(h, w, janela = true) {
    const centro = h * 0.29;
    const largura = 1.10;
    const altura = 1.65;
    const bordaAbaixo = centro - altura / 2;
    const bordaAcima = centro + altura / 2;
    const faixa = (w - largura) / 2;
    const pecas = [caixa(0.95, h - 1.6, 0.24, -w / 2, h / 2, 0.1), caixa(1.2, 0.6, 0.4, -w / 2, h - 1.3, 0.18), caixa(1.2, 0.5, 0.4, -w / 2, 0.45, 0.18)];
    if (janela) {
        pecas.push(caixa(w, bordaAbaixo, 1.6, 0, bordaAbaixo * 0.5, -0.8), caixa(w, h - bordaAcima, 1.6, 0, (h + bordaAcima) * 0.5, -0.8));
        for (const l of [-1, 1]) pecas.push(caixa(faixa, altura, 1.6, l * (w + largura) / 4, centro, -0.8));
        pecas.push(caixa(1.50, 0.20, 0.31, 0, bordaAcima + 0.10, 0.08), caixa(1.62, 0.17, 0.46, 0, bordaAbaixo - 0.05, 0.10));
    } else pecas.push(caixa(w, h, 1.6, 0, h / 2, -0.8));
    pecas.push(caixa(w, 0.5, 0.5, 0, h - 0.7, 0.2), caixa(w, 0.4, 1.05, 0, h - 0.2, 0.48));
    for (const x of [-w / 4, 0, w / 4]) pecas.push(caixa(0.42, 0.8, 0.8, x + w * 0.06, h * 0.62, 0.36));
    return junta(pecas, 3.2);
}

function estatua(gesto, leve) {
    const pts = [[0.38, 0.12], [0.41, 0.75], [0.34, 1.29], [0.28, 1.66], [0.31, 2.02], [0.39, 2.42], [0.31, 2.58], [0.12, 2.67]];
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), leve ? 8 : 16);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const a = Math.atan2(p.getX(i), p.getZ(i));
        const f = 1 + 0.11 * Math.sin(a * 7 + y * 2.4) + 0.068 * Math.sin(a * 11 + y * 3.8);
        const queda = Math.sin(a + y * 1.45) * smoothstep(1.02, 2.52, y);
        p.setXYZ(i, p.getX(i) * f + 0.12 * Math.sin(y * 1.55), y + 0.11 * queda, p.getZ(i) * f * 0.72);
    }
    g.computeVertexNormals();
    const membros = (a, b, r0, r1) => {
        const origem = new THREE.Vector3(...a);
        const d = new THREE.Vector3(...b).sub(origem);
        const comprimento = d.length();
        const giro = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        return new THREE.CylinderGeometry(r1, r0, comprimento, leve ? 5 : 8, 1, leve).translate(0, comprimento * 0.5, 0).applyQuaternion(giro).translate(...a);
    };
    const face = leve ? new THREE.IcosahedronGeometry(0.195) : new THREE.SphereGeometry(0.195, 12, 8);
    const cabeca = face.scale(0.88, 1.20, 0.93).rotateZ(gesto * 0.10).translate(-0.10, 2.98, 0.023);
    return junta([
        g, cabeca, caixa(1.12, 0.34, 0.94, 0, -0.07, 0), caixa(1.26, 0.11, 1.02, 0, -0.30, 0),
        membros([-0.11, 2.53, 0], [-0.11, 2.83, 0.03], 0.112, 0.105),
        membros([0.29, 2.43, 0.01], [0.52, 1.97, 0.14], 0.12, 0.084),
        membros([0.52, 1.97, 0.14], [0.24, 1.91 + gesto * 0.26, 0.33], 0.085, 0.059),
        membros([-0.33, 2.38, 0.00], [-0.52, 1.83 + gesto * 0.24, 0.055], 0.13, 0.086),
        membros([-0.52, 1.83 + gesto * 0.24, 0.055], [-0.5 - gesto * 0.12, 1.49 + gesto * 1.1, 0.24], 0.086, 0.058)
    ], 2);
}

/** Travertino: fiadas de bloco, poros alongados na horizontal, escorridos de chuva e pátina. */
export const tom = (m, r, g, b) => { m.color.setRGB(r, g, b); return m; };

export function travertino(m, velho = 0, foto = false) {
    m.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLoc;\nvarying float vId;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vLoc = position;
                vId = 0.0;
                #ifdef USE_INSTANCING
                    vLoc.y += instanceMatrix[3].y;
                    vId = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5);
                #endif`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vLoc;\nvarying float vId;\n${GLSL_NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                float lado = vLoc.x + vLoc.z * 0.7 + vId * 31.0;
                float fiada = vLoc.y / 0.81;
                float bloco = lado / 1.45 + 0.5 * mod(floor(fiada), 2.0);
                float perto = 1.0 - smoothstep(45.0, 160.0, length(vViewPosition));
                float ef = min(fwidth(fiada), 0.28);
                float eb = min(fwidth(bloco), 0.28);
                float vf = abs(fract(fiada) - 0.5);
                float vb = abs(fract(bloco) - 0.5);
                float rej = (1.0 - smoothstep(0.48 - ef * 0.5, 0.496 + ef * 0.5, vf)) * (1.0 - smoothstep(0.486 - eb * 0.5, 0.5 + eb * 0.5, vb));
                float tomB = gfxHash(vec2(floor(bloco), floor(fiada)) + vId * 17.0);
                float poro = smoothstep(0.62, 0.80, gfxNoise(vec2(lado * 5.0, vLoc.y * 26.0)) * (0.6 + 0.6 * gfxNoise(vec2(lado * 0.9, vLoc.y * 2.0))));
                float chuva = smoothstep(0.45, 0.85, gfxNoise(vec2(lado * 1.9, vLoc.y * 0.13 + vId * 9.0))) * smoothstep(0.3, 0.8, gfxNoise(vec2(lado * 0.4, vLoc.y * 0.2)));
                float leito = gfxNoise(vec2(lado * 0.75, vLoc.y * 19.0 + tomB * 12.0));
                float deposito = gfxNoise(vec2(lado * 0.61, vLoc.y * 3.7));
                diffuseColor.rgb *= mix(vec3(0.77, 0.70, 0.61), vec3(1.12, 1.10, 1.04), tomB);
                diffuseColor.rgb *= mix(vec3(0.91, 0.81, 0.68), vec3(1.10, 1.08, 1.045), 0.62 * deposito + 0.38 * leito);
                diffuseColor.rgb *= mix(1.0, ${foto ? '0.84' : '0.65'}, poro * perto);
                diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.44, 0.38), chuva * ${(0.42 + velho * 0.5).toFixed(2)});
                diffuseColor.rgb *= mix(1.0, mix(0.88, 0.55, perto), 1.0 - rej);
                ${velho ? `
                // furos dos grampos de ferro arrancados na Idade Média, junto às juntas
                vec2 fu = abs(vec2(fract(bloco) - 0.5, fract(fiada) - 0.5)) - vec2(0.40, 0.34);
                float furo = step(max(abs(fu.x) * 1.7, abs(fu.y) * 0.92), 0.05 + 0.05 * tomB) * step(0.66, gfxHash(vec2(floor(bloco), floor(fiada)) + 5.0));
                diffuseColor.rgb *= mix(1.0, mix(0.72, 0.24, perto), furo);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.13), 0.55 * smoothstep(0.52, 0.80, gfxFbm(vec2(lado * 0.35, vLoc.y * 0.22))));` : ''}`);
        if (!foto) return;
        shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
            #ifdef USE_INSTANCING
                // O trecho fotografado muda de ponto de partida a cada vão.
                vec2 pMapa = instanceMatrix[3].xz;
                vec2 veios = fract(sin(vec2(dot(pMapa, vec2(21.1, 59.7)), dot(pMapa, vec2(52.9, 42.3)))) * 41758.13);
                vMapUv += veios;
                vNormalMapUv += veios;
                vAoMapUv += veios;
                vRoughnessMapUv += veios;
            #endif`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            // Junta rebaixada e grão fotográfico reagem juntos à luz rasante.
            float cantaria = rej * perto * 0.016;
            vec3 dxCantaria = dFdx(-vViewPosition);
            vec3 dyCantaria = dFdy(-vViewPosition);
            vec3 rxCantaria = cross(dyCantaria, nonPerturbedNormal);
            vec3 ryCantaria = cross(nonPerturbedNormal, dxCantaria);
            float detCantaria = dot(dxCantaria, rxCantaria);
            vec3 gradCantaria = dFdx(cantaria) * rxCantaria + dFdy(cantaria) * ryCantaria;
            normal = normalize(normal - sign(detCantaria) * gradCantaria / max(abs(detCantaria), 0.000001));`);
    };
    m.customProgramCacheKey = () => `cassia-travertino-${velho}-${foto}`;
    return m;
}

export function instancia(g, m, lista, sombra = false) {
    const o = new THREE.InstancedMesh(g, m, lista.length);
    lista.forEach((x, i) => o.setMatrixAt(i, x));
    o.castShadow = sombra;
    o.receiveShadow = true;
    o.computeBoundingSphere();
    return o;
}

export const M4 = (p, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/** Cada frente plana usa a corda real da elipse e encontra a ponta do vão vizinho. */
export function encaixaVao(s, t, y, largura, passo) {
    const a = ponto(s, t - passo * 0.5, y);
    const b = ponto(s, t + passo * 0.5, y);
    const v = b.clone().sub(a);
    return M4(a.lerp(b, 0.5), Math.atan2(-v.z, v.x), v.length() / largura);
}

/** Entradas comuns numeradas em vermelho. Os quatro vãos dos eixos ficam sem números. */
function numerosDosArcos(n, largura) {
    const c = document.createElement('canvas');
    const colunas = 8;
    const linhas = Math.ceil((n - 4) / colunas);
    const celula = 64;
    c.width = colunas * celula;
    c.height = linhas * celula;
    const x = c.getContext('2d');
    const digitos = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    x.font = 'bold 18px Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#863d28';
    const placas = [];
    for (let i = 0, lido = 0; i < n; i++) {
        if (i % (n / 4) === 0) continue;
        const ux = lido % colunas;
        const uy = Math.floor(lido / colunas);
        let valor = ++lido;
        let romano = '';
        for (const [peso, letra] of digitos) while (valor >= peso) {
            romano += letra;
            valor -= peso;
        }
        x.fillText(romano, (ux + 0.5) * celula, (uy + 0.5) * celula, celula - 3);
        const placa = new THREE.PlaneGeometry(1.84, 1.0).translate(0, 0, 0.035);
        const uv = placa.attributes.uv;
        for (let p = 0; p < uv.count; p++) uv.setXY(p, (ux + uv.getX(p)) / colunas, 1 - (uy + 1 - uv.getY(p)) / linhas);
        placas.push(placa.applyMatrix4(encaixaVao(FORA, i / n * TAU, 8.27, largura, TAU / n)).toNonIndexed());
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, alphaToCoverage: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    return new THREE.Mesh(mergeGeometries(placas), material);
}

function criaFachada(pedra, marmore, escuro, leve) {
    const g = new THREE.Group();
    const N = 80;
    const W = 6.8;
    const niveis = [[0, 11.6, 0], [11.6, 11.9, 1], [23.5, 11.6, 2]];
    const nas = y => Array.from({ length: N }, (_, i) => encaixaVao(FORA, i / N * TAU, y, W, TAU / N));
    const partes = { andar: niveis.map(([y, h, o]) => instancia(vao(h, W, o, leve), pedra, nas(y))), resto: [], atico: [] };
    const coroamento = nas(35.1);
    partes.atico.push(instancia(atico(13.4, W, true), pedra, coroamento.filter((_, i) => i % 2)), instancia(atico(13.4, W, false), pedra, coroamento.filter((_, i) => i % 2 === 0)));
    partes.resto.push(numerosDosArcos(N, W));
    // Os contornos exatos do coroamento em 80 são incertos. Aqui a faixa superior ainda
    // está baixa, sem os pilastros e a cornija do ático concluído.
    const bordo = junta([caixa(W, 6.1, 1.75, 0, 3.05, -0.89), caixa(W, 0.22, 1.97, 0, 6.03, -0.87)], 3.2);
    partes.inaugural = instancia(bordo, pedra, coroamento);
    g.add(...partes.andar);
    const janelas = nas(35.1 + 13.4 * 0.29).filter((_, i) => i % 2);
    partes.atico.push(instancia(caixa(1.105, 1.655, 0.08, 0, 0, -1.57), escuro, janelas));
    // A alvenaria do corredor ainda recebe luz rebatida pelas aberturas.
    const galeria = pbrMaterial('plastered_wall_04', {
        color: 0xb4a38e, normalScale: 1.08, roughness: 0.98, envMapIntensity: 0.44, side: THREE.DoubleSide
    });
    galeria.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.31, 0.25, 0.19) * 0.085;`);
    };
    galeria.customProgramCacheKey = () => 'gladiador-galeria';
    const dentro = [[49.4, 35], [49.4, 0]];
    const ts = angulos(160, [-1, 1].map(l => Math.asin(l * VAO / (AX + 49.4))));
    const fundo = new THREE.Mesh(varre(dentro, ts, {
        sombra: false, pula: t => Math.abs(Math.sin(t) * (AX + 49.4)) < VAO + 0.05 && Math.cos(t) > 0
    }), galeria);
    fundo.receiveShadow = true;
    g.add(fundo);
    for (const [y, h] of niveis) {
        const nervuras = junta([caixa(0.34, h - 0.18, 1.05, -W / 2 + 0.09, h / 2, -2.75)], 1.8);
        partes.resto.push(instancia(nervuras, galeria, nas(y)));
    }
    for (const y of [11.4, 23.3]) {
        const piso = new THREE.Mesh(varre([[49.4, y], [52.2, y]], angulos(160), { sombra: false }), galeria);
        piso.receiveShadow = true;
        g.add(piso);
    }
    const figuras = [[], []];
    for (const y of [11.6, 23.5]) for (let i = 0; i < N; i++) {
        const t = i / N * TAU;
        const n = normalDe(FORA, t);
        const escala = 1.0 + noise2(i * 3.17, y) * 0.19;
        figuras[(i + (y > 20 ? 1 : 0)) % 2].push(M4(ponto(FORA - 1.1, t, y + 0.42), Math.atan2(n.x, n.z), escala, escala, escala));
    }
    figuras.forEach((l, i) => partes.resto.push(instancia(estatua(i, leve), marmore, l)));
    g.add(...partes.resto, ...partes.atico, partes.inaugural);
    return { g, partes };
}

/* ---------------------------------------------------------------- velário */

function criaVelario(tempo, simples, inaugural = false) {
    const N = 80;
    const g = new THREE.Group();
    const pos = [];
    const cor = [];
    const sol = [];
    const idx = [];
    const L = simples ? 6 : 10;
    const C = simples ? 4 : 6;
    const bordaAlta = inaugural ? 45.7 : 49.2;
    for (let i = 0; i < N; i++) {
        const t0 = i / N * TAU;
        const t1 = (i + 1) / N * TAU;
        // Linho cru predominante. As poucas bandas tingidas são uma escolha de reconstituição.
        const tinto = new THREE.Color(i % 10 === 0 ? 0xa36e50 : i % 10 === 5 ? 0xb99a70 : 0xc5b394).toArray();
        const b = pos.length / 3;
        for (let j = 0; j <= L; j++) {
            for (let k = 0; k <= C; k++) {
                const v = j / L;
                const u = k / C;
                const borda = lerp(noise2(i * 1.7, 3), noise2(((i + 1) % N) * 1.7, 3), u);
                const beira = Math.sin(Math.PI * u);
                const s = lerp(ABERTURA + borda * 0.32 + beira * 0.19, 50.6, v);
                const y = lerp(ALTO_TOLDO, bordaAlta, v) - 1.53 * Math.sin(Math.PI * v) - (0.52 - 0.28 * v) * beira
                    + beira * 0.10 * Math.sin(Math.PI * v * 3.0 + i * 0.71);
                const abertura = lerp(0.0010, 0.00048, v);
                const p = ponto(s, lerp(t0 + abertura, t1 - abertura, u), y);
                pos.push(p.x, p.y, p.z);
                cor.push(...tinto);
                sol.push(Math.sin(Math.PI * v) * Math.sin(Math.PI * u), i, u, v);
            }
        }
        for (let j = 0; j < L; j++) for (let k = 0; k < C; k++) {
            const a = b + j * (C + 1) + k;
            idx.push(a, a + 1, a + C + 1, a + 1, a + C + 2, a + C + 1);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setAttribute('aSolto', new THREE.Float32BufferAttribute(sol, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.68 });
    m.onBeforeCompile = shader => {
        shader.uniforms.uT = tempo;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aSolto;\nuniform float uT;\nvarying vec3 vPano;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float rajada = sin(uT * 0.61 - aSolto.y * 0.16 + aSolto.w * 3.6);
                float vento = sin(uT * 1.13 + aSolto.y * 0.45 - aSolto.w * 6.0) + 0.35 * sin(uT * 2.5 + aSolto.y * 0.99 + aSolto.w * 8.0);
                transformed.y += aSolto.x * (0.27 * vento + 0.17 * rajada);
                vPano = aSolto.yzw;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vPano;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                float lado = min(vPano.y, 1.0 - vPano.y);
                float largura = min(fwidth(vPano.y), 0.12);
                float bainha = smoothstep(0.017 - largura * 0.5, 0.053 + largura * 0.5, lado);
                float costura = smoothstep(0.008, 0.040, abs(fract(vPano.z * 4.0 + 0.5) - 0.5));
                float trama = sin(vPano.y * 93.0) * sin(vPano.z * 283.0);
                float nitido = 1.0 - smoothstep(0.01, 0.047, fwidth(vPano.y));
                float marca = sin(vPano.x * 1.16 + vPano.z * 16.0) * sin(vPano.y * 9.0 + vPano.z * 7.0);
                float lavado = smoothstep(0.06, 0.48, vPano.z);
                vec3 mancha = mix(vec3(0.82, 0.76, 0.66), vec3(1.04, 1.02, 0.99), 0.74 + 0.24 * marca);
                diffuseColor.rgb *= (0.77 + 0.23 * bainha) * (0.92 + 0.08 * costura + 0.045 * trama * nitido) * mancha * (0.93 + 0.07 * lavado);`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                #if NUM_DIR_LIGHTS > 0
                    // A trama mais fina do linho deixa passar parte da luz do céu.
                    reflectedLight.directDiffuse = max(reflectedLight.directDiffuse, directLight.color * diffuseColor.rgb * 0.16 * bainha);
                #endif`);
    };
    m.customProgramCacheKey = () => 'cassia-velario';
    const pano = new THREE.Mesh(geo, m);
    pano.castShadow = true;
    g.add(pano);
    const madeira = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.9 });
    const mastros = [];
    const cordas = [];
    for (let i = 0; i < N; i++) {
        const t = i / N * TAU;
        for (const k of [0, 0.5]) mastros.push(M4(ponto(FORA + 0.29, t + k / N * TAU, inaugural ? 42.4 : 46.5)));
        const a = ponto(ABERTURA, t, ALTO_TOLDO + 0.06);
        const b = ponto(FORA + 0.28, t, bordaAlta + 2.4);
        const d = b.clone().sub(a);
        const c = d.length();
        cordas.push(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, c, 1)));
    }
    g.add(instancia(new THREE.CylinderGeometry(0.11, 0.16, 13, 6), madeira, mastros));
    const fibra = new THREE.MeshStandardMaterial({ color: 0x8e7352, roughness: 0.94 });
    g.add(instancia(new THREE.CylinderGeometry(0.027, 0.027, 1, 4, 1, true), fibra, cordas));
    const anel = new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, i) => ponto(ABERTURA, i / 64 * TAU, ALTO_TOLDO)), true);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(anel, 160, 0.09, 5, true), madeira));
    return g;
}

/* ---------------------------------------------------------------- arredores */

/** Relevo suave em volta: as colinas de Roma começam depois da praça. */
const morro = (x, z) => {
    const r = Math.hypot(x / 1.0, z / 1.15);
    const rua = z > 0 ? smoothstep(12, 60, Math.abs(x)) : 1;
    return smoothstep(125, 330, r) * (10 + 90 * smoothstep(700, 3200, r) * noise2(x * 0.0011 + 9, z * 0.0011 + 9, 0, 6) + 34 * noise2(x * 0.006 + 30, z * 0.006 + 30, 0, 4)) * lerp(0.25, 1, rua);
};

let predioT = null;
const vaosPredio = [];
function texturaPredio() {
    if (predioT) return predioT;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const x = c.getContext('2d');
    const rnd = seeded(9);
    for (let variante = 0; variante < 4; variante++) {
        const vaos = [];
        const origem = variante * 128;
        const base = x.createLinearGradient(0, 0, 0, 256);
        base.addColorStop(0, '#e7d9c5');
        base.addColorStop(0.78, '#cec0a5');
        base.addColorStop(1, '#998575');
        x.fillStyle = base;
        x.fillRect(origem, 0, 128, 256);
        for (let i = 0; i < 220; i++) {
            x.fillStyle = `rgba(86,62,42,${rnd() * 0.10})`;
            x.fillRect(origem + 3 + rnd() * 106, rnd() * 256, rnd() * 19, rnd() * 14);
        }
        const lances = [3, 2, 3, 4][variante];
        const colunas = [3, 2, 2, 3][variante];
        for (let l = 0; l < lances; l++) {
            const py = 18 + l * (219 / lances);
            const altura = l === lances - 1 ? 250 - py : 17 + rnd() * 9;
            for (let k = 0; k < colunas; k++) {
                if (l === lances - 1 && k === colunas - 1 && variante % 2 === 1) continue;
                const largura = l === lances - 1 ? 22 + rnd() * 7 : 9 + rnd() * 6;
                const px = origem + (k + 0.5) * 128 / colunas - largura * 0.5;
                if (l < lances - 1) vaos.push({ u: (px - origem + largura * 0.5) / 128, v: (py + altura) / 256, w: largura / 128 });
                const rebaixo = x.createLinearGradient(px, py, px + largura, py + altura);
                rebaixo.addColorStop(0, '#241c17');
                rebaixo.addColorStop(1, '#64513e');
                x.fillStyle = rebaixo;
                x.fillRect(px, py, largura, altura);
                x.fillStyle = '#ac977b';
                x.fillRect(px - 1, py - 3, largura + 2, 3);
                if (l === lances - 1) continue;
                x.fillStyle = '#e8d8bc';
                x.fillRect(px - 2, py + altura, largura + 4, 3);
                if (rnd() < 0.38) {
                    x.fillStyle = '#73634d';
                    x.fillRect(px + largura * 0.52, py, largura * 0.48, altura);
                }
            }
        }
        vaosPredio.push(vaos);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    predioT = t;
    return t;
}

/** Terra batida perto; longe, hortas, pinhais e telhados viram manchas. */
function chaoRoma(m, hoje) {
    m.onBeforeCompile = shader => {
        shader.uniforms.uHoje = hoje;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vG;\nuniform float uHoje;\n${GLSL_NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                if (length(vG.xz / vec2(24.6, 42.1)) < 1.0) discard;
                float rr = length(vG.xz);
                float ma = gfxFbm(vG.xz * 0.021);
                float mb = gfxFbm(vG.xz * 0.0052 + 7.0);
                diffuseColor.rgb *= 0.62 + 0.66 * gfxFbm(vG.xz * 0.11);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.096, 0.093, 0.064) * (0.6 + 0.9 * ma), smoothstep(0.43, 0.67, ma) * smoothstep(95.0, 165.0, rr));
                vec2 bairro = mat2(0.94, -0.342, 0.342, 0.94) * vG.xz / 58.0;
                vec2 margem = abs(fract(bairro + 0.5) - 0.5) * 58.0;
                float ruas = 1.0 - smoothstep(2.4, 4.2, min(margem.x, margem.y));
                float urbano = smoothstep(113.0, 142.0, rr) * (1.0 - smoothstep(500.0, 630.0, rr));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.169, 0.133) * (0.86 + 0.3 * ma), ruas * urbano * 0.76);
                vec3 campo = mix(vec3(0.20, 0.155, 0.075), vec3(0.075, 0.095, 0.038), smoothstep(0.38, 0.62, mb));
                diffuseColor.rgb = mix(diffuseColor.rgb, campo * (0.7 + 0.6 * ma), smoothstep(420.0, 900.0, rr));
                // hoje: gramado em volta e o asfalto da via dos Fóruns
                float grama = smoothstep(82.0, 92.0, length(vG.xz / vec2(1.0, 1.18))) * (1.0 - smoothstep(330.0, 520.0, rr));
                vec3 hj = mix(diffuseColor.rgb, mix(vec3(0.150, 0.135, 0.058), vec3(0.070, 0.088, 0.030), smoothstep(0.34, 0.62, gfxFbm(vG.xz * 0.045 + 3.0))) * (0.55 + 0.9 * gfxFbm(vG.xz * 0.35)), grama * (0.55 + 0.45 * smoothstep(0.30, 0.45, ma)));
                float via = abs(vG.x * 0.82 + vG.z * 0.57 - 138.0 - 16.0 * sin(vG.z * 0.008));
                hj = mix(hj, vec3(0.075, 0.073, 0.072) * (0.8 + 0.4 * ma), 1.0 - smoothstep(9.0, 9.8, via));
                hj = mix(hj, vec3(0.32, 0.29, 0.25), smoothstep(9.8, 10.2, via) * (1.0 - smoothstep(13.0, 13.4, via)));
                hj = mix(hj, vec3(0.55), (1.0 - smoothstep(0.10, 0.20, via)) * step(0.5, fract((vG.x * 0.57 - vG.z * 0.82) * 0.12)));
                diffuseColor.rgb = mix(diffuseColor.rgb, hj, uHoje);`);
    };
    m.customProgramCacheKey = () => 'cassia-roma-chao';
    return m;
}

/** Meta Sudans flaviana. Perfil inspirado nos vestígios e nas imagens anteriores à demolição. */
export function criaMetaSudans(tempo, estado, pedra) {
    const g = new THREE.Group();
    const atual = estado === 'fundacao';
    const ativa = estado === 'fonte';
    const raio = 7.65;
    const perfil = atual
        ? [[0, 0.16], [raio - 0.18, 0.16], [raio - 0.18, 0.40], [raio, 0.46], [raio + 0.20, 0.43], [raio + 0.31, 0.0]]
        : [[0, 0.14], [raio - 0.36, 0.14], [raio - 0.36, 0.69], [raio - 0.13, 0.8], [raio + 0.05, 0.8], [raio + 0.22, 0.63], [raio + 0.34, 0.42], [raio + 0.35, 0]];
    const gira = (p, lados) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), lados);
    const bacia = gira(perfil.reverse(), 48);
    const coluna = gira(ativa
        ? [[0, -0.10], [3.17, -0.1], [3.17, 0.55], [2.83, 0.70], [2.68, 1.48], [2.41, 1.70],
            [2.41, 4.65], [2.58, 4.80], [2.58, 5.18], [2.37, 5.26], [2.14, 7.42], [1.75, 10.98],
            [1.19, 13.9], [0.63, 15.82], [0.33, 16.65], [0.42, 16.81], [0.42, 17.05], [0.20, 17.24], [0, 17.24]]
        : [[0, 0], [2.76, 0], [2.61, 0.76], [2.52, 1.6], [2.26, atual ? 1.85 : 4.35],
            [1.99, atual ? 1.72 : 4.4], [1.34, atual ? 1.69 : 4.21], [0, atual ? 1.75 : 4.62]], 36).scale(1, atual ? 0.33 : 1, 1);
    const volume = new THREE.Mesh(junta([bacia, coluna], 2.25), pedra);
    volume.castShadow = volume.receiveShadow = true;
    g.add(volume);
    if (ativa) {
        const tampo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.43, 2).scale(0.94, 1.04, 0.94).translate(0, 17.55, 0),
            new THREE.MeshStandardMaterial({ color: 0x776145, metalness: 0.85, roughness: 0.43 }));
        const superficie = new THREE.MeshStandardMaterial({ color: 0x576454, metalness: 0.16, roughness: 0.25, envMapIntensity: 1.24 });
        superficie.onBeforeCompile = shader => {
            shader.uniforms.uAguaTempo = tempo;
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAgua;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAgua = position.xz;');
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying vec2 vAgua; uniform float uAguaTempo;')
                .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                    float raioOnda = length(vAgua);
                    vec2 radial = vAgua / max(raioOnda, 0.01);
                    vec2 onda = radial * (0.076 * cos(raioOnda * 18.0 - uAguaTempo * 4.2))
                        + vec2(0.034 * cos(vAgua.x * 12.0 + uAguaTempo),
                            0.022 * sin(vAgua.y * 27.0 + vAgua.x * 8.0 - uAguaTempo * 2.0));
                    normal = normalize(normal + mat3(viewMatrix) * vec3(onda.x, 0.0, onda.y));`);
        };
        superficie.customProgramCacheKey = () => 'cassia-meta-agua';
        const agua = new THREE.Mesh(new THREE.RingGeometry(2.97, raio - 0.34, 64).rotateX(-Math.PI / 2).translate(0, 0.49, 0), superficie);
        agua.receiveShadow = true;
        g.add(tampo, agua);
    }
    g.position.set(-65, morro(-65, 94) - 0.04, 94);
    return g;
}

function criaRoma(tier, hoje) {
    const g = new THREE.Group();
    const chaoG = new THREE.PlaneGeometry(2, 2, 110, 110).rotateX(-Math.PI / 2);
    const p = chaoG.attributes.position;
    // malha fina no centro e larga até o horizonte
    for (let i = 0; i < p.count; i++) for (const e of ['X', 'Z']) { const v = p[`get${e}`](i); p[`set${e}`](i, Math.sign(v) * Math.abs(v) ** 2.2 * 4200); }
    for (let i = 0; i < p.count; i++) p.setY(i, morro(p.getX(i), p.getZ(i)) - 0.05);
    chaoG.computeVertexNormals();
    applyWorldUV(chaoG, 5);
    const chao = new THREE.Mesh(chaoG, chaoRoma(pbrMaterial('dirt_floor', { color: 0xa89c86 }), hoje));
    chao.receiveShadow = true;
    g.add(chao);
    // praça lajeada em anel e a rua que sai para o norte
    const laje = pbrMaterial('cobblestone_floor_08', { color: 0xb9a88c, normalScale: 1.1 });
    const praca = new THREE.Mesh(varre([[FORA - 3, 0.0], [FORA + 17, 0.0]], angulos(120), { sombra: false, uv: 4 }), laje);
    praca.receiveShadow = true;
    const rua = new THREE.Mesh(new THREE.PlaneGeometry(9, 170).rotateX(-Math.PI / 2).translate(0, 0.012, 190), laje);
    applyWorldUV(rua.geometry, 4);
    rua.receiveShadow = true;
    g.add(praca, rua);
    g.userData.praca = praca;
    const casas = criaCasas({ semente: 753, quantos: tier === 'low' ? 520 : 1500 });
    g.add(casas);
    return { g, casas, rua };
}

/** Quarteirões em anel. Antigos: ínsulas de tijolo e reboco. `moderna`: prédios ocres mais altos e mais longe. */
export function criaCasas({ semente, quantos, moderna = false, medieval = false, de = 122, ate = 640 }) {
    const g = new THREE.Group();
    const rnd = seeded(semente);
    const corpos = [];
    const telhados = [[], []];
    const cores = [];
    const detalhes = [];
    const variantes = [];
    const malha = new Map();
    const atlas = texturaPredio();
    const chave = (x, z) => `${Math.floor(x / 24)},${Math.floor(z / 24)}`;
    const livre = (x, z, w) => {
        const cx = Math.floor(x / 24);
        const cz = Math.floor(z / 24);
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const c of malha.get(`${cx + a},${cz + b}`) || []) if (Math.hypot(c.x - x, c.z - z) < (c.w + w) * 0.42) return false;
        return true;
    };
    for (let i = 0, tenta = 0; i < quantos && tenta < 40000; tenta++) {
        const a = rnd() * TAU;
        const r = lerp(de, ate, rnd() ** 1.25);
        let x = Math.sin(a) * r;
        let z = Math.cos(a) * r * 1.12;
        if (!moderna && !medieval) {
            const u = Math.floor((0.94 * x + 0.342 * z) / 58) * 58 + 29;
            const v = Math.floor((-0.342 * x + 0.94 * z) / 58) * 58 + 29;
            // Lotes na borda das quadras, deixando pátios e passagens entre as insulas.
            const lado = rnd.int(0, 3);
            const borda = (lado < 2 ? -1 : 1) * rnd.range(18.1, 20.6);
            const aoLongo = rnd.sign() * rnd.range(8.1, 11.8);
            const a = u + (lado % 2 === 0 ? borda : aoLongo) + rnd.range(-1.5, 1.5);
            const b = v + (lado % 2 === 0 ? aoLongo : borda) + rnd.range(-1.5, 1.5);
            x = 0.94 * a - 0.342 * b;
            z = 0.342 * a + 0.94 * b;
            if (Math.hypot(x, z / 1.12) < de) continue;
        }
        const w = rnd.range(8, 21) * (moderna ? 1.25 : 1);
        const d = rnd.range(8, 17) * (moderna ? 1.20 : 1);
        if (moderna ? Math.abs(x * 0.82 + z * 0.57 - 138 - 16 * Math.sin(z * 0.008)) < 28 : z > 0 && Math.abs(x) < 19 + w / 2) continue;
        if (!livre(x, z, w)) continue;
        const h = moderna ? rnd.range(14, 24) : medieval ? rnd.range(4.5, 11.2) : rnd.range(6, 18) * (r < 170 ? 0.8 : 1);
        const ry = Math.round(rnd() * 3) * Math.PI / 2 + (moderna ? a * 0.4 : -0.35) + rnd.range(-0.055, 0.055);
        const y = morro(x, z);
        const c = { x, z, w, m: M4(new THREE.Vector3(x, y + h / 2 - 2, z), ry, w, h + 4, d) };
        corpos.push(c);
        const variante = (i * 13 + Math.round(Math.abs(x - z))) % vaosPredio.length;
        variantes.push(variante);
        if (!moderna && !medieval && Math.hypot(x, z / 1.12) < (quantos < 1000 ? 166 : 221)) {
            for (const l of [-1, 1]) for (const vao of vaosPredio[variante]) {
                const p = new THREE.Vector3(l * (vao.u - 0.5), 0.5 - vao.v, l * 0.501).applyMatrix4(c.m);
                detalhes.push(M4(p, ry, w * (vao.w + 0.027), 0.105, 0.25));
            }
            detalhes.push(M4(new THREE.Vector3(x, y + h - 0.16, z), ry, w + 0.30, 0.16, d + 0.30));
        }
        const k = chave(x, z);
        if (!malha.has(k)) malha.set(k, []);
        malha.get(k).push(c);
        telhados[i % 3 ? 0 : 1].push(M4(new THREE.Vector3(x, y + h, z), ry, w + 1, rnd.range(1.4, 3.2), d + 1));
        cores.push(moderna ? new THREE.Color().setHSL(rnd.range(0.045, 0.11), rnd.range(0.30, 0.55), rnd.range(0.50, 0.68)) : new THREE.Color().setHSL(rnd.range(0.05, 0.095), rnd.range(0.22, 0.42), rnd.range(0.28, 0.52)));
        i++;
    }
    const cubo = new THREE.BoxGeometry(1, 1, 1);
    cubo.setAttribute('aFachada', new THREE.InstancedBufferAttribute(new Float32Array(variantes), 1));
    const rebocoUrbano = new THREE.MeshStandardMaterial({ map: atlas, roughness: 1 });
    rebocoUrbano.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFachada; varying float vEdificio;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdificio = aFachada;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdificio;').replace('#include <map_fragment>', `
            vec2 fachadaUV = vec2((vEdificio + mix(0.016, 0.984, vMapUv.x)) * 0.25, vMapUv.y);
            diffuseColor *= texture2D(map, fachadaUV);`);
    };
    rebocoUrbano.customProgramCacheKey = () => 'cassia-reboco-urbano';
    const parede = instancia(cubo, rebocoUrbano, corpos.map(c => c.m), true);
    cores.forEach((c, i) => parede.setColorAt(i, c));
    // Telhados de duas e quatro águas, com a cumeeira e as empenas.
    const telhado = quatro => {
        const agua = new THREE.BufferGeometry();
        const cume = quatro ? 0.63 : 1.0;
        const T = [[-1, 0, 1], [1, 0, 1], [cume, 1, 0], [-cume, 1, 0], [1, 0, -1], [-1, 0, -1]].map(([x, y, z]) => [x * 0.5, y, z * 0.5]);
        const faces = [[0, 1, 2], [0, 2, 3], [4, 5, 3], [4, 3, 2], [1, 4, 2], [5, 0, 3]];
        agua.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat().flatMap(i => T[i]), 3));
        agua.setAttribute('uv', new THREE.Float32BufferAttribute(faces.flat().flatMap(i => [T[i][0] + 0.5, Math.abs(T[i][2]) * 2]), 2));
        agua.computeVertexNormals();
        return agua;
    };
    const cobre = pbrMaterial('clay_roof_tiles_02', { repeat: 4, color: moderna ? 0xb59a86 : 0x9a8878 });
    cobre.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCasa;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCasa = 0.5;\n#ifdef USE_INSTANCING\nvCasa = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5);\n#endif');
        // telha velha perde o vermelho: cada telhado envelhece de um jeito
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCasa;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.4, 0.45, 0.15))) * vec3(1.18, 1.0, 0.80), diffuseColor.rgb, 0.30 + 0.34 * vCasa) * (0.72 + 0.5 * fract(vCasa * 7.3));');
    };
    cobre.customProgramCacheKey = () => 'cassia-telha';
    g.add(parede, instancia(telhado(false), cobre, telhados[0], true), instancia(telhado(true), cobre, telhados[1], true));
    if (detalhes.length) g.add(instancia(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xa2937e, roughness: 0.96 }), detalhes));
    return g;
}

/** Onde ficam os pinheiros e ciprestes de Roma, no formato que criaArvores espera. */
export function arvoresDeRoma() {
    const rnd = seeded(64);
    const L = { pinheiro: [], cipreste: [] };
    const poe = (k, x, z, s) => L[k].push({ x, y: morro(x, z) - 0.05, z: z + CENTRO_Z, s, sy: rnd.range(0.95, 1.15), ry: rnd() * TAU, tom: 1 });
    for (let z = 112; z < 260; z += 17) for (const l of [-1, 1]) poe('pinheiro', l * rnd.range(12, 15), z + rnd.range(-3, 3), rnd.range(0.95, 1.2));
    for (let i = 0; i < 60; i++) {
        const a = rnd() * TAU;
        const r = rnd.range(118, 420);
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r * 1.12;
        if (z > 0 && Math.abs(x) < 20) continue;
        poe(rnd() < 0.5 ? 'cipreste' : 'pinheiro', x, z, rnd.range(0.9, 1.35));
    }
    return L;
}

/* ---------------------------------------------------------------- portões e túnel */

function criaTunel(sol, tempo) {
    const alto = 2.35;
    const de = -0.55;
    const ate = 49.6;
    const forma = [[-VAO, 0], [-VAO, alto]];
    for (let i = 1; i <= 12; i++) forma.push([-VAO * Math.cos(i / 12 * Math.PI), alto + VAO * Math.sin(i / 12 * Math.PI)]);
    forma.push([VAO, 0]);
    const pos = [];
    const uv = [];
    const idx = [];
    const Z = 26;
    let l = 0;
    forma.forEach(([x, y], i) => {
        if (i) l += Math.hypot(x - forma[i - 1][0], y - forma[i - 1][1]);
        for (let j = 0; j <= Z; j++) {
            const z = AZ + lerp(de, ate, j / Z);
            pos.push(x, y, z);
            uv.push(z / 2.2, l / 2.2);
        }
    });
    for (let i = 0; i < forma.length - 1; i++) for (let j = 0; j < Z; j++) {
        const a = i * (Z + 1) + j;
        idx.push(a, a + 1, a + Z + 1, a + 1, a + Z + 2, a + Z + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const chao = new THREE.PlaneGeometry(VAO * 2, ate - de).rotateX(-Math.PI / 2).translate(0, 0.02, AZ + (de + ate) / 2);
    applyWorldUV(chao, 2.4);
    const tochas = Array.from({ length: 5 }, (_, i) => AZ + 5 + i * 9.6);
    const escurece = m => {
        sobToldo(m, sol, 'tunel', {
        topo: 'uniform float uTochaTempo;',
        cor: `
            float umidade = (1.0 - smoothstep(0.08, 1.30, vAr.y)) * gfxFbm(vAr.xz * 0.5);
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.67, 0.56, 0.43), umidade * 0.7);`,
        luz: `
            float boca = min(abs(vAr.z - ${(AZ - 0.5).toFixed(1)}), abs(${(AZ + ate).toFixed(1)} - vAr.z));
            float fundo = exp(-boca * 0.26);
            reflectedLight.directDiffuse *= 0.0;
            reflectedLight.directSpecular *= 0.0;
            reflectedLight.indirectDiffuse *= mix(0.12, 0.90, fundo);
            reflectedLight.indirectSpecular *= fundo * 0.5;
            for (int i = 0; i < 5; i++) {
                vec3 dt = vec3((mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0) * 1.75, 2.35, ${tochas[0].toFixed(1)} + float(i) * 9.6) - vAr;
                float bruxo = 0.84 + 0.26 * gfxNoise(vec2(float(i) * 7.0 + uTochaTempo * 6.3, uTochaTempo * 2.4));
                vec3 fogo = vec3(1.0, 0.48, 0.19) * bruxo / (0.48 + dot(dt, dt));
                reflectedLight.indirectDiffuse += diffuseColor.rgb * fogo;
            }`
        });
        const prepara = m.onBeforeCompile;
        m.onBeforeCompile = shader => {
            prepara(shader);
            shader.uniforms.uTochaTempo = tempo;
        };
        return m;
    };
    const grupo = new THREE.Group();
    grupo.add(new THREE.Mesh(g, escurece(pbrMaterial('medieval_blocks_02', { color: 0xcbb391, side: THREE.DoubleSide }))));
    grupo.add(new THREE.Mesh(chao, escurece(pbrMaterial('slate_floor_02', { color: 0xc4b08e }))));
    return { grupo, tochas };
}

function criaPortal(pedra, madeira, bronze, z, sentido) {
    const g = new THREE.Group();
    const alto = 2.35;
    const f = new THREE.Shape([[-4, 0], [-VAO, 0], [-VAO, alto]].map(([x, y]) => new THREE.Vector2(x, y)));
    f.absarc(0, alto, VAO, Math.PI, 0, true);
    for (const [x, y] of [[VAO, 0], [4, 0], [4, 5.7], [-4, 5.7]]) f.lineTo(x, y);
    const pecas = [new THREE.ExtrudeGeometry(f, { depth: 5.9, bevelEnabled: false, curveSegments: 14 })];
    for (const l of [-1, 1]) {
        pecas.push(new THREE.CylinderGeometry(0.27, 0.32, 4.3, 14).translate(l * 3.1, 2.55, -0.32), caixa(0.86, 0.42, 0.86, l * 3.1, 0.21, -0.32), caixa(0.8, 0.34, 0.8, l * 3.1, 4.85, -0.32));
    }
    pecas.push(caixa(8.5, 0.34, 1.3, 0, 5.2, -0.2), caixa(8.9, 0.22, 1.6, 0, 5.48, -0.3));
    const frontao = new THREE.Shape([new THREE.Vector2(-4.3, 0), new THREE.Vector2(4.3, 0), new THREE.Vector2(0, 1.7)]);
    pecas.push(new THREE.ExtrudeGeometry(frontao, { depth: 1.1, bevelEnabled: false }).translate(0, 5.6, -0.7));
    const corpo = new THREE.Mesh(junta(pecas, 2.4), pedra);
    corpo.castShadow = corpo.receiveShadow = true;
    g.add(corpo);
    const folhas = [];
    for (const l of [-1, 1]) {
        const eixo = new THREE.Group();
        eixo.position.set(l * VAO, 0, 0.75);
        const tabua = new THREE.Mesh(junta([caixa(VAO, 4.6, 0.14, -l * VAO / 2, 2.3, 0)], 1.6), madeira);
        const cravos = [];
        for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) cravos.push(new THREE.SphereGeometry(0.052, 6, 4).translate(-l * (0.3 + x * 0.52), 0.5 + y * 0.85, -0.08));
        for (const y of [0.92, 2.6]) cravos.push(caixa(VAO - 0.1, 0.12, 0.05, -l * VAO / 2, y, -0.08));
        const ferro = new THREE.Mesh(junta(cravos, 1), bronze);
        tabua.castShadow = tabua.receiveShadow = true;
        eixo.add(tabua, ferro);
        g.add(eixo);
        folhas.push([eixo, l]);
    }
    g.position.z = z;
    if (sentido < 0) g.rotation.y = Math.PI;
    return { g, abre: v => { for (const [e, l] of folhas) e.rotation.y = -l * v * 1.92; } };
}

/** As bocas atravessam as paredes dos anéis de circulação da cavea. */
function criaVomitorios(bocas, pedra, sombra) {
    const g = new THREE.Group();
    for (const { s, y, largura, passagem } of bocas) {
        const r = largura / 2;
        const impostas = passagem - r - 0.14;
        const frente = new THREE.Shape();
        frente.moveTo(-r - 0.18, 0);
        frente.lineTo(-r, 0);
        frente.lineTo(-r, impostas);
        frente.absarc(0, impostas, r, Math.PI, 0, true);
        frente.lineTo(r, 0);
        frente.lineTo(r + 0.18, 0);
        frente.lineTo(r + 0.18, passagem + 0.025);
        frente.lineTo(-r - 0.18, passagem + 0.025);
        frente.closePath();
        const abobada = new THREE.ExtrudeGeometry(frente, { depth: 0.86, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.81);
        const soleira = caixa(largura + 0.39, 0.12, 1.08, 0, -0.047, -0.34);
        const corte = [];
        for (let i = 0; i < CUNHAS; i++) {
            const t = i / CUNHAS * TAU;
            const n = normalDe(s, t);
            corte.push(M4(ponto(s, t, y), Math.atan2(-n.x, -n.z)));
        }
        g.add(instancia(junta([abobada, soleira], 1.7), pedra, corte));
        g.add(instancia(caixa(largura + 0.05, passagem - 0.03, 0.08, 0, passagem / 2, -0.83), sombra, corte));
    }
    return g;
}

function criaPegadas(sol, tier) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    const imprime = (x, y, rx, ry, tom) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(rx, ry);
        const cor = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
        cor.addColorStop(0, tom);
        cor.addColorStop(0.67, tom);
        cor.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cor;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    };
    imprime(16, 15, 14, 14, '#dedede');
    imprime(17, 26, 10, 11, '#b5b5b5');
    imprime(16, 45, 10, 15, '#bababa');
    const rng = seeded(73);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    for (let i = 0; i < 135; i++) ctx.fillRect(rng.range(3, 29), rng.range(3, 61), rng.range(0.4, 1.6), rng.range(0.4, 1.9));
    const mascara = new THREE.CanvasTexture(c);
    const material = sobToldo(new THREE.MeshStandardMaterial({
        color: 0x8b714e, alphaMap: mascara, opacity: 0.36, transparent: true, depthWrite: false, roughness: 1,
        polygonOffset: true, polygonOffsetFactor: -1
    }), sol, 'liso');
    const n = tier === 'low' ? 25 : 60;
    const g = new THREE.PlaneGeometry(0.13, 0.28).rotateX(-Math.PI / 2).rotateY(Math.PI);
    const mesh = new THREE.InstancedMesh(g, material, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), AZ);
    mesh.receiveShadow = true;
    let id = 0;
    mesh.count = 0;
    return {
        mesh,
        limpa() { mesh.count = 0; id = 0; },
        marca(x, z, rumo, forca) {
            const f = Math.hypot(x / (AX - 0.4), z / (AZ - 0.8));
            if (f > 1 || !Number.isFinite(f)) return;
            const tamanho = clamp(0.84 + forca * 0.17, 0.9, 1.10);
            mesh.setMatrixAt(id, M4(new THREE.Vector3(x, 0.003, z), rumo, tamanho, 1, tamanho));
            id = (id + 1) % n;
            mesh.count = Math.min(n, mesh.count + 1);
            mesh.instanceMatrix.needsUpdate = true;
        }
    };
}

/** Ramos dobrados, com folhas em pares alternados e um vinco longitudinal. */
function ramoDoPodio(leve) {
    const curva = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * i / 8;
        return new THREE.Vector3(1.19 * Math.cos(a), -0.74 * Math.sin(a), 0.023 * Math.sin(a * 4));
    }));
    const ramos = [new THREE.TubeGeometry(curva, 14, 0.026, 5, false)];
    const rnd = seeded(202);
    const n = leve ? 27 : 39;
    const vert = [-0.019, 0.0, 0, -0.046, 0.081, 0.004, 0, 0.159, -0.012,
        0.045, 0.084, 0.008, 0, 0.075, 0.024, 0.019, 0, 0];
    const folha = new THREE.BufferGeometry();
    folha.setAttribute('position', new THREE.Float32BufferAttribute(vert, 3));
    folha.setIndex([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 5, 5, 4, 0]);
    folha.computeVertexNormals();
    applyWorldUV(folha, 0.16);
    for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const p = curva.getPoint(u);
        const tangent = curva.getTangent(u);
        const direcao = Math.atan2(-tangent.x, tangent.y);
        for (const lado of [-1, 1]) {
            const e = rnd.range(0.76, 1.33);
            ramos.push(folha.clone().scale(e, e, e).rotateY(rnd.range(-0.86, 0.86)).rotateZ(direcao + lado * rnd.range(0.69, 1.37))
                .translate(p.x + rnd.range(-0.023, 0.023), p.y + lado * 0.015, p.z + rnd.range(-0.037, 0.046)));
        }
    }
    const g = junta(ramos, 1.3);
    const corBase = new THREE.Color(0x364625);
    const cor = [];
    for (const r of ramos) {
        const tom = corBase.clone().multiplyScalar(rnd.range(0.65, 1.42));
        for (let i = 0; i < (r.index?.count ?? r.attributes.position.count); i++) cor.push(tom.r, tom.g, tom.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    return g;
}

/* ---------------------------------------------------------------- montagem */

export function criaArena(stage, tempo) {
    const tier = stage.tier;
    const sol = { direcao: { value: stage.sky.lightDir }, velario: { value: 1 } };
    const uni = { uT: tempo, uGeral: { value: 0.16 }, uOnda: { value: -99 }, uChamou: { value: new THREE.Vector4(-99, -99, -99, -99) } };
    const grupo = new THREE.Group();
    grupo.position.z = CENTRO_Z;
    const rebote = new THREE.HemisphereLight(0xd5e0ed, 0xb98256, 0.35);
    const luzRebatida = () => (stage.pipeline.hdr ? 0.28 : 0.55) * (0.22 + stage.sky.daylight * 0.78);
    grupo.add(rebote);
    stage.scene.add(grupo);
    const { P, filas, portico, bocas } = corte();
    const primeiroBancoMadeira = filas.find(f => f.classe === 3).y - 0.45;

    /* materiais */
    const listras = `
        float pe = vAr.y < 4.3 ? 1.0 : 0.0;
        float veio = gfxFbm(vec2(atan(vAr.x, vAr.z) * 34.0, vAr.y * 1.7));
        ${GRAO}
        // quem senta há décadas escurece a pedra
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.64, 0.54), smoothstep(0.45, 0.75, gfxNoise(vec2(lt * 0.5, vAr.y * 1.4))) * 0.6);
        // o pódio é revestido de mármore, com faixa vermelha embaixo
        vec3 marmore = vec3(0.47, 0.44, 0.39);
        if (pe > 0.5) {
            // cada placa é um corte do bloco: outro trecho, outra inclinação dos veios
            float placa = floor(atan(vAr.x, vAr.z) * 12.732 + 0.5);
            vec2 mp = vec2(lt * 0.9, vAr.y * 1.15) + vec2(gfxHash(vec2(placa, 3.0)), gfxHash(vec2(placa, 9.0))) * 37.0;
            mp = mat2(0.82, -0.57, 0.57, 0.82) * mp;
            vec2 torce = vec2(gfxFbm(mp * 1.5), gfxFbm(mp * 1.5 + 5.2));
            float nuvem = gfxFbm(mp * vec2(0.8, 2.3) + torce * 2.6);
            float veia = gfxFbm(mp * vec2(1.3, 4.2) + torce * 3.4 + 9.0);
            marmore = mix(vec3(0.33, 0.315, 0.300), vec3(0.58, 0.555, 0.505), smoothstep(0.28, 0.58, nuvem));
            marmore *= 1.0 - 0.34 * smoothstep(0.56, 0.70, veia) * smoothstep(0.35, 0.6, torce.x);
            marmore *= mix(vec3(1.0), vec3(0.84, 0.76, 0.65), smoothstep(0.50, 0.80, gfxNoise(vec2(lt * 2.3, vAr.y * 0.3))) * (1.0 - smoothstep(0.9, 3.6, vAr.y)));
        }
        float junta = smoothstep(0.012, 0.03, abs(fract(atan(vAr.x, vAr.z) * 12.732) - 0.5));
        marmore = mix(vec3(0.23, 0.062, 0.038) * (0.7 + 0.5 * veio), marmore, smoothstep(0.78, 0.80, vAr.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, marmore * mix(0.60, 1.0, junta) * vColor.rgb, pe);
        float bancosAltos = smoothstep(${primeiroBancoMadeira.toFixed(2)}, ${(primeiroBancoMadeira + 0.08).toFixed(2)}, vAr.y) * (1.0 - step(${portico.y.toFixed(2)}, vAr.y));
        float fibra = gfxNoise(vec2(lt * 0.72, length(vAr.xz) * 21.0 + vAr.y * 17.0));
        vec3 tabua = mix(vec3(0.15, 0.105, 0.066), vec3(0.42, 0.31, 0.19), 0.56 * fibra + 0.44 * veio);
        diffuseColor.rgb = mix(diffuseColor.rgb, tabua * vColor.rgb, bancosAltos);`;
    const travertine = conjunto('travertine_009');
    const mapaPedra = repeteTextura(travertine.map, 2.4);
    const normalPedra = repeteTextura(travertine.normalMap, 2.4);
    const asperezaPedra = repeteTextura(travertine.arm, 2.4);
    const amostra = (r, g, b, relevo, vertexColors = false) => tom(new THREE.MeshStandardMaterial({
        map: mapaPedra, normalMap: normalPedra, roughnessMap: asperezaPedra, aoMap: asperezaPedra,
        normalScale: new THREE.Vector2(relevo, relevo), roughness: 1, vertexColors
    }), r, g, b);
    const banco = sobToldo(amostra(0.66, 0.70, 0.78, 0.64, true), sol, 'banco', { cor: listras });
    const pedra = travertino(amostra(0.80, 0.84, 0.92, 1.06), 0, true);
    const claro = sobToldo(amostra(0.85, 0.87, 0.93, 0.81), sol, 'claro', { cor: GRAO });
    const tijolo = sobToldo(tom(pbrMaterial('plastered_wall_04', { vertexColors: true }), 1.45, 1.15, 0.80), sol, 'claro-v', { cor: GRAO });
    const marmore = new THREE.MeshStandardMaterial({ color: 0xb5a88f, roughness: 0.7 });
    const escuro = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1, envMapIntensity: 0.35 });
    const madeira = sobToldo(pbrMaterial('weathered_brown_planks', { color: 0xb98a5c }), sol, 'madeira');
    const bronze = new THREE.MeshStandardMaterial({ color: 0x9c6c30, roughness: 0.4, metalness: 1 });

    /* areia: rastelo em elipses, marcas de pés e alçapões do hipogeu */
    const areiaG = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2).scale(AX + 0.1, 1, AZ + 0.1);
    applyWorldUV(areiaG, 2.6);
    const areia = new THREE.Mesh(areiaG, sobToldo(pbrMaterial('sand_01', { color: 0xe9cda6, normalScale: 0.42 }), sol, 'areia', {
        cor: `
            float raio = length(vAr.xz / vec2(24.0, 41.5));
            float grande = gfxFbm(vAr.xz * 0.16);
            float rastelo = sin(raio * 520.0 + 5.0 * gfxNoise(vAr.xz * 0.35)) * smoothstep(0.42, 0.62, gfxNoise(vAr.xz * 0.11 + 4.0));
            vec2 passo = vAr.xz * vec2(2.2, 1.65);
            vec2 ilha = floor(passo);
            float dir = gfxHash(ilha + 7.0) * 6.2831853;
            vec2 marca = fract(passo) - vec2(0.5) - 0.36 * (vec2(gfxHash(ilha), gfxHash(ilha + 2.0)) - vec2(0.5));
            marca = mat2(cos(dir), -sin(dir), sin(dir), cos(dir)) * marca;
            float calcanhar = length((marca + vec2(0.006, 0.102)) * vec2(10.1, 7.8));
            float dianteira = length((marca - vec2(0.013, 0.087)) * vec2(6.9, 5.3));
            float contorno = min(calcanhar, dianteira);
            float perto = 1.0 - smoothstep(9.0, 24.0, length(vViewPosition));
            float atividade = smoothstep(0.32, 0.76, grande) * (1.0 - 0.54 * smoothstep(5.0, 21.0, abs(vAr.x)));
            float vestigio = perto * smoothstep(0.73 - 0.24 * atividade, 0.94, gfxHash(ilha + 18.0));
            float pisada = (1.0 - smoothstep(0.59, 0.98, contorno)) * vestigio;
            float borda = smoothstep(0.68, 0.93, contorno) * (1.0 - smoothstep(0.97, 1.16, contorno)) * vestigio;
            ${AREIA_FINA}
            diffuseColor.rgb *= (0.89 + 0.19 * grande) * (1.0 + 0.025 * rastelo) * (1.0 - 0.12 * pisada + 0.057 * borda);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.63, 0.56, 0.48), smoothstep(0.93, 1.0, raio) * 0.62);`
    }));
    areia.receiveShadow = true;
    // tudo o que some quando a cena é de outra época
    const miolo = new THREE.Group();
    grupo.add(miolo);
    const pegadas = criaPegadas(sol, tier);
    miolo.add(areia, pegadas.mesh);
    const pedrasAreia = [];
    const grao = seeded(167);
    const coresAreia = [];
    for (let i = 0; i < (tier === 'low' ? 85 : 270); i++) {
        const t = grao() * TAU;
        const s = -grao.range(0.18, 6.4);
        const escala = grao.range(0.018, 0.072);
        const p = ponto(s, t, escala * 0.10);
        if (grao() < 0.52 || Math.abs(p.x) < 4.3) continue;
        pedrasAreia.push(M4(p, grao() * TAU, escala, escala * grao.range(0.37, 0.72), escala * grao.range(0.8, 1.6)));
        coresAreia.push(new THREE.Color().setHSL(grao.range(0.060, 0.112), grao.range(0.14, 0.34), grao.range(0.29, 0.59)));
    }
    const seixos = instancia(new THREE.IcosahedronGeometry(1), sobToldo(new THREE.MeshStandardMaterial({ roughness: 0.93 }), sol, 'liso'), pedrasAreia);
    coresAreia.forEach((cor, i) => seixos.setColorAt(i, cor));
    miolo.add(seixos);
    const alcapoes = [];
    for (const x of [-9.5, 9.5]) for (const z of [-22, -8, 8, 22]) alcapoes.push(M4(new THREE.Vector3(x, 0.015, z)));
    const poeiraTabua = sobToldo(pbrMaterial('sand_01', { color: 0xfbe1ba, normalScale: 0.45 }), sol, 'alcapao', {
        cor: `
            float grao = gfxNoise(vAr.xz * vec2(18.0, 1.7));
            float poeira = gfxNoise(vAr.xz * 3.2);
            float junta = smoothstep(0.008, 0.024, abs(fract(vAr.x * 4.2) - 0.5));
            diffuseColor.rgb *= mix(vec3(0.69, 0.55, 0.42), vec3(0.95, 0.92, 0.87), poeira);
            diffuseColor.rgb *= mix(0.72, 0.93, junta) * (0.93 + 0.09 * grao);`
    });
    miolo.add(instancia(junta([caixa(2.6, 0.05, 1.9), caixa(2.84, 0.04, 0.12, 0, 0, 1.0), caixa(2.84, 0.04, 0.12, 0, 0, -1.0), caixa(0.12, 0.04, 2.1, 1.36), caixa(0.12, 0.04, 2.1, -1.36)], 1.5), poeiraTabua, alcapoes));

    /* arquibancada */
    const interior = new THREE.Group();
    grupo.add(interior);
    const corta = Math.asin(3.6 / AX);
    const bocasPorFace = new Map(bocas.map(b => [b.face, b]));
    const tDaBoca = TAU / CUNHAS;
    const nAngulos = tier === 'low' ? 120 : 176;
    const ts = angulos(nAngulos, [corta, -corta, Math.PI - corta, Math.PI + corta]);
    const angulosDaFace = new Map();
    for (const { s, largura, face } of bocas) {
        const bordas = [];
        for (let i = 0; i < CUNHAS; i++) {
            const t = i * tDaBoca;
            const dif = (largura / 2 - 0.02) / arco(s, t);
            bordas.push(t - dif, t + dif);
        }
        angulosDaFace.set(face, angulos(nAngulos, bordas));
    }
    const portaoAberto = t => Math.abs(Math.sin(t) * AX) < 3.55;
    const bacia = new THREE.Mesh(varre(P, ts, { angulosDaFace, pula(t, k) {
        if (k < 11 && portaoAberto(t)) return true;
        const boca = bocasPorFace.get(k);
        if (!boca) return false;
        const centro = Math.round(t / tDaBoca) * tDaBoca;
        return Math.abs(t - centro) * arco(boca.s, centro) < boca.largura / 2 - 0.02;
    } }), banco);
    bacia.receiveShadow = true;
    bacia.castShadow = true;
    interior.add(bacia);
    const escada = [];
    for (const f of filas) {
        if (f.classe === 0) continue;
        for (let i = 0; i < CUNHAS; i++) {
            const t = i / CUNHAS * TAU;
            const n = normalDe(f.s, t);
            escada.push(M4(ponto(f.s - f.d * 0.32, t, f.y + f.h * 0.25), Math.atan2(n.x, n.z), 1.1, f.h * 0.5, f.d * 0.42));
        }
    }
    interior.add(instancia(new THREE.BoxGeometry(1, 1, 1), claro, escada));
    interior.add(criaVomitorios(bocas, claro, escuro));
    // pórtico do alto
    const colunas = [];
    for (let i = 0; i < 80; i++) colunas.push(M4(ponto(portico.s + 0.4, i / 80 * TAU, portico.y)));
    interior.add(instancia(junta([new THREE.CylinderGeometry(0.30, 0.36, 7, 9, 1, true).translate(0, 3.7, 0), caixa(0.95, 0.3, 0.95, 0, 0.15, 0), caixa(0.95, 0.5, 0.95, 0, 7.3, 0)], 2), claro, colunas));
    interior.add(new THREE.Mesh(varre([[portico.s - 0.3, 41.7], [portico.s - 0.3, 42.9], [portico.s + 5.4, 44.4]], angulos(120), { sombra: false }), tijolo));
    interior.add(new THREE.Mesh(varre([[portico.s + 4.6, 43.6], [portico.s - 0.3, 41.7]], angulos(120), { sombra: false }), escuro));

    // pilastras, guirlandas e panos vermelhos no pódio
    const pilastras = [];
    const guirlandas = [];
    const panos = [];
    for (let i = 0; i < 80; i++) {
        const t = i / 80 * TAU;
        const n = normalDe(0, t);
        const ry = Math.atan2(-n.x, -n.z);
        if (Math.abs(ponto(0, t).x) > 4.3) pilastras.push(M4(ponto(-0.05, t, 0), ry));
        const m = (i + 0.5) / 80 * TAU;
        const pm = ponto(-0.12, m, 3.92);
        if (Math.abs(pm.x) < 4.9) continue;
        const nm = normalDe(0, m);
        const l = arco(0, m) * TAU / 80;
        (i % 5 === 2 ? panos : guirlandas).push(M4(pm, Math.atan2(-nm.x, -nm.z), l / 2.4));
    }
    interior.add(instancia(junta([caixa(0.34, 3.7, 0.16, 0, 1.95, 0), caixa(0.5, 0.3, 0.28, 0, 0.15, 0), caixa(0.5, 0.26, 0.28, 0, 3.75, 0), caixa(0.62, 0.14, 0.4, 0, 4.24, 0)], 2), claro, pilastras));
    const folhasG = ramoDoPodio(tier === 'low');
    interior.add(instancia(folhasG, sobToldo(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), sol, 'liso'), guirlandas));
    const panoG = new THREE.PlaneGeometry(2.1, 2.7, 20, 8).translate(0, -1.2, 0.06);
    const pp = panoG.attributes.position;
    for (let i = 0; i < pp.count; i++) {
        const x = pp.getX(i), y = pp.getY(i);
        const f = 1 - smoothstep(-2.55, 0.15, y);
        pp.setXYZ(i, x + 0.035 * f * Math.sin(y * 5.2), y + 0.057 * f * Math.cos(x * 7.2),
            0.095 + 0.06 * Math.sin(x * 11 + y * f) * (0.68 + f * 0.73) + 0.05 * f * Math.cos(x * 3.3 - y * 2.2));
    }
    panoG.computeVertexNormals();
    const linho = conjunto('rough_linen');
    const panosM = sobToldo(new THREE.MeshStandardMaterial({
        color: 0x81312a, map: repeteTextura(linho.map, 4), normalMap: repeteTextura(linho.normalMap, 4),
        normalScale: new THREE.Vector2(0.41, 0.41), roughness: 0.92, side: THREE.DoubleSide
    }), sol, 'pano-podio');
    interior.add(instancia(panoG, panosM, panos));

    // tribuna de honra, no eixo menor
    const tribuna = new THREE.Group();
    const cols = [];
    for (const x of [-4.2, -1.4, 1.4, 4.2]) cols.push(new THREE.CylinderGeometry(0.17, 0.2, 3.5, 12).translate(x, 1.75, 0), caixa(0.5, 0.2, 0.5, x, 3.6, 0), caixa(0.5, 0.2, 0.5, x, 0.1, 0));
    cols.push(caixa(9.4, 0.4, 0.5, 0, 3.9, 0), caixa(9.6, 0.6, 3.4, 0, -0.32, -1.6));
    const tc = new THREE.Mesh(junta(cols, 2), claro);
    tc.castShadow = true;
    const dossel = new THREE.PlaneGeometry(9.6, 4, 30, 6).rotateX(-Math.PI / 2 + 0.22).translate(0, 4.55, -1.9);
    const dp = dossel.attributes.position;
    for (let i = 0; i < dp.count; i++) dp.setY(i, dp.getY(i) - 0.16 * Math.abs(Math.sin(dp.getX(i) * 1.12)));
    dossel.computeVertexNormals();
    const td = new THREE.Mesh(dossel, sobToldo(new THREE.MeshStandardMaterial({ color: 0x5e1530, roughness: 0.85, side: THREE.DoubleSide }), sol, 'liso'));
    td.castShadow = true;
    tribuna.add(tc, td);
    tribuna.position.copy(ponto(0.4, Math.PI / 2, 4.3));
    tribuna.rotation.y = -Math.PI / 2;
    interior.add(tribuna);

    /* portões */
    const saida = criaPortal(claro, madeira, bronze, AZ - 0.7, 1);
    const entrada = criaPortal(claro, madeira, bronze, -(AZ - 0.7), -1);
    const tunel = criaTunel(sol, tempo);
    miolo.add(saida.g, entrada.g, tunel.grupo);

    /* chamas do túnel */
    const chamaM = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: tempo },
        vertexShader: `varying vec2 vU; varying float vF;
            void main() { vU = uv; vF = instanceMatrix[3].z; vec4 c = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }`,
        fragmentShader: `varying vec2 vU; varying float vF; uniform float uT; ${GLSL_NOISE}
            void main() {
                vec2 p = vU * 2.0 - 1.0;
                float n = gfxNoise(vec2(p.x * 2.5 + vF, p.y * 1.8 - uT * 3.4));
                float f = 1.0 - smoothstep(0.15, 0.55, abs(p.x + (n - 0.5) * 0.5) * (1.2 + p.y) + max(0.0, p.y) * 0.35 + max(0.0, -p.y - 0.55) * 3.0);
                float halo = exp(-dot(p, p) * 5.0) * 0.10;
                vec3 c = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.72, 0.30), f) * (f * 5.0 + halo);
                gl_FragColor = vec4(c, f + halo);
            }`
    });
    const chamas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.8), chamaM, tunel.tochas.length);
    tunel.tochas.forEach((z, i) => chamas.setMatrixAt(i, M4(new THREE.Vector3((i % 2 ? 1 : -1) * (VAO - 0.24), 2.42, z))));
    chamas.frustumCulled = false;
    miolo.add(chamas);
    miolo.add(instancia(junta([new THREE.CylinderGeometry(0.10, 0.05, 0.5, 8).translate(0, -0.52, 0), caixa(0.3, 0.05, 0.05, 0, -0.5, 0)], 1), bronze, tunel.tochas.map((z, i) => M4(new THREE.Vector3((i % 2 ? 1 : -1) * (VAO - 0.24), 2.42, z)))));

    /* fachada, velário, cidade e gente */
    const { g: fachada, partes } = criaFachada(pedra, marmore, escuro, tier === 'low');
    const velario = criaVelario(tempo, tier === 'low');
    const velarioInicial = criaVelario(tempo, tier === 'low', true);
    const hoje = { value: 0 };
    const { g: roma, casas, rua } = criaRoma(tier, hoje);
    const { praca } = roma.userData;
    const gente = criaGente(filas, sol, uni, tier);
    const passantes = criaPassantes(sol, uni, tier === 'low');
    const meta = criaMetaSudans(tempo, 'fonte', marmore);
    roma.add(meta);
    grupo.add(fachada, velario, velarioInicial, roma, gente.grupo, passantes);

    /* épocas: o que aparece em cada uma. `extra` são grupos que a história acrescenta */
    const extra = {};
    const arcos = P.length - 1;
    const porFace = bacia.geometry.userData.porFace;
    const EPOCAS = {
        inauguracao: { fora: 1, dentro: 1, gente: 1, velario: 1, casas: 1, titus: 1 },
        auge: { fora: 1, dentro: 1, gente: 1, velario: 1, casas: 1, meta: 1 },
        obra: { fora: 1, casas: 1, obra: 1, passantes: 1, alto: 0.42, dentro: 1, nu: 1 },
        hipogeu: { fora: 1, dentro: 1, casas: 1, hipogeu: 1, meta: 1 },
        fogo: { fora: 1, dentro: 1, casas: 1, fogo: 1, meta: 1 },
        cesar: { casas: 1, forum: 1 },
        ruina: { ruina: 1, arcoC: 1, mato: 1 },
        hoje: { ruina: 1, moderna: 1, arcoC: 1, hoje: 1 }
    };
    const outros = interior.children.filter(o => o !== bacia);
    function epoca(nome) {
        const e = EPOCAS[nome];
        estado.epoca = nome;
        fachada.visible = Boolean(e.fora);
        partes.andar[2].count = e.obra ? 34 : 80;
        for (const o of partes.resto) o.visible = !e.obra;
        for (const o of partes.atico) o.visible = !e.obra && !e.titus;
        partes.inaugural.visible = Boolean(e.titus);
        interior.visible = Boolean(e.dentro);
        miolo.visible = Boolean(e.dentro) && !e.hipogeu;
        for (const o of outros) o.visible = !e.nu;
        bacia.geometry.setDrawRange(0, e.nu ? porFace[Math.floor(arcos * 0.56)] : Infinity);
        velario.visible = Boolean(e.velario && !e.titus);
        velarioInicial.visible = Boolean(e.velario && e.titus);
        sol.velario.value = Number(Boolean(e.velario));
        rebote.intensity = luzRebatida();
        gente.grupo.visible = Boolean(e.gente);
        passantes.visible = Boolean(e.gente || e.passantes);
        casas.visible = Boolean(e.casas);
        meta.visible = Boolean(e.meta);
        rua.visible = !e.hoje && !e.forum;
        praca.visible = !e.forum;
        roma.visible = true;
        hoje.value = e.hoje ? 1 : e.mato ? 0.45 : 0;
        for (const [k, g] of Object.entries(extra)) g.visible = Boolean(e[k]);
    }

    const estado = { epoca: null, aberto: 0, abre: false, clamor: 0.16, onda: -99, feitos: [0, 0, 0, 0] };
    epoca('inauguracao');
    estado.epoca = null;
    return {
        grupo,
        estado,
        publico: gente.total,
        materiais: { sol, uni, escuro, chamaM, madeira },
        extra,
        epoca,
        /** Devolve o anfiteatro ao dia da despedida. */
        presente() { epoca('inauguracao'); estado.epoca = null; },
        /** Altura do piso: areia, lajes e praça são planas. */
        chao: () => 0.02,
        /** Quadrante da arquibancada que fica na direção r: 0 norte, 1 leste, 2 sul, 3 oeste. */
        quadrante: r => ((Math.round(r / (Math.PI / 2)) % 4) + 4) % 4,
        rumoDo: q => [0, Math.PI / 2, Math.PI, -Math.PI / 2][q],
        /** Faz a onda correr a arquibancada a partir do ângulo t. */
        onda(t) { estado.onda = 0; estado.ondaDe = t; },
        abre() { estado.abre = true; },
        registraPegada(x, z, rumo, forca) { pegadas.marca(x, z - CENTRO_Z, rumo, forca); },
        reinicia() {
            Object.assign(estado, { aberto: 0, abre: false, clamor: 0.16, onda: -99, feitos: [0, 0, 0, 0] });
            uni.uChamou.value.set(-99, -99, -99, -99);
            uni.uOnda.value = -99;
            uni.uGeral.value = estado.clamor;
            saida.abre(0);
            pegadas.limpa();
        },
        /** Mantém Aulo na areia, no túnel ou na praça. Devolve [x, z] do mundo. */
        limita(x, zm) {
            let z = zm - CENTRO_Z;
            const passagem = estado.aberto > 0.6 && Math.abs(x) < VAO - 0.45;
            if (z < AZ - 1.2 || !passagem && z < AZ) {
                const e = Math.hypot(x / (AX - 0.75), z / (AZ - 1.5));
                if (e > 1 && !(passagem && z > 0)) { x /= e; z /= e; }
            } else if (z < FIM_TUNEL + 1.2) x = clamp(x, -(VAO - 0.5), VAO - 0.5);
            else {
                x = clamp(x, -24, 24);
                const e = Math.hypot(x / (AX + FORA + 1.6), z / (AZ + FORA + 1.2));
                if (e < 1 && Math.abs(x) > VAO - 0.5) z /= e;
            }
            return [x, z + CENTRO_Z];
        },
        /** A câmera não atravessa o pódio nem a abóbada. */
        camera(pos, aulo) {
            const z = pos.z - CENTRO_Z;
            const za = aulo.z - CENTRO_Z;
            if (za > AZ - 2 && za < FIM_TUNEL + 5 && z > AZ - 2 && z < FIM_TUNEL) {
                pos.x = clamp(pos.x, -(VAO - 0.35), VAO - 0.35);
                pos.y = Math.min(pos.y, 3.3);
            } else if (za < AZ) {
                const e = Math.hypot(pos.x / (AX - 0.6), z / (AZ - 1.6));
                if (e > 1) { pos.x /= e; pos.z = z / e + CENTRO_Z; }
            }
        },
        /** 0 ao ar livre, 1 no meio do túnel. */
        penumbra(z) {
            const d = Math.min(z - CENTRO_Z - AZ, AZ + 50 - (z - CENTRO_Z));
            return smoothstep(0, 9, d);
        },
        atualiza(dt, cam) {
            const z = cam.z - CENTRO_Z;
            const boca = Math.min(z - AZ, FIM_TUNEL - z);
            rebote.intensity = luzRebatida() * (1 - 0.78 * smoothstep(0, 9, boca));
            const alto = cam.y > 6;
            const dentro = Math.hypot(cam.x / (AX + 46), z / (AZ + 46)) < 1;
            if (!estado.epoca) {
                const veSaida = estado.aberto > 0 && z > AZ - 12 && Math.abs(cam.x) < 12;
                fachada.visible = roma.visible = !dentro || alto || veSaida;
                passantes.visible = fachada.visible && cam.y < 29;
                casas.visible = roma.visible && (alto || z > FIM_TUNEL - 10);
                interior.visible = gente.grupo.visible = dentro || alto;
            }
            if (estado.epoca === 'auge' || estado.epoca === 'inauguracao') {
                fachada.visible = roma.visible = !dentro || alto;
                passantes.visible = !dentro && cam.y < 35;
            }
            if (gente.grupo.visible) gente.nivel(cam.x, cam.y, z);
            if (estado.epoca === 'cesar') extra.forum?.userData.nivelPublico(cam.x, cam.y, z);
            estado.aberto = estado.abre ? Math.min(1, estado.aberto + dt / 3.2) : 0;
            saida.abre(smoothstep(0, 1, estado.aberto));
            uni.uGeral.value = damp(uni.uGeral.value, estado.clamor, 1.6, dt);
            const chamado = uni.uChamou.value;
            for (let i = 0; i < 4; i++) {
                if (estado.feitos[i] && chamado.getComponent(i) < 0) chamado.setComponent(i, tempo.value);
            }
            if (estado.onda > -1) {
                estado.onda += dt * 1.5;
                if (estado.onda > TAU + 1.4) estado.onda = -99;
            }
            uni.uOnda.value = estado.onda > -1 ? THREE.MathUtils.euclideanModulo(estado.onda + estado.ondaDe, TAU) : -99;
        }
    };
}
