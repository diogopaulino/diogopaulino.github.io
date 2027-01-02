/**
 * HUD, overlays e labels HTML dos landmarks.
 * Escreve no DOM só quando o texto/estado muda (nada de layout por quadro à toa).
 * Labels: projetadas à mão (sem Vector3 por quadro) e clicáveis (abrem a ficha do ponto). No
 * passeio aparecem os 5 pontos mais próximos (roteiro até 240 m, demais até 90 m), empilhados
 * quando se cruzam; no modo Mapa, o roteiro com nome e os demais como pontos coloridos.
 */

import { VIEW_MODES, BEACHES, ISLAND_PLACE, LANDMARKS, DAY_STOPS, CANALS, ZONES, onIsland, warpZ } from './config.js';
import { avenueAt } from './avenida.js';
import { streetAt } from './travessas.js';
import { SPOTS, CATEGORIES, spotDistance } from './catalogo.js';
import { beachAt } from './utils.js';

const setText = (el, text) => {
    if (el && el.textContent !== text) el.textContent = text;
};

export class UI {
    constructor() {
        const $ = (id) => document.getElementById(id);
        this.els = {
            loading: $('loadingOverlay'),
            loadingText: $('loadingText'),
            loadingFill: $('loadingFill'),
            menu: $('menuOverlay'),
            hud: $('hud'),
            beachName: $('beachName'),
            beachMeta: $('beachMeta'),
            placeName: $('placeName'),
            placeBlurb: $('placeBlurb'),
            clock: $('clockValue'),
            hint: $('hintBar'),
            introBanner: $('introBanner'),
            introText: $('introText'),
            labels: $('worldLabels'),
            fps: $('fpsCounter'),
            error: $('errorOverlay'),
            errorText: $('errorText'),
            pause: $('pauseOverlay'),
            pauseProgress: $('pauseProgress'),
            toast: $('toast'),
            action: $('actionButton'),
            tourCount: $('tourCount'),
            place: document.querySelector('.place-panel'),
            speed: $('speedPill'),
            startLabel: $('startLabel')
        };
        this.showLabels = true;
        this.labelNodes = [];
        this.labelState = [];
        this._place = '';
        this._buildModeChips();
    }

    _buildModeChips() {
        const row = document.getElementById('modeOptions');
        if (!row) return;
        row.innerHTML = '';
        for (const mode of Object.values(VIEW_MODES)) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chip';
            btn.dataset.mode = mode.id;
            btn.textContent = mode.label;
            btn.title = mode.hint;
            row.appendChild(btn);
        }
    }

    /** Marca os pontos descobertos no menu, no HUD e no pause. */
    setTour(visited) {
        const n = LANDMARKS.filter((lm) => visited.has(lm.id)).length;
        setText(this.els.tourCount, `${n}/${LANDMARKS.length}`);
        setText(this.els.pauseProgress, visited.size >= SPOTS.length
            ? `Guia completo: os ${SPOTS.length} pontos da orla. Explore à vontade.`
            : `Você conheceu ${visited.size} de ${SPOTS.length} pontos do guia da cidade.`);
        this._visited = visited;
        this.labelNodes.forEach((el) => el.classList.toggle('is-done', visited.has(el.dataset.id)));
    }

    setStartLabel(text) {
        setText(this.els.startLabel, text);
    }

    setLoading(p, text) {
        if (this.els.loadingFill) this.els.loadingFill.style.width = `${Math.round(p * 100)}%`;
        if (this.els.loadingText && text) this.els.loadingText.textContent = text;
    }

    hideLoading() {
        this.els.loading?.setAttribute('hidden', '');
    }

    showMenu(show) {
        this.els.menu?.toggleAttribute('hidden', !show);
    }

    showHud(show) {
        this.els.hud?.toggleAttribute('hidden', !show);
        document.querySelector('.game-shell')?.classList.toggle('is-playing', show);
    }

    showPause(show) {
        this.els.pause?.toggleAttribute('hidden', !show);
        if (show) document.getElementById('resumeButton')?.focus({ preventScroll: true });
    }

    showError(msg) {
        this.els.loading?.setAttribute('hidden', '');
        if (this.els.errorText) this.els.errorText.textContent = msg;
        this.els.error?.removeAttribute('hidden');
    }

    /** O cartão da seta aponta para um capítulo da história ou para um ponto do roteiro. */
    setGuide(story) {
        document.getElementById('guide').classList.toggle('is-story', story);
    }

    /** Botão da ação do momento ('' esconde). */
    setAction(label) {
        const el = this.els.action;
        if (this._action === label) return;
        this._action = label;
        el.hidden = !label;
        if (label) el.querySelector('span').textContent = label;
    }

    toast(text, ms = 3600) {
        const el = this.els.toast;
        if (!el) return;
        el.textContent = text;
        el.hidden = false;
        el.classList.remove('is-out');
        // reinicia a animação de entrada
        void el.offsetWidth;
        el.classList.add('is-in');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => {
            el.classList.add('is-out');
            this._toastTimer = setTimeout(() => { el.hidden = true; }, 400);
        }, ms);
    }

    setMode(modeId) {
        const mode = VIEW_MODES[modeId];
        this.showLabels = !!mode?.showLabels;
        this.els.hud.dataset.mode = modeId;
        if (modeId === 'map') {
            this.els.toast.hidden = true;
            this.els.hint.hidden = true;
        }
        setText(document.getElementById('modeHint'), mode.hint);
        for (const state of this.labelState) state.x = -1;
        this.els.labels?.classList.toggle('is-map', modeId === 'map');
        this.els.labels?.setAttribute('aria-hidden', modeId === 'map' ? 'false' : 'true');
        if (this.els.labels) this.els.labels.inert = !this.els.pause?.hidden;
        this.labelNodes.forEach((el) => { el.tabIndex = modeId === 'map' ? 0 : -1; });
        document.querySelectorAll('#modeOptions .chip, #hudModeOptions .chip').forEach((c) => {
            c.setAttribute('aria-pressed', c.dataset.mode === modeId ? 'true' : 'false');
        });
    }

    setDay(stop) {
        document.querySelectorAll('[data-day]').forEach((button) => {
            button.setAttribute('aria-pressed', String(DAY_STOPS[button.dataset.day] === stop));
        });
        const dayButton = document.getElementById('dayButton');
        dayButton.title = stop.label + ' · Avançar a hora (L)';
        dayButton.setAttribute('aria-label', dayButton.title);
        const h = Math.floor(stop.hour);
        const m = Math.round((stop.hour - h) * 60);
        setText(this.els.clock, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }

    /** Velocidade em km/h + andar ("Caminhando 5 km/h"). */
    setSpeed(gait, speed) {
        const kmh = Math.round(speed * 3.6);
        setText(this.els.speed, speed < 0.15 ? gait : `${gait} · ${kmh} km/h`);
    }

    updatePlace(x, z, spot) {
        const beach = onIsland(z) ? ISLAND_PLACE : beachAt(x, BEACHES);
        let canal = null;
        let cd = Infinity;
        for (const c of CANALS) {
            const d = Math.abs(c.x - x);
            if (d < cd) { cd = d; canal = c; }
        }
        let key;
        let name;
        let blurb;
        const street = z < warpZ(x, ZONES.roadN[0]) && streetAt(x, z);
        if (street) {
            key = 'rua-' + street.id;
            name = street.name;
            blurb = 'Acesso pela ' + avenueAt(street.x);
        } else if (spot) {
            key = spot.id;
            name = spot.name;
            blurb = spot.blurb;
        } else if (canal && cd < 18) {
            key = `c${canal.id}`;
            name = canal.name;
            blurb = canal.avenue;
        } else if (z < warpZ(x, ZONES.walk[1])) {
            name = avenueAt(x);
            key = name;
            blurb = 'José Menino → Ponta da Praia';
        } else {
            key = 'orla';
            name = 'Orla de Santos';
            blurb = 'José Menino → Ponta da Praia';
        }
        key += beach.id;
        if (key === this._place) return;
        this._place = key;
        setText(this.els.beachName, beach.name);
        setText(this.els.beachMeta, beach.vibe);
        setText(this.els.placeName, name);
        setText(this.els.placeBlurb, blurb);
        this.els.place.classList.toggle('is-spot', !!spot && !street);
        document.getElementById('placeInfo').hidden = !spot || !!street;
    }

    setIntro(progress, landed) {
        const banner = this.els.introBanner;
        this.els.hud.classList.toggle('flying', !landed);
        if (!banner) return;
        if (!landed) {
            if (banner.hidden) banner.hidden = false;
            setText(this.els.introText, progress < 0.4
                ? 'Visão aérea da orla de Santos'
                : progress < 0.75
                    ? 'Descendo até a praia…'
                    : 'Chegando ao nível do pedestre');
        } else if (!banner.hidden) {
            banner.hidden = true;
        }
    }

    /** Mostra a dica e a esmaece após alguns segundos (não fica cobrindo a cena). */
    setHint(text, ms = 7000) {
        const el = this.els.hint;
        if (!el) return;
        el.textContent = text;
        el.hidden = !text || this.els.hud.dataset.mode === 'map';
        el.classList.remove('is-faded');
        clearTimeout(this._hintTimer);
        if (text) this._hintTimer = setTimeout(() => el.classList.add('is-faded'), ms);
    }

    setFps(n) {
        if (this.els.fps && !this.els.fps.hidden) setText(this.els.fps, `${n} fps`);
    }

    /** Placa visível mais próxima de (x, y) a até `reach` px. */
    labelAt(x, y, reach) {
        let id = null;
        this.labelState.forEach((st, i) => {
            const d = st.o > 0 ? Math.hypot(st.x - x, st.y - y) : Infinity;
            if (d >= reach) return;
            reach = d;
            id = this.labelNodes[i].dataset.id;
        });
        return id;
    }

    syncLabels(camera, spots, show, player = null) {
        const host = this.els.labels;
        if (!host) return;
        if (!show) {
            if (!this._labelsHidden) {
                host.hidden = true;
                this._labelsHidden = true;
            }
            return;
        }
        if (this._labelsHidden) {
            host.hidden = false;
            this._labelsHidden = false;
        }
        if (!this.labelNodes.length) {
            host.innerHTML = spots.map((s) =>
                `<button type="button" class="world-label${s.step ? '' : ' is-minor'}" data-id="${s.id}" tabindex="-1" title="${s.short}" aria-label="Conhecer ${s.name}" style="--cat:${CATEGORIES[s.cat].color}"><b>${s.short}</b></button>`
            ).join('');
            this.labelNodes = [...host.querySelectorAll('.world-label')];
            this.labelState = this.labelNodes.map(() => ({ x: -1, y: -1, o: -1 }));
            this.canalNodes = CANALS.map((c) => {
                const el = document.createElement('span');
                el.className = 'map-canal';
                el.textContent = c.id;
                el.title = c.name + ' · ' + c.avenue;
                host.append(el);
                return el;
            });
            this.pin = document.createElement('span');
            this.pin.className = 'map-position';
            this.pin.setAttribute('role', 'img');
            this.pin.setAttribute('aria-label', 'Você está aqui');
            host.append(this.pin);
            if (this._visited) this.setTour(this._visited);
            this.setMode(this.els.hud.dataset.mode);
        }
        const w = window.innerWidth;
        const h = window.innerHeight;
        const cp = camera.position;
        // O topo é dos avisos e o canto de baixo, do radar: rótulos não passam por baixo deles.
        const map = host.classList.contains('is-map');
        const portrait = h > w;
        if (map && player) {
            const marker = (node, x, z) => {
                _v.set(x, 3, z).project(camera);
                const left = Math.max(18, Math.round((_v.x + 1) * w / 2));
                let top = Math.round((1 - _v.y) * h / 2);
                if (node !== this.pin && !portrait && h <= 520 && left > w - 184) top = Math.min(top, 42);
                const pos = 'translate(' + left + 'px,' + top + 'px)';
                if (node.style.transform !== pos) node.style.transform = pos;
            };
            marker(this.pin, player.x, player.z);
            CANALS.forEach((c, i) => marker(this.canalNodes[i], c.x, portrait ? -201 : -146));
        }
        const topCut = map ? 0 : Math.min(h * 0.3, 230) + 44;
        // no passeio só concorrem os mais próximos; o mais perto fica no lugar e os outros sobem
        const order = this._order ||= spots.map((spot, i) => ({ spot, i, d: 0 }));
        for (const item of order) item.d = map ? 0 : spotDistance(item.spot, cp.x, cp.z);
        if (!map) order.sort((a, b) => a.d - b.d);
        const placed = [];
        for (const { spot, i, d } of order) {
            const el = this.labelNodes[i];
            const st = this.labelState[i];
            let o = 0;
            let x = st.x;
            let y = st.y;
            // de perto a peça fala por si (o nome dela já está no painel): a placa sai da frente
            const close = !map && Math.hypot(spot.lx - cp.x, spot.lz - cp.z) < (spot.y > 12 ? 60 : 26);
            if (map || (!close && placed.length < 5 && d <= (spot.step ? 240 : 90))) {
                _v.set(spot.lx, spot.y, spot.lz).project(camera);
                if (_v.z < 1) {
                    x = Math.round((_v.x * 0.5 + 0.5) * w);
                    y = Math.round((-_v.y * 0.5 + 0.5) * h) - (map ? 0 : 10);
                    if (map && spot.step) {
                        // Alterna os lados, inclusive nos dois pares de pontos muito
                        // próximos nos extremos. A linha liga o nome à coordenada.
                        const side = spot.step % 2 ? -1 : 1;
                        if (portrait) x = Math.min(w - 64, x + side * Math.min(64, w * 0.16));
                        else y = Math.min(h - 44, y + side * Math.min(64, h * 0.14));
                    }
                    // a placa inteira cabe na tela, mesmo com o ponto perto da borda
                    if (!map && x > 0 && x < w) x = Math.max(100, Math.min(w - 100, x));
                    if (!map) for (const [px, py] of placed) if (Math.abs(px - x) < 170 && Math.abs(py - y) < 46) y = py - 46;
                    o = x > 0 && x < w && y > topCut && y < h - (map ? 40 : portrait || h <= 520 ? 200 : x < 340 || x > w - 400 ? 290 : 90) ? 1 : 0;
                    if (o && !map) placed.push([x, y]);
                }
            }
            if (o && (x !== st.x || y !== st.y)) {
                el.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${map ? '-50%' : '-100%'})`;
                st.x = x;
                st.y = y;
            }
            if (o !== st.o) {
                el.style.opacity = String(o);
                el.style.visibility = o ? 'visible' : 'hidden';
                st.o = o;
            }
        }
    }
}

// Projeção mínima (evita importar three na UI só por um Vector3)
const _v = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, project(cam) {
    const e = cam.matrixWorldInverse.elements;
    const p = cam.projectionMatrix.elements;
    const x = this.x;
    const y = this.y;
    const z = this.z;
    const x1 = e[0] * x + e[4] * y + e[8] * z + e[12];
    const y1 = e[1] * x + e[5] * y + e[9] * z + e[13];
    const z1 = e[2] * x + e[6] * y + e[10] * z + e[14];
    const w1 = e[3] * x + e[7] * y + e[11] * z + e[15];
    const x2 = p[0] * x1 + p[4] * y1 + p[8] * z1 + p[12] * w1;
    const y2 = p[1] * x1 + p[5] * y1 + p[9] * z1 + p[13] * w1;
    const z2 = p[2] * x1 + p[6] * y1 + p[10] * z1 + p[14] * w1;
    const w2 = p[3] * x1 + p[7] * y1 + p[11] * z1 + p[15] * w1;
    this.x = x2 / w2;
    this.y = y2 / w2;
    this.z = z2 / w2;
    return this;
} };

export { DAY_STOPS };
