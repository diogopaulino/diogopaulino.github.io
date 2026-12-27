// Os objetos do quarto: o que cada um faz, com o que conversa e como se move.
import * as THREE from 'three';
import { DISCS, FLOPPIES, GAMES, TRACKS } from '../catalog.js?v=1';
import { TECLAS } from './teclas.js?v=1';
import { Mov, ease } from './mov.js?v=1';
import { CALENDARIO, GAVETAS, MAE, PATO, POSTAIS } from './textos.js?v=1';
import { Fisica } from './fisica.js?v=1';
import { Cubo } from './cubo.js?v=1';
import { relogio } from '../relogio.js?v=1';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const Y = V(0, 1, 0);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;

export class Quarto {
    constructor({ C, luz, cam, audio, os, tv, phone, avisa, achou, foto }) {
        Object.assign(this, { C, luz, cam, audio, os, tv, phone, avisa, achou, foto });
        this.mov = new Mov();
        this.no = C.no;
        this.id = {};
        for (const o of C.alvos) this.id[o.userData.id] ||= o;
        this.e = { dia: true, teto: false, mesa: false, lava: false, monitor: true, bandeja: false, disco: null, disquete: null, gaveta2: false, jogo: null, modem: false, adsl: false, sinc: false, fan: 0, persiana: 0, web: false, gancho: false, cafe: 0, goles: 0 };
        this.fan = 0;
        this.ocupado = new Set();
        this.casa = new Map();
        for (const n of [...DISCS.map(d => 'disc_' + d.id), ...FLOPPIES.map(d => 'disk_' + d.id)]) this.casa.set(n, this.pose(this.id[n]));
        this.discosJogo();
        this.relogio();
        this.cb = new Cubo(this);
        this.gotas = Array.from({ length: 7 }, (_, i) => ({ y: .112 + i * .004, v: 0, t: rnd(0, .4), r: i === 0 ? .017 : rnd(.0085, .0135), f: rnd(0, 6) }));
        this.calor = 0;
        this.pend = { b: [0, 1, 2, 3, 4].map(i => this.no['ball_' + i]), a: 0, v: 0, n: 1, on: false, amp: 0 };
        this.fis = new Fisica(this);
        this.sombras();
        this.teclaAlvo = new Float32Array(TECLAS.length);
        this.minutos = 14 * 60 + 7;
        this.raio = new THREE.Raycaster();
        this.preparaLuz();
    }

    pose(o) { o.updateWorldMatrix(true, true); return { p: o.getWorldPosition(V()), q: o.getWorldQuaternion(Q()) }; }

    // evita que dois cliques seguidos animem a mesma peça
    unico(k, f) {
        if (this.ocupado.has(k)) return Promise.resolve();
        this.ocupado.add(k);
        return Promise.resolve(f()).finally(() => this.ocupado.delete(k));
    }

    // voo em arco até uma pose no mundo
    voa(o, p, q, alto = .12, dur = .7) {
        this.C.root.attach(o);
        const p0 = o.position.clone(), q0 = o.quaternion.clone();
        return this.mov.t(dur, k => {
            o.position.lerpVectors(p0, p, k);
            o.position.y += Math.sin(k * Math.PI) * alto;
            o.quaternion.slerpQuaternions(q0, q, k);
        });
    }

    clica(id, hit) {
        if (id.startsWith('drawer_')) return this.gaveta(+id[7]);
        if (id.startsWith('disc_')) return this.poeDisco(id.slice(5));
        if (id.startsWith('disk_')) return this.poeDisquete(id.slice(5));
        if (id.startsWith('game_')) return this.poeJogo(id.slice(5));
        this['c_' + id]?.(hit);
    }

    // ------------------------------------------------------------ PC
    async aperta(n, x = 0, z = 1, d = .0022) {
        const o = this.no[n];
        if (!o) return;
        const p = o.userData.casa ||= o.position.clone(), poe = k => o.position.set(p.x - x * d * k, p.y, p.z - z * d * k);
        await this.mov.t(.07, poe, ease.o);
        this.mov.t(.12, k => poe(1 - k), ease.o);
    }

    c_power() {
        this.audio.som('botao');
        this.aperta('btn_power');
        this.os.pressPower();
        if (this.os.state !== 'off') this.achou('liga');
    }

    c_reset() {
        this.audio.som('botao');
        this.aperta('btn_reset');
        if (this.os.state === 'off') return this.avisa('O computador está desligado.');
        this.os.hardOff();
        setTimeout(() => this.os.pressPower(), 700);
    }

    c_monitor() {
        if (this.os.state === 'off') this.avisa('Sem sinal. Ligue o gabinete primeiro.');
        else if (!this.e.monitor) this.avisa('O monitor está desligado.');
    }

    c_monitor_btn() {
        this.audio.som('botao', { pan: 0 });
        this.aperta('btn_monitor');
        this.e.monitor = !this.e.monitor;
    }

    c_keyboard(hit) {
        if (hit?.uv && hit.object.material === this.no.kb_keys.material) this.digita(this.no.teclas.acha(hit.uv.x, hit.uv.y));
    }

    // tecla física: afunda e estala
    pressiona(code, baixo) {
        const i = this.no.teclas.indice[code];
        if (i === undefined) return;
        const antes = this.teclaAlvo[i];
        for (const k of code === 'Enter' ? this.no.teclas.extra : [i]) this.teclaAlvo[k] = baixo ? 1 : 0;
        if (baixo && !antes) this.audio.som('tecla', { f: code === 'Space' ? .7 : code === 'Enter' ? .82 : 1 });
    }

    digita(code) {
        const m = /^(Key|Digit|Numpad)(.)$/.exec(code);
        const fixas = { Space: ' ', NumpadEnter: 'Enter', Comma: ',', Period: '.', Minus: '-', Slash: ';', IntlRo: '/', Semicolon: 'ç', Equal: '=' };
        const key = m ? m[2].toLowerCase() : fixas[code] || code.replace(/^(Control|Shift|Alt|Meta)(Left|Right)$/, '$1');
        this.pressiona(code, true);
        setTimeout(() => this.pressiona(code, false), 110);
        this.os.key({ key, type: 'down' });
        this.os.key({ key, type: 'up' });
    }

    c_mouse() {
        this.audio.som('rato');
        if (this.os.state !== 'desktop') return;
        this.os.pointerDown(this.os.x, this.os.y, 0);
        this.os.pointerUp(this.os.x, this.os.y, 0);
    }

    c_speaker_l() { this.musica('pc'); }

    c_speaker_r() {
        const v = this.audio.volume >= .99 ? .15 : Math.min(1, this.audio.volume + .2);
        this.volume(v);
        this.audio.som('encaixe', { pan: .2 });
        this.avisa(`Volume em ${Math.round(v * 100)}%.`);
    }

    volume(v) {
        const a = this.audio.volume, k = this.no.knob, q = k.userData.q ||= k.quaternion.clone();
        this.audio.setVolume(v);
        this.mov.t(.25, t => { k.quaternion.setFromAxisAngle(Y, -(a + (v - a) * t - .8) * 4.4).premultiply(q); });
    }

    c_webcam() {
        this.e.web = !this.e.web;
        this.audio.som('interruptor', { pan: 0 });
        this.avisa(this.e.web ? 'Webcam ligada. Quinze quadros por segundo, com sorte.' : 'Webcam desligada. Pode relaxar o cabelo.');
    }

    async c_modem() {
        const e = this.e;
        this.audio.som('interruptor', { pan: .3 });
        if (e.modem) {
            e.modem = e.adsl = e.sinc = false;
            this.os.setLink('none');
            return this.avisa('Modem desligado. De volta a 1999.');
        }
        e.modem = e.sinc = true;
        this.avisa('O modem está sincronizando com a central.');
        await this.mov.espera(3.4);
        if (!e.modem) return;
        e.sinc = false;
        e.adsl = true;
        this.os.setLink('adsl');
        this.avisa(this.os.state === 'desktop' ? 'ADSL no ar: 256 Kbps e o telefone livre.' : 'ADSL sincronizado. Ligue o PC para navegar.');
    }

    // ------------------------------------------------------------ CD
    c_cdrom() { this.c_cd_eject(); }
    c_cd_eject() { this.audio.som('botao'); this.aperta('btn_eject'); this.bandeja(); }
    c_spindle() { this.poeDisco('virgem'); }

    async bandeja(abre = !this.e.bandeja) {
        const e = this.e;
        if (e.bandeja === abre) return true;
        if (this.os.state === 'off' && abre) { this.avisa('Sem energia, a gaveta não abre. Ligue o PC.'); return false; }
        await this.unico('bandeja', async () => {
            e.bandeja = abre;
            this.audio.som('gaveta', { abre });
            if (abre) { this.audio.loop('cd', 0); if (e.disco) this.os.discRemoved(); }
            const t = this.no.cd_tray, z0 = t.userData.z ??= t.position.z;
            await this.mov.t(.95, k => { t.position.z = z0 + .118 * (abre ? k : 1 - k); });
            if (!abre && e.disco) this.leDisco(e.disco);
        });
        return true;
    }

    leDisco(id) {
        const d = DISCS.find(d => d.id === id);
        this.audio.loop('cd', 1, { giro: 1, tau: .8 });
        this.achou('cd');
        setTimeout(() => {
            if (this.e.disco !== id || this.e.bandeja || this.os.state === 'off') return this.audio.loop('cd', 0);
            this.os.insertDisc(id === 'virgem' && this.gravado || d);
            this.audio.loop('cd', .3, { giro: .5, tau: 2 });
        }, 1700);
    }

    poeDisco(id) {
        return this.unico('disco', async () => {
            const o = this.id['disc_' + id], c = this.casa.get('disc_' + id);
            if (this.e.disco === id) { if (await this.bandeja(true)) await this.tiraDisco(); return; }
            this.audio.som('disco');
            while (this.ocupado.has('bandeja')) await this.mov.espera(.1);
            if (this.os.state === 'off' && !this.e.bandeja) {
                this.avisa('Ligue o PC: a gaveta de CD precisa de energia.');
                return this.mov.t(.5, k => { o.position.y = c.p.y + Math.sin(k * Math.PI) * .03; }, ease.l);
            }
            if (!['torre', 'mesa', 'quarto', 'pc'].includes(this.cam.vista)) this.cam.vai('pc');
            await this.bandeja(true);
            if (this.e.disco) await this.tiraDisco();
            const s = this.no.cd_socket, { p, q } = this.pose(s);
            await this.voa(o, p.clone().add(V(0, .05, .02)), q, .10, .85);
            await this.voa(o, p, q, 0, .28);
            this.audio.som('encaixe');
            s.attach(o);
            this.e.disco = id;
            await this.mov.espera(.25);
            await this.bandeja(false);
        });
    }

    async tiraDisco() {
        const id = this.e.disco, o = this.id['disc_' + id], c = this.casa.get('disc_' + id), { p, q } = this.pose(o);
        this.e.disco = null;
        await this.voa(o, p.add(V(0, .05, .02)), q, 0, .25);
        await this.voa(o, c.p, c.q, .08, .8);
        this.audio.som('disco');
    }

    // ------------------------------------------------------------ disquete
    c_floppy() { this.c_floppy_eject(); }
    c_floppy_eject() {
        this.aperta('btn_fd');
        this.unico('disquete', () => this.e.disquete ? this.ejeta() : this.avisa('O drive está vazio. Clique em um disquete da mesa.'));
    }

    poeDisquete(id) {
        return this.unico('disquete', async () => {
            const antes = this.e.disquete;
            if (antes) await this.ejeta();
            if (antes === id) return;
            const o = this.id['disk_' + id], s = this.no.fd_socket, { p, q } = this.pose(s), f = V(0, 0, 1).applyQuaternion(q);
            this.audio.som('papel', { g: .05 });
            await this.voa(o, p.clone().addScaledVector(f, .075), q, .13, .85);
            this.audio.som('disquete');
            await this.voa(o, p.clone().addScaledVector(f, -.041), q, 0, .3);
            s.attach(o);
            this.e.disquete = id;
            this.os.insertFloppy(FLOPPIES.find(f => f.id === id));
            this.achou('disquete');
            if (id === 'secreto') this.achou('secreto');
            if (this.os.state === 'off') this.avisa(id === 'boot' ? 'Disquete de boot no drive. Ligue o PC e veja.' : 'Disquete no drive. Ligue o PC para ler.');
        });
    }

    async ejeta() {
        const id = this.e.disquete, o = this.id['disk_' + id], c = this.casa.get('disk_' + id), f = V(0, 0, 1).applyQuaternion(this.pose(this.no.fd_socket).q);
        this.e.disquete = null;
        this.audio.som('disquete', { sai: true });
        this.os.floppyRemoved();
        const { p, q } = this.pose(o);
        await this.voa(o, p.addScaledVector(f, .118), q, 0, .22);
        await this.voa(o, c.p, c.q, .10, .75);
    }

    // ------------------------------------------------------------ impressora
    c_printer() {
        const c = document.createElement('canvas');
        c.width = 620; c.height = 877;
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, 620, 877);
        g.fillStyle = '#111'; g.font = '700 34px "Courier New", monospace'; g.fillText('PÁGINA DE TESTE', 60, 100);
        g.font = '17px "Courier New", monospace';
        ['Jato de Tinta 640C', '16/10/2004', '', 'Se você consegue ler isto,', 'o driver foi instalado certo.', 'Guarde esta página: não vai', 'funcionar de novo.'].forEach((l, i) => g.fillText(l, 60, 150 + i * 28));
        ['#00a5d8', '#d8007c', '#f5d800', '#111'].forEach((k, i) => { for (let j = 0; j < 12; j++) { g.globalAlpha = 1 - j / 13; g.fillStyle = k; g.fillRect(60 + j * 41, 400 + i * 62, 39, 46); } });
        g.globalAlpha = 1; g.strokeStyle = '#111';
        for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(60 + i * 12.6, 690); g.lineTo(60 + i * 12.6 + (i % 2 ? 0 : 12.6), 790); g.stroke(); }
        this.imprime(c);
    }

    imprime(canvas) {
        return this.unico('imprime', async () => {
            const piv = this.no.page_pivot, m = this.no.pagina.material, z = piv.userData.z ??= piv.position.z;
            m.map?.dispose();
            const t = m.map = new THREE.CanvasTexture(canvas);
            t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
            m.color.setRGB(.93, .93, .91);
            m.needsUpdate = true;
            this.achou('imprime');
            this.audio.som('print', { secs: 5.4 });
            piv.position.z = z - .19;
            this.e.imprimindo = true;
            await this.mov.espera(.8);
            await this.mov.t(5.2, k => { piv.position.z = z - .19 * (1 - (Math.floor(k * 26) + ease.io(k * 26 % 1)) / 26); if (k === 1) piv.position.z = z; }, ease.l);
            this.e.imprimindo = false;
            this.audio.som('papel');
            this.avisa('Pronto. Lá se foi meia hora de tinta.');
        });
    }

    // ------------------------------------------------------------ TV e console
    ligaConsole() {
        if (!this.tv.on) this.tv.togglePower();
        if (!this.tv.console.on) { this.tv.toggleConsole(); this.achou('console'); }
        if (this.tv.input !== 'av') this.tv.setInput('av');
    }

    c_tv() {
        if (!this.tv.on) { this.tv.togglePower(); this.achou('tv'); } else if (this.tv.input === 'antena') this.tv.nextChannel(1);
    }

    c_console_power() { this.c_console(); }
    c_console() {
        this.audio.som('botao', { pan: .7 });
        this.aperta('n2_power', 0, 1, .0015);
        if (this.tv.console.on) this.tv.toggleConsole(); else this.ligaConsole();
    }

    c_gamepad() {
        this.ligaConsole();
        if (!this.e.jogo) this.avisa('Escolha um jogo: as caixas estão no tapete.');
    }

    // os discos dos jogos ficam dentro das caixas: são cópias do CD com outra arte
    discosJogo() {
        this.jogos = {};
        for (const g of GAMES) {
            const o = this.id.disc_mix.clone(true), mats = new Set();
            o.userData = {};
            o.name = 'jogo_' + g.id;
            o.traverse(m => {
                m.userData = { ...m.userData, id: undefined };
                if (!m.isMesh) return;
                const arte = /^art_/.test(m.material.name);
                m.material = this.luz.material(m.material, 'quarto', null, { unico: (arte ? 'jogo' : 'verso') + g.id, tag: 'n' });
                if (arte) {
                    const t = m.material.map = new THREE.TextureLoader().load(`assets/disc-${g.id}.webp`);
                    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
                }
                mats.add(m.material);
            });
            o.visible = false;
            this.C.root.add(o);
            this.C.soltos.push({ topo: o, sala: 'quarto', mats });
            this.jogos[g.id] = { o, cx: this.id['game_' + g.id] };
        }
    }

    async gaveta2(abre) {
        const t = this.no.n2_tray, z0 = t.userData.z ??= t.position.z;
        if (this.e.gaveta2 === abre) return;
        this.e.gaveta2 = abre;
        this.audio.som('gaveta', { pan: .7, abre });
        await this.mov.t(.8, k => { t.position.z = z0 + .125 * (abre ? k : 1 - k); });
    }

    poeJogo(id) {
        return this.unico('jogo', async () => {
            const { o, cx } = this.jogos[id], y0 = cx.userData.y ??= cx.position.y, tira = this.e.jogo === id;
            this.audio.som('plastico');
            await this.mov.t(.3, k => { cx.position.y = y0 + .05 * k; }, ease.o);
            this.ligaConsole();
            this.cam.vai('tv');
            await this.gaveta2(true);
            if (this.e.jogo) await this.guardaJogo();
            if (!tira) {
                const { p, q } = this.pose(this.no.n2_socket), c = this.pose(cx);
                o.visible = true;
                o.position.copy(c.p).add(V(0, .02, 0));
                o.quaternion.copy(c.q);
                this.audio.som('disco');
                await this.voa(o, p.clone().add(V(-.01, .06, 0)), q, .22, .95);
                await this.voa(o, p, q, 0, .25);
                this.audio.som('encaixe', { pan: .7 });
                this.no.n2_socket.attach(o);
                this.e.jogo = id;
            }
            this.mov.t(.3, k => { cx.position.y = y0 + .05 * (1 - k); });
            await this.gaveta2(false);
            if (tira) return;
            this.tv.setDisc(GAMES.find(g => g.id === id));
            this.achou('joga');
            this.cam.vai('telatv');
        });
    }

    async guardaJogo() {
        const { o, cx } = this.jogos[this.e.jogo], c = this.pose(cx);
        this.e.jogo = null;
        this.tv.setDisc(null);
        await this.voa(o, c.p.add(V(0, .03, 0)), c.q, .25, .85);
        o.visible = false;
    }

    // ------------------------------------------------------------ som
    musica(onde, id) {
        const m = this.audio.musica, lista = TRACKS.map(t => t.id);
        if (!id && m.playing && m.onde === onde) id = lista[(lista.indexOf(m.id) + 1) % lista.length];
        id ||= m.id || lista[0];
        this.audio.toca(id, 0, onde);
        this.achou('som');
        const t = TRACKS.find(t => t.id === id);
        this.avisa(`♪ ${t.title}, ${t.artist}`);
    }

    c_boombox() { this.audio.som('botao', { pan: .7 }); this.musica('som'); this.pulo('boombox', .004); }
    c_mp3() {
        const m = this.audio.musica;
        this.audio.som('rato');
        if (m.playing && m.onde === 'mp3') { this.audio.pausa(); return this.avisa('Pausado. Bateria: um risquinho.'); }
        this.musica('mp3');
    }
    c_poster_banda() { this.musica(this.os.state === 'off' ? 'som' : 'pc', 'chuva'); this.balanca('poster_banda'); }
    c_poster_praia() { this.balanca('poster_praia'); this.avisa('Faltam dois meses para as férias de verão.'); }
    c_poster_turbo() { this.balanca('poster_turbo'); this.avisa('Turbo Noturno, já nas lojas. A caixa está no tapete.'); }
    c_uke() { this.acorde = (this.acorde ?? -1) + 1; this.audio.som('uke', { ac: this.acorde }); this.treme('uke', .012); }

    // ------------------------------------------------------------ luz
    c_lamp() { this.e.mesa = !this.e.mesa; this.audio.som('interruptor', { pan: .35 }); }
    c_switch() { this.e.teto = !this.e.teto; this.audio.som('interruptor', { pan: .2 }); }
    c_fan() {
        this.e.fan = (this.e.fan + 1) % 4;
        this.audio.som('ventilador');
        this.avisa(['Ventilador desligado.', 'Ventilador no 1.', 'Ventilador no 2.', 'Ventilador no 3. Segure os papéis.'][this.e.fan]);
    }
    c_lava() {
        this.e.lava = !this.e.lava;
        this.audio.som('interruptor', { pan: 0 });
        if (this.e.lava) { this.achou('lava'); this.avisa('A cera leva um tempo para subir.'); }
    }
    c_blinds() {
        const s = this.e.persiana = (this.e.persiana + 1) % 3, pe = this.no.persiana, a = [pe.sobe, pe.gira], b = [[0, 0], [0, 1.02], [.82, .25]][s];
        const vez = this.vezPers = (this.vezPers || 0) + 1;
        this.audio.som('persiana', { d: s === 1 ? .5 : 1.2 });
        this.achou('persiana');
        this.mov.t(s === 1 ? .6 : 1.3, k => { if (vez === this.vezPers) pe.aplica(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); });
        this.avisa(['Persiana aberta.', 'Persiana fechada: menos reflexo na tela.', 'Persiana levantada.'][s]);
    }

    hora(dia) {
        if (this.e.dia === dia) return;
        this.e.dia = dia;
        this.audio.ambiente(!dia);
        if (!dia) this.achou('noite');
        const de = this.minutos % 1440, ate = dia ? 14 * 60 + 7 + (de > 847 ? 1440 : 0) : 21 * 60 + 40;
        this.mov.t(2.6, k => { this.minutos = de + (ate - de) * k; }, ease.io, false);
    }

    // ------------------------------------------------------------ objetos
    pulo(id, h = .02, d = .3) {
        const o = this.id[id], y = o.userData.y ??= o.position.y;
        return this.mov.t(d, k => { o.position.y = y + Math.sin(k * Math.PI) * h; }, ease.l);
    }
    treme(id, a, d = .6) {
        const o = this.id[id], q = o.userData.q0 ||= o.quaternion.clone(), t = Q(), z = V(0, 0, 1);
        return this.mov.t(d, k => { o.quaternion.copy(q).multiply(t.setFromAxisAngle(z, Math.sin(k * 30) * a * (1 - k))); }, ease.l);
    }
    balanca(id) { this.audio.som('papel', { g: .06 }); this.treme(id, .006, .8); }

    async c_duck() {
        const o = this.id.duck, s = o.scale.x;
        this.audio.som('pato');
        this.achou('pato');
        this.nPato = (this.nPato ?? -1) + 1;
        this.avisa(PATO[this.nPato % PATO.length], 3600);
        await this.unico('duck', () => this.mov.t(.16, k => { const w = Math.sin(k * Math.PI); o.scale.set(s * (1 + .12 * w), s * (1 - .28 * w), s * (1 + .12 * w)); }, ease.l));
        this.pulo('duck', .018, .26);
    }

    c_can() {
        const e = this.e;
        this.unico('can', async () => {
            const o = this.id.can, p = o.userData.p ||= o.position.clone(), q = o.userData.q0 ||= o.quaternion.clone();
            if (e.goles >= 4) {
                this.audio.som('lata', { vazia: true });
                await this.pulo('can', .02, .4);
                return this.avisa('Vazia. A coleção de latas agradece.');
            }
            this.audio.som(e.goles ? 'lata' : 'abre');
            const dir = this.cam.cam.position.clone().sub(p).setLength(.16), lado = V(dir.z, 0, -dir.x).normalize(), t = Q();
            const leva = k => { o.position.copy(p).addScaledVector(dir, k); o.position.y += .10 * k; };
            const vira = k => o.quaternion.copy(q).premultiply(t.setFromAxisAngle(lado, .8 * k));
            await this.mov.t(.5, leva);
            await this.mov.t(.35, vira);
            this.audio.som('gole');
            await this.mov.espera(.75);
            await this.mov.t(.3, k => vira(1 - k));
            await this.mov.t(.45, k => leva(1 - k));
            this.audio.som('lata', { vazia: ++e.goles >= 4 });
            this.avisa(['', 'Gelado. Por enquanto.', 'Metade.', 'Quase no fim, já sem gás.', 'Acabou.'][e.goles]);
        });
    }

    c_mug() {
        this.audio.som('gole');
        this.pulo('mug', .05, .9);
        this.avisa(['Café de ontem. Corajoso.', 'Continua frio.', 'Isso já virou outra bebida.'][Math.min(2, this.e.cafe++)]);
    }

    teclaCel(o) {
        const y = o.userData.y0 ??= o.position.y;
        this.mov.t(.16, t => { o.position.y = y - .0009 * Math.sin(t * Math.PI); }, ease.l);
        this.phone.press({ hash: '#', star: '*' }[o.userData.key] || o.userData.key);
        this.achou('celular');
    }

    c_camera() { this.unico('foto', async () => { this.audio.som('camera'); this.achou('foto'); await this.foto(); }); }
    c_calendar() { this.balanca('calendar'); this.avisa(CALENDARIO, 4200); }
    c_postcards() {
        this.nPostal = (this.nPostal ?? -1) + 1;
        this.audio.som('papel', { g: .06 });
        this.avisa(POSTAIS[this.nPostal % POSTAIS.length], 4000);
    }

    c_chair() {
        this.unico('chair', () => {
            const o = this.id.chair, q = o.quaternion.clone(), t = Q(), a = rnd(2.2, 4.4) * (Math.random() < .5 ? -1 : 1);
            this.audio.som('cadeira');
            return this.mov.t(2.2, k => { o.quaternion.copy(q).premultiply(t.setFromAxisAngle(Y, a * k)); }, ease.o);
        });
    }

    c_cushion() {
        const o = this.id.cushion;
        this.audio.som('fofo');
        this.unico('cushion', () => this.mov.t(.5, k => { const s = 1 - .22 * Math.sin(k * Math.PI); o.scale.set(1.5 - s * .5, s, 1.5 - s * .5); }, ease.l));
    }
    c_bed() { this.audio.som('fofo'); }

    c_door() {
        this.nMae = (this.nMae ?? -1) + 1;
        const f = MAE[this.nMae % MAE.length];
        this.audio.som('batida');
        this.achou('mae');
        this.unico('mae', async () => {
            await this.mov.espera(.9);
            this.audio.som('voz', { s: f, f: 235, longe: .85 });
            this.avisa(f, 4200);
        });
    }

    gaveta(i) {
        if (this.ocupado.has('drawer_' + i)) return;
        const g = this.id['drawer_' + i], z = g.userData.z ??= g.position.z, a = g.userData.abre = !g.userData.abre, de = g.position.z, ate = z + (a ? .22 : 0);
        this.audio.som('gaveta', { pan: .45, abre: a });
        this.unico('drawer_' + i, () => this.mov.t(.7, k => { g.position.z = de + (ate - de) * k; }));
        if (a) this.avisa(GAVETAS[i], 3600);
    }

    // ------------------------------------------------------------ telefone fixo: tirar do gancho derruba a discada
    c_landline() {
        const h = this.no.handset, p = h.userData.p ||= h.position.clone(), q = h.userData.q0 ||= h.quaternion.clone(), t = Q(), z = V(0, 0, 1), e = this.e;
        this.unico('gancho', async () => {
            const a = e.gancho = !e.gancho;
            this.audio.som('gancho');
            this.mov.t(.5, k => { const w = a ? k : 1 - k; h.position.copy(p).add(V(0, .085 * w, .02 * w)); h.quaternion.copy(q).multiply(t.setFromAxisAngle(z, -.55 * w)); });
            if (!a) {
                this.os.phoneOffHook(false);
                this.audio.som('linha', { on: false });
                return this.audio.som('modemHang');
            }
            const discada = this.discada();
            this.os.phoneOffHook(true);
            if (this.tocando) {
                clearInterval(this.tocando);
                this.tocando = null;
                this.achou('atende');
                const f = 'Alô? Aqui é a vó. Esse telefone só dá ocupado!';
                this.audio.som('voz', { s: f, f: 190, pan: -.5, longe: .35 });
                this.avisa(`— ${f}`, 4600);
            } else if (discada) {
                this.achou('discada');
                this.audio.som('modemHandshake');
                this.avisa('Chiado de modem na linha. E a conexão caiu.');
            } else {
                this.audio.som('linha', { on: true });
                this.avisa('Linha livre. Tuuuu.');
            }
        });
    }

    discada() { return this.os.net.online && this.os.net.mode === 'dial'; }

    chama() {
        if (this.tocando || this.e.gancho || this.jaTocou || this.discada()) return;
        this.jaTocou = true;
        let n = 0;
        const toca = () => {
            if (n++ > 5) { clearInterval(this.tocando); this.tocando = null; return; }
            this.audio.som('trim');
            this.treme('landline', .008, 1.2);
            this.avisa('O telefone fixo está tocando.', 3000);
        };
        this.tocando = setInterval(toca, 4200);
        toca();
    }

    // ------------------------------------------------------------ despertador, no horário do quarto
    relogio() {
        this.ponteiros = {};
        const par = this.id.alarm, p = V(), c = V();
        par.updateWorldMatrix(true, true);
        const inv = par.matrixWorld.clone().invert();
        for (const [k, n] of [['h', 'houd_hand'], ['m', 'minute_hand'], ['s', 'second_hand']]) {
            const o = this.no[n];
            let longe = 0, a = 0;
            o.getWorldPosition(c).applyMatrix4(inv);
            // ângulo em que o ponteiro foi modelado: direção do vértice mais distante do eixo
            o.traverse(m => {
                const at = m.geometry?.attributes.position;
                for (let i = 0; at && i < at.count; i++) {
                    p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv).sub(c);
                    const d = p.x * p.x + p.y * p.y;
                    if (d > longe) { longe = d; a = Math.atan2(p.x, p.y); }
                }
            });
            this.ponteiros[k] = { o, q: o.quaternion.clone(), a };
        }
        this.eixoRelogio = V(0, 0, -1);
    }

    atualizaRelogio() {
        const m = this.minutos, v = { h: m / 720, m: m / 60, s: Math.floor(m * 60) / 60 };
        for (const k in this.ponteiros) {
            const p = this.ponteiros[k];
            p.o.quaternion.setFromAxisAngle(this.eixoRelogio, v[k] * Math.PI * 2 - p.a).multiply(p.q);
        }
    }

    c_alarm() {
        const m = this.minutos % 1440 | 0;
        this.audio.som('alarme');
        this.treme('alarm', .035, 1.2);
        this.avisa(`São ${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} de sábado. Pode voltar a dormir.`);
    }

    // ------------------------------------------------------------ lava: a cera esquenta no fundo, sobe, esfria no topo e desce
    andaLava(dt) {
        const u = this.no.lava_u;
        this.calor += ((this.e.lava ? 1 : 0) - this.calor) * (1 - Math.exp(-dt * (this.e.lava ? .35 : .12)));
        u.uLava.value += ((this.e.lava ? 1 : .035) - u.uLava.value) * (1 - Math.exp(-dt * 5));
        this.gotas.forEach((g, i) => {
            g.t = clamp(g.t + (g.y < .128 ? this.calor * .42 : g.y > .275 ? -.34 : -.055) * dt, 0, 1.05);
            if (i) { g.v += ((g.t - .5) * .028 - g.v * 1.1) * dt; g.y += g.v * dt; }
            if (g.y < .112) { g.y = .112; g.v = 0; }
            if (g.y > .290) { g.y = .290; g.v = Math.min(0, g.v); }
            g.f += dt * .25;
            const lim = .012 * (1 - Math.max(0, g.y - .2) * 3);
            u.uGota.value[i].set(Math.sin(g.f + i) * lim, g.y, Math.cos(g.f * .8 + i * 2) * lim, g.r);
        });
        return this.e.lava || this.calor > .1;
    }

    // ------------------------------------------------------------ pêndulo de Newton: a energia passa de uma ponta à outra
    c_cradle() {
        const p = this.pend;
        p.n = p.on && p.n < 2 ? 2 : 1;
        p.a = -.72; p.v = 0; p.amp = .72; p.on = true;
        this.achou('pendulo');
    }

    andaPendulo(dt) {
        const p = this.pend, w2 = 9.81 / .100, n = 4, h = dt / n;
        if (!p.on) return false;
        for (let k = 0; k < n; k++) {
            const antes = p.a < 0;
            p.v = (p.v - w2 * Math.sin(p.a) * h) * Math.exp(-h * .035);
            p.a += p.v * h;
            if (antes !== p.a < 0) {
                p.amp = Math.abs(p.v) / Math.sqrt(w2);
                if (p.amp > .02) this.audio.som('esfera', { v: Math.min(1, p.amp * 1.6) });
                p.v *= .988;
            }
        }
        if (p.amp < .012) { p.on = false; p.a = 0; }
        p.b.forEach((o, i) => { o.rotation.z = p.a < 0 ? (i < p.n ? p.a : 0) : (i >= 5 - p.n ? p.a : 0); });
        return true;
    }

    // ------------------------------------------------------------ bolas
    c_ball() { this.fis.chuta(); }

    // ------------------------------------------------------------ sombra de contato das peças soltas
    sombras() {
        const tex = redondo => {
            const c = document.createElement('canvas'), n = 128;
            c.width = c.height = n;
            const g = c.getContext('2d'), im = g.createImageData(n, n);
            for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
                const x = Math.abs(i / n * 2 - 1), y = Math.abs(j / n * 2 - 1);
                const s = v => 1 - THREE.MathUtils.smoothstep(v, .42, .98);
                im.data[(j * n + i) * 4 + 3] = 255 * (redondo ? s(Math.hypot(x, y)) : s(x) * s(y));
            }
            g.putImageData(im, 0, 0);
            return new THREE.CanvasTexture(c);
        };
        const T = [tex(false), tex(true)], geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        const L = [['can', .066, .066, 1, .55], ['mouse', .062, .108, 0, .75], ['cube', .057, .057, 0, .7], ['paper_ball', .050, .050, 1, .45, .026], ['football_inflated', .20, .20, 1, .5, .111],
            ...DISCS.map(d => ['disc_' + d.id, .121, .121, 1, .45]), ...FLOPPIES.map(d => ['disk_' + d.id, .091, .095, 0, .5]), ...GAMES.map(d => ['game_' + d.id, .137, .192, 0, .6])];
        this.somb = [];
        for (const [n, w, h, redondo, a, raio = 0] of L) {
            const o = this.id[n] || this.no[n];
            if (!o) continue;
            const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: T[redondo], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
            m.scale.set(w * 1.5, 1, h * 1.5);
            m.renderOrder = 1;
            m.raycast = () => {};
            this.C.root.add(m);
            this.somb.push({ o, m, a, raio });
        }
    }

    // altura da superfície embaixo do ponto
    chao({ x, y, z }) {
        if (x > -.85 && x < .85 && z > -1.495 && z < -.815 && y > .735) return Math.abs(x - .335) < .115 && Math.abs(z + .93) < .10 ? .7457 : .7405;
        return Math.abs(x - .28) < .775 && Math.abs(z - .42) < .575 ? .0145 : 0;
    }

    andaSombras() {
        const p = V(), q = Q(), e = new THREE.Euler();
        for (const s of this.somb) {
            s.o.getWorldPosition(p);
            const y = this.chao(p), op = s.o.parent === this.C.root ? s.a * Math.max(0, 1 - Math.max(0, p.y - y - s.raio) * 7) : 0;
            s.m.visible = op > .01;
            if (!s.m.visible) continue;
            e.setFromQuaternion(s.o.getWorldQuaternion(q), 'YXZ');
            s.m.position.set(p.x, y + .0006, p.z);
            s.m.rotation.y = e.y;
            s.m.material.opacity = op;
        }
    }

    // ------------------------------------------------------------ luz das peças soltas
    // Quem não tem mapa próprio copia a luz da superfície vizinha e usa a sonda para a direção.
    preparaLuz() {
        this.C.root.updateMatrixWorld(true);
        const v = V(), n = V(), p = V(), nm = new THREE.Matrix3();
        const lmDe = m => { let o = m; while (o && !o.userData.lm) o = o.parent; return o && o.userData.lm; };
        this.lmDe = lmDe;
        for (const d of this.C.presos) {
            const nome = d.topo.name, frente = /^(phone|keyboard)/.test(nome) ? 'y' : nome === 'console' ? 'x' : 'z';
            let best = 1e9;
            d.no.getWorldPosition(p);
            d.topo.traverse(m => {
                if (!m.isMesh || !m.material.defines || !('BB_LM' in m.material.defines) || /decal|clear/.test(m.material.name)) return;
                const at = m.geometry.attributes;
                nm.getNormalMatrix(m.matrixWorld);
                for (let i = 0; i < at.position.count; i++) {
                    let q = v.fromBufferAttribute(at.position, i).applyMatrix4(m.matrixWorld).distanceToSquared(p);
                    if (q >= best) continue;
                    n.fromBufferAttribute(at.normal, i).applyMatrix3(nm).normalize();
                    if ((frente === 'x' ? -n.x : n[frente]) < .6) q += .004;
                    if (q < best) { best = q; d.uv = { at: lmDe(m), x: at.uv1.getX(i), y: at.uv1.getY(i) }; }
                }
            });
        }
        this.recep = this.C.receptores.filter(m => { let o = m; while (o.parent && o.parent !== this.C.root) o = o.parent; return /^(_|desk|rug|tvstand|side|bed|landline|printer|box|stack|folha|mousepad)/.test(o.name); });
        for (const s of this.C.soltos) this.pousa(s);
    }

    pousa(s) {
        const nome = s.topo.name, teto = nome === 'fan', p = teto ? V(.05, 2.4, .30) : (nome === 'ball' ? this.no.football_inflated : s.topo).getWorldPosition(V());
        const r = nome === 'landline' ? .13 : nome === 'mouse' ? .045 : nome.startsWith('game_') ? .11 : nome.startsWith('dis') ? .066 : .04, baixo = V(0, teto ? 1 : -1, 0);
        if (s.topo === this.no.pagina.parent || s.topo === this.no.pagina) p.set(this.no.page_pivot.getWorldPosition(V()).x, p.y + .05, this.no.page_pivot.getWorldPosition(V()).z + .16);
        s.uvs = [];
        for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
            this.raio.set(V(p.x + dx, p.y + (teto ? 0 : .03), p.z + dz), baixo);
            this.raio.far = 3;
            const h = this.raio.intersectObjects(this.recep, false).find(h => h.uv1);
            if (h) s.uvs.push({ at: this.lmDe(h.object), x: h.uv1.x, y: h.uv1.y });
        }
    }

    iluminaSoltos() {
        const E = V(), S = V(), R = {};
        for (const k of ['quarto', 'mesa']) R[k] = this.luz.irradianciaSonda(k, V()).addScalar(1e-4);
        const poe = (m, e, sala) => {
            const u = m.userData.un?.uLocal;
            if (!u) return;
            u.value.copy(e).divide(R[sala]);
            const mx = Math.max(u.value.x, u.value.y, u.value.z);
            if (mx > 9) u.value.multiplyScalar(9 / mx);
        };
        for (const s of this.C.soltos) {
            if (!s.uvs?.length) continue;
            E.set(0, 0, 0);
            for (const u of s.uvs) E.add(this.luz.amostra(u.at, u, S));
            E.divideScalar(s.uvs.length);
            for (const m of s.mats) poe(m, E, s.sala);
        }
        for (const d of this.C.presos) if (d.uv) poe(d.mat, this.luz.amostra(d.uv.at, d.uv, E), d.sala);
    }

    // ------------------------------------------------------------ quadro
    update(dt) {
        const e = this.e, no = this.no, os = this.os;
        let peca = this.mov.update(dt), vivo = false;
        this.minutos += dt / 60;
        relogio.minutos = this.minutos;
        this.atualizaRelogio();
        if (this.fis.update(dt)) peca = true;
        if (this.andaPendulo(dt)) peca = true;

        const t = no.teclas.depth, k = 1 - Math.exp(-dt * 55);
        for (let i = 0; i < t.length; i++) {
            const a = this.teclaAlvo[i] * .0033;
            if (Math.abs(a - t[i]) < 2e-5) { t[i] = a; continue; }
            t[i] += (a - t[i]) * k;
            peca = true;
        }

        // o mouse da mesa acompanha o cursor
        const m = this.id.mouse, mp = m.userData.p ||= m.position.clone(), lig = os.state === 'off' ? 0 : 1;
        const dx = mp.x + (os.x / 1024 - .5) * .085 * lig - m.position.x, dz = mp.z + (os.y / 768 - .5) * .06 * lig - m.position.z;
        if (Math.abs(dx) + Math.abs(dz) > 4e-5) { const q = 1 - Math.exp(-dt * 24); m.position.x += dx * q; m.position.z += dz * q; peca = true; }

        const fa = [0, .35, .62, 1][e.fan];
        if (fa || this.fan) {
            this.fan += (fa - this.fan) * (1 - Math.exp(-dt * (fa > this.fan ? .7 : .35)));
            if (!fa && this.fan < .004) this.fan = 0;
            no.ceiling_fan_blades.rotateY(-this.fan * 15 * dt);
            this.audio.loop('ventila', this.fan ** 1.4, { giro: this.fan });
            vivo = true;
        }
        if (this.andaLava(dt)) vivo = true;
        this.andaSombras();
        if (peca && (this.tSolto = (this.tSolto || 0) + dt) > .08) {
            this.tSolto = 0;
            const p = V();
            for (const s of this.C.soltos) {
                (s.topo.name === 'ball' ? this.no.football_inflated : s.topo).getWorldPosition(p);
                if (s.ult && s.ult.distanceToSquared(p) < 4e-4) continue;
                (s.ult ||= V()).copy(p);
                this.pousa(s);
            }
            this.luzSuja = true;
        }
        return { peca, vivo };
    }
}
