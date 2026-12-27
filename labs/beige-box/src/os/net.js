/**
 * Rede simulada.
 *
 * - Discada: linha a 49.333 bps ≈ 4,8 KB/s úteis. ADSL: 256 kbps = 32 KB/s teóricos,
 *   uns 29 KB/s úteis. A banda é dividida entre as transferências ativas.
 * - Pulsos (tarifa local de 2004, método multimedido): 1 pulso ao completar a ligação,
 *   o segundo num instante aleatório de 0 a 4 min e depois 1 a cada 4 min. Em horário
 *   reduzido (madrugada, sábado após as 14h, domingo e feriado) é pulso único.
 */
import { clamp } from './gfx.js?v=1';

export const PULSO = 0.147; // R$ por pulso
const CAP = { dial: 4800, adsl: 29000 };

export class Net {
    constructor(os) {
        this.os = os;
        this.mode = 'none';
        this.link = 'none';
        this.stage = null; // etapa da discagem, para a janela do discador
        this.jobs = [];
        this.rate = 0;
        this.t = 0;
        this.pulses = 0;
        this.fullPulses = 0;
        this.received = 0;
        this.noise = 1;
        this._sent = -1;
        this.offHook = false;
    }

    get online() {
        return this.mode !== 'none';
    }

    get cap() {
        return CAP[this.mode] || 0;
    }

    get label() {
        return { none: 'Desconectado', dial: 'Conexão discada (49.333 bps)', adsl: 'Banda larga ADSL (256 kbps)' }[this.mode];
    }

    /** Horário de pulso único: sábado das 14h às 6h de segunda e madrugadas até as 6h. */
    static cheap(d) {
        const wd = d.getDay();
        const h = d.getHours();
        return h < 6 || wd === 0 || (wd === 6 && h >= 14);
    }

    /** Baixa `bytes`; onStep(fração) a cada quadro e onEnd(ok) no fim. */
    get(bytes, onStep, onEnd, o = {}) {
        const job = { bytes, got: 0, onStep, onEnd, weight: 1, max: Infinity, wait: 0.12 + Math.random() * (this.mode === 'dial' ? 0.5 : 0.12), ...o };
        this.jobs.push(job);
        return job;
    }

    cancel(job) {
        const i = this.jobs.indexOf(job);
        if (i >= 0) this.jobs.splice(i, 1);
    }

    setLink(v) {
        if (this.link === v) return;
        this.link = v;
        if (v === 'adsl') {
            if (this.os.state === 'desktop' && this.mode === 'none' && !this.stage) this.connect('adsl');
        } else if (this.mode === 'adsl') this.drop('link');
    }

    connect(mode) {
        this.mode = mode;
        this.t = 0;
        this.received = 0;
        this.pulses = this.fullPulses = mode === 'dial' ? 1 : 0;
        this.next = Math.random() * 240;
        this.stage = null;
        this.os.onNet(true, mode);
    }

    /** why: 'user' | 'hook' | 'link' | 'power' */
    drop(why) {
        const was = this.mode;
        this.mode = 'none';
        this.stage = null;
        this.rate = 0;
        const jobs = this.jobs;
        this.jobs = [];
        for (const j of jobs) j.onEnd?.(false);
        this._push(0);
        if (was !== 'none' && why !== 'power') this.os.onNet(false, was, why);
    }

    setHook(off) {
        this.offHook = off;
        if (!off) return;
        if (this.mode === 'dial') {
            this.os.sound('modemHang');
            this.drop('hook');
        } else if (this.stage) this.failDial('hook');
    }

    /* ---------- discagem ---------- */

    dial(onStage) {
        this.onStage = onStage;
        this.stage = { t: 0, i: -1 };
        if (this.offHook) this.failDial('tone');
    }

    failDial(why) {
        this.stage = null;
        this.os.sound(why === 'hook' ? 'modemHang' : 'error');
        this.onStage?.('erro', why);
    }

    cancelDial() {
        if (!this.stage) return;
        this.stage = null;
        this.os.sound('modemHang');
    }

    _tickDial(dt) {
        const s = this.stage;
        s.t += dt;
        // [instante em s, texto, som]
        const steps = [
            [0, 'Abrindo a porta COM3…'],
            [0.7, 'Discando 0,1500-2004…', 'dialTones'],
            [2.8, 'Aguardando o provedor atender…'],
            [3.6, 'Negociando com o modem remoto (piiii… krrrshhh…)', 'modemHandshake'],
            [8.6, 'Verificando nome de usuário e senha…'],
            [9.6, 'Registrando o seu computador na rede…']
        ];
        while (s.i + 1 < steps.length && s.t >= steps[s.i + 1][0]) {
            s.i++;
            this.onStage?.(steps[s.i][1]);
            if (steps[s.i][2]) this.os.sound(steps[s.i][2]);
        }
        if (s.t > 10.4) {
            this.connect('dial');
            this.onStage?.('ok');
        }
    }

    tick(dt) {
        if (this.stage) this._tickDial(dt);
        if (this.mode === 'none') return;
        this.t += dt;
        if (this.mode === 'dial') {
            this.next -= dt;
            if (this.next <= 0) {
                this.next += 240;
                this.fullPulses++;
                if (!Net.cheap(this.os.now())) this.pulses++;
            }
        }
        // ruído de linha: passeio aleatório suave em torno da banda nominal
        const amp = this.mode === 'dial' ? 0.35 : 0.12;
        this.noise = clamp(this.noise + (Math.random() - 0.5) * dt * 4 * amp, 1 - amp, 1);
        const live = [];
        for (const j of this.jobs) {
            if (j.wait > 0) j.wait -= dt;
            else if (!j.paused) live.push(j);
        }
        let total = 0;
        let left = this.cap * this.noise;
        let w = live.reduce((s, j) => s + j.weight, 0);
        for (const j of live.sort((a, b) => a.max / a.weight - b.max / b.weight)) {
            const r = Math.min(j.max, (left * j.weight) / w);
            left -= r;
            w -= j.weight;
            j.rate = r;
            j.got = Math.min(j.bytes, j.got + r * dt * (j.boost || 1));
            total += r;
        }
        this.received += total * dt;
        this.rate += (total - this.rate) * Math.min(1, dt * 6);
        for (const j of live) {
            j.onStep?.(j.got / j.bytes);
            if (j.got >= j.bytes) {
                this.cancel(j);
                j.onEnd?.(true);
            }
        }
        this._push(this.rate < 40 ? 0 : this.rate);
    }

    _push(v) {
        v = Math.round(v / 100) * 100;
        if (v === this._sent) return;
        this._sent = v;
        this.os.hooks.net?.(v);
        if (this.os.wm) this.os.wm.bar.dirty = true;
    }
}
