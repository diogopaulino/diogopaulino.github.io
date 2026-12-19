/**
 * HUD, menus e overlays — tudo que é DOM.
 */

import { CHAPTERS } from './config.js?v=22';
import { formatTime } from './utils.js?v=22';

const $ = (id) => document.getElementById(id);

export class Hud {
    constructor() {
        this.el = {
            hud: $('hud'),
            hearts: $('hearts'),
            chapterTag: $('chapterTag'),
            objective: $('objective'),
            prompt: $('prompt'),
            message: $('message'),
            stealth: $('stealthMeter'),
            stealthFill: $('stealthFill'),
            fuelFill: $('fuelFill'),
            fuelValue: $('fuelValue'),
            memories: $('memoriesValue'),
            time: $('timeValue'),
            fps: $('fpsCounter'),
            hitFlash: $('hitFlash'),
            vignette: $('vignette'),
            chapterCard: $('chapterCard'),
            chapterRoman: $('chapterRoman'),
            chapterTitle: $('chapterTitle'),
            chapterSub: $('chapterSub'),
            touch: $('touchControls'),
            btnInteract: $('btnInteract'),
            soundButton: $('soundButton'),
            pauseButton: $('pauseButton'),
            loading: $('loadingOverlay'),
            loadingFill: $('loadingFill'),
            loadingText: $('loadingText'),
            menu: $('menuOverlay'),
            pause: $('pauseOverlay'),
            dialogue: $('dialogueOverlay'),
            dialogueSpeaker: $('dialogueSpeaker'),
            dialogueText: $('dialogueText'),
            gameOver: $('gameOverOverlay'),
            victory: $('victoryOverlay'),
            error: $('errorOverlay'),
            errorText: $('errorText'),
            qualitySelect: $('qualitySelect'),
            volumeSlider: $('volumeSlider'),
            volumeValue: $('volumeValue'),
            chapterList: $('chapterList'),
            bestScore: $('bestScore'),
            defeatStats: $('defeatStats'),
            victoryStats: $('victoryStats')
        };
        this.messageTimer = 0;
        this.cardTimer = 0;
    }

    setState(state) {
        document.body.dataset.state = state;
    }

    setLoading(progress, text) {
        if (text) this.el.loadingText.textContent = text;
        this.el.loadingFill.style.width = `${Math.round(progress * 100)}%`;
    }

    /** Carregamento passou de 40 s: avisa e oferece recarregar (o card nunca fica mudo). */
    slowLoading() {
        if (this.el.loading.hidden) return;
        this.el.loadingText.textContent = 'A bruma está densa (conexão lenta). Ainda acendendo…';
        const btn = document.getElementById('reloadButton');
        if (btn) btn.hidden = false;
    }

    hideLoading() {
        this.el.loading.hidden = true;
    }

    showError(message) {
        if (message) this.el.errorText.textContent = message;
        this.el.error.hidden = false;
        this.el.loading.hidden = true;
    }

    showHud(v) {
        this.el.hud.hidden = !v;
    }

    setTouchVisible(v) {
        this.el.touch.hidden = !v;
        // o CSS tira som/pausa do canto dos pads também em tablet largo (não só por largura)
        document.body.dataset.touch = v ? 'true' : 'false';
    }

    setHearts(cur, max) {
        let html = '';
        for (let i = 0; i < max; i++) {
            html += `<i class="heart${i < cur ? ' is-on' : ''}"></i>`;
        }
        this.el.hearts.innerHTML = html;
    }

    setChapter(ch) {
        this.el.chapterTag.textContent = `${ch.roman} · ${ch.title}`;
        this.el.objective.textContent = ch.objective;
    }

    setObjective(text) {
        this.el.objective.textContent = text;
    }

    setPrompt(text) {
        if (this.promptText === text) return;
        this.promptText = text;
        /* O botão "usar" do toque acende junto com o balão: no celular não há
           tecla E para procurar. */
        if (this.el.btnInteract) this.el.btnInteract.dataset.ready = text ? 'true' : 'false';
        if (!text) {
            this.el.prompt.hidden = true;
            return;
        }
        this.el.prompt.hidden = false;
        this.el.prompt.innerHTML = `<kbd>${this.touch ? 'Toque' : 'E'}</kbd> ${text}`;
    }

    /** Toque: o aviso mostra "Toque" em vez da tecla E (o próprio aviso é o botão). */
    setTouch(v) {
        this.touch = Boolean(v);
        this.promptText = null;
    }

    say(text, seconds = 4) {
        this.el.message.textContent = text;
        this.el.message.dataset.show = 'true';
        this.messageTimer = seconds;
    }

    setStealth(alert) {
        // chamado a cada quadro: só toca no DOM quando o valor (em centésimos) muda
        const q = Math.round(Math.min(1, alert) * 100);
        if (q === this.lastAlert) return;
        this.lastAlert = q;
        const on = alert > 0.02;
        this.el.stealth.hidden = !on;
        this.el.stealthFill.style.transform = `scaleX(${Math.min(1, alert)})`;
        this.el.stealth.dataset.danger = alert > 0.55 ? 'true' : 'false';
        this.el.vignette.style.opacity = String(Math.min(0.62, alert * 0.7));
    }

    setFuel(n) {
        const p = Math.max(0, Math.min(100, n));
        this.el.fuelFill.style.transform = `scaleX(${p / 100})`;
        this.el.fuelValue.textContent = `${Math.round(p)}`;
        this.el.fuelFill.closest('.fuel').dataset.low = p < 22 ? 'true' : 'false';
    }

    setMemories(n, total) {
        this.el.memories.textContent = `${n}/${total}`;
    }

    setTime(s) {
        this.el.time.textContent = formatTime(s);
    }

    setFps(n) {
        this.el.fps.textContent = `${n} fps`;
    }

    setMuted(m) {
        this.el.soundButton.setAttribute('aria-pressed', m ? 'false' : 'true');
        this.el.soundButton.textContent = m ? '♪̸' : '♪';
    }

    flashHit() {
        this.el.hitFlash.classList.remove('is-on');
        void this.el.hitFlash.offsetWidth;
        this.el.hitFlash.classList.add('is-on');
    }

    showChapterCard(ch) {
        this.el.chapterRoman.textContent = ch.roman;
        this.el.chapterTitle.textContent = ch.title;
        this.el.chapterSub.textContent = ch.subtitle;
        this.el.chapterCard.hidden = false;
        this.el.chapterCard.classList.add('is-on');
        this.cardTimer = 3.6;
    }

    tick(dt) {
        if (this.messageTimer > 0) {
            this.messageTimer -= dt;
            if (this.messageTimer <= 0) this.el.message.dataset.show = 'false';
        }
        if (this.cardTimer > 0) {
            this.cardTimer -= dt;
            if (this.cardTimer <= 0) {
                this.el.chapterCard.classList.remove('is-on');
                this.el.chapterCard.hidden = true;
            }
        }
    }

    showMenu(show) {
        this.el.menu.hidden = !show;
    }

    showPause(show) {
        this.el.pause.hidden = !show;
    }

    showDialogue(speaker, text) {
        this.el.dialogue.hidden = false;
        this.el.dialogueSpeaker.textContent = speaker;
        this.el.dialogueText.textContent = text;
    }

    hideDialogue() {
        this.el.dialogue.hidden = true;
    }

    showDefeat(statsHtml) {
        this.el.defeatStats.innerHTML = statsHtml;
        this.el.gameOver.hidden = false;
    }

    hideDefeat() {
        this.el.gameOver.hidden = true;
    }

    showVictory(statsHtml) {
        this.el.victoryStats.innerHTML = statsHtml;
        this.el.victory.hidden = false;
    }

    hideVictory() {
        this.el.victory.hidden = true;
    }

    fillChapters(unlocked, currentId, onPick) {
        const list = this.el.chapterList;
        const chapter = CHAPTERS.find(ch => ch.id === currentId);
        const menu = list.closest('details');
        if (chapter) document.getElementById('chapterName').textContent = chapter.roman + ' · ' + chapter.title;
        this.el.chapterList.innerHTML = '';
        CHAPTERS.forEach((ch, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chapter-chip';
            btn.disabled = i > unlocked;
            btn.setAttribute('aria-label', `Capítulo ${i + 1} · ${ch.title}${btn.disabled ? ' · bloqueado' : ''}`);
            btn.setAttribute('aria-pressed', String(ch.id === currentId));
            if (btn.disabled) btn.title = 'Conclua o capítulo anterior para abrir';
            btn.dataset.active = ch.id === currentId ? 'true' : 'false';
            btn.innerHTML = `<b>${ch.roman}</b><span>${ch.title}</span>`;
            btn.addEventListener('click', () => {
                onPick(i);
                if (menu?.open) {
                    menu.open = false;
                    menu.querySelector('summary').focus({ preventScroll: true });
                }
            });
            this.el.chapterList.appendChild(btn);
        });
    }

    setBest(n) {
        this.el.bestScore.textContent = n ? String(n) : '—';
    }

    setVolumeLabel(v) {
        this.el.volumeValue.textContent = String(Math.round(v));
    }
}

export function statsBlock(rows) {
    return rows.map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('');
}
