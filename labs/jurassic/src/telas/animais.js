import { h, icone } from '../ui.js';
import { ESPECIES, ACERVO, OUTRAS, porId, ehDino, br, massa } from '../dados.js';
import { FOTOS } from '../fotos.js';
import { galeria } from './fotos.js';

const FILTROS = [['todos', 'Todos', () => true], ['terra', 'Terra', (e) => e.tipo === 'terra'], ['agua', 'Água', (e) => e.tipo === 'agua'], ['ar', 'Ar', (e) => e.tipo === 'ar'], ['cinema', 'No cinema', (e) => e.filme], ['carn', 'Carnívoros', (e) => /carn|pisc/.test(e.dieta)], ['herb', 'Herbívoros', (e) => /herb/.test(e.dieta)]];
const estado = { f: 'todos', q: '' };

const cartao = (e) => h('a.bicho', { href: `#/${e.acervo ? 'acervo' : 'animal'}/${e.id}` }, h('span', { class: e.acervo ? 'bicho-foto real' : 'bicho-foto' }, h('img', { src: e.acervo ? `assets/fotos/${FOTOS.find((f) => f.g === e.foto).f}` : `assets/cards/${e.id}.webp`, alt: '', loading: 'lazy', width: 640, height: 480 }), h('em', e.acervo ? 'Fóssil' : '3D')), h('b', e.curto), h('small', `${br(e.comp, 1)} m · ${e.massa ? massa(e.massa) : `há ${e.ma[0]} mi de anos`} · ${e.dieta}`));

export async function abre(ctx) {
    const grade = h('div.grade'), cont = h('p.conta', { role: 'status' }), norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const bs = FILTROS.map(([k, r]) => h('button.chip', { type: 'button', onclick: () => { estado.f = k; pinta(); } }, r));
    function pinta() { const f = FILTROS.find((x) => x[0] === estado.f)[2], q = norm(estado.q), x = [...ESPECIES, ...ACERVO].filter((e) => f(e) && (!q || norm(`${e.nome} ${e.sig || ''} ${e.local || ''} ${e.dieta}`).includes(q))); grade.replaceChildren(...x.map(cartao)); cont.textContent = x.length ? `${x.length} ${x.length === 1 ? 'animal' : 'animais'}` : 'Nenhum animal com esse filtro.'; bs.forEach((b, i) => b.setAttribute('aria-pressed', FILTROS[i][0] === estado.f)); }
    const busca = h('label.busca', icone('lupa', 18), h('input', { type: 'search', placeholder: 'Nome, lugar ou dieta', 'aria-label': 'Buscar animal', value: estado.q, oninput: (e) => { estado.q = e.target.value; pinta(); } }));
    pinta();
    ctx.folha(h('div.pagina', h('div.capa', h('p.olho', 'Animais'), h('h2', 'Escolha quem você quer ver de perto'), h('p.guia', 'Com o selo 3D, o animal aparece vivo e se mexe. Com o selo Fóssil, você vê fotos do achado verdadeiro.')), h('div.filtros', busca, h('div.chips', bs)), cont, grade,
        h('section.outras', h('h3', 'Também vistos no cinema'), h('p.nota', 'Espécies reais dos filmes, sem escultura ou foto livre por aqui. Os híbridos de laboratório ficaram de fora: nunca existiram.'), h('div.tabela', OUTRAS.map(([n, f, q, t, x]) => h('div', h('b', n), h('span', `${q.replace(' Ma', ' mi de anos')} · ${t}`), h('span', x), h('small', f)))))));
    return { titulo: 'Animais' };
}

export async function acervo(ctx, [id]) {
    const e = porId[id]; if (!e?.acervo) return ctx.vai('animais'); const d = (a, b) => h('div.dado', h('dt', a), h('dd', b));
    ctx.folha(h('div.pagina.estreita', h('a.volta', { href: '#/animais' }, icone('ant', 16), 'Todos os animais'), h('div.capa', h('p.olho', `${{ terra: 'Terra', agua: 'Água', ar: 'Ar' }[e.tipo]} · ${ehDino(e) ? 'Dinossauro' : 'Não é dinossauro'}`), h('h2', e.nome), h('p.guia', e.resumo)), h('dl.dados', d('Tamanho', `${br(e.comp, 1)} m`), d('Viveu há', `${e.ma[0]} a ${e.ma[1]} milhões de anos`), d('Dieta', e.dieta), d('No cinema', e.filme ? `desde ${e.filme}` : 'não apareceu')), galeria(e.foto)));
    return { titulo: e.curto };
}
