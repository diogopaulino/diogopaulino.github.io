/**
 * Painel, menus e cartões. Sem regra de jogo e sem 3D. Durante a corrida o DOM só é tocado
 * quando o valor mostrado muda.
 */

import { DIFFICULTY, MAX_TAPES } from './config.js?v=30';
import { formatKm, formatTime } from './utils.js?v=30';

const $ = id => document.getElementById(id);
const IDS = [
    'hud', 'clock', 'sectorName', 'clockValue', 'routeTrack', 'routeBike', 'tapeRow', 'scoreValue', 'bend', 'bendSpeed',
    'dash', 'rpmFill', 'gearValue', 'speedValue', 'boostFill', 'leanValue', 'radioValue', 'radioTag', 'message', 'countdown',
    'soundButton', 'touchControls', 'loadingOverlay', 'loadingText', 'loadingFill', 'menuOverlay', 'difficultyOptions',
    'difficultyBlurb', 'bestScore', 'qualitySelect', 'volumeSlider', 'volumeValue', 'autoThrottleToggle', 'shakeToggle',
    'pauseOverlay', 'pauseText', 'pauseSplits', 'resultOverlay', 'resultTag', 'resultTitle', 'resultText', 'resultSplits',
    'resultStats', 'errorOverlay', 'errorText'
];

const points = n => Math.floor(n).toLocaleString('pt-BR');

export class Hud {
    constructor() {
        this.el = Object.fromEntries(IDS.map(id => [id, $(id)]));
        this.last = {};
        for (let i = 0; i < MAX_TAPES; i++) this.el.tapeRow.append(document.createElement('i'));
    }

    set state(name) { document.body.dataset.state = name; }

    loading(fraction, text) {
        if (text) this.el.loadingText.textContent = text;
        this.el.loadingFill.style.transform = `scaleX(${fraction})`;
    }

    error(text) {
        if (text) this.el.errorText.textContent = text;
        this.el.errorOverlay.hidden = false;
        this.el.loadingOverlay.hidden = true;
    }

    /** Mostra só a tela pedida: menu, pausa, resultado ou nenhuma. */
    show(screen) {
        this.el.menuOverlay.hidden = screen !== 'menu';
        this.el.pauseOverlay.hidden = screen !== 'pausa';
        this.el.resultOverlay.hidden = screen !== 'resultado';
        this.el.hud.hidden = screen === 'menu' || screen === 'resultado';
    }

    touch(on) {
        this.el.touchControls.hidden = !on;
        this.el.hud.classList.toggle('is-touch', on);
    }

    muted(on) {
        const b = this.el.soundButton;
        b.setAttribute('aria-pressed', String(!on));
        b.setAttribute('aria-label', on ? 'Ligar o som' : 'Desligar o som');
    }

    message(text, ms = 1300, tone = '') {
        const m = this.el.message;
        m.textContent = text;
        m.dataset.tone = tone;
        m.dataset.show = 'false';
        void m.offsetWidth;
        m.dataset.show = 'true';
        clearTimeout(this.messageTimer);
        this.messageTimer = setTimeout(() => { m.dataset.show = 'false'; }, ms);
    }

    count(n) {
        const c = this.el.countdown;
        clearTimeout(this.countTimer);
        c.hidden = n === null;
        if (n === null) return;
        c.textContent = n || 'Vai!';
        c.classList.remove('is-pulse');
        void c.offsetWidth;
        c.classList.add('is-pulse');
        if (!n) this.countTimer = setTimeout(() => { c.hidden = true; }, 650);
    }

    put(key, value, write) {
        if (this.last[key] === value) return;
        this.last[key] = value;
        write(value);
    }

    begin(course) {
        this.last = {};
        clearTimeout(this.messageTimer);
        this.el.message.dataset.show = 'false';
        this.el.routeTrack.replaceChildren(...course.sectors.map(k => {
            const i = document.createElement('i');
            i.style.flexGrow = k.end - k.start;
            return i;
        }));
    }

    update(run, station, bend) {
        const { el } = this, { bike } = run;
        const low = run.clock < 10 && run.phase !== 'fim';
        this.put('clock', low ? run.clock.toFixed(1).replace('.', ',') : formatTime(Math.ceil(run.clock)), v => { el.clockValue.textContent = v; });
        this.put('low', low, v => el.clock.classList.toggle('is-low', v));
        this.put('sector', run.course.sectors[Math.min(2, run.sector)].name, v => { el.sectorName.textContent = v; });
        this.put('route', Math.round(run.distance / run.course.goal * 500) / 5, v => { el.routeBike.style.left = `${v}%`; });
        this.put('tapes', run.tapes, v => {
            [...el.tapeRow.children].forEach((t, i) => t.classList.toggle('is-on', i < v));
            el.tapeRow.setAttribute('aria-label', v === 1 ? '1 fita' : `${v} fitas`);
        });
        this.put('score', Math.floor(run.score / 10) * 10, v => { el.scoreValue.textContent = points(v); });
        this.put('against', run.against, v => el.scoreValue.classList.toggle('is-double', v));
        this.put('speed', Math.round(run.speedKmh()), v => { el.speedValue.textContent = v; });
        this.put('gear', bike.gear, v => { el.gearValue.textContent = v; });
        this.put('rpm', Math.round(Math.min(1, bike.rpm / bike.bike.limiter) * 60) / 60, v => { el.rpmFill.style.clipPath = `inset(0 ${(100 - v * 100).toFixed(1)}% 0 0)`; });
        this.put('shift', bike.rpm > bike.bike.redline * 0.96, v => el.dash.classList.toggle('is-shift', v));
        this.put('nitro', Math.round(bike.nitro * 50) / 50, v => { el.boostFill.style.transform = `scaleX(${v})`; });
        this.put('nitroOn', bike.nitroOn, v => el.dash.classList.toggle('is-nitro', v));
        this.put('lean', Math.round(Math.abs(bike.lean) * 57.3), v => { el.leanValue.textContent = `${v}°`; });
        this.put('radio', station.name, () => {
            el.radioValue.textContent = station.name;
            el.radioTag.textContent = station.tagline;
        });
        this.put('bend', bend ? `${bend.dir}|${Math.round(bend.speed * 0.36) * 10}|${bend.hot}` : '', v => {
            el.bend.hidden = !v;
            if (!v) return;
            const [dir, speed, hot] = v.split('|');
            el.bend.dataset.dir = dir;
            el.bend.classList.toggle('is-hot', hot === 'true');
            el.bendSpeed.textContent = speed;
        });
    }

    splits(root, run) {
        root.replaceChildren(...run.course.sectors.map((k, i) => {
            const d = document.createElement('div');
            d.dataset.done = String(run.splits[i] !== undefined);
            const name = document.createElement('span'), time = document.createElement('b');
            name.textContent = k.name;
            time.textContent = run.splits[i] === undefined ? (i === run.sector ? formatTime(run.time - run.splitAt, true) : '·') : formatTime(run.splits[i], true);
            d.append(name, time);
            return d;
        }));
    }

    pause(run) {
        const left = run.course.goal - run.distance;
        this.el.pauseText.textContent = `Faltam ${formatKm(left)} e ${formatTime(run.clock)} no relógio.`;
        this.splits(this.el.pauseSplits, run);
    }

    result(run, diff, record) {
        const { el } = this, won = run.result === 'chegada';
        const card = {
            chegada: ['Chegada', 'Amanheceu', `Cidade cruzada em ${formatTime(run.time, true)}, com ${formatTime(run.clock)} de sobra.`],
            tempo: ['Fim da corrida', 'O tempo acabou', `Faltaram ${formatKm(run.course.goal - run.distance)}. Fita e passada por um triz enchem o nitro, que compra segundos.`],
            fitas: ['Fim da corrida', 'Acabaram as fitas', `Faltaram ${formatKm(run.course.goal - run.distance)}. Freie reto antes de desviar: inclinada, a moto quase não freia.`]
        }[run.result];
        el.resultOverlay.classList.toggle('is-won', won);
        el.resultTag.textContent = record ? `Novo recorde · ${diff.label}` : `${card[0]} · ${diff.label}`;
        el.resultTitle.textContent = card[1];
        el.resultText.textContent = card[2];
        this.splits(el.resultSplits, run);
        const rows = [
            ['Pontos', points(run.score)], ['Velocidade máxima', `${Math.round(run.topSpeed * 3.6)} km/h`],
            ['Por um triz', run.bestChain > 1 ? `${run.nearMisses} (sequência de ${run.bestChain})` : String(run.nearMisses)],
            ['Contramão', formatKm(run.contra)], ['Inclinação máxima', `${Math.round(run.maxLean * 57.3)}°`], ['Batidas', String(run.crashes)]
        ];
        el.resultStats.replaceChildren(...rows.map(([k, v]) => {
            const d = document.createElement('div'), t = document.createElement('dt'), b = document.createElement('dd');
            t.textContent = k;
            b.textContent = v;
            d.append(t, b);
            return d;
        }));
    }

    record(diff, rec) {
        this.el.bestScore.parentElement.hidden = !rec?.dist;
        this.el.bestScore.textContent = rec?.time ? `${formatTime(rec.time, true)}, ${points(rec.score || 0)} pontos`
            : rec?.dist ? `${formatKm(rec.dist)}, ${points(rec.score || 0)} pontos` : '';
    }

    difficulties(current, pick) {
        const { el } = this, all = Object.values(DIFFICULTY);
        const buttons = all.map(d => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'chip';
            b.textContent = d.label;
            b.setAttribute('role', 'radio');
            b.addEventListener('click', () => { choose(d); pick(d.id); });
            b.addEventListener('keydown', e => {
                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
                if (!step) return;
                e.preventDefault();
                e.stopPropagation();
                const next = buttons[(all.indexOf(d) + step + all.length) % all.length];
                next.click();
                next.focus();
            });
            return b;
        });
        const choose = d => {
            buttons.forEach((b, i) => {
                b.setAttribute('aria-checked', String(all[i] === d));
                b.tabIndex = all[i] === d ? 0 : -1;
            });
            el.difficultyBlurb.textContent = d.blurb;
        };
        el.difficultyOptions.replaceChildren(...buttons);
        choose(DIFFICULTY[current]);
    }

    settings(values, change) {
        const { el } = this;
        el.qualitySelect.value = values.quality;
        el.volumeSlider.value = el.volumeValue.textContent = values.volume;
        el.autoThrottleToggle.checked = values.autoThrottle;
        el.shakeToggle.checked = values.shake;
        el.qualitySelect.addEventListener('change', () => change('quality', el.qualitySelect.value));
        el.volumeSlider.addEventListener('input', () => {
            el.volumeValue.textContent = el.volumeSlider.value;
            change('volume', Number(el.volumeSlider.value));
        });
        el.autoThrottleToggle.addEventListener('change', () => change('autoThrottle', el.autoThrottleToggle.checked));
        el.shakeToggle.addEventListener('change', () => change('shake', el.shakeToggle.checked));
    }
}
