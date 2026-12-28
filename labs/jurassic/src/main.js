/**
 * Jurassic — laço principal, câmeras e diário de campo.
 *
 * Palco: `shared/gfx/stage.js` (céu físico, sol com sombra em cascata, pós com
 * AO, névoa de altura, DOF e grade de cor). Mundo em world.js, construções em
 * structures.js, fauna em dinosaurs.js, veículo em jeep.js, efeitos em fx.js.
 *
 * REGRAS DO JOGO
 *   • Dirija pela ilha; a menos de `observe` metros de uma espécie, segure
 *     E / botão direito / "observar" por `log` segundos para catalogá-la.
 *   • Seis espécies catalogadas = diário completo (vitória).
 *   • Entre as espécies em alcance, a que ainda falta no diário tem prioridade
 *     (estar perto de um já catalogado não "rouba" a observação); quem já está
 *     na mira continua valendo até 1,2 × `observe` (histerese na borda).
 *   • A seta-guia aponta o exemplar mais próximo de uma espécie que ainda falta:
 *     ângulo = rumo até o animal − rumo da câmera (as duas medidas em XZ).
 *   • O rex persegue quem para junto ao vão rompido da cerca ou entra no
 *     paddock, por no máximo 12 s (depois desiste e volta). Antes de morder ele
 *     TRAVA e avisa (HUD "bote", ~0,6 s); a mordida tira 1 de 3 pontos de
 *     integridade, empurra o jipe (knockback) e dá 2,5 s de invulnerabilidade.
 *     Integridade 0 = turno encerrado. Em "Jogar de novo" o rex volta ao paddock.
 *   • Onboarding: três dicas curtas (acelerar → seguir a seta/coluna de luz →
 *     segurar observar); some sozinho e não volta depois do 1º registro.
 *
 * ESTADOS (todos com saída): carregando → menu → jogo ⇄ pausa (Continuar,
 *   Reiniciar, Portão) → vitória | fim de turno → Jogar de novo | Portão.
 *   Aba oculta, janela sem foco ou Esc (perde o pointer lock) → pausa.
 *   Carregamento: após 40 s aparece "Recarregar"; erro no quadro é registrado
 *   uma vez e o laço segue.
 *
 * CÂMERAS (tecla C): perseguição · perseguição alta · capô.
 *   Perseguição: o rumo da câmera ψc persegue o rumo do jipe com
 *     ψc += wrap(ψ_alvo − ψc)·(1 − e^(−3,2·dt)),  ψ_alvo = ψ + 0,5·ângulo de deriva
 *   (derrapando, a câmera mostra o carro de lado como nos jogos de rally); a posição
 *   segue com mola exponencial (horizontal λ = 7, vertical λ = 3,5 para não sacudir
 *   nos buracos), recua 0,08 s·v e abre o fov até +7° na máxima. Sem mexer o
 *   mouse por 1,8 s, a órbita manual volta para trás do jipe.
 *   Observando: binóculo — a câmera sobe ao teto do jipe, mira o animal e fecha
 *   o campo:  fov = clamp(2·atan(1,1·tamanho / d); 9°; 46°)  com foco (DOF) em d.
 * TREMOR: cada passo pesado soma  peso / (1 + (d/12)²)  e decai com e^(−6·t).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage } from '../../shared/gfx/stage.js';
import { clamp, damp, smoothstep } from '../../shared/gfx/core.js';
import { STORAGE_KEY, QUALITY, CAMERA, WORLD, SPECIES, DAY_STOPS, REX, JEEP } from './config.js?v=23';
import { Input } from './input.js?v=24';
import { bindAdventurePad } from '../../shared/game-keyboard.js?v=2';
import { ParkAudio } from './audio.js?v=24';
import { Hud } from './hud.js?v=24';
import { World } from './world.js?v=26';
import { Jeep } from './jeep.js?v=25';
import { spawnDinosaurs } from './dinosaurs.js?v=23';
import { buildStructures } from './structures.js?v=23';
import { createParticles, createRain, createPuddles, createBeacon } from './fx.js?v=23';
import { wrapPi } from './utils.js?v=23';

const DEBUG = new URLSearchParams(location.search);
const nextTask = () => new Promise((r) => setTimeout(r, 0));
/** Amortece um ângulo pelo caminho curto (sem dar a volta em ±π). */
const dampAngle = (a, b, lambda, dt) => wrapPi(a + wrapPi(b - a) * (1 - Math.exp(-lambda * dt)));

class Game {
    constructor() {
        this.hud = new Hud();
        this.canvas = document.getElementById('scene');
        this.settings = this.loadSettings();
        this.state = 'loading';
        this.elapsed = 0;
        this.tod = 0;
        this.rain = false;
        this.wet = 0;
        this.rainAmount = 0;
        this.logged = new Set();
        this.observeT = 0;
        this.observeTarget = null;
        this.camYaw = 0;
        this.camPitch = CAMERA.defaultPitch;
        this.camDist = CAMERA.distance;
        this.camMode = 0;
        this.hudAccum = 0;
        this.radioAcc = 0;
        this.shake = 0;
        this.flash = 0;
        this.nextBolt = 6;
        this.thunderIn = -1;
        this.night = 0;
        this.hideUi = false;
        this.touch = matchMedia('(pointer: coarse)').matches;
        this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.zoom = 0;
        this.sparkAcc = 0;
        this._look = new THREE.Vector3();
        this._cam = new THREE.Vector3();
        this._wanted = new THREE.Vector3();
        this._v = new THREE.Vector3();
        this.camHeading = 0;
        this.lookIdle = 9;
        this.hull = REX.hull;
        this.iframes = 0;
        this.coachStep = 0;
        this.coachT = 0;
        this.frameErrors = 0;
        this._frustum = new THREE.Frustum();
        this._projView = new THREE.Matrix4();
        this.tramplers = Array.from({ length: 8 }, () => ({ x: 0, y: -999, z: 0, radius: 0.1 }));
        this.ctx = {
            jeep: null, jeepHead: null, camera: null, playing: false,
            jeepDist: (d) => Math.hypot(d.position.x - this.jeep.x, d.position.z - this.jeep.z),
            frustum: null,
            onStep: (d, p, w) => this._step(d, p, w),
            onRoar: (d, k) => this._roar(d, k),
            onWindup: (d) => this._windup(d),
            onBite: (d) => this._bite(d)
        };
    }

    loadSettings() {
        const fallback = { quality: 'auto', volume: 70, muted: false, coached: false };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const s = raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
            if (s.quality === 'ultra') s.quality = 'high';
            return s;
        } catch {
            return fallback;
        }
    }

    saveSettings() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch { /* privado */ }
    }

    async init() {
        // nada de loading infinito: após 40 s oferece recarregar (o carregamento segue)
        const watchdog = setTimeout(() => this.hud.showLoadingStuck(), 40000);
        document.querySelectorAll('[data-reload]').forEach((b) => b.addEventListener('click', () => location.reload()));
        try {
            await this._init();
        } finally {
            clearTimeout(watchdog);
        }
    }

    async _init() {
        this.hud.setLoading(0.04, 'Acendendo os geradores…');
        await document.fonts?.load('700 48px Barlow').catch(() => {});
        const choice = DEBUG.get('tier') || this.settings.quality;
        const stage = createStage({
            canvas: this.canvas, tier: QUALITY[choice] ? choice : 'auto', preset: DAY_STOPS[0].preset, fov: 50, near: 0.3
        });
        if (!stage) {
            this.hud.showError('Não foi possível criar o contexto WebGL 2.');
            return;
        }
        this.stage = stage;
        this.scene = stage.scene;
        this.camera = stage.camera;
        this.quality = QUALITY[stage.tier];
        this.ctx.camera = this.camera;

        const progress = (p, text) => this.hud.setLoading(p, text);
        this.world = await World.create(stage, this.quality, progress);
        progress(0.5, 'Concretando o portal e as cercas…');
        await nextTask();
        this.park = buildStructures(this.world, stage);

        progress(0.56, 'Despertando os dinossauros…');
        this.dinos = await spawnDinosaurs(this.scene, this.world, this.quality, (p) => progress(0.56 + p * 0.26));
        progress(0.84, 'Abastecendo a Unidade 4…');
        await nextTask();
        this.jeep = new Jeep(this.scene, this.quality);
        // Peça opcional do Blender, uma malha com pigmentos por vértice.
        new GLTFLoader().loadAsync('assets/expedition.glb').then(({ scene }) => {
            this.jeep.body.add(scene);
        }).catch(error => console.warn('Acessório indisponível', error));
        this.jeep.reset(WORLD.spawn, this.world);
        this.ctx.jeep = this.jeep;
        this.ctx.jeepHead = this.jeep.head;

        this.fx = createParticles(this.quality.particles, this.quality.burst);
        this.rainFx = createRain(this.quality.rain);
        this.puddles = createPuddles(this.world, this.quality.puddles);
        this.beacon = createBeacon();
        this.scene.add(this.fx.object, this.rainFx.object, this.puddles.object, this.beacon.object);

        this.input = new Input(this.canvas);
        bindAdventurePad(this, { observe: 0, handbrake: 1, lights: 2 });
        this.audio = new ParkAudio();
        stage.onTier((t) => this.world.setTier(t));
        this.world.setTier(stage.tier);

        this._bindUi();
        this._bindTouch();
        this._applyAtmosphere();
        // faróis já acesos na compilação: evita o tranco de recompilar materiais ao abrir o portão
        this.jeep.setLights(true, this.night);

        progress(0.9, 'Carregando plantas e rochas…');
        await Promise.race([Promise.all([this.world.ready, this.park.ready]), new Promise((r) => setTimeout(r, 12000))]);
        progress(0.96, 'Compilando a luz da manhã…');
        this._heroCamera(0);
        this.world.update(0.016, 0, this.camera, this.tramplers);
        // a compilação dos shaders pode demorar em GPUs fracas; não segura o menu para sempre
        await Promise.race([stage.warmup(), new Promise((r) => setTimeout(r, 15000))]);

        this.hud.el.qualitySelect.value = this.settings.quality;
        this.hud.el.volumeSlider.value = String(this.settings.volume);
        this.hud.setVolumeLabel(this.settings.volume);
        this.hud.setMuted(this.settings.muted);
        // aba oculta ou janela sem foco: pausa o turno (o palco já para de desenhar)
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
        window.addEventListener('blur', () => this.pause());
        this.hud.setLoading(1, 'O portão está aberto.');
        this.hud.hideLoading();
        this.hud.showMenu(true);
        this.state = 'menu';
        this.hud.setState('menu');
        stage.start((dt, t) => {
            try {
                this._frame(dt, t);
            } catch (err) {
                // um erro num quadro não pode congelar o jogo: registra (pouco) e segue
                if (this.frameErrors++ < 3) console.error(err);
            }
        });
        if (DEBUG.has('debug') || DEBUG.has('test')) this._debug();
    }

    _bindUi() {
        this.hud.el.qualitySelect.addEventListener('change', () => {
            this.settings.quality = this.hud.el.qualitySelect.value;
            this.saveSettings();
            // sombra, pós e grama mudam na hora; selva e fauna no próximo carregamento
            if (QUALITY[this.settings.quality]) {
                this.stage.setTier(this.settings.quality);
                this.world.setTier(this.settings.quality);
            }
        });
        this.hud.el.volumeSlider.addEventListener('input', () => {
            this.settings.volume = Number(this.hud.el.volumeSlider.value);
            this.hud.setVolumeLabel(this.settings.volume);
            this.audio.setVolume(this.settings.volume / 100);
            this.saveSettings();
        });
        const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
        on('startButton', () => this.start());
        document.getElementById('pauseJournal').addEventListener('click', (event) => {
            const id = event.target.closest('[data-track]')?.dataset.track;
            if (!id || this.logged.has(id)) return;
            this.trackId = this.trackId === id ? null : id;
            this.hud.showJournal('pause', this.logged, this.trackId);
            document.querySelector(`[data-track="${id}"]`).focus({ preventScroll: true });
        });
        on('resumeButton', () => this.resume());
        on('pauseMenuButton', () => this.toMenu());
        on('restartButton', () => this.start());
        on('retryButton', () => this.start());
        on('caughtMenuButton', () => this.toMenu());
        on('replayButton', () => this.start());
        on('victoryMenuButton', () => this.toMenu());
        this.hud.el.soundButton.addEventListener('click', (e) => {
            this.toggleMute();
            if (e.detail) this.hud.el.soundButton.blur(); // senão o Espaço aciona o botão em vez do freio
        });
        const togglePause = () => {
            if (this.state === 'play') this.pause();
            else if (this.state === 'pause') this.resume();
        };
        this.hud.el.pauseButton.addEventListener('click', togglePause);
        this.input.on('pause', togglePause);
        this.input.on('mute', () => this.toggleMute());
        this.input.on('camera', () => { this.camMode = (this.camMode + 1) % 3; });
        this.input.on('lights', () => this.jeep.setLights(!this.jeep.lightsOn, this.night));
        this.input.on('tod', () => this.setTod((this.tod + 1) % DAY_STOPS.length));
        this.input.on('rain', () => this.setRain(!this.rain));
        this.input.on('hud', () => {
            this.hideUi = !this.hideUi;
            this.hud.showHud(this.state === 'play' && !this.hideUi);
        });
        this.input.on('pointerdown', () => {
            if (this.state === 'play') this.input.requestLock();
        });
        this.input.on('confirm', () => {
            if (this.state === 'menu') this.start();
        });
        // Esc tira o pointer lock antes de o keydown chegar: perder a trava no meio do turno pausa
        this.input.on('unlock', () => {
            if (this.state === 'play' && !this.touch) this.pause();
        });
        this.input.on('reset', () => this._resetTouchUi());
    }

    _bindTouch() {
        const stick = document.getElementById('moveStick');
        const knob = document.getElementById('moveKnob');
        const look = document.getElementById('lookZone');
        const observe = document.getElementById('btnObserve');
        if (!stick) return;
        const bindStick = (el, setter) => {
            let pid = null;
            const go = (e) => {
                const t = [...e.changedTouches].find((x) => x.identifier === pid);
                if (!t) return;
                const r = el.getBoundingClientRect();
                const x = ((t.clientX - r.left) / r.width) * 2 - 1;
                const y = ((t.clientY - r.top) / r.height) * 2 - 1;
                setter(x, y);
                if (knob && el === stick) knob.style.transform = `translate(${clamp(x, -1, 1) * 22}px, ${clamp(y, -1, 1) * 22}px)`;
            };
            el.addEventListener('touchstart', (e) => {
                if (pid !== null) return;
                pid = e.changedTouches[0].identifier;
                go(e);
                e.preventDefault();
            }, { passive: false });
            el.addEventListener('touchmove', (e) => { go(e); e.preventDefault(); }, { passive: false });
            const end = (e) => {
                if (e && ![...e.changedTouches].some(t => t.identifier === pid)) return;
                pid = null;
                setter(0, 0);
                if (knob && el === stick) knob.style.transform = '';
            };
            el.addEventListener('touchend', end);
            el.addEventListener('touchcancel', end);
            window.addEventListener('blur', () => end());
        };
        bindStick(stick, (x, y) => {
            this.input.touchMove.x = clamp(x, -1, 1);
            this.input.touchMove.y = clamp(-y, -1, 1);
        });
        bindStick(look, (x, y) => {
            this.input.touchLook.x = clamp(x, -1, 1);
            this.input.touchLook.y = clamp(y, -1, 1);
        });
        if (observe) LabControls.hold(observe, down => this.input.controls.set('observe', observe, down));
    }

    /** Solta o direcional na tela (ex.: a janela perdeu o foco no meio de um toque). */
    _resetTouchUi() {
        const knob = document.getElementById('moveKnob');
        if (knob) knob.style.transform = '';
    }

    // ───────────────────────────── estados ─────────────────────────────

    start() {
        this.logged.clear();
        this.trackId = null;
        this.hud._fillCatalog();
        this.elapsed = 0;
        this.observeT = 0;
        this.observeTarget = null;
        this.camMode = 0;
        this.camYaw = 0;
        this.camPitch = CAMERA.defaultPitch;
        this.camDist = CAMERA.distance;
        this.shake = 0;
        this.zoom = 0;
        this.hull = REX.hull;
        this.iframes = 0;
        this.lookIdle = 9;
        this.coachStep = this.settings.coached ? 3 : 0;
        this.coachT = 0;
        this.hud.setHull(this.hull, REX.hull);
        this.hud.setCoach('');
        this.jeep.reset(WORLD.spawn, this.world);
        this.jeep.setLights(this.night > 0.4 || this.rain || this.tod === 0, this.night);
        this._snapCamera();
        this._resetRex();
        this.park.closeGate(true);
        this.park.openGate();
        this.hud.hideCaught();
        this.hud.hideVictory();
        this.hud.setThreat(0);
        this.hud.setObserve(0, false);
        this.hud.setPrompt('');
        this.hud.showMenu(false);
        this.hud.showPause(false);
        this.hud.showHud(!this.hideUi);
        this.hud.showTouch(matchMedia('(pointer: coarse)').matches);
        this.hud.setRain(this.rain);
        this.hud.setTod(DAY_STOPS[this.tod].label);
        this.hud.setRadio('Central para Unidade 4: portão liberado. Seis espécies no circuito de hoje.');
        this.state = 'play';
        this.hud.setState('play');
        this.input.enabled = true;
        this.audio.setVolume(this.settings.volume / 100);
        this.audio.setEnabled(!this.settings.muted);
        this.audio.resume();
        this.input.requestLock();
    }

    /** Rex de volta ao centro do paddock, calmo (depois de uma captura ele estaria colado no jipe). */
    _resetRex() {
        const rex = this.dinos.trex;
        const P = WORLD.paddock;
        rex.caught = false;
        rex.state = 'patrol';
        rex.timer = 0;
        rex.chaseT = 0;
        rex.calm = 0;
        rex.threat = 0;
        rex.bit = false;
        rex.returnT = 0;
        rex.detour.t = 0;
        rex.roarCool = 8;
        rex.position.set(P.x - 6, this.world.heightAt(P.x - 6, P.z + 3), P.z + 3);
        rex.target.x = P.x;
        rex.target.z = P.z;
    }

    pause() {
        if (this.state !== 'play') return;
        this.state = 'pause';
        this.audio.idle();
        this.hud.setState('pause');
        this.hud.showJournal('pause', this.logged, this.trackId);
        this.hud.showPause(true);
        // solta o binóculo: com a pausa o botão de observar pode nunca receber o "soltar"
        this.input.controls.clear();
        this.input.observeHeld = false;
        this.input.touchMove.x = this.input.touchMove.y = 0;
        this.input.touchLook.x = this.input.touchLook.y = 0;
        this._resetTouchUi();
        this.hud.setDossier(null, false);
        this.hud.setObserve(0, false);
        this.input.exitLock();
    }

    resume() {
        if (this.state !== 'pause') return;
        this.hud.showPause(false);
        this.state = 'play';
        this.hud.setState('play');
        this.input.requestLock();
    }

    toMenu() {
        this.input.exitLock();
        this.hud.setThreat(0);
        this.hud.setShake(false);
        this.hud.setCoach('');
        this.hud.hideCaught();
        this.hud.hideVictory();
        this.hud.showPause(false);
        this.hud.showHud(false);
        this.hud.setDossier(null, false);
        this.hud.showMenu(true);
        this.park.closeGate();
        this.state = 'menu';
        this.hud.setState('menu');
    }

    toggleMute() {
        this.settings.muted = !this.settings.muted;
        this.audio.setEnabled(!this.settings.muted);
        this.hud.setMuted(this.settings.muted);
        this.saveSettings();
        if (!this.settings.muted) this.audio.resume();
    }

    setTod(i) {
        this.tod = i;
        this._applyAtmosphere();
        this.hud.setTod(DAY_STOPS[i].label);
        if (this.jeep) this.jeep.setLights(this.jeep.lightsOn || this.night > 0.5, this.night);
    }

    setRain(on) {
        this.rain = on;
        this._applyAtmosphere();
        this.hud.setRain(on);
        this.nextBolt = 3;
    }

    /** Hora + clima → preset do palco. Chuva usa 'tempestade' mantendo a hora. */
    _applyAtmosphere() {
        const stop = DAY_STOPS[this.tod];
        const st = this.stage;
        st.setPreset(this.rain ? 'tempestade' : stop.preset, { keepHour: true });
        st.setTimeOfDay(stop.hour);
        const p = st.pipeline.params;
        if (!this.rain && stop.preset === 'neblina-floresta') {
            // névoa úmida de manhã, mas rala o bastante para ver um braquiossauro a 80 m
            p.fogDensity = 0.016;
            p.fogFalloff = 0.07;
            p.haze = 0.0022;
        }
        if (this.rain) {
            p.fogDensity = 0.011;
            p.haze = 0.0032;
        }
        if (!this.rain && stop.preset === 'entardecer') {
            // sol baixo: sem reforço a sombra da mata fecha em preto
            st.fill.intensity = Math.max(st.fill.intensity, 0.55);
            st.scene.environmentIntensity *= 1.5;
        }
        if (st.sky.sunDir.y < 0) {
            // noite: luar fraco + preenchimento, para a mata não virar silhueta preta (mais ainda sob chuva)
            st.fill.intensity = Math.max(st.fill.intensity, this.rain ? 1.3 : 0.85);
            st.scene.environmentIntensity *= this.rain ? 2.2 : 1.3;
        }
        p.dofRange = 0;
        this.night = 1 - smoothstep(-0.08, 0.14, st.sky.sunDir.y);
        this.baseExposure = p.exposure;
        this.baseFill = st.fill.intensity;
    }

    // ───────────────────────────── eventos ─────────────────────────────

    /** Passo pesado: poeira no pé, baque e tremor. */
    _step(d, p, weight) {
        const dist = Math.hypot(p.x - this.camera.position.x, p.z - this.camera.position.z);
        const k = weight / (1 + (dist / 12) ** 2);
        this.shake = Math.min(1, this.shake + k * 0.9);
        this.audio.thud(Math.min(1, k * 1.6));
        const wet = this.wet;
        const n = Math.round(3 + weight * 5);
        const g = this.world.heightAt(p.x, p.z);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.283;
            const s = 0.4 + Math.random() * 1.2 * (0.5 + weight);
            const c = 0.5 - wet * 0.25;
            this.fx.emit(p.x + Math.cos(a) * 0.3, g + 0.15, p.z + Math.sin(a) * 0.3, Math.cos(a) * s, 0.5 + Math.random() * 0.8, Math.sin(a) * s,
                c * 1.15, c, c * 0.8, 0.2 + weight * 0.14, 0.5 + weight * 0.6, 1.6 + weight * 1.8, 1.3 + Math.random() * 0.9, -0.15, 1.6);
        }
    }

    _roar(d, k) {
        const dist = this.ctx.jeepDist(d);
        const near = clamp(1.4 - dist / 60, 0.15, 1.3);
        this.audio.roar(k * near);
        this.shake = Math.min(1, this.shake + 0.45 * near * k);
        if (this.state === 'play' && dist < 60) this.hud.setRadio('Central: o rex está vocalizando. Fique longe do vão rompido, no lado sul do paddock.');
    }

    /** O rex travou para o bote: aviso sonoro e visual (dá ~0,6 s para reagir). */
    _windup(d) {
        this.audio.roar(0.8);
        this.shake = Math.min(1, this.shake + 0.25);
        this.hud.setThreat(2);
        try { navigator.vibrate?.(60); } catch { /* sem vibração */ }
    }

    /**
     * Mordida: −1 integridade, empurrão para longe do rex e invulnerabilidade.
     *   knockback: Δv = REX.knockback m/s na direção rex → jipe, com tranco de guinada ±1,2 rad/s
     */
    _bite(d) {
        if (this.state !== 'play' || this.iframes > 0) return;
        this.hull -= 1;
        this.iframes = REX.iframes;
        const dx = this.jeep.x - d.position.x;
        const dz = this.jeep.z - d.position.z;
        this.jeep.push(dx, dz, REX.knockback, (Math.random() < 0.5 ? -1 : 1) * 1.2);
        this.shake = 1;
        this.hud.setHull(Math.max(0, this.hull), REX.hull);
        this.hud.flashHit();
        this.audio.bump?.(1);
        this.audio.roar(1.2);
        try { navigator.vibrate?.([90, 40, 120]); } catch { /* sem vibração */ }
        if (this.hull <= 0) this._caught();
        else this.hud.setRadio(this.hull === 1
            ? 'Central: Unidade 4, o jipe não aguenta outra mordida! Saia daí!'
            : 'Central: mordida no para-lama! Acelere para longe do rex.');
    }

    _nearestDino() {
        // histerese: o animal que já está sendo observado continua válido até 1,2 × o raio
        // (sem isso ele "piscava" na borda do alcance e a barra de observação zerava)
        const cur = this.observeTarget;
        if (cur && !this.logged.has(cur.spec.id)
            && Math.hypot(cur.position.x - this.jeep.x, cur.position.z - this.jeep.z) < cur.spec.observe * 1.2) return cur;
        let best = null;
        let bestD = 1e9;
        for (const d of this.dinos.list) {
            const dist = Math.hypot(d.position.x - this.jeep.x, d.position.z - this.jeep.z);
            if (dist >= d.spec.observe) continue;
            // espécie que falta no diário vale como se estivesse 1 km mais perto
            const score = dist - (this.logged.has(d.spec.id) ? 0 : 1000);
            if (score < bestD) {
                bestD = score;
                best = d;
            }
        }
        return best;
    }

    /** Exemplar mais próximo de uma espécie que ainda falta (alvo da seta-guia). */
    _guideTarget() {
        if (this.logged.has(this.trackId)) this.trackId = null;
        let best = null;
        let bestD = 1e9;
        for (const d of this.dinos.list) {
            if (this.logged.has(d.spec.id) || (this.trackId && d.spec.id !== this.trackId)) continue;
            const dist = Math.hypot(d.position.x - this.jeep.x, d.position.z - this.jeep.z);
            if (dist < bestD) {
                bestD = dist;
                best = d;
            }
        }
        return best ? { d: best, dist: bestD } : null;
    }

    _updateGuide(t) {
        const g = this._guideTarget();
        this.guide = g;
        if (!g) {
            this.hud.setGuide(null);
            this.beacon.update(t, 0, 0, 0, 0);
            return;
        }
        // coluna de luz: aparece de longe, some quando o bicho já está à vista (e no binóculo)
        const fade = clamp((g.dist - g.d.spec.observe * 0.55) / 25, 0, 1) * (1 - this.zoom);
        const bx = g.d.position.x;
        const bz = g.d.position.z;
        this.beacon.update(t, bx, this.world.heightAt(bx, bz), bz, fade);
        this.camera.getWorldDirection(this._v);
        const heading = Math.atan2(this._v.x, this._v.z);
        const bearing = Math.atan2(g.d.position.x - this.jeep.x, g.d.position.z - this.jeep.z);
        const rel = Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading));
        const inRange = g.dist < g.d.spec.observe;
        this.hud.setGuide(g.d.spec.common, g.dist, rel, inRange, !!this.trackId);
    }

    _updateObserve(dt) {
        const near = this._nearestDino();
        const holding = this.input.observeHeld;
        if (near !== this.observeTarget) {
            this.observeTarget = near;
            this.observeT = 0;
        }
        this.hud.setObserveReady(!!near && !this.logged.has(near.spec.id));
        if (!near) {
            this.observeT = 0;
            this.hud.setPrompt('');
            this.hud.setDossier(null, false);
            return null;
        }
        const spec = near.spec;
        const done = this.logged.has(spec.id);
        this.hud.setPrompt(holding ? (done ? `${spec.common} — já está no diário` : `Observando ${spec.common}…`) : done ? `${spec.common} — já está no diário` : `${spec.common} aqui! ${this.touch ? 'Segure OBSERVAR' : 'Segure E (ou botão direito)'}`);
        if (!holding) {
            this.observeT = 0;
            this.hud.setObserve(0, false);
            this.hud.setDossier(spec, false);
            return null;
        }
        this.observeT += dt;
        this.hud.setObserve(done ? 1 : this.observeT / spec.log, true);
        this.hud.setDossier(spec, true);
        if (this.observeT >= spec.log && !done) {
            this.logged.add(spec.id);
            this.hud.setLogged(spec.id);
            this.hud.setRadio(`Muito bem! ${spec.common} no diário: ${this.logged.size} de 6.`);
            this.hud.celebrate(spec.id);
            this.audio.spark?.();
            if (this.logged.size >= SPECIES.length) this._win();
        }
        return near;
    }

    _win() {
        this.state = 'victory';
        this.audio.idle();
        this.hud.setState('victory');
        this.hud.showJournal('victory', this.logged, this.trackId);
        this.input.exitLock();
        this.hud.setThreat(0);
        this.hud.setShake(false);
        this.hud.showHud(false);
        this.hud.setDossier(null, false);
        this.hud.showVictory(`
            <span>Espécies <b>6/6</b></span>
            <span>Tempo <b>${this.hud.el.time.textContent}</b></span>
        `);
    }

    _caught() {
        this.state = 'caught';
        this.audio.idle();
        this.hud.setState('caught');
        this.hud.showJournal('caught', this.logged, this.trackId);
        this.input.exitLock();
        this.hud.setThreat(0);
        this.hud.showHud(false);
        this.hud.setDossier(null, false);
        this.hud.setShake(true);
        this.audio.roar(1.4);
        this.hud.showCaught(`
            <span>Espécies no diário <b>${this.logged.size}/6</b></span>
            <span>Tempo de turno <b>${this.hud.el.time.textContent}</b></span>
        `);
        setTimeout(() => this.hud.setShake(false), 900);
    }

    // ───────────────────────────── câmeras ─────────────────────────────

    /** Câmera do menu: órbita lenta sobre o lago, mirando o braquiossauro. */
    _heroCamera(t) {
        const b = this.dinos.list[0];
        const a = t * 0.045 + 0.7;
        const cx = b.position.x + Math.cos(a) * 30;
        const cz = b.position.z + Math.sin(a) * 30;
        this.camera.fov = 46;
        this.camera.updateProjectionMatrix();
        this.camera.position.set(cx, Math.max(this.world.heightAt(cx, cz) + 2.2, b.position.y + 3.4), cz);
        this.camera.lookAt(b.position.x, b.position.y + 7.6, b.position.z);
        this._cam.copy(this.camera.position);
    }

    _snapCamera() {
        const yaw = this.jeep.yaw;
        this.camHeading = yaw;
        this._cam.set(this.jeep.x - Math.sin(yaw) * CAMERA.distance, this.jeep.y + CAMERA.height, this.jeep.z - Math.cos(yaw) * CAMERA.distance);
        this._look.set(this.jeep.x + Math.sin(yaw) * CAMERA.lookAhead, this.jeep.y + CAMERA.lookY, this.jeep.z + Math.cos(yaw) * CAMERA.lookAhead);
        this.camera.position.copy(this._cam);
    }

    _camera(dt, t, observe) {
        const look = this.input.consumeLook();
        const moved = Math.abs(look.x) + Math.abs(look.y) > 0.01;
        this.lookIdle = moved ? 0 : this.lookIdle + dt;
        this.camYaw = wrapPi(this.camYaw - look.x * 0.0022);
        this.camPitch = clamp(this.camPitch - look.y * 0.002, CAMERA.pitchMin, CAMERA.pitchMax);
        this.camDist = clamp(this.camDist + this.input.consumeZoom() * 0.9, CAMERA.minDistance, CAMERA.maxDistance);
        const j = this.jeep;
        const sp = Math.abs(j.speed);
        // sem mexer o mouse/dedo por um tempo, a órbita manual volta para trás do jipe
        if (this.lookIdle > CAMERA.recenter && sp > 1.5) {
            this.camYaw = damp(this.camYaw, 0, 1.6, dt);
            this.camPitch = damp(this.camPitch, CAMERA.defaultPitch, 1.2, dt);
        }

        const p = this.stage.pipeline.params;
        this.zoom = damp(this.zoom, observe ? 1 : 0, 5, dt);
        const speedK = clamp(sp / JEEP.governor, 0, 1);
        let fov = (this.camMode === 2 ? 62 : this.camMode === 1 ? 46 : 52) + speedK * CAMERA.fovKick;

        // rumo suavizado: segue o chassi e, derrapando, metade do ângulo de deriva (vê o carro de lado)
        let headT = j.yaw;
        if (j.speed > 3) headT = j.yaw + wrapPi(Math.atan2(j.vx, j.vz) - j.yaw) * 0.5;
        this.camHeading = dampAngle(this.camHeading, headT, this.camMode === 2 ? 30 : CAMERA.headingLambda, dt);
        const jYaw = this.camHeading;

        if (observe) {
            // binóculo: do teto do jipe para o animal
            const f = observe.focus;
            this._wanted.set(j.x, j.y + 2.55, j.z);
            const d = this._wanted.distanceTo(f);
            const size = observe.flyer ? 7 : Math.max(observe.height, observe.length * 0.55);
            fov = clamp((2 * Math.atan((1.1 * size) / d) * 180) / Math.PI, 9, 46);
            this._look.lerp(f, 1 - Math.exp(-6 * dt));
            p.dofFocus = d;
            p.dofRange = d * 0.35 + 4;
            p.dofMax = 1;
            this._cam.lerp(this._wanted, 1 - Math.exp(-9 * dt));
        } else {
            p.dofRange = 0;
            const yaw = jYaw + this.camYaw;
            const m = this.camMode;
            const dist = (m === 1 ? this.camDist * 1.7 : this.camDist) + sp * 0.08;
            if (m === 2) {
                // capô: olho do motorista, um pouco acima do volante (preso ao chassi)
                const cy = j.yaw;
                this._wanted.set(j.x + Math.sin(cy) * 0.25 + Math.cos(cy) * 0.1, j.y + 1.86, j.z + Math.cos(cy) * 0.25 - Math.sin(cy) * 0.1);
                this._v.set(j.x + Math.sin(cy + this.camYaw) * 12, j.y + 1.5 - this.camPitch * 8, j.z + Math.cos(cy + this.camYaw) * 12);
            } else {
                const ahead = CAMERA.lookAhead + sp * 0.25;
                this._wanted.set(j.x - Math.sin(yaw) * dist, j.y + (m === 1 ? 7.4 : CAMERA.height) + this.camPitch * 7, j.z - Math.cos(yaw) * dist);
                this._v.set(j.x + Math.sin(jYaw) * ahead, j.y + CAMERA.lookY, j.z + Math.cos(jYaw) * ahead);
            }
            if (m !== 2) this._avoidFoliage(this._wanted);
            const ground = this.world.heightAt(this._wanted.x, this._wanted.z) + 1.1;
            if (this._wanted.y < ground) this._wanted.y = ground;
            if (m === 2) {
                this._cam.copy(this._wanted);
                this._look.lerp(this._v, 1 - Math.exp(-20 * dt));
            } else {
                // mola exponencial por eixo: firme no plano, macia na vertical
                const kh = 1 - Math.exp(-CAMERA.posLambda * dt);
                const kv = 1 - Math.exp(-CAMERA.heightLambda * dt);
                this._cam.x += (this._wanted.x - this._cam.x) * kh;
                this._cam.z += (this._wanted.z - this._cam.z) * kh;
                this._cam.y += (this._wanted.y - this._cam.y) * kv;
                if (this._cam.y < ground) this._cam.y = ground;
                this._look.lerp(this._v, 1 - Math.exp(-10 * dt));
            }
        }
        this.camera.fov = damp(this.camera.fov, fov, 6, dt);
        this.camera.updateProjectionMatrix();
        this.camera.position.copy(this._cam);
        // tremor: senos incomensuráveis (sem ruído branco, para não "vibrar" de quadro a quadro)
        const s = this.shake * this.shake * (observe ? 0.35 : 1) * (this.reducedMotion ? 0.3 : 1);
        if (s > 0.0005) {
            this.camera.position.x += Math.sin(t * 37.1) * 0.16 * s;
            this.camera.position.y += Math.sin(t * 43.7 + 1.3) * 0.22 * s;
            this.camera.position.z += Math.sin(t * 31.3 + 2.1) * 0.16 * s;
        }
        this.camera.lookAt(this._look);
    }

    /**
     * Tira a câmera de dentro das copas: sob uma frondosa ela desce para baixo dos
     * galhos (y ≤ base + 3·s); junto a cicas e samambaias é empurrada para fora do raio da planta.
     */
    _avoidFoliage(p) {
        const trees = this.world.trees;
        for (let i = 0; i < trees.length; i++) {
            const t = trees[i];
            if (t.species === 'palmeira') continue;
            const s = (t.s || 1) * 1.1;
            const R = t.species === 'carvalho' ? 6.2 * s : 2.7 * s;
            const dx = p.x - t.x;
            const dz = p.z - t.z;
            if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
            const d = Math.hypot(dx, dz);
            if (d >= R) continue;
            if (t.species === 'carvalho') {
                const top = t.y + 3.0 * s;
                if (p.y > top) p.y = top;
                if (d < 1.2) {
                    p.x = t.x + (dx / (d || 1)) * 1.2;
                    p.z = t.z + (dz / (d || 1)) * 1.2;
                }
            } else {
                p.x = t.x + (dx / (d || 1)) * R;
                p.z = t.z + (dz / (d || 1)) * R;
            }
        }
    }

    // ───────────────────────────── quadro ─────────────────────────────

    _weather(dt, t) {
        this.rainAmount = damp(this.rainAmount, this.rain ? 1 : 0, 0.9, dt);
        this.wet = clamp(this.wet + (this.rain ? dt / 8 : -dt / 25), 0, 1);
        const light = 0.25 + (1 - this.night) * 0.75 + this.flash * 1.5;
        this.rainFx.update(t, this.camera, this.rainAmount, light);
        this.puddles.update(this.wet);
        // relâmpago: clarão duplo (exposição + luz de preenchimento) e trovão atrasado
        if (this.rain) {
            this.nextBolt -= dt;
            if (this.nextBolt <= 0) {
                this.nextBolt = 7 + Math.random() * 12;
                this.flash = 1;
                this.thunderIn = 0.4 + Math.random() * 1.6;
            }
        }
        if (this.thunderIn > 0) {
            this.thunderIn -= dt;
            if (this.thunderIn <= 0) this.audio.thunder(0.9);
        }
        if (this.flash > 0 || this._flashOn) {
            this.flash = Math.max(0, this.flash - dt * 2.6);
            const f = this.flash * this.flash * (0.6 + 0.4 * Math.sin(t * 70));
            this.stage.pipeline.params.exposure = this.baseExposure * (1 + f * 1.4);
            this.stage.fill.intensity = this.baseFill + f * 2.2;
            this._flashOn = this.flash > 0;
        }
    }

    _effects(dt, t) {
        const j = this.jeep;
        const sp = Math.abs(j.speed);
        // lama/poeira nas rodas traseiras: taxa ∝ velocidade; na chuva vira respingo escuro e pesado
        if (sp > 2.5 && this.state === 'play') {
            const rate = (j.onRoad && this.wet < 0.2 ? 0.5 : 1.2) * sp * dt * 2.2;
            let n = Math.floor(rate + Math.random());
            const s = Math.sin(j.yaw);
            const c = Math.cos(j.yaw);
            const mud = this.wet > 0.25 || !j.onRoad;
            while (n-- > 0) {
                const side = Math.random() < 0.5 ? -1 : 1;
                const x = j.x + side * 0.82 * c - 1.35 * s;
                const z = j.z - side * 0.82 * s - 1.35 * c;
                const back = -(0.25 + Math.random() * 0.35) * j.speed;
                if (mud && this.wet > 0.25) {
                    this.fx.emit(x, j.y + 0.2, z, s * back + (Math.random() - 0.5) * 1.5, 1.5 + Math.random() * 2.5, c * back + (Math.random() - 0.5) * 1.5,
                        0.2, 0.15, 0.1, 0.75, 0.12, 0.1, 0.55 + Math.random() * 0.3, 9, 0.6);
                } else {
                    const k = mud ? 0.36 : 0.52;
                    this.fx.emit(x, j.y + 0.2, z, s * back * 0.3, 0.4 + Math.random() * 0.7, c * back * 0.3,
                        k * 1.2, k, k * 0.78, mud ? 0.3 : 0.16, 0.5, 2.6, 1.1 + Math.random() * 0.8, -0.2, 1.4);
                }
            }
        }
        // derrapagem: leque de terra nas rodas que escorregam (∝ deslizamento lateral)
        const slip = Math.abs(j.slip);
        if (slip > 1.6 && this.state === 'play') {
            let n = Math.min(3, Math.floor((slip - 1.2) * dt * 14 + Math.random()));
            const s = Math.sin(j.yaw);
            const c = Math.cos(j.yaw);
            const k = this.wet > 0.25 ? 0.24 : 0.5;
            while (n-- > 0) {
                const side = j.slip > 0 ? -1 : 1;
                const x = j.x + side * 0.82 * c + (Math.random() - 0.6) * 1.4 * s;
                const z = j.z - side * 0.82 * s + (Math.random() - 0.6) * 1.4 * c;
                this.fx.emit(x, j.y + 0.15, z, side * c * slip * 0.4, 0.5 + Math.random(), -side * s * slip * 0.4,
                    k * 1.15, k, k * 0.8, 0.28, 0.7, 2.4, 1 + Math.random() * 0.6, -0.15, 1.3);
            }
        }
        // faíscas no vão rompido da cerca
        this.sparkAcc -= dt;
        if (this.sparkAcc <= 0) {
            this.sparkAcc = 0.25 + Math.random() * 1.6;
            const pts = this.park.sparkPoints;
            const p = pts[Math.floor(Math.random() * pts.length)];
            if (p && p.distanceTo(this.camera.position) < 90) {
                for (let i = 0; i < 14; i++) {
                    this.fx.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5,
                        1.6, 1.9, 3.2, 1, 0.07, -0.03, 0.3 + Math.random() * 0.5, 9, 0.8, true);
                }
                this.park.sparkLight.position.copy(p);
                this.park.spark(1);
                if (p.distanceTo(this.camera.position) < 45) this.audio.spark();
            }
        }
        const day = 1 - this.night * 0.82;
        this.fx.material.uniforms.uLight.value.setScalar(day * (this.rain ? 0.7 : 1) + this.flash);
        this.fx.update(dt, this.canvas.clientHeight || 720, this.camera.fov);
    }

    _tramplers() {
        const tr = this.tramplers;
        tr[0].x = this.jeep.x;
        tr[0].y = this.jeep.y;
        tr[0].z = this.jeep.z;
        tr[0].radius = 2.4;
        let n = 1;
        const list = this.dinos.list;
        for (let i = 0; i < list.length && n < tr.length; i++) {
            const d = list[i];
            if (d.flyer || d.position.distanceToSquared(this.camera.position) > 3600) continue;
            tr[n].x = d.position.x;
            tr[n].y = d.position.y;
            tr[n].z = d.position.z;
            tr[n].radius = Math.max(1, d.length * 0.22);
            n++;
        }
        for (; n < tr.length; n++) tr[n].y = -999;
    }

    /** Dicas curtas no começo do primeiro turno (ver REGRAS: onboarding). */
    _coach(dt) {
        if (this.coachStep >= 3) return;
        this.coachT += dt;
        const g = this.guide;
        if (this.coachStep === 0) {
            this.hud.setCoach(this.touch ? 'Empurre o direcional para cima para acelerar' : 'Segure W (ou ↑) para acelerar · S freia e dá ré');
            if (Math.abs(this.jeep.speed) > 4 && this.coachT > 1.2) {
                this.coachStep = 1;
                this.coachT = 0;
            }
        } else if (this.coachStep === 1) {
            this.hud.setCoach(g ? `Siga a seta e a coluna de luz até o ${g.d.spec.common}` : '');
            if ((g && g.dist < g.d.spec.observe) || this.coachT > 25) {
                this.coachStep = 2;
                this.coachT = 0;
            }
        } else {
            // a dica de observar já está no aviso central; aqui só some quando registrar
            this.hud.setCoach('');
            if (this.logged.size > 0) {
                this.coachStep = 3;
                this.settings.coached = true;
                this.saveSettings();
            }
        }
    }

    _frame(dt, t) {
        const playing = this.state === 'play';
        this.ctx.playing = playing;
        this.shake *= Math.exp(-6 * dt);
        this.park.update(dt, t, this.night);
        this._weather(dt, t);

        if (playing) {
            this.elapsed += dt;
            this.iframes = Math.max(0, this.iframes - dt);
            this.jeep.update(dt, this.input, this.world, this.wet);
            // batida: tremor e som proporcionais à velocidade normal do impacto
            const imp = this.jeep.impact;
            if (imp > 1.5) {
                const k = clamp((imp - 1.5) / 8, 0, 1);
                this.shake = Math.min(1, this.shake + k * 0.8);
                this.audio.bump?.(k);
                if (k > 0.5) this.hud.flashHit();
            }
            this.jeep.impact = 0;
        } else this.jeep.idle(dt);

        // frustum do quadro (dinossauros fora da tela congelam o esqueleto)
        this._projView.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
        this._frustum.setFromProjectionMatrix(this._projView);
        this.ctx.frustum = this._frustum;
        if (this.state !== 'pause') this.dinos.update(dt, t, this.ctx);

        let observe = null;
        if (this.state === 'play') { // a mordida acima pode ter encerrado o turno
            observe = this._updateObserve(dt);
            if (!observe) this.hud.setObserve(0, false);
        }
        if (this.state === 'menu') this._heroCamera(t);
        else this._camera(dt, t, observe);

        this._effects(dt, t);
        this._tramplers();
        this.world.update(dt, t, this.camera, this.tramplers);

        if (this.state !== 'play') {
            if (this.state !== 'pause') this.beacon.update(t, 0, 0, 0, 0);
            return;
        }
        const rex = this.dinos.trex;
        const rexDist = this.ctx.jeepDist(rex);
        const threat = rex.threat || 0;
        this.hud.setShake(threat > 0 && rexDist < 30);
        this.hud.setThreat(threat);
        this.radioAcc += dt;
        if (this.radioAcc > 28) {
            this.radioAcc = 0;
            this.hud.randomRadio();
        }
        this.hud.tickRadio(dt);
        this.audio.update(dt, this.jeep.speed, this.rain, false, this.jeep.rpm, Math.abs(this.jeep.throttle), this.jeep.slip);
        this.hudAccum += dt;
        if (this.hudAccum > 0.2) {
            this.hudAccum = 0;
            this.hud.setSpeed(Math.abs(this.jeep.speed) * 3.6, this.jeep.onRoad);
            this.hud.setGear(Math.abs(this.jeep.speed) < 0.3 && this.jeep.throttle === 0 ? 0 : this.jeep.gear);
            this.hud.setTime(this.elapsed);
            this.hud.setFps(Math.round(this.stage.fps));
        }
        this._updateGuide(t);
        this._coach(dt);
    }

    /** Atalhos de depuração (?debug=1): window.__lab. */
    _debug() {
        const g = this;
        window.__lab = {
            game: g,
            stats: () => g.stage.stats(),
            tp(x, z, yaw = 0) {
                g.jeep.reset({ x, z, yaw }, g.world);
                g.camYaw = 0;
                g._snapCamera();
            },
            /** Leva o jipe para perto da espécie `id` (a `dist` m, olhando para ela). */
            goto(id, dist = 18, ang = 0) {
                const d = g.dinos.list.find((x) => x.id === id);
                const x = d.position.x + Math.cos(ang) * dist;
                const z = d.position.z + Math.sin(ang) * dist;
                this.tp(x, z, Math.atan2(d.position.x - x, d.position.z - z));
                return [Math.round(x), Math.round(z)];
            },
            observe(on) { g.input.observeHeld = on; },
            tod: (i) => g.setTod(i),
            rain: (on) => g.setRain(on),
            cam: (m) => { g.camMode = m; },
            /** Câmera livre: desliga a do jogo até free(false). */
            free(x, y, z, tx, ty, tz, fov = 45) {
                if (x === false) {
                    g._camera = Game.prototype._camera;
                    return;
                }
                g._camera = () => {
                    g.camera.position.set(x, y, z);
                    g.camera.fov = fov;
                    g.camera.updateProjectionMatrix();
                    g.camera.lookAt(tx, ty, tz);
                };
            },
            dino: (id, n = 0) => g.dinos.list.filter((x) => x.id === id)[n],
            log(id) {
                g.logged.add(id);
                g.hud.setLogged(id);
                if (g.logged.size >= SPECIES.length) g._win();
            }
        };
    }
}

const game = new Game();
game.init().catch((err) => {
    console.error(err);
    document.getElementById('errorOverlay').hidden = false;
    document.getElementById('loadingOverlay').hidden = true;
});
