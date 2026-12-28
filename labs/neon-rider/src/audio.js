/**
 * Som procedural (Web Audio, sem nenhuma amostra): quatro rádios, motor, vento e efeitos.
 *
 * RÁDIO: sequenciador de 16 passos com agendamento adiantado (as notas entram na fila 150 ms
 * antes, então um quadro lento não atrasa a batida). Cada estação tem andamento, harmonia de
 * quatro compassos, linha de baixo, arpejo e bateria próprios.
 * MOTOR: a fundamental segue o conta-giros da física, f = rpm / 60 · 2 (quatro cilindros, duas
 * explosões por volta), com sub-harmônico e um filtro que abre com o acelerador. Troca de marcha
 * = corte curto. VENTO: ruído com ganho ∝ v², o mesmo v² do arrasto.
 * TÚNEL: motor e efeitos passam por um eco curto realimentado.
 * REBOBINAR: a música é engolida por um filtro e um assobio de fita sobe de tom.
 * Sem Web Audio (ou bloqueado), o jogo segue mudo.
 */

const mtof = m => 440 * 2 ** ((m - 69) / 12);

/**
 * chords: raiz MIDI e intervalos de cada compasso · bass: passo → oitava (0/1), ou −1 = silêncio
 * arp: índice da nota do acorde por passo · kick/snare/hat: passos
 */
const RADIO = [
    { // WAVE 84: outrun em lá menor
        bpm: 104, chords: [[45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [48, [0, 4, 7, 11]], [43, [0, 4, 7, 9]]],
        bass: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1], arp: [0, 2, 1, 3, 2, 0, 3, 1, 0, 2, 1, 3, 2, 3, 1, 2],
        kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], lead: 'sawtooth', cutoff: 2100, pad: 0.05
    },
    { // VHS FM: perseguição, pedal de mi
        bpm: 122, chords: [[40, [0, 3, 7, 12]], [40, [0, 3, 8, 12]], [38, [0, 4, 7, 12]], [36, [0, 4, 7, 11]]],
        bass: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1], arp: [3, -1, 1, -1, 2, -1, 1, 3, -1, 2, -1, 1, 3, -1, 2, 1],
        kick: [0, 3, 8, 11], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], lead: 'square', cutoff: 1500, pad: 0.035
    },
    { // ARCADE AM: ficha nova, onda quadrada
        bpm: 132, chords: [[48, [0, 4, 7, 12]], [45, [0, 3, 7, 12]], [41, [0, 4, 7, 12]], [43, [0, 4, 7, 10]]],
        bass: [0, -1, 1, -1, 0, -1, 1, -1, 0, -1, 1, -1, 0, 1, 0, 1], arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 3, 1, 2, 3, 2],
        kick: [0, 6, 8], snare: [4, 12], hat: [2, 6, 10, 14], lead: 'square', cutoff: 3600, pad: 0.02
    },
    { // DISCO 12: quatro no chão e chimbal aberto
        bpm: 118, chords: [[38, [0, 3, 7, 10]], [43, [0, 4, 7, 10]], [36, [0, 4, 7, 11]], [45, [0, 4, 7, 10]]],
        bass: [0, -1, 1, 0, -1, 1, 0, 1, 0, -1, 1, 0, -1, 1, 1, 0], arp: [-1, 3, -1, 2, -1, 3, 1, -1, -1, 3, -1, 2, -1, 1, 3, -1],
        kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], lead: 'sawtooth', cutoff: 2700, pad: 0.05
    }
];

const AHEAD = 0.15;

export class GameAudio {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this.volume = 0.72;
        this.station = 0;
        this.started = false;
        this.step = 0;
        this.nextAt = 0;
        this.tunnel = -1;
    }

    async resume() {
        if (!this.enabled) return;
        try {
            if (!this.ctx) this.boot();
            if (!this.ctx) return;
            if (this.ctx.state === 'suspended') await this.ctx.resume();
            this.started = true;
        } catch {
            /* autoplay bloqueado: tenta de novo no próximo gesto */
        }
    }

    gain(value, to) {
        const g = this.ctx.createGain();
        g.gain.value = value;
        g.connect(to);
        return g;
    }

    filter(type, frequency, to, q = 0.7) {
        const f = this.ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = frequency;
        f.Q.value = q;
        f.connect(to);
        return f;
    }

    boot() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = this.ctx = new AudioCtx();
        // Um segundo de ruído branco reaproveitado por bateria, vento e batidas.
        this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

        this.limiter = ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -10;
        this.limiter.ratio.value = 8;
        this.limiter.connect(ctx.destination);
        this.master = this.gain(this.volume, this.limiter);
        this.musicFilter = this.filter('lowpass', 16000, this.master);
        this.music = this.gain(0.6, this.musicFilter);
        this.echo = ctx.createDelay(1);
        this.echo.delayTime.value = 0.29;
        const back = this.gain(0.32, this.echo);
        this.echo.connect(back);
        this.echo.connect(this.gain(0.5, this.music));

        // Barramento de rua: seco sempre, com o eco do túnel somado por cima.
        this.world = this.gain(1, this.master);
        const slap = ctx.createDelay(0.5);
        slap.delayTime.value = 0.085;
        const loop = this.gain(0.55, slap);
        this.filter('lowpass', 1600, loop);
        slap.connect(loop);
        slap.connect(this.gain(0.8, this.master));
        this.room = this.gain(0, slap);
        this.world.connect(this.room);

        this.engineGain = this.gain(0, this.world);
        this.engineFilter = this.filter('lowpass', 900, this.engineGain, 2.2);
        const drive = ctx.createWaveShaper();
        drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6));
        drive.connect(this.engineFilter);
        this.osc = [['sawtooth', 1, 0.5], ['sawtooth', 1.008, 0.35], ['square', 0.5, 0.38], ['triangle', 2, 0.25]].map(([type, ratio, level]) => {
            const o = ctx.createOscillator();
            o.type = type;
            o.frequency.value = 50 * ratio;
            o.connect(this.gain(level, drive));
            o.start();
            return { o, ratio };
        });

        const wind = ctx.createBufferSource();
        wind.buffer = this.noiseBuf;
        wind.loop = true;
        this.windGain = this.gain(0, this.world);
        this.windFilter = this.filter('bandpass', 700, this.windGain, 0.5);
        wind.connect(this.windFilter);
        wind.start();
        this.nextAt = ctx.currentTime + 0.05;
    }

    setVolume(v) {
        this.volume = v;
        if (this.master) this.master.gain.value = this.enabled ? v : 0;
    }

    setEnabled(on) {
        this.enabled = on;
        if (this.master) this.master.gain.value = on ? this.volume : 0;
    }

    setStation(index) {
        const next = index % RADIO.length;
        if (next === this.station) return;
        this.station = next;
        this.step = 0;
    }

    setTunnel(k) {
        if (!this.ctx || Math.abs(k - this.tunnel) < 0.02) return;
        this.tunnel = k;
        this.room.gain.setTargetAtTime(k * 0.7, this.ctx.currentTime, 0.1);
    }

    /** Silencia motor e vento (pausa, menus) sem parar os osciladores. */
    idle() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.engineGain.gain.setTargetAtTime(0, t, 0.08);
        this.windGain.gain.setTargetAtTime(0, t, 0.08);
    }

    get live() { return this.ctx && this.enabled && this.started && this.ctx.state === 'running'; }

    /** eng = { rpm, redline, throttle, speed (m/s), nitro, shifted, mute } */
    update(eng) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        // Aba que voltou do segundo plano: recomeça a contagem em vez de despejar notas atrasadas.
        if (this.nextAt < t - 0.3) this.nextAt = t + 0.02;
        while (this.nextAt < t + AHEAD) {
            this.tick(this.nextAt);
            this.nextAt += 60 / RADIO[this.station].bpm / 4;
        }
        if (!eng) return;
        const f = Math.max(26, eng.rpm / 60 * 2) * 0.5;
        for (const { o, ratio } of this.osc) o.frequency.setTargetAtTime(f * ratio, t, 0.018);
        const load = eng.rpm / eng.redline;
        this.engineFilter.frequency.setTargetAtTime(260 + load * 1500 + eng.throttle * 1500 + (eng.nitro ? 1400 : 0), t, 0.04);
        const g = eng.mute ? 0 : 0.028 + eng.throttle * 0.045 + load * 0.032 + (eng.nitro ? 0.02 : 0);
        if (eng.shifted > 0) {
            this.engineGain.gain.cancelScheduledValues(t);
            this.engineGain.gain.setValueAtTime(g * 0.2, t);
        }
        this.engineGain.gain.setTargetAtTime(g, t, eng.shifted > 0 ? 0.05 : 0.03);
        const w = Math.min(1, eng.speed / 85);
        this.windGain.gain.setTargetAtTime(eng.mute ? 0 : w * w * 0.22, t, 0.1);
        this.windFilter.frequency.setTargetAtTime(420 + w * 1100, t, 0.1);
    }

    tick(t) {
        const r = RADIO[this.station];
        const step = this.step % 16, [root, chord] = r.chords[Math.floor(this.step / 16) % 4];
        const beat = 60 / r.bpm / 4;
        this.step = (this.step + 1) % 64;
        const oct = r.bass[step];
        if (oct >= 0) this.note(mtof(root - 12 + oct * 12), beat * 1.1, 0.13, 'sawtooth', 420, t, 6);
        const a = r.arp[step];
        if (a >= 0) this.note(mtof(root + 24 + chord[a]), beat * 1.6, 0.040, r.lead, r.cutoff, t, 2, true);
        if (step === 0) for (const n of chord) this.pad(mtof(root + 12 + n), beat * 16, r.pad, t);
        if (r.kick.includes(step)) this.kick(t);
        if (r.snare.includes(step)) {
            this.hiss(t, 0.16, 0.16, 1500, this.music);
            this.note(190, 0.09, 0.07, 'triangle', 900, t);
        }
        if (r.hat.includes(step)) this.hiss(t, this.station === 3 ? 0.09 : 0.035, 0.05, 7500, this.music);
    }

    note(freq, dur, level, type, cutoff, t, sweep = 1, echo = false) {
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        const g = this.gain(0.0001, this.music);
        const f = this.filter('lowpass', cutoff, g, 3);
        f.frequency.setValueAtTime(cutoff * sweep, t);
        f.frequency.exponentialRampToValueAtTime(cutoff, t + dur * 0.6);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(level, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        if (echo) g.connect(this.echo);
        osc.connect(f);
        osc.start(t);
        osc.stop(t + dur + 0.02);
    }

    pad(freq, dur, level, t) {
        for (const detune of [-7, 7]) {
            const osc = this.ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.value = freq;
            osc.detune.value = detune;
            const g = this.gain(0.0001, this.music);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(level * 0.35, t + dur * 0.25);
            g.gain.linearRampToValueAtTime(0.0001, t + dur);
            osc.connect(this.filter('lowpass', 900, g));
            osc.start(t);
            osc.stop(t + dur + 0.05);
        }
    }

    kick(t) {
        const osc = this.ctx.createOscillator();
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        const g = this.gain(0.0001, this.music);
        g.gain.setValueAtTime(0.42, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        osc.connect(g);
        osc.start(t);
        osc.stop(t + 0.22);
    }

    hiss(t, dur, level, cutoff, to) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const g = this.gain(level, to);
        g.gain.setValueAtTime(level, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(this.filter('highpass', cutoff, g));
        src.start(t, Math.random() * 0.6, dur + 0.02);
    }

    /** Efeito tonal curto no barramento da rua. */
    tone(from, to, dur, level, type = 'square', delay = 0) {
        const t = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = this.gain(0.0001, this.world);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(level, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(this.filter('lowpass', 5200, g));
        osc.start(t);
        osc.stop(t + dur + 0.02);
    }

    play(name, k = 1) {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        switch (name) {
            case 'conta': this.tone(660, 660, 0.14, 0.09); break;
            case 'vai': this.tone(1320, 1320, 0.4, 0.09); break;
            case 'fita': [880, 1109, 1319, 1760].forEach((f, i) => this.tone(f, f, 0.12, 0.06, 'square', i * 0.055)); break;
            case 'setor': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.22, 0.07, 'square', i * 0.08)); break;
            case 'chegada': [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, f, 0.3, 0.07, 'square', i * 0.11)); break;
            case 'fim': [440, 349, 294, 220].forEach((f, i) => this.tone(f, f * 0.97, 0.4, 0.08, 'sawtooth', i * 0.2)); break;
            case 'triz':
                this.hiss(t, 0.3, 0.2, 900, this.world);
                this.tone(880 * 2 ** (Math.min(k, 6) / 6), 1760 * 2 ** (Math.min(k, 6) / 6), 0.1, 0.045);
                break;
            case 'raspao': this.hiss(t, 0.22, 0.32, 2400, this.world); this.tone(320, 140, 0.16, 0.10, 'sawtooth'); break;
            case 'guia': this.hiss(t, 0.12, 0.16, 3000, this.world); break;
            case 'batida':
                this.hiss(t, 0.55, 0.55, 260, this.world);
                this.hiss(t, 0.9, 0.18, 3600, this.world);
                this.tone(120, 38, 0.4, 0.4, 'triangle');
                break;
            case 'rebobina':
                this.musicFilter.frequency.cancelScheduledValues(t);
                this.musicFilter.frequency.setValueAtTime(500, t);
                this.musicFilter.frequency.exponentialRampToValueAtTime(16000, t + 1.3);
                this.tone(300, 2600, 1, 0.07, 'sawtooth');
                this.tone(3200, 700, 1.05, 0.035, 'square');
                this.hiss(t, 1.1, 0.14, 2000, this.world);
                break;
            case 'nitro': this.hiss(t, 0.5, 0.22, 1700, this.world); this.tone(180, 520, 0.4, 0.07, 'sawtooth'); break;
            case 'alerta': this.tone(980, 980, 0.07, 0.05); break;
            case 'radio': this.hiss(t, 0.14, 0.12, 1200, this.master); break;
        }
    }
}
