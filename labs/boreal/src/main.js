import * as THREE from 'three';
import { createStage } from '../../shared/gfx/stage.js';
import { clamp, damp, lerp, smoothstep, detectTouch } from '../../shared/gfx/core.js';
import { CHAPTERS, CITIES } from './config.js';
import { City } from './city.js';
import { createSpace } from './space.js';
import { Boreal, Aru } from './characters.js';
import { Sparks, Shocks, Curtains, SpeedLines } from './effects.js';
import { Flight, ChaseCamera } from './flight.js';
import { Combat } from './combat.js';
import { MISSIONS } from './missions.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Hud } from './hud.js';

const STORAGE = 'boreal:v1';
/** Tempo de referência de cada capítulo, em segundos, para a terceira estrela. */
const PAR = { saopaulo: 130, rio: 240, toquio: 190, paris: 75, orbita: 170 };
const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const paint = () => new Promise((r) => {
    // com a aba oculta não há quadro: o temporizador evita travar a troca de capítulo
    const t = setTimeout(r, 120);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); }));
});

class Game {
    constructor() {
        this.state = 'boot';
        this.touch = detectTouch();
        this.save = this.load();
        this.chapter = 0;
        this.t = 0;
        this.world = {};
        this.sunDir = new THREE.Vector3(0, 1, 0);
        this.audio = new Audio();
        this.audio.volume = this.save.volume / 100;
        this.audio.muted = this.save.muted;
        this.bind();
        this.boot().catch((e) => {
            console.error(e);
            $('loadingOverlay').hidden = true;
            $('errorOverlay').hidden = false;
        });
    }

    load() {
        const base = { quality: 'auto', volume: 70, muted: false, invert: false, stars: {}, last: 0 };
        try { return { ...base, ...JSON.parse(localStorage.getItem(STORAGE) || '{}') }; } catch { return base; }
    }
    store() { try { localStorage.setItem(STORAGE, JSON.stringify(this.save)); } catch { /* navegação privada */ } }

    bind() {
        const on = (id, fn) => $(id).addEventListener('click', () => { this.audio.init(); this.audio.play('ui'); fn(); });
        on('startButton', () => this.play(this.chapter));
        on('freeButton', () => this.play(this.chapter, true));
        on('skipButton', () => this.skip());
        on('pauseButton', () => this.pause(true));
        on('resumeButton', () => this.pause(false));
        on('restartButton', () => this.play(this.chapter, this.free));
        on('menuButton', () => this.menu());
        on('nextButton', () => this.play(this.chapter + 1 < CHAPTERS.length ? this.chapter + 1 : 0));
        on('againButton', () => this.play(this.chapter));
        on('doneMenuButton', () => this.menu());
        on('retryButton', () => this.play(this.chapter));
        on('failMenuButton', () => this.menu());
        on('retryLoad', () => location.reload());
        for (const id of ['muteBtn', 'muteMenu']) on(id, () => this.toggleMute());
        $('qualitySelect').value = this.save.quality;
        $('qualitySelect').addEventListener('change', (e) => {
            this.save.quality = e.target.value;
            this.store();
            location.reload();
        });
        for (const s of document.querySelectorAll('.volume')) {
            s.value = this.save.volume;
            s.addEventListener('input', () => {
                this.save.volume = +s.value;
                document.querySelectorAll('.volume').forEach((o) => { o.value = s.value; });
                this.audio.setVolume(s.value / 100);
                this.store();
            });
        }
        $('invertCheck').checked = this.save.invert;
        $('invertCheck').addEventListener('change', (e) => {
            this.save.invert = this.input.invert = e.target.checked;
            this.store();
        });
        const list = $('chapterList');
        CHAPTERS.forEach((c, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'chapter';
            b.innerHTML = `<i>${i + 1}</i><span><b></b><small></small></span><em aria-hidden="true"></em>`;
            b.querySelector('b').textContent = c.place;
            b.querySelector('small').textContent = c.name;
            b.addEventListener('click', () => { this.audio.init(); this.audio.play('ui'); this.select(i); });
            list.append(b);
        });
        this.select(clamp(this.save.last, 0, CHAPTERS.length - 1));
        this.muteLabel();
        const away = () => {
            this.input?.clear();
            if (this.state === 'play' || this.state === 'cine') this.pause(true);
        };
        window.addEventListener('blur', away);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) away();
            this.audio.suspend(document.hidden);
        });
    }

    select(i) {
        this.chapter = i;
        [...$('chapterList').children].forEach((b, k) => {
            b.setAttribute('aria-pressed', String(k === i));
            const n = this.save.stars[CHAPTERS[k].id] || 0;
            b.querySelector('em').textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
            b.setAttribute('aria-label', `Capítulo ${k + 1}, ${CHAPTERS[k].place}: ${CHAPTERS[k].name}. ${n} de 3 estrelas`);
        });
        $('chapterBlurb').textContent = CHAPTERS[i].blurb;
        $('freeButton').disabled = !CHAPTERS[i].city;
    }

    toggleMute() {
        this.save.muted = !this.save.muted;
        this.audio.setMuted(this.save.muted);
        this.store();
        this.muteLabel();
    }

    muteLabel() {
        for (const id of ['muteBtn', 'muteMenu']) {
            $(id).setAttribute('aria-pressed', String(this.save.muted));
            $(id).setAttribute('aria-label', this.save.muted ? 'Ligar o som' : 'Desligar o som');
        }
    }

    progress(k, text) {
        $('loadBar').style.transform = `scaleX(${k})`;
        $('loadBar').parentElement.setAttribute('aria-valuenow', String(Math.round(k * 100)));
        if (text) $('loadText').textContent = text;
    }

    async boot() {
        const slow = setTimeout(() => { $('loadRetry').hidden = false; }, 25000);
        await paint();
        const q = params.get('q');
        const stage = this.stage = createStage({
            canvas: $('scene'), tier: ['low', 'medium', 'high'].includes(q) ? q : this.save.quality,
            preset: 'entardecer', fov: 62, near: 0.3, far: 9000, shadowRadius: 150, adaptive: !params.has('debug')
        });
        if (!stage) {
            clearTimeout(slow);
            $('loadingOverlay').hidden = true;
            return;
        }
        this.scene = stage.scene;
        this.camera = stage.camera;
        stage.shadowRadius = 150;
        stage.onTier(() => { stage.shadowRadius = 110; });
        this.progress(0.2, 'Costurando o traje…');
        await paint();
        this.sparks = new Sparks(this.scene, stage.tier === 'low' ? 900 : 1800);
        this.shocks = new Shocks(this.scene);
        this.curtains = new Curtains(this.scene);
        this.speedLines = new SpeedLines(this.scene, stage.tier === 'low' ? 70 : 140);
        this.boreal = new Boreal(this.scene, stage.tier);
        this.flight = new Flight();
        this.chase = new ChaseCamera(this.camera);
        this.hud = new Hud();
        this.input = new Input($('stage'));
        this.input.invert = this.save.invert;
        this.combat = new Combat(this);
        this.input.on('pause', () => {
            if (this.state === 'pause') this.pause(false);
            else if (this.state === 'cine' || this.state === 'outro') this.skip();
            else if (this.state === 'play') this.pause(true);
        });
        this.input.on('mute', () => this.toggleMute());
        this.input.on('camera', () => { this.chase.mode = (this.chase.mode + 1) % 3; });
        this.input.on('confirm', () => {
            if (this.state === 'menu') this.play(this.chapter);
            else if (this.state === 'cine' || this.state === 'outro') this.skip();
            else if (this.state === 'pause') this.pause(false);
            else if (this.state === 'done') $('nextButton').click();
            else if (this.state === 'fail') $('retryButton').click();
        });
        this.progress(0.45, 'Levantando São Paulo…');
        await paint();
        await this.buildWorld('saopaulo');
        this.progress(0.8, 'Acendendo o entardecer…');
        await stage.warmup();
        this.progress(1);
        clearTimeout(slow);
        this.menu(true);
        $('loadingOverlay').hidden = true;
        stage.start((dt) => this.frame(dt));
        if (params.has('debug')) window.boreal = this;
    }

    /** Troca cidade ou órbita. A mesma cidade é reaproveitada. */
    async buildWorld(name) {
        const { stage } = this;
        this.combat?.clear();
        this.mission?.dispose();
        this.mission = null;
        this.extra?.dispose();
        this.extra = null;
        const same = this.worldName === name;
        if (!same) {
            this.city?.dispose();
            this.space?.dispose();
            this.city = this.space = null;
        }
        this.worldName = name;
        const P = stage.pipeline.params;
        if (name) {
            const cfg = CITIES[name];
            if (!same) {
                this.city = new City(cfg, { tier: stage.tier });
                this.scene.add(this.city.group);
            }
            this.city.powerTarget.fill(cfg.power);
            this.city.power.fill(cfg.power);
            stage.sky.dome.visible = true;
            stage.setPreset(cfg.preset, { keepHour: true });
            this.setHour(cfg.hour);
            Object.assign(P, { haze: cfg.haze, fogDensity: cfg.fog, fogMax: 1, fogBase: 0 });
            const far = this.city.summit ? Math.hypot(this.city.summit.x, this.city.summit.z) + 160 : 0;
            this.world = { city: this.city, radius: Math.max(cfg.radius * this.city.scale + 60, far) };
        } else {
            stage.setPreset('dia-claro', { keepHour: true });
            stage.sky.setSun(0.24, 0.62);
            this.sunDir.copy(stage.sky.lightDir);
            if (!same) {
                this.space = await createSpace(this.sunDir);
                this.scene.add(this.space.group);
            }
            stage.sky.dome.visible = false;
            stage.sky.flush();
            Object.assign(P, { fogMax: 0, haze: 0, fogDensity: 0, rays: 0, exposure: 1.05, bloom: 0.13, vignette: 0.36 });
            this.scene.environmentIntensity = 0.22;
            stage.fill.intensity = 0.12;
            this.world = { city: null, sphere: 420, level: 0.25 };
        }
        this.curtains.level = 0;
        this.curtains.u.uLevel.value = 0;
    }

    setHour(h) {
        const { stage } = this;
        this.hour = this.hourTarget = h;
        stage.setTimeOfDay(h);
        this.sunDir.copy(stage.sky.sunDir);
        const cfg = CITIES[this.worldName];
        if (cfg.exposure) stage.pipeline.params.exposure = cfg.exposure;
        this.city.uniforms.uNight.value = 1 - smoothstep(-0.04, 0.26, stage.sky.sunDir.y);
    }

    shiftHour(h) { this.hourTarget = h; }

    say(lines) { this.hud.say(lines); }

    ui(state) {
        this.state = state;
        document.body.dataset.state = state;
        const shown = { intro: 'menu', pauseOverlay: 'pause', victoryOverlay: 'done', defeatOverlay: 'fail' };
        for (const [id, s] of Object.entries(shown)) $(id).hidden = s !== state;
        $('hud').hidden = !['play', 'pause'].includes(state);
        $('cine').hidden = !['cine', 'outro'].includes(state);
        this.input.enabled = state === 'play';
        if (state !== 'play') this.input.clear();
        const focus = { menu: 'startButton', pause: 'resumeButton', done: 'nextButton', fail: 'retryButton' }[state];
        if (focus) $(focus).focus({ preventScroll: true });
        else document.activeElement?.blur?.();
    }

    async menu(first = false) {
        if (this.busy) return;
        if (!first) {
            this.busy = true;
            await this.fade(true);
            await this.buildWorld('saopaulo');
            this.busy = false;
        }
        this.free = false;
        this.hud.mute();
        this.select(this.chapter);
        this.setHour(17.55);
        const { city, flight } = this;
        // de costas para o poente: o céu mais bonito fica atrás dela
        flight.reset({ x: -1.5 * city.px, y: 168, z: 0 }, Math.atan2(-this.sunDir.x, -this.sunDir.z) - 0.25);
        this.boreal.root.position.copy(flight.p);
        this.boreal.reset(flight.p);
        this.audio.setScore('menu');
        this.audio.intensity = 0.3;
        this.ui('menu');
        this.fade(false);
    }

    fade(on) {
        $('curtain').toggleAttribute('data-on', on);
        return new Promise((r) => setTimeout(r, on ? 380 : 0));
    }

    async play(i, free = false) {
        if (this.busy) return;
        this.busy = true;
        this.chapter = i;
        this.free = free && !!CHAPTERS[i].city;
        this.save.last = i;
        this.store();
        const ch = this.data = CHAPTERS[i];
        $('curtainText').textContent = ch.place;
        await this.fade(true);
        await paint();
        try {
            await this.buildWorld(ch.city);
        } catch (e) {
            // sem os mapas da órbita (rede), volta ao menu em vez de travar no preto
            console.error(e);
            this.busy = false;
            this.worldName = undefined;
            $('curtainText').textContent = 'A conexão falhou. Voltando ao menu.';
            return this.menu();
        }
        this.hud.mute();
        this.audio.setScore(ch.id);
        this.audio.intensity = 0.25;
        this.mission = new MISSIONS[this.free ? 'free' : ch.mission](this);
        this.stats = { time: 0, falls: 0 };
        this.mission.start();
        const held = this.hud.queue.splice(0);
        this.flight.aim();
        this.boreal.root.position.copy(this.flight.p);
        this.boreal.reset(this.flight.p);
        this.chase.snap(this.flight);
        this.boreal.portrait.intensity = 0;
        await this.stage.warmup();
        this.busy = false;
        this.fade(false);
        if (this.free) {
            this.ui('play');
            this.say([['Dora', 'Sem missão, sem relógio. O céu é seu.']]);
            return;
        }
        this.pending = held;
        this.cineT = 0;
        this.say(ch.intro);
        $('cardKicker').textContent = [`Capítulo ${i + 1}`, ch.place, ch.hour].filter(Boolean).join(' · ');
        $('cardTitle').textContent = ch.name;
        $('titleCard').hidden = false;
        this.ui('cine');
    }

    skip() {
        this.hud.mute();
        if (this.state === 'cine') this.begin();
        else if (this.state === 'outro') this.finish();
    }

    begin() {
        $('titleCard').hidden = true;
        this.chase.snap(this.flight);
        this.ui('play');
        this.say(this.pending || []);
        this.pending = null;
    }

    pause(on) {
        if (on && ['play', 'cine'].includes(this.state)) {
            this.resumeTo = this.state;
            const n = this.save.stars[this.data.id] || 0;
            $('pauseStats').textContent = this.free ? `${this.data.place} · voo livre` : `${this.data.place} · ${this.data.name} · melhor: ${n} de 3 estrelas`;
            this.ui('pause');
        } else if (!on && this.state === 'pause') this.ui(this.resumeTo);
    }

    win() {
        if (this.state !== 'play') return;
        this.audio.play('win');
        this.audio.intensity = 0.55;
        this.curtains.level = this.city ? 1.5 : 0;
        this.combat.clear();
        this.hud.mute();
        this.say(this.data.outro);
        this.cineT = 0;
        const id = this.data.id;
        // Aru aparece no fecho dos capítulos em que ainda foge, e fica ao lado dela quando confia
        this.actor = this.mission.aru || (id === 'saopaulo' ? (this.extra = new Aru(this.scene, this.sparks, 1.4)) : null);
        if (this.actor) {
            this.actor.root.scale.setScalar(id === 'orbita' ? 2 : 1.3);
            _a.copy(this.flight.fwd).setY(0).normalize();
            this.actor.position.copy(this.flight.p).addScaledVector(_a, 5.4).setY(this.flight.p.y + 0.6);
        }
        this.ui('outro');
    }

    finish() {
        const { stats, data } = this;
        const id = data.id;
        const quick = stats.time <= PAR[id], clean = stats.falls === 0;
        const n = 1 + quick + clean;
        this.save.stars[id] = Math.max(this.save.stars[id] || 0, n);
        this.store();
        $('doneTitle').textContent = data.win;
        $('doneStars').textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
        $('doneStars').setAttribute('aria-label', `${n} de 3 estrelas`);
        const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        $('doneText').textContent = `Tempo ${mm(stats.time)}, referência ${mm(PAR[id])}. ${clean ? 'Nenhuma queda.' : stats.falls === 1 ? '1 queda.' : `${stats.falls} quedas.`}`;
        const last = this.chapter === CHAPTERS.length - 1;
        $('nextLabel').textContent = last ? 'Recomeçar a história' : `Seguir para ${CHAPTERS[this.chapter + 1].place}`;
        this.ui('done');
    }

    fail(title, tip) {
        if (this.state !== 'play') return;
        $('failTitle').textContent = title;
        $('failText').textContent = tip;
        this.hud.mute();
        this.audio.intensity = 0.15;
        this.ui('fail');
    }

    respawn() {
        const { flight } = this;
        const [p, yaw] = this.mission.spawn;
        this.stats.falls++;
        this.sparks.burst(flight.p, 90, 26, new THREE.Color(0.3, 1, 0.8), { size: 1.2, life: 1.4 });
        flight.reset(p, yaw);
        this.boreal.root.position.copy(flight.p);
        this.boreal.reset(flight.p);
        this.chase.snap(flight);
        this.combat.clear();
        this.hud.flash();
        this.say([['Dora', 'Respira. Te trouxe de volta ao último ponto.']]);
    }

    frame(dt) {
        if (this.busy) return;
        this.t += dt;
        const paused = ['pause', 'fail'].includes(this.state);
        const step = paused ? 0 : dt;
        if (this.state === 'menu') this.frameMenu(dt);
        else if (this.state === 'cine') this.frameCine(dt);
        else if (this.state === 'play') this.framePlay(dt);
        else if (this.state === 'outro' || this.state === 'done') this.frameOutro(dt);
        const { flight, boreal, stage } = this;
        if (step) {
            boreal.root.position.copy(flight.p);
            const f = this.state === 'play' ? this.input : null;
            boreal.update(step, this.t, {
                velocity: flight.v, speed: flight.v.length(), forward: flight.fwd, yaw: flight.yaw, pitch: flight.pitch,
                roll: flight.roll, turbo: flight.turbo, field: flight.fieldOn ? 1 : 0, armed: !!f?.pulse
            });
            if (this.state === 'play') this.mission.update(step);
            if (this.hourTarget !== this.hour && this.city) {
                const h = this.hour + clamp(this.hourTarget - this.hour, -0.05 * step, 0.05 * step), to = this.hourTarget;
                this.setHour(Math.abs(to - h) < 1e-3 ? to : h);
                this.hourTarget = to;
            }
            this.city?.update(step, this.t);
            this.space?.update(step, this.camera.position);
            this.sparks.update(step, stage.renderer.domElement.height, this.camera.fov);
            this.shocks.update(step);
            this.curtains.update(step, this.camera.position);
            if (['play', 'cine', 'outro'].includes(this.state)) this.hud.lines(step, () => this.audio.play('radio'));
        }
        this.speedLines.update(step, this.camera, this.state === 'play' ? flight.turbo : 0);
        stage.focus = flight.p;
        if (this.state === 'play') this.hud.update(dt, this);
        this.audio.update(dt, { speed: paused ? 0 : flight.v.length(), boost: paused ? 0 : flight.turbo, field: !paused && flight.fieldOn ? 1 : 0 });
    }

    framePlay(dt) {
        const { flight, input } = this;
        this.stats.time += dt;
        input.sample(dt);
        flight.update(dt, input, this.world);
        if (flight.started) {
            this.audio.play('boost');
            this.shocks.fire(flight.p, new THREE.Color(0.3, 0.9, 1), 16, 0.5);
        }
        if (flight.crash > 30) {
            this.audio.play('hit', 0.6);
            this.sparks.burst(flight.p, 16, 14, new THREE.Color(0.5, 1, 0.85), { life: 0.5, size: 0.5 });
        }
        this.combat.update(dt, input);
        if (flight.health <= 0) this.respawn();
        this.chase.update(dt, flight, this.city);
    }

    /** Ela paira; a câmera respira de um lado ao outro, com espaço livre para o texto. */
    frameMenu(dt) {
        const { flight, camera } = this;
        flight.v.set(0, 0, 0);
        flight.roll = 0;
        const wide = camera.aspect > 1;
        const a = flight.yaw + 0.42 + Math.sin(this.t * 0.12) * 0.24;
        const d = wide ? 3.7 : 5.2;
        camera.position.set(flight.p.x + Math.sin(a) * d, flight.p.y + 0.15 + Math.sin(this.t * 0.2) * 0.2, flight.p.z + Math.cos(a) * d);
        // desloca o alvo para o lado do texto
        _a.set(Math.cos(a), 0, -Math.sin(a));
        _b.copy(flight.p).addScaledVector(_a, wide ? -1.15 : 0);
        _b.y += wide ? 0.05 : -1.15;
        camera.up.set(0, 1, 0);
        camera.lookAt(_b);
        this.setFov(46);
        this.boreal.portrait.position.copy(camera.position).addScaledVector(_a, 1.6);
        this.boreal.portrait.position.y += 1.3;
        this.boreal.portrait.intensity = 9;
    }

    setFov(v) {
        if (this.camera.fov === v) return;
        this.camera.fov = v;
        this.camera.updateProjectionMatrix();
    }

    /** Plano de abertura: desce do alto até encaixar na câmera de jogo. */
    frameCine(dt) {
        this.cineT += dt;
        const { flight, camera, chase } = this;
        const T = 7.5;
        const k = clamp(this.cineT / T, 0, 1), e = k * k * (3 - 2 * k);
        flight.speed = damp(flight.speed, 0, 2, dt);
        flight.v.set(0, 0, 0);
        chase.dir.copy(flight.fwd);
        _a.copy(chase.place(flight, 0));
        const side = _c.set(flight.fwd.z, 0, -flight.fwd.x);
        const far = this.city ? 1 : 0.6;
        _b.copy(flight.p).addScaledVector(flight.fwd, -250 * far).addScaledVector(side, 190 * far);
        _b.y += 130 * far;
        camera.position.lerpVectors(_b, _a, 1 - Math.pow(1 - e, 2.4));
        _b.copy(flight.p).addScaledVector(flight.fwd, lerp(180, 16, e));
        _b.y += 0.9;
        camera.up.set(0, 1, 0);
        camera.lookAt(_b);
        this.setFov(lerp(42, 62, e));
        chase.fov = camera.fov;
        if (this.cineT > 4.6) $('titleCard').hidden = true;
        if (k >= 1 && !this.hud.queue.length && this.hud.lineT <= 0) this.begin();
    }

    /** Fecho: órbita lenta em torno dela. Aru recua, foge ou segue para o Sol. */
    frameOutro(dt) {
        this.cineT += dt;
        const { flight, camera, actor, data } = this;
        const t = this.cineT;
        flight.speed = damp(flight.speed, 0, 2.5, dt);
        flight.pitch = damp(flight.pitch, 0, 3, dt);
        flight.roll = damp(flight.roll, 0, 3, dt);
        flight.turbo = damp(flight.turbo, 0, 4, dt);
        flight.fieldOn = false;
        flight.aim();
        flight.v.copy(flight.fwd).multiplyScalar(flight.speed);
        flight.p.addScaledVector(flight.v, dt);
        this.city?.resolve(flight.p, 2, _a);
        if (actor) {
            _a.copy(flight.fwd).setY(0).normalize();
            const leave = data.id === 'paris' ? 0 : Math.max(0, t - (data.id === 'orbita' ? 5 : 3.4));
            _b.copy(flight.p).addScaledVector(_a, 4.6 + flight.speed * 0.2);
            _b.y += 0.5 + Math.sin(t * 1.6) * 0.15;
            if (leave) {
                if (data.id === 'orbita') _b.addScaledVector(this.sunDir, leave * leave * 16);
                else _b.add(_c.set(leave * leave * 10, leave * leave * 9, leave * leave * -13));
            }
            actor.position.lerp(_b, 1 - Math.exp(-(leave ? 9 : 4) * dt));
            actor.face(leave ? _c.subVectors(actor.position, flight.p) : _c.subVectors(flight.p, actor.position));
            actor.root.visible = actor.position.distanceTo(flight.p) < 2400;
            actor.update(dt, this.t, { fly: leave ? 1 : 0, mode: leave ? 'fall' : 'idle', heat: 0.85 });
        }
        const a = flight.yaw + 2.2 - t * 0.12;
        const d = 7.5 + Math.min(5, t * 0.35);
        _b.set(flight.p.x + Math.sin(a) * d, flight.p.y + 1.1, flight.p.z + Math.cos(a) * d);
        camera.position.lerp(_b, t < 0.1 ? 0.2 : 1 - Math.exp(-2.2 * dt));
        _c.copy(flight.p).addScaledVector(flight.fwd, 1.6);
        _c.y += this.state === 'done' && camera.aspect < 1 ? -2.4 : 0.5;
        camera.up.set(0, 1, 0);
        camera.lookAt(_c);
        this.boreal.portrait.position.copy(camera.position).setY(camera.position.y + 2);
        this.boreal.portrait.intensity = 12;
        this.setFov(damp(camera.fov, 52, 2, dt));
        if (this.state === 'outro' && t > 8 && !this.hud.queue.length && this.hud.lineT <= 0) this.finish();
    }
}

new Game();
