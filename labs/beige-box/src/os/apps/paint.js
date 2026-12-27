/** Pintor: desenho livre, formas, spray e balde com preenchimento por varredura. */
import { blob, clamp, makeCanvas, path, rect, rrect, text, vgrad } from '../gfx.js?v=1';
import { node } from '../fs.js?v=1';

const PAL = ['#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080', '#7a5a20', '#004040', '#0080ff', '#4000c0', '#8000ff', '#a04a00',
    '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00e000', '#00ffff', '#0000ff', '#ff00ff', '#ffe08a', '#00ff80', '#80d8ff', '#8a8aff', '#ff4a90', '#ff8a30'];
const TOOLS = [['pencil', 'Lápis'], ['brush', 'Pincel'], ['spray', 'Spray'], ['eraser', 'Borracha'], ['fill', 'Balde de tinta'], ['picker', 'Conta-gotas'], ['line', 'Linha'], ['curve', 'Retângulo cheio'], ['rect', 'Retângulo'], ['oval', 'Elipse']];
const CW = 640;
const CH = 440;

const glyph = {
    pencil: (c) => { path(c, 'M4 20L6 14L16 4L20 8L10 18Z', '#ffd65c', '#5a3a00', 1.2); path(c, 'M4 20L6 14L10 18Z', '#f3d9b0', '#5a3a00', 1); path(c, 'M4 20L4.8 17.6L6.4 19.2Z', '#111'); },
    brush: (c) => { path(c, 'M20 3L11 13L8.6 11.4Z', '#d5782a', '#5a2a00', 1.1); path(c, 'M11 13L8.6 11.4Q4 13 4.4 20Q10.6 19.6 11 13Z', '#3b63c9', '#1c3172', 1); },
    spray: (c) => { rrect(c, 10, 9, 9, 12, 1.5, vgrad(c, 9, 21, '#ff8a7a', '#c22b2b'), '#5a0f08'); rrect(c, 12, 5, 5, 4, 1, '#ddd', '#555'); for (let i = 0; i < 9; i++) blob(c, 2 + (i % 3) * 3, 3 + Math.floor(i / 3) * 3, 0.8, 0.8, '#333'); },
    eraser: (c) => { path(c, 'M4 16L13 6L20 11L11 21Z', '#ffb0c4', '#7a2a44', 1.2); path(c, 'M4 16L8 11.6L15 16.6L11 21Z', '#fff', '#7a2a44', 1); },
    fill: (c) => { path(c, 'M11 4L20 12L12 20L4 13Z', '#e8edf4', '#333', 1.2); path(c, 'M6 13L18 12L12 19Z', '#2f7ae0'); path(c, 'M4.6 12Q1.6 16 2.6 20Q5.6 20 5.4 14Z', '#2f7ae0', '#174a9c', 0.8); path(c, 'M11 4V11', null, '#333', 1.2); },
    picker: (c) => { path(c, 'M4 20L5 16L13 8L16 11L8 19Z', '#cfe6ff', '#333', 1.1); path(c, 'M12 7L15 4Q18 2 20.4 4.4Q22 7 20 9L17 12Z', '#333'); },
    line: (c) => path(c, 'M4 19L20 5', null, '#111', 2.2),
    curve: (c) => rrect(c, 4, 6, 16, 12, 0, '#2f7ae0', '#111'),
    rect: (c) => rrect(c, 4, 6, 16, 12, 0, null, '#111', 1.8),
    oval: (c) => blob(c, 12, 12, 8.6, 6.4, null, '#111', 1.8)
};

export function openPaint(os, args = {}) {
    const [art, a] = makeCanvas(CW, CH, { willReadFrequently: true });
    rect(a, 0, 0, CW, CH, '#fff');
    if (args.img) {
        const k = Math.min(CW / args.img.width, CH / args.img.height);
        a.drawImage(args.img, (CW - args.img.width * k) / 2, (CH - args.img.height * k) / 2, args.img.width * k, args.img.height * k);
    }
    const [prev, pv] = makeCanvas(CW, CH);
    const S = { tool: 1, fg: '#000000', bg: '#ffffff', size: 3, undo: [], redo: [], name: 'sem título', changed: false, from: null, pos: null, ghost: false, last: null, btn: 0 };
    const snap = () => {
        S.undo.push(a.getImageData(0, 0, CW, CH));
        if (S.undo.length > 12) S.undo.shift();
        S.redo.length = 0;
        S.changed = true;
    };
    const step = (from, to) => {
        if (!from.length) return;
        to.push(a.getImageData(0, 0, CW, CH));
        a.putImageData(from.pop(), 0, 0);
        win.dirty = true;
    };
    const color = () => (S.btn === 2 ? S.bg : S.fg);
    const widths = [1, 2, 4, 7, 12, 20];
    const stroke = (x0, y0, x1, y1) => {
        const t = TOOLS[S.tool][0];
        const w = widths[S.size];
        if (t === 'spray') return;
        a.strokeStyle = t === 'eraser' ? S.bg : color();
        a.lineCap = t === 'eraser' ? 'square' : 'round';
        a.lineJoin = 'round';
        a.lineWidth = t === 'pencil' ? 1.4 : t === 'eraser' ? w * 2 + 6 : w * 1.6 + 1;
        a.beginPath();
        a.moveTo(x0, y0);
        a.lineTo(x1 + 0.01, y1);
        a.stroke();
    };
    const spray = (n) => {
        if (!S.pos) return;
        const r = widths[S.size] * 2 + 8;
        a.fillStyle = color();
        for (let i = 0; i < n; i++) {
            const an = Math.random() * 6.283;
            const d = Math.sqrt(Math.random()) * r;
            a.fillRect(S.pos[0] + Math.cos(an) * d, S.pos[1] + Math.sin(an) * d, 1.3, 1.3);
        }
    };
    const shape = (c, x0, y0, x1, y1) => {
        const t = TOOLS[S.tool][0];
        c.strokeStyle = c.fillStyle = color();
        c.lineWidth = widths[S.size];
        c.lineCap = c.lineJoin = 'round';
        c.beginPath();
        if (t === 'line') {
            if (os.mods.shift) {
                const an = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4)) * (Math.PI / 4);
                const d = Math.hypot(x1 - x0, y1 - y0);
                x1 = x0 + Math.cos(an) * d;
                y1 = y0 + Math.sin(an) * d;
            }
            c.moveTo(x0, y0);
            c.lineTo(x1, y1);
            c.stroke();
            return;
        }
        if (os.mods.shift) {
            const d = Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0));
            x1 = x0 + Math.sign(x1 - x0) * d;
            y1 = y0 + Math.sign(y1 - y0) * d;
        }
        if (t === 'oval') c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, 7);
        else c.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        if (t === 'curve') c.fill();
        c.stroke();
    };
    const down = (e, btn) => {
        S.btn = btn;
        const x = clamp(e.x, 0, CW - 1);
        const y = clamp(e.y, 0, CH - 1);
        const t = TOOLS[S.tool][0];
        if (t === 'picker') {
            const d = a.getImageData(x | 0, y | 0, 1, 1).data;
            const hex = `#${[...d].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
            if (btn === 2) S.bg = hex;
            else S.fg = hex;
            return;
        }
        snap();
        S.pos = [x, y];
        if (t === 'fill') {
            flood(a, x | 0, y | 0, color());
            S.pos = null;
        } else if (t === 'spray') spray(60);
        else if (S.tool >= 6) {
            S.from = [x, y];
            S.ghost = true;
        } else stroke(x, y, x, y);
    };
    const move = (e) => {
        if (!S.pos) return;
        if (S.from) {
            S.pos = [e.x, e.y];
            pv.clearRect(0, 0, CW, CH);
            shape(pv, ...S.from, e.x, e.y);
        } else {
            stroke(S.pos[0], S.pos[1], e.x, e.y);
            S.pos = [e.x, e.y];
            if (TOOLS[S.tool][0] === 'spray') spray(30);
        }
    };
    const up = () => {
        if (S.from && S.pos) shape(a, ...S.from, ...S.pos);
        pv.clearRect(0, 0, CW, CH);
        S.from = S.pos = null;
        S.ghost = false;
    };
    const save = (then) => os.prompt({
        title: 'Salvar como', icon: 'paint', label: 'Nome do arquivo (vai para Minhas fotos):', value: S.name === 'sem título' ? 'desenho.bmp' : S.name, owner: win, ok: 'Salvar',
        cb: (v) => {
            const [cv, c] = makeCanvas(CW, CH);
            c.drawImage(art, 0, 0);
            const name = /\.\w{3}$/.test(v) ? v : `${v}.bmp`;
            const old = os.fs.photos.children.find((n) => n.name === name);
            if (old) old.img = () => cv;
            else os.fs.add(os.fs.photos, node(name, 'img', { img: () => cv, size: 825 }));
            S.name = name;
            S.changed = false;
            win.setTitle(`${name} — Pintor`);
            os.disk(0.8);
            os.fsChanged();
            then?.();
        }
    });
    const win = os.wm.open({
        title: 'sem título — Pintor', icon: 'paint', resizable: true, w: 752, h: 580, minW: 460, minH: 420, x: 116, y: 50,
        menu: () => [
            { label: 'Arquivo', items: [
                { label: 'Novo', action: () => { snap(); rect(a, 0, 0, CW, CH, '#fff'); S.name = 'sem título'; win.setTitle('sem título — Pintor'); win.dirty = true; } },
                { label: 'Abrir…', icon: 'photos', action: () => os.pick({ title: 'Abrir', label: 'Examinar: Minhas fotos', files: os.fs.photos.children.filter((n) => n.img), owner: win, cb: (n) => { snap(); const im = n.img(); const k = Math.min(CW / im.width, CH / im.height); rect(a, 0, 0, CW, CH, '#fff'); a.drawImage(im, 0, 0, im.width * k, im.height * k); S.name = n.name; win.setTitle(`${n.name} — Pintor`); } }) },
                { label: 'Salvar…', key: 'Ctrl+S', action: () => save() }, { sep: true },
                { label: 'Imprimir', icon: 'printer', action: () => os.print(copy(), S.name) },
                { label: 'Usar como papel de parede', icon: 'desktop', action: () => os.setWall(copy()) }, { sep: true }, { label: 'Fechar', action: () => win.close() }
            ] },
            { label: 'Editar', items: [{ label: 'Desfazer', key: 'Ctrl+Z', disabled: !S.undo.length, action: () => step(S.undo, S.redo) }, { label: 'Refazer', key: 'Ctrl+Y', disabled: !S.redo.length, action: () => step(S.redo, S.undo) }] },
            { label: 'Imagem', items: [['Inverter cores', invert], ['Espelhar na horizontal', () => flip()], ['Efeito fotocópia ruim', xerox]].map(([label, fn]) => ({ label, action: () => { snap(); fn(); win.dirty = true; } })) }
        ],
        canClose() {
            if (!S.changed) return true;
            os.alert({ title: 'Pintor', text: `Salvar as alterações em "${S.name}"?`, icon: 'warn', buttons: ['Sim', 'Não', 'Cancelar'], owner: win, cb: (i) => (i === 0 ? save(() => win.close()) : i === 1 && (S.changed = false, win.close())) });
            return false;
        },
        tick() {
            if (S.pos && TOOLS[S.tool][0] === 'spray' && !S.from) {
                spray(24);
                win.dirty = true;
            }
        },
        key(ev) {
            const k = ev.key.toLowerCase();
            if (ev.ctrl && k === 'z') step(S.undo, S.redo);
            else if (ev.ctrl && k === 'y') step(S.redo, S.undo);
            else if (ev.ctrl && k === 's') save();
            else if (k === '+' || k === '=') S.size = Math.min(5, S.size + 1);
            else if (k === '-') S.size = Math.max(0, S.size - 1);
            else return false;
            return true;
        },
        paint(ui, w, h) {
            const c = ui.c;
            // ferramentas
            TOOLS.forEach(([t, tip], i) => {
                const x = 5 + (i % 2) * 32;
                const y = 6 + Math.floor(i / 2) * 32;
                const on = S.tool === i;
                rrect(c, x, y, 30, 30, 3, on ? '#fff' : ui.over(`t${i}`) ? vgrad(c, y, y + 30, '#fff', '#e8e4d4') : null, on ? '#316ac5' : ui.over(`t${i}`) ? '#c8c5b4' : null);
                c.save();
                c.translate(x + 3, y + 3);
                glyph[t](c);
                c.restore();
                ui.hot(`t${i}`, x, y, 32, 32, { click: () => { S.tool = i; }, tip });
            });
            // espessuras
            rect(c, 7, 172, 58, 110, '#fff', '#a5a18c');
            widths.forEach((s, i) => {
                const y = 174 + i * 17.6;
                if (S.size === i) rect(c, 9, y, 54, 17, '#316ac5');
                rrect(c, 14, y + 8.5 - Math.min(s, 13) / 2, 44, Math.min(s, 13), 1, S.size === i ? '#fff' : '#000');
                ui.hot(`s${i}`, 9, y, 54, 18, { click: () => { S.size = i; } });
            });
            ui.button('un', 7, 290, 58, 24, 'Desfaz', () => step(S.undo, S.redo), { size: 11, disabled: !S.undo.length });
            ui.button('sv', 7, 318, 58, 24, 'Salvar', () => save(), { size: 11 });
            ui.button('pr', 7, 346, 58, 26, '', () => os.print(copy(), S.name), { icon: 'printer', tip: 'Imprimir' });
            // folha
            const pw = w - 76;
            const ph = h - 76;
            rect(c, 72, 4, pw, ph, '#8d8d88', '#6d6d66');
            const vw = Math.min(CW, pw - 8);
            const vh = Math.min(CH, ph - 8);
            rect(c, 79, 11, vw, vh, 'rgba(0,0,0,.3)');
            c.drawImage(art, 0, 0, vw, vh, 76, 8, vw, vh);
            if (S.ghost) c.drawImage(prev, 0, 0, vw, vh, 76, 8, vw, vh);
            const t = TOOLS[S.tool][0];
            ui.hot('art', 76, 8, vw, vh, { cursor: 'cross', anyButton: true, down: (e) => down(e, e.button), drag: move, up, menu: () => {} });
            if (t === 'eraser' && win.hotId === 'art' && S.pos) rect(c, 76 + S.pos[0] - 8, 8 + S.pos[1] - 8, 16, 16, null, '#000');
            // paleta
            const py = h - 66;
            rect(c, 6, py, 44, 38, '#fff', '#a5a18c');
            rect(c, 22, py + 14, 20, 18, S.bg, '#444');
            rect(c, 12, py + 6, 20, 18, S.fg, '#444');
            ui.hot('sw', 6, py, 44, 38, { click: () => { [S.fg, S.bg] = [S.bg, S.fg]; }, tip: 'Trocar as cores' });
            PAL.forEach((k, i) => {
                const x = 58 + (i % 14) * 24;
                const y = py + Math.floor(i / 14) * 20;
                rect(c, x, y, 22, 18, k, S.fg === k ? '#316ac5' : '#77776d');
                if (S.fg === k) rect(c, x + 1, y + 1, 20, 16, null, '#fff');
                ui.hot(`c${i}`, x, y, 24, 20, { click: () => { S.fg = k; }, menu: () => { S.bg = k; }, cursor: 'hand' });
            });
            text(c, 'botão direito: cor de fundo', 404, py + 6, { size: 11, color: '#777', max: w - 410 });
            ui.status(0, h - 22, w, 22, [[TOOLS[S.tool][1], 180], [`${CW} × ${CH}`, 0]]);
        }
    });
    function copy() {
        const [cv, c] = makeCanvas(CW, CH);
        c.drawImage(art, 0, 0);
        return cv;
    }
    function invert() {
        const im = a.getImageData(0, 0, CW, CH);
        for (let i = 0; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) im.data[i + k] = 255 - im.data[i + k];
        a.putImageData(im, 0, 0);
    }
    function flip() {
        const t = copy();
        a.save();
        a.scale(-1, 1);
        a.drawImage(t, -CW, 0);
        a.restore();
    }
    function xerox() {
        const im = a.getImageData(0, 0, CW, CH);
        const d = im.data;
        for (let i = 0; i < d.length; i += 4) {
            const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 + (Math.random() - 0.5) * 90;
            d[i] = d[i + 1] = d[i + 2] = l > 128 ? 246 : 26;
        }
        a.putImageData(im, 0, 0);
    }
    return win;
}

/**
 * Balde: preenchimento por varredura horizontal com pilha própria. A tolerância cobre a
 * borda suavizada dos traços, para não sobrar um contorno claro.
 */
function flood(c, x, y, hex) {
    const im = c.getImageData(0, 0, CW, CH);
    const d = new Uint32Array(im.data.buffer);
    const px = im.data;
    const n = parseInt(hex.slice(1), 16);
    const to = (255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16);
    const o = (y * CW + x) * 4;
    const [r0, g0, b0] = [px[o], px[o + 1], px[o + 2]];
    if (Math.abs(r0 - (n >> 16)) + Math.abs(g0 - ((n >> 8) & 255)) + Math.abs(b0 - (n & 255)) < 6) return;
    const seen = new Uint8Array(CW * CH);
    const ok = (i) => !seen[i] && Math.abs(px[i * 4] - r0) + Math.abs(px[i * 4 + 1] - g0) + Math.abs(px[i * 4 + 2] - b0) < 110;
    const st = [x, y];
    while (st.length) {
        const cy = st.pop();
        let cx = st.pop();
        let i = cy * CW + cx;
        if (!ok(i)) continue;
        while (cx > 0 && ok(i - 1)) {
            cx--;
            i--;
        }
        let u = false;
        let dn = false;
        for (; cx < CW && ok(i); cx++, i++) {
            seen[i] = 1;
            const a = cy > 0 && ok(i - CW);
            const b = cy < CH - 1 && ok(i + CW);
            if (a && !u) st.push(cx, cy - 1);
            if (b && !dn) st.push(cx, cy + 1);
            u = a;
            dn = b;
        }
    }
    for (let i = 0; i < seen.length; i++) if (seen[i]) d[i] = to;
    c.putImageData(im, 0, 0);
}
