// O aparelho e os cartuchos em três dimensões. As medidas estão em milímetros e foram tiradas de fotos do
// modelo original de 1989 (90 × 148 × 32 mm). Para posicionar uma peça basta ler a foto: F(x, y) recebe
// a distância até as bordas esquerda e de cima da frente e devolve a posição no modelo.
import * as THREE from 'three';
import { casca, relevo, envelhece } from './materia.js?v=2';

export const W = 90, H = 148, D = 32;
const F = (x, y) => [x - W / 2, H / 2 - y];
const INCLINA = 24.5 * Math.PI / 180; // A/B, Select/Start e as ranhuras seguem a mesma diagonal
// Cores medidas na mesma foto, com a luz da cena calibrada para devolvê-las na tela.
const CASCO = '#c1beb9', LENTE_COR = '#8c898e', ESCURO = '#26282a', TINTA = '#3d3a8c', VINHO = '#862457', BORRACHA = '#7b787c', CINZA = '#838187';

// Onde cada comando responde ao dedo, em mm da frente: centro e alcance.
export const COMANDOS = {
    cruz: { x: 17.2, y: 102.8, r: 19 },
    b: { x: 60, y: 106.6, r: 11 }, a: { x: 75.4, y: 100.2, r: 12 },
    select: { x: 31, y: 126, r: 8.5 }, start: { x: 46.2, y: 126, r: 8.5 }
};
export const VISOR = { x: 20, y: 20, w: 49, h: 45.6, margem: [1, 1.3] };

export function contorno(w, h, [tl, tr, br, bl], alvo = new THREE.Shape(), cx = 0, cy = 0) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    alvo.moveTo(x0 + tl, y1);
    alvo.lineTo(x1 - tr, y1); if (tr) alvo.absarc(x1 - tr, y1 - tr, tr, Math.PI / 2, 0, true);
    alvo.lineTo(x1, y0 + br); if (br) alvo.absarc(x1 - br, y0 + br, br, 0, -Math.PI / 2, true);
    alvo.lineTo(x0 + bl, y0); if (bl) alvo.absarc(x0 + bl, y0 + bl, bl, -Math.PI / 2, -Math.PI, true);
    alvo.lineTo(x0, y1 - tl); if (tl) alvo.absarc(x0 + tl, y1 - tl, tl, Math.PI, Math.PI / 2, true);
    return alvo;
}

/** UV de 0 a 1 sobre a caixa w × h centrada na origem. */
export function mapeia(geo, w, h) {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
    return geo;
}

/** Junta cópias de peças que usam o mesmo material: uma chamada de desenho no lugar de várias. `partes` são [geometria, matriz]. */
export function funde(partes) {
    const junta = {}, soltas = partes.map(([g, m]) => (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m));
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const d = new Float32Array(soltas.reduce((s, g) => s + g.attributes[k].array.length, 0));
        soltas.reduce((o, g) => { d.set(g.attributes[k].array, o); return o + g.attributes[k].array.length; }, 0);
        junta[k] = new THREE.BufferAttribute(d, n);
    }
    return Object.assign(new THREE.BufferGeometry(), { attributes: junta });
}
/** Mapa de um ponto branco. Com ele toda peça lisa usa o mesmo shader das impressas, e a página compila menos. */
export const BRANCO = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
BRANCO.needsUpdate = true;

/** Grão por igual na quina: onde a peça ainda olha para a frente, o UV vem do plano, e não da lateral esticada. */
function assentaGrao(geo) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i += 3) {
        if (Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)) < 1.5) continue;
        for (let j = i; j < i + 3; j++) uv.setXY(j, p.getX(j), p.getY(j));
    }
    return geo;
}

/** Tela de w × h mm: `desenha(ctx)` trabalha em milímetros a partir do canto de cima. */
export function pinta(w, h, escala, desenha) {
    const t = new THREE.CanvasTexture(folha(w, h, escala, desenha));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}
export function folha(w, h, escala, desenha) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * escala); c.height = Math.round(h * escala);
    const ctx = c.getContext('2d');
    ctx.scale(c.width / w, c.height / h);
    desenha(ctx);
    return c;
}

export function capsula(ctx, x, y, w, h, giro = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(giro);
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) / 2); ctx.restore();
}
export function escreve(ctx, t, x, y, fonte, cor, { giro = 0, alinha = 'left', largura = 0, inclina = 0 } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(giro); ctx.transform(1, 0, -inclina, 1, 0, 0);
    // Desenha em corpo grande e reduz: fonte de 2 px perde o espacejamento em alguns navegadores.
    ctx.font = fonte.replace(/([\d.]+)px/, (_, n) => `${n * 10}px`); ctx.fillStyle = cor; ctx.textAlign = alinha; ctx.textBaseline = 'alphabetic';
    ctx.scale(largura ? largura / ctx.measureText(t).width : .1, .1);
    ctx.fillText(t, 0, 0); ctx.restore();
}
/** Mancha desfocada em qualquer navegador (o Safari não tem ctx.filter): pinta fora da tela e aproveita só a sombra. */
export function borra(ctx, px, cor, desenha) {
    ctx.save(); ctx.shadowColor = cor; ctx.shadowBlur = px * 2; ctx.shadowOffsetX = 9999; ctx.fillStyle = ctx.strokeStyle = '#000';
    ctx.translate(-9999 / ctx.getTransform().a, 0); desenha(); ctx.restore();
}
const cruz = (ctx, x, y, r, l) => { ctx.beginPath(); ctx.roundRect(x - r, y - l, r * 2, l * 2, 1); ctx.roundRect(x - l, y - r, l * 2, r * 2, 1); };

/** Poço de botão: sombra que fecha para dentro e um fio de luz na beirada de baixo. */
function poco(ctx, caminho, fundo = '#17181a') {
    ctx.save(); ctx.shadowColor = '#00000055'; ctx.shadowBlur = 14; caminho(); ctx.fillStyle = fundo; ctx.fill(); ctx.restore();
}

function desenhaFrente(ctx, relevo) {
    const vale = relevo ? '#3a3a3a' : '#8f8b85', luz = relevo ? '#b8b8b8' : '#dedbd5';
    ctx.fillStyle = relevo ? '#808080' : CASCO; ctx.fillRect(0, 0, W, H);
    if (!relevo) envelhece(ctx, W, H);
    // Vinco da tampa de cima, com os dois cortes laterais.
    ctx.lineCap = 'butt';
    for (const [d, cor] of [[0, vale], [.42, luz]]) {
        ctx.strokeStyle = cor; ctx.lineWidth = .42; ctx.beginPath();
        ctx.moveTo(0, 7.9 + d); ctx.lineTo(W, 7.9 + d);
        ctx.moveTo(6.4 + d, 0); ctx.lineTo(6.4 + d, 7.9); ctx.moveTo(83.6 + d, 0); ctx.lineTo(83.6 + d, 7.9); ctx.stroke();
    }
    // Marcas em relevo: chave de ligar e fone.
    const relevado = (x, y, w, h) => { capsula(ctx, x, y, w, h); ctx.lineWidth = .3; ctx.strokeStyle = relevo ? '#d8d8d8' : '#b1ada6'; ctx.stroke(); };
    relevado(19, 3.9, 17.6, 4.2); relevado(37, 143.6, 13.6, 3.6);
    const marca = relevo ? '#dcdcdc' : '#aeaaa3';
    escreve(ctx, 'OFF·ON', 19, 4.95, '500 2.9px Outfit', marca, { alinha: 'center', largura: 10.6 });
    ctx.fillStyle = marca;
    for (const [x, s] of [[12, -1], [26, 1]]) { ctx.beginPath(); ctx.moveTo(x, 2.9); ctx.lineTo(x + s * 1.5, 3.9); ctx.lineTo(x, 4.9); ctx.fill(); }
    escreve(ctx, 'PHONES', 38.2, 144.4, '500 2.2px Outfit', marca, { alinha: 'center', largura: 7.7 });
    ctx.strokeStyle = marca; ctx.lineWidth = .3; ctx.beginPath(); ctx.arc(32.6, 143.7, .85, Math.PI, 0); ctx.stroke(); ctx.fillRect(31.5, 143.5, .6, 1); ctx.fillRect(33.1, 143.5, .6, 1);
    // Setas em volta do direcional.
    const { x: cx, y: cy } = COMANDOS.cruz;
    for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -13.7); ctx.lineTo(.9, -12.4); ctx.lineTo(-.9, -12.4); ctx.closePath(); ctx.fillStyle = relevo ? '#cfcfcf' : '#b5b1aa'; ctx.fill(); ctx.restore(); }
    // Poços e rebaixos.
    const raso = (x, y, w, h, g) => borra(ctx, 6, relevo ? '#6f6f6f' : '#bcb8b1', () => { capsula(ctx, x, y, w, h, g); ctx.fill(); });
    for (const k of ['select', 'start']) { const { x, y } = COMANDOS[k]; raso(x - .7, y - 1.6, 13.6, 6.2, -INCLINA); poco(ctx, () => capsula(ctx, x - .7, y - 1.6, 10.9, 4, -INCLINA)); }
    raso((COMANDOS.a.x + COMANDOS.b.x) / 2, (COMANDOS.a.y + COMANDOS.b.y) / 2, 31.5, 15, -INCLINA);
    for (const k of ['a', 'b']) poco(ctx, () => { ctx.beginPath(); ctx.arc(COMANDOS[k].x, COMANDOS[k].y, 6, 0, 7); });
    poco(ctx, () => cruz(ctx, cx, cy, 11.1, 4.2));
    // Alto-falante: seis ranhuras, a primeira cega como no original.
    for (let i = 0; i < 6; i++) {
        const falta = i ? 0 : 2.6, x = 56.6 + i * 4.42 - falta * .22, y = 140.6 - i * 2.14 - falta * .45, g = Math.PI / 2 - 26 * Math.PI / 180;
        ctx.save(); capsula(ctx, x, y, 14.6 - falta, 1.9, g); ctx.fillStyle = relevo ? '#565656' : '#aaa69f'; ctx.fill(); ctx.restore();
        ctx.save(); capsula(ctx, x + .25, y + .2, 14.2 - falta, 1.5, g); ctx.fillStyle = relevo ? '#626262' : '#b9b5ae'; ctx.fill(); ctx.restore();
        if (i) { capsula(ctx, x - .1, y - .35, 11.6, .95, g); ctx.fillStyle = relevo ? '#000' : '#141415'; ctx.fill(); }
    }
    if (relevo) return;
    // Impressão azul.
    escreve(ctx, 'Nintendo', 5.7, 78.6, '800 4.5px Outfit', TINTA, { largura: 19.4 });
    escreve(ctx, 'GAME BOY', 26.4, 78.9, '600 6.5px Outfit', TINTA, { largura: 26.8, inclina: .1 });
    escreve(ctx, 'TM', 53.6, 78.9, '500 1.8px Outfit', TINTA);
    const nome = (t, x, y, tam, largura) => escreve(ctx, t, x, y, `700 ${tam}px Oxanium`, TINTA, { giro: -INCLINA, alinha: 'center', largura });
    nome('B', 64.7, 117.3, 3.3, 2.9); nome('A', 80.1, 110.8, 3.3, 3);
    nome('SELECT', 32.7, 130.4, 2.6, 12.6); nome('START', 47.9, 130.4, 2.6, 11.2);
}

const LENTE = { w: 78, h: 60.4, x: 45, y: 42.6 }; // moldura cinza em volta do visor
function desenhaLente(ctx) {
    const ox = LENTE.x - LENTE.w / 2, oy = LENTE.y - LENTE.h / 2;
    ctx.fillStyle = LENTE_COR; ctx.fillRect(0, 0, LENTE.w, LENTE.h);
    ctx.translate(-ox, -oy);
    for (const [y, cor] of [[15.7, '#8a2f68'], [17.2, '#3f3787']]) { ctx.fillStyle = cor; ctx.fillRect(9.6, y - .32, 20, .64); ctx.fillRect(71.4, y - .32, 9, .64); }
    escreve(ctx, 'DOT MATRIX WITH STEREO SOUND', 50.6, 17.2, '300 2.35px Outfit', '#dcdadf', { alinha: 'center', largura: 38.4 });
    escreve(ctx, 'BATTERY', 12.7, 41.3, '300 2px Outfit', '#dcdadf', { alinha: 'center', largura: 8.6 });
    ctx.beginPath(); ctx.arc(11.6, 35.8, 1.75, 0, 7); ctx.fillStyle = '#5d5b66'; ctx.fill();
}

const BAIA = { w: 59.4, h: 49 };
function desenhaCostas(ctx, relevo) {
    const vale = relevo ? '#383838' : '#8d8983', luz = relevo ? '#b4b4b4' : '#dcd9d3';
    ctx.fillStyle = relevo ? '#808080' : CASCO; ctx.fillRect(0, 0, W, H);
    if (!relevo) envelhece(ctx, W, H);
    const risca = (f) => { for (const [d, cor] of [[0, vale], [.4, luz]]) { ctx.save(); ctx.translate(d, d); ctx.strokeStyle = cor; ctx.lineWidth = .4; f(); ctx.stroke(); ctx.restore(); } };
    // Tampa das pilhas com a trava e as estrias de empurrar.
    risca(() => { ctx.beginPath(); ctx.roundRect(13, 92, 64, 46, 2.4); });
    risca(() => { ctx.beginPath(); ctx.roundRect(37, 86.6, 16, 5.4, 1.4); });
    for (let i = 0; i < 6; i++) risca(() => { ctx.beginPath(); ctx.moveTo(33, 99 + i * 1.7); ctx.lineTo(57, 99 + i * 1.7); });
    ctx.fillStyle = relevo ? '#cfcfcf' : '#b0aca5'; ctx.beginPath(); ctx.moveTo(45, 115.5); ctx.lineTo(41.6, 111.6); ctx.lineTo(48.4, 111.6); ctx.fill();
    // Etiqueta com os dados do aparelho.
    if (!relevo) {
        ctx.fillStyle = '#a9a6a1'; ctx.beginPath(); ctx.roundRect(17, 56, 56, 25, 1); ctx.fill();
        escreve(ctx, 'Nintendo', 20, 62.5, '800 3.5px Outfit', '#33333a');
        escreve(ctx, 'GAME BOY', 36.6, 62.5, '600 4.2px Outfit', '#33333a', { largura: 18, inclina: .1 });
        ['MODEL NO. DMG-01', 'DC 6V  0.7W   4 × AA', 'RÉPLICA FEITA EM HTML, CSS E JAVASCRIPT', 'DIOGO PAULINO · LABS'].forEach((t, i) => escreve(ctx, t, 20, 67.3 + i * 3.2, '500 2.1px Outfit', '#3f3f46'));
        ctx.fillStyle = '#33333a'; for (let i = 0; i < 26; i++) ctx.fillRect(56 + i * .52, 58.4, i % 3 ? .2 : .34, 4.6);
    }
    // Parafusos de três pontas nos seis pontos do original.
    for (const [x, y] of [[6.4, 14], [83.6, 14], [8.6, 74], [81.4, 74], [8.6, 141], [81.4, 141]]) {
        poco(ctx, () => { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); }, relevo ? '#242424' : '#5c5a57');
        ctx.beginPath(); ctx.arc(x, y, 1.75, 0, 7); ctx.fillStyle = relevo ? '#6c6c6c' : '#a7a6a4'; ctx.fill();
        ctx.strokeStyle = relevo ? '#1c1c1c' : '#3f3e3c'; ctx.lineWidth = .55; ctx.beginPath();
        for (let i = 0; i < 3; i++) { ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(i * 2.094 - 1.57) * 1.15, y + Math.sin(i * 2.094 - 1.57) * 1.15); } ctx.stroke();
    }
    // Encaixe do dedo que solta o cartucho.
    risca(() => { ctx.beginPath(); ctx.arc(45, BAIA.h + .8, 7, .25, Math.PI - .25); });
}

/** Fundo da baia: a luz morre junto das paredes, com os dois trilhos que guiam o cartucho. */
function desenhaBaia(ctx) {
    const { w, h } = BAIA;
    ctx.fillStyle = '#8d8a85'; ctx.fillRect(0, 0, w, h);
    envelhece(ctx, w, h);
    for (const x of [6.2, w - 7.4]) { ctx.fillStyle = '#9b9893'; ctx.fillRect(x, 0, 1.2, h - 9); ctx.fillStyle = '#5b5955'; ctx.fillRect(x + 1.2, 0, .35, h - 9); ctx.fillStyle = '#b3b0aa'; ctx.fillRect(x - .2, 0, .2, h - 9); }
    ctx.fillStyle = '#64615d'; ctx.beginPath(); ctx.roundRect(4.6, h - 9.4, w - 9.2, 12, 1); ctx.fill();
    for (const [x0, y0, x1, y1, a] of [[0, 0, 9, 0, .62], [w, 0, w - 6, 0, .5], [0, h, 0, h - 9, .55]]) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(22,20,18,${a})`); g.addColorStop(.35, `rgba(22,20,18,${a * .42})`); g.addColorStop(1, 'rgba(22,20,18,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
}
const CONECTOR = { w: 46, h: 5.6 };
/** Conector de 32 vias: fenda preta com as molas douradas, cada uma dobrada na ponta. */
function desenhaConector(ctx) {
    const { w, h } = CONECTOR, passo = 1.27, x0 = (w - passo * 31) / 2;
    ctx.fillStyle = '#202124'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2f3034'; ctx.fillRect(0, 0, w, .3);
    ctx.fillStyle = '#08080a'; ctx.beginPath(); ctx.roundRect(x0 - 1.4, .9, passo * 31 + 2.8, h - 1.9, .5); ctx.fill();
    for (let i = 0; i < 32; i++) {
        const x = x0 + i * passo, g = ctx.createLinearGradient(0, 1.2, 0, h - 1.2);
        for (const [q, c] of [[0, '#6e4d17'], [.22, '#f6dc93'], [.38, '#c4933a'], [.8, '#8e6521'], [1, '#3f2b0d']]) g.addColorStop(q, c);
        ctx.fillStyle = g; ctx.fillRect(x - .32, 1.2, .64, h - 2.4);
    }
}
/** O LED aceso: miolo quente, borda vermelha e o clarão curto que ele joga na lente. */
function desenhaBrasa(ctx) {
    const g = ctx.createRadialGradient(4, 4, 1.1, 4, 4, 4);
    for (const [q, a] of [[0, .5], [.25, .2], [.6, .05], [1, 0]]) g.addColorStop(q, `rgba(255,36,40,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 8);
    const b = ctx.createRadialGradient(3.8, 3.7, 0, 4, 4, 1.25);
    for (const [q, c] of [[0, '#ff9a84'], [.3, '#ff4a40'], [.75, '#ee1d25'], [1, '#a90f1a']]) b.addColorStop(q, c);
    ctx.fillStyle = b; ctx.beginPath(); ctx.arc(4, 4, 1.25, 0, 7); ctx.fill();
}

/** Riscos quase invisíveis de quem limpou o visor na camiseta. */
function riscos() {
    let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    return relevo(folha(LENTE.w, LENTE.h, 8, c => {
        c.fillStyle = '#808080'; c.fillRect(0, 0, LENTE.w, LENTE.h); c.lineCap = 'round';
        for (let i = 0; i < 26; i++) { const x = r() * LENTE.w, y = r() * LENTE.h, a = r() * 6.3, l = 2 + r() * 11; c.strokeStyle = i & 1 ? '#7a7a7a' : '#868686'; c.lineWidth = .05 + r() * .07; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l / 2 + r(), y + Math.sin(a) * l / 2 + r(), x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    }), { forca: .55, grao: .0015, raio: 3 });
}

const TELA = {
    uniforms: () => ({
        tela: { value: null }, luz: { value: 1 }, liga: { value: 0 }, brilho: { value: new THREE.Color(1, 1, 1) }, contraste: { value: 1 },
        cores: { value: ['#8a9f57', '#6b8447', '#435f3a', '#1d3a2a'].map(c => new THREE.Color(c)) }
    }),
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Cada ponto é um quadradinho com vão em volta e projeta uma sombra curta no refletor atrás do cristal.
    fragmentShader: `
        uniform sampler2D tela; uniform float luz, liga, contraste; uniform vec3 brilho, cores[4]; varying vec2 u;
        const vec2 R = vec2(160., 144.);
        vec3 tom(float s){ s = clamp(s, 0., 1.) * 3.; vec3 c = mix(cores[0], cores[1], clamp(s, 0., 1.)); c = mix(c, cores[2], clamp(s - 1., 0., 1.)); return mix(c, cores[3], clamp(s - 2., 0., 1.)); }
        float le(vec2 p, vec2 f){ vec2 b = floor(p + .5); p = b + clamp((p - b) / f, -.5, .5); vec2 q = p / R; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 0.; return texture2D(tela, vec2(q.x, q.y)).r; }
        void main(){
            vec2 mm = vec2(u.x * ${VISOR.w.toFixed(1)}, (1. - u.y) * ${VISOR.h.toFixed(1)});
            vec2 p = (mm - vec2(${VISOR.margem[0].toFixed(2)}, ${VISOR.margem[1].toFixed(2)})) / vec2(47., 43.) * R;
            vec2 f = max(fwidth(p), vec2(1e-4));
            float s = le(p, f) * contraste, som = le(p - vec2(1.1, 1.3), max(f, vec2(1.)));
            vec2 g = abs(fract(p) - .5);
            float vao = smoothstep(.41, .5, max(g.x, g.y)) * smoothstep(.42, .2, max(f.x, f.y));
            float dentro = step(0., p.x) * step(0., p.y) * step(p.x, R.x) * step(p.y, R.y);
            vec3 fundo = mix(cores[0] * vec3(.9, .93, .96), cores[0], liga);
            fundo *= 1. - .17 * som * liga;
            vec3 c = mix(fundo, tom(s), smoothstep(0., .33, s) * liga * (1. - vao * .5));
            c *= 1. - vao * .05 * liga * dentro;
            float borda = smoothstep(0., 3.2, mm.x) * .28 + .72; borda *= smoothstep(0., 3.4, mm.y) * .3 + .7;
            borda *= smoothstep(0., 1.2, ${VISOR.w.toFixed(1)} - mm.x) * .12 + .88;
            gl_FragColor = vec4(c * borda * luz * brilho, 1.);
            #include <colorspace_fragment>
        }`
};

export function criaAparelho({ fino = true, texturaVisor } = {}) {
    const raiz = new THREE.Group(), escala = fino ? 16 : 11;
    const granulado = casca(11, [[0, .45], [1, 1]], .1), acetinado = casca(9, [[0, .6], [1, .6]], .045);
    const plastico = new THREE.MeshStandardMaterial({ map: BRANCO, color: CASCO, roughness: .6, normalMap: granulado });
    const junta = new THREE.MeshStandardMaterial({ map: BRANCO, color: '#5b5955', roughness: .9 });
    const molde = { bevelEnabled: true, bevelThickness: 2.1, bevelSize: 2.1, bevelOffset: -2.1, bevelSegments: fino ? 6 : 4, curveSegments: fino ? 20 : 12 };
    const poe = (geo, mat, x = 0, y = 0, z = 0, pai = raiz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };

    // Casco da frente, com a janela do visor aberta; o de trás, com a baia do cartucho aberta em cima.
    const quinas = [4.5, 4.5, 17, 4.5], [vx, vy] = F(VISOR.x + VISOR.w / 2, VISOR.y + VISOR.h / 2);
    const janela = (folga) => contorno(VISOR.w + folga, VISOR.h + folga, [0, 0, 0, 0], new THREE.Path(), vx, vy);
    const frente = contorno(W, H, quinas);
    frente.holes.push(janela(8));
    poe(assentaGrao(new THREE.ExtrudeGeometry(frente, { ...molde, depth: D / 2 - 2.5 })), plastico, 0, 0, .4);
    const costas = new THREE.Shape();
    {
        // Contorno do casco com o vão da baia recortado no alto.
        const b = BAIA.w / 2, y1 = H / 2, f = y1 - BAIA.h, r = 3, [tl, tr, br, bl] = quinas;
        costas.moveTo(-W / 2 + tl, y1); costas.lineTo(-b, y1); costas.lineTo(-b, f + r); costas.absarc(-b + r, f + r, r, Math.PI, Math.PI * 1.5, false);
        costas.lineTo(b - r, f); costas.absarc(b - r, f + r, r, -Math.PI / 2, 0, false); costas.lineTo(b, y1);
        costas.lineTo(W / 2 - tr, y1); costas.absarc(W / 2 - tr, y1 - tr, tr, Math.PI / 2, 0, true);
        costas.lineTo(W / 2, -y1 + br); costas.absarc(W / 2 - br, -y1 + br, br, 0, -Math.PI / 2, true);
        costas.lineTo(-W / 2 + bl, -y1); costas.absarc(-W / 2 + bl, -y1 + bl, bl, -Math.PI / 2, -Math.PI, true);
        costas.lineTo(-W / 2, y1 - tl); costas.absarc(-W / 2 + tl, y1 - tl, tl, Math.PI, Math.PI / 2, true);
    }
    const tras = new THREE.ExtrudeGeometry(costas, { ...molde, bevelThickness: 3, bevelSize: 1.6, bevelOffset: -1.6, depth: D / 2 - 6.4 });
    poe(assentaGrao(tras), plastico, 0, 0, -D / 2 + 3);
    // Miolo que aparece na emenda dos dois cascos e no fundo da baia.
    poe(new THREE.ExtrudeGeometry(contorno(W - 1.4, H - 1.4, quinas.map(q => q - .7)), { depth: 6, bevelEnabled: false, curveSegments: 12 }), junta, 0, 0, -6.6).castShadow = false;
    const fundo = poe(new THREE.PlaneGeometry(BAIA.w, BAIA.h), new THREE.MeshStandardMaterial({ map: pinta(BAIA.w, BAIA.h, escala * .6, desenhaBaia), roughness: .7 }), 0, H / 2 - BAIA.h / 2, -6.64);
    const conector = poe(new THREE.PlaneGeometry(CONECTOR.w, CONECTOR.h), new THREE.MeshStandardMaterial({ map: pinta(CONECTOR.w, CONECTOR.h, escala, desenhaConector), roughness: .4 }), 0, H / 2 - BAIA.h + 4.4, -6.7);
    for (const m of [fundo, conector]) { m.rotation.y = Math.PI; m.castShadow = false; }

    // Folhas impressas da frente e das costas.
    const liso = (shape, desenha) => {
        const geo = mapeia(new THREE.ShapeGeometry(shape, fino ? 20 : 12), W, H);
        const mat = new THREE.MeshStandardMaterial({ map: pinta(W, H, escala, c => desenha(c, false)), normalMap: relevo(folha(W, H, fino ? 10 : 7, c => desenha(c, true)), { forca: fino ? 6 : 4.4, grao: fino ? .0062 : .0055 }), roughness: .6 });
        return [geo, mat];
    };
    const face = contorno(W - 4.2, H - 4.2, quinas.map(q => Math.max(1, q - 2.1)));
    face.holes.push(janela(4));
    poe(...liso(face, desenhaFrente), 0, 0, D / 2 + .02).castShadow = false;
    const verso = new THREE.Shape();
    {
        const b = BAIA.w / 2 + 1.7, y1 = H / 2 - 1.6, f = H / 2 - BAIA.h - 1.7, w = W / 2 - 1.6, h = H / 2 - 1.6, r = 4.4, g = 15.4, q = 2.9;
        // Vista por trás a quina grande troca de lado.
        verso.moveTo(-w + q, y1); verso.lineTo(-b, y1); verso.lineTo(-b, f + r); verso.absarc(-b + r, f + r, r, Math.PI, Math.PI * 1.5, false);
        verso.lineTo(b - r, f); verso.absarc(b - r, f + r, r, -Math.PI / 2, 0, false); verso.lineTo(b, y1);
        verso.lineTo(w - q, y1); verso.absarc(w - q, y1 - q, q, Math.PI / 2, 0, true); verso.lineTo(w, -h + q); verso.absarc(w - q, -h + q, q, 0, -Math.PI / 2, true);
        verso.lineTo(-w + g, -h); verso.absarc(-w + g, -h + g, g, -Math.PI / 2, -Math.PI, true); verso.lineTo(-w, y1 - q); verso.absarc(-w + q, y1 - q, q, Math.PI, Math.PI / 2, true);
    }
    const chapa = poe(...liso(verso, desenhaCostas), 0, 0, -D / 2 - .02);
    chapa.rotation.y = Math.PI; chapa.castShadow = false;

    // Moldura do visor, com a borda chanfrada e o vão por onde se vê o cristal mais fundo.
    const [lx, ly] = F(LENTE.x, LENTE.y), raios = [2.6, 2.6, 12.5, 2.6];
    const aro = contorno(LENTE.w + .9, LENTE.h + .9, raios.map(r => r + .45));
    aro.holes.push(contorno(VISOR.w, VISOR.h, [0, 0, 0, 0], new THREE.Path(), vx - lx, vy - ly));
    poe(new THREE.ShapeGeometry(aro, 16), new THREE.MeshStandardMaterial({ map: BRANCO, color: '#55534f', roughness: .9 }), lx, ly, D / 2 + .05).castShadow = false;
    const lente = contorno(LENTE.w, LENTE.h, raios);
    lente.holes.push(contorno(VISOR.w, VISOR.h, [0, 0, 0, 0], new THREE.Path(), vx - lx, vy - ly));
    poe(mapeia(new THREE.ShapeGeometry(lente, 20), LENTE.w, LENTE.h), new THREE.MeshStandardMaterial({ map: pinta(LENTE.w, LENTE.h, escala * 1.15, desenhaLente), roughness: .42 }), lx, ly, D / 2 + .12).castShadow = false;
    const fundura = 1.9, parede = new THREE.MeshBasicMaterial({ color: '#3c3b42' }), clara = new THREE.MeshBasicMaterial({ color: '#77757f' });
    for (const [w, x, y, gira, m] of [[VISOR.h, -VISOR.w / 2, 0, 'y', parede], [VISOR.h, VISOR.w / 2, 0, '-y', clara], [VISOR.w, 0, VISOR.h / 2, 'x', parede], [VISOR.w, 0, -VISOR.h / 2, '-x', clara]]) {
        const lado = gira.includes('y'), p = poe(lado ? new THREE.PlaneGeometry(fundura, w) : new THREE.PlaneGeometry(w, fundura), m, vx + x, vy + y, D / 2 + .1 - fundura / 2);
        p.rotation[lado ? 'y' : 'x'] = (gira[0] === '-' ? -1 : 1) * Math.PI / 2; p.castShadow = p.receiveShadow = false;
    }
    const uniforms = TELA.uniforms();
    uniforms.tela.value = texturaVisor;
    const visor = poe(new THREE.PlaneGeometry(VISOR.w, VISOR.h), new THREE.ShaderMaterial({ ...TELA, uniforms, toneMapped: false }), vx, vy, D / 2 - fundura + .1);
    visor.castShadow = false;
    // O acrílico só soma o reflexo do quarto por cima.
    const vidro = poe(mapeia(new THREE.ShapeGeometry(contorno(LENTE.w, LENTE.h, raios), 20), LENTE.w, LENTE.h), new THREE.MeshStandardMaterial({ color: '#000', roughness: .14, normalMap: riscos(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: .5 }), lx, ly, D / 2 + .3);
    vidro.castShadow = vidro.receiveShadow = false;
    const [ex, ey] = F(11.6, 35.8);
    poe(new THREE.CircleGeometry(1.25, 24), new THREE.MeshStandardMaterial({ map: BRANCO, color: '#4a1519', roughness: .3 }), ex, ey, D / 2 + .2).castShadow = false;
    const brasa = poe(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ map: pinta(8, 8, 16, desenhaBrasa), transparent: true, opacity: 0, depthWrite: false }), ex, ey, D / 2 + .22);
    brasa.castShadow = brasa.receiveShadow = false;

    // Direcional: uma peça só, que balança para o lado apertado.
    const borracha = new THREE.MeshStandardMaterial({ map: BRANCO, color: ESCURO, roughness: .42, normalMap: acetinado });
    const cruzeta = new THREE.Group();
    cruzeta.position.set(...F(COMANDOS.cruz.x, COMANDOS.cruz.y), D / 2 + .2);
    raiz.add(cruzeta);
    {
        const a = 3.6, b = 10.4, r = .75, s = new THREE.Shape();
        s.moveTo(-a + r, b); s.lineTo(a - r, b); s.quadraticCurveTo(a, b, a, b - r); s.lineTo(a, a);
        s.lineTo(b - r, a); s.quadraticCurveTo(b, a, b, a - r); s.lineTo(b, -a + r); s.quadraticCurveTo(b, -a, b - r, -a); s.lineTo(a, -a);
        s.lineTo(a, -b + r); s.quadraticCurveTo(a, -b, a - r, -b); s.lineTo(-a + r, -b); s.quadraticCurveTo(-a, -b, -a, -b + r); s.lineTo(-a, -a);
        s.lineTo(-b + r, -a); s.quadraticCurveTo(-b, -a, -b, -a + r); s.lineTo(-b, a - r); s.quadraticCurveTo(-b, a, -b + r, a); s.lineTo(-a, a);
        s.lineTo(-a, b - r); s.quadraticCurveTo(-a, b, -a + r, b);
        const cova = new THREE.Path(); cova.absarc(0, 0, 2.75, 0, Math.PI * 2, true); s.holes.push(cova);
        poe(new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: true, bevelThickness: .6, bevelSize: .5, bevelOffset: -.5, bevelSegments: 4, curveSegments: 14 }), borracha, 0, 0, -.2, cruzeta);
        const tigela = [[0, 1.05], [1.2, 1.2], [2.1, 1.65], [2.7, 2.35], [2.9, 2.56], [3.25, 2.62]].map(([x, y]) => new THREE.Vector2(x, y));
        poe(mapeia(new THREE.LatheGeometry(tigela.reverse(), 32).rotateX(Math.PI / 2), 1, 1), borracha, 0, 0, 0, cruzeta).castShadow = false;
    }
    const polido = casca(22, [[5, .8], [0, .14]], .016), emborrachado = casca(7, [[0, .8], [1, .6]], .11);
    const pecas = {};
    // Topo chato com uma leve cova e a quina marcada, como no botão injetado.
    const perfil = [[0, 2.5], [2.4, 2.53], [4.2, 2.62], [4.85, 2.64], [5.2, 2.55], [5.42, 2.32], [5.52, 1.95], [5.58, .6], [5.6, -1.6]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
    const tampa = mapeia(new THREE.LatheGeometry(perfil, fino ? 48 : 32).rotateX(Math.PI / 2), 1, 1);
    const brilhante = new THREE.MeshStandardMaterial({ map: BRANCO, color: VINHO, roughness: .33, normalMap: polido });
    for (const k of ['a', 'b']) pecas[k] = poe(tampa, brilhante, ...F(COMANDOS[k].x, COMANDOS[k].y), D / 2 + .3);
    const pilula = new THREE.ExtrudeGeometry(contorno(9.8, 3, [1.5, 1.5, 1.5, 1.5]), { depth: .9, bevelEnabled: true, bevelThickness: .5, bevelSize: .45, bevelOffset: -.45, bevelSegments: 3, curveSegments: 12 });
    const fosco = new THREE.MeshStandardMaterial({ map: BRANCO, color: BORRACHA, roughness: .82, normalMap: emborrachado });
    for (const k of ['select', 'start']) { pecas[k] = poe(pilula, fosco, ...F(COMANDOS[k].x - .7, COMANDOS[k].y - 1.6), D / 2 - .2); pecas[k].rotation.z = INCLINA; }

    // Laterais: estrias, rodinhas de volume e contraste, chave de ligar e tampa do cabo.
    const friso = new THREE.ExtrudeGeometry(contorno(1.6, 2.3, [.5, .5, .5, .5]), { depth: 11, bevelEnabled: false, curveSegments: 4 });
    poe(funde(Array.from({ length: 24 }, (_, i) => [friso, new THREE.Matrix4().makeTranslation((i & 1 ? 1 : -1) * (W / 2 - .1), 74 - 78 - (i >> 1) * 4.15, -13)])), plastico);
    const roda = new THREE.CylinderGeometry(6.4, 6.4, 2.6, 30).rotateZ(0), preto = new THREE.MeshStandardMaterial({ map: BRANCO, color: '#232326', roughness: .7 });
    const volume = poe(roda, preto, W / 2 - 5.2, 74 - 66, 2), contraste = poe(roda, preto, -W / 2 + 5.2, 74 - 47, 2);
    volume.rotation.x = contraste.rotation.x = Math.PI / 2;
    const chave = poe(new THREE.BoxGeometry(6.4, 2.4, 5), new THREE.MeshStandardMaterial({ map: BRANCO, color: '#8f8c88', roughness: .7 }), -33.6, H / 2 + .3, 5);
    for (let i = -1; i < 2; i++) poe(new THREE.BoxGeometry(.6, .7, 5), chave.material, i * 1.6, 1.3, 0, chave);
    poe(new THREE.BoxGeometry(1, 13, 7), new THREE.MeshStandardMaterial({ map: BRANCO, color: '#a9a6a1', roughness: .62 }), W / 2 - .2, 74 - 37, -1);

    const alvo = { cx: 0, cy: 0, a: 0, b: 0, select: 0, start: 0 }, agora = { ...alvo };
    return {
        raiz, uniforms, volume, contraste, visor, vidro,
        /** Lugar do cartucho encaixado, no referencial do aparelho (a etiqueta olha para trás). */
        encaixe: new THREE.Vector3(0, H / 2 - 65 / 2 + .4, -D / 2 + .5 + 3.9),
        botoes(presos) {
            alvo.cx = (presos.has('right') ? 1 : 0) - (presos.has('left') ? 1 : 0);
            alvo.cy = (presos.has('up') ? 1 : 0) - (presos.has('down') ? 1 : 0);
            for (const k of ['a', 'b', 'select', 'start']) alvo[k] = presos.has(k) ? 1 : 0;
        },
        /** Move as peças até o alvo; devolve true enquanto algo ainda se mexe. */
        anima(dt) {
            const k = 1 - Math.exp(-dt * 42);
            let mexe = false;
            for (const c in alvo) { const d = alvo[c] - agora[c]; if (Math.abs(d) > .004) { agora[c] += d * k; mexe = true; } else agora[c] = alvo[c]; }
            if (!mexe) return false;
            cruzeta.rotation.set(-agora.cy * .1, agora.cx * .1, 0);
            cruzeta.position.z = D / 2 + .2 - Math.min(1, Math.abs(agora.cx) + Math.abs(agora.cy)) * .55;
            for (const b of ['a', 'b']) pecas[b].position.z = D / 2 + .3 - agora[b] * 1.5;
            for (const b of ['select', 'start']) pecas[b].position.z = D / 2 - .2 - agora[b] * .75;
            return true;
        },
        energia(q) { chave.position.x = -33.6 + q * 3.4; brasa.material.opacity = q; uniforms.liga.value = q; }
    };
}

// ---------------------------------------------------------------- cartuchos
const CW = 57, CH = 65, CD = 7.6, ETIQUETA = { w: 42.5, h: 37, x: 28.5, y: 41 };

function desenhaCartucho(ctx, relevo) {
    ctx.fillStyle = relevo ? '#808080' : CINZA; ctx.fillRect(0, 0, CW, CH);
    if (!relevo) envelhece(ctx, CW, CH, 1.2);
    const vale = relevo ? '#303030' : '#5c5a60', luz = relevo ? '#b8b8b8' : '#a3a1a7';
    // Estrias dos dois lados da pílula com o nome.
    for (let i = 0; i < 6; i++) for (const [a, b] of [[0, 8.4], [48.6, CW]]) { ctx.fillStyle = vale; ctx.fillRect(a, 3.4 + i * 1.9, b - a, .7); ctx.fillStyle = luz; ctx.fillRect(a, 4.1 + i * 1.9, b - a, .3); }
    capsula(ctx, CW / 2, 8.6, 38.4, 9.4); ctx.fillStyle = relevo ? '#5a5a5a' : '#77757b'; ctx.fill(); ctx.lineWidth = .5; ctx.strokeStyle = vale; ctx.stroke();
    escreve(ctx, 'Nintendo', 11.6, 10, '800 3.7px Outfit', relevo ? '#d0d0d0' : '#96949b');
    escreve(ctx, 'GAME BOY', 28.9, 10.1, '600 4.7px Outfit', relevo ? '#d0d0d0' : '#96949b', { largura: 16.6, inclina: .1 });
    // Rebaixo da etiqueta e a seta que mostra para onde encaixar.
    ctx.beginPath(); ctx.roundRect(ETIQUETA.x - ETIQUETA.w / 2 - 1.3, ETIQUETA.y - ETIQUETA.h / 2 - 1.3, ETIQUETA.w + 2.6, ETIQUETA.h + 2.6, 2.4);
    ctx.fillStyle = relevo ? '#565656' : '#727076'; ctx.fill(); ctx.lineWidth = .45; ctx.strokeStyle = vale; ctx.stroke();
    ctx.fillStyle = relevo ? '#3c3c3c' : '#615f65'; ctx.beginPath(); ctx.moveTo(CW / 2, 64); ctx.lineTo(CW / 2 - 2.4, 61.6); ctx.lineTo(CW / 2 + 2.4, 61.6); ctx.fill();
}

let comum;
export function criaCartucho(arte, fino = true) {
    if (!comum) {
        const s = new THREE.Shape(), x = CW / 2, y = CH / 2;
        s.moveTo(-x + 1.4, y); s.lineTo(x - 5, y); s.lineTo(x - 5, y - 2.6); s.lineTo(x, y - 2.6); s.lineTo(x, -y + 1.6); s.absarc(x - 1.6, -y + 1.6, 1.6, 0, -Math.PI / 2, true);
        s.lineTo(-x + 1.6, -y); s.absarc(-x + 1.6, -y + 1.6, 1.6, -Math.PI / 2, -Math.PI, true); s.lineTo(-x, y - 1.4); s.absarc(-x + 1.4, y - 1.4, 1.4, Math.PI, Math.PI / 2, true);
        const corpo = new THREE.ExtrudeGeometry(s, { depth: CD - 1.4, bevelEnabled: true, bevelThickness: .7, bevelSize: .7, bevelOffset: -.7, bevelSegments: 3, curveSegments: 8 });
        corpo.translate(0, 0, -CD / 2 + .7);
        const e = fino ? 12 : 9;
        comum = {
            corpo, massa: new THREE.MeshStandardMaterial({ map: BRANCO, color: CINZA, roughness: .64, normalMap: casca(11, [[0, .45], [1, 1]], .1) }),
            face: mapeia(new THREE.ShapeGeometry(s, 8), CW, CH).scale((CW - 1.5) / CW, (CH - 1.5) / CH, 1),
            frente: new THREE.MeshStandardMaterial({ map: pinta(CW, CH, e, c => desenhaCartucho(c, false)), normalMap: relevo(folha(CW, CH, fino ? 10 : 7, c => desenhaCartucho(c, true)), { forca: fino ? 6 : 4.4, grao: fino ? .0062 : .0055 }), roughness: .64 }),
            papel: mapeia(new THREE.ShapeGeometry(contorno(ETIQUETA.w, ETIQUETA.h, [1.6, 1.6, 1.6, 1.6]), 8), ETIQUETA.w, ETIQUETA.h)
        };
    }
    const g = new THREE.Group();
    const poe = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
    poe(comum.corpo, comum.massa, 0, 0, 0).castShadow = true;
    poe(comum.face, comum.frente, 0, 0, CD / 2 + .02);
    poe(comum.papel, new THREE.MeshStandardMaterial({ map: pinta(ETIQUETA.w, ETIQUETA.h, fino ? 14 : 10, arte), roughness: .34 }), ETIQUETA.x - CW / 2, CH / 2 - ETIQUETA.y, CD / 2 + .06);
    return g;
}
export const CARTUCHO = { w: CW, h: CH, d: CD };
