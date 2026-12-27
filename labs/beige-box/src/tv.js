/**
 * Televisor de tubo: antena (7 canais), entrada AV com o console NEXUS 2, OSD e
 * efeitos de ligar, desligar e trocar de canal. Só desenha em `canvas` (640×480).
 */
import { W, H, clamp, easeOut, makeCanvas, noise, osd, pad2, smooth } from './tv/draw.js?v=1';
import { distantSignal, testCard } from './tv/signal.js?v=1';
import { news } from './tv/news.js?v=1';
import { clips } from './tv/clips.js?v=1';
import { toon } from './tv/toon.js?v=1';
import { shop } from './tv/shop.js?v=1';
import { noir } from './tv/noir.js?v=1';
import { Nexus } from './tv/nexus.js?v=1';

const CHANNELS = [
    { num: 2, make: distantSignal }, { num: 4, make: testCard }, { num: 5, make: news }, { num: 7, make: clips },
    { num: 9, make: toon }, { num: 11, make: shop }, { num: 13, make: noir }
];
const ON_TIME = 1.1, OFF_TIME = 0.55, ZAP_TIME = 0.34, OSD_TIME = 2.6;

export class Television {
    constructor({ hooks = {} } = {}) {
        this.hooks = hooks;
        this.canvas = makeCanvas(W, H);
        this.g = this.canvas.getContext('2d');
        this.g.fillStyle = '#000'; this.g.fillRect(0, 0, W, H);
        this.on = false;
        this.input = 'antena';
        this.index = 2;
        this.volume = 12;
        this.beat = null;   // 0..1, atribuído pelo player do quarto
        this.track = null;  // id de TRACKS tocando, usado nos créditos do canal de clipes
        this.programs = new Map();
        this.time = 0;
        this.acc = 0;
        this.power = 0;     // relógio do efeito de ligar/desligar
        this.powering = 0;  // 1 ligando, -1 desligando
        this.zapT = 0;
        this.osdT = 0;
        this.volT = 0;
        this.beatSeen = null; this.beatAge = 99;
        this.staticOn = false;
        this.cost = 0;      // média móvel do custo de pintura, em ms
        this.console = new Nexus({ sound: (n, o) => this.hooks.sound?.(n, o), rumble: ms => this.hooks.rumble?.(ms) });
    }

    get channel() { return CHANNELS[this.index].num; }
    set channel(n) { this.setChannel(n); }
    get channels() { return CHANNELS.map(c => c.num); }
    /** Verdadeiro enquanto um jogo aceita comandos (inclusive em pausa ou no menu do jogo). */
    get playing() { return this.on && this.powering >= 0 && this.input === 'av' && this.console.inGame; }

    togglePower() {
        this.on = !this.on;
        this.powering = this.on ? 1 : -1;
        this.power = 0;
        this.hooks.sound?.(this.on ? 'tvOn' : 'tvOff');
        if (this.on) this.osdT = OSD_TIME + ON_TIME;
        this.console.setVisible(this.on && this.input === 'av');
        this.syncStatic();
    }

    nextChannel(dir = 1) {
        if (!this.on) return;
        if (this.input === 'av') return this.setInput('antena');
        this.index = (this.index + Math.sign(dir || 1) + CHANNELS.length) % CHANNELS.length;
        this.zap();
    }

    setChannel(n) {
        const i = CHANNELS.findIndex(c => c.num === +n);
        if (i < 0) return false;
        const changed = i !== this.index || this.input === 'av';
        this.index = i; this.input = 'antena'; this.console.setVisible(false);
        if (this.on && changed) this.zap();
        return true;
    }

    setInput(input) {
        const next = input === 'av' ? 'av' : 'antena';
        if (next === this.input) { this.osdT = OSD_TIME; return; }
        this.input = next;
        this.console.setVisible(this.on && next === 'av');
        if (this.on) this.zap(); else this.syncStatic();
    }

    setVolume(v) { this.volume = clamp(Math.round(v), 0, 20); this.volT = 2; }
    changeVolume(d) { this.setVolume(this.volume + d); }

    toggleConsole() {
        this.console.toggle();
        if (this.console.on && this.input !== 'av') this.setInput('av');
        this.console.setVisible(this.on && this.input === 'av');
    }

    setDisc(game) { this.console.setDisc(game || null); }
    pad(button, pressed) { if (this.on && this.input === 'av') this.console.pad(button, !!pressed); }

    zap() {
        this.zapT = ZAP_TIME; this.osdT = OSD_TIME;
        this.hooks.sound?.('zap');
        this.syncStatic();
    }

    syncStatic() {
        const want = this.on && this.input === 'antena' && this.channel === 2;
        if (want !== this.staticOn) { this.staticOn = want; this.hooks.sound?.('static', { on: want }); }
    }

    /** Avança e repinta. Programas a 30 fps, jogos a 60. Devolve true se o canvas mudou. */
    update(dt) {
        dt = clamp(dt, 0, 0.25);
        // Com a TV desligada ou na antena, o console segue ligado, mas parado.
        if (!this.on && !this.powering) return false;
        this.acc += dt;
        // Se o jogo pesar demais para a máquina, cai para 30 fps em vez de engasgar o quarto.
        const min = this.input === 'av' && this.console.fast && this.cost < 9 ? 1 / 61 : 1 / 31;
        if (this.acc < min) return false;
        const step = Math.min(this.acc, 0.1);
        this.acc = 0;
        this.time += step;

        if (this.beat === this.beatSeen) this.beatAge += step; else { this.beatSeen = this.beat; this.beatAge = 0; }

        const g = this.g, t0 = performance.now();
        if (this.powering) return this.drawPower(step);
        this.drawContent(g, step);
        this.drawOverlay(g, step);
        this.cost += (performance.now() - t0 - this.cost) * 0.04;
        return true;
    }

    drawContent(g, dt) {
        g.save();
        if (this.input === 'av') {
            if (this.console.on) { this.console.update(dt); this.console.draw(g); }
            else {
                g.fillStyle = '#1418b8'; g.fillRect(0, 0, W, H);
                osd(g, 'SEM SINAL', W / 2, 216, { align: 'center', color: '#fff', shadow: 'rgba(0,0,40,.6)', scale: 5 });
            }
        } else {
            const def = CHANNELS[this.index];
            let prog = this.programs.get(def.num);
            if (!prog) this.programs.set(def.num, prog = { view: def.make(), t: 0 });
            prog.t += dt;
            this.env = { beat: this.beat, beatIdle: this.beatAge > 2, track: this.track };
            prog.view.draw(g, prog.t, this.env, dt);
        }
        g.restore();
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    drawOverlay(g, dt) {
        if (this.zapT > 0) {
            // Ruído forte que cede, com a imagem rasgando na vertical (perda de sincronismo).
            const k = this.zapT / ZAP_TIME, off = Math.round(k * k * 170);
            if (this.input === 'antena') {
                g.drawImage(this.canvas, 0, off); g.fillStyle = '#000'; g.fillRect(0, 0, W, off);
                noise(g, clamp(k * 1.7));
            } else { g.fillStyle = `rgba(0,0,0,${clamp(k * 1.6)})`; g.fillRect(0, 0, W, H); }
            this.zapT -= dt;
        }
        if (this.osdT > 0) {
            this.osdT -= dt;
            osd(g, this.input === 'av' ? 'AV 1' : `CANAL ${pad2(this.channel)}`, 600, 34, { align: 'right', scale: 5 });
        }
        if (this.volT > 0) {
            this.volT -= dt;
            osd(g, this.volume ? 'VOLUME' : 'MUDO', 44, 396, { scale: 3 });
            for (let i = 0; i < 20; i++) {
                g.fillStyle = 'rgba(0,30,0,.75)'; g.fillRect(46 + i * 27.6, 426, 20, 22);
                g.fillStyle = i < this.volume ? '#35ff5a' : 'rgba(53,255,90,.22)'; g.fillRect(44 + i * 27.6, i < this.volume ? 424 : 432, 20, i < this.volume ? 22 : 6);
            }
        }
    }

    drawPower(dt) {
        const g = this.g;
        this.power += dt;
        this.buf ||= makeCanvas(W, H);
        const b = this.buf.getContext('2d');
        if (this.powering > 0) {
            const t = this.power / ON_TIME;
            if (t >= 1) { this.powering = 0; this.drawContent(g, dt); this.drawOverlay(g, dt); return true; }
            this.drawContent(b, dt); this.drawOverlay(b, dt);
            g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
            // O feixe abre primeiro na horizontal, depois na vertical; o brilho passa do ponto e assenta.
            const wx = easeOut((t - 0.12) / 0.22), wy = easeOut((t - 0.3) / 0.4);
            if (wx > 0) {
                const w = W * wx, h = Math.max(3, H * wy * (1 + 0.05 * Math.sin(t * 34) * (1 - t)));
                g.drawImage(this.buf, (W - w) / 2, (H - h) / 2, w, h);
                g.fillStyle = `rgba(214,232,255,${clamp(1 - smooth(0.34, 0.95, t))})`; g.fillRect((W - w) / 2, (H - h) / 2, w, h);
            }
            return true;
        }
        if (!this.frozen) { this.frozen = makeCanvas(W, H); }
        if (this.power <= dt + 1e-6) this.frozen.getContext('2d').drawImage(this.canvas, 0, 0);
        const t = this.power / OFF_TIME;
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        if (t >= 1) { this.powering = 0; return true; }
        // Fecha em linha, a linha encolhe até um ponto e o ponto se apaga.
        const h = Math.max(3, H * Math.pow(1 - clamp(t / 0.36), 3)), w = Math.max(7, W * Math.pow(1 - clamp((t - 0.26) / 0.44), 2));
        g.globalAlpha = 1 - smooth(0.7, 1, t);
        g.drawImage(this.frozen, (W - w) / 2, (H - h) / 2, w, h);
        g.fillStyle = `rgba(235,244,255,${smooth(0, 0.3, t)})`; g.fillRect((W - w) / 2, (H - h) / 2, w, h);
        const r = Math.max(26, w * 0.12), gl = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
        gl.addColorStop(0, 'rgba(210,228,255,.6)'); gl.addColorStop(1, 'rgba(210,228,255,0)');
        g.fillStyle = gl; g.fillRect(W / 2 - r, H / 2 - r, r * 2, r * 2);
        g.globalAlpha = 1;
        return true;
    }
}
