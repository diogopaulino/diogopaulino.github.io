/**
 * Menu principal, overlay de controles, opções de modo, narração, qualidade e volume.
 * Modo e narração aparecem no menu e nas Configurações; os dois lugares andam juntos.
 */

import { QUALITY } from '../core/QualitySettings.js?v=50';
import { SETTINGS_KEY } from '../core/assets.js?v=60';
import { MODES } from '../core/Modes.js?v=60';

export class Menu {
    constructor(game) {
        this.game = game;
        this.root = document.getElementById('menuOverlay');
        this.controls = document.getElementById('controlsOverlay');
        this.settings = document.getElementById('settingsOverlay');
        this.loading = document.getElementById('loadingOverlay');

        const newGame = document.getElementById('btnNewGame');
        const warning = document.getElementById('newGameWarning');
        newGame.addEventListener('click', () => {
            if (!game.checkpoints.hasSave()) return game.startNewGame();
            warning.hidden = false;
            newGame.hidden = true;
            document.getElementById('btnKeepSave').focus();
        });
        document.getElementById('btnKeepSave').addEventListener('click', () => {
            warning.hidden = true;
            newGame.hidden = false;
            newGame.focus();
        });
        document.getElementById('btnReplaceSave').addEventListener('click', () => game.startNewGame());
        document.getElementById('btnContinue')?.addEventListener('click', () => game.continueGame());
        document.getElementById('btnControls')?.addEventListener('click', () => this.showControls(true));
        document.getElementById('btnSettings')?.addEventListener('click', () => this.showSettings(true));
        document.getElementById('btnCloseControls')?.addEventListener('click', () => {
            this.showControls(false);
            /* aberto pela pausa: volta para a pausa */
            if (game.paused) game.pauseMenu.show(true);
        });
        document.getElementById('btnCloseSettings')?.addEventListener('click', () => {
            this.showSettings(false);
            /* aberto pela pausa: volta para a pausa (antes o jogo ficava pausado sem menu) */
            if (game.paused) game.pauseMenu.show(true);
        });

        document.getElementById('btnPlayAgain')?.addEventListener('click', () => {
            document.getElementById('endOverlay').hidden = true;
            game.startNewGame();
        });
        document.getElementById('btnEndMenu')?.addEventListener('click', () => {
            document.getElementById('endOverlay').hidden = true;
            game.quitToMenu();
        });

        // Configurações
        const qSel = document.getElementById('qualitySelect');
        if (qSel) {
            qSel.value = game.quality.id;
            qSel.addEventListener('change', (e) => {
                const q = QUALITY[e.target.value];
                if (q) {
                    game.setQuality(q);
                    this._saveSettings();
                }
            });
        }

        const volSlider = document.getElementById('volumeSlider');
        const volVal = document.getElementById('volumeValue');
        if (volSlider) {
            if (game._volume != null) {
                volSlider.value = game._volume;
                if (volVal) volVal.textContent = game._volume;
                game.audio.setBusVolume('master', game._volume / 100);
                game.narrator.volume = game._volume / 100;
            }
            volSlider.addEventListener('input', (e) => {
                const v = parseInt(e.target.value, 10) / 100;
                game.audio.setBusVolume('master', v);
                game.narrator.volume = v;
                if (volVal) volVal.textContent = e.target.value;
                this._saveSettings();
            });
        }

        for (const btn of document.querySelectorAll('[data-set-mode]')) {
            btn.addEventListener('click', () => {
                game.setMode(MODES[btn.dataset.setMode]);
                this.syncMode();
                this._saveSettings();
            });
        }
        for (const btn of document.querySelectorAll('[data-voice]')) {
            btn.addEventListener('click', () => {
                game.narrator.setEnabled(!game.narrator.enabled);
                this.syncVoice();
                if (game.narrator.enabled) game.narrator.say(null, 'Oi! Eu leio a história para você.');
                this._saveSettings();
            });
        }
        game.narrator.onVoices = () => this.syncVoice();

        this.syncMode();
        this.syncVoice();
        this.syncContinue();
    }

    syncMode() {
        for (const btn of document.querySelectorAll('[data-set-mode]')) {
            btn.setAttribute('aria-pressed', String(btn.dataset.setMode === this.game.mode.id));
        }
    }

    /** Sem voz em português no aparelho o botão some. */
    syncVoice() {
        const { available, enabled } = this.game.narrator;
        for (const btn of document.querySelectorAll('[data-voice]')) {
            btn.hidden = !available;
            btn.setAttribute('aria-pressed', String(enabled));
            btn.querySelector('span').textContent = enabled ? 'Voz ligada' : 'Voz desligada';
        }
    }

    _saveSettings() {
        try {
            const data = {
                quality: this.game.quality.id,
                mode: this.game.mode.id,
                voice: this.game.narrator.enabled,
                coached: this.game.coach?.done || false,
                volume: document.getElementById('volumeSlider')?.value || 75
            };
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
        } catch { /* ignore */ }
    }

    syncContinue() {
        const btn = document.getElementById('btnContinue');
        const save = this.game.checkpoints.load();
        document.getElementById('btnNewGame').hidden = false;
        document.getElementById('newGameWarning').hidden = true;
        btn.disabled = !save?.checkpoint;
        const fresh = document.getElementById('btnNewGame');
        fresh.textContent = save?.checkpoint ? 'Novo jogo' : 'Jogar';
        fresh.classList.toggle('primary-button', !save?.checkpoint);
        fresh.classList.toggle('primary-button--big', !save?.checkpoint);
        fresh.classList.toggle('ghost-button', Boolean(save?.checkpoint));
        btn.textContent = save?.checkpoint ? 'Continuar · ' + this.game.checkpoints.label(save.checkpoint) : 'Continuar';
    }

    setProgress(p) {
        this.game.hud?.setLoading(p);
    }

    show() {
        if (this.loading) this.loading.hidden = true;
        if (this.root) this.root.hidden = false;
        this.syncContinue();
    }

    hide() {
        if (this.root) this.root.hidden = true;
        if (this.loading) this.loading.hidden = true;
    }

    showControls(v) {
        if (this.controls) this.controls.hidden = !v;
    }

    showSettings(v) {
        if (this.settings) this.settings.hidden = !v;
    }
}
