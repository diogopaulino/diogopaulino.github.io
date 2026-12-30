/**
 * Castelo Estelar — palco (kit gfx), abertura cinematográfica, órbita livre e corrida.
 *
 * Linha do tempo da abertura (s), tudo função de `introT`:
 *   janelas     glow = 0,16·smoothstep(8, 13) + 0,84·smoothstep(22,6, 26,5)
 *               (poucas janelas na revelação; o castelo inteiro acende quando a fada toca a estrela)
 *   estrela     smoothstep(22,9, 23,6)
 *   letterbox   barras 2,39:1 entram em 1,2 s e saem entre 35 e 38 s
 *   foco (DOF)  distância ao alvo da câmera; faixa = 0,9·foco (abre na órbita)
 *
 * Corrida da Meia-Noite (ver run.js e explore.js): seis estrelas caem pelo reino e o castelo apaga.
 *   janelas     glow → 0,1 + 0,5·(recolhidas / 5)   (amortecido: g ← g + (alvo − g)·(1 − e^(−1,5·dt)))
 *   final       a fada refaz o voo da abertura em 3 s; a estrela acende e os fogos seguem a
 *               programação da abertura. Em f = 7,5 s (ou com um toque) aparece o resultado.
 *   noites      chegar ao portão abre a noite seguinte, com menos tempo e mais obstáculos.
 *               Se o relógio zerar, a mesma noite recomeça na hora, com os pontos de antes dela.
 *
 * Custo por quadro: o reflexo do lago só é desenhado com água à vista (e em quadros alternados
 * na corrida ou fora do tier high); parada a corrida, a sombra é refeita a cada 4 quadros.
 * O terreno é desenhado por último (world.js), para o teste de profundidade poupar o shader dele.
 *
 * Estados: boot → menu → intro ⇄ orbit ⇄ explore (pausa · final · resultado). Toda tela tem saída;
 * blur/aba oculta pausa a corrida, solta as teclas e suspende o áudio (a fanfarra não se adianta).
 *
 * Depuração: ?debug=1 expõe window.__lab (seek, orbit, explore, route, stats, histogram); ?q=low|medium|high força o tier.
 */

import * as THREE from 'three';
import { storyProp } from '../../shared/story-props.js';
import { createStage } from '../../shared/gfx/stage.js';
import { smoothstep } from '../../shared/gfx/core.js';
import { Guide } from '../../shared/gfx/guide.js';
import { createKingdom } from './world.js?v=9';
import { Magic } from './effects.js?v=8';
import { CineCamera, FollowCamera, INTRO_DURATION, FAIRY } from './camera.js?v=9';
import { FanfareAudio } from './audio.js?v=8';
import { WalkWorld, Walker, Shards, Companion } from './explore.js?v=10';
import { NightRun, Track, KILL_TIME } from './run.js?v=1';
import { Input } from './input.js?v=9';

const STORAGE = 'castelo-estelar-settings';
const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const LOAD_TIMEOUT = 30000;

/** Programa de fogos: [t, x, y, z, cor, tipo, escala] — o estouro acontece 1,5 s depois. */
const CUES = [
    [23.4, -30, 66, -50, 0xffc866, 'chrys', 1.0],
    [24.3, 34, 75, -40, 0xff5f86, 'peony', 1.1],
    [25.0, 2, 88, -64, 0x7ad0ff, 'ring', 1.15],
    [25.9, -52, 58, -22, 0xb58cff, 'peony', 0.9],
    [26.5, 56, 62, -58, 0xffe08a, 'willow', 1.15],
    [27.4, -14, 79, -36, 0x8affc4, 'chrys', 1.0],
    [28.1, 22, 69, -18, 0xff8a4a, 'peony', 1.0],
    [28.9, -44, 84, -66, 0xffe08a, 'willow', 1.25],
    [29.6, 46, 85, -30, 0x6fb4ff, 'ring', 1.1],
    [30.3, 0, 69, -48, 0xff6fae, 'chrys', 1.2],
    [31.0, -28, 72, -28, 0xfff0b0, 'peony', 1.0],
    [31.6, 30, 91, -60, 0xffd070, 'willow', 1.3],
    [32.5, -58, 69, -44, 0x8ad8ff, 'peony', 1.0],
    [33.2, 8, 95, -52, 0xffb060, 'chrys', 1.35],
    [34.2, 50, 66, -24, 0xd08cff, 'ring', 1.0],
    [35.0, -20, 89, -58, 0xffe6a0, 'willow', 1.35]
];
const COLORS = [0xffc866, 0xff5f86, 0x7ad0ff, 0xb58cff, 0xffe08a, 0x8affc4, 0xff8a4a, 0x6fb4ff];
const TYPES = ['peony', 'chrys', 'willow', 'ring'];
/** Final da corrida: voo da fada (s), duração até o resultado (s) e a câmera sobre o lago. */
const FINALE = { flight: 3, dur: 7.5, camPos: new THREE.Vector3(18, 17, 92), camLook: new THREE.Vector3(1, 47, 0), sideLook: new THREE.Vector3(-26, 44, 0), lowLook: new THREE.Vector3(1, 14, 0) };
/** Aviso de cada estrela. */
const LIGHT_MSG = ['as primeiras janelas acenderam', 'o castelo está acordando', 'metade das torres já brilha', 'falta só mais uma', 'o portão acendeu, corra até lá'];
const CROWNS = ['Chegou ao portão', '80% da poeira', 'Sem tropeço'];
const LOST = 8; // a bússola só aparece a mais de 8 m do traçado

const fmtTime = (s) => {
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};
/** Relógio da corrida: 0:27 e, nos últimos 10 s, décimos (9,4). */
const fmtClock = (s) => (s >= 10 ? fmtTime(Math.ceil(s)) : (Math.ceil(s * 10) / 10).toFixed(1).replace('.', ','));
const fmtPoints = (n) => n.toLocaleString('pt-BR');

class CasteloEstelar {
    constructor() {
        this.canvas = document.getElementById('scene');
        this.settings = this.loadSettings();
        this.state = 'boot';
        this.introT = 0;
        this.audio = new FanfareAudio();
        this.nextShow = 0;
        this.paused = false;
        this.finale = -1;
        this.free = false;
        this.nightScore = 0;
        this.hud = {};
        this.glow = 1;
        this.glowTarget = 1;
        this.starK = 0;
        this._look = { x: 0, y: 0, zoom: 0 };
        this._target = { x: 0, z: 0, name: '', near: 3 };
        this.shadowFocus = new THREE.Vector3();
        this.castleFocus = new THREE.Vector3(0, 14, 4);
        this.bindUi();
        this.loadTimer = setTimeout(() => this.slowLoad(), LOAD_TIMEOUT);
        this.boot().catch((err) => this.fail(err));
    }

    loadSettings() {
        const base = { quality: 'auto', volume: 72, muted: false, record: 0, bestNight: 0 };
        try {
            return { ...base, ...JSON.parse(localStorage.getItem(STORAGE) || '{}') };
        } catch {
            return base;
        }
    }

    saveSettings() {
        try { localStorage.setItem(STORAGE, JSON.stringify(this.settings)); } catch { /* privado */ }
    }

    $(id) {
        return document.getElementById(id);
    }

    bindUi() {
        // a cena monta de forma assíncrona: ignora cliques enquanto ainda está em 'boot'
        const ready = (fn) => () => { if (this.state !== 'boot') fn(); };
        const on = (id, fn) => this.$(id)?.addEventListener('click', fn);
        on('startButton', ready(() => this.start()));
        on('exploreStart', ready(() => this.startExplore()));
        on('replayButton', ready(() => this.replay()));
        on('skipButton', ready(() => this.skip()));
        on('exploreButton', ready(() => this.startExplore()));
        on('pauseButton', () => this.setPaused(true));
        on('muteBtn', () => this.toggleMute());
        on('resumeButton', () => this.setPaused(false));
        on('respawnButton', () => this.respawn());
        on('restartButton', () => this.enterExplore(true, this.run.night, this.nightScore));
        on('orbitButton', () => this.exitExplore());
        on('introButton', () => this.replay());
        on('nextButton', () => this.nextNight());
        on('freeWalkButton', () => this.freeWalk());
        on('doneOrbit', () => this.exitExplore());
        on('retryLoad', () => location.reload());
        on('lowLoad', () => {
            this.settings.quality = 'low';
            this.saveSettings();
            location.reload();
        });
        this.$('qualitySelect')?.addEventListener('change', (e) => {
            // terreno, floresta e reflexo são montados por tier: recarrega para aplicar
            this.settings.quality = e.target.value;
            this.saveSettings();
            location.reload();
        });
        this.$('volumeSlider')?.addEventListener('input', (e) => {
            this.settings.volume = Number(e.target.value);
            this.$('volumeValue').textContent = String(this.settings.volume);
            this.audio.setVolume(this.settings.volume / 100);
            this.saveSettings();
        });
        const vol = this.$('volumeSlider');
        if (vol) {
            vol.value = String(this.settings.volume);
            this.$('volumeValue').textContent = String(this.settings.volume);
        }
        const q = this.$('qualitySelect');
        if (q) q.value = this.settings.quality;
        window.addEventListener('keydown', (e) => {
            if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
            if (e.ctrlKey || e.metaKey || e.altKey || (e.repeat && e.code !== 'Space')) return;
            const s = this.state;
            if (e.code === 'Space' && s === 'intro') {
                e.preventDefault();
                this.skip();
            }
            if (e.code === 'KeyR' && (s === 'intro' || s === 'orbit')) this.replay();
            if (e.code === 'KeyE' && s === 'orbit') this.startExplore();
            if (s === 'explore') {
                if (this.finale > 0.6 && ['Space', 'Enter', 'Escape'].includes(e.code)) {
                    e.preventDefault();
                    this.finishRun();
                } else if (e.code === 'Escape' || e.code === 'KeyP') {
                    if (this.doneOpen) this.exitExplore();
                    else if (this.finale < 0) this.setPaused(!this.paused);
                }
                if (e.code === 'KeyT' && !this.paused && this.finale < 0) this.respawn();
            }
            if (e.code === 'KeyM') this.toggleMute();
            if (e.code === 'KeyF') this.toggleFullscreen();
        });
        // o final também se pula com um toque
        this.canvas.addEventListener('click', () => { if (this.finale > 0.6) this.finishRun(); });
        // perder o foco nunca deixa tecla presa nem o relógio correndo sozinho
        window.addEventListener('blur', () => this.onBlur());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.onBlur();
                this.audio.suspend();
            } else if (!this.settings.muted) {
                this.audio.resume();
            }
        });
    }

    onBlur() {
        this.input?.clear();
        if (this.state === 'explore' && !this.paused && this.finale < 0 && !this.doneOpen) this.setPaused(true);
    }

    slowLoad() {
        if (this.state !== 'boot') return;
        const label = this.$('loadText');
        if (label) label.textContent = 'Está demorando mais que o normal. A conexão ou a placa de vídeo podem estar lentas.';
        this.show('#loadRetry');
    }

    progress(k, text) {
        const bar = this.$('loadBar');
        if (bar) bar.style.transform = `scaleX(${Math.min(1, k).toFixed(3)})`;
        const track = bar?.parentElement;
        if (track) track.setAttribute('aria-valuenow', String(Math.round(Math.min(1, k) * 100)));
        const label = this.$('loadText');
        if (label && text) label.textContent = text;
    }

    async boot() {
        const manager = new THREE.LoadingManager();
        manager.onProgress = (_, loaded, total) => this.progress(0.1 + 0.7 * (loaded / Math.max(total, 1)), 'Carregando pedra, ardósia e floresta…');
        const forced = params.get('q');
        const stage = createStage({
            canvas: this.canvas,
            tier: ['low', 'medium', 'high'].includes(forced) ? forced : this.settings.quality,
            preset: 'noite-lua',
            fov: 32,
            near: 0.3,
            shadowRadius: 78,
            adaptive: !DEBUG,
            loadingManager: manager
        });
        if (!stage) {
            clearTimeout(this.loadTimer);
            this.hide('#loadingOverlay');
            return;
        }
        this.stage = stage;
        const astrolabeTask = storyProp(new URL('../astrolabio.glb', import.meta.url));
        const P = stage.pipeline.params;
        // noite legível sem estourar: exposição menor que a do preset, bloom contido, névoa rasteira
        Object.assign(P, {
            exposure: 1.9, bloom: 0.08, fogDensity: 0.0055, fogFalloff: 0.075, haze: 0.00022, fogSunGlow: 0.5,
            vignette: 0.44, grain: 0.02, saturation: 0.9, contrast: 1.06, ao: 0.7, rays: 0.3, dofMax: 0.8
        });
        stage.fill.intensity = 0.62;
        stage.focus = this.castleFocus;
        this.exposure = P.exposure;

        this.progress(0.1, 'Erguendo o penhasco…');
        // a floresta só termina de assar os impostores se for atualizada durante o loading
        let kingdomRef = null;
        const pump = setInterval(() => {
            const k = kingdomRef;
            if (!k) return;
            k.terrain.update(stage.camera);
            k.forest.update(stage.camera);
        }, 60);
        this.cine = new CineCamera(stage.camera, this.canvas, (x, z) => this.kingdom?.terrain.heightAt(x, z) ?? 0);
        this.cine.apply(INTRO_DURATION);
        stage.camera.updateMatrixWorld();
        try {
            this.kingdom = await createKingdom(stage, (k) => { kingdomRef = k; });
        } finally {
            clearInterval(pump);
        }
        const K = this.kingdom;

        this.magic = new Magic(stage.scene, { tier: stage.tier, star: K.star, donjon: K.donjon });
        this.magic.placeFireflies(K.terrain);
        this.magic.setCues(CUES);
        this.magic.onBurst = (type, dist) => {
            if (!this.quietBurst) this.audio.firework(Math.min(0.6, dist / 340));
        };

        // corrida: chão, princesa, obstáculos, estrelas, fada, câmera de ombro e controles
        this.progress(0.86, 'Chamando a princesa…');
        this.walk = new WalkWorld(K);
        const astrolabe = await astrolabeTask;
        if (astrolabe) {
            // A argola vertical fica de frente para a chegada à aldeia.
            const x = 148.9, z = 84.1;
            astrolabe.position.set(x, this.walk.ground(x, z), z);
            astrolabe.rotation.y = -1.08;
            stage.scene.add(astrolabe);
            this.walk.addPost(x, z, 0.5);
        }
        this.walker = new Walker(stage.scene, this.walk, { detail: stage.tier === 'low' ? 1 : 2 });
        this.track = new Track(K.track);
        this._p = { x: 0, z: 0, tx: 0, tz: 1 };
        this.placeOnTrack(1);
        this.shards = new Shards(stage.scene, this.walk, this.track);
        this.run = new NightRun(stage.scene, { world: this.walk, track: this.track, magic: this.magic });
        this.companion = new Companion(stage.scene, { light: stage.tier === 'high' });
        this.follow = new FollowCamera(stage.camera,
            (x, z) => this.walk.floorAt(x, z),
            (x, y, z) => this.walk.blocked(x, z, y));
        this.input = new Input(this.canvas, { zone: this.$('stickZone'), base: this.$('stickBase'), knob: this.$('stickKnob'), jump: this.$('jumpButton'), dash: this.$('dashButton') });
        this.guide = new Guide(this.$('guide'));
        this.hidden = [...K.reflectionHidden, ...this.magic.reflectionHidden, this.shards.group, this.run.group];

        this.fit();
        new ResizeObserver(() => this.fit()).observe(this.canvas);

        this.progress(0.92, 'Acendendo as torres…');
        this.applyTimeline(INTRO_DURATION);
        K.update(0.016, 0, stage.camera);
        this.companion.setOn(true);
        await stage.warmup();
        // compilados: princesa, estrelas, sombras e fada ficam guardadas até a corrida
        this.showRunners(false);
        this.progress(1);

        clearTimeout(this.loadTimer);
        this.hide('#loadingOverlay');
        this.show('#intro');
        this.setState('menu');
        stage.start((dt, t) => this.frame(dt, t));
        if (DEBUG) this.debugApi();
    }

    setState(s) {
        this.state = s;
        document.body.dataset.state = s === 'explore' && this.paused ? 'paused' : s;
        this.syncDock();
    }

    /** Botões do dock por estado. */
    syncDock() {
        const s = this.state;
        const vis = {
            skipButton: s === 'intro',
            exploreButton: s === 'orbit',
            replayButton: s === 'orbit',
            pauseButton: s === 'explore' && this.finale < 0 && !this.doneOpen
        };
        for (const [id, v] of Object.entries(vis)) {
            const el = this.$(id);
            if (el) el.hidden = !v;
        }
        const quest = this.$('quest');
        if (quest) quest.hidden = s !== 'explore' || this.free || this.finale >= 0 || !!this.doneOpen;
        const pads = this.$('pads');
        if (pads) pads.hidden = s !== 'explore' || this.finale >= 0 || !!this.doneOpen;
        const hint = this.$('hint');
        if (hint && s === 'orbit') {
            hint.textContent = matchMedia('(pointer: coarse)').matches
                ? 'Arraste para orbitar · “Jogar” começa a corrida'
                : 'Arraste para orbitar · rolagem aproxima · E começa a corrida';
        }
    }

    fit() {
        const cam = this.stage.camera;
        cam.aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
        this.cine.fitAspect();
        cam.updateProjectionMatrix();
    }

    fail(err) {
        console.error(err);
        clearTimeout(this.loadTimer);
        this.hide('#loadingOverlay');
        const ov = this.$('errorOverlay');
        const text = this.$('errorText');
        if (text && err) text.textContent = String(err.message || err);
        if (ov) ov.hidden = false;
    }

    /** Primeiro gesto: áudio liberado com o volume salvo. */
    unlockAudio() {
        this.audio.setVolume(this.settings.volume / 100);
        this.audio.setEnabled(!this.settings.muted);
        this.syncMute();
    }

    start() {
        this.hide('#intro');
        this.unlockAudio();
        this.show('#hud');
        this.replay();
    }

    replay() {
        if (this.state === 'explore') this.exitExplore(false);
        this.magic.reset();
        this.cine.playIntro();
        this.introT = 0;
        this.setState('intro');
        this.hide('#titleCard');
        this.audio.playFanfare();
    }

    skip() {
        if (this.state !== 'intro') return;
        this.audio.stopScheduled();
        this.cine.skip();
        this.introT = INTRO_DURATION;
        this.magic.fairyOn = false;
        this.finishIntro();
    }

    finishIntro() {
        this.setState('orbit');
        this.show('#titleCard');
        this.nextShow = 2.5;
        this.flashHint(6500);
    }

    flashHint(ms) {
        const hint = this.$('hint');
        if (!hint) return;
        hint.classList.remove('is-gone');
        clearTimeout(this.hintTimer);
        this.hintTimer = setTimeout(() => hint.classList.add('is-gone'), ms);
    }

    // ------------------------------------------------------------------ corrida

    startExplore() {
        if (this.state === 'menu') {
            this.hide('#intro');
            this.unlockAudio();
            this.show('#hud');
        }
        if (this.state === 'intro') this.audio.stopScheduled();
        this.enterExplore(!this.walkStarted || this.free || this.run.over);
    }

    placeOnTrack(s) {
        const p = this.track.at(s, this._p);
        this.walker.spawn(p.x, p.z, Math.atan2(p.tx, p.tz));
    }

    showRunners(on) {
        this.walker.root.visible = on;
        this.shards.group.visible = on && !this.free;
        this.run.group.visible = on && !this.free;
        this.companion.setOn(on);
        if (on) this.companion.place(this.walker.x, this.walker.y, this.walker.z);
    }

    /** reset = começa a `night` do zero com `score` pontos; sem reset, volta de onde parou. */
    enterExplore(reset = true, night = 1, score = 0) {
        this.hide('#pauseOverlay');
        this.hide('#doneOverlay');
        this.hide('#titleCard');
        this.doneOpen = false;
        this.paused = false;
        this.finale = -1;
        this.follow.override = null;
        this.cine.controls.enabled = false;
        this.cine.controls.autoRotate = false;
        if (reset) {
            this.walkStarted = true;
            this.free = false;
            this.nightScore = score;
            this.shards.reset();
            this.magic.reset();
            this.run.start(night, score);
            this.placeOnTrack(1);
            this.glowTarget = 0.1;
            this.starK = 0;
            this.hud = {};
            this.updateQuest();
        }
        this.showRunners(true);
        this.follow.snap(this.walker.x, this.walker.y, this.walker.z, this.walker.heading);
        this.stage.focus = this.shadowFocus.set(this.walker.x, this.walker.y, this.walker.z);
        this.stage.shadowRadius = 40;
        this.stage.pipeline.params.dofMax = 0.35;
        this.stage.pipeline.params.fade = 1;
        this.input.setEnabled(true);
        this.setState('explore');
        const touch = matchMedia('(pointer: coarse)').matches;
        if (!reset) this.toast('De volta à corrida.', 2000);
        else if (night > 1) this.toast(`Noite ${night}: menos tempo, mais sombras.`, 3000);
        else this.toast(touch ? 'O polegar esquerdo corre. Siga a poeira dourada, pule os espinhos e use o impulso nas sombras.' : 'Siga a poeira dourada. Espaço pula os espinhos, Shift atravessa as sombras.', 5500);
    }

    nextNight() {
        const r = this.run;
        if (this.won) this.enterExplore(true, r.night + 1, r.score);
        else this.enterExplore(true, r.night, this.nightScore);
    }

    /** Sai da corrida para a órbita contemplativa (o progresso fica guardado). */
    exitExplore(toOrbit = true) {
        this.input.setEnabled(false);
        this.hide('#pauseOverlay');
        this.hide('#doneOverlay');
        this.doneOpen = false;
        this.paused = false;
        this.finale = -1;
        this.showRunners(false);
        this.guide.hide();
        this.stage.focus = this.castleFocus;
        this.stage.shadowRadius = 78;
        this.stage.pipeline.params.dofMax = 0.8;
        this.follow.override = null;
        if (toOrbit) {
            this.cine.enterOrbit();
            this.cine.fitAspect();
            this.setState('orbit');
            this.nextShow = 1.5;
            this.flashHint(5000);
        }
    }

    setPaused(on) {
        if (this.state !== 'explore' || this.doneOpen || this.finale >= 0) return;
        this.paused = on;
        this.input.clear();
        this.input.setEnabled(!on);
        if (on) {
            const r = this.run;
            const st = this.$('pauseStats');
            if (st) st.textContent = this.free ? 'Passeio livre' : `Noite ${r.night} · ${fmtClock(r.time)} no relógio · ${this.shards.count}/${this.shards.total} estrelas · ${fmtPoints(r.score)} pontos`;
            this.show('#pauseOverlay');
            this.$('resumeButton')?.focus({ preventScroll: true });
        } else {
            this.hide('#pauseOverlay');
        }
        this.setState('explore');
    }

    /** Volta ao ponto do traçado onde a princesa estava: a saída de qualquer enrosco. */
    respawn() {
        if (this.state !== 'explore') return;
        this.placeOnTrack(Math.max(1, this.run.s - 1));
        this.companion.place(this.walker.x, this.walker.y, this.walker.z);
        this.follow.snap(this.walker.x, this.walker.y, this.walker.z, this.walker.heading);
        if (this.paused) this.setPaused(false);
        this.toast('De volta à trilha.', 1800);
    }

    collect(s) {
        const n = this.shards.count;
        const total = this.shards.total;
        this.audio.pickup(n);
        this.quietBurst = true;
        this.magic.burst(s.x, s.y + 1.2, s.z, 0xffd890, 'star', 0.13);
        this.quietBurst = false;
        navigator.vibrate?.(30);
        if (s.final) {
            this.updateQuest();
            this.startFinale();
            return;
        }
        this.run.addStar();
        this.pop(`+${this.run.starTime.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`);
        this.updateQuest();
        this.glowTarget = 0.1 + 0.5 * (n / (total - 1));
        this.toast(`Estrela ${n} de ${total}: ${LIGHT_MSG[Math.min(LIGHT_MSG.length - 1, n - 1)]}.`, 2400);
    }

    updateQuest() {
        const n = this.shards.count;
        const total = this.shards.total;
        const pips = this.$('questPips');
        if (!pips) return;
        if (pips.children.length !== total) pips.innerHTML = '<i></i>'.repeat(total);
        [...pips.children].forEach((p, i) => p.classList.toggle('is-on', i < n));
    }

    /** Relógio, pontos e multiplicador: só toca no DOM quando o texto muda. */
    updateRunHud() {
        const r = this.run;
        const h = this.hud;
        const late = r.running && r.time < 10;
        const set = (key, id, value) => {
            if (h[key] === value) return;
            h[key] = value;
            this.$(id).textContent = value;
        };
        set('clock', 'runClock', fmtClock(r.time));
        set('score', 'runScore', fmtPoints(r.score));
        if (h.mult !== r.mult) {
            set('mult', 'runMult', r.mult);
            this.$('runMult').dataset.hot = r.mult >= 4 ? '2' : r.mult >= 2 ? '1' : '0';
        }
        if (h.late !== late) {
            h.late = late;
            this.$('quest').classList.toggle('is-late', late);
        }
        const second = Math.ceil(r.time);
        if (late && second !== h.second) this.audio.fx('tick');
        h.second = second;
    }

    /** Ganho ou perda de tempo ao lado do relógio. */
    pop(text, bad = false) {
        const el = this.$('runPop');
        if (!el) return;
        el.textContent = text;
        el.classList.toggle('is-bad', bad);
        el.getAnimations().forEach((a) => a.cancel());
        el.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0', offset: 0.18 }, { opacity: 1, offset: 0.65 }, { opacity: 0, translate: '0 -8px' }], { duration: 950, easing: 'ease-out' });
    }

    startFinale() {
        this.result = this.run.finish();
        this.finale = 0;
        this.input.clear();
        this.input.setEnabled(false);
        this.magic.reset();
        while (this.magic.cueIndex < CUES.length && CUES[this.magic.cueIndex][0] < FAIRY[0]) this.magic.cueIndex++;
        this.audio.finale(FINALE.flight);
        this.guide.hide();
        this.companion.setOn(false);
        this.follow.override = { pos: FINALE.camPos, look: FINALE.camLook.clone(), k: 0 };
        this.setState('explore');
        this.toast('A fada leva a última estrela até a torre.', 2600);
    }

    /** Portão alcançado: resultado da noite por cima dos fogos. */
    finishRun() {
        const r = this.run;
        this.finale = -1;
        this.magic.fairyOn = false;
        if (this.follow.override) this.follow.override.k = 1;
        this.glowTarget = this.starK = 1;
        this.nextShow = 1;
        const st = this.settings;
        const record = r.score > st.record;
        if (record) st.record = r.score;
        st.bestNight = Math.max(st.bestNight, r.night);
        this.saveSettings();
        this.showResult(true, `Noite ${r.night} vencida`, 'O castelo acendeu.',
            `${fmtPoints(r.score)} pontos, com ${this.result.left.toFixed(1).replace('.', ',')} s de sobra. ${record ? 'Novo recorde!' : `Recorde: ${fmtPoints(st.record)}.`}`, 'Próxima noite');
    }

    /** Meia-noite antes do portão. */
    failRun() {
        this.input.clear();
        this.input.setEnabled(false);
        this.audio.midnight();
        this.guide.hide();
        navigator.vibrate?.([60, 80, 60]);
        const left = Math.max(1, Math.round(this.track.length - this.run.s));
        this.showResult(false, 'Meia-noite', 'O encanto acabou.', `Faltaram ${left} m até o portão. Estrelas e sombras desfeitas devolvem tempo ao relógio.`, 'Tentar de novo');
    }

    showResult(won, eyebrow, title, text, action) {
        this.$('toast').classList.remove('is-on');
        const r = this.run;
        this.won = won;
        this.doneOpen = true;
        this.$('doneEyebrow').textContent = eyebrow;
        this.$('doneTitle').textContent = title;
        this.$('doneText').textContent = text;
        this.$('nextLabel').textContent = action;
        const crowns = this.$('doneCrowns');
        crowns.hidden = !won;
        if (won) crowns.innerHTML = CROWNS.map((name, i) => `<li${this.result.crowns[i] ? ' class="is-on"' : ''}>${name}</li>`).join('');
        this.$('doneDust').textContent = `${Math.round((100 * r.got) / r.total)}%`;
        this.$('doneChain').textContent = r.bestChain;
        this.$('doneKills').textContent = r.kills;
        this.show('#doneOverlay');
        this.setState('explore');
        // quem está martelando a barra de espaço não pula o resultado sem ver
        clearTimeout(this.focusTimer);
        this.focusTimer = setTimeout(() => { if (this.doneOpen) this.$('nextButton').focus({ preventScroll: true }); }, 450);
    }

    /** Passeio sem relógio nem obstáculos, com o castelo aceso. */
    freeWalk() {
        this.doneOpen = false;
        this.free = true;
        this.run.clear();
        this.hide('#doneOverlay');
        this.follow.override = null;
        this.glowTarget = this.starK = 1;
        this.showRunners(true);
        this.follow.snap(this.walker.x, this.walker.y, this.walker.z, this.walker.heading);
        this.input.setEnabled(true);
        this.setState('explore');
        this.nextShow = 2;
        this.toast('Passeio livre: sem relógio e com fogos no céu.', 3500);
    }

    toast(text, ms = 3000) {
        const el = this.$('toast');
        if (!el) return;
        el.textContent = text;
        el.classList.add('is-on');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
    }

    // ------------------------------------------------------------------ áudio, tela

    toggleMute() {
        this.settings.muted = !this.settings.muted;
        this.audio.setEnabled(!this.settings.muted);
        this.saveSettings();
        this.syncMute();
    }

    syncMute() {
        const btn = this.$('muteBtn');
        if (btn) {
            btn.setAttribute('aria-pressed', this.settings.muted ? 'true' : 'false');
            btn.textContent = this.settings.muted ? 'Mudo' : 'Som';
        }
    }

    toggleFullscreen() {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
        else document.exitFullscreen?.().catch(() => {});
    }

    /** Tudo o que depende só do tempo da abertura (serve também ao seek de depuração). */
    applyTimeline(t) {
        const K = this.kingdom;
        const glow = 0.16 * smoothstep(8, 13, t) + 0.84 * smoothstep(22.6, 26.5, t);
        K.setGlow(glow);
        K.castle.setStar(smoothstep(22.9, 23.6, t));
        const P = this.stage.pipeline.params;
        // fade-in do preto no primeiro segundo
        P.fade = smoothstep(0, 1.4, t);
        // o olho fecha um pouco quando o castelo acende
        P.exposure = this.exposure * (1 - 0.12 * glow);
        this.glow = glow;
    }

    frame(dt, time) {
        try {
            this.tick(dt, time);
        } catch (err) {
            // um quadro com erro não derruba o laço; registra só a primeira vez
            if (!this.frameError) {
                this.frameError = true;
                console.error(err);
            }
        }
    }

    tick(dt, time) {
        const stage = this.stage;
        const K = this.kingdom;
        const P = stage.pipeline.params;
        const run = this.state === 'explore';
        const frozen = run && this.paused;

        if (this.state === 'explore') {
            this.exploreTick(dt, time);
        } else if (this.state === 'intro') {
            this.cine.tick(dt);
            this.introT = this.cine.t;
            this.applyTimeline(this.introT);
            this.magic.intro(this.introT, dt, FAIRY);
            if (this.introT >= 34.5) this.show('#titleCard');
            if (this.cine.mode === 'orbit') this.finishIntro();
        } else {
            if (this.state === 'menu') {
                // fundo do menu: castelo aceso, giro lento
                this.menuAngle = (this.menuAngle ?? 0) + dt * 0.02;
                const a = 0.25 + Math.sin(this.menuAngle * 3) * 0.2;
                stage.camera.position.set(Math.sin(a) * 138, 13, Math.cos(a) * 138);
                // paisagem: o castelo vai para a direita, livre do texto
                const side = stage.camera.aspect > 1.1 ? 24 : 0;
                stage.camera.lookAt(1 - Math.cos(a) * side, 40, Math.sin(a) * side);
            } else {
                this.cine.tick(dt);
            }
            this.applyTimeline(INTRO_DURATION);
            this.showTick(dt, this.state === 'orbit');
        }

        // DOF: foco no alvo; na órbita a faixa abre (quase tudo nítido); na corrida, a princesa
        if (this.state === 'explore') {
            const f = this.follow.focus;
            P.dofFocus = f;
            P.dofRange = f * 4 + 30;
        } else {
            const focus = this.state === 'menu' ? 120 : this.cine.focus;
            P.dofFocus = focus;
            P.dofRange = this.state === 'intro' ? focus * 0.9 : focus * 1.6;
        }

        if (!frozen) this.magic.update(dt, time, stage.camera);
        K.update(dt, time, stage.camera);
        K.lake.uniforms.uFlash.value.copy(this.magic.flash);
        K.lake.uniforms.uFlashPos.value.copy(this.magic.flashPos);
        // o 1º quadro ainda não tem mapa de sombra: o reflexo começa no 3º
        const n = (this.frames = (this.frames ?? 0) + 1);
        const half = run || stage.tier !== 'high';
        if (n > 2 && (!half || n % 2 === 0)) this.reflected = K.lake.renderReflection(stage.scene, stage.camera, this.hidden);
        // só a princesa projeta sombra que muda depressa: na órbita o mapa é refeito a cada 4 quadros
        const shadow = stage.renderer.shadowMap;
        shadow.autoUpdate = false;
        shadow.needsUpdate = run || n < 12 || n % 4 === 0;
    }

    /** Fogos esparsos (órbita, resultado e passeio livre). */
    showTick(dt, on) {
        this.nextShow -= dt;
        if (this.nextShow <= 0 && on) {
            this.nextShow = 2.2 + Math.random() * 3.5;
            this.magic.launch((Math.random() - 0.5) * 120, 62 + Math.random() * 34, -20 - Math.random() * 50,
                COLORS[(Math.random() * COLORS.length) | 0], TYPES[(Math.random() * TYPES.length) | 0], 0.9 + Math.random() * 0.4);
        }
    }

    exploreTick(dt, time) {
        const W = this.walker;
        const r = this.run;
        const look = this.input.consumeLook(this._look);
        const active = !this.paused && !this.doneOpen && this.finale < 0;
        let target = null;
        let compass = null;
        if (active) {
            this.follow.look(look.x, look.y, look.zoom);
            const info = W.update(dt, this.input.readMove(), this.follow.yaw, this.free ? 0 : r.boost);
            if (info.step) this.audio.step(info.surface);
            if (info.jump) this.audio.fx('jump');
            if (info.dash) this.audio.fx('dash');
            if (W.dashT > 0) {
                for (let i = 0; i < 3; i++) {
                    this.magic.spawn(W.x, W.y + 0.4 + Math.random() * 1.2, W.z, (Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2,
                        0.4 + Math.random() * 0.3, 2, 0.1, 0.2, 2.2, 1.6, 0.8, 0.5);
                }
            }
            if (W.stuck > 1.5 && !this.stuckWarned) {
                this.stuckWarned = true;
                this.toast('Sem passagem por aqui. A tecla T, ou “Voltar à trilha” na pausa, leva de volta.', 3500);
            } else if (W.stuck === 0) {
                this.stuckWarned = false;
            }
            if (this.free) this.showTick(dt, true);
            else {
                this.runTick(dt, time, r.update(dt, time, W));
                const hit = this.doneOpen ? null : this.shards.update(dt, time, W.x, W.y, W.z);
                if (hit) this.collect(hit);
                const s = this.finale < 0 ? this.shards.next() : null;
                if (s) {
                    target = r.steer(s, this._target);
                    target.name = s.name;
                    if (this.track.off > LOST || s.s < r.s - 4) compass = target;
                }
            }
        } else if (this.finale >= 0) {
            // final: a fada refaz o voo da abertura mais depressa, a estrela acende e vêm os fogos
            const f = (this.finale += dt);
            const span = FAIRY[1] - FAIRY[0];
            this.magic.intro(f < FINALE.flight ? FAIRY[0] + (f / FINALE.flight) * span : FAIRY[1] + (f - FINALE.flight) * 1.3, dt, FAIRY);
            if (this.follow.override) this.follow.override.k = smoothstep(0, 2.2, f);
            this.glowTarget = 0.6 + 0.4 * smoothstep(FINALE.flight - 0.2, FINALE.flight + 1.2, f);
            this.starK = smoothstep(FINALE.flight - 0.1, FINALE.flight + 0.5, f);
            W.speed = 0;
            W.animate(dt, f > FINALE.flight ? 'cheer' : 'idle');
            if (f >= FINALE.dur) this.finishRun();
        } else if (this.doneOpen) {
            W.animate(dt, this.won ? 'cheer' : 'idle');
            if (this.won) {
                this.showTick(dt, true);
                // o castelo desliza para o lado (ou para cima, no retrato) livre do cartão
                const o = this.follow.override;
                if (o) o.look.lerp(this.stage.camera.aspect > 1.1 ? FINALE.sideLook : FINALE.lowLook, 1 - Math.exp(-2.5 * dt));
            }
        }
        this.follow.update(this.paused ? 0 : dt, W.x, W.y, W.z, W.heading, W.speed);
        this.companion.update(dt, time, W, target);
        if (compass) this.guide.update(this.stage.camera, W.x, W.z, compass);
        else this.guide.hide();

        // luz do castelo: cresce com as estrelas (amortecida)
        this.glow += (this.glowTarget - this.glow) * (1 - Math.exp(-1.5 * dt));
        const K = this.kingdom;
        K.setGlow(this.glow);
        K.castle.setStar(this.starK);
        const P = this.stage.pipeline.params;
        P.fade = 1;
        P.exposure = this.exposure * (1 - 0.12 * this.glow);
        this.shadowFocus.set(W.x, W.y, W.z);
    }

    /** Som, HUD e tranco para o que aconteceu neste quadro da corrida. */
    runTick(dt, time, ev) {
        const r = this.run;
        if (ev.dust) this.audio.dust(r.chain);
        if (ev.kill || ev.cut) {
            this.audio.fx('kill');
            navigator.vibrate?.(18);
        }
        if (ev.kill) this.pop(`+${KILL_TIME * ev.kill} s`);
        if (ev.hit) {
            this.audio.fx('hit');
            this.follow.shake = 1;
            this.pop('−3 s', true);
            navigator.vibrate?.(70);
        }
        if (r.running && !r.over) this.audio.groove(Math.min(1, r.chain / 48));
        this.updateRunHud();
        if (ev.timeUp) this.failRun();
    }

    show(sel) {
        const el = document.querySelector(sel);
        if (el) el.hidden = false;
    }

    hide(sel) {
        const el = document.querySelector(sel);
        if (el) el.hidden = true;
    }

    /** API de depuração (?debug=1). */
    debugApi() {
        const self = this;
        window.__lab = {
            app: this,
            /** Pula para o tempo t da abertura, simulando os 7 s anteriores de efeitos. */
            seek(t, hold = true) {
                if (self.state === 'menu') self.start();
                self.magic.reset();
                self.setState('intro');
                self.cine.mode = 'intro';
                self.cine.controls.enabled = false;
                const t0 = Math.max(0, t - 7);
                while (self.magic.cueIndex < CUES.length && CUES[self.magic.cueIndex][0] < t0) self.magic.cueIndex++;
                for (let s = t0; s < t; s += 1 / 30) {
                    self.cine.apply(s);
                    self.magic.intro(s, 1 / 30, FAIRY);
                    self.magic.update(1 / 30, s, self.stage.camera);
                }
                self.cine.t = t;
                self.cine.apply(t);
                self.hold = hold;
                if (hold) {
                    // congela o tempo da abertura (os efeitos seguem)
                    const tick = self.cine.tick.bind(self.cine);
                    self.cine.tick = (dt) => { tick(0); };
                }
                return t;
            },
            /** Órbita livre em (azimute°, elevação°, distância). */
            orbit(az, el, dist) {
                delete self.cine.tick;
                if (self.state === 'menu') self.start();
                self.skip();
                self.setState('orbit');
                const c = self.cine.controls;
                c.autoRotate = false;
                const a = (az * Math.PI) / 180;
                const e = (el * Math.PI) / 180;
                self.stage.camera.position.set(c.target.x + Math.sin(a) * Math.cos(e) * dist, c.target.y + Math.sin(e) * dist, c.target.z + Math.cos(a) * Math.cos(e) * dist);
                c.update();
                return 1;
            },
            /** Entra no passeio; com (x, z) teleporta a princesa. */
            explore(x, z, heading = 0) {
                if (self.state !== 'explore') self.startExplore();
                if (x != null) {
                    self.walker.spawn(x, z, heading);
                    self.follow.snap(self.walker.x, self.walker.y, self.walker.z, heading);
                }
                return { x: self.walker.x, y: self.walker.y, z: self.walker.z };
            },
            /**
             * Robô que corre a noite a 60 Hz, sem desenhar: segue o traçado, pula espinheiros e usa o impulso nas
             * sombras. `skill` ∈ [0, 1] = fração dos obstáculos a que reage. Devolve tempos, tropeços e pontos.
             */
            route(night = 1, skill = 1, start = 0) {
                if (self.state !== 'explore') self.startExplore();
                self.enterExplore(true, night, start);
                const { walker: W, run: r, track, shards } = self;
                const dt = 1 / 60;
                const p = { x: 0, z: 0, tx: 0, tz: 0 };
                const move = { x: 0, y: 1, jump: false, dash: false };
                const reacts = new Map();
                const will = (o) => {
                    if (!reacts.has(o)) reacts.set(o, Math.random() < skill);
                    return reacts.get(o);
                };
                const stars = [];
                let t = 0;
                let min = Infinity;
                let end = 'parou';
                while (t < 150) {
                    const back = shards.next();
                    const aim = track.at(back && back.s < r.s + 5 ? back.s : r.s + 5, p);
                    move.jump = W.grounded && r.brambles.some((b) => b.on && b.s > r.s && b.s - r.s < 2.6 && will(b));
                    move.dash = r.shadows.some((h) => h.on && Math.hypot(h.x - W.x, h.z - W.z) < 5 && will(h));
                    W.update(dt, move, Math.atan2(W.x - aim.x, W.z - aim.z), r.boost);
                    const ev = r.update(dt, t, W);
                    t += dt;
                    min = Math.min(min, r.time);
                    if (ev.timeUp) { end = 'meia-noite'; break; }
                    const hit = shards.update(dt, t, W.x, W.y, W.z);
                    if (!hit) continue;
                    stars.push(+t.toFixed(1));
                    if (hit.final) { end = 'portão'; break; }
                    r.addStar();
                }
                const done = r.finish();
                self.magic.reset();
                return JSON.stringify({ night, end, t: +t.toFixed(1), left: +done.left.toFixed(1), min: +min.toFixed(1), stars, hits: r.hits, kills: r.kills, dust: `${r.got}/${r.total}`, chain: r.bestChain, score: r.score, s: +r.s.toFixed(0), at: [W.x, W.y, W.z].map((v) => +v.toFixed(1)) });
            },
            stats() {
                const s = self.stage.stats();
                return JSON.stringify({ ...s, reflected: !!self.reflected, sparks: self.magic.sp.n });
            },
            /** Histograma de luminância do quadro: % de pixels ≥ 250, ≥ 235 e média (0–255). */
            histogram() {
                self.stage.render(0);
                const c = document.createElement('canvas');
                c.width = 320;
                c.height = 180;
                const g = c.getContext('2d');
                g.drawImage(self.canvas, 0, 0, 320, 180);
                const d = g.getImageData(0, 0, 320, 180).data;
                let hot = 0;
                let warm = 0;
                let sum = 0;
                for (let i = 0; i < d.length; i += 4) {
                    const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
                    sum += l;
                    if (l >= 250) hot++;
                    if (l >= 235) warm++;
                }
                const n = d.length / 4;
                return JSON.stringify({ pct250: +(100 * hot / n).toFixed(2), pct235: +(100 * warm / n).toFixed(2), mean: +(sum / n).toFixed(1) });
            }
        };
    }
}

new CasteloEstelar();
