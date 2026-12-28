/**
 * Som todo sintetizado: plástico, madeira, trave, rede, papelão, apito e a sala.
 *   toque    ruído de 4 ms por dois ressonadores (o corpo do botão) mais um estalo agudo
 *   torcida  ruído rosa em faixa de rádio AM (400 a 2600 Hz), com vogal no formante quando sai gol
 *   sala     relógio de parede, rádio baixinho, passarinho longe, tudo num eco curto de cômodo
 */
export class Sound {
    constructor() {
        this.on = true;
        this.level = 0.7;
        this.excite = 0.2;
    }

    /** Só nasce depois de um gesto. */
    start() {
        if (this.ctx) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = this.ctx = new Ctx();
        this.master = ctx.createGain();
        this.master.gain.value = this.on ? this.level : 0;
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -9;
        limit.ratio.value = 6;
        this.master.connect(limit).connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        this.pink = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
        const n = this.noise.getChannelData(0), p = this.pink.getChannelData(0);
        for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
        let a = 0, b = 0, c = 0;
        for (let i = 0; i < p.length; i++) {
            const w = Math.random() * 2 - 1;
            a = 0.997 * a + w * 0.029591;
            b = 0.985 * b + w * 0.032534;
            c = 0.95 * c + w * 0.048056;
            p[i] = (a + b + c + w * 0.02) * 2.2;
        }
        // emenda sem clique
        for (let i = 0; i < 4000; i++) { const t = i / 4000; p[i] = p[i] * t + p[p.length - 4000 + i] * (1 - t); }
        this.dry = ctx.createGain();
        this.dry.connect(this.master);
        const verb = ctx.createConvolver(), wet = ctx.createGain(), len = Math.floor(ctx.sampleRate * 0.55), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const d = ir.getChannelData(ch);
            let lp = 0;
            for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.45; d[i] = lp * (1 - i / len) ** 2 * Math.exp(-i / ctx.sampleRate * 9); }
        }
        verb.buffer = ir;
        wet.gain.value = 0.42;
        this.dry.connect(verb).connect(wet).connect(this.master);
        this.ambience();
    }

    set(on, level) {
        this.on = on;
        this.level = level;
        if (this.ctx) this.master.gain.setTargetAtTime(on ? level : 0, this.ctx.currentTime, 0.05);
    }

    pan(x) {
        const n = this.ctx.createStereoPanner?.() ?? this.ctx.createGain();
        if (n.pan) n.pan.value = Math.max(-0.7, Math.min(0.7, x / 1100));
        n.connect(this.dry);
        return n;
    }

    /** Estalo de ruído passando por ressonadores: [freq, Q, ganho]. */
    knock(modes, gain, decay, x = 0, delay = 0, burst = 0.004) {
        const { ctx } = this, t = ctx.currentTime + delay, src = ctx.createBufferSource(), env = ctx.createGain(), out = this.pan(x);
        src.buffer = this.noise;
        env.gain.setValueAtTime(gain, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + burst + decay);
        for (const [f, q, g] of modes) {
            const b = ctx.createBiquadFilter(), k = ctx.createGain();
            b.type = 'bandpass';
            b.frequency.value = f * (0.97 + Math.random() * 0.06);
            b.Q.value = q;
            k.gain.value = g;
            src.connect(b).connect(k).connect(env);
        }
        env.connect(out);
        src.start(t, Math.random() * 2.5, burst + decay + 0.02);
    }

    tone(freq, gain, decay, x = 0, delay = 0, type = 'sine', to = freq) {
        const { ctx } = this, t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + decay);
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        o.connect(g).connect(this.pan(x));
        o.start(t);
        o.stop(t + decay + 0.02);
    }

    /** Sons da física: { type, force, x }. */
    hit({ type, force, x }) {
        if (!this.ctx || !this.on) return;
        const f = Math.min(1, force / 1500), v = 0.10 + 0.9 * f ** 0.8;
        if (type === 'disc') {
            this.knock([[2350, 9, 1.4], [3900, 12, 1], [6100, 7, 0.4]], v * 0.9, 0.035, x);
            this.tone(1180, v * 0.10, 0.03, x);
        } else if (type === 'ball') {
            this.knock([[900, 3, 0.8], [2100, 4, 0.5]], v * 0.5, 0.022, x);
        } else if (type === 'fence') {
            this.knock([[210, 5, 2.2], [460, 6, 1.2], [1300, 4, 0.3]], v * 0.9, 0.07, x);
        } else if (type === 'post') {
            for (const [q, g, d] of [[2630, 0.12, 0.5], [4170, 0.07, 0.36], [6890, 0.04, 0.2]]) this.tone(q, g * (0.4 + v), d, x);
            this.knock([[3000, 6, 1]], v * 0.4, 0.02, x);
        } else if (type === 'net') {
            this.knock([[3400, 0.8, 0.5], [6200, 0.9, 0.4]], v * 0.34, 0.16, x, 0, 0.03);
        } else if (type === 'keeper') {
            this.knock([[340, 3, 1.8], [820, 3, 0.8]], v, 0.05, x);
            // palitos chacoalhando dentro da caixa
            for (let i = 0; i < 6; i++) this.knock([[3100 + i * 260, 9, 0.7]], v * 0.18, 0.012, x, 0.018 + i * 0.014 + Math.random() * 0.012);
        } else if (type === 'bounce') this.knock([[620, 3, 0.6], [1700, 3, 0.2]], v * 0.22, 0.02, x);
    }

    /** Palheta pressionando e escapando da borda. */
    flick(power, x) {
        if (!this.ctx || !this.on) return;
        this.knock([[1650, 7, 1], [5200, 5, 0.6]], 0.16 + power * 0.4, 0.03, x);
        this.knock([[420, 1.2, 0.5]], 0.05 + power * 0.14, 0.12, x, 0.01, 0.05);
    }

    whistle(times = 1) {
        if (!this.ctx || !this.on) return;
        const { ctx } = this;
        for (let i = 0; i < times; i++) {
            const t = ctx.currentTime + i * 0.42, len = i === times - 1 ? 0.62 : 0.26, g = ctx.createGain();
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.13, t + 0.02);
            g.gain.setValueAtTime(0.13, t + len - 0.05);
            g.gain.linearRampToValueAtTime(0, t + len);
            g.connect(this.pan(0));
            // a bolinha do apito bate a uns 32 Hz e corta o tom
            for (const f of [2480, 2940]) {
                const o = ctx.createOscillator(), l = ctx.createOscillator(), a = ctx.createGain(), k = ctx.createGain();
                o.frequency.value = f;
                l.frequency.value = 32;
                l.type = 'triangle';
                a.gain.value = 0.55;
                k.gain.value = 0.45;
                l.connect(k).connect(a.gain);
                o.connect(a).connect(g);
                for (const n of [o, l]) { n.start(t); n.stop(t + len + 0.02); }
            }
        }
    }

    ambience() {
        const { ctx } = this, loop = (buffer, rate = 1) => {
            const s = ctx.createBufferSource();
            s.buffer = buffer;
            s.loop = true;
            s.playbackRate.value = rate;
            s.start();
            return s;
        };
        const band = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
        // torcida no rádio AM: faixa estreita, chiado e um balanço lento
        this.crowd = ctx.createGain();
        this.crowd.gain.value = 0.02;
        this.vowel = band('peaking', 900, 1.6);
        this.vowel.gain.value = 5;
        const radio = ctx.createGain();
        radio.gain.value = 1;
        loop(this.pink).connect(band('highpass', 420)).connect(band('lowpass', 2600)).connect(this.vowel).connect(this.crowd).connect(radio);
        loop(this.pink, 1.37).connect(band('bandpass', 700, 1.2)).connect(this.crowd);
        const side = ctx.createStereoPanner?.() ?? ctx.createGain();
        if (side.pan) side.pan.value = -0.35;
        radio.connect(side).connect(this.master);
        const hiss = ctx.createGain();
        hiss.gain.value = 0.0022;
        loop(this.noise).connect(band('bandpass', 2400, 0.8)).connect(hiss).connect(side);
        const room = ctx.createGain();
        room.gain.value = 0.02;
        loop(this.pink, 0.4).connect(band('lowpass', 210)).connect(room).connect(this.master);
        this.beat = setInterval(() => this.tick(), 1000);
    }

    tick() {
        if (!this.on || this.ctx.state !== 'running' || document.hidden) return;
        this.odd = !this.odd;
        this.knock([[this.odd ? 2900 : 2500, 14, 1]], 0.028, 0.012, 500);
        if (Math.random() < 0.09) {
            const f = 3300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
            for (let i = 0; i < n; i++) this.tone(f, 0.006, 0.07, -900, i * 0.12, 'sine', f * (1.18 + Math.random() * 0.1));
        }
        const base = 0.018 + this.excite * 0.05;
        this.crowd.gain.setTargetAtTime(base * (0.8 + Math.random() * 0.4), this.ctx.currentTime, 0.7);
    }

    /** 0 = jogo morno, 1 = todo mundo de pé. */
    mood(v) {
        this.excite = v;
    }

    roar(big = true) {
        if (!this.ctx || !this.on) return;
        const t = this.ctx.currentTime, g = this.crowd.gain, f = this.vowel;
        g.cancelScheduledValues(t);
        g.setTargetAtTime(big ? 0.34 : 0.12, t, big ? 0.09 : 0.06);
        g.setTargetAtTime(0.03, t + (big ? 2.4 : 0.5), big ? 1.1 : 0.4);
        // "ô" abrindo para "a": o formante sobe junto com o grito
        f.frequency.cancelScheduledValues(t);
        f.frequency.setValueAtTime(520, t);
        f.frequency.linearRampToValueAtTime(big ? 1050 : 640, t + 0.5);
        f.gain.setTargetAtTime(big ? 13 : 9, t, 0.1);
        f.gain.setTargetAtTime(5, t + 2.6, 0.8);
        if (big) for (let i = 0; i < 26; i++) this.knock([[1200 + Math.random() * 900, 2, 1]], 0.02, 0.02, -300, 0.8 + i * 0.11 + Math.random() * 0.06);
    }

    ui(kind = 'tap') {
        if (!this.ctx || !this.on) return;
        if (kind === 'tap') this.knock([[1900, 8, 1]], 0.12, 0.02);
        else this.tone(660, 0.05, 0.12, 0, 0, 'triangle', 880);
    }

    pause(v) {
        if (!this.ctx) return;
        (v ? this.ctx.suspend() : this.ctx.resume())?.catch?.(() => {});
    }
}
