/**
 * Flora da orla: palmeira-imperial, coqueiro, chapéu-de-sol (amendoeira), oiti, ipê e
 * arbustos de canteiro. Medidas em metros, base do tronco na origem.
 *
 * Um único atlas (1024² no nível leve, 2048² nos demais; folhas + cascas fotografadas) e um único material para tudo. Tronco e copa
 * ficam na mesma malha: cada espécie/variante custa 1 draw call, em vez de 2 ou 3.
 *
 * Copa: cartões octogonais (cortam ~17 % do vazio de um quadrado) com normais que apontam
 * para fora do volume e oclusão gravada na cor do vértice:
 *   ao = mix(0,42, 1, (r / R)^1,4) · mix(0,8, 1, altura)
 * Contraluz (folha fina transmite parte do sol):
 *   T = albedo · (1,1; 1,25; 0,45) · sol · sombra · max(0, −N·L)^0,8 · 0,34
 * Vento: mesma fórmula do kit gfx/flora (relógio compartilhado).
 *
 * Perto da câmera a palmeira troca de malha (`userData.near`, ver visibility.js): cada folíolo
 * vira uma lâmina dobrada na nervura, com caimento próprio, e o estipe ganha anéis em relevo.
 * Copas e arbustos fazem o mesmo com folhas soltas recortadas de foto (folhas.webp).
 *
 * Sombra: o índice da malha põe primeiro o tronco e a parte da copa que projeta sombra.
 * `shadowSubset` recorta o draw range e a contagem de instâncias só no passe de sombra.
 */
import * as THREE from 'three';
import { seeded, lerp, clamp } from '../../shared/gfx/core.js';
import { wind } from '../../shared/gfx/flora.js';
import { warpZ, bandScale, bandGone } from './config.js';

const SIZE = 1024;
// [x, y, largura, altura] em pixels do atlas; v cresce para baixo (textura sem flipY)
const CELL = {
    imperial: [0, 0, 1024, 256],
    coco: [0, 256, 768, 192],
    barkPalm: [768, 256, 64, 192],
    barkTree: [832, 256, 64, 192],
    shaft: [896, 256, 64, 192],
    husk: [960, 256, 64, 192],
    amendoeira: [0, 448, 256, 256],
    oiti: [256, 448, 256, 256],
    ipeAmarelo: [512, 448, 256, 256],
    ipeRosa: [768, 448, 256, 256],
    arbusto: [0, 704, 256, 256],
    florVermelha: [256, 704, 256, 256],
    florAmarela: [512, 704, 256, 256],
    florBranca: [768, 704, 256, 256],
    // superfícies opacas da malha detalhada
    lamina: [0, 960, 128, 64],
    laminaSeca: [128, 960, 128, 64],
    fibra: [256, 960, 64, 64],
    petala: [320, 960, 64, 64],
    coco3d: [384, 960, 128, 64],
    // folhas soltas da malha de perto
    folha: [512, 960, 128, 64],
    folhaClara: [640, 960, 128, 64],
    folhaVelha: [768, 960, 128, 64],
    folhaOiti: [896, 960, 128, 64]
};
let res = 2;
let barkPhoto = null;
let leafPhoto = null;
// folhas.webp: [x, y, largura, altura] de cada recorte; a base da folha fica à esquerda
const LEAF = {
    folha: [0, 0, 256, 128], escura: [256, 0, 256, 128], folhaVelha: [512, 0, 256, 128], folhaClara: [768, 0, 256, 128],
    cinza: [0, 128, 256, 128], folhaOiti: [256, 128, 256, 128], petala: [512, 128, 128, 128]
};
const tinted = new Map();
/** Recorte da foto multiplicado por uma cor [r, g, b] em 0..1. */
function leafSprite(name, rgb) {
    const id = `${name}:${rgb.map((v) => Math.round(v * 14)).join()}`;
    let c = tinted.get(id);
    if (c) return c;
    const [x, y, w, h] = LEAF[name];
    c = document.createElement('canvas');
    c.width = w / 2;
    c.height = h / 2;
    const g = c.getContext('2d');
    g.drawImage(leafPhoto, x, y, w, h, 0, 0, w / 2, h / 2);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = `rgb(${rgb.map((v) => Math.min(255, v * 255) | 0).join()})`;
    g.fillRect(0, 0, w / 2, h / 2);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(leafPhoto, x, y, w, h, 0, 0, w / 2, h / 2);
    tinted.set(id, c);
    return c;
}
/** Fotos de casca (palmeira à esquerda, tronco lenhoso à direita), de folhas e resolução do atlas. */
export async function loadFlora(low) {
    res = low ? 1 : 2;
    const photo = async (file) => {
        const img = new Image();
        img.src = new URL(`../assets/piso/${file}`, import.meta.url).href;
        try {
            await img.decode();
            return img;
        } catch (err) {
            console.warn('Orla: flora sem a foto', file, err);
            return null;
        }
    };
    [barkPhoto, leafPhoto] = await Promise.all([photo('casca.webp'), photo('folhas.webp')]);
}
const cellUV = (name, u, v, pad = 1.5) => {
    const [x, y, w, h] = CELL[name];
    return [(x + pad + u * (w - 2 * pad)) / SIZE, (y + pad + v * (h - 2 * pad)) / SIZE];
};

function drawFrond(g, name, { pairs, hue, sat, light, droop, thin }) {
    const [x0, y0, w, h] = CELL[name];
    const rnd = seeded(name.length * 77 + pairs);
    const mid = y0 + h / 2;
    g.save();
    g.beginPath();
    g.rect(x0, y0, w, h);
    g.clip();
    // folíolos em três camadas, da sombra para a luz; entre eles sobra céu, como na folha real
    for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < pairs; i++) {
            const t = (i + layer / 3) / pairs;
            const x = x0 + 8 + t * (w - 34);
            const reach = Math.pow(Math.sin(Math.PI * clamp(0.07 + t * 0.89, 0, 1)), 0.5);
            for (const s of [1, -1]) {
                if (rnd() < 0.05) continue;
                const len = reach * (h / 2 - 3) * (0.74 + rnd() * 0.26);
                const sweep = len * (0.34 + t * 0.62) + (rnd() - 0.3) * 13;
                const l = light - 7 + layer * 6 + (rnd() - 0.5) * 9;
                const half = thin * (0.7 + rnd() * 0.5) * (0.6 + 0.4 * reach);
                const bow = droop + (rnd() - 0.5) * 0.16;
                const tip = [x + sweep, mid + s * len];
                const c = [x + sweep * 0.3, mid + s * len * bow];
                const dry = rnd() < 0.05;
                g.fillStyle = dry ? `hsl(${46 + rnd() * 10}, 34%, ${l + 14}%)` : `hsl(${hue + (rnd() - 0.5) * 18}, ${sat + (rnd() - 0.5) * 14}%, ${l}%)`;
                g.beginPath();
                g.moveTo(x - half, mid);
                g.quadraticCurveTo(c[0] - half, c[1], tip[0], tip[1]);
                g.quadraticCurveTo(c[0] + half, c[1], x + half, mid);
                g.fill();
                // metade iluminada da lâmina, do lado de cima da nervura
                g.fillStyle = `hsla(${hue - 10}, ${sat - 4}%, ${l + 15}%, 0.5)`;
                g.beginPath();
                g.moveTo(x, mid);
                g.quadraticCurveTo(c[0], c[1], tip[0], tip[1]);
                g.quadraticCurveTo(c[0] + half, c[1], x + half, mid);
                g.fill();
            }
        }
    }
    const rachis = g.createLinearGradient(x0, 0, x0 + w, 0);
    rachis.addColorStop(0, '#93985a');
    rachis.addColorStop(1, '#55702f');
    g.fillStyle = rachis;
    g.beginPath();
    g.moveTo(x0, mid - 4);
    g.lineTo(x0 + w - 24, mid - 1);
    g.lineTo(x0 + w - 24, mid + 1);
    g.lineTo(x0, mid + 4);
    g.fill();
    g.restore();
}

/** Tufos de folhas em roseta (as folhas da amendoeira e do oiti saem da ponta do galho). */
function drawCluster(g, name, { rosettes, leaves, len, wid, hue, sat, light, seed, flowers = 0, petal = null, red = 0, photos = ['folha', 'escura'], tint = [1, 1, 1] }) {
    const [x0, y0] = CELL[name];
    const rnd = seeded(seed);
    const leaf = (cx, cy, a, L, W, l, warm) => {
        g.save();
        g.translate(cx, cy);
        g.rotate(a);
        if (leafPhoto) {
            const k = 0.62 + (l / light) * 0.38;
            g.drawImage(leafSprite(warm ? 'folhaVelha' : rnd.pick(photos), warm ? [k, k * 0.62, k * 0.5] : tint.map((v) => clamp(v * k, 0, 1))), 0, -W * 1.05, L * 1.08, W * 2.1);
            g.restore();
            return;
        }
        g.fillStyle = warm
            ? `hsl(${14 + rnd() * 22}, 62%, ${l + 8}%)`
            : `hsl(${hue + (rnd() - 0.5) * 18}, ${sat + (rnd() - 0.5) * 12}%, ${l}%)`;
        g.beginPath();
        // obovada: mais larga perto da ponta
        g.moveTo(0, 0);
        g.bezierCurveTo(L * 0.35, -W * 0.45, L * 0.78, -W * 1.15, L, 0);
        g.bezierCurveTo(L * 0.78, W * 1.15, L * 0.35, W * 0.45, 0, 0);
        g.fill();
        if (!warm) {
            g.fillStyle = `hsla(${hue - 12}, ${sat}%, ${l + 11}%, 0.55)`;
            g.beginPath();
            g.moveTo(0, 0);
            g.bezierCurveTo(L * 0.35, -W * 0.45, L * 0.78, -W * 1.15, L, 0);
            g.fill();
        }
        g.strokeStyle = `hsla(${hue - 14}, 38%, ${l + 13}%, 0.55)`;
        g.lineWidth = Math.max(0.7, W * 0.12);
        g.beginPath();
        g.moveTo(L * 0.08, 0);
        g.lineTo(L * 0.92, 0);
        g.stroke();
        g.restore();
    };
    const c = 128;
    for (let pass = 0; pass < 3; pass++) {
        // a camada de baixo fica na sombra da seguinte
        if (pass) {
            g.save();
            g.beginPath();
            g.rect(x0, y0, 256, 256);
            g.clip();
            g.globalCompositeOperation = 'source-atop';
            g.fillStyle = 'rgba(8,16,4,0.34)';
            g.fillRect(x0, y0, 256, 256);
            g.restore();
        }
        for (let i = 0; i < rosettes; i++) {
            const a = rnd() * 6.283;
            const r = Math.sqrt(rnd()) * (118 - len);
            const cx = x0 + c + Math.cos(a) * r;
            const cy = y0 + c + Math.sin(a) * r;
            const turn = rnd() * 6.283;
            const warm = rnd() < red;
            for (let k = 0; k < leaves; k++) {
                const la = turn + (k / leaves) * 6.283 + (rnd() - 0.5) * 0.5;
                leaf(cx, cy, la, len * (0.72 + rnd() * 0.38), wid * (0.8 + rnd() * 0.4), light - 13 + pass * 8 + (rnd() - 0.5) * 11, warm);
            }
        }
    }
    for (let i = 0; i < flowers; i++) {
        const a = rnd() * 6.283;
        const r = Math.sqrt(rnd()) * 108;
        const cx = x0 + c + Math.cos(a) * r;
        const cy = y0 + c + Math.sin(a) * r;
        const s = 4.2 + rnd() * 3.4;
        const shade = 0.78 + rnd() * 0.3;
        if (leafPhoto) {
            g.save();
            g.translate(cx, cy);
            g.rotate(a);
            g.scale(1, 0.55 + rnd() * 0.45);
            g.drawImage(leafSprite('petala', petal.map((v) => clamp((v / 255) * shade * 1.06, 0, 1))), -s * 1.7, -s * 1.7, s * 3.4, s * 3.4);
            g.restore();
            continue;
        }
        g.fillStyle = `rgb(${petal.map((v) => Math.min(255, v * shade) | 0).join(',')})`;
        for (let k = 0; k < 5; k++) {
            const pa = a + (k / 5) * 6.283;
            g.beginPath();
            g.ellipse(cx + Math.cos(pa) * s * 0.7, cy + Math.sin(pa) * s * 0.7, s * 0.72, s * 0.5, pa, 0, 6.283);
            g.fill();
        }
        g.fillStyle = `rgba(${petal[0] * 0.55 | 0},${petal[1] * 0.45 | 0},${petal[2] * 0.3 | 0},0.8)`;
        g.beginPath();
        g.arc(cx, cy, s * 0.26, 0, 6.283);
        g.fill();
    }
}

function drawBarks(g) {
    const rnd = seeded(515);
    const strip = (name, paint) => {
        const [x, y, w, h] = CELL[name];
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        paint(x, y, w, h);
        g.restore();
    };
    const photo = (sx, x, y, w, h, wash) => {
        g.drawImage(barkPhoto, sx, 0, 256, 768, x, y, w, h);
        g.fillStyle = wash;
        g.fillRect(x, y, w, h);
    };
    // imperial: estipe cinza-claro, liso, com anéis tênues e manchas de líquen
    strip('barkPalm', (x, y, w, h) => {
        if (barkPhoto) return photo(0, x, y, w, h, 'rgba(176,172,160,0.34)');
        g.fillStyle = '#a9a394';
        g.fillRect(x, y, w, h);
        for (let i = 0; i < 34; i++) {
            g.fillStyle = `rgba(${rnd() < 0.5 ? '78,74,64' : '196,192,180'},${0.05 + rnd() * 0.1})`;
            g.fillRect(x, y + rnd() * h, w, 1 + rnd() * 2.4);
        }
        for (let i = 0; i < 46; i++) {
            g.fillStyle = `rgba(${rnd() < 0.55 ? '92,96,78' : '205,202,192'},${0.06 + rnd() * 0.12})`;
            g.beginPath();
            g.ellipse(x + rnd() * w, y + rnd() * h, 3 + rnd() * 9, 2 + rnd() * 6, 0, 0, 6.283);
            g.fill();
        }
    });
    strip('barkTree', (x, y, w, h) => {
        if (barkPhoto) return photo(256, x, y, w, h, 'rgba(96,84,70,0.22)');
        g.fillStyle = '#6d5f4e';
        g.fillRect(x, y, w, h);
        for (let i = 0; i < 120; i++) {
            g.strokeStyle = rnd() < 0.6 ? `rgba(38,31,24,${0.2 + rnd() * 0.35})` : `rgba(158,146,126,${0.12 + rnd() * 0.25})`;
            g.lineWidth = 0.8 + rnd() * 2;
            const px = x + rnd() * w;
            const py = y + rnd() * h;
            g.beginPath();
            g.moveTo(px, py);
            g.quadraticCurveTo(px + (rnd() - 0.5) * 9, py + 12, px + (rnd() - 0.5) * 8, py + 20 + rnd() * 26);
            g.stroke();
        }
    });
    strip('shaft', (x, y, w, h) => {
        const gr = g.createLinearGradient(0, y, 0, y + h);
        gr.addColorStop(0, '#5f8238');
        gr.addColorStop(1, '#8a9a55');
        g.fillStyle = gr;
        g.fillRect(x, y, w, h);
        for (let i = 0; i < 22; i++) {
            g.fillStyle = `rgba(48,68,26,${0.06 + rnd() * 0.1})`;
            g.fillRect(x + rnd() * w, y, 1 + rnd() * 2, h);
        }
    });
    strip('husk', (x, y, w, h) => {
        g.fillStyle = '#7b7038';
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(60,74,28,0.4)';
        g.fillRect(x, y, w, h * 0.5);
    });
    // lâmina do folíolo: nervura clara no meio, estrias finas ao longo do comprimento
    const blade = (name, base, vein, spread) => strip(name, (x, y, w, h) => {
        g.fillStyle = base;
        g.fillRect(x, y, w, h);
        for (let i = 0; i < 90; i++) {
            g.fillStyle = `rgba(${rnd() < 0.5 ? spread[0] : spread[1]},${0.08 + rnd() * 0.14})`;
            g.fillRect(x + rnd() * w - 40, y + rnd() * h, 40 + rnd() * 120, 0.6 + rnd() * 1.6);
        }
        g.fillStyle = vein;
        g.fillRect(x, y + h / 2 - 1.6, w, 3.2);
    });
    blade('lamina', '#53702e', 'rgba(186,196,112,0.75)', ['28,46,14', '150,172,82']);
    blade('laminaSeca', '#8d7449', 'rgba(196,172,120,0.7)', ['66,48,26', '190,164,112']);
    for (const name of ['folha', 'folhaClara', 'folhaVelha', 'folhaOiti', 'petala']) {
        const [x, y, w, h] = CELL[name];
        if (leafPhoto) g.drawImage(leafPhoto, ...LEAF[name], x + 1, y + 1, w - 2, h - 2);
    }
    blade('fibra', '#8a7350', 'rgba(110,88,56,0.4)', ['58,42,24', '184,158,112']);
    strip('coco3d', (x, y, w, h) => {
        const gr = g.createLinearGradient(x, 0, x + w, 0);
        gr.addColorStop(0, '#7d8a35');
        gr.addColorStop(0.6, '#93963f');
        gr.addColorStop(1, '#a08a4a');
        g.fillStyle = gr;
        g.fillRect(x, y, w, h);
        for (let i = 0; i < 20; i++) {
            g.fillStyle = `rgba(74,62,28,${0.06 + rnd() * 0.12})`;
            g.fillRect(x + rnd() * w, y + rnd() * h, 6 + rnd() * 30, 1 + rnd() * 2);
        }
    });
}

/**
 * Mipmaps próprios: a média ponderada pelo alfa evita franja preta e o reforço de 14 % por
 * nível mantém a cobertura da copa ao longe (a média simples deixaria as árvores ralas).
 */
function mipChain(base) {
    let n = SIZE * res;
    const out = [{ data: base, width: n, height: n }];
    let src = base;
    while (n > 1) {
        const m = n >> 1;
        const dst = new Uint8Array(m * m * 4);
        const frondRows = (m * 448) / SIZE;
        for (let y = 0; y < m; y++) {
            for (let x = 0; x < m; x++) {
                const a = (y * 2 * n + x * 2) * 4;
                const b = a + 4;
                const c = a + n * 4;
                const d = c + 4;
                const wa = src[a + 3] + 1;
                const wb = src[b + 3] + 1;
                const wc = src[c + 3] + 1;
                const wd = src[d + 3] + 1;
                const sum = wa + wb + wc + wd;
                const o = (y * m + x) * 4;
                for (let k = 0; k < 3; k++) {
                    dst[o + k] = (src[a + k] * wa + src[b + k] * wb + src[c + k] * wc + src[d + k] * wd) / sum;
                }
                // folha de palmeira guarda os vãos entre folíolos; copa e cartão de arbusto fecham ao longe
                dst[o + 3] = Math.min(255, (sum - 4) * (y < frondRows ? 0.262 : 0.285));
            }
        }
        out.push({ data: dst, width: m, height: m });
        src = dst;
        n = m;
    }
    return out;
}

function atlasTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE * res;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(res, res);
    drawFrond(g, 'imperial', { pairs: 74, hue: 88, sat: 34, light: 27, droop: 0.6, thin: 1.9 });
    drawFrond(g, 'coco', { pairs: 56, hue: 78, sat: 40, light: 30, droop: 0.54, thin: 2 });
    drawBarks(g);
    drawCluster(g, 'amendoeira', { rosettes: 15, leaves: 8, len: 31, wid: 8.5, hue: 84, sat: 38, light: 32, seed: 41, red: 0.012, photos: ['folha', 'escura', 'folha', 'folhaClara'] });
    drawCluster(g, 'oiti', { rosettes: 40, leaves: 7, len: 19, wid: 4.6, hue: 92, sat: 32, light: 28, seed: 42, photos: ['folhaOiti', 'escura'], tint: [0.8, 0.86, 0.7] });
    drawCluster(g, 'ipeAmarelo', { rosettes: 12, leaves: 6, len: 18, wid: 5, hue: 90, sat: 36, light: 26, seed: 43, flowers: 210, petal: [246, 196, 34] });
    drawCluster(g, 'ipeRosa', { rosettes: 11, leaves: 6, len: 18, wid: 5, hue: 94, sat: 34, light: 25, seed: 44, flowers: 200, petal: [226, 122, 172] });
    drawCluster(g, 'arbusto', { rosettes: 46, leaves: 6, len: 17, wid: 4.6, hue: 94, sat: 40, light: 33, seed: 45 });
    drawCluster(g, 'florVermelha', { rosettes: 40, leaves: 6, len: 17, wid: 4.6, hue: 96, sat: 38, light: 31, seed: 46, flowers: 62, petal: [214, 44, 62] });
    drawCluster(g, 'florAmarela', { rosettes: 40, leaves: 6, len: 17, wid: 4.6, hue: 92, sat: 40, light: 33, seed: 47, flowers: 66, petal: [244, 196, 48] });
    drawCluster(g, 'florBranca', { rosettes: 40, leaves: 6, len: 17, wid: 4.6, hue: 98, sat: 34, light: 32, seed: 48, flowers: 60, petal: [246, 242, 232] });

    const px = new Uint8Array(g.getImageData(0, 0, SIZE * res, SIZE * res).data.buffer);
    // sob alfa zero o canvas guarda preto: troca pelo verde médio para não escurecer a borda
    for (let i = 0; i < px.length; i += 4) {
        if (px[i + 3] === 0) {
            px[i] = 62;
            px[i + 1] = 84;
            px[i + 2] = 40;
        }
    }
    const t = new THREE.DataTexture(px, SIZE * res, SIZE * res, THREE.RGBAFormat);
    t.mipmaps = mipChain(px);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = false;
    t.anisotropy = res > 1 ? 4 : 2;
    t.needsUpdate = true;
    return t;
}

let material = null;
/**
 * Material único da flora. Com `hole` (uniforme vec2 [x0, x1]) devolve a variante da camada
 * distante: a planta cuja base cai no intervalo some no vértice (ali os setores já têm as suas).
 */
export function floraMaterial(hole = null) {
    if (material && !hole) return material;
    const m = new THREE.MeshLambertMaterial({
        map: atlasTexture(), vertexColors: true, side: THREE.DoubleSide,
        alphaTest: 0.46, alphaToCoverage: true
    });
    m.name = hole ? 'orlaFloraFar' : 'orlaFlora';
    if (!hole) material = m;
    m.onBeforeCompile = (sh) => {
        if (hole) {
            sh.uniforms.uHole = hole;
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nuniform vec2 uHole;')
                .replace('#include <project_vertex>', `#include <project_vertex>
                    if (instanceMatrix[3].x > uHole.x && instanceMatrix[3].x < uHole.y) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
        }
        sh.uniforms.uWindTime = wind.uWindTime;
        sh.uniforms.uWindStrength = wind.uWindStrength;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute float aWind;
                uniform float uWindTime;
                uniform float uWindStrength;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vec3 gfxIP = instanceMatrix[3].xyz;
                {
                    // copa de cada exemplar: lóbulos por direção, falhas de altura e folhas que pendem mais
                    float own = fract(sin(dot(floor(gfxIP.xz * 20.0), vec2(12.9898, 78.233)) * 0.01) * 43758.5453) * 6.2832;
                    float r = length(transformed.xz), a = atan(transformed.z, transformed.x + 1e-5);
                    float leaf = smoothstep(0.12, 0.7, r) * step(0.2, aWind);
                    transformed.xz *= 1.0 + leaf * (0.13 * sin(a * 2.0 + own) + 0.08 * sin(a * 5.0 + own * 3.0));
                    transformed.y += leaf * min(r, 4.0) * (0.07 * sin(a * 3.0 + own * 2.0) + 0.05 * sin(a * 7.0 + own * 5.0) - 0.02);
                }
                float gfxPh = gfxIP.x * 0.37 + gfxIP.z * 0.23;
                float gfxW = aWind * uWindStrength;
                transformed.x += (sin(uWindTime * 1.3 + gfxPh + transformed.y * 0.25) * 0.2
                    + sin(uWindTime * 3.1 + gfxPh * 2.0 + transformed.z * 1.7) * 0.05) * gfxW;
                transformed.z += cos(uWindTime * 1.1 + gfxPh * 1.3 + transformed.x * 0.3) * 0.15 * gfxW;
                transformed.y -= abs(sin(uWindTime * 1.3 + gfxPh)) * 0.06 * gfxW;`);
        sh.fragmentShader = sh.fragmentShader
            // a normal aponta para fora da copa: vale igual para as duas faces do cartão
            .replace('#include <normal_fragment_begin>', `
                float faceDirection = 1.0;
                vec3 normal = normalize(vNormal);
                vec3 nonPerturbedNormal = normal;`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                #if NUM_DIR_LIGHTS > 0
                    float gfxBack = pow(max(0.0, -dot(normal, directLight.direction)), 0.8);
                    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.3, 1.35, 0.42)
                        * directLight.color * (gfxBack * 0.72 * RECIPROCAL_PI * vFoliage);
                #endif`)
            .replace('#include <common>', '#include <common>\nvarying float vFoliage;');
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vFoliage;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoliage = step(0.2, aWind);');
    };
    m.customProgramCacheKey = () => m.name;
    return m;
}

/** Acumula peças indexadas num único buffer. `shade` multiplica a cor do atlas. */
export class PlantBuilder {
    constructor() {
        this.pos = [];
        this.nor = [];
        this.uv = [];
        this.col = [];
        this.wind = [];
        this.cast = [];
        this.rest = [];
    }

    vert(x, y, z, nx, ny, nz, uv, shade, w) {
        this.pos.push(x, y, z);
        this.nor.push(nx, ny, nz);
        this.uv.push(uv[0], uv[1]);
        if (typeof shade === 'number') this.col.push(shade, shade, shade);
        else this.col.push(shade[0], shade[1], shade[2]);
        this.wind.push(w);
        return this.pos.length / 3 - 1;
    }

    tube(points, radii, cell, { segs = 8, w0 = 0, w1 = 0, repeat = 1, shade0 = 1, shade1 = 1, cast = true, sway = false } = {}) {
        const t = new THREE.Vector3();
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        const rows = [];
        const n = points.length;
        for (let i = 0; i < n; i++) {
            const p = points[i];
            t.subVectors(points[Math.min(i + 1, n - 1)], points[Math.max(i - 1, 0)]).normalize();
            a.set(Math.abs(t.x) > 0.9 ? 0 : 1, 0, Math.abs(t.x) > 0.9 ? 1 : 0).cross(t).normalize();
            b.crossVectors(t, a);
            const k = i / (n - 1);
            // vai e volta na célula do atlas: repete a casca sem emenda visível
            const m = (k * repeat) % 2;
            const v = m > 1 ? 2 - m : m;
            const row = [];
            for (let s = 0; s <= segs; s++) {
                const g = (s / segs) * Math.PI * 2;
                const nx = a.x * Math.cos(g) + b.x * Math.sin(g);
                const ny = a.y * Math.cos(g) + b.y * Math.sin(g);
                const nz = a.z * Math.cos(g) + b.z * Math.sin(g);
                row.push(this.vert(p.x + nx * radii[i], p.y + ny * radii[i], p.z + nz * radii[i], nx, ny, nz,
                    cellUV(cell, Math.abs((s / segs) * 2 - 1), v), lerp(shade0, shade1, k), sway ? lerp(w0, w1, k * k) : Math.min(0.19, lerp(w0, w1, k))));
            }
            rows.push(row);
        }
        const idx = cast ? this.cast : this.rest;
        for (let i = 0; i < n - 1; i++) {
            for (let s = 0; s < segs; s++) {
                const p0 = rows[i][s];
                const p1 = rows[i + 1][s];
                idx.push(p0, p1, rows[i][s + 1], rows[i][s + 1], p1, rows[i + 1][s + 1]);
            }
        }
    }

    /** Folha de palmeira: ráquis arqueada e folíolos caídos em V invertido. */
    frond(cell, origin, { length, width, lift, droop, yaw, fold, shade, twist = 0, segs = 6 }) {
        const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const p = origin.clone();
        let ang = lift;
        let prev = null;
        for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            if (i) {
                ang -= (droop * (0.35 + t * 1.5)) / segs;
                p.addScaledVector(dir, (Math.cos(ang) * length) / segs).y += (Math.sin(ang) * length) / segs;
            }
            const upX = -dir.x * Math.sin(ang);
            const upY = Math.cos(ang);
            const upZ = -dir.z * Math.sin(ang);
            const w = width * 0.5;
            const roll = twist * t;
            const row = [];
            for (const s of [-1, 0, 1]) {
                const drop = Math.abs(s) * w * fold + s * w * roll;
                const out = s * w * Math.sqrt(Math.max(0.1, 1 - fold * fold * 0.6));
                const gain = (0.62 + 0.38 * Math.min(1, t * 2.4)) * (s === 0 ? 0.9 : 1);
                const k = typeof shade === 'number' ? shade * gain : shade.map((v) => v * gain);
                row.push(this.vert(
                    p.x + side.x * out - upX * drop, p.y + side.y * out - upY * drop, p.z + side.z * out - upZ * drop,
                    upX * 0.55 + side.x * s * 0.42, upY * 0.55 + 0.42, upZ * 0.55 + side.z * s * 0.42,
                    cellUV(cell, t, s * 0.5 + 0.5), k, 0.22 + t * t * 0.78
                ));
            }
            if (prev) {
                for (const j of [0, 1]) this.cast.push(prev[j], prev[j + 1], row[j], prev[j + 1], row[j + 1], row[j]);
            }
            prev = row;
        }
    }

    /**
     * Folha de palmeira com folíolos individuais. Cada um sai da ráquis em V, a ~70° na base e
     * ~30° na ponta, e verga pelo próprio peso: queda = comprimento · (0,25 + 0,45 · idade) · s².
     */
    leafy(origin, { length, width, lift, droop, yaw, fold, shade, twist = 0, pairs = 34, dry = false, age = 0.5, rnd }) {
        const dir = V(Math.sin(yaw), 0, Math.cos(yaw));
        const side = V(Math.cos(yaw), 0, -Math.sin(yaw));
        const steps = 10;
        const spine = [origin.clone()];
        const angs = [lift];
        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const ang = angs[i - 1] - (droop * (0.35 + t * 1.5)) / steps;
            angs.push(ang);
            spine.push(spine[i - 1].clone().addScaledVector(dir, (Math.cos(ang) * length) / steps).add(V(0, (Math.sin(ang) * length) / steps, 0)));
        }
        this.tube(spine, spine.map((_, i) => lerp(0.036, 0.006, i / steps)), dry ? 'fibra' : 'lamina', { segs: 3, w0: 0.22, w1: 1, sway: true, shade0: shade * 1.25, shade1: shade });
        const cell = dry ? 'laminaSeca' : 'lamina';
        const p = V(0, 0, 0), up = V(0, 0, 0), along = V(0, 0, 0), out = V(0, 0, 0), a = V(0, 0, 0), wide = V(0, 0, 0);
        for (let i = 0; i < pairs; i++) {
            const t = 0.13 + 0.87 * ((i + 0.5) / pairs);
            const f = t * steps;
            const k = Math.min(steps - 1, Math.floor(f));
            p.lerpVectors(spine[k], spine[k + 1], f - k);
            const ang = lerp(angs[k], angs[k + 1], f - k);
            along.copy(dir).multiplyScalar(Math.cos(ang)).y = Math.sin(ang);
            up.copy(dir).multiplyScalar(-Math.sin(ang)).y = Math.cos(ang);
            const reach = Math.pow(Math.sin(Math.PI * clamp(0.1 + t * 0.84, 0, 1)), 0.55) * width * 0.62;
            const w0 = 0.22 + t * t * 0.78;
            for (const s of [-1, 1]) {
                if (rnd() < 0.04) continue;
                const len = reach * (0.82 + rnd() * 0.3);
                const lean = lerp(1.2, 0.55, t) + (rnd() - 0.5) * 0.22;
                const dip = fold * 0.55 - s * twist * t * 0.8 + (rnd() - 0.5) * 0.3;
                out.copy(side).multiplyScalar(s * Math.cos(dip)).addScaledVector(up, -Math.sin(dip));
                a.copy(along).multiplyScalar(Math.cos(lean)).addScaledVector(out, Math.sin(lean)).normalize();
                wide.crossVectors(a, up).normalize().multiplyScalar(lerp(0.027, 0.02, t));
                const sag = len * (0.25 + 0.45 * age) * (0.8 + rnd() * 0.5);
                const l = shade * (0.78 + rnd() * 0.4) * (0.7 + 0.3 * Math.min(1, t * 2.4));
                const nx = up.x * 0.55 + side.x * s * 0.42, ny = up.y * 0.55 + 0.42, nz = up.z * 0.55 + side.z * s * 0.42;
                const at = (q, w, v) => this.vert(p.x + a.x * len * q + wide.x * w, p.y + a.y * len * q + wide.y * w - sag * q * q, p.z + a.z * len * q + wide.z * w,
                    nx + wide.x * w * 14, ny + wide.y * w * 14, nz + wide.z * w * 14, cellUV(cell, q, v), l * (0.86 + 0.28 * q), Math.min(1, w0 + q * 0.12));
                const r0 = [at(0, -0.6, 0.1), at(0, 0.6, 0.9)];
                const r1 = [at(0.5, -1, 0), at(0.5, 1, 1)];
                const tip = at(1, 0, 0.5);
                this.cast.push(r0[0], r0[1], r1[0], r0[1], r1[1], r1[0], r1[0], r1[1], tip);
            }
        }
    }

    /** Cartão octogonal de folhas. `n` é o eixo do cartão; a normal de luz vem do volume. */
    card(cell, x, y, z, size, rx, ry, spin, lit, cast) {
        const e = new THREE.Euler(rx, ry, spin, 'YXZ');
        const q = new THREE.Quaternion().setFromEuler(e);
        const v = new THREE.Vector3();
        const first = this.pos.length / 3;
        for (let k = 0; k < 8; k++) {
            const a = (k + 0.5) * (Math.PI / 4);
            const cx = Math.cos(a) * 0.5412;
            const cy = Math.sin(a) * 0.5412;
            v.set(cx * size, cy * size, 0).applyQuaternion(q);
            const px = x + v.x;
            const py = y + v.y;
            const pz = z + v.z;
            const l = lit(px, py, pz);
            this.vert(px, py, pz, l.nx, l.ny, l.nz, cellUV(cell, cx * 0.92 + 0.5, cy * 0.92 + 0.5, 0), l.shade, l.wind);
        }
        const idx = cast ? this.cast : this.rest;
        for (let k = 1; k < 7; k++) idx.push(first, first + k, first + k + 1);
    }

    /** Folha solta dobrada na nervura: 4 triângulos. `yaw` e `pitch` dão a direção da ponta. */
    leaf(cell, x, y, z, { len, wid, yaw, pitch, roll = 0, fold = 0.22, lit, tone = 1, sag = 0.12 }) {
        const cp = Math.cos(pitch);
        const dx = Math.sin(yaw) * cp;
        const dy = Math.sin(pitch);
        const dz = Math.cos(yaw) * cp;
        const c = Math.cos(roll);
        const sn = Math.sin(roll);
        // lado horizontal girado em torno do eixo da folha
        const ux = -Math.sin(yaw) * dy;
        const uy = cp;
        const uz = -Math.cos(yaw) * dy;
        const sx = Math.cos(yaw) * c + ux * sn;
        const sy = uy * sn;
        const sz = -Math.sin(yaw) * c + uz * sn;
        const first = this.pos.length / 3;
        const l = lit(x, y, z);
        const k = Array.isArray(tone) ? tone.map((v) => v * l.shade) : tone * l.shade;
        for (const t of [0, 1]) {
            for (const s of [-1, 0, 1]) {
                const o = s * wid * 0.5;
                const up = Math.abs(s) * wid * fold - t * t * len * sag;
                this.vert(x + dx * len * t + sx * o, y + dy * len * t + sy * o + up, z + dz * len * t + sz * o,
                    l.nx * 0.7 + ux * 0.45 + sx * s * 0.2, l.ny * 0.7 + uy * 0.45, l.nz * 0.7 + uz * 0.45 + sz * s * 0.2,
                    cellUV(cell, t, s * 0.5 + 0.5), k, l.wind);
            }
        }
        for (const j of [0, 1]) this.rest.push(first + j, first + j + 1, first + j + 3, first + j + 1, first + j + 4, first + j + 3);
    }

    build(height, radius) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.wind, 1));
        g.setIndex(this.cast.concat(this.rest));
        g.userData.shadowIndices = this.cast.length;
        return { geometry: g, height, radius };
    }
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * Palmeira nas duas malhas: a de sempre (folha num cartão recortado) e, com `near`, a de
 * perto, com as mesmas medidas e a mesma semente para a troca não aparecer.
 */
export function palmKit({ near = false, ...spec } = {}) {
    const kit = palmMesh(spec, false);
    if (near) kit.geometry.userData.near = palmMesh(spec, true).geometry;
    return kit;
}

function palmMesh({ kind = 'imperial', seed = 1, fronds = 17, dried = 0, gap = 0 } = {}, detail) {
    const rnd = seeded(seed * 97 + 3);
    const own = seeded(seed * 31 + 5);
    const b = new PlantBuilder();
    const royal = kind === 'imperial';
    // palmeira-imperial adulta da orla: estipe de 15 a 19 m (nas fotos, mais que o dobro do poste de 9 m)
    const H = royal ? 15 + rnd() * 4 : 7.2 + rnd() * 2;
    const lean = royal ? 0.12 : 1.1 + rnd() * 0.9;
    const la = rnd() * 6.283;
    const at = (t) => V(Math.cos(la) * lean * t * t, t * H, Math.sin(la) * lean * t * t);
    // imperial: base alargada, leve barriga no terço inferior e afinamento contínuo
    const girth = (t) => (royal
        ? 0.215 * (1 - t * 0.34) + Math.sin(Math.min(1, t * 1.7) * Math.PI) * 0.035 + Math.exp(-t * 20) * 0.13
        : 0.145 * (1 - t * 0.32) + Math.exp(-t * 15) * 0.12);
    const pts = [];
    const rad = [];
    // de perto, anel das folhas caídas a cada ~14 cm no coqueiro e ~24 cm na imperial
    const n = detail ? Math.round(H / (royal ? 0.24 : 0.14)) * 2 : royal ? 8 : 9;
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        pts.push(at(t));
        rad.push(girth(t) + (detail ? (i & 1 ? 1 : -0.4) * (royal ? 0.0025 : 0.006) * (0.6 + own() * 0.8) : 0));
    }
    b.tube(pts, rad, 'barkPalm', { segs: detail ? 14 : royal ? 10 : 9, w1: 0.1, repeat: royal ? 6 : 4, shade0: royal ? 0.92 : 0.72, shade1: royal ? 1.12 : 0.9 });
    const top = at(1);
    if (royal) {
        b.tube([top.clone().add(V(0, -0.1, 0)), top.clone().add(V(0, 0.5, 0)), top.clone().add(V(0, 1.25, 0)), top.clone().add(V(0, 1.75, 0))],
            [0.17, 0.195, 0.15, 0.08], 'shaft', { segs: detail ? 14 : 9, w0: 0.1, w1: 0.14 });
        top.y += 1.55;
    } else {
        // cacho: cocos em volta do colo das folhas, presos por pedúnculos
        const nuts = detail ? 11 : 6;
        for (let i = 0; i < nuts; i++) {
            const a = i * 2.39996 + own() * 0.5;
            const r = 0.2 + own() * 0.14;
            const c = V(top.x + Math.cos(a) * r, top.y - 0.22 - own() * 0.26, top.z + Math.sin(a) * r);
            const tilt = V(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05);
            const rows = detail ? 7 : 4;
            const line = [];
            const w = [];
            for (let k = 0; k < rows; k++) {
                const q = k / (rows - 1);
                line.push(c.clone().add(V(0, 0.14 - q * 0.28, 0)).addScaledVector(tilt, q));
                w.push(Math.max(0.012, Math.sin(Math.PI * clamp(0.04 + q * 0.92, 0, 1)) ** 0.7 * 0.108));
            }
            b.tube(line, w, 'coco3d', { segs: detail ? 10 : 6, w0: 0.12, w1: 0.12, cast: false });
            if (detail) b.tube([top.clone().add(V(0, 0.05, 0)), line[0]], [0.014, 0.01], 'fibra', { segs: 3, w0: 0.12, w1: 0.12, cast: false });
        }
        // bainhas de fibra que abraçam a base das folhas
        if (detail) b.tube([top.clone().add(V(0, -0.34, 0)), top.clone().add(V(0, -0.05, 0)), top.clone().add(V(0, 0.3, 0))], [0.115, 0.17, 0.07], 'fibra', { segs: 9, w0: 0.1, w1: 0.14, repeat: 1, shade0: 0.8, shade1: 1 });
    }
    const L = royal ? 4.1 : 4.3;
    for (let i = 0; i < fronds; i++) {
        const age = i / (fronds - 1);
        const spec = {
            length: L * (0.86 + rnd() * 0.22) * (0.82 + 0.18 * Math.min(1, age * 3)),
            width: royal ? 1.55 : 1.5,
            // folhas novas em pé no centro; as velhas pendem abaixo da horizontal
            lift: lerp(1.32, royal ? -0.2 : -0.42, Math.pow(age, 0.8)) + (rnd() - 0.5) * 0.24,
            droop: lerp(0.8, 1.7, age) + rnd() * 0.45,
            yaw: i * 2.39996 + rnd() * 0.45,
            fold: royal ? 0.62 : 0.74,
            twist: (rnd() - 0.5) * 0.9,
            shade: lerp(1.32, 0.92, age) * (0.9 + rnd() * 0.2)
        };
        // a folha mais velha já secou e pende junto ao estipe
        const dry = i >= fronds - (royal ? 1 : 2) - dried;
        // falha na copa: folhas que o vento ou a poda levaram
        if (!dry && i > 3 && Math.abs(Math.sin(i * 7.3 + seed * 2.9)) < gap) continue;
        if (dry) Object.assign(spec, { lift: -0.75 - rnd() * 0.3, droop: 0.9, length: spec.length * 0.82 });
        if (detail) b.leafy(top, { ...spec, dry, age, pairs: royal ? 40 : 34, rnd: own });
        else b.frond(royal ? 'imperial' : 'coco', top, { ...spec, shade: dry ? [spec.shade * 1.75, spec.shade * 1.2, spec.shade * 0.95] : spec.shade });
    }
    return b.build(H + L * 0.5, L);
}

export function treeKit({ near = false, ...spec } = {}) {
    const kit = treeMesh(spec, false);
    if (near) {
        kit.geometry.userData.near = treeMesh(spec, true).geometry;
        kit.geometry.userData.nearReach = 0.8;
    }
    return kit;
}

function treeMesh({ kind = 'amendoeira', cell = kind, seed = 1, density = 1 } = {}, detail) {
    const rnd = seeded(seed * 131 + 7);
    const own = seeded(seed * 17 + 9);
    const b = new PlantBuilder();
    const almond = kind === 'amendoeira';
    const ipe = kind === 'ipe';
    const trunkH = almond ? 2.9 + rnd() * 0.6 : 2.3 + rnd() * 0.5;
    const H = almond ? 7.6 + rnd() * 1.4 : ipe ? 7.4 + rnd() * 1.6 : 6.6 + rnd() * 1.2;
    const R = almond ? 4.9 + rnd() * 0.8 : 3.1 + rnd() * 0.5;
    const cy = lerp(trunkH, H, almond ? 0.45 : 0.5);
    const RY = (H - trunkH) * (almond ? 0.5 : 0.58);

    const lit = (x, y, z) => {
        const ex = x / R;
        const ey = (y - cy) / RY;
        const ez = z / R;
        const r = Math.hypot(ex, ey, ez);
        const n = V(ex, ey * 0.75 + 0.42, ez).normalize();
        const ao = lerp(0.5, 1.12, Math.pow(clamp(r, 0, 1), 1.4)) * lerp(0.78, 1.08, clamp((y - trunkH) / (H - trunkH), 0, 1));
        return { nx: n.x, ny: n.y, nz: n.z, shade: ao, wind: clamp(0.3 + (y / H) * 0.4, 0.21, 0.9) };
    };

    const tp = [];
    const tr = [];
    const sway = rnd() * 6;
    for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        tp.push(V(Math.sin(t * 2 + sway) * 0.16 * t, t * H * 0.8, Math.cos(t * 1.7 + sway) * 0.16 * t));
        tr.push((almond ? 0.27 : 0.21) * (1 - t * 0.78) + Math.exp(-t * 14) * 0.13);
    }
    b.tube(tp, tr, 'barkTree', { segs: detail ? 14 : 8, w1: 0.1, repeat: 5, shade0: 1.05, shade1: 0.6 });

    const spots = [];
    const tiers = almond ? 3 : 2;
    for (let t = 0; t < tiers; t++) {
        const y0 = lerp(trunkH, H * 0.78, t / (tiers - 1));
        const reach = R * (almond ? lerp(0.98, 0.52, t / (tiers - 1)) : lerp(0.86, 0.62, t));
        const arms = almond ? 6 - t : 5;
        for (let k = 0; k < arms; k++) {
            const a = (k / arms) * 6.283 + t * 0.6 + rnd() * 0.45;
            const rise = almond ? 0.1 + rnd() * 0.14 : 0.5 + rnd() * 0.35;
            const pts = [];
            const rad = [];
            for (let i = 0; i <= 4; i++) {
                const s = i / 4;
                const r = reach * s;
                pts.push(V(Math.cos(a) * r + (rnd() - 0.5) * 0.12, y0 + r * rise + Math.sin(s * Math.PI) * 0.2, Math.sin(a) * r + (rnd() - 0.5) * 0.12));
                rad.push((almond ? 0.11 : 0.085) * (1 - s * 0.8));
            }
            b.tube(pts, rad, 'barkTree', { segs: detail ? 8 : 5, w0: 0.05, w1: 0.18, repeat: 3, shade0: 0.7, shade1: 0.55, cast: t === 0 });
            for (let i = 2; i <= 4; i++) spots.push({ p: pts[i], tip: i / 4 });
        }
    }
    // casca da copa em espiral de Fibonacci: fecha a silhueta sem empilhar cartões no miolo
    const shell = Math.round((almond ? 48 : ipe ? 32 : 48) * density);
    for (let i = 0; i < shell; i++) {
        const u = (i + 0.5) / shell;
        const phi = i * 2.39996;
        const yn = lerp(-0.35, 0.98, u);
        const rr = Math.sqrt(Math.max(0, 1 - yn * yn)) * (0.8 + rnd() * 0.16);
        spots.push({ p: V(Math.cos(phi) * rr * R, cy + yn * RY * 0.86, Math.sin(phi) * rr * R), tip: 1, shell: true });
    }
    if (detail) return crown(b, own, spots, { almond, ipe, cell, R, RY, cy, H, lit });
    const size = almond ? 1.95 : ipe ? 1.6 : 1.75;
    spots.forEach(({ p, tip, shell: out }, i) => {
        if (ipe && !out && rnd() < 0.3) return;
        const s = size * (0.78 + rnd() * 0.42) * (0.8 + tip * 0.2);
        // chapéu-de-sol: folhas deitadas em andares; os demais seguem a superfície da copa
        const n = V(p.x / R, (p.y - cy) / RY, p.z / R).normalize();
        const rx = almond ? -0.95 + (rnd() - 0.5) * 0.9 : -Math.asin(clamp(n.y, -1, 1)) + (rnd() - 0.5) * 0.7;
        const ry = Math.atan2(n.x, n.z) + (rnd() - 0.5) * 0.8;
        b.card(cell, p.x, p.y + (almond ? 0.12 : 0), p.z, s, rx, ry, rnd() * 6.283, lit, true);
        if (!out) b.card(cell, p.x + (rnd() - 0.5) * 0.5, p.y + 0.2, p.z + (rnd() - 0.5) * 0.5, s * 0.92, -0.35 + rnd() * 0.5, rnd() * 6.283, rnd() * 6.283, lit, false);
    });
    return b.build(H, R);
}

/**
 * Silhuetas para a camada distante (ver far.js): palmeira-imperial com tronco de 3 faces e
 * 7 folhas de 2 lances (68 triângulos) e árvore de copa larga com 7 cartões (48 triângulos).
 * De perto os setores usam os kits completos.
 */
export function farKit(kind = 'palm') {
    const b = new PlantBuilder();
    if (kind === 'palm') {
        const H = 17;
        b.tube([V(0, 0, 0), V(0.03, H * 0.5, 0), V(0.1, H, 0)], [0.3, 0.22, 0.17], 'barkPalm', { segs: 3, repeat: 5, shade0: 0.86, shade1: 1.1, cast: false });
        const top = V(0.1, H + 1.2, 0);
        for (let i = 0; i < 7; i++) {
            const age = i / 6;
            b.frond('imperial', top, {
                length: 4.1 * (0.86 + 0.18 * age), width: 1.7, lift: lerp(1.2, -0.1, Math.pow(age, 0.8)), droop: lerp(0.85, 1.7, age),
                yaw: i * 2.39996, fold: 0.62, shade: lerp(1.3, 0.94, age), segs: 2
            });
        }
        return b.build(H + 2, 4.1);
    }
    const H = 8.2;
    const R = 5;
    b.tube([V(0, 0, 0), V(0, H * 0.6, 0)], [0.32, 0.12], 'barkTree', { segs: 3, repeat: 3, shade0: 1.05, shade1: 0.6, cast: false });
    const lit = (x, y, z) => {
        const n = V(x / R, (y - 5.2) / 2.6 * 0.75 + 0.42, z / R).normalize();
        return { nx: n.x, ny: n.y, nz: n.z, shade: lerp(0.5, 1.02, clamp((y - 3.4) / 4, 0, 1)), wind: 0.3 };
    };
    for (let i = 0; i < 7; i++) {
        const a = i * 2.39996;
        const yn = lerp(-0.2, 0.95, (i + 0.5) / 7);
        const rr = Math.sqrt(1 - yn * yn) * 0.78 * R;
        b.card('amendoeira', Math.cos(a) * rr, 5.2 + yn * 2.3, Math.sin(a) * rr, 5.4, -1.2 + (i % 3) * 0.3, a, a * 1.7, lit, false);
    }
    return b.build(H, R);
}

/** Copa solta de Mata Atlântica, raio 1 m na origem: sem tronco, para vestir encostas. */
export function crownKit({ seed = 9, cards = 13 } = {}) {
    const rnd = seeded(seed * 97);
    const b = new PlantBuilder();
    const lit = (x, y, z) => {
        const n = V(x, y * 0.8 + 0.4, z).normalize();
        const r = Math.hypot(x, y, z);
        return { nx: n.x, ny: n.y, nz: n.z, shade: lerp(0.3, 0.92, clamp(r, 0, 1) ** 1.6) * lerp(0.6, 1.1, clamp(y * 0.7 + 0.4, 0, 1)), wind: 0.21 };
    };
    for (let i = 0; i < cards; i++) {
        const y = lerp(0.95, -0.12, i / (cards - 1));
        const rr = Math.sqrt(1 - y * y) * 0.82;
        const a = i * 2.39996;
        const p = V(Math.cos(a) * rr, y * 0.72, Math.sin(a) * rr);
        b.card(i % 4 === 3 ? 'amendoeira' : 'oiti', p.x, p.y, p.z, 1.3 + rnd() * 0.4,
            -Math.asin(clamp(y, -1, 1)) + (rnd() - 0.5) * 0.5, Math.atan2(p.x, p.z) + (rnd() - 0.5) * 0.5, rnd() * 6.283, lit, i % 2 === 0);
    }
    return b.build(1, 1);
}

/**
 * Copa de perto: cachos pequenos no miolo e, na casca, folha por folha em rosetas na ponta dos
 * ramos (chapéu-de-sol, folha de ~26 cm), em raminhos (oiti, ~13 cm) ou flores em bola (ipê).
 */
function crown(b, rnd, spots, { almond, ipe, cell, R, RY, cy, H, lit }) {
    const dark = (x, y, z) => {
        const l = lit(x, y, z);
        return { ...l, shade: l.shade * 0.82 };
    };
    const size = almond ? 1.0 : 0.82;
    const tips = [];
    const petal = cell === 'ipeAmarelo' ? [1.02, 0.78, 0.1] : [0.92, 0.42, 0.66];
    for (const { p, tip, shell } of spots) {
        const n = V(p.x / R, (p.y - cy) / RY, p.z / R).normalize();
        const puffs = shell ? 6 : 5;
        const spread = almond ? 1.25 : 0.95;
        for (let k = 0; k < puffs; k++) {
            const q = V(p.x + (rnd() - 0.5) * spread * 2, p.y + (rnd() - 0.5) * (almond ? 0.8 : 1.3), p.z + (rnd() - 0.5) * spread * 2);
            const e = Math.hypot(q.x / R, (q.y - cy) / RY, q.z / R);
            if (e > 1.02) q.set(q.x / e, cy + (q.y - cy) / e, q.z / e);
            const rx = almond ? -0.8 + (rnd() - 0.5) * 1.1 : -Math.asin(clamp(n.y, -1, 1)) + (rnd() - 0.5) * 1.1;
            b.card(cell, q.x, q.y, q.z, size * (0.75 + rnd() * 0.5), rx, Math.atan2(n.x, n.z) + (rnd() - 0.5) * 1.4, rnd() * 6.283, dark, k < 3);
            if (shell || tip > 0.6) tips.push(q);
        }
    }
    const each = almond ? 8 : ipe ? 7 : 6;
    for (const q of tips) {
        const turn = rnd() * 6.283;
        const lean = Math.atan2(q.x, q.z);
        const oy = q.y + (almond ? 0.12 : 0) + rnd() * 0.12;
        const ox = q.x + Math.sin(lean) * 0.16;
        const oz = q.z + Math.cos(lean) * 0.16;
        for (let k = 0; k < each; k++) {
            const yaw = turn + k * 2.39996;
            const age = k / each;
            if (ipe) {
                const a = 0.1 + rnd() * 0.16;
                const up = rnd() * 1.6 - 0.5;
                b.leaf('petala', ox + Math.sin(yaw) * a, oy + up * 0.14, oz + Math.cos(yaw) * a, {
                    len: 0.11 + rnd() * 0.04, wid: 0.12 + rnd() * 0.03, yaw, pitch: up, fold: 0.1, sag: 0, lit, tone: petal.map((v) => v * (0.85 + rnd() * 0.3))
                });
            } else if (almond) {
                const old = rnd() < 0.01;
                b.leaf(old ? 'folhaVelha' : rnd() < 0.3 ? 'folhaClara' : 'folha', ox, oy, oz, {
                    len: 0.21 + rnd() * 0.1, wid: 0.115 + rnd() * 0.04, yaw, pitch: lerp(0.85, -0.25, age) + (rnd() - 0.5) * 0.3, roll: (rnd() - 0.5) * 0.7, lit,
                    tone: old ? [0.8, 0.36, 0.26] : 1.05 + rnd() * 0.4
                });
            } else {
                const s = age * 0.34;
                const side = k & 1 ? 0.9 : -0.9;
                b.leaf('folhaOiti', ox + Math.sin(turn) * s, oy + 0.1 - s * 0.2, oz + Math.cos(turn) * s, {
                    len: 0.13 + rnd() * 0.05, wid: 0.06 + rnd() * 0.02, yaw: turn + side + (rnd() - 0.5) * 0.4, pitch: 0.25 + (rnd() - 0.5) * 0.7, roll: (rnd() - 0.5) * 0.8, lit,
                    tone: [0.72 + rnd() * 0.2, 0.86 + rnd() * 0.2, 0.56]
                });
            }
        }
    }
    return b.build(H, R);
}

export function shrubKit({ near = false, ...spec } = {}) {
    const kit = shrubMesh(spec);
    if (near) {
        kit.geometry.userData.near = shrubNear(spec).geometry;
        kit.geometry.userData.nearReach = 0.5;
    }
    return kit;
}

/** Arbusto de perto: miolo de cachos e a casca folha por folha, com flores soltas por cima. */
function shrubNear({ cell = 'arbusto', seed = 3, clipped = false } = {}) {
    const rnd = seeded(seed * 71);
    const b = new PlantBuilder();
    const h = clipped ? 0.66 : 0.74;
    const lit = (x, y, z) => {
        const n = V(x * 0.9, y * 0.8 + 0.3, z * 0.9).normalize();
        return { nx: n.x, ny: n.y, nz: n.z, shade: lerp(0.42, 1.1, clamp(y / h, 0, 1)), wind: clamp(0.2 + y * 0.16, 0.2, 0.36) };
    };
    for (let i = 0; i < 9; i++) {
        const a = i * 2.39996;
        b.card(cell === 'arbusto' ? cell : 'arbusto', Math.cos(a) * 0.14, h * (0.34 + (i / 9) * 0.3), Math.sin(a) * 0.14, 0.66, (rnd() - 0.5) * 1.6, a, rnd() * 6.283, lit, false);
    }
    const n = clipped ? 330 : 260;
    const petal = { florVermelha: [0.86, 0.12, 0.17], florAmarela: [1.0, 0.76, 0.14], florBranca: [1.02, 1.0, 0.94] }[cell];
    for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const phi = i * 2.39996;
        const yn = lerp(-0.75, 0.99, u);
        const rr = Math.sqrt(1 - yn * yn);
        // a poda deixa o topo chato e os lados cheios
        const flat = clipped ? 0.62 : 1;
        const x = Math.sin(phi) * Math.pow(rr, flat) * 0.47 * (0.9 + rnd() * 0.16);
        const z = Math.cos(phi) * Math.pow(rr, flat) * 0.47 * (0.9 + rnd() * 0.16);
        const y = h * 0.52 + Math.sign(yn) * Math.pow(Math.abs(yn), flat) * h * 0.46 * (0.92 + rnd() * 0.14);
        const bloom = petal && yn > -0.35 && rnd() < 0.42;
        if (bloom) {
            b.leaf('petala', x, y, z, { len: 0.085, wid: 0.09, yaw: phi, pitch: yn * 1.2 + 0.2, fold: 0.05, sag: 0, lit, tone: petal.map((v) => v * (0.9 + rnd() * 0.25)) });
        } else {
            b.leaf(rnd() < 0.3 ? 'folhaClara' : 'folha', x * 0.9, y * 0.96, z * 0.9, {
                len: 0.085 + rnd() * 0.045, wid: 0.045 + rnd() * 0.018, yaw: phi + (rnd() - 0.5) * 1.4, pitch: yn * 0.9 + 0.35 + (rnd() - 0.5) * 0.7, roll: (rnd() - 0.5) * 0.9, lit, tone: 0.9 + rnd() * 0.45
            });
        }
    }
    return b.build(h, 0.5);
}

function shrubMesh({ cell = 'arbusto', seed = 3, clipped = false } = {}) {
    const rnd = seeded(seed * 53);
    const b = new PlantBuilder();
    const h = clipped ? 0.66 : 0.72;
    const lit = (x, y, z) => {
        const n = V(x * 0.9, y * 0.8 + 0.42, z * 0.9).normalize();
        return { nx: n.x, ny: n.y, nz: n.z, shade: lerp(0.52, 1.12, clamp(y / h, 0, 1)), wind: clamp(0.2 + y * 0.16, 0.2, 0.36) };
    };
    const n = clipped ? 5 : 4;
    for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI + rnd() * 0.4;
        b.card(cell, (rnd() - 0.5) * 0.16, h * 0.5, (rnd() - 0.5) * 0.16, 0.92 + rnd() * 0.2, (rnd() - 0.5) * 0.3, a, rnd() * 6.283, lit, false);
    }
    b.card(cell, 0, h * 0.86, 0, 1.0, -1.45, rnd() * 6, rnd() * 6.283, lit, false);
    if (!clipped) b.card(cell, 0.12, h * 0.7, -0.1, 0.95, -1.05, rnd() * 6, rnd() * 6.283, lit, false);
    return b.build(h, 0.5);
}

/** No passe de sombra, desenha só as instâncias projetoras e o trecho inicial do índice. */
export function shadowSubset(mesh) {
    const g = mesh.geometry;
    const cut = g.userData.shadowIndices;
    let full = 0;
    mesh.userData.casters = mesh.count;
    mesh.onBeforeShadow = () => {
        full = mesh.count;
        mesh.count = Math.min(full, mesh.userData.casters);
        if (cut) g.setDrawRange(0, cut);
    };
    mesh.onAfterShadow = () => {
        mesh.count = full;
        if (cut) g.setDrawRange(0, Infinity);
    };
    return mesh;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/**
 * placements: [{ x, y, z, scale, scaleY, rot, tiltX, tiltZ, real }]. A cor varia por exemplar.
 * z vem no corte canônico e é levado ao real aqui; `real: true` marca quem já está nele.
 * Planta que cairia numa faixa quase sumida (jardim que não existe naquele trecho) fica de fora.
 */
export function plant(kit, placements, { cast = true, receive = true, vary = 0.16, tint = 1, material = floraMaterial() } = {}) {
    const rnd = seeded(placements.length * 7 + 11 + Math.round(placements[0]?.x || 0));
    const mesh = new THREE.InstancedMesh(kit.geometry, material, Math.max(1, placements.length));
    let n = 0;
    placements.forEach((pl) => {
        if (!pl.real && bandGone(pl.x, pl.z)) return;
        const s = pl.scale ?? 1;
        _e.set(pl.tiltX || 0, pl.rot || 0, pl.tiltZ || 0);
        _m.compose(_p.set(pl.x, pl.y || 0, pl.real ? pl.z : warpZ(pl.x, pl.z)), _q.setFromEuler(_e), _s.set(s, s * (pl.scaleY ?? 1), s));
        mesh.setMatrixAt(n, _m);
        const k = tint * (1 + (rnd() - 0.5) * vary);
        const hue = (rnd() - 0.5) * vary * 0.7;
        mesh.setColorAt(n, _c.setRGB(k + hue, k, k - hue * 0.6));
        n++;
    });
    mesh.count = n;
    mesh.castShadow = cast && kit.geometry.userData.shadowIndices > 0;
    mesh.receiveShadow = receive;
    mesh.computeBoundingSphere();
    return shadowSubset(mesh);
}
