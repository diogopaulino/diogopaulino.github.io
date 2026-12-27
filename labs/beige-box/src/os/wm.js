/**
 * Gerenciador de janelas do Nexus XP.
 *
 * Toda superfície (janela, barra de tarefas, menu Iniciar, balão) tem canvas próprio e só
 * é repintada quando fica suja; a composição junta os bitmaps já prontos. O cursor é
 * desenhado por cima com o fundo guardado, então mover o mouse não recompõe a cena.
 */
import { clamp, font, grad, H, hgrad, line, makeCanvas, measure, pad2, rect, rgrad, rrect, text, TITLE, vgrad, W, wrap } from './gfx.js?v=1';
import { bust, cursorBitmap, icon, logo } from './icons.js?v=1';
import { FACE, newText, rich, Ui, editKey } from './ui.js?v=1';

export const BAR_H = 30;
const TITLE_H = 29;
const EDGE = 4;
const MENU_H = 21;
const DBL = 0.5; // s entre cliques; 500 ms também atende o toque
export const DESK_H = H - BAR_H;

let nextId = 1;

export class Win {
    constructor(os, o) {
        this.os = os;
        this.id = nextId++;
        this.x = 0;
        this.y = 0;
        this.frame = true;
        this.minW = 200;
        this.minH = 120;
        this.bg = FACE;
        this.focus = null;
        this.hotId = null;
        this.downId = null;
        this.dirty = true;
        this.minimized = false;
        this.maximized = false;
        Object.assign(this, o);
        if (o.cw) this.w = o.cw + EDGE * 2;
        if (o.ch) this.h = o.ch + TITLE_H + EDGE + (this.menu ? MENU_H : 0);
        this.ui = new Ui(this, os);
        [this.canvas, this.c] = makeCanvas(this.w, this.h);
    }

    get active() {
        return this.os.wm.active === this;
    }

    get visible() {
        return !this.minimized;
    }

    invalidate() {
        this.dirty = true;
    }

    setTitle(t) {
        if (t === this.title) return;
        this.title = t;
        this.dirty = true;
    }

    close() {
        this.os.wm.close(this);
    }

    render() {
        this.dirty = false;
        this.again = false;
        const { c, canvas } = this;
        if (canvas.width !== this.w || canvas.height !== this.h) {
            canvas.width = this.w;
            canvas.height = this.h;
        } else {
            c.clearRect(0, 0, this.w, this.h);
        }
        const ui = this.ui;
        ui.begin(c, this.w, this.h);
        c.save();
        if (this.frame) this._frame(ui);
        else this.paint?.(ui, this.w, this.h);
        c.restore();
    }

    _frame(ui) {
        const { c, w, h } = this;
        const on = this.active || this.os.wm.active?.owner === this;
        const mx = this.maximized;
        const e = mx ? 0 : EDGE;
        const edge = on ? '#0831d9' : '#7b8fd6';
        const body = on ? '#0855dd' : '#8ea6e6';
        // moldura com cantos superiores arredondados
        rrect(c, 0, 0, w, h, mx ? 0 : [8, 8, 0, 0], edge);
        rrect(c, 1, 1, w - 2, h - 2, mx ? 0 : [7, 7, 0, 0], body);
        const g = on
            ? vgrad(c, 0, TITLE_H, [0, '#0a50d8'], [0.04, '#3f8cf8'], [0.1, '#1c74f4'], [0.22, '#0a5ae6'], [0.55, '#0657e2'], [0.8, '#0a66f6'], [0.92, '#0b6bff'], [0.97, '#0450cf'], [1, '#033cb0'])
            : vgrad(c, 0, TITLE_H, [0, '#93abe6'], [0.08, '#a9bdf0'], [0.2, '#8fa6e2'], [0.6, '#869fe0'], [0.92, '#96b0ee'], [1, '#7c92d2']);
        rrect(c, 0, 0, w, TITLE_H, mx ? 0 : [8, 8, 0, 0], g);
        rect(c, e, TITLE_H, w - e * 2, h - TITLE_H - e, this.bg);
        // título
        const nb = this.fixed ? 1 : 3;
        const bw = nb * 23 + 6;
        ui.hot('cap', 0, 0, w, TITLE_H, {
            down: (ev) => { this.grab = [this.x, this.y, ev.x / w]; },
            drag: (ev) => this.os.wm.dragWin(this, ev),
            dbl: () => this.resizable && this.os.wm.toggleMax(this),
            menu: (ev) => this.os.wm.winMenu(this, ev)
        });
        if (this.icon) icon(c, this.icon, 7, 7, 16);
        text(c, this.title || '', this.icon ? 28 : 9, TITLE_H / 2 + 1, { size: 13, bold: true, fam: TITLE, mid: true, color: on ? '#fff' : '#dfe6fa', shadow: on ? 'rgba(0,20,90,.75)' : null, max: w - bw - 36 });
        // botões
        let bx = w - 27;
        this._capBtn(ui, 'x', bx, on, () => this.close(), true);
        if (!this.fixed) {
            bx -= 23;
            this._capBtn(ui, mx ? 'r' : 'm', bx, on, this.resizable ? () => this.os.wm.toggleMax(this) : null);
            bx -= 23;
            this._capBtn(ui, 'n', bx, on, () => this.os.wm.minimize(this));
        }
        let top = TITLE_H;
        if (this.menu) {
            this._menuBar(ui, e, top, w - e * 2);
            top += MENU_H;
        }
        const cw = w - e * 2;
        const ch = h - top - e;
        ui.push(e, top, cw, ch);
        this.paint?.(ui, cw, ch);
        ui.pop();
        if (this.resizable && !mx) this._grips(ui);
    }

    _capBtn(ui, kind, x, on, click, red) {
        const c = this.c;
        const id = `cap-${kind}`;
        const y = 4;
        const s = 21;
        const over = ui.over(id);
        const k = red
            ? over ? ['#ffb49a', '#f0603c', '#c8330f'] : ['#f4a58d', '#e0512c', '#b83310']
            : over ? ['#a8ccff', '#4688f8', '#2a66e0'] : ['#7fabf8', '#2f6ce8', '#1b4fc4'];
        c.globalAlpha = click ? (on ? 1 : 0.6) : 0.4;
        rrect(c, x, y, s, s, 3.5, ui.held(id) ? k[2] : grad(c, x, y, x + s, y + s, ...k), 'rgba(255,255,255,.88)');
        c.strokeStyle = '#fff';
        c.lineWidth = 2;
        c.beginPath();
        if (kind === 'x') {
            c.moveTo(x + 6.5, y + 6.5);
            c.lineTo(x + 14.5, y + 14.5);
            c.moveTo(x + 14.5, y + 6.5);
            c.lineTo(x + 6.5, y + 14.5);
        } else if (kind === 'n') {
            c.moveTo(x + 5, y + 15);
            c.lineTo(x + 12, y + 15);
        } else if (kind === 'm') {
            c.rect(x + 5.5, y + 6, 10, 9);
            c.moveTo(x + 5, y + 7);
            c.lineTo(x + 16, y + 7);
        } else {
            c.rect(x + 5, y + 9, 7, 6);
            c.moveTo(x + 8, y + 6);
            c.lineTo(x + 16, y + 6);
            c.lineTo(x + 16, y + 12);
        }
        c.stroke();
        c.globalAlpha = 1;
        if (click) ui.hot(id, x - 1, 0, s + 2, TITLE_H - 1, { click, tip: { x: 'Fechar', n: 'Minimizar', m: 'Maximizar', r: 'Restaurar' }[kind] });
        else ui.hot(id, x - 1, 0, s + 2, TITLE_H - 1, {});
    }

    _menuBar(ui, x, y, w) {
        const c = this.c;
        rect(c, x, y, w, MENU_H, FACE);
        let mx = x + 3;
        this.menuPos = [];
        this.menu().forEach((m, i) => {
            const tw = Math.ceil(measure(c, m.label)) + 14;
            const open = this.os.wm.menuOwner === this && this.os.wm.menuIdx === i;
            const over = open || ui.over(`mb${i}`);
            if (over) rect(c, mx, y + 1, tw, MENU_H - 2, '#316ac5');
            text(c, m.label, mx + 7, y + MENU_H / 2, { mid: true, color: over ? '#fff' : '#000' });
            this.menuPos.push([mx, y + MENU_H, m]);
            const show = () => this.os.wm.openMenuBar(this, i);
            ui.hot(`mb${i}`, mx, y, tw, MENU_H, { down: show, bar: i });
            mx += tw;
        });
        line(c, x, y + MENU_H - 1, x + w, y + MENU_H - 1, '#d8d4c2');
    }

    _grips(ui) {
        const { w, h } = this;
        const g = (id, x, y, gw, gh, cursor, l, t, r, b) => ui.hot(id, x, y, gw, gh, {
            cursor,
            down: () => { this.grab = [this.x, this.y, this.w, this.h]; },
            drag: (e) => {
                const [x0, y0, w0, h0] = this.grab;
                const wm = this.os.wm;
                if (r) this.w = Math.round(clamp(w0 + e.dx, this.minW, W + 40));
                if (b) this.h = Math.round(clamp(h0 + e.dy, this.minH, DESK_H));
                if (l) {
                    this.w = Math.round(clamp(w0 - e.dx, this.minW, x0 + w0 + 200));
                    this.x = x0 + w0 - this.w;
                }
                if (t) {
                    this.h = Math.round(clamp(h0 - e.dy, this.minH, y0 + h0));
                    this.y = y0 + h0 - this.h;
                }
                this.dirty = true;
                wm.scene = true;
            }
        });
        g('rz-l', 0, 20, 6, h - 30, 'ew', 1, 0, 0, 0);
        g('rz-r', w - 6, 28, 6, h - 40, 'ew', 0, 0, 1, 0);
        g('rz-t', 14, 0, w - 110, 4, 'ns', 0, 1, 0, 0);
        g('rz-b', 14, h - 6, w - 28, 6, 'ns', 0, 0, 0, 1);
        g('rz-tl', 0, 0, 12, 12, 'nwse', 1, 1, 0, 0);
        g('rz-bl', 0, h - 14, 14, 14, 'nesw', 1, 0, 0, 1);
        g('rz-br', w - 16, h - 16, 16, 16, 'nwse', 0, 0, 1, 1);
    }

    findRegion(px, py) {
        const rs = this.ui.regions;
        for (let i = rs.length - 1; i >= 0; i--) {
            const r = rs[i];
            if (px >= r.x && py >= r.y && px < r.x + r.w && py < r.y + r.h) return r;
        }
        return null;
    }

    byId(id) {
        const rs = this.ui.regions;
        for (let i = rs.length - 1; i >= 0; i--) if (rs[i].id === id) return rs[i];
        return null;
    }
}

export class Wm {
    constructor(os) {
        this.os = os;
        this.wins = []; // do fundo para a frente
        this.active = null;
        this.menus = [];
        this.menuOwner = null;
        this.menuIdx = -1;
        this.balloons = [];
        this.scene = true;
        this.mx = 512;
        this.my = 384;
        this.cursor = 'arrow';
        this.tip = null;
        this.tipT = 0;
        this.busy = 0;
        this.anims = [];
        this.lastClick = { t: -9 };
        this.band = null;
        this.sel = new Set();
        this.alt = null;
        this.back = makeCanvas(W, H);
        this.backDirty = true;
        this.patch = makeCanvas(48, 48);
        this.bar = new Win(os, { frame: false, x: 0, y: DESK_H, w: W, h: BAR_H, paint: (ui) => this._paintBar(ui) });
        this.start = new Win(os, { frame: false, x: 0, y: DESK_H - 498, w: 392, h: 498, paint: (ui, w, h) => this._paintStart(ui, w, h) });
        this.startOpen = false;
        this.bal = new Win(os, { frame: false, x: 0, y: 0, w: 316, h: 100, paint: (ui, w, h) => this._paintBalloon(ui, w, h) });
        this.icons = [];
    }

    reset() {
        for (const w of this.wins) w.onClose?.();
        this.wins = [];
        this.active = null;
        this.closeMenus();
        this.balloons = [];
        this.startOpen = false;
        this.anims = [];
        this.sel.clear();
        this.cap = null;
        this.alt = null;
        this.tip = null;
        this.busy = 0;
        this.scene = this.backDirty = true;
        this.bar.dirty = true;
    }

    /* ---------- janelas ---------- */

    open(o) {
        const win = new Win(this.os, o);
        if (o.x == null || o.y == null) {
            const n = this.wins.filter((w) => w.frame && !w.owner).length % 7;
            if (o.owner) {
                win.x = clamp(o.owner.x + (o.owner.w - win.w) / 2, 4, W - win.w - 4);
                win.y = clamp(o.owner.y + (o.owner.h - win.h) / 2, 4, DESK_H - win.h - 4);
            } else if (o.center) {
                win.x = (W - win.w) / 2;
                win.y = Math.max(4, (DESK_H - win.h) / 2);
            } else {
                win.x = clamp(110 + n * 26, 0, Math.max(0, W - win.w));
                win.y = clamp(38 + n * 24, 0, Math.max(0, DESK_H - win.h));
            }
        }
        win.x = Math.round(win.x);
        win.y = Math.round(win.y);
        if (o.background) {
            // abre minimizada e sem roubar o foco (mensagem recebida)
            win.minimized = true;
            this.wins.unshift(win);
        } else {
            this.wins.push(win);
            this.focusWin(win);
        }
        this.bar.dirty = true;
        return win;
    }

    close(win, force) {
        if (!this.wins.includes(win)) return;
        if (!force && win.canClose && win.canClose() === false) return;
        for (const k of this.wins.filter((w) => w.owner === win)) this.close(k, true);
        this.wins = this.wins.filter((w) => w !== win);
        win.onClose?.();
        if (this.cap?.win === win) this.cap = null;
        if (this.menuOwner === win) this.closeMenus();
        if (this.active === win) {
            this.active = null;
            if (win.owner && this.wins.includes(win.owner)) this.focusWin(win.owner);
            else this.focusTop();
        }
        this.scene = this.bar.dirty = true;
        this._hover();
    }

    focusTop() {
        for (let i = this.wins.length - 1; i >= 0; i--) {
            if (!this.wins[i].minimized) {
                this.focusWin(this.wins[i]);
                return;
            }
        }
        this.setActive(null);
    }

    modalOf(win) {
        return this.wins.find((w) => w.owner === win && w.modal);
    }

    setActive(win) {
        if (this.active === win) return;
        const old = this.active;
        this.active = win;
        if (old) {
            old.dirty = true;
            old.blur?.();
            if (old.owner) old.owner.dirty = true;
        }
        if (win) {
            win.dirty = true;
            if (win.owner) win.owner.dirty = true;
        }
        this.bar.dirty = true;
        this.scene = true;
    }

    focusWin(win) {
        const m = this.modalOf(win);
        if (m) {
            this._raise(win);
            this.focusWin(m);
            return;
        }
        if (win.minimized) {
            win.minimized = false;
            this._animate(win, false);
        }
        win.flash = false;
        this._raise(win);
        this.setActive(win);
    }

    _raise(win) {
        if (win.owner) this._lift(win.owner);
        this._lift(win);
    }

    _lift(win) {
        const i = this.wins.indexOf(win);
        if (i < 0 || i === this.wins.length - 1) return;
        this.wins.splice(i, 1);
        this.wins.push(win);
        this.scene = true;
    }

    minimize(win) {
        this.os.sound('minimize');
        this._animate(win, true);
        win.minimized = true;
        if (this.active === win) {
            this.active = null;
            this.focusTop();
        }
        this.scene = this.bar.dirty = true;
    }

    toggleMax(win) {
        if (win.maximized) {
            Object.assign(win, win.rest);
            win.maximized = false;
        } else {
            win.rest = { x: win.x, y: win.y, w: win.w, h: win.h };
            Object.assign(win, { x: 0, y: 0, w: W, h: DESK_H });
            win.maximized = true;
        }
        win.dirty = this.scene = true;
        win.onResize?.();
    }

    showDesktop() {
        const open = this.wins.filter((w) => !w.minimized);
        if (open.length) open.forEach((w) => { w.minimized = true; });
        else this.wins.forEach((w) => { w.minimized = false; });
        this.active = null;
        this.focusTop();
        this.scene = this.bar.dirty = true;
    }

    dragWin(win, e) {
        if (win.maximized) {
            if (Math.abs(e.dx) + Math.abs(e.dy) < 12) return;
            this.toggleMax(win);
            win.x = Math.round(this.mx - win.w * win.grab[2]);
            win.y = 0;
            win.grab = [win.x - e.dx, win.y - e.dy, win.grab[2]];
        }
        win.x = Math.round(clamp(win.grab[0] + e.dx, 70 - win.w, W - 60));
        win.y = Math.round(clamp(win.grab[1] + e.dy, 0, DESK_H - 22));
        this.scene = true;
    }

    winMenu(win, e) {
        this.popup(win.x + e.x, win.y + e.y, [
            { label: 'Restaurar', disabled: !win.maximized, action: () => this.toggleMax(win) },
            { label: 'Minimizar', disabled: win.fixed, action: () => this.minimize(win) },
            { label: 'Maximizar', disabled: win.maximized || !win.resizable, action: () => this.toggleMax(win) },
            { sep: true },
            { label: 'Fechar', bold: true, key: 'Alt+F4', action: () => win.close() }
        ]);
    }

    _animate(win, down) {
        const i = this.wins.filter((w) => !w.owner).indexOf(win);
        const task = { x: this.taskX?.[win.id] ?? 200 + i * 60, y: DESK_H, w: 150 };
        const full = { x: win.x, y: win.y, w: win.w };
        this.anims.push({ a: down ? full : task, b: down ? task : full, t: 0, title: win.title });
    }

    /* ---------- menus ---------- */

    popup(x, y, items, o = {}) {
        this.closeMenus();
        this._pushMenu(x, y, items, o);
    }

    _pushMenu(x, y, items, o = {}) {
        const c = this.back[1];
        const list = (typeof items === 'function' ? items() : items).filter(Boolean);
        let w = o.w || 120;
        for (const it of list) if (it.label) w = Math.max(w, measure(c, it.label, { bold: it.bold }) + (it.key ? measure(c, it.key) + 20 : 0) + 58);
        w = Math.ceil(w);
        let h = 6;
        for (const it of list) h += it.sep ? 8 : 23;
        if (x + w > W - 2) x = o.px != null ? Math.max(0, o.px - w + 3) : Math.max(0, W - w - 2);
        if (y + h > H - 2) y = o.up ? Math.max(0, o.up - h) : Math.max(0, H - h - 2);
        this.menus.push({ x: Math.round(x), y: Math.round(y), w, h, items: list, hover: -1 });
        this.scene = true;
    }

    closeMenus() {
        if (this.menuOwner) this.menuOwner.dirty = true;
        this.menus.length = 0;
        this.menuOwner = null;
        this.menuIdx = -1;
        this.scene = true;
    }

    openMenuBar(win, i) {
        const again = this.menuOwner === win && this.menuIdx === i;
        this.closeMenus();
        if (again) return;
        const [x, y, m] = win.menuPos[i];
        this._pushMenu(win.x + x, win.y + y, m.items);
        this.menuOwner = win;
        this.menuIdx = i;
        win.dirty = true;
    }

    _menuAt(x, y) {
        for (let i = this.menus.length - 1; i >= 0; i--) {
            const m = this.menus[i];
            if (x < m.x || y < m.y || x >= m.x + m.w || y >= m.y + m.h) continue;
            let iy = m.y + 3;
            for (let j = 0; j < m.items.length; j++) {
                const ih = m.items[j].sep ? 8 : 23;
                if (y < iy + ih) return { m, i, j, y: iy, it: m.items[j] };
                iy += ih;
            }
            return { m, i, j: -1 };
        }
        return null;
    }

    _menuHover(x, y) {
        const a = this._menuAt(x, y);
        if (!a) {
            const top = this.menus[this.menus.length - 1];
            if (top && top.hover >= 0) {
                top.hover = -1;
                this.scene = true;
            }
            return;
        }
        if (a.m.hover === a.j) return;
        a.m.hover = a.j;
        this.menus.length = a.i + 1;
        if (a.it?.sub && !a.it.disabled) this._pushMenu(a.m.x + a.m.w - 4, a.y - 3, a.it.sub, { px: a.m.x });
        this.scene = true;
    }

    _paintMenus(c) {
        for (const m of this.menus) {
            c.fillStyle = 'rgba(0,0,0,.18)';
            c.fillRect(m.x + 4, m.y + 4, m.w, m.h);
            rect(c, m.x, m.y, m.w, m.h, '#fff', '#8a867a');
            rect(c, m.x + 1, m.y + 1, 25, m.h - 2, hgrad(c, m.x, m.x + 26, '#fbfaf5', '#e6e2d2'));
            let y = m.y + 3;
            m.items.forEach((it, i) => {
                if (it.sep) {
                    line(c, m.x + 30, y + 3, m.x + m.w - 4, y + 3, '#c5c2b2');
                    y += 8;
                    return;
                }
                const on = m.hover === i && !it.disabled;
                if (on) rect(c, m.x + 2, y, m.w - 4, 23, '#c1d2ee', '#316ac5');
                if (it.icon) icon(c, it.icon, m.x + 6, y + 3, 16);
                else if (it.checked) {
                    c.strokeStyle = '#1a4aa0';
                    c.lineWidth = 2;
                    c.beginPath();
                    c.moveTo(m.x + 9, y + 11);
                    c.lineTo(m.x + 13, y + 15);
                    c.lineTo(m.x + 19, y + 7);
                    c.stroke();
                }
                const color = it.disabled ? '#a5a294' : '#000';
                text(c, it.label, m.x + 32, y + 11.5, { mid: true, bold: it.bold, color, max: m.w - 50 });
                if (it.key) text(c, it.key, m.x + m.w - 12, y + 11.5, { mid: true, color, align: 'right' });
                if (it.sub) {
                    c.fillStyle = color;
                    c.beginPath();
                    c.moveTo(m.x + m.w - 13, y + 7);
                    c.lineTo(m.x + m.w - 8, y + 11.5);
                    c.lineTo(m.x + m.w - 13, y + 16);
                    c.fill();
                }
                y += 23;
            });
        }
    }

    /* ---------- barra de tarefas ---------- */

    _paintBar(ui) {
        const c = ui.c;
        const os = this.os;
        rect(c, 0, 0, W, BAR_H, vgrad(c, 0, BAR_H, [0, '#1b3fa8'], [0.05, '#5a95f0'], [0.12, '#3a7dea'], [0.2, '#2a66de'], [0.5, '#245bd8'], [0.88, '#2560e0'], [1, '#1a43ac']));
        // botão Iniciar
        const on = this.startOpen || ui.held('start');
        const gs = on ? ['#1d5a1c', '#2c7f2a', '#246b22'] : ui.over('start') ? ['#7fd374', '#47b03c', '#36952f'] : ['#63bd57', '#389a31', '#2d8128'];
        rrect(c, -8, 0, 112, BAR_H, [0, 12, 14, 0], vgrad(c, 0, BAR_H, [0, gs[2]], [0.1, gs[0]], [0.35, gs[1]], [0.8, gs[1]], [1, gs[2]]));
        rrect(c, -8, 0, 112, BAR_H, [0, 12, 14, 0], null, 'rgba(10,60,10,.45)');
        logo(c, 8, 4, 22);
        text(c, 'Iniciar', 35, BAR_H / 2 + 1, { size: 17, bold: true, italic: true, fam: TITLE, mid: true, color: '#fff', shadow: 'rgba(0,40,0,.65)' });
        ui.hot('start', 0, 0, 104, BAR_H, { down: () => this.toggleStart() });
        // inicialização rápida
        const quick = [['desktop', 'Mostrar a área de trabalho', () => this.showDesktop()], ['globe', 'Navegador Órbita', () => os.open('browser')], ['lhamp', 'Lhamp', () => os.open('lhamp')], ['papo', 'Papo Messenger', () => os.open('papo')]];
        quick.forEach(([ic, tip, click], i) => {
            const x = 112 + i * 25;
            if (ui.over(`q${i}`)) rrect(c, x - 3, 3, 24, 24, 3, 'rgba(255,255,255,.22)');
            icon(c, ic, x, 6, 18);
            ui.hot(`q${i}`, x - 3, 0, 25, BAR_H, { click, tip });
        });
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) rect(c, 214 + j * 3, 9 + i * 5, 1.5, 1.5, 'rgba(255,255,255,.5)');
        // bandeja
        const tray = os.trayItems();
        const tw = tray.length * 22 + 66;
        const tx = W - tw;
        rect(c, tx, 0, tw, BAR_H, vgrad(c, 0, BAR_H, [0, '#0c5bbf'], [0.06, '#6fd0fb'], [0.14, '#26a4ee'], [0.3, '#1590e4'], [0.85, '#1896ea'], [1, '#0b66bd']));
        rect(c, tx, 0, 1, BAR_H, '#0a4fa8');
        rect(c, tx + 1, 1, 1, BAR_H - 1, 'rgba(255,255,255,.35)');
        tray.forEach((t, i) => {
            const x = tx + 9 + i * 22;
            if (!t.blink || os.time % 1 < 0.6) icon(c, t.icon, x, 7, 16);
            ui.hot(`t${i}`, x - 3, 0, 22, BAR_H, { click: t.click, menu: t.menu || t.click, tip: t.tip });
        });
        const n = os.now();
        text(c, `${pad2(n.getHours())}:${pad2(n.getMinutes())}`, W - 12, BAR_H / 2, { mid: true, color: '#fff', align: 'right' });
        ui.hot('clock', W - 54, 0, 54, BAR_H, { tip: 'sábado, 16 de outubro de 2004', dbl: () => os.open('clock'), click: () => {} });
        // janelas
        const list = this.wins.filter((w) => !w.owner && !w.noTask).sort((a, b) => a.id - b.id);
        const x0 = 226;
        const bw = Math.min(164, Math.floor((tx - x0 - 6) / Math.max(1, list.length)));
        this.taskX = {};
        list.forEach((w, i) => {
            const x = x0 + i * bw;
            this.taskX[w.id] = x;
            const act = this.active === w || this.active?.owner === w;
            const fl = w.flash && os.time % 1 < 0.5;
            const id = `w${w.id}`;
            const g = fl ? ['#ffce6b', '#f29a1a', '#e08406'] : act ? ['#173f9c', '#1e52b7', '#2158c0'] : ui.over(id) ? ['#7db0fc', '#5795fb', '#4a89f3'] : ['#5f9bfa', '#3c81f3', '#3577ea'];
            rrect(c, x + 1, 3, bw - 3, BAR_H - 5, 3, vgrad(c, 3, BAR_H - 2, ...g), act ? '#123580' : 'rgba(255,255,255,.18)');
            if (w.icon) icon(c, w.icon, x + 7, 8, 16);
            text(c, w.title || '', x + 28, BAR_H / 2 + 1, { mid: true, color: '#fff', max: bw - 38 });
            ui.hot(id, x, 0, bw - 1, BAR_H, {
                click: () => {
                    if (this.active === w && !w.minimized) this.minimize(w);
                    else this.focusWin(w);
                },
                menu: () => this.popup(x, DESK_H, [
                    { label: 'Restaurar', disabled: !w.minimized, action: () => this.focusWin(w) },
                    { label: 'Minimizar', disabled: w.minimized, action: () => this.minimize(w) },
                    { sep: true },
                    { label: 'Fechar', bold: true, action: () => w.close() }
                ], { up: DESK_H }),
                tip: w.title
            });
        });
        ui.hot('barbg', x0 + list.length * bw, 0, Math.max(0, tx - x0 - list.length * bw), BAR_H, {
            menu: () => this.popup(this.mx, DESK_H, [
                { label: 'Mostrar a área de trabalho', icon: 'desktop', action: () => this.showDesktop() },
                { label: 'Janelas em cascata', action: () => this.cascade() },
                { sep: true },
                { label: 'Gerenciador de tarefas', icon: 'task', action: () => os.open('taskmgr') }
            ], { up: DESK_H })
        });
    }

    cascade() {
        this.wins.filter((w) => !w.minimized && !w.owner && w.frame).forEach((w, i) => {
            if (w.maximized) this.toggleMax(w);
            w.x = clamp(30 + i * 28, 0, W - w.w);
            w.y = clamp(20 + i * 28, 0, DESK_H - 60);
        });
        this.scene = true;
    }

    /* ---------- menu Iniciar ---------- */

    toggleStart(v = !this.startOpen) {
        if (v) this.closeMenus();
        this.startOpen = v;
        this.start.dirty = this.bar.dirty = this.scene = true;
    }

    _paintStart(ui, w, h) {
        const c = ui.c;
        const os = this.os;
        const go = (fn) => () => {
            this.toggleStart(false);
            this.closeMenus();
            fn();
        };
        rrect(c, 0, 0, w, h, [8, 8, 0, 0], '#0f3fb5');
        rrect(c, 1, 1, w - 2, 62, [7, 7, 0, 0], vgrad(c, 0, 62, [0, '#1a55cf'], [0.06, '#5f9cf6'], [0.14, '#2a6ee6'], [0.5, '#1c5cda'], [1, '#2f7bf0']));
        rrect(c, 8, 8, 48, 48, 3, '#fff', 'rgba(0,0,0,.4)');
        c.drawImage(os.userPic(44), 10, 10);
        text(c, os.user, 66, 31, { size: 20, bold: true, fam: TITLE, mid: true, color: '#fff', shadow: 'rgba(0,20,90,.7)' });
        const top = 63;
        const bh = 42;
        const by = h - bh;
        const lw = 200;
        rect(c, 2, top, lw, by - top, '#fff');
        rect(c, 2 + lw, top, w - lw - 4, by - top, '#d3e5fa');
        rect(c, 2 + lw, top, 1, by - top, '#95bdee');
        rect(c, 2, top - 2, w - 4, 2, hgrad(c, 0, w, '#1c5cda', '#f3a340', '#1c5cda'));
        // coluna esquerda
        const left = os.startLeft();
        let y = top + 7;
        left.forEach((it, i) => {
            if (it.sep) {
                rect(c, 14, y + 3, lw - 24, 1, hgrad(c, 14, lw, 'rgba(160,160,150,0)', '#c9c7ba', 'rgba(160,160,150,0)'));
                y += 8;
                return;
            }
            const big = it.big;
            const ih = big ? 42 : 36;
            const on = ui.over(`l${i}`);
            if (on) rect(c, 4, y, lw - 4, ih, '#316ac5');
            icon(c, it.icon, big ? 9 : 11, y + (ih - (big ? 32 : 26)) / 2, big ? 32 : 26);
            if (it.sub) {
                text(c, it.label, 48, y + 6, { bold: true, color: on ? '#fff' : '#000', max: lw - 54 });
                text(c, it.sub, 48, y + 21, { size: 11, color: on ? '#dbe7fb' : '#6f6f6a', max: lw - 54 });
            } else text(c, it.label, 48, y + ih / 2, { mid: true, color: on ? '#fff' : '#22282f', max: lw - 54 });
            ui.hot(`l${i}`, 4, y, lw - 4, ih, { click: go(it.action) });
            y += ih;
        });
        const ay = by - 36;
        rect(c, 14, ay - 4, lw - 24, 1, '#c9c7ba');
        const allOn = ui.over('all') || this.allOpen;
        if (allOn) rect(c, 4, ay, lw - 4, 32, '#316ac5');
        text(c, 'Todos os programas', 100 - 14, ay + 16, { mid: true, bold: true, align: 'center', color: allOn ? '#fff' : '#22282f' });
        rrect(c, 164, ay + 7, 18, 18, 3, vgrad(c, ay + 7, ay + 25, '#7fd374', '#2f8f28'), '#fff');
        c.fillStyle = '#fff';
        c.beginPath();
        c.moveTo(170, ay + 11);
        c.lineTo(177, ay + 16);
        c.lineTo(170, ay + 21);
        c.fill();
        const showAll = () => this._pushMenuOnce(this.start.x + lw + 2, this.start.y + ay + 32, os.programs(go));
        ui.hot('all', 4, ay, lw - 4, 32, { click: showAll, hover: showAll });
        // coluna direita
        y = top + 7;
        os.startRight().forEach((it, i) => {
            if (it.sep) {
                rect(c, lw + 14, y + 3, w - lw - 28, 1, hgrad(c, lw + 14, w - 14, 'rgba(130,170,220,0)', '#8fb4e2', 'rgba(130,170,220,0)'));
                y += 8;
                return;
            }
            const on = ui.over(`r${i}`);
            if (on) rect(c, lw + 5, y, w - lw - 9, 33, '#316ac5');
            icon(c, it.icon, lw + 12, y + 5, 23);
            text(c, it.label, lw + 43, y + 16.5, { mid: true, bold: it.bold, color: on ? '#fff' : '#0a246a', max: w - lw - 52 });
            ui.hot(`r${i}`, lw + 5, y, w - lw - 9, 33, { click: go(it.action) });
            y += 33;
        });
        // rodapé
        rect(c, 1, by, w - 2, bh, vgrad(c, by, h, [0, '#2f7bf0'], [0.08, '#5a98f5'], [0.2, '#1c5cda'], [1, '#0f42b8']));
        const foot = [['logoff', 'Fazer logoff', () => os.logoff()], ['power', 'Desligar', () => os.askShutdown()]];
        let fx = w - 12;
        foot.reverse().forEach(([ic, label, fn]) => {
            const tw = measure(c, label) + 38;
            fx -= tw;
            if (ui.over(label)) rrect(c, fx, by + 6, tw, 30, 3, 'rgba(255,255,255,.2)', 'rgba(255,255,255,.35)');
            icon(c, ic, fx + 4, by + 9, 24);
            text(c, label, fx + 33, by + 21, { mid: true, color: '#fff' });
            ui.hot(label, fx, by + 4, tw, 34, { click: go(fn) });
            fx -= 8;
        });
    }

    _pushMenuOnce(x, y, items) {
        if (this.menus.length) return;
        this._pushMenu(x, y, items, { up: y });
    }

    /* ---------- balões ---------- */

    balloon(b) {
        this.balloons.push({ secs: 8, icon: 'info', ...b });
        if (this.balloons.length === 1) this._showBalloon();
    }

    _showBalloon() {
        const b = this.balloons[0];
        this.scene = true;
        if (!b) return;
        b.t = 0;
        const c = this.back[1];
        const lines = wrap(c, b.text, 284).length;
        this.bal.h = 34 + lines * 16 + 22;
        this.bal.x = W - this.bal.w - 12;
        this.bal.y = DESK_H - this.bal.h + 4;
        this.bal.dirty = true;
        if (b.sound !== 'none') this.os.sound(b.sound || 'notify');
    }

    _paintBalloon(ui, w, h) {
        const c = ui.c;
        const b = this.balloons[0];
        if (!b) return;
        const bh = h - 14;
        const tail = w - 70;
        c.beginPath();
        c.moveTo(7, 0.5);
        c.lineTo(w - 7, 0.5);
        c.arcTo(w - 0.5, 0.5, w - 0.5, 7, 7);
        c.lineTo(w - 0.5, bh - 7);
        c.arcTo(w - 0.5, bh, w - 7, bh, 7);
        c.lineTo(tail + 16, bh);
        c.lineTo(tail + 16, h - 1);
        c.lineTo(tail, bh);
        c.lineTo(7, bh);
        c.arcTo(0.5, bh, 0.5, bh - 7, 7);
        c.lineTo(0.5, 7);
        c.arcTo(0.5, 0.5, 7, 0.5, 7);
        c.closePath();
        c.fillStyle = '#ffffe1';
        c.fill();
        c.strokeStyle = '#5b5b4a';
        c.lineWidth = 1;
        c.stroke();
        icon(c, b.icon, 10, 9, 16);
        text(c, b.title, 32, 10, { bold: true, max: w - 66 });
        let y = 31;
        for (const l of wrap(c, b.text, 284)) {
            text(c, l, 12, y);
            y += 16;
        }
        ui.hot('b', 0, 0, w, bh, { click: () => this.dropBalloon(b.action), cursor: b.action ? 'hand' : 'arrow' });
        const ov = ui.over('bx');
        rrect(c, w - 25, 7, 17, 17, 3, ov ? '#e85a3c' : '#fff', ov ? '#a02a10' : '#b9b9a4');
        c.strokeStyle = ov ? '#fff' : '#77776a';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(w - 20.5, 11.5);
        c.lineTo(w - 12.5, 19.5);
        c.moveTo(w - 12.5, 11.5);
        c.lineTo(w - 20.5, 19.5);
        c.stroke();
        ui.hot('bx', w - 32, 0, 32, 30, { click: () => this.dropBalloon() });
    }

    dropBalloon(action) {
        this.balloons.shift();
        this._showBalloon();
        action?.();
    }

    /* ---------- área de trabalho ---------- */

    iconRect(ic) {
        return [ic.x, ic.y, 84, 76];
    }

    _iconAt(x, y) {
        for (let i = this.icons.length - 1; i >= 0; i--) {
            const ic = this.icons[i];
            if (x >= ic.x + 8 && x < ic.x + 76 && y >= ic.y && y < ic.y + 74) return ic;
        }
        return null;
    }

    arrange() {
        this.icons.forEach((ic, i) => {
            ic.x = 8 + Math.floor(i / 8) * 92;
            ic.y = 8 + (i % 8) * 90;
        });
        this.backDirty = true;
    }

    _paintBack() {
        const c = this.back[1];
        this.backDirty = false;
        this.os.paintWallpaper(c);
        for (const ic of this.icons) {
            const on = this.sel.has(ic);
            c.globalAlpha = ic.cut ? 0.5 : 1;
            icon(c, typeof ic.icon === 'function' ? ic.icon() : ic.icon, ic.x + 22, ic.y + 2, 40);
            if (on) {
                c.globalAlpha = 0.45;
                rrect(c, ic.x + 20, ic.y, 44, 44, 4, '#316ac5');
            }
            c.globalAlpha = 1;
            const lines = wrap(c, ic.label, 86).slice(0, on ? 3 : 2);
            lines.forEach((l, i) => {
                const lw = measure(c, l);
                if (on) rect(c, Math.round(ic.x + 42 - lw / 2 - 2), ic.y + 46 + i * 15, Math.ceil(lw) + 4, 15, '#316ac5');
                c.font = font(12);
                c.textAlign = 'center';
                c.textBaseline = 'alphabetic';
                if (!on) {
                    c.shadowColor = 'rgba(0,0,0,.9)';
                    c.shadowBlur = 3;
                    c.shadowOffsetX = 1;
                    c.shadowOffsetY = 1;
                }
                c.fillStyle = '#fff';
                c.fillText(l, ic.x + 42, ic.y + 58 + i * 15);
                if (!on) c.fillText(l, ic.x + 42, ic.y + 58 + i * 15);
                c.shadowColor = 'transparent';
                c.shadowBlur = c.shadowOffsetX = c.shadowOffsetY = 0;
            });
        }
    }

    _deskMenu(x, y) {
        const os = this.os;
        this.popup(x, y, [
            { label: 'Organizar ícones', action: () => this.arrange() },
            { label: 'Atualizar', action: () => { this.backDirty = true; os.disk(0.4); } },
            { sep: true },
            { label: 'Novo', sub: [
                { label: 'Pasta', icon: 'folder', action: () => os.newOnDesktop('dir', x, y) },
                { label: 'Documento de texto', icon: 'txt', action: () => os.newOnDesktop('txt', x, y) },
                { label: 'Imagem de bitmap', icon: 'paint', action: () => os.open('paint') }
            ] },
            { sep: true },
            { label: 'Ver o céu azul pra sempre', disabled: true },
            { label: 'Propriedades', icon: 'panel', action: () => os.open('panel', { tab: 0 }) }
        ]);
    }

    _iconMenu(ic, x, y) {
        const os = this.os;
        this.popup(x, y, [
            { label: 'Abrir', bold: true, action: () => ic.open() },
            ic.isTrash && { label: 'Esvaziar Lixeira', icon: 'trash', disabled: !os.fs.trash.children.length, action: () => os.emptyTrash() },
            { sep: true },
            !ic.fixed && { label: 'Excluir', action: () => os.deleteIcons([ic]) },
            { label: 'Propriedades', action: () => os.iconProps(ic) }
        ]);
    }

    /* ---------- ponteiro ---------- */

    surfaceAt(x, y) {
        const inside = (w) => x >= w.x && y >= w.y && x < w.x + w.w && y < w.y + w.h;
        if (this.balloons.length && inside(this.bal) && y < this.bal.y + this.bal.h - 14) return this.bal;
        if (this.startOpen && inside(this.start)) return this.start;
        if (y >= DESK_H) return this.bar;
        for (let i = this.wins.length - 1; i >= 0; i--) if (!this.wins[i].minimized && inside(this.wins[i])) return this.wins[i];
        return null;
    }

    _ev(win, r, x, y, button = 0) {
        return { x: x - win.x - (r?.ax ?? 0), y: y - win.y - (r?.ay ?? 0), dx: x - (this.cap?.sx ?? x), dy: y - (this.cap?.sy ?? y), px: x, py: y, button, shift: this.os.mods.shift, ctrl: this.os.mods.ctrl };
    }

    _hover() {
        const { mx: x, my: y } = this;
        const cap = this.cap;
        const s = cap?.win || (this.menus.length && this._menuAt(x, y) ? null : this.surfaceAt(x, y));
        const r = s ? s.findRegion(x - s.x, y - s.y) : null;
        const id = r?.id ?? null;
        if (this.hotWin && this.hotWin !== s && this.hotWin.hotId) {
            this.hotWin.hotId = null;
            this.hotWin.dirty = true;
            this.hotWin.leave?.();
        }
        this.hotWin = s;
        if (s && s.hotId !== id) {
            s.hotId = id;
            s.dirty = true;
            this.tip = null;
            this.tipT = 0;
            r?.hover?.();
            if (r?.bar != null && this.menuOwner === s && this.menuIdx !== r.bar) this.openMenuBar(s, r.bar);
        }
        const act = cap ? s?.byId(cap.id) : r;
        let cur = act?.cursor || s?.cursor || 'arrow';
        if (this.busy > 0 && cur === 'arrow') cur = 'wait';
        if (cur !== this.cursor) {
            this.cursor = cur;
            this.cursorDirty = true;
        }
    }

    move(x, y) {
        this.mx = x;
        this.my = y;
        this.cursorDirty = true;
        const cap = this.cap;
        if (cap?.win) {
            const r = cap.win.byId(cap.id);
            if (r?.drag && !cap.dbl && (cap.button === 0 || r.anyButton)) {
                r.drag(this._ev(cap.win, r, x, y, cap.button));
                cap.win.dirty = true;
            }
        } else if (cap?.icons) {
            const dx = x - cap.sx;
            const dy = y - cap.sy;
            if (cap.moved || Math.hypot(dx, dy) > 6) {
                cap.moved = true;
                for (const [ic, ox, oy] of cap.icons) {
                    ic.x = clamp(ox + dx, -10, W - 70);
                    ic.y = clamp(oy + dy, 0, DESK_H - 60);
                }
                this.backDirty = true;
            }
        } else if (cap?.band) {
            this.band = [Math.min(x, cap.sx), Math.min(y, cap.sy), Math.abs(x - cap.sx), Math.abs(y - cap.sy)];
            const [a, b, w, h] = this.band;
            this.sel = new Set(this.icons.filter((ic) => ic.x + 70 > a && ic.x + 14 < a + w && ic.y + 60 > b && ic.y < b + h));
            this.backDirty = true;
        }
        if (this.menus.length) this._menuHover(x, y);
        this._hover();
        if (this.hotWin?.move) this.hotWin.move(x - this.hotWin.x, y - this.hotWin.y);
    }

    down(x, y, button = 0) {
        this.move(x, y);
        this.tip = null;
        if (this.menus.length) {
            if (this._menuAt(x, y)) return;
            const s = this.surfaceAt(x, y);
            const r = s?.findRegion(x - s.x, y - s.y);
            const own = this.menuOwner;
            const idx = this.menuIdx;
            this.closeMenus();
            if (own && s === own && r?.bar === idx) return;
        }
        const s = this.surfaceAt(x, y);
        if (this.startOpen && s !== this.start && !(s === this.bar && x < 104)) this.toggleStart(false);
        const now = this.os.time;
        const lc = this.lastClick;
        if (!s) {
            this.setActive(null);
            const ic = this._iconAt(x, y);
            if (!ic) {
                this.sel.clear();
                this.backDirty = true;
                this.cap = button === 2 ? { desk: true, sx: x, sy: y, button } : { band: true, sx: x, sy: y, button };
                return;
            }
            if (this.os.mods.ctrl) this.sel.has(ic) ? this.sel.delete(ic) : this.sel.add(ic);
            else if (!this.sel.has(ic)) this.sel = new Set([ic]);
            this.backDirty = true;
            if (button === 0 && lc.id === ic && now - lc.t < DBL) {
                this.lastClick = { t: -9 };
                this.cap = null;
                ic.open();
                return;
            }
            this.lastClick = { t: now, id: ic };
            this.cap = { icons: [...this.sel].map((i) => [i, i.x, i.y]), ic, sx: x, sy: y, button };
            return;
        }
        if (this.wins.includes(s)) {
            const m = this.modalOf(s);
            if (m) {
                this.focusWin(m);
                m.shakeT = 0.25;
                this.os.sound('ding');
                return;
            }
            this.focusWin(s);
        }
        const r = s.findRegion(x - s.x, y - s.y);
        if (s.focus && !(r && s.ui.fields.has(r.id)) && !s.keepFocus) s.focus = null;
        s.dirty = true;
        if (!r) {
            this.cap = { win: s, id: null, sx: x, sy: y, button };
            return;
        }
        s.downId = r.id;
        this.cap = { win: s, id: r.id, sx: x, sy: y, button, t: 0 };
        const e = this._ev(s, r, x, y, button);
        if (button === 0 && r.dbl && lc.id === r.id && lc.win === s && now - lc.t < DBL && Math.hypot(x - lc.x, y - lc.y) < 12) {
            this.lastClick = { t: -9 };
            this.cap.dbl = true;
            r.dbl(e);
            return;
        }
        this.lastClick = { t: now, id: r.id, win: s, x, y };
        if (button === 0 || r.anyButton) r.down?.(e);
    }

    up(x, y, button = 0) {
        this.mx = x;
        this.my = y;
        if (this.menus.length) {
            const a = this._menuAt(x, y);
            if (a) {
                const it = a.it;
                if (it && !it.sep && !it.disabled) {
                    if (it.sub) {
                        this._menuHover(x, y);
                        return;
                    }
                    this.closeMenus();
                    this.toggleStart(false);
                    it.action?.();
                }
                this.cap = null;
                return;
            }
        }
        const cap = this.cap;
        this.cap = null;
        if (!cap) return;
        if (cap.band) {
            this.band = null;
            this.scene = true;
        } else if (cap.desk) this._deskMenu(x, y);
        else if (cap.ic) {
            if (cap.button === 2) this._iconMenu(cap.ic, x, y);
            else if (cap.moved) this._dropIcons(cap, x, y);
        } else if (cap.win) {
            const s = cap.win;
            s.downId = null;
            s.dirty = true;
            const r = cap.id != null && s.byId(cap.id);
            if (r) {
                this.cap = cap;
                const e = this._ev(s, r, x, y, cap.button);
                this.cap = null;
                r.up?.(e);
                const over = s.findRegion(x - s.x, y - s.y);
                if (over?.id === cap.id && !cap.dbl) {
                    if (cap.button === 2) (r.menu || r.alt)?.(e);
                    else r.click?.(e);
                } else if (over?.id === cap.id && cap.button === 2) r.menu?.(e);
            }
        }
        this._hover();
    }

    _dropIcons(cap, x, y) {
        const target = this.icons.find((i) => i.isTrash && !this.sel.has(i) && Math.hypot(i.x + 42 - x, i.y + 24 - y) < 36);
        if (!target) return;
        const del = cap.icons.filter(([ic]) => !ic.fixed).map(([ic]) => ic);
        for (const [ic, ox, oy] of cap.icons) {
            ic.x = ox;
            ic.y = oy;
        }
        if (del.length) this.os.deleteIcons(del, true);
        else this.os.alert({ title: 'Lixeira', text: 'Este item faz parte da área de trabalho e não quer ir embora.', icon: 'warn' });
        this.backDirty = true;
    }

    wheel(dy) {
        if (this.menus.length) return;
        const s = this.surfaceAt(this.mx, this.my);
        if (!s) return;
        const rs = s.ui.regions;
        const px = this.mx - s.x;
        const py = this.my - s.y;
        for (let i = rs.length - 1; i >= 0; i--) {
            const r = rs[i];
            if (r.wheel && px >= r.x && py >= r.y && px < r.x + r.w && py < r.y + r.h) {
                r.wheel(dy);
                s.dirty = true;
                return;
            }
        }
    }

    /* ---------- teclado ---------- */

    keyDown(ev) {
        const k = ev.key;
        const os = this.os;
        if ((ev.alt || ev.ctrl) && k === 'Tab') {
            const list = this.wins.filter((w) => !w.owner && !w.noTask);
            if (!list.length) return;
            if (!this.alt) this.alt = { list: list.reverse(), i: this.active ? 0 : -1 };
            const n = this.alt.list.length;
            this.alt.i = (this.alt.i + (ev.shift ? n - 1 : 1)) % n;
            this.scene = true;
            return;
        }
        if (ev.ctrl && ev.alt && k === 'Delete') return void os.open('taskmgr');
        if (k === 'Meta' || (ev.ctrl && k === 'Escape')) return void this.toggleStart();
        if (this.menus.length) {
            this._menuKey(k);
            return;
        }
        if (this.startOpen && k === 'Escape') return void this.toggleStart(false);
        const w = this.active;
        if (!w) {
            if (k === 'Enter') [...this.sel].forEach((i) => i.open());
            else if (k === 'Delete') os.deleteIcons([...this.sel].filter((i) => !i.fixed));
            return;
        }
        if (ev.alt && k === 'F4') return void w.close();
        w.dirty = true;
        const f = w.focus && w.ui.fields.get(w.focus);
        if (f) {
            os.caretT = 0;
            if (f.o.key?.(ev)) return;
            if (k === 'Enter' && f.o.enter && !(f.o.multi && ev.shift)) return void f.o.enter();
            if (k === 'Tab') {
                const ids = [...w.ui.fields.keys()];
                w.focus = ids[(ids.indexOf(w.focus) + 1) % ids.length];
                return;
            }
            if (editKey(f.st, ev, os, f.o.multi)) {
                f.o.change?.();
                return;
            }
        }
        if (w.key?.(ev)) return;
        if (k === 'Escape' && w.modal) w.close();
    }

    _menuKey(k) {
        const m = this.menus[this.menus.length - 1];
        const step = (d) => {
            let i = m.hover < 0 && d < 0 ? 0 : m.hover;
            for (let n = 0; n < m.items.length; n++) {
                i = (i + d + m.items.length) % m.items.length;
                if (!m.items[i].sep && !m.items[i].disabled) break;
            }
            m.hover = i;
            this.scene = true;
        };
        const it = m.items[m.hover];
        if (k === 'Escape') this.menus.length > 1 ? (this.menus.pop(), this.scene = true) : this.closeMenus();
        else if (k === 'ArrowDown') step(1);
        else if (k === 'ArrowUp') step(-1);
        else if (k === 'ArrowLeft' && this.menus.length > 1) {
            this.menus.pop();
            this.scene = true;
        } else if (k === 'ArrowRight' || k === 'Enter') {
            if (it?.disabled) return;
            if (it?.sub) this._pushMenu(m.x + m.w - 4, m.y + 20, it.sub, { px: m.x });
            else if (k === 'Enter' && it) {
                this.closeMenus();
                this.toggleStart(false);
                it.action?.();
            }
        }
    }

    keyUp(ev) {
        if (this.alt && (ev.key === 'Alt' || ev.key === 'Control')) {
            const w = this.alt.list[this.alt.i];
            this.alt = null;
            this.scene = true;
            if (w) this.focusWin(w);
            return;
        }
        this.active?.keyup?.(ev);
    }

    /* ---------- tempo e composição ---------- */

    tick(dt) {
        const os = this.os;
        if (this.busy > 0) {
            this.busy -= dt;
            if (this.busy <= 0) this._hover();
        }
        for (const w of [...this.wins]) {
            w.tick?.(dt);
            if (w.shakeT > 0) {
                w.shakeT -= dt;
                this.scene = true;
            }
            if (w.flash) this.bar.dirty = true;
        }
        const cap = this.cap;
        if (cap?.win && cap.id != null) {
            cap.t += dt;
            if (cap.t > 0.35) {
                cap.t -= 0.05;
                const r = cap.win.byId(cap.id);
                if (r?.hold && cap.win.hotId === cap.id) {
                    r.hold();
                    cap.win.dirty = true;
                }
            }
        }
        const b = this.balloons[0];
        if (b && (b.t += dt) > b.secs) this.dropBalloon();
        if (this.anims.length) {
            for (const a of this.anims) a.t += dt / 0.2;
            this.anims = this.anims.filter((a) => a.t < 1);
            this.scene = true;
        }
        if (!this.tip && this.hotWin && !cap) {
            this.tipT += dt;
            if (this.tipT > 0.8) {
                const r = this.hotWin.byId(this.hotWin.hotId);
                this.tipT = -1e9;
                if (r?.tip) {
                    this.tip = { s: r.tip, x: this.mx, y: this.my };
                    this.scene = true;
                }
            }
        }
        const sec = Math.floor(os.time * 2);
        if (sec !== this._sec) {
            this._sec = sec;
            const min = os.now().getMinutes();
            if (min !== this._min || os.trayItems().some((t) => t.blink)) this.bar.dirty = true;
            this._min = min;
            if (this.active?.focus) this.active.dirty = true;
        }
    }

    needsPaint() {
        if (this.scene || this.backDirty || this.cursorDirty || this.bar.dirty) return true;
        if (this.startOpen && this.start.dirty) return true;
        if (this.balloons.length && this.bal.dirty) return true;
        return this.wins.some((w) => w.dirty && !w.minimized);
    }

    paint(c) {
        let scene = this.scene || this.backDirty;
        const rend = (w) => {
            if (!w.dirty) return;
            w.render();
            if (w.again) w.render();
            scene = true;
        };
        if (this.backDirty) this._paintBack();
        for (const w of this.wins) if (!w.minimized) rend(w);
        rend(this.bar);
        if (this.startOpen) rend(this.start);
        if (this.balloons.length) rend(this.bal);
        if (scene) {
            this.scene = false;
            c.drawImage(this.back[0], 0, 0);
            if (this.band) {
                const [x, y, w, h] = this.band;
                c.fillStyle = 'rgba(80,140,230,.28)';
                c.fillRect(x, y, w, h);
                c.strokeStyle = '#3d7ad6';
                c.lineWidth = 1;
                c.strokeRect(x + 0.5, y + 0.5, w, h);
            }
            for (const w of this.wins) {
                if (w.minimized) continue;
                let { x, y } = w;
                if (w.shakeT > 0) {
                    const k = w.shakeAmp || 5;
                    x += Math.round((Math.random() - 0.5) * k * 2);
                    y += Math.round((Math.random() - 0.5) * k * 2);
                }
                c.drawImage(w.canvas, x, y);
            }
            c.drawImage(this.bar.canvas, 0, DESK_H);
            if (this.startOpen) c.drawImage(this.start.canvas, this.start.x, this.start.y);
            for (const a of this.anims) {
                const m = (p, q) => p + (q - p) * a.t;
                const x = m(a.a.x, a.b.x);
                const y = m(a.a.y, a.b.y);
                const w = m(a.a.w, a.b.w);
                c.globalAlpha = 0.85;
                rrect(c, x, y, w, TITLE_H, [8, 8, 0, 0], vgrad(c, y, y + TITLE_H, '#3f8cf8', '#0657e2', '#0b6bff', '#033cb0'));
                text(c, a.title || '', x + 28, y + 14, { size: 13, bold: true, fam: TITLE, mid: true, color: '#fff', max: w - 40 });
                c.globalAlpha = 1;
            }
            if (this.balloons.length) c.drawImage(this.bal.canvas, this.bal.x, this.bal.y);
            this._paintMenus(c);
            if (this.tip) {
                const tw = Math.min(400, measure(c, this.tip.s, { size: 11 }) + 10);
                const x = clamp(this.tip.x + 6, 2, W - tw - 2);
                const y = this.tip.y > DESK_H - 30 ? this.tip.y - 26 : this.tip.y + 24;
                rect(c, x + 2, y + 2, tw, 19, 'rgba(0,0,0,.2)');
                rect(c, x, y, tw, 19, '#ffffe1', '#000');
                text(c, this.tip.s, x + 5, y + 9.5, { size: 11, mid: true, max: tw - 8 });
            }
            if (this.alt) this._paintAlt(c);
            this.os.effect?.(c);
            this.pat = null;
        }
        // cursor com fundo salvo
        const [pc, p] = this.patch;
        if (this.pat) c.drawImage(pc, 0, 0, 48, 48, this.pat[0], this.pat[1], 48, 48);
        this.cursorDirty = false;
        const cur = cursorBitmap(this.cursor);
        const x = Math.round(this.mx - cur.hx);
        const y = Math.round(this.my - cur.hy);
        p.clearRect(0, 0, 48, 48);
        p.drawImage(this.os.canvas, x, y, 48, 48, 0, 0, 48, 48);
        this.pat = [x, y];
        if (!this.hotWin?.hideCursor) c.drawImage(cur.cv, x, y);
    }

    _paintAlt(c) {
        const { list, i } = this.alt;
        const w = Math.max(260, list.length * 52 + 24);
        const x = (W - w) / 2;
        const y = 300;
        rrect(c, x, y, w, 104, 6, FACE, '#003c74');
        list.forEach((win, k) => {
            const ix = x + 12 + k * 52 + (w - 24 - list.length * 52) / 2;
            if (k === i) rrect(c, ix, y + 12, 48, 48, 3, '#c1d2ee', '#316ac5', 2);
            icon(c, win.icon || 'exe', ix + 8, y + 20, 32);
        });
        rect(c, x + 12, y + 70, w - 24, 22, '#fff', '#7f9db9');
        text(c, list[i]?.title || '', W / 2, y + 81, { mid: true, align: 'center', max: w - 36 });
    }
}

/* ---------- diálogos ---------- */

/** Caixa de mensagem. o: title, text, icon, buttons, cb(i), owner, sound */
export function alertBox(os, o) {
    const [, c] = os.wm.back;
    const btns = o.buttons || ['OK'];
    const bw = Math.max(80, ...btns.map((b) => measure(c, b) + 24));
    const tw = Math.min(400, Math.max(200, btns.length * (bw + 8), ...o.text.split('\n').map((l) => measure(c, l) + 4)));
    const lines = wrap(c, o.text, tw);
    const ch = Math.max(52, lines.length * 17 + 28) + 44;
    const cw = tw + 82;
    os.sound(o.sound || { error: 'error', warn: 'ding', question: 'ding' }[o.icon || 'info'] || 'ding');
    const done = (i) => {
        win.onClose = null;
        win.close();
        o.cb?.(i);
    };
    const win = os.wm.open({
        title: o.title || 'Nexus XP', icon: null, fixed: true, modal: true, noTask: !!o.owner, cw, ch, center: true, owner: o.owner, x: o.x, y: o.y,
        paint(ui, w, h) {
            icon(ui.c, o.icon || 'info', 16, 16, 38);
            const y0 = Math.max(16, 34 - (lines.length * 17) / 2);
            lines.forEach((l, i) => rich(ui.c, l, 68, y0 + i * 17, tw + 40));
            const total = btns.length * (bw + 8) - 8;
            btns.forEach((b, i) => ui.button(`b${i}`, (w - total) / 2 + i * (bw + 8), h - 38, bw, 25, b, () => done(i), { def: i === 0 }));
        },
        key(ev) {
            if (ev.key === 'Enter' || ev.key === ' ') done(0);
            return ev.key === 'Enter';
        },
        onClose: () => o.cb?.(btns.length - 1)
    });
    return win;
}

/** Pergunta um texto. o: title, label, value, cb(texto), owner */
export function promptBox(os, o) {
    const st = newText(o.value || '');
    st.anchor = 0;
    const done = () => {
        const v = st.v.trim();
        if (!v) return;
        win.close();
        o.cb(v);
    };
    const win = os.wm.open({
        title: o.title, icon: o.icon, fixed: true, modal: true, noTask: !!o.owner, cw: 340, ch: 118, center: true, owner: o.owner,
        paint(ui, w) {
            text(ui.c, o.label, 16, 16);
            ui.field('v', 16, 38, w - 32, 24, st, { enter: done });
            ui.button('ok', w - 180, 80, 78, 25, o.ok || 'OK', done, { def: true });
            ui.button('no', w - 94, 80, 78, 25, 'Cancelar', () => win.close());
        }
    });
    win.focus = 'v';
    return win;
}

/** Escolhe um arquivo já existente. o: title, files:[nó], cb(nó) */
export function pickFile(os, o) {
    let sel = 0;
    const st = {};
    const files = o.files;
    const win = os.wm.open({
        title: o.title || 'Abrir', icon: 'folder', fixed: true, modal: true, noTask: true, cw: 380, ch: 286, owner: o.owner, center: true,
        paint(ui, w, h) {
            const c = ui.c;
            text(c, o.label || 'Examinar: Meus documentos', 12, 11);
            ui.scroller('l', 12, 32, w - 24, h - 82, st, (iw) => {
                files.forEach((f, i) => {
                    const y = i * 24;
                    if (i === sel) rect(c, 0, y, iw, 24, '#316ac5');
                    icon(c, f.icon, 6, y + 4, 16);
                    text(c, f.name, 28, y + 12, { mid: true, color: i === sel ? '#fff' : '#000', max: iw - 32 });
                    ui.hot(`f${i}`, 0, y, iw, 24, { down: () => { sel = i; }, dbl: ok });
                });
                if (!files.length) text(c, 'Nenhum arquivo por aqui.', 10, 10, { color: '#777' });
                return files.length * 24;
            });
            ui.button('ok', w - 178, h - 38, 80, 25, 'Abrir', ok, { def: true, disabled: !files.length });
            ui.button('no', w - 92, h - 38, 80, 25, 'Cancelar', () => win.close());
        }
    });
    function ok() {
        const f = files[sel];
        win.close();
        if (f) o.cb(f);
    }
    return win;
}

/** Retrato do usuário, usado no login e no menu Iniciar. */
export function userPicture(size) {
    const [cv, c] = makeCanvas(size, size);
    rect(c, 0, 0, size, size, rgrad(c, size * 0.4, size * 0.3, size, '#c5e6ff', '#4a93e0', '#1d4f9c'));
    bust(c, size / 2, size * 1.08, size / 100, { hair: '#4a2a14', style: 'espeta', shirt: '#e07a1a', skin: '#edbd96', seed: 3 });
    return cv;
}
