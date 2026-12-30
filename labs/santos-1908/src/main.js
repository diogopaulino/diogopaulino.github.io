/**
 * Santos, 1908 — orquestrador.
 * Contrato dos módulos: create(ctx, world, modules) → { update(t, dt, camera), ready? } (pode ser assíncrono).
 * Um módulo que falha no boot ou no update é registrado e pulado; o filme segue.
 * Gente: cada módulo cria as suas pessoas em ctx.crowd e só mexe em posição e movimento; a malha é uma só.
 *
 * Tempo: `filmT` (0–180 s) é a única fonte de verdade — todo movimento é função de t,
 * então seek/replay reproduzem o mesmo quadro.
 */
import * as THREE from 'three';
import { pickTier, detectSoftwareGL } from '../../shared/gfx/core.js';
import { sharpRatio, ratioFloor } from '../../shared/gfx/resolution.js';
import { configureTextures } from '../../shared/gfx/textures.js';
import { configureAssets } from '../../shared/gfx/assets.js';
import { createPipeline } from '../../shared/gfx/post.js';
import { createSunRig } from '../../shared/gfx/rig.js';
import { updateWind } from '../../shared/gfx/flora.js';
import { QUALITY, FILM_DURATION, CHAPTERS, chapterAt, storyClock, kasatoPose } from './config.js';
import { createMats } from './kit.js';
import { configureSurfaces, surfacesReady } from './surface.js';
import { loadRelief } from './relief.js';
import { loadPeople, Crowd } from './crowd.js';
import { SmokeField } from './smoke.js';
import { createWorld } from './world.js';
import { createKasato } from './kasato.js';
import { createPort } from './port.js';
import { createCity } from './city.js';
import { createRail } from './rail.js';
import { createVessels } from './vessels.js';
import { createLife } from './life.js';
import { createCamera } from './camera.js';
import { createAudio } from './audio.js';
import { createPrologue } from './prologue.js';
import { chunkScene } from './chunk.js';
import { createLabels } from './labels.js';
import { narrationAt } from './story.js';

const STORAGE = 'santos-1908-settings';
const $ = (id) => document.getElementById(id);
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** Hora do dia (segundos desde 0h) → "9:29:41". */
const clockText = (sec) => {
    const s = Math.floor(sec);
    return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const RATES = [1, 2, 0.5];
const BOOT_TIMEOUT_MS = 30000;

const BUILDERS = [
    ['kasato', createKasato],
    ['port', createPort],
    ['city', createCity],
    ['rail', createRail],
    ['vessels', createVessels],
    ['life', createLife]
];

class Santos1908 {
    constructor() {
        this.canvas = $('scene');
        this.settings = this.loadSettings();
        const q = new URLSearchParams(location.search).get('q');
        if (q && QUALITY[q]) this.settings.quality = q;
        this.state = 'boot';
        this.modules = [];
        this.failed = [];
        this.last = 0;
        this.fpsAcc = 0;
        this.fpsN = 0;
        this.fps = 0;
        this.focus = new THREE.Vector3();
        this.pose = {};
        this.bindUi();
        this.boot();
    }

    loadSettings() {
        const base = { quality: 'auto', volume: 70, muted: false, rate: 1 };
        try {
            const saved = { ...base, ...JSON.parse(localStorage.getItem(STORAGE) || '{}') };
            if (!Number.isFinite(saved.volume)) saved.volume = base.volume;
            return saved;
        } catch {
            return base;
        }
    }

    saveSettings() {
        try {
            localStorage.setItem(STORAGE, JSON.stringify(this.settings));
        } catch { /* modo privado */ }
    }

    bindChapters() {
        const dialog = $('chapters');
        const list = $('chapterList');
        let resume = false;
        const options = CHAPTERS.map((chapter, i) => {
            const entry = document.createElement('button');
            entry.type = 'button';
            entry.dataset.chapter = chapter.id;
            const number = document.createElement('span');
            number.textContent = String(i + 1).padStart(2, '0');
            const label = document.createElement('strong');
            label.textContent = chapter.label;
            const time = document.createElement('time');
            time.dateTime = 'PT' + chapter.t + 'S';
            time.textContent = fmt(chapter.t);
            const caption = document.createElement('small');
            caption.textContent = chapter.about;
            entry.append(number, label, time, caption);
            list.append(entry);
            entry.addEventListener('click', () => {
                const playFromHere = resume || this.state === 'ended';
                resume = false;
                dialog.close();
                if (this.state === 'ready') this.start();
                else if (this.state === 'prologue') this.play();
                this.seek(chapter.t + 0.5);
                if (playFromHere && this.state === 'paused') this.togglePause();
                $('pauseBtn').focus({ preventScroll: true });
            });
            return entry;
        });
        for (const button of document.querySelectorAll('[data-chapters]')) {
            button.addEventListener('click', () => {
                if (!this.cine || dialog.open) return;
                resume = this.state === 'playing';
                if (resume) this.togglePause();
                const current = CHAPTERS.indexOf(chapterAt(this.cine.filmT));
                options.forEach((entry, i) => entry.setAttribute('aria-current', String(i === current)));
                dialog.showModal();
                options[current].focus();
            });
        }
        $('closeChapters').addEventListener('click', () => dialog.close());
        $('openPrologue').addEventListener('click', () => {
            resume = false;
            dialog.close();
            $('endCard').hidden = true;
            this.start();
            this.openPrologue();
        });
        const history = $('history');
        for (const button of document.querySelectorAll('[data-history]')) {
            button.addEventListener('click', () => {
                if (history.open) return;
                resume = this.state === 'playing' || resume;
                if (this.state === 'playing') this.togglePause();
                history.showModal();
                history.scrollTop = 0;
            });
        }
        $('closeHistory').addEventListener('click', () => history.close());
        for (const d of [dialog, history]) {
            d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
            d.addEventListener('close', () => {
                if (resume && this.state === 'paused' && !document.hidden) this.togglePause();
                resume = false;
            });
        }
    }

    bindUi() {
        this.bindChapters();
        $('startButton')?.addEventListener('click', () => { this.start(); this.openPrologue(); });
        $('skipButton')?.addEventListener('click', () => this.start());
        $('pauseBtn')?.addEventListener('click', () => this.togglePause());
        $('replayButton')?.addEventListener('click', () => this.replay());
        $('muteBtn')?.addEventListener('click', () => this.toggleMute());
        $('prevBtn')?.addEventListener('click', () => this.jumpChapter(-1));
        $('nextBtn')?.addEventListener('click', () => this.jumpChapter(1));
        $('rateBtn')?.addEventListener('click', () => this.cycleRate());
        $('endReplay')?.addEventListener('click', () => this.replay());
        $('retryButton')?.addEventListener('click', () => location.reload());
        $('retryLowButton')?.addEventListener('click', () => {
            this.settings.quality = 'low';
            this.saveSettings();
            location.reload();
        });
        const scrub = $('timeline');
        if (scrub) {
            scrub.max = String(FILM_DURATION);
            scrub.addEventListener('input', () => {
                this._scrubbing = true;
                this.seek(Number(scrub.value));
            });
            // sem 'change' quando a barra volta ao valor de onde saiu
            for (const type of ['change', 'pointerup', 'pointercancel', 'blur']) scrub.addEventListener(type, () => { this._scrubbing = false; });
        }
        // Aba oculta ou janela sem foco: pausa o filme e cala o som (retoma no botão).
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (this.state === 'playing') this.togglePause();
                this.audio?.setEnabled(false);
            } else if (!this.settings.muted && this.state !== 'boot') {
                this.audio?.setEnabled(true);
            }
        });
        $('qualitySelect')?.addEventListener('change', (e) => {
            this.settings.quality = e.target.value;
            this.saveSettings();
            // qualidade muda geometria e alvos de render: recarrega já com a escolha salva
            location.reload();
        });
        $('volumeSlider')?.addEventListener('input', (e) => {
            const v = Number(e.target.value);
            this.settings.volume = v;
            $('volumeValue').textContent = String(v);
            this.audio?.setVolume(v / 100);
            this.saveSettings();
        });
        if ($('volumeSlider')) {
            $('volumeSlider').value = String(this.settings.volume);
            $('volumeValue').textContent = String(this.settings.volume);
        }
        if ($('qualitySelect')) $('qualitySelect').value = this.settings.quality;

        window.addEventListener('keydown', (e) => {
            if (document.querySelector('dialog[open]') || this.state === 'prologue' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,select')) return;
            if (e.code === 'Space' && (this.state === 'playing' || this.state === 'paused' || this.state === 'ended')) {
                if (e.target.closest?.('button, input, select')) return;
                e.preventDefault();
                if (this.state === 'ended') this.replay();
                else this.togglePause();
            }
            if (e.code === 'KeyR' && !['boot', 'ready', 'error'].includes(this.state)) this.replay();
            if (this.state === 'playing' || this.state === 'paused' || this.state === 'ended') {
                if (e.code === 'ArrowRight') { e.preventDefault(); this.jumpChapter(1); }
                if (e.code === 'ArrowLeft') { e.preventDefault(); this.jumpChapter(-1); }
                if (e.code === 'KeyV') this.cycleRate();
            }
            if (e.code === 'KeyM') this.toggleMute();
            if (e.code === 'KeyF') {
                if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
                else document.exitFullscreen?.();
            }
        });
        window.addEventListener('resize', () => this.resize());
    }

    fail(err) {
        console.error(err);
        clearTimeout(this._watchdog);
        this.state = 'error';
        document.body.dataset.state = 'error';
        $('loadingOverlay').hidden = true;
        if ($('errorText')) $('errorText').textContent = err?.message || String(err);
        $('errorOverlay').hidden = false;
    }

    async boot() {
        const t0 = performance.now();
        const bar = $('loadProgress');
        // Detecta 30 segundos sem progresso. Em renderização por software,
        // compilar os materiais pode levar mais tempo do que construir o porto.
        const progress = (p) => {
            if (this.state !== 'boot') return;
            if (bar) bar.style.width = `${Math.round(p * 100)}%`;
            clearTimeout(this._watchdog);
            if (p < 1) {
                this._watchdog = setTimeout(() => {
                    this.fail(new Error('O porto demorou demais para carregar. Tente de novo ou use a qualidade Leve.'));
                }, BOOT_TIMEOUT_MS);
            }
        };
        progress(0);
        // setTimeout (não rAF): o boot avança mesmo com a aba em segundo plano
        const frame = () => new Promise((r) => setTimeout(r, 0));
        try {
            this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
        } catch (err) {
            this.fail(new Error('WebGL indisponível neste aparelho.'));
            return;
        }
        try {
            const renderer = this.renderer;
            const software = detectSoftwareGL(renderer);
            this.tier = software ? 'low' : pickTier(this.settings.quality);
            this.quality = QUALITY[this.tier];
            const stage = this.canvas.parentElement;
            this.maxPixelRatio = Math.max(Math.min(window.devicePixelRatio || 1, this.quality.pr), software ? 0 : sharpRatio(stage.clientWidth, stage.clientHeight));
            this.pixelRatio = this.maxPixelRatio;
            renderer.setPixelRatio(this.pixelRatio);
            renderer.setSize(stage.clientWidth, stage.clientHeight, false);
            renderer.shadowMap.enabled = this.quality.shadows;
            renderer.shadowMap.type = THREE.PCFShadowMap;
            renderer.info.autoReset = false;
            configureTextures(renderer);
            configureAssets(renderer, null, this.tier);
            configureSurfaces(renderer, this.tier);

            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(40, stage.clientWidth / stage.clientHeight, 0.6, 26000);
            const ctx = {
                scene: this.scene, renderer, camera: this.camera, canvas: this.canvas,
                tier: this.tier, quality: this.quality, mats: createMats()
            };
            this.ctx = ctx;
            progress(0.04);
            const [people] = await Promise.all([
                loadPeople(ctx).then((lib) => { progress(0.2); return lib; }),
                loadRelief().then(() => progress(0.1))
            ]);
            ctx.crowd = new Crowd(ctx, people);
            ctx.smoke = new SmokeField(this.quality.smoke * 4, this.tier);
            this.scene.add(ctx.smoke.mesh);
            await frame();

            this.world = createWorld(ctx);
            this.sky = this.world.sky;
            this.rig = createSunRig(this.scene, this.sky, { shadows: this.quality.shadows, mapSize: this.quality.shadowMap, radius: 90, depth: 900 });
            progress(0.3);
            await frame();

            for (let i = 0; i < BUILDERS.length; i++) {
                const [name, build] = BUILDERS[i];
                try {
                    const mod = await build(ctx, this.world, this.modules);
                    this.modules.push({ name, ...mod });
                } catch (err) {
                    console.warn(`[santos-1908] módulo "${name}" falhou:`, err);
                    this.failed.push(name);
                }
                progress(0.3 + ((i + 1) / BUILDERS.length) * 0.45);
                await frame();
            }
            ctx.crowd.build();
            await Promise.all([surfacesReady(), this.world.ready, ...this.modules.map((m) => m.ready)]);
            // barcos e trem ficam inteiros: andam como um corpo só e já são pequenos
            chunkScene(this.scene, new Set([this.world.ocean.mesh]));
            progress(0.82);

            this.post = createPipeline(renderer, { tier: this.tier, sky: this.sky, software });
            // Manhã de inverno: bruma baixa sobre o estuário, grade levemente quente/sépia
            Object.assign(this.post.params, {
                exposure: 1.0, bloom: 0.08, ao: 0.9, aoRadius: 0.42,
                fogDensity: 0.0009, fogFalloff: 0.02, fogBase: 0, haze: 0.00007, fogSunGlow: 0.5,
                rays: 0.4, saturation: 1.02, contrast: 1.06, sepia: 0.05, vignette: 0.16, grain: 0.012
            });
            this.post.params.gain.setRGB(1.02, 1.0, 0.965);
            this.post.params.lift.setRGB(0.006, 0.006, 0.007);
            ctx.post = this.post;
            ctx.fogBase = this.post.params.fogDensity;
            ctx.glowBase = this.post.params.fogSunGlow;

            this.audio = createAudio();
            this.cine = createCamera(ctx);
            this.cine.restart();
            this.labels = createLabels($('labels'), this.camera);
            this.prologue = createPrologue($('prologue'), () => this.play());
            progress(0.9);

            // IBL + LUT prontos antes de compilar, para não haver troca de programa no 1º quadro
            this.sky.flush();
            this.world.bakeEnvironment();
            this.step(0, 0);
            // o pós desenha a cena num alvo linear: compilar com o canvas ativo geraria a versão sRGB de cada programa, nunca usada
            const probe = new THREE.WebGLRenderTarget(1, 1);
            renderer.setRenderTarget(probe);
            const compiling = renderer.compileAsync(this.scene, this.camera);
            renderer.setRenderTarget(null);
            await compiling;
            probe.dispose();
            this.resize();
            // A gravura de abertura é opaca. Só aquece o pós na GPU.
            if (!software) this.post.render(this.scene, this.camera, 0);
            await frame();
            progress(1);

            if (this.state === 'error') return; // o watchdog já desistiu
            clearTimeout(this._watchdog);
            this.bootMs = Math.round(performance.now() - t0);
            this.state = 'ready';
            document.body.dataset.state = 'ready';
            $('loadingOverlay').hidden = true;
            $('intro').hidden = false;
            if (this.failed.length) console.info('[santos-1908] módulos pulados:', this.failed.join(', '));

            window.__lab = {
                ctx,
                seek: (t) => { this.cine.seek(t); this.step(this.cine.filmT, 0); this.render(0); this.labels.update(this.cine.filmT, true); },
                free: (pos, look, fov) => { this.cine.free(pos, look, fov); },
                pause: () => { if (this.state === 'playing') this.togglePause(); },
                play: () => { if (this.state === 'paused') this.togglePause(); else if (this.state === 'ready') this.start(); },
                renderer, camera: this.camera, scene: this.scene, post: this.post,
                get fps() { return app.fps; },
                get bootMs() { return app.bootMs; },
                get tier() { return app.tier; },
                get failed() { return app.failed; }
            };
            this.loop(performance.now());
        } catch (err) {
            this.fail(err);
        }
    }

    start() {
        this.audio.init();
        this.audio.setVolume(this.settings.volume / 100);
        this.audio.setEnabled(!this.settings.muted);
        $('intro').hidden = true;
        this.setRate(this.settings.rate);
        this.updateMuteUi();
        this.play();
    }

    /** Filme do começo. */
    play() {
        this.prologue.close();
        $('hud').hidden = false;
        document.body.dataset.state = 'playing';
        this.state = 'playing';
        this.resize();
        this.cine.restart();
        this.cine.playing = true;
        this.updatePauseUi();
        this.showTitle(5200);
    }

    openPrologue() {
        this.cine.playing = false;
        this.state = 'prologue';
        document.body.dataset.state = 'prologue';
        $('titleCard').hidden = true;
        this.prologue.open();
    }

    /** Pula para o começo do capítulo anterior/seguinte (←/→). */
    jumpChapter(dir) {
        const t = this.cine.filmT;
        let i = CHAPTERS.findIndex((c) => c.id === chapterAt(t).id);
        // "voltar" no meio de um capítulo volta ao início dele, como num player de vídeo
        if (dir < 0 && t - CHAPTERS[i].t > 2) dir = 0;
        // depois do último capítulo vem o fim, não o começo dele de novo
        if (dir > 0 && i === CHAPTERS.length - 1) {
            if (this.state !== 'ended') this.seek(FILM_DURATION);
            return;
        }
        i = Math.max(0, i + dir);
        this.seek(CHAPTERS[i].t + 0.5);
    }

    seek(t) {
        clearTimeout(this._title);
        $('titleCard').hidden = true;
        this.cine.seek(t);
        if (this.state === 'ended') {
            $('endCard').hidden = true;
            this.state = 'paused';
            document.body.dataset.state = 'paused';
            this.updatePauseUi();
        }
    }

    setRate(r) {
        const rate = RATES.includes(r) ? r : 1;
        this.settings.rate = rate;
        this.cine.rate = rate;
        const btn = $('rateBtn');
        if (btn) btn.textContent = `${String(rate).replace('.', ',')}×`;
    }

    cycleRate() {
        const i = RATES.indexOf(this.settings.rate);
        this.setRate(RATES[(i + 1) % RATES.length]);
        this.saveSettings();
    }

    showTitle(ms) {
        const tc = $('titleCard');
        if (!tc) return;
        tc.hidden = false;
        clearTimeout(this._title);
        this._title = setTimeout(() => { tc.hidden = true; }, ms);
    }

    replay() {
        if ($('endCard')) $('endCard').hidden = true;
        this.cine.restart();
        this.cine.playing = true;
        this.state = 'playing';
        document.body.dataset.state = 'playing';
        this.updatePauseUi();
        this.showTitle(4500);
    }

    togglePause() {
        if (this.state === 'ended') {
            this.replay();
            return;
        }
        if (this.state === 'playing') {
            this.cine.playing = false;
            this.state = 'paused';
        } else if (this.state === 'paused') {
            this.cine.playing = true;
            this.state = 'playing';
        }
        document.body.dataset.state = this.state;
        this.updatePauseUi();
    }

    updatePauseUi() {
        const btn = $('pauseBtn');
        if (!btn) return;
        const paused = this.state === 'paused';
        btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        btn.textContent = paused || this.state === 'ended' ? 'Continuar' : 'Pausar';
    }

    toggleMute() {
        this.settings.muted = !this.settings.muted;
        this.audio?.setEnabled(!this.settings.muted);
        this.saveSettings();
        this.updateMuteUi();
    }

    updateMuteUi() {
        const btn = $('muteBtn');
        if (!btn) return;
        btn.setAttribute('aria-pressed', this.settings.muted ? 'true' : 'false');
        btn.textContent = this.settings.muted ? 'Mudo' : 'Som';
    }

    resize() {
        if (!this.renderer) return;
        // em retrato o filme ocupa só a faixa de cima (style.css)
        const w = this.canvas.parentElement.clientWidth;
        const h = this.canvas.parentElement.clientHeight;
        if (!w || !h) return;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
        this._resized = true;
        this.post?.setSize();
    }

    /** Resolução adaptativa (só em "auto"): cai abaixo de 42 fps, sobe acima de 57. */
    adapt(fps) {
        if (this.settings.quality !== 'auto') return;
        let next = this.pixelRatio;
        if (fps < 42) next = Math.max(ratioFloor(this.canvas.clientWidth, this.canvas.clientHeight, this.maxPixelRatio), next - 0.1);
        else if (fps > 57) next = Math.min(this.maxPixelRatio, next + 0.05);
        if (Math.abs(next - this.pixelRatio) < 0.04) return;
        this.pixelRatio = next;
        this.renderer.setPixelRatio(next);
        this.resize();
    }

    /** Avança o mundo para o instante t do filme. */
    step(t, dt) {
        const cam = this.camera;
        updateWind(t, 0.8);
        this.world.update(t, dt, cam);
        for (const mod of this.modules) {
            if (mod._dead) continue;
            try {
                mod.update?.(t, dt, cam);
            } catch (err) {
                console.warn(`[santos-1908] update "${mod.name}" falhou:`, err);
                mod._dead = true;
            }
        }
        this.ctx.crowd.update(cam);
        this.ctx.smoke.update(t, cam, this.sky);
        // sombra: centra no que a câmera olha, raio cresce com a altura do plano
        const look = this.cine?.look;
        if (look) {
            const d = Math.min(cam.position.distanceTo(look), 160);
            this.focus.copy(cam.position).lerp(look, Math.min(1, (d * 0.55) / Math.max(1, cam.position.distanceTo(look))));
            this.focus.y = 2;
            this.rig.update(this.focus, Math.min(240, Math.max(70, 50 + cam.position.y * 1.6 + d * 0.5)));
        }
    }

    render(dt) {
        this.renderer.info.reset(); // soma todos os passes do quadro (reflexo + cena + sombras + pós)
        this.world.beforeRender(this.cine.filmT, this.camera, this.cine.dry);
        this.post.render(this.scene, this.camera, dt);
    }

    loop = (now) => {
        requestAnimationFrame(this.loop);
        if (document.hidden || this.state === 'ready' || this.state === 'prologue') {
            this.last = now;
            return;
        }
        const elapsed = (now - (this.last || now)) / 1000;
        const dt = Math.min(0.05, elapsed);
        this.last = now;
        // A composição do navegador mantém a última imagem durante a pausa.
        // Avance dois quadros após cada corte, pois os passageiros são
        // animados em duas metades. O arrasto e o retorno do olhar continuam.
        if (this._resized || this._lastFilmT !== this.cine.filmT || this.cine.moving || this.state === 'playing') {
            this._settle = 2;
        } else if (!this._settle) return;
        this.fpsAcc += elapsed;
        this.fpsN++;
        if (this.fpsAcc >= 1) {
            this.fps = Math.round(this.fpsN / this.fpsAcc);
            if (this.state === 'playing') this.adapt(this.fps);
            this.fpsAcc = 0;
            this.fpsN = 0;
        }
        this._settle--;
        this._resized = false;
        let t = 0;
        let ch = CHAPTERS[0];
        try {
            this.cine.update(dt);
            t = this.cine.filmT;
            this.step(t, dt);
            ch = chapterAt(t);
            this.audio.update(t, dt, ch.id, this.state === 'playing');
            this.render(dt);
            this.labels.update(t, this.state !== 'ended' && $('titleCard').hidden);
            this._lastFilmT = t;
        } catch (err) {
            // um quadro com erro não congela o filme: registra uma vez e segue
            if (!this._loopErr) console.error(err);
            this._loopErr = true;
        }

        if (this.cine.ended && this.state === 'playing') {
            this.state = 'ended';
            document.body.dataset.state = 'ended';
            this.updatePauseUi();
            if ($('endCard')) {
                $('endCard').hidden = false;
                $('endReplay')?.focus({ preventScroll: true });
            }
        }

        if (this._ch !== ch.id) {
            this._ch = ch.id;
            if ($('chapterLabel')) $('chapterLabel').textContent = ch.label;
        }
        const line = narrationAt(t);
        if (line !== this._line) {
            this._line = line;
            const p = $('captionLabel');
            p.textContent = line;
            p.style.animation = 'none';
            void p.offsetWidth;
            p.style.animation = '';
        }
        const sec = Math.floor(t);
        if (sec !== this._sec) {
            this._sec = sec;
            if ($('filmTime')) $('filmTime').textContent = `${fmt(t)} / ${fmt(FILM_DURATION)}`;
        }
        // Relógio diegético = hora da HISTÓRIA (salta nos cortes; 9h30 = amarras passadas, D05)
        const clock = clockText(storyClock(t));
        if (clock !== this._clock) {
            this._clock = clock;
            if ($('filmClock')) $('filmClock').textContent = clock;
            kasatoPose(t, this.pose);
            const sp = this.pose.docked ? 'atracado' : `${this.pose.knots.toFixed(1).replace('.', ',')} nós`;
            if ($('shipSpeed')) $('shipSpeed').textContent = sp;
        }
        const scrub = $('timeline');
        if (scrub) {
            const v = t.toFixed(1);
            if (!this._scrubbing && scrub.value !== v) scrub.value = v;
            if (this._scrub !== v) {
                this._scrub = v;
                scrub.style.setProperty('--progress', (100 * t / FILM_DURATION).toFixed(2) + '%');
                scrub.setAttribute('aria-valuetext', fmt(t) + ' · ' + ch.label);
            }
        }
    };
}

const app = new Santos1908();
