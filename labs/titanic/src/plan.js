/**
 * plan — mapa do navio, convés por convés.
 *
 * Os contornos e compartimentos vêm de decks.json (tools/decks.py), em metros: s conta da proa para a popa e x é positivo a bombordo.
 * Vista de cima com a proa à esquerda, então bombordo fica embaixo. O perfil lateral empilha os conveses pela altura do piso.
 */
import { loadJSON } from './assets.js?v=8';

const SCALE = 5.4;                                                            // unidades por metro na planta
const CHAR = 5.6;                                                             // largura média de um caractere de 11 px
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Compartimentos da planta que são áreas externas do passeio. */
const AREAS = { 'Castelo de proa': 'bow', 'Convés do poço de vante': 'well', 'Convés do poço de ré': 'aftwell', 'Tombadilho da 3ª classe': 'stern' };
const LEVEL = { boat: 'Botes', orlop: 'Orlop', hold: 'Porão' };

/** Quebra o nome em linhas que caibam na caixa, ou devolve null se não couber. */
function wrap(name, w, h) {
    const max = Math.floor((w - 8) / CHAR);
    const lines = [];
    for (const word of name.split(' ')) {
        if (word.length > max) return null;
        if (lines.length && lines.at(-1).length + 1 + word.length <= max) lines[lines.length - 1] += ' ' + word; else lines.push(word);
    }
    return lines.length * 12 + 6 <= h ? lines : null;
}

export async function createPlan(box, { rooms, onRoom }) {
    const data = await loadJSON('decks.json');
    const { decks, classes, length } = data;
    for (const d of decks) for (const r of d.rooms) r.room ||= AREAS[r.name];
    let deck = decks[0].id;
    let here = null;
    let walker = null;

    const top = 46;
    const strips = decks.map((d, i) => {
        const s = d.outline.map((p) => p[0]);
        const h = (decks[i - 1]?.h ?? d.h + 2.7) - d.h;
        return `<rect data-deck="${d.id}" x="${Math.min(...s)}" y="${(top - d.h - h).toFixed(1)}" width="${(Math.max(...s) - Math.min(...s)).toFixed(1)}" height="${(h - .3).toFixed(1)}" rx=".6"><title>${esc(d.name)}</title></rect>`;
    }).join('');
    const funnels = [75, 111.4, 148.3, 182.8].map((s) => `<path d="M${s - 3.4} ${top - 31.6}l3.3 -19h6.8l-3.3 19z"/>`).join('');
    box.innerHTML = `
        <svg class="plan-side" viewBox="-2 -7 ${length + 4} 54" aria-hidden="true"><g class="plan-stacks">${funnels}</g>${strips}<path class="plan-sea" d="M-2 ${top - 10.54}H${length + 2}"/></svg>
        <div class="plan-decks" role="group" aria-label="Conveses">${decks.map((d) => `<button type="button" data-deck="${d.id}">${LEVEL[d.id] ?? d.id}</button>`).join('')}</div>
        <h3></h3>
        <div class="plan-scroll" tabindex="0" role="region" aria-label="Planta do convés, role para os lados"></div>
        <ul class="plan-key">${Object.entries(classes).map(([k, v]) => `<li data-cls="${k}">${esc(v)}</li>`).join('')}</ul>
        <p class="map-info" aria-live="polite"></p>
        <div class="plan-rooms"></div>`;
    const title = box.querySelector('h3');
    const scroll = box.querySelector('.plan-scroll');
    const info = box.querySelector('.map-info');
    const list = box.querySelector('.plan-rooms');
    const open = (r) => r.room && rooms[r.room];

    function draw(centre) {
        const d = decks.find((k) => k.id === deck);
        for (const b of box.querySelectorAll('[data-deck]')) b.setAttribute('aria-pressed', String(b.dataset.deck === deck));
        title.textContent = d.name;
        const half = Math.max(...d.outline.map((p) => Math.abs(p[1])));
        const W = length * SCALE;
        const H = (half * 2 + 5) * SCALE;
        const X = (s) => (s * SCALE).toFixed(1);
        const Y = (x) => (H / 2 + x * SCALE).toFixed(1);
        const path = (l) => 'M' + l.map(([s, x]) => `${X(s)} ${Y(x)}`).join('L') + 'Z';
        // o contorno pode vir só de um bordo: espelha
        const one = d.outline.every((p) => p[1] >= 0) || d.outline.every((p) => p[1] <= 0);
        const hull = one ? [...d.outline, ...d.outline.map(([s, x]) => [s, -x]).reverse()] : d.outline;
        scroll.innerHTML = `<svg viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" role="img" aria-label="Planta: ${esc(d.name)}"><path class="plan-hull" d="${path(hull)}"/>${d.rooms.map((r, i) => {
            const s = r.poly.map((p) => p[0]);
            const x = r.poly.map((p) => p[1]);
            const w = (Math.max(...s) - Math.min(...s)) * SCALE;
            const h = (Math.max(...x) - Math.min(...x)) * SCALE;
            const cx = (Math.max(...s) + Math.min(...s)) / 2;
            const cy = (Math.max(...x) + Math.min(...x)) / 2;
            const lines = wrap(r.name, w, h) ?? [];
            return `<g data-i="${i}" data-cls="${r.cls}"${open(r) ? ' class="open"' : ''}${r.room && r.room === here ? ' aria-current="true"' : ''}><title>${esc(r.name)}</title><path d="${path(r.poly)}"/>${lines.map((t, k) => `<text x="${X(cx)}" y="${(+Y(cy) + (k - (lines.length - 1) / 2) * 12 + 4).toFixed(1)}">${esc(t)}</text>`).join('')}</g>`;
        }).join('')}<g class="plan-you" hidden><circle r="9"/><circle r="4"/></g><text class="plan-end" x="6" y="14">Proa</text><text class="plan-end" x="${(W - 34).toFixed(0)}" y="14">Popa</text></svg>`;
        const doors = d.rooms.map((r, i) => [r, i]).filter(([r]) => open(r));
        list.innerHTML = doors.length ? `<h4>Entrar neste convés</h4>${doors.map(([r]) => `<button type="button" data-room="${r.room}"${r.room === here ? ' aria-current="true"' : ''}>${esc(rooms[r.room].name)}</button>`).join('')}` : '';
        info.textContent = doors.length ? 'Toque em um cômodo claro para entrar. Os outros mostram o que havia ali.' : 'Toque em um compartimento para saber o que havia ali.';
        mark();
        const target = d.rooms.find((r) => r.room && r.room === here) ?? doors[0]?.[0] ?? d.rooms[0];
        const s = walker && deck === 'boat' ? walker.s : (target.poly[0][0] + target.poly[1][0]) / 2;
        const edge = Math.min(...hull.map((p) => p[0])) * SCALE - 18;            // convés curto: não abre num vazio antes da proa dele
        if (centre) scroll.scrollLeft = Math.max(edge, s * SCALE - scroll.clientWidth / 2);
    }
    function mark() {
        const you = scroll.querySelector('.plan-you');
        if (!you) return;
        const on = walker && deck === 'boat';
        you.toggleAttribute('hidden', !on);
        if (on) you.setAttribute('transform', `translate(${walker.s * SCALE} ${scroll.firstElementChild.viewBox.baseVal.height / 2 + walker.x * SCALE})`);
    }

    // arrastar com o mouse rola a planta; um arrasto não conta como toque
    let drag = null;
    let moved = 0;
    scroll.addEventListener('pointerdown', (e) => { moved = 0; if (e.pointerType === 'mouse') drag = { x: e.clientX, left: scroll.scrollLeft }; });
    addEventListener('pointermove', (e) => { if (!drag) return; moved = Math.max(moved, Math.abs(e.clientX - drag.x)); scroll.scrollLeft = drag.left - (e.clientX - drag.x); });
    addEventListener('pointerup', () => { drag = null; });
    scroll.addEventListener('click', (e) => {
        const g = e.target.closest('[data-i]');
        if (!g || moved > 6) return;
        const r = decks.find((k) => k.id === deck).rooms[+g.dataset.i];
        if (open(r)) { onRoom(r.room); return; }
        for (const k of scroll.querySelectorAll('.picked')) k.classList.remove('picked');
        g.classList.add('picked');
        info.textContent = `${r.name}. ${classes[r.cls]}.${r.approx ? ' Medidas estimadas, sem cota nos planos.' : ''}`;
    });
    box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-deck]');
        if (b) { deck = b.dataset.deck; draw(true); }
    });

    return {
        /** room: cômodo atual ou null; at: { s, x } de quem anda a céu aberto. */
        show({ room = null, at = null } = {}) {
            here = room;
            walker = at;
            const found = decks.find((d) => d.rooms.some((r) => r.room && r.room === room));
            if (at) deck = 'boat'; else if (found && !decks.find((d) => d.id === deck).rooms.some((r) => r.room === room)) deck = found.id;
            draw(true);
        }
    };
}
