/**
 * Neon Rider: laço principal, câmeras e telas.
 *
 * As regras da corrida estão em run.js, a física em physics.js e o desenho em view.js.
 * Aqui o tempo real vira passos fixos de 1/120 s: cada quadro acumula dt, executa os passos
 * inteiros e desenha a pose interpolada pela sobra (alpha = sobra / passo). Quadro maior que
 * 1/20 s é cortado, então aba travada não vira teletransporte.
 */

import { sharpRatio, ratioFloor } from '../../shared/gfx/resolution.js';
import { DIFFICULTY, QUALITY, STATIONS, loadSettings, saveSettings } from './config.js?v=30';
import { GameAudio } from './audio.js?v=30';
import { Hud } from './hud.js?v=30';
import { Input } from './input.js?v=30';
import { Run } from './run.js?v=30';
import { clamp, detectMobile, detectSoftwareGL } from './utils.js?v=30';
import { View } from './view.js?v=30';

const H = 1 / 120;
const MAX_FRAME = 1 / 20;
/** Aceleração lateral que a placa de curva considera segura (m/s²): 85 % do limite do pneu. */
const SAFE_LATERAL = 11.4;

/**
 * Câmeras, no referencial da pista: back/up em metros atrás e acima da moto, ahead = distância do
 * ponto mirado, hold = quanto a câmera acompanha a troca de faixa, roll = fração da inclinação.
 */
const CAMERAS = [
    { name: 'perseguição', back: 5.1, up: 2.05, side: 0, ahead: 13, aim: 1.0, hold: 0.86, roll: 0.13, follow: 8, fov: 58 },
    { name: 'capacete', back: -0.1, up: 1.47, side: 0, ahead: 16, aim: 0.3, hold: 1, roll: 0.62, follow: 60, fov: 68 },
    { name: 'cinema', back: 3.5, up: 0.72, side: 1.75, ahead: 9, aim: 1.05, hold: 0.9, roll: 0.05, follow: 5, fov: 52 }
];

/** Travellings do menu: posição relativa à moto (lado, altura, à frente) do começo ao fim, em segundos. */
const SHOTS = [
    { time: 8, from: [2.7, 0.75, 4.6], to: [1.7, 1.15, 3.4], fov: 44 },
    { time: 7, from: [-1.5, 1.15, -4.6], to: [1.6, 0.8, -3.9], fov: 50 },
    { time: 7, from: [-3.3, 0.6, 1.5], to: [-2.9, 0.95, -1.4], fov: 46 },
    { time: 8, from: [2.4, 4.6, -9.5], to: [-1.2, 3.1, -7.0], fov: 52 }
];

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const smooth = t => t * t * (3 - 2 * t);
const within = (promise, ms) => Promise.race([promise, new Promise(done => setTimeout(done, ms))]);

class Game {
    constructor() {
        this.settings = loadSettings();
        this.hud = new Hud();
        this.audio = new GameAudio();
        this.input = new Input();
        this.input.autoThrottle = this.settings.autoThrottle;
        this.audio.enabled = !this.settings.muted;
        this.audio.volume = this.settings.volume / 100;
        this.cameraMode = this.settings.camera;
        this.station = 0;
        this.acc = 0;
        this.time = 0;
        this.fx = { time: 0, speed: 0, shock: 0, vhs: 0, trail: 0, fade: 1 };
        this.cam = { x: 0, lean: 0, pull: 0, shake: 0, shot: 0, shotTime: 0 };
        this.spot = {};
        this.goal = {};
        this.idle = { steer: 0, throttle: 0, brake: 0, nitro: false };
        this.state = 'boot';
    }

    /** `?q=low|medium|high` força o preset nesta visita (teste e captura de imagem). */
    preset() {
        const forced = QUALITY[new URLSearchParams(location.search).get('q')];
        if (forced) return forced;
        if (detectSoftwareGL()) return QUALITY.low;
        return QUALITY[this.settings.quality] || (detectMobile() ? QUALITY.medium : QUALITY.high);
    }

    async init() {
        const { hud } = this;
        try {
            await within(Promise.all(['Audiowide', 'Outfit', 'Titan One', '"Press Start 2P"'].map(f => document.fonts.load(`40px ${f}`))), 3000);
            hud.loading(0.12, 'Abrindo a garagem…');
            this.quality = this.preset();
            this.view = new View(document.getElementById('scene'), this.quality);
            this.renderer = this.view.renderer;
            await this.view.load(f => hud.loading(0.12 + f * 0.4));
            hud.loading(0.6, 'Acendendo os letreiros…');
            await new Promise(done => setTimeout(done, 30));
            this.view.build();
            this.run = new Run();
            this.scale = 1;
            this.resize();
            hud.loading(0.75, 'Molhando o asfalto…');
            this.bind();
            this.menu();
            this.renderer.setRenderTarget(this.view.post.scene);
            await within(this.renderer.compileAsync(this.view.scene, this.view.camera), 12000);
            this.draw(0);
            hud.loading(1);
        } catch (error) {
            console.error(error);
            hud.error(this.renderer ? 'A cidade não carregou. Recarregue a página para tentar de novo.' : '');
            return;
        }
        setTimeout(() => { hud.el.loadingOverlay.hidden = true; }, 200);
        this.lastFrame = performance.now();
        const loop = now => this.frame(now);
        if (window.LabRuntime) {
            LabRuntime.bindThreeLoop(this.renderer, loop);
            LabRuntime.debounceResize(() => this.resize(true));
        } else {
            this.renderer.setAnimationLoop(loop);
            window.addEventListener('resize', () => this.resize(true));
        }
    }

    // ---------- telas ----------

    enter(state) {
        this.state = state;
        this.hud.state = state;
        this.input.clear();
        this.releaseTouch?.();
        this.acc = 0;
    }

    menu() {
        this.enter('menu');
        this.hud.show('menu');
        this.hud.count(null);
        this.audio.idle();
        this.setStation(0);
        this.prepare(true);
    }

    prepare(attract) {
        this.run.start(DIFFICULTY[this.settings.difficulty], attract);
        this.view.setCourse(this.run.course);
        this.hud.begin(this.run.course);
        Object.assign(this.cam, { x: this.run.bike.x, lean: 0, pull: 0, shake: 0, shot: 0, shotTime: 0 });
        Object.assign(this.fx, { shock: 0, vhs: 0, fade: 0 });
    }

    start() {
        this.audio.resume();
        this.enter('playing');
        this.setStation(0);
        this.prepare(false);
        this.hud.show(null);
        this.hud.touch(this.isTouch);
        this.hud.count(3);
        this.audio.play('conta');
        this.lastFrame = performance.now();
        // O botão some: sem foco nele, Espaço vira nitro em vez de clicar de novo.
        document.activeElement?.blur?.();
    }

    pause() {
        if (this.state !== 'playing') return;
        this.enter('paused');
        this.audio.idle();
        this.hud.pause(this.run);
        this.hud.show('pausa');
        document.getElementById('resumeButton').focus({ preventScroll: true });
    }

    resume() {
        if (this.state !== 'paused') return;
        this.enter('playing');
        this.audio.resume();
        this.hud.show(null);
        this.lastFrame = performance.now();
        document.activeElement?.blur?.();
    }

    result() {
        const { run, settings } = this, id = run.diff.id;
        const old = settings.records[id] || {}, won = run.result === 'chegada';
        const record = won ? !old.time || run.time < old.time : !old.time && old.dist > 0 && run.distance > old.dist;
        settings.records[id] = {
            time: won && record ? run.time : old.time || null,
            dist: Math.max(old.dist || 0, run.distance),
            score: Math.max(old.score || 0, Math.floor(run.score))
        };
        saveSettings(settings);
        this.enter('result');
        this.audio.idle();
        this.hud.result(run, run.diff, record);
        this.hud.record(run.diff, settings.records[id]);
        this.hud.show('resultado');
        document.getElementById('retryButton').focus({ preventScroll: true });
    }

    // ---------- entradas ----------

    bind() {
        const { hud, input, settings } = this;
        hud.difficulties(settings.difficulty, id => {
            settings.difficulty = id;
            saveSettings(settings);
            hud.record(DIFFICULTY[id], settings.records[id]);
            if (this.state === 'menu') this.prepare(true);
        });
        hud.record(DIFFICULTY[settings.difficulty], settings.records[settings.difficulty]);
        hud.settings(settings, (key, value) => {
            settings[key] = value;
            saveSettings(settings);
            if (key === 'volume') this.audio.setVolume(value / 100);
            if (key === 'autoThrottle') input.autoThrottle = value;
            if (key === 'quality' && this.preset() !== this.quality) location.reload();
        });
        hud.muted(settings.muted);

        const click = (id, fn) => document.getElementById(id).addEventListener('click', fn);
        for (const id of ['startButton', 'restartButton', 'retryButton']) click(id, () => this.start());
        for (const id of ['pauseMenuButton', 'resultMenuButton']) click(id, () => this.menu());
        click('resumeButton', () => this.resume());
        click('pauseButton', () => this.pause());
        click('cameraButton', () => this.nextCamera());
        click('soundButton', () => this.toggleMute());

        input.on('pause', () => (this.state === 'paused' ? this.resume() : this.pause()));
        input.on('mute', () => this.toggleMute());
        input.on('camera', () => this.nextCamera());
        input.on('radio', () => {
            if (this.state !== 'playing') return;
            this.setStation(this.station + 1);
            this.announceRadio();
        });
        input.on('confirm', () => {
            if (this.state === 'menu' || this.state === 'result') this.start();
            else if (this.state === 'paused') this.resume();
        });

        this.isTouch = detectMobile() || matchMedia('(hover: none) and (pointer: coarse)').matches;
        // Notebook com tela de toque: os controles aparecem no primeiro dedo.
        window.addEventListener('pointerdown', e => {
            if (e.pointerType !== 'touch' || this.isTouch) return;
            this.isTouch = true;
            hud.touch(true);
        }, { passive: true });
        this.bindTouch();

        const away = () => {
            input.clear();
            this.releaseTouch();
            this.pause();
            this.audio.idle();
        };
        window.addEventListener('blur', away);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) away();
            else this.lastFrame = performance.now();
        });
        this.view.renderer.domElement.addEventListener('webglcontextlost', e => {
            e.preventDefault();
            hud.error('A placa de vídeo reiniciou. Recarregue a página para continuar.');
            this.renderer.setAnimationLoop(null);
        });
    }

    /** A posição do dedo na faixa vira o guidão, de −1 a 1, com zona morta de 8 % no centro. */
    bindTouch() {
        const { input } = this;
        const zone = document.getElementById('steerZone'), knob = document.getElementById('steerKnob');
        let finger = null, rect = null;
        const read = e => {
            let x = clamp(((e.clientX - rect.left) / rect.width * 2 - 1) * 1.3, -1, 1);
            if (Math.abs(x) < 0.08) x = 0;
            input.setTouchSteer(x);
            knob.style.transform = `translateX(${(x * (rect.width / 2 - 40)).toFixed(1)}px)`;
        };
        const release = e => {
            if (e && e.pointerId !== finger) return;
            finger = null;
            input.setTouchSteer(0);
            knob.style.transform = '';
            zone.classList.remove('is-active');
        };
        zone.addEventListener('pointerdown', e => {
            if (finger !== null) return;
            finger = e.pointerId;
            rect = zone.getBoundingClientRect();
            try { zone.setPointerCapture(finger); } catch { /* o dedo já saiu */ }
            zone.classList.add('is-active');
            input.touchActive = true;
            read(e);
            e.preventDefault();
        });
        zone.addEventListener('pointermove', e => { if (e.pointerId === finger) read(e); });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(type, release);
        const hold = (id, set) => {
            const pad = document.getElementById(id);
            return LabControls.hold(pad, down => {
                pad.classList.toggle('is-held', down);
                if (down) input.touchActive = true;
                set(down);
            }, () => this.state === 'playing');
        };
        const boost = hold('touchBoost', v => input.setTouchBoost(v));
        const brake = hold('touchBrake', v => input.setTouchBrake(v));
        this.releaseTouch = () => { release(); boost(); brake(); };
    }

    toggleMute() {
        const { settings, audio } = this;
        settings.muted = !settings.muted;
        saveSettings(settings);
        audio.setEnabled(!settings.muted);
        this.hud.muted(settings.muted);
        if (!settings.muted && this.state !== 'menu') audio.resume();
    }

    nextCamera() {
        if (this.state !== 'playing') return;
        this.cameraMode = (this.cameraMode + 1) % CAMERAS.length;
        this.settings.camera = this.cameraMode;
        saveSettings(this.settings);
        this.hud.message(`Câmera: ${CAMERAS[this.cameraMode].name}`, 900);
    }

    setStation(i) {
        this.station = i % STATIONS.length;
        this.audio.setStation(this.station);
    }

    announceRadio() {
        const { name, tagline } = STATIONS[this.station];
        this.audio.play('radio');
        this.hud.message(`${name}: ${tagline}`, 1200);
    }

    // ---------- quadro ----------

    /**
     * Resolução: limite de pixels por preset e uma escala que cede quando o quadro passa de 21 ms.
     * Só volta a subir depois de 10 s folgados, e no máximo duas vezes.
     */
    resize(redraw = false) {
        const w = window.innerWidth, h = window.innerHeight;
        const budget = { low: 0.95e6, medium: 1.9e6, high: 3.7e6 }[this.quality.id];
        const ratio = Math.max(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio, Math.sqrt(budget / (w * h))), sharpRatio(w, h, 1.1e6));
        this.view.resize(w, h, Math.max(ratio * this.scale, ratioFloor(w, h, ratio)));
        if (redraw && this.state === 'paused') this.draw(0);
    }

    pace(dt) {
        const p = this.meter ||= { sum: 0, n: 0, good: 0, raises: 0 };
        p.sum += dt;
        if (++p.n < 45) return;
        const mean = p.sum / p.n;
        p.sum = p.n = 0;
        if (mean > 0.021 && this.scale > 0.5) {
            this.scale = Math.max(0.5, this.scale * 0.85);
            p.good = 0;
            this.resize();
        } else if (mean < 0.0175 && this.scale < 1 && p.raises < 2) {
            p.good += 45 * mean;
            if (p.good < 10) return;
            this.scale = Math.min(1, this.scale / 0.85);
            p.good = 0;
            p.raises++;
            this.resize();
        }
    }

    frame(now) {
        const real = Math.max(0, (now - this.lastFrame) / 1000);
        this.lastFrame = now;
        const c = this.input.sample(Math.min(real, MAX_FRAME));
        if (this.state === 'paused') return;
        if (real > 0 && real < 0.2) this.pace(real);
        this.advance(Math.min(real, MAX_FRAME), this.state === 'playing' ? c : this.idle);
    }

    advance(dt, c) {
        const { run, audio, fx } = this;
        this.controls = c;
        this.acc += dt;
        while (this.acc >= H) {
            this.acc -= H;
            run.step(H, c);
            if (run.events.length) this.listen();
            if (this.state === 'paused') return;
        }
        this.time += dt;
        if (this.state === 'ending' && this.time > this.endAt) this.result();

        const { bike } = run, pace = bike.v / 85;
        const quiet = calm.matches ? 0.25 : 1;
        fx.time = this.time;
        fx.fade = Math.min(1, fx.fade + dt * 3);
        fx.shock = Math.max(0, fx.shock - dt * 2.6);
        fx.vhs = run.phase === 'rebobina' ? quiet : Math.max(0, fx.vhs - dt * 2.4);
        fx.speed = this.state === 'menu' ? 0 : quiet * clamp((pace - 0.3) * 0.75 + (bike.nitroOn ? 0.45 : 0), 0, 1);
        fx.trail = run.phase === 'rebobina' ? 0 : clamp((bike.v - 26) / 30, 0, 1) * 0.7 + (bike.nitroOn ? 0.6 : 0);
        this.sparks(dt);
        this.draw(dt);

        if (this.state === 'menu') return;
        const playing = this.state === 'playing' || this.state === 'ending';
        if (playing) this.hud.update(run, STATIONS[this.station], this.bend());
        audio.setTunnel(this.view.tunnel);
        const e = this.engine ||= {};
        e.rpm = bike.rpm;
        e.redline = bike.bike.redline;
        e.throttle = run.phase === 'largada' || run.phase === 'pista' ? c.throttle : 0;
        e.speed = bike.v;
        e.nitro = bike.nitroOn;
        e.shifted = this.shifted ? 1 : 0;
        e.mute = !playing || run.phase === 'queda' || run.phase === 'rebobina' || run.result === 'fitas';
        this.shifted = false;
        audio.update(e);

        const left = Math.ceil(run.clock);
        if (run.phase === 'pista' && left <= 10 && left !== this.beeped && left > 0) audio.play('alerta');
        this.beeped = left;
        if (bike.nitroOn && !this.wasNitro) audio.play('nitro');
        this.wasNitro = bike.nitroOn;
    }

    /** Placa de curva: aparece quando o limite do trecho à frente fica abaixo da velocidade atual. */
    bend() {
        const { run } = this;
        if (run.phase !== 'pista' || run.bike.v < 20) return null;
        const w = run.course.warning(run.bike.s, 40 + run.bike.v * 1.7, SAFE_LATERAL);
        if (w.speed > run.bike.v * 1.04) return null;
        w.hot = w.speed < run.bike.v * 0.93;
        return w;
    }

    listen() {
        const { run, hud, audio, fx, cam } = this;
        for (const { type, data } of run.events.splice(0)) {
            if (this.state === 'menu') continue;
            switch (type) {
                case 'conta': hud.count(data); audio.play('conta'); break;
                case 'vai': hud.count(0); audio.play('vai'); break;
                case 'marcha': this.shifted = true; break;
                case 'triz':
                    hud.message(`Por um triz${data.chain > 1 ? ` ×${Math.min(data.chain, 5)}` : ''}  +${data.points}`, 850, 'bom');
                    audio.play('triz', data.chain);
                    break;
                case 'fita':
                    this.setStation(this.station + 1);
                    audio.play('fita');
                    hud.message(`Fita! ${STATIONS[this.station].name} no ar`, 1300, 'bom');
                    fx.vhs = Math.max(fx.vhs, 0.2);
                    break;
                case 'setor':
                    hud.message(`${data.name}: mais ${Math.round(data.bonus)} s`, 2200, 'bom');
                    audio.play('setor');
                    break;
                case 'raspao':
                    audio.play('raspao');
                    cam.shake = Math.max(cam.shake, 0.5);
                    fx.shock = Math.max(fx.shock, 0.3);
                    this.burst(22, -data, 0.7);
                    break;
                case 'guia': audio.play('guia'); this.burst(4, data, 0.2); break;
                case 'batida':
                    audio.play('batida');
                    cam.shake = 1;
                    fx.shock = 1;
                    this.burst(60, -data.side, 0.6);
                    if (this.settings.shake) navigator.vibrate?.(120);
                    break;
                case 'rebobina':
                    audio.play('rebobina');
                    hud.message('Rebobinando', 1000);
                    fx.shock = 0;
                    this.view.sparks.clear();
                    this.view.trail.reset();
                    break;
                case 'volta': hud.message(run.tapes ? `${run.tapes === 1 ? 'Resta 1 fita' : `Restam ${run.tapes} fitas`}` : 'Última chance', 1100, run.tapes ? '' : 'ruim'); break;
                case 'fim':
                    this.enter('ending');
                    this.endAt = this.time + (data === 'chegada' ? 2.4 : 1.7);
                    audio.play(data === 'chegada' ? 'chegada' : 'fim');
                    hud.message({ chegada: 'Chegada', tempo: 'O tempo acabou', fitas: 'Fim da fita' }[data], 2400, data === 'chegada' ? 'bom' : 'ruim');
            }
        }
    }

    /** Faíscas do lado `side` da moto, com a velocidade dela. */
    burst(n, side, height) {
        const { bike, course } = this.run, at = course.point(bike.s, bike.x + side * 0.35, this.spot);
        this.view.sparks.burst(n, at.x, height, at.z, Math.sin(at.a) * bike.v * 0.8, -Math.cos(at.a) * bike.v * 0.8, 3.2);
    }

    sparks(dt) {
        const { run } = this;
        if (run.down < 0.5 || run.bike.v < 3 || run.phase === 'rebobina') return;
        this.debt = (this.debt || 0) + dt * 130;
        const n = Math.floor(this.debt);
        this.debt -= n;
        this.burst(n, run.side * 0.8, 0.08);
    }

    // ---------- câmera ----------

    draw(dt) {
        const pose = this.run.sample(this.acc / H, this.controls || this.idle);
        if (this.state === 'menu' || this.state === 'result' || this.state === 'boot') this.tour(pose, dt);
        else this.chase(pose, dt);
        const { rider } = this.view, inside = this.state !== 'menu' && this.state !== 'result' && this.cameraMode === 1 && pose.down < 0.05;
        rider.head.visible = !inside;
        const { ghost, phase } = this.run;
        rider.uniforms.uGhost.value = phase !== 'rebobina' && ghost > 0 && Math.sin(ghost * 24) > 0 ? 0.3 : 0;
        this.view.draw({ pose, traffic: this.run.traffic, alpha: this.acc / H, dt, fx: this.fx });
    }

    /** Campo de visão vertical que garante 46° na horizontal: em retrato a pista não some. */
    lens(fov) {
        const { camera } = this.view;
        const need = 2 * Math.atan(Math.tan(23 * Math.PI / 180) / camera.aspect) * 180 / Math.PI;
        camera.fov = Math.min(84, Math.max(fov, need));
        camera.updateProjectionMatrix();
    }

    chase(pose, dt) {
        const { cam, view, run, spot, goal } = this, { camera } = view, { course } = run;
        // Caiu na câmera do capacete: a cena é mostrada de fora.
        const c = CAMERAS[this.cameraMode === 1 && (pose.down > 0.05 || run.phase === 'rebobina') ? 0 : this.cameraMode];
        const ease = rate => (dt ? 1 - Math.exp(-dt * rate) : 1);
        cam.x += (pose.x - cam.x) * ease(c.follow);
        cam.lean += (pose.lean - cam.lean) * ease(9);
        const pace = clamp(pose.v / 85, 0, 1);
        cam.pull += ((pose.nitro ? 1 : 0) - pose.brake * 0.55 + pace * 0.5 - cam.pull) * ease(3.2);
        const inside = c === CAMERAS[1];
        const back = c.back + (inside ? 0 : cam.pull * 0.85 + pose.down * 1.6);
        // No capacete a câmera deita junto: sai do eixo por sen(φ) · altura e desce por cos(φ).
        const x = inside ? pose.x + Math.sin(cam.lean) * c.up : clamp(cam.x * c.hold + c.side, -6.9, 6.9);
        course.point(pose.s - back, x, spot);
        course.point(pose.s + c.ahead, pose.x * (inside ? 1 : 0.72), goal);
        cam.shake = Math.max(0, cam.shake - dt * 2.2);
        const rattle = this.settings.shake && !calm.matches ? cam.shake * 0.16 + pace * pace * 0.006 + (pose.nitro ? 0.006 : 0) : 0;
        const t = this.time;
        camera.position.set(
            spot.x + Math.sin(t * 61) * rattle,
            c.up * (inside ? Math.cos(cam.lean) : 1) + (inside ? -pose.pitch * 0.12 : pose.down * 0.5 - pace * 0.18) + Math.sin(t * 73 + 1) * rattle,
            spot.z + Math.sin(t * 53 + 2) * rattle
        );
        camera.lookAt(goal.x, c.aim, goal.z);
        camera.rotateZ(-cam.lean * c.roll);
        // Em retrato os pedais cobrem a base: a câmera baixa um pouco e a moto sobe na tela.
        if (camera.aspect < 0.9 && !inside) camera.rotateX(-0.11);
        this.lens(c.fov + (calm.matches ? 0.3 : 1) * (pace * 15 + (pose.nitro ? 5 : 0)));
    }

    /** Menu e resultado: a moto fica no lado livre do texto (direita na paisagem, topo no retrato). */
    tour(pose, dt) {
        const { cam, view, run, spot, goal } = this, { camera } = view;
        let shot = SHOTS[cam.shot];
        cam.shotTime += dt;
        if (cam.shotTime > shot.time) {
            cam.shotTime = 0;
            cam.shot = (cam.shot + 1) % SHOTS.length;
            shot = SHOTS[cam.shot];
            if (this.state === 'menu') this.fx.fade = 0.25;
        }
        const k = smooth(cam.shotTime / shot.time), mix = i => shot.from[i] + (shot.to[i] - shot.from[i]) * k;
        run.course.point(pose.s + mix(2), clamp(pose.x + mix(0), -6.9, 6.9), spot);
        run.course.point(pose.s, pose.x, goal);
        camera.position.set(spot.x, mix(1), spot.z);
        camera.lookAt(goal.x, 0.75, goal.z);
        this.lens(shot.fov);
        if (this.state !== 'menu') return;
        const half = camera.fov * Math.PI / 360;
        if (camera.aspect > 1.1) camera.rotateY(Math.atan(Math.tan(half) * camera.aspect * 0.42));
        else camera.rotateX(-Math.atan(Math.tan(half) * 0.60));
    }
}

window.__neon = new Game();
window.__neon.init();
