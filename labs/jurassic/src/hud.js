/**
 * HUD, menus e overlays — tudo que é DOM.
 */

import { SPECIES, RADIO } from './config.js?v=23';
import { formatTime } from './utils.js?v=23';

const $ = (id) => document.getElementById(id);

// Pranchas do diário, desenhadas no mesmo quadro para distinguir cada perfil em tamanho reduzido.
const INK = {
    brachio: 'M1 42Q18 41 33 30Q46 20 60 25C70 25 67 1 81 1L89 3L90 7L79 7C73 13 81 29 68 37L68 47L72 51H62L60 37L46 38L43 47L47 51H36L36 36Q20 44 1 42Z',
    trex: 'M1 13Q21 28 40 20Q52 15 63 12Q78 -2 92 12L94 19L76 17L90 22L79 23L70 20L62 28L71 29L68 35L67 31L57 31L49 34L55 40L51 46L60 51H43L46 41L39 34L31 44L34 50L23 46L32 28Q16 28 1 13Z',
    raptor: 'M0 9L43 22Q67 24 70 13L78 8L95 14L78 15L68 25L79 26L78 33L76 29L68 30L61 34L55 42L63 47L57 51L48 43L51 36L41 31L27 42L33 47L20 44L39 25Q9 16 0 9Z',
    triceratops: 'M0 30L24 18Q43 9 62 19L57 3L69 7L75 18L93 10L80 23L88 27L94 21L91 35L81 36L68 32L65 45L70 49H56L54 36H36L31 45L36 49H21L24 30Z',
    stego: 'M0 12L10 19L9 10L20 20L22 10L29 18L31 6L40 14L44 1L51 13L59 4L62 16L71 11L71 23L78 20L80 30L94 36L92 40L73 37L70 46L75 50H62L60 37H43L41 46L45 50H30L33 30L12 23L4 29L8 22L0 21L7 19Z',
    ptera: 'M0 3Q17 7 33 20L41 23L36 14L48 19L65 15L50 24L54 26L72 12L96 9Q64 20 56 36L55 49L47 37L39 46L39 34Q25 18 0 3Z'
};

const plate = (s) => `<svg viewBox="0 0 96 52" fill="currentColor" aria-hidden="true"><path d="${INK[s.id]}"/></svg>`;

export class Hud {
    constructor() {
        this.el = {
            hud: $('hud'),
            speed: $('speedValue'),
            time: $('timeValue'),
            fps: $('fpsCounter'),
            catalog: $('catalog'),
            radio: $('radioText'),
            dossier: $('dossier'),
            dossierName: $('dossierName'),
            dossierLatin: $('dossierLatin'),
            dossierNote: $('dossierNote'),
            prompt: $('prompt'),
            binoculars: $('binoculars'),
            shake: $('shake'),
            touch: $('touchControls'),
            soundButton: $('soundButton'),
            pauseButton: $('pauseButton'),
            loading: $('loadingOverlay'),
            loadingFill: $('loadingFill'),
            loadingText: $('loadingText'),
            menu: $('menuOverlay'),
            pause: $('pauseOverlay'),
            caught: $('caughtOverlay'),
            victory: $('victoryOverlay'),
            error: $('errorOverlay'),
            errorText: $('errorText'),
            qualitySelect: $('qualitySelect'),
            volumeSlider: $('volumeSlider'),
            volumeValue: $('volumeValue'),
            victoryStats: $('victoryStats'),
            caughtStats: $('caughtStats'),
            todLabel: $('todLabel'),
            rainLabel: $('rainLabel'),
            guide: $('guide'),
            guideArrow: $('guideArrow'),
            guideName: $('guideName'),
            guideLabel: $('guideLabel'),
            guideDist: $('guideDist'),
            observeRing: $('observeRing'),
            observeFill: $('observeFill'),
            danger: $('danger'),
            observeBtn: $('btnObserve'),
            gear: $('gearValue'),
            hull: $('hull'),
            coach: $('coach'),
            hit: $('hitFlash'),
            loadingStuck: $('loadingStuck')
        };
        this._guide = {};
        this.radioTimer = 0;
        this._fillCatalog();
        document.querySelector('.species-preview').querySelectorAll('li').forEach((row, i) => {
            row.insertAdjacentHTML('afterbegin', plate(SPECIES[i]));
        });
    }

    _fillCatalog() {
        this.el.catalog.innerHTML = SPECIES.map((s) =>
            `<span role="listitem" class="species" data-id="${s.id}" data-logged="false" aria-label="${s.common}, a observar">
                ${plate(s)}<span>${s.common}</span>
            </span>`
        ).join('');
    }

    showJournal(state, logged, tracking) {
        const interactive = state === 'pause';
        const tag = interactive ? 'button' : 'div';
        const journal = $(state + 'Journal');
        journal.innerHTML = SPECIES.map((s) => {
            const done = logged.has(s.id);
            const selected = tracking === s.id;
            const control = interactive ? `type="button" data-track="${s.id}" aria-pressed="${selected}" ${done ? 'disabled' : ''}` : '';
            return `<${tag} ${control} data-done="${done}">${plate(s)}
                <span><b>${s.common}</b><small>${done ? '✓ Registrado' : selected ? 'Na bússola' : s.observe + ' m · ' + s.log.toLocaleString('pt-BR') + ' s'}</small></span>
            </${tag}>`;
        }).join('');
        if (!interactive) return;
        const target = SPECIES.find((s) => s.id === tracking);
        $('journalStatus').textContent = target ? target.note + ' Toque novamente para voltar ao modo automático.'
            : 'A seta indica a espécie mais próxima. Escolha uma para fixar o destino até registrá-la.';
    }

    setState(state) {
        document.body.dataset.state = state;
    }

    setLoading(progress, text) {
        if (text) this.el.loadingText.textContent = text;
        this.el.loadingFill.style.width = `${Math.round(progress * 100)}%`;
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

    showMenu(v) {
        this.el.menu.hidden = !v;
    }

    showPause(v) {
        this.el.pause.hidden = !v;
    }

    showCaught(stats) {
        this.el.caught.hidden = false;
        this.el.caughtStats.innerHTML = stats;
    }

    hideCaught() {
        this.el.caught.hidden = true;
    }

    showVictory(stats) {
        this.el.victory.hidden = false;
        this.el.victoryStats.innerHTML = stats;
    }

    hideVictory() {
        this.el.victory.hidden = true;
    }

    setMuted(muted) {
        this.el.soundButton.setAttribute('aria-pressed', muted ? 'false' : 'true');
        this.el.soundButton.textContent = muted ? '♪̸' : '♪';
    }

    setVolumeLabel(v) {
        this.el.volumeValue.textContent = String(v);
    }

    setSpeed(kmh, onRoad) {
        const v = `${Math.round(kmh)}`;
        if (this._speed !== v) {
            this._speed = v;
            this.el.speed.textContent = v;
        }
        this.el.speed.dataset.road = onRoad ? 'on' : 'off';
    }

    setTime(s) {
        this.el.time.textContent = formatTime(s);
    }

    setFps(n) {
        this.el.fps.textContent = `${n} fps`;
    }

    setLogged(id) {
        const btn = this.el.catalog.querySelector(`[data-id="${id}"]`);
        if (btn) {
            btn.dataset.logged = 'true';
            btn.setAttribute('aria-label', btn.textContent.trim() + ', catalogado');
        }
    }

    setRadio(text) {
        this.el.radio.textContent = text;
        this.el.radio.dataset.show = 'true';
        this.radioTimer = 6.5;
    }

    tickRadio(dt) {
        if (this.radioTimer <= 0) return;
        this.radioTimer -= dt;
        if (this.radioTimer <= 0) this.el.radio.dataset.show = 'false';
    }

    setDossier(spec, visible) {
        if (this.el.dossier.hidden !== !visible) this.el.dossier.hidden = !visible;
        if (this.el.binoculars.hidden !== !visible) this.el.binoculars.hidden = !visible;
        if (!spec || spec === this.dossierSpecies) return;
        this.dossierSpecies = spec;
        this.el.dossierName.textContent = spec.common;
        this.el.dossierLatin.textContent = spec.name;
        this.el.dossierNote.textContent = spec.note;
    }

    setPrompt(text) {
        if (this.promptText === text) return;
        this.promptText = text;
        this.el.prompt.hidden = !text;
        if (text) this.el.prompt.textContent = text;
    }

    setShake(on) {
        this.el.shake.classList.toggle('on', on);
    }

    setTod(label) {
        if (this.el.todLabel) this.el.todLabel.textContent = label;
    }

    setRain(on) {
        if (this.el.rainLabel) this.el.rainLabel.textContent = on ? 'Chuva' : 'Limpo';
    }

    /**
     * Seta-guia: `rel` em radianos (0 = em frente, positivo = à esquerda da câmera).
     * Só escreve no DOM quando o texto/ângulo muda de verdade (2° de tolerância).
     */
    setGuide(name, dist, rel, inRange, pinned = false) {
        const g = this._guide;
        const show = !!name;
        if (g.show !== show) {
            g.show = show;
            this.el.guide.hidden = !show;
        }
        if (!show) return;
        if (g.name !== name) {
            g.name = name;
            this.el.guideName.textContent = name;
        }
        const label = inRange ? 'Chegou! Pare e observe' : pinned ? 'Destino do diário' : 'Próximo dinossauro';
        if (g.label !== label) {
            g.label = label;
            this.el.guideLabel.textContent = label;
            this.el.guide.dataset.near = String(inRange);
        }
        const d = `${Math.round(dist)} m`;
        if (g.dist !== d) {
            g.dist = d;
            this.el.guideDist.textContent = d;
        }
        const deg = Math.round((-rel * 180) / Math.PI / 2) * 2;
        if (g.deg !== deg) {
            g.deg = deg;
            this.el.guideArrow.style.transform = `rotate(${deg}deg)`;
        }
    }

    /** Barra de observação (0–1) sob a mira enquanto o botão é segurado. */
    setObserve(f, on) {
        if (this._obsOn !== on) {
            this._obsOn = on;
            this.el.observeRing.hidden = !on;
        }
        if (!on) return;
        const w = `${Math.round(Math.min(1, f) * 100)}%`;
        if (this._obsW !== w) {
            this._obsW = w;
            this.el.observeFill.style.width = w;
        }
    }

    /** Pisca a espécie recém-catalogada no diário. */
    celebrate(id) {
        const chip = this.el.catalog.querySelector(`[data-id="${id}"]`);
        if (!chip) return;
        chip.classList.remove('is-new');
        void chip.offsetWidth;
        chip.classList.add('is-new');
    }

    /** Botão OBSERVAR pulsa quando há uma espécie nova ao alcance. */
    setObserveReady(on) {
        if (this._ready === on) return;
        this._ready = on;
        this.el.observeBtn?.toggleAttribute('data-ready', on);
    }

    setDanger(on) {
        this.setThreat(on ? 1 : 0);
    }

    /** Alerta do rex: 0 nada · 1 perseguindo · 2 vai dar o bote (aviso de ~0,6 s). */
    setThreat(level) {
        if (this._threat === level) return;
        this._threat = level;
        this.el.danger.hidden = level === 0;
        this.el.danger.dataset.level = String(level);
        if (level === 1) this.el.danger.textContent = 'O rex está caçando! Acelere para longe';
        else if (level === 2) this.el.danger.textContent = '! Bote do rex — vire agora !';
    }

    /** Marcha: R, N ou 1–4. */
    setGear(g) {
        const t = g < 0 ? 'R' : g === 0 ? 'N' : `${g}ª`;
        if (this._gear === t || !this.el.gear) return;
        this._gear = t;
        this.el.gear.textContent = t;
    }

    /** Integridade do jipe em segmentos (`n` de `max`). */
    setHull(n, max) {
        const el = this.el.hull;
        if (!el || this._hull === n) return;
        this._hull = n;
        if (el.children.length !== max) el.innerHTML = '<i></i>'.repeat(max);
        [...el.children].forEach((c, i) => c.toggleAttribute('data-off', i >= n));
        el.dataset.low = String(n <= 1);
        el.setAttribute('aria-label', `Integridade do jipe: ${n} de ${max}`);
    }

    /** Clarão vermelho curto (mordida, batida forte). */
    flashHit() {
        const el = this.el.hit;
        if (!el) return;
        el.classList.remove('on');
        void el.offsetWidth;
        el.classList.add('on');
    }

    /** Dica de onboarding (vazio esconde). */
    setCoach(text) {
        if (!this.el.coach || this._coach === text) return;
        this._coach = text;
        this.el.coach.hidden = !text;
        if (text) this.el.coach.textContent = text;
    }

    /** Loading passou do tempo: mostra o botão de recarregar. */
    showLoadingStuck() {
        if (this.el.loadingStuck) this.el.loadingStuck.hidden = false;
    }

    showTouch(v) {
        this.el.touch.hidden = !v;
    }

    randomRadio() {
        this.setRadio(RADIO[Math.floor(Math.random() * RADIO.length)]);
    }
}
