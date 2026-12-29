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

let forno;
/** Entrega o renderizador que assa os relevos. Precisa vir antes da primeira chamada a relevo(). */
export function acendeForno(render) {
    const cena = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), graos = {};
    const mat = new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false, uniforms: { tela: { value: null }, grao: { value: null }, um: { value: new THREE.Vector2() }, forca: { value: 1 }, quanto: { value: 0 } },
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `
            varying vec2 u; uniform sampler2D tela, grao; uniform vec2 um; uniform float forca, quanto;
            // Quatro leituras entre os pontos: a quina do desenho vira rampa, como na peça que saiu do molde.
            float traco(vec2 p){ vec2 q = um * .7; return (texture2D(tela, p + q).r + texture2D(tela, p - q).r + texture2D(tela, p + vec2(q.x, -q.y)).r + texture2D(tela, p + vec2(-q.x, q.y)).r) * .25; }
            float alto(vec2 p){ return traco(p) + (texture2D(grao, p / um / ${N.toFixed(1)}).r - .5) * 12. * quanto; }
            void main(){
                vec2 d = vec2(alto(u - vec2(um.x, 0.)) - alto(u + vec2(um.x, 0.)), alto(u - vec2(0., um.y)) - alto(u + vec2(0., um.y))) * forca;
                gl_FragColor = vec4(normalize(vec3(d, 1.)) * .5 + .5, 1.);
            }`
    });
    cena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    forno = (tela, raio, forca, grao) => {
        const w = tela.width, h = tela.height, desenho = new THREE.CanvasTexture(tela), alvo = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
        desenho.generateMipmaps = false; desenho.minFilter = THREE.LinearFilter;
        graos[raio] ||= (() => { const c = ruido(N, raio), f = ruido(N, 0), d = new Uint8Array(N * N); for (let i = 0; i < d.length; i++) d[i] = 127.5 + Math.max(-127, Math.min(127, (c[i] + f[i] * .35) / 12 * 255)); const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; })();
        Object.assign(mat.uniforms.tela, { value: desenho }); mat.uniforms.grao.value = graos[raio]; mat.uniforms.um.value.set(1 / w, 1 / h); mat.uniforms.forca.value = forca; mat.uniforms.quanto.value = grao;
        const antes = render.getRenderTarget();
        render.setRenderTarget(alvo); render.render(cena, camera); render.setRenderTarget(antes);
        desenho.dispose();
        return alvo.texture;
    };
}
/** Relevo impresso na peça (cinza médio = superfície) somado à casca do plástico, assado na placa de vídeo. */
export const relevo = (tela, { forca = 5, grao = .006, raio = 1 } = {}) => forno(tela, raio, forca, grao);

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
