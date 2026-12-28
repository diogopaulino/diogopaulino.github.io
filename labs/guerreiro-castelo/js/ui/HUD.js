/**
 * HUD cinematográfico: vida, objetivo, interação, diálogo, stealth, FPS (só com ?debug).
 * Vida em corações com meio-coração (defesa tira 0,35; flecha no convés 0,5): cada
 * coração mostra a fração que resta, arredondada a meio. Golpe recebido: flash vermelho
 * nas bordas da tela (desligado com prefers-reduced-motion, fica só o tremor reduzido).
 *
 * Botão de ação: um só, com o desenho e a palavra do que vai acontecer agora (Game.context).
 * No toque é o botão grande da direita; com mouse, o aviso no centro, que também é clicável.
 * `body[data-control]` diz à folha de estilo quais controles mostrar: walk, helm ou none.
 */

/** Rótulo da interação → [ícone, palavra curta]. */
const ACTIONS = {
    'Conversar': ['talk', 'Falar'],
    'Conversar com Camila': ['talk', 'Falar'],
    'Observar o horizonte': ['eye', 'Olhar'],
    'Verificar o leme': ['helm', 'Leme'],
    'Assumir o leme': ['helm', 'Leme'],
    'Interagir com Teco': ['monkey', 'Teco'],
    'Mandar Teco': ['monkey', 'Teco'],
    'Pedir ajuda a Teco': ['monkey', 'Teco'],
    'Pegar chaves': ['key', 'Pegar'],
    'Usar chave': ['key', 'Abrir'],
    'Abrir': ['door', 'Abrir'],
    'Portão (protegido)': ['door', 'Portão'],
    'Soltar amarra': ['rope', 'Soltar'],
    'Levantar a vela': ['sail', 'Vela'],
    'Não tocar no vaso': ['hand', 'Vaso']
};
const SWORD = ['sword', 'Espada'];
const PRAISE = ['Muito bem!', 'Isso aí!', 'Você conseguiu!', 'Boa!', 'Que coragem!'];

export class HUD {
    constructor(game) {
        this.game = game;
        this.el = {
            hud: document.getElementById('hud'),
            hearts: document.getElementById('hearts'),
            objective: document.getElementById('objective'),
            prompt: document.getElementById('prompt'),
            action: document.getElementById('btnAction'),
            stars: document.getElementById('starCount'),
            praise: document.getElementById('praise'),
            skip: document.getElementById('btnSkip'),
            marker: document.getElementById('objMarker'),
            dialogue: document.getElementById('dialogue'),
            speaker: document.getElementById('speaker'),
            line: document.getElementById('line'),
            stealth: document.getElementById('stealth'),
            stealthFill: document.getElementById('stealthFill'),
            toast: document.getElementById('toast'),
            chapter: document.getElementById('chapterCard'),
            chapterTitle: document.getElementById('chapterTitle'),
            chapterSub: document.getElementById('chapterSub'),
            fade: document.getElementById('fade'),
            loading: document.getElementById('loadingOverlay'),
            loadingFill: document.getElementById('loadingFill'),
            loadingPct: document.getElementById('loadingPct'),
            fps: document.getElementById('fpsCounter'),
            hurt: document.getElementById('hurtFlash')
        };
        this.debug = new URLSearchParams(location.search).has('debug');
        if (this.debug) document.body.dataset.debug = 'true';
        this._hearts = [];
        this._toastT = 0;
        this._chapterT = 0;
        this.isTouch = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
        this.lastHp = -1;
        this._context = '';
        this._stealth = '';
        this._control = '';
        this._praiseI = 0;

        /* Responde já no encostar: criança segura o dedo, e toque longo não gera click no celular.
           O click sem ponteiro (detail 0) é o do teclado. */
        const press = (el, fn) => {
            el?.addEventListener('pointerdown', fn);
            el?.addEventListener('click', (e) => e.detail === 0 && fn());
            /* a ação pode abrir uma tela embaixo do dedo: sem isto o clique do toque cairia num botão dela */
            el?.addEventListener('touchend', (e) => e.cancelable && e.preventDefault());
        };
        /* sem roubar o foco: Espaço continua sendo tecla de jogo */
        this.el.prompt?.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            game.input.action = true;
        });
        const guide = document.getElementById('btnObjective');
        press(guide, (e) => {
            e?.preventDefault();
            guide.blur();
            if (game.running && !game.paused && !game.cutscenes.blocking && !game.dialogue.blocking) game.guide.go();
        });
        press(this.el.skip, (e) => {
            e?.preventDefault();
            this.el.skip.blur();
            game.skipScene();
        });
    }

    show() {
        if (this.el.hud) this.el.hud.hidden = false;
        document.body.dataset.playing = 'true';
    }

    hide() {
        if (this.el.hud) this.el.hud.hidden = true;
        delete document.body.dataset.playing;
        delete document.body.dataset.control;
        this._control = '';
    }

    setLoading(p, text) {
        if (this.el.loadingFill) this.el.loadingFill.style.width = `${Math.round(p * 100)}%`;
        if (this.el.loadingPct) this.el.loadingPct.textContent = `${Math.round(p * 100)}%`;
        if (text) {
            const t = document.getElementById('loadingText');
            if (t) t.textContent = text;
        }
    }

    hideLoading() {
        if (this.el.loading) this.el.loading.hidden = true;
    }

    setHealth(hp, max = 5) {
        /* meio-coração: arredonda a vida para 0,5 */
        const shown = Math.round(hp * 2) / 2;
        if (this.lastHp === shown) return;
        const lost = this.lastHp > shown;
        this.lastHp = shown;
        const box = this.el.hearts;
        if (!box) return;
        while (this._hearts.length < max) {
            const s = document.createElement('span');
            s.className = 'heart';
            s.textContent = '❤\uFE0E';
            box.appendChild(s);
            this._hearts.push(s);
        }
        for (let i = 0; i < this._hearts.length; i++) {
            const frac = Math.max(0, Math.min(1, shown - i));
            const h = this._hearts[i];
            h.classList.toggle('is-empty', frac <= 0);
            h.classList.toggle('is-half', frac > 0 && frac < 1);
        }
        box.setAttribute('aria-label', `Vida: ${shown} de ${max}`);
        if (lost) {
            box.classList.remove('is-hurt');
            void box.offsetWidth;
            box.classList.add('is-hurt');
        }
    }

    /** Flash vermelho nas bordas ao levar um golpe. */
    flashHurt() {
        const el = this.el.hurt;
        if (!el) return;
        el.classList.remove('is-on');
        void el.offsetWidth;
        el.classList.add('is-on');
    }

    showObjective(text, urgent = false) {
        if (!this.el.objective) return;
        this.el.objective.textContent = text;
        this.el.objective.dataset.urgent = urgent ? 'true' : 'false';
        const parent = this.el.objective.parentElement;
        if (parent) {
            parent.classList.add('is-flash');
            setTimeout(() => parent.classList.remove('is-flash'), 2400);
        }
    }

    /** O que o botão de ação faz agora (Game.context). Só mexe na página quando muda. */
    setContext({ kind, item }) {
        const easy = this.game.mode.easy;
        const key = `${kind}:${item?.interactionLabel || ''}:${easy}`;
        if (key === this._context) return;
        this._context = key;
        const [icon, word] = kind === 'use' ? ACTIONS[item.interactionLabel] || ['hand', 'Usar'] : SWORD;
        const { action, prompt } = this.el;
        if (action) {
            action.dataset.kind = kind;
            action.querySelector('use').setAttribute('href', `#i-${icon}`);
            action.querySelector('span').textContent = word;
            action.setAttribute('aria-label', item?.interactionLabel || 'Golpe de espada');
        }
        if (!prompt) return;
        prompt.hidden = kind === 'idle' || (kind !== 'use' && !easy);
        prompt.querySelector('use').setAttribute('href', `#i-${icon}`);
        prompt.querySelector('span').textContent = kind === 'use' ? item.interactionLabel : 'Golpe de espada';
        prompt.querySelector('kbd').textContent = easy ? 'Espaço' : 'E';
    }

    /** Seta do leme que pisca: −1, 1 ou 0 (nenhuma). */
    helmHint(side) {
        if (side === this._helm) return;
        this._helm = side;
        for (const btn of document.querySelectorAll('[data-steer]')) btn.classList.toggle('is-hint', Number(btn.dataset.steer) === side);
    }

    setStars(n) {
        const el = this.el.stars;
        if (!el || el.textContent === String(n)) return;
        el.textContent = n;
        const box = el.parentElement;
        box.classList.remove('is-bump');
        void box.offsetWidth;
        box.classList.add('is-bump');
    }

    /** Elogio grande no meio da tela. */
    praise(text) {
        const el = this.el.praise;
        if (!el) return;
        el.textContent = text || PRAISE[this._praiseI++ % PRAISE.length];
        el.classList.remove('is-on');
        void el.offsetWidth;
        el.classList.add('is-on');
    }

    /** Criança parada: o marcador e o objetivo pulam e a voz repete o que fazer. */
    nudge() {
        for (const el of [this.el.marker, document.getElementById('btnObjective')]) {
            if (!el) continue;
            el.classList.remove('is-nudge');
            void el.offsetWidth;
            el.classList.add('is-nudge');
        }
        this.game.narrator.say(null, this.game.quests.current.text);
    }

    /** Dica curta conforme o modo e o aparelho. No Fácil só aparece se houver texto próprio. */
    hint({ easy, touch, desk }, seconds) {
        const text = this.game.mode.easy ? easy : this.isTouch ? touch : desk;
        if (text) this.showToast(text, seconds);
    }

    setDialogue(line) {
        if (!this.el.dialogue) return;
        if (!line) {
            this.el.dialogue.hidden = true;
            return;
        }
        this.el.dialogue.hidden = false;
        if (this.el.speaker) this.el.speaker.textContent = line.speaker;
        if (this.el.line) this.el.line.textContent = line.text;
    }

    showStealth(on, amount = 0) {
        if (!this.el.stealth) return;
        /* no Fácil a barra só aparece quando alguém desconfia */
        if (this.game.mode.easy && amount < 0.12) on = false;
        const key = `${on}:${Math.round(amount * 100)}`;
        if (key === this._stealth) return;
        this._stealth = key;
        this.el.stealth.hidden = !on;
        if (this.el.stealthFill) this.el.stealthFill.style.width = `${Math.round(amount * 100)}%`;
        this.el.stealth.dataset.danger = amount > 0.65 ? 'true' : 'false';
    }

    showToast(text, seconds = 3.2) {
        if (!this.el.toast) return;
        /* O cartão de capítulo ocupa o centro: o aviso espera ele sumir (antes os dois
           textos se sobrepunham na chegada de cada fase). */
        if (this._chapterT > 0) {
            this._pendingToast = [text, seconds];
            return;
        }
        this.el.toast.hidden = false;
        this.el.toast.textContent = text;
        this._toastT = seconds;
    }

    showChapter(title, sub) {
        if (!this.el.chapter) return;
        if (this._toastT > 0 && this.el.toast && !this.el.toast.hidden) {
            this._pendingToast = [this.el.toast.textContent, Math.max(2.5, this._toastT)];
            this._toastT = 0;
            this.el.toast.hidden = true;
        }
        this.el.chapter.hidden = false;
        if (this.el.chapterTitle) this.el.chapterTitle.textContent = title;
        if (this.el.chapterSub) this.el.chapterSub.textContent = sub || '';
        this._chapterT = 3.8;
    }

    showLevelName(stageId) {
        const names = {
            home: ['A Sala da Lareira', 'onde toda história começa'],
            ship: ['O Mar Aberto', 'rumo ao outro lado do oceano'],
            island: ['A Ilha do Castelo', 'desembarque e reconhecimento'],
            interior: ['As Profundezas', 'sombras e grades de ferro'],
            escape: ['A Fuga', 'correndo pelas flechas'],
            shipEscape: ['Zarpando', 'mar adentro contra o vento'],
            ending: ['O Retorno', 'uma promessa cumprida']
        };
        if (names[stageId]) {
            this.showChapter(names[stageId][0], names[stageId][1]);
        }
    }

    flashStealth(text) {
        if (text) this.showToast(text);
    }

    setFps(n) {
        if (this.el.fps) this.el.fps.textContent = `${n} fps`;
    }

    update(dt) {
        if (this._toastT > 0) {
            this._toastT -= dt;
            if (this._toastT <= 0 && this.el.toast) this.el.toast.hidden = true;
        }
        if (this._chapterT > 0) {
            this._chapterT -= dt;
            if (this._chapterT <= 0 && this.el.chapter) {
                this.el.chapter.hidden = true;
                if (this._pendingToast) {
                    const [text, seconds] = this._pendingToast;
                    this._pendingToast = null;
                    this.showToast(text, seconds);
                }
            }
        }

        if (this.game && this.game.player) {
            this.setHealth(this.game.player.health, this.game.player.maxHealth);
        }

        const g = this.game;
        const scene = g.cutscenes.blocking || g.dialogue.blocking;
        const mode = g.player.controller.mode;
        const control = scene || mode === 'locked' ? 'none' : mode;
        if (control !== this._control) {
            this._control = control;
            document.body.dataset.control = control;
        }
        if (this.el.skip && this.el.skip.hidden === scene) this.el.skip.hidden = !scene;

        this._fpsT = (this._fpsT || 0) + dt;
        if (this.debug && this._fpsT > 0.5 && this.game.stage) {
            this._fpsT = 0;
            this.setFps(Math.round(this.game.stage.fps));
        }
    }
}
