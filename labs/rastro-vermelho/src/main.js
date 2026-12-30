/**
 * Rastro Vermelho — laço principal em three.js sobre o kit gráfico HDR (labs/shared/gfx).
 *
 * Quadro: cena em RGBA16F + MSAA → AO → neblina/poeira atmosférica → bloom → raios de sol
 * → ACES + gradação (gfx/post). O céu físico alimenta o IBL e o sol; a sombra segue o cavalo.
 *
 * A simulação (simulation.js) usa x/z em metros, norte em +z. O desenho usa
 * X₃ = x, Z₃ = −z e rotação.y = π − yaw (ver terrain.js). O terreno é ruído em camadas;
 * a mesma altura é lida pelo cavaleiro, pela malha e pelo cenário transmitido em blocos.
 *
 * Resolução adaptativa (só em qualidade automática): a cada 0,6 s mede o fps; abaixo de 48
 * reduz o pixel ratio em 10 % (piso de 60 % do teto do tier), acima de 57 devolve 5 %.
 *
 * REGRAS (pensadas para qualquer idade)
 *   • Aponte e o cavalo vai: a rédea vale em relação à câmera, que se alinha sozinha atrás dele.
 *     Arrastar a câmera com a rédea para frente leva o cavalo para onde se olha. 0,9 s sem arrastar
 *     e a câmera volta. Em combate ela enquadra o alvo travado (até 0,42 rad).
 *   • Troncos e cercas da trilha: o cavalo salta sozinho quando se cavalga na direção deles.
 *     Espaço / Pular salta a qualquer hora; parado, empina. No ar os bandidos erram.
 *   • G / Trilha segue a estrada sozinho até o destino. Frear ou virar devolve a rédea.
 *   • Seis destinos em ordem; o losango dourado e o minimapa apontam o próximo. A menos de 13 m e
 *     sem bandidos vivos, E / botão freia, entrega e salva o progresso (checkpoint).
 *   • Emboscadas (destinos III e V): bandidos com 3 de vida (foco tira 2 por tiro; cadência de 0,42 s). Cada um avisa
 *     (mira acesa) antes de atirar; o tiro tira 10 de vigor parado/trote e 5 a galope (> 7 m/s);
 *     em disparada (> 13 m/s) ele erra. Fora de combate o vigor volta 3/s.
 *   • Vigor 0 = volta ao último destino concluído com tudo cheio. A mira trava sozinha no melhor
 *     alvo à vista: cone de 0,95 rad (1,2 no toque) em volta da câmera, até 65 m, com linha de
 *     visada livre e preferência por quem está prestes a atirar. Segurar o tiro repete a cadência.
 *   • Tambor vazio recarrega sozinho; incompleto, recarrega 1,5 s depois do último bandido.
 *
 * COMBATE COM PESO (referência: Red Dead Redemption, Hunt: Showdown)
 *   • Ficha de ataque: só UM bandido mira por vez; os outros esperam a vez (+0,25–0,75 s) e há
 *     0,55 s de folga entre tiros. Mira acesa 0,85 s antes do disparo = janela de reação justa.
 *   • Tiro inimigo erra se o cavaleiro estiver em disparada (> 13 m/s) ou cruzando a linha de tiro
 *     a mais de 7 m/s; a galope (> 7 m/s) tira 5, mais lento tira 10. Depois de ferido, 0,9 s de
 *     invulnerabilidade (i-frames) com véu vermelho, tremor curto de câmera e vibração no toque.
 *   • Bandidos correm (3,6 m/s) entre dois lados do posto e param para mirar: alvo que se mexe, tiro
 *     inimigo sempre parado e anunciado.
 *   • Acerto no bandido: hitstop de 50 ms (90 ms no abate), recuo de 2,4 m/s amortecido (k = 10/s,
 *     respeita colisores) e atordoamento de 0,45 s que cancela a mira dele.
 *   • A física da montaria (rédea, andaduras, curva, salto, desvio e colisão) está documentada em
 *     simulation.js › stepRiding.
 */
import * as THREE from 'three';
import { createPipeline } from '../../shared/gfx/post.js';
import { configureTextures } from '../../shared/gfx/textures.js';
import { detectSoftwareGL } from '../../shared/gfx/core.js';
import { sharpRatio, ratioFloor } from '../../shared/gfx/resolution.js';
import { clamp, damp, lerp, angleDelta, terrainHeight, roadX, biomeAt, LANDMARKS, HORSE, freshPlayer, stepRiding, reins, trailHeading, worldClock, loadSettings, saveSettings, loadJourney, saveJourney } from './simulation.js?v=17';
import { World, PROFILES } from './world.js?v=20';
import { loadKits } from './assets.js?v=14';
import { createMount, createOutlaw } from './actors.js?v=19';
import { Effects } from './effects.js?v=15';
import { openAtlas, drawRelief } from './atlas.js?v=2';
import { Soundscape } from './audio.js?v=2';
const $ = s => document.querySelector(s), canvas = $('#scene');
const CHAPTERS = ['I · A carta', 'II · Santa Luz', 'III · A passagem', 'IV · Provisões', 'V · Sol poente', 'VI · A promessa'];
const DEAD_ZONE = .17;
const axis = value => Math.abs(value || 0) < DEAD_ZONE ? 0 : Math.sign(value) * (Math.abs(value) - DEAD_ZONE) / (1 - DEAD_ZONE);
const editable = el => el?.matches?.('input, select, textarea, button, summary, a');
function storage() { try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => {} }; } }
function showError(error) { console.error(error); window.rastroLoadError(); }
/** Simulação (x, altura, z) → vetor do three. */
const V3 = (x, y, z, out = new THREE.Vector3()) => out.set(x, y, -z);
// o GLTFLoader tira o ponto dos nomes: "FrontLowerLeg.L" chega como FrontLowerLegL
const HOOVES = ['FrontLowerLegL', 'FrontLowerLegR', 'BackLowerLegL', 'BackLowerLegR'];
const OUTLAW_SPEED = 3.6;
class RastroVermelho {
    constructor() {
        this.storage = storage(); this.settings = loadSettings(this.storage); this.checkpoint = loadJourney(this.storage);
        this.state = 'loading'; this.elapsed = 0; this.time = 0; this.stage = 0;
        this.player = freshPlayer(); this.keys = {}; this.touch = { x: 0, z: 0, sprint: false, fire: false }; this.pad = { steer: 0, throttle: 0, sprint: false, previous: [] };
        this.look = { yaw: 0, pitch: .2, distance: 6.5 }; this.enemies = []; this.encounterStage = -1;
        this.lastHud = 0; this.lastSave = 0; this.timeScale = 1; this.focusActive = false; this.aimTimer = 0; this.audio = new Soundscape();
        this.hitstop = 0; this.invuln = 0; this.shake = 0; this.shooter = null; this.enemyGap = 0;
        this.resetMotion(); this.tips = new Set(); this.locked = null; this.marker = { x: 0, y: 0, target: null, ease: 1 }; this.promptTime = 14;
        this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.coarse = matchMedia('(pointer: coarse)').matches;
        this.ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
        this.software = detectSoftwareGL(this.renderer);
        this.profile = this.pickQuality();
        // Na rasterização por CPU, ¾ da resolução por eixo mantém o HUD
        // nativo e poupa 44% dos pixels de cena em uma tela de densidade 1.
        this.maxPr = this.software ? .75 : Math.max(Math.min(devicePixelRatio || 1, this.profile.pr), sharpRatio(innerWidth, innerHeight));
        this.pr = this.maxPr;
        this.renderer.setPixelRatio(this.pr);
        this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.info.autoReset = false;
        configureTextures(this.renderer);
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(49, 1, .15, this.profile.far);
        this.cameraPosition = new THREE.Vector3(); this.cameraTarget = new THREE.Vector3(); this.lookAt = new THREE.Vector3();
        this._v = new THREE.Vector3(); this._w = new THREE.Vector3(); this._d = new THREE.Vector3(); this._m = new THREE.Vector3();
        this.init().catch(error => { this.state = 'error'; this.audio.pause(); this.loop?.stop(); showError(error); });
        // Carregamento nunca infinito: após 45 s mostra a tela de erro com "Tentar novamente".
        // Se a cena terminar de carregar depois disso, init() fecha o aviso e segue para o menu.
        this.loadTimer = setTimeout(() => {
            if (this.state !== 'loading') return;
            this.ui.errorText.textContent = 'A fronteira está demorando demais para carregar (rede lenta ou GPU ocupada). Tente novamente — se ela terminar de carregar, o menu abre sozinho.';
            window.rastroLoadError();
        }, 45000);
    }
    /** GPU por software → sempre desempenho; automático: toque/poucos núcleos → desempenho, desktop comum → equilibrada, 10+ núcleos → cinemática. */
    pickQuality() {
        if (this.software) return PROFILES.low;
        if (PROFILES[this.settings.quality]) return PROFILES[this.settings.quality];
        const cores = navigator.hardwareConcurrency || 8, memory = navigator.deviceMemory || 8;
        if (matchMedia('(pointer: coarse)').matches || cores <= 4 || memory <= 4) return PROFILES.low;
        return cores >= 10 && memory >= 8 && Math.min(innerWidth, innerHeight) >= 700 ? PROFILES.high : PROFILES.medium;
    }
    async init() {
        const scene = this.scene;
        this.setLoading(.08, 'Carregando rochas, árvores e arreios…');
        const kits = await loadKits(this.profile.id === 'low' ? 2 : 8, f => this.setLoading(.08 + f * .2, 'Carregando rochas, árvores e arreios…'));
        this.setLoading(.3, 'Desenhando estradas e povoados…'); await new Promise(requestAnimationFrame);
        this.world = new World(scene, this.renderer, this.profile, kits);
        await this.world.createLandmarks(f => this.setLoading(.3 + f * .15, 'Desenhando estradas e povoados…'));
        this.setLoading(.46, 'Selando o cavalo…');
        this.horse = await createMount(); scene.add(this.horse.root);
        this.hoofY = HOOVES.map(() => [0, 0]);
        this.effects = new Effects(scene, this.camera, this.profile.id === 'low');
        this.post = createPipeline(this.renderer, { tier: this.profile.id, sky: this.world.sky, software: this.software });
        Object.assign(this.post.params, { exposure: 1, bloom: .09, ao: .9, aoRadius: 1, fogDensity: .0022, fogFalloff: .035, fogBase: 0, haze: .0006, fogSunGlow: .4, rays: .3, saturation: 1.06, contrast: 1.04, vignette: .3, grain: .016 });
        this.resetToCheckpoint(false); this.world.update(this.player.x, this.player.z);
        const total = Math.max(1, this.world.queue.length);
        while (this.world.queue.length) { this.world.update(this.player.x, this.player.z); this.setLoading(.5 + .4 * (1 - this.world.queue.length / total), 'O sol encontra a pradaria…'); await new Promise(requestAnimationFrame); }
        this.bindInput(); this.bindUi(); this.resize(); this.updateHorse(0); this.placeCamera(true); this.updateAtmosphere(0);
        // O pós desenha a cena num alvo linear: compilar com o canvas ativo geraria a versão sRGB de cada programa, nunca usada.
        const probe = new THREE.WebGLRenderTarget(1, 1);
        this.renderer.setRenderTarget(probe);
        const compiling = this.renderer.compileAsync(scene, this.camera);
        this.renderer.setRenderTarget(null);
        try { await compiling; } catch { /* compila sob demanda */ }
        probe.dispose();
        this.render(.016);
        clearTimeout(this.loadTimer); this.ui.errorOverlay.hidden = true;
        this.setLoading(1, 'A fronteira está pronta.'); this.ui.loadingOverlay.hidden = true; this.setState('menu');
        this.ui.startButton.focus({ preventScroll: true });
        this._last = performance.now();
        const tick = () => this.frame();
        if (window.LabRuntime) { this.loop = LabRuntime.createLoop(tick); this.loop.start(); }
        else { const run = () => { requestAnimationFrame(run); if (!document.hidden) tick(); }; requestAnimationFrame(run); }
        const resize = () => { this.resize(); this.placeCamera(true); };
        if (window.LabRuntime) LabRuntime.debounceResize(resize); else addEventListener('resize', resize);
        canvas.addEventListener('webglcontextlost', e => {
            e.preventDefault();
            if (this.state === 'play') this.togglePause();
            this.contextLost = true;
            this.ui.pauseTitle.textContent = 'Reconectando o cenário…';
            this.ui.resumeButton.disabled = true;
        });
        canvas.addEventListener('webglcontextrestored', () => {
            this.world.sky.refresh();
            this.world.sky.flush();
            this.resize();
            this.contextLost = false;
            this.ui.pauseTitle.textContent = 'A trilha está pronta.';
            this.ui.resumeButton.disabled = false;
        });
    }
    resize() {
        const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
        this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h, false);
        this.camera.aspect = w / Math.max(1, h);
        // retrato estreito: abre o campo de visão para cavalo e trilha caberem entre os painéis
        this.baseFov = this.camera.aspect < .8 ? 62 : 49;
        this.camera.fov = this.baseFov; this.camera.updateProjectionMatrix();
        this.camera.userData.bufferHeight = h * this.pr;
        this.post?.setSize();
        this.needsRender = true;
    }
    render(dt) {
        this.renderer.info.reset();
        this.post.render(this.scene, this.camera, dt);
        this.needsRender = false;
    }
    bindInput() {
        const controls = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyF', 'KeyR', 'KeyQ', 'KeyC', 'KeyG', 'KeyP', 'KeyM', 'Escape']);
        addEventListener('keydown', event => {
            if (event.code === 'Tab' && ['menu', 'pause', 'end'].includes(this.state)) { this.trapFocus(event); return; }
            if (this.state === 'pause' && (event.code === 'Escape' || event.code === 'KeyP') && !event.repeat && !event.target.matches?.('select')) {
                event.preventDefault();
                this.togglePause();
                return;
            }
            // no jogo, um botão clicado com o mouse fica com o foco: só Enter e Espaço são dele
            if (event.target.matches?.('input, select, textarea') || (editable(event.target) && (this.state !== 'play' || ['Enter', 'Space'].includes(event.code)))) return;
            if (!['play', 'pause'].includes(this.state) || !controls.has(event.code)) return;
            event.preventDefault();
            if (!event.repeat) {
                if (event.code === 'KeyP' || event.code === 'Escape') { this.togglePause(); return; }
                if (this.state !== 'play') return;
                if (event.code === 'KeyE') this.interact();
                if (event.code === 'KeyF') this.shoot();
                if (event.code === 'Space') this.jump();
                if (event.code === 'KeyR') this.reload();
                if (event.code === 'KeyQ') this.toggleFocus();
                if (event.code === 'KeyC') this.cycleCamera();
                if (event.code === 'KeyG') this.toggleCruise();
                if (event.code === 'KeyM') this.toggleSound();
            }
            if (this.state === 'play') this.keys[event.code] = true;
        });
        addEventListener('keyup', event => { this.keys[event.code] = false; });
        addEventListener('blur', () => { this.clearInput(); if (this.state === 'play') this.togglePause(); });
        document.addEventListener('visibilitychange', () => { if (document.hidden) { this.clearInput(); if (this.state === 'play') this.togglePause(); } });
        addEventListener('pagehide', () => this.persist());
        canvas.addEventListener('contextmenu', e => e.preventDefault());
        const bindLook = el => {
            let drag = null;
            el.addEventListener('pointerdown', e => { if (this.state !== 'play' || drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, button: e.button }; el.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); });
            el.addEventListener('pointermove', e => {
                if (!drag || e.pointerId !== drag.id || this.state !== 'play') return;
                const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy);
                this.lookHold = .9; this.look.yaw += dx * .005 * this.settings.sensitivity; this.look.pitch = clamp(this.look.pitch + dy * .003 * this.settings.sensitivity, -.05, .72);
                drag.x = e.clientX; drag.y = e.clientY;
            });
            el.addEventListener('pointerup', e => { if (drag?.id !== e.pointerId) return; const fire = el === canvas && drag.moved < 7 && drag.button === 0 && e.pointerType !== 'touch'; drag = null; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); if (fire) this.shoot(); });
            const cancel = () => { drag = null; }; el.addEventListener('pointercancel', cancel); el.addEventListener('lostpointercapture', cancel); this.cancelLook = cancel;
        };
        bindLook(canvas); bindLook(this.ui.lookZone);
        canvas.addEventListener('wheel', e => { if (this.state !== 'play') return; e.preventDefault(); this.look.distance = clamp(this.look.distance + e.deltaY * .008, 4.2, 12); }, { passive: false });
        // Rédea flutuante: o direcional nasce onde o polegar toca e acompanha o dedo que passa da borda.
        const zone = this.ui.moveZone, stick = this.ui.moveStick; let pointer = null, home = null, base = null;
        const move = e => {
            if (e.pointerId !== pointer) return;
            const radius = home.size * .36; let dx = e.clientX - base.x, dy = e.clientY - base.y; const length = Math.hypot(dx, dy), extra = length - radius * 1.25;
            if (extra > 0) { base.x += dx / length * extra; base.y += dy / length * extra; dx -= dx / length * extra; dy -= dy / length * extra; }
            const k = 1 / Math.max(radius, Math.hypot(dx, dy)); this.touch.x = dx * k; this.touch.z = -dy * k;
            stick.style.transform = `translate(${base.x - home.x}px, ${base.y - home.y}px)`;
            this.ui.moveKnob.style.transform = `translate(${this.touch.x * radius}px, ${-this.touch.z * radius}px)`;
        };
        zone.addEventListener('pointerdown', e => {
            if (pointer !== null || this.state !== 'play') return;
            const rect = stick.getBoundingClientRect(); pointer = e.pointerId; zone.setPointerCapture(pointer);
            home = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width };
            base = Math.hypot(e.clientX - home.x, e.clientY - home.y) < rect.width / 2 ? { x: home.x, y: home.y } : { x: e.clientX, y: e.clientY };
            stick.dataset.active = 'true'; move(e);
        });
        zone.addEventListener('pointermove', move);
        const release = e => { if (e && e.pointerId !== pointer) return; const old = pointer; pointer = null; this.touch.x = this.touch.z = 0; stick.dataset.active = 'false'; stick.style.transform = this.ui.moveKnob.style.transform = ''; if (old !== null && zone.hasPointerCapture(old)) zone.releasePointerCapture(old); };
        for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(name, release);
        this.releaseStick = release;
        // Os botões agem ao encostar o dedo. O clique sem ponteiro atende teclado e leitor de tela.
        const press = (el, down, up) => {
            el.addEventListener('pointerdown', e => { if (this.state !== 'play') return; e.preventDefault(); el.setPointerCapture(e.pointerId); down(); });
            if (up) for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(name, up);
            el.addEventListener('click', e => { if (e.detail === 0) { down(); up?.(); } });
        };
        press(this.ui.btnShoot, () => { this.touch.fire = true; this.shoot(); }, () => { this.touch.fire = false; });
        press(this.ui.btnJump, () => this.jump());
        press(this.ui.btnSpur, () => { this.touch.sprint = !this.touch.sprint; });
        press(this.ui.btnTrail, () => this.toggleCruise());
        press(this.ui.btnFocus, () => this.toggleFocus());
        press(this.ui.interactButton, () => this.interact());
        addEventListener('gamepaddisconnected', () => { this.pad = { steer: 0, throttle: 0, sprint: false, previous: [] }; if (this.state === 'play') this.togglePause(); });
    }
    trapFocus(event) {
        const el = this.state === 'menu' ? this.ui.menuOverlay : this.state === 'pause' ? this.ui.pauseOverlay : this.ui.endOverlay;
        const nodes = [...el.querySelectorAll('button, select, input, summary, a')].filter(n => !n.disabled && n.getClientRects().length);
        if (!nodes.length) return;
        const first = nodes[0], last = nodes.at(-1);
        if (event.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    }
    bindUi() {
        const ui = this.ui;
        ui.startButton.addEventListener('click', () => this.start()); ui.newButton.addEventListener('click', () => { this.resetToCheckpoint(true); this.start(); });
        ui.pauseButton.addEventListener('click', () => this.togglePause()); ui.resumeButton.addEventListener('click', () => this.togglePause());
        ui.pauseMenuButton.addEventListener('click', () => this.menu()); ui.endMenuButton.addEventListener('click', () => this.menu());
        // saída garantida: preso numa encosta ou perdido, volta ao último destino concluído
        ui.pauseCheckpointButton.addEventListener('click', () => { this.persist(); this.resetToCheckpoint(false); this.start(); this.say('De volta ao último destino. A trilha continua daqui.', 3.5); });
        ui.retryButton.addEventListener('click', () => { if (this.player.health <= 0) this.resetToCheckpoint(false); this.start(); });
        ui.endNewButton.addEventListener('click', () => { this.resetToCheckpoint(true); this.start(); });
        // clique de mouse devolve o foco à cena: Espaço continua sendo o salto
        ui.soundButton.addEventListener('click', e => { this.toggleSound(); if (e.detail && this.state === 'play') canvas.focus({ preventScroll: true }); });
        ui.qualitySelect.value = this.settings.quality;
        ui.qualitySelect.addEventListener('change', e => { this.settings.quality = e.target.value; this.applyQuality(); this.persist(); });
        ui.volumeSlider.value = this.settings.volume; ui.volumeValue.textContent = `${this.settings.volume}%`;
        ui.volumeSlider.addEventListener('input', e => { this.settings.volume = Number(e.target.value); ui.volumeValue.textContent = `${this.settings.volume}%`; this.audio.configure(this.settings); this.persist(); });
        ui.sensitivitySlider.value = this.settings.sensitivity;
        ui.sensitivitySlider.addEventListener('input', e => { this.settings.sensitivity = Number(e.target.value); this.persist(); });
        ui.motionToggle.checked = this.settings.reducedMotion || this.reducedMotion;
        ui.motionToggle.addEventListener('change', e => { this.settings.reducedMotion = e.target.checked; this.reducedMotion = e.target.checked; this.persist(); });
        ui.soundButton.setAttribute('aria-pressed', String(!this.settings.muted)); ui.touchControls.hidden = !this.coarse;
        this.updateMenu();
    }
    updateMenu() {
        this.ui.bestScore.textContent = `${Math.round(this.settings.best)} m`;
        this.ui.startLabel.textContent = this.hasStarted || this.checkpoint?.stage ? 'Retomar jornada' : 'Começar a jornada';
        this.ui.newButton.hidden = !(this.hasStarted || this.checkpoint?.stage);
        this.ui.saveNote.textContent = this.stage ? `${Math.min(this.stage, 6)} de 6 destinos · progresso salvo no último destino` : 'O progresso é salvo em cada destino.';
    }
    clearInput() { this.keys = {}; this.touch = { x: 0, z: 0, sprint: false, fire: false }; this.jumpBuffer = 0; this.pad.steer = this.pad.throttle = 0; this.pad.sprint = false; this.releaseStick?.(); this.cancelLook?.(); }
    setState(state) {
        if (this.ui[state + 'Atlas']) openAtlas(this.ui[state + 'Atlas'], this.player, this.stage);
        this.state = state; document.body.dataset.state = state; this.clearInput();
        // no menu e no fim a simulação para: o cavalo também, senão galoparia sem sair do lugar
        if (state === 'menu' || state === 'end') { Object.assign(this.player, { speed: 0, yawRate: 0, hop: 0, vy: 0, air: false, cruise: false }); this.skid = 0; }
        this.ui.menuOverlay.hidden = state !== 'menu'; this.ui.pauseOverlay.hidden = state !== 'pause'; this.ui.endOverlay.hidden = state !== 'end';
        this.ui.hud.hidden = !['play', 'pause'].includes(state); this.ui.focusVeil.hidden = state !== 'play' || !this.focusActive;
        canvas.inert = state !== 'play'; this.ui.hud.inert = state !== 'play';
        if (state !== 'play') { this.focusActive = false; this.audio.pause(); }
    }
    start() {
        if (this.player.health <= 0) this.resetToCheckpoint(false);
        this.hasStarted = true; this.setState('play'); this.audio.start(this.settings); canvas.focus({ preventScroll: true }); this.placeCamera(true); this.updateHud();
        this.say(this.stage === 0 ? 'Sua história começa na fogueira. Aceite a carta para partir.' : this.stage < 6 ? 'Siga a trilha e o losango dourado. O oeste espera.' : 'Explore a fronteira. Descanse nos acampamentos.', 5);
    }
    menu() { this.persist(); this.setState('menu'); this.updateMenu(); this.ui.startButton.focus({ preventScroll: true }); }
    togglePause() {
        if (this.contextLost) return;
        if (this.state === 'play') { this.persist(); this.setState('pause'); this.ui.resumeButton.focus({ preventScroll: true }); }
        else if (this.state === 'pause') { this.setState('play'); this.audio.start(this.settings); canvas.focus({ preventScroll: true }); }
    }
    toggleSound() { this.settings.muted = !this.settings.muted; this.ui.soundButton.setAttribute('aria-pressed', String(!this.settings.muted)); this.audio.configure(this.settings); this.persist(); }
    jump() { if (this.state === 'play') this.jumpBuffer = .2; }
    toggleCruise() {
        const p = this.player; if (this.state !== 'play') return;
        p.cruise = !p.cruise;
        this.say(p.cruise ? this.stage < 6 ? 'O cavalo segue a trilha sozinho. Vire ou freie para assumir as rédeas.' : 'Marcha automática. Vire ou freie para assumir as rédeas.' : 'Rédeas na sua mão.');
    }
    tip(id, text) { if (!this.tips.has(id)) { this.tips.add(id); this.say(text, 4.5); } }
    resetMotion() { this.lookHold = 0; this.jumpBuffer = 0; this.haltTime = 0; this.skid = 0; this.skidPuff = 0; this.kick = 0; this.dip = 0; this.dipSpeed = 0; this.roll = 0; this.push = 0; this.calm = 0; }
    cycleCamera() { this.look.distance = this.look.distance < 5.5 ? 6.5 : this.look.distance < 9 ? 10.5 : 4.4; this.look.yaw = this.player.yaw; this.look.pitch = .2; }
    toggleFocus() { if (this.state !== 'play') return; if (!this.focusActive && this.player.focus < 15) { this.say('Recupere a concentração antes de usar o foco.'); return; } this.focusActive = !this.focusActive; }

    applyQuality() {
        // o tier muda malha, capim, sombras e pós: recarregar é mais seguro que remendar a cena
        if (this.pickQuality() !== this.profile) { this.persist(); location.reload(); return; }
        this.ui.saveNote.textContent = 'Qualidade aplicada.';
    }
    clearEnemies() { for (const e of this.enemies) { this.scene.remove(e.root); e.root.traverse(o => { o.geometry?.dispose(); o.skeleton?.dispose(); }); } this.enemies = []; this.shooter = null; this.enemyGap = 0; }
    resetToCheckpoint(fresh) {
        if (fresh) { this.checkpoint = null; this.elapsed = 0; }
        const saved = fresh ? null : this.checkpoint;
        this.stage = saved?.stage || 0; this.player = freshPlayer();
        if (saved) Object.assign(this.player, { money: saved.money, distance: saved.distance, kills: saved.kills });
        const p = LANDMARKS[Math.max(0, Math.min(5, this.stage - 1))]; this.player.x = p.x + 6; this.player.z = p.z - 5;
        this.look.yaw = this.player.yaw; this.look.pitch = .2; this.focusActive = false; this.locked = null; this.resetMotion();
        this.clearEnemies(); this.encounterStage = -1;
        if (this.world) this.world.update(this.player.x, this.player.z, true);
        if (fresh) { saveJourney(this.storage, 0, this.player); this.hasStarted = false; }
    }
    persist() { this.settings.best = Math.max(this.settings.best, this.player.distance); saveSettings(this.storage, this.settings); }
    saveCheckpoint() { saveJourney(this.storage, this.stage, this.player); this.checkpoint = { stage: this.stage, money: this.player.money, distance: this.player.distance, kills: this.player.kills }; this.persist(); }
    say(text, duration = 3.5) { this.ui.message.textContent = text; this.ui.message.dataset.show = 'true'; this.messageRemaining = duration; }
    setLoading(progress, text) { this.ui.loadingFill.style.width = `${progress * 100}%`; this.ui.loadingFill.parentElement.setAttribute('aria-valuenow', Math.round(progress * 100)); this.ui.loadingText.textContent = text; }
    readGamepad(dt) {
        const controller = [...(navigator.getGamepads?.() || [])].find(p => p?.mapping === 'standard');
        if (!controller) { this.pad.steer = this.pad.throttle = 0; this.pad.sprint = false; return; }
        const pressed = controller.buttons.map(b => b.pressed), edge = i => pressed[i] && !this.pad.previous[i];
        if (edge(9) && ['play', 'pause'].includes(this.state)) this.togglePause();
        if (this.state === 'play') {
            this.pad.steer = axis(controller.axes[0]); this.pad.throttle = -axis(controller.axes[1]); this.pad.sprint = pressed[6] || pressed[10];
            if (axis(controller.axes[2]) || axis(controller.axes[3])) this.lookHold = .9;
            this.look.yaw += axis(controller.axes[2]) * dt * 1.9 * this.settings.sensitivity; this.look.pitch = clamp(this.look.pitch + axis(controller.axes[3]) * dt * 1.2, -.05, .72);
            if (pressed[7]) this.shoot(); if (edge(2)) this.reload(); if (edge(3)) this.interact(); if (edge(4)) this.toggleFocus(); if (edge(5)) this.cycleCamera(); if (edge(0)) this.jump(); if (edge(1)) this.toggleCruise();
        }
        this.pad.previous = pressed;
    }
    frame() {
        if (document.hidden || this.contextLost) return;
        // um erro num quadro não pode derrubar o laço: registra uma vez e segue desenhando
        try { this.step(); } catch (error) { if (!this.frameError) console.error(error); this.frameError = true; }
    }
    step() {
        const now = performance.now(), raw = Math.max(0, (now - this._last) / 1000), dt = Math.min(raw, .05); this._last = now;
        this.readGamepad(dt);
        // Continue lendo o controle para retomar a partida. Na pausa,
        // só há um novo quadro se o tamanho ou o contexto mudar.
        if (this.state === 'pause') {
            if (this.needsRender) this.render(0);
            return;
        }
        this.time += dt;
        if (this.state === 'play') this.update(dt);
        else {
            const p = this.player;
            if (this.state === 'menu') { this.world.update(p.x, p.z); this.menuCamera(dt); }
            this.updateHorse(dt); this.effects.update(dt);
        }
        // Uma atualização de sol, reflexos e vegetação por quadro exibido,
        // independentemente de quantos passos a simulação tenha avançado.
        this.updateAtmosphere(dt);
        // Adapta só a qualidade automática, sob pressão contínua de GPU e com o streaming em dia.
        this._acc = (this._acc || 0) + raw; this._frames = (this._frames || 0) + 1;
        if (this._acc >= .6) {
            this.fps = this._frames / this._acc; this._acc = 0; this._frames = 0;
            if (this.state === 'play' && this.settings.quality === 'auto' && !this.software && !this.world.queue.length) {
                let next = this.pr;
                if (this.fps < 48) next = Math.max(this.maxPr * .6, ratioFloor(innerWidth, innerHeight, this.maxPr), this.pr * .9); else if (this.fps > 57) next = Math.min(this.maxPr, this.pr * 1.05);
                if (Math.abs(next - this.pr) >= .03) { this.pr = next; this.resize(); }
            }
        }
        this.render(dt);
    }
    update(dt) {
        this.elapsed += dt; this.lastHud += dt; this.lastSave += dt;
        const p = this.player;
        const side = (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0) - (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0) + this.touch.x + this.pad.steer;
        const front = (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0) - (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) + this.touch.z + this.pad.throttle;
        const rein = this.readReins(side, front, dt);
        this.timeScale = damp(this.timeScale, this.focusActive ? .32 : 1, 8, dt);
        p.focus = clamp(p.focus + (this.focusActive ? -22 : 7) * dt, 0, 100);
        if (p.focus === 0) this.focusActive = false;
        // hitstop: congela a simulação por alguns centésimos no acerto; câmera e HUD seguem vivos
        const frozen = this.hitstop > 0; if (frozen) this.hitstop = Math.max(0, this.hitstop - dt);
        const simDt = frozen ? 0 : dt * this.timeScale;
        this.invuln = Math.max(0, this.invuln - dt); this.enemyGap = Math.max(0, this.enemyGap - simDt);
        this.shake = Math.max(0, this.shake - dt * 3.2);
        this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
        if (this.jumpBuffer && !rein.drive && Math.abs(p.speed) < 2.2 && !p.air) { this.jumpBuffer = 0; if (!this.horse.state.rear) { this.horse.rear(); this.audio.whinny(); } }
        const riding = stepRiding(p, { ...rein, jump: this.jumpBuffer > 0 }, simDt, this.world.colliders);
        this.feelRide(riding, simDt);
        if (riding.obstacle && !this.obstacleCooldown && riding.impact > .3) { this.say('Obstáculo alto. Aponte para o lado e contorne.'); this.obstacleCooldown = 3; }
        this.obstacleCooldown = Math.max(0, (this.obstacleCooldown || 0) - dt);
        this.aimTimer = Math.max(0, this.aimTimer - dt);
        this.followView(dt, rein); this.updateHorse(simDt); this.placeCamera(false, dt); this.world.update(p.x, p.z);
        this.updateEncounter(simDt); this.updateHooves(simDt); this.effects.update(simDt);
        if (this.keys.KeyF || this.touch.fire) this.shoot();
        this.calm = this.aliveCount() ? 0 : this.calm + dt;
        if (!p.reload && !p.cooldown && (p.ammo === 0 || (p.ammo < 6 && this.calm > 1.5))) this.reload();
        if (this.hitRemaining > 0) {
            this.hitRemaining = Math.max(0, this.hitRemaining - simDt);
            if (!this.hitRemaining) this.ui.hitMarker.dataset.show = 'false';
        }
        this.audio.update(dt, p.air ? 0 : Math.abs(p.speed), worldClock(this.elapsed).hour);
        if (this.messageRemaining > 0) {
            this.messageRemaining = Math.max(0, this.messageRemaining - dt);
            if (!this.messageRemaining) this.ui.message.dataset.show = 'false';
        }
        if (this.damage > 0) {
            this.damage = Math.max(0, this.damage - dt * 1.4);
            this.ui.damageVeil.style.opacity = this.damage;
        }
        if (this.ui.focusVeil.hidden !== !this.focusActive) this.ui.focusVeil.hidden = !this.focusActive;
        const focusPressed = String(this.focusActive);
        for (const [button, on] of [[this.ui.btnFocus, focusPressed], [this.ui.btnSpur, String(this.touch.sprint)], [this.ui.btnTrail, String(p.cruise)]]) if (button.getAttribute('aria-pressed') !== on) button.setAttribute('aria-pressed', on);
        if (this.promptTime > 0 && Math.abs(p.speed) > 2) { this.promptTime -= dt; if (this.promptTime <= 0) this.ui.prompt.dataset.done = 'true'; }
        if (this.lastHud > .1) { this.updateHud(); this.lastHud = 0; }
        this.updateMarkers(dt);
        if (this.lastSave > 15) { this.persist(); this.lastSave = 0; }
        // fora de combate o cavaleiro se recupera aos poucos (3/s)
        if (p.health > 0 && p.health < 100 && !this.aliveCount()) p.health = Math.min(100, p.health + 3 * dt);
    }
    /** Comando do quadro: rédea do jogador, marcha automática ou freada de chegada. */
    readReins(side, front, dt) {
        const p = this.player;
        let rein = reins(side, front, p.yaw, this.look.yaw, this.lookHold > 0);
        if (rein.brake || (rein.drive > .4 && Math.abs(Math.atan2(side, front)) > .5)) p.cruise = false;
        if (this.haltTime > 0) {
            this.haltTime = p.speed > .4 ? Math.max(0, this.haltTime - dt) : 0;
            return { heading: null, drive: 0, brake: 1, sprint: false };
        }
        if (this.touch.sprint && (p.tired || rein.brake || (!rein.drive && !p.cruise))) this.touch.sprint = false;
        if (p.cruise) {
            const heading = this.stage < 6 ? trailHeading(p, this.target()) : p.yaw;
            if (heading === null) { p.cruise = false; this.haltTime = 1; } else rein = { heading, drive: Math.max(rein.drive, HORSE.cruise / HORSE.gallop), brake: 0 };
        }
        const sprint = !!(this.keys.ShiftLeft || this.keys.ShiftRight || this.touch.sprint || this.pad.sprint);
        // esporar sem apontar a rédea também leva adiante, no rumo do cavalo
        return { ...rein, heading: rein.heading ?? (sprint && !rein.brake ? p.yaw : null), sprint };
    }
    /** Eventos da montaria viram câmera, poeira e som. */
    feelRide(riding, dt) {
        const p = this.player, still = this.settings.reducedMotion || this.reducedMotion;
        if (riding.impact > .25) { this.shake = Math.max(this.shake, riding.impact * .6); this.audio.burst(.08, .05 + riding.impact * .08, 420); }
        if (riding.surged) { this.kick = 1; this.audio.spur(); }
        if (riding.jumped) { this.jumpBuffer = 0; this.dipSpeed += 1.1; this.audio.leap(); }
        if (riding.landed) {
            this.dipSpeed -= 3.4 * riding.landed; this.shake = Math.max(this.shake, .3 * riding.landed); this.audio.land();
            if (!still) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, x = p.x + Math.cos(a) * .8, z = p.z + Math.sin(a) * .8; this.effects.dust(x, terrainHeight(x, z), -z, 2, -Math.cos(a) * 14, Math.sin(a) * 14); }
            if (riding.cleared) this.tip('jump', this.coarse ? 'Belo salto. O cavalo pula troncos sozinho; o botão Pular salta quando quiser.' : 'Belo salto. O cavalo pula troncos sozinho; Espaço salta quando quiser.');
        }
        this.skid = damp(this.skid, riding.skid > .3 ? riding.skid : 0, riding.skid > .3 ? 16 : 5, dt);
        if (riding.skid > .3 && !(this.skidding > 0)) this.audio.skid(riding.skid);
        this.skidding = riding.skid > .3 ? .25 : Math.max(0, (this.skidding || 0) - dt);
    }
    /** A câmera volta para trás do cavalo depois de 0,9 s sem arrasto e enquadra o alvo travado. */
    followView(dt, rein) {
        const p = this.player, speed = Math.abs(p.speed);
        if (this.lookHold > 0) { this.lookHold = Math.max(0, this.lookHold - dt); return; }
        if (speed < .6 && !rein.drive) return;
        let goal = p.yaw;
        if (this.locked?.health > 0) goal += clamp(angleDelta(p.yaw, Math.atan2(this.locked.x - p.x, this.locked.z - p.z)), -.7, .7) * .6;
        const turn = angleDelta(this.look.yaw, goal) * (1 - Math.exp(-lerp(1.6, 2.7, clamp(speed / 8, 0, 1)) * dt));
        this.look.yaw += clamp(turn, -2.6 * dt, 2.6 * dt);
        this.look.pitch = damp(this.look.pitch, .2, 1.4, dt);
    }
    updateHorse(dt) {
        const p = this.player, root = this.horse.root, y = terrainHeight(p.x, p.z), ahead = terrainHeight(p.x + Math.sin(p.yaw) * 1.2, p.z + Math.cos(p.yaw) * 1.2);
        const phase = p.air ? (HORSE.jump - p.vy) / (2 * HORSE.jump) : 0, lift = this.horse.state.rear > 0 ? Math.sin(Math.PI * (1 - this.horse.state.rear)) ** .7 : 0;
        const push = dt ? clamp((p.speed - (this.lastSpeed ?? p.speed)) / dt / HORSE.accel, -1, 1) : 0;
        if (dt) { this.lastSpeed = p.speed; this.push = damp(this.push, push, 7, dt); }
        // frente do modelo = +Z: erguer a frente é girar −X. Ladeira, arranque, esbarro, empinada e o arco do salto se somam.
        const raise = this.skid * .17 + lift * .3 + Math.max(0, this.push) * .07;
        const pitch = clamp(-(ahead - y) / 1.2, -.32, .32) * (p.air ? .3 : 1) - raise + (p.air ? lerp(-.2, .2, clamp(phase, 0, 1)) : 0);
        // o clipe do salto já encolhe as patas ~0,65 m: a raiz sobe só 60 % do vão livre da física
        root.position.set(p.x, y + p.hop * .6 + lift * .2, -p.z); root.rotation.order = 'YXZ'; root.rotation.y = Math.PI - p.yaw;
        root.rotation.x = damp(root.rotation.x, pitch, p.air || lift ? 12 : 8, dt || 1);
        // inclinação na curva: acompanha tan φ = ω·v / g, comprimida e limitada a ~15°
        root.rotation.z = damp(root.rotation.z, clamp((p.yawRate || 0) * p.speed / 9.81 * .17, -.27, .27), 7, dt || 1);
        const aiming = this.aimTimer > 0 || (this.focusActive && this.aliveCount() > 0), e = this.locked;
        const bearing = e?.health > 0 ? Math.atan2(e.x - p.x, e.z - p.z) : this.look.yaw;
        this.horse.update(dt, {
            speed: p.speed, turn: clamp((p.yawRate || 0) / 1.7, -1, 1), air: p.air, phase, sit: this.skid, aiming,
            aimYaw: clamp(angleDelta(p.yaw, bearing), -2.1, 2.1), aimPitch: clamp(this.aimPitch || 0, -.5, .5)
        }, this.settings.reducedMotion || this.reducedMotion);
    }
    /** Poeira a cada batida de casco: o osso da canela passa pelo ponto mais baixo (dy troca de sinal). */
    updateHooves(dt) {
        const p = this.player;
        if (this.settings.reducedMotion || this.reducedMotion || p.speed < 2.5 || p.air) return;
        const dx = Math.sin(p.yaw) * p.speed, dz = -Math.cos(p.yaw) * p.speed;
        HOOVES.forEach((name, i) => {
            const bone = this.horse.horse.bones[name]; if (!bone) return;
            bone.getWorldPosition(this._v);
            const h = this.hoofY[i], dy = this._v.y - h[0];
            // esbarro: as patas traseiras riscam o chão
            if (i > 1 && this.skid > .25 && (this.skidPuff -= dt) <= 0) { this.skidPuff = .03; this.effects.dust(this._v.x, terrainHeight(this._v.x, -this._v.z), this._v.z, 2, -dx * 1.6, -dz * 1.6); }
            if (h[1] < 0 && dy >= 0) this.effects.dust(this._v.x, terrainHeight(this._v.x, -this._v.z), this._v.z, 1 + p.speed * .16, dx, dz);
            h[0] = this._v.y; h[1] = dy;
        });
        const sky = this.world.sky;
        this.effects.light.copy(sky.lightColor).multiplyScalar(.5 + sky.lightIntensity * .2);
    }
    placeCamera(snap, dt = 1 / 60) {
        const p = this.player, still = this.settings.reducedMotion || this.reducedMotion, heading = this.look.yaw, cam = this.cameraPosition;
        const rush = clamp(p.speed / HORSE.sprint, 0, 1), distance = this.look.distance + (still ? 0 : rush * .3), ground = terrainHeight(p.x, p.z), y = ground + p.hop * .3;
        // mola do solavanco: salto empurra, pouso afunda (k = 90/s², amortecimento 11/s)
        if (snap) { this.dip = this.dipSpeed = this.roll = this.kick = 0; }
        else { this.dipSpeed += (-90 * this.dip - 11 * this.dipSpeed) * dt; this.dip += this.dipSpeed * dt; this.kick = Math.max(0, this.kick - dt * 1.6); }
        const bob = still ? 0 : Math.sin(this.horse.state.t) * .045 * rush * (p.air ? 0 : 1) + this.dip;
        let cx = p.x - Math.sin(heading) * distance, cz = p.z - Math.cos(heading) * distance, cy = y + 2.5 - (still ? 0 : rush * .35) + this.look.pitch * distance * .75;
        // A câmera fica acima do terreno (inclusive no trecho entre ela e o cavaleiro) e fora dos volumes de colisão.
        cy = Math.max(cy, terrainHeight(cx, cz) + 1.1);
        for (let i = 1; i < 5; i++) { const t = i / 5, gx = lerp(p.x, cx, t), gz = lerp(p.z, cz, t); cy = Math.max(cy, (terrainHeight(gx, gz) + .7 - (ground + 2.1) * (1 - t)) / t); }
        for (const o of this.world.colliders || []) {
            if (o.height < 1.05) continue;
            const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz), r = o.radius + .6;
            if (d < r) { cx = o.x + dx / (d || 1) * r; cz = o.z + dz / (d || 1) * r; cy = Math.max(cy, ground + 3.4); }
        }
        cam.set(cx, cy, -cz);
        const eye = this.camera.position;
        if (snap) eye.copy(cam);
        else { const k = 1 - Math.exp(-dt * 13); eye.x += (cam.x - eye.x) * k; eye.z += (cam.z - eye.z) * k; eye.y = damp(eye.y, cam.y, 6, dt); }
        eye.y = Math.max(eye.y, terrainHeight(eye.x, -eye.z) + .7);
        // o olhar se adianta para dentro da curva; em retrato e paisagem curta mira mais baixo, entre a missão e os controles
        const lead = heading + clamp(angleDelta(heading, p.yaw), -1.2, 1.2) * (still || this.lookHold > 0 ? 0 : .35);
        V3(p.x + Math.sin(lead) * 4, y + (this.camera.aspect < .8 ? .3 : canvas.clientHeight < 520 ? 1.1 : 2) + this.look.pitch * .8, p.z + Math.cos(lead) * 4, this.cameraTarget);
        if (snap) this.lookAt.copy(this.cameraTarget); else this.lookAt.lerp(this.cameraTarget, 1 - Math.exp(-dt * 12));
        // tremor curto (dano, choque, tiro) e balanço da passada aplicados só ao alvo do olhar: não acumulam na posição
        const quake = still ? 0 : this.shake * this.shake * .35, t = this.time * 31;
        this._w.set(this.lookAt.x + Math.sin(t) * quake, this.lookAt.y + bob + Math.sin(t * 1.37 + 1) * quake * .8, this.lookAt.z + Math.cos(t * .83) * quake);
        this.camera.lookAt(this._w);
        this.roll = still ? 0 : damp(this.roll, clamp(-(p.yawRate || 0) * p.speed / 9.81 * .032, -.06, .06), 5, dt);
        this.camera.rotateZ(this.roll);
        const fov = this.focusActive ? this.baseFov * .86 : this.baseFov + 4 + (still ? 0 : rush * rush * 13 + this.kick * 5);
        this.camera.fov = damp(this.camera.fov, fov, this.kick > 0 ? 7 : 3.5, dt); this.camera.updateProjectionMatrix();
    }
    menuCamera(dt) {
        const p = this.player, y = terrainHeight(p.x, p.z), a = 2.55 + Math.sin(performance.now() * .00007) * .14, portrait = this.camera.aspect < .8;
        V3(p.x + Math.sin(a) * (portrait ? 9 : 7.2), y + 2.1, p.z + Math.cos(a) * (portrait ? 9 : 7.2), this.cameraPosition);
        this.camera.position.lerp(this.cameraPosition, 1 - Math.exp(-dt * 1.1));
        // Desloca o cavaleiro para a direita e deixa espaço para o título.
        const off = clamp((this.camera.aspect - .8) * 2.2, 0, 2.4);
        this.camera.lookAt(V3(p.x + off * Math.cos(a), y + (portrait ? 2.6 : 1.5), p.z - off * Math.sin(a), this._w));
    }
    /** Céu, sol, vento, fogueiras e exposição: noite clareada para a trilha continuar legível. */
    updateAtmosphere(dt) {
        const p = this.player, sky = this.world.sky, params = this.post.params;
        this.world.animate(dt, this.time, p.x, p.z, this.elapsed);
        const day = clamp(sky.daylight, 0, 1), f = clamp((1 - this.timeScale) / .68, 0, 1);
        params.exposure = lerp(2.3, 1.02, day);
        params.saturation = lerp(1.06, .62, f); params.vignette = lerp(.3, .55, f); params.contrast = lerp(1.04, 1.14, f);
        params.grain = this.settings.reducedMotion || this.reducedMotion ? 0 : .016;
    }
    target() { return LANDMARKS[Math.min(this.stage, 5)]; }
    liveEnemies() { return this.enemies.filter(e => e.health > 0); }
    /** Contagem sem alocar (laços quentes); liveEnemies() fica para testes e ações pontuais. */
    aliveCount() { let n = 0; for (const e of this.enemies) if (e.health > 0) n++; return n; }
    threatNear(x, z, radius) { for (const e of this.enemies) if (e.health > 0 && Math.hypot(e.x - x, e.z - z) < radius) return true; return false; }
    interaction() {
        const p = this.player, target = this.target(), distance = Math.hypot(target.x - p.x, target.z - p.z);
        if (distance < 13 && this.stage < 6) {
            if (this.aliveCount()) return { label: 'Neutralize os bandidos da passagem', blocked: true };
            return { label: target.action, mission: true };
        }
        const camp = LANDMARKS.find(l => l.id < this.stage && Math.hypot(l.x - p.x, l.z - p.z) < 12);
        const worn = p.health < 95 || p.stamina < 60 || p.focus < 60 || p.ammo < 6;
        if (camp && worn && Math.abs(p.speed) < 4 && !this.threatNear(p.x, p.z, 50)) return { label: 'Descansar e reabastecer', rest: true };
        return null;
    }
    interact() {
        if (this.state !== 'play') return; const action = this.interaction(); if (!action || action.blocked) return;
        this.haltTime = 1.2; this.player.cruise = false; this.player.stamina = this.player.health = this.player.focus = 100; this.player.ammo = 6; this.player.reload = 0; this.player.tired = false;
        if (action.rest) { this.say('Cavalo descansado. Vigor, foco e munição recuperados.'); this.audio.reward(); return; }
        const target = this.target(); this.player.money += target.reward; this.stage++; this.audio.reward(); this.saveCheckpoint();
        this.say(`${target.story}${target.reward ? ` +$ ${target.reward}` : ''}`, 5);
        this.updateHud();
        if (this.stage === 6) this.finish(true);
    }
    updateEncounter(dt) {
        const t = this.target(), p = this.player;
        if (this.stage < 6 && t.enemies && this.encounterStage !== this.stage && Math.hypot(t.x - p.x, t.z - p.z) < 62) {
            this.clearEnemies(); this.encounterStage = this.stage;
            for (let i = 0; i < t.enemies; i++) {
                const actor = createOutlaw(i + this.stage);
                const x = roadX(t.z) + (i % 2 ? 8 : -8), z = t.z - 22 + i * 7;
                actor.root.position.set(x, terrainHeight(x, z), -z); this.scene.add(actor.root);
                this.enemies.push({ ...actor, x, z, homeX: x, homeZ: z, goalX: x, goalZ: z, side: i % 2 ? 1 : -1, hold: .6 + i * .5, health: 3, timer: 2.2 + i * .7, phase: i * 2, warning: false, stagger: 0, flinch: 0, kvx: 0, kvz: 0 });
            }
            p.cruise = false;
            this.say(this.coarse ? 'Emboscada. A mira trava sozinha: segure Atirar e continue cavalgando.' : 'Emboscada. A mira trava sozinha: segure F e continue cavalgando.', 6);
        }
        for (const e of this.enemies) {
            e.flinch = Math.max(0, e.flinch - dt * 4);
            if (e.health <= 0) { e.update(dt, false, true, 0); continue; }
            const distance = Math.hypot(e.x - p.x, e.z - p.z); let facing = Math.atan2(p.x - e.x, p.z - e.z), pace = 0;
            if (distance > 65) { e.warning = false; if (this.shooter === e) this.shooter = null; e.update(dt, false, false, 0); continue; }
            e.phase += dt; e.timer -= dt;
            // recuo do impacto: velocidade amortecida (k = 10/s) que empurra o bandido, sem atravessar colisores
            if (e.kvx || e.kvz) {
                const hx = e.x + e.kvx * dt, hz = e.z + e.kvz * dt;
                if (!this.blocked(hx, hz)) { e.x = hx; e.z = hz; }
                const k = Math.exp(-10 * dt); e.kvx *= k; e.kvz *= k; if (Math.hypot(e.kvx, e.kvz) < .05) e.kvx = e.kvz = 0;
            } else if (!e.stagger && this.shooter !== e) {
                pace = this.runOutlaw(e, dt);
                if (pace) facing = Math.atan2(e.goalX - e.x, e.goalZ - e.z);
            }
            e.root.rotation.y = Math.PI - (e.facing = (e.facing ?? facing) + angleDelta(e.facing ?? facing, facing) * (1 - Math.exp(-12 * dt)));
            e.root.position.set(e.x, terrainHeight(e.x, e.z), -e.z);
            // atordoado: abaixa a arma e perde a vez
            if (e.stagger > 0) { e.stagger = Math.max(0, e.stagger - dt); e.timer = Math.max(e.timer, 1.1); if (this.shooter === e) this.shooter = null; }
            // ficha de ataque: só quem a segura acende a mira; os outros esperam a vez
            if (e.timer < .85 && this.shooter !== e) {
                if (!this.shooter && !this.enemyGap && distance < 48 && this.hasLineOfSight(e.x, e.z, p.x, p.z)) this.shooter = e;
                else e.timer = 1.1 + (e.phase % .5);
            }
            if (this.shooter === e && (distance >= 48 || !this.hasLineOfSight(e.x, e.z, p.x, p.z))) { this.shooter = null; e.timer = 1.2; }
            e.warning = this.shooter === e;
            e.update(dt, e.warning, false, e.flinch, e.warning ? 0 : pace);
            if (e.timer <= 0 && this.shooter === e) {
                this.shooter = null; this.enemyGap = .55; e.timer = 2.5 + (e.phase % 1); e.warning = false;
                e.root.updateMatrixWorld(true); e.muzzleWorld(this._v); V3(p.x, terrainHeight(p.x, p.z) + 1.7, p.z, this._w);
                this._d.subVectors(this._w, this._v).normalize(); this.effects.muzzle(this._v, this._d); this.effects.tracer(this._v, this._w, 1, .72, .42);
                // Velocidade transversal à linha de tiro: cruzar rápido faz o bandido errar (zigue-zague funciona).
                const lx = (p.x - e.x) / (distance || 1), lz = (p.z - e.z) / (distance || 1);
                const vx = Math.sin(p.yaw) * p.speed, vz = Math.cos(p.yaw) * p.speed, cross = Math.abs(vx * lz - vz * lx);
                if (this.invuln > 0 || p.air || p.speed > 13 || cross > 7) { this.audio.burst(.06, .05, 2600); continue; }
                p.health = Math.max(0, p.health - (p.speed > 7 ? 5 : 10)); this.invuln = .9;
                this.damage = .6; this.shake = Math.max(this.shake, .55); this.audio.burst(.12, .1, 1600);
                if (this.coarse && !this.reducedMotion) try { navigator.vibrate?.(40); } catch { /* opcional */ }
                if (!p.health) { this.finish(false); return; }
            }
        }
    }
    /** Corre até o outro lado do posto (4 a 7 m, de través para o cavaleiro) e espera 1 a 2 s. Devolve a velocidade. */
    runOutlaw(e, dt) {
        const p = this.player;
        if (e.hold > 0) { e.hold -= dt; return 0; }
        const dx = e.goalX - e.x, dz = e.goalZ - e.z, gap = Math.hypot(dx, dz);
        if (gap > .3) {
            const step = Math.min(gap, OUTLAW_SPEED * dt), x = e.x + dx / gap * step, z = e.z + dz / gap * step;
            if (!this.blocked(x, z)) { e.x = x; e.z = z; return OUTLAW_SPEED; }
        }
        e.side *= -1; e.hold = 1 + (e.phase * .7) % 1;
        const angle = Math.atan2(p.x - e.homeX, p.z - e.homeZ) + e.side * (1.25 + Math.sin(e.phase) * .35), reach = 4 + (e.phase * 1.3) % 3;
        const x = e.homeX + Math.sin(angle) * reach, z = e.homeZ + Math.cos(angle) * reach;
        if (this.blocked(x, z) || Math.hypot(x - p.x, z - p.z) < 6) { e.goalX = e.homeX; e.goalZ = e.homeZ; } else { e.goalX = x; e.goalZ = z; }
        return 0;
    }
    blocked(x, z) { for (const o of this.world.colliders || []) if (Math.hypot(x - o.x, z - o.z) < o.radius + .4) return true; return false; }
    hasLineOfSight(ax, az, bx, bz) {
        const dx = bx - ax, dz = bz - az, length2 = dx * dx + dz * dz;
        if (!length2) return true;
        for (const o of this.world.colliders || []) {
            const t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / length2, 0, 1);
            if (t > .03 && t < .97 && Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.radius) return false;
        }
        const ya = terrainHeight(ax, az) + 1.6, yb = terrainHeight(bx, bz) + 2;
        for (let i = 1; i < 8; i++) { const t = i / 8; if (terrainHeight(lerp(ax, bx, t), lerp(az, bz, t)) > lerp(ya, yb, t)) return false; }
        return true;
    }
    aimTarget() {
        const p = this.player, heading = this.look.yaw, cone = this.coarse ? 1.2 : .95;
        let result = null, score = Infinity;
        for (const e of this.enemies) {
            if (e.health <= 0) continue;
            const distance = Math.hypot(e.x - p.x, e.z - p.z), angle = Math.abs(angleDelta(heading, Math.atan2(e.x - p.x, e.z - p.z)));
            if (distance > 65 || angle > cone || !this.hasLineOfSight(p.x, p.z, e.x, e.z)) continue;
            const next = angle * 30 + distance * .5 - (e.warning ? 10 : 0) - (e === this.locked ? 4 : 0);
            if (next < score) { score = next; result = e; }
        }
        return result;
    }
    shoot() {
        const p = this.player; if (this.state !== 'play' || p.cooldown > 0 || p.reload > 0) return;
        if (p.ammo === 0) { this.reload(); return; }
        p.ammo--; p.cooldown = .42; this.audio.shot(); this.shake = Math.max(this.shake, .22);
        const enemy = this.locked = this.aimTarget(), heading = this.look.yaw, y = terrainHeight(p.x, p.z) + p.hop * .6;
        const end = enemy ? V3(enemy.x, terrainHeight(enemy.x, enemy.z) + 1.25, enemy.z, this._w) : V3(p.x + Math.sin(heading) * 55, y + 1.6 - this.look.pitch * 6, p.z + Math.cos(heading) * 55, this._w);
        // ergue o braço antes de ler a boca do cano: o clarão sai do revólver, não do ombro
        this.aimTimer = .7; this.aimPitch = Math.atan2(end.y - (y + 2.1), Math.hypot(end.x - p.x, end.z + p.z));
        this.horse.state.aim = 1; this.updateHorse(0);
        const start = this.horse.muzzleWorld(this._v);
        this._d.subVectors(end, start).normalize();
        this.effects.muzzle(start, this._d); this.effects.tracer(start, end, 1, .85, .55);
        if (enemy) {
            enemy.health -= this.focusActive ? 2 : 1; this.ui.hitMarker.dataset.show = 'true'; this.hitRemaining = .18; this.effects.impact(end, true);
            // peso do acerto: hitstop curto, recuo para longe do cavaleiro e atordoamento que cancela a mira
            const away = Math.hypot(enemy.x - p.x, enemy.z - p.z) || 1;
            enemy.kvx = (enemy.x - p.x) / away * 2.4; enemy.kvz = (enemy.z - p.z) / away * 2.4;
            enemy.flinch = 1; enemy.stagger = .45; enemy.warning = false; if (this.shooter === enemy) this.shooter = null;
            this.hitstop = enemy.health <= 0 ? .09 : .05;
            if (enemy.health <= 0) { p.kills++; p.focus = clamp(p.focus + 12, 0, 100); this.say(this.aliveCount() ? 'Acertou. Mantenha a atenção.' : 'Passagem livre. Aproxime-se do destino.', 2.5); }
        } else {
            end.y = terrainHeight(end.x, -end.z) + .1; this.effects.impact(end);
        }
        this.updateHud();
    }
    reload() { if (this.state !== 'play' || this.player.reload || this.player.ammo === 6) return; this.player.reload = 1.4; this.audio.reload(); }
    finish(success) {
        this.persist(); this.setState('end');
        this.ui.endEyebrow.textContent = success ? 'A FRONTEIRA SE LEMBRA' : 'A ESTRADA COBROU SEU PREÇO';
        this.ui.endTitle.innerHTML = success ? 'Promessa<br>cumprida.' : 'O rastro<br>não termina aqui.';
        this.ui.endText.textContent = success ? `Você completou as seis etapas da jornada! ${Math.round(this.player.distance)} metros de estrada e $\u00a0${this.player.money} em recompensas.` : 'Tudo bem! Você volta ao último destino, com o cavalo descansado e o tambor cheio. Dica: galope em zigue-zague para os bandidos errarem.';
        this.ui.retryButton.textContent = success ? 'Continuar explorando →' : 'Tentar de novo →';
        this.ui.endNewButton.hidden = !success;
        this.ui.retryButton.focus({ preventScroll: true });
    }
    updateHud() {
        this.ui.hud.dataset.combat = this.aliveCount() > 0;
        const p = this.player, ui = this.ui, t = this.target(), live = this.aliveCount(), speed = Math.abs(p.speed);
        ui.regionName.textContent = biomeAt(p.x, p.z); ui.clockValue.textContent = worldClock(this.elapsed).label;
        // andaduras: passo < 2,5 m/s · trote < 5,5 · galope < 14 · disparada
        ui.speedValue.textContent = Math.round(speed * 3.6); ui.gaitValue.textContent = p.tired ? 'exausto' : p.speed < -.1 ? 'recuando' : speed < .15 ? 'parado' : speed < 2.5 ? 'passo' : speed < 5.5 ? 'trote' : speed < 14 ? 'galope' : 'disparada';
        if (p.air) ui.gaitValue.textContent = 'salto';
        ui.healthMeter.value = p.health; ui.staminaMeter.value = p.stamina; ui.focusMeter.value = p.focus;
        ui.ammoValue.textContent = p.reload > 0 ? '↻' : p.ammo; ui.moneyValue.textContent = `$ ${p.money}`;
        ui.weaponHint.textContent = p.reload > 0 ? `Recarregando ${p.reload.toFixed(1)} s` : this.focusActive ? 'Concentração ativa' : live ? `${live} bandido${live === 1 ? '' : 's'} · segure F` : 'R · recarregar';
        ui.chapterLabel.textContent = this.stage < 6 ? `CAPÍTULO ${CHAPTERS[this.stage].toUpperCase()}` : 'JORNADA CONCLUÍDA';
        ui.objectiveTitle.textContent = this.stage < 6 ? t.name : 'O oeste é seu';
        ui.objectiveText.textContent = this.stage >= 6 ? 'Explore a fronteira. Descanse nos acampamentos.' : live ? 'Libere a passagem. Use o foco para ganhar tempo.' : this.stage === 0 ? 'Aceite a carta na fogueira para iniciar a jornada.' : `${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m · siga o losango dourado`;
        if (this.hudStage !== this.stage) { ui.markPips.innerHTML = LANDMARKS.map((_, i) => `<i data-on="${i < this.stage}"></i>`).join(''); ui.markPips.setAttribute('aria-label', `${this.stage} de 6 destinos concluídos`); this.hudStage = this.stage; }
        const action = this.interaction(); ui.interactButton.hidden = !action; ui.interactButton.disabled = !!action?.blocked; ui.interactionText.textContent = action?.label || '';
        this.locked = this.aimTarget(); ui.reticle.dataset.target = !!this.locked; ui.reticle.classList.toggle('threat', !!this.shooter);
        if (this.ui.minimap.offsetWidth) this.drawMap();
    }
    /** Losango e mira acompanham a cena a cada quadro; o resto do HUD atualiza a 10 Hz. */
    updateMarkers(dt) {
        const ui = this.ui, w = canvas.clientWidth, h = canvas.clientHeight, e = this.locked, m = this.marker;
        let mx = 0, my = 0;
        if (e?.health > 0) { V3(e.x, terrainHeight(e.x, e.z) + 1.3, e.z, this._m).project(this.camera); if (this._m.z < 1) { mx = clamp(this._m.x, -.96, .96) * w / 2; my = -clamp(this._m.y, -.9, .9) * h / 2; } }
        // desliza até o novo alvo em ~0,15 s e depois fica colada nele
        if (m.target !== e) { m.target = e; m.ease = 0; }
        m.ease = Math.min(1, m.ease + dt * 7); m.x = lerp(m.x, mx, m.ease); m.y = lerp(m.y, my, m.ease);
        ui.reticle.style.translate = ui.hitMarker.style.translate = `${m.x.toFixed(1)}px ${m.y.toFixed(1)}px`;
        ui.waypoint.style.opacity = e?.health > 0 ? .35 : 1;
        if (ui.waypoint.hidden !== this.stage >= 6) ui.waypoint.hidden = this.stage >= 6;
        if (this.stage >= 6) return;
        const t = this.target();
        const point = V3(t.x, terrainHeight(t.x, t.z) + 3, t.z, this._m).project(this.camera), px = (point.x * .5 + .5) * w, py = (1 - (point.y * .5 + .5)) * h;
        const difference = angleDelta(this.look.yaw, Math.atan2(t.x - this.player.x, t.z - this.player.z));
        const behind = Math.abs(difference) > Math.PI / 2;
        const left = clamp(behind ? difference > 0 ? w - 24 : 24 : px, 24, w - 24), top = clamp(behind ? h * .45 : py, h < 520 ? 104 : w < 600 ? 238 : 190, h - (this.coarse ? 215 : 125));
        ui.waypoint.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`;
        const label = `${behind ? difference > 0 ? '→ ' : '← ' : ''}${Math.round(Math.hypot(t.x - this.player.x, t.z - this.player.z))} m`;
        if (ui.waypointDistance.textContent !== label) ui.waypointDistance.textContent = label;
    }
    drawMap() {
        const ctx = this.ui.minimap.getContext('2d'), p = this.player, size = 240, scale = 1.4;
        ctx.clearRect(0, 0, size, size); ctx.save(); ctx.beginPath(); ctx.arc(120, 120, 113, 0, Math.PI * 2); ctx.clip();
        drawRelief(ctx, p, scale);
        const map = (x, z) => [120 + (x - p.x) * scale, 120 - (z - p.z) * scale];
        ctx.strokeStyle = '#8c7858'; ctx.lineWidth = 5; ctx.beginPath();
        for (let z = p.z - 95; z <= p.z + 95; z += 3) { const [x, y] = map(roadX(z), z); z === p.z - 95 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
        for (const l of LANDMARKS) { const [x, y] = map(l.x, l.z); ctx.fillStyle = l.id < this.stage ? '#62583b' : '#752b21'; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-4, -4, 8, 8); ctx.restore(); }
        for (const e of this.enemies) { if (e.health <= 0) continue; const [x, y] = map(e.x, e.z); ctx.fillStyle = e.warning ? '#ffebbe' : '#a02c22'; ctx.beginPath(); ctx.arc(x, y, e.warning ? 6 : 4, 0, Math.PI * 2); ctx.fill(); }
        if (this.stage < LANDMARKS.length) {
            const target = this.target();
            const dx = target.x - p.x, dz = target.z - p.z;
            const length = Math.hypot(dx, dz);
            if (length * scale > 102) {
                ctx.save();
                ctx.translate(120, 120);
                ctx.rotate(Math.atan2(dx, dz));
                ctx.beginPath();
                ctx.moveTo(0, -111);
                ctx.lineTo(10, -92);
                ctx.lineTo(-10, -92);
                ctx.closePath();
                ctx.fillStyle = '#8c190f';
                ctx.strokeStyle = '#ffe18f';
                ctx.lineWidth = 3;
                ctx.stroke(); ctx.fill(); ctx.restore();
            }
        }
        ctx.translate(120, 120); ctx.rotate(p.yaw); ctx.fillStyle = '#262c28'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.restore();
        ctx.strokeStyle = '#e8d6ac'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(120, 120, 115, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#412f1a'; ctx.font = 'bold 20px Georgia'; ctx.textAlign = 'center'; ctx.fillText('N', 120, 48);
    }
    /** Diagnóstico para testes: fps medido e carga de desenho do último quadro. */
    stats() { const i = this.renderer.info.render; return { fps: Math.round(this.fps || 0), calls: i.calls, triangles: i.triangles, pr: +this.pr.toFixed(2), tier: this.profile.id }; }
}
export let game = null;
try {
    game = new RastroVermelho(); window.__rastro = game;
} catch (error) { showError(error); }
