/**
 * Gladiador · gladiadores, árbitro e César.
 *
 * CORPO     mesma malha de Aulo, com o tronco nu (tronco.bin, MakeHuman CC0). Tanga, manica, grevas e
 *           túnicas são cascas: faces do próprio corpo, afastadas alguns milímetros pela normal.
 * PÉS       ficam plantados no mundo. Quando o corpo se afasta mais de 17 cm do lugar do pé, ele dá um
 *           passo de 0,26 s em arco e pousa adiantado pela velocidade: não há pé deslizando.
 * BRAÇOS    cada mão persegue um alvo como mola de segunda ordem,
 *             a = ω²·(alvo − p) − 2·ζ·ω·v,  ζ = 0,78
 *           golpe tem ω alto, volta à guarda tem ω baixo; o atraso entre quadril, tronco e mão vem disso.
 * GOLPE     mira a superfície do escudo ou a haste; o impacto usa a posição final das duas peças.
 * COMBATE   sorteio de trocas até um dos dois cansar. Quem perde baixa a guarda e ergue o dedo; o
 *           árbitro entra com a vara e o público decide. Ninguém morre em cena.
 *
 * Os perfis do equipamento seguem "Gladiators: Types and Training" do Metropolitan Museum of Art.
 * Os motivos pintados e a combinação de tecidos são escolhas da reconstituição.
 */
import * as THREE from 'three';
import { applyWorldUV, clamp, damp, GLSL_NOISE, lerp, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { repeteTextura, url } from './texturas.js';
import { criaPiscada, preparaPalpebras } from './rosto.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);

/* ---------------------------------------------------------------- corpo */

async function leTronco() {
    const resposta = await fetch(url('tronco.bin'));
    if (!resposta.ok) throw new Error(`Modelo do elenco indisponível (${resposta.status})`);
    const b = await resposta.arrayBuffer();
    const [n, ni] = new Uint32Array(b, 0, 2);
    const c = new Float32Array(b, 8, 6);
    let o = 32;
    const q = new Uint16Array(b, o, n * 3); o += n * 6;
    const u = new Uint16Array(b, o, n * 2); o += n * 4;
    const idx = new Uint16Array(b.slice(o, o + ni * 2)); o += ni * 2;
    const nn = new Int8Array(b, o, n * 3); o += n * 3;
    const j = new Uint8Array(b, o, n * 4); o += n * 4;
    const w = new Uint8Array(b, o, n * 4);
    const g = new THREE.BufferGeometry();
    const pos = Float32Array.from(q, (v, i) => c[i % 3] + v / 65535 * (c[3 + i % 3] - c[i % 3]));
    const at = new THREE.BufferAttribute(pos, 3);
    g.setAttribute('position', at);
    g.setAttribute('aRepouso', at);
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nn, v => v / 127), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(u, v => v / 65535), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(j), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(w, v => v / 255), 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
}

const CHAVES = ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight', 'aRepouso'];

/** Pele + tronco numa malha só. */
function inteira(pele, tronco) {
    const g = mergeGeometries([pele, tronco].map(o => {
        const c = new THREE.BufferGeometry();
        for (const k of CHAVES) {
            const a = o.attributes[k];
            const T = k === 'skinIndex' ? Uint8Array : Float32Array;
            const d = new T(a.count * a.itemSize);
            for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) d[i * a.itemSize + j] = a.getComponent(i, j);
            c.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize));
        }
        c.setIndex([...o.index.array]);
        return c;
    }));
    // a oclusão assada contava com a armadura: longe do rosto ela sai
    const c = g.attributes.color;
    const p = g.attributes.position;
    for (let i = 0; i < c.count; i++) c.setW(i, lerp(1, c.getW(i), smoothstep(1.50, 1.60, p.getY(i))));
    return g;
}

/**
 * Faces do corpo em que `dentro(x, y, z)` é positivo, afastadas `folga(x, y, z)` metros da pele.
 * O valor vai para o shader, que descarta o que é negativo: a borda sai lisa, não serrilhada na malha.
 */
function casca(corpo, dentro, folga, faixa) {
    const { position: p, normal: n, skinIndex: si, skinWeight: sw } = corpo.attributes;
    const idx = corpo.index.array;
    const mapa = new Map();
    const pos = [];
    const nor = [];
    const fx = [];
    const J = [];
    const W = [];
    const I = [];
    const D = [];
    const v = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) v[i] = Number(dentro(p.getX(i), p.getY(i), p.getZ(i)));
    const vert = i => {
        if (mapa.has(i)) return mapa.get(i);
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const f = folga(x, y, z);
        const k = pos.length / 3;
        pos.push(x + n.getX(i) * f, y + n.getY(i) * f, z + n.getZ(i) * f);
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        fx.push(...(faixa ? faixa(x, y, z) : [Math.atan2(x, z), y]));
        for (let q = 0; q < 4; q++) { J.push(si.getComponent(i, q)); W.push(sw.getComponent(i, q)); }
        D.push(v[i]);
        mapa.set(i, k);
        return k;
    };
    for (let i = 0; i < idx.length; i += 3) {
        const t = [idx[i], idx[i + 1], idx[i + 2]];
        if (t.some(k => v[k] > 0)) I.push(...t.map(vert));
    }
    return pele(pos, nor, fx, J, W, I, D);
}

function pele(pos, nor, fx, J, W, I, D = null) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(fx, 2));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(J, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4));
    g.setIndex(I);
    if (!nor) g.computeVertexNormals();
    if (D) g.setAttribute('aCorte', new THREE.Float32BufferAttribute(D, 1));
    return g;
}

/** Saia pregueada presa ao quadril; a barra acompanha as coxas. `corta(ang)` encurta a frente ou o lado. */
function saia(id, { cima = 1.04, baixo = 0.62, r0 = 0.165, r1 = 0.25, pregas = 19, fundo = 0.018, canela = false }) {
    const N = 96;
    const L = 12;
    const pos = [];
    const uv = [];
    const J = [];
    const W = [];
    const I = [];
    for (let j = 0; j <= L; j++) for (let i = 0; i <= N; i++) {
        const v = j / L;
        const a = i / N * TAU;
        const y = lerp(cima, baixo, v);
        const abre = Math.sin(a * pregas + 1.3 * Math.sin(a * 3) + v * 0.6) * fundo * smoothstep(0, 0.5, v);
        const r = lerp(r0, r1, v ** 0.75) + abre;
        const x = Math.sin(a) * r * 1.06;
        const z = Math.cos(a) * r * 0.86;
        pos.push(x, y + 0.006 * Math.sin(a * 7), z);
        uv.push(a, y);
        const e = smoothstep(-0.09, 0.09, x);
        const coxa = smoothstep(0, 0.55, v) * 0.82;
        const perna = canela ? smoothstep(0.58, 1, v) * 0.7 : 0;
        const w = [1 - coxa, coxa * (1 - perna)];
        // quatro influências: quadril, coxa do lado, a outra coxa e a canela
        J.push(id.Hips, x > 0 ? id.LeftUpLeg : id.RightUpLeg, x > 0 ? id.RightUpLeg : id.LeftUpLeg, x > 0 ? id.LeftLeg : id.RightLeg);
        const lado = Math.max(e, 1 - e);
        W.push(w[0], w[1] * lado, w[1] * (1 - lado), coxa * perna);
    }
    for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i;
        I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
    }
    return pele(pos, null, uv, J, W, I);
}

/* ---------------------------------------------------------------- materiais */

/** Pano, couro e metal com trama, dobra e desgaste calculados no shader. `faixa` recebe GLSL sobre vUv. */
function pano(cor, { asp = 0.95, trama = 1, metal = 0, faixa = '', chave = 'pano', env = 0.7 } = {}) {
    const m = new THREE.MeshStandardMaterial({ color: cor, roughness: asp, metalness: metal, side: THREE.DoubleSide, envMapIntensity: metal ? 1.1 : env });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCorte;\nvarying float vCorte;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCorte = aCorte;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying float vCorte;\n${GLSL_NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                if (vCorte < 0.0) discard;
                float mg = gfxFbm(vUv * vec2(3.0, 9.0));
                vec2 escala = vec2(900.0, 2600.0);
                vec2 fibra = vUv * escala;
                vec2 filtro = vec2(1.0) - smoothstep(vec2(0.75), vec2(3.5), fwidth(fibra));
                float fio = 0.5 + 0.38 * sin(fibra.x) * sin(fibra.y) * filtro.x * filtro.y;
                float perto = 1.0 - smoothstep(1.7, 5.2, length(vViewPosition));
                diffuseColor.rgb *= (0.87 + 0.25 * mg) * mix(1.0, 0.87 + 0.25 * fio, ${trama.toFixed(2)} * perto);
                ${faixa}
                ${metal ? `
                    float ferrugem = gfxFbm(vUv * vec2(13.0, 9.0) + 4.0);
                    float oxido = smoothstep(0.26, 0.57, ferrugem) * (0.78 - 0.39 * mg);
                    vec2 marcas = vec2(vUv.x * 320.0 + vUv.y * 47.0, vUv.y * 12.0);
                    float risco = (1.0 - smoothstep(0.13, 0.84, gfxNoise(marcas)));
                    float brilho = risco * risco * perto * (1.0 - smoothstep(0.4, 1.4, fwidth(marcas.x)));
                    diffuseColor.rgb *= (1.05 - 0.49 * oxido) * (1.0 + 0.31 * brilho);` : ''}`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                ${metal ? 'roughnessFactor = clamp(roughnessFactor + 0.42 * oxido - 0.16 * brilho, 0.25, 0.81);' : ''}`)
            .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
                ${metal ? 'metalnessFactor *= 1.0 - 0.67 * oxido;' : ''}`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                ${trama > 0 && metal === 0 ? `
                    float cruzamento = sin(fibra.x) * sin(fibra.y);
                    vec2 relevoLinho = vec2(dFdx(cruzamento), dFdy(cruzamento)) * filtro.x * filtro.y;
                    normal = normalize(normal - vec3(relevoLinho, 0.0) * (0.027 * perto * ${trama.toFixed(2)}));` : ''}`);
    };
    m.customProgramCacheKey = () => `cassia-luta-${chave}-${metal}`;
    return m;
}

const BRONZE = () => pano(0xb68a53, { asp: 0.41, metal: 0.89, trama: 0, chave: 'bronze', faixa: `
    float uso = gfxFbm(vUv * vec2(12.0, 8.0));
    float martelo = gfxNoise(vUv * vec2(112.0, 160.0));
    diffuseColor.rgb *= mix(0.62, 1.10, smoothstep(0.22, 0.72, uso)) * (0.94 + 0.09 * martelo);` });
const PRATA = () => pano(0xc9c6bd, { asp: 0.37, metal: 0.9, trama: 0, chave: 'prata', faixa: 'diffuseColor.rgb *= mix(0.62, 1.05, smoothstep(0.25, 0.7, gfxFbm(vUv * vec2(9.0, 6.0) + 3.0)));' });
const FERRO = () => pano(0x9b9e9d, { asp: 0.37, metal: 0.90, trama: 0, chave: 'ferro', faixa: 'diffuseColor.rgb *= mix(0.67, 1.13, gfxFbm(vUv * vec2(13.0, 9.0)));' });

/** Pintura interpretativa sobre a cobertura de fibra do escudo. */
function pintaEscudo(fundo, tinta, estilo) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 576;
    const x = c.getContext('2d');
    x.fillStyle = fundo;
    x.fillRect(0, 0, 384, 576);
    const r = seeded(estilo + 3);
    x.strokeStyle = x.fillStyle = tinta;
    x.globalAlpha = 0.68;
    x.lineWidth = 7;
    x.strokeRect(26, 26, 332, 524);
    x.lineWidth = 3;
    x.strokeRect(38, 38, 308, 500);
    x.save();
    x.translate(192, 288);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        x.save();
        x.scale(sx, sy);
        if (estilo === 0) {
            // ramos simples, sem insígnia de legião
            x.lineWidth = 4;
            x.beginPath(); x.moveTo(27, 58); x.quadraticCurveTo(57, 104, 109, 162); x.stroke();
            for (let i = 0; i < 5; i++) {
                const px = 32 + i * 14;
                const py = 70 + i * 18;
                x.beginPath(); x.ellipse(px - 7, py + 7, 13, 4, 0.18, 0, TAU); x.fill();
                x.beginPath(); x.ellipse(px + 8, py - 3, 12, 4, 1.03, 0, TAU); x.fill();
            }
        } else {
            // ramo de louro
            x.lineWidth = 5;
            x.beginPath(); x.moveTo(0, 222); x.bezierCurveTo(92, 205, 132, 120, 118, 20); x.stroke();
            for (let i = 0; i < 9; i++) { const t = i / 9; const px = lerp(18, 122, Math.sin(t * 1.5)); const py = lerp(216, 24, t); for (const l of [-1, 1]) { x.beginPath(); x.ellipse(px + l * 13, py - 6, 15, 6, -0.9 + l * 0.6 - t, 0, TAU); x.fill(); } }
        }
        x.restore();
    }
    x.restore();
    x.globalAlpha = 1;
    // fibras, riscos curtos e pigmento gasto nas bordas
    for (let i = 0; i < 100; i++) {
        x.strokeStyle = r() < 0.5 ? 'rgba(20,12,6,.20)' : 'rgba(214,186,140,.24)';
        x.lineWidth = 0.7 + r() * 1.5;
        const px = r() * 384;
        const py = r() * 576;
        const a = r() * TAU;
        const l = 4 + r() * 34;
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
    for (let i = 0; i < 360; i++) {
        const s = i % 4;
        const t = 28 * r() ** 1.8;
        const px = s === 0 ? t : s === 1 ? 384 - t : r() * 384;
        const py = s === 2 ? t : s === 3 ? 576 - t : r() * 576;
        x.fillStyle = `rgba(186,155,111,${r() * 0.28})`;
        x.fillRect(px, py, 0.6 + r() * 3, 0.6 + r() * 3);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}

/* ---------------------------------------------------------------- armas */

const geo = l => mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));
const peca = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

/** Seção em losango ao longo de +y: linha central (x), meia-largura e espessura por estação. */
function lamina(est) {
    const pos = [];
    const I = [];
    est.forEach(([y, x, l, e]) => pos.push(x - l, y, 0, x, y, e, x + l, y, 0, x, y, -e));
    for (let k = 0; k < est.length - 1; k++) for (let i = 0; i < 4; i++) {
        const a = k * 4 + i;
        const b = k * 4 + (i + 1) % 4;
        I.push(a, b, a + 4, b, b + 4, a + 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(I);
    const f = g.toNonIndexed();
    f.computeVertexNormals();
    f.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(f.attributes.position.count * 2), 2));
    applyWorldUV(f, 0.3);
    return f;
}

function espada(curva) {
    const g = new THREE.Group();
    const e = curva
        ? [[0.05, 0, 0.022, 0.004], [0.16, 0.004, 0.021, 0.004], [0.27, 0.0, 0.021, 0.004], [0.35, -0.035, 0.020, 0.0035], [0.42, -0.095, 0.014, 0.003], [0.47, -0.155, 0.001, 0.001]]
        : [[0.05, 0, 0.027, 0.005], [0.14, 0, 0.023, 0.005], [0.30, 0, 0.025, 0.005], [0.42, 0, 0.024, 0.0045], [0.53, 0, 0.001, 0.001]];
    const fio = lamina(e);
    g.add(peca(fio, FERRO()));
    const cabo = pano(0x8d6a43, { asp: 0.6, trama: 0, chave: 'osso' });
    g.add(peca(geo([new THREE.CylinderGeometry(0.015, 0.017, 0.10, 10), new THREE.SphereGeometry(0.027, 12, 8).translate(0, -0.068, 0), new THREE.CylinderGeometry(0.036, 0.030, 0.022, 14).scale(1, 1, 0.7).translate(0, 0.055, 0)]), cabo));
    g.userData.ponta = V3(e.at(-1)[1], e.at(-1)[0], 0);
    return g;
}

function tridente() {
    const g = new THREE.Group();
    g.add(peca(new THREE.CylinderGeometry(0.014, 0.017, 1.75, 8).translate(0, 0.18, 0), pano(0x6b4a2c, { asp: 0.7, chave: 'osso', trama: 0 })));
    const p = [new THREE.CylinderGeometry(0.021, 0.021, 0.14, 8).translate(0, 1.02, 0), new THREE.TorusGeometry(0.085, 0.010, 6, 16, Math.PI).rotateZ(Math.PI).translate(0, 1.19, 0)];
    for (const x of [-0.085, 0, 0.085]) p.push(new THREE.CylinderGeometry(0.008, 0.011, 0.17, 6).translate(x, x ? 1.26 : 1.21, 0), new THREE.ConeGeometry(0.018, 0.075, 4).translate(x, x ? 1.375 : 1.36, 0));
    g.add(peca(geo(p), FERRO()));
    g.userData.ponta = V3(0, 1.3975, 0);
    return g;
}

function bainhaRetiario() {
    const g = new THREE.Group();
    const couro = new THREE.MeshStandardMaterial({ color: 0x4f3523, roughness: 0.83 });
    const cabo = new THREE.MeshStandardMaterial({ color: 0xb49c74, roughness: 0.71 });
    const corpo = new THREE.BoxGeometry(0.040, 0.21, 0.029, 1, 4, 1).translate(0, -0.075, 0);
    const p = corpo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - 0.55 * smoothstep(-0.07, -0.18, p.getY(i))));
    corpo.computeVertexNormals();
    g.add(
        peca(corpo, couro),
        peca(new THREE.CylinderGeometry(0.012, 0.014, 0.061, 8).translate(0, 0.066, 0), cabo),
        peca(new THREE.BoxGeometry(0.048, 0.012, 0.030).translate(0, 0.035, 0), cabo)
    );
    g.position.set(-0.188, 1.025, 0.056);
    g.rotation.z = 0.29;
    return g;
}

function vara() {
    const g = new THREE.Group();
    g.add(peca(new THREE.CylinderGeometry(0.011, 0.014, 1.75, 8).translate(0, 0.25, 0), pano(0x7a5a35, { asp: 0.75, chave: 'osso', trama: 0 })));
    return g;
}

/** Placa curva de cilindro com espessura, face para +z. */
function placa(w, h, raio, esp, arred = 0) {
    const g = new THREE.BoxGeometry(w, h, esp, 14, 12, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        let x = p.getX(i);
        const y = p.getY(i);
        // cantos arredondados
        x *= 1 - arred * Math.max(0, Math.abs(y) / (h / 2) - 0.8) * 0.9;
        const a = x / raio;
        const r = raio + p.getZ(i);
        p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r - raio);
    }
    g.computeVertexNormals();
    return g;
}

function escudo({ w = 0.66, h = 1.02, raio = 0.42, fundo = '#7d1f17', tinta = '#d9a441', estilo = 0, metal = BRONZE }) {
    const g = new THREE.Group();
    const face = new THREE.MeshStandardMaterial({ map: pintaEscudo(fundo, tinta, estilo), roughness: 0.81 });
    const verso = pano(0x795739, { asp: 0.86, chave: 'veioEscudo', trama: 0, faixa: `
        float veio = gfxFbm(vUv * vec2(96.0, 3.0));
        float junta = smoothstep(0.0, 0.05, abs(fract(vUv.x * 5.0) - 0.5));
        diffuseColor.rgb *= mix(0.65, 1.08, veio) * mix(0.76, 1.0, junta);` });
    const lados = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.8 });
    const o = new THREE.Mesh(placa(w, h, raio, 0.014, 0.12), [lados, lados, lados, lados, face, verso]);
    o.castShadow = o.receiveShadow = true;
    const borda = [placa(w + 0.02, 0.022, raio, 0.024).translate(0, h / 2, 0), placa(w + 0.02, 0.022, raio, 0.024).translate(0, -h / 2, 0)];
    const a = w / 2 / raio;
    for (const l of [-1, 1]) borda.push(new THREE.BoxGeometry(0.022, h, 0.024).rotateY(l * a).translate(Math.sin(a) * raio * l, 0, Math.cos(a) * raio - raio));
    const umbo = new THREE.SphereGeometry(0.092, 20, 10, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, h > 0.7 ? 1.25 : 1, 0.75).translate(0, 0, 0.006);
    const guarnicao = [umbo, new THREE.TorusGeometry(0.10, 0.006, 6, 24).scale(1, h > 0.7 ? 1.25 : 1, 1).translate(0, 0, 0.008)];
    for (let i = 0; i < 6; i++) {
        const q = i / 6 * TAU;
        guarnicao.push(new THREE.SphereGeometry(0.006, 6, 4).translate(Math.cos(q) * 0.112, Math.sin(q) * 0.112 * (h > 0.7 ? 1.25 : 1), 0.009));
    }
    const pega = [new THREE.CylinderGeometry(0.017, 0.017, 0.17, 9).rotateZ(Math.PI / 2).translate(0, 0, -0.074)];
    for (const l of [-1, 1]) pega.push(new THREE.BoxGeometry(0.021, 0.048, 0.062).translate(l * 0.095, 0, -0.046));
    const couro = new THREE.MeshStandardMaterial({ color: 0x705739, roughness: 0.9 });
    g.add(o, peca(geo(borda), couro), peca(geo(guarnicao), metal()), peca(geo(pega), verso));
    g.userData.placa = { w, h, raio };
    return g;
}

/* ---- elmos: origem no centro da cabeça, face para +z */

function grade() {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 96;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#000';
    for (const olho of [63, 129]) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if (Math.hypot(i, j) > 2.28) continue;
        x.beginPath();
        x.arc(olho + i * 9, 52 + j * 13, 3.9, 0, TAU);
        x.fill();
    }
    return new THREE.CanvasTexture(c);
}

function crista(pontos, esp, m) {
    const f = new THREE.Shape(pontos.map(([x, y]) => new THREE.Vector2(x, y)));
    return peca(new THREE.ExtrudeGeometry(f, { depth: esp, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1, steps: 1, curveSegments: 8 }).translate(0, 0, -esp / 2).rotateY(-Math.PI / 2), m);
}

function elmo(tipo, metal) {
    const g = new THREE.Group();
    const m = metal();
    if (tipo === 'secutor') {
        // Perfil arredondado e dois orifícios na própria chapa, sem discos à frente.
        const rosto = new THREE.SphereGeometry(0.139, 36, 26, 0, TAU, 0, Math.PI * 0.82).scale(0.91, 1.18, 1.095).translate(0, -0.006, 0.002);
        const mascara = m.clone();
        mascara.defines = { ...m.defines };
        mascara.onBeforeCompile = s => {
            m.onBeforeCompile(s);
            s.vertexShader = s.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vElmo;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvElmo = position;');
            s.fragmentShader = s.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vElmo;')
                .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
                    vec2 olho = vec2(abs(vElmo.x) - 0.041, vElmo.y - 0.018);
                    if (vElmo.z > 0.070 && dot(olho, olho) < 0.000192) discard;`);
        };
        mascara.customProgramCacheKey = () => `${m.customProgramCacheKey()}-aberturas`;
        g.add(peca(rosto, mascara));
        g.add(crista([[-0.141, 0.010], [-0.118, 0.095], [-0.064, 0.152], [0.013, 0.173], [0.086, 0.144], [0.126, 0.085], [0.141, 0.020], [0.113, 0.076], [0.075, 0.125], [0.006, 0.155], [-0.055, 0.138], [-0.102, 0.087]], 0.011, m));
        return g;
    }
    const cupula = new THREE.SphereGeometry(0.128, 28, 14, 0, TAU, 0, Math.PI * 0.56).scale(0.90, 1.06, 1.10).translate(0, 0.022, -0.004);
    const nuca = new THREE.CylinderGeometry(0.122, 0.135, 0.15, 24, 1, true, Math.PI * 0.42, Math.PI * 1.16).scale(0.92, 1, 1.10).translate(0, -0.075, -0.004);
    g.add(peca(geo([cupula, nuca]), m));
    // aba larga, mais baixa atrás
    const aba = new THREE.RingGeometry(0.118, 0.205, 40, 3).rotateX(-Math.PI / 2);
    const p = aba.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const r = Math.hypot(x, z);
        const fora = (r - 0.118) / 0.087;
        p.setXYZ(i, x * 0.94, 0.030 - 0.022 * fora * fora - 0.018 * Math.max(0, -z / r) * fora + 0.012 * Math.max(0, z / r) * fora, z * 1.08);
    }
    aba.computeVertexNormals();
    g.add(peca(aba, m));
    const viseira = m.clone();
    viseira.defines = { ...m.defines };
    viseira.onBeforeCompile = m.onBeforeCompile;
    viseira.customProgramCacheKey = () => `${m.customProgramCacheKey()}-viseira`;
    viseira.alphaMap = grade();
    viseira.alphaTest = 0.5;
    const vis = new THREE.CylinderGeometry(0.121, 0.113, 0.088, 28, 1, true, -Math.PI * 0.44, Math.PI * 0.88).scale(0.95, 1, 1.12).translate(0, -0.016, 0.004);
    const queixo = new THREE.CylinderGeometry(0.114, 0.082, 0.085, 28, 1, true, -Math.PI * 0.5, Math.PI).scale(0.96, 1, 1.13).translate(0, -0.102, 0.004);
    g.add(peca(vis, viseira), peca(queixo, m), peca(new THREE.BoxGeometry(0.012, 0.09, 0.008).translate(0, -0.016, 0.139), m));
    if (tipo === 'murmilo') {
        // crista angulosa de peixe, com penacho
        g.add(crista([[-0.15, 0.03], [-0.17, 0.17], [-0.12, 0.215], [0.13, 0.215], [0.165, 0.165], [0.125, 0.06], [0.08, 0.12], [-0.08, 0.13]], 0.016, m));
        const crina = [];
        for (let i = 0; i < 46; i++) { const t = i / 45; crina.push(new THREE.ConeGeometry(0.009, 0.085 + 0.02 * Math.sin(i * 7.7), 4).rotateX(-0.25 - t * 0.5 + 0.1 * Math.sin(i * 3.1)).translate(0.006 * Math.sin(i * 12.9), 0.255 - 0.02 * t * t, lerp(0.13, -0.15, t))); }
        g.add(peca(geo(crina), pano(0x7d1712, { asp: 1, chave: 'crina', trama: 0 })));
    } else {
        // crista alta que termina em cabeça de grifo
        g.add(crista([[-0.14, 0.05], [-0.13, 0.15], [-0.04, 0.215], [0.06, 0.225], [0.12, 0.262], [0.165, 0.255], [0.205, 0.215], [0.185, 0.205], [0.160, 0.212], [0.150, 0.165], [0.11, 0.09], [0.05, 0.13], [-0.05, 0.13], [-0.11, 0.07]], 0.018, m));
        for (const l of [-1, 1]) {
            const pl = [];
            for (let i = 0; i < 9; i++) pl.push(new THREE.ConeGeometry(0.016, 0.16, 5).scale(1, 1, 0.35).rotateX(-0.55 + i * 0.07).translate(l * 0.112, 0.19 + i * 0.006, -0.01 - i * 0.012));
            g.add(peca(geo(pl), pano(0xd8cbb2, { asp: 1, chave: 'crina', trama: 0 })));
        }
    }
    return g;
}

/* ---------------------------------------------------------------- posturas */

/**
 * Tudo no referencial do corpo: [esquerda, alto, frente] em metros.
 * me, md mãos · le, ld direção do que a mão segura · giro do tronco (rad, + vira à esquerda) · incl inclinação
 * pe, pd lugar dos pés [esquerda, frente, abertura]
 */
const GUARDAS = {
    escudo: { bacia: -0.115, giro: -0.52, incl: 0.20, me: [0.10, 1.10, 0.43], md: [-0.31, 1.00, 0.06], le: [0.06, 0.02, 1], ld: [0.10, 0.20, 1], pe: [0.13, 0.27, 0.10], pd: [-0.15, -0.27, -0.75] },
    trace: { bacia: -0.15, giro: -0.42, incl: 0.24, me: [0.16, 1.20, 0.46], md: [-0.34, 1.16, 0.08], le: [0.10, 0.12, 1], ld: [0.25, 0.75, 0.6], pe: [0.15, 0.27, 0.12], pd: [-0.17, -0.26, -0.75] },
    tridente: { bacia: -0.13, giro: -0.62, incl: 0.20, me: [0.10, 1.04, 0.44], md: [-0.26, 0.99, -0.14], le: [0.02, 0.05, 1], ld: [0.02, 0.05, 1], pe: [0.14, 0.32, 0.05], pd: [-0.16, -0.30, -0.85] },
    arbitro: { bacia: -0.02, giro: 0, incl: 0.03, me: [0.27, 0.93, 0.10], md: [-0.34, 1.02, 0.20], le: [0, -1, 0.2], ld: [0.05, 1, 0.12], pe: [0.11, 0.05, 0.15], pd: [-0.11, -0.05, -0.2] },
    cesar: { bacia: -0.01, giro: 0, incl: 0, me: [0.17, 1.10, 0.27], md: [-0.29, 0.92, 0.10], le: [0, 0, 1], ld: [0, -1, 0.2], pe: [0.10, 0.07, 0.15], pd: [-0.10, -0.06, -0.25] }
};
const VETORES = ['me', 'md', 'le', 'ld'];

/** Cada golpe é uma lista de [instante, ω, mudanças sobre a guarda]. `mira` leva a lâmina ao escudo do outro. */
const GOLPES = {
    estocada: { dur: 1.05, bate: 0.42, q: [[0, 13, { md: [-0.38, 1.03, -0.16], giro: -0.80, recua: 0.05 }], [0.26, 30, { mira: [0.04, 1.10], giro: 0.28, incl: 0.34, avanca: 0.34 }], [0.55, 9, {}]] },
    alto: { dur: 1.25, bate: 0.52, q: [[0, 11, { md: [-0.30, 1.66, -0.10], ld: [0.0, 0.55, -0.85], giro: -0.72, incl: 0.05 }], [0.36, 27, { mira: [-0.02, 1.42], ldMira: [0.1, -0.45, 1], giro: 0.30, incl: 0.36, avanca: 0.30 }], [0.68, 8.5, {}]] },
    baixo: { dur: 1.1, bate: 0.46, q: [[0, 12, { md: [-0.46, 0.92, -0.10], ld: [-0.7, 0.1, 0.7], giro: -0.85, bacia: -0.22 }], [0.30, 27, { mira: [0.08, 0.84], giro: 0.35, incl: 0.40, bacia: -0.24, avanca: 0.32 }], [0.62, 9, {}]] },
    empurra: { dur: 1.0, bate: 0.36, q: [[0, 13, { me: [0.12, 1.12, 0.30], giro: -0.35, bacia: -0.17, incl: 0.10 }], [0.22, 26, { me: [0.02, 1.14, 0.60], giro: -0.62, incl: 0.40, avanca: 0.46 }], [0.50, 9, {}]] },
    fisga: { dur: 1.15, bate: 0.44, q: [[0, 13, { me: [0.13, 1.08, 0.24], md: [-0.28, 1.06, -0.36], giro: -0.78 }], [0.28, 29, { mira: [0.02, 1.12], giro: -0.30, incl: 0.36, avanca: 0.40 }], [0.58, 9, {}]] },
    rasteira: { dur: 1.2, bate: 0.48, q: [[0, 12, { me: [0.16, 0.92, 0.30], md: [-0.30, 1.10, -0.28], bacia: -0.2, giro: -0.8 }], [0.32, 26, { mira: [0.10, 0.62], giro: -0.25, incl: 0.44, bacia: -0.25, avanca: 0.36 }], [0.64, 9, {}]] }
};
const DEFESAS = {
    1.42: { me: [0.06, 1.38, 0.42], le: [0, 0.40, 1], incl: 0.06, bacia: -0.19 },
    1.10: { me: [0.07, 1.14, 0.40], incl: 0.12, bacia: -0.17 },
    1.12: { me: [0.05, 1.12, 0.40], incl: 0.10, bacia: -0.18 },
    0.84: { me: [0.10, 0.90, 0.42], bacia: -0.23 },
    0.62: { me: [0.10, 0.80, 0.42], bacia: -0.26 }
};

/* ---------------------------------------------------------------- lutador */

const _a = V3();
const _b = V3();
const _c = V3();
const _d = V3();
const _e = V3();
const _f = V3();
const _p = V3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _s = new THREE.Quaternion();
const _qIK = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/** Profundidade da face e do umbo no sistema local do escudo. */
function faceEscudo(x, y, { h, raio }) {
    const curva = Math.sqrt(Math.max(0, raio * raio - x * x)) - raio + 0.007;
    const radial = Math.hypot(x, y / (h > 0.7 ? 1.25 : 1));
    return radial < 0.092 ? Math.max(curva, 0.006 + 0.75 * Math.sqrt(0.092 * 0.092 - radial * radial)) : curva;
}

class Lutador {
    constructor(molde, malhas, { guarda, altura = 1, objetos = {}, materiais, roupas = [], alcance = 0.5 }) {
        this.grupo = new THREE.Group();
        this.base = new THREE.Group();
        this.grupo.add(this.base);
        this.corpo = new THREE.Group();
        this.corpo.scale.setScalar(altura);
        this.base.add(this.corpo);
        const raiz = new THREE.Group();
        molde.raiz.decompose(raiz.position, raiz.quaternion, raiz.scale);
        this.corpo.add(raiz);
        this.lista = molde.ossos.map(o => {
            const b = new THREE.Bone();
            b.name = o.nome;
            b.position.copy(o.pos);
            b.quaternion.copy(o.quat);
            b.scale.copy(o.esc);
            return b;
        });
        molde.ossos.forEach((o, i) => (o.pai < 0 ? raiz : this.lista[o.pai]).add(this.lista[i]));
        this.rep = molde.ossos;
        this.o = Object.fromEntries(this.lista.map(b => [b.name, b]));
        const esc = this.corpo.scale.x;
        this.corpo.scale.setScalar(1);
        this.grupo.updateMatrixWorld(true);
        this.esqueleto = new THREE.Skeleton(this.lista);
        this.medidas();
        this.corpo.scale.setScalar(esc);
        const palpebras = [];
        for (const [g, m] of malhas.concat(roupas)) {
            const o = new THREE.SkinnedMesh(g, m);
            o.bind(this.esqueleto, new THREE.Matrix4());
            o.castShadow = o.receiveShadow = !m.userData.semSombra;
            o.frustumCulled = false;
            if (g.morphAttributes.position) palpebras.push(o);
            this.corpo.add(o);
        }
        this.materiais = materiais;
        this.g = GUARDAS[guarda];
        this.dois = guarda === 'tridente';
        this.altura = altura;
        this.alcance = alcance;
        this.nada = objetos;
        for (const o of [objetos.arma, objetos.escudo]) if (o) this.grupo.add(o);
        if (objetos.bainha) {
            objetos.bainha.applyMatrix4(this.repouso.Hips.clone().invert());
            this.o.Hips.add(objetos.bainha);
        }
        const cab = objetos.elmo || objetos.coroa;
        if (cab) {
            // o adereço acompanha o osso da cabeça a partir da pose de repouso
            this.cabMat = this.repouso.Head.clone().invert();
            const h = new THREE.Group();
            this.cabMat.decompose(h.position, h.quaternion, h.scale);
            cab.position.copy(this.centroCab);
            h.add(cab);
            this.o.Head.add(h);
        }
        this.x = this.y = this.z = this.r = 0;
        this.vx = this.vz = 0;
        this.alvo = V3();
        this.olha = null;
        this.giroOlhar = 0;
        this.canal = {};
        for (const k of VETORES) this.canal[k] = { p: V3(...this.g[k]), v: V3(), w: 9 };
        for (const k of ['bacia', 'giro', 'incl', 'avanca']) this.canal[k] = { p: this.g[k] || 0, v: 0, w: 7 };
        this.pose = {};
        this.acao = null;
        this.cansado = 0;
        this.t = Math.random() * 10;
        this.pisca = criaPiscada(palpebras, this.t);
        this.carga = 0;
        this.choque = V3();
        this.pes = { Left: { p: V3(), de: V3(), t: 1, s: 1 }, Right: { p: V3(), de: V3(), t: 1, s: -1 } };
        this.mundo = { me: V3(), md: V3(), escudo: V3(), ponta: V3() };
        this.joelho = 0;
    }

    medidas() {
        const alt = n => this.o[n].getWorldPosition(V3());
        this.repouso = Object.fromEntries(this.lista.map(b => [b.name, b.matrixWorld.clone()]));
        this.tornozelo = alt('LeftFoot').y;
        this.pePl = {};
        for (const n of ['Left', 'Right']) {
            const b = alt(`${n}ToeBase`).sub(alt(`${n}Foot`));
            this.pePl[n] = this.o[`${n}Foot`].getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(b.x, b.z)));
        }
        this.centroCab = alt('Head').add(V3(0, 0.075, 0.035));
    }

    poe(x, z, r) {
        Object.assign(this, { x, z, r, rumo: r, vx: 0, vz: 0, acao: null, pose: {}, solta: 0, joelho: 0, cansado: 0, largou: false, queda: null });
        this.alvo.set(x, 0, z);
        for (const k of VETORES) { this.canal[k].p.set(...this.g[k]); this.canal[k].v.set(0, 0, 0); this.canal[k].w = 9; }
        for (const k of ['bacia', 'giro', 'incl', 'avanca']) { this.canal[k].p = this.g[k] || 0; this.canal[k].v = 0; this.canal[k].w = 7; }
        this.carga = this.giroOlhar = 0;
        for (const n of ['Left', 'Right']) {
            this.casa(n, this.pes[n].p);
            this.pes[n].t = 1;
            this.pes[n].r = r;
        }
    }

    casa(n, out) {
        const c = n === 'Left' ? this.g.pe : this.g.pd;
        const s = Math.sin(this.r);
        const k = Math.cos(this.r);
        const av = this.canal.avanca.p * (n === 'Left' ? 1 : 0.25);
        const f = c[1] + av;
        return out.set(this.x + c[0] * k + f * s, 0, this.z - c[0] * s + f * k);
    }

    age(nome, contra) { this.acao = { ...GOLPES[nome], nome, t: 0, k: -1, contra, bateu: false, anterior: null }; }
    defende(alto) {
        this.pose = { ...DEFESAS[alto] };
        this.solta = 0.62;
        for (const k of ['me', 'bacia', 'incl']) this.canal[k].w = 20;
        if (this.dois) {
            // Na coreografia, a haste cruza o enquadramento à altura do encontro.
            const h = clamp(alto - 0.10, 0.88, 1.27);
            Object.assign(this.pose, { me: [0.16, h, 0.44], md: [-0.29, h - 0.19, 0.21], le: [0.73, 0.30, 0.57], ld: [0.73, 0.30, 0.57] });
            for (const k of ['md', 'le', 'ld']) this.canal[k].w = 17;
        }
    }
    postura(p, w = 6) { this.pose = p; this.solta = 0; for (const c of Object.values(this.canal)) c.w = w; }
    /** Solta a arma: ela fica deitada na areia, ao lado do joelho. */
    larga() {
        if (this.largou) return;
        this.largou = true;
        const a = this.nada.arma;
        if (!a) return;
        this.queda = {
            t: 0,
            de: a.position.clone(),
            para: V3(this.x - Math.cos(this.r) * 0.62, this.y + 0.029, this.z + Math.sin(this.r) * 0.62),
            giroDe: a.quaternion.clone(),
            giroPara: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, -this.r - 0.5, 0, 'YXZ'))
        };
    }
    recua(f) { this.canal.me.v.z -= f * 2.4; this.canal.incl.v -= f * 1.6; this.canal.giro.v += f * 2.2; }

    gira(b, eixo, ang) {
        b.parent.getWorldQuaternion(_q);
        _r.setFromAxisAngle(eixo, ang);
        b.quaternion.premultiply(_s.copy(_q).invert().multiply(_r).multiply(_q));
        b.updateMatrixWorld(true);
    }

    giraQ(b, q) {
        b.parent.getWorldQuaternion(_q);
        b.quaternion.premultiply(_s.copy(_q).invert().multiply(q).multiply(_q));
        b.updateMatrixWorld(true);
    }

    /** Dois ossos até o alvo, dobrando para o polo. */
    dobra(oa, ob, oc, alvo, polo) {
        oa.getWorldPosition(_a);
        ob.getWorldPosition(_b);
        oc.getWorldPosition(_c);
        const a = _a.distanceTo(_b);
        const b = _b.distanceTo(_c);
        _d.subVectors(alvo, _a);
        const d = clamp(_d.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995);
        _d.normalize();
        const q = (a * a + d * d - b * b) / (2 * d);
        const h = Math.sqrt(Math.max(0, a * a - q * q));
        _e.copy(polo).addScaledVector(_d, -polo.dot(_d)).normalize();
        _f.copy(_d).multiplyScalar(q).addScaledVector(_e, h).normalize();
        this.giraQ(oa, _qIK.setFromUnitVectors(_b.sub(_a).normalize(), _f));
        ob.getWorldPosition(_b);
        oc.getWorldPosition(_c);
        _e.copy(_a).addScaledVector(_d, d).sub(_b).normalize();
        this.giraQ(ob, _qIK.setFromUnitVectors(_c.sub(_b).normalize(), _e));
    }

    /** Orienta a mão: dedos em z, costas em y; depois fecha o punho. */
    punho(n, dedo, costas, fecha) {
        const s = n === 'Left' ? 1 : -1;
        const mao = this.o[`${n}Hand`];
        const base = this.o[`${n}FingerBase`];
        const polegar = this.o[`${n[0]}Thumb`];
        const orient = (z, y, q) => {
            _a.copy(z).normalize();
            _b.crossVectors(y, _a).normalize();
            _c.crossVectors(_a, _b);
            return q.setFromRotationMatrix(_m.makeBasis(_b, _c, _a));
        };
        mao.getWorldPosition(_f);
        const z = base.getWorldPosition(V3()).sub(_f);
        const y = V3().crossVectors(z, polegar.getWorldPosition(V3()).sub(_f)).multiplyScalar(-s);
        const q1 = orient(z, y, new THREE.Quaternion());
        const q2 = orient(dedo, costas, new THREE.Quaternion());
        this.giraQ(mao, q2.multiply(q1.invert()));
        if (!fecha) return;
        const eixo = V3().crossVectors(costas, dedo).normalize();
        this.gira(base, eixo, 1.25 * fecha);
        this.gira(this.o[`${n}HandFinger1`], eixo, 1.5 * fecha);
        this.gira(polegar, dedo, s * 0.7 * fecha);
        this.gira(polegar, eixo, 0.5 * fecha);
    }

    mola(dt) {
        const n = Math.max(1, Math.ceil(dt * 120));
        const h = dt / n;
        for (const [k, c] of Object.entries(this.canal)) {
            const alvo = this.pose[k] ?? this.g[k] ?? 0;
            const rigidez = c.w * c.w * h;
            const atrito = 1 - 1.56 * c.w * h;
            if (Array.isArray(alvo) || alvo.isVector3) {
                const [ax, ay, az] = alvo.isVector3 ? [alvo.x, alvo.y, alvo.z] : alvo;
                for (let i = 0; i < n; i++) {
                    c.v.x = c.v.x * atrito + (ax - c.p.x) * rigidez;
                    c.v.y = c.v.y * atrito + (ay - c.p.y) * rigidez;
                    c.v.z = c.v.z * atrito + (az - c.p.z) * rigidez;
                    c.p.addScaledVector(c.v, h);
                }
            } else {
                for (let i = 0; i < n; i++) {
                    c.v = c.v * atrito + (alvo - c.p) * rigidez;
                    c.p += c.v * h;
                }
            }
        }
    }

    /** Leva um ponto do mundo para o referencial do corpo. */
    local(p, out) {
        const dx = p.x - this.base.position.x;
        const dz = p.z - this.base.position.z;
        const s = Math.sin(this.r);
        const k = Math.cos(this.r);
        return out.set(dx * k - dz * s, p.y - this.y, dx * s + dz * k).divideScalar(this.altura);
    }

    /** Verifica o encontro das malhas após atualizar os dois lutadores. */
    contato(eventos) {
        const A = this.acao;
        if (!A || A.bateu || !A.contra || A.t < A.bate - 0.14 || A.t > A.bate + 0.14) return;
        const empurra = A.nome === 'empurra';
        const origem = empurra ? this.mundo.escudo : this.mundo.ponta;
        const ante = A.anterior;
        A.anterior = ante || V3();
        const escudo = A.contra.nada.escudo;
        const contato = this.choque;
        if (escudo) {
            const placa = escudo.userData.placa;
            const p = escudo.worldToLocal(_a.copy(origem));
            const de = ante ? escudo.worldToLocal(_b.copy(ante)) : _b.copy(p);
            const f = faceEscudo(p.x, p.y, placa);
            const delta = p.z - f;
            const antes = de.z - faceEscudo(de.x, de.y, placa);
            // A varredura da ponta evita perder o instante entre dois quadros.
            if (delta < 0 && antes > 0) p.lerp(de, -delta / (antes - delta));
            const folga = empurra ? 0.091 : 0.063;
            if (Math.abs(p.x) > Math.sin(placa.w / (2 * placa.raio)) * placa.raio + folga * 0.45 ||
                Math.abs(p.y) > placa.h / 2 + folga * 0.45 || Math.abs(p.z - faceEscudo(p.x, p.y, placa)) > folga) {
                A.anterior.copy(origem);
                return;
            }
            contato.copy(p);
            contato.z = faceEscudo(p.x, p.y, placa);
            escudo.localToWorld(contato);
        } else {
            // O reciário apara com a haste; testa a distância ao segmento que ele segura.
            const vara = A.contra.nada.arma;
            if (!vara || A.contra.largou) return;
            const p = vara.worldToLocal(_a.copy(origem));
            if (!empurra) {
                const cabo = this.dois ? this.mundo.me : this.mundo.md;
                const fio = vara.worldToLocal(_c.copy(cabo)).sub(p);
                const largura = fio.x * fio.x + fio.z * fio.z;
                if (largura > 1e-8) p.addScaledVector(fio, clamp(-(p.x * fio.x + p.z * fio.z) / largura, 0, 0.72));
            }
            const h = clamp(p.y, -0.59, 1.05);
            if (Math.hypot(p.x, p.y - h, p.z) > (empurra ? 0.12 : 0.082)) return;
            vara.localToWorld(contato.set(0, h, 0));
        }
        A.bateu = true;
        this.canal.avanca.v -= empurra ? 0.44 : 0.18;
        this.canal[this.dois ? 'me' : 'md'].v.z -= empurra ? 0.4 : 1.1;
        eventos.bate(this, A.contra, A.nome, contato);
    }

    atualiza(dt, eventos) {
        this.t += dt;
        this.pisca(dt);
        const T = this.t;
        if (this.queda) {
            const q = this.queda;
            q.t += dt;
            const v = clamp(q.t / 0.46);
            const a = this.nada.arma;
            a.position.lerpVectors(q.de, q.para, v);
            a.position.y = lerp(q.de.y, q.para.y, v * v);
            a.quaternion.slerpQuaternions(q.giroDe, q.giroPara, smoothstep(0, 1, v));
            if (v === 1) this.queda = null;
        }
        /* ação em curso */
        const A = this.acao;
        if (A) {
            A.t += dt;
            while (A.k < A.q.length - 1 && A.t >= A.q[A.k + 1][0]) {
                A.k++;
                const [, w, p] = A.q[A.k];
                this.pose = { ...p };
                for (const c of Object.values(this.canal)) c.w = w * 0.62;
                this.canal.md.w = w;
                if (p.me || this.dois) this.canal.me.w = w;
                this.canal.ld.w = w * 0.9;
                this.canal.avanca.w = 9;
            }
            const m = this.pose.mira;
            if (m && A.contra) {
                // ponto do escudo do outro na altura do golpe
                const escudo = A.contra.nada.escudo;
                if (escudo) {
                    const placa = escudo.userData.placa;
                    const x = m[0] * 0.7;
                    const y = clamp(this.y + m[1] - escudo.position.y, -placa.h * 0.41, placa.h * 0.41);
                    escudo.localToWorld(_p.set(x, y, faceEscudo(x, y, placa)));
                } else _p.copy(A.contra.mundo.escudo);
                this.local(_p, _p);
                const mao = this.dois ? this.canal.me.p : this.canal.md.p;
                const dir = this.pose.ldMira ? V3(...this.pose.ldMira).normalize() : V3(_p.x - mao.x + m[0], _p.y - mao.y, _p.z - mao.z).normalize();
                const arma = this.nada.arma;
                const ponta = arma.userData.ponta;
                const lateral = _c.set(1, 0, 0).applyQuaternion(arma.quaternion);
                const sen = Math.sin(this.r), cos = Math.cos(this.r);
                _c.set(lateral.x * cos - lateral.z * sen, lateral.y, lateral.x * sen + lateral.z * cos);
                const punho = _p.clone().addScaledVector(dir, -ponta.y / this.altura).addScaledVector(_c, -ponta.x / this.altura);
                // A peça está deslocada alguns centímetros dentro dos dedos do modelo.
                punho.x += this.dois ? -0.055 : 0.055;
                punho.z = clamp(punho.z, 0.12, 0.78);
                if (this.dois) {
                    this.pose.me = punho;
                    this.pose.md = punho.clone().addScaledVector(dir, -0.55);
                    this.pose.le = dir;
                } else this.pose.md = punho;
                this.pose.ld = dir;
            }
            if (A.t >= A.dur) { this.acao = null; this.pose = {}; }
        } else if (this.solta > 0) {
            this.solta -= dt;
            if (this.solta <= 0) { this.pose = {}; for (const c of Object.values(this.canal)) c.w = 8; }
        }
        this.mola(dt);
        const C = this.canal;

        /* deslocamento do corpo */
        const dx = this.alvo.x - this.x;
        const dz = this.alvo.z - this.z;
        const dist = Math.hypot(dx, dz);
        const vmax = this.vmax || 1.15;
        const vq = Math.min(vmax, dist * 2.4);
        this.vx = damp(this.vx, dist > 0.02 ? dx / dist * vq : 0, 5, dt);
        this.vz = damp(this.vz, dist > 0.02 ? dz / dist * vq : 0, 5, dt);
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        if (this.rumo !== undefined) {
            const d = Math.atan2(Math.sin(this.rumo - this.r), Math.cos(this.rumo - this.r));
            this.r += clamp(d * 5, -2.8, 2.8) * dt;
        }
        const vel = Math.hypot(this.vx, this.vz);

        /* passos: um pé por vez, o mais atrasado primeiro */
        const L = this.pes.Left;
        const R = this.pes.Right;
        const falta = n => this.casa(n, _p).setY(0).distanceTo(_c.copy(this.pes[n].p).setY(0));
        if (L.t >= 1 && R.t >= 1) {
            const fl = falta('Left');
            const fr = falta('Right');
            const lim = vel > 0.25 ? 0.17 : 0.085;
            if (Math.max(fl, fr) > lim) { const n = fl > fr ? 'Left' : 'Right'; this.pes[n].t = 0; this.pes[n].de.copy(this.pes[n].p); }
        }
        const dur = clamp(0.32 - vel * 0.052, 0.20, 0.32);
        const carga = (L.t < 1 ? -1 : R.t < 1 ? 1 : 0) * (0.027 + 0.035 * Math.min(1, vel));
        this.carga = damp(this.carga, carga, 9, dt);
        for (const n of ['Left', 'Right']) {
            const p = this.pes[n];
            if (p.t >= 1) continue;
            const antes = p.t;
            p.t = Math.min(1, p.t + dt / dur);
            this.casa(n, _p);
            _p.x += this.vx * dur * 0.9;
            _p.z += this.vz * dur * 0.9;
            const e = smoothstep(0, 1, p.t);
            p.p.lerpVectors(p.de, _p, e);
            p.p.y = Math.sin(Math.PI * p.t) * (0.045 + 0.05 * Math.min(1, vel));
            if (p.t >= 1 && antes < 1) { p.p.y = 0; p.r = this.r; eventos?.pisa(this, p.p); }
        }

        /* corpo: volta ao repouso e monta a pose por cima */
        this.rep.forEach((o, i) => { const b = this.lista[i]; b.position.copy(o.pos); b.quaternion.copy(o.quat); });
        const f = V3(Math.sin(this.r), 0, Math.cos(this.r));
        const l = V3(f.z, 0, -f.x);
        const resp = Math.sin(T * (2.0 + this.cansado * 2.6)) * (0.004 + 0.012 * this.cansado);
        const balanco = (this.carga + 0.009 * Math.sin(T * 3.3)) * (1 - this.joelho);
        this.base.position.set(this.x + f.x * C.avanca.p * 0.62 + l.x * balanco, this.y, this.z + f.z * C.avanca.p * 0.62 + l.z * balanco);
        this.base.rotation.y = this.r;
        this.corpo.position.y = lerp(C.bacia.p + 0.010 * Math.sin(T * 6.6) * Math.min(1, vel), -0.44, this.joelho) * this.altura;
        this.grupo.updateMatrixWorld(true);
        const O = this.o;
        this.gira(O.Hips, UP, C.giro.p * 0.45);
        this.gira(O.Hips, l, C.incl.p * 0.35);
        this.gira(O.Hips, f, -balanco * 0.75);
        this.gira(O.LowerBack, l, C.incl.p * 0.30 - resp);
        this.gira(O.Spine, UP, C.giro.p * 0.30);
        this.gira(O.Spine1, UP, C.giro.p * 0.25);
        this.gira(O.Spine1, l, C.incl.p * 0.35 + resp * 2);

        /* pernas */
        for (const n of ['Left', 'Right']) {
            const p = this.pes[n];
            const c = n === 'Left' ? this.g.pe : this.g.pd;
            const giro = Math.atan2(Math.sin(this.r - p.r), Math.cos(this.r - p.r));
            const transicao = p.t < 1 ? giro * smoothstep(0, 1, p.t) : clamp(giro, -0.26, 0.26) * smoothstep(0.18, 0.52, Math.abs(giro));
            const ang = p.r + transicao + c[2] + C.giro.p * 0.12;
            const fora = V3(Math.sin(ang), 0, Math.cos(ang));
            let alto = this.y + p.p.y + this.tornozelo * this.altura;
            const alvo = V3(p.p.x, alto, p.p.z);
            const q = _r.setFromAxisAngle(UP, ang).multiply(this.pePl[n]).clone();
            // calcanhar sai do chão no começo do passo e no pé de trás
            let ergue = p.t < 1 ? Math.sin(Math.PI * Math.min(1, p.t * 1.4)) * 0.45 : n === 'Right' && !this.g.incl ? 0 : n === 'Right' ? 0.22 : 0;
            if (this.joelho > 0.01 && n === 'Right') {
                // ajoelha com a perna direita
                alvo.set(this.base.position.x - f.x * 0.42 - l.x * 0.12, this.y + 0.10, this.base.position.z - f.z * 0.42 - l.z * 0.12).lerp(_p.set(p.p.x, alto, p.p.z), 1 - this.joelho);
                ergue = lerp(ergue, 1.1, this.joelho);
            }
            if (ergue > 0) { q.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(fora.z, 0, -fora.x), ergue)); alto = 0.10 * Math.sin(Math.min(ergue, 1)); alvo.y += alto * (1 - this.joelho); }
            this.dobra(O[`${n}UpLeg`], O[`${n}Leg`], O[`${n}Foot`], alvo, fora);
            const pe = O[`${n}Foot`];
            pe.parent.getWorldQuaternion(_q);
            pe.quaternion.copy(_q.invert().multiply(q));
            pe.updateMatrixWorld(true);
        }

        /* cabeça mira o adversário mesmo com o tronco de lado */
        this.gira(O.Neck, UP, -C.giro.p * 0.45);
        this.gira(O.Head, UP, -C.giro.p * 0.50);
        this.gira(O.Head, l, -C.incl.p * 0.75 + (this.queixo || 0) - 0.12);
        let alvoOlhar = 0;
        if (this.olha) {
            O.Head.getWorldPosition(_a);
            const y = Math.atan2(this.olha.x - _a.x, this.olha.z - _a.z) - this.r;
            alvoOlhar = clamp(Math.atan2(Math.sin(y), Math.cos(y)), -0.8, 0.8) * 0.8;
        }
        this.giroOlhar = damp(this.giroOlhar, alvoOlhar, 6.5, dt);
        if (Math.abs(this.giroOlhar) > 0.002) this.gira(O.Head, UP, this.giroOlhar);

        /* braços */
        const mundo = (v, out) => out.set(this.base.position.x + (l.x * v.x + f.x * v.z) * this.altura, this.y + v.y * this.altura + (this.corpo.position.y + 0.115 * this.altura) * (this.joelho || 0) + resp, this.base.position.z + (l.z * v.x + f.z * v.z) * this.altura);
        const dirM = (v, out) => out.set(l.x * v.x + f.x * v.z, v.y, l.z * v.x + f.z * v.z).normalize();
        const dE = dirM(C.le.p, V3());
        const dD = dirM(C.ld.p, V3());
        const treme = 0.006 * Math.sin(T * 7.1);
        const aE = mundo(C.me.p, V3());
        const aD = mundo(C.md.p, V3());
        aE.y += treme;
        this.dobra(O.LeftArm, O.LeftForeArm, O.LeftHand, aE, V3().copy(l).multiplyScalar(0.7).addScaledVector(UP, -0.8).addScaledVector(f, -0.2));
        this.dobra(O.RightArm, O.RightForeArm, O.RightHand, aD, V3().copy(l).multiplyScalar(-0.75).addScaledVector(UP, -0.65).addScaledVector(f, -0.35));
        for (const [n, D, s] of [['Left', dE, 1], ['Right', dD, -1]]) {
            const m = O[`${n}Hand`].getWorldPosition(V3());
            const ante = V3().subVectors(m, O[`${n}ForeArm`].getWorldPosition(_a)).normalize();
            this.mundo[n === 'Left' ? 'me' : 'md'].copy(m);
            const escudo = n === 'Left' && this.nada.escudo;
            const seg = this.largou ? null : n === 'Left' ? (this.dois ? this.nada.arma : null) : this.nada.arma;
            if (escudo) {
                const x = V3().crossVectors(UP, D).normalize();
                const y = V3().crossVectors(D, x);
                const dedos = V3().copy(ante).addScaledVector(x, -ante.dot(x)).addScaledVector(y, -0.37).normalize();
                const costas = V3().crossVectors(x, dedos).normalize();
                this.punho(n, dedos, costas, 1);
                escudo.position.copy(m).addScaledVector(dedos, 0.066 * this.altura).addScaledVector(costas, -0.021).addScaledVector(D, 0.074 * this.altura);
                escudo.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, D));
                escudo.scale.setScalar(this.altura);
                const umbo = faceEscudo(0, 0, escudo.userData.placa) * this.altura;
                this.mundo.escudo.copy(escudo.position).addScaledVector(D, umbo);
            } else if (seg) {
                // a haste cruza a palma: polegar para o lado da ponta
                const dedo = V3().copy(ante).addScaledVector(D, -ante.dot(D)).addScaledVector(D, 0.12);
                if (dedo.lengthSq() < 0.05) dedo.copy(UP).multiplyScalar(-1).addScaledVector(D, UP.dot(D));
                dedo.normalize();
                const costas = V3().crossVectors(dedo, D).multiplyScalar(-s);
                this.punho(n, dedo, costas, 1);
                m.addScaledVector(dedo, 0.075 * this.altura).addScaledVector(costas, -0.03);
                if (n === 'Right' && !this.dois || n === 'Left') {
                    const arma = this.nada.arma;
                    arma.position.copy(m);
                    const z = V3().crossVectors(D, dedo).normalize();
                    const x = V3().crossVectors(D, z).normalize();
                    arma.quaternion.setFromRotationMatrix(_m.makeBasis(x, D, V3().crossVectors(x, D)));
                    this.mundo.ponta.copy(arma.userData.ponta || UP).applyQuaternion(arma.quaternion).add(m);
                    if (this.dois) this.mundo.escudo.copy(m).addScaledVector(D, 0.30);
                }
            } else {
                const aponta = this.pose[n === 'Left' ? 'dedoE' : 'dedoD'];
                const dedo = aponta ? V3().copy(D) : ante.clone().addScaledVector(D, 0.35).normalize();
                this.punho(n, dedo, V3().copy(l).multiplyScalar(s).addScaledVector(f, aponta ? -0.6 : 0.4), aponta ? 0.15 : 0.35);
            }
        }
    }
}

/* ---------------------------------------------------------------- elenco */

const SEGMENTO = (a, b) => { const d = V3().subVectors(b, a); const L = d.length(); d.normalize(); return (x, y, z) => { _p.set(x, y, z).sub(a); const t = _p.dot(d); return [t / L, _p.addScaledVector(d, -t).length()]; }; };

export async function criaElenco(molde) {
    const tronco = await leTronco();
    const corpo = inteira(molde.malhas.pele, tronco);
    preparaPalpebras(corpo);
    preparaPalpebras(molde.malhas.cilios);
    const id = Object.fromEntries(molde.ossos.map((o, i) => [o.nome, i]));
    const prova = new Lutador(molde, [], { guarda: 'escudo', materiais: {} });
    const onde = n => V3().setFromMatrixPosition(prova.repouso[n]);
    const M = molde.materiais;
    const pelePropria = (tom, fase) => {
        const m = M.pele.clone();
        m.onBeforeCompile = s => {
            M.pele.onBeforeCompile(s);
            s.uniforms.uPessoa = { value: fase };
            s.fragmentShader = s.fragmentShader
                .replace('#include <common>', '#include <common>\nuniform float uPessoa;')
                .replace('#include <alphamap_fragment>', `
                    float peleFrente = smoothstep(0.045, 0.135, vRep.z);
                    float rubor = exp(-length((vec2(abs(vRep.x), vRep.y) - vec2(0.074, 1.694)) * vec2(27.0, 42.0)));
                    float frio = gfxNoise(vRep.xy * vec2(28.0, 21.0) + vRep.z * 27.0 + uPessoa * 13.0);
                    float pertoDetalhe = 1.0 - smoothstep(2.7, 6.5, length(vViewPosition));
                    diffuseColor.rgb *= mix(vec3(0.89, 0.89, 0.88), vec3(1.07, 1.05, 1.02), frio);
                    diffuseColor.rgb *= mix(vec3(1.0), vec3(1.08, 0.94, 0.91), (0.22 + 0.78 * pertoDetalhe) * rubor * peleFrente);
                    #include <alphamap_fragment>`)
                .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
                    roughnessFactor = clamp(roughnessFactor + (frio - 0.50) * 0.12, 0.43, 0.81);`);
        };
        m.customProgramCacheKey = () => 'gladiador-pele-detalhe';
        m.color.setRGB(...tom);
        m.normalScale.multiplyScalar(0.84);
        return m;
    };
    const iris = M.olhos.clone();
    iris.color.setHex(0xe9ddd0);
    iris.roughness = 0.23;
    iris.clearcoat = 0.67;
    iris.clearcoatRoughness = 0.075;
    iris.userData.semSombra = true;
    const cilios = M.cilios.clone();
    cilios.alphaTest = 0.56;
    cilios.userData.semSombra = true;

    const fiosAulo = molde.malhas.cabelo;
    const pFios = fiosAulo.attributes.position;
    const uvFios = fiosAulo.attributes.uv;
    const iFios = fiosAulo.index.array;
    const penteado = (entrada, nobre) => {
        const indices = [];
        for (let i = 0; i < iFios.length; i += 3) {
            const a = iFios[i], b = iFios[i + 1], c = iFios[i + 2];
            const x = (pFios.getX(a) + pFios.getX(b) + pFios.getX(c)) / 3;
            const y = (pFios.getY(a) + pFios.getY(b) + pFios.getY(c)) / 3;
            const z = (pFios.getZ(a) + pFios.getZ(b) + pFios.getZ(c)) / 3;
            const linha = z > 0.050 ? 1.755 + entrada * (1 - smoothstep(0.018, 0.078, Math.abs(x))) : 1.66;
            if (y < linha || nobre && z > 0.105 && Math.abs(x) < 0.06) continue;
            // O atlas exportado para glTF põe a raiz do cartão no V alto.
            if (!nobre && Math.max(uvFios.getY(a), uvFios.getY(b), uvFios.getY(c)) <= 0.44) continue;
            indices.push(a, b, c);
        }
        const g = new THREE.BufferGeometry();
        for (const [nome, at] of Object.entries(fiosAulo.attributes)) g.setAttribute(nome, at);
        g.setIndex(indices);
        return g;
    };
    const cabeca = (tom, fase, cabelo) => {
        const malhas = [[corpo, pelePropria(tom, fase)], [molde.malhas.olhos, iris], [molde.malhas.cilios, cilios]];
        if (cabelo) malhas.push(cabelo);
        return malhas;
    };
    const corteCurto = M.cabelo.clone();
    corteCurto.map = repeteTextura(M.cabelo.map, 1);
    corteCurto.map.wrapS = corteCurto.map.wrapT = THREE.ClampToEdgeWrapping;
    corteCurto.map.repeat.y = -1;
    corteCurto.map.offset.y = 1;
    corteCurto.onBeforeCompile = s => {
        M.cabelo.onBeforeCompile(s);
        s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `
            diffuseColor.a *= smoothstep(0.44, 0.58, vCru.y);
            #include <alphatest_fragment>`);
    };
    corteCurto.customProgramCacheKey = () => 'gladiador-cabelo-curto';
    const cabeloRetiario = [penteado(0.008, false), corteCurto];
    const cabeloArbitro = [penteado(0.020, false), corteCurto];

    /* roupas de casca */
    const braco = (l, de, ate, folga) => {
        const n = l > 0 ? 'Left' : 'Right';
        const sup = SEGMENTO(onde(`${n}Arm`), onde(`${n}ForeArm`));
        const inf = SEGMENTO(onde(`${n}ForeArm`), onde(`${n}Hand`));
        // coordenada ao longo do braço: 0 no ombro, 1 no cotovelo, 2 no punho
        const s = (x, y, z) => { const [a, da] = sup(x, y, z); const [b, db] = inf(x, y, z); return da < db && a < 1.02 ? [a, da] : [1 + b, db]; };
        return casca(corpo, (x, y, z) => { if (x * l < 0.05 || y < 0.7 || y > 1.52) return -0.1; const [t, d] = s(x, y, z); return Math.min(t - de, ate - t, 0.11 - d); }, (x, y, z) => folga + 0.004 * Math.abs(Math.sin(s(x, y, z)[0] * 34)), (x, y, z) => [Math.atan2(z, x), s(x, y, z)[0]]);
    };
    const canela = (l, topo) => {
        const n = l > 0 ? 'Left' : 'Right';
        const eixo = onde(`${n}Leg`);
        return casca(corpo, (x, y, z) => x * l < 0 ? -0.1 : Math.min(y - 0.125, topo - y + 0.03 * smoothstep(0.05, 0, Math.abs(x - eixo.x)), z - eixo.z + 0.030), (x, y, z) => 0.011 + 0.010 * smoothstep(0.04, 0.0, Math.abs(x - eixo.x)) * smoothstep(0.1, 0.3, y), (x, y) => [x * 9, y * 2]);
    };
    const tanga = casca(corpo, (x, y) => Math.min(y - 0.84 - 0.10 * smoothstep(0.06, 0.20, Math.abs(x)), 1.075 - y, 0.23 - Math.abs(x)), (x, y, z) => 0.016 + 0.006 * Math.sin(Math.atan2(x, z) * 9 + y * 60) + 0.012 * smoothstep(0.98, 0.84, y));
    const avental = (() => {
        // ponta da tanga que cai na frente
        const N = 14;
        const L = 10;
        const pos = [];
        const uv = [];
        const J = [];
        const W = [];
        const I = [];
        for (let j = 0; j <= L; j++) for (let i = 0; i <= N; i++) {
            const v = j / L;
            const u = i / N - 0.5;
            pos.push(u * lerp(0.22, 0.12, v), lerp(1.05, 0.66, v) + 0.05 * Math.abs(u) * v, 0.135 + 0.035 * smoothstep(0, 0.35, v) + 0.014 * Math.sin(u * 20) * (0.3 + v));
            uv.push(u * 2, v);
            J.push(id.Hips, id.LeftUpLeg, id.RightUpLeg, 0);
            const c = 0.34 * smoothstep(0.1, 1, v);
            W.push(1 - c * 2, c, c, 0);
        }
        for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
        return pele(pos, null, uv, J, W, I);
    })();
    const cinto = casca(corpo, (x, y) => Math.min(y - 1.02, 1.112 - y, 0.23 - Math.abs(x)), () => 0.027);
    const tunicaT = manga => {
        const segmentos = Object.fromEntries(['Left', 'Right'].map(n => {
            const cotovelo = onde(`${n}ForeArm`);
            return [n, [SEGMENTO(onde(`${n}Arm`), cotovelo), SEGMENTO(cotovelo, onde(`${n}Hand`))]];
        }));
        const tunica = casca(corpo, (x, y, z) => {
            const [sup, inf] = segmentos[x > 0 ? 'Left' : 'Right'];
            const [t, d] = sup(x, y, z);
            const [u, e] = inf(x, y, z);
            const noBraco = Math.abs(x) > 0.15 && (d < 0.085 || e < 0.085 && u > 0);
            const gola = y > 1.42 ? Math.hypot(x, (z - 0.034) * 0.9) - 0.084 : 0.1;
            return Math.min(y - 1.0, 1.60 - y, gola, noBraco ? (e < d && u > 0 ? -0.1 : manga - t) : 0.1);
        }, (x, y, z) => 0.024 + 0.007 * Math.sin(Math.atan2(x, z) * 11 + y * 14) * smoothstep(1.45, 1.1, y));
        const p = tunica.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            const frente = smoothstep(0.063, 0.124, z);
            const altura = smoothstep(1.03, 1.18, y) * (1 - smoothstep(1.40, 1.49, y));
            const folga = (1 - smoothstep(0.035, 0.15, Math.abs(x))) * altura * frente;
            p.setZ(i, z + folga * (0.028 + 0.005 * Math.sin(x * 54 + y * 15)));
        }
        tunica.computeVertexNormals();
        return tunica;
    };
    // O galerus cobre o ombro esquerdo do reciário e se arqueia para fora do pescoço.
    const ombroE = SEGMENTO(onde('LeftArm'), onde('LeftForeArm'));
    const ombreira = casca(corpo,
        (x, y, z) => Math.min(x - 0.12, y - 1.24, 1.55 - y, 0.54 - ombroE(x, y, z)[0]),
        (x, y) => 0.025 + 0.045 * smoothstep(1.32, 1.53, y) * (1 - smoothstep(0.24, 0.38, x)));

    const faixasPerna = (l, topo) => {
        const eixo = onde(l > 0 ? 'LeftLeg' : 'RightLeg');
        return casca(corpo, (x, y) => Math.min(x * l, y - 0.085, topo - y), () => 0.009,
            (x, y, z) => [Math.atan2(z - eixo.z, x - eixo.x), y * 4]);
    };

    const linho = c => pano(c, { chave: 'linho' });
    const acolchoado = pano(0x8f7c5a, { chave: 'manica', faixa: `
        float fx2 = abs(fract(vUv.y * 7.5) - 0.5);
        float cinta = smoothstep(0.40, 0.44, fx2);
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.62, smoothstep(0.24, 0.42, fx2)), vec3(0.085, 0.040, 0.020), cinta);` });
    const couro = pano(0x5a3018, { asp: 0.6, trama: 0.2, chave: 'couro', faixa: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.40, 0.16), smoothstep(0.42, 0.45, abs(fract(vUv.x * 5.0) - 0.5)) * smoothstep(0.30, 0.25, abs(fract(vUv.y * 8.0) - 0.5)));' });

    const manicaD = braco(-1, 0.10, 1.92, 0.014);
    const manicaE = braco(1, 0.10, 1.92, 0.014);
    const grevaE = [canela(1, 0.50), canela(1, 0.60)];
    const grevaD = canela(-1, 0.60);
    const faixaE = faixasPerna(1, 0.48);
    const faixasTracio = [faixasPerna(1, 0.63), faixasPerna(-1, 0.63)];
    const linhoAtado = pano(0xa89875, { chave: 'linhoAtado', faixa: `
        float volta = abs(fract(vUv.y * 7.5 + vUv.x * 0.15) - 0.5);
        diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.37, 0.47, volta);` });

    const sorteia = seeded(65);
    /** tipo: murmilo, tracio, reciario ou secutor. `prata` troca o bronze pela armadura prateada de 65 a.C. */
    function gladiador(tipo, { prata = false, tecido = 0x6a2216 } = {}) {
        const metal = prata ? PRATA : BRONZE;
        const mt = metal();
        const tons = [[1, 0.94, 0.88], [0.80, 0.70, 0.62], [0.92, 0.84, 0.76], [0.62, 0.50, 0.42]];
        const rosto = { murmilo: 0, tracio: 1, reciario: 2, secutor: 3 }[tipo];
        const tom = tons[rosto];
        const ln = linho(tecido);
        const roupas = [[tanga, ln], [avental, ln], [cinto, couro]];
        const objetos = {};
        let guarda = 'escudo';
        let alcance = 0.5;
        if (tipo === 'murmilo' || tipo === 'secutor') {
            roupas.push([manicaD, acolchoado], [faixaE, linhoAtado], [grevaE[0], mt]);
            objetos.escudo = escudo(tipo === 'murmilo' ? { metal } : { fundo: '#24405a', tinta: '#d8c08a', estilo: 1, metal });
            objetos.arma = espada(false);
        } else if (tipo === 'tracio') {
            guarda = 'trace';
            roupas.push([manicaD, acolchoado], [faixasTracio[0], linhoAtado], [faixasTracio[1], linhoAtado], [grevaE[1], mt], [grevaD, mt]);
            objetos.escudo = escudo({ w: 0.50, h: 0.52, raio: 0.85, fundo: '#3f4d30', tinta: '#b59d68', estilo: 1, metal });
            objetos.arma = espada(true);
            alcance = 0.44;
        } else {
            guarda = 'tridente';
            roupas.push([manicaE, acolchoado], [ombreira, mt]);
            objetos.arma = tridente();
            objetos.bainha = bainhaRetiario();
            alcance = 1.36;
        }
        if (tipo !== 'reciario') objetos.elmo = elmo(tipo, metal);
        return new Lutador(molde, cabeca(tom, rosto, tipo === 'reciario' ? cabeloRetiario : null), { guarda, altura: sorteia.range(0.965, 1.03), objetos, roupas, alcance, materiais: {} });
    }

    function arbitro() {
        const m = pano(0xb3a68c, { chave: 'clavo', faixa: `
            float angulo = atan(sin(vUv.x), cos(vUv.x));
            float cl = 1.0 - smoothstep(0.055, 0.074, abs(abs(angulo) - 0.42));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.21, 0.037, 0.047), cl * 0.77);
            float barra = smoothstep(0.502, 0.507, vUv.y) * (1.0 - smoothstep(0.517, 0.525, vUv.y));
            diffuseColor.rgb *= 1.0 - 0.15 * barra;` });
        return new Lutador(molde, cabeca([0.90, 0.80, 0.72], 4, cabeloArbitro), { guarda: 'arbitro', roupas: [[tunicaT(0.55), m], [saia(id, { baixo: 0.50, r0: 0.175, r1: 0.27 }), m], [casca(corpo, (x, y) => Math.min(y - 1.02, 1.055 - y, 0.23 - Math.abs(x)), () => 0.032), couro]], objetos: { arma: vara() }, materiais: {} });
    }

    /** César de toga: túnica longa, pano enrolado no tronco e coroa de louros sobre o cabelo ralo. */
    function cesar() {
        const branco = pano(0xbcb09a, { chave: 'toga' });
        const barra = pano(0xbcb09a, { chave: 'togaB', faixa: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.155, 0.018, 0.055), smoothstep(0.80, 0.83, vUv.y));' });
        // fios só na nuca e nas têmporas, sem barba
        const fios = penteado(0.014, true);
        const grisalho = M.cabelo.clone();
        grisalho.onBeforeCompile = s => { M.cabelo.onBeforeCompile(s); s.fragmentShader = s.fragmentShader.replace('vec3(1.05, 1.0, 0.94)', 'vec3(3.4, 3.2, 3.0) + 0.02'); };
        grisalho.customProgramCacheKey = () => 'cassia-grisalho';
        // sinus: a faixa que passa sob o braço direito e sobe ao ombro esquerdo
        const via = new THREE.CatmullRomCurve3([[0.14, 1.50, -0.09], [0.15, 1.535, 0.02], [0.10, 1.42, 0.135], [-0.04, 1.24, 0.185], [-0.19, 1.08, 0.12], [-0.215, 1.06, -0.05], [-0.08, 1.12, -0.17], [0.10, 1.30, -0.165], [0.17, 1.48, -0.06], [0.205, 1.40, 0.06], [0.235, 1.12, 0.14], [0.22, 0.80, 0.16], [0.20, 0.52, 0.15]].map(q => V3(...q)));
        const N = 120;
        const K = 22;
        const pos = [];
        const uv = [];
        const J = [];
        const W = [];
        const II = [];
        for (let i = 0; i <= N; i++) {
            const t = i / N;
            const o = via.getPoint(t);
            const tg = via.getTangent(t);
            const fora = V3(o.x, 0, o.z).normalize();
            const larg = V3().crossVectors(tg, fora).normalize();
            const largura = lerp(0.13, 0.20, smoothstep(0.1, 0.45, t)) * lerp(1, 0.75, smoothstep(0.75, 1, t));
            for (let k = 0; k <= K; k++) {
                const u = k / K;
                const prega = Math.sin(u * 23 + t * 5) * 0.013 + Math.sin(u * 9 + t * 11) * 0.008;
                const q = o.clone().addScaledVector(larg, (u - 0.5) * largura * 2).addScaledVector(fora, 0.028 + prega + 0.03 * Math.sin(u * Math.PI));
                pos.push(q.x, q.y, q.z);
                uv.push(t * 6, u);
                const alto = smoothstep(1.0, 1.25, q.y);
                const baixo = smoothstep(0.95, 0.6, q.y);
                J.push(id.Spine1, id.Hips, id.LeftUpLeg, 0);
                W.push(alto, (1 - alto) * (1 - baixo * 0.5), (1 - alto) * baixo * 0.5, 0);
            }
        }
        for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k; II.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); }
        const louro = [];
        for (let i = 0; i < 34; i++) {
            const a = lerp(0.35, TAU - 0.35, i / 33);
            const s = Math.sin(a) > 0 ? 1 : -1;
            louro.push(new THREE.SphereGeometry(0.021, 6, 4).scale(0.42, 1.25, 0.14).rotateZ(s * (0.9 + 0.35 * (i % 2))).rotateY(a).translate(Math.sin(a) * 0.098, 0.045 + (i % 2) * 0.014, Math.cos(a) * 0.122 - 0.012));
        }
        const coroa = peca(geo(louro), pano(0x5d6b2c, { asp: 0.55, trama: 0, chave: 'louro' }));
        const o = new Lutador(molde, cabeca([1, 0.95, 0.90], 5, [fios, grisalho]), {
            guarda: 'cesar', altura: 1.0, objetos: { coroa }, materiais: {},
            roupas: [[tunicaT(0.75), branco], [saia(id, { baixo: 0.16, r0: 0.18, r1: 0.27, pregas: 15, fundo: 0.022, canela: true }), branco], [pele(pos, null, uv, J, W, II), barra]]
        });
        return o;
    }

    /** A rede do reciário caída na areia, embolada. */
    function rede() {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const x = c.getContext('2d');
        x.strokeStyle = '#fff';
        x.lineWidth = 3;
        for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, 256); x.moveTo(0, i * 16); x.lineTo(256, i * 16); x.stroke(); }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1.6, 1.6);
        const n = new THREE.PlaneGeometry(2.4, 2.4, 40, 40).rotateX(-Math.PI / 2);
        const q = n.attributes.position;
        for (let i = 0; i < q.count; i++) {
            const px = q.getX(i);
            const pz = q.getZ(i);
            const d = Math.max(0, 1 - Math.hypot(px, pz) / 1.25);
            const a = 0.75 + 0.25 * Math.sin(Math.atan2(px, pz) * 5);
            q.setXYZ(i, px * a, 0.02 + d * (0.07 + 0.09 * Math.abs(Math.sin(px * 7.3 + pz * 3.1) * Math.cos(pz * 6.1 - px * 2.2))), pz * a);
        }
        n.computeVertexNormals();
        const o = new THREE.Mesh(n, new THREE.MeshStandardMaterial({ color: 0x4d3b25, alphaMap: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }));
        o.castShadow = o.receiveShadow = true;
        return o;
    }

    return { gladiador, arbitro, cesar, rede };
}

/* ---------------------------------------------------------------- combate */

/**
 * Um par em combate. `centro` e `raio` prendem a luta a um trecho da areia.
 * eventos: clamor(v) barulho do público · choque(ponto, força) · pisa(ponto) · fase(nome)
 */
export function criaCombate(a, b, arbitro, { x = 0, z = 0, semente = 1, dura = 34, eventos = {} } = {}) {
    const rnd = seeded(semente);
    const grupo = new THREE.Group();
    grupo.add(a.grupo, b.grupo);
    if (arbitro) grupo.add(arbitro.grupo);
    const est = { t: 0, prox: 1.2, eixo: 0.6, vEixo: 0.16, dist: 2.1, fase: 'luta', tf: 0, perde: b, vence: a, trocas: 0, vez: a };
    const longo = Math.max(a.alcance, b.alcance) > 1;
    const guarda = longo ? 2.75 : 2.1;
    const luta = longo ? 2.25 : 1.52;
    // agenda no tempo da cena, não no do relógio: pausar a aba não solta golpes atrasados
    const agenda = [];
    const ultimoContato = V3();
    let vigia = 0;
    const depois = (t, f) => agenda.push({ t, f });
    const ev = {
        pisa: (_, p) => eventos.pisa?.(p),
        bate(quem, contra, nome, ponto) {
            const f = nome === 'empurra' ? 1.2 : nome === 'alto' ? 1 : 0.75;
            contra.recua(f);
            contra.x += Math.sin(quem.r) * 0.03 * f;
            contra.z += Math.cos(quem.r) * 0.03 * f;
            if (nome === 'empurra') est.dist = guarda + 0.25;
            if (arbitro) {
                vigia = 0.85;
                arbitro.olha = ultimoContato.copy(ponto);
                arbitro.canal.incl.v -= 0.15 * f;
            }
            eventos.choque?.(ponto, f);
            eventos.clamor?.(0.25 * f);
        }
    };
    const inicia = () => {
        agenda.length = 0;
        vigia = 0;
        if (arbitro) arbitro.olha = null;
        Object.assign(est, { t: 0, prox: 1.4, eixo: rnd() * TAU, vEixo: 0.16 * rnd.sign(), dist: guarda, fase: 'luta', tf: 0, trocas: 0 });
        [est.perde, est.vence] = rnd() < 0.5 ? [a, b] : [b, a];
        const s = Math.sin(est.eixo) * guarda / 2;
        const c = Math.cos(est.eixo) * guarda / 2;
        a.poe(x - s, z - c, est.eixo);
        b.poe(x + s, z + c, est.eixo + Math.PI);
        for (const k of [a, b]) Object.assign(k, { largou: false, queixo: 0, olha: null, vmax: 1.15 });
        if (arbitro) { arbitro.poe(x + Math.cos(est.eixo) * 2.7, z - Math.sin(est.eixo) * 2.7, est.eixo - Math.PI / 2); arbitro.postura({}); }
        eventos.fase?.('luta');
    };
    const muda = f => { est.fase = f; est.tf = 0; eventos.fase?.(f, est); };
    inicia();
    return {
        grupo,
        estado: est,
        inicia,
        centro: () => _p.set((a.x + b.x) / 2, 1.1, (a.z + b.z) / 2).clone(),
        atualiza(dt) {
            est.t += dt;
            est.tf += dt;
            const L = est.fase;
            if (L === 'luta') {
                est.vEixo = damp(est.vEixo, est.vEixo > 0 ? 0.17 : -0.17, 1, dt);
                est.eixo += est.vEixo * dt;
                est.prox -= dt;
                const cansa = clamp(est.t / dura);
                a.cansado = b.cansado = cansa * 0.6;
                est.perde.cansado = cansa;
                // O enquadramento alterna o encontro aberto da haste e a troca curta do secutor.
                const encontro = longo && !est.vez.dois ? 1.79 : luta;
                if (est.prox < 0.55 && est.dist > encontro) est.dist = encontro;
                if (est.prox < 0 && !a.acao && !b.acao) {
                    if (est.t > dura) muda('cede');
                    else {
                        const q = est.vez;
                        const d = q === a ? b : a;
                        const nomes = q.dois ? ['fisga', 'fisga', 'rasteira'] : ['estocada', 'alto', 'baixo', 'estocada', 'empurra'];
                        const n = nomes[Math.floor(rnd() * nomes.length)];
                        q.age(n, d);
                        const alto = { estocada: 1.10, alto: 1.42, baixo: 0.84, empurra: 1.10, fisga: 1.12, rasteira: 0.62 }[n];
                        depois(GOLPES[n].bate - 0.24, () => d.defende(alto));
                        est.trocas++;
                        // troca curta: às vezes o outro responde na hora
                        const emenda = rnd() < 0.55 && est.trocas % 4;
                        est.vez = rnd() < 0.72 ? d : q;
                        est.prox = GOLPES[n].dur + (emenda ? 0.05 : rnd.range(0.9, 2.4));
                        if (!emenda) { depois(GOLPES[n].dur * 0.8, () => { est.dist = guarda; }); if (rnd() < 0.3) est.vEixo *= -1; }
                    }
                }
            } else if (L === 'cede') {
                // o vencedor desarma, o outro cai de joelho e ergue o dedo
                const P = est.perde;
                const V = est.vence;
                if (est.tf - dt <= 0) { V.age(V.dois ? 'fisga' : 'empurra', P); est.dist = longo && !V.dois ? 1.79 : luta; }
                if (est.tf > 0.42) {
                    est.dist = guarda * 0.82;
                    P.joelho = damp(P.joelho, 1, 3.4, dt);
                    P.cansado = 1;
                    if (est.tf - dt <= 0.42) { P.larga(); P.postura(P.dois ? { me: [0.16, 1.60, 0.20], le: [0, 1, 0.1], dedoE: 1, md: [-0.24, 0.86, 0.20], ld: [0, -0.4, 1], incl: 0.10, giro: 0 } : { me: [0.34, 0.86, 0.16], le: [0.8, 0.1, 0.5], md: [-0.20, 1.62, 0.16], ld: [0, 1, 0.12], dedoD: 1, incl: 0.05, giro: 0 }, 6); }
                }
                if (est.tf > 1.1) { P.queixo = damp(P.queixo || 0, -0.18, 2, dt); if (est.tf - dt <= 1.1) V.postura(V.dois ? {} : { me: [0.30, 1.0, 0.22], md: [-0.34, 0.86, 0.10], ld: [0, -0.35, 1], incl: 0.04, bacia: -0.03, giro: -0.1 }, 5); }
                if (est.tf > 2.0) muda('decide');
            } else if (L === 'decide') {
                est.perde.cansado = damp(est.perde.cansado, 0.7, 0.3, dt);
                if (est.tf > 1.3 && est.tf - dt <= 1.3) eventos.clamor?.(1);
                if (est.tf > 6.5) { est.perde.postura({}, 4); muda('poupa'); }
            } else if (L === 'poupa') {
                est.perde.joelho = damp(est.perde.joelho, 0, 2.6, dt);
                if (est.tf - dt <= 0.6 && est.tf > 0.6) est.vence.postura({ md: [-0.24, 1.86, 0.05], ld: [0, 1, 0.05], incl: -0.03, bacia: -0.01, giro: 0 }, 5);
                est.dist = guarda + 0.6;
                if (est.tf > 6) { est.vence.postura({}); est.perde.joelho = 0; inicia(); }
            }
            const s = Math.sin(est.eixo);
            const c = Math.cos(est.eixo);
            const D = est.dist / 2;
            for (const [k, sg] of [[a, -1], [b, 1]]) {
                k.alvo.set(x + s * D * sg, 0, z + c * D * sg);
                k.vmax = est.dist < guarda ? 1.9 : 1.3;
                const o = k === a ? b : a;
                k.rumo = Math.atan2(o.x - k.x, o.z - k.z);
                k.atualiza(dt, ev);
            }
            a.contato(ev);
            b.contato(ev);
            if (arbitro) {
                vigia -= dt;
                if (vigia <= 0) arbitro.olha = null;
                const perto = est.fase === 'luta' ? 2.6 : 1.45;
                const lado = est.fase === 'luta' ? 0 : (est.perde === a ? -0.35 : 0.35);
                arbitro.alvo.set(x + c * perto + s * lado, 0, z - s * perto + c * lado);
                arbitro.vmax = 1.5;
                arbitro.rumo = Math.atan2(x - arbitro.x, z - arbitro.z);
                if (est.fase !== 'luta' && est.tf - dt <= 0.7 && est.fase === 'cede') arbitro.postura({ md: [-0.10, 1.16, 0.52], ld: [0.95, 0.02, 0.3], incl: 0.10 }, 7);
                if (est.fase === 'poupa' && est.tf - dt <= 0) arbitro.postura({ me: [0.26, 1.78, 0.14], le: [0, 1, 0], dedoE: 1 }, 5);
                arbitro.atualiza(dt, ev);
                est.juiz = arbitro;
            }
            for (let i = agenda.length - 1; i >= 0; i--) {
                agenda[i].t -= dt;
                if (agenda[i].t <= 0) agenda.splice(i, 1)[0].f();
            }
        }
    };
}
