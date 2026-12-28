// Motor do Pedalboard. Roda no AudioWorklet e também no Node, para os testes.
//
//   instrumento → pedais → amplificador → caixa (IR) → estúdio (estéreo)
//   → looper → bateria → limitador
//
// Tudo no mesmo bloco de 128 amostras: a cadeia não acrescenta latência.

import { Biquad, Convolver, OnePole, Smooth, db } from './base.js';
import { Amp } from './amp.js';
import { PEDALS, defaults } from './catalog.js';
import { Sampler } from './sampler.js';

const N = 128;
// Reta até 0,8; dali em diante encosta em 0,99.
const ceiling = x => { const a = Math.abs(x); return a < .8 ? x : Math.sign(x) * (.8 + .19 * Math.tanh((a - .8) / .19)); };

class Slot {
    constructor(fs, os, item) {
        const spec = PEDALS[item.type];
        this.spec = spec; this.fs = fs; this.os = os; this.type = item.type;
        this.a = new spec.make(fs, os);
        this.b = null;
        this.stereo = spec.make.prototype.process.length === 3 && spec.make !== PEDALS.portao.make;
        this.now = defaults(spec);
        this.goal = { ...this.now };
        this.mix = item.on ? 1 : 0;
        this.on = item.on;
        this.dl = new Float64Array(N); this.dr = new Float64Array(N);
        this.set(item, true);
    }
    set(item, jump) {
        this.on = item.on;
        for (const p of this.spec.params) {
            const v = item.params[p.id] ?? p.value;
            this.goal[p.id] = v;
            if (jump || p.steps) this.now[p.id] = v;
        }
        this.moving = !jump;
        if (jump) this.apply();
    }
    apply() { this.a.set(this.now); this.b?.set(this.now); }
    // Botões deslizam até o valor novo ao longo de alguns blocos.
    slide() {
        let far = false;
        for (const p of this.spec.params) {
            if (p.steps) continue;
            const d = this.goal[p.id] - this.now[p.id], span = p.min === undefined ? 1 : p.max - p.min;
            if (Math.abs(d) < span * .0005) this.now[p.id] = this.goal[p.id];
            else { this.now[p.id] += d * .22; far = true; }
        }
        this.moving = far;
        this.apply();
    }
    run(l, r, side) {
        if (this.moving) this.slide();
        const target = this.on ? 1 : 0;
        if (!target && this.mix < .001) { this.mix = 0; return; }
        const fade = this.mix !== target;
        if (fade) { this.dl.set(l); if (r) this.dr.set(r); }
        if (this.stereo) {
            if (!r) this.dr.set(l);
            this.a.process(l, r || this.dr, N);
        }
        else {
            this.a.process(l, N, side);
            if (r) {
                if (!this.b) { this.b = new this.spec.make(this.fs, this.os); this.b.set(this.now); }
                this.b.process(r, N, side);
            }
        }
        if (fade) {
            for (let i = 0; i < N; i++) {
                this.mix += (target - this.mix) * .006;
                l[i] = l[i] * this.mix + this.dl[i] * (1 - this.mix);
                if (r) r[i] = r[i] * this.mix + this.dr[i] * (1 - this.mix);
            }
            if (Math.abs(target - this.mix) < .002) this.mix = target;
        }
    }
}

// Gravador de voltas: grava, sobrepõe, desfaz. Com a bateria tocando, começo e
// fim caem na cabeça do compasso.
class Looper {
    constructor() { this.state = 'vazio'; this.pos = this.len = 0; this.level = 1; this.wait = null; }
    give(buffers) { this.l = buffers[0]; this.r = buffers[1]; this.ul = buffers[2]; this.ur = buffers[3]; this.max = this.l.length; }
    press(sync) {
        if (!this.l) return;
        const next = { vazio: 'gravando', gravando: 'tocando', tocando: 'somando', somando: 'tocando', parado: 'tocando' }[this.state];
        if (sync && (this.state === 'vazio' || this.state === 'gravando')) this.wait = next; else this.go(next);
    }
    go(next) {
        this.wait = null;
        if (next === 'gravando') { this.pos = this.len = 0; this.undone = false; } else if (this.state === 'gravando') {
            this.len = this.pos; this.pos = 0; this.seam();
        } else if (this.state === 'parado') this.pos = 0;
        if (next === 'somando') { this.ul.set(this.l.subarray(0, this.len)); this.ur.set(this.r.subarray(0, this.len)); this.can = true; }
        this.state = next;
    }
    // Emenda de 5 ms entre o fim e o começo, para a volta não estalar.
    seam() { const n = Math.min(240, this.len >> 2); for (let i = 0; i < n; i++) { const g = i / n; for (const b of [this.l, this.r]) { b[i] *= g; b[this.len - 1 - i] *= g; } } }
    stop() { if (this.state === 'gravando') this.go('tocando'); if (this.len) this.state = 'parado'; this.wait = null; }
    clear() { this.state = 'vazio'; this.len = this.pos = 0; this.can = false; this.wait = null; }
    undo() {
        if (!this.can) return;
        for (let i = 0; i < this.len; i++) { let t = this.l[i]; this.l[i] = this.ul[i]; this.ul[i] = t; t = this.r[i]; this.r[i] = this.ur[i]; this.ur[i] = t; }
        if (this.state === 'somando') this.state = 'tocando';
    }
    tick(l, r, i) {
        const s = this.state;
        if (s === 'gravando') {
            this.l[this.pos] = l[i]; this.r[this.pos] = r[i];
            if (++this.pos >= this.max) this.go('tocando');
        } else if (s === 'tocando' || s === 'somando') {
            const p = this.pos, a = this.l[p], b = this.r[p];
            if (s === 'somando') { this.l[p] = a * .985 + l[i]; this.r[p] = b * .985 + r[i]; }
            l[i] += a * this.level; r[i] += b * this.level;
            if (++this.pos >= this.len) this.pos = 0;
        }
    }
}

// Bateria e roteiro (riff) seguem o mesmo relógio, em semicolcheias ou tercinas.
class Clock {
    constructor(fs, engine) { this.fs = fs; this.engine = engine; this.kit = null; this.hits = []; this.reset(); this.level = .7; this.bpm = 100; }
    reset() { this.on = false; this.beat = 0; this.next = 0; this.step = -1; this.song = null; this.groove = null; }
    start({ bpm, groove, song, count }) {
        this.bpm = bpm; this.groove = groove; this.song = song; this.on = true;
        this.beat = count ? -4 : 0; this.step = this.beat * (groove?.triplet ? 3 : 4) - 1; this.next = 0; this.turn = 0;
    }
    hit(piece, v = 1, pan = 0) {
        if (!this.kit) return;
        const set = this.kit.by[piece]; if (!set) return;
        const pool = set.filter(n => n.v === (v > .6 ? 1 : 0)), n = (pool.length ? pool : set)[(this.turn = (this.turn | 0) + 1) % (pool.length || set.length)];
        if (piece === 'chimbal') this.hits = this.hits.filter(h => h.piece !== 'aberto' || (h.cut = true));
        if (this.hits.length < 24) this.hits.push({ piece, data: this.kit.data[n.i], pos: n.at | 0, g: v * v, pan, cut: false, e: 1 });
    }
    advance() {
        if (!this.on) return;
        const end = this.beat + N * this.bpm / 60 / this.fs, g = this.groove, div = g?.triplet ? 3 : 4;
        for (let s = this.step + 1; s / div + (s & 1 && !g?.triplet ? (g?.swing || 0) / div : 0) < end; s++) {
            this.step = s;
            if (s < 0) { if (s % div === 0) this.hit('aro', .8); continue; }
            if (g) {
                const at = s % g.steps;
                for (const [piece, line] of Object.entries(g.lines)) {
                    const c = line[at];
                    if (c && c !== '.') this.hit(piece, c === 'X' ? 1 : c === 'x' ? .8 : .45, { chimbal: -.3, aberto: -.3, conducao: .4, tom: -.15, surdo: .35, ataque: .3 }[piece] || 0);
                }
            }
            if (s % (div * 4) === 0 && this.engine.looper.wait) this.engine.looper.go(this.engine.looper.wait);
        }
        const song = this.song;
        if (song && end > 0) {
            while (true) {
                const ev = song.events[this.next % song.events.length], lap = Math.floor(this.next / song.events.length);
                if (!song.loop && lap > 0) { if (end > song.beats) { this.on = false; this.engine.post?.({ type: 'fim' }); } break; }
                if (ev.b + lap * song.beats >= end) break;
                this.engine.event(ev);
                this.next++;
            }
        }
        this.beat = end;
    }
    render(l, r) {
        const { hits, level } = this;
        for (const h of hits) {
            const gl = level * h.g * (1 - Math.max(0, h.pan)), gr = level * h.g * (1 + Math.min(0, h.pan));
            for (let i = 0; i < N && h.pos < h.data.length; i++, h.pos++) {
                if (h.cut) h.e *= .998;
                const y = h.data[h.pos] * h.e; l[i] += y * gl; r[i] += y * gr;
            }
        }
        for (let i = hits.length - 1; i >= 0; i--) if (hits[i].pos >= hits[i].data.length || hits[i].e < .001) hits.splice(i, 1);
    }
}

export class Engine {
    constructor(fs, post = null) {
        this.fs = fs; this.post = post; this.os = 4;
        this.sampler = new Sampler(fs);
        this.slots = new Map(); this.pre = []; this.studio = [];
        this.amp = null; this.ampOn = true; this.ampMix = 1; this.cabOn = true; this.cabGain = new Smooth(1, 20, fs);
        this.cab = [new Convolver(8192), new Convolver(8192)];
        this.stereoIr = false;
        this.looper = new Looper(); this.loopAt = 'fim';
        this.clock = new Clock(fs, this);
        this.live = false; this.channel = 0; this.trim = new Smooth(1, 30, fs);
        this.out = new Smooth(.8, 30, fs);
        this.hum = []; this.dcin = new OnePole(12, fs);
        this.l = new Float64Array(N); this.r = new Float64Array(N); this.di = new Float64Array(N); this.dry = new Float64Array(N);
        this.gain = 1; this.peakIn = this.peakOut = 0; this.reduction = 1; this.count = 0;
        this.sweep = null;
    }
    // Mensagens da tela.
    handle(m) {
        const s = this.sampler;
        switch (m.type) {
            case 'rig': this.rig(m); break;
            case 'ir':
                this.cab[0].set(m.left); this.stereoIr = !!m.right;
                this.cab[1].set(m.right || m.left);
                break;
            case 'bank':
                // Os bancos já ouvidos ficam aqui; voltar a um deles é instantâneo.
                this.banks ||= new Map();
                if (m.bank) this.banks.set(m.id, m.bank);
                if (m.drop) this.banks.delete(m.drop);
                s.load(this.banks.get(m.id), m);
                break;
            case 'tuning': s.open = m.open; break;
            case 'kit': this.clock.kit = m.kit; break;
            case 'knobs': s.knobs(m); break;
            case 'note': this.event(m); break;
            case 'live': this.live = m.on; this.channel = m.channel | 0; this.trim.to(db(m.gain)); this.setHum(m.hum); if (m.on) s.all(30); break;
            case 'file': this.file = m.data ? { data: m.data, pos: 0 } : null; if (m.data) s.all(30); break;
            case 'out': this.out.to(m.value * m.value * 1.6); break;
            case 'play': this.clock.start(m); break;
            case 'tempo': this.clock.bpm = m.bpm; break;
            case 'groove': this.clock.groove = m.groove; break;
            case 'halt': this.clock.reset(); s.all(90); break;
            case 'drums': this.clock.level = m.level; break;
            case 'loop': this.loop(m); break;
            case 'tuner': this.tuning = m.on ? new Float32Array(1024) : null; this.fill = 0; this.half = 0; break;
            case 'record': this.record(m.on); break;
            case 'sweep': this.sweep = { data: m.data, pos: 0, take: new Float32Array(m.data.length + m.tail), channel: m.channel | 0 }; break;
            case 'quality': if (m.os !== this.os) { this.os = m.os; this.slots.clear(); if (this.last) { this.amp = null; this.rig(this.last); } } break;
        }
    }
    event(e) {
        const s = this.sampler;
        if (e.off) { if (e.s === undefined) s.all(e.ms); else s.stop(e.s, e.ms); } else if (e.bend !== undefined) s.bend(e.s, e.bend); else if (e.vib !== undefined) s.vibrato(e.s, e.vib); else s.play(e);
    }
    rig(m) {
        this.last = m;
        const seen = new Set();
        const place = list => list.map(item => {
            seen.add(item.uid);
            let slot = this.slots.get(item.uid);
            if (!slot || slot.type !== item.type) this.slots.set(item.uid, slot = new Slot(this.fs, this.os, item)); else slot.set(item, false);
            return slot;
        });
        this.pre = place(m.pre); this.studio = place(m.post);
        for (const uid of this.slots.keys()) if (!seen.has(uid)) this.slots.delete(uid);
        if (!this.amp || this.amp.id !== m.amp.id) this.amp = new Amp(this.fs, this.os, m.amp.id);
        this.amp.set(m.amp.params);
        this.ampOn = m.amp.on; this.cabOn = m.cab.on; this.cabGain.to(m.cab.level ?? 1);
    }
    setHum(freq) {
        if (freq === this.humFreq) return;
        this.humFreq = freq;
        this.hum = freq ? [1, 2, 3, 4, 5, 6, 8, 10].map(k => new Biquad().set('notch', freq * k, 22 + k * 5, 0, this.fs)) : [];
    }
    loop(m) {
        const L = this.looper;
        if (m.buffers) L.give(m.buffers);
        if (m.level !== undefined) L.level = m.level;
        if (m.at) this.loopAt = m.at;
        if (m.do === 'press') L.press(this.clock.on && this.clock.groove); else if (m.do) L[m.do]();
    }
    record(on) {
        if (on) this.tape = { l: new Float32Array(8192), r: new Float32Array(8192), d: new Float32Array(8192), n: 0 };
        else if (this.tape) { this.flush(true); this.tape = null; }
    }
    flush(end) {
        const t = this.tape;
        this.post?.({ type: 'fita', l: t.l.slice(0, t.n), r: t.r.slice(0, t.n), d: t.d.slice(0, t.n), end });
        t.n = 0;
    }
    // Uma volta do áudio. inputs: canais da placa de som; outL/outR: saída.
    process(inputs, outL, outR) {
        const { l, r, di, fs } = this;
        if (this.sweep) return this.measure(inputs, outL, outR);
        l.fill(0);
        this.clock.advance();
        if (this.live) {
            const src = inputs && (inputs[this.channel] || inputs[0]);
            if (src) for (let i = 0; i < N; i++) l[i] = this.dcin.hp(src[i]) * this.trim.next();
            for (const h of this.hum) h.run(l, N);
        } else if (this.file) {
            const { data } = this.file;
            for (let i = 0; i < N; i++) { l[i] = data[this.file.pos] * this.trim.next(); if (++this.file.pos >= data.length) this.file.pos = 0; }
        } else this.sampler.render(l, N);
        let peak = 0;
        for (let i = 0; i < N; i++) { const a = Math.abs(l[i]); if (a > peak) peak = a; di[i] = l[i]; }
        this.peakIn = Math.max(this.peakIn, peak);
        if (this.tuning) this.listen(di);
        if (this.loopAt === 'inicio' && this.looper.state !== 'vazio') { r.set(l); for (let i = 0; i < N; i++) this.looper.tick(l, r, i); }
        else if (this.loopAt === 'inicio') this.looper.pos = 0;

        for (const s of this.pre) s.run(l, null, di);
        // Amplificador e caixa, com desvio sem estalo.
        const want = this.ampOn ? 1 : 0;
        if (this.amp && (want || this.ampMix > .001)) {
            if (this.ampMix !== want) this.dry.set(l);
            this.amp.process(l, N);
            if (this.ampMix !== want) {
                for (let i = 0; i < N; i++) { this.ampMix += (want - this.ampMix) * .005; l[i] = l[i] * this.ampMix + this.dry[i] * (1 - this.ampMix); }
                if (Math.abs(want - this.ampMix) < .002) this.ampMix = want;
            }
        }
        if (this.cabOn) {
            if (this.stereoIr) this.cab[1].process(l, r);
            this.cab[0].process(l, l);
            if (!this.stereoIr) r.set(l);
        } else r.set(l);
        for (let i = 0; i < N; i++) { const g = this.cabGain.next(); l[i] *= g; r[i] *= g; }
        for (const s of this.studio) s.run(l, r, di);
        if (this.loopAt === 'fim') for (let i = 0; i < N; i++) this.looper.tick(l, r, i);
        this.clock.render(l, r);

        // Limitador final: desce em 1 ms quando a soma passaria do teto. O que escapa
        // nesse tempo é arredondado, sem quina.
        for (let i = 0; i < N; i++) {
            const g = this.out.next();
            let a = l[i] * g, b = r[i] * g;
            const top = Math.max(Math.abs(a), Math.abs(b), 1e-9), need = top > .85 ? .85 / top : 1;
            this.gain += need < this.gain ? (need - this.gain) * 1000 / fs : (1 - this.gain) * 6 / fs;
            a = ceiling(a * this.gain); b = ceiling(b * this.gain);
            if (!(a > -1 && a < 1 && b > -1 && b < 1)) { a = b = 0; this.panic(); }
            outL[i] = a; outR[i] = b;
            const p = Math.max(Math.abs(a), Math.abs(b)); if (p > this.peakOut) this.peakOut = p;
        }
        if (this.tape) {
            const t = this.tape;
            t.l.set(outL, t.n); t.r.set(outR, t.n); for (let i = 0; i < N; i++) t.d[t.n + i] = di[i];
            t.n += N;
            if (t.n >= 8192) this.flush(false);
        }
        if (++this.count % 12 === 0 && this.post) {
            this.post({ type: 'medidor', in: this.peakIn, out: this.peakOut, gr: this.gain, heat: this.amp?.heat || 0, loop: this.looper.state, wait: !!this.looper.wait, at: this.looper.len ? this.looper.pos / this.looper.len : 0, secs: (this.looper.len || this.looper.pos) / fs, undo: !!this.looper.can, beat: this.clock.on ? this.clock.beat : null });
            this.peakIn = this.peakOut = 0;
        }
    }
    // Um valor inválido derruba filtros recursivos: remonta a cadeia e segue.
    panic() { this.gain = 1; this.slots.clear(); this.amp = null; if (this.last) this.rig(this.last); }
    listen(di) {
        // Metade da taxa basta para o afinador.
        for (let i = 0; i < N; i += 2) this.tuning[this.fill++] = .5 * (di[i] + di[i + 1]);
        if (this.fill >= 1024) { this.fill = 0; this.post?.({ type: 'afinar', data: this.tuning.slice() }); }
    }
    // Captura de IR: toca a varredura e grava o microfone, sem efeitos.
    measure(inputs, outL, outR) {
        const s = this.sweep, src = inputs && (inputs[s.channel] || inputs[0]);
        for (let i = 0; i < N; i++) {
            const k = s.pos + i;
            outL[i] = outR[i] = s.data[k] || 0;
            if (src && k < s.take.length) s.take[k] = src[i];
        }
        s.pos += N;
        if (s.pos >= s.take.length) { this.post?.({ type: 'varredura', take: s.take }); this.sweep = null; }
    }
}
