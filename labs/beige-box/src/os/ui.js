/**
 * Interface em modo imediato: cada janela se pinta por inteiro e, ao pintar,
 * registra as regiões clicáveis. Os eventos consultam as regiões do último quadro.
 */
import { clamp, font, hgrad, rect, rrPath, rrect, text, vgrad } from './gfx.js?v=1';
import { EMO_CODES, emo, icon } from './icons.js?v=1';

export const FACE = '#ece9d8';

export function drawButton(c, x, y, w, h, st = 'up') {
    if (st === 'dis') {
        rrect(c, x, y, w, h, 3, '#f5f4ea', '#c9c7ba');
        return;
    }
    rrect(c, x, y, w, h, 3, st === 'down' ? vgrad(c, y, y + h, '#cdcac1', '#e6e4db') : vgrad(c, y, y + h, '#ffffff', '#f4f2e8', '#dcd8c8'), '#003c74');
    if (st === 'over' || st === 'def') {
        const k = st === 'over' ? ['#fff0cf', '#e59700'] : ['#cee7ff', '#6b98d8'];
        c.lineWidth = 2;
        rrPath(c, x + 2, y + 2, w - 4, h - 4, 1.5);
        c.strokeStyle = vgrad(c, y, y + h, k[0], k[1]);
        c.stroke();
    }
}

export function drawProgress(c, x, y, w, h, k) {
    rrect(c, x, y, w, h, 3, '#fff', '#686868');
    const n = Math.floor((w - 6) / 8);
    const on = Math.round(n * clamp(k, 0, 1));
    for (let i = 0; i < on; i++) rect(c, x + 4 + i * 8, y + 3, 6, h - 6, vgrad(c, y + 3, y + h - 3, '#aef2b0', '#2ed33a', '#35dd42', '#a5f0a8'));
}

/** Quebra texto com emoticons em linhas de fichas [{t|e, x}]. */
const richCache = new Map();
export function richLines(c, s, max, size = 12, bold = false) {
    const id = `${size}${bold}|${max | 0}|${s}`;
    const hit = richCache.get(id);
    if (hit) return hit;
    c.font = font(size, bold);
    const sp = c.measureText(' ').width;
    const out = [];
    for (const par of s.split('\n')) {
        let ln = [];
        let x = 0;
        for (const raw of par.split(' ')) {
            const e = EMO_CODES[raw];
            let word = raw;
            let w = e ? 19 : c.measureText(word).width;
            if (x > 0 && x + w > max) {
                out.push(ln);
                ln = [];
                x = 0;
            }
            while (!e && w > max && word.length > 1) {
                let n = word.length - 1;
                while (n > 1 && c.measureText(word.slice(0, n)).width > max) n--;
                out.push([{ t: word.slice(0, n), x: 0 }]);
                word = word.slice(n);
                w = c.measureText(word).width;
            }
            ln.push(e ? { e, x } : { t: word, x });
            x += w + sp;
        }
        out.push(ln);
    }
    if (richCache.size > 500) richCache.clear();
    richCache.set(id, out);
    return out;
}
export function rich(c, s, x, y, max, o = {}) {
    const size = o.size || 12;
    const lh = o.lh || 18;
    for (const ln of richLines(c, s, max, size, o.bold)) {
        for (const k of ln) {
            if (k.e) emo(c, k.e, x + k.x, y - 2, 18);
            else if (k.t) text(c, k.t, x + k.x, y, o);
        }
        y += lh;
    }
    return y;
}

/* ---------- edição de texto ---------- */

export const newText = (v = '') => ({ v, caret: v.length, anchor: v.length, scroll: 0, sx: 0 });

function sel(st) {
    return [Math.min(st.caret, st.anchor), Math.max(st.caret, st.anchor)];
}
export function insertText(st, s) {
    const [a, b] = sel(st);
    st.undo = { v: st.v, caret: st.caret };
    st.v = st.v.slice(0, a) + s + st.v.slice(b);
    st.caret = st.anchor = a + s.length;
}
/** Aplica uma tecla ao campo; devolve true se consumiu. */
export function editKey(st, ev, os, multi) {
    const k = ev.key;
    const [a, b] = sel(st);
    const move = (p) => {
        st.caret = clamp(p, 0, st.v.length);
        if (!ev.shift) st.anchor = st.caret;
        st.follow = true;
        return true;
    };
    if (ev.ctrl) {
        const l = k.toLowerCase();
        if (l === 'a') {
            st.anchor = 0;
            st.caret = st.v.length;
            return true;
        }
        if (l === 'c' || l === 'x') {
            if (b > a) {
                os.clipboard = st.v.slice(a, b);
                if (l === 'x') insertText(st, '');
            }
            return true;
        }
        if (l === 'v') {
            if (os.clipboard) insertText(st, multi ? os.clipboard : os.clipboard.replace(/\n/g, ' '));
            st.follow = true;
            return true;
        }
        if (l === 'z' && st.undo) {
            const u = st.undo;
            st.undo = { v: st.v, caret: st.caret };
            st.v = u.v;
            st.caret = st.anchor = Math.min(u.caret, u.v.length);
            return true;
        }
        if (k !== 'Home' && k !== 'End') return false;
    }
    st.follow = true;
    switch (k) {
        case 'Backspace':
            if (a === b && a > 0) st.anchor = a - 1;
            if (a !== b || a > 0) insertText(st, '');
            return true;
        case 'Delete':
            if (a === b && a < st.v.length) st.anchor = a + 1;
            if (st.anchor !== st.caret) insertText(st, '');
            return true;
        case 'ArrowLeft': return move(st.caret - 1);
        case 'ArrowRight': return move(st.caret + 1);
        case 'Home': return move(ev.ctrl || !multi ? 0 : st.v.lastIndexOf('\n', st.caret - 1) + 1);
        case 'End': {
            const n = st.v.indexOf('\n', st.caret);
            return move(ev.ctrl || !multi || n < 0 ? st.v.length : n);
        }
        case 'ArrowUp':
        case 'ArrowDown': {
            if (!multi || !st.rows) return false;
            const i = rowOf(st, st.caret);
            const j = i + (k === 'ArrowUp' ? -1 : 1);
            if (j < 0 || j >= st.rows.length) return true;
            return move(Math.min(st.rows[j].a + (st.caret - st.rows[i].a), st.rows[j].b));
        }
        case 'Enter':
            if (!multi) return false;
            insertText(st, '\n');
            return true;
        default:
            if (k.length === 1 && !ev.ctrl && !ev.alt) {
                if (!st.maxLen || st.v.length - (b - a) < st.maxLen) insertText(st, k);
                return true;
            }
    }
    return false;
}
function rowOf(st, p) {
    for (let i = st.rows.length - 1; i >= 0; i--) if (p >= st.rows[i].a) return i;
    return 0;
}
/** Linhas visuais com os índices de cada trecho no texto original. */
function layoutRows(c, v, max) {
    const rows = [];
    let base = 0;
    for (const par of v.split('\n')) {
        let a = 0;
        while (a <= par.length) {
            let b = par.length;
            if (c.measureText(par.slice(a)).width > max) {
                let lo = a + 1;
                let hi = par.length;
                while (lo < hi) {
                    const m = (lo + hi + 1) >> 1;
                    if (c.measureText(par.slice(a, m)).width <= max) lo = m;
                    else hi = m - 1;
                }
                const sp = par.lastIndexOf(' ', lo);
                b = sp > a ? sp + 1 : lo;
            }
            rows.push({ s: par.slice(a, b), a: base + a, b: base + (b === par.length ? b : b - 1) });
            if (b >= par.length) break;
            a = b;
        }
        base += par.length + 1;
    }
    return rows;
}

/* ---------- contexto de pintura ---------- */

export class Ui {
    constructor(win, os) {
        this.win = win;
        this.os = os;
        this.regions = [];
        this.fields = new Map();
        this.stack = [];
    }

    begin(c, w, h) {
        this.c = c;
        this.regions = [];
        this.fields.clear();
        this.stack.length = 0;
        this.ox = 0;
        this.oy = 0;
        this.cl = [0, 0, w, h];
    }

    /** Abre uma subárea recortada; (sx, sy) é a rolagem do conteúdo. */
    push(x, y, w, h, sx = 0, sy = 0) {
        const c = this.c;
        this.stack.push([this.ox, this.oy, this.cl]);
        c.save();
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
        c.translate(Math.round(x - sx), Math.round(y - sy));
        const [a, b, d, e] = this.cl;
        const X = x + this.ox;
        const Y = y + this.oy;
        this.cl = [Math.max(a, X), Math.max(b, Y), Math.min(d, X + w), Math.min(e, Y + h)];
        this.ox += Math.round(x - sx);
        this.oy += Math.round(y - sy);
    }

    pop() {
        [this.ox, this.oy, this.cl] = this.stack.pop();
        this.c.restore();
    }

    /** Trecho visível (em coordenadas locais): páginas longas pulam o que não aparece. */
    visible(y, h) {
        return y + this.oy < this.cl[3] && y + h + this.oy > this.cl[1];
    }

    /** Região interativa. o: click, down, up, dbl, drag, menu, wheel, cursor, hold, tip */
    hot(id, x, y, w, h, o) {
        const ax = x + this.ox;
        const ay = y + this.oy;
        const x0 = Math.max(ax, this.cl[0]);
        const y0 = Math.max(ay, this.cl[1]);
        const x1 = Math.min(ax + w, this.cl[2]);
        const y1 = Math.min(ay + h, this.cl[3]);
        if (x1 <= x0 || y1 <= y0) return;
        this.regions.push({ id, x: x0, y: y0, w: x1 - x0, h: y1 - y0, ax, ay, ...o });
    }

    over(id) {
        return this.win.hotId === id && (!this.win.downId || this.win.downId === id);
    }

    held(id) {
        return this.win.downId === id && this.win.hotId === id;
    }

    /** Coordenada local → tela, para abrir menus alinhados ao controle. */
    abs(x, y) {
        return [this.win.x + this.ox + x, this.win.y + this.oy + y];
    }

    button(id, x, y, w, h, label, click, o = {}) {
        const c = this.c;
        const st = o.disabled ? 'dis' : this.held(id) ? 'down' : this.over(id) ? 'over' : o.def ? 'def' : 'up';
        drawButton(c, x, y, w, h, st);
        const size = o.size || 12;
        let tx = x + w / 2;
        if (o.icon) {
            const s = o.iconSize || 16;
            c.font = font(size, o.bold);
            const tw = label ? Math.min(c.measureText(label).width, w - s - 14) : 0;
            const x0 = x + (w - s - (label ? tw + 6 : 0)) / 2;
            c.globalAlpha = o.disabled ? 0.4 : 1;
            icon(c, o.icon, x0, y + (h - s) / 2, s);
            c.globalAlpha = 1;
            tx = x0 + s + 6 + tw / 2;
        }
        if (label) text(c, label, tx, y + h / 2, { size, bold: o.bold, mid: true, align: 'center', color: o.disabled ? '#a1a192' : '#000', max: w - (o.icon ? 30 : 8) });
        if (!o.disabled) this.hot(id, x, y, w, h, { click, hold: o.hold, down: o.down, tip: o.tip });
    }

    /** Botão plano de barra de ferramentas. */
    tool(id, x, y, w, h, ic, label, click, o = {}) {
        const c = this.c;
        const over = this.over(id) && !o.disabled;
        if (o.on || this.held(id)) rrect(c, x, y, w, h, 3, '#e0ddcf', '#a5a08b');
        else if (over) rrect(c, x, y, w, h, 3, vgrad(c, y, y + h, '#fff', '#eceadd'), '#c8c5b4');
        const s = o.iconSize || (h >= 32 ? 24 : 16);
        c.globalAlpha = o.disabled ? 0.35 : 1;
        icon(c, ic, x + (label ? 5 : (w - s) / 2), y + (h - s) / 2, s);
        if (label) text(c, label, x + s + 9, y + h / 2, { mid: true, max: w - s - 11 });
        c.globalAlpha = 1;
        if (!o.disabled) this.hot(id, x, y, w, h, { click, tip: o.tip });
    }

    link(id, s, x, y, click, o = {}) {
        const over = this.over(id);
        const color = over ? o.hover || '#ff5a00' : o.color || '#0033cc';
        const w = text(this.c, s, x, y, { ...o, color, under: o.under === false ? over : true });
        const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
        const size = o.size || 12;
        this.hot(id, x0 - 2, y - 3, w + 4, size + 8, { click, cursor: 'hand', href: o.href });
        return w;
    }

    check(id, x, y, on, label, change, o = {}) {
        const c = this.c;
        rect(c, x, y, 13, 13, vgrad(c, y, y + 13, '#dcdcd7', '#fff'), this.over(id) ? '#e59700' : '#1c5180');
        if (on) {
            c.strokeStyle = '#21a121';
            c.lineWidth = 2.4;
            c.beginPath();
            c.moveTo(x + 3, y + 6.5);
            c.lineTo(x + 5.5, y + 9.5);
            c.lineTo(x + 10.5, y + 3.5);
            c.stroke();
        }
        const w = text(c, label, x + 19, y - 1, o);
        this.hot(id, x - 4, y - 5, w + 30, 24, { click: () => change(!on) });
        return w + 24;
    }

    radio(id, x, y, on, label, change, o = {}) {
        const c = this.c;
        c.beginPath();
        c.arc(x + 6.5, y + 6.5, 6, 0, 7);
        c.fillStyle = vgrad(c, y, y + 13, '#dcdcd7', '#fff');
        c.fill();
        c.strokeStyle = this.over(id) ? '#e59700' : '#1c5180';
        c.lineWidth = 1;
        c.stroke();
        if (on) {
            c.beginPath();
            c.arc(x + 6.5, y + 6.5, 3, 0, 7);
            c.fillStyle = '#21a121';
            c.fill();
        }
        const w = text(c, label, x + 19, y - 1, o);
        this.hot(id, x - 4, y - 5, w + 30, 24, { click: change });
        return w + 24;
    }

    group(x, y, w, h, label, bg = FACE) {
        const c = this.c;
        rrect(c, x, y + 7, w, h - 7, 4, null, '#cfcdbb');
        c.font = font(12);
        const tw = c.measureText(label).width;
        rect(c, x + 8, y, tw + 6, 14, bg);
        text(c, label, x + 11, y, { color: '#0046d5' });
    }

    /** Guias; devolve o y do conteúdo. */
    tabs(id, x, y, w, h, names, cur, change) {
        const c = this.c;
        rect(c, x, y + 22, w, h - 22, '#fcfcfe', '#919b9c');
        let tx = x + 2;
        names.forEach((n, i) => {
            c.font = font(12);
            const tw = c.measureText(n).width + 18;
            const on = i === cur;
            const ty = on ? y : y + 3;
            rrect(c, on ? tx - 2 : tx, ty, on ? tw + 4 : tw, y + 23 - ty, [3, 3, 0, 0], on ? '#fcfcfe' : vgrad(c, ty, y + 22, '#fff', '#ebe9dc'), '#919b9c');
            if (on) rect(c, tx - 1, y + 21, tw + 2, 3, '#fcfcfe');
            if (on || this.over(id + i)) rrect(c, on ? tx - 2 : tx, ty, on ? tw + 4 : tw, 3, [3, 3, 0, 0], '#e5972d');
            text(c, n, tx + 9, y + 5);
            this.hot(id + i, tx, y, tw, 23, { click: () => change(i) });
            tx += tw + 1;
        });
        return y + 34;
    }

    field(id, x, y, w, h, st, o = {}) {
        const c = this.c;
        const foc = this.win.focus === id && this.win.active;
        if (!o.bare) rect(c, x, y, w, h, o.bg || '#fff', '#7f9db9');
        const size = o.size || 12;
        c.font = font(size, o.bold);
        const v = o.password ? '•'.repeat(st.v.length) : st.v;
        const cx = c.measureText(v.slice(0, st.caret)).width;
        const vw = w - 10;
        if (cx - st.sx > vw) st.sx = cx - vw;
        if (cx - st.sx < 0) st.sx = cx;
        this.push(x + 4, y + 1, w - 8, h - 2, st.sx);
        if (foc && st.caret !== st.anchor) {
            const [a, b] = sel(st);
            const xa = c.measureText(v.slice(0, a)).width;
            rect(c, xa, 2, c.measureText(v.slice(a, b)).width, h - 6, '#a8c8f5');
        }
        if (v) text(c, v, 0, h / 2 - 1, { size, bold: o.bold, mid: true, color: o.color });
        else if (o.hint && !foc) text(c, o.hint, 0, h / 2 - 1, { size, mid: true, color: '#8c8c84', italic: true });
        if (foc && this.os.caretOn) rect(c, Math.round(cx), 3, 1, h - 8, o.color || '#000');
        this.pop();
        const at = (px) => {
            c.font = font(size, o.bold);
            let i = 0;
            while (i < v.length && c.measureText(v.slice(0, i + 1)).width - st.sx < px - 2) i++;
            return i;
        };
        this.fields.set(id, { st, o });
        this.hot(id, x, y, w, h, {
            cursor: 'text',
            down: (e) => {
                this.win.focus = id;
                st.caret = st.anchor = at(e.x);
            },
            dbl: () => {
                st.anchor = 0;
                st.caret = v.length;
            },
            drag: (e) => {
                st.caret = at(e.x);
            }
        });
    }

    area(id, x, y, w, h, st, o = {}) {
        const c = this.c;
        const size = o.size || 13;
        const lh = o.lh || Math.round(size * 1.4);
        const fam = o.fam;
        const foc = this.win.focus === id && this.win.active;
        if (!o.bare) rect(c, x, y, w, h, '#fff', '#7f9db9');
        c.font = font(size, false, false, fam);
        const pad = o.pad || 5;
        const vw = w - pad * 2 - 17;
        if (st.lv !== st.v || st.lw !== vw) {
            st.rows = layoutRows(c, st.v, vw);
            st.lv = st.v;
            st.lw = vw;
        }
        const total = st.rows.length * lh + pad * 2;
        const cr = rowOf(st, st.caret);
        if (st.follow) {
            st.follow = false;
            if (cr * lh < st.scroll) st.scroll = cr * lh;
            if ((cr + 1) * lh + pad * 2 > st.scroll + h) st.scroll = (cr + 1) * lh + pad * 2 - h;
        }
        st.scroll = clamp(st.scroll, 0, Math.max(0, total - h));
        const at = (px, py) => {
            const r = st.rows[clamp(Math.floor((py - pad + st.scroll) / lh), 0, st.rows.length - 1)];
            c.font = font(size, false, false, fam);
            let i = 0;
            while (i < r.b - r.a && c.measureText(r.s.slice(0, i + 1)).width < px - pad + 3) i++;
            return r.a + i;
        };
        this.hot(id, x, y, w - 17, h, {
            cursor: 'text',
            wheel: (d) => {
                st.scroll += d;
            },
            down: (e) => {
                this.win.focus = id;
                st.caret = st.anchor = at(e.x, e.y);
            },
            drag: (e) => {
                st.caret = at(e.x, e.y);
                st.follow = true;
            }
        });
        this.push(x + 1, y + 1, w - 18, h - 2, -pad + 1, st.scroll - pad + 1);
        const [a, b] = sel(st);
        for (let i = Math.max(0, Math.floor(st.scroll / lh) - 1); i < st.rows.length && i * lh < st.scroll + h; i++) {
            const r = st.rows[i];
            if (foc && b > a && b > r.a && a <= r.b) {
                const s0 = clamp(a - r.a, 0, r.s.length);
                const s1 = clamp(b - r.a, 0, r.s.length);
                c.font = font(size, false, false, fam);
                const xa = c.measureText(r.s.slice(0, s0)).width;
                rect(c, xa, i * lh, Math.max(4, c.measureText(r.s.slice(s0, s1)).width), lh, '#a8c8f5');
            }
            text(c, r.s, 0, i * lh + 1, { size, fam });
            if (foc && i === cr && this.os.caretOn) rect(c, Math.round(c.measureText(r.s.slice(0, st.caret - r.a)).width), i * lh, 1, lh, '#000');
        }
        this.pop();
        this.fields.set(id, { st, o: { ...o, multi: true } });
        this.vscroll(`${id}-sb`, x + w - 17, y + 1, h - 2, st, total, h);
    }

    /** Barra vertical. Usa st.scroll; `total` e `view` em px. */
    vscroll(id, x, y, h, st, total, view) {
        const c = this.c;
        const max = Math.max(0, total - view);
        st.scroll = clamp(st.scroll || 0, 0, max);
        rect(c, x, y, 16, h, hgrad(c, x, x + 16, '#f3f1ec', '#fefefb'));
        const btn = (bid, by, dir) => {
            rrect(c, x + 0.5, by + 0.5, 15, 16, 2.5, vgrad(c, by, by + 16, max && this.over(bid) ? '#dbe9ff' : '#d0dffc', '#b9cbf4'), '#fff');
            c.strokeStyle = max ? '#4d6185' : '#a9b6d0';
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(x + 4.5, by + 8.5 + dir * -2);
            c.lineTo(x + 8, by + 8.5 + dir * 2);
            c.lineTo(x + 11.5, by + 8.5 + dir * -2);
            c.stroke();
            const step = () => { st.scroll = clamp(st.scroll + dir * 28, 0, max); };
            if (max) this.hot(bid, x, by, 16, 17, { hold: step, down: step });
        };
        const track = h - 34;
        if (max > 0 && track > 20) {
            const th = Math.max(18, (track * view) / total);
            const ty = y + 17 + ((track - th) * st.scroll) / max;
            this.hot(`${id}-t`, x, y + 17, 16, track, { down: (e) => { st.scroll = clamp(st.scroll + (e.y + y + 17 < ty ? -view : view) * 0.9, 0, max); } });
            rrect(c, x + 0.5, ty, 15, th, 2.5, hgrad(c, x, x + 16, this.over(`${id}-h`) ? '#dbe9ff' : '#cbdafd', '#b6c8f2'), '#fff');
            c.fillStyle = '#eef4fe';
            for (let i = -2; i < 2; i++) c.fillRect(x + 5, Math.round(ty + th / 2 + i * 2), 6, 1);
            this.hot(`${id}-h`, x, ty, 16, th, {
                down: () => { st.grab = st.scroll; },
                drag: (e) => { st.scroll = clamp(st.grab + (e.dy * max) / (track - th), 0, max); }
            });
        }
        btn(`${id}-u`, y, -1);
        btn(`${id}-d`, y + h - 17, 1);
    }

    /** Área rolável: pinta `fn(larguraÚtil)` deslocada; `fn` devolve a altura total. */
    scroller(id, x, y, w, h, st, fn, o = {}) {
        const c = this.c;
        if (!o.bare) rect(c, x, y, w, h, o.bg || '#fff', o.border || '#7f9db9');
        const need = (st.total || 0) > h - 2;
        const iw = w - 2 - (need || o.always ? 17 : 0);
        st.scroll = clamp(st.scroll || 0, 0, Math.max(0, (st.total || 0) - h + 2));
        this.hot(`${id}-w`, x, y, w, h, { wheel: (d) => { st.scroll += d; }, menu: o.menu, down: o.down, drag: o.drag, up: o.up });
        this.push(x + 1, y + 1, iw, h - 2, 0, st.scroll);
        const total = fn(iw) || 0;
        this.pop();
        if (total !== st.total) {
            const stick = o.stick && st.atEnd !== false;
            st.total = total;
            if (stick) st.scroll = Math.max(0, total - h + 2);
            this.win.again = true;
        }
        if (o.stick) st.atEnd = st.scroll >= (st.total || 0) - h - 6;
        if (need || o.always) this.vscroll(id, x + w - 17, y + 1, h - 2, st, st.total || 0, h - 2);
    }

    slider(id, x, y, w, v, change, o = {}) {
        const c = this.c;
        rrect(c, x, y + 8, w, 4, 2, '#fff', '#9d9c99');
        const kx = x + v * (w - 10);
        rrect(c, kx, y + 1, 10, 18, 3, this.over(id) ? '#fff' : '#f3f2ea', '#778892');
        rect(c, kx + 2, y + 2, 6, 3, '#21c121');
        const set = (e) => change(clamp((e.x - 5) / (w - 10), 0, 1));
        this.hot(id, x, y - 4, w, 28, { down: set, drag: set, up: o.up, cursor: 'hand' });
    }

    /** Lista suspensa: abre um menu com as opções. */
    combo(id, x, y, w, h, label, options, change) {
        const c = this.c;
        rect(c, x, y, w, h, '#fff', '#7f9db9');
        text(c, label, x + 6, y + h / 2, { mid: true, max: w - 30 });
        rrect(c, x + w - 19, y + 2, 17, h - 4, 2, vgrad(c, y, y + h, this.over(id) ? '#e3eeff' : '#d0dffc', '#b9cbf4'), '#fff');
        c.strokeStyle = '#4d6185';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + w - 14, y + h / 2 - 2);
        c.lineTo(x + w - 10.5, y + h / 2 + 2);
        c.lineTo(x + w - 7, y + h / 2 - 2);
        c.stroke();
        const [ax, ay] = this.abs(x, y + h);
        this.hot(id, x, y, w, h, { click: () => this.os.wm.popup(ax, ay, options.map((o, i) => ({ label: o, action: () => change(i) })), { w }) });
    }

    status(x, y, w, h, parts) {
        const c = this.c;
        rect(c, x, y, w, h, vgrad(c, y, y + h, '#f3f1e6', '#e4e0cd'));
        rect(c, x, y, w, 1, '#c9c5b2');
        let px = x + 6;
        parts.forEach((p, i) => {
            const [s, pw] = Array.isArray(p) ? p : [p, 0];
            if (i) rect(c, px - 5, y + 4, 1, h - 8, '#c9c5b2');
            text(c, s, px, y + h / 2, { mid: true, size: 11, max: pw ? pw - 8 : x + w - px - 6 });
            px += pw || 0;
        });
    }
}
