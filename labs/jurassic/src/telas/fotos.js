import { h, icone } from '../ui.js';
import { FOTOS } from '../fotos.js';

const LIC = { CC0: 'https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br', 'CC BY': 'https://creativecommons.org/licenses/by/4.0/deed.pt-br' };
export const credito = (f) => h('span', `${f.cat} · ${f.inst}${f.por ? ` · foto: ${f.por}` : ''} · `, h('a', { href: `https://www.gbif.org/occurrence/${f.occ}`, target: '_blank', rel: 'noopener' }, 'registro'), ' · ', h('a', { href: LIC[f.lic], target: '_blank', rel: 'noopener license' }, f.lic));

/** Fotos de fósseis de coleções de museus, com crédito e licença junto de cada uma. */
export function galeria(genero) {
    const x = FOTOS.filter((f) => f.g === genero); if (!x.length) return h('p.nota', 'Sem foto com licença livre no acervo consultado.');
    return h('div.fotos', x.map((f, i) => h('figure', h('button', { type: 'button', 'aria-label': `Ampliar foto de ${f.sp}`, onclick: () => amplia(x, i) }, h('img', { src: `assets/fotos/${f.f}`, width: f.w, height: f.h, loading: 'lazy', alt: `Fóssil de ${f.sp}, peça ${f.cat}` })), h('figcaption', h('i', f.sp), credito(f)))));
}

export function amplia(x, i) {
    const d = h('dialog.luz', { 'aria-label': 'Foto ampliada' }), vai = (k) => () => { i = (i + k + x.length) % x.length; poe(); };
    const poe = () => { const f = x[i]; d.replaceChildren(h('img', { src: `assets/fotos/${f.f}`, width: f.w, height: f.h, alt: `Fóssil de ${f.sp}, peça ${f.cat}` }), h('p', h('i', f.sp), ' ', credito(f)), h('div.luz-acoes', x.length > 1 ? h('button', { type: 'button', 'aria-label': 'Anterior', onclick: vai(-1) }, icone('ant')) : '', h('button', { type: 'button', 'aria-label': 'Fechar', onclick: () => d.close() }, icone('fecha')), x.length > 1 ? h('button', { type: 'button', 'aria-label': 'Próxima', onclick: vai(1) }, icone('prox')) : '')); };
    d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); poe(); document.body.append(d); d.showModal();
}
