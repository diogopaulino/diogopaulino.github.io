/**
 * A Jornada do Anel — laço principal, capítulos e câmera de terceira pessoa.
 *
 * O palco (`gfx/stage.js`) cuida de renderer, céu físico, sol com sombra, pós
 * (AO, bloom, névoa de altura, raios, grade de cor) e resolução dinâmica; cada
 * capítulo troca a atmosfera com `stage.setPreset` e monta o próprio mundo.
 *
 * Câmera: `camera.js` (pivô suavizado, recentralização, colisão com chão,
 * colisores e a caixa das minas). Movimento e pulo: `player.js` + config.js.
 *
 * Nunca prender (regras de saída):
 *   carregamento     cada espera (texturas, modelos, impostores, aquecimento)
 *                    tem prazo (LOAD_TIMEOUT); falha ao montar → volta ao mapa
 *   queda/fora       −1 coração e volta ao último chão firme (trilha de 8 pontos)
 *   preso            pedindo movimento sem sair do lugar por 4 s → aviso;
 *                    8 s → volta ao caminho sozinho (também na pausa)
 *   pausa            Continuar · Recomeçar capítulo · Voltar ao caminho ·
 *                    Pular capítulo · Voltar ao mapa
 *   aba oculta/blur  pausa e solta todas as teclas
 *   progresso        salvo ao entrar em cada capítulo; o menu oferece "Continuar"
 *
 * Modo infantil (regras de perdão):
 *   vida            5 corações (invulnerável 1,4 s depois de cada golpe)
 *   cavaleiros      ao alcançar o portador perdem o rastro por 4 s (actors.js)
 *   queda na fenda  −1 coração e volta ao último chão firme (só derrota sem corações)
 *   fôlego          6 s sem dano → +1 coração, e mais um a cada 4 s
 *   centelhas       dez recolhidas recuperam um coração (sparks.js)
 *   derrota         "Continuar daqui" levanta o portador no último chão firme,
 *                   com a vida cheia e o avanço do capítulo mantido
 *   dica            30 s sem progresso → repete a dica do capítulo
 *   bússola         seta no HUD aponta para o objetivo do capítulo (guide.js)
 */

import * as THREE from 'three';
import { chapterNotes, readPage } from '../../shared/storybook.js';
import { createStage, PRESETS } from '../../shared/gfx/stage.js';
import { pickTier } from '../../shared/gfx/core.js';
import { preload } from '../../shared/gfx/assets.js';
import { CHAPTERS, PRELOAD, ATMOSPHERES, STORAGE_KEY, CAMERA, LOAD_TIMEOUT } from './config.js?v=44';
import { clamp, lerp, formatTime, wait, withTimeout } from './utils.js?v=41';
import { CameraRig } from './camera.js?v=44';
import { Input } from './input.js?v=44';
import { bindAdventurePad } from '../../shared/game-keyboard.js?v=2';
import { GameAudio } from './audio.js?v=42';
import { Hud, statsBlock } from './hud.js?v=44';
import { Player } from './player.js?v=44';
import { nearestInteractable } from './actors.js?v=44';
import { buildChapter } from './chapters.js?v=44';
import { BladeFX } from './blade.js?v=41';
import { Sparks } from './sparks.js?v=44';
import { halo } from './world.js?v=44';
import { Guide } from '../../shared/gfx/guide.js?v=1';
import { prepareCast } from './cast-detail.js?v=44';
import { addHorizon } from './horizon.js?v=44';

Object.assign(PRESETS, ATMOSPHERES);

const LOOK = new THREE.Vector3();
const CAM = new THREE.Vector3();
const TMP = new THREE.Vector3();
const DEBUG = new URLSearchParams(location.search).has('debug');
const ROUTE_VERSION = 6;
const ROUTE_4 = ['cove', 'shire', 'forest', 'town', 'ruins', 'vale', 'battle', 'pass', 'lake', 'mines', 'grove', 'river', 'summit', 'ambush'];
const LEGACY_ROUTES = {
    1: ['shire', 'forest', 'vale', 'mines', 'summit'],
    2: ['battle', ...ROUTE_4.slice(1, 6), ...ROUTE_4.slice(7)],
    3: ROUTE_4.slice(1),
    4: ROUTE_4,
    5: ['battle', ...ROUTE_4.slice(1, 6), ...ROUTE_4.slice(7, 12), 'ambush']
};
const MOVED_CHAPTERS = { cove: 'battle' };

class Game {
    constructor() {
        this.hud = new Hud();
        this.comboEl = document.getElementById('combo');
        this.roleEl = document.getElementById('roleLabel');
        this.bowAim = document.getElementById('bowAim');
        this.visionEl = document.getElementById('ringVision');
        this.attackButton = document.getElementById('btnAttack');
        this.guardButton = document.getElementById('btnGuard');
        this.canvas = document.getElementById('scene');
        this.settings = this.loadSettings();
        this.state = 'loading';
        this.chapterIndex = 0;
        this.time = 0;
        this.elapsed = 0;
        this.pages = 0;
        this.score = 0;
        this.caught = 0;
        this.kills = 0;
        this.introT = 0;
        this.fade = 1;
        this.fadeDir = -1;
        this.dialogue = null;
        this.hudAccum = 0;
        this.fpsAccum = 0;
        this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
        this.pendingChapter = 0;
        this.loadToken = 0;
        /** trilha de chão firme (mais recente no fim) para respawn de queda/preso */
        this.trail = [];
        this.stuck = { x: 0, z: 0, t: 0, warned: false };
        this.loopError = false;
        this.fadeEl = document.getElementById('fade');
        this.lastFade = -1;
        this.guide = new Guide(document.getElementById('guide'));
        this.skipEl = document.getElementById('skipButton');
        this.hintT = 0;
        /** Último chão firme (para a queda na fenda não ser derrota direta). */
        this.safe = { x: 0, z: 0, t: 0 };
        /** Progresso ao entrar no capítulo (o "Tentar de novo" volta para cá). */
        this.checkpoint = { pages: 0, score: 0, kills: 0, caught: 0, elapsed: 0, sparks: 0 };
        this.sparks = 0;
        /** tempo quase parado (s) logo depois de um impacto */
        this.freeze = 0;
    }

    loadSettings() {
        const fallback = {
            quality: 'auto',
            volume: 70,
            muted: false,
            best: 0,
            /** melhor contagem de centelhas por capítulo: { id: [achadas, total] } */
            found: {},
            unlocked: 0,
            /** progresso ao entrar no último capítulo jogado (menu → "Continuar") */
            saved: null
        };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const value = raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
            const oldRoute = LEGACY_ROUTES[value.routeVersion || 1];
            if (raw && oldRoute) {
                // O prólogo e o encontro final foram reordenados. Preserva os
                // capítulos que já podiam ser jogados e traduz o ponto de retorno.
                const index = id => Math.max(0, CHAPTERS.findIndex(c => c.id === (MOVED_CHAPTERS[id] || id)));
                const unlocked = clamp(Number(value.unlocked) || 0, 0, oldRoute.length - 1);
                value.unlocked = Math.max(...oldRoute.slice(0, unlocked + 1).map(index));
                if (value.saved) {
                    value.saved.chapter = index(oldRoute[value.saved.chapter]);
                    value.unlocked = Math.max(value.unlocked, value.saved.chapter);
                    if (Number.isFinite(value.saved.pages)) {
                        value.saved.pages = clamp(value.saved.pages, 0, CHAPTERS.length - 1);
                    }
                }
            }
            value.routeVersion = ROUTE_VERSION;
            return value;
        } catch (err) {
            return { ...fallback, routeVersion: ROUTE_VERSION };
        }
    }

    saveSettings() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch (err) { /* privado */ }
    }


    /** Tier pedido no menu ('auto' deixa o kit decidir pelo aparelho). */
    wantedTier() {
        return pickTier(this.settings.quality);
    }

    async init() {
        this.hud.setLoading(0.06, 'Acendendo as lanternas…');
        const manager = new THREE.LoadingManager();
        manager.onProgress = (url, done, total) => {
            if (this.state === 'loading') this.hud.setLoading(0.1 + 0.8 * (done / Math.max(1, total)));
        };
        const stage = createStage({
            canvas: this.canvas, tier: this.settings.quality, preset: CHAPTERS[0].atmosphere, fov: 52, near: 0.15,
            loadingManager: manager
        });
        if (!stage) {
            this.hud.showError('Não foi possível criar o contexto WebGL 2.');
            return;
        }
        this.stage = stage;
        this.scene = stage.scene;
        this.camera = stage.camera;
        this.renderer = stage.renderer;
        this.mobile = matchMedia('(pointer: coarse)').matches;
        this.hud.setTouch(this.mobile);
        stage.pipeline.params.fade = 1;
        // o palco rebaixou o tier por desempenho: alivia a grama do capítulo atual
        stage.onTier((tier) => this.world?.grass?.setDensity(tier === 'low' ? 0.45 : 0.75));

        this.input = new Input(this.canvas);
        bindAdventurePad(this, { jump: 0, attack: 1, interact: 2, dodge: 4, guard: 6, heavy: 7 });
        this.audio = new GameAudio();
        await withTimeout(prepareCast(), 4500);
        this.player = new Player(this.scene);
        this.player.root.visible = false;
        this.rig = new CameraRig(this.camera);
        this._bindUi();

        preload({ models: ['antique_estoc', 'wooden_lantern_01'] });
        // A capa é estática. Montar o Condado aqui duplicava a carga de todos
        // os modelos, mesmo para quem ia continuar nas minas.
        this.hud.setLoading(1, 'A estrada espera.');
        this.hud.hideLoading();
        // menu já aponta para onde a jornada parou
        const saved = this.settings.saved;
        if (saved && saved.chapter > 0 && saved.chapter <= this.settings.unlocked) this.pendingChapter = saved.chapter;

        this.hud.el.qualitySelect.value = this.settings.quality;
        this.hud.el.volumeSlider.value = String(this.settings.volume);
        this.hud.setVolumeLabel(this.settings.volume);
        this.hud.setBest(this.settings.best);
        this.hud.setMuted(this.settings.muted);
        this._refreshChapterList();
        this.hud.showMenu(true);
        this.state = 'menu';
        this.hud.setState('menu');
        if (DEBUG) this._debugHooks();
        this._prefetch(this.pendingChapter);
    }

    /** Adianta o que o capítulo vai pedir. Tudo cai no cache dos kits. */
    _prefetch(index) {
        const next = PRELOAD[CHAPTERS[index]?.id];
        if (next && !navigator.connection?.saveData) {
            preload(next);
            prepareCast(CHAPTERS[index].id);
        }
    }

    _refreshChapterList() {
        this.hud.fillChapters(this.settings.unlocked, CHAPTERS[this.pendingChapter].id, (i) => {
            this.pendingChapter = i;
            this._refreshChapterList();
            this._prefetch(i);
        }, this.settings.found);
        this.hud.setStartLabel(this._canContinue() ? `Continuar · ${CHAPTERS[this.pendingChapter].roman}` : 'Jogar');
    }

    /** O capítulo escolhido é o salvo (e não o primeiro)? Então "Continuar" restaura o progresso. */
    _canContinue() {
        const s = this.settings.saved;
        return Boolean(s && s.chapter > 0 && s.chapter === this.pendingChapter);
    }

    _bindUi() {
        this.hud.el.qualitySelect.addEventListener('change', () => {
            this.settings.quality = this.hud.el.qualitySelect.value;
            this.saveSettings();
        });
        this.hud.el.volumeSlider.addEventListener('input', () => {
            this.settings.volume = Number(this.hud.el.volumeSlider.value);
            this.hud.setVolumeLabel(this.settings.volume);
            this.audio.setVolume(this.settings.volume / 100);
            this.saveSettings();
        });
        document.getElementById('startButton').addEventListener('click', () => this.start(this.pendingChapter, { resume: this._canContinue() }));
        document.getElementById('resumeButton').addEventListener('click', () => this.resume());
        document.getElementById('restartButton')?.addEventListener('click', () => this.restartChapter());
        document.getElementById('unstuckButton')?.addEventListener('click', () => {
            this.resume();
            this._unstick('Você voltou para o caminho.');
        });
        document.getElementById('skipChapterButton')?.addEventListener('click', () => this.skipChapter());
        document.getElementById('errorReload')?.addEventListener('click', () => location.reload());
        document.getElementById('pauseMenuButton').addEventListener('click', () => this.toMenu());
        document.getElementById('retryButton').addEventListener('click', () => this.revive());
        document.getElementById('defeatMenuButton').addEventListener('click', () => this.toMenu());
        document.getElementById('replayButton').addEventListener('click', () => this.start(0));
        document.getElementById('victoryMenuButton').addEventListener('click', () => this.toMenu());
        document.getElementById('dialogueContinue').addEventListener('click', (e) => {
            e.stopPropagation();
            this._advanceDialogue();
        });
        // tocar em qualquer lugar do diálogo também avança (criança não acha o botão)
        this.hud.el.dialogue.addEventListener('click', () => this._advanceDialogue());
        // o toque em "usar" abre a conversa na descida; o click da subida cairia aqui e pularia a primeira página
        let touched = false;
        this.hud.el.dialogue.addEventListener('pointerdown', () => { touched = true; }, true);
        this.hud.el.dialogue.addEventListener('click', (e) => {
            if (e.detail && !touched) e.stopImmediatePropagation();
            touched = false;
        }, true);
        document.getElementById('dialogueBack').addEventListener('click', (event) => {
            event.stopPropagation();
            if (this.dialogue?.page > 0) readPage(this.hud, this.dialogue, this.dialogue.page - 1);
        });
        // o aviso "E …" é um botão: tocar nele interage
        const usePrompt = () => {
            if (this.state === 'playing') this.input.interactPressed = true;
        };
        // na descida do dedo, para valer com o outro no direcional; o click sem ponteiro é o do teclado
        this.hud.el.prompt.addEventListener('pointerdown', usePrompt);
        this.hud.el.prompt.addEventListener('click', (e) => { if (!e.detail) usePrompt(); });
        this.skipEl?.addEventListener('click', () => this._skip());
        // aba oculta: o palco já para de desenhar; o jogo pausa para não voltar no meio de um perigo
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.audio.suspend();
                this.input.release();
                if (this.state === 'playing') this.pause();
            } else this.audio.resume();
        });
        // janela perdeu o foco (alt-tab, notificação): pausa e solta teclas presas
        window.addEventListener('blur', () => {
            this.input.release();
            if (this.state === 'playing') this.pause();
        });
        // Esc solta o mouse sem chegar como tecla: soltar o mouse jogando abre a pausa
        document.addEventListener('pointerlockchange', () => {
            if (!document.pointerLockElement && this.state === 'playing' && !this.mobile) this.pause();
        });
        // Clicar no HUD não dá foco ao botão: senão o próximo Espaço alternaria o som em vez de jogar.
        for (const btn of [this.hud.el.soundButton, this.hud.el.pauseButton]) btn.addEventListener('mousedown', (e) => e.preventDefault());
        this.hud.el.soundButton.addEventListener('click', () => this.toggleMute());
        this.hud.el.pauseButton.addEventListener('click', () => this.pause());

        this.input.on('pause', () => {
            if (this.state === 'playing') this.pause();
            else if (this.state === 'pause') this.resume();
        });
        this.input.on('camera', () => {
            const dists = CAMERA.presets;
            const i = dists.findIndex((d) => Math.abs(this.player.camDist - d) < 0.3);
            this.player.camDist = dists[(i + 1) % dists.length];
        });
        this.input.on('mute', () => this.toggleMute());
        this.input.on('confirm', () => {
            if (this.state === 'dialogue') this._advanceDialogue();
        });
        this.input.on('pointerdown', () => {
            if (this.state === 'playing') this.input.requestLock();
            if (this.state === 'dialogue') this._advanceDialogue();
        });

        this._bindTouch();
    }

    _bindTouch() {
        const stick = document.getElementById('moveStick');
        const knob = document.getElementById('moveKnob');
        if (!stick) return;
        const setFrom = (clientX, clientY) => {
            const r = stick.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            let dx = (clientX - cx) / (r.width * 0.42);
            let dy = (clientY - cy) / (r.height * 0.42);
            const len = Math.hypot(dx, dy) || 1;
            if (len > 1) {
                dx /= len;
                dy /= len;
            }
            this.input.touchMove.x = dx;
            this.input.touchMove.y = -dy;
            knob.style.transform = `translate(${dx * 22}px, ${dy * 22}px)`;
        };
        const capturePointer = (el, pointerId) => {
            try {
                el.setPointerCapture(pointerId);
            } catch (err) {
                /* Ponteiro encerrado antes do handler: segue sem captura. */
            }
        };

        /* A captura de ponteiro é best-effort: setPointerCapture lança
           InvalidStateError quando o ponteiro já terminou, e a exceção
           derrubava o gesto. O id guardado mantém o arrasto funcionando. */
        let stickId = null;

        const end = (e) => {
            if (e && e.pointerId !== stickId) return;
            stickId = null;
            this.input.touchMove.x = 0;
            this.input.touchMove.y = 0;
            knob.style.transform = 'translate(0,0)';
        };
        stick.addEventListener('pointerdown', (e) => {
            if (stickId !== null || e.button !== 0) return;
            stickId = e.pointerId;
            capturePointer(stick, e.pointerId);
            setFrom(e.clientX, e.clientY);
        });
        stick.addEventListener('pointermove', (e) => {
            if (stickId === e.pointerId) setFrom(e.clientX, e.clientY);
        });
        stick.addEventListener('pointerup', end);
        stick.addEventListener('pointercancel', end);
        stick.addEventListener('lostpointercapture', end);
        // pausa/blur soltam tudo: o pino volta ao centro
        this.input.on('released', end);

        const lookZone = document.getElementById('lookZone');
        let lookId = null;
        let lx = 0;
        let ly = 0;
        lookZone?.addEventListener('pointerdown', (e) => {
            if (lookId !== null || e.button !== 0) return;
            lookId = e.pointerId;
            capturePointer(lookZone, e.pointerId);
            lx = e.clientX;
            ly = e.clientY;
        });
        lookZone?.addEventListener('pointermove', (e) => {
            if (lookId !== e.pointerId) return;
            // o toque gira mais por pixel que o mouse travado (tela pequena)
            const k = CAMERA.touchSens / CAMERA.mouseSens;
            this.input.lookX += (e.clientX - lx) * k;
            this.input.lookY += (e.clientY - ly) * k;
            lx = e.clientX;
            ly = e.clientY;
        });
        const endLook = (e) => {
            if (e && e.pointerId !== lookId) return;
            lookId = null;
        };
        lookZone?.addEventListener('pointerup', endLook);
        lookZone?.addEventListener('pointercancel', endLook);
        lookZone?.addEventListener('lostpointercapture', endLook);
        window.addEventListener('blur', () => { end(); endLook(); });

        // pular: segurar = pulo alto, toque rápido = pulinho (pointer, não click: resposta imediata)
        const jump = document.getElementById('btnJump');
        if (jump) {
            const reset = LabControls.hold(jump, down => {
                jump.classList.toggle('is-down', down);
                if (down && this.state === 'dialogue') this._advanceDialogue();
                else this.input.controls.set('jump', jump, down);
            });
            this.input.on('released', reset);
        }

        // na descida do dedo: com o outro no direcional, o iPhone não gera click
        const use = document.getElementById('btnInteract');
        if (use) LabControls.hold(use, down => {
            if (!down) return;
            if (this.state === 'dialogue') this._advanceDialogue();
            else this.input.interactPressed = true;
        });
        // Toque responde na descida. Manter a espada pressionada encadeia os golpes.
        for (const [id, key] of [['btnAttack', 'attack'], ['btnDodge', 'dodge'], ['btnGuard', 'guard']]) {
            const button = document.getElementById(id);
            const reset = LabControls.hold(button, down => {
                if (key === 'guard') button.classList.toggle('is-down', down);
                if (!down || this.state === 'playing') this.input.controls.set(key, button, down);
            });
            this.input.on('released', reset);
        }

    }

    /**
     * Troca o mundo: descarta o capítulo anterior, monta o novo, aplica a
     * atmosfera e espera texturas, modelos e impostores (o laço segue rodando,
     * então a floresta assa os impostores enquanto a tela está em fade).
     * Cada espera tem prazo: o capítulo abre com o que chegou (o resto aparece
     * depois). Devolve true (pronto), false (carga obsoleta) ou null (falhou).
     */
    async _loadChapter(index) {
        const token = ++this.loadToken;
        const ch = CHAPTERS[index];
        this.chapterIndex = index;
        this.chapter = ch;
        this.seekPage = false;
        const stage = this.stage;

        this._disposeWorld();
        let world;
        try {
            await withTimeout(prepareCast(ch.id), 4500);
            if (token !== this.loadToken) return false;
            if (stage.tier !== this.wantedTier() && !stage.software) stage.setTier(this.wantedTier());
            stage.setPreset(ch.atmosphere);
            stage.sun.castShadow = PRESETS[ch.atmosphere].sun > 0;
            world = buildChapter(ch.id, { stage, tier: stage.tier });
            addHorizon(world, ch.id);
            const grass = world.grass?.uniforms;
            if (grass) {
                grass.uGfxWidth.value *= .67;
                grass.uGfxHeight.value *= .75;
                grass.uGfxTip.value.lerp(grass.uGfxBase.value, .21);
            }
            this.fx = new BladeFX(world);
            world.sparks = world.route ? new Sparks(world, world.route, world.routeOptions) : null;
            // Aviso de golpe: um clarão sobre quem está armando o ataque.
            this.warn = halo(0xff5226, 1, 0.95);
            this.warn.visible = false;
            world.group.add(this.warn);
            const warn = this.warn;
            world.disposers.push(() => warn.material.dispose());
            world.tramplers.push(this.player.trample);
            this.scene.add(world.group);
            stage.follow(world.terrain || { heightAt: world.heightAt, bounds: { minY: world.fogBase ?? 0 } });
            world.applyAtmosphere?.(stage);
        } catch (err) {
            console.error('[jornada] falha ao montar', ch.id, err);
            return null;
        }
        this.audio.setTheme(ch.music);
        // câmera já no lugar para a grama e a floresta gerarem o que vai aparecer
        this.world = world;
        const s = world.spawn;
        document.body.dataset.chapter = ch.id;
        this.player.wear(world.look);
        this.player.spawn(s.x, s.z, s.yaw, world.heightAt);
        this.player.lowView = world.pitch ?? null;
        const pitch = world.spawnPitch ?? world.pitch;
        if (pitch != null) this.player.camPitch = pitch;
        this.input.canGuard = Boolean(world.gear?.shield);
        if (world.pilot) {
            this.player.setPose(world.pilotPose || 'row');
            this.player.camPitch = pitch ?? .38;
        }
        this.player.setHasRing(ch.id !== 'shire' && ch.roman !== 'Prólogo' && ch.hero === 'Frodo');
        this.rig.snap(this.player);
        this.rig.update(1 / 60, this.player, world);
        this.trail.length = 0;
        await withTimeout(Promise.all([world.ready(), this.player.equip(world.gear || {})]), LOAD_TIMEOUT);
        if (token !== this.loadToken) return false;
        await withTimeout(stage.warmup(), 6000);
        return true;
    }

    /**
     * Começa a jornada num capítulo. `resume`: restaura páginas/glória/tempo
     * salvos ao entrar nele (menu "Continuar"); senão começa do zero.
     */
    async start(index = 0, { resume = false } = {}) {
        if (this.busy) return;
        this.busy = true;
        try {
            await withTimeout(this.audio.unlock(), 1500);
            this.audio.setVolume(this.settings.volume / 100);
            this.audio.setMuted(this.settings.muted);

            this.pendingChapter = index;
            const saved = resume ? this.settings.saved : null;
            this.elapsed = saved?.elapsed ?? 0;
            this.pages = saved?.pages ?? 0;
            this.score = saved?.score ?? 0;
            this.caught = saved?.caught ?? 0;
            this.kills = saved?.kills ?? 0;
            this.sparks = saved?.sparks ?? 0;
            this.player.maxHealth = 5;
            this.hud.hideDefeat();
            this.hud.hideVictory();
            this.hud.showMenu(false);
            this.hud.hideDialogue();
            this.hud.showPause(false);
            this.hud.showHud(false);

            this.stage.start((dt) => this._safeUpdate(dt));
            await this._travel(index);
        } finally {
            this.busy = false;
        }
    }

    /** Derrota → levanta no último chão firme. Inimigos vencidos e objetivos continuam valendo. */
    revive() {
        if (this.state !== 'defeat') return;
        const p = this.player;
        p.health = p.maxHealth;
        p.alive = true;
        p.setPose(this.world.pilot ? this.world.pilotPose || 'row' : null);
        if (!this.world.pilot) this._respawn(Math.min(2, this.trail.length - 1));
        p.invuln = 3;
        for (const r of this.world.riders) {
            r.state = 'patrol';
            r.alert = 0;
            r.blindT = 6;
        }
        this.hud.hideDefeat();
        this.hud.setHearts(p.health, p.maxHealth);
        this.input.release();
        this.state = 'playing';
        this.hud.setState('playing');
        if (!this.mobile) this.input.requestLock();
    }

    /** Recomeça o capítulo atual com o progresso que havia ao entrar nele. */
    async retry() {
        if (this.busy) return;
        this.busy = true;
        try {
            Object.assign(this, this.checkpoint);
            this.hud.hideDefeat();
            this.hud.showHud(false);
            await this._travel(this.chapterIndex);
        } finally {
            this.busy = false;
        }
    }

    /** Pausa → "Recomeçar capítulo". */
    restartChapter() {
        if (this.state !== 'pause') return;
        this.hud.showPause(false);
        this.state = 'transition';
        this.retry();
    }

    /**
     * Pausa → "Pular capítulo": válvula de escape para quem empacou. Abre o
     * próximo capítulo (sem a glória de concluir). O último exige abrir a passagem para o cais.
     */
    skipChapter() {
        if (this.state !== 'pause' || this.chapterIndex === CHAPTERS.length - 1) return;
        this.hud.showPause(false);
        this.state = 'playing';
        this._completeChapter(200, { skipped: true });
    }

    /** Botão "Pular": encerra a abertura do capítulo. */
    _skip() {
        if (this.state === 'intro') {
            // Ao pular a câmera, encerre também a cortina. Com poucos
            // quadros por segundo ela ainda cobria os primeiros comandos.
            this.fade = 0;
            this.fadeEl.style.opacity = '0';
            this.introT = 99;
        }
    }

    /** Fade para preto → carrega → abertura do capítulo. Falha ao montar → volta ao mapa. */
    async _travel(index) {
        this.state = 'transition';
        this.hud.setState('transition');
        this.input.enabled = false;
        this.input.release();
        this.input.exitLock();
        this.guide.hide();
        this.fadeDir = 1;
        this.hud.showHud(false);
        this.hud.setTravel(CHAPTERS[index]);
        await wait(Math.max(40, (1 - this.fade) * 360));
        this.fade = 1;
        // O cartão conta por que a jornada segue para lá: dá tempo de ler.
        const [ok] = await Promise.all([this._loadChapter(index), wait(2800)]);
        this.hud.setTravel(null);
        if (ok === false) return; // outra carga assumiu
        if (ok === null) {
            this.busy = false;
            await this.toMenu(`Não foi possível abrir “${CHAPTERS[index].title}”. Tente de novo ou escolha outro capítulo.`);
            return;
        }
        this._beginIntro();
    }

    _beginIntro() {
        this.state = 'intro';
        this.hud.setState('intro');
        this.introT = 0;
        this.checkpoint = { pages: this.pages, score: this.score, kills: this.kills, caught: this.caught, elapsed: this.elapsed, sparks: this.sparks };
        // salva onde a jornada está: o menu oferece "Continuar" daqui
        this.settings.saved = { chapter: this.chapterIndex, ...this.checkpoint };
        this.settings.unlocked = Math.max(this.settings.unlocked, this.chapterIndex);
        this.saveSettings();
        this.hintT = 0;
        this.trail.length = 0;
        this._markSafe(true);
        this.stuck.t = 0;
        this.stuck.warned = false;
        if (this.skipEl) this.skipEl.hidden = false;
        this.player.root.visible = true;
        this.hud.showHud(true);
        this.hud.setTouchVisible(this.mobile);
        this.hud.setChapter(this.chapter);
        if (this.roleEl) this.roleEl.textContent = this.chapter.hero || 'Frodo';
        const archery = !!this.world.arrows;
        if (this.bowAim) {
            this.bowAim.hidden = !archery;
            this.bowAim.dataset.locked = 'false';
            this.bowAim.style.left = '';
            this.bowAim.style.top = '';
        }
        if (this.attackButton) {
            const staff = this.world.gear?.staff;
            this.attackButton.textContent = archery ? '➶' : staff ? '✧' : '⚔';
            this.attackButton.setAttribute('aria-label', archery ? 'Disparar flecha. Segure para continuar atirando'
                : staff ? 'Atacar com o cajado' : 'Atacar. Segure para encadear golpes');
        }
        if (this.guardButton) this.guardButton.hidden = !this.input.canGuard;
        this.hud.setHearts(this.player.health, this.player.maxHealth);
        this.hud.setRing(this.player.hasRing);
        this.hud.setPages(this.pages, CHAPTERS.length);
        this.hud.setStealth(0);
        this.hud.setDuel(null);
        this.chain = this.chainT = 0;
        this.restT = 0;
        this.restHealth = this.player.health;
        this.comboEl.hidden = true;
        document.getElementById('unstuckButton').hidden = !!this.world.pilot;
        this.hud.setTime(this.elapsed);
        this.hud.setSparks(this.sparks);
        this.prefetched = false;
        this.playT = 0;
        document.getElementById('skipChapterButton').hidden = this.chapterIndex === CHAPTERS.length - 1;
        this.hud.setPrompt('');
        this.hud.showChapterCard(this.chapter);
        this.hud.el.message.dataset.show = 'false';
        this.input.enabled = true;
        this.fade = 1;
        this.fadeDir = -1;
        if (this.reducedMotion.matches) this._skip();
    }

    pause() {
        if (this.state !== 'playing') return;
        this.guide.hide();
        this.state = 'pause';
        this.hud.setState('pause');
        this.hud.showPause(true);
        const p = this.player;
        const goal = this.world.goalItem || this.world.interactables.find(i => i.id === this.world.goal && !i.done);
        const bearing = goal ? ' · ' + (goal.name || this.chapter.goalName) + ' a ' + Math.round(Math.hypot(goal.x - p.x, goal.z - p.z)) + ' m' : '';
        const page = this.world.page;
        chapterNotes(this.chapter, (p.hasRing ? 'Anel em mãos' : 'Sem o Anel') + bearing,
            this._hint(), page && !page.done ? {
                active: this.seekPage,
                label: 'Localizar página da crônica',
                toggle: () => {
                    this.seekPage = !this.seekPage;
                    this.bestGoalD = Infinity;
                    this.resume();
                }
            } : null);
        this.input.release();
        this.input.exitLock();
        // o teclado segue ligado para P/Esc tirarem da pausa (o mundo não anda em 'pause')
    }

    resume() {
        if (this.state !== 'pause') return;
        this.state = 'playing';
        this.hud.setState('playing');
        this.hud.showPause(false);
        this.input.enabled = true;
        this.input.release();
        if (!this.mobile) this.input.requestLock();
    }

    /** Volta ao menu (opcional: aviso no rodapé do cartão do menu). */
    async toMenu(notice = '') {
        if (this.busy) return;
        this.busy = true;
        try {
            this.hud.showPause(false);
            this.hud.hideDefeat();
            this.hud.hideVictory();
            this.hud.hideDialogue();
            this.hud.showHud(false);
            this.hud.setTravel(null);
            this.input.exitLock();
            this.input.release();
            this.dialogue = null;
            this.stage.stop();
            this.audio.setMuted(true);
            this.player.root.visible = false;
            this._disposeWorld();
            this.fade = 1;
            this.input.enabled = true;
            const saved = this.settings.saved;
            this.pendingChapter = saved && saved.chapter <= this.settings.unlocked ? saved.chapter : Math.min(this.pendingChapter, this.settings.unlocked);
            this._refreshChapterList();
            this.hud.showMenu(true);
            if (notice) this.hud.setMenuNotice(notice);
            this.state = 'menu';
            this.hud.setState('menu');
            this.fadeDir = -1;
        } finally {
            this.busy = false;
        }
    }

    toggleMute() {
        this.settings.muted = !this.settings.muted;
        this.audio.setMuted(this.settings.muted || this.state === 'menu');
        this.hud.setMuted(this.settings.muted);
        this.saveSettings();
    }

    /** Laço protegido: um erro num quadro não derruba o jogo — pausa e deixa recomeçar. */
    _safeUpdate(dt) {
        try {
            this._update(dt);
        } catch (err) {
            if (!this.loopError) {
                this.loopError = true;
                console.error('[jornada] erro no quadro', err);
            }
            if (this.state === 'playing') this.pause();
        }
    }

    _update(dt) {
        // dt já vem limitado pelo palco; o jogo limita de novo a 1/20 s (física estável)
        dt = Math.min(dt, 0.05);
        // Impacto: o golpe "pesa" por alguns quadros em câmera lenta.
        if (this.freeze > 0 && this.state === 'playing') {
            this.freeze -= dt;
            dt *= 0.18;
        }
        this.time += dt;
        this.hud.tick(dt);
        this.audio.update(dt);

        this.fade = clamp(this.fade + this.fadeDir * dt * 2.8, 0, 1);
        if (this.fade !== this.lastFade) {
            this.lastFade = this.fade;
            this.fadeEl.style.opacity = String(this.fade);
        }
        this.fpsAccum += dt;
        if (this.fpsAccum >= 0.5) {
            this.fpsAccum = 0;
            this.hud.setFps(Math.round(this.stage.fps));
        }

        const world = this.world;
        if (!world) return;
        const frozen = this.state === 'pause';
        if (!frozen) {
            world.tick(dt, this.time, this.camera, this.player);
            this.fx.tick(dt, this.player);
        }

        if (this.state === 'intro') {
            // O primeiro direcional já põe o jogador no comando.
            if (this.input.move.x || this.input.move.z || this.input.attackPressed || this.input.jumpPressed) this._skip();
            this.player.animate(dt, 0);
            this._updateIntro(dt);
            return;
        }
        if (this.state === 'transition') {
            if (this.player.root.visible) {
                this.player.animate(dt, 0);
                this._followCamera(dt);
            }
            return;
        }
        if (this.state === 'dialogue') {
            // E, Espaço, J ou clique avançam a fala
            if (this.input.consumeInteract() | this.input.consumeAttack() | this.input.consumeJump()) this._advanceDialogue();
        }
        if (this.state === 'dialogue' || this.state === 'defeat' || this.state === 'victory' || this.state === 'scene') {
            this.player.animate(dt, 0);
            if (this.state === 'dialogue') this._conversationCamera(dt);
            else if (this.state === 'scene' || this.state === 'victory') this._outroCamera(dt);
            else this._followCamera(dt);
            return;
        }
        if (frozen) return;
        if (this.state !== 'playing') return;

        this.elapsed += dt;
        this.hudAccum += dt;
        if (this.hudAccum > 0.2) {
            this.hud.setTime(this.elapsed);
            this.hudAccum = 0;
        }

        this._recover(dt);
        this._collect(dt);
        // Com o capítulo já rodando, adianta o próximo.
        if (!this.prefetched && (this.playT += dt) > 6) {
            this.prefetched = true;
            this._prefetch(this.chapterIndex + 1);
        }
        if (world.pilot) {
            this.input.consumeLook();
            this.input.consumeZoom();
            world.pilot(dt, this.player, this.input);
            const page = world.page;
            if (page && !page.done && Math.hypot(this.player.x - page.x, this.player.z - page.z) < page.r) this._takePage(page);
            this._events(world.play(dt, this.player));
            if (this.state === 'playing') {
                this._followCamera(dt);
                if (this.seekPage && page && !page.done) this._updateGuide(dt);
                else this.guide.hide();
            }
            return;
        }
        this.rig.look(this.player, this.input, this.time);
        const info = this.player.update(dt, this.input, world);
        if (info.dodge) {
            this.fx.dash(this.player);
            this.audio.swish(.55);
        }
        if (this.chainT > 0 && (this.chainT -= dt) <= 0) {
            this.chain = 0;
            this.comboEl.hidden = true;
        }
        if (info.footstep || info.land) {
            const { x, z, sprinting } = this.player;
            const stone = world.heightAt(x, z) > world.ground(x, z) + 0.01
                || this.audio.theme === 'mines' || this.audio.theme === 'mordor';
            const floor = stone ? 'stone' : this.audio.theme === 'forest' ? 'leaf' : 'grass';
            this.audio.footstep(floor, info.land ? 1.6 : sprinting ? 1.2 : 1);
        }
        if (world.arrows) {
            if (info.strike) {
                world.arrows.fire(this.player, this.player.bowTarget, this.player.step === 6);
                this.audio.swish(this.player.step === 6 ? .55 : .95);
            }
            world.arrows.update(dt, (foe, damage, origin) => {
                this.audio.hit();
                this._impact(.035, .022);
                this._combatHit(foe, damage, origin);
            });
        } else if (info.strike) {
            const step = this.player.step;
            const hits = this.player.attackHit(world.goblins);
            if (world.gear?.drawn) {
                this.fx.swing(this.player, step);
                this.audio.swish(step >= 3 ? .8 : 1.2);
            }
            if (hits.length) {
                this.audio.hit();
                this._impact(step >= 3 ? 0.09 : 0.05, step >= 3 ? 0.07 : 0.035);
            }
            for (const g of hits) this._combatHit(g, step >= 3 ? 2 : 1, this.player);
        }
        this._events(world.play?.(dt, this.player, info));
        if (this.state !== 'playing') return;
        this.rig.recenter(this.player, dt, this.time, world.duel);

        this._updateNpcs(dt);
        if (this.state !== 'playing') return; // derrota neste quadro
        this._updateInteract();
        if (this.state !== 'playing') return;
        this._checkHazards(dt);
        if (this.state !== 'playing') return;
        this._followCamera(dt);
        if (world.arrows) this._updateBowAim();
        this._clearView();
        this._updateGuide(dt);
    }

    /** Projeta o inimigo assistido na tela. Fora do quadro não exibe trava. */
    _updateBowAim() {
        const marker = this.bowAim;
        if (!marker) return;
        const target = this.player.bowTarget;
        if (target?.alive) {
            TMP.set(target.x, this.world.heightAt(target.x, target.z) + target.hero.height * .65, target.z);
            this.camera.updateMatrixWorld();
            TMP.project(this.camera);
            if (Math.abs(TMP.x) < .94 && Math.abs(TMP.y) < .92 && TMP.z > -1 && TMP.z < 1) {
                marker.style.left = `${(50 * (1 + TMP.x)).toFixed(2)}%`;
                marker.style.top = `${(50 * (1 - TMP.y)).toFixed(2)}%`;
                marker.dataset.locked = 'true';
                return;
            }
        }
        if (marker.dataset.locked === 'true') {
            marker.style.left = '';
            marker.style.top = '';
            marker.dataset.locked = 'false';
        }
    }

    /** O giro, o golpe pesado e a flecha reforçada causam 2 de dano.
     * A sequência de 1,65 s concede até 40 de glória por acerto. */
    _combatHit(foe, damage, origin) {
        this.fx.hit(foe);
        const hp = foe.hp;
        const first = foe.hit(origin.x, origin.z);
        const defeated = first || (damage === 2 && foe.hit(origin.x, origin.z));
        if (foe === this.world.duel && !defeated && foe.hp === hp) return;
        this.chain++;
        this.chainT = 1.65;
        if (this.chain > 1) {
            const bonus = Math.min(40, this.chain * 5);
            this.score += bonus;
            this.comboEl.hidden = false;
            this.comboEl.textContent = this.chain + ' acertos · +' + bonus;
        }
        if (defeated) {
            this.kills++;
            this.score += foe === this.world.duel ? 240 : 40;
            if (foe === this.world.duel) {
                this.audio.chime();
                this.hud.say(`${foe.name || 'Troll das Cavernas'} derrotado · +240 de glória`, 3);
            }
        }
    }

    /** Impacto: segura o tempo e dá um tranco curto na câmera. */
    _impact(freeze, kick) {
        this.freeze = Math.max(this.freeze, freeze);
        if (!this.reducedMotion.matches) this.rig.kick = Math.max(this.rig.kick || 0, kick);
    }

    _collect(dt) {
        const sparks = this.world.sparks;
        const note = sparks?.update(dt, this.time, this.player);
        if (!note) return;
        this.sparks++;
        this.score += 5;
        this.audio.spark(note);
        this.hud.setSparks(this.sparks);
        const p = this.player;
        if (sparks.taken % 10 === 0 && p.health < p.maxHealth) {
            this.hud.setHearts(++p.health, p.maxHealth);
            this.hud.say('Dez centelhas · +1 coração', 1.6);
        }
    }

    /** Nada pode ficar entre a câmera e o portador: quem chega perto demais da lente some. */
    _clearView() {
        const c = this.camera.position;
        const near = (o, r = 1.5) => Math.hypot(o.position.x - c.x, o.position.z - c.z) < r;
        for (const o of this.world.bodies) o.visible = !near(o, 2.8);
        for (const g of this.world.goblins) if (g.alive) g.group.visible = !near(g.group);
        for (const r of this.world.riders) r.group.visible = Math.hypot(r.x - c.x, r.z - c.z) > 2.2;
    }

    _hint() {
        return (this.mobile && this.chapter.hintTouch) || this.chapter.hint;
    }

    /** Fôlego: 6 s sem sofrer dano devolvem um coração, e mais um a cada 4 s. */
    _recover(dt) {
        const p = this.player;
        this.restT = p.health < this.restHealth ? 0 : this.restT + dt;
        this.restHealth = p.health;
        if (p.health >= p.maxHealth || this.restT < 6) return;
        this.restT = 2;
        this.restHealth = ++p.health;
        this.hud.setHearts(p.health, p.maxHealth);
    }

    // A fase decide o que aconteceu. Só o jogo aplica o resultado ao
    // placar, aos corações e ao áudio, sem contar quadros da pausa/abertura.
    _events(event) {
        if (!event) return;
        const p = this.player;
        if (event.thunder) this.audio.roar();
        if (event.hit) this.audio.hit();
        if (event.quake) {
            this.audio.hit();
            this._impact(0.05, event.quake);
        }
        if (event.damage && p.hurt()) {
            this._impact(0.06, 0.07);
            this.hud.flashHit();
            this.hud.setHearts(p.health, p.maxHealth);
            this.audio.danger();
            if (!p.alive) {
                this._defeat('Recupere o fôlego e siga de onde parou.');
                return;
            }
        }
        if (event.reward) {
            this.audio.chime();
            this.score += event.reward;
        }
        if (event.heal) {
            p.health = Math.min(p.maxHealth, p.health + event.heal);
            this.hud.setHearts(p.health, p.maxHealth);
        }
        if (event.message) this.hud.say(event.message, 1.65);
        if (event.objective) this.hud.el.objective.textContent = event.objective;
        if (event.finish) {
            this.score += 100;
            this._completeChapter();
        }
    }

    /**
     * Bússola + dica: a seta aponta para o objetivo do capítulo (some quando o aviso "E" aparece).
     * Sem chegar perto do objetivo por 30 s, a dica do capítulo volta à tela.
     */
    _updateGuide(dt) {
        // 10 Hz bastam (a seta tem transição no CSS) e poupam a busca do alvo a cada quadro
        this.guideAcc = (this.guideAcc || 0) + dt;
        if (this.guideAcc < 0.1) return;
        dt = this.guideAcc;
        this.guideAcc = 0;
        const world = this.world;
        const goal = world.goalItem || (world.goalItem = world.interactables.find((i) => i.id === world.goal));
        const page = this.seekPage && world.page && !world.page.done;
        // Até a travessia, a seta indica a entrada da ponte em vez de
        // apontar através da fenda. O combate no salão pode ser evitado.
        const bridge = this.chapter.id === 'mines' && this.player.z < 73;
        if ((world.duel?.active || (this.player.inCombat && !goal?.kind)) && !page && !this.player.sprinting) {
            this.guide.hide();
            return;
        }
        const target = page ? world.page : bridge ? { x: 0, z: 74, r: 1 } : goal && !goal.done ? goal : null;
        this.guide.update(this.camera, this.player.x, this.player.z, target ? {
            x: target.x, z: target.z, name: page ? 'Crônica' : bridge ? 'Ponte' : target.name || this.chapter.goalName, near: target.r
        } : null);
        if (!target) return;
        const d = Math.hypot(target.x - this.player.x, target.z - this.player.z);
        // alvo novo (a seta pulou > 3 m): o progresso recomeça a contar dele
        if (Math.hypot(target.x - this.goalX, target.z - this.goalZ) > 3) this.bestGoalD = Infinity;
        this.goalX = target.x;
        this.goalZ = target.z;
        if (this.bestGoalD === undefined || d < this.bestGoalD - 3) {
            this.bestGoalD = d;
            this.hintT = 0;
        }
        this.hintT += dt;
        if (this.hintT > 30) {
            this.hintT = 0;
            this.hud.say(this._hint(), 5);
        }
    }

    _disposeWorld() {
        const old = this.world;
        this.world = this.fx = null;
        // O palco retém o terreno para calcular as sombras. Solte a referência
        // antes de descartar as malhas, inclusive ao ficar no menu.
        if (old) this.stage.follow({ heightAt: () => 0 });
        try {
            old?.dispose();
        } catch (err) { console.warn('[jornada] descarte do capítulo', err); }
    }

    /** Sobre o ombro do portador, olhando para o interlocutor. O giro é
     * relativo à linha entre os dois para funcionar de qualquer direção. */
    _conversationCamera(dt) {
        const p = this.player;
        const d = this.dialogue;
        d.time += dt;
        const npc = d.item;
        const yaw = Math.atan2(npc.x - p.x, npc.z - p.z);
        const t = this.reducedMotion.matches ? 1 : 1 - Math.exp(-6 * d.time);
        const h = npc.id === 'wizard' ? 1.45 : 0.91;
        const side = this.camera.aspect < 1 ? 0.48 : 0.78;
        const a = yaw + Math.PI;
        const x = p.x + Math.sin(a) * 1.55 + Math.cos(a) * side;
        const z = p.z + Math.cos(a) * 1.55 - Math.sin(a) * side;
        CAM.set(x, Math.max(p.y + 1.25, this.world.heightAt(x, z) + .65), z);
        LOOK.set(npc.x, this.world.heightAt(npc.x, npc.z) + h - .3, npc.z);
        this.rig.update(dt, p, this.world);
        if (this.world.solidAt(CAM.x, CAM.y, CAM.z)) return;
        this.camera.position.lerp(CAM, t);
        this.camera.lookAt(TMP.copy(this.rig.pivot).lerp(LOOK, t));
    }

    /** Ao terminar, afasta a câmera para revelar a paisagem. No cume,
     * a câmera termina voltada para o rio, além do assento de pedra. */
    _outroCamera(dt) {
        const p = this.player;
        this.outroT += dt;
        const t = this.reducedMotion.matches ? 0 : Math.min(1, this.outroT / this.outroDuration);
        const k = t * t * (3 - 2 * t);
        const departure = this.world.departure;
        if (departure?.started) {
            // Dois assentos acompanham o casco até o centro da corrente.
            const { boat, frodo, sam, y, row } = departure;
            boat.position.z = 27 + 14 * k;
            for (const [passenger, offset] of [[frodo, .57], [sam, -.57]]) {
                passenger.object.position.set(0, y + .21 - passenger.seatHeight, boat.position.z + offset);
                passenger.object.rotation.y = 0;
                passenger.update(dt, { mode: 'row', speed: 1 });
            }
            row(frodo, sam);
            this.camera.position.set(4.5 + k * 3, y + 2 + k * 4, boat.position.z - 4 - k * 6);
            this.camera.lookAt(0, y + .55, boat.position.z + k * 2);
            return;
        }
        if (p.pose === 'sit') {
            if (this.world.ringVision && this.visionEl) {
                const strength = THREE.MathUtils.smoothstep(t, .19, .48) * (1 - THREE.MathUtils.smoothstep(t, .65, 1));
                this.visionEl.style.opacity = String(strength * .92);
            }
            // O encosto fica atrás do portador. O plano lateral gira dentro
            // do raio de 7 m das colunas, sem cruzar o encosto nem a estátua.
            const offset = Math.min(1, this.camera.aspect);
            this.camera.position.set(p.x - 2 + 3.12 * k, p.y + .98 + 1.45 * k, p.z - 2.25 - 2.87 * k);
            this.camera.lookAt(p.x - (.4 + .57 * k) * offset, p.y + .6, p.z);
            return;
        }
        p.camYaw = this.outroYaw + .56 * k;
        this.rig.update(dt, p, this.world, k);
    }

    /** Abertura: voo da vista do capítulo até a câmera de jogo (2 s, interrompível). */
    _updateIntro(dt) {
        this.introT += dt;
        const world = this.world;
        const t = clamp(this.introT / 2, 0, 1);
        const e = t * t * (3 - 2 * t);
        const o = world.overview;
        const l = world.overviewLook;
        // posição final = câmera de jogo já com colisão
        this.rig.snap(this.player);
        this.rig.update(dt, this.player, world);
        CAM.copy(this.camera.position);
        LOOK.copy(this.rig.pivot);
        const ox = l.x + o.x;
        const oz = l.z + o.z;
        const oy = Math.max(l.y + o.y, world.heightAt(ox, oz) + 2.4);
        this.camera.position.set(lerp(ox, CAM.x, e), lerp(oy, CAM.y, e), lerp(oz, CAM.z, e));
        TMP.set(lerp(l.x, LOOK.x, e), lerp(l.y, LOOK.y, e), lerp(l.z, LOOK.z, e));
        this.camera.lookAt(TMP);
        if (t >= 1) {
            this.state = 'playing';
            this.hud.setState('playing');
            this.input.enabled = true;
            this.input.consumeInteract();
            this.bestGoalD = undefined;
            if (this.skipEl) this.skipEl.hidden = true;
            this.hud.el.chapterCard.hidden = true;
            this.hud.say(this._hint(), this.chapter.hintTouch ? 6 : 4);
        }
    }

    _followCamera(dt) {
        if (!this.world) return;
        this.rig.update(dt, this.player, this.world);
    }

    _updateNpcs(dt) {
        const world = this.world;
        let maxAlert = 0;
        this.player.hidden = world.hides?.some((h) => Math.hypot(this.player.x - h.x, this.player.z - h.z) < h.r);
        for (const r of world.riders) {
            const ev = r.update(dt, this.player, world);
            maxAlert = Math.max(maxAlert, r.alert, ev === 'chase' ? 0.85 : 0);
            if (ev === 'caught') {
                if (this.player.hurt(1)) {
                    this.caught += 1;
                    this.audio.danger();
                    this.hud.flashHit();
                    this.hud.setHearts(this.player.health, this.player.maxHealth);
                    this.hud.say('Os Cavaleiros alcançaram você.', 3);
                    if (!this.player.alive) this._defeat('Os Cavaleiros levaram o portador.');
                    else {
                        // Empurra para longe do cavalo, sem atravessar árvore.
                        const nx = this.player.x + Math.sin(r.yaw) * 2.4;
                        const nz = this.player.z + Math.cos(r.yaw) * 2.4;
                        if (!world.blockedAt(nx, nz, 0.42)) {
                            this.player.x = nx;
                            this.player.z = nz;
                        }
                    }
                }
            } else if (ev === 'chase' && Math.random() < dt * 0.4) {
                this.audio.danger();
            }
        }
        this.hud.setStealth(world.riders.length ? maxAlert : 0, Boolean(this.player.hidden));
        const previous = world.duel?.mode;

        const striker = world.goblins.find((g) => g.alive && g.mode === 'attack' && !g.struck);
        this.warn.visible = Boolean(striker);
        if (striker) {
            const at = striker.group.position;
            this.warn.position.set(at.x, at.y + (striker.hero.height || 1.3) + 0.3, at.z);
            this.warn.scale.setScalar(0.6 + 1.2 * striker.t);
        }
        for (const g of world.goblins) {
            const ev = g.update(dt, this.player, world);
            if (ev === 'hit') {
                // Nos primeiros 120 ms, a esquiva também rebate uma arma
                // comum. A onda do martelo só pode ser evitada.
                if (this.player.dodgeT > .1 && g !== world.duel) {
                    g.mode = 'stagger';
                    g.t = 0;
                    this.fx.hit(g);
                    this.audio.chime();
                    this._impact(0.35, 0.03);
                    this.hud.say('Defesa perfeita · +35', 1);
                    this.score += 35;
                } else if (this.player.hurt(1)) {
                    this._impact(0.06, 0.07);
                    this.audio.hit();
                    this.hud.flashHit();
                    this.hud.setHearts(this.player.health, this.player.maxHealth);
                    if (!this.player.alive) this._defeat(this.chapter.id === 'mines'
                        ? 'A escuridão das minas venceu.' : 'Recupere o fôlego e siga de onde parou.');
                }
            }
        }
        if (world.duel) {
            const duel = world.duel;
            if (duel.mode !== previous) {
                if (duel.mode === 'windup') this.audio.danger();
                if (duel.mode === 'recover') this.audio.hit();
            }
            this.hud.setDuel(duel);
            if (!duel.alive && world.duelObjective) {
                const objective = world.duelObjective;
                if (this.hud.el.objective.textContent !== objective) this.hud.el.objective.textContent = objective;
            }
        }
    }

    _updateInteract() {
        // 0,6 s depois de fechar um diálogo o E é ignorado (criança aperta E repetido)
        if (performance.now() - (this.dialogClosedAt ?? -1e4) < 600) this.input.consumeInteract();
        const near = nearestInteractable(this.player, this.world.interactables);
        this.hud.setPrompt(near ? near.label : '');
        // Páginas, portas e passagens valem ao encostar. Conversas, o Anel,
        // o juramento e o trono continuam esperando a decisão do jogador.
        const auto = near && (near.kind === 'page' || (near.kind === 'goal' && !near.ask && !near.sit))
            && Math.hypot(near.x - this.player.x, near.z - this.player.z) < near.r * 0.7;
        if ((!this.input.consumeInteract() && !auto) || !near) return;

        if (near.kind === 'talk') {
            this._openDialogue(near.speaker || 'Viajante', near.lines, near);
            return;
        }
        if (near.kind === 'page') {
            this._takePage(near);
            return;
        }
        if (near.kind === 'ring') {
            near.done = true;
            near.mesh.visible = false;
            this.player.setHasRing(true);
            this.hud.setRing(true);
            this.score += 120;
            this.audio.pickup();
            this.hud.say(this.chapter.id === 'battle' ? 'O Anel caiu nas mãos de Isildur.' : 'Frodo recebeu o Anel.', 4);
            this._completeChapter();
            return;
        }
        if (near.kind === 'goal') {
            // Alguns destinos têm uma última conversa antes de seguir.
            if (near.lines) this._openDialogue(near.speaker, near.lines, near);
            else this._reachGoal(near);
        }
    }

    _reachGoal(near) {
        near.done = true;
        this.audio.chime();
        this.score += 100;
        if (near.sit) {
            if (this.visionEl) this.visionEl.style.opacity = '0';
            // cena final: o portador se senta e a câmera gira devagar
            this.player.x = near.sit.x;
            this.player.z = near.sit.z;
            this.player.y = near.sit.seatY - this.player.hero.seatHeight;
            this.player.yaw = this.player.facing = near.sit.yaw;
            this.player.setPose('sit');
            this.player.sync();
        }
        if (this.world.departure) {
            this.world.departure.started = true;
            this.player.yaw = this.player.facing = 0;
            this.player.sync();
        }
        this._completeChapter(this.world.departure ? 5400 : near.sit ? 2700 : 1000);
    }

    _takePage(page) {
        page.done = true;
        page.mesh.visible = false;
        this.pages++;
        this.seekPage = false;
        this.bestGoalD = Infinity;
        this.score += 80;
        this.audio.pickup();
        this.hud.setPages(this.pages, CHAPTERS.length);
        this.hud.say('Página da crônica · +80', 1.6);
    }

    _openDialogue(speaker, lines, item) {
        this.guide.hide();
        this.hintT = 0;
        this.dialogue = { speaker, lines: [...lines], item, time: 0 };
        this.player.root.visible = true;
        this.input.release();
        this.state = 'dialogue';
        this.hud.setState('dialogue');
        this.hud.setPrompt('');
        this.input.exitLock();
        this.input.enabled = true;
        readPage(this.hud, this.dialogue, 0);
    }

    _advanceDialogue() {
        if (!this.dialogue) return;
        if (this.dialogue.page + 1 < this.dialogue.lines.length) {
            readPage(this.hud, this.dialogue, this.dialogue.page + 1);
            this.audio.chime();
            return;
        }
        const item = this.dialogue.item;
        if (item) item.done = true;
        this.dialogue = null;
        this.hud.hideDialogue();
        this.dialogClosedAt = performance.now(); // E apertado várias vezes não reabre a conversa
        this.state = 'playing';
        this.hud.setState('playing');
        this.input.consumeAttack();
        this.input.consumeInteract();
        if (item?.kind === 'goal') {
            this._reachGoal(item);
            return;
        }
        if (!this.mobile) this.input.requestLock();
    }

    /**
     * Guarda um ponto de chão firme na trilha (no máx. 8, ≥ 2 m entre si).
     * Firme = no chão, bem acima da fenda e fora de colisores.
     */
    _markSafe(force = false) {
        const p = this.player;
        const w = this.world;
        if (!w) return;
        if (!force && !(p.grounded && p.y > w.fallY + 4 && w.heightAt(p.x, p.z) > w.fallY + 4)) return;
        if (w.blockedAt(p.x, p.z, 0.45)) return;
        const last = this.trail[this.trail.length - 1];
        if (!force && last && Math.hypot(last.x - p.x, last.z - p.z) < 2) return;
        this.trail.push({ x: p.x, z: p.z });
        if (this.trail.length > 8) this.trail.shift();
    }

    /** Leva o portador a um ponto da trilha (`back` = quantos pontos voltar). */
    _respawn(back = 0) {
        const p = this.player;
        const w = this.world;
        const t = this.trail;
        const pt = t.length ? t[Math.max(0, t.length - 1 - back)] : w.spawn;
        // remove o que veio depois (o lugar ruim não vira ponto de volta)
        if (t.length) t.length = Math.max(1, t.length - back);
        p.x = pt.x;
        p.z = pt.z;
        p.y = w.heightAt(p.x, p.z);
        p.stop();
        p.invuln = 1;
        p.sync();
        this.rig.snap(p);
        p.camYaw = p.yaw + Math.PI;
        this.stuck.t = 0;
        this.stuck.warned = false;
    }

    /** Pausa › "Voltar ao caminho" ou detecção automática de "preso". */
    _unstick(msg) {
        if (!this.world) return;
        this._respawn(Math.min(2, Math.max(0, this.trail.length - 1)));
        this.hud.say(msg, 3);
    }

    _checkHazards(dt) {
        const world = this.world;
        const p = this.player;
        // posição inválida (NaN) nunca deveria acontecer — se acontecer, volta ao início
        if (!Number.isFinite(p.x + p.y + p.z)) {
            this.trail.length = 0;
            this._respawn(0);
            return;
        }
        // chão firme: tenta guardar um ponto a cada 0,5 s
        this.safe.t += dt;
        if (this.safe.t > 0.5) {
            this.safe.t = 0;
            this._markSafe();
        }
        if (p.y < world.fallY) {
            // caiu: perde um coração e volta ao último chão firme
            p.hurt(1); // sem efeito se ainda estiver invulnerável
            this.hud.flashHit();
            this.hud.setHearts(p.health, p.maxHealth);
            this.audio.danger();
            if (!p.alive) {
                this._defeat('A fenda engoliu o portador.');
                return;
            }
            this._respawn(0);
            this.hud.say('Cuidado com a beirada! Você voltou para o chão firme.', 3);
            return;
        }
        // preso: pede movimento e não sai de um raio de 0,6 m
        const st = this.stuck;
        if (p.wantsMove && p.grounded) {
            st.t += dt;
            if (Math.hypot(p.x - st.x, p.z - st.z) > 0.6) {
                st.x = p.x;
                st.z = p.z;
                st.t = 0;
                st.warned = false;
            }
            if (st.t > 4 && !st.warned) {
                st.warned = true;
                this.hud.say(this.mobile ? 'Preso? Tente pular — ou espere que eu te tiro daí.' : 'Preso? Pule com Espaço — ou espere que eu te tiro daí.', 3.5);
            }
            if (st.t > 8) this._unstick('Você voltou para o caminho.');
        } else {
            st.t = 0;
            st.x = p.x;
            st.z = p.z;
        }
        if (world.shadowZ !== undefined && this.player.z > world.shadowZ && !world.shadowAwake) {
            world.shadowAwake = true;
            this.audio.roar();
            this.hud.say('O Balrog surgiu. Corra pela ponte!', 4);
        }
    }

    async _completeChapter(hold = 1100, { skipped = false } = {}) {
        if (this.state === 'transition' || this.state === 'scene') return;
        this.state = 'scene';
        this.outroT = 0;
        this.player.stop();
        this.comboEl.hidden = true;
        this.outroDuration = hold / 1000;
        this.outroYaw = this.player.camYaw;
        this.player.root.visible = true;
        this.hud.setState('scene');
        this.hud.setStealth(0);
        this.hud.setPrompt('');
        this.guide.hide();
        this.input.enabled = false;
        this.input.release();
        this.input.exitLock();
        if (!skipped) this.score += 200;
        const { taken, total } = this.world.sparks || {};
        if (total && taken >= (this.settings.found[this.chapter.id]?.[0] ?? 0)) this.settings.found[this.chapter.id] = [taken, total];
        this.hud.say(skipped ? 'Capítulo pulado.' : (this.chapter.roman === 'Prólogo' ? 'Prólogo' : 'Capítulo ' + this.chapter.roman) + ' concluído'
            + (total ? ` · ✦ ${taken}/${total}` : ''), this.outroDuration);
        await wait(this.reducedMotion.matches ? Math.min(hold, 600) : hold);

        const next = this.chapterIndex + 1;
        this.settings.unlocked = Math.max(this.settings.unlocked, Math.min(next, CHAPTERS.length - 1));
        this.saveSettings();

        if (next >= CHAPTERS.length) {
            this._victory();
            return;
        }
        try {
            await this._travel(next);
        } catch (err) {
            console.error('[jornada] viagem', err);
            this.busy = false;
            this.toMenu('A viagem tropeçou. Escolha o capítulo para continuar.');
        }
    }

    _defeat(reason) {
        if (this.state === 'defeat') return;
        this.guide.hide();
        this.player.root.visible = true;
        this.state = 'defeat';
        this.hud.setState('defeat');
        this.hud.setPrompt('');
        this.input.exitLock();
        this.input.enabled = true;
        this.audio.danger();
        this.hud.showDefeat(statsBlock([
            ['Capítulo', this.chapter.title],
            ['Tempo', formatTime(this.elapsed)],
            ['Páginas', `${this.pages}/${CHAPTERS.length}`]
        ]));
        const p = document.querySelector('#defeatReason');
        if (p) p.textContent = reason;
    }

    _victory() {
        this.state = 'victory';
        this.hud.setState('victory');
        this.input.exitLock();
        this.input.enabled = true;
        const total = this.score + this.pages * 50 + Math.max(0, 600 - Math.floor(this.elapsed));
        if (total > this.settings.best) this.settings.best = total;
        this.settings.saved = null; // jornada completa: o menu volta a "Jogar"
        this.saveSettings();
        this.audio.chime();
        this.hud.showVictory(statsBlock([
            ['Glória', String(total)],
            ['Tempo', formatTime(this.elapsed)],
            ['Páginas', `${this.pages}/${CHAPTERS.length}`],
            ['Centelhas', String(this.sparks)],
            ['Inimigos derrotados', String(this.kills)]
        ]));
        this.hud.setBest(this.settings.best);
    }

    /** Ganchos de teste (só com ?debug=1): troca de capítulo, teleporte, câmera, medidas. */
    _debugHooks() {
        const g = this;
        window.__lab = {
            game: g,
            stage: g.stage,
            /** Vai direto para um capítulo pelo índice e pula a abertura. */
            async goto(i) {
                g.busy = false;
                await g.start(i);
                if (g.state === 'intro') {
                    g._skip();
                    g._updateIntro(0);
                }
                return g.chapter.id;
            },
            tp(x, z, yaw) {
                g.player.x = x;
                g.player.z = z;
                g.player.y = g.world.heightAt(x, z);
                if (yaw !== undefined) g.player.yaw = g.player.facing = yaw;
                g.player.sync();
                return [x, g.player.y, z];
            },
            cam(yaw, pitch = 0.24, dist = 5) {
                g.player.camYaw = yaw;
                g.player.camPitch = pitch;
                g.player.camDist = dist;
                g.rig.free = dist;
            },
            /** Câmera livre: congela o jogo em 'pause' e posiciona à mão. */
            free(px, py, pz, tx, ty, tz) {
                g.state = 'pause';
                g.camera.position.set(px, py, pz);
                g.camera.lookAt(tx, ty, tz);
            },
            unfreeze() {
                g.state = 'playing';
                g.input.enabled = true;
            },
            hud(v) {
                g.hud.showHud(v);
                document.querySelector('.game-shell > header').style.display = v ? '' : 'none';
            },
            stats() {
                return { ...g.stage.stats(), state: g.state, chapter: g.chapter?.id, pos: [g.player.x, g.player.y, g.player.z].map((v) => +v.toFixed(1)) };
            },
            /** fps médio em `s` segundos de requestAnimationFrame. */
            fps(s = 2) {
                return new Promise((res) => {
                    let n = 0;
                    const t0 = performance.now();
                    const f = () => {
                        n++;
                        if (performance.now() - t0 < s * 1000) requestAnimationFrame(f);
                        else res(Math.round(n / s));
                    };
                    requestAnimationFrame(f);
                });
            },
            interact() {
                g.input.interactPressed = true;
            },
            /** estado físico do portador (testes de pulo/velocidade) */
            body() {
                const p = g.player;
                return { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), vy: +p.vy.toFixed(2), speed: +p.speed.toFixed(2), grounded: p.grounded, mode: p.state.mode, state: g.state };
            },
            camera() {
                const c = g.camera.position;
                return { x: +c.x.toFixed(2), y: +c.y.toFixed(2), z: +c.z.toFixed(2), free: +g.rig.free.toFixed(2), solid: g.world.solidAt(c.x, c.y, c.z, 0) };
            }
        };
    }
}

function boot() {
    const game = new Game();
    game.init().catch((err) => {
        console.error(err);
        game.hud.showError(err?.message || 'Falha ao iniciar a jornada.');
    });
}

boot();
