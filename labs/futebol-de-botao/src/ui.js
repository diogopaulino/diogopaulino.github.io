/** Placar, narração e dicas durante o jogo. Só escreve no HTML; quem decide é `Game`. */
import { MAX_TOUCHES } from './match.js?v=1';
import { TRIES } from './drills.js?v=1';
import { badgeCanvas } from './teams.js?v=1';

const $ = id => document.getElementById(id);
const pick = list => list[Math.floor(Math.random() * list.length)];

export const time = s => {
    const t = Math.ceil(s);
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Narração de radinho. {t} é o time do lance, {o} o outro. */
const LINES = {
    lateral: ['Saiu pela lateral. Bola para {t}.', 'Foi longa demais. Lateral de {t}.'],
    escanteio: ['Escanteio para {t}!', 'Vai para a cobrança de canto o {t}.'],
    meta: ['Tiro de meta para {t}.'],
    goleiro: ['O goleiro de {t} ficou com ela.', 'Bola na mão do goleiro. Sai {t}.'],
    indireto: ['Tiro livre para {t}.'],
    penalti: ['Pênalti para {t}!'],
    'a-gol': ['{t} pediu a gol! Goleiro, se ajeita.'],
    'pode-chutar': ['Goleiro posto. Pode bater!'],
    furada: ['Furou! A bola é de {o}.', 'Passou no vazio. Vai jogar {o}.'],
    prensa: ['Bateu no companheiro antes da bola. Vira para {o}.'],
    defesa: ['Pegou o goleiro!', 'Defendeu a caixa de fósforo!'],
    trave: ['Na trave!', 'Carimbou a trave!'],
    'pra-fora': ['Para fora!', 'Tirou tinta e foi embora.'],
    encosto: ['Encostou no adversário: só mais 3 toques.'],
    estouro: ['Acabaram os 12 toques. Bola de {o}.'],
    'sem-anuncio': ['Entrou, mas ninguém pediu a gol. Não vale!'],
    'troca-botao': ['Três toques seguidos. Troque de botão.'],
    cera: ['Demorou demais. A bola virou.']
};

export class Ui {
    constructor(sound, settings) {
        this.sound = sound;
        this.settings = settings;
        this.el = Object.fromEntries(['hud', 'board', 'sideA', 'sideB', 'clockValue', 'halfValue', 'touches', 'message', 'shout', 'tip', 'controls', 'flatButton', 'chipButton', 'shootButton', 'keeperButton', 'keeperFill', 'bars'].map(k => [k, $(k)]));
        this.teaching = false;
        this.onFinish = this.onHalf = () => {};
        this.last = {};
        this.silent = 0;
    }

    begin(game) {
        const { el } = this, [a, b] = game.conf.teams;
        el.hud.hidden = false;
        document.body.dataset.state = 'play';
        [[el.sideA, a], [el.sideB, b]].forEach(([s, t]) => {
            s.querySelector('.crest').replaceChildren(badgeCanvas(t));
            s.querySelector('.short').textContent = t.short;
        });
        el.sideB.hidden = game.drill;
        el.board.classList.toggle('is-solo', game.drill);
        const total = game.drill ? TRIES : MAX_TOUCHES;
        el.touches.replaceChildren(...Array.from({ length: total }, () => document.createElement('i')));
        this.total = total;
        this.last = {};
        this.keeper(false, game);
        this.say('');
        this.shown = -1;
    }

    leave() {
        this.el.hud.hidden = true;
        this.tip('');
        this.say('');
        this.replay(false);
    }

    set(key, value, apply) {
        if (this.last[key] === value) return;
        this.last[key] = value;
        apply(value);
    }

    name(game, team) {
        return game.conf.teams[team].name;
    }

    sync(game) {
        const { el } = this, m = game.match, yours = m.phase === 'ready' && game.human[m.turn];
        this.set('ga', m.score[0], v => { el.sideA.querySelector('.goals').textContent = v; });
        this.set('gb', m.score[1], v => { el.sideB.querySelector('.goals').textContent = v; });
        this.set('turn', m.turn, t => {
            el.sideA.classList.toggle('is-turn', t === 0 && !game.drill);
            el.sideB.classList.toggle('is-turn', t === 1);
        });
        this.set('left', m.left, n => {
            [...el.touches.children].forEach((d, i) => d.classList.toggle('is-on', i < n));
            el.touches.classList.toggle('is-short', n <= 3 && !game.drill);
            el.touches.setAttribute('aria-label', game.drill ? `${n} tentativas` : `${n} toques restantes`);
        });
        this.set('chip', game.chip, c => {
            el.flatButton.setAttribute('aria-checked', String(!c));
            el.chipButton.setAttribute('aria-checked', String(c));
        });
        this.set('off', !yours, v => el.controls.classList.toggle('is-off', v));
        this.set('shoot', yours && !m.shot && m.canShoot(), v => { el.shootButton.hidden = !v; });
        this.clock(game);
        this.teach(game);
    }

    clock(game) {
        const { el } = this, m = game.match;
        if (game.drill) {
            this.set('clock', game.conf.drill.name, v => { el.clockValue.textContent = v; });
            this.set('half', 'desafio', v => { el.halfValue.textContent = v; });
            return;
        }
        this.set('clock', time(m.clock), v => { el.clockValue.textContent = v; });
        this.set('half', m.half, v => { el.halfValue.textContent = `${v}º tempo`; });
        this.sound.mood(Math.min(1, (m.shot ? 0.9 : 0.15) + (m.clock < 30 ? 0.3 : 0) + Math.max(0, m.w.b.x * (m.turn ? -1 : 1)) / 2600));
    }

    say(text, tone = '', ms = 2600) {
        const { message } = this.el;
        clearTimeout(this.timer);
        if (!text) {
            message.dataset.show = 'false';
            return;
        }
        message.textContent = text;
        message.dataset.tone = tone;
        message.dataset.show = 'true';
        this.timer = setTimeout(() => { message.dataset.show = 'false'; }, ms);
    }

    news(n, game) {
        const { sound } = this, now = performance.now(), fill = s => s.replace('{t}', this.name(game, n.team)).replace('{o}', this.name(game, 1 - n.team));
        if (n.type === 'gol') {
            const t = this.name(game, n.by);
            this.say(n.own ? `Gol contra! Ponto de ${t}.` : game.drill ? 'Entrou!' : `Gol de ${t}! Camisa ${n.id % 10 + 2}.`, 'gol', 3600);
            const { shout } = this.el;
            shout.textContent = 'GOL!';
            shout.hidden = false;
            clearTimeout(this.shoutTimer);
            this.shoutTimer = setTimeout(() => { shout.hidden = true; }, 1150);
            this.silent = now + 1500;
            return;
        }
        if (n.type === 'apito') {
            sound.whistle();
            this.say(n.penalty ? `Falta na área! Pênalti para ${this.name(game, 1 - n.team)}.` : `Falta: bateu no botão antes da bola. Bola de ${this.name(game, 1 - n.team)}.`, 'falta', 3200);
            this.silent = now + 1400;
            return;
        }
        if (n.type === 'intervalo' || n.type === 'fim' || n.type === 'falta') return;
        if (n.type === 'saida') {
            sound.whistle();
            if (now > this.silent) this.say(`Sai jogando ${this.name(game, n.team)}.`);
            return;
        }
        if (['defesa', 'trave', 'pra-fora'].includes(n.type)) {
            sound.roar(false);
            this.silent = now + 1100;
        } else if (n.type === 'furada' || n.type === 'estouro' || n.type === 'sem-anuncio' || n.type === 'prensa') this.silent = now + 1100;
        else if (now < this.silent) return;
        this.say(fill(pick(LINES[n.type] ?? [''])), n.type === 'sem-anuncio' ? 'falta' : '');
    }

    keeper(on, game) {
        const { el } = this;
        el.keeperButton.hidden = !on;
        if (!on) return;
        const m = game.match, two = game.human[0] && game.human[1];
        this.say(two ? `${this.name(game, 1 - m.turn)}: arraste seu goleiro.` : 'Arraste seu goleiro para fechar o gol.', 'gol', 7000);
    }

    keeperClock(k) {
        this.el.keeperFill.style.transform = `scaleX(${1 - Math.max(0, k)})`;
    }

    replay(on) {
        this.el.bars.hidden = !on;
        document.body.toggleAttribute('data-replay', on);
    }

    tip(text) {
        const { tip } = this.el;
        tip.hidden = !text;
        if (tip.textContent !== text) tip.textContent = text;
    }

    /** Três dicas, uma de cada vez, só na hora em que servem. O relógio espera a primeira. */
    teach(game) {
        const s = this.settings, m = game.match, yours = m.phase === 'ready' && game.human[m.turn];
        this.teaching = false;
        if (game.drill) {
            this.tip(m.left === TRIES && m.phase === 'ready' ? game.conf.drill.text : '');
            return;
        }
        if (!yours) return this.tip('');
        const step = s.tutorial;
        if (step === 0) {
            this.teaching = true;
            this.tip('Arraste para trás em qualquer lugar da mesa e solte. A bola sai para o lado contrário.');
        } else if (step === 1) this.tip('Boa. Para escolher quem toca, toque no botão antes de puxar.');
        else if (step === 2 && m.canShoot() && !m.shot) this.tip('Dá para chutar. Peça “A gol!”, espere o goleiro e capriche.');
        else this.tip('');
        return undefined;
    }

    played(game) {
        const s = this.settings, m = game.match;
        if (game.drill || !game.human[m.turn]) return;
        if (s.tutorial < 2) s.tutorial++;
        else if (s.tutorial === 2 && m.shot) s.tutorial = 3;
        this.save?.();
    }

    half(game) {
        this.onHalf(game);
    }

    finish(game) {
        this.onFinish(game);
    }
}
