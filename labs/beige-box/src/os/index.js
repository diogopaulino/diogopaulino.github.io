/**
 * Nexus XP — sistema operacional simulado para a tela CRT do quarto.
 *
 * O canvas (1024×768) vira textura no main.js, que só sobe para a GPU quando update()
 * devolve true. Por isso tudo é marcado como sujo e repintado no máximo a 30 fps.
 *
 * Estados: off → post → (chkdsk) → boot → login → desktop ⇄ saver
 *          post → dos (disquete de boot) · desktop → bsod → post · desktop → shutdown → safeoff/off
 */
import { H, makeCanvas, rect, W } from './gfx.js?v=1';
import { cursorBitmap } from './icons.js?v=1';
import { alertBox, pickFile, promptBox, userPicture, Wm } from './wm.js?v=2';
import { Fs, node } from './fs.js?v=1';
import { Net } from './net.js?v=1';
import { paintWall, WALLS } from './art.js?v=1';
import { Bsod, ChkDsk, Login, Post, SafeOff, Saver, Shutdown, Splash } from './boot.js?v=1';
import { DosScreen } from './dos.js?v=2';
import { openExplorer, nodeProps, openSysProps } from './apps/explorer.js?v=2';
import { openConnect } from './apps/connect.js?v=1';
import { openBrowser } from './apps/browser.js?v=1';
import { openPapo, Papo } from './apps/papo.js?v=1';
import { openLhamp, Player } from './apps/lhamp.js?v=1';
import { openBaixa } from './apps/baixamais.js?v=2';
import { openPaint } from './apps/paint.js?v=2';
import { openCards, openMines } from './apps/games.js?v=1';
import { openBurner } from './apps/burner.js?v=1';
import { openAntivirus, openCleanup, openClock, openCmd, openDefrag, openNotepad, openPanel, openTaskMgr, openViewer, openVolume } from './apps/tools.js?v=2';
import { openMaze } from './apps/maze.js?v=1';
import { autorun, openMagazine, openMazeSetup, openRun, startMelt, startQuake, startVirus } from './apps/extras.js?v=2';
import { relogio } from '../relogio.js?v=1';

const FRAME = 1 / 30;
const IDLE = 90; // s parado até o protetor de tela

const APPS = {
    explorer: openExplorer, connect: openConnect, browser: openBrowser, papo: openPapo, lhamp: openLhamp, baixa: openBaixa, paint: openPaint,
    mines: openMines, cards: openCards, burner: openBurner, defrag: openDefrag, notepad: openNotepad, viewer: openViewer, panel: openPanel,
    cmd: openCmd, cleanup: openCleanup, antivirus: openAntivirus, taskmgr: openTaskMgr, clock: openClock, volume: openVolume, maze: openMaze,
    mazesetup: openMazeSetup, magazine: openMagazine, run: openRun, sysprops: openSysProps
};

export class DesktopOs {
    constructor({ hooks = {} } = {}) {
        this.hooks = hooks;
        [this.canvas, this.ctx] = makeCanvas(W, H);
        rect(this.ctx, 0, 0, W, H, '#000');
        this.state = 'off';
        this.screen = null;
        this.time = 0;
        this.since = 1;
        this.idle = 0;
        this.dirty = true;
        this.mods = { ctrl: false, alt: false, shift: false };
        this.user = 'Rafa';
        this.clipboard = '';
        this.volume = 0.8;
        this.muted = false;
        this.saver = 'canos';
        this.saverText = 'Nexus XP';
        this.saverWait = IDLE;
        this.wall = 'colina';
        this.wallCache = new Map();
        this.flags = {};
        this.disc = null;
        this.floppy = null;
        this.timers = [];
        this.led = { disk: 0, cd: 0, floppy: 0 };
        this.ledSent = { disk: 0, cd: 0, floppy: 0 };
        this.spectrumSource = () => null;
        this.musicState = { playing: false, track: null, pos: 0, dur: 0 };
        this.caretT = 0;
        this.caretOn = true;
        this.pics = new Map();
        this.x = W / 2;
        this.y = H / 2;
        this.fs = new Fs();
        this.net = new Net(this);
        this.wm = new Wm(this);
        this.player = new Player(this);
        this.papo = new Papo(this);
        this._icons();
        this._loadWall();
    }

    /* ---------- serviços ---------- */

    sound(name) {
        if (!this.muted) this.hooks.sound?.(name);
    }

    /** Luz do HD: sobe na hora e cai sozinha, tremulando. */
    disk(v) {
        this.led.disk = Math.max(this.led.disk, v);
    }

    cdLed(v) {
        this.led.cd = Math.max(this.led.cd, v);
    }

    fdLed(v) {
        this.led.floppy = Math.max(this.led.floppy, v);
    }

    _leds(dt) {
        for (const k of ['disk', 'cd', 'floppy']) {
            const v = this.led[k];
            this.led[k] = Math.max(0, v - dt * (k === 'disk' ? 1.7 : 0.8));
            const out = v < 0.04 ? 0 : Math.round(v * (k === 'disk' ? 0.55 + Math.random() * 0.45 : 1) * 10) / 10;
            if (out !== this.ledSent[k]) {
                this.ledSent[k] = out;
                this.hooks[k]?.(out);
            }
        }
    }

    now() {
        return relogio.agora();
    }

    /** Agenda `fn` para daqui a `s` segundos; some se o PC for desligado. */
    later(s, fn) {
        this.timers.push({ at: this.time + s, fn });
    }

    alert(o) {
        return alertBox(this, o);
    }

    prompt(o) {
        return promptBox(this, o);
    }

    pick(o) {
        return pickFile(this, o);
    }

    balloon(o) {
        if (this.state === 'desktop' || this.state === 'saver') this.wm.balloon(o);
    }

    open(id, args = {}) {
        if (!APPS[id]) return null;
        this.disk(0.8);
        this.wm.busy = Math.max(this.wm.busy, 0.35);
        this.wm.cursorDirty = true;
        return APPS[id](this, args);
    }

    /** Janela de instância única: se já existe, só traz para a frente. */
    single(key, make) {
        const w = this.wm.wins.find((k) => k.single === key);
        if (w) {
            this.wm.focusWin(w);
            return w;
        }
        const n = make();
        n.single = key;
        return n;
    }

    userPic(size) {
        if (!this.pics.has(size)) this.pics.set(size, userPicture(size));
        return this.pics.get(size);
    }

    print(canvas, name = 'documento') {
        this.sound('print');
        this.hooks.print?.(canvas);
        this.balloon({ title: 'Imprimindo', text: `"${name}" foi enviado para a impressora jato de tinta. Preto: 11%. Ciano: por algum motivo, também precisa.`, icon: 'printer' });
    }

    setVolume(v, muted = this.muted) {
        this.volume = v;
        this.muted = muted;
        this.hooks.volume?.(muted ? 0 : v);
        this.wm.bar.dirty = true;
    }

    /* ---------- energia ---------- */

    _go(state, screen) {
        this.state = state;
        this.screen = screen;
        this.dirty = true;
        this.idle = 0;
        this.wm.pat = null;
        this.wm.scene = true;
    }

    pressPower() {
        switch (this.state) {
            case 'off':
                this.hooks.powerChanged?.(true);
                this._go('post', new Post(this));
                break;
            case 'login': case 'desktop': case 'saver':
                this.shutdown();
                break;
            case 'shutdown': break;
            case 'safeoff': this._off(); break;
            default: this.hardOff();
        }
    }

    hardOff() {
        if (this.state === 'off') return;
        if (this.state === 'desktop' || this.state === 'saver') this.flags.dirtyOff = true;
        this._off();
    }

    _stopAll() {
        this.net.drop('power');
        this.player.stop();
        this.papo.reset();
        this.wm.reset();
        this.timers = [];
        this.fx = null;
    }

    _off() {
        this._stopAll();
        this._go('off', null);
        this.hooks.powerChanged?.(false);
    }

    shutdown(safe) {
        this._stopAll();
        this._go('shutdown', new Shutdown(this, () => (safe ? this._go('safeoff', new SafeOff()) : this._off())));
    }

    reboot() {
        this._stopAll();
        this._go('post', new Post(this));
    }

    bsod(why) {
        this.net.drop('power');
        this.player.stop();
        this._go('bsod', new Bsod(this, why));
    }

    toBoot(checked) {
        if (this.flags.dirtyOff && !checked) this._go('boot', new ChkDsk(this));
        else {
            this.flags.dirtyOff = false;
            this._go('boot', new Splash(this));
        }
    }

    enterDos() {
        this._go('dos', new DosScreen(this));
    }

    toLogin() {
        this._go('login', new Login(this));
    }

    logoff() {
        this.alert({
            title: 'Fazer logoff', text: 'Deseja mesmo sair da sua conta?\nSeus amigos vão achar que você ficou off-line por causa deles.', icon: 'question', buttons: ['Fazer logoff', 'Cancelar'],
            cb: (i) => {
                if (i) return;
                this._stopAll();
                this.sound('shutdown');
                this.toLogin();
            }
        });
    }

    askShutdown() {
        this.alert({
            title: 'Desligar o computador', text: 'O que você quer fazer?', icon: 'question', buttons: ['Desligar', 'Reiniciar', 'Cancelar'],
            cb: (i) => {
                if (i === 0) this.shutdown(true);
                else if (i === 1) {
                    this._stopAll();
                    this._go('shutdown', new Shutdown(this, () => this.reboot()));
                }
            }
        });
    }

    toDesktop() {
        this._go('desktop', null);
        this.wm.backDirty = this.wm.bar.dirty = true;
        this.sound('startup');
        this.disk(1);
        if (this.net.link === 'adsl') this.later(1.6, () => this.net.mode === 'none' && this.net.connect('adsl'));
        else this.later(3, () => this.net.mode === 'none' && this.balloon({ title: 'Você não está conectado', text: 'É sábado à tarde: pulso único! Clique aqui para discar. (Avise a família antes.)', icon: 'phone', action: () => this.open('connect') }));
        this.later(26, () => !this.flags.avOk && this.balloon({ title: 'Seu computador pode estar em risco', text: 'As vacinas do Escudo Antivírus têm 214 dias. Clique aqui para atualizar.', icon: 'shieldBad', action: () => this.open('antivirus') }));
        if (this.flags.virus) {
            this.flags.virus = false;
            this.later(2.5, () => this.balloon({ title: 'Escudo Antivírus', text: 'O vírus "foto_da_festa.jpg.exe" foi removido durante a reinicialização. Vê se aprende.', icon: 'shield', secs: 10 }));
        }
    }

    wake() {
        if (this.state !== 'saver') return;
        this._go('desktop', null);
    }

    startSaver() {
        if (this.saver === 'nenhum') return;
        this._sx = this.x;
        this._sy = this.y;
        this._go('saver', new Saver(this));
    }

    /* ---------- laço ---------- */

    update(dt) {
        dt = Math.min(0.1, Math.max(0, dt || 0));
        this.time += dt;
        this.since += dt;
        this._leds(dt);
        if (this.state !== 'off') this._tick(dt);
        const wm = this.wm;
        const desk = this.state === 'desktop';
        if (this.since < FRAME - 0.002) return false;
        if (!this.dirty && !(desk && wm.needsPaint())) return false;
        this.since = 0;
        this.dirty = false;
        const c = this.ctx;
        if (desk) wm.paint(c);
        else if (this.screen) {
            c.save();
            this.screen.paint(c);
            c.restore();
            if (this.state === 'login') {
                const cur = cursorBitmap(this.screen.cursor || 'arrow');
                c.drawImage(cur.cv, this.x - cur.hx, this.y - cur.hy);
            }
        } else rect(c, 0, 0, W, H, '#000');
        return true;
    }

    _tick(dt) {
        if (this.timers.length) {
            const due = this.timers.filter((t) => t.at <= this.time);
            if (due.length) {
                this.timers = this.timers.filter((t) => t.at > this.time);
                due.forEach((t) => t.fn());
            }
        }
        if (this.state === 'desktop' || this.state === 'saver') {
            this.net.tick(dt);
            this.player.tick(dt);
            this.papo.tick(dt);
        }
        if (this.state === 'desktop') {
            this.caretT += dt;
            this.caretOn = this.caretT % 1 < 0.55;
            this.wm.tick(dt);
            this.idle += dt;
            if (this.idle > this.saverWait && !this.fx) this.startSaver();
        } else if (this.screen?.tick(dt)) this.dirty = true;
    }

    /** Efeitos sobre a cena pronta (derreter, terremoto). */
    effect(c) {
        if (!this.fx) return;
        if (this.fx(c)) this.wm.scene = true;
        else this.fx = null;
        // a cena continua se repintando enquanto houver efeito
        this.wm.cursorDirty = true;
    }

    /* ---------- entrada ---------- */

    pointerMove(x, y) {
        if (x === this.x && y === this.y) return;
        this.x = x;
        this.y = y;
        if (this.state === 'desktop') {
            this.idle = 0;
            this.wm.move(x, y);
        } else if (this.state === 'saver') {
            // micro-movimentos do ponteiro 3D não acordam a tela
            this._sx ??= x;
            this._sy ??= y;
            if (Math.hypot(x - this._sx, y - this._sy) > 14) {
                this._sx = this._sy = null;
                this.wake();
            }
        } else if (this.state === 'login') {
            this.screen.move(x, y);
            this.dirty = true;
        }
    }

    pointerDown(x, y, button = 0) {
        this.idle = 0;
        this.x = x;
        this.y = y;
        this._sx = this._sy = null;
        if (this.state === 'desktop') this.wm.down(x, y, button === 1 ? 0 : button);
        else this.screen?.down?.(x, y, button);
    }

    pointerUp(x, y, button = 0) {
        if (this.state === 'desktop') this.wm.up(x, y, button);
    }

    wheel(dy) {
        this.idle = 0;
        if (this.state === 'desktop') this.wm.wheel(dy);
        else if (this.state === 'saver') this.wake();
    }

    key(ev) {
        this.mods.ctrl = !!ev.ctrl;
        this.mods.alt = !!ev.alt;
        this.mods.shift = !!ev.shift;
        this.idle = 0;
        if (this.state === 'desktop') {
            if (ev.type === 'up') this.wm.keyUp(ev);
            else this.wm.keyDown(ev);
        } else if (ev.type !== 'up') this.screen?.key?.(ev);
    }

    get wantsText() {
        if (this.state === 'dos') return true;
        if (this.state !== 'desktop') return false;
        const w = this.wm.active;
        return !!w && (!!w.wantsText || (!!w.focus && w.ui.fields.has(w.focus)));
    }

    /* ---------- mídias e periféricos ---------- */

    insertDisc(disc) {
        this.disc = disc;
        this.fs.setDisc(disc);
        this.fsChanged();
        if (this.state === 'off') return;
        this.cdLed(1);
        if (this.state !== 'desktop' && this.state !== 'saver') return;
        this.wake();
        this.wm.busy = 1.2;
        this.later(1.3, () => this.disc === disc && autorun(this, disc));
    }

    discRemoved() {
        const d = this.disc;
        this.disc = null;
        this.fs.setDisc(null);
        this.player.discGone();
        this.fsChanged();
        for (const w of [...this.wm.wins]) w.onDisc?.(null, d);
    }

    insertFloppy(f) {
        this.floppy = f;
        this.fs.setFloppy(f);
        this.fsChanged();
        if (this.state === 'off') return;
        this.fdLed(1);
        this.sound('notify');
        if (this.state !== 'desktop' && this.state !== 'saver') return;
        this.wake();
        this.later(0.9, () => this.floppy === f && this.open('explorer', { node: this.fs.a }));
    }

    floppyRemoved() {
        this.floppy = null;
        this.fs.setFloppy(null);
        this.fsChanged();
        for (const w of [...this.wm.wins]) w.onFloppy?.();
    }

    addPhoto(src, name = 'foto.jpg') {
        const w = src.width || 640;
        const h = src.height || 480;
        const k = Math.min(1, 800 / Math.max(w, h));
        const [cv, c] = makeCanvas(w * k, h * k);
        c.drawImage(src, 0, 0, cv.width, cv.height);
        const n = this.fs.add(this.fs.photos, node(/\.\w+$/.test(name) ? name : `${name}.jpg`, 'img', { img: () => cv, size: 340, camera: true }));
        this.fsChanged();
        this.disk(0.8);
        this.balloon({ title: 'Novo dispositivo encontrado', text: `Câmera digital 2.0 megapixels. A foto "${n.name}" foi copiada para Minhas fotos. Clique para ver.`, icon: 'camera', action: () => this.open('viewer', { node: n }) });
        return n;
    }

    setLink(v) {
        this.net.setLink(v);
        this.wm.bar.dirty = true;
    }

    phoneOffHook(v) {
        this.net.setHook(!!v);
    }

    /** Avisos de rede para o usuário e para os programas. */
    onNet(on, mode, why) {
        this.wm.bar.dirty = true;
        if (on) {
            this.sound('notify');
            this.balloon(mode === 'dial'
                ? { title: 'Conectado: Grátis Já (discada)', text: 'Velocidade: 49,3 Kbps. Ninguém tira o telefone do gancho!', icon: 'net' }
                : { title: 'Conectado: ADSL Velocitá', text: 'Velocidade: 256 Kbps. O telefone continua livre. É o futuro.', icon: 'net' });
        } else {
            const text = { hook: 'Alguém tirou o telefone do gancho. "Alô? Tem alguém na linha? Que barulho é esse?"', link: 'O modem ADSL parou de responder. Confira se ele está ligado e se o cabo está no lugar.', user: 'A conexão foi encerrada.' }[why];
            this.balloon({ title: 'Conexão perdida', text: text || 'A conexão caiu.', icon: 'net', action: () => this.open('connect') });
        }
        this.papo.onNet(on);
        for (const w of [...this.wm.wins]) w.onNet?.(on, mode, why);
        for (const w of this.wm.wins) w.dirty = true;
    }

    /* ---------- arquivos ---------- */

    fsChanged() {
        this.wm.backDirty = true;
        for (const w of this.wm.wins) w.dirty = true;
    }

    openNode(n, args = {}) {
        if (!n) return;
        this.disk(0.7);
        const root = (k) => (k.parent && !k.letter ? root(k.parent) : k);
        const L = root(n).letter;
        if (L === 'A:') this.fdLed(1);
        if (L === 'D:') this.cdLed(1);
        if (n.children) {
            if (n.empty) {
                const cd = n.letter === 'D:';
                this.sound('error');
                this.alert({ title: n.name, text: cd ? 'Insira um disco na unidade D:.' : 'Insira um disquete na unidade A:.', icon: 'error', sound: 'error', owner: args.owner });
            } else if (n.blank && !n.children.length) this.open('burner');
            else this.open('explorer', { node: n });
            return;
        }
        switch (n.type) {
            case 'txt': this.open('notepad', { node: n }); break;
            case 'img':
                if (n.wall) {
                    this.setWall(n.wall);
                    this.balloon({ title: 'Papel de parede alterado', text: `"${WALLS[n.wall]}" agora enfeita a sua área de trabalho.`, icon: 'desktop' });
                } else this.open('viewer', { node: n });
                break;
            case 'mp3':
                if (n.broken) this.alert({ title: 'Lhamp', text: n.size < 200 ? 'Este arquivo tem 97 KB e se diz "ao vivo". Era um vírus. Ou pior: era só o refrão.' : 'Esta faixa está corrompida. Baixou até 61% em 2003 e ficou assim.', icon: 'error' });
                else {
                    this.player.play(n.track, n.cd);
                    this.open('lhamp');
                }
                break;
            case 'app': this.open(n.app, n.args); break;
            case 'url': this.open('browser', { url: n.url }); break;
            default: this._special(n);
        }
    }

    _special(n) {
        switch (n.special) {
            case 'mazesetup': this.open('mazesetup'); break;
            case 'magazine': this.open('magazine'); break;
            case 'melt': startMelt(this); break;
            case 'quake': startQuake(this); break;
            case 'virus': startVirus(this); break;
            case 'bsod': this.bsod('O_NOME_DO_ARQUIVO_ERA_TELA_AZUL_EXE'); break;
            case 'cobra': this.open('cmd', { run: 'cobra' }); break;
            case 'com': this.open('cmd'); break;
            case 'fake': this.alert({ title: n.name, text: { movie: 'Quarenta minutos de um casamento em Uberaba.\nNão é o filme. Nunca é o filme.', cat: 'O tocador de vídeo pede um codec que só existe num site que não existe mais.', zip: 'Arquivo corrompido. Baixe de novo as outras 46 partes.' }[n.fake], icon: 'info' }); break;
            default: this.alert({ title: n.name, text: 'Este é um arquivo do sistema. Ele não faz nada quando você clica, mas faz muita falta quando você apaga.', icon: 'warn' });
        }
    }

    deleteNode(n, owner) {
        const p = Fs.path(n);
        if (n.letter || [this.fs.docs, this.fs.music, this.fs.photos, this.fs.recv].includes(n) || p.includes('NEXUS\\system32') || p === 'C:\\NEXUS') {
            this.alert({ title: 'Erro ao excluir', text: `Não é possível excluir "${n.name}": o Nexus precisa disso para continuar funcionando mais ou menos.`, icon: 'error', owner });
            return;
        }
        this.fs.toTrash(n);
        this.sound('trash');
        this.fsChanged();
    }

    emptyTrash(owner) {
        const n = this.fs.trash.children.length;
        if (!n) return;
        this.alert({
            title: 'Confirmar exclusão', text: `Tem certeza de que quer excluir ${n === 1 ? 'este item' : `estes ${n} itens`} para sempre?\nPara sempre é muito tempo.`, icon: 'question', buttons: ['Sim', 'Não'], owner,
            cb: (i) => {
                if (i) return;
                this.fs.trash.children.length = 0;
                this.sound('trash');
                this.disk(0.8);
                this.fsChanged();
            }
        });
    }

    /* ---------- área de trabalho ---------- */

    _icons() {
        const sc = (label, icon, id, args, extra) => ({ label, icon, open: () => this.open(id, args), ...extra });
        const list = [
            { label: 'Meu computador', icon: 'pc', fixed: true, open: () => this.open('explorer', { node: this.fs.computer() }), props: () => this.open('sysprops') },
            { label: 'Meus documentos', icon: 'docs', fixed: true, open: () => this.open('explorer', { node: this.fs.docs }) },
            sc('Órbita', 'globe', 'browser'), sc('Papo Messenger', 'papo', 'papo'), sc('Conectar à internet', 'phone', 'connect'), sc('Lhamp', 'lhamp', 'lhamp'), sc('Baixamais', 'baixa', 'baixa'), sc('Queimador Turbo', 'burner', 'burner'),
            sc('Pintor', 'paint', 'paint'), sc('Campo minado', 'mines', 'mines'), sc('Paciência', 'cards', 'cards')
        ];
        this.wm.icons = list;
        this.wm.arrange();
        this.trashIcon = { label: 'Lixeira', isTrash: true, fixed: true, x: W - 96, y: H - 30 - 92, icon: () => (this.fs.trash.children.length ? 'trashFull' : 'trash'), open: () => this.open('explorer', { node: this.fs.trash }) };
        list.push(this.trashIcon);
        const arrange = this.wm.arrange.bind(this.wm);
        this.wm.arrange = () => {
            const t = this.trashIcon;
            this.wm.icons = this.wm.icons.filter((i) => i !== t);
            arrange();
            this.wm.icons.push(t);
            t.x = W - 96;
            t.y = H - 30 - 92;
        };
    }

    /** Põe um atalho na primeira vaga da grade. */
    addIcon(ic, x, y) {
        if (this.wm.icons.some((i) => i.label === ic.label)) return;
        if (x == null) {
            for (let n = 0; n < 80; n++) {
                x = 8 + Math.floor(n / 8) * 92;
                y = 8 + (n % 8) * 90;
                if (!this.wm.icons.some((i) => Math.abs(i.x - x) < 60 && Math.abs(i.y - y) < 60)) break;
            }
        }
        this.wm.icons.splice(this.wm.icons.length - 1, 0, { ...ic, x, y });
        this.wm.backDirty = true;
    }

    deleteIcons(list, silent) {
        list = list.filter((i) => !i.fixed);
        if (!list.length) return;
        const go = () => {
            for (const ic of list) {
                this.wm.icons = this.wm.icons.filter((i) => i !== ic);
                const n = node(ic.label, 'link', { icon: ic.icon, desk: ic, size: 1 });
                n.parent = this.fs.trash;
                this.fs.trash.children.push(n);
            }
            this.wm.sel.clear();
            this.sound('trash');
            this.fsChanged();
        };
        if (silent) go();
        else this.alert({ title: 'Confirmar exclusão', text: list.length === 1 ? `Enviar "${list[0].label}" para a Lixeira?` : `Enviar estes ${list.length} itens para a Lixeira?`, icon: 'question', buttons: ['Sim', 'Não'], cb: (i) => i || go() });
    }

    restoreNode(n) {
        this.fs.remove(n);
        if (n.desk) this.addIcon(n.desk, n.desk.x, n.desk.y);
        else {
            // a pasta de origem pode ter sido apagada ou ejetada nesse meio tempo
            const o = n.origin;
            this.fs.add(o && this.fs.resolve(Fs.path(o)) === o ? o : this.fs.docs, n);
        }
        delete n.origin;
        this.fsChanged();
    }

    newOnDesktop(type, x, y) {
        const n = type === 'dir' ? node('Nova pasta', 'dir') : node('Novo documento.txt', 'txt', { body: '' });
        this.fs.add(this.fs.docs, n);
        this.addIcon({ label: n.name, icon: n.icon, open: () => this.openNode(n) }, x - 42, y - 20);
    }

    iconProps(ic) {
        if (ic.props) ic.props();
        else nodeProps(this, { name: ic.label, icon: typeof ic.icon === 'function' ? ic.icon() : ic.icon, type: 'link', size: 1 });
    }

    /* ---------- papel de parede ---------- */

    _loadWall() {
        try {
            const im = new Image();
            im.onload = () => {
                this.wallImg = im;
                if (this.wall === 'colina') this.wm.backDirty = true;
            };
            im.onerror = () => {};
            im.src = new URL('../../assets/wallpaper.webp', import.meta.url).href;
        } catch { /* fica o cenário procedural */ }
    }

    setWall(w) {
        this.wall = w;
        this.wm.backDirty = true;
        this.disk(0.5);
    }

    /** `wall` é um id de WALLS ou um canvas (foto escolhida pelo usuário). */
    paintWallpaper(c, w = W, h = H) {
        const k = this.wall;
        if (typeof k !== 'string') {
            const s = Math.max(w / k.width, h / k.height);
            c.drawImage(k, (w - k.width * s) / 2, (h - k.height * s) / 2, k.width * s, k.height * s);
            return;
        }
        if (k === 'colina' && this.wallImg) {
            c.drawImage(this.wallImg, 0, 0, w, h);
            return;
        }
        if (!this.wallCache.has(k)) {
            const [cv, cc] = makeCanvas(W, H);
            paintWall(cc, k, W, H);
            this.wallCache.set(k, cv);
        }
        c.drawImage(this.wallCache.get(k), 0, 0, w, h);
    }

    /* ---------- barra e menu Iniciar ---------- */

    trayItems() {
        const n = this.net;
        const list = [];
        if (!this.flags.avOk) list.push({ icon: 'shieldBad', tip: 'Escudo Antivírus: vacinas desatualizadas', click: () => this.open('antivirus') });
        else list.push({ icon: 'shield', tip: 'Escudo Antivírus: protegido', click: () => this.open('antivirus') });
        if (n.online) list.push({ icon: 'net', tip: `${n.label} — ${(n.rate / 1024).toFixed(1).replace('.', ',')} KB/s`, blink: n.rate > 300, click: () => this.open('connect') });
        if (this.papo.on) list.push({ icon: 'papo', tip: 'Papo Messenger — conectado', click: () => this.open('papo') });
        list.push({ icon: this.muted ? 'mute' : 'volume', tip: 'Volume', click: () => this.open('volume') });
        return list;
    }

    startLeft() {
        const it = (icon, label, id, sub, args) => ({ icon, label, sub, big: !!sub, action: () => this.open(id, args) });
        return [
            it('globe', 'Internet', 'browser', 'Navegador Órbita'),
            it('mail', 'E-mail', 'browser', 'CorreioLegal', { url: 'www.correiolegal.com.br' }),
            { sep: true },
            it('papo', 'Papo Messenger', 'papo'), it('lhamp', 'Lhamp', 'lhamp'), it('baixa', 'Baixamais', 'baixa'), it('cards', 'Paciência', 'cards'), it('paint', 'Pintor', 'paint'),
            this.flags.maze ? it('maze', 'Labirinto Zero', 'maze') : it('notepad', 'Bloco de notas', 'notepad')
        ];
    }

    startRight() {
        const dir = (icon, label, n) => ({ icon, label, bold: true, action: () => this.open('explorer', { node: n() }) });
        const it = (icon, label, id, args) => ({ icon, label, action: () => this.open(id, args) });
        return [
            dir('docs', 'Meus documentos', () => this.fs.docs), dir('photos', 'Minhas fotos', () => this.fs.photos), dir('music', 'Minhas músicas', () => this.fs.music), dir('pc', 'Meu computador', () => this.fs.computer()),
            { sep: true },
            it('panel', 'Painel de controle', 'panel'), it('phone', 'Conectar-se', 'connect'), it('printer', 'Impressora', 'notepad', { printer: true }),
            { sep: true },
            it('search', 'Pesquisar', 'browser', { url: 'www.achaqui.com.br' }), it('run', 'Executar…', 'run')
        ];
    }

    programs(go) {
        const it = (icon, label, id, args) => ({ icon, label, action: go(() => this.open(id, args)) });
        return [
            { icon: 'folder', label: 'Acessórios', sub: [
                it('notepad', 'Bloco de notas', 'notepad'), it('paint', 'Pintor', 'paint'), it('viewer', 'Visualizador de fotos', 'viewer'), it('prompt', 'Prompt de comando', 'cmd'), it('volume', 'Controle de volume', 'volume'), it('task', 'Gerenciador de tarefas', 'taskmgr')
            ] },
            { icon: 'folder', label: 'Ferramentas do sistema', sub: [
                it('defrag', 'Desfragmentador de disco', 'defrag'), it('broom', 'Limpeza de disco', 'cleanup'), it('pc', 'Informações do sistema', 'sysprops')
            ] },
            { icon: 'folder', label: 'Jogos', sub: [
                it('mines', 'Campo minado', 'mines'), it('cards', 'Paciência', 'cards'), it('prompt', 'Cobrinha (DOS)', 'cmd', { run: 'cobra' }), this.flags.maze && it('maze', 'Labirinto Zero', 'maze')
            ] },
            { sep: true },
            it('baixa', 'Baixamais', 'baixa'), it('shield', 'Escudo Antivírus', 'antivirus'), it('lhamp', 'Lhamp', 'lhamp'), it('globe', 'Navegador Órbita', 'browser'), it('papo', 'Papo Messenger', 'papo'), it('burner', 'Queimador Turbo', 'burner')
        ];
    }
}
