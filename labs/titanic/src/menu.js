/** menu — janela única: lugares, mapa, momentos, curiosidades e ajustes. Só monta o conteúdo e avisa o que foi escolhido. */
import { CENSUS_NOTES, FACTS, ROOM_FACTS } from './facts.js?v=7';
import { STORY } from './story.js?v=7';
import { NIGHTS, moments, condition, WATER } from './nights.js?v=7';
import { clock, T_HIT } from './history.js?v=7';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('pt-BR');

/** Lugares por área do navio, na ordem do passeio. */
export const AREAS = [
    ['Ao ar livre', ['deck', 'promenade', 'bow', 'well', 'aftwell', 'stern']],
    ['Primeira classe', ['staircase', 'reception', 'dining', 'lounge', 'writing', 'smoking', 'restaurant', 'cafe', 'suite', 'gym', 'turkish', 'pool']],
    ['Segunda e terceira classe', ['second', 'third', 'general', 'scotland']],
    ['Comando e máquinas', ['bridge', 'marconi', 'boiler', 'engine', 'mail']]
];

export function createMenu({ rooms, sights, onRoom, onScene, onSight, onTab, onOpen, onClose }) {
    const dialog = $('menuDialog');
    const tabs = [...dialog.querySelectorAll('[data-tab]')];
    const card = (attr, img, name, sub) => `<button type="button" ${attr}><img src="${img}" alt="" width="480" height="282" loading="lazy"><span>${name}<small>${sub}</small></span></button>`;

    const known = new Set(Object.keys(rooms));
    const listed = new Set(AREAS.flatMap((a) => a[1]));
    const rest = [...known].filter((id) => !listed.has(id));
    $('placesList').innerHTML = [...AREAS, ['Outros', rest]].map(([title, ids]) => {
        const l = ids.filter((id) => known.has(id));
        return l.length ? `<h3>${title}</h3><div class="room-list">${l.map((id) => card(`data-room="${id}"`, `assets/thumbs/${id}.webp`, rooms[id].name, rooms[id].deck)).join('')}</div>` : '';
    }).join('') + `<h3>O navio hoje, a 3.800 metros</h3><ul class="moment-list">${sights.map((s, i) => `<li><button type="button" data-sight="${i}"><small>Destroço</small><span>${s.t}</span></button></li>`).join('')}</ul>`;

    const acts = [];
    STORY.forEach((s, i) => { if (acts.at(-1)?.act !== s.act) acts.push({ act: s.act, list: [] }); acts.at(-1).list.push([s, i]); });
    $('momentsList').innerHTML = acts.map(({ act, list }) => `<h3>${act}</h3><ul class="moment-list">${list.map(([s, i]) => `<li><button type="button" data-scene="${i}"><small>${s.when.replace(/ de 1912/, '').replace(/ de abril/, ' abr')}</small><span>${s.title}</span></button></li>`).join('')}</ul>`).join('');

    const c = CENSUS_NOTES;
    const cell = ([all, saved]) => (all ? `${fmt(saved)}<small>/${fmt(all)}</small>` : '–');
    const quotes = STORY.filter((s) => s.quote);
    $('pane-facts').innerHTML = `
        <h3>Quantas pessoas</h3>
        <p>${fmt(c.modern.aboard)} a bordo, ${fmt(c.modern.saved)} sobreviventes, ${fmt(c.modern.lost)} mortos. ${c.modern.source}</p>
        <div class="table-wrap"><table class="census-table"><thead><tr><th scope="col">Salvos/a bordo, em 1912</th><th scope="col">Homens</th><th scope="col">Mulheres</th><th scope="col">Crianças</th><th scope="col">Total</th></tr></thead>
        <tbody>${c.rows.map((r) => `<tr><th scope="row">${r.label}</th><td>${cell(r.men)}</td><td>${cell(r.women)}</td><td>${cell(r.children)}</td><td>${cell([r.aboard, r.saved])}</td></tr>`).join('')}</tbody></table></div>
        <p class="map-info">${c.official.source}: ${fmt(c.official.aboard)} a bordo e ${fmt(c.official.saved)} salvos.</p>
        <ul class="fact-list">${[...c.notes, ...c.rows.map((r) => r.note)].map((t) => `<li>${t}</li>`).join('')}</ul>
        <h3>Quem estava lá</h3>
        <ul class="fact-list">${quotes.map((s) => `<li><blockquote><q>${s.quote.text}</q><cite>${s.quote.who}</cite></blockquote></li>`).join('')}</ul>
        <h3>Da partida ao resgate</h3>
        <ul class="fact-list">${[...new Set(FACTS.map((f) => f[2]))].map((t) => `<li>${t}</li>`).join('')}</ul>
        <h3>Lugar por lugar</h3>
        <ul class="fact-list">${Object.entries(ROOM_FACTS).flatMap(([id, l]) => l.map((t) => `<li><small>${rooms[id]?.name ?? ''}</small>${t}</li>`)).join('')}</ul>`;

    /** Em viagem, o cartão diz o convés; na noite, como está o lugar naquela hora ou quando o mar chega ali. */
    let when = 'calm';
    function mark(kind, T) {
        when = kind;
        for (const b of dialog.querySelectorAll('[data-when]')) b.setAttribute('aria-pressed', String(b.dataset.when === kind));
        for (const b of dialog.querySelectorAll('[data-room]')) {
            const id = b.dataset.room;
            const n = NIGHTS[id];
            const s = b.querySelector('small');
            const wet = n && moments(id).wet;
            s.classList.toggle('wet', kind === 'night' && !!n);
            s.textContent = kind !== 'night' || !n ? rooms[id].deck : T >= T_HIT && condition(id, T) !== 'dry' ? `Agora: ${WATER[condition(id, T)]}` : wet ? `A água chega às ${clock(wet).time.slice(0, 5)}` : `De ${clock(n.from).time.slice(0, 5)} até a quebra`;
        }
    }
    let hour = 0;
    for (const b of dialog.querySelectorAll('[data-when]')) b.onclick = () => mark(b.dataset.when, hour);

    function show(tab) {
        for (const b of tabs) {
            const on = b.dataset.tab === tab;
            b.setAttribute('aria-selected', String(on));
            b.tabIndex = on ? 0 : -1;
            $('pane-' + b.dataset.tab).hidden = !on;
            if (on) $('menuHeading').textContent = b.dataset.title;
        }
        onTab(tab);
    }
    for (const b of tabs) b.onclick = () => show(b.dataset.tab);
    dialog.querySelector('.tabs').addEventListener('keydown', (e) => {
        const d = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        const t = tabs[(tabs.findIndex((b) => b.tabIndex === 0) + d + tabs.length) % tabs.length];
        show(t.dataset.tab);
        t.focus();
    });
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog || e.target.closest('[data-close]')) { dialog.close(); return; }
        const b = e.target.closest('button[data-room], button[data-scene], button[data-sight]');
        if (!b) return;
        dialog.close();
        if (b.dataset.room) onRoom(b.dataset.room, when);
        else if (b.dataset.scene) onScene(+b.dataset.scene);
        else onSight(+b.dataset.sight);
    });
    dialog.addEventListener('close', onClose);

    return {
        get open() { return dialog.open; },
        get when() { return when; },
        show,
        toggle(tab = 'places', { room, scene, T = 0, night = false } = {}) {
            if (dialog.open) { dialog.close(); return; }
            for (const b of dialog.querySelectorAll('[data-room], [data-scene]')) b.setAttribute('aria-current', String(b.dataset.room ? b.dataset.room === room : +b.dataset.scene === scene));
            hour = T;
            mark(night ? 'night' : 'calm', T);
            onOpen();
            dialog.showModal();
            show(tab);
            if (tab === 'moments') dialog.querySelector('[data-scene][aria-current="true"]')?.scrollIntoView({ block: 'center' });
        }
    };
}
