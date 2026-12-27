/**
 * audio — trilha 100% sintetizada em WebAudio: mar, máquinas, vapor, gelo, aço cedendo, água profunda e música.
 * Músicas em domínio público: "Bethany" (Lowell Mason, 1856, melodia de "Nearer, My God, to Thee")
 * e "Danúbio Azul" (Johann Strauss II, 1867).
 */
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/** [nota MIDI, tempos] */
const HYMN = [[71, 3], [69, 1], [67, 2], [67, 1], [64, 1], [64, 3], [62, 1], [62, 4], [67, 3], [71, 1], [69, 6], [0, 2], [71, 3], [69, 1], [67, 2], [67, 1], [64, 1], [64, 3], [62, 1], [62, 2], [67, 1], [66, 1], [67, 2], [69, 2], [67, 6], [0, 2],
    [74, 3], [76, 1], [74, 2], [74, 1], [71, 1], [74, 6], [0, 2], [74, 3], [76, 1], [74, 2], [74, 1], [71, 1], [69, 6], [0, 2], [71, 3], [69, 1], [67, 2], [67, 1], [64, 1], [64, 3], [62, 1], [62, 2], [67, 1], [66, 1], [67, 2], [69, 2], [67, 6], [0, 6]];
const HYMN_CH = [[43, 59], [48, 60], [43, 59], [50, 60], [43, 59], [48, 60], [43, 59], [50, 57], [43, 59], [43, 62], [43, 59], [45, 61], [43, 59], [48, 60], [50, 57], [43, 59]];
const WALTZ = [[62, 1], [66, 1], [69, 1], [69, 2], [81, .5], [81, .5], [0, 1], [78, .5], [78, .5], [0, 1], [62, 1], [62, 1], [66, 1], [69, 1], [69, 2], [81, .5], [81, .5], [0, 1], [79, .5], [79, .5], [0, 1], [61, 1], [61, 1], [64, 1], [71, 1], [71, 2], [83, .5], [83, .5], [0, 1], [79, .5], [79, .5], [0, 1], [61, 1], [61, 1], [64, 1], [71, 1], [71, 2], [83, .5], [83, .5], [0, 1], [78, .5], [78, .5], [0, 1]];

export function createAudio() {
    let ctx = null;
    let master;
    let wet;
    const beds = {};
    let volume = .7;
    let muted = false;
    let song = null;

    function noise(sec = 4, brown = false) {
        const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
        const d = b.getChannelData(0);
        let l = 0;
        for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.4; } else d[i] = w; }
        const n = 2000;
        for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
        return b;
    }
    function bed(name, buffer, type, freq, q = .7, lfo = 0, depth = 0) {
        const s = ctx.createBufferSource();
        s.buffer = buffer;
        s.loop = true;
        s.loopEnd = buffer.duration - 2000 / ctx.sampleRate;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        s.connect(f).connect(g).connect(master);
        if (lfo) {
            const o = ctx.createOscillator();
            const og = ctx.createGain();
            o.frequency.value = lfo;
            og.gain.value = freq * depth;
            o.connect(og).connect(f.frequency);
            o.start();
        }
        s.start(0, Math.random() * 2);
        beds[name] = { g, f };
    }
    function start() {
        if (ctx) { ctx.resume?.(); return; }
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : volume;
        const comp = ctx.createDynamicsCompressor();
        master.connect(comp).connect(ctx.destination);
        // reverberação: ruído com decaimento exponencial (RT60 ≈ 2,2 s)
        const ir = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / ctx.sampleRate * 3.1); }
        const conv = ctx.createConvolver();
        conv.buffer = ir;
        wet = ctx.createGain();
        wet.gain.value = .5;
        wet.connect(conv).connect(master);
        const br = noise(6, true);
        const wh = noise(4);
        bed('sea', br, 'lowpass', 620, .4, .09, .35);
        bed('wash', wh, 'bandpass', 900, .5, .13, .3);
        bed('wind', wh, 'bandpass', 420, 2.2, .07, .4);
        bed('engine', br, 'lowpass', 92, 5);
        bed('steam', wh, 'highpass', 1700, .5);
        bed('grind', br, 'bandpass', 170, 1.6, 7, .4);
        bed('deep', br, 'lowpass', 130, 1.2, .05, .4);
        bed('fire', br, 'bandpass', 260, .8, 3.1, .3);
        bed('room', br, 'lowpass', 210, .5);
    }
    const set = (levels) => {
        if (!ctx) return;
        for (const k in beds) beds[k].g.gain.setTargetAtTime(levels[k] ?? 0, ctx.currentTime, .5);
    };

    function burst({ freq = 400, to = freq, dur = 1, gain = .5, type = 'lowpass', q = 1, attack = .005, rate = 1 }) {
        if (!ctx) return;
        const t = ctx.currentTime;
        const s = ctx.createBufferSource();
        s.buffer = noise(Math.min(4, dur + .3));
        s.playbackRate.value = rate;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(freq, t);
        f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(.0004, t + dur);
        s.connect(f).connect(g);
        g.connect(master);
        g.connect(wet);
        s.start(t);
        s.stop(t + dur + .1);
    }
    function tone(freq, dur, gain, { type = 'sine', at = 0, attack = .005, to = freq, dest = master } = {}) {
        if (!ctx) return;
        const t = ctx.currentTime + at;
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(.0003, t + dur);
        o.connect(g).connect(dest);
        o.start(t);
        o.stop(t + dur + .05);
    }
    const fx = {
        /** Sino da gávea: parciais inarmônicas de bronze, três batidas. */
        bell() { for (let i = 0; i < 3; i++) for (const [r, a, d] of [[1, .22, 2.2], [2.01, .12, 1.6], [2.76, .1, 1.1], [5.4, .05, .5]]) tone(620 * r, d, a, { at: i * .42, dest: wet }); },
        /** Apito a vapor de três câmaras. */
        horn() { for (const f of [98, 116.5, 146.8]) for (const [m, a] of [[1, .12], [2, .07], [3, .035]]) tone(f * m, 4.2, a, { type: 'triangle', attack: .25, dest: wet }); burst({ freq: 900, dur: 3.6, gain: .05, type: 'bandpass', attack: .2 }); },
        rocket() { burst({ freq: 500, to: 2600, dur: 3.2, gain: .12, type: 'bandpass', q: 2, attack: .2 }); setTimeout(() => { burst({ freq: 900, to: 60, dur: 1.8, gain: .55 }); tone(70, 1.2, .4, { to: 34 }); }, 5900); },
        crash() { burst({ freq: 240, to: 40, dur: 3.8, gain: .9 }); burst({ freq: 1500, to: 300, dur: 2.6, gain: .3, type: 'bandpass', q: 3 }); tone(52, 3, .5, { to: 26 }); },
        /** Gemido do aço: serra grave com deslize lento. */
        groan() { const f = 48 + Math.random() * 46; for (const m of [1, 1.51, 2.24]) tone(f * m, 2.6 + Math.random() * 2, .085 / m, { type: 'sawtooth', attack: .5, to: f * m * (.6 + Math.random() * .7), dest: wet }); },
        break_() { fx.crash(); setTimeout(fx.crash, 900); setTimeout(fx.groan, 1500); setTimeout(fx.crash, 3400); },
        splash() { burst({ freq: 1400, to: 180, dur: 3.4, gain: .5, attack: .08 }); },
        step() { burst({ freq: 230 + Math.random() * 80, to: 70, dur: .12, gain: .09 }); },
        door() { burst({ freq: 420, to: 90, dur: .28, gain: .2 }); tone(120, .2, .14, { to: 66 }); },
        /** Ponto = 1 unidade, traço = 3, entre sinais 1, entre letras 3. Transmissor de centelha rotativa. */
        morse(text) { const M = { C: '-.-.', Q: '--.-', D: '-..', S: '...', O: '---', M: '--', G: '--.', Y: '-.--' }; let t = 0; const u = .085; for (const c of text) { if (c === ' ') { t += u * 5; continue; } for (const s of M[c] ?? '') { const d = s === '.' ? u : u * 3; tone(500, d, .05, { type: 'square', at: t }); tone(1010, d, .02, { type: 'sawtooth', at: t }); t += d + u; } t += u * 2; } },
        sonar() { tone(1180, 1.7, .05, { dest: wet }); }
    };

    function strings(m, dur, at, gain, bright) {
        const t = ctx.currentTime + at;
        const g = ctx.createGain();
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = bright;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + Math.min(.16, dur * .3));
        g.gain.setValueAtTime(gain * .85, t + dur * .8);
        g.gain.linearRampToValueAtTime(0, t + dur + .14);
        for (const d of [-5, 4]) {
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = mtof(m);
            o.detune.value = d;
            const v = ctx.createOscillator();
            const vg = ctx.createGain();
            v.frequency.value = 5.4;
            vg.gain.value = 7;
            v.connect(vg).connect(o.detune);
            v.start(t);
            v.stop(t + dur + .2);
            o.connect(f);
            o.start(t);
            o.stop(t + dur + .2);
        }
        f.connect(g);
        g.connect(song.out);
        g.connect(song.send);
    }
    /** Música: 'hymn', 'waltz' ou null. Agenda compasso a compasso. */
    function music(name, gain = 1) {
        if (!ctx) return;
        if (song?.name === name) { song?.out?.gain.setTargetAtTime(gain, ctx.currentTime, .6); return; }
        if (song) { const old = song; clearInterval(old.timer); old.out.gain.setTargetAtTime(0, ctx.currentTime, .7); old.send.gain.setTargetAtTime(0, ctx.currentTime, .7); setTimeout(() => { old.out.disconnect(); old.send.disconnect(); }, 5000); }
        song = null;
        if (!name) return;
        const out = ctx.createGain();
        const send = ctx.createGain();
        out.gain.value = gain;
        send.gain.value = gain * .7;
        out.connect(master);
        send.connect(wet);
        const score = name === 'hymn' ? HYMN : WALTZ;
        const beat = name === 'hymn' ? .62 : .36;
        song = { name, out, send, i: 0, next: ctx.currentTime + .4, beats: 0 };
        const mine = song;
        const tick = () => {
            if (song !== mine) return;
            while (mine.next < ctx.currentTime + 1.2) {
                const [n, b] = score[mine.i % score.length];
                const when = mine.next - ctx.currentTime;
                if (n) { strings(n, b * beat, when, .055, name === 'hymn' ? 2100 : 2600); if (name === 'hymn') strings(n - (n % 12 === 7 || n % 12 === 2 ? 4 : 3), b * beat, when, .028, 1300); }
                if (name === 'hymn' && Math.floor(mine.beats / 8) !== mine.bar) { mine.bar = Math.floor(mine.beats / 8); const [lo, hi] = HYMN_CH[mine.bar % HYMN_CH.length]; strings(lo, 7.6 * beat, when, .05, 700); strings(hi, 7.6 * beat, when, .026, 900); }
                if (name === 'waltz') { for (let q = Math.ceil(mine.beats); q < mine.beats + b; q++) { const dom = Math.floor(q / 24) % 2; const w = when + (q - mine.beats) * beat; if (q % 3 === 0) strings(dom ? 45 : 38, beat * .8, w, .05, 600); else for (const c of dom ? [57, 61, 67] : [57, 62, 66]) strings(c, beat * .35, w, .013, 1300); } }
                mine.next += b * beat;
                mine.beats += b;
                mine.i++;
            }
        };
        tick();
        song.timer = setInterval(tick, 400);
    }

    return {
        start, set, fx, music,
        volume(v) { volume = v; if (ctx) master.gain.setTargetAtTime(muted ? 0 : v, ctx.currentTime, .05); },
        mute(m) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : volume, ctx.currentTime, .05); },
        suspend() { ctx?.suspend?.(); },
        resume() { ctx?.resume?.(); },
        get ready() { return !!ctx; }
    };
}
