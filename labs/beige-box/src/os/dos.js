/**
 * Interpretador de comandos: usado em tela cheia (disquete de boot) e no Prompt de comando.
 *
 * Cobrinha (modo texto): grade COLS×ROWS; a cada passo a cabeça avança uma casa. Comer dá
 * 10 pontos e +2 de corpo; bater na parede ou em si mesma encerra. O passo começa em
 * 120 ms e cai 4 ms por comida, até 55 ms.
 */
import { MONO, pad2, rect, store, text } from './gfx.js?v=1';
import { Fs } from './fs.js?v=1';
import { Net } from './net.js?v=1';

const GREY = '#c4c7c4';
const SN_W = 39;
const SN_H = 20;

export class DosShell {
    constructor(os, o = {}) {
        this.os = os;
        this.full = !!o.full;
        this.rows = o.rows || 25;
        this.color = GREY;
        this.lines = [];
        this.input = '';
        this.hist = [];
        this.hi = 0;
        this.cwd = o.cwd || os.fs.c;
        this.queue = [];
        this.game = null;
        this.dirty = true;
        this.onExit = o.onExit;
        for (const l of o.intro || []) this.put(l);
    }

    put(s = '', color) {
        for (const l of String(s).split('\n')) {
            for (let i = 0; i < Math.max(1, l.length); i += 80) this.lines.push([l.slice(i, i + 80), color]);
        }
        if (this.lines.length > 400) this.lines.splice(0, this.lines.length - 400);
        this.dirty = true;
    }

    get prompt() {
        return `${Fs.path(this.cwd)}>`;
    }

    /** Imprime aos poucos, para comandos "demorados". */
    slow(list, step = 0.35, done) {
        this.queue = list.map((l, i) => [step * (i + 1), l]);
        this.done = done;
        this.qt = 0;
    }

    tick(dt) {
        if (this.queue.length) {
            this.qt += dt;
            while (this.queue.length && this.qt >= this.queue[0][0]) {
                const [, l] = this.queue.shift();
                this.put(...(Array.isArray(l) ? l : [l]));
            }
            if (!this.queue.length) {
                const d = this.done;
                this.done = null;
                d?.();
            }
        }
        if (this.game) this._snakeTick(dt);
        this.t = (this.t || 0) + dt;
        const b = Math.floor(this.t * 2.6);
        if (b !== this.b) {
            this.b = b;
            this.dirty = true;
        }
        const d = this.dirty;
        this.dirty = false;
        return d;
    }

    key(ev) {
        const k = ev.key;
        if (this.game) {
            this._snakeKey(k);
            return true;
        }
        if (this.queue.length) return true;
        this.dirty = true;
        this.t = 0;
        if (k === 'Enter') {
            const s = this.input;
            this.put(this.prompt + s);
            this.input = '';
            if (s.trim()) {
                this.hist.push(s);
                this.hi = this.hist.length;
                this.exec(s.trim());
            }
        } else if (k === 'Backspace') this.input = this.input.slice(0, -1);
        else if (k === 'ArrowUp' || k === 'ArrowDown') {
            this.hi = Math.max(0, Math.min(this.hist.length, this.hi + (k === 'ArrowUp' ? -1 : 1)));
            this.input = this.hist[this.hi] || '';
        } else if (k === 'Tab') {
            const p = this.input.split(' ').pop().toLowerCase();
            const m = p && this.cwd.children?.find((n) => n.name.toLowerCase().startsWith(p));
            if (m) this.input = this.input.slice(0, this.input.length - p.length) + m.name;
        } else if (k === 'Escape') this.input = '';
        else if (k.length === 1 && !ev.ctrl && !ev.alt && this.input.length < 60) this.input += k;
        else return false;
        return true;
    }

    exec(s) {
        const os = this.os;
        const sp = s.indexOf(' ');
        const cmd = (sp < 0 ? s : s.slice(0, sp)).toLowerCase();
        const arg = sp < 0 ? '' : s.slice(sp + 1).trim().replace(/^"|"$/g, '');
        const find = (n) => this.cwd.children?.find((k) => k.name.toLowerCase() === n.toLowerCase()) || os.fs.resolve(n);
        os.disk(0.4);
        if (/^[acd]:$/.test(cmd)) {
            const d = os.fs.resolve(cmd);
            if (cmd === 'a:') os.fdLed(0.8);
            if (cmd === 'd:') os.cdLed(0.8);
            if (!d) {
                this.slow(['', `Unidade ${cmd.toUpperCase()} não está pronta. Tem ${cmd === 'a:' ? 'disquete' : 'CD'} aí dentro?`, ''], 0.4);
                os.sound('error');
            } else this.cwd = d;
            return;
        }
        switch (cmd) {
            case 'help': case 'ajuda': case '?':
                this.put('\nDIR      lista os arquivos          CD pasta    entra na pasta (CD .. volta)\nTYPE arq mostra um texto            CLS         limpa a tela\nVER      versão do sistema          DATE, TIME  data e hora\nTREE     árvore de pastas           MEM         memória\nPING end testa a conexão            IPCONFIG    configuração de rede\nA: C: D: troca de unidade           COLOR xx    cor do texto (ex.: 0a)\nCOBRA    joguinho da cobrinha       DEL arq     apaga\nWIN      inicia o Nexus XP          EXIT        sai\n');
                break;
            case 'dir': this._dir(arg ? find(arg) : this.cwd); break;
            case 'cls': this.lines.length = 0; break;
            case 'ver': this.put(this.full ? '\nNX-DOS versão 6.22\n' : '\nNexus XP [versão 5.1.2004] (cópia do Beto)\n'); break;
            case 'cd': case 'chdir': {
                if (!arg) { this.put(Fs.path(this.cwd)); break; }
                let n = this.cwd;
                for (const [i, p] of arg.split('\\').entries()) {
                    if (p === '..') n = n.letter ? n : n.parent || n;
                    else if (p === '' || p === '.') { if (p === '' && !i) n = os.fs.resolve(Fs.path(n).slice(0, 2)) || os.fs.c; }
                    else n = /^[acd]:$/i.test(p) ? os.fs.resolve(p) : n?.children?.find((k) => k.name.toLowerCase() === p.toLowerCase() && k.children);
                    if (!n) break;
                }
                if (n) this.cwd = n;
                else this.put('O sistema não pode encontrar o caminho especificado.');
                break;
            }
            case 'type': {
                const f = arg && find(arg);
                if (f?.body != null) {
                    this.put(`\n${f.rich ? f.body : f.body}\n`);
                    if (this.cwd.letter === 'A:') os.fdLed(0.8);
                } else this.put(arg ? `Arquivo não encontrado ou ilegível para humanos: ${arg}` : 'Uso: TYPE arquivo.txt');
                break;
            }
            case 'del': case 'erase': {
                const f = arg && find(arg);
                if (!f || f.children) this.put('Não foi possível localizar o arquivo.');
                else if (Fs.path(f).includes('NEXUS')) this.put('Acesso negado. O sistema agradece a tentativa.');
                else { os.fs.toTrash(f); os.fsChanged(); this.put('Apagado. (Está na Lixeira, relaxa.)'); }
                break;
            }
            case 'date': this.put('Data atual: sáb 16/10/2004'); break;
            case 'time': { const n = os.now(); this.put(`Hora atual: ${pad2(n.getHours())}:${pad2(n.getMinutes())}:${pad2(n.getSeconds())}`); break; }
            case 'echo': this.put(arg || 'ECHO está ativado.'); break;
            case 'mem': this.put('\n  655.360 bytes de memória convencional\n  536.870.912 bytes no total, dos quais o antivírus usa quase tudo\n'); break;
            case 'color': {
                const p = ['#101010', '#3f6dff', '#3fbf4a', '#3fc7c7', '#d8483c', '#c75ac7', '#c9a52c', GREY, '#808080', '#7f9dff', '#5dff6a', '#7ffcfc', '#ff7a6a', '#ff8aff', '#ffff6a', '#ffffff'];
                this.color = p[parseInt((arg || '7').slice(-1), 16)] || GREY;
                break;
            }
            case 'tree': {
                const walk = (n, pre, d) => (n.children || []).filter((k) => k.children).forEach((k, i, a) => {
                    this.put(`${pre}${i === a.length - 1 ? '└───' : '├───'}${k.name}`);
                    if (d < 3) walk(k, pre + (i === a.length - 1 ? '    ' : '│   '), d + 1);
                });
                this.put(Fs.path(this.cwd));
                walk(this.cwd, '', 0);
                break;
            }
            case 'format':
                this.put(`\nATENÇÃO: TODOS OS DADOS DA UNIDADE ${(arg || 'C:').toUpperCase()} SERÃO PERDIDOS!`);
                this.slow(['Formatando 1%…', 'Formatando 2%…', 'Formatando 3%…', '', ['Brincadeira. A sua mãe pediu para desativar este comando.', '#ffd86a'], ''], 0.6);
                break;
            case 'ping': {
                const h = arg || 'achaqui.com.br';
                if (!os.net.online) { this.put(`Não foi possível encontrar o host ${h}. Tem certeza de que está conectado?`); break; }
                const ms = () => (os.net.mode === 'dial' ? 180 + ((Math.random() * 140) | 0) : 34 + ((Math.random() * 22) | 0));
                this.slow([`Disparando contra ${h} [200.177.${(Math.random() * 250) | 0}.${(Math.random() * 250) | 0}] com 32 bytes de dados:`, '', ...Array.from({ length: 4 }, () => `Resposta: bytes=32 tempo=${ms()}ms TTL=54`), '', 'Perda: 0 (o que já é uma vitória)'], 0.5);
                break;
            }
            case 'ipconfig':
                this.put(`\nConfiguração de IP do Nexus\n\n   Estado . . . . . . . . : ${os.net.label}\n   Endereço IP . . . . . . : ${os.net.online ? '200.158.4.16' : '0.0.0.0'}\n   Pulsos nesta ligação. . : ${os.net.pulses}${os.net.mode === 'dial' && Net.cheap(os.now()) ? ' (pulso único)' : ''}\n`);
                break;
            case 'cobra': case 'cobra.exe': case 'cobrinha': case 'snake': this._snake(); break;
            case 'win': case 'nexus':
                if (this.full) this.slow(['', 'Iniciando o Nexus XP…'], 0.3, () => os.toBoot());
                else this.put('Você já está dentro do Nexus. É tipo aquele filme.');
                break;
            case 'exit': case 'sair':
                if (this.onExit) this.onExit();
                else this.put('Não há para onde sair. Digite WIN.');
                break;
            case 'xyzzy': this._secret(); break;
            case 'derreter.exe': case 'derreter': case 'terremoto': case 'terremoto.exe': case 'instalar': case 'instalar.exe': case 'revista': case 'revista.exe': {
                const f = find(cmd.endsWith('.exe') ? cmd : `${cmd}.exe`);
                if (this.full) this.put('Este programa requer o Nexus XP.');
                else if (f) os.openNode(f);
                else this.put(`'${cmd}' não está nesta pasta.`);
                break;
            }
            default: {
                const f = find(cmd) || find(`${cmd}.exe`);
                if (f && !this.full && !f.children) os.openNode(f);
                else if (f) this.put('Este programa requer o Nexus XP. Digite WIN.');
                else this.put(`'${cmd}' não é reconhecido como um comando interno\nou externo, um programa operável ou um arquivo em lotes.`);
            }
        }
    }

    _dir(n) {
        if (!n?.children) return void this.put('Arquivo não encontrado');
        const r = this.os;
        this.put(` O volume na unidade ${Fs.path(n).slice(0, 1)} é ${n.label || (Fs.path(n)[0] === 'C' ? 'RAFA_HD' : 'SEM NOME')}\n Pasta de ${Fs.path(n)}\n`);
        let f = 0;
        let sz = 0;
        for (const k of n.children) {
            const dir = !!k.children;
            const b = dir ? 0 : (k.body?.length || k.size * 1024);
            f += dir ? 0 : 1;
            sz += b;
            this.put(`16/10/2004  14:07  ${dir ? '<DIR>         ' : b.toLocaleString('pt-BR').padStart(14)}  ${k.name}`);
        }
        this.put(`${String(f).padStart(15)} arquivo(s) ${sz.toLocaleString('pt-BR').padStart(14)} bytes\n${String(n.children.length - f).padStart(15)} pasta(s)   ${{ A: '1.024', D: '0' }[Fs.path(n)[0]] || '9.663.676.416'} bytes disponíveis\n`);
        r.disk(0.6);
    }

    _secret() {
        this.os.sound('win');
        this.color = '#5dff6a';
        this.slow([['', '#5dff6a'], ['  .-""""""-.', '#ff7ab8'], [' /  RAFA +  \\    ALGORITMO DO AMOR v1.0', '#ff7ab8'], ['|     JU     |   calculando compatibilidade…', '#ff7ab8'], [' \\   = <3   /', '#ff7ab8'], ["  '-......-'", '#ff7ab8'], '', 'compatibilidade: 97%', 'os outros 3% são a mãe usando o telefone.', '', 'Dica do sistema: mande "quer ir no cinema?" para ela no Papo. Vai que.', ''], 0.35, () => { this.os.flags.xyzzy = true; });
    }

    /* ---------- cobrinha ---------- */

    _snake() {
        this.game = { body: [[10, 10], [9, 10], [8, 10]], dir: [1, 0], turn: [], grow: 2, pts: 0, t: 0, over: false, best: store.get('cobra', 0) };
        this._food();
        this.dirty = true;
    }

    _food() {
        const g = this.game;
        do g.food = [(Math.random() * SN_W) | 0, (Math.random() * SN_H) | 0]; while (g.body.some((b) => b[0] === g.food[0] && b[1] === g.food[1]));
    }

    _snakeKey(k) {
        const g = this.game;
        const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[k.length === 1 ? k.toLowerCase() : k];
        if (k === 'Escape') {
            this.game = null;
            this.put(`Cobrinha encerrada. Pontos: ${g.pts}`);
        } else if (g.over && (k === 'Enter' || k === ' ')) this._snake();
        else if (d && g.turn.length < 3) {
            // a repetição automática da tecla não pode encher a fila de curvas
            const u = g.turn[g.turn.length - 1] || g.dir;
            if (d[0] !== u[0] || d[1] !== u[1]) g.turn.push(d);
        }
    }

    /** Toque: vira na direção do dedo em relação à cabeça. */
    down(x, y, w, h) {
        const g = this.game;
        if (!g) return;
        if (g.over) return void this._snake();
        const hx = ((g.body[0][0] + 0.5) / SN_W) * w;
        const hy = ((g.body[0][1] + 2) / (SN_H + 4)) * h;
        const dx = x - hx;
        const dy = y - hy;
        if (g.dir[0]) g.turn.push([0, dy > 0 ? 1 : -1]);
        else g.turn.push([dx > 0 ? 1 : -1, 0]);
    }

    _snakeTick(dt) {
        const g = this.game;
        if (g.over) return;
        g.t += dt;
        const step = Math.max(0.055, 0.12 - g.pts * 0.0004);
        if (g.t < step) return;
        g.t = 0;
        const n = g.turn.shift();
        if (n && (n[0] !== -g.dir[0] || n[1] !== -g.dir[1])) g.dir = n;
        const hd = [g.body[0][0] + g.dir[0], g.body[0][1] + g.dir[1]];
        this.dirty = true;
        if (hd[0] < 0 || hd[1] < 0 || hd[0] >= SN_W || hd[1] >= SN_H || g.body.some((b) => b[0] === hd[0] && b[1] === hd[1])) {
            g.over = true;
            this.os.sound('error');
            if (g.pts > g.best) store.set('cobra', (g.best = g.pts));
            return;
        }
        g.body.unshift(hd);
        if (hd[0] === g.food[0] && hd[1] === g.food[1]) {
            g.pts += 10;
            g.grow += 2;
            this.os.sound('pickup');
            this._food();
        }
        if (g.grow > 0) g.grow--;
        else g.body.pop();
    }

    /* ---------- pintura ---------- */

    paint(c, x, y, w, h) {
        rect(c, x, y, w, h, '#000');
        const lh = h / this.rows;
        const size = Math.floor(Math.min(lh * 0.8, (w / 80) * 1.64));
        const T = (s, col, row, color, bold) => text(c, s, x + 6 + (col * (w - 12)) / 80, y + row * lh + lh * 0.5, { fam: MONO, size, color, mid: true, bold });
        if (this.game) return void this._paintSnake(c, x, y, w, h, T);
        const list = [...this.lines, ...(this.queue.length ? [] : [[this.prompt + this.input + (Math.floor((this.t || 0) * 2.6) % 2 ? '' : '_'), null]])];
        list.slice(-this.rows).forEach(([s, k], i) => { if (s) T(s, 0, i, k || this.color); });
    }

    _paintSnake(c, x, y, w, h, T) {
        const g = this.game;
        const cw = (w - 12) / (SN_W + 1);
        const ch = h / (SN_H + 5);
        const gx = x + 6 + cw / 2;
        const gy = y + ch * 2.5;
        T(`COBRINHA   Pontos: ${g.pts}   Recorde: ${g.best}`, 1, 0.6, '#ffff6a', true);
        rect(c, gx - 4, gy - 4, SN_W * cw + 8, SN_H * ch + 8, '#06120a', '#5dff6a');
        g.body.forEach((b, i) => rect(c, gx + b[0] * cw + 1, gy + b[1] * ch + 1, cw - 2, ch - 2, i ? (i % 2 ? '#2fae3f' : '#3fc74f') : '#d4ff6a'));
        rect(c, gx + g.food[0] * cw + 3, gy + g.food[1] * ch + 3, cw - 6, ch - 6, '#ff5a4a');
        text(c, 'Setas ou WASD movem   |   ESC sai', x + 12, y + h - ch * 1.6, { fam: MONO, size: 14, color: '#808080' });
        if (g.over) {
            rect(c, x + w / 2 - 190, y + h / 2 - 50, 380, 90, '#000', '#ff5a4a');
            text(c, 'A COBRA BATEU!', x + w / 2, y + h / 2 - 34, { fam: MONO, size: 22, color: '#ff5a4a', align: 'center', bold: true });
            text(c, 'ENTER ou toque para jogar de novo', x + w / 2, y + h / 2 + 6, { fam: MONO, size: 14, color: '#c4c7c4', align: 'center' });
        }
    }
}

/** DOS em tela cheia, iniciado pelo disquete de boot. */
export class DosScreen {
    constructor(os) {
        this.os = os;
        this.sh = new DosShell(os, {
            full: true, rows: 28, cwd: os.fs.a || os.fs.c,
            intro: ['Iniciando NX-DOS a partir do disquete…', '', 'HIMEM testando a memória estendida… feito.', 'Driver de mouse carregado (aqui ele não faz nada).', '', 'NX-DOS versão 6.22', '(C) 1994 Nexus Sistemas. Disco do Beto.', '', 'Digite HELP para ver os comandos, COBRA para jogar ou WIN para o Nexus.', '']
        });
    }

    tick(dt) { return this.sh.tick(dt); }

    paint(c) { this.sh.paint(c, 0, 0, 1024, 768); }

    key(ev) { this.sh.key(ev); }

    down(x, y) { this.sh.down(x, y, 1024, 768); }
}
