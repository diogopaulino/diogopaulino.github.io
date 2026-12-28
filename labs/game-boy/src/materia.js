// Texturas geradas na hora: a casca do plástico injetado, o polido dos botões, a borracha e os relevos das peças.
import * as THREE from 'three';

let semente = 7;
const sorte = () => (semente = semente * 16807 % 2147483647) / 2147483647;

const guardados = {};
/** Ruído suave que emenda nas quatro bordas, com média 0 e desvio 1. */
function ruido(n, raio) {
    return guardados[`${n}:${raio}`] ||= gera(n, raio);
}
function gera(n, raio) {
    let a = Float32Array.from({ length: n * n }, () => sorte() - .5);
    for (let volta = 0; volta < 2 && raio > 0; volta++) for (const dx of [1, 0]) {
        const b = new Float32Array(n * n);
        for (let i = 0; i < n; i++) {
            const base = dx ? i * n : i, salto = dx ? 1 : n;
            let s = 0;
            for (let j = -raio; j <= raio; j++) s += a[base + (j + n) % n * salto];
            for (let j = 0; j < n; j++) { b[base + j * salto] = s; s += a[base + (j + raio + 1) % n * salto] - a[base + (j - raio + n) % n * salto]; }
        }
        a = b;
    }
    let q = 0; for (const v of a) q += v * v;
    q = Math.sqrt(q / a.length);
    return a.map(v => v / q);
}

/** Converte um mapa de alturas em mapa de normais. Com `emenda`, uma borda continua na oposta. */
function normais(w, h, altura, forca, emenda) {
    const d = new Uint8Array(w * h * 4);
    for (let y = 0, i = 0; y < h; y++) {
        const linha = y * w, acima = (y ? y - 1 : emenda ? h - 1 : 0) * w, abaixo = (y < h - 1 ? y + 1 : emenda ? 0 : y) * w;
        for (let x = 0; x < w; x++, i += 4) {
            const esq = x ? x - 1 : emenda ? w - 1 : 0, dir = x < w - 1 ? x + 1 : emenda ? 0 : x;
            const nx = (altura[linha + esq] - altura[linha + dir]) * forca, ny = (altura[acima + x] - altura[abaixo + x]) * forca, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
            d[i] = 127.5 + nx * l; d[i + 1] = 127.5 + ny * l; d[i + 2] = 127.5 + l; d[i + 3] = 255;
        }
    }
    return d;
}

function textura(d, w, h, repete) {
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    if (repete) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(repete); }
    t.needsUpdate = true;
    return t;
}

const N = 256;
/** Casca em mosaico para peças com UV em milímetros. `mm` é o lado do mosaico; `raios` somam grãos de tamanhos diferentes. */
export function casca(mm, raios, forca) {
    const soma = new Float32Array(N * N);
    for (const [raio, peso] of raios) ruido(N, raio).forEach((v, i) => { soma[i] += v * peso; });
    return textura(normais(N, N, soma, forca, true), N, N, 1 / mm);
}

/** Relevo impresso na peça (cinza médio = superfície) somado à casca do plástico. */
export function relevo(tela, { forca = 5, grao = .006, raio = 1 } = {}) {
    const w = tela.width, h = tela.height, px = tela.getContext('2d').getImageData(0, 0, w, h).data;
    const casca = ruido(N, raio), fina = ruido(N, 0), alt = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
        const para = (h - 1 - y) * w, linha = y % N * N;
        for (let x = 0; x < w; x++, i += 4) { const n = linha + (x & N - 1); alt[para + x] = px[i] / 255 + (casca[n] + fina[n] * .35) * grao; }
    }
    return textura(normais(w, h, alt, forca, false), w, h);
}

/** Leve variação de tom: nenhuma peça de plástico de trinta anos tem a cor chapada. */
export function envelhece(ctx, w, h, forca = 1) {
    const c = document.createElement('canvas'), n = 20;
    c.width = c.height = n;
    const x = c.getContext('2d'), d = x.createImageData(n, n), r = ruido(n, 1);
    r.forEach((v, i) => { const q = v > 0; d.data.set([q ? 255 : 70, q ? 246 : 58, q ? 226 : 40, Math.min(26, Math.abs(v) * 5 * forca)], i * 4); });
    x.putImageData(d, 0, 0);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, w, h);
    const p = document.createElement('canvas'); p.width = p.height = N;
    const y = p.getContext('2d'), e = y.createImageData(N, N), f = ruido(N, 1);
    f.forEach((v, i) => { const q = v > 0 ? 255 : 0; e.data.set([q, q, q, Math.min(40, Math.abs(v) * 6 * forca)], i * 4); });
    y.putImageData(e, 0, 0);
    ctx.save(); ctx.scale(.09, .09); ctx.fillStyle = ctx.createPattern(p, 'repeat'); ctx.fillRect(0, 0, w / .09, h / .09); ctx.restore();
}
