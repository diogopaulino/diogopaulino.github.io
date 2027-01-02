/**
 * Uma cópia automática e três manuais independentes, locais a este navegador.
 * Guardamos só estado de jogo serializável. A cidade e os atores temporários
 * são reconstruídos pelo setor. O trânsito volta em repouso num ponto seguro.
 */
import { SEA_JOBS } from './nautica.js';
import { atSea } from './navegacao.js';
import { validVehicle } from './direcao.js';
import { FROTA } from './frota.js';
import { STORAGE_KEY, BEACHES, DAY_STOPS, WALK, BIKE } from './config.js';
import { beachAt } from './utils.js';
import { trailStop } from './passaporte.js';
import { spotById } from './catalogo.js';
import { LAST } from './retreta.js';
import { stepsOf } from './enredo.js';

const $ = id => document.getElementById(id);
const key = index => STORAGE_KEY + '.save.' + index;
const title = i => i ? 'Partida ' + i : 'Automático';
const date = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const finite = Number.isFinite;
const point = p => !!p && finite(p.x) && finite(p.z) && Math.abs(p.x) < 10000 && Math.abs(p.z) < 15000;
const campaign = ['cash', 'ledger', 'postcards', 'stamps', 'completed', 'tape', 'mare', 'retreta', 'baia', 'acerto', 'rides', 'stops', 'escapes', 'pedalBest', 'skateBest', 'surfBest', 'fishingBest', 'strength'];
const record = (o, fields) => Object.fromEntries(fields.map(f => [f, o[f]]));
// O passageiro em cena pendura o próprio corpo na parada: só o endereço vai para o arquivo.
const stop = p => record(p, ['x', 'dir', 'name', 'z', 'sidewalk']);

export function snapshot(a) {
    const p = a.player, m = a.missions, f = a.driver.fare, s = a.patrol.state;
    const target = a.pinned;
    const id = a.race.active ? 'pedal' : f ? 'taxi' : m.id || null;
    const task = { id, stage: m.stage || 0 };
    if (id === 'pedal') Object.assign(task, record(a.race, ['elapsed', 'next', 'faults']));
    if (id === 'taxi') Object.assign(task, { pickup: stop(f.pickup), drop: stop(f.drop), passenger: !!a.driver.car.passenger, bonus: f.bonus });
    if (id === 'expresso') Object.assign(task, record(m, ['elapsed', 'wait', 'penalty']));
    if (id === 'resgate') Object.assign(task, { swimmer: record(m.swimmer, ['x', 'z']), saved: m.saved || 0, breath: m.breath });
    if (id === 'fita') Object.assign(task, { place: m.tape.target.id, part: m.tape.part });
    if (id === 'baia') {
        Object.assign(task, record(m.baia, ['count', 'elapsed', 'delay']), { heading: m.baia.craft.yaw });
        if (m.tape?.el.open) task.radio = true;
    }
    if (id === 'mare') task.take = m.mare.take;
    if (id === 'retreta') task.elapsed = m.elapsed;
    if (id === 'pesca') task.misses = m.pesca.misses;
    if (id === 'foto') task.photos = m.foto.archive();
    return {
        version: 1, at: Date.now(), task, day: a.world.dayIndex, climate: a.world.climate?.archive(),
        ...(p.sea?.on ? a.nautica.shore : p.seat ? { x: p.from.x, z: p.from.z } : { x: p.x, z: p.z }), yaw: p.look, pitch: a.rig.pitch,
        riding: p.riding && !p.skate.on && !p.sea?.on, skating: p.skate.on, hp: Math.round(a.brawl.hp), car: a.driver.traffic.saveVehicle(), rounds: a.actionKit.rounds,
        state: { ...record(a.settings, campaign), cash: a.driver.cash }, visited: [...a.visited],
        target: target && { x: target.x, z: target.z, name: target.name, trail: target.trail },
        broken: [...(a.world.sectors?.broken ?? [])],
        damage: [...(a.world.sectors?.damage ?? [])],
        used: [...a.robbery.used], shown: [...a.caderno.shown],
        pursuit: s.level ? record(s, ['level', 'reason', 'source', 'x', 'z', 'dir', 'duration', 'radio', 'run', 'search']) : null
    };
}

export function validSave(data, tasks) {
    if (!point(data) || data.version !== 1 || !finite(data.at) || data.at < 1 || data.at > 8.64e15 ||
        !finite(data.yaw) || !finite(data.pitch) || !Number.isInteger(data.day) || !DAY_STOPS[data.day] ||
        !Array.isArray(data.broken) || !data.broken.every(key => typeof key === 'string') ||
        !Array.isArray(data.visited) || !Array.isArray(data.used) || !Array.isArray(data.shown) ||
        (data.state?.stamps != null && (typeof data.state.stamps !== 'object' || Array.isArray(data.state.stamps) ||
            !Object.values(data.state.stamps).every(v => typeof v === 'boolean'))) ||
        (data.state?.fishingBest != null && ![75, 90, 105, 120].includes(data.state.fishingBest)) ||
        (data.state?.postcards != null && (!Array.isArray(data.state.postcards) || !data.state.postcards.every(id => spotById(id)))) ||
        (data.state?.ledger != null && !Array.isArray(data.state.ledger)) ||
        !Number.isSafeInteger(data.state?.cash) || data.state.cash < 0 || !data.task) return false;
    // Partidas anteriores só registravam a ausência do móvel.
    if (data.damage !== undefined && (!Array.isArray(data.damage) || data.damage.length > 48 || !data.damage.every(pair => {
        if (!Array.isArray(pair) || pair.length !== 2 || !data.broken.includes(pair[0])) return false;
        const hit = pair[1];
        return hit && (hit.stops === undefined || (hit.stops && typeof hit.stops === 'object' &&
            !Array.isArray(hit.stops) && Object.values(hit.stops).every(n => finite(n) && n >= 0 && n < 20))) &&
            [hit.speed, hit.dx, hit.dz, hit.cx, hit.cz].every(finite) &&
            ((hit.sx === undefined && hit.sz === undefined) ||
                (finite(hit.sx) && finite(hit.sz) && Math.hypot(hit.sx, hit.sz) <= 5.001)) &&
            hit.speed >= 0 && hit.speed < 200 && Math.abs(Math.hypot(hit.dx, hit.dz) - 1) < .001 &&
            Math.abs(hit.cx) <= 1.1 && Math.abs(hit.cz) <= .7;
    }))) return false;
    const { task: t, car, pursuit } = data;
    if (t.id && !tasks.some(m => m.id === t.id)) return false;
    if (t.photos && (t.id !== 'foto' || ![1, 2].includes(t.photos.index) || typeof t.photos.jpg !== 'string' ||
        !t.photos.jpg.startsWith('data:image/jpeg;base64,'))) return false;
    if (car && !validVehicle(car)) return false;
    if (pursuit && (!point(pursuit) || !Number.isInteger(pursuit.level) || pursuit.level < 1 || pursuit.level > 5)) return false;
    if (t.id === 'baia') return !car && !pursuit && !data.riding && atSea(data.x, data.z) &&
        (!data.target || (t.stage === 3 && atSea(data.target.x, data.target.z) && typeof data.target.name === 'string')) &&
        Number.isInteger(t.stage) && [0, 1, 2, 3].includes(t.stage) &&
        (t.stage === 2 ? t.count === 1 || t.count === 2 : t.count === (t.stage === 1 ? 1 : 0)) &&
        finite(t.heading) && finite(t.elapsed) && t.elapsed >= 0 && finite(t.delay) && t.delay >= 0;
    if (t.id === 'pesca') return !car && !data.riding && !data.skating && Number.isInteger(t.stage) &&
        t.stage >= 0 && t.stage < 3 && Number.isSafeInteger(t.misses) && t.misses >= 0;
    if (t.id === 'pedal') return Number.isInteger(t.next) && t.next >= 0 && t.next < 5 && finite(t.elapsed) && finite(t.faults);
    if (t.id === 'taxi') return !!car && point(t.pickup) && point(t.drop);
    if (t.id === 'retreta' && !finite(t.elapsed)) return false;
    if (t.id === 'resgate' && !point(t.swimmer)) return false;
    if (t.id === 'expresso' && (!car || !finite(t.elapsed))) return false;
    return !t.id || Number.isInteger(t.stage) && t.stage >= 0 && t.stage <= ({ mare: 3, retreta: LAST }[t.id] ?? (stepsOf(t.id) ? stepsOf(t.id) - 1 : 2));
}

function activity(a, d, image) {
    const m = a.missions, t = d.task;
    const id = t.id;
    if (id === 'baia') {
        m.start(id, d);
        a.rig.pitch = d.pitch;
        a.player.look = d.yaw;
        a.rig.snap(a.player);
        return;
    }
    if (id && stepsOf(id)) return m.start(id, null, t.stage);
    if (SEA_JOBS.some(j => j.id === id)) return m.start(id);
    if (id && id !== 'taxi') m.start(id);
    if (id === 'placa') m.tape.close();
    if (a.driver.car) {
        a.driver.traffic.leaveCar();
        a.ui.els.hud.classList.remove('driving');
    }
    const p = a.player;
    p.riding = false;
    a.world.arrive(d.x, d.z);
    // Cadeiras, obstáculos de dia e objetos já recolocados podem ocupar o ponto salvo.
    const pos = d.car ? null : p.space.nearest(d.x, d.z, d.riding ? BIKE.radius : WALK.radius, 5);
    p.reset(pos?.[0] ?? d.x, pos?.[1] ?? d.z, d.yaw);
    if (d.car) {
        const car = a.driver.traffic.restoreVehicle(d.car);
        if (car) a.driver.enter(car);
        else {
            m.stop();
            a.goTo(p.spawn.x, p.spawn.z, p.spawn.yaw);
            a.ui.toast('Sem vaga para o veículo. Você voltou a pé ao Gonzaga.', 3600);
            return;
        }
    } else if (d.riding && p.canRide()) p.toggleBike();
    else if (d.skating) p.toggleSkate();
    if (id === 'pedal') {
        Object.assign(a.race, record(t, ['elapsed', 'next', 'faults']));
        a.race.showGate();
    }
    if (id === 'taxi') a.driver.restoreFare(t);
    if (id === 'fita') m.tape.restore(t.place, t.part);
    if (id === 'expresso') Object.assign(m, record(t, ['stage', 'elapsed', 'wait', 'penalty']));
    if (id === 'mare') {
        m.mare.go(t.stage);
        m.mare.take = !!t.take;
    }
    if (id === 'pesca') {
        m.stage = t.stage;
        m.pesca.misses = t.misses;
    }
    if (id === 'placa') m.stage = t.stage;
    if (id === 'retreta') m.retreta.restore(t.stage, t.elapsed);
    if (id === 'resgate') {
        // Uma boia no ar conclui o lançamento no ponto salvo do banhista.
        if (t.saved) m.placeSwimmer(1);
        m.stage = t.stage ? 2 : 0;
        m.breath = finite(t.breath) ? Math.max(20, t.breath) : m.breath;
        m.swimmer.x = t.swimmer.x;
        m.swimmer.z = t.swimmer.z;
    }
    if (image) m.foto.restore(image, t.photos.index);
    a.rig.pitch = d.pitch;
    a.rig.snap(p);
    a.syncBikeUi();
    if (point(d.target) && !id) a.target = a.pinned = d.target.trail ? trailStop(a, d.target.trail) : d.target;
}

export class Partidas {
    constructor(app) {
        this.app = app;
        this.time = 0;
        this.dialog = $('saves');
        this.dialog.onkeydown = e => { if (this.dialog.open) e.stopPropagation(); };
        $('saveClose').onclick = () => this.dialog.close();
        $('saveMenu').onclick = $('savePause').onclick = () => this.open();
        this.updateMenu();
        window.addEventListener('pagehide', () => this.auto());
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.auto(); });
    }

    read(i) {
        try {
            const d = JSON.parse(localStorage.getItem(key(i)));
            return validSave(d, this.app.missions.list) ? d : null;
        } catch { return null; }
    }

    updateMenu() {
        this.current = this.read(0);
        this.app.ui.setStartLabel(this.current ? 'Continuar' : 'Começar a história');
    }

    update(dt) {
        this.time += dt;
        if (this.time >= 15) this.auto();
    }

    auto() {
        if (this.loading || this.app.state !== 'playing' || this.app.rig.phase !== 'walk' || this.app.patrol.prison.active) return;
        this.time = 0;
        if (!this.write(0) && !this.warned) {
            this.warned = true;
            this.app.ui.toast('Falta espaço ou permissão para salvar neste navegador.', 3600);
        }
    }

    write(i) {
        try {
            const d = snapshot(this.app);
            const encoded = JSON.stringify(d);
            if (!validSave(d, this.app.missions.list)) return false;
            localStorage.setItem(key(i), encoded);
            return true;
        } catch { return false; }
    }

    open(message = '') {
        const a = this.app;
        const host = $('saveList');
        host.replaceChildren();
        $('saveStatus').textContent = message || 'Neste navegador · automático a cada 15 s e ao pausar.';
        for (let i = 0; i <= 3; i++) {
            const d = this.read(i);
            const row = document.createElement('li');
            const desc = document.createElement('div');
            const head = document.createElement('b');
            const sub = document.createElement('span');
            const fine = document.createElement('small');
            head.textContent = title(i);
            if (d) {
                head.textContent += ' · ' + beachAt(d.x, BEACHES).name;
                const task = a.missions.list.find(m => m.id === d.task.id);
                const mode = d.task.id === 'baia' ? 'Bote' : d.car ? (d.car.kind === 3 ? 'Ônibus' : d.car.police ? 'Viatura' : FROTA[d.car.kind].name.replace(/^./, c => c.toUpperCase())) : d.riding ? 'Bicicleta' : 'A pé';
                const free = d.task.id === 'baia' && d.task.stage === 3;
                sub.textContent = (free ? 'Navegação livre' : task?.name || 'Exploração livre') + ' · ' + mode;
                fine.textContent = date.format(new Date(d.at)) + ' · R$ ' + d.state.cash + (d.pursuit ? ' · ' + '★'.repeat(d.pursuit.level) : '');
            } else sub.textContent = 'Espaço livre';
            desc.append(head, sub, fine);
            row.append(desc);
            const button = (text, fn, confirm) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = text;
                b.setAttribute('aria-label', text + ' · ' + title(i));
                b.onclick = () => {
                    if (confirm && b.textContent !== confirm) {
                        b.textContent = confirm;
                        b.setAttribute('aria-label', confirm + ' · ' + title(i));
                        return;
                    }
                    fn();
                };
                row.append(b);
            };
            if (d) button('Abrir', () => this.load(d), a.state === 'playing' ? 'Retomar?' : '');
            if (i && a.state === 'playing' && a.rig.phase === 'walk') {
                button('Salvar', () => this.open(this.write(i) ? 'Partida ' + i + ' salva.' : 'Não foi possível salvar neste navegador.'), d ? 'Substituir?' : '');
            }
            host.append(row);
        }
        if (!this.dialog.open) this.dialog.showModal();
    }

    async load(d) {
        if (this.loading) return;
        this.loading = true;
        const a = this.app;
        try {
            const image = d.task.photos ? new Image() : null;
            if (image) {
                image.src = d.task.photos.jpg;
                await image.decode();
            }
            this.dialog.close();
            if (a.paused) a.setPaused(false);
            a.cancelTask();
            a.driver.exit(true);
            a.patrol.clear();
            a.patrol.units.reset();
            a.robbery.reset();
            a.street.reset();
            a.world.sectors.restoreFurniture(d.broken, d.damage);
            a.trade?.restore?.();
            a.effects.reset();
            a.actionKit.reset();
            a.caderno.hide();
            a.caderno.shown = new Set(d.shown || []);
            a.robbery.used = new Set(d.used || []);
            a.target = a.pinned = null;
            for (const field of campaign) a.settings[field] = d.state[field];
            a.driver.cash = d.state.cash;
            a.driver.rides = d.state.rides || 0;
            a.visited = new Set(d.visited.filter(id => spotById(id)));
            a.ui.setTour(a.visited);
            a.race.record(d.state.pedalBest);
            a.missions.refresh();
            a.world.climate.restore(d.climate);
            $('weatherSelect').value = a.settings.weather = a.world.climate.mode;
            a.settings.day = d.day;
            a.dayStop = a.world.setDay(d.day, true);
            a.ui.setDay(a.dayStop);
            a.applyMode('tourist');
            if (a.state === 'menu') a.start({ skipIntro: true });
            a.rig.phase = 'walk';
            a._landedOnce = true;
            activity(a, d, image);
            a.actionKit.rounds = d.rounds ?? a.actionKit.rounds;
            a.brawl.hp = finite(d.hp) ? Math.min(a.brawl.max, Math.max(20, d.hp)) : a.brawl.max;
            a.brawl.show();
            if (d.pursuit) {
                const s = a.patrol.state;
                s.report(d.pursuit, d.pursuit.reason, d.pursuit.level, d.pursuit.source);
                Object.assign(s, record(d.pursuit, ['dir', 'duration', 'radio', 'run', 'search']));
            }
            a.input.clear();
            a.ui.setHint('');
            a.actionT = 0;
            a.saveSettings();
            this.time = 0;
            this.loading = false;
            this.auto();
        } catch (error) {
            console.error(error);
            if (this.dialog.open) $('saveStatus').textContent = 'Não foi possível abrir a partida.';
            else a.ui.toast('Não foi possível abrir a partida.', 3200);
        } finally { this.loading = false; }
    }
}
