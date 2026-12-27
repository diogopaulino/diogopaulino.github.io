/** Meu computador / Explorer, propriedades de arquivos e do sistema. */
import { blob, clamp, hgrad, line, measure, para, rect, rrect, text, vgrad, wrap } from '../gfx.js?v=1';
import { icon, logo } from '../icons.js?v=1';
import { newText } from '../ui.js?v=1';
import { Fs, node as mk } from '../fs.js?v=1';
import { TRACKS } from '../../catalog.js?v=1';
import { WALLS } from '../art.js?v=1';

const TYPES = { dir: 'Pasta de arquivos', drive: 'Unidade de disco', txt: 'Documento de texto', img: 'Imagem JPEG', mp3: 'Arquivo de som MP3', app: 'Aplicativo', exe: 'Aplicativo', link: 'Atalho', url: 'Atalho da internet', computer: 'Pasta do sistema', trash: 'Pasta do sistema' };
const typeName = (n) => (n.letter === 'C:' ? 'Disco local' : n.letter === 'A:' ? 'Disquete de 3½' : n.letter === 'D:' ? 'Disco de CD' : n.rich ? 'Documento do editor' : TYPES[n.type] || 'Arquivo');
const sizeName = (k) => (k >= 1024 ? `${(k / 1024).toFixed(1).replace('.', ',')} MB` : `${k} KB`);

export function openExplorer(os, args) {
    const S = { node: args.node || os.fs.computer(), back: [], fwd: [], sel: null, view: 'icons', sc: {}, side: {}, addr: newText() };
    const isC = () => S.node.type === 'computer';
    const sync = () => {
        if (isC()) os.fs.computer();
        S.sel = null;
        S.sc.scroll = 0;
        S.addr.v = isC() || S.node.type === 'trash' ? S.node.name : Fs.path(S.node);
        S.addr.caret = S.addr.anchor = S.addr.v.length;
        S.view = S.node === os.fs.photos ? 'thumbs' : 'icons';
        win.setTitle(S.node.name);
        win.icon = S.node.type === 'trash' && os.fs.trash.children.length ? 'trashFull' : S.node.icon;
        os.disk(0.5);
        win.dirty = true;
    };
    const go = (n) => {
        if (n === S.node) return;
        S.back.push(S.node);
        S.fwd = [];
        S.node = n;
        sync();
    };
    const open = (n) => {
        if (n.children && !n.empty && !(n.blank && !n.children.length)) {
            if (n.letter === 'A:') os.fdLed(1);
            if (n.letter === 'D:') os.cdLed(1);
            go(n);
        } else if (S.node.type === 'trash') nodeProps(os, n, win);
        else os.openNode(n, { owner: win });
    };
    const up = () => {
        if (S.node.parent && !S.node.letter) go(S.node.parent);
        else if (!isC()) go(os.fs.computer());
    };
    const alive = () => {
        const some = (n) => {
            let r = n;
            while (r.parent && !r.letter) r = r.parent;
            return (r.letter === 'A:' && r !== os.fs.a) || (r.letter === 'D:' && r !== os.fs.d);
        };
        S.back = S.back.filter((n) => !some(n));
        S.fwd = S.fwd.filter((n) => !some(n));
        if (some(S.node)) {
            S.back = [];
            S.fwd = [];
            S.node = os.fs.computer();
            sync();
        } else if (isC()) os.fs.computer();
    };
    const ctx = (n) => (e) => {
        S.sel = n;
        const tr = S.node.type === 'trash';
        os.wm.popup(e.px, e.py, tr ? [
            { label: 'Restaurar', bold: true, action: () => os.restoreNode(n) },
            { label: 'Propriedades', action: () => nodeProps(os, n, win) }
        ] : [
            { label: n.type === 'mp3' ? 'Tocar no Lhamp' : 'Abrir', bold: true, action: () => open(n) },
            n.type === 'img' && n.img && { label: 'Usar como papel de parede', icon: 'desktop', action: () => os.setWall(n.img()) },
            n.type === 'img' && n.img && { label: 'Imprimir', icon: 'printer', action: () => os.print(n.img(), n.name) },
            n.letter === 'D:' && !n.empty && { label: 'Ejetar', icon: 'cdrom', action: () => os.hooks.ejectCd?.() },
            os.fs.a && !n.letter && !n.children && S.node !== os.fs.a && { label: 'Enviar para Disquete (A:)', icon: 'floppy', action: () => sendFloppy(os, n, win) },
            { sep: true },
            !n.letter && { label: 'Excluir', action: () => os.deleteNode(n, win) },
            { label: 'Propriedades', action: () => nodeProps(os, n, win) }
        ]);
    };
    const newFolder = () => {
        const n = os.fs.add(S.node, mk('Nova pasta', 'dir'));
        S.sel = n;
        os.fsChanged();
    };
    const win = os.wm.open({
        title: S.node.name, icon: S.node.icon, resizable: true, w: 736, h: 520, minW: 430, minH: 300,
        menu: () => [
            { label: 'Arquivo', items: [
                { label: 'Abrir', disabled: !S.sel, action: () => open(S.sel) },
                { label: 'Nova pasta', icon: 'folder', disabled: isC() || S.node.type === 'trash', action: newFolder },
                { sep: true },
                { label: 'Excluir', key: 'Del', disabled: !S.sel || S.node.type === 'trash', action: () => os.deleteNode(S.sel, win) },
                { label: 'Propriedades', action: () => nodeProps(os, S.sel || S.node, win) },
                { sep: true }, { label: 'Fechar', action: () => win.close() }
            ] },
            { label: 'Exibir', items: [['icons', 'Ícones'], ['thumbs', 'Miniaturas'], ['list', 'Detalhes']].map(([k, label]) => ({ label, checked: S.view === k, action: () => { S.view = k; win.dirty = true; } })) },
            { label: 'Favoritos', items: [{ label: 'Meu computador', icon: 'pc', action: () => go(os.fs.computer()) }, { label: 'Minhas fotos', icon: 'photos', action: () => go(os.fs.photos) }, { label: 'Minhas músicas', icon: 'music', action: () => go(os.fs.music) }] },
            { label: 'Ajuda', items: [{ label: 'Sobre o Nexus XP', icon: 'info', action: () => os.open('sysprops') }] }
        ],
        onFloppy: alive,
        onDisc: alive,
        paint(ui, w, h) {
            const c = ui.c;
            if (S.sel && !S.node.children.includes(S.sel)) S.sel = null;
            // barra de ferramentas
            rect(c, 0, 0, w, 40, vgrad(c, 0, 40, '#f6f4ec', '#e7e3d2'));
            const nav = (id, x, on, dir, act, col) => {
                c.globalAlpha = on ? 1 : 0.4;
                blob(c, x + 14, 20, 13, 13, vgrad(c, 7, 33, ...(col || ['#a7e58e', '#3a9d26'])), 'rgba(20,70,10,.6)', 1);
                c.fillStyle = '#fff';
                c.beginPath();
                c.moveTo(x + 14 + dir * -6, 20);
                c.lineTo(x + 14 + dir * 1, 13);
                c.lineTo(x + 14 + dir * 1, 17.4);
                c.lineTo(x + 14 + dir * 7, 17.4);
                c.lineTo(x + 14 + dir * 7, 22.6);
                c.lineTo(x + 14 + dir * 1, 22.6);
                c.lineTo(x + 14 + dir * 1, 27);
                c.fill();
                c.globalAlpha = 1;
                if (on) ui.hot(id, x, 4, 30, 32, { click: act, tip: id });
            };
            nav('Voltar', 8, S.back.length, 1, () => { S.fwd.push(S.node); S.node = S.back.pop(); sync(); });
            text(c, 'Voltar', 42, 20, { mid: true, color: S.back.length ? '#000' : '#999' });
            nav('Avançar', 88, S.fwd.length, -1, () => { S.back.push(S.node); S.node = S.fwd.pop(); sync(); });
            ui.tool('up', 126, 4, 34, 32, 'folder', '', up, { tip: 'Acima', disabled: isC() });
            line(c, 168, 7, 168, 33, '#c8c4b0');
            ui.tool('home', 176, 4, 128, 32, 'pc', 'Meu computador', () => go(os.fs.computer()));
            ui.tool('view', 308, 4, 34, 32, 'panel', '', () => { S.view = { icons: 'thumbs', thumbs: 'list', list: 'icons' }[S.view]; }, { tip: 'Modo de exibição' });
            // endereço
            rect(c, 0, 40, w, 27, '#ece9d8');
            line(c, 0, 40, w, 40, '#d2cebc');
            text(c, 'Endereço', 8, 53.5, { mid: true, color: '#6a6a60' });
            rect(c, 66, 43, w - 128, 21, '#fff', '#7f9db9');
            icon(c, win.icon, 70, 45.5, 16);
            const goAddr = () => {
                const n = os.fs.resolve(S.addr.v);
                if (n?.children) go(n);
                else if (n) os.openNode(n);
                else if (/\.(com|br|net)/.test(S.addr.v)) os.open('browser', { url: S.addr.v });
                else os.alert({ title: 'Barra de endereços', text: `O Nexus não encontra "${S.addr.v}". Verifique se digitou certo e tente de novo.`, icon: 'error', owner: win });
            };
            ui.field('addr', 88, 44, w - 152, 19, S.addr, { bare: true, enter: goAddr });
            ui.tool('ir', w - 58, 42, 52, 23, 'run', 'Ir', goAddr);
            // painel lateral
            const top = 67;
            const bh = h - top - 22;
            const sw = w > 560 ? 196 : 0;
            if (sw) {
                rect(c, 0, top, sw, bh, vgrad(c, top, top + bh, '#7ba2e7', '#6375d6'));
                ui.push(0, top, sw, bh, 0, S.side.scroll || 0);
                sidebar(ui, sw);
                ui.pop();
            }
            // conteúdo
            ui.scroller('body', sw, top, w - sw, bh, S.sc, (iw) => content(ui, iw, bh), {
                border: '#fff', down: () => { S.sel = null; },
                menu: (e) => os.wm.popup(e.px, e.py, [
                    { label: 'Atualizar', action: () => os.disk(0.6) },
                    !isC() && S.node.type !== 'trash' && { label: 'Nova pasta', icon: 'folder', action: newFolder },
                    S.node.type === 'trash' && { label: 'Esvaziar Lixeira', icon: 'trash', disabled: !S.node.children.length, action: () => os.emptyTrash(win) },
                    { sep: true },
                    { label: 'Propriedades', action: () => nodeProps(os, S.node, win) }
                ])
            });
            const n = S.node.children.length;
            const sum = S.node.children.reduce((t, k) => t + (k.children ? 0 : k.size || 0), 0);
            ui.status(0, h - 22, w, 22, [[S.sel ? `1 objeto selecionado: ${S.sel.name}` : `${n} objeto${n === 1 ? '' : 's'}`, Math.max(180, w - 210)], [isC() ? 'Meu computador' : sizeName(sum), 0]]);
        },
        key(ev) {
            if (ev.key === 'Delete' && S.sel && S.node.type !== 'trash') os.deleteNode(S.sel, win);
            else if (ev.key === 'Enter' && S.sel) open(S.sel);
            else if (ev.key === 'Backspace') up();
            else if (/^Arrow/.test(ev.key)) {
                const l = S.node.children;
                const i = l.indexOf(S.sel);
                const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: S.cols || 1, ArrowUp: -(S.cols || 1) }[ev.key];
                S.sel = l[clamp(i + (i < 0 ? 1 : d), 0, l.length - 1)] || null;
            } else return false;
            return true;
        }
    });

    function sidebar(ui, sw) {
        const c = ui.c;
        let y = 12;
        const box = (title, rows, custom) => {
            const x = 12;
            const w = sw - 24;
            rrect(c, x, y, w, 24, [5, 5, 0, 0], hgrad(c, x, x + w, '#fff', '#c6d3f7'));
            text(c, title, x + 11, y + 12, { mid: true, bold: true, color: '#215dc6' });
            y += 24;
            const bh = custom || rows.length * 22 + 12;
            rect(c, x, y, w, bh, '#d6dff7', '#fff');
            const y0 = y + 7;
            rows.forEach(([ic, label, act], i) => {
                const ry = y0 + i * 22;
                icon(c, ic, x + 9, ry + 1, 16);
                const id = `sd-${title}${i}`;
                text(c, label, x + 31, ry + 9, { mid: true, color: ui.over(id) ? '#428eff' : '#215dc6', under: ui.over(id), max: w - 36 });
                ui.hot(id, x + 4, ry - 2, w - 8, 22, { click: act, cursor: 'hand' });
            });
            y += bh + 12;
            return y0;
        };
        const s = S.sel;
        const tasks = [];
        if (S.node.type === 'trash') {
            tasks.push(['trash', 'Esvaziar a Lixeira', () => os.emptyTrash(win)]);
            tasks.push(['restart', s ? 'Restaurar este item' : 'Restaurar tudo', () => (s ? [s] : [...S.node.children]).forEach((n) => os.restoreNode(n))]);
        } else if (isC()) {
            tasks.push(['info', 'Exibir informações do sistema', () => os.open('sysprops')], ['panel', 'Alterar uma configuração', () => os.open('panel')], ['cdrom', 'Ejetar o CD', () => os.hooks.ejectCd?.()]);
        } else {
            if (S.node === os.fs.photos) tasks.push(['viewer', 'Exibir como slides', () => os.open('viewer', { slides: true })]);
            if (S.node === os.fs.music) tasks.push(['lhamp', 'Tocar tudo', () => { os.player.play(TRACKS[0].id); os.open('lhamp'); }], ['burner', 'Gravar em um CD', () => os.open('burner')]);
            if (s?.type === 'img' && s.img) tasks.push(['printer', 'Imprimir esta foto', () => os.print(s.img(), s.name)], ['desktop', 'Usar como fundo da tela', () => os.setWall(s.img())]);
            tasks.push(['folder', 'Criar uma nova pasta', newFolder]);
            if (s) tasks.push(['error', 'Excluir este item', () => os.deleteNode(s, win)]);
        }
        box(S.node === os.fs.photos ? 'Tarefas de imagem' : isC() ? 'Tarefas do sistema' : 'Tarefas de arquivo', tasks);
        box('Outros locais', [['pc', 'Meu computador', () => go(os.fs.computer())], ['docs', 'Meus documentos', () => go(os.fs.docs)], ['photos', 'Minhas fotos', () => go(os.fs.photos)], ['music', 'Minhas músicas', () => go(os.fs.music)], ['trash', 'Lixeira', () => go(os.fs.trash)]].filter((r) => r[1] !== S.node.name));
        const d = s || S.node;
        const dl = [typeName(d)];
        if (d.letter === 'C:') dl.push('Espaço livre: 9,00 GB', 'Tamanho total: 74,5 GB', 'Fragmentado: e muito');
        else if (d.empty) dl.push('Unidade vazia');
        else if (d.letter) dl.push(d.label || '', d.blank ? 'Livre: 702 MB' : '');
        else if (!d.children) dl.push(`Tamanho: ${sizeName(d.size || 1)}`, 'Modificado: 16/10/2004');
        else dl.push(`${d.children.length} itens`);
        const nl = wrap(c, d.name, sw - 48, { bold: true }).length;
        const y0 = box('Detalhes', [], nl * 16 + dl.length * 16 + 18);
        const yy = para(c, d.name, 24, y0, sw - 48, { bold: true, lh: 16 });
        dl.forEach((l, i) => text(c, l, 24, yy + 2 + i * 16, { color: '#1c2b52', max: sw - 44, size: 11 }));
        if (y > ui.win.h - 130) ui.hot('side-w', 0, -500, 8, 9999, {});
    }

    function content(ui, iw, vh) {
        const c = ui.c;
        const list = S.node.children;
        if (!list.length) {
            text(c, S.node.type === 'trash' ? 'A Lixeira está vazia. Que quarto arrumado.' : 'Esta pasta está vazia.', 24, 24, { color: '#7a7a72' });
            return 60;
        }
        const item = (n, id, x, y, w, h) => ui.hot(id, x, y, w, h, { down: () => { S.sel = n; }, dbl: () => open(n), menu: ctx(n) });
        let y = 0;
        const grid = (arr, cw, ch, paintOne) => {
            const cols = Math.max(1, Math.floor((iw - 12) / cw));
            S.cols = cols;
            arr.forEach((n, i) => paintOne(n, 8 + (i % cols) * cw, y + Math.floor(i / cols) * ch, i));
            y += Math.ceil(arr.length / cols) * ch;
        };
        const tile = (n, x, y0, i) => {
            const on = S.sel === n;
            icon(c, n.icon, x + 6, y0 + 7, 40);
            if (on) {
                c.globalAlpha = 0.35;
                rrect(c, x + 4, y0 + 5, 44, 44, 4, '#316ac5');
                c.globalAlpha = 1;
            }
            const ls = wrap(c, n.name, 126).slice(0, 2);
            const ty = y0 + (ls.length > 1 ? 9 : 13);
            ls.forEach((l, k) => {
                if (on) rect(c, x + 52, ty + k * 15 - 1, Math.min(134, measure(c, l) + 6), 16, '#316ac5');
                text(c, k === 1 && wrap(c, n.name, 126).length > 2 ? `${l.slice(0, -2)}…` : l, x + 55, ty + k * 15, { color: on ? '#fff' : '#000' });
            });
            text(c, n.empty ? 'Vazia' : n.letter ? typeName(n) : n.children ? `${n.children.length} itens` : sizeName(n.size || 1), x + 55, ty + ls.length * 15 + 1, { size: 11, color: '#7a7a72' });
            item(n, `it${n.name}${i}`, x, y0, 188, 56);
        };
        if (isC()) {
            const sec = (title, arr) => {
                text(c, title, 14, y + 12, { bold: true });
                rect(c, 12, y + 30, iw - 30, 1, hgrad(c, 12, iw - 20, '#7ba2e7', '#fff'));
                y += 40;
                grid(arr, 196, 60, (n, x, yy, i) => tile(n, x, yy, i));
                y += 6;
            };
            sec('Arquivos armazenados neste computador', list.slice(0, 3));
            sec('Unidades de disco rígido', list.slice(3, 4));
            sec('Dispositivos com armazenamento removível', list.slice(4));
            return y;
        }
        y = 8;
        if (S.view === 'thumbs') {
            grid(list, 126, 136, (n, x, yy, i) => {
                const on = S.sel === n;
                rrect(c, x + 6, yy, 112, 96, 2, '#fff', on ? '#316ac5' : '#c9c7ba', on ? 2 : 1);
                if (n.type === 'img' && n.img) {
                    const im = n.img();
                    const k = Math.min(104 / im.width, 88 / im.height);
                    c.drawImage(im, x + 62 - (im.width * k) / 2, yy + 48 - (im.height * k) / 2, im.width * k, im.height * k);
                } else icon(c, n.icon, x + 38, yy + 24, 48);
                const ls = wrap(c, n.name, 116).slice(0, 2);
                ls.forEach((l, k) => {
                    const lw = measure(c, l);
                    if (on) rect(c, x + 62 - lw / 2 - 2, yy + 100 + k * 15, lw + 4, 15, '#316ac5');
                    text(c, l, x + 62, yy + 100 + k * 15, { align: 'center', color: on ? '#fff' : '#000' });
                });
                item(n, `it${n.name}${i}`, x, yy, 124, 134);
            });
            return y + 8;
        }
        if (S.view === 'list') {
            rect(c, 0, 0, iw, 22, vgrad(c, 0, 22, '#fbfaf5', '#e6e2d2'));
            const cw = [Math.max(180, iw - 270), 80, 190];
            ['Nome', 'Tamanho', 'Tipo'].reduce((x, s, i) => {
                text(c, s, x + 8, 11, { mid: true });
                line(c, x + cw[i], 4, x + cw[i], 18, '#c8c4b0');
                return x + cw[i];
            }, 0);
            S.cols = 1;
            list.forEach((n, i) => {
                const yy = 24 + i * 22;
                const on = S.sel === n;
                if (on) rect(c, 24, yy + 1, cw[0] - 30, 20, '#316ac5');
                icon(c, n.icon, 6, yy + 3, 16);
                text(c, n.name, 27, yy + 11, { mid: true, color: on ? '#fff' : '#000', max: cw[0] - 36 });
                text(c, n.children ? '' : sizeName(n.size || 1), cw[0] + cw[1] - 8, yy + 11, { mid: true, align: 'right', color: '#555' });
                text(c, typeName(n), cw[0] + cw[1] + 8, yy + 11, { mid: true, color: '#555', max: cw[2] - 12 });
                item(n, `it${n.name}${i}`, 0, yy, iw, 22);
            });
            return 30 + list.length * 22;
        }
        grid(list, Math.max(188, Math.min(230, (iw - 12) / Math.max(1, Math.floor((iw - 12) / 188)))), 60, tile);
        return Math.max(y + 8, vh - 6);
    }
    sync();
    return win;
}

function sendFloppy(os, n, owner) {
    const a = os.fs.a;
    if (!a) return;
    if ((n.size || 1) > 1200) {
        os.alert({ title: 'Disquete de 3½ (A:)', text: `"${n.name}" tem ${sizeName(n.size)} e o disquete tem 1,44 MB.\nSeriam necessários ${Math.ceil(n.size / 1440)} disquetes, e o número 3 sempre dá defeito.`, icon: 'error', owner });
        return;
    }
    let p = 0;
    const w = os.wm.open({
        title: 'Copiando…', icon: 'floppy', fixed: true, cw: 340, ch: 96, center: true, noTask: true, owner,
        paint(ui) {
            icon(ui.c, 'floppy', 16, 18, 32);
            text(ui.c, n.name, 62, 18, { max: 260 });
            text(ui.c, 'De Meus documentos para A:\\', 62, 36, { color: '#666' });
            ui.c.save();
            progress(ui.c, 16, 64, 308, 16, p);
            ui.c.restore();
        },
        tick(dt) {
            p += dt / 3;
            os.fdLed(1);
            this.dirty = true;
            if (p < 1) return;
            w.close();
            if (os.fs.a === a) {
                os.fs.add(a, { ...n, parent: null });
                os.fsChanged();
            }
        }
    });
}
function progress(c, x, y, w, h, k) {
    rrect(c, x, y, w, h, 3, '#fff', '#686868');
    for (let i = 0; i < Math.floor((w - 6) / 8) * clamp(k, 0, 1); i++) rect(c, x + 4 + i * 8, y + 3, 6, h - 6, vgrad(c, y, y + h, '#aef2b0', '#2ed33a', '#a5f0a8'));
}

export function nodeProps(os, n, owner) {
    if (n.type === 'computer') return os.open('sysprops');
    const drive = n.letter === 'C:';
    const win = os.wm.open({
        title: `Propriedades de ${n.name}`, icon: n.icon, fixed: true, noTask: true, cw: 350, ch: drive ? 390 : 300, owner, center: true,
        paint(ui, w, h) {
            const c = ui.c;
            const y0 = ui.tabs('t', 8, 8, w - 16, h - 54, ['Geral'], 0, () => {});
            icon(c, n.icon, 24, y0 + 6, 36);
            rect(c, 76, y0 + 12, w - 100, 24, '#fff', '#7f9db9');
            text(c, n.name, 82, y0 + 24, { mid: true, max: w - 116 });
            line(c, 20, y0 + 52, w - 20, y0 + 52, '#d8d4c2');
            const rows = [['Tipo:', typeName(n)]];
            if (drive) rows.push(['Sistema:', 'NTFS']);
            else {
                rows.push(['Local:', n.origin ? 'Lixeira' : n.parent ? Fs.path(n.parent) : 'Área de trabalho']);
                rows.push(['Tamanho:', n.children ? `${n.children.length} itens` : sizeName(n.size || 1)]);
                rows.push(['Criado em:', n.camera ? 'hoje, com a câmera digital' : 'sábado, 16 de outubro de 2004']);
                if (n.type === 'mp3' && n.track) {
                    const t = TRACKS.find((k) => k.id === n.track);
                    if (t) rows.push(['Artista:', t.artist], ['Qualidade:', '128 kbps (parece rádio, mas é meu)']);
                }
                if (n.wall) rows.push(['Papel de parede:', WALLS[n.wall]]);
            }
            rows.forEach(([a, b], i) => {
                text(c, a, 24, y0 + 64 + i * 22);
                text(c, b, 118, y0 + 64 + i * 22, { max: w - 140 });
            });
            if (drive) {
                const y = y0 + 112;
                rect(c, 26, y, 14, 14, '#0000ff', '#333');
                text(c, 'Espaço usado:   70.340.141.056 bytes   65,5 GB', 48, y, { size: 11, max: w - 66 });
                rect(c, 26, y + 22, 14, 14, '#ff00ff', '#333');
                text(c, 'Espaço livre:       9.663.676.416 bytes   9,00 GB', 48, y + 22, { size: 11, max: w - 66 });
                pie(c, w / 2, y + 100, 74, 30, 0.12);
                text(c, 'Unidade C (30 GB são "Nova pasta (2)")', w / 2, y + 154, { align: 'center', size: 11 });
            }
            ui.button('ok', w - 90, h - 36, 80, 25, 'OK', () => win.close(), { def: true });
        }
    });
    return win;
}

/** Pizza extrudada clássica: fatia livre em magenta. */
function pie(c, x, y, rx, ry, free) {
    const a0 = -0.4;
    const a1 = a0 + free * Math.PI * 2;
    const slice = (dy, k, s, e) => {
        c.beginPath();
        c.moveTo(x, y + dy);
        c.ellipse(x, y + dy, rx, ry, 0, s, e);
        c.closePath();
        c.fillStyle = k;
        c.fill();
    };
    for (let i = 14; i > 0; i--) {
        slice(i, '#00008c', a1, a0 + Math.PI * 2);
        slice(i, '#8c008c', a0, a1);
    }
    slice(0, '#1f1fff', a1, a0 + Math.PI * 2);
    slice(0, '#ff22ff', a0, a1);
    blob(c, x, y, rx, ry, null, 'rgba(0,0,0,.5)', 1);
}

export function openSysProps(os) {
    return os.single('sysprops', () => {
        let tab = 0;
        const win = os.wm.open({
            title: 'Propriedades do sistema', icon: 'pc', fixed: true, cw: 430, ch: 392, center: true,
            paint(ui, w, h) {
                const c = ui.c;
                const y = ui.tabs('t', 8, 8, w - 16, h - 54, ['Geral', 'Hardware', 'Avançado'], tab, (i) => { tab = i; });
                if (tab === 0) {
                    logo(c, 40, y + 30, 84);
                    text(c, 'montado e mantido por', 28, y + 214, { size: 11, color: '#666' });
                    text(c, 'BETO INFORMÁTICA', 28, y + 230, { bold: true, color: '#215dc6' });
                    text(c, '(ele tem 16 anos)', 28, y + 248, { size: 11, color: '#666' });
                    const L = [['Sistema:', 1], ['Nexus XP'], ['Edição Quarto do Rafa'], ['Versão 2004, com remendos'], ['Registrado para:', 1], ['Rafa'], ['55274-CÓPIA-DO-PRIMO-00417'], ['Computador:', 1], ['Átomo XP 2000+'], ['1,67 GHz, 512 MB de RAM'], ['HD de 80 GB (mil anos para encher)']];
                    let yy = y + 8;
                    L.forEach(([s, hd]) => {
                        if (hd) yy += 8;
                        text(c, s, hd ? 172 : 190, yy, { max: w - 210 });
                        yy += 20;
                    });
                } else if (tab === 1) {
                    text(c, 'Gerenciador de dispositivos', 24, y, { bold: true });
                    const L = [['pc', 'PC-DO-RAFA', 0], ['hd', 'Quantum-X 80 GB 7200 rpm', 1], ['cdrom', 'CD-RW 48x24x48x (o 48x é otimismo)', 1], ['floppy', 'Unidade de disquete (ainda uso!)', 1], ['phone', 'Fax-modem 56K V.92 PCI', 1], ['net', 'Modem ADSL USB Velocitá', 1], ['screensaver', 'Placa de vídeo 3D de 64 MB', 1], ['volume', 'Som on-board (chia quando mexe o mouse)', 1], ['camera', 'Câmera digital 2.0 megapixels', 1], ['help', 'Dispositivo desconhecido', 1]];
                    rect(c, 20, y + 20, w - 40, 236, '#fff', '#7f9db9');
                    L.forEach(([ic, s, d], i) => {
                        icon(c, ic, 30 + d * 20, y + 27 + i * 22, 16);
                        text(c, s, 52 + d * 20, y + 35 + i * 22, { mid: true, max: w - 110 });
                        if (ic === 'help') icon(c, 'warn', 40, y + 35 + i * 22, 10);
                    });
                } else {
                    para(c, 'Para fazer a maior parte destas alterações, você precisa ser administrador. Ou ser o Beto.', 24, y, w - 48);
                    ui.group(20, y + 44, w - 40, 74, 'Desempenho', '#fcfcfe');
                    para(c, 'Efeitos visuais, agendamento do processador e a fé de que apagar o Temp deixa tudo mais rápido.', 34, y + 64, w - 180);
                    ui.button('de', w - 128, y + 72, 92, 25, 'Limpar Temp', () => os.open('cleanup'));
                    ui.group(20, y + 128, w - 40, 74, 'Inicialização e recuperação', '#fcfcfe');
                    para(c, 'O que fazer quando o sistema travar: esperar, bater de leve no gabinete, reiniciar.', 34, y + 148, w - 180);
                    ui.button('bs', w - 128, y + 156, 92, 25, 'Testar tela', () => os.bsod('TESTE_DE_TELA_AZUL_CONCLUIDO_COM_SUCESSO'));
                }
                ui.button('ok', w - 90, h - 36, 80, 25, 'OK', () => win.close(), { def: true });
            }
        });
        return win;
    });
}
