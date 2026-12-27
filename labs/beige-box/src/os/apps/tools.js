/** Ferramentas do sistema: editor, visualizador, painel, prompt, desfragmentador e companhia. */
import { blob, clamp, hgrad, line, makeCanvas, measure, mmss, MONO, pad2, para, path, rect, rgrad, rrect, SERIF, text, TITLE, vgrad } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { drawProgress, insertText, newText } from '../ui.js?v=1';
import { node, Fs } from '../fs.js?v=1';
import { WALLS } from '../art.js?v=1';
import { makeSaver, SAVERS } from '../boot.js?v=1';
import { DosShell } from '../dos.js?v=2';
import { BARS } from './browser.js?v=1';

/* ==================== Bloco de notas / editor ==================== */

/** Folha A4 a 96 dpi com o texto quebrado; título centralizado nos documentos formatados. */
function printText(os, body, name, rich) {
    const [cv, c] = makeCanvas(794, 1123);
    rect(c, 0, 0, 794, 1123, '#fff');
    let y = 76;
    const o = rich ? { size: 18, fam: SERIF } : { size: 16, fam: MONO };
    body.split('\n').forEach((l, i) => {
        if (y > 1050) return;
        const head = rich && l && l === l.toUpperCase() && l.length < 60;
        if (rich && i === 0) {
            text(c, l, 397, y, { size: 26, bold: true, fam: SERIF, align: 'center' });
            y += 46;
        } else y = para(c, l || ' ', 80, y, 634, { ...o, bold: head });
    });
    // cartucho no fim: faixas claras no rodapé
    c.globalAlpha = 0.35;
    for (let i = 0; i < 5; i++) rect(c, 0, 640 + i * 97, 794, 3, '#fff');
    c.globalAlpha = 1;
    if (!rich) text(c, name, 397, 1080, { size: 12, align: 'center', color: '#555' });
    os.print(cv, name);
}

export function openNotepad(os, args = {}) {
    if (args.printer) return openPrinter(os);
    let n = args.node || null;
    if (n) {
        const w = os.wm.wins.find((k) => k.file === n);
        if (w) {
            os.wm.focusWin(w);
            return w;
        }
    }
    const st = newText(n?.body || '');
    st.caret = st.anchor = 0;
    let saved = st.v;
    const rich = !!n?.rich;
    const app = rich ? 'Redator' : 'Bloco de notas';
    const name = () => n?.name || 'Sem título';
    const title = () => win.setTitle(`${st.v !== saved ? '*' : ''}${name()} - ${app}`);
    const save = (then) => {
        if (!n) return void saveAs(then);
        n.body = saved = st.v;
        n.size = Math.max(1, Math.round(st.v.length / 1024));
        os.disk(0.8);
        title();
        then?.();
    };
    const saveAs = (then) => os.prompt({
        title: 'Salvar como', icon: 'notepad', label: 'Nome (vai para Meus documentos):', value: n?.name || 'documento.txt', ok: 'Salvar', owner: win,
        cb: (v) => {
            n = os.fs.add(os.fs.docs, node(/\.\w+$/.test(v) ? v : `${v}.txt`, 'txt', { body: st.v }));
            win.file = n;
            os.fsChanged();
            save(then);
        }
    });
    const guard = (go) => {
        if (st.v === saved) return void go();
        os.alert({ title: app, text: `O texto de "${name()}" foi alterado.\nDeseja salvar?`, icon: 'warn', buttons: ['Sim', 'Não', 'Cancelar'], owner: win, cb: (i) => (i === 0 ? save(go) : i === 1 && go()) });
    };
    const load = (k) => {
        n = k;
        win.file = k;
        Object.assign(st, newText(k?.body || ''), { caret: 0, anchor: 0, scroll: 0, undo: null });
        saved = st.v;
        title();
        win.dirty = true;
    };
    const sel = () => [Math.min(st.caret, st.anchor), Math.max(st.caret, st.anchor)];
    const win = os.wm.open({
        title: `${name()} - ${app}`, icon: rich ? 'rich' : 'notepad', resizable: true, file: n, bg: rich ? undefined : '#fff', w: rich ? 640 : 520, h: rich ? 560 : 400, minW: 300, minH: 200,
        menu: () => [
            { label: 'Arquivo', items: [
                { label: 'Novo', action: () => guard(() => load(null)) },
                { label: 'Abrir…', icon: 'folder', action: () => guard(() => os.pick({ title: 'Abrir', files: [...os.fs.docs.children, ...(os.fs.a?.children || [])].filter((k) => k.type === 'txt'), owner: win, cb: load })) },
                { label: 'Salvar', key: 'Ctrl+S', action: () => save() }, { label: 'Salvar como…', action: () => saveAs() }, { sep: true },
                { label: 'Imprimir', key: 'Ctrl+P', icon: 'printer', action: () => printText(os, st.v, name(), rich) }, { sep: true }, { label: 'Sair', action: () => win.close() }
            ] },
            { label: 'Editar', items: [
                { label: 'Copiar', key: 'Ctrl+C', action: () => { const [a, b] = sel(); if (b > a) os.clipboard = st.v.slice(a, b); } },
                { label: 'Colar', key: 'Ctrl+V', disabled: !os.clipboard, action: () => { insertText(st, os.clipboard); title(); } },
                { label: 'Selecionar tudo', key: 'Ctrl+A', action: () => { st.anchor = 0; st.caret = st.v.length; win.dirty = true; } }, { sep: true },
                { label: 'Hora e data', key: 'F5', action: stamp }
            ] },
            { label: 'Ajuda', items: [{ label: 'Contar palavras', action: () => { const k = st.v.split(/\s+/).filter(Boolean).length; os.alert({ title: app, text: `${k} palavras, ${st.v.length} caracteres.\n${k < 200 ? 'A professora pediu "no mínimo uma página". Aumente a fonte.' : 'Já dá pra entregar.'}`, icon: 'info', owner: win }); } }] }
        ],
        canClose() {
            if (st.v === saved) return true;
            guard(() => {
                saved = st.v;
                win.close();
            });
            return false;
        },
        key(ev) {
            const k = ev.key.toLowerCase();
            if (ev.ctrl && k === 's') save();
            else if (ev.ctrl && k === 'p') printText(os, st.v, name(), rich);
            else if (k === 'f5') stamp();
            else return false;
            return true;
        },
        paint(ui, w, h) {
            const c = ui.c;
            let top = 0;
            if (rich) {
                top = 34;
                rect(c, 0, 0, w, top, vgrad(c, 0, top, '#f8f7f1', '#e6e2d2'));
                ui.tool('sv', 6, 4, 26, 26, 'floppy', '', () => save(), { tip: 'Salvar' });
                ui.tool('pr', 34, 4, 26, 26, 'printer', '', () => printText(os, st.v, name(), rich), { tip: 'Imprimir' });
                line(c, 65, 6, 65, 28, '#c8c4b0');
                rect(c, 72, 6, 150, 22, '#fff', '#7f9db9');
                text(c, 'Serifa (a da escola)', 78, 17, { mid: true, max: 138 });
                rect(c, 228, 6, 40, 22, '#fff', '#7f9db9');
                text(c, '12', 234, 17, { mid: true });
                text(c, 'N', 284, 17, { mid: true, bold: true, fam: SERIF, size: 15 });
                text(c, 'I', 306, 17, { mid: true, italic: true, fam: SERIF, size: 15 });
                text(c, 'S', 324, 17, { mid: true, under: true, fam: SERIF, size: 15 });
                rect(c, 0, top, w, h - top, '#9a9a95');
                rect(c, 14, top + 10, w - 24, h, 'rgba(0,0,0,.3)');
                ui.area('t', 10, top + 6, w - 20, h - top - 6 - 22, st, { size: 15, fam: SERIF, pad: 34, lh: 21, change: title });
                ui.status(0, h - 22, w, 22, [['Página 1 de 1', 130], ['Português (Brasil)', 160], ['Corretor: não instalado', 0]]);
            } else ui.area('t', 0, 0, w, h, st, { size: 13, fam: MONO, bare: true, change: title });
        }
    });
    function stamp() {
        const d = os.now();
        insertText(st, `${pad2(d.getHours())}:${pad2(d.getMinutes())} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`);
        title();
        win.dirty = true;
    }
    win.focus = 't';
    return win;
}

function openPrinter(os) {
    return os.single('printer', () => {
        const INK = [['Preto', 0.11, '#222'], ['Ciano', 0.04, '#1a9ad8'], ['Magenta', 0.62, '#d8287a'], ['Amarelo', 0.88, '#f0c81a']];
        const win = os.wm.open({
            title: 'Jato de Tinta 640C', icon: 'printer', fixed: true, cw: 380, ch: 250, center: true,
            paint(ui, w, h) {
                const c = ui.c;
                icon(c, 'printer', 16, 14, 48);
                text(c, 'Jato de Tinta 640C', 78, 18, { size: 15, bold: true });
                text(c, 'Pronta. Puxa duas folhas por vez, mas pronta.', 78, 40, { color: '#555' });
                ui.group(14, 74, w - 28, 116, 'Níveis de tinta');
                INK.forEach(([n, v, col], i) => {
                    const y = 96 + i * 22;
                    text(c, n, 28, y + 7, { mid: true });
                    rrect(c, 96, y, 220, 14, 2, '#fff', '#a5a18c');
                    rect(c, 97, y + 1, 218 * v, 12, vgrad(c, y, y + 14, col, col));
                    rect(c, 97, y + 1, 218 * v, 5, 'rgba(255,255,255,.35)');
                    text(c, `${Math.round(v * 100)}%`, w - 26, y + 7, { mid: true, align: 'right', bold: v < 0.15, color: v < 0.15 ? '#c01a0a' : '#000' });
                });
                ui.button('t', 14, h - 40, 170, 26, 'Página de teste', test, { icon: 'printer', def: true });
                ui.button('c', w - 104, h - 40, 90, 26, 'Fechar', () => win.close());
            }
        });
        const test = () => {
            const [cv, c] = makeCanvas(794, 1123);
            rect(c, 0, 0, 794, 1123, '#fff');
            text(c, 'Página de teste', 80, 80, { size: 40, bold: true });
            para(c, 'Se você consegue ler isto, a impressora funcionou e o cartucho acabou de perder mais 3% só por causa desta página.', 80, 150, 620, { size: 20 });
            ['#1a9ad8', '#d8287a', '#f0c81a', '#222', '#2fae3a', '#e0560c'].forEach((k, i) => rect(c, 80 + i * 106, 300, 96, 220, vgrad(c, 300, 520, k, '#fff')));
            for (let i = 0; i < 40; i++) line(c, 80, 580 + i * i * 0.18, 714, 580 + i * i * 0.18, '#222');
            os.print(cv, 'Página de teste');
        };
        return win;
    });
}

/* ==================== Visualizador de fotos ==================== */

export function openViewer(os, args = {}) {
    const list = () => {
        const l = os.fs.photos.children.filter((n) => n.img);
        return args.node?.img && args.node.parent !== os.fs.trash && !l.includes(args.node) ? [args.node, ...l] : l;
    };
    const S = { i: Math.max(0, list().indexOf(args.node)), zoom: 1, rot: 0, ox: 0, oy: 0, slides: !!args.slides, t: 0, cache: new Map() };
    const bmp = (n) => {
        if (!S.cache.has(n)) S.cache.set(n, n.img());
        return S.cache.get(n);
    };
    const go = (d) => {
        const n = list().length;
        if (!n) return;
        S.i = (S.i + d + n) % n;
        Object.assign(S, { zoom: 1, rot: 0, ox: 0, oy: 0, t: 0 });
        os.disk(0.4);
        win.dirty = true;
    };
    const cur = () => list()[S.i];
    const flat = () => {
        const im = bmp(cur());
        const q = S.rot % 2;
        const [cv, c] = makeCanvas(q ? im.height : im.width, q ? im.width : im.height);
        c.translate(cv.width / 2, cv.height / 2);
        c.rotate((S.rot * Math.PI) / 2);
        c.drawImage(im, -im.width / 2, -im.height / 2);
        return cv;
    };
    const page = () => {
        const im = flat();
        const [cv, c] = makeCanvas(794, 1123);
        rect(c, 0, 0, 794, 1123, '#fff');
        const k = Math.min(634 / im.width, 900 / im.height);
        c.drawImage(im, 397 - (im.width * k) / 2, 90, im.width * k, im.height * k);
        text(c, cur().name, 397, 104 + im.height * k, { size: 16, align: 'center', color: '#444' });
        return cv;
    };
    const win = os.wm.open({
        title: 'Visualizador de fotos', icon: 'viewer', resizable: true, w: 660, h: 540, minW: 420, minH: 320,
        tick(dt) {
            if (!S.slides) return;
            S.t += dt;
            if (S.t > 3.2) go(1);
            if (S.t < 0.5) win.dirty = true;
        },
        key(ev) {
            const k = ev.key;
            if (k === 'ArrowRight' || k === ' ') go(1);
            else if (k === 'ArrowLeft') go(-1);
            else if (k === '+' || k === '=') S.zoom = Math.min(5, S.zoom * 1.25);
            else if (k === '-') S.zoom = Math.max(0.4, S.zoom / 1.25);
            else if (k === 'Delete' && cur()) del();
            else return false;
            return true;
        },
        paint(ui, w, h) {
            const c = ui.c;
            const vh = h - 48;
            const l = list();
            if (S.i >= l.length) S.i = Math.max(0, l.length - 1);
            const n = l[S.i];
            win.setTitle(n ? `${n.name} - Visualizador de fotos` : 'Visualizador de fotos');
            rect(c, 0, 0, w, vh, S.slides ? '#000' : '#eef2fb');
            if (n) {
                const im = bmp(n);
                ui.push(0, 0, w, vh);
                const q = S.rot % 2;
                const k = Math.min((w - 28) / (q ? im.height : im.width), (vh - 28) / (q ? im.width : im.height), 1.6) * S.zoom;
                c.save();
                c.translate(w / 2 + S.ox, vh / 2 + S.oy);
                c.rotate((S.rot * Math.PI) / 2);
                if (S.slides) c.globalAlpha = clamp(S.t / 0.45, 0.05, 1);
                rect(c, (-im.width * k) / 2 + 4, (-im.height * k) / 2 + 5, im.width * k, im.height * k, 'rgba(20,30,60,.25)');
                c.imageSmoothingQuality = 'high';
                c.drawImage(im, (-im.width * k) / 2, (-im.height * k) / 2, im.width * k, im.height * k);
                c.restore();
                ui.pop();
                ui.hot('im', 0, 0, w, vh, {
                    cursor: S.zoom > 1 ? 'move' : null,
                    down: () => { S.p = [S.ox, S.oy]; },
                    drag: (e) => { if (S.zoom > 1) [S.ox, S.oy] = [S.p[0] + e.dx, S.p[1] + e.dy]; },
                    dbl: () => { S.zoom = S.zoom > 1 ? 1 : 2; S.ox = S.oy = 0; },
                    wheel: (d) => { S.zoom = clamp(S.zoom * (d < 0 ? 1.15 : 0.87), 0.4, 5); },
                    menu: (e) => os.wm.popup(e.px, e.py, [{ label: 'Usar como papel de parede', icon: 'desktop', action: wall }, { label: 'Imprimir', icon: 'printer', action: () => os.print(page(), n.name) }, { label: 'Editar no Pintor', icon: 'paint', action: () => os.open('paint', { img: flat() }) }])
                });
            } else text(c, 'Nenhuma foto por aqui. Use a câmera digital em cima da mesa!', w / 2, vh / 2, { align: 'center', mid: true, color: '#667' });
            rect(c, 0, vh, w, 48, vgrad(c, vh, h, '#f8f7f1', '#dcd8c6'));
            rect(c, 0, vh, w, 1, '#c5c1ae');
            const B = [['prev', 'Anterior', () => go(-1), 'M15 5L7 12L15 19Z'], ['next', 'Próxima', () => go(1), 'M9 5L17 12L9 19Z'], ['play', S.slides ? 'Parar' : 'Apresentação', () => { S.slides = !S.slides; S.t = 0; }, S.slides ? 'M7 7H17V17H7Z' : 'M5 5H19V16H5ZM10 16V20H14V16M10 8L15 10.6L10 13.4Z'],
                ['zin', 'Ampliar', () => { S.zoom = Math.min(5, S.zoom * 1.3); }, 'M10.5 4.5a6 6 0 1 0 .01 0M15 15L20 20M7.5 10.5H13.5M10.5 7.5V13.5'], ['zout', 'Reduzir', () => { S.zoom = Math.max(0.4, S.zoom / 1.3); S.ox = S.oy = 0; }, 'M10.5 4.5a6 6 0 1 0 .01 0M15 15L20 20M7.5 10.5H13.5'], ['rot', 'Girar', () => { S.rot = (S.rot + 1) % 4; }, 'M18 8A7.4 7.4 0 1 0 19.4 13M18.6 3.6V8.6H13.6']];
            const tw = B.length * 38 + 16 + 4 * 38;
            let x = Math.max(8, (w - tw) / 2);
            for (const [id, tip, fn, d] of B) {
                if (ui.over(id) || ui.held(id)) rrect(c, x, vh + 7, 36, 34, 4, vgrad(c, vh, h, '#fff', '#dce8fb'), '#8aa8dc');
                c.save();
                c.translate(x + 6, vh + 12);
                const fill = id === 'prev' || id === 'next';
                path(c, d, fill ? '#2f66c4' : null, '#1f4a96', 2);
                c.restore();
                ui.hot(id, x, vh + 7, 38, 34, { click: fn, tip });
                x += 38;
            }
            line(c, x + 7, vh + 10, x + 7, h - 10, '#c5c1ae');
            x += 16;
            for (const [id, ic, tip, fn] of [['wl', 'desktop', 'Usar como papel de parede', wall], ['pt', 'printer', 'Imprimir', () => os.print(page(), cur().name)], ['ed', 'paint', 'Editar no Pintor', () => os.open('paint', { img: flat() })], ['dl', 'trash', 'Excluir', del]]) {
                ui.tool(id, x, vh + 7, 36, 34, ic, '', fn, { tip, disabled: !n, iconSize: 24 });
                x += 38;
            }
        }
    });
    function wall() {
        os.setWall(flat());
        os.balloon({ title: 'Papel de parede alterado', text: `"${cur().name}" agora enfeita a área de trabalho.`, icon: 'desktop', sound: 'none' });
    }
    function del() {
        const n = cur();
        os.alert({ title: 'Confirmar exclusão', text: `Enviar "${n.name}" para a Lixeira?`, icon: 'question', buttons: ['Sim', 'Não'], owner: win, cb: (i) => i || os.deleteNode(n, win) });
    }
    return win;
}

/* ==================== Painel de controle ==================== */

export function openPanel(os, args = {}) {
    const w0 = os.wm.wins.find((k) => k.single === 'panel');
    if (w0 && args.tab != null) w0.tab = args.tab;
    return os.single('panel', () => {
        const [pv, pc] = makeCanvas(176, 132);
        let sv = null;
        let svKind = '';
        const st = newText(os.saverText);
        st.maxLen = 24;
        const wl = {};
        const monitor = (c, x, y) => {
            rrect(c, x - 12, y - 12, 200, 158, 9, vgrad(c, y - 12, y + 146, '#f3efe0', '#cfc8b2'), '#9b957f');
            rrect(c, x - 3, y - 3, 182, 138, 3, '#2a2822');
            path(c, `M${x + 58} ${y + 146}H${x + 118}L${x + 126} ${y + 160}H${x + 50}Z`, '#c9c2ac', '#9b957f');
            rrect(c, x + 34, y + 160, 108, 8, 3, vgrad(c, y + 160, y + 168, '#ece6d4', '#bdb69f'), '#9b957f');
            blob(c, x + 168, y + 141, 2.2, 2.2, '#3fd23a');
            c.drawImage(pv, x, y);
        };
        const win = os.wm.open({
            title: 'Painel de controle', icon: 'panel', fixed: true, tab: args.tab || 0, cw: 440, ch: 430, x: 240, y: 90,
            tick(dt) {
                if (win.tab !== 1 || win.minimized) return;
                if (svKind !== os.saver) {
                    svKind = os.saver;
                    sv = os.saver === 'nenhum' ? null : makeSaver(os.saver, 176, 132, { text: os.saverText });
                    rect(pc, 0, 0, 176, 132, '#000');
                }
                win.acc = (win.acc || 0) + dt;
                if (win.acc < 0.05) return;
                sv?.draw(pc, Math.min(0.1, win.acc));
                win.acc = 0;
                win.dirty = true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                const y = ui.tabs('t', 8, 8, w - 16, h - 54, ['Aparência', 'Proteção de tela', 'Sons', 'Programas'], win.tab, (i) => { win.tab = i; });
                [wallTab, saverTab, soundTab, progTab][win.tab](ui, c, y, w, h);
                ui.button('ok', w - 100, h - 36, 88, 25, 'OK', () => win.close(), { def: true });
            }
        });
        function wallTab(ui, c, y, w, h) {
            os.paintWallpaper(pc, 176, 132);
            rect(pc, 0, 126, 176, 6, '#245edb');
            rect(pc, 0, 126, 22, 6, '#3a9a2f');
            monitor(c, 132, y + 14);
            const opts = [...Object.keys(WALLS), ...os.fs.photos.children.filter((n) => n.img)];
            text(c, 'Papel de parede:', 24, y + 194);
            ui.scroller('wl', 24, y + 212, w - 48, h - y - 212 - 60, wl, (iw) => {
                opts.forEach((o, i) => {
                    const id = typeof o === 'string';
                    const on = id ? os.wall === o : win.pic === o;
                    if (on) rect(c, 0, i * 22, iw, 22, '#316ac5');
                    icon(c, 'img', 5, i * 22 + 3, 16);
                    text(c, id ? WALLS[o] : o.name, 26, i * 22 + 11, { mid: true, color: on ? '#fff' : '#000', max: iw - 30 });
                    ui.hot(`w${i}`, 0, i * 22, iw, 22, { down: () => { win.pic = id ? null : o; os.setWall(id ? o : o.img()); } });
                });
                return opts.length * 22;
            });
        }
        function saverTab(ui, c, y, w) {
            if (!sv) rect(pc, 0, 0, 176, 132, '#000');
            monitor(c, 132, y + 14);
            ui.group(20, y + 194, w - 40, 128, 'Proteção de tela', '#fcfcfe');
            const keys = Object.keys(SAVERS);
            ui.combo('sv', 34, y + 214, 210, 24, SAVERS[os.saver], keys.map((k) => SAVERS[k]), (i) => { os.saver = keys[i]; });
            ui.button('vz', 254, y + 214, 90, 24, 'Visualizar', () => os.startSaver(), { disabled: os.saver === 'nenhum' });
            text(c, 'Texto 3D:', 34, y + 259, { mid: true });
            ui.field('tx', 96, y + 247, 248, 24, st, { change: () => { os.saverText = st.v || ' '; svKind = ''; } });
            text(c, `Aguardar: ${os.saverWait < 60 ? `${os.saverWait} s` : `${Math.round(os.saverWait / 6) / 10} min`}`.replace('.', ','), 34, y + 293, { mid: true });
            ui.slider('wt', 160, y + 283, 184, (os.saverWait - 30) / 270, (v) => { os.saverWait = Math.round((30 + v * 270) / 10) * 10; });
        }
        function soundTab(ui, c, y, w) {
            icon(c, os.muted ? 'mute' : 'volume', 30, y + 14, 48);
            text(c, 'Volume do computador', 96, y + 14, { bold: true });
            ui.slider('vo', 96, y + 36, 260, os.volume, (v) => os.setVolume(v), { up: () => os.sound('ding') });
            text(c, `${Math.round(os.volume * 100)}%`, 372, y + 46, { mid: true });
            ui.check('mu', 96, y + 72, os.muted, 'Sem áudio (a mãe está dormindo)', (v) => os.setVolume(os.volume, v));
            ui.group(20, y + 108, w - 40, 176, 'Ouvir os sons do sistema', '#fcfcfe');
            [['Iniciar o Nexus', 'startup'], ['Desligar', 'shutdown'], ['Erro crítico', 'error'], ['Notificação', 'notify'], ['Mensagem nova', 'msgIn'], ['Chamar atenção', 'nudge'], ['Você tem e-mail', 'mailIn'], ['Oh-oh!', 'uhoh'], ['Lixeira', 'trash']].forEach(([n, s], i) => ui.button(`s${i}`, 34 + (i % 3) * 125, y + 130 + Math.floor(i / 3) * 46, 119, 30, n, () => os.sound(s), { size: 11 }));
        }
        function progTab(ui, c, y, w) {
            text(c, 'Programas instalados', 22, y + 2, { bold: true });
            const nb = os.flags.bars || 0;
            const L = [...BARS.slice(0, nb).map((b, i) => [b[0], 'smileybar', i === nb - 1 ? 'instalou sozinha' : `em uso por ${BARS[nb - 1][0]}`, i]), ['Labirinto Zero', 'maze', '641 MB', os.flags.maze ? 'maze' : null], ['Lhamp 2.91', 'lhamp', '3 MB'], ['Baixamais 2.1', 'baixa', '2 MB e a sua paz'], ['Papo Messenger', 'papo', '6 MB']].filter((r) => r[3] !== null);
            rect(c, 20, y + 22, w - 40, L.length * 36 + 2, '#fff', '#c8c4b0');
            L.forEach(([n, ic, sub, k], i) => {
                const ry = y + 23 + i * 36;
                if (i % 2) rect(c, 21, ry, w - 42, 36, '#f6f5ee');
                icon(c, ic, 28, ry + 6, 24);
                text(c, n, 60, ry + 11, { mid: true, bold: true, max: 220 });
                text(c, sub, 60, ry + 25, { mid: true, size: 11, color: '#777' });
                if (k != null) ui.button(`rm${i}`, w - 118, ry + 6, 88, 24, 'Remover', () => (k === 'maze' ? rmMaze() : rmBar(n)), { disabled: k !== 'maze' && k !== nb - 1 });
            });
            const by = y + 32 + L.length * 36;
            ui.check('np', 24, by, !!os.flags.noPop, 'Bloquear janelas pop-up no Órbita', (v) => { os.flags.noPop = v; });
        }
        function rmBar(n) {
            os.alert({ title: 'Desinstalar', text: `Tem certeza de que NÃO deseja deixar de não remover "${n}"?`, icon: 'question', buttons: ['Não', 'Sim', 'Talvez'], owner: win, cb: (i) => {
                if (i === 1) {
                    os.flags.bars--;
                    os.disk(1);
                    os.fsChanged();
                } else os.alert({ title: n, text: 'Que bom que você ficou! (Dica: leia a pergunta de novo.)', icon: 'smileybar', owner: win });
            } });
        }
        function rmMaze() {
            os.flags.maze = false;
            os.wm.icons = os.wm.icons.filter((i) => i.label !== 'Labirinto Zero');
            os.disk(1);
            os.fsChanged();
        }
        return win;
    });
}

/* ==================== Prompt ==================== */

export function openCmd(os, args = {}) {
    const W = 668;
    const H = 412;
    const sh = new DosShell(os, { rows: 25, onExit: () => win.close(), intro: ['Nexus XP [versão 5.1.2004]', '(C) Copyright 1985-2004 Nexus Corp.', ''] });
    const win = os.wm.open({
        title: 'Prompt de comando', icon: 'prompt', bg: '#000', wantsText: true, cw: W, ch: H, x: 160, y: 110,
        tick: (dt) => { if (sh.tick(dt)) win.dirty = true; },
        key: (ev) => sh.key(ev),
        paint(ui, w, h) {
            sh.paint(ui.c, 0, 0, w, h);
            ui.hot('sh', 0, 0, w, h, { down: (e) => sh.down(e.x, e.y, w, h) });
        }
    });
    if (args.run) sh.exec(args.run);
    return win;
}

/* ==================== Desfragmentador ==================== */

const DC = { free: '#fff', sys: '#3fae3a', ok: '#2f66d8', bad: '#e0402a', rd: '#ffd21a', wr: '#b03ae0' };
let mapa = null; // o disco continua arrumado depois de fechar a janela

/**
 * Cada bloco vale ~80 MB. O algoritmo compacta: acha a primeira posição livre ou fora de
 * ordem e traz para lá o próximo pedaço fragmentado, exatamente como dava gosto de assistir.
 */
export function openDefrag(os) {
    return os.single('defrag', () => {
        const COLS = 46;
        const ROWS = 21;
        const N = COLS * ROWS;
        const build = () => {
            const m = new Array(N).fill('free');
            for (let i = 0; i < N; i++) {
                const u = i / N;
                if (u < 0.07 || (i > 420 && i < 436)) m[i] = 'sys';
                else if (u < 0.55 ? Math.random() < 0.9 : Math.random() < 0.26) m[i] = Math.random() < 0.45 + u * 0.3 ? 'bad' : 'ok';
            }
            return m;
        };
        mapa ||= build();
        const S = { p: 0, hot: null, msg: 'Clique em Analisar ou vá direto ao ponto.', done: 0 };
        const frag = () => {
            const used = mapa.filter((k) => k !== 'free' && k !== 'sys').length;
            return Math.round((mapa.filter((k) => k === 'bad').length / used) * 100);
        };
        const win = os.wm.open({
            title: 'Desfragmentador de disco', icon: 'defrag', fixed: true, cw: 660, ch: 444, x: 150, y: 70, running: false,
            tick(dt) {
                if (!win.running) return;
                S.acc = (S.acc || 0) + dt * 26;
                os.disk(0.9);
                while (S.acc > 1 && win.running) {
                    S.acc--;
                    step();
                }
                win.dirty = true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 12, 12, w - 24, 44, '#fff', '#a5a18c');
                icon(c, 'hd', 20, 18, 32);
                text(c, 'Disco local (C:)', 62, 18, { bold: true });
                text(c, '74,5 GB no total   ·   livre: 31% e diminuindo', 62, 35, { size: 11, color: '#555' });
                text(c, `Fragmentado: ${frag()}%`, w - 24, 34, { mid: true, align: 'right', bold: true, color: frag() > 10 ? '#b8200c' : '#1d7a1d' });
                rect(c, 12, 64, w - 24, ROWS * 13 + 8, '#d9d6c8', '#a5a18c');
                const x0 = 12 + (w - 24 - COLS * 13.6) / 2;
                for (let i = 0; i < N; i++) {
                    const x = x0 + (i % COLS) * 13.6;
                    const y = 68 + ((i / COLS) | 0) * 13;
                    const k = S.hot?.[0] === i ? 'rd' : S.hot?.[1] === i ? 'wr' : mapa[i];
                    c.fillStyle = DC[k];
                    c.fillRect(x + 1, y + 1, 11.6, 11);
                    if (k !== 'free') {
                        c.fillStyle = 'rgba(255,255,255,.35)';
                        c.fillRect(x + 1, y + 1, 11.6, 3);
                        c.fillStyle = 'rgba(0,0,0,.16)';
                        c.fillRect(x + 1, y + 10, 11.6, 2);
                    }
                }
                const ly = 64 + ROWS * 13 + 18;
                let x = 14;
                for (const [k, n] of [['bad', 'Fragmentado'], ['ok', 'Contíguo'], ['sys', 'Não pode mover'], ['free', 'Livre'], ['rd', 'Lendo'], ['wr', 'Gravando']]) {
                    rect(c, x, ly, 12, 12, DC[k], '#777');
                    x += 18 + text(c, n, x + 17, ly - 1, { size: 11 }) + 14;
                }
                drawProgress(c, 14, h - 62, w - 28, 16, win.running || S.done ? S.done : 0);
                text(c, S.msg, 14, h - 23, { mid: true, max: w - 330, size: 11, color: '#333' });
                ui.button('an', w - 306, h - 36, 92, 25, 'Analisar', () => { os.disk(1); S.msg = `Este volume ${frag() > 10 ? 'precisa ser desfragmentado. E como precisa.' : 'está um brinco.'}`; }, { disabled: win.running });
                ui.button('go', w - 208, h - 36, 110, 25, win.running ? 'Pausar' : 'Desfragmentar', () => { win.running = !win.running; if (win.running) S.msg = 'Organizando a bagunça…'; }, { def: true });
                ui.button('cl', w - 92, h - 36, 80, 25, 'Fechar', () => win.close());
            }
        });
        function step() {
            while (S.p < N && (mapa[S.p] === 'ok' || mapa[S.p] === 'sys')) S.p++;
            S.done = Math.min(1, S.p / (N * 0.62));
            let q = S.p + 1;
            while (q < N && mapa[q] !== 'bad' && !(mapa[q] === 'ok' && mapa[S.p] === 'free')) q++;
            if (S.p >= N || (q >= N && mapa[S.p] !== 'bad')) {
                win.running = false;
                S.hot = null;
                S.done = 1;
                S.p = 0;
                S.msg = 'Pronto! O PC está 0,3% mais rápido.';
                os.sound('ding');
                os.balloon({ title: 'Desfragmentação concluída', text: 'O disco C: está em ordem. Parabéns por ter assistido até o fim.', icon: 'defrag', sound: 'none' });
                return;
            }
            S.hot = [q < N ? q : S.p, S.p];
            const files = ['jogo_do_beto.bak', 'trabalho_final_AGORA_VAI.rtf', 'chuva_na_antena.mp3', 'foto 034.jpg', 'temp\\~lixo2.tmp', 'cache do Órbita', 'historico do Papo', 'praia janeiro.jpg'];
            if (Math.random() < 0.07) S.msg = `Movendo ${files[(Math.random() * files.length) | 0]}`;
            if (mapa[S.p] === 'bad') mapa[S.p] = 'ok';
            else {
                mapa[S.p] = 'ok';
                if (q < N) mapa[q] = 'free';
            }
        }
        return win;
    });
}

/* ==================== Limpeza de disco ==================== */

export function openCleanup(os) {
    return os.single('cleanup', () => {
        const items = [
            { n: 'Arquivos temporários da internet', kb: 41200, on: true, d: 'Pedaços de sites que você nunca mais vai visitar.' },
            { n: 'Lixeira', kb: 0, on: true, trash: true, d: 'O que já está no lixo, só que agora de verdade.' },
            { n: 'Arquivos temporários', kb: 18700, on: true, temp: true, d: '~lixo1.tmp, ~lixo2.tmp e a família deles.' },
            { n: 'Relatórios de erro', kb: 9300, on: false, d: 'Um diário de tudo que deu errado desde janeiro.' },
            { n: 'Downloads que pararam em 99%', kb: 212000, on: false, d: 'Dói, mas já faz seis meses.' }
        ];
        const S = { sel: 0, run: 0, sc: {} };
        const kb = (i) => (i.trash ? os.fs.trash.children.reduce((a, n) => a + (n.size || 1), 0) : i.kb);
        const fmt = (v) => (v > 1024 ? `${Math.round(v / 1024)} MB` : `${v} KB`);
        const win = os.wm.open({
            title: 'Limpeza de disco (C:)', icon: 'broom', fixed: true, cw: 400, ch: 372, center: true,
            tick(dt) {
                if (!S.run) return;
                S.run += dt / 3.4;
                os.disk(0.9);
                win.dirty = true;
                if (S.run < 1) return;
                S.run = 0;
                const total = items.reduce((a, i) => a + (i.on ? kb(i) : 0), 0);
                for (const i of items) {
                    if (!i.on) continue;
                    if (i.trash) os.fs.trash.children.length = 0;
                    if (i.temp) os.fs.temp.children.length = 0;
                    i.kb = 0;
                }
                os.sound('trash');
                os.fsChanged();
                os.alert({ title: 'Limpeza de disco', text: `${fmt(total)} liberados.\nCabe mais meia música. Ou 60 disquetes, dependendo do ponto de vista.`, icon: 'broom', owner: win });
            },
            paint(ui, w, h) {
                const c = ui.c;
                icon(c, 'broom', 14, 12, 32);
                para(c, `Você pode liberar até ${fmt(items.reduce((a, i) => a + kb(i), 0))} de espaço no disco C:.`, 58, 20, w - 72);
                text(c, 'Arquivos a excluir:', 14, 58);
                ui.scroller('l', 14, 76, w - 28, items.length * 26 + 2, S.sc, (iw) => {
                    items.forEach((it, i) => {
                        const y = i * 26;
                        if (S.sel === i) rect(c, 0, y, iw, 26, '#dbe9ff');
                        ui.hot(`r${i}`, 0, y, iw, 26, { down: () => { S.sel = i; } });
                        ui.check(`c${i}`, 8, y + 7, it.on, it.n, (v) => { it.on = v; S.sel = i; });
                        text(c, fmt(kb(it)), iw - 10, y + 13, { mid: true, align: 'right', color: '#555' });
                    });
                    return items.length * 26;
                });
                text(c, `Espaço a liberar: ${fmt(items.reduce((a, i) => a + (i.on ? kb(i) : 0), 0))}`, 14, 218, { bold: true });
                ui.group(14, 242, w - 28, 72, 'Descrição');
                para(c, items[S.sel].d, 26, 264, w - 52);
                if (S.run) drawProgress(c, 14, h - 34, w - 220, 18, S.run);
                ui.button('ok', w - 190, h - 38, 84, 26, 'Limpar', () => { S.run = 0.001; }, { def: true, disabled: !!S.run });
                ui.button('no', w - 98, h - 38, 84, 26, 'Fechar', () => win.close());
            }
        });
        return win;
    });
}

/* ==================== Antivírus ==================== */

export function openAntivirus(os) {
    return os.single('av', () => {
        const S = { mode: '', k: 0, file: '', log: [], n: 0, found: 0 };
        const files = () => {
            const out = [];
            const go = (n) => (n.children ? n.children.forEach(go) : out.push(n));
            go(os.fs.c);
            if (os.fs.a) go(os.fs.a);
            return out;
        };
        const update = () => {
            if (!os.net.online) return void os.alert({ title: 'Escudo Antivírus', text: 'As vacinas vêm pela internet, e a internet não está.\nConecte-se primeiro.', icon: 'error', owner: win, buttons: ['Conectar', 'Agora não'], cb: (i) => i || os.open('connect') });
            S.mode = 'up';
            S.k = 0;
            S.job = os.net.get(118 * 1024, (k) => {
                S.k = k;
                win.dirty = true;
            }, (ok) => {
                S.mode = '';
                S.job = null;
                win.dirty = true;
                if (!ok) return void os.alert({ title: 'Escudo Antivírus', text: 'A atualização foi interrompida. Você está 41% protegido.', icon: 'warn', owner: win });
                os.flags.avOk = true;
                os.wm.bar.dirty = true;
                os.sound('win');
                os.balloon({ title: 'Escudo Antivírus atualizado', text: '71.302 vacinas novas. Agora só falta parar de abrir ".jpg.exe".', icon: 'shield', sound: 'none' });
            }, { boost: 5 });
        };
        const scan = () => {
            S.list = files();
            Object.assign(S, { mode: 'scan', k: 0, n: 0, found: 0, log: [] });
        };
        const win = os.wm.open({
            title: 'Escudo Antivírus 2004', icon: 'shield', fixed: true, cw: 520, ch: 356, center: true,
            onClose: () => S.job && os.net.cancel(S.job),
            tick(dt) {
                if (S.mode !== 'scan') return;
                S.k = Math.min(1, S.k + dt / 7);
                os.disk(0.8);
                win.dirty = true;
                const to = Math.floor(S.k * S.list.length);
                while (S.n < to) {
                    const n = S.list[S.n++];
                    S.file = Fs.path(n);
                    if (n.special !== 'virus') continue;
                    S.found++;
                    os.sound('uhoh');
                    if (os.flags.avOk) {
                        os.fs.remove(n);
                        S.log.push(`REMOVIDO: ${n.name}`);
                        os.fsChanged();
                    } else S.log.push(`SUSPEITO: ${n.name} (atualize as vacinas)`);
                }
                if (S.k >= 1) {
                    S.mode = '';
                    S.file = '';
                    if (!S.found) S.log.push('Nenhuma ameaça. Por enquanto.');
                    os.sound(S.found ? 'error' : 'ding');
                }
            },
            paint(ui, w, h) {
                const c = ui.c;
                const ok = os.flags.avOk;
                rect(c, 0, 0, w, 78, hgrad(c, 0, w, ok ? '#0b5a1a' : '#8a1208', ok ? '#3fae3a' : '#e0561a'));
                icon(c, ok ? 'shield' : 'shieldBad', 14, 14, 48);
                text(c, ok ? 'Seu computador está protegido' : 'Seu computador está em risco', 76, 17, { size: 19, bold: true, fam: TITLE, color: '#fff', shadow: true, max: w - 90 });
                text(c, ok ? 'Vacinas de hoje, 16/10/2004.' : 'Vacinas de 16/03/2004. Três presidentes de grêmio atrás.', 76, 47, { color: '#ffe9d0', max: w - 90 });
                ui.group(14, 90, w - 28, 176, S.mode === 'up' ? 'Atualizando vacinas' : S.mode === 'scan' ? 'Verificando' : 'Verificação');
                drawProgress(c, 28, 114, w - 56, 18, S.k);
                text(c, S.mode === 'up' ? `${Math.round(S.k * 118)} KB de 118 KB  ·  ${(os.net.rate / 1024).toFixed(1).replace('.', ',')} KB/s` : S.mode === 'scan' ? S.file : 'Pronto para verificar.', 28, 140, { size: 11, color: '#444', max: w - 56 });
                rect(c, 28, 160, w - 56, 94, '#fff', '#a5a18c');
                S.log.slice(-5).forEach((l, i) => text(c, l, 36, 166 + i * 17, { size: 11, color: /^S|^R/.test(l) ? '#b01a0a' : '#1d7a1d', bold: true, max: w - 72 }));
                if (!S.log.length) text(c, 'O registro aparece aqui.', 36, 166, { size: 11, color: '#999' });
                ui.check('rt', 18, 280, true, 'Proteção em tempo real (deixa tudo 30% mais lento)', () => os.alert({ title: 'Escudo Antivírus', text: 'Melhor não.', icon: 'warn', owner: win }));
                ui.button('up', 14, h - 38, 150, 27, 'Atualizar vacinas', update, { disabled: !!S.mode || ok, def: !ok, icon: 'net' });
                ui.button('sc', 172, h - 38, 150, 27, 'Verificar agora', scan, { disabled: !!S.mode, def: ok, icon: 'search' });
                ui.button('cl', w - 104, h - 38, 90, 27, 'Fechar', () => win.close());
            }
        });
        return win;
    });
}

/* ==================== Gerenciador de tarefas ==================== */

export function openTaskMgr(os) {
    return os.single('tm', () => {
        const S = { tab: 0, sel: null, cpu: new Array(76).fill(4), mem: new Array(76).fill(212), t: 0, sc: {}, sc2: {} };
        const base = [['nexplorer.exe', 21480], ['escudo.exe', 48112], ['papo.exe', 17020], ['spool_impressora.exe', 4310], ['servicos.exe', 9904], ['servicos.exe', 3120], ['servicos.exe', 18204], ['servicos.exe (de novo)', 4444], ['barrinha_legal.exe', 6666], ['Processo ocioso do sistema', 16], ['Processo ocioso do Rafa', 24]];
        const procs = () => [...os.wm.wins.filter((w) => !w.owner && w !== win).map((w) => [`${(w.single || w.icon || 'programa').toLowerCase()}.exe`, 5200 + w.id * 731 % 24000, w]), ...base];
        const load = () => clamp(4 + os.wm.wins.length * 2 + (os.player.playing ? 6 : 0) + os.net.jobs.length * 5 + (os.wm.wins.some((w) => w.running) ? 45 : 0) + Math.random() * 12, 1, 100);
        const win = os.wm.open({
            title: 'Gerenciador de tarefas', icon: 'task', resizable: true, w: 420, h: 440, minW: 360, minH: 360, x: 300, y: 80,
            tick(dt) {
                S.t += dt;
                if (S.t < 0.5) return;
                S.t = 0;
                S.cpu.push(load());
                S.cpu.shift();
                S.mem.push(196 + os.wm.wins.length * 14 + (os.flags.bars || 0) * 31 + Math.random() * 3);
                S.mem.shift();
                win.dirty = true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                const y = ui.tabs('t', 8, 8, w - 16, h - 40, ['Aplicativos', 'Processos', 'Desempenho'], S.tab, (i) => { S.tab = i; S.sel = null; });
                const bh = h - y - 80;
                if (S.tab === 0) {
                    const l = os.wm.wins.filter((k) => !k.owner && !k.noTask && k !== win);
                    ui.scroller('a', 20, y, w - 40, bh, S.sc, (iw) => {
                        l.forEach((k, i) => {
                            const on = S.sel === k;
                            if (on) rect(c, 0, i * 24, iw, 24, '#316ac5');
                            icon(c, k.icon || 'exe', 6, i * 24 + 4, 16);
                            text(c, k.title || '', 28, i * 24 + 12, { mid: true, max: iw - 120, color: on ? '#fff' : '#000' });
                            text(c, 'Em execução', iw - 8, i * 24 + 12, { mid: true, align: 'right', color: on ? '#fff' : '#555' });
                            ui.hot(`a${i}`, 0, i * 24, iw, 24, { down: () => { S.sel = k; }, dbl: () => os.wm.focusWin(k) });
                        });
                        if (!l.length) text(c, 'Nada aberto. Vá lá fora um pouco.', 12, 12, { color: '#777' });
                        return l.length * 24;
                    });
                    ui.button('end', w - 220, y + bh + 10, 104, 25, 'Finalizar', () => os.wm.close(S.sel, true), { disabled: !os.wm.wins.includes(S.sel) });
                    ui.button('sw', w - 110, y + bh + 10, 90, 25, 'Alternar', () => os.wm.focusWin(S.sel), { disabled: !os.wm.wins.includes(S.sel) });
                } else if (S.tab === 1) {
                    ui.scroller('p', 20, y, w - 40, bh, S.sc2, (iw) => {
                        procs().forEach(([n, m, k], i) => {
                            const on = S.sel === n;
                            if (on) rect(c, 0, i * 20, iw, 20, '#316ac5');
                            const color = on ? '#fff' : '#000';
                            text(c, n, 8, i * 20 + 10, { mid: true, color, max: iw - 170 });
                            text(c, n.startsWith('Processo ocioso do s') ? String(100 - Math.round(S.cpu[75])) : '00', iw - 104, i * 20 + 10, { mid: true, color, align: 'right' });
                            text(c, `${m.toLocaleString('pt-BR')} K`, iw - 8, i * 20 + 10, { mid: true, color, align: 'right' });
                            ui.hot(`p${i}`, 0, i * 20, iw, 20, { down: () => { S.sel = n; S.win = k; } });
                        });
                        return procs().length * 20;
                    });
                    ui.button('kill', w - 184, y + bh + 10, 164, 25, 'Finalizar processo', () => {
                        if (S.win) os.wm.close(S.win, true);
                        else if (/servicos|ocioso do sis|nexpl/.test(S.sel)) os.alert({ title: 'Aviso', text: `Finalizar "${S.sel}" pode deixar o sistema instável.\nMais instável.`, icon: 'warn', owner: win, buttons: ['Finalizar', 'Cancelar'], cb: (i) => i || os.bsod('PROCESSO_IMPORTANTE_FINALIZADO') });
                        else os.alert({ title: 'Gerenciador', text: S.sel?.includes('Rafa') ? 'Não é possível finalizar o Rafa. Ele está ocioso, mas é gente boa.' : `"${S.sel}" foi finalizado e abriu de novo sozinho.`, icon: 'info', owner: win });
                        S.sel = null;
                    }, { disabled: !S.sel });
                } else {
                    const g = (gy, lb, data, max, col, val) => {
                        const gh = (bh - 20) / 2;
                        text(c, lb, 22, gy);
                        rect(c, 20, gy + 17, 62, gh - 22, '#000', '#777');
                        const k = data[75] / max;
                        for (let q = 0; q < 14; q++) rect(c, 32, gy + 17 + gh - 30 - q * ((gh - 34) / 14), 38, 4, q / 14 < k ? col : '#0c3a10');
                        const x0 = 92;
                        const gw = w - 40 - 72;
                        rect(c, x0, gy + 17, gw, gh - 22, '#000', '#777');
                        for (let q = 1; q < 12; q++) line(c, x0 + (gw * q) / 12, gy + 18, x0 + (gw * q) / 12, gy + gh - 6, '#0a4a18');
                        for (let q = 1; q < 5; q++) line(c, x0 + 1, gy + 17 + ((gh - 22) * q) / 5, x0 + gw - 1, gy + 17 + ((gh - 22) * q) / 5, '#0a4a18');
                        c.beginPath();
                        data.forEach((v, i) => c.lineTo(x0 + 1 + (i * (gw - 2)) / 75, gy + 17 + (gh - 24) * (1 - v / max)));
                        c.strokeStyle = col;
                        c.lineWidth = 1.5;
                        c.stroke();
                        text(c, val, w - 20, gy, { align: 'right', bold: true });
                    };
                    g(y, 'Uso da CPU', S.cpu, 100, '#2cf03a', `${Math.round(S.cpu[75])}%`);
                    g(y + (bh + 4) / 2, 'Memória em uso', S.mem, 512, '#ffd21a', `${Math.round(S.mem[75])} MB de 512`);
                    text(c, 'CPU: Átomo XP 2000+   ·   Ligado há', 22, y + bh + 14, { size: 11, color: '#555' });
                    text(c, mmss(os.time), 22 + measure(c, 'CPU: Átomo XP 2000+   ·   Ligado há ', { size: 11 }), y + bh + 14, { size: 11, color: '#555' });
                }
                ui.status(0, h - 22, w, 22, [[`Processos: ${procs().length + 1}`, 130], [`Uso de CPU: ${Math.round(S.cpu[75])}%`, 0]]);
            }
        });
        return win;
    });
}

/* ==================== Relógio e volume ==================== */

export function openClock(os) {
    return os.single('clock', () => {
        const S = { m: 0, s: -1 };
        const M = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        const EV = { '2004-9-16': 'Hoje! Pulso único a partir das 14h. Uhu.', '2004-9-18': 'Entregar o trabalho de História!!!', '2004-9-31': 'Segundo turno. A escola vira zona eleitoral.', '2004-10-2': 'Finados. Sem aula.', '2004-11-25': 'Natal. Pedir: webcam.', '2004-9-12': 'Dia das Crianças. Rafa: "não sou mais criança". Ganhou carrinho.', '2004-10-14': 'Festa da Carol (a Ju vai!!!)' };
        const win = os.wm.open({
            title: 'Data e hora', icon: 'clock2', fixed: true, cw: 452, ch: 306, x: 560, y: 380,
            tick() {
                const s = os.now().getSeconds();
                if (s !== S.s) {
                    S.s = s;
                    win.dirty = true;
                }
            },
            paint(ui, w, h) {
                const c = ui.c;
                const now = os.now();
                const d = new Date(2004, 9 + S.m, 1);
                ui.button('pv', 14, 12, 28, 24, '<', () => { S.m--; S.day = null; });
                text(c, `${M[d.getMonth()]} de ${d.getFullYear()}`, 138, 24, { mid: true, align: 'center', bold: true });
                ui.button('nx', 234, 12, 28, 24, '>', () => { S.m++; S.day = null; });
                rect(c, 14, 44, 248, 194, '#fff', '#7f9db9');
                rect(c, 15, 45, 246, 20, '#7a96df');
                'DSTQQSS'.split('').forEach((k, i) => text(c, k, 33 + i * 35, 55, { mid: true, align: 'center', color: '#fff', bold: true }));
                const f = d.getDay();
                const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
                for (let i = 1; i <= n; i++) {
                    const k = f + i - 1;
                    const x = 33 + (k % 7) * 35;
                    const y = 80 + Math.floor(k / 7) * 28;
                    const key = `${d.getFullYear()}-${d.getMonth()}-${i}`;
                    const today = !S.m && i === now.getDate();
                    if (S.day === key) rrect(c, x - 15, y - 12, 30, 24, 3, '#c1d2ee', '#316ac5');
                    if (today) rrect(c, x - 13, y - 10, 26, 20, 3, '#316ac5');
                    text(c, String(i), x, y, { mid: true, align: 'center', color: today ? '#fff' : k % 7 ? '#000' : '#c01a0a', bold: today });
                    if (EV[key]) blob(c, x + 11, y - 8, 2.4, 2.4, '#e0560c');
                    ui.hot(`d${i}`, x - 17, y - 14, 34, 28, { click: () => { S.day = key; } });
                }
                // relógio
                const cx = 358;
                const cy = 116;
                blob(c, cx, cy, 78, 78, rgrad(c, cx - 20, cy - 30, 120, '#fff', '#eef3fb', '#c5d3ea'), '#4a6ea8', 3);
                for (let i = 0; i < 60; i++) {
                    const a = (i * Math.PI) / 30;
                    const r = i % 5 ? 70 : 66;
                    line(c, cx + Math.sin(a) * r, cy - Math.cos(a) * r, cx + Math.sin(a) * 73, cy - Math.cos(a) * 73, i % 5 ? '#9ab0d0' : '#1f3f7a', i % 5 ? 1 : 2.4);
                }
                const hand = (a, r, lw, col) => {
                    c.lineCap = 'round';
                    line(c, cx - Math.sin(a) * 10, cy + Math.cos(a) * 10, cx + Math.sin(a) * r, cy - Math.cos(a) * r, col, lw);
                    c.lineCap = 'butt';
                };
                const s = now.getSeconds();
                const m = now.getMinutes() + s / 60;
                hand(((now.getHours() % 12) + m / 60) * 0.5236, 40, 5, '#1f3f7a');
                hand(m * 0.10472, 58, 3.4, '#1f3f7a');
                hand(s * 0.10472, 64, 1.4, '#d8392d');
                blob(c, cx, cy, 4, 4, '#d8392d');
                text(c, `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(s)}`, cx, 206, { size: 18, bold: true, align: 'center' });
                const ev = S.day ? EV[S.day] || 'Nada marcado. Dia livre é dia de lan.' : 'Clique num dia para ver o que está anotado.';
                para(c, ev, 16, 250, w - 130, { color: S.day && EV[S.day] ? '#a83a08' : '#666' });
                ui.button('ok', w - 100, h - 38, 86, 25, 'OK', () => win.close(), { def: true });
            }
        });
        return win;
    });
}

export function openVolume(os) {
    return os.single('volume', () => {
        const mix = [['Onda', 0.8], ['Sintetizador MIDI', 0.5], ['CD de áudio', 0.9], ['Microfone', 0.2]];
        const win = os.wm.open({
            title: 'Controle de volume', icon: 'volume', fixed: true, cw: 452, ch: 232, x: 540, y: 460,
            paint(ui, w, h) {
                const c = ui.c;
                const col = (id, x, n, v, set, mute, hush) => {
                    text(c, n, x + 40, 14, { align: 'center', size: 11, bold: id === 'm', max: 84 });
                    const y0 = 44;
                    const hh = 118;
                    rrect(c, x + 38, y0, 4, hh, 2, '#fff', '#9d9c99');
                    for (let i = 0; i < 7; i++) line(c, x + 54, y0 + (i * hh) / 6, x + 62, y0 + (i * hh) / 6, '#8d8a7c');
                    const ky = y0 + (1 - v) * (hh - 12);
                    rrect(c, x + 28, ky, 24, 12, 3, ui.over(id) ? '#fff' : '#f3f2ea', '#778892');
                    rect(c, x + 31, ky + 5, 18, 2, '#21c121');
                    const go = (e) => set(clamp(1 - (e.y - 6) / (hh - 12), 0, 1));
                    ui.hot(id, x + 16, y0 - 4, 52, hh + 8, { down: go, drag: go, up: () => os.sound('ding'), cursor: 'hand' });
                    ui.check(`${id}m`, x + 14, 180, mute, 'Mudo', hush, { size: 11 });
                };
                col('m', 6, 'Principal', os.volume, (v) => os.setVolume(v), os.muted, (v) => os.setVolume(os.volume, v));
                line(c, 94, 12, 94, 200, '#c5c1ae');
                mix.forEach((k, i) => col(`x${i}`, 100 + i * 87, k[0], k[1], (v) => { k[1] = v; }, !!k[2], (v) => { k[2] = v; }));
                text(c, 'Placa de som onboard, 16 bits', 12, h - 16, { mid: true, size: 11, color: '#777' });
            }
        });
        return win;
    });
}

