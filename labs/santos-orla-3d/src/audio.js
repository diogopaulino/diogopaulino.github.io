/** Paisagem estéreo. Gravações locais, carregadas depois do primeiro gesto.
 * O áudio procedural continua disponível offline se uma faixa falhar.
 * Fontes e licenças em assets/audio/creditos.txt.
 */
import { Ambiente } from './ambiente.js';
import { FROTA } from './frota.js';
import { ZONES, shoreline, platformAt, onIsland, unwarpZ } from './config.js';
import { palmasShore } from './palmas.js';

const unit = (x) => Math.max(0, Math.min(1, x));

export class OrlaAudio {
    constructor() {
        this.enabled = true;
        this.volume = 0.65;
        this.layers = {};
        this.lastStep = -1;
        this.mixAt = 0;
        this.street = new Ambiente(this);
    }

    init() {
        if (this.ctx) return this.resume();
        try {
            const ctx = this.ctx = new AudioContext();
            this.master = ctx.createGain();
            this.master.gain.value = 0;
            this.master.connect(ctx.destination);
            this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
            const data = this.noise.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            for (const [name, freq] of Object.entries({
                waves: 950, city: 190, birds: 0, 'summer-night': 0, wind: 390, 'coffee-shop': 0, tires: 600, passing: 450, rain: 2400
            })) this._layer(name, freq);
            this.started = true;
            this.resume();
        } catch { this.ctx = null; }
    }

    suspend() {
        this.ctx?.suspend().catch(() => {});
    }

    resume() {
        this.ctx?.resume().catch(() => {});
    }

    _layer(name, freq) {
        const ctx = this.ctx;
        const level = ctx.createGain();
        level.gain.value = 0;
        const pan = ctx.createStereoPanner();
        level.connect(pan).connect(this.master);
        const layer = this.layers[name] = { level: level.gain, pan: pan.pan };
        if (freq) {
            const pad = ctx.createBufferSource();
            pad.buffer = this.noise;
            pad.loop = true;
            const filter = layer.filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = freq;
            filter.Q.value = 0.7;
            const fade = ctx.createGain();
            fade.gain.value = 0.45;
            pad.connect(filter).connect(fade).connect(level);
            pad.start(0, Math.random() * 2);
            layer.pad = pad;
            layer.fade = fade;
        }
        if (name === 'tires' || name === 'passing' || name === 'rain') return;
        const file = new URL('../assets/audio/' + name + '.mp3', import.meta.url);
        fetch(file).then((res) => {
            if (!res.ok) throw new Error(name);
            return res.arrayBuffer();
        }).then((bytes) => ctx.decodeAudioData(bytes)).then((buffer) => {
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            const gain = ctx.createGain();
            gain.gain.value = 0;
            gain.gain.setTargetAtTime(1, ctx.currentTime, 0.32);
            source.connect(gain).connect(level);
            source.start();
            layer.pad?.stop(ctx.currentTime + 1.5);
            layer.fade?.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
            layer.source = source;
        }).catch(() => { /* mantém o ruído filtrado, sem interromper o passeio */ });
    }

    // Transientes independentes por pé. Ataque do calcanhar seguido de atrito
    // ou respingo. A defasagem de π corresponde aos dois apoios de cada passada.
    _step(freq, length, amp, side, delay = 0) {
        const ctx = this.ctx;
        const src = ctx.createBufferSource();
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        const pan = ctx.createStereoPanner();
        const t = ctx.currentTime + delay;
        src.buffer = this.noise;
        f.type = 'bandpass';
        f.frequency.value = freq * (0.89 + Math.random() * 0.22);
        f.Q.value = 0.75;
        pan.pan.value = side * 0.18;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + length);
        src.connect(f).connect(g).connect(pan).connect(this.master);
        src.start(t, Math.random() * 2);
        src.stop(t + length + 0.02);
    }

    /** Mordida crocante ou gole. */
    munch(drink) {
        if (!this.live) return;
        if (drink) for (let i = 0; i < 3; i++) this._step(420 + i * 90, 0.07, 0.14, 0, i * 0.13);
        else for (let i = 0; i < 4; i++) this._step(1700 + Math.random() * 1500, 0.045, 0.2, Math.random() - 0.5, i * 0.11 + Math.random() * 0.03);
    }

    /** Troco no balcão. */
    coin() {
        if (!this.live) return;
        const t = this.ctx.currentTime;
        this._tone('sine', 2350, t, 0.12, 0.05);
        this._tone('sine', 3130, t + 0.07, 0.22, 0.045);
    }

    /**
     * Gritos da multidão depois do tiro: `n` pessoas por perto, no máximo quatro vozes de cada vez.
     * Voz = dente de serra de 430 a 950 Hz, que sobe e cai, com vibrato de 6 a 9 Hz, passada por dois
     * formantes de vogal aberta (~1 e ~2,7 kHz) e um sopro de ruído.
     */
    screams(n) {
        const ctx = this.ctx;
        if (!ctx || !this.live || !n || ctx.currentTime < (this.nextScream || 0)) return;
        this.nextScream = ctx.currentTime + 1.1;
        const voices = Math.min(4, 1 + Math.floor(n / 4));
        for (let i = 0; i < voices; i++) {
            const t = ctx.currentTime + 0.18 + i * 0.2 + Math.random() * 0.35, dur = 0.45 + Math.random() * 0.7;
            const f0 = 430 + Math.random() * 520, out = ctx.createGain(), pan = ctx.createStereoPanner(), osc = ctx.createOscillator(), wob = ctx.createOscillator(), depth = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(f0 * 0.8, t);
            osc.frequency.linearRampToValueAtTime(f0 * 1.15, t + dur * 0.25);
            osc.frequency.linearRampToValueAtTime(f0 * 0.72, t + dur);
            wob.frequency.value = 6 + Math.random() * 3;
            depth.gain.value = f0 * 0.035;
            wob.connect(depth).connect(osc.frequency);
            const peak = 0.05 + Math.random() * 0.05;
            out.gain.setValueAtTime(0, t);
            out.gain.linearRampToValueAtTime(peak, t + 0.05);
            out.gain.setValueAtTime(peak, t + dur * 0.55);
            out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            for (const [hz, q, k] of [[1050, 5, 1], [2700, 7, 0.55]]) {
                const f = ctx.createBiquadFilter(), g = ctx.createGain();
                f.type = 'bandpass';
                f.frequency.value = hz * (0.92 + Math.random() * 0.16);
                f.Q.value = q;
                g.gain.value = k * 2.2;
                osc.connect(f).connect(g).connect(out);
            }
            pan.pan.value = Math.random() * 1.6 - 0.8;
            out.connect(pan).connect(this.master);
            osc.start(t);
            wob.start(t);
            osc.stop(t + dur + 0.05);
            wob.stop(t + dur + 0.05);
            this._step(2100, dur * 0.7, peak * 0.5, 0, t - ctx.currentTime);
        }
    }

    _tone(type, freq, start, dur, peak, filterHz = 0) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, start);
        g.gain.linearRampToValueAtTime(peak, start + 0.015);
        g.gain.setValueAtTime(peak, start + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        let node = osc;
        if (filterHz) {
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = filterHz;
            osc.connect(f);
            node = f;
        }
        node.connect(g);
        g.connect(this.master);
        osc.start(start);
        osc.stop(start + dur + 0.05);
    }

    /** Motor de quatro cilindros, quatro tempos: dois pulsos de escape por
     * volta. As trocas baixam a rotação, a carga abre o filtro. Só cria o
     * oscilador no primeiro embarque e reaproveita a mesma voz nas trocas. */
    engine(car, t) {
        if (!this.motor && !car) return;
        if (!this.motor) {
            const osc = this.ctx.createOscillator();
            const filter = this.ctx.createBiquadFilter();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            filter.type = 'lowpass';
            gain.gain.value = 0;
            osc.connect(filter).connect(gain).connect(this.master);
            osc.start();
            this.motor = { osc, filter, gain };
        }
        const { osc, filter, gain } = this.motor;
        if (!car) {
            if (this.running) gain.gain.setTargetAtTime(0, t, 0.06);
            this.running = false;
            return;
        }
        this.running = true;
        const type = car.boat ? null : FROTA[car.kind];
        const quiet = type?.electric;
        const speed = Math.abs(car.v);
        const gear = speed < 7 ? 1 : speed < 14 ? 0.58 : speed < 21 ? 0.36 : 0.25;
        const rpm = (850 + speed * 415 * gear + 22 * Math.sin(t * 7)) * (type?.voice ?? 1);
        const load = car.brake ? 0.1 : unit(speed / 12);
        osc.frequency.setTargetAtTime(rpm / 30, t, 0.09);
        filter.frequency.setTargetAtTime((125 + load * 210) * (quiet ? 2.4 : Math.max(1, type?.voice ?? 1)), t, 0.12);
        gain.gain.setTargetAtTime(quiet ? load * 0.022 : 0.065 + load * 0.047, t, 0.07);
    }

    shot() {
        if (!this.started || !this.enabled || this.ctx.state !== 'running') return;
        // Estalo, corpo grave e dois ecos nos prédios da avenida.
        this._step(3100, 0.03, 0.95, 0);
        this._step(1200, 0.075, 0.9, 0.1);
        this._step(150, 0.24, 1.7, 0);
        this._step(700, 0.3, 0.26, -0.9, 0.09);
        this._step(480, 0.55, 0.13, 0.9, 0.24);
    }

    get live() { return this.started && this.enabled && this.ctx.state === 'running'; }

    /** Sopro de esforço no treino; mais forte quando o fôlego acaba. */
    effort(tired) {
        if (!this.live) return;
        this._step(820, 0.34, 0.1 + 0.12 * tired, 0);
        this._step(340, 0.2, 0.08 + 0.1 * tired, 0, 0.05);
    }

    /** Skate: batida do tail, rodas no chão, remada e metal no corrimão. */
    board(kind, hard = 0.5) {
        if (!this.live) return;
        if (kind === 'pop') { this._step(1900, 0.045, 0.7, 0); this._step(420, 0.09, 0.6, 0); }
        else if (kind === 'land') { this._step(260, 0.12, 0.5 + hard, 0); this._step(1500, 0.05, 0.3 + 0.4 * hard, 0.3, 0.012); this._step(1300, 0.05, 0.25 + 0.3 * hard, -0.3, 0.04); }
        else if (kind === 'push') this._step(620, 0.16, 0.16, 0.6);
        else if (kind === 'flip') this._step(2600, 0.05, 0.12, 0.2);
        else if (kind === 'catch') this._step(1100, 0.05, 0.32, 0);
        else if (kind === 'grind') { this._step(3600, 0.12, 0.5, 0); this._step(900, 0.1, 0.4, 0); }
        else this._step(2900, 0.11, 0.17, Math.random() - 0.5);
    }

    /** Clique da catraca ao fisgar, boia ou peixe voltando ao mar. */
    fishing(kind, distance, pan) {
        if (!this.live || distance >= 18) return;
        const side = Math.max(-1, Math.min(1, pan));
        const k = (1 - distance / 18) ** 2;
        if (kind === 'reel') {
            for (let i = 0; i < 4; i++) this._step(3800 + i * 165, .029, .085 * k, side, i * .042);
            return;
        }
        const gain = (kind === 'fish' ? .34 : .13) * k;
        this._step(730, .13, gain, side);
        this._step(3130, .22, gain * .62, side, .027);
    }

    /** Água: remada, mergulho, borda na crista e caldo. */
    water(kind) {
        if (!this.live) return;
        if (kind === 'stroke') { this._step(900, 0.2, 0.1, 0.4); this._step(2600, 0.14, 0.05, 0.4, 0.05); }
        else if (kind === 'hit') { this._step(1500, 0.34, 0.42, 0); this._step(3400, 0.5, 0.26, 0, 0.06); }
        else if (kind === 'enter') { this._step(520, 0.4, 0.4, 0); this._step(2200, 0.45, 0.2, 0, 0.08); }
        else { this._step(240, 0.9, 1, 0); this._step(1100, 1.1, 0.5, 0, 0.05); }
    }

    /** Porta de carro: batida grave da chapa e o estalo da fechadura. */
    door() {
        if (!this.live) return;
        this._step(150, 0.16, 1.1, -0.4);
        this._step(1500, 0.05, 0.4, -0.4, 0.02);
    }

    /** Bala na lataria. */
    clank() {
        if (!this.live) return;
        this._step(2600, 0.05, 0.6, 0.2, 0.02);
        this._step(900, 0.09, 0.42, 0.2, 0.02);
    }

    /** Borracha perfurada. Só o primeiro furo solta a pressão da roda. */
    tyre(air) {
        if (!this.live) return;
        this._step(165, .075, .8, 0);
        if (air) this._step(3500, .63, .22, .1, .02);
    }

    /** Laminado retém os fragmentos. No temperado, os grãos chegam ao chão após a queda. */
    glass(kind, height = 1.1) {
        if (!this.live) return;
        if (kind === 'trinca') {
            this._step(1750, 0.06, 0.74, 0);
            this._step(4300, 0.08, 0.36, 0, 0.012);
            return;
        }
        this._step(3400, 0.12, 0.9, 0);
        const drop = Math.sqrt(2 * Math.max(0.1, height) / 9.81);
        for (let i = 0; i < 6; i++) this._step(4200 + 700 * (i % 3), 0.07, 0.26 - i * 0.03, i % 2 ? 0.5 : -0.5, drop + i * 0.043);
    }

    /** Alarme de carro: dois tons por 7 s. */
    alarm() {
        if (!this.live) return;
        try {
            for (let i = 0; i < 14; i++) this._tone('square', i % 2 ? 1180 : 860, this.ctx.currentTime + 0.05 + i * 0.5, 0.42, 0.035, 2600);
        } catch { /* sem som */ }
    }

    /** Batida seca seguida do contato das peças com o piso. O som chega
     * do lado atingido. Limita impulsos simultâneos de mesas e cadeiras. */
    furniture(type, speed, distance, pan) {
        if (!this.live || distance > 32 || this.ctx.currentTime < this.nextFurniture) return;
        this.nextFurniture = this.ctx.currentTime + .085;
        const k = (.25 + .75 * unit(speed / 15)) / (1 + distance / 9);
        const side = Math.max(-1, Math.min(1, pan));
        const cart = type === 'carrinho' || type === 'reboque';
        const wood = type === 'banco';
        const concrete = type === 'lixeira';
        this._step(wood ? 540 : concrete ? 190 : cart ? 1350 : 740, .12, .85 * k, side);
        this._step(wood ? 350 : concrete ? 160 : cart ? 610 : 880, .16, .63 * k, side, cart ? .54 : .42);
        if (speed < 7 || !(concrete || cart || wood)) return;
        for (let i = 0; i < 3; i++) this._step((cart ? 2360 : wood ? 1140 : 1780) + 397 * i,
            .09 - i * .012, .33 * k / (1 + i), side, .47 + .15 * i - .016 * i * i);
    }

    bump(speed) {
        if (!this.started || !this.enabled || this.ctx.state !== 'running') return;
        const amp = unit(speed / 12);
        this._step(110, 0.32, 1.6 * amp, 0);
        this._step(980, 0.15, 0.42 * amp, 0, 0.015);
    }

    /** Golpe que pegou: estalo seco, massa grave e pano. No braço de quem defende, só o grave. */
    blow(hard, foot = false, guard = false) {
        if (!this.live) return;
        this._step(foot ? 95 : 130, 0.13 + 0.06 * hard, (guard ? 0.5 : 1.15) * (0.5 + hard * 0.7), 0);
        if (guard) return this._step(620, 0.06, 0.22, 0);
        this._step(foot ? 520 : 900, 0.05, 0.55 * (0.4 + hard), 0, 0.004);
        this._step(2300, 0.028, 0.3 * hard, 0, 0.002);
    }

    /** Golpe no vazio. */
    whiff(foot = false) {
        if (!this.live) return;
        this._step(foot ? 420 : 640, 0.15, 0.12, 0);
    }

    /** Buzina de carro a d metros do visitante. */
    honk(d = 10) {
        if (!this.started || !this.enabled || this.ctx.state !== 'running') return;
        try {
            const t = this.ctx.currentTime + 0.02;
            const amp = 0.07 / (1 + d / 12);
            this._tone('square', 415, t, 0.32, amp, 1800);
            this._tone('square', 523, t, 0.32, amp * 0.8, 1800);
        } catch { /* sem som */ }
    }

    /** Sino curto ao descobrir um ponto do roteiro (arpejo maior). */
    chime(final = false) {
        if (!this.started || !this.enabled || this.ctx.state !== 'running') return;
        try {
            const t = this.ctx.currentTime + 0.02;
            const notes = final ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77];
            notes.forEach((f, i) => this._tone('sine', f, t + i * 0.11, 0.9, 0.08));
        } catch { /* sem som */ }
    }

    /** Marcha de retreta: melodia em oitavas, tuba no tempo e acorde no contratempo. */
    concert() {
        if (!this.started || !this.enabled || this.ctx.state !== 'running') return;
        const hz = n => 440 * 2 ** ((n - 69) / 12);
        const beat = 60 / 104;
        const t0 = this.ctx.currentTime + 1.1;
        const line = [[65, 1], [69, .5], [72, .5], [77, 1.5], [76, .5], [74, 1], [72, 1], [69, 2], [70, 1], [74, .5], [77, .5], [79, 1.5], [77, .5], [76, 1], [74, 1], [72, 2],
            [65, 1], [69, .5], [72, .5], [81, 1.5], [79, .5], [77, 1], [74, 1], [70, 1], [72, 1], [69, 1], [67, 1], [65, 3]];
        const bass = [41, 41, 46, 41, 46, 43, 48, 48, 41, 41, 46, 46, 46, 41, 48, 41];
        let at = 0;
        try {
            for (const [n, d] of line) {
                this._tone('sawtooth', hz(n), t0 + at * beat, d * beat * 1.05, .05, 1900);
                this._tone('triangle', hz(n - 12), t0 + at * beat, d * beat * 1.05, .05);
                at += d;
            }
            for (let i = 0; i * 2 < at; i++) {
                this._tone('sawtooth', hz(bass[i % 16]), t0 + i * 2 * beat, beat * .8, .07, 500);
                for (const n of [12, 16, 19]) this._tone('sawtooth', hz(bass[i % 16] + n), t0 + (i * 2 + 1) * beat, beat * .35, .018, 1500);
            }
        } catch { /* sem som */ }
    }

    setEnabled(on) {
        this.enabled = on;
        if (this.master) this.master.gain.setTargetAtTime(on ? this.volume : 0, this.ctx.currentTime, 0.05);
    }

    setVolume(v) {
        this.volume = v;
        if (this.master && this.enabled) {
            this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
        }
    }

    /** Sirene e rotor compartilham o barramento do mundo. A modulação roda
     * no relógio do áudio, inclusive em celulares que desenham poucos quadros.
     * Só a viatura mais próxima é audível para não somar cinco sirenes. */
    patrolMix(state, eye, pan, t) {
        if (!this.sirens && !state?.level) return;
        const ctx = this.ctx;
        if (!this.sirens) {
            const channel = () => {
                const gain = ctx.createGain();
                const balance = ctx.createStereoPanner();
                gain.gain.value = 0;
                gain.connect(balance).connect(this.master);
                return { gain, balance };
            };
            const patrol = channel();
            const sweep = ctx.createOscillator();
            const range = ctx.createGain();
            const carrier = ctx.createOscillator();
            carrier.type = 'triangle';
            carrier.frequency.value = 875;
            carrier.connect(patrol.gain);
            range.gain.value = 265;
            sweep.connect(range).connect(carrier.frequency);
            sweep.start();
            carrier.start();
            const rotor = channel();
            const fan = ctx.createOscillator();
            fan.frequency.value = 18;
            const flutter = ctx.createGain();
            flutter.gain.value = 0.85;
            const air = ctx.createBufferSource();
            air.buffer = this.noise;
            air.loop = true;
            const muffler = ctx.createBiquadFilter();
            muffler.type = 'lowpass';
            muffler.frequency.value = 210;
            const chop = ctx.createGain();
            fan.connect(flutter).connect(chop.gain);
            air.connect(muffler).connect(chop).connect(rotor.gain);
            fan.start();
            air.start();
            this.sirens = { patrol, sweep, carrier, rotor };
        }
        const { patrol, sweep, carrier, rotor } = this.sirens;
        let near = null;
        let distance = 160;
        if (state?.level) for (const c of state.patrols) {
            if (c.off || !c.responding) continue;
            const d = Math.hypot(c.x - eye.x, c.z - eye.z);
            if (d < distance) { near = c; distance = d; }
        }
        if (near) {
            const dx = near.x - eye.x;
            const dz = near.z - eye.z;
            // Correção Doppler na direção radial da viatura em relação ao ouvinte.
            const radial = (near.dir * near.v * dx) / Math.max(1, distance);
            carrier.frequency.setTargetAtTime(875 * 343 / (343 + radial), t, 0.15);
            sweep.frequency.setTargetAtTime(distance < 21 ? 2.85 : 0.48, t, 0.10);
            patrol.balance.pan.setTargetAtTime(pan(dx, dz), t, 0.10);
        }
        patrol.gain.gain.setTargetAtTime(0.105 * (1 - distance / 160) ** 2, t, 0.12);
        const h = state?.level && state.heli;
        const power = h ? unit(1 - Math.hypot(h.x - eye.x, h.z - eye.z) / 180) : 0;
        rotor.gain.gain.setTargetAtTime(power * 0.75, t, 0.25);
        if (h) rotor.balance.pan.setTargetAtTime(pan(h.x - eye.x, h.z - eye.z), t, 0.18);
    }

    update(player, camera, night, parts, walking, police, rain = 0) {
        if (!this.started || !this.enabled || this.ctx.state !== 'running') return;
        const t = this.ctx.currentTime;
        // as faixas (areia, jardim, pista) são as do corte canônico; a posição real só entra na distância
        const { x, cz: z, riding } = player;
        // Um teleporte mede milhares de m/s num quadro: sem teto, vento e pneu estouram o alto-falante.
        const speed = Math.min(60, player.speed);
        const beach = shoreline(x);
        const foot = Math.floor(player.phase / Math.PI + 0.5);
        if (walking && !player.vehicle && !riding && speed > 0.3 && foot !== this.lastStep) {
            const side = foot % 2 ? 1 : -1;
            const isle = onIsland(z);
            const slab = !isle && platformAt(x, z);
            const water = !slab && !isle && z > beach - 1.5;
            const soft = !slab && (z > ZONES.wall || (z > 7 && z < 40));
            this._step(140, 0.14, soft ? 0.20 : 0.46, side);
            this._step(water ? 3100 : soft ? 1600 : 930, water ? 0.48 : soft ? 0.29 : 0.16,
                water ? 0.24 : soft ? 0.11 : 0.14, side, 0.035);
        }
        this.lastStep = foot;
        if (t < this.mixAt) return;
        this.mixAt = t + 0.08;
        this.engine(walking && player.vehicle, t);
        const eye = camera.position;
        const ez = unwarpZ(eye.x, eye.z);
        const right = camera.matrixWorld.elements;
        const pan = (dx, dz) => (dx * right[0] + dz * right[2]) / Math.max(1, Math.hypot(dx, dz));
        this.patrolMix(police, eye, pan, t);
        const height = unit(1 - (eye.y - 6) / 95);
        const mix = (name, level, direction = 0) => {
            const l = this.layers[name];
            l.level.setTargetAtTime(level, t, 0.26);
            l.pan.setTargetAtTime(direction, t, 0.16);
        };
        const isle = onIsland(ez);
        const surf = 1 / (1 + (isle ? palmasShore(eye.x, eye.z) : Math.abs(shoreline(eye.x) - ez)) / 24);
        const road = 1 / (1 + Math.abs(ez + 16) / 13);
        const garden = isle ? 1 : unit(1 - Math.abs(ez - 23) / 54) * height;
        let nearest = 19, dir = 0;
        for (const k of parts.kiosks || []) {
            const dx = k.x - eye.x, dz = k.z - eye.z;
            const d = Math.hypot(dx, dz);
            if (d < nearest) { nearest = d; dir = pan(dx, dz); }
        }
        mix('waves', 0.10 + 0.8 * surf * height, 0.46 * pan(0, shoreline(eye.x) - ez));
        mix('city', road * (0.54 - night * 0.29) * height, 0.52 * pan(0, -16 - ez));
        // Pneus dos carros em movimento. Posiciona o som mais próximo no
        // campo estéreo e desloca o filtro pela velocidade radial (Doppler).
        let weight = 0, side = 0, doppler = 1;
        for (const car of parts.traffic?.cars || []) {
            const dx = car.x - eye.x, dz = car.z - eye.z; // z real da faixa naquele x
            const d = Math.max(1, Math.hypot(dx, dz, eye.y - 3));
            const power = unit(car.v / 12) * unit(1 - d / 23) ** 2;
            if (power <= weight) continue;
            weight = power;
            side = pan(dx, dz);
            doppler = 343 / (343 + car.lane.dir * car.v * dx / d);
        }
        mix('passing', weight * 0.42, side * 0.88);
        this.layers.passing.filter.frequency.setTargetAtTime(820 * doppler, t, 0.08);
        mix('rain', rain * (player.vehicle && !player.vehicle.boat ? .19 : .32) * height);
        mix('wind', 0.044 + .11 * rain + (1 - height) * 0.12 + speed * 0.016);
        mix('birds', 0.20 * (1 - rain) * garden * (1 - night), 0.25 * pan(0, 23 - ez));
        mix('summer-night', 0.14 * garden * night);
        const sea = isle ? palmasShore(eye.x, eye.z) : shoreline(eye.x) - ez;
        const voices = this.street.update(t, 0.08, { sea, seaPan: pan(0, sea), height, night, rain, x: eye.x, life: parts.life, eye, pan });
        const bar = height * (1 - nearest / 19) ** 2 * 0.42;
        mix('coffee-shop', Math.max(bar, voices * 0.26 * (1 - 0.7 * rain)), bar > voices * 0.26 ? dir * 0.8 : 0);
        mix('tires', player.vehicle && !player.vehicle.boat && walking ? unit(speed / 18) * (0.42 + rain * .19) : riding && walking && !player.sea?.on ? player.skate?.on && (player.skate.air || player.skate.grind) ? 0 : unit(speed / 6) * (player.skate?.on ? 0.5 : 0.32) : 0);
        this.layers.tires.filter.frequency.setTargetAtTime(300 + speed * 92, t, 0.08);
        if (riding && !player.skate?.on && !player.sea?.on && walking && speed > 1.4 && t >= (this.clickAt || 0)) {
            this._step(3800, 0.045, 0.036, 1);
            this.clickAt = t + 0.56 / speed;
        }
    }
}
