/** Atalho de DOM: h('div.classe#id', { attrs, onclick }, ...filhos). Texto entra como texto, nunca como HTML. */
export function h(sel, props, ...filhos) {
    const [tag] = sel.split(/[.#]/), svg = ['svg', 'path', 'circle', 'rect', 'g', 'line', 'text', 'image'].includes(tag), el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag || 'div');
    for (const m of sel.matchAll(/([.#])([\w-]+)/g)) if (m[1] === '#') el.id = m[2]; else el.classList.add(m[2]);
    if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { filhos.unshift(props); props = null; }
    for (const [k, v] of Object.entries(props || {})) { if (v == null || (v === false && !(k.startsWith('aria-') && k !== 'aria-current'))) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b); else if (k in el && !svg && k !== 'list') el[k] = v; else el.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v); }
    el.append(...filhos.flat(3).filter((x) => x != null && x !== false)); return el;
}
const P = {
    ilha: 'M3 18c3-1.6 6-1.6 9 0s6 1.6 9 0M5.5 14.5 10 6l3 5 2-3 3.8 6.5', animais: 'M3 15c2-5 6-6 9-6 1-3 3-4 6-4l3 2.6-2.5 1.2c0 4-2 6.200-5 6.700l.5 4.500h-2l-1.500-4.500-2.500.5L7 20H5l.8-5L3 15Z', ovo: 'M12 3c3.600 0 6.500 6 6.500 10.300A6.500 6.500 0 0 1 12 20.500a6.500 6.500 0 0 1-6.500-7.200C5.500 9 8.400 3 12 3Zm-6 10 3-2 2.500 2.500L14 11l4 2.500', pegada: 'M12 21c-2.500 0-3.500-2-3-4 .5-1.600-1.500-3-3-5.500S5 6 6 6s1.800 2.500 3 4.500C10 9 10.500 3 12 3s2 6 3 7.500C16.200 8.500 17 6 18 6s1.500 3 0 5.500-3.500 3.900-3 5.500c.5 2-.5 4-3 4Z', impacto: 'M13.500 14.500a4 4 0 1 1-5-5 4 4 0 0 1 5 5ZM13 9l8-6M15 11l5-3M11 7l3-5M4 20l2-2', tempo: 'M12 7v5l3.500 2M12 3a9 9 0 1 1-8.500 6M3 4v5h5', camera: 'M4 8h3l1.500-2.500h7L17 8h3v11H4V8Zm8 8.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600Z', museu: 'M4 20h16M5 9h14L12 4 5 9Zm2 0v8m3.300-8v8m3.400-8v8M17 9v8M5 17h14', som: 'M4 10v4h3.500L12 18V6L7.500 10H4Zm11-1.500a5 5 0 0 1 0 7M17.500 6a8.500 8.500 0 0 1 0 12', mudo: 'M4 10v4h3.500L12 18V6L7.500 10H4Zm12 0 4 4m0-4-4 4', ant: 'm14.500 5-7 7 7 7', prox: 'm9.500 5 7 7-7 7', fecha: 'm6 6 12 12M18 6 6 18', cima: 'm6 14.500 6-6 6 6', anda: 'M12 21c-2.500 0-3.500-2-3-4 .5-1.600-1.500-3-3-5.500S5 6 6 6s1.800 2.500 3 4.500C10 9 10.500 3 12 3s2 6 3 7.500C16.200 8.500 17 6 18 6s1.500 3 0 5.500-3.500 3.900-3 5.500c.5 2-.5 4-3 4Z', voz: 'M4 7c4 0 6 1 9 1l7-3v4l-5 3 5 3v4l-7-3c-3 0-5 1-9 1 2-3 2-7 0-10Z', corpo: 'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4', cabeca: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Zm9.500 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', morde: 'M4 5c6 0 10 0 16 3M4 19c6 0 10 0 16-3M7 5.200l1.200 3.300L9.600 5.500l1.500 3.200 1.300-2.900 1.600 3 1.300-2.500M7 18.800l1.200-3.300 1.400 3 1.500-3.200 1.300 2.900 1.600-3 1.300 2.500', toca: 'm8 5 11 7-11 7V5Z', pausa: 'M8 5v14m8-14v14', foto: 'M4 5h16v14H4V5Zm0 11 5-5 4 4 2.500-2.500L20 16', lupa: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5', regua: 'M8 3h8v18H8V3Zm0 4h4M8 11h3m-3 4h4', gira: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500',
};
export const icone = (n, t = 20) => h('svg', { viewBox: '0 0 24 24', width: t, height: t, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, h('path', { d: P[n] }));
export const botao = (ic, rot, onclick, extra = {}) => h('button.acao', { type: 'button', onclick, title: rot, 'aria-label': rot, ...extra }, icone(ic), h('span', rot));
export function regua(rot, { min, max, passo = 1, valor, un = '', fmt = (v) => v, muda }) {
    const saida = h('output', `${fmt(valor)}${un}`), r = h('input', { type: 'range', min, max, step: passo, value: valor, 'aria-label': rot }), pinta = () => r.style.setProperty('--p', `${((r.value - min) / (max - min)) * 100}%`);
    const poe = (v) => { r.value = v; saida.textContent = `${fmt(+r.value)}${un}`; r.setAttribute('aria-valuetext', saida.textContent); pinta(); };
    r.addEventListener('input', () => { poe(r.value); muda(+r.value); }); poe(valor);
    return Object.assign(h('label.regua', h('span', rot), saida, r), { poe, entrada: r, get valor() { return +r.value; } });
}
/** Abas com setas do teclado. itens: [chave, rótulo] */
export function abas(itens, ativa, muda) {
    const g = h('div.abas', { role: 'tablist' }), bs = itens.map(([k, r]) => h('button', { type: 'button', role: 'tab', onclick: () => vai(k) }, r));
    const vai = (k, avisa = true) => { itens.forEach(([q], i) => { bs[i].setAttribute('aria-selected', q === k); bs[i].tabIndex = q === k ? 0 : -1; }); if (avisa) { muda(k); const i = itens.findIndex((x) => x[0] === k); bs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
    g.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (bs.indexOf(document.activeElement) + d + bs.length) % bs.length; bs[i].focus(); vai(itens[i][0]); });
    g.append(...bs); vai(ativa, false); return Object.assign(g, { vai });
}
export const dado = (k, v) => h('div.dado', h('dt', k), h('dd', v));
