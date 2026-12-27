/**
 * Navegador Órbita.
 *
 * Carregamento progressivo: primeiro chega o HTML (a página aparece de cima para baixo na
 * proporção dos bytes recebidos), depois as imagens, até 3 por vez, cada uma se revelando
 * linha a linha. Todos os bytes passam por os.net, então discada e ADSL se comportam como
 * na vida real, inclusive quando outra coisa disputa a banda.
 */
import { blob, clamp, grad, hgrad, line, makeCanvas, para, rect, rrect, text, vgrad, wrap } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { drawProgress, newText, rich } from '../ui.js?v=1';
import { findPage } from './sites.js?v=1';

const HOME = 'www.tamborim.com.br';
export const BARS = [['BuscaMax Toolbar', '#ff8a1f', '#ffd36a'], ['CarinhaFeliz Plus', '#3fae4a', '#c6f08a'], ['PromoBarra 3000', '#c43bb0', '#ffc2f0']];
const FAVS = [['globe', 'Tamborim — o portal', 'www.tamborim.com.br'], ['search', 'Achaqui', 'www.achaqui.com.br'], ['users', 'Ciranda', 'www.ciranda.com'], ['camera', 'Flog da Ju', 'www.fotodiario.net/ju_rock'], ['house', 'Minha home page!!', 'www.cidadela.com.br/neopolis/1337'], ['music', 'Palhetada (cifras)', 'www.palhetada.com.br'], ['pad', 'Jogos do Zé', 'www.jogosdoze.com.br'], ['mail', 'CorreioLegal', 'www.correiolegal.com.br']];
const imgCache = new Map();
const seen = new Set(); // recursos já baixados (cache do navegador)

const clean = (u) => u.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();

/** Ajudante das páginas: texto, links, imagens que carregam pela rede. */
export class Page {
    constructor(b, ui) {
        this.b = b;
        this.ui = ui;
        this.c = ui.c;
        this.os = b.os;
        this.n = 0;
        this.time = b.os.time;
    }

    t(s, x, y, o) { return text(this.c, s, x, y, o); }

    p(s, x, y, max, o) { return para(this.c, s, x, y, max, o); }

    rich(s, x, y, max, o) { return rich(this.c, s, x, y, max, o); }

    box(x, y, w, h, fill, stroke, r = 0) {
        if (r) rrect(this.c, x, y, w, h, r, fill, stroke);
        else rect(this.c, x, y, w, h, fill, stroke);
    }

    a(s, x, y, url, o = {}) {
        const fn = typeof url === 'function' ? url : () => this.b.go(url);
        return this.ui.link(`a${this.n++}`, s, x, y, fn, { href: typeof url === 'string' ? url : null, ...o });
    }

    /** Link com quebra de linha; devolve o y seguinte. */
    ap(s, x, y, max, url, o = {}) {
        const id = `a${this.n++}`;
        const size = o.size || 12;
        const lh = o.lh || Math.round(size * 1.35);
        const ls = wrap(this.c, s, max, o);
        const over = this.ui.over(id);
        ls.forEach((l, i) => text(this.c, l, x, y + i * lh, { ...o, color: over ? '#ff5a00' : o.color || '#0033cc', under: o.under !== false || over }));
        this.ui.hot(id, x, y - 2, max, ls.length * lh + 4, { click: typeof url === 'function' ? url : () => this.b.go(url), cursor: 'hand', href: typeof url === 'string' ? url : null });
        return y + ls.length * lh;
    }

    hit(x, y, w, h, url, o = {}) {
        const id = `a${this.n++}`;
        this.ui.hot(id, x, y, w, h, { click: typeof url === 'function' ? url : () => this.b.go(url), cursor: 'hand', href: typeof url === 'string' ? url : null, ...o });
        return this.ui.over(id);
    }

    btn(s, x, y, w, h, fn, o) { this.ui.button(`b${this.n++}`, x, y, w, h, s, fn, o); }

    field(id, x, y, w, h, st, o) { this.ui.field(id, x, y, w, h, st, o); }

    /** Pede repintura contínua (jogos, letreiros) ou a `fps` quadros. */
    anim(fps = 30) { this.b.animFps = Math.max(this.b.animFps, fps); }

    /**
     * Imagem com peso em KB. `src`: canvas pronto ou função (c, w, h) desenhada uma vez.
     * Enquanto carrega, mostra só as linhas que já chegaram.
     */
    img(id, x, y, w, h, src, kb = 8, url) {
        const { c, b } = this;
        const k = b.need(id, kb * 1024);
        if (this.ui.visible(y, h)) {
            if (k <= 0) {
                rect(c, x, y, w, h, '#f4f4f4', '#b9b9b9');
                if (w > 30 && h > 26) {
                    rect(c, x + 4, y + 4, 14, 16, '#fff', '#9a9a9a');
                    blob(c, x + 9, y + 10, 2, 2, '#e0402a');
                    rect(c, x + 7, y + 14, 8, 3, '#3a9d3a');
                }
            } else {
                let im = src;
                if (typeof src === 'function') {
                    const key = `${id}@${w | 0}x${h | 0}`;
                    im = imgCache.get(key);
                    if (!im) {
                        const [cv, cc] = makeCanvas(w, h);
                        cc.lineCap = cc.lineJoin = 'round';
                        src(cc, w, h);
                        im = cv;
                        if (imgCache.size > 160) imgCache.clear();
                        imgCache.set(key, im);
                    }
                }
                // preenche o quadro cortando o excesso (object-fit: cover)
                const s = Math.max(w / im.width, h / im.height);
                const sw = w / s;
                const sh = h / s;
                const sx = (im.width - sw) / 2;
                const sy = (im.height - sh) / 2;
                const vis = Math.floor(h * Math.min(1, k));
                if (k < 1) rect(c, x, y, w, h, '#f1f1f1', '#cfcfcf');
                if (vis > 0) c.drawImage(im, sx, sy, sw, (sh * vis) / h, x, y, w, vis);
            }
        }
        if (url) this.hit(x, y, w, h, url);
    }
}

export function openBrowser(os, args = {}) {
    const old = os.wm.wins.find((w) => w.browser);
    if (old && !args.fresh) {
        os.wm.focusWin(old);
        if (args.url) old.browser.go(args.url);
        return old;
    }
    const b = new Browser(os);
    b.go(args.url || HOME);
    return b.win;
}

class Browser {
    constructor(os) {
        this.os = os;
        this.hist = [];
        this.i = -1;
        this.visited = [];
        this.page = null;
        this.sc = {};
        this.addr = newText();
        this.side = null;
        this.res = new Map();
        this.queue = [];
        this.live = 0;
        this.load = null;
        this.animFps = 0;
        this.at = 0;
        this.barQ = newText();
        this.win = os.wm.open({
            title: 'Órbita', icon: 'globe', resizable: true, w: 910, h: 690, minW: 560, minH: 380, x: 66, y: 22,
            menu: () => [
                { label: 'Arquivo', items: [{ label: 'Nova janela', icon: 'globe', action: () => openBrowser(os, { fresh: true }) }, { label: 'Imprimir…', icon: 'printer', action: () => this.print() }, { sep: true }, { label: 'Fechar', action: () => this.win.close() }] },
                { label: 'Exibir', items: [{ label: 'Atualizar', key: 'F5', action: () => this.reload() }, { label: 'Parar', key: 'Esc', action: () => this.stop() }, { sep: true }, { label: 'Favoritos', checked: this.side === 'fav', action: () => this.toggle('fav') }, { label: 'Histórico', checked: this.side === 'hist', action: () => this.toggle('hist') }] },
                { label: 'Favoritos', items: FAVS.map(([ic, label, url]) => ({ icon: ic, label, action: () => this.go(url) })) },
                { label: 'Ajuda', items: [{ label: 'Sobre o Órbita', icon: 'globe', action: () => os.alert({ title: 'Sobre o Órbita', text: 'Órbita 6.0\nNavegando a 56k com muito orgulho.\nEste navegador não tem abas. Ninguém sabe o que é isso.', icon: 'info', owner: this.win }) }] }
            ],
            paint: (ui, w, h) => this.paint(ui, w, h),
            tick: (dt) => this.tick(dt),
            key: (ev) => this.key(ev),
            onNet: (on) => { if (!on) this.stop(true); },
            onClose: () => this.stop()
        });
        this.win.browser = this;
    }

    toggle(k) {
        this.side = this.side === k ? null : k;
        this.win.dirty = true;
    }

    /* ---------- navegação e rede ---------- */

    go(url, how) {
        const u = clean(url);
        if (!u) return;
        this.stop();
        if (!how) {
            this.hist.length = this.i + 1;
            this.hist.push(u);
            this.i++;
        }
        this.addr.v = `http://${u}`;
        this.addr.caret = this.addr.anchor = this.addr.v.length;
        this.win.focus = null;
        this.win.dirty = true;
        const net = this.os.net;
        if (!net.online) {
            this.show(findPage('erro:offline', this), u);
            this.os.sound('ding');
            return;
        }
        const pg = findPage(u, this);
        const cached = seen.has(`html:${u}`) && how === 'back';
        const load = (this.load = { u, k: 0, msg: `Localizando site: ${u.split('/')[0]}` });
        const start = () => {
            if (this.load !== load) return;
            load.msg = `Abrindo a página http://${u}`;
            load.job = net.get(cached ? 900 : pg.bytes || 12000, (k) => {
                load.k = k;
                if (k > 0.12 && this.page !== pg) this.show(pg, u);
                this.win.dirty = true;
            }, (ok) => {
                if (!ok || this.load !== load) return;
                seen.add(`html:${u}`);
                this.show(pg, u);
                this.load = null;
                this.win.dirty = true;
                if (!this.visited.includes(u)) this.visited.unshift(u);
                if (pg.popup && !this.os.flags.noPop && !this.os.flags[`pop${u}`]) {
                    this.os.flags[`pop${u}`] = true;
                    this.os.later(1.4, () => this.os.net.online && popup(this.os, { n: 0 }));
                }
            });
        };
        this.os.later(net.mode === 'dial' ? 0.7 : 0.2, start);
        this.os.sound('click');
    }

    show(pg, u) {
        if (this.page === pg) return;
        this.page?.leave?.();
        this.page = pg;
        this.url = u;
        this.sc = {};
        this.res.clear();
        this.queue = [];
        this.win.setTitle(`${pg.title} — Órbita`);
        this.win.dirty = true;
        pg.enter?.();
    }

    stop(lost) {
        if (this.load?.job) this.os.net.cancel(this.load.job);
        if (this.load && lost && this.page === null) this.show(findPage('erro:offline', this), this.load.u);
        this.load = null;
        for (const r of this.res.values()) if (r.job) this.os.net.cancel(r.job);
        this.queue = [];
        this.live = 0;
        this.win.dirty = true;
    }

    reload() {
        const u = this.hist[this.i];
        for (const id of this.res.keys()) seen.delete(id);
        this.page = null;
        if (u) this.go(u, 'reload');
    }

    back(d) {
        const j = this.i + d;
        if (j < 0 || j >= this.hist.length) return;
        this.i = j;
        this.go(this.hist[j], 'back');
    }

    /** Progresso (0..1) de um recurso; entra na fila na primeira vez que é pedido. */
    need(id, bytes) {
        if (seen.has(id)) return 1;
        let r = this.res.get(id);
        if (!r) {
            r = { id, bytes, k: 0 };
            this.res.set(id, r);
            this.queue.push(r);
        }
        return r.k;
    }

    _pump() {
        const net = this.os.net;
        while (net.online && this.live < 3 && this.queue.length) {
            const r = this.queue.shift();
            this.live++;
            r.job = net.get(r.bytes, (k) => {
                r.k = k;
                this.win.dirty = true;
            }, (ok) => {
                r.job = null;
                if (this.res.get(r.id) !== r) return;
                this.live--;
                if (ok) {
                    r.k = 1;
                    seen.add(r.id);
                }
                this.win.dirty = true;
            });
        }
    }

    get busy() {
        return !!this.load || this.live > 0 || this.queue.length > 0;
    }

    print() {
        const w = this.win;
        const [cv, c] = makeCanvas(w.w, w.h);
        c.drawImage(w.canvas, 0, 0);
        this.os.print(cv, this.page?.title || 'página');
    }

    tick(dt) {
        this._pump();
        if (this.busy || this.os.flags.bars) {
            this.at += dt;
            if (this.at > 0.12) {
                this.at = 0;
                this.win.dirty = true;
            }
        }
        this.page?.tick?.(dt);
        if (this.animFps && !this.win.minimized) {
            this.ft = (this.ft || 0) + dt;
            if (this.ft >= 1 / this.animFps - 0.004) {
                this.ft = 0;
                this.win.dirty = true;
            }
        }
    }

    key(ev) {
        const k = ev.key;
        if (this.page?.key?.(ev)) return true;
        if (k === 'F5') this.reload();
        else if (k === 'Escape') this.stop();
        else if (k === 'Backspace') this.back(-1);
        else if (k === 'PageDown' || k === ' ') this.sc.scroll = (this.sc.scroll || 0) + 380;
        else if (k === 'PageUp') this.sc.scroll = (this.sc.scroll || 0) - 380;
        else if (k === 'ArrowDown') this.sc.scroll = (this.sc.scroll || 0) + 40;
        else if (k === 'ArrowUp') this.sc.scroll = (this.sc.scroll || 0) - 40;
        else if (k === 'Home') this.sc.scroll = 0;
        else if (k === 'End') this.sc.scroll = 1e6;
        else return false;
        return true;
    }

    /* ---------- pintura ---------- */

    paint(ui, w, h) {
        const c = ui.c;
        const os = this.os;
        this.animFps = 0;
        rect(c, 0, 0, w, 44, vgrad(c, 0, 44, '#f7f5ee', '#e6e2d1'));
        const round = (id, x, on, dir, fn, r = 15) => {
            c.globalAlpha = on ? 1 : 0.38;
            blob(c, x + 16, 22, r, r, grad(c, x, 6, x + 30, 38, ui.over(id) ? '#d6ffc4' : '#b6ee9d', '#2f8f1c'), '#256b16', 1);
            c.strokeStyle = '#fff';
            c.lineWidth = 3;
            c.lineCap = 'round';
            c.lineJoin = 'round';
            c.beginPath();
            c.moveTo(x + 16 + dir * -6, 22);
            c.lineTo(x + 16 + dir * 7, 22);
            c.moveTo(x + 16 + dir * -1, 16);
            c.lineTo(x + 16 + dir * -7, 22);
            c.lineTo(x + 16 + dir * -1, 28);
            c.stroke();
            c.lineCap = 'butt';
            c.globalAlpha = 1;
            if (on) ui.hot(id, x, 4, 34, 36, { click: fn, tip: id });
        };
        round('Voltar', 6, this.i > 0, 1, () => this.back(-1));
        text(c, 'Voltar', 42, 22, { mid: true, color: this.i > 0 ? '#000' : '#999' });
        round('Avançar', 84, this.i < this.hist.length - 1, -1, () => this.back(1), 12);
        ui.tool('stop', 124, 5, 34, 34, 'error', '', () => this.stop(), { tip: 'Parar', disabled: !this.busy });
        ui.tool('rl', 160, 5, 34, 34, 'restart', '', () => this.reload(), { tip: 'Atualizar' });
        ui.tool('hm', 196, 5, 34, 34, 'house', '', () => this.go(HOME), { tip: 'Página inicial' });
        line(c, 236, 8, 236, 36, '#c8c4b0');
        ui.tool('sr', 242, 5, 98, 34, 'search', 'Pesquisar', () => this.go('www.achaqui.com.br'));
        ui.tool('fv', 342, 5, 96, 34, 'star', 'Favoritos', () => this.toggle('fav'), { on: this.side === 'fav' });
        ui.tool('hs', 440, 5, 96, 34, 'clock2', 'Histórico', () => this.toggle('hist'), { on: this.side === 'hist' });
        ui.tool('pr', 540, 5, 34, 34, 'printer', '', () => this.print(), { tip: 'Imprimir' });
        // logo girando enquanto carrega
        rect(c, w - 46, 0, 46, 44, '#0b1a44');
        c.save();
        c.translate(w - 23, 22);
        if (this.busy) c.rotate(Math.sin(os.time * 5) * 0.5);
        icon(c, 'globe', -15, -15, 30);
        c.restore();
        // endereço
        rect(c, 0, 44, w, 27, '#ece9d8');
        line(c, 0, 44, w, 44, '#d2cebc');
        text(c, 'Endereço', 8, 57.5, { mid: true, color: '#6a6a60' });
        rect(c, 66, 47, w - 130, 21, '#fff', '#7f9db9');
        icon(c, 'globe', 70, 49.5, 16);
        const goAddr = () => {
            const v = this.addr.v.trim();
            if (/\.|:/.test(v)) this.go(v);
            else if (v) this.go(`www.achaqui.com.br/busca?q=${v}`);
        };
        ui.field('addr', 88, 48, w - 154, 19, this.addr, { bare: true, enter: goAddr });
        ui.tool('ir', w - 60, 46, 54, 23, 'run', 'Ir', goAddr);
        let top = 71;
        for (let i = 0; i < (os.flags.bars || 0); i++) top = this.bar(ui, i, top, w);
        const bh = h - top - 22;
        let x0 = 0;
        if (this.side) {
            x0 = 206;
            this.sidebar(ui, top, x0, bh);
        }
        const pg = this.page;
        const vw = w - x0;
        if (!pg) {
            rect(c, x0, top, vw, bh, '#fff', '#a5a18c');
        } else {
            const bg = pg.bg || '#fff';
            ui.scroller('page', x0, top, vw, bh, this.sc, (iw) => {
                const g = new Page(this, ui);
                const k = this.load && this.load.u === this.url ? this.load.k : 1;
                if (k < 1) {
                    // HTML incompleto: só o topo da página existe por enquanto
                    c.save();
                    c.beginPath();
                    c.rect(0, 0, iw, Math.max(60, (this.sc.total || 1000) * k));
                    c.clip();
                }
                const hh = pg.paint(g, iw, bh);
                if (k < 1) c.restore();
                return Math.max(hh, bh - 2);
            }, { bg, always: true, border: '#a5a18c' });
        }
        // status
        const hv = this.win.hotId && this.win.byId(this.win.hotId);
        const href = hv?.href;
        const left = [...this.res.values()].filter((r) => r.k < 1).length;
        const msg = href ? `http://${clean(href)}` : this.load ? this.load.msg : left ? (os.net.online ? `(${left} ${left === 1 ? 'item restante' : 'itens restantes'}) Baixando imagens…` : 'Conexão perdida. Faltaram pedaços.') : 'Concluído';
        rect(c, 0, h - 22, w, 22, vgrad(c, h - 22, h, '#f3f1e6', '#e4e0cd'));
        rect(c, 0, h - 22, w, 1, '#c9c5b2');
        icon(c, 'globe', 5, h - 19, 16);
        text(c, msg, 27, h - 11, { mid: true, size: 11, max: w - 330 });
        if (this.busy) {
            const all = [...this.res.values()];
            const p = this.load ? this.load.k * 0.4 : 0.4 + 0.6 * (all.length ? all.reduce((s, r) => s + r.k, 0) / all.length : 1);
            drawProgress(c, w - 290, h - 18, 110, 14, p);
        }
        text(c, os.net.online ? `${(os.net.rate / 1024).toFixed(1).replace('.', ',')} KB/s` : 'off-line', w - 118, h - 11, { mid: true, size: 11, align: 'right', color: '#444' });
        line(c, w - 108, h - 18, w - 108, h - 4, '#c9c5b2');
        icon(c, os.net.online ? 'net' : 'error', w - 100, h - 19, 16);
        text(c, os.net.mode === 'dial' ? 'Discada' : os.net.mode === 'adsl' ? 'ADSL' : 'Sem rede', w - 80, h - 11, { mid: true, size: 11 });
    }

    bar(ui, i, top, w) {
        const c = ui.c;
        const [name, a, b] = BARS[i];
        rect(c, 0, top, w, 28, vgrad(c, top, top + 28, '#fff', b));
        line(c, 0, top + 27, w, top + 27, a);
        rrect(c, 6, top + 4, 124, 20, 9, vgrad(c, top + 4, top + 24, b, a), a);
        text(c, name, 68, top + 14, { mid: true, bold: true, size: 11, align: 'center', color: '#fff', shadow: 'rgba(0,0,0,.4)', max: 118 });
        ui.field(`bq${i}`, 138, top + 4, 130, 20, this.barQ, { size: 11, hint: 'busque aqui!!', enter: () => this.go(`www.achaqui.com.br/busca?q=${this.barQ.v}`) });
        const ads = ['Você ganhou 1.000 carinhas!', 'Clique e emagreça digitando', 'Toques polifônicos: envie CHUVA', 'Descubra quem te bloqueou no Papo', 'Seu PC está lento? (é por minha causa)'];
        const ad = ads[(Math.floor(this.os.time / 3) + i * 2) % ads.length];
        const on = this.os.time % 1 < 0.6;
        icon(c, 'smileybar', 278, top + 6, 16);
        ui.link(`bad${i}`, ad, 300, top + 8, () => popup(this.os, { n: 2 }), { color: on ? '#d3180e' : '#1f57c9', bold: true, size: 12 });
        ui.button(`bx${i}`, w - 82, top + 4, 74, 20, 'Remover', () => this.os.alert({ title: name, text: `Para remover a ${name}, abra o Painel de controle e vá em "Programas".\n(Ela volta sozinha se você clicar em qualquer coisa que pisca.)`, icon: 'question', owner: this.win }), { size: 11 });
        return top + 28;
    }

    sidebar(ui, top, w, h) {
        const c = ui.c;
        rect(c, 0, top, w, h, '#fff', '#a5a18c');
        rect(c, 1, top + 1, w - 2, 24, hgrad(c, 0, w, '#fbfaf5', '#dcd8c6'));
        text(c, this.side === 'fav' ? 'Favoritos' : 'Histórico (a mãe não sabe apagar)', 9, top + 13, { mid: true, bold: true, max: w - 40, size: 11 });
        ui.link('sdx', 'x', w - 16, top + 6, () => { this.side = null; }, { under: false, bold: true, color: '#555' });
        const list = this.side === 'fav' ? FAVS : this.visited.map((u) => ['globe', u, u]);
        list.slice(0, Math.floor((h - 34) / 24)).forEach(([ic, label, url], i) => {
            const y = top + 32 + i * 24;
            const id = `sf${i}`;
            if (ui.over(id)) rect(c, 3, y - 1, w - 6, 23, '#e2ecfb');
            icon(c, ic, 9, y + 2, 16);
            text(c, label, 31, y + 10.5, { mid: true, max: w - 40, color: '#0b2f7a' });
            ui.hot(id, 2, y - 1, w - 4, 24, { click: () => this.go(url), cursor: 'hand', href: url });
        });
    }
}

/* ---------- popups ---------- */

const ADS = [
    { t: 'VOCÊ É O VISITANTE Nº 1.000.000!', a: ['#ffe95a', '#ff7a1f'], k: '#b0120a', l: ['PARABÉNS!!!', 'Você foi sorteado para ganhar', 'uma torradeira* 0 km', '*valor do frete: R$ 299,90'], b: 'RETIRAR PRÊMIO' },
    { t: 'ALERTA DO SISTEMA (juro)', a: ['#fff', '#cfdcf2'], k: '#c1160e', l: ['SEU PC PODE ESTAR INFECTADO!', 'Encontramos 4.812 ameaças', 'e uma foto sua de sunga', 'Clique para limpar grátis**'], b: 'LIMPAR AGORA' },
    { t: 'Emagreça dormindo', a: ['#d6ffd0', '#4fc06a'], k: '#0f5a24', l: ['PERCA 10 KG EM 10 DIAS', 'sem dieta, sem exercício', 'e sem nenhuma prova', 'Chá de Sibéria Autêntico'], b: 'QUERO PERDER' },
    { t: 'Toques polifônicos', a: ['#e6d5ff', '#7a3fd0'], k: '#3a0f80', l: ['SEU CELULAR AINDA FAZ BIP?', 'Baixe "Verão Sem Fim" em', '16 vozes polifônicas!', 'R$ 4,99 por semana (pra sempre)'], b: 'ENVIAR SMS' },
    { t: 'Solteiros na sua rua', a: ['#ffd6e8', '#e24a8c'], k: '#8c0f48', l: ['A VIZINHA QUER TECLAR', 'Ela está a 40 m de você', 'e a mãe dela conhece a sua', 'Cadastre-se já'], b: 'TECLAR' },
    { t: 'Carinhas grátis!!!', a: ['#fffbd0', '#f2c414'], k: '#7a5200', l: ['500 CARINHAS NOVAS', 'para o seu Papo Messenger', 'Instala rapidinho. Só isso.', 'Só isso mesmo. Confia.'], b: 'INSTALAR', bar: true }
];

/** Fechar um popup abre outros dois, até o limite de 7 no total. */
export function popup(os, chain) {
    if (os.state !== 'desktop' || chain.n >= 7) return;
    const i = chain.n++ % ADS.length;
    const ad = ADS[i];
    const x = clamp(180 + ((i * 173 + chain.n * 67) % 460), 10, 660);
    const y = clamp(70 + ((i * 131 + chain.n * 43) % 330), 10, 440);
    let clicked = false;
    const win = os.wm.open({
        title: `${ad.t}`, icon: 'globe', fixed: true, cw: 330, ch: 212, x, y,
        tick() {
            const on = os.time % 0.7 < 0.35;
            if (on !== this.on) {
                this.on = on;
                this.dirty = true;
            }
        },
        paint(ui, w, h) {
            const c = ui.c;
            rect(c, 0, 0, w, h, vgrad(c, 0, h, ...ad.a));
            for (let r = 0; r < 14; r++) {
                c.fillStyle = 'rgba(255,255,255,.16)';
                c.beginPath();
                c.moveTo(w / 2, 76);
                c.arc(w / 2, 76, 300, (r / 7) * Math.PI, ((r + 0.5) / 7) * Math.PI);
                c.fill();
            }
            text(c, ad.l[0], w / 2, 16, { size: 17, bold: true, align: 'center', color: this.on ? ad.k : '#fff', shadow: this.on ? 'rgba(255,255,255,.6)' : ad.k, max: w - 16 });
            text(c, ad.l[1], w / 2, 54, { size: 14, align: 'center', color: '#222' });
            text(c, ad.l[2], w / 2, 78, { size: 16, bold: true, align: 'center', color: ad.k, max: w - 16 });
            const over = ui.over('go');
            rrect(c, w / 2 - 92, 116, 184, 38, 8, vgrad(c, 116, 154, over ? '#ffd66a' : '#6cf07a', over ? '#ff8a1f' : '#1f9a2f'), '#0b4a14', 2);
            text(c, ad.b, w / 2, 135, { size: 15, bold: true, mid: true, align: 'center', color: '#fff', shadow: true });
            ui.hot('go', w / 2 - 92, 116, 184, 38, {
                cursor: 'hand',
                click: () => {
                    clicked = true;
                    win.close();
                    if (os.net.online) os.open('browser', { url: ad.bar ? 'www.carinhafeliz.com.br' : 'www.buscamax.com.br' });
                }
            });
            text(c, ad.l[3], w / 2, 172, { size: 11, align: 'center', color: '#333' });
            text(c, 'Fechar esta janela não fecha esta janela', w / 2, 192, { size: 10, align: 'center', color: 'rgba(0,0,0,.45)' });
        },
        onClose: () => {
            if (clicked || os.state !== 'desktop') return;
            os.sound('ding');
            os.later(0.15, () => popup(os, chain));
            os.later(0.5, () => popup(os, chain));
        }
    });
    return win;
}
