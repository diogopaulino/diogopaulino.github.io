// Pedaleira: pedais fotografados, com as peças móveis desenhadas por cima.

import { PEDALS, defaults, fromKnob, show, toKnob } from '../dsp/catalog.js';
import { SKINS } from './skins.js';
import { control } from './controls.js';
import { $, $$, button, dialog, el, fill, icon, iconButton, segmented, slider } from './dom.js';
import { pedal } from '../presets.js';

const ART = new URL('../assets/pedais/', import.meta.url), PARTS = new URL('../assets/pecas/', import.meta.url);
const mm = v => `calc(var(--mm) * ${v})`;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

export function pedalView(item, { change, toggle, tap }) {
    const spec = PEDALS[item.type], skin = SKINS[item.type], parts = {};
    const node = el('article', { class: 'pedal', 'data-uid': item.uid, 'aria-label': `${spec.name}, ${spec.kind}`, style: { width: mm(skin.w), height: mm(skin.h), '--led': skin.led } },
        el('img', { src: new URL(`${item.type}.webp`, ART).href, alt: '', draggable: false, decoding: 'async', style: { left: mm(-7), top: mm(-7), width: mm(skin.w + 14), height: mm(skin.h + 14) } }));
    for (const c of skin.controls) {
        const p = spec.params.find(q => q.id === c.id), size = { knob: [21, 23], switch: [21, 23], slide: [12, c.travel + 8], treadle: [c.w, c.h] }[c.type];
        const part = el('div', { class: `part ${c.type}`, style: { left: mm(c.x - size[0] / 2), top: mm(c.y - size[1] / 2), width: mm(size[0]), height: mm(size[1]) } });
        if (c.type === 'knob') part.append(el('i', { class: `mark ${skin.cap}`, style: { height: mm(c.r) } }));
        if (c.type === 'switch') {
            const img = el('img', { alt: '', draggable: false }), text = el('b', {});
            part.append(img, text);
            part.paint = v => { const t = toKnob(p, v); img.src = new URL(`alavanca-${t < .3 ? 'cima' : t > .7 ? 'baixo' : 'meio'}.webp`, PARTS).href; text.textContent = show(p, v); };
        }
        if (c.type === 'slide') part.append(el('img', { class: 'cap', src: new URL('cursor.webp', PARTS).href, alt: '', draggable: false }));
        if (c.type === 'treadle') part.append(el('i', { class: 'foot' }));
        parts[p.id] = control(part, p, item.params[p.id], v => change(item, p.id, v), { travel: c.type === 'slide' ? c.travel * 2 : c.type === 'treadle' ? c.h * 1.7 : 170 });
        node.append(part);
    }
    node.append(el('i', { class: 'led', style: { left: mm(skin.lamp.x), top: mm(skin.lamp.y) } }));
    const foot = skin.foot || { x: skin.w - 14, y: 15, r: 7 };
    node.append(el('button', { type: 'button', class: `stomp ${skin.foot ? '' : 'toe'}`, 'aria-label': `Ligar ${spec.name}`, style: { left: mm(foot.x - 12), top: mm(foot.y - 12), width: mm(24), height: mm(24) }, onclick: e => { e.stopPropagation(); toggle(item); } }));
    if (skin.screen) node.append(el('div', { class: 'tuner-screen', 'data-tuner': '', style: { left: mm(skin.screen.x), top: mm(skin.screen.y), width: mm(skin.screen.w), height: mm(skin.screen.h) } }, el('b', {}, '–'), el('i', {}), el('small', {}, 'toque uma corda')));
    node.sync = () => {
        node.classList.toggle('on', item.on);
        $('.stomp', node).setAttribute('aria-pressed', String(item.on));
        for (const [id, part] of Object.entries(parts)) part.set(item.params[id]);
    };
    node.sync();
    return node;
}

export function createBoard({ root, inspector, list, rail, commit, stereo, tempo }) {
    let picked = null, views = new Map(), drag = null;
    const track = el('div', { class: 'track' }), cables = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    cables.classList.add('cables'); cables.setAttribute('aria-hidden', 'true');
    const adder = el('button', { type: 'button', class: 'add-pedal', onclick: () => openCatalog() }, icon('plus', 28), el('span', {}, 'Pedal'));
    const end = el('span', { class: 'jack out' }, el('b', {}, rail[1]));
    const deck = el('div', { class: 'deck' }, track);
    root.append(deck);
    const find = uid => list().find(p => p.uid === uid);

    const change = (item, id, value) => { item.params[id] = value; commit(false); if (picked === item.uid) syncInspector(item); };
    const toggle = item => { item.on = !item.on; views.get(item.uid).sync(); commit(true); if (picked === item.uid) inspect(item.uid); };
    function render() {
        const items = list(), next = new Map();
        for (const item of items) { const old = views.get(item.uid); next.set(item.uid, old && old.item === item ? old : Object.assign(pedalView(item, { change, toggle }), { item })); }
        views = next;
        fill(track, cables, el('span', { class: 'jack in' }, el('b', {}, rail[0])), ...[...views.values()], end, adder);
        for (const v of views.values()) v.sync();
        if (picked && !find(picked)) picked = null;
        inspect(picked || items[0]?.uid);
        requestAnimationFrame(() => { fit(); wire(); });
    }
    // Onde o CSS pede (--fit), a escala sai do espaço livre: a pedaleira inteira aparece sem
    // rolar. Com pedais demais, encolhe até 70% da altura e só então rola para o lado.
    function fit() {
        const least = parseFloat(getComputedStyle(root).getPropertyValue('--fit')), items = list();
        if (!least || !deck.clientHeight) { track.style.removeProperty('--mm'); track.style.removeProperty('--lift'); return; }
        const tall = Math.max(122, ...items.map(p => SKINS[p.type].h)), wide = items.reduce((a, p) => a + SKINS[p.type].w, 0) + 21 * (items.length + 2);
        const room = deck.clientHeight - 34, high = room / tall, unit = Math.max(least, Math.min(3.1, high, Math.max(high * .7, (deck.clientWidth - 204) / wide)));
        track.style.setProperty('--mm', `${unit.toFixed(3)}px`);
        track.style.setProperty('--lift', `${Math.max(22, 24 + (room - tall * unit) / 2).toFixed(1)}px`);
    }
    // Cabos: do conector direito de um pedal ao esquerdo do próximo, com a barriga da gravidade.
    function wire() {
        if (!track.offsetParent) return;
        const first = $('.pedal', track), unit = first ? first.offsetWidth / SKINS[find(first.dataset.uid).type].w : 2, points = [];
        for (const n of $$('.pedal, .jack', track)) {
            const y = n.offsetTop + (n.classList.contains('pedal') ? 34 * unit : n.offsetHeight / 2);
            if (n.classList.contains('in')) points.push([n.offsetLeft + n.offsetWidth, y]);
            else if (n.classList.contains('out')) points.push([n.offsetLeft, y]);
            else points.push([n.offsetLeft - 5.5 * unit, y], [n.offsetLeft + n.offsetWidth + 5.5 * unit, y]);
        }
        cables.setAttribute('width', track.scrollWidth); cables.setAttribute('height', track.offsetHeight);
        let html = '';
        for (let i = 0; i < points.length; i += 2) {
            const [a, b] = [points[i], points[i + 1]], gap = b[0] - a[0], sag = Math.min(58, 26 + gap * .28), reach = Math.max(14, gap * .3);
            const d = `M${a[0]} ${a[1]}C${a[0] + reach} ${a[1]} ${a[0] + reach * .8} ${a[1] + sag} ${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 + sag}S${b[0] - reach} ${b[1]} ${b[0]} ${b[1]}`;
            html += `<path d="${d}" class="shadow"/><path d="${d}" class="wire"/><path d="${d}" class="shine"/>`;
            for (const [x, y, s] of [[...a, 1], [...b, -1]]) html += `<g transform="translate(${x} ${y}) scale(${s} 1)"><rect x="-3" y="-7" width="13" height="14" rx="2.5" class="plug"/><rect x="8" y="-4.5" width="7" height="9" rx="2" class="sleeve"/></g>`;
        }
        cables.innerHTML = html;
    }
    new ResizeObserver(wire).observe(track);
    new ResizeObserver(fit).observe(deck);

    // Arrastar para reordenar. No toque, segure o pedal um instante para não brigar com a rolagem.
    track.addEventListener('pointerdown', e => {
        const node = e.target.closest('.pedal');
        if (!node || e.button || e.target.closest('.stomp')) return;
        const begin = () => { if (!drag) return; drag.live = true; node.classList.add('lifted'); navigator.vibrate?.(12); };
        drag = { node, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse', live: false };
        if (drag.touch) drag.timer = setTimeout(begin, 280);
        const stopScroll = ev => { if (drag?.live) ev.preventDefault(); };
        track.addEventListener('touchmove', stopScroll, { passive: false });
        const move = ev => {
            if (!drag || ev.pointerId !== drag.id) return;
            const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
            if (!drag.live) {
                if (Math.hypot(dx, dy) < 8) return;
                if (drag.touch) return drop();
                begin();
            }
            node.style.translate = `${dx}px ${Math.max(-40, Math.min(40, dy))}px`;
            const box = node.getBoundingClientRect(), center = box.left + box.width / 2;
            const others = [...views.values()].filter(v => v !== node), before = others.find(v => { const r = v.getBoundingClientRect(); return center < r.left + r.width / 2; });
            const anchor = before || end;
            if (node.nextElementSibling !== anchor && anchor !== node) {
                const old = node.offsetLeft; track.insertBefore(node, anchor); drag.x += node.offsetLeft - old;
                node.style.translate = `${ev.clientX - drag.x}px ${dy}px`; wire();
            }
        };
        const drop = () => {
            clearTimeout(drag?.timer);
            removeEventListener('pointermove', move); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop);
            track.removeEventListener('touchmove', stopScroll);
            const live = drag?.live; drag = null;
            node.classList.remove('lifted'); node.style.translate = '';
            if (live) {
                const items = list(), order = $$('.pedal', track).map(n => find(n.dataset.uid));
                items.splice(0, items.length, ...order); commit(true); wire();
            }
            inspect(node.dataset.uid);
        };
        addEventListener('pointermove', move); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    });
    track.addEventListener('focusin', e => { const n = e.target.closest('.pedal'); if (n) inspect(n.dataset.uid); });

    let panel = null;
    const syncInspector = item => { if (panel?.uid === item.uid) for (const [id, s] of Object.entries(panel.sliders)) s.set(toKnob(PEDALS[item.type].params.find(p => p.id === id), item.params[id])); };
    function shift(item, d) {
        const items = list(), i = items.indexOf(item), j = i + d;
        if (j < 0 || j >= items.length) return;
        items.splice(i, 1); items.splice(j, 0, item); commit(true); render();
        views.get(item.uid).scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    }
    function inspect(uid) {
        const item = find(uid);
        for (const [id, v] of views) v.classList.toggle('picked', id === uid);
        if (item && panel?.uid === uid && picked === uid && panel.on === item.on) { syncInspector(item); return; }
        picked = uid || null; panel = null;
        if (!item) { fill(inspector, el('p', { class: 'empty' }, stereo ? 'Sem efeitos depois da caixa. Aqui entram ecos e reverbs em estéreo, como numa mesa de estúdio.' : 'Pedaleira vazia: o instrumento vai direto ao amplificador.')); return; }
        const spec = PEDALS[item.type], items = list(), i = items.indexOf(item), sliders = {};
        const choice = p => {
            const pick = segmented(p.label, p.steps.map((name, k) => [k, name]), item.params[p.id], v => { item.params[p.id] = +v; views.get(uid).sync(); commit(true); });
            const box = el('div', { class: 'field' }, el('span', {}, p.label), pick);
            box.set = t => pick.set(fromKnob(p, t));
            return box;
        };
        const rows = spec.params.map(p => sliders[p.id] = p.steps && p.steps.length < 5 ? choice(p) : slider({
            label: p.kind === 'slide' && p.id !== 'level' ? `${p.label} Hz` : p.label, value: toKnob(p, item.params[p.id]), step: p.steps ? 1 / (p.steps.length - 1) : p.round ? 1 / (p.max - p.min) : .005, reset: toKnob(p, p.value),
            format: t => show(p, fromKnob(p, t)), input: t => { item.params[p.id] = fromKnob(p, t); views.get(uid).sync(); commit(false); }
        }));
        // Tempo do eco amarrado ao andamento da frase.
        const timed = spec.params.find(p => p.tap), beat = (label, name, size) => button(label, { title: `Eco em ${name}, no andamento atual`, 'aria-label': `Eco em ${name}`, onclick: () => { item.params[timed.id] = Math.min(timed.max, Math.max(timed.min, 60000 / tempo() * size)); views.get(uid).sync(); syncInspector(item); commit(true); } });
        panel = { uid, sliders, on: item.on };
        fill(inspector, 
            el('div', { class: 'inspector-head' }, el('div', {}, el('h3', {}, spec.name), el('p', {}, el('strong', {}, `${spec.kind}. `), spec.about)),
                el('div', { class: 'row' }, iconButton('left', 'Mover para antes', { disabled: i === 0, onclick: () => shift(item, -1) }), iconButton('right', 'Mover para depois', { disabled: i === items.length - 1, onclick: () => shift(item, 1) }),
                    iconButton('reset', 'Voltar ao ajuste de fábrica', { onclick: () => { Object.assign(item.params, defaults(spec)); views.get(uid).sync(); syncInspector(item); commit(true); } }),
                    iconButton('trash', `Tirar ${spec.name}`, { onclick: () => { items.splice(items.indexOf(item), 1); commit(true); render(); } }))),
            el('div', { class: 'sliders' }, rows),
            timed && el('div', { class: 'row timed' }, el('span', { class: 'note' }, 'No andamento:'), beat('1/4', 'semínima', 1), beat('1/8', 'colcheia', .5), beat('1/8.', 'colcheia pontuada', .75), beat('1/4 t', 'tercina', 2 / 3)));
    }
    function openCatalog() {
        const groups = Object.groupBy ? Object.groupBy(Object.entries(PEDALS), ([, p]) => p.group) : Object.entries(PEDALS).reduce((a, e) => ((a[e[1].group] ??= []).push(e), a), {});
        const box = dialog('Adicionar pedal', Object.entries(groups).map(([name, all]) => el('section', { class: 'shelf' }, el('h3', {}, name), el('div', { class: 'shelf-grid' }, all.map(([type, p]) => el('button', {
            type: 'button', class: 'shelf-item', onclick: () => { const item = pedal(type); list().push(item); picked = item.uid; commit(true); render(); box.close(); requestAnimationFrame(() => views.get(item.uid).scrollIntoView({ inline: 'center', block: 'nearest' })); }
        }, el('img', { src: new URL(`${type}.webp`, ART).href, alt: '', loading: 'lazy' }), el('strong', {}, p.name), el('small', {}, p.kind)))))), { wide: true });
    }
    return { render, wire, views: () => views, toggleAt: i => { const item = list()[i]; if (item) toggle(item); } };
}
