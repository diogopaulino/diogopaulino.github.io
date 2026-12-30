import { Palco } from './palco.js';
import { andamento, reduzido } from './motor.js';
import { h, icone } from './ui.js';
import { som } from './som.js';
import { DESCOBERTAS, passagem } from './telas/descobrir.js';

const $ = (s) => document.querySelector(s), raiz = $('#app'), painel = $('#painel'), conteudo = $('#painelConteudo'), alca = $('#alca'), alcaRot = $('#alcaRotulo'), acoes = $('#acoes'), folha = $('#folha'), veu = $('#veu'), barra = $('#veuBarra'), aviso = $('#aviso');
const MENU = [['ilha', 'Ilha', 'ilha'], ['animais', 'Animais', 'animais'], ['safari', 'Safári', 'camera'], ['descobrir', 'Descobrir', 'lupa']];
const ROTAS = {
    ilha: ['./telas/ilha.js', 'abre', false], animais: ['./telas/animais.js', 'abre', false], acervo: ['./telas/animais.js', 'acervo', false], creditos: ['./telas/creditos.js', 'abre', false], descobrir: ['./telas/descobrir.js', 'abre', false],
    animal: ['./telas/especie.js', 'abre', true], bercario: ['./telas/bercario.js', 'abre', true], pegadas: ['./telas/pegadas.js?v=2', 'abre', true], safari: ['./telas/safari.js', 'abre', true], museu: ['./telas/museu.js', 'abre', true], tempo: ['./telas/tempo.js', 'abre', true], impacto: ['./telas/impacto.js', 'abre', true],
};
const paisagemCurta = matchMedia('(max-height: 520px) and (orientation: landscape)');
let palco, atual, vez = 0;

const menu = $('#menu'); menu.append(...MENU.map(([r, n, i]) => h('a', { href: `#/${r}`, 'data-r': r }, icone(i, 22), h('span', n))));

/** Área livre do palco: tela menos cabeçalho, menu e painel. */
function areaLivre() {
    if (!palco) return;
    const W = palco.canvas.clientWidth, H = palco.canvas.clientHeight;
    const topo = $('.lab-topo').getBoundingClientRect().bottom, nav = menu.getBoundingClientRect();
    const recolhidoAoLado = paisagemCurta.matches && painel.dataset.alto === 'baixo';
    const p = painel.hidden || recolhidoAoLado ? null : painel.getBoundingClientRect();
    let x1 = W, y1 = nav.top || H;
    const lado = p && p.height > H * .5 && p.width < W * .7;
    if (p) { if (lado) x1 = p.left; else y1 = Math.min(y1, H - (painel.dataset.alto === 'baixo' ? 62 : p.height) - (H - nav.top)); }
    const bs = [...acoes.querySelectorAll('.palco-base')].reduce((a, e) => Math.max(a, e.offsetHeight), 0), tp = [...acoes.querySelectorAll('.palco-topo')].reduce((a, e) => Math.max(a, e.offsetHeight), 0); document.documentElement.style.setProperty('--livre-x', `${x1}px`); document.documentElement.style.setProperty('--livre-y', `${H - y1}px`);
    const y0 = topo + tp; palco.area(12, y0, x1 - 24, Math.max(y1 - bs - 14 - y0, 70));
}
const mede = () => { areaLivre(); atual?.mede?.(); };
function altura(a) {
    painel.dataset.alto = a;
    alca.setAttribute('aria-expanded', a !== 'baixo');
    alca.setAttribute('aria-label', a === 'baixo' ? 'Abrir painel' : 'Recolher painel');
    mede();
}
const niveis = ['baixo', 'meio', 'alto'];
let arraste = null, arrastou = false;
alca.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || arraste) return;
    arraste = { id: e.pointerId, y: e.clientY };
    arrastou = false;
    alca.setPointerCapture(e.pointerId);
});
alca.addEventListener('pointerup', (e) => {
    if (arraste?.id !== e.pointerId) return;
    const delta = e.clientY - arraste.y;
    arraste = null;
    if (Math.abs(delta) < 24) return;
    arrastou = true;
    // Deitado, o painel já ocupa a lateral inteira: não existe nível "alto".
    const maximo = paisagemCurta.matches ? 1 : 2;
    const nivel = Math.min(niveis.indexOf(painel.dataset.alto), maximo) + (delta < 0 ? 1 : -1);
    altura(niveis[Math.max(0, Math.min(maximo, nivel))]);
});
for (const tipo of ['pointercancel', 'lostpointercapture']) {
    alca.addEventListener(tipo, (e) => {
        if (arraste?.id === e.pointerId) arraste = null;
    });
}
alca.addEventListener('click', (e) => {
    if (arrastou && e.detail > 0) {
        arrastou = false;
        return;
    }
    altura(painel.dataset.alto === 'baixo' ? 'meio' : 'baixo');
});

const ctx = {
    reduzido, som, get palco() { return palco; },
    vai: (r) => { location.hash = `#/${r}`; return null; },
    painel(no, rot) { const p = passagem(raiz.dataset.tela); if (p) no.prepend(p); conteudo.replaceChildren(no); conteudo.scrollTop = 0; alcaRot.textContent = rot || ''; painel.hidden = false; altura('meio'); },
    painelAbre: () => altura('meio'), painelFecha: () => altura('baixo'),
    acoes(...nos) { acoes.replaceChildren(...nos); areaLivre(); },
    folha(no, cheia) { folha.replaceChildren(no); folha.classList.toggle('cheia', !!cheia); if (!cheia) no.append(h('footer.lab-foot', h('a', { href: '#/creditos' }, 'Créditos e fontes'), h('a', { href: '/' }, '← voltar para home'))); folha.hidden = false; folha.scrollTop = 0; },
    async espera(p) { carrega(true); try { return await p; } finally { carrega(false); } },
    /** Liga o som sozinho quando a pessoa pede um som, a menos que ela já tenha escolhido o silêncio. */
    async comSom(f) { if (!som.ligado && !calado) { try { await som.liga(true); } catch (e) { console.error(e); } pintaSom(); } f(); },
    avisa(t) { aviso.textContent = t; aviso.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => { aviso.hidden = true; }, 4200); },
};
let nVeu = 0, base = 0; function carrega(sim) { nVeu = Math.max(0, nVeu + (sim ? 1 : -1)); if (sim && nVeu === 1) base = andamento.feito; veu.classList.toggle('ativo', nVeu > 0); veu.setAttribute('aria-hidden', !nVeu); progride(); }
function progride() { const t = Math.max(1, andamento.total - base), f = andamento.feito - base; barra.style.transform = `scaleX(${nVeu ? .06 + .94 * Math.min(1, f / t) : 1})`; } andamento.aviso = progride;

function semWebgl(e) { console.error(e); $('#errorOverlay').hidden = false; veu.classList.remove('ativo'); }

async function rota() {
    let partes;
    try {
        partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    } catch {
        partes = [];
    }
    const [r0, ...args] = partes;
    const r = Object.hasOwn(ROTAS, r0) ? r0 : 'ilha';
    const [mod, fn, tresD] = ROTAS[r], eu = ++vez;
    try { atual?.fecha?.(); } catch (e) { console.error(e); } atual = null; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); raiz.dataset.tela = r;
    const ativo = r === 'animal' || r === 'acervo' ? 'animais' : DESCOBERTAS.some((d) => d[0] === r) ? 'descobrir' : r; menu.querySelectorAll('a').forEach((a) => { if (a.dataset.r === ativo) { a.setAttribute('aria-current', 'page'); if (menu.scrollWidth > menu.clientWidth) menu.scrollTo({ left: a.offsetLeft - menu.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' }); } else a.removeAttribute('aria-current'); });
    acoes.replaceChildren(); carrega(true);
    try {
        if (tresD && !palco) { try { palco = new Palco($('#palco')); } catch (e) { semWebgl(e); return; } }
        if (palco) { palco.limpa(); palco.canvas.style.visibility = 'hidden'; }
        if (tresD) { folha.hidden = true; folha.replaceChildren(); }
        painel.hidden = true; if (palco) areaLivre();
        const m = await import(mod); if (eu !== vez) return; const t = await m[fn](ctx, args); if (eu !== vez) { t?.fecha?.(); return; }
        if (!tresD && palco) palco.pausado = true; atual = t; if (t) { document.title = `${t.titulo} · Jurassic | Diogo Paulino`; if (tresD) { areaLivre(); t.mede?.(); palco.canvas.style.visibility = ''; } }
        raiz.dataset.pronta = r;
    } catch (e) { if (eu !== vez) return; console.error(e); ctx.folha(h('div.pagina.estreita', h('header.capa', h('p.olho', 'Falha ao carregar'), h('h2', 'Esta parte da ilha não respondeu'), h('p.guia', 'Confira a conexão e tente de novo.')), h('button.primario', { type: 'button', onclick: rota }, 'Tentar de novo'))); }
    finally { carrega(false); }
}
addEventListener('hashchange', () => { delete raiz.dataset.pronta; rota(); }); addEventListener('resize', mede); new ResizeObserver(() => areaLivre()).observe(painel);

let calado = false; const bs = $('#som'); const pintaSom = () => { bs.replaceChildren(icone(som.ligado ? 'som' : 'mudo')); bs.setAttribute('aria-pressed', som.ligado); bs.title = som.ligado ? 'Desligar o som' : 'Ligar o som'; bs.setAttribute('aria-label', bs.title); };
addEventListener('click', (e) => { if (e.target.closest('#som')) { calado = som.ligado; som.liga(!som.ligado).then(pintaSom); } });
const esperaTopo = () => { const v = $('.header-actions'); if (!v) return requestAnimationFrame(esperaTopo); v.prepend(bs); bs.hidden = false; pintaSom(); mede(); }; esperaTopo();
window.jurassic = { get atual() { return atual; }, get palco() { return palco; }, ctx }; rota();
