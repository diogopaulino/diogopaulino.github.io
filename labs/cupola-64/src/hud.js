/**
 * HUD do platformer — vidas, estrelas, moedas, energia, placas e a escolha da estrela.
 */

import { formatTime } from './utils.js?v=13';
import { QUEST, PLAYER, STAR_META } from './config.js?v=16';

export class Hud {
    constructor() {
        this.el = {
            hud: document.getElementById('hud'),
            stars: document.getElementById('starValue'),
            coins: document.getElementById('coinValue'),
            reds: document.getElementById('redValue'),
            redTally: document.getElementById('redTally'),
            lives: document.getElementById('livesValue'),
            power: document.getElementById('power'),
            tip: document.getElementById('tip'),
            objective: document.getElementById('objective'),
            questTag: document.getElementById('questTag'),
            message: document.getElementById('message'),
            starGet: document.getElementById('starGet'),
            starGetTitle: document.getElementById('starGetTitle'),
            soundButton: document.getElementById('soundButton'),
            pauseButton: document.getElementById('pauseButton'),
            loading: document.getElementById('loadingOverlay'),
            loadingText: document.getElementById('loadingText'),
            loadingFill: document.getElementById('loadingFill'),
            menu: document.getElementById('menuOverlay'),
            pause: document.getElementById('pauseOverlay'),
            victory: document.getElementById('victoryOverlay'),
            over: document.getElementById('gameOverOverlay'),
            error: document.getElementById('errorOverlay'),
            errorText: document.getElementById('errorText'),
            qualitySelect: document.getElementById('qualitySelect'),
            cameraSelect: document.getElementById('cameraSelect'),
            starRow: document.getElementById('starRow'),
            starPick: document.getElementById('starPick'),
            startLabel: document.getElementById('startLabel'),
            resetButton: document.getElementById('resetButton'),
            volumeSlider: document.getElementById('volumeSlider'),
            volumeValue: document.getElementById('volumeValue'),
            bestScore: document.getElementById('bestScore'),
            victoryStats: document.getElementById('victoryStats'),
            overStats: document.getElementById('defeatStats'),
            touch: document.getElementById('touchControls'),
            guideArrow: document.getElementById('guideArrow'),
            guideDist: document.getElementById('guideDist')
        };
        this._msgTimer = 0;
        this._guide = { deg: NaN, dist: NaN, title: '', hint: '' };
    }

    /**
     * Bússola da próxima estrela. `deg` = ângulo na tela (0 = para a frente da câmera,
     * positivo = horário). `above`: o alvo está bem mais alto que Nico.
     * Só escreve no DOM quando muda (5° / 1 m / texto).
     */
    setGuide(deg, dist, title, hint, above) {
        const g = this._guide;
        const q = Math.round(deg / 5) * 5;
        if (q !== g.deg) {
            g.deg = q;
            // a seta ➤ aponta para a direita: −90° deixa 0° apontando para cima
            this.el.guideArrow.style.transform = `rotate(${q - 90}deg)`;
        }
        const m = Math.round(dist);
        const label = m >= 3 ? `${m} m` : above ? 'acima' : 'aqui!';
        if (label !== g.dist) {
            g.dist = label;
            this.el.guideDist.textContent = label;
        }
        if (title !== g.title) {
            g.title = title;
            this.el.questTag.textContent = title;
        }
        if (hint !== g.hint) {
            g.hint = hint;
            this.el.objective.textContent = hint;
        }
    }

    setStats({ stars, coins, reds, lives }) {
        // chamado a cada quadro: só toca no DOM quando algum número muda
        const key = stars * 1e6 + coins * 1e3 + reds * 10 + lives;
        if (key === this._statsKey) return;
        this._statsKey = key;
        this.el.stars.textContent = `${stars}/${QUEST.stars}`;
        this.el.coins.textContent = coins;
        this.el.reds.textContent = `${reds}/${QUEST.redCoins}`;
        this.el.redTally.hidden = !reds;
        this.el.lives.textContent = lives;
        // título e dica do painel vêm da bússola (setGuide); aqui só o caso "tudo pronto"
        if (stars >= QUEST.stars) {
            this.el.questTag.textContent = 'Cúpola completa';
            this.el.objective.textContent = 'O vitral brilha de novo.';
            this._guide.title = this._guide.hint = '';
        }
    }

    /** Medidor em fatias: aparece ao mudar e some 1,6 s depois de encher. */
    setPower(power) {
        if (power === this._power) return;
        this._power = power;
        const el = this.el.power;
        const full = power >= PLAYER.power;
        el.style.setProperty('--slices', power);
        el.dataset.level = power > 5 ? 'high' : power > 2 ? 'mid' : 'low';
        el.setAttribute('aria-label', `Energia: ${power} de ${PLAYER.power}`);
        el.firstElementChild.textContent = power;
        clearTimeout(this._powerTimer);
        if (full) this._powerTimer = setTimeout(() => { el.dataset.show = 'false'; }, 1600);
        else el.dataset.show = 'true';
    }

    /** Texto de placa (HTML do próprio jogo) ou null para guardar. */
    setTip(html) {
        this.el.tip.hidden = !html;
        if (html) this.el.tip.innerHTML = html;
    }

    /** Fileira das sete estrelas do menu: tocar escolhe a próxima missão. */
    showStars(got, chosen, onPick) {
        const next = STAR_META.find((s) => s.id === chosen && !got.includes(s.id)) || STAR_META.find((s) => !got.includes(s.id));
        this.el.starRow.replaceChildren(...STAR_META.map((s, i) => {
            const done = got.includes(s.id);
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = '★';
            button.disabled = done;
            button.className = done ? 'is-done' : '';
            button.setAttribute('aria-pressed', String(s === next));
            button.setAttribute('aria-label', `Estrela ${i + 1}: ${s.title}${done ? ' (encontrada)' : ''}`);
            button.addEventListener('click', () => onPick(s.id));
            return button;
        }));
        const title = document.createElement('b');
        title.textContent = next ? `Estrela ${STAR_META.indexOf(next) + 1}: ${next.title}` : 'Ilha completa';
        this.el.starPick.replaceChildren(title, ' ', next ? next.hint : 'As sete estrelas estão no vitral.');
        this.el.startLabel.textContent = !got.length ? 'Entrar na ilha'
            : next ? `Continuar com ${got.length} de ${QUEST.stars}` : 'Começar outra vez';
        this.el.resetButton.hidden = !got.length;
    }

    say(text, ms = 2600) {
        this.el.message.textContent = text;
        this.el.message.dataset.show = 'true';
        clearTimeout(this._msgTimer);
        this._msgTimer = setTimeout(() => {
            this.el.message.dataset.show = 'false';
        }, ms);
    }

    showStarGet(title) {
        this.el.message.dataset.show = 'false';
        this.el.starGetTitle.textContent = title;
        this.el.starGet.hidden = false;
        this.el.starGet.dataset.show = 'true';
        setTimeout(() => {
            this.el.starGet.dataset.show = 'false';
            setTimeout(() => {
                this.el.starGet.hidden = true;
            }, 400);
        }, 2200);
    }

    setLoading(t, label) {
        this.el.loadingFill.style.width = `${Math.round(t * 100)}%`;
        if (label) this.el.loadingText.textContent = label;
    }

    hideLoading() {
        this.el.loading.hidden = true;
    }

    showMenu() {
        this.el.menu.hidden = false;
        this.el.pause.hidden = true;
        this.el.victory.hidden = true;
        this.el.over.hidden = true;
        this.el.hud.hidden = true;
    }

    showPlay() {
        this.el.menu.hidden = true;
        this.el.pause.hidden = true;
        this.el.victory.hidden = true;
        this.el.over.hidden = true;
        this.el.hud.hidden = false;
    }

    showPause() {
        this.el.pause.hidden = false;
    }

    hidePause() {
        this.el.pause.hidden = true;
    }

    showVictory({ stars, coins, seconds }) {
        this.el.victory.hidden = false;
        this.el.victoryStats.innerHTML = `
            <div><dt>Estrelas</dt><dd>${stars}/${QUEST.stars}</dd></div>
            <div><dt>Moedas</dt><dd>${coins}</dd></div>
            <div><dt>Tempo</dt><dd>${formatTime(seconds)}</dd></div>
            <div><dt>Vitral</dt><dd>100%</dd></div>`;
    }

    showOver({ stars, coins, seconds }) {
        this.el.over.hidden = false;
        this.el.overStats.innerHTML = `
            <div><dt>Estrelas</dt><dd>${stars}/${QUEST.stars}</dd></div>
            <div><dt>Moedas</dt><dd>${coins}</dd></div>
            <div><dt>Tempo</dt><dd>${formatTime(seconds)}</dd></div>`;
    }

    setBest(score) {
        this.el.bestScore.textContent = score ?? '—';
    }

    setSound(on) {
        this.el.soundButton.setAttribute('aria-pressed', on ? 'true' : 'false');
        this.el.soundButton.textContent = on ? '♪' : '×';
    }

    setTouchVisible(on) {
        this.el.touch.hidden = !on;
    }

    fail(message) {
        this.el.errorText.textContent = message;
        this.el.error.hidden = false;
        this.el.loading.hidden = true;
    }
}
