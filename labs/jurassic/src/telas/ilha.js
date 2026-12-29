import { h, icone } from '../ui.js';
import { som } from '../som.js';
import { PONTOS } from '../pontos.js';

const LUGAR = {
    animais: ['Vale dos gigantes', 'Catálogo vivo, em tamanho real', 'animais'], bercario: ['Berçário', 'Ovos, embriões e nascimento', 'ovo'], pegadas: ['Praia das pegadas', 'A lama conta a velocidade', 'pegada'], safari: ['Trilha do safári', 'A pé, com uma câmera na mão', 'camera'],
    museu: ['Museu', 'Fósseis reais em 3D', 'museu'], tempo: ['Mirante do tempo', '252 milhões de anos num globo', 'tempo'], impacto: ['Observatório', 'O dia em que tudo acabou', 'impacto'], 'animal/tylosaurus': ['Mar interior', 'Quem mandava na água', 'animais'], 'animal/quetzalcoatlus': ['Penhasco dos ventos', 'Quem mandava no ar', 'animais'],
};
const VISTO = 'jurassic.chegada'; const viu = () => { try { return sessionStorage.getItem(VISTO); } catch { return null; } }, marca = () => { try { sessionStorage.setItem(VISTO, '1'); } catch { /* navegação privada */ } };

export async function abre(ctx, [modo]) {
    const pula = modo !== 'voo' && (viu() || ctx.reduzido), raiz = h('div.ilha'), fig = h('picture', h('source', { media: '(max-aspect-ratio: 1/1)', srcset: 'assets/ilha/retrato.webp' }), h('img', { src: 'assets/ilha/mapa.webp', alt: 'Ilha tropical vista do alto, com montanhas, cachoeiras, mata e praias', width: 2560, height: 1440, fetchPriority: 'high' })), camada = h('nav.lugares', { 'aria-label': 'Lugares da ilha' }), im = fig.lastChild;
    for (const [r, [n, d, ic]] of Object.entries(LUGAR)) camada.append(h('a.lugar', { href: `#/${r}`, 'data-r': r }, h('i', icone(ic, 20)), h('span', h('b', n), h('small', d))));
    const boas = h('div.boas', h('p.olho', 'Reserva Âmbar'), h('h2', 'Eles andaram por aqui'), h('p', 'Uma ilha para ver de perto quem viveu, caçou e desapareceu. Escolha um lugar.'), h('div.linha', h('a.primario', { href: '#/safari' }, icone('camera'), 'Jogar safári'), h('a.quieto', { href: '#/animal/trex' }, 'Ver o T. rex'), h('button.quieto', { type: 'button', onclick: () => ctx.vai('ilha/voo') }, icone('gira', 18), 'Chegada')));
    function poe() { const W = raiz.clientWidth, H = raiz.clientHeight, ret = W / H <= 1, [iw, ih] = ret ? [1440, 2160] : [2560, 1440], k = Math.max(W / iw, H / ih), P = PONTOS[ret ? 'retrato' : 'mapa']; for (const a of camada.children) { const [x, y] = P[a.dataset.r]; a.style.left = `${(W - iw * k) / 2 + x * iw * k}px`; a.style.top = `${Math.min((H - ih * k) / 2 + (1 - y) * ih * k, H - (H < 520 ? 82 : 110))}px`; a.classList.toggle('esq', x > .8 || /tempo|quetzal/.test(a.dataset.r)); } }
    raiz.append(fig, h('div.nevoa', { 'aria-hidden': 'true' }), camada, boas); ctx.folha(raiz, true); const ro = new ResizeObserver(poe); ro.observe(raiz); poe(); const chega = () => raiz.classList.add('chegou'); let fim = () => {};
    if (pula) requestAnimationFrame(chega);
    else {
        const v = h('video.voo', { src: 'assets/ilha/voo.mp4', poster: 'assets/ilha/voo.webp', muted: true, playsInline: true, preload: 'auto', 'aria-label': 'Voo de helicóptero até a ilha' }), leg = h('p.legenda', { 'aria-live': 'polite' }), bt = h('button.quieto.pular', { type: 'button', onclick: () => fim() }, 'Pular a chegada', icone('prox', 18)), cx = h('div.chegada', v, h('div.faixas', { 'aria-hidden': 'true' }), leg, bt); raiz.append(cx);
        const FALAS = [[.4, 'Ali. Depois das nuvens baixas.'], [3.6, 'Nenhum mapa mostra esta ilha.'], [6.8, 'Bem-vindo à Reserva Âmbar.']]; let feito = false;
        fim = () => { if (feito) return; feito = true; marca(); som.helicoptero(false); som.ambiente('mata'); chega(); cx.classList.add('some'); setTimeout(() => cx.remove(), 1400); };
        v.addEventListener('timeupdate', () => { const f = FALAS.findLast((x) => v.currentTime >= x[0]); if (f && leg.textContent !== f[1]) { leg.textContent = f[1]; leg.classList.remove('entra'); void leg.offsetWidth; leg.classList.add('entra'); } if (v.duration - v.currentTime < .15) fim(); }); v.addEventListener('ended', fim); v.addEventListener('error', fim); await im.decode?.().catch(() => {}); som.helicoptero(true); v.play().catch(fim);
    }
    if (pula) som.ambiente('mata');
    return { titulo: 'Ilha', fecha: () => { ro.disconnect(); som.helicoptero(false); } };
}
