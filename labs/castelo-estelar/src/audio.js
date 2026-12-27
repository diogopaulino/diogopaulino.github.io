/**
 * Fanfarra original em Dó maior — brass filtrado, harpa e pad.
 * Não reproduz melodias protegidas; o contorno é uma cadência própria
 * sincronizada com a abertura de 38 s:
 *   0 s pad e harpa lenta (rasante no lago) · 8 s metais (revelação, andamento ×1,3)
 *   13,2 s harpa em escala (voo da fada) · 23 s sinos (a estrela acende) · 24 s+ fogos
 */

export class FanfareAudio {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this.volume = 0.72;
        this._started = false;
        this._played = false;
        this._nodes = [];
    }

    /** Cancela as notas agendadas (replay/pular). */
    stopScheduled() {
        for (const o of this._nodes) {
            try { o.stop(); } catch { /* já parou */ }
        }
        this._nodes.length = 0;
    }

    init() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        this.ctx = ctx;

        this.master = ctx.createGain();
        this.master.gain.value = this.enabled ? this.volume : 0;
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14;
        this.comp.ratio.value = 3.4;
        this.master.connect(this.comp);
        this.comp.connect(ctx.destination);

        this.music = ctx.createGain();
        this.music.gain.value = 0.5;
        this.sfx = ctx.createGain();
        this.sfx.gain.value = 0.7;
        this.music.connect(this.master);
        this.sfx.connect(this.master);

        this._pad();
        this._started = true;
    }

    setVolume(v) {
        this.volume = v;
        if (this.master) this.master.gain.value = this.enabled ? v : 0;
    }

    setEnabled(on) {
        this.enabled = on;
        if (this.master) this.master.gain.value = on ? this.volume : 0;
        if (on) this.init();
    }

    _osc(type, freq, dest, gain = 0.08) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.value = gain;
        o.connect(g);
        g.connect(dest);
        o.start();
        return { o, g };
    }

    _pad() {
        const ctx = this.ctx;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        filter.Q.value = 0.55;
        filter.connect(this.music);
        this._osc('sine', 65.41, filter, 0.09);
        this._osc('sine', 98.00, filter, 0.06);
        this._osc('triangle', 130.81, filter, 0.03);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.07;
        const lfoG = ctx.createGain();
        lfoG.gain.value = 140;
        lfo.connect(lfoG);
        lfoG.connect(filter.frequency);
        lfo.start();
    }

    _brass(freq, when, dur, gain = 0.12) {
        const ctx = this.ctx;
        if (!ctx) return;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = freq;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(420, when);
        f.frequency.exponentialRampToValueAtTime(1800, when + 0.12);
        f.frequency.exponentialRampToValueAtTime(700, when + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(gain, when + 0.05);
        g.gain.exponentialRampToValueAtTime(gain * 0.7, when + dur * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        o.connect(f);
        f.connect(g);
        g.connect(this.music);
        o.start(when);
        o.stop(when + dur + 0.05);
        this._nodes.push(o);
    }

    _harp(freq, when, dur = 1.6, gain = 0.07) {
        const ctx = this.ctx;
        if (!ctx) return;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(gain, when + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        o.connect(g);
        g.connect(this.music);
        o.start(when);
        o.stop(when + dur + 0.02);
        this._nodes.push(o);
    }

    _chime(freq, when, gain = 0.06, track = true) {
        const ctx = this.ctx;
        if (!ctx) return;
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(gain, when + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 1.4);
        o.connect(g);
        g.connect(this.sfx);
        o.start(when);
        o.stop(when + 1.5);
        // só as notas da fanfarra entram na lista de cancelamento (efeitos avulsos não acumulam)
        if (track) this._nodes.push(o);
    }

    playFanfare() {
        this.init();
        if (!this.ctx || !this.enabled) return;
        this._played = true;
        this.stopScheduled();
        const t0 = this.ctx.currentTime + 0.05;
        // harpa lenta sobre o lago
        [261.63, 392.0, 523.25, 659.25, 523.25, 392.0, 329.63, 392.0].forEach((f, i) => this._harp(f, t0 + 0.6 + i * 0.9, 2.4, 0.04));
        // Fanfarra original em C: G–C–E–G, depois E–F–G–C (andamento ×1,3, entra na revelação)
        const t = t0 + 8;
        const K = 1.3;
        const brass = [
            [196.0, 0.0, 0.7, 0.09],
            [261.63, 0.55, 0.7, 0.1],
            [329.63, 1.1, 0.75, 0.1],
            [392.0, 1.7, 1.4, 0.12],
            [329.63, 3.4, 0.45, 0.08],
            [349.23, 3.85, 0.45, 0.08],
            [392.0, 4.3, 0.9, 0.11],
            [523.25, 5.2, 2.2, 0.13],
            [392.0, 8.0, 0.55, 0.09],
            [440.0, 8.55, 0.55, 0.09],
            [493.88, 9.1, 0.7, 0.1],
            [523.25, 9.8, 2.4, 0.14],
            [659.25, 13.2, 1.8, 0.1],
            [783.99, 15.0, 2.6, 0.12],
            [1046.5, 17.4, 3.4, 0.1]
        ];
        for (const [f, at, d, g] of brass) this._brass(f, t + at * K, d * K, g);
        // terça e quinta sob as notas longas (acorde cheio no final)
        for (const [f, at, d] of [[329.63, 9.8, 2.4], [392.0, 15.0, 2.6], [523.25, 17.4, 3.4], [659.25, 17.4, 3.4]]) this._brass(f, t + at * K, d * K, 0.05);

        // escala de harpa acompanhando a fada
        const harp = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
        harp.forEach((f, i) => this._harp(f, t0 + 13.4 + i * 0.86, 1.6, 0.045));
        // a estrela acende
        [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) => {
            this._chime(f, t0 + 23 + i * 0.11, 0.05);
        });
    }

    /** Ruído branco com decaimento quadrático, criado uma vez e reaproveitado. */
    _noise() {
        if (this._noiseBuf) return this._noiseBuf;
        const n = Math.floor(this.ctx.sampleRate * 0.35);
        const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
        this._noiseBuf = buf;
        return buf;
    }

    /** Toca o ruído por um passa-faixa: estampidos, passos, respingos. */
    _burst(when, freq, q, gain, rate = 1, dest = this.sfx) {
        const src = this.ctx.createBufferSource();
        src.buffer = this._noise();
        src.playbackRate.value = rate;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = freq;
        bp.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.value = gain;
        src.connect(bp);
        bp.connect(g);
        g.connect(dest);
        src.start(when);
    }

    /** Estampido de fogo; `delay` (s) = distância / 340 m/s. */
    firework(delay = 0) {
        if (!this.ctx || !this.enabled) return;
        const t = this.ctx.currentTime + delay;
        this._burst(t, 1800, 1, 0.22);
        this._chime(880 + Math.random() * 400, t, 0.04, false);
    }

    /**
     * Passo: ruído curto (encurtado por playbackRate) com timbre por piso —
     * grama abafada (420 Hz), pedra seca (1,6 kHz), água (respingo largo em 2,4 kHz).
     */
    step(surface = 'grass') {
        if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
        const t = this.ctx.currentTime;
        const r = 0.9 + Math.random() * 0.2;
        if (surface === 'stone') this._burst(t, 1600 * r, 2.2, 0.05, 7);
        else if (surface === 'water') this._burst(t, 2400 * r, 0.7, 0.07, 3.2);
        else this._burst(t, 420 * r, 1.1, 0.07, 6);
    }

    /** Estrela recolhida: arpejo ascendente que sobe um grau a cada estrela (n = 1…). */
    pickup(n = 1) {
        if (!this.ctx || !this.enabled) return;
        const t = this.ctx.currentTime + 0.02;
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7];
        const base = scale[Math.min(scale.length - 1, n - 1)];
        [1, 1.25, 1.5, 2].forEach((m, i) => this._chime(base * m, t + i * 0.07, 0.05, false));
        this._harp(base / 2, t, 1.4, 0.05);
    }

    /** Poeira: nota da pentatônica que sobe com a sequência (n = faíscas seguidas). */
    dust(n = 1) {
        if (!this.ctx || !this.enabled || this.ctx.currentTime - (this._dustAt ?? 0) < 0.045) return;
        this._dustAt = this.ctx.currentTime;
        const scale = [0, 2, 4, 7, 9];
        const i = Math.min(17, n - 1);
        this._chime(523.25 * 2 ** ((scale[i % 5] + 12 * Math.floor(i / 5)) / 12), this.ctx.currentTime, 0.028, false);
    }

    /** Tom que desliza de f0 a f1: pulo, impulso e tropeço. */
    _sweep(type, f0, f1, dur, gain) {
        const t = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(this.sfx);
        o.start(t);
        o.stop(t + dur + 0.02);
    }

    /** 'jump' · 'dash' · 'kill' (sombra desfeita) · 'hit' (tropeço) · 'tick' (últimos 10 s). */
    fx(name) {
        if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
        const t = this.ctx.currentTime;
        if (name === 'jump') this._sweep('sine', 330, 620, 0.14, 0.07);
        else if (name === 'dash') {
            this._burst(t, 2600, 0.8, 0.16, 1.6);
            this._sweep('triangle', 240, 760, 0.2, 0.05);
        } else if (name === 'kill') {
            this._burst(t, 900, 0.9, 0.2, 1.4);
            [783.99, 1174.7, 1568].forEach((f, i) => this._chime(f, t + i * 0.05, 0.05, false));
        } else if (name === 'hit') {
            this._burst(t, 180, 0.9, 0.5, 0.9);
            this._sweep('sawtooth', 240, 70, 0.32, 0.08);
        } else if (name === 'tick') this._burst(t, 3200, 6, 0.16, 5);
    }

    /** Meia-noite: quatro badaladas graves. */
    midnight() {
        if (!this.ctx || !this.enabled) return;
        const t = this.ctx.currentTime;
        for (let i = 0; i < 4; i++) for (const [m, g] of [[1, 0.13], [2.01, 0.06], [2.76, 0.04]]) this._chime(196 * m, t + i * 0.62, g, false);
    }

    /**
     * Trilha da corrida, original: arpejo de harpa em semicolcheias a 138 bpm, baixo e chocalho,
     * sobre Dó · Lá m · Fá · Sol (um acorde por compasso). As notas são marcadas 0,15 s à frente
     * a cada quadro; sem chamadas (pausa, fim), a trilha para sozinha.
     *   heat ∈ [0, 1] (sequência de poeira) abre a oitava de cima e o chocalho
     */
    groove(heat = 0) {
        if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const sixteenth = 60 / 138 / 4;
        if (!this._next || this._next < now - 0.3) {
            this._next = now + 0.06;
            this._tickN = 0;
        }
        const chords = [[261.63, 329.63, 392], [220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66]];
        const order = [0, 1, 2, 1, 0, 2, 1, 2];
        while (this._next < now + 0.15) {
            const n = this._tickN++;
            const chord = chords[Math.floor(n / 16) % 4];
            const at = this._next;
            const accent = n % 4 === 0 ? 1.4 : 1;
            this._harp(chord[order[n % 8]] * (n % 16 > 7 ? 2 : 1), at, 0.34, 0.03 * accent);
            if (heat > 0.35 && n % 2 === 0) this._harp(chord[order[(n / 2) % 8]] * 4, at, 0.22, 0.014 * accent);
            if (n % 8 === 0 || n % 16 === 6) this._brass(chord[0] / 2, at, 0.3, 0.05);
            if (n % 4 === 2) this._burst(at, 6400, 1.4, 0.02 + 0.03 * heat, 5);
            this._next += sixteenth;
        }
        // só as notas vivas interessam ao cancelamento
        if (this._nodes.length > 80) this._nodes.splice(0, this._nodes.length - 40);
    }

    /**
     * Final da corrida: harpa em escala durante o voo (`lead` s), sinos quando a estrela acende
     * e o acorde de Dó dos metais.
     */
    finale(lead = 9.8) {
        this.init();
        if (!this.ctx || !this.enabled) return;
        const t0 = this.ctx.currentTime + 0.05;
        const harp = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
        harp.forEach((f, i) => this._harp(f, t0 + 0.1 + (i * (lead - 0.4)) / harp.length, 1.6, 0.045));
        [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) => this._chime(f, t0 + lead + i * 0.11, 0.05));
        for (const f of [261.63, 329.63, 392.0, 523.25]) this._brass(f, t0 + lead + 0.2, 4.2, f > 400 ? 0.09 : 0.06);
    }

    /** Pausa/retoma o relógio do áudio (aba oculta): as notas agendadas não se adiantam. */
    suspend() {
        if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
}
