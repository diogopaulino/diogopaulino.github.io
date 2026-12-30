/**
 * Cúpola 64 — laço principal: renderer HDR, câmera orbital, estrelas e o vitral.
 *
 * Quadro: cena em RGBA16F + MSAA → AO → neblina atmosférica → bloom → DoF/raios →
 * ACES + gradação (pipeline de labs/shared/gfx/post.js). O céu físico alimenta o IBL
 * e a luz do sol; a sombra do sol segue o Nico.
 *
 * Resolução adaptativa: a cada 0,6 s mede o fps; abaixo de 50 reduz o pixel ratio em
 * 10 % (piso de 62 % do teto do tier), acima de 58 devolve 5 % até o teto.
 */

import * as THREE from 'three';
import { chooseRoute } from '../../shared/storybook.js';
import { createPipeline } from '../../shared/gfx/post.js';
import { configureTextures } from '../../shared/gfx/textures.js';
import { detectSoftwareGL as softwareGL } from '../../shared/gfx/core.js';
import { sharpRatio, ratioFloor } from '../../shared/gfx/resolution.js';
import { STORAGE_KEY, QUALITY, QUEST, QUOTES, STAR_META, DECKS, SUMMIT_PATH, BUTTONS } from './config.js?v=17';
import { detectMobile, pick, formatTime } from './utils.js?v=13';
import { Input } from './input.js?v=4';
import { GameAudio } from './audio.js?v=3';
import { Hud } from './hud.js?v=17';
import { World } from './world.js?v=21';
import { Player } from './player.js?v=18';
import { Entities } from './entities.js?v=19';
import { Effects } from './effects.js?v=13';

const DEFAULTS = { quality: 'auto', volume: 70, muted: false, best: null, camera: 'auto', got: [], time: 0 };
const smooth = (t) => t * t * (3 - 2 * t);

class Game {
    constructor() {
        this.canvas = document.getElementById('scene');
        this.hud = new Hud();
        this.audio = new GameAudio();
        this.input = new Input(this.canvas);
        this.state = 'boot';
        this.elapsed = 0;
        this.mobile = detectMobile();
        this.settings = this.loadSettings();
        this.bindUi();
        this.boot();
    }

    loadSettings() {
        let saved = {};
        try {
            saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        } catch { /* sem armazenamento ou texto corrompido: começa do zero */ }
        const settings = { ...DEFAULTS, ...saved };
        const got = Array.isArray(settings.got) ? settings.got : [];
        settings.got = STAR_META.map((s) => s.id).filter((id) => got.includes(id));
        settings.time = Number(settings.time) || 0;
        if (!Number.isFinite(settings.volume)) settings.volume = DEFAULTS.volume;
        return settings;
    }

    saveSettings() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch { /* ignore */ }
    }

    qualityPreset() {
        // SoftGL/SwiftShader: sempre low, mesmo com preset salvo em "high".
        if (this.software) return QUALITY.low;
        let key = this.settings.quality;
        if (key === 'auto') {
            const cores = navigator.hardwareConcurrency || 8;
            const memory = navigator.deviceMemory || 8;
            if (this.mobile || cores <= 4 || memory <= 4) key = 'low';
            else key = cores >= 8 && Math.min(innerWidth, innerHeight) >= 700 ? 'high' : 'medium';
        }
        return QUALITY[key] || QUALITY.medium;
    }

    bindUi() {
        const h = this.hud.el;
        h.qualitySelect.value = this.settings.quality;
        h.volumeSlider.value = this.settings.volume;
        h.volumeValue.textContent = this.settings.volume;
        h.volumeSlider.setAttribute('aria-valuetext', this.settings.volume + '%');
        h.cameraSelect.value = this.settings.camera;
        this.hud.setBest(this.settings.best);
        this.hud.setSound(!this.settings.muted);

        h.cameraSelect.addEventListener('change', () => {
            this.settings.camera = h.cameraSelect.value;
            this.saveSettings();
        });
        h.resetButton.addEventListener('click', () => {
            this.clearProgress();
            this.showStars();
        });

        document.getElementById('startButton').addEventListener('click', () => this.start());
        document.getElementById('resumeButton').addEventListener('click', () => this.resume());
        document.getElementById('pauseMenuButton').addEventListener('click', () => this.enterMenu());
        document.getElementById('replayButton').addEventListener('click', () => this.start());
        document.getElementById('retryButton').addEventListener('click', () => this.start());
        document.getElementById('victoryMenuButton').addEventListener('click', () => this.enterMenu());
        document.getElementById('defeatMenuButton').addEventListener('click', () => this.enterMenu());
        h.pauseButton.addEventListener('click', () => {
            if (this.state === 'play') this.pause();
            else if (this.state === 'pause') this.resume();
        });
        h.soundButton.addEventListener('click', (e) => {
            this.toggleMute();
            if (e.detail) h.soundButton.blur(); // senão o Espaço aciona o botão em vez do pulo
        });
        h.qualitySelect.addEventListener('change', () => {
            this.settings.quality = h.qualitySelect.value;
            this.saveSettings();
            // o tier muda malha do terreno, grama, sombras e pós: reconstruir tudo é mais seguro
            // do que remendar a cena — a ilha recarrega em ~1 s já no novo tier
            if (this.renderer && this.qualityPreset() !== this.quality) location.reload();
        });
        h.volumeSlider.addEventListener('input', () => {
            this.settings.volume = Number(h.volumeSlider.value);
            h.volumeValue.textContent = this.settings.volume;
            h.volumeSlider.setAttribute('aria-valuetext', this.settings.volume + '%');
            this.audio.setVolume(this.settings.volume / 100);
            this.saveSettings();
        });

        this.input.on('pause', () => {
            if (this.state === 'play') this.pause();
            else if (this.state === 'pause') this.resume();
        });
        this.input.on('mute', () => this.toggleMute());
        this.input.on('keys', () => this.setDevice('keys'));
        window.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch') this.setDevice('touch');
        });

        this.input.bindTouch({
            zone: document.getElementById('moveZone'),
            stick: document.getElementById('moveStick'),
            knob: document.getElementById('moveKnob'),
            jump: document.getElementById('btnJump'),
            action: document.getElementById('btnAction'),
            crouch: document.getElementById('btnCrouch'),
            center: document.getElementById('btnCenter')
        });

        LabControls.pad({
            left: 14, right: 15, up: 12, down: 13,
            jump: 0, crouch: 1, action: 2, center: 3, camL: 4, camR: 5, pause: 9
        }, (action, down) => {
            this.setDevice('pad');
            if (down && action === 'pause') this.input.emit('pause');
            else if (down && action === 'jump' && this.state !== 'play') {
                if (this.state === 'pause') this.resume();
                else this.start();
            } else if (!down || this.state === 'play') this.input.sources.set(action, 'pad', down);
        }, (device, dt) => {
            // analógico direito gira a câmera; 420 px/s equivalem a 2,1 rad/s no arraste
            if (!device || this.state !== 'play') return;
            const [, , x = 0, y = 0] = device.axes;
            if (Math.hypot(x, y) < 0.2) return;
            this.input.look.dx += x * 420 * dt;
            this.input.look.dy += y * 260 * dt;
        });

        // Enter/Espaço começam (menu) ou recomeçam (fim de jogo/vitória) sem caçar o botão;
        // Enter/Espaço com foco num botão ficam com o próprio botão.
        window.addEventListener('keydown', (e) => {
            if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.code !== 'Enter' && e.code !== 'Space')) return;
            if (e.target.closest?.('button, select, input, summary, a')) return;
            if (this.state === 'menu' || this.state === 'over' || this.state === 'win') {
                e.preventDefault();
                this.start();
            } else if (this.state === 'pause') {
                e.preventDefault();
                this.resume();
            }
        });

        if (window.LabRuntime) LabRuntime.debounceResize(() => this.resize());
        else window.addEventListener('resize', () => this.resize());
        window.addEventListener('blur', () => this.pause());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.state === 'play') this.pause();
        });
    }

    async boot() {
        this.hud.setLoading(0.05, 'Preparando a ilha…');
        try {
            this.renderer = new THREE.WebGLRenderer({
                canvas: this.canvas,
                antialias: false, // o AA vem do MSAA do alvo HDR
                powerPreference: 'high-performance',
                alpha: false,
                stencil: false
            });
        } catch (err) {
            this.hud.fail(err?.message || 'WebGL indisponível neste navegador.');
            return;
        }

        this.software = softwareGL(this.renderer);
        this.quality = this.qualityPreset();
        this.maxPr = Math.max(Math.min(window.devicePixelRatio || 1, this.quality.pr), this.software ? 0 : sharpRatio(innerWidth, innerHeight));
        this.pr = this.maxPr;
        this.renderer.setPixelRatio(this.pr);
        this.renderer.shadowMap.enabled = !!this.quality.shadows;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.info.autoReset = false;
        configureTextures(this.renderer);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(56, 1, 0.15, this.quality.far);
        this._last = performance.now();
        this.focus = new THREE.Vector3(0, 2, 14);
        this.worldTime = 0;

        try {
            this.world = new World(this.scene, this.renderer, this.quality);
            await this.world.build((p, text) => this.hud.setLoading(p, text));

            this.post = createPipeline(this.renderer, { tier: this.quality.id, sky: this.world.sky, software: this.software });
            Object.assign(this.post.params, {
                exposure: 1.0, bloom: 0.1, ao: 0.9, aoRadius: 0.9,
                // neblina rasteira leve + bruma de distância: o horizonte do mar dissolve no céu
                fogDensity: 0.0035, fogFalloff: 0.07, fogBase: 0, haze: 0.0011, fogSunGlow: 0.5,
                rays: 0.4, saturation: 1.14, contrast: 1.05, vignette: 0.2, grain: 0.008
            });

            this.hud.setLoading(0.84, 'Chamando Nico…');
            await new Promise((r) => setTimeout(r, 0));
            this.player = new Player(this.scene);
            this.effects = new Effects(this.scene, this.camera);
            this.entities = new Entities(this.scene, this.world);
            window.__cupola = this;

            this.hud.setLoading(0.92, 'Afinando o vitral…');
            this.resize();
            this.menuCamera(0);
            this.world.update(0.016, 0, this.camera, this.focus);
            // o pós desenha a cena num alvo linear: compilar com o canvas ativo geraria a versão sRGB de cada programa, nunca usada
            const probe = new THREE.WebGLRenderTarget(1, 1);
            this.renderer.setRenderTarget(probe);
            const compiling = this.renderer.compileAsync(this.scene, this.camera);
            this.renderer.setRenderTarget(null);
            try {
                await compiling;
            } catch { /* compila sob demanda */ }
            probe.dispose();
            this.render(0.016);
        } catch (err) {
            console.error(err);
            this.hud.fail(err?.message || 'Não foi possível montar a ilha.');
            return;
        }
        this.hud.setLoading(1, 'Pronto');
        setTimeout(() => {
            this.hud.hideLoading();
            this.enterMenu();
            this.loop();
        }, 200);
    }

    /** Fora da partida a câmera sobrevoa a ilha em órbita lenta, de olho no castelo. */
    menuCamera(t) {
        const a = 3.4 + t * 0.05;
        const r = 30 + Math.sin(t * 0.07) * 4;
        this.camera.position.set(Math.sin(a) * r, 9.5 + Math.sin(t * 0.11) * 2.5, 16 + Math.cos(a) * r);
        this.camera.lookAt(0, 6.5, 20);
        this.focus.set(0, 2, 18);
    }

    setDevice(device) {
        this.device = device;
    }

    /** Troca {A}, {B} e {Z} pelo nome do botão no aparelho em uso. */
    label(text) {
        return text.replace(/\{([ABZ])\}/g, (_, key) => `<kbd>${BUTTONS[this.device][key]}</kbd>`);
    }

    showStars() {
        this.hud.showStars(this.settings.got, this.chosenStar, (id) => {
            this.chosenStar = id;
            this.showStars();
        });
    }

    clearProgress() {
        this.settings.got = [];
        this.settings.time = 0;
        this.chosenStar = null;
        this.saveSettings();
    }

    /** Guarda o tempo de jogo; as estrelas são gravadas no instante em que Nico as pega. */
    saveTime() {
        this.settings.time = this.elapsed;
        this.saveSettings();
    }

    enterMenu() {
        this.input.reset();
        this.showStars();
        this.state = 'menu';
        this.audio.setMode('menu');
        this.hud.showMenu();
        this.hud.setTouchVisible(false);
        document.body.dataset.state = 'menu';
    }

    start() {
        if (this.state === 'boot' || !this.player || !this.world) return;
        this.audio.init();
        this.audio.setEnabled(!this.settings.muted);
        this.audio.setVolume(this.settings.volume / 100);
        this.audio.setMode('play');
        if (this.settings.got.length >= QUEST.stars) this.clearProgress();
        this.elapsed = this.settings.time;
        this.input.reset();
        this.cine = this.pending = this.tip = null;
        this.hud.setTip(null);
        this.entities.reset(this.settings.got);
        this.player.lives = QUEST.lives;
        this.player.autoCam = this.settings.camera === 'auto';
        // goal() mede a partir do Nico: ele vai ao ponto de partida e só então olha para o alvo
        this.player.spawn(this.world);
        const goal = this.goal();
        this.player.spawn(this.world, goal);
        this.state = 'play';
        this.post.params.dofRange = 0;
        this.hud.showPlay();
        const coarse = window.matchMedia('(pointer: coarse)').matches;
        this.hud.setTouchVisible(coarse || this.mobile);
        this.setDevice(coarse || this.mobile ? 'touch' : this.device || 'keys');
        this.showStats();
        this.guide();
        this.hud.say(goal.hint, 4200);
        document.body.dataset.state = 'play';
        this.delta();
    }

    pause() {
        if (this.state !== 'play') return;
        this.input.reset();
        this.saveTime();
        this.state = 'pause';
        this.hud.showPause();
        document.body.dataset.state = 'pause';
        const options = this.entities.stars.map(s => ({
            key: s.id, name: s.meta.title, hint: s.taken ? 'Encontrada' : s.meta.hint,
            disabled: s.taken, done: s.taken
        }));
        chooseRoute('Mirar estrela', options, this.chosenStar, id => {
            this.chosenStar = id;
            this.resume();
        });
    }

    resume() {
        if (this.state !== 'pause') return;
        this.state = 'play';
        this.hud.hidePause();
        this.hud.showPlay();
        this.delta();
        document.body.dataset.state = 'play';
    }

    toggleMute() {
        this.settings.muted = !this.settings.muted;
        this.audio.setEnabled(!this.settings.muted);
        this.hud.setSound(!this.settings.muted);
        this.saveSettings();
        if (!this.settings.muted) this.audio.init();
    }

    /** Segundos desde a última chamada (zera o relógio ao retomar a partida). */
    delta() {
        const now = performance.now();
        const dt = Math.max(0, (now - this._last) / 1000);
        this._last = now;
        return dt;
    }

    loop = () => {
        const tick = () => {
            const elapsed = this.delta();
            const dt = Math.min(0.033, elapsed);
            if (this.state === 'play') {
                this.update(dt);
            } else if (this.world) {
                // menu, pausa e telas finais: o mundo continua vivo em câmera lenta
                const slow = this.state === 'pause' ? 0 : dt;
                this.worldTime += slow;
                if (this.state === 'menu') {
                    this.menuT = (this.menuT || 0) + dt;
                    this.menuCamera(this.menuT);
                }
                this.world.update(slow, this.worldTime, this.camera, this.focus);
                this.effects.update(slow);
            }
            this.measure(elapsed);
            this.render(dt);
        };
        if (window.LabRuntime) {
            this._raf = LabRuntime.createLoop(() => tick());
            this._raf.start();
        } else {
            const run = () => {
                requestAnimationFrame(run);
                if (!document.hidden) tick();
            };
            requestAnimationFrame(run);
        }
    };

    showStats() {
        this.hud.setPower(this.player.power);
        this.hud.setStats({
            stars: this.entities.starCount,
            coins: this.entities.coinCount,
            reds: this.entities.redCount,
            lives: this.player.lives
        });
    }

    /**
     * Uma estrela acabou de surgir: Nico espera enquanto a câmera voa até ela e volta (2,4 s).
     * k = subida suave em 0,5 s · descida suave a partir de 1,9 s. A pula direto para a volta.
     */
    playCine(dt) {
        const c = this.cine;
        c.t += dt;
        this.input.sample();
        if (this.input.consumeJump()) c.t = Math.max(c.t, 1.9);
        this.input.flush();
        this.input.consumeLook();
        const k = smooth(Math.min(1, c.t / 0.5)) * (1 - smooth(Math.min(1, Math.max(0, c.t - 1.9) / 0.5)));
        this.entities.spin(dt);
        this.camera.position.lerpVectors(c.from, c.eye, k);
        this.focus.lerpVectors(c.look, c.star, k);
        this.camera.lookAt(this.focus);
        this.world.update(dt, this.worldTime, this.camera, this.focus);
        this.effects.update(dt);
        if (Math.random() < dt * 14) this.effects.twinkle(c.star);
        if (c.t >= 2.4) this.cine = null;
    }

    startCine(star) {
        const p = this.player;
        const away = new THREE.Vector3(p.x - star.x, 0, p.z - star.z);
        if (away.lengthSq() < 1) away.set(Math.sin(p.camYaw), 0, Math.cos(p.camYaw));
        const eye = away.setLength(5).add(star);
        eye.y = Math.max(star.y + 2, this.world.cameraClearance(eye.x, eye.z));
        this.cine = {
            t: 0, star, eye, from: this.camera.position.clone(),
            look: p._look.clone()
        };
        this.audio.reveal();
        this.hud.say('Uma estrela apareceu!');
    }

    /** Placas e canhão: o texto fica na tela enquanto Nico estiver por perto. */
    readSigns() {
        const p = this.player;
        const text = p.inCannon ? 'Aperte {A} para disparar!' : this.world.signNear(p.x, p.z, p.y)?.text;
        const html = text ? this.label(text) : null;
        if (html === this.tip) return;
        this.tip = html;
        this.hud.setTip(html);
        if (html) this.audio.sign();
    }

    update(dt) {
        this.elapsed += dt;
        this.worldTime += dt;
        if (this.cine) {
            this.playCine(dt);
            return;
        }
        if (this.pending && this.player.starPose <= 0) {
            this.startCine(this.pending);
            this.pending = null;
            return;
        }
        const flags = this.player.update(dt, this.input, this.world, this.camera);
        this.focus.copy(this.player.position);
        this.world.update(dt, this.worldTime, this.camera, this.focus);

        // a poeira e a água recebem a cor do sol do momento
        const sky = this.world.sky;
        this.effects.light.copy(sky.lightColor).multiplyScalar(0.55 + sky.lightIntensity * 0.16);
        this.effects.update(dt);

        if (flags.jumped) this.audio.jump(flags.jumped);
        if (flags.jumped === 'wall') this.effects.dust(this.player.position, 0.6);
        if (flags.dived) this.audio.dive();
        else if (flags.struck) this.audio.strike();
        if (flags.grabbed) this.audio.grab();
        if (flags.skidded) {
            this.audio.skid();
            this.effects.dust(this.player.position, 0.5);
        }
        if (flags.pounded && this.player.grounded) {
            this.audio.pound();
            this.effects.dust(this.player.position, 1.7);
        }
        if (flags.cannon) this.audio.cannon();
        if (flags.splash) {
            this.audio.splash();
            this.effects.splash(this.player.position, this.world.ocean.mesh.position.y);
        }
        if (flags.landed && !flags.pounded && !this.player.swimming) this.effects.dust(this.player.position, 0.8);
        if (flags.step) this.effects.step(this.player.position, Math.sin(this.player.yaw), Math.cos(this.player.yaw));
        if (flags.fell) this.hud.say('Ops! Nico voltou para o chão firme.');

        const events = this.entities.update(dt, this.player);
        for (const ev of events) {
            if (ev.type === 'coin') {
                this.player.heal(1);
                this.audio.coin();
                this.effects.sparkle(ev.pos, 9);
            } else if (ev.type === 'red') {
                this.player.heal(2);
                this.audio.red(QUEST.redCoins - ev.left);
                this.effects.sparkle(ev.pos, 14, [1.0, 0.25, 0.2]);
                this.hud.say(ev.left > 1 ? `Faltam ${ev.left} vermelhas` : ev.left ? 'Falta 1 vermelha' : 'As oito vermelhas!');
            } else if (ev.type === 'reveal') {
                this.pending = ev.pos;
            } else if (ev.type === 'star') {
                if (this.chosenStar === ev.meta.id) this.chosenStar = null;
                this.audio.star();
                this.effects.burst(ev.pos, 26);
                this.player.celebrate();
                // como no clássico: cada estrela devolve as vidas cheias (modo família)
                this.player.lives = Math.max(this.player.lives, QUEST.lives);
                this.settings.got = [...this.entities.got];
                this.saveTime();
                this.hud.showStarGet(ev.meta.title);
            } else if (ev.type === 'stomp') {
                this.audio.stomp();
                this.effects.dust(ev.pos);
            } else if (ev.type === 'king') {
                this.audio.stomp();
                this.effects.burst(ev.pos, 10);
                this.hud.say(ev.hits >= QUEST.kingHits ? 'A bomba-rei caiu!' : pick(QUOTES.king));
            } else if (ev.type === 'kingDown') {
                this.effects.burst(ev.pos, 24);
                this.hud.say('A estrela do rei apareceu!');
            } else if (ev.type === 'hurt') {
                if (this.player.hurt(ev.slices)) {
                    // empurrão para longe de quem bateu (sem ele, a bomba-rei acertava de novo
                    // assim que a invulnerabilidade acabava)
                    const p = this.player;
                    const ax = p.x - ev.pos.x;
                    const az = p.z - ev.pos.z;
                    const al = Math.hypot(ax, az) || 1;
                    p.vx = (ax / al) * 7;
                    p.vz = (az / al) * 7;
                    this.audio.hurt();
                    this.effects.dust(this.player.position);
                    if (!this.player.alive) this.lose();
                    else if (this.player.power === 0) {
                        this.player.revive();
                        this.hud.say('Nico desmaiou! Lá se foi uma vida.');
                    } else this.hud.say(pick(QUOTES.hurt));
                }
            }
        }

        // cintilação em volta das estrelas visíveis (até 60 m do Nico)
        this._twinkle = (this._twinkle || 0) - dt;
        if (this._twinkle <= 0) {
            this._twinkle = 0.09;
            for (const s of this.entities.stars) {
                if (!s.taken && s.mesh.visible && s.mesh.position.distanceToSquared(this.player.position) < 3600) {
                    this.effects.twinkle(s.mesh.position);
                }
            }
        }

        this.showStats();
        this.guide();
        this.readSigns();
        this.effects.applyShake();
        // a festa da última estrela termina antes da tela de vitória
        if (this.state === 'play' && this.entities.starCount >= QUEST.stars && this.player.starPose <= 0) this.win();
    }

    /**
     * Próximo passo até a estrela escolhida ou, sem escolha, até a primeira que falta na
     * ordem de STAR_META (da mais fácil para a mais difícil; antes valia a mais próxima, e o
     * jogo abria apontando para o telhado, a mais difícil).
     * Estrelas ocultas apontam para o que as faz surgir; céu e telhado, para o caminho.
     */
    goal() {
        const p = this.player;
        const E = this.entities;
        const star = E.stars.find((s) => s.id === this.chosenStar && !s.taken) || E.stars.find((s) => !s.taken);
        if (!star) return null;
        const at = (o, hint = star.meta.hint) => ({ x: o.x, y: o.y, z: o.z, title: star.meta.title, hint });
        const nearest = (list) => list.reduce((a, b) =>
            Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a);

        if (star.id === 'sky' && p.y < 12 && !p.inCannon) return at(this.world.cannonPos);
        if (star.id === 'roof') {
            const deck = DECKS.west.find(([, top]) => top > p.safe.y + 0.05);
            if (deck) return at({ x: deck[0], y: deck[1], z: deck[2] });
        }
        if (star.id === 'summit' && p.y < 14) {
            const inCave = p.x > 0 && p.x < 5.2 && p.z < -11;
            const step = p.z > SUMMIT_PATH[0].z || inCave ? 0 : p.z > SUMMIT_PATH[1].z ? 1 : -1;
            if (step >= 0) {
                const { x, z } = SUMMIT_PATH[step];
                return at({ x, z, y: this.world.groundAt(x, z, -1e3) });
            }
        }
        if (star.mesh.visible) return at(star);
        if (star.id === 'king') return at(E.king, `Pule na cabeça dela: ${E.kingHits}/${QUEST.kingHits}`);
        const reds = E.reds.filter((c) => !c.taken);
        if (star.id === 'red' && reds.length) return at(nearest(reds), `Moedas vermelhas: ${E.redCount}/${QUEST.redCoins}`);
        const coins = [...E.coins.filter((c) => !c.taken), ...reds];
        if (coins.length) return at(nearest(coins), `Moedas: ${E.coinCount}/${QUEST.coinStar}. Vermelhas valem 2.`);
        return at(nearest(E.fungi), 'Cogumelos também soltam moedas.');
    }

    /**
     * Bússola e facho de luz sobre o alvo.
     *   ângulo na tela = atan2(d·direita, d·frente),  frente = (−sin yaw, −cos yaw), direita = (cos yaw, −sin yaw)
     */
    guide() {
        const p = this.player;
        const goal = this.goal();
        if (!goal) {
            this.world.beacon.visible = false;
            return;
        }
        const dx = goal.x - p.x;
        const dz = goal.z - p.z;
        const s = Math.sin(p.camYaw);
        const c = Math.cos(p.camYaw);
        const deg = Math.atan2(c * dx - s * dz, -s * dx - c * dz) * 180 / Math.PI;
        const dist = Math.hypot(dx, dz);
        this.hud.setGuide(deg, dist, goal.title, goal.hint, goal.y - p.y > 2.5);
        this.world.pointTo(goal.x, goal.y, goal.z, dist);
    }

    /** Mede fps e ajusta o pixel ratio (ver cabeçalho). */
    measure(dt) {
        this._acc = (this._acc || 0) + dt;
        this._frames = (this._frames || 0) + 1;
        if (this._acc < 0.6) return;
        this.fps = this._frames / this._acc;
        this._acc = 0;
        this._frames = 0;
        if (this.state !== 'play' || this.software) return;
        let next = this.pr;
        if (this.fps < 50) next = Math.max(this.maxPr * 0.62, ratioFloor(innerWidth, innerHeight, this.maxPr), this.pr * 0.9);
        else if (this.fps > 58) next = Math.min(this.maxPr, this.pr * 1.05);
        if (Math.abs(next - this.pr) < 0.03) return;
        this.pr = next;
        this.resize();
    }

    win() {
        this.saveTime();
        this.state = 'win';
        this.audio.setMode('star');
        this.audio.win();
        const time = formatTime(this.elapsed);
        if (!this.settings.best || this.elapsed < this._bestSeconds(this.settings.best)) {
            this.settings.best = time;
            this.saveSettings();
            this.hud.setBest(time);
        }
        this.hud.showVictory({
            stars: this.entities.starCount,
            coins: this.entities.coinCount,
            seconds: this.elapsed
        });
        document.body.dataset.state = 'win';
    }

    _bestSeconds(stamp) {
        const [m, s] = String(stamp).split(':').map(Number);
        return (m || 0) * 60 + (s || 0);
    }

    lose() {
        this.saveTime();
        this.state = 'over';
        this.audio.lose();
        this.hud.showOver({
            stars: this.entities.starCount,
            coins: this.entities.coinCount,
            seconds: this.elapsed
        });
        document.body.dataset.state = 'over';
    }

    resize() {
        if (!this.renderer) return;
        const w = this.canvas.clientWidth || innerWidth;
        const h = this.canvas.clientHeight || innerHeight;
        this.renderer.setPixelRatio(this.pr);
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / Math.max(1, h);
        // retrato estreito: abre o campo de visão para o Nico não sumir atrás do HUD
        this.camera.fov = this.camera.aspect < 0.8 ? 68 : 56;
        this.camera.updateProjectionMatrix();
        this.camera.userData.bufferHeight = h * this.pr;
        this.post?.setSize();
    }

    render(dt = 0.016) {
        this.renderer.info.reset();
        this.post.render(this.scene, this.camera, dt);
    }

    /** Diagnóstico para testes: fps medido e carga de desenho do último quadro. */
    stats() {
        const i = this.renderer.info.render;
        return { fps: Math.round(this.fps || 0), calls: i.calls, triangles: i.triangles, pr: +this.pr.toFixed(2), tier: this.quality.id };
    }
}

// Alça de inspeção para testes no console (não usada pelo jogo).
globalThis.__cupola64 = new Game();
