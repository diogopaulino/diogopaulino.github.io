/**
 * Guia da cidade: mapa com todos os pontos do catálogo, ficha com a história de cada um e
 * passeio guiado, em que a câmera visita os lugares enquanto uma voz conta a história.
 *
 *   Guia (G)      mapa em escala com um marcador por ponto, filtros, busca e cartões
 *   Ficha (I)     foto tirada da própria cena, história, curiosidade, fontes e atalhos
 *   Passeio       percorre a lista que está filtrada; cada parada dura a leitura do texto
 *                 (2,7 palavras/s, mínimo de 12 s) ou, com voz, até a narração acabar
 *
 * Marcadores do mapa: pontos vizinhos dividem o espaço em faixas acima e abaixo da orla, com
 * uma haste até a posição exata. O toque escolhe o marcador mais próximo num raio de 34 px.
 * Endereço com #id do ponto abre a ficha dele (é o que o botão Compartilhar copia).
 */
import { SPOTS, CATEGORIES, spotById } from './catalogo.js';
import { LANDMARKS, S0, N0, onIsland } from './config.js';
import { paintChart, chartAt } from './chart.js';

const $ = (id) => document.getElementById(id);
const PIN = 46; // diâmetro e folga de um marcador (px)
const TAP = 34;
const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const INDEX = new Map(SPOTS.map((s) => [s.id, plain([s.name, s.short, s.author, s.year, s.blurb, CATEGORIES[s.cat].label].join(' '))]));
const metaOf = (spot) => [spot.year, spot.author].filter(Boolean).join(' · ');
const tellOf = (spot) => `${spot.name}. ${spot.story} ${spot.fact}`;
const setLabel = (button, text) => { button.querySelector('span').textContent = text; };

/** Enquadramento do ponto em coordenadas do mundo. */
export const viewOf = ({ view: [eye, at, fov] }) => ({
    eye: [eye[0] - S0, eye[1], eye[2] - N0],
    at: [at[0] - S0, at[1], at[2] - N0],
    fov
});

/** Narração em português pela voz do próprio aparelho, frase a frase (textos longos são cortados). */
class Narrator {
    constructor() {
        this.synth = window.speechSynthesis;
        this.run = 0;
        this.active = false;
        this.synth?.addEventListener?.('voiceschanged', () => this.onchange?.());
    }

    get voice() {
        const voices = this.synth?.getVoices() || [];
        return voices.find((v) => /^pt[-_]br/i.test(v.lang)) || voices.find((v) => /^pt/i.test(v.lang));
    }

    speak(text, done) {
        this.stop();
        const { voice } = this;
        if (!voice) return false;
        const run = this.run;
        const parts = text.match(/[^.!?;]+[.!?;]*/g).map((part) => part.trim()).filter(Boolean);
        this.active = true;
        parts.forEach((part, i) => {
            const line = new SpeechSynthesisUtterance(part);
            line.voice = voice;
            line.lang = voice.lang;
            line.onend = line.onerror = () => {
                if (run !== this.run || i < parts.length - 1) return;
                this.active = false;
                done?.();
            };
            this.synth.speak(line);
        });
        return true;
    }

    stop() {
        this.run++;
        this.active = false;
        this.synth?.cancel();
    }

    hold(on) {
        if (on) this.synth?.pause();
        else this.synth?.resume();
    }
}

export class CityGuide {
    constructor(app) {
        this.app = app;
        this.sheet = $('routeSheet');
        this.card = $('spotSheet');
        this.panel = $('visit');
        this.shell = document.querySelector('.game-shell');
        this.filter = 'todos';
        this.query = '';
        this.list = SPOTS;
        this.tour = null;
        this.voice = new Narrator();
        this.voice.onchange = () => this._syncVoice();
        this._build();
        this._bind();
        this._syncVoice();
    }

    get open() { return this.sheet.open || this.card.open; }

    // ----- montagem -----

    _build() {
        const chip = (id, label, n, color) => `<button type="button" class="chip" data-filter="${id}" aria-pressed="${id === 'todos'}"${color ? ` style="--cat:${color}"` : ''}>${label} <small>${n}</small></button>`;
        $('spotFilters').innerHTML = chip('todos', 'Todos', SPOTS.length) + chip('roteiro', 'Roteiro essencial', LANDMARKS.length)
            + Object.entries(CATEGORIES).map(([id, c]) => chip(id, c.label, SPOTS.filter((s) => s.cat === id).length, c.color)).join('');
        $('spotGrid').innerHTML = SPOTS.map((s) => `<button type="button" class="spot-card" data-spot="${s.id}" style="--cat:${CATEGORIES[s.cat].color}">
                <img src="${s.mini}" alt="" width="480" height="300" loading="lazy" decoding="async">
                <span class="spot-cat">${CATEGORIES[s.cat].label}</span>
                <strong>${s.name}</strong>
                <span class="spot-blurb">${s.blurb}</span>
            </button>`).join('');
        this.cards = [...$('spotGrid').children];
        $('chartPins').innerHTML = SPOTS.map((s) => `<button type="button" class="pin" data-spot="${s.id}" style="--cat:${CATEGORIES[s.cat].color}" aria-label="${s.name}"><b>${s.step || ''}</b><i>${s.short}</i></button>`).join('');
        this.pins = [...$('chartPins').children];
    }

    /** Distribui os marcadores em faixas: a haste sai da posição real e a cabeça vai para a vaga livre. */
    _layoutPins() {
        const box = $('chartPins');
        const w = box.clientWidth;
        const h = box.clientHeight;
        if (!w || !h) return;
        // Reservar uma grade antes de distribuir os pontos evita que os
        // últimos locais da Ponta da Praia fiquem sem espaço no celular.
        const slots = [];
        const cols = Math.floor(w / PIN), rows = Math.floor((h - 8) / PIN);
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                slots.push({ x: (c + .5) * w / cols, y: 8 + (r + .5) * (h - 8) / rows });
            }
        }
        SPOTS.forEach((spot, i) => {
            const pin = this.pins[i];
            pin.hidden = !this.list.includes(spot);
            if (pin.hidden) return;
            const [fx, fy] = chartAt(spot.lx, spot.lz);
            const px = fx * w;
            const py = fy * h;
            let index = 0, best = Infinity;
            for (let k = 0; k < slots.length; k++) {
                const dx = Math.abs(slots[k].x - px), dy = Math.abs(slots[k].y - py);
                // Prefira hastes curtas e preserve a faixa da avenida para o jogador.
                const cost = dx * 1.4 + dy + (dy < 28 ? 150 : 0);
                if (cost < best) { index = k; best = cost; }
            }
            const [at] = slots.splice(index, 1);
            pin.at = at;
            pin.style.left = at.x.toFixed(1) + 'px';
            pin.style.top = at.y.toFixed(1) + 'px';
            pin.style.setProperty('--stem', `${Math.hypot(px - at.x, py - at.y).toFixed(1)}px`);
            pin.style.setProperty('--lean', `${(Math.atan2(at.x - px, py - at.y) * 180 / Math.PI).toFixed(1)}deg`);
            pin.classList.toggle('is-west', at.x < 90);
            pin.classList.toggle('is-east', at.x > w - 90);
        });
    }

    _apply() {
        const words = plain(this.query).split(/\s+/).filter(Boolean);
        this.list = SPOTS.filter((s) => (this.filter === 'todos' || (this.filter === 'roteiro' ? s.step : s.cat === this.filter))
            && words.every((word) => INDEX.get(s.id).includes(word)));
        SPOTS.forEach((s, i) => { this.cards[i].hidden = !this.list.includes(s); });
        for (const chip of $('spotFilters').children) chip.setAttribute('aria-pressed', String(chip.dataset.filter === this.filter));
        const n = this.list.length;
        $('spotCount').textContent = n === 0 ? 'Nada com esse nome. Tente outra palavra.'
            : n === SPOTS.length ? 'Toque num ponto do mapa ou num cartão para conhecer a história.'
                : `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
        $('tourButton').disabled = !n;
        this._layoutPins();
    }

    /** Marca o que já foi visto (cartões, mapa e contagem). */
    refresh() {
        const { visited, pinned } = this.app;
        $('menuTourCount').textContent = `${visited.size}/${SPOTS.length}`;
        SPOTS.forEach((s, i) => {
            const done = visited.has(s.id);
            this.cards[i].classList.toggle('is-done', done);
            this.pins[i].classList.toggle('is-done', done);
            this.pins[i].classList.toggle('is-target', pinned?.id === s.id);
        });
    }

    // ----- janelas -----

    /** Abre uma janela e segura o passeio; ele volta sozinho quando a última fecha. */
    _show(sheet) {
        const { app } = this;
        if (!this.open) {
            this.resume = app.state === 'playing' && !app.paused;
            if (this.resume) app.setPaused(true);
        }
        if (!sheet.open) sheet.showModal();
    }

    _closed() {
        const { app } = this;
        if (this.open) return;
        if (this.resume && app.paused && !document.hidden) app.setPaused(false);
        this.resume = false;
    }

    /** Fecha tudo para voltar à cena com um destino novo. */
    _leave() {
        this.resume = false;
        this.voice.stop();
        if (this.card.open) this.card.close();
        if (this.sheet.open) this.sheet.close();
        if (this.app.paused) this.app.setPaused(false);
    }

    get busy() {
        const { missions, driver, race } = this.app;
        return !!(missions.id || driver.fare || race.active);
    }

    showGuide() {
        const { player } = this.app;
        $('tourButton').hidden = $('raceButton').hidden = this.busy;
        this._show(this.sheet);
        paintChart($('coastChart'), player);
        this._apply();
        this.refresh();
        this.sheet.scrollTop = 0;
        const view = $('chartView');
        if (player) view.scrollLeft = chartAt(player.x, player.z)[0] * view.scrollWidth - view.clientWidth / 2;
    }

    showSpot(id) {
        const spot = spotById(id);
        if (!spot) return;
        this.spot = spot;
        this.voice.stop();
        const cat = CATEGORIES[spot.cat];
        this.card.style.setProperty('--cat', cat.color);
        const photo = $('spotPhoto');
        photo.src = spot.photo;
        photo.alt = `${spot.name} na orla em 3D`;
        const text = (name, value) => {
            $(name).textContent = value;
            $(name).hidden = !value;
        };
        text('spotCat', cat.label);
        text('spotTitle', spot.name);
        text('spotMeta', metaOf(spot));
        text('spotLead', spot.blurb);
        text('spotStory', spot.story);
        text('spotFact', spot.fact);
        text('spotGap', spot.gap ? `O que falta confirmar: ${spot.gap}` : '');
        $('spotFactBox').hidden = !spot.fact;
        // Ilha Porchat, Urubuqueçaba e o forte ficam do outro lado da água: o visitante vai ao ponto de onde se vê
        setLabel($('spotGo'), Math.hypot(spot.lx - spot.x, spot.lz - spot.z) > 200 ? 'Ir ao mirante' : 'Ir até lá');
        const { missions, driver, player } = this.app;
        const busy = this.busy;
        // Consultar uma ficha durante a missão não deve perder o passageiro ou o objetivo.
        $('spotFollow').hidden = $('spotGo').hidden = $('spotView').hidden = busy;
        $('spotDrive').hidden = busy || !!driver.car || onIsland(player.z);
        text('spotRouteHint', !busy ? '' : missions.id === 'baia' && missions.baia.free
            ? 'Marque o destino no mar pelo mapa. Para voltar à areia, use o rádio.'
            : 'Para viajar a outro ponto, conclua a atividade ou use Encerrar missão na pausa.');
        setLabel($('spotFollow'), this.app.driver.car ? 'Traçar rota' : 'Seguir a seta');
        $('spotSources').replaceChildren(...spot.sources.map(([title, url]) => {
            const a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = title;
            return a;
        }));
        const away = (s) => Math.hypot(s.lx - spot.lx, s.lz - spot.lz);
        const near = SPOTS.filter((s) => s !== spot).sort((a, b) => away(a) - away(b)).slice(0, 3);
        const metres = (d) => (d < 950 ? `${Math.max(5, Math.round(d / 5) * 5)} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);
        $('spotNear').innerHTML = near.map((s) => `<button type="button" class="chip" data-spot="${s.id}">${s.short} <small>${metres(away(s))}</small></button>`).join('');
        const i = this.list.indexOf(spot);
        $('spotIndex').textContent = i < 0 ? '' : `${i + 1} de ${this.list.length}`;
        this._show(this.card);
        this.card.scrollTop = 0;
        this._syncVoice();
    }

    /** Ponto anterior ou seguinte, na lista que está filtrada. */
    _step(dir) {
        const list = this.list.length ? this.list : SPOTS;
        const i = list.indexOf(this.spot);
        this.showSpot(list[(i + dir + list.length) % list.length].id);
    }

    async _share() {
        const url = `${location.origin}${location.pathname}#${this.spot.id}`;
        try {
            if (navigator.share && matchMedia('(pointer: coarse)').matches) {
                await navigator.share({ title: `${this.spot.name} · Santos Orla 3D`, text: this.spot.blurb, url });
                return;
            }
            await navigator.clipboard.writeText(url);
            setLabel($('spotShare'), 'Link copiado');
            setTimeout(() => setLabel($('spotShare'), 'Compartilhar'), 2000);
        } catch { /* cancelado pela pessoa ou sem permissão */ }
    }

    _syncVoice() {
        const has = !!this.voice.voice;
        const on = this.voice.active;
        $('spotListen').hidden = !has;
        setLabel($('spotListen'), on ? 'Parar' : 'Ouvir');
        $('spotListen').setAttribute('aria-pressed', String(on));
        $('visitVoice').hidden = !has;
        $('visitVoice').setAttribute('aria-pressed', String(this.app.settings.voice !== false));
    }

    // ----- passeio guiado -----

    startTour(list, auto = true) {
        this._leave();
        if (this.app.patrol.locked) return;
        this.tour = { list: [...list], i: 0, auto, left: Infinity };
        this._stop();
    }

    /** Uma parada: escurece, leva a câmera, mostra o texto e começa a narrar. */
    _stop() {
        const { tour, app } = this;
        const spot = tour.list[tour.i];
        tour.left = Infinity;
        this.voice.stop();
        this.shell.classList.add('is-cut');
        clearTimeout(this._cut);
        this._cut = setTimeout(() => {
            if (this.tour !== tour) return;
            app.visitSpot(spot);
            this.shell.classList.remove('is-cut');
            const many = tour.list.length > 1;
            this.panel.hidden = false;
            this.panel.style.setProperty('--cat', CATEGORIES[spot.cat].color);
            $('visitCount').textContent = many ? `Passeio guiado · ${tour.i + 1} de ${tour.list.length}` : CATEGORIES[spot.cat].label;
            $('visitName').textContent = spot.name;
            $('visitMeta').textContent = metaOf(spot);
            $('visitStory').textContent = `${spot.story} ${spot.fact}`;
            $('visitStory').scrollTop = 0;
            for (const id of ['visitPrev', 'visitNext', 'visitPlay']) $(id).hidden = !many;
            this._narrate(spot);
            this._syncTour();
            const { offsetWidth: pw, offsetHeight: ph } = this.panel;
            const { innerWidth: w, innerHeight: h } = window;
            app.rig.viewShift = pw > w * 0.7 ? [0, ph / h] : [pw / w * 0.85, 0];
        }, 260);
    }

    _narrate(spot) {
        const { tour } = this;
        const text = tellOf(spot);
        tour.time = Math.max(12, text.split(/\s+/).length / 2.7);
        tour.spoken = this.app.settings.voice !== false && this.voice.speak(text, () => { if (this.tour === tour) tour.left = 1.2; });
        tour.left = tour.spoken ? Infinity : tour.time;
    }

    _syncTour() {
        const { tour } = this;
        const play = $('visitPlay');
        play.setAttribute('aria-pressed', String(tour.auto));
        play.title = tour.auto ? 'Parar neste ponto' : 'Seguir sozinho';
        play.setAttribute('aria-label', play.title);
        $('visitBar').hidden = !tour.auto || tour.list.length < 2;
        this._syncVoice();
    }

    tourStep(dir) {
        const { tour } = this;
        if (!tour || tour.list.length < 2) return;
        tour.i = (tour.i + dir + tour.list.length) % tour.list.length;
        this._stop();
    }

    toggleTour() {
        if (!this.tour) return;
        this.tour.auto = !this.tour.auto;
        this._syncTour();
    }

    /** Encerra o passeio e deixa o visitante a pé no último ponto. */
    endTour() {
        const { tour } = this;
        if (!tour) return;
        this.dropTour();
        this.app.goToSpot(tour.list[tour.i].id);
    }

    dropTour() {
        if (!this.tour) return;
        this.tour = null;
        clearTimeout(this._cut);
        this.shell.classList.remove('is-cut');
        this.voice.stop();
        this.panel.hidden = true;
    }

    /** Um quadro do passeio. */
    update(dt) {
        const { tour } = this;
        if (!tour || !tour.auto || tour.list.length < 2) return;
        tour.left -= dt;
        const p = tour.spoken ? (tour.i + 1) / tour.list.length : Math.min(1, 1 - tour.left / tour.time);
        $('visitBar').style.setProperty('--p', p.toFixed(3));
        if (tour.left > 0) return;
        if (tour.i < tour.list.length - 1) this.tourStep(1);
        else this.endTour();
    }

    /** A narração do passeio espera junto com a pausa. */
    onPause(paused) {
        const { tour } = this;
        if (!tour) return;
        this.voice.hold(paused);
        // abrir uma ficha no meio da parada corta a narração: sem retomar, o passeio não avançaria
        if (!paused && tour.spoken && !this.voice.active && tour.left === Infinity) this._narrate(tour.list[tour.i]);
    }

    // ----- eventos -----

    _bind() {
        const { app } = this;
        const on = (id, type, fn) => $(id).addEventListener(type, fn);
        for (const id of ['pauseRoutes', 'cityButton']) on(id, 'click', () => this.showGuide());
        on('guide', 'click', () => {
            const { target, missions } = this.app;
            if (target?.mission) missions.brief(target.mission);
            else this.showGuide();
        });
        on('placeInfo', 'click', () => app.nearSpot && this.showSpot(app.nearSpot.id));
        on('spotFilters', 'click', (e) => {
            const chip = e.target.closest('[data-filter]');
            if (!chip) return;
            this.filter = chip.dataset.filter;
            this._apply();
        });
        on('spotSearch', 'input', (e) => {
            this.query = e.target.value;
            this._apply();
        });
        const pick = (e) => {
            const el = e.target.closest('[data-spot]');
            if (el) this.showSpot(el.dataset.spot);
        };
        on('spotGrid', 'click', pick);
        on('spotNear', 'click', pick);
        on('chartPins', 'click', (e) => {
            if (e.target.closest('.pin')) return pick(e);
            const box = $('chartPins').getBoundingClientRect();
            const away = (pin) => Math.hypot(pin.at.x - (e.clientX - box.left), pin.at.y - (e.clientY - box.top));
            const best = this.pins.filter((pin) => !pin.hidden && pin.at).sort((a, b) => away(a) - away(b))[0];
            if (best && away(best) < TAP) this.showSpot(best.dataset.spot);
        });
        on('tourButton', 'click', () => this.startTour(this.list));
        on('raceButton', 'click', () => {
            this._leave();
            app.startRace();
        });

        on('spotPrev', 'click', () => this._step(-1));
        on('spotNext', 'click', () => this._step(1));
        this.card.addEventListener('keydown', (e) => {
            if (e.code === 'ArrowLeft') this._step(-1);
            else if (e.code === 'ArrowRight') this._step(1);
        });
        const travel = (go) => () => {
            const { id } = this.spot;
            this._leave();
            this.dropTour();
            go(id);
        };
        on('spotGo', 'click', travel((id) => app.goToSpot(id)));
        on('spotDrive', 'click', travel((id) => app.driver.start(id)));
        on('spotFollow', 'click', travel((id) => app.follow(id)));
        on('spotView', 'click', () => this.startTour([this.spot], false));
        on('spotListen', 'click', () => {
            const was = this.voice.active;
            this.voice.stop();
            this.voice.hold(false);
            if (!was) this.voice.speak(tellOf(this.spot), () => this._syncVoice());
            this._syncVoice();
        });
        on('spotShare', 'click', () => this._share());
        this.card.addEventListener('close', () => this.voice.stop());

        on('visitPrev', 'click', () => this.tourStep(-1));
        on('visitNext', 'click', () => this.tourStep(1));
        on('visitPlay', 'click', () => this.toggleTour());
        on('visitWalk', 'click', () => this.endTour());
        on('visitVoice', 'click', () => {
            app.settings.voice = app.settings.voice === false;
            app.saveSettings();
            this.voice.stop();
            if (this.tour) this._narrate(this.tour.list[this.tour.i]);
            this._syncVoice();
        });

        for (const sheet of [this.sheet, this.card]) {
            sheet.querySelector('[data-close]').addEventListener('click', () => sheet.close());
            sheet.addEventListener('close', () => this._closed());
            sheet.addEventListener('click', (e) => {
                if (e.target !== sheet) return;
                const r = sheet.getBoundingClientRect();
                if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
            });
        }
        new ResizeObserver(() => { if (this.sheet.open) this._layoutPins(); }).observe($('chartPins'));
        window.addEventListener('hashchange', () => this.openHash());
        window.addEventListener('pagehide', () => this.voice.stop());
    }

    /** Link compartilhado: …/santos-orla-3d/#leao abre a ficha do Leão. */
    openHash() {
        const id = location.hash.slice(1);
        if (id && this.app.state !== 'loading') this.showSpot(id);
    }
}
