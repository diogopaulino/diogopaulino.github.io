// Pequenos ajudantes de interface.

import { store } from '../state.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const real = list => list.flat().filter(c => c !== null && c !== undefined && c !== false);
export const fill = (node, ...children) => node.replaceChildren(...real(children));
export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else if (k === 'class') node.className = v;
        else if (k === 'style') for (const [name, value] of Object.entries(v)) node.style.setProperty(name, value);
        else if (k in node && !k.startsWith('aria') && k !== 'list' && k !== 'role') node[k] = v;
        else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...real(children));
    return node;
}

const PATHS = {
    more: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
    play: '<path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>',
    rec: '<circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', undo: '<path d="M9 5L4 10l5 5M4 10h10a5.5 5.5 0 010 11h-3"/>', redo: '<path d="M15 5l5 5-5 5M20 10H10a5.5 5.5 0 000 11h3"/>',
    save: '<path d="M12 4v11m-5-5l5 5 5-5M5 20h14"/>', upload: '<path d="M12 16V5m-5 5l5-5 5 5M5 20h14"/>', link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
    reset: '<path d="M4 12a8 8 0 108-8c-2.6 0-4.8 1.1-6.3 3M5 3v4.5h4.5"/>', plug: '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 01-10 0zM12 16v5"/>', wave: '<path d="M3 12h3l2.5-7 4 14 3-10 1.5 3h4"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
};
export function icon(name, size = 20) {
    const box = document.createElement('span');
    box.className = 'icon'; box.setAttribute('aria-hidden', 'true');
    box.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
    return box;
}
export const button = (label, props = {}, name) => el('button', { type: 'button', class: 'btn', ...props }, name && icon(name), label && el('span', {}, label));
export const iconButton = (name, label, props = {}) => el('button', { type: 'button', class: 'btn round', title: label, 'aria-label': label, ...props }, icon(name));

export function select(options, value, change, props = {}) {
    const node = el('select', { class: 'select', ...props, onchange: () => change(node.value) });
    node.fill = (list, v) => {
        node.replaceChildren(...list.map(o => o.group ? el('optgroup', { label: o.group }, o.items.map(([id, text]) => el('option', { value: id }, text))) : el('option', { value: o[0] }, o[1])));
        node.value = v;
    };
    node.fill(options, value);
    return node;
}
export const field = (label, control, className = '') => el('label', { class: `field ${className}` }, el('span', {}, label), control);

export function segmented(label, options, value, change) {
    const node = el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
    node.set = v => $$('button', node).forEach(b => { const same = b.dataset.v === String(v); b.setAttribute('aria-checked', String(same)); b.tabIndex = same ? 0 : -1; });
    options.forEach(([v, text]) => node.append(el('button', { type: 'button', role: 'radio', 'data-v': v, onclick: () => { node.set(v); change(v); } }, text)));
    node.addEventListener('keydown', e => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const all = $$('button', node), next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
        next.focus(); next.click();
    });
    node.set(value);
    return node;
}

// Deslizador com rótulo e valor legível.
export function slider({ label, value, min = 0, max = 1, step = .01, reset, format = v => v, input, done }) {
    const out = el('output', {}, format(value));
    const range = el('input', { type: 'range', min, max, step, 'aria-label': label });
    range.value = value;
    const paint = () => { out.textContent = format(+range.value); range.setAttribute('aria-valuetext', out.textContent); range.style.setProperty('--p', `${(range.value - min) / (max - min) * 100}%`); };
    range.addEventListener('input', () => { paint(); input?.(+range.value); });
    range.addEventListener('change', () => done?.(+range.value));
    const node = el('div', { class: 'slider' }, el('span', { class: 'slider-label' }, label), out, range);
    node.set = v => { if (+range.value !== v) range.value = v; paint(); };
    if (reset !== undefined) range.addEventListener('dblclick', () => { node.set(reset); input?.(reset); done?.(reset); });
    paint();
    return node;
}

// Ajustes que nem todo mundo usa ficam recolhidos. Quem abre encontra aberto na próxima vez.
const opened = Object.assign({}, store.read('abertos', {}));
export function fold(id, title, ...children) {
    const node = el('details', { class: 'fold', ontoggle: () => { if (!!opened[id] !== node.open) { opened[id] = node.open; store.write('abertos', opened); } } }, el('summary', {}, el('span', {}, title), icon('right', 18)), el('div', { class: 'fold-body' }, children));
    node.open = !!opened[id];
    return node;
}

let timer = 0;
export function toast(message, kind = '') {
    const node = $('#toast');
    node.textContent = message; node.dataset.kind = kind; node.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { node.hidden = true; }, kind === 'erro' ? 7000 : 3200);
}
export const guard = fn => async (...args) => { try { return await fn(...args); } catch (e) { console.error(e); toast(e.message || 'Algo deu errado.', 'erro'); } };

export function dialog(title, body, { wide = false, close } = {}) {
    const node = el('dialog', { class: `dialog ${wide ? 'wide' : ''}`, 'aria-label': title }, el('header', {}, el('h2', {}, title), iconButton('close', 'Fechar', { onclick: () => node.close() })), el('div', { class: 'dialog-body' }, body));
    node.addEventListener('click', e => { if (e.target === node) node.close(); });
    node.addEventListener('close', () => { node.remove(); close?.(); });
    document.body.append(node);
    node.showModal();
    return node;
}
export function download(blob, name) {
    const url = URL.createObjectURL(blob);
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
}
export const pickFile = (accept, multiple = false) => new Promise(done => {
    const input = el('input', { type: 'file', accept, multiple, onchange: () => done([...input.files]), oncancel: () => done([]) });
    input.click();
});
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const pt = (v, digits = 1) => v.toFixed(digits).replace('.', ',').replace('-', '−');
export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'timbre';
