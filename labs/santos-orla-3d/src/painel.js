/**
 * Painel do jogo: vida, dinheiro, estrelas, velocímetro, nome do lugar, legendas, objetivo, ajuda,
 * escolhas e os letreiros de missão. Só escreve no DOM quando o valor muda.
 *
 * Legenda fica 1,4 s + 52 ms por letra na tela (até 7 s). O objetivo volta quando ela sai.
 * No texto do objetivo, `*assim*` vira destaque amarelo.
 */
const $ = (id) => document.getElementById(id);
const real = (n) => `R$ ${Math.max(0, Math.round(n)).toLocaleString('pt-BR')}`;

import { setIcon } from './botoes.js';

export class Panel {
    constructor() {
        const ids = ['gameHud', 'healthBar', 'cash', 'cashDelta', 'stars', 'dash', 'dashSpeed', 'dashGear', 'dashDamage', 'zoneName', 'zoneMeta', 'zone', 'subtitle', 'goal', 'help', 'choice', 'splash', 'splashTitle', 'splashNote', 'timer', 'radioName', 'fade', 'weapon', 'weaponName', 'weaponAmmo', 'sight', 'mark', 'lock', 'card', 'cardTitle', 'cardText'];
        this.el = Object.fromEntries(ids.map((id) => [id, $(id)]));
        this.last = {};
        this.queue = [];
        this.el.stars.innerHTML = '<i></i>'.repeat(5);
        this.stars = [...this.el.stars.children];
    }

    text(id, value) {
        if (this.last[id] === value) return;
        this.last[id] = value;
        this.el[id].textContent = value;
    }

    toggle(id, show) {
        if (this.last[`${id}?`] === show) return;
        this.last[`${id}?`] = show;
        this.el[id].hidden = !show;
    }

    health(v) {
        const p = Math.round(v);
        if (this.last.hp === p) return;
        this.last.hp = p;
        this.el.healthBar.style.setProperty('--p', p / 100);
        this.el.healthBar.classList.toggle('is-low', p < 30);
        this.el.healthBar.setAttribute('aria-valuenow', p);
    }

    cash(total, delta = 0, why = '') {
        this.text('cash', real(total));
        if (!delta) return;
        const el = this.el.cashDelta;
        el.textContent = `${delta > 0 ? '+' : '−'}${real(Math.abs(delta))}${why && ` · ${why}`}`;
        el.className = `cash-delta ${delta > 0 ? 'is-plus' : 'is-minus'}`;
        el.hidden = false;
        clearTimeout(this.cashT);
        this.cashT = setTimeout(() => { el.hidden = true; }, 2600);
    }

    weapon({ id, name, clip }, ammo) {
        this.el.weapon.dataset.gun = id;
        this.text('weaponName', name);
        this.text('weaponAmmo', clip ? `${ammo.clip} / ${ammo.spare}` : '');
        const fire = document.getElementById('fireButton');
        setIcon(fire, clip ? 'aim' : 'fist');
        fire.setAttribute('aria-label', clip ? 'Atirar' : 'Socar');
        document.documentElement.classList.toggle('is-armed', !!clip);
        this.el.weapon.classList.toggle('is-empty', !!clip && !ammo.clip && !ammo.spare);
    }

    sight(on, { id }) {
        this.toggle('sight', on);
        if (on && this.last.gun !== id) this.el.sight.dataset.gun = this.last.gun = id;
    }

    /** Confirmação de acerto no centro da tela. */
    mark(strong) {
        const { mark } = this.el;
        mark.hidden = true;
        void mark.offsetWidth;
        mark.classList.toggle('is-strong', strong);
        mark.hidden = false;
        clearTimeout(this.markT);
        this.markT = setTimeout(() => { mark.hidden = true; }, 180);
    }

    /** Marca sobre o alvo travado; `hp` 0 a 1 vai do vermelho ao verde. */
    lock(p, hp = 1) {
        this.toggle('lock', !!p);
        if (!p) return;
        const size = Math.max(18, Math.min(64, 420 / p.d));
        this.el.lock.style.cssText = `transform:translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px);--s:${size.toFixed(0)}px;--hp:${Math.round(hp * 120)}`;
    }

    /** Cartão de curiosidade. */
    card(title, text, ms = 9000) {
        this.el.cardTitle.textContent = title;
        this.el.cardText.textContent = text;
        this.el.card.hidden = false;
        clearTimeout(this.cardT);
        this.cardT = setTimeout(() => { this.el.card.hidden = true; }, ms);
    }

    wanted(level, hidden) {
        const state = `${level}${hidden}`;
        if (this.last.stars === state) return;
        this.last.stars = state;
        this.el.stars.hidden = !level;
        this.el.stars.classList.toggle('is-hidden', hidden);
        this.el.stars.setAttribute('aria-label', `Nível de procurado: ${level} de 5`);
        this.stars.forEach((s, i) => s.classList.toggle('is-on', i >= 5 - level));
    }

    dash(car) {
        this.toggle('dash', !!car);
        if (!car) return;
        const { v } = car;
        this.text('dashSpeed', String(Math.round(v.speed * 3.6)));
        this.text('dashGear', v.reversing && v.u < -0.3 ? 'R' : v.speed < 0.3 ? 'N' : String(v.gear));
        const d = Math.round((1 - v.damage) * 20) / 20;
        if (this.last.dmg !== d) {
            this.last.dmg = d;
            this.el.dashDamage.style.setProperty('--p', d);
        }
    }

    /** Nome do lugar ou do carro no canto; some sozinho. */
    zone(name, meta, ms = 4200) {
        this.el.zoneName.textContent = name;
        this.el.zoneMeta.textContent = meta || '';
        const { zone } = this.el;
        zone.hidden = false;
        zone.classList.remove('is-out');
        clearTimeout(this.zoneT);
        this.zoneT = setTimeout(() => zone.classList.add('is-out'), ms);
    }

    radio(name) {
        this.el.radioName.textContent = `♪ ${name}`;
        this.el.radioName.hidden = false;
        clearTimeout(this.radioT);
        this.radioT = setTimeout(() => { this.el.radioName.hidden = true; }, 3000);
    }

    /** Fala na legenda; entra na fila. */
    say(who, text) {
        this.queue.push({ who, text, left: Math.min(7, 1.4 + text.length * 0.052) });
    }

    get speaking() { return this.queue.length > 0; }
    /** Passa para a próxima fala. */
    skip() {
        this.queue.shift();
        this.shown = null;
    }

    hush() {
        this.queue.length = 0;
        this.shown = null;
        this.toggle('subtitle', false);
    }

    goal(text) {
        if (this.goalText === text) return;
        this.goalText = text;
        const el = this.el.goal;
        el.replaceChildren(...(text || '').split('*').map((part, i) => {
            if (!(i % 2)) return document.createTextNode(part);
            const b = document.createElement('b');
            b.textContent = part;
            return b;
        }));
    }

    help(text, ms = 7000) {
        const { help } = this.el;
        clearTimeout(this.helpT);
        help.hidden = !text;
        if (!text) return;
        help.replaceChildren(...text.split('|').map((part, i) => {
            if (!(i % 2)) return document.createTextNode(part);
            const k = document.createElement('kbd');
            k.textContent = part;
            return k;
        }));
        this.helpT = setTimeout(() => { help.hidden = true; }, ms);
    }

    /** Letreiro grande. `tone`: 'won', 'lost' ou 'plain'. */
    splash(title, note, tone = 'won', ms = 4600) {
        const { splash } = this.el;
        this.el.splashTitle.textContent = title;
        this.el.splashNote.textContent = note || '';
        splash.dataset.tone = tone;
        splash.hidden = true;
        void splash.offsetWidth;
        splash.hidden = false;
        clearTimeout(this.splashT);
        this.splashT = setTimeout(() => { splash.hidden = true; }, ms);
    }

    timer(text, urgent) {
        this.toggle('timer', !!text);
        if (!text) return;
        this.text('timer', text);
        this.el.timer.classList.toggle('is-urgent', urgent);
    }

    choose(question, options, done) {
        const { choice } = this.el;
        const h = document.createElement('p');
        h.textContent = question;
        choice.replaceChildren(h, ...options.map((label, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            const k = document.createElement('kbd');
            k.textContent = String(i + 1);
            b.append(k, label);
            b.addEventListener('click', () => this.pick(i));
            return b;
        }));
        choice.hidden = false;
        this.onPick = done;
        choice.querySelector('button').focus({ preventScroll: true });
    }

    get choosing() { return !this.el.choice.hidden; }
    pick(i) {
        if (!this.choosing || i >= this.el.choice.querySelectorAll('button').length) return;
        this.el.choice.hidden = true;
        this.onPick?.(i);
        this.onPick = null;
    }

    letterbox(on) { this.el.gameHud.classList.toggle('is-scene', on); }

    clear() {
        this.hush();
        this.goal('');
        this.help('');
        this.timer('');
        this.letterbox(false);
        this.el.choice.hidden = true;
        this.onPick = null;
    }

    update(dt) {
        const now = this.queue[0];
        if (now) {
            if (this.shown !== now) {
                this.shown = now;
                const b = document.createElement('b');
                b.textContent = now.who ? `${now.who}: ` : '';
                this.el.subtitle.replaceChildren(b, now.text);
            }
            now.left -= dt;
            if (now.left <= 0) this.skip();
        }
        this.toggle('subtitle', !!this.queue[0]);
        this.toggle('goal', !this.queue[0] && !!this.goalText);
    }
}
