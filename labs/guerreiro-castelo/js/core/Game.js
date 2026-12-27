/**
 * Engine principal do jogo (three.js r185 sobre o palco compartilhado labs/shared/gfx/stage.js).
 * Orquestra ciclo de renderização, física, IA, áudio, HUD e transições de fases.
 *
 * Tempo: o palco já limita dt a 1/20 s (sem salto de física depois de um engasgo) e para
 * de desenhar com a aba oculta. Hitstop: `hitstop(s)` desacelera a simulação a 6 % por
 * alguns centésimos no impacto de um golpe — a câmera segue no tempo real (o tremor continua).
 *
 * Nunca preso:
 *   aba oculta / janela sem foco → pausa e solta todas as teclas
 *   chão seguro: a cada 0,4 s com Dico no chão guarda a posição (referencial do nível);
 *   caiu 20 m abaixo dela, saiu do mapa (y < −30) ou ficou 4 s em queda livre → volta
 *   para o último chão seguro, sem perder vida (modo gentil)
 *   vida zerou → no modo Fácil, Teco devolve dois corações na hora; no Aventura,
 *   reinicia do último checkpoint com a vida cheia
 *
 * Um botão só: `context()` decide o que a ação faz agora. Guarda acordado perto → golpe;
 * algo para usar → usa; barril ao alcance → golpe; senão pula (Espaço) ou golpeia (toque).
 */

import * as THREE from 'three';
import { createStage } from '../../../shared/gfx/stage.js';
import { preload } from '../../../shared/gfx/assets.js';
import { pickTier } from '../../../shared/gfx/core.js';
import { QUALITY } from './QualitySettings.js?v=50';
import { AudioManager } from './AudioManager.js?v=60';
import { InputManager } from './InputManager.js?v=60';
import { CollisionWorld } from '../world/CollisionWorld.js?v=50';
import { WeatherSystem } from '../world/WeatherSystem.js?v=60';
import { Ocean } from '../world/Sea.js?v=60';
import { StormController } from '../world/StormController.js?v=50';
import { ArrowSystem } from '../world/ArrowSystem.js?v=60';
import { InteractionSystem } from '../game/InteractionSystem.js?v=60';
import { CutsceneManager } from '../game/CutsceneManager.js?v=50';
import { DialogueManager } from '../game/DialogueManager.js?v=60';
import { QuestManager } from '../game/QuestManager.js?v=60';
import { CombatSystem } from '../game/CombatSystem.js?v=60';
import { CheckpointManager } from '../game/CheckpointManager.js?v=60';
import { StoryDirector } from '../game/StoryDirector.js?v=60';
import { SceneManager, CHECKPOINT_STAGE } from './SceneManager.js?v=60';
import { ThirdPersonCamera } from '../player/ThirdPersonCamera.js?v=60';
import { Player } from '../player/Player.js?v=60';
import { Teco } from '../characters/Teco.js?v=60';
import { Camila } from '../characters/Camila.js?v=50';
import { HUD } from '../ui/HUD.js?v=60';
import { Menu } from '../ui/Menu.js?v=60';
import { PauseMenu } from '../ui/PauseMenu.js?v=60';
import { ObjectiveMarker } from '../ui/ObjectiveMarker.js?v=60';
import { SETTINGS_KEY, STAGE_ASSETS, NEXT_STAGE } from './assets.js?v=60';
import { MODES } from './Modes.js?v=60';
import { Narrator } from './Narrator.js?v=60';
import { Navigator } from '../world/Navigator.js?v=60';
import { Stars } from '../world/Stars.js?v=60';
import { Sparkles, Emotes, Ripple } from '../world/Effects.js?v=60';
import { Toys } from '../world/Toys.js?v=60';
import { AutoPilot } from '../game/AutoPilot.js?v=60';
import { Guide } from '../game/Guide.js?v=60';
import { TapPicker } from '../game/TapPicker.js?v=60';
import { Coach } from '../ui/Coach.js?v=60';

/** Estrelas que valem um coração de volta. */
const STARS_PER_HEART = 10;
/** Guarda acordado mais perto que isto: o botão de ação vira espada. */
const FIGHT_RANGE = 3.2;

const _burst = new THREE.Vector3();
/* respostas de context(), reaproveitadas a cada quadro */
const FIGHT = { kind: 'fight', guard: null };
const HIT = { kind: 'hit', toy: null };
const USE = { kind: 'use', item: null };
const IDLE = { kind: 'idle' };

export class Game {
    constructor(canvas) {
        this.canvas = canvas;
        this.stage = null;
        this.scene = null;
        this.camera = null;
        this.cameraRig = null;
        this.quality = QUALITY.high;
        this.paused = false;
        this.running = false;
        this.loading = false;
        this.inventory = { keys: 0, cellKey: false, stars: 0 };
        this.mode = MODES.easy;
        this.stageId = null;
        this.time = 0;
        this._hitstop = 0;
        this._safe = new THREE.Vector3();
        this._safeParent = null;
        this._safeT = 0;
    }

    /** Congela a simulação por `t` s (impacto de golpe). */
    hitstop(t) {
        this._hitstop = Math.max(this._hitstop, t);
    }

    async init() {
        this._loadSettings();

        const manager = new THREE.LoadingManager();
        manager.onProgress = (_u, done, total) => this.menu?.setProgress(Math.min(0.98, done / Math.max(total, 40)));
        this.stage = createStage({
            canvas: this.canvas, tier: this.quality.tier, preset: 'noite-lua', fov: 54.4, near: 0.12, loadingManager: manager
        });
        if (!this.stage) throw new Error('WebGL 2 indisponível');
        this.scene = this.stage.scene;
        this.camera = this.stage.camera;
        this.camera.position.set(0, 2, 6);
        this.stage.focus = new THREE.Vector3();

        /* Atores persistentes ficam aqui (invisíveis) entre um nível e outro. */
        this.limbo = new THREE.Group();
        this.limbo.visible = false;
        this.scene.add(this.limbo);

        this.cameraRig = new ThirdPersonCamera(this.camera);

        // Sistemas centrais
        this.audio = new AudioManager();
        this.input = new InputManager(this.canvas);
        this.collision = new CollisionWorld();
        this.weather = new WeatherSystem(this);
        this.ocean = new Ocean(this);
        this.storm = new StormController(this, this.quality);
        this.arrows = new ArrowSystem(this.scene);
        this.interact = new InteractionSystem(this.camera);
        this.cutscenes = new CutsceneManager(this.cameraRig);
        this.dialogue = new DialogueManager(this);
        this.quests = new QuestManager(this);
        this.combat = new CombatSystem();
        this.checkpoints = new CheckpointManager();
        this.story = new StoryDirector(this);
        this.sceneMgr = new SceneManager(this);
        this.narrator = new Narrator();
        this.narrator.enabled = this._voice !== false;
        this.navigator = new Navigator(this.collision);
        this.pilot = new AutoPilot(this);
        this.guide = new Guide(this);
        this.picker = new TapPicker(this);
        this.stars = new Stars(this);
        this.sparkles = new Sparkles(this.scene, this.camera);
        this.emotes = new Emotes(this.limbo);
        this.ripple = new Ripple(this.limbo);
        this.toys = new Toys(this);

        // UI
        this.hud = new HUD(this);
        this.coach = new Coach(this, this._coached);
        this.menu = new Menu(this);
        this.pauseMenu = new PauseMenu(this);
        this.marker = new ObjectiveMarker(this);

        /* Aba escondida (ou app em segundo plano) no meio da aventura: abre a pausa.
           O palco já para de desenhar; sem isto o jogo voltava andando sozinho. */
        this._onVisibility = () => {
            if (document.hidden && this.running && !this.paused && !this.loading) this.pauseMenu.toggle(true);
            /* a trilha é um bordão contínuo: sem isto seguia tocando na aba escondida */
            if (document.hidden) this.audio.ctx?.suspend();
            else this.audio.ctx?.resume();
        };
        document.addEventListener('visibilitychange', this._onVisibility);
        /* Janela perdeu o foco (alt-tab, notificação, ligação): também pausa. */
        this._onBlur = () => {
            if (this.running && !this.paused && !this.loading && !this._failing) this.pauseMenu.toggle(true);
        };
        window.addEventListener('blur', this._onBlur);

        // Atores principais
        this.player = new Player(this.collision);
        this.teco = new Teco();
        this.camila = new Camila();
        this.limbo.add(this.player.root, this.teco.root, this.camila.root);
        this.player.onRescue = () => this._rescue();
        this.setMode(this.mode);

        await Promise.all([preload(STAGE_ASSETS.home), this.stage.ready]);
        this.menu.setProgress(1);

        /* O fundo do menu é a própria sala da lareira, com a câmera passeando devagar. */
        await this.sceneMgr.load('home', 'menu');
        this.menu.show();
        /* menu na tela: agora descem as armas de Dico e o estágio em que a criança vai entrar */
        this.equipped = this.player.equip();
        this._prefetch(CHECKPOINT_STAGE[this.checkpoints.load()?.checkpoint] || 'ship');
        if (this.checkpoints.load()?.checkpoint === 'home_intro') this._prefetch('ship');
    }

    /** Baixa um estágio em segundo plano, sem atrasar o quadro atual. */
    _prefetch(stageId) {
        const run = () => preload(STAGE_ASSETS[stageId]);
        if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1500 });
        else setTimeout(run, 400);
    }

    setMode(mode) {
        this.mode = mode;
        this.player.gentle = mode.easy;
        this.input.simple = mode.easy;
        if (mode.easy) this.input.exitLock();
        /* travas de toque que o modo Fácil não mostra não podem ficar ligadas */
        this.input.touch.sprint = this.input.touch.crouch = false;
        for (const btn of document.querySelectorAll('.touch-chip')) btn.setAttribute('aria-pressed', 'false');
        this.cameraRig.follow = mode.camera;
        document.body.dataset.mode = mode.id;
        if (this.weather.interior) this.weather.apply(this.weather.preset);
    }

    _loadSettings() {
        /* sem escolha salva: celular e máquinas modestas começam no Baixo/Médio */
        this.quality = QUALITY[pickTier('auto')] || QUALITY.high;
        try {
            const raw = localStorage.getItem(SETTINGS_KEY);
            if (raw) {
                const s = JSON.parse(raw);
                if (s.quality && QUALITY[s.quality]) this.quality = QUALITY[s.quality];
                if (s.mode && MODES[s.mode]) this.mode = MODES[s.mode];
                this._voice = s.voice;
                this._coached = s.coached;
                this._volume = s.volume;
            }
        } catch { /* privado */ }
    }

    setQuality(q) {
        this.quality = q;
        this.stage.setTier(q.tier);
    }

    startNewGame() {
        this.audio.unlock();
        this.story.resetFlags();
        this.inventory = { keys: 0, cellKey: false, stars: 0 };
        this.hud.setStars(0);
        this.checkpoints.clear();
        this.menu.hide();
        this.hud.show();
        this.running = true;
        this.paused = false;
        this.loadStage('home', 'home_intro');
    }

    continueGame() {
        this.audio.unlock();
        const data = this.checkpoints.load();
        this.menu.hide();
        this.hud.show();
        this.running = true;
        this.paused = false;
        if (data && data.checkpoint) {
            this.story.applySave(data);
            this.checkpoints.current = data.checkpoint;
            const stage = CHECKPOINT_STAGE[data.checkpoint] || data.level || 'home';
            this.loadStage(stage, data.checkpoint);
        } else {
            this.loadStage('home', 'home_intro');
        }
    }

    /** Volta ao menu (pausa → sair). */
    quitToMenu() {
        this.running = false;
        this.narrator.stop();
        this.hud.hide();
        this.loadStage('home', 'menu').then(() => this.menu.show());
    }

    /**
     * Troca de estágio atrás do véu preto: a cena só reaparece quando o nível novo
     * terminou de montar (modelos, terreno, shaders).
     */
    async loadStage(stageId, checkpoint = null) {
        const token = (this._loadToken = (this._loadToken || 0) + 1);
        const overlay = document.getElementById('fade');
        this.loading = true;
        if (overlay) {
            overlay.style.transition = 'opacity 0.25s ease';
            overlay.classList.add('is-active', 'is-loading');
        }
        /* duas montagens ao mesmo tempo misturariam cena e colisão dos dois níveis */
        while (this._sceneLoad) await this._sceneLoad;
        if (token !== this._loadToken) return;
        this.dialogue.clear();
        this.narrator.stop();
        this.pilot.stop();
        this.input.lockLost = false;
        this.stageId = stageId;
        try {
            const load = Promise.all([preload(STAGE_ASSETS[stageId]), stageId === 'home' ? null : this.equipped])
                .then(() => this.sceneMgr.load(stageId, checkpoint));
            this._sceneLoad = load.catch(() => {});
            await load;
        } catch (err) {
            console.error('[Guerreiro] falha ao montar o estágio', stageId, err);
        }
        this._sceneLoad = null;
        if (token !== this._loadToken) return;
        this.loading = false;
        this._failing = false;
        this._safeParent = null;
        this._airT = 0;
        this.input.release();
        this.guide.reset();
        this.hud.setStars(this.inventory.stars || 0);
        if (NEXT_STAGE[stageId] && checkpoint !== 'menu') this._prefetch(NEXT_STAGE[stageId]);
        if (checkpoint !== 'menu') this.hud.showLevelName(stageId);
        if (overlay) {
            overlay.style.transition = 'opacity 0.9s ease';
            requestAnimationFrame(() => overlay.classList.remove('is-active', 'is-loading'));
        }
    }

    fadeTo(duration, onMid, outDuration) {
        const overlay = document.getElementById('fade');
        if (!overlay) {
            onMid?.();
            return;
        }
        overlay.style.transition = `opacity ${duration}s ease`;
        overlay.classList.add('is-active');
        const token = this._loadToken;
        setTimeout(() => {
            if (token !== this._loadToken) return; // outro estágio (derrota, menu, reinício) já assumiu o véu
            onMid?.();
            setTimeout(() => {
                if (this.loading) return; // loadStage devolve a imagem quando terminar
                overlay.style.transition = `opacity ${outDuration || duration}s ease`;
                overlay.classList.remove('is-active');
            }, 60);
        }, duration * 1000);
    }

    failCheckpoint(reason) {
        if (this._failing) return;
        this._failing = true;
        this.audio.play('fail');
        /* Derrota sem castigo: volta ao último ponto salvo com a vida cheia. */
        this.hud.showToast(`${reason || 'Ops!'} Vamos tentar de novo.`, 3);
        this.fadeTo(1.2, () => {
            this.player.heal();
            const cp = this.checkpoints.current || 'home_intro';
            const stage = CHECKPOINT_STAGE[cp] || 'home';
            const data = this.checkpoints.load();
            if (data) this.story.applySave(data);
            this.loadStage(stage, cp);
        });
    }

    /** Modo Fácil: em vez de cair, Dico ganha dois corações de Teco e segue. */
    _rescue() {
        this.audio.play('heart');
        this.hud.showToast('Teco trouxe corações para você!', 2.6);
        this.emotes.show(this.teco.root, 'heart', 1.2, 2.2);
        this.sparkles.burst(this.player.worldPosition(_burst).setY(_burst.y + 1.2), 18, { party: true });
        this.teco.cheer();
    }

    addStars(n) {
        const before = this.inventory.stars || 0;
        const now = before + n;
        this.inventory.stars = now;
        this.hud.setStars(now);
        if (Math.floor(now / STARS_PER_HEART) === Math.floor(before / STARS_PER_HEART)) return;
        this.audio.play('heart');
        this.hud.praise(`${Math.floor(now / STARS_PER_HEART) * STARS_PER_HEART} estrelas!`);
        this.player.health = Math.min(this.player.maxHealth, Math.floor(this.player.health + 1));
    }

    /** Objetivo cumprido: confete, som e elogio. */
    celebrate() {
        if (!this.running || this.loading || this._failing) return;
        this.audio.play('success');
        this.hud.praise();
        this.sparkles.burst(this.player.worldPosition(_burst).setY(_burst.y + 1.3), 26, { party: true, speed: 2.8 });
        this.teco.cheer();
    }

    /** O que o botão de ação faz agora: { kind, item? }. */
    context() {
        const p = this.player;
        for (const guard of this.combat.guards) {
            if (!guard.alive || guard.ai.state === 'SLEEP' || Math.abs(guard.position.y - p.position.y) > 1.6) continue;
            if (Math.hypot(guard.position.x - p.position.x, guard.position.z - p.position.z) > FIGHT_RANGE) continue;
            FIGHT.guard = guard;
            return FIGHT;
        }
        const item = this.interact.prompt;
        HIT.toy = p.armed !== false ? this.toys.near(p.position) : null;
        if (!item) return HIT.toy ? HIT : IDLE;
        /* fora do objetivo vale o mais perto: Teco anda grudado em Dico e taparia todo barril */
        if (HIT.toy && item !== this.marker.item) {
            const at = this.pilot.local(item);
            const near = Math.hypot(HIT.toy.x - p.position.x, HIT.toy.z - p.position.z);
            if (item.object === this.teco.root || near < Math.hypot(at.x - p.position.x, at.z - p.position.z)) return HIT;
        }
        USE.item = item;
        return USE;
    }

    /** `jump`: sem nada por perto, a tecla pula; o botão de toque dá um golpe no ar. */
    _act(jump) {
        const now = this.context();
        const p = this.player;
        this.pilot.stop();
        if (now.kind === 'use') this.interact.use(now.item, p, this);
        else if (now.kind === 'idle' && jump) this.input.move.jump = true;
        else {
            if (now.kind === 'hit') p.facing = Math.atan2(now.toy.x - p.position.x, now.toy.z - p.position.z);
            const foe = now.kind === 'fight' && this.mode.easy ? now.guard : null;
            /* fora do alcance da lâmina, Dico chega perto sozinho e golpeia */
            if (foe && Math.hypot(foe.position.x - p.position.x, foe.position.z - p.position.z) > 2) {
                this.pilot.goTo(foe.position, { guard: foe, reach: 1.5 });
            } else {
                this.input.attack = true;
            }
        }
    }

    /** Pula a abertura ou a conversa inteira (botão "Pular"). */
    skipScene() {
        for (let i = 0; i < 40 && (this.cutscenes.blocking || this.dialogue.blocking); i++) {
            if (this.cutscenes.blocking) this.cutscenes.skip();
            else this.dialogue.advance();
        }
    }

    showEnding() {
        this.running = false;
        this.narrator.stop();
        this.input.exitLock();
        this.hud.hide();
        const total = document.getElementById('endStars');
        if (total) total.textContent = this.inventory.stars || 0;
        this.checkpoints.clear();
        const end = document.getElementById('endOverlay');
        if (end) end.hidden = false;
    }

    tick(dt) {
        this.time += dt;
        const p = this.player;
        if (this.loading) return;

        if (!this.running) {
            // menu: só o cenário de fundo respira
            this.sceneMgr.update(dt);
            this.cutscenes.update(dt);
            p.hero.update(dt, p.anim);
            return;
        }
        if (this.paused) {
            /* Esc também tira da pausa. Antes o retorno vinha antes de ler a tecla: Esc
               não despausava e o toque ficava guardado, pausando de novo ao continuar. */
            this.input.consume('lockLost');
            this.input.consume('advance'); // Espaço na pausa não pula a próxima fala
            if (this.input.consume('pause')) this.pauseMenu.toggle(false);
            return;
        }

        this.input.update();
        this.pilot.update(dt);
        this.cameraRig.chase = this.pilot.active;
        /* na fuga do modo Fácil não há botão de correr: direcional cheio já corre */
        const mv = this.input.move;
        if (this.mode.easy && this.stageId === 'escape' && Math.hypot(mv.x, mv.z) > 0.9) mv.sprint = true;

        /* Esc com o cursor travado: o navegador solta a trava e engole a tecla. */
        if (this.input.consume('pause') || this.input.consume('lockLost')) {
            this.pauseMenu.toggle(true);
            return;
        }

        if (this.input.consume('advance')) {
            if (this.dialogue.active && (this.dialogue.blocking || !this.mode.easy)) {
                /* fala de cena (bloqueante): Espaço só avança; fala solta no meio da ação
                   avança E pula, como antes — não rouba o pulo do jogador */
                if (this.dialogue.blocking) {
                    this.input.move.jump = false;
                    this.input.action = this.input.actionKey = false;
                }
                this.dialogue.advance();
            } else if (this.cutscenes.blocking) {
                /* Espaço / Enter / toque pulam a câmera cinematográfica. */
                this.cutscenes.skip();
                this.input.move.jump = false;
                this.input.action = this.input.actionKey = false;
            }
        }

        const tap = this.input.consume('tap');
        if (tap) {
            if (this.cutscenes.blocking) this.cutscenes.skip();
            else if (this.dialogue.blocking) this.dialogue.advance();
            else this.picker.tap(tap.x, tap.y);
        }
        const key = this.input.consume('actionKey');
        if (this.input.consume('action') || key) this._act(key);

        if (this.input.consume('tab')) {
            const { textContent, dataset } = this.hud.el.objective;
            this.hud.showObjective(textContent, dataset.urgent === 'true');
        }

        const lookDelta = this.input.consumeLook();
        const zoomDelta = this.input.consumeZoom();

        /* hitstop: a simulação anda a 6 % por alguns centésimos; câmera e HUD no tempo real */
        const sdt = this._hitstop > 0 ? dt * 0.06 : dt;
        this._hitstop = Math.max(0, this._hitstop - dt);

        // Passo e movimento do jogador
        const step = p.update(sdt, this.input, this.cameraRig.yaw);
        if (step) {
            this.audio.footstep(p.crouching, this.stageId, p.sprinting);
        }

        // Companheiros
        this.teco.update(sdt, this);
        this.camila.update(sdt, this);

        // Fases (movem navio/plataformas antes da câmera)
        this.sceneMgr.update(sdt);

        // Câmera
        this.cameraRig.update(dt, p, lookDelta, zoomDelta, p.sprinting);
        this.marker.update();

        // Interação
        this.interact.update(p, this);
        if (this.input.consume('interact')) {
            this.interact.tryInteract(p, this);
        }
        this.hud.setContext(this.context());

        // Combate & Projéteis
        this.combat.update(sdt, this);
        this.arrows.update(sdt, this);
        this.toys.update(sdt);

        // Guia, estrelas e balões
        this.quests.update();
        this.guide.update(dt);
        this.coach.update();
        this.stars.update(dt);
        this.sparkles.update(dt);
        this.emotes.update(dt);
        this.ripple.update(dt);

        // Clima & Ambiente
        this.storm.update(dt, this);
        this.weather.update(dt);
        this.collision.update(sdt);
        this.cutscenes.update(dt);
        this.dialogue.update(dt);
        this.audio.update(dt);
        this.hud.update(dt);

        /* Derrota fora das flechas (guarda, tigre): reinicia do checkpoint. */
        if (!p.alive && !this._failing) this.failCheckpoint('Dico caiu…');
        else if (!this._failing) this._safetyNet(dt);
    }

    /**
     * Rede de segurança contra fresta de colisão e queda no vazio: devolve Dico ao último
     * chão seguro do mesmo nível (ou ao checkpoint, se não houver um).
     */
    _safetyNet(dt) {
        const p = this.player;
        const parent = p.root.parent;
        if (p.controller.mode !== 'walk') return;
        this._airT = p.grounded ? 0 : (this._airT || 0) + dt;
        if (p.grounded) {
            this._safeT += dt;
            if (this._safeT > 0.4 || this._safeParent !== parent) {
                this._safeT = 0;
                this._safe.copy(p.position);
                this._safeParent = parent;
            }
            return;
        }
        const lost = p.position.y < -30 || (this._safeParent === parent && p.position.y < this._safe.y - 20) || this._airT > 4;
        if (!lost) return;
        if (this._safeParent === parent) {
            p.position.copy(this._safe);
            p.controller.vx = p.controller.vz = p.controller.vy = 0;
            p.sync();
            this._airT = 0;
            this.cameraRig.snapToPlayer(p);
            this.hud.showToast('De volta ao chão firme.', 2.2);
        } else {
            this.failCheckpoint('Ops!');
        }
    }

    start() {
        this.stage.start((dt) => {
            this.tick(dt);
            this.ocean.update(dt, this.time);
            // a sombra do sol acompanha o jogador
            this.player.root.getWorldPosition(this.stage.focus);
        });
    }
}
