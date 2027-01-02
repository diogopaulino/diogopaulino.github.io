/**
 * Mapa de navegação da orla. A câmera olha para baixo, norte no topo. O canvas só é
 * redesenhado ao abrir, mudar a seleção, arrastar, ampliar ou redimensionar a tela.
 */
import { paintMap, paintRoute, missionPin, policeUnits, searchArea, SYMBOL } from './radar.js';
import { route, metric, placeAt, waypoint } from './rotas.js';
import { TRAVESSAS, streetPoint } from './travessas.js';
import { SPOTS, CATEGORIES } from './catalogo.js';
import { ACTS, BRIEF, CHAPTERS, RANKS, rankOf } from './campanha.js';
import { BEACHES, CANALS, WALK_WEST, WALK_EAST, warpZ, onIsland } from './config.js';

const GOLD = '#ffd58c';
const LOCK = 'M6 11V8A6 6 0 0 1 18 8V11M4 11H20V21H4ZM12 15V17';
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const icon = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';

// Primeiro tenta o ponto real, depois procura em anéis de 46 px. O botão
// precisa caber inteiro sem cobrir a posição do jogador, o destino ou outro botão.
export function pinPosition(x, y, w, h, occupied, tools) {
    const cx = clamp(x, 22, w - 22), cy = clamp(y, 22, h - 22);
    for (let ring = 0; ring <= 4; ring++) {
        for (let i = 0; i < (ring * 8 || 1); i++) {
            const theta = ring ? Math.PI * i / (ring * 4) : 0;
            const u = cx + 46 * ring * Math.sin(theta);
            const v = cy + 46 * ring * Math.cos(theta) * (y < h / 2 ? -1 : 1);
            if (u < 22 || u > w - 22 || v < 22 || v > h - 22) continue;
            if (tools.some(b => u > b.left - 22 && u < b.right + 22 && v > b.top - 22 && v < b.bottom + 22)) continue;
            if (occupied.every(p => (u - p.x) ** 2 + (v - p.y) ** 2 >= 44 ** 2)) return { x: u, y: v };
        }
    }
    return null;
}

function text(g, label, x, y, font, color = '#fafcff') {
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = '#0d1821cf';
    g.lineWidth = 4;
    g.strokeText(label, x, y);
    g.fillStyle = color;
    g.fillText(label, x, y);
}

const layout = `
    <div class="map-head">
        <h2><span>Santos</span><b>Mapa</b><b>Missões</b></h2>
        <button type="button" data-cmd="missions" aria-controls="mapTasks" aria-expanded="false">Missões</button>
        <button type="button" data-cmd="guide">${icon('M3 5L9 3L15 5L21 3V19L15 21L9 19L3 21ZM9 3V19M15 5V21')} Guia</button>
        <button type="button" data-cmd="close" aria-label="Fechar mapa" title="Fechar mapa (N ou Esc)">${icon('M5 5L19 19M5 19L19 5')}</button>
    </div>
    <div class="map-body">
        <aside id="mapTasks">
            <div class="map-section">
                <h3>História <span data-count></span></h3>
                <button type="button" data-cmd="jobs">Ver bicos ↓</button>
            </div>
            <p class="map-goal"><span></span><i></i></p>
            <div data-list></div>
            <div class="map-key"><span>Você</span><span>Destino</span><span>Guia</span></div>
            <div class="map-street-key"><i></i>Rua acessível<i></i>Trecho a pé</div>
            <div class="map-police-key" hidden><span>Viatura</span><span>Agente</span><span>Helicóptero</span></div>
        </aside>
        <div class="map-view">
            <canvas aria-label="Mapa da orla. Setas movem, mais e menos ampliam e reduzem. Enter seleciona o centro." tabindex="0"></canvas>
            <div class="map-north" aria-hidden="true">N</div>
            <button type="button" data-cmd="search" title="Ver a última posição conhecida pela polícia" hidden>${icon(SYMBOL.placa)}<span><b></b><small></small></span></button>
            <div data-scale></div>
            <div class="map-tools">
                <button type="button" data-cmd="home" aria-label="Localizar jogador" title="Minha posição">${icon('M3 11L21 3L13 21L11 13Z')}</button>
                <button type="button" data-cmd="all" aria-label="Ver toda a orla" title="Ver toda a orla">${icon('M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15')}</button>
                <button type="button" data-cmd="plus" aria-label="Ampliar mapa">${icon('M4 12H20M12 4V20')}</button>
                <button type="button" data-cmd="minus" aria-label="Reduzir mapa">${icon('M4 12H20')}</button>
            </div>
            <small>© OpenStreetMap · Overture Maps Foundation</small>
        </div>
    </div>
    <div class="map-foot">
        <div class="map-info" aria-live="polite"><b></b><span></span></div>
        <button type="button" data-cmd="remove" aria-label="Remover destino" title="Remover destino">${icon('M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17')}</button>
        <button type="button" data-cmd="go"></button>
    </div>`;

export class Mapa {
    constructor(dialog) {
        this.el = dialog;
        dialog.innerHTML = layout;
        this.canvas = dialog.querySelector('canvas');
        this.g = this.canvas.getContext('2d');
        this.list = dialog.querySelector('[data-list]');
        this.touch = new Map();
        this.hits = [];
        this.resize = new ResizeObserver(() => this.refresh());
        dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.finish(); });
        dialog.addEventListener('keydown', (e) => this.key(e));
        dialog.addEventListener('click', (e) => {
            const button = e.target.closest('button');
            if (button?.dataset.cmd) this.action(button.dataset.cmd);
            else if (button?.dataset.index) this.openTask(this.options.missions[button.dataset.index]);
        });
        this.bindGesture();
    }

    get isOpen() { return this.el.open; }

    open(options) {
        if (this.isOpen) return;
        this.options = options;
        const { player, pinned, missions = [] } = options;
        this.el.classList.remove('show-tasks');
        this.el.querySelector('[data-cmd=missions]').setAttribute('aria-expanded', 'false');
        this.el.querySelector('[data-cmd=remove]').hidden = !pinned;
        this.el.querySelector('.map-police-key').hidden = !this.police;
        const search = this.el.querySelector('[data-cmd=search]');
        search.hidden = !this.police?.level;
        if (!search.hidden) {
            const { status, level, radius, seen } = this.police;
            search.dataset.seen = seen;
            search.querySelector('b').textContent = status + ' · Nível ' + level;
            search.querySelector('small').textContent = seen ? 'Em contato visual' : 'Raio de ' + metric(radius);
        }
        const done = Object.fromEntries(missions.map(m => [m.id, m.done]));
        this.el.querySelector('[data-count]').textContent = CHAPTERS.filter(id => done[id]).length + '/' + CHAPTERS.length;
        const goal = this.el.querySelector('.map-goal');
        goal.hidden = !options.goal;
        if (options.goal) {
            goal.firstChild.textContent = RANKS[rankOf(done)].name + ' · ' + options.goal.text;
            goal.lastChild.style.setProperty('--k', options.goal.k);
        }
        this.list.replaceChildren();
        this.el.querySelector('[data-cmd=jobs]').hidden = !missions.some(m => !CHAPTERS.includes(m.id));
        let group = null;
        missions.forEach((m, index) => {
            const act = ACTS.findIndex(a => a.ids.includes(m.id));
            if (act !== group) {
                group = act;
                const head = document.createElement('h4');
                head.textContent = act < 0 ? 'Bicos · dinheiro a qualquer hora' : 'Ato ' + (act + 1) + ' · ' + ACTS[act].name;
                if (act < 0) head.dataset.jobs = '';
                this.list.append(head);
            }
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.index = index;
            button.innerHTML = icon(m.locked ? LOCK : SYMBOL[m.id] || SYMBOL.expresso) + '<span><b></b><small></small></span><em aria-hidden="true"></em>';
            button.disabled = !!m.locked;
            button.classList.toggle('is-done', !!m.done);
            button.classList.toggle('is-next', !!m.next);
            button.querySelector('em').textContent = m.done ? '✓' : m.next ? 'Jogar' : '';
            button.querySelector('b').textContent = m.name;
            button.querySelector('small').textContent = m.locked ? 'Complete o ato anterior' : (m.done ? 'Concluída · ' : '') + (BRIEF[m.id]?.prize ?? '') + ' · ' + metric(distance(player, m));
            this.list.append(button);
        });
        this.el.showModal();
        this.list.parentElement.scrollTop = 0;
        // Ao continuar uma partida, traz a próxima missão para a área visível.
        this.list.querySelector('.is-next')?.scrollIntoView({ block: 'nearest' });
        this.resize.observe(this.canvas);
        this.home();
        this.select(null);
    }

    finish(callback, value) {
        if (!this.isOpen) return;
        this.resize.disconnect();
        this.touch.clear();
        this.el.close();
        this.options.onClose?.();
        callback?.(value);
    }

    home() {
        this.x = this.options.player.x;
        this.z = this.options.player.z;
        this.k = clamp(this.canvas.clientHeight / 810, 0.56, 1.45);
        this.refresh();
    }

    select(point, center = false) {
        this.point = point;
        this.mission = point && this.options.missions?.includes(point);
        for (const button of this.list.querySelectorAll('button')) {
            button.setAttribute('aria-pressed', String(this.options.missions[button.dataset.index] === point));
        }
        const { player, target } = this.options;
        const mark = point || target;
        this.path = route(player, mark);
        const name = mark?.name || (player.vehicle?.boat ? 'Baía de Santos' : placeAt(player.x, player.z));
        const turn = this.path?.turn;
        const instruction = turn && ({
            right: 'À direita · ' + turn.label, left: 'À esquerda · ' + turn.label, return: 'Faça o retorno',
            reverse: 'Dê ré', cross: 'Cruze na ' + turn.label.toLowerCase(), walk: 'Continue a pé',
            goal: mark.water || player.vehicle?.boat ? 'Rumo direto' : 'Siga a rota'
        })[turn.kind];
        const total = mark && (player.vehicle?.boat ? Math.ceil(this.path.length) + ' m' : metric(this.path.length));
        this.el.querySelector('.map-info b').textContent = name + (mark ? ' · ' + total : '');
        const blocked = this.mission && this.police?.level > 0;
        this.el.querySelector('.map-info span').textContent = blocked ? 'Encerre a busca para iniciar esta missão.'
            : this.mission ? BRIEF[point.id]?.why ?? point.description ?? 'Missão da orla'
            : point?.adjusted ? 'Ajustado à área acessível' : turn ? instruction + (turn.kind !== 'goal' && turn.at > 4 ? ' em ' + metric(turn.at) : '')
            : matchMedia('(pointer: coarse)').matches ? 'Toque para marcar. Segure para ignorar ícones.'
            : 'Clique para marcar. Use Shift + clique para ignorar ícones.';
        const go = this.el.querySelector('[data-cmd=go]');
        go.hidden = !mark;
        go.disabled = !!blocked;
        go.textContent = this.mission ? (point.done ? 'Repetir' : 'Ver missão') : point ? 'Marcar destino' : 'Ver destino';
        if (center && mark) {
            this.x = mark.x;
            this.z = mark.z;
            this.k = Math.max(0.75, this.k);
        }
        this.tasks(false);
        this.refresh();
    }

    /** Da lista direto para a ficha da missão. Com a polícia atrás, só mostra no mapa. */
    openTask(m) {
        if (this.police?.level > 0) return this.select(m, true);
        this.finish(this.options.onMission, m);
    }

    tasks(show) {
        this.el.classList.toggle('show-tasks', show);
        const toggle = this.el.querySelector('[data-cmd=missions]');
        toggle.setAttribute('aria-expanded', String(show));
        toggle.textContent = show ? 'Ver mapa' : 'Missões';
        if (show) this.list.querySelector('.is-next')?.scrollIntoView({ block: 'nearest' });
    }

    action(cmd) {
        const { onMission, onWaypoint, onGuide } = this.options;
        switch (cmd) {
            case 'jobs': {
                const jobs = this.list.querySelector('[data-jobs]');
                jobs?.scrollIntoView({ block: 'start' });
                jobs?.nextElementSibling?.focus({ preventScroll: true });
                return;
            }
            case 'missions': return this.tasks(!this.el.classList.contains('show-tasks'));
            case 'close': return this.finish();
            case 'guide': return this.finish(onGuide);
            case 'home': return this.home();
            case 'search':
                this.x = this.police.x;
                this.z = this.police.z;
                this.k = Math.min(this.canvas.clientWidth, this.canvas.clientHeight) * 0.32 / Math.max(40, this.police.radius);
                return this.refresh();
            case 'remove': return this.finish(onWaypoint, null);
            case 'go':
                if (!this.point) return this.select(null, true);
                return this.finish(this.mission ? onMission : onWaypoint, this.point);
            case 'plus': return this.zoom(1.5);
            case 'minus': return this.zoom(1 / 1.5);
            case 'all':
                this.x = 0;
                this.z = 0;
                this.k = this.minZoom;
                this.refresh();
        }
    }

    key(e) {
        e.stopPropagation();
        if (e.code === 'KeyN' || e.code === 'Escape') {
            e.preventDefault();
            if (!e.repeat) this.finish();
            return;
        }
        if (e.key === '+' || e.key === '=') return this.zoom(1.5);
        if (e.key === '-') return this.zoom(1 / 1.5);
        if (e.target !== this.canvas || (!e.key.startsWith('Arrow') && e.key !== 'Enter')) return;
        e.preventDefault();
        if (e.key === 'Enter') this.pick(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2);
        if (e.key === 'ArrowRight') this.x += 40 / this.k;
        if (e.key === 'ArrowLeft') this.x -= 40 / this.k;
        if (e.key === 'ArrowUp') this.z -= 40 / this.k;
        if (e.key === 'ArrowDown') this.z += 40 / this.k;
        this.refresh();
    }

    get minZoom() { return this.canvas.clientWidth / 8500; }
    zoom(factor, dx = 0, dz = 0) {
        const next = clamp(this.k * factor, this.minZoom, 7);
        // O ponto sob o cursor ou entre os dedos permanece no lugar.
        this.x += dx * (1 / this.k - 1 / next);
        this.z += dz * (1 / this.k - 1 / next);
        this.k = next;
        this.refresh();
    }

    bindGesture() {
        const c = this.canvas;
        c.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.zoom(Math.exp(-e.deltaY * 0.002), e.offsetX - c.clientWidth / 2, e.offsetY - c.clientHeight / 2);
        }, { passive: false });
        c.addEventListener('contextmenu', e => e.preventDefault());
        c.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || this.touch.size >= 2) return;
            c.setPointerCapture(e.pointerId);
            this.dragged = this.touch.size > 0;
            this.touch.set(e.pointerId, e);
            this.start = e;
        });
        c.addEventListener('pointermove', (e) => {
            const prev = this.touch.get(e.pointerId);
            if (!prev) return;
            this.touch.set(e.pointerId, e);
            const dx = e.clientX - prev.clientX;
            const dy = e.clientY - prev.clientY;
            if (Math.hypot(e.clientX - this.start.clientX, e.clientY - this.start.clientY) > 5) this.dragged = true;
            if (this.touch.size === 2) {
                const other = [...this.touch.values()].find(p => p !== e);
                const dist = p => Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
                this.zoom(dist(e) / dist(prev), (e.offsetX + other.offsetX - c.clientWidth) / 2, (e.offsetY + other.offsetY - c.clientHeight) / 2);
            }
            this.x -= dx / this.touch.size / this.k;
            this.z -= dy / this.touch.size / this.k;
            this.refresh();
        });
        c.addEventListener('pointerup', (e) => {
            if (!this.touch.delete(e.pointerId) || this.dragged) return;
            if (this.el.classList.contains('show-tasks') && this.el.querySelector('[data-cmd=missions]').offsetWidth) return this.tasks(false);
            this.pick(e.offsetX, e.offsetY, e.shiftKey || e.timeStamp - this.start.timeStamp > 420);
        });
        c.addEventListener('lostpointercapture', (e) => this.touch.delete(e.pointerId));
    }

    pick(x, y, exact = false) {
        const hit = !exact && this.hits.find(h => Math.hypot(h.x - x, h.y - y) <= h.r);
        const boat = !!this.options.player.vehicle?.boat;
        // A bordo, os pontos turísticos em terra servem de referência. Todo
        // destino manual passa pelos limites da baía, mesmo sob um ícone.
        if (hit && (!boat || this.options.missions?.includes(hit.point))) return this.select(hit.point);
        const px = this.x + (x - this.canvas.clientWidth / 2) / this.k;
        const pz = this.z + (y - this.canvas.clientHeight / 2) / this.k;
        this.select(waypoint(px, pz, boat));
    }

    refresh() {
        if (!this.isOpen || this.pending) return;
        this.pending = requestAnimationFrame(() => {
            this.pending = 0;
            if (this.isOpen && this.canvas.clientWidth && this.canvas.clientHeight) this.draw();
        });
    }

    draw() {
        const { canvas, g } = this;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        const dpr = Math.min(devicePixelRatio, 2);
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        const k = this.k = clamp(this.k, this.minZoom, 7);
        this.x = clamp(this.x, WALK_WEST, WALK_EAST);
        this.z = clamp(this.z, -300, 2450);
        const ox = w / 2 - this.x * k;
        const oy = h / 2 - this.z * k;
        const X = x => x * k + ox;
        const Y = z => z * k + oy;
        g.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr);
        paintMap(g, -ox / k, -oy / k, (w - ox) / k, (h - oy) / k, k, !!this.options.player.vehicle?.boat);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        // Quadrícula métrica com espaçamento legível em qualquer nível de zoom.
        const grid = k > 0.8 ? 100 : k > 0.2 ? 250 : 1000;
        g.beginPath();
        for (let x = ox % (k * grid); x < w; x += grid * k) { g.moveTo(x, 0); g.lineTo(x, h); }
        for (let y = oy % (k * grid); y < h; y += grid * k) { g.moveTo(0, y); g.lineTo(w, y); }
        g.strokeStyle = '#d8e8ed10';
        g.lineWidth = 1;
        g.stroke();
        this.hits.length = 0;
        g.save();
        g.translate(X(this.options.player.x), Y(this.options.player.z));
        searchArea(g, this.police, k, this.options.player);
        g.restore();
        this.labels(X, Y, w, h);
        this.markers(X, Y, w, h);
        const length = [10, 20, 50, 100, 200, 500, 1000, 2000].filter(m => m * k <= 115).pop() || 10;
        const scale = this.el.querySelector('[data-scale]');
        scale.style.width = length * k + 'px';
        scale.textContent = metric(length);
    }

    labels(X, Y, w, h) {
        const { g, k } = this;
        let last = -100;
        if (k >= .44) for (const street of TRAVESSAS) {
            const at = streetPoint(street, Math.max(48, street.length * .65));
            const x = X(at.x);
            if (x < 0 || x > w || x - last < 28) continue;
            last = x;
            g.save();
            g.translate(x, Y(at.z));
            g.rotate(Math.PI / 2 - at.yaw);
            const offset = street.width * k / 2 + 8;
            text(g, street.name, Math.max(0, 68 - street.length * .45 * k), offset, '600 11px system-ui', '#aafee6');
            g.restore();
        }
        for (const c of CANALS) {
            const x = X(c.x);
            if (x < 0 || x > w || k < 0.25) continue;
            text(g, 'CANAL ' + c.id, x, Y(warpZ(c.x, 63)), 'bold 11px system-ui', '#b4efff');
        }
        for (const b of BEACHES) {
            const x = X((b.x0 + b.x1) / 2);
            if (x < 0 || x > w || X(b.x1) - X(b.x0) < 105) continue;
            const y = Y(warpZ((b.x0 + b.x1) / 2, 149));
            const anchor = k < 0.35 ? Y(-520) - 18 : y;
            if (anchor < h - 42) text(g, b.name.toLocaleUpperCase('pt-BR'), x, anchor, k < 0.35 ? '800 12px system-ui' : '800 17px system-ui');
        }
        if (k < .1 && Y(0) > 160) {
            text(g, 'JOSÉ MENINO', X(WALK_WEST) + 48, Y(0) - 128, '700 11px system-ui', '#d3e0eb');
            text(g, 'PONTA DA PRAIA', X(WALK_EAST) - 56, Y(0) - 128, '700 11px system-ui', '#d3e0eb');
        }
        if (Y(300) > 0 && Y(300) < h - 70 && !onIsland(this.z)) {
            text(g, 'B A Í A   D E   S A N T O S', w / 2, (Y(300) + h - 50) / 2, '600 12px system-ui', '#8db6c4');
        }
    }

    markers(X, Y, w, h) {
        const { player, target, missions = [] } = this.options;
        const { g, k } = this;
        const mark = this.point || target;
        const px = X(player.x);
        const py = Y(player.z);
        if (this.path) {
            g.save();
            g.translate(px, py);
            paintRoute(g, this.path, player, k);
            g.restore();
        }
        const occupied = [{ x: px, y: py }];
        if (mark) occupied.push({ x: X(mark.x), y: Y(mark.z) });
        const tools = Array.from(this.canvas.parentElement.querySelectorAll('.map-tools, .map-north, [data-cmd=search]:not([hidden])'),
            el => ({ left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight }));
        for (const m of missions) {
            if (m.locked || X(m.x) < 0 || X(m.x) > w || Y(m.z) < 0 || Y(m.z) > h) continue;
            const pin = pinPosition(X(m.x), Y(m.z), w, h, occupied, tools);
            if (!pin) continue;
            occupied.push(pin);
            const { x, y } = pin;
            g.strokeStyle = '#0a1519';
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(X(m.x), Y(m.z));
            g.lineTo(x, y);
            g.stroke();
            this.hits.push({ point: m, x, y, r: 22 });
            g.save();
            g.translate(x, y);
            missionPin(g, m, 17);
            g.restore();
        }
        for (const s of SPOTS) {
            if (k < (s.step ? 0.17 : 0.54)) continue;
            const x = X(s.x);
            const y = Y(s.z);
            if (x < 0 || y < 0 || x > w || y > h || Math.hypot(x - px, y - py) < 30 ||
                this.hits.some(p => Math.hypot(x - p.x, y - p.y) < p.r + 14)) continue;
            if (mark && Math.hypot(x - X(mark.x), y - Y(mark.z)) < 20) continue;
            this.hits.push({ point: s, x, y, r: 14 });
            g.fillStyle = CATEGORIES[s.cat].color;
            g.strokeStyle = '#111b20';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(x, y, s.step ? 7 : 5, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            if (s.step && k > 0.5) text(g, s.short, x, y + 23, 'bold 12px system-ui');
        }
        if (mark) {
            const x = X(mark.x);
            const y = Y(mark.z);
            g.save();
            g.translate(x, y);
            g.rotate(Math.PI / 4);
            g.fillStyle = GOLD;
            g.strokeStyle = '#181d20';
            g.lineWidth = 3;
            g.fillRect(-7, -7, 14, 14);
            g.strokeRect(-7, -7, 14, 14);
            g.restore();
        }
        g.save();
        g.translate(px, py);
        policeUnits(g, this.police, k, player);
        g.rotate(Math.PI - player.yaw);
        g.fillStyle = '#75ffdc44';
        g.beginPath();
        g.arc(0, 0, 20, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.strokeStyle = '#051719';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, -15);
        g.lineTo(11, 11);
        g.lineTo(0, 7);
        g.lineTo(-11, 11);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
    }
}
