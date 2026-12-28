// Amplificador: foto do equipamento e o painel de botões logo abaixo.

import { AMPS } from '../dsp/catalog.js';
import { amp as makeAmp } from '../presets.js';
import { control } from './controls.js';
import { $, el } from './dom.js';
import { show } from '../dsp/catalog.js';

const ART = new URL('../assets/amps/', import.meta.url), PARTS = new URL('../assets/pecas/', import.meta.url);
const PANEL = {
    cristal: ['preto', '#15171a', '#d9dee2'], palha: ['preto', '#b4b7ba', '#1d1f22'], sino: ['preto', '#7d2a1a', '#ffe6bf'], brado: ['preto', '#b8924e', '#17120a'],
    fornalha: ['aluminio', '#1a1b1e', '#ff9a7a'], geladeira: ['preto', '#a6acb1', '#15181b'], cais: ['aluminio', '#1b1d20', '#ffb469'], varanda: ['creme', '#d5c6a2', '#38200f']
};

export function createAmp({ root, state, commit }) {
    const shelf = el('div', { class: 'amp-shelf', role: 'radiogroup', 'aria-label': 'Amplificador' }), photo = el('img', { class: 'amp-photo', width: 1440, height: 900, decoding: 'async' }), glow = el('i', { class: 'glow' });
    const panel = el('div', { class: 'amp-panel' }), about = el('p', { class: 'about' }), title = el('h2', {}), power = el('button', { type: 'button', class: 'power', onclick: () => { state().amp.on = !state().amp.on; commit(true); render(); } });
    root.append(shelf, el('div', { class: 'amp-stage' }, el('div', { class: 'amp-view' }, photo, glow), el('div', { class: 'amp-title' }, title, about, power)), panel);
    for (const [id, a] of Object.entries(AMPS)) shelf.append(el('button', {
        type: 'button', role: 'radio', 'data-id': id, onclick: () => { const { level } = state().amp.params; state().amp = makeAmp(id, { level }, true); commit(true, { cab: a.cab }); render(); }
    }, el('img', { src: new URL(`${id}-p.webp`, ART).href, alt: '', loading: 'lazy', width: 240, height: 150 }), el('strong', {}, a.name), el('small', {}, a.kind)));
    shelf.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
        const all = [...shelf.children], next = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; e.preventDefault(); next.focus(); next.click();
    });
    let current = '', knobs = {};
    function render() {
        const { amp } = state(), spec = AMPS[amp.id];
        root.classList.toggle('off', !amp.on);
        power.setAttribute('aria-pressed', String(amp.on)); power.setAttribute('aria-label', amp.on ? 'Desligar amplificador' : 'Ligar amplificador'); power.textContent = amp.on ? 'Ligado' : 'Desligado';
        if (current !== amp.id) {
            current = amp.id;
            photo.src = new URL(`${amp.id}.webp`, ART).href; photo.alt = `Amplificador ${spec.name}`;
            title.textContent = spec.name; about.textContent = spec.about;
            const [cap, color, ink] = PANEL[amp.id];
            panel.style.setProperty('--panel', color); panel.style.setProperty('--ink', ink);
            knobs = {};
            panel.replaceChildren(...spec.params.map(p => {
                const value = el('small', {}), part = el('div', { class: `big-knob ${p.steps ? 'flip' : ''}` });
                if (p.steps) { const img = el('img', { alt: '', draggable: false }); part.append(img); part.paint = v => { img.src = new URL(`alavanca-${v ? 'cima' : 'baixo'}.webp`, PARTS).href; value.textContent = show(p, v); }; }
                else { part.append(el('img', { src: new URL(`botao-${cap}.webp`, PARTS).href, alt: '', draggable: false }), el('i', { class: `mark ${cap}` })); part.paint = v => { value.textContent = show(p, v); }; }
                knobs[p.id] = control(part, p, amp.params[p.id], v => { state().amp.params[p.id] = v; commit(false); });
                return el('div', { class: 'cell' }, part, el('span', {}, p.label), value);
            }));
        }
        for (const [id, k] of Object.entries(knobs)) k.set(amp.params[id]);
        for (const b of shelf.children) { const same = b.dataset.id === amp.id; b.setAttribute('aria-checked', String(same)); b.tabIndex = same ? 0 : -1; }
    }
    return { render, heat: v => glow.style.setProperty('--heat', v.toFixed(2)), show: () => $('[aria-checked="true"]', shelf)?.scrollIntoView({ inline: 'center', block: 'nearest' }) };
}
