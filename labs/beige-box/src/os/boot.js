/** Telas fora da área de trabalho: BIOS, inicialização, login, desligamento, tela azul e protetor. */
import { clamp, FONT, H, hgrad, makeCanvas, MONO, pad2, rect, rgrad, rrect, text, TITLE, vgrad, W, blob } from './gfx.js?v=1';
import { avatar } from './art.js?v=1';
import { iconBitmap, logo } from './icons.js?v=1';

const mono = (c, s, x, y, color = '#c9ccc9', size = 17, bold = false) => text(c, s, x, y, { size, fam: MONO, color, bold });

/** BIOS: contagem de memória e detecção das unidades (≈2,6 s; tecla ou clique acelera). */
export class Post {
    constructor(os) {
        this.os = os;
        this.t = 0;
        this.k = 1;
        this.wait = false;
        os.disk(0.2);
    }

    tick(dt) {
        const o = this.t;
        this.t += dt * this.k;
        const cross = (s) => o < s && this.t >= s;
        if (cross(1.25)) this.os.disk(0.9);
        if (cross(1.6)) this.os.cdLed(1);
        if (cross(1.95)) this.os.fdLed(1);
        if (this.wait) return true;
        if (this.t > 2.6) {
            const f = this.os.floppy;
            if (f?.id === 'boot') {
                this.os.fdLed(1);
                this.os.enterDos();
            } else if (f && !this.skipFd) this.wait = true;
            else this.os.toBoot();
        }
        return true;
    }

    paint(c) {
        const t = this.t;
        rect(c, 0, 0, W, H, '#000');
        blob(c, 60, 52, 18, 18, null, '#4ad05a', 4);
        blob(c, 60, 52, 7, 7, '#4ad05a');
        mono(c, 'NexBIOS v4.51PG, economizando energia desde 1998', 96, 30, '#e6e9e6');
        mono(c, 'Copyright (C) 1998-2003, NexBIOS Informática Ltda.', 96, 54, '#e6e9e6');
        c.save();
        c.translate(820, 26);
        rrect(c, 0, 0, 170, 74, 6, null, '#3fae4a', 2);
        text(c, 'PC DO RAFA', 85, 14, { size: 20, bold: true, color: '#5ddc6a', align: 'center', fam: FONT });
        text(c, 'montado pelo Beto', 85, 44, { size: 13, color: '#e8d25a', align: 'center' });
        c.restore();
        const L = [];
        L.push([0.1, 'Placa-mãe NX7-Alegria, revisão 1.0B, 04/02/2003']);
        L.push([0.25, 'Processador : Átomo XP 2000+ (1667 MHz)']);
        const mem = Math.round((clamp((t - 0.35) / 0.8, 0, 1) * 524288) / 1024) * 1024;
        L.push([0.35, `Teste de memória : ${String(mem).padStart(7)}K ${mem >= 524288 ? 'OK' : ''}`]);
        L.push([1.2, '']);
        L.push([1.2, `Detectando IDE primário mestre ... ${t > 1.5 ? 'QUANTUM-X 80,0 GB' : ''}`]);
        L.push([1.5, `Detectando IDE primário escravo .. ${t > 1.6 ? 'Nenhum' : ''}`]);
        L.push([1.6, `Detectando IDE secundário mestre . ${t > 1.9 ? 'CD-RW 48x24x48x' : ''}`]);
        L.push([1.9, `Unidade de disquete A: ........... ${t > 2.1 ? '1,44 MB, 3½ pol.' : ''}`]);
        L.push([2.1, 'Teclado: presente      Mouse: de bolinha (limpar!)']);
        L.push([2.3, 'Verificando dados do conjunto DMI ............ OK']);
        if (this.wait) {
            L.push([0, '']);
            L.push([0, 'Disco sem sistema ou com erro de disco.']);
            L.push([0, 'Tire o disquete e pressione uma tecla (ou clique) para continuar_']);
        }
        L.forEach(([at, s], i) => { if (t >= at) mono(c, s, 40, 130 + i * 27); });
        mono(c, this.setup || 'Pressione DEL para entrar no SETUP', 40, H - 74, this.setup ? '#ffd86a' : '#e6e9e6');
        mono(c, '16/10/2004-NX-735-6A7I4L1CC-00', 40, H - 46, '#e6e9e6');
    }

    key(ev) {
        if (ev.key === 'Delete') this.setup = 'SETUP protegido por senha. Dica: pergunte ao Beto.';
        else this.down();
    }

    down() {
        if (this.wait) {
            this.wait = false;
            this.skipFd = true;
        } else this.k = 5;
    }
}

/** Verificação de disco depois de uma queda de energia. */
export class ChkDsk {
    constructor(os) {
        this.os = os;
        this.t = 0;
        this.k = 1;
        os.disk(0.9);
    }

    tick(dt) {
        this.t += dt * this.k;
        this.os.disk(0.8);
        if (this.t > 1.7) this.os.toBoot(true);
        return true;
    }

    paint(c) {
        rect(c, 0, 0, W, H, '#1c4fb0');
        rect(c, 0, 0, W, 84, '#0c2f7a');
        rect(c, 0, H - 84, W, 84, '#0c2f7a');
        const p = Math.min(100, Math.round((this.t / 1.4) * 100));
        const L = ['Verificando o sistema de arquivos em C:', 'O tipo do sistema de arquivos é NTFS.', '', 'O computador foi desligado na tomada. De novo.', 'O Nexus vai conferir se sobrou alguma coisa.', '',
            `O CHKDSK está verificando arquivos (etapa 1 de 1)… ${p}%`, p > 60 ? '1 setor assustado, 0 setores perdidos.' : ''];
        L.forEach((s, i) => mono(c, s, 70, 190 + i * 30, '#fff', 18));
    }

    key() { this.k = 5; }

    down() { this.k = 5; }
}

export class Splash {
    constructor(os) {
        this.os = os;
        this.t = 0;
        this.k = 1;
    }

    tick(dt) {
        this.t += dt * this.k;
        this.os.disk(0.35 + Math.random() * 0.6);
        if (this.t > 2.3) this.os.toLogin();
        return true;
    }

    paint(c) {
        rect(c, 0, 0, W, H, '#000');
        c.globalAlpha = clamp(this.t / 0.35, 0, 1);
        brand(c, W / 2, 318, 1.5);
        const bw = 190;
        const x = W / 2 - bw / 2;
        const y = 520;
        rrect(c, x, y, bw, 18, 5, '#0a0a0a', '#8d9299', 1.6);
        c.save();
        c.beginPath();
        c.rect(x + 4, y + 3, bw - 8, 12);
        c.clip();
        const p = ((this.t * 150) % (bw + 50)) - 46;
        for (let i = 0; i < 3; i++) rrect(c, x + p + i * 14, y + 4, 11, 10, 2, vgrad(c, y + 4, y + 14, '#4a74d8', '#b9d0ff', '#2c50b4'));
        c.restore();
        text(c, 'Copyright © Nexus Sistemas', 40, H - 50, { size: 14, color: '#c9ccd2' });
        text(c, 'cópia do primo · versão do Beto', W - 40, H - 50, { size: 14, color: '#c9ccd2', align: 'right' });
        c.globalAlpha = 1;
    }

    key() { this.k = 4; }

    down() { this.k = 4; }
}

/** Marca grande: "Nexus XP". */
export function brand(c, cx, cy, s, dark = false) {
    c.save();
    c.translate(cx, cy);
    c.scale(s, s);
    logo(c, 56, -84, 70);
    text(c, 'Sistemas', -128, -44, { size: 14, color: dark ? '#dfe9ff' : '#e8e8ea', fam: TITLE });
    const w = text(c, 'Nexus', -128, -34, { size: 56, bold: true, fam: TITLE, color: '#fff' });
    text(c, 'XP', -128 + w + 5, -10, { size: 28, bold: true, italic: true, fam: TITLE, color: '#ff9a2e' });
    text(c, 'Edição Quarto do Rafa', -126, 30, { size: 14, color: dark ? '#cfe0ff' : '#b9bcc4', fam: TITLE });
    c.restore();
}

function welcomeBg(c) {
    rect(c, 0, 0, W, H, '#5a7edc');
    c.fillStyle = rgrad(c, 180, 130, 520, 'rgba(160,190,250,.75)', 'rgba(90,126,220,0)');
    c.fillRect(0, 0, W, H);
    rect(c, 0, 0, W, 98, '#00309c');
    rect(c, 0, 97, W, 2, hgrad(c, 0, W, '#00309c', '#c3d6fb', '#00309c'));
    rect(c, 0, H - 98, W, 98, '#00309c');
    rect(c, 0, H - 99, W, 2, hgrad(c, 0, W, '#00309c', '#f3a340', '#00309c'));
}

export class Login {
    constructor(os) {
        this.os = os;
        this.t = 0;
        this.sel = -1;
        this.hover = -1;
        this.going = 0;
        this.msg = '';
        this.dirty = true;
        this.users = [
            { name: 'Rafa', sub: '3 mensagens não lidas', pic: os.userPic(56) },
            { name: 'Mãe', sub: 'Conta protegida por senha', pic: avatar('mae', 56) }
        ];
    }

    tick(dt) {
        this.t += dt;
        if (this.going) {
            this.going += dt;
            this.os.disk(0.7);
            if (this.going > 1.7) this.os.toDesktop();
            return true;
        }
        const d = this.dirty || this.t < 0.6;
        this.dirty = false;
        return d;
    }

    rect(i) {
        return [532, 292 + i * 92, 380, 78];
    }

    paint(c) {
        welcomeBg(c);
        c.fillStyle = vgrad(c, 180, 590, 'rgba(255,255,255,0)', 'rgba(255,255,255,.7)', 'rgba(255,255,255,0)');
        c.fillRect(511, 170, 1, 430);
        c.save();
        c.globalAlpha = clamp(this.t / 0.4, 0, 1);
        brand(c, 330, 370, 1.25, true);
        c.restore();
        if (this.going) {
            text(c, 'Bem-vindo', 540, 330, { size: 46, bold: true, italic: true, fam: TITLE, color: '#fff', shadow: 'rgba(0,20,90,.6)' });
            text(c, 'Carregando as suas configurações pessoais…', 544, 396, { size: 15, color: '#e3ecff' });
            return;
        }
        text(c, 'Para começar, clique no seu nome', 488, 440, { size: 16, color: '#fff', align: 'right' });
        this.users.forEach((u, i) => {
            const [x, y, w, h] = this.rect(i);
            const on = this.hover === i || this.sel === i;
            c.globalAlpha = this.hover >= 0 && !on ? 0.55 : 1;
            if (on) rrect(c, x, y, w, h, 6, hgrad(c, x, x + w, '#00309c', 'rgba(0,48,156,0)'));
            rrect(c, x + 8, y + 8, 62, 62, 4, on ? '#ffc73c' : '#dfe8fb', 'rgba(0,0,40,.4)');
            c.drawImage(u.pic, x + 11, y + 11);
            text(c, u.name, x + 88, y + 16, { size: 21, color: '#fff', fam: TITLE });
            text(c, this.sel === i && this.msg ? this.msg : u.sub, x + 88, y + 46, { size: 13, color: this.sel === i && this.msg ? '#ffe08a' : '#cfdefc', max: w - 92 });
            c.globalAlpha = 1;
        });
        c.drawImage(iconBitmap('power', 30), 40, H - 66);
        text(c, 'Desligar o computador', 82, H - 59, { size: 16, color: '#fff' });
        text(c, 'Você pode adicionar ou alterar contas no Painel de controle.', W - 40, H - 66, { size: 12, color: '#cfdefc', align: 'right' });
        text(c, 'Mas a conta da sua mãe é intocável.', W - 40, H - 48, { size: 12, color: '#cfdefc', align: 'right' });
    }

    _at(x, y) {
        return this.users.findIndex((_, i) => {
            const [a, b, w, h] = this.rect(i);
            return x >= a && x < a + w && y >= b && y < b + h;
        });
    }

    move(x, y) {
        const h = this._at(x, y);
        this.cursor = h >= 0 || (y > H - 76 && x < 280) ? 'hand' : 'arrow';
        if (h !== this.hover) {
            this.hover = h;
            this.dirty = true;
        }
    }

    down(x, y) {
        if (this.going) return;
        if (y > H - 76 && x < 280) return void this.os.shutdown();
        const i = this._at(x, y);
        if (i < 0) return;
        this.sel = i;
        this.dirty = true;
        if (i === 0) this.enter();
        else {
            this.os.sound('error');
            this.msg = 'Dica: aniversário de casamento (nem o pai sabe)';
        }
    }

    enter() {
        this.os.sound('click');
        this.going = 0.001;
    }

    key(ev) {
        if ((ev.key === 'Enter' || ev.key === ' ') && !this.going) this.enter();
    }
}

export class Shutdown {
    constructor(os, then) {
        this.os = os;
        this.then = then;
        this.t = 0;
        os.sound('shutdown');
    }

    tick(dt) {
        this.t += dt;
        this.os.disk(this.t < 1.8 ? 0.6 : 0);
        if (this.t > 2.6) this.then();
        return true;
    }

    paint(c) {
        welcomeBg(c);
        brand(c, 330, 370, 1.25, true);
        const s = this.t < 0.9 ? 'Salvando as suas configurações…' : this.t < 1.8 ? 'Desconectando da internet…' : 'O Nexus está sendo desligado…';
        text(c, s, 540, 372, { size: 19, color: '#fff' });
    }
}

/** "Agora é seguro desligar": fica até alguém apertar o botão do gabinete. */
export class SafeOff {
    constructor() {
        this.dirty = true;
    }

    tick() {
        const d = this.dirty;
        this.dirty = false;
        return d;
    }

    paint(c) {
        rect(c, 0, 0, W, H, '#000');
        const o = { size: 34, bold: true, color: '#e8861a', align: 'center', fam: '"Trebuchet MS", Verdana, "DejaVu Sans", sans-serif' };
        text(c, 'Agora é seguro desligar o', W / 2, 330, o);
        text(c, 'computador.', W / 2, 376, o);
        text(c, '(aperte o botão do gabinete)', W / 2, 446, { size: 16, color: '#8a5312', align: 'center' });
    }
}

export class Bsod {
    constructor(os, why = 'RAFA_CLICOU_ONDE_NAO_DEVIA') {
        this.os = os;
        this.why = why;
        this.t = 0;
        os.sound('bsod');
    }

    tick(dt) {
        this.t += dt;
        if (this.t < 6) this.os.disk(0.9);
        if (this.t > 8) this.os.reboot();
        const d = Math.round(Math.min(6.1, this.t) * 20);
        const ch = d !== this.last;
        this.last = d;
        return ch;
    }

    paint(c) {
        rect(c, 0, 0, W, H, '#0000a8');
        const dump = Math.min(100, Math.round(Math.max(0, this.t - 1) * 20));
        const L = ['Um problema foi detectado e o Nexus foi desligado para evitar danos', 'ao computador. E ao seu trabalho, que você não salvou.', '', this.why, '',
            'Se esta é a primeira vez que você vê esta tela, reinicie o computador.', 'Se é a segunda, chame o primo que entende de informática.', 'Se é a terceira, o primo é o problema.', '',
            'Verifique se há espaço suficiente em disco e se ninguém chutou o', 'gabinete recentemente. Desative qualquer programa que tenha vindo', 'num arquivo chamado "foto.jpg.exe".', '',
            'Informações técnicas:', '', '*** STOP: 0x00002004 (0xCAFEBABE, 0x00000002, 0xF00DBEEF, 0x56K00000)', '***   modem_56k.sys - Address F86B5A89 base at F86B5000', '',
            'Iniciando despejo da memória física', `Despejo da memória física para o disco: ${dump}`];
        L.forEach((s, i) => mono(c, s, 34, 46 + i * 31, '#fff', 18));
        if (dump >= 100) mono(c, 'Pressione qualquer tecla para reiniciar_', 34, 46 + 21 * 31, '#fff', 18);
    }

    key() { if (this.t > 1.5) this.os.reboot(); }

    down() { this.key(); }
}

/* ---------- protetores de tela ---------- */

export const SAVERS = { canos: 'Canos 3D', mystify: 'Linhas místicas', estrelas: 'Campo de estrelas', texto: 'Texto 3D', nenhum: '(Nenhum)' };

/**
 * Canos 3D: uma esfera sombreada é varrida ao longo de cada trecho sobre um z-buffer,
 * então canos que passam por trás ficam mesmo atrás. A borda da esfera mistura com o
 * fundo para não serrilhar.
 */
class Pipes {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        [this.canvas, this.c] = makeCanvas(w, h);
        this.reset();
    }

    reset() {
        const { w, h } = this;
        this.im = this.c.createImageData(w, h);
        for (let i = 3; i < this.im.data.length; i += 4) this.im.data[i] = 255;
        this.z = new Float32Array(w * h).fill(1e9);
        this.used = new Set();
        this.n = 0;
        this.c.putImageData(this.im, 0, 0);
        this.next();
    }

    next() {
        const hue = [[220, 60, 50], [60, 150, 230], [80, 200, 90], [240, 180, 40], [200, 200, 210], [180, 80, 210], [240, 120, 40]];
        this.col = hue[(Math.random() * hue.length) | 0];
        this.p = [((Math.random() * 13) | 0) - 6, ((Math.random() * 9) | 0) - 4, (Math.random() * 9) | 0];
        this.d = null;
        this.len = 0;
        this.k = 1;
        this.n++;
        this.ball(...this.p, 1.7);
    }

    turn() {
        const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].filter((d) => {
            const q = this.p.map((v, i) => v + d[i]);
            return Math.abs(q[0]) <= 7 && Math.abs(q[1]) <= 5 && q[2] >= 0 && q[2] <= 9 && !this.used.has(q.join());
        });
        if (!dirs.length || this.len > 46) return false;
        const same = this.d && dirs.find((d) => d.every((v, i) => v === this.d[i]));
        const nd = same && Math.random() < 0.55 ? same : dirs[(Math.random() * dirs.length) | 0];
        if (this.d && nd !== same) this.ball(...this.p, 1.45);
        this.d = nd;
        this.used.add(this.p.map((v, i) => v + nd[i]).join());
        this.k = 0;
        this.len++;
        return true;
    }

    /** `ax` (0 = x, 1 = y): no trecho reto a normal ignora o eixo do cano, senão ele sai anelado. */
    ball(x, y, z, s, ax = 2) {
        const { w, h } = this;
        const f = (w * 0.9) / (z + 9);
        const cx = w / 2 + x * f;
        const cy = h / 2 + y * f;
        const r = 0.2 * f * s;
        const zb = this.z;
        const px = this.im.data;
        const [R, G, B] = this.col;
        const x0 = Math.max(0, Math.floor(cx - r - 1));
        const x1 = Math.min(w - 1, Math.ceil(cx + r + 1));
        const y0 = Math.max(0, Math.floor(cy - r - 1));
        const y1 = Math.min(h - 1, Math.ceil(cy + r + 1));
        for (let j = y0; j <= y1; j++) {
            for (let i = x0; i <= x1; i++) {
                let nx = (i - cx) / r;
                let ny = (j - cy) / r;
                const d2 = nx * nx + ny * ny;
                const edge = (1 - Math.sqrt(d2)) * r;
                if (edge <= -0.5) continue;
                if (ax === 0) nx = 0;
                else if (ax === 1) ny = 0;
                const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
                const depth = z - nz * 0.2 * s;
                const o = j * w + i;
                if (depth >= zb[o]) continue;
                // difusa + especular (Blinn) com a luz em cima à esquerda; escurece com a distância
                const dif = Math.max(0, -nx * 0.5 - ny * 0.62 + nz * 0.6);
                const sp = Math.max(0, -nx * 0.34 - ny * 0.42 + nz * 0.84) ** 34;
                const fog = 1 - z * 0.055;
                const l = (0.16 + dif * 0.86) * fog;
                const a = Math.min(1, edge + 0.5);
                const q = o * 4;
                px[q] += (Math.min(255, R * l + 255 * sp * fog) - px[q]) * a;
                px[q + 1] += (Math.min(255, G * l + 255 * sp * fog) - px[q + 1]) * a;
                px[q + 2] += (Math.min(255, B * l + 255 * sp * fog) - px[q + 2]) * a;
                if (a >= 1) zb[o] = depth;
            }
        }
    }

    step(dt) {
        let left = dt * 9;
        while (left > 0) {
            if (this.k >= 1) {
                if (this.d) this.p = this.p.map((v, i) => v + this.d[i]);
                if (!this.turn()) {
                    this.ball(...this.p, 1.7);
                    if (this.n > 11) return void this.reset();
                    this.next();
                    if (!this.turn()) return;
                }
            }
            const s = 0.045;
            this.k += s;
            left -= s;
            const k = Math.min(1, this.k);
            this.ball(this.p[0] + this.d[0] * k, this.p[1] + this.d[1] * k, this.p[2] + this.d[2] * k, 1, this.d.findIndex(Boolean));
        }
        this.c.putImageData(this.im, 0, 0);
    }

    draw(c, dt) {
        this.step(dt);
        c.drawImage(this.canvas, 0, 0);
    }
}

class Mystify {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.t = 0;
        this.sh = [0, 1].map(() => ({
            p: Array.from({ length: 4 }, () => [Math.random() * w, Math.random() * h, (0.25 + Math.random() * 0.4) * w * 0.6 * (Math.random() < 0.5 ? -1 : 1), (0.25 + Math.random() * 0.4) * w * 0.5 * (Math.random() < 0.5 ? -1 : 1)]),
            tr: [], hue: Math.random() * 360
        }));
    }

    draw(c, dt) {
        rect(c, 0, 0, this.w, this.h, '#000');
        c.lineWidth = Math.max(1, this.w / 700);
        this.t += dt;
        const snap = this.t > 0.035;
        if (snap) this.t = 0;
        for (const s of this.sh) {
            for (const p of s.p) {
                p[0] += p[2] * dt;
                p[1] += p[3] * dt;
                if ((p[0] < 0 && p[2] < 0) || (p[0] > this.w && p[2] > 0)) p[2] *= -1;
                if ((p[1] < 0 && p[3] < 0) || (p[1] > this.h && p[3] > 0)) p[3] *= -1;
            }
            s.hue += dt * 22;
            if (snap) {
                s.tr.push(s.p.map((p) => [p[0], p[1]]));
                if (s.tr.length > 22) s.tr.shift();
            }
            s.tr.forEach((q, i) => {
                c.strokeStyle = `hsla(${s.hue + i * 3},95%,62%,${((i + 1) / s.tr.length) ** 1.5})`;
                c.beginPath();
                for (let k = 0; k < 4; k++) {
                    const a = q[k];
                    const b = q[(k + 1) % 4];
                    const mx = (a[0] + b[0]) / 2;
                    const my = (a[1] + b[1]) / 2;
                    k ? c.quadraticCurveTo(a[0], a[1], mx, my) : c.moveTo(mx, my);
                }
                const b = q[0];
                const d = q[1];
                c.quadraticCurveTo(b[0], b[1], (b[0] + d[0]) / 2, (b[1] + d[1]) / 2);
                c.stroke();
            });
        }
    }
}

class Stars {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.s = Array.from({ length: 420 }, () => [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()]);
    }

    draw(c, dt) {
        const { w, h } = this;
        rect(c, 0, 0, w, h, '#000');
        c.lineCap = 'round';
        for (const s of this.s) {
            const z0 = s[2];
            s[2] -= dt * 0.34;
            if (s[2] < 0.03) {
                s[0] = Math.random() * 2 - 1;
                s[1] = Math.random() * 2 - 1;
                s[2] = 1;
                continue;
            }
            const f = w * 0.3;
            const x = w / 2 + (s[0] / s[2]) * f;
            const y = h / 2 + (s[1] / s[2]) * f;
            if (x < 0 || y < 0 || x > w || y > h) {
                s[2] = 0;
                continue;
            }
            const b = 1 - s[2];
            c.strokeStyle = `rgba(${200 + b * 55},${215 + b * 40},255,${0.25 + b * 0.75})`;
            c.lineWidth = Math.max(0.6, (b * w) / 260);
            c.beginPath();
            c.moveTo(w / 2 + (s[0] / z0) * f, h / 2 + (s[1] / z0) * f);
            c.lineTo(x, y);
            c.stroke();
        }
    }
}

/** Texto extrudado: fatias empilhadas em profundidade giram em torno do eixo vertical. */
class Text3D {
    constructor(w, h, s) {
        this.w = w;
        this.h = h;
        this.s = s || 'Nexus XP';
        this.t = 0;
        this.x = w / 2;
        this.y = h / 2;
        this.vx = w * 0.07;
        this.vy = w * 0.05;
    }

    draw(c, dt) {
        const { w, h } = this;
        this.t += dt;
        rect(c, 0, 0, w, h, '#000');
        const size = w * 0.13;
        c.font = `bold ${size}px ${TITLE}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const tw = c.measureText(this.s).width;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        const mx = Math.min(w / 2 - 4, tw / 2);
        if (this.x < mx || this.x > w - mx) {
            this.vx *= -1;
            this.x = clamp(this.x, mx, w - mx);
        }
        if (this.y < size * 0.6 || this.y > h - size * 0.6) {
            this.vy *= -1;
            this.y = clamp(this.y, size * 0.6, h - size * 0.6);
        }
        const a = Math.sin(this.t * 0.9) * 1.15;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const N = 22;
        const depth = size * 0.32;
        c.lineJoin = 'round';
        for (let i = 0; i <= N; i++) {
            const z = (i / N - 0.5) * depth;
            c.setTransform(cs, sn * 0.08, 0, 1, this.x + sn * z, this.y + z * 0.1);
            const k = i / N;
            if (i < N) c.fillStyle = `hsl(${(this.t * 24) % 360},80%,${12 + k * 20}%)`;
            else {
                const hu = (this.t * 24) % 360;
                c.fillStyle = vgrad(c, -size / 2, size / 2, `hsl(${hu},95%,82%)`, `hsl(${hu},90%,58%)`, `hsl(${hu + 20},90%,40%)`);
            }
            c.fillText(this.s, 0, 0);
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
    }
}

export function makeSaver(kind, w, h, o = {}) {
    if (kind === 'canos') return new Pipes(w, h);
    if (kind === 'mystify') return new Mystify(w, h);
    if (kind === 'texto') return new Text3D(w, h, o.text);
    return new Stars(w, h);
}

export class Saver {
    constructor(os) {
        this.os = os;
        this.s = makeSaver(os.saver, W, H, { text: os.saverText });
        this.acc = 0;
    }

    tick(dt) {
        this.acc += dt;
        return true;
    }

    paint(c) {
        this.s.draw(c, Math.min(0.1, this.acc));
        this.acc = 0;
    }

    key() { this.os.wake(); }

    down() { this.os.wake(); }

    move() { this.os.wake(); }
}
export { pad2 };
