/**
 * Trilha e efeitos — Web Audio, temas originais gerados em tempo real.
 */

import { playFootfall } from '../../shared/footsteps.js';
import { clamp } from './utils.js?v=41';

const THEMES = {
    battle: { base: 98, mode: [0, 2, 3, 7, 10], tempo: 0.32, filter: 640, drone: 49 },
    pass: { base: 146, mode: [0, 2, 7, 9, 12], tempo: 1.12, filter: 560, drone: 73 },
    river: { base: 220, mode: [0, 4, 5, 7, 11], tempo: 0.48, filter: 950, drone: 110 },
    shire: { base: 196, mode: [0, 2, 4, 7, 9], tempo: 0.9, filter: 900, drone: 98 },
    forest: { base: 110, mode: [0, 3, 5, 7, 10], tempo: 0.55, filter: 420, drone: 55 },
    vale: { base: 262, mode: [0, 2, 4, 5, 7, 9], tempo: 0.75, filter: 1400, drone: 131 },
    mines: { base: 73, mode: [0, 3, 5, 6, 10], tempo: 0.4, filter: 280, drone: 36.5 },
    summit: { base: 147, mode: [0, 2, 3, 7, 9], tempo: 0.62, filter: 700, drone: 73.5 }
};
const AMBIENCE = new URL('../assets/cinzas.mp3', import.meta.url);
THEMES.mordor = THEMES.battle;

export class GameAudio {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.muted = false;
        this.volume = 0.7;
        this.theme = 'shire';
        this._t = 0;
        this._step = 0;
        this._enabled = false;
    }

    async unlock() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') await this.ctx.resume();
            return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;
        this.master.connect(this.ctx.destination);

        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 900;
        this.filter.connect(this.master);

        this.delay = this.ctx.createDelay();
        this.delay.delayTime.value = 0.28;
        const fb = this.ctx.createGain();
        fb.gain.value = 0.22;
        this.filter.connect(this.delay);
        this.delay.connect(fb);
        fb.connect(this.delay);
        this.delay.connect(this.master);

        this._startDrone();
        this._enabled = true;
        this._syncAmbience();
    }

    /** Aba oculta: o relógio do áudio para, senão o zumbido contínuo segue tocando. */
    suspend() {
        if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }

    setMuted(muted) {
        this.muted = muted;
        if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }

    setVolume(v) {
        this.volume = clamp(v, 0, 1);
        if (!this.muted && this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }

    setTheme(id) {
        this.theme = THEMES[id] ? id : 'shire';
        const t = THEMES[this.theme];
        if (this.filter) this.filter.frequency.setTargetAtTime(t.filter, this.ctx?.currentTime ?? 0, 0.4);
        if (this.droneOsc) {
            this.droneOsc.frequency.setTargetAtTime(t.drone, this.ctx.currentTime, 0.8);
            this.droneOsc2.frequency.setTargetAtTime(t.drone * 1.5, this.ctx.currentTime, 0.8);
        }
        this._syncAmbience();
    }

    /** O leito de vento usa o mesmo volume e a mesma pausa que os efeitos. */
    async _syncAmbience() {
        if (!this.ctx) return;
        if (this.theme !== 'mordor') {
            if (this.ambience) {
                const { source, gain } = this.ambience;
                const now = this.ctx.currentTime;
                gain.gain.setTargetAtTime(0, now, .12);
                source.stop(now + .65);
                this.ambience = null;
            }
            return;
        }
        if (this.ambience) return;
        this.ambienceBuffer ??= fetch(AMBIENCE).then(response => {
            if (!response.ok) return null;
            return response.arrayBuffer().then(data => this.ctx.decodeAudioData(data));
        }).catch(() => null);
        const buffer = await this.ambienceBuffer;
        if (!buffer || this.theme !== 'mordor' || this.ambience) return;
        const source = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        gain.gain.value = 0;
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain).connect(this.master);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        this.ambience = { source, gain };
        gain.gain.setTargetAtTime(.35, this.ctx.currentTime, .28);
        source.start();
    }

    _startDrone() {
        const t = THEMES[this.theme];
        this.droneOsc = this.ctx.createOscillator();
        this.droneOsc.type = 'sine';
        this.droneOsc.frequency.value = t.drone;
        this.droneGain = this.ctx.createGain();
        this.droneGain.gain.value = 0.07;
        this.droneOsc.connect(this.droneGain).connect(this.filter);
        this.droneOsc.start();

        this.droneOsc2 = this.ctx.createOscillator();
        this.droneOsc2.type = 'triangle';
        this.droneOsc2.frequency.value = t.drone * 1.5;
        const g2 = this.ctx.createGain();
        g2.gain.value = 0.03;
        this.droneOsc2.connect(g2).connect(this.filter);
        this.droneOsc2.start();
    }

    update(dt) {
        if (!this._enabled || this.muted) return;
        const theme = THEMES[this.theme];
        this._t += dt;
        this._step += dt;
        const interval = theme.tempo;
        if (this._step >= interval) {
            this._step -= interval;
            if (theme === THEMES.battle) this._drum();
            if (Math.random() > 0.35) this._note(theme);
        }
        if (this.theme === 'mines' && Math.random() < dt * 0.35) this._drum();
    }

    _note(theme) {
        const now = this.ctx.currentTime;
        const deg = theme.mode[(Math.random() * theme.mode.length) | 0];
        const oct = Math.random() > 0.7 ? 2 : 1;
        const freq = theme.base * oct * Math.pow(2, deg / 12);
        const osc = this.ctx.createOscillator();
        osc.type = ['vale', 'river', 'pass'].includes(this.theme) ? 'sine' : this.theme === 'shire' ? 'triangle' : 'sawtooth';
        osc.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(this.theme === 'mines' ? 0.04 : 0.07, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        osc.connect(g).connect(this.filter);
        osc.start(now);
        osc.stop(now + 1.5);
    }

    _drum() {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(90, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.25);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.42);
    }

    footstep(surface, force = 1) {
        if (this._enabled && !this.muted) playFootfall(this.ctx, this.master, surface, force);
    }

    pickup() {
        this._chime([523, 659, 784], 0.12);
    }

    /** Centelha: cada nota seguida sobe um grau da pentatônica, até duas oitavas. */
    spark(n) {
        const k = Math.min(n - 1, 10);
        this._chime([587 * 2 ** ([0, 2, 4, 7, 9][k % 5] / 12 + Math.floor(k / 5))], 0.09);
    }

    chime() {
        this._chime([392, 523, 659], 0.1);
    }

    danger() {
        if (!this._enabled || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(80, now);
        osc.frequency.linearRampToValueAtTime(40, now + 0.8);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.12, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        osc.connect(g).connect(this.filter);
        osc.start(now);
        osc.stop(now + 1);
    }

    // Rajada curta de ruído filtrado. Reaproveita a amostra a cada golpe.
    swish(pitch) {
        if (!this._enabled || this.muted) return;
        const c = this.ctx, now = c.currentTime;
        if (!this.wind) {
            this.wind = c.createBuffer(1, Math.ceil(c.sampleRate * .2), c.sampleRate);
            const data = this.wind.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        const src = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain();
        src.buffer = this.wind;
        band.type = 'bandpass';
        band.frequency.setValueAtTime(2100 * pitch, now);
        band.frequency.exponentialRampToValueAtTime(270 * pitch, now + .17);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(.2, now + .024);
        gain.gain.exponentialRampToValueAtTime(.001, now + .19);
        src.connect(band).connect(gain).connect(this.master);
        src.start(now);
    }

    hit() {
        if (!this._enabled || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = 140;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.1, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.16);
    }

    roar() {
        if (!this._enabled || this.muted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(55, now);
        osc.frequency.linearRampToValueAtTime(28, now + 1.6);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
        osc.connect(g).connect(this.filter);
        osc.start(now);
        osc.stop(now + 1.9);
    }

    _chime(freqs, gain) {
        if (!this._enabled || this.muted) return;
        const now = this.ctx.currentTime;
        freqs.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = f;
            const g = this.ctx.createGain();
            const t = now + i * 0.08;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
            osc.connect(g).connect(this.filter);
            osc.start(t);
            osc.stop(t + 0.55);
        });
    }
}
